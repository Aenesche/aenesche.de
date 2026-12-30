/* Bauarbeiter aus Klötzen. Jedes Körperteil ist ein InstancedMesh, damit auch
   500 Figuren nur eine Handvoll Zeichenaufrufe kosten.
   Menschen haben ein Gesicht und leuchtende Schulterlampen, Bots einen Roboterkopf. */
import * as THREE from 'three';
import { box, merge, gunFull, gunInfo, TINT, LAMP } from './viewmodel.js';
import { gunMaterial, figMaterial, markMaterial, instanced, tickSkins } from './skinlook.js';
import { lookOf } from './wardrobe.js';
import { TEAMS } from '../shared/modes.js';

const SAFE = new THREE.Color(0xffffff);
const LAMP_MAN = new THREE.Color(0x3df0ff);
const BOOT = 0x2a2422, STRIPE = 0xf0f3e6, EYE = 0x1a1a1f, IRON = 0x9aa3ab, DARK = 0x2a2d33, STRAP = 0x3a332c;

// Maße: Hüfte 0,8 m, Schulter 1,32 m, Kopfpunkt 1,38 m
const HIP = 0.8, THIGH = 0.4;
const PARTS = {
  head: () => [box(0.32, 0.33, 0.32, 0, 0.165, 0, TINT), box(0.05, 0.075, 0.01, -0.075, 0.17, -0.164, EYE), box(0.05, 0.075, 0.01, 0.075, 0.17, -0.164, EYE)],
  robo: () => [box(0.33, 0.31, 0.32, 0, 0.165, 0, 0x7c858e), box(0.28, 0.13, 0.02, 0, 0.175, -0.165, 0x14161a), box(0.06, 0.06, 0.02, -0.07, 0.175, -0.172, LAMP), box(0.06, 0.06, 0.02, 0.07, 0.175, -0.172, LAMP),
    box(0.2, 0.012, 0.02, 0, 0.065, -0.165, 0x3a4046), box(0.2, 0.012, 0.02, 0, 0.04, -0.165, 0x3a4046), box(0.05, 0.1, 0.1, -0.185, 0.16, 0, IRON), box(0.05, 0.1, 0.1, 0.185, 0.16, 0, IRON)],
  body: () => [box(0.44, 0.56, 0.24, 0, 0.27, 0, TINT), box(0.46, 0.06, 0.26, 0, 0.03, 0, 0x5a3d26), box(0.1, 0.11, 0.07, 0.25, 0.0, 0.02, 0x8a5a30), box(0.08, 0.08, 0.02, 0, 0.03, -0.13, 0xd8b04a)],
  vest: () => [box(0.485, 0.42, 0.285, 0, 0.33, 0, TINT), box(0.492, 0.05, 0.292, 0, 0.22, 0, STRIPE), box(0.05, 0.42, 0.292, -0.13, 0.33, 0, STRIPE), box(0.05, 0.42, 0.292, 0.13, 0.33, 0, STRIPE)],
  thigh: () => [box(0.19, 0.44, 0.21, 0, -0.2, 0, TINT)],
  shin: () => [box(0.17, 0.36, 0.19, 0, -0.17, 0, TINT), box(0.2, 0.11, 0.3, 0, -0.345, -0.045, BOOT), box(0.18, 0.09, 0.03, 0, -0.02, -0.1, 0x22303f)],
  arm: () => [box(0.14, 0.14, 0.42, 0, 0, -0.19, TINT), box(0.145, 0.145, 0.05, 0, 0, -0.2, STRIPE), box(0.12, 0.12, 0.13, 0, 0, -0.45, 0x3b3f46)],
  lamp: () => [box(0.1, 0.05, 0.13, -0.2, 0.575, 0, LAMP), box(0.1, 0.05, 0.13, 0.2, 0.575, 0, LAMP), box(0.07, 0.07, 0.02, 0, 0.47, 0.155, LAMP)],
};
const HAT = {
  helm: () => [box(0.38, 0.12, 0.4, 0, 0.33, 0.005, TINT), box(0.3, 0.07, 0.32, 0, 0.42, 0.005, TINT), box(0.07, 0.03, 0.34, 0, 0.465, 0.005, TINT), box(0.36, 0.03, 0.13, 0, 0.285, -0.23, TINT)],
  cap: () => [box(0.35, 0.11, 0.35, 0, 0.345, 0, TINT), box(0.26, 0.03, 0.26, 0, 0.41, 0, TINT), box(0.3, 0.025, 0.18, 0, 0.3, -0.24, TINT), box(0.05, 0.025, 0.05, 0, 0.435, 0, DARK)],
  cone: () => [box(0.46, 0.04, 0.46, 0, 0.315, 0, DARK), box(0.32, 0.12, 0.32, 0, 0.385, 0, TINT), box(0.25, 0.1, 0.25, 0, 0.49, 0, 0xf6f4ec), box(0.18, 0.12, 0.18, 0, 0.6, 0, TINT), box(0.11, 0.1, 0.11, 0, 0.705, 0, 0xf6f4ec), box(0.06, 0.06, 0.06, 0, 0.78, 0, TINT)],
  crown: () => [box(0.37, 0.09, 0.37, 0, 0.355, 0, TINT), ...[[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]].flatMap(([a, b]) => [box(0.07, 0.11, 0.07, a * 0.15, 0.45, b * 0.15, TINT), box(0.04, 0.04, 0.04, a * 0.15, 0.525, b * 0.15, (a + b) % 2 ? 0x3aa0ff : 0xe03a4c)]),
    box(0.06, 0.06, 0.02, 0, 0.355, -0.19, 0xe03a4c), box(0.3, 0.1, 0.3, 0, 0.36, 0, 0x8a1f33)],
  bucket: () => [box(0.4, 0.05, 0.4, 0, 0.27, 0, 0xd8dde0), box(0.38, 0.14, 0.38, 0, 0.35, 0, TINT), box(0.34, 0.14, 0.34, 0, 0.47, 0, TINT), box(0.3, 0.03, 0.3, 0, 0.55, 0, 0xb8bec4), box(0.02, 0.24, 0.03, 0.21, 0.2, 0, IRON), box(0.02, 0.24, 0.03, -0.21, 0.2, 0, IRON)],
  beanie: () => [box(0.36, 0.09, 0.36, 0, 0.3, 0, 0xf0ede2), box(0.34, 0.11, 0.34, 0, 0.385, 0, TINT), box(0.26, 0.07, 0.26, 0, 0.465, 0, TINT), box(0.12, 0.12, 0.12, 0, 0.55, 0, 0xf0ede2)],
  tophat: () => [box(0.54, 0.035, 0.54, 0, 0.32, 0, TINT), box(0.33, 0.3, 0.33, 0, 0.48, 0, TINT), box(0.338, 0.06, 0.338, 0, 0.375, 0, 0xc8982c)],
};
// Frisur und Gesicht je Charakter
const HAIR = [
  () => { const c = 0x9a3f22; return [box(0.36, 0.3, 0.12, 0, 0.17, 0.13, c), box(0.05, 0.26, 0.26, -0.175, 0.18, 0.02, c), box(0.05, 0.26, 0.26, 0.175, 0.18, 0.02, c), box(0.34, 0.05, 0.34, 0, 0.32, 0, c), box(0.12, 0.03, 0.015, 0, 0.075, -0.165, 0xa8433a), box(0.07, 0.02, 0.012, -0.075, 0.23, -0.165, c), box(0.07, 0.02, 0.012, 0.075, 0.23, -0.165, c)]; },
  () => { const c = 0xc79a52; return [box(0.34, 0.14, 0.08, 0, 0.05, -0.15, c), box(0.04, 0.2, 0.26, -0.17, 0.11, -0.03, c), box(0.04, 0.2, 0.26, 0.17, 0.11, -0.03, c), box(0.24, 0.14, 0.09, 0, -0.05, -0.14, c), box(0.1, 0.02, 0.02, 0, 0.075, -0.195, 0x7a3b32), box(0.34, 0.05, 0.34, 0, 0.32, 0, c), box(0.34, 0.16, 0.05, 0, 0.24, 0.16, c)]; },
  () => { const c = 0xe0482a; return [box(0.35, 0.26, 0.08, 0, 0.2, 0.15, c), box(0.35, 0.05, 0.35, 0, 0.32, 0, c), box(0.16, 0.16, 0.14, 0, 0.25, 0.25, c), box(0.13, 0.34, 0.12, 0, 0.08, 0.33, c, 0.3), box(0.09, 0.2, 0.09, 0, -0.14, 0.41, c, 0.35), box(0.07, 0.07, 0.05, 0, 0.25, 0.33, DARK),
    box(0.35, 0.05, 0.34, 0, 0.255, 0, DARK), box(0.14, 0.1, 0.05, -0.08, 0.245, -0.18, 0xd8a23a), box(0.14, 0.1, 0.05, 0.08, 0.245, -0.18, 0xd8a23a), box(0.1, 0.06, 0.02, -0.08, 0.245, -0.205, 0x4fd0c0), box(0.1, 0.06, 0.02, 0.08, 0.245, -0.205, 0x4fd0c0), box(0.1, 0.025, 0.012, 0, 0.07, -0.165, 0x9c3a34)]; },
  () => { const c = 0x1f1a19; return [box(0.34, 0.2, 0.05, 0, 0.23, 0.155, c), box(0.35, 0.05, 0.34, 0, 0.32, 0.005, c), box(0.04, 0.13, 0.24, -0.17, 0.26, 0.04, c), box(0.04, 0.13, 0.24, 0.17, 0.26, 0.04, c), box(0.18, 0.045, 0.03, 0, 0.095, -0.17, c),
    ...[-1, 1].flatMap((k) => [box(0.12, 0.016, 0.02, k * 0.08, 0.22, -0.175, 0xf0f0ea), box(0.12, 0.016, 0.02, k * 0.08, 0.125, -0.175, 0xf0f0ea), box(0.016, 0.1, 0.02, k * 0.135, 0.172, -0.175, 0xf0f0ea), box(0.016, 0.1, 0.02, k * 0.025, 0.172, -0.175, 0xf0f0ea)])]; },
  () => { const c = 0x2f1d3f, d = 0x43285a; return [box(0.5, 0.3, 0.28, 0, 0.2, 0.12, c), box(0.42, 0.42, 0.24, 0, 0.18, 0.14, d), box(0.14, 0.26, 0.2, -0.23, 0.2, 0.0, d), box(0.14, 0.26, 0.2, 0.23, 0.2, 0.0, d), box(0.4, 0.07, 0.36, 0, 0.33, 0.03, c),
    box(0.22, 0.13, 0.08, 0, 0.065, -0.175, 0xd9d4e4), box(0.08, 0.08, 0.05, -0.12, 0.05, -0.2, 0xff5fae), box(0.08, 0.08, 0.05, 0.12, 0.05, -0.2, 0x35d0c0)]; },
];
// Ausrüstung am Rumpf
const cyl = (r, l, x, y, z, c, ax) => { const a = r * 1.7, b = r * 0.95; return ax === 'x' ? [box(l, a, b, x, y, z, c), box(l, b, a, x, y, z, c)] : [box(a, l, b, x, y, z, c), box(b, l, a, x, y, z, c)]; };
const GEAR = [
  () => [box(0.34, 0.1, 0.18, 0, 0.12, 0.24, 0x7a4e2c), box(0.24, 0.1, 0.12, 0, 0.42, 0.21, 0xb0573c), box(0.24, 0.1, 0.12, 0, 0.31, 0.21, 0xc06a4a), box(0.24, 0.1, 0.12, 0, 0.2, 0.21, 0xa84f36), box(0.26, 0.012, 0.13, 0, 0.365, 0.21, 0xd8d2c4), box(0.26, 0.012, 0.13, 0, 0.255, 0.21, 0xd8d2c4), box(0.04, 0.4, 0.02, -0.1, 0.32, 0.285, STRAP), box(0.04, 0.4, 0.02, 0.1, 0.32, 0.285, STRAP),
    box(0.32, 0.26, 0.02, 0, -0.1, -0.135, 0x8a5a30), box(0.02, 0.18, 0.05, -0.26, -0.08, 0, 0xc9d0d5), box(0.05, 0.06, 0.05, -0.26, 0.04, 0, 0xa8683a)],
  () => [box(0.05, 0.5, 0.3, -0.18, 0.3, 0, 0xd0402c), box(0.05, 0.5, 0.3, 0.18, 0.3, 0, 0xd0402c), box(0.5, 0.05, 0.3, 0, 0.12, 0, 0xd0402c), box(0.1, 0.1, 0.03, 0, 0.12, -0.155, IRON),
    ...cyl(0.14, 0.13, 0, 0.3, 0.24, DARK, 'x'), ...cyl(0.1, 0.17, 0, 0.3, 0.24, 0xf2b51d, 'x'), box(0.03, 0.3, 0.03, 0.02, 0.58, 0.3, IRON), box(0.14, 0.04, 0.04, 0.07, 0.73, 0.3, IRON), box(0.04, 0.12, 0.04, 0.13, 0.68, 0.3, IRON), box(0.08, 0.04, 0.04, 0.1, 0.62, 0.3, IRON)],
  () => [...[-0.13, 0, 0.13].flatMap((x) => [...cyl(0.06, 0.38, x, 0.3, 0.22, 0xd8322a), box(0.07, 0.03, 0.07, x, 0.505, 0.22, 0xf0e6cf), box(0.015, 0.1, 0.015, x, 0.56, 0.22, 0x2b2623)]), box(0.42, 0.05, 0.15, 0, 0.2, 0.22, DARK), box(0.42, 0.05, 0.15, 0, 0.4, 0.22, DARK), box(0.12, 0.1, 0.04, 0, 0.3, 0.31, 0xf2c230), box(0.05, 0.04, 0.02, 0, 0.3, 0.335, 0x1a1a1f),
    ...[-1, 0, 1].map((i) => box(0.05, 0.12, 0.05, i * 0.1, 0.36, -0.16, 0xd8322a))],
  () => [box(0.34, 0.34, 0.16, 0, 0.3, 0.22, 0x2f3b46), box(0.26, 0.12, 0.04, 0, 0.24, 0.31, 0x46586a), box(0.03, 0.62, 0.03, 0.13, 0.72, 0.24, 0xe8e2d0), box(0.032, 0.1, 0.032, 0.13, 0.66, 0.24, 0xd0312d), box(0.032, 0.1, 0.032, 0.13, 0.86, 0.24, 0xd0312d), box(0.16, 0.12, 0.12, 0.13, 1.06, 0.24, 0xf2c230), box(0.07, 0.07, 0.04, 0.13, 1.06, 0.165, 0x1a2a3a),
    ...cyl(0.045, 0.4, -0.13, 0.52, 0.24, 0xf0ece0), box(0.14, 0.18, 0.05, -0.1, 0.36, -0.16, 0x8a5a30), box(0.12, 0.15, 0.02, -0.1, 0.37, -0.19, 0xf6f4ea)],
  () => [...cyl(0.1, 0.42, -0.11, 0.32, 0.25, 0xff5fae), ...cyl(0.1, 0.42, 0.11, 0.32, 0.25, 0x35d0c0), box(0.08, 0.06, 0.08, -0.11, 0.56, 0.25, IRON), box(0.08, 0.06, 0.08, 0.11, 0.56, 0.25, IRON), box(0.42, 0.04, 0.2, 0, 0.32, 0.24, DARK), box(0.05, 0.05, 0.3, 0.27, 0.42, 0.1, DARK),
    box(0.1, 0.08, 0.02, -0.12, 0.1, -0.15, 0xff5fae), box(0.07, 0.05, 0.02, 0.05, 0.16, -0.15, 0x35d0c0), box(0.06, 0.07, 0.02, 0.14, 0.05, -0.15, 0xffc83d)],
];
const M = () => new THREE.Matrix4();
const base = M(), torso = M(), upper = M(), tmp = M(), out = M(), rot = M();
const eul = new THREE.Euler(), sph = new THREE.Sphere(new THREE.Vector3(), 3), fr = new THREE.Frustum(), vp = M(), WHITE = new THREE.Color(1, 1, 1);
const EYES = new THREE.Color(0xff8a2a);
// Teamfarbe auf Weste und Kopfbedeckung, das Outfit darunter bleibt erkennbar
const TEAM = TEAMS.map((t) => new THREE.Color(t.color)), TEAM2 = TEAM.map((c) => c.clone().multiplyScalar(0.72));

