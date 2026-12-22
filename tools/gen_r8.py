#!/usr/bin/env python3
"""
gen_r8.py - writes apps/bmw_cluster/hud/layouts/r8.json, the R8-style theme (M8 Cluster 1.4.0).

An original layout in the spirit of a mid-engine supercar's sport view, kept dark, clean and muted: one big
round rev counter in the middle (a black centre with the speed and the gear, a wide grey scale with big
numbers, a red zone and a slim red needle), the tire pressures round a car seen from above on the left, now
playing with a seek bar on the right (the engine readouts while nothing plays or after the BC button), a
slim bottom strip with the oil temperature and boost, a slim top line with the time and the range, and thin
upright bars for
the fuel (left) and the coolant (right). It is drawn by its own shader (lxdash, fed as the Apex dash, cdash),
in Saira (SIL OFL 1.1); no maker's logo, badge or artwork.

    python3 tools/gen_r8.py
"""
import json
import math
import os

OUT = os.path.join(os.path.dirname(__file__), '..', 'apps', 'bmw_cluster', 'hud', 'layouts', 'r8.json')

# the dial: centre, outer radius, band; 0 rpm at START deg (clockwise from 3 o'clock), SWEEP deg to 8000
# 1.4.0: bigger (R 288 to 380) and lower, so more of the ring shows, as on the owner's R8 reference
CX, CY, R, BAND = 960, 386, 380, 166
RI = R - BAND
START, SWEEP, THOUS = 150, 240, 8
NUM_R = R - 87            # the numbers' ring, in the band inside the marks
FOOT = 552                # the bottom strip's top rule
TOP = 8                   # the top line's values (before DY), just over the header rule
DIAL_FOOT = 612           # the dial is cut flat here (before DY), just above BMW's strip
# 1.3.0: the whole theme sits this much lower, so it reaches down to BMW's strip instead of leaving a gap above it
DY = 44
# the rev numbers grow as the needle nears them: this much of their size at rest, full size with the needle on them,
# growing over this many rpm either side
GROW_SMALL, GROW_REACH = 0.72, 1000
# 1.4.0: no M badge in the black centre (the owner's ask: keep it empty)
# 1.4.0: the side panels a little narrower (466 to 420), leaving room for the bigger dial
PW = 420
PL, PR = 110, 1810 - 420  # the left panel's outer edge, the right panel's inner edge
LX, RX = PL + PW // 2, PR + PW // 2   # the side panels' middles

WHITE = [236, 238, 242, 255]
DIM = [146, 149, 156, 255]
FAINT = [104, 107, 114, 255]
RED = [228, 38, 30, 255]
GREEN = [104, 214, 96, 255]


# the lx_* fonts' cell heights, read from the baked fonts: a text box is as tall as its font's cell
FONTS = os.path.join(os.path.dirname(__file__), '..', 'apps', 'bmw_cluster', 'hud', 'fonts')
CELL = {}
for _f in ('lx_num', 'lx_speed', 'lx_gear', 'lx_head', 'lx_small', 'lx_val', 'lx_unit', 'lx_tiny', 'lx_m'):
    with open(os.path.join(FONTS, _f + '.json')) as _fh:
        CELL[_f] = json.load(_fh)['cellHeight']


# 1.5.0 (the owner's ask: the bars read near hot while BMW's own coolant gauge sits mid): each temperature's normal
# band "mid" (deg C) fills the middle of its bar (hud.js gaugeFrac), as BMW's gauge holds its needle mid when warm.
# B58 (M340i): coolant runs about 90 (Sport) to 113 (Eco Pro, hot day), oil about 100 to 120. Red from oil 135 and
# coolant 122, placed the same way.
OIL_MID, COOL_MID = [100, 120], [90, 113]


def _frac(lo, hi, mid, v):
    if v < mid[0]:
        return 0.46 * (v - lo) / (mid[0] - lo)
    if v <= mid[1]:
        return 0.46 + 0.08 * (v - mid[0]) / (mid[1] - mid[0])
    return 0.54 + 0.46 * (v - mid[1]) / (hi - mid[1])


OIL_RED = round(_frac(50, 150, OIL_MID, 135), 3)
COOL_RED = round(_frac(40, 130, COOL_MID, 122), 3)


def text(id_, x, y, w, h, t, font, color=WHITE, align='center', **kw):
    h = CELL.get(font, h)
    d = {'id': id_, 'type': 'text', 'z': 5, 'x': int(round(x)), 'y': int(round(y)), 'w': w, 'h': h, 'text': t,
         'font': font, 'color': color, 'align': align}
    d.update(kw)
    return d


def icon(id_, name, x, y, w, h, color=WHITE, **kw):
    d = {'id': id_, 'type': 'icon', 'icon': name, 'z': 5, 'x': x, 'y': y, 'w': w, 'h': h, 'color': color}
    d.update(kw)
    return d


