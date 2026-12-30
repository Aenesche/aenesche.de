/* Eine Arena: die komplette Spiellogik. Kennt weder Netzwerk noch Browser,
   läuft deshalb im Server-Worker und beim Üben im Web Worker. */
import {
  W, H, D, VOX, TICK, SNAP_EVERY, REWIND_MAX, ROUND_TICKS, BREAK_TICKS, WEAPONS, PROJ, NADE, CAUSE, CHARS, ABIL,
  SMOKE, SCAN, COAT, BALL_DELAY, ULT_PASSIVE, HAMMER_CARVE8, MAT,
  HP, REGEN_DELAY, REGEN_PER_TICK, RESPAWN_TICKS, RESPAWN_MIN, PROTECT_TICKS, MATS, PROTO_VERSION, DT,
} from './const.js';
import { generate, rng } from './mapgen.js';
import { newState, stepPlayer, shotDir, spreadOf, eyeOf, heightOf, stepNade, overlaps } from './physics.js';
import { Writer, Reader, C, S, EV, ENT_BYTES, INPUT_BYTES, readInput, writeEnt, writeSelf } from './proto.js';
import { Nav, newBrain, botInput, botName } from './bots.js';
import { Bodies, bakeBody } from './bodies.js';
import { Statics } from './statics.js';
import { cleanLook, PATTERNS, OUTFITS } from './skins.js';

const HIST = 64;
const KC_FRAMES = 84;                 // Killcam: 2,8 s bei 30 Bildern/s
const NEAR2 = 42 * 42;

export class Arena {
  constructor(o) {
    this.mode = o.mode; this.send = o.send; this.onStat = o.onStat || (() => {});
    this.maxBots = o.maxBots ?? 60;
    this.botTarget = o.bots ?? 15;
    this.fill = o.mode === 'live';    // Live: Bots machen Platz für Menschen
    this.rnd = rng((o.seed ?? 1) ^ 0x5bd1e995);
    this.seed = o.seed ?? 1;
    this.tickNo = 0;
    this.ents = []; this.byId = new Map(); this.players = new Map();
    this.nextId = 1; this.botNo = Math.floor(this.rnd() * 400);
    this.all = new Writer(4096); this.d = [0, 0, 0];
    this.frames = [];
    this.later = [];
    this.dirtyRoster = new Set();
    this.newRound(false);
  }

  get humans() { return this.players.size; }
  get botCount() { return this.ents.length - this.players.size; }

  // ---------- Runden ----------
  newRound(announce) {
    this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0;
    this.world = generate(this.seed);
    this.smokes = [];
    this.bodies = new Bodies(this.world, {
      onSplit: (id, seed, base) => this.all.u8(EV.SPLIT).u16(id).u32(seed).u16(base),
      onBake: (id, pose, body) => this.bake(id, pose, body),
      onImpact: (x, y, z, r8, owner) => this.carve(q8(x), q8(y), q8(z), r8, owner),
    });
    this.statics = new Statics(this.world, {
      onCrack: (cells, ticks) => { this.all.u8(EV.CRACK).u8(Math.min(255, ticks)); this.cells(cells); },
      onBreak: (cells, owner) => this.fail(cells, owner),
    });
    this.statics.baseline();
    this.nav = new Nav(this.world, this.rnd);
    this.voxDmg = new Map(); this.projs = new Map(); this.nextProj = 1; this.later.length = 0;
    this.roundEnd = this.tickNo + ROUND_TICKS; this.inBreak = false; this.frames.length = 0;
    this.all.o = 0;
    for (const e of this.ents) { e.k = 0; e.d = 0; e.streak = 0; }
    if (announce) {
      const w = this.worldMsg();
      for (const id of this.players.keys()) this.send(id, w, false);
      this.sendRoster();
      this.sendRoundInfo();
      for (const e of this.ents) this.spawn(e);
    }
  }
  worldMsg() { return new Writer(65536).u8(S.WORLD).bytes(this.world.encode()).done(); }
  sendRoundInfo(id) {
    const m = JSON.stringify({ t: 'round', end: this.inBreak ? this.breakEnd : this.roundEnd, brk: this.inBreak, winner: this.winner || null });
    if (id !== undefined) this.send(id, m, false); else for (const k of this.players.keys()) this.send(k, m, false);
  }
  endRound() {
    this.inBreak = true; this.breakEnd = this.tickNo + BREAK_TICKS;
    let best = null;
    for (const e of this.ents) if (!best || e.k > best.k || (e.k === best.k && e.d < best.d)) best = e;
    this.winner = best && best.k > 0 ? { id: best.id, name: best.name, k: best.k } : null;
    if (this.winner && !best.bot) this.onStat({ uid: best.uid, name: best.name, k: 0, d: 0, s: 1 });
    for (const e of this.players.values()) if (e.k + e.d > 0) this.onStat({ uid: e.uid, name: e.name, k: 0, d: 0, s: 0, r: 1 });
    this.sendRoster(); this.sendRoundInfo();
  }

