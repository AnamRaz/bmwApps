'use strict';
/**
 * limit_sign.js - the speed limit the car's own cluster shows (Speed Limit Info), read and drawn as a road sign.
 *
 * The signal (research Dec 12 2026, from other owners' public apps; not yet seen on one of our cars): the SOME/IP EVENT
 * de.bmw.dass.TrafficSignRecognition / TrafficSignRecognition (service 13632, event 32769, instance 1, about twice a
 * second; app.json "_broadcasts", no getter). Its members are plain UInt8s:
 *   presentClassLimitSpeed   the limit in steps of 5 in the sign's unit: 6 = 30, 8 = 40, 10 = 50 (seen on cars), 1..28 and
 *                            30 = 5..150; 0 the limit lifted, 29 a chime request (not a speed), 254 none, 255 unfilled
 *   unitOfMeasurementSpeedLimit  0 km/h, 1 mph, 2 none, 3 invalid
 *   presentWithdrawalLimitSpeed  1 a limit, 2 lifted
 * BMW's own TrafficSignDisplayControl.displaySpeedLimitAndNoPassingRestriction looked like the one, but its provider never
 * came up on three owners' cars, so it isn't asked for.
 *
 *   const sign = new LimitSign(log);
 *   extra['de.bmw.dass.TrafficSignRecognition'] = { TrafficSignRecognition: (v) => sign.feed(v) };
 *   sign.now()  ->  { shown: 45, unit: 'mph' } or null (none, lifted, or nothing for STALE_MS)
 *   paintSign(w, h, cur, fonts) -> RGBA: a US sign (white, black frame, SPEED LIMIT) in mph, a round one (red ring) in km/h
 *
 * Plain Node 8 (the car's 8.16.2).
 */
const textRaster = require('./hud_text');

const IFACE = 'de.bmw.dass.TrafficSignRecognition';
const EVENT = 'TrafficSignRecognition';
const STALE_MS = 6000;           // the event comes about twice a second: a sign with nothing for this long goes away
const LOG_RAW = 5;               // the first few events are logged whole (the first car test checks the decoding)

const isNum = (x) => typeof x === 'number' && isFinite(x);
/** A number as the car may hand it over: a number or a numeric string, else null. */
const numOf = (x) => (isNum(x) ? x : typeof x === 'string' && /^\s*\d+\s*$/.test(x) ? Number(x) : null);

/** The event -> { shown, unit } or null. Pure. */
function decode(v) {
    if (!v || typeof v !== 'object') return null;
    const cls = numOf(v.presentClassLimitSpeed);
    const wd = numOf(v.presentWithdrawalLimitSpeed);
    const uRaw = v.unitOfMeasurementSpeedLimit, u = numOf(uRaw);
    if (cls === null || cls <= 0 || cls === 29 || cls > 30 || wd === 2) return null;
    const unit = u === 1 || /MPH|MILE/i.test(String(uRaw)) ? 'mph' : u === 0 || /KM/i.test(String(uRaw)) ? 'kmh' : null;
    if (!unit) return null;
    return { shown: cls * 5, unit };
}

class LimitSign {
    constructor(log) {
        this.log = log || { info() {} };
        this.cur = null;         // { shown, unit }
        this.at = 0;             // when the last event came
        this.n = 0;
        this.key = '';
    }

    feed(v) {
        this.n++;
        this.at = Date.now();
        if (this.n <= LOG_RAW) this.log.info('speed limit event ' + this.n + ': ' + String(JSON.stringify(v)).slice(0, 300));
        const d = decode(v);
        const key = d ? d.shown + ' ' + d.unit : 'none';
        if (key !== this.key) {
            this.log.info('speed limit: ' + key + ' (class ' + (v && v.presentClassLimitSpeed) + ', unit ' + (v && v.unitOfMeasurementSpeedLimit) +
                ', withdrawal ' + (v && v.presentWithdrawalLimitSpeed) + ')');
            this.key = key;
        }
        this.cur = d;
    }

    /** The sign to show now, or null. */
    now(t) {
        if (!this.cur || (t || Date.now()) - this.at > STALE_MS) return null;
        return this.cur;
    }
}

/* Signed distances (negative inside) for the sign's shapes, in px. */
function sdRoundRect(px, py, cx, cy, hw, hh, r) {
    const qx = Math.abs(px - cx) - hw + r, qy = Math.abs(py - cy) - hh + r;
    return Math.min(Math.max(qx, qy), 0) + Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) - r;
}

