'use strict';
/**
 * styles.js - the looks, the colour schemes and the one-tap setups.
 *
 * Colours are sRGB 0..255. The background is always pure black: the cluster lifts anything darker than mid grey.
 *   tail, head   the rev arc where it starts and at the needle        hot    past the redline
 *   speed, gear  the big digits                                       cold   still warming up: BMW M's light blue
 *   go           cruise control holding the speed
 *   empty, full  the fuel bar's E and F: BMW M's red and light blue, in every scheme
 *   alt          a second accent; stripe: the three palette places of the M stripe by the mode name
 *   lights       the three groups of shift lights (left, middle, right; or outside in)
 */
const WHITE = [244, 246, 248], RED = [255, 46, 38];
const M1 = [79, 180, 255], M2 = [38, 84, 228], M3 = [232, 38, 45];      // BMW M: light blue, dark blue, red
const BASE = {
    line: [112, 116, 122], alt: WHITE, text: WHITE, hot: RED, cold: M1,
    warn: [255, 208, 0], go: [64, 220, 104], empty: M3, full: M1, speed: WHITE, gear: WHITE, bar: [226, 222, 212], stripe: null,
};
const S = (o) => Object.assign({}, BASE, o);

const SCHEMES = {
    teal: S({ name: 'Electric teal', accent: [40, 226, 206], tail: [10, 96, 98], head: [64, 240, 220], speed: [84, 236, 220], lights: [[40, 226, 206], [40, 226, 206], WHITE], bar: [64, 224, 208] }),
    ice: S({ name: 'Ice white', accent: [150, 196, 255], tail: [58, 84, 124], head: [214, 232, 255], gear: [255, 138, 30], lights: [[150, 196, 255], WHITE, RED] }),
    amber: S({ name: 'Artura amber', accent: [255, 138, 30], tail: [150, 132, 104], head: [255, 246, 226], gear: [255, 138, 30], lights: [[52, 220, 96], RED, [56, 120, 255]] }),
    m: S({ name: 'M Tricolour', accent: M1, tail: M2, head: M1, alt: M2, hot: M3, lights: [M1, M2, M3], stripe: ['ACCENT', 'ALT', 'HOT'] }),
    mred: S({ name: 'M Competition', accent: M3, tail: [96, 10, 16], head: [255, 70, 60], gear: [255, 58, 50], alt: M2, lights: [M3, M3, M1], stripe: ['COLD', 'ALT', 'ACCENT'] }),
    mblue: S({ name: 'M Performance', accent: M1, tail: [16, 40, 130], head: [120, 206, 255], gear: M1, alt: M2, hot: M3, lights: [M2, M1, M3], stripe: ['ACCENT', 'ALT', 'HOT'] }),
    papaya: S({ name: 'Papaya', accent: [255, 128, 0], tail: [124, 48, 0], head: [255, 150, 30], gear: [255, 128, 0], lights: [[255, 128, 0], [255, 128, 0], WHITE] }),
    red: S({ name: 'Red', accent: [255, 60, 50], tail: [90, 6, 8], head: [255, 84, 66], gear: [255, 60, 50], lights: [[52, 220, 96], [255, 196, 0], RED] }),
    green: S({ name: 'Racing green', accent: [70, 224, 120], tail: [6, 78, 40], head: [120, 240, 150], gear: [70, 224, 120], lights: [[70, 224, 120], [255, 196, 0], RED] }),
    violet: S({ name: 'Violet', accent: [184, 120, 255], tail: [64, 26, 130], head: [210, 160, 255], gear: [184, 120, 255], lights: [[184, 120, 255], [255, 90, 200], WHITE] }),
    mono: S({ name: 'Monochrome', accent: WHITE, tail: [84, 86, 90], head: WHITE, lights: [WHITE, WHITE, RED] }),
    classic: S({
        name: 'BMW orange', accent: [255, 110, 20], tail: [120, 36, 0], head: [255, 120, 24], gear: [255, 110, 20], speed: [255, 122, 30],
        text: [255, 150, 70], bar: [255, 150, 50], warn: [255, 236, 40], lights: [[255, 110, 20], [255, 110, 20], RED],
    }),
};
/** Each look's own colours ("Match the look"). */
const OWN = { electric: 'teal', comfort: 'ice', sport: 'amber', track: 'm' };

const MODES = ['eco', 'comfort', 'sport', 'plus', 'individual'];
const MODE_NAMES = { eco: 'Eco Pro', comfort: 'Comfort', sport: 'Sport', plus: 'Sport Plus', individual: 'Sport Individual' };
const LOOKS = { electric: 'Electric', comfort: 'Comfort', sport: 'Sport', track: 'Track', off: "BMW's own" };
const PANELS = { tyres: 'Tyres', perf: 'Performance', gforce: 'G-force', trip: 'Trip', list: 'My list', off: 'Empty' };
const SLOTS = ['bar1', 'bar2', 'bar3', 'bar4', 'read1', 'read2', 'list1', 'list2', 'list3', 'list4', 'list5'];

