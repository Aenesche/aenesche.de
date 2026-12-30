/* Starrkörper für abgelöste Gebäudeteile.
   Der Server rechnet (Klasse Bodies). Zerbrechen und Liegenbleiben (splitBody, bakeBody)
   rechnen Server und Client selbst, deshalb dort nur Grundrechenarten und
   ganze Zahlen, damit beide Seiten Bit für Bit dasselbe Ergebnis bekommen.

   Ein Körper ist ein kleines Blockgitter g (sx*sy*sz) mit Schwerpunkt (cx,cy,cz)
   in Blöcken ab Gitterecke. ox,oy,oz = Gitterecke in der Welt beim Ablösen
   (nur noch für durchgehende Oberflächenmuster wichtig). */
import { W, H, D, VOX, DT } from './const.js';

export const BODY_MIN = 40, BODY_MAX_COUNT = 28;

const WD = W * D;
const G = 15;                 // etwas träger als die Spieler, wirkt schwerer
const SUB = 2, H2 = DT / SUB, ITER = 7;
const R = 0.23;               // Radius der Tastkugeln, knapp unter einem halben Block
const MU = 0.62;
const VMAX = 28;
const MAX_PTS = 260, MAX_CON = 110;
const LIFE = 620;             // spätestens nach gut 10 s bleibt alles liegen

/* ---------- Form ---------- */
function shape(sx, sy, sz, g, ox, oy, oz) {
  let n = 0, ax = 0, ay = 0, az = 0, i = 0;
  for (let y = 0; y < sy; y++) for (let z = 0; z < sz; z++) for (let x = 0; x < sx; x++, i++) if (g[i]) { n++; ax += x; ay += y; az += z; }
  const cx = ax / n + 0.5, cy = ay / n + 0.5, cz = az / n + 0.5;
  const rx = Math.max(cx, sx - cx), ry = Math.max(cy, sy - cy), rz = Math.max(cz, sz - cz);
  return { n, sx, sy, sz, g, ox, oy, oz, cx, cy, cz, rad: Math.sqrt(rx * rx + ry * ry + rz * rz) * VOX };
}

export function makeBody(id, comp) {
  let x0 = W, y0 = H, z0 = D, x1 = 0, y1 = 0, z1 = 0;
  for (let k = 0; k < comp.length; k += 2) {
    const i = comp[k], x = i % W, z = ((i / W) | 0) % D, y = (i / WD) | 0;
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z;
  }
  const sx = x1 - x0 + 1, sy = y1 - y0 + 1, sz = z1 - z0 + 1, g = new Uint8Array(sx * sy * sz);
  for (let k = 0; k < comp.length; k += 2) {
    const i = comp[k];
    g[(i % W) - x0 + ((((i / W) | 0) % D) - z0) * sx + (((i / WD) | 0) - y0) * sx * sz] = comp[k + 1];
  }
  const b = shape(sx, sy, sz, g, x0, y0, z0);
  b.id = id; b.x = (x0 + b.cx) * VOX; b.y = (y0 + b.cy) * VOX; b.z = (z0 + b.cz) * VOX;
  b.qx = b.qy = b.qz = 0; b.qw = 1;
  return b;
}

/* Lage eines Bruchstücks, wenn der Elternkörper gerade so liegt */
export function childPose(b, part) {
  const m = rotation(b.qx, b.qy, b.qz, b.qw, TMPM);
  const lx = (part.ox + part.cx - b.ox - b.cx) * VOX, ly = (part.oy + part.cy - b.oy - b.cy) * VOX, lz = (part.oz + part.cz - b.oz - b.cz) * VOX;
  part.x = b.x + m[0] * lx + m[1] * ly + m[2] * lz;
  part.y = b.y + m[3] * lx + m[4] * ly + m[5] * lz;
  part.z = b.z + m[6] * lx + m[7] * ly + m[8] * lz;
  part.qx = b.qx; part.qy = b.qy; part.qz = b.qz; part.qw = b.qw;
  return part;
}

const TMPM = new Float64Array(9);
export function rotation(x, y, z, w, m) {
  m[0] = 1 - 2 * (y * y + z * z); m[1] = 2 * (x * y - w * z); m[2] = 2 * (x * z + w * y);
  m[3] = 2 * (x * y + w * z); m[4] = 1 - 2 * (x * x + z * z); m[5] = 2 * (y * z - w * x);
  m[6] = 2 * (x * z - w * y); m[7] = 2 * (y * z + w * x); m[8] = 1 - 2 * (x * x + y * y);
  return m;
}

/* ---------- Zerbrechen ---------- */
function hash(a, b, c) {
  let h = Math.imul(a + 17, 374761393) ^ Math.imul(b + 31, 668265263) ^ Math.imul(c + 7, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1103515245);
  return (h ^ (h >>> 16)) >>> 0;
}

/* Weiches Rauschen -1..1 über einem Raster von 4 Blöcken (nur Grundrechenarten) */
function noise2(u, v, k) {
  const a = Math.floor(u / 4), b = Math.floor(v / 4);
  let f = u / 4 - a, g = v / 4 - b;
  f = f * f * (3 - 2 * f); g = g * g * (3 - 2 * g);
  const n = (i, j) => (hash(a + i, b + j, k) & 1023) / 511.5 - 1;
  const p = n(0, 0) + (n(1, 0) - n(0, 0)) * f, q = n(0, 1) + (n(1, 1) - n(0, 1)) * f;
  return p + (q - p) * g;
}

/* seed: je 6 Bit Aufschlagpunkt im Gitter (x, y, z), 3 Bit Wucht, Rest Zufall.
   Zuerst zerbröselt die Stelle des Aufschlags, dann reißt der Körper an den
   dünnsten Querschnitten (Fensterreihen, Wände, Mast) auseinander. */
