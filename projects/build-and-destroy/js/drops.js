import * as THREE from './three.js';
import { ITEMS, INVENTORY } from './data.js';
import { restHeight } from './items.js';
import { newId } from './ids.js';

// Items, die auf dem Boden liegen: fallen, bleiben liegen, werden aufgesammelt.
// Landen sie auf einem Laufband oder einer Maschine, die das Item annimmt, wandern sie dort hinein.
export function createDrops(world, pieces, renderer) {
  const list = [];
  const MAX = 500;
  let nextId = 1;
  let accept = () => false;           // wird von den Maschinen gesetzt
  // Online im Team geteilt: spawn = neu, count = Anzahl geändert (0 = weg)
  const hooks = { spawn: null, count: null };
  let seq = 0;
  const setCount = (d, n) => { d.count = n; hooks.count?.(d); };
  const _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0);

  function spawn(type, count, pos, vel = null, noPick = 0.6, id = null) {
    if (count <= 0) return null;
    const d = { id: id || newId('d', nextId++), seed: seq++, type, count, pos: pos.clone(), vel: vel ? vel.clone() : new THREE.Vector3((Math.random() - 0.5) * 1.5, 2, (Math.random() - 0.5) * 1.5), rest: false, noPick, retry: 0, on: null, age: 0 };
    list.push(d);
    if (!id) hooks.spawn?.(d);
    if (list.length > MAX) setCount(list.shift(), 0);
    return d;
  }
  const byId = id => list.find(d => d.id === id);
  // Von außen (Mitspieler): Anzahl setzen, 0 = entfernen
  function setRemote(id, n) {
    const i = list.findIndex(d => d.id === id);
    if (i < 0) return;
    if (n <= 0) list.splice(i, 1); else list[i].count = n;
  }

  // Wie hoch ist der Untergrund an dieser Stelle (Boden oder Oberseite eines Teils)?
  function floorAt(x, y, z) {
    let f = world.ground(x, z), on = null;
    for (const p of pieces.list) {
      for (const c of p.colliders.length ? p.colliders : [p.box]) {
        if (x < c.min.x || x > c.max.x || z < c.min.z || z > c.max.z) continue;
        if (c.max.y <= y + 0.3 && c.max.y > f) { f = c.max.y; on = p; }
      }
    }
    return { f, on };
  }

  function update(dt, t, player, inv, onPickup) {
    const feet = player.pos;
    for (let i = list.length - 1; i >= 0; i--) {
      const d = list[i], rh = restHeight(d.type);
      d.age += dt; d.noPick -= dt;
      // Zum Spieler hinziehen, wenn Platz im Inventar ist
      const dx = feet.x - d.pos.x, dz = feet.z - d.pos.z, dy = feet.y + 0.5 - d.pos.y;
      const dist = Math.hypot(dx, dz, dy);
      if (inv && d.noPick <= 0 && dist < INVENTORY.magnetDist && inv.room(d.type) > 0) {
        if (dist < INVENTORY.pickupDist) {
          const left = inv.add(d.type, d.count);
          if (left < d.count) { onPickup(d.type, d.count - left); setCount(d, left); }
          if (d.count <= 0) { list.splice(i, 1); continue; }
        } else {
          const k = Math.min(1, dt * 6 / dist);
          d.pos.x += dx * k; d.pos.z += dz * k; d.pos.y += dy * k;
          d.rest = false; d.vel.set(0, 0, 0);
          continue;
        }
      }
      if (!d.rest) {
        d.vel.y -= 14 * dt;
        d.pos.addScaledVector(d.vel, dt);
        const { f, on } = floorAt(d.pos.x, d.pos.y - rh, d.pos.z);
        if (d.pos.y - rh <= f) {
          d.pos.y = f + rh; d.vel.set(0, 0, 0); d.rest = true; d.on = on;
        }
      }
      // Liegt auf einer Maschine / einem Band: hineinlegen, sobald Platz ist
      if (d.rest && d.on && d.on.def.machine) {
        d.retry -= dt;
        if (d.retry <= 0) {
          d.retry = 0.25;
          if (!pieces.list.includes(d.on)) { d.rest = false; d.on = null; }
          else if (accept(d.on, d.type)) { setCount(d, d.count - 1); if (d.count <= 0) { list.splice(i, 1); continue; } }
        }
      }
    }
    // Gleiche Items, die dicht beieinander liegen, zu einem Stapel zusammenfassen
    for (let i = 0; i < list.length; i++) {
      const a = list[i]; if (!a.rest || a.on) continue;
      for (let j = i + 1; j < list.length; j++) {
        const b = list[j];
        if (!b.rest || b.on || b.type !== a.type || a.count + b.count > ITEMS[a.type].max * 2) continue;
        if (Math.abs(a.pos.x - b.pos.x) < 0.45 && Math.abs(a.pos.z - b.pos.z) < 0.45 && Math.abs(a.pos.y - b.pos.y) < 0.3) { setCount(a, a.count + b.count); setCount(b, 0); list.splice(j, 1); j--; }
      }
    }
  }

  // Zum Zeichnen: liegende Items drehen sich leicht und schweben ein bisschen
  function draw(t) {
    for (const d of list) {
      _q.setFromAxisAngle(_up, t * 0.8 + d.seed);
      _p.copy(d.pos); if (d.rest) _p.y += Math.sin(t * 2 + d.seed) * 0.03 + 0.03;
      renderer.push(d.type, _p, _q, 1);
      if (d.count > 1) { _p.x += 0.12; _p.z += 0.08; renderer.push(d.type, _p, _q, 0.9); }
      if (d.count > 4) { _p.x -= 0.22; _p.z += 0.04; renderer.push(d.type, _p, _q, 0.85); }
    }
  }

  // Wie viele Items einer Sorte liegen in der Nähe (damit Maschinen nicht endlos stapeln)
  const near = (type, pos, r) => list.reduce((s, d) => s + (d.type === type && d.pos.distanceTo(pos) < r ? d.count : 0), 0);

  return { list, hooks, spawn, byId, setRemote, update, draw, near, setAccept(fn) { accept = fn; }, clear() { list.length = 0; } };
}
