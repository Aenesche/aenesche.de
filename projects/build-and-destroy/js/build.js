import * as THREE from './three.js';
import { MAP, BUILD, PIECES, MECH, riverDist } from './data.js';
import { createVisual, pieceBox } from './pieces.js';

// Bauen in der Vorbereitungsphase: Vorschau, Einrasten, Platzieren, Abreißen
export function createBuilder(scene, pieces, world) {
  const ghostOk = new THREE.MeshBasicMaterial({ color: 0x6ee7a0, transparent: true, opacity: 0.42, depthWrite: false });
  const ghostBad = new THREE.MeshBasicMaterial({ color: 0xff6b5b, transparent: true, opacity: 0.42, depthWrite: false });
  const ghosts = new Map();
  const st = { index: 0, rot: 0, valid: false, reason: '', target: null, place: null, lookPiece: null, palette: PIECES };
  const ray = new THREE.Ray(), hit = new THREE.Vector3(), tmpBox = new THREE.Box3(), shrink = new THREE.Box3(), probe = new THREE.Box3();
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

  // Maschinen rasten bündig an nahe eigene Maschinen (damit Wellen & Co. sicher Kontakt haben)
  const magBox = new THREE.Box3(), magC = new THREE.Vector3();
  function magnet(def, x, y, z, rot) {
    const b = pieceBox(def, x, y, z, rot, magBox), S = MECH.snapDist;
    let best = null;
    for (const q of pieces.list) {
      if (q.owner === 'enemy' || !q.def.machine) continue;
      const qb = q.box;
      if (b.min.y >= qb.max.y - 0.05 || b.max.y <= qb.min.y + 0.05) continue;
      const ovZ = b.min.z < qb.max.z - 0.05 && b.max.z > qb.min.z + 0.05;
      const ovX = b.min.x < qb.max.x - 0.05 && b.max.x > qb.min.x + 0.05;
      const cand = [];
      if (ovZ) cand.push({ axis: 'x', d: qb.max.x - b.min.x }, { axis: 'x', d: qb.min.x - b.max.x });
      if (ovX) cand.push({ axis: 'z', d: qb.max.z - b.min.z }, { axis: 'z', d: qb.min.z - b.max.z });
      for (const c of cand) if (Math.abs(c.d) <= S && (!best || Math.abs(c.d) < Math.abs(best.d))) best = { ...c, q };
    }
    if (!best) return null;
    const out = { x, z }; out[best.axis] += best.d;
    const other = best.axis === 'x' ? 'z' : 'x';
    best.q.box.getCenter(magC);
    if (Math.abs(out[other] - magC[other]) < 0.4) out[other] = magC[other];   // mittig ausrichten, wenn fast mittig
    return out;
  }

  // Bänder: Höhe so wählen, dass Ein-/Ausgang zum Nachbarband passt (Steigband oben, Gefälleband unten)
  const fwdOf = rot => { const r = rot * Math.PI / 180; return { x: -Math.sin(r), z: -Math.cos(r) }; };
  const isBelt = d => d.kind === 'belt';
  function portY(q, n) {          // Höhe des Anschlusses von q an seiner Seite mit Außennormale n
    if (!isBelt(q.def)) return q.box.min.y;
    const f = fwdOf(q.rot), dot = f.x * n.x + f.z * n.z;
    return q.box.min.y + (dot > 0.7 ? q.def.outH : dot < -0.7 ? q.def.inH : 0);
  }
  function beltBaseY(def, rot, q, n) {   // Fuß des neuen Bands, das an q (Normale n zeigt zum neuen Teil) anschließt
    const port = portY(q, n), f = fwdOf(rot), dot = f.x * n.x + f.z * n.z;
    return port - (dot > 0.7 ? def.inH : dot < -0.7 ? def.outH : 0);
  }

  function boxNormal(b, pt) {
    const d = [[pt.x - b.min.x, -1, 0, 0], [b.max.x - pt.x, 1, 0, 0], [pt.y - b.min.y, 0, -1, 0], [b.max.y - pt.y, 0, 1, 0], [pt.z - b.min.z, 0, 0, -1], [b.max.z - pt.z, 0, 0, 1]];
    d.sort((a, c) => a[0] - c[0]);
    return new THREE.Vector3(d[0][1], d[0][2], d[0][3]);
  }

  // Nächstes Bauteil auf dem Strahl (eigene + gegnerische)
  const padBox = new THREE.Box3(), padV = new THREE.Vector3();
  function pickPiece(origin, dir, maxD, filter = null, floorPad = 0) {
    ray.set(origin, dir);
    let best = null, bestD = maxD;
    for (const p of pieces.list) {
      if (filter && !filter(p)) continue;
      // Dünne Böden lassen sich mit der Treppe leichter treffen
      const bx = floorPad && p.def.shape === 'floor' ? padBox.copy(p.box).expandByVector(padV.set(0, floorPad, 0)) : p.box;
      if (ray.intersectBox(bx, hit)) {
        const d = hit.distanceTo(origin);
        if (d < bestD) { bestD = d; best = { piece: p, point: hit.clone(), dist: d, box: bx.clone() }; }
      }
    }
    return best;
  }

  // Kernzone der gewählten Karte; der Kern darf nicht im Fluss stehen
  const inCoreZone = b => {
    const Z = MAP.coreZone;
    return b.min.x >= Z.x0 && b.max.x <= Z.x1 && b.min.z >= Z.z0 && b.max.z <= Z.z1 && riverDist((b.min.x + b.max.x) / 2, (b.min.z + b.max.z) / 2) > MAP.riverWidth / 2 + 3;
  };

  // afford(def) -> '' wenn bezahlbar, sonst der Grund
  function update(camera, afford, playerBox, active) {
    const def = st.palette[st.index];
    hideAll();
    st.place = null;
    if (!active) return;
    const origin = camera.position, dir = new THREE.Vector3();
    camera.getWorldDirection(dir);

    const ph = pickPiece(origin, dir, MAP.buildReach, p => p.owner !== 'enemy', def.shape === 'stairs' ? 0.35 : 0);
    const gd = rayGround(origin, dir, MAP.buildReach);
    st.lookPiece = ph?.piece || null;

    let x, y, z, rot = def.machine ? (Math.round(st.rot / 90) * 90) % 360 : st.rot;
    const autoRot = n => (n.x > 0 ? 90 : n.x < 0 ? 270 : n.z > 0 ? 0 : 180);   // Treppe/Leiter zeigt zur Wand
    if (ph && ph.dist < gd) {
      const hp = ph.piece, b = hp.box, n = boxNormal(ph.box, ph.point);
      const hc = b.getCenter(new THREE.Vector3()), pt = ph.point;
      const hs = b.getSize(new THREE.Vector3());
      if ((def.shape === 'ladder' || def.shape === 'stairs') && Math.abs(n.y) < 0.5) rot = autoRot(n);
      const ext = pieceBox(def, 0, 0, 0, rot, probe).max;          // halbe Breite/Tiefe des neuen Teils
      const relSnap = (axis) => hc[axis] + Math.round((pt[axis] - hc[axis]) / BUILD.grid) * BUILD.grid;
      const thinAxis = hs.x < hs.z ? 'x' : 'z';
      const sameShape = def.shape === hp.def.shape && def.size.every((v, i) => v === hp.def.size[i]);

      if (n.y > 0.5 && isBelt(def) && isBelt(hp.def)) {
        // Oben auf ein Band gezielt: am näheren Ende weiterbauen (passende Höhe)
        const f = fwdOf(hp.rot), s = (pt.x - hc.x) * f.x + (pt.z - hc.z) * f.z, sg = s >= 0 ? 1 : -1;
        const nn = { x: Math.round(f.x) * sg, z: Math.round(f.z) * sg };
        const axis = nn.x !== 0 ? 'x' : 'z', other = axis === 'x' ? 'z' : 'x';
        const c = { x: 0, z: 0 };
        c[axis] = (nn[axis] > 0 ? b.max[axis] : b.min[axis]) + nn[axis] * ext[axis]; c[other] = hc[other];
        x = c.x; z = c.z;
        y = Math.max(beltBaseY(def, rot, hp, nn), world.ground(x, z) - 0.02);
      } else if (n.y > 0.5) {
        // Oben drauf
        y = b.max.y;
        if (def.shape === 'floor' && hp.def.shape === 'wall') {
          // Boden auf einer Wand: ragt in Blickrichtung über die Wand hinaus (1. Etage)
          const other = thinAxis === 'x' ? 'z' : 'x', s = Math.sign(dir[thinAxis]) || 1;
          const c = { x: 0, z: 0 }; c[thinAxis] = hc[thinAxis] + s * ext[thinAxis]; c[other] = hc[other];
          x = c.x; z = c.z;
        } else if (sameShape) { x = hc.x; z = hc.z; rot = hp.rot; }
        else { x = snap(pt.x); z = snap(pt.z); }
      } else if (n.y < -0.5) {
        st.valid = false; st.reason = 'Nicht unter ein Teil'; return show(def, pt.x, b.min.y - def.size[1], pt.z, false);
      } else {
        // Seitlich: bündig an die getroffene Fläche
        const axis = n.x !== 0 ? 'x' : 'z', other = axis === 'x' ? 'z' : 'x', sgn = n[axis];
        const face = sgn > 0 ? b.max[axis] : b.min[axis];
        const c = { x: 0, z: 0 };
        y = b.min.y;
        if (def.shape === 'stairs' && hp.def.shape === 'floor') {
          // Treppe an eine Bodenkante: oberste Stufe endet unter dem Boden
          c[axis] = face + sgn * ext[axis]; c[other] = hc[other];
          y = Math.max(b.min.y - def.size[1], world.ground(c.x, c.z) - 0.02);
        } else if (def.shape === 'floor' && hp.def.shape === 'wall') {
          // Boden an der Wand: Oberkante der Wand, halb aufliegend (1. Etage)
          c[axis] = axis === thinAxis ? hc[axis] + sgn * ext[axis] : face + sgn * ext[axis];
          c[other] = hc[other];
          y = b.max.y;
        } else {
          c[axis] = face + sgn * ext[axis];
          if (def.shape === 'ladder') c[other] = Math.min(Math.max(relSnap(other), b.min[other] + ext[other]), b.max[other] - ext[other]);
          else if (hs[other] <= ext[other] * 2 * 1.01 || def.shape === 'stairs' || sameShape) c[other] = hc[other];
          else c[other] = relSnap(other);
          if (def.shape === 'floor' && hp.def.shape === 'floor') y = b.max.y - def.size[1];
        }
        x = c.x; z = c.z;
        if (isBelt(def)) y = Math.max(beltBaseY(def, rot, hp, { x: n.x, z: n.z }), world.ground(x, z) - 0.02);
      }
    } else if (gd < Infinity) {
      x = snap(origin.x + dir.x * gd); z = snap(origin.z + dir.z * gd);
      if (def.machine) { const m = magnet(def, origin.x + dir.x * gd, 0, origin.z + dir.z * gd, rot); if (m) { x = m.x; z = m.z; } }
      y = world.ground(x, z) - 0.02;
    } else { st.valid = false; st.reason = ''; return; }
    st.curRot = rot;

    const b = pieceBox(def, x, y, z, rot, tmpBox);
    let reason = '';
    const W2 = MAP.width / 2 - 0.3;
    const maxZ = def.inRiver || def.riverOk ? MAP.halfDepth : MAP.buildMaxZ;
    let node = null;
    if (def.nodeDist) {
      let best = def.nodeDist;
      for (const n of world.nodes) {
        if ((n.z <= 0 && !MAP.fullField) || !def.nodes.includes(n.type)) continue;
        const d = Math.hypot(n.x - x, n.z - z);
        if (d < best) { best = d; node = n; }
      }
    }
    if (b.min.z < (MAP.fullField ? -maxZ : MAP.barrierZ) || b.max.z > maxZ || b.min.x < -W2 || b.max.x > W2) reason = 'Nur auf deiner Hälfte';
    else if (b.max.y > 16) reason = 'Zu hoch';
    else if (def.unique && pieces.list.some(p => p.owner !== 'enemy' && p.def === def)) reason = `${def.name} steht schon`;
    else if (def.inRiver && riverDist(x, z) > 1.4) reason = 'Nur im Fluss';
    else if (!def.inRiver && !def.riverOk && !isBelt(def) && riverDist(x, z) < MAP.riverWidth / 2 + 0.2) reason = 'Nicht im Fluss';
    else if (def.id === 'core' && !inCoreZone(b)) reason = 'Kerngebäude nur im markierten Bereich (nicht am Rand, nicht ganz hinten)';
    else if (def.nodeDist && !node) reason = def.id === 'lumberjack' ? 'Nur direkt neben einem Baum' : 'Nur direkt neben Fels, Erz oder Schwefel';
    else if (afford(def)) reason = afford(def);
    else if (st.block?.(def, b)) reason = st.block(def, b);
    else {
      shrink.copy(b).expandByScalar(-0.03);
      if (pieces.list.some(p => p.box.intersectsBox(shrink))) reason = 'Blockiert';
      else if (world.colliders.some(c => shrink.intersectsBox(c))) reason = 'Blockiert';
      else if (playerBox().intersectsBox(shrink)) reason = 'Du stehst im Weg';
    }
    st.valid = !reason; st.reason = reason;
    st.place = { def, x, y, z, rot, node };
    show(def, x, y, z, st.valid, rot);
  }

  function show(def, x, y, z, ok, rot = st.rot) {
    const g = ghostFor(def);
    g.group.visible = true;
    g.group.position.set(x, y, z);
    g.group.rotation.y = rot * Math.PI / 180;
    for (const m of g.meshes) m.material = ok ? ghostOk : ghostBad;
  }

  function place() {
    if (!st.valid || !st.place) return null;
    const { def, x, y, z, rot, node } = st.place;
    const p = pieces.add(def, x, y, z, rot, 'me');
    if (node) p.node = node;
    return p;
  }

  function removeLooked(camera, filter = () => true) {
    const dir = new THREE.Vector3(); camera.getWorldDirection(dir);
    const ph = pickPiece(camera.position, dir, MAP.buildReach, p => p.owner !== 'enemy' && filter(p));
    if (!ph) return null;
    pieces.remove(ph.piece);
    return ph.piece;
  }

  return {
    state: st, update, place, removeLooked, pickPiece, hideAll, inCoreZone,
    select(i) { st.index = (i + st.palette.length) % st.palette.length; },
    setPalette(list) { if (st.palette !== list) { st.palette = list; st.index = 0; } },
    get def() { return st.palette[st.index]; },
    setBlock(fn) { st.block = fn; },
    rotate(sign) { const step = st.palette[st.index]?.machine ? 90 : BUILD.rotStepDeg; st.rot = (Math.round(st.rot / step) * step + sign * step + 360) % 360; },
  };
}
