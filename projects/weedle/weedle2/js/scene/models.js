// 3D-Modelle für Sorten, Pflanzen, Figurenteile und Hüte.
import * as THREE from 'three';
import { Builder } from './geo.js';
import { PRODUCTS } from '../data.js';
import { mix, dark, light, INK, CREAM, AMBER, CORAL, LILAC, PETROL, GREEN } from '../art.js';

const LEAF = '#58a04f', T = Math.PI * 2;

// Blüte/Frucht einer Sorte, Fuß bei y=0, etwa 0.5 breit
export function bloomGeo(id) {
    const { color: c, shape } = PRODUCTS[id], b = new Builder();
    const sepals = (r = 0.2) => { for (let i = 0; i < 5; i++) b.leaf(r, 0.13, 0, 0.02, 0, LEAF, { rx: 1.15, ry: (i / 5) * T + 0.3 }); };
    if (shape === 'leaf') {
        for (let i = 0; i < 6; i++) b.leaf(0.4, 0.26, 0, 0, 0, i % 2 ? c : dark(c, 0.1), { rx: 0.95, ry: (i / 6) * T });
        for (let i = 0; i < 4; i++) b.leaf(0.38, 0.22, 0, 0.05, 0, light(c, 0.25), { rx: 0.42, ry: (i / 4) * T + 0.5 });
    } else if (id === 'mango') {
        b.sph(0.21, 0, 0.21, 0, '#ff8a4a', { sx: 1.1, sy: 0.98, rz: -0.35, top: '#ffb45c', ao: 0 }); b.sph(0.13, 0.12, 0.25, 0.08, '#f0634e', { ao: 0 });
        b.rod([-0.03, 0.4, 0], [-0.05, 0.47, 0], 0.018, '#8a5a3c'); b.leaf(0.24, 0.14, -0.03, 0.43, 0, LEAF, { rz: -1.2 });
    } else if (shape === 'drop') {
        b.sph(0.19, 0, 0.22, 0, c, { sy: 1.12, ao: 0.18 }); b.cone(0.075, 0.12, 0, 0.4, 0, light(c, 0.2)); b.cone(0.07, 0.09, 0, -0.04, 0, dark(c, 0.1), { rz: Math.PI });
        for (const s of [-1, 1]) b.leaf(0.24, 0.15, 0, 0.44, 0, LEAF, { rz: s * 1.15 });
    } else if (shape === 'cloud') {
        for (const [x, y, z, r] of [[-0.13, 0.14, 0.04, 0.13], [0.13, 0.14, 0.04, 0.13], [0, 0.13, 0.13, 0.13], [0, 0.14, -0.12, 0.13], [-0.07, 0.29, 0.03, 0.125], [0.08, 0.28, -0.02, 0.125], [0, 0.4, 0, 0.1]]) b.sph(r, x, y, z, c, { top: light(c, 0.3), ao: 0.1, seg: 10 });
        if (id === 'nebula') { b.tor(0.31, 0.028, 0, 0.24, 0, '#ffd98a', { rx: Math.PI / 2 - 0.35, ry: 0.25 }); for (const [x, y, z] of [[-0.1, 0.36, 0.13], [0.14, 0.22, 0.14], [0, 0.18, 0.25]]) b.ico(0.032, x, y, z, '#ffffff'); }
        else sepals(0.24);
    } else if (id === 'og') {
        sepals(0.28); b.sph(0.15, 0, 0.2, 0, dark(c, 0.15));
        for (let k = 0; k < 3; k++) for (let i = 0; i < 7 - k * 2; i++) { const n = 7 - k * 2, a = (i / n) * T + k * 0.4, t = [1.35, 0.85, 0.35][k]; b.leaf(0.27, 0.15, 0, 0.2, 0, k ? light(c, 0.16 * k) : c, { rx: t, ry: a }); }
    } else if (shape === 'cone') {
        sepals(0.26);
        [[0.2, 0.02], [0.185, 0.13], [0.15, 0.24], [0.1, 0.34]].forEach(([r, y], k) => { const n = [8, 7, 6, 4][k]; b.cyl(r * 0.7, r * 0.85, 0.14, 0, y, 0, dark(c, 0.14), { seg: 9 }); for (let i = 0; i < n; i++) { const a = ((i + (k % 2) / 2) / n) * T; b.sph(0.072, Math.sin(a) * r, y + 0.06, Math.cos(a) * r, k % 2 ? light(c, 0.2) : c, { sy: 1.25, seg: 7 }); } });
        b.sph(0.075, 0, 0.47, 0, light(c, 0.25), { sy: 1.3, seg: 8 });
    } else if (shape === 'star') {
        b.group(0, 0.2, 0, () => { for (let i = 0; i < 5; i++) b.leaf(0.33, 0.27, 0, 0, 0, i % 2 ? c : light(c, 0.12), { rz: (i / 5) * T }); b.sph(0.095, 0, 0, 0.06, '#ffd35c', { sz: 0.7, ao: 0 }); }, { rx: -0.75 });
        b.rod([0, 0, 0], [0, 0.2, 0], 0.03, LEAF); for (const s of [-1, 1]) b.leaf(0.22, 0.14, 0, 0.02, 0, LEAF, { rz: s * 1.1 });
    } else if (id === 'crystal') {
        const cr = (x, z, r, h, rz, rx) => b.group(x, 0, z, () => { b.cyl(r, r * 0.8, h * 0.7, 0, 0, 0, '#3fa6d8', { seg: 6, top: '#7fdcf5', ao: 0 }); b.cone(r, h * 0.3, 0, h * 0.7, 0, '#c4f3fc', { seg: 6, ao: 0 }); }, { rz, rx });
        cr(0, 0, 0.11, 0.55, 0, 0); cr(-0.11, 0.05, 0.08, 0.38, 0.35, 0.1); cr(0.12, 0.05, 0.08, 0.34, -0.38, 0.15); cr(0.02, 0.12, 0.065, 0.26, 0, 0.45); sepals(0.22);
    } else { // aurum: facettierter Goldklumpen
        sepals(0.26); b.ico(0.25, 0, 0.25, 0, '#f0a020', { ry: 0.3, sy: 1.05, top: '#ffdc6a', ao: 0 });
    }
    // Kristall und Gold leben von harten Kanten
    const g = b.build(); if (shape !== 'gem') return g;
    const ng = g.toNonIndexed(); ng.computeVertexNormals(); g.dispose(); return ng;
}

