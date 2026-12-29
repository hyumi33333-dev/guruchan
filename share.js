import * as THREE from './vendor/three/three.module.js';
const wait = (el, ev, ms) => new Promise((ok, ng) => { const t = setTimeout(() => ng(Error('時間切れ')), ms); el.addEventListener(ev, () => { clearTimeout(t); ok(); }, { once: true }); el.addEventListener('error', () => { clearTimeout(t); ng(Error('開けない形式です')); }, { once: true }); });
const shrink = (el, w, h, m) => { const k = Math.min(1, m / Math.max(w, h)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k)); c.getContext('2d').drawImage(el, 0, 0, c.width, c.height); return c; };
const isVideo = f => f.type.startsWith('video/') || !f.type && /\.(mp4|mov|m4v|webm)$/i.test(f.name);
export const LAY = { a: { name: 'いっしょに', tall: { box: [-.93, .93, -.04, .90], bust: [.92, 0, -.60], up: [.80, 0, -.56], full: [.50, 0, -.52] }, wide: { box: [-.96, .16, -.86, .86], bust: [.95, .58, -.04], up: [.85, .58, -.04], full: [.95, .58, 0] } }, b: { name: '大きく', tall: { box: [-.96, .96, -.34, .92], bust: [.56, .42, -.64], up: [.46, .42, -.66], full: [.36, .50, -.62] }, wide: { box: [-.97, .60, -.93, .93], bust: [.60, .76, -.42], up: [.50, .76, -.45], full: [.55, .78, -.42] } } };
export class Show {
    constructor(changed = () => { }) {
        this.items = [];
        this.now = null;
        this.k = 0;
        this.lay = 'a';
        this.sound = true;
        this.changed = changed;
        this.S = new THREE.Scene();
        this.C = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
        this.m = new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, uniforms: { map: { value: null }, sz: { value: new THREE.Vector2() }, a: { value: 1 }, u: { value: 8 } }, vertexShader: 'varying vec2 q;void main(){q=uv;gl_Position=vec4((modelMatrix*vec4(position,1.)).xy,0.,1.);}',
            fragmentShader: 'varying vec2 q;uniform sampler2D map;uniform vec2 sz;uniform float a,u;float box(vec2 p,vec2 b,float r){vec2 d=abs(p)-b+r;return length(max(d,0.))+min(max(d.x,d.y),0.)-r;}void main(){float m=u*3.;vec2 p=(q-.5)*(sz+2.*m),h=sz*.5;float o=box(p,h,u*2.4),i=box(p,h-u,u*1.5),sh=(1.-smoothstep(-m*.4,m*.95,box(p+vec2(0.,u*.7),h,u*2.4)))*.42;vec3 c=mix(vec3(1.,.992,.97),texture2D(map,clamp((p+h-u)/(sz-2.*u),0.,1.)).rgb,1.-smoothstep(-.6,.6,i));float e=1.-smoothstep(-.6,.6,o);gl_FragColor=vec4(mix(vec3(.08,.03,.10),c,e),mix(sh,1.,e)*a);}' });
        this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.m);
        this.mesh.frustumCulled = false;
        this.S.add(this.mesh);
    }
    async add(files) { const bad = []; for (const f of files) {
        const url = URL.createObjectURL(f), it = { video: isVideo(f), url };
        try {
            if (it.video) {
                const v = document.createElement('video');
                v.muted = v.playsInline = true;
                v.preload = 'auto';
                v.src = url;
                const got = wait(v, 'loadeddata', 9000);
                v.load();
                await got;
                if (v.duration > .4) {
                    const s = wait(v, 'seeked', 3000);
                    v.currentTime = Math.min(.3, v.duration / 3);
                    await s.catch(() => { });
                }
                it.w = v.videoWidth;
                it.h = v.videoHeight;
                if (!it.w)
                    throw Error('映像がありません');
                it.thumb = shrink(v, it.w, it.h, 480);
                it.sec = v.duration;
                v.removeAttribute('src');
                v.load();
            }
            else {
                const im = new Image(), got = wait(im, 'load', 15000);
                im.src = url;
                await got;
                it.pic = shrink(im, im.naturalWidth, im.naturalHeight, 1600);
                it.w = it.pic.width;
                it.h = it.pic.height;
                it.thumb = shrink(it.pic, it.w, it.h, 160);
                URL.revokeObjectURL(url);
            }
            this.items.push(it);
        }
        catch (e) {
            URL.revokeObjectURL(url);
            bad.push(f.name);
        }
    } this.changed(); return bad; }
    static get canScreen() { return !!navigator.mediaDevices?.getDisplayMedia; }
    async screen() {
        const st = await navigator.mediaDevices.getDisplayMedia({ video: { displaySurface: 'window', width: { max: 1920 }, height: { max: 1200 }, frameRate: { ideal: 24, max: 30 } }, audio: false, selfBrowserSurface: 'exclude', surfaceSwitching: 'include' }), tr = st.getVideoTracks()[0], v = document.createElement('video');
        try {
            tr.contentHint = 'detail';
        }
        catch (e) { }
        v.muted = v.playsInline = true;
        v.srcObject = st;
        const got = wait(v, 'loadeddata', 9000);
        v.play().catch(() => { });
        try {
            await got;
        }
        catch (e) {
            tr.stop();
            throw e;
        }
        for (const o of this.items.filter(i => i.live))
            this.drop(o);
        const mini = document.createElement('canvas');
        mini.width = mini.height = 116;
        const it = { live: tr, el: v, mini, w: v.videoWidth, h: v.videoHeight };
        this.peek(it);
        tr.addEventListener('ended', () => { const was = this.on && this.now === it; this.drop(it); this.lost?.(was); });
        this.items.unshift(it);
        this.changed();
        return it;
    }
    peek(it) { const c = it.mini.getContext('2d'), k = 116 / Math.max(it.w, it.h); c.fillStyle = '#26323a'; c.fillRect(0, 0, 116, 116); c.drawImage(it.el, (116 - it.w * k) / 2, (116 - it.h * k) / 2, it.w * k, it.h * k); it.at = performance.now(); }
    drop(it) { it.live.stop(); if (this.now === it) {
        this.hide();
        this.k = 0;
        this.now = null;
        this.T?.dispose();
        this.T = this.m.uniforms.map.value = null;
    } it.el.srcObject = null; this.items = this.items.filter(i => i !== it); this.changed(); }
    tex(it) { const v = it.el; v.width = it.w; v.height = it.h; const T = new THREE.VideoTexture(v); T.colorSpace = THREE.NoColorSpace; T.generateMipmaps = true; T.minFilter = THREE.LinearMipmapLinearFilter; return T; }
    play(it, at = 0) { const v = this.v = document.createElement('video'); v.playsInline = true; v.src = it.url; v.muted = !this.sound; if (at)
        v.currentTime = at; if (this.ac && this.sound)
        try {
            this.node = this.ac.createMediaElementSource(v);
            this.node.connect(this.to);
        }
        catch (e) {
            v.muted = true;
        } v.onplaying = () => this.hold?.(!v.muted); v.onpause = v.onended = () => this.hold?.(false); v.play().catch(() => { if (this.v !== v)
        return; v.muted = true; v.play().catch(() => { }); }); const P = new THREE.CanvasTexture(it.thumb); P.colorSpace = THREE.NoColorSpace; const first = () => { if (this.v !== v)
        return; const T = new THREE.VideoTexture(v); T.colorSpace = THREE.NoColorSpace; this.T?.dispose(); this.T = this.m.uniforms.map.value = T; }; v.requestVideoFrameCallback ? v.requestVideoFrameCallback(first) : v.addEventListener('timeupdate', first, { once: true }); return P; }
    stop() { const v = this.v; if (v) {
        v.onpause = v.onended = v.onplaying = null;
        v.pause();
        try {
            this.node?.disconnect();
        }
        catch (e) { }
        v.removeAttribute('src');
        v.load();
        this.hold?.(false);
    } this.v = this.node = null; }
    show(it) { this.stop(); this.T?.dispose(); this.now = it; this.on = true; if (it.live)
        this.T = this.tex(it);
    else if (it.video)
        this.T = this.play(it);
    else {
        this.T = new THREE.CanvasTexture(it.pic);
        this.T.colorSpace = THREE.NoColorSpace;
    } this.m.uniforms.map.value = this.T; this.k = Math.min(this.k, .4); this.changed(); }
    hide() { this.on = false; this.stop(); this.changed(); }
    toggle(it) { this.on && this.now === it ? this.hide() : this.show(it); }
    clear() { this.hide(); this.k = 0; this.now = null; for (const i of this.items)
        if (i.live) {
            i.live.stop();
            i.el.srcObject = null;
        }
        else if (i.video)
            URL.revokeObjectURL(i.url); this.items = []; this.T?.dispose(); this.T = this.m.uniforms.map.value = null; this.changed(); }
    wire(ac, to, hold) { this.stopAt(() => { this.ac = ac; this.to = to && lim(ac, to); this.hold = hold; }); }
    stopAt(f) { const v = this.v, t = v?.currentTime || 0, go = v && !v.ended; if (go)
        this.stop(); f(); if (go) {
        this.T?.dispose();
        this.T = this.m.uniforms.map.value = this.play(this.now, t);
    } }
    setSound(on) { this.sound = on; if (this.v)
        this.stopAt(() => { }); }
    get active() { return this.k > .001 && !!this.T; }
    update(dt) { this.k = Math.max(0, Math.min(1, this.k + (this.on ? dt : -dt) / .32)); if (!this.k && !this.on && this.now) {
        this.now = null;
    } for (const it of this.items)
        if (it.live) {
            const v = it.el;
            if (v.videoWidth && (v.videoWidth !== it.w || v.videoHeight !== it.h)) {
                it.w = v.videoWidth;
                it.h = v.videoHeight;
                if (this.now === it) {
                    this.T?.dispose();
                    this.T = this.m.uniforms.map.value = this.tex(it);
                }
            }
            if (this.now === it && v.readyState >= 2)
                this.T.needsUpdate = true;
            if (performance.now() - it.at > 1000 && v.readyState >= 2)
                this.peek(it);
        } }
    layout(tall, view) { return this.on ? LAY[this.lay][tall ? 'tall' : 'wide'][view] : null; }
    draw(R, W, H) { const [l, r, b, t] = LAY[this.lay][H > W ? 'tall' : 'wide'].box, bw = (r - l) * W / 2, bh = (t - b) * H / 2, u = Math.max(4, Math.min(W, H) * .011), it = this.now, k = Math.min((bw - 2 * u) / it.w, (bh - 2 * u) / it.h), e = 1 - (1 - this.k) ** 3, z = .86 + .14 * e, w = (it.w * k + 2 * u), h = (it.h * k + 2 * u); this.m.uniforms.sz.value.set(w, h); this.m.uniforms.u.value = u; this.m.uniforms.a.value = e; this.mesh.scale.set((w + 6 * u) * 2 / W * z, (h + 6 * u) * 2 / H * z, 1); this.mesh.position.set((l + r) / 2, (b + t) / 2, 0); R.render(this.S, this.C); }
}
const lim = (ac, to) => { const g = ac.createGain(), c = ac.createDynamicsCompressor(); g.gain.value = .8; c.threshold.value = -12; c.ratio.value = 12; c.attack.value = .003; c.release.value = .2; g.connect(c).connect(to); return g; };
