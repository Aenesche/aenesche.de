/* Baut aus einem Startwert ein Abrissviertel. Jede Runde ein neues. */
import { W, H, D, GROUND as G, MAT as M } from './const.js';
import { World } from './world.js';

export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const LOT = 40, ROAD = 6, FH = 8; // Grundstück, Straße, Etagenhöhe in Blöcken

/* Kleine Karte: nur die vier mittleren Grundstücke, der Zaun steht mitten auf der Ringstraße */
export const SMALL = { a: 47, b: 141, top: G + 12 };

export function generate(seed, small = false) {
  const w = new World();
  const r = rng(seed);
  const ri = (a, b) => a + Math.floor(r() * (b - a + 1));
  const pick = (a) => a[Math.floor(r() * a.length)];
  const box = (x0, y0, z0, x1, y1, z1, m) => {
    for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) w.set(x, y, z, m);
  };

  // Boden
  box(0, 0, 0, W - 1, 0, D - 1, M.ROCK);
  box(0, 1, 0, W - 1, G - 2, D - 1, M.DIRT);
  box(0, G - 1, 0, W - 1, G - 1, D - 1, M.ASPHALT);
  const lotAt = (i) => 4 + i * (LOT + ROAD) + (i > 1 ? 2 : 0);

  // Straßenmarkierung
  for (const c of [lotAt(1) - 3, lotAt(3) - 3]) for (let i = 4; i < W - 4; i++) {
    if (i % 10 < 5) { w.set(c, G - 1, i, M.LINE); w.set(i, G - 1, c, M.LINE); }
  }

  function stairs(x, y, z, dir, height, m) {
    // 4 breit, steigt entlang x; dir = +1/-1
    for (let s = 0; s < height; s++) box(x + dir * s, y, z, x + dir * s, y + s, z + 3, m);
  }

  function building(x0, z0, lx, lz, floors, wall, slab, opts = {}) {
    const x1 = x0 + lx - 1, z1 = z0 + lz - 1;
    if (!opts.skeleton) box(x0, G - 1, z0, x1, G - 1, z1, slab);
    for (let f = 0; f < floors; f++) {
      const y0 = G + f * FH;
      // Wände
      if (!opts.skeleton) {
        const bare = opts.lobby && f === 0;
        for (let y = y0; y < y0 + FH - 1; y++) for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) {
          const ex = x === x0 || x === x1, ez = z === z0 || z === z1;
          if (!ex && !ez) continue;
          if (bare) continue;
          const along = ex ? z - z0 : x - x0, len = ex ? lz : lx;
          const h = y - y0;
          let m = wall;
          const inWin = along > 2 && along < len - 3 && (along - 3) % 6 < 3;
          if (h >= 2 && h <= 4 && inWin) m = opts.glass === false ? 0 : M.GLASS;
          w.set(x, y, z, m);
        }
        if (!bare && f === 0) {
          const mx = x0 + (lx >> 1), mz = z0 + (lz >> 1);
          box(mx - 2, y0, z0, mx + 1, y0 + 4, z0, 0);
          box(mx - 2, y0, z1, mx + 1, y0 + 4, z1, 0);
          box(x0, y0, mz - 2, x0, y0 + 4, mz + 1, 0);
          box(x1, y0, mz - 2, x1, y0 + 4, mz + 1, 0);
        } else if (!bare && f > 0) {
          // Balkontür
          const mx = x0 + (lx >> 1);
          const front = r() < 0.5 ? z0 : z1;
          box(mx - 1, y0, front, mx + 1, y0 + 4, front, 0);
          const out = front === z0 ? -1 : 1;
          box(mx - 3, y0 - 1, Math.min(front, front + out * 4), mx + 3, y0 - 1, Math.max(front, front + out * 4), slab);
        }
      }
      if (opts.skeleton || (opts.lobby && f === 0)) {
        const px = [x0 + 1, x0 + (lx >> 1) - 1, x1 - 2], pz = [z0 + 1, z0 + (lz >> 1) - 1, z1 - 2];
        px.forEach((a, i) => pz.forEach((b, j) => {
          if (i === 1 && j === 1 && !opts.skeleton) return;
          box(a, y0, b, a + 1, y0 + FH - 2, b + 1, M.CONCRETE);
        }));
      }
      // Decke
      box(x0, y0 + FH - 1, z0, x1, y0 + FH - 1, z1, slab);
      // Zwischenwand
      if (!opts.skeleton && lx > 16 && !(opts.lobby && f === 0)) {
        const px = x0 + (lx >> 1) + ri(-1, 1);
        box(px, y0, z0 + 6, px, y0 + FH - 2, z1 - 1, M.PLASTER);
        const dz = ri(z0 + 9, z1 - 7);
        box(px, y0, dz, px, y0 + 4, dz + 3, 0);
      }
    }
    // Treppen: abwechselnd hin und her, mit Loch in der Decke
    for (let f = 0; f < floors; f++) {
      const y0 = G + f * FH, odd = f % 2;
      const sz = z0 + 1 + odd * 4;
      const sx = x0 + 3;
      box(sx - 1, y0 + FH - 1, sz, sx + FH - 1, y0 + FH - 1, sz + 3, 0);
      box(sx - 1, y0, sz, sx + FH + 1, y0 + FH - 2, sz + 3, 0);
      stairs(sx, y0, sz, 1, FH, slab === M.WOOD ? M.WOOD : M.CONCRETE);
    }
    // Brüstung
    const yt = G + floors * FH;
    if (!opts.skeleton) for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) {
      if (x === x0 || x === x1 || z === z0 || z === z1) { w.set(x, yt, z, wall); if ((x + z) % 4 < 2) w.set(x, yt + 1, z, wall); }
    }
    return yt;
  }

  function container(x, y, z, alongX, m, open) {
    const lx = alongX ? 13 : 6, lz = alongX ? 6 : 13;
    box(x, y, z, x + lx - 1, y + 5, z + lz - 1, m);
    box(x + 1, y + 1, z + 1, x + lx - 2, y + 4, z + lz - 2, 0);
    if (open) {
      if (alongX) { box(x, y + 1, z + 1, x, y + 4, z + 4, 0); box(x + 12, y + 1, z + 1, x + 12, y + 4, z + 4, 0); }
      else { box(x + 1, y + 1, z, x + 4, y + 4, z, 0); box(x + 1, y + 1, z + 12, x + 4, y + 4, z + 12, 0); }
    }
  }

  function tree(x, z) {
    const h = ri(6, 9);
    box(x, G, z, x + 1, G + h, z + 1, M.TRUNK);
    const cy = G + h + 1;
    for (let yy = -3; yy <= 3; yy++) for (let zz = -4; zz <= 5; zz++) for (let xx = -4; xx <= 5; xx++) {
      const q = (xx - 0.5) ** 2 + (zz - 0.5) ** 2 + (yy * 1.35) ** 2;
      if (q < 17 + r() * 5 && !w.get(x + xx, cy + yy, z + zz)) w.set(x + xx, cy + yy, z + zz, M.LEAF);
    }
  }

  const crate = (x, z, s = 3, y = G) => box(x, y, z, x + s - 1, y + s - 1, z + s - 1, M.WOOD);
  const barrier = (x, z, alongX) => alongX ? box(x, G, z, x + 7, G + 1, z, M.CONCRETE) : box(x, G, z, x, G + 1, z + 7, M.CONCRETE);

  const lots = {
    house(x, z) {
      box(x, G - 1, z, x + LOT - 1, G - 1, z + LOT - 1, M.GRASS);
      const lx = ri(22, 28), lz = ri(20, 26);
      const hx = x + ((LOT - lx) >> 1), hz = z + ((LOT - lz) >> 1);
      building(hx, hz, lx, lz, ri(2, 3), pick([M.BRICK, M.PLASTER, M.BRICK]), M.WOOD);
      if (r() < 0.8) tree(x + 2, z + 3);
      if (r() < 0.8) tree(x + LOT - 5, z + LOT - 5);
    },
    skeleton(x, z) {
      box(x, G - 1, z, x + LOT - 1, G - 1, z + LOT - 1, M.DIRT);
      building(x + 6, z + 7, 28, 26, 3, 0, M.CONCRETE, { skeleton: true });
      crate(x + 2, z + 2, 4); crate(x + LOT - 6, z + 30); crate(x + LOT - 5, z + 27, 2);
      box(x + 1, G, z + 14, x + 3, G + 2, z + 22, M.BRICK);
    },
    yard(x, z) {
      const cols = [M.RED, M.BLUE, M.GREEN, M.ORANGE];
      for (let a = 0; a < 2; a++) for (let b = 0; b < 4; b++) {
        if (r() < 0.12) continue;
        const cx = x + 2 + a * 21 + ri(0, 2), cz = z + 1 + b * 10;
        const n = ri(1, 3);
        for (let k = 0; k < n; k++) container(cx + (k ? ri(0, 2) : 0), G + k * 6, cz, true, pick(cols), r() < 0.6);
        if (n > 1) crate(cx + 14, cz + 1, 3);
      }
    },
    park(x, z) {
      box(x, G - 1, z, x + LOT - 1, G - 1, z + LOT - 1, M.GRASS);
      for (let k = 0; k < 7; k++) tree(x + ri(5, LOT - 8), z + ri(5, LOT - 8));
      const mx = x + 14, mz = z + 14;
      for (let yy = 0; yy < 4; yy++) box(mx - 0 + yy, G + yy, mz + yy, mx + 12 - yy, G + yy, mz + 12 - yy, yy === 3 ? M.GRASS : M.DIRT);
      barrier(x + 4, z + 20, false); barrier(x + 28, z + 33, true);
    },
    hall(x, z) {
      const x0 = x + 3, z0 = z + 4, x1 = x + 36, z1 = z + 35, h = 13;
      for (let y = G; y < G + h; y++) for (let a = x0; a <= x1; a++) for (let b = z0; b <= z1; b++) {
        if (a !== x0 && a !== x1 && b !== z0 && b !== z1) continue;
        const k = y - G;
        const glass = k > 7 && k < 11 && (a + b) % 5 < 4;
        w.set(a, y, b, k < 4 ? M.BRICK : glass ? M.GLASS : M.BLUE);
      }
      box(x0, G + h, z0, x1, G + h, z1, M.TILE);
      box(x0 + 10, G + h, z0 + 10, x0 + 22, G + h, z0 + 20, M.GLASS);
      box(x0 + 12, G, z0, x0 + 20, G + 6, z0, 0); box(x0 + 12, G, z1, x0 + 20, G + 6, z1, 0);
      box(x0, G, z0 + 13, x0, G + 5, z0 + 17, 0); box(x1, G, z0 + 13, x1, G + 5, z0 + 17, 0);
      // Galerie mit Treppe
      box(x0 + 1, G + 7, z0 + 1, x0 + 7, G + 7, z1 - 1, M.STEEL);
      box(x0 + 7, G, z0 + 3, x0 + 7, G + 6, z0 + 3, M.STEEL); box(x0 + 7, G, z1 - 3, x0 + 7, G + 6, z1 - 3, M.STEEL);
      for (let s = 0; s < 8; s++) box(x0 + 15 - s, G, z1 - 5, x0 + 15 - s, G + s, z1 - 2, M.STEEL);
      crate(x0 + 16, z0 + 8, 4); crate(x0 + 20, z0 + 9, 3); crate(x0 + 16, z0 + 8, 3, G + 4);
      container(x0 + 19, G, z0 + 20, true, M.ORANGE, true);
    },
  };

  // Mitte: Hochhaus auf Stützen und daneben der Kran
  const c0 = lotAt(1), cEnd = lotAt(2) + LOT - 1;
  box(c0, G - 1, c0, cEnd, G - 1, cEnd, M.CONCRETE);
  const tx = c0 + 16 + ri(-3, 3), tz = c0 + 26 + ri(-4, 4);
  building(tx, tz, 30, 28, 4, M.PLASTER, M.CONCRETE, { lobby: true });
  const kx = c0 + 66, kz = c0 + 14 + ri(0, 6);
  box(kx - 3, G, kz - 3, kx + 5, G, kz + 5, M.CONCRETE);
  const mastTop = 42;
  for (let y = G; y < mastTop; y++) {
    if (y % 4 === 0) box(kx, y, kz, kx + 2, y, kz + 2, M.STEEL);
    else { w.set(kx, y, kz, M.STEEL); w.set(kx + 2, y, kz, M.STEEL); w.set(kx, y, kz + 2, M.STEEL); w.set(kx + 2, y, kz + 2, M.STEEL); }
  }
  box(kx - 54, mastTop, kz, kx + 16, mastTop, kz + 2, M.STEEL);
  for (let x = kx - 54; x < kx + 16; x += 3) w.set(x, mastTop + 1, kz + 1, M.STEEL);
  box(kx + 11, mastTop - 4, kz - 1, kx + 16, mastTop - 1, kz + 3, M.CONCRETE);
  box(kx + 1, mastTop - 4, kz - 3, kx + 3, mastTop - 1, kz - 1, M.GLASS);
  for (let y = mastTop - 1; y > mastTop - 10; y--) w.set(kx - 42, y, kz + 1, M.ASPHALT);
  box(kx - 45, mastTop - 14, kz - 2, kx - 39, mastTop - 10, kz + 4, M.RED);
  container(c0 + 3, G, c0 + 4, true, M.GREEN, true);
  container(c0 + 3, G, c0 + 64, false, M.RED, true);
  container(c0 + 68, G, c0 + 62, false, M.BLUE, true);
  container(c0 + 66, G, c0 + 44, true, M.ORANGE, false);
  crate(c0 + 30, c0 + 8, 4); crate(c0 + 34, c0 + 9, 3); crate(c0 + 52, c0 + 74, 4); crate(c0 + 24, c0 + 76, 3);
  barrier(c0 + 38, c0 + 16, true); barrier(c0 + 8, c0 + 36, false); barrier(c0 + 58, c0 + 66, true); barrier(c0 + 60, c0 + 30, false);

  // Ringsum zwölf Grundstücke
  const types = ['house', 'house', 'house', 'house', 'skeleton', 'skeleton', 'yard', 'yard', 'park', 'park', 'hall', 'hall'];
  for (let i = types.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [types[i], types[j]] = [types[j], types[i]]; }
  let t = 0;
  for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) {
    if ((a === 1 || a === 2) && (b === 1 || b === 2)) continue;
    lots[types[t++]](lotAt(a), lotAt(b));
  }
  // Deckung auf den Straßen
  for (let k = 0; k < 12; k++) {
    const c = pick([lotAt(1) - 5, lotAt(3) - 5]);
    const p = ri(8, W - 18);
    if (r() < 0.5) barrier(c + ri(0, 3), p, false); else barrier(p, c + ri(0, 3), true);
  }

  // Bauzaun rundherum (unzerstörbar)
  for (let y = G; y < G + 9; y++) for (let i = 0; i < W; i++) for (const e of [0, 1]) {
    w.set(i, y, e, M.FENCE); w.set(i, y, D - 1 - e, M.FENCE);
    w.set(e, y, i, M.FENCE); w.set(W - 1 - e, y, i, M.FENCE);
  }
  if (small) for (let y = G; y < SMALL.top; y++) for (let i = SMALL.a; i <= SMALL.b; i++) for (const e of [SMALL.a, SMALL.b]) {
    w.set(i, y, e, M.FENCE); w.set(e, y, i, M.FENCE);
  }
  // Was die Generierung schwebend hinterlassen hat, gleich entfernen
  w.collapse(floating(w));
  return w;
}

/* Alle Nicht-Luft-Blöcke ohne Bodenkontakt, als Startliste für collapse() */
function floating(w) {
  const list = [];
  const WD = W * D;
  const seen = new Uint8Array(w.data.length);
  const st = [];
  for (let i = 0; i < WD; i++) if (w.data[i]) { seen[i] = 1; st.push(i); }
  while (st.length) {
    const i = st.pop();
    const x = i % W, z = ((i / W) | 0) % D, y = (i / WD) | 0;
    const nb = [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, z > 0 ? i - W : -1, z < D - 1 ? i + W : -1, y > 0 ? i - WD : -1, y < H - 1 ? i + WD : -1];
    for (const j of nb) if (j >= 0 && w.data[j] && !seen[j]) { seen[j] = 1; st.push(j); }
  }
  for (let i = 0; i < w.data.length; i++) if (w.data[i] && !seen[i]) w.data[i] = 0;
  return list;
}