  // ---------- Kommen und Gehen ----------
  addEnt(name, bot, look) {
    while (this.byId.has(this.nextId)) this.nextId = (this.nextId % 65000) + 1;
    const e = {
      id: this.nextId, name, bot, look, worn: look, p: newState(look), ult: 0, bodyCd: 0, yaw: 0, pitch: 0, hp: HP, alive: false, protect: 0, firing: 0,
      respawnAt: this.tickNo, diedAt: 0, hurtAt: 0, k: 0, d: 0, streak: 0, lastHurtBy: null, rocketT: 0,
      hist: new Float32Array(HIST * 4), histTick: new Int32Array(HIST).fill(-1),
    };
    this.nextId = (this.nextId % 65000) + 1;
    this.ents.push(e); this.byId.set(e.id, e); this.dirtyRoster.add(e);
    return e;
  }
  removeEnt(e) {
    const i = this.ents.indexOf(e);
    if (i >= 0) this.ents.splice(i, 1);
    this.byId.delete(e.id); this.dirtyRoster.delete(e);
    const m = JSON.stringify({ t: 'gone', id: e.id });
    for (const k of this.players.keys()) this.send(k, m, false);
    for (const o of this.ents) { if (o.lastHurtBy === e) o.lastHurtBy = null; if (o.brain && o.brain.target === e) o.brain.target = null; }
  }
  join(conn, { uid, name, look }) {
    // Laufende Ereignisse gehen noch an die bisherigen Spieler, der Neue bekommt gleich die fertige Welt
    this.flush();
    const e = this.addEnt(name, false, cleanLook(look));
    e.uid = uid; e.conn = conn; e.queue = []; e.budget = 4; e.lastSeq = 0; e.view = 0; e.priv = new Writer(512); e.inp = null;
    this.players.set(conn, e);
    this.send(conn, new Writer(16).u8(S.WELCOME).u16(e.id).u32(this.tickNo).u8(PROTO_VERSION).u16(this.botTarget).u16(this.maxBots).done(), false);
    this.send(conn, this.worldMsg(), false);
    if (this.bodies.list.size) { const w = new Writer(8192).u8(S.BODYFULL); this.bodies.writeFull(w); this.send(conn, w.done(), false); }
    for (const q of this.smokes) e.priv.u8(EV.ABIL).u8(ABIL.SMOKE).u16(q.id).vec(q.x, q.y, q.z).ang(0).u16(q.until - this.tickNo);
    this.sendRoster(conn);
    this.sendRoundInfo(conn);
    this.balance(); this.spawn(e);
  }
  /* Neue Figur oder Ausrüstung, gilt ab dem nächsten Leben */
  look(conn, look) { const e = this.players.get(conn); if (e) e.look = cleanLook(look); }
  leave(conn) {
    const e = this.players.get(conn);
    if (!e) return;
    this.players.delete(conn); this.removeEnt(e); this.balance();
  }
  balance() {
    const want = this.fill ? Math.max(0, this.botTarget - this.players.size) : this.botTarget;
    let have = this.botCount;
    while (have < want) { const e = this.addEnt(botName(this.botNo++), true, this.botLook()); e.brain = newBrain(this.rnd); e.respawnAt = this.tickNo + Math.floor(this.rnd() * 40); have++; }
    if (have > want) for (let i = this.ents.length - 1; i >= 0 && have > want; i--) if (this.ents[i].bot) { this.removeEnt(this.ents[i]); have--; }
    // Bei sehr vielen Bots sprengt jeder einzelne seltener, sonst steht nach einer Minute nichts mehr
    this.botRocketChance = 0.03 / Math.max(8, have); this.botNadeChance = 0.02 / Math.max(8, have);
    this.botAbilityChance = 0.05 / Math.max(8, have);
  }
  botLook() {
    const r = this.rnd, pick = (a) => a[Math.floor(r() * a.length)];
    const skin = (l) => (r() < 0.55 ? 0 : Math.floor(r() * r() * l.length));
    return cleanLook({
      char: Math.floor(r() * CHARS.length), loadout: [pick([0, 0, 4]), pick([1, 1, 7]), pick([2, 5, 6]), pick([3, 3, 8])],
      outfit: skin(OUTFITS), skins: WEAPONS.map(() => skin(PATTERNS)),
    });
  }
  row(e) { return [e.id, e.name, e.k, e.d, e.bot ? 1 : 0, e.worn.char, e.worn.outfit, e.worn.skins]; }
  sendRoster(conn) {
    const m = JSON.stringify({ t: 'roster', full: 1, list: this.ents.map((e) => this.row(e)) });
    if (conn !== undefined) this.send(conn, m, false); else { this.dirtyRoster.clear(); for (const k of this.players.keys()) this.send(k, m, false); }
  }
  broadcastJson(o) { const m = JSON.stringify(o); for (const k of this.players.keys()) this.send(k, m, true); }

  message(conn, bytes) {
    const e = this.players.get(conn);
    if (!e || !bytes.length) return;
    const r = new Reader(bytes);
    switch (r.u8()) {
      case C.INPUT: {
        if (bytes.length !== INPUT_BYTES) return;
        const i = readInput(r);
        if (i.seq <= (e.queue.length ? e.queue[e.queue.length - 1].seq : e.lastSeq)) return;
        e.queue.push(i);
        if (e.queue.length > 24) e.queue.shift();
        break;
      }
      case C.PING: if (bytes.length === 5) this.send(conn, new Writer(9).u8(S.PONG).u32(r.u32()).u32(this.tickNo).done(), false); break;
      case C.RESPAWN: if (!e.alive && this.tickNo - e.diedAt > RESPAWN_MIN) e.respawnAt = this.tickNo; break;
      case C.BOTS:
        if (this.mode === 'live' || bytes.length !== 3 || this.tickNo - (e.botsAt || -99) < 20) return;
        e.botsAt = this.tickNo;
        this.botTarget = Math.min(this.maxBots, r.u16()); this.balance();
        this.broadcastJson({ t: 'bots', n: this.botTarget, by: e.name });
        break;
    }
  }