// Pflanze in drei Stufen, wird über Skalierung stufenlos größer
export function plantGeo(kind) {
    const b = new Builder();
    if (kind === 'sprout') { b.rod([0, 0, 0], [0, 0.14, 0], 0.024, '#79b653'); for (const s of [-1, 1]) b.leaf(0.2, 0.13, 0, 0.12, 0, '#8fce62', { rz: s * 0.95 }); return b.build(); }
    b.rod([0, 0, 0], [0, 0.42, 0], 0.035, '#5d9a45');
    for (let i = 0; i < 7; i++) b.leaf(0.43, 0.25, 0, 0.04, 0, i % 2 ? '#6dbb58' : '#58a650', { rx: 1.0, ry: (i / 7) * T });
    for (let i = 0; i < 5; i++) b.leaf(0.33, 0.21, 0, 0.2, 0, i % 2 ? '#93d770' : '#7fc964', { rx: 0.8, ry: (i / 5) * T + 0.5 });
    return b.build();
}

export function goldenGeo() {
    const b = new Builder();
    b.rod([0, 0, 0], [0, 0.55, 0], 0.045, '#4d9a4c'); for (const s of [-1, 1]) b.leaf(0.4, 0.24, 0, 0.12, 0, '#5fae52', { rz: s * 1 });
    b.group(0, 0.75, 0.05, () => {
        for (let i = 0; i < 9; i++) b.leaf(0.48, 0.3, 0, 0, 0, i % 2 ? '#ffd35c' : AMBER, { rz: (i / 9) * T, rx: 0.12 });
        b.sph(0.17, 0, 0, 0.05, '#e08a2c', { sz: 0.6, ao: 0 }); for (let i = 0; i < 6; i++) b.sph(0.03, Math.sin(i) * 0.09, Math.cos(i * 1.05) * 0.09, 0.15, '#ffe9a6', { seg: 6 });
    }, { rx: -0.7 });
    return b.build();
}

