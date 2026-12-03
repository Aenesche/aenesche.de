import * as THREE from './three.js';
import { mergeGeometries } from './three.js';
import { itemGeometry, itemMaterial } from './items.js';

// Der Gegner als Figur: weich zwischen den empfangenen Positionen bewegt, mit Namensschild und Item in der Hand
const COL = { skin: 0xd9a77e, shirt: 0xb8453b, pants: 0x3b3f4a, boots: 0x2a2420, belt: 0x6b4a2e, hair: 0x4a3222 };
function part(geo, color, x, y, z) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  g.translate(x, y, z);
  const c = new THREE.Color(color), n = g.attributes.position.count, col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
  return g;
}
const B = (w, h, d) => new THREE.BoxGeometry(w, h, d);

export function createAvatar(scene, name, shirt = COL.shirt) {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, flatShading: true });
  const root = new THREE.Group(); scene.add(root);
  const mesh = (geos, parent) => { const m = new THREE.Mesh(mergeGeometries(geos), mat); m.castShadow = true; parent.add(m); return m; };

  // Rumpf + Kopf (Ursprung = Füße)
  const body = new THREE.Group(); root.add(body);
  mesh([
    part(B(0.5, 0.62, 0.28), shirt, 0, 1.2, 0),
    part(B(0.52, 0.08, 0.3), COL.belt, 0, 0.9, 0),
    part(B(0.46, 0.14, 0.27), COL.pants, 0, 0.8, 0),
    part(B(0.2, 0.16, 0.2), COL.skin, 0, 1.56, 0),
  ], body);
  const head = new THREE.Group(); head.position.y = 1.64; body.add(head);
  mesh([
    part(B(0.32, 0.34, 0.32), COL.skin, 0, 0.17, 0),
    part(B(0.34, 0.1, 0.34), COL.hair, 0, 0.36, 0.01),
    part(B(0.34, 0.18, 0.08), COL.hair, 0, 0.26, 0.14),
    part(B(0.06, 0.05, 0.02), 0x222222, -0.08, 0.2, -0.165),
    part(B(0.06, 0.05, 0.02), 0x222222, 0.08, 0.2, -0.165),
  ], head);
  const limb = (x, y, geos) => { const g = new THREE.Group(); g.position.set(x, y, 0); body.add(g); mesh(geos, g); return g; };
  const legL = limb(-0.12, 0.76, [part(B(0.18, 0.66, 0.2), COL.pants, 0, -0.33, 0), part(B(0.2, 0.12, 0.28), COL.boots, 0, -0.7, -0.03)]);
  const legR = limb(0.12, 0.76, [part(B(0.18, 0.66, 0.2), COL.pants, 0, -0.33, 0), part(B(0.2, 0.12, 0.28), COL.boots, 0, -0.7, -0.03)]);
  const armL = limb(-0.33, 1.46, [part(B(0.15, 0.5, 0.16), shirt, 0, -0.22, 0), part(B(0.13, 0.14, 0.14), COL.skin, 0, -0.53, 0)]);
  const armR = limb(0.33, 1.46, [part(B(0.15, 0.5, 0.16), shirt, 0, -0.22, 0), part(B(0.13, 0.14, 0.14), COL.skin, 0, -0.53, 0)]);
  const hand = new THREE.Group(); hand.position.set(0, -0.6, -0.08); armR.add(hand);
  let held = null, heldType = null;

  // Namensschild
  const tag = document.createElement('div');
  tag.className = 'nametag' + (shirt === COL.shirt ? '' : ' ally'); tag.textContent = name;
  document.getElementById('floats').append(tag);

  // Zustände puffern und mit 120 ms Verzögerung abspielen = flüssig trotz Netz-Rucklern
  const buf = [];
  let DELAY = 120;
  root.visible = false;
  function push(s) {
    buf.push({ ...s, at: performance.now() });
    if (buf.length > 30) buf.shift();
    root.visible = true;
  }
  const lerpAng = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;
  let walk = 0, lastX = 0, lastZ = 0, swing = 0;
  const _v = new THREE.Vector3();

  function update(dt, camera) {
    if (!buf.length) return;
    const t = performance.now() - DELAY;
    let a = buf[0], b = buf[buf.length - 1];
    for (let i = 0; i < buf.length - 1; i++) if (buf[i].at <= t && buf[i + 1].at >= t) { a = buf[i]; b = buf[i + 1]; break; }
    const k = b.at > a.at ? Math.min(1, Math.max(0, (t - a.at) / (b.at - a.at))) : 1;
    root.position.set(a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k, a.z + (b.z - a.z) * k);
    body.rotation.y = lerpAng(a.yaw, b.yaw, k);
    head.rotation.x = a.pitch + (b.pitch - a.pitch) * k;
    // Laufen: Beine/Arme schwingen mit der Geschwindigkeit
    const sp = Math.hypot(root.position.x - lastX, root.position.z - lastZ) / Math.max(dt, 1e-3);
    lastX = root.position.x; lastZ = root.position.z;
    walk += dt * Math.min(sp, 9) * 1.6;
    const amp = Math.min(1, sp / 4) * 0.7;
    legL.rotation.x = Math.sin(walk) * amp; legR.rotation.x = -Math.sin(walk) * amp;
    armL.rotation.x = -Math.sin(walk) * amp * 0.8;
    if ((b.act && b.act !== a.act) || (b.mine && swing <= 0)) swing = 1;
    swing = Math.max(0, swing - dt * 3);
    armR.rotation.x = b.held ? -0.6 - Math.sin(swing * Math.PI) * 1.2 : Math.sin(walk) * amp * 0.8;
    if (b.held !== heldType) {
      heldType = b.held;
      if (held) { hand.remove(held); held = null; }
      if (heldType) {
        try { held = new THREE.Mesh(itemGeometry(heldType), itemMaterial); held.scale.setScalar(0.9); held.rotation.x = Math.PI / 2; hand.add(held); } catch { held = null; }
      }
    }
    // Schild über dem Kopf
    _v.copy(root.position); _v.y += 2.3; _v.project(camera);
    const vis = root.visible && _v.z < 1 && Math.abs(_v.x) < 1.1 && Math.abs(_v.y) < 1.1;
    tag.style.display = vis ? '' : 'none';
    if (vis) tag.style.transform = `translate(${(_v.x * 0.5 + 0.5) * innerWidth}px, ${(-_v.y * 0.5 + 0.5) * innerHeight}px) translate(-50%, -100%)`;
  }

  return { push, update, setDelay(ms) { DELAY = ms; }, get position() { return root.position; }, remove() { scene.remove(root); tag.remove(); } };
}
