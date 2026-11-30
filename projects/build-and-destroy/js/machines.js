import * as THREE from './three.js';
import { CATAPULT_AMMO, THROW } from './data.js';

// Laufzeit der Spielbauten: Strom, Förderbänder, Miner, Compactor, Katapult
export function createMachines(scene, world, pieces, combat, audio, drops, renderer) {
  const _c = new THREE.Vector3(), _f = new THREE.Vector3(), _p = new THREE.Vector3(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(1, 1, 1);
  const tmpBox = new THREE.Box3();

  const state = p => (p.m ??= { buffer: { stone: 0, iron: 0, ball: 0 }, t: 0, ammo: { stone: 0, ball: 0 }, mode: 'near', reload: 1, anim: 0, items: [], powered: false, yaw: null, target: null, retarget: 0 });
  const center = (p, out = _c) => p.box.getCenter(out);
  const fwd = (p, out = _f) => { const r = p.rot * Math.PI / 180; return out.set(-Math.sin(r), 0, -Math.cos(r)); };
  const mine = () => pieces.list.filter(p => p.owner === 'me' && p.def.machine);

  // Was steht direkt vor dem Ausgang eines Teils?
  function frontTarget(p) {
    center(p, _p); fwd(p);
    _p.addScaledVector(_f, p.def.size[2] / 2 + 0.3); _p.y = p.box.min.y + 0.2;
    for (const q of pieces.list) {
      if (q === p || q.owner !== 'me' || !q.def.machine) continue;
      if (tmpBox.copy(q.box).expandByScalar(0.3).containsPoint(_p)) return q;
    }
    return null;
  }
  function accepts(q, type) {
    const m = state(q), d = q.def;
    if (d.id === 'belt') return m.items.length < 2 && (!m.items.length || m.items[m.items.length - 1].t > 0.5);
    if (d.id === 'compactor') return type === 'stone' && m.buffer.stone < d.bufferCap;
    if (d.id === 'catapult') return (type === 'stone' || type === 'ball') && m.ammo.stone + m.ammo.ball < d.ammoCap;
    return false;
  }
  function insert(q, type) {
    const m = state(q), d = q.def;
    if (d.id === 'belt') m.items.push({ type, t: 0 });
    else if (d.id === 'compactor') m.buffer.stone++;
    else if (d.id === 'catapult') m.ammo[type]++;
  }
  // Ausgabe nach vorne: in die nächste Maschine/aufs Band, sonst auf den Boden (wenn dort noch Platz ist)
  function frontPoint(p, out) {
    center(p, out); fwd(p, _f);
    out.addScaledVector(_f, p.def.size[2] / 2 + 0.35); out.y = p.box.min.y + 0.5;
    return out;
  }
  function output(p, type) {
    const q = frontTarget(p);
    if (q) { if (accepts(q, type)) { insert(q, type); return true; } return false; }
    const at = frontPoint(p, new THREE.Vector3());
    if (drops.near(type, at, 2) >= 24) return false;
    drops.spawn(type, 1, at, fwd(p, new THREE.Vector3()).multiplyScalar(1.2).setY(0.6), 0.3);
    return true;
  }
  drops.setAccept((q, type) => (accepts(q, type) ? (insert(q, type), true) : false));

  // Ziel fürs Katapult: nächstes gegnerisches Bauteil in Reichweite oder das mit den meisten HP
  function findTarget(p, mode) {
    const c = center(p, new THREE.Vector3()), [r0, r1] = p.def.range;
    let best = null, bestScore = -Infinity;
    for (const q of pieces.list) {
      if (q.owner !== 'enemy') continue;
      const qc = q.box.getCenter(_p), d = Math.hypot(qc.x - c.x, qc.z - c.z);
      if (d < r0 || d > r1) continue;
      const score = mode === 'hp' ? q.hp * 1000 - d : -d;
      if (score > bestScore) { bestScore = score; best = q; }
    }
    return best;
  }

  function fire(p, target) {
    const m = state(p), d = p.def;
    const kind = m.ammo.ball >= CATAPULT_AMMO.ball.use ? 'ball' : m.ammo.stone >= CATAPULT_AMMO.stone.use ? 'stone' : null;
    if (!kind) return false;
    const ammo = CATAPULT_AMMO[kind];
    m.ammo[kind] -= ammo.use;
    const c = center(p, new THREE.Vector3()), tc = target.box.getCenter(new THREE.Vector3());
    const start = new THREE.Vector3(c.x, p.box.min.y + 2.8, c.z);
    const h = new THREE.Vector3(tc.x - start.x, 0, tc.z - start.z);
    const dx = h.length(); h.normalize();
    start.addScaledVector(h, 0.4);
    let th = d.angleDeg * Math.PI / 180, dy = tc.y - start.y;
    let denom = 2 * Math.cos(th) ** 2 * (dx * Math.tan(th) - dy);
    if (denom <= 0) { th = 1.2; denom = 2 * Math.cos(th) ** 2 * (dx * Math.tan(th) - dy); }
    const v = Math.sqrt(THROW.gravity * dx * dx / denom) * (1 + (Math.random() - 0.5) * 0.04);
    const yawJ = (Math.random() - 0.5) * 0.02;
    h.applyAxisAngle(new THREE.Vector3(0, 1, 0), yawJ);
    const vel = h.multiplyScalar(v * Math.cos(th)); vel.y = v * Math.sin(th);
    combat.spawn(ammo.projectile, start, vel, ammo.damage, p);
    audio.catapultFire(c);
    m.anim = 1; m.reload = d.reload;
    return true;
  }

  const angDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

  function update(dt, t, operating) {
    const list = mine();
    const gens = list.filter(p => p.def.power);
    for (const p of list) {
      const m = state(p), d = p.def, ud = p.group.userData;
      if (d.needsPower || d.id === 'catapult') {
        const c = center(p, new THREE.Vector3());
        m.powered = gens.some(g => { const gc = g.box.getCenter(_p); return Math.hypot(gc.x - c.x, gc.z - c.z) <= g.def.power; });
      }
      switch (d.id) {
        case 'windmill': ud.rotor.rotation.z += dt * 1.7; break;
        case 'waterwheel': ud.wheel.rotation.x -= dt * 1.1; break;
        case 'miner': {
          const type = p.node?.type === 'iron' ? 'iron' : 'stone';
          if (m.buffer[type] > 0 && output(p, type)) m.buffer[type]--;
          const working = m.powered && m.buffer[type] === 0;
          if (working) {
            m.t += dt;
            ud.drill.rotation.y += dt * 14;
            ud.drill.position.y = 0.75 + Math.sin(t * 22) * 0.04;
            if (m.t >= d.rate) { m.t = 0; if (!output(p, type)) m.buffer[type]++; audio.minerTick(center(p, new THREE.Vector3())); }
          }
          ud.lamp?.material.emissive?.set(working ? 0x22cc55 : m.powered ? 0xcc8800 : 0x000000);
          break;
        }
        case 'compactor': {
          if (m.buffer.ball > 0 && output(p, 'ball')) m.buffer.ball--;
          const working = m.powered && m.buffer.stone >= d.stonesPerBall && m.buffer.ball === 0;
          if (working) {
            m.t += dt;
            const k = m.t / d.rate;
            ud.press.position.y = 1.35 - 0.6 * Math.max(0, Math.sin(Math.min(k, 1) * Math.PI));
            if (m.t >= d.rate) {
              m.t = 0; m.buffer.stone -= d.stonesPerBall;
              if (!output(p, 'ball')) m.buffer.ball++;
              audio.press(center(p, new THREE.Vector3()));
            }
          } else ud.press.position.y = 1.35;
          ud.lamp?.material.emissive?.set(working ? 0x22cc55 : m.powered ? 0xcc8800 : 0x000000);
          break;
        }
        case 'belt': {
          const its = m.items;
          for (let i = 0; i < its.length; i++) {
            const limit = i === 0 ? 1 : its[i - 1].t - 0.5;
            its[i].t = Math.min(its[i].t + d.speed * dt, limit);
          }
          if (its.length && its[0].t >= 1 && output(p, its[0].type)) its.shift();   // weitergeben oder vorne herunterfallen
          break;
        }
        case 'catapult': {
          const active = m.powered || operating === p;
          m.retarget -= dt;
          if (m.retarget <= 0 || (m.target && !pieces.list.includes(m.target))) { m.target = findTarget(p, m.mode); m.retarget = 0.5; }
          const groupYaw = p.rot * Math.PI / 180;
          if (m.target) {
            const c = center(p, new THREE.Vector3()), tc = m.target.box.getCenter(_p);
            const want = Math.atan2(-(tc.x - c.x), -(tc.z - c.z)) - groupYaw;
            m.yaw = m.yaw ?? ud.turret.rotation.y;
            m.yaw += angDiff(want, m.yaw) * Math.min(1, dt * 3);
            ud.turret.rotation.y = m.yaw;
          }
          if (active) m.reload -= dt;
          if (active && m.reload <= 0 && m.target && Math.abs(angDiff(ud.turret.rotation.y, Math.atan2(-(m.target.box.getCenter(_p).x - center(p).x), -(m.target.box.getCenter(_p).z - center(p).z)) - groupYaw)) < 0.08) {
            if (!fire(p, m.target)) m.reload = 0.5;
          }
          // Wurfarm: schnell hoch, langsam zurück
          m.anim = Math.max(0, m.anim - dt * 0.9);
          const swing = m.anim > 0.82 ? (1 - m.anim) / 0.18 : m.anim / 0.82;
          ud.arm.rotation.x = -1.75 * swing;
          break;
        }
      }
    }
  }

  // Bandgegenstände an den Item-Renderer geben
  function draw(t) {
    for (const p of pieces.list) {
      if (p.owner !== 'me' || p.def.id !== 'belt') continue;
      const m = state(p);
      center(p, _c); fwd(p, _f);
      m.items.forEach((it, i) => {
        _p.copy(_c).addScaledVector(_f, it.t - 0.5); _p.y = p.box.min.y + 0.4;
        _q.setFromAxisAngle(_s.set(0, 1, 0), p.rot * Math.PI / 180 + i);
        renderer.push(it.type, _p, _q, 1);
      });
    }
  }

  // F an einer Maschine: Compactor mit Steinen füllen, Katapult laden
  function interact(p, inv) {
    const m = state(p), d = p.def;
    if (d.id === 'compactor') {
      const n = inv.take('stone', d.bufferCap - m.buffer.stone);
      m.buffer.stone += n;
      return n ? `${n} Steine eingefüllt` : (m.buffer.stone >= d.bufferCap ? 'Compactor ist voll' : 'Keine Steine im Inventar');
    }
    if (d.id === 'catapult') {
      let room = d.ammoCap - m.ammo.stone - m.ammo.ball;
      const balls = inv.take('ball', room); m.ammo.ball += balls; room -= balls;
      const stones = inv.take('stone', room); m.ammo.stone += stones;
      return balls + stones ? `Geladen: ${balls} Kugeln, ${stones} Steine` : (room <= 0 ? 'Katapult ist voll' : 'Keine Steine oder Kugeln im Inventar');
    }
    if (d.id === 'miner') return 'Der Miner gibt vorne aus (Laufband oder Boden)';
    return null;
  }

  function toggleMode(p) { const m = state(p); m.mode = m.mode === 'near' ? 'hp' : 'near'; m.retarget = 0; return m.mode; }

  function status(p) {
    const m = state(p), d = p.def;
    const pw = m.powered ? 'mit Strom' : 'ohne Strom';
    switch (d.id) {
      case 'catapult': return `Katapult · ${m.ammo.ball} Kugeln, ${m.ammo.stone} Steine · ${m.powered ? 'läuft mit Strom' : 'F halten = bedienen'} · Ziel: ${m.mode === 'near' ? 'nächstes' : 'meiste HP'} (T) · F tippen = laden`;
      case 'miner': return `Stein-Miner · baut ${p.node?.type === 'iron' ? 'Eisen' : 'Stein'} ab · ${pw}${m.buffer.stone + m.buffer.iron ? ' · Ausgang voll' : ''}`;
      case 'compactor': return `Compactor · ${m.buffer.stone} Steine drin · ${pw} · F = Steine einfüllen`;
      case 'belt': return `Laufband · ${m.items.length} Teile`;
      case 'windmill': return `Windrad · versorgt Maschinen im Umkreis von ${d.power} m`;
      case 'waterwheel': return `Wasserrad · versorgt Maschinen im Umkreis von ${d.power} m`;
    }
    return d.name;
  }

  return { update, draw, interact, toggleMode, status, state };
}
