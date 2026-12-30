// Baukasten: sammelt einfache Formen mit Farbe in einem einzigen Mesh, damit die Szene wenige Draw Calls braucht.
import * as THREE from 'three';

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), _p = new THREE.Vector3(), _s = new THREE.Vector3(),
    _a = new THREE.Vector3(), _b = new THREE.Vector3(), _d = new THREE.Vector3(), _n = new THREE.Vector3(), _nm = new THREE.Matrix3(), _c = new THREE.Color();
const UP = new THREE.Vector3(0, 1, 0);
const protos = new Map();       // Vorlagen, liegen nie auf der GPU
const proto = (key, make) => { let g = protos.get(key); if (!g) protos.set(key, g = make()); return g; };

export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
// Federndes Aufploppen, t von 0 bis 1
export const pop = (t) => (t >= 1 ? 1 : t <= 0 ? 0 : 1 + 2.4 * (t - 1) ** 3 + 1.4 * (t - 1) ** 2);
export const hash = (n) => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };

// Quader mit gebrochenen Kanten
function bevelBox(w, h, d, c) {
    const H = [w / 2, h / 2, d / 2], pos = [];
    const pt = (s, axis) => s.map((v, i) => v * (i === axis ? H[i] : H[i] - c));
    const face = (...pts) => {
        _a.fromArray(pts[1]).sub(_p.fromArray(pts[0])); _b.fromArray(pts[2]).sub(_p);
        const mid = [0, 1, 2].map((i) => pts.reduce((t, q) => t + q[i], 0));
        if (_a.cross(_b).dot(_d.fromArray(mid)) < 0) pts.reverse();
        for (let i = 2; i < pts.length; i++) pos.push(...pts[0], ...pts[i - 1], ...pts[i]);
    };
    for (let ax = 0; ax < 3; ax++) {
        const [u, v] = [(ax + 1) % 3, (ax + 2) % 3];
        const s = (a, b, e) => { const r = [0, 0, 0]; r[ax] = a; r[u] = b; r[v] = e; return r; };
        for (const a of [-1, 1]) {
            face(pt(s(a, -1, -1), ax), pt(s(a, 1, -1), ax), pt(s(a, 1, 1), ax), pt(s(a, -1, 1), ax));
            for (const b of [-1, 1]) face(pt(s(-1, a, b), u), pt(s(1, a, b), u), pt(s(1, a, b), v), pt(s(-1, a, b), v));
        }
    }
    for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) face(pt([x, y, z], 0), pt([x, y, z], 1), pt([x, y, z], 2));
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.computeVertexNormals();
    return g;
}

// Kugel aus Dreiecken, leicht verbeult, wirkt wie geschnitzt
function rock(detail, bump, seed) {
    const g = new THREE.IcosahedronGeometry(1, detail), P = g.attributes.position;
    for (let i = 0; i < P.count; i++) {
        _p.fromBufferAttribute(P, i);
        const k = 1 + bump * (hash(Math.round(_p.x * 50) + Math.round(_p.y * 50) * 7.3 + Math.round(_p.z * 50) * 3.1 + seed) - 0.5) * 2;
        P.setXYZ(i, _p.x * k, _p.y * k, _p.z * k);
    }
    return g;
}

// Eigene Drehform: Punkte [Radius, Höhe] von unten nach oben
const lathe = (pts, seg) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(Math.max(r, 1e-4), y)), seg);

/* Optionen aller Formen: rx ry rz Drehung, sx sy sz Streckung, smooth weiche Kanten,
   low Farbe am Boden der Form (Verlauf nach oben zur eigentlichen Farbe) */
export class Builder {
    constructor() { this.pos = []; this.nor = []; this.col = []; this.stack = [new THREE.Matrix4()]; }
    get empty() { return !this.pos.length; }

