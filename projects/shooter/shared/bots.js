/* Bots: Laufwege über Distanzfelder, dazu ein bisschen Ziel- und Schießverhalten.
   Die Felder werden häppchenweise gerechnet, damit kein Tick aus dem Takt gerät. */
import { W, H, D, VOX, GROUND, BTN, WEAPONS, NONE } from './const.js';
import { eyeOf, heightOf } from './physics.js';

const NX = W / 2, NZ = D / 2, NC = NX * NZ;
const FIELDS = 8;
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

const FIRST = ['Bagger', 'Polier', 'Kran', 'Mörtel', 'Schaufel', 'Beton', 'Dübel', 'Kelle', 'Gerüst', 'Schutt', 'Ziegel', 'Hammer', 'Estrich', 'Zement', 'Wasserwaage', 'Leiter', 'Balken', 'Fugen', 'Presslufthammer', 'Raufaser'];
const LAST = ['Berta', 'Piet', 'Ute', 'Kalle', 'Hilde', 'Olli', 'Moni', 'Horst', 'Gitte', 'Rudi', 'Elke', 'Manni', 'Uschi', 'Jupp', 'Heinz', 'Lotte', 'Ingo', 'Trude', 'Bernd', 'Frieda'];
export const botName = (n) => `${FIRST[(n * 7) % FIRST.length]}-${LAST[(n * 11 + ((n / 20) | 0)) % LAST.length]}`;

export class Nav {
  /* area: [von, bis] in Laufzellen, goal() liefert gewünschte Ziele { cx, vy, cz, kind, ... } oder null */
  constructor(world, rnd, area, goal) {
    this.world = world; this.rnd = rnd; this.area = area || [2, NX - 3]; this.goal = goal || (() => null);
    this.fields = [];
    this.queue = new Int32Array(NC * H);
    this.job = null; this.turn = 0;
    for (let i = 0; i < FIELDS; i++) this.fields.push(null);
  }

  solid(x, y, z) { return this.world.get(x, y, z) !== 0; }

  /* Kann man in Zelle (cx,cz) auf Höhe vy stehen? */
  free(cx, vy, cz) {
    const x = cx * 2, z = cz * 2;
    for (let y = vy; y < vy + 4; y++) {
      if (y >= H) return true;
      if (this.solid(x, y, z) || this.solid(x + 1, y, z) || this.solid(x, y, z + 1) || this.solid(x + 1, y, z + 1)) return false;
    }
    return true;
  }
  floor(cx, vy, cz) {
    const x = cx * 2, z = cz * 2, y = vy - 1;
    return this.solid(x, y, z) || this.solid(x + 1, y, z) || this.solid(x, y, z + 1) || this.solid(x + 1, y, z + 1);
  }
  stand(cx, vy, cz) { return vy > 0 && vy < H && this.floor(cx, vy, cz) && this.free(cx, vy, cz); }

  randomSpot(high) {
    for (let k = 0; k < 200; k++) {
      const [a, b] = this.area, n = b - a + 1, cx = a + Math.floor(this.rnd() * n), cz = a + Math.floor(this.rnd() * n);
      const from = high ? GROUND + Math.floor(this.rnd() * 26) : GROUND - 2;
      for (let vy = from; vy < Math.min(H - 5, from + 12); vy++) if (this.stand(cx, vy, cz)) return { cx, vy, cz };
    }
    return { cx: 48, vy: GROUND, cz: 6 };
  }

  /* Begehbare Zelle an oder unter einer Stelle in Metern, sonst null */
  near(x, y, z) {
    const cx = Math.floor(x), cz = Math.floor(z), top = Math.min(H - 5, Math.round(y / VOX) + 1);
    for (const [dx, dz] of [[0, 0], ...DIRS]) for (let vy = top; vy > Math.max(0, top - 14); vy--) if (this.stand(cx + dx, vy, cz + dz)) return { cx: cx + dx, vy, cz: cz + dz };
    return null;
  }