/** Over-composite straight RGBA colour c with coverage a (0..1) onto out at pixel i. */
function over(out, i, c, a) {
    if (a <= 0) return;
    const o = i * 4, da = out[o + 3] / 255, sa = a * (c[3] === undefined ? 1 : c[3] / 255);
    const ra = sa + da * (1 - sa);
    if (ra <= 0) return;
    for (let k = 0; k < 3; k++) out[o + k] = Math.round((c[k] * sa + out[o + k] * da * (1 - sa)) / ra);
    out[o + 3] = Math.round(ra * 255);
}

/** A text's coverage, centred in a w x h box at (x, y) of the out buffer, in colour c. */
function stamp(out, W, H, s, font, x, y, w, h, c) {
    const m = textRaster.mask(w, h, s, { font, align: 'center' });
    for (let yy = 0; yy < h; yy++) {
        const ty = y + yy;
        if (ty < 0 || ty >= H) continue;
        for (let xx = 0; xx < w; xx++) {
            const tx = x + xx;
            if (tx < 0 || tx >= W) continue;
            const a = m[yy * w + xx];
            if (a) over(out, ty * W + tx, c, a / 255);
        }
    }
}

const WHITE = [255, 255, 255, 255], BLACK = [12, 12, 12, 255], RED = [214, 20, 28, 255];
const SHADE = [0, 0, 0, 150];

/**
 * The sign, w x h RGBA (transparent round it). cur null: all clear. fonts (hud/fonts names): { num, word } for the US sign,
 * { round, num3 } (three digits) for the round one.
 * mph: the US "SPEED LIMIT" sign, a white upright rectangle with a black frame; km/h: the round European one.
 */
function paintSign(w, h, cur, fonts) {
    const out = Buffer.alloc(w * h * 4, 0);
    if (!cur) return out;
    const fill = (sd, c) => {
        for (let y = 0; y < h; y++) {
            for (let x = 0; x < w; x++) {
                const d = sd(x + 0.5, y + 0.5);
                const a = Math.max(0, Math.min(1, 0.5 - d));
                if (a > 0) over(out, y * w + x, c, a);
            }
        }
    };
    const s = String(cur.shown);
    const numH = textRaster.loadFont(fonts.num).metrics.cellHeight;
    if (cur.unit === 'mph') {
        // portrait, as the real sign (24 x 30 in): a soft shadow, white face, black frame inset, SPEED / LIMIT, the number
        const sw = Math.min(w - 6, Math.round((h - 6) * 0.8)), sh = Math.round(sw / 0.8);
        const cx = w / 2, cy = h / 2 - 1, hw = sw / 2, hh = sh / 2, r = sw * 0.09;
        fill((x, y) => sdRoundRect(x, y, cx + 1.5, cy + 2.5, hw, hh, r) - 1.5, SHADE);
        fill((x, y) => sdRoundRect(x, y, cx, cy, hw, hh, r), WHITE);
        const bw = Math.max(2, Math.round(sw * 0.035)), inset = Math.max(3, Math.round(sw * 0.05));
        fill((x, y) => Math.abs(sdRoundRect(x, y, cx, cy, hw - inset, hh - inset, r * 0.7) + bw / 2) - bw / 2, BLACK);
        const wordH = textRaster.loadFont(fonts.word).metrics.cellHeight;
        const top = Math.round(cy - hh + inset + bw + sh * 0.04), bx = Math.round(cx - hw), bw2 = Math.round(sw);
        stamp(out, w, h, 'SPEED', fonts.word, bx, top, bw2, wordH, BLACK);
        stamp(out, w, h, 'LIMIT', fonts.word, bx, top + Math.round(wordH * 0.92), bw2, wordH, BLACK);
        const nTop = Math.round(top + wordH * 1.92 + (cy + hh - inset - bw - (top + wordH * 1.92) - numH) / 2);
        stamp(out, w, h, s, fonts.num, bx, nTop, bw2, numH, BLACK);
    } else {
        // round: white disc, red ring (about a tenth of the diameter), the number in black
        const R = Math.min(w, h) / 2 - 3, cx = w / 2, cy = h / 2, ring = R * 0.19;
        fill((x, y) => Math.hypot(x - cx - 1.5, y - cy - 2.5) - R - 1.5, SHADE);
        fill((x, y) => Math.hypot(x - cx, y - cy) - R, RED);
        fill((x, y) => Math.hypot(x - cx, y - cy) - (R - ring), WHITE);
        const font = s.length > 2 ? fonts.num3 || fonts.round || fonts.num : fonts.round || fonts.num;
        const fh = textRaster.loadFont(font).metrics.cellHeight;
        stamp(out, w, h, s, font, 0, Math.round(cy - fh / 2), w, fh, BLACK);
    }
    return out;
}

module.exports = { LimitSign, decode, paintSign, IFACE, EVENT, STALE_MS };
