/* Waffen, die auf der Karte liegen: schweben, drehen sich langsam, darunter ein Ring. */
import * as THREE from 'three';
import { gunFull } from './viewmodel.js';
import { gunMaterial, instanced } from './skinlook.js';
import { WEAPONS } from '../shared/const.js';

const MAX = 64;
const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3(), v = new THREE.Vector3(), c = new THREE.Color();
// Leicht = weiß, stark = gelb, Sprengkram = rot
const RING = WEAPONS.map((w) => (w.kind === 'proj' ? 0xff6a3a : w.dmg * w.pellets >= 40 ? 0xffc21a : 0xe8f0f5));

export class Items {
  constructor(view) {
    this.view = view; this.map = new Map(); this.guns = []; this.mat = gunMaterial(); this.t = 0;
    const g = new THREE.RingGeometry(0.62, 1, 40, 1).rotateX(-Math.PI / 2), a = new Float32Array(g.attributes.position.count * 3);
    for (let i = 0; i < a.length / 3; i++) { const r = Math.hypot(g.attributes.position.getX(i), g.attributes.position.getZ(i)); a.fill(r > 0.8 ? 1 : 0, i * 3, i * 3 + 3); }
    g.setAttribute('color', new THREE.BufferAttribute(a, 3));
    this.ring = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }), MAX);
    this.ring.frustumCulled = false; this.ring.count = 0; this.ring.setColorAt(0, c.set(0xffffff)); view.scene.add(this.ring);
  }
  mesh(w) {
    let g = this.guns[w];
    if (!g) {
      g = this.guns[w] = instanced(gunFull(w), this.mat, MAX, 'aSkin'); g.castShadow = true; g.count = 0;
      g.geometry.computeBoundingBox(); g.userData.c = g.geometry.boundingBox.getCenter(new THREE.Vector3()); this.view.scene.add(g);
    }
    return g;
  }
  /* Kommt auch noch einmal, wenn der Boden darunter weg ist */
  add(id, w, x, y, z) { const o = this.map.get(id); this.map.set(id, { id, w, x, y, z, t0: o ? o.t0 : this.t, ph: (id * 2.4) % 6.283 }); }
  remove(id) { const i = this.map.get(id); this.map.delete(id); return i; }
  clear() { this.map.clear(); this.update(0); }
  /* Das nächste in Reichweite, gerechnet wie auf dem Server */
  near(x, y, z, r = 1.6) {
    let best = null, b = r;
    for (const i of this.map.values()) { const d = Math.hypot(i.x - x, i.z - z); if (d < b && Math.abs(i.y - y) <= r) { b = d; best = i; } }
    return best;
  }
  update(dt) {
    this.t += dt;
    for (const g of this.guns) if (g) g.count = 0;
    let n = 0;
    for (const i of this.map.values()) {
      if (n >= MAX) break;
      const g = this.mesh(i.w), k = Math.min(1, 0.3 + (this.t - i.t0) * 4), a = this.t * 0.9 + i.ph;
      q.setFromEuler(e.set(0, a, 0.12)); s.setScalar(1.7 * k);
      v.copy(g.userData.c).multiply(s).applyQuaternion(q);
      m.compose(p.set(i.x - v.x, i.y + 0.72 + Math.sin(this.t * 1.8 + i.ph) * 0.06 - v.y, i.z - v.z), q, s); g.setMatrixAt(g.count++, m);
      const r = 0.52 + Math.sin(this.t * 2.6 + i.ph) * 0.04;
      m.makeScale(r, 1, r).setPosition(i.x, i.y + 0.05, i.z); this.ring.setMatrixAt(n, m); this.ring.setColorAt(n++, c.set(RING[i.w]));
    }
    for (const g of [...this.guns, this.ring]) if (g) { g.visible = g.count > 0; g.instanceMatrix.needsUpdate = true; }
    this.ring.count = n; this.ring.visible = n > 0; this.ring.instanceColor.needsUpdate = true;
  }
}
