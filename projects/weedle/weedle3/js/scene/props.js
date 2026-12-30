// Requisiten für die Umgebung, alle klein und eckig. b = Builder, x und z = Standort.
import { hash } from './kit.js';
import { leaf } from './gear.js';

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
export function hedge(b, x0, z0, x1, z1, h = 0.75, top = '#76c83a', side = '#5fa82e') {
    b.box(x1 - x0, h * 0.75, z1 - z0, (x0 + x1) / 2, 0, (z0 + z1) / 2, side);
    b.box(x1 - x0 + 0.03, h * 0.27, z1 - z0 + 0.03, (x0 + x1) / 2, h * 0.73, (z0 + z1) / 2, top, { r: 0.09 });
}
export function bush(b, x, z, s = 1, c = '#5fb02f') {
    b.rock(0.42 * s, x, 0.3 * s, z, c, { seed: x + z, sy: 0.85 });
    b.rock(0.3 * s, x + 0.35 * s, 0.22 * s, z + 0.15 * s, '#74c23c', { seed: x });
}
export function flowers(b, x, z, n = 6, colors = ['#ffffff', '#ffd23a', '#ff7f9f']) {
    for (let i = 0; i < n; i++) {
        const px = x + (hash(x + i * 3.1) - 0.5) * 1.3, pz = z + (hash(z + i * 5.7) - 0.5) * 1.1;
        b.rock(0.075, px, 0.09, pz, colors[i % colors.length], { det: 0, sy: 0.7 });
    }
}
export function umbrella(b, x, z, c1, c2, r = 1.12, y = 1.55, tilt = 0.1) {
    b.cyl(0.04, 0.04, y + 0.3, x, 0, z, '#a9adb0', { seg: 6 });
    b.cyl(0.24, 0.28, 0.09, x, 0, z, '#8d9296');
    b.group(x, y, z, () => {
        const n = 12;
        for (let i = 0; i < n; i++) b.group(0, 0, 0, () => b.plate(`seg${r}`, [[0, 0], [Math.tan(Math.PI / n) * r, r], [-Math.tan(Math.PI / n) * r, r]], 0.03, 0, 0.42, 0, i % 2 ? c1 : c2, { rx: Math.PI / 2 + 0.34 }), { ry: (i / n) * Math.PI * 2 });
        b.ball(0.06, 0, 0.45, 0, '#a9adb0', { seg: 6 });
    }, { rz: x < 0 ? -tilt : tilt, rx: 0.06 });
}
export function sandwich(b, x, z, ry = 0.5, board = '#f4f1e6') {
    b.group(x, 0, z, () => {
        for (const s of [-1, 1]) b.group(0, 0, s * 0.24, () => {
            b.box(0.62, 0.95, 0.06, 0, 0, 0, '#9a6036');
            b.box(0.48, 0.72, 0.03, 0, 0.13, s * 0.035, board);
            if (s > 0) leaf(b, 0.36, 0, 0.3, 0.075, '#35b34a');
        }, { rx: -s * 0.25 });
    }, { ry, s: 1.05 });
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
export function lamp(b, x, z, c = '#4d5459', glow = '#fff3b8') {
    b.cyl(0.05, 0.09, 2, x, 0, z, c, { seg: 6 }); b.box(0.32, 0.08, 0.32, x, 2, z, c); b.box(0.24, 0.2, 0.24, x, 1.82, z, glow);
}
export function crate(b, x, z, s = 1, fruit = null, ry = 0) {
    b.group(x, 0, z, () => {
        b.box(0.7, 0.36, 0.5, 0, 0, 0, WOOD); b.box(0.76, 0.08, 0.56, 0, 0.3, 0, '#c58d52'); b.box(0.6, 0.01, 0.4, 0, 0.385, 0, '#5d3b22');
        if (fruit) for (let i = 0; i < 8; i++) b.rock(0.115, -0.22 + (i % 4) * 0.15, 0.42, i < 4 ? -0.09 : 0.09, fruit, { seed: i });
    }, { s, ry });
}
export function barrel(b, x, z, c = '#4e7fb8') { b.cyl(0.3, 0.3, 0.7, x, 0, z, c, { seg: 12 }); for (const y of [0.18, 0.46]) b.cyl(0.325, 0.325, 0.06, x, y, z, '#3c4850', { seg: 12 }); b.disc(0.24, x, 0.705, z, '#3c4850'); }
export function planter(b, x, z, c = '#e8e2d4', green = '#4fae4b', s = 1) {
    b.box(0.6 * s, 0.4 * s, 0.6 * s, x, 0, z, c, { r: 0.03 }); b.rock(0.36 * s, x, 0.6 * s, z, green, { seed: x + z }); b.rock(0.24 * s, x + 0.12 * s, 0.85 * s, z - 0.05 * s, green, { seed: x });
}
export function palm(b, x, z, s = 1) {
    b.group(x, 0, z, () => {
        for (let i = 0; i < 6; i++) b.cyl(0.13 - i * 0.008, 0.17 - i * 0.008, 0.36, i * i * 0.02, i * 0.33, 0, i % 2 ? '#a87446' : '#96643a', { seg: 7, rz: -i * 0.05 });
        b.group(0.62, 2.0, 0, () => {
            for (let i = 0; i < 8; i++) b.group(0, 0, 0, () => {
                b.plate('palm1', [[-0.13, 0], [0.13, 0], [0.26, 0.45], [0.2, 0.8], [-0.2, 0.8], [-0.26, 0.45]], 0.05, 0, 0.02, 0, i % 2 ? '#4fb044' : '#3f9a3a', { rx: Math.PI / 2 - 0.12 });
                b.plate('palm2', [[-0.2, 0], [0.2, 0], [0.1, 0.45], [0, 0.72], [-0.1, 0.45]], 0.05, 0, 0.11, 0.78, i % 2 ? '#5cbd50' : '#4aa844', { rx: Math.PI / 2 + 0.5 });
            }, { ry: i * Math.PI / 4 + 0.2 });
            for (const a of [0, 2.1, 4.2]) b.ball(0.12, Math.sin(a) * 0.16, -0.1, Math.cos(a) * 0.16, '#7a4b2a', { seg: 6 });
        });
    }, { s, ry: x < 0 ? Math.PI + 0.4 : -0.3 });
}
// Marktstand mit gestreiftem Dach, Vorderseite nach +z
export function stall(b, x, z, c1, c2 = '#fff6e4', fruit = ['#ff8a2a', '#e2465a', '#8dc63f'], w = 2.2) {
    b.group(x, 0, z, () => {
        b.box(w, 0.6, 0.9, 0, 0, 0.35, '#c58d52'); b.box(w + 0.06, 0.08, 0.98, 0, 0.58, 0.35, '#e0aa66');
        fruit.forEach((f, i) => { for (let k = 0; k < 6; k++) b.rock(0.13, -w / 2 + w * (i + 0.5) / fruit.length + (k % 3 - 1) * 0.19, 0.74, 0.25 + Math.floor(k / 3) * 0.24, f, { seed: k }); });
        for (const s of [-1, 1]) { b.cyl(0.04, 0.04, 1.9, s * w / 2, 0, -0.35, WOOD_DARK, { seg: 5 }); b.cyl(0.04, 0.04, 1.6, s * w / 2, 0, 0.75, WOOD_DARK, { seg: 5 }); }
        const n = 7, k = (w + 0.3) / n;
        for (let i = 0; i < n; i++) { b.box(k, 0.05, 1.45, -w / 2 - 0.15 + k * (i + 0.5), 1.7, 0.15, i % 2 ? c2 : c1, { rx: 0.25 }); b.box(k, 0.2, 0.04, -w / 2 - 0.15 + k * (i + 0.5), 1.38, 0.86, i % 2 ? c2 : c1); }
    });
}
export function fridge(b, x, z, c = '#e2465a', ry = 0) {
    b.group(x, 0, z, () => {
        b.box(0.8, 1.35, 0.6, 0, 0, 0, c, { r: 0.03 }); b.box(0.66, 1, 0.03, 0, 0.12, 0.31, '#bfeaf2'); b.box(0.66, 0.14, 0.04, 0, 1.17, 0.31, '#ffffff');
        for (let r = 0; r < 3; r++) for (let i = 0; i < 4; i++) b.box(0.1, 0.2, 0.03, -0.23 + i * 0.155, 0.18 + r * 0.32, 0.33, ['#35b34a', '#ff8a2a', '#3f7fe0', '#ffd23a'][(i + r) % 4]);
    }, { ry });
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
export function slotMachine(b, x, z, c, ry = 0) {
    b.group(x, 0, z, () => {
        b.box(0.62, 0.55, 0.55, 0, 0, 0, c, { r: 0.03 }); b.box(0.62, 0.7, 0.38, 0, 0.5, -0.08, c, { r: 0.03 });
        b.box(0.48, 0.3, 0.04, 0, 0.68, 0.12, '#fffbe9', { rx: -0.05 });
        for (const i of [-1, 0, 1]) b.box(0.11, 0.17, 0.03, i * 0.15, 0.74, 0.145, ['#e2465a', '#35b34a', '#ffb81f'][i + 1]);
        b.box(0.7, 0.16, 0.42, 0, 1.18, -0.08, '#ffd23a', { r: 0.03 }); b.box(0.5, 0.05, 0.16, 0, 0.55, 0.18, '#ffd23a');
        b.rod([0.34, 0.55, 0], [0.42, 0.95, 0.05], 0.025, METAL); b.ball(0.065, 0.42, 0.98, 0.05, '#e2465a', { seg: 6 });
    }, { ry });
}
export function lifebuoy(b, x, y, z, s = 1, ry = 0) { b.group(x, y, z, () => { for (let i = 0; i < 8; i++) b.torus(0.22, 0.07, 0, 0, 0, i % 2 ? '#f2f2ee' : '#ef4a4a', { arc: Math.PI / 4, seg: 2, rz: i * Math.PI / 4 }); }, { s, ry }); }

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
// Gestreiftes Vordach, durchhängend wie Stoff, auf zwei Pfosten
export function awning(b, x0, x1, z, c1, c2, { y = 1.75, depth = 0.62, post = WOOD_DARK, drop = 0.16 } = {}) {
    for (const x of [x0, x1]) { b.cyl(0.055, 0.065, y + 0.12, x, 0, z, post, { seg: 6 }); b.ball(0.08, x, y + 0.14, z, WOOD, { seg: 6 }); }
    const n = Math.max(7, Math.round((x1 - x0) / 0.42) | 1), k = (x1 - x0 - 0.1) / n;
    for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n, dip = drop * 4 * t * (1 - t);
        b.box(k, 0.035, depth, x0 + 0.05 + k * (i + 0.5), y - dip, z, i % 2 ? c2 : c1, { rx: 0.7, rz: (t - 0.5) * drop * 2.2 });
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
    limo(b) {
        b.box(4.2, 0.5, 1.2, 0, 0.2, 0, '#2a2733', { r: 0.1 }); b.box(3, 0.44, 1.04, -0.2, 0.68, 0, '#3f3a4c', { r: 0.12 }); b.box(2.6, 0.03, 0.9, -0.2, 1.12, 0, '#2a2733');
        for (const s of [-1, 1]) { for (let i = 0; i < 4; i++) b.box(0.55, 0.24, 0.03, -1.2 + i * 0.68, 0.76, s * 0.52, '#ffdf8a'); b.box(4.22, 0.05, 0.02, 0, 0.44, s * 0.6, '#ffc93a'); }
        wheels(b, [-1.5, 1.5], 0.58); for (const s of [-1, 1]) b.box(0.05, 0.14, 0.26, 2.1, 0.42, s * 0.4, '#fff3b0');
    },
    train(b) {
        for (let k = 0; k < 4; k++) b.group(-k * 6.1, 0, 0, () => {
            b.box(5.9, 1.25, 1.9, 0, 0.25, 0, '#ffd23a', { r: 0.12 }); b.box(5.7, 0.1, 1.5, 0, 1.48, 0, '#f3f0e4', { r: 0.04 });
            for (const s of [-1, 1]) { for (let i = 0; i < 4; i++) b.box(0.95, 0.45, 0.04, -2.1 + i * 1.4, 0.8, s * 0.95, '#3a4a58'); b.box(5.92, 0.12, 0.03, 0, 0.5, s * 0.95, '#2b2f3a'); }
            for (const x of [-1.6, 1.6]) b.box(1.1, 0.12, 0.7, x, 1.56, 0, '#c9c6ba');
            if (!k) { b.box(0.05, 0.45, 1.5, 2.94, 0.85, 0, '#3a4a58'); for (const s of [-1, 1]) b.box(0.06, 0.14, 0.26, 2.95, 0.42, s * 0.6, '#fff9d6'); }
        });
    },
    boat(b) {
        b.plate('hull', [[-1.5, -0.55], [0.8, -0.55], [1.75, 0], [0.8, 0.55], [-1.5, 0.55]], 0.42, 0, 0.2, 0, '#ffffff', { rx: -Math.PI / 2 });
        b.plate('hull2', [[-1.35, -0.42], [0.72, -0.42], [1.45, 0], [0.72, 0.42], [-1.35, 0.42]], 0.05, 0, 0.42, 0, '#c58d52', { rx: -Math.PI / 2 });
        b.cyl(0.045, 0.045, 2.1, 0.15, 0.4, 0, '#8a5a34', { seg: 5 });
        b.plate('sail', [[0, 0], [1.25, 0.05], [0, 1.6]], 0.05, 0.08, 0.72, 0, '#ff7a5c', { ry: Math.PI - 0.5 });
        b.plate('sail2', [[0, 0], [0.95, 0], [0, 1.4]], 0.05, 0.25, 0.72, 0, '#fff6e4', { ry: 0.35 });
    },
    tractor(b) {
        b.box(1.3, 0.42, 0.62, 0.45, 0.42, 0, '#ffffff', { r: 0.06 }); b.box(0.9, 0.35, 0.95, -0.45, 0.45, 0, '#ffffff', { r: 0.05 });
        b.box(0.72, 0.6, 0.72, -0.4, 0.8, 0, '#dff1f7'); b.box(0.88, 0.08, 0.88, -0.4, 1.4, 0, '#ffffff'); b.cyl(0.05, 0.05, 0.5, 0.75, 0.84, 0.15, '#3a4046', { seg: 6 });
        for (const s of [-1, 1]) { b.cyl(0.46, 0.46, 0.24, -0.5, 0.34, s * 0.55, '#23272d', { rx: Math.PI / 2, seg: 12 }); b.cyl(0.24, 0.24, 0.27, -0.5, 0.33, s * 0.55, '#ffd23a', { rx: Math.PI / 2, seg: 8 }); b.cyl(0.26, 0.26, 0.2, 0.8, 0.15, s * 0.45, '#23272d', { rx: Math.PI / 2, seg: 10 }); }
        b.box(1.7, 0.35, 1.05, -2.1, 0.35, 0, '#c58d52', { r: 0.03 }); for (let i = 0; i < 8; i++) b.rock(0.26, -2.65 + (i % 4) * 0.36, 0.78, i < 4 ? -0.22 : 0.24, i % 3 ? '#5fae3a' : '#ff9a3a', { seed: i });
        for (const s of [-1, 1]) b.cyl(0.26, 0.26, 0.16, -2.1, 0.17, s * 0.58, '#23272d', { rx: Math.PI / 2, seg: 10 });
    },
    blimp(b) {
        b.group(0, 1.1, 0, () => {
            b.ball(1, 0, 0, 0, '#ffffff', { sx: 1.75, sy: 0.72, sz: 0.76, seg: 12 }); b.ball(1, 0.02, 0.02, 0, '#35b34a', { sx: 0.62, sy: 0.75, sz: 0.79, seg: 12 });
            for (const [y, z] of [[0.55, 0], [-0.45, 0], [0, 0.55], [0, -0.55]]) b.box(0.55, y ? 0.5 : 0.05, z ? 0.5 : 0.05, -1.55, y - 0.2, z, '#ef9a2b');
            b.box(0.8, 0.24, 0.32, 0.1, -0.95, 0, '#7d4f2b', { r: 0.04 }); leaf(b, 0.4, 0, 0.72, 0.18, '#f4ffe9', { rx: -Math.PI / 2 });
        });
    },
    rover(b) {
        b.box(1.7, 0.26, 0.95, 0, 0.4, 0, '#eef2f6', { r: 0.05 }); b.ball(0.45, 0.35, 0.72, 0, '#9fdcf2', { seg: 10, sy: 0.85 }); b.box(0.7, 0.32, 0.8, -0.45, 0.62, 0, '#ff9a3a', { r: 0.05 });
        for (const x of [-0.7, 0, 0.7]) for (const s of [-1, 1]) b.cyl(0.24, 0.24, 0.2, x, 0.15, s * 0.6, '#3a4152', { rx: Math.PI / 2, seg: 9 });
        b.cyl(0.02, 0.02, 0.7, -0.7, 0.9, 0.2, METAL, { seg: 4 }); b.ball(0.06, -0.7, 1.62, 0.2, '#e2465a', { seg: 6 });
    },
};
