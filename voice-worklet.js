const N = 16384, K = N - 1;
export class Voice {
    constructor(sr, o = {}) {
        this.sr = sr;
        this.x = new Float32Array(N);
        this.y = new Float32Array(N);
        this.t = 0;
        this.p = 0;
        this.c = 0;
        this.P = 240 * sr / 48000;
        this.tk = [];
        this.L = Math.round(sr * .062);
        this.D = Math.round(sr * .016);
        this.m = 0;
        this.R = 1;
        this.F = 1;
        this.lo = 0;
        this.z = new Float32Array(8);
        const sh = (f, g) => { const A = 10 ** (g / 40), w = 2 * Math.PI * f / sr, c = Math.cos(w), al = Math.sin(w) / 2 * Math.SQRT2, q = 2 * Math.sqrt(A) * al, a0 = A + 1 - (A - 1) * c + q; return [A * (A + 1 + (A - 1) * c + q), -2 * A * (A - 1 + (A + 1) * c), A * (A + 1 + (A - 1) * c - q), 2 * (A - 1 - (A + 1) * c), A + 1 - (A - 1) * c - q].map(v => v / a0); }, pk = (f, g, Q) => { const A = 10 ** (g / 40), w = 2 * Math.PI * f / sr, c = Math.cos(w), al = Math.sin(w) / 2 / Q, a0 = 1 + al / A; return [1 + al * A, -2 * c, 1 - al * A, -2 * c, 1 - al / A].map(v => v / a0); };
        this.Q = w => w ? [pk(300, 1.5 * w, .7), sh(5200, -2.5 * w)] : [pk(320, -3, .8), sh(3800, 3.5)];
        this.set(o);
    }
    set(d) { this.flat = d.flat || 0; this.warm = d.warm || 0; if (this.warm !== this.w0) {
        this.w0 = this.warm;
        this.q = this.Q(this.warm);
    } this.on = !!(d.semi || d.form && d.form !== 1); if (!this.on)
        return; this.R1 = 2 ** ((d.semi || 0) / 12); this.F1 = d.form || 1; if (!this.m) {
        this.R = this.R1;
        this.F = this.F1;
        this.y.fill(0);
        this.p = this.t;
    } }
    pitch() {
        const D = Math.round(this.sr / 12000), n = 360, a = this.b || (this.b = new Float32Array(1024)), sr = this.sr / D, M = Math.ceil(sr / 110), e = this.t - 1, T = this.tk, last = T[T.length - 1], add = (P, c) => { T.push({ s: e - (n + (P ? P / D : 60)) / 2 * D, P, c }); if (T.length > 40)
            T.shift(); };
        for (let i = 0; i < n + M + 2; i++) {
            let s = 0;
            for (let k = 0; k < D; k++)
                s += this.x[(e - i * D - k) & K];
            a[i] = s / D;
        }
        let e0 = 1e-9, e1 = 0;
        for (let i = 0; i < n; i++) {
            e0 += a[i] * a[i];
            const d = a[i] - a[i + 1];
            e1 += d * d;
        }
        const pw = e0 / n;
        this.Eq = Math.max(pw, (this.Eq || 0) * .997);
        const low = e1 < e0 * .45 && pw > this.Eq * .02 && pw > 4e-5;
        if (e0 / n < 1.5e-6)
            return add(0, 0);
        const r = this.r || (this.r = new Float32Array(256)), m = Math.floor(sr / 650);
        let best = 0;
        for (let l = m; l <= M + 1; l++) {
            let s = 0, q = 1e-9;
            for (let i = 0; i < n; i++) {
                s += a[i] * a[i + l];
                q += a[i + l] * a[i + l];
            }
            r[l] = s / Math.sqrt(e0 * q);
            if (l <= M && r[l] > best)
                best = r[l];
        }
        const old = last?.P ? last.P / D : 0, miss = () => { add(0, 0); T[T.length - 1].cr = low; };
        let l = 0, w = -1;
        for (let j = m + 1; j <= M; j++)
            if (r[j] >= r[j - 1] && r[j] >= r[j + 1] && r[j] > best * .82) {
                const k = r[j] - .06 * Math.log2(j / m) - (old ? Math.min(.18, .5 * Math.abs(Math.log2(j / old))) : 0);
                if (k > w) {
                    w = k;
                    l = j;
                }
            }
        if (!l || r[l] < (old ? .38 : .55))
            return miss();
        const d = r[l - 1] - 2 * r[l] + r[l + 1], f = l + (d ? .5 * (r[l - 1] - r[l + 1]) / d : 0);
        add(f * D, r[l]);
        if (r[l] > .7)
            this.Pm = this.Pm ? Math.exp(Math.log(this.Pm) + (Math.log(f * D) - Math.log(this.Pm)) * .004) : f * D;
    }
    rough(s) { let k = null, l = null; for (const q of this.tk) {
        if (!k || Math.abs(q.s - s) < Math.abs(k.s - s))
            k = q;
        if (q.P && q.s < s)
            l = q;
    } if (!k?.cr || Math.abs(k.s - s) > this.sr * .008)
        return 0; return l && s - l.s < this.sr * .12 ? l.P : this.Pm ? Math.min(this.Pm * 1.08, this.sr / 130) : 0; }
    grain(P, s) { const W = Math.round(this.sr * .0065), st = P / this.R, h = st, F = this.F, top = (a, b) => { let m = 0, w = (a + b) / 2; for (let u = a; u <= b; u += 2) {
        const q = Math.abs(this.at(u - 4) + this.at(u) + this.at(u + 4));
        if (q > m) {
            m = q;
            w = u;
        }
    } return w; }, c1 = top(s - W, s), c2 = top(s, s + W), k = c2 - c1 > 8 ? (s - c1) / (c2 - c1) : .5, sg = (this.at(c1) >= 0) === (this.at(c2) >= 0) ? 1 : -1, i0 = Math.ceil(this.p - h), n = Math.floor(this.p + h) - i0 + 1, G = this.gr || (this.gr = new Float32Array(2048)); let e = 1e-9, w0 = 1e-9, e0 = 1e-9; for (let i = 0; i < n; i++) {
        const d = i + i0 - this.p, w = .5 + .5 * Math.cos(Math.PI * d / h), v = (1 - k) * this.at(c1 + d * F) + sg * k * this.at(c2 + d * F);
        G[i] = w * v;
        e += w * v * v;
        w0 += w;
    } for (let u = -W; u <= W; u += 3) {
        const v = this.at(s + u);
        e0 += v * v;
    } const g = Math.min(1.5, Math.sqrt(e0 / (2 * W / 3 + 1) / (e / w0))); for (let i = 0; i < n; i++)
        this.y[(i + i0) & K] += g * G[i]; this.p += st; this.nc = (this.nc || 0) + 1; }
    look(s) { const T = this.tk, g = this.sr * .016; let a = null, b = null; for (const q of T)
        if (q.P) {
            if (q.s <= s)
                a = q;
            else {
                b = q;
                break;
            }
        } if (a && s - a.s > g)
        a = null; if (b && b.s - s > g)
        b = null; if (!a && !b)
        return 0; if (a && b && Math.abs(Math.log2(a.P / b.P)) < .3)
        return a.P + (b.P - a.P) * (s - a.s) / (b.s - a.s || 1); return !b || a && s - a.s < b.s - s ? a.P : b.P; }
    peak(s, P) { let b = 0, w = s; for (let u = -P / 2; u <= P / 2; u += 2) {
        let q = 0;
        for (let i = -3; i <= 3; i++)
            q += this.at(s + u + i * 4);
        if (q > b) {
            b = q;
            w = s + u;
        }
    } return w; }
    next(c, P, d) { const x = this.x, o = Math.round(c), h = Math.round(P * .55), z = Math.round(P * .14), A = Math.round(o + d * P), f = (g, S) => { let q = 0, e = 1e-9; for (let i = -h; i <= h; i += S) {
        const v = x[(g + i) & K];
        q += x[(o + i) & K] * v;
        e += v * v;
    } return q / Math.sqrt(e); }; let b = -1e9, w = A; for (let g = A - z; g <= A + z; g += 3) {
        const q = f(g, 6);
        if (q > b) {
            b = q;
            w = g;
        }
    } b = -1e9; const k = w; for (let g = k - 3; g <= k + 3; g++) {
        const q = f(g, 3);
        if (q > b) {
            b = q;
            w = g;
        }
    } const l = f(w - 1, 3), r = f(w + 1, 3), t = l - 2 * b + r; return w + (t < 0 ? Math.max(-.5, Math.min(.5, .5 * (l - r) / t)) : 0); }
    at(q) { const i = Math.floor(q), f = q - i, x = this.x, a = x[(i - 1) & K], b = x[i & K], c = x[(i + 1) & K], d = x[(i + 2) & K]; return b + .5 * f * (c - a + f * (2 * a - 5 * b + 4 * c - d + f * (3 * (b - c) + d - a))); }
    run(a, o) {
        const n = o.length, sr = this.sr;
        for (let i = 0; i < n; i++)
            this.x[(this.t + i) & K] = a ? a[i] : 0;
        this.t += n;
        if ((this.h = (this.h || 0) + n) >= 192) {
            this.h = 0;
            this.pitch();
        }
        if (!this.on && !this.m) {
            for (let i = 0; i < n; i++)
                o[i] = this.x[(this.t - n + i) & K];
            this.p = this.t;
            return this.eq(o);
        }
        const end = this.t + this.D;
        if (this.p < this.t - n)
            this.p = this.t;
        const k = .06;
        this.R += ((this.R1 || 1) - this.R) * k;
        this.F += ((this.F1 || 1) - this.F) * k;
        while (this.p < end) {
            const s = this.p - this.L, p0 = this.look(s), cr = p0 ? 0 : this.rough(s);
            if (cr) {
                this.c = 0;
                this.grain(cr, s);
                continue;
            }
            const v = p0 > 0, P = v ? p0 : sr * .005, F = v ? this.F : 1, R = v ? this.R * (this.flat && this.Pm ? Math.min(1.2, Math.max(.84, (P / this.Pm) ** this.flat)) : 1) * (this.Pm && P > this.Pm * 1.25 ? Math.min(1.25, (P / this.Pm / 1.25) ** .6) : 1) : 1;
            let c = s;
            if (v) {
                if (!this.c || Math.abs(this.c - s) > P * 3)
                    c = this.peak(s, P);
                else {
                    c = this.c;
                    while (c < s - P / 2)
                        c = this.next(c, P, 1);
                    while (c > s + P / 2)
                        c = this.next(c, P, -1);
                }
            }
            this.c = v ? c : 0;
            const st = P / R, h = v ? Math.max(P / F, st) : P, g = v ? st / h * (F > 1 ? 1.05 : 1) : 1, i0 = Math.ceil(this.p - h), i1 = Math.floor(this.p + h);
            for (let i = i0; i <= i1; i++) {
                const d = i - this.p;
                this.y[i & K] += g * (.5 + .5 * Math.cos(Math.PI * d / h)) * this.at(c + d * F);
            }
            this.p += st;
        }
        const z = this.t - n - this.D;
        for (let i = 0; i < n; i++) {
            const j = (z + i) & K;
            this.m = Math.min(1, Math.max(0, this.m + (this.on ? 1 : -1) / (sr * .04)));
            const w = Math.sin(this.m * Math.PI / 2) ** 2;
            o[i] = this.y[j] * w + this.x[(this.t - n + i) & K] * (1 - w);
            this.y[j] = 0;
        }
        this.eq(o);
    }
    only(a, n) { for (let i = 0; i < n; i++)
        this.x[(this.t + i) & K] = a ? a[i] : 0; this.t += n; this.p = this.t; this.c = 0; if ((this.h = (this.h || 0) + n) >= 192) {
        this.h = 0;
        this.pitch();
    } }
    eq(o) { this.q.forEach(([b0, b1, b2, a1, a2], k) => { let [x1, x2, y1, y2] = this.z.subarray(k * 4, k * 4 + 4); for (let i = 0; i < o.length; i++) {
        const x = o[i], y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
        x2 = x1;
        x1 = x;
        y2 = y1;
        y1 = y;
        o[i] = y;
    } this.z.set([x1, x2, y1, y2], k * 4); }); }
}
export const NV = [{ mid: 245, k: 1.35, br: 0 }, { mid: 325, k: 1.2, br: 0 }, { s: 0, mid: 232, k: 1.45, br: .5 }, { s: 0, mid: 222, k: 1.5, br: 1 }];
const SINC = (() => { const T = {}; return (r, z) => T[r + '/' + z] ||= (() => { const W = Math.ceil(16 * Math.max(1, r)), c = z / Math.max(1, r), P = 128, A = []; for (let p = 0; p <= P; p++) {
    const a = new Float32Array(2 * W);
    let s = 0;
    for (let i = 0; i < 2 * W; i++) {
        const d = i - W + 1 - p / P, u = Math.PI * d * c;
        a[i] = (Math.abs(u) < 1e-6 ? 1 : Math.sin(u) / u) * (Math.abs(d) < W ? .5 + .5 * Math.cos(Math.PI * d / W) : 0);
        s += a[i];
    }
    for (let i = 0; i < 2 * W; i++)
        a[i] /= s;
    A.push(a);
} return { W, P, A }; })(); })();
export const CONS = { on: 1, d: .0815, a: .75, g: 1.15 };
const hp = (sr, f) => { const w = 2 * Math.PI * f / sr, c = Math.cos(w), a = Math.sin(w) / 1.414, k = 1 + a; return [(1 + c) / 2 / k, -(1 + c) / k, (1 + c) / 2 / k, -2 * c / k, (1 - a) / k]; };
export class NewVoice {
    constructor(sr, v, wasm) { this.sr = sr; this.v = v; this.r = sr / 24000; this.e = new WebAssembly.Instance(new WebAssembly.Module(wasm), { env: { m_sin: Math.sin, m_cos: Math.cos, m_exp: Math.exp, m_log: Math.log } }).exports; this.q = []; this.ok = this.on = false; this.w = 0; this.spk = 0; this.lm = Math.log2(230); this.n = 20; this.gi = 1; this.go = 1; this.dn = SINC(this.r, .94); this.up = SINC(1 / this.r, .94); }
    weights(h) { this.h = h; this.i = 0; this.p = this.e.weights(h.length); this.m = new Float32Array(this.e.memory.buffer, this.p, h.length); }
    fill() { const h = this.h, n = Math.min(h.length, this.i + 48000), m = this.m; for (let i = this.i; i < n; i++) {
        const v = h[i], x = v >> 10 & 31, a = v & 1023, y = x ? 2 ** (x - 25) * (1024 + a) : a * 2 ** -24;
        m[i] = v >> 15 ? -y : y;
    } this.i = n; if (n === h.length) {
        this.h = null;
        this.ok = !!this.e.init();
        this.io = new Float32Array(this.e.memory.buffer, this.e.io.value, 256);
    } }
    tune() { const e = this.e, c = NV[this.spk]; e.setup(c.s ?? this.spk, .7); e.breath?.(c.br || 0); }
    start() { const e = this.e; e.reset(); this.tune(); this.base = this.v.t; this.di = 0; this.f = -1; this.todo = 0; this.ds = null; this.un = this.od = 0; this.O = new Float32Array(8192); this.ow = 0; this.pos = null; this.on = true; }
    hz(s) { const v = this.v, d = this.sr * .004; let a = v.look(s); if (!a)
        return v.rough(s); const b = v.look(s - d), c = v.look(s + d), l = Math.log2(a); let q = l * 2, w = 2; for (const u of [b, c])
        if (u && Math.abs(Math.log2(u) - l) < .2) {
            q += Math.log2(u);
            w++;
        } return 2 ** (q / w); }
    tone(s) { const P = this.hz(s); if (!P) {
        if (++this.un > 3)
            this.ds = null;
        return 0;
    } this.un = 0; const l = Math.log2(this.sr / P), c = NV[this.spk]; let d = 12 * (l - this.lm); if (Math.abs(d) < 10) {
        this.n = Math.min(900, this.n + 1);
        this.lm += (l - this.lm) / this.n;
    } if (this.ds != null) {
        if (Math.abs(d - this.ds) > 5 && this.od < 3) {
            this.od++;
            d = this.ds;
        }
        else {
            this.od = 0;
            d = this.ds += (d - this.ds) * .5;
        }
    }
    else {
        this.ds = d;
        this.od = 0;
    } return c.mid * 2 ** (Math.max(-9, Math.min(11, c.k * d)) / 12); }
    part() { const e = this.e, t = this.todo++; if (t === 0) {
        const k = this.f - 2, s = this.base + (k + .5) * 256 * this.r, nx = this.tone(s + 256 * this.r);
        if (k < 0) {
            this.nx = nx;
            this.todo = -1;
            return;
        }
        e.head(this.nx, nx);
        this.nx = nx;
    }
    else if (t < 10)
        e.blk(t - 1);
    else {
        e.last();
        e.synth();
        const O = this.O;
        for (let i = 0; i < 256; i++)
            O[(this.ow + i) & 8191] = this.io[i] * this.go;
        this.ow += 256;
        this.todo = -1;
    } }
    run(o) {
        const n = o.length, v = this.v, x = v.x, { W, P, A } = this.dn, r = this.r;
        if (this.todo > 0) {
            const m = Math.ceil(11 * n / (256 * r));
            for (let i = 0; i < m && this.todo > 0; i++)
                this.part();
        }
        for (;;) {
            const p = this.base + (this.f + 1) * 256 * r + this.di * r, i0 = Math.floor(p);
            if (i0 + W >= v.t)
                break;
            const a = A[Math.round((p - i0) * P)];
            let s = 0;
            for (let i = 0; i < 2 * W; i++)
                s += a[i] * x[(i0 - W + 1 + i) & K];
            this.B ||= new Float32Array(256);
            this.B[this.di++] = s * this.gi;
            if (this.di === 256) {
                while (this.todo > 0)
                    this.part();
                this.io.set(this.B);
                this.e.feed();
                this.di = 0;
                this.f++;
                this.todo = 0;
                this.part();
            }
        }
        const U = this.up;
        if (this.pos === null) {
            if (this.ow < 256) {
                o.fill(0);
                return false;
            }
            this.pos = -(U.W + 2 * Math.ceil(n / r));
        }
        for (let i = 0; i < n; i++) {
            const i0 = Math.floor(this.pos), a = U.A[Math.round((this.pos - i0) * U.P)];
            let s = 0;
            for (let j = 0; j < 2 * U.W; j++) {
                const q = i0 - U.W + 1 + j;
                if (q >= 0 && q < this.ow)
                    s += a[j] * this.O[q & 8191];
            }
            if (i0 + U.W >= this.ow)
                this.late = (this.late || 0) + 1;
            o[i] = s;
            this.pos += 1 / r;
        }
        if (CONS.on)
            this.cons(o);
        return this.pos > 1024;
    }
    cons(o) { const v = this.v, x = v.x, n = o.length, sr = this.sr, D = Math.round(sr * CONS.d), t0 = v.t - n - D, C = this.cq ||= hp(sr, 700), z = this.cz ||= new Float32Array(4), up = 1 - Math.exp(-1 / (sr * .003)), dn = 1 - Math.exp(-1 / (sr * .006)); for (let h = 0; h < n; h += 64) {
        const s = t0 + h + 32, w = v.look(s + sr * .004) || v.look(s - sr * .004) || v.rough(s) ? 0 : 1, e = Math.min(n, h + 64);
        for (let i = h; i < e; i++) {
            this.cu = (this.cu || 0) + (w - (this.cu || 0)) * (w ? up : dn);
            const a = x[(t0 + i) & K], b = C[0] * a + C[1] * z[0] + C[2] * z[1] - C[3] * z[2] - C[4] * z[3];
            z[1] = z[0];
            z[0] = a;
            z[3] = z[2];
            z[2] = b;
            o[i] = o[i] * (1 - CONS.a * this.cu) + b * CONS.g * this.cu;
        }
    } }
}
if (globalThis.registerProcessor)
    registerProcessor('voice', class extends AudioWorkletProcessor {
        constructor(o) { super(); this.l = new Voice(sampleRate, o.processorOptions || {}); this.d = o.processorOptions || {}; this.w = 0; this.port.onmessage = e => this.msg(e.data); }
        msg(d) { if (d.wport) {
            this.W?.p.close();
            this.W = d.wport ? { p: d.wport, r: new Float32Array(32768), i: 0, o: 0, go: 0, J: Math.round(sampleRate * .09), x: 0, a: new Float32Array(512), n: 0, k: 0, miss: 0 } : null;
            d.wport.onmessage = e => { const W = this.W, a = e.data; if (!W)
                return; for (let i = 0; i < a.length; i++)
                W.r[(W.i + i) & 32767] = a[i]; W.i += a.length; };
            return;
        } if (d.wend) {
            this.W?.p.close();
            this.W = null;
            this.slow = 1;
            this.w = 0;
            return;
        } if (d.wasm) {
            try {
                this.nv = new NewVoice(sampleRate, this.l, d.wasm);
                if (d.lm) {
                    this.nv.lm = d.lm;
                    this.nv.n = 300;
                }
                this.nv.gi = d.gi ?? 1;
                this.nv.go = d.go ?? 1;
                this.nv.weights(d.w);
            }
            catch (e) {
                this.nv = null;
                this.port.postMessage({ nverr: String(e.message || e) });
            }
            return;
        } this.d = d; this.l.set(d); }
        back(a, b) {
            const W = this.W, n = b.length;
            for (let i = 0; i < n; i++)
                W.a[W.n + i] = a ? a[i] : 0;
            if ((W.n += n) >= 512) {
                const c = W.a;
                W.a = new Float32Array(512);
                W.n = 0;
                W.p.postMessage(c, [c.buffer]);
            }
            const have = W.i - W.o;
            if (!W.go) {
                b.fill(0);
                if (have >= W.J)
                    W.go = 1;
                return !!W.x;
            }
            if (have < n) {
                W.go = 0;
                W.miss++;
                W.J = Math.min(sampleRate * .3, W.J * 1.35) | 0;
                this.port.postMessage({ miss: W.miss, buf: W.J / sampleRate });
                for (let i = 0; i < n; i++)
                    b[i] = i < have ? W.r[(W.o + i) & 32767] * (1 - i / have) : 0;
                W.o += Math.max(0, have);
                return true;
            }
            if (have > W.J + sampleRate * .15)
                W.o = W.i - W.J;
            for (let i = 0; i < n; i++)
                b[i] = W.r[(W.o + i) & 32767];
            W.o += n;
            W.x = 1;
            return true;
        }
        process(I, O) {
            const a = I[0]?.[0], o = O[0][0], l = this.l, v = this.slow ? null : this.nv, T = Date.now();
            if (v?.h) {
                v.fill();
                if (v.ok)
                    this.port.postMessage({ nv: 1 });
            }
            const W = this.W && this.d.nv !== undefined ? this.W : null;
            if (W) {
                const n = o.length, b = this.b ||= new Float32Array(n), up = this.back(a, b);
                if (W.k >= 1)
                    l.only(a, n);
                else {
                    const g = v?.on && this.w >= 1;
                    if (g) {
                        l.only(a, n);
                        v.run(o);
                    }
                    else
                        l.run(a, o);
                }
                for (let i = 0; i < n; i++) {
                    if (up)
                        W.k = Math.min(1, W.k + 1 / (sampleRate * .03));
                    const w = Math.sin(W.k * Math.PI / 2) ** 2;
                    o[i] = W.k >= 1 ? b[i] : o[i] * (1 - w) + b[i] * w;
                }
                if (W.k >= 1) {
                    if (v)
                        v.on = false;
                    this.w = 0;
                    if (!W.said) {
                        W.said = 1;
                        this.port.postMessage({ back: 1 });
                    }
                }
                for (const c of O[0].slice(1))
                    c.set(o);
                return true;
            }
            const want = v?.ok && this.d.nv !== undefined;
            if (want && (!v.on || v.spk !== this.d.nv)) {
                if (!v.on) {
                    v.spk = this.d.nv;
                    v.start();
                }
                else {
                    v.spk = this.d.nv;
                    v.tune();
                }
            }
            if (!want && this.w <= 0) {
                if (v)
                    v.on = false;
                l.run(a, o);
            }
            else {
                const g = want && this.w >= 1;
                if (g)
                    l.only(a, o.length);
                else
                    l.run(a, o);
                const b = this.b ||= new Float32Array(o.length), up = v.run(b), s = (want && up ? 1 : want ? 0 : -1) / (sampleRate * .03);
                if (g) {
                    o.set(b);
                    if (!this.said) {
                        this.said = 1;
                        this.port.postMessage({ now: 1 });
                    }
                }
                else
                    for (let i = 0; i < o.length; i++) {
                        this.w = Math.min(1, Math.max(0, this.w + s));
                        const w = Math.sin(this.w * Math.PI / 2) ** 2;
                        o[i] = o[i] * (1 - w) + b[i] * w;
                    }
                if (((this.c = (this.c || 0) + 1) & 4095) === 0 && v.n > 200)
                    this.port.postMessage({ lm: v.lm, late: v.late || 0 });
            }
            if (v?.on && this.w >= 1) {
                this.tt = (this.tt || 0) + Date.now() - T;
                if ((this.tn = (this.tn || 0) + 1) === 1024) {
                    const q = this.tt / (1024 * o.length / sampleRate * 1000);
                    this.port.postMessage({ load: q });
                    this.tn = this.tt = 0;
                    if (q > .6)
                        this.port.postMessage({ slow: 1 });
                }
            }
            for (const c of O[0].slice(1))
                c.set(o);
            return true;
        }
    });