  spawn(e) {
    let best = null, bs = -1;
    for (let k = 0; k < 10; k++) {
      const s = this.nav.randomSpot(false);
      const x = s.cx + 0.5, z = s.cz + 0.5, y = s.vy * VOX + 0.01;
      let near = 1e9;
      for (const o of this.ents) if (o !== e && o.alive) { const q = (o.p.x - x) ** 2 + (o.p.z - z) ** 2; if (q < near) near = q; }
      near = Math.min(near, 900) + this.rnd() * 60;
      if (near > bs) { bs = near; best = { x, y, z }; }
    }
    const cd = e.p.char === e.look.char ? e.p.abCd : 0, ult = e.p.ult, slot = e.p.slot;
    if (e.worn !== e.look) { e.worn = e.look; this.dirtyRoster.add(e); }
    e.p = Object.assign(newState(e.look), best, { abCd: cd, slot, cur: e.look.loadout[slot] });
    e.p.ult = Math.min(ult, CHARS[e.p.char].x.cost);
    e.hp = HP; e.alive = true; e.protect = PROTECT_TICKS; e.firing = 0; e.lastHurtBy = null;
    // dorthin schauen, wo am meisten Platz ist
    e.pitch = 0; e.yaw = 0;
    let far = -1;
    for (let k = 0; k < 12; k++) {
      const y = (k / 12) * Math.PI * 2, h = this.world.raycast(best.x, best.y + 1.4, best.z, -Math.sin(y), 0, -Math.cos(y), 50), t = h ? h.t : 50;
      if (t > far) { far = t; e.yaw = y; }
    }
    e.histTick.fill(-1);
    if (e.queue) { e.queue.length = 0; }
    this.all.u8(EV.SPAWN).u16(e.id).vec(best.x, best.y, best.z).ang(e.yaw);
  }

  // ---------- Hauptschritt ----------
  tick() {
    const T = ++this.tickNo;
    if (!this.inBreak && T >= this.roundEnd) this.endRound();
    else if (this.inBreak && T >= this.breakEnd) this.newRound(true);

    this.nav.run(this.botCount ? 350 : 0);
    for (const e of this.ents) {
      if (e.protect > 0) e.protect--;
      if (e.firing > 0) e.firing--;
      if (e.bot) { if (e.alive) this.step(e, botInput(this, e)); }
      else {
        e.budget = Math.min(e.budget + 1, 12);
        // Normal ein Paket pro Tick, bei Stau bis zu drei, aber nie mehr als die verstrichene Zeit
        let n = e.queue.length > 6 ? 3 : e.queue.length > 2 ? 2 : 1;
        while (n-- > 0 && e.queue.length && e.budget >= 1) {
          const i = e.queue.shift();
          e.budget--; e.lastSeq = i.seq;
          if (e.alive) this.step(e, i);
        }
      }
      if (e.alive) {
        if ((T + e.id * 37) % ULT_PASSIVE === 0) this.charge(e);
        if (e.bodyCd > 0) e.bodyCd--;
        if (e.hp < HP && T - e.hurtAt > REGEN_DELAY) e.hp = Math.min(HP, e.hp + REGEN_PER_TICK);
        const h = (T % HIST);
        e.histTick[h] = T; e.hist[h * 4] = e.p.x; e.hist[h * 4 + 1] = e.p.y; e.hist[h * 4 + 2] = e.p.z; e.hist[h * 4 + 3] = heightOf(e.p);
      } else if (T >= e.respawnAt) this.spawn(e);
    }
    this.stepProjectiles();
    this.stepBodies();
    if (this.smokes.length && this.smokes[0].until <= T) this.smokes.shift();
    for (let i = this.later.length - 1; i >= 0; i--) if (T >= this.later[i].at) { const l = this.later[i]; this.later.splice(i, 1); l.fn(); }

    this.flush();
    if (T % SNAP_EVERY === 0) this.snapshot();
    if (T % 30 === 0 && this.dirtyRoster.size) {
      const m = JSON.stringify({ t: 'roster', list: [...this.dirtyRoster].map((e) => this.row(e)) });
      this.dirtyRoster.clear();
      for (const k of this.players.keys()) this.send(k, m, false);
    }
  }

  step(e, inp) {
    e.yaw = inp.yaw; e.pitch = inp.pitch;
    const spread = spreadOf(e.p, inp);
    const fl = stepPlayer(this.world, e.p, inp);
    if (this.inBreak) return;
    if (fl & 1) this.fire(e, inp, spread);
    if (fl & 2) this.launch(e, 1, CAUSE.NADE);
    if (fl & 32) this.ability(e);
    if (fl & 64) this.ultimate(e);
  }

