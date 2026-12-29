import * as THREE from './vendor/three/three.module.js';
const V3 = THREE.Vector3, clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export const BONES = [
    ['hip', null, 'hip', 'chest', .10], ['chest', 'hip', 'chest', 'neck', .095], ['neck', 'chest', 'neck', 'chin', .04], ['head', 'neck', 'chin', 'headTop', .13],
    ['armR', 'chest', 'shoulderR', 'elbowR', .035], ['foreR', 'armR', 'elbowR', 'wristR', .032], ['armL', 'chest', 'shoulderL', 'elbowL', .035], ['foreL', 'armL', 'elbowL', 'wristL', .032],
    ['legR', 'hip', 'hipR', 'kneeR', .045], ['shinR', 'legR', 'kneeR', 'ankleR', .045], ['legL', 'hip', 'hipL', 'kneeL', .045], ['shinL', 'legL', 'kneeL', 'ankleL', .045]
];
export const DEFAULT_RIG = { eyeSize: [60, 60], mouthWidth: 44, points: { headTop: [.5, .06], chin: [.5, .3], eyeR: [.44, .21], eyeL: [.56, .21], mouth: [.5, .265], neck: [.5, .33], shoulderR: [.42, .36], elbowR: [.34, .46], wristR: [.27, .55], shoulderL: [.58, .36], elbowL: [.66, .46], wristL: [.73, .55], hip: [.5, .54], hipR: [.45, .57], kneeR: [.45, .74], ankleR: [.45, .92], hipL: [.55, .57], kneeL: [.55, .74], ankleL: [.55, .92] } };
export async function loadImage(src) { const i = new Image(); i.crossOrigin = 'anonymous'; i.src = src; await i.decode(); return i; }
export function cutout(img, maxH = 1536) {
    const s = Math.min(1, maxH / img.height), c = document.createElement('canvas');
    c.width = Math.round(img.width * s);
    c.height = Math.round(img.height * s);
    const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(img, 0, 0, c.width, c.height);
    const d = g.getImageData(0, 0, c.width, c.height), a = d.data, w = c.width, h = c.height;
    let clear = 0;
    for (let i = 3; i < a.length; i += 4)
        if (a[i] < 20)
            clear++;
    if (clear < w * h * .05) {
        const seen = new Uint8Array(w * h), q = [];
        for (let x = 0; x < w; x++)
            q.push(x, x + (h - 1) * w);
        for (let y = 0; y < h; y++)
            q.push(y * w, y * w + w - 1);
        const r0 = [a[0], a[1], a[2]];
        const near = i => Math.abs(a[i * 4] - r0[0]) + Math.abs(a[i * 4 + 1] - r0[1]) + Math.abs(a[i * 4 + 2] - r0[2]) < 48;
        while (q.length) {
            const i = q.pop();
            if (seen[i] || !near(i))
                continue;
            seen[i] = 1;
            a[i * 4 + 3] = 0;
            const x = i % w;
            if (x)
                q.push(i - 1);
            if (x < w - 1)
                q.push(i + 1);
            if (i >= w)
                q.push(i - w);
            if (i < w * (h - 1))
                q.push(i + w);
        }
        const e = [];
        for (let i = w; i < w * (h - 1); i++)
            if (!seen[i] && (seen[i - 1] || seen[i + 1] || seen[i - w] || seen[i + w]))
                e.push(i);
        for (const i of e)
            a[i * 4 + 3] = 0;
        g.putImageData(d, 0, 0);
    }
    return c;
}
function bbox(c) { const a = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let x0 = 1e9, y0 = 1e9, x1 = 0, y1 = 0; for (let y = 0; y < c.height; y++)
    for (let x = 0; x < c.width; x++)
        if (a[(y * c.width + x) * 4 + 3] > 60) {
            if (x < x0)
                x0 = x;
            if (x > x1)
                x1 = x;
            if (y < y0)
                y0 = y;
            if (y > y1)
                y1 = y;
        } return [x0, y0, x1, y1]; }