// ---------- Figuren (Grundkörper 0.74 x 0.72 x 0.6, Fuß bei y=0) ----------
export const BODY = { w: 0.74, h: 0.72, d: 0.6, r: 0.19 };
export const bodyGeo = () => new Builder().box(BODY.w, BODY.h, BODY.d, 0, 0, 0, '#ffffff', { r: BODY.r, seg: 4, ao: 0.2 }).build();
export const footGeo = () => new Builder().box(0.21, 0.13, 0.27, 0, 0, 0, '#ffffff', { r: 0.06, ao: 0 }).build();
export const eyeGeo = () => new Builder().sph(0.104, 0, 0, 0, '#ffffff', { sy: 1.2, sz: 0.3, ao: 0, seg: 14 }).sph(0.062, 0.006, -0.012, 0.022, INK, { sy: 1.15, sz: 0.3, ao: 0, seg: 10 }).sph(0.022, 0.028, 0.026, 0.041, '#ffffff', { sz: 0.3, ao: 0, seg: 6 }).build();
export const mouthGeo = () => new Builder().tor(0.055, 0.014, 0, 0.03, 0, INK, { arc: Math.PI, rz: Math.PI, seg: 8 }).build();
export const sproutGeo = () => { const b = new Builder(); b.rod([0, -0.05, -0.1], [0, 0.2, -0.1], 0.036, '#4f9a3a'); for (const s of [-1, 1]) b.leaf(0.36, 0.27, 0, 0.17, -0.1, s > 0 ? '#a5e86a' : '#c0f283', { rz: s * 0.86, rx: -0.25, ao: 0.12 }); return b.build(); };

