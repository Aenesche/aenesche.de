/* Bauarbeiter aus Klötzen. Jedes Körperteil ist ein InstancedMesh, damit auch
   500 Figuren nur eine Handvoll Zeichenaufrufe kosten. */
import * as THREE from 'three';
import { box, merge, gunGeometry, gunInfo } from './viewmodel.js';

const MAX = 520;
const VEST = [0xff7a1a, 0xc9f03a, 0xff5a3c, 0x39d0c0, 0xffc21a, 0xff6fae].map((c) => new THREE.Color(c));
const SKIN = [0xe8b48c, 0xc98d62, 0x8d5a3a, 0xf0c8a4, 0x6b432c].map((c) => new THREE.Color(c));
const HELM_BOT = new THREE.Color(0xffc31a), HELM_MAN = new THREE.Color(0xe2362b);
const SAFE = new THREE.Color(0xffffff);
const PANTS = 0x35506e, BOOT = 0x2a2422, SHIRT = 0x4a5a6b, STRIPE = 0xf0f3e6;

// Maße: Hüfte 0,8 m, Schulter 1,32 m, Kopfpunkt 1,38 m
const HIP = 0.8, THIGH = 0.4;
const PARTS = {
  head: () => [box(0.32, 0.33, 0.32, 0, 0.165, 0, 0xffffff), box(0.05, 0.075, 0.01, -0.075, 0.17, -0.164, 0x1a1a1f), box(0.05, 0.075, 0.01, 0.075, 0.17, -0.164, 0x1a1a1f),
    box(0.16, 0.05, 0.02, 0, 0.06, -0.16, 0x55392b)],
  helm: () => [box(0.38, 0.12, 0.4, 0, 0.33, 0.005, 0xffffff), box(0.3, 0.07, 0.32, 0, 0.42, 0.005, 0xffffff), box(0.07, 0.03, 0.34, 0, 0.465, 0.005, 0xd8d8d8), box(0.36, 0.03, 0.13, 0, 0.285, -0.23, 0xe0e0e0)],
  body: () => [box(0.44, 0.56, 0.24, 0, 0.27, 0, SHIRT), box(0.46, 0.06, 0.26, 0, 0.03, 0, 0x5a3d26), box(0.1, 0.11, 0.07, 0.25, 0.0, 0.02, 0x8a5a30), box(0.08, 0.08, 0.02, 0, 0.03, -0.13, 0xd8b04a),
    box(0.492, 0.05, 0.292, 0, 0.22, 0, STRIPE), box(0.05, 0.42, 0.292, -0.13, 0.33, 0, STRIPE), box(0.05, 0.42, 0.292, 0.13, 0.33, 0, STRIPE)],
  vest: () => [box(0.485, 0.42, 0.285, 0, 0.33, 0, 0xffffff)],
  thigh: () => [box(0.19, 0.44, 0.21, 0, -0.2, 0, PANTS)],
  shin: () => [box(0.17, 0.36, 0.19, 0, -0.17, 0, PANTS), box(0.2, 0.11, 0.3, 0, -0.345, -0.045, BOOT), box(0.18, 0.09, 0.03, 0, -0.02, -0.1, 0x22303f)],
  arm: () => [box(0.14, 0.14, 0.42, 0, 0, -0.19, SHIRT), box(0.145, 0.145, 0.05, 0, 0, -0.2, STRIPE), box(0.12, 0.12, 0.13, 0, 0, -0.45, 0x3b3f46)],
};
const M = () => new THREE.Matrix4();
const base = M(), torso = M(), upper = M(), tmp = M(), out = M(), rot = M();
const eul = new THREE.Euler(), sph = new THREE.Sphere(new THREE.Vector3(), 3), fr = new THREE.Frustum(), vp = M();

