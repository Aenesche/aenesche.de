// Bausteine: sammelt einfache Formen mit Farbe in EIN Mesh, damit die Szene wenige Draw Calls braucht.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), _p = new THREE.Vector3(), _s = new THREE.Vector3(),
    _v = new THREE.Vector3(), _n = new THREE.Vector3(), _nm = new THREE.Matrix3(), _c = new THREE.Color(), _c2 = new THREE.Color();
const protos = new Map(); // geteilte CPU-Vorlagen, liegen nie auf der GPU
function proto(key, make) { let g = protos.get(key); if (!g) { g = make(); protos.set(key, g); } return g; }
const f = (n) => Math.round(n * 200) / 200;

export class Builder {
    constructor() { this.pos = []; this.nor = []; this.col = []; this.idx = []; this.uv = []; this.stack = [new THREE.Matrix4()]; }
    get empty() { return !this.idx.length; }
    // Lokales Koordinatensystem für eine Gruppe
    group(x, y, z, fn, { ry = 0, rx = 0, rz = 0, s = 1 } = {}) {
        const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(s, s, s));
        this.stack.push(this.stack.at(-1).clone().multiply(m)); fn(this); this.stack.pop(); return this;
    }
    // ao: Boden der Form etwas dunkler (weiche Kontaktkante)
    geo(g, x, y, z, color, { rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1, ao = 0, top = null } = {}) {
        _m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), _s.set(sx, sy, sz)).premultiply(this.stack.at(-1));
        _nm.getNormalMatrix(_m); _c.set(color); if (top) _c2.set(top);
        const P = g.attributes.position, N = g.attributes.normal, base = this.pos.length / 3;
        if (!g.boundingBox) g.computeBoundingBox();
        const y0 = g.boundingBox.min.y, yh = g.boundingBox.max.y - y0 || 1;
        for (let i = 0; i < P.count; i++) {
            _v.fromBufferAttribute(P, i); const t = (_v.y - y0) / yh;
            _v.applyMatrix4(_m); _n.fromBufferAttribute(N, i).applyMatrix3(_nm).normalize();
            this.pos.push(_v.x, _v.y, _v.z); this.nor.push(_n.x, _n.y, _n.z);
            const k = 1 - ao * (1 - t); let r = _c.r, gg = _c.g, b = _c.b;
            if (top) { r += (_c2.r - r) * t; gg += (_c2.g - gg) * t; b += (_c2.b - b) * t; }
            this.col.push(r * k, gg * k, b * k);
        }
        if (g.index) for (let i = 0; i < g.index.count; i++) this.idx.push(base + g.index.array[i]);
        else for (let i = 0; i < P.count; i++) this.idx.push(base + i);
        return this;
    }
    // x,z = Mitte, y = Unterkante
    box(w, h, d, x, y, z, color, o = {}) {
        const r = Math.min(o.r ?? 0.05, w / 2.02, h / 2.02, d / 2.02);
        const g = r < 0.025 ? proto(`b${f(w)},${f(h)},${f(d)}`, () => new THREE.BoxGeometry(w, h, d))
            : proto(`r${f(w)},${f(h)},${f(d)},${f(r)},${o.seg ?? 1}`, () => new RoundedBoxGeometry(w, h, d, o.seg ?? 1, r));
        return this.geo(g, x, y + h / 2, z, color, { ao: 0.12, ...o });
    }
    cyl(rt, rb, h, x, y, z, color, o = {}) { const s = o.seg ?? 14; return this.geo(proto(`c${f(rt)},${f(rb)},${f(h)},${s}`, () => new THREE.CylinderGeometry(rt, rb, h, s)), x, y + h / 2, z, color, { ao: 0.12, ...o }); }
    // liegender oder schräger Stab zwischen zwei Punkten
    rod(a, b, r, color, o = {}) {
        const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), L = d.length();
        const e = new THREE.Euler(0, 0, 0, 'YXZ').setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()), 'YXZ');
        const m = A.add(B).multiplyScalar(0.5);
        return this.geo(proto(`rod${o.seg ?? 7}`, () => new THREE.CylinderGeometry(1, 1, 1, o.seg ?? 7)), m.x, m.y, m.z, color, { rx: e.x, ry: e.y, rz: e.z, sx: r, sy: L, sz: r });
    }
    sph(r, x, y, z, color, o = {}) { const s = o.seg ?? 12; const { sx = 1, sy = 1, sz = 1 } = o; return this.geo(proto(`s${s}`, () => new THREE.SphereGeometry(1, s, Math.round(s * 0.7))), x, y, z, color, { ao: 0.12, ...o, sx: r * sx, sy: r * sy, sz: r * sz }); }
    ico(r, x, y, z, color, o = {}) { const { sx = 1, sy = 1, sz = 1 } = o; return this.geo(proto(`i${o.det ?? 0}`, () => new THREE.IcosahedronGeometry(1, o.det ?? 0)), x, y, z, color, { ...o, sx: r * sx, sy: r * sy, sz: r * sz }); }
    cone(r, h, x, y, z, color, o = {}) { const s = o.seg ?? 12; return this.geo(proto(`k${f(r)},${f(h)},${s}`, () => new THREE.ConeGeometry(r, h, s)), x, y + h / 2, z, color, { ao: 0.12, ...o }); }
    tor(R, r, x, y, z, color, o = {}) { return this.geo(proto(`t${f(R)},${f(r)},${o.arc ?? 0},${o.seg ?? 20}`, () => new THREE.TorusGeometry(R, r, 7, o.seg ?? 20, o.arc ?? Math.PI * 2)), x, y, z, color, o); }
    disc(r, x, y, z, color, o = {}) { return this.geo(proto(`d${o.seg ?? 24}`, () => new THREE.CircleGeometry(1, o.seg ?? 24)), x, y, z, color, { rx: -Math.PI / 2, ...o, sx: r * (o.sx ?? 1), sy: r * (o.sy ?? 1), sz: 1 }); }
    // flache Bodenfläche von (x0,z0) bis (x1,z1)
    rect(x0, z0, x1, z1, y, color) { return this.geo(proto('p', () => new THREE.PlaneGeometry(1, 1)), (x0 + x1) / 2, y, (z0 + z1) / 2, color, { rx: -Math.PI / 2, sx: x1 - x0, sy: z1 - z0 }); }
    // Blattform: abgeflachte Spindel, Stiel im Ursprung, zeigt nach +y
    leaf(len, w, x, y, z, color, o = {}) {
        const g = proto('leaf', () => { const s = new THREE.SphereGeometry(0.5, 8, 6); s.translate(0, 0.5, 0); const a = s.attributes.position; for (let i = 0; i < a.count; i++) { const t = a.getY(i); a.setX(i, a.getX(i) * (1.25 - t * 0.75)); a.setZ(i, a.getZ(i) * 0.28 + t * t * 0.16); } s.computeVertexNormals(); return s; });
        return this.geo(g, x, y, z, color, { ao: 0.25, ...o, sx: w, sy: len, sz: w });
    }
    // Bild-Rechteck mit Ausschnitt aus dem Atlas [u0,v0,u1,v1]
    quad(w, h, x, y, z, uv, { rx = 0, ry = 0, rz = 0 } = {}) {
        const b = this.pos.length / 3;
        this.geo(proto('p', () => new THREE.PlaneGeometry(1, 1)), x, y, z, '#ffffff', { rx, ry, rz, sx: w, sy: h });
        while (this.uv.length < b * 2) this.uv.push(0, 0);
        this.uv.push(uv[0], uv[3], uv[2], uv[3], uv[0], uv[1], uv[2], uv[1]);
        return this;
    }
    build() {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
        g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3)); if (this.uv.length) g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
        g.setIndex(this.pos.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(this.idx, 1) : new THREE.Uint16BufferAttribute(this.idx, 1));
        return g;
    }
}

