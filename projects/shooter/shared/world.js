/* Die Blockwelt. Läuft auf Server und Client mit exakt denselben Regeln:
   Der Server schickt nur "hier hat es geknallt", und beide Seiten rechnen
   Krater und Einsturz selbst aus. Deshalb hier keine Zufallszahlen und
   kein Math.sin, nur Grundrechenarten. */
import { W, H, D, VOX, MATS, MAT } from './const.js';

const WD = W * D;
const N = WD * H;

function hash3(x, y, z) {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 2147483647 - 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export class World {
  constructor(data) {
    this.data = data || new Uint8Array(N);
    this.mark = new Uint32Array(N);
    this.markId = 1;
    this.stack = new Int32Array(N);
  }

  idx(x, y, z) { return x + z * W + y * WD; }

  get(x, y, z) {
    if (y >= H) return 0;
    if (x < 0 || z < 0 || y < 0 || x >= W || z >= D) return MAT.ROCK;
    return this.data[x + z * W + y * WD];
  }

  set(x, y, z, m) {
    if (x < 0 || z < 0 || y < 0 || x >= W || z >= D || y >= H) return;
    this.data[x + z * W + y * WD] = m;
  }

  /* Strahl durch die Welt, alles in Metern. d muss normiert sein. */
  raycast(ox, oy, oz, dx, dy, dz, max) {
    let px = ox / VOX, py = oy / VOX, pz = oz / VOX;
    let x = Math.floor(px), y = Math.floor(py), z = Math.floor(pz);
    const sx = dx > 0 ? 1 : -1, sy = dy > 0 ? 1 : -1, sz = dz > 0 ? 1 : -1;
    const ix = dx !== 0 ? Math.abs(1 / dx) : Infinity;
    const iy = dy !== 0 ? Math.abs(1 / dy) : Infinity;
    const iz = dz !== 0 ? Math.abs(1 / dz) : Infinity;
    let tx = dx !== 0 ? (dx > 0 ? x + 1 - px : px - x) * ix : Infinity;
    let ty = dy !== 0 ? (dy > 0 ? y + 1 - py : py - y) * iy : Infinity;
    let tz = dz !== 0 ? (dz > 0 ? z + 1 - pz : pz - z) * iz : Infinity;
    const tmax = max / VOX;
    let t = 0, nx = 0, ny = 0, nz = 0;
    while (t <= tmax) {
      const m = this.get(x, y, z);
      if (m) return { t: t * VOX, x, y, z, nx, ny, nz, m };
      if (y >= H && dy > 0) return null;
      if (tx < ty && tx < tz) { t = tx; tx += ix; x += sx; nx = -sx; ny = 0; nz = 0; }
      else if (ty < tz) { t = ty; ty += iy; y += sy; nx = 0; ny = -sy; nz = 0; }
      else { t = tz; tz += iz; z += sz; nx = 0; ny = 0; nz = -sz; }
    }
    return null;
  }

  clearLine(ax, ay, az, bx, by, bz) {
    const dx = bx - ax, dy = by - ay, dz = bz - az;
    const l = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (l < 0.01) return true;
    const h = this.raycast(ax, ay, az, dx / l, dy / l, dz / l, l);
    return !h || h.t >= l;
  }

  /* Explosion oder einzelner Block. Koordinaten in Achtel-Blöcken (ganzzahlig),
     r8 = Radius in Achtel-Blöcken, 0 = nur der getroffene Block.
     Liefert { removed: [idx, mat, ...], comps: [[idx, mat, ...], ...] } */
  carve(x8, y8, z8, r8) {
    const removed = [];
    const cx = x8 / 8, cy = y8 / 8, cz = z8 / 8;
    if (r8 === 0) {
      const x = Math.floor(cx), y = Math.floor(cy), z = Math.floor(cz);
      const m = this.get(x, y, z);
      if (m && MATS[m].blast > 0 && y < H && x >= 0) {
        const i = this.idx(x, y, z);
        this.data[i] = 0;
        removed.push(i, m);
      }
    } else {
      const r = r8 / 8, R = r * 1.6;
      const x0 = Math.max(0, Math.floor(cx - R)), x1 = Math.min(W - 1, Math.floor(cx + R));
      const y0 = Math.max(0, Math.floor(cy - R)), y1 = Math.min(H - 1, Math.floor(cy + R));
      const z0 = Math.max(0, Math.floor(cz - R)), z1 = Math.min(D - 1, Math.floor(cz + R));
      for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) {
        let i = this.idx(x0, y, z);
        for (let x = x0; x <= x1; x++, i++) {
          const m = this.data[i];
          if (!m) continue;
          const b = MATS[m].blast;
          if (!b) continue;
          const ax = x + 0.5 - cx, ay = y + 0.5 - cy, az = z + 0.5 - cz;
          const lim = r * b * (0.86 + 0.28 * hash3(x, y, z));
          if (ax * ax + ay * ay + az * az < lim * lim) {
            this.data[i] = 0;
            removed.push(i, m);
          }
        }
      }
    }
    return { removed, comps: removed.length ? this.collapse(removed) : [] };
  }

  /* Gebrochene Blöcke aus der Statik entfernen, danach stürzt ab, was lose ist */
  cut(cells) {
    const removed = [];
    for (const i of cells) if (this.data[i]) { removed.push(i, this.data[i]); this.data[i] = 0; }
    return { removed, comps: removed.length ? this.collapse(removed) : [] };
  }

  /* Sucht von jedem Nachbarn der Lücke einen Weg zum Boden. Was keinen
     findet, hängt in der Luft und stürzt ab. */
  collapse(removed) {
    const { data, mark, stack } = this;
    const comps = [];
    if (this.markId > 4e9) { mark.fill(0); this.markId = 1; }
    const first = this.markId;
    const grounded = new Set();
    const seen = [];
    const starts = [];
    for (let k = 0; k < removed.length; k += 2) {
      const i = removed[k];
      const x = i % W, z = ((i / W) | 0) % D, y = (i / WD) | 0;
      if (y + 1 < H) starts.push(i + WD);
      if (x > 0) starts.push(i - 1);
      if (x < W - 1) starts.push(i + 1);
      if (z > 0) starts.push(i - W);
      if (z < D - 1) starts.push(i + W);
      if (y > 0) starts.push(i - WD);
    }
    for (const s of starts) {
      if (!data[s] || mark[s] >= first) continue;
      const id = this.markId++;
      let n = 0, sp = 0, safe = false;
      seen.length = 0;
      stack[sp++] = s; mark[s] = id;
      while (sp) {
        const i = stack[--sp];
        const y = (i / WD) | 0;
        if (y === 0) { safe = true; break; }
        seen.push(i); n++;
        const x = i % W, z = ((i / W) | 0) % D;
        // Reihenfolge: "nach unten" kommt zuletzt auf den Stapel und damit zuerst dran
        const nb = [y < H - 1 ? i + WD : -1, x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1,
          z > 0 ? i - W : -1, z < D - 1 ? i + W : -1, i - WD];
        for (let q = 0; q < 6; q++) {
          const j = nb[q];
          if (j < 0 || !data[j]) continue;
          const mk = mark[j];
          if (mk === id) continue;
          if (mk >= first && grounded.has(mk)) { safe = true; break; }
          mark[j] = id;
          stack[sp++] = j;
        }
        if (safe) break;
      }
      if (safe) { grounded.add(id); continue; }
      const comp = new Array(n * 2);
      for (let k = 0; k < n; k++) {
        comp[k * 2] = seen[k];
        comp[k * 2 + 1] = data[seen[k]];
      }
      for (let k = 0; k < n; k++) data[seen[k]] = 0;
      comps.push(comp);
    }
    return comps;
  }

  /* Wie viele Blöcke tief fällt ein abgelöstes Stück? */
  dropDistance(comp) {
    const low = new Map();
    for (let k = 0; k < comp.length; k += 2) {
      const col = comp[k] % WD, y = (comp[k] / WD) | 0;
      const c = low.get(col);
      if (c === undefined || y < c) low.set(col, y);
    }
    let min = H;
    for (const [col, y0] of low) {
      let y = y0 - 1;
      while (y >= 0 && !this.data[col + y * WD]) y--;
      const d = y0 - 1 - y;
      if (d < min) min = d;
    }
    return min;
  }

  encode() {
    // Lauflängen: [mat, länge als 1 oder 2 Bytes]
    const out = new Uint8Array(N * 2);
    let o = 0, i = 0;
    const d = this.data;
    while (i < N) {
      const m = d[i];
      let n = 1;
      while (i + n < N && n < 32767 && d[i + n] === m) n++;
      out[o++] = m;
      if (n < 128) out[o++] = n;
      else { out[o++] = 128 | (n >> 8); out[o++] = n & 255; }
      i += n;
    }
    return out.slice(0, o);
  }

  static decode(bytes) {
    const d = new Uint8Array(N);
    let i = 0, o = 0;
    while (i < bytes.length && o < N) {
      const m = bytes[i++];
      let n = bytes[i++];
      if (n & 128) n = ((n & 127) << 8) | bytes[i++];
      if (m) d.fill(m, o, o + n);
      o += n;
    }
    return new World(d);
  }
}