export function splitBody(b, seed) {
  const { sx, sy, sz } = b, layer = sx * sz;
  const px = ((seed & 63) * sx) / 64, py = (((seed >>> 6) & 63) * sy) / 64, pz = (((seed >>> 12) & 63) * sz) / 64;
  const power = (seed >>> 18) & 7;
  const lab = new Uint8Array(b.g.length);   // 0 = Luft, 1.. = Stück, 255 = Staub
  const boxes = [null];
  // Landet ein Haus auf den Füßen, zerdrückt es sein unterstes Stockwerk und der
  // Rest sackt nach, Etage für Etage. Sonst zerbröselt nur die getroffene Stelle.
  const crush = py * 10 < sy * 3 && sy > 12 && sx > 12 && sz > 12;
  const r = crush ? 5 + power * 0.5 : 1.4 + power * 0.5, r2 = r * r, flat = crush ? 0.07 : 1;
  let i = 0, n0 = 0;
  for (let y = 0; y < sy; y++) for (let z = 0; z < sz; z++) for (let x = 0; x < sx; x++, i++) {
    if (!b.g[i]) continue;
    const dx = x + 0.5 - px, dy = y + 0.5 - py, dz = z + 0.5 - pz;
    if ((dx * dx + dz * dz) * flat + dy * dy < r2 * (0.6 + (hash(x, y, z) & 255) / 320)) lab[i] = 255;
    else { lab[i] = 1; n0++; }
  }
  boxes.push([0, 0, 0, sx, sy, sz, n0]);
  const cuts = b.n > 5000 ? 5 : b.n > 1500 ? 4 : b.n > 350 ? 3 : 1;
  for (let c = 0; c < cuts && boxes.length < 12; c++) {
    // das größte Stück teilen
    let t = 1;
    for (let k = 2; k < boxes.length; k++) if (boxes[k][6] > boxes[t][6]) t = k;
    const [x0, y0, z0, x1, y1, z1, n] = boxes[t];
    if (n < BODY_MIN * 2) break;
    let best = 1e18, axis = -1, at = 0, joint = false;
    const len = [x1 - x0, y1 - y0, z1 - z0], long = Math.max(len[0], len[1], len[2]);
    for (let a = 0; a < 3; a++) {
      const L = len[a];
      if (L < 4 || L * 5 < long * 2) continue;
      const lo = [x0, y0, z0][a], step = a === 0 ? 1 : a === 1 ? layer : sx;
      const bond = new Int32Array(L), mass = new Int32Array(L);
      for (let y = y0; y < y1; y++) for (let z = z0; z < z1; z++) {
        let j = x0 + z * sx + y * layer;
        for (let x = x0; x < x1; x++, j++) {
          if (lab[j] !== t) continue;
          const u = (a === 0 ? x : a === 1 ? y : z) - lo;
          mass[u]++;
          if (u + 1 < L && lab[j + step] === t) bond[u]++;
        }
      }
      let below = 0;
      for (let u = 0; u < L - 1; u++) {
        below += mass[u];
        const small = Math.min(below, n - below);
        if (small * 7 < n) continue;                     // keine Scheibchen
        // Querschnitt, bevorzugt nahe am Aufschlag und quer zur langen Seite
        const p = a === 0 ? px : a === 1 ? py : pz;
        const near = Math.abs(lo + u - p) / long;
        const score = (bond[u] + 3) * (a === 1 && crush && c === 0 ? 0.3 : 1) * (long / L) * (1 + near * 0.6) * (0.75 + (hash(seed >>> 21, c * 3 + a, u) & 255) / 510);
        if (score < best) {
          best = score; axis = a; at = lo + u;
          // Fuge zwischen Decke und Wand: dort reißt es glatt, sonst quer durchs Material
          joint = Math.max(mass[u], mass[u + 1]) > bond[u] * 2.5 + 6;
        }
      }
    }
    if (axis < 0) break;
    const id = boxes.length;
    // Bruchfläche: schräg und unregelmäßig quer durchs Material, an Fugen fast glatt
    const rnd = seed >>> 21, L = len[axis], ua = axis === 0 ? 2 : 0, wa = axis === 1 ? 2 : 1;
    const uc = ([x0, y0, z0][ua] + [x1, y1, z1][ua]) / 2, wc = ([x0, y0, z0][wa] + [x1, y1, z1][wa]) / 2;
    const lim = joint ? 0.9 : Math.min(6, L * 0.24), amp = joint ? 0.5 : Math.min(2.6, L * 0.16);
    const tilt = (k) => (joint ? 0 : ((hash(rnd, c * 5 + k, 91) & 255) / 255 - 0.5) * (axis === 1 ? 0.5 : 1.1));
    const tu = tilt(1), tw = tilt(2);
    const nb = [sx, sy, sz, 0, 0, 0, 0], na = [sx, sy, sz, 0, 0, 0, 0];
    for (let y = y0; y < y1; y++) for (let z = z0; z < z1; z++) {
      let j = x0 + z * sx + y * layer;
      for (let x = x0; x < x1; x++, j++) {
        if (lab[j] !== t) continue;
        const v = axis === 0 ? x : axis === 1 ? y : z, u = axis === 0 ? z : x, w = axis === 1 ? z : y;
        const o = tu * (u + 0.5 - uc) + tw * (w + 0.5 - wc) + amp * noise2(u, w, rnd + c) + ((hash(u, w, rnd) & 255) / 255 - 0.5) * (joint ? 0.4 : 0.8);
        const q = v > at + 0.01 + (o > lim ? lim : o < -lim ? -lim : o) ? nb : na;
        if (q === nb) lab[j] = id;
        if (x < q[0]) q[0] = x; if (y < q[1]) q[1] = y; if (z < q[2]) q[2] = z;
        if (x >= q[3]) q[3] = x + 1; if (y >= q[4]) q[4] = y + 1; if (z >= q[5]) q[5] = z + 1;
        q[6]++;
      }
    }
    if (!na[6] || !nb[6]) break;
    boxes[t] = na; boxes.push(nb);
  }

  // Zusammenhängende Stücke einsammeln
  const parts = [], dust = [], st = [], cells = [];
  const toDust = (j) => { dust.push(j % sx, (j / layer) | 0, ((j / sx) | 0) % sz, b.g[j]); };
  for (let s = 0; s < lab.length; s++) {
    const l = lab[s];
    if (!l) continue;
    if (l === 255) { toDust(s); lab[s] = 0; continue; }
    st.length = cells.length = 0; st.push(s); lab[s] = 0;
    let x0 = sx, y0 = sy, z0 = sz, x1 = 0, y1 = 0, z1 = 0;
    while (st.length) {
      const j = st.pop(); cells.push(j);
      const x = j % sx, z = ((j / sx) | 0) % sz, y = (j / layer) | 0;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z;
      if (x > 0 && lab[j - 1] === l) { lab[j - 1] = 0; st.push(j - 1); }
      if (x < sx - 1 && lab[j + 1] === l) { lab[j + 1] = 0; st.push(j + 1); }
      if (z > 0 && lab[j - sx] === l) { lab[j - sx] = 0; st.push(j - sx); }
      if (z < sz - 1 && lab[j + sx] === l) { lab[j + sx] = 0; st.push(j + sx); }
      if (y > 0 && lab[j - layer] === l) { lab[j - layer] = 0; st.push(j - layer); }
      if (y < sy - 1 && lab[j + layer] === l) { lab[j + layer] = 0; st.push(j + layer); }
    }
    if (cells.length < BODY_MIN) { for (const j of cells) toDust(j); continue; }
    const tx = x1 - x0 + 1, ty = y1 - y0 + 1, tz = z1 - z0 + 1, g = new Uint8Array(tx * ty * tz);
    for (const j of cells) g[(j % sx) - x0 + ((((j / sx) | 0) % sz) - z0) * tx + (((j / layer) | 0) - y0) * tx * tz] = b.g[j];
    parts.push(shape(tx, ty, tz, g, b.ox + x0, b.oy + y0, b.oz + z0));
  }
  return { parts, dust };
}

