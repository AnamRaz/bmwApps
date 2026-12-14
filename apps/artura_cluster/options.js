'use strict';
/**
 * options.js - the settings only our own page shows (page.js). They are saved next to the stock ones, in the app's
 * data/settings.json, but stay out of app.json: BMW's settings list needs a string for every choice of every
 * setting and the head unit takes 1024 in all.
 */
const styles = require('./styles');
const gauges = require('./gauges');
const tz = require('./tz');

const DEF = styles.SETUPS[0].set, LIST = {};
const choice = (key, label, options, def) => { LIST[key] = { key, label, type: 'choice', default: def, options }; };
const bool = (key, label, def) => { LIST[key] = { key, label, type: 'bool', default: def }; };
const num = (key, label, unit, steps, def) => { LIST[key] = { key, label, type: 'number', unit, default: def, steps }; };
const range = (a, b, s) => { const o = []; for (let v = a; v <= b + 1e-9; v += s) o.push(Math.round(v * 100) / 100); return o; };
const pairs = (o, name) => Object.keys(o).map((k) => [k, name ? o[k][name] : o[k]]);

choice('follow', 'Look to show', [['auto', 'Follow the drive mode']].concat(styles.MODES.map((m) => [m, 'Always ' + styles.MODE_NAMES[m]])), 'auto');
styles.MODES.forEach((m) => {
    const name = styles.MODE_NAMES[m], add = (what, label, options) => { const k = styles.key(what, m); choice(k, name + ': ' + label, options, DEF[k]); };
    add('look', 'look', pairs(styles.LOOKS));
    add('colour', 'colours', [['own', 'Match the look']].concat(pairs(styles.SCHEMES, 'name')));
    add('panel', 'left panel', pairs(styles.PANELS));
});
const values = [['off', 'Empty']].concat(pairs(gauges.LIST, 'name'));
styles.SLOTS.forEach((k) => choice(k, k, values, DEF[k]));
choice('centre', 'Big number in the middle', [['look', 'As the look has it'], ['speed', 'Speed'], ['gear', 'Gear']], DEF.centre);
num('bright', 'Brightness', '%', [100, 85, 70, 55, 40], 100);

num('redline', 'Redline', 'rpm', range(4000, 8500, 250), 7000);
num('shiftBefore', 'Shift point', 'rpm', [0, 100, 200, 300, 400, 500, 750, 1000], 300);
choice('shiftStyle', 'Shift lights', [['blocks', 'Left to right (Artura)'], ['gt', 'Outside in (GT)'], ['off', 'Off']], DEF.shiftStyle);
bool('shiftRow', 'Shift lights over the round dials too', DEF.shiftRow);
bool('powerArc', 'Power arc under the dial', DEF.powerArc);
num('engineKw', 'Most power', 'kW', range(80, 560, 10), 280);
num('engineNm', 'Most torque', 'Nm', range(200, 1000, 25), 500);
num('boostMax', 'Boost scale ends at', 'bar', range(0.8, 2.8, 0.2), 1.6);
choice('fuelRow', 'Fuel and range, bottom left', [['off', 'Off'], ['auto', 'Where not shown already'], ['on', 'Always']], 'auto');
num('tankLitres', 'Fuel tank', 'L', range(35, 90, 1), 59);
num('timeZone', 'Time zone', '', [tz.AUTO].concat(Object.keys(tz.ZONES).map(Number), range(-720, 840, 60), [210, 270, 330, 345, 570]), tz.AUTO);

module.exports = LIST;
