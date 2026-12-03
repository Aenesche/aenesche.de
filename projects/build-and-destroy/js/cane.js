import * as THREE from './three.js';
import { newId } from './ids.js';
import { mergeGeometries } from './three.js';
import { CANE, MAP, riverDist, otherSide } from './data.js';

// Zuckerrohr: am Anfang ein Büschel hinten links am Fluss (beide Hälften). F halten erntet, danach wächst es langsam nach.
// Mit Zuckerrohr in der Hand pflanzt man neue Büschel am Flussufer (wie in Minecraft). Startplatz kommt aus der Karte.

function stalkGeo(rng) {
  const parts = [], leaves = [], col = new THREE.Color();
  const paint = (g, hex, k) => {
    const n = g.attributes.position.count, a = new Float32Array(n * 3);
    col.set(hex).multiplyScalar(k);
    for (let i = 0; i < n; i++) a.set([col.r, col.g, col.b], i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(a, 3));
    return g;
  };
  for (let s = 0; s < 11; s++) {
    const a = rng() * Math.PI * 2, r = 0.15 + rng() * 0.55, x = Math.cos(a) * r, z = Math.sin(a) * r;
    const h = 2.1 + rng() * 1.1, segs = 5 + Math.floor(rng() * 2), lean = (rng() - 0.5) * 0.12;
    for (let k = 0; k < segs; k++) {
      const sh = h / segs, y = k * sh;
      const g = new THREE.CylinderGeometry(0.045, 0.05, sh * 0.94, 6).toNonIndexed();
      g.translate(x + lean * y, y + sh / 2, z);
      parts.push(paint(g, 0x8fae4a, 0.8 + rng() * 0.3));
      const ring = new THREE.CylinderGeometry(0.058, 0.058, 0.04, 6).toNonIndexed();
      ring.translate(x + lean * y, y + sh, z);
      parts.push(paint(ring, 0xb7b061, 0.9));
    }
    // Blätter: schmale, abstehende Streifen
    for (let k = 0; k < 3; k++) {
      const len = 0.7 + rng() * 0.5, y = h * (0.55 + k * 0.17);
      const g = new THREE.PlaneGeometry(0.07, len, 1, 2).toNonIndexed();
      g.translate(0, len / 2, 0); g.rotateZ(0.9 + rng() * 0.5); g.rotateY(rng() * Math.PI * 2);
      g.translate(x + lean * y, y, z);
      leaves.push(paint(g, 0x6f9a3a, 0.8 + rng() * 0.35));
    }
  }
  for (const p of [...parts, ...leaves]) { p.deleteAttribute('uv'); p.deleteAttribute('normal'); p.computeVertexNormals(); }
  return { stalks: mergeGeometries(parts), leaves: mergeGeometries(leaves) };
}

export function createCane(scene, world) {
  let seed = 4242;
  const rng = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide, flatShading: true });
  const patches = [];
  const hooks = { plant: null, harvest: null };
  let nextId = 1;
  function addPatch(x, z, grown, id) {
    const geo = stalkGeo(rng);
    const m = new THREE.Mesh(geo.stalks, mat), lv = new THREE.Mesh(geo.leaves, mat);
    m.position.set(x, world.ground(x, z) - 0.05, z);
    m.rotation.y = rng() * 6.28;
    lv.position.copy(m.position); lv.rotation.y = m.rotation.y;
    m.castShadow = lv.castShadow = true;
    scene.add(m, lv);
    const p = { id, x, z, mesh: m, leaves: lv, grown, mine: z > 0 };
    patches.push(p);
    setGrowth(p);
    return p;
  }
  const ray = new THREE.Raycaster();

  // Höhe = Wachstum (Stoppeln bis voll)
  // Blätter wachsen als Ganzes mit (gestaucht sähen sie wie Striche auf dem Boden aus)
  function setGrowth(p) {
    p.mesh.scale.set(1, 0.12 + 0.88 * p.grown, 1);
    const k = Math.max(0, (p.grown - 0.15) / 0.85);
    p.leaves.visible = k > 0.02; p.leaves.scale.setScalar(Math.max(k, 0.01));
  }
  // Neue Karte: alle Büschel weg, Startbüschel der Karte setzen (eigene Seite + Gegenstück)
  function reset() {
    for (const p of patches) scene.remove(p.mesh, p.leaves);
    patches.length = 0; nextId = 1; seed = 4242;
    MAP.cane.forEach(([x, z], i) => { addPatch(x, z, 1, 's' + i); const [x2, z2] = otherSide(x, z); addPatch(x2, z2, 1, 'se' + i); });
  }
  reset();

  // Treffer über einen Zylinder um das Büschel (die Halme selbst haben Lücken, durch die der Blick rutscht)
  const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _hit = new THREE.Vector3();
  function look(camera, maxD = 4.5) {
    ray.setFromCamera({ x: 0, y: 0 }, camera);
    let best = null, bd = maxD;
    for (const p of patches) {
      _a.set(p.x, p.mesh.position.y, p.z); _b.set(p.x, p.mesh.position.y + 0.4 + 2.6 * p.mesh.scale.y, p.z);
      if (ray.ray.distanceSqToSegment(_a, _b, _hit) > 0.75 * 0.75) continue;
      const d = _hit.distanceTo(ray.ray.origin);
      if (d < bd) { bd = d; best = p; }
    }
    return best;
  }
  function harvest(p, remote = false) {
    if (p.grown < 1 && !remote) return false;
    p.grown = 0; setGrowth(p);
    if (!remote) hooks.harvest?.(p);
    return true;
  }
  // Pflanzen: nur auf der eigenen Hälfte am Flussufer, mit Abstand zu anderen Büscheln
  function plantReason(x, z, blocked) {
    const rd = riverDist(x, z) - MAP.riverWidth / 2;
    if ((z <= MAP.barrierZ && !MAP.fullField) || rd < CANE.bank[0] || rd > CANE.bank[1] || Math.abs(x) > MAP.width / 2 - 2) return 'Zuckerrohr wächst nur direkt am Flussufer';
    if (patches.some(p => Math.hypot(p.x - x, p.z - z) < CANE.minGap)) return 'Zu nah am nächsten Zuckerrohr';
    if (blocked(x, z)) return 'Hier steht etwas im Weg';
    return '';
  }
  function plant(x, z, id = null) {
    const p = addPatch(x, z, 0, id || newId('c', nextId++));
    if (!id) hooks.plant?.(p);
    return p;
  }
  const byId = id => patches.find(p => p.id === id);
  // Markierung, wo gepflanzt würde
  const marker = new THREE.Mesh(new THREE.RingGeometry(0.45, 0.6, 24), new THREE.MeshBasicMaterial({ color: 0x9be36b, transparent: true, opacity: 0.8, depthWrite: false }));
  marker.rotation.x = -Math.PI / 2; marker.visible = false; scene.add(marker);
  function showMarker(x, z, ok) {
    if (x == null) { marker.visible = false; return; }
    marker.visible = true; marker.position.set(x, world.ground(x, z) + 0.05, z);
    marker.material.color.set(ok ? 0x9be36b : 0xff6b5b);
  }
  function update(dt) {
    for (const p of patches) if (p.grown < 1) { p.grown = Math.min(1, p.grown + dt / CANE.regrowSeconds); setGrowth(p); }
  }
  return { patches, hooks, look, harvest, plant, plantReason, byId, showMarker, update, reset };
}
