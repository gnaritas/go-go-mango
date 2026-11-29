#!/usr/bin/env python3
"""make_og.py — og.png 1200x630 share card for Go Go Mango (West Seattle, Seattle WA).
Deep mango-leaf green field with a ripe-mango radial glow top-right, a large
mango fruit with leaf at right, letterspaced serif wordmark, mono kicker above,
menu-line subline, and an address rail along the bottom. Shop identity only —
no builder tokens. Hard fit + overlap assertions."""
import os
from PIL import Image, ImageDraw, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "public", "og.png")

W, H = 1200, 630
LEAF = (28, 53, 39)
LEAF2 = (37, 68, 53)
CREAM = (251, 243, 227)
MANGO = (239, 139, 12)
MANGO3 = (247, 189, 60)
RIPE = (255, 176, 59)
GREENLEAF = (63, 157, 99)
DIMRX = (169, 188, 175)

def SERIF(size, bold=True):
    cands = [
        "/System/Library/Fonts/Supplemental/Iowan Old Style Bold.ttf" if bold else "/System/Library/Fonts/Supplemental/Iowan Old Style Roman.ttf",
        "/System/Library/Fonts/Supplemental/Georgia Bold.ttf" if bold else "/System/Library/Fonts/Supplemental/Georgia.ttf",
        "/System/Library/Fonts/Times.ttc",
    ]
    for c in cands:
        if os.path.exists(c):
            try:
                return ImageFont.truetype(c, size)
            except OSError:
                continue
    return ImageFont.load_default()

def MONO(size):
    cands = [
        "/System/Library/Fonts/Menlo.ttc",
        "/System/Library/Fonts/Supplemental/Menlo.ttc",
    ]
    for c in cands:
        if os.path.exists(c):
            try:
                return ImageFont.truetype(c, size)
            except OSError:
                continue
    return ImageFont.load_default()

def letterspaced(dr, xy, text, font, fill, tracking):
    x, y = xy
    box = [x, y, x, y]
    for ch in text:
        dr.text((x, y), ch, font=font, fill=fill)
        l, t, r, b = dr.textbbox((x, y), ch, font=font)
        box[0] = min(box[0], l); box[1] = min(box[1], t)
        box[2] = max(box[2], r); box[3] = max(box[3], b)
        x += dr.textlength(ch, font=font) + tracking
    return box

img = Image.new("RGB", (W, H), LEAF)
dr = ImageDraw.Draw(img)

# glow field: ripe-mango radial top-right, deeper leaf bottom-left
dr.ellipse((-280, 380, 700, 1000), fill=LEAF2)      # soft deep corner
dr.ellipse((740, -340, 1480, 400), fill=(52, 88, 62))
dr.ellipse((920, -240, 1380, 220), fill=(84, 122, 74))
dr.ellipse((1020, -170, 1320, 120), fill=(140, 168, 86))
dr.ellipse((1085, -110, 1275, 60), fill=(196, 190, 96))
dr.ellipse((1135, -60, 1245, 18), fill=(233, 196, 110))

# mango fruit, right side (behind text rail, clear of wordmark zone x<700)
mx0, my0, mx1, my1 = 860, 205, 1165, 490
dr.ellipse((mx0, my0, mx1, my1), fill=(214, 116, 10))       # mango edge shade
dr.ellipse((mx0 + 8, my0 + 8, mx1 - 8, my1 - 8), fill=MANGO)
dr.ellipse((mx0 + 34, my0 + 22, mx1 - 40, my1 - 55), fill=RIPE)
dr.ellipse((mx0 + 72, my0 + 46, mx1 - 120, my1 - 120), fill=MANGO3)
# leaf on stem
dr.polygon([(1000, 214), (1082, 168), (1146, 196), (1064, 240)], fill=GREENLEAF)
dr.line([(1000, 214), (1064, 240)], fill=LEAF, width=3)

# kicker
kf = MONO(24)
kbox = dr.textbbox((72, 86), "WEST SEATTLE TRIANGLE  ·  SEATTLE, WA", font=kf)
dr.text((72, 86), "WEST SEATTLE TRIANGLE  ·  SEATTLE, WA", font=kf, fill=MANGO3)
assert kbox[2] < 700, "kicker overruns fruit zone"

# wordmark — two stacked lines, letterspaced serif
sf = SERIF(112)
b1 = letterspaced(dr, (70, 150), "GO GO", sf, CREAM, 10)
b2 = letterspaced(dr, (70, 278), "MANGO", sf, MANGO, 10)
assert b1[2] < 760 and b2[2] < 760, "wordmark overruns fruit"
assert b1[3] < 270 and b2[1] > 265, "line spacing broken"
# fruit/wordmark clearance
assert b2[2] < mx0 + 40, "wordmark touches fruit"

# subline — two short lines, both must clear the fruit zone (x < mx0)
subf = SERIF(38, bold=False)
sub_lines = ["Mango sticky rice  ·  Crepes  ·  Panini", "Vietnamese coffee  ·  Matcha  ·  Boba  ·  Smoothies"]
sbox_top = None
for i, line in enumerate(sub_lines):
    box = dr.textbbox((72, 415 + i * 52), line, font=subf)
    dr.text((72, 415 + i * 52), line, font=subf, fill=(235, 228, 210))
    assert box[2] < mx0 - 20, f"subline {i} overruns fruit zone: {box[2]}"
    if sbox_top is None:
        sbox_top = box
    assert box[1] > b2[3] + 10, "subline touches wordmark"
sbox = dr.textbbox((72, 415), "Mango sticky rice  ·  Crepes  ·  Panini", font=subf)

# address rail
dr.rectangle((0, 545, W, H), fill=(20, 40, 28))
rf = MONO(21)
r1 = "4415 FAUNTLEROY WAY SW   ·   TUE–SUN FROM 10 A.M.   ·   CLOSED MONDAYS"
rbox = dr.textbbox((72, 570), r1, font=rf)
dr.text((72, 570), r1, font=rf, fill=DIMRX)
assert rbox[2] < 1140 and rbox[3] < 622, "rail text fit"

img.save(OUT, "PNG", optimize=True)
print("wrote", OUT, os.path.getsize(OUT), "bytes")
