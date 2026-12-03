import * as THREE from './three.js';
import { newId } from './ids.js';
import { mergeGeometries } from './three.js';
import { RoundedBoxGeometry } from './three.js';
import { MATERIALS, pieceHp } from './data.js';
import { rng } from './world.js';
import { buildMachineVisual } from './machinevis.js';

// ---------- Geometrie der Bauteile (Ursprung unten in der Mitte) ----------
const R = rng(42);
const _c = new THREE.Color();

function part(geo, x, y, z, tint = 1, ry = 0, rx = 0) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  if (rx) g.rotateX(rx);
  if (ry) g.rotateY(ry);
  g.translate(x, y, z);
  const n = g.attributes.position.count, col = new Float32Array(n * 3);
  col.fill(tint);
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
  return g;
}
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const vary = (a = 0.82, b = 1.08) => a + R() * (b - a);

function wallGeo(def) {
  const [w, h, t] = def.size, parts = [];
  if (def.material === 'wood') {
    const n = 5, pw = w / n;
    for (let i = 0; i < n; i++) {
      const ph = h - R() * 0.06;
      parts.push(part(box(pw - 0.025, ph, t * 0.8), -w / 2 + pw * (i + 0.5), ph / 2, (R() - 0.5) * 0.02, vary()));
    }
    for (const y of [h * 0.22, h * 0.78]) for (const s of [1, -1]) parts.push(part(box(w * 0.94, 0.14, t * 0.22), 0, y, s * t * 0.45, vary(0.7, 0.85)));
  } else if (def.material === 'stone') {
    parts.push(part(box(w * 0.98, h * 0.99, t * 0.8), 0, h * 0.495, 0, 0.62));
    const rows = 5, bh = h / rows, bl = 0.5;
    for (let r = 0; r < rows; r++) {
      const off = r % 2 ? bl / 2 : 0;
      for (let x = -w / 2 - off; x < w / 2 - 0.01; x += bl) {
        const x0 = Math.max(x, -w / 2), x1 = Math.min(x + bl, w / 2), len = x1 - x0;
        if (len < 0.05) continue;
        parts.push(part(box(len - 0.04, bh - 0.04, t), (x0 + x1) / 2, r * bh + bh / 2, (R() - 0.5) * 0.03, vary(0.85, 1.1)));
      }
    }
  } else {
    parts.push(part(box(w, h, t * 0.6), 0, h / 2, 0, 1));
    for (const y of [0.12, h / 2, h - 0.12]) parts.push(part(box(w, 0.14, t), 0, y, 0, 0.8));
    for (const y of [0.4, h - 0.4]) for (let i = 0; i < 5; i++) for (const s of [1, -1])
      parts.push(part(new THREE.CylinderGeometry(0.035, 0.035, 0.03, 6), -w / 2 + 0.2 + i * (w - 0.4) / 4, y, s * (t * 0.3 + 0.015), 0.65, 0, Math.PI / 2));
  }
  return mergeGeometries(parts);
}

function floorGeo(def) {
  const [w, h, d] = def.size, parts = [];
  if (def.material === 'wood') {
    const n = 5, pd = d / n;
    for (let i = 0; i < n; i++) parts.push(part(box(w - R() * 0.05, h, pd - 0.025), 0, h / 2, -d / 2 + pd * (i + 0.5), vary()));
  } else {
    parts.push(part(box(w * 0.99, h * 0.6, d * 0.99), 0, h * 0.3, 0, 0.6));
    for (const tx of [-0.5, 0.5]) for (const tz of [-0.5, 0.5])
      parts.push(part(box(w / 2 - 0.04, h, d / 2 - 0.04), tx * w / 2, h / 2, tz * d / 2, vary(0.85, 1.1)));
  }
  return mergeGeometries(parts);
}

function pillarGeo(def) {
  const [w, h] = def.size, parts = [];
  if (def.material === 'wood') {
    parts.push(part(new THREE.CylinderGeometry(w * 0.42, w * 0.48, h, 8), 0, h / 2, 0, vary()));
    for (const y of [0.08, h - 0.08]) parts.push(part(box(w, 0.16, w), 0, y, 0, 0.75));
  } else {
    const n = 4, sh = h / n;
    for (let i = 0; i < n; i++) parts.push(part(new RoundedBoxGeometry(w, sh - 0.03, w, 1, 0.04), 0, i * sh + sh / 2, 0, vary(0.85, 1.1), (R() - 0.5) * 0.12));
  }
  return mergeGeometries(parts);
}

