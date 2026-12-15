"""Build the ticker-logo files we host from a checkout of https://github.com/nvstly/icons.

    git clone --depth 1 https://github.com/nvstly/icons /tmp/icons
    python scripts/build_logos.py /tmp/icons /tmp/logos

Writes ``v2/light/stocks/AAPL.webp``, ``v2/dark/crypto/BTC.webp`` and so on (the paths
``backend/services/ticker_logos.py`` asks for) plus the source's credit and licence, which must
be uploaded with them. The logos are never committed here: they are third-party artwork under
their own terms (ADR ``2026-12-15-ticker-logos-are-fetched-one-at-a-time-from-our-own-host``).
"""

from __future__ import annotations

import argparse
import re
import shutil
import subprocess
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

from PIL import Image

VERSION = "v2"
SIZE = 96  # drawn at 24 CSS px, so sharp up to a 4x screen
ART = 64  # a square this wide fits the phone's round badge
MAX_SHIFT = 4  # px an off-balance logo may move to look centred
TILES = {"light": (255, 255, 255), "dark": (27, 31, 39)}
INKS = {"light": (17, 20, 26), "dark": (255, 255, 255)}
FAINT = 1.7  # contrast under which artwork is lost on its tile
MAX_FAINT = 0.12  # the share of a logo that may be lost
# Known wrong or not a company. IREN: nvstly/icons issue 14.
SKIP = {"stocks": {"PLACEHOLDER", "IREN"}, "crypto": {"PLACEHOLDER"}}
FOLDERS = {"stocks": "ticker_icons", "crypto": "crypto_icons"}


def file_key(stem: str) -> str:
    """``CTA-A`` → ``CTAA``: the same key the server derives from a ticker."""
    return re.sub(r"[^A-Z0-9]", "", stem.upper())


def visible(image: Image.Image) -> Image.Image:
    return image.getchannel("A").point(lambda alpha: 255 if alpha > 24 else 0)


def optical_position(image: Image.Image) -> tuple[int, int]:
    """Where the artwork looks centred: halfway from its box's centre to its weight's.
    Apple's bite and leaf put its weight left of and below its box's, so it read as off centre."""
    mask = visible(image)
    columns = mask.resize((image.width, 1), Image.Resampling.BOX).tobytes()
    rows = mask.resize((1, image.height), Image.Resampling.BOX).tobytes()
    return _start(columns), _start(rows)


def _start(profile: bytes) -> int:
    length = len(profile)
    total = sum(profile) or 1
    centre = sum((i + 0.5) * v for i, v in enumerate(profile)) / total
    shift = max(-MAX_SHIFT, min(MAX_SHIFT, (length / 2 - centre) / 2))
    return round((SIZE - length) / 2 + shift)


def luminance(pixel: tuple[int, ...]) -> float:
    r, g, b = (
        c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
        for c in (v / 255 for v in pixel[:3])
    )
    return 0.2126 * r + 0.7152 * g + 0.0722 * b


def contrast(a: float, b: float) -> float:
    return (max(a, b) + 0.05) / (min(a, b) + 0.05)


def choose(image: Image.Image, theme: str) -> tuple[str, bool]:
    """The tile this logo reads on in ``theme``, and whether to redraw it in that theme's ink.
    The theme's own tile, unless part of the logo is lost on it: then a one-colour mark changes
    its ink (Apple's white mark turns black on white) and any other logo takes the other tile."""
    pixels = [p for p in image.get_flattened_data() if p[3] > 128]
    if not pixels:
        return theme, False
    levels = [luminance(p) for p in pixels]

    def lost(tile: str) -> float:
        ground = luminance(TILES[tile])
        return sum(contrast(level, ground) < FAINT for level in levels) / len(levels)

    if lost(theme) < MAX_FAINT:
        return theme, False
    grey = sum(max(p[:3]) - min(p[:3]) < 28 for p in pixels) / len(pixels)
    ground = luminance(TILES[theme])
    same_side = sum((level > 0.45) == (ground > 0.45) for level in levels) / len(levels)
    if grey > 0.97 and same_side > 0.95:
        return theme, True
    other = "dark" if theme == "light" else "light"
    return (other if lost(other) < lost(theme) else theme), False


def convert(src: Path, out: Path, name: str) -> None:
    """One finished tile per theme, background included: screens draw it edge to edge."""
    with Image.open(src) as raw:
        image = raw.convert("RGBA")
    image = image.crop(visible(image).getbbox())  # some files have uneven padding
    image.thumbnail((ART, ART), Image.Resampling.LANCZOS)
    position = optical_position(image)
    for theme in TILES:
        tile, redraw = choose(image, theme)
        art: Image.Image | tuple[int, int, int] = INKS[theme] if redraw else image
        canvas = Image.new("RGB", (SIZE, SIZE), TILES[tile])
        box = (*position, position[0] + image.width, position[1] + image.height)
        canvas.paste(art, box, image)
        canvas.save(out / theme / name, "WEBP", quality=88, method=6)


def try_convert(job: tuple[Path, Path, str]) -> bool:
    try:
        convert(*job)
    except (OSError, ValueError, Image.DecompressionBombError) as exc:
        sys.stderr.write(f"skipped {job[0].name}: {exc}\n")
        return False
    return True


def build(source: Path, out: Path) -> dict[str, int]:
    counts: dict[str, int] = {}
    for kind, folder in FOLDERS.items():
        for theme in TILES:
            (out / VERSION / theme / kind).mkdir(parents=True, exist_ok=True)
        chosen: dict[str, Path] = {}
        for src in sorted((source / folder).glob("*.png")):
            key = file_key(src.stem)
            if key and key not in SKIP[kind]:
                chosen.setdefault(key, src)
        with ProcessPoolExecutor() as pool:
            jobs = [(src, out / VERSION, f"{kind}/{key}.webp") for key, src in chosen.items()]
            counts[kind] = sum(pool.map(try_convert, jobs, chunksize=16))
    return counts


def write_credit(source: Path, out: Path) -> None:
    commit = subprocess.run(
        ["git", "-C", str(source), "rev-parse", "HEAD"], capture_output=True, text=True, check=True
    ).stdout.strip()
    shutil.copyfile(source / "ticker_icons" / "LICENSE", out / VERSION / "LICENSE-stocks.txt")
    (out / VERSION / "CREDITS.txt").write_text(
        "Ticker logos gathered by NVSTly and contributors: https://github.com/nvstly/icons\n"
        f"Built from commit {commit}. Changes: resized, set on a light or dark {SIZE}x{SIZE}\n"
        "tile (some one-colour marks redrawn in black or white), converted to WebP.\n"
        "Stock logos: see LICENSE-stocks.txt.\n"
        "Logos are trademarks of their respective owners.\n",
        encoding="utf-8",
    )


def write_headers(out: Path) -> None:
    """Cloudflare's cache rules: a new set gets a new version path, so these never change."""
    (out / "_headers").write_text(
        f"/{VERSION}/*\n  Cache-Control: public, max-age=31536000, immutable\n", encoding="utf-8"
    )


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("source", type=Path)
    parser.add_argument("out", type=Path)
    args = parser.parse_args()
    counts = build(args.source, args.out)
    write_credit(args.source, args.out)
    write_headers(args.out)
    sys.stdout.write(f"{counts['stocks']} stock and {counts['crypto']} crypto logos\n")


if __name__ == "__main__":
    main()
