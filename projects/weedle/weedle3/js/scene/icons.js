// Fotostudio: rendert einzelne Modelle in kleine PNGs, mit dunkler Kontur wie ein Aufkleber.
import * as THREE from 'three';
import { MAT, model } from './kit.js';
import { ITEM } from '../data.js';
import { gearModel, leaf } from './gear.js';
import { statue, newFigure } from './people.js';
import { productModel, greenModel, budModel, POT, SOIL, POT_Y } from './plants.js';

const INK = '#20242c';
export const LIGHTS = (scene) => {
    scene.add(new THREE.HemisphereLight('#ffffff', '#efe9df', 2.35));
    const key = new THREE.DirectionalLight('#fff6e4', 1.45); key.position.set(-1.6, 3, 3.4); scene.add(key);
};

export const COIN = model((b) => {
    b.cyl(0.5, 0.5, 0.13, 0, 0, 0, '#f0a020', { seg: 20 });
    b.cyl(0.43, 0.47, 0.03, 0, 0.13, 0, '#ffc93a', { seg: 20 });
    b.disc(0.35, 0, 0.162, 0, '#f3ae28', { seg: 20 });
    leaf(b, 0.42, 0, 0.17, 0.17, '#ffe27a', { rx: -Math.PI / 2 });
});
// Eigener Schliff: sechseckiger, breiter Stein mit flacher Tafel
const GEM = model((b) => {
    const ring = (r, y, k = 0) => Array.from({ length: 6 }, (_, i) => [Math.sin((i + k) * Math.PI / 3) * r, y, Math.cos((i + k) * Math.PI / 3) * r]);
    const a = ring(0.27, 0.3), c = ring(0.5, 0.06, 0.5), d = [0, -0.46, 0], tones = ['#1fc7c0', '#5fe8dc', '#17a8ab', '#38d6cc', '#8df5e8', '#24bfc0'];
    const tri = (p, q, r, col) => { const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([...p, ...q, ...r], 3)); b.geo(g, 0, 0, 0, col); };
    for (let i = 0; i < 6; i++) {
        const n = (i + 1) % 6;
        tri(a[i], c[i], a[n], tones[(i + 4) % 6]); tri(c[i], c[n], a[n], tones[i]); tri(c[i], d, c[n], tones[(i + 2) % 6]);
        tri([0, 0.3, 0], a[i], a[n], '#b9fff4');
    }
});
const STAR = model((b) => {
    const pts = Array.from({ length: 10 }, (_, i) => [Math.sin(i * Math.PI / 5) * (i % 2 ? 0.27 : 0.52), Math.cos(i * Math.PI / 5) * (i % 2 ? 0.27 : 0.52)]);
    b.plate('bigstar', pts, 0.16, 0, 0, 0, '#ffb81f'); b.plate('bigstar2', pts, 0.1, 0, 0, 0.05, '#ffe066', { sx: 0.8, sy: 0.8 });
});
export const CRATE = model((b) => {
    b.box(0.84, 0.62, 0.84, 0, 0.02, 0, '#c98f4e', { r: 0.03 });
    for (const s of [-1, 1]) {
        for (const y of [0, 0.51]) { b.box(0.92, 0.14, 0.09, 0, y, s * 0.41, '#e0aa66'); b.box(0.09, 0.14, 0.9, s * 0.41, y, 0, '#d79f5a'); }
        for (const t of [-1, 1]) b.box(0.12, 0.64, 0.12, s * 0.4, 0.005, t * 0.4, '#a86f36');
    }
    b.box(0.72, 0.03, 0.18, 0, 0.635, 0, '#e8b877'); b.box(0.72, 0.03, 0.18, 0, 0.635, 0.24, '#e8b877'); b.box(0.72, 0.03, 0.18, 0, 0.635, -0.24, '#e8b877');
    leaf(b, 0.3, 0, 0.18, 0.43, '#35b34a');
});
const SMALL_BOX = model((b) => {
    b.box(0.8, 0.56, 0.62, 0, 0, 0, '#d6a266', { r: 0.02 });
    b.box(0.82, 0.03, 0.64, 0, 0.545, 0, '#e4b57c');
    b.box(0.17, 0.585, 0.65, 0, 0, 0, '#35b34a');
    b.box(0.17, 0.12, 0.02, 0, 0.22, 0.33, '#f4ffe9');
});
const BIG_BOX = model((b) => {
    b.box(1.06, 0.52, 0.76, 0, 0, 0, '#7a3fd0', { r: 0.02 });
    b.plate('lid', [[-0.38, 0], [0.38, 0], [0.34, 0.2], [0.18, 0.31], [-0.18, 0.31], [-0.34, 0.2]], 1.06, 0, 0.54, 0, '#8f52e6', { ry: Math.PI / 2 });
    for (const x of [-0.46, 0.46]) { b.box(0.13, 0.55, 0.8, x, 0, 0, '#ffc93a'); b.plate('lidband', [[-0.41, 0], [0.41, 0], [0.37, 0.22], [0.2, 0.345], [-0.2, 0.345], [-0.37, 0.22]], 0.13, x, 0.54, 0, '#ffd95c', { ry: Math.PI / 2 }); }
    b.box(1.1, 0.07, 0.8, 0, 0.49, 0, '#f0b02a');
    b.box(0.24, 0.26, 0.06, 0, 0.36, 0.4, '#ffd95c', { r: 0.02 });
    leaf(b, 0.15, 0, 0.4, 0.44, '#35b34a');
});