function matchBack(back, front) {
    const f = bbox(front), b = bbox(back), s = (f[3] - f[1]) / (b[3] - b[1]), c = document.createElement('canvas');
    c.width = front.width;
    c.height = front.height;
    const g = c.getContext('2d', { willReadFrequently: true }), cx = (f[0] + f[2]) / 2, bx = (b[0] + b[2]) / 2;
    g.translate(cx, f[1]);
    g.scale(-s, s);
    g.translate(-bx, -b[1]);
    g.drawImage(back, 0, 0);
    return c;
}
function distance(c, step) {
    const W = Math.ceil(c.width / step) + 1, H = Math.ceil(c.height / step) + 1, a = c.getContext('2d').getImageData(0, 0, c.width, c.height).data, D = new Float32Array(W * H);
    const on = (x, y) => { x = Math.min(c.width - 1, x * step | 0); y = Math.min(c.height - 1, y * step | 0); return a[(y * c.width + x) * 4 + 3] > 60; };
    for (let y = 0; y < H; y++)
        for (let x = 0; x < W; x++)
            D[y * W + x] = on(x, y) && x && y && x < W - 1 && y < H - 1 ? 1e6 : 0;
    const p = (i, j, k) => { if (D[j] + k < D[i])
        D[i] = D[j] + k; };
    for (let y = 1; y < H - 1; y++)
        for (let x = 1; x < W - 1; x++) {
            const i = y * W + x;
            if (D[i]) {
                p(i, i - 1, 1);
                p(i, i - W, 1);
                p(i, i - W - 1, 1.41);
                p(i, i - W + 1, 1.41);
            }
        }
    for (let y = H - 2; y > 0; y--)
        for (let x = W - 2; x > 0; x--) {
            const i = y * W + x;
            if (D[i]) {
                p(i, i + 1, 1);
                p(i, i + W, 1);
                p(i, i + W + 1, 1.41);
                p(i, i + W - 1, 1.41);
            }
        }
    return { D, W, H };
}
const segD = (px, py, a, b) => { const dx = b.x - a.x, dy = b.y - a.y, t = clamp(((px - a.x) * dx + (py - a.y) * dy) / (dx * dx + dy * dy + 1e-9), 0, 1); return Math.hypot(px - a.x - dx * t, py - a.y - dy * t); };
export class Avatar {
    constructor(front, back, rig) {
        this.front = front;
        this.back = matchBack(back, front);
        this.rig = rig;
        this.w = front.width;
        this.h = front.height;
        this.group = new THREE.Group();
        const P = this.P = {};
        for (const [k, [x, y]] of Object.entries(rig.points))
            P[k] = new V3((x - .5) * 2 * this.w / this.h, (.5 - y) * 2, 0);
        P.chest = P.hip.clone().lerp(P.neck, .5);
        this.makeBones();
        this.faceCanvas = document.createElement('canvas');
        this.faceCanvas.width = this.w;
        this.faceCanvas.height = this.h;
        this.fg = this.faceCanvas.getContext('2d');
        this.prepFace();
        this.texF = this.tex(this.faceCanvas);
        this.group.add(this.makeMesh(front, this.texF, 1));
        this.group.add(this.makeMesh(this.back, this.tex(this.back), -1));
        this.state = { yaw: 0, pitch: 0, roll: 0, bodyYaw: 0, lean: 0, blinkR: 0, blinkL: 0, mouth: 0, smile: 0, turn: 0, arms: {} };
        this.cur = structuredClone(this.state);
        this.drawFace();
        this.t = 0;
    }
    tex(c) { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }
    makeBones() {
        this.B = {};
        this.list = [];
        this.R = {};
        for (const [n, p, a, b, r] of BONES) {
            const o = new THREE.Bone();
            o.name = n;
            o.rotation.order = 'YXZ';
            const A = this.P[a];
            this.B[n] = { o, a: A, b: this.P[b], r: r * 2, dir: this.P[b].clone().sub(A).normalize() };
            if (p) {
                o.position.copy(A).sub(this.B[p].a);
                this.B[p].o.add(o);
            }
            else {
                o.position.copy(A);
                this.group.add(o);
            }
            this.list.push(o);
        }
        this.group.updateMatrixWorld(true);
        this.skeleton = new THREE.Skeleton(this.list);
    }
    weights(x, y) {
        const P = this.P, arm = Math.min(...['armR', 'foreR', 'armL', 'foreL'].map(n => segD(x, y, this.B[n].a, this.B[n].b) / this.B[n].r)), low = Math.min(P.elbowR.y, P.elbowL.y), far = arm < 1.25 || y < low ? 0 : clamp((Math.abs(x - P.neck.x) - .07) / .1, 0, 1), top = Math.pow(clamp((y - P.chin.y) / (.05 + .4 * far) + .5 + .42 * far, 0, 1), 1), o = BONES.map(([n]) => { const b = this.B[n], d = segD(x, y, b.a, b.b) / b.r; let w = 1 / (Math.pow(d, 6) + .002); if (n === 'head')
            w = w * top + 1e4 * top;
        else
            w *= 1 - top; if (/^(arm|fore)/.test(n) && y > this.B[n].a.y + .12)
            w = 0; return w; });
        const idx = o.map((w, i) => [w, i]).sort((a, b) => b[0] - a[0]).slice(0, 4), s = idx.reduce((q, e) => q + e[0], 0);
        return [idx.map(e => e[1]), idx.map(e => e[0] / s)];
    }
    makeMesh(c, tex, side) {
        const A = c.getContext('2d').getImageData(0, 0, c.width, c.height).data, solid = (x, y) => { x |= 0; y |= 0; return x >= 0 && y >= 0 && x < c.width && y < c.height && A[(y * c.width + x) * 4 + 3] > 128; };
        const step = this.h / 200, { D, W, H } = distance(c, step), pos = [], uv = [], si = [], sw = [], id = new Int32Array(W * H).fill(-1), ix = [], P = this.P, near = (x, y) => { for (let j = -1; j < 2; j++)
            for (let i = -1; i < 2; i++)
                if (D[clamp(y + j, 0, H - 1) * W + clamp(x + i, 0, W - 1)] > 0)
                    return true; return false; };
        for (let y = 0; y < H; y++)
            for (let x = 0; x < W; x++)
                if (near(x, y)) {
                    let px = Math.min(x * step, this.w), py = Math.min(y * step, this.h), ux = px, uy = py;
                    if (!D[y * W + x]) {
                        let vx = 0, vy = 0;
                        for (let j = -1; j < 2; j++)
                            for (let i = -1; i < 2; i++)
                                if (D[clamp(y + j, 0, H - 1) * W + clamp(x + i, 0, W - 1)] > 0) {
                                    vx += i;
                                    vy += j;
                                }
                        const l = Math.hypot(vx, vy);
                        if (l > .1) {
                            vx /= l;
                            vy /= l;
                            let t = 0;
                            while (t < step * 1.6 && !solid(px + vx * t, py + vy * t))
                                t += .5;
                            if (t < step * 1.6) {
                                ux = px + vx * (t + 1.5);
                                uy = py + vy * (t + 1.5);
                                px += vx * (t + .5);
                                py += vy * (t + .5);
                            }
                        }
                    }
                    const wx = (px / this.w - .5) * 2 * this.w / this.h, wy = (.5 - py / this.h) * 2, d = D[y * W + x] * step / this.h * 2, head = clamp((wy - P.chin.y) / .1 + .3, 0, 1), R = .1 + .16 * head, q = 1 - Math.min(d / R, 1);
                    id[y * W + x] = pos.length / 3;
                    pos.push(wx, wy, side * (1 - q * q) * R * .9);
                    uv.push(ux / this.w, 1 - uy / this.h);
                    const [a, b] = this.weights(wx, wy);
                    si.push(...a);
                    sw.push(...b);
                }
        for (let y = 0; y < H - 1; y++)
            for (let x = 0; x < W - 1; x++) {
                const a = id[y * W + x], b = id[y * W + x + 1], e = id[(y + 1) * W + x], f = id[(y + 1) * W + x + 1];
                if (a < 0 || b < 0 || e < 0 || f < 0)
                    continue;
                side > 0 ? ix.push(a, e, b, b, e, f) : ix.push(a, b, e, b, f, e);
            }
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
        g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
        g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
        g.setIndex(ix);
        const m = new THREE.SkinnedMesh(g, new THREE.MeshBasicMaterial({ map: tex, alphaTest: .4, side: THREE.DoubleSide }));
        m.frustumCulled = false;
        m.bind(this.skeleton, new THREE.Matrix4());
        return m;
    }
    prepFace() {
        const g = this.front.getContext('2d'), p = k => [this.rig.points[k][0] * this.w, this.rig.points[k][1] * this.h], k = this.h / 1200, pick = (x, y) => { const a = g.getImageData(clamp(x | 0, 0, this.w - 3), clamp(y | 0, 0, this.h - 3), 3, 3).data; return [a[16], a[17], a[18]]; };
        const es = this.rig.eyeSize.map(v => v * k);
        this.eyes = ['eyeR', 'eyeL'].map(n => { const [x, y] = p(n); return { x, y, w: es[0], h: es[1], c: pick(x + (this.w / 2 - x) * .45, y + es[1] * .62) }; });
        const [mx, my] = p('mouth');
        this.mouth = { x: mx, y: my, w: this.rig.mouthWidth * k, c: pick(mx, my + this.rig.mouthWidth * k * .55), k };
    }
    drawFace() {
        const g = this.fg, s = this.cur, css = c => `rgb(${c})`;
        g.clearRect(0, 0, this.w, this.h);
        g.drawImage(this.front, 0, 0);
        [s.blinkR, s.blinkL].forEach((b, i) => {
            if (b < .06)
                return;
            const e = this.eyes[i], hw = e.w * .56, hh = e.h * .56, op = Math.max(0, 1 - b), base = e.y + e.h * .3;
            g.fillStyle = css(e.c);
            g.beginPath();
            g.ellipse(e.x, e.y, hw, hh, 0, 0, 7);
            g.fill();
            if (op > .12) {
                g.save();
                g.beginPath();
                g.ellipse(e.x, base - (hh + e.h * .3) * op * .5 + e.h * .1 * op, hw, hh * op + 2, 0, 0, 7);
                g.clip();
                const H = hh * 2 * op;
                g.drawImage(this.front, e.x - hw, e.y - hh, hw * 2, hh * 2, e.x - hw, base + e.h * .26 * op - H, hw * 2, H);
                g.restore();
            }
            else {
                g.strokeStyle = '#4a332b';
                g.lineWidth = e.h * .09;
                g.lineCap = 'round';
                g.beginPath();
                g.moveTo(e.x - hw * .8, base - e.h * .1);
                g.quadraticCurveTo(e.x, base + e.h * .12, e.x + hw * .8, base - e.h * .1);
                g.stroke();
            }
        });
        const m = this.mouth, o = s.mouth, wide = m.w * (.42 + .22 * s.smile);
        if (o > .05 || s.smile > .35) {
            g.fillStyle = css(m.c);
            g.beginPath();
            g.ellipse(m.x, m.y, m.w * .62, m.w * .34, 0, 0, 7);
            g.fill();
            g.strokeStyle = '#8c4438';
            g.lineWidth = 5 * m.k;
            g.lineCap = g.lineJoin = 'round';
            const hgt = m.w * 1.05 * o, y = m.y - m.w * .12, up = m.w * .12 * s.smile;
            const L = new Path2D();
            L.moveTo(m.x - wide, y - up);
            L.quadraticCurveTo(m.x, y + m.w * .06 + up, m.x + wide, y - up);
            if (o > .05) {
                L.bezierCurveTo(m.x + wide * .9, y + hgt * 1.15, m.x - wide * .9, y + hgt * 1.15, m.x - wide, y - up);
                g.fillStyle = '#7c2f35';
                g.fill(L);
                g.save();
                g.clip(L);
                g.fillStyle = '#ee8f88';
                g.beginPath();
                g.ellipse(m.x, y + hgt * .95, wide * .7, hgt * .42, 0, 0, 7);
                g.fill();
                g.restore();
            }
            g.stroke(L);
        }
        if (this.texF)
            this.texF.needsUpdate = true;
    }
    update(dt) {
        this.t += dt;
        const s = this.state, c = this.cur, k = 1 - Math.exp(-dt * 12), kf = 1 - Math.exp(-dt * 26);
        for (const n of ['yaw', 'pitch', 'roll', 'bodyYaw', 'lean', 'turn'])
            c[n] += (s[n] - c[n]) * k;
        for (const n of ['blinkR', 'blinkL', 'mouth', 'smile'])
            c[n] += (s[n] - c[n]) * kf;
        const B = this.B, e = (n, x, y, z) => B[n].o.rotation.set(x, y, z), br = Math.sin(this.t * 1.7);
        e('hip', 0, c.bodyYaw * .4 + c.turn, c.lean * .3);
        e('chest', br * .008, c.bodyYaw * .6, c.lean * .7);
        e('neck', c.pitch * .3, (c.yaw - c.bodyYaw) * .35, c.roll * .35);
        e('head', c.pitch * .7, (c.yaw - c.bodyYaw) * .65, c.roll * .65);
        B.chest.o.scale.y = 1 + br * .004;
        this.group.updateMatrixWorld(true);
        const q = new THREE.Quaternion(), pq = new THREE.Quaternion(), gq = new THREE.Quaternion();
        B.chest.o.getWorldQuaternion(gq);
        for (const [n, par] of [['armR', 'chest'], ['foreR', 'armR'], ['armL', 'chest'], ['foreL', 'armL']]) {
            const b = B[n], t = s.arms[n], rest = b.dir;
            b.cur = b.cur || rest.clone();
            const goal = t ? new V3(...t).normalize() : rest.clone().add(new V3(0, br * .01, 0)).normalize();
            goal.z = clamp(goal.z, -.55, .75);
            b.cur.lerp(goal, t ? k : k * .5);
            if (b.cur.lengthSq() < .05)
                b.cur.x += .3;
            b.cur.normalize();
            B[par].o.getWorldQuaternion(pq);
            q.setFromUnitVectors(rest, b.cur).premultiply(gq);
            b.o.quaternion.copy(pq.invert().multiply(q));
            b.o.updateMatrixWorld(true);
        }
        this.drawFace();
    }
}
