import * as THREE from './vendor/three/three.module.js';
import { gait, sole } from './gait.js';
import { Feet } from './feet.js';
import { Arm, Soft } from './arm.js';
const { sin, cos, abs, min, max, PI, hypot, exp, sqrt } = Math, clamp = (x, a, b) => min(b, max(a, x)), mix = (a, b, t) => a + (b - a) * t, sm = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion();
class Spring {
    constructor(k, c) { this.k = k; this.c = c; this.x = 0; this.v = 0; }
    to(t, dt) { for (let i = 0; i < 6; i++) {
        this.v += ((t - this.x) * this.k - this.v * this.c) * dt / 6;
        this.x += this.v * dt / 6;
    } return this.x; }
}
export const RIM = { value: 0 }, PUFF = { value: 0 };
const TREE = { torso: 'root', nk: 'torso', head: 'nk', tR: 'root', sR: 'tR', oR: 'sR', tL: 'root', sL: 'tL', oL: 'sL', pR: 'oR', pL: 'oL', a1: 'head', a2: 'a1', kR: 'head', kL: 'head', kB: 'head', dF: 'torso', dB: 'torso', dR: 'torso', dL: 'torso' };
const load = u => new Promise((ok, ng) => new THREE.TextureLoader().load(u, t => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; ok(t); }, undefined, ng)), img = u => new Promise((ok, ng) => { const i = new Image(); i.onload = () => ok(i); i.onerror = ng; i.src = u; });
function paper(im, w, h) { const k = document.createElement('canvas'); k.width = w; k.height = h; im && k.getContext('2d').drawImage(im, 0, 0); const T = new THREE.CanvasTexture(k); T.colorSpace = THREE.SRGBColorSpace; T.anisotropy = 8; return T; }
export async function loadGuru(dir = './guru/', files) { const at = n => files?.[n] || dir + n, [J, bin, front, back, skin, muu, muu0, hairT, clothT, niya] = await Promise.all([fetch(at('guru.json')).then(r => r.json()), fetch(at('guru.bin')).then(r => r.arrayBuffer()), load(at('front.jpg')), load(at('back.jpg')), img(at('skin.webp')), img(at('muu.webp')), img(at('muu0.webp')), load(at('hair.webp')), load(at('cloth.webp')), img(at('niya.webp'))]); HAIR = hairT; CLOTH = clothT; naru = await img(J.naruto.img); const f = J.views.f; FACE = { ...f, src: skin, muu, muu0, niya, T: paper(skin, f.w, f.h), B: paper(null, f.w, f.h), eyes: await img(f.img) }; FACE.x = FACE.T.image.getContext('2d'); FACE.y = FACE.B.image.getContext('2d'); return new Guru(J, bin, front, back); }
function browPart(g) { const b = new THREE.BufferGeometry(), P = g.attributes.position, I = g.index.array, L = []; for (const n in g.attributes)
    b.setAttribute(n, g.attributes[n]); for (let i = 0; i < I.length; i += 3) {
    const v = I[i];
    if (P.getZ(v) > .05 && Math.abs(P.getX(v)) < .24)
        L.push(I[i], I[i + 1], I[i + 2]);
} b.setIndex(L); return b; }
export const drawSoft = (R, av, draw) => draw();
let naru, FACE, HAIR;
const lash = (x, p, q, r, H, n = 24) => { const L = [], R = []; for (let k = 0; k <= n; k++) {
    const t = k / n, a = 1 - t, X = a * a * p[0] + 2 * a * t * q[0] + t * t * r[0], Y = a * a * p[1] + 2 * a * t * q[1] + t * t * r[1], dx = 2 * a * (q[0] - p[0]) + 2 * t * (r[0] - q[0]), dy = 2 * a * (q[1] - p[1]) + 2 * t * (r[1] - q[1]), l = Math.hypot(dx, dy) || 1, h = H * Math.pow(sin(PI * mix(.05, .93, t)), .6) / 2;
    L.push([X - dy / l * h, Y + dx / l * h]);
    R.unshift([X + dy / l * h, Y - dx / l * h]);
} x.beginPath(); for (const v of [...L, ...R])
    x.lineTo(...v); x.closePath(); x.fill(); };
