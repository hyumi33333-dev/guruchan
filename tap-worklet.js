"use strict";
class Tap extends AudioWorkletProcessor {
    constructor() { super(); this.n = 0; this.b = new Float32Array(2048); }
    process(I) { const a = I[0]; if (!this.n)
        this.t = currentTime; if (a?.length) {
        this.b.set(a[0], this.n);
        this.b.set(a[1] || a[0], 1024 + this.n);
    } this.n += 128; if (this.n >= 1024) {
        this.port.postMessage({ t: this.t, d: this.b }, [this.b.buffer]);
        this.b = new Float32Array(2048);
        this.n = 0;
    } return true; }
}
registerProcessor('tap', Tap);
