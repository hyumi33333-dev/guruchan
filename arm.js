import * as THREE from './vendor/three/three.module.js';
const mix = (a, b, k) => a + (b - a) * k;
const { cos, sin, acos, abs, min, max, PI, hypot, atan2, sqrt } = Math, clamp = (x, a, b) => min(b, max(a, x)), sm = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); }, RAD = PI / 180;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), rot = (ax, a) => Q().setFromAxisAngle(ax, a), arc = (a, b) => Q().setFromUnitVectors(a, b), half = (a, b, t = .5) => a.clone().slerp(b, t);
export class Soft {
    constructor(w, z = 1) { this.w = w; this.z = z; this.x = null; this.v = 0; }
    to(t, dt) { if (this.x === null)
        this.x = t; const n = max(1, Math.ceil(dt * this.w / .25)), h = dt / n; for (let i = 0; i < n; i++) {
        this.v += ((t - this.x) * this.w * this.w - 2 * this.z * this.w * this.v) * h;
        this.x += this.v * h;
    } return this.x; }
}
class SoftDir {
    constructor(w, z = 1) { this.w = w; this.z = z; this.x = null; this.v = V(); }
    to(t, dt, via) { if (!this.x)
        this.x = t.clone(); const n = max(1, Math.ceil(dt * this.w / .25)), h = dt / n; for (let i = 0; i < n; i++) {
        const d = this.x.dot(t);
        let ax = V().crossVectors(this.x, t);
        if (d < -.55 && via)
            ax.lerp(V().crossVectors(this.x, via), sm(-.55, -.95, d));
        const l = ax.length();
        if (l > 1e-6)
            ax.multiplyScalar(min(.8, acos(clamp(d, -1, 1))) / l);
        else
            ax.set(0, 0, 0);
        this.v.addScaledVector(ax, this.w * this.w * h).multiplyScalar(1 / (1 + 2 * this.z * this.w * h));
        const a = this.v.length() * h;
        if (a > 1e-7)
            this.x.applyQuaternion(rot(this.v.clone().normalize(), a)).normalize();
        this.v.addScaledVector(this.x, -this.v.dot(this.x));
    } return this.x.clone(); }
}
export class Arm {
    constructor(n, at, tips) {
        this.n = n;
        this.d = n === 'R' ? -1 : 1;
        const g = k => at[k + n].clone(), d = this.d;
        this.C = g('c');
        this.S = g('a');
        this.E = g('f');
        this.W = g('h');
        this.a0 = this.E.clone().sub(this.S);
        this.b0 = this.W.clone().sub(this.E);
        this.l1 = this.a0.length();
        this.l2 = this.b0.length();
        this.a0.normalize();
        this.b0.normalize();
        this.palm0 = V(-d * this.a0.y * -1, 0, 0).set(-d * abs(this.b0.y), -abs(this.b0.x), 0).normalize();
        this.kFlex = V().crossVectors(this.b0, this.palm0).normalize();
        this.kDev = this.palm0.clone();
        this.devS = Math.sign(V().crossVectors(this.b0, V(0, 0, 1)).dot(this.palm0));
        this.hinge0 = V().crossVectors(this.a0, V(0, 0, 1)).normalize();
        this.F = [0, 1, 2, 3, 4].map(i => { const a = g(i + 'a'), b = g(i + 'b'), t = V(tips[i][0] * d, tips[i][1], tips[i][2]); return { a, b, t }; });
        const pk = this.F[4].a;
        for (const [i, f] of this.F.entries()) {
            f.d1 = f.b.clone().sub(f.a).normalize();
            f.d2 = f.t.clone().sub(f.b).normalize();
            const to = i ? this.palm0 : pk.clone().sub(f.a).normalize().addScaledVector(this.palm0, .7);
            f.k1 = V().crossVectors(f.d1, to).normalize();
            f.k2 = V().crossVectors(f.d2, to).normalize();
            f.s = [new Soft(26 - i * 1.5, .85)];
        }
        {
            const f = this.F[0], ac = pk.clone().sub(this.F[1].a).normalize(), T = (u, x, p) => V().addScaledVector(this.b0, u).addScaledVector(ac, x).addScaledVector(this.palm0, p).normalize();
            f.o1 = arc(f.d1, T(.62, .45, .64));
            f.o2 = arc(f.d2, T(.22, .97, .05));
        }
        this.sV = new SoftDir(20);
        this.sL = new Soft(20);
        this.sP = new SoftDir(18);
        this.sp = new Soft(17, .9);
        this.sf = new Soft(19, .62);
        this.sd = new Soft(19, .62);
        this.st = new Soft(18);
        this.sh = new Soft(14);
        this.pv = null;
        this.pb = null;
        this.vb = V();
        this.live = 0;
        this.t = this.d;
        this.pu = null;
        this.vu = V();
        this.av = null;
        this.fs = [0, 1, 2, 3, 4].map(i => [new Soft(24 - i * 1.8, .5), new Soft(20 - i * 1.6, .45), new Soft(22 - i * 1.6, .5)]);
    }
    girdle(a, shrug = 0) { const th = acos(clamp(-a.y, -1, 1)), up = 21 * RAD * sm(28 * RAD, 155 * RAD, th) + shrug * 16 * RAD, pro = 13 * RAD * clamp(a.z, -.3, 1) * sm(15 * RAD, 70 * RAD, th) + 10 * RAD * clamp(-a.x * this.d, 0, 1) - 6 * RAD * sm(80 * RAD, 160 * RAD, th); const q = rot(V(0, 0, 1), this.d * up).multiply(rot(V(0, 1, 0), -this.d * pro)); return { q, S: this.S.clone().sub(this.C).applyQuaternion(q).add(this.C), th }; }
    fk(p) {
        const V1 = p.dir, L = clamp(p.len, abs(this.l1 - this.l2) + .06, this.l1 + this.l2 - .0005), ca = clamp((this.l1 ** 2 + L * L - this.l2 ** 2) / (2 * this.l1 * L), -1, 1);
        let pe = p.pole.clone().addScaledVector(V1, -p.pole.dot(V1));
        if (pe.length() < .02) {
            pe = V(this.d * .5, -1, -.3);
            pe.addScaledVector(V1, -pe.dot(V1));
        }
        pe.normalize();
        const a = V1.clone().multiplyScalar(ca).addScaledVector(pe, sqrt(1 - ca * ca)).normalize(), G = this.girdle(a, p.shrug), S = G.S, E = S.clone().addScaledVector(a, this.l1), W = S.clone().addScaledVector(V1, L), b = W.clone().sub(E).normalize();
        const qs = arc(this.a0, a), n0 = this.hinge0.clone().applyQuaternion(qs), fl = acos(clamp(a.dot(b), -1, 1));
        let tw = 0;
        if (fl > .02) {
            const n = V().crossVectors(a, b).normalize();
            tw = atan2(V().crossVectors(n0, n).dot(a), n0.dot(n));
            if (this.tw0 !== undefined && abs(tw) > 2.6 && Math.sign(tw) !== Math.sign(this.tw0))
                tw += tw < 0 ? 2 * PI : -2 * PI;
            tw = clamp(tw, -2.2, 2.2) * sm(6 * RAD, 32 * RAD, fl);
        }
        const t2 = p.tw ?? tw, qe = rot(a, t2).multiply(qs), qf = arc(this.b0.clone().applyQuaternion(qe), b).multiply(qe), qw = rot(b, p.pro).multiply(qf), qh = qw.clone().multiply(rot(this.kFlex, p.flex)).multiply(rot(this.kDev, p.dev * this.devS));
        return { a, b, S, E, W, G, qs, qe, qf, qw, qh, tw, fl, th: G.th };
    }
    wrist(f, qh) { const r = f.qf.clone().invert().multiply(qh), b = this.b0, k = r.x * b.x + r.y * b.y + r.z * b.z; let pr = 2 * atan2(k, r.w); if (pr > PI)
        pr -= 2 * PI; if (pr < -PI)
        pr += 2 * PI; if (abs(pr) > 2.5 && this.sp.x !== null && Math.sign(pr) !== Math.sign(this.sp.x))
        pr = -pr; pr = clamp(pr, -88 * RAD, 88 * RAD); const s = rot(b, pr).invert().multiply(r); if (s.w < 0)
        s.set(-s.x, -s.y, -s.z, -s.w); const an = 2 * acos(clamp(s.w, -1, 1)), ax = V(s.x, s.y, s.z); if (ax.length() > 1e-6)
        ax.normalize(); return { pro: pr, flex: clamp(an * ax.dot(this.kFlex), -68 * RAD, 78 * RAD), dev: clamp(an * ax.dot(this.kDev) * this.devS, -45 * RAD, 24 * RAD) }; }
    handQuat(dir, palm) { const u = V(...dir).normalize(), n = V(...palm); n.addScaledVector(u, -n.dot(u)).normalize(); const m = (x, y) => new THREE.Matrix4().makeBasis(x, y, V().crossVectors(x, y)), A = m(this.b0, this.palm0), B = m(u, n); return Q().setFromRotationMatrix(B.multiply(A.transpose())); }
    fingerQ(c, sp = 0) { const vee = sp * sm(.5, .8, min(c[3], c[4])) * (1 - sm(.2, .5, max(c[1], c[2]))); return this.F.map((f, i) => { const k = c[i], q1 = rot(this.kDev, ((2.2 - i) * sp * (i ? .11 : .22) + (i === 1 ? .10 : i === 2 ? -.12 : 0) * vee) * this.devS).multiply(rot(f.k1, k * (i ? 78 : 38) * RAD)), q2 = q1.clone().multiply(rot(f.k2, k * (i ? 105 : 62) * RAD)); if (!i && k > .45) {
        const m = sm(.45, 1, k);
        q1.slerp(f.o1, m);
        q2.slerp(f.o2, m);
    } return { q1, q2 }; }); }
    tip(f, i, c, sp) { const q = this.fingerQ(c, sp)[i], F = this.F[i], P = F.a.clone().sub(this.W).add(F.b.clone().sub(F.a).applyQuaternion(q.q1)).add(F.t.clone().sub(F.b).applyQuaternion(q.q2)); return P.applyQuaternion(f.qh).add(f.W); }
    step(g, dt) {
        const curl = g.curl, sp = g.spread || 0;
        let p = { dir: V(), len: 0, pole: g.a.clone(), pro: 0, flex: 0, dev: 0, shrug: g.shrug || 0 }, f;
        const set = T => { let S = this.S; for (let i = 0; i < 3; i++) {
            p.dir.copy(T).sub(S);
            p.len = p.dir.length();
            p.dir.normalize();
            f = this.fk(p);
            S = f.S;
        } const w = g.q ? this.wrist(f, g.q) : { pro: g.pro ?? 0, flex: g.flex ?? 0, dev: g.dev ?? 0 }; Object.assign(p, w); f = this.fk(p); };
        if (g.at) {
            let T = g.at.clone();
            for (let i = 0; i < 7; i++) {
                set(T);
                const now = g.point === 'palm' ? V().copy(this.F[2].a).lerp(this.W, .35).addScaledVector(this.palm0, .012).sub(this.W).applyQuaternion(f.qh).add(f.W) : g.point === 'wrist' ? f.W : this.tip(f, g.finger ?? 1, curl, sp);
                T.addScaledVector(g.at.clone().sub(now), i ? .8 : 1);
            }
        }
        else {
            const v = g.a.clone().multiplyScalar(this.l1).addScaledVector(g.b, this.l2);
            p.len = v.length();
            p.dir.copy(v).normalize();
            f = this.fk(p);
            Object.assign(p, g.q ? this.wrist(f, g.q) : { pro: g.pro ?? 0, flex: g.flex ?? 0, dev: g.dev ?? 0 });
        }
        const quick = g.quick ? 1.7 : 1;
        for (const [s, w] of [[this.sV, 20], [this.sL, 20], [this.sP, 18], [this.sp, 17], [this.sf, 19], [this.sd, 19]])
            s.w = w * quick;
        const c = { dir: this.sV.to(p.dir, dt, V(this.d, .1, .55).normalize()), len: this.sL.to(p.len, dt), pole: this.sP.to(p.pole.normalize(), dt, V(this.d, -.3, .2).normalize()), shrug: this.sh.to(p.shrug, dt), pro: this.sp.to(p.pro, dt), flex: 0, dev: 0 };
        let o = this.fk({ ...c });
        this.tw0 = o.tw;
        c.tw = this.st.to(o.tw, dt);
        o = this.fk(c);
        if (this.pb && dt > 1e-4)
            this.vb.lerp(o.b.clone().sub(this.pb).multiplyScalar(1 / dt), .45);
        this.pb = o.b.clone();
        const N = this.palm0.clone().applyQuaternion(o.qw), D = this.kFlex.clone().applyQuaternion(o.qw), L = this.live, dr = L ? (g.q ? .06 : .13) : g.q ? .035 : .075, mf = L ? .75 : .55, md = L ? .62 : .3, kd = L ? mix(1.2, 2.5, sm(.1, .6, o.b.y)) : .6;
        if (L && g.q) {
            const v = this.av ??= [p.flex, p.dev], k = 1 - Math.exp(-dt * 1.6);
            v[0] += (p.flex - v[0]) * k;
            v[1] += (p.dev - v[1]) * k;
            p.flex = clamp(p.flex + (p.flex - v[0]) * .45, -1.19, 1.3);
            p.dev = clamp(p.dev + (p.dev - v[1]) * .45, -.78, .42);
        }
        else
            this.av = null;
        c.flex = this.sf.to(clamp(p.flex - clamp(this.vb.dot(N) * dr, -mf, mf), -1.2, 1.35), dt);
        c.dev = this.sd.to(clamp(p.dev - clamp(this.vb.dot(V().crossVectors(N, o.b)) * dr * kd * (L ? this.devS : -this.devS), -md, md), -.78, .42), dt);
        o = this.fk(c);
        this.last = o;
        if (!L) {
            this.fq = this.fingerQ(this.F.map((F, i) => F.s[0].to(curl[i], dt)), sp);
            return o;
        }
        this.t += dt;
        const u = this.b0.clone().applyQuaternion(o.qh), pn = this.palm0.clone().applyQuaternion(o.qh), la = V().crossVectors(pn, u);
        if (this.pu && dt > 1e-4)
            this.vu.lerp(u.clone().sub(this.pu).multiplyScalar(1 / dt), .5);
        this.pu = u;
        const go = g.finger ? 0 : 1, vn = clamp(this.vu.dot(pn), -9, 9), vl = clamp(this.vu.dot(la), -9, 9);
        const c5 = this.F.map((F, i) => F.s[0].to(curl[i], dt)), e = this.fs.map((s, i) => { const k = go * (i ? .75 + i * .11 : .6), open = 1 - sm(.35, .8, c5[i]); return [s[0].to(clamp(-vl * .036 * k, -.20, .20) * open, dt), s[1].to(clamp(-vn * .055 * k, -.12, .30) * open, dt), s[2].to(clamp(-vn * .075 * k + abs(vl) * .022 * k, -.10, .42) * open, dt)]; });
        this.fq = this.fingerQ(c5.map((c, i) => c + go * (.022 * sin(this.t * 1.7 + i * .8) + .016 * sin(this.t * 2.9 - i * 1.1)) * (1 - sm(.5, .9, c))), sp).map(({ q1, q2 }, i) => { const F = this.F[i], s = rot(this.kDev, e[i][0]), b1 = rot(F.k1, e[i][1]), b2 = rot(F.k2, e[i][2] + e[i][1]); return { q1: s.clone().multiply(q1).multiply(b1), q2: rot(this.kDev, e[i][0] * 1.5).multiply(q2).multiply(b2) }; });
        return o;
    }
    write(B, T0) {
        const n = this.n, o = this.last, put = (k, p, q) => { B[k + n].position.copy(p).sub(T0); B[k + n].quaternion.copy(q); };
        put('c', this.C, o.G.q);
        put('g', o.S, half(o.G.q, o.qs, .52));
        put('a', o.S, o.qs);
        put('e', o.S, o.qe);
        put('j', o.E, half(o.qe, o.qf));
        put('f', o.E, o.qf);
        put('m', o.E, half(o.qf, o.qw));
        put('w', o.E, o.qw);
        put('h', o.W, o.qh);
        for (const [i, F] of this.F.entries()) {
            const { q1, q2 } = this.fq[i], A = F.a.clone().sub(this.W).applyQuaternion(o.qh).add(o.W);
            put(i + 'a', A, o.qh.clone().multiply(q1));
            put(i + 'b', F.b.clone().sub(F.a).applyQuaternion(q1).applyQuaternion(o.qh).add(A), o.qh.clone().multiply(q2));
        }
    }
}