export class Guru {
    constructor(J, bin, front, back) {
        this.group = new THREE.Group();
        this.t = 0;
        this.J = J;
        this.state = { yaw: 0, pitch: 0, roll: 0, bodyYaw: 0, lean: 0, bend: 0, blinkR: 0, blinkL: 0, mouth: 0, smile: 0, brow: 0, frown: 0, wide: 0, pucker: 0, smirk: 0, guru: 0, puku: 0, turn: 0, hop: 0, arms: {}, legs: {}, hands: {} };
        this.cur = { ...this.state, v: {} };
        const px = (x, y) => V((x - 512) / J.U, (1366 - y) / J.U - 1);
        this.P = { headTop: px(512, 164), chin: px(512, 492), neck: px(512, 505), hip: px(512, 930), ankleL: px(586, 1290) };
        const h = new THREE.HemisphereLight('#ffffff', '#ffffff', .01), d = new THREE.DirectionalLight('#ffffff', PI);
        d.position.set(-1.3, 2.7, 3.4);
        d.castShadow = true;
        Object.assign(d.shadow.camera, { left: -1.2, right: 1.2, top: 1.3, bottom: -1.3, near: .5, far: 8 });
        d.shadow.mapSize.set(2048, 2048);
        d.shadow.radius = 5;
        d.shadow.normalBias = .03;
        d.shadow.bias = -.001;
        this.group.add(h, d, d.target);
        this.root = new THREE.Group();
        this.group.add(this.root);
        const names = Object.keys(J.bones), B = this.B = {};
        this.at = {};
        for (const n of names) {
            B[n] = new THREE.Bone();
            B[n].rotation.order = 'YXZ';
            this.at[n] = V(...J.bones[n]);
        }
        for (const n of names) {
            const p = TREE[n] || 'torso';
            (B[p] || this.root).add(B[n]);
            B[n].position.copy(this.at[n]);
            if (B[p])
                B[n].position.sub(this.at[p]);
        }
        this.root.updateMatrixWorld(true);
        const sk = new THREE.Skeleton(names.map(n => B[n]));
        this.feet = new Feet(this.group, [B.oR, B.oL], { w: .24, d: .30, z: .045, body: [.95, .62, .34], color: '#2a0a26' });
        this.gd = this.feet.gd;
        this.home = Object.fromEntries(names.map(n => [n, B[n].position.clone()]));
        this.dir = {};
        for (const s of 'RL') {
            const a = this.at;
            this.dir['t' + s] = a['s' + s].clone().sub(a['t' + s]);
            this.dir['s' + s] = a['o' + s].clone().sub(a['s' + s]);
        }
        this.arm = { R: new Arm('R', this.at, J.tips), L: new Arm('L', this.at, J.tips) };
        this.N = Object.fromEntries(['yaw', 'pitch', 'roll'].map(k => [k, new Soft(15, .92)]));
        this.len = {};
        for (const k in this.dir) {
            this.len[k] = this.dir[k].length();
            this.dir[k].normalize();
        }
        const arr = (T, [o, n]) => new T(bin, o, n);
        for (const p of J.parts) {
            const g = new THREE.BufferGeometry(), q = arr(Int16Array, p.pos), f = new Float32Array(q.length);
            for (let i = 0; i < q.length; i++)
                f[i] = q[i] / 32767 * J.S;
            g.setAttribute('position', new THREE.BufferAttribute(f, 3));
            g.setAttribute('normal', new THREE.BufferAttribute(arr(Int8Array, p.nor), 3, true));
            g.setAttribute('fill', new THREE.BufferAttribute(arr(Uint8Array, p.col), 3, true));
            g.setAttribute('art', new THREE.BufferAttribute(arr(Uint8Array, p.art), 4, true));
            g.setAttribute('skinIndex', new THREE.BufferAttribute(arr(Uint8Array, p.si), 4));
            g.setAttribute('skinWeight', new THREE.BufferAttribute(arr(Uint8Array, p.sw), 4, true));
            g.setIndex(new THREE.BufferAttribute(arr(Uint32Array, p.ix), 1));
            if (p.mo) {
                const mk = (d, key) => { const o = arr(Int16Array, key); const r = new Float32Array(o.length); for (let i = 0; i < o.length; i += 3)
                    if (f[i] * d > 0)
                        for (let k = 0; k < 3; k++)
                            r[i + k] = o[i + k] / 32767 * .25; return new THREE.BufferAttribute(r, 3); };
                g.morphAttributes.position = [mk(-1, p.mo), mk(1, p.mo), ...(p.mu ? [mk(-1, p.mu), mk(1, p.mu)] : [])];
                g.morphTargetsRelative = true;
            }
            const m = new THREE.SkinnedMesh(g, paint(front, back, J));
            m.castShadow = m.receiveShadow = true;
            m.frustumCulled = false;
            this.root.add(m);
            m.bind(sk, new THREE.Matrix4());
            const l = new THREE.SkinnedMesh(g, ink(.0034, J.U));
            l.frustumCulled = false;
            this.root.add(l);
            l.bind(sk, new THREE.Matrix4());
            if (p.mo)
                this.mo = [m.morphTargetInfluences, l.morphTargetInfluences];
        }
        for (const p of J.head3) {
            const g = new THREE.BufferGeometry(), q = arr(Int16Array, p.pos), f = new Float32Array(q.length);
            for (let i = 0; i < q.length; i++)
                f[i] = q[i] / 32767 * J.S;
            const set = (n, a, w, z) => g.setAttribute(n, new THREE.BufferAttribute(a, w, z));
            set('position', f, 3);
            if (p.rt) {
                set('rt', arr(Float32Array, p.rt), 3);
                set('gd', arr(Float32Array, p.gd), 3);
            }
            set('normal', arr(Int8Array, p.nor), 3, true);
            set('fill', arr(Uint8Array, p.col), 3, true);
            set('ex', arr(Float32Array, p.a), 4);
            set('skinIndex', arr(Uint8Array, p.si), 4);
            set('skinWeight', arr(Uint8Array, p.sw), 4, true);
            g.setIndex(new THREE.BufferAttribute(arr(Uint32Array, p.ix), 1));
            for (const kind of p.name === 'skin' ? ['skin', 'ink', 'brow'] : [p.name, 'ink']) {
                const m = new THREE.SkinnedMesh(kind === 'brow' ? browPart(g) : g, toon(kind, p.name, J.U, p.name === 'hair' ? HAIR : { skin: FACE.T, brow: FACE.B }[kind]));
                m.frustumCulled = false;
                m.castShadow = kind === 'skin';
                if (kind === 'brow')
                    m.renderOrder = 2;
                if (p.name === 'hair')
                    m.renderOrder = kind === 'ink' ? 1 : 1.5;
                this.root.add(m);
                m.bind(sk, new THREE.Matrix4());
            }
        }
        if (J.naruto) {
            const N = J.naruto, g = this.nr = new THREE.Group(), sh = k => new THREE.Shape(N.pts.map(([x, y]) => new THREE.Vector2(x, y)).map((p, i, a) => { const u = a[(i + 3) % a.length], v = a[(i - 3 + a.length) % a.length], d = new THREE.Vector2(u.y - v.y, v.x - u.x).normalize(); return new THREE.Vector2(p.x + d.x * k, p.y + d.y * k); })), sg = THREE.ShapeUtils.area(N.pts.map(([x, y]) => ({ x, y }))) > 0 ? 1 : -1, G = new THREE.ExtrudeGeometry(sh(0), { depth: .022, bevelEnabled: false }), O = new THREE.ExtrudeGeometry(sh(.0032 * sg), { depth: .0275, bevelEnabled: false }), P = G.attributes.position, uv = G.attributes.uv;
            for (let i = 0; i < P.count; i++)
                uv.setXY(i, (P.getX(i) - N.o[0]) / N.w + .5, (P.getY(i) - N.o[1]) / N.w + .5);
            const T = new THREE.CanvasTexture(naru);
            T.colorSpace = THREE.SRGBColorSpace;
            T.anisotropy = 8;
            const a = new THREE.Mesh(G, [new THREE.MeshBasicMaterial({ map: T }), new THREE.MeshBasicMaterial({ color: '#d9c9dc' })]), b = new THREE.Mesh(O, new THREE.MeshBasicMaterial({ color: '#7c3a42', side: THREE.BackSide }));
            a.castShadow = true;
            b.position.z = -.0028;
            g.add(a, b);
            g.scale.setScalar(N.k);
            B.head.add(g);
            g.position.set(...N.fix[0]).sub(this.at.head);
            g.quaternion.setFromUnitVectors(V(0, 0, 1), V(...N.fix[1]).normalize());
            g.scale.set(N.k, N.k, N.k * .5);
            g.translateZ(-.008);
        }
        {
            const Y = [.04, .07, .10, .18, .22, .26, .30, .34, .39, .455], XW = [.150, .172, .176, .162, .153, .140, .124, .113, .104, .090], ZB = [-.095, -.105, -.108, -.104, -.101, -.098, -.094, -.090, -.084, -.070], ZF = [.130, .150, .150, .132, .122, .112, .102, .094, .080, .058], n = 48, P = [], C = [], I = [], hi = new THREE.Color('#ad2437'), lo = new THREE.Color('#a02236'), q = new THREE.Color();
            Y.forEach((y, j) => { for (let i = 0; i <= n; i++) {
                const a = i / n * 2 * PI, u = sin(a), v = cos(a), e = .78, x = Math.sign(u) * Math.pow(Math.abs(u), e) * XW[j], zc = (ZF[j] + ZB[j]) / 2, zh = (ZF[j] - ZB[j]) / 2;
                P.push(x, y, zc + Math.sign(v) * Math.pow(Math.abs(v), e) * zh);
                q.copy(hi).lerp(lo, sm(.12, .36, y));
                C.push(q.r, q.g, q.b);
                if (i < n && j < Y.length - 1) {
                    const k = j * (n + 1) + i;
                    I.push(k, k + 1, k + n + 1, k + 1, k + n + 2, k + n + 1);
                }
            } });
            const g = new THREE.BufferGeometry();
            g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
            g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
            g.setIndex(I);
            const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }));
            m.position.sub(this.at.torso);
            m.frustumCulled = false;
            B.torso.add(m);
        }
        {
            const c = document.createElement('canvas');
            c.width = 1024;
            c.height = 256;
            const x = c.getContext('2d');
            let sd = 5;
            const rn = () => (sd = sd * 16807 % 2147483647) / 2147483647, col = ['#cf5a68', '#d8636f', '#c85262'];
            for (let r = 0; r < 2; r++)
                for (let i = -1; i < 13; i++) {
                    const X = i * 84 + r * 40 + rn() * 22, w = 104 + rn() * 34, b = 214 + r * 8 + rn() * 32, t = X + w * (.35 + rn() * .3);
                    x.fillStyle = col[(i + 1 + r) % 3];
                    x.strokeStyle = 'rgba(140,40,58,.55)';
                    x.lineWidth = 2.5;
                    x.beginPath();
                    x.moveTo(X, -4);
                    x.lineTo(X + w, -4);
                    x.bezierCurveTo(X + w + 6, b * .5, X + w * .92, b * .8, t, b);
                    x.bezierCurveTo(X + w * .1, b * .82, X - 6, b * .5, X, -4);
                    x.fill();
                    x.stroke();
                }
            {
                x.globalCompositeOperation = 'source-atop';
                const g = x.createLinearGradient(0, 0, 0, 200);
                g.addColorStop(0, 'rgba(120,28,48,.75)');
                g.addColorStop(1, 'rgba(120,28,48,0)');
                x.fillStyle = g;
                x.fillRect(0, 0, 1024, 256);
            }
            const T = new THREE.CanvasTexture(c);
            T.colorSpace = THREE.SRGBColorSpace;
            T.anisotropy = 8;
            for (const [rx, rz, a0, y0, y1, z0] of [[.098, .100, 78, .690, .492, -.012], [.150, .160, 84, .690, .487, -.020], [.200, .205, 90, .690, .492, -.020]]) {
                const P = [], UV = [], I = [], n = 40, k = 6;
                for (let j = 0; j <= k; j++)
                    for (let i = 0; i <= n; i++) {
                        const a = (a0 + (360 - 2 * a0) * i / n) * PI / 180, v = j / k;
                        P.push(sin(a) * rx * (1 + .10 * v), mix(y0, y1, v), z0 + cos(a) * rz * (1 + .10 * v));
                        UV.push(i / n, 1 - v);
                        if (i < n && j < k) {
                            const q = j * (n + 1) + i;
                            I.push(q, q + n + 1, q + 1, q + 1, q + n + 1, q + n + 2);
                        }
                    }
                const g = new THREE.BufferGeometry();
                g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
                g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2));
                g.setIndex(I);
                const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: T, alphaTest: .5, side: THREE.DoubleSide }));
                m.position.sub(this.at.head);
                B.head.add(m);
            }
        }
        {
            const c = document.createElement('canvas');
            c.width = c.height = 64;
            const x = c.getContext('2d');
            x.beginPath();
            for (let i = 0; i < 10; i++) {
                const q = -PI / 2 + i * PI / 5, r = i % 2 ? 13 : 25;
                x.lineTo(32 + r * cos(q), 33 + r * sin(q));
            }
            x.closePath();
            x.lineJoin = 'round';
            x.lineWidth = 9;
            x.strokeStyle = '#8a4a3a';
            x.stroke();
            x.lineWidth = 3;
            x.strokeStyle = x.fillStyle = '#ffd766';
            x.stroke();
            x.fill();
            const T = new THREE.CanvasTexture(c);
            T.colorSpace = THREE.SRGBColorSpace;
            const y = px(512, 206).y - this.at.head.y;
            this.st = [0, 1, 2, 3, 4].map(i => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: T, transparent: true, depthWrite: false })); s.y0 = y; B.head.add(s); return s; });
        }
        {
            const c = document.createElement('canvas');
            c.width = c.height = 128;
            const x = c.getContext('2d');
            x.translate(64, 64);
            x.rotate(.2);
            x.lineCap = x.lineJoin = 'round';
            for (const [w, l] of [['#ffffff', 21], ['#e2473f', 11]]) {
                x.strokeStyle = w;
                x.lineWidth = l;
                for (let i = 0; i < 4; i++) {
                    x.rotate(PI / 2);
                    x.beginPath();
                    x.moveTo(12, 46);
                    x.quadraticCurveTo(13, 13, 46, 12);
                    x.stroke();
                }
            }
            const T = new THREE.CanvasTexture(c);
            T.colorSpace = THREE.SRGBColorSpace;
            const p = px(410, 268);
            this.ik = new THREE.Sprite(new THREE.SpriteMaterial({ map: T, transparent: true, depthWrite: false }));
            this.ik.position.set(p.x - this.at.head.x, p.y - this.at.head.y, .24);
            this.ik.y0 = this.ik.position.y - .012;
            this.ik.visible = false;
            B.head.add(this.ik);
        }
        this.S = { hy0: 0 };
        for (const [n, k, z] of [['ahx', 130, 6], ['ahz', 130, 6], ['hx', 170, 10], ['hz', 170, 10], ['hy', 130, 9], ['sx', 110, 8], ['sz', 110, 8], ['sy', 110, 8]])
            this.S[n] = new Spring(k, z);
        this.update(1 / 30);
    }
    dizzy(g, X, Y, rx, ry, s, a) {
        const nar = this.state.guruKind === 'naruto', b = this.state.eyeKind === 'b' && !nar, u = ry / 33;
        if (nar) {
            rx *= 1.25;
            ry *= 1.12;
        }
        if (b) {
            rx *= 1.15;
            ry *= 1.0;
        }
        g.save();
        g.globalAlpha = min(1, a * 2);
        g.lineCap = g.lineJoin = 'round';
        const sp = (n, R, w, col) => { g.save(); g.translate(X, Y); g.scale(s * rx / ry, 1); g.rotate(this.gp * (nar ? 7 : 5)); g.beginPath(); for (let i = 0; i <= 80; i++) {
            const r = 1 + i / 80 * R, q = i / 80 * n * 2 * PI;
            g.lineTo(r * cos(q), r * sin(q));
        } g.lineWidth = w; g.strokeStyle = col; g.stroke(); g.restore(); };
        if (b)
            sp(2.1, ry, 6 * u, '#5a2417');
        else {
            g.beginPath();
            g.ellipse(X, Y, rx, ry, 0, 0, 7);
            const f = g.createLinearGradient(0, Y - ry, 0, Y + ry);
            f.addColorStop(0, nar ? '#fffaf4' : '#a8371c');
            f.addColorStop(1, nar ? '#fffaf4' : '#e87a35');
            g.fillStyle = f;
            g.fill();
            g.lineWidth = 5 * u;
            g.strokeStyle = nar ? '#5b2430' : '#3a140f';
            g.stroke();
            g.save();
            g.clip();
            nar ? sp(2.6, ry - 4 * u, 6.4 * u, '#f4527c') : sp(1.6, ry - 5 * u, 5 * u, '#ffe9c4');
            g.restore();
            if (!nar) {
                g.beginPath();
                g.ellipse(X - rx * .3, Y - ry * .54, rx * .2, ry * .2, 0, 0, 7);
                g.fillStyle = '#fff';
                g.fill();
            }
        }
        g.restore();
    }
    mSlide() { const a = -(this.cur.turn + this.S.hy0), s = Math.sin(a); return Math.sign(s) * 54 * sm(.72, .99, Math.abs(s)) * sm(-.35, .05, Math.cos(a)); }
    drawFace() {
        const c = this.cur, m = clamp(c.mouth, 0, 1), sl = clamp(c.smile, 0, 1), pu = clamp(c.puku, 0, 1), gz = c.guru > .02 ? sm(0, 1, c.guru) : 0, dz = gz && this.state.guruKind !== 'naruto', wo = dz ? gz : 0, key = [c.blinkR, c.blinkL, m, sl, c.brow, c.frown, c.wide, c.pucker, c.smirk || 0, c.guru, pu, gz ? this.gp : 0, this.mSlide() * .5].map(v => v.toFixed(2)).join();
        const ni = clamp(c.smirk || 0, 0, 1) * (1 - gz) * (1 - pu), NI = ni > .5;
        {
            const D = FACE, k = 'f';
            if (D.key === key)
                return;
            D.key = key;
            const x = D.x, bx = D.y, F = D.w / 1272;
            x.drawImage(D.src, 0, 0);
            const mu = sm(.25, .75, pu), MU = c.blinkR < .5 && c.blinkL < .5 && gz < .5 && m < .10 ? D.muu : D.muu0;
            bx.clearRect(0, 0, D.w, D.h);
            if (mu > 0 && MU === D.muu0) {
                x.globalAlpha = mu;
                x.drawImage(D.muu0, 0, 0);
                x.globalAlpha = 1;
            }
            bx.globalAlpha = 1 - mu;
            x.lineCap = x.lineJoin = 'round';
            const put = (n, cx, cy, kx = 1, ky = 1) => { const [X, Y, w, h, dx, dy] = D.at[n]; x.drawImage(D.eyes, X, Y, w, h, cx + (dx - cx) * kx, cy + (dy - cy) * ky, w * kx, h * ky); };
            for (const s in D.eye) {
                const { i: [X, Y, rx, ry], a, b } = D.eye[s], o = Math.sign(b[0] - a[0]), bl = clamp(c['blink' + s], 0, 1), joy = sm(.72, .95, sl) * sm(.12, .4, m) > .5, W = abs(b[0] - a[0]), wk = min(1, W / (120 * F)), at = (u, v) => [a[0] + o * W * u, Y + v * F];
                x.fillStyle = '#33130f';
                if (gz > .5) {
                    this.dizzy(x, X, Y, rx * .92, ry * .98, o, gz);
                    if (dz && this.state.eyeKind !== 'b')
                        put('lash' + s, X, Y);
                }
                else if (joy) {
                    lash(x, at(.02, 14), at(.42, -34), at(.90, 10), 11 * F);
                    lash(x, at(.84, 4), at(.96, 3), at(1.03, -3), 6 * F, 8);
                }
                else if (bl > .72) {
                    lash(x, at(.0, 6), at(.42, 34), at(.94, 2), 10.5 * F);
                    lash(x, at(.74, 13), at(.88, 18), at(.96, 25), 5.5 * F, 8);
                    lash(x, at(.87, 5), at(.99, 6), at(1.07, 11), 5.5 * F, 8);
                }
                else if (NI) {
                    const w = D.w / 2, h = Y + ry;
                    x.save();
                    x.beginPath();
                    x.rect(s === 'R' ? 0 : w + 24 * F, 0, w - 24 * F, D.h * .66);
                    x.clip();
                    x.translate(0, h);
                    x.scale(1, 1 - bl * .7);
                    x.drawImage(D.niya, 0, -h);
                    x.restore();
                }
                else
                    put('open' + s, X, Y + ry * .55 + 3 * pu, 1 + .03 * c.wide, (1 - (bl < .06 ? 0 : bl) * .8) * (1 + .10 * c.wide) * (1 - .7 * ni));
                const up = clamp(c.brow + .35 * sm(.5, .95, sl) + .22 * m, 0, 1.2), fr = clamp(c.frown + 1.6 * pu, 0, 1.6), [A, K, E] = D.brow[s].map((p, i) => [p[0] + (i ? 0 : -o * 3 * fr * F * wk), p[1] + (-8 * up + 3 * bl + [7, 1, -4][i] * fr + [-9, 0, 6][i] * wo) * F]);
                const L = [], R_ = [];
                for (let j = 0; j <= 14; j++) {
                    const t = j / 14, q = 1 - t, C = [2 * K[0] - (A[0] + E[0]) / 2, 2 * K[1] - (A[1] + E[1]) / 2], px = q * q * A[0] + 2 * q * t * C[0] + t * t * E[0], py = q * q * A[1] + 2 * q * t * C[1] + t * t * E[1], h = (3.4 + 1.2 * fr) * F * Math.pow(sin(PI * mix(.10, .97, t)), .7);
                    L.push([px, py - h]);
                    R_.unshift([px, py + h]);
                }
                bx.beginPath();
                for (const v of [...L, ...R_])
                    bx.lineTo(...v);
                bx.closePath();
                bx.fillStyle = '#b9474f';
                if (!NI)
                    bx.fill();
                {
                    const P = (s === 'R' ? [[556, 571], [508, 561], [444, 594]] : [[738, 569], [792, 555], [854, 583]]).map((p, i) => [p[0] - (i ? 0 : o * 10 * pu), p[1] - 16 * up + [7, 1, -4][i] * fr + [-9, 0, 6][i] * wo]).map((p, i) => { const q = (s === 'R' ? [[583, 654], [516, 655], [450, 627]] : [[741, 647], [800, 610], [886, 625]])[i]; return [mix(p[0], q[0], ni), mix(p[1], q[1] - 6 * up, ni)]; }), C = [2 * P[1][0] - (P[0][0] + P[2][0]) / 2, 2 * P[1][1] - (P[0][1] + P[2][1]) / 2];
                    const H = (5.8 + 1.6 * fr) * F, N = 22, sh = (w, col) => { const U = [], V = []; for (let j = 0; j <= N; j++) {
                        const t = j / N, q = 1 - t, X_ = q * q * P[0][0] + 2 * q * t * C[0] + t * t * P[2][0], Y_ = q * q * P[0][1] + 2 * q * t * C[1] + t * t * P[2][1], dx = 2 * q * (C[0] - P[0][0]) + 2 * t * (P[2][0] - C[0]), dy = 2 * q * (C[1] - P[0][1]) + 2 * t * (P[2][1] - C[1]), l = Math.hypot(dx, dy) + 1e-6, h = max(0, H * Math.sqrt(min(1, .10 + t / .20)) * Math.pow(1 - t, .85) - w);
                        U.push([X_ * F - dy / l * h, Y_ * F + dx / l * h]);
                        V.unshift([X_ * F + dy / l * h, Y_ * F - dx / l * h]);
                    } bx.beginPath(); for (const v of [...U, ...V])
                        bx.lineTo(...v); bx.closePath(); bx.fillStyle = col; bx.fill(); };
                    sh(0, '#7e2631');
                    sh(1.35 * F, '#dc6b72');
                }
            }
            if (mu > 0) {
                if (MU === D.muu) {
                    x.globalAlpha = mu;
                    x.drawImage(D.muu, 0, 0);
                    x.globalAlpha = 1;
                }
            }
            if (NI && m < .10) {
                x.save();
                x.beginPath();
                x.rect(0, D.h * .66, D.w, D.h * .34);
                x.clip();
                {
                    const t = sm(.5, 1, ni), X = D.mouth[0], Y = D.mouth[1];
                    x.translate(X + this.mSlide() * F, Y);
                    x.scale(mix(.74, 1, t), mix(.40, 1, t));
                    x.translate(-X, -Y);
                }
                x.drawImage(D.niya, 0, 0);
                x.restore();
            }
            else if (!(mu > .5 && MU === D.muu)) {
                const t = m < .10 ? sm(0, .5, ni) : 0, X = D.mouth[0] + this.mSlide() * F, Y = D.mouth[1];
                x.save();
                if (t > 0) {
                    x.translate(X, Y);
                    x.scale(1 - .22 * t, 1 - .55 * t);
                    x.translate(-X, -Y);
                }
                this.drawMouth(x, D, k, F, c, m, sl, pu * 0, dz);
                x.restore();
            }
            D.T.needsUpdate = D.B.needsUpdate = true;
        }
    }
    drawMouth(x, D, k, F, c, m, sl, pu, dz) {
        const X = D.mouth[0] + this.mSlide() * F, Y = D.mouth[1], wS = 1 + Math.abs(this.mSlide()) / 54 * 1.1, sx = D.msx * wS, pk = 1 - .42 * clamp(c.pucker, 0, 1) * (1 - sl), side = k === 's', at = (u, v) => [X + u * sx * F, Y + v * F], ink = '#33130f';
        if (dz && m < .10) {
            x.beginPath();
            for (let i = 0; i <= 24; i++)
                x.lineTo(...at(side ? i * 1.6 : -30 + i * 2.5, 2 + 5 * sin(i / 24 * 4 * PI + this.gp * 6)));
            x.lineWidth = 5 * F;
            x.strokeStyle = ink;
            x.stroke();
            return;
        }
        if (pu > .4 && m < .3) {
            x.beginPath();
            x.moveTo(...at(-16, 8));
            x.quadraticCurveTo(...at(0, -14), ...at(16, 8));
            x.lineWidth = 5.5 * F;
            x.strokeStyle = ink;
            x.stroke();
            return;
        }
        if (m < .10 && pk > .8) {
            const [a, b, w, h, dx, dy] = D.at.line, q = (1 + .18 * sl) * wS, x0 = side ? dx : X + (dx - X) * q;
            x.drawImage(D.eyes, a, b, w, h, x0, dy, w * q, h);
            return;
        }
        const o = sm(.05, .85, m), H = mix(12, 52, o), W = mix(30, 42, m) * pk + 6 * sl, P = new Path2D(), Q = new Path2D(), up = p => { if (side) {
            p.moveTo(...at(-60, -4));
            p.lineTo(...at(4, -4));
            p.quadraticCurveTo(...at(W * .45, 5), ...at(W * 1.05, -9));
        }
        else {
            p.moveTo(...at(-W, -8));
            p.quadraticCurveTo(...at(-W * .5, 10), ...at(0, -2));
            p.quadraticCurveTo(...at(W * .5, 10), ...at(W, -8));
        } }, dn = p => { if (side) {
            p.bezierCurveTo(...at(W * 1.05, H * .55), ...at(W * .5, H), ...at(-6, H * .92));
            p.lineTo(...at(-60, H * .92));
        }
        else {
            p.bezierCurveTo(...at(W * .98, H * .72), ...at(W * .52, H), ...at(0, H));
            p.bezierCurveTo(...at(-W * .52, H), ...at(-W * .98, H * .72), ...at(-W, -8));
        } };
        up(P);
        dn(P);
        P.closePath();
        up(Q);
        dn(Q);
        x.fillStyle = '#9c2f35';
        x.fill(P);
        x.save();
        x.clip(P);
        x.fillStyle = '#ee8a86';
        x.beginPath();
        x.ellipse(...at(side ? -2 : 0, H * 1.02), W * .74 * sx * F, H * .46 * F, 0, 0, 7);
        x.fill();
        if (H > 24) {
            x.fillStyle = '#fff6ee';
            x.beginPath();
            x.ellipse(...at(side ? 6 : 0, -3), W * .62 * sx * F, 10 * F, 0, 0, 7);
            x.fill();
        }
        x.restore();
        x.lineWidth = 5 * F;
        x.strokeStyle = ink;
        x.stroke(Q);
    }
    update(dt) {
        this.t += dt;
        const s = this.state, c = this.cur, t = this.t, B = this.B, k = 1 - exp(-dt * 13), kf = 1 - exp(-dt * 30), br = sin(t * 2.1);
        for (const n of ['yaw', 'pitch', 'roll', 'bodyYaw', 'lean', 'bend', 'hop'])
            c[n] += ((s[n] || 0) - c[n]) * k;
        c.turn += (s.turn - c.turn) * (1 - exp(-dt * 14));
        for (const n of ['blinkR', 'blinkL', 'mouth', 'smile'])
            c[n] += (s[n] - c[n]) * kf;
        for (const n of ['brow', 'frown', 'wide', 'pucker', 'guru', 'smirk'])
            c[n] += ((s[n] || 0) - c[n]) * k;
        {
            const q = this.pk = clamp((this.pk || 0) + (s.puku > (this.pk || 0) ? dt / 1.1 : -dt / .55), 0, Math.max(s.puku || 0, (this.pk || 0) - dt / .55));
            c.puku = q * q * (3 - 2 * q);
        }
        PUFF.value = c.puku * (1 + .035 * sin(t * 3.2));
        if (c.puku > .02)
            c.pitch += c.puku * .05 * k;
        if (c.guru > .02) {
            this.gp = (this.gp || 0) + dt;
            c.roll += c.guru * .11 * sin(this.gp * 5) * k;
            c.pitch += c.guru * .08 * cos(this.gp * 5) * k;
        }
        const dir = (n, v, rest) => { const g = v ? V(...v).normalize() : V(...rest).normalize(), a = c.v[n] || (c.v[n] = g.clone()); a.lerp(g, v ? k : k * .5); return a.clone().normalize(); };
        {
            const z = this.state.guruKind === 'naruto' ? 0 : sm(.2, 1, c.guru);
            this.st.forEach((o, i) => { const q = (this.gp || 0) * 3.4 + i / 5 * 2 * PI; o.visible = z > .01; o.scale.setScalar(.075 * z + 1e-4); o.position.set(.33 * cos(q), o.y0 + .02 * sin(q * 2), .33 * sin(q) + .02); });
        }
        if (this.ik) {
            const z = sm(.3, 1, c.puku) * (1 + .08 * sin(t * 9));
            {
                let g = -(this.cur.turn + this.S.hy0) * 57.3;
                g -= 360 * Math.round(g / 360);
                const a = clamp(-34 + g, -72, 2) / 57.3, r = 400 * PK / this.J.U;
                this.ik.position.set(sin(a) * r, this.ik.y0, cos(a) * r);
                this.ik.position.y += .035 * sm(45, 85, g);
            }
            this.ik.visible = z > .01;
            this.ik.scale.setScalar(.125 * z + 1e-4);
        }
        this.root.rotation.y = c.turn;
        const T = B.torso;
        T.rotation.set(clamp(c.bend, -.3, .8), clamp(c.bodyYaw, -.9, .9), -clamp(c.lean, -.5, .5) + sin(t * 1.05) * .008);
        c.sway = (c.sway || 0) + ((s.sway || 0) - (c.sway || 0)) * (1 - exp(-dt * 7));
        c.dip = (c.dip || 0) + ((s.dip || 0) - (c.dip || 0)) * (1 - exp(-dt * 9));
        c.step = (c.step || 0) + ((s.step || 0) - (c.step || 0)) * (1 - exp(-dt * 12));
        this.sp = c.step > .01 ? (this.sp || 0) + dt * 14.8 : 0;
        let low = 9, mx = 0, oz = 0;
        const L = {}, w = c.walk = (c.walk || 0) + ((s.walk || 0) - (c.walk || 0)) * (1 - exp(-dt * 6)), gt = w > .01 ? gait(this.wp = ((this.wp || 0) + dt * (s.cadence || .95)) % 1, w) : (this.cz = null);
        for (const n of 'RL') {
            const r = this.dir, a = dir('t' + n, s.legs?.['thigh' + n], r['t' + n].toArray()), b = dir('s' + n, s.legs?.['shin' + n], r['s' + n].toArray()), G = gt && gt[n];
            if (G) {
                const sx = gt.sway / (this.len['t' + n] + this.len['s' + n]);
                a.set(r['t' + n].x * .6 - sx, -cos(G.hip), sin(G.hip)).normalize();
                b.set(r['s' + n].x - sx, -cos(G.hip - G.knee), sin(G.hip - G.knee)).normalize();
            }
            else if (c.step > .02 || !s.legs?.['thigh' + n] && abs(c.sway) + c.dip > .002) {
                const lt = this.len['t' + n], ls = this.len['s' + n], up = c.step * max(0, sin(this.sp + (n === 'R' ? 0 : PI))), sx = c.sway * .085 / (lt + ls), h = c.dip * .44 + max(0, c.sway * (n === 'R' ? 1 : -1)) * .20 + up * .42, g = Math.asin(Math.min(.95, sin(h) * lt / ls)) + up * .30;
                a.set(r['t' + n].x - sx, r['t' + n].y * cos(h), sin(h)).normalize();
                b.set(r['s' + n].x - sx, r['s' + n].y * cos(g), -sin(g)).normalize();
            }
            const an = this.at['t' + n].clone().addScaledVector(a, this.len['t' + n]).addScaledVector(b, this.len['s' + n]);
            L[n] = { a, b, an, G };
            low = min(low, an.y);
            mx += an.x / 2;
        }
        let oy = this.at.oR.y - low + max(0, c.hop), ox = -mx;
        if (gt) {
            const pts = [];
            for (const n of 'RL') {
                const { an, G } = L[n];
                for (const q of sole(an.y, an.z + G.pelvis, G.foot, G.toe))
                    pts.push([...q, mix(1, G.on, w)]);
            }
            const lo = min(...pts.map(p => p[2] > .5 ? p[0] : 9));
            let ws = 1e-6, v = 0, y = 0;
            pts.forEach((p, i) => { const k = p[2] * exp(-max(0, p[0] - lo) / .004); ws += k; y += p[0] * k; if (this.cz)
                v += (this.cz[i] - p[1]) * k; });
            this.cz = pts.map(p => p[1]);
            const go = v / ws;
            this.group.position.x += sin(c.turn) * go;
            this.group.position.z += cos(c.turn) * go;
            oy = this.at.oR.y - .133 - y / ws + max(0, c.hop);
            ox = gt.sway;
            T.rotation.y += gt.yaw;
            T.rotation.z += gt.roll;
            T.rotation.x += .035 * w;
        }
        for (const n of 'RL') {
            const { a, b, G } = L[n], q1 = Q().setFromUnitVectors(this.dir['t' + n], a), q2 = Q().setFromUnitVectors(this.dir['s' + n], b);
            B['t' + n].position.copy(this.home['t' + n]).add(V(ox, oy, G ? G.pelvis : 0));
            B['t' + n].quaternion.copy(q1);
            B['s' + n].quaternion.copy(q1).invert().multiply(q2);
            B['o' + n].quaternion.copy(q2).invert();
            if (G) {
                B['o' + n].quaternion.multiply(Q().setFromAxisAngle(V(1, 0, 0), -G.foot));
                B['p' + n].rotation.x = -G.toe;
            }
            else {
                B['p' + n].rotation.x = 0;
                if (b.y > -.8)
                    B['o' + n].quaternion.multiply(Q().setFromAxisAngle(V(1, 0, 0), sm(-.8, -.1, b.y) * .7));
            }
        }
        T.position.copy(this.home.torso).add(V(ox, oy + br * .0015));
        const NK = this.N, yw = NK.yaw.to(clamp(s.yaw, -1.05, 1.05), dt), pt = NK.pitch.to(clamp(s.pitch, -.62, .62), dt), rl = NK.roll.to(clamp(s.roll, -.6, .6), dt), far = v => Math.sign(v) * max(0, abs(v) - .5) * .35;
        T.rotation.y += far(yw);
        const y1 = yw - T.rotation.y * .8, lowP = Math.sign(pt) * max(0, abs(pt) - .16) * .62, H = B.head, K = B.nk;
        K.rotation.set(lowP - c.bend * .2, y1 * .40, rl * .45 + c.lean * .3 - y1 * .10);
        H.rotation.set(pt - lowP - c.bend * .3, y1 * .60, rl * .55 + c.lean * .25 + y1 * .10);
        this.S.hy0 = T.rotation.y + K.rotation.y + H.rotation.y;
        T.updateMatrix();
        K.updateMatrix();
        H.updateMatrix();
        const qi = T.quaternion.clone().invert(), hm = K.matrix.clone().multiply(H.matrix), qhd = K.quaternion.clone().multiply(H.quaternion), hp = v => V(...v).sub(this.at.head).applyMatrix4(hm).add(this.at.torso), HC = V(0, .765, -.02), HR = V(.40, .36, .36), hd = s.hands || {};
        for (const n of 'RL') {
            const d = n === 'R' ? -1 : 1, A = this.arm[n], h = hd[n] || {}, on = s.arms['arm' + n] || gt && gt[n].arm, a = (on ? V(...on).normalize().applyQuaternion(qi) : V(d * .52, -1, .02)).normalize(), b = (s.arms['fore' + n] || on ? V(...(s.arms['fore' + n] || !s.arms['arm' + n] && gt && gt[n].fore || on)).normalize().applyQuaternion(qi) : V(d * .49, -1, .10)).normalize(), g = { a, b, curl: h.curl || (gt && !s.arms['arm' + n] ? [.28, .34, .40, .46, .50] : b.y > -.2 ? [.10, .05, .07, .10, .14] : [.16, .12, .16, .20, .25]), spread: h.spread || 0, quick: h.quick, shrug: (h.shrug || 0) + br * .05, point: h.point, finger: h.finger };
            if (a.y < .1) {
                const m = mix(.50, .44, sm(.1, -.9, a.y));
                if (a.x * d < m && a.z < .55 && !h.at) {
                    a.x = d * m;
                    a.normalize();
                }
            }
            else if (!h.at) {
                const m = mix(.5, .74, sm(.1, .5, a.y));
                if (a.x * d < m) {
                    const k = sqrt((1 - m * m) / max(1e-6, a.y * a.y + a.z * a.z));
                    a.set(d * m, a.y * k, a.z * k);
                }
            }
            if (!h.at) {
                const tk = sm(.35, .75, b.y) * sm(-.05, -.35, a.y);
                if (tk) {
                    const o = clamp(b.x * d, -.25, .85);
                    a.normalize().lerp(V(d * (.26 + .22 * max(0, o)), -.36, .87).normalize(), tk).normalize();
                    b.normalize().lerp(V(d * (.04 + .46 * o), 1, .06).normalize(), tk).normalize();
                    if (tk > .5)
                        g.quick = true;
                }
            }
            if (h.at) {
                const wave = h.point === 'palm' && h.world && h.dir[1] > .5 && h.palm[2] > .25;
                g.at = h.space === 'body' ? V(...h.at) : hp(h.at);
                if (wave)
                    g.a = V(d * .27, -.6, .7).normalize();
                else if (!on)
                    g.a = V(d * 1.05, -.8, -.10).normalize();
            }
            else {
                const l1 = A.l1, l2 = A.l2, E = A.S.clone().addScaledVector(a, l1);
                for (let i = 0; i < 4; i++) {
                    const p = E.clone().addScaledVector(b, l2 + .09), q = p.clone().sub(HC).divide(HR), l = q.length();
                    if (l < 1) {
                        q.multiplyScalar(1 / max(.05, l));
                        if (q.z > -.2)
                            q.z += .15;
                        b.copy(q.multiply(HR).add(HC).sub(E)).normalize();
                    }
                    const y = p.y, wd = y < .42 && y > -.5 ? mix(.17, .28, sm(.36, -.3, y)) + .07 : 0;
                    if (wd && hypot(p.x, p.z * 1.2) < wd && p.z > -.1) {
                        const r = wd / max(.03, hypot(p.x, p.z * 1.2));
                        b.copy(V(p.x * r, p.y, max(p.z * r, .02)).sub(E)).normalize();
                    }
                }
            }
            if (h.dir && (on || h.at || !h.world)) {
                const q = h.world ? qi : h.space === 'body' || !h.at ? (h.space === 'body' ? Q() : qi) : qhd;
                g.q = A.handQuat(V(...h.dir).applyQuaternion(q).toArray(), V(...(h.palm || [0, 0, 1])).applyQuaternion(q).toArray());
            }
            else {
                const up = sm(-.45, .55, b.y);
                g.pro = d * mix(.12, .75, up) * sm(-.4, .3, b.z + .3);
                g.flex = mix(.10, -.10, up);
                g.dev = 0;
                if (h.pro !== undefined)
                    g.pro = d * h.pro;
                if (h.flex !== undefined)
                    g.flex = h.flex;
                if (h.dev !== undefined)
                    g.dev = h.dev;
            }
            {
                A.L1 ??= A.l1;
                A.L2 ??= A.l2;
                const z = 1 - .15 * min(1, A.puff || 0);
                A.l1 = A.L1 * z;
                A.l2 = A.L2 * z;
            }
            A.step(g, dt);
            A.write(B, this.at.torso);
            {
                const pf = A.puff = sm(.62, 1.05, A.last.th);
                if (this.mo)
                    for (const m of this.mo) {
                        m[n === 'R' ? 0 : 1] = pf;
                        if (m.length > 2)
                            m[n === 'R' ? 2 : 3] = pf * sm(1.35, 2.2, A.last.th) * (1 - .8 * sm(.9, 1.9, A.last.fl));
                    }
                WK.value[n === 'R' ? 'x' : 'y'] = 1 - sm(.51, .72, A.last.th);
                SAG.value[n === 'R' ? 'x' : 'y'] = pf * mix(.45, 1, max(sm(.3, 1, A.last.fl), sm(1.6, 2.2, A.last.th) * .1));
            }
            ;
        }
        const S = this.S, hy = c.turn + T.rotation.y + K.rotation.y + H.rotation.y, hx = K.rotation.x + H.rotation.x, hz = K.rotation.z + H.rotation.z + T.rotation.z, lag = (n, v, m = .6) => clamp(S[n].to(v, dt) - v, -m, m), ly = lag('hy', hy), lx = lag('hx', hx + oy * 2.2), lz = lag('hz', hz + ox * 1.6);
        B.kR.rotation.set(-hx * .25 + lx * .35, ly * .32, clamp(-hz * .30 + lz * .45 - abs(ly) * .25, -.3, .3) + sin(t * 2.0) * .008);
        B.kL.rotation.set(-hx * .25 + lx * .35, ly * .32, clamp(-hz * .30 + lz * .45 + abs(ly) * .25, -.3, .3) + sin(t * 2.0 + .7) * .008);
        B.kB.rotation.set(clamp(-hx * .25 + lx * .45, -.3, .3) + abs(ly) * .12, ly * .35, clamp(-hz * .25 + lz * .4, -.25, .25));
        const ax = lag('ahx', hx + oy * 3 + br * .02, .8), az = lag('ahz', hz + ox * 2 - hy * .6, .8);
        B.a1.rotation.set(ax * .45, ly * .25, az * .40 + sin(t * 2.6) * .025);
        B.a2.rotation.set(ax * .5, 0, az * .5 + sin(t * 2.6 - .8) * .05);
        const sx = lag('sx', T.rotation.z + ox * 3, .35), sz = lag('sz', T.rotation.x, .3), sy = lag('sy', c.turn + T.rotation.y, .6), op = min(.16, abs(S.sy.v) * .02), kn = n => max(0, L[n].a.z) * .75, out = n => max(0, L[n].a.x * (n === 'R' ? -1 : 1) - .05) * .6;
        B.dF.rotation.set(-max(kn('R'), kn('L')) - op + sz * .6 - T.rotation.x * .6, sy * .25, sx * .5);
        B.dB.rotation.set(max(0, -min(L.R.a.z, L.L.a.z)) * .6 + op + sz * .6 - T.rotation.x * .6, sy * .25, sx * .5);
        B.dR.rotation.set(sz * .5, sy * .25, -out('R') - op + sx * .6);
        B.dL.rotation.set(sz * .5, sy * .25, out('L') + op + sx * .6);
        this.drawFace();
        this.feet.update();
    }
}
const REGION = `
float ln(float d, float w) { return 1. - smoothstep(w - .5, w + .5, abs(d)); }
vec3 gBase = vec3(.831, .224, .290);
float slit(vec3 p) { float a = atan(p.x - 512., p.z) + mix(.76, .815, clamp((p.y - 695.) / 35., 0., 1.)); return a * length(vec2(p.x - 512., p.z)); } // 横のあきのふちからの長さ（ふちは、体の前から46度の所）
vec3 region(vec3 p, vec3 f, vec2 k, float nz) { if (k.x < .6) return f; float d = abs(p.x - 512.); const vec3 red = vec3(.831, .224, .290), dark = vec3(.40, .06, .14), skin = vec3(1., .875, .784), cream = vec3(.992, .914, .843), sock = vec3(.992, .957, .945), shoe = vec3(.980, .525, .627);
  float dp = (k.y * 255. - 46.) / 3.6; if (d > 190.) { float s = (268. - d) * -.555 + (p.y - 820.) * .832 - 38. /* 萌え袖で伸ばした長さ（hand.py の CUFF） */, t = ((268. - d) * .832 + (p.y - 820.) * .555 - 37.) / .83, a = atan(p.z, t) * 3.2; // そで口：絞りの線と、たてのリブ
    float gi = a * .36 + .3, gr = abs(fract(gi) - .5), gl = 17. + 9. * sin(floor(gi) * 7.3); vec3 c = mix(gBase, red * vec3(.76, .62, .72), s < 0. ? smoothstep(.02, -.02, gr - .20 * (1. + s / gl)) : 0.); { float pm = smoothstep(.975, .99, k.x) * smoothstep(34., 62., length(vec2(d - 122., p.y - 668.))); c = mix(c, dark, ln(dp, 3.9 * pm) * .8 * smoothstep(0., .3, pm)); c = mix(c, cream, ln(dp, 3.0 * pm) * smoothstep(0., .3, pm)); } c = mix(c, dark, ln(s, 1.1) * .9); float in1 = smoothstep(0., 1., s) * (1. - smoothstep(33., 34., s)), r = abs(fract(a) - .5); c = mix(c, red * .80, in1 * .55); c = mix(c, dark, in1 * (1. - smoothstep(.03, .07, r)) * .75 * smoothstep(1., 5., s)); c = mix(c, skin * mix(.80, 1., smoothstep(34., 44., s)), smoothstep(33.4, 34.6, s)); return f * mix(c, dark, ln(s - 34., .9)); }
  if (k.y < .5 && k.x < .9) return f * red; // そでの内側
  if (k.y < .5) { float y = p.y, a = atan(p.x - 512., p.z) * 57.3 / 8.5, r = abs(fract(a) - .5), yr = 967. + 1.2 * sin(a * 2.1); // 服：すその絞りの線・リブ・クリーム色のふち
    vec3 c = gBase; float in1 = smoothstep(yr, yr + 1., y); c = mix(c, red * .84, in1 * .5); c = mix(c, dark, in1 * (1. - smoothstep(.02, .055, r)) * .7); c = mix(c, dark, ln(y - yr, 1.) * .9); 
    if (p.z > -20. && y > 697.) { float e = slit(p), g = e + max(0., y - 925.) * .34; if (y > 925. && e < 0. && g > 0.) c = dark; if (y > 925.) { c = mix(c, dark, ln(g + 3.5, 4.6) * .8); c = mix(c, cream, ln(g + 3.5, 3.5)); } c = mix(c, dark, ln(e, 4.7) * .8); c = mix(c, cream, ln(e, 3.6)); }
    if (y > 684.) { float a2 = (atan(512. - p.x, p.z) + 1.10) * length(vec2(p.x - 512., p.z)); if (p.x > 540.) { float tp = smoothstep(715., 765., y), ts = smoothstep(0., .3, tp); c = mix(c, dark, ln(a2, 4.7 * tp) * .8 * ts); c = mix(c, cream, ln(a2, 3.6 * tp) * ts); } } { float pm = smoothstep(.975, .99, k.x) * smoothstep(34., 62., length(vec2(d - 122., p.y - 668.))); c = mix(c, dark, ln(dp, 3.9 * pm) * .8 * smoothstep(0., .3, pm)); c = mix(c, cream, ln(dp, 3.0 * pm) * smoothstep(0., .3, pm)); } c = mix(c, dark, ln(y - 987.5, 1.)); return f * mix(c, cream, smoothstep(987.8, 988.8, y)); }
  vec3 c = mix(skin, sock, smoothstep(1142., 1143.4, p.y)); c = mix(c, shoe, smoothstep(1271., 1272.6, p.y)); return f * mix(c, cream, smoothstep(1337., 1338.6, p.y)); }`;