/* ---------- Liegenbleiben ---------- */
/* Weltblöcke, die der Körper in dieser Lage belegt (nur wo Luft ist): [idx, mat, ...] */
function raster(world, b, x, y, z, qx, qy, qz, qw) {
  const m = rotation(qx, qy, qz, qw, TMPM), out = [];
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9], P = [x / VOX, y / VOX, z / VOX];
  for (let c = 0; c < 8; c++) {
    const a = (c & 1 ? b.sx : 0) - b.cx, d = (c & 2 ? b.sy : 0) - b.cy, e = (c & 4 ? b.sz : 0) - b.cz;
    for (let k = 0; k < 3; k++) { const v = P[k] + m[k * 3] * a + m[k * 3 + 1] * d + m[k * 3 + 2] * e; if (v < lo[k]) lo[k] = v; if (v > hi[k]) hi[k] = v; }
  }
  const x0 = Math.max(0, Math.floor(lo[0])), x1 = Math.min(W - 1, Math.floor(hi[0]));
  const y0 = Math.max(1, Math.floor(lo[1])), y1 = Math.min(H - 1, Math.floor(hi[1]));
  const z0 = Math.max(0, Math.floor(lo[2])), z1 = Math.min(D - 1, Math.floor(hi[2]));
  const { g, sx, sy, sz } = b;
  // Schräg liegende dünne Wände bekämen sonst Löcher: zusätzlich knapp daneben nachsehen
  const skew = Math.abs(m[0]) + Math.abs(m[1]) + Math.abs(m[2]) + Math.abs(m[3]) + Math.abs(m[4]) + Math.abs(m[5]) > 2.12 ? 0.3 : 0;
  const at = (u, v, w) => {
    const i = Math.floor(u), j = Math.floor(v), k = Math.floor(w);
    return i < 0 || j < 0 || k < 0 || i >= sx || j >= sy || k >= sz ? 0 : g[i + k * sx + j * sx * sz];
  };
  for (let yy = y0; yy <= y1; yy++) for (let zz = z0; zz <= z1; zz++) {
    const dy = yy + 0.5 - P[1], dz = zz + 0.5 - P[2];
    for (let xx = x0; xx <= x1; xx++) {
      const dx = xx + 0.5 - P[0];
      const u = m[0] * dx + m[3] * dy + m[6] * dz + b.cx, v = m[1] * dx + m[4] * dy + m[7] * dz + b.cy, w = m[2] * dx + m[5] * dy + m[8] * dz + b.cz;
      if (u < -1 || v < -1 || w < -1 || u > sx + 1 || v > sy + 1 || w > sz + 1) continue;
      let t = at(u, v, w);
      if (!t && skew) t = at(u + m[0] * skew, v + m[1] * skew, w + m[2] * skew) || at(u + m[3] * skew, v + m[4] * skew, w + m[5] * skew) || at(u + m[6] * skew, v + m[7] * skew, w + m[8] * skew);
      if (!t) continue;
      const i = xx + zz * W + yy * WD;
      if (!world.data[i]) out.push(i, t);
    }
  }
  return out;
}

export function bakeBody(world, b, p) {
  const cells = raster(world, b, p[0], p[1], p[2], p[3], p[4], p[5], p[6]);
  for (let k = 0; k < cells.length; k += 2) world.data[cells[k]] = cells[k + 1];
  // Krümel ohne Bodenkontakt gleich wieder entfernen
  world.collapse(cells);
  const out = [], d = world.data;
  for (let k = 0; k < cells.length; k += 2) {
    const i = cells[k];
    if (!d[i]) continue;
    const x = i % W, z = ((i / W) | 0) % D, y = (i / WD) | 0;
    if (!((x > 0 && d[i - 1]) || (x < W - 1 && d[i + 1]) || (z > 0 && d[i - W]) || (z < D - 1 && d[i + W]) || (y > 0 && d[i - WD]) || (y < H - 1 && d[i + WD]))) { d[i] = 0; continue; }
    out.push(i, cells[k + 1]);
  }
  return out;
}

/* ---------- Netz ---------- */
const q15 = (v) => Math.round(Math.max(-1, Math.min(1, v)) * 32767);
export function readPoses(r) {
  const out = [];
  for (let n = r.u8(); n > 0; n--) out.push({ id: r.u16(), x: r.f32(), y: r.f32(), z: r.f32(), qx: r.i16() / 32767, qy: r.i16() / 32767, qz: r.i16() / 32767, qw: r.i16() / 32767 });
  return out;
}
export function readFull(r) {
  const out = [];
  for (let n = r.u8(); n > 0; n--) {
    const id = r.u16(), p = [r.f32(), r.f32(), r.f32(), r.f32(), r.f32(), r.f32(), r.f32()];
    const ox = r.u8(), oy = r.u8(), oz = r.u8(), sx = r.u8(), sy = r.u8(), sz = r.u8();
    const g = new Uint8Array(sx * sy * sz);
    for (let o = 0; o < g.length;) { const m = r.u8(), c = r.u8(); if (!c) break; if (m) g.fill(m, o, o + c); o += c; }
    const b = shape(sx, sy, sz, g, ox, oy, oz);
    b.id = id; [b.x, b.y, b.z, b.qx, b.qy, b.qz, b.qw] = p;
    out.push(b);
  }
  return out;
}

