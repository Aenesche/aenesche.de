// Three.js über die volle CDN-Adresse (ohne Import-Map, damit es überall lädt)
export * from 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.min.js';
import { BufferGeometry, BufferAttribute, BoxGeometry, Vector3 } from 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.min.js';

// Mehrere Geometrien zu einer zusammenfassen (ein Draw Call). Alle müssen dieselben Attribute haben.
export function mergeGeometries(list) {
  const geos = list.map(g => (g.index ? g.toNonIndexed() : g));
  const names = Object.keys(geos[0].attributes);
  const out = new BufferGeometry();
  for (const name of names) {
    const size = geos[0].attributes[name].itemSize;
    const total = geos.reduce((s, g) => s + g.attributes[name].count * size, 0);
    const arr = new Float32Array(total);
    let o = 0;
    for (const g of geos) { arr.set(g.attributes[name].array, o); o += g.attributes[name].array.length; }
    out.setAttribute(name, new BufferAttribute(arr, size));
  }
  return out;
}

// Quader mit abgerundeten Kanten: Eckpunkte werden auf eine Kugel um den inneren Kern gezogen
export function RoundedBoxGeometry(w, h, d, segments = 2, r = 0.05) {
  const seg = segments * 2 + 1;
  const g = new BoxGeometry(w, h, d, seg, seg, seg);
  const p = g.attributes.position, v = new Vector3(), inner = new Vector3(w / 2 - r, h / 2 - r, d / 2 - r), c = new Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    c.set(Math.max(-inner.x, Math.min(inner.x, v.x)), Math.max(-inner.y, Math.min(inner.y, v.y)), Math.max(-inner.z, Math.min(inner.z, v.z)));
    v.sub(c);
    if (v.lengthSq() > 0) v.normalize().multiplyScalar(r);
    v.add(c);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}