  // ---------- Schießen ----------
  fire(e, inp, spread) {
    const p = e.p, wi = p.cur, wp = WEAPONS[wi];
    e.firing = 6; e.protect = 0;
    if (wp.kind === 'proj') { this.launch(e, wp.proj, wi); return; }
    const ox = p.x, oy = p.y + eyeOf(p), oz = p.z;
    // Zurückspulen auf das, was der Schütze gesehen hat
    let back = 0;
    if (!e.bot) back = Math.max(0, Math.min(REWIND_MAX, this.tickNo - inp.view));
    const ends = [], hits = new Map();
    for (let i = 0; i < wp.pellets; i++) {
      const d = shotDir(e.yaw, e.pitch, spread, inp.seq + e.id, i, this.d);
      const wh = this.world.raycast(ox, oy, oz, d[0], d[1], d[2], wp.range);
      let t = wh ? wh.t : wp.range, victim = null, head = false, body = false;
      if (this.bodies.list.size) { const b = this.bodies.raycast(ox, oy, oz, d[0], d[1], d[2], t); if (b && b.t < t) { t = b.t; body = true; } }
      for (const o of this.ents) {
        if (o === e || !o.alive) continue;
        const q = this.rewind(o, back);
        const rx = q[0] - ox, rz = q[2] - oz, along = rx * d[0] + (q[1] + 0.9 - oy) * d[1] + rz * d[2];
        if (along < -1 || along > t + 1) continue;
        // Kopf schmaler als der Körper
        const th = rayBox(ox, oy, oz, d, q[0] - 0.22, q[1] + q[3] - 0.42, q[2] - 0.22, q[0] + 0.22, q[1] + q[3] + 0.05, q[2] + 0.22);
        const tb = rayBox(ox, oy, oz, d, q[0] - 0.36, q[1], q[2] - 0.36, q[0] + 0.36, q[1] + q[3] - 0.42, q[2] + 0.36);
        const tt = Math.min(th, tb);
        if (tt < t) { t = tt; victim = o; head = th <= tb + 0.25; }
      }
      const hx = ox + d[0] * t, hy = oy + d[1] * t, hz = oz + d[2] * t;
      ends.push(hx, hy, hz, victim ? 255 : body ? MAT.CONCRETE : wh ? wh.m : 0);
      if (victim) {
        const h = hits.get(victim) || { dmg: 0, head: false, x: hx, y: hy, z: hz };
        const fall = wi === 1 ? Math.max(0.25, 1 - t / 32) : wi === 0 ? Math.max(0.6, 1.1 - t / 110) : wi === 4 ? Math.max(0.45, 1.1 - t / 50) : 1;
        h.dmg += wp.dmg * fall * (head ? wp.head : 1); h.head = h.head || head;
        hits.set(victim, h);
      } else if (wh && !body) {
        if (wp.kind === 'melee') this.carve(q8(hx - wh.nx * 0.2), q8(hy - wh.ny * 0.2), q8(hz - wh.nz * 0.2), HAMMER_CARVE8, e);
        else this.hurtBlock(wh, wp.voxDmg);
      }
    }
    const w = this.all;
    w.u8(EV.SHOT).u16(e.id).u8(wi).u8(wp.pellets);
    for (let i = 0; i < ends.length; i += 4) w.vec(ends[i], ends[i + 1], ends[i + 2]).u8(ends[i + 3]);
    for (const [v, h] of hits) this.damage(v, h.dmg, e, wi, h.head, h.x, h.y, h.z);
  }
  rewind(o, back) {
    const T = this.tickNo - back, a = Math.floor(T), f = T - a;
    const i = ((a % HIST) + HIST) % HIST, j = (i + 1) % HIST;
    const h = o.hist, r = this.rw || (this.rw = [0, 0, 0, 0]);
    if (back < 0.01 || o.histTick[i] !== a) { r[0] = o.p.x; r[1] = o.p.y; r[2] = o.p.z; r[3] = heightOf(o.p); return r; }
    if (o.histTick[j] !== a + 1) { for (let k = 0; k < 4; k++) r[k] = h[i * 4 + k]; return r; }
    for (let k = 0; k < 4; k++) r[k] = h[i * 4 + k] * (1 - f) + h[j * 4 + k] * f;
    return r;
  }
  hurtBlock(h, dmg) {
    const m = MATS[h.m];
    if (!m || !m.hard) return;
    const i = this.world.idx(h.x, h.y, h.z);
    const s = (this.voxDmg.get(i) || 0) + dmg;
    if (s < m.hard) { this.voxDmg.set(i, s); return; }
    this.voxDmg.delete(i);
    this.carve(h.x * 8 + 4, h.y * 8 + 4, h.z * 8 + 4, 0, null);
  }