/* ---------- Simulation (nur Server) ---------- */
/* Tastpunkte: Ecken und Kanten zuerst, Flächen grob verteilt */
function samplePoints(b) {
  const { sx, sy, sz, g } = b, L = sx * sz, lists = [[], [], []];
  const at = (x, y, z) => (x < 0 || y < 0 || z < 0 || x >= sx || y >= sy || z >= sz ? 0 : g[x + z * sx + y * L]);
  let i = 0;
  for (let y = 0; y < sy; y++) for (let z = 0; z < sz; z++) for (let x = 0; x < sx; x++, i++) {
    if (!g[i]) continue;
    const e = (!at(x - 1, y, z) || !at(x + 1, y, z) ? 1 : 0) + (!at(x, y - 1, z) || !at(x, y + 1, z) ? 1 : 0) + (!at(x, y, z - 1) || !at(x, y, z + 1) ? 1 : 0);
    if (!e) continue;
    // Randlage im Gitter zählt wie eine Kante mehr
    const rim = (x === 0 || x === sx - 1 ? 1 : 0) + (y === 0 || y === sy - 1 ? 1 : 0) + (z === 0 || z === sz - 1 ? 1 : 0);
    lists[rim >= 2 || e === 3 ? 0 : e === 2 || rim ? 1 : 2].push(x, y, z);
  }
  const out = [], quota = [150, 200, MAX_PTS];
  for (let k = 0; k < 3; k++) {
    const l = lists[k], n = l.length / 3, want = Math.min(n, quota[k] - out.length / 3);
    if (want <= 0) continue;
    for (let j = 0; j < want; j++) { const o = Math.floor((j + 0.5) * n / want) * 3; out.push((l[o] + 0.5 - b.cx) * VOX, (l[o + 1] + 0.5 - b.cy) * VOX, (l[o + 2] + 0.5 - b.cz) * VOX); }
  }
  return new Float64Array(out);
}

function invInertia(b) {
  const { sx, sy, sz, g } = b;
  let xx = 0, yy = 0, zz = 0, xy = 0, xz = 0, yz = 0, i = 0;
  const v2 = VOX * VOX;
  for (let y = 0; y < sy; y++) for (let z = 0; z < sz; z++) for (let x = 0; x < sx; x++, i++) {
    if (!g[i]) continue;
    const a = x + 0.5 - b.cx, c = y + 0.5 - b.cy, d = z + 0.5 - b.cz;
    xx += c * c + d * d; yy += a * a + d * d; zz += a * a + c * c; xy -= a * c; xz -= a * d; yz -= c * d;
  }
  // Eigenträgheit der Blöcke plus etwas Reserve gegen extrem dünne Stangen
  const e = b.n * 0.4, k = v2;
  xx = (xx + e) * k; yy = (yy + e) * k; zz = (zz + e) * k; xy *= k; xz *= k; yz *= k;
  const floor = (xx + yy + zz) * 0.04; xx += floor; yy += floor; zz += floor;
  const A = yy * zz - yz * yz, B = xz * yz - xy * zz, C = xy * yz - xz * yy, det = xx * A + xy * B + xz * C;
  return new Float64Array([A / det, B / det, C / det, B / det, (xx * zz - xz * xz) / det, (xy * xz - xx * yz) / det, C / det, (xy * xz - xx * yz) / det, (xx * yy - xy * xy) / det]);
}

const HIT = { d: 0, nx: 0, ny: 0, nz: 0 };
/* Kugel gegen Blockgitter in Blockeinheiten. get(x,y,z) != 0 heißt fest. Tiefste Berührung in HIT. */
function sphereHit(get, x, y, z, r) {
  const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z);
  if (get(X, Y, Z)) {
    // Mittelpunkt steckt drin: kürzester Weg an die Luft, nach oben bevorzugt
    let best = 1e9;
    const fx = x - X, fy = y - Y, fz = z - Z;
    for (let k = 0; k < 4; k++) {
      if (k + 1 - fy - 0.15 < best && !get(X, Y + k + 1, Z)) { best = k + 1 - fy - 0.15; HIT.nx = 0; HIT.ny = 1; HIT.nz = 0; }
      if (k > 1) continue;
      if (k + 1 - fx < best && !get(X + k + 1, Y, Z)) { best = k + 1 - fx; HIT.nx = 1; HIT.ny = 0; HIT.nz = 0; }
      if (k + fx < best && !get(X - k - 1, Y, Z)) { best = k + fx; HIT.nx = -1; HIT.ny = 0; HIT.nz = 0; }
      if (k + 1 - fz < best && !get(X, Y, Z + k + 1)) { best = k + 1 - fz; HIT.nx = 0; HIT.ny = 0; HIT.nz = 1; }
      if (k + fz < best && !get(X, Y, Z - k - 1)) { best = k + fz; HIT.nx = 0; HIT.ny = 0; HIT.nz = -1; }
      if (k + fy < best && !get(X, Y - k - 1, Z)) { best = k + fy; HIT.nx = 0; HIT.ny = -1; HIT.nz = 0; }
    }
    if (best > 1e8) { best = 1; HIT.nx = 0; HIT.ny = 1; HIT.nz = 0; }
    HIT.d = Math.max(0, best) + r;
    return true;
  }
  let dm = r * r, hit = false, hx = 0, hy = 0, hz = 0;
  const x0 = Math.floor(x - r), x1 = Math.floor(x + r), y0 = Math.floor(y - r), y1 = Math.floor(y + r), z0 = Math.floor(z - r), z1 = Math.floor(z + r);
  for (let c = y0; c <= y1; c++) for (let d = z0; d <= z1; d++) for (let a = x0; a <= x1; a++) {
    if (a === X && c === Y && d === Z) continue;
    const dx = x - (a < X ? X : a > X ? a : x), dy = y - (c < Y ? Y : c > Y ? c : y), dz = z - (d < Z ? Z : d > Z ? d : z);
    const q = dx * dx + dy * dy + dz * dz;
    if (q < dm && get(a, c, d)) { dm = q; hx = dx; hy = dy; hz = dz; hit = true; }
  }
  if (!hit) return false;
  const l = Math.sqrt(dm);
  HIT.d = r - l;
  if (l > 1e-6) { HIT.nx = hx / l; HIT.ny = hy / l; HIT.nz = hz / l; } else { HIT.nx = 0; HIT.ny = 1; HIT.nz = 0; }
  return true;
}

const CON = 32; // Zahlen je Kontakt
export class Bodies {
  constructor(world, hooks) {
    this.world = world; this.h = hooks || {};
    this.list = new Map(); this.next = 1; this.tick = 0; this.rnd = 0x9e3779b9;
    this.con = new Float64Array(CON * 4096); this.cb = new Array(4096); this.nc = 0;
    this.get = (x, y, z) => world.get(x, y, z);
  }

  ids(n) {
    // n aufeinanderfolgende freie Nummern
    for (;;) {
      if (this.next + n > 65000) this.next = 1;
      let ok = true;
      for (let k = 0; k < n; k++) if (this.list.has(this.next + k)) { this.next += k + 1; ok = false; break; }
      if (ok) { const id = this.next; this.next += n; return id; }
    }
  }
  random() { this.rnd = (Math.imul(this.rnd, 1664525) + 1013904223) >>> 0; return this.rnd; }

