import * as THREE from 'three';
import { MAP, BUILD, PIECES } from './data.js';
import { createVisual, pieceBox } from './pieces.js';

// Bauen in der Vorbereitungsphase: Vorschau, Einrasten, Platzieren, Abreißen
export function createBuilder(scene, pieces, world) {
  const ghostOk = new THREE.MeshBasicMaterial({ color: 0x6ee7a0, transparent: true, opacity: 0.42, depthWrite: false });
  const ghostBad = new THREE.MeshBasicMaterial({ color: 0xff6b5b, transparent: true, opacity: 0.42, depthWrite: false });
  const ghosts = new Map();
  const st = { index: 0, rot: 0, valid: false, reason: '', target: null, place: null, lookPiece: null };
  const ray = new THREE.Ray(), hit = new THREE.Vector3(), tmpBox = new THREE.Box3(), shrink = new THREE.Box3();
  const snap = v => Math.round(v / BUILD.grid) * BUILD.grid;

  function ghostFor(def) {
    if (!ghosts.has(def.id)) {
      const v = createVisual(def, ghostOk);
      v.group.visible = false; v.group.renderOrder = 5;
      scene.add(v.group); ghosts.set(def.id, v);
    }
    return ghosts.get(def.id);
  }
  const hideAll = () => ghosts.forEach(g => (g.group.visible = false));

  // Boden per Schrittverfahren treffen (schneller als Raycast auf das große Gelände)
  function rayGround(origin, dir, maxD) {
    let prev = 0;
    for (let d = 0.25; d <= maxD; d += 0.25) {
      const x = origin.x + dir.x * d, y = origin.y + dir.y * d, z = origin.z + dir.z * d;
      if (y <= world.ground(x, z)) {
        let a = prev, b = d;
        for (let i = 0; i < 8; i++) {
          const m = (a + b) / 2, mx = origin.x + dir.x * m, my = origin.y + dir.y * m, mz = origin.z + dir.z * m;
          if (my <= world.ground(mx, mz)) b = m; else a = m;
        }
        return b;
      }
      prev = d;
    }
    return Infinity;
  }

  function boxNormal(b, pt) {
    const d = [[pt.x - b.min.x, -1, 0, 0], [b.max.x - pt.x, 1, 0, 0], [pt.y - b.min.y, 0, -1, 0], [b.max.y - pt.y, 0, 1, 0], [pt.z - b.min.z, 0, 0, -1], [b.max.z - pt.z, 0, 0, 1]];
    d.sort((a, c) => a[0] - c[0]);
    return new THREE.Vector3(d[0][1], d[0][2], d[0][3]);
  }

  // Nächstes Bauteil auf dem Strahl (eigene + gegnerische)
  function pickPiece(origin, dir, maxD, filter = null) {
    ray.set(origin, dir);
    let best = null, bestD = maxD;
    for (const p of pieces.list) {
      if (filter && !filter(p)) continue;
      if (ray.intersectBox(p.box, hit)) {
        const d = hit.distanceTo(origin);
        if (d < bestD) { bestD = d; best = { piece: p, point: hit.clone(), dist: d }; }
      }
    }
    return best;
  }

  function update(camera, coins, playerBox, active) {
    const def = PIECES[st.index];
    hideAll();
    st.place = null;
    if (!active) return;
    const origin = camera.position, dir = new THREE.Vector3();
    camera.getWorldDirection(dir);

    const ph = pickPiece(origin, dir, MAP.buildReach, p => p.owner === 'me');
    const gd = rayGround(origin, dir, MAP.buildReach);
    st.lookPiece = ph?.piece || null;

    let x, y, z;
    const probe = pieceBox(def, 0, 0, 0, st.rot, tmpBox);
    const ex = probe.max.x, ez = probe.max.z;
    if (ph && ph.dist < gd) {
      const b = ph.piece.box, n = boxNormal(b, ph.point);
      if (n.y > 0.5) { x = snap(ph.point.x); z = snap(ph.point.z); y = b.max.y; }
      else if (n.y < -0.5) { st.valid = false; st.reason = 'Nicht unter ein Teil'; return show(def, ph.point.x, b.min.y - def.size[1], ph.point.z, false); }
      else {
        y = b.min.y;
        if (n.x !== 0) { x = (n.x > 0 ? b.max.x : b.min.x) + n.x * ex; z = snap(ph.point.z); }
        else { z = (n.z > 0 ? b.max.z : b.min.z) + n.z * ez; x = snap(ph.point.x); }
      }
    } else if (gd < Infinity) {
      x = snap(origin.x + dir.x * gd); z = snap(origin.z + dir.z * gd);
      y = world.ground(x, z) - 0.02;
    } else { st.valid = false; st.reason = 'Zu weit weg'; return; }

    const b = pieceBox(def, x, y, z, st.rot, tmpBox);
    let reason = '';
    const W2 = MAP.width / 2 - 0.3;
    if (b.min.z < MAP.barrierZ || b.max.z > MAP.buildMaxZ || b.min.x < -W2 || b.max.x > W2) reason = 'Nur auf deiner Hälfte';
    else if (b.max.y > 16) reason = 'Zu hoch';
    else if (def.unique && pieces.core('me')) reason = 'Kerngebäude steht schon';
    else if (def.price > coins) reason = 'Zu wenig Start-Coins';
    else {
      shrink.copy(b).expandByScalar(-0.03);
      if (pieces.list.some(p => p.box.intersectsBox(shrink))) reason = 'Blockiert';
      else if (world.colliders.some(c => shrink.intersectsBox(c))) reason = 'Blockiert';
      else if (playerBox().intersectsBox(shrink)) reason = 'Du stehst im Weg';
    }
    st.valid = !reason; st.reason = reason;
    st.place = { def, x, y, z, rot: st.rot };
    show(def, x, y, z, st.valid);
  }

  function show(def, x, y, z, ok) {
    const g = ghostFor(def);
    g.group.visible = true;
    g.group.position.set(x, y, z);
    g.group.rotation.y = st.rot * Math.PI / 180;
    for (const m of g.meshes) m.material = ok ? ghostOk : ghostBad;
  }

  function place() {
    if (!st.valid || !st.place) return null;
    const { def, x, y, z, rot } = st.place;
    return pieces.add(def, x, y, z, rot, 'me');
  }

  function removeLooked(camera) {
    const dir = new THREE.Vector3(); camera.getWorldDirection(dir);
    const ph = pickPiece(camera.position, dir, MAP.buildReach, p => p.owner === 'me');
    if (!ph) return null;
    pieces.remove(ph.piece);
    return ph.piece;
  }

  return {
    state: st, update, place, removeLooked, pickPiece, hideAll,
    select(i) { st.index = (i + PIECES.length) % PIECES.length; },
    rotate(sign) { st.rot = (st.rot + sign * BUILD.rotStepDeg + 360) % 360; },
  };
}
