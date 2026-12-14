'use strict';
/**
 * gauges.js - every data point the driver can put in a slot, its range, limits and units.
 *
 * To add one: give feed.js num() a value under its name (a control-unit read only needs an entry in app.json
 * config.units), then a line here. The settings page, the slots and the setups pick it up by themselves.
 * Ranges and limits are metric; text() converts to the units picked in the settings.
 */
const isNum = (v) => typeof v === 'number' && isFinite(v);

const GROUPS = ['Temperatures', 'Pressures', 'Engine', 'Tyres', 'Trip', 'Peaks'];
/** id -> { group, name (settings page), tag (on the dash), icon, kind, min, max, cold, hot, low, need (control-unit reads) } */
const LIST = {
    oil: { group: 0, name: 'Engine oil', tag: 'OIL', icon: 'oil', kind: 'temp', min: 40, max: 150, cold: 70, hot: 130 },
    coolant: { group: 0, name: 'Water', tag: 'WATER', icon: 'coolant', kind: 'temp', min: 40, max: 130, cold: 60, hot: 115 },
    trans: { group: 0, name: 'Transmission oil', tag: 'TRANS', icon: 'trans', kind: 'temp', min: 20, max: 140, cold: 45, hot: 120, need: ['trans'] },
    intake: { group: 0, name: 'Intake air', tag: 'INTAKE', icon: 'intake', kind: 'temp', min: -10, max: 80, hot: 60, need: ['intake'] },
    ambient: { group: 0, name: 'Outside', tag: 'OUTSIDE', icon: 'ambient', kind: 'temp', min: -20, max: 45, cold: 3 },

    boost: { group: 1, name: 'Boost', tag: 'BOOST', icon: 'boost', kind: 'press', min: 0, max: (get) => get('boostMax'), need: ['boostAbs', 'baro'] },
    rail: { group: 1, name: 'Fuel rail pressure', tag: 'RAIL', icon: 'fuel', kind: 'bar', min: 0, max: 350, need: ['rail'] },
    baro: { group: 1, name: 'Air pressure', tag: 'BARO', icon: 'intake', kind: 'kpa', min: 70, max: 110, need: ['baro'] },

    power: { group: 2, name: 'Power', tag: 'POWER', icon: 'power', kind: 'power', min: 0, max: (get) => get('engineKw') },
    torque: { group: 2, name: 'Torque', tag: 'TORQUE', icon: 'torque', kind: 'torque', min: 0, max: (get) => get('engineNm') },
    rpm: { group: 2, name: 'Engine speed', tag: 'RPM', icon: 'torque', kind: 'count', min: 0, max: (get) => get('redline') },
    throttle: { group: 2, name: 'Throttle', tag: 'THROTTLE', icon: 'power', kind: 'pct', min: 0, max: 100, need: ['throttle'] },
    timing: { group: 2, name: 'Ignition timing', tag: 'TIMING', icon: 'power', kind: 'deg', min: -10, max: 50, need: ['timing'] },
    volts: { group: 2, name: '12 V supply', tag: 'VOLTS', icon: 'battery', kind: 'volt', min: 10, max: 16, low: 11.8, need: ['volts'] },
    b48: { group: 2, name: '48 V battery', tag: '48V', icon: 'battery', kind: 'pct', min: 0, max: 100, low: 15, need: ['b48'] },

    tyreLow: { group: 3, name: 'Lowest pressure', tag: 'TYRES', icon: 'tyre', kind: 'press', min: 1.5, max: 3.5, low: 1.9 },
    tyreHot: { group: 3, name: 'Hottest tyre', tag: 'TYRE T', icon: 'tyre', kind: 'temp', min: 0, max: 110, cold: 15, hot: 95 },

    range: { group: 4, name: 'Range', tag: 'RANGE', icon: 'fuel', kind: 'dist', min: 0, max: 700, low: 60 },
    fuel: { group: 4, name: 'Fuel level', tag: 'FUEL', icon: 'fuel', kind: 'pct', min: 0, max: 100, low: 12 },
    speed: { group: 4, name: 'Speed', tag: 'SPEED', icon: 'torque', kind: 'speed', min: 0, max: 280 },
    tripKm: { group: 4, name: 'Trip distance', tag: 'TRIP', icon: 'flag', kind: 'dist1', min: 0, max: 500 },
    tripMin: { group: 4, name: 'Driving time', tag: 'TIME', icon: 'flag', kind: 'time', min: 0, max: 240 },
    tripAvg: { group: 4, name: 'Average speed', tag: 'AVG', icon: 'flag', kind: 'speed', min: 0, max: 200 },

    gLat: { group: 5, name: 'Cornering g', tag: 'LAT G', icon: 'tyre', kind: 'g', min: 0, max: 1.5 },
    peakG: { group: 5, name: 'Peak cornering g', tag: 'MAX G', icon: 'tyre', kind: 'g', min: 0, max: 1.5 },
    peakPower: { group: 5, name: 'Peak power', tag: 'PEAK', icon: 'power', kind: 'power', min: 0, max: (get) => get('engineKw') },
    peakTorque: { group: 5, name: 'Peak torque', tag: 'MAX TQ', icon: 'torque', kind: 'torque', min: 0, max: (get) => get('engineNm') },
    peakBoost: { group: 5, name: 'Peak boost', tag: 'MAX BST', icon: 'boost', kind: 'press', min: 0, max: (get) => get('boostMax'), need: ['boostAbs', 'baro'] },
    peakSpeed: { group: 5, name: 'Top speed', tag: 'V-MAX', icon: 'torque', kind: 'speed', min: 0, max: 280 },
};
[['FL', 'front left'], ['FR', 'front right'], ['RL', 'rear left'], ['RR', 'rear right']].forEach((c) => {
    LIST['tyreP' + c[0]] = { group: 3, name: 'Pressure ' + c[1], tag: c[0] + ' PRESS', icon: 'tyre', kind: 'press', min: 1.5, max: 3.5, low: 1.9 };
    LIST['tyreT' + c[0]] = { group: 3, name: 'Temp ' + c[1], tag: c[0] + ' TEMP', icon: 'tyre', kind: 'temp', min: 0, max: 110, cold: 15, hot: 95 };
});

