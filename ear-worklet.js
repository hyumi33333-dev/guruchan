const H = 160, W = 400, NF = 512, NB = 24, NC = 12, SR = 16000;
const mel = f => 1127 * Math.log(1 + f / 700), HAM = Float32Array.from({ length: W }, (_, i) => .54 - .46 * Math.cos(2 * Math.PI * i / (W - 1)));
const FB = (() => { const a = mel(100), b = mel(7000), p = Array.from({ length: NB + 2 }, (_, i) => 700 * (Math.exp((a + (b - a) * i / (NB + 1)) / 1127) - 1) / SR * NF); return Array.from({ length: NB }, (_, i) => { const w = []; for (let k = Math.ceil(p[i]); k <= p[i + 2]; k++)
    w.push([k, k < p[i + 1] ? (k - p[i]) / (p[i + 1] - p[i]) : (p[i + 2] - k) / (p[i + 2] - p[i + 1])]); return w; }); })();
function fft(re, im) { const n = re.length; for (let i = 1, j = 0; i < n; i++) {
    let b = n >> 1;
    for (; j & b; b >>= 1)
        j ^= b;
    j ^= b;
    if (i < j) {
        [re[i], re[j]] = [re[j], re[i]];
    }
} for (let l = 2; l <= n; l <<= 1) {
    const a = -2 * Math.PI / l;
    for (let i = 0; i < n; i += l)
        for (let k = 0; k < l / 2; k++) {
            const c = Math.cos(a * k), s = Math.sin(a * k), u = i + k, v = u + l / 2, x = re[v] * c - im[v] * s, y = re[v] * s + im[v] * c;
            re[v] = re[u] - x;
            im[v] = im[u] - y;
            re[u] += x;
            im[u] += y;
        }
} }
export class Ear {
    constructor(words = []) { this.w = words; this.all = words.flatMap(w => w.tpl.map(t => [w, t])); this.tpl = []; this.b = new Float32Array(W); this.n = 0; this.D = null; this.mean = null; this.noise = 1e9; this.seg = null; this.learn = false; this.rest = 0; this.quiet = 0; this.hist = []; }
    frame() { const re = new Float32Array(NF), im = new Float32Array(NF); let e = 0; for (let i = 0; i < W; i++) {
        const x = this.b[i] - .97 * (i ? this.b[i - 1] : 0);
        re[i] = x * HAM[i];
        e += this.b[i] * this.b[i];
    } fft(re, im); const L = FB.map(w => { let s = 1e-7; for (const [k, g] of w)
        s += g * (re[k] * re[k] + im[k] * im[k]); return Math.log(s); }), c = new Float32Array(NC); for (let q = 1; q <= NC; q++) {
        let s = 0;
        for (let i = 0; i < NB; i++)
            s += L[i] * Math.cos(Math.PI * q * (i + .5) / NB);
        c[q - 1] = s * Math.sqrt(2 / NB) * (1 + 6 * Math.sin(Math.PI * q / 22)) / 7;
    } return [c, 10 * Math.log10(e / W + 1e-9)]; }
    static dist(a, b) { let s = 0; for (let i = 0; i < NC * 2; i++) {
        const d = a[i] - b[i];
        s += d * d;
    } return Math.sqrt(s); }
    static dtw(A, B) { let P = null; for (const a of A) {
        const C = new Float32Array(B.length);
        B.forEach((b, j) => { const d = Ear.dist(a, b), v = !P ? (j ? C[j - 1] : 0) : Math.min(P[j], j ? C[j - 1] : 1e9, j ? P[j - 1] : 1e9); C[j] = v + d; });
        P = C;
    } return P[B.length - 1] / (A.length + B.length); }
    push(x) { const out = []; for (const v of x) {
        this.b.copyWithin(0, 0);
        this.q = this.q || new Float32Array(H);
        this.q[this.n++] = v;
        if (this.n < H)
            continue;
        this.n = 0;
        this.b.copyWithin(0, H);
        this.b.set(this.q, W - H);
        const r = this.step();
        if (r)
            out.push(r);
    } return out; }
    step() {
        const [c, db] = this.frame();
        if (db > -88)
            this.noise = Math.min(this.noise + .02, db);
        const sp = db > Math.max(this.noise + EAR.up, -62);
        if (sp) {
            if (!this.mean)
                this.mean = Float32Array.from(c);
            for (let i = 0; i < NC; i++)
                this.mean[i] += (c[i] - this.mean[i]) * .008;
        }
        this.sp = (this.sp || []);
        this.sp.push(sp ? 1 : 0);
        if (this.sp.length > 400)
            this.sp.shift();
        if (!this.mean)
            return;
        const m = this.mean, h = this.hist;
        h.push(c.map((v, i) => v - m[i]));
        if (h.length > 5)
            h.shift();
        if (h.length < 5)
            return;
        const f = new Float32Array(NC * 2);
        for (let i = 0; i < NC; i++) {
            f[i] = h[2][i];
            f[NC + i] = (h[4][i] - h[0][i] + .5 * (h[3][i] - h[1][i])) * .9;
        }
        this.rest--;
        if (this.learn) {
            if (sp) {
                (this.seg = this.seg || []).push(f);
                this.quiet = 0;
            }
            else if (this.seg && ++this.quiet > 30) {
                const s = this.seg.slice(0, -27);
                this.seg = null;
                if (s.length > 22 && s.length < 220) {
                    this.tpl.push(s);
                    if (this.tpl.length >= 3) {
                        const id = this.learn;
                        this.learn = false;
                        const d = [[0, 1], [0, 2], [1, 2]].map(([i, j]) => Ear.dtw(this.tpl[i], this.tpl[j])), md = d.reduce((a, b) => a + b) / 3;
                        if (Math.max(...d) > 2.9) {
                            const far = [d[0] + d[1], d[0] + d[2], d[1] + d[2]];
                            this.tpl.splice(far.indexOf(Math.max(...far)), 1);
                            this.learn = id;
                            return { mixed: true };
                        }
                        let thr = Math.min(Math.max(md * EAR.k, EAR.lo), EAR.hi), near = this.w.find(w => w.id !== id && Math.min(...w.tpl.flatMap(a => this.tpl.map(b => Ear.dtw(a, b)))) < EAR.near);
                        this.D = null;
                        this.rest = 60;
                        return { done: id, near: near?.id, tpl: this.tpl.map(t => t.map(v => Array.from(v, z => +z.toFixed(2)))), thr, d };
                    }
                    return { got: this.tpl.length };
                }
                return { again: true };
            }
            else if (this.seg)
                this.seg.push(f);
            return;
        }
        if (!this.all.length)
            return;
        this.D = this.D || this.all.map(([, t]) => [new Float32Array(t.length).fill(1e9), new Float32Array(t.length)]);
        let best = 1e9, who;
        const voiced = n => { let q = 0; for (let i = Math.max(0, this.sp.length - n); i < this.sp.length; i++)
            q += this.sp[i]; return q > n * .55; };
        this.all.forEach(([w, t], k) => { const [P, S] = this.D[k], C = new Float32Array(t.length), T = new Float32Array(t.length); for (let j = 0; j < t.length; j++) {
            const d = Ear.dist(f, t[j]);
            let v = P[j], n = S[j];
            if (!j) {
                if (v > 0) {
                    v = 0;
                    n = 0;
                }
            }
            else {
                if (P[j - 1] < v) {
                    v = P[j - 1];
                    n = S[j - 1];
                }
                if (C[j - 1] < v) {
                    v = C[j - 1];
                    n = T[j - 1] - 1;
                }
            }
            C[j] = v + d;
            T[j] = n + 1;
        } this.D[k] = [C, T]; const L = T[t.length - 1]; if (L > t.length * .55 && L < t.length * 1.8 && voiced(L)) {
            const v = C[t.length - 1] / (L + t.length) / w.thr;
            if (v < best) {
                best = v;
                who = w;
            }
        } });
        this.best = best;
        if (best < 1 && this.rest < 0) {
            this.rest = 120;
            return { hit: who.id, score: best };
        }
    }
}
export const EAR = { k: 1.12, lo: 2.4, hi: 2.6, near: 2.3, up: 12 };
if (globalThis.registerProcessor)
    registerProcessor('ear', class extends AudioWorkletProcessor {
        constructor() { super(); this.e = new Ear(); this.p = 0; this.a = 0; this.c = 0; this.port.onmessage = ({ data: d }) => { if (d.learn) {
            this.e = new Ear(d.words);
            this.e.learn = d.learn;
        }
        else if (d.words)
            this.e = new Ear(d.words); }; }
        process(I) { const x = I[0]?.[0]; if (!x)
            return true; const r = sampleRate / SR, o = []; for (const v of x) {
            this.a += v;
            this.c++;
            if (++this.p >= r) {
                this.p -= r;
                o.push(this.a / this.c);
                this.a = this.c = 0;
            }
        } for (const m of this.e.push(o))
            this.port.postMessage(m); return true; }
    });
