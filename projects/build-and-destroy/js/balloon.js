import * as THREE from './three.js';
import { newId } from './ids.js';
import { mergeGeometries } from './three.js';
import { BALLOON, MAP, KITE } from './data.js';

// Ballon: fliegt in gerader Linie los, steigt auf Reisehöhe und
//  - wirft am Ziel automatisch ab (Bomben/Steine fallen als Geschoss, anderes als Item) und steigt dann weg, oder
//  - schwebt am Ziel, bis ihn jemand von Hand abschießt (20 HP): dann fällt alles als Item herunter.
// owner 'me' = eigener Ballon (wird hier gerechnet), 'enemy' = vom Gegner (nur angezeigt, Ereignisse kommen per Netz).
function balloonGeo() {
  const parts = [], col = new THREE.Color();
  const paint = (g, hex) => {
    g = g.index ? g.toNonIndexed() : g;
    const n = g.attributes.position.count, a = new Float32Array(n * 3);
    col.set(hex);
    for (let i = 0; i < n; i++) a.set([col.r, col.g, col.b], i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(a, 3));
    if (g.attributes.uv) g.deleteAttribute('uv');
    parts.push(g); return g;
  };
  // Hülle aus Papierbahnen: abwechselnd cremefarben und rot, unten zur Öffnung schmaler
  const N = 12;
  for (let k = 0; k < N; k++) {
    const g = new THREE.SphereGeometry(1.3, 2, 14, (k / N) * Math.PI * 2, (1 / N) * Math.PI * 2, 0, Math.PI * 0.82);
    g.scale(1, 1.25, 1); g.translate(0, 3.3, 0);
    paint(g, k % 2 ? 0xe9dcc0 : 0xc0453a);
  }
  paint(new THREE.CylinderGeometry(0.42, 0.42, 0.08, 14, 1, true), 0x6b4a2e).translate(0, 1.92, 0);
  // Seile und Korb mit Kisten
  for (let k = 0; k < 4; k++) {
    const a = k * Math.PI / 2 + Math.PI / 4, g = new THREE.CylinderGeometry(0.012, 0.012, 1.25, 4);
    g.rotateZ(0.22); g.rotateY(-a); g.translate(Math.cos(a) * 0.4, 1.3, Math.sin(a) * 0.4);
    paint(g, 0x4a3a2a);
  }
  paint(new THREE.CylinderGeometry(0.42, 0.34, 0.45, 10), 0x9a6b3a).translate(0, 0.55, 0);
  paint(new THREE.CylinderGeometry(0.44, 0.44, 0.06, 10), 0x6b4a2e).translate(0, 0.78, 0);
  paint(new THREE.BoxGeometry(0.22, 0.2, 0.22), 0x8a5a2b).translate(-0.1, 0.86, 0.05);
  paint(new THREE.BoxGeometry(0.18, 0.18, 0.18), 0x7a4e26).translate(0.14, 0.85, -0.08);
  for (const p of parts) p.computeVertexNormals();
  return mergeGeometries(parts);
}

// Späher-Drache: rautenförmiges Papiersegel mit Kreuz und Schwanz (zeigt in Flugrichtung -z)
function kiteGeo() {
  const parts = [], col = new THREE.Color();
  const paint = (g, hex) => {
    g = g.index ? g.toNonIndexed() : g;
    const n = g.attributes.position.count, a = new Float32Array(n * 3);
    col.set(hex); for (let i = 0; i < n; i++) a.set([col.r, col.g, col.b], i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(a, 3));
    if (g.attributes.uv) g.deleteAttribute('uv');
    parts.push(g); return g;
  };
  const tri = (a, b, c, hex) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([...a, ...b, ...c]), 3)); paint(g, hex); };
  const T = [0, 0, -1.3], B = [0, 0, 1.0], L = [-0.9, 0, -0.2], R = [0.9, 0, -0.2];
  tri(T, L, [0, 0.12, -0.2], 0xc0453a); tri(T, [0, 0.12, -0.2], R, 0xe9dcc0);
  tri(L, B, [0, 0.12, -0.2], 0xe9dcc0); tri([0, 0.12, -0.2], B, R, 0xc0453a);
  const st = (w, l, x, z, ry) => { const g = new THREE.BoxGeometry(w, 0.04, l); g.rotateY(ry); g.translate(x, 0.08, z); paint(g, 0x6b4a2e); };
  st(0.04, 2.3, 0, -0.15, 0); st(1.8, 0.04, 0, -0.2, 0);
  for (let k = 0; k < 6; k++) {
    const g = new THREE.BoxGeometry(0.02, 0.02, 0.4); g.translate(Math.sin(k * 1.3) * 0.08, -0.05 - k * 0.03, 1.2 + k * 0.4); paint(g, 0x4a3a2a);
    const bow = new THREE.BoxGeometry(0.22, 0.02, 0.08); bow.translate(Math.sin(k * 1.3) * 0.08, -0.05 - k * 0.03, 1.4 + k * 0.4); paint(bow, k % 2 ? 0xffb347 : 0xc0453a);
  }
  for (const p of parts) p.computeVertexNormals();
  return mergeGeometries(parts);
}