export class Actors {
  constructor(view) {
    this.view = view;
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
    const gunMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
    const mk = (geo, m, tint, n = MAX) => {
      const i = new THREE.InstancedMesh(geo, m, n);
      i.frustumCulled = false; i.castShadow = true; i.receiveShadow = true; i.count = 0;
      i.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      if (tint) { i.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3); i.instanceColor.setUsage(THREE.DynamicDrawUsage); }
      view.scene.add(i);
      return i;
    };
    this.p = {
      head: mk(merge(PARTS.head()), mat, true), helm: mk(merge(PARTS.helm()), mat, true),
      body: mk(merge(PARTS.body()), mat, false), vest: mk(merge(PARTS.vest()), mat, true),
      thigh: mk(merge(PARTS.thigh()), mat, false, MAX * 2), shin: mk(merge(PARTS.shin()), mat, false, MAX * 2),
      arm: mk(merge(PARTS.arm()), mat, false, MAX * 2),
    };
    this.g = [0, 1, 2, 3].map((i) => mk(gunGeometry(i), gunMat, false));
    this.all = [...Object.values(this.p), ...this.g];
    // Arme zeigen fest auf Griff und Vorderschaft der jeweiligen Waffe
    const Z = new THREE.Vector3(0, 0, -1), q = new THREE.Quaternion(), s1 = new THREE.Vector3(1, 1, 1);
    const arm = (from, to) => {
      const d = to.clone().sub(from), l = d.length();
      q.setFromUnitVectors(Z, d.normalize());
      return M().compose(from, q, s1.set(1, 1, Math.max(0.6, l / 0.45)).clone());
    };
    this.gunAt = new THREE.Vector3(0.13, -0.16, -0.36);
    this.gunM = M().makeScale(1.25, 1.25, 1.25).setPosition(this.gunAt);
    this.armR = arm(new THREE.Vector3(0.3, -0.03, 0), this.gunAt.clone().add(new THREE.Vector3(0, -0.04, 0.03)));
    this.armL = [0, 1, 2, 3].map((i) => {
      const [x, y, z] = gunInfo(i).grip2;
      return arm(new THREE.Vector3(-0.3, -0.03, 0), new THREE.Vector3(x, y - 0.03, z).multiplyScalar(1.25).add(this.gunAt));
    });
  }

  put(mesh, m, color) {
    const n = mesh.count++;
    m.toArray(mesh.instanceMatrix.array, n * 16);
    if (color) color.toArray(mesh.instanceColor.array, n * 3);
  }

  leg(side, hip, thigh, knee) {
    rot.makeRotationX(thigh).setPosition(side * 0.115, hip, 0);
    tmp.multiplyMatrices(base, rot);
    this.put(this.p.thigh, tmp);
    rot.makeRotationX(knee).setPosition(0, -THIGH, 0);
    out.multiplyMatrices(tmp, rot);
    this.put(this.p.shin, out);
  }

  update(dt, list) {
    for (const m of this.all) m.count = 0;
    const cam = this.view.camera;
    cam.updateMatrixWorld();
    fr.setFromProjectionMatrix(vp.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    const n = Math.min(list.length, MAX), p = this.p;
    for (let k = 0; k < n; k++) {
      const e = list[k];
      sph.center.set(e.x, e.y + 0.9, e.z);
      if (!fr.intersectsSphere(sph)) continue;
      const w = e.fl & 3, crouch = e.fl & 4, ground = e.fl & 8, slide = e.fl & 32, safe = e.fl & 64;
      const run = Math.min(1, (e.speed || 0) / 7);
      let hip = HIP, lean = -0.1 * run, a1, a2, k1, k2, yOff = 0;
      if (slide) { hip = 0.3; lean = 0.42; a1 = 1.62; k1 = -0.12; a2 = 1.2; k2 = -1.5; }
      else if (!ground) { a1 = 0.75; k1 = -1.15; a2 = -0.25; k2 = -0.75; }
      else {
        const s = Math.sin(e.phase || 0), c = Math.cos(e.phase || 0);
        const amp = (crouch ? 0.4 : 0.85) * run;
        a1 = s * amp; a2 = -s * amp;
        k1 = -Math.max(0, c) * 1.25 * run; k2 = -Math.max(0, -c) * 1.25 * run;
        yOff = Math.abs(c) * 0.05 * run;
        if (crouch) { hip = 0.4; lean = -0.32; a1 += 1.15; a2 += 0.75; k1 -= 1.95; k2 -= 1.95; }
      }
      base.makeRotationY(e.yaw).setPosition(e.x, e.y + yOff, e.z);
      this.leg(-1, hip, a1, k1); this.leg(1, hip, a2, k2);
      rot.makeRotationX(lean).setPosition(0, hip, 0);
      torso.multiplyMatrices(base, rot);
      const id = e.id | 0;
      this.put(p.body, torso);
      this.put(p.vest, torso, VEST[(id * 7) % VEST.length]);
      // Kopf und Arme folgen dem Blick, unabhängig von der Neigung des Rumpfs
      rot.makeRotationFromEuler(eul.set(e.pitch * 0.75 - lean, 0, 0)).setPosition(0, 0.56, 0);
      out.multiplyMatrices(torso, rot);
      this.put(p.head, out, SKIN[(id * 13) % SKIN.length]);
      this.put(p.helm, out, safe && (performance.now() % 240) < 120 ? SAFE : e.bot ? HELM_BOT : HELM_MAN);
      rot.makeRotationX(e.pitch - lean).setPosition(0, 0.5, 0);
      upper.multiplyMatrices(torso, rot);
      this.put(p.arm, out.multiplyMatrices(upper, this.armR));
      this.put(p.arm, out.multiplyMatrices(upper, this.armL[w]));
      this.put(this.g[w], out.multiplyMatrices(upper, this.gunM));
    }
    for (const m of this.all) {
      m.visible = m.count > 0;
      if (!m.count) continue;
      m.instanceMatrix.clearUpdateRanges(); m.instanceMatrix.addUpdateRange(0, m.count * 16); m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) { m.instanceColor.clearUpdateRanges(); m.instanceColor.addUpdateRange(0, m.count * 3); m.instanceColor.needsUpdate = true; }
    }
  }
}
