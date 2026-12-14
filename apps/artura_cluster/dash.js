'use strict';
/**
 * dash.js - puts a scene (scene.js) on the cluster and keeps it moving.
 *
 * At most 8 layers: a black backdrop, the rev counter, the shift lights, the bars, the left panel, the static
 * picture, the digits, and the Track look's power bar. What moves is sent as one small "animate" message a layer:
 * the cluster then slides from the old value to the new one by itself, at its own frame rate, over about the time
 * until the next value is due. Text is redrawn into the static picture a few hundred bytes at a time.
 *
 * Every timer and callback runs in guard(): an uncaught exception would end the app, and the car removes an app
 * that keeps ending. Plain Node 8 (the car runs 8.16.2).
 */
const { ClusterRender } = require('./cluster_render_client');
const { Art } = require('./art');
const Feed = require('./feed');
const scene = require('./scene');
const styles = require('./styles');
const gauges = require('./gauges');
const shaders = require('./shaders');
const options = require('./options');
const tz = require('./tz');

const isNum = gauges.isNum;
const Z = { back: 0, dial: 10, lamps: 11, bars: 12, left: 13, pow: 14, art: 20, digits: 30 };
const SLIDE_MIN = 30, SLIDE_MAX = 160;                     // ms a value takes to its new place
const KNOWN_MODE_LATE = 4000;                              // no drive mode from the car by then: Comfort
const BLINK_MS = 60;                                       // past the shift point: lamps on and off, 8 times a second
const SURGE_MS = 420;                                      // full boost: one turn of the running light
const c01 = (c) => c.map((v) => v / 255);

class Dash {
    constructor(ctx) {
        this.ctx = ctx; this.log = ctx.log;
        this.feed = new Feed(ctx, (k) => this.get(k));
        this.client = null;
        this.art = new Art(scene.W, scene.H);
        this.live = {};                                    // layer name -> { ref, last: { uniform -> slide } }
        this.assets = {};
        this.shown = null;                                 // { mode, look, colour, scheme, sc } on the cluster now
        this.preview = null;                               // { mode, until }: the settings page shows another mode for a while
        this.statusFns = []; this.lastStatus = '';
        this.states = {}; this.drops = []; this.sent = 0; this.rate = 0;
        this.noRamp = 0;                                   // animations refused; from the third on, values are set directly
        this.t0 = Date.now();
    }

    start() {
        const path = process.env.CLUSTER_SOCKET || (this.ctx.spec.config || {}).socketPath;
        this.client = new ClusterRender(this.ctx.spec.id, path);
        const c = this.client;
        ['_write'].forEach((n) => { const f = c[n].bind(c); c[n] = (m) => { this.sent++; return f(m); }; });   // messages a second, for the status line
        c.on('ready', () => this.guard('ready', () => { this.log.info('cluster-render ready'); this.status(); }));
        c.on('disconnected', () => this.guard('disconnected', () => this.lost()));
        c.on('layer', (ref, state, reason) => { if (this.states[ref] !== state) { this.states[ref] = state; if (reason) this.log.info('layer ' + ref + ' ' + state + ': ' + reason); this.status(); } });
        c.on('refused', (op, ref, reason) => this.guard('refused', () => {
            this.log.warn('cluster-render refused ' + op + ' ' + ref + ': ' + reason);
            if (op === 'animate' && Object.keys(this.live).some((n) => this.live[n].ref === ref) && ++this.noRamp === 3) this.steps();
        }));
        c.on('error', (e) => this.log.warn('cluster-render: ' + e));
        c.connect();
        this.feed.onMode(() => this.guard('mode', () => { this.preview = null; this.refresh(); }));   // a real change ends a preview
        this.feed.onState(() => this.guard('vehicle state', () => this.refresh()));
        this.ctx.settings.onChange((k) => this.guard('setting', () => this.setting(k)));
        this.refresh();
        this.arm();
        this.slow = setInterval(() => this.guard('slow', () => this.second()), 1000);
    }
    stop() {
        clearInterval(this.timer); clearInterval(this.slow);
        if (this.client) this.client.close();
    }
    guard(what, fn) {
        try { return fn(); } catch (e) {
            const s = what + ': ' + (e && e.stack || e);
            if (s !== this.lastError) { this.lastError = s; this.log.error(s); }
            return undefined;
        }
    }

