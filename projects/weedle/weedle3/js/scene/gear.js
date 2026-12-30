// Die 24 Kleidungsstücke. Hüte: Ursprung Kopfmitte. Kleidung: Ursprung am Boden. Werkzeug: Ursprung in der Hand, zeigt nach oben.
import { model } from './kit.js';

const LEAF = '#35b34a', LEAF_DARK = '#25863a';

// Umriss des Rumpfs [Radius, Höhe], alle Kleidung baut darauf auf
export const TORSO = [[0, 0.07], [0.17, 0.07], [0.225, 0.13], [0.232, 0.22], [0.212, 0.34], [0.175, 0.45], [0.11, 0.51], [0, 0.52]];
const grow = (d, y0 = 0, y1 = 1) => {
    const at = (y) => { for (let i = 2; i < TORSO.length; i++) if (TORSO[i][1] >= y) { const [r0, h0] = TORSO[i - 1], [r1, h1] = TORSO[i]; return r0 + (r1 - r0) * ((y - h0) / (h1 - h0 || 1)); } return 0; };
    const mid = TORSO.filter(([r, y]) => y > y0 + 0.01 && y < y1 - 0.01 && r > 0).map(([r, y]) => [r + d, y]);
    const a = Math.max(y0, 0.07), z = Math.min(y1, 0.5);
    return [[0, a], [at(a + 0.001) + d, a], ...mid, [at(z) + d, z], [0, z + 0.005]];
};
export const torso = (b, color, d = 0, y0 = 0, y1 = 1, o = {}) => b.lathe(`torso${d},${y0},${y1}`, grow(d, y0, y1), 0, 0, 0, color, { seg: 14, smooth: true, ...o });

// Kuppel, die den Kopf bis zum Winkel cut (Grad ab Scheitel) bedeckt
export function dome(b, r, cut, color, o = {}) {
    const pts = [], n = 6, top = (cut * Math.PI) / 180;
    for (let i = 0; i <= n; i++) { const a = top * (1 - i / n); pts.push([Math.sin(a) * r, Math.cos(a) * r]); }
    pts.unshift([0, pts[0][1]]);
    return b.lathe(`dome${r},${cut}`, pts, o.x ?? 0, o.y ?? 0, o.z ?? 0, color, { seg: 11, ...o });
}

// Kleines dreiteiliges Blatt, liegt in der XY-Ebene
export function leaf(b, s, x, y, z, color, o = {}) {
    b.group(x, y, z, () => {
        for (const [a, k] of [[0, 1], [0.95, 0.78], [-0.95, 0.78]]) {
            b.plate('leaf', [[0, 0], [0.2, 0.42], [0, 1], [-0.2, 0.42]], 0.12, 0, 0, 0, color, { rz: a, sx: k, sy: k });
        }
    }, { ...o, s });
}
const star = (r, k = 0.5) => Array.from({ length: 10 }, (_, i) => { const a = (i * Math.PI) / 5, q = i % 2 ? r * k : r; return [Math.sin(a) * q, Math.cos(a) * q]; });

const TILT = -0.42;     // Hüte sitzen leicht im Nacken, damit das Gesicht von oben zu sehen ist

