"""Draw og.png, the 1200x630 card that link previews show (iMessage, X, Slack, WhatsApp).
Dark card, the site mark on the left, the wordmark, the field tags, one line. Run after a rename."""
from PIL import Image, ImageDraw, ImageFont
import pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
W, H = 1200, 630
BG, INK, SOFT, GRID, CARDINAL = (15, 15, 15), (241, 241, 241), (170, 170, 170), (70, 70, 70), (177, 4, 14)
HELV = "/System/Library/Fonts/Helvetica.ttc"
MONO = "/System/Library/Fonts/Menlo.ttc"

img = Image.new("RGB", (W, H), BG)
d = ImageDraw.Draw(img)

# the mark: a rounded square with a grid and a circle, as in favicon.svg
x0, y0, s = 100, 175, 280
d.rounded_rectangle((x0, y0, x0 + s, y0 + s), radius=52, fill=(20, 20, 20), outline=(42, 42, 42), width=2)
step = s / 7
for i in range(1, 7):
    d.line((x0 + i * step, y0 + 8, x0 + i * step, y0 + s - 8), fill=GRID, width=2)
    d.line((x0 + 8, y0 + i * step, x0 + s - 8, y0 + i * step), fill=GRID, width=2)
cx, cy, r = x0 + s / 2, y0 + s / 2, 104
d.ellipse((cx - r, cy - r, cx + r, cy + r), outline=(255, 255, 255), width=9)

# the wordmark
bold = ImageFont.truetype(HELV, 74, index=1)
tx, ty = 424, 225
d.text((tx, ty), "applied", font=bold, fill=INK)
w1 = d.textlength("applied", font=bold)
d.text((tx + w1 + 6, ty), "theory.", font=bold, fill=CARDINAL)

# the fields
mono = ImageFont.truetype(MONO, 23)
for i, line in enumerate(["( AI )  ( ROBOTICS )  ( QUANTUM )  ( SPACE )", "( BIO )  ( HARDWARE )  ( NANOTECH )"]):
    d.text((tx, 338 + i * 40), line, font=mono, fill=(214, 214, 214))

# one line
reg = ImageFont.truetype(HELV, 26, index=0)
d.text((tx, 448), "The fundamental concepts behind the frontier technologies.", font=reg, fill=SOFT)

out = ROOT / "og.png"
img.save(out, optimize=True)
print("wrote", out, img.size)