  add(comp, owner) {
    if (comp.length < BODY_MIN * 2 || this.list.size >= BODY_MAX_COUNT) return 0;
    const b = makeBody(this.ids(1), comp);
    this.setup(b, owner, this.tick + LIFE, 0);
    // Kein Gebäude bricht überall gleichzeitig weg: mit einer Seite voran fallen
    const a = ((this.random() >>> 16) / 65536) * 6.283, w = b.n > 300 ? 0.26 : 0.1;
    b.wx = Math.cos(a) * w; b.wz = Math.sin(a) * w;
    return b.id;
  }
  setup(b, owner, end, gen) {
    b.owner = owner ?? null; b.vx = b.vy = b.vz = 0; b.wx = b.wy = b.wz = 0;
    b.end = end; b.gen = gen; b.born = this.tick; b.still = 0; b.ground = false; b.nextHit = 0; b.crack = 0;
    b.pts = samplePoints(b); b.im = 1 / b.n; b.ib = invInertia(b);
    b.iw = new Float64Array(9); b.m = rotation(b.qx, b.qy, b.qz, b.qw, new Float64Array(9));
    b.local = (x, y, z) => (x < 0 || y < 0 || z < 0 || x >= b.sx || y >= b.sy || z >= b.sz ? 0 : b.g[x + z * b.sx + y * b.sx * b.sz]);
    this.inertia(b);
    this.list.set(b.id, b);
  }
  inertia(b) {
    // R * I^-1 * R^T
    const m = b.m, a = b.ib, o = b.iw;
    for (let i = 0; i < 3; i++) {
      const p = m[i * 3], q = m[i * 3 + 1], r = m[i * 3 + 2];
      const t0 = p * a[0] + q * a[3] + r * a[6], t1 = p * a[1] + q * a[4] + r * a[7], t2 = p * a[2] + q * a[5] + r * a[8];
      for (let j = 0; j < 3; j++) o[i * 3 + j] = t0 * m[j * 3] + t1 * m[j * 3 + 1] + t2 * m[j * 3 + 2];
    }
  }

  /* ---------- ein Tick ---------- */
  step() {
    this.tick++;
    if (!this.list.size) return;
    this.crash = [];
    for (const b of this.list.values()) { b.ground = false; b.peak = 0; }
    for (let s = 0; s < SUB; s++) this.sub();
    const splits = [], bakes = [], hits = [];
    for (const b of this.list.values()) {
      const w2 = (b.wx * b.wx + b.wy * b.wy + b.wz * b.wz) * b.rad * b.rad, v2 = b.vx * b.vx + b.vy * b.vy + b.vz * b.vz;
      b.still = b.ground && v2 < 0.25 && w2 < 0.6 ? b.still + 1 : Math.max(0, b.still - 3);
      if (b.peak > 0) this.judge(b, splits, hits);
      if (b.still > 22 || this.tick > b.end || !(Math.abs(b.x) < 1e4)) bakes.push(b);
    }
    // Erst jetzt nach außen melden, die Welt darf sich dabei ändern
    hits.sort((p, q) => q.r8 - p.r8);
    for (const p of hits.slice(0, 3)) this.h.onImpact?.(p.x, p.y, p.z, p.r8, p.owner);
    for (const [b, seed] of splits) if (this.list.has(b.id)) this.split(b, seed);
    let left = 2;     // höchstens zwei pro Tick, das Ablegen kostet am meisten
    for (const b of bakes) if (this.list.get(b.id) === b && left-- > 0) this.bake(b);
  }

  /* Folgen des härtesten Aufpralls dieses Ticks */
  judge(b, splits, hits) {
    const v = b.peak, t = this.tick;
    const weight = Math.sqrt(b.n);
    if (v > 4.5 && b.n > 120 && t >= b.nextHit) {
      const r8 = Math.min(40, Math.round((4 + weight * v * 0.055) * (b.hitGround ? 0.6 : 1)));
      if (r8 >= 9) { hits.push({ x: b.hx, y: b.hy, z: b.hz, r8, owner: b.owner }); b.nextHit = t + 9; }
    }
    const need = b.n > 2500 ? 4.6 : b.n > 700 ? 5.6 : b.n > 200 ? 7 : 9;
    if (v > need && b.gen < (b.n > 500 ? 6 : 4) && b.n >= BODY_MIN * 2 && t - b.born > 7 && b.end - t > 60) {
      // Aufschlagpunkt ins Gitter umrechnen
      const m = b.m, dx = b.hx - b.x, dy = b.hy - b.y, dz = b.hz - b.z;
      const f = (l, c, s) => Math.max(0, Math.min(63, Math.floor(((l / VOX + c) / s) * 64)));
      const ix = f(m[0] * dx + m[3] * dy + m[6] * dz, b.cx, b.sx), iy = f(m[1] * dx + m[4] * dy + m[7] * dz, b.cy, b.sy), iz = f(m[2] * dx + m[5] * dy + m[8] * dz, b.cz, b.sz);
      const power = Math.min(7, Math.floor((v - need) * 0.4 + weight * 0.03));
      splits.push([b, (ix | (iy << 6) | (iz << 12) | (power << 18) | ((this.random() >>> 21) << 21)) >>> 0]);
    }
  }

  split(b, seed) {
    const { parts } = splitBody(b, seed);
    if (this.list.size - 1 + parts.length > BODY_MAX_COUNT + 8) return;
    this.list.delete(b.id);
    const base = this.ids(Math.max(1, parts.length));
    parts.forEach((p, i) => {
      childPose(b, p); p.id = base + i;
      const rx = p.x - b.x, ry = p.y - b.y, rz = p.z - b.z;
      this.setup(p, b.owner, b.end, b.gen + 1);
      const jit = () => ((this.random() >>> 16) / 65536 - 0.5) * 0.9;
      const power = (seed >>> 18) & 7, out = (0.6 + power * 0.22 + Math.max(0, Math.min(1.6, ry * 0.25))) * (0.5 + (this.random() >>> 16) / 65536);
      const l = Math.sqrt(rx * rx + rz * rz) + 1;
      p.vx = b.vx + b.wy * rz - b.wz * ry + (rx / l) * out + jit();
      p.vy = b.vy + b.wz * rx - b.wx * rz;
      p.vz = b.vz + b.wx * ry - b.wy * rx + (rz / l) * out + jit();
      const k = 1 / Math.max(1, p.rad * 0.24);
      p.wx = b.wx + (rz / l) * out * k + jit() * k; p.wy = b.wy + jit() * k * 0.5; p.wz = b.wz - (rx / l) * out * k + jit() * k;
    });
    this.h.onSplit?.(b.id, seed, base);
  }

