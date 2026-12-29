export class Gate {
    constructor(sr) { this.sr = sr; this.b = new Float32Array(32768); this.i = 0; this.on = 0; this.open = 1; this.g = 1; this.m = 0; this.lag = .2; this.hold = 0; }
    run(x, y) { const D = Math.round(this.lag * this.sr), up = 1 / (.015 * this.sr), dn = 1 / (.12 * this.sr), s = 1 / (.05 * this.sr), W = 32767; for (let k = 0; k < y.length; k++) {
        this.b[this.i & W] = x ? x[k] : 0;
        const w = !this.hold && (!this.on || this.open) ? 1 : 0;
        this.g = w > this.g ? Math.min(1, this.g + up) : Math.max(w, this.g - dn);
        this.m = Math.min(1, Math.max(0, this.m + (this.on ? s : -s)));
        const c = Math.sin(this.g * Math.PI / 2) ** 2;
        y[k] = (this.b[this.i & W] * (1 - this.m) + this.b[(this.i - D) & W] * this.m) * c;
        this.i++;
    } }
}
if (globalThis.registerProcessor)
    registerProcessor('mine', class extends AudioWorkletProcessor {
        constructor() { super(); this.l = new Gate(sampleRate); this.port.onmessage = e => Object.assign(this.l, e.data); }
        process(I, O) { this.l.run(I[0]?.[0], O[0][0]); return true; }
    });