def main():
    W = []
    np, eng = 'media&!bcAlt', '!media|bcAlt'
    bars = [
        # the song's seek bar: a thin line with a dot, only while something plays and BC isn't on the readouts
        {'x': PR + 16, 'y': 396, 'w': PW - 40, 'signal': 'mediaPct', 'min': 0, 'max': 100, 'red': 1, 'h': 4,
         'style': 'seek', 'showWhen': np},
        # the bottom strip: oil temperature (left) and boost (right), segmented, on the strip's top rule
        {'x': 128, 'y': FOOT, 'w': 300, 'signal': 'oil', 'min': 50, 'max': 150, 'mid': OIL_MID, 'red': OIL_RED, 'h': 6},
        {'x': 1492, 'y': FOOT, 'w': 300, 'signal': 'boost', 'min': 0, 'max': 1.4, 'red': 1, 'h': 6},
        # the sides: coolant (C to H, red at the top) and fuel (E to F, red at the bottom), short dashes upright
        # (1.3.0, the owner's ask: fuel on the left, coolant on the right, both a little smaller)
        {'x': 44, 'y': 470, 'w': 210, 'signal': 'fuel', 'min': 0, 'max': 1, 'red': -0.125, 'h': 18, 'style': 'stack'},
        {'x': 1876, 'y': 470, 'w': 210, 'signal': 'coolant', 'min': 40, 'max': 130, 'mid': COOL_MID, 'red': COOL_RED, 'h': 18, 'style': 'stack'},
    ]
    lines = [
        [140, 64, 670, 64], [1250, 64, 1780, 64],                 # the header rule, broken round the dial
        [PL, 190, PL + PW, 190], [PL + PW + 20, 136, PL + PW + 20, 470],   # tyres: under the heading, the divider
        [PR, 190, PR + PW, 190], [PR - 20, 136, PR - 20, 470],              # now playing: the same, mirrored
        [100, FOOT, 580, FOOT], [1340, FOOT, 1820, FOOT],          # the bottom strip's top rule (1.4.0: shorter, round the bigger dial)
    ]
    W.append({'id': 'dash', 'type': 'cdash', 'shader': 'lxdash', 'class': 'content', 'z': 1, 'x': 0, 'y': 0, 'w': 1920, 'h': 660,
              'tach': [CX, CY, R, BAND, START, SWEEP, THOUS], 'zones': [6800, 6800], 'panels': [100, 1820, 112, DIAL_FOOT],
              'bars': bars, 'lines': lines, 'glow': [0, 0, 0, 0], 'car': [LX, 330, 52, 106], 'carAlways': True,
              'hole': [CX - RI + 6, CY - RI + 6, 2 * RI - 12, 2 * RI - 12], 'holeWhen': 'mapUp', 'holeInset': 0,
              'holeFeather': 24, 'holeFoot': 1})

    # the rev counter's big numbers, 0..8, in the band (the red block starts just before the 7, so the 7 sits in it, as
    # the photo's 9 does)
    for k in range(THOUS + 1):
        a = math.radians(START + SWEEP * k / THOUS)
        x, y = CX + NUM_R * math.cos(a), CY + NUM_R * math.sin(a)
        W.append(text('rpm%d' % k, x - 48, y - CELL['lx_num'] / 2, 96, 0, str(k), 'lx_num', WHITE, rate=33,
                      grow=[k * 1000, GROW_SMALL, GROW_REACH]))

    # the scale's note curved round the black centre's top, in the darker ring just outside it, as on the owner's R8 photo
    # (1.3.0; "arc" [cx, cy, r] in the box)
    hide = '!mapUp'
    W.append(dict(text('rpm_u', CX - 120, CY - RI - 34, 240, 0, '1/min x 1000', 'lx_tiny', [170, 173, 180, 255], rate=2000),
                  h=48, arc=[120, RI + 34, RI + 11], spacing=0.5))
    # the black centre: the speed and its unit, the gear big (no drive mode: BMW's strip has it; no badge: 1.4.0)
    W.append(text('speed_u', CX - 80, CY - 32, 160, 0, '{{u:speed}}', 'lx_small', WHITE, rate=2000, toggle=hide))
    W.append(text('speed', CX - 150, CY - 62 - CELL['lx_speed'] / 2, 300, 0, '{{speed}}', 'lx_speed', WHITE, rate=45, own=True, conn=2, toggle=hide))
    W.append(text('gear', CX - 90, CY + 44 - CELL['lx_gear'] / 2, 180, 0, '{{gearnum}}', 'lx_gear', WHITE, rate=45, own=True, conn=2, toggle=hide,
                   hotWhen='lit'))
    # map view: the map fills the centre; the speed and the gear sit in its dark foot
    W.append(text('speed_m', CX - 150, CY + RI - 80, 160, 56, '{{speed}}', 'lx_speed', WHITE, align='right', rate=45,
                  own=True, conn=2, toggle='mapUp'))
    W.append(text('gear_mp', CX + 30, CY + RI - 80, 90, 56, '{{gearnum}}', 'lx_speed', WHITE, align='left', rate=45, hotWhen='lit',
                  own=True, conn=2, toggle='mapUp'))

    # left: the tire pressures round the car seen from above
    W.append(text('tyre_head', PL, 136, PW, 41, 'Tire pressure', 'lx_head', WHITE, rate=2000))
    W.append(icon('tyre_car', 'carTop', LX - 58, 222, 116, 216))
    for k, (side, y) in {'FL': ('l', 246), 'FR': ('r', 246), 'RL': ('l', 366), 'RR': ('r', 366)}.items():
        if side == 'l':
            vx, ux, ax = LX - 196, LX - 106, 'right'
        else:
            vx, ux, ax = LX + 72, LX + 162, 'left'
        W.append(text('tp_' + k, vx, y, 86, 30, '{{tyreP:%s}}' % k, 'lx_val', GREEN, align='right', rate=1000))
        W.append(text('tpu_' + k, ux, y + 3, 50, 29, '{{u:pressure}}', 'lx_unit', GREEN, align='left', rate=2000))
        W.append(text('tt_' + k, vx, y + 34, 86, 30, '{{tyreT:%s}}' % k, 'lx_val', WHITE, align='right', rate=1000))
        W.append(text('ttu_' + k, ux, y + 37, 50, 29, '{{u:temp}}', 'lx_unit', WHITE, align='left', rate=2000))

    # right: now playing (title, artist, seek bar) while something plays; the engine readouts otherwise or after BC
    W.append(text('np_head', PR, 136, PW, 41, 'Now playing', 'lx_head', WHITE, conn=1, showWhen=np, rate=2000))
    W.append(icon('np_i', 'note', RX - 26, 226, 52, 52, DIM, conn=1, showWhen=np))
    W.append(text('np_title', PR + 16, 300, PW - 32, 36, '{{mediaTitle}}', 'lx_head', WHITE, conn=1, showWhen=np, ellipsis=True))
    W.append(text('np_artist', PR + 16, 344, PW - 32, 27, '{{mediaArtist}}', 'lx_small', DIM, conn=1, showWhen=np, ellipsis=True))
    W.append(text('eng_head', PR, 136, PW, 41, 'Engine', 'lx_head', WHITE, conn=1, showWhen=eng, rate=2000))
    rows = [('Oil', '{{oil}}', '{{u:temp}}'), ('Coolant', '{{coolant}}', '{{u:temp}}'), ('Boost', '{{boost}}', '{{u:boostLc}}')]
    for i, (lab, val, unit) in enumerate(rows):
        y = 230 + i * 70
        W.append(text('eng_l%d' % i, PR + 30, y + 2, 180, 27, lab, 'lx_small', DIM, align='left', conn=1, showWhen=eng, rate=2000))
        W.append(text('eng_v%d' % i, PR + 200, y, 120, 30, val, 'lx_val', WHITE, align='right', conn=1, showWhen=eng, rate=200))
        W.append(text('eng_u%d' % i, PR + 328, y + 3, 70, 29, unit, 'lx_unit', DIM, align='left', conn=1, showWhen=eng, rate=2000))

    # the bottom strip: oil temperature under its bar, boost under its bar
    W.append(text('oil_v', 188, 568, 100, 30, '{{oil}}', 'lx_val', WHITE, align='right'))
    W.append(text('oil_u', 292, 571, 40, 29, '{{u:temp}}', 'lx_unit', WHITE, align='left', rate=2000))
    W.append(icon('oil_i', 'oilcan', 344, 568, 52, 30, DIM))
    W.append(icon('boost_i', 'turbo', 1540, 568, 32, 32, DIM))
    W.append(text('boost_v', 1584, 568, 90, 30, '{{boost}}', 'lx_val', WHITE, align='right', rate=200))
    W.append(text('boost_u', 1678, 571, 50, 29, '{{u:boostLc}}', 'lx_unit', WHITE, align='left', rate=2000))

    # the top line (1.4.0, the owner's ask, as on the R8): the time and the outside temperature left of the dial, the range
    # right of it, above the header rule that separates them from the panels. They sit as far out as the car's hood allows
    # (visible.js HOOD: further out the hood hides y 52 on the car). BMW's own time, range and outside temperature in its
    # strip are covered ("hideStripInfo").
    W.append(text('top_time', 410, TOP, 120, 30, '{{time}}', 'lx_val', WHITE, align='right', rate=1000))
    W.append(text('top_ampm', 534, TOP + 3, 40, 29, '{{ampmLc}}', 'lx_unit', WHITE, align='left', rate=1000))
    W.append(text('top_out', 584, TOP, 90, 30, '{{ambientN}}', 'lx_val', WHITE, align='right', rate=1000))
    W.append(text('top_out_u', 678, TOP + 3, 40, 29, '{{u:temp}}', 'lx_unit', WHITE, align='left', rate=2000))
    W.append(icon('top_range_i', 'fuel', 1290, TOP, 30, 30, DIM))
    W.append(text('top_range', 1328, TOP, 100, 30, '{{range}}', 'lx_val', WHITE, align='right', rate=1000))
    W.append(text('top_range_u', 1432, TOP + 3, 40, 29, '{{u:distLc}}', 'lx_unit', WHITE, align='left', rate=2000))

    # the side bars' ends: E / F by the fuel (left), C / H by the coolant (right)
    W.append(text('fuel_f', 26, 226, 36, 27, 'F', 'lx_small', DIM, rate=2000))
    W.append(text('fuel_e', 26, 478, 36, 27, 'E', 'lx_small', RED, rate=2000))
    W.append(icon('fuel_i', 'fuel', 72, 340, 30, 30, DIM))
    W.append(text('cool_h', 1858, 226, 36, 27, 'H', 'lx_small', RED, rate=2000))
    W.append(text('cool_c', 1858, 478, 36, 27, 'C', 'lx_small', DIM, rate=2000))
    W.append(icon('cool_i', 'coolant', 1818, 340, 30, 30, DIM, conn=1))

    # everything above BMW's strip moves down DY
    for w in W:
        w['y'] += DY if w['type'] != 'cdash' else 0
    d = W[0]
    d['tach'][1] += DY
    d['panels'][2] += DY
    d['panels'][3] += DY
    for b in d['bars']:
        b['y'] += DY
    d['lines'] = [[l[0], l[1] + DY, l[2], l[3] + DY] for l in d['lines']]
    d['car'][1] += DY
    d['hole'][1] += DY

    # BMW's bottom strip: left clear by default ("keepStrip"); covered and redrawn with it off
    W += [
        # BMW's drive mode words (SPORT INDIVIDUAL) beside its gear letter, covered unless "Hide BMW's drive mode words" is off
        {'id': 'mode_cover', 'type': 'fill', 'class': 'content', 'z': 0, 'x': 1214, 'y': 660, 'w': 160, 'h': 60, 'color': 'bg',
         'toggle': 'hideDriveMode'},
        # 1.4.0: BMW's time (far left), range (left of the middle) and outside temperature (right) covered, since the top line
        # shows them, unless "Hide BMW's time, range and outside temperature" is off
        {'id': 'time_cover', 'type': 'fill', 'class': 'content', 'z': 0, 'x': 40, 'y': 660, 'w': 320, 'h': 60, 'color': 'bg',
         'toggle': 'hideStripInfo'},
        {'id': 'range_cover', 'type': 'fill', 'class': 'content', 'z': 0, 'x': 760, 'y': 660, 'w': 320, 'h': 60, 'color': 'bg',
         'toggle': 'hideStripInfo'},
        {'id': 'out_cover', 'type': 'fill', 'class': 'content', 'z': 0, 'x': 1560, 'y': 660, 'w': 300, 'h': 60, 'color': 'bg',
         'toggle': 'hideStripInfo'},
        {'id': 'strip_cover_l', 'type': 'fill', 'class': 'content', 'z': 0, 'x': 0, 'y': 660, 'w': 1214, 'h': 60, 'color': 'bg', 'stripRow': 'l'},
        {'id': 'strip_cover_r', 'type': 'fill', 'class': 'content', 'z': 0, 'x': 1525, 'y': 660, 'w': 395, 'h': 60, 'color': 'bg', 'stripRow': 'r'},
    ]

    lay = {
        'schemaVersion': 2, 'name': 'R8', 'theme': 'apex',
        '_about': 'M8 Cluster 1.5.0: the R8-style theme, made by tools/gen_r8.py (edit that, not this file). An original '
                  'layout drawn by its own shader (lxdash, fed as the Apex dash): one big round rev counter, tires on the '
                  'left, now playing with a seek bar on the right, oil and boost along the bottom, the time and range along the top, fuel (left) and coolant (right) at the sides. '
                  'No maker logos or artwork.',
        'widgets': W,
    }
    with open(OUT, 'w') as f:
        json.dump(lay, f, indent=1)
        f.write('\n')
    print('wrote', os.path.normpath(OUT), len(W), 'widgets')


if __name__ == '__main__':
    main()
