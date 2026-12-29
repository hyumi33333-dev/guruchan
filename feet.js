// 足もとの影：体の下のうすい影と、足の裏にぴったり付く濃い影。足が上がると、小さく・うすくなる（床に立って見えるように）
import * as THREE from './vendor/three/three.module.js';
let T; const tex = () => { if (T) return T; const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 4, 64, 64, 64); for (const [p, a] of [[0, 1], [.35, .86], [.62, .42], [.82, .12], [1, 0]]) g.addColorStop(p, `rgba(255,255,255,${a})`); x.fillStyle = g; x.fillRect(0, 0, 128, 128); return T = new THREE.CanvasTexture(c); };
const vA = new THREE.Vector3();
export class Feet {
  // bones：足首の骨（右・左）、o：{ w, d 影の大きさ, z 足首から足のまん中まで, body [横, 奥, 濃さ], color }
  constructor(group, bones, o) { this.o = o; this.b = bones; this.group = group; const G = this.gd = new THREE.Group(), mk = (w, d, a, y) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshBasicMaterial({ map: tex(), color: o.color, transparent: true, opacity: a, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.position.y = y; m.renderOrder = -1; G.add(m); return m; }; this.body = mk(o.body[0], o.body[1], o.body[2], -1.004); this.f = bones.map(() => mk(o.w, o.d, .8, -1.001)); group.add(G); }
  update() { const o = this.o; let sx = 0, sz = 0; this.b.forEach((b, i) => { b.updateWorldMatrix(true, false); vA.setFromMatrixPosition(b.matrixWorld); this.group.worldToLocal(vA); this.y0 ??= vA.y; const h = Math.max(0, vA.y - this.y0), k = Math.max(0, 1 - h * 3.2), m = this.f[i], s = 1 + h * .8; m.position.x = vA.x; m.position.z = vA.z + o.z; m.scale.set(s, s, 1); m.material.opacity = .8 * k * k; sx += vA.x / 2; sz += vA.z / 2; }); this.body.position.x = sx; this.body.position.z = sz + o.z; }
}
