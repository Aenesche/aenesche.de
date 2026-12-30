/* Binäres Protokoll. Ein Eingabepaket hat 19 Bytes, ein Gegner im Snapshot 13. */

export const C = { INPUT: 1, PING: 2, RESPAWN: 3, BOTS: 4, ACK: 5 };
export const S = { WELCOME: 10, WORLD: 11, SNAP: 12, EVENTS: 13, PONG: 14, KILLCAM: 15, BODIES: 16, BODYFULL: 17 };
export const EV = { SHOT: 1, CARVE: 2, PROJ: 3, PROJ_END: 4, HIT: 5, KILL: 6, DMG: 7, SPAWN: 8, SPLIT: 9, BAKE: 10, ABIL: 11, BUILD: 12, REVEAL: 13, PMOVE: 14, FAIL: 16, ITEM: 17, ITEM_GONE: 18 };
export const ENT_BYTES = 13;
export const INPUT_BYTES = 19;

const TAU = Math.PI * 2;

export class Writer {
  constructor(size = 256) { this.b = new Uint8Array(size); this.v = new DataView(this.b.buffer); this.o = 0; }
  need(n) {
    if (this.o + n <= this.b.length) return;
    const nb = new Uint8Array(Math.max(this.b.length * 2, this.o + n));
    nb.set(this.b.subarray(0, this.o));
    this.b = nb; this.v = new DataView(nb.buffer);
  }
  u8(x) { this.need(1); this.v.setUint8(this.o, x); this.o += 1; return this; }
  i8(x) { this.need(1); this.v.setInt8(this.o, x); this.o += 1; return this; }
  u16(x) { this.need(2); this.v.setUint16(this.o, x, true); this.o += 2; return this; }
  i16(x) { this.need(2); this.v.setInt16(this.o, x, true); this.o += 2; return this; }
  u32(x) { this.need(4); this.v.setUint32(this.o, x, true); this.o += 4; return this; }
  f32(x) { this.need(4); this.v.setFloat32(this.o, x, true); this.o += 4; return this; }
  pos(x) { return this.u16(Math.max(0, Math.min(65535, Math.round(x * 256)))); }
  vec(x, y, z) { return this.pos(x).pos(y).pos(z); }
  ang(a) { return this.u16(qAng(a)); }
  bytes(a) { this.need(a.length); this.b.set(a, this.o); this.o += a.length; return this; }
  done() { return this.b.slice(0, this.o); }
}

export class Reader {
  constructor(buf) {
    this.b = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
    this.v = new DataView(this.b.buffer, this.b.byteOffset, this.b.byteLength); this.o = 0;
  }
  get left() { return this.b.length - this.o; }
  u8() { return this.v.getUint8(this.o++); }
  i8() { return this.v.getInt8(this.o++); }
  u16() { const x = this.v.getUint16(this.o, true); this.o += 2; return x; }
  i16() { const x = this.v.getInt16(this.o, true); this.o += 2; return x; }
  u32() { const x = this.v.getUint32(this.o, true); this.o += 4; return x; }
  f32() { const x = this.v.getFloat32(this.o, true); this.o += 4; return x; }
  pos() { return this.u16() / 256; }
  ang() { return (this.u16() / 65536) * TAU; }
  rest() { return this.b.subarray(this.o); }
}

const qAng = (a) => Math.round((((a % TAU) + TAU) % TAU) / TAU * 65536) & 65535;
const qPitch = (p) => Math.round(Math.max(-1.55, Math.min(1.55, p)) * 20000);
const qAxis = (v) => Math.round(Math.max(-1, Math.min(1, v)) * 127);

