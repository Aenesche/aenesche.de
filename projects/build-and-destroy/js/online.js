import * as THREE from './three.js';
import { pieceById, machineById, MAP, MODES } from './data.js';
import { createAvatar } from './avatar.js';
import { ids } from './ids.js';

// Online-Abgleich für 2-4 Spieler in Teams (A/B, Koop alles A).
// Jedes Team sieht sich selbst auf z > 0: Nachrichten aus dem anderen Team werden gespiegelt/gedreht.
// Teile eines Teams rechnet der Team-Leiter (kleinste Spielernummer): für ihn owner 'me', für Mitspieler 'ally', für den Gegner 'enemy'.
// Mitspieler bauen selbst (Teile gehen an alle), Maschinen-Bedienung geht als Anfrage an den Leiter, der den Zustand zurückschickt.
// Münzen und Start-Coins gehören dem Team (Änderungen werden als Differenz geteilt). Uhr, Kampfbeginn und Zeitende entscheidet der Host.
const defOf = id => pieceById[id] || machineById[id];
const r2 = v => Math.round(v * 100) / 100;
const P = v => [r2(v.x), r2(v.y), r2(v.z)];

export function createOnline({ bus, mode, scene, pieces, combat, machines, player, game, balloons, cane, drops, world, ctl }) {
  const me = bus.me, roster = bus.roster, host = bus.isHost;
  const nameOf = pid => roster.find(p => p.pid === pid)?.name || 'Spieler';
  const teamOf = pid => roster.find(p => p.pid === pid)?.team;
  const myTeam = teamOf(me), otherTeam = myTeam === 'A' ? 'B' : 'A';
  const alive = new Set(roster.map(p => p.pid));
  const mates = () => [...alive].filter(pid => pid !== me && teamOf(pid) === myTeam);
  const leadOf = team => Math.min(...[...alive].filter(pid => teamOf(pid) === team));
  let lead = leadOf(myTeam);
  const isLead = () => lead === me;
  const coop = !!MODES[mode]?.coop;
  ids.pre = `${me}.`;
  combat.net.online = true; combat.net.lead = isLead();

  let ended = false, meReady = false, quiet = false;
  const ready = new Set();
  const send = (m, opt) => bus.send(m, opt);
  const toAll = m => send(m);
  const toTeam = m => { if (mates().length) send(m, { team: myTeam }); };
  const toLead = m => send(m, { to: lead });

  // ---------- Spiegeln zwischen den Teams ----------
  const rot = () => MAP.sym === 'rotate';
  const cross = pid => teamOf(pid) !== myTeam;
  const V = (a, c) => new THREE.Vector3(c && rot() ? -a[0] : a[0], a[1], c ? -a[2] : a[2]);
  const XM = (x, c) => (c && rot() ? -x : x);
  const ZM = (z, c) => (c ? -z : z);
  const rotM = (r, c) => (!c ? r : rot() ? (r + 180) % 360 : (540 - r) % 360);
  const yawM = (y, c) => (!c ? y : rot() ? y + Math.PI : Math.PI - y);
  const D2 = (d, c) => ({ x: c && rot() ? -d[0] : d[0], y: c ? -d[1] : d[1] });
  // Start-Büschel Zuckerrohr heißen s0 (eigene Seite) / se0 (gegenüber) - nur zwischen Teams tauschen
  const caneId = (id, c) => (!c ? id : id.startsWith('se') ? 's' + id.slice(2) : /^s\d/.test(id) ? 'se' + id.slice(1) : id);

  // ---------- Figuren der anderen ----------
  const avatars = new Map();
  for (const p of roster) if (p.pid !== me) {
    const a = createAvatar(scene, p.name, teamOf(p.pid) === myTeam ? 0x3f6fb8 : undefined);
    a.setDelay?.(bus.fastOk ? 120 : 380);
    avatars.set(p.pid, a);
  }

  const ownerFor = team => (team !== myTeam ? 'enemy' : isLead() ? 'me' : 'ally');
  // Miner brauchen ihr Vorkommen (nur in der eigenen Hälfte gerechnet)
  function findNode(p) {
    const def = p.def; if (!def.nodeDist) return;
    let best = def.nodeDist;
    for (const n of world.nodes) {
      if ((n.z <= 0 && !MAP.fullField) || !def.nodes.includes(n.type)) continue;
      const d = Math.hypot(n.x - p.x, n.z - p.z);
      if (d < best) { best = d; p.node = n; }
    }
  }
  const quietly = fn => { quiet = true; try { return fn(); } finally { quiet = false; } };

  // ---------- Eigene Änderungen melden ----------
  pieces.hooks.add = p => {
    if (quiet || p.owner === 'enemy') return;
    if (!isLead() && p.owner === 'me') p.owner = 'ally';           // simuliert der Team-Leiter
    toAll({ t: 'add', id: p.nid, d: p.def.id, x: r2(p.x), y: r2(p.y), z: r2(p.z), r: p.rot });
  };
  pieces.hooks.remove = p => { if (!quiet && !ended && p.owner !== 'enemy') toAll({ t: 'del', id: p.nid }); };
  pieces.hooks.damage = p => { if (!quiet && p.owner !== 'enemy') toAll({ t: 'hp', id: p.nid, hp: p.hp }); };
  combat.net.onShot = (type, pos, vel, dmg, src, item) => toAll({ t: 'shot', k: type, p: P(pos), v: P(vel), dmg, src: src?.nid || null, item: item || null });
  combat.net.onHit = (p, dmg, dead, bonus, at) => { if (!coop) send({ t: 'award', dmg, bonus, dead, n: p.def.name, p: P(at) }, { team: otherTeam }); };
  combat.net.onCoreLost = () => { toAll({ t: 'end', why: 'core', loser: myTeam }); finish(false, 'core'); };
  balloons.hooks.launch = b => toAll({ t: 'bl', id: b.id, k: b.kind, p: P(b.pos), d: [r2(b.dir.x), r2(b.dir.y)], dist: b.dist, auto: b.auto, items: b.items });
  balloons.hooks.drop = b => toAll({ t: 'bd', id: b.id, p: P(b.pos) });
  balloons.hooks.pop = b => toAll({ t: 'bp', id: b.id, p: P(b.pos) });
  cane.hooks.plant = c => toAll({ t: 'cp', id: c.id, x: r2(c.x), z: r2(c.z) });
  cane.hooks.harvest = c => toAll({ t: 'ch', id: c.id });
  // Items auf dem Boden teilt sich das Team
  drops.hooks.spawn = d => toTeam({ t: 'ds', id: d.id, ty: d.type, n: d.count, p: P(d.pos), v: P(d.vel), np: r2(Math.max(0, d.noPick)) });
  drops.hooks.count = d => toTeam({ t: 'dc', id: d.id, n: d.count });

  // ---------- Nachrichten ----------
  const remoteOps = new Map();      // vom Mitspieler bediente Maschinen: nid -> bis wann
  let now = 0;
  const rx = {};
  bus.on(m => {
    rx[m.t] = (rx[m.t] || 0) + 1;
    const from = m._f, c = cross(from);
    switch (m.t) {
      case 'pl': avatars.get(from)?.push({ x: XM(m.p[0], c), y: m.p[1], z: ZM(m.p[2], c), yaw: yawM(m.p[3], c), pitch: m.p[4], held: m.h, act: m.a, mine: !!m.m }); break;
      case 'add': {
        const def = defOf(m.d);
        if (!def || pieces.byNid(m.id)) break;
        const p = quietly(() => pieces.add(def, XM(m.x, c), m.y, ZM(m.z, c), rotM(m.r, c), ownerFor(teamOf(from)), m.id));
        if (!c) findNode(p);
        break;
      }
      case 'del': { const p = pieces.byNid(m.id); if (p) quietly(() => pieces.remove(p)); break; }
      case 'hp': { const p = pieces.byNid(m.id); if (p) pieces.setHp(p, m.hp); break; }
      case 'shot': {
        const src = m.src ? pieces.byNid(m.src) : null, vel = V(m.v, c);
        combat.spawn(m.k, V(m.p, c), vel, m.dmg, src, m.item, c ? 'enemy' : 'ally', false);
        if (src) machines.remoteFire(src, vel);
        break;
      }
      case 'award': combat.award(m.dmg, m.bonus, V(m.p, true), m.n, m.dead, isLead()); break;
      case 'bl': balloons.spawnRemote(m.id, V(m.p, c), D2(m.d, c), m.dist, m.auto, m.items, m.k, c ? 'enemy' : 'ally'); break;
      case 'bd': { const b = balloons.byId(m.id); if (b) balloons.doDrop(b, V(m.p, c)); break; }
      case 'bp': { const b = balloons.byId(m.id); if (b) balloons.doPop(b, V(m.p, c)); break; }
      case 'cp': { const id = caneId(m.id, c); if (!cane.byId(id)) cane.plant(XM(m.x, c), ZM(m.z, c), id); break; }
      case 'ch': { const p = cane.byId(caneId(m.id, c)); if (p) cane.harvest(p, true); break; }
      case 'ds': if (!drops.byId(m.id)) drops.spawn(m.ty, m.n, V(m.p, false), V(m.v, false), m.np, m.id); break;
      case 'dc': drops.setRemote(m.id, m.n); break;
      // Team-Kasse
      case 'cn': combat.state.coins += m.d; lastCoins += m.d; break;
      case 'sc': if (game.phase === 'prep') { game.startCoins += m.d; lastStart += m.d; } break;
      case 'buy': ctl.bought(m.name, m.plan); break;
      // Maschinen: Zustand vom Leiter, Anfragen an den Leiter
      case 'ms': if (!isLead()) for (const [id, o] of Object.entries(m.s)) { const p = pieces.byNid(id); if (p?.owner === 'ally') machines.applySnap(p, o, ctl.editing(p)); } break;
      case 'mput': {
        const p = pieces.byNid(m.id); if (!p || !isLead()) break;
        const k = machines.putIn(p, m.ty, m.n);
        if (k < m.n) send({ t: 'give', ty: m.ty, n: m.n - k }, { to: from });
        dirty.add(p.nid);
        break;
      }
      case 'mtake': {
        const p = pieces.byNid(m.id); if (!p || !isLead()) break;
        const k = machines.takeOut(p, m.ty, m.n);
        if (k) send({ t: 'give', ty: m.ty, n: k }, { to: from });
        dirty.add(p.nid);
        break;
      }
      case 'mratio': { const p = pieces.byNid(m.id); if (p && isLead()) { machines.setRatio(p, m.i); dirty.add(p.nid); } break; }
      case 'mmode': { const p = pieces.byNid(m.id); if (p && isLead()) { machines.setMode(p, m.md); dirty.add(p.nid); } break; }
      case 'op': remoteOps.set(m.id, now + 0.5); break;
      case 'cset': {
        const p = pieces.byNid(m.id); if (!p || !isLead()) break;
        const sl = machines.state(p).slots; if (!sl) break;
        m.s.forEach((x, i) => { sl[i] = x ? { ...x } : null; });
        dirty.add(p.nid);
        break;
      }
      case 'give': ctl.give(m.ty, m.n); break;
      // Ablauf
      case 'clock': if (!host && game.phase === m.ph) game.time = m.time; break;
      case 'ready':
        if (m.v) ready.add(from); else ready.delete(from);
        ctl.toast(m.v ? `${nameOf(from)} ist bereit` : `${nameOf(from)} baut noch`);
        checkStart();
        break;
      case 'battle': if (!host) ctl.startBattle(true); break;
      case 'left': gone(m.pid); break;
      case 'end':
        if (m.why === 'core') finish(m.loser !== myTeam, 'core');
        else if (m.why === 'time') finish(m.winner === 'draw' ? null : m.winner === myTeam, 'time', m.hp);
        else if (m.why === 'quit') finish(m.loser !== myTeam, 'quit');
        else if (m.why === 'host') finish(null, 'disconnect');
        else ctl.extern?.(m);
        break;
      default: ctl.extern?.(m);
    }
  });

  // ---------- Jemand ist weg ----------
  bus.onLost(pid => {
    if (pid < 0) { if (!ended) finish(null, 'disconnect'); return; }
    if (!alive.has(pid)) return;
    toAll({ t: 'left', pid });
    gone(pid);
    if (!coop && !ended) {
      for (const t of ['A', 'B']) if (![...alive].some(q => teamOf(q) === t)) { toAll({ t: 'end', why: 'quit', loser: t }); finish(t !== myTeam, 'quit'); }
    }
    checkStart();
  });
  function gone(pid) {
    if (!alive.delete(pid)) return;
    ready.delete(pid);
    avatars.get(pid)?.remove(); avatars.delete(pid);
    ctl.toast(`${nameOf(pid)} hat das Spiel verlassen`);
    const was = lead;
    lead = leadOf(myTeam);
    if (lead !== was && isLead()) {
      // Ich übernehme das Team: Teile ab jetzt selbst rechnen
      for (const p of pieces.list) if (p.owner === 'ally') { p.owner = 'me'; machines.adopt(p); findNode(p); }
      pieces.version++;
      combat.net.lead = true;
    }
  }

  // ---------- Vorbereitung: alle bereit oder Zeit um -> Kampf (entscheidet der Host) ----------
  const allReady = () => [...alive].every(pid => (pid === me ? meReady : ready.has(pid)));
  function checkStart() { if (host && game.phase === 'prep' && allReady()) beginBattle(); }
  function beginBattle() {
    if (!host || game.phase !== 'prep') return;
    toAll({ t: 'battle' });
    ctl.startBattle(true);
  }
  function toggleReady() {
    meReady = !meReady;
    toAll({ t: 'ready', v: meReady });
    checkStart();
    return meReady;
  }
  const readyCount = () => [...alive].filter(pid => (pid === me ? meReady : ready.has(pid))).length;

  function finish(win, why, hp = null) {
    if (ended) return;
    ended = true;
    ctl.end(win, why, hp);
  }

  // ---------- Maschinen des Teams (Mitspieler-Seite) ----------
  function mput(p, ty, n) {
    const k = machines.putIn(p, ty, n);            // sofort im Fenster zeigen
    if (k > 0) toLead({ t: 'mput', id: p.nid, ty, n: k });
    return k;
  }
  function mtake(p, ty, n) {
    const k = machines.takeOut(p, ty, n);
    if (k > 0) toLead({ t: 'mtake', id: p.nid, ty, n: k });
    return 0;                                         // Items kommen mit der Antwort
  }
  const setRatio = (p, i) => { machines.setRatio(p, i); toLead({ t: 'mratio', id: p.nid, i }); };
  const setMode = (p, md) => { machines.setMode(p, md); toLead({ t: 'mmode', id: p.nid, md }); };
  let opT = 0;
  function operate(p) { if (opT <= 0) { opT = 0.25; toLead({ t: 'op', id: p.nid }); } }
  const chestChanged = (p, slots) => toLead({ t: 'cset', id: p.nid, s: slots });
  const operated = () => { const out = []; for (const [id, until] of remoteOps) { const p = pieces.byNid(id); if (p && until > now) out.push(p); else remoteOps.delete(id); } return out; };

  // ---------- Pro Bild ----------
  let plT = 0, clockT = 0, msT = 0;
  let lastCoins = combat.state.coins, lastStart = game.startCoins;
  const lastSnap = new Map(), dirty = new Set();
  function update(dt, camera) {
    now += dt; opT -= dt;
    for (const a of avatars.values()) a.update(dt, camera);
    if (ended) return;
    const ps = player.state, cs = combat.state;
    plT -= dt;
    if (plT <= 0) {
      plT = bus.fastOk ? 1 / 15 : 1 / 4;
      send({ t: 'pl', p: [r2(ps.pos.x), r2(ps.pos.y), r2(ps.pos.z), r2(ps.yaw), r2(ps.pitch)], h: ctl.held(), a: cs.throws, m: cs.mining ? 1 : 0 }, { fast: true });
    }
    // Team-Kasse: eigene Änderungen als Differenz weitergeben
    if (cs.coins !== lastCoins) { toTeam({ t: 'cn', d: cs.coins - lastCoins }); lastCoins = cs.coins; }
    if (game.phase !== 'prep') lastStart = game.startCoins;
    else if (game.startCoins !== lastStart) { toTeam({ t: 'sc', d: game.startCoins - lastStart }); lastStart = game.startCoins; }
    // Maschinenzustand an die Mitspieler (nur Geändertes)
    if (isLead() && mates().length) {
      msT -= dt;
      if (msT <= 0 || dirty.size) {
        msT = 0.3;
        const out = {}; let any = false;
        for (const p of pieces.list) {
          if (p.owner !== 'me' || !p.def.machine) continue;
          const o = machines.snap(p), s = JSON.stringify(o);
          if (lastSnap.get(p.nid) === s) continue;
          lastSnap.set(p.nid, s); out[p.nid] = o; any = true;
        }
        dirty.clear();
        if (any) toTeam({ t: 'ms', s: out });
      }
    }
    if (host) {
      clockT -= dt;
      if (clockT <= 0) { clockT = 1; toAll({ t: 'clock', ph: game.phase, time: r2(game.time) }); }
      // Zeitlimit (Versus): mehr HP gewinnt
      if (!coop && game.phase === 'battle' && game.limit > 0 && game.time >= game.limit) {
        const hp = { [myTeam]: pieces.totalHp('us'), [otherTeam]: pieces.totalHp('enemy') };
        const winner = hp.A === hp.B ? 'draw' : hp.A > hp.B ? 'A' : 'B';
        toAll({ t: 'end', why: 'time', winner, hp });
        finish(winner === 'draw' ? null : winner === myTeam, 'time', hp);
      }
    }
  }

  function quit() { if (!ended) { ended = true; bus.close(); } }

  const others = () => [...alive].filter(pid => pid !== me);
  return {
    rx, bus, update, toggleReady, beginBattle, quit, mput, mtake, setRatio, setMode, operate, operated, chestChanged,
    bought: (name, plan) => toTeam({ t: 'buy', name, plan }),
    send: (m, fast = false) => send(m, { fast }), isLead, host, me, myTeam, mode, coop, finish,
    allReady, resetReady() { meReady = false; ready.clear(); },
    get ready() { return meReady; }, readyCount, get players() { return alive.size; },
    get enemyNames() { return others().filter(cross).map(nameOf); }, get mateNames() { return mates().map(nameOf); },
    get ended() { return ended; },
  };
}
