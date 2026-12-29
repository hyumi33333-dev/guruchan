const enc = s => [...s].map(c => c.charCodeAt(0)), u16 = v => [v >> 8 & 255, v & 255], u32 = v => [v / 2 ** 24 & 255, v >> 16 & 255, v >> 8 & 255, v & 255], u64 = v => [...u32(Math.floor(v / 2 ** 32)), ...u32(v % 2 ** 32)], z = n => Array(n).fill(0);
const cat = L => { const o = new Uint8Array(L.reduce((s, x) => s + x.length, 0)); let i = 0; for (const x of L) {
    o.set(x, i);
    i += x.length;
} return o; }, box = (t, ...c) => { const b = cat(c); return cat([u32(b.length + 8), enc(t), b]); }, full = (t, v, f, ...c) => box(t, [v, f >> 16, f >> 8 & 255, f & 255], ...c);
const MAT = [0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000].flatMap(u32), SR = [96000, 88200, 64000, 48000, 44100, 32000, 24000, 22050, 16000, 12000, 11025, 8000];
export class Mp4 {
    constructor(w, h, sr, avcc) { Object.assign(this, { w, h, sr, avcc, seq: 0, t0: null }); }
    init() {
        const { w, h, sr } = this, tkhd = (id, v) => full('tkhd', 0, 3, z(8), u32(id), z(16), u16(0), u16(0), u16(v ? 0 : 0x100), z(2), MAT, u32(v ? w * 65536 : 0), u32(v ? h * 65536 : 0)), dinf = box('dinf', full('dref', 0, 0, u32(1), full('url ', 0, 1))), empty = [full('stts', 0, 0, z(4)), full('stsc', 0, 0, z(4)), full('stsz', 0, 0, z(8)), full('stco', 0, 0, z(4))];
        const trak = (id, ts, hd, name, mh, entry) => box('trak', tkhd(id, id === 1), box('mdia', full('mdhd', 0, 0, z(8), u32(ts), z(4), u16(0x55c4), z(2)), full('hdlr', 0, 0, z(4), enc(hd), z(12), enc(name), [0]), box('minf', mh, dinf, box('stbl', full('stsd', 0, 0, u32(1), entry), ...empty)))), asc = 2 << 11 | SR.indexOf(sr) << 7 | 2 << 3;
        const av = box('avc1', z(6), u16(1), z(16), u16(w), u16(h), u32(0x480000), u32(0x480000), z(4), u16(1), z(32), u16(24), [255, 255], box('avcC', this.avcc)), es = full('esds', 0, 0, [3, 25, 0, 2, 0, 4, 17, 0x40, 0x15, 0, 0, 0], u32(128000), u32(128000), [5, 2], u16(asc), [6, 1, 2]), aa = box('mp4a', z(6), u16(1), z(8), u16(2), u16(16), z(4), u32(sr * 65536), es), trex = id => full('trex', 0, 0, u32(id), u32(1), z(12));
        return cat([box('ftyp', enc('iso5'), u32(512), enc('iso5iso6mp41')), box('moov', full('mvhd', 0, 0, z(8), u32(1000), z(4), u32(0x10000), u16(0x100), z(10), MAT, z(24), u32(3)), trak(1, 90000, 'vide', 'v', full('vmhd', 0, 1, z(8)), av), trak(2, sr, 'soun', 'a', full('smhd', 0, 0, z(4)), aa), box('mvex', trex(1), trex(2)))]);
    }
    add(v, a, end) {
        const first = this.t0 == null;
        if (first)
            this.t0 = v[0].t;
        const T = t => Math.max(0, t - this.t0), V = t => Math.round(T(t) * .09), A = t => Math.round(T(t) * this.sr / 1e6);
        a = a.filter(x => x.t >= this.t0 - 5000);
        let at = a.length ? A(a[0].t) : 0;
        if (this.an != null && Math.abs(at - this.an) < 512)
            at = this.an;
        if (a.length)
            this.an = at + a.length * 1024;
        const mk = (o1, o2) => box('moof', full('mfhd', 0, 0, u32(this.seq + 1)), box('traf', full('tfhd', 0, 0x20000, u32(1)), full('tfdt', 1, 0, u64(V(v[0].t))), full('trun', 0, 0x701, u32(v.length), u32(o1), v.flatMap((x, i) => [...u32(Math.max(1, V(v[i + 1]?.t ?? end) - V(x.t))), ...u32(x.r.length), ...u32(x.key ? 0x2000000 : 0x1010000)]))), ...(a.length ? [box('traf', full('tfhd', 0, 0x20000, u32(2)), full('tfdt', 1, 0, u64(at)), full('trun', 0, 0x301, u32(a.length), u32(o2), a.flatMap(x => [...u32(1024), ...u32(x.r.length)])))] : []));
        const n = mk(0, 0).length + 8, vl = v.reduce((s, x) => s + x.r.length, 0), out = [mk(n, n + vl), box('mdat', ...v.map(x => x.r), ...a.map(x => x.r))];
        this.seq++;
        if (first)
            out.unshift(this.init());
        return cat(out);
    }
}
const PART = 30 * 6e7;
export class Keep {
    constructor(w, h, sr, open) { Object.assign(this, { w, h, sr, open, k: 0, done: [] }); }
    get bad() { return this.f?.bad; }
    add(v, a, end, avcc) { if (!v[0].key && !this.m)
        return; const ch = this.m && avcc && (avcc.length !== this.m.avcc.length || avcc.some((x, i) => x !== this.m.avcc[i])); if (!this.m || v[0].key && (v[0].t - this.m.t0 > PART || ch)) {
        if (this.f)
            this.done.push([this.f, this.f.end()]);
        this.m = new Mp4(this.w, this.h, this.sr, avcc);
        this.f = this.open(++this.k);
    } this.f.add(this.m.add(v, a, end)); }
    async end() { if (this.f)
        this.done.push([this.f, this.f.end()]); this.f = null; const L = []; for (const [f, p] of this.done)
        L.push({ id: f.id, ok: await p }); return L; }
}
