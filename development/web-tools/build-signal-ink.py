"""Prepare the five instrument and transition plates from the approved image masters."""
import argparse
import math
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter, ImageOps, ImageStat


ARCHIVE = Path(__file__).resolve().parents[3] / "game_build_archive"
DEFAULT_MASTERS = ARCHIVE / "mindrealm-sunburst-2.6-20261201" / "masters"
LANCZOS = Image.Resampling.LANCZOS


def ink_density(master):
    # Remove the scan's paper white and solid ink black before deriving alpha.
    return ImageOps.invert(master.convert("L")).point(
        [int(np.clip((v - 7) * 255 / 241, 0, 255)) for v in range(256)]
    )


def white_mask(alpha):
    return Image.merge("LA", (Image.new("L", alpha.size, 255), alpha))


def reveal(master):
    alpha = ink_density(master)
    coverage = ImageStat.Stat(alpha).mean[0] / 255
    # Match the area used by the zoom track, preserving the scanned contour.
    side = round(768 * math.sqrt(.39 / coverage))
    mark = alpha.resize((side, side), LANCZOS)
    result = Image.new("L", (768, 768))
    result.paste(mark, ((768 - side) // 2, (768 - side) // 2))
    return white_mask(result)


def margin(master):
    alpha = ink_density(master).resize((512, 256), LANCZOS)
    # Align the middle of the rough edge with the end of the text column.
    edges = (np.asarray(alpha) >= 128).sum(axis=1)
    offset = round(.85 * alpha.width - float(np.median(edges)))
    aligned = Image.new("L", alpha.size)
    if offset > 0:
        aligned.paste(255, (0, 0, offset, alpha.height))
    aligned.paste(alpha, (offset, 0))
    soft = aligned.filter(ImageFilter.GaussianBlur(10))
    return white_mask(Image.blend(aligned, soft, .40))


def join_tile_edges(rows, overlap):
    # Cross-fade neighboring scan samples across the wrap, in both axes.
    period = rows.shape[1] - overlap
    result = rows[:, :period].copy()
    phase = np.linspace(0, 1, overlap)
    weight = phase * phase * (3 - 2 * phase)
    result[:, :overlap] = rows[:, period:] * (1 - weight) + rows[:, :overlap] * weight
    return result


def grain(master):
    samples = np.asarray(master.convert("L").resize((208, 208), LANCZOS), dtype=float)
    tile = join_tile_edges(join_tile_edges(samples, 16).T, 16).T
    luminance = np.clip(125 + (tile - tile.mean()) * 31 / max(tile.std(), 1), 0, 255)
    return Image.merge("LA", (Image.fromarray(luminance.astype("uint8")), Image.new("L", (192, 192), 18)))


def motes(master):
    result = master.resize((640, 400), LANCZOS)
    result.putalpha(result.getchannel("A").point([round(a * .39) for a in range(256)]))
    return result


def bezel(master):
    # Register the physical ring to the center of the live needle and scale.
    bounds = master.getchannel("A").point(lambda a: 255 if a > 32 else 0).getbbox()
    ring = master.crop(bounds)
    ring.thumbnail((308, 308), LANCZOS)
    result = Image.new("RGBA", (320, 320))
    result.paste(ring, ((320 - ring.width) // 2, (320 - ring.height) // 2))
    return result


def build_ink(directory, masters=DEFAULT_MASTERS):
    directory.mkdir(parents=True, exist_ok=True)
    for name, prepare in (("signal-ink", reveal), ("ink-margin", margin),
                          ("instrument-grain", grain), ("signal-motes", motes),
                          ("spirit-bezel", bezel)):
        with Image.open(masters / f"ui--{name}.png") as master:
            plate = prepare(master)
        if name == "spirit-bezel":
            plate.save(directory / f"{name}.webp", quality=95, method=6, exact=True)
        else:
            plate.save(directory / f"{name}.png", optimize=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("directory", type=Path)
    parser.add_argument("--masters", type=Path, default=DEFAULT_MASTERS)
    args = parser.parse_args()
    build_ink(args.directory, args.masters)