function roofGeo(def) {
  const [w, h, d] = def.size, parts = [];
  const s = new THREE.Shape();
  s.moveTo(-d / 2, 0); s.lineTo(d / 2, 0); s.lineTo(d / 2, h); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: false });
  g.translate(0, 0, -w / 2); g.rotateY(Math.PI / 2);
  parts.push(part(g, 0, 0, 0, 0.75));
  // Schindeln entlang der Schräge (hoch bei -z, runter bei +z)
  const len = Math.hypot(d, h), ang = Math.atan2(h, d), rows = 5;
  for (let i = 0; i < rows; i++) {
    const t = (i + 0.5) / rows;
    const z = -d / 2 + t * d, y = h * (1 - t);
    const sg = box(w * 1.04, 0.05, len / rows * 1.15);
    sg.rotateX(ang);
    parts.push(part(sg, 0, y + 0.04, z, vary(0.8, 1.05)));
  }
  return mergeGeometries(parts);
}

function blockGeo(def) {
  const [w, h, d] = def.size;
  const g = new RoundedBoxGeometry(w, h, d, 2, 0.08);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) * (1 + (R() - 0.5) * 0.03), p.getY(i), p.getZ(i) * (1 + (R() - 0.5) * 0.03));
  g.computeVertexNormals();
  return part(g, 0, h / 2, 0, 1);
}

function stairsGeo(def) {
  const [w, h, d] = def.size, n = def.steps, parts = [], sd = d / n, sh = h / n, inner = w - 0.32;
  // Stufen steigen Richtung -z
  for (let i = 0; i < n; i++) {
    const z = d / 2 - (i + 0.5) * sd, top = (i + 1) * sh;
    parts.push(part(box(inner, top - 0.06, sd), 0, (top - 0.06) / 2, z, 0.72));
    parts.push(part(box(inner + 0.04, 0.07, sd + 0.05), 0, top - 0.035, z - 0.02, vary(0.95, 1.12)));
  }
  // Seitenwangen entlang der Schräge
  const len = Math.hypot(d, h), ang = Math.atan2(h, d);
  for (const sx of [-1, 1]) {
    const g = box(0.14, 0.34, len);
    g.rotateX(ang);
    parts.push(part(g, sx * (w / 2 - 0.08), h / 2 - 0.05, 0, 0.8));
    parts.push(part(box(0.16, h, 0.14), sx * (w / 2 - 0.08), h / 2, -d / 2 + 0.07, 0.75));
  }
  return mergeGeometries(parts);
}

function ladderGeo(def) {
  const [w, h, t] = def.size, parts = [];
  for (const sx of [-1, 1]) parts.push(part(box(0.07, h, 0.07), sx * (w / 2 - 0.05), h / 2, 0, vary(0.85, 1)));
  for (let y = 0.25; y < h - 0.05; y += 0.3) {
    const r = new THREE.CylinderGeometry(0.025, 0.025, w - 0.1, 6);
    r.rotateZ(Math.PI / 2);                     // Sprossen liegen quer
    parts.push(part(r, 0, y, 0, vary(0.95, 1.1)));
  }
  return mergeGeometries(parts);
}

function palisadeGeo(def) {
  const [w, h, t] = def.size, parts = [], n = 7, r = w / n / 2;
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + r * (2 * i + 1), lh = h - 0.35 - R() * 0.25;
    parts.push(part(new THREE.CylinderGeometry(r * 0.92, r, lh, 7), x, lh / 2, (R() - 0.5) * 0.04, vary(), R() * 6));
    parts.push(part(new THREE.ConeGeometry(r * 0.92, 0.38, 7), x, lh + 0.19, 0, vary(0.75, 0.9)));
  }
  for (const y of [0.55, h - 0.9]) parts.push(part(box(w * 0.98, 0.14, 0.1), 0, y, t / 2 - 0.05, 0.7));
  for (const sx of [-0.6, 0.6]) {
    const g = box(0.12, 1.3, 0.12); g.rotateX(-0.3);
    parts.push(part(g, sx, 0.62, t / 2 - 0.02, 0.68));
  }
  return mergeGeometries(parts);
}

