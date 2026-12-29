/* Trümmer, Staub, Leuchtspuren und einstürzende Gebäudeteile. Alles aus festen
   Vorräten: ist einer voll, wird der älteste Eintrag überschrieben. */
import * as THREE from 'three';
import { W, H, D, VOX, MATS } from '../shared/const.js';
import { meshBox } from './mesher.js';
import { ballGeometry, box, merge } from './viewmodel.js';

const WD = W * D, NC = 2200, NP = 420, NT = 160, G = 18;
const R = (a) => (Math.random() - 0.5) * 2 * a;
const c = new THREE.Color(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3(), m4 = new THREE.Matrix4();
const m5 = new THREE.Matrix4(), Z = new THREE.Vector3(0, 0, 1);
const matCol = MATS.map((m) => new THREE.Color(m ? m.color : 0));
const TRACE = [[0xffd86b, 0.018, 5, 190], [0xffc070, 0.014, 3, 170], [0xaee4ff, 0.03, 40, 420], [0xffffff, 0.02, 4, 200]].map(([k, ...r]) => [new THREE.Color(k), ...r]);

export class Fx {
  constructor(view) {
    this.view = view;
    this.shake = 0;
    const cube = new THREE.BoxGeometry(1, 1, 1);
    // Trümmerwürfel
    this.cubes = new THREE.InstancedMesh(cube, new THREE.MeshLambertMaterial(), NC);
    this.cubes.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(NC * 3), 3);
    this.cubes.frustumCulled = false; this.cubes.receiveShadow = true;
    this.cd = new Float32Array(NC * 10); // x y z vx vy vz größe leben spin glut
    this.cc = new Float32Array(NC * 3);
    this.ci = 0;
    // Staub und Feuer
    const pg = new THREE.BufferGeometry();
    this.pa = new Float32Array(NP * 3); this.pb = new Float32Array(NP * 4); this.pz = new Float32Array(NP);
    pg.setAttribute('position', new THREE.BufferAttribute(this.pa, 3).setUsage(THREE.DynamicDrawUsage));
    pg.setAttribute('col', new THREE.BufferAttribute(this.pb, 4).setUsage(THREE.DynamicDrawUsage));
    pg.setAttribute('sz', new THREE.BufferAttribute(this.pz, 1).setUsage(THREE.DynamicDrawUsage));
    this.puffs = new THREE.Points(pg, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { h: { value: 500 } },
      vertexShader: `attribute vec4 col; attribute float sz; varying vec4 vc; uniform float h;
        void main(){ vc = col; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv;
          gl_PointSize = min(h * 0.6, sz * h * projectionMatrix[1][1] * 0.5 / max(0.3, -mv.z)); vc.a *= smoothstep(0.4, 1.6, -mv.z); if (col.a <= 0.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0); }`,
      fragmentShader: `varying vec4 vc;
        void main(){ vec2 u = gl_PointCoord - 0.5; float d = length(u); if (d > 0.5) discard;
          float l = 0.86 + 0.24 * clamp(-u.y + u.x * 0.5 + 0.2, 0.0, 1.0);
          gl_FragColor = vec4(vc.rgb * l, vc.a * smoothstep(0.5, 0.22, d));
          #include <colorspace_fragment>
        }`,
    }));
    this.puffs.frustumCulled = false; this.puffs.renderOrder = 5;
    this.pd = new Float32Array(NP * 10); // x y z vx vy vz größe leben gesamt art
    this.pc = new Float32Array(NP * 3);
    this.pi = 0;
    // Leuchtspuren
    this.trace = new THREE.InstancedMesh(cube, new THREE.MeshBasicMaterial({ fog: false, transparent: true, opacity: 0.85 }), NT);
    this.trace.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(NT * 3), 3);
    this.trace.frustumCulled = false;
    this.td = new Float32Array(NT * 10); // start, richtung, länge, weg, art, aktiv
    this.ti = 0;
    view.scene.add(this.cubes, this.puffs, this.trace);
    this.proj = new Map(); this.pool = [[], []];
    this.projMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
    this.projGeo = [ballGeometry(0.22), merge([box(0.14, 0.2, 0.14, 0, 0, 0, 0xd1382c), box(0.15, 0.05, 0.15, 0, 0, 0, 0xf3efe2), box(0.05, 0.07, 0.05, 0, 0.13, 0, 0x26282c)])];
    this.falls = [];
    this.flashT = 0;
    this.clear();
  }

  cube(x, y, z, vx, vy, vz, size, life, col, glow = 0) {
    const i = this.ci; this.ci = (i + 1) % NC;
    const o = i * 10, d = this.cd;
    d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = vx; d[o + 4] = vy; d[o + 5] = vz; d[o + 6] = size; d[o + 7] = life; d[o + 8] = Math.random() * 6; d[o + 9] = glow;
    const k = i * 3, v = 0.82 + Math.random() * 0.36;
    this.cc[k] = col.r * v; this.cc[k + 1] = col.g * v; this.cc[k + 2] = col.b * v;
  }
  // art 0 = Staub, 1 = Feuer (wird zu Rauch)
  puff(x, y, z, vx, vy, vz, size, life, r, g, b, kind = 0) {
    const i = this.pi; this.pi = (i + 1) % NP;
    const o = i * 10, d = this.pd;
    d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = vx; d[o + 4] = vy; d[o + 5] = vz; d[o + 6] = size; d[o + 7] = d[o + 8] = life; d[o + 9] = kind;
    this.pc[i * 3] = r; this.pc[i * 3 + 1] = g; this.pc[i * 3 + 2] = b;
  }

  tracer(ax, ay, az, bx, by, bz, w) {
    const i = this.ti; this.ti = (i + 1) % NT;
    const o = i * 10, d = this.td, dx = bx - ax, dy = by - ay, dz = bz - az, l = Math.hypot(dx, dy, dz) || 1;
    d[o] = ax; d[o + 1] = ay; d[o + 2] = az; d[o + 3] = dx / l; d[o + 4] = dy / l; d[o + 5] = dz / l; d[o + 6] = l; d[o + 7] = 0; d[o + 8] = w; d[o + 9] = 1;
    TRACE[w][0].toArray(this.trace.instanceColor.array, i * 3);
    this.trace.instanceColor.needsUpdate = true;
  }

  muzzle(x, y, z) {
    this.puff(x, y, z, 0, 0.2, 0, 0.42, 0.06, 1, 0.75, 0.25, 2);
    this.puff(x, y, z, R(0.3), 0.5, R(0.3), 0.22, 0.35, 0.62, 0.6, 0.56);
  }

  impact(x, y, z, nx, ny, nz, mat) {
    const k = matCol[mat] || matCol[5];
    for (let i = 0; i < 5; i++) this.cube(x + nx * 0.05, y + ny * 0.05, z + nz * 0.05, nx * 2.4 + R(1.6), ny * 2.4 + 1 + R(1.4), nz * 2.4 + R(1.6), 0.035 + Math.random() * 0.05, 0.5 + Math.random() * 0.4, k);
    if (mat === 9 || (mat >= 10 && mat <= 13) || mat === 1 || mat === 18) for (let i = 0; i < 4; i++) this.cube(x, y, z, nx * 5 + R(3), ny * 5 + R(3) + 1, nz * 5 + R(3), 0.025, 0.25, c.setRGB(1, 0.75, 0.3), 1);
    else this.puff(x + nx * 0.1, y + ny * 0.1, z + nz * 0.1, nx * 0.7, ny * 0.7 + 0.2, nz * 0.7, 0.32, 0.45, k.r * 0.6 + 0.25, k.g * 0.6 + 0.25, k.b * 0.6 + 0.25);
  }

  hit(x, y, z, head) {
    c.set(head ? 0xffe27a : 0xff7a2a);
    for (let i = 0; i < (head ? 12 : 6); i++) this.cube(x, y, z, R(2.6), 1.4 + Math.random() * 2.4, R(2.6), 0.05 + Math.random() * 0.04, 0.45, c, head ? 1 : 0);
  }

  death(x, y, z, bot) {
    const pal = [bot ? 0xffc31a : 0xe2362b, 0xff7a1a, 0x35506e, 0x4a5a6b, 0xf0f3e6];
    for (let i = 0; i < 34; i++) this.cube(x + R(0.25), y + 0.2 + Math.random() * 1.4, z + R(0.25), R(3.4), 1.5 + Math.random() * 4.4, R(3.4), 0.09 + Math.random() * 0.12, 1.3 + Math.random() * 0.9, c.set(pal[i % 5]));
    for (let i = 0; i < 4; i++) this.puff(x + R(0.3), y + 0.7, z + R(0.3), R(0.8), 0.6, R(0.8), 0.9, 0.6, 0.8, 0.76, 0.68);
  }

  explosion(x, y, z, r) {
    const f = r / 4.5;
    this.puff(x, y, z, 0, 0, 0, r * 1.5, 0.1, 1, 0.86, 0.5, 2);
    for (let i = 0; i < 12; i++) this.puff(x + R(r * 0.4), y + R(r * 0.25), z + R(r * 0.4), R(3 * f), 1.4 + Math.random() * 2.4, R(3 * f), r * (0.45 + Math.random() * 0.35), 1.1 + Math.random() * 0.9, 0.46, 0.41, 0.35);
    for (let i = 0; i < 16; i++) this.puff(x + R(r * 0.25), y + R(r * 0.2), z + R(r * 0.25), R(5 * f), 1 + Math.random() * 5 * f, R(5 * f), r * (0.35 + Math.random() * 0.3), 0.4 + Math.random() * 0.35, 1, 0.2 + Math.random() * 0.16, 0.02, 1);
    c.setRGB(1, 0.6, 0.15);
    for (let i = 0; i < 22; i++) this.cube(x, y, z, R(13), Math.random() * 12, R(13), 0.05, 0.4 + Math.random() * 0.4, c, 1);
    this.view.flash.position.set(x, y + 0.6, z); this.flashT = 1;
    const cam = this.view.camera.position, d = Math.hypot(cam.x - x, cam.y - y, cam.z - z);
    this.shake = Math.min(1, this.shake + Math.max(0, 1 - d / 26) * 0.85 * f);
  }

  debris(removed, cx, cy, cz) {
    const n = removed.length / 2, step = Math.max(1, n / 90);
    for (let k = 0; k < n; k += step) {
      const j = (k | 0) * 2, i = removed[j];
      const x = ((i % W) + 0.5) * VOX, z = ((((i / W) | 0) % D) + 0.5) * VOX, y = (((i / WD) | 0) + 0.5) * VOX;
      const dx = x - cx, dy = y - cy, dz = z - cz, l = Math.hypot(dx, dy, dz) + 0.35, v = 3 + Math.random() * 6.5;
      const small = n === 1;
      this.cube(x, y, z, small ? R(1.5) : dx / l * v + R(1.5), small ? 1 : dy / l * v + 2.8 + R(1.5), small ? R(1.5) : dz / l * v + R(1.5), 0.13 + Math.random() * 0.2, 1.4 + Math.random() * 1.6, matCol[removed[j + 1]]);
      if (small) for (let u = 0; u < 5; u++) this.cube(x + R(0.2), y + R(0.2), z + R(0.2), R(1.8), 1 + R(1), R(1.8), 0.08 + Math.random() * 0.08, 1, matCol[removed[j + 1]]);
    }
  }

  fall(comp, drop, onLand) {
    let x0 = W, y0 = H, z0 = D, x1 = 0, y1 = 0, z1 = 0;
    const n = comp.length / 2;
    for (let k = 0; k < comp.length; k += 2) {
      const i = comp[k], x = i % W, z = ((i / W) | 0) % D, y = (i / WD) | 0;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z;
    }
    const f = { comp, n, drop: drop * VOX, onLand, t: 0, meshes: [], cx: (x0 + x1 + 1) / 4, cy: (y0 + y1 + 1) / 4, cz: (z0 + z1 + 1) / 4, y0: y0 * VOX, x0: x0 * VOX, z0: z0 * VOX, x1: (x1 + 1) * VOX, z1: (z1 + 1) * VOX, high: (y1 - y0 + 1) * VOX, sunk: 0, v: 0, tx: 0, tz: 0 };
    if (n < 5 || drop < 1 || this.falls.length >= 24) { this.shatter(f, 0); return; }
    const sx = x1 - x0 + 1, sz = z1 - z0 + 1, sy = y1 - y0 + 1, grid = new Uint8Array(sx * sy * sz);
    for (let k = 0; k < comp.length; k += 2) {
      const i = comp[k];
      grid[(i % W) - x0 + ((((i / W) | 0) % D) - z0) * sx + (((i / WD) | 0) - y0) * sx * sz] = comp[k + 1];
    }
    const g = meshBox((x, y, z) => (x < x0 || y < y0 || z < z0 || x > x1 || y > y1 || z > z1 ? 0 : grid[x - x0 + (z - z0) * sx + (y - y0) * sx * sz]), x0, y0, z0, x1 + 1, y1 + 1, z1 + 1);
    for (const [geo, mat] of [[g.solid, this.view.matSolid], [g.glass, this.view.matGlass]]) if (geo) {
      const m = new THREE.Mesh(geo, mat);
      m.matrixAutoUpdate = false; m.frustumCulled = false; m.castShadow = mat === this.view.matSolid; m.receiveShadow = true;
      this.view.scene.add(m); f.meshes.push(m);
    }
    // große Teile kippen langsamer
    const k = 0.5 / Math.max(1.5, Math.max(sx, sz, sy) * VOX * 0.3);
    f.tx = R(k); f.tz = R(k);
    this.falls.push(f);
  }

  shatter(f, fell) {
    for (const m of f.meshes) { this.view.scene.remove(m); m.geometry.dispose(); }
    const v = Math.min(7, 1.5 + fell * 0.6), big = Math.min(2.4, 1 + f.n / 1500), floor = f.y0 - f.drop;
    let left = f.n;
    if (f.sunk) { left = 0; for (let k = 0; k < f.comp.length; k += 2) if ((((f.comp[k] / WD) | 0) + 0.5) * VOX - fell > floor) left++; }
    const step = Math.max(1, left / 200);
    let c0 = 0, nx = 0;
    for (let j = 0; j < f.comp.length; j += 2) {
      const i = f.comp[j], y = (((i / WD) | 0) + 0.5) * VOX - fell;
      if (f.sunk && y <= floor) continue;
      if (c0++ < nx) continue;
      nx += step;
      this.cube(((i % W) + 0.5) * VOX, y, ((((i / W) | 0) % D) + 0.5) * VOX, R(v * 0.8), Math.random() * v * 0.7, R(v * 0.8), (0.17 + Math.random() * 0.22) * big, 1.6 + Math.random() * 2, matCol[f.comp[j + 1]]);
    }
    if (!f.sunk) this.land(f, fell);
  }

  /* Aufprall: Staubring, Wackeln, Geräusch */
  land(f, fell) {
    if (f.n > 12) {
      const v = Math.min(7, 1.5 + fell * 0.6);
      const cnt = Math.min(40, 6 + f.n / 30), y = f.y0 - fell + 0.3, sz = Math.min(5.5, 1.2 + Math.sqrt(f.n) * 0.08);
      for (let k = 0; k < cnt; k++) this.dust(f, y, v, sz);
      const cam = this.view.camera.position, d = Math.hypot(cam.x - f.cx, cam.z - f.cz);
      this.shake = Math.min(1, this.shake + Math.max(0, 1 - d / 40) * Math.min(1, f.n / 900));
    }
    if (f.onLand) f.onLand(f.cx, f.y0 - fell, f.cz, f.n);
  }

  dust(f, y, v, sz) {
    const x = f.x0 + Math.random() * (f.x1 - f.x0), z = f.z0 + Math.random() * (f.z1 - f.z0);
    const dx = x - f.cx, dz = z - f.cz, l = Math.hypot(dx, dz) + 0.5, t = 0.92 + Math.random() * 0.16;
    this.puff(x, y + Math.random() * 0.8, z, dx / l * v, 0.5 + Math.random() * 1.6, dz / l * v, sz * (0.7 + Math.random() * 0.6), 1.6 + Math.random() * 1.6, 0.6 * t, 0.545 * t, 0.47 * t);
  }

  /* Trümmer und Staub am Fuß eines zusammensackenden Gebäudes */
  crumble(f, dt) {
    f.acc = (f.acc || 0) + dt * Math.min(260, 40 + f.n / 14);
    const y = f.y0 - f.drop + 0.4, big = Math.min(2, 1 + f.n / 2500);
    while (f.acc > 1) {
      f.acc--;
      const side = Math.random() * 4 | 0, u = Math.random();
      const x = side === 0 ? f.x0 : side === 1 ? f.x1 : f.x0 + u * (f.x1 - f.x0), z = side === 2 ? f.z0 : side === 3 ? f.z1 : f.z0 + u * (f.z1 - f.z0);
      const dx = x - f.cx, dz = z - f.cz, l = Math.hypot(dx, dz) + 0.1, v = 2 + Math.random() * 6;
      this.cube(x, y + Math.random() * 1.5, z, dx / l * v, 1 + Math.random() * 5, dz / l * v, (0.16 + Math.random() * 0.24) * big, 1.8 + Math.random() * 2, matCol[f.comp[((Math.random() * f.n) | 0) * 2 + 1]]);
      if (Math.random() < 0.3) this.dust(f, y, 6, Math.min(5.5, 1.2 + Math.sqrt(f.n) * 0.06));
    }
    this.shake = Math.min(1, Math.max(this.shake, Math.min(0.5, f.n / 9000) * Math.max(0, 1 - Math.hypot(this.view.camera.position.x - f.cx, this.view.camera.position.z - f.cz) / 40)));
  }

  projectile(id, kind, x, y, z) {
    this.removeProjectile(id);
    const m = this.pool[kind].pop() || new THREE.Mesh(this.projGeo[kind], this.projMat);
    m.castShadow = true; m.position.set(x, y, z); m.userData.kind = kind; m.userData.t = 0;
    this.view.scene.add(m); this.proj.set(id, m);
  }
  moveProjectile(id, x, y, z, vx, vy, vz) {
    const m = this.proj.get(id);
    if (!m) return;
    m.position.set(x, y, z);
    if (m.userData.kind === 0) m.rotation.set(0, Math.atan2(-vx, -vz), 0);
    else { m.rotation.x += 0.16; m.rotation.z += 0.11; }
  }
  removeProjectile(id) {
    const m = this.proj.get(id);
    if (!m) return;
    this.view.scene.remove(m); this.proj.delete(id); this.pool[m.userData.kind].push(m);
  }

  clear() {
    this.cd.fill(0); this.pd.fill(0); this.pb.fill(0); this.td.fill(0);
    for (const id of [...this.proj.keys()]) this.removeProjectile(id);
    for (const f of this.falls) for (const m of f.meshes) { this.view.scene.remove(m); m.geometry.dispose(); }
    this.falls.length = 0; this.shake = 0;
  }

  update(dt) {
    dt = Math.min(dt, 0.05);
    this.shake = Math.max(0, this.shake - dt * 1.7);
    this.flashT = Math.max(0, this.flashT - dt * 5);
    this.view.flash.intensity = this.flashT * 130;
    const w = this.view.world;
    // Würfel
    const d = this.cd, im = this.cubes.instanceMatrix.array, ic = this.cubes.instanceColor.array;
    let n = 0;
    for (let i = 0; i < NC; i++) {
      const o = i * 10;
      if (d[o + 7] <= 0) continue;
      d[o + 7] -= dt;
      d[o + 4] -= G * dt;
      const nx = d[o] + d[o + 3] * dt, ny = d[o + 1] + d[o + 4] * dt, nz = d[o + 2] + d[o + 5] * dt;
      const hs = d[o + 6] * 0.5;
      if (w && w.get(Math.floor(nx / VOX), Math.floor((ny - hs) / VOX), Math.floor(nz / VOX))) {
        if (w.get(Math.floor(nx / VOX), Math.floor((d[o + 1] - hs) / VOX), Math.floor(nz / VOX))) { d[o + 3] *= -0.3; d[o + 5] *= -0.3; } else { d[o] = nx; d[o + 2] = nz; }
        d[o + 4] = d[o + 4] < -2.5 ? d[o + 4] * -0.32 : 0;
        const k = Math.max(0, 1 - dt * 9); d[o + 3] *= k; d[o + 5] *= k;
      } else { d[o] = nx; d[o + 1] = ny; d[o + 2] = nz; }
      const sp = Math.abs(d[o + 3]) + Math.abs(d[o + 5]);
      d[o + 8] += dt * Math.min(12, sp * 3);
      const z = d[o + 6] * Math.min(1, d[o + 7] * 3), a = d[o + 8];
      q.setFromEuler(e.set(sp > 0.1 ? a : 0, a * 0.7, 0));
      m4.compose(p.set(d[o], d[o + 1], d[o + 2]), q, s.set(z, z, z)).toArray(im, n * 16);
      const g = 1 + d[o + 9] * 5;
      ic[n * 3] = this.cc[i * 3] * g; ic[n * 3 + 1] = this.cc[i * 3 + 1] * g; ic[n * 3 + 2] = this.cc[i * 3 + 2] * g;
      n++;
    }
    flush(this.cubes, n);
    // Staub
    const b = this.pd;
    for (let i = 0; i < NP; i++) {
      const o = i * 10;
      if (b[o + 7] <= 0) { this.pb[i * 4 + 3] = 0; continue; }
      b[o + 7] -= dt;
      const kind = b[o + 9], k = Math.max(0, b[o + 7] / b[o + 8]), dr = Math.max(0, 1 - dt * (kind === 1 ? 5 : 1.8));
      b[o + 3] *= dr; b[o + 5] *= dr; b[o + 4] = b[o + 4] * dr + dt * 0.35;
      this.pa[i * 3] = b[o] += b[o + 3] * dt; this.pa[i * 3 + 1] = b[o + 1] += b[o + 4] * dt; this.pa[i * 3 + 2] = b[o + 2] += b[o + 5] * dt;
      let r = this.pc[i * 3], g = this.pc[i * 3 + 1], bl = this.pc[i * 3 + 2], al;
      if (kind === 1) { const h = Math.max(0, k * 1.5 - 0.5); r = 0.16 + 0.84 * h; g = 0.13 * (1 - h) + g * h * (0.8 + h * h * 1.6); bl = 0.11 * (1 - h) + bl * h * (1 + h * 5); al = Math.min(1, k * 2.4); }
      else al = kind === 2 ? 0.95 * k + 0.05 : Math.min(1, k * 1.4) * 0.5;
      this.pz[i] = b[o + 6] * (kind === 2 ? 1 : 0.55 + 0.75 * (1 - k * k));
      const j = i * 4; this.pb[j] = r; this.pb[j + 1] = g; this.pb[j + 2] = bl; this.pb[j + 3] = al;
    }
    const at = this.puffs.geometry.attributes;
    at.position.needsUpdate = at.col.needsUpdate = at.sz.needsUpdate = true;
    this.puffs.material.uniforms.h.value = this.view.renderer.domElement.height;
    // Leuchtspuren
    const t = this.td; let active = false;
    for (let i = 0; i < NT; i++) {
      const o = i * 10;
      if (!t[o + 9]) { s.set(0, 0, 0); m4.compose(p.set(0, -9, 0), q.identity(), s); this.trace.setMatrixAt(i, m4); continue; }
      active = true;
      const [, th, seg, spd] = TRACE[t[o + 8]], len = t[o + 6];
      const h = t[o + 7], a = Math.max(0, h - seg), z = Math.min(len, h + 1.2);
      t[o + 7] += spd * dt;
      if (a >= len) { t[o + 9] = 0; continue; }
      const mid = (a + z) / 2;
      q.setFromUnitVectors(Z, s.set(t[o + 3], t[o + 4], t[o + 5]));
      p.set(t[o] + t[o + 3] * mid, t[o + 1] + t[o + 4] * mid, t[o + 2] + t[o + 5] * mid);
      this.trace.setMatrixAt(i, m4.compose(p, q, s.set(th, th, Math.max(0.05, z - a))));
    }
    this.trace.visible = active; this.trace.instanceMatrix.needsUpdate = true;
    // Rauchfahnen
    for (const m of this.proj.values()) {
      m.userData.t += dt;
      if (m.userData.t > 0.028) {
        m.userData.t = 0;
        const v = m.position;
        if (m.userData.kind === 0) { this.puff(v.x, v.y, v.z, R(0.3), 0.2, R(0.3), 0.5, 0.75, 0.7, 0.67, 0.62); this.puff(v.x, v.y, v.z, R(0.3), 0, R(0.3), 0.36, 0.14, 1, 0.5, 0.1, 1); }
        else this.cube(v.x, v.y + 0.16, v.z, R(0.8), 1, R(0.8), 0.03, 0.2, c.setRGB(1, 0.7, 0.2), 1);
      }
    }
    // Einstürzende Teile
    for (let i = this.falls.length - 1; i >= 0; i--) {
      const f = this.falls[i];
      f.t += dt;
      const y = 0.5 * 22 * f.t * f.t;
      if (!f.sunk && y >= f.drop) {
        // Flache Stücke zerspringen, hohe sacken Etage für Etage in sich zusammen
        if (f.high < 2.6) { this.falls.splice(i, 1); this.shatter(f, f.drop); continue; }
        f.sunk = 0.001; f.v = Math.min(8, Math.max(2.5, 22 * f.t * 0.6));
        this.land(f, f.drop);
      } else if (f.sunk) {
        f.v = Math.min(11, f.v + 9 * dt);
        f.sunk += f.v * dt;
        this.crumble(f, dt);
        if (f.sunk > f.high - 0.8) { this.falls.splice(i, 1); this.shatter(f, f.drop + f.sunk); continue; }
      }
      const down = f.sunk ? f.drop + f.sunk : y;
      q.setFromEuler(e.set(f.tx * f.t, 0, f.tz * f.t));
      m4.compose(p.set(f.cx, f.cy - down, f.cz), q, s.set(1, 1, 1)).multiply(m5.makeTranslation(-f.cx, -f.cy, -f.cz));
      for (const m of f.meshes) { m.matrix.copy(m4); m.matrixWorldNeedsUpdate = true; }
    }
  }
}

function flush(mesh, n) {
  mesh.count = n; mesh.visible = n > 0;
  if (!n) return;
  mesh.instanceMatrix.clearUpdateRanges(); mesh.instanceMatrix.addUpdateRange(0, n * 16); mesh.instanceMatrix.needsUpdate = true;
  mesh.instanceColor.clearUpdateRanges(); mesh.instanceColor.addUpdateRange(0, n * 3); mesh.instanceColor.needsUpdate = true;
}
