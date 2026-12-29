const HZ = 90000, SR = [96000, 88200, 64000, 48000, 44100, 32000, 24000, 22050, 16000, 12000, 11025, 8000], HOST = /^[ab]\.upload\.youtube\.com$/;
export function readUrl(s) { let u; try {
    u = new URL(s.trim());
}
catch (e) {
    return null;
} if (u.protocol !== 'https:' || !HOST.test(u.hostname) || u.pathname !== '/http_upload_hls' || !u.searchParams.get('cid'))
    return null; const b = u.hostname[0] === 'b'; return `https://${u.hostname}/http_upload_hls?cid=${encodeURIComponent(u.searchParams.get('cid'))}&copy=${b ? 1 : 0}&file=`; }
const V = (w, h, bitrate) => ({ codec: 'avc1.4d0020', width: w, height: h, bitrate, framerate: 30, latencyMode: 'realtime', avc: { format: 'avc' } }), A = sampleRate => ({ codec: 'mp4a.40.2', sampleRate, numberOfChannels: 2, bitrate: 128000 });
export async function canLive(sampleRate = 48000) { if (!self.VideoEncoder || !self.VideoFrame)
    return '映像'; if (!self.AudioEncoder || !self.AudioData)
    return '音'; const ok = async (E, c) => { try {
    return (await E.isConfigSupported(c)).supported;
}
catch (e) {
    return false;
} }; return !await ok(VideoEncoder, V(720, 1280, 3e6)) ? '映像' : !await ok(AudioEncoder, A(sampleRate)) ? '音' : ''; }
const CRC = Uint32Array.from({ length: 256 }, (_, i) => { let c = i << 24; for (let k = 8; k--;)
    c = c & 0x80000000 ? c << 1 ^ 0x04c11db7 : c << 1; return c >>> 0; }), crc = b => { let c = 0xffffffff; for (const v of b)
    c = (c << 8 ^ CRC[(c >>> 24 ^ v) & 255]) >>> 0; return [c >>> 24, c >>> 16 & 255, c >>> 8 & 255, c & 255]; };
