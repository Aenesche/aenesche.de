/* Macht aus Blöcken Dreiecke: gleiche Nachbarflächen werden zusammengefasst,
   Ecken bekommen eine weiche Abdunklung (Ambient Occlusion). */
import * as THREE from 'three';
import { VOX, MAT } from '../shared/const.js';

const AO = [62, 112, 178, 255];
let pad = new Uint8Array(0);
let mask = new Int32Array(0);

class Buf {
  constructor() { this.cap = 4096; this.n = 0; this.alloc(); }
  alloc() {
    const p = new Float32Array(this.cap * 3), k = new Int8Array(this.cap * 4), d = new Uint8Array(this.cap * 4);
    if (this.p) { p.set(this.p); k.set(this.k); d.set(this.d); }
    this.p = p; this.k = k; this.d = d;
  }
  vert(x, y, z, nx, ny, nz, mat, ao) {
    if (this.n >= this.cap) { this.cap *= 2; this.alloc(); }
    const i = this.n++, a = i * 3, b = i * 4;
    this.p[a] = x; this.p[a + 1] = y; this.p[a + 2] = z;
    this.k[b] = nx * 127; this.k[b + 1] = ny * 127; this.k[b + 2] = nz * 127;
    this.d[b] = mat; this.d[b + 1] = ao;
  }
  geometry() {
    if (!this.n) return null;
    const g = new THREE.BufferGeometry(), n = this.n, q = n / 4;
    g.setAttribute('position', new THREE.BufferAttribute(this.p.slice(0, n * 3), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(this.k.slice(0, n * 4), 4, true));
    g.setAttribute('aData', new THREE.BufferAttribute(this.d.slice(0, n * 4), 4));
    const ix = n > 65535 ? new Uint32Array(q * 6) : new Uint16Array(q * 6);
    for (let i = 0, o = 0, v = 0; i < q; i++, v += 4) {
      ix[o++] = v; ix[o++] = v + 1; ix[o++] = v + 2; ix[o++] = v; ix[o++] = v + 2; ix[o++] = v + 3;
    }
    g.setIndex(new THREE.BufferAttribute(ix, 1));
    g.computeBoundingSphere();
    return g;
  }
}
const solidBuf = new Buf(), glassBuf = new Buf();
const org = [0, 0, 0], dim = [0, 0, 0], str = [0, 0, 0], P = [0, 0, 0], NN = [0, 0, 0];

function emit(buf, d, u, v, plane, i, j, w, h, side, key) {
  const mat = key & 255, a = key >> 8;
  // Ecken: 00, 10, 11, 01
  const ao = [a & 3, (a >> 2) & 3, (a >> 4) & 3, (a >> 6) & 3];
  NN[0] = NN[1] = NN[2] = 0; NN[d] = side;
  const start = ao[0] + ao[2] < ao[1] + ao[3] ? 1 : 0;
  for (let c = 0; c < 4; c++) {
    const q = side > 0 ? (c + start) & 3 : (8 - c - start) & 3;
    P[d] = (org[d] + plane) * VOX;
    P[u] = (org[u] + i + (q === 1 || q === 2 ? w : 0)) * VOX;
    P[v] = (org[v] + j + (q >= 2 ? h : 0)) * VOX;
    buf.vert(P[0], P[1], P[2], NN[0], NN[1], NN[2], mat, AO[ao[q]]);
  }
}

export function meshBox(get, x0, y0, z0, x1, y1, z1) {
  org[0] = x0; org[1] = y0; org[2] = z0;
  dim[0] = x1 - x0; dim[1] = y1 - y0; dim[2] = z1 - z0;
  const px = dim[0] + 2, py = dim[1] + 2, pz = dim[2] + 2;
  str[0] = 1; str[2] = px; str[1] = px * pz;
  const total = px * py * pz;
  if (pad.length < total) pad = new Uint8Array(total);
  let o = 0;
  for (let y = y0 - 1; y <= y1; y++) for (let z = z0 - 1; z <= z1; z++) for (let x = x0 - 1; x <= x1; x++) pad[o++] = get(x, y, z);
  const base0 = 1 + px + px * pz;
  const G = MAT.GLASS;
  solidBuf.n = glassBuf.n = 0;

  for (let d = 0; d < 3; d++) {
    const u = (d + 1) % 3, v = (d + 2) % 3;
    const nu = dim[u], nv = dim[v], su = str[u], sv = str[v], sd = str[d];
    if (mask.length < nu * nv) mask = new Int32Array(nu * nv);
    for (let side = -1; side <= 1; side += 2) for (let s = 0; s < dim[d]; s++) {
      let any = false, m = 0;
      for (let j = 0; j < nv; j++) {
        let c = base0 + s * sd + j * sv;
        for (let i = 0; i < nu; i++, c += su, m++) {
          const a = pad[c];
          if (!a) { mask[m] = 0; continue; }
          const q = c + side * sd, b = pad[q];
          if (b && (b !== G || a === G)) { mask[m] = 0; continue; }
          any = true;
          let ao = 255;
          if (a !== G) {
            const w = solid(q - su), e = solid(q + su), n = solid(q - sv), t = solid(q + sv);
            const a00 = w && n ? 0 : 3 - w - n - solid(q - su - sv);
            const a10 = e && n ? 0 : 3 - e - n - solid(q + su - sv);
            const a11 = e && t ? 0 : 3 - e - t - solid(q + su + sv);
            const a01 = w && t ? 0 : 3 - w - t - solid(q - su + sv);
            ao = a00 | (a10 << 2) | (a11 << 4) | (a01 << 6);
          }
          mask[m] = a | (ao << 8);
        }
      }
      if (!any) continue;
      const plane = s + (side > 0 ? 1 : 0);
      for (let j = 0; j < nv; j++) for (let i = 0; i < nu;) {
        const k = mask[i + j * nu];
        if (!k) { i++; continue; }
        const a = k >> 8;
        let w = 1, h = 1;
        // Zusammenfassen, solange die Abdunklung entlang der Richtung konstant ist
        const flatU = (a & 3) === ((a >> 2) & 3) && ((a >> 6) & 3) === ((a >> 4) & 3);
        const flatV = (a & 3) === ((a >> 6) & 3) && ((a >> 2) & 3) === ((a >> 4) & 3);
        if (flatU) while (i + w < nu && mask[i + w + j * nu] === k) w++;
        if (flatV) grow: while (j + h < nv) {
          for (let e = 0; e < w; e++) if (mask[i + e + (j + h) * nu] !== k) break grow;
          h++;
        }
        for (let b = 0; b < h; b++) for (let e = 0; e < w; e++) mask[i + e + (j + b) * nu] = 0;
        emit((k & 255) === G ? glassBuf : solidBuf, d, u, v, plane, i, j, w, h, side, k);
        i += w;
      }
    }
  }
  return { solid: solidBuf.geometry(), glass: glassBuf.geometry() };
}

function solid(i) { const m = pad[i]; return m !== 0 && m !== 8 ? 1 : 0; }