    /* ---------- settings ---------- */
    /** A setting's definition: the stock list's (app.json) or our own page's (options.js). */
    item(k) { return this.ctx.settings.item(k) || options[k]; }
    /** A setting, or its default when what is saved isn't a value it can have. */
    get(k) {
        const s = this.item(k), v = this.ctx.settings.get(k);
        if (!s) return v;
        const ok = s.type === 'bool' ? typeof v === 'boolean' : s.type === 'choice' ? s.options.some((o) => o[0] === v) : isNum(v) && s.steps.indexOf(v) >= 0;
        return ok ? v : s.default;
    }
    units() { return { system: this.get('units'), power: this.get('powerUnit'), press: this.get('pressUnit') }; }
    setting(k) {
        if (k === 'rate') return this.arm();
        if (k === 'boostMax') this.feed.forgetBoost();     // picked again: learn again
        if (k !== 'setup' && !this.item(k)) return undefined;      // a saved setup, not a setting
        if (k === 'demo' || k === 'autoStart' || k[0] === '_') return undefined;
        if (this.hush) return undefined;                   // a setup is being written: one refresh at its end
        this.shown = null;
        return this.refresh();
    }
    /** Writes several settings as one change. */
    apply(values) {
        this.hush = true;
        try { Object.keys(values).forEach((k) => { if (this.item(k)) this.ctx.settings.set(k, values[k]); }); } finally { this.hush = false; }
        this.setting('setup');
    }

    /* ---------- what to show ---------- */
    mode() {
        if (this.preview && Date.now() < this.preview.until) return this.preview.mode;
        const pin = this.get('follow');
        if (pin !== 'auto') return pin;
        return this.feed.mode || 'comfort';
    }
    /** Shows a drive mode's look for a while, from the settings page. */
    show(mode, ms) { this.preview = { mode, until: Date.now() + (ms || 15000) }; this.guard('preview', () => this.refresh()); }
    lookOf(mode) { return this.get(styles.key('look', mode)); }
    colourOf(mode) { const c = this.get(styles.key('colour', mode)); return c === 'own' ? styles.OWN[this.lookOf(mode)] || 'amber' : c; }

    /** The redline now: lower while the oil is cold, as the Artura does. */
    redline() {
        const r = this.get('redline'), oil = this.feed.num('oil');
        if (!this.get('coldGuard') || !isNum(oil) || oil >= 65) return r;
        return r - (oil < 25 ? 2000 : oil < 45 ? 1500 : 750);
    }
    scaleMax() { return Math.ceil((this.get('redline') + 400) / 1000) * 1000; }

    refresh() {
        const mode = this.mode(), look = this.lookOf(mode), f = this.feed;
        if (f.drop() || look === 'off') { if (this.shown || Object.keys(this.live).length) this.clear(); this.shown = null; this.want = look; this.status(); return; }
        if (f.hold()) { this.status(); return; }
        if (!f.mode && this.get('follow') === 'auto' && !this.preview && Date.now() - this.t0 < KNOWN_MODE_LATE && !f.demo()) { this.status(); return; }
        const red = this.redline(), s = this.shown;
        if (s && s.mode === mode && s.look === look && s.red === red) return;
        this.build(mode, look, red);
    }

