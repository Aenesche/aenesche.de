// Alle Figuren über Instanzen: Körper, Füße, Augen, Accessoires. Auch Kunden und Passanten.
import * as THREE from 'three';
import { Pool } from './geo.js';
import * as M from './models.js';
import { Jelly } from './jiggle.js';
import { PRODUCTS } from '../data.js';
import { GREEN, PETROL, CORAL, AMBER, LILAC } from '../art.js';

const { w: BW, h: BH, d: BD, r: BR } = M.BODY, MAX = 72;
const FUR = ['#5fb7c4', '#f2a05e', '#b9a5e6', '#ef7d73', '#f5cf6b', '#7d95d6', '#e993b4', '#d6b48c', '#6ea7a0', '#c98bcf', '#f7e3c0', '#a8745c', '#8fc7e8', '#e3725a'];
const TINT = ['#f2685a', '#2f7f86', '#ffb23e', '#8a6fc9', '#fff0d2', '#4c6fae', '#d8568a', '#3f9a78'];
const STAFF = ['#f0bf92', '#d99f70', '#f7d3a8', '#bf8560', '#eab0a0', '#e8c98a', '#cfa38c', '#f3c4b0'];
const LOOKS = ['scarfTint', 'beanieTint', 'glasses', 'earsTint', 'bowTint', 'backpackTint', 'phones', 'bunny', 'flower', 'tieTint'];

const m = new THREE.Matrix4(), m2 = new THREE.Matrix4(), m3 = new THREE.Matrix4(), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3();
const set = (o, x, y, z, rx, ry, rz, sx, sy, sz) => o.compose(p.set(x, y, z), q.setFromEuler(e.set(rx, ry, rz)), s.set(sx, sy, sz));

// Aussehen eines Kunden aus einer Zahl
export function lookOf(n, theme = {}) {
    const h = (k) => { let v = Math.imul(n + 7, 0x9e3779b1) ^ Math.imul(k + 3, 0x85ebca6b); v = Math.imul(v ^ (v >>> 15), 0x2c1b3c6d); v = Math.imul(v ^ (v >>> 12), 0x297a2d39); return ((v ^ (v >>> 15)) >>> 0) / 4294967296; }, acc = [];
    const extra = theme.look || theme.walkLook, a = extra && h(3) < 0.45 ? extra[Math.floor(h(9) * extra.length)] : LOOKS[Math.floor(h(5) * LOOKS.length)];
    acc.push([a, TINT[Math.floor(h(11) * TINT.length)]]);
    if (h(7) < 0.3) { const b = LOOKS[Math.floor(h(13) * 6)]; if (b !== a && !(/hat|beanie|ears|bunny|antenna/.test(a) && /beanie|ears/.test(b))) acc.push([b, TINT[Math.floor(h(15) * TINT.length)]]); }
    return { color: FUR[Math.floor(h(2) * FUR.length)], sx: 0.84 + h(6) * 0.24, sy: 0.82 + h(10) * 0.36, acc, brim: acc.some(([a]) => /hat|beanie/.test(a)) };
}

