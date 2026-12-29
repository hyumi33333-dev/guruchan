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
    eq(o) { this.q.forEach(([b0, b1, b2, a1, a2], k) => { let [x1, x2, y1, y2] = this.z.subarray(k * 4, k * 4 + 4); for (let i = 0; i < o.length; i++) {
        const x = o[i], y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
        x2 = x1;
        x1 = x;
        y2 = y1;
        y1 = y;
        o[i] = y;
    } this.z.set([x1, x2, y1, y2], k * 4); }); }
}
if (globalThis.registerProcessor)
    registerProcessor('voice', class extends AudioWorkletProcessor {
        constructor(o) { super(); this.l = new Voice(sampleRate, o.processorOptions || {}); this.port.onmessage = e => this.l.set(e.data); }
        process(I, O) { this.l.run(I[0]?.[0], O[0][0]); for (const c of O[0].slice(1))
            c.set(O[0][0]); return true; }
    });
