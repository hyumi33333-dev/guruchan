import * as THREE from './vendor/three/three.module.js';
const { sin, cos, PI, min, max, exp, random, abs } = Math, sm = (a, b, x) => { x = min(1, max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
export class Cast {
    constructor(scene) { this.root = new THREE.Group(); scene.add(this.root); this.a = {}; this.mode = this.talk = ''; const all = this.a; this.stage = { group: this.root, gd: { set visible(v) { for (const k in all)
                if (all[k].av.gd)
                    all[k].av.gd.visible = v; } } }; }
    add(name, av) { const h = new THREE.Group(); h.add(av.group); h.visible = false; this.root.add(h); this.a[name] = { av, h, x: 0, r: 0, t: random() * 9, bl: 1.5, nod: 9, wait: 1.5, loud: 0, on: 0, side: 1 }; return av; }
    get av() { return this.a[this.talk].av; }
    get duo() { return this.mode === 'duo'; }
    get other() { return this.duo ? this.a[this.talk === 'guru' ? 'kura' : 'guru'] : null; }
    place(tall) { const d = this.duo ? tall ? .42 : .56 : 0, P = { guru: [-d, .20, .44], kura: [d - .05, -.20, -.10] }; for (const k in this.a) {
        const c = this.a[k], [x, r, z] = P[k] || [0, 0, 0];
        c.h.visible = this.duo || k === this.talk;
        c.h.position.set(x, 0, this.duo ? z : 0);
        c.h.rotation.y = this.duo ? r : 0;
        c.side = x < 0 ? 1 : -1;
    } this.half = this.duo ? d + .50 : 0; }
    get P() { const L = Object.values(this.a).filter(c => c.h.visible).map(c => c.av.P); if (L.length < 2)
        return this.av.P; const f = (k, g) => ({ y: g(...L.map(p => p[k].y)) }); return { headTop: f('headTop', max), neck: f('neck', min), chin: f('chin', min), hip: f('hip', max), ankleL: f('ankleL', min) }; }
    look(cam) { cam.updateMatrixWorld(); for (const k in this.a) {
        const c = this.a[k];
        if (c.h.visible)
            c.av.look?.(cam);
    } }
    update(dt) { this.av.update(dt); const o = this.other; if (o) {
        this.listen(o, dt);
        o.av.update(dt);
    } }
    listen(o, dt) {
        const s = o.av.state, t = o.t += dt, m = this.av.state.mouth || 0;
        o.loud += (min(1, m * 2.2) - o.loud) * (1 - exp(-dt * (m > .1 ? 9 : 2.6)));
        o.wait -= dt;
        if (o.loud > .5)
            o.on += dt;
        if (o.nod > 2 && o.wait < 0 && (o.on > .5 && o.loud < .28 || o.on > 3.2 || o.wait < -6)) {
            o.nod = 0;
            o.big = .75 + random() * .5;
            o.two = random() < .72;
            o.on = 0;
            o.wait = 1.1 + random() * 1.6;
        }
        o.nod += dt;
        const q = o.nod / .46, p = q < 1 ? sin(PI * q) ** 2 : o.two && q < 2 ? .72 * sin(PI * (q - 1)) ** 2 : 0, w = sin(t * .37) * .5 + sin(t * .23 + 1) * .5;
        const fc = cos(s.turn || 0) < 0 ? -1 : 1;
        s.yaw = fc * o.side * (.40 + .07 * w);
        s.pitch = .02 + .26 * (o.big || 1) * p + .02 * sin(t * .7);
        s.roll = -fc * o.side * (.05 + .07 * sm(.2, .9, sin(t * .31)));
        s.bodyYaw = fc * o.side * .10;
        s.lean = 0;
        s.bend = .03 + .05 * p;
        s.sway = .10 * sin(t * .8);
        s.dip = .03 * p;
        s.step = 0;
        s.hop = 0;
        s.base = null;
        s.legs = {};
        s.arms = {};
        s.hands = {};
        s.handMem = null;
        s.gx = s.gy = s.mouth = s.brow = s.frown = s.pucker = 0;
        s.wide = 0;
        s.smile = .35 + .55 * sm(.0, .4, p) + .2 * o.loud;
        s.smirk = 0;
        o.bl -= dt;
        if (o.bl < -.13)
            o.bl = 1.6 + random() * 3;
        s.blinkL = s.blinkR = o.bl < 0 ? 1 : p > .55 && o.two ? .6 : 0;
    }
}