const sect = b => { const n = b.length - 3 + 4; b[1] = b[1] & 0xf0 | n >> 8; b[2] = n & 255; return [0, ...b, ...crc(b)]; };
const PAT = sect([0, 0xb0, 0, 0, 1, 0xc1, 0, 0, 0, 1, 0xf0, 0]), PMT = sect([2, 0xb0, 0, 0, 1, 0xc1, 0, 0, 0xe1, 0, 0xf0, 0, 0x1b, 0xe1, 0, 0xf0, 0, 0x0f, 0xe1, 1, 0xf0, 0]);
export class TS {
    constructor() { this.cc = {}; this.out = []; }
    pkt(pid, start, data, o, pcr) {
        const p = new Uint8Array(188).fill(255), left = data.length - o;
        let h = 4, ad = pcr != null ? 8 : 0;
        if (left < 184 - ad)
            ad = 184 - left;
        const n = 184 - ad;
        p[0] = 0x47;
        p[1] = (start ? 0x40 : 0) | pid >> 8;
        p[2] = pid & 255;
        const c = this.cc[pid] = ((this.cc[pid] ?? -1) + 1) & 15;
        p[3] = (ad ? 0x30 : 0x10) | c;
        if (ad) {
            p[4] = ad - 1;
            if (ad > 1)
                p[5] = pcr != null ? 0x10 | (pcr.key ? 0x40 : 0) : 0;
            if (pcr != null) {
                const b = pcr.t;
                p[6] = Math.floor(b / 2 ** 25) & 255;
                p[7] = Math.floor(b / 2 ** 17) & 255;
                p[8] = Math.floor(b / 2 ** 9) & 255;
                p[9] = Math.floor(b / 2) & 255;
                p[10] = (b % 2) << 7 | 0x7e;
                p[11] = 0;
            }
            h += ad;
        }
        p.set(data.subarray(o, o + n), h);
        this.out.push(p);
        return o + n;
    }
    psi(pid, s) { const d = new Uint8Array(184).fill(255); d.set(s); this.pkt(pid, true, d, 0); }
    head() { this.psi(0, PAT); this.psi(0x1000, PMT); }
    pes(pid, id, t, data, key) { const len = id === 0xe0 ? 0 : data.length + 8, b = new Uint8Array(14 + data.length); b.set([0, 0, 1, id, len >> 8, len & 255, 0x84, 0x80, 5, 0x21 | Math.floor(t / 2 ** 30) << 1 & 14, Math.floor(t / 2 ** 22) & 255, Math.floor(t / 2 ** 15) << 1 & 255 | 1, Math.floor(t / 2 ** 7) & 255, t << 1 & 255 | 1]); b.set(data, 14); let o = 0, first = true; while (o < b.length) {
        o = this.pkt(pid, first, b, o, first && id === 0xe0 ? { t: t - HZ * .4, key } : null);
        first = false;
    } }
    take() { const b = new Uint8Array(this.out.length * 188); this.out.forEach((p, i) => b.set(p, i * 188)); this.out = []; return b; }
}
const nal = d => { const n = (d[4] & 3) + 1, L = []; let i = 6; const get = c => { for (; c--;) {
    const l = d[i] << 8 | d[i + 1];
    L.push(d.slice(i + 2, i + 2 + l));
    i += 2 + l;
} }; get(d[5] & 31); get(d[i++]); return { n, L }; };
const annexb = (b, D, key) => { const P = [Uint8Array.of(9, 0xf0)]; const own = []; for (let i = 0; i + D.n <= b.length;) {
    let l = 0;
    for (let k = 0; k < D.n; k++)
        l = l * 256 + b[i + k];
    i += D.n;
    const u = b.subarray(i, i + l), y = u[0] & 31;
    if (y !== 9 && y !== 7 && y !== 8)
        own.push(u);
    i += l;
} if (key)
    P.push(...D.L); P.push(...own); const o = new Uint8Array(P.reduce((s, u) => s + u.length + 4, 0)); let q = 0; for (const u of P) {
    o[q + 3] = 1;
    o.set(u, q + 4);
    q += u.length + 4;
} return o; };
const adts = (d, sr, ch) => { const n = d.length + 7, f = SR.indexOf(sr), b = new Uint8Array(n); b.set([0xff, 0xf1, 1 << 6 | f << 2 | ch >> 2, (ch & 3) << 6 | n >> 11, n >> 3 & 255, (n & 7) << 5 | 0x1f, 0xfc]); b.set(d, 7); return b; };
const SEG = 2, MAX = 3.2e6, MIN = 9e5;
const KEEP = 10 * 6e4, mem = { get() { try {
        return JSON.parse(localStorage.getItem('lvr'));
    }
    catch (e) { } }, set(v) { try {
        localStorage.setItem('lvr', JSON.stringify(v));
    }
    catch (e) { } } }, hash = u => { let h = 5381; for (const c of u)
    h = (h * 33 ^ c.charCodeAt(0)) >>> 0; return h; };
