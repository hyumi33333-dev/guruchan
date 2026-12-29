import * as THREE from './vendor/three/three.module.js';
import { GLTFLoader } from './vendor/vrm/GLTFLoader.js';
import { VRMLoaderPlugin, VRMUtils } from './vendor/vrm/three-vrm.js';
import { Arm, Soft } from './arm.js';
import { gait } from './gait.js';
const { sin, cos, abs, min, max, PI, hypot, exp } = Math, clamp = (x, a, b) => min(b, max(a, x)), mix = (a, b, t) => a + (b - a) * t, sm = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), E = (x, y, z) => Q().setFromEuler(new THREE.Euler(x, y, z, 'YXZ')), half = (a, b, t = .5) => a.clone().slerp(b, t);
const G = { eye: .685, chin: .531, half: .150, z: .22 };
export async function loadVrm(src) {
    const L = new GLTFLoader();
    L.register(p => new VRMLoaderPlugin(p));
    let buf;
    const g = await (async () => { buf = src instanceof Blob ? await src.arrayBuffer() : await fetch(src).then(r => { if (!r.ok)
        throw Error('モデルが見つかりません'); return r.arrayBuffer(); }); if (new TextDecoder().decode(new Uint8Array(buf, 0, 4)) !== 'glTF')
        throw Error('VRM ではないファイルです'); return L.parseAsync(buf, ''); })(), v = g.userData.vrm;
    if (!v?.humanoid)
        throw Error('VRM ではないファイルです');
    VRMUtils.removeUnnecessaryVertices(g.scene);
    try {
        VRMUtils.combineSkeletons(g.scene);
    }
    catch (e) { }
    VRMUtils.rotateVRM0(v);
    return new Vrm(v);
}
export function terms(v) { const m = v.meta || {}, one = m.metaVersion === '1'; return { 名前: m.name || m.title, 作者: (m.authors || [m.author]).join('、'), 使える人: m.avatarPermission || m.allowedUserName, 商用: m.commercialUsage || m.commercialUssageName, 改変: one ? m.modification : m.licenseName, 再配布: one ? String(m.allowRedistribution) : m.licenseName, クレジット: m.creditNotation, 条件のURL: m.otherLicenseUrl || m.otherPermissionUrl || m.licenseUrl }; }
export class Vrm {
    constructor(vrm) {
        this.vrm = vrm;
        this.t = 0;
        this.v0 = vrm.meta?.metaVersion === '0';
        const H = vrm.humanoid, N = this.N = n => H.getNormalizedBoneNode(n), sc = vrm.scene;
        this.state = { yaw: 0, pitch: 0, roll: 0, bodyYaw: 0, lean: 0, bend: 0, blinkR: 0, blinkL: 0, mouth: 0, smile: 0, brow: 0, frown: 0, wide: 0, pucker: 0, guru: 0, puku: 0, turn: 0, hop: 0, gx: 0, gy: 0, arms: {}, legs: {}, hands: {} };
        this.cur = { ...this.state, v: {} };
        this.group = new THREE.Group();
        this.root = new THREE.Group();
        this.group.add(this.root);
        this.root.add(sc);
        sc.traverse(o => { o.frustumCulled = false; });
        vrm.update(0);
        this.group.updateMatrixWorld(true);
        const box = new THREE.Box3(), pts = [];
        sc.traverse(o => { if (!o.isMesh || !o.visible)
            return; const p = V(), n = o.geometry.attributes.position.count, st = max(1, Math.floor(n / 6000)), face = !!o.morphTargetInfluences?.length; for (let i = 0; i < n; i += st) {
            o.getVertexPosition(i, p);
            p.applyMatrix4(o.matrixWorld);
            box.expandByPoint(p);
            if (face)
                pts.push(p.clone());
        } });
        const k = this.k = 2 / (box.max.y - box.min.y), dy = -1 - box.min.y * k;
        sc.scale.setScalar(k);
        sc.position.y += dy;
        this.group.updateMatrixWorld(true);
        vrm.springBoneManager?.setInitState?.();
        vrm.springBoneManager?.reset();
        for (const p of pts)
            p.multiplyScalar(k).y += dy;
        const w = n => N(n)?.getWorldPosition(V()), S = this.at = {};
        for (const [a, b] of [['hips', 'hips'], ['spine', 'spine'], ['neck', 'neck'], ['head', 'head']])
            S[a] = w(b) || w('head');
        this.hips0 = N('hips').position.clone();
        this.top = ['upperChest', 'chest', 'spine'].find(n => N(n));
        this.sp = ['spine', 'chest', 'upperChest'].filter(n => N(n));
        const eye = w('leftEye')?.y ?? S.head.y + (1 - S.head.y) * .38, nr = pts.filter(p => p.y > S.head.y - .1 && p.y < eye + .15), ft = nr.length ? max(...nr.filter(p => abs(p.y - eye) < .06).map(p => p.z), S.head.z + .05) : S.head.z + .11, ch = nr.filter(p => abs(p.x) < .02 && p.z > mix(S.head.z, ft, .55)).map(p => p.y), chin = ch.length ? min(...ch) : S.head.y - .01, hw = max(.03, ...nr.filter(p => abs(p.y - mix(eye, chin, .3)) < .015 && p.z > mix(S.head.z, ft, .3)).map(p => abs(p.x)));
        this.F = { eye, chin, half: hw, z: ft };
        this.P = { headTop: V(0, box.max.y * k + dy, 0), chin: V(0, chin, 0), neck: S.neck.clone(), hip: V(0, mix(S.hips.y, S.neck.y, .12), 0), ankleL: V(S.hips.x, -.93, 0) };
        this.arm = {};
        const FN = ['Thumb', 'Index', 'Middle', 'Ring', 'Little'], seg = i => i ? ['Proximal', 'Intermediate', 'Distal'] : ['Metacarpal', 'Proximal', 'Distal'];
        this.fn = {};
        for (const [n, s] of [['R', 'right'], ['L', 'left']]) {
            const d = n === 'R' ? -1 : 1, at = { ['a' + n]: w(s + 'UpperArm'), ['f' + n]: w(s + 'LowerArm'), ['h' + n]: w(s + 'Hand') };
            at['c' + n] = w(s + 'Shoulder') || at['a' + n].clone();
            const hd = at['h' + n], tips = [];
            this.fn[n] = FN.map((f, i) => seg(i).map(q => s + f + q));
            this.fn[n].forEach((q, i) => { const o = V(d * .035, 0, i ? (2.5 - i) * .012 : .02), a = w(q[0]) || hd.clone().add(o), b = w(q[1]) || a.clone().add(V(d * .02, 0, 0)), t = w(q[2]) || b.clone().add(V(d * .015, 0, 0)), e = t.clone().sub(b); at[i + 'a' + n] = a; at[i + 'b' + n] = b; tips.push([(b.x + e.x * 1.9) * d, b.y + e.y * 1.9, b.z + e.z * 1.9]); });
            this.arm[n] = new Arm(n, at, tips);
        }
        this.leg = {};
        for (const [n, s] of [['R', 'right'], ['L', 'left']]) {
            const t = w(s + 'UpperLeg'), kn = w(s + 'LowerLeg'), f = w(s + 'Foot'), o = w(s + 'Toes') || f.clone().add(V(0, 0, .07));
            this.leg[n] = { s, t, k: kn, f, dt: kn.clone().sub(t).normalize(), ds: f.clone().sub(kn).normalize(), lt: t.distanceTo(kn), ls: kn.distanceTo(f), h: f.y + 1, ball: o.z - f.z };
        }
        this.sr = abs(this.arm.L.S.x);
        this.slim = clamp(this.sr * 4.6, .45, .8);
        const ns = () => new Soft(10);
        this.NK = { yaw: ns(), pitch: ns(), roll: ns() };
        const am = new THREE.AmbientLight('#ffffff', 1.1), dl = new THREE.DirectionalLight('#ffffff', 2.2);
        dl.position.set(-1, 1.6, 3);
        this.group.add(am, dl);
        const bc = document.createElement('canvas');
        bc.width = bc.height = 128;
        const x = bc.getContext('2d'), g = x.createRadialGradient(64, 64, 4, 64, 64, 64);
        g.addColorStop(0, 'rgba(40,20,50,.40)');
        g.addColorStop(1, 'rgba(40,20,50,0)');
        x.fillStyle = g;
        x.fillRect(0, 0, 128, 128);
        this.gd = new THREE.Mesh(new THREE.PlaneGeometry(.62, .46), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(bc), transparent: true, depthWrite: false }));
        this.gd.rotation.x = -PI / 2;
        this.gd.position.y = -1.002;
        this.group.add(this.gd);
    }
    put(n, q) { const b = this.N(n); if (b)
        this.v0 ? b.quaternion.set(-q.x, q.y, -q.z, q.w) : b.quaternion.copy(q); }
    sole(L, y, z, foot) { const h = -L.h, r = (py, pz, a) => [py * cos(a) + pz * sin(a) + y, pz * cos(a) - py * sin(a) + z]; return [r(h, -.045, foot), r(h, L.ball, foot)]; }
    update(dt) {
        this.t += dt;
        const s = this.state, c = this.cur, t = this.t, k = 1 - exp(-dt * 13), kf = 1 - exp(-dt * 30), br = sin(t * 1.9);
        for (const n of ['yaw', 'pitch', 'roll', 'bodyYaw', 'lean', 'bend', 'hop', 'brow', 'frown', 'wide', 'pucker', 'guru', 'puku'])
            c[n] += ((s[n] || 0) - c[n]) * k;
        c.turn += (s.turn - c.turn) * (1 - exp(-dt * 14));
        for (const n of ['blinkR', 'blinkL', 'mouth', 'smile', 'gx', 'gy'])
            c[n] += ((s[n] || 0) - c[n]) * kf;
        for (const [n, r] of [['sway', 7], ['dip', 9], ['step', 12], ['walk', 6]])
            c[n] = (c[n] || 0) + ((s[n] || 0) - (c[n] || 0)) * (1 - exp(-dt * r));
        const dir = (n, v, rest) => { const g = V(...(v || rest)).normalize(), a = c.v[n] || (c.v[n] = g.clone()); a.lerp(g, v ? k : k * .5); return a.clone().normalize(); };
        this.root.rotation.y = c.turn;
        const w = c.walk, gt = w > .01 ? gait(this.wp = ((this.wp || 0) + dt * (s.cadence || .9)) % 1, w) : (this.cz = null);
        this.fs = c.step > .01 ? (this.fs || 0) + dt * 14.8 : 0;
        const Lg = {};
        let low = 9, mx = 0;
        for (const n of 'RL') {
            const L = this.leg[n], r = [L.dt.toArray(), L.ds.toArray()], a = dir('t' + n, s.legs?.['thigh' + n], r[0]), b = dir('s' + n, s.legs?.['shin' + n], r[1]), g = gt && gt[n], len = L.lt + L.ls;
            if (g) {
                const sx = gt.sway / len;
                a.set(L.dt.x * .4 - sx, -cos(g.hip), sin(g.hip)).normalize();
                b.set(L.ds.x * .4 - sx, -cos(g.hip - g.knee), sin(g.hip - g.knee)).normalize();
            }
            else if (c.step > .02 || !s.legs?.['thigh' + n] && abs(c.sway) + c.dip > .002) {
                const up = c.step * max(0, sin(this.fs + (n === 'R' ? 0 : PI))), sx = c.sway * .07 / len, h = c.dip * .44 + max(0, c.sway * (n === 'R' ? 1 : -1)) * .18 + up * .42, q = Math.asin(min(.95, sin(h) * L.lt / L.ls)) + up * .30;
                a.set(L.dt.x - sx, -cos(h), sin(h)).normalize();
                b.set(L.ds.x - sx, -cos(q), -sin(q)).normalize();
            }
            const an = L.t.clone().addScaledVector(a, L.lt).addScaledVector(b, L.ls);
            Lg[n] = { a, b, an, g };
            low = min(low, an.y);
            mx += (an.x - L.f.x) / 2;
        }
        let oy = this.leg.R.f.y - low + max(0, c.hop), ox = -mx, T = E(clamp(c.bend, -.3, .8), clamp(c.bodyYaw, -.9, .9), -clamp(c.lean, -.5, .5) + sin(t * .95) * .010);
        if (gt) {
            const pts = [];
            for (const n of 'RL') {
                const { an, g } = Lg[n];
                for (const q of this.sole(this.leg[n], an.y, an.z + g.pelvis, g.foot))
                    pts.push([...q, mix(1, g.on, w)]);
            }
            const lo = min(...pts.map(p => p[2] > .5 ? p[0] : 9));
            let ws = 1e-6, v = 0, y = 0;
            pts.forEach((p, i) => { const q = p[2] * exp(-max(0, p[0] - lo) / .004); ws += q; y += p[0] * q; if (this.cz)
                v += (this.cz[i] - p[1]) * q; });
            this.cz = pts.map(p => p[1]);
            this.group.position.x += sin(c.turn) * v / ws;
            this.group.position.z += cos(c.turn) * v / ws;
            oy = -1 - y / ws + max(0, c.hop);
            ox = gt.sway;
            T = E(.02 * w, clamp(c.bodyYaw, -.9, .9) + gt.yaw, -clamp(c.lean, -.5, .5) + gt.roll);
        }
        this.gd.position.x = this.root.position.x;
        const hq = gt ? E(0, -gt.yaw * .6, -gt.roll * .8) : E(0, 0, c.sway * -.05), hi = hq.clone().invert();
        this.put('hips', hq);
        {
            const f = this.v0 ? -1 : 1;
            this.N('hips').position.copy(this.hips0).add(V(ox * f, oy + br * .0012, 0).divideScalar(this.k));
        }
        for (const n of 'RL') {
            const L = this.leg[n], { a, b, g } = Lg[n], q1 = Q().setFromUnitVectors(L.dt, a), q2 = Q().setFromUnitVectors(L.ds, b);
            this.put(L.s + 'UpperLeg', hi.clone().multiply(q1));
            this.put(L.s + 'LowerLeg', q1.clone().invert().multiply(q2));
            const f = q2.clone().invert();
            if (g)
                f.multiply(E(-g.foot, 0, 0));
            else if (b.y > -.8)
                f.multiply(E(sm(-.8, -.1, b.y) * .7, 0, 0));
            this.put(L.s + 'Foot', f);
            this.put(L.s + 'Toes', E(g ? -g.toe : 0, 0, 0));
        }
        const K = this.NK, yw = K.yaw.to(clamp(s.yaw, -1.05, 1.05), dt), pt = K.pitch.to(clamp(s.pitch, -.62, .62), dt), rl = K.roll.to(clamp(s.roll, -.6, .6), dt), far = Math.sign(yw) * max(0, abs(yw) - .5) * .35, ty = clamp(c.bodyYaw, -.9, .9) + far;
        if (far)
            T.premultiply(E(0, far, 0));
        const y1 = yw - ty * .8, lowP = Math.sign(pt) * max(0, abs(pt) - .16) * .62, kq = E(lowP - c.bend * .2, y1 * .40, rl * .45 + c.lean * .3 - y1 * .06), qh = E(pt - lowP - c.bend * .3, y1 * .60, rl * .55 + c.lean * .25 + y1 * .06);
        {
            const m = this.sp.length, T1 = hi.clone().multiply(T), I = Q();
            let a = I.clone();
            this.sp.forEach((n, i) => { const b = i === m - 1 ? T1 : half(I, T1, (i + 1) / m); let q = a.clone().invert().multiply(b); if (i === m - 1)
                q.multiply(E(br * -.006, 0, 0)); this.put(n, q); a = b.clone(); });
        }
        this.put('neck', kq);
        this.put('head', qh);
        const qi = T.clone().invert(), S = this.at, F = this.F, HM = kq.clone().multiply(qh), hp = v => { const p = V(v[0] / G.half * F.half, F.eye + (v[1] - G.eye) / (G.eye - G.chin) * (F.eye - F.chin), F.z + (v[2] - G.z) * F.half / G.half * .8); return p.sub(S.head).applyQuaternion(HM).add(S.head.clone().sub(S.neck).applyQuaternion(kq)).add(S.neck); }, hh = 1 - F.chin, HC = V(0, F.chin + hh * .52, S.head.z + .01).sub(S.head).applyQuaternion(HM).add(S.head), HR = V(F.half * 1.5, hh * .60, F.half * 1.5), hd = s.hands || {}, wr = this.sr;
        for (const n of 'RL') {
            const d = n === 'R' ? -1 : 1, A = this.arm[n], h = hd[n] || {}, on = s.arms['arm' + n] || gt && gt[n].arm, rest = !s.arms['arm' + n], a = (on ? V(...on).normalize().applyQuaternion(qi) : V(d * .17, -1, .03)).normalize(), b = (s.arms['fore' + n] || on ? V(...(s.arms['fore' + n] || rest && gt && gt[n].fore || on)).normalize().applyQuaternion(qi) : V(d * .10, -1, .16)).normalize(), g = { a, b, curl: h.curl || (rest ? [.30, .24, .30, .36, .42] : b.y > -.2 ? [.12, .06, .09, .13, .18] : [.20, .16, .20, .25, .30]), spread: h.spread || 0, quick: h.quick, shrug: (h.shrug || 0) + br * .04, point: h.point, finger: h.finger };
            if (gt && rest) {
                a.x = d * .16;
                b.x = d * .06;
                a.normalize();
                b.normalize();
            }
            if (!h.at) {
                const m = mix(.12, .30, sm(.2, .8, a.y));
                if (a.x * d < m && a.z < .55) {
                    a.x = d * m;
                    a.normalize();
                }
            }
            if (!h.at) {
                const tk = sm(.35, .75, b.y) * sm(-.05, -.35, a.y);
                if (tk) {
                    const o = clamp(b.x * d, -.25, .85);
                    a.normalize().lerp(V(d * (.24 + .20 * max(0, o)), -.55, .75).normalize(), tk).normalize();
                    b.normalize().lerp(V(d * (.10 + .46 * o), 1, .10).normalize(), tk).normalize();
                    if (tk > .5)
                        g.quick = true;
                }
            }
            if (h.at) {
                const wave = h.point === 'palm' && h.world && h.dir[1] > .5 && h.palm[2] > .25;
                g.at = h.space === 'body' ? V(...h.at) : hp(h.at);
                g.a = wave || on ? wave ? V(d * .27, -.7, .6).normalize() : a : V(d * .6, -.9, -.05).normalize();
            }
            else {
                const Eb = A.S.clone().addScaledVector(a, A.l1);
                for (let i = 0; i < 4; i++) {
                    const p = Eb.clone().addScaledVector(b, A.l2 + .07), q = p.clone().sub(HC).divide(HR), l = q.length();
                    if (l < 1) {
                        q.multiplyScalar(1 / max(.05, l));
                        if (q.z > -.2)
                            q.z += .15;
                        b.copy(q.multiply(HR).add(HC).sub(Eb)).normalize();
                    }
                    const y = p.y, wd = y < S.neck.y && y > S.hips.y - .15 ? wr * .95 + (y < S.hips.y + .08 ? .035 : 0) : 0;
                    if (wd && hypot(p.x, p.z * 1.2) < wd && p.z > -.1) {
                        const r = wd / max(.03, hypot(p.x, p.z * 1.2));
                        b.copy(V(p.x * r, p.y, max(p.z * r, .02)).sub(Eb)).normalize();
                    }
                }
            }
            if (h.dir && (on || h.at || !h.world)) {
                const q = h.world ? qi : h.space === 'body' || !h.at ? (h.space === 'body' ? Q() : qi) : HM;
                g.q = A.handQuat(V(...h.dir).applyQuaternion(q).toArray(), V(...(h.palm || [0, 0, 1])).applyQuaternion(q).toArray());
            }
            else {
                const up = sm(-.45, .55, b.y);
                g.pro = d * mix(.20, .75, up) * sm(-.4, .3, b.z + .3);
                g.flex = mix(.08, -.10, up);
                g.dev = 0;
            }
            const o = A.step(g, dt), ua = half(o.qs, o.qe, .55), la = half(o.qf, o.qw, .5), sd = n === 'R' ? 'right' : 'left', sh = !!this.N(sd + 'Shoulder'), sq = sh ? o.G.q : Q(), I = q => q.clone().invert();
            if (sh)
                this.put(sd + 'Shoulder', sq);
            this.put(sd + 'UpperArm', I(sq).multiply(ua));
            this.put(sd + 'LowerArm', I(ua).multiply(la));
            this.put(sd + 'Hand', I(la).multiply(o.qh));
            A.fq.forEach((f, i) => { const m = this.fn[n][i]; this.put(m[0], f.q1); this.put(m[1], I(f.q1).multiply(f.q2)); this.put(m[2], half(Q(), I(f.q1).multiply(f.q2), .7)); });
        }
        const X = this.vrm.expressionManager;
        if (X) {
            const joy = sm(.72, .95, c.smile) * sm(.12, .4, c.mouth), sl = clamp(c.smile, 0, 1), ey = 1 - .9 * joy, set = (n, v) => X.getExpression(n) && X.setValue(n, clamp(v, 0, 1)), an = max(c.frown * .75, c.puku * .9);
            set('blinkLeft', c.blinkL * ey);
            set('blinkRight', c.blinkR * ey);
            set('happy', joy);
            set('relaxed', sl * .7 * (1 - joy) * (1 - an));
            set('angry', an);
            set('surprised', clamp(c.wide * .6 + c.brow * .25, 0, .7) * (1 - joy) * (1 - an));
            set('aa', c.mouth * (1 - joy * .6) * (1 - c.pucker * .7));
            set('ou', max(c.pucker * .8, c.puku * .7));
        }
        if (this.vrm.lookAt) {
            this.vrm.lookAt.autoUpdate = false;
            this.vrm.lookAt.target = null;
            this.vrm.lookAt.yaw = clamp(c.gx * 22 - (K.yaw.v || 0) * 3, -22, 22);
            this.vrm.lookAt.pitch = clamp(c.gy * 14, -14, 14);
            this.vrm.lookAt.applier?.applyYawPitch(this.vrm.lookAt.yaw, this.vrm.lookAt.pitch);
        }
        this.group.updateMatrixWorld(true);
        this.vrm.update(min(dt, .05));
    }
}