export class Actors {
  constructor(view, max = 520) {
    this.view = view; this.max = max;
    const mat = figMaterial(), gunMat = gunMaterial(), mark = markMaterial();
    this.all = []; this.marking = false; this.fx = 0;
    const mk = (parts, n = max, twin = true) => {
      const geo = Array.isArray(parts) ? merge(parts) : parts, i = instanced(geo, mat, n, 'aFx');
      i.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage);
      return this.add(i, twin ? geo : null, mark, n);
    };
    this.p = {
      head: mk(PARTS.head()), robo: mk(PARTS.robo()), body: mk(PARTS.body()), vest: mk(PARTS.vest(), max, false), lamp: mk(PARTS.lamp(), max, false),
      thigh: mk(PARTS.thigh(), max * 2), shin: mk(PARTS.shin(), max * 2), arm: mk(PARTS.arm(), max * 2),
    };
    this.hats = Object.values(HAT).map((h) => mk(h()));
    this.hair = HAIR.map((h) => mk(h(), max, false));
    this.gear = GEAR.map((h) => mk(h()));
    this.g = Array.from({ length: 9 }, (_, i) => this.add(instanced(gunFull(i), gunMat, max, 'aSkin'), null));
    // Arme zeigen fest auf Griff und Vorderschaft der jeweiligen Waffe
    const Z = new THREE.Vector3(0, 0, -1), q = new THREE.Quaternion();
    const arm = (from, to) => {
      const d = to.clone().sub(from), l = d.length();
      q.setFromUnitVectors(Z, d.normalize());
      return M().compose(from, q, new THREE.Vector3(1, 1, Math.max(0.6, l / 0.45)));
    };
    this.gunAt = new THREE.Vector3(0.13, -0.16, -0.36);
    this.gunM = M().makeScale(1.25, 1.25, 1.25).setPosition(this.gunAt);
    this.armR = arm(new THREE.Vector3(0.3, -0.03, 0), this.gunAt.clone().add(new THREE.Vector3(0, -0.04, 0.03)));
    this.armL = this.g.map((_, i) => {
      const [x, y, z] = gunInfo(i).grip2;
      return arm(new THREE.Vector3(-0.3, -0.03, 0), new THREE.Vector3(x, y - 0.03, z).multiplyScalar(1.25).add(this.gunAt));
    });
    this.armHook = arm(new THREE.Vector3(-0.3, -0.03, 0), new THREE.Vector3(-0.2, 0.42, -0.42));
  }

  add(i, twinGeo, mark, n) {
    i.castShadow = i.receiveShadow = true; i.count = 0;
    this.view.scene.add(i); this.all.push(i);
    if (twinGeo) {
      const t = instanced(twinGeo, mark, n);
      t.count = 0; t.renderOrder = 8; this.view.scene.add(t); this.all.push(t); i.userData.twin = t;
    }
    return i;
  }

  put(mesh, m, color, fx = 0) {
    const n = mesh.count++;
    m.toArray(mesh.instanceMatrix.array, n * 16);
    if (color) { color.toArray(mesh.instanceColor.array, n * 3); mesh.geometry.attributes.aFx.array[n] = fx + this.fx; }
    if (this.marking && mesh.userData.twin) { const t = mesh.userData.twin; m.toArray(t.instanceMatrix.array, t.count++ * 16); }
  }

  leg(side, hip, thigh, knee, l) {
    rot.makeRotationX(thigh).setPosition(side * 0.115, hip, 0);
    tmp.multiplyMatrices(base, rot);
    this.put(this.p.thigh, tmp, l.pants, l.fx);
    rot.makeRotationX(knee).setPosition(0, -THIGH, 0);
    out.multiplyMatrices(tmp, rot);
    this.put(this.p.shin, out, l.pants, l.fx);
  }

  update(dt, list) {
    tickSkins();
    for (const m of this.all) m.count = 0;
    const cam = this.view.camera;
    cam.updateMatrixWorld();
    fr.setFromProjectionMatrix(vp.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    const n = Math.min(list.length, this.max), p = this.p, blink = (performance.now() % 240) < 120;
    for (let k = 0; k < n; k++) {
      const e = list[k];
      sph.center.set(e.x, e.y + 0.9, e.z);
      if (!fr.intersectsSphere(sph)) continue;
      const w = e.w || 0, crouch = e.fl & 4, ground = e.fl & 8, slide = e.fl & 32, safe = e.fl & 64, hook = e.fl & 2;
      const ch = HAIR[e.char] ? e.char : 0, l = lookOf(ch, e.outfit || 0, !!e.bot);
      this.marking = !!e.mark; this.fx = e.fl & 1 ? 4 : 0;
      const tc = TEAM[e.team];
      const run = Math.min(1, (e.speed || 0) / 7);
      let hip = HIP, lean = -0.1 * run, a1, a2, k1, k2, yOff = 0;
      if (slide) { hip = 0.3; lean = 0.42; a1 = 1.62; k1 = -0.12; a2 = 1.2; k2 = -1.5; }
      else if (hook) { a1 = 0.35; k1 = -0.5; a2 = -0.5; k2 = -0.4; lean = -0.35; }
      else if (!ground) { a1 = 0.75; k1 = -1.15; a2 = -0.25; k2 = -0.75; }
      else {
        const s = Math.sin(e.phase || 0), c = Math.cos(e.phase || 0);
        const amp = (crouch ? 0.4 : 0.85) * run;
        a1 = s * amp; a2 = -s * amp;
        k1 = -Math.max(0, c) * 1.25 * run; k2 = -Math.max(0, -c) * 1.25 * run;
        yOff = Math.abs(c) * 0.05 * run;
        if (crouch) { hip = 0.4; lean = -0.32; a1 += 1.15; a2 += 0.75; k1 -= 1.95; k2 -= 1.95; }
      }
      base.makeRotationY(e.yaw).setPosition(e.x, e.y + yOff, e.z).multiply(tmp.makeScale(l.w, l.h, l.w));
      this.leg(-1, hip, a1, k1, l); this.leg(1, hip, a2, k2, l);
      rot.makeRotationX(lean).setPosition(0, hip, 0);
      torso.multiplyMatrices(base, rot);
      this.put(p.body, torso, l.shirt, l.fx);
      this.put(p.vest, torso, tc || l.vest, tc ? 0 : l.fx);
      this.put(this.gear[ch], torso, l.own);
      if (!e.bot) this.put(p.lamp, torso, tc || LAMP_MAN);
      // Kopf und Arme folgen dem Blick, unabhängig von der Neigung des Rumpfs
      rot.makeRotationFromEuler(eul.set(e.pitch * 0.75 - lean, 0, 0)).setPosition(0, 0.56, 0);
      out.multiplyMatrices(torso, rot);
      if (e.bot) this.put(p.robo, out, EYES);
      else { this.put(p.head, out, l.skin); this.put(this.hair[ch], out, WHITE); }
      if (l.hatIx >= 0) this.put(this.hats[l.hatIx], out, safe && blink ? SAFE : tc ? TEAM2[e.team] : l.hat, tc ? 0 : l.fx);
      rot.makeRotationX(e.pitch - lean).setPosition(0, 0.5, 0);
      upper.multiplyMatrices(torso, rot);
      this.put(p.arm, out.multiplyMatrices(upper, this.armR), l.shirt, l.fx);
      this.put(p.arm, out.multiplyMatrices(upper, hook ? this.armHook : this.armL[w]), l.shirt, l.fx);
      const g = this.g[w];
      g.geometry.attributes.aSkin.array[g.count] = e.skin || 0;
      this.put(g, out.multiplyMatrices(upper, this.gunM));
    }
    for (const m of this.all) {
      m.visible = m.count > 0;
      if (!m.count) continue;
      send(m.instanceMatrix, m.count * 16);
      if (m.instanceColor) send(m.instanceColor, m.count * 3);
      const a = m.geometry.attributes;
      if (a.aFx) send(a.aFx, m.count); else if (a.aSkin) send(a.aSkin, m.count);
    }
  }
}
function send(a, n) { a.clearUpdateRanges(); a.addUpdateRange(0, n); a.needsUpdate = true; }