    /* ---------- layers ---------- */
    clear() {
        Object.keys(this.live).forEach((n) => this.client.drop(this.live[n].ref));
        Object.keys(this.assets).forEach((n) => this.client.drop(this.assets[n]));
        this.live = {}; this.assets = {}; this.states = {};
    }
    /** An effect layer, kept as it is when the same shader is already there at the same place. */
    layer(name, box, fs, sets) {
        const old = this.live[name], key = [box.x, box.y, box.w, box.h].join() + fs;
        let x = old;
        if (!old || old.key !== key) {
            if (old) { this.client.drop(old.ref); delete this.states[old.ref]; }
            x = this.live[name] = { key, last: {}, ref: this.client.effect({ target: 'panel', klass: 'content', z: Z[name], x: box.x, y: box.y, w: box.w, h: box.h, fs }) };
        }
        Object.keys(sets || {}).forEach((u) => this.set(x, u, sets[u]));
        this.kept[name] = true;
        return x;
    }
    set(x, name, v) {
        const k = v.join(' ');
        if (x.last[name] === k) return;
        x.last[name] = k;
        this.client.uniform(x.ref, name, v);
    }
    asset(name, w, h, format, px) {
        if (!this.assets[name]) this.assets[name] = this.client.asset({ target: 'panel', format, w, h, sampling: 'nearest' });
        this.client.pixels(this.assets[name], null, px);
        return this.assets[name];
    }

    build(mode, look, red) {
        const t0 = Date.now(), c = this.client, colour = this.colourOf(mode), sc = styles.scheme(look, colour, this.get('bright'));
        this.art.clear(0, 0, scene.W, scene.H);
        const s = scene.build(this.art, {
            look, mode, feed: this.feed, get: (k) => this.get(k), units: this.units(), scheme: sc, redline: red, max: this.scaleMax(),
            panel: this.get(styles.key('panel', mode)), clock: () => this.clock(),
        });
        this.kept = {};
        const W = scene.W, H = scene.H, ring = { u_tail: c01(sc.tail), u_head: c01(sc.head), u_hot: c01(sc.hot), u_red: [red / this.scaleMax()], u_flash: [0] };
        this.layer('back', { x: 0, y: 0, w: W, h: H }, shaders.backdrop(W, H, s.hole));
        // the digits' sheets, the picture and its colours
        const sf = scene.sheet(s.digits.speedFont), gf = scene.sheet(s.digits.gearFont);
        const sa = this.assets[s.digits.speedFont] || this.asset(s.digits.speedFont, sf.w, sf.tall, 'r8', sf.px);
        const ga = this.assets[s.digits.gearFont] || this.asset(s.digits.gearFont, gf.w, gf.tall, 'r8', gf.px);
        s.cells.forEach((k) => { k.last = k.key(); k.at = t0; k.draw(this.art); });
        const aa = this.asset('art', W, H, 'r8', this.art.px);
        const pal = Buffer.alloc(32, 255);
        ['line', 'alt', 'text', 'accent', 'hot', 'gear', 'warn', 'cold'].forEach((n, i) => sc[n].forEach((v, k) => { pal[i * 4 + k] = v; }));
        const pa = this.asset('pal', 8, 1, 'rgba8', pal);

        const main = s.dial || s.strip;
        this.layer('dial', main, main.fs, ring);
        if (s.lamps) this.layer('lamps', s.lamps, s.lamps.fs, { u_a: c01(sc.lights[0]), u_b: c01(sc.lights[1]), u_c: c01(sc.lights[2]), u_flash: [0] });
        const heat = { u_warn: c01(sc.warn), u_hot: c01(sc.hot) };
        if (s.bars) this.layer('bars', s.bars, s.bars.fs, s.bars.heat ? heat : {});
        if (s.left) this.layer('left', s.left, s.left.fs, s.left.ball ? { u_head: ring.u_head } : Object.assign({ u_tail: ring.u_tail, u_head: ring.u_head }, heat));
        if (s.pow) this.layer('pow', s.pow, s.pow.fs, { u_tail: ring.u_tail, u_head: ring.u_head });
        if (s.bars) this.live.bars.surge = s.bars.heat;
        if (s.left) this.live.left.surge = !!s.left.heat;
        const before = this.live.art, art = this.layer('art', { x: 0, y: 0, w: W, h: H }, shaders.ART);
        if (art !== before) { c.bind(art.ref, 'u_art', aa); c.bind(art.ref, 'u_pal', pa); }
        const was = this.live.digits, dg = this.layer('digits', s.digits, s.digits.fs, { u_sc: c01(sc.speed), u_gc: c01(sc.gear) });
        if (dg !== was) { c.bind(dg.ref, 'u_sf', sa); c.bind(dg.ref, 'u_gf', ga); }
        Object.keys(this.live).forEach((n) => { if (!this.kept[n]) { c.drop(this.live[n].ref); delete this.live[n]; } });

        const first = !this.swept && !this.shown;
        this.shown = { mode, look, colour, scheme: sc, sc: s, red, text: '' };
        this.feed.need(gauges.needs([].concat(s.bars ? s.bars.ids : [], ['read1', 'read2'].map((k) => this.get(k)), s.left && s.left.ids ? ['boost'] : [],
            this.get(styles.key('panel', mode)) === 'list' ? styles.SLOTS.slice(6).map((k) => this.get(k)) : [])).concat(this.get('show48') ? ['b48', 'b48a'] : []));
        this.log.info('showing ' + mode + ': ' + look + ', ' + colour + ', ' + Object.keys(this.live).length + ' layers, drawn in ' + (Date.now() - t0) + ' ms');
        if (first && this.get('sweep')) this.sweep();
        this.tick();
        this.status();
    }

