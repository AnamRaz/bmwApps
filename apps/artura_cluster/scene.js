'use strict';
/**
 * scene.js - what each look draws and where, traced from photographs of the McLaren Artura's display (README,
 * "Where the design comes from") and scaled to the 1920x720 cluster.
 *
 *   build(art, o) draws the static picture into art and returns the live parts:
 *   { dial | strip, lamps, pow, bars, left, turnL, turnR, digits: where each moving layer goes and its shader,
 *     cells: [{ id, x, y, w, h, ms, key(), draw(art) }] text that changes, redrawn into art when key() does }
 *
 *   o = { look, get(key), feed, units, mode, scheme, zones: { yellow, red, cut }, max, panel }
 *
 * What the car hides: the hood curve across the top, BMW's seat belt light (587..626, 663..700) and BMW's own gear
 * letter (1380..1460, 660..720), which stays uncovered unless hideGear is on: on some cars BMW answers a covered letter
 * with a black box over the dash (seen at 1406..1597, 342..419 with Cluster Themes). BMW draws its warning lights over us, and its turn signals too
 * (about 742..822 and 1098..1178, 22..69, as idv7lol's VDO theme frames them): they can't be moved, so ours are extra.
 */
const { PAL, CUT, font, textWidth } = require('./art');
const { LIST, MIDDLE, read, text, isNum } = require('./gauges');
const { MODES, SLOTS } = require('./styles');
const icons = require('./icons');
const shaders = require('./shaders');

const W = 1920, H = 720, CX = 960, CY = 361, R = 312;
const GEAR_WINDOW = [1380, 660, 1460, 720], NO_WINDOW = [-2, -2, -1, -1];      // NO_WINDOW: off the screen, all black
const CAMERA = [760, 0, 1160, 110];                       // the driver camera on newer cars
const BARS = [{ c: 1396, w: 16 }, { c: 1488, w: 16 }, { c: 1604, w: 48 }, { c: 1718, w: 48 }], BAR_Y = 256, BAR_H = 150;
const GLOW = 26;                                         // room around the bars for full boost's glow
const TURN = { w: 88, h: 68, pad: 8 };                     // our turn signals
const LAMPS = 15;
const RAD = Math.PI / 180;

const polar = (a, r) => [CX + Math.sin(a * RAD) * r, CY - Math.cos(a * RAD) * r];
const mirror = (pts) => pts.map((p) => [2 * CX - p[0], p[1]]);
const FRAME = 2.2;
/** The colour of a value that is this well (gauges.js judge). */
const tone = (state, ok) => ({ hot: PAL.HOT, warn: PAL.WARN, cold: PAL.COLD, none: PAL.DIM }[state] || (ok === undefined ? PAL.TEXT : ok));

/**
 * The shifter programme the car reports: S (lever over), M (shifting by hand), D otherwise. It comes from MDrive's
 * gearbox display signal (not only M cars send it), or from the gearbox status. mode: only for the demo drive.
 */
function program(feed, mode) {
    if (feed.demo()) return { sport: 'S', plus: 'S', individual: 'M' }[mode] || 'D';
    const p = feed.program || feed.car.data().program;
    return p === 'S' || p === 'M' ? p : 'D';
}
/** What the gear shows: 1..9, P, R, N; the programme while the car stands in D with no gear in; '-' when it hasn't said. */
function gearText(d, prog) {
    if (d.stage === 'P' || d.stage === 'R' || d.stage === 'N') return d.stage;
    if (d.gear > 0) return String(d.gear);
    if (d.gear === -1) return 'R';
    return d.stage === 'D' ? prog : d.gear === 0 ? 'N' : '-';
}

/**
 * A baked font as rows of glyphs on a shared baseline, for the digits shader: h high each, tall in all. A glyph's x is
 * its place in the row plus ROW for every row above it (the cluster takes pictures up to 2048 pixels wide).
 * ALIGN: the cluster's graphics read each line of a one-byte picture from the next multiple of 4 bytes. With any other
 * width every line starts a little further off, and the picture falls apart into slanted stripes (seen on a car).
 */