/* Namen und Pfeile über Teammitgliedern, auch durch Wände zu sehen */
export class Tags {
  constructor(view) { this.view = view; this.map = new Map(); }
  make(name, team) {
    const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = 256; c.height = 72;
    g.font = "600 26px Sora, sans-serif"; g.textAlign = 'center'; g.lineWidth = 6; g.lineJoin = 'round';
    g.strokeStyle = 'rgba(12,12,15,.85)'; g.fillStyle = '#fff'; g.strokeText(name, 128, 28, 240); g.fillText(name, 128, 28, 240);
    g.beginPath(); g.moveTo(112, 42); g.lineTo(144, 42); g.lineTo(128, 64); g.closePath(); g.stroke(); g.fillStyle = TEAMS[team].css; g.fill();
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, depthWrite: false, fog: false, transparent: true, sizeAttenuation: false }));
    s.renderOrder = 20; s.center.set(0.5, 0); this.view.scene.add(s);
    return { s, name, team };
  }
  drop(id) { const t = this.map.get(id); if (t) { this.view.scene.remove(t.s); t.s.material.map.dispose(); t.s.material.dispose(); this.map.delete(id); } }
  /* list: [{ id, name, team, x, y, z }] */
  update(list) {
    const seen = new Set(), cam = this.view.camera.position;
    for (const o of list) {
      seen.add(o.id);
      let t = this.map.get(o.id);
      if (t && (t.name !== o.name || t.team !== o.team)) { this.drop(o.id); t = null; }
      if (!t) this.map.set(o.id, t = this.make(o.name, o.team));
      const d = Math.hypot(o.x - cam.x, o.y - cam.y, o.z - cam.z), k = 0.4 * Math.max(0.6, Math.min(1, 14 / d));
      t.s.position.set(o.x, o.y + 2.05, o.z); t.s.scale.set(k, k * 72 / 256, 1); t.s.material.opacity = d < 2 ? 0 : 0.92;
    }
    for (const id of [...this.map.keys()]) if (!seen.has(id)) this.drop(id);
  }
}
