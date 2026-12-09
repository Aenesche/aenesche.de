import * as THREE from './three.js';
import { mergeGeometries } from './three.js';
import { MAP, TD, tdWave, tdCoins } from './data.js';

// Tower-Defense (Koop): Pause (beliebig lang, Shop offen, Bauen mit B, Maschinen stehen, kein Abbauen von Hand)
// und Runde (Shop zu, Maschinen arbeiten, Abbauen geht). Weiter geht es erst, wenn alle bereit sind (Enter).
// Klassisch: Gegner laufen einen festen Weg, wer durchkommt kostet Leben.
// Belagerung: Basis in der Mitte, Gegner kommen von allen Rändern und greifen Bauten an.
// Gegner rechnet nur der Host (offline: man selbst), die anderen bekommen Positionen.
const KINDS = Object.keys(TD.mobs);
const r1 = v => Math.round(v * 10) / 10;

function mobGeometry() {
  const part = (g, x, y, z) => { g = g.index ? g.toNonIndexed() : g; g.translate(x, y, z); if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2)); return g; };
  const body = mergeGeometries([
    part(new THREE.BoxGeometry(0.62, 0.7, 0.46), 0, 0.95, 0),       // Rumpf
    part(new THREE.BoxGeometry(0.5, 0.44, 0.46), 0, 1.5, -0.04),     // Kopf
    part(new THREE.BoxGeometry(0.16, 0.5, 0.16), -0.42, 0.95, 0),   // Arme
    part(new THREE.BoxGeometry(0.16, 0.5, 0.16), 0.42, 0.95, 0),
    part(new THREE.ConeGeometry(0.08, 0.22, 4), -0.18, 1.8, 0),      // Hörner
    part(new THREE.ConeGeometry(0.08, 0.22, 4), 0.18, 1.8, 0),
  ]);
  const eyes = mergeGeometries([part(new THREE.BoxGeometry(0.09, 0.07, 0.04), -0.12, 1.55, -0.27), part(new THREE.BoxGeometry(0.09, 0.07, 0.04), 0.12, 1.55, -0.27)]);
  const leg = new THREE.BoxGeometry(0.2, 0.6, 0.22); leg.translate(0, -0.3, 0);
  return { body, eyes, leg };
}

