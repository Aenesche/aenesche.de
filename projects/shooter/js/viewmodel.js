/* Waffen aus Klötzen: einmal für die eigene Hand, einmal für die Mitspieler. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const col = new THREE.Color();
export function paint(g, color) {
  g = g.index ? g.toNonIndexed() : g;
  g.deleteAttribute('uv');
  const n = g.attributes.position.count, a = new Float32Array(n * 3);
  col.set(color);
  for (let i = 0; i < n; i++) { a[i * 3] = col.r; a[i * 3 + 1] = col.g; a[i * 3 + 2] = col.b; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
}
export function box(w, h, d, x, y, z, color, rx = 0, ry = 0, rz = 0) {
  const g = new THREE.BoxGeometry(w, h, d);
  if (rz) g.rotateZ(rz); if (ry) g.rotateY(ry); if (rx) g.rotateX(rx);
  return paint(g.translate(x, y, z), color);
}
function cyl(r0, r1, len, seg, x, y, z, color, axis = 'z') {
  const g = new THREE.CylinderGeometry(r0, r1, len, seg);
  if (axis === 'z') g.rotateX(-Math.PI / 2); else if (axis === 'x') g.rotateZ(Math.PI / 2);
  return paint(g.translate(x, y, z), color);
}
export const merge = (l) => mergeGeometries(l);

const DARK = 0x23262b, MID = 0x4a5058, STEEL = 0xaeb6bd, WOOD = 0xa8683a, YEL = 0xf5b71c, RED = 0xc8382c, BRASS = 0xd99b34;

// Ursprung = Griff, Lauf zeigt nach -z. muzzle = Laufspitze
const GUNS = [
  { muzzle: [0, 0.075, -0.53], grip2: [0, 0.0, -0.27], parts: () => [
    // Tacker: Druckluftnagler mit Trommel
    box(0.075, 0.1, 0.34, 0, 0.075, -0.1, YEL),
    box(0.079, 0.03, 0.3, 0, 0.075, -0.1, DARK),
    box(0.06, 0.055, 0.12, 0, 0.09, -0.32, MID),
    box(0.034, 0.034, 0.14, 0, 0.075, -0.44, STEEL),
    box(0.052, 0.052, 0.035, 0, 0.075, -0.5, DARK),
    box(0.05, 0.15, 0.062, 0, -0.045, 0.02, DARK, 0.22),
    box(0.02, 0.03, 0.05, 0, -0.005, -0.045, RED),
    cyl(0.078, 0.078, 0.066, 12, 0, -0.03, -0.2, MID, 'x'),
    cyl(0.052, 0.052, 0.074, 12, 0, -0.03, -0.2, YEL, 'x'),
    cyl(0.018, 0.018, 0.08, 8, 0, -0.03, -0.2, DARK, 'x'),
    cyl(0.045, 0.045, 0.09, 10, 0, 0.06, 0.105, MID),
    box(0.03, 0.03, 0.1, 0, 0.055, 0.18, DARK),
    box(0.058, 0.13, 0.035, 0, 0.03, 0.235, DARK),
    box(0.012, 0.03, 0.012, 0, 0.14, -0.35, DARK),
    box(0.01, 0.03, 0.02, -0.018, 0.14, 0.03, DARK), box(0.01, 0.03, 0.02, 0.018, 0.14, 0.03, DARK),
  ] },
  { muzzle: [0, 0.085, -0.55], grip2: [0, 0.005, -0.3], parts: () => [
    // Kelle: Doppelflinte mit Maurerkelle unterm Lauf
    cyl(0.027, 0.027, 0.46, 8, -0.029, 0.085, -0.32, MID),
    cyl(0.027, 0.027, 0.46, 8, 0.029, 0.085, -0.32, MID),
    cyl(0.019, 0.019, 0.462, 8, -0.029, 0.085, -0.322, 0x0b0c0e),
    cyl(0.019, 0.019, 0.462, 8, 0.029, 0.085, -0.322, 0x0b0c0e),
    box(0.128, 0.018, 0.03, 0, 0.085, -0.5, BRASS), box(0.128, 0.05, 0.02, 0, 0.085, -0.5, DARK),
    box(0.1, 0.095, 0.17, 0, 0.065, -0.03, STEEL),
    box(0.104, 0.03, 0.1, 0, 0.055, -0.02, BRASS),
    box(0.082, 0.05, 0.2, 0, 0.03, -0.28, WOOD),
    box(0.05, 0.14, 0.06, 0, -0.03, 0.05, WOOD, 0.35),
    box(0.055, 0.075, 0.18, 0, 0.03, 0.14, WOOD, 0.14),
    box(0.06, 0.12, 0.05, 0, 0.002, 0.235, WOOD),
    box(0.064, 0.124, 0.014, 0, 0.002, 0.266, RED),
    box(0.02, 0.02, 0.12, 0, 0.0, -0.42, DARK),
    trowel(),
  ] },
  { muzzle: [0, 0.075, -0.86], grip2: [0, 0.01, -0.3], parts: () => [
    // Senkblei: langer Lauf, Lot an der Spitze, Wasserwaage als Zielfernrohr
    box(0.03, 0.03, 0.6, 0, 0.075, -0.45, MID),
    cyl(0.034, 0.02, 0.09, 8, 0, 0.075, -0.74, BRASS), cyl(0.012, 0.034, 0.08, 8, 0, 0.075, -0.825, BRASS),
    cyl(0.028, 0.028, 0.02, 8, 0, 0.075, -0.685, RED),
    box(0.06, 0.085, 0.26, 0, 0.055, -0.04, 0x2d5f8a),
    box(0.05, 0.045, 0.26, 0, 0.035, -0.28, WOOD),
    box(0.045, 0.14, 0.055, 0, -0.045, 0.055, WOOD, 0.3),
    box(0.045, 0.06, 0.2, 0, 0.045, 0.18, WOOD), box(0.05, 0.12, 0.05, 0, 0.02, 0.285, WOOD), box(0.054, 0.126, 0.014, 0, 0.02, 0.316, DARK),
    box(0.03, 0.09, 0.07, 0, -0.03, -0.08, DARK),
    box(0.05, 0.05, 0.25, 0, 0.158, -0.06, YEL), box(0.056, 0.056, 0.018, 0, 0.158, -0.18, DARK), box(0.056, 0.056, 0.018, 0, 0.158, 0.06, DARK),
    box(0.052, 0.028, 0.07, 0, 0.162, -0.06, 0x9be04a), box(0.054, 0.02, 0.018, 0, 0.165, -0.05, 0xe9ffd0),
    box(0.02, 0.03, 0.03, 0, 0.115, -0.12, DARK), box(0.02, 0.03, 0.03, 0, 0.115, 0.01, DARK),
    box(0.07, 0.014, 0.014, 0.045, 0.08, 0.03, STEEL), box(0.024, 0.024, 0.024, 0.085, 0.075, 0.03, DARK),
  ] },
  { muzzle: [0, 0.1, -0.56], grip2: [0, -0.005, -0.26], ball: [0, 0.1, -0.5], parts: () => [
    // Abrissbirne: dickes Rohr, vorn sitzt die Kugel
    cyl(0.1, 0.1, 0.52, 10, 0, 0.1, -0.12, RED),
    cyl(0.112, 0.112, 0.06, 10, 0, 0.1, -0.37, DARK), cyl(0.112, 0.112, 0.05, 10, 0, 0.1, 0.13, DARK),
    cyl(0.104, 0.104, 0.05, 10, 0, 0.1, -0.24, YEL), cyl(0.104, 0.104, 0.05, 10, 0, 0.1, 0.0, YEL),
    cyl(0.07, 0.12, 0.09, 10, 0, 0.1, 0.19, MID),
    box(0.05, 0.15, 0.06, 0, -0.06, 0.02, DARK, 0.2), box(0.045, 0.12, 0.05, 0, -0.05, -0.26, DARK),
    box(0.03, 0.07, 0.03, -0.11, 0.18, -0.2, DARK), box(0.05, 0.05, 0.012, -0.11, 0.225, -0.2, 0x6fd0ff),
    box(0.03, 0.03, 0.03, 0.11, 0.13, -0.1, STEEL), box(0.02, 0.03, 0.04, 0.115, 0.12, -0.05, STEEL), box(0.03, 0.03, 0.03, 0.11, 0.105, -0.01, STEEL),
  ] },
];

function trowel() {
  // spitzes Kellenblatt
  const s = new THREE.Shape();
  s.moveTo(-0.055, 0); s.lineTo(0.055, 0); s.lineTo(0.04, 0.08); s.lineTo(0, 0.2); s.lineTo(-0.04, 0.08);
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.008, bevelEnabled: false });
  g.rotateX(-Math.PI / 2);
  return paint(g.translate(0, -0.006, -0.47), 0xd3dade);
}
export function ballGeometry(r = 0.088) {
  return merge([
    paint(new THREE.IcosahedronGeometry(r, 1), 0x34383f),
    box(r * 0.5, r * 0.5, r * 0.5, 0, 0, r * 0.98, STEEL),
  ]);
}

const cache = [];
export function gunGeometry(i) { return cache[i] || (cache[i] = merge(GUNS[i].parts())); }
export const gunInfo = (i) => GUNS[i];

const SLEEVE = 0xe8762a, GLOVE = 0xd0a060;
const REST = [[0.2, -0.215, -0.52], [0.19, -0.21, -0.5], [0.19, -0.225, -0.5], [0.24, -0.29, -0.5]];
const AIM = [[0, -0.163, -0.5], [0, -0.15, -0.46], [0, -0.158, -0.34], [0.1, -0.25, -0.44]];
const KICK = [0.5, 1.5, 1.8, 1.7];

export class ViewModel {
  constructor(view) {
    this.view = view;
    this.root = new THREE.Group();
    view.vmScene.add(this.root);
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
    this.guns = GUNS.map((g, i) => {
      const grp = new THREE.Group();
      grp.add(new THREE.Mesh(gunGeometry(i), mat));
      const [gx, gy, gz] = g.grip2;
      // Handschuhe und Ärmel
      grp.add(new THREE.Mesh(merge([
        box(0.085, 0.075, 0.09, 0.004, -0.055, 0.03, GLOVE, 0.2),
        box(0.09, 0.09, 0.3, 0.035, -0.115, 0.2, SLEEVE, -0.32, 0.12), box(0.094, 0.094, 0.04, 0.032, -0.105, 0.14, 0xe9e6da, -0.32, 0.12),
        box(0.09, 0.055, 0.1, gx - 0.005, gy - 0.02, gz, GLOVE), box(0.03, 0.07, 0.09, gx - 0.05, gy + 0.012, gz, GLOVE),
        box(0.085, 0.085, 0.36, gx - 0.1, gy - 0.125, gz + 0.15, SLEEVE, -0.5, -0.5), box(0.09, 0.09, 0.04, gx - 0.052, gy - 0.075, gz + 0.065, 0xe9e6da, -0.5, -0.5),
      ]), mat));
      if (g.ball) { const b = new THREE.Mesh(ballGeometry(), mat); b.position.set(...g.ball); grp.add(b); grp.userData.ball = b; }
      grp.visible = false;
      this.root.add(grp);
      return grp;
    });
    // Mündungsfeuer
    const fl = new THREE.Shape();
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2, r = i % 2 ? 0.032 : 0.105;
      if (i) fl.lineTo(Math.cos(a) * r, Math.sin(a) * r); else fl.moveTo(r, 0);
    }
    this.flash = new THREE.Mesh(merge([
      paint(new THREE.ShapeGeometry(fl), 0xffb52e), paint(new THREE.CircleGeometry(0.04, 6).translate(0, 0, 0.004), 0xfffbe0),
      paint(new THREE.ConeGeometry(0.035, 0.2, 5).rotateX(-Math.PI / 2).translate(0, 0, -0.1), 0xffd257),
    ]), new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, transparent: true, opacity: 0.95 }));
    this.flash.visible = false;
    this.root.add(this.flash);
    this.cur = 0; this.want = 0; this.swap = 1; this.kick = 0; this.kv = 0; this.flashT = 0; this.ballT = 1;
    this.t = 0; this.sx = 0; this.sy = 0; this.land = 0; this.airT = 0; this.nadeT = 0; this.slideK = 0; this.zoomK = 0;
  }

  fire(w) {
    this.kv += KICK[w] * 5.5;
    if (w !== 3) { this.flashT = 0.045; this.flash.rotation.z = Math.random() * 6; this.flash.scale.setScalar(w === 0 ? 0.8 + Math.random() * 0.3 : 1.45); }
    else this.ballT = 0;
  }
  nade() { this.nadeT = 1; }

  update(dt, o) {
    dt = Math.min(dt, 0.05);
    const gone = o.zoom > 0.75 && o.weapon === 2;
    this.view.showViewmodel = o.visible && !gone;
    if (o.weapon !== this.want) { this.want = o.weapon; this.swap = Math.min(this.swap, 1); this.down = true; }
    if (this.down) { this.swap -= dt * 9; if (this.swap <= 0) { this.swap = 0; this.cur = this.want; this.down = false; } }
    else this.swap = Math.min(1, this.swap + dt * 6);
    for (let i = 0; i < 4; i++) this.guns[i].visible = i === this.cur;
    // Rückstoß als Feder
    this.kv += (-this.kick * 260 - this.kv * 24) * dt;
    this.kick += this.kv * dt;
    const sp = Math.min(1, o.speed / 7.4), walk = o.ground && !o.slide ? sp : 0;
    this.t += dt * (4 + 7 * sp);
    this.sx += (Math.max(-0.05, Math.min(0.05, o.dyaw * 0.9)) - this.sx) * Math.min(1, dt * 11);
    this.sy += (Math.max(-0.05, Math.min(0.05, o.dpitch * 0.9)) - this.sy) * Math.min(1, dt * 11);
    if (!o.ground) this.airT = Math.min(1, this.airT + dt * 4);
    else { if (this.airT > 0.6) this.land = 1; this.airT = 0; }
    this.land = Math.max(0, this.land - dt * 5);
    this.slideK += ((o.slide ? 1 : 0) - this.slideK) * Math.min(1, dt * 12);
    this.nadeT = Math.max(0, this.nadeT - dt * 2.8);
    const z = o.zoom, hip = 1 - z * 0.88, a = REST[this.cur], b = AIM[this.cur];
    const rl = o.reload > 0 ? Math.sin(Math.min(1, o.reload) * Math.PI) : 0;
    const rp = Math.min(1, rl * 1.8);
    const sw = 1 - this.swap, nd = Math.sin(this.nadeT * Math.PI);
    const bx = Math.sin(this.t) * 0.011 * walk * hip, by = -Math.abs(Math.cos(this.t)) * 0.013 * walk * hip + Math.sin(this.t * 0.35) * 0.0018;
    const g = this.root;
    g.position.set(
      a[0] + (b[0] - a[0]) * z + bx + this.sx * hip,
      a[1] + (b[1] - a[1]) * z + by - this.sy * hip - this.airT * 0.018 - Math.sin(this.land * Math.PI) * 0.03 - sw * 0.3 - rp * 0.07 - nd * 0.16,
      a[2] + (b[2] - a[2]) * z + this.kick * 0.09,
    );
    g.rotation.set(
      this.kick * 0.13 * (1 - z * 0.5) - sw * 0.7 + rp * 0.42 - this.sy * 1.4 * hip - nd * 0.5,
      this.sx * 1.6 * hip + rp * 0.3 + (1 - z) * 0.045,
      -rp * 0.5 - this.sx * 2 * hip + this.slideK * 0.42 * hip + Math.sin(this.t) * 0.012 * walk * hip,
    );
    this.flashT -= dt;
    this.flash.visible = this.flashT > 0;
    const m = GUNS[this.cur].muzzle;
    this.flash.position.set(m[0], m[1], m[2]);
    this.ballT = Math.min(1, this.ballT + dt * 2.2);
    const ball = this.guns[3].userData.ball, k = Math.max(0.001, (this.ballT - 0.45) / 0.55);
    ball.visible = this.ballT > 0.45; ball.scale.setScalar(Math.min(1, k)); ball.position.z = -0.5 + (1 - Math.min(1, k)) * 0.2;
  }

  /* Laufspitze in Weltkoordinaten, etwa 0,8 m vor der Kamera */
  muzzleWorld(out) {
    const m = GUNS[this.cur].muzzle;
    this.root.updateMatrixWorld();
    out.set(m[0], m[1], m[2]).applyMatrix4(this.root.matrixWorld).project(this.view.vmCamera);
    this.view.camera.updateMatrixWorld();
    out.z = 0.5;
    out.unproject(this.view.camera).sub(this.view.camera.position).normalize().multiplyScalar(0.8);
    return out.add(this.view.camera.position);
  }
}
