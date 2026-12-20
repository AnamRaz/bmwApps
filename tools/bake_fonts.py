#!/usr/bin/env python3
"""Bakes Saira (SIL OFL 1.1) into 8-bit coverage atlases: apps/artura_cluster/fontdata.js.

    uv run --no-project --with pillow python tools/bake_fonts.py

The head unit has no font rasteriser the app can use, so every size is baked here once.
Sizes are given as the height of a capital letter in panel pixels.
"""
import base64, json, os, zlib
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TTF = os.path.join(ROOT, 'tools', 'fonts-src', 'Saira[wdth,wght].ttf')
OUT = os.path.join(ROOT, 'apps', 'artura_cluster', 'fontdata.js')
TEXT = ''.join(chr(c) for c in range(32, 127)) + '°·–×'
DIGITS = '0123456789'
# name: (capital height px, weight 100..900, width 50..125, characters)
FONTS = {
    'xs': (11, 600, 87.5, TEXT),        # labels
    'sm': (15, 500, 87.5, TEXT),        # units, rows
    'md': (20, 600, 87.5, TEXT),        # values
    'lg': (25, 600, 87.5, TEXT),        # dial numbers
    'speedL': (126, 250, 87.5, DIGITS + '-'),
    'speedS': (78, 250, 87.5, DIGITS + '-'),
    'speedB': (62, 650, 125, DIGITS + '-'),              # beside the gear in the 720S and Senna looks
    'gearL': (168, 450, 87.5, DIGITS + 'PRNDSM-'),
    'gearS': (52, 500, 87.5, DIGITS + 'PRNDSM-'),
    'gearXL': (232, 450, 87.5, DIGITS + 'PRNDSM-'),     # Shift focus
}
PAD = 1


def font_at(cap, weight, width):
    """The pixel size whose capital H is `cap` high."""
    def make(px):
        f = ImageFont.truetype(TTF, px)
        f.set_variation_by_axes([weight, width])
        return f
    def h(px):
        b = make(px).getbbox('H', anchor='ls')
        return b[3] - b[1]
    px = cap
    while h(px) < cap:
        px += 1
    return make(px), px


def bake(cap, weight, width, chars):
    f, px = font_at(cap, weight, width)
    boxes = {c: f.getbbox(c, anchor='ls') for c in chars}
    tall = max(b[3] - b[1] for b in boxes.values())
    maxw = 2048 if cap > 40 else 512
    x = y = 0
    glyphs, row, place, w = {}, tall + PAD, {}, 0
    for c in chars:
        b = boxes[c]
        gw = b[2] - b[0]
        if x + gw + PAD > maxw:
            x, y = 0, y + row
        place[c] = (x, y)
        x += gw + PAD
        w = max(w, x)
    im = Image.new('L', (w, y + row), 0)
    d = ImageDraw.Draw(im)
    for c in chars:
        b, (gx, gy) = boxes[c], place[c]
        d.text((gx - b[0], gy - b[1]), c, font=f, fill=255, anchor='ls')
        glyphs[ord(c)] = [gx, gy, b[2] - b[0], b[3] - b[1], b[0], b[1], round(f.getlength(c), 2)]
    return {'w': im.width, 'h': im.height, 'cap': cap, 'px': px, 'glyphs': glyphs,
            'data': base64.b64encode(zlib.compress(im.tobytes(), 9)).decode()}


def main():
    out = {n: bake(*a) for n, a in FONTS.items()}
    with open(OUT, 'w', encoding='utf-8', newline='\n') as fh:
        fh.write("'use strict';\n// Made by tools/bake_fonts.py from Saira, Copyright 2020 The Saira Project Authors, SIL OFL 1.1 (see NOTICE). Do not edit.\n")
        fh.write('module.exports = ' + json.dumps(out, separators=(',', ':')) + ';\n')
    for n, f in out.items():
        print(n, f['w'], 'x', f['h'], 'px', f['px'])
    print(os.path.getsize(OUT) // 1024, 'KiB')


if __name__ == '__main__':
    main()
