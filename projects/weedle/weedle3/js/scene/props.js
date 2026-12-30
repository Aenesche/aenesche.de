// Requisiten für die Umgebung, alle klein und eckig. b = Builder, x und z = Standort.
import * as THREE from 'three';
import { hash, model } from './kit.js';
import { jar } from './plants.js';

const WOOD = '#a86f3c', WOOD_DARK = '#7d4f2b', METAL = '#8f979e';
export const pick = (list, i) => list[Math.floor(hash(i) * list.length)];

export function tree(b, x, z, s = 1, tones = ['#6cc132', '#57ab28', '#4a9a24']) {
    b.group(x, 0, z, () => {
        b.cyl(0.13, 0.2, 1.2, 0, 0, 0, '#7a4632', { seg: 6 });
        b.rock(1.05, 0, 1.85, 0, tones[1], { seed: x + z, bump: 0.1, sy: 0.85 });
        b.rock(0.72, 0.5, 2.15, -0.35, tones[0], { seed: x, bump: 0.1 });
        b.rock(0.66, -0.6, 1.95, 0.25, tones[0], { seed: z, bump: 0.1 });
        b.rock(0.6, 0.35, 1.5, 0.65, tones[2], { seed: z + 3, bump: 0.1 });
    }, { s, ry: hash(x * 3 + z) * 6 });
}
export function bin(b, x, z, c = '#b07a4a') {
    b.box(0.5, 0.7, 0.5, x, 0, z, c); b.box(0.58, 0.1, 0.58, x, 0.7, z, WOOD_DARK); b.box(0.3, 0.02, 0.3, x, 0.8, z, '#3d2a1e');
}
export function bench(b, x, z, ry = 0, c = WOOD) {
    b.group(x, 0, z, () => {
        for (const s of [-1, 1]) b.box(0.08, 0.32, 0.42, s * 0.6, 0, 0, '#4d5459');
        for (const k of [0, 1, 2]) b.box(1.5, 0.05, 0.13, 0, 0.32, -0.16 + k * 0.16, c);
        for (const k of [0, 1]) b.box(1.5, 0.13, 0.05, 0, 0.45 + k * 0.17, -0.25, c, { rx: -0.12 });
    }, { ry });
}
export function crate(b, x, z, s = 1, fruit = null, ry = 0) {
    b.group(x, 0, z, () => {
        b.box(0.7, 0.36, 0.5, 0, 0, 0, WOOD); b.box(0.76, 0.08, 0.56, 0, 0.3, 0, '#c58d52'); b.box(0.6, 0.01, 0.4, 0, 0.385, 0, '#5d3b22');
        if (fruit) for (let i = 0; i < 8; i++) b.rock(0.115, -0.22 + (i % 4) * 0.15, 0.42, i < 4 ? -0.09 : 0.09, fruit, { seed: i });
    }, { s, ry });
}
export function barrel(b, x, z, c = '#4e7fb8') { b.cyl(0.3, 0.3, 0.7, x, 0, z, c, { seg: 12 }); for (const y of [0.18, 0.46]) b.cyl(0.325, 0.325, 0.06, x, y, z, '#3c4850', { seg: 12 }); b.disc(0.24, x, 0.705, z, '#3c4850'); }
function planter(b, x, z, c = '#e8e2d4', green = '#4fae4b', s = 1) {
    b.box(0.6 * s, 0.4 * s, 0.6 * s, x, 0, z, c, { r: 0.03 }); b.rock(0.36 * s, x, 0.6 * s, z, green, { seed: x + z }); b.rock(0.24 * s, x + 0.12 * s, 0.85 * s, z - 0.05 * s, green, { seed: x });
}
export function bicycle(b, x, z, ry = 0, c = '#e2465a') {
    b.group(x, 0, z, () => {
        for (const s of [-0.42, 0.42]) b.torus(0.27, 0.035, s, 0.3, 0, '#2c3036', { seg: 12 });
        for (const [p, q] of [[[-0.42, 0.3, 0], [-0.1, 0.66, 0]], [[-0.1, 0.66, 0], [0.32, 0.66, 0]], [[0.42, 0.3, 0], [0.3, 0.8, 0]], [[-0.42, 0.3, 0], [0.02, 0.3, 0]], [[0.02, 0.3, 0], [0.32, 0.66, 0]], [[0.02, 0.3, 0], [-0.12, 0.74, 0]]]) b.rod(p, q, 0.03, c);
        b.box(0.24, 0.05, 0.13, -0.13, 0.73, 0, '#2c3036'); b.rod([0.3, 0.8, -0.2], [0.3, 0.8, 0.2], 0.025, '#2c3036');
    }, { ry, rx: -0.12, s: 1.15 });
}
export function solar(b, x, z, ry = 0) {
    b.group(x, 0, z, () => {
        for (const s of [-1, 1]) b.box(0.06, 0.4, 0.06, s * 0.6, 0, 0, METAL);
        b.group(0, 0.45, 0, () => { b.box(1.7, 0.06, 1, 0, 0, 0, '#dfe5ea'); for (let i = 0; i < 4; i++) for (const k of [-1, 1]) b.box(0.36, 0.02, 0.42, -0.6 + i * 0.4, 0.06, k * 0.23, '#2f5fae'); }, { rx: 0.35 });
    }, { ry });
}
export function crater(g, x, z, r, rim, floor) {
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; g.rock(r * 0.24, x + Math.sin(a) * r, 0, z + Math.cos(a) * r, rim, { sy: 0.75, seed: i + x, det: 0, bump: 0.15 }); }
    g.disc(r, x, 0.015, z, floor, { seg: 14 });
}
// Wimpelkette oder Lichterkette zwischen zwei Punkten, hängt leicht durch
export function string(b, x0, x1, y, z, colors, { sag = 0.25, step = 0.42, bulb = false } = {}) {
    const n = Math.max(3, Math.round((x1 - x0) / step)), at = (t) => [x0 + (x1 - x0) * t, y - sag * 4 * t * (1 - t), z];
    for (let i = 0; i < n; i++) {
        b.rod(at(i / n), at((i + 1) / n), 0.018, '#4d4038', { seg: 4 });
        const [x, py] = at((i + 0.5) / n), c = colors[i % colors.length];
        if (bulb) b.ball(0.075, x, py - 0.08, z, c, { seg: 6 });
        else b.plate('flag', [[-0.15, 0], [0.15, 0], [0, -0.32]], 0.03, x, py, z, c, { rx: -0.25 });
    }
}
// ---------- Fahrzeuge, fahren nach +x ----------
const wheels = (b, xs, z, r = 0.2) => { for (const x of xs) for (const s of [-1, 1]) { b.cyl(r, r, 0.14, x, r - 0.07, s * z, '#23272d', { rx: Math.PI / 2, seg: 10 }); b.cyl(r * 0.5, r * 0.5, 0.16, x, r - 0.08, s * z, '#c5cbd0', { rx: Math.PI / 2, seg: 8 }); } };
const cabin = (b, x, w, l, y, h, d) => {
    b.box(l, h, d, x, y, 0, '#e9f3f7', { r: 0.1 }); b.box(l * 0.74, 0.06, d * 0.92, x, y + h - 0.01, 0, w);
    for (const s of [-1, 1]) { for (const k of [-0.5, 0, 0.5]) b.box(0.09, h * 1.02, 0.04, x + k * l * 0.92, y, s * d * 0.5, w); }
};
export const VEHICLES = {
    car(b) {
        b.box(2.6, 0.5, 1.2, 0, 0.2, 0, '#ffffff', { r: 0.1 }); cabin(b, -0.12, '#ffffff', 1.4, 0.68, 0.46, 1.04); wheels(b, [-0.8, 0.8], 0.58);
        for (const s of [-1, 1]) { b.box(0.05, 0.14, 0.26, 1.3, 0.42, s * 0.4, '#fff3b0'); b.box(0.05, 0.14, 0.26, -1.3, 0.42, s * 0.4, '#e2465a'); }
        b.box(0.08, 0.1, 1.1, 1.29, 0.22, 0, '#aab0b5'); b.box(0.08, 0.1, 1.1, -1.29, 0.22, 0, '#aab0b5');
    },
    // Alter Kleinbus, unten Lack, oben hell
    van(b) {
        b.box(2.9, 0.55, 1.3, 0, 0.2, 0, '#ffffff', { r: 0.1 }); b.box(2.8, 0.55, 1.22, -0.03, 0.72, 0, '#f3ead2', { r: 0.14 }); b.box(2.5, 0.05, 1.02, -0.05, 1.26, 0, '#fff8e6', { r: 0.02 });
        for (const s of [-1, 1]) { for (let i = 0; i < 4; i++) b.box(0.52, 0.28, 0.03, -1.02 + i * 0.64, 0.84, s * 0.61, '#4b5f78'); b.box(2.92, 0.06, 0.03, 0, 0.7, s * 0.645, '#f3ead2'); b.ball(0.12, 1.42, 0.5, s * 0.42, '#fff3b0', { seg: 8, sx: 0.5 }); }
        b.box(0.04, 0.32, 1.05, 1.36, 0.84, 0, '#4b5f78'); wheels(b, [-0.9, 0.9], 0.62, 0.23);
        b.box(1.5, 0.05, 0.85, -0.3, 1.31, 0, '#8a5a34'); b.box(0.6, 0.26, 0.45, -0.6, 1.36, -0.08, '#c0563f', { r: 0.03 }); b.box(0.5, 0.2, 0.5, 0.05, 1.36, 0.1, '#3e8f6a', { r: 0.03 });
    },
    // Ausrangierte U-Bahn, bunt besprüht
    train(b) {
        const tags = ['#ff5fa8', '#39d3c0', '#ffc93a', '#8f6bff', '#6fe07a'];
        for (let k = 0; k < 4; k++) b.group(-k * 6.1, 0, 0, () => {
            b.box(5.9, 1.25, 1.9, 0, 0.25, 0, '#66799c', { r: 0.12 }); b.box(5.7, 0.1, 1.5, 0, 1.48, 0, '#8595b3', { r: 0.04 });
            for (const x of [-1.6, 1.6]) b.box(1.1, 0.12, 0.7, x, 1.56, 0, '#566784');
            for (const s of [-1, 1]) {
                for (let i = 0; i < 4; i++) b.box(0.95, 0.42, 0.04, -2.1 + i * 1.4, 0.88, s * 0.95, i === (k + 1) % 4 ? '#2c364d' : '#ffe49a');
                for (let i = 0; i < 6; i++) b.ball(0.26, -2.4 + i * 0.95, 0.55, s * 0.945, tags[(i + k) % 5], { sx: 1.7, sy: 0.9, sz: 0.08, seg: 7, rz: 0.3 });
                b.box(5.92, 0.09, 0.03, 0, 0.3, s * 0.95, '#3a4662');
            }
            for (let i = 0; i < 3; i++) b.ball(0.3, -1.9 + i * 1.9, 1.585, 0.15, tags[(i * 2 + k) % 5], { sy: 0.04, sx: 1.5, seg: 7 });
            if (!k) { b.box(0.05, 0.45, 1.5, 2.94, 0.85, 0, '#2c364d'); for (const s of [-1, 1]) b.box(0.06, 0.16, 0.28, 2.95, 0.42, s * 0.6, '#fff9d6'); }
        });
    },
    // Hausboot für die Gracht
    boat(b) {
        b.plate('hull', [[-2, -0.6], [1.4, -0.6], [2.1, 0], [1.4, 0.6], [-2, 0.6]], 0.45, 0, 0.18, 0, '#2f6b52', { rx: -Math.PI / 2 }); b.plate('hull2', [[-1.88, -0.5], [1.32, -0.5], [1.9, 0], [1.32, 0.5], [-1.88, 0.5]], 0.05, 0, 0.42, 0, '#a86f3c', { rx: -Math.PI / 2 });
        b.box(2.3, 0.45, 0.85, -0.4, 0.44, 0, '#b8503f', { r: 0.04 }); b.box(2.45, 0.09, 0.98, -0.4, 0.88, 0, '#f0e2c4', { r: 0.03 });
        for (const s of [-1, 1]) for (let i = 0; i < 3; i++) b.box(0.42, 0.22, 0.04, -1.1 + i * 0.7, 0.56, s * 0.425, '#ffdf8a');
        for (const x of [-1.1, -0.4, 0.3]) planter(b, x, 0, '#7d4f2b', '#4fae4b', 0.42);
    },
    canoe(b) {
        b.plate('canoe', [[-1.4, 0], [-0.9, -0.34], [0.9, -0.34], [1.4, 0], [0.9, 0.34], [-0.9, 0.34]], 0.3, 0, 0.12, 0, '#a5623a', { rx: -Math.PI / 2 }); b.plate('canoe2', [[-1.15, 0], [-0.8, -0.24], [0.8, -0.24], [1.15, 0], [0.8, 0.24], [-0.8, 0.24]], 0.04, 0, 0.27, 0, '#6d3f27', { rx: -Math.PI / 2 });
        for (const x of [-0.7, -0.2, 0.3]) b.stamp(HEMP.small, x, 0.26, 0, { ry: x * 5, s: 0.62 });
        b.box(0.3, 0.2, 0.36, 0.78, 0.28, 0, '#d9a35c');
    },
    tractor(b) {
        b.box(1.3, 0.42, 0.62, 0.45, 0.42, 0, '#ffffff', { r: 0.06 }); b.box(0.9, 0.35, 0.95, -0.45, 0.45, 0, '#ffffff', { r: 0.05 });
        b.box(0.72, 0.6, 0.72, -0.4, 0.8, 0, '#dff1f7'); b.box(0.88, 0.08, 0.88, -0.4, 1.4, 0, '#ffffff'); b.cyl(0.05, 0.05, 0.5, 0.75, 0.84, 0.15, '#3a4046', { seg: 6 });
        for (const s of [-1, 1]) { b.cyl(0.46, 0.46, 0.24, -0.5, 0.34, s * 0.55, '#23272d', { rx: Math.PI / 2, seg: 12 }); b.cyl(0.24, 0.24, 0.27, -0.5, 0.33, s * 0.55, '#ffd23a', { rx: Math.PI / 2, seg: 8 }); b.cyl(0.26, 0.26, 0.2, 0.8, 0.15, s * 0.45, '#23272d', { rx: Math.PI / 2, seg: 10 }); }
        b.box(1.7, 0.35, 1.05, -2.1, 0.35, 0, '#c58d52', { r: 0.03 }); for (let i = 0; i < 6; i++) b.stamp(HEMP.small, -2.6 + (i % 3) * 0.5, 0.6, i < 3 ? -0.24 : 0.24, { ry: i * 2, s: 0.8 });
        for (const s of [-1, 1]) b.cyl(0.26, 0.26, 0.16, -2.1, 0.17, s * 0.58, '#23272d', { rx: Math.PI / 2, seg: 10 });
    },
    rover(b) {
        b.box(1.7, 0.26, 0.95, 0, 0.4, 0, '#eef2f6', { r: 0.05 }); b.ball(0.45, 0.35, 0.72, 0, '#9fdcf2', { seg: 10, sy: 0.85 }); b.box(0.7, 0.32, 0.8, -0.45, 0.62, 0, '#35b34a', { r: 0.05 });
        for (const x of [-0.7, 0, 0.7]) for (const s of [-1, 1]) b.cyl(0.24, 0.24, 0.2, x, 0.15, s * 0.6, '#3a4152', { rx: Math.PI / 2, seg: 9 });
        b.cyl(0.02, 0.02, 0.7, -0.7, 0.9, 0.2, METAL, { seg: 4 }); b.ball(0.06, -0.7, 1.62, 0.2, '#e2465a', { seg: 6 });
    },
};
// Scheinwerfer bei Nacht, liegen als Licht auf der Straße
const beams = (front, back, width) => (b) => {
    b.halo(1.5, front + 1.2, 0.03, 0, '#ffe2a0', 0.75, { sz: width }); b.halo(0.8, back - 0.35, 0.03, 0, '#ff3a4a', 0.7, { sz: width * 1.2 });
};
export const headlights = {
    car: beams(1.3, -1.3, 0.6), van: beams(1.4, -1.45, 0.6), rover: beams(0.8, -0.9, 0.5),
    train: (b) => { b.halo(2.4, 4.4, 0.05, 0, '#ffe2a0', 0.8, { sz: 0.5 }); for (let k = 0; k < 4; k++) b.halo(3.4, -k * 6.1, 0.05, 1.1, '#ffcf7a', 0.35, { sz: 0.35 }); },
    boat: (b) => b.halo(2.4, -0.4, 0.04, 0.4, '#ffb45c', 0.55, { sz: 0.6 }),
};