  // ---------- Zerstörung ----------
  /* Im selben Ereignis steht, welche abgelösten Stücke zu Körpern werden. Der Rest zerbröselt. */
  carve(x8, y8, z8, r8, owner) {
    const res = this.world.carve(x8, y8, z8, r8), made = [];
    this.loosen(res, made, owner);
    this.all.u8(EV.CARVE).u16(x8).u16(y8).u16(z8).u8(r8).u16(made.length / 2);
    for (const v of made) this.all.u16(v);
  }
  loosen(res, made, owner) {
    res.comps.forEach((comp, i) => { const id = this.bodies.add(comp, owner); if (id) made.push(i, id); });
    if (res.removed.length) this.statics.touch(res.removed, owner);
  }
  cells(list) { this.all.u16(list.length); for (const i of list) this.all.u32(i); }
  /* Die Statik gibt nach: diese Blöcke brechen */
  fail(cells, owner) {
    cells = cells.slice(0, 4000);
    const res = this.world.cut(cells), made = [];
    this.loosen(res, made, this.present(owner));
    this.all.u8(EV.FAIL); this.cells(cells);
    this.all.u16(made.length / 2);
    for (const v of made) this.all.u16(v);
  }
  stepBodies() {
    this.statics.step();
    if (!this.bodies.list.size) return;
    this.bodies.step();
    if (this.inBreak) return;
    for (const e of this.ents) {
      if (!e.alive) continue;
      const h = this.bodies.hits(e.p.x, e.p.y, e.p.z, heightOf(e.p));
      if (!h) continue;
      const k = Math.min(9, 2 + h.speed);
      e.p.vx += h.nx * k * 0.35; e.p.vz += h.nz * k * 0.35;
      if (h.speed < 2.5 || e.bodyCd > 0) continue;
      e.bodyCd = 14;
      this.damage(e, Math.min(150, h.speed * 9), this.present(h.owner) || e, CAUSE.CRUSH, false, e.p.x, e.p.y + 1.4, e.p.z);
    }
  }
  present(o) { return o && this.byId.get(o.id) === o ? o : null; }
  /* Ein Trümmerstück liegt still und wird wieder Teil der Welt */
  bake(id, pose, body) {
    this.statics.adopt(bakeBody(this.world, body, pose));
    const w = this.all.u8(EV.BAKE).u16(id);
    for (let i = 0; i < 7; i++) w.f32(pose[i]);
    this.unstick();
  }
  unstick() {
    for (const e of this.ents) {
      if (!e.alive || !overlaps(this.world, e.p.x, e.p.y, e.p.z, heightOf(e.p))) continue;
      let ok = false;
      for (let k = 1; k <= 14 && !ok; k++) if (!overlaps(this.world, e.p.x, e.p.y + k * VOX, e.p.z, heightOf(e.p))) { e.p.y += k * VOX; e.p.vy = 0; ok = true; }
      if (!ok) this.damage(e, 999, this.present(e.lastHurtBy) || e, CAUSE.CRUSH, false, e.p.x, e.p.y + 1, e.p.z);
    }
  }
  /* Blöcke setzen, aber nie in Spieler hinein */
  build(cells, mat) {
    const ok = [];
    for (const [x, y, z] of cells) {
      if (x < 2 || z < 2 || x >= W - 2 || z >= D - 2 || y < 1 || y >= H || this.world.get(x, y, z)) continue;
      const ax = x * VOX, ay = y * VOX, az = z * VOX;
      let hit = false;
      for (const e of this.ents) if (e.alive && e.p.x + 0.36 > ax && e.p.x - 0.36 < ax + VOX && e.p.z + 0.36 > az && e.p.z - 0.36 < az + VOX && e.p.y < ay + VOX && e.p.y + 1.8 > ay) { hit = true; break; }
      if (!hit) { this.world.set(x, y, z, mat); ok.push(this.world.idx(x, y, z)); }
    }
    this.statics.adopt(ok.flatMap((i) => [i, mat]));
    this.all.u8(EV.BUILD).u8(mat).u16(ok.length);
    for (const i of ok) this.all.u32(i);
  }

