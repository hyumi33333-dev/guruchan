const db = v => 10 ** (v / 20), cl = (v, a, b) => Math.min(b, Math.max(a, v));
export class Level {
    constructor(sr, start = -42, cap = 38) {
        this.C = cap;
        this.sr = sr;
        this.B = Math.round(sr / 100);
        this.D = Math.round(sr * .03);
        this.buf = new Float32Array(4096);
        this.i = 0;
        this.L = cl(start, -62, -12);
        this.N = null;
        this.q = 0;
        this.n = 0;
        this.hold = 0;
        this.up = db(cl(Level.T - this.L, -8, this.C));
        this.gate = db(-14);
        this.env = 0;
        this.pk = 0;
        this.talk = 0;
        this.z = [0, 0, 0, 0];
        this.said = 0;
        const w = 2 * Math.PI * 95 / sr, a = Math.sin(w) / 1.414, c = Math.cos(w), k = 1 + a;
        this.f = [(1 + c) / 2 / k, -(1 + c) / k, (1 + c) / 2 / k, -2 * c / k, (1 - a) / k];
    }
    block() {
        const e = 10 * Math.log10(this.q / this.n + 1e-10);
        this.q = this.n = 0;
        if (e < -92) {
            this.hold--;
            return;
        }
        this.es = this.es == null ? e : this.es + (e - this.es) * .3;
        this.N = this.N == null ? Math.min(e, -50) : this.es < this.N ? this.N + (this.es - this.N) * .2 : Math.min(-34, this.N + .012);
        const h = this.h ||= [];
        h.push(this.es);
        if (h.length > 90)
            h.shift();
        if (h.length === 90) {
            const lo = Math.min(...h);
            if (lo > this.N)
                this.N = Math.min(-34, this.N + (lo - this.N) * .04);
        }
        if (e > Math.max(this.N + 9, -74)) {
            this.hold = 28;
            this.said++;
            if (e > this.L)
                this.L += (e - this.L) * (this.said < 60 && e > this.L + 6 ? .6 : .12);
            else if (e > this.L - 14)
                this.L += (e - this.L) * .007;
            else
                this.L -= .02;
        }
        else
            this.hold--;
    }
    run(x, y, t) {
        const [b0, b1, b2, a1, a2] = this.f, z = this.z, sr = this.sr, ga = 1 - Math.exp(-1 / (sr * .006)), gr = 1 - Math.exp(-1 / (sr * .16)), ua = 1 - Math.exp(-1 / (sr * .08)), ur = 1 - Math.exp(-1 / (sr * .7)), uf = 1 - Math.exp(-1 / (sr * .005)), ea = 1 - Math.exp(-1 / (sr * .009)), er = 1 - Math.exp(-1 / (sr * .16)), ta = 1 - Math.exp(-1 / (sr * .07)), tr = 1 - Math.exp(-1 / (sr * .45));
        let want = db(cl(Level.T - this.L, -8, this.C));
        for (let k = 0; k < y.length; k++) {
            const u = x ? x[k] : 0, v = b0 * u + b1 * z[0] + b2 * z[1] - a1 * z[2] - a2 * z[3];
            z[1] = z[0];
            z[0] = u;
            z[3] = z[2];
            z[2] = v;
            this.q += v * v;
            if (++this.n >= this.B) {
                this.block();
                want = db(cl(Level.T - this.L, -8, this.C));
            }
            const s = this.buf[(this.i - this.D) & 4095];
            this.buf[this.i & 4095] = v;
            this.i++;
            const on = this.hold > 0, g = on ? 1 : db(-14);
            this.gate += (g - this.gate) * (g > this.gate ? ga : gr);
            this.up += (want - this.up) * (want < this.up * .6 ? uf : want < this.up ? ua : ur);
            this.talk += ((on ? 1 : 0) - this.talk) * (on ? ta : tr);
            if (t)
                t[k] = this.talk;
            const m = Math.abs(v) * this.up * this.gate;
            this.pk = m > this.pk ? m : this.pk + (m - this.pk) * er;
            this.env += (this.pk - this.env) * ea;
            const over = this.env / Level.H, c = over > 1 ? Math.min(over ** -.6, 2.2 / over) : 1;
            y[k] = s * this.up * this.gate * c * Level.M;
        }
    }
}
export class Denoise {
    constructor(bytes) {
        let w;
        const im = { a: { a: n => { const k = n - w.c.buffer.byteLength; try {
                    if (k > 0)
                        w.c.grow(k + 65535 >>> 16);
                    return 1;
                }
                catch (e) {
                    return 0;
                } }, b: (d, s, n) => { new Uint8Array(w.c.buffer).copyWithin(d, s, s + n); } } };
        w = this.w = new WebAssembly.Instance(new WebAssembly.Module(bytes), im).exports;
        w.d();
        this.s = w.f(0);
        this.p = w.g(1920);
        this.i = new Float32Array(480);
        this.o = new Float32Array(480);
        this.k = 0;
        this.g = 10;
    }
    run(x, y) { for (let j = 0; j < y.length; j++) {
        y[j] = this.o[this.k];
        this.i[this.k] = x ? x[j] : 0;
        if (++this.k === 480) {
            this.k = 0;
            const h = new Float32Array(this.w.c.buffer, this.p, 480);
            let m = 0;
            for (const v of this.i)
                m = Math.max(m, Math.abs(v));
            const g = this.g = Math.min(this.g * 1.002, 10, .8 / (m + 1e-6)), z = this.z || g;
            this.z = g;
            for (let q = 0; q < 480; q++)
                h[q] = this.i[q] * g * 32768;
            this.w.j(this.s, this.p, this.p);
            this.out = new Float32Array(this.w.c.buffer, this.p, 480);
            for (let q = 0; q < 480; q++)
                this.o[q] = this.out[q] / 32768 / (z + (g - z) * q / 480);
        }
    } }
}
Level.T = -15;
Level.H = .36;
Level.M = 1.65;
export class Limit {
    constructor(sr) { this.k = 1 - Math.exp(-128 / (sr * .12)); this.g = 1; this.p = 1; this.b = []; }
    run(I, O) { const n = O[0].length; let m = 0; for (const c of I)
        for (const v of c)
            m = Math.max(m, Math.abs(v)); const t = m > .84 ? .84 / m : 1, e = Math.min(t, this.p, this.g + (1 - this.g) * this.k), s = this.g; O.forEach((o, c) => { const d = this.b[c]; if (d)
        for (let i = 0; i < n; i++)
            o[i] = d[i] * (s + (e - s) * (i + 1) / n); this.b[c] = Float32Array.from(I[c] || I[0] || new Float32Array(n)); }); this.g = e; this.p = t; }
}
if (globalThis.registerProcessor) {
    registerProcessor('level', class extends AudioWorkletProcessor {
        constructor(o) { super(); const p = o.processorOptions || {}; this.l = new Level(sampleRate, p.start, p.wasm ? 48 : 38); this.c = 0; try {
            if (p.wasm)
                this.d = new Denoise(p.wasm);
            this.port.postMessage({ dn: !!this.d, sr: sampleRate });
        }
        catch (e) {
            this.port.postMessage({ err: String(e?.message || e) });
        } }
        process(I, O) { let x = I[0]?.[0]; if (this.d) {
            const u = this.u ||= new Float32Array(O[0][0].length);
            this.d.run(x, u);
            x = u;
        } this.l.run(x, O[0][0], O[1][0]); if (++this.c % 750 === 0 && this.l.said > 100)
            this.port.postMessage(Math.round(this.l.L)); return true; }
    });
    registerProcessor('limit', class extends AudioWorkletProcessor {
        constructor() { super(); this.l = new Limit(sampleRate); }
        process(I, O) { this.l.run(I[0] || [], O[0]); return true; }
    });
}