/* Rundet eine Eingabe so, wie sie beim Server ankommt */
export function quantize(i) {
  i.yaw = (qAng(i.yaw) / 65536) * TAU; i.pitch = qPitch(i.pitch) / 20000;
  i.f = qAxis(i.f) / 127; i.s = qAxis(i.s) / 127;
  return i;
}
export function writeInput(w, i) {
  return w.u8(C.INPUT).u32(i.seq).u8(i.btn & 255).i8(qAxis(i.f)).i8(qAxis(i.s)).ang(i.yaw).i16(qPitch(i.pitch)).u8(i.weapon)
    .u32(Math.max(0, Math.round(i.view * 16))).u16(i.btn >> 8);
}
export function readInput(r) {
  const i = { seq: r.u32(), btn: r.u8(), f: r.i8() / 127, s: r.i8() / 127, yaw: r.ang(), pitch: r.i16() / 20000, weapon: r.u8() & 3, view: r.u32() / 16 };
  i.btn |= r.u16() << 8;
  return i;
}

export const ENTF = { SHIELD: 1, HOOK: 2, CROUCH: 4, GROUND: 8, FIRE: 16, SLIDE: 32, SAFE: 64 };
export function writeEnt(w, e) {
  const p = e.p;
  w.u16(e.id).vec(p.x, p.y, p.z).ang(e.yaw).i8(Math.round(e.pitch * 80))
    .u8((p.shield > 0 ? 1 : 0) | (p.hookT > 0 ? 2 : 0) | (p.crouch ? 4 : 0) | (p.ground ? 8 : 0) | (e.firing > 0 ? 16 : 0) | (p.slideT > 0 ? 32 : 0) | (e.protect > 0 ? 64 : 0)).u8(p.cur);
}
export function readEnt(r) {
  const id = r.u16(), x = r.pos(), y = r.pos(), z = r.pos(), yaw = r.ang(), pitch = r.i8() / 80, fl = r.u8(), w = r.u8();
  return { id, x, y, z, yaw, pitch, fl, w };
}

export function writeSelf(w, e) {
  const p = e.p;
  w.f32(p.x).f32(p.y).f32(p.z).f32(p.vx).f32(p.vy).f32(p.vz)
    .u8((p.ground ? 1 : 0) | (p.crouch ? 2 : 0) | (p.crouchHeld ? 4 : 0) | (e.alive ? 8 : 0))
    .u8(p.slideT).u8(p.slideCd).u8(p.air).u8(p.buf).u8(p.slot);
  for (let i = 0; i < 4; i++) w.u8(p.loadout[i]).u8(p.ammo[i]).u16(p.reserve[i]);
  w.u8(p.cool).u8(p.reloadT).u16(p.nadeCd).u8(Math.max(0, Math.ceil(e.hp)))
    .u8(p.char).u16(p.abCd).u8(p.ult).u16(p.haste).u8(Math.ceil(p.shield)).u8(p.hookT);
  if (p.hookT) w.f32(p.hx).f32(p.hy).f32(p.hz);
}
export function readSelf(r) {
  const s = { x: r.f32(), y: r.f32(), z: r.f32(), vx: r.f32(), vy: r.f32(), vz: r.f32() };
  const f = r.u8();
  s.ground = !!(f & 1); s.crouch = !!(f & 2); s.crouchHeld = !!(f & 4);
  const alive = !!(f & 8);
  s.slideT = r.u8(); s.slideCd = r.u8(); s.air = r.u8(); s.buf = r.u8(); s.slot = r.u8(); s.loadout = []; s.ammo = []; s.reserve = [];
  for (let i = 0; i < 4; i++) { s.loadout.push(r.u8()); s.ammo.push(r.u8()); s.reserve.push(r.u16()); }
  s.cur = s.loadout[s.slot];
  s.cool = r.u8(); s.reloadT = r.u8(); s.nadeCd = r.u16();
  const hp = r.u8();
  s.char = r.u8(); s.abCd = r.u16(); s.ult = r.u8(); s.haste = r.u16(); s.shield = r.u8(); s.hookT = r.u8();
  if (s.hookT) { s.hx = r.f32(); s.hy = r.f32(); s.hz = r.f32(); }
  return { state: s, alive, hp };
}