export class Crowd {
    constructor(scene, mats) {
        this.scene = scene; this.mats = mats; this.state = new Map(); this.frame = 0; this.reduced = false; this.hat = undefined;
        const P = (g, max = MAX, mat = mats.lit, o) => new Pool(scene, g, mat, max, o);
        this.body = P(M.bodyGeo()); this.foot = P(M.footGeo(), MAX * 2); this.eye = P(M.eyeGeo(), MAX * 2, mats.glow, { cast: false }); this.mouth = P(M.mouthGeo(), MAX, mats.glow, { cast: false }); this.sprout = P(M.sproutGeo(), 2);
        this.acc = {}; for (const id in M.ACC) this.acc[id] = null; // erst bei Bedarf bauen
        this.item = {}; for (const id in PRODUCTS) this.item[id] = null;
        this.blob = P(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), MAX + 8, mats.blob, { cast: false, order: 2 });
        this.hatMesh = null; this.hatTop = 0;
    }
    pools() { return [this.body, this.foot, this.eye, this.mouth, this.sprout, this.blob, ...Object.values(this.acc), ...Object.values(this.item)].filter(Boolean); }
    begin(dt) { this.dt = dt; this.near = []; this.frame++; for (const o of this.pools()) o.begin(); if (this.hatMesh) this.hatMesh.visible = false; }
    // Figuren sind weich: Wer sich zu nahe kommt, schiebt sich zur Seite und wackelt
    squeeze() {
        const R = 0.66, n = this.near;
        for (let i = 0; i < n.length; i++) for (let k = i + 1; k < n.length; k++) {
            const a = n[i], b = n[k]; let dx = a.x - b.x, dy = a.y - b.y; const d = Math.hypot(dx, dy);
            if (d >= R) continue;
            if (d < 0.02) { dx = i % 2 ? 1 : -1; dy = 0; } else { dx /= d; dy /= d; }
            const w = (R - d) * 0.42, A = a.J, B = b.J;
            A.wantX += dx * w; A.wantY += dy * w * 0.6; B.wantX -= dx * w; B.wantY -= dy * w * 0.6;
            const hit = Math.hypot(a.vx - b.vx, a.vy - b.vy) * this.dt * (this.reduced ? 1 : 5);
            A.leanX.v += dx * hit; B.leanX.v -= dx * hit;
        }
        for (const { J } of n) { J.wantX = Math.max(-0.26, Math.min(0.26, J.wantX)); J.wantY = Math.max(-0.16, Math.min(0.16, J.wantY)); }
    }
    end() { this.squeeze(); for (const o of this.pools()) o.end(); if (this.frame % 120 === 0) for (const [k, v] of this.state) if (v.seen < this.frame - 60) this.state.delete(k); }
    setHat(id) {
        if (id === this.hat) return; this.hat = id;
        if (this.hatMesh) { this.scene.remove(this.hatMesh); this.hatMesh.geometry.dispose(); this.hatMesh = null; }
        if (id) { this.hatMesh = new THREE.Mesh(M.hatGeo(id), this.mats.lit); this.hatMesh.castShadow = true; this.hatMesh.matrixAutoUpdate = false; this.hatMesh.frustumCulled = false; this.scene.add(this.hatMesh); }
        this.hatTop = id ? M.HAT_TOP[id] ?? 0.2 : 0;
    }
    product(id, mat, color) { (this.item[id] ||= new Pool(this.scene, M.bloomGeo(id), this.mats.lit, 64)).push(mat, color); }
    putProduct(id, x, y, z, sc, ry = 0) { this.product(id, set(m3, x, y, z, 0, ry, 0, sc, sc, sc)); }

    // f: {key,x,y,dirX,dirY,moving,color,sx,sy,acc,carry,carryN,tend,happy,weedle,level}
    draw(f) {
        let st = this.state.get(f.key); const dt = this.dt;
        if (!st) this.state.set(f.key, st = { ex: f.dirX || 0, ey: f.dirY ?? 1, ph: Math.random() * 6, blink: 1 + Math.random() * 4, amp: 0, x: f.x, y: f.y, born: 0, carry: 0, jelly: new Jelly() });
        st.seen = this.frame;
        const k = 1 - Math.exp(-dt * 9), dist = Math.min(0.6, Math.hypot(f.x - st.x, f.y - st.y)), walk = dt > 0 && dist < 0.6 ? 1 / dt : 0, vx = (f.x - st.x) * walk, vy = (f.y - st.y) * walk; st.x = f.x; st.y = f.y;
        let tx = f.dirX || 0, ty = f.dirY ?? 1;
        if (!f.moving && !f.tend && f.look) { tx = f.look[0]; ty = f.look[1]; }
        st.ex += (tx - st.ex) * k; st.ey += (ty - st.ey) * k; st.amp += ((f.moving ? 1 : 0) - st.amp) * (1 - Math.exp(-dt * 12));
        st.ph += f.moving ? Math.max(dist * 4.4, dt * 5) : dt * (f.tend ? 9 : 2.4); st.blink -= dt; if (st.blink < -0.13) st.blink = 1.6 + Math.random() * 3.6; st.born = Math.min(1, st.born + dt * 4);
        const calm = this.reduced ? 0.25 : 1, sn = Math.sin(st.ph), J = st.jelly;
        J.update(dt, vx, vy, sn < 0 ? -1 : 1, st.amp, calm);
        if (f.happy && !st.happy) J.poke(0, 0, 0.7 * calm); st.happy = f.happy;
        if (f.carry && !st.had) J.poke(0, 0, 0.45 * calm); st.had = !!f.carry;
        const X = f.x + J.pushX, Y = f.y + J.pushY; this.near.push({ J, x: f.x, y: f.y, vx, vy });
        const hop = Math.abs(sn) * 0.13 * st.amp * calm + (f.happy ? Math.abs(Math.sin(st.ph * 1.6)) * 0.09 * calm : 0);
        const sq = (Math.cos(st.ph * 2) * -0.055 * st.amp + (1 - st.amp) * Math.sin(st.ph) * (f.tend ? 0.05 : 0.018)) * calm + J.squash.x;
        const S = f.scale || 1, sx = f.sx * S * (1 - sq * 0.7), sy = f.sy * S * (1 + sq), lift = 0.075 * S + hop;
        const lean = (st.amp * 0.1 + (f.tend ? 0.12 + sn * 0.06 : 0)) * calm;
        set(m, X, lift, Y, st.ey * lean, st.ex * 0.16, -st.ex * lean - sn * 0.035 * st.amp * calm, sx, sy, sx);
        // Scherung: unten bleibt der Körper stehen, oben schwappt er
        m.multiply(m4.set(1, J.leanX.x, 0, 0, 0, 1, 0, 0, 0, J.leanY.x, 1, 0, 0, 0, 0, 1));
        this.body.push(m, f.color);
        // Füße bleiben am Boden
        for (const i of [-1, 1]) { const w = i * sn * 0.13 * st.amp, up = Math.max(0, i * Math.cos(st.ph)) * 0.07 * st.amp; set(m2, X + (i * 0.17 * f.sx + st.ex * w) * S, up, Y + 0.03 + st.ey * w * S, 0, st.ex * 0.3, 0, S, S, S); this.foot.push(m2, f.foot || '#6b4a52'); }
        // Augen gleiten von der Vorderseite über die Kante auf den Kopf
        const t = Math.min(1, Math.max(0, (1 - st.ey) / 2)), l1 = 0.085, l2 = BR * Math.PI / 2, l3 = 0.07, brim = f.brim || (f.weedle && this.hat); let u = Math.min(t, brim ? 0.5 : 1) * (l1 + l2 + l3), y, z, a;
        if (u < l1) { y = BH - BR - l1 + u; z = BD / 2; a = 0; } else if (u < l1 + l2) { a = (u - l1) / BR; y = BH - BR + Math.sin(a) * BR; z = BD / 2 - BR + Math.cos(a) * BR; } else { a = Math.PI / 2; y = BH; z = BD / 2 - BR - (u - l1 - l2); }
        const bl = st.blink < 0 ? 0.12 : f.happy ? 0.62 : 1, E = 1.16;
        const face = (x0, dy, sc, pool, sy2 = 1, col) => {
            const sg = Math.sign(x0) || 1, over = Math.max(0, Math.abs(x0) - (BW / 2 - BR)), b = Math.asin(Math.min(0.85, over / BR)), x = over ? sg * (BW / 2 - BR + Math.sin(b) * BR) : x0, inn = BR * (1 - Math.cos(b));
            set(m2, x, y - Math.sin(a) * inn - Math.cos(a) * dy, z - Math.cos(a) * inn + Math.sin(a) * dy, -a, 0, 0, 1, 1, 1);
            m2.multiply(set(m3, 0, 0, 0.012, 0, sg * b, 0, sc, sc * sy2, sc)); m3.multiplyMatrices(m, m2); pool.push(m3, col);
        };
        const cx = st.ex * 0.115 + J.eyeX.x; const ed = (brim ? 0.09 * (1 - Math.min(1, t * 1.6)) : 0) + J.eyeY.x; face(cx - 0.145, ed, E, this.eye, bl); face(cx + 0.145, ed, E, this.eye, bl);
        if (t < 0.4) face(cx, 0.175 + ed, f.happy || f.weedle ? 1.25 : 1, this.mouth);
        for (const [id, col] of f.acc) {
            if (id === 'glasses') { if (!this.acc.glasses) this.acc.glasses = new Pool(this.scene, M.accGeo(id), this.mats.lit, MAX, { cast: false }); face(cx * 0.8, ed, 1.08, this.acc.glasses); continue; }
            (this.acc[id] ||= new Pool(this.scene, M.accGeo(id), this.mats.lit, MAX)).push(m, id.endsWith('Tint') ? col : null);
        }
        let top = lift + BH * sy;
        if (f.weedle) {
            if (this.hatMesh) { this.hatMesh.matrix.multiplyMatrices(m, set(m2, 0, BH + Math.max(0, J.squash.x) * 0.5, 0, J.tipY.x * 0.5, 0, -J.tipX.x * 0.5, 1, 1, 1)); this.hatMesh.matrixWorldNeedsUpdate = true; this.hatMesh.visible = true; }
            const hy = this.hatTop, sc = this.hat ? 0.72 : 1; if (this.hat !== 'astro') { set(m2, 0, BH + hy, 0, J.tipY.x * 1.7, 0, sn * 0.1 * calm - J.tipX.x * 1.7, sc, sc, sc); m3.multiplyMatrices(m, m2); this.sprout.push(m3); }
            top += (hy + (this.hat === 'astro' ? 0.1 : 0.3 * sc)) * sy;
        }
        st.carry += ((f.carry ? 1 : 0) - st.carry) * (1 - Math.exp(-dt * 14));
        if (f.carry) for (let i = 0; i < Math.min(3, f.carryN || 1); i++) this.product(f.carry, set(m3, X + st.ex * 0.06 + J.leanX.x * BH + J.tipX.x * 0.3 * i, top + 0.02 + i * 0.3 + Math.abs(sn) * 0.05 * st.amp, Y + 0.02 + J.leanY.x * BH + J.tipY.x * 0.3 * i, J.tipY.x * 0.8, st.ex * 0.4, sn * 0.06 - J.tipX.x * 0.8, 0.92 * st.carry, 0.92 * st.carry, 0.92 * st.carry));
        const bs = 1.12 * f.sx * S * (1 - hop * 1.1); this.blob.push(set(m3, X, 0.022, Y + 0.02, 0, 0, 0, bs, 1, bs * 0.86));
        return top + (f.carry ? 0.45 : 0);
    }

    worker(w, boost) {
        const n = typeof w.tint === 'number' ? w.tint : 0, 
            // Direkt hinter dem Tresen etwas zurücktreten, sonst verdeckt die Kante die Augen
            back = Math.max(0, 1 - Math.max(0, (this.counterY ?? 99) - w.y - 0.5)) * 0.38,
            base = { key: 'w' + w.id, x: w.x, y: w.y - back, dirX: w.dirX, dirY: w.dirY, moving: w.moving, tend: w.action === 'tend', carry: w.carry, carryN: w.carryN };
        if (w.isWeedle) return this.draw({ ...base, color: GREEN, foot: '#2f7a35', sx: 1.04, sy: 1.02, acc: [], weedle: true });
        const scarf = w.role === 'grower' ? '#4c9a4e' : w.role === 'seller' ? CORAL : [PETROL, LILAC, AMBER, '#4c6fae'][n % 4];
        return this.draw({ ...base, color: STAFF[n % STAFF.length], foot: '#7a5043', sx: 0.94 + (n % 3) * 0.04, sy: 0.92 + ((n * 5) % 4) * 0.05, acc: [['apron'], ['kerchiefTint', scarf]] });
    }
    customer(c, theme) {
        const L = (c.vip ? this.vips ||= new Map() : this.looks ||= new Map()); let l = L.get(c.look);
        if (!l) { l = lookOf(c.look, theme); if (c.vip) l = { ...l, sy: 1.08, sx: 1, brim: true, acc: [['vip']] }; L.set(c.look, l); }
        return this.draw({ key: 'c' + c.id, x: c.x, y: c.y, dirX: c.dirX, dirY: c.dirY, moving: c.moving, happy: c.happy, foot: '#5d4654', ...l });
    }
    dispose() { for (const o of this.pools()) o.dispose(); this.setHat(null); }
}
export { set as setMatrix };
