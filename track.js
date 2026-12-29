import { FaceLandmarker, PoseLandmarker, HandLandmarker, FilesetResolver } from './vendor/mp/vision_bundle.mjs';
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export async function makeTracker(delegate = 'GPU') {
    try {
        const g = document.createElement('canvas').getContext('webgl2'), e = g.getExtension('WEBGL_debug_renderer_info');
        if (!e || /swiftshader|llvmpipe|software|basic render/i.test(g.getParameter(e.UNMASKED_RENDERER_WEBGL)))
            delegate = e ? 'CPU' : delegate;
    }
    catch (e) {
        delegate = 'CPU';
    }
    const fs = await FilesetResolver.forVisionTasks('./vendor/mp/wasm'), mk = async (C, f, o) => { try {
        return await C.createFromOptions(fs, { baseOptions: { modelAssetPath: f, delegate }, runningMode: 'VIDEO', ...o });
    }
    catch (e) {
        return C.createFromOptions(fs, { baseOptions: { modelAssetPath: f, delegate: 'CPU' }, runningMode: 'VIDEO', ...o });
    } };
    const face = await mk(FaceLandmarker, './vendor/models/face.task', { numFaces: 1, outputFaceBlendshapes: true, outputFacialTransformationMatrixes: true }), pose = await mk(PoseLandmarker, './vendor/models/pose.task', { numPoses: 1 }), hand = await mk(HandLandmarker, './vendor/models/hand.task', { numHands: 2 }).catch(() => null);
    let last = -1, cost = 0, turn = 0, P = null, Hd;
    return { get cost() { return cost; }, read(src, ms, live = false) {
            ms = Math.max(ms, last + 1);
            last = ms;
            const t = performance.now(), slow = live && cost > 25;
            turn ^= 1;
            const f = face.detectForVideo(src, ms);
            if (!P || !slow || turn)
                P = pose.detectForVideo(src, ms);
            if (!Hd || !slow || !turn)
                Hd = hand?.detectForVideo(src, ms);
            cost += ((performance.now() - t) * (slow ? 1.4 : 1) - cost) * .1;
            return { f, p: P, h: Hd, ar: (src.videoWidth || src.width) / (src.videoHeight || src.height) };
        } };
}
const rest = [.12, .12];
export function lid(v, i) { rest[i] = clamp(rest[i] + (v - rest[i]) * (v < rest[i] ? .12 : v < .5 ? .025 : .002), 0, .42); const lo = Math.max(.22, rest[i] + .08); return clamp((v - lo) / (Math.max(.6, lo + .16) - lo), 0, 1); }
export function apply(r, st, mirror) {
    const info = { face: false, body: false }, sg = mirror ? -1 : 1, M = r.f.facialTransformationMatrixes?.[0]?.data;
    if (M) {
        info.face = true;
        const yaw = Math.atan2(M[8], M[10]), pitch = Math.asin(clamp(-M[9], -1, 1)), roll = Math.atan2(M[1], M[5]);
        st.yaw = clamp(yaw * sg, -1, 1);
        st.pitch = clamp(pitch, -.6, .6);
        st.roll = clamp(roll * sg, -.6, .6);
        const b = Object.fromEntries(r.f.faceBlendshapes[0].categories.map(c => [c.categoryName, c.score])), L = lid(b.eyeBlinkLeft - b.eyeLookDownLeft * .4, 0), R = lid(b.eyeBlinkRight - b.eyeLookDownRight * .4, 1), near = Math.abs(L - R) < .6 || Math.abs(yaw) > .3, m = Math.max(L, R);
        st.blinkL = near ? m : (mirror ? R : L);
        st.blinkR = near ? m : (mirror ? L : R);
        st.mouth = clamp((b.jawOpen - .04) * 1.9, 0, 1);
        st.smile = clamp((b.mouthSmileLeft + b.mouthSmileRight) * .6, 0, 1);
        const u = clamp((Math.max(b.browInnerUp, (b.browOuterUpLeft + b.browOuterUpRight) / 2) - .15) * 1.6, 0, 1);
        st.brow = u;
        st.frown = clamp(((b.browDownLeft + b.browDownRight) / 2 - .2) * 1.6, 0, 1);
        st.wide = clamp(((b.eyeWideLeft + b.eyeWideRight) / 2 - .15) * 2, 0, 1);
        st.pucker = clamp((b.mouthPucker - .35) * 2, 0, 1);
        st.gx = ((b.eyeLookOutLeft - b.eyeLookInLeft) + (b.eyeLookInRight - b.eyeLookOutRight)) / 2 * sg;
        st.gy = (b.eyeLookDownLeft + b.eyeLookDownRight - b.eyeLookUpLeft - b.eyeLookUpRight) / 2;
        st.lost = 0;
    }
    else if ((st.lost = (st.lost || 0) + 1) > 8)
        for (const k of ['yaw', 'pitch', 'roll', 'blinkL', 'blinkR', 'mouth', 'smile', 'brow', 'frown', 'wide', 'pucker', 'gx', 'gy'])
            st[k] = (st[k] || 0) * .85;
    const w = r.p.worldLandmarks?.[0], n = r.p.landmarks?.[0];
    st.arms = {};
    if (w && w[11].visibility > .5 && w[12].visibility > .5) {
        info.body = true;
        const v = (a, b) => [(w[b].x - w[a].x) * sg, -(w[b].y - w[a].y), -(w[b].z - w[a].z) * .7], ok = i => w[i].visibility > .5 && n[i].y < 1.02 && n[i].x > -.02 && n[i].x < 1.02;
        const s = v(12, 11), hx = Math.abs(s[0]);
        st.bodyYaw = clamp(-Math.atan2(s[2], hx) * .7 * 1, -.8, .8);
        st.lean = clamp(Math.atan2(s[1] * sg, hx), -.4, .4);
        for (const [side, a, b, c] of [['L', 11, 13, 15], ['R', 12, 14, 16]]) {
            const T = mirror ? (side === 'L' ? 'R' : 'L') : side;
            if (ok(b)) {
                st.arms['arm' + T] = v(a, b);
                if (ok(c)) {
                    st.arms['fore' + T] = v(b, c);
                    const x = side === 'L' ? 19 : 20, y = side === 'L' ? 17 : 18;
                    if (ok(x) && ok(y)) {
                        const p = v(c, x), q = v(c, y);
                        st.arms['hand' + T] = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2];
                    }
                }
            }
        }
    }
    hands(r, st, mirror, sg);
    st.legs = {};
    follow(w, n, st, sg, r.ar || 1);
    if (w && [23, 24, 25, 26, 27, 28].every(i => w[i].visibility > .6 && n[i].y < 1)) {
        const v = (a, b) => [(w[b].x - w[a].x) * sg, -(w[b].y - w[a].y), -(w[b].z - w[a].z) * .6];
        for (const [side, a, b, c] of [['L', 23, 25, 27], ['R', 24, 26, 28]]) {
            const T = mirror ? (side === 'L' ? 'R' : 'L') : side;
            st.legs['thigh' + T] = v(a, b);
            st.legs['shin' + T] = v(b, c);
        }
        const G = st.base, y = Math.max(n[27].y, n[28].y), z = (n[11].y + n[12].y) / 2;
        if (G.f === undefined) {
            G.f = y;
            G.s = z;
        }
        G.f += (y - G.f) * .07;
        G.s += (z - G.s) * .07;
        const u = G.f - y, q = G.s - z;
        st.hop = clamp(((Math.min(u, q) - Math.abs(u - q)) / Math.max(.05, G.d) - .16) * .5, 0, .16);
    }
    else if (st.base)
        st.base.f = undefined;
    return info;
}
function follow(w, n, st, sg, ar) {
    const G = st.base || (st.base = { n: 0 });
    if (!w || w[11].visibility < .5 || w[12].visibility < .5) {
        st.sway = (st.sway || 0) * .9;
        st.dip = (st.dip || 0) * .9;
        st.hop = 0;
        return;
    }
    const x = (n[11].x + n[12].x) / 2 * ar, y = (n[11].y + n[12].y) / 2, d = Math.max(.05, Math.hypot((n[11].x - n[12].x) * ar, n[11].y - n[12].y));
    if (!G.n)
        Object.assign(G, { x, y, d });
    G.n++;
    const k = G.n < 45 ? .12 : .008;
    G.x += (x - G.x) * k;
    G.y += (y - G.y) * k;
    G.d += (d - G.d) * Math.max(.03, k);
    const dead = (v, e) => Math.sign(v) * Math.max(0, Math.abs(v) - e), u = dead((x - G.x) / G.d * sg, .04), v = dead((y - G.y) / G.d, .06);
    st.sway = clamp(u * 1.5, -1, 1) * .3;
    st.dip = clamp(v * 1.4, 0, 1);
    st.hop = clamp((-v - .10) * .45, 0, .16);
}
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], ang = (a, b) => Math.acos(clamp(dot(a, b) / Math.max(1e-9, Math.hypot(...a) * Math.hypot(...b)), -1, 1));
function thumb(W, nm, c) {
    const x = sub(W[17], W[5]), t = sub(W[4], W[5]), w = Math.max(1e-6, Math.hypot(...x)), u = dot(t, x) / w / w, off = Math.abs(dot(t, nm)) / Math.max(1e-9, Math.hypot(...nm)) / w, v = Math.min(c[3], c[4]) > .5 && Math.max(c[1], c[2]) < .4, k = v ? (u + .70) / .30 : (u + .35) / .50;
    return Math.max(clamp(k, 0, 1) * clamp((1.10 - off) / .30, 0, 1), Math.min(.45, clamp((ang(sub(W[2], W[1]), sub(W[4], W[3])) - .30) / 1.1, 0, 1)));
}
const FACE = { eye: .685, chin: .531, half: .150 };
function hands(r, st, mirror, sg) {
    const mem = st.handMem || (st.handMem = { R: null, L: null, face: null }), ar = r.ar || 1, q = r.f.faceLandmarks?.[0], pt = p => [p.x * ar, -p.y];
    if (q) {
        const l = pt(q[454]), rr = pt(q[234]), e1 = pt(q[33]), e2 = pt(q[263]), ch = pt(q[152]), ex = [e2[0] - e1[0], e2[1] - e1[1]], n = Math.hypot(...ex), x = [ex[0] / n, ex[1] / n], c = [(e1[0] + e2[0]) / 2, (e1[1] + e2[1]) / 2], y = [-x[1], x[0]], cen = ((l[0] + rr[0]) / 2 - c[0]) * x[0] + ((l[1] + rr[1]) / 2 - c[1]) * x[1];
        mem.face = { c: [c[0] + x[0] * cen, c[1] + x[1] * cen], x, y, hw: Math.hypot(l[0] - rr[0], l[1] - rr[1]) / 2 / Math.max(.6, Math.cos(st.yaw || 0)), h: Math.max(.02, -((ch[0] - c[0]) * y[0] + (ch[1] - c[1]) * y[1])), age: 0 };
    }
    else if (mem.face && ++mem.face.age > 90)
        mem.face = null;
    const F = mem.face, n = r.p.landmarks?.[0], seen = {};
    st.hands = {};
    for (const [i, L] of (r.h?.landmarks || []).entries()) {
        const W = r.h.worldLandmarks[i].map(p => [p.x, -p.y, -p.z]), w = pt(L[0]);
        let side = r.h.handedness?.[i]?.[0]?.categoryName === 'Left' ? 'L' : 'R';
        if (n) {
            const d = k => n[k].visibility > .3 ? Math.hypot(n[k].x * ar - w[0], -n[k].y - w[1]) : 9, a = d(15), b = d(16);
            if (Math.abs(a - b) > .02)
                side = a < b ? 'L' : 'R';
        }
        if (seen[side])
            side = side === 'L' ? 'R' : 'L';
        seen[side] = 1;
        const T = mirror ? (side === 'L' ? 'R' : 'L') : side, fx = v => [v[0] * sg, v[1], v[2]], up = sub(W[9], W[0]), nm = cross(sub(W[5], W[0]), sub(W[17], W[0])), pn = side === 'R' ? nm : nm.map(v => -v), curl = [0];
        for (const m of [5, 9, 13, 17])
            curl.push(clamp((ang(sub(W[m], W[0]), sub(W[m + 3], W[m + 1])) - .30) / 2.3, 0, 1));
        curl[0] = thumb(W, nm, curl);
        const h = { dir: fx(up), palm: fx(pn), curl, spread: clamp((ang(sub(W[6], W[5]), sub(W[18], W[17])) - .12) / .55, 0, 1) * (curl[1] < .4 ? 1 : 0), world: true };
        if (F) {
            const point = curl[1] < .38 && curl[2] > .45 && curl[3] > .45, P = point ? pt(L[8]) : [(pt(L[9])[0] * .65 + w[0] * .35), (pt(L[9])[1] * .65 + w[1] * .35)], d = [P[0] - F.c[0], P[1] - F.c[1]], u = (d[0] * F.x[0] + d[1] * F.x[1]) / F.hw * sg, v = (d[0] * F.y[0] + d[1] * F.y[1]) / F.h, was = mem[T]?.h.at ? 1.25 : 1, far = Math.hypot(u / 1.55, (v + .35) / 1.55);
            if (far < was) {
                const x = clamp(u * FACE.half, -.27, .27), y = FACE.eye + v * (FACE.eye - FACE.chin), f = .20 - .55 * Math.max(0, Math.abs(x) - .17);
                h.at = [x, clamp(y, .47, .95), point ? f - .01 : Math.abs(x) < .13 ? .33 : mixz(x, f)];
                if (point)
                    h.finger = 1;
                else
                    h.point = 'palm';
            }
        }
        mem[T] = { h, age: 0 };
        st.hands[T] = h;
    }
    for (const T of 'RL')
        if (!st.hands[T] && mem[T]) {
            if (++mem[T].age < 7)
                st.hands[T] = mem[T].h;
            else
                mem[T] = null;
        }
}
const mixz = (x, f) => { const k = clamp((Math.abs(x) - .13) / .07, 0, 1); return .33 + (f + .02 - .33) * k; };
