import * as THREE from './vendor/three/three.module.js';
const tex = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
function neon(g, col, w, path) { g.lineJoin = g.lineCap = 'round'; for (const [k, a, b] of [[5, .10, 60], [2.6, .22, 30], [1, 1, 14]]) {
    g.globalAlpha = a;
    g.shadowColor = col;
    g.shadowBlur = b;
    g.strokeStyle = col;
    g.lineWidth = w * k;
    path();
    g.stroke();
} g.globalAlpha = .75; g.shadowBlur = 0; g.strokeStyle = '#fff'; g.lineWidth = w * .3; path(); g.stroke(); g.globalAlpha = 1; }
export function makeStage() {
    const G = new THREE.Group(), mb = o => new THREE.MeshBasicMaterial(o);
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(8, 4.5), mb({ map: tex(2048, 1152, (g, W, H) => {
            const b = g.createLinearGradient(0, 0, 0, H);
            b.addColorStop(0, '#190930');
            b.addColorStop(.6, '#26094a');
            b.addColorStop(1, '#360b5c');
            g.fillStyle = b;
            g.fillRect(0, 0, W, H);
            const M = '#ff2fd0', P = '#9a3cff', C = '#19e3f2';
            neon(g, M, 9, () => { g.beginPath(); g.arc(560, 560, 330, 0, 7); });
            neon(g, P, 8, () => { g.beginPath(); g.arc(470, 520, 250, 0, 7); });
            const bub = (x, y, w, h, r, col) => neon(g, col, 7, () => { g.beginPath(); g.moveTo(x + r, y); g.lineTo(x + w - r, y - 14); g.quadraticCurveTo(x + w, y - 14, x + w, y + r); g.lineTo(x + w - 6, y + h - r); g.quadraticCurveTo(x + w - 6, y + h, x + w - r, y + h); g.lineTo(x + w * .42, y + h); g.lineTo(x + w * .24, y + h + 46); g.lineTo(x + w * .26, y + h); g.lineTo(x + r, y + h); g.quadraticCurveTo(x, y + h, x, y + h - r); g.lineTo(x, y + r); g.quadraticCurveTo(x, y, x + r, y); });
            bub(1290, 210, 330, 180, 40, M);
            bub(1420, 500, 210, 110, 28, P);
            for (const [x, d] of [[330, 1], [1710, -1]])
                for (const k of [0, 90])
                    neon(g, C, 7, () => { g.beginPath(); g.moveTo(x - (260 - k) * d, H - 40); g.lineTo(x, H - 400 + k * 1.2); g.lineTo(x + (260 - k) * d, H - 40); });
            neon(g, C, 9, () => { g.beginPath(); g.moveTo(-20, H - 22); g.lineTo(W + 20, H - 22); });
        }) }));
    wall.position.set(0, 1.25, -2.3);
    G.add(wall);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(8, 7), mb({ transparent: true, opacity: .80, map: tex(2048, 1792, (g, W, H) => { const n = 16, s = W / n; for (let i = 0; i < n; i++)
            for (let j = 0; j < H / s; j++) {
                g.fillStyle = (i + j) % 2 ? '#150a2c' : '#3a1a5e';
                g.fillRect(i * s, j * s, s + 1, s + 1);
            } g.globalCompositeOperation = 'lighter'; for (const [x, w, c, a] of [[330, 90, '255,40,200', .5], [560, 60, '150,60,255', .5], [760, 40, '20,220,240', .32], [1120, 44, '255,40,200', .30], [1400, 90, '255,40,200', .5], [1640, 60, '20,220,240', .42], [1800, 80, '150,60,255', .5], [160, 60, '20,220,240', .42]]) {
            const L = g.createLinearGradient(0, 0, 0, H * .72);
            L.addColorStop(0, `rgba(${c},${a})`);
            L.addColorStop(1, `rgba(${c},0)`);
            g.fillStyle = L;
            for (const k of [1, .5]) {
                g.fillRect(x - w * k, 0, w * 2 * k, H * .72);
            }
        } g.strokeStyle = 'rgba(200,150,255,.18)'; g.lineWidth = 3; for (let i = 0; i <= n; i++) {
            g.beginPath();
            g.moveTo(i * s, 0);
            g.lineTo(i * s, H);
            g.moveTo(0, i * s);
            g.lineTo(W, i * s);
            g.stroke();
        } }) }));
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, -1.006, 1.2);
    G.add(floor);
    return { group: G, wall, floor };
}
export function drawStage(R, S, C, st, av) { const g = av.group, bg = S.background; st.wall.visible = true; st.floor.visible = false; if (av.gd)
    av.gd.visible = false; g.scale.y = -1; g.position.y = -2.012; R.autoClear = true; R.render(S, C); g.scale.y = 1; g.position.y = 0; st.wall.visible = false; st.floor.visible = true; if (av.gd)
    av.gd.visible = true; S.background = null; R.autoClear = false; R.clearDepth(); R.render(S, C); R.autoClear = true; S.background = bg; }