  /* Endlage: bleibt liegen, wie es liegt. Nur fast gerade Stücke rasten ein,
     und schwebt das Blockbild knapp über dem Boden, sinkt es ein kleines Stück. */
  bake(b) {
    let { x, y, z, qx, qy, qz, qw } = b;
    const s = snapQuat(b.m);
    if (s) {
      const m = rotation(s[0], s[1], s[2], s[3], new Float64Array(9));
      const off = (p, i) => { const c = p / VOX - m[i * 3] * b.cx - m[i * 3 + 1] * b.cy - m[i * 3 + 2] * b.cz; return (Math.round(c) - c) * VOX; };
      const dx = off(x, 0), dy = off(y, 1), dz = off(z, 2);
      if (dx * dx + dy * dy + dz * dz < 0.045) { [qx, qy, qz, qw] = s; x += dx; y += dy; z += dz; }
    }
    const p = Float32Array.of(x, y, z, qx, qy, qz, qw), y0 = p[1];
    const gap = () => {
      const cells = raster(this.world, b, p[0], p[1], p[2], p[3], p[4], p[5], p[6]);
      return cells.length ? this.world.dropDistance(cells) : 0;
    };
    let d = gap();
    // Liegt es auf einem Teil, das selbst noch nicht zur Ruhe kam? Dann später noch mal.
    if (d > 1 && this.tick < b.end) { b.still = 8; return; }
    if (d === 1) for (const down of [0.12, 0.25, 0.4]) { p[1] = y0 - down; if (!(d = gap())) break; }
    if (d) { p[1] = y0; d = gap(); if (d <= 4) p[1] = y0 - d * VOX; }
    this.list.delete(b.id);
    this.h.onBake?.(b.id, p, b);
  }

  sub() {
    const h = H2;
    for (const b of this.list.values()) {
      b.vy -= G * h;
      const l = Math.sqrt(b.vx * b.vx + b.vy * b.vy + b.vz * b.vz);
      if (l > VMAX) { const k = VMAX / l; b.vx *= k; b.vy *= k; b.vz *= k; }
      const w = Math.sqrt(b.wx * b.wx + b.wy * b.wy + b.wz * b.wz) * Math.max(1, b.rad);
      const k = (w > VMAX ? VMAX / w : 1) * 0.998;
      b.wx *= k; b.wy *= k; b.wz *= k;
      b.near = false;
    }
    this.nc = 0;
    const bs = [...this.list.values()];
    for (const b of bs) this.worldContacts(b);
    for (let i = 0; i < bs.length; i++) for (let j = i + 1; j < bs.length; j++) {
      const a = bs[i], b = bs[j], dx = a.x - b.x, dy = a.y - b.y, dz = a.z - b.z, r = a.rad + b.rad;
      // frisch gebrochene Geschwister kurz in Ruhe lassen, sie berühren sich ja noch
      if (dx * dx + dy * dy + dz * dz < r * r && !(a.born === b.born && a.gen && this.tick - a.born < 10)) { this.pairContacts(a, b); this.pairContacts(b, a); }
    }
    this.solve();
    for (const b of bs) {
      b.x += b.vx * h; b.y += b.vy * h; b.z += b.vz * h;
      const { qx, qy, qz, qw, wx, wy, wz } = b, k = h * 0.5;
      b.qx += k * (wx * qw + wy * qz - wz * qy); b.qy += k * (wy * qw + wz * qx - wx * qz);
      b.qz += k * (wz * qw + wx * qy - wy * qx); b.qw -= k * (wx * qx + wy * qy + wz * qz);
      const n = 1 / Math.sqrt(b.qx * b.qx + b.qy * b.qy + b.qz * b.qz + b.qw * b.qw);
      b.qx *= n; b.qy *= n; b.qz *= n; b.qw *= n;
      rotation(b.qx, b.qy, b.qz, b.qw, b.m); this.inertia(b);
      if (b.near) { b.vx *= 0.992; b.vz *= 0.992; b.wx *= 0.985; b.wy *= 0.985; b.wz *= 0.985; }
    }
  }

  worldContacts(b) {
    const { pts, m } = b, r = R / VOX, n = pts.length;
    // liegt weit über allem? Dann reicht das Tasten nicht, aber die Kosten sind klein genug
    let c = 0;
    const from = this.nc;
    for (let k = 0; k < n && c < MAX_CON; k += 3) {
      const lx = pts[k], ly = pts[k + 1], lz = pts[k + 2];
      const rx = m[0] * lx + m[1] * ly + m[2] * lz, ry = m[3] * lx + m[4] * ly + m[5] * lz, rz = m[6] * lx + m[7] * ly + m[8] * lz;
      if (!sphereHit(this.get, (b.x + rx) / VOX, (b.y + ry) / VOX, (b.z + rz) / VOX, r)) continue;
      this.push(b, null, rx, ry, rz, HIT.nx, HIT.ny, HIT.nz, HIT.d * VOX);
      c++;
    }
    if (c) this.peak(b, from, true);
  }
  pairContacts(a, b) {
    const { pts, m } = a, w = b.m, r = R / VOX, n = pts.length, far = (b.rad + 0.5) ** 2;
    let c = 0;
    const from = this.nc;
    for (let k = 0; k < n && c < 40; k += 3) {
      const lx = pts[k], ly = pts[k + 1], lz = pts[k + 2];
      const rx = m[0] * lx + m[1] * ly + m[2] * lz, ry = m[3] * lx + m[4] * ly + m[5] * lz, rz = m[6] * lx + m[7] * ly + m[8] * lz;
      const dx = a.x + rx - b.x, dy = a.y + ry - b.y, dz = a.z + rz - b.z;
      if (dx * dx + dy * dy + dz * dz > far) continue;
      const u = (w[0] * dx + w[3] * dy + w[6] * dz) / VOX + b.cx, v = (w[1] * dx + w[4] * dy + w[7] * dz) / VOX + b.cy, q = (w[2] * dx + w[5] * dy + w[8] * dz) / VOX + b.cz;
      if (u < -1 || v < -1 || q < -1 || u > b.sx + 1 || v > b.sy + 1 || q > b.sz + 1) continue;
      if (!sphereHit(b.local, u, v, q, r)) continue;
      const { nx, ny, nz } = HIT;
      this.push(a, b, rx, ry, rz, w[0] * nx + w[1] * ny + w[2] * nz, w[3] * nx + w[4] * ny + w[5] * nz, w[6] * nx + w[7] * ny + w[8] * nz, HIT.d * VOX);
      c++;
    }
    if (c) this.peak(a, from, false);
  }

