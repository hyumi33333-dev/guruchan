// 自分の声だけ：カメラで、本人の口が動いているかを見て、動いている間だけマイクを開く。声の登録はいらない（声のデータは作らない・残さない）。
// まわりの人の声・テレビは、本人の口が止まっている間は入らない。本人が話している最中に重なった声は、分けられない
const KEY = ['jawOpen', 'mouthClose', 'mouthFunnel', 'mouthPucker', 'mouthLowerDownLeft', 'mouthLowerDownRight', 'mouthUpperUpLeft', 'mouthUpperUpRight', 'mouthStretchLeft', 'mouthStretchRight', 'mouthRollLower', 'mouthRollUpper', 'mouthShrugLower', 'mouthPressLeft', 'mouthPressRight'];
export const LAG = .2; // 口の動きが分かるまでの遅れのぶん、音を待たせる（言葉の頭が欠けないように）。口の絵も同じだけ待たせて、声とそろえる
export class Lips {
  constructor() { this.h = []; this.f = .5; this.t1 = -9; this.seen = -9; this.t0 = -1; }
  // b：表情の数字（なければ null）、t：秒。返すのは、マイクを開くかどうか
  read(b, t) {
    if (!b) return t - this.seen > .35 || t - this.t1 < .55; // 顔が見えない間は、本人の声を切らないように開けておく
    this.seen = t; const v = KEY.map(k => b[k] || 0), H = this.h; H.push([t, v]); while (H.length > 2 && t - H[0][0] > .3) H.shift(); if (H.length < 3) return t - this.t1 < .55;
    let a = 0; for (let k = 0; k < v.length; k++) { let lo = 9, hi = -9; for (const [, w] of H) { lo = Math.min(lo, w[k]); hi = Math.max(hi, w[k]); } a += Math.max(0, hi - lo - .015); } // 0.3秒の間に、口のまわりがどれだけ動いたか
    const dt = Math.min(.2, t - (this.t0 < 0 ? t : this.t0)); this.t0 = t; this.f = Math.min(.5, a < this.f ? this.f + (a - this.f) * (1 - Math.exp(-dt * 2)) : this.f + dt * .012); this.a = a; const th = Math.max(.16, Math.min(.34, this.f * 2.5)); // じっとしているときの細かいふるえは、人やカメラで違うので、覚えておく
    if (a > th) this.t1 = t; return t - this.t1 < .55; }
}
