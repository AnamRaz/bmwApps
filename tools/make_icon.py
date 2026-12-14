"""Draws apps/artura_cluster/icon.png: uv run --no-project --with pillow python tools/make_icon.py"""
import math, os
from PIL import Image
N, S = 140, 4
W = N * S
im = Image.new('RGBA', (W, W), (0, 0, 0, 0)); px = im.load()
cx, cy, R = W / 2, W * 0.54, W * 0.41
mix = lambda a, b, t: tuple(round(a[i] + (b[i] - a[i]) * t) for i in range(3))
for y in range(W):
    for x in range(W):
        dx, dy = x - cx, y - cy; r = math.hypot(dx, dy)
        a = (math.degrees(math.atan2(dx, -dy)) + 135) / 270
        if not (0 <= a <= 1) or r > R: continue
        if a <= 0.7:      # the comet, up to the needle
            run = a / 0.7; body = max(0, (r - R * 0.6) / (R * 0.4)); al = max(body * body * run, (0.35 + 0.65 * run) if r > R * 0.93 else 0)
            c = mix((255, 138, 30), (255, 244, 226), run ** 2)
            if a > 0.688 and r > R * 0.58: c, al = (255, 255, 255), 1
        elif r > R * 0.93: c, al = ((255, 46, 38), 1) if a > 0.84 else ((150, 154, 160), 0.8)
        else: continue
        px[x, y] = c + (round(255 * min(1, al)),)
for i, c in enumerate(((79, 180, 255), (38, 84, 228), (232, 38, 45))):      # the M stripes
    for y in range(int(cy - W * 0.1), int(cy + W * 0.14)):
        x0 = cx - W * 0.15 + i * W * 0.105 - (y - cy) * 0.35
        for x in range(int(x0), int(x0 + W * 0.075)): px[x, y] = c + (255,)
im.resize((N, N), Image.LANCZOS).save(os.path.join(os.path.dirname(__file__), '..', 'apps', 'artura_cluster', 'icon.png'))