export function createBalloons({ scene, world, drops, combat, audio, hud, isOnline }) {
  const geo = balloonGeo(), kgeo = kiteGeo();
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, flatShading: true, side: THREE.DoubleSide });
  const list = [];
  let nextId = 1;
  const hooks = { launch: null, drop: null, pop: null, photo: null };
  const CENTER_Y = 3.4, RADIUS = 1.5;
  const total = items => items.reduce((s, it) => s + it.count, 0);
  // Items nur auf der eigenen Hälfte liegen lassen (online liegt die andere beim Gegner)
  // Online: auf unserer Hälfte legt nur einer die Items hin (eigene Ballons der Besitzer, gegnerische der Team-Leiter), geteilt wird per Netz
  const dropOk = (z, owner) => !isOnline() || ((z > 0 || MAP.fullField) && (owner === 'me' || (owner === 'enemy' && combat.net.lead)));

  function make(owner, id, pos, dir, dist, auto, items, kind = 'balloon') {
    const kite = kind === 'kite';
    const mesh = new THREE.Mesh(kite ? kgeo : geo, mat);
    mesh.castShadow = true; mesh.position.copy(pos);
    scene.add(mesh);
    const b = { id, owner, kind, pos: mesh.position, dir: new THREE.Vector2(dir.x, dir.y).normalize(), dist, auto, items, hp: kite ? KITE.hp : BALLOON.hp,
      travelled: 0, phase: 'fly', age: 0, mesh, bob: Math.random() * 6 };
    if (kite) mesh.rotation.y = Math.atan2(-b.dir.x, -b.dir.y);
    list.push(b);
    return b;
  }

  // Eigenen Ballon starten. yaw = Blickrichtung, load = { slots, auto, dist }
  function launch(from, yaw, load) {
    const items = load.slots.filter(Boolean).map(s => ({ type: s.type, count: s.count }));
    const dir = new THREE.Vector2(-Math.sin(yaw), -Math.cos(yaw));
    const pos = new THREE.Vector3(from.x + dir.x * 1.6, world.ground(from.x + dir.x * 1.6, from.z + dir.y * 1.6), from.z + dir.y * 1.6);
    const b = make('me', newId('b', nextId++), pos, dir, load.dist, load.auto, items);
    audio.whoosh?.(pos);
    hooks.launch?.(b);
    return b;
  }
  // Späher-Drache: fliegt bis über die Mitte der gegnerischen Hälfte und meldet dann (hooks.photo) seine Position
  function launchKite(from, yaw) {
    const dir = new THREE.Vector2(-Math.sin(yaw), -Math.cos(yaw));
    const pos = new THREE.Vector3(from.x + dir.x * 1.5, from.y + 1.6, from.z + dir.y * 1.5);
    const b = make('me', newId('b', nextId++), pos, dir, KITE.maxDist, false, [], 'kite');
    hooks.launch?.(b);
    return b;
  }
  // Ballon/Drache des Gegners (Werte schon gespiegelt)
  function spawnRemote(id, pos, dir, dist, auto, items, kind = 'balloon', owner = 'enemy') { if (!list.some(b => b.id === id)) make(owner, id, pos, dir, dist, auto, items, kind); }
  const byId = id => list.find(b => b.id === id);

  function remove(b) { scene.remove(b.mesh); list.splice(list.indexOf(b), 1); }

  // Abwurf am Ziel: Bomben, Steine usw. als Geschoss, der Rest als Item
  function doDrop(b, at = null) {
    if (at) b.pos.copy(at);
    const from = b.owner;
    const base = b.pos.clone(); base.y += 0.6;
    let k = 0;
    for (const it of b.items) {
      const dmg = BALLOON.bombs[it.type];
      for (let n = 0; n < it.count; n++, k++) {
        const off = new THREE.Vector3(Math.cos(k * 2.4) * 0.3 * Math.sqrt(k), 0, Math.sin(k * 2.4) * 0.3 * Math.sqrt(k));
        const p = base.clone().add(off), v = new THREE.Vector3((Math.random() - 0.5) * 1.5, -1 - Math.random(), (Math.random() - 0.5) * 1.5);
        if (dmg != null) combat.spawn(it.type, p, v, dmg, null, null, from, false);
        else if (dropOk(p.z, b.owner)) drops.spawn(it.type, 1, p, v);
      }
    }
    b.items = [];
    b.phase = 'leave'; b.age = 0;
    audio.drop?.(b.pos);
  }
  function doPop(b, at = null) {
    if (at) b.pos.copy(at);
    const c = b.pos.clone(); c.y += CENTER_Y;
    for (const it of b.items) if (dropOk(c.z, b.owner)) drops.spawn(it.type, it.count, c, new THREE.Vector3((Math.random() - 0.5) * 3, 1, (Math.random() - 0.5) * 3));
    combat.burst?.(c, 0xe9dcc0, 30, 6, 1.4);
    audio.splat?.(c);
    hud.floatText(c, b.kind === 'kite' ? 'Drache abgeschossen' : 'Ballon abgeschossen', '#ffd08a');
    remove(b);
  }

  // Treffer durch ein Geschoss (Strecke a -> b). Nur Würfe von Hand (keine Maschinen) treffen.
  const _c = new THREE.Vector3(), _ab = new THREE.Vector3(), _ac = new THREE.Vector3();
  function hitTest(a, bpt, from = 'me') {
    for (const b of list) {
      if ((from === 'enemy') === (b.owner === 'enemy')) continue;     // eigene und Team-Ballons nicht treffen
      _c.copy(b.pos); if (b.kind !== 'kite') _c.y += CENTER_Y;
      _ab.subVectors(bpt, a); _ac.subVectors(_c, a);
      const l2 = _ab.lengthSq(), t = l2 > 0 ? Math.max(0, Math.min(1, _ac.dot(_ab) / l2)) : 0;
      if (a.clone().addScaledVector(_ab, t).distanceTo(_c) < (b.kind === 'kite' ? 1.2 : RADIUS)) return b;
    }
    return null;
  }
  // Schaden rechnet der Besitzer des Ballons
  function damage(b, dmg) {
    if (b.owner !== 'me' || !list.includes(b)) return;
    b.hp -= dmg;
    if (b.hp <= 0) { hooks.pop?.(b); doPop(b); }
  }

  function update(dt) {
    for (const b of [...list]) {
      b.age += dt; b.bob += dt;
      const floor = world.ground(b.pos.x, b.pos.z);
      if (b.kind === 'kite') {
        // schnell hoch und geradeaus; über der Mitte der Gegnerhälfte (oder am Rand) ein Foto, dann weg
        if (b.phase === 'fly') {
          b.pos.y = Math.min(floor + KITE.height, b.pos.y + dt * 8);
          const step = KITE.speed * Math.min(1, b.age / 1.5) * dt;
          b.pos.x += b.dir.x * step; b.pos.z += b.dir.y * step; b.travelled += step;
          const there = b.owner !== 'enemy' ? b.pos.z <= KITE.photoZ : b.pos.z >= -KITE.photoZ;
          const out = Math.abs(b.pos.x) > MAP.width / 2 - 1 || Math.abs(b.pos.z) > MAP.halfDepth || b.travelled > KITE.maxDist;
          if (there || out) { b.phase = 'leave'; b.age = 0; if (b.owner === 'me') hooks.photo?.(b); }
        } else { b.pos.y += dt * 6; b.pos.x += b.dir.x * dt * 6; b.pos.z += b.dir.y * dt * 6; if (b.age > 4) remove(b); }
        b.mesh.rotation.z = Math.sin(b.bob * 2.2) * 0.12;
        b.mesh.rotation.x = -0.35 + Math.sin(b.bob * 1.7) * 0.06;
        continue;
      }
      if (b.phase === 'fly') {
        // erst steigen, dabei schon losfliegen
        const climb = Math.min(1, b.age / 2.5);
        b.pos.y = Math.min(floor + BALLOON.height, b.pos.y + dt * 3.5);
        const step = BALLOON.speed * climb * dt;
        b.pos.x += b.dir.x * step; b.pos.z += b.dir.y * step;
        b.travelled += step;
        const out = Math.abs(b.pos.x) > MAP.width / 2 - 1 || Math.abs(b.pos.z) > MAP.halfDepth;
        if (b.travelled >= b.dist || out) {
          if (b.owner === 'me') {
            if (b.auto && b.items.length) { hooks.drop?.(b); doDrop(b); }
            else { b.phase = 'hover'; b.age = 0; }
          } else b.phase = 'hover';       // beim Gegner-Ballon kommt Abwurf/Abschuss per Nachricht
        }
      } else if (b.phase === 'hover') {
        b.pos.y = floor + BALLOON.height + Math.sin(b.bob * 1.3) * 0.25;
        if (b.owner === 'me' && b.age > BALLOON.life) { hooks.pop?.(b); doPop(b); }
      } else if (b.phase === 'leave') {
        b.pos.y += dt * 4;
        if (b.age > 5) remove(b);
      }
      b.mesh.rotation.y += dt * 0.15;
      b.mesh.rotation.z = Math.sin(b.bob * 0.9) * 0.04;
    }
  }

  function clearAll() { for (const b of [...list]) remove(b); }

  return { list, hooks, launch, launchKite, spawnRemote, byId, doDrop, doPop, hitTest, damage, update, clearAll, total };
}
