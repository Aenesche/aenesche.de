import * as THREE from './three.js';
import { MAP, THROW, DAMAGE_MULT, ECONOMY, RESOURCES, ITEMS, toolFor, CROSSBOW, PROJECTILES, NODE_ITEM, SMOKE, MINING } from './data.js';

// Kampf: abbauen, Äpfel pflücken, werfen (halten = weiter), Armbrust, Schaden & Münzen.
// Was passiert, hängt vom Item im gewählten Inventar-Slot ab.
export function createCombat(scene, world, pieces, hud, audio, inv, drops) {
  const st = { charging: false, charge: 0, chargeType: null, cooldown: 0, coins: 0, mineT: 0, mineSnd: 0, mineNode: null, mining: false,
    throws: 0, hits: 0, damage: 0, boltReload: 0, recoil: 0, throwAnim: 0 };
  const projectiles = [];
  const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), dir = new THREE.Vector3();
  const ray = new THREE.Ray(), hitP = new THREE.Vector3(), tmpBox = new THREE.Box3();
  const raycaster = new THREE.Raycaster();

  // Projektile
  const mat = (color, rough = 0.85) => new THREE.MeshStandardMaterial({ color, roughness: rough, flatShading: true });
  const projGeo = {
    stone: new THREE.DodecahedronGeometry(THROW.stone.radius, 0),
    apple: new THREE.SphereGeometry(THROW.apple.radius, 10, 8),
    bolt: new THREE.CylinderGeometry(0.02, 0.02, 0.6, 6),
    ball: new THREE.SphereGeometry(PROJECTILES.ball.radius, 12, 9),
    rubble: new THREE.DodecahedronGeometry(PROJECTILES.rubble.radius, 0),
    bigbolt: new THREE.CylinderGeometry(0.05, 0.05, 1.6, 6),
    bomb: new THREE.SphereGeometry(PROJECTILES.bomb.radius, 12, 9),
    tnt: new THREE.CylinderGeometry(0.1, 0.1, 0.3, 8),
    applepie: new THREE.CylinderGeometry(0.2, 0.16, 0.1, 12),
    crumb: new THREE.DodecahedronGeometry(0.09, 0),
    smoke: new THREE.CylinderGeometry(0.09, 0.09, 0.22, 8),
  };
  const projMat = {};
  for (const k of Object.keys(projGeo)) projMat[k] = mat((THROW[k] || PROJECTILES[k]).color, k === 'apple' ? 0.45 : 0.85);
  let onExplosion = () => {};

  // Rauchwolken (Rauchbombe): Maschinen zielen weder hinein noch heraus
  const smokes = [];
  const puffGeo = new THREE.IcosahedronGeometry(1, 3);
  function spawnSmoke(at) {
    const g = new THREE.Group(), mat = new THREE.MeshStandardMaterial({ color: 0xd8dadd, roughness: 1, transparent: true, opacity: 0.6, depthWrite: false });
    const puffs = [];
    for (let k = 0; k < 26; k++) {
      const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * SMOKE.radius * 0.75;
      const m = new THREE.Mesh(puffGeo, mat);
      m.userData.base = new THREE.Vector3(Math.cos(a) * r, 0.6 + Math.random() * 3.2, Math.sin(a) * r);
      m.userData.s = 1.4 + Math.random() * 1.6;
      g.add(m); puffs.push(m);
    }
    g.position.set(at.x, world.ground(at.x, at.z), at.z);
    scene.add(g);
    smokes.push({ g, mat, puffs, age: 0, pos: g.position });
    audio.whoosh?.(at);
  }
  function updateSmoke(dt) {
    for (let i = smokes.length - 1; i >= 0; i--) {
      const s = smokes[i]; s.age += dt;
      const grow = Math.min(1, s.age / 1.2), left = SMOKE.seconds - s.age;
      s.mat.opacity = 0.6 * Math.min(1, left / 4, s.age * 2);
      for (const m of s.puffs) {
        m.position.copy(m.userData.base); m.position.y += s.age * 0.05;
        m.scale.setScalar(m.userData.s * (0.3 + 0.7 * grow) * (1 + s.age * 0.01));
        m.rotation.y += dt * 0.2;
      }
      if (left <= 0) { scene.remove(s.g); s.mat.dispose(); smokes.splice(i, 1); }
    }
  }
  const inSmoke = pt => smokes.some(s => s.age > 0.5 && Math.hypot(pt.x - s.pos.x, pt.z - s.pos.z) < SMOKE.radius && pt.y < s.pos.y + 6);
  // Online: Schaden an einem Teil rechnet nur der Besitzer aus (der Getroffene). Offline: der Spieler an der Dummy-Basis.
  // from = wer geschossen hat ('me' oder 'enemy')
  // from: 'me' (ich), 'ally' (Mitspieler im Team), 'enemy'. Online rechnet Schaden nur, wer die Teile simuliert (owner 'me').
  const net = { online: false, lead: true, onShot: null, onHit: null, onCoreLost: null };
  const opposed = (p, from) => (from === 'enemy') !== (p.owner === 'enemy');
  const canHurt = (p, from) => (net.online ? p.owner === 'me' && from === 'enemy' : p.owner === 'enemy' && from === 'me');
  // Liegenbleibende Items nur auf der eigenen Hälfte; online legt sie nur einer hin (eigene Würfe ich, gegnerische der Team-Leiter)
  const dropOk = (at, from) => !net.noDrops && (!net.online || ((at.z > 0 || MAP.fullField) && (from === 'me' || (from === 'enemy' && net.lead))));

  // Explosion: Flächenschaden an gegnerischen Bauteilen (weniger am Rand) + Knockback für Spieler in der Nähe
  const flash = new THREE.PointLight(0xffa040, 0, 18, 2); scene.add(flash);
  function explode(at, spec, type, skip = null, from = 'me') {
    for (const p of [...pieces.list]) {
      if (!canHurt(p, from) || p === skip) continue;
      const d = p.box.distanceToPoint(at);
      if (d > spec.radius) continue;
      const dmg = Math.max(1, Math.round(spec.damage * (1 - d / spec.radius) * (DAMAGE_MULT[type][p.def.material] ?? 1)));
      hitPiece(p, dmg, p.box.clampPoint(at, new THREE.Vector3()), true);
    }
    net.mobBlast?.(at, spec.radius * 1.3, spec.damage, from);
    burst(at, 0xff8a2a, 22, 8, 1.2); burst(at, 0x2a2622, 18, 6, 1.6);
    flash.position.copy(at).y += 1; flash.intensity = 60;
    audio.explosion(at);
    onExplosion(at, spec);
    // Streubombe: Stücke fliegen in alle Richtungen
    const cl = PROJECTILES[type]?.cluster;
    if (cl) for (let k = 0; k < cl.count; k++) {
      const a = k / cl.count * Math.PI * 2 + Math.random() * 0.6, sp = cl.speed * (0.6 + Math.random() * 0.6);
      spawn(cl.type, at.clone().setY(at.y + 0.4), new THREE.Vector3(Math.cos(a) * sp, 4 + Math.random() * 4, Math.sin(a) * sp), cl.damage, null, null, from, false);
    }
  }
  const radiusOf = type => (THROW[type] || PROJECTILES[type]).radius;
  const _up = new THREE.Vector3(0, 1, 0);

  // Projektil starten (auch für Katapulte). damage = Grundschaden vor Material-Faktor.
  // item = welches Item liegen bleibt, wenn es den Boden trifft
  // send = online an den Gegner melden (nur eigene Schüsse, keine Streu-Stücke)
  function spawn(type, pos, vel, damage, ignore = null, item = null, from = 'me', send = true) {
    const mesh = new THREE.Mesh(projGeo[type], projMat[type]);
    mesh.castShadow = true; mesh.position.copy(pos);
    scene.add(mesh);
    projectiles.push({ type, pos: pos.clone(), vel: vel.clone(), mesh, age: 0, damage, ignore, item, from, spin: new THREE.Vector3(Math.random() * 8, Math.random() * 8, 0) });
    if (send && from === 'me' && net.online) net.onShot?.(type, pos, vel, damage, ignore, item);
  }

  // Flugbahn-Vorschau
  const PREV = 90;
  const preview = new THREE.InstancedMesh(new THREE.SphereGeometry(0.045, 6, 4), new THREE.MeshBasicMaterial({ color: 0xffc061, transparent: true, opacity: 0.9, depthWrite: false }), PREV);
  preview.frustumCulled = false; preview.visible = false;
  const marker = new THREE.Mesh(new THREE.RingGeometry(0.45, 0.6, 24), new THREE.MeshBasicMaterial({ color: 0xffc061, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false }));
  marker.rotation.x = -Math.PI / 2; marker.visible = false;
  scene.add(preview, marker);

  // Splitter / Staub
  const DEB = 400;
  const debris = new THREE.InstancedMesh(new THREE.BoxGeometry(0.12, 0.12, 0.12), new THREE.MeshStandardMaterial({ roughness: 0.9, flatShading: true }), DEB);
  debris.frustumCulled = false; debris.castShadow = true;
  const parts = []; let dHead = 0;
  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _c = new THREE.Color();
  for (let i = 0; i < DEB; i++) { parts.push({ life: 0, p: new THREE.Vector3(), v: new THREE.Vector3(), r: new THREE.Euler(), s: 1 }); debris.setMatrixAt(i, _m.makeScale(0, 0, 0)); debris.setColorAt(i, _c.set(0x999999)); }
  scene.add(debris);
  function burst(at, color, n, speed = 4, size = 1) {
    for (let k = 0; k < n; k++) {
      const i = dHead = (dHead + 1) % DEB, d = parts[i];
      d.life = 0.8 + Math.random() * 0.8; d.p.copy(at); d.s = size * (0.5 + Math.random());
      d.v.set((Math.random() - 0.5) * speed, Math.random() * speed * 0.9 + 1, (Math.random() - 0.5) * speed);
      d.r.set(Math.random() * 6, Math.random() * 6, 0);
      debris.setColorAt(i, _c.set(color).multiplyScalar(0.75 + Math.random() * 0.4));
    }
    debris.instanceColor.needsUpdate = true;
  }

  const speedFor = (t, charge) => t.minSpeed + (t.maxSpeed - t.minSpeed) * charge;
  const heldThrow = () => ITEMS[inv.held]?.throw || null;

  // Gib dem Spieler Items, was nicht passt fällt vor die Füße
  function give(type, n, at) {
    const left = inv.add(type, n);
    if (left > 0) { drops.spawn(type, left, at); hud.toast('Inventar voll - liegt jetzt auf dem Boden'); }
    return n - left;
  }

  function startCharge(camera) {
    const held = inv.held;
    if (held === 'crossbow') return fireBolt(camera);
    const type = heldThrow();
    if (!type || st.cooldown > 0) return;
    st.charging = true; st.charge = 0; st.chargeType = type;
  }

  function release(camera) {
    if (!st.charging) return;
    st.charging = false;
    const type = st.chargeType;
    if (!type || inv.held !== type || !inv.take(type, 1)) return;
    const t = THROW[type];
    camera.getWorldDirection(dir);
    spawn(type, throwStart(camera), dir.clone().multiplyScalar(speedFor(t, st.charge)), t.damage, null, type === 'apple' || PROJECTILES[type]?.explode || PROJECTILES[type]?.smoke ? null : type);
    st.cooldown = THROW.cooldown; st.throws++; st.throwAnim = 1;
    audio.throwWhoosh(st.charge);
  }

  function fireBolt(camera) {
    if (st.boltReload > 0) return;
    if (!inv.take('bolt', 1)) return hud.toast('Keine Bolzen - im Shop herstellen');
    camera.getWorldDirection(dir);
    spawn('bolt', throwStart(camera), dir.clone().multiplyScalar(CROSSBOW.speed), CROSSBOW.damage);
    st.boltReload = CROSSBOW.reload; st.throws++; st.recoil = 1;
    audio.crossbow();
  }

  function throwStart(camera) {
    camera.getWorldDirection(dir);
    const right = v2.set(-dir.z, 0, dir.x).normalize();
    return camera.position.clone().addScaledVector(dir, 0.6).addScaledVector(right, 0.25).add(v1.set(0, -0.15, 0));
  }

  // Ein Flugstück von a nach b prüfen. Rückgabe: { kind, piece?, point }
  function sweep(a, b, radius, ignore = null) {
    const len = a.distanceTo(b); if (len < 1e-6) return null;
    ray.set(a, v1.subVectors(b, a).normalize());
    let best = null, bestD = len;
    for (const p of pieces.list) {
      if (p === ignore) continue;
      tmpBox.copy(p.box).expandByScalar(radius);
      if (ray.intersectBox(tmpBox, hitP)) { const d = hitP.distanceTo(a); if (d <= bestD) { bestD = d; best = { kind: 'piece', piece: p, point: hitP.clone() }; } }
    }
    for (const c of world.colliders) {
      if (c.tag === 'tree' || c.tag === 'rock' || c.tag === 'wall' || c.tag === 'sulfur') {
        tmpBox.set(c.min, c.max).expandByScalar(radius);
        if (ray.intersectBox(tmpBox, hitP)) { const d = hitP.distanceTo(a); if (d <= bestD) { bestD = d; best = { kind: c.tag, point: hitP.clone() }; } }
      }
    }
    // Tower-Defense: Gegner-Figuren
    if (net.mobHit) { const h = net.mobHit(a, b, radius); if (h && h.d <= bestD) { bestD = h.d; best = { kind: 'mob', mob: h.mob, point: h.point }; } }
    if (!best && b.y - radius <= world.ground(b.x, b.z)) best = { kind: 'ground', point: b.clone() };
    return best;
  }

  // Schaden an einem eigenen Teil durch Gegner-Figuren (TD): ohne Münzen
  function damagePiece(p, dmg, at) {
    if (!pieces.list.includes(p)) return;
    const dead = pieces.damage(p, dmg);
    hud.floatText(at, `-${dmg}`, '#ff6b5b');
    audio.hit(p.def.material, at);
    if (dead) {
      const c = p.box.getCenter(new THREE.Vector3());
      burst(c, p.def.material === 'wood' ? 0xa8743f : 0x9c988f, 26, 6, 1.6);
      audio.destroy(p.def.material, c);
      const wasCore = p.def.id === 'core';
      pieces.remove(p);
      if (wasCore) net.onCoreLost?.();
    }
  }

  // Schaden an einem gegnerischen Teil, Münzen, ggf. Zerstörung
  function hitPiece(p, dmg, at, quiet = false) {
    if (!pieces.list.includes(p)) return;
    const dead = pieces.damage(p, dmg);
    const bonus = dead ? Math.round(p.maxHp * ECONOMY.destroyBonus) : 0;
    const c = dead ? p.box.getCenter(new THREE.Vector3()) : null;
    if (net.online) {
      // Eigenes Teil wurde vom Gegner getroffen: Münzen bekommt er (Nachricht)
      hud.floatText(at, `-${dmg}`, '#ff6b5b');
      net.onHit?.(p, dmg, dead, bonus, at);
    } else {
      st.coins += dmg * ECONOMY.coinsPerDamage + bonus; st.hits++; st.damage += dmg;
      hud.floatText(at, `-${dmg}`, quiet ? '#ff9a5a' : '#ffd08a');
      if (dead) hud.floatText(c, `${p.def.name} zerstört +${bonus}`, '#ffb347');
    }
    if (dead) {
      burst(c, p.def.material === 'wood' ? 0xa8743f : 0x9c988f, 26, 6, 1.6);
      const wasCore = p.def.id === 'core';
      audio.destroy(p.def.material, c);
      pieces.remove(p);
      if (wasCore && !net.online) { hud.victory(st); audio.victory(); }
      if (wasCore && net.online) net.onCoreLost?.();
    }
  }
  // Online: der Gegner meldet Schaden, den ich verursacht habe
  function award(dmg, bonus, at, name, dead, pay = true) {
    if (pay) { st.coins += dmg * ECONOMY.coinsPerDamage + bonus; st.hits++; st.damage += dmg; }
    hud.floatText(at, `-${dmg}`, '#ffd08a');
    if (dead) {
      hud.floatText(at.clone().setY(at.y + 0.6), `${name} zerstört +${bonus}`, '#ffb347');
      burst(at, 0x9c988f, 26, 6, 1.6);
      audio.destroy('stone', at);
    }
  }

  function impact(pr, h) {
    const heavy = pr.type === 'ball' || pr.type === 'rubble';
    const ex = PROJECTILES[pr.type]?.explode;
    if (PROJECTILES[pr.type]?.smoke) { spawnSmoke(h.point); if (h.kind === 'balloon') net.onBalloonHit?.(h.balloon, 1); return; }
    if (h.kind === 'balloon') {
      burst(h.point, 0xe9dcc0, 8, 3, 0.7);
      audio.hit('wood', h.point);
      if (pr.from === 'me') hud.floatText(h.point, `-${pr.damage}`, '#ffd08a');
      net.onBalloonHit?.(h.balloon, pr.damage);
      if (ex) explode(h.point, ex, pr.type, null, pr.from);
      return;
    }
    if (h.kind === 'mob') {
      burst(h.point, 0x7a2a22, heavy ? 12 : 6, 3, 0.8);
      audio.hit('wood', h.point);
      const dmg = Math.max(1, Math.round(pr.damage));
      if (!ex) net.mobDamage?.(h.mob, dmg, pr.from, h.point);
      if (ex) explode(h.point, ex, pr.type, null, pr.from);
      if (pr.item && dropOk(h.point, pr.from)) drops.spawn(pr.item, 1, h.point.clone().setY(h.point.y + 0.3), new THREE.Vector3(pr.vel.x * 0.1, 1, pr.vel.z * 0.1));
      return;
    }
    if (h.kind === 'piece') {
      const p = h.piece;
      if (opposed(p, pr.from)) {
        if (pr.type === 'apple') audio.splat(h.point); else audio.hit(p.def.material, h.point);
        burst(h.point, p.def.material === 'wood' ? 0xa8743f : p.def.material === 'iron' ? 0x7b8590 : 0x9c988f, heavy ? 14 : 5, heavy ? 5 : 3, heavy ? 1.2 : 0.7);
        if (heavy) audio.heavyHit(h.point);
        if (canHurt(p, pr.from)) hitPiece(p, Math.max(1, Math.round(pr.damage * (DAMAGE_MULT[pr.type][p.def.material] ?? 1))), h.point);
        if (ex) explode(h.point, ex, pr.type, p, pr.from);
      } else {
        if (ex) return explode(h.point, ex, pr.type, null, pr.from);
        if (pr.from === 'me') hud.floatText(h.point, 'eigenes Teil', '#cfd6dd');
        if (pr.type === 'apple') audio.splat(h.point); else audio.hit(p.def.material, h.point);
        if (pr.item && dropOk(h.point, pr.from)) drops.spawn(pr.item, 1, h.point, pr.vel.clone().multiplyScalar(-0.15));
      }
    } else {
      if (ex) return explode(h.point, ex, pr.type, null, pr.from);
      if (pr.type === 'apple') audio.splat(h.point);
      else if (h.kind === 'rock' || h.kind === 'wall') audio.hit('stone', h.point);
      else if (h.kind === 'tree') audio.hit('wood', h.point);
      else audio.thud(h.point);
      if (heavy) audio.heavyHit(h.point);
      burst(h.point, pr.type === 'apple' ? 0xc8312b : 0x8f8b84, pr.type === 'apple' ? 8 : heavy ? 12 : 3, heavy ? 4 : 2.5, heavy ? 1 : 0.6);
      // Geworfene Steine/Kugeln bleiben liegen und können wieder aufgehoben werden
      if (pr.item && dropOk(h.point, pr.from)) drops.spawn(pr.item, 1, h.point.clone().setY(h.point.y + 0.3), new THREE.Vector3(pr.vel.x * 0.15, 1, pr.vel.z * 0.15));
    }
  }

  // Flugbahn vorausberechnen (gleiche Physik wie echte Würfe)
  function updatePreview(camera) {
    if (!st.charging) { preview.visible = marker.visible = false; return null; }
    const t = THROW[st.chargeType];
    camera.getWorldDirection(dir);
    const p = throwStart(camera), v = dir.clone().multiplyScalar(speedFor(t, st.charge));
    let n = 0, land = null;
    const prev = new THREE.Vector3();
    for (let i = 0; i < PREV * 3 && n < PREV; i++) {
      prev.copy(p);
      for (let k = 0; k < 2; k++) { v.y -= THROW.gravity / 60; p.addScaledVector(v, 1 / 60); }
      const h = sweep(prev, p, t.radius);
      if (h) { land = h; break; }
      if (i % 2 === 1 && i > 2) preview.setMatrixAt(n++, _m.makeTranslation(p.x, p.y, p.z));
    }
    preview.count = n; preview.instanceMatrix.needsUpdate = true;
    preview.visible = true;
    if (land) {
      marker.visible = true;
      marker.position.copy(land.point); marker.position.y = (land.kind === 'ground' ? world.ground(land.point.x, land.point.z) : land.point.y) + 0.05;
      return { dist: Math.hypot(land.point.x - camera.position.x, land.point.z - camera.position.z), piece: land.piece };
    }
    marker.visible = false;
    return null;
  }

  // Was liegt vor dem Spieler zum Abbauen?
  function lookNode(camera, maxD = 4) {
    raycaster.setFromCamera({ x: 0, y: 0 }, camera);
    raycaster.far = maxD;
    const hits = raycaster.intersectObjects(world.mineables, false);
    if (!hits.length) return null;
    const h = hits[0];
    return h.object.userData.nodes?.[h.instanceId] ? { node: h.object.userData.nodes[h.instanceId], point: h.point } : null;
  }

  function pickApple(camera) {
    const l = lookNode(camera, 4.5);
    if (!l || l.node.type !== 'wood' || !l.node.tree.apples) return false;
    if (!world.pickApple(l.node.tree)) { hud.toast('Keine Äpfel mehr - wachsen nach'); return true; }
    give('apple', 1, l.point);
    audio.apple();
    hud.floatText(l.point, '+1 Apfel', '#ff8a7a');
    return true;
  }

  function update(dt, camera, mouseDown, playerZ) {
    st.cooldown = Math.max(0, st.cooldown - dt);
    st.boltReload = Math.max(0, st.boltReload - dt);
    st.recoil = Math.max(0, st.recoil - dt * 4);
    st.throwAnim = Math.max(0, st.throwAnim - dt * 3);
    flash.intensity *= Math.max(0, 1 - dt * 8);
    if (st.charging && inv.held !== st.chargeType) st.charging = false;   // Slot gewechselt
    if (st.charging) st.charge = Math.min(1, st.charge + dt / THROW[st.chargeType].chargeTime);

    // Abbauen: mit passendem Werkzeug schnell, sonst mit der Hand
    let mineInfo = null;
    st.mining = false;
    const held = inv.held, canMine = !ITEMS[held]?.throw && held !== 'crossbow';
    const blockedMsg = canMine && mouseDown ? net.mineBlocked?.() : '';
    if (blockedMsg) {
      st.mineHint = (st.mineHint || 0) - dt;
      if (st.mineHint <= 0 && lookNode(camera)) { st.mineHint = 2.5; hud.toast(blockedMsg); }
    } else if (canMine && mouseDown) {
      const l = lookNode(camera);
      const enemyNode = l && Math.sign(l.node.z) !== Math.sign(playerZ);
      if (l && !enemyNode) {
        st.mining = true;
        if (st.mineNode !== l.node) { st.mineNode = l.node; st.mineT = 0; }
        const tool = ITEMS[held]?.tool === toolFor(l.node.type) ? ITEMS[held] : null;
        const need = RESOURCES[l.node.type].mineTime / (tool ? tool.speed : MINING.hand);
        st.mineT += dt;
        st.mineSnd -= dt;
        if (st.mineSnd <= 0) { st.mineSnd = 0.32; audio.mine(l.node.type, l.point); }
        if (Math.random() < dt * 10) burst(l.point, l.node.type === 'wood' ? 0x6b4a2e : l.node.type === 'iron' ? 0xd9823b : l.node.type === 'sulfur' ? 0xe3cf3a : 0x9a958c, 1, 2, 0.5);
        if (st.mineT >= need) {
          st.mineT = 0;
          const item = NODE_ITEM[l.node.type];
          give(item, 1, camera.position.clone().setY(camera.position.y - 1.2));
          audio.pickup();
          hud.floatText(l.point, `+1 ${ITEMS[item].name}`, '#e8f0e0');
        }
        st.mineProgress = st.mineT / need;
        mineInfo = { name: RESOURCES[l.node.type].name, progress: st.mineProgress, tool: tool ? ITEMS[held].name : 'Hand' };
      } else st.mineNode = null;
    } else st.mineNode = null;

    // Projektile fliegen lassen
    for (let i = projectiles.length - 1; i >= 0; i--) {
      const pr = projectiles[i], rad = radiusOf(pr.type);
      pr.age += dt;
      const steps = 3, h = dt / steps;
      let hitRes = null;
      for (let k = 0; k < steps && !hitRes; k++) {
        v2.copy(pr.pos);
        pr.vel.y -= THROW.gravity * h;
        pr.pos.addScaledVector(pr.vel, h);
        hitRes = sweep(v2, pr.pos, rad, pr.age < 0.6 ? pr.ignore : null);
        // Ballons: nur Würfe/Schüsse von Hand (Maschinen-Geschosse haben eine Quelle) treffen
        if (!hitRes && !pr.ignore && net.balloonHit) {
          const b = net.balloonHit(v2, pr.pos, pr.from);
          if (b) hitRes = { kind: 'balloon', balloon: b, point: pr.pos.clone() };
        }
      }
      pr.mesh.position.copy(pr.pos);
      if (pr.type === 'bolt' || pr.type === 'bigbolt') pr.mesh.quaternion.setFromUnitVectors(_up, v1.copy(pr.vel).normalize());
      else { pr.mesh.rotation.x += pr.spin.x * dt; pr.mesh.rotation.y += pr.spin.y * dt; }
      if (hitRes || pr.age > 10) {
        if (hitRes) impact(pr, hitRes);
        scene.remove(pr.mesh);
        projectiles.splice(i, 1);
      }
    }

    updateSmoke(dt);
    // Splitter
    for (let i = 0; i < DEB; i++) {
      const d = parts[i];
      if (d.life <= 0) continue;
      d.life -= dt;
      d.v.y -= 14 * dt; d.p.addScaledVector(d.v, dt);
      const g = world.ground(d.p.x, d.p.z);
      if (d.p.y < g) { d.p.y = g; d.v.multiplyScalar(0.3); }
      d.r.x += dt * 5;
      _q.setFromEuler(d.r);
      const s = d.life > 0 ? d.s * Math.min(1, d.life * 2) : 0;
      _m.compose(d.p, _q, _s.set(s, s, s));
      debris.setMatrixAt(i, _m);
    }
    debris.instanceMatrix.needsUpdate = true;

    const aim = updatePreview(camera);
    return { mineInfo, aim };
  }

  function clear() { preview.visible = marker.visible = false; st.charging = false; }

  return { state: st, projectiles, net, award, damagePiece, burst, inSmoke, smokes, startCharge, release, update, pickApple, clear, lookNode, spawn, give, set onExplosion(fn) { onExplosion = fn; } };
}