  // ---------- Fähigkeiten ----------
  charge(e) { e.p.ult = Math.min(CHARS[e.p.char].x.cost, e.p.ult + 1); }
  aimPoint(e, max) {
    const p = e.p, d = shotDir(e.yaw, e.pitch, 0, 0, 0, [0, 0, 0]), oy = p.y + eyeOf(p);
    const h = this.world.raycast(p.x, oy, p.z, d[0], d[1], d[2], max), t = h ? Math.max(0, h.t - 0.1) : max;
    return [p.x + d[0] * t, Math.max(0.5, oy + d[1] * t), p.z + d[2] * t];
  }
  abil(kind, e, x, y, z, extra = 0) { this.all.u8(EV.ABIL).u8(kind).u16(e.id).vec(x, y, z).ang(e.yaw).u16(extra); }
  ability(e) {
    const p = e.p, kind = p.char * 2;
    e.protect = 0;
    if (kind === ABIL.WALL) {
      const fx = -Math.sin(e.yaw), fz = -Math.cos(e.yaw), cells = [], seen = new Set();
      for (let i = -12; i <= 12; i++) for (let k = 0; k < 2; k++) {
        const x = Math.floor((p.x + fx * (2.6 + k * 0.25) - fz * i * 0.24) / VOX), z = Math.floor((p.z + fz * (2.6 + k * 0.25) + fx * i * 0.24) / VOX);
        if (seen.has(x + z * W)) continue;
        seen.add(x + z * W);
        const foot = Math.floor(p.y / VOX + 0.1);
        let y = foot + 3;
        while (y > foot - 6 && !this.world.get(x, y - 1, z)) y--;
        if (y <= foot - 6) continue;
        for (let yy = y; yy < foot + 6; yy++) cells.push([x, yy, z]);
      }
      this.build(cells, MAT.BRICK);
      this.abil(kind, e, p.x + fx * 2.7, p.y, p.z + fz * 2.7);
    } else if (kind === ABIL.HOOK) this.abil(kind, e, p.hx, p.hy, p.hz);
    else if (kind === ABIL.LEAP) {
      this.abil(kind, e, p.x, p.y, p.z);
      for (const o of this.ents) {
        if (o === e || !o.alive) continue;
        const dx = o.p.x - p.x, dz = o.p.z - p.z, r = Math.sqrt(dx * dx + dz * dz);
        if (r > 4.5 || Math.abs(o.p.y - p.y) > 2.5) continue;
        const k = 9 / Math.max(0.6, r);
        o.p.vx += dx * k; o.p.vz += dz * k; o.p.vy += 5; o.p.ground = false;
        this.damage(o, 30, e, CAUSE.ABILITY, false, o.p.x, o.p.y + 1, o.p.z);
      }
    } else if (kind === ABIL.SCAN) { this.abil(kind, e, p.x, p.y, p.z); this.reveal(e, SCAN.radius, SCAN.ticks); }
    else {
      const [x, y, z] = this.aimPoint(e, SMOKE.range);
      this.smokes.push({ id: e.id, x, y, z, until: this.tickNo + SMOKE.ticks });
      this.abil(kind, e, x, y, z, SMOKE.ticks);
    }
  }
  ultimate(e) {
    const p = e.p, kind = p.char * 2 + 1;
    e.protect = 0;
    if (kind === ABIL.BUNKER) {
      const cx = Math.floor(p.x / VOX), cz = Math.floor(p.z / VOX), y0 = Math.floor(p.y / VOX + 0.1), cells = [];
      const bx = Math.sin(e.yaw), bz = Math.cos(e.yaw), side = Math.abs(bx) > Math.abs(bz);   // Tür nach hinten
      for (let y = 0; y <= 6; y++) for (let x = -5; x <= 5; x++) for (let z = -5; z <= 5; z++) {
        const ex = Math.abs(x) === 5, ez = Math.abs(z) === 5;
        if (y < 6 && !ex && !ez) continue;
        if (y === 3 && !(ex && ez) && (ex ? Math.abs(z) < 4 : Math.abs(x) < 4)) continue;     // Schießscharte
        if (y < 4 && (side ? x === (bx > 0 ? 5 : -5) && Math.abs(z) < 2 : z === (bz > 0 ? 5 : -5) && Math.abs(x) < 2)) continue;
        cells.push([cx + x, y0 + y, cz + z]);
      }
      this.build(cells, MAT.CONCRETE);
      this.abil(kind, e, p.x, p.y, p.z);
    } else if (kind === ABIL.BALL) {
      const [x, y, z] = this.aimPoint(e, 90);
      this.abil(kind, e, x, y, z, BALL_DELAY);
      this.later.push({ at: this.tickNo + BALL_DELAY, fn: () => this.drop(e, 4, x, 46, z, 3) });
    } else if (kind === ABIL.CARPET) {
      const fx = -Math.sin(e.yaw), fz = -Math.cos(e.yaw);
      this.abil(kind, e, p.x, p.y, p.z, 40);
      for (let i = 0; i < 7; i++) {
        const x = p.x + fx * (5 + i * 4), z = p.z + fz * (5 + i * 4);
        if (x < 1.5 || z < 1.5 || x > W * VOX - 1.5 || z > D * VOX - 1.5) break;
        this.later.push({ at: this.tickNo + 40 + i * 9, fn: () => this.drop(e, 5, x, 36, z, 0) });
      }
    } else if (kind === ABIL.PLAN) { this.abil(kind, e, p.x, p.y, p.z); this.reveal(e, 1e3, SCAN.planTicks); }
    else {
      this.abil(kind, e, p.x, p.y, p.z);
      e.hp = HP; p.shield = COAT.shield; p.haste = COAT.ticks;
    }
  }
  reveal(e, radius, ticks) {
    if (!e.priv) return;
    const l = this.ents.filter((o) => o !== e && o.alive && (o.p.x - e.p.x) ** 2 + (o.p.z - e.p.z) ** 2 < radius * radius);
    e.priv.u8(EV.REVEAL).u16(ticks).u16(l.length);
    for (const o of l) e.priv.u16(o.id);
  }
  /* Freie Sicht für Bots: Wände und Farbnebel */
  sees(ax, ay, az, bx, by, bz) {
    for (const s of this.smokes) {
      const dx = bx - ax, dy = by - ay, dz = bz - az, l2 = dx * dx + dy * dy + dz * dz;
      const t = Math.max(0, Math.min(1, ((s.x - ax) * dx + (s.y - ay) * dy + (s.z - az) * dz) / l2));
      if ((ax + dx * t - s.x) ** 2 + (ay + dy * t - s.y) ** 2 + (az + dz * t - s.z) ** 2 < 16) return false;
    }
    return this.world.clearLine(ax, ay, az, bx, by, bz);
  }