  /* Höchstens `budget` Knoten weiterrechnen */
  run(budget) {
    if (!this.job) {
      const t = this.goal() || this.randomSpot(this.rnd() < 0.55);
      const dist = new Int16Array(NC * H).fill(-1);
      const s = t.cx + t.cz * NX + t.vy * NC;
      dist[s] = 0; this.queue[0] = s;
      this.job = { dist, head: 0, tail: 1, t };
    }
    const j = this.job, q = this.queue, dist = j.dist;
    while (j.head < j.tail && budget-- > 0) {
      const n = q[j.head++];
      const cx = n % NX, cz = ((n / NX) | 0) % NZ, vy = (n / NC) | 0, d = dist[n] + 1;
      for (let k = 0; k < 4; k++) {
        const ax = cx + DIRS[k][0], az = cz + DIRS[k][1];
        if (ax < 0 || az < 0 || ax >= NX || az >= NZ) continue;
        for (let dy = -2; dy <= 8; dy++) {
          const ay = vy + dy;
          if (ay < 1 || ay >= H) continue;
          const m = ax + az * NX + ay * NC;
          if (dist[m] >= 0 || !this.stand(ax, ay, az)) continue;
          // von oben herunter: über dem Ziel muss frei sein
          if (dy > 0 && !this.columnFree(cx, vy + 4, ay + 3, cz)) break;
          dist[m] = d; q[j.tail++] = m;
        }
      }
    }
    if (j.head >= j.tail) {
      // Ziele in abgeschlossenen Ecken verwerfen
      if (j.tail > 1500) { this.fields[this.turn] = { dist, t: j.t }; this.turn = (this.turn + 1) % FIELDS; }
      this.job = null;
    }
  }
  columnFree(cx, y0, y1, cz) {
    const x = cx * 2, z = cz * 2;
    for (let y = y0; y <= y1 && y < H; y++) if (this.solid(x, y, z) || this.solid(x + 1, y, z) || this.solid(x, y, z + 1) || this.solid(x + 1, y, z + 1)) return false;
    return true;
  }

  at(field, cx, vy, cz) {
    if (cx < 0 || cz < 0 || cx >= NX || cz >= NZ) return -1;
    for (const o of [0, 1, -1, 2, -2]) {
      const y = vy + o;
      if (y < 0 || y >= H) continue;
      const d = field.dist[cx + cz * NX + y * NC];
      if (d >= 0) return d;
    }
    return -1;
  }

  /* Nächste Zelle in Richtung Ziel, null wenn angekommen oder ohne Weg */
  next(fi, p, out) {
    const f = this.fields[fi];
    if (!f) return null;
    const cx = Math.floor(p.x), cz = Math.floor(p.z), vy = Math.round(p.y / VOX);
    let cur = this.at(f, cx, vy, cz);
    if (cur >= 0 && cur < 3) return null;
    let best = cur < 0 ? 32000 : cur, found = false;
    for (let k = 0; k < 4; k++) {
      const ax = cx + DIRS[k][0], az = cz + DIRS[k][1];
      if (ax < 0 || az < 0 || ax >= NX || az >= NZ) continue;
      for (let y = Math.min(H - 1, vy + 2); y >= Math.max(1, vy - 8); y--) {
        const d = f.dist[ax + az * NX + y * NC];
        if (d >= 0 && d < best) { best = d; out.x = ax + 0.5; out.z = az + 0.5; out.up = y - vy; found = true; }
      }
    }
    return found ? out : null;
  }
}

