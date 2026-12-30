/* Zeigt die fallenden Gebäudeteile. Lagen kommen 30-mal pro Sekunde vom Server
   und werden wie die Mitspieler leicht verzögert und weich dargestellt. */
import * as THREE from 'three';
import { VOX, MATS } from '../shared/const.js';
import { makeBody, splitBody, bakeBody, childPose } from '../shared/bodies.js';
import { meshBox } from './mesher.js';

const COL = MATS.map((m) => new THREE.Color(m ? m.color : 0));
const R = (a) => (Math.random() - 0.5) * 2 * a;
const q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), v0 = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), back = new THREE.Matrix4();

export class BodyView {
  constructor(view, fx, hooks = {}) {
    this.view = view; this.fx = fx; this.h = hooks;
    this.map = new Map();     // id -> Körper mit Netz und Lagepuffer
    this.dying = [];          // schon zerbrochen, aber noch kurz im Bild
    this.lastT = 0;
  }

  mesh(b, from) {
    const { g, sx, sy, sz, ox, oy, oz } = b, L = sx * sz;
    // Netz in den ursprünglichen Weltkoordinaten, damit Ziegel und Bretter nicht springen
    const m = meshBox((x, y, z) => {
      x -= ox; y -= oy; z -= oz;
      return x < 0 || y < 0 || z < 0 || x >= sx || y >= sy || z >= sz ? 0 : g[x + z * sx + y * L];
    }, ox, oy, oz, ox + sx, oy + sy, oz + sz);
    b.meshes = [];
    for (const [geo, mat] of [[m.solid, this.view.matSolid], [m.glass, this.view.matGlass]]) if (geo) {
      const o = new THREE.Mesh(geo, mat);
      o.matrixAutoUpdate = false; o.castShadow = mat === this.view.matSolid; o.receiveShadow = true;
      if (!o.castShadow) o.renderOrder = 2;
      this.view.scene.add(o); b.meshes.push(o);
    }
    b.from = from; b.vy = 0; b.quiet = 0;
    b.buf = [{ T: from, x: b.x, y: b.y, z: b.z, qx: b.qx, qy: b.qy, qz: b.qz, qw: b.qw }];
    this.place(b, b.buf[0], b.buf[0], 0);
    this.map.set(b.id, b);
  }
  drop(b) { for (const o of b.meshes) { this.view.scene.remove(o); o.geometry.dispose(); } b.meshes = []; }

  place(b, p, n, f) {
    q0.set(p.qx, p.qy, p.qz, p.qw); q1.set(n.qx, n.qy, n.qz, n.qw);
    q0.slerp(q1, f);
    v0.set(p.x + (n.x - p.x) * f, p.y + (n.y - p.y) * f, p.z + (n.z - p.z) * f);
    back.makeTranslation(-(b.ox + b.cx) * VOX, -(b.oy + b.cy) * VOX, -(b.oz + b.cz) * VOX);
    for (const o of b.meshes) { o.matrix.compose(v0, q0, one).multiply(back); o.matrixWorldNeedsUpdate = true; }
  }

  add(id, comp) { const o = this.map.get(id); if (o) this.drop(o); this.mesh(makeBody(id, comp), 0); }
  full(bodies) { this.clear(); for (const b of bodies) this.mesh(b, 0); }

  poses(tick, list) {
    this.lastT = tick;
    for (const p of list) {
      const b = this.map.get(p.id);
      if (!b) continue;
      p.T = tick;
      const l = b.buf[b.buf.length - 1];
      if (b.buf.length > 1 || l.T) {
        const vy = (p.y - l.y) / Math.max(1, tick - l.T) * 60;
        b.quiet--;
        // plötzlich gebremst: das war ein Aufprall
        if (b.vy < -3.5 && vy > b.vy * 0.45 && b.quiet <= 0) { b.quiet = 10; b.thud = { T: tick, v: -b.vy }; }
        b.vy = vy;
      }
      b.buf.push(p); if (b.buf.length > 16) b.buf.shift();
      // Lage für die nächste Bruchrechnung merken
      b.x = p.x; b.y = p.y; b.z = p.z; b.qx = p.qx; b.qy = p.qy; b.qz = p.qz; b.qw = p.qw;
    }
  }

  split(id, seed, baseId) {
    const b = this.map.get(id);
    if (!b) return;
    const { parts, dust } = splitBody(b, seed), at = this.lastT + 1;
    this.map.delete(id);
    b.until = at; b.dust = dust; this.dying.push(b);
    parts.forEach((p, i) => {
      childPose(b, p); p.id = baseId + i;
      this.mesh(p, at);
      for (const o of p.meshes) o.visible = false;
    });
  }

