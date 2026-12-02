import * as THREE from './three.js';
import { mergeGeometries } from './three.js';
import { ITEMS } from './data.js';

// 3D-Modelle aller Items (eine Geometrie mit Vertex-Farben pro Item). Benutzt für Boden, Bänder und Hand.
const C = new THREE.Color();
function part(geo, color, { x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = null } = {}) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  if (s) g.scale(...s);
  if (rx) g.rotateX(rx); if (ry) g.rotateY(ry); if (rz) g.rotateZ(rz);
  g.translate(x, y, z);
  C.set(color);
  const n = g.attributes.position.count, col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) col.set([C.r, C.g, C.b], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
  return g;
}
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const cyl = (r1, r2, h, s = 7) => new THREE.CylinderGeometry(r1, r2, h, s);

function jitter(g, amt) {
  const p = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const k = Math.sin(v.x * 91 + v.y * 37 + v.z * 53) * 0.5 + 0.5;
    v.multiplyScalar(1 + (k - 0.5) * amt); p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals(); return g;
}

const BUILDERS = {
  stone: () => [part(jitter(new THREE.DodecahedronGeometry(0.13, 0), 0.4), 0x9a958c)],
  wood: () => [
    part(cyl(0.08, 0.085, 0.46, 7), 0x7a5232, { rz: Math.PI / 2 }),
    part(cyl(0.07, 0.07, 0.01, 7), 0xc9a06a, { rz: Math.PI / 2, x: 0.232 }),
    part(cyl(0.07, 0.07, 0.01, 7), 0xc9a06a, { rz: Math.PI / 2, x: -0.232 }),
  ],
  iron: () => [part(box(0.28, 0.08, 0.13), 0x8d97a2), part(box(0.22, 0.035, 0.09), 0xb9c2cb, { y: 0.055 })],
  sulfur: () => [
    part(cyl(0, 0.06, 0.24, 5), 0xe3cf3a, { y: 0.02 }),
    part(cyl(0, 0.045, 0.17, 5), 0xd9c22c, { x: 0.07, z: 0.03, rz: -0.4 }),
    part(cyl(0, 0.045, 0.15, 5), 0xefdc55, { x: -0.06, z: -0.03, rz: 0.45 }),
  ],
  apple: () => [
    part(new THREE.SphereGeometry(0.1, 10, 8), 0xc8312b, { s: [1, 0.9, 1] }),
    part(cyl(0.01, 0.01, 0.06, 5), 0x5a3b20, { y: 0.1 }),
    part(box(0.06, 0.005, 0.03), 0x4f8a2a, { y: 0.11, x: 0.03, rz: 0.4 }),
  ],
  ball: () => [part(new THREE.SphereGeometry(0.17, 12, 9), 0x6f6a62)],
  bolt: () => [
    part(cyl(0.012, 0.012, 0.42, 6), 0x7a5a38, { rx: Math.PI / 2 }),
    part(cyl(0, 0.025, 0.07, 6), 0x9aa4ae, { rx: -Math.PI / 2, z: -0.24 }),
    part(box(0.004, 0.05, 0.08), 0xc8312b, { z: 0.17 }),
    part(box(0.05, 0.004, 0.08), 0xc8312b, { z: 0.17 }),
  ],
  stone_axe: () => tool('axe', 0x8f8b84),
  iron_axe: () => tool('axe', 0xa9b3bd),
  stone_pick: () => tool('pick', 0x8f8b84),
  iron_pick: () => tool('pick', 0xa9b3bd),
  crossbow: () => [
    part(box(0.07, 0.06, 0.5), 0x7a5232),
    part(box(0.05, 0.08, 0.12), 0x5a3b20, { y: -0.06, z: 0.16 }),
    part(box(0.26, 0.03, 0.04), 0x5a3b20, { x: 0.12, z: -0.24, ry: 0.35 }),
    part(box(0.26, 0.03, 0.04), 0x5a3b20, { x: -0.12, z: -0.24, ry: -0.35 }),
    part(box(0.46, 0.006, 0.006), 0xe8e2d0, { z: -0.16 }),
    part(box(0.02, 0.05, 0.03), 0x8d97a2, { y: -0.05, z: 0.04 }),
  ],
  iron_ore: () => [part(jitter(new THREE.DodecahedronGeometry(0.13, 0), 0.45), 0x5f5752), part(new THREE.OctahedronGeometry(0.05, 0), 0xd9823b, { x: 0.08, y: 0.05 }), part(new THREE.OctahedronGeometry(0.04, 0), 0xd9823b, { x: -0.06, y: 0.07, z: 0.05 })],
  tnt: () => [
    ...[-0.06, 0.06].flatMap(x => [-0.05, 0.05].map(z => part(cyl(0.05, 0.05, 0.28, 8), 0xc8312b, { x, z }))),
    part(box(0.24, 0.05, 0.22), 0xf1e6cc, { y: 0.02 }),
    part(cyl(0.008, 0.008, 0.12, 4), 0x333333, { y: 0.19, rz: 0.3 }),
  ],
  bomb: () => [part(new THREE.SphereGeometry(0.18, 12, 9), 0x2f2f33), part(cyl(0.19, 0.19, 0.05, 12), 0xc8312b), part(cyl(0.01, 0.01, 0.1, 4), 0x8a6a3a, { y: 0.21 })],
  applepie: () => [
    part(cyl(0.16, 0.13, 0.07, 14), 0xc98c45),
    part(cyl(0.145, 0.145, 0.02, 14), 0x9c2a22, { y: 0.04 }),
    ...[-0.08, 0, 0.08].map(x => part(box(0.025, 0.018, 0.27), 0xe0b06a, { y: 0.055, x })),
    ...[-0.08, 0, 0.08].map(z => part(box(0.27, 0.018, 0.025), 0xe0b06a, { y: 0.06, z })),
    part(cyl(0.008, 0.008, 0.1, 4), 0x333333, { y: 0.11, rz: 0.3 }),
  ],
  ramp_up: () => ramp(1),
  ramp_down: () => ramp(-1),
  splitter: () => [
    part(box(0.36, 0.04, 0.36), 0x51555c),
    part(box(0.03, 0.08, 0.36), 0x8d97a2, { x: 0.17 }), part(box(0.03, 0.08, 0.36), 0x8d97a2, { x: -0.17 }),
    part(box(0.36, 0.03, 0.04), 0x6b4a2e, { y: 0.12, z: 0.1 }),
    part(cyl(0.05, 0.05, 0.012, 3), 0xffb347, { y: 0.026, z: -0.1, ry: Math.PI }),
    part(cyl(0.05, 0.05, 0.012, 3), 0xffb347, { y: 0.026, x: -0.1, ry: -Math.PI / 2 }),
    part(cyl(0.05, 0.05, 0.012, 3), 0xffb347, { y: 0.026, x: 0.1, ry: Math.PI / 2 }),
  ],
  gold: () => [
    part(jitter(new THREE.DodecahedronGeometry(0.1, 0), 0.5), 0xf2b84b, { s: [1.2, 0.8, 1] }),
    part(jitter(new THREE.DodecahedronGeometry(0.06, 0), 0.5), 0xffd27a, { x: 0.09, y: 0.02, z: 0.03 }),
  ],
  sieve: () => [
    part(box(0.3, 0.04, 0.3), 0x6b4a2e, { y: -0.12 }),
    ...[-0.12, 0.12].map(x => part(box(0.03, 0.26, 0.03), 0x6b4a2e, { x, y: 0.02, z: 0.1 })),
    part(box(0.22, 0.02, 0.3), 0xa8743f, { y: 0.02, rx: -0.2 }),
    part(box(0.24, 0.02, 0.18), 0x8d97a2, { y: 0.12, z: 0.05 }),
    part(new THREE.DodecahedronGeometry(0.04, 0), 0xf2b84b, { y: -0.06, z: -0.1 }),
  ],
  def_palisade: () => [
    ...[-0.12, -0.04, 0.04, 0.12].map((x, i) => part(cyl(0.035, 0.04, 0.32 - (i % 2) * 0.04, 6), 0xa8743f, { x, y: 0 })),
    ...[-0.12, -0.04, 0.04, 0.12].map((x, i) => part(cyl(0, 0.035, 0.07, 6), 0x7a5232, { x, y: 0.19 - (i % 2) * 0.02 })),
    part(box(0.3, 0.03, 0.03), 0x6b4a2e, { y: -0.05, z: 0.04 }),
  ],
  def_stone: () => [part(box(0.34, 0.22, 0.12), 0x9a958c), ...[-0.06, 0.06].map(y => part(box(0.36, 0.01, 0.13), 0x6f6a62, { y }))],
  def_iron: () => [part(box(0.32, 0.26, 0.03), 0x8d97a2), ...[-0.1, 0, 0.1].map(y => part(box(0.33, 0.03, 0.045), 0x6b737c, { y })), part(cyl(0.012, 0.012, 0.05, 6), 0xb9c2cb, { x: 0.12, y: 0.1, rx: Math.PI / 2 })],
  sugarcane: () => [-0.04, 0, 0.04].flatMap((x, i) => [
    part(cyl(0.02, 0.022, 0.42, 6), 0x8fae4a, { x, z: (i - 1) * 0.02, rz: (i - 1) * 0.08 }),
    ...[-0.1, 0.04, 0.17].map(y => part(cyl(0.026, 0.026, 0.015, 6), 0xb7b061, { x: x + y * (i - 1) * 0.08, y, z: (i - 1) * 0.02 })),
  ]),
  paper: () => [
    part(box(0.24, 0.012, 0.3), 0xeee6d2, { ry: 0.1 }),
    part(box(0.24, 0.012, 0.3), 0xe4dac2, { y: 0.014, ry: -0.08 }),
    part(box(0.24, 0.012, 0.3), 0xf2ecdc, { y: 0.028, ry: 0.03 }),
  ],
  balloon: () => [
    ...Array.from({ length: 8 }, (_, k) => part(new THREE.SphereGeometry(0.15, 2, 8, k * Math.PI / 4, Math.PI / 4, 0, Math.PI * 0.82), k % 2 ? 0xe9dcc0 : 0xc0453a, { y: 0.12, s: [1, 1.25, 1] })),
    part(cyl(0.05, 0.04, 0.06, 8), 0x9a6b3a, { y: -0.14 }),
    ...[0, 1, 2, 3].map(k => part(cyl(0.004, 0.004, 0.12, 3), 0x4a3a2a, { x: Math.cos(k * 1.57 + 0.78) * 0.05, z: Math.sin(k * 1.57 + 0.78) * 0.05, y: -0.07 })),
  ],
  smoke: () => [
    part(cyl(0.07, 0.07, 0.2, 10), 0x6f747a),
    part(cyl(0.072, 0.072, 0.03, 10), 0x3a3d42, { y: 0.08 }), part(cyl(0.072, 0.072, 0.03, 10), 0x3a3d42, { y: -0.08 }),
    part(cyl(0.02, 0.025, 0.06, 6), 0xd9d3c4, { y: 0.13 }),
    part(new THREE.DodecahedronGeometry(0.05, 0), 0xc9ccd0, { y: 0.19, x: 0.03 }),
  ],
  kite: () => [
    part(cyl(0, 0.2, 0.01, 4), 0xc0453a, { rx: Math.PI / 2, s: [1, 1, 1.4] }),
    part(box(0.012, 0.012, 0.5), 0x6b4a2e, { y: 0.01 }), part(box(0.34, 0.012, 0.012), 0x6b4a2e, { y: 0.01, z: -0.05 }),
    ...[0, 1, 2].map(k => part(box(0.06, 0.01, 0.025), k % 2 ? 0xffb347 : 0xc0453a, { z: 0.3 + k * 0.08, x: Math.sin(k) * 0.03 })),
  ],
  telescope: () => [
    part(cyl(0.035, 0.035, 0.22, 10), 0x6b4a2e, { rx: Math.PI / 2, z: 0.08 }),
    part(cyl(0.028, 0.028, 0.2, 10), 0xc9a24a, { rx: Math.PI / 2, z: -0.1 }),
    part(cyl(0.045, 0.045, 0.03, 10), 0xc9a24a, { rx: Math.PI / 2, z: 0.2 }),
    part(cyl(0.032, 0.032, 0.02, 10), 0x2a2420, { rx: Math.PI / 2, z: -0.2 }),
  ],
  repair: () => [
    part(cyl(0.08, 0.08, 0.1, 12), 0x8d97a2),
    part(cyl(0.082, 0.082, 0.02, 12), 0xf2b84b, { y: 0.05 }),
    part(cyl(0.05, 0.05, 0.012, 10), 0xffd27a, { y: 0.062 }),
    part(box(0.02, 0.12, 0.02), 0x6b4a2e, { x: 0.06, y: 0.1, rz: -0.4 }),
  ],
  decoy: () => [
    part(box(0.3, 0.06, 0.3), 0x8a8478),
    ...[-0.11, 0.11].flatMap(x => [-0.11, 0.11].map(z => part(box(0.04, 0.22, 0.04), 0x9a958c, { x, z, y: 0.13 }))),
    part(new THREE.OctahedronGeometry(0.08, 0), 0xffb347, { y: 0.17, s: [1, 1.4, 1] }),
    part(box(0.12, 0.08, 0.005), 0xeee6d2, { y: 0.06, z: 0.16 }),
  ],
  // Bausätze als Mini-Modelle (ca. 40 cm)
  shaft: () => [part(cyl(0.035, 0.035, 0.44, 8), 0xa8743f, { rx: Math.PI / 2 }), part(box(0.1, 0.12, 0.06), 0x8d97a2, { z: 0.16 }), part(box(0.1, 0.12, 0.06), 0x8d97a2, { z: -0.16 })],
  gearbox: () => [part(box(0.3, 0.26, 0.3), 0x51555c), part(cyl(0.09, 0.09, 0.03, 12), 0xf2b84b, { z: 0.16, rx: Math.PI / 2, x: -0.04 }), part(cyl(0.06, 0.06, 0.03, 10), 0xf2b84b, { z: 0.16, rx: Math.PI / 2, x: 0.08, y: -0.05 })],
  lumberjack: () => [part(box(0.32, 0.06, 0.32), 0xb8b2a6, { y: -0.12 }), part(box(0.24, 0.22, 0.24), 0xa8743f, { y: 0.02 }), part(cyl(0.11, 0.11, 0.015, 14), 0x8d97a2, { z: -0.17, rz: Math.PI / 2 })],
  furnace: () => [part(box(0.32, 0.05, 0.32), 0xb8b2a6, { y: -0.14 }), part(cyl(0.12, 0.15, 0.26, 8), 0xb8b2a6, { y: 0 }), part(box(0.1, 0.08, 0.02), 0xff7a1a, { y: -0.05, z: -0.14 }), part(cyl(0.04, 0.05, 0.14, 6), 0x51555c, { y: 0.18, x: 0.05 })],
  tntmixer: () => [part(box(0.32, 0.05, 0.32), 0xb8b2a6, { y: -0.14 }), part(cyl(0.1, 0.1, 0.26, 10), 0x8d97a2, { rz: Math.PI / 2 }), part(cyl(0.105, 0.105, 0.03, 10), 0xc8453b, { rz: Math.PI / 2 })],
  combiner: () => [part(box(0.32, 0.05, 0.32), 0xb8b2a6, { y: -0.14 }), part(box(0.24, 0.1, 0.24), 0x8d97a2, { y: -0.06 }), part(box(0.1, 0.06, 0.1), 0x51555c, { y: 0.1 }), part(box(0.24, 0.03, 0.04), 0x6b4a2e, { y: 0.15 })],
  chest: () => [part(box(0.3, 0.2, 0.26), 0xa8743f), part(box(0.31, 0.06, 0.27), 0x6b4a2e, { y: 0.12 }), part(box(0.04, 0.05, 0.02), 0xf2b84b, { y: 0.06, z: -0.14 })],
  ballista: () => [part(box(0.06, 0.05, 0.42), 0xa8743f), part(box(0.2, 0.03, 0.04), 0x6b4a2e, { x: 0.09, z: -0.14, ry: 0.45 }), part(box(0.2, 0.03, 0.04), 0x6b4a2e, { x: -0.09, z: -0.14, ry: -0.45 }), part(cyl(0.04, 0.06, 0.14, 6), 0x6b4a2e, { y: -0.1 })],
  trebuchet: () => [part(box(0.34, 0.04, 0.34), 0x6b4a2e, { y: -0.2 }), part(box(0.03, 0.38, 0.03), 0xa8743f, { x: 0.08, rx: 0.2 }), part(box(0.03, 0.38, 0.03), 0xa8743f, { x: -0.08, rx: 0.2 }), part(box(0.03, 0.03, 0.42), 0xa8743f, { y: 0.17, rx: -0.4 }), part(box(0.08, 0.08, 0.08), 0xb8b2a6, { y: 0.1, z: -0.12 })],
  catapult: () => [
    part(box(0.36, 0.06, 0.44), 0x6b4a2e, { y: -0.08 }),
    ...[-0.17, 0.17].flatMap(x => [-0.14, 0.14].map(z => part(cyl(0.05, 0.05, 0.03, 8), 0x5a3b20, { x, z, y: -0.09, rz: Math.PI / 2 }))),
    ...[-0.09, 0.09].map(x => part(box(0.03, 0.2, 0.03), 0xa8743f, { x, y: 0.03, z: -0.06 })),
    part(box(0.03, 0.03, 0.34), 0xa8743f, { y: 0.0, z: 0.06, rx: 0.35 }),
    part(box(0.08, 0.03, 0.08), 0x5a3b20, { y: -0.05, z: 0.2 }),
  ],
  miner: () => [
    part(box(0.34, 0.06, 0.34), 0xb8b2a6, { y: -0.12 }),
    part(box(0.26, 0.22, 0.26), 0x8d97a2, { y: 0.02 }),
    part(cyl(0, 0.05, 0.16, 8), 0x51555c, { y: -0.08, z: -0.18, rx: Math.PI }),
    part(cyl(0.025, 0.025, 0.14, 6), 0x8d97a2, { x: 0.08, y: 0.18, z: 0.08 }),
  ],
  belt: () => [
    part(box(0.36, 0.04, 0.36), 0x51555c),
    part(box(0.03, 0.08, 0.36), 0x8d97a2, { x: 0.17 }),
    part(box(0.03, 0.08, 0.36), 0x8d97a2, { x: -0.17 }),
    part(cyl(0.06, 0.06, 0.012, 3), 0xffb347, { y: 0.026, rx: 0, ry: Math.PI }),
  ],
  compactor: () => [
    part(box(0.34, 0.06, 0.34), 0xb8b2a6, { y: -0.12 }),
    ...[-0.13, 0.13].map(x => part(box(0.04, 0.28, 0.04), 0x8d97a2, { x, y: 0.03 })),
    part(box(0.32, 0.05, 0.12), 0x8d97a2, { y: 0.18 }),
    part(box(0.18, 0.08, 0.18), 0x51555c, { y: 0.05 }),
  ],
  windmill: () => [
    part(cyl(0.04, 0.07, 0.4, 6), 0xa8743f, { y: 0 }),
    part(box(0.05, 0.36, 0.012), 0xb8b2a6, { y: 0.2, z: -0.06, rz: 0.4 }),
    part(box(0.05, 0.36, 0.012), 0xb8b2a6, { y: 0.2, z: -0.06, rz: 0.4 + Math.PI / 2 }),
    part(cyl(0.025, 0.025, 0.04, 8), 0x8d97a2, { y: 0.2, z: -0.05, rx: Math.PI / 2 }),
  ],
  waterwheel: () => [
    part(cyl(0.17, 0.17, 0.05, 12), 0x6b4a2e, { rz: Math.PI / 2 }),
    part(cyl(0.12, 0.12, 0.06, 12), 0xa8743f, { rz: Math.PI / 2 }),
    ...[0, 1, 2, 3, 4, 5].map(k => part(box(0.12, 0.02, 0.07), 0xa8743f, { y: Math.cos(k * 1.047) * 0.18, z: Math.sin(k * 1.047) * 0.18, rx: k * 1.047 })),
  ],
};
function ramp(dir) {
  const a = 0.45 * dir;
  return [
    part(box(0.3, 0.035, 0.46), 0x51555c, { rx: a }),
    part(box(0.03, 0.08, 0.46), 0x8d97a2, { x: 0.15, rx: a }), part(box(0.03, 0.08, 0.46), 0x8d97a2, { x: -0.15, rx: a }),
    part(box(0.04, 0.2, 0.04), 0x6b4a2e, { x: 0.12, y: -0.1, z: dir > 0 ? -0.18 : 0.18 }),
    part(box(0.04, 0.2, 0.04), 0x6b4a2e, { x: -0.12, y: -0.1, z: dir > 0 ? -0.18 : 0.18 }),
    part(cyl(0.05, 0.05, 0.012, 3), 0xffb347, { y: 0.03, rx: a, ry: Math.PI }),
  ];
}
function tool(kind, headColor) {
  const parts = [part(cyl(0.022, 0.026, 0.56, 6), 0x7a5232, { y: 0 })];
  if (kind === 'axe') {
    parts.push(part(box(0.17, 0.11, 0.035), headColor, { x: 0.07, y: 0.22 }));
    parts.push(part(box(0.03, 0.15, 0.04), headColor, { x: 0.16, y: 0.22 }));
  } else {
    parts.push(part(box(0.3, 0.045, 0.045), headColor, { y: 0.25 }));
    parts.push(part(box(0.1, 0.035, 0.035), headColor, { x: 0.18, y: 0.22, rz: -0.5 }));
    parts.push(part(box(0.1, 0.035, 0.035), headColor, { x: -0.18, y: 0.22, rz: 0.5 }));
  }
  return parts;
}