// Pro Frame neu gefüllter Instanz-Topf
export class Pool {
    constructor(scene, geo, mat, max, { cast = true, receive = false, order = 0 } = {}) {
        this.mesh = new THREE.InstancedMesh(geo, mat, max); this.max = max; this.n = 0;
        this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.mesh.frustumCulled = false; this.mesh.castShadow = cast; this.mesh.receiveShadow = receive; this.mesh.renderOrder = order;
        this.mesh.setColorAt(0, _c.set('#ffffff')); this.scene = scene; scene.add(this.mesh);
    }
    begin() { this.n = 0; }
    push(m, color) { if (this.n >= this.max) return; this.mesh.setMatrixAt(this.n, m); this.mesh.setColorAt(this.n, color ? _c.set(color) : _c.set('#ffffff')); this.n++; }
    end() {
        const i = this.mesh; i.count = this.n; i.visible = this.n > 0; if (!this.n) return;
        i.instanceMatrix.clearUpdateRanges(); i.instanceMatrix.addUpdateRange(0, this.n * 16); i.instanceMatrix.needsUpdate = true;
        i.instanceColor.clearUpdateRanges(); i.instanceColor.addUpdateRange(0, this.n * 3); i.instanceColor.needsUpdate = true;
    }
    dispose() { this.scene.remove(this.mesh); this.mesh.geometry.dispose(); this.mesh.dispose(); }
}

// Weicher runder Kontaktschatten als Textur
export function blobTexture() {
    const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 4, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.5, 'rgba(255,255,255,.55)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c);
}