export function newBrain(rnd, level = 1) {
  return {
    field: -1, target: null, seen: 0, react: 0, fresh: 0, skill: [0, 0.1, 0.5][level] + rnd() * [0.25, 0.6, 0.45][level], slot: 0, slotT: 0, item: null, itemT: 0,
    strafe: 1, strafeT: 0, stuck: 0, lx: 0, lz: 0, giveUp: 0, errX: 0, errY: 0, wx: 0, wz: 0,
    inp: { seq: 0, btn: 0, f: 0, s: 0, yaw: 0, pitch: 0, weapon: 0, view: 0 }, wp: { x: 0, z: 0, up: 0 }, think: Math.floor(rnd() * 12),
  };
}

const wrap = (a) => { a = (a + Math.PI) % (Math.PI * 2); if (a < 0) a += Math.PI * 2; return a - Math.PI; };

export function botInput(arena, e) {
  const b = e.brain, p = e.p, inp = b.inp, rnd = arena.rnd, world = arena.world;
  inp.seq++; inp.btn = 0; inp.f = 0; inp.s = 0;
  if (--b.think <= 0) { b.think = 12; look(arena, e); }

  const t = b.target && b.target.alive ? b.target : null;
  let yaw = e.yaw, pitch = e.pitch, engaged = false;
  if (t && b.seen > 0) {
    b.seen--;
    if (b.react > 0) b.react--;
    if (b.fresh > 0) b.fresh--;
    const dx = t.p.x - p.x, dz = t.p.z - p.z;
    const dist = Math.sqrt(dx * dx + dz * dz) + 0.01;
    const dy = t.p.y + heightOf(t.p) * 0.62 - (p.y + eyeOf(p));
    if (inp.seq % 24 === 0) {
      // Zielfehler: größer bei schnellen Gegnern, direkt nach dem Entdecken und auf Distanz
      const tv = Math.sqrt(t.p.vx * t.p.vx + t.p.vz * t.p.vz);
      const err = (1.15 - b.skill) * (0.045 + Math.min(0.06, tv * 0.006) + (t.p.ground ? 0 : 0.02)) * (b.fresh > 0 ? 1.8 : 1);
      b.errX = (rnd() - 0.5) * 2 * err; b.errY = (rnd() - 0.5) * err;
    }
    yaw = Math.atan2(-dx, -dz) + b.errX; pitch = Math.atan2(dy, dist) + b.errY;
    engaged = true;
    if (e.rocketT > 0) { if (--e.rocketT === 0) b.slotT = 0; }
    else if (dist > 9 && dist < 40 && rnd() < arena.botRocketChance) { e.rocketT = 70; b.slotT = 0; }
    if (--b.slotT <= 0 || !usable(p, b.slot)) { b.slot = choose(e, dist, b.skill); b.slotT = 25; }
    inp.weapon = b.slot;
    const wp = WEAPONS[p.loadout[b.slot]], melee = wp.kind === 'melee', boom = wp.id === 'rocket' || wp.id === 'sticky';
    const off = Math.abs(wrap(yaw - e.yaw)) + Math.abs(pitch - e.pitch);
    if (b.react === 0 && off < 0.09 && b.seen > 100) {
      // Dauerfeuer in kurzen Stößen
      if (melee ? dist < 3.4 : wp.interval > 12 ? !(boom && dist < 4.5) : (inp.seq + e.id * 13) % 60 < 14 + b.skill * 18) inp.btn |= BTN.FIRE;
      if (wp.id === 'sniper') inp.btn |= BTN.ZOOM;
    }
    if (b.strafeT-- <= 0) { b.strafeT = 20 + rnd() * 50; b.strafe = rnd() < 0.5 ? -1 : 1; if (rnd() < 0.18) inp.btn |= BTN.JUMP; }
    inp.s = b.strafe * 0.9;
    inp.f = dist > 16 ? 0.7 : dist < (boom ? 9 : 5) ? -0.6 : 0;
    if (melee) { inp.f = dist > 1.6 ? 1 : 0; inp.s *= dist > 6 ? 0.5 : 0.25; }
    else if (dist > (RANGE[wp.id] || 40)) inp.f = 1;
    if (dist > 8 && dist < 24 && rnd() < arena.botNadeChance) { inp.btn |= BTN.NADE; pitch += 0.25; }
    if (p.abCd === 0 && p.char !== 1 && p.char !== 3 && b.react === 0 && rnd() < arena.botAbilityChance) inp.btn |= BTN.ABILITY;
    if (p.ult > 4 && b.react === 0 && rnd() < arena.botAbilityChance * 1.5) inp.btn |= BTN.ULT;
  }

  // Laufen
  const loot = !engaged || b.item ? wantItem(arena, e) : null;
  if (loot && !engaged) {
    const dx = loot.x - p.x, dz = loot.z - p.z;
    yaw = Math.atan2(-dx, -dz); pitch *= 0.9;
    inp.f = Math.abs(wrap(yaw - e.yaw)) < 1 ? 1 : 0.1;
    if (dx * dx + dz * dz < 1.2 && b.itemT > 40) inp.btn |= BTN.USE;
  } else if (!engaged) {
    if (b.field < 0) b.field = pickField(arena, e);
    if (inp.seq % 4 === 0 || !b.has) b.has = arena.nav.next(b.field, p, b.wp) !== null;
    if (!b.has) { b.field = -1; b.giveUp++; }
    if (b.has) {
      b.giveUp = 0;
      const dx = b.wp.x - p.x, dz = b.wp.z - p.z;
      yaw = Math.atan2(-dx, -dz); pitch *= 0.9;
      const off = Math.abs(wrap(yaw - e.yaw));
      inp.f = off < 1.2 ? 1 : 0.2;
      if (b.wp.up >= 2 && b.stuck > 4) inp.btn |= BTN.JUMP;
    } else if (b.giveUp > 30) { inp.f = 1; yaw = e.yaw + (rnd() < 0.05 ? 1.5 : 0); }
    if (inp.seq % 40 === 0) b.slot = choose(e, 20, b.skill);
    inp.weapon = b.slot;
    if (p.ammo[p.slot] < WEAPONS[p.cur].mag * 0.3) inp.btn |= BTN.RELOAD;
  }
  // Festgelaufen?
  const mv = Math.abs(p.x - b.lx) + Math.abs(p.z - b.lz);
  b.lx = p.x; b.lz = p.z;
  if ((inp.f || inp.s) && mv < 0.03) b.stuck++; else b.stuck = Math.max(0, b.stuck - 2);
  if (b.stuck > 14 && b.stuck % 20 < 3) inp.btn |= BTN.JUMP;
  if (b.stuck > 90) { b.stuck = 0; b.field = -1; b.strafe *= -1; }

  // Drehen mit begrenztem Tempo
  const rate = engaged ? 0.045 + b.skill * 0.075 : 0.14;
  const dyaw = wrap(yaw - e.yaw), dp = pitch - e.pitch;
  inp.yaw = e.yaw + Math.max(-rate, Math.min(rate, dyaw));
  inp.pitch = Math.max(-1.4, Math.min(1.4, e.pitch + Math.max(-rate, Math.min(rate, dp))));
  return inp;
}