/** [value text, unit] in the driver's units. u = { system: 'us' | 'uk' | 'metric', power: 'hp' | 'ps' | 'kw', press: 'psi' | 'bar' }. */
function text(kind, v, u) {
    const us = u.system === 'us', miles = u.system !== 'metric', psi = u.press === 'psi';
    const unit = {
        temp: us ? '°F' : '°C', press: psi ? 'psi' : 'bar', bar: psi ? 'psi' : 'bar', kpa: 'kPa', dist: miles ? 'mi' : 'km', dist1: miles ? 'mi' : 'km',
        speed: miles ? 'mph' : 'km/h', power: { hp: 'hp', ps: 'PS', kw: 'kW' }[u.power], torque: us ? 'lb-ft' : 'Nm', pct: '%', g: 'g', volt: 'V', deg: '°', time: 'h', count: 'rpm',
    }[kind] || '';
    if (!isNum(v)) return ['--', unit];
    const r = (x) => String(Math.round(x) || 0);
    switch (kind) {
        case 'temp': return [r(us ? v * 1.8 + 32 : v), unit];
        case 'press': return [psi ? r(v * 14.5038) : (Math.abs(v) < 0.05 ? 0 : v).toFixed(1), unit];
        case 'bar': return [r(psi ? v * 14.5038 : v), unit];
        case 'dist': case 'speed': return [r(miles ? v / 1.609344 : v), unit];
        case 'dist1': { const d = miles ? v / 1.609344 : v; return [d < 100 ? d.toFixed(1) : r(d), unit]; }
        case 'power': return [r(u.power === 'hp' ? v * 1.34102 : u.power === 'ps' ? v * 1.35962 : v), unit];
        case 'torque': return [r(us ? v * 0.737562 : v), unit];
        case 'g': return [v.toFixed(2), unit];
        case 'volt': return [v.toFixed(1), unit];
        case 'time': { const m = Math.floor(v); return [Math.floor(m / 60) + ':' + (m % 60 < 10 ? '0' : '') + m % 60, unit]; }
        default: return [r(v), unit];
    }
}

/** A gauge now: { value, frac 0..1, state 'ok' | 'cold' | 'hot' | 'none', text, unit }; null for an id we don't know. */
function read(id, feed, get, u) {
    const g = LIST[id];
    if (!g) return null;
    const v = feed.num(id), max = typeof g.max === 'function' ? g.max(get) : g.max, t = text(g.kind, v, u);
    const state = !isNum(v) ? 'none' : (g.hot !== undefined && v >= g.hot) || (g.low !== undefined && v <= g.low) ? 'hot' : g.cold !== undefined && v < g.cold ? 'cold' : 'ok';
    return { value: v, frac: isNum(v) ? Math.max(0, Math.min(1, (v - g.min) / (max - g.min))) : 0, state, text: t[0], unit: t[1] };
}
/** The control-unit reads a set of gauges needs. */
function needs(ids) {
    const out = [];
    ids.forEach((id) => ((LIST[id] || {}).need || []).forEach((n) => { if (out.indexOf(n) < 0) out.push(n); }));
    return out;
}
module.exports = { LIST, GROUPS, text, read, needs, isNum };
