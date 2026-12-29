const db = v => 10 ** (v / 20), PI = Math.PI;
const bq = (sr, t, f, g, Q) => { const A = 10 ** (g / 40), w = 2 * PI * f / sr, c = Math.cos(w), s = Math.sin(w), al = s / 2 / Q; let b0, b1, b2, a0, a1, a2; if (t === 'hp') {
    b0 = (1 + c) / 2;
    b1 = -(1 + c);
    b2 = b0;
    a0 = 1 + al;
    a1 = -2 * c;
    a2 = 1 - al;
}
else if (t === 'bp') {
    b0 = al;
    b1 = 0;
    b2 = -al;
    a0 = 1 + al;
    a1 = -2 * c;
    a2 = 1 - al;
}
else if (t === 'pk') {
    b0 = 1 + al * A;
    b1 = -2 * c;
    b2 = 1 - al * A;
    a0 = 1 + al / A;
    a1 = b1;
    a2 = 1 - al / A;
}
else {
    const q = 2 * Math.sqrt(A) * al;
    b0 = A * (A + 1 + (A - 1) * c + q);
    b1 = -2 * A * (A - 1 + (A + 1) * c);
    b2 = A * (A + 1 + (A - 1) * c - q);
    a0 = A + 1 - (A - 1) * c + q;
    a1 = 2 * (A - 1 - (A + 1) * c);
    a2 = A + 1 - (A - 1) * c - q;
} b0 /= a0; b1 /= a0; b2 /= a0; a1 /= a0; a2 /= a0; let z1 = 0, z2 = 0; return x => { const y = b0 * x + z1; z1 = b1 * x - a1 * y + z2; z2 = b2 * x - a2 * y; return y; }; };
const env = (sr, a, r) => { const ka = 1 - Math.exp(-1 / (sr * a)), kr = 1 - Math.exp(-1 / (sr * r)); let e = 0; return v => { e += (v - e) * (v > e ? ka : kr); return e; }; };
export class Polish {
    constructor(sr, o = {}) {
        this.sr = sr;
        const v = this.v = o.amt === 2 ? 1 : 0;
        const F = (...a) => bq(sr, ...a);
        this.lo = [F('hp', 105, 0, .707), F('pk', 260, -1.8, .9), F('pk', 520, v ? -2.6 : -1.2, 1.1)];
        this.sH = F('hp', 5200, 0, .8);
        this.sB = F('bp', 1200, 0, .5);
        this.eH = env(sr, .0012, .045);
        this.eB = env(sr, .010, .12);
        this.gS = 1;
        {
            const a = 1 - Math.exp(-2 * PI * 4300 / sr);
            let l = 0;
            this.sX = x => { l += (x - l) * a; return x - l; };
        }
        this.kB = F('bp', 3100, 0, .9);
        this.eK = env(sr, .006, .09);
        this.eA = env(sr, .010, .12);
        this.gK = 1;
        this.eC = env(sr, .012, .16);
        this.gC = 1;
        this.hi = [F('pk', v ? 2900 : 2400, v ? 2.8 : 1, .7), F('sh', 9500, v ? 2.4 : 1.6, .707)];
        this.D = Math.round(sr * .003);
        this.d = new Float32Array(1024);
        this.i = 0;
        this.rl = [.0113, .0171, .0237, .0297].map(t => ({ b: new Float32Array(Math.round(sr * t)), i: 0, l: 0 }));
        this.rh = F('hp', 380, 0, .707);
        this.set({ on: 1, ...o });
        this.m = this.on;
        this.qi = this.qo = 1e-4;
        this.mk = 1;
        this.mg = 1;
    }
    set(o) { if ('on' in o)
        this.on = o.on ? 1 : 0; if ('wet' in o)
        this.wet = o.wet; this.wet ??= this.v ? .11 : .05; }
    run(X, Y) {
        const sr = this.sr, v2 = this.v, km = 1 / (sr * .03);
        for (let n = 0; n < Y.length; n++) {
            const x0 = X ? X[n] : 0;
            let x = x0;
            for (const f of this.lo)
                x = f(x);
            const h = this.sH(x), eh = this.eH(Math.abs(h)), eb = this.eB(Math.abs(this.sB(x))), k = this.kB(x), ek = this.eK(Math.abs(k)), ea = this.eA(Math.abs(x));
            const lim = Math.max(.007, (v2 ? .10 : .17) * eb), ts = eh > lim ? Math.max(v2 ? .12 : .22, (lim / eh) ** .9) : 1;
            this.gS += (ts - this.gS) * (ts < this.gS ? .02 : .0009);
            const lk = Math.max(.02, .42 * ea), tk = ek > lk ? Math.max(.6, (lk / ek) ** .6) : 1;
            this.gK += (tk - this.gK) * (tk < this.gK ? .006 : .0006);
            const ec = this.eC(Math.abs(x)), T = this.v ? .05 : .085, tc = ec > T ? (T / ec) ** (this.v ? .6 : .45) : 1;
            this.gC += (tc - this.gC) * .004;
            const w = this.d, i = this.i++;
            w[i & 1023] = x - this.sX(x) * (1 - this.gS) - k * (1 - this.gK);
            let y = w[(i - this.D) & 1023] * this.gC * (this.v ? 1.7 : 1.32) * this.mg;
            for (const f of this.hi)
                y = f(y);
            const r = this.rl, o = r.map(q => q.l += (q.b[q.i] - q.l) * .42), s = (o[0] + o[1] + o[2] + o[3]) * .5, u = this.rh(y);
            for (let j = 0; j < 4; j++) {
                const q = r[j];
                q.b[q.i] = u * .5 + (o[j] - s) * .66;
                if (++q.i === q.b.length)
                    q.i = 0;
            }
            y += (o[0] - o[1] + o[2] - o[3]) * this.wet * 2;
            if (ea > .02) {
                const c = 1 / (sr * 1.2);
                this.qi += (x0 * x0 - this.qi) * c;
                const yo = y / this.mg;
                this.qo += (yo * yo - this.qo) * c;
                this.mk = Math.min(1.9, Math.max(.8, Math.sqrt(this.qi / (this.qo + 1e-9))));
            }
            this.mg += (this.mk - this.mg) / (sr * .3);
            this.m = Math.min(1, Math.max(0, this.m + (this.on ? km : -km)));
            Y[n] = y * this.m + x0 * (1 - this.m);
        }
    }
}
if (globalThis.registerProcessor)
    registerProcessor('polish', class extends AudioWorkletProcessor {
        constructor(o) { super(); this.go(o.processorOptions?.amt || 0); this.f = 1; this.port.onmessage = e => this.go(e.data.amt); }
        go(n) { if (n === this.n)
            return; this.n = n; this.o = this.l; this.l = n ? new Polish(sampleRate, { amt: n }) : null; this.f = 0; }
        process(I, O) { const x = I[0]?.[0], y = O[0][0], N = y.length; if (this.l)
            this.l.run(x, y);
        else if (x)
            y.set(x);
        else
            y.fill(0); if (this.f < 1) {
            const u = this.u ||= new Float32Array(N);
            if (this.o)
                this.o.run(x, u);
            else if (x)
                u.set(x);
            else
                u.fill(0);
            for (let i = 0; i < N; i++) {
                this.f = Math.min(1, this.f + 1 / (sampleRate * .06));
                y[i] = u[i] + (y[i] - u[i]) * this.f;
            }
            if (this.f === 1)
                this.o = null;
        } return true; }
    });