    /** The needle runs to the end and back once, when the dash first comes on and the car stands. */
    sweep() {
        this.swept = true;
        const v = this.feed.num('speed');
        if (isNum(v) && v > 3) return;
        this.sweeping = Date.now() + 1500;
        const anim = this.client.animate(this.live.dial.ref, { property: 'uniform', name: 'u_v', keys: [[0, 0, 0, 0], [650, 1, 1, 0], [800, 1, 1, 0], [1450, 0, 0, 0]] });
        this.live.dial.slide = { from: [0, 0, 0], to: [0, 0, 0], at: this.sweeping - SLIDE_MAX, ms: 0, anim };      // then it glides from zero to the revs
    }

    /* ---------- moving ---------- */
    arm() {
        clearInterval(this.timer);
        this.step = Math.round(1000 / (this.calm ? 20 : this.get('rate')));
        this.timer = setInterval(() => this.guard('tick', () => this.tick()), this.step);
    }
    /**
     * Slides uniform u_v of a layer to vals: the cluster plays the ramp by itself from where it is now, over the
     * time since the last value, so it arrives as the next one is due. Values closer than eps to the last are not sent.
     */
    slide(name, vals, eps) {
        const x = this.live[name], now = Date.now();
        if (!x) return;
        const p = x.slide, r = (v) => Math.round(v * 1e4) / 1e4;
        vals = vals.map(r);
        if (p && vals.every((v, i) => Math.abs(v - p.to[i]) < eps)) return;
        if (this.noRamp >= 3) { x.slide = { from: vals, to: vals, at: now, ms: 0, anim: 0 }; this.client.uniform(x.ref, 'u_v', vals); return; }
        let from = vals, ms = 0;
        if (p) {
            const t = p.ms ? Math.min(1, (now - p.at) / p.ms) : 1;
            from = p.from.map((v, i) => v + (p.to[i] - v) * t);
            ms = Math.max(SLIDE_MIN, Math.min(SLIDE_MAX, now - p.at));
        }
        const keys = ms ? [[0].concat(from.map(r)), [ms].concat(vals)] : [[0].concat(vals)];
        const anim = this.client.animate(x.ref, { property: 'uniform', name: 'u_v', anim: p ? p.anim : 0, keys });
        x.slide = { from, to: vals, at: now, ms, anim };
    }
    /** This cluster-render plays no animations: from now on every value is set directly, a step at a time. */
    steps() {
        this.log.warn('cluster-render plays no animations here: the needles move in steps');
        Object.keys(this.live).forEach((n) => { const x = this.live[n]; if (x.slide) { this.client.stop(x.ref, x.slide.anim); x.slide = null; } ['turn', 'fade'].forEach((k) => { if (x[k]) this.client.stop(x.ref, x[k]); x[k] = 0; }); x.full = false; });
    }
    /**
     * Full boost: light runs through the boost bar (and the Performance panel's) and it glows, from 92 % of the most this engine
     * makes until it is back under 80 %. Two small messages a layer at each end; the cluster plays the rest by itself.
     */
    surge(now) {
        const f = this.feed, b = f.num('boost'), v = f.num('speed'), part = isNum(b) ? b / f.boostTop() : 0;
        const on = this.get('boostFx') && this.noRamp < 3 && b > 0.3 && v > 5 && part >= (this.boosting ? 0.8 : 0.92);
        this.boosting = on;
        Object.keys(this.live).forEach((n) => {
            const x = this.live[n], c = this.client;
            if (!x.surge || (!on && !x.turn)) return;
            if (on !== !!x.full) {
                x.full = on; x.since = now;
                if (on && !x.turn) x.turn = c.animate(x.ref, { property: 'uniform', name: 'u_t', loop: true, keys: [[0, 0], [SURGE_MS, 1]] });
                x.fade = c.animate(x.ref, { property: 'uniform', name: 'u_full', anim: x.fade || 0, keys: on ? [[0, 0], [160, 1]] : [[0, 1], [320, 0]] });
            } else if (!on && now - x.since > 600) { c.stop(x.ref, x.turn); x.turn = 0; }
        });
    }
    tick() {
        const s = this.shown, now = Date.now();
        if (!s || !this.live.dial) return;
        const f = this.feed, sc = s.sc, d = f.car.data(), rpm = isNum(d.rpm) ? d.rpm : 0, max = this.scaleMax();
        this.n = (this.n || 0) + 1;
        const slowTurn = this.n % Math.max(1, Math.round(100 / this.step)) === 0;       // about 10 times a second
        const load = this.get('powerArc') ? Math.max(0, Math.min(1, f.num('load') || 0)) : 0;
        if (!(this.sweeping > now)) this.slide('dial', [Math.max(0, Math.min(1, rpm / max)), sc.dial ? Math.round(load * 100) / 100 : 0, 0], 0.0008);

        // the shift point: the lamps fill up to it, then everything flashes until the revs fall
        const point = s.red - this.get('shiftBefore'), from = point * 0.62;
        const over = this.get('shiftStyle') !== 'off' && rpm >= (this.flashing ? point - 120 : point) && rpm > 1500;
        this.flashing = over;
        const flash = over ? (Math.floor(now / BLINK_MS) % 2 ? 2 : 1) : 0;
        if (sc.lamps) {
            if (slowTurn || over || rpm > from) this.slide('lamps', [Math.max(0, Math.min(1.02, (rpm - from) / (point - from))), 0, 0], 0.004);
            this.set(this.live.lamps, 'u_flash', [flash]);
        }
        this.set(this.live.dial, 'u_flash', [flash === 2 ? 1 : 0]);

        // digits: at most 20 changes a second, faster can't be read
        if (!(now - this.digitsAt < 48) || s.text === '') this.digits(s, d, over, now);
        if (slowTurn) {
            if (sc.pow) this.slide('pow', [load, 0, 0], 0.008);
            if (sc.bars) {
                const r = sc.bars.ids.map((id) => gauges.read(id, f, (k) => this.get(k), this.units()));
                this.slide('bars', [0, 1, 2, 3].map((i) => (r[i] ? r[i].frac : 0)), 0.004);
                r.forEach((g, i) => this.set(this.live.bars, 'u_c' + i, c01((gauges.LIST[sc.bars.ids[i]].rise ? null : { hot: s.scheme.hot, warn: s.scheme.warn, cold: s.scheme.cold }[g.state]) || s.scheme.bar)));
            }
            this.surge(now);
            if (sc.left && sc.left.ids) this.slide('left', sc.left.ids.map((id) => gauges.read(id, f, (k) => this.get(k), this.units()).frac), 0.004);
        }
        if (sc.left && sc.left.ball && this.n % 2 === 0) {
            const side = this.get('gFlip') ? -1 : 1, cut = (v) => Math.max(-1.1, Math.min(1.1, v / sc.left.ball));
            this.slide('left', [cut(f.g.lat) * side, cut(-f.g.long), 0], 0.006);
        }
        this.texts(sc, now);
    }
    digits(s, d, over, now) {
        const sc = s.sc.digits, k = this.get('units') === 'metric' ? 1 : 1 / 1.609344;
        const speed = isNum(d.speed) ? String(Math.max(0, Math.round(d.speed * k))) : '-', gear = scene.gearText(d, scene.program(this.feed, this.shown.mode)), key = speed + '|' + gear + '|' + over;
        if (key === s.text) return;
        const old = s.text.split('|'), x = this.live.digits;
        s.text = key; this.digitsAt = now;
        if (old[0] !== speed) this.client.uniform(x.ref, 'u_s', [].concat.apply([], scene.layText(sc.speedFont, speed, sc.speedX, 3)), { type: 'vec3' });
        if (old[1] !== gear) this.set(x, 'u_g', scene.layText(sc.gearFont, gear, /\d/.test(gear) ? sc.gearX : sc.midX, 1)[0]);
        this.set(x, 'u_gc', c01(over ? s.scheme.hot : s.scheme.gear));
    }
    /** Redraws the text cells whose value changed, a few at a time so one tick never takes long. */
    texts(sc, now) {
        let n = 0;
        for (let i = 0; i < sc.cells.length && n < 3; i++) {
            const c = sc.cells[(i + (this.cellAt || 0)) % sc.cells.length];
            if (now - c.at < c.ms) continue;
            c.at = now;
            const k = c.key();
            if (k === c.last) continue;
            c.last = k; n++;
            this.art.clear(c.x, c.y, c.w, c.h);
            this.art.clip = [c.x, c.y, c.x + c.w, c.y + c.h];
            c.draw(this.art);
            this.art.clip = [0, 0, scene.W, scene.H];
            this.client.pixels(this.assets.art, [{ x: c.x, y: c.y, w: c.w, h: c.h }], this.art.rows(c.x, c.y, c.w, c.h));
        }
        this.cellAt = ((this.cellAt || 0) + 1) % sc.cells.length;
    }

