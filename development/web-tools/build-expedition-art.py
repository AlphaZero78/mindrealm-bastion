"""Rebuild the two title assets and the encounter matte for the offline game."""
import argparse
from pathlib import Path
import subprocess

import cv2
import imageio_ffmpeg
import numpy as np
from PIL import Image

def build_menu(clip, out):
    capture = cv2.VideoCapture(str(clip))
    fps = 24
    capture.set(cv2.CAP_PROP_POS_MSEC, 3300)
    frames = []
    for _ in range(120):
        ok, frame = capture.read()
        if not ok:
            raise ValueError('The menu loop requires five seconds from shot 11c')
        frames.append(frame[6:-6])
    capture.release()
    plate = frames[60]
    height, width = plate.shape[:2]
    def gray(frame):
        return cv2.resize(cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY), (width//2, height//2))
    anchor = gray(plate)
    corners = cv2.goodFeaturesToTrack(anchor, 280, .018, 10)
    y, x = np.ogrid[:height, :width]
    radius = np.sqrt(((x/width-.50)/.28)**2 + ((y/height-.31)/.39)**2)
    alpha = np.clip((1-radius)/.27, 0, 1).astype(np.float32)[:,:,None]
    # Colour the source shot in the grade, so both the still and the moving
    # region retain the same copper highlights and blue-black city shadows.
    stops = [0, 36, 90, 154, 212, 255]
    cool = np.array([[6, 9, 22], [20, 28, 53], [53, 66, 104], [108, 124, 163], [176, 183, 206], [240, 230, 222]])
    warm = np.array([[9, 10, 24], [48, 34, 49], [118, 73, 64], [200, 134, 90], [255, 203, 139], [255, 240, 194]])
    def lut(values):
        return np.column_stack([np.interp(np.arange(256), stops, col) for col in values.T[::-1]]).astype(np.float32)
    dusk, fire = lut(cool), lut(warm)
    glow = np.exp(-(((x / width - .52) / .35) ** 2 + ((y / height - .39) / .49) ** 2)).astype(np.float32)
    def grade(frame):
        light = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)
        weight = np.clip(.08 + .72 * glow + .18 * light / 255, 0, 1)[:, :, None]
        tint = dusk[light] * (1 - weight) + fire[light] * weight
        chroma = frame.astype(np.float32) - light[:, :, None]
        return np.clip(tint + chroma * .52, 0, 255).astype(np.uint8)
    plate_f = plate.astype(np.float32)
    def stabilized(i):
        points, good, _ = cv2.calcOpticalFlowPyrLK(anchor, gray(frames[i]), corners, None)
        keep = good.ravel().astype(bool)
        transform, _ = cv2.estimateAffinePartial2D(points[keep], corners[keep], method=cv2.RANSAC)
        if transform is None:
            raise ValueError('Could not stabilize the control core')
        transform[:,2] *= 2
        part = cv2.warpAffine(frames[i], transform, (width,height),borderMode=cv2.BORDER_REFLECT)
        return np.uint8(np.clip(plate_f + (part.astype(np.float32)-plate_f)*alpha, 0, 255))
    out.mkdir(parents=True,exist_ok=True)
    encoder = subprocess.Popen([imageio_ffmpeg.get_ffmpeg_exe(),'-hide_banner','-loglevel','error','-y','-f','rawvideo','-pix_fmt','bgr24','-s',f'{width}x{height}','-r',str(fps),'-i','-','-an','-c:v','libx264','-crf','20','-preset','medium','-pix_fmt','yuv420p','-movflags','+faststart',str(out/'menu-core.mp4')],stdin=subprocess.PIPE)
    overlap = 24
    for i in range(overlap, len(frames)):
        image = stabilized(i)
        if i >= len(frames)-overlap:
            t = (i-(len(frames)-overlap))/overlap
            t = t*t*(3-2*t)
            image = cv2.addWeighted(image,1-t,stabilized(i-len(frames)+overlap),t,0)
        image = grade(image)
        if i == overlap:
            if not cv2.imwrite(str(out/'menu-core.jpg'),image,[cv2.IMWRITE_JPEG_QUALITY,91]):
                raise OSError('Could not write the menu poster')
        encoder.stdin.write(image.tobytes())
    encoder.stdin.close()
    if encoder.wait():
        raise RuntimeError('Menu loop encoding failed')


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


def build_chapter_plates(clips, out):
    out.mkdir(parents=True, exist_ok=True)
    for clip, seconds, name in zip(clips, (6, 4), ('frontier', 'factory'), strict=True):
        cap = cv2.VideoCapture(str(clip))
        cap.set(cv2.CAP_PROP_POS_MSEC, seconds * 1000)
        ok, frame = cap.read()
        cap.release()
        if not ok:
            raise ValueError(f'Missing chapter frame in {clip}')
        height, width = frame.shape[:2]
        top = max(0, (height - width * 9 // 16) // 2)
        image = frame[top:height-top] if top else frame
        if not cv2.imwrite(str(out / f'chapter-{name}.jpg'), image, [cv2.IMWRITE_JPEG_QUALITY, 88]):
            raise OSError(f'Could not save chapter {name}')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('clip', type=Path, help='Original unsubtitled control-core shot 11c')
    parser.add_argument('game_assets', type=Path, help='Output directory, normally game/assets/game')
    parser.add_argument('--chapter-clips', type=Path, nargs=2, metavar=('RELAY', 'FACTORY'), help='Original unsubtitled shots 03 and 05')
    args = parser.parse_args()
    build_menu(args.clip, args.game_assets / 'pv')
    build_aperture(args.game_assets / 'ui')
    if args.chapter_clips:
        build_chapter_plates(args.chapter_clips, args.game_assets / 'pv')
