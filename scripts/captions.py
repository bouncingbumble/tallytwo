"""Caption the first three App Store screenshots from scripts/screenshots.mjs.

    python scripts/captions.py [shots-dir]   (needs Pillow and fonttools)

Reads <shots-dir>/<lang>/<size>/ (default .shots, gitignored), writes store/<lang>/<size>/: the
six screens, the first three shrunk under a caption on the saloon's wall colour, at their own size.
"""
import io
import shutil
import sys
from pathlib import Path

from fontTools.ttLib import TTFont  # pyright: ignore[reportMissingImports]
from PIL import Image, ImageDraw, ImageFont  # pyright: ignore[reportMissingImports]

ROOT = Path(__file__).resolve().parent.parent
SRC = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / ".shots"
RYE = ROOT / "node_modules/@fontsource/rye/files/rye-latin-400-normal.woff"
HEITI = "/System/Library/Fonts/STHeiti Medium.ttc"

CAPTIONS = {
    "en": ["Big Two in a Wild West saloon", "Swipe to pick, flick to play", "A new daily deal, the same for everyone"],
    "zh-Hant": ["西部酒館裡的大老二", "滑動選牌，一推出牌", "每日挑戰：人人同一副牌"],
    "zh-Hans": ["西部酒馆里的锄大地", "滑动选牌，一推出牌", "每日挑战：人人同一副牌"],
}
WALL = (42, 26, 14)
WALL_TOP = (74, 44, 22)
AMBER = (232, 163, 61)


def rye_bytes() -> bytes:
    """Rye ships only as woff, which FreeType here cannot open: unpack it to a plain TTF."""
    font = TTFont(str(RYE))
    font.flavor = None
    buf = io.BytesIO()
    font.save(buf)
    return buf.getvalue()


RYE_TTF = rye_bytes()


def load_font(lang: str, size: int) -> ImageFont.FreeTypeFont:
    return ImageFont.truetype(io.BytesIO(RYE_TTF) if lang == "en" else HEITI, size)


def mix(t: float) -> tuple:
    return tuple(round(WALL[i] + (WALL_TOP[i] - WALL[i]) * t) for i in range(3))


def frame(shot: Image.Image, caption: str, lang: str) -> Image.Image:
    W, H = shot.size
    out = Image.new("RGB", (W, H), WALL)
    d = ImageDraw.Draw(out)
    for y in range(H):  # lamplight from above
        d.line([(0, y), (W, y)], fill=mix(max(0.0, 1 - y / (H * 0.6))))
    band = round(H * 0.19)
    scale = (H - band - round(H * 0.05)) / H
    sw, sh = round(W * scale), round(H * scale)
    small = shot.resize((sw, sh), Image.LANCZOS)
    x, y = (W - sw) // 2, band
    radius = round(H * 0.04)
    mask = Image.new("L", (sw, sh), 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, sw - 1, sh - 1], radius=radius, fill=255)
    border = round(H * 0.006)
    d.rounded_rectangle([x - border, y - border, x + sw + border, y + sh + border], radius=radius + border, fill=AMBER)
    out.paste(small, (x, y), mask)
    size = round(band * (0.5 if lang == "en" else 0.46))
    font = load_font(lang, size)
    while d.textlength(caption, font=font) > W * 0.9:
        size -= 4
        font = load_font(lang, size)
    d.text((W / 2, band / 2), caption, font=font, fill=AMBER, anchor="mm")
    return out


def crop(shot: Image.Image, w: int, h: int) -> Image.Image:
    """The centre of a shot at w:h, scaled to w x h."""
    W, H = shot.size
    cw = min(W, round(H * w / h))
    left = (W - cw) // 2
    return shot.crop((left, 0, left + cw, H)).resize((w, h), Image.LANCZOS)


def tall(shot: Image.Image, span: tuple) -> Image.Image:
    """A 1080x1920 event details image: the shot's span (fractions of its width) full-bleed at the
    top, fading into the wall; App Store text covers the lower part."""
    out = Image.new("RGB", (1080, 1920), WALL)
    part = shot.crop((round(shot.width * span[0]), 0, round(shot.width * span[1]), shot.height))
    h = round(part.height * 1080 / part.width)
    fade = Image.linear_gradient("L").rotate(180).resize((1080, h))  # opaque at the top
    fade = fade.point(lambda v: min(255, v * 3))
    out.paste(part.resize((1080, h), Image.LANCZOS), (0, 0), fade)
    return out


def events() -> None:
    """In-App Event art per language: a 1920x1080 card and a 1080x1920 details image per event."""
    dest = ROOT / "store" / "events"
    dest.mkdir(parents=True, exist_ok=True)
    for lang in CAPTIONS:
        for event, src, span in (
            ("daily", SRC / lang / "6.9" / "3-daily.png", (0.14, 0.86)),
            ("lny", SRC / "events" / f"{lang}-lny.png", (0.06, 0.56)),
        ):
            try:
                shot = Image.open(src).convert("RGB")
            except OSError as e:
                sys.exit(f"{src}: {e}")
            crop(shot, 1920, 1080).save(dest / f"{lang}-{event}-card.png")
            tall(shot, span).save(dest / f"{lang}-{event}-details.png")
    print("ok events")


def main() -> None:
    events()
    for lang, captions in CAPTIONS.items():
        for size_dir in sorted((SRC / lang).iterdir()):
            dest = ROOT / "store" / lang / size_dir.name
            dest.mkdir(parents=True, exist_ok=True)
            for png in sorted(size_dir.glob("*.png")):
                n = int(png.name.split("-")[0]) if png.name[0].isdigit() else 0
                try:
                    if 1 <= n <= len(captions):
                        frame(Image.open(png).convert("RGB"), captions[n - 1], lang).save(dest / png.name)
                    else:
                        shutil.copy(png, dest / png.name)
                except OSError as e:
                    sys.exit(f"{png}: {e}")
            print("ok", lang, size_dir.name)


if __name__ == "__main__":
    main()
