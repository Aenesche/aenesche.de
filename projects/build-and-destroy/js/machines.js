import * as THREE from './three.js';
import { THROW, MECH, NODE_ITEM, ITEMS } from './data.js';
import { fillSlots, slotRoom, takeFirst } from './inventory.js';

// Laufzeit der Spielbauten: Mechanik-Netze, Förderbänder, Miner, Verarbeitung, Kisten, Waffen
export function createMachines(scene, world, pieces, combat, audio, drops, renderer) {
  const _c = new THREE.Vector3(), _f = new THREE.Vector3(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3();
  const tmpBox = new THREE.Box3();

  const state = p => (p.m ??= { slots: p.def.slots ? Array(p.def.slots).fill(null) : null, t: 0, speed: 0, anim: 0, items: [], in: {}, out: null, ammo: {}, store: {}, mode: 'near', reload: 1, target: null, retarget: 0, yaw: null, ratioI: 1, net: null, spin: 0 });
  const center = (p, out = _c) => p.box.getCenter(out);
  const fwd = (p, out = _f) => { const r = p.rot * Math.PI / 180; return out.set(-Math.sin(r), 0, -Math.cos(r)); };
  const mine = () => pieces.list.filter(p => p.owner === 'me' && p.def.machine);
  const sum = o => Object.values(o).reduce((a, b) => a + b, 0);
  const ratioOf = p => MECH.gearRatios[state(p).ratioI];

  // ---------- Mechanik: Netze aus verbundenen Teilen ----------
  let graphVersion = -1, adj = new Map(), solveT = 0;
  function rebuildGraph() {
    const mech = pieces.list.filter(p => p.owner === 'me' && p.def.mech);
    adj = new Map(mech.map(p => [p, []]));
    for (let i = 0; i < mech.length; i++) {
      tmpBox.copy(mech[i].box).expandByScalar(MECH.connectDist);
      for (let j = i + 1; j < mech.length; j++) {
        const a = mech[i], b = mech[j];
        if (a.def.mech === 'consumer' && b.def.mech === 'consumer') continue;   // Maschinen geben keine Kraft weiter
        if (tmpBox.intersectsBox(b.box)) { adj.get(a).push(b); adj.get(b).push(a); }
      }
    }
    graphVersion = pieces.version;
  }
  const transmits = p => p.def.mech !== 'consumer';

  function solve() {
    if (graphVersion !== pieces.version) rebuildGraph();
    const seen = new Set();
    for (const start of adj.keys()) {
      if (seen.has(start)) continue;
      // Zusammenhängendes Netz einsammeln
      const comp = [], stack = [start]; seen.add(start);
      while (stack.length) {
        const u = stack.pop(); comp.push(u);
        for (const v of adj.get(u)) if (!seen.has(v) && (transmits(u) || transmits(v))) { seen.add(v); stack.push(v); }
      }
      const capacity = comp.reduce((s, p) => s + (p.def.mech === 'source' ? p.def.capacity : 0), 0);
      // Tempo von den Quellen aus verteilen (Getriebe ändern es)
      const speed = new Map(), queue = [];
      for (const p of comp) if (p.def.mech === 'source') { speed.set(p, 1); queue.push(p); }
      while (queue.length) {
        const u = queue.shift(), su = speed.get(u);
        if (!transmits(u)) continue;
        for (const v of adj.get(u)) {
          if (speed.has(v)) continue;
          let sv = su;
          if (u.def.mech === 'gearbox' && state(u).from !== v) sv = su * ratioOf(u);
          if (v.def.mech === 'gearbox') state(v).from = u;
          speed.set(v, sv); queue.push(v);
        }
      }
      const demand = comp.reduce((s, p) => s + (p.def.mech === 'consumer' ? p.def.stress * (speed.get(p) || 0) : 0), 0);
      const net = { capacity, demand, overloaded: demand > capacity + 1e-6 };
      for (const p of comp) {
        const m = state(p);
        m.speed = net.overloaded ? 0 : (speed.get(p) || 0);
        m.net = net;
      }
    }
  }

  // Alle Teile im selben Netz wie p (zum Hervorheben)
  function networkOf(p) {
    if (graphVersion !== pieces.version) rebuildGraph();
    if (!adj.has(p)) return [];
    const seen = new Set([p]), stack = [p];
    while (stack.length) {
      const u = stack.pop();
      for (const v of adj.get(u)) if (!seen.has(v) && (transmits(u) || transmits(v))) { seen.add(v); stack.push(v); }
    }
    return [...seen];
  }
  // Vorschau beim Bauen: womit würde das neue Teil verbunden, wie sähe das Netz danach aus?
  const NAMES_SHORT = p => p.def.name;
  function preview(def, box) {
    if (!def.mech) return null;
    if (graphVersion !== pieces.version) rebuildGraph();
    tmpBox.copy(box).expandByScalar(MECH.connectDist);
    const links = [...adj.keys()].filter(q => tmpBox.intersectsBox(q.box) && !(def.mech === 'consumer' && q.def.mech === 'consumer'));
    if (!links.length) return { links, ok: false, text: def.mech === 'consumer' ? 'keine Verbindung - an Welle, Getriebe oder Kraftquelle stellen' : 'noch keine Verbindung' };
    const nets = new Set(links.map(q => state(q).net).filter(Boolean));
    let cap = 0, dem = 0;
    for (const n of nets) { cap += n.capacity; dem += n.demand; }
    if (def.mech === 'source') cap += def.capacity;
    if (def.mech === 'consumer') {
      const sp = Math.max(...links.map(q => (q.def.mech === 'gearbox' ? (state(q).speed || 1) * ratioOf(q) : state(q).speed || 1)));
      dem += def.stress * sp;
    }
    const names = [...new Set(links.map(NAMES_SHORT))].join(', ');
    const over = dem > cap + 1e-6;
    return { links, ok: !over && cap > 0, text: `verbindet mit ${names} · Netz danach ${fmt(dem)}/${fmt(cap)} Kraft${over ? ' - ÜBERLAST' : cap === 0 ? ' - noch keine Kraftquelle' : ''}` };
  }

  // ---------- Items weitergeben ----------
  // side: 0 = vorne, 1 = links, 2 = rechts (Splitter). Ausgang liegt auf Höhe outH (Steigband oben).
  const _d = new THREE.Vector3(), _fq = new THREE.Vector3();
  function sideDir(p, side, out = _d) {
    fwd(p, out);
    if (side === 1) out.set(out.z, 0, -out.x); else if (side === 2) out.set(-out.z, 0, out.x);
    return out;
  }
  function frontTarget(p, side = 0) {
    const dir = sideDir(p, side);
    center(p, _p);
    _p.addScaledVector(dir, (side ? p.def.size[0] : p.def.size[2]) / 2 + 0.3); _p.y = p.box.min.y + (p.def.outH || 0) + 0.2;
    for (const q of pieces.list) {
      if (q === p || q.owner !== 'me' || !q.def.machine || !['belt', 'chest', 'processor', 'weapon'].includes(q.def.kind)) continue;
      if (!tmpBox.copy(q.box).expandByScalar(0.3).containsPoint(_p)) continue;
      if (q.def.kind === 'belt' && fwd(q, _fq).dot(dir) < -0.5) continue;   // Band läuft auf uns zu: nicht zurückschieben
      return q;
    }
    return null;
  }
  function backTarget(p) {
    center(p, _p); fwd(p);
    _p.addScaledVector(_f, -(p.def.size[2] / 2 + 0.3)); _p.y = p.box.min.y + (p.def.inH || 0) + 0.2;
    for (const q of pieces.list) {
      if (q === p || q.owner !== 'me' || q.def.kind !== 'chest') continue;
      if (tmpBox.copy(q.box).expandByScalar(0.3).containsPoint(_p)) return q;
    }
    return null;
  }
  function accepts(q, type) {
    const m = state(q), d = q.def;
    switch (d.kind) {
      case 'belt': return m.items.length < Math.round(1 / d.gap) && (!m.items.length || m.items[m.items.length - 1].t > d.gap);
      case 'chest': return slotRoom(m.slots, type) > 0;
      case 'processor': return d.recipes.some(r => type in r.in) && (m.in[type] || 0) < d.cap;
      case 'weapon': return type in d.ammo && sum(m.ammo) < d.ammoCap;
    }
    return false;
  }
  function insert(q, type) {
    const m = state(q), d = q.def;
    if (d.kind === 'belt') m.items.push({ type, t: 0 });
    else if (d.kind === 'chest') fillSlots(m.slots, type, 1);
    else if (d.kind === 'processor') m.in[type] = (m.in[type] || 0) + 1;
    else if (d.kind === 'weapon') m.ammo[type] = (m.ammo[type] || 0) + 1;
  }
  // Ausgabe nach vorne: in die nächste Maschine/aufs Band, sonst auf den Boden (wenn dort noch Platz ist)
  function output(p, type) {
    if (p.def.split) {
      // Splitter: reihum vorne/links/rechts, nur Seiten mit Abnehmer zählen
      const m = state(p), order = [0, 1, 2].map(k => (k + (m.rr || 0)) % 3);
      let any = false;
      for (const side of order) {
        const q = frontTarget(p, side);
        if (!q) continue;
        any = true;
        if (accepts(q, type)) { insert(q, type); m.rr = side + 1; return true; }
      }
      if (any) return false;
    } else {
      const q = frontTarget(p);
      if (q) { if (accepts(q, type)) { insert(q, type); return true; } return false; }
    }
    center(p, _p); fwd(p, _f);
    const at = _p.clone().addScaledVector(_f, p.def.size[2] / 2 + 0.35); at.y = p.box.min.y + (p.def.outH || 0) + 0.5;
    if (drops.near(type, at, 2) >= 24) return false;
    drops.spawn(type, 1, at, _f.clone().multiplyScalar(1.2).setY(0.6), 0.3);
    return true;
  }
  drops.setAccept((q, type) => (q.owner === 'me' && accepts(q, type) ? (insert(q, type), true) : false));

  // ---------- Waffen ----------
  // Abschuss-Geschwindigkeit zum Ziel: Bogen mit festem Winkel oder flach mit fester Geschwindigkeit
  function aimVelocity(d, start, tc, jitter = true) {
    const h = new THREE.Vector3(tc.x - start.x, 0, tc.z - start.z), dx = h.length(), dy = tc.y - start.y, g = THROW.gravity;
    h.normalize();
    let th, v;
    if (d.aim === 'flat') {
      v = d.speed;
      const disc = v ** 4 - g * (g * dx * dx + 2 * dy * v * v);
      if (disc < 0) return null;
      th = Math.atan((v * v - Math.sqrt(disc)) / (g * dx));
    } else {
      th = d.angleDeg * Math.PI / 180;
      let den = 2 * Math.cos(th) ** 2 * (dx * Math.tan(th) - dy);
      if (den <= 0) { th = 1.2; den = 2 * Math.cos(th) ** 2 * (dx * Math.tan(th) - dy); }
      v = Math.sqrt(g * dx * dx / den);
    }
    if (jitter) {
      v *= 1 + (Math.random() - 0.5) * (d.aim === 'flat' ? 0.01 : 0.04);
      h.applyAxisAngle(new THREE.Vector3(0, 1, 0), (Math.random() - 0.5) * 0.02);
    }
    const vel = h.multiplyScalar(v * Math.cos(th)); vel.y = v * Math.sin(th);
    return vel;
  }
  const launchPoint = p => { const c = center(p, new THREE.Vector3()); return new THREE.Vector3(c.x, p.box.min.y + p.def.launchY, c.z); };

  // Was eine Maschine vom Ziel "sieht": Attrappen geben sich als Kern aus
  const seenHp = q => (q.def.decoy ? Math.round(q.def.decoy.hp * q.hp / q.maxHp) : q.hp);
  function findTarget(p, mode) {
    const c = center(p, new THREE.Vector3()), [r0, r1] = p.def.range, start = launchPoint(p);
    if (combat.inSmoke(c)) return null;                 // im Rauch sieht die Maschine nichts
    let best = null, bestScore = -Infinity;
    const list = api.targets ? api.targets() : pieces.list;     // TD: Gegner-Figuren statt Bauteile
    for (const q of list) {
      if (q.owner !== 'enemy' && !q.mob) continue;
      const qc = q.box.getCenter(new THREE.Vector3()), d = Math.hypot(qc.x - c.x, qc.z - c.z);
      if (d < r0 || d > r1) continue;
      if (combat.inSmoke(qc)) continue;                  // Ziel im Rauch: unsichtbar
      if (p.def.aim === 'flat' && !aimVelocity(p.def, start, qc, false)) continue;
      const score = mode === 'hp' ? seenHp(q) * 1000 - d : -d;
      if (score > bestScore) { bestScore = score; best = q; }
    }
    return best;
  }

  function fire(p, target) {
    const m = state(p), d = p.def;
    const kind = Object.keys(d.ammo).find(k => (m.ammo[k] || 0) >= d.ammo[k].use);
    if (!kind) return false;
    const ammo = d.ammo[kind];
    const start = launchPoint(p), tc = target.box.getCenter(new THREE.Vector3());
    // Laufende Ziele: dorthin zielen, wo sie bei der Landung ungefähr sind
    if (target.vel) for (let k = 0; k < 2; k++) {
      const v0 = aimVelocity(d, start, tc, false); if (!v0) break;
      const hv = Math.hypot(v0.x, v0.z) || 1, tf = Math.hypot(tc.x - start.x, tc.z - start.z) / hv;
      tc.copy(target.box.getCenter(new THREE.Vector3())).addScaledVector(target.vel, tf);
    }
    const vel = aimVelocity(d, start, tc);
    if (!vel) return false;
    m.ammo[kind] -= ammo.use;
    combat.spawn(ammo.projectile, start, vel, ammo.damage, p);
    if (d.id === 'ballista') audio.ballista(start); else audio.catapultFire(start);
    m.anim = 1; m.reload = d.reload;
    return true;
  }

  const angDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
  const ARM = { catapult: [0, -1.75], trebuchet: [0.85, -1.9] };

  // ---------- Pro Bild ----------
  // operating = Liste der Maschinen, die gerade jemand von Hand bedient (ich oder Mitspieler)
  function update(dt, t, operatingList) {
    const ops = operatingList || [];
    solveT -= dt;
    if (solveT <= 0 || graphVersion !== pieces.version) { solveT = 0.25; solve(); }
    for (const p of mine()) {
      const m = state(p), d = p.def, ud = p.group.userData, sp = m.speed;
      m.spin += dt * sp * 3;
      switch (d.kind) {
        case 'source':
          if (ud.rotor) ud.rotor.rotation.z = m.spin * 0.6;
          if (ud.wheel) ud.wheel.rotation.x = -m.spin * 0.4;
          break;
        case 'shaft': ud.spin.rotation.z = m.spin * 2; break;
        case 'gearbox': {
          const inS = m.from && pieces.list.includes(m.from) ? state(m.from).speed : sp;
          m.gA = (m.gA || 0) + dt * inS * 4; m.gB = (m.gB || 0) - dt * sp * 6;
          ud.gearA.rotation.z = m.gA; ud.gearB.rotation.z = m.gB;
          break;
        }
        case 'miner': {
          if (m.out && output(p, m.out)) m.out = null;
          const working = sp > 0 && !m.out && p.node;
          if (working) {
            m.t += dt * sp;
            if (ud.drill) { ud.drill.rotation.y += dt * 14 * sp; ud.drill.position.y = 0.75 + Math.sin(t * 22) * 0.04; }
            if (ud.saw) ud.saw.rotation.x -= dt * 12 * sp;
            if (m.t >= d.time) {
              m.t = 0;
              const type = NODE_ITEM[p.node.type];
              if (!output(p, type)) m.out = type;
              audio.minerTick(center(p, new THREE.Vector3()));
            }
          }
          ud.lamp?.material.emissive?.set(working ? 0x22cc55 : sp > 0 ? 0xcc8800 : 0x000000);
          break;
        }
        case 'sieve': {
          // Mit Kraft automatisch, sonst solange ein Spieler F hält
          if (m.out && output(p, m.out)) m.out = null;
          const rate = sp > 0 ? sp : ops.includes(p) ? 1 : 0;
          const working = rate > 0 && !m.out;
          if (working) {
            m.t += dt * rate;
            if (ud.tray) { ud.tray.position.x = Math.sin(t * 14 * rate) * 0.06; ud.tray.rotation.z = Math.sin(t * 7 * rate) * 0.05; }
            if (m.t >= d.time) {
              m.t = 0;
              if (!output(p, 'gold')) m.out = 'gold';
              audio.pickup();
            }
          }
          ud.lamp?.material.emissive?.set(working ? 0xf2b84b : 0x000000);
          break;
        }
        case 'processor': {
          if (m.out && output(p, m.out)) m.out = null;
          // Rezept wählen (Kombinierer kann mehrere): das laufende behalten, sonst das erste, für das alles da ist
          const has = r => Object.entries(r.in).every(([k, v]) => (m.in[k] || 0) >= v);
          if (!m.cur || !has(m.cur)) { m.cur = d.recipes.find(has) || null; if (!m.cur) m.t = 0; }
          const r = m.cur || d.recipes[0];
          const ready = !!m.cur;
          // Ohne Kraft: manche (Ofen) gehen auch langsam von Hand, solange jemand F hält
          const rate = sp > 0 ? sp : d.manualRate && ops.includes(p) ? d.manualRate : 0;
          const working = rate > 0 && !m.out && ready;
          if (working) {
            m.t += dt * rate;
            const k = Math.min(m.t / r.time, 1);
            if (ud.press) {
              if (d.id === 'furnace') ud.press.scale.z = 1 - 0.4 * Math.abs(Math.sin(t * 4 * Math.max(rate, 0.6)));
              else ud.press.position.y = (d.id === 'combiner' ? 1.45 : 1.35) - 0.5 * Math.sin(k * Math.PI);
            }
            if (ud.drum) ud.drum.rotation.x += dt * 5 * rate;
            if (m.t >= r.time) {
              m.t = 0;
              for (const [k2, v] of Object.entries(r.in)) m.in[k2] -= v;
              if (!output(p, r.out)) m.out = r.out;
              audio.press(center(p, new THREE.Vector3()));
            }
          }
          if (ud.fire) ud.fire.material.emissive?.set(working ? 0xff5a00 : 0x000000);
          ud.lamp?.material.emissive?.set(working ? 0x22cc55 : sp > 0 ? 0xcc8800 : 0x000000);
          break;
        }
        case 'belt': {
          const its = m.items;
          // Steht hinter dem Band eine Kiste, holt es Items heraus
          m.pullT = (m.pullT || 0) - dt;
          if (m.pullT <= 0 && accepts(p, null)) {
            m.pullT = 0.6;
            const back = backTarget(p);
            if (back && back.def.kind === 'chest') { const type = takeFirst(state(back).slots); if (type) insert(p, type); }
          }
          for (let i = 0; i < its.length; i++) its[i].t = Math.min(its[i].t + d.speed * dt, i === 0 ? 1 : its[i - 1].t - d.gap);
          if (its.length && its[0].t >= 1 && output(p, its[0].type)) its.shift();   // weitergeben oder vorne herunterfallen
          break;
        }
        case 'weapon': {
          const rate = sp > 0 ? sp : ops.includes(p) ? 1 : 0;
          m.retarget -= dt;
          if (m.retarget <= 0 || (m.target && (m.target.mob ? m.target.dead : !pieces.list.includes(m.target)))) { m.target = findTarget(p, m.mode); m.retarget = 0.5; }
          const groupYaw = p.rot * Math.PI / 180;
          let aligned = false;
          if (m.target) {
            const c = center(p, new THREE.Vector3()), tc = m.target.box.getCenter(new THREE.Vector3());
            const want = Math.atan2(-(tc.x - c.x), -(tc.z - c.z)) - groupYaw;
            m.yaw = m.yaw ?? ud.turret.rotation.y;
            m.yaw += angDiff(want, m.yaw) * Math.min(1, dt * 3);
            ud.turret.rotation.y = m.yaw;
            aligned = Math.abs(angDiff(want, m.yaw)) < 0.08;
          }
          if (rate > 0) m.reload -= dt * rate;
          if (rate > 0 && m.reload <= 0 && m.target && aligned && !fire(p, m.target)) m.reload = 0.5;
          weaponAnim(p, m, dt);
          break;
        }
      }
    }
    // Maschinen anderer (online) nur fürs Auge bewegen: Gegner pauschal, Mitspieler mit dem gemeldeten Tempo
    for (const p of pieces.list) {
      if (p.owner === 'me' || !p.def.machine) continue;
      const ud = p.group.userData, m = state(p), ally = p.owner === 'ally';
      const sp = ally ? m.speed : 0.6;
      if (ally && p.def.kind === 'belt') for (const it of m.items) it.t = Math.min(1, it.t + p.def.speed * dt);
      if (ud.rotor) ud.rotor.rotation.z += dt * 1.8 * sp;
      if (ud.wheel) ud.wheel.rotation.x -= dt * 1.2 * sp;
      if (ud.spin) ud.spin.rotation.z += dt * 6 * sp;
      if (ally && ud.drill && sp > 0) ud.drill.rotation.y += dt * 14 * sp;
      if (ally && ud.saw && sp > 0) ud.saw.rotation.x -= dt * 12 * sp;
      if (p.def.kind === 'weapon') { if (m.yaw != null) ud.turret.rotation.y = m.yaw; weaponAnim(p, m, dt); }
    }
  }
  // Animation: Wurfarm schnell hoch, langsam zurück / Ballista-Bogen federt
  function weaponAnim(p, m, dt) {
    const ud = p.group.userData, d = p.def;
    m.anim = Math.max(0, m.anim - dt * 0.9);
    const swing = m.anim > 0.82 ? (1 - m.anim) / 0.18 : m.anim / 0.82;
    if (ARM[d.id] && ud.arm) ud.arm.rotation.x = ARM[d.id][0] + (ARM[d.id][1] - ARM[d.id][0]) * swing;
    if (ud.bow) ud.bow.position.z = -0.7 + Math.max(0, m.anim - 0.7) * 0.6;
  }
  // Schuss einer gegnerischen Waffe: Turm drehen, Arm schwingen
  function remoteFire(p, vel) {
    if (p.def.kind !== 'weapon') return;
    const m = state(p);
    m.yaw = Math.atan2(-vel.x, -vel.z) - p.rot * Math.PI / 180; m.anim = 1;
    const at = launchPoint(p);
    if (p.def.id === 'ballista') audio.ballista(at); else audio.catapultFire(at);
  }

  // Bandgegenstände an den Item-Renderer geben
  function draw() {
    for (const p of pieces.list) {
      if (p.owner === 'enemy' || p.def.kind !== 'belt') continue;
      const m = state(p);
      center(p, _c); fwd(p, _f);
      const len = p.def.size[2], h0 = p.def.inH, h1 = p.def.outH;
      m.items.forEach((it, i) => {
        _p.copy(_c).addScaledVector(_f, (it.t - 0.5) * len); _p.y = p.box.min.y + 0.4 + h0 + (h1 - h0) * it.t;
        _q.setFromAxisAngle(_s.set(0, 1, 0), p.rot * Math.PI / 180 + i);
        renderer.push(it.type, _p, _q, 1);
      });
    }
  }

  // ---------- F an einer Maschine ----------
  const name = k => ITEMS[k].name;
  function interact(p, inv, give, shift) {
    const m = state(p), d = p.def, at = center(p, new THREE.Vector3());
    switch (d.kind) {
      case 'gearbox':
        m.ratioI = (m.ratioI + 1) % MECH.gearRatios.length; solveT = 0;
        return `Getriebe: ${ratioOf(p)}x`;
      case 'processor': {
        const msg = [];
        if (m.out) { give(m.out, 1, at); msg.push(`${name(m.out)} genommen`); m.out = null; }
        for (const k of new Set(d.recipes.flatMap(r => Object.keys(r.in)))) {
          const n = inv.take(k, d.cap - (m.in[k] || 0));
          if (n) { m.in[k] = (m.in[k] || 0) + n; msg.push(`${n} ${name(k)} eingefüllt`); }
        }
        return msg.join(', ') || `Braucht: ${d.recipes.map(r => Object.entries(r.in).map(([k, v]) => `${v} ${name(k)}`).join(' + ')).join(' oder ')}`;
      }
      case 'sieve':
        if (m.out) { give(m.out, 1, at); m.out = null; return 'Gold genommen'; }
        return m.speed > 0 ? 'Siebt mit Kraft · gibt vorne aus' : 'F gedrückt halten = von Hand sieben (oder 3 Kraft über Wellen)';
      case 'miner':
        if (m.out) { const n = name(m.out); give(m.out, 1, at); m.out = null; return `${n} genommen`; }
        return 'Gibt vorne aus (Laufband, Kiste oder Boden)';
      case 'weapon': {
        let room = d.ammoCap - sum(m.ammo); const got = [];
        for (const k of Object.keys(d.ammo)) {
          const n = inv.take(k, room); if (n) { m.ammo[k] = (m.ammo[k] || 0) + n; room -= n; got.push(`${n} ${name(k)}`); }
        }
        return got.length ? `Geladen: ${got.join(', ')}` : (room <= 0 ? `${d.name} ist voll` : `Munition: ${Object.keys(d.ammo).map(name).join(', ')}`);
      }
      case 'chest': return { openChest: m.slots };
    }
    return null;
  }

  // ---------- Maschinen-Fenster: Inhalt lesen, einfüllen, herausnehmen ----------
  // Liefert die Plätze einer Maschine: inputs (Typ fest, mit Grenze), out (fertiges Item), ammo (Munition)
  function slotsOf(p) {
    const m = state(p), d = p.def;
    if (d.kind === 'processor') {
      const types = [...new Set(d.recipes.flatMap(r => Object.keys(r.in)))];
      return { inputs: types.map(k => ({ type: k, count: m.in[k] || 0, cap: d.cap })), out: m.out ? [{ type: m.out, count: 1 }] : [], recipes: d.recipes };
    }
    if (d.kind === 'weapon') {
      return { inputs: Object.keys(d.ammo).map(k => ({ type: k, count: m.ammo[k] || 0, cap: d.ammoCap })), total: sum(m.ammo), cap: d.ammoCap, out: [] };
    }
    if (d.kind === 'miner' || d.kind === 'sieve') return { inputs: [], out: m.out ? [{ type: m.out, count: 1 }] : [] };
    return null;
  }
  // n Stück vom Typ einfüllen; Rückgabe = wie viele genommen wurden
  function putIn(p, type, n) {
    const m = state(p), d = p.def;
    if (d.kind === 'processor' && d.recipes.some(r => type in r.in)) { const k = Math.min(n, d.cap - (m.in[type] || 0)); if (k > 0) m.in[type] = (m.in[type] || 0) + k; return Math.max(0, k); }
    if (d.kind === 'weapon' && type in d.ammo) { const k = Math.min(n, d.ammoCap - sum(m.ammo)); if (k > 0) m.ammo[type] = (m.ammo[type] || 0) + k; return Math.max(0, k); }
    if (d.kind === 'chest') return n - fillSlots(m.slots, type, n);
    return 0;
  }
  function takeOut(p, type, n) {
    const m = state(p);
    if (m.out === type) { m.out = null; return 1; }
    for (const o of [m.in, m.ammo]) if (o[type] > 0) { const k = Math.min(n, o[type]); o[type] -= k; return k; }
    return 0;
  }
  function setRatio(p, i) { state(p).ratioI = i; solveT = 0; }
  function setMode(p, mode) { const m = state(p); m.mode = mode; m.retarget = 0; }
  const ratioIndex = p => state(p).ratioI;

  function toggleMode(p) { const m = state(p); m.mode = m.mode === 'near' ? 'hp' : 'near'; m.retarget = 0; return m.mode; }

  const fmt = x => (Math.round(x * 10) / 10).toString().replace('.', ',');
  function powerText(p) {
    const m = state(p), n = m.net;
    if (!n || n.capacity === 0) return 'keine Kraft';
    if (n.overloaded) return `ÜBERLASTET ${fmt(n.demand)}/${fmt(n.capacity)} - steht still`;
    return `Tempo ${fmt(m.speed)}x · Netz ${fmt(n.demand)}/${fmt(n.capacity)} Kraft`;
  }

  function status(p) {
    const m = state(p), d = p.def;
    const items = o => Object.entries(o).filter(([, v]) => v > 0).map(([k, v]) => `${v} ${name(k)}`).join(', ');
    switch (d.kind) {
      case 'source': return `${d.name} · liefert ${d.capacity} Kraft · ${powerText(p)}`;
      case 'shaft': return `Welle · ${powerText(p)}`;
      case 'gearbox': return `Getriebe ${ratioOf(p)}x · ${powerText(p)}`;
      case 'miner': return `${d.name} · ${p.node ? name(NODE_ITEM[p.node.type]) : '-'} · braucht ${d.stress} Kraft je Tempo · ${powerText(p)}`;
      case 'processor': return `${d.name} · drin: ${items(m.in) || 'nichts'}${m.out ? ` · fertig: ${name(m.out)}` : ''} · ${powerText(p)}`;
      case 'sieve': return `Goldsieb · ${Math.round(m.t / d.time * 100)} %${m.out ? ' · Gold liegt bereit' : ''} · ${powerText(p)}`;
      case 'belt': return `${d.name} · ${m.items.length} Teile`;
      case 'chest': return `Kiste · ${m.slots.filter(Boolean).length}/${m.slots.length} Slots belegt`;
      case 'weapon': return `${d.name} · ${items(m.ammo) || 'keine Munition'} · ${powerText(p)} · Ziel: ${m.mode === 'near' ? 'nächstes' : 'meiste HP'}`;
    }
    return d.name;
  }

  // Inhalt einer Maschine (fällt beim Einpacken heraus)
  function contents(p) {
    const m = state(p), out = {};
    const addAll = o => { for (const [k, v] of Object.entries(o)) if (v > 0) out[k] = (out[k] || 0) + v; };
    addAll(m.ammo); addAll(m.in);
    if (m.slots) for (const sl of m.slots) if (sl) out[sl.type] = (out[sl.type] || 0) + sl.count;
    if (m.out) out[m.out] = (out[m.out] || 0) + 1;
    for (const it of m.items) out[it.type] = (out[it.type] || 0) + 1;
    return out;
  }

  // ---------- Online im Team: Zustand für Mitspieler (Anzeige + Fenster) ----------
  const r2 = v => Math.round(v * 100) / 100;
  function snap(p) {
    const m = state(p), n = m.net;
    const o = { sp: r2(m.speed), t: r2(m.t) };
    if (m.items.length) o.i = m.items.map(it => [it.type, r2(it.t)]);
    if (Object.keys(m.in).length) o.in = m.in;
    if (Object.keys(m.ammo).length) o.a = m.ammo;
    if (m.out) o.o = m.out;
    if (m.slots) o.s = m.slots;
    if (p.def.kind === 'weapon') { o.md = m.mode; if (m.yaw != null) o.y = r2(m.yaw); }
    if (p.def.kind === 'gearbox') o.r = m.ratioI;
    if (n) o.n = [n.capacity, r2(n.demand), n.overloaded ? 1 : 0];
    return o;
  }
  function applySnap(p, o, keepSlots = false) {
    const m = state(p);
    m.speed = o.sp || 0; m.t = o.t || 0;
    m.items = (o.i || []).map(([type, t]) => ({ type, t }));
    m.in = { ...(o.in || {}) }; m.ammo = { ...(o.a || {}) }; m.out = o.o || null;
    if (o.s && m.slots && !keepSlots) o.s.forEach((sl, i) => { m.slots[i] = sl ? { ...sl } : null; });
    if (o.md) m.mode = o.md;
    if (o.y != null) m.yaw = o.y;
    if (o.r != null) m.ratioI = o.r;
    m.net = o.n ? { capacity: o.n[0], demand: o.n[1], overloaded: !!o.n[2] } : null;
  }
  // Mitspieler wird Team-Leiter: verwaltete Felder neu aufbauen lassen
  function adopt(p) { const m = state(p); m.net = null; m.target = null; m.from = null; graphVersion = -1; }

  const api = { targets: null, snap, applySnap, adopt, update, draw, interact, toggleMode, status, state, contents, networkOf, preview, remoteFire, slotsOf, putIn, takeOut, setRatio, setMode, ratioIndex, ratioOf };
  return api;
}