/** 'look' + 'plus' -> the setting's key, 'lookPlus'. */
const key = (what, mode) => what + mode[0].toUpperCase() + mode.slice(1);
/** A value for every drive mode: one for all, or a list in MODES order. */
function every(what, v) {
    const o = {};
    MODES.forEach((m, i) => { o[key(what, m)] = Array.isArray(v) ? v[i] : v; });
    return o;
}
function slots(list) { const o = {}; SLOTS.forEach((s, i) => { o[s] = list[i]; }); return o; }

/** The settings a setup covers. Units and the engine's data belong to the car and stay as they are. */
const COVERS = [].concat(MODES.map((m) => key('look', m)), MODES.map((m) => key('colour', m)), MODES.map((m) => key('panel', m)), SLOTS, ['centre', 'shiftStyle', 'shiftRow', 'powerArc']);

/** look, colour, panel: one value, or one per drive mode (eco, comfort, sport, plus, individual). */
function setup(id, name, line, o) {
    return { id, name, line, set: Object.assign(every('look', o.look), every('colour', o.colour), every('panel', o.panel), slots(o.slots), { centre: o.centre, shiftStyle: o.shift, shiftRow: !!o.row, powerArc: o.arc !== false }) };
}
const SETUPS = [
    setup('artura', 'Artura', 'A look for every drive mode, M colours in Sport Plus', {
        look: ['electric', 'comfort', 'sport', 'track', 'track'], colour: ['own', 'own', 'own', 'm', 'mred'], panel: ['trip', 'trip', 'perf', 'tyres', 'gforce'], centre: 'look', shift: 'blocks',
        slots: ['coolant', 'oil', 'boost', 'fuel', 'range', 'trans', 'power', 'torque', 'boost', 'intake', 'tyreLow'],
    }),
    setup('track', 'Track day', 'Oil, water, trans, boost, tyres and GT shift lights', {
        look: 'track', colour: ['m', 'm', 'm', 'm', 'mred'], panel: 'tyres', centre: 'gear', shift: 'gt', row: true, arc: false,
        slots: ['oil', 'coolant', 'trans', 'boost', 'intake', 'fuel', 'oil', 'trans', 'intake', 'peakG', 'peakSpeed'],
    }),
    setup('canyon', 'Canyon', 'G-force, boost and temps around the Sport dial', {
        look: 'sport', colour: ['own', 'own', 'own', 'm', 'mred'], panel: 'gforce', centre: 'gear', shift: 'gt', row: true,
        slots: ['oil', 'coolant', 'trans', 'boost', 'peakG', 'fuel', 'gLat', 'peakG', 'boost', 'trans', 'tyreHot'],
    }),
    setup('drag', 'Drag', 'Big speed; power, torque, boost and their peaks', {
        look: 'track', colour: 'mred', panel: 'perf', centre: 'speed', shift: 'gt', row: true,
        slots: ['trans', 'oil', 'boost', 'power', 'peakBoost', 'intake', 'peakPower', 'peakTorque', 'peakBoost', 'peakSpeed', 'timing'],
    }),
    setup('cruise', 'Road trip', 'Calm ring, trip, range and fuel', {
        look: 'comfort', colour: ['teal', 'ice', 'ice', 'mblue', 'mblue'], panel: 'trip', centre: 'speed', shift: 'off', arc: false,
        slots: ['coolant', 'oil', 'fuel', 'trans', 'range', 'tyreLow', 'tripKm', 'tripMin', 'tripAvg', 'range', 'tyreLow'],
    }),
    setup('watch', 'Engine watch', 'Temperatures, pressures and timing, for a warm-up or a tune', {
        look: 'sport', colour: ['teal', 'ice', 'own', 'm', 'mred'], panel: 'list', centre: 'look', shift: 'blocks',
        slots: ['oil', 'coolant', 'trans', 'intake', 'power', 'torque', 'boost', 'timing', 'rail', 'throttle', 'volts'],
    }),
    setup('retro', 'BMW orange', 'Classic orange lighting on every look', {
        look: ['comfort', 'comfort', 'sport', 'sport', 'sport'], colour: 'classic', panel: ['trip', 'trip', 'perf', 'perf', 'gforce'], centre: 'look', shift: 'blocks',
        slots: ['coolant', 'oil', 'boost', 'fuel', 'range', 'trans', 'power', 'torque', 'boost', 'intake', 'range'],
    }),
];

/** The scheme a look shows for a colour setting, dimmed to `bright` percent. */
function scheme(look, colour, bright) {
    const s = SCHEMES[colour] || SCHEMES[OWN[look]] || SCHEMES.amber, k = (bright || 100) / 100;
    const dim = (c) => c.map((v) => Math.round(v * k)), out = {};
    Object.keys(s).forEach((n) => { const v = s[n]; out[n] = !Array.isArray(v) || n === 'stripe' ? v : Array.isArray(v[0]) ? v.map(dim) : dim(v); });
    return out;
}

/** The turn signals: this bright in every scheme, whatever the brightness is set to. */
const TURN = [40, 255, 100];

module.exports = { TURN, SCHEMES, OWN, MODES, MODE_NAMES, LOOKS, PANELS, SLOTS, SETUPS, COVERS, key, scheme };
