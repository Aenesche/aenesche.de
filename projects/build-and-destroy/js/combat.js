import * as THREE from 'three';
import { THROW, DAMAGE_MULT, ECONOMY, RESOURCES, START_INVENTORY } from './data.js';

// Test-Kampf: abbauen, Äpfel pflücken, werfen (halten = weiter), Schaden & Münzen
export function createCombat(scene, world, pieces, hud, audio) {
  const inv = { ...START_INVENTORY };
  const st = { slot: 1, charging: false, charge: 0, cooldown: 0, coins: 0, mineT: 0, mineSnd: 0, mineNode: null, throws: 0, hits: 0, damage: 0 };
  const projectiles = [];
  const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), dir = new THREE.Vector3();
  const ray = new THREE.Ray(), hitP = new THREE.Vector3(), tmpBox = new THREE.Box3();
  const raycaster = new THREE.Raycaster();

  // Projektile
  const stoneGeo = new THREE.DodecahedronGeometry(THROW.stone.radius, 0);
  const appleGeo = new THREE.SphereGeometry(THROW.apple.radius, 10, 8);
  const projMat = { stone: new THREE.MeshStandardMaterial({ color: THROW.stone.color, roughness: 0.9, flatShading: true }), apple: new THREE.MeshStandardMaterial({ color: THROW.apple.color, roughness: 0.45 }) };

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
  for (let i = 0; i < DEB; i++) { parts.push({ life: 0, p: new THREE.Vector3(), v: new THREE.Vector3(), r: new THREE.Euler(), s: 1 }); debris.setMatrixAt(i, _m.makeScale(0, 0, 0)); }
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
  const slotType = () => (st.slot === 1 ? 'stone' : st.slot === 2 ? 'apple' : null);

  function startCharge() {
    const type = slotType();
    if (!type || st.cooldown > 0) return;
    if (inv[type] <= 0) { hud.toast(type === 'stone' ? 'Keine Steine - bau welche im Steinbruch ab' : 'Keine Äpfel - pflück welche mit F'); return; }
    st.charging = true; st.charge = 0;
  }

  function release(camera) {
    if (!st.charging) return;
    st.charging = false;
    const type = slotType(); if (!type || inv[type] <= 0) return;
    const t = THROW[type];
    camera.getWorldDirection(dir);
    const start = throwStart(camera);
    const mesh = new THREE.Mesh(type === 'stone' ? stoneGeo : appleGeo, projMat[type]);
    mesh.castShadow = true; mesh.position.copy(start);
    scene.add(mesh);
    projectiles.push({ type, pos: start, vel: dir.clone().multiplyScalar(speedFor(t, st.charge)), mesh, age: 0, spin: new THREE.Vector3(Math.random() * 8, Math.random() * 8, 0) });
    inv[type]--; st.cooldown = THROW.cooldown; st.throws++;
    audio.throwWhoosh(st.charge);
  }

  function throwStart(camera) {
    camera.getWorldDirection(dir);
    const right = v2.set(-dir.z, 0, dir.x).normalize();
    return camera.position.clone().addScaledVector(dir, 0.6).addScaledVector(right, 0.25).add(v1.set(0, -0.15, 0));
  }

  // Ein Flugstück von a nach b prüfen. Rückgabe: { kind, piece?, point }
  function sweep(a, b, radius) {
    const len = a.distanceTo(b); if (len < 1e-6) return null;
    ray.set(a, v1.subVectors(b, a).normalize());
    let best = null, bestD = len;
    for (const p of pieces.list) {
      tmpBox.copy(p.box).expandByScalar(radius);
      if (ray.intersectBox(tmpBox, hitP)) { const d = hitP.distanceTo(a); if (d <= bestD) { bestD = d; best = { kind: 'piece', piece: p, point: hitP.clone() }; } }
    }
    for (const c of world.colliders) {
      if (c.tag === 'tree' || c.tag === 'rock' || c.tag === 'wall' || c.tag === 'sulfur') {
        tmpBox.set(c.min, c.max).expandByScalar(radius);
        if (ray.intersectBox(tmpBox, hitP)) { const d = hitP.distanceTo(a); if (d <= bestD) { bestD = d; best = { kind: c.tag, point: hitP.clone() }; } }
      }
    }
    if (!best && b.y - radius <= world.ground(b.x, b.z)) best = { kind: 'ground', point: b.clone() };
    return best;
  }

  function impact(pr, h) {
    const t = THROW[pr.type];
    if (h.kind === 'piece') {
      const p = h.piece;
      if (p.owner === 'enemy') {
        const dmg = Math.max(1, Math.round(t.damage * (DAMAGE_MULT[pr.type][p.def.material] ?? 1)));
        const dead = pieces.damage(p, dmg);
        const coins = dmg * ECONOMY.coinsPerDamage;
        st.coins += coins; st.hits++; st.damage += dmg;
        hud.floatText(h.point, `-${dmg}`, '#ffd08a');
        if (pr.type === 'apple') audio.splat(h.point); else audio.hit(p.def.material, h.point);
        burst(h.point, p.def.material === 'wood' ? 0xa8743f : p.def.material === 'iron' ? 0x7b8590 : 0x9c988f, 5, 3, 0.7);
        if (dead) {
          const bonus = Math.round(p.maxHp * ECONOMY.destroyBonus);
          st.coins += bonus;
          const c = p.box.getCenter(new THREE.Vector3());
          burst(c, p.def.material === 'wood' ? 0xa8743f : 0x9c988f, 26, 6, 1.6);
          hud.floatText(c, `${p.def.name} zerstört +${bonus}`, '#ffb347');
          const wasCore = p.def.shape === 'core';
          audio.destroy(p.def.material, c);
          pieces.remove(p);
          if (wasCore) { hud.victory(st); audio.victory(); }
        }
      } else { hud.floatText(h.point, 'eigenes Teil', '#cfd6dd'); if (pr.type === 'apple') audio.splat(h.point); else audio.hit(p.def.material, h.point); }
    } else {
      if (pr.type === 'apple') audio.splat(h.point);
      else if (h.kind === 'rock' || h.kind === 'wall') audio.hit('stone', h.point);
      else if (h.kind === 'tree') audio.hit('wood', h.point);
      else audio.thud(h.point);
      burst(h.point, pr.type === 'apple' ? 0xc8312b : 0x8f8b84, pr.type === 'apple' ? 8 : 3, 2.5, 0.6);
    }
  }

  // Flugbahn vorausberechnen (gleiche Physik wie echte Würfe)
  function updatePreview(camera) {
    const type = slotType();
    if (!st.charging || !type) { preview.visible = marker.visible = false; return null; }
    const t = THROW[type];
    camera.getWorldDirection(dir);
    const p = throwStart(camera), v = dir.clone().multiplyScalar(speedFor(t, st.charge));
    let n = 0, land = null;
    const prev = new THREE.Vector3();
    for (let i = 0; i < PREV * 3 && n < PREV; i++) {
      prev.copy(p);
      for (let k = 0; k < 2; k++) { v.y -= THROW.gravity / 60; p.addScaledVector(v, 1 / 60); }
      const h = sweep(prev, p, t.radius);
      if (h) { land = h; break; }
      if (i % 2 === 1 && i > 2) { preview.setMatrixAt(n++, _m.makeTranslation(p.x, p.y, p.z)); }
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
    if (!l || l.node.type !== 'wood') return hud.toast('Schau auf einen Apfelbaum');
    if (!l.node.tree.apples) return hud.toast('Das ist kein Apfelbaum');
    if (!world.pickApple(l.node.tree)) return hud.toast('Keine Äpfel mehr - wachsen nach');
    inv.apple++;
    audio.apple();
    hud.floatText(l.point, '+1 Apfel', '#ff8a7a');
  }

  function update(dt, camera, mouseDown, playerZ) {
    st.cooldown = Math.max(0, st.cooldown - dt);
    if (st.charging) st.charge = Math.min(1, st.charge + dt / THROW[slotType()].chargeTime);

    // Abbauen mit der Hand
    let mineInfo = null;
    if (st.slot === 0 && mouseDown) {
      const l = lookNode(camera);
      const enemyNode = l && Math.sign(l.node.z) !== Math.sign(playerZ);
      if (l && !enemyNode && l.node.type !== 'apple') {
        if (st.mineNode !== l.node) { st.mineNode = l.node; st.mineT = 0; }
        const need = RESOURCES[l.node.type].mineTime;
        st.mineT += dt;
        st.mineSnd -= dt;
        if (st.mineSnd <= 0) { st.mineSnd = 0.32; audio.mine(l.node.type, l.point); }
        if (Math.random() < dt * 10) burst(l.point, l.node.type === 'wood' ? 0x6b4a2e : l.node.type === 'iron' ? 0xd9823b : l.node.type === 'sulfur' ? 0xe3cf3a : 0x9a958c, 1, 2, 0.5);
        if (st.mineT >= need) {
          st.mineT = 0; inv[l.node.type]++;
          audio.pickup();
          hud.floatText(l.point, `+1 ${RESOURCES[l.node.type].name}`, '#e8f0e0');
        }
        mineInfo = { name: RESOURCES[l.node.type].name, progress: st.mineT / need };
      } else st.mineNode = null;
    } else st.mineNode = null;

    // Projektile fliegen lassen
    for (let i = projectiles.length - 1; i >= 0; i--) {
      const pr = projectiles[i], t = THROW[pr.type];
      pr.age += dt;
      const steps = 3, h = dt / steps;
      let hitRes = null;
      for (let k = 0; k < steps && !hitRes; k++) {
        v2.copy(pr.pos);
        pr.vel.y -= THROW.gravity * h;
        pr.pos.addScaledVector(pr.vel, h);
        hitRes = sweep(v2, pr.pos, t.radius);
      }
      pr.mesh.position.copy(pr.pos);
      pr.mesh.rotation.x += pr.spin.x * dt; pr.mesh.rotation.y += pr.spin.y * dt;
      if (hitRes || pr.age > 10) {
        if (hitRes) impact(pr, hitRes);
        scene.remove(pr.mesh);
        projectiles.splice(i, 1);
      }
    }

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

  return { inv, state: st, startCharge, release, update, pickApple, clear, lookNode };
}