  /* Normale zeigt immer von B (oder der Welt) zu A */
  push(a, b, rx, ry, rz, nx, ny, nz, pen) {
    if (this.nc >= 4095) return;
    const i = this.nc++, c = this.con, o = i * CON;
    this.cb[i] = [a, b];
    const x = rx - nx * R, y = ry - ny * R, z = rz - nz * R;
    c[o] = x; c[o + 1] = y; c[o + 2] = z;
    let sx = 0, sy = 0, sz = 0;
    if (b) { sx = a.x + x - b.x; sy = a.y + y - b.y; sz = a.z + z - b.z; }
    c[o + 3] = sx; c[o + 4] = sy; c[o + 5] = sz;
    c[o + 6] = nx; c[o + 7] = ny; c[o + 8] = nz;
    // zwei Tangenten
    let ux, uy, uz;
    if (Math.abs(ny) > 0.7) { const l = Math.sqrt(ny * ny + nz * nz); ux = 0; uy = -nz / l; uz = ny / l; } else { const l = Math.sqrt(nx * nx + nz * nz); ux = -nz / l; uy = 0; uz = nx / l; }
    c[o + 9] = ux; c[o + 10] = uy; c[o + 11] = uz;
    c[o + 12] = ny * uz - nz * uy; c[o + 13] = nz * ux - nx * uz; c[o + 14] = nx * uy - ny * ux;
    for (let k = 0; k < 3; k++) {
      const p = o + 6 + k * 3;
      let e = a.im + this.ang(a, x, y, z, c[p], c[p + 1], c[p + 2]);
      if (b) e += b.im + this.ang(b, sx, sy, sz, c[p], c[p + 1], c[p + 2]);
      c[o + 15 + k] = 1 / e;
    }
    const vn = this.rel(a, b, o, 6);
    c[o + 18] = Math.max(vn < -3 ? -vn * 0.08 : 0, Math.min(2, Math.max(0, pen - 0.02) * 9));
    c[o + 19] = c[o + 20] = c[o + 21] = 0;
    c[o + 22] = vn;
  }
  ang(b, x, y, z, nx, ny, nz) {
    const a = y * nz - z * ny, c = z * nx - x * nz, d = x * ny - y * nx, I = b.iw;
    return a * (I[0] * a + I[1] * c + I[2] * d) + c * (I[3] * a + I[4] * c + I[5] * d) + d * (I[6] * a + I[7] * c + I[8] * d);
  }
  rel(a, b, o, d) {
    const c = this.con, x = c[o], y = c[o + 1], z = c[o + 2];
    let vx = a.vx + a.wy * z - a.wz * y, vy = a.vy + a.wz * x - a.wx * z, vz = a.vz + a.wx * y - a.wy * x;
    if (b) { const p = c[o + 3], q = c[o + 4], r = c[o + 5]; vx -= b.vx + b.wy * r - b.wz * q; vy -= b.vy + b.wz * p - b.wx * r; vz -= b.vz + b.wx * q - b.wy * p; }
    return vx * c[o + d] + vy * c[o + d + 1] + vz * c[o + d + 2];
  }
  peak(b, from, ground) {
    // mittlerer Punkt der harten Kontakte, nicht irgendeine Ecke
    let v = 0, x = 0, y = 0, z = 0, w = 0, up = 0;
    const c = this.con;
    b.near = true; b.ground = b.ground || ground;
    for (let i = from; i < this.nc; i++) { const q = -c[i * CON + 22]; if (q > v) v = q; }
    if (v < 3 || v <= b.peak) return;
    for (let i = from; i < this.nc; i++) {
      const o = i * CON, q = -c[o + 22];
      if (q < v * 0.8) continue;
      x += c[o]; y += c[o + 1]; z += c[o + 2]; up += c[o + 7]; w++;
    }
    b.peak = v; b.hx = b.x + x / w; b.hy = b.y + y / w; b.hz = b.z + z / w; b.hitGround = up / w > 0.7 && b.hy < 3;
  }
  apply(b, x, y, z, jx, jy, jz, s) {
    const I = b.iw, k = b.im * s;
    b.vx += jx * k; b.vy += jy * k; b.vz += jz * k;
    const a = (y * jz - z * jy) * s, c = (z * jx - x * jz) * s, d = (x * jy - y * jx) * s;
    b.wx += I[0] * a + I[1] * c + I[2] * d; b.wy += I[3] * a + I[4] * c + I[5] * d; b.wz += I[6] * a + I[7] * c + I[8] * d;
  }
  solve() {
    const c = this.con;
    for (let it = 0; it < ITER; it++) for (let q = 0; q < this.nc; q++) {
      const i = it & 1 ? this.nc - 1 - q : q, o = i * CON, a = this.cb[i][0], b = this.cb[i][1];
      let j = (c[o + 18] - this.rel(a, b, o, 6)) * c[o + 15];
      const old = c[o + 19]; c[o + 19] = Math.max(0, old + j); j = c[o + 19] - old;
      this.imp(a, b, o, 6, j);
      const lim = MU * c[o + 19];
      for (let k = 0; k < 2; k++) {
        const e = o + 20 + k, p = c[e];
        let t = p - this.rel(a, b, o, 9 + k * 3) * c[o + 16 + k];
        t = t > lim ? lim : t < -lim ? -lim : t;
        c[e] = t; this.imp(a, b, o, 9 + k * 3, t - p);
      }
    }
  }
  imp(a, b, o, d, j) {
    if (!j) return;
    const c = this.con, x = c[o + d] * j, y = c[o + d + 1] * j, z = c[o + d + 2] * j;
    this.apply(a, c[o], c[o + 1], c[o + 2], x, y, z, 1);
    if (b) this.apply(b, c[o + 3], c[o + 4], c[o + 5], x, y, z, -1);
  }