    group(x, y, z, fn, { rx = 0, ry = 0, rz = 0, s = 1, sx = s, sy = s, sz = s } = {}) {
        const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(sx, sy, sz));
        this.stack.push(this.stack.at(-1).clone().multiply(m));
        fn(this);
        this.stack.pop();
        return this;
    }

    geo(g, x, y, z, color, { rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1, smooth = false, low = null } = {}) {
        _m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), _s.set(sx, sy, sz)).premultiply(this.stack.at(-1));
        _nm.getNormalMatrix(_m);
        const flip = _m.determinant() < 0;
        const P = g.attributes.position, N = g.attributes.normal, I = g.index, count = I ? I.count : P.count;
        const top = _c.set(color).toArray(), bottom = low ? _c.set(low).toArray() : null;
        let y0 = 0, span = 1;
        if (bottom) { if (!g.boundingBox) g.computeBoundingBox(); y0 = g.boundingBox.min.y; span = g.boundingBox.max.y - y0 || 1; }
        for (let i = 0; i < count; i += 3) {
            const tri = [0, flip ? 2 : 1, flip ? 1 : 2].map((k) => (I ? I.getX(i + k) : i + k));
            const v = tri.map((k) => new THREE.Vector3().fromBufferAttribute(P, k));
            const t = bottom && v.map((p) => (p.y - y0) / span);
            v.forEach((p) => p.applyMatrix4(_m));
            _n.copy(v[1]).sub(v[0]).cross(_a.copy(v[2]).sub(v[0]));
            if (_n.lengthSq() < 1e-14) continue;
            _n.normalize();
            for (let k = 0; k < 3; k++) {
                if (smooth) _n.fromBufferAttribute(N, tri[k]).applyMatrix3(_nm).normalize();
                this.pos.push(v[k].x, v[k].y, v[k].z);
                this.nor.push(_n.x, _n.y, _n.z);
                for (let c = 0; c < 3; c++) this.col.push(bottom ? lerp(bottom[c], top[c], t[k]) : top[c]);
            }
        }
        return this;
    }

    // Bei allen Körpern: x, z = Mitte, y = Unterkante
    box(w, h, d, x, y, z, color, o = {}) {
        const c = Math.min(o.r ?? 0, w / 2.1, h / 2.1, d / 2.1);
        const g = c > 0.004 ? proto(`b${w},${h},${d},${c}`, () => bevelBox(w, h, d, c)) : proto('b', () => new THREE.BoxGeometry(1, 1, 1));
        return c > 0.004 ? this.geo(g, x, y + h / 2, z, color, o) : this.geo(g, x, y + h / 2, z, color, { ...o, sx: w, sy: h, sz: d });
    }
    cyl(rt, rb, h, x, y, z, color, o = {}) {
        const s = o.seg ?? 10;
        return this.geo(proto(`c${rt},${rb},${h},${s}`, () => new THREE.CylinderGeometry(rt, rb, h, s)), x, y + h / 2, z, color, o);
    }
    cone(r, h, x, y, z, color, o = {}) { return this.cyl(0, r, h, x, y, z, color, o); }
    // Mitte statt Unterkante bei runden Formen
    ball(r, x, y, z, color, o = {}) {
        const s = o.seg ?? 10, { sx = 1, sy = 1, sz = 1 } = o;
        return this.geo(proto(`s${s}`, () => new THREE.SphereGeometry(1, s, Math.max(4, Math.round(s * 0.7)))), x, y, z, color, { ...o, sx: r * sx, sy: r * sy, sz: r * sz });
    }
    rock(r, x, y, z, color, o = {}) {
        const { sx = 1, sy = 1, sz = 1, det = 1, bump = 0.09, seed = 0 } = o;
        return this.geo(proto(`r${det},${bump},${seed}`, () => rock(det, bump, seed)), x, y, z, color, { ...o, sx: r * sx, sy: r * sy, sz: r * sz });
    }
    lathe(key, pts, x, y, z, color, o = {}) { return this.geo(proto(`l${key},${o.seg ?? 10}`, () => lathe(pts, o.seg ?? 10)), x, y, z, color, o); }
    torus(R, r, x, y, z, color, o = {}) {
        const seg = o.seg ?? 14, arc = o.arc ?? Math.PI * 2;
        return this.geo(proto(`t${R},${r},${seg},${arc}`, () => new THREE.TorusGeometry(R, r, 6, seg, arc)), x, y, z, color, o);
    }
    disc(r, x, y, z, color, o = {}) {
        const s = o.seg ?? 20;
        return this.geo(proto(`d${s}`, () => new THREE.CircleGeometry(1, s)), x, y, z, color, { rx: -Math.PI / 2, ...o, sx: r * (o.sx ?? 1), sy: r * (o.sy ?? 1) });
    }
    ring(r0, r1, x, y, z, color, o = {}) {
        const s = o.seg ?? 24;
        return this.geo(proto(`o${r0},${r1},${s}`, () => new THREE.RingGeometry(r0, r1, s)), x, y, z, color, { rx: -Math.PI / 2, ...o });
    }
    // flache Bodenfläche
    rect(x0, z0, x1, z1, y, color) {
        return this.geo(proto('p', () => new THREE.PlaneGeometry(1, 1)), (x0 + x1) / 2, y, (z0 + z1) / 2, color, { rx: -Math.PI / 2, sx: x1 - x0, sy: z1 - z0 });
    }
    // flache Form aus Punkten [x, y], ausgezogen auf Dicke d
    plate(key, pts, d, x, y, z, color, o = {}) {
        const g = proto(`e${key},${d}`, () => {
            const e = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map((p) => new THREE.Vector2(...p))), { depth: d, bevelEnabled: false });
            e.translate(0, 0, -d / 2);
            return e;
        });
        return this.geo(g, x, y, z, color, o);
    }
    // Stab zwischen zwei Punkten
    rod(a, b, r, color, o = {}) {
        const A = new THREE.Vector3(...a), D = new THREE.Vector3(...b).sub(A), len = D.length();
        const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, D.normalize()), 'YXZ');
        A.addScaledVector(D, len / 2);
        return this.geo(proto(`q${o.seg ?? 6}`, () => new THREE.CylinderGeometry(1, 1, 1, o.seg ?? 6)), A.x, A.y, A.z, color, { ...o, rx: e.x, ry: e.y, rz: e.z, sx: r, sy: len, sz: r });
    }

    // Fertiges Modell mit eigenen Farben hineinkopieren, viel schneller als jede Form neu zu bauen
    stamp(g, x, y, z, { ry = 0, s = 1, sy = s } = {}) {
        _m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(0, ry, 0)), _s.set(s, sy, s)).premultiply(this.stack.at(-1));
        _nm.getNormalMatrix(_m);
        const P = g.attributes.position, N = g.attributes.normal, C = g.attributes.color.array;
        for (let i = 0; i < P.count; i++) {
            _a.fromBufferAttribute(P, i).applyMatrix4(_m); _n.fromBufferAttribute(N, i).applyMatrix3(_nm).normalize();
            this.pos.push(_a.x, _a.y, _a.z); this.nor.push(_n.x, _n.y, _n.z); this.col.push(C[i * 3], C[i * 3 + 1], C[i * 3 + 2]);
        }
        return this;
    }
    // Ecke mit eigener Farbe, für Verläufe. c = [r, g, b] linear
    corner(x, y, z, c, k) { _a.set(x, y, z).applyMatrix4(this.stack.at(-1)); this.pos.push(_a.x, _a.y, _a.z); this.nor.push(0, 1, 0); this.col.push(c[0] * k, c[1] * k, c[2] * k); }
    // Lichtfleck: in der Mitte hell, am Rand schwarz. Nur für das addierende Material. rx = 0 liegt flach
    halo(r, x, y, z, color, power = 1, { sx = 1, sz = 1, rx = 0, seg = 20 } = {}) {
        const c = _c.set(color).toArray(), rings = [[0, 1], [0.22, 0.7], [0.45, 0.32], [0.7, 0.085], [0.87, 0.016], [1, 0]];
        return this.group(x, y, z, () => {
            for (let k = 1; k < rings.length; k++) for (let i = 0; i < seg; i++) {
                const [r0, p0] = rings[k - 1], [r1, p1] = rings[k], a = (i / seg) * Math.PI * 2, e = ((i + 1) / seg) * Math.PI * 2;
                const pt = (q, t, p) => this.corner(Math.sin(t) * q * r * sx, 0, Math.cos(t) * q * r * sz, c, p * power);
                pt(r0, a, p0); pt(r1, a, p1); pt(r1, e, p1);
                if (r0) { pt(r0, a, p0); pt(r1, e, p1); pt(r0, e, p0); }
            }
        }, { rx });
    }
    // Lichtkegel als Fläche: oben (y1) schmal und hell, unten breit und dunkel, der Kamera zugewandt
    beam(x, y0, y1, z, w0, w1, color, power = 0.5, dx = 0) {
        const c = _c.set(color).toArray();
        const p = [[x - w1 / 2, y1, power], [x + dx - w0 / 2, y0, 0], [x + dx + w0 / 2, y0, 0], [x - w1 / 2, y1, power], [x + dx + w0 / 2, y0, 0], [x + w1 / 2, y1, power]];
        for (const [px, py, k] of p) this.corner(px, py, z, c, k);
        return this;
    }

    build() {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
        g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
        g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
        return g;
    }
}

