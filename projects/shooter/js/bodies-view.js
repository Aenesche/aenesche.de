/* Zeigt die fallenden Gebäudeteile. Lagen kommen 30-mal pro Sekunde vom Server
   und werden wie die Mitspieler leicht verzögert und weich dargestellt. */
import * as THREE from 'three';
import { W, H, D, VOX, MATS } from '../shared/const.js';
import { makeBody, splitBody, bakeBody, childPose, rotation } from '../shared/bodies.js';
import { meshBox } from './mesher.js';

const COL = MATS.map((m) => new THREE.Color(m ? m.color : 0));
const WD = W * D, SLOTS = 70;
const R = (a) => (Math.random() - 0.5) * 2 * a;
const q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), v0 = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), back = new THREE.Matrix4();

export class BodyView {
  constructor(view, fx, hooks = {}) {
    this.view = view; this.fx = fx; this.h = hooks;
    this.map = new Map();     // id -> Körper mit Netz und Lagepuffer
    this.dying = [];          // schon zerbrochen, aber noch kurz im Bild
    this.lastT = 0;
    // Liegende Trümmer: view.hidden[Weltblock] = Platznummer des Stücks, das dort gezeichnet wird
    this.rest = new Array(SLOTS + 1).fill(null); this.count = 0; this.check = 0;
    view.onWorld = () => this.clear();
  }

