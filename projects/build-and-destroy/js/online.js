import * as THREE from './three.js';
import { pieceById, machineById, MAP } from './data.js';
import { createAvatar } from './avatar.js';

// Abgleich im 1v1. Jeder rechnet seine eigene Hälfte (Bauten, Maschinen, Inventar) und meldet Änderungen.
// Treffer auf eigene Teile rechnet der Getroffene aus und schickt dem Schützen die Münzen.
// Jeder sieht sich selbst auf z > 0: Positionen des Gegners werden an der Mitte gespiegelt (z -> -z).
const defOf = id => pieceById[id] || machineById[id];
// Gespiegelte Karten: z -> -z. Gedrehte Karten (schräger Fluss): x -> -x und z -> -z.
const rot = () => MAP.sym === 'rotate';
const M = (x, y, z) => new THREE.Vector3(rot() ? -x : x, y, -z);
const rotM = r => (rot() ? r + 180 : 540 - r) % 360;
const yawM = y => (rot() ? y + Math.PI : Math.PI - y);
const XM = x => (rot() ? -x : x);
const r2 = v => Math.round(v * 100) / 100;
const R = id => 'x' + id;          // Kennungen des Gegners bekommen ein Präfix (sonst gleiche Nummern wie die eigenen)

export function createOnline({ link, role, peerName, scene, pieces, combat, machines, player, game, balloons, cane, ctl }) {
  const host = role === 'host';
  const avatar = createAvatar(scene, peerName);
  const send = (m, fast) => link.send(m, fast);
  let peerReady = false, meReady = false, ended = false;
  const fast = link.mode === 'p2p';
  avatar.setDelay?.(fast ? 120 : 380);

  // ---------- Eigene Änderungen melden ----------
  pieces.hooks.add = p => { if (p.owner === 'me') send({ t: 'add', id: p.nid, d: p.def.id, x: r2(p.x), y: r2(p.y), z: r2(p.z), r: p.rot }); };
  pieces.hooks.remove = p => { if (p.owner === 'me' && !ended) send({ t: 'del', id: p.nid }); };
  pieces.hooks.damage = p => { if (p.owner === 'me') send({ t: 'hp', id: p.nid, hp: p.hp }); };
  combat.net.online = true;
  combat.net.onShot = (type, pos, vel, dmg, src, item) => send({ t: 'shot', k: type, p: [r2(pos.x), r2(pos.y), r2(pos.z)], v: [r2(vel.x), r2(vel.y), r2(vel.z)], dmg, src: src?.nid || null, item: item || null });
  combat.net.onHit = (p, dmg, dead, bonus, at) => send({ t: 'award', dmg, bonus, dead, n: p.def.name, p: [r2(at.x), r2(at.y), r2(at.z)] });
  // Ballons: Start, Abwurf und Abschuss rechnet der Besitzer, der Gegner zeigt es nur an
  const P = v => [r2(v.x), r2(v.y), r2(v.z)];
  balloons.hooks.launch = b => send({ t: 'bl', id: b.id, k: b.kind, p: P(b.pos), d: [r2(b.dir.x), r2(b.dir.y)], dist: b.dist, auto: b.auto, items: b.items });
  // Zuckerrohr: Pflanzen und Ernten auch beim Gegner zeigen. Startbüschel heißen s0 (eigenes) / se0 (gegenüber)
  const caneId = id => (id.startsWith('se') ? 's' + id.slice(2) : id.startsWith('s') ? 'se' + id.slice(1) : R(id));
  cane.hooks.plant = c => send({ t: 'cp', id: c.id, x: r2(c.x), z: r2(c.z) });
  cane.hooks.harvest = c => send({ t: 'ch', id: c.id });
  balloons.hooks.drop = b => send({ t: 'bd', id: b.id, p: P(b.pos) });
  balloons.hooks.pop = b => send({ t: 'bp', id: b.id, p: P(b.pos) });
  combat.net.onCoreLost = () => { send({ t: 'end', why: 'core', loser: role }); finish(false, 'core'); };

  // ---------- Nachrichten vom Gegner ----------
  const rx = {};
  link.on(m => {
    rx[m.t] = (rx[m.t] || 0) + 1;
    switch (m.t) {
      case 'pl': avatar.push({ x: XM(m.p[0]), y: m.p[1], z: -m.p[2], yaw: yawM(m.p[3]), pitch: m.p[4], held: m.h, act: m.a, mine: !!m.m }); break;
      case 'add': {
        const def = defOf(m.d);
        if (def && !pieces.byNid(R(m.id))) pieces.add(def, XM(m.x), m.y, -m.z, rotM(m.r), 'enemy', R(m.id));
        break;
      }
      case 'del': { const p = pieces.byNid(R(m.id)); if (p) pieces.remove(p); break; }
      case 'hp': { const p = pieces.byNid(R(m.id)); if (p) pieces.setHp(p, m.hp); break; }
      case 'shot': {
        const src = m.src ? pieces.byNid(R(m.src)) : null, vel = M(...m.v);
        combat.spawn(m.k, M(...m.p), vel, m.dmg, src, m.item, 'enemy', false);
        if (src) machines.remoteFire(src, vel);
        break;
      }
      case 'bl': balloons.spawnRemote(R(m.id), M(...m.p), { x: XM(m.d[0]), y: -m.d[1] }, m.dist, m.auto, m.items, m.k); break;
      case 'cp': if (!cane.byId(caneId(m.id))) cane.plant(XM(m.x), -m.z, caneId(m.id)); break;
      case 'ch': { const c = cane.byId(caneId(m.id)); if (c) cane.harvest(c, true); break; }
      case 'bd': { const b = balloons.byId(R(m.id)); if (b) balloons.doDrop(b, M(...m.p)); break; }
      case 'bp': { const b = balloons.byId(R(m.id)); if (b) balloons.doPop(b, M(...m.p)); break; }
      case 'award': combat.award(m.dmg, m.bonus, M(...m.p), m.n, m.dead); break;
      case 'clock':
        if (!host && game.phase === m.ph) game.time = m.time;
        break;
      case 'ready': peerReady = m.v; ctl.toast(m.v ? `${peerName} ist bereit` : `${peerName} baut noch`); checkStart(); break;
      case 'battle': if (!host) ctl.startBattle(true); break;
      case 'end':
        if (m.why === 'core') finish(m.loser !== role, 'core');
        else if (m.why === 'time') finish(m.winner === 'draw' ? null : m.winner === role, 'time', m.hp);
        else if (m.why === 'quit') finish(true, 'quit');
        break;
    }
  });
  link.onStatus(s => { if (s === 'getrennt' && !ended) finish(null, 'disconnect'); });

  // ---------- Vorbereitung: beide bereit oder Zeit um -> Kampf (entscheidet der Host) ----------
  function checkStart() {
    if (host && game.phase === 'prep' && meReady && peerReady) beginBattle();
  }
  function beginBattle() {
    if (!host || game.phase !== 'prep') return;
    send({ t: 'battle' });
    ctl.startBattle(true);
  }
  function toggleReady() {
    meReady = !meReady;
    send({ t: 'ready', v: meReady });
    checkStart();
    return meReady;
  }

  function finish(win, why, hp = null) {
    if (ended) return;
    ended = true;
    ctl.end(win, why, hp);
  }

  // ---------- Pro Bild ----------
  let plT = 0, clockT = 0, act = 0;
  const _q = new THREE.Vector3();
  function update(dt, camera) {
    avatar.update(dt, camera);
    if (ended) return;
    const ps = player.state, cs = combat.state;
    plT -= dt;
    if (plT <= 0) {
      plT = fast ? 1 / 15 : 1 / 4;
      act = cs.throws;
      send({ t: 'pl', p: [r2(ps.pos.x), r2(ps.pos.y), r2(ps.pos.z), r2(ps.yaw), r2(ps.pitch)], h: ctl.held(), a: act, m: cs.mining ? 1 : 0 }, true);
    }
    if (host) {
      clockT -= dt;
      if (clockT <= 0) { clockT = 1; send({ t: 'clock', ph: game.phase, time: r2(game.time) }); }
      // Zeitlimit: wer mehr HP hat, gewinnt
      if (game.phase === 'battle' && game.limit > 0 && game.time >= game.limit) {
        const hp = { host: pieces.totalHp('me'), guest: pieces.totalHp('enemy') };
        const winner = hp.host === hp.guest ? 'draw' : hp.host > hp.guest ? 'host' : 'guest';
        send({ t: 'end', why: 'time', winner, hp });
        finish(winner === 'draw' ? null : winner === 'host', 'time', hp);
      }
    }
  }

  function quit() { if (!ended) { send({ t: 'end', why: 'quit' }); ended = true; } }

  return { rx, link, update, toggleReady, beginBattle, quit, get ready() { return meReady; }, get peerReady() { return peerReady; }, host, peerName, avatar, get ended() { return ended; } };
}