export const GEAR = {
    // ---------- Hüte ----------
    cap(b) {
        b.group(0, 0.05, 0, () => {
            dome(b, 0.34, 80, '#43c95c', { seg: 12, sy: 0.92, smooth: true });
            b.cyl(0.05, 0.06, 0.03, 0, 0.305, 0, '#f4ffe9', { seg: 8 });
            b.lathe('capband', [[0.3, 0.045], [0.35, 0.045], [0.347, 0.1], [0.3, 0.1]], 0, 0, 0, '#2f9f45', { seg: 12 });
            b.plate('brim', [[-0.29, -0.06], [-0.29, 0.13], [-0.19, 0.29], [0, 0.35], [0.19, 0.29], [0.29, 0.13], [0.29, -0.06]], 0.05, 0, 0.085, 0.2, '#2a9440', { rx: Math.PI / 2 + 0.3 });
            leaf(b, 0.15, 0, 0.13, 0.318, '#f4ffe9', { rx: -0.4 });
        }, { rx: -0.2 });
    },
    beanie(b) {
        b.group(0, 0.03, 0, () => {
            dome(b, 0.355, 74, '#e8574c', { sy: 1.1 });
            b.lathe('cuff', [[0.3, 0.02], [0.372, 0.02], [0.382, 0.08], [0.365, 0.14], [0.3, 0.15]], 0, 0, 0, '#fff1d8', { seg: 14 });
            b.rock(0.1, 0, 0.43, 0, '#fff1d8', { bump: 0.14 });
        }, { rx: TILT });
    },
    straw(b) {
        b.group(0, 0.1, -0.02, () => {
            b.lathe('strawbrim', [[0, 0], [0.56, -0.01], [0.6, 0.02], [0.56, 0.045], [0.3, 0.05], [0, 0.05]], 0, 0, 0, '#f3d27a', { seg: 16 });
            b.cyl(0.3, 0.325, 0.09, 0, 0.045, 0, '#d8483f', { seg: 14 });
            b.lathe('strawtop', [[0, 0], [0.3, 0], [0.285, 0.1], [0.2, 0.15], [0, 0.16]], 0, 0.135, 0, '#f8dd90', { seg: 14 });
            b.ring(0.42, 0.45, 0, 0.055, 0, '#dcb55a');
        }, { rx: TILT * 0.75 });
    },
    bucket(b) {
        b.group(0, 0.06, -0.01, () => {
            b.lathe('bucket', [[0.28, -0.05], [0.5, -0.09], [0.51, -0.05], [0.34, 0.08], [0.29, 0.29], [0.22, 0.32], [0, 0.33]], 0, 0, 0, '#5a8fd6', { seg: 14 });
            b.lathe('bucketband', [[0.3, 0.07], [0.352, 0.07], [0.334, 0.14], [0.3, 0.14]], 0, 0, 0, '#ffe9a8', { seg: 14 });
        }, { rx: TILT * 0.85 });
    },
    beret(b) {
        b.group(0, 0.05, -0.02, () => {
            b.lathe('beretband', [[0.25, 0.03], [0.335, 0.03], [0.34, 0.1], [0.25, 0.1]], 0, 0, 0, '#6e1d3c', { seg: 14 });
            b.ball(0.42, 0.06, 0.16, -0.02, '#a32c55', { sy: 0.38, seg: 12, rz: -0.14 });
            b.cyl(0.018, 0.022, 0.09, 0.09, 0.3, -0.02, '#6e1d3c', { rz: -0.3 });
        }, { rx: TILT });
    },
    viking(b) {
        b.group(0, 0.04, -0.01, () => {
            dome(b, 0.36, 82, '#aab6c2');
            b.lathe('vikrim', [[0.3, 0.01], [0.385, 0.01], [0.385, 0.09], [0.3, 0.09]], 0, 0, 0, '#e7b53c', { seg: 14 });
            b.box(0.07, 0.03, 0.62, 0, 0.345, 0, '#e7b53c');
            for (const s of [-1, 1]) {
                b.cyl(0.085, 0.1, 0.07, s * 0.36, 0.13, 0, '#e7b53c', { rz: -s * Math.PI / 2.4 });
                b.group(s * 0.4, 0.17, 0, () => {
                    b.cyl(0.065, 0.082, 0.16, 0, 0, 0, '#fff6df', { rz: 0, seg: 8 });
                    b.group(0, 0.15, 0, () => b.cone(0.065, 0.24, 0, 0, 0, '#fff6df', { seg: 8 }), { rz: s * 0.75 });
                }, { rz: -s * 1.05 });
            }
        }, { rx: TILT * 0.85 });
    },
    sombrero(b) {
        b.group(0, 0.1, -0.03, () => {
            b.lathe('sombrim', [[0, 0], [0.45, -0.02], [0.68, 0.06], [0.72, 0.16], [0.68, 0.16], [0.62, 0.09], [0.4, 0.04], [0, 0.05]], 0, 0, 0, '#ef7d32', { seg: 18 });
            b.lathe('somrand', [[0.67, 0.14], [0.735, 0.14], [0.735, 0.19], [0.67, 0.19]], 0, 0, 0, '#ffe07a', { seg: 18 });
            b.ring(0.45, 0.52, 0, 0.068, 0, '#2fb89a');
            b.cyl(0.27, 0.32, 0.12, 0, 0.03, 0, '#2fb89a', { seg: 12 });
            b.cyl(0.21, 0.27, 0.12, 0, 0.15, 0, '#ffe07a', { seg: 12 });
            b.lathe('somtop', [[0, 0], [0.21, 0], [0.15, 0.15], [0.07, 0.2], [0, 0.2]], 0, 0.27, 0, '#e2503f', { seg: 12 });
            for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2; b.ball(0.035, Math.sin(a) * 0.735, 0.13, Math.cos(a) * 0.735, '#ffffff', { seg: 6 }); }
        }, { rx: TILT * 0.6, s: 0.88 });
    },
    crown(b) {
        dome(b, 0.332, 88, '#3a2a24', { rx: -0.5, y: 0.01, z: -0.02 });
        b.group(0, 0.1, -0.01, () => {
            b.lathe('crown', [[0.27, 0], [0.35, 0], [0.37, 0.1], [0.3, 0.1]], 0, 0, 0, '#ffc93a', { seg: 14 });
            for (let i = 0; i < 9; i++) {
                const a = (i / 9) * Math.PI * 2, big = i % 3 === 0;
                b.group(Math.sin(a) * 0.345, 0.08, Math.cos(a) * 0.345, () => {
                    b.plate('crownleaf', [[0, 0], [0.09, 0.12], [0, 0.32], [-0.09, 0.12]], 0.05, 0, 0, 0, big ? '#ffd95c' : '#49cf5f', { sy: big ? 1.2 : 0.95 });
                }, { ry: a, rx: 0.2 });
                if (big) b.rock(0.055, Math.sin(a) * 0.375, 0.05, Math.cos(a) * 0.375, '#ef4a6a', { det: 0, bump: 0 });
            }
        }, { rx: TILT * 0.75 });
    },

    // ---------- Kleidung ----------
    shirt(b) {
        torso(b, '#f4f3ee');
        b.torus(0.125, 0.022, 0, 0.485, 0, '#d5d3ca', { rx: Math.PI / 2 });
        leaf(b, 0.13, 0, 0.23, 0.222, LEAF, { rx: -0.12 });
    },
    stripes(b) {
        torso(b, '#f7f3e8');
        for (const [y0, y1] of [[0.1, 0.165], [0.22, 0.285], [0.34, 0.4]]) torso(b, '#2f4f9e', 0.007, y0, y1);
        b.torus(0.12, 0.028, 0, 0.485, 0, '#2f4f9e', { rx: Math.PI / 2 });
    },
    dungaree(b) {
        torso(b, '#ffcf45');
        torso(b, '#3f76c9', 0.012, 0.05, 0.26);
        b.box(0.24, 0.17, 0.05, 0, 0.23, 0.195, '#3f76c9', { rx: -0.2, r: 0.015 });
        b.box(0.12, 0.07, 0.03, 0, 0.255, 0.222, '#2d5aa3', { rx: -0.2 });
        for (const s of [-1, 1]) {
            b.rod([s * 0.1, 0.38, 0.185], [s * 0.115, 0.5, 0.04], 0.026, '#3f76c9');
            b.rod([s * 0.115, 0.5, 0.04], [s * 0.09, 0.26, -0.225], 0.026, '#3f76c9');
            b.ball(0.028, s * 0.1, 0.385, 0.195, '#ffd95c', { seg: 6 });
        }
    },
    raincoat(b) {
        b.lathe('coat', [[0, 0.07], [0.27, 0.07], [0.275, 0.1], [0.215, 0.36], [0.17, 0.46], [0.11, 0.51], [0, 0.51]], 0, 0, 0, '#ffd22e', { seg: 14, smooth: true });
        b.torus(0.155, 0.05, 0, 0.455, -0.02, '#f0b400', { rx: Math.PI / 2 + 0.25 });
        b.box(0.05, 0.36, 0.02, 0, 0.09, 0.243, '#f0b400', { rx: -0.2 });
        for (const y of [0.15, 0.25, 0.35]) b.ball(0.024, 0.055, y, 0.283 - y * 0.17, '#fff7d8', { seg: 6 });
        for (const s of [-1, 1]) b.box(0.1, 0.035, 0.03, s * 0.15, 0.17, 0.19, '#f0b400', { ry: s * 0.6 });
    },
    hawaii(b) {
        torso(b, '#f7f3e8');
        b.lathe('hawaii', [[0, 0.07], [0.235, 0.09], [0.242, 0.2], [0.218, 0.34], [0.175, 0.455], [0, 0.46]], 0, 0, 0, '#19b5b0', { seg: 14, smooth: true });
        b.plate('vneck', [[-0.1, 0.2], [0, 0], [0.1, 0.2]], 0.02, 0, 0.29, 0.21, '#e9b98a', { rx: -0.42 });
        for (const s of [-1, 1]) b.box(0.13, 0.05, 0.07, s * 0.1, 0.44, 0.1, '#0f918d', { rz: s * 0.6, ry: s * 0.4 });
        const flower = (a, y, c) => b.group(Math.sin(a) * 0.236, y, Math.cos(a) * 0.236, () => {
            for (let i = 0; i < 5; i++) b.disc(0.026, Math.sin(i * 1.257) * 0.034, Math.cos(i * 1.257) * 0.034, 0.008, c, { rx: 0, seg: 6 });
            b.disc(0.018, 0, 0, 0.014, '#ffe07a', { rx: 0, seg: 6 });
        }, { ry: a });
        [[-0.65, 0.17, '#ff6f91'], [0.6, 0.23, '#ffffff'], [0.05, 0.14, '#ffb03a'], [1.6, 0.15, '#ff6f91'], [-1.5, 0.25, '#ffb03a'], [2.6, 0.22, '#ffffff'], [-2.5, 0.16, '#ff6f91'], [-0.85, 0.3, '#ffffff']].forEach((f) => flower(...f));
    },
    track(b) {
        torso(b, '#7a3fd0');
        torso(b, '#5a2aa6', 0.006, 0.05, 0.15);
        b.torus(0.125, 0.036, 0, 0.485, 0, '#5a2aa6', { rx: Math.PI / 2 });
        b.box(0.022, 0.3, 0.02, 0, 0.16, 0.215, '#ffffff', { rx: -0.14 });
        for (const s of [-1, 1]) for (const k of [0, 1]) b.rod([s * (0.232 - k * 0.008), 0.1, 0.02 + k * 0.05], [s * (0.17 - k * 0.01), 0.45, 0.02 + k * 0.04], 0.013, '#ffffff');
        b.box(0.3, 0.05, 0.03, 0, 0.29, 0.195, '#ffb03a', { rx: -0.15 });
    },
    suit(b) {
        torso(b, '#f0b52b');
        b.plate('vest', [[-0.09, 0.27], [0, 0], [0.09, 0.27]], 0.03, 0, 0.21, 0.205, '#ffffff', { rx: -0.25 });
        for (const s of [-1, 1]) b.plate('lapel', [[0, 0], [0.1, 0.13], [0.08, 0.18], [0.12, 0.19], [0.09, 0.28], [0.045, 0.27]], 0.03, 0, 0.21, 0.222, '#ffdc6b', { rx: -0.25, sx: s });
        for (const s of [-1, 1]) b.plate('bow', [[0, 0.015], [0.075, 0.045], [0.075, -0.045], [0, -0.015]], 0.04, 0, 0.44, 0.17, '#20242c', { sx: s });
        for (const y of [0.13, 0.18]) b.ball(0.02, 0, y, 0.236, '#fff3c4', { seg: 6 });
    },
    space(b) {
        torso(b, '#f2f5f9', 0.02);
        torso(b, '#ff8a3a', 0.028, 0.1, 0.15);
        b.torus(0.17, 0.045, 0, 0.47, 0, '#8fa3b8', { rx: Math.PI / 2 });
        b.box(0.2, 0.14, 0.05, 0, 0.23, 0.212, '#5f7387', { rx: -0.13, r: 0.015 });
        b.box(0.045, 0.035, 0.03, -0.05, 0.3, 0.232, '#49e07a'); b.box(0.045, 0.035, 0.03, 0.03, 0.3, 0.232, '#ff5a5a');
        b.box(0.12, 0.03, 0.03, 0, 0.25, 0.24, '#bfe6ff');
        b.box(0.3, 0.34, 0.14, 0, 0.13, -0.25, '#c9d3de', { r: 0.03 });
        for (const s of [-1, 1]) b.cyl(0.04, 0.04, 0.3, s * 0.09, 0.17, -0.33, '#ff8a3a');
    },

    // ---------- Werkzeug ----------
    shears(b) {
        for (const s of [-1, 1]) {
            b.torus(0.065, 0.024, s * 0.07, -0.03, s * 0.012, '#e8574c', { seg: 10 });
            b.rod([s * 0.045, 0.02, s * 0.012], [0, 0.13, s * 0.012], 0.022, '#e8574c');
            b.plate('blade', [[-0.03, 0], [0.035, 0], [0.03, 0.2], [0, 0.33], [-0.03, 0.2]], 0.02, 0, 0.11, s * 0.012, '#cfd8e0', { rz: s * 0.2 });
        }
        b.ball(0.028, 0, 0.13, 0.02, '#7d8893', { seg: 6 });
    },
    can(b) {
        b.group(0, 0.02, 0.08, () => {
            b.cyl(0.125, 0.15, 0.24, 0, -0.08, 0, '#3fa7e0', { seg: 10 });
            b.disc(0.1, 0, 0.162, 0, '#24709b');
            b.rod([0, -0.02, 0.13], [0, 0.18, 0.34], 0.03, '#3fa7e0');
            b.cyl(0.075, 0.035, 0.07, 0, 0.17, 0.35, '#2b86ba', { rx: 0.8, seg: 8 });
            b.torus(0.1, 0.022, 0, 0.17, -0.06, '#2b86ba', { ry: Math.PI / 2, arc: Math.PI, seg: 8 });
        });
    },
    trowel(b) {
        b.cyl(0.032, 0.036, 0.2, 0, -0.08, 0, '#c9803f');
        b.cyl(0.018, 0.018, 0.09, 0, 0.12, 0, '#8d99a5');
        b.plate('trowel', [[-0.085, 0], [0.085, 0], [0.085, 0.15], [0, 0.29], [-0.085, 0.15]], 0.03, 0, 0.19, 0, '#c4ced8');
        b.box(0.02, 0.18, 0.04, 0, 0.2, 0, '#a5b1bd');
    },
    spray(b) {
        b.lathe('spray', [[0, 0], [0.1, 0], [0.11, 0.05], [0.1, 0.16], [0.045, 0.23], [0, 0.23]], 0, -0.1, 0, '#4fd08a', { seg: 10 });
        b.cyl(0.104, 0.112, 0.07, 0, -0.05, 0, '#ffffff');
        b.box(0.075, 0.075, 0.19, 0, 0.14, 0.035, '#ffffff', { r: 0.015 });
        b.box(0.045, 0.045, 0.05, 0, 0.155, 0.145, '#ff7a3a');
        b.box(0.03, 0.1, 0.03, 0, 0.05, 0.085, '#ff7a3a', { rx: 0.35 });
    },
    rake(b) {
        b.cyl(0.024, 0.026, 0.62, 0, -0.22, 0, '#c9803f');
        b.box(0.32, 0.045, 0.045, 0, 0.4, 0, '#e8574c');
        for (let i = 0; i < 5; i++) b.box(0.028, 0.03, 0.15, -0.14 + i * 0.07, 0.4, 0.08, '#d6493f', { rx: 0.25 });
    },
    katana(b) {
        b.cyl(0.03, 0.03, 0.2, 0, -0.11, 0, '#2b2f3a', { seg: 8 });
        for (const y of [-0.07, -0.01, 0.05]) b.cyl(0.033, 0.033, 0.02, 0, y, 0, '#e8364f', { seg: 8 });
        b.cyl(0.075, 0.075, 0.025, 0, 0.09, 0, '#f0b52b', { seg: 8 });
        b.plate('katana', [[-0.03, 0], [0.03, 0], [0.045, 0.3], [0.085, 0.58], [0.02, 0.5], [-0.018, 0.3]], 0.022, 0, 0.11, 0, '#dfe8f0', { ry: -Math.PI / 2 });
    },
    lamp(b) {
        b.cyl(0.03, 0.034, 0.24, 0, -0.1, 0, '#2b2f3a');
        b.box(0.34, 0.09, 0.17, 0, 0.14, 0.03, '#3a4152', { r: 0.02 });
        b.box(0.29, 0.03, 0.13, 0, 0.225, 0.03, '#b26bff');
        b.box(0.29, 0.055, 0.03, 0, 0.158, 0.11, '#d9a8ff');
        for (const x of [-0.09, 0, 0.09]) b.box(0.03, 0.035, 0.135, x, 0.227, 0.03, '#f0dcff');
    },
    wand(b) {
        b.cyl(0.02, 0.028, 0.34, 0, -0.12, 0, '#7a3fd0', { seg: 8 });
        b.cyl(0.032, 0.032, 0.03, 0, 0.2, 0, '#ffd95c', { seg: 8 });
        b.plate('wandstar', star(0.17), 0.07, 0, 0.36, 0, '#ffd23a');
        b.plate('wandstar2', star(0.09), 0.09, 0, 0.36, 0, '#fff6c8');
        for (const s of [-1, 1]) b.rod([0, 0.21, 0], [s * 0.1, 0.1, -0.02], 0.014, '#49cf5f');
    },
};

// Ärmelfarbe zur Kleidung, sonst Haut
export const SLEEVE = { shirt: '#f4f3ee', stripes: '#2f4f9e', dungaree: '#ffcf45', raincoat: '#ffd22e', hawaii: '#19b5b0', track: '#7a3fd0', suit: '#f0b52b', space: '#f2f5f9' };

const cache = new Map();
export const gearModel = (id) => { if (!cache.has(id)) cache.set(id, model(GEAR[id])); return cache.get(id); };
