'use strict';
/**
 * Artura Cluster: a McLaren Artura style instrument cluster for BMW iDrive 7, drawn through cluster-render.
 * dash.js draws the cluster; page.js is the settings page on the centre screen. The dash starts with the car
 * (app.json "autostart") and keeps running when the page is closed.
 */
const mgu = require('./kit/mgu');
const Dash = require('./dash');
const Page = require('./page');

/** The dash, or null when it could not start (the app stays up: ending here would count as a crash). */
function startDash(ctx) {
    try {
        const dash = new Dash(ctx);
        dash.start();
        process.on('exit', () => { try { dash.stop(); } catch (e) { /* ending anyway */ } });
        return dash;
    } catch (e) {
        ctx.log.error('the dash could not start: ' + (e && e.stack || e));
        return null;
    }
}

mgu.run({
    background(bg) {
        if (bg.settings.get('autoStart') === false) { bg.log.info('start with the car is off: waiting to be opened'); return null; }
        return startDash(bg);
    },
    start(ctx) {
        const dash = ctx.background || startDash(ctx);
        if (dash) new Page(ctx, dash).start();
    },
});
