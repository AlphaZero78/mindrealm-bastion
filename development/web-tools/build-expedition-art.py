"""Animate the approved main menu plate and optionally rebuild the encounter matte."""
import argparse
from pathlib import Path
import subprocess

import cv2
import imageio_ffmpeg
import numpy as np
from PIL import Image

def build_menu(plate_path, output):
    """Make a seamless four-second camera move over the selected menu painting."""
    from math import cos, pi

    source = cv2.imdecode(np.fromfile(plate_path, dtype=np.uint8), cv2.IMREAD_COLOR)
    if source is None:
        raise ValueError(f'Cannot decode {plate_path}')
    width, height, frame_count = 1344, 756, 96
    base = cv2.resize(source, (width, height), interpolation=cv2.INTER_AREA)
    center = (width * .5, height * .42)
    output.parent.mkdir(parents=True, exist_ok=True)
    command = [imageio_ffmpeg.get_ffmpeg_exe(), '-hide_banner', '-loglevel', 'error',
               '-y', '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-s', f'{width}x{height}',
               '-r', '24', '-i', '-', '-an', '-c:v', 'libx264', '-crf', '19',
               '-pix_fmt', 'yuv420p', '-movflags', '+faststart', str(output)]
    with subprocess.Popen(command, stdin=subprocess.PIPE) as encoder:
        try:
            for index in range(frame_count):
                zoom = 1 + .008 * (1 - cos(2 * pi * index / frame_count))
                matrix = cv2.getRotationMatrix2D(center, 0, zoom)
                frame = cv2.warpAffine(base, matrix, (width, height),
                                       flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)
                encoder.stdin.write(frame.tobytes())
        finally:
            encoder.stdin.close()
        if encoder.wait():
            raise RuntimeError('Could not encode the menu loop')


def build_aperture(out):
    width, height = 832, 456
    rng = np.random.default_rng(2701)
    y, x = np.mgrid[:height, :width].astype(np.float32)
    x = (x - width * .505) / (width * .488)
    y = (y - height * .499) / (height * .485)
    distance = (abs(x) ** 2.55 + abs(y) ** 2.16) ** (1 / 2.35)
    for rows, cols, strength in [(9, 18, .095), (20, 46, .04), (56, 102, .022), (128, 230, .009)]:
        noise = rng.random((rows, cols)).astype('float32') - .5
        distance += strength * cv2.resize(noise, (width, height), interpolation=cv2.INTER_CUBIC)
    fade = np.clip((1 - distance) / .19, 0, 1)
    fade = fade * fade * (3 - 2 * fade)
    alpha = np.uint8(np.round(255 * fade))
    image = Image.new('LA', (width, height), (255, 0))
    image.putalpha(Image.fromarray(alpha))
    out.mkdir(parents=True, exist_ok=True)
    image.save(out / 'signal-aperture.png', optimize=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('plate', type=Path, help='Approved menu-core.jpg')
    parser.add_argument('output', type=Path, help='Output menu-core.mp4')
    parser.add_argument('--aperture-dir', type=Path, help='Also rebuild the encounter matte in this directory')
    args = parser.parse_args()
    build_menu(args.plate, args.output)
    if args.aperture_dir:
        build_aperture(args.aperture_dir)