let GRAD, CLOTH;
const SAG = { value: new THREE.Vector2() };
const WK = { value: new THREE.Vector2(1, 1) }, wakiV = U => `{ float wx = abs(position.x) * ${U}, wy = 1366. - (position.y + 1.) * ${U}, wh = (wx - 268.) * .555 + (wy - 820.) * .832, wn = -sign(position.x) * normal.x * .832 - normal.y * .555, wg = exp(-pow((wh + 185.) / 55., 2.)) * 32. - exp(-pow((wh + 62.) / 34., 2.)) * 7.; float wk = smoothstep(.05, .75, wn) * step(95., wx) * step(640., wy) * wg * (position.x < 0. ? uWk.x : uWk.y) / ${U}; transformed.x -= sign(position.x) * .832 * wk; transformed.y -= .555 * wk; }`;
const sagV = U => `#include <skinning_vertex>\n{ float ax = abs(position.x) * ${U}, h = (ax - 268.) * .555 + (1366. - (position.y + 1.) * ${U} - 820.) * .832, k = smoothstep(-255., -120., h) * (1. - smoothstep(-52., -4., h)) * step(100., ax); transformed.y -= (position.x < 0. ? uSag.x : uSag.y) * k * smoothstep(-.15, .9, -objectNormal.y) * .040; }`;
function paint(front, back, J) {
    if (!GRAD) {
        const d = new Uint8Array(256);
        for (let i = 0; i < 64; i++)
            d.fill(i / 63 * 255, i * 4, i * 4 + 4);
        GRAD = new THREE.DataTexture(d, 64, 1);
        GRAD.minFilter = GRAD.magFilter = THREE.LinearFilter;
        GRAD.needsUpdate = true;
    }
    const m = new THREE.MeshToonMaterial({ color: '#ffffff', gradientMap: GRAD, side: THREE.DoubleSide }), U = J.U.toFixed(6);
    m.onBeforeCompile = s => {
        Object.assign(s.uniforms, { tF: { value: front }, tB: { value: back }, tC: { value: CLOTH }, uSag: SAG, uWk: WK });
        s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute vec3 fill; attribute vec4 art; varying vec3 vFill; varying vec4 vArt; varying vec2 vPx; varying vec2 vZn; uniform vec2 uSag, uWk;`).replace('#include <skinning_vertex>', sagV(U)).replace('#include <begin_vertex>', `#include <begin_vertex>\n${wakiV(U)}\nvFill = fill; vArt = art; vZn = vec2(position.z * ${U}, normal.z); vPx = vec2(position.x * ${U} + 512., 1366. - (position.y + 1.) * ${U});`);
        s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform sampler2D tF, tB, tC; varying vec3 vFill; varying vec4 vArt; varying vec2 vPx; varying vec2 vZn; float artW;` + REGION)
            .replace('#include <map_fragment>', `vec2 pf = vPx / vec2(1024., 1536.), pb = vec2(1024. - vPx.x, vPx.y) / vec2(1024., 1536.); bool wear = vArt.z > .6 && vArt.w < .5; float wf = smoothstep(.05, .75, vArt.x), wb = smoothstep(.05, .75, vArt.y);
        if (wear) { float cu = clamp((vPx.x - 224.) / 576., .002, .998), cv = 1. - (vPx.y - 500.) / 500.; vec3 r0 = gBase, ca = pow(texture2D(tC, vec2(cu * .5, cv)).rgb, vec3(1. / 2.2)), cb = pow(texture2D(tC, vec2(.5 + cu * .5, cv)).rgb, vec3(1. / 2.2)); gBase = mix(mix(r0, ca, wf), cb, wb); }
        vec3 fr = region(vec3(vPx, vZn.x), vFill, vArt.zw, vZn.y), fl = pow(fr, vec3(2.2)); float cr = length(vec2(vPx.x - 512., vZn.x - 5.)) - 47.2, un = length(fwidth(vPx)) * .75; cr = cr / max(fwidth(cr), 1e-4) * un; if (wear && vPx.y < mix(543., 562., smoothstep(13., 26., abs(vPx.x - 512.))) && abs(vPx.x - 512.) < 52.) { fr = mix(fr, vec3(.36, .05, .11), 1. - smoothstep(1.2, 1.2 + un, cr)); fl = pow(fr, vec3(2.2)); } artW = max(wf, wb); vec3 col = fl; if (!wear) { col = mix(fl, texture2D(tF, vec2(pf.x, 1. - pf.y)).rgb, wf); col = mix(col, texture2D(tB, vec2(pb.x, 1. - pb.y)).rgb, wb); } diffuseColor.rgb = col;`)
            .replace('#include <opaque_fragment>', `float li = dot(reflectedLight.directDiffuse, vec3(1.)) / max(1e-4, dot(diffuseColor.rgb, vec3(1.))); float skin = smoothstep(.36, .5, fr.g * fr.g) * step(fr.b + .06, fr.r); vec3 sh = mix(vec3(.62, .40, .50), vec3(.86, .62, .56), skin); float lit = smoothstep(.40, .54, li); outgoingLight = diffuseColor.rgb * mix(mix(sh, vec3(1.), .55 * artW), vec3(1.), lit);\n#include <opaque_fragment>`);
    };
    m.customProgramCacheKey = () => 'gurubody';
    return m;
}
function ink(w, U) { const m = new THREE.MeshBasicMaterial({ color: '#ffffff', side: THREE.BackSide }); m.onBeforeCompile = s => { s.uniforms.uSag = SAG; s.uniforms.uWk = WK; s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute vec3 fill; attribute vec4 art; varying vec3 vInk; varying vec3 vK; varying vec2 vL; uniform vec2 uSag, uWk;`).replace('#include <skinning_vertex>', sagV(U.toFixed(2))).replace('#include <begin_vertex>', `vec3 transformed = position + normal * ${w.toFixed(5)}; ${wakiV(U.toFixed(2))} vInk = fill; vK = vec3(position.x * ${U.toFixed(2)} + 512., 1366. - (position.y + 1.) * ${U.toFixed(2)}, position.z * ${U.toFixed(2)}); vL = art.zw;`); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vInk; varying vec3 vK; varying vec2 vL;' + REGION).replace('#include <map_fragment>', 'diffuseColor.rgb = pow(region(vK, vInk, vL, 1.), vec3(2.2)) * mix(vec3(.30, .13, .16), vec3(1.), step(vL.x, .95) * smoothstep(.06, .24, vL.y));'); }; m.customProgramCacheKey = () => 'ginkbody'; return m; }
const PK = 89 / 255, PY = 416 - 750 * PK, HTEX = `vec3 ap = vec3(vR.x / ${PK.toFixed(6)} + 667., vR.y, (vR.z + 7.6) / ${PK.toFixed(6)}); vec2 hu = vec2(1. / 3816., -1. / 1236.), h0 = vec2(0., 1.); vec3 hk = vE.xyz / max(1e-3, vE.x + vE.y + vE.z); vec4 hc = texture2D(tM, h0 + ap.xy * hu) * hk.x + texture2D(tM, h0 + vec2(1906.2 - ap.z, ap.y) * hu) * hk.y + texture2D(tM, h0 + vec2(3864. - ap.x, ap.y) * hu) * hk.z, hf = texture2D(tM, vec2(vE.x, 1. - vE.y)); if (vE.w > 1.5) hc = hf; float ha = vE.w > .5 && vE.w < 1.5 ? 1. : clamp((hc.a - .5) / max(fwidth(hc.a), 1e-3) + .5, 0., 1.); if (ha < .02) discard; diffuseColor.a = ha;`;
function toon(kind, of, U, map) {
    const I = kind === 'ink', m = new THREE.MeshBasicMaterial({ color: '#ffffff', side: I ? THREE.BackSide : of === 'hair' ? THREE.DoubleSide : THREE.FrontSide, alphaToCoverage: of === 'hair', ...(of === 'hair' ? { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.ZeroFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor } : {}), transparent: kind === 'brow', depthWrite: kind !== 'brow' }), u = U.toFixed(4);
    m.onBeforeCompile = s => {
        Object.assign(s.uniforms, { uPuff: PUFF, uRim: RIM, tM: { value: map || null } });
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 fill; attribute vec4 ex; ' + (of === 'hair' ? 'attribute vec3 rt, gd;' : '') + ' uniform float uPuff; varying vec3 vF, vR, vN, vO; varying vec4 vE;').replace('#include <begin_vertex>', `#include <begin_vertex>\nvF = pow(fill, vec3(2.2)); vE = ex; vR = vec3(position.x * ${u}, (1366. - (position.y + 1.) * ${u} - ${PY.toFixed(4)}) / ${PK.toFixed(6)}, position.z * ${u}); vO = normal; ${of === 'hair' ? 'float L = 1.; if (dot(gd, gd) > .5) { L = smoothstep(.80, .97, length(normalize(normalMatrix * (skinMatrix * vec4(gd, 0.)).xyz).xy)); transformed = mix(rt, transformed, L); L = .02 + .98 * L; } if (ex.w > .1 && ex.w < .5) { float pk = uPuff * exp(-pow((vR.y - 858.) / 48., 2.)) * smoothstep(45., 75., abs(vR.x)) * KU; transformed.x += sign(position.x) * 15. * pk; transformed.z += 9. * pk; } if (ex.w > .1 && ex.w < .5 && vR.y > 850.) { float lz = normalize(normalMatrix * (skinMatrix * vec4(position.x > 0. ? .8 : -.8, 0., .6, 0.)).xyz).z; transformed.y += (vR.y - 850.) * .8 * (1. - smoothstep(.0, .35, lz)) * KU; }'.replaceAll('KU', (PK / u).toFixed(6)) : ''} ${of === 'skin' ? `transformed += ex.xyz * uPuff / ${u};` : ''} ${I ? `transformed += normal * ${of === 'hair' ? '.0026 * L' : of === 'skin' ? '.0014' : '.0024'};` : ''}`)
            .replace('#include <project_vertex>', '#include <project_vertex>\nvN = normalize(transformedNormal);' + (kind === 'brow' ? ' vec4 qz = projectionMatrix * (mvPosition + vec4(0., 0., .115, 0.)); gl_Position.z = qz.z / qz.w * gl_Position.w;' : kind === 'hair' ? ' if (dot(gd, gd) > .5) { vec4 qz = projectionMatrix * (mvPosition + vec4(0., 0., .045 * step(.5, L), 0.)); gl_Position.z = qz.z / qz.w * gl_Position.w; }' : ''));
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D tM; uniform float uRim; varying vec3 vF, vR, vN, vO; varying vec4 vE; float hs(float n) { return fract(sin(n * 91.7) * 437.5); }').replace('#include <map_fragment>', I ? ` ${of === 'skin' ? 'if (vE.w > 1.5) discard;' : ''} ${of === 'hair' ? 'if (vE.w > 1.5) discard;' + HTEX : ''} diffuseColor.rgb = ${of === 'skin' ? 'vec3(.60, .20, .15)' : of === 'hair' ? 'vec3(.15, .018, .032)' : 'vec3(.10, .015, .025)'};` : `vec3 N = normalize(vN), c = vF; float d = dot(N, normalize(vec3(-.36, .74, .57)));
      ` + { hair: `${HTEX} c = vE.w > .5 && vE.w < 1.5 ? c : gl_FrontFacing || vE.w > 1.5 ? hc.rgb : vec3(.60, .085, .125); c = max(c, vec3(.21, .030, .050));`,
            skin: `vec2 q = vec2((vR.x / ${PK.toFixed(6)} + 667.) / 1272., 1. - vR.y / 1236.); c = mix(c, texture2D(tM, q).rgb, step(mix(38., -5., smoothstep(700., 712., vR.y)), vR.z) * step(abs(vR.x), mix(84., 106., smoothstep(690., 712., vR.y))) * smoothstep(.0, .05, vO.z)); if (vR.y < 655. && (abs(vR.x) > 88. || vR.z < 38.)) c = vec3(.97, .30, .29); if (abs(vR.x) > 100.) c = max(c, vec3(.36, .095, .070)); { float ed = smoothstep(.62, .06, N.z), un = smoothstep(-.10, -.92, N.y); c *= mix(vec3(1.), vec3(.93, .66, .58), clamp(ed * .75 + un * .85, 0., 1.)); c *= mix(vec3(1.), vec3(.985, .90, .87), smoothstep(.55, -.35, d)); } c = mix(c, vec3(.90, .40, .31), smoothstep(-.10, -.22, vE.w) * smoothstep(20., 5., vR.z) * step(vE.w, 1.));`,
            cloth: `if (vE.z < 1.5) { vec2 k = vec2(abs(vE.x), vE.y); float u = k.x < 20. && k.y < 20. ? 20. - length(vec2(20.) - k) : min(k.x, k.y), aw = fwidth(u) + .001; c = mix(vF, vec3(.98, .81, .69), 1. - smoothstep(6.6 - aw, 6.6 + aw, u)); vec3 dk = vec3(.13, .01, .02); c = mix(c, dk, (1. - smoothstep(.0, aw + .2, abs(u - 6.9) - .35)) * .85); c = mix(c, dk, 1. - smoothstep(.0, aw, k.x - .75));  if (vE.z < .8) c = mix(vF * .55, vec3(.98, .81, .69) * .86, 1. - smoothstep(5., 6., k.y)); } vec3 S = vE.z > 1.5 ? vec3(.92, .52, .43) : vec3(.60, .42, .50); if (vE.z > 1.5) { float sd = max(smoothstep(1052., 978., vR.y), smoothstep(.75, .1, N.z) * .8); c *= mix(vec3(1.), vec3(.84, .42, .34), sd); } else { c *= mix(S, vec3(1.), smoothstep(.0, .06, d + .1)); c *= mix(vec3(.80, .62, .64), vec3(1.), smoothstep(985., 1035., vR.y) ); }`,
            brow: `vec4 t = texture2D(tM, vec2((vR.x / ${PK.toFixed(6)} + 667.) / 1272., 1. - vR.y / 1236.)); c = t.rgb; diffuseColor.a = t.a * step(20., vR.z) * step(abs(vR.x), 88.);` }[kind] + `
      diffuseColor.rgb = c;`);
    };
    m.customProgramCacheKey = () => 'head' + kind + of;
    return m;
}
