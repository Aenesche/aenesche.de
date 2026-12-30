/* Vorschau im Menü: Waffe oder Figur auf dem Drehteller, dazu kleine Bilder fürs Inventar. */
import * as THREE from 'three';
import { Actors } from './actors.js';
import { gunFull } from './viewmodel.js';
import { gunMaterial, instanced, tickSkins } from './skinlook.js';

class Stage {
  constructor(canvas, keep) {
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: !!keep });
    r.setClearColor(0, 0);
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(28, 1, 0.05, 30);
    const key = new THREE.DirectionalLight(0xffe6c0, 3.1), rim = new THREE.DirectionalLight(0x7fb4ff, 1.7);
    key.position.set(2, 3, 3); rim.position.set(-2.5, 1.5, -2.5);
    this.scene.add(key, rim, new THREE.HemisphereLight(0xe2ecff, 0x7a6a5c, 1.5));
    this.actors = new Actors(this, 1);
    this.mat = gunMaterial(); this.guns = [];
    this.pivot = new THREE.Group(); this.scene.add(this.pivot);
    this.list = []; this.gun = null;
  }
  weapon(w, skin) {
    this.list = [];
    if (this.gun) this.gun.visible = false;
    let g = this.guns[w];
    if (!g) {
      g = this.guns[w] = instanced(gunFull(w), this.mat, 1, 'aSkin');
      g.geometry.computeBoundingBox();
      const c = g.geometry.boundingBox.getCenter(new THREE.Vector3());
      g.setMatrixAt(0, new THREE.Matrix4().makeTranslation(-c.x, -c.y, -c.z));
      g.userData.size = g.geometry.boundingBox.getSize(new THREE.Vector3());
      this.pivot.add(g);
    }
    g.visible = true; g.geometry.attributes.aSkin.array[0] = skin || 0; g.geometry.attributes.aSkin.needsUpdate = true;
    this.gun = g;
  }
  character(char, outfit, w = 0, skin = 0) {
    if (this.gun) { this.gun.visible = false; this.gun = null; }
    this.list = [{ id: 1, x: 0, y: 0, z: 0, yaw: 0, pitch: 0, fl: 8, w, skin, char, outfit, bot: false, mark: false, speed: 0, phase: 0 }];
  }
  draw(angle, close) {
    const c = this.camera, half = Math.tan((c.fov / 2) * Math.PI / 180);
    if (this.gun) {
      const s = this.gun.userData.size;
      const d = Math.max((s.z * 0.56 + 0.02) / (half * c.aspect), (s.y * 0.68 + 0.02) / half) + 0.1;
      c.position.set(0, d * 0.16, d * 0.99); c.lookAt(0, 0, 0);
      this.pivot.rotation.y = angle;
    } else {
      const e = this.list[0]; if (e) e.yaw = angle;
      if (close) { c.position.set(0, 1.6, 3.25); c.lookAt(0, 1.5, 0); }
      else { const d = Math.max(1.3 / half, 0.85 / (half * c.aspect)) + 0.35; c.position.set(0, 1.4, d); c.lookAt(0, 1.1, 0); }
    }
    tickSkins();
    this.actors.update(0, this.list);
    this.renderer.render(this.scene, c);
  }
  size(w, h, pr) { this.renderer.setPixelRatio(pr); this.renderer.setSize(w, h, false); this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); }
}

export class Preview {
  constructor(canvas) { this.canvas = canvas; this.s = new Stage(canvas); this.t = 0; this.raf = 0; this.w = this.h = 0; }
  weapon(w, skin) { if (!this.s.gun) this.t = 0; this.s.weapon(w, skin); }
  character(char, outfit, weapon, skin) { if (this.s.gun) this.t = 0; this.s.character(char, outfit, weapon, skin); }
  start() {
    if (this.raf || !this.s) return;
    let last = performance.now();
    const loop = (now) => {
      this.raf = requestAnimationFrame(loop);
      this.t += Math.min(0.1, (now - last) / 1000); last = now;
      const w = this.canvas.clientWidth, h = this.canvas.clientHeight;
      if (!w || !h) return;
      if (w !== this.w || h !== this.h) { this.w = w; this.h = h; this.s.size(w, h, Math.min(devicePixelRatio || 1, 2)); }
      this.s.draw(this.s.gun ? -1.1 + this.t * 0.6 : Math.PI + 0.45 + Math.sin(this.t * 0.5) * 0.9);
    };
    this.raf = requestAnimationFrame(loop);
  }
  stop() { cancelAnimationFrame(this.raf); this.raf = 0; }
  dispose() { this.stop(); if (this.s) { this.s.renderer.dispose(); this.s.renderer.forceContextLoss(); this.s = null; } }
}

let shop = null, queue = Promise.resolve();
const cache = new Map();
export function thumb(o) {
  const key = o.type === 'weapon' ? `w${o.w}.${o.skin}` : `o${o.outfit}.${o.char || 0}`;
  if (cache.has(key)) return cache.get(key);
  const job = queue.then(async () => {
    await new Promise((r) => setTimeout(r)); // Menü zwischendurch atmen lassen
    if (!shop) { shop = new Stage(document.createElement('canvas'), true); shop.size(256, 160, 1); }
    if (o.type === 'weapon') { shop.weapon(o.w, o.skin); shop.draw(1.2); } else { shop.character(o.char || 0, o.outfit, 0, 0); shop.draw(Math.PI + 0.5, true); }
    return shop.renderer.domElement.toDataURL('image/webp', 0.85);
  });
  queue = job.catch(() => {});
  cache.set(key, job);
  job.catch(() => cache.delete(key));
  return job;
}