const RANGE = { shotgun: 14, smg: 30, saw: 28, sticky: 18 };
const usable = (p, s) => p.loadout[s] !== NONE && (p.ammo[s] > 0 || p.reserve[s] > 0);
/* Welcher Platz passt zur Entfernung? Leere Plätze und leere Waffen fallen raus. */
function choose(e, dist, skill) {
  const p = e.p;
  let best = 0, bs = -1;
  for (let s = 0; s < 4; s++) {
    if (!usable(p, s)) continue;
    let v = 1;
    switch (WEAPONS[p.loadout[s]].id) {
      case 'rifle': v = 3; break;
      case 'smg': v = dist < 26 ? 3.1 : 1.4; break;
      case 'revolver': v = 2.8; break;
      case 'shotgun': v = dist < 9 ? 4 : dist < 18 ? 1.2 : 0.2; break;
      case 'sniper': v = dist > 34 && skill > 0.45 ? 4 : 0.9; break;
      case 'hammer': v = dist < 2.8 ? 3.5 : 0.05; break;
      default: v = e.rocketT > 0 ? 6 : dist > 8 ? 0.7 : 0.15;
    }
    if (v > bs) { bs = v; best = s; }
  }
  return best;
}
const guns = (p) => { let n = 0; for (let s = 1; s < 4; s++) if (usable(p, s)) n++; return n; };

