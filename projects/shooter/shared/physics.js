/* Bewegung und Waffenzustand eines Spielers für genau einen Tick.
   Server und Client rufen dieselbe Funktion auf, dadurch kann der Client
   ohne Wartezeit vorausrechnen. Alle Timer sind ganze Ticks. */
import { VOX, H, DT, MOVE as M, WEAPONS, BTN, NADE, CHARS, HOOK, COAT, DEFAULT_LOADOUT, NONE, INF } from './const.js';

/* slideT = Ticks im Rutschen (0 = nicht), slideCd = Ermüdung des Schubs, air = Ticks ohne Boden
   (255 = selbst abgesprungen), buf = in der Luft getipptes Ducken gilt noch so lange.
   cur = Waffe in der Hand, slot = Platz 0-3 in der Ausrüstung, ammo = im Magazin,
   reserve = daneben (INF = endlos), beides je Platz. NONE = leerer Platz. */
export function newState(look) {
  const loadout = look ? [...look.loadout] : [...DEFAULT_LOADOUT];
  return {
    x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0,
    ground: false, crouch: false, crouchHeld: false,
    slideT: 0, slideCd: 0, air: 0, buf: 0,
    slot: 0, loadout, cur: loadout[0], ammo: loadout.map((w) => (w === NONE ? 0 : WEAPONS[w].mag)), reserve: loadout.map(() => INF), cool: 0, reloadT: 0, nadeCd: 0,
    char: look ? look.char : 0, abCd: 0, ult: 0, haste: 0, shield: 0,
    hookT: 0, hx: 0, hy: 0, hz: 0,
  };
}

export const heightOf = (p) => (p.crouch ? M.crouchHeight : M.height);
export const eyeOf = (p) => (p.crouch ? M.crouchEye : M.eye);

export function overlaps(world, x, y, z, h) {
  const a = M.half;
  const x0 = Math.floor((x - a) / VOX), x1 = Math.floor((x + a) / VOX);
  const z0 = Math.floor((z - a) / VOX), z1 = Math.floor((z + a) / VOX);
  const y0 = Math.floor(y / VOX), y1 = Math.min(H - 1, Math.floor((y + h) / VOX));
  for (let yy = y0; yy <= y1; yy++) for (let zz = z0; zz <= z1; zz++) for (let xx = x0; xx <= x1; xx++) {
    if (world.get(xx, yy, zz)) return true;
  }
  return false;
}

const EPS = 0.001;

/* Horizontal bewegen, dabei kleine Stufen (1 Block) hochsteigen */
function slideAxis(world, p, axis, delta, h) {
  if (!delta) return;
  const nx = axis === 0 ? p.x + delta : p.x, nz = axis === 2 ? p.z + delta : p.z;
  if (!overlaps(world, nx, p.y, nz, h)) { p.x = nx; p.z = nz; return; }
  if (p.ground) {
    const up = (Math.floor(p.y / VOX + EPS) + 1) * VOX + EPS;
    if (!overlaps(world, p.x, up, p.z, h) && !overlaps(world, nx, up, nz, h)) { p.x = nx; p.z = nz; p.y = up; return; }
  }
  const key = axis === 0 ? 'x' : 'z';
  const from = p[key], edge = from + delta + (delta > 0 ? M.half : -M.half);
  const cell = Math.floor(edge / VOX);
  const to = delta > 0 ? cell * VOX - M.half - EPS : (cell + 1) * VOX + M.half + EPS;
  if (delta > 0 ? to > from : to < from) p[key] = to;
  p[axis === 0 ? 'vx' : 'vz'] = 0;
}

/* inp: { btn, f, s (-1..1), yaw, pitch, weapon }
   Rückgabe: Bitmaske, 1 = Schuss gelöst, 2 = Granate geworfen, 4 = gesprungen, 8 = gelandet,
   16 = Rutschen beginnt, 128 = und zwar aus dem Sprung, 32 = Fähigkeit, 64 = Ultimate */