const F = BODY.d / 2, W = BODY.w / 2, H = BODY.h;
const ring = (b, y, h, col, g = 0.03) => b.box(BODY.w + g * 2, h, BODY.d + g * 2, 0, y, 0, col, { r: Math.min(h / 2.05, 0.19), seg: 3, ao: 0 });
// Accessoires sitzen auf dem Grundkörper; "tint" = weiß, wird je Figur eingefärbt
export const ACC = {
    apron(b) { b.box(0.52, 0.4, 0.04, 0, 0.05, F + 0.005, CREAM, { r: 0.04 }); b.box(0.24, 0.13, 0.03, 0, 0.13, F + 0.03, '#e6cfa4', { r: 0.03 }); for (const s of [-1, 1]) b.box(0.06, 0.04, 0.62, s * 0.2, H - 0.025, 0, CREAM, { r: 0.015 }); },
    scarfTint(b) { ring(b, 0.4, 0.11, '#ffffff', 0.025); b.box(0.13, 0.24, 0.06, 0.2, 0.22, F + 0.05, '#efefef', { r: 0.03, rz: 0.16 }); },
    kerchiefTint(b) { ring(b, 0.41, 0.09, '#ffffff', 0.022); b.cone(0.13, 0.17, 0.17, 0.29, F + 0.045, '#f0f0f0', { seg: 4, rx: Math.PI, sz: 0.3 }); },
    glasses(b) { /* wird mit den Augen bewegt */ for (const s of [-1, 1]) b.tor(0.135, 0.02, s * 0.15, 0, 0.02, '#5b3323', { seg: 14 }); b.box(0.05, 0.025, 0.03, 0, -0.012, 0.03, '#5b3323', { r: 0 }); },
    beanieTint(b) { b.box(0.7, 0.22, 0.57, 0, H - 0.1, 0, '#ffffff', { r: 0.1, seg: 3 }); b.box(0.78, 0.11, 0.65, 0, H - 0.13, 0, '#e2dcd4', { r: 0.05 }); b.sph(0.1, 0, H + 0.17, 0, CREAM); },
    earsTint(b) { for (const s of [-1, 1]) { b.cone(0.14, 0.24, s * 0.22, H - 0.05, -0.05, '#ffffff', { seg: 4, ry: Math.PI / 4, rz: -s * 0.18, sz: 0.7 }); b.cone(0.07, 0.13, s * 0.22, H - 0.03, 0.03, '#ffc4bd', { seg: 4, ry: Math.PI / 4, rz: -s * 0.18, sz: 0.5 }); } },
    bunny(b) { for (const s of [-1, 1]) { b.sph(0.09, s * 0.16, H + 0.14, 0, '#fff6ea', { sy: 2.3, sz: 0.7, rz: -s * 0.14 }); b.sph(0.045, s * 0.16, H + 0.15, 0.045, '#ffb9b4', { sy: 2.6, sz: 0.6, rz: -s * 0.14, ao: 0 }); } },
    bowTint(b) { b.group(0.17, H + 0.05, 0.12, () => { for (const s of [-1, 1]) b.cone(0.12, 0.17, s * 0.09, -0.085, 0, '#ffffff', { seg: 8, rz: s * Math.PI / 2, sx: 1, sz: 0.55 }); b.sph(0.055, 0, 0, 0.02, '#e8e0e0'); }, { rz: -0.2, rx: -0.3 }); },
    backpackTint(b) { b.box(0.5, 0.46, 0.2, 0, 0.14, -F - 0.09, '#ffffff', { r: 0.08 }); for (const s of [-1, 1]) { b.box(0.08, 0.05, 0.6, s * 0.23, H - 0.02, 0, '#e6e0da', { r: 0.02 }); b.box(0.08, 0.32, 0.05, s * 0.23, 0.4, F, '#e6e0da', { r: 0.02 }); } },
    phones(b) { b.tor(0.38, 0.035, 0, H - 0.32, -0.13, INK, { arc: Math.PI, seg: 14 }); for (const s of [-1, 1]) b.cyl(0.12, 0.12, 0.09, s * (W + 0.03), H - 0.38, -0.08, CORAL, { rz: Math.PI / 2 }); },
    flower(b) { b.group(-0.2, H + 0.02, 0.14, () => { for (let i = 0; i < 5; i++) b.sph(0.065, Math.sin((i / 5) * T) * 0.085, Math.cos((i / 5) * T) * 0.085, 0, '#fff2f0', { sz: 0.5, ao: 0, seg: 8 }); b.sph(0.055, 0, 0, 0.03, AMBER, { ao: 0, seg: 8 }); }, { rx: -0.7 }); },
    tieTint(b) { b.box(0.7, 0.05, 0.03, 0, 0.4, F, CREAM, { r: 0.01 }); b.box(0.1, 0.27, 0.03, 0, 0.12, F + 0.03, '#ffffff', { r: 0.02 }); b.box(0.13, 0.08, 0.05, 0, 0.36, F + 0.03, '#e8e8e8', { r: 0.02 }); },
    antenna(b) { for (const s of [-1, 1]) { b.rod([s * 0.14, H - 0.02, 0], [s * 0.24, H + 0.24, 0], 0.022, '#6fae8b'); b.sph(0.065, s * 0.24, H + 0.27, 0, '#ffe08a'); } },
    lifering(b) { b.tor(0.4, 0.09, 0, 0.27, 0, '#fffaf0', { rx: Math.PI / 2, seg: 24, sy: 0.88 }); for (let i = 0; i < 4; i++) b.tor(0.4, 0.096, 0, 0.27, 0, CORAL, { rx: Math.PI / 2, rz: (i / 4) * T + 0.6, arc: 0.42, seg: 5, sy: 0.88 }); },
    sunhatTint(b) { b.group(0, H, -0.14, () => { b.cyl(0.46, 0.48, 0.05, 0, -0.04, 0, '#ffffff', { seg: 20 }); b.cyl(0.22, 0.28, 0.2, 0, 0, 0, '#f4ecdf', { seg: 16 }); b.cyl(0.285, 0.29, 0.06, 0, 0.01, 0, INK, { seg: 16 }); }, { rx: -0.28 }); },
    // VIP: Umhang mit Goldkante und Orden, sofort erkennbar
    vip(b) { ring(b, 0.03, 0.42, '#7a3b66', 0.04); ring(b, 0.02, 0.07, AMBER, 0.055); ring(b, 0.4, 0.1, '#fff4e0', 0.055); b.cyl(0.085, 0.085, 0.04, 0, 0.27, F + 0.05, AMBER, { rx: Math.PI / 2 }); b.sph(0.045, 0, 0.29, F + 0.08, '#fffaf0'); b.group(0.1, H - 0.03, -0.15, () => { b.cyl(0.27, 0.27, 0.045, 0, 0, 0, '#5b3f66', { seg: 18 }); b.cyl(0.18, 0.17, 0.27, 0, 0.02, 0, '#5b3f66', { seg: 16 }); b.cyl(0.178, 0.178, 0.07, 0, 0.05, 0, AMBER, { seg: 16 }); }, { rz: -0.16 }); },
};
export function accGeo(id) { const b = new Builder(); ACC[id](b); return b.build(); }

