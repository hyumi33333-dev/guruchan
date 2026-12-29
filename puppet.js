import * as THREE from './vendor/three/three.module.js';
import { loadImage } from './avatar.js';
const { sin, cos, abs, min, max, PI, hypot, atan2, exp } = Math, clamp = (x, a, b) => min(b, max(a, x)), sm = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); }, V3 = THREE.Vector3;
const INK = '#8c3008';
class Spring {
    constructor(k, c) { this.k = k; this.c = c; this.x = 0; this.v = 0; }
    to(t, dt) { for (let i = 0; i < 4; i++) {
        this.v += ((t - this.x) * this.k - this.v * this.c) * dt / 4;
        this.x += this.v * dt / 4;
    } return this.x; }
}
export async function loadPuppet(rig) { const n = ['hairback', 'ahoge', 'head', 'body', 'armR', 'armL', 'eyeR', 'eyeL', 'mouth', 'sideR', 'back', 'sideL'], im = await Promise.all(n.map(k => loadImage(k + '.png'))); return new Puppet(Object.fromEntries(n.map((k, i) => [k, im[i]])), rig); }
export class Puppet {
    constructor(I, rig) {
        this.I = I;
        this.rig = rig;
        [this.W, this.H] = rig.size.front;
        this.group = new THREE.Group();
        this.t = 0;
        const u = this.u = 2 / this.H;
        this.wx = x => (x - this.W / 2) * u;
        this.wy = y => (this.H / 2 - y) * u;
        const p = (x, y) => new V3(this.wx(x), this.wy(y), 0);
        this.P = { headTop: p(171, 14), chin: p(171, 248), neck: p(178, 262), hip: p(172, 500), ankleL: p(230, 834) };
        this.front = new THREE.Group();
        this.group.add(this.front);
        this.face = document.createElement('canvas');
        this.face.width = I.head.width;
        this.face.height = Math.round(I.head.height * .34);
        this.fg = this.face.getContext('2d');
        this.L = { hairback: this.layer(I.hairback, 0, 0, this.W, this.H * .34, 6, 0, .34), body: this.layer(I.body, 0, 0, this.W, this.H, 9, 1), armR: this.layer(I.armR, 0, 0, ...rig.size.armR, 7, 2), armL: this.layer(I.armL, 0, 0, ...rig.size.armL, 7, 2), ahoge: this.layer(I.ahoge, 0, 0, this.W, 96, 5, 3, 96 / this.H), head: this.layer(this.face, 0, 0, this.W, this.H * .34, 6, 4) };
        this.view = {};
        for (const [k, a] of [['sideR', PI / 2], ['back', PI], ['sideL', -PI / 2]]) {
            const [w, h] = rig.size[k], g = new THREE.Group(), m = this.layer(I[k], 0, 0, w, h, 14, 1, 1, g);
            m.off = [this.W / 2 - w / 2, this.H - h];
            g.visible = false;
            this.group.add(g);
            this.view[k] = { g, m, a };
        }
        this.state = { yaw: 0, pitch: 0, roll: 0, bodyYaw: 0, lean: 0, blinkR: 0, blinkL: 0, mouth: 0, smile: 0, turn: 0, arms: {} };
        this.cur = structuredClone(this.state);
        this.cur.a = { armR: null, armL: null };
        this.aho = new Spring(150, 7);
        this.hair = new Spring(220, 13);
        this.hem = new Spring(120, 9);
        this.bob = new Spring(160, 12);
        this.drawFace();
    }
    layer(img, x0, y0, w, h, step, order, vfrac = 1, parent = this.front) {
        const nx = Math.ceil(w / step), ny = Math.ceil(h / step), src = [], uv = [], ix = [];
        for (let j = 0; j <= ny; j++)
            for (let i = 0; i <= nx; i++) {
                src.push(x0 + w * i / nx, y0 + h * j / ny);
                uv.push(i / nx, 1 - vfrac * j / ny);
            }
        for (let j = 0; j < ny; j++)
            for (let i = 0; i < nx; i++) {
                const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1;
                ix.push(a, c, b, b, c, c + 1);
            }
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(src.length / 2 * 3), 3));
        g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
        g.setIndex(ix);
        const t = img instanceof HTMLCanvasElement ? new THREE.CanvasTexture(img) : new THREE.Texture(img);
        t.colorSpace = THREE.SRGBColorSpace;
        t.anisotropy = 4;
        t.needsUpdate = true;
        const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: t, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide }));
        m.renderOrder = order;
        m.frustumCulled = false;
        parent.add(m);
        return { m, src, pos: g.attributes.position, t };
    }
    put(L, f) { const p = L.pos.array, o = [0, 0]; for (let i = 0, n = L.src.length / 2; i < n; i++) {
        f(L.src[i * 2], L.src[i * 2 + 1], o);
        p[i * 3] = this.wx(o[0]);
        p[i * 3 + 1] = this.wy(o[1]);
    } L.pos.needsUpdate = true; }
    drawFace() {
        const g = this.fg, s = this.cur, K = this.face.width / this.W, F = this.rig.face;
        g.setTransform(1, 0, 0, 1, 0, 0);
        g.clearRect(0, 0, this.face.width, this.face.height);
        g.drawImage(this.I.head, 0, 0);
        g.setTransform(K, 0, 0, K, 0, 0);
        const dx = clamp(s.yaw * 9, -6, 6), dy = clamp(s.pitch * 9, -4, 5);
        g.lineCap = g.lineJoin = 'round';
        g.strokeStyle = g.fillStyle = INK;
        for (const [n, b, d] of [['eyeR', s.blinkR, -1], ['eyeL', s.blinkL, 1]]) {
            const f = F[n], x = f.x + dx, y = f.y + dy, cx = x + (d < 0 ? 20.5 : 10.5), cy = y + 21, joy = s.smile > .75 && s.mouth > .25 ? 1 : 0, B = max(b, joy);
            if (B < .55) {
                const k = 1 - B * 1.15;
                g.save();
                g.translate(0, cy + 6);
                g.scale(1, k);
                g.translate(0, -cy - 6);
                g.drawImage(this.I[n], x, y, f.w, f.h);
                g.restore();
            }
            else {
                g.lineWidth = 3.6;
                g.beginPath();
                const up = joy && b < .55 ? 1 : (s.smile > .45 ? 1 : -.55);
                g.moveTo(cx - 10, cy + 3 * up + 1);
                g.quadraticCurveTo(cx, cy - 7 * up + 1, cx + 10, cy + 3 * up + 1);
                g.stroke();
                g.lineWidth = 2;
                const ex = cx + 9.5 * d, ey = cy + 2.4 * up;
                g.beginPath();
                g.moveTo(ex, ey);
                g.lineTo(ex + 6 * d, ey - 4.5 * up);
                g.moveTo(ex - 2.5 * d, ey - 1.6 * up);
                g.lineTo(ex + 2 * d, ey - 7 * up);
                g.stroke();
            }
        }
        const f = F.mouth, mx = f.x + f.w / 2 + dx * 1.1, my = f.y + 8 + dy * 1.1, o = s.mouth;
        if (o < .08)
            g.drawImage(this.I.mouth, f.x + dx * 1.1, f.y + dy * 1.1, f.w, f.h);
        else {
            const w = 8 + 4.5 * s.smile + 2 * o, h = 4 + 17 * o, r = 1 + 1.6 * s.smile, L = new Path2D();
            L.moveTo(mx - w, my - r);
            L.quadraticCurveTo(mx, my + r * .9, mx + w, my - r);
            L.bezierCurveTo(mx + w * 1.02, my + h * 1.18, mx - w * 1.02, my + h * 1.18, mx - w, my - r);
            g.fillStyle = '#c9584c';
            g.fill(L);
            g.save();
            g.clip(L);
            g.fillStyle = '#f7a79b';
            g.beginPath();
            g.ellipse(mx, my + h * .98, w * .85, h * .5, 0, 0, 7);
            g.fill();
            g.restore();
            g.lineWidth = 3;
            g.strokeStyle = INK;
            g.stroke(L);
        }
        if (this.L)
            this.L.head.t.needsUpdate = true;
    }
    update(dt) {
        this.t += dt;
        const s = this.state, c = this.cur, t = this.t, k = 1 - exp(-dt * 13), kf = 1 - exp(-dt * 30);
        for (const n of ['yaw', 'pitch', 'roll', 'bodyYaw', 'lean'])
            c[n] += (s[n] - c[n]) * k;
        c.turn += (s.turn - c.turn) * (1 - exp(-dt * 9));
        for (const n of ['blinkR', 'blinkL', 'mouth', 'smile'])
            c[n] += (s[n] - c[n]) * kf;
        const br = sin(t * 2.1), by = clamp(c.bodyYaw, -.7, .7), lean = clamp(c.lean, -.4, .4) + sin(t * 1.05) * .012, H = this.H, cx = this.W / 2;
        const yaw = clamp(c.yaw * .85, -.62, .62), pitch = clamp(c.pitch, -.42, .42), roll = clamp(c.roll, -.45, .45);
        const hem = this.hem.to(lean * 60 + by * 26, dt) - (lean * 60 + by * 26);
        const bodyAt = (x, y, o) => { const q = clamp((620 - y) / 360, 0, 1.2), rx = clamp((x - cx) / 105, -1, 1), dome = 34 * (1 - rx * rx) * q; let X = cx + (x - cx) * (1 - .22 * abs(sin(by)) * q) + dome * sin(by), Y = y - br * 1.6 * q; X += lean * 150 * q * q; Y += abs(lean) * 10 * q; if (y > 420 && y < 640)
            X += -hem * .35 * sm(430, 600, y) * (1 - sm(600, 640, y)); o[0] = X; o[1] = Y; };
        this.put(this.L.body, bodyAt);
        const nk = [0, 0];
        bodyAt(178, 262, nk);
        const R = clamp(-roll - lean * .3, -.5, .5), cr = cos(R), sr = sin(R), vx = nk[0] + R * -90 + yaw * 40, hs = clamp(this.hair.to(vx, dt) - vx, -34, 34), as = clamp(this.aho.to(vx * 1.25, dt) - vx * 1.25, -60, 60), vb = this.bob.to(pitch * 60, dt) - pitch * 60;
        const px = 178, py = 256, HX = 172, HY = 158, headAt = (x, y, o, sway = 1) => {
            const a = clamp((x - HX) / 165, -1, 1), b = clamp((y - HY) / 135, -1, 1), z = 88 * (1 - a * a) * (1 - b * b * .75);
            let X = HX + (x - HX) * cos(yaw) + z * sin(yaw), Y = HY + (y - HY) * (1 - .12 * abs(pitch)) + z * sin(pitch) * .8;
            if (sway) {
                const w = sm(62, 165, abs(x - HX)) * sm(110, 260, y) + .35 * sm(215, 265, y) * sm(30, 80, abs(x - HX));
                X += hs * w;
                Y += -abs(hs) * .12 * w + vb * .25 * w + sin(t * 2.1 + x * .03) * .8 * w;
            }
            const dx = X - px, dy = Y - py;
            o[0] = nk[0] + dx * cr + dy * -sr;
            o[1] = nk[1] - 6 + dx * sr + dy * cr;
        };
        this.put(this.L.head, headAt);
        this.put(this.L.hairback, (x, y, o) => headAt(x, y, o, 0));
        const q = [0, 0];
        this.put(this.L.ahoge, (x, y, o) => { const d = hypot(x - 174, y - 50), w = sm(0, 130, d), an = (as * .012 + sin(t * 2.6) * .035) * w - vb * .012 * w, ca = cos(an), sa = sin(an), X = 174 + (x - 174) * ca - (y - 52) * sa, Y = 52 + (x - 174) * sa + (y - 52) * ca; headAt(174, 52, q, 0); headAt(X, Y, o, 0); const dx = X - 174, dy = Y - 52, m = sm(4, 40, d); const ex = q[0] + dx * cr * cos(yaw) - dy * sr, ey = q[1] + dx * sr + dy * cr; o[0] += (ex - o[0]) * m; o[1] += (ey - o[1]) * m; });
        for (const [n, f, sx, d, tx] of [['armR', 'foreR', 121, -1, 149], ['armL', 'foreL', 222, 1, 10]]) {
            const v = s.arms[n], w = s.arms[f] || v, rest = [d * .42, -1, 0], tg = [...(v || rest), ...(w || rest)], N = i => { const l = hypot(tg[i], tg[i + 1], tg[i + 2]) || 1; return [tg[i] / l, tg[i + 1] / l, tg[i + 2] / l]; }, goal = [...N(0), ...N(3)];
            const out = (i, m) => { if (goal[i + 1] > 0) {
                const q = m * sm(0, .5, goal[i + 1]);
                if (goal[i] * d < q) {
                    goal[i] = d * q;
                    const l = hypot(goal[i], goal[i + 1]);
                    goal[i] /= l;
                    goal[i + 1] /= l;
                }
            } };
            out(0, .95);
            if (goal[4] > 0 && goal[1] <= 0 && goal[0] * d > 0) {
                const e = .75 * sm(0, .5, goal[4]);
                if (goal[0] * d < e) {
                    goal[0] = d * e;
                    const l = hypot(goal[0], goal[1]);
                    goal[0] /= l;
                    goal[1] /= l;
                }
            }
            if (goal[0] * d > 0)
                out(3, .3);
            const a = c.a[n] || (c.a[n] = goal.slice());
            for (let i = 0; i < 6; i++)
                a[i] += (goal[i] - a[i]) * (v ? k : k * .45);
            const base = atan2(196, d * -8 + d * 86);
            let a1 = atan2(-a[1], a[0]), a2 = atan2(-a[4], a[3]);
            if (d < 0) {
                if (a1 < -PI / 2)
                    a1 += 2 * PI;
                if (a2 < -PI / 2)
                    a2 += 2 * PI;
            }
            a1 += -d * br * .012 + hem * .003;
            a2 += -d * br * .02 + hem * .006;
            let df = a2 - a1;
            df = atan2(sin(df), cos(df));
            df = clamp(df, -2.3, 2.3);
            const l1 = max(.6, hypot(a[0], a[1])), l2 = max(.62, hypot(a[3], a[4])), sh = [0, 0];
            bodyAt(sx, 277, sh);
            const ho = sm(-.85, 0, -sin(a1)), up = clamp(-sin(a1), 0, 1);
            sh[1] += ho * 4 + up * 24;
            sh[0] -= d * (ho * 17 + up * 4);
            const LEN = 214, NS = 44, spx = [0], spy = [0], sa = [];
            let X = 0, Y = 0;
            for (let i = 0; i < NS; i++) {
                const u = (i + .5) / NS, an = a1 + df * sm(.22, .62, u), l = LEN / NS * (u < .42 ? l1 : l2);
                sa.push(an);
                X += cos(an) * l;
                Y += sin(an) * l;
                spx.push(X);
                spy.push(Y);
            }
            sa.push(sa[NS - 1]);
            const ax = cos(base), ay = sin(base);
            this.put(this.L[n], (x, y, o) => { const rx = x - tx, ry = y - 8, al = (rx * ax + ry * ay) / LEN, pp = -rx * ay + ry * ax, i = clamp(al * NS, 0, NS - .001), j = i | 0, fr = i - j, an = sa[j] + (sa[min(NS, j + 1)] - sa[j]) * fr, ov = (al * NS - i) * LEN / NS; o[0] = sh[0] + spx[j] + (spx[j + 1] - spx[j]) * fr + cos(an) * ov - sin(an) * pp; o[1] = sh[1] + spy[j] + (spy[j + 1] - spy[j]) * fr + sin(an) * ov + cos(an) * pp; });
            this.L[n].m.renderOrder = sin(a2) < .1 ? 5 : 2;
        }
        let T = c.turn;
        T = atan2(sin(T), cos(T));
        const sq = d => .3 + .7 * cos(d) ** .7;
        let best = null, bd = abs(T);
        for (const v of Object.values(this.view)) {
            const d = abs(atan2(sin(T - v.a), cos(T - v.a)));
            if (d < bd) {
                bd = d;
                best = v;
            }
            v.g.visible = false;
        }
        this.front.visible = !best;
        this.group.scale.x = bd < .02 ? 1 : max(.35, cos(bd * 1.05));
        if (best) {
            best.g.visible = true;
            const [ox, oy] = best.m.off, w2 = this.W / 2;
            this.put(best.m, (x, y, o) => { const q2 = clamp((620 - y) / 360, 0, 1.4), h = sm(150, 250, y) * (1 - sm(255, 280, y)); o[0] = x + ox + lean * 150 * q2 * q2 + hs * h * .5 + (y < 60 ? as * .25 * sm(60, 0, y) : 0); o[1] = y + oy - br * 1.6 * q2; });
        }
        this.drawFace();
    }
}
