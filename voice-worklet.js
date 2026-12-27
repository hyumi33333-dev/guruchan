// 話しながら声を変える（端末の中だけで計算。遅れは約0.04秒）。高さ（semi＝半音いくつ分）と、声の細さ（form）を別々に、少しだけ変える。
// 目ざす高さを決めて引き上げると、上げすぎて「テレビの、声を変えた人」のように聞こえる。元の声の高さから、少しだけ動かす。さしすせそ などの息の音は、変えずにそのまま通す。
const N = 16384, K = N - 1;
export class Voice {
  constructor(sr, o = {}) { this.sr = sr; this.x = new Float32Array(N); this.y = new Float32Array(N); this.t = 0; this.p = 0; this.c = 0; this.P = 240 * sr / 48000; this.v = false; this.miss = 9; this.L = Math.round(sr * .038); this.D = Math.round(sr * .016); this.m = 0; this.R = 1; this.F = 1; this.lo = 0; this.z = new Float32Array(8); this.set(o);
    const sh = (f, g) => { const A = 10 ** (g / 40), w = 2 * Math.PI * f / sr, c = Math.cos(w), al = Math.sin(w) / 2 * Math.SQRT2, q = 2 * Math.sqrt(A) * al, a0 = A + 1 - (A - 1) * c + q; return [A * (A + 1 + (A - 1) * c + q), -2 * A * (A - 1 + (A + 1) * c), A * (A + 1 + (A - 1) * c - q), 2 * (A - 1 - (A + 1) * c), A + 1 - (A - 1) * c - q].map(v => v / a0); }, pk = (f, g, Q) => { const A = 10 ** (g / 40), w = 2 * Math.PI * f / sr, c = Math.cos(w), al = Math.sin(w) / 2 / Q, a0 = 1 + al / A; return [1 + al * A, -2 * c, 1 - al * A, -2 * c, 1 - al / A].map(v => v / a0); };
    this.q = [pk(320, -3, .8), sh(3800, 3.5)]; } // こもりを少し取って、はっきりさせる
  set(d) { this.on = !!(d.semi || d.form && d.form !== 1); if (!this.on) return; this.R1 = 2 ** ((d.semi || 0) / 12); this.F1 = d.form || 1; if (!this.m) { this.R = this.R1; this.F = this.F1; this.y.fill(0); this.p = this.t; } }
  pitch() { const D = Math.round(this.sr / 12000), n = 480, a = this.b || (this.b = new Float32Array(1024)), sr = this.sr / D, M = Math.ceil(sr / 90), e = this.t - 1 - Math.round(this.sr * .012); // 自己相関で、声の高さを見つける
    for (let i = 0; i < n + M; i++) { let s = 0; for (let k = 0; k < D; k++) s += this.x[(e - i * D - k) & K]; a[i] = s / D; }
    let e0 = 1e-9; for (let i = 0; i < n; i++) e0 += a[i] * a[i]; const no = () => { if (++this.miss > 2) this.v = false; }; if (e0 / n < 2e-6) return no(); const r = this.r || (this.r = new Float32Array(256)), m = Math.floor(sr / 650); let best = 0;
    for (let l = m; l <= M; l++) { let s = 0, q = 1e-9; for (let i = 0; i < n; i++) { s += a[i] * a[i + l]; q += a[i + l] * a[i + l]; } r[l] = s / Math.sqrt(e0 * q); if (r[l] > best) best = r[l]; }
    let l = m + 1; for (; l < M; l++) if (r[l] > best * .9 && r[l] >= r[l - 1] && r[l] >= r[l + 1]) break; if (best < (this.v ? .5 : .62) || l >= M) return no();
    const d = r[l - 1] - 2 * r[l] + r[l + 1], f = l + (d ? .5 * (r[l - 1] - r[l + 1]) / d : 0), P = f * D, k = P / this.P; if (this.v && this.miss < 2 && (k > 1.7 || k < .6)) return no(); this.miss = 0; this.P = P; this.v = true; } // 急に倍や半分に飛んだら、聞きまちがいとみて待つ
  at(q) { const i = Math.floor(q), f = q - i, x = this.x, a = x[(i - 1) & K], b = x[i & K], c = x[(i + 1) & K], d = x[(i + 2) & K]; return b + .5 * f * (c - a + f * (2 * a - 5 * b + 4 * c - d + f * (3 * (b - c) + d - a))); }
  run(a, o) { const n = o.length, sr = this.sr; for (let i = 0; i < n; i++) this.x[(this.t + i) & K] = a ? a[i] : 0; this.t += n;
    if ((this.h = (this.h || 0) + n) >= 384) { this.h = 0; this.pitch(); }
    if (!this.on && !this.m) { for (let i = 0; i < n; i++) o[i] = this.x[(this.t - n + i) & K]; this.p = this.t; return this.eq(o); }
    const end = this.t + this.D; if (this.p < this.t - n) this.p = this.t; const k = .06; this.R += ((this.R1 || 1) - this.R) * k; this.F += ((this.F1 || 1) - this.F) * k;
    while (this.p < end) { const v = this.v, P = v ? this.P : sr * .005, F = v ? this.F : 1, R = v ? this.R : 1, s = this.p - this.L; let c = s; // 声は1周期ずつ切り出し、間かくを変えて並べ直す。息の音は同じ間かくで並べる（＝元のまま）
      if (v) { c = this.c; if (Math.abs(c - s) > P * 3) c = s; while (c < s - P / 2) c += P; while (c > s + P / 2) c -= P; let b = -1, w = c; for (let j = -6; j <= 6; j++) { const u = c + j / 6 * P * .15; let q = 0; for (let i = -3; i <= 3; i++) q += this.at(u + i * 3); if (q > b) { b = q; w = u; } } c = w; } this.c = c;
      const st = P / R, h = v ? Math.max(P / F, st) : P, g = v ? st / h * (F > 1 ? 1.05 : 1) : 1, i0 = Math.ceil(this.p - h), i1 = Math.floor(this.p + h); for (let i = i0; i <= i1; i++) { const d = i - this.p; this.y[i & K] += g * (.5 + .5 * Math.cos(Math.PI * d / h)) * this.at(c + d * F); }
      this.p += st; }
    const z = this.t - n - this.D; for (let i = 0; i < n; i++) { const j = (z + i) & K; this.m = Math.min(1, Math.max(0, this.m + (this.on ? 1 : -1) / (sr * .04))); const w = Math.sin(this.m * Math.PI / 2) ** 2; o[i] = this.y[j] * w + this.x[(this.t - n + i) & K] * (1 - w); this.y[j] = 0; } this.eq(o); }
  eq(o) { this.q.forEach(([b0, b1, b2, a1, a2], k) => { let [x1, x2, y1, y2] = this.z.subarray(k * 4, k * 4 + 4); for (let i = 0; i < o.length; i++) { const x = o[i], y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = x; y2 = y1; y1 = y; o[i] = y; } this.z.set([x1, x2, y1, y2], k * 4); }); }
}
if (globalThis.registerProcessor) registerProcessor('voice', class extends AudioWorkletProcessor { constructor(o) { super(); this.l = new Voice(sampleRate, o.processorOptions || {}); this.port.onmessage = e => this.l.set(e.data); } process(I, O) { this.l.run(I[0]?.[0], O[0][0]); for (const c of O[0].slice(1)) c.set(O[0][0]); return true; } });