function coreBaseGeo() {
  const parts = [];
  parts.push(part(new THREE.CylinderGeometry(1.9, 2.0, 0.5, 10), 0, 0.25, 0, 0.9));
  parts.push(part(new THREE.CylinderGeometry(1.5, 1.7, 0.4, 10), 0, 0.7, 0, 1.05));
  for (const sx of [-1.55, 1.55]) for (const sz of [-1.55, 1.55]) {
    parts.push(part(new THREE.CylinderGeometry(0.22, 0.28, 3.3, 7), sx, 0.5 + 1.65, sz, 0.95));
    parts.push(part(new RoundedBoxGeometry(0.6, 0.3, 0.6, 1, 0.05), sx, 3.95, sz, 1.1));
  }
  return mergeGeometries(parts);
}

const geoCache = new Map();
export function pieceGeometry(def) {
  if (!geoCache.has(def.id)) {
    const f = { palisade: palisadeGeo, wall: wallGeo, floor: floorGeo, pillar: pillarGeo, roof: roofGeo, block: blockGeo, stairs: stairsGeo, ladder: ladderGeo, core: coreBaseGeo }[def.shape];
    geoCache.set(def.id, f(def));
  }
  return geoCache.get(def.id);
}
const crystalGeo = new THREE.OctahedronGeometry(0.85, 0).scale(1, 1.7, 1);
const ringGeo = new THREE.TorusGeometry(1.25, 0.07, 6, 28);

function baseMaterial(matId) {
  const m = MATERIALS[matId];
  return new THREE.MeshStandardMaterial({ color: m.color, roughness: m.roughness, metalness: m.metalness, vertexColors: true, flatShading: true });
}

// Sichtbares Objekt für ein Bauteil. ghostMat = Vorschau-Material.
export function createVisual(def, ghostMat = null) {
  if (def.machine || def.custom) return buildMachineVisual(def, ghostMat);
  const g = new THREE.Group(), meshes = [];
  const add = (geo, mat) => { const m = new THREE.Mesh(geo, mat); meshes.push(m); g.add(m); return m; };
  add(pieceGeometry(def), ghostMat || baseMaterial(def.look || def.material));
  if (def.shape === 'core') {
    const cr = add(crystalGeo, ghostMat || new THREE.MeshStandardMaterial({ color: 0xffb347, emissive: 0xff8a1f, emissiveIntensity: 0.9, roughness: 0.25, flatShading: true }));
    cr.position.y = 2.25;
    const ring = add(ringGeo, ghostMat || new THREE.MeshStandardMaterial({ color: 0xffd08a, emissive: 0x7a3c00, roughness: 0.3, metalness: 0.6 }));
    ring.position.y = 2.25; ring.rotation.x = Math.PI / 2;
    g.userData.crystal = cr; g.userData.ring = ring;
  }
  for (const m of meshes) { m.castShadow = !ghostMat; m.receiveShadow = !ghostMat; }
  return { group: g, meshes };
}

// Achsenparallele Box eines gedrehten Teils
export function pieceBox(def, x, y, z, rotDeg, out = new THREE.Box3()) {
  const [w, h, d] = def.size, r = rotDeg * Math.PI / 180;
  const c = Math.abs(Math.cos(r)), s = Math.abs(Math.sin(r));
  const ex = c * w / 2 + s * d / 2, ez = s * w / 2 + c * d / 2;
  out.min.set(x - ex, y, z - ez); out.max.set(x + ex, y + h, z + ez);
  return out;
}

// Kollision für den Spieler: Treppen als einzelne Stufen, Leitern gar nicht
function stepBoxes(def, x, y, z, rotDeg) {
  const [w, h, d] = def.size, n = def.steps, r = rotDeg * Math.PI / 180, c = Math.cos(r), s = Math.sin(r), out = [];
  for (let i = 0; i < n; i++) {
    const z0 = d / 2 - (i + 1) * d / n, z1 = d / 2 - i * d / n, top = (i + 1) * h / n;
    const b = { min: new THREE.Vector3(Infinity, y, Infinity), max: new THREE.Vector3(-Infinity, y + top, -Infinity), tag: 'piece', def };
    for (const lx of [-w / 2, w / 2]) for (const lz of [z0, z1]) {
      const wx = x + lx * c + lz * s, wz = z - lx * s + lz * c;
      b.min.x = Math.min(b.min.x, wx); b.max.x = Math.max(b.max.x, wx);
      b.min.z = Math.min(b.min.z, wz); b.max.z = Math.max(b.max.z, wz);
    }
    out.push(b);
  }
  return out;
}