  // ---------- Geschosse ----------
  launch(e, kind, cause) {
    const p = e.p, d = shotDir(e.yaw, e.pitch, 0, 0, 0, [0, 0, 0]), k = PROJ[kind];
    e.protect = 0;
    const lob = kind === 1 || kind === 3;
    this.shoot({
      kind, e, cause, x: p.x, y: p.y + eyeOf(p), z: p.z,
      vx: d[0] * k.speed + (lob ? p.vx * 0.5 : 0), vy: d[1] * k.speed + (lob ? 2.5 : 0), vz: d[2] * k.speed + (lob ? p.vz * 0.5 : 0),
    });
  }
  drop(e, kind, x, y, z, pierce) {
    if (this.present(e) && !this.inBreak) this.shoot({ kind, e, cause: CAUSE.ABILITY, x, y, z, vx: 0, vy: -PROJ[kind].speed, vz: 0, pierce });
  }
  shoot(g) {
    g.id = this.nextProj; g.t = 0; g.left = PROJ[g.kind].bounces || 0;
    this.nextProj = (this.nextProj % 65000) + 1;
    this.projs.set(g.id, g);
    this.all.u8(EV.PROJ).u16(g.id).u16(g.e.id).u8(g.kind).f32(g.x).f32(g.y).f32(g.z).f32(g.vx).f32(g.vy).f32(g.vz);
  }
  endProj(g) { this.projs.delete(g.id); this.all.u8(EV.PROJ_END).u16(g.id); }
  moved(g) { this.all.u8(EV.PMOVE).u16(g.id).f32(g.x).f32(g.y).f32(g.z).f32(g.vx).f32(g.vy).f32(g.vz); }
  stepProjectiles() {
    for (const g of this.projs.values()) {
      const k = PROJ[g.kind];
      g.t++;
      if (g.kind === 1) { stepNade(this.world, g); if (g.t >= k.fuse) this.explode(g); continue; }
      if (g.kind === 3 && g.stuck) {
        if (g.t >= k.fuse) this.explode(g);
        else if (!this.world.get(g.sx, g.sy, g.sz)) { g.stuck = false; this.moved(g); }
        continue;
      }
      if (g.kind === 3) g.vy -= k.gravity * DT;
      const v = Math.sqrt(g.vx * g.vx + g.vy * g.vy + g.vz * g.vz) || 1, l = v * DT;
      const dx = g.vx / v, dy = g.vy / v, dz = g.vz / v;
      const h = this.world.raycast(g.x, g.y, g.z, dx, dy, dz, l);
      let t = h ? Math.max(0, h.t - 0.03) : l, hit = !!h, who = null;
      if (this.bodies.list.size && g.kind !== 3) { const b = this.bodies.raycast(g.x, g.y, g.z, dx, dy, dz, t); if (b && b.t < t) { t = b.t; hit = true; } }
      if (g.kind !== 3) for (const o of this.ents) {
        if (!o.alive || (o === g.e && (g.kind !== 2 || g.left === k.bounces))) continue;
        const q = o.p, m = g.kind === 4 ? 1.6 : g.kind === 2 ? 0.45 : 0.5;
        const tt = rayBox(g.x, g.y, g.z, [dx, dy, dz], q.x - m, q.y - 0.1, q.z - m, q.x + m, q.y + heightOf(q) + 0.1, q.z + m);
        if (tt < t) { t = tt; hit = true; who = o; }
      }
      g.x += dx * t; g.y += dy * t; g.z += dz * t;
      if (!hit) {
        if (g.t > k.life || g.y > H * VOX + 60 || g.y < 0) this.endProj(g);
        if (g.kind === 3 && g.t >= k.fuse) this.explode(g);
        continue;
      }
      if (g.kind === 3) { g.stuck = true; g.sx = h.x; g.sy = h.y; g.sz = h.z; g.vx = g.vy = g.vz = 0; this.moved(g); }
      else if (g.kind === 2) {
        if (who) {
          const head = g.y > who.p.y + heightOf(who.p) - 0.42;
          this.damage(who, k.dmg * (head ? 1.5 : 1), g.e, g.cause, head, g.x, g.y, g.z); this.endProj(g);
        } else if (!h || g.left-- <= 0) this.endProj(g);
        else {
          this.carve(q8(g.x - h.nx * 0.2), q8(g.y - h.ny * 0.2), q8(g.z - h.nz * 0.2), Math.round(k.carve * 8), g.e);
          if (h.nx) g.vx = -g.vx; if (h.ny) g.vy = -g.vy; if (h.nz) g.vz = -g.vz;
          this.moved(g);
        }
      } else if (g.pierce-- > 0 && g.y > 2.6) this.blast(g); // die Abrisskugel schlägt durch mehrere Etagen
      else this.explode(g);
    }
  }
  explode(g) { this.endProj(g); this.blast(g); }
  blast(g) {
    const k = PROJ[g.kind], own = this.present(g.e);
    for (const e of this.ents) {
      if (!e.alive) continue;
      const h = heightOf(e.p), cy = e.p.y + h * 0.5;
      const dx = e.p.x - g.x, dy = cy - g.y, dz = e.p.z - g.z, r = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (r > k.radius + 0.5) continue;
      let f = Math.min(1, 1.15 - r / (k.radius + 0.5));
      if (!this.world.clearLine(g.x, g.y, g.z, e.p.x, cy, e.p.z)) f *= 0.45;
      const push = 11 * f / Math.max(0.5, r);
      e.p.vx += dx * push; e.p.vz += dz * push; e.p.vy += Math.max(0.3, dy) * push * 0.8 + 3 * f; e.p.ground = false;
      const dmg = k.dmg * f * (e === own ? 0.4 : 1);
      if (dmg > 1) this.damage(e, dmg, own || e, g.cause, false, e.p.x, cy, e.p.z);
    }
    this.bodies.blast(g.x, g.y, g.z, k.radius, k.carve);
    this.carve(q8(g.x), q8(g.y), q8(g.z), Math.round(k.carve * 8), own);
  }