const ROW = 4096, WIDEST = 2048;
const sheets = {};
function sheet(name) {
    if (sheets[name]) return sheets[name];
    const f = font(name), codes = Object.keys(f.glyphs), top = Math.min.apply(null, codes.map((c) => f.glyphs[c][5]));
    const h = Math.max.apply(null, codes.map((c) => f.glyphs[c][5] + f.glyphs[c][3])) - top;
    let pen = 0, row = 0, w = 0;
    const at = {};
    codes.forEach((c) => {
        const gw = f.glyphs[c][2];
        if (pen + gw + 1 > WIDEST) { pen = 0; row++; }
        at[c] = { x: pen + row * ROW, w: gw, ox: f.glyphs[c][4], adv: f.glyphs[c][6] };
        pen += gw + 1; w = Math.max(w, pen);
    });
    w = Math.min(WIDEST, Math.ceil(w / 64) * 64);          // whole words a line: see ALIGN
    const tall = h * (row + 1), px = Buffer.alloc(w * tall);
    codes.forEach((c) => {
        const g = f.glyphs[c], r = Math.floor(at[c].x / ROW), x = at[c].x - r * ROW;
        for (let y = 0; y < g[3]; y++) f.px.copy(px, (y + g[5] - top + r * h) * w + x, (g[1] + y) * f.w + g[0], (g[1] + y) * f.w + g[0] + g[2]);
    });
    sheets[name] = { w, h, tall, top, at, px, cap: f.cap };
    return sheets[name];
}
/** Text centred on cx as [[place, sheet x, width] ...] for the digits shader (n entries, unused ones off the layer). */
function layText(name, str, cx, n) {
    const s = sheet(name), out = [];
    let w = 0;
    for (let i = 0; i < str.length; i++) w += (s.at[str.charCodeAt(i)] || { adv: 0 }).adv;
    let pen = cx - w / 2;
    for (let i = 0; i < str.length && out.length < n; i++) {
        const g = s.at[str.charCodeAt(i)];
        if (!g) continue;
        out.push([Math.round(pen + g.ox), g.x, g.w]);
        pen += g.adv;
    }
    while (out.length < n) out.push([-9999, 0, 0]);
    return out;
}

