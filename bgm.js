const LEN = 63.15789;
let raw = {};
const get = u => raw[u] ||= fetch(u).then(r => { if (!r.ok)
    throw Error(r.status); return r.arrayBuffer(); }).catch(e => { delete raw[u]; throw e; });
export const loadBgm = u => get(u).catch(() => { });
const dec = (ac, u) => (ac.bufs ||= {})[u] ||= get(u).then(d => ac.decodeAudioData(d.slice(0)));
const bgmAt = (ac, b, to, at) => { const s = ac.createBufferSource(); s.buffer = b; s.connect(to); s.loop = true; s.loopStart = .2; s.loopEnd = .2 + LEN; s.start(at, .25); return s; };
async function play(ac, u, to, once) { const b = await dec(ac, u); if (!once)
    return bgmAt(ac, b, to, 0); const s = ac.createBufferSource(); s.buffer = b; s.connect(to); s.start(); return s; }
export function mixer(ac, voice, lev, out, u, level) {
    const duck = ac.createGain(), vol = ac.createGain(), hg = ac.createGain(), t1 = ac.createGain(), t2 = ac.createGain(), vg = ac.createGain();
    vol.gain.value = 0;
    voice.connect(vg).connect(out);
    duck.connect(vol).connect(hg).connect(out);
    const ov = ac.createGain(), d2 = ac.createGain();
    ov.connect(d2).connect(out);
    t1.gain.value = -.4;
    t2.gain.value = -.5;
    lev.connect(t1, 1).connect(duck.gain);
    lev.connect(t2, 1).connect(d2.gain);
    let op = null, on = false, src = null, lv = level, dead = false;
    const now = () => ac.currentTime;
    const set = () => { const g = vol.gain; g.cancelScheduledValues(now()); g.setTargetAtTime(op ? 0 : lv, now(), op ? .12 : .3); if (op?.end && !op.last)
        g.setTargetAtTime(lv, Math.max(now(), op.end - .6), .25); };
    const go = async (at = 0) => { if (!lv || dead || src && src.at <= now() + .05)
        return; const me = go.id = {}; try {
        const b = await dec(ac, u);
        if (dead || go.id !== me)
            return;
        try {
            src?.s.stop();
        }
        catch (e) { }
        at = Math.max(at, now());
        src = { s: bgmAt(ac, b, duck, at), at };
    }
    catch (e) { } };
    const endOp = () => { if (!op)
        return; const s = op.s; op.done?.(); op = null; ov.gain.cancelScheduledValues(ac.currentTime); ov.gain.setTargetAtTime(0, ac.currentTime, .12); setTimeout(() => { try {
        s?.stop();
    }
    catch (e) { } }, 700); set(); go(); };
    const startOp = async (u, done, last) => {
        endOp();
        const me = op = { done, last };
        set();
        try {
            ov.gain.cancelScheduledValues(ac.currentTime);
            const g = ac.createGain();
            g.connect(ov);
            const s = await play(ac, u, g, true);
            if (op !== me || dead)
                return s.stop();
            ov.gain.setValueAtTime(.7, ac.currentTime);
            me.s = s;
            me.end = now() + s.buffer.duration;
            set();
            if (!last)
                go(me.end - .75);
            s.onended = () => { if (op === me) {
                if (last)
                    return done?.(true);
                op = null;
                done?.();
                set();
                go();
            } };
        }
        catch (e) {
            if (op === me) {
                op = null;
                done?.();
                set();
                go();
            }
        }
    };
    return { voice(db, t = .1) { vg.gain.setTargetAtTime(10 ** (db / 20), now(), t); }, hold(on) { hg.gain.setTargetAtTime(on ? .25 : 1, now(), .15); }, ready: u => dec(ac, u).catch(() => { }), startOp, endOp, left: () => op ? Math.max(0, op.end ? op.end - ac.currentTime : 99) : 0, on: () => !!op || lv > 0, level(n) { lv = n; set(); go(); }, begin(n = lv) { lv = n; set(); if (!op)
            go();
        else if (lv)
            dec(ac, u).catch(() => { }); }, fade(s) { ov.gain.cancelScheduledValues(ac.currentTime); ov.gain.setTargetAtTime(0, ac.currentTime, s / 4); vol.gain.cancelScheduledValues(ac.currentTime); vol.gain.setTargetAtTime(0, ac.currentTime, s / 4); }, close() { dead = true; try {
            src?.s.stop();
        }
        catch (e) { } } };
}
let pv;
export function preview(u, vol, sec = 7, once) { hush(); if (!vol)
    return; const ac = new AudioContext(), g = ac.createGain(); const me = pv = { ac, g }; ac.resume(); g.gain.value = vol; g.connect(ac.destination); play(ac, u, g, once).then(() => { if (pv !== me)
    return; me.t = setTimeout(() => { g.gain.setTargetAtTime(0, ac.currentTime, .3); me.t = setTimeout(() => pv === me && hush(), 1500); }, sec * 1000); }).catch(() => pv === me && hush()); }
export function hush() { if (!pv)
    return; clearTimeout(pv.t); pv.ac.close(); pv = null; }