// [Teile, Drehung um x, y] je Symbol
function subject(kind, id) {
    const one = (g, rx = 0.45, ry = -0.45, rz = 0) => ({ parts: [[g, '#ffffff', new THREE.Matrix4()]], rx, ry, rz });
    if (kind === 'product') return one(productModel(id), 0.42, 0.1);
    if (kind === 'plant') return { parts: [[POT, '#fff6e2', new THREE.Matrix4()], [SOIL, '#ffffff', new THREE.Matrix4()], [greenModel(id), '#ffffff', new THREE.Matrix4().makeTranslation(0, POT_Y, 0)], [budModel(id), '#ffffff', new THREE.Matrix4().makeTranslation(0, POT_Y, 0)]], rx: 0.45, ry: 0.2 };
    if (kind === 'item') {
        const slot = ITEM[id].slot;
        if (slot === 'hat') return one(gearModel(id), 0.5, id === 'cap' ? 0.5 : 0.3);
        if (slot === 'body') return one(gearModel(id), 0.3, id === 'space' ? -0.5 : 0.35);
        return one(gearModel(id), 0.35, id === 'can' ? 1.15 : id === 'katana' ? 0.9 : 0.45, id === 'can' ? 0 : -0.6);
    }
    if (kind === 'box') return one(id === 'big' ? BIG_BOX : SMALL_BOX, 0.5, 0.5);
    if (kind === 'worker') return { parts: statue({ shirt: '#4f8fe6' }), rx: 0.35, ry: 0.4 };
    if (kind === 'guest') return { parts: statue({ shirt: '#e2465a', style: 1, hair: new THREE.Color('#6b4320') }), rx: 0.35, ry: 0.4 };
    if (kind === 'coin') return one(COIN, Math.PI / 2 - 0.12, 0.0);
    if (kind === 'gem') return one(GEM, 0.42, 0.2);
    return one(STAR, 0.05, -0.18);
}

export class Studio {
    constructor() { this.cache = new Map(); }

    open() {
        if (this.renderer) return;
        this.canvas = document.createElement('canvas');
        this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, alpha: true, antialias: true, preserveDrawingBuffer: true });
        this.renderer.setClearColor(0, 0);
        this.scene = new THREE.Scene();
        LIGHTS(this.scene);
        this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 30);
        this.camera.position.z = 10;
        this.holder = new THREE.Group();
        this.scene.add(this.holder);
    }

    // Lädt die Teile, passt den Ausschnitt an und rendert
    shoot({ parts, rx, ry, rz = 0 }, w, h, pad, frame = null) {
        this.open();
        const g = this.holder;
        for (const m of g.children) m.material.dispose();
        g.clear();
        g.rotation.set(rx, ry, rz);
        const fresh = parts.map(([geo, color, matrix]) => {
            const m = new THREE.Mesh(geo, MAT.clone());
            m.material.color.set(color); m.matrixAutoUpdate = false; m.matrix.copy(matrix);
            g.add(m);
            return m;
        });
        g.updateMatrixWorld(true);
        const box = new THREE.Box3(), v = new THREE.Vector3();
        if (frame) box.set(new THREE.Vector3(frame[0], frame[2], -1), new THREE.Vector3(frame[1], frame[3], 1));
        else for (const m of fresh) { const P = m.geometry.attributes.position; for (let i = 0; i < P.count; i++) box.expandByPoint(v.fromBufferAttribute(P, i).applyMatrix4(m.matrixWorld)); }
        const cx = (box.min.x + box.max.x) / 2, cy = (box.min.y + box.max.y) / 2, bw = box.max.x - box.min.x, bh = box.max.y - box.min.y;
        const unit = Math.max(bw / (w - 2 * pad), bh / (h - 2 * pad));
        Object.assign(this.camera, { left: cx - w * unit / 2, right: cx + w * unit / 2, top: cy + h * unit / 2, bottom: cy - h * unit / 2 });
        this.camera.updateProjectionMatrix();
        this.renderer.setSize(w, h, false);
        this.renderer.render(this.scene, this.camera);
        return this.canvas;
    }

    // Bild mit Kontur auf einer 2D-Leinwand
    sticker(kind, id, size = 192, line = size * 0.022) {
        const src = this.shoot(subject(kind, id), size, size, line * 2.2);
        const c = document.createElement('canvas'); c.width = c.height = size;
        const x = c.getContext('2d');
        for (let i = 0; i < 20; i++) x.drawImage(src, Math.sin(i / 20 * Math.PI * 2) * line, Math.cos(i / 20 * Math.PI * 2) * line);
        x.globalCompositeOperation = 'source-in';
        x.fillStyle = INK; x.fillRect(0, 0, size, size);
        x.globalCompositeOperation = 'source-over';
        x.drawImage(src, 0, 0);
        return c;
    }

    icon(kind, id) {
        const key = `${kind}:${id}`;
        if (!this.cache.has(key)) this.cache.set(key, this.sticker(kind, id).toDataURL('image/png'));
        return this.cache.get(key);
    }

    // look: Hautton und Haare eines Helfers, ohne ist es die eigene Figur
    portrait(worn = {}, look = null) {
        const key = `portrait:${worn.hat},${worn.body},${worn.hand},${look}`;
        if (!this.cache.has(key)) {
            const f = look === null ? null : newFigure(look, 'helper'), people = f ? { skin: f.skin, hair: f.hair } : {};
            const subject = { parts: statue({ hat: worn.hat || 'cap', body: worn.body || 'shirt', hand: worn.hand || null, ...people }), rx: 0.24, ry: -0.16 };
            this.cache.set(key, this.shoot(subject, 480, 600, 0, [-0.64, 0.64, -0.12, 1.48]).toDataURL('image/png'));
        }
        return this.cache.get(key);
    }
}
