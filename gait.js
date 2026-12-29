const D = Math.PI / 180, { cos, sin, PI } = Math;
const tab = k => { const n = k.length, f = i => [k[(i % n + n) % n][0] + 100 * Math.floor(i / n), k[(i % n + n) % n][1]]; return p => { p = (p % 1 + 1) % 1 * 100; let i = 0; while (i < n - 1 && k[i + 1][0] <= p)
    i++; const a = f(i), b = f(i + 1), z = f(i - 1), y = f(i + 2), h = b[0] - a[0], t = (p - a[0]) / h, d = (b[1] - a[1]) / h, s = (u, v) => u * v <= 0 ? 0 : 2 * u * v / (u + v), m0 = s((a[1] - z[1]) / (a[0] - z[0]), d) * h, m1 = s(d, (y[1] - b[1]) / (y[0] - b[0])) * h; return ((2 * t ** 3 - 3 * t * t + 1) * a[1] + (t ** 3 - 2 * t * t + t) * m0 + (3 * t * t - 2 * t ** 3) * b[1] + (t ** 3 - t * t) * m1) * D; }; };
const hip = tab([[0, 28], [10, 23], [30, 1], [43, -10], [50, -12], [62, 0], [75, 24], [87, 31]]), knee = tab([[0, 5], [12, 15], [27, 9], [40, 6], [50, 16], [62, 46], [72, 63], [85, 32], [96, 5]]);
const foot = tab([[0, 16], [6, 0], [14, 0], [40, 0], [48, -5], [55, -16], [62, -42], [67, -42], [75, -8], [84, 8], [93, 16]]), toe = tab([[0, 0], [36, 0], [46, 9], [55, 27], [61, 36], [68, 0]]);
export const sole = (y, z, foot, toe) => { const r = (py, pz, a) => [py * cos(a) + pz * sin(a), pz * cos(a) - py * sin(a)], h = r(-.133, -.085, foot), b = r(-.133, .114, foot), j = r(-.105, .109, foot), t = r(-.028, .085, foot + toe); return [h, b, [j[0] + t[0], j[1] + t[1]]].map(p => [p[0] + y, p[1] + z]); };
export function gait(p, w = 1) {
    const c = cos(2 * PI * p), o = { yaw: -.085 * c * w, sway: -.020 * cos(2 * PI * (p - .30)) * w, roll: .030 * cos(2 * PI * (p - .30)) * w };
    for (const [n, q, d] of [['R', p, -1], ['L', p + .5, 1]]) {
        const f = -cos(2 * PI * (q - .02)), sh = (3 + 21 * f) * D * w, el = sh + (24 + 13 * f) * D * w;
        o[n] = { hip: hip(q) * w, knee: knee(q) * w, foot: foot(q) * w, toe: toe(q) * w, on: Math.min(1, Math.max(0, (.64 - ((q % 1) + 1) % 1) / .05)) * Math.min(1, ((q % 1) + 1) % 1 / .04), pelvis: .012 * cos(2 * PI * q) * w, arm: [d * .50, -cos(sh), sin(sh)], fore: [d * .42, -cos(el), sin(el)] };
    }
    return o;
}