// ---------- Hanf ----------
// Finger mit Mittelfalte, von oben gesehen. Zwei Töne lassen das Blatt gewölbt wirken
const finger = (side) => {
    const o = [0, 0, 0], tip = [0, -0.06, 1], a = [side * 0.075, -0.02, 0.2], c = [side * 0.12, -0.05, 0.5], p = side > 0 ? [o, c, a, o, tip, c] : [o, a, c, o, c, tip];
    const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(p.flat(), 3)); g.computeVertexNormals();
    return g;
};
const LEFT = finger(-1), RIGHT = finger(1);
// Sparsam für Felder in der Ferne
const flat = (side) => { const o = [0, 0, 0], tip = [0, -0.06, 1], c = [side * 0.13, -0.05, 0.42], g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute((side > 0 ? [o, tip, c] : [o, c, tip]).flat(), 3)); g.computeVertexNormals(); return g; };
const LEFT_FAR = flat(-1), RIGHT_FAR = flat(1);
const FINGERS = [[0, 1], [0.52, 0.9], [-0.52, 0.9], [1.05, 0.68], [-1.05, 0.68], [1.7, 0.4], [-1.7, 0.4]];
// Das typische siebenfingrige Blatt, wächst vom Stiel nach +z und hängt vorne leicht
function fanLeaf(b, s, c1, c2, far = false) { for (const [ry, k] of far ? FINGERS.slice(0, 5) : FINGERS) { b.geo(far ? LEFT_FAR : LEFT, 0, 0, 0, c1, { ry, sx: s * k * 1.15, sy: s, sz: s * k }); b.geo(far ? RIGHT_FAR : RIGHT, 0, 0, 0, c2, { ry, sx: s * k * 1.15, sy: s, sz: s * k }); } }
const plant = (tiers, [d, m, l], bud, hair, far = false) => model((b) => {
    b.cyl(0.03, 0.045, tiers.at(-1)[0], 0, 0, 0, '#5d8a3a', { seg: 5 });
    b.cone(tiers[0][2] * 0.62, tiers.at(-1)[0] * 0.9, 0, 0.05, 0, d, { seg: 7 });
    tiers.forEach(([y, n, r, up], t) => {
        for (let i = 0; i < n; i++) b.group(0, y, 0, () => b.group(0, 0, r * 0.28, () => fanLeaf(b, r * 0.86, t ? m : d, t ? l : m, far), { rx: 0.42 - up }), { ry: (i / n) * Math.PI * 2 + t * 0.6 });
    });
    const y = tiers.at(-1)[0];
    for (let i = 0; i < 3; i++) b.rock(0.13 - i * 0.03, 0, y + 0.03 + i * 0.12, 0, i % 2 ? hair : bud, { det: 0, seed: i, sy: 1.1 });
});
const GREEN = ['#1f7a3c', '#36a14c', '#62c558'], DEEP = ['#12604a', '#1f8a58', '#43b56a'], NIGHT = ['#1d6b52', '#2d9a63', '#6fdc8a'];
export const HEMP = {
    big: plant([[0.16, 6, 0.62, 0.15], [0.42, 5, 0.52, 0.3], [0.68, 5, 0.38, 0.5], [0.86, 4, 0.24, 0.8]], GREEN, '#b9e07a', '#f0a04a'),
    far: plant([[0.3, 6, 0.64, 0.2], [0.62, 5, 0.46, 0.45], [0.86, 4, 0.26, 0.8]], GREEN, '#b9e07a', '#f0a04a', true),
    deep: plant([[0.16, 6, 0.62, 0.15], [0.42, 5, 0.52, 0.3], [0.68, 5, 0.38, 0.5], [0.86, 4, 0.24, 0.8]], DEEP, '#c79bff', '#8f6bff'),
    small: plant([[0.1, 6, 0.42, 0.2], [0.3, 5, 0.34, 0.45], [0.44, 4, 0.2, 0.8]], GREEN, '#b9e07a', '#f0a04a'),
    night: plant([[0.1, 6, 0.42, 0.2], [0.3, 5, 0.34, 0.45], [0.44, 4, 0.2, 0.8]], NIGHT, '#ffc1f0', '#ff8ad8'),
};
export const hemp = (b, x, z, s = 1, kind = 'big', y = 0) => b.stamp(HEMP[kind], x, y, z, { ry: hash(x * 7 + z) * 6, s, sy: s * (0.92 + hash(x + z * 3) * 0.2) });
export function hempPot(b, x, z, c = '#c9764f', s = 1, kind = 'big', y = 0) {
    b.cyl(0.24 * s, 0.18 * s, 0.32 * s, x, y, z, c, { seg: 9 }); b.cyl(0.27 * s, 0.27 * s, 0.07 * s, x, y + 0.28 * s, z, c, { seg: 9 }); b.disc(0.22 * s, x, y + 0.355 * s, z, '#4a3024', { seg: 9 });
    hemp(b, x, z, s * 0.92, kind, y + 0.32 * s);
}
// Blatt als Schild, liegt in der XY-Ebene
export function leaf7(b, s, x, y, z, color, o = {}) {
    b.group(x, y, z, () => {
        for (const [rz, k] of FINGERS) b.plate('leaf7', [[0, 0], [0.1, 0.24], [0.115, 0.5], [0, 1], [-0.115, 0.5], [-0.1, 0.24]], 0.1, 0, 0, 0, color, { rz, sx: k * 1.1, sy: k });
        b.box(0.05, 0.34, 0.09, 0, -0.32, 0, color);
    }, { ...o, s });
}
// Neonschild mit Blatt: dunkle Platte, leuchtendes Blatt, Rahmen und Schein davor
export function neonLeaf(b, lit, air, x, y, z, s, { color = '#6dff9a', frame = '#ff5fc4', board = '#1a1830', rx = -0.55 } = {}) {
    b.group(x, y, z, () => b.box(s * 1.9, s * 1.5, 0.1, 0, 0, 0, board, { r: 0.04 }), { rx });
    lit.group(x, y, z, () => {
        leaf7(lit, s * 0.86, 0, s * 0.44, 0.1, color);
        for (const k of [-1, 1]) { lit.box(s * 1.78, 0.045, 0.05, 0, s * 0.75 + k * s * 0.67 - 0.022, 0.06, frame); lit.box(0.045, s * 1.34, 0.05, k * s * 0.87, s * 0.08, 0.06, frame); }
    }, { rx });
    air.halo(s * 1.9, x, y + s * 0.75, z, color, 0.2, { rx: 0.5 });
}