/* Schub beim Einrutschen: Richtung bleibt, der Fall wird zu Tempo. Wer schon schnell ist
   oder gerade erst gerutscht ist, bekommt weniger, deshalb wird keine Kette endlos schneller. */
function startSlide(p, speed, fall) {
  const soft = Math.max(0, Math.min(1, (M.slideCap - speed) / (M.slideCap - 9)));
  const push = (M.slidePush * (1 - p.slideCd / M.slideRest) + Math.min(3.5, fall * M.slideFall)) * soft;
  const k = (speed + push) / speed;
  p.vx *= k; p.vz *= k; p.slideT = 1; p.slideCd = M.slideRest; p.buf = 0; p.crouch = true;
}

export function stepPlayer(world, p, inp) {
  let out = 0;
  const wantCrouch = (inp.btn & BTN.CROUCH) !== 0;
  const wasGround = p.ground;
  if (p.slideCd > 0) p.slideCd--;
  if (p.haste > 0) p.haste--;
  if (p.abCd > 0 && p.abCd < INF) p.abCd--;

  // Wunschrichtung
  const sin = Math.sin(inp.yaw), cos = Math.cos(inp.yaw);
  let wx = -sin * inp.f + cos * inp.s, wz = -cos * inp.f - sin * inp.s;
  const wl = Math.sqrt(wx * wx + wz * wz);
  if (wl > 1) { wx /= wl; wz /= wl; }

  // Fähigkeiten. Haken und Sprung sind Bewegung und werden deshalb auch im Client gerechnet.
  if ((inp.btn & BTN.ABILITY) && p.abCd === 0) {
    const cd = CHARS[p.char].e.cd;
    if (p.char === 1) {
      const cp = Math.cos(inp.pitch), dx = -sin * cp, dy = Math.sin(inp.pitch), dz = -cos * cp;
      const h = world.raycast(p.x, p.y + eyeOf(p), p.z, dx, dy, dz, HOOK.range);
      if (h) {
        p.hookT = HOOK.max; p.hx = p.x + dx * h.t; p.hy = p.y + eyeOf(p) + dy * h.t; p.hz = p.z + dz * h.t;
        p.abCd = cd; out |= 32;
      }
    } else {
      if (p.char === 2) { p.vx = -sin * 14; p.vz = -cos * 14; p.vy = 9.8; p.ground = false; p.air = 255; p.slideT = 0; }
      p.abCd = cd; out |= 32;
    }
  }
  if ((inp.btn & BTN.ULT) && p.ult >= CHARS[p.char].x.cost) { p.ult = 0; out |= 64; }

  // Ducken, Aufstehen nur mit Platz über dem Kopf. Ein Rutscher dauert mindestens slideHold Ticks.
  const press = wantCrouch && !p.crouchHeld;
  p.crouchHeld = wantCrouch;
  if (press && !p.ground) p.buf = 14; else if (p.buf > 0) p.buf--;
  if (wantCrouch) p.crouch = true;
  else if (p.crouch && (p.slideT === 0 || p.slideT > M.slideHold) && !overlaps(world, p.x, p.y, p.z, M.height)) { p.crouch = false; p.slideT = 0; }

  let speed = Math.sqrt(p.vx * p.vx + p.vz * p.vz);
  if (press && p.ground && p.slideT === 0 && speed > M.slideMin) { startSlide(p, speed, 0); out |= 16; }

  if (p.slideT > 0) {
    if (p.slideT < 255) p.slideT++;
    speed = Math.sqrt(p.vx * p.vx + p.vz * p.vz);
    if (speed < M.slideEnd) p.slideT = 0;
  }
  if (p.ground && p.slideT > 0) {
    // Lenken dreht nur die Richtung, gegenhalten bremst
    const along = (p.vx * wx + p.vz * wz) / speed;
    let v = speed * Math.max(0, 1 - (M.slideFriction + M.slideGrow * p.slideT + (along < -0.3 ? 3.5 : 0)) * DT);
    const nx = p.vx + (wx - p.vx / speed * along) * M.slideTurn * DT, nz = p.vz + (wz - p.vz / speed * along) * M.slideTurn * DT;
    v /= Math.sqrt(nx * nx + nz * nz);
    p.vx = nx * v; p.vz = nz * v;
  } else if (p.ground) {
    const k = Math.max(0, 1 - M.friction * DT);
    p.vx *= k; p.vz *= k;
    const top = (p.crouch ? M.crouchSpeed : M.speed) * WEAPONS[p.cur].speed * (p.haste > 0 ? COAT.haste : 1) * ((inp.btn & BTN.ZOOM) ? 0.72 : 1);
    accelerate(p, wx, wz, top, M.accel);
  } else {
    // In der Luft lenken, ohne dabei Tempo zu gewinnen
    accelerate(p, wx, wz, M.airCap, M.airAccel);
    const v = Math.sqrt(p.vx * p.vx + p.vz * p.vz), max = Math.max(speed, M.airCap);
    if (v > max) { p.vx *= max / v; p.vz *= max / v; }
  }

  // Springen (gedrückt halten springt beim Landen weiter, beim Rutschen erst nach einem Moment).
  // Kurz nach einer Kante geht es noch.
  if ((inp.btn & BTN.JUMP) && (p.ground ? p.slideT === 0 || p.slideT > 7 : p.air < M.coyote && p.vy <= 0 && p.hookT === 0)) {
    p.vy = M.jump; p.ground = false; p.air = 255; p.slideT = 0; out |= 4;
  }
  p.vy -= M.gravity * DT;
  if (p.hookT > 0) {
    const dx = p.hx - p.x, dy = p.hy - (p.y + 1), dz = p.hz - p.z, l = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (l < 1.5 || --p.hookT === 0 || wantCrouch || (out & 4)) {
      p.hookT = 0; p.vx *= 0.7; p.vz *= 0.7; p.vy = Math.max(p.vy, 5.5);   // kleiner Schubs über die Kante
    } else { const v = HOOK.speed / l; p.vx = dx * v; p.vy = dy * v; p.vz = dz * v; p.ground = false; p.air = 255; p.slideT = 0; }
  }

  speed = Math.max(Math.abs(p.vx), Math.abs(p.vz), Math.abs(p.vy));
  if (speed > M.maxV) {
    p.vx = clamp(p.vx, M.maxV); p.vy = clamp(p.vy, M.maxV); p.vz = clamp(p.vz, M.maxV);
  }
  const h = heightOf(p);
  slideAxis(world, p, 0, p.vx * DT, h);
  slideAxis(world, p, 2, p.vz * DT, h);
  // Vertikal
  const dy = p.vy * DT;
  if (!overlaps(world, p.x, p.y + dy, p.z, h)) { p.y += dy; p.ground = false; if (p.air < 254) p.air++; }
  else if (dy <= 0) {
    const fl = Math.floor((p.y + dy) / VOX + EPS) * VOX + VOX;
    if (fl <= p.y + 0.02) p.y = fl + EPS; 
    if (!wasGround && p.vy < -4) out |= 8;
    if (!wasGround && p.vy < -2) {
      speed = Math.sqrt(p.vx * p.vx + p.vz * p.vz);
      if (p.slideT > 0) {   // über eine Kante gerutscht: der Fall gibt Tempo
        const k = 1 + Math.min(3, -p.vy * M.slideFall) * Math.max(0, Math.min(1, (M.slideCap - speed) / (M.slideCap - 9))) / Math.max(1, speed);
        p.vx *= k; p.vz *= k; p.slideT = Math.max(1, p.slideT - 12);
      } else if ((wantCrouch || p.buf > 0) && speed > M.slideMin) { startSlide(p, speed, -p.vy); out |= 16 | 128; }
    }
    p.vy = 0; p.ground = true; p.air = 0;
  } else p.vy = 0;

  // Waffe
  if (p.cool > 0) p.cool--;
  if (p.nadeCd > 0) p.nadeCd--;
  if (inp.weapon !== p.slot && inp.weapon < 4 && p.loadout[inp.weapon] !== NONE) {
    p.slot = inp.weapon; p.cur = p.loadout[p.slot]; p.reloadT = 0; p.cool = Math.max(p.cool, 14);
  }
  const wp = WEAPONS[p.cur], sl = p.slot;
  if (p.reloadT > 0 && --p.reloadT === 0) {
    const n = Math.min(wp.mag - p.ammo[sl], p.reserve[sl]);
    p.ammo[sl] += n; if (p.reserve[sl] !== INF) p.reserve[sl] -= n;
  }
  if (p.reloadT === 0) {
    if (p.ammo[sl] === 0) { if (p.cool === 0 && p.reserve[sl] > 0) p.reloadT = wp.reload; }
    else if ((inp.btn & BTN.RELOAD) && p.ammo[sl] < wp.mag && p.reserve[sl] > 0) p.reloadT = wp.reload;
    else if ((inp.btn & BTN.FIRE) && p.cool === 0) {
      p.ammo[sl]--; p.cool = wp.interval; out |= 1;
    }
  }
  if ((inp.btn & BTN.NADE) && p.nadeCd === 0) { p.nadeCd = NADE.cd; out |= 2; }
  return out;
}