// ---------- Hüte: Unterkante bei y=0 (= Kopfoberseite), top = Höhe für den Spross ----------
export const HAT_TOP = { cap: 0.2, beanie: 0.3, stroh: 0.2, koch: 0.46, zylinder: 0.44, wikinger: 0.22, kapitaen: 0.24, krone: 0.02, astro: 0, pilz: 0.38 };
const HAT3D = {
    cap(b) { b.box(0.66, 0.24, 0.55, 0, -0.06, 0, PETROL, { r: 0.12, seg: 3 }); b.box(0.2, 0.245, 0.56, 0, -0.058, 0, '#f4e3bf', { r: 0.1, seg: 3 }); b.box(0.5, 0.05, 0.2, 0, -0.01, 0.34, dark(PETROL, 0.2), { r: 0.024, rx: -0.15 }); },
    beanie(b) { b.box(0.7, 0.32, 0.58, 0, -0.08, 0, LILAC, { r: 0.15, seg: 3 }); b.box(0.8, 0.13, 0.67, 0, -0.1, 0, '#8a6fc9', { r: 0.06 }); b.sph(0.12, 0, 0.28, 0, CREAM); },
    stroh(b) { b.group(0, 0.02, -0.14, () => { b.cyl(0.5, 0.53, 0.05, 0, -0.05, 0, '#e8c070', { seg: 24 }); b.cyl(0.25, 0.31, 0.24, 0, -0.02, 0, '#f2d088', { seg: 18 }); b.cyl(0.314, 0.32, 0.07, 0, 0, 0, '#4f9a52', { seg: 18 }); }, { rx: -0.28 }); },
    koch(b) { b.cyl(0.31, 0.29, 0.26, 0, -0.05, 0, '#fffaf0', { seg: 18 }); b.cyl(0.315, 0.305, 0.07, 0, -0.04, 0, CORAL, { seg: 18 }); for (let i = 0; i < 6; i++) b.sph(0.17, Math.sin((i / 6) * T) * 0.2, 0.3, Math.cos((i / 6) * T) * 0.2, '#fffaf0', { ao: 0.06 }); b.sph(0.2, 0, 0.36, 0, '#fffaf0', { ao: 0 }); },
    zylinder(b) { b.cyl(0.48, 0.48, 0.05, 0, -0.04, 0, '#4b3354', { seg: 22 }); b.cyl(0.32, 0.28, 0.46, 0, 0, 0, '#5b3f66', { seg: 20 }); b.cyl(0.293, 0.288, 0.1, 0, 0.01, 0, AMBER, { seg: 20 }); },
    wikinger(b) { b.box(0.7, 0.32, 0.58, 0, -0.08, 0, '#aebcc4', { r: 0.16, seg: 3 }); b.box(0.79, 0.1, 0.66, 0, -0.1, 0, '#b87a45', { r: 0.04 }); for (const s of [-1, 1]) { b.cone(0.1, 0.24, s * 0.46, 0, 0, CREAM, { rz: -s * 1.15 }); b.cone(0.075, 0.26, s * 0.58, 0.09, 0, '#fffaf0', { rz: -s * 0.1 }); } for (const x of [-0.24, 0, 0.24]) b.sph(0.035, x, -0.05, 0.34, '#ffe1a0', { seg: 7 }); },
    kapitaen(b) { b.cyl(0.42, 0.33, 0.13, 0, 0.09, 0, '#fffaf0', { seg: 22 }); b.cyl(0.33, 0.33, 0.13, 0, -0.03, 0, '#2c4a6e', { seg: 22 }); b.cyl(0.32, 0.34, 0.04, 0, -0.04, 0.14, INK, { seg: 18, rx: 0.12 }); b.sph(0.065, 0, 0.05, 0.33, AMBER); },
    krone(b) { b.geo(new THREE.CylinderGeometry(0.31, 0.27, 0.16, 20, 1, true), 0, 0.04, 0, AMBER); b.cyl(0.28, 0.28, 0.05, 0, -0.04, 0, '#e39a2a', { seg: 20 }); for (let i = 0; i < 7; i++) { const a = (i / 7) * T; b.cone(0.1, 0.2, Math.sin(a) * 0.29, 0.1, Math.cos(a) * 0.29, AMBER, { seg: 6, rx: Math.cos(a) * 0.15, rz: -Math.sin(a) * 0.15 }); b.sph(0.042, Math.sin(a) * 0.325, 0.31, Math.cos(a) * 0.325, i % 2 ? CORAL : '#fff0c2', { seg: 8 }); } },
    astro(b) { b.tor(0.4, 0.06, 0, -0.5, 0, '#f3efe6', { rx: Math.PI / 2, sy: 0.86, seg: 24 }); b.box(0.86, 0.36, 0.26, 0, -0.28, -0.24, '#f3efe6', { r: 0.12, seg: 3 }); b.box(0.86, 0.14, 0.72, 0, -0.03, 0, '#f3efe6', { r: 0.065, seg: 3 }); for (const s of [-1, 1]) b.cyl(0.13, 0.13, 0.1, s * 0.44, -0.27, 0, CORAL, { rz: Math.PI / 2 }); b.rod([0.25, 0.08, -0.1], [0.33, 0.34, -0.12], 0.02, '#aebcc4'); b.sph(0.055, 0.33, 0.36, -0.12, AMBER); },
    pilz(b) { b.group(0, 0.01, -0.13, () => { b.cyl(0.22, 0.25, 0.14, 0, -0.05, 0, '#f3dfbd', { seg: 14 }); b.cyl(0.28, 0.49, 0.16, 0, 0.06, 0, '#c67f35', { seg: 18 }); b.sph(0.3, 0, 0.21, 0, '#d9964a', { sy: 0.55 }); b.sph(0.1, 0.06, 0.36, 0, '#e2a55c', { sy: 0.7 }); }, { rx: -0.24 }); },
};
export function hatGeo(id) { const b = new Builder(); (HAT3D[id] || HAT3D.stroh)(b); return b.build(); }