// ---------- Dunkle Läden ----------
export const JARS = Object.fromEntries(['mint', 'lemon', 'haze', 'kush', 'crystal', 'og'].map((id) => [id, jar(id)]));
export const jars = (b, x, y, z, n, step = 0.42, s = 0.85, dz = 0) => { for (let i = 0; i < n; i++) b.stamp(Object.values(JARS)[(i + Math.round(Math.abs(x) * 3)) % 6], x + i * (dz ? 0 : step), y, z + i * dz, { s, ry: i }); };
// Regal mit Pflanzen unter einer Wuchslampe, steht längs an der Wand
export function rack(b, lit, air, x, z, len, { color = '#ff5fd8', frame = '#4c4a6e', kind = 'night', tub = '#e9e4f2' } = {}) {
    b.box(0.72, 0.09, len, x, 0.3, z, frame); for (const k of [-1, 1]) for (const s of [-1, 1]) b.box(0.07, 1.25, 0.07, x + s * 0.32, 0, z + k * (len / 2 - 0.05), frame);
    b.box(0.56, 0.16, len - 0.2, x, 0.38, z, tub); b.box(0.48, 0.02, len - 0.28, x, 0.54, z, '#3d2a35');
    const n = Math.max(1, Math.round((len - 0.2) / 0.62)); for (let i = 0; i < n; i++) hemp(b, x, z + (i - (n - 1) / 2) * ((len - 0.3) / n), 0.82, kind, 0.53);
    for (const s of [-1, 1]) { b.box(0.13, 0.06, len, x + s * 0.27, 1.22, z, '#f1ecff'); lit.box(0.07, 0.02, len - 0.1, x + s * 0.27, 1.285, z, color); }
    air.halo(len * 0.62, x, 0.62, z, color, 0.5, { sx: 1.1 / len }); air.halo(1.7, x, 0.03, z, color, 0.5, { sz: len * 0.5 });
}
export function tubeLight(b, lit, air, x0, x1, y, z, color, power = 0.5) {
    b.box(x1 - x0 + 0.12, 0.09, 0.1, (x0 + x1) / 2, y - 0.03, z - 0.05, '#2a2c44'); lit.box(x1 - x0, 0.07, 0.07, (x0 + x1) / 2, y, z + 0.03, color);
    air.halo((x1 - x0) * 0.62, (x0 + x1) / 2, y - 0.1, z + 0.15, color, power, { sz: 0.55 / (x1 - x0) * 1.6, rx: 0.9 });
}
export function tyre(b, x, y, z, r = 0.34) { b.torus(r * 0.72, r * 0.3, x, y + r * 0.3, z, '#262a36', { rx: Math.PI / 2, seg: 12 }); b.torus(r * 0.72, r * 0.1, x, y + r * 0.56, z, '#3b4152', { rx: Math.PI / 2, seg: 12 }); }
export function speaker(b, x, z, s = 1, c = '#262338', ring = '#7f78b8', y = 0) {
    b.group(x, y, z, () => { b.box(0.8, 1.3, 0.6, 0, 0, 0, c, { r: 0.04 }); for (const [py, r] of [[0.42, 0.27], [0.98, 0.17]]) { b.cyl(r, r, 0.04, 0, py - 0.02, 0.31, ring, { rx: Math.PI / 2, seg: 12 }); b.cyl(r * 0.72, r * 0.72, 0.05, 0, py - 0.025, 0.325, '#14121f', { rx: Math.PI / 2, seg: 12 }); b.ball(r * 0.3, 0, py, 0.34, ring, { seg: 7 }); } }, { s });
}
export function cat(b, x, y, z, c = '#23212f', s = 1) {
    b.group(x, y, z, () => {
        b.rock(0.2, 0, 0.17, -0.08, c, { sy: 0.95, seed: 2 }); b.rock(0.15, 0, 0.38, 0.06, c, { seed: 3 });
        for (const k of [-1, 1]) { b.cone(0.055, 0.13, k * 0.085, 0.46, 0.04, c, { seg: 4 }); b.ball(0.03, k * 0.055, 0.41, 0.2, '#ffe45c', { seg: 6 }); }
        b.rod([0.12, 0.08, -0.2], [0.34, 0.06, 0.02], 0.035, c);
    }, { s });
}
export function hay(b, x, z, ry = 0, s = 1) { b.group(x, 0, z, () => { b.cyl(0.42, 0.42, 0.8, 0, 0.02, 0, '#e8c255', { rz: Math.PI / 2, seg: 12 }); for (const k of [-0.24, 0.24]) b.cyl(0.43, 0.43, 0.05, k, 0.395, 0, '#c79a36', { rz: Math.PI / 2, seg: 12 }); for (const k of [-1, 1]) b.cyl(0.2, 0.2, 0.82 + k * 0.001, 0, 0.01, 0, '#d2a843', { rz: Math.PI / 2, seg: 10 }); }, { ry, s }); }
export function scarecrow(b, x, z, s = 1) {
    b.group(x, 0, z, () => {
        b.rod([0, 0, 0], [0, 1.2, 0], 0.045, WOOD_DARK); b.rod([-0.55, 0.95, 0], [0.55, 0.95, 0], 0.04, WOOD_DARK);
        b.box(0.5, 0.55, 0.26, 0, 0.5, 0, '#d1493f', { r: 0.05 }); for (const k of [-1, 1]) { b.box(0.34, 0.17, 0.2, k * 0.36, 0.86, 0, '#d1493f', { r: 0.03 }); b.box(0.16, 0.1, 0.14, k * 0.58, 0.89, 0, '#e8c255'); }
        b.ball(0.23, 0, 1.28, 0.02, '#ecd2a0', { seg: 8 }); for (const k of [-1, 1]) b.ball(0.035, k * 0.08, 1.31, 0.23, '#3a2c22', { seg: 5 });
        b.cyl(0.42, 0.42, 0.05, 0, 1.42, -0.04, '#d8a945', { seg: 10, rx: -0.2 }); b.cone(0.23, 0.32, 0, 1.45, -0.06, '#e8c255', { seg: 8, rx: -0.2 });
    }, { s, ry: 0.2 });
}
export function tent(b, x, z, c1, c2, s = 1, ry = 0) {
    b.group(x, 0, z, () => {
        for (const k of [-1, 1]) for (let i = 0; i < 4; i++) b.group(0, 0, -0.9 + i * 0.6, () => b.box(1.45, 0.05, 0.6, k * 0.5, 0.56, 0, (i & 1) ? c2 : c1, { rz: -k * 0.87 }));
        b.plate('tentend', [[-0.93, 0], [0.93, 0], [0, 1.1]], 0.04, 0, 0, 1.16, c2); b.plate('tentdoor', [[-0.3, 0], [0.3, 0], [0, 0.85]], 0.05, 0, 0, 1.175, '#2b2440');
        b.box(0.08, 0.07, 2.5, 0, 1.1, 0, '#f7e8c8');
    }, { s, ry });
}
// Reagenzglas so groß wie ein Mensch, mit Hanf darin
export function tank(b, lit, air, x, z, s = 1, color = '#4dff9a') {
    b.group(x, 0, z, () => {
        b.cyl(0.44, 0.5, 0.28, 0, 0, 0, '#51607c', { seg: 12 }); b.cyl(0.47, 0.47, 0.05, 0, 0.24, 0, '#8b9cc0', { seg: 12 });
        b.cyl(0.4, 0.4, 0.02, 0, 0.29, 0, '#0f5a44', { seg: 12 }); hemp(b, 0, 0, 0.72, 'night', 0.28);
        b.cyl(0.42, 0.42, 0.13, 0, 1.36, 0, '#51607c', { seg: 12 }); b.cyl(0.2, 0.3, 0.13, 0, 1.49, 0, '#8b9cc0', { seg: 10 });
    }, { s });
    lit.group(x, 0, z, () => { lit.box(0.035, 0.95, 0.02, -0.31, 0.36, 0.28, '#d4ffe6'); lit.box(0.02, 0.6, 0.02, -0.22, 0.55, 0.35, '#8dffc0'); lit.cyl(0.445, 0.445, 0.035, 0, 0.295, 0, color, { seg: 12 }); lit.cyl(0.43, 0.43, 0.03, 0, 1.33, 0, color, { seg: 12 }); }, { s });
    air.group(x, 0, z, () => { air.cyl(0.4, 0.4, 1.06, 0, 0.3, 0, '#0b3626', { seg: 12 }); }, { s });
    air.halo(1.15 * s, x, 0.8 * s, z + 0.2, color, 0.13, { rx: 0.5 }); air.halo(1.3 * s, x, 0.03, z + 0.3, color, 0.5);
}
// Glaskuppel mit Pflanzen, für den Mond
export function dome(b, lit, air, x, z, r) {
    b.cyl(r * 1.06, r * 1.14, 0.2, x, 0, z, '#c9cfe6', { seg: 14 }); b.cyl(r * 0.96, r * 0.96, 0.03, x, 0.18, z, '#5a4350', { seg: 14 });
    const n = r > 1 ? 6 : 1; if (n > 1) hempPot(b, x, z, '#e9ecf6', 1, 'big', 0.2); for (let i = 0; i < (n > 1 ? n : 0); i++) hemp(b, x + Math.sin(i * 1.047) * r * 0.6, z + Math.cos(i * 1.047) * r * 0.6, 0.8, 'small', 0.2); if (n === 1) hemp(b, x, z, r * 1.05, 'big', 0.2);
    lit.torus(r * 1.02, 0.035, x, 0.22, z, '#7ff0c0', { rx: Math.PI / 2, seg: 16 });
    air.ball(r, x, 0.2, z, '#1d3a5c', { seg: 14 }); air.halo(r * 0.45, x - r * 0.38, r * 0.95, z + r * 0.1, '#ffffff', 0.45, { rx: 0.6, sx: 0.7 }); air.halo(r * 1.9, x, 0.03, z, '#4dffb0', 0.3);
}
export function rope(b, x0, z0, x1, z1) {
    for (const [x, z] of [[x0, z0], [x1, z1]]) { b.cyl(0.13, 0.15, 0.05, x, 0, z, '#e8b93a', { seg: 9 }); b.cyl(0.03, 0.03, 0.62, x, 0, z, '#ffd35a', { seg: 6 }); b.ball(0.065, x, 0.65, z, '#ffe27a', { seg: 7 }); }
    let p = [x0, 0.58, z0]; for (let i = 1; i <= 6; i++) { const t = i / 6, q = [x0 + (x1 - x0) * t, 0.58 - 0.9 * t * (1 - t), z0 + (z1 - z0) * t]; b.rod(p, q, 0.045, '#d3304a', { seg: 5 }); p = q; }
}
