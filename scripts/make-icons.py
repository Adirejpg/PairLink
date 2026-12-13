"""Draws the PairLink app icons (two interlocking chain links on the brand gradient).

Run: python3 scripts/make-icons.py   (needs Pillow). Writes PNGs and favicon.ico to public/.
"""
from pathlib import Path
from PIL import Image, ImageChops, ImageDraw, ImageFilter

S = 2048  # draw large, then scale down for smooth edges
OUT = Path(__file__).resolve().parent.parent / "public"
VIOLET = (91, 75, 219)
CORAL = (240, 100, 60)


def gradient() -> Image.Image:
    """Diagonal violet-to-coral wash with a soft light patch at the top."""
    v = Image.linear_gradient("L")  # 0 at the top, 255 at the bottom
    g = ImageChops.add(v, v.rotate(90), scale=2).resize((S, S), Image.BICUBIC)  # (x+y)/2
    a = Image.new("RGB", (S, S), VIOLET)
    b = Image.new("RGB", (S, S), CORAL)
    bg = Image.composite(b, a, g)
    glow = Image.new("L", (S, S), 0)
    ImageDraw.Draw(glow).ellipse((-S * 0.2, -S * 0.45, S * 0.9, S * 0.45), fill=70)
    glow = glow.filter(ImageFilter.GaussianBlur(S * 0.12))
    return Image.composite(Image.new("RGB", (S, S), (255, 255, 255)), bg, glow)


def ring(cx: float, cy: float, scale: float) -> Image.Image:
    """Mask of one chain link: a stadium outline lying along the x axis."""
    L, H, t = 0.44 * S * scale, 0.23 * S * scale, 0.06 * S * scale
    m = Image.new("L", (S, S), 0)
    ImageDraw.Draw(m).rounded_rectangle(
        (cx - L / 2, cy - H / 2, cx + L / 2, cy + H / 2), radius=H / 2, outline=255, width=round(t)
    )
    return m


def links(scale: float) -> tuple[Image.Image, Image.Image]:
    """RGBA glyph (white links with soft shadows) and its own alpha, before rotation."""
    c, off = S / 2, 0.175 * S * scale
    a, b = ring(c - off, c, scale), ring(c + off, c, scale)

    def layer(m: Image.Image) -> Image.Image:
        shadow = ImageChops.offset(m, 0, round(0.014 * S * scale)).filter(ImageFilter.GaussianBlur(0.012 * S * scale))
        out = Image.new("RGBA", (S, S), (0, 0, 0, 0))
        out.paste((40, 20, 90, 110), mask=shadow)
        out.paste((255, 255, 255, 255), mask=m)
        return out

    a_over = Image.alpha_composite(layer(b), layer(a))  # A on top
    b_over = Image.alpha_composite(layer(a), layer(b))  # B on top
    # Interlock: A crosses over B above the centre line, under it below.
    top = Image.new("L", (S, S), 0)
    ImageDraw.Draw(top).rectangle((0, 0, S, c), fill=255)
    glyph = Image.composite(a_over, b_over, top)
    return glyph.rotate(45, resample=Image.BICUBIC, center=(c, c)), ImageChops.lighter(a, b)


def icon(size: int, *, scale: float, rounded: bool) -> Image.Image:
    bg = gradient().convert("RGBA")
    glyph, _ = links(scale)
    img = Image.alpha_composite(bg, glyph)
    if rounded:
        mask = Image.new("L", (S, S), 0)
        ImageDraw.Draw(mask).rounded_rectangle((0, 0, S - 1, S - 1), radius=round(S * 0.225), fill=255)
        img.putalpha(mask)
    return img.resize((size, size), Image.LANCZOS)


def main() -> None:
    OUT.mkdir(exist_ok=True)
    # "any" icons: rounded square, glyph fills most of it.
    for size in (192, 512):
        icon(size, scale=1.0, rounded=True).save(OUT / f"icon-{size}.png", optimize=True)
    # Maskable (Android crops to a circle or squircle): full bleed, glyph inside the safe zone.
    icon(512, scale=0.78, rounded=False).save(OUT / "icon-maskable-512.png", optimize=True)
    # iOS rounds the corners itself and dislikes transparency.
    icon(180, scale=0.95, rounded=False).convert("RGB").save(OUT / "apple-touch-icon.png", optimize=True)
    fav = icon(256, scale=1.1, rounded=True)
    fav.save(OUT / "favicon.ico", sizes=[(16, 16), (32, 32), (48, 48)])
    fav.resize((32, 32), Image.LANCZOS).save(OUT / "favicon-32.png", optimize=True)


if __name__ == "__main__":
    main()