const lock = () => !navigator.locks ? Promise.resolve(() => { }) : new Promise(ok => navigator.locks.request('guru-live', { ifAvailable: true }, l => l ? new Promise(free => ok(free)) : ok(null)).catch(() => ok(() => { })));
export async function live(canvas, ac, node, url, onstat = () => { }, keep = null) {
    const free = await lock();
    if (!free)
        throw Error('この端末の、別のタブや画面で、もうライブを送っています。そちらを終わってから始めてください');
    try {
        return await make(canvas, ac, node, url, onstat, free, keep);
    }
    catch (e) {
        free();
        throw e;
    }
}
async function make(canvas, ac, node, url, onstat, free, keep) {
    await ac.audioWorklet.addModule('tap-worklet.js');
    let ac1 = { ...A(ac.sampleRate), bitrateMode: 'constant' };
    if (!(await AudioEncoder.isConfigSupported(ac1).catch(() => 0))?.supported)
        ac1 = A(ac.sampleRate);
    const W = canvas.height > canvas.width ? 720 : 1280, H = W === 720 ? 1280 : 720, same = () => canvas.width === W && canvas.height === H, cv = document.createElement('canvas');
    cv.width = W;
    cv.height = H;
    const cx = cv.getContext('2d', { alpha: false });
    const id = hash(url), old = mem.get(), back = old?.id === id && Date.now() - old.at < KEEP ? old : null, run = back?.run || 'g' + Date.now().toString(36);
    let base = 0, made = MAX, wall0 = back?.w || 0;
    const ts = new TS(), S = { state: 'inactive', sent: 0, lost: 0, wait: 0, fps: 0, kbps: 0, bad: 0, err: '' };
    let D, avcc, rate = MAX, vq = [], aq = [], cut = [], t0 = null, last = -1, nextKey = 0, lastA = -1, n = back?.n || 0, list = [], seq = 0, good = 0, plBusy = null, plAgain = false, ctl = new AbortController(), f0 = 0, fn = 0;
    const die = e => { if (S.state !== 'recording')
        return; S.err = '' + (e?.message || e); S.stop(); };
    const ve = new VideoEncoder({ output(c, m) { const d = m?.decoderConfig?.description; if (d) {
            avcc = new Uint8Array(d.buffer ? d.buffer.slice(d.byteOffset, d.byteOffset + d.byteLength) : d.slice(0));
            D = nal(avcc);
        } if (!D)
            return; const b = new Uint8Array(c.byteLength), key = c.type === 'key'; c.copyTo(b); if (key)
            cut.push(c.timestamp); vq.push({ t: c.timestamp, key, r: b, b: annexb(b, D, key) }); pack(); }, error: die });
    const ae = new AudioEncoder({ output(c) { const b = new Uint8Array(c.byteLength); c.copyTo(b); if (c.timestamp < 0)
            return; aq.push({ t: c.timestamp, r: b, b: adts(b, ac.sampleRate, 2) }); lastA = c.timestamp; pack(); }, error: die });
    const tap = new AudioWorkletNode(ac, 'tap', { numberOfOutputs: 0, channelCount: 2, channelCountMode: 'explicit' });
    const us = s => Math.round((s - t0) * 1e6), P = u => Math.round((u + base) * .09) + HZ;
    tap.port.onmessage = e => { if (S.state !== 'recording' || ae.state !== 'configured')
        return; if (t0 == null)
        return; const { t, d } = e.data, ut = us(t); if (ut < 0)
        return; const a = new AudioData({ format: 'f32-planar', sampleRate: ac.sampleRate, numberOfFrames: d.length / 2, numberOfChannels: 2, timestamp: ut, data: d }); ae.encode(a); a.close(); };
    function pack(end) {
        while (cut.length > 1 || end && cut.length) {
            const a = cut[0], z = cut[1] ?? (vq.length ? vq[vq.length - 1].t + 33333 : a);
            if (!end && lastA < z && vq[vq.length - 1].t < z + 6e5)
                return;
            cut.shift();
            const v = vq.filter(x => x.t < z), s = aq.filter(x => x.t < z);
            vq = vq.filter(x => x.t >= z);
            aq = aq.filter(x => x.t >= z);
            if (!v.length || end && !cut.length && z - a < 3e5)
                continue;
            try {
                keep?.(W, H, v, s, z, avcc);
            }
            catch (e) {
                console.error('録画', e);
                keep = null;
                S.krr = '' + (e.message || e);
            }
            ts.head();
            let i = 0;
            const au = to => { while (i < s.length && s[i].t < to) {
                const g = [s[i++]];
                while (i < s.length && g.length < 5 && s[i].t < to)
                    g.push(s[i++]);
                const b = new Uint8Array(g.reduce((q, x) => q + x.b.length, 0));
                let o = 0;
                for (const x of g) {
                    b.set(x.b, o);
                    o += x.b.length;
                }
                ts.pes(0x101, 0xc0, P(g[0].t), b);
            } };
            for (const x of v) {
                au(x.t);
                ts.pes(0x100, 0xe0, P(x.t), x.b, x.key);
            }
            au(z);
            push(ts.take(), (z - a) / 1e6);
        }
    }
    let gate = 0, line = Promise.resolve();
    function push(b, dur) { const s = { n: n++, dur, b, name: '' }; s.name = `${run}_${s.n}.ts`; list.push(s); mem.set({ id, run, n, w: wall0, at: Date.now() }); S.kbps = Math.round(b.length * 8 / dur / 1000); const w = list.filter(x => x.b); S.wait = w.length; if (w.length > 5) {
        w[0].b = null;
        w[0].gone = true;
        w[0].ctl?.abort();
        S.lost++;
    } if (w.length >= 3) {
        good = 0;
        tune(rate * .65);
    }
    else if (++good > 20) {
        good = 0;
        tune(rate * 1.25);
    } trim(); line = line.then(async () => { const w = gate - performance.now(); if (w > 0)
        await nap(w); if (ctl.signal.aborted || !s.b)
        return; gate = performance.now() + (S.state === 'recording' ? s.dur * 800 : 250); const t1 = performance.now(); await send(s); if (performance.now() - t1 > 3000)
        gate = performance.now() + s.dur * 800; }); }
    const tune = r => { r = Math.round(Math.max(MIN, Math.min(MAX, r))); if (Math.abs(r - rate) < 5e4 || ve.state !== 'configured')
        return; rate = r; }, setRate = () => { if (rate === made)
        return; made = rate; ve.configure(V(W, H, rate)); };
    const trim = () => { while (list.length && (list[0].gone || list.filter(x => !x.b && !x.gone).length > 2 && !list[0].b))
        seq = list.shift().n + 1; };
    const post = async (name, body, c) => { const k = setTimeout(() => c.abort(), 12000); try {
        await fetch(url + name, { method: 'POST', mode: 'no-cors', credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer', body, signal: c.signal });
    }
    finally {
        clearTimeout(k);
    } }, nap = t => new Promise(r => setTimeout(r, t));
    async function send(s) { for (let k = 0; s.b && !ctl.signal.aborted; k++) {
        s.ctl = new AbortController();
        try {
            await post(s.name, s.b, s.ctl);
            s.b = null;
            S.sent++;
            S.bad = 0;
            trim();
            S.wait = list.filter(x => x.b).length;
            await playlist();
            break;
        }
        catch (e) {
            if (s.gone)
                break;
            S.bad++;
            await nap(Math.random() * Math.min(3000, 250 * 2 ** k) + 100);
        }
    } onstat(S); }
    async function playlist() { if (plBusy) {
        plAgain = true;
        return plBusy;
    } plBusy = (async () => { do {
        plAgain = false;
        const L = list.filter(x => !x.gone);
        if (!L.length)
            break;
        const m = `#EXTM3U\n#EXT-X-VERSION:3\n#EXT-X-MEDIA-SEQUENCE:${L[0].n}\n#EXT-X-TARGETDURATION:${Math.max(4, ...L.map(x => Math.ceil(x.dur)))}\n` + L.map(x => `#EXTINF:${x.dur.toFixed(3)},\n${x.name}\n`).join('');
        for (let k = 0; k < 4; k++)
            try {
                await post(run + '.m3u8', new TextEncoder().encode(m), new AbortController());
                break;
            }
            catch (e) {
                S.bad++;
                await nap(200 * 2 ** k);
            }
    } while (plAgain); })(); await plBusy; plBusy = null; }
    Object.assign(S, {
        start() { ve.configure(V(W, H, rate)); ae.configure(ac1); S.state = 'recording'; node.connect(tap); f0 = ac.currentTime; },
        frame() { if (S.state !== 'recording' || ve.state !== 'configured')
            return; if (t0 == null) {
            t0 = ac.currentTime;
            if (back)
                base = Math.max(0, Date.now() - wall0) * 1000;
            else
                wall0 = Date.now();
        } const t = us(ac.currentTime); if (t <= last + 25000 || ve.encodeQueueSize > 3)
            return; last = t; let c = canvas; if (!same()) {
            const k = Math.max(W / canvas.width, H / canvas.height), w = canvas.width * k, h = canvas.height * k;
            cx.drawImage(canvas, (W - w) / 2, (H - h) / 2, w, h);
            c = cv;
        } const key = t >= nextKey; if (key) {
            nextKey = t + SEG * 1e6 - 15000;
            setRate();
        } const f = new VideoFrame(c, { timestamp: t, alpha: 'discard' }); try {
            ve.encode(f, { keyFrame: key });
        }
        finally {
            f.close();
        } fn++; if (ac.currentTime - f0 > 2) {
            S.fps = Math.round(fn / (ac.currentTime - f0));
            fn = 0;
            f0 = ac.currentTime;
            onstat(S);
        } },
        async stop() { if (S.state !== 'recording')
            return; S.state = 'inactive'; try {
            node.disconnect(tap);
        }
        catch (e) { } try {
            await Promise.race([Promise.all([ve.flush(), ae.flush()]), nap(1500)]);
            pack(true);
        }
        catch (e) { } for (const e of [ve, ae])
            try {
                e.close();
            }
            catch (x) { } S.onstop?.(); for (let k = 0; k < 40 && list.some(x => x.b); k++)
            await nap(200); await nap(300); ctl.abort(); free(); onstat(S); },
    });
    return S;
}