// ---------- Verwaltung aller Bauteile ----------
export function createPieces(scene) {
  const list = [];
  const flash = new THREE.Color(0xff5533);

  // nid = Netz-Kennung (eigene Teile bekommen eine neue, gespiegelte Teile die des Gegners)
  let nextNid = 1;
  const byNid = new Map();
  const hooks = { add: null, remove: null, damage: null };
  function add(def, x, y, z, rotDeg, owner, nid = null) {
    const { group, meshes } = createVisual(def);
    group.position.set(x, y, z);
    group.rotation.y = rotDeg * Math.PI / 180;
    scene.add(group);
    const hp = pieceHp(def);
    const p = { def, owner, group, meshes, hp, maxHp: hp, rot: rotDeg, x, y, z, box: pieceBox(def, x, y, z, rotDeg), flashT: 0, tag: 'piece' };
    p.min = p.box.min; p.max = p.box.max;    // damit Teile direkt als Collider taugen
    p.colliders = def.shape === 'stairs' ? stepBoxes(def, x, y, z, rotDeg) : def.climb ? [] : [p];
    p.baseColors = meshes.map(m => m.material.color.clone());
    for (const m of meshes) m.userData.piece = p;
    p.nid = nid || newId(owner === 'enemy' ? 'e' : 'n', nextNid++);
    byNid.set(p.nid, p);
    list.push(p); api.version++;
    hooks.add?.(p);
    return p;
  }

  function remove(p) {
    const i = list.indexOf(p); if (i < 0) return;
    list.splice(i, 1); api.version++;
    byNid.delete(p.nid);
    hooks.remove?.(p);
    scene.remove(p.group);
    for (const m of p.meshes) m.material.dispose();
  }

  function damage(p, amount) {
    p.hp = Math.max(0, p.hp - amount);
    p.flashT = 0.12;
    hooks.damage?.(p);
    const k = 0.5 + 0.5 * (p.hp / p.maxHp);
    p.meshes.forEach((m, i) => m.material.color.copy(p.baseColors[i]).multiplyScalar(k));
    return p.hp <= 0;
  }

  const hlColor = new THREE.Color(0x4a9be0);
  function update(dt, t) {
    for (const p of list) {
      // Hervorhebung (z. B. verbundene Mechanik-Teile)
      // p.hl = Stärke 0..1 (wird mit der Entfernung schwächer)
      const k = p.hl || 0;
      if (Math.abs(k - (p._hl || 0)) > 0.01 || (k === 0 && p._hl)) {
        p._hl = k;
        for (const m of p.meshes) if (m.material.vertexColors) m.material.emissive?.copy(hlColor).multiplyScalar(k * 0.13);
      }
      if (p.group.userData.crystal) {
        p.group.userData.crystal.rotation.y = t * 0.6;
        p.group.userData.crystal.position.y = 2.25 + Math.sin(t * 1.4) * 0.12;
        p.group.userData.ring.rotation.z = t * 0.4;
      }
      if (p.flashT > 0) {
        p.flashT -= dt;
        if (p.flashT <= 0) p._hl = -1;   // Hervorhebung danach neu setzen
        for (const m of p.meshes) m.material.emissive?.copy(p.flashT > 0 ? flash : (m === p.group.userData.crystal ? _c.set(0xff8a1f) : m === p.group.userData.ring ? _c.set(0x7a3c00) : _c.set(0)));
      }
    }
  }

  // side: 'us' = eigenes Team (me + ally), sonst genau dieser Besitzer
  const is = (p, side) => (side === 'us' ? p.owner !== 'enemy' : p.owner === side);
  const totalHp = side => list.reduce((s, p) => s + (is(p, side) && !p.def.machine && !p.def.scoreless ? p.hp : 0), 0);
  const core = side => list.find(p => is(p, side) && p.def.id === 'core');

  // HP direkt setzen (gespiegelte Teile des Gegners)
  function setHp(p, hp) {
    if (hp < p.hp) p.flashT = 0.12;
    p.hp = hp;
    const k = 0.5 + 0.5 * (p.hp / p.maxHp);
    p.meshes.forEach((m, i) => m.material.color.copy(p.baseColors[i]).multiplyScalar(k));
  }
  // Reparieren (Goldkitt): HP rauf, online gemeldet wie Schaden
  function heal(p, amount) {
    const before = p.hp;
    setHp(p, Math.min(p.maxHp, p.hp + amount));
    hooks.damage?.(p);
    return p.hp - before;
  }

  const api = { list, add, remove, damage, setHp, heal, update, totalHp, core, hooks, byNid: id => byNid.get(id), clear() { for (const p of [...list]) remove(p); }, version: 0 };
  return api;
}