const clamp = (v, m) => (v > m ? m : v < -m ? -m : v);

function accelerate(p, wx, wz, top, acc) {
  const l = Math.sqrt(wx * wx + wz * wz);
  if (l < 0.01) return;
  const ux = wx / l, uz = wz / l;
  const add = top * l - (p.vx * ux + p.vz * uz);
  if (add <= 0) return;
  const a = Math.min(add, acc * DT);
  p.vx += ux * a; p.vz += uz * a;
}

/* Blickrichtung mit reproduzierbarer Streuung. Der Startwert ist die Nummer
   des Eingabepakets, deshalb sieht der Client exakt den Schuss des Servers. */
export function shotDir(yaw, pitch, spread, seed, i, out) {
  let a = 0, b = 0;
  if (spread > 0) {
    const h1 = mix(seed * 31 + i * 7919 + 1), h2 = mix(seed * 17 + i * 104729 + 5);
    const ang = h1 * 6.283185, rad = Math.sqrt(h2) * spread;
    a = Math.cos(ang) * rad; b = Math.sin(ang) * rad;
  }
  const y = yaw + a / Math.max(0.2, Math.cos(pitch)), p = pitch + b, c = Math.cos(p);
  out[0] = -Math.sin(y) * c; out[1] = Math.sin(p); out[2] = -Math.cos(y) * c;
  return out;
}
function mix(n) {
  let h = Math.imul(n ^ (n >>> 16), 0x45d9f3b);
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export function spreadOf(p, inp) {
  const w = WEAPONS[p.cur];
  const base = (inp.btn & BTN.ZOOM) ? w.zoomSpread : w.spread;
  const v = Math.sqrt(p.vx * p.vx + p.vz * p.vz);
  return base * (p.ground ? (p.crouch && !p.slideT ? 0.75 : 1 + v * 0.05) : 1.7);
}

/* Granate einen Tick weiter. true = abgeprallt */
export function stepNade(world, g) {
  g.vy -= NADE.gravity * DT;
  let hit = false;
  for (const a of ['x', 'y', 'z']) {
    const v = 'v' + a, n = g[a] + g[v] * DT, o = { x: g.x, y: g.y, z: g.z, [a]: n };
    if (world.get(Math.floor(o.x / VOX), Math.floor(o.y / VOX), Math.floor(o.z / VOX))) {
      if (Math.abs(g[v]) > 2) hit = true;
      g[v] *= -NADE.bounce;
      if (a === 'y') { g.vx *= 0.8; g.vz *= 0.8; }
    } else g[a] = n;
  }
  return hit;
}