const geoCache = {};
export function itemGeometry(type) {
  if (!geoCache[type]) {
    const g = mergeGeometries(BUILDERS[type]());
    g.computeBoundingBox();
    geoCache[type] = g;
  }
  return geoCache[type];
}
// Wie hoch die Mitte über dem Boden liegt, wenn das Item liegt
export const restHeight = type => -itemGeometry(type).boundingBox.min.y;
export const itemMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, flatShading: true });

// Sammelt pro Bild alle Items (Boden + Bänder) und zeichnet sie mit einem Draw Call pro Sorte
export function createItemRenderer(scene, max = 500) {
  const meshes = {};
  for (const type of Object.keys(ITEMS)) {
    const m = new THREE.InstancedMesh(itemGeometry(type), itemMaterial, max);
    m.count = 0; m.castShadow = true; m.frustumCulled = false;
    scene.add(m); meshes[type] = m;
  }
  const counts = {}, _m = new THREE.Matrix4(), _s = new THREE.Vector3();
  return {
    begin() { for (const k in meshes) counts[k] = 0; },
    push(type, pos, quat, scale = 1) {
      const i = counts[type]; if (i >= max) return;
      meshes[type].setMatrixAt(i, _m.compose(pos, quat, _s.setScalar(scale)));
      counts[type] = i + 1;
    },
    end() { for (const k in meshes) { meshes[k].count = counts[k]; meshes[k].instanceMatrix.needsUpdate = true; } },
  };
}
