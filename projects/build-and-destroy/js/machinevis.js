import * as THREE from './three.js';
import { mergeGeometries } from './three.js';

// 3D-Modelle der Spielbauten. Bewegliche Teile landen in group.userData (turret, arm, drill, press, rotor, wheel, lamp).
// Ursprung unten in der Mitte, Vorderseite/Ausgang = -z.
const COL = { wood: 0xa8743f, dark: 0x6b4a2e, iron: 0x8d97a2, stone: 0xb8b2a6, black: 0x51555c, amber: 0xffb347, red: 0xc8453b, cream: 0xf1e6cc, gold: 0xf2b84b, green: 0x4f7d3a };

export function buildMachineVisual(def, ghostMat) {
  const g = new THREE.Group(), meshes = [], ud = g.userData;
  // Alle Teile mit Grundfarbe werden pro Gruppe (fest / jedes bewegliche Teil) zu einem Mesh zusammengefasst = wenige Draw Calls
  const batches = new Map();
  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _one = new THREE.Vector3(1, 1, 1), _col = new THREE.Color();
  const add = (geo, c, x = 0, y = 0, z = 0, parent = g, rx = 0, ry = 0, rz = 0) => {
    if (typeof c !== 'string') {   // eigenes Material (Lampe, Feuer): bleibt ein einzelnes Mesh
      const m = new THREE.Mesh(geo, c);
      m.position.set(x, y, z); m.rotation.set(rx, ry, rz);
      parent.add(m); meshes.push(m); return m;
    }
    const gg = geo.index ? geo.toNonIndexed() : geo.clone();
    gg.applyMatrix4(_m.compose(_v.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), _one));
    const n = gg.attributes.position.count, col = new Float32Array(n * 3);
    _col.set(COL[c]);
    for (let i = 0; i < n; i++) col.set([_col.r, _col.g, _col.b], i * 3);
    gg.setAttribute('color', new THREE.BufferAttribute(col, 3));
    if (!gg.attributes.uv) gg.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
    if (!batches.has(parent)) batches.set(parent, []);
    batches.get(parent).push(gg);
    return null;
  };
  const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  const cyl = (r1, r2, h, s = 8) => new THREE.CylinderGeometry(r1, r2, h, s);
  const lamp = (x, y, z) => {
    const m = ghostMat || new THREE.MeshStandardMaterial({ color: 0x2a2a2a, emissive: 0x000000, roughness: 0.3 });
    ud.lamp = add(new THREE.SphereGeometry(0.09, 10, 8), m, x, y, z);
  };
  const sub = (x, y, z, parent = g) => { const o = new THREE.Group(); o.position.set(x, y, z); parent.add(o); return o; };

  switch (def.shape) {
    case 'belt': {
      for (const sx of [-1, 1]) add(box(0.08, 0.3, 1), 'iron', sx * 0.46, 0.15, 0);
      add(box(0.84, 0.05, 1), 'black', 0, 0.27, 0);
      for (const z of [-0.35, 0, 0.35]) add(cyl(0.07, 0.07, 0.84, 8), 'iron', 0, 0.17, z, g, 0, 0, Math.PI / 2);
      const arrow = new THREE.ConeGeometry(0.13, 0.26, 3); arrow.rotateX(-Math.PI / 2); arrow.scale(1, 0.2, 1);
      add(arrow, 'amber', 0, 0.305, 0.05);
      break;
    }
    case 'ramp': {
      // Schräges Band, Eingang hinten (+z) auf Höhe inH, Ausgang vorne (-z) auf Höhe outH
      const L = def.size[2], h0 = def.inH, h1 = def.outH, ang = Math.atan2(h1 - h0, L), len = Math.hypot(L, h1 - h0) + 0.04;
      const mid = 0.27 + (h0 + h1) / 2;
      add(box(0.84, 0.05, len), 'black', 0, mid, 0, g, ang, 0, 0);
      for (const sx of [-1, 1]) add(box(0.08, 0.3, len), 'iron', sx * 0.46, mid - 0.12, 0, g, ang, 0, 0);
      for (let k = 0; k < 5; k++) {
        const tz = -L / 2 + (k + 0.5) * L / 5, hy = h0 + (h1 - h0) * (0.5 - tz / L);
        add(cyl(0.06, 0.06, 0.84, 8), 'iron', 0, hy + 0.17, tz, g, 0, 0, Math.PI / 2);
      }
      // Stützen unter dem hohen Ende
      const hiZ = h1 > h0 ? -L / 2 + 0.2 : L / 2 - 0.2, hiH = Math.max(h0, h1);
      for (const sx of [-0.4, 0.4]) add(box(0.09, hiH + 0.1, 0.09), 'dark', sx, (hiH + 0.1) / 2, hiZ);
      add(box(0.9, 0.08, 0.12), 'dark', 0, hiH * 0.5, hiZ);
      add(box(0.95, 0.06, 0.5), 'dark', 0, 0.03, hiZ);
      for (const z of [-0.45, 0.45]) {
        const arrow = new THREE.ConeGeometry(0.13, 0.26, 3); arrow.rotateX(-Math.PI / 2); arrow.scale(1, 0.2, 1);
        add(arrow, 'amber', 0, 0.305 + h0 + (h1 - h0) * (0.5 - z / L), z, g, ang, 0, 0);
      }
      break;
    }
    case 'splitter': {
      for (const sx of [-1, 1]) add(box(0.08, 0.3, 1), 'iron', sx * 0.46, 0.15, 0);
      add(box(0.84, 0.05, 1), 'black', 0, 0.27, 0);
      for (const z of [-0.35, 0, 0.35]) add(cyl(0.07, 0.07, 0.84, 8), 'iron', 0, 0.17, z, g, 0, 0, Math.PI / 2);
      // Bügel mit Verteiler-Pfeilen
      for (const sx of [-0.46, 0.46]) add(box(0.08, 0.3, 0.08), 'dark', sx, 0.42, 0.3);
      add(box(1.0, 0.07, 0.12), 'dark', 0, 0.55, 0.3);
      add(cyl(0.14, 0.14, 0.12, 8), 'gold', 0, 0.42, 0.3, g, Math.PI / 2, 0, 0);
      for (const [x, z, ry] of [[0, -0.32, 0], [-0.3, -0.05, Math.PI / 2], [0.3, -0.05, -Math.PI / 2]]) {
        const arrow = new THREE.ConeGeometry(0.12, 0.24, 3); arrow.rotateX(-Math.PI / 2); arrow.scale(1, 0.2, 1);
        add(arrow, 'amber', x, 0.305, z, g, 0, ry, 0);
      }
      break;
    }
    case 'sieve': {
      // Goldwaschrinne im Fluss: Gestell, schräge Rinne, Rüttelsieb (bewegt sich), Auffangkasten vorne
      for (const sx of [-0.7, 0.7]) for (const sz of [-0.65, 0.65]) add(box(0.12, 1.5, 0.12), 'dark', sx, 0.75, sz);
      for (const sz of [-0.65, 0.65]) add(box(1.5, 0.1, 0.1), 'dark', 0, 1.45, sz);
      add(box(0.7, 0.08, 1.4), 'wood', 0, 0.95, 0.05, g, -0.18, 0, 0);
      for (const sx of [-0.35, 0.35]) add(box(0.06, 0.2, 1.4), 'wood', sx, 1.03, 0.05, g, -0.18, 0, 0);
      for (let k = 0; k < 5; k++) add(box(0.66, 0.03, 0.04), 'dark', 0, 1.02 + (k - 2) * 0.05, 0.05 - (k - 2) * 0.27, g, -0.18, 0, 0);
      const tray = sub(0, 1.25, 0.25); ud.tray = tray;
      add(box(0.9, 0.05, 0.7), 'iron', 0, 0, 0, tray);
      for (const sx of [-0.45, 0.45]) add(box(0.04, 0.14, 0.7), 'iron', sx, 0.06, 0, tray);
      for (let k = 0; k < 6; k++) add(box(0.86, 0.015, 0.015), 'black', 0, 0.03, -0.3 + k * 0.12, tray);
      add(box(0.6, 0.35, 0.4), 'wood', 0, 0.45, -0.6);
      add(new THREE.DodecahedronGeometry(0.1, 0), 'gold', 0.1, 0.66, -0.6);
      add(new THREE.DodecahedronGeometry(0.07, 0), 'gold', -0.1, 0.64, -0.55);
      lamp(0.6, 1.55, -0.6);
      break;
    }
    case 'miner': {
      add(box(1.6, 0.3, 1.6), 'stone', 0, 0.15, 0);
      add(box(1.2, 1.0, 1.2), 'iron', 0, 0.8, 0.05);
      add(box(1.3, 0.12, 1.3), 'black', 0, 1.36, 0.05);
      add(cyl(0.11, 0.13, 0.8, 8), 'iron', 0.38, 1.8, 0.38);
      add(box(0.3, 0.3, 0.55), 'iron', 0, 1.0, -0.72);
      const drill = sub(0, 0.75, -0.75);
      const bit = new THREE.ConeGeometry(0.17, 0.6, 8); bit.rotateX(Math.PI);
      add(bit, 'black', 0, -0.2, 0, drill);
      ud.drill = drill;
      add(box(0.4, 0.08, 0.35), 'black', 0.45, 0.34, -0.7);
      lamp(-0.45, 1.5, -0.4);
      break;
    }
    case 'compactor': {
      add(box(1.6, 0.3, 1.6), 'stone', 0, 0.15, 0);
      for (const sx of [-0.62, 0.62]) for (const sz of [-0.62, 0.62]) add(box(0.18, 1.55, 0.18), 'iron', sx, 1.05, sz);
      add(box(1.5, 0.25, 1.5), 'iron', 0, 1.78, 0);
      add(box(0.95, 0.3, 0.95), 'stone', 0, 0.45, 0);
      ud.press = sub(0, 1.35, 0); add(box(0.9, 0.35, 0.9), 'black', 0, 0, 0, ud.press);
      add(cyl(0.5, 0.18, 0.45, 4), 'iron', 0, 1.15, 0.55, g, 0, Math.PI / 4, 0);
      add(box(0.45, 0.08, 0.45), 'black', 0, 0.34, -0.72);
      lamp(0.6, 1.98, -0.6);
      break;
    }
    case 'catapult': {
      for (const sx of [-0.95, 0.95]) add(box(0.2, 0.25, 2.3), 'dark', sx, 0.38, 0);
      for (const sz of [-1.0, 1.0]) add(box(2.1, 0.2, 0.2), 'dark', 0, 0.38, sz);
      for (const sx of [-1.1, 1.1]) for (const sz of [-0.8, 0.8]) add(cyl(0.32, 0.32, 0.14, 12), 'dark', sx, 0.32, sz, g, 0, 0, Math.PI / 2);
      add(cyl(0.95, 1.0, 0.14, 14), 'iron', 0, 0.57, 0);
      const turret = sub(0, 0.64, 0); ud.turret = turret;
      for (const sx of [-0.45, 0.45]) add(box(0.16, 1.45, 0.16), 'wood', sx, 0.72, -0.35, turret);
      add(box(1.06, 0.16, 0.2), 'wood', 0, 1.42, -0.35, turret);
      add(box(1.06, 0.14, 0.14), 'wood', 0, 0.12, 0.1, turret);
      add(cyl(0.07, 0.07, 0.95, 8), 'iron', 0, 0.38, -0.2, turret, 0, 0, Math.PI / 2);
      add(cyl(0.16, 0.16, 0.5, 10), 'dark', 0, 0.38, -0.2, turret, 0, 0, Math.PI / 2);
      const arm = sub(0, 0.38, -0.2, turret); ud.arm = arm;
      add(box(0.14, 0.14, 1.6), 'wood', 0, 0, 0.8, arm);
      add(box(0.42, 0.12, 0.42), 'dark', 0, 0.08, 1.55, arm);
      for (const sx of [-0.16, 0.16]) add(box(0.06, 0.16, 0.42), 'dark', sx, 0.16, 1.55, arm);
      ud.tip = sub(0, 0.3, 1.55, arm);
      break;
    }
    case 'windmill': {
      add(box(1.4, 0.3, 1.4), 'stone', 0, 0.15, 0);
      add(cyl(0.32, 0.6, 5.1, 6), 'wood', 0, 2.8, 0);
      add(box(0.75, 0.6, 1.0), 'dark', 0, 5.55, 0);
      const rotor = sub(0, 5.55, -0.62); ud.rotor = rotor;
      add(cyl(0.16, 0.16, 0.3, 8), 'iron', 0, 0, 0, rotor, Math.PI / 2, 0, 0);
      for (let k = 0; k < 4; k++) {
        const arm = sub(0, 0, -0.1, rotor); arm.rotation.z = k * Math.PI / 2;
        add(box(0.07, 2.1, 0.07), 'dark', 0, 1.1, 0, arm);
        add(box(0.42, 1.6, 0.03), 'stone', 0.22, 1.3, 0, arm);
      }
      break;
    }
    case 'shaft': {
      // Welle auf zwei Lagern, liegt entlang z
      for (const z of [-0.36, 0.36]) {
        add(box(0.12, 0.5, 0.12), 'dark', 0, 0.25, z);
        add(box(0.24, 0.16, 0.16), 'iron', 0, 0.55, z);
      }
      add(box(0.5, 0.06, 0.9), 'dark', 0, 0.03, 0);
      const spin = sub(0, 0.55, 0); ud.spin = spin; ud.spinAxis = 'z';
      add(cyl(0.06, 0.06, 1.0, 8), 'wood', 0, 0, 0, spin, Math.PI / 2, 0, 0);
      add(box(0.18, 0.04, 0.04), 'iron', 0, 0, 0.18, spin);
      add(box(0.04, 0.18, 0.04), 'iron', 0, 0, -0.18, spin);
      break;
    }
    case 'gearbox': {
      add(box(0.9, 0.8, 0.9), 'black', 0, 0.45, 0);
      add(box(1.0, 0.08, 1.0), 'iron', 0, 0.88, 0);
      add(box(1.0, 0.08, 1.0), 'iron', 0, 0.04, 0);
      for (const [x, z, ry] of [[0.5, 0, 0], [-0.5, 0, 0], [0, 0.5, Math.PI / 2], [0, -0.5, Math.PI / 2]])
        add(cyl(0.07, 0.07, 0.12, 8), 'iron', x, 0.45, z, g, 0, ry, Math.PI / 2);
      const gear = (r, x, y) => {
        const o = sub(x, y, 0.47);
        add(cyl(r, r, 0.06, 14), 'gold', 0, 0, 0, o, Math.PI / 2, 0, 0);
        for (let k = 0; k < 10; k++) { const a = k / 10 * Math.PI * 2; add(box(0.06, 0.06, 0.06), 'gold', Math.cos(a) * (r + 0.03), Math.sin(a) * (r + 0.03), 0, o, 0, 0, a); }
        return o;
      };
      ud.gearA = gear(0.2, -0.17, 0.5); ud.gearB = gear(0.13, 0.2, 0.36);
      break;
    }
    case 'lumberjack': {
      add(box(1.6, 0.3, 1.6), 'stone', 0, 0.15, 0);
      add(box(1.1, 1.0, 1.1), 'wood', 0, 0.8, 0.1);
      add(box(1.2, 0.1, 1.2), 'dark', 0, 1.35, 0.1);
      add(box(0.18, 0.18, 0.7), 'iron', 0, 1.0, -0.55);
      const saw = sub(0, 1.0, -0.85); ud.saw = saw;
      add(cyl(0.38, 0.38, 0.03, 18), 'iron', 0, 0, 0, saw, 0, 0, Math.PI / 2);
      for (let k = 0; k < 12; k++) { const a = k / 12 * Math.PI * 2; add(box(0.04, 0.06, 0.06), 'black', 0, Math.cos(a) * 0.4, Math.sin(a) * 0.4, saw, a, 0, 0); }
      add(cyl(0.12, 0.12, 0.7, 8), 'dark', 0.4, 1.75, 0.35);
      break;
    }
    case 'furnace': {
      add(box(1.6, 0.25, 1.6), 'stone', 0, 0.125, 0);
      add(cyl(0.62, 0.75, 1.4, 8), 'stone', 0, 0.95, 0.05);
      add(cyl(0.2, 0.24, 0.8, 6), 'black', 0.25, 1.95, 0.25);
      const fireMat = ghostMat || new THREE.MeshStandardMaterial({ color: 0xff7a1a, emissive: 0x000000, roughness: 0.6 });
      ud.fire = add(box(0.45, 0.4, 0.1), fireMat, 0, 0.6, -0.68);
      add(box(0.6, 0.1, 0.12), 'black', 0, 0.85, -0.68);
      const bellows = sub(0.82, 0.6, 0.1); ud.press = bellows;
      add(box(0.18, 0.4, 0.5), 'dark', 0, 0, 0, bellows);
      break;
    }
    case 'tntmixer': {
      add(box(1.6, 0.3, 1.6), 'stone', 0, 0.15, 0);
      for (const sx of [-0.7, 0.7]) add(box(0.12, 1.0, 0.12), 'iron', sx, 0.75, 0);
      const drum = sub(0, 1.15, 0); ud.drum = drum;
      add(cyl(0.48, 0.48, 1.2, 12), 'iron', 0, 0, 0, drum, 0, 0, Math.PI / 2);
      for (const x of [-0.35, 0, 0.35]) add(cyl(0.5, 0.5, 0.06, 12), 'red', x, 0, 0, drum, 0, 0, Math.PI / 2);
      add(cyl(0.35, 0.12, 0.45, 4), 'dark', 0, 1.75, 0.5, g, 0, Math.PI / 4, 0);
      add(box(0.45, 0.08, 0.45), 'black', 0, 0.34, -0.72);
      lamp(0.65, 1.7, -0.6);
      break;
    }
    case 'combiner': {
      add(box(1.6, 0.3, 1.6), 'stone', 0, 0.15, 0);
      add(box(1.2, 0.5, 1.2), 'iron', 0, 0.55, 0);
      for (const sx of [-0.55, 0.55]) add(box(0.14, 1.2, 0.14), 'dark', sx, 1.3, 0.3);
      add(box(1.25, 0.15, 0.2), 'dark', 0, 1.85, 0.3);
      ud.press = sub(0, 1.45, 0.1); add(box(0.5, 0.25, 0.5), 'black', 0, 0, 0, ud.press);
      for (const sx of [-0.45, 0.45]) add(cyl(0.25, 0.1, 0.35, 6), sx < 0 ? 'stone' : 'red', sx, 1.0, 0.55);
      add(box(0.45, 0.08, 0.45), 'black', 0, 0.34, -0.72);
      lamp(-0.65, 1.0, -0.6);
      break;
    }
    case 'chest': {
      add(box(1, 0.7, 1), 'wood', 0, 0.35, 0);
      add(box(1.04, 0.2, 1.04), 'dark', 0, 0.8, 0);
      for (const z of [-0.3, 0.3]) add(box(1.06, 0.92, 0.06), 'iron', 0, 0.46, z);
      add(box(0.14, 0.16, 0.05), 'gold', 0, 0.62, -0.53);
      break;
    }
    case 'ballista': {
      add(box(1.6, 0.2, 1.6), 'dark', 0, 0.1, 0);
      add(cyl(0.18, 0.25, 0.6, 8), 'dark', 0, 0.45, 0);
      const turret = sub(0, 0.8, 0); ud.turret = turret;
      add(box(0.22, 0.2, 2.0), 'wood', 0, 0.2, 0, turret);
      const bow = sub(0, 0.25, -0.7, turret); ud.bow = bow;
      add(box(0.85, 0.12, 0.14), 'dark', 0.42, 0, 0.12, bow, 0, 0.45, 0);
      add(box(0.85, 0.12, 0.14), 'dark', -0.42, 0, 0.12, bow, 0, -0.45, 0);
      add(box(1.5, 0.02, 0.02), 'cream', 0, 0, 0.45, bow);
      add(box(0.06, 0.06, 1.2), 'iron', 0, 0.33, -0.1, turret);
      add(box(0.3, 0.3, 0.3), 'iron', 0, 0.28, 0.8, turret);
      break;
    }
    case 'trebuchet': {
      add(box(3, 0.25, 3), 'dark', 0, 0.125, 0);
      add(cyl(1.3, 1.35, 0.15, 16), 'iron', 0, 0.32, 0);
      const turret = sub(0, 0.4, 0); ud.turret = turret;
      for (const sx of [-0.75, 0.75]) {
        add(box(0.2, 4.6, 0.2), 'wood', sx, 2.2, -0.6, turret, 0.25, 0, 0);
        add(box(0.2, 4.6, 0.2), 'wood', sx, 2.2, 0.6, turret, -0.25, 0, 0);
      }
      add(cyl(0.1, 0.1, 1.8, 8), 'iron', 0, 4.35, 0, turret, 0, 0, Math.PI / 2);
      const arm = sub(0, 4.35, 0, turret); ud.arm = arm;
      add(box(0.22, 0.22, 5.4), 'wood', 0, 0, 1.6, arm);
      add(box(1.0, 1.1, 1.0), 'stone', 0, -0.55, -1.2, arm);
      add(box(0.36, 0.12, 0.36), 'dark', 0, 0.12, 4.2, arm);
      break;
    }
    case 'shop': {
      // Marktstand, Theke zeigt nach +z
      add(box(3, 0.15, 2), 'dark', 0, 0.075, 0);
      add(box(2.8, 1.0, 0.5), 'wood', 0, 0.65, 0.7);
      add(box(3.0, 0.08, 0.62), 'dark', 0, 1.19, 0.7);
      add(box(2.8, 2.3, 0.12), 'wood', 0, 1.3, -0.9);
      for (const sx of [-1.4, 1.4]) for (const sz of [-0.9, 0.9]) add(box(0.12, 2.7, 0.12), 'dark', sx, 1.5, sz);
      for (let k = 0; k < 6; k++) add(box(0.52, 0.06, 2.3), k % 2 ? 'cream' : 'red', -1.3 + k * 0.52, 2.85, 0.1, g, 0.28, 0, 0);
      add(box(1.5, 0.42, 0.07), 'dark', 0, 3.15, 1.08);
      add(cyl(0.15, 0.15, 0.05, 14), 'gold', 0, 3.15, 1.13, g, Math.PI / 2, 0, 0);
      add(box(0.4, 0.3, 0.3), 'wood', -0.9, 1.38, 0.65);
      add(box(0.3, 0.22, 0.25), 'dark', -0.5, 1.34, 0.72);
      add(new THREE.SphereGeometry(0.1, 8, 6), 'red', 0.55, 1.33, 0.7);
      add(new THREE.SphereGeometry(0.1, 8, 6), 'red', 0.72, 1.33, 0.62);
      add(new THREE.SphereGeometry(0.1, 8, 6), 'green', 0.64, 1.42, 0.68);
      add(cyl(0.28, 0.28, 0.75, 10), 'dark', 1.15, 0.53, 0.2);
      add(cyl(0.2, 0.26, 0.5, 8), 'cream', -1.1, 0.4, 0.1);
      break;
    }
    case 'waterwheel': {
      for (const sx of [-1.08, 1.08]) add(box(0.16, 2.5, 0.16), 'dark', sx, 1.25, 0);
      add(cyl(0.07, 0.07, 2.3, 8), 'iron', 0, 1.55, 0, g, 0, 0, Math.PI / 2);
      const wheel = sub(0, 1.55, 0); ud.wheel = wheel;
      for (const sx of [-0.38, 0.38]) add(new THREE.TorusGeometry(1.12, 0.05, 5, 22), 'dark', sx, 0, 0, wheel, 0, Math.PI / 2, 0);
      for (let k = 0; k < 10; k++) {
        const a = k / 10 * Math.PI * 2;
        add(box(0.82, 0.07, 0.42), 'wood', 0, Math.cos(a) * 1.0, Math.sin(a) * 1.0, wheel, a, 0, 0);
        add(box(0.05, 0.05, 1.0), 'dark', 0, Math.cos(a) * 0.5, Math.sin(a) * 0.5, wheel, a + Math.PI / 2, 0, 0);
      }
      break;
    }
  }
  const shared = ghostMat || new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0.1, flatShading: true });
  for (const [parent, list] of batches) {
    const m = new THREE.Mesh(mergeGeometries(list), shared);
    parent.add(m); meshes.push(m);
  }
  for (const m of meshes) { m.castShadow = !ghostMat; m.receiveShadow = !ghostMat; }
  return { group: g, meshes };
}