  /* Rechnet das Liegenbleiben nach und verändert die Welt, gibt die neuen Blöcke zurück */
  bake(id, pose, world) {
    const b = this.map.get(id);
    if (!b) return [];
    this.map.delete(id); this.drop(b);
    const placed = bakeBody(world, b, pose);
    // ein bisschen Staub kaschiert das Einrasten
    for (let k = 0; k < Math.min(8, 2 + b.n / 200); k++) this.puff(b, pose[0], pose[1] - b.rad * 0.4, pose[2], b.rad * 0.7, 0.8, 1.6);
    return placed;
  }

  puff(b, x, y, z, spread, v, size) {
    const a = Math.random() * 6.283, r = Math.sqrt(Math.random()) * spread, t = 0.92 + Math.random() * 0.16;
    this.fx.puff(x + Math.cos(a) * r, Math.max(2.1, y + Math.random()), z + Math.sin(a) * r, Math.cos(a) * v, 0.4 + Math.random() * 1.5, Math.sin(a) * v, size * (0.7 + Math.random() * 0.6), 1.5 + Math.random() * 1.8, 0.6 * t, 0.545 * t, 0.47 * t);
  }

  thud(b, v) {
    const m = b.meshes[0]; if (!m) return;
    v0.set((b.ox + b.cx) * VOX, (b.oy + b.cy) * VOX, (b.oz + b.cz) * VOX).applyMatrix4(m.matrix);
    const { x, y, z } = v0, e = m.matrix.elements, half = (Math.abs(e[1]) * b.sx + Math.abs(e[5]) * b.sy + Math.abs(e[9]) * b.sz) * VOX * 0.5;
    const wide = Math.min(9, b.rad * 0.75), n = Math.min(34, 5 + b.n / 60);
    for (let k = 0; k < n; k++) this.puff(b, x, y - half + 0.3, z, wide, 1.5 + v * 0.35, Math.min(5, 1.1 + Math.sqrt(b.n) * 0.05));
    const cam = this.view.camera.position, d = Math.hypot(cam.x - x, cam.z - z);
    this.fx.shake = Math.min(1, this.fx.shake + Math.max(0, 1 - d / 45) * Math.min(0.9, (b.n * v) / 9000));
    this.h.onThud?.(x, y - half, z, b.n);
  }

  crumbs(b) {
    const m = b.meshes[0]; if (!m) return;
    const d = b.dust, n = d.length / 4, step = Math.max(1, n / 130);
    for (let k = 0; k < n; k += step) {
      const o = (k | 0) * 4;
      v0.set((b.ox + d[o] + 0.5) * VOX, (b.oy + d[o + 1] + 0.5) * VOX, (b.oz + d[o + 2] + 0.5) * VOX).applyMatrix4(m.matrix);
      this.fx.cube(v0.x, v0.y, v0.z, R(4), Math.random() * 4.5, R(4), 0.16 + Math.random() * 0.3, 1.6 + Math.random() * 2.2, COL[d[o + 3]]);
    }
  }

  update(renderTick) {
    for (let i = this.dying.length - 1; i >= 0; i--) {
      const b = this.dying[i];
      if (renderTick < b.until) { this.move(b, renderTick); continue; }
      const l = b.buf[b.buf.length - 1];
      this.place(b, l, l, 0); this.crumbs(b); this.thud(b, Math.max(5, -b.vy)); this.drop(b);
      this.dying.splice(i, 1);
    }
    for (const b of this.map.values()) {
      if (b.from) { const on = renderTick >= b.from; for (const o of b.meshes) o.visible = on; if (!on) continue; b.from = 0; }
      this.move(b, renderTick);
      if (b.thud && renderTick >= b.thud.T) { this.thud(b, b.thud.v); b.thud = null; }
    }
  }
  move(b, T) {
    const f = b.buf;
    let i = f.length - 1;
    while (i > 0 && f[i].T > T) i--;
    const p = f[i], n = f[i + 1] || p;
    this.place(b, p, n, n === p ? 0 : p.T ? Math.max(0, Math.min(1, (T - p.T) / (n.T - p.T))) : Math.max(0, Math.min(1, 1 - (n.T - T) / 2)));
  }

  clear() {
    for (const b of this.map.values()) this.drop(b);
    for (const b of this.dying) this.drop(b);
    this.map.clear(); this.dying.length = 0;
  }
}
