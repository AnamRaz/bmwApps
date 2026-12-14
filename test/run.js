'use strict';
/**
 * Checks the built app's logic without a car: node test/run.js  (run "node bench/server.js" or the build first, it
 * makes dist/artura_cluster). Works on Node 8.16.2, the car's version.
 *
 * The car's signals, its control units and cluster-render are small stand-ins here; everything else is the app.
 */
const assert = require('assert');
const path = require('path');
const Module = require('module');
const EventEmitter = require('events');

const SRC = path.join(__dirname, '..', 'dist', 'artura_cluster', 'source', 'javascript');
const spec = require(path.join(SRC, 'kit', 'app-spec.json'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* ---------- stand-ins ---------- */
const units = { replies: {}, asked: [] };                  // 'ecu:22F40F' -> reply bytes (null: silence)
class FakeDiag {
    init() { return Promise.resolve(); }
    physical(ecu, sid, data, ms, accept) {
        assert(sid === 0x22 || sid === 0x01, 'only reads may be sent, not service ' + sid);
        const k = ecu + ':' + [sid].concat(data).map((b) => ('0' + b.toString(16)).slice(-2)).join('').toUpperCase();
        units.asked.push(k);
        const r = units.replies[k] || [0x7F, sid, 0x31];
        return Promise.resolve(accept(r) ? r : null);
    }
}
const clusters = [];
class FakeCluster extends EventEmitter {
    constructor() { super(); this.ready = true; this.n = 0; this.things = {}; this.count = {}; this.anims = []; this.uniforms = {}; this.of = {}; this.errors = []; clusters.push(this); }
    _write() { return true; }
    op(k) { this.count[k] = (this.count[k] || 0) + 1; this._write(); }
    connect() {}
    close() {}
    need(ref, kind, what) { if (!this.things[ref] || this.things[ref].kind !== kind) this.errors.push(what + ' on ' + ref + ', no such ' + kind); }
    effect(o) {
        const ref = ++this.n; this.things[ref] = { kind: 'effect', o, binds: {} }; this.op('effect');
        if (this.list('effect').length > 8) this.errors.push('more than 8 layers');
        if (o.x < 0 || o.y < 0 || o.x + o.w > 1920 || o.y + o.h > 720) this.errors.push('layer off the panel');
        return ref;
    }
    asset(o) {
        const ref = ++this.n; this.things[ref] = { kind: 'asset', o }; this.op('asset');
        if (!(o.w >= 1 && o.w <= 2048 && o.h >= 1 && o.h <= 2048)) this.errors.push('asset of ' + o.w + ' x ' + o.h);
        const bytes = this.list('asset').reduce((s, a) => s + a.o.w * a.o.h * (a.o.format === 'r8' ? 1 : 4) * 2, 0);
        if (bytes > 16 * 1048576) this.errors.push('pixel memory over 16 MiB');
        if (this.list('asset').length > 16) this.errors.push('more than 16 assets');
        return ref;
    }
    list(kind) { return Object.keys(this.things).map((r) => this.things[r]).filter((t) => t.kind === kind); }
    pixels(ref, rects, px) {
        this.need(ref, 'asset', 'pixels'); this.op('pixels');
        const a = this.things[ref].o, bpp = a.format === 'r8' ? 1 : 4, want = (rects || [{ w: a.w, h: a.h }]).reduce((s, r) => s + r.w * r.h * bpp, 0);
        if (px.length !== want) this.errors.push('pixels: ' + px.length + ' bytes, not ' + want);
    }
    bind(ref, name, asset) { this.need(ref, 'effect', 'bind'); this.need(asset, 'asset', 'bind'); this.op('bind'); }
    uniform(ref, name, v) { this.need(ref, 'effect', 'uniform'); if (v.some((x) => typeof x !== 'number' || !isFinite(x))) this.errors.push(name + ' = ' + v); this.uniforms[name] = v; this.of[ref + name] = v; this.op('uniform'); }
    animate(ref, o) {
        this.animId = (this.animId || 0) + 1;
        this.need(ref, 'effect', 'animate'); this.op('animate');
        o.keys.forEach((k) => { if ([2, 4, 5].indexOf(k.length) < 0 || k.some((x) => typeof x !== 'number' || !isFinite(x))) this.errors.push('animate ' + JSON.stringify(o)); });
        this.anims.push({ ref, o }); return o.anim || this.animId;
    }
    stop(ref) { this.need(ref, 'effect', 'stop'); this.op('stop'); }
    drop(ref) { if (!this.things[ref]) this.errors.push('drop of ' + ref); delete this.things[ref]; this.op('drop'); }
}
const load = Module._load;
Module._load = function (req) {
    if (/readonly-diag$/.test(req)) return { ReadOnlyDiag: FakeDiag };
    if (/cluster_render_client$/.test(req)) return { ClusterRender: FakeCluster };
    return load.apply(this, arguments);
};
const Feed = require(path.join(SRC, 'feed.js')), Dash = require(path.join(SRC, 'dash.js'));
const scene = require(path.join(SRC, 'scene.js')), styles = require(path.join(SRC, 'styles.js')), gauges = require(path.join(SRC, 'gauges.js')), options = require(path.join(SRC, 'options.js')), tz = require(path.join(SRC, 'tz.js'));

/** A start of the app's parts: feed(iface, field, value) is a signal from the car; saved: settings in the file. */
function start(saved) {
    const subs = {}, errors = [], values = Object.assign({}, saved), fns = [];
    const stock = {};
    spec.settings.forEach((s) => { stock[s.key] = s; });
    const ctx = {
        spec, log: { info() {}, warn() {}, debug() {}, error: (e) => errors.push(String(e)) },
        signals: { watch: (iface, inst, handlers) => { (subs[iface] = subs[iface] || []).push(handlers); return Promise.resolve({ iface }); } },
        settings: {
            item: (k) => stock[k], get: (k) => (k in values ? values[k] : stock[k] ? stock[k].default : undefined),
            set: (k, v) => { values[k] = v; fns.forEach((f) => f(k)); }, onChange: (f) => fns.push(f),
        },
    };
    const feed = (iface, field, v) => { assert((subs[iface] || []).some((h) => h[field]), 'nobody listens to ' + iface + '.' + field); subs[iface].forEach((h) => { if (h[field]) h[field](v); }); };
    return { ctx, errors, feed, values };
}
const FES = 'de.bmw.infotainment.drivingexcitement.FES', CDS = 'de.bmw.infotainment.vehicle.CDS', MD = 'de.bmw.infotainment.misc.MDrive', VC = 'de.bmw.infrastructure.VehicleCondition';
const drive = (s, n) => s.feed(FES, 'statusFESVehicleDynamicSwitchHMI', { actualValueModeDrivingExperience: n });
const rpm = (s, n) => s.feed(CDS, 'statusEngineSpeed2', { actualValueRPMEngineCrankshaft: Math.round(n * 4) });
const oil = (s, c) => s.feed(CDS, 'statusEngineTemperature', { temperatureEngineDrive: 90 + 48, temperatureEngineOilDrive: c + 48 });
const dash = (saved) => { const s = start(Object.assign({ demo: 'off' }, saved)); s.dash = new Dash(s.ctx); s.dash.start(); s.cr = clusters[clusters.length - 1]; s.cr.emit('ready'); return s; };
const clean = (s) => { s.dash.stop(); clearInterval(s.dash.feed.unitTimer); assert.deepStrictEqual(s.errors, []); assert.deepStrictEqual(s.cr.errors, []); };

/* ---------- the checks ---------- */
const tests = {
    'every setup uses settings and values that exist': () => {
        styles.SETUPS.forEach((s) => {
            assert.deepStrictEqual(Object.keys(s.set).sort(), styles.COVERS.slice().sort(), s.id);
            Object.keys(s.set).forEach((k) => {
                const o = options[k], v = s.set[k];
                assert(o, s.id + ': no setting ' + k);
                assert(o.type === 'bool' ? typeof v === 'boolean' : o.options.some((x) => x[0] === v), s.id + ': ' + k + ' = ' + v);
            });
        });
    },
    'every option has a valid default, and no key is used twice': () => {
        Object.keys(options).forEach((k) => {
            const o = options[k];
            assert(!spec.settings.some((s) => s.key === k), k + ' is in app.json too');
            assert(o.type === 'bool' ? typeof o.default === 'boolean' : o.type === 'choice' ? o.options.some((x) => x[0] === o.default) : o.steps.indexOf(o.default) >= 0, k);
        });
    },
    'the control-unit reads a value needs are in app.json': () => {
        const have = spec.config.units.map((u) => u.name);
        Object.keys(gauges.LIST).forEach((id) => gauges.needs([id]).forEach((n) => assert(have.indexOf(n) >= 0, id + ' needs ' + n)));
    },
    'units': () => {
        const us = { system: 'us', power: 'hp', press: 'psi' }, uk = { system: 'uk', power: 'ps', press: 'bar' }, eu = { system: 'metric', power: 'kw', press: 'bar' };
        const t = (k, v, u) => gauges.text(k, v, u).join(' ');
        assert.strictEqual(t('temp', 100, us), '212 °F'); assert.strictEqual(t('temp', 100, uk), '100 °C');
        assert.strictEqual(t('press', 1, us), '15 psi'); assert.strictEqual(t('press', 2.44, eu), '2.4 bar');
        assert.strictEqual(t('speed', 160.9344, uk), '100 mph'); assert.strictEqual(t('speed', 160.9, eu), '161 km/h');
        assert.strictEqual(t('power', 100, us), '134 hp'); assert.strictEqual(t('power', 100, uk), '136 PS');
        assert.strictEqual(t('torque', 500, us), '369 lb-ft'); assert.strictEqual(t('torque', 500, uk), '500 Nm');
        assert.strictEqual(t('time', 65.9, us), '1:05 h'); assert.strictEqual(t('temp', null, us), '-- °F');
        assert.strictEqual(t('temp', -0.4, eu), '0 °C');
    },
    'drive modes on the wire and by name': () => {
        [[7, 'eco'], [4, 'comfort'], [1, 'sport'], [2, 'plus'], [3, 'individual'], ['SPORT_PLUS', 'plus'], ['SPORT_INDIVIDUAL', 'individual'], ['ECO_PRO', 'eco'], ['4', 'comfort'], [0, null], [255, null], [null, null]]
            .forEach((x) => assert.strictEqual(Feed.modeOf(x[0]), x[1], String(x[0])));
    },
    'an M car: its engine mode counts while the drive mode is stuck on Comfort': async () => {
        const s = dash(), f = s.dash.feed;
        s.feed(MD, 'controlDisplayMSystems', { controlDisplayEngineMode: 3 });
        assert.strictEqual(f.mode, 'plus');
        drive(s, 4); assert.strictEqual(f.mode, 'plus');
        s.feed(MD, 'controlDisplayMSystems', { controlDisplayEngineMode: 1 });
        assert.strictEqual(f.mode, 'comfort');
        clean(s);
    },
    'each drive mode, look, panel and colour builds within the limits': async () => {
        const s = dash({ show48: true, shiftRow: true }); rpm(s, 2000);
        const modes = { 7: 'eco', 4: 'comfort', 1: 'sport', 2: 'plus', 3: 'individual' };
        Object.keys(modes).forEach((n) => { drive(s, Number(n)); assert.strictEqual(s.dash.shown.mode, modes[n]); assert(s.cr.list('effect').length <= 8); });
        drive(s, 3);
        Object.keys(styles.LOOKS).filter((l) => l !== 'off').forEach((l) => Object.keys(styles.PANELS).forEach((p) => [[false, false], [true, false], [false, true]].forEach((x) => {
            s.dash.apply({ lookIndividual: l, panelIndividual: p, cameraNotch: x[0], keepStrip: x[1] });
            assert.strictEqual(s.dash.shown.look, l); assert(s.cr.list('effect').length <= 8, l + ' ' + p);
        })));
        Object.keys(styles.SCHEMES).forEach((c) => s.dash.apply({ colourIndividual: c }));
        Object.keys(gauges.LIST).forEach((id) => s.dash.apply({ bar1: id, bar4: id, read1: id, list5: id, panelIndividual: 'list' }));
        s.dash.apply({ bar1: 'off', bar2: 'off', bar3: 'off', bar4: 'off', read1: 'off', read2: 'off', list1: 'off' });
        assert(!s.dash.live.bars);
        clean(s);
    },
    'a text that is redrawn leaves the picture around it whole': async () => {
        const s = dash({ show48: true, fuelRow: 'on' }); rpm(s, 2000); drive(s, 3);
        const bad = {}, art = s.dash.art, check = (what) => {
            const before = Buffer.from(art.px);
            s.dash.shown.sc.cells.forEach((c) => {
                art.clear(c.x, c.y, c.w, c.h); art.clip = [c.x, c.y, c.x + c.w, c.y + c.h]; c.draw(art); art.clip = [0, 0, 1920, 720];
                if (!art.px.equals(before)) { bad[c.id] = what; before.copy(art.px); }
            });
        };
        Object.keys(styles.LOOKS).filter((l) => l !== 'off').forEach((l) => Object.keys(styles.PANELS).forEach((p) => [[false, false], [true, false], [false, true]].forEach((x) => ['gear', 'speed'].forEach((big) => {
            s.dash.apply({ lookIndividual: l, panelIndividual: p, cameraNotch: x[0], keepStrip: x[1], centre: big });
            check([l, p].concat(x, big).join(' '));
        }))));
        Object.keys(gauges.LIST).forEach((id) => { s.dash.apply({ panelIndividual: 'list', bar1: id, bar2: id, bar3: id, bar4: id, read1: id, read2: id, list1: id, list2: id, list3: id, list4: id, list5: id }); check('all slots ' + id); });
        assert.deepStrictEqual(bad, {});
        clean(s);
    },
    'fuel and range under the left line: what is missing, all or nothing': async () => {
        const s = dash(); rpm(s, 900); drive(s, 1);
        const has = (o) => { s.dash.apply(o); const c = s.dash.shown.sc.cells.map((x) => x.id); return ['fuelRow', 'rangeRow'].filter((i) => c.indexOf(i) >= 0).join(); };
        assert.strictEqual(has({ bar4: 'fuel', read1: 'range' }), '');
        assert.strictEqual(has({ read1: 'trans' }), 'rangeRow'); assert.strictEqual(has({ panelSport: 'trip' }), '');
        assert.strictEqual(has({ bar4: 'boost', panelSport: 'tyres' }), 'fuelRow,rangeRow');
        assert.strictEqual(has({ fuelRow: 'off' }), ''); assert.strictEqual(has({ fuelRow: 'on', bar4: 'fuel' }), 'fuelRow,rangeRow');
        clean(s);
    },
    "BMW's own: our layers go, and come back with the next mode": async () => {
        const s = dash({ lookEco: 'off' }); drive(s, 7);
        assert.strictEqual(s.cr.list('effect').length, 0);
        drive(s, 1); assert(s.cr.list('effect').length >= 5);
        drive(s, 7); assert.strictEqual(s.cr.list('effect').length + s.cr.list('asset').length, 0);
        clean(s);
    },
    'nothing is made while the car switches on or off': async () => {
        const s = dash(); s.feed(VC, 'VehicleCondition', { statusConditionVehicle: 3 }); drive(s, 4);
        assert.strictEqual(s.cr.list('effect').length, 0, 'made while off');
        s.feed(VC, 'VehicleCondition', { statusConditionVehicle: 8 });
        assert.strictEqual(s.cr.list('effect').length, 0, 'made while starting');
        s.feed(VC, 'VehicleCondition', { statusConditionVehicle: 10 });
        const n = s.cr.list('effect').length; assert(n >= 5, 'on: ' + n);
        s.feed(VC, 'VehicleCondition', { statusConditionVehicle: 8 });
        assert.strictEqual(s.cr.list('effect').length, n, 'kept through a restart');
        s.feed(VC, 'VehicleCondition', { statusConditionVehicle: 2 });
        assert.strictEqual(s.cr.list('effect').length, 0, 'gone when off');
        clean(s);
    },
    'the redline is lower while the oil is cold': async () => {
        const s = dash({ redline: 7000 }); drive(s, 1); rpm(s, 1000); oil(s, 20);
        assert.strictEqual(s.dash.redline(), 5000); oil(s, 50); assert.strictEqual(s.dash.redline(), 6250); oil(s, 90); assert.strictEqual(s.dash.redline(), 7000);
        clean(s);
    },
    'past the shift point everything flashes, and stops when the revs fall': async () => {
        const s = dash({ redline: 7000, shiftBefore: 300, sweep: false }); drive(s, 2); oil(s, 95);
        const seen = {};
        for (let i = 0; i < 14; i++) { rpm(s, 6800); await sleep(25); seen[s.cr.uniforms.u_flash[0]] = true; }
        assert(s.dash.flashing); assert(seen[1], 'lamps off in between');
        rpm(s, 3000); await sleep(90);
        assert(!s.dash.flashing); assert.strictEqual(s.cr.uniforms.u_flash[0], 0);
        clean(s);
    },
    'the needle glides: each ramp starts where the last one is and ends at the new value': async () => {
        const s = dash({ sweep: false, redline: 7000 }); drive(s, 1); rpm(s, 800); await sleep(120);
        s.cr.anims.length = 0;
        const ref = s.dash.live.dial.ref;
        for (let i = 0; i < 30; i++) { rpm(s, 800 + i * 150); await sleep(33); }
        const a = s.cr.anims.filter((x) => x.ref === ref && x.o.keys.length === 2);
        assert(a.length > 15, a.length + ' ramps');
        a.forEach((x, i) => {
            const k = x.o.keys; assert(k[1][0] >= 30 && k[1][0] <= 160, 'ramp of ' + k[1][0] + ' ms');
            if (i) assert(k[0][1] <= a[i - 1].o.keys[1][1] + 1e-3 && k[0][1] >= a[i - 1].o.keys[0][1] - 1e-3, 'a jump');
        });
        clean(s);
    },
    'after the start sweep the needle glides to the revs, no jump': async () => {
        const s = dash(); rpm(s, 800); drive(s, 4);
        const ref = s.dash.live.dial.ref, mine = () => s.cr.anims.filter((x) => x.ref === ref);
        assert.strictEqual(mine().length, 1); await sleep(1650);
        const k = mine()[1].o.keys; assert.strictEqual(k.length, 2); assert.strictEqual(k[0][1], 0); assert(k[1][1] > 0.09 && k[1][0] >= 100, JSON.stringify(k));
        clean(s);
    },
    'a cluster-render that refuses animations still gets every value': async () => {
        const s = dash({ sweep: false }); drive(s, 1); rpm(s, 800); await sleep(100);
        for (let i = 0; i < 3; i++) s.cr.emit('refused', 'animate', s.dash.live.dial.ref, 'unknown op');
        s.cr.anims.length = 0; rpm(s, 4000); await sleep(150);
        assert.strictEqual(s.cr.anims.length, 0); assert(Math.abs(s.cr.of[s.dash.live.dial.ref + 'u_v'][0] - 0.5) < 0.01); clean(s);
    },
    'a parked car costs next to no messages; a busy one under 90 a second': async () => {
        const s = dash({ sweep: false }); drive(s, 3); rpm(s, 700); oil(s, 95); await sleep(600);
        s.dash.sent = 0; clearInterval(s.dash.slow); await sleep(1000);
        assert(s.dash.sent <= 8, 'parked: ' + s.dash.sent);
        s.dash.sent = 0;
        for (let i = 0; i < 60; i++) {
            rpm(s, 3000 + 2500 * Math.sin(i / 6)); s.feed('de.bmw.infotainment.vehicle.Vehicle2', 'statusCarSpeed2', { speedVehicleCentreOfGravity: (80 + i) * 64 });
            s.feed('de.bmw.infotainment.vehicle.CDS2', 'statusLateralAccelerationMassCenter', { lateralAccelerationCentreOfGravity: (9.8 * Math.sin(i / 9) + 65) / 0.002 }); await sleep(16);
        }
        const n = s.dash.sent; s.rate = n; assert(n > 20 && n < 90, 'busy: ' + n);
        clean(s);
    },
    'cluster-render going away twice in a minute: 20 updates a second': async () => {
        const s = dash(); drive(s, 4); assert.strictEqual(s.dash.step, 33);
        s.cr.emit('disconnected'); assert.strictEqual(s.dash.step, 33); s.cr.emit('disconnected'); assert.strictEqual(s.dash.step, 50);
        clean(s);
    },
    'control units: only what is shown is read, the first candidate that answers is kept': async () => {
        units.asked.length = 0;
        units.replies = { '18:22F40F': null, '18:22F477': [0x62, 0xF4, 0x77, 0x03, 74, 0], '18:22F40B': [0x62, 0xF4, 0x0B, 181], '18:0133': [0x41, 0x33, 101], '24:22DA12': [0x62, 0xDA, 0x12, 138] };
        const s = dash({ bar1: 'intake', bar2: 'oil', bar3: 'boost', bar4: 'fuel', read1: 'trans', read2: 'off', list1: 'volts' }); drive(s, 1); rpm(s, 3000);
        await sleep(1900);
        const f = s.dash.feed;
        assert.strictEqual(f.num('intake'), 34); assert.strictEqual(f.num('trans'), 90); assert(Math.abs(f.num('boost') - 0.8) < 0.01, 'boost ' + f.num('boost'));
        assert(!units.asked.some((k) => /F442|AA56|F40E/.test(k)), 'asked for what is not shown');
        assert.strictEqual(units.asked.filter((k) => k === '18:22F40F').length, 1, 'kept asking the one that refuses');
        clean(s);
    },
    'the 48 V battery: read only with its switch on; silent cars are left alone': async () => {
        const soc = new Array(20).fill(0); soc[0] = 0x62; soc[1] = 0xAA; soc[2] = 0x56; soc[3 + 14] = 76; soc[3 + 2] = 0xFE; soc[3 + 3] = 0xD4;
        units.asked.length = 0; units.replies = { '2:22AA56': soc };
        let s = dash({ show48: true }); drive(s, 4); rpm(s, 900); await sleep(700);
        assert.strictEqual(s.dash.feed.num('b48'), 76); assert.strictEqual(s.dash.feed.num('b48a'), -30); clean(s);
        units.asked.length = 0;
        s = dash({ show48: false }); drive(s, 4); rpm(s, 900); await sleep(700);
        assert(!units.asked.some((k) => /^2:/.test(k))); clean(s);
    },
    'tyres in the car\'s own units': async () => {
        const s = dash(), T = 'de.bmw.infotainment.vehicle.TPMS', set = (p, t) => { const P = {}, Q = {}; ['FL', 'FR', 'RL', 'RR'].forEach((c) => { P['actualValuePressureTyre' + c + 'H'] = p; Q['actualValueTemperatureTyre' + c + 'H'] = t; }); s.feed(T, 'statusTyrePressure', P); s.feed(T, 'statusTyreTemperature', Q); };
        const unit = (p, t) => s.feed('de.bmw.infotainment.vehicle.Vehicle', 'statusNewCurrentUnitsStatusExt', { unitOfMeasurementAirPressure: p, unitOfMeasurementTemperature: t });
        set(24, 81); assert.strictEqual(s.dash.feed.num('tyrePFL'), 2.4); assert.strictEqual(s.dash.feed.num('tyreHot'), 41);
        unit(3, 2); set(350, 176 - 0); assert(Math.abs(s.dash.feed.num('tyreLow') - 2.41) < 0.01); assert(Math.abs(s.dash.feed.num('tyreHot') - 57.8) < 0.1);
        set(65535, 65535); assert.strictEqual(s.dash.feed.num('tyreLow'), null);
        clean(s);
    },
    'values turn yellow, then red, at the limits picked': async () => {
        const s = dash({ units: 'metric' }), f = s.dash.feed, st = (id) => gauges.read(id, f, (k) => s.dash.get(k), s.dash.units()).state;
        [[40, 'cold'], [76, 'cold'], [90, 'ok'], [119, 'ok'], [120, 'warn'], [129, 'warn'], [130, 'hot']].forEach((x) => { oil(s, x[0]); assert.strictEqual(st('oil'), x[1], 'oil ' + x[0]); });
        s.dash.apply({ warnOil: 115 }); oil(s, 110); assert.strictEqual(st('oil'), 'warn'); oil(s, 115); assert.strictEqual(st('oil'), 'hot');
        const tank = (l) => s.feed('de.bmw.infotainment.KombiIF', 'statusRangeTankStatus', { fluidLevelFuelTank: l, range: l * 10 });
        tank(38); assert.strictEqual(st('fuel'), 'ok'); tank(10); assert.strictEqual(st('fuel'), 'warn'); assert.strictEqual(st('range'), 'warn'); tank(5); assert.strictEqual(st('fuel'), 'hot'); assert.strictEqual(st('range'), 'hot');
        assert.strictEqual(st('trans'), 'none');
        clean(s);
    },
    "tyres are judged by the car's own targets, or the driver's": async () => {
        const s = dash(), f = s.dash.feed, T = 'de.bmw.infotainment.vehicle.TPMS', st = (id) => gauges.read(id, f, (k) => s.dash.get(k), s.dash.units()).state;
        const four = (name, v) => { const o = {}; ['FL', 'FR', 'RL', 'RR'].forEach((c, i) => { o[name + c + 'H'] = v[i]; }); return o; };
        const p = (...v) => s.feed(T, 'statusTyrePressure', four('actualValuePressureTyre', v)), want = (...v) => s.feed(T, 'statusTargetTyrePressure', four('targetPressureTyre', v));
        p(23, 20, 19, 30); assert.deepStrictEqual(['tyrePFL', 'tyrePFR', 'tyrePRL', 'tyrePRR'].map(st), ['ok', 'warn', 'hot', 'ok'], 'no target known');
        want(24, 24, 29, 29); p(24, 22, 24, 29); assert.deepStrictEqual(['tyrePFL', 'tyrePFR', 'tyrePRL', 'tyrePRR'].map(st), ['ok', 'warn', 'hot', 'ok']);
        assert.strictEqual(f.num('tyreLow'), 2.4); assert.strictEqual(f.lowest(), 'RL'); assert.strictEqual(st('tyreLow'), 'hot');
        p(28, 24, 29, 29); assert.strictEqual(st('tyrePFL'), 'warn', 'over-inflated'); assert.strictEqual(st('tyreLow'), 'ok');
        s.dash.apply({ tyreFront: 1.8 }); p(18, 18, 29, 29); assert.strictEqual(st('tyrePFL'), 'ok'); s.dash.apply({ tyreFront: 0 }); assert.strictEqual(st('tyrePFL'), 'hot');
        want(65535, 65535, 65535, 0); assert.strictEqual(f.target('FL'), null); assert.strictEqual(f.target('RR'), null);
        clean(s);
    },
    'fine tyres never look like a warning, in any colour scheme': async () => {
        const far = (a, b) => Math.sqrt(a.reduce((n, v, i) => n + (v - b[i]) * (v - b[i]), 0));
        Object.keys(styles.SCHEMES).forEach((c) => { const x = styles.scheme('track', c, 100); [['text', 'hot'], ['text', 'warn'], ['warn', 'hot'], ['bar', 'hot'], ['bar', 'warn'], ['cold', 'text'], ['cold', 'bar']].forEach((p) => assert(far(x[p[0]], x[p[1]]) > 60, c + ': ' + p + ' ' + Math.round(far(x[p[0]], x[p[1]])))); });
    },
    'Sport Individual shows whenever the car says so, on an M car too': async () => {
        for (const v of [3, '3', 'SPORT_INDIVIDUAL', 16, 'PHEV_SPORT_INDIVIDUAL', { name: 'SPORT_INDIVIDUAL', value: 3 }]) {
            const s = dash(); s.feed(MD, 'controlDisplayMSystems', { controlDisplayEngineMode: 3 }); drive(s, v);
            assert.strictEqual(s.dash.shown.mode, 'individual', JSON.stringify(v)); drive(s, 1); assert.strictEqual(s.dash.shown.mode, 'sport'); clean(s);
        }
    },
    'D, S and M as the car reports them': async () => {
        const s = dash(), VI = 'de.bmw.infrastructure.VehicleInformation', f = s.dash.feed; drive(s, 1);
        const gear = (g, st) => s.feed(VI, 'statusGearboxDrive', { statusActualGearDrive: g, statusActualStageDrive: st }), prog = (p) => s.feed(MD, 'dataDisplayGearbox', { displayProgramGearbox: p });
        const seen = () => { const p = scene.program(f, 'sport'); return scene.gearText(f.car.data(), p) + '/' + p; }, cell = () => s.dash.shown.sc.cells.find((c) => c.id === 'prog').key();
        gear('G4', 'D'); assert.strictEqual(seen(), '4/D'); assert.strictEqual(cell(), 'D');
        prog(1); assert.strictEqual(seen(), '4/S'); prog('M_MINUS_PROGRAMM'); assert.strictEqual(seen(), '4/M'); assert.strictEqual(cell(), 'M');
        gear('N_OR_P', 'D'); assert.strictEqual(seen(), 'M/M', 'standing in D, no gear in'); assert.strictEqual(cell(), ''); prog(0); assert.strictEqual(seen(), 'D/D');
        ['P', 'R', 'N'].forEach((x) => { gear(x === 'R' ? 'R' : 'N_OR_P', x); assert.strictEqual(seen(), x + '/D'); });
        clean(s);
    },
    'boost: in the unit of the car, and only once it has moved': async () => {
        const s = dash(), f = s.dash.feed, b = (n) => s.feed(FES, 'statusSwitchDriveDynamicSport2', { displayBoostPressure: n });
        b(0); assert.strictEqual(f.num('boost'), null, 'may be stuck'); b(120); assert(Math.abs(f.num('boost') - 1.2) < 1e-9); b(255); assert(Math.abs(f.num('boost') - 1.2) < 1e-9);
        s.feed('de.bmw.infotainment.vehicle.Vehicle', 'statusNewCurrentUnitsStatusExt', { unitOfMeasurementAirPressure: 3, unitOfMeasurementTemperature: 2 });
        b(200); assert.strictEqual(gauges.text('press', f.num('boost'), { press: 'psi' })[0], '20');
        clean(s);
    },
    'the boost scale ends at the most the engine has shown, and is kept': async () => {
        const s = dash({ engineKw: 280 }), f = s.dash.feed, VW = 'de.bmw.infotainment.vehicle.Vehicle2';
        const run = (bar, pct) => { s.feed(FES, 'statusSwitchDriveDynamicSport2', { displayBoostPressure: Math.round(bar * 100) }); s.feed(FES, 'statusVehicleDynamicEngine', { displaySportEnginePower: pct }); for (let t = 0; t <= 400; t += 40) f._learn(clock += 40); };
        let clock = 1e6; drive(s, 1); run(0, 0); assert.strictEqual(f.boostTop(), 1.2);
        run(0.7, 40); assert.strictEqual(f.boostTop(), 1.2, 'part load says nothing about the top'); run(0.7, 40); run(0.9, 97); run(0.9, 97); assert.strictEqual(f.boostTop(), 0.9);
        f.boostRun = []; s.feed(FES, 'statusSwitchDriveDynamicSport2', { displayBoostPressure: 190 }); f._learn(clock += 40); assert.strictEqual(f.boostTop(), 0.9, 'a spike'); f.boostRun = [];
        run(1.4, 98); assert.strictEqual(f.boostTop(), 1.4);
        s.dash.second(); const kept = s.values._boost; assert.deepStrictEqual(kept, { bar: 1.4, full: true }); clean(s);
        const again = dash({ _boost: kept }); assert.strictEqual(again.dash.feed.boostTop(), 1.4); again.ctx.settings.set('boostMax', 2); assert.strictEqual(again.dash.feed.boostTop(), 2);
        again.ctx.settings.set('boostMax', 0); assert.strictEqual(again.dash.feed.boostTop(), 1.2, 'picked again: learns again'); void VW; clean(again);
    },
    'full boost: the light runs while it lasts, then stops': async () => {
        const s = dash({ sweep: false, boostMax: 1 }), b = (n) => s.feed(FES, 'statusSwitchDriveDynamicSport2', { displayBoostPressure: n }), go = (v) => s.feed('de.bmw.infotainment.vehicle.Vehicle2', 'statusCarSpeed2', { speedVehicleCentreOfGravity: v * 64 });
        drive(s, 1); rpm(s, 3000); go(60); b(0); b(50); await sleep(250);
        const loops = () => s.cr.anims.filter((x) => x.o.loop).length; assert.strictEqual(loops(), 0);
        b(95); await sleep(250); assert.strictEqual(loops(), 2, 'the bar and the panel'); await sleep(300); assert.strictEqual(loops(), 2, 'started once');
        assert(!s.cr.anims.some((x) => x.o.loop && x.ref === s.dash.live.dial.ref), 'the dial stays as it is');
        b(85); await sleep(200); assert(s.dash.boosting, 'holds on a little below'); b(40); await sleep(900); assert(!s.dash.boosting); assert.strictEqual(s.cr.count.stop, 2);
        s.dash.apply({ boostFx: false }); b(100); await sleep(250); assert.strictEqual(loops(), 2, 'switched off');
        s.dash.apply({ boostFx: true }); go(0); await sleep(250); assert.strictEqual(loops(), 2, 'standing still'); clean(s);
    },
    'broken values in the settings file fall back to the defaults': async () => {
        const s = dash({ lookPlus: 'nonsense', colourPlus: 7, bar1: null, redline: 'x', rate: -1, bright: 3 }); drive(s, 2); rpm(s, 900);
        assert.strictEqual(s.dash.shown.look, 'track'); assert.strictEqual(s.dash.get('redline'), 7000); assert.strictEqual(s.dash.get('bright'), 100);
        clean(s);
    },
    'a preview ends by itself or with the next drive mode': async () => {
        const s = dash(); drive(s, 4); s.dash.show('individual', 60000); assert.strictEqual(s.dash.shown.mode, 'individual');
        drive(s, 7); assert.strictEqual(s.dash.shown.mode, 'eco'); clean(s);
    },
    'time zones': () => { assert.strictEqual(tz.offset(330), 330); assert(Object.keys(tz.ZONES).every((z) => typeof tz.offset(Number(z)) === 'number')); },
};

process.on('unhandledRejection', (e) => { console.error(e); process.exit(1); });
(async () => {
    let bad = 0;
    const only = process.argv[2], names = Object.keys(tests).filter((n) => !only || n.indexOf(only) >= 0);
    for (const n of names) {
        try { await tests[n](); console.log('ok    ' + n); } catch (e) { bad++; console.log('FAIL  ' + n + '\n      ' + String(e && e.stack || e).split('\n').slice(0, 5).join('\n      ')); }
    }
    console.log(names.length - bad + ' of ' + names.length + ' passed on Node ' + process.version);
    process.exit(bad ? 1 : 0);
})();