  mesh(b, from) {
    this.build(b);
    b.from = from; b.vy = 0; b.quiet = 0;
    b.buf = [{ T: from, x: b.x, y: b.y, z: b.z, qx: b.qx, qy: b.qy, qz: b.qz, qw: b.qw }];
    this.place(b, b.buf[0], b.buf[0], 0);
    this.map.set(b.id, b);
  }
  build(b) {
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

  /* Rechnet das Liegenbleiben nach und verändert die Welt, gibt die neuen Blöcke zurück.
     Gezeichnet wird weiter das schräge Netz, die Blöcke sind dort nur Kollision. */
  bake(id, pose, world) {
    const b = this.map.get(id);
    if (!b) return [];
    this.map.delete(id);
    const placed = bakeBody(world, b, pose);
    this.link(b, pose, world, placed);
    for (let k = 0; k < Math.min(5, 1 + b.n / 300); k++) this.puff(b, pose[0], pose[1] - b.rad * 0.4, pose[2], b.rad * 0.7, 0.8, 1.4);
    return placed;
  }

  /* Verknüpft Weltblöcke und Körperblöcke: src = Weltblock -> Körperblock, aus dem er
     entstand; cnt = wie viele Weltblöcke ein Körperblock noch trägt; anc = Körperblöcke
     ohne eigenen Weltblock, sie hängen am nächsten festen Block. */
  link(b, pose, world, placed) {
    const { g, sx, sy, sz } = b, L = sx * sz, m = rotation(pose[3], pose[4], pose[5], pose[6], new Float64Array(9));
    const px = pose[0] / VOX, py = pose[1] / VOX, pz = pose[2] / VOX;
    const at = (u, v, w) => { u = Math.floor(u); v = Math.floor(v); w = Math.floor(w); const j = u + w * sx + v * L; return u < 0 || v < 0 || w < 0 || u >= sx || v >= sy || w >= sz || !g[j] ? -1 : j; };
    let slot = 0;
    if (placed.length) {
      if (this.count >= SLOTS) this.evict();
      slot = this.rest.indexOf(null, 1);
      this.rest[slot] = b; this.count++; b.slot = slot;
    }
    const src = b.src = new Map(), anc = b.anc = new Map(), cnt = b.cnt = new Uint8Array(g.length), hid = this.view.hidden;
    for (let k = 0; k < placed.length; k += 2) {
      const i = placed[k], dx = (i % W) + 0.5 - px, dy = ((i / WD) | 0) + 0.5 - py, dz = (((i / W) | 0) % D) + 0.5 - pz;
      const u = m[0] * dx + m[3] * dy + m[6] * dz + b.cx, v = m[1] * dx + m[4] * dy + m[7] * dz + b.cy, w = m[2] * dx + m[5] * dy + m[8] * dz + b.cz;
      let j = at(u, v, w);
      // knapp daneben, wie beim Eintragen in die Welt
      for (let a = 0; a < 3 && j < 0; a++) j = at(u + m[a * 3] * 0.3, v + m[a * 3 + 1] * 0.3, w + m[a * 3 + 2] * 0.3);
      if (j < 0) continue;
      src.set(i, j); cnt[j]++; hid[i] = slot;
    }
    const straight = Math.abs(pose[3]) + Math.abs(pose[4]) + Math.abs(pose[5]) + Math.abs(pose[6]);
    const flush = Math.abs(straight - 1) < 1e-5 || Math.abs(straight - Math.SQRT2) < 1e-5 || Math.abs(straight - 2) < 1e-5;
    const lost = [];
    let j = 0;
    for (let y = 0; y < sy; y++) for (let z = 0; z < sz; z++) for (let x = 0; x < sx; x++, j++) {
      if (!g[j] || cnt[j]) continue;
      const a = x + 0.5 - b.cx, c = y + 0.5 - b.cy, e = z + 0.5 - b.cz;
      const wx = px + m[0] * a + m[1] * c + m[2] * e, wy = py + m[3] * a + m[4] * c + m[5] * e, wz = pz + m[6] * a + m[7] * c + m[8] * e;
      const X = Math.floor(wx), Y = Math.floor(wy), Z = Math.floor(wz);
      let best = 1.1, cell = -1;
      for (let q = -1; q <= 1; q++) for (let r = -1; r <= 1; r++) for (let p = -1; p <= 1; p++) {
        const A = X + p, B = Y + q, C = Z + r;
        if (A < 0 || B < 0 || C < 0 || A >= W || B >= H || C >= D) continue;
        const i = A + C * W + B * WD, d = (A + 0.5 - wx) ** 2 + (B + 0.5 - wy) ** 2 + (C + 0.5 - wz) ** 2;
        if (d < best && world.data[i]) { best = d; cell = i; }
      }
      // gerade eingerastete Stücke: was in anderem Material steckt, würde nur flimmern
      if (cell < 0 || (flush && world.get(X, Y, Z))) { lost.push(x, y, z, g[j]); g[j] = 0; continue; }
      const l = anc.get(cell); if (l) l.push(j); else anc.set(cell, [j]);
    }
    if (!src.size) {
      // liegt nirgends auf: zerfällt
      const l = b.buf[b.buf.length - 1];
      this.place(b, l, l, 0);
      b.dust = lost; this.crumbs(b); this.drop(b);
      if (slot) { this.rest[slot] = null; this.count--; }
      return;
    }
    this.bounds(b);
    b.stale = lost.length > 0; b.born = this.lastT;
    // weich in die Endlage, das Bild hinkt der Welt ja ein paar Ticks nach
    const l = b.buf[b.buf.length - 1], far = Math.abs(l.x - pose[0]) + Math.abs(l.y - pose[1]) + Math.abs(l.z - pose[2]);
    const s = l.qx * pose[3] + l.qy * pose[4] + l.qz * pose[5] + l.qw * pose[6] < 0 ? -1 : 1;
    b.buf.push({ T: Math.max(this.lastT, l.T || 0) + 4 + Math.min(14, far * 30), x: pose[0], y: pose[1], z: pose[2], qx: pose[3] * s, qy: pose[4] * s, qz: pose[5] * s, qw: pose[6] * s });
  }
  bounds(b) {
    const o = b.box = [W, H, D, -1, -1, -1];
    for (const t of [b.src, b.anc]) for (const i of t.keys()) {
      const x = i % W, y = (i / WD) | 0, z = ((i / W) | 0) % D;
      if (x < o[0]) o[0] = x; if (y < o[1]) o[1] = y; if (z < o[2]) o[2] = z;
      if (x > o[3]) o[3] = x; if (y > o[4]) o[4] = y; if (z > o[5]) o[5] = z;
    }
  }

  /* Blöcke [idx, mat, ...] sind aus der Welt verschwunden: Trümmer dort anpassen */
  damaged(list) {
    if (!this.count || !list.length) return;
    let x0 = W, y0 = H, z0 = D, x1 = 0, y1 = 0, z1 = 0;
    for (let k = 0; k < list.length; k += 2) {
      const i = list[k], x = i % W, y = (i / WD) | 0, z = ((i / W) | 0) % D;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z;
    }
    for (const b of this.rest) {
      if (!b || b.box[0] > x1 || b.box[3] < x0 || b.box[1] > y1 || b.box[4] < y0 || b.box[2] > z1 || b.box[5] < z0) continue;
      for (let k = 0; k < list.length; k += 2) this.lose(b, list[k]);
      if (!b.src.size) this.remove(b);
    }
  }
  lose(b, i) {
    const j = b.src.get(i);
    if (j !== undefined) {
      b.src.delete(i); this.view.hidden[i] = 0;
      if (!--b.cnt[j]) { b.g[j] = 0; b.stale = true; }
    }
    const l = b.anc.get(i);
    if (l) { b.anc.delete(i); for (const v of l) b.g[v] = 0; b.stale = true; }
  }
  remove(b) { this.drop(b); if (this.rest[b.slot] === b) { this.rest[b.slot] = null; this.count--; } }

  /* Trümmerstück wieder als gewöhnliche Blöcke zeigen */
  release(b) {
    const list = [];
    for (const [i, j] of b.src) { this.view.hidden[i] = 0; list.push(i, b.g[j]); }
    this.remove(b);
    this.view.dirty(list);
  }
  evict() {
    // am wenigsten fällt es weit weg und bei kleinen Stücken auf
    const cam = this.view.camera.position;
    let worst = null, w = -1;
    for (const b of this.rest) if (b) {
      const s = (Math.hypot(b.x - cam.x, b.z - cam.z) + 6 + (this.lastT - b.born) / 600) / Math.sqrt(20 + b.src.size);
      if (s > w) { w = s; worst = b; }
    }
    if (worst) this.release(worst);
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
    if (!this.count) return;
    const t0 = performance.now();
    for (const b of this.rest) {
      if (!b) continue;
      if (b.stale && performance.now() - t0 < 3) { this.redo(b); if (!b.buf) { this.place(b, b.pose, b.pose, 0); continue; } }
      if (!b.buf) continue;
      if (b.from) { const on = renderTick >= b.from; for (const o of b.meshes) o.visible = on; if (!on) continue; b.from = 0; }
      if (b.thud && renderTick >= b.thud.T) { this.thud(b, b.thud.v); b.thud = null; }
      this.move(b, renderTick);
      const l = b.buf[b.buf.length - 1];
      if (renderTick >= l.T) { this.place(b, l, l, 0); b.pose = l; b.buf = null; }
    }
    // Sicherheitsnetz: pro Bild ein Stück gegen die Welt prüfen
    const b = this.rest[this.check = (this.check % SLOTS) + 1], d = this.view.world?.data;
    if (b && d) {
      for (const t of [b.src, b.anc]) for (const i of t.keys()) if (!d[i]) this.lose(b, i);
      if (!b.src.size) this.remove(b);
    }
  }
  redo(b) {
    const on = !b.meshes[0] || b.meshes[0].visible;
    this.drop(b); this.build(b); b.stale = false;
    for (const o of b.meshes) o.visible = on;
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
    for (const b of this.rest) if (b) this.release(b);
  }
}