/* Lohnt sich eine Waffe in der Nähe? Nur, was auf gleicher Höhe liegt, den Rest erledigen die Laufwege. */
function wantItem(arena, e) {
  const b = e.brain, p = e.p;
  if (!arena.items.size) return b.item = null;
  if (b.item && (arena.items.get(b.item.id) !== b.item || ++b.itemT > 240)) { b.item = null; b.itemT = 0; }
  if (b.item || b.think !== 12) return b.item;
  const have = guns(p);
  if (have >= 3) return null;
  let d0 = (have ? 7 : 16) ** 2;
  for (const i of arena.items.values()) {
    if (Math.abs(i.y - p.y) > 1.3) continue;
    const d = (i.x - p.x) ** 2 + (i.z - p.z) ** 2;
    if (d < d0 && arena.world.clearLine(p.x, p.y + 0.8, p.z, i.x, i.y + 0.8, i.z)) { d0 = d; b.item = i; b.itemT = 0; }
  }
  return b.item;
}

/* Laufziel: schlecht bewaffnet zu Waffen, sonst je nach Lage auf Gegner zu oder irgendwohin */
function pickField(arena, e) {
  const F = arena.nav.fields, l = [];
  const kind = arena.items.size && !guns(e.p) ? 'item' : arena.hunting || (arena.rules.flow === 'rounds' && arena.rnd() < 0.4) ? 'hunt' : null;
  if (kind) F.forEach((f, i) => { if (f && f.t.kind === kind && (kind === 'item' || (e.team >= 0 ? f.t.team !== e.team : f.t.id !== e.id))) l.push(i); });
  return l.length ? l[Math.floor(arena.rnd() * l.length)] : Math.floor(arena.rnd() * F.length);
}

function look(arena, e) {
  const b = e.brain, p = e.p, ey = p.y + eyeOf(p);
  // die drei nächsten Gegner prüfen
  let c0 = null, c1 = null, c2 = null, d0 = 2500, d1 = 2500, d2 = 2500;
  for (const o of arena.ents) {
    if (o === e || !o.alive || o.protect > 0 || (e.team >= 0 && o.team === e.team)) continue;
    const dx = o.p.x - p.x, dz = o.p.z - p.z, dy = o.p.y - p.y;
    let d = dx * dx + dz * dz + dy * dy * 2;
    if (d > d2) continue;
    // hinter dem Rücken nur auf kurze Distanz bemerken
    if (d > 64 && dx * -Math.sin(e.yaw) + dz * -Math.cos(e.yaw) < 0 && o !== e.lastHurtBy) continue;
    if (o === b.target) d *= 0.6;
    if (d < d0) { c2 = c1; d2 = d1; c1 = c0; d1 = d0; c0 = o; d0 = d; }
    else if (d < d1) { c2 = c1; d2 = d1; c1 = o; d1 = d; }
    else { c2 = o; d2 = d; }
  }
  for (const o of [c0, c1, c2]) {
    if (!o) continue;
    if (arena.sees(p.x, ey, p.z, o.p.x, o.p.y + heightOf(o.p) * 0.7, o.p.z)) {
      if (b.target !== o || b.seen <= 0) { b.react = Math.round(52 - b.skill * 26); b.fresh = 50; }
      b.target = o; b.seen = 118;
      return;
    }
  }
  if (b.seen <= 60) b.target = null;
}