    /* ---------- housekeeping ---------- */
    second() {
        this.rate = this.sent; this.sent = 0;
        if (this.preview && Date.now() >= this.preview.until) { this.preview = null; this.shown = this.shown && this.mode() === this.shown.mode ? this.shown : null; }
        const L = this.feed.learnt, kept = this.ctx.settings.get('_boost') || {};
        if (L.bar && (L.full !== kept.full || !(Math.abs(L.bar - kept.bar) < 0.02))) this.ctx.settings.set('_boost', { bar: L.bar, full: L.full });
        this.refresh();
    }
    /** The cluster service went away. Twice in a minute: send less often until the next start. */
    lost() {
        const now = Date.now();
        this.states = {};
        this.drops = this.drops.filter((t) => now - t < 60000).concat([now]);
        if (this.drops.length >= 2 && !this.calm && !this.feed.drop()) { this.calm = true; this.log.warn('cluster-render went away twice in a minute: 20 updates a second from now on'); this.arm(); }
        this.status();
    }
    clock() {
        const z = tz.offset(this.get('timeZone')), d = new Date(Date.now() + (z === null ? -new Date().getTimezoneOffset() : z) * 60000);
        let h = d.getUTCHours();
        const m = d.getUTCMinutes(), half = this.get('clock') === '12h', end = half ? (h < 12 ? ' AM' : ' PM') : '';
        if (half) h = h % 12 || 12;
        return h + ':' + (m < 10 ? '0' : '') + m + end;
    }
    onStatus(fn) { this.statusFns.push(fn); }
    status() {
        const f = this.feed, n = Object.keys(this.live).length, up = Object.keys(this.states).filter((r) => this.states[r] === 'shown').length;
        const s = !this.client || !this.client.ready ? 'Waiting for Cluster Render (install it from the Store)'
            : f.drop() || f.hold() ? 'Waiting: the car is switching on or off' : !this.shown ? (this.want === 'off' ? "BMW's own cluster in this mode" : 'Waiting for the drive mode')
                : styles.MODE_NAMES[this.shown.mode] + ' · ' + styles.LOOKS[this.shown.look] + ' · ' + Math.min(up, n) + ' of ' + n + ' layers' + (this.calm ? ' · calm' : '');
        if (s === this.lastStatus) return;
        this.lastStatus = s;
        this.statusFns.forEach((fn) => fn(s));
    }
}

module.exports = Dash;