  damage(v, dmg, from, cause, head, x, y, z) {
    if (!v.alive || v.protect > 0 || this.inBreak) return;
    if (from.bot && !v.bot) dmg *= 0.55;      // Bots sollen nerven, nicht frusten
    if (v.p.shield > 0) { const a = Math.min(v.p.shield, dmg); v.p.shield -= a; v.hp -= dmg - a; } else v.hp -= dmg;
    v.hurtAt = this.tickNo;
    if (from !== v) v.lastHurtBy = from;
    if (v.brain && from !== v && (!v.brain.target || v.brain.seen < 60)) { v.brain.target = from; v.brain.seen = 118; v.brain.react = 16; }
    const dead = v.hp <= 0;
    if (from.priv && from !== v) from.priv.u8(EV.HIT).u16(v.id).u8(Math.min(255, Math.round(dmg))).u8((head ? 1 : 0) | (dead ? 2 : 0)).vec(x, y, z);
    if (v.priv) v.priv.u8(EV.DMG).u16(from.id).u8(Math.min(255, Math.round(dmg))).vec(from.p.x, from.p.y, from.p.z);
    if (dead) this.kill(v, from, cause, head);
  }
  kill(v, from, cause, head) {
    // Wer sich selbst in die Luft jagt, schenkt dem letzten Angreifer den Punkt
    if (from === v && v.lastHurtBy && this.byId.get(v.lastHurtBy.id) === v.lastHurtBy) from = v.lastHurtBy;
    v.alive = false; v.hp = 0; v.d++; v.streak = 0; v.diedAt = this.tickNo;
    v.respawnAt = this.tickNo + (v.bot ? 120 + Math.floor(this.rnd() * 120) : RESPAWN_TICKS);
    if (from !== v) { from.k++; from.streak++; this.charge(from); if (!from.bot) this.onStat({ uid: from.uid, name: from.name, k: 1, d: 0, s: 0, bot: v.bot }); }
    if (!v.bot) this.onStat({ uid: v.uid, name: v.name, k: 0, d: 1, s: 0 });
    this.dirtyRoster.add(v); this.dirtyRoster.add(from);
    this.all.u8(EV.KILL).u16(from.id).u16(v.id).u8(cause | (head ? 128 : 0)).u8(Math.min(255, from.streak));
    if (!v.bot && from !== v) {
      const kid = from.id;
      this.later.push({ at: this.tickNo + 14, fn: () => this.killcam(v, kid) });
    }
  }

  // ---------- Senden ----------
  flush() {
    const pub = this.all.o ? this.all.b.subarray(0, this.all.o) : null;
    for (const [id, e] of this.players) {
      const n = (pub ? pub.length : 0) + e.priv.o;
      if (!n) continue;
      const m = new Uint8Array(5 + n);
      m[0] = S.EVENTS; new DataView(m.buffer).setUint32(1, this.tickNo, true);
      if (pub) m.set(pub, 5);
      if (e.priv.o) m.set(e.priv.b.subarray(0, e.priv.o), 5 + (pub ? pub.length : 0));
      e.priv.o = 0;
      this.send(id, m, false);
    }
    this.all.o = 0;
  }
  snapshot() {
    // Alle Figuren einmal kodieren, danach pro Spieler nur noch kopieren
    const w = new Writer(this.ents.length * ENT_BYTES + 16), ids = [];
    for (const e of this.ents) if (e.alive) { writeEnt(w, e); ids.push(e); }
    const f = { buf: w.b.subarray(0, w.o), ids: ids.map((e) => e.id), xz: new Float32Array(ids.flatMap((e) => [e.p.x, e.p.z])) };
    this.frames.push(f);
    if (this.frames.length > KC_FRAMES) this.frames.shift();
    let poses = null;
    if (this.bodies.list.size) { const q = new Writer(1024).u8(S.BODIES).u32(this.tickNo); this.bodies.writePoses(q); poses = q.done(); }
    const phase = (this.tickNo / SNAP_EVERY) | 0;
    for (const [id, e] of this.players) {
      const o = new Writer(64 + f.buf.length);
      o.u8(S.SNAP).u32(this.tickNo).u32(e.lastSeq);
      writeSelf(o, e);
      for (let i = 0; i < ids.length; i++) {
        const q = ids[i];
        if (q === e) continue;
        const dx = q.p.x - e.p.x, dz = q.p.z - e.p.z;
        // Weit weg reicht jeder dritte Snapshot
        if (dx * dx + dz * dz > NEAR2 && (phase + q.id) % 3) continue;
        o.bytes(f.buf.subarray(i * ENT_BYTES, (i + 1) * ENT_BYTES));
      }
      this.send(id, o.done(), true);
      if (poses) this.send(id, poses, true);
    }
  }
  killcam(v, killer) {
    if (v.alive || !this.players.has(v.conn)) return;
    const w = new Writer(32768);
    w.u8(S.KILLCAM).u16(killer).u16(v.id).u8(this.frames.length);
    for (const f of this.frames) {
      const at = f.ids.indexOf(killer), pick = [];
      if (at >= 0) {
        pick.push(at);
        const kx = f.xz[at * 2], kz = f.xz[at * 2 + 1];
        for (let i = 0; i < f.ids.length && pick.length < 40; i++) if (i !== at && (f.xz[i * 2] - kx) ** 2 + (f.xz[i * 2 + 1] - kz) ** 2 < 1600) pick.push(i);
      }
      w.u8(pick.length);
      for (const i of pick) w.bytes(f.buf.subarray(i * ENT_BYTES, (i + 1) * ENT_BYTES));
    }
    this.send(v.conn, w.done(), false);
  }
}

const q8 = (v) => Math.max(0, Math.min(65535, Math.round((v / VOX) * 8)));

export function rayBox(ox, oy, oz, d, x0, y0, z0, x1, y1, z1) {
  let a = 0, b = 1e9;
  for (let i = 0; i < 3; i++) {
    const o = i === 0 ? ox : i === 1 ? oy : oz, lo = i === 0 ? x0 : i === 1 ? y0 : z0, hi = i === 0 ? x1 : i === 1 ? y1 : z1, v = d[i];
    if (Math.abs(v) < 1e-9) { if (o < lo || o > hi) return 1e9; continue; }
    let t0 = (lo - o) / v, t1 = (hi - o) / v;
    if (t0 > t1) { const t = t0; t0 = t1; t1 = t; }
    if (t0 > a) a = t0;
    if (t1 < b) b = t1;
    if (a > b) return 1e9;
  }
  return a;
}
