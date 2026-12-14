'use strict';
/**
 * glide.js - the rev needle's motion between the car's values.
 *
 * The car sends the revs 10 to 20 times a second, and cluster-render passes values on 30 times a second, out of step with
 * the display. So the needle gets a short path in time instead of a value, and the shader reads where it is at each frame
 * from a clock the cluster runs by itself (shaders.js PATH, dash.js revs):
 *
 *   until keep[0]   on along the path before, so it doesn't matter when in that time the new one arrives
 *   until keep[1]   to where the revs are by then
 *   until keep[2]   on, more slowly, in case the next value is late
 *
 * A path: { t: when it starts, s; k: [three times after that]; v: [the value at the start and at each of them] }.
 * Plain Node 8.
 */
const KEEP = 0.055;                                        // s: longer than cluster-render's step and the way to the display
const COAST = 0.2, COAST_SPEED = 0.6;                      // s, and of the speed it arrived with
const STRETCH = 0.9;                                       // of the time between values, to get to the new one
const LEAD = 0.35;                                         // how much of the way the revs go on meanwhile is drawn ahead
const GAP_MAX = 0.3;                                       // s: a longer pause says nothing about the speed

/** A path's value at t seconds. The shader reads it the same way. */
function at(p, t) {
    const s = t - p.t, k = p.k, v = p.v;
    if (s < k[0]) return v[0] + (v[1] - v[0]) * Math.max(-1, s / k[0]);
    if (s < k[1]) return v[1] + (v[2] - v[1]) * (s - k[0]) / (k[1] - k[0]);
    return v[2] + (v[3] - v[2]) * Math.min(1, (s - k[1]) / (k[2] - k[1]));
}
const clamp = (v) => Math.max(0, Math.min(1, v));

class Glide {
    constructor() { this.p = null; this.last = null; this.gap = 0.08; }
    /** A new value v (0..1) at t seconds: the path to it. */
    to(v, t) {
        const l = this.last, g = l ? t - l.t : 0;
        let rate = 0;
        if (l && g > 0.005 && g < GAP_MAX) { this.gap = this.gap * 0.8 + g * 0.2; rate = (v - l.v) / g; }
        this.last = { v, t };
        const arrive = KEEP + Math.max(0.03, this.gap * STRETCH);
        return this._path(clamp(v + rate * LEAD * Math.min(arrive, 0.15)), t, arrive, COAST_SPEED);
    }
    /** No newer value came: to the last one, and stay. */
    settle(t) { return this._path(this.last.v, t, KEEP + 0.1, 0); }
    /** Does the path end at the last value and stay there? */
    ends() { return !!this.p && this.p.v[2] === this.last.v && this.p.v[3] === this.last.v; }
    _path(to, t, arrive, speed) {
        const p = this.p, a = p ? clamp(at(p, t)) : to, b = p ? clamp(at(p, t + KEEP)) : to;
        const end = clamp(to + (to - b) / (arrive - KEEP) * COAST * speed);
        this.p = { t, k: [KEEP, arrive, arrive + COAST], v: [a, b, to, end] };
        return this.p;
    }
}
module.exports = { Glide, at, KEEP };
