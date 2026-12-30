/* Waffen aus Klötzen: einmal für die eigene Hand, einmal für die Mitspieler. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { gunMaterial, figMaterial, instanced, tickSkins } from './skinlook.js';
import { lookOf } from './wardrobe.js';

const DARK = 0x23262b, MID = 0x4a5058, STEEL = 0xaeb6bd, WOOD = 0xa8683a, YEL = 0xf5b71c, RED = 0xc8382c, BRASS = 0xd99b34, BLUE = 0x2d5f8a, ORA = 0xf07a22, TEAL = 0x1f8f86;
// Welche Grundfarbe welche Rolle in der Lackierung spielt
const PART = { [YEL]: 1, [RED]: 1, [WOOD]: 1, [BLUE]: 1, [ORA]: 1, [TEAL]: 1, [MID]: 2, [STEEL]: 2, [BRASS]: 2, [DARK]: 3 };
const col = new THREE.Color();
/* Farbe, die später je Instanz eingefärbt wird (Kleidung), und Farbe für Lampen */
export const TINT = 'tint', LAMP = 'lamp';
export function paint(g, color) {
  g = g.index ? g.toNonIndexed() : g;
  g.deleteAttribute('uv');
  const n = g.attributes.position.count, a = new Float32Array(n * 3);
  const t = color === TINT ? 1 : color === LAMP ? 2 : 0;
  col.set(t ? 0xffffff : color);
  for (let i = 0; i < n; i++) { a[i * 3] = col.r; a[i * 3 + 1] = col.g; a[i * 3 + 2] = col.b; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  g.setAttribute('aTint', new THREE.BufferAttribute(new Float32Array(n).fill(t), 1));
  g.setAttribute('aPart', new THREE.BufferAttribute(new Float32Array(n).fill(PART[color] || 0), 1));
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
    box(0.06, 0.085, 0.26, 0, 0.055, -0.04, BLUE),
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
  { muzzle: [0, 0.075, -0.4], grip2: [0, 0.0, -0.22], parts: () => [
    // Heftklammer: riesiger Bürohefter mit Pistolengriff
    box(0.078, 0.05, 0.44, 0, 0.1, -0.14, TEAL), box(0.066, 0.026, 0.4, 0, 0.136, -0.14, STEEL), box(0.05, 0.02, 0.2, 0, 0.156, -0.1, TEAL),
    box(0.07, 0.03, 0.44, 0, 0.045, -0.15, STEEL), box(0.074, 0.012, 0.46, 0, 0.066, -0.15, DARK),
    box(0.082, 0.07, 0.05, 0, 0.08, -0.365, MID), box(0.05, 0.022, 0.03, 0, 0.075, -0.395, DARK),
    cyl(0.03, 0.03, 0.09, 10, 0, 0.1, 0.085, DARK, 'x'), cyl(0.014, 0.014, 0.096, 8, 0, 0.1, 0.085, BRASS, 'x'),
    box(0.05, 0.14, 0.06, 0, -0.045, 0.03, DARK, 0.25), box(0.018, 0.03, 0.045, 0, 0.0, -0.035, RED),
    box(0.04, 0.17, 0.055, 0, -0.045, -0.13, STEEL, -0.12), box(0.044, 0.02, 0.06, 0, -0.13, -0.12, TEAL, -0.12),
    ...[0, 1, 2, 3, 4].map((i) => box(0.043, 0.006, 0.057, 0, -0.105 + i * 0.026, -0.123 - i * 0.003, DARK, -0.12)),
    box(0.012, 0.026, 0.012, 0, 0.176, -0.3, DARK), box(0.034, 0.022, 0.014, 0, 0.176, 0.0, DARK),
  ] },
  { muzzle: [0, 0.105, -0.37], grip2: [-0.012, -0.05, -0.0], parts: () => [
    // Nieter: schwerer Revolver mit Nietentrommel
    box(0.044, 0.05, 0.26, 0, 0.105, -0.24, STEEL), box(0.05, 0.026, 0.22, 0, 0.066, -0.22, MID), cyl(0.028, 0.034, 0.05, 8, 0, 0.105, -0.355, BRASS),
    cyl(0.013, 0.013, 0.01, 8, 0, 0.105, -0.381, 0x0b0c0e),
    box(0.05, 0.03, 0.24, 0, 0.142, -0.12, RED), box(0.05, 0.11, 0.03, 0, 0.09, -0.115, STEEL), box(0.052, 0.12, 0.05, 0, 0.085, 0.02, STEEL),
    cyl(0.058, 0.058, 0.095, 12, 0, 0.09, -0.05, MID),
    ...[0, 1, 2, 3, 4, 5].map((i) => cyl(0.013, 0.013, 0.104, 6, Math.cos(i * 1.047) * 0.04, 0.09 + Math.sin(i * 1.047) * 0.04, -0.05, BRASS)),
    box(0.03, 0.05, 0.03, 0, 0.145, 0.055, MID, -0.6), box(0.05, 0.16, 0.062, 0, -0.03, 0.06, WOOD, 0.38), box(0.056, 0.03, 0.07, 0, -0.105, 0.09, BRASS, 0.38),
    box(0.016, 0.03, 0.02, 0, 0.012, -0.012, BRASS), box(0.012, 0.012, 0.1, 0, -0.012, -0.01, STEEL),
    box(0.012, 0.03, 0.02, 0, 0.142, -0.34, RED), box(0.034, 0.018, 0.014, 0, 0.166, -0.01, DARK),
  ] },
  { muzzle: [0, 0.09, -0.55], grip2: [-0.045, 0.02, -0.24], blade: [0.0, 0.09, -0.46], parts: () => [
    // Kreissäge: Werfer mit offenem Blatt
    box(0.1, 0.1, 0.24, 0, 0.075, -0.05, ORA), box(0.106, 0.03, 0.2, 0, 0.075, -0.05, DARK),
    box(0.03, 0.05, 0.36, -0.05, 0.09, -0.3, MID), box(0.03, 0.05, 0.36, 0.05, 0.09, -0.3, MID),
    cyl(0.03, 0.03, 0.16, 8, 0, 0.09, -0.46, STEEL, 'x'), cyl(0.045, 0.045, 0.022, 10, 0.074, 0.09, -0.46, ORA, 'x'), cyl(0.045, 0.045, 0.022, 10, -0.074, 0.09, -0.46, ORA, 'x'),
    box(0.018, 0.09, 0.3, 0, 0.2, -0.28, ORA), box(0.022, 0.03, 0.24, 0, 0.25, -0.27, DARK),
    cyl(0.055, 0.055, 0.13, 10, 0.06, 0.09, -0.04, MID, 'x'), cyl(0.03, 0.03, 0.012, 8, 0.13, 0.09, -0.04, DARK, 'x'),
    box(0.05, 0.15, 0.06, 0, -0.045, 0.045, DARK, 0.22), box(0.05, 0.05, 0.14, 0, 0.045, 0.13, DARK), box(0.058, 0.13, 0.035, 0, 0.025, 0.21, ORA),
    box(0.02, 0.03, 0.05, 0, -0.005, -0.02, RED), cyl(0.012, 0.012, 0.1, 6, -0.03, 0.15, 0.06, DARK),
  ] },
  { muzzle: [0, 0.06, -0.78], grip2: [-0.08, 0.075, -0.2], bit: true, parts: () => [
    // Presslufthammer: quer gehalten, vorn der Meißel
    cyl(0.07, 0.07, 0.3, 10, 0, 0.06, -0.14, YEL), cyl(0.076, 0.076, 0.03, 10, 0, 0.06, -0.02, DARK), cyl(0.076, 0.076, 0.03, 10, 0, 0.06, -0.25, DARK),
    cyl(0.05, 0.066, 0.1, 10, 0, 0.06, -0.33, MID), cyl(0.036, 0.036, 0.06, 8, 0, 0.06, -0.4, STEEL),
    box(0.11, 0.09, 0.1, 0, 0.06, 0.05, MID), box(0.114, 0.03, 0.06, 0, 0.09, 0.05, YEL),
    box(0.3, 0.032, 0.036, -0.02, 0.075, -0.2, DARK), box(0.07, 0.044, 0.048, -0.15, 0.075, -0.2, RED),
    box(0.05, 0.15, 0.06, 0, -0.055, 0.05, DARK, 0.15), box(0.02, 0.03, 0.05, 0, -0.005, 0.0, RED),
    cyl(0.018, 0.018, 0.2, 6, 0.03, 0.02, 0.18, DARK), cyl(0.024, 0.024, 0.03, 8, 0.03, 0.02, 0.1, BRASS),
    box(0.12, 0.012, 0.14, 0, 0.134, -0.13, DARK), ...[0, 1, 2].map((i) => box(0.146, 0.012, 0.014, 0, 0.06, -0.09 - i * 0.05, DARK)),
  ] },
  { muzzle: [0, 0.1, -0.2], grip2: [-0.07, 0.03, -0.06], parts: () => [
    // Haftladung: Bündel mit Zünder und Klebefläche
    ...[-1, 0, 1].map((i) => cyl(0.034, 0.034, 0.2, 10, i * 0.066, 0.06, -0.07, RED)),
    ...[-1, 1].map((i) => cyl(0.034, 0.034, 0.2, 10, i * 0.033, 0.115, -0.07, RED)),
    box(0.206, 0.02, 0.05, 0, 0.022, -0.02, DARK), box(0.21, 0.075, 0.026, 0, 0.065, -0.02, DARK), box(0.21, 0.075, 0.026, 0, 0.065, -0.12, DARK),
    box(0.12, 0.055, 0.11, 0, 0.17, -0.06, MID), box(0.09, 0.008, 0.045, 0, 0.2, -0.075, 0x16221a), box(0.02, 0.01, 0.02, -0.025, 0.203, -0.075, 0x6dff7a), box(0.02, 0.01, 0.02, 0.005, 0.203, -0.075, 0x6dff7a),
    cyl(0.013, 0.013, 0.014, 8, 0.035, 0.203, -0.03, YEL, 'y'), cyl(0.004, 0.004, 0.14, 5, 0.05, 0.26, -0.02, STEEL, 'y'), box(0.014, 0.014, 0.014, 0.05, 0.335, -0.02, RED),
    box(0.012, 0.05, 0.012, -0.05, 0.145, 0.02, BRASS, 0.5), box(0.23, 0.018, 0.19, 0, 0.012, -0.07, STEEL),
    box(0.05, 0.1, 0.05, 0, -0.04, 0.02, DARK, 0.15),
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

/* Sägeblatt, steht senkrecht in Flugrichtung */
export function bladeGeometry(r = 0.135) {
  const l = [cyl(r * 0.86, r * 0.86, 0.012, 24, 0, 0, 0, STEEL, 'x'), cyl(r * 0.36, r * 0.36, 0.018, 12, 0, 0, 0, ORA, 'x'), cyl(r * 0.1, r * 0.1, 0.03, 8, 0, 0, 0, DARK, 'x')];
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    l.push(box(0.012, r * 0.24, r * 0.22, 0, Math.cos(a) * r * 0.86, Math.sin(a) * r * 0.86, STEEL, a + 0.6));
  }
  for (let i = 0; i < 5; i++) { const a = (i / 5) * 6.283; l.push(box(0.014, r * 0.3, r * 0.05, 0, Math.cos(a) * r * 0.62, Math.sin(a) * r * 0.62, DARK, a)); }
  return merge(l);
}
const bitGeometry = () => merge([cyl(0.022, 0.022, 0.26, 8, 0, 0.06, -0.53, STEEL), cyl(0.034, 0.034, 0.024, 8, 0, 0.06, -0.47, BRASS), cyl(0.003, 0.022, 0.12, 4, 0, 0.06, -0.72, STEEL)]);

const cache = [], full = [];
export function gunGeometry(i) { return cache[i] || (cache[i] = merge(GUNS[i].parts())); }
/* mit Kugel, Sägeblatt und Meißel: für Mitspieler und Vorschau */
export function gunFull(i) {
  if (full[i]) return full[i];
  const g = GUNS[i], l = [gunGeometry(i)];
  if (g.ball) l.push(ballGeometry().translate(...g.ball));
  if (g.blade) l.push(bladeGeometry().translate(...g.blade));
  if (g.bit) l.push(bitGeometry());
  return (full[i] = l.length > 1 ? merge(l) : l[0]);
}
export const gunInfo = (i) => GUNS[i];

const GLOVE = 0xd0a060, CUFF = 0xe9e6da;
const REST = [[0.2, -0.215, -0.52], [0.19, -0.21, -0.5], [0.19, -0.225, -0.5], [0.24, -0.29, -0.5], [0.2, -0.215, -0.5], [0.19, -0.2, -0.52], [0.22, -0.26, -0.52], [0.21, -0.24, -0.46], [0.2, -0.25, -0.5]];
const AIM = [[0, -0.163, -0.5], [0, -0.15, -0.46], [0, -0.158, -0.34], [0.1, -0.25, -0.44], [0, -0.21, -0.42], [0, -0.187, -0.46], [0.08, -0.25, -0.46], [0.15, -0.22, -0.44], [0.1, -0.25, -0.46]];
const KICK = [0.5, 1.5, 1.8, 1.7, 0.36, 1.6, 1.2, 0.12, -1.6];
const FLASH = [0.95, 1.45, 1.45, 0, 0.7, 1.2, 0, 0, 0];

export class ViewModel {
  constructor(view) {
    this.view = view;
    this.root = new THREE.Group();
    view.vmScene.add(this.root);
    const mat = this.mat = gunMaterial(), cloth = figMaterial();
    const single = (geo, m, attr) => { const i = instanced(geo, m, 1, attr); i.setMatrixAt(0, new THREE.Matrix4()); return i; };
    this.painted = []; this.sleeves = [];
    const gun = (geo) => { const m = single(geo, mat, 'aSkin'); this.painted.push(m); return m; };
    const arm = (geo) => { const m = single(geo, cloth, 'aFx'); m.setColorAt(0, new THREE.Color(1, 1, 1)); this.sleeves.push(m); return m; };
    this.guns = GUNS.map((g, i) => {
      const grp = new THREE.Group();
      grp.add(gun(gunGeometry(i)));
      const [gx, gy, gz] = g.grip2;
      const l = [
        box(0.085, 0.075, 0.09, 0.004, -0.055, 0.03, GLOVE, 0.2),
        box(0.09, 0.09, 0.3, 0.035, -0.115, 0.2, TINT, -0.32, 0.12), box(0.094, 0.094, 0.04, 0.032, -0.105, 0.14, CUFF, -0.32, 0.12),
      ];
      if (i !== 8) l.push(
        box(0.09, 0.055, 0.1, gx - 0.005, gy - 0.02, gz, GLOVE), box(0.03, 0.07, 0.09, gx - 0.05, gy + 0.012, gz, GLOVE),
        box(0.085, 0.085, 0.36, gx - 0.1, gy - 0.125, gz + 0.15, TINT, -0.5, -0.5), box(0.09, 0.09, 0.04, gx - 0.052, gy - 0.075, gz + 0.065, CUFF, -0.5, -0.5));
      grp.add(arm(merge(l)));
      const u = grp.userData;
      if (g.ball) { u.ball = gun(ballGeometry()); u.ball.position.set(...g.ball); grp.add(u.ball); }
      if (g.blade) { u.blade = gun(bladeGeometry()); u.blade.position.set(...g.blade); grp.add(u.blade); }
      if (g.bit) { u.bit = gun(bitGeometry()); grp.add(u.bit); }
      grp.visible = false;
      this.root.add(grp);
      return grp;
    });
    // Freie linke Hand für Würfe, Fähigkeiten und den Kranhaken
    this.hand = new THREE.Group();
    this.hand.add(arm(merge([
      box(0.09, 0.1, 0.05, 0, 0, 0, GLOVE), ...[-1, 0, 1].map((k) => box(0.026, 0.06, 0.034, k * 0.031, 0.075, -0.004, GLOVE, -0.15, 0, -k * 0.12)),
      box(0.03, 0.055, 0.034, 0.055, 0.015, -0.006, GLOVE, 0, 0, -0.7), box(0.094, 0.05, 0.094, 0, -0.065, 0.03, CUFF, 0.55), box(0.09, 0.3, 0.09, 0, -0.2, 0.115, TINT, 0.55),
    ])));
    this.hand.visible = false;
    view.vmScene.add(this.hand);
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
    this.t = 0; this.handT = 0; this.handKind = 0; this.hookK = 0; this.shakeT = 0; this.spin = 0; this.bladeT = 1; this.look = ''; this.sx = 0; this.sy = 0; this.land = 0; this.airT = 0; this.nadeT = 0; this.slideK = 0; this.zoomK = 0;
  }

  fire(w) {
    this.kv += KICK[w] * 5.5;
    if (w === 7) this.shakeT = 0.14;
    if (w === 6) this.bladeT = 0;
    if (w === 8) this.bladeT = 0;
    if (w === 3) this.ballT = 0;
    if (FLASH[w]) { this.flashT = 0.045; this.flash.rotation.z = Math.random() * 6; this.flash.scale.setScalar(FLASH[w] * (0.85 + Math.random() * 0.3)); }
  }
  nade() { this.nadeT = 1; this.handT = 1; this.handKind = -1; }
  /* Kurze Geste mit der linken Hand, kind = ABIL */
  ability(kind) { this.nadeT = 0.8; this.handT = 1; this.handKind = kind; }

  dress(o) {
    const key = o.char + '|' + o.outfit + '|' + o.skin;
    if (key === this.look) return;
    this.look = key;
    for (const m of this.painted) { const a = m.geometry.attributes.aSkin; a.array[0] = o.skin || 0; a.needsUpdate = true; }
    const l = lookOf(o.char || 0, o.outfit || 0, false);
    for (const m of this.sleeves) { m.setColorAt(0, l.shirt); m.instanceColor.needsUpdate = true; const a = m.geometry.attributes.aFx; a.array[0] = l.fx; a.needsUpdate = true; }
  }

  update(dt, o) {
    dt = Math.min(dt, 0.05);
    tickSkins(); this.dress(o);
    const gone = o.zoom > 0.75 && o.weapon === 2;
    this.view.showViewmodel = o.visible && !gone;
    if (o.weapon !== this.want) { this.want = o.weapon; this.swap = Math.min(this.swap, 1); this.down = true; }
    if (this.down) { this.swap -= dt * 9; if (this.swap <= 0) { this.swap = 0; this.cur = this.want; this.down = false; } }
    else this.swap = Math.min(1, this.swap + dt * 6);
    for (let i = 0; i < GUNS.length; i++) this.guns[i].visible = i === this.cur;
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
      a[0] + (b[0] - a[0]) * z + bx + this.sx * hip - this.slideK * 0.05 * hip + (Math.random() - 0.5) * this.slideK * Math.min(0.004, o.speed * 0.0003) * hip,
      a[1] + (b[1] - a[1]) * z + by - this.sy * hip - this.airT * 0.018 - Math.sin(this.land * Math.PI) * 0.03 - sw * 0.3 - rp * 0.07 - nd * 0.16 + this.slideK * 0.02 * hip,
      a[2] + (b[2] - a[2]) * z + this.kick * 0.09 + this.slideK * 0.05 * hip,
    );
    g.rotation.set(
      this.kick * 0.13 * (1 - z * 0.5) - sw * 0.7 + rp * 0.42 - this.sy * 1.4 * hip - nd * 0.5,
      this.sx * 1.6 * hip + rp * 0.3 + (1 - z) * 0.045,
      -rp * 0.5 - this.sx * 2 * hip + this.slideK * (0.5 + (o.lean || 0) * 2.5) * hip + Math.sin(this.t) * 0.012 * walk * hip,
    );
    this.flashT -= dt;
    this.flash.visible = this.flashT > 0;
    const m = GUNS[this.cur].muzzle;
    this.flash.position.set(m[0], m[1], m[2]);
    this.ballT = Math.min(1, this.ballT + dt * 2.2);
    const ball = this.guns[3].userData.ball, k = Math.max(0.001, (this.ballT - 0.45) / 0.55);
    ball.visible = this.ballT > 0.45; ball.scale.setScalar(Math.min(1, k)); ball.position.z = -0.5 + (1 - Math.min(1, k)) * 0.2;
    const u = this.guns[this.cur].userData;
    this.bladeT = Math.min(1, this.bladeT + dt * 2.4);
    if (u.blade) { this.spin += dt * (6 + 40 * Math.max(0, 1 - this.bladeT)); u.blade.rotation.x = -this.spin; const b1 = Math.max(0.001, (this.bladeT - 0.4) / 0.6); u.blade.visible = this.bladeT > 0.4; u.blade.scale.setScalar(Math.min(1, b1)); }
    if (this.cur === 8) this.guns[8].children[0].visible = this.bladeT > 0.55;
    // Presslufthammer rüttelt
    this.shakeT = Math.max(0, this.shakeT - dt);
    if (this.shakeT > 0 && u.bit) {
      const j = Math.sin(performance.now() * 0.16);
      u.bit.position.z = j * 0.035; g.position.x += (Math.random() - 0.5) * 0.007; g.position.y += (Math.random() - 0.5) * 0.007; g.position.z -= 0.03 + j * 0.008; g.rotation.z += (Math.random() - 0.5) * 0.02;
    } else if (u.bit) u.bit.position.z = 0;
    this.gesture(dt, o);
  }

  gesture(dt, o) {
    this.handT = Math.max(0, this.handT - dt * 2.1);
    this.hookK += ((o.hook ? 1 : 0) - this.hookK) * Math.min(1, dt * 14);
    const h = this.hand, k = Math.sin(Math.min(1, (1 - this.handT) * 1.15) * Math.PI) * (this.handT > 0 ? 1 : 0), u = Math.max(k, this.hookK);
    h.visible = u > 0.02 && o.visible;
    if (!h.visible) return;
    const ab = this.handKind >> 1, f = 1 - this.handT, hk = this.hookK;
    // Werfen: Arm schnellt nach vorn. Bauen/Zünden: Handfläche hoch. Beschichten: zur Brust.
    const push = this.handKind < 0 || ab === 4 ? f : ab === 0 ? 0.35 + f * 0.3 : 0.4;
    h.position.set(-0.2 - hk * 0.1 - (1 - u) * 0.12 + (this.handKind === 9 ? k * 0.12 : 0), -0.42 + u * 0.3 + (ab === 0 ? k * 0.05 : 0), -0.42 - push * 0.14 - hk * 0.12);
    h.rotation.set(-0.25 - push * 0.7 * (1 - hk) - hk * 0.2, 0.25, 0.3 - hk * 0.45 - (this.handKind === 9 ? 0.9 * k : 0) + (ab === 3 ? Math.sin(f * 9) * 0.25 : 0));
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
