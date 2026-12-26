// 話しながら声を変える（端末の中だけで計算。遅れは約0.04秒）。高さと、声の太さ（フォルマント）を別々に変える。
const N = 16384, K = N - 1;
class Voice extends AudioWorkletProcessor {
  constructor(o) { super(); this.x = new Float32Array(N); this.y = new Float32Array(N); this.t = 0; this.p = 0; this.c = 0; this.P = 240 * sampleRate / 48000; this.v = false; this.avg = Math.log(230); this.L = Math.round(sampleRate * .038); this.m = 0; this.set(o.processorOptions || {}); this.port.onmessage = e => this.set(e.data); }
  set(d) { this.on = !!d.target; if (!this.on) return; this.target = d.target; this.form = d.form || 1; if (!this.m) { this.y.fill(0); this.p = this.t; } } // target＝目ざす声の高さ(Hz)
  pitch() { const D = Math.round(sampleRate / 12000), n = 480, a = this.b || (this.b = new Float32Array(1024)), sr = sampleRate / D, M = Math.ceil(sr / 75), e = this.t - 1 - Math.round(sampleRate * .012); // 自己相関で、声の高さを見つける
    for (let i = 0; i < n + M; i++) { let s = 0; for (let k = 0; k < D; k++) s += this.x[(e - i * D - k) & K]; a[i] = s / D; }
    let e0 = 1e-9; for (let i = 0; i < n; i++) e0 += a[i] * a[i]; if (e0 / n < 1e-6) { this.v = false; return; } const r = this.r || (this.r = new Float32Array(256)), m = Math.floor(sr / 620); let best = 0;
    for (let l = m; l <= M; l++) { let s = 0, q = 1e-9; for (let i = 0; i < n; i++) { s += a[i] * a[i + l]; q += a[i + l] * a[i + l]; } r[l] = s / Math.sqrt(e0 * q); if (r[l] > best) best = r[l]; }
    let l = m + 1; for (; l < M; l++) if (r[l] > best * .92 && r[l] >= r[l - 1] && r[l] >= r[l + 1]) break; this.v = best > .55 && l < M; if (!this.v) return;
    const d = r[l - 1] - 2 * r[l] + r[l + 1], f = l + (d ? .5 * (r[l - 1] - r[l + 1]) / d : 0); this.P = f * D; const lf = Math.log(sampleRate / this.P); this.avg += (lf - this.avg) * .012; }
  at(q) { const i = Math.floor(q), f = q - i; return this.x[i & K] * (1 - f) + this.x[(i + 1) & K] * f; }
  process(I, O) { const a = I[0]?.[0], o = O[0][0], n = o.length; for (let i = 0; i < n; i++) this.x[(this.t + i) & K] = a ? a[i] : 0; this.t += n;
    if ((this.h = (this.h || 0) + n) >= 512) { this.h = 0; this.pitch(); } // 声の高さは「そのまま」の間も聞いておく（録画中に切りかえても、すぐ合う）
    if (!this.on && !this.m) { for (let i = 0; i < n; i++) o[i] = this.x[(this.t - n + i) & K]; this.p = this.t; for (const c of O[0].slice(1)) c.set(o); return true; }
    const end = this.t + Math.round(sampleRate * .016); if (this.p < this.t - n) this.p = this.t;
    while (this.p < end) { const v = this.v, P = v ? this.P : sampleRate * .005, F = this.form, R = v ? Math.min(2.2, Math.max(.5, this.target / Math.exp(this.avg))) : 1, s = this.p - this.L; // 1周期ずつ切り出し、間かくを変えて並べ直す
      let c = this.c; if (!v || Math.abs(c - s) > P * 3) c = s; else { while (c < s - P / 2) c += P; while (c > s + P / 2) c -= P; let b = -1, w = 0; for (let k = -6; k <= 6; k++) { const u = c + k / 6 * P * .18; let q = 0; for (let j = -3; j <= 3; j++) q += this.at(u + j * 3); if (q > b) { b = q; w = u; } } c = w; } this.c = c;
      const h = P / F, g = Math.sqrt(F / R) * (R > F ? .92 : 1), i0 = Math.ceil(this.p - h), i1 = Math.floor(this.p + h); for (let i = i0; i <= i1; i++) { const d = i - this.p; this.y[i & K] += g * (.5 + .5 * Math.cos(Math.PI * d / h)) * this.at(c + d * F); }
      this.p += P / R * (v ? 1 : .9 + .2 * Math.random()); }
    const z = this.t - n - Math.round(sampleRate * .016); for (let i = 0; i < n; i++) { const k = (z + i) & K; this.m = Math.min(1, Math.max(0, this.m + (this.on ? 1 : -1) / (sampleRate * .04))); const w = Math.sin(this.m * Math.PI / 2) ** 2; o[i] = Math.tanh(this.y[k] * 1.05) * w + this.x[(this.t - n + i) & K] * (1 - w); this.y[k] = 0; } for (const c of O[0].slice(1)) c.set(o); return true; }
}
registerProcessor('voice', Voice);
