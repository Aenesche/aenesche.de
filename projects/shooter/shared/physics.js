/* Bewegung und Waffenzustand eines Spielers für genau einen Tick.
   Server und Client rufen dieselbe Funktion auf, dadurch kann der Client
   ohne Wartezeit vorausrechnen. Alle Timer sind ganze Ticks. */
import { VOX, H, DT, MOVE as M, WEAPONS, BTN, NADE } from './const.js';

export function newState() {
  return {
    x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0,
    ground: false, crouch: false, jumpHeld: false, crouchHeld: false,
    slideT: 0, slideCd: 0,
    cur: 0, ammo: WEAPONS.map((w) => w.mag), cool: 0, reloadT: 0, nadeCd: 0,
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
   Rückgabe: Bitmaske, 1 = Schuss gelöst, 2 = Granate geworfen, 4 = gesprungen, 8 = gelandet, 16 = Rutschen */
export function stepPlayer(world, p, inp) {
  let out = 0;
  const wantCrouch = (inp.btn & BTN.CROUCH) !== 0;
  const wasGround = p.ground;
  if (p.slideCd > 0) p.slideCd--;

  // Wunschrichtung
  const sin = Math.sin(inp.yaw), cos = Math.cos(inp.yaw);
  let wx = -sin * inp.f + cos * inp.s, wz = -cos * inp.f - sin * inp.s;
  const wl = Math.sqrt(wx * wx + wz * wz);
  if (wl > 1) { wx /= wl; wz /= wl; }

  // Ducken, Aufstehen nur mit Platz über dem Kopf
  if (wantCrouch && !p.crouch) p.crouch = true;
  else if (!wantCrouch && p.crouch && !overlaps(world, p.x, p.y, p.z, M.height)) p.crouch = false;

  let speed = Math.sqrt(p.vx * p.vx + p.vz * p.vz);
  if (wantCrouch && !p.crouchHeld && p.ground && speed > 5 && p.slideCd === 0 && wl > 0.3) {
    p.slideT = M.slideTicks; p.slideCd = M.slideTicks + M.slideCd;
    const s = Math.max(speed, M.slideSpeed);
    p.vx = (wx / Math.min(1, wl)) * s; p.vz = (wz / Math.min(1, wl)) * s;
    out |= 16;
  }
  p.crouchHeld = wantCrouch;
  if (!p.crouch) p.slideT = 0;

  if (p.ground) {
    const fr = p.slideT > 0 ? M.slideFriction : M.friction;
    const k = Math.max(0, 1 - fr * DT);
    p.vx *= k; p.vz *= k;
    if (p.slideT > 0) p.slideT--;
    else {
      const top = (p.crouch ? M.crouchSpeed : M.speed) * WEAPONS[p.cur].speed * ((inp.btn & BTN.ZOOM) ? 0.72 : 1);
      accelerate(p, wx, wz, top, M.accel);
    }
  } else accelerate(p, wx, wz, M.airCap, M.airAccel);

  // Springen (gedrückt halten springt beim Landen direkt weiter)
  if ((inp.btn & BTN.JUMP) && p.ground) {
    p.vy = M.jump; p.ground = false; p.slideT = 0; out |= 4;
  }
  p.vy -= M.gravity * DT;

  speed = Math.max(Math.abs(p.vx), Math.abs(p.vz), Math.abs(p.vy));
  if (speed > M.maxV) {
    p.vx = clamp(p.vx, M.maxV); p.vy = clamp(p.vy, M.maxV); p.vz = clamp(p.vz, M.maxV);
  }
  const h = heightOf(p);
  slideAxis(world, p, 0, p.vx * DT, h);
  slideAxis(world, p, 2, p.vz * DT, h);
  // Vertikal
  const dy = p.vy * DT;
  if (!overlaps(world, p.x, p.y + dy, p.z, h)) { p.y += dy; p.ground = false; }
  else if (dy <= 0) {
    const fl = Math.floor((p.y + dy) / VOX + EPS) * VOX + VOX;
    if (fl <= p.y + 0.02) p.y = fl + EPS; 
    if (!wasGround && p.vy < -4) out |= 8;
    p.vy = 0; p.ground = true;
  } else p.vy = 0;

  // Waffe
  if (p.cool > 0) p.cool--;
  if (p.nadeCd > 0) p.nadeCd--;
  if (inp.weapon !== p.cur && inp.weapon < WEAPONS.length) {
    p.cur = inp.weapon; p.reloadT = 0; p.cool = Math.max(p.cool, 14);
  }
  const wp = WEAPONS[p.cur];
  if (p.reloadT > 0 && --p.reloadT === 0) p.ammo[p.cur] = wp.mag;
  if (p.reloadT === 0) {
    if (p.ammo[p.cur] === 0 && p.cool === 0) p.reloadT = wp.reload;
    else if ((inp.btn & BTN.RELOAD) && p.ammo[p.cur] < wp.mag) p.reloadT = wp.reload;
    else if ((inp.btn & BTN.FIRE) && p.cool === 0) {
      p.ammo[p.cur]--; p.cool = wp.interval; out |= 1;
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
