import * as THREE from './three.js';
import { MAP } from './data.js';

// Ego-Steuerung mit einfacher Box-Kollision
export function createPlayer(camera, ground) {
  const p = {
    pos: new THREE.Vector3(MAP.spawn.x, ground(MAP.spawn.x, MAP.spawn.z), MAP.spawn.z),
    vel: new THREE.Vector3(),
    yaw: 0, pitch: -0.35,
    onGround: true,
    radius: 0.35, height: 1.8, eye: 1.65,
    walk: 5.2, sprint: 8.5, jump: 6.2, gravity: 20,
    climbing: false, climbT: 0, landSpeed: 0, surface: 'ground',
  };
  const keys = new Set();
  const box = new THREE.Box3();
  const fwd = new THREE.Vector3(), right = new THREE.Vector3(), wish = new THREE.Vector3();

  function look(dx, dy) {
    p.yaw -= dx * 0.0022;
    p.pitch = Math.max(-1.5, Math.min(1.5, p.pitch - dy * 0.0022));
  }

  function playerBox(x, y, z, out = box) {
    out.min.set(x - p.radius, y, z - p.radius); out.max.set(x + p.radius, y + p.height, z + p.radius);
    return out;
  }

  const overlaps = (b, c) => b.min.x < c.max.x && b.max.x > c.min.x && b.min.y < c.max.y && b.max.y > c.min.y && b.min.z < c.max.z && b.max.z > c.min.z;

  // Eine Achse bewegen und bei Kollision zurückschieben. Kleine Kanten (bis 0.5 m) steigt man hoch.
  function moveAxis(axis, d, colliders) {
    if (!d) return;
    p.pos[axis] += d;
    playerBox(p.pos.x, p.pos.y, p.pos.z);
    for (const c of colliders) {
      if (!overlaps(box, c)) continue;
      const step = c.max.y - p.pos.y;
      if ((p.onGround || p.climbT > 0) && step > 0 && step <= 0.55) {
        // Probieren, ob oben Platz ist
        playerBox(p.pos.x, c.max.y + 0.01, p.pos.z, tmp);
        if (!colliders.some(o => o !== c && overlaps(tmp, o))) { p.pos.y = c.max.y + 0.01; playerBox(p.pos.x, p.pos.y, p.pos.z); continue; }
      }
      p.pos[axis] = d > 0 ? c.min[axis] - p.radius - 0.001 : c.max[axis] + p.radius + 0.001;
      playerBox(p.pos.x, p.pos.y, p.pos.z);
    }
  }
  const tmp = new THREE.Box3();

  const near = new THREE.Box3(), toL = new THREE.Vector3();
  function update(dt, colliders, minZ, climbables = []) {
    fwd.set(-Math.sin(p.yaw), 0, -Math.cos(p.yaw));
    right.set(-fwd.z, 0, fwd.x);
    wish.set(0, 0, 0);
    if (keys.has('KeyW')) wish.add(fwd);
    if (keys.has('KeyS')) wish.sub(fwd);
    if (keys.has('KeyD')) wish.add(right);
    if (keys.has('KeyA')) wish.sub(right);
    const speed = keys.has('ShiftLeft') || keys.has('ShiftRight') ? p.sprint : p.walk;
    if (wish.lengthSq() > 0) wish.normalize().multiplyScalar(speed);
    const accel = p.onGround ? 14 : 4;
    p.vel.x += (wish.x - p.vel.x) * Math.min(accel * dt, 1);
    p.vel.z += (wish.z - p.vel.z) * Math.min(accel * dt, 1);
    // Leitern: nah dran + darauf zuschauen + W = hoch, S = runter, Leertaste = abspringen
    playerBox(p.pos.x, p.pos.y, p.pos.z, near).expandByVector(toL.set(0.3, 0, 0.3));
    const ladder = climbables.find(c => near.intersectsBox(c) && p.pos.y < c.max.y - 0.05);
    p.climbing = false;
    if (ladder && !keys.has('Space')) {
      toL.set((ladder.min.x + ladder.max.x) / 2 - p.pos.x, 0, (ladder.min.z + ladder.max.z) / 2 - p.pos.z).normalize();
      const facing = fwd.dot(toL) > 0.2;
      if (keys.has('KeyW') && facing) { p.vel.y = 3.4; p.climbing = true; }
      else if (keys.has('KeyS') && !p.onGround) { p.vel.y = -3.4; p.climbing = true; }
      else if (!p.onGround) { p.vel.y = 0; p.climbing = true; }
      if (p.climbing) { p.climbT = 0.35; p.vel.x *= 0.5; p.vel.z *= 0.5; }
    }
    p.climbT = Math.max(0, p.climbT - dt);
    if (keys.has('Space') && (p.onGround || p.climbing)) { p.vel.y = p.jump; p.onGround = false; p.climbing = false; }
    if (!p.climbing) p.vel.y -= p.gravity * dt;

    moveAxis('x', p.vel.x * dt, colliders);
    moveAxis('z', p.vel.z * dt, colliders);

    // Senkrecht: Boden oder Oberseite eines Teils
    p.pos.y += p.vel.y * dt;
    let floor = ground(p.pos.x, p.pos.z), floorC = null;
    playerBox(p.pos.x, p.pos.y, p.pos.z);
    for (const c of colliders) {
      if (!overlaps(box, c)) continue;
      if (p.vel.y <= 0 && p.pos.y >= c.max.y - 0.6) { if (c.max.y > floor) { floor = c.max.y; floorC = c; } }
      else if (p.vel.y > 0) { p.pos.y = c.min.y - p.height - 0.001; p.vel.y = 0; }
    }
    // Wenn man knapp über etwas steht, zählt es auch als Untergrund (für Schritt-Geräusche)
    if (!floorC) {
      playerBox(p.pos.x, p.pos.y - 0.06, p.pos.z, tmp);
      floorC = colliders.find(c => overlaps(tmp, c) && c.max.y <= p.pos.y + 0.01) || null;
    }
    const wasOnGround = p.onGround;
    p.landSpeed = 0;
    if (p.pos.y <= floor) { if (!wasOnGround) p.landSpeed = -p.vel.y; p.pos.y = floor; p.vel.y = 0; p.onGround = true; }
    else p.onGround = p.pos.y - floor < 0.05;
    p.surface = floorC ? (floorC.def?.material || floorC.owner?.def?.material || 'stone') : 'ground';

    // Grenzen der eigenen Hälfte
    const W2 = MAP.width / 2 - 0.4;
    p.pos.x = Math.max(-W2, Math.min(W2, p.pos.x));
    p.pos.z = Math.max(minZ + p.radius, Math.min(MAP.halfDepth - 0.4, p.pos.z));

    camera.position.set(p.pos.x, p.pos.y + p.eye, p.pos.z);
    camera.rotation.set(p.pitch, p.yaw, 0, 'YXZ');
  }

  return { state: p, keys, look, update, playerBox: () => playerBox(p.pos.x, p.pos.y, p.pos.z, new THREE.Box3()) };
}