function build(art, o) {
    const look = o.look, get = o.get, feed = o.feed, u = o.units, track = look === 'track';
    const camera = get('cameraNotch') === true, strip = get('keepStrip') !== true;       // strip: the bottom 60 px are ours
    // the middle: 'look' (Sport and Track the gear, else the speed), 'speed', 'gear', 'power' (a meter round the speed),
    // 'shift' (the gear as big as it gets, big shift lights) or 'minimal' (the speed and the gear, nothing more)
    const centre = get('centre') || 'look', huge = centre === 'shift', meter = centre === 'power', minimal = centre === 'minimal';
    const bigGear = centre === 'gear' || huge || (centre === 'look' && (look === 'sport' || track));
    const cells = [], out = { cells };
    const label = (s, x, y, opt) => art.text('xs', s, x, y, PAL.DIM, Object.assign({ align: 'center', spacing: 1 }, opt));
    const cell = (id, x, y, w, h, ms, key, draw) => cells.push({ id, x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h), ms, key, draw });
    const keyOf = (id) => () => { const r = read(id, feed, get, u); return r.text + r.state; };
    const value = (id, x, y, a, f, align) => {
        const r = read(id, feed, get, u), pal = tone(r.state);
        const wu = r.unit ? textWidth('sm', r.unit) + (r.unit[0] === '°' || r.unit === '%' ? 2 : 6) : 0, wv = textWidth(f, r.text);
        const at = align === 'right' ? x - wu - wv : align === 'left' ? x : x - (wu + wv) / 2;
        a.text(f, r.text, at, y, pal);
        if (r.unit) a.text('sm', r.unit, at + wv + (wu - textWidth('sm', r.unit)), y, PAL.DIM);
    };

    /* ---------- the frame ---------- */
    const top = track && !camera ? 172 : 140;
    const L = [[140, top], [582, top], [624, top + 26]], LB = [[246, 621], [596, 621], [630, 592]];
    [L, LB, mirror(L), mirror(LB)].forEach((p) => art.path(p, FRAME, PAL.LINE));
    const up = [[762, 225], [804, 253], [1116, 253], [1158, 225]], low = [[762, 502], [804, 474], [1116, 474], [1158, 502]];
    if (!track && !minimal && !meter) art.path(up, FRAME, PAL.LINE);
    if (!minimal && !huge) art.path(low, FRAME, PAL.LINE);

    /* ---------- the rev counter ---------- */
    const steps = Math.round(o.max / 1000), from = (at, z) => at >= z - 1e-6;
    const zone = (at) => (from(at, o.zones.red) ? PAL.HOT : from(at, o.zones.yellow) ? PAL.WARN : null);      // the colour of a place on the scale, null before the zones
    if (track) {
        const x0 = camera ? 680 : 480, w = W - 2 * x0, y0 = camera ? 142 : 62, h = camera ? 32 : 46;
        out.strip = { x: x0, y: y0, w, h, fs: shaders.strip({ w, h }) };
        art.path([[x0 - 30, y0 + h - 18], [x0 - 12, y0 + h + 4], [x0 + w + 12, y0 + h + 4], [x0 + w + 30, y0 + h - 18]], FRAME, PAL.LINE);
        for (let i = 0; i <= steps * 2; i++) {
            const x = x0 + w * i / (steps * 2), pal = zone(i / (steps * 2)) || PAL.TEXT, major = i % 2 === 0;
            art.line(x, y0 + h + 4, x, y0 + h + (major ? 14 : 9), major ? 2.4 : 1.6, pal, major ? 1 : 0.6);
            if (major) art.text(camera ? 'md' : 'lg', i / 2, x, y0 + h + (camera ? 38 : 46), pal, { align: 'center' });
        }
        if (!camera) label('RPM x1000', CX, 178);
        if (get('shiftStyle') !== 'off') out.lamps = huge && !camera ? { x: x0, y: y0 - 36, w, h: 32 } : { x: x0, y: y0 - (camera ? 26 : 32), w, h: camera ? 18 : 22 };
        out.pow = get('powerArc') && strip && !meter ? { x: 780, y: 672, w: 360, h: 6, fs: shaders.rows({ w: 360, h: 6, rows: [0], bh: 6 }) } : null;
    } else {
        const arc = get('powerArc') && strip && !meter;
        out.dial = { x: CX - 326, y: CY - 318, w: 652, h: 648, fs: shaders.dial({ w: 652, h: 648, cx: 326, cy: 318, r: R, look, arc }) };
        for (let i = 0; i <= steps; i++) {
            const a = 225 + 270 * i / steps, in_ = zone(i / steps), pal = in_ === null ? PAL.TEXT : in_;
            const p = polar(a, look === 'electric' ? 252 : look === 'sport' ? 248 : 270), cap = look === 'electric' ? 'md' : 'lg';
            art.text(cap, i, p[0], p[1] + (cap === 'lg' ? 12.5 : 10), look === 'electric' && in_ === null ? PAL.DIM : pal, { align: 'center' });
            if (look === 'sport') {
                const n = i < steps ? 5 : 1;
                for (let k = 0; k < n; k++) {
                    const at = (i + k / 5) / steps, b = 225 + 270 * at, z = zone(at);
                    if (k && from(at, o.zones.cut)) continue;             // the stripes are there
                    const q = polar(b, R - 3), s = polar(b, R - (k ? 15 : 28));
                    art.line(q[0], q[1], s[0], s[1], k ? 1.7 : 3.2, z === null ? PAL.TEXT : z, k ? 0.75 : 1);
                }
            } else if (look === 'comfort') {
                const q = polar(a, R - 12), s = polar(a, R - 22);
                art.line(q[0], q[1], s[0], s[1], 2.4, pal, 0.9);
            }
        }
        label('RPM x1000', CX, look === 'sport' ? 158 : 152);
        if ((get('shiftRow') || huge) && get('shiftStyle') !== 'off' && !camera) out.lamps = huge ? { x: 660, y: 16, w: 600, h: 32 } : { x: 690, y: 20, w: 540, h: 20 };
        if (arc) label('POWER', CX, 668);
    }
    if (out.lamps) out.lamps.fs = shaders.lamps({ w: out.lamps.w, h: out.lamps.h, n: LAMPS, gap: track ? 8 : 6, style: get('shiftStyle') });

    /* ---------- the turn signals: where nothing else is, left and right of the dial ---------- */
    if (get('turnArrows')) {
        const tx = track ? 690 : 664, ty = track ? 262 : 152;
        ['turnL', 'turnR'].forEach((n, i) => { out[n] = { x: (i ? 2 * CX - tx : tx) - TURN.w / 2, y: ty - TURN.h / 2, w: TURN.w, h: TURN.h, fs: shaders.turn(Object.assign({ right: !!i }, TURN)) }; });
    }

    /* ---------- the middle: the drive mode, the gear and the speed ---------- */
    const my = track ? (camera ? 248 : 226) : 206;
    if (!minimal) cell('mode', 800, my - 20, 320, 44, 250, () => String(o.mode), (a) => {
        const name = { eco: 'ECO PRO', comfort: 'COMFORT', sport: 'SPORT', plus: 'SPORT PLUS', individual: 'SPORT INDIVIDUAL' }[o.mode] || '';
        const stripe = o.scheme.stripe, w = textWidth('md', name, 2);
        a.text('md', name, CX + (stripe ? 20 : 0), my, PAL.TEXT, { align: 'center', spacing: 2 });
        // three slanted bars in the M colours
        if (stripe) stripe.map((n) => PAL[n]).forEach((c, i) => { const x = CX - w / 2 - 28 + i * 11; a.poly([[x + 6, my - 20], [x + 14, my - 20], [x + 8, my], [x, my]], c); });
    });
    const dy = track ? 4 : 0, gearY = (huge ? 496 : bigGear ? 448 : 560) + dy, speedY = (huge ? 590 : bigGear ? 580 : 424) + dy;
    const sf = bigGear ? 'speedS' : 'speedL', gf = huge ? 'gearXL' : bigGear ? 'gearL' : 'gearS', ss = sheet(sf), gs = sheet(gf);
    const D = { x: 760, y: 244, w: 400, h: 352 };
    out.digits = {
        x: D.x, y: D.y, w: D.w, h: D.h, speedFont: sf, gearFont: gf,
        speedX: CX - D.x, gearX: CX - D.x - (bigGear || minimal ? 0 : 28), midX: CX - D.x,       // midX: a letter, with no programme next to it
        fs: shaders.digits(D, { y: speedY + ss.top - D.y, aw: ss.w, ah: ss.h }, { y: gearY + gs.top - D.y, aw: gs.w, ah: gs.h, tall: gs.tall, row: ROW }),
    };
    art.text('sm', text('speed', 0, u)[1], CX, bigGear ? speedY + 28 : speedY + 34, PAL.DIM, { align: 'center' });
    // next to a gear number, the programme: D in a plain frame, S in the gear's colour, M filled in
    const px = huge ? 1074 : bigGear ? 1050 : 972, py = gearY - 46, prog = () => program(feed, o.mode), driving = () => /\d/.test(gearText(feed.car.data(), ''));
    if (!minimal) cell('prog', px, py, 48, 48, 100, () => (driving() ? prog() : ''), (a) => {
        if (!driving()) return;
        const p = prog();
        if (p === 'M') a.rrect(px + 1, py + 1, 44, 44, 8, PAL.GEAR); else a.rrect(px + 1, py + 1, 44, 44, 8, p === 'S' ? PAL.GEAR : PAL.LINE, 1, 2.2);
        a.text('lg', p, px + 23, py + 36, p === 'M' ? CUT : p === 'S' ? PAL.GEAR : PAL.TEXT, { align: 'center' });
    });

    /* ---------- the power meter round the speed: how much of the engine's most power it gives now ---------- */
    if (meter) {
        const mr = track && camera ? 150 : 160, mcy = (track && camera ? 414 : 404), ms = 2 * (mr + 12);
        out.pow = { x: CX - ms / 2, y: mcy - ms / 2, w: ms, h: ms, fs: shaders.meter({ w: ms, h: ms, cx: ms / 2, cy: ms / 2, r: mr }) };
        [0, 0.25, 0.5, 0.75, 1].forEach((k) => { const a = -110 + 220 * k, q = [CX + Math.sin(a * RAD) * (mr + 9), mcy - Math.cos(a * RAD) * (mr + 9)], e = [CX + Math.sin(a * RAD) * (mr + 17), mcy - Math.cos(a * RAD) * (mr + 17)]; art.line(q[0], q[1], e[0], e[1], k % 0.5 ? 1.6 : 2.4, PAL.TEXT, k % 0.5 ? 0.6 : 0.9); });
        const ex = Math.sin(110 * RAD) * mr, ey = mcy - Math.cos(110 * RAD) * mr + 30;
        label('POWER', CX - ex, ey);
        cell('meter', CX + ex - 70, ey - 22, 140, 30, 150, keyOf('power'), (a) => value('power', CX + ex, ey + 2, a, 'md'));
    }

    /* ---------- cruise control, under all of it: green while it holds the speed, grey while it stands by ---------- */
    if (get('cruise')) {
        const miles = u.system !== 'metric', now = () => feed.cruise(miles), cy = bigGear ? 636 : 615;
        cell('cruise', CX - 80, cy - 16, 160, 32, 200, () => { const c = now(); return c ? c.on + '|' + c.set : ''; }, (a) => {
            const c = now();
            if (!c) return;
            const n = c.set === null ? '' : String(c.set), wn = n ? textWidth('md', n) : 0, wu = n ? textWidth('xs', text('speed', 0, u)[1]) : 0, x = CX - (30 + (n ? 8 + wn + 5 + wu : 0)) / 2;
            icons.draw(a, 'cruise', x + 15, cy, 30, c.on ? PAL.GO : PAL.DIM);
            if (!n) return;
            a.text('md', n, x + 38, cy + 10, c.on ? PAL.TEXT : PAL.DIM);
            a.text('xs', text('speed', 0, u)[1], x + 43 + wn, cy + 10, PAL.DIM);
        });
    }

    /* ---------- right: four bars, two readouts, the 48 V battery ---------- */
    const slots = SLOTS.map((s) => get(s)), shown = [];
    BARS.forEach((b, i) => {
        const g = LIST[slots[i]];
        if (!g) return;
        const fat = b.w > 20;
        shown.push({ id: slots[i], x: b.c - b.w / 2, w: b.w, heat: !!g.rise });
        art.rrect(b.c - b.w / 2 - 5, BAR_Y - 5, b.w + 10, BAR_H + 10, 3, PAL.LINE, fat ? 0.9 : 0.6, 1.5);
        // beside the bar, the middle: where a warm engine should be
        if (g.norm) [-1, 1].forEach((s) => art.rrect(b.c + s * (b.w / 2 + 11) - 2.5, BAR_Y + BAR_H * (1 - MIDDLE[1]), 5, BAR_H * (MIDDLE[1] - MIDDLE[0]), 1.5, PAL.TEXT, 0.85));
        icons.draw(art, g.icon, b.c, BAR_Y + BAR_H + 32, 30, PAL.TEXT);
        label(g.tag, b.c, BAR_Y + BAR_H + 70, { spacing: 0.6 });
        label(read(slots[i], feed, get, u).unit, b.c, BAR_Y - 14, { spacing: 0 });
        cell('bar' + i, b.c - 45, BAR_Y - 58, 90, 28, 200, () => { const r = read(slots[i], feed, get, u); return r.text + r.state; }, (a) => {
            const r = read(slots[i], feed, get, u);
            a.text('md', r.text, b.c, BAR_Y - 33, tone(r.state), { align: 'center' });
        });
    });
    if (shown.length) {
        const x0 = shown[0].x, last = shown[shown.length - 1], w = last.x + last.w - x0;
        out.bars = {
            x: x0 - GLOW, y: BAR_Y - GLOW, w: w + 2 * GLOW, h: BAR_H + 2 * GLOW, ids: shown.map((b) => b.id), heat: shown.some((b) => b.heat),
            fs: shaders.bars({ w, h: BAR_H, pad: GLOW, bars: shown.map((b) => ({ x: b.x - x0, w: b.w, heat: b.heat })) }),
        };
    }
    [[slots[4], 1442], [slots[5], 1661]].forEach((s, i) => {
        if (!LIST[s[0]]) return;
        label(LIST[s[0]].tag, s[1], 515);
        cell('read' + i, s[1] - (i ? 57 : 100), 522, i ? 114 : 200, 30, 250, keyOf(s[0]), (a) => value(s[0], s[1], 546, a, 'md'));
    });
    if (get('show48')) {
        icons.draw(art, 'battery', 1392, 584, 26, PAL.TEXT);
        art.text('xs', '48 V', 1414, 590, PAL.DIM, { spacing: 1 });
        cell('b48', 1459, 571, 241, 25, 1000, () => {
            const s = feed.num('b48'), a = feed.num('b48a');
            return (isNum(s) ? Math.round(s) : feed.silent('b48')) + '|' + (isNum(a) && a < -2);
        }, (a) => {
            const s = feed.num('b48'), amps = feed.num('b48a');
            a.rrect(1462, 574, 150, 19, 3, PAL.LINE, 0.9, 1.5);
            if (!isNum(s)) { a.text('xs', feed.silent('b48') ? 'NO DATA' : '--', 1622, 590, PAL.DIM); return; }
            a.rrect(1466, 578, Math.max(3, 142 * Math.min(1, s / 100)), 11, 1, tone(read('b48', feed, get, u).state));
            const w = a.text('sm', Math.round(s) + '%', 1622, 592, PAL.TEXT);
            if (isNum(amps) && amps < -2) { a.line(1636 + w, 584, 1648 + w, 584, 2.4, PAL.TEXT); a.line(1642 + w, 578, 1642 + w, 590, 2.4, PAL.TEXT); }     // charging: a plus;
        });
    }

    /* ---------- left: the panel the drive mode asks for ---------- */
    const panel = { tyres, perf, gforce, trip, list }[o.panel];
    if (panel) panel();
    function head(name) { label(name, 200, top + 32, { align: 'left', spacing: 2 }); }
    function tyres() {
        head('TYRES');
        const cx = 400, cy = 410;
        // the car from above
        art.rrect(cx - 46, cy - 118, 92, 236, 30, PAL.LINE, 0.95, 2);
        art.path([[cx - 34, cy - 52], [cx - 24, cy - 30], [cx + 24, cy - 30], [cx + 34, cy - 52]], 2, PAL.LINE).path([[cx - 34, cy + 72], [cx - 24, cy + 48], [cx + 24, cy + 48], [cx + 34, cy + 72]], 2, PAL.LINE);
        art.line(cx - 30, cy - 34, cx - 30, cy + 54, 1.6, PAL.LINE, 0.7).line(cx + 30, cy - 34, cx + 30, cy + 54, 1.6, PAL.LINE, 0.7);
        // what the tyres are measured against, when it is known
        const aim = () => ['FL', 'RL'].map((c) => text('press', feed.target(c), u)[0]).join(' / ') + ' ' + text('press', 0, u)[1];
        cell('aim', cx - 130, 570, 260, 20, 1000, aim, (a) => {
            const on = feed.target('FL') !== null || feed.target('RL') !== null;
            a.text('xs', on ? 'TARGET ' + aim() : text('press', 0, u)[1] + '   ' + text('temp', 0, u)[1], cx, 584, PAL.DIM, { align: 'center', spacing: on ? 0.6 : 0 });
        });
        ['FL', 'FR', 'RL', 'RR'].forEach((c, i) => {
            const left = i % 2 === 0, y = cy + (i < 2 ? -72 : 78), x = left ? 204 : cx + 50;
            cell('tyre' + c, x, y - 34, 148, 68, 1000, () => ['tyreP', 'tyreT'].map((k) => keyOf(k + c)()).join('|'), (a) => {
                const p = read('tyreP' + c, feed, get, u), t = read('tyreT' + c, feed, get, u);
                const worst = ['hot', 'warn', 'cold', 'ok'].filter((s) => p.state === s || t.state === s)[0], wx = left ? cx - 68 : cx + 52;
                a.rrect(wx, y - 30, 16, 60, 5, tone(worst), p.value === null ? 0.4 : worst === 'ok' ? 0.7 : 1);       // fine: neutral, in every colour scheme
                const tx = left ? cx - 82 : cx + 82, al = { align: left ? 'right' : 'left' };
                a.text('lg', p.text, tx, y + 2, tone(p.state), al);
                a.text('sm', t.text + (isNum(t.value) ? '°' : ''), tx, y + 26, tone(t.state, PAL.DIM), al);
            });
        });
    }
    function perf() {
        head('PERFORMANCE');
        const ids = ['power', 'torque', 'boost'], ys = [268, 374, 480].map((y) => y + (track && !camera ? 6 : 0));
        out.left = { x: 200, y: ys[0] + 12, w: 390, h: 222, ids, heat: true, fs: shaders.rows({ w: 390, h: 222, rows: [0, 106, 212], bh: 10, heat: 2 }) };
        ids.forEach((id, i) => {
            const y = ys[i], pk = { power: 'peakPower', torque: 'peakTorque', boost: 'peakBoost' }[id];
            label(LIST[id].tag, 200, y, { align: 'left' });
            cell('perf' + i, 400, y - 27, 190, 34, 120, keyOf(id), (a) => value(id, 590, y, a, 'lg', 'right'));
            label('PEAK', 200, y + 44, { align: 'left' });
            cell('peak' + i, 250, y + 27, 160, 22, 250, keyOf(pk), (a) => { const r = read(pk, feed, get, u); a.text('sm', r.text + ' ' + r.unit, 250, y + 44, PAL.DIM); });
        });
    }
    function gforce() {
        head('G-FORCE');
        const cx = 400, cy = 388, r = 126, scale = 1.2;
        [1, 2, 3].forEach((k) => { art.circle(cx, cy, r * k / 3, PAL.LINE, k === 3 ? 1 : 0.5, k === 3 ? 2.2 : 1.5); });
        art.line(cx - r, cy, cx + r, cy, 1.4, PAL.LINE, 0.5).line(cx, cy - r, cx, cy + r, 1.4, PAL.LINE, 0.5);
        [1, 2, 3].forEach((k) => label((scale * k / 3).toFixed(1), cx + 4, cy - r * k / 3 + (k === 3 ? -6 : 14), { align: 'left', spacing: 0 }));
        const w = 2 * (r + 32);
        out.left = { x: cx - w / 2, y: cy - w / 2, w, h: w, ball: scale, fs: shaders.ball({ w, r }) };
        [['lat', 'CORNER', 266], ['brake', 'BRAKE', cx], ['accel', 'ACCEL', 534]].forEach((p) => {
            label(p[1], p[2], 566);
            cell('g' + p[0], p[2] - 50, 572, 100, 28, 250, () => (feed.peak[p[0]] || 0).toFixed(2), (a) => a.text('md', (feed.peak[p[0]] || 0).toFixed(2), p[2], 596, PAL.TEXT, { align: 'center' }));
        });
    }
    function line(id, name, y, i) {
        label(name, 244, y, { align: 'left' });
        icons.draw(art, (LIST[id] || {}).icon, 216, y - 7, 24, PAL.DIM);
        if (i) art.line(200, y - 41, 590, y - 41, 1.2, PAL.LINE, 0.55);
        cell('row' + i, 390, y - 25, 200, 34, 250, keyOf(id), (a) => value(id, 590, y, a, 'md', 'right'));
    }
    function trip() {
        head('TRIP');
        icons.draw(art, 'pin', 214, 232, 34, PAL.ACCENT);
        icons.draw(art, 'flag', 580, 232, 34, PAL.ACCENT);
        for (let x = 244; x < 554; x += 22) art.line(x, 246, x + 12, 246, 2, PAL.LINE, 0.9);
        [['tripKm', 'DISTANCE'], ['tripMin', 'TIME'], ['tripAvg', 'AVERAGE'], ['range', 'RANGE']].forEach((r, i) => line(r[0], r[1], 310 + i * 66, i));
    }
    function list() {
        head('MY LIST');
        slots.slice(6).filter((id) => LIST[id]).forEach((id, i) => line(id, LIST[id].tag, (track ? 258 : 250) + i * 66, i));
    }

    /* ---------- fuel and range under the left line: the range, and below it the fuel as a row of cells from E to F ---------- */
    // "auto": what the setup doesn't show elsewhere; a number or a small bar elsewhere doesn't replace the cells, one of the four bars does
    const row = get('fuelRow'), seen = slots.slice(0, 6).concat(o.panel === 'list' ? slots.slice(6) : [], o.panel === 'trip' ? ['range'] : []);
    const far = row === 'on' || (row === 'auto' && seen.indexOf('range') < 0), fuel = row === 'on' || (row === 'auto' && slots.slice(0, 4).indexOf('fuel') < 0);
    const two = far && fuel && strip;                     // two lines, where BMW's strip is ours; else side by side
    if (far) {
        icons.draw(art, 'fuel', 258, 642, 24, PAL.DIM);
        const x = fuel && !two ? 276 : 332;
        if (x === 332) label('RANGE', 278, 650, { align: 'left' });
        cell('rangeRow', x - 2, 630, 94, 30, 1000, keyOf('range'), (a) => value('range', x, 652, a, 'md', 'left'));
    }
    if (fuel) {
        // E, F and the number are as tall as the cells; under the range, the E stands exactly below the pump
        const x0 = two ? 263 : far ? 394 : 294, y = two ? 686 : 642, n = 10, cw = far && !two ? 9 : 17, gap = 3, x1 = x0 + n * (cw + gap) - gap;
        if (!far) icons.draw(art, 'fuel', 258, y, 24, PAL.DIM);
        art.text('md', 'E', x0 - 18, y + 10, PAL.EMPTY);
        cell('fuelRow', x0 - 2, y - 12, x1 - x0 + 98, 24, 1000, keyOf('fuel'), (a) => {
            const r = read('fuel', feed, get, u), lit = r.value === null ? 0 : r.frac * n;
            for (let i = 0; i < n; i++) {
                const x = x0 + i * (cw + gap), part = Math.max(0, Math.min(1, lit - i));
                a.rrect(x, y - 10, cw, 20, 2, PAL.LINE, 0.45);
                if (part > 0.04) a.rrect(x, y - 10, Math.max(2, cw * part), 20, 2, tone(r.state));
            }
            a.text('md', 'F', x1 + 5, y + 10, PAL.FULL);
            value('fuel', x1 + 26, y + 10, a, 'md', 'left');
        });
    }

    /* ---------- the corners: the outside temperature and the time, where the Artura has its H and P selectors ---------- */
    const CL = [[196, 548], [210, 564], [210, 636], [196, 652]];
    [CL, mirror(CL)].forEach((p) => art.path(p, FRAME, PAL.LINE));
    label('OUTSIDE', 44, 589, { align: 'left' });
    cell('out', 40, 592, 150, 36, 1000, keyOf('ambient'), (a) => value('ambient', 44, 622, a, 'lg', 'left'));
    label('TIME', 1876, 589, { align: 'right' });
    cell('clock', 1730, 592, 150, 36, 1000, () => o.clock(), (a) => {
        const t = o.clock().split(' '), w = t[1] ? textWidth('sm', t[1]) + 6 : 0;
        a.text('lg', t[0], 1876 - w, 622, PAL.TEXT, { align: 'right' });
        if (t[1]) a.text('sm', t[1], 1876, 622, PAL.DIM, { align: 'right' });
    });
    out.hole = !strip ? [0, 660, W, 720] : get('hideGear') === true ? NO_WINDOW : GEAR_WINDOW;
    return out;
}

module.exports = { W, H, LAMPS, CAMERA, GEAR_WINDOW, MODES, build, sheet, layText, gearText, program };