export function createTD({ scene, world, pieces, combat, hud, audio, game, mode, settings, online, ctl }) {
  const siege = mode === 'td_siege';
  const auth = !online || online.host;          // rechnet Gegner, Runden, Leben
  const diff = settings.diff || 'normal', rounds = settings.rounds || 15;
  const players = () => (online ? online.players : 1);
  const st = { round: 0, state: 'break', t: 0, lives: TD.lives[diff] || TD.lives.normal, queue: [], spawnT: 0, left: 0, over: false };
  const mobs = [];
  let nextId = 1;

  // ---------- Karte vorbereiten ----------
  let path = null, segLen = [], pathLen = 0, pathMesh = null;
  // Keine Mauer, keine unsichtbare Grenze: das ganze Feld gehört euch
  MAP.fullField = true;
  world.removeWall(false);
  if (siege) {
    const cfg = TD.siege[MAP.id] || TD.siege.meadow;
    MAP.coreZone = cfg.coreZone; MAP.spawn = cfg.spawn;
  } else {
    path = (TD.paths[MAP.id] || TD.paths.meadow).map(([x, z]) => new THREE.Vector2(x, z));
    for (let i = 0; i < path.length - 1; i++) { const l = path[i].distanceTo(path[i + 1]); segLen.push(l); pathLen += l; }
    buildPathMesh();
  }
  function buildPathMesh() {
    const parts = [], W = TD.pathWidth;
    for (let i = 0; i < path.length - 1; i++) {
      const a = path[i], b = path[i + 1], n = Math.ceil(segLen[i] / 1.0), ang = Math.atan2(b.x - a.x, b.y - a.y);
      for (let k = 0; k < n; k++) {
        const t = (k + 0.5) / n, x = a.x + (b.x - a.x) * t, z = a.y + (b.y - a.y) * t;
        const g = new THREE.PlaneGeometry(W, segLen[i] / n + 0.35); g.rotateX(-Math.PI / 2); g.rotateY(ang);
        g.translate(x, world.ground(x, z) + 0.05, z); parts.push(g);
      }
    }
    pathMesh = new THREE.Mesh(mergeGeometries(parts), new THREE.MeshStandardMaterial({ color: 0x8a6a42, roughness: 1, transparent: true, opacity: 0.85, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
    pathMesh.receiveShadow = true;
    scene.add(pathMesh);
  }
  // Punkt auf dem Weg nach Strecke s
  function pathAt(s, out) {
    for (let i = 0; i < segLen.length; i++) {
      if (s <= segLen[i] || i === segLen.length - 1) { const k = Math.min(1, s / segLen[i]); return out.set(path[i].x + (path[i + 1].x - path[i].x) * k, path[i].y + (path[i + 1].y - path[i].y) * k); }
      s -= segLen[i];
    }
    return out.copy(path[path.length - 1]);
  }
  // Nicht auf den Weg bauen
  const _b = new THREE.Box3();
  function blocksPath(def, box) {
    if (!path) return '';
    const m = TD.pathWidth / 2 + 0.4;
    _b.copy(box); _b.min.x -= m; _b.min.z -= m; _b.max.x += m; _b.max.z += m;
    for (let i = 0; i < path.length - 1; i++) {
      const n = Math.ceil(segLen[i] / 0.5);
      for (let k = 0; k <= n; k++) {
        const x = path[i].x + (path[i + 1].x - path[i].x) * k / n, z = path[i].y + (path[i + 1].y - path[i].y) * k / n;
        if (x > _b.min.x && x < _b.max.x && z > _b.min.z && z < _b.max.z) return 'Nicht auf den Weg der Gegner';
      }
    }
    return '';
  }

  // ---------- Figuren ----------
  const geo = mobGeometry();
  const mats = Object.fromEntries(KINDS.map(k => [k, new THREE.MeshStandardMaterial({ color: TD.mobs[k].color, roughness: 0.8, flatShading: true })]));
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0xffe066 });
  const barBg = new THREE.MeshBasicMaterial({ color: 0x1b1b1b, depthTest: false, transparent: true, opacity: 0.7 });
  const barFg = new THREE.MeshBasicMaterial({ color: 0xe0503c, depthTest: false });
  const barGeo = new THREE.PlaneGeometry(1, 0.09);
  const flashMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xff5533, emissiveIntensity: 0.6 });

  function makeMob(id, kind, x, z, hp, maxHp) {
    const d = TD.mobs[kind], g = new THREE.Group();
    const body = new THREE.Mesh(geo.body, mats[kind]); body.castShadow = true;
    const eyes = new THREE.Mesh(geo.eyes, eyeMat);
    const legL = new THREE.Mesh(geo.leg, mats[kind]), legR = new THREE.Mesh(geo.leg, mats[kind]);
    legL.position.set(-0.15, 0.6, 0); legR.position.set(0.15, 0.6, 0); legL.castShadow = legR.castShadow = true;
    const inner = new THREE.Group(); inner.add(body, eyes, legL, legR); inner.scale.setScalar(d.size);
    const bar = new THREE.Group(); bar.position.y = 2.15 * d.size + 0.15;
    const bg = new THREE.Mesh(barGeo, barBg), fg = new THREE.Mesh(barGeo, barFg);
    bg.scale.x = 0.9 * Math.max(1, d.size * 0.8); fg.scale.x = bg.scale.x; fg.position.z = 0.001; bg.renderOrder = 10; fg.renderOrder = 11;
    bar.add(bg, fg); bar.visible = false;
    g.add(inner, bar);
    const y = world.ground(x, z);
    g.position.set(x, y, z);
    scene.add(g);
    const m = { id, kind, d, hp, maxHp, pos: g.position, target: new THREE.Vector3(x, y, z), vel: new THREE.Vector3(), yaw: 0, s: 0, g, inner, body, legL, legR, bar, fg, bgW: bg.scale.x,
      box: new THREE.Box3(), dead: false, mob: true, owner: 'mob', walk: Math.random() * 6, atkT: 0, flashT: 0, def: { name: d.name } };
    updateBox(m);
    mobs.push(m);
    return m;
  }
  function updateBox(m) {
    const r = 0.4 * m.d.size;
    m.box.min.set(m.pos.x - r, m.pos.y, m.pos.z - r); m.box.max.set(m.pos.x + r, m.pos.y + 1.9 * m.d.size, m.pos.z + r);
  }
  function removeMob(m, killed) {
    const i = mobs.indexOf(m); if (i < 0) return;
    mobs.splice(i, 1); m.dead = true;
    scene.remove(m.g);
    if (killed) {
      const c = m.box.getCenter(new THREE.Vector3());
      combat.burst(c, m.d.color, 18, 5, 1.1); combat.burst(c, 0x3a2a22, 10, 4, 1);
      audio.splat?.(c);
    }
  }
  const byId = id => mobs.find(m => m.id === id);

  // ---------- Treffer (Geschosse) ----------
  const _ab = new THREE.Vector3(), _ac = new THREE.Vector3(), _c = new THREE.Vector3(), _p = new THREE.Vector3();
  function hit(a, b, radius) {
    let best = null;
    _ab.subVectors(b, a); const l2 = _ab.lengthSq(); if (l2 < 1e-9) return null;
    for (const m of mobs) {
      m.box.getCenter(_c);
      _ac.subVectors(_c, a);
      const t = Math.max(0, Math.min(1, _ac.dot(_ab) / l2));
      _p.copy(a).addScaledVector(_ab, t);
      const r = 0.5 * m.d.size + radius;
      // Zylinder um die Figur: waagerecht nah genug, senkrecht innerhalb der Höhe
      if (Math.hypot(_p.x - _c.x, _p.z - _c.z) < r && _p.y > m.box.min.y - radius && _p.y < m.box.max.y + radius) {
        const d = a.distanceTo(_p);
        if (!best || d < best.d) best = { mob: m, point: _p.clone(), d };
      }
    }
    return best;
  }
  function damage(m, dmg, from, at) {
    if (m.dead) return;
    if (from === 'me' || !auth) hud.floatText(at || m.box.getCenter(new THREE.Vector3()), `-${dmg}`, '#ffd08a');
    m.flashT = 0.12;
    if (!auth) return;
    m.hp -= dmg;
    if (m.hp <= 0) kill(m);
  }
  function blast(at, radius, dmg, from) {
    for (const m of [...mobs]) {
      const d = m.box.distanceToPoint(at);
      if (d > radius) continue;
      damage(m, Math.max(1, Math.round(dmg * (1 - d / radius))), from, m.box.getCenter(new THREE.Vector3()));
    }
  }
  function kill(m) {
    const coins = tdCoins(m.maxHp);
    combat.state.coins += coins;
    hud.floatText(m.box.getCenter(new THREE.Vector3()).setY(m.box.max.y + 0.3), `+${coins}`, '#ffb347');
    online?.send({ t: 'mk', id: m.id });
    removeMob(m, true);
  }

  // Ab jetzt treffen Geschosse und Maschinen die Figuren
  combat.net.mobHit = hit;
  combat.net.mobDamage = damage;
  combat.net.mobBlast = blast;
  if (!online) combat.net.onCoreLost = () => finish(false, 'core');
  combat.net.noDrops = true;                             // Geschosse bleiben nicht liegen
  combat.net.mineBlocked = () => (st.state === 'break' ? 'Abbauen geht nur während der Runde' : '');

  // ---------- Runden ----------
  function begin() { st.state = 'break'; st.round = 0; st.t = 0; send(); }
  function startWave() {
    if (st.state !== 'break' || st.over) return;
    st.round++; st.state = 'wave'; st.t = 0;
    st.queue = tdWave(st.round, diff, players()); st.spawnT = 0.5;
    online?.resetReady();
    hud.toast(`Runde ${st.round} - ${st.queue.length} Gegner`);
    audio.wallRumble?.(1);
    send();
  }
  function endWave() {
    const bonus = TD.roundBonus(st.round);
    combat.state.coins += bonus;
    // Belagerung: der Kern heilt in der Pause wieder voll
    const core = siege && pieces.core('us');
    if (core && core.hp < core.maxHp) pieces.heal(core, core.maxHp - core.hp);
    hud.toast(`Runde ${st.round} geschafft, +${bonus} Münzen`);
    if (st.round >= rounds) return finish(true, 'td');
    st.state = 'break'; st.t = 0;
    send();
  }
  function finish(win, why) {
    if (st.over) return;
    st.over = true;
    if (online) online.send({ t: 'end', why: 'td', win, round: st.round });
    ctl.end(win, why, { round: st.round, rounds });
  }
  const send = () => online?.send({ t: 'td', r: st.round, s: st.state, tm: r1(st.t), l: st.lives });

  // Spawnpunkt: Klassisch am Wegbeginn, Belagerung an einem zufälligen Rand
  function spawnPoint() {
    if (!siege) return pathAt(0, new THREE.Vector2());
    // zufällige freie Randzelle, von der aus der Kern erreichbar ist
    flow.ensure();
    for (let k = 0; k < 40; k++) {
      const i = flow.edge[Math.floor(Math.random() * flow.edge.length)];
      if (i != null && flow.dist[i] < 1e8) return flow.center(i, new THREE.Vector2());
    }
    return new THREE.Vector2(0, -MAP.halfDepth + EDGE);
  }
  function spawn(w) {
    const p = spawnPoint();
    const m = makeMob(nextId++, w.kind, p.x, p.y, w.hp, w.hp);
    m.dps = Math.max(1, Math.round(m.d.dps * Math.max(1, w.unit / 20) ** 0.6));
    m.target.copy(m.pos);
  }

  // ---------- Belagerung: Wegekarte zum Kern (Breitensuche über 1-m-Raster, Bäume/Felsen blockieren) ----------
  const EDGE = 4;                                       // Abstand zum Kartenrand (dort beginnen die Berge)
  const X0 = -MAP.width / 2 + EDGE, Z0 = -MAP.halfDepth + EDGE;
  const NX = Math.floor(MAP.width - 2 * EDGE), NZ = Math.floor(2 * MAP.halfDepth - 2 * EDGE);
  const flow = {
    dist: new Float32Array(NX * NZ), edge: [], key: '',
    cell: (x, z) => { const i = Math.floor(x - X0), k = Math.floor(z - Z0); return i < 0 || k < 0 || i >= NX || k >= NZ ? -1 : k * NX + i; },
    center: (c, out) => out.set(X0 + (c % NX) + 0.5, Z0 + Math.floor(c / NX) + 0.5),
    ensure() {
      const core = pieces.core('us');
      const key = core ? core.nid : '';
      if (key === this.key) return;
      this.key = key;
      const blocked = new Uint8Array(NX * NZ);
      for (const c of world.colliders) {
        if (!c.tag || c.tag === 'wall') continue;
        for (let z = Math.floor(c.min.z - 0.4); z <= Math.ceil(c.max.z + 0.4); z++) for (let x = Math.floor(c.min.x - 0.4); x <= Math.ceil(c.max.x + 0.4); x++) {
          const i = this.cell(x + 0.5, z + 0.5); if (i >= 0) blocked[i] = 1;
        }
      }
      this.dist.fill(1e9);
      const q = [];
      if (core) {
        const b = core.box;
        for (let z = Math.floor(b.min.z) - 1; z <= Math.ceil(b.max.z); z++) for (let x = Math.floor(b.min.x) - 1; x <= Math.ceil(b.max.x); x++) {
          const i = this.cell(x + 0.5, z + 0.5); if (i >= 0) { this.dist[i] = 0; q.push(i); }
        }
      }
      for (let h = 0; h < q.length; h++) {
        const i = q[h], x = i % NX, z = (i / NX) | 0, d = this.dist[i];
        for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = x + dx, nz = z + dz; if (nx < 0 || nz < 0 || nx >= NX || nz >= NZ) continue;
          const j = nz * NX + nx; if (blocked[j] || this.dist[j] <= d + 1) continue;
          this.dist[j] = d + 1; q.push(j);
        }
      }
      this.edge = [];
      for (let x = 0; x < NX; x++) { this.edge.push(x, (NZ - 1) * NX + x); }
      for (let z = 0; z < NZ; z++) { this.edge.push(z * NX, z * NX + NX - 1); }
      this.edge = this.edge.filter(i => this.dist[i] < 1e8);
    },
    // Richtung zur Nachbarzelle mit der kleinsten Entfernung
    dir(x, z, out) {
      const c = this.cell(x, z); if (c < 0) return out.set(-x, 0, -z).normalize();
      const cx = c % NX, cz = (c / NX) | 0; let best = this.dist[c], bi = -1;
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const nx = cx + dx, nz = cz + dz; if (nx < 0 || nz < 0 || nx >= NX || nz >= NZ) continue;
        const j = nz * NX + nx, d = this.dist[j] + (dx && dz ? 0.4 : 0);
        if (d < best) { best = d; bi = j; }
      }
      if (bi < 0) return null;
      const t = this.center(bi, new THREE.Vector2());
      return out.set(t.x - x, 0, t.y - z).normalize();
    },
  };

  // ---------- Bewegung (nur wer rechnet) ----------
  const _v2 = new THREE.Vector2(), _d = new THREE.Vector3(), _n = new THREE.Vector3(), _bx = new THREE.Box3();
  const blockedBy = (x, z, y, r) => {
    for (const p of pieces.list) {
      const b = p.box;
      if (x > b.min.x - r && x < b.max.x + r && z > b.min.z - r && z < b.max.z + r && y + 1.2 > b.min.y && y < b.max.y) return p;
    }
    return null;
  };
  function stepMob(m, dt) {
    const sp = m.d.speed;
    if (!siege) {
      m.s += sp * dt;
      if (m.s >= pathLen) {                        // durchgekommen
        st.lives = Math.max(0, st.lives - m.d.lives);
        hud.toast(`${m.d.name} ist durchgekommen (-${m.d.lives} Leben)`);
        online?.send({ t: 'leak', id: m.id, n: m.d.lives });
        removeMob(m, false);
        send();
        if (st.lives <= 0) finish(false, 'lives');
        return;
      }
      pathAt(m.s, _v2);
      const ny = world.ground(_v2.x, _v2.y);
      m.vel.set((_v2.x - m.pos.x) / dt, 0, (_v2.y - m.pos.z) / dt);
      m.yaw = Math.atan2(_v2.x - m.pos.x, _v2.y - m.pos.z) + Math.PI;
      m.pos.set(_v2.x, ny, _v2.y);
      return;
    }
    // Belagerung: der Wegekarte zum Kern folgen; was im Weg steht, wird angegriffen
    const goal = pieces.core('us');
    if (!goal) { m.vel.set(0, 0, 0); return; }
    flow.ensure();
    const r = 0.45 * m.d.size;
    const touching = goal.box.distanceToPoint(_c.set(m.pos.x, Math.min(Math.max(m.pos.y + 0.8, goal.box.min.y), goal.box.max.y), m.pos.z)) < r + 0.35;
    let attack = touching ? goal : null;
    if (!attack) {
      const gc = goal.box.getCenter(_n);
      const d = flow.dir(m.pos.x, m.pos.z, _d) || _d.set(gc.x - m.pos.x, 0, gc.z - m.pos.z).normalize();
      const step = sp * dt, nx = m.pos.x + d.x * step, nz = m.pos.z + d.z * step;
      const p = blockedBy(nx, nz, m.pos.y, r);
      if (p && p.owner !== 'enemy') attack = p;
      else {
        m.vel.set(d.x * sp, 0, d.z * sp);
        m.yaw = Math.atan2(d.x, d.z) + Math.PI;
        // nie aus dem Feld (in die Berge) laufen
        const cx = Math.min(-X0, Math.max(X0, nx)), cz = Math.min(-Z0, Math.max(Z0, nz));
        m.pos.set(cx, world.ground(cx, cz), cz);
      }
    }
    if (attack) {
      m.vel.set(0, 0, 0);
      const ac = attack.box.getCenter(_n);
      m.yaw = Math.atan2(ac.x - m.pos.x, ac.z - m.pos.z) + Math.PI;
      m.atkT += dt; m.swing = Math.min(1, (m.swing || 0) + dt * 2);
      if (m.atkT >= 1) { m.atkT = 0; m.swing = 0; combat.damagePiece(attack, m.dps || m.d.dps, attack.box.clampPoint(m.box.getCenter(_c), new THREE.Vector3())); online?.send({ t: 'hit', id: m.id }); }
    } else m.atkT = Math.max(0, m.atkT - dt);
  }

  // ---------- Netz ----------
  let snapT = 0, stateT = 0;
  function onMsg(m) {
    switch (m.t) {
      case 'td':
        if (auth) break;
        if (m.s === 'wave' && st.state !== 'wave') { hud.toast(`Runde ${m.r}`); online?.resetReady(); }
        st.round = m.r; st.state = m.s; st.t = m.tm; st.lives = m.l;
        return true;
      case 'mobs': {
        if (auth) break;
        const seen = new Set();
        for (const [id, k, x, z, hp, mx] of m.l) {
          seen.add(id);
          let mb = byId(id);
          if (!mb) { mb = makeMob(id, KINDS[k], x, z, hp, mx); mb.target.set(x, world.ground(x, z), z); }
          if (hp < mb.hp) mb.flashT = 0.12;
          mb.hp = hp; mb.maxHp = mx;
          mb.target.set(x, world.ground(x, z), z);
        }
        for (const mb of [...mobs]) if (!seen.has(mb.id)) removeMob(mb, false);
        return true;
      }
      case 'mk': { const mb = byId(m.id); if (mb) removeMob(mb, true); return true; }
      case 'leak': hud.toast(`Ein Gegner ist durchgekommen (-${m.n} Leben)`); return true;
      case 'hit': { const mb = byId(m.id); if (mb) mb.swing = 0.01; return true; }
      case 'end': if (m.why === 'td') { st.over = true; ctl.end(m.win, m.win ? 'td' : 'lives', { round: m.round, rounds }); return true; } break;
    }
    return false;
  }

  // ---------- Pro Bild ----------
  function update(dt, camera) {
    if (game.phase === 'prep' || st.over) { animate(dt, camera); return; }
    if (auth) {
      if (st.state === 'break') {
        if (online && online.allReady()) startWave();
      } else if (st.state === 'wave') {
        st.t += dt;
        if (st.queue.length) { st.spawnT -= dt; if (st.spawnT <= 0) { st.spawnT = TD.spawnGap * (siege ? 0.7 : 1); spawn(st.queue.shift()); } }
        for (const m of [...mobs]) stepMob(m, dt);
        if (!st.queue.length && !mobs.length && !st.over) endWave();
      }
      if (online) {
        snapT -= dt; stateT -= dt;
        if (snapT <= 0) { snapT = 1 / 6; online.send({ t: 'mobs', l: mobs.map(m => [m.id, KINDS.indexOf(m.kind), r1(m.pos.x), r1(m.pos.z), Math.max(0, Math.ceil(m.hp)), m.maxHp]) }, true); }
        if (stateT <= 0) { stateT = 1; send(); }
      }
    } else {
      if (st.state === 'wave') st.t += dt;
      // Positionen weich nachziehen
      for (const m of mobs) {
        const k = Math.min(1, dt * 8);
        m.vel.set((m.target.x - m.pos.x) * 6, 0, (m.target.z - m.pos.z) * 6);
        if (Math.hypot(m.target.x - m.pos.x, m.target.z - m.pos.z) > 0.02) m.yaw = Math.atan2(m.target.x - m.pos.x, m.target.z - m.pos.z) + Math.PI;
        m.pos.lerp(m.target, k);
      }
    }
    game.time = st.t;
    animate(dt, camera);
  }
  function animate(dt, camera) {
    for (const m of mobs) {
      updateBox(m);
      const moving = m.vel.lengthSq() > 0.05;
      m.walk += dt * (moving ? m.d.speed * 3.2 / m.d.size : 0);
      const sw = moving ? Math.sin(m.walk) * 0.6 : 0;
      m.legL.rotation.x = sw; m.legR.rotation.x = -sw;
      m.inner.position.y = moving ? Math.abs(Math.sin(m.walk)) * 0.06 * m.d.size : 0;
      m.inner.rotation.y += (((m.yaw - m.inner.rotation.y + Math.PI * 3) % (Math.PI * 2)) - Math.PI) * Math.min(1, dt * 10);
      m.inner.rotation.x = m.swing ? -Math.sin(Math.min(1, m.swing) * Math.PI) * 0.35 : 0;
      m.flashT = Math.max(0, m.flashT - dt);
      m.body.material = m.flashT > 0 ? flashMat : mats[m.kind];
      m.bar.visible = m.hp < m.maxHp;
      if (m.bar.visible) {
        const k = Math.max(0, m.hp / m.maxHp);
        m.fg.scale.x = m.bgW * k; m.fg.position.x = -m.bgW * (1 - k) / 2;
        m.bar.quaternion.copy(camera.quaternion);
      }
    }
  }

  function skipBreak() { if (auth && st.state === 'break') startWave(); }
  const alive = () => mobs;
  const remaining = () => mobs.length + st.queue.length;
  return { st, mobs, update, onMsg, begin, skipBreak, blocksPath, targets: alive, remaining, siege, rounds, get state() { return st.state; } };
}
