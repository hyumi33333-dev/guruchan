const KEY = ['jawOpen', 'mouthClose', 'mouthFunnel', 'mouthPucker', 'mouthLowerDownLeft', 'mouthLowerDownRight', 'mouthUpperUpLeft', 'mouthUpperUpRight', 'mouthStretchLeft', 'mouthStretchRight', 'mouthRollLower', 'mouthRollUpper', 'mouthShrugLower', 'mouthPressLeft', 'mouthPressRight'];
export const LAG = .2;
export class Lips {
    constructor() { this.h = []; this.f = .5; this.t1 = -9; this.seen = -9; this.t0 = -1; }
    read(b, t) {
        if (!b)
            return t - this.seen > .35 || t - this.t1 < .55;
        this.seen = t;
        const v = KEY.map(k => b[k] || 0), H = this.h;
        H.push([t, v]);
        while (H.length > 2 && t - H[0][0] > .3)
            H.shift();
        if (H.length < 3)
            return t - this.t1 < .55;
        let a = 0;
        for (let k = 0; k < v.length; k++) {
            let lo = 9, hi = -9;
            for (const [, w] of H) {
                lo = Math.min(lo, w[k]);
                hi = Math.max(hi, w[k]);
            }
            a += Math.max(0, hi - lo - .015);
        }
        const dt = Math.min(.2, t - (this.t0 < 0 ? t : this.t0));
        this.t0 = t;
        this.f = Math.min(.5, a < this.f ? this.f + (a - this.f) * (1 - Math.exp(-dt * 2)) : this.f + dt * .012);
        this.a = a;
        const th = Math.max(.16, Math.min(.34, this.f * 2.5));
        if (a > th)
            this.t1 = t;
        return t - this.t1 < .55;
    }
}
