import { Voice, NewVoice } from './voice-worklet.js?12';
let v, nv, port, dl = 0, tn = 0, bad = 0;
onmessage = e => { const d = e.data; if (d.wasm) {
    try {
        v = new Voice(d.sr, {});
        nv = new NewVoice(d.sr, v, d.wasm);
        nv.gi = d.gi;
        nv.go = d.go;
        if (d.lm) {
            nv.lm = d.lm;
            nv.n = 300;
        }
        nv.weights(d.w);
        while (nv.h)
            nv.fill();
        if (!nv.ok)
            throw Error('重みの大きさがちがいます');
        nv.spk = d.nv;
        nv.start();
        port = d.port;
        port.onmessage = run;
        postMessage({ ready: 1 });
    }
    catch (x) {
        postMessage({ err: String(x.message || x) });
    }
    return;
} if (d.nv !== undefined && nv && d.nv !== nv.spk) {
    nv.spk = d.nv;
    nv.tune();
} };
const run = e => { const a = e.data, t = performance.now(); for (let i = 0; i < a.length; i += 128) {
    const x = a.subarray(i, i + 128), o = new Float32Array(128);
    v.only(x, 128);
    nv.run(o);
    x.set(o);
} port.postMessage(a, [a.buffer]); dl += performance.now() - t; if ((tn += a.length) >= v.sr * 3) {
    const q = dl / 1000 / (tn / v.sr);
    bad = q > .95 ? bad + 1 : 0;
    postMessage({ load: q, lm: nv.n > 200 ? nv.lm : undefined, slow: bad > 1 ? 1 : 0 });
    dl = tn = 0;
} };
