import * as THREE from './three.js';
import { mergeGeometries } from './three.js';
import { BALLOON, MAP } from './data.js';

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

export function createBalloons({ scene, world, drops, combat, audio, hud, isOnline }) {
  const geo = balloonGeo();
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, flatShading: true, side: THREE.DoubleSide });
  const list = [];
  let nextId = 1;
  const hooks = { launch: null, drop: null, pop: null };
  const CENTER_Y = 3.4, RADIUS = 1.5;
  const total = items => items.reduce((s, it) => s + it.count, 0);
  // Items nur auf der eigenen Hälfte liegen lassen (online liegt die andere beim Gegner)
  const dropOk = z => !isOnline() || z > 0;

  function make(owner, id, pos, dir, dist, auto, items) {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true; mesh.position.copy(pos);
    scene.add(mesh);
    const b = { id, owner, pos: mesh.position, dir: new THREE.Vector2(dir.x, dir.y).normalize(), dist, auto, items, hp: BALLOON.hp,
      travelled: 0, phase: 'fly', age: 0, mesh, bob: Math.random() * 6 };
    list.push(b);
    return b;
  }

  // Eigenen Ballon starten. yaw = Blickrichtung, load = { slots, auto, dist }
  function launch(from, yaw, load) {
    const items = load.slots.filter(Boolean).map(s => ({ type: s.type, count: s.count }));
    const dir = new THREE.Vector2(-Math.sin(yaw), -Math.cos(yaw));
    const pos = new THREE.Vector3(from.x + dir.x * 1.6, world.ground(from.x + dir.x * 1.6, from.z + dir.y * 1.6), from.z + dir.y * 1.6);
    const b = make('me', 'm' + nextId++, pos, dir, load.dist, load.auto, items);
    audio.whoosh?.(pos);
    hooks.launch?.(b);
    return b;
  }
  // Ballon des Gegners (Werte schon gespiegelt)
  function spawnRemote(id, pos, dir, dist, auto, items) { if (!list.some(b => b.id === id)) make('enemy', id, pos, dir, dist, auto, items); }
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
        else if (dropOk(p.z)) drops.spawn(it.type, 1, p, v);
      }
    }
    b.items = [];
    b.phase = 'leave'; b.age = 0;
    audio.drop?.(b.pos);
  }
  function doPop(b, at = null) {
    if (at) b.pos.copy(at);
    const c = b.pos.clone(); c.y += CENTER_Y;
    for (const it of b.items) if (dropOk(c.z)) drops.spawn(it.type, it.count, c, new THREE.Vector3((Math.random() - 0.5) * 3, 1, (Math.random() - 0.5) * 3));
    combat.burst?.(c, 0xe9dcc0, 30, 6, 1.4);
    audio.splat?.(c);
    hud.floatText(c, 'Ballon abgeschossen', '#ffd08a');
    remove(b);
  }

  // Treffer durch ein Geschoss (Strecke a -> b). Nur Würfe von Hand (keine Maschinen) treffen.
  const _c = new THREE.Vector3(), _ab = new THREE.Vector3(), _ac = new THREE.Vector3();
  function hitTest(a, bpt) {
    for (const b of list) {
      _c.copy(b.pos); _c.y += CENTER_Y;
      _ab.subVectors(bpt, a); _ac.subVectors(_c, a);
      const l2 = _ab.lengthSq(), t = l2 > 0 ? Math.max(0, Math.min(1, _ac.dot(_ab) / l2)) : 0;
      if (a.clone().addScaledVector(_ab, t).distanceTo(_c) < RADIUS) return b;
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
      if (b.phase === 'fly') {
        // erst steigen, dabei schon losfliegen
        const climb = Math.min(1, b.age / 2.5);
        b.pos.y = Math.min(floor + BALLOON.height, b.pos.y + dt * 3.5);
        const step = BALLOON.speed * climb * dt;
        b.pos.x += b.dir.x * step; b.pos.z += b.dir.y * step;
        b.travelled += step;
        const out = Math.abs(b.pos.x) > MAP.width / 2 - 1 || Math.abs(b.pos.z) > MAP.riverZ;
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

  return { list, hooks, launch, spawnRemote, byId, doDrop, doPop, hitTest, damage, update, clearAll, total };
}