  /* ---------- Abfragen ---------- */
  raycast(ox, oy, oz, dx, dy, dz, max) {
    let best = null;
    for (const b of this.list.values()) {
      const ex = b.x - ox, ey = b.y - oy, ez = b.z - oz, al = ex * dx + ey * dy + ez * dz;
      if (al < -b.rad || al - b.rad > max || ex * ex + ey * ey + ez * ez - al * al > b.rad * b.rad) continue;
      const m = b.m, s = [b.sx, b.sy, b.sz];
      const p = [-(m[0] * ex + m[3] * ey + m[6] * ez) / VOX + b.cx, -(m[1] * ex + m[4] * ey + m[7] * ez) / VOX + b.cy, -(m[2] * ex + m[5] * ey + m[8] * ez) / VOX + b.cz];
      const d = [m[0] * dx + m[3] * dy + m[6] * dz, m[1] * dx + m[4] * dy + m[7] * dz, m[2] * dx + m[5] * dy + m[8] * dz];
      let a = 0, e = (best ? best.t : max) / VOX;
      for (let k = 0; k < 3; k++) {
        if (Math.abs(d[k]) < 1e-9) { if (p[k] < 0 || p[k] > s[k]) e = -1; continue; }
        let t0 = -p[k] / d[k], t1 = (s[k] - p[k]) / d[k];
        if (t0 > t1) { const t = t0; t0 = t1; t1 = t; }
        if (t0 > a) a = t0; if (t1 < e) e = t1;
      }
      if (a > e) continue;
      // Gitter durchlaufen
      const c = [0, 0, 0], st = [0, 0, 0], tn = [0, 0, 0], td = [0, 0, 0];
      for (let k = 0; k < 3; k++) {
        const v = p[k] + d[k] * (a + 1e-6);
        c[k] = Math.max(0, Math.min(s[k] - 1, Math.floor(v))); st[k] = d[k] > 0 ? 1 : -1;
        td[k] = d[k] ? Math.abs(1 / d[k]) : Infinity; tn[k] = d[k] ? ((d[k] > 0 ? c[k] + 1 : c[k]) - p[k]) / d[k] : Infinity;
      }
      let t = a;
      while (t <= e) {
        if (b.local(c[0], c[1], c[2])) { best = { t: t * VOX, id: b.id }; break; }
        const k = tn[0] < tn[1] ? (tn[0] < tn[2] ? 0 : 2) : tn[1] < tn[2] ? 1 : 2;
        t = tn[k]; tn[k] += td[k]; c[k] += st[k];
        if (c[k] < 0 || c[k] >= s[k]) break;
      }
    }
    return best;
  }

  hits(x, y, z, h) {
    let best = null;
    for (const b of this.list.values()) {
      const ex = x - b.x, ey = y + h * 0.5 - b.y, ez = z - b.z, r = b.rad + 1;
      if (ex * ex + ey * ey + ez * ez > r * r) continue;
      const m = b.m;
      for (let k = 0; k < 15; k++) {
        const c = k % 5, px = ex + (c === 1 ? 0.33 : c === 2 ? -0.33 : 0), pz = ez + (c === 3 ? 0.33 : c === 4 ? -0.33 : 0), py = ey + (((k / 5) | 0) - 1) * h * 0.48;
        const u = (m[0] * px + m[3] * py + m[6] * pz) / VOX + b.cx, v = (m[1] * px + m[4] * py + m[7] * pz) / VOX + b.cy, w = (m[2] * px + m[5] * py + m[8] * pz) / VOX + b.cz;
        if (!b.local(Math.floor(u), Math.floor(v), Math.floor(w))) continue;
        const vx = b.vx + b.wy * pz - b.wz * py, vy = b.vy + b.wz * px - b.wx * pz, vz = b.vz + b.wx * py - b.wy * px;
        const speed = Math.sqrt(vx * vx + vy * vy + vz * vz);
        if (best && best.speed >= speed) continue;
        // in Bewegungsrichtung wegschieben, bei ruhenden Teilen weg vom Schwerpunkt
        let nx = vx, ny = vy, nz = vz, l = speed;
        if (l < 0.5) { nx = ex; ny = 0; nz = ez; l = Math.sqrt(nx * nx + nz * nz) || 1; }
        best = { id: b.id, speed, nx: nx / l, ny: ny / l, nz: nz / l, owner: b.owner };
      }
    }
    return best;
  }

  blast(x, y, z, radius, force) {
    for (const b of this.list.values()) {
      const dx = b.x - x, dy = b.y - y, dz = b.z - z, l = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
      const gap = l - b.rad * 0.6;
      if (gap > radius) continue;
      // kleine Teile fliegen, Hochhäuser zucken nur
      const j = (force * (1 - Math.max(0, gap) / radius) * Math.min(b.n, 260));
      const k = Math.min(1, radius * 0.5 / l);
      this.apply(b, -dx * k, -dy * k, -dz * k, (dx / l) * j, (dy / l) * j + j * 0.35, (dz / l) * j, 1);
      b.still = 0;
    }
  }

  writePoses(w) {
    w.u8(Math.min(255, this.list.size));
    for (const b of this.list.values()) w.u16(b.id).f32(b.x).f32(b.y).f32(b.z).i16(q15(b.qx)).i16(q15(b.qy)).i16(q15(b.qz)).i16(q15(b.qw));
  }
  writeFull(w) {
    w.u8(Math.min(255, this.list.size));
    for (const b of this.list.values()) {
      w.u16(b.id).f32(b.x).f32(b.y).f32(b.z).f32(b.qx).f32(b.qy).f32(b.qz).f32(b.qw).u8(b.ox).u8(b.oy).u8(b.oz).u8(b.sx).u8(b.sy).u8(b.sz);
      const g = b.g;
      for (let i = 0; i < g.length;) { let n = 1; while (n < 255 && i + n < g.length && g[i + n] === g[i]) n++; w.u8(g[i]).u8(n); i += n; }
    }
  }
  clear() { this.list.clear(); this.nc = 0; }
}

/* Nächste gerade Ausrichtung, wenn höchstens 2 Grad fehlen */
function snapQuat(m) {
  const r = new Float64Array(9), used = [false, false, false];
  for (let c = 0; c < 3; c++) {
    let k = 0;
    for (let i = 1; i < 3; i++) if (Math.abs(m[i * 3 + c]) > Math.abs(m[k * 3 + c])) k = i;
    if (used[k] || Math.abs(m[k * 3 + c]) < 0.99939) return null;
    used[k] = true; r[k * 3 + c] = m[k * 3 + c] > 0 ? 1 : -1;
  }
  const t = r[0] + r[4] + r[8];
  let x, y, z, w;
  if (t > 0) { const s = Math.sqrt(t + 1) * 2; w = s / 4; x = (r[7] - r[5]) / s; y = (r[2] - r[6]) / s; z = (r[3] - r[1]) / s; }
  else if (r[0] >= r[4] && r[0] >= r[8]) { const s = Math.sqrt(1 + r[0] - r[4] - r[8]) * 2; w = (r[7] - r[5]) / s; x = s / 4; y = (r[1] + r[3]) / s; z = (r[2] + r[6]) / s; }
  else if (r[4] >= r[8]) { const s = Math.sqrt(1 + r[4] - r[0] - r[8]) * 2; w = (r[2] - r[6]) / s; x = (r[1] + r[3]) / s; y = s / 4; z = (r[5] + r[7]) / s; }
  else { const s = Math.sqrt(1 + r[8] - r[0] - r[4]) * 2; w = (r[3] - r[1]) / s; x = (r[2] + r[6]) / s; y = (r[5] + r[7]) / s; z = s / 4; }
  return [x, y, z, w];
}