export const model = (fn) => { const b = new Builder(); fn(b); return b.build(); };

// Ein Material für alles Feste. Die Farben stecken in den Eckpunkten.
export const MAT = new THREE.MeshLambertMaterial({ vertexColors: true });

// Leuchtet von selbst (Neon, Lampen), und Licht, das sich auf den Boden legt
export const LIT = new THREE.MeshBasicMaterial({ vertexColors: true });
export const AIR = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });

export function mesh(geometry, { cast = true, receive = true, material = MAT } = {}) {
    const m = new THREE.Mesh(geometry, material);
    m.castShadow = cast; m.receiveShadow = receive;
    return m;
}

// Topf mit gleichen Formen, wird in jedem Bild neu gefüllt
export class Pool {
    constructor(parent, geometry, max, { cast = true, receive = false } = {}) {
        this.mesh = new THREE.InstancedMesh(geometry, MAT, max);
        this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        this.mesh.setColorAt(0, _c.set(1, 1, 1));
        this.mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
        this.mesh.frustumCulled = false;
        this.mesh.castShadow = cast; this.mesh.receiveShadow = receive;
        this.mesh.count = 0; this.mesh.visible = false;
        this.max = max; this.n = 0;
        parent.add(this.mesh);
    }
    begin() { this.n = 0; }
    push(matrix, color = WHITE) {
        if (this.n >= this.max) return;
        this.mesh.setMatrixAt(this.n, matrix);
        this.mesh.setColorAt(this.n++, color);
    }
    end() {
        const m = this.mesh;
        m.count = this.n; m.visible = this.n > 0;
        if (this.n) { m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; }
    }
    dispose() { this.mesh.removeFromParent(); this.mesh.dispose(); }
}
const WHITE = new THREE.Color(1, 1, 1);
