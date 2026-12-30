/* Trümmer, Staub, Leuchtspuren und einstürzende Gebäudeteile. Alles aus festen
   Vorräten: ist einer voll, wird der älteste Eintrag überschrieben. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { W, H, D, VOX, MATS, ABIL, SMOKE, SCAN, BALL_DELAY } from '../shared/const.js';
import { meshBox } from './mesher.js';
import { ballGeometry, bladeGeometry, box, merge, paint } from './viewmodel.js';

const WD = W * D, NC = 2200, NP = 420, NT = 160, G = 18;
const NB = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
const R = (a) => (Math.random() - 0.5) * 2 * a;
const col = new THREE.Color(), c = new THREE.Color(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3(), m4 = new THREE.Matrix4();
const m5 = new THREE.Matrix4(), Z = new THREE.Vector3(0, 0, 1);
const matCol = MATS.map((m) => new THREE.Color(m ? m.color : 0));
const TRACE = [[0xffd86b, 0.018, 5, 190], [0xffc070, 0.014, 3, 170], [0xaee4ff, 0.03, 40, 420], [0xffffff, 0.02, 4, 200],
  [0xdff6ff, 0.012, 2.5, 180], [0xffa24a, 0.026, 9, 260], [0xffffff, 0.02, 4, 200], [0xffffff, 0.02, 4, 200], [0xffffff, 0.02, 4, 200]].map(([k, ...r]) => [new THREE.Color(k), ...r]);

const PAINT = [0x7d52c4, 0xe0559f, 0x28b3a4, 0xf0a63a], ease = (k) => 1 - (1 - k) * (1 - k) * (1 - k);
const flatRing = (a, b, seg = 64) => new THREE.RingGeometry(a, b, seg).rotateX(-Math.PI / 2);
const RING = flatRing(0.93, 1), DISC = new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2), DOME = new THREE.SphereGeometry(1, 32, 12, 0, 6.2832, 0, 1.5708);
const BEAM = new THREE.CylinderGeometry(0.35, 0.35, 28, 12, 1, true);
const HAZ = mergeGeometries(Array.from({ length: 16 }, (_, i) => new THREE.RingGeometry(0.88, 1.02, 6, 1, (i / 16) * 6.2832, 0.24).rotateX(-Math.PI / 2)));
const CHEV = (() => { const a = new THREE.Shape(); a.moveTo(0, 1); a.lineTo(1, 0); a.lineTo(1, -0.5); a.lineTo(0, 0.5); a.lineTo(-1, -0.5); a.lineTo(-1, 0); return new THREE.ShapeGeometry(a).rotateX(-Math.PI / 2); })();
const ball = (r, col2, y = 0, d = 2) => paint(new THREE.IcosahedronGeometry(r, d).translate(0, y, 0), col2);
const stickyGeometry = () => merge([-0.075, 0, 0.075].map((x) => box(0.068, 0.068, 0.24, x, 0, 0, 0xc8382c)).concat([box(0.24, 0.08, 0.05, 0, 0, 0.05, 0x23262b), box(0.24, 0.08, 0.05, 0, 0, -0.06, 0x23262b), box(0.13, 0.07, 0.12, 0, 0.065, 0, 0xf5b71c)]));
const wreckGeometry = () => merge([ball(1.5, 0x3a3f47), box(1.1, 0.5, 1.1, 0, 1.45, 0, 0x2a2d33), box(0.6, 0.5, 0.6, 0, 1.85, 0, 0xf2b51d),
  ...Array.from({ length: 7 }, (_, i) => box(i % 2 ? 0.16 : 0.42, 0.62, i % 2 ? 0.42 : 0.16, 0, 2.3 + i * 0.5, 0, 0x8d959c)),
  ...Array.from({ length: 12 }, (_, i) => box(0.5, 0.34, 0.14, Math.sin(i * 0.5236) * 1.46, 0, Math.cos(i * 0.5236) * 1.46, i % 2 ? 0xf2b51d : 0x1d1f23, 0, i * 0.5236))]);
const bombGeometry = () => merge([box(0.3, 0.3, 0.5, 0, 0, 0, 0xd8322a), box(0.31, 0.31, 0.1, 0, 0, -0.05, 0xf3efe2), box(0.2, 0.2, 0.14, 0, 0, 0.3, 0x26282c), box(0.42, 0.03, 0.2, 0, 0, -0.32, 0x26282c), box(0.03, 0.42, 0.2, 0, 0, -0.32, 0x26282c)]);

function cloudMaterial() {
  const m = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
  m.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * 0.3;'); };
  return m;
}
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
    this.proj = new Map(); this.pool = [[], [], [], [], [], []];
    this.projMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
    this.projGeo = [ballGeometry(0.22), merge([box(0.14, 0.2, 0.14, 0, 0, 0, 0xd1382c), box(0.15, 0.05, 0.15, 0, 0, 0, 0xf3efe2), box(0.05, 0.07, 0.05, 0, 0.13, 0, 0x26282c)]),
      bladeGeometry(0.3), stickyGeometry(), wreckGeometry(), bombGeometry()];
    this.blinkGeo = new THREE.SphereGeometry(0.06, 8, 6); this.blinkMat = new THREE.MeshBasicMaterial({ color: 0xff2a1a, fog: false });
    this.marks = []; this.ropes = new Map(); this.clouds = new Map(); this.fogIn = 0;
    this.ropeGeo = new THREE.BoxGeometry(0.065, 0.065, 1); this.ropeMat = new THREE.MeshLambertMaterial({ color: 0x2b2d31 });
    this.hookGeo = merge([box(0.07, 0.07, 0.16, 0, 0, -0.02, 0xf2b51d), box(0.05, 0.05, 0.16, 0, 0, 0.12, 0xaeb6bd), box(0.05, 0.16, 0.05, 0, -0.07, 0.19, 0xaeb6bd), box(0.05, 0.05, 0.12, 0, -0.14, 0.14, 0xaeb6bd)]);
    this.blobGeo = new THREE.IcosahedronGeometry(1, 1);
    this.fogColor = view.scene.fog.color.clone(); this.fogDensity = view.scene.fog.density;
    this.falls = []; this.cracks = [];
    this.crackMat = new THREE.MeshBasicMaterial({ color: 0x15110d, transparent: true, opacity: 0.82, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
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
    if (w === 7) { // Presslufthammer: Splitter und Staub statt Leuchtspur
      c.set(0xc9c2b4);
      for (let i = 0; i < 4; i++) this.cube(bx, by, bz, R(2.4) + (ax - bx), 1.2 + Math.random() * 2.4, R(2.4) + (az - bz), 0.04 + Math.random() * 0.07, 0.6, c);
      this.puff(bx, by, bz, R(0.6), 0.7, R(0.6), 0.45, 0.4, 0.72, 0.68, 0.6);
      return;
    }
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

  /* Bauteile geben gleich nach: Risse wachsen über die Oberfläche, Staub und Splitter
     rieseln. cells = Weltindizes, seconds = Zeit bis zum Bruch. */
  crack(cells, seconds = 1) {
    const w = this.view.world, hid = this.view.hidden;
    if (!w || !cells.length) return;
    if (this.cracks.length >= 12) this.crackEnd(0);
    // freie Außenflächen einsammeln (Zelle, Seite 0..5 = +x -x +y -y +z -z)
    const faces = [], step = Math.max(1, cells.length / 400);
    for (let k = 0; k < cells.length; k += step) {
      const i = cells[k | 0], x = i % W, y = (i / WD) | 0, z = ((i / W) | 0) % D;
      if (!w.data[i] || hid?.[i]) continue;
      for (let f = 0; f < 6; f++) if (!w.get(x + NB[f][0], y + NB[f][1], z + NB[f][2])) faces.push(x, y, z, f);
    }
    const f = { cells, faces, t: 0, life: Math.max(0.15, seconds), acc: 0, mesh: null, n: 0, x: 0, y: 0, z: 0 };
    if (faces.length) {
      const pos = [], runs = [];
      for (let r = Math.min(26, 5 + faces.length / 200); r > 0; r--) { const l = []; this.crackLine(w, faces, l); runs.push(l); }
      // reihum einsortieren, damit alle Risse gleichzeitig wachsen
      for (let k = 0, more = true; more; k += 18) { more = false; for (const l of runs) if (k < l.length) { more = true; for (let j = 0; j < 18; j++) pos.push(l[k + j]); } }
      if (pos.length) {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
        g.computeBoundingSphere(); g.setDrawRange(0, 0);
        f.mesh = new THREE.Mesh(g, this.crackMat); f.mesh.matrixAutoUpdate = false; f.mesh.renderOrder = 1; f.n = pos.length / 3;
        this.view.scene.add(f.mesh);
      }
    }
    this.cracks.push(f);
  }
  /* Ein Riss: Zickzack aus dünnen, spitz zulaufenden Streifen über eine Wandseite */
  crackLine(w, faces, pos) {
    // Außenwände bevorzugen: von einigen Kandidaten den mit der freiesten Sicht nehmen
    let o = 0, far = -1;
    for (let k = 0; k < 7; k++) {
      const c1 = ((Math.random() * faces.length / 4) | 0) * 4, m = NB[faces[c1 + 3]];
      let l = 1;
      while (l < 12 && !w.get(faces[c1] + m[0] * l, faces[c1 + 1] + m[1] * l, faces[c1 + 2] + m[2] * l)) l++;
      if (m[1]) l *= 0.4;
      if (l > far) { far = l; o = c1; }
    }
    const f = faces[o + 3], n = NB[f], d = f >> 1, u = d === 0 ? 2 : 0, v = d === 1 ? 2 : 1;
    const P = [faces[o], faces[o + 1], faces[o + 2]], plane = P[d] + (f & 1 ? -0.012 : 1.012), depth = P[d];
    const at = [0, 0, 0], free = (a, b) => {
      at[d] = depth; at[u] = Math.floor(a); at[v] = Math.floor(b);
      return w.get(at[0], at[1], at[2]) && !w.get(at[0] + n[0], at[1] + n[1], at[2] + n[2]);
    };
    const put = (a, b) => { at[d] = plane; at[u] = a; at[v] = b; pos.push(at[0] * VOX, at[1] * VOX, at[2] * VOX); };
    const walk = (a, b, main, len, wide, forks) => {
      let dir = main;
      for (let k = 0; k < len; k++) {
        main += R(0.14); dir = main + R(0.8);
        const l = 0.22 + Math.random() * 0.45, a1 = a + Math.cos(dir) * l, b1 = b + Math.sin(dir) * l;
        if (!free(a1, b1) || !free((a + a1) / 2, (b + b1) / 2)) { main += R(1.2); continue; }
        const w0 = wide * (1 - k / len), w1 = wide * (1 - (k + 1) / len), sx = -Math.sin(dir), sy = Math.cos(dir);
        put(a - sx * w0, b - sy * w0); put(a + sx * w0, b + sy * w0); put(a1 + sx * w1, b1 + sy * w1);
        put(a - sx * w0, b - sy * w0); put(a1 + sx * w1, b1 + sy * w1); put(a1 - sx * w1, b1 - sy * w1);
        a = a1; b = b1;
        if (forks && Math.random() < 0.22) walk(a, b, main + (Math.random() < 0.5 ? 1 : -1), 4 + Math.random() * 5, w1 * 0.7, 0);
      }
    };
    const a = P[u] + 0.5, b = P[v] + 0.5, dir = Math.random() * 6.283, l = 10 + Math.random() * 16;
    walk(a, b, dir, l, 0.075, 1); walk(a, b, dir + 3.14, l, 0.075, 1);
  }
  crackEnd(i) { const f = this.cracks[i]; this.cracks.splice(i, 1); if (f.mesh) { this.view.scene.remove(f.mesh); f.mesh.geometry.dispose(); } }
  stepCracks(dt, w) {
    for (let i = this.cracks.length - 1; i >= 0; i--) {
      const f = this.cracks[i], F = f.faces, k = (f.t += dt) / f.life;
      let gone = 0;
      for (let j = 0; j < 3; j++) if (!w?.data[f.cells[(Math.random() * f.cells.length) | 0]]) gone++;
      if (k >= 1 || gone === 3) { this.crackEnd(i); continue; }
      if (f.mesh) f.mesh.geometry.setDrawRange(0, Math.ceil(f.n / 6 * Math.min(1, 0.15 + k * 1.1)) * 6);
      if (!F.length) continue;
      f.acc += dt * (6 + Math.min(40, F.length / 24)) * (0.4 + k * 1.6);
      while (f.acc > 1) {
        f.acc--;
        const o = ((Math.random() * F.length / 4) | 0) * 4, n = NB[F[o + 3]], c0 = F[o] + F[o + 1] * WD + F[o + 2] * W, m = w.data[c0];
        if (!m) continue;
        const x = (F[o] + 0.5 + n[0] * 0.6 + (n[0] ? 0 : R(0.5))) * VOX, y = (F[o + 1] + 0.5 + n[1] * 0.6 + (n[1] ? 0 : R(0.5))) * VOX, z = (F[o + 2] + 0.5 + n[2] * 0.6 + (n[2] ? 0 : R(0.5))) * VOX;
        const q2 = matCol[m];
        if (Math.random() < 0.55) this.cube(x, y, z, n[0] * 0.7 + R(0.5), R(0.4), n[2] * 0.7 + R(0.5), 0.03 + Math.random() * 0.07, 0.9 + Math.random() * 0.8, q2);
        else this.puff(x, y, z, n[0] * 0.35 + R(0.15), -0.7 - Math.random() * 0.8, n[2] * 0.35 + R(0.15), 0.35 + Math.random() * 0.5, 0.8 + Math.random() * 0.8, q2.r * 0.4 + 0.36, q2.g * 0.4 + 0.33, q2.b * 0.4 + 0.29);
      }
    }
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
    let m = this.pool[kind].pop();
    if (!m) {
      m = new THREE.Mesh(this.projGeo[kind], this.projMat);
      if (kind === 3) { const l = new THREE.Mesh(this.blinkGeo, this.blinkMat); l.position.set(0, 0.16, 0); m.add(l); }
    }
    m.castShadow = true; m.position.set(x, y, z); m.rotation.set(0, 0, 0); m.userData.kind = kind; m.userData.t = 0; m.userData.age = 0;
    this.view.scene.add(m); this.proj.set(id, m);
  }
  moveProjectile(id, x, y, z, vx, vy, vz) {
    const m = this.proj.get(id);
    if (!m) return;
    m.position.set(x, y, z);
    const k = m.userData.kind;
    if (k === 0) m.rotation.set(0, Math.atan2(-vx, -vz), 0);
    else if (k === 1) { m.rotation.x += 0.16; m.rotation.z += 0.11; }
    else if (k === 2) m.rotation.set(m.rotation.x - 0.7, Math.atan2(-vx, -vz), 0, 'YXZ');
    else if (k === 3) { if (Math.abs(vx) + Math.abs(vy) + Math.abs(vz) > 0.5) { m.rotation.x += 0.12; m.rotation.y += 0.07; } }
    else if (k === 5) m.rotation.set(Math.atan2(-vy, Math.hypot(vx, vz) + 0.01) , Math.atan2(vx, vz), 0, 'YXZ');
  }
  removeProjectile(id) {
    const m = this.proj.get(id);
    if (!m) return;
    this.view.scene.remove(m); this.proj.delete(id); this.pool[m.userData.kind].push(m);
  }

  // ---------- Fähigkeiten ----------
  /* Zeitlich begrenztes Zeichen in der Welt: fn(mesh, k 0..1, t) */
  mark(geo, color, life, fn, opt = {}) {
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false, depthTest: opt.depth !== false, blending: opt.add ? THREE.AdditiveBlending : THREE.NormalBlending }));
    m.renderOrder = 4; this.view.scene.add(m); this.marks.push({ m, t: 0, life, fn }); fn(m, 0, 0);
    return m;
  }
  ability(kind, x, y, z, yaw, own) {
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw), rx = Math.cos(yaw), rz = -Math.sin(yaw);
    if (kind === ABIL.WALL) {
      c.set(0xb0573c);
      for (let i = 0; i < 26; i++) {
        const a = (i / 25 - 0.5) * 4.5, px = x + rx * a, pz = z + rz * a;
        this.puff(px, y + 0.2, pz, R(1.2), 0.8 + Math.random() * 2, R(1.2), 1.1, 0.7, 0.75, 0.62, 0.52);
        this.cube(px, y + Math.random() * 2.4, pz, fx * R(3) + R(1), 1 + Math.random() * 3, fz * R(3) + R(1), 0.08 + Math.random() * 0.1, 0.9, c);
      }
    } else if (kind === ABIL.BUNKER) {
      c.set(0xa9aba8);
      for (let i = 0; i < 46; i++) {
        const a = Math.random() * 6.283, r = 2.6 + Math.random() * 0.7;
        this.puff(x + Math.cos(a) * r, y + 0.2 + Math.random() * 0.8, z + Math.sin(a) * r, Math.cos(a) * 2.4, 0.8 + Math.random() * 2, Math.sin(a) * 2.4, 1.6, 1, 0.72, 0.7, 0.66);
        if (i % 2) this.cube(x + Math.cos(a) * r, y + Math.random() * 2.6, z + Math.sin(a) * r, Math.cos(a) * 3, 2 + Math.random() * 2, Math.sin(a) * 3, 0.1 + Math.random() * 0.12, 1.1, c);
      }
    } else if (kind === ABIL.HOOK) {
      c.setRGB(1, 0.75, 0.3);
      for (let i = 0; i < 18; i++) this.cube(x, y, z, R(5), 1 + R(4), R(5), 0.035, 0.45, c, 1);
      this.puff(x, y, z, 0, 0.4, 0, 0.7, 0.4, 0.75, 0.72, 0.66);
    } else if (kind === ABIL.BALL) this.target(x, y, z);
    else if (kind === ABIL.LEAP) {
      this.puff(x, y + 0.3, z, 0, 0, 0, 3.6, 0.1, 1, 0.8, 0.4, 2);
      for (let i = 0; i < 22; i++) { const a = (i / 22) * 6.283; this.puff(x, y + 0.2, z, Math.cos(a) * 9, 0.7 + Math.random(), Math.sin(a) * 9, 1.1, 0.7, 0.72, 0.68, 0.6); if (i % 2) this.puff(x, y + 0.25, z, Math.cos(a) * 6, 1.6, Math.sin(a) * 6, 0.9, 0.4, 1, 0.25, 0.03, 1); }
      this.ring(x, y + 0.12, z, 0xffb347, 4.5, 0.45);
      this.view.flash.position.set(x, y + 1, z); this.flashT = Math.max(this.flashT, 0.7);
      if (own) this.shake = Math.min(1, this.shake + 0.35);
    } else if (kind === ABIL.CARPET) {
      // Streifen aus Pfeilen, wandern in Flugrichtung
      for (let i = 0; i < 7; i++) {
        const d = 5 + i * 4;
        this.mark(CHEV, 0xff4a2a, 1.7, (m, k, t) => {
          m.position.set(x + fx * d, y + 0.14, z + fz * d); m.rotation.y = yaw;
          const p = Math.max(0, Math.sin(t * 9 - i * 0.9)); m.scale.setScalar(1.7); m.material.opacity = (0.35 + 0.65 * p) * Math.min(1, (1 - k) * 5);
        });
      }
    } else if (kind === ABIL.SCAN || kind === ABIL.PLAN) {
      const far = kind === ABIL.PLAN ? 95 : SCAN.radius, life = kind === ABIL.PLAN ? 1.8 : 1.1;
      for (let i = 0; i < 3; i++) this.ring(x, y + 0.2 + i * 0.7, z, 0x46d6ff, far, life, i * 0.1);
      this.mark(DOME, 0x46d6ff, life, (m, k) => { m.position.set(x, y, z); m.scale.setScalar(0.5 + far * ease(k)); m.material.opacity = 0.2 * (1 - k); }, { add: true });
    } else if (kind === ABIL.SMOKE) {
      const p = PAINT[1];
      for (let i = 0; i < 14; i++) { c.set(PAINT[i % 4]); this.cube(x, y + 0.3, z, R(7), 2 + Math.random() * 5, R(7), 0.1 + Math.random() * 0.12, 0.9, c); }
      c.set(p); this.puff(x, y + 0.5, z, 0, 1, 0, 4, 0.5, c.r, c.g, c.b);
    } else if (kind === ABIL.COAT) {
      for (let i = 0; i < 40; i++) {
        const a = (i / 40) * 12.566, h = (i / 40) * 2; c.set(PAINT[i % 4]);
        this.cube(x + Math.cos(a) * 0.7, y + h, z + Math.sin(a) * 0.7, Math.cos(a) * 1.6 - Math.sin(a) * 2, 1.5 + Math.random() * 1.6, Math.sin(a) * 1.6 + Math.cos(a) * 2, 0.07 + Math.random() * 0.09, 0.9, c, 0.12);
      }
      this.ring(x, y + 0.12, z, 0xb57bff, 2.6, 0.6); this.ring(x, y + 1, z, 0xff5fae, 1.8, 0.6, 0.1);
    }
  }
  ring(x, y, z, color, r, life, wait = 0) {
    this.mark(RING, color, life + wait, (m, k, t) => {
      const q2 = Math.max(0, (t - wait) / life); m.visible = t >= wait;
      m.position.set(x, y, z); m.scale.set(0.3 + r * ease(q2), 1, 0.3 + r * ease(q2)); m.material.opacity = 0.9 * (1 - q2) * (1 - q2 * 0.3);
    }, { add: true });
  }
  /* Warnkreis für Juris Kugel: äußerer Ring steht, innerer läuft zu, Schatten wächst */
  target(x, y, z) {
    const life = BALL_DELAY / 60 + 0.75, R0 = 6.4;
    const flat = (geo, col2, fn, depth) => this.mark(geo, col2, life, (m, k, t) => { m.position.set(x, y + 0.13, z); fn(m, Math.min(1, t / life), t); }, { depth });
    flat(DISC, 0x140c08, (m, k) => { m.position.y = y + 0.1; m.scale.set(0.8 + k * 2.6, 1, 0.8 + k * 2.6); m.material.opacity = 0.2 + 0.45 * k; });
    flat(HAZ, 0xffb400, (m, k, t) => { m.scale.set(R0, 1, R0); m.rotation.y = t * 0.9; m.material.opacity = Math.min(1, t * 6); });
    flat(HAZ, 0xffb400, (m, k, t) => { m.scale.set(R0, 1, R0); m.rotation.y = t * 0.9; m.material.opacity = 0.28; }, false);
    flat(RING, 0xff3a1a, (m, k, t) => { const v = R0 * (1 - k) + 0.6; m.scale.set(v, 1, v); m.material.opacity = 0.65 + 0.35 * Math.sin(t * 24); });
    this.mark(BEAM, 0xffa020, life, (m, k, t) => { m.position.set(x, y + 14, z); m.material.opacity = 0.16 + 0.08 * Math.sin(t * 24); }, { add: true });
  }

  /* Farbwolke: dicke undurchsichtige Klumpen, innen dazu dichter Nebel in der Wolkenfarbe */
  smoke(id, x, y, z, ttl) {
    this.smokeEnd(id);
    const n = 150, m = new THREE.InstancedMesh(this.blobGeo, cloudMaterial(), n), b = [];
    const tone = [[1, 0], [2, 0], [3, 1]][id % 3];
    for (let i = 0; i < n; i++) {
      // gleichmäßig über die Kugel, ein Drittel davon innen
      const t = i + 0.5, ph = Math.acos(1 - 2 * t / n), th = 2.39996 * t, inner = i % 4 === 0, big = i % 3 === 1, rr = SMOKE.radius * (inner ? 0.42 : big ? 0.72 : 0.84);
      b.push([Math.sin(ph) * Math.cos(th) * rr, Math.cos(ph) * rr, Math.sin(ph) * Math.sin(th) * rr, SMOKE.radius * (inner || big ? 0.27 + Math.random() * 0.06 : 0.13 + Math.random() * 0.1), Math.random() * 6.28]);
      // Farbverlauf in Schlieren statt einzelner bunter Kugeln
      const k = 0.5 + 0.5 * Math.sin(ph * 2.6 + Math.sin(th) * 1.3 + id);
      m.setColorAt(i, c.set(PAINT[tone[0]]).lerp(col.set(PAINT[tone[1]]), k * k * 0.85).lerp(col.set(0xffffff), 0.12 + Math.random() * 0.12));
    }
    m.frustumCulled = false; m.castShadow = true;
    this.view.scene.add(m);
    this.clouds.set(id, { m, b, x, y, z, t: 0, ttl, r: 0, color: new THREE.Color(PAINT[tone[0]]).multiplyScalar(0.8) });
  }
  smokeEnd(id) {
    const s0 = this.clouds.get(id);
    if (!s0) return;
    this.view.scene.remove(s0.m); s0.m.material.dispose(); s0.m.dispose(); this.clouds.delete(id);
  }
  stepClouds(dt) {
    const cam = this.view.camera.position, fog = this.view.scene.fog;
    let inside = 0, col2 = null;
    for (const [id, s0] of this.clouds) {
      s0.t += dt;
      const left = s0.ttl - s0.t;
      if (left <= 0) { this.smokeEnd(id); continue; }
      const k = Math.min(1, 1 - Math.pow(1 - Math.min(1, s0.t / 0.45), 3)) * Math.min(1, left / 0.9);
      s0.r = SMOKE.radius * k;
      if (Math.random() < dt * 26) {
        const a = Math.random() * 6.283, h = Math.random() * 1.5 - 0.4, rr = s0.r * 0.9, ch = Math.cos(h);
        c.copy(s0.color).lerp(col.set(0xffffff), 0.3);
        this.puff(s0.x + Math.cos(a) * ch * rr, s0.y + Math.sin(h) * rr, s0.z + Math.sin(a) * ch * rr, Math.cos(a) * 0.7, 0.35, Math.sin(a) * 0.7, 2.2, 1.3, c.r, c.g, c.b);
      }
      const spread = 0.35 + 0.65 * k;
      s0.b.forEach((q0, i) => {
        const w = s0.t * 0.8 + q0[4], z0 = Math.max(0.001, q0[3] * k * (1 + 0.1 * Math.sin(w * 1.7)));
        m4.compose(p.set(s0.x + q0[0] * spread + Math.sin(w) * 0.2, s0.y + q0[1] * spread + Math.cos(w * 0.8) * 0.16, s0.z + q0[2] * spread + Math.cos(w) * 0.2), q.setFromEuler(e.set(w * 0.3, w * 0.24, 0)), s.set(z0, z0, z0));
        s0.m.setMatrixAt(i, m4);
      });
      s0.m.instanceMatrix.needsUpdate = true;
      const d = Math.hypot(cam.x - s0.x, cam.y - s0.y, cam.z - s0.z), v = Math.min(1, Math.max(0, (s0.r * 1.02 - d) / 0.8));
      if (v > inside) { inside = v; col2 = s0.color; }
    }
    this.fogIn += (inside - this.fogIn) * Math.min(1, dt * 18);
    if (this.fogIn < 0.004) { if (this.fogOn) { this.fogOn = false; fog.color.copy(this.fogColor); fog.density = this.fogDensity; } return; }
    this.fogOn = true;
    if (col2) this.fogTint = col2;
    fog.color.copy(this.fogColor).lerp(this.fogTint, Math.min(1, this.fogIn * 1.5)); fog.density = this.fogDensity + this.fogIn * this.fogIn * 1.05;
  }

  rope(id, ax, ay, az, bx, by, bz) {
    let r = this.ropes.get(id);
    if (!r) {
      r = new THREE.Group(); r.add(new THREE.Mesh(this.ropeGeo, this.ropeMat), new THREE.Mesh(this.hookGeo, this.projMat));
      r.children[0].castShadow = true; this.view.scene.add(r); this.ropes.set(id, r);
    }
    s.set(bx - ax, by - ay, bz - az); const l = s.length() || 0.01;
    r.quaternion.setFromUnitVectors(Z, s.multiplyScalar(1 / l));
    r.position.set(ax, ay, az); r.children[0].position.z = l / 2; r.children[0].scale.z = l; r.children[1].position.z = l - 0.15;
  }
  ropeEnd(id) { const r = this.ropes.get(id); if (r) { this.view.scene.remove(r); this.ropes.delete(id); } }

  clear() {
    this.cd.fill(0); this.pd.fill(0); this.pb.fill(0); this.td.fill(0);
    for (const id of [...this.proj.keys()]) this.removeProjectile(id);
    for (const k of this.marks) { this.view.scene.remove(k.m); k.m.material.dispose(); }
    this.marks.length = 0; this.fogIn = 0;
    for (const id of [...this.ropes.keys()]) this.ropeEnd(id);
    for (const id of [...this.clouds.keys()]) this.smokeEnd(id);
    this.stepClouds(0);
    for (const f of this.falls) for (const m of f.meshes) { this.view.scene.remove(m); m.geometry.dispose(); }
    this.falls.length = 0; this.shake = 0;
    while (this.cracks.length) this.crackEnd(0);
  }

  update(dt) {
    dt = Math.min(dt, 0.05);
    this.shake = Math.max(0, this.shake - dt * 1.7);
    this.flashT = Math.max(0, this.flashT - dt * 5);
    this.view.flash.intensity = this.flashT * 130;
    const w = this.view.world;
    this.stepClouds(dt); this.stepCracks(dt, w);
    for (let i = this.marks.length - 1; i >= 0; i--) {
      const k = this.marks[i]; k.t += dt;
      if (k.t >= k.life) { this.view.scene.remove(k.m); k.m.material.dispose(); this.marks.splice(i, 1); } else k.fn(k.m, k.t / k.life, k.t);
    }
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
      const u = m.userData, v = m.position;
      u.t += dt; u.age += dt;
      if (u.kind === 3) m.children[0].visible = (u.age * (1.5 + u.age * 2.6)) % 1 < 0.5; // blinkt immer schneller
      if (u.t > 0.028) {
        u.t = 0;
        if (u.kind === 0) { this.puff(v.x, v.y, v.z, R(0.3), 0.2, R(0.3), 0.5, 0.75, 0.7, 0.67, 0.62); this.puff(v.x, v.y, v.z, R(0.3), 0, R(0.3), 0.36, 0.14, 1, 0.5, 0.1, 1); }
        else if (u.kind === 1) this.cube(v.x, v.y + 0.16, v.z, R(0.8), 1, R(0.8), 0.03, 0.2, c.setRGB(1, 0.7, 0.2), 1);
        else if (u.kind === 2) this.cube(v.x, v.y, v.z, R(1.6), R(1.4), R(1.6), 0.03, 0.22, c.setRGB(1, 0.8, 0.4), 1);
        else if (u.kind === 4) this.puff(v.x + R(1), v.y + 1, v.z + R(1), R(0.4), 0.4, R(0.4), 1.6, 0.6, 0.62, 0.6, 0.57);
        else if (u.kind === 5) this.puff(v.x, v.y + 0.3, v.z, R(0.2), 0.2, R(0.2), 0.4, 0.4, 0.8, 0.77, 0.72);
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
