// Requisiten. Jede Funktion bekommt den Kontext k = {L: Licht-Mesh, G: Leucht-Mesh, A: Glas, D: Bilder, S: Kontaktschatten, atlas}
import * as THREE from 'three';
import { mix, dark, light, INK, CREAM, TERRA, WOOD, SAGE, PETROL, GREEN, AMBER, CORAL, LILAC } from '../art.js';
const T = Math.PI * 2;
const WEDGE = new THREE.ConeGeometry(1, 0.42, 2, 1, true, 0, Math.PI / 4).translate(0, 0.14, 0); // ein Achtel Schirm
export const rnd = (s) => { let a = s * 9301 + 49297; return () => ((a = (a * 16807 + 11) % 2147483647) / 2147483647); };
const pick = (r, a) => a[Math.floor(r() * a.length) % a.length];
export const shadow = (k, x, z, rx, rz, y = 0.012, a = 1) => k.S.quad(rx * 2, rz * 2, x, y, z, [0, 0, 1, 1], { rx: -Math.PI / 2 });

// ---------- Drinnen ----------
export function jar(b, x, y, z, col, s = 1) { b.cyl(0.085 * s, 0.085 * s, 0.17 * s, x, y, z, light(col, 0.15), { seg: 9 }); b.cyl(0.09 * s, 0.09 * s, 0.05 * s, x, y + 0.17 * s, z, '#7a5238', { seg: 9 }); b.box(0.09 * s, 0.07 * s, 0.02, x, y + 0.045 * s, z + 0.085 * s, CREAM, { r: 0 }); }
export function shelf(k, x, y, z, w, rows, r, { col = WOOD, items = ['jar', 'pot', 'book', 'box'], colors = [CORAL, PETROL, AMBER, LILAC, SAGE, '#e79ab0'], back = null, dep = 0.32 } = {}) {
    const b = k.L, gap = 0.44;
    if (back) b.box(w, rows * gap + 0.08, 0.04, x, y - 0.02, z + 0.02, back, { r: 0.01 });
    for (const s of [-1, 1]) b.box(0.06, rows * gap + 0.08, dep, x + (s * w) / 2, y - 0.02, z + dep / 2, dark(col, 0.12), { r: 0.02 });
    for (let j = 0; j < rows; j++) {
        const yy = y + j * gap; b.box(w, 0.055, dep, x, yy, z + dep / 2, col, { r: 0.018 });
        for (let q = x - w / 2 + 0.17; q < x + w / 2 - 0.1;) {
            const t = pick(r, items), c = pick(r, colors), zz = z + dep * 0.52, yt = yy + 0.055;
            if (t === 'jar') { jar(b, q, yt, zz, c); q += 0.23; }
            else if (t === 'pot') { pot(k, q, yt, zz, 0.42, pick(r, [TERRA, CREAM, PETROL]), Math.floor(r() * 3)); q += 0.28; }
            else if (t === 'book') { for (let i = 0; i < 3; i++) { const h = 0.2 + r() * 0.1; b.box(0.055, h, 0.18, q - 0.05 + i * 0.062, yt, zz, pick(r, colors), { r: 0.01, rz: i === 2 ? -0.12 : 0 }); } q += 0.25; }
            else if (t === 'can') { b.cyl(0.062, 0.062, 0.2, q, yt, zz, c, { seg: 8 }); b.cyl(0.063, 0.063, 0.06, q, yt + 0.07, zz, CREAM, { seg: 8 }); q += 0.145; }
            else if (t === 'gap') q += 0.2;
            else { const s = 0.17 + r() * 0.1; b.box(s, s * 0.9, 0.2, q, yt, zz, c, { r: 0.02 }); b.box(s * 0.3, s * 0.91, 0.202, q, yt, zz, light(c, 0.5), { r: 0 }); q += 0.29; }
        }
    }
}
export function pot(k, x, y, z, s, col = TERRA, kind = 0) {
    const b = k.L; b.group(x, y, z, () => {
        b.cyl(0.24, 0.17, 0.3, 0, 0, 0, col); b.cyl(0.27, 0.26, 0.08, 0, 0.25, 0, light(col, 0.12)); b.cyl(0.22, 0.22, 0.02, 0, 0.325, 0, '#5b3b33', { ao: 0 });
        if (kind === 0) for (let i = 0; i < 9; i++) b.leaf(0.52 - (i % 3) * 0.08, 0.2, 0, 0.3, 0, i % 2 ? '#5fae52' : '#4a9552', { rx: 0.25 + (i % 3) * 0.33, ry: (i / 9) * T * 2 });
        else if (kind === 1) { b.sph(0.2, 0, 0.48, 0, '#6fae5a', { sy: 1.25 }); b.sph(0.1, 0.18, 0.55, 0, '#6fae5a', { sy: 1.3 }); b.sph(0.05, 0, 0.74, 0, '#f59bb0', { seg: 6 }); }
        else if (kind === 2) for (let i = 0; i < 7; i++) b.leaf(0.68, 0.13, 0, 0.3, 0, i % 2 ? '#7cb86a' : '#a9cf7a', { rx: 0.12 + (i % 2) * 0.26, ry: (i / 7) * T });
        else { b.sph(0.26, 0, 0.5, 0, '#5a9f55', { det: 1 }); for (let i = 0; i < 7; i++) b.sph(0.06, Math.sin(i * 2.4) * 0.21, 0.52 + (i % 3) * 0.08, Math.cos(i * 2.4) * 0.21, i % 2 ? CORAL : '#ffd9c4', { seg: 6 }); }
    }, { s }); if (s > 0.6) shadow(k, x, z, 0.42 * s, 0.38 * s, y + 0.012);
}
export function poster(k, x, y, z, w, h, draw, ry = 0) { k.D.quad(w, h, x, y, z + 0.012, k.atlas.add(w, h, draw), { ry }); }
// Bilderrahmen mit Icon auf farbigem Papier
export function iconPoster(k, x, y, z, s, icon, paper, frame = null) {
    if (frame) k.L.box(s + 0.12, s * 1.25 + 0.12, 0.05, x, y - s * 0.625 - 0.06, z + 0.02, frame, { r: 0.02 });
    poster(k, x, y, z + (frame ? 0.045 : 0.008), s, s * 1.25, (c, w, h) => { c.fillStyle = paper; c.fillRect(0, 0, w, h); c.fillStyle = 'rgba(255,255,255,.25)'; c.beginPath(); c.arc(w / 2, h * 0.44, w * 0.42, 0, 7); c.fill(); c.save(); c.translate(w * 0.14, h * 0.13); k.icon(c, icon, w * 0.72); c.restore(); c.fillStyle = INK; c.globalAlpha = 0.6; c.fillRect(w * 0.2, h * 0.82, w * 0.6, h * 0.035); c.fillRect(w * 0.3, h * 0.89, w * 0.4, h * 0.035); });
}
export function sign(k, x, y, z, w, h, text, bg, fg, { font = 800, rx = 0, border = null } = {}) {
    k.D.quad(w, h, x, y, z, k.atlas.add(w, h, (c, W, H) => {
        if (bg) { c.fillStyle = bg; c.beginPath(); c.roundRect(2, 2, W - 4, H - 4, H * 0.16); c.fill(); if (border) { c.strokeStyle = border; c.lineWidth = H * 0.06; c.beginPath(); c.roundRect(H * 0.09, H * 0.09, W - H * 0.18, H * 0.82, H * 0.1); c.stroke(); } }
        c.fillStyle = fg; c.textAlign = 'center'; c.textBaseline = 'middle'; let s = H * 0.6; do { c.font = `${font} ${s}px Sora, "Trebuchet MS", sans-serif`; s *= 0.93; } while (c.measureText(text).width > W * 0.86); c.fillText(text, W / 2, H * 0.54);
    }), { rx });
}
export function wallClock(k, x, y, z, col = TERRA) { k.L.cyl(0.26, 0.26, 0.07, x, y, z + 0.03, col, { rx: Math.PI / 2, seg: 20, ao: 0 }); k.L.cyl(0.21, 0.21, 0.02, x, y, z + 0.075, CREAM, { rx: Math.PI / 2, seg: 20, ao: 0 }); k.L.box(0.025, 0.14, 0.01, x, y + 0.035, z + 0.1, INK, { r: 0 }); k.L.box(0.025, 0.11, 0.01, x + 0.04, y + 0.03, z + 0.1, INK, { r: 0, rz: -1.2 }); }
export function windowPane(k, x, y, z, w, h, { frame = CREAM, pane = '#bfe6ee', cross = true } = {}) {
    k.L.box(w + 0.16, h + 0.16, 0.08, x, y - 0.08, z + 0.03, frame, { r: 0.03 }); k.G.box(w, h, 0.03, x, y, z + 0.07, pane, { r: 0, ao: 0, top: light(pane, 0.35) });
    k.G.group(x - w * 0.22, y + h * 0.5, z + 0.09, () => k.G.box(0.07, h * 0.7, 0.004, 0, -h * 0.35, 0, light(pane, 0.6), { r: 0, ao: 0 }), { rz: -0.35 });
    if (cross) { k.L.box(0.05, h, 0.05, x, y, z + 0.085, frame, { r: 0 }); k.L.box(w, 0.05, 0.05, x, y + h / 2, z + 0.085, frame, { r: 0 }); }
    k.L.box(w + 0.26, 0.06, 0.18, x, y - 0.12, z + 0.09, light(frame, 0.2), { r: 0.02 });
}
export function wallLamp(k, x, y, z, col = PETROL, glow = '#ffe3a1') { k.L.rod([x, y + 0.1, z], [x, y + 0.12, z + 0.26], 0.025, dark(col)); k.L.cyl(0.06, 0.19, 0.16, x, y - 0.02, z + 0.28, col, { seg: 14 }); k.G.sph(0.09, x, y - 0.03, z + 0.28, glow, { ao: 0 }); }
export function toolboard(k, x, y, z, w = 1.7) {
    const b = k.L; b.box(w, 0.86, 0.06, x, y, z + 0.03, '#d9b98a', { r: 0.03 });
    const X = x - w / 2; b.box(0.06, 0.5, 0.05, X + 0.25, y + 0.14, z + 0.09, WOOD, { r: 0.02 }); b.box(0.28, 0.13, 0.08, X + 0.25, y + 0.58, z + 0.09, '#8797a0', { r: 0.03 });
    b.box(0.09, 0.26, 0.05, X + 0.62, y + 0.1, z + 0.09, CORAL, { r: 0.03 }); b.box(0.04, 0.34, 0.03, X + 0.62, y + 0.36, z + 0.09, '#9aa9b1', { r: 0.01 });
    b.tor(0.1, 0.03, X + 0.97, y + 0.6, z + 0.09, '#8797a0', { arc: 4.6, rz: 2.4, seg: 12 }); b.box(0.07, 0.4, 0.04, X + 0.97, y + 0.12, z + 0.09, '#8797a0', { r: 0.015 });
    b.group(X + 1.35, y + 0.42, z + 0.09, () => { b.box(0.4, 0.2, 0.025, 0.05, -0.14, 0, '#b4c0c6', { r: 0.02 }); b.box(0.15, 0.24, 0.05, -0.17, -0.16, 0, WOOD, { r: 0.03 }); }, { rz: 0.5 });
}
export function crate(k, x, z, s = 0.6, col = WOOD, fill = null, y = 0, ry = 0) {
    const b = k.L; b.group(x, y, z, () => { b.box(s * 0.92, s * 0.62, s * 0.92, 0, 0, 0, dark(col, 0.18), { r: 0.01 }); for (let i = 0; i < 3; i++) { const yy = i * s * 0.22; b.box(s, s * 0.17, 0.045, 0, yy, s * 0.46, col, { r: 0.012 }); b.box(s, s * 0.17, 0.045, 0, yy, -s * 0.46, col, { r: 0.012 }); for (const q of [-1, 1]) b.box(0.045, s * 0.17, s, q * s * 0.48, yy, 0, light(col, 0.08), { r: 0.012 }); }
        b.box(s * 0.86, 0.02, s * 0.86, 0, s * 0.6, 0, '#4d332e', { r: 0 }); if (fill) for (let i = 0; i < 9; i++) b.sph(s * 0.155, ((i % 3) - 1) * s * 0.27, s * 0.65, (Math.floor(i / 3) - 1) * s * 0.27, i % 2 ? fill : light(fill, 0.15), { seg: 8 }); }, { ry }); if (!y) shadow(k, x, z, s * 0.75, s * 0.72);
}
export function sack(k, x, z, col = '#d8b98c', s = 1, ry = 0, mark = SAGE) { const b = k.L; b.group(x, 0, z, () => { b.box(0.52, 0.58, 0.36, 0, 0, 0, col, { r: 0.15, seg: 3, ao: 0.2 }); b.box(0.4, 0.1, 0.24, 0, 0.53, 0, dark(col, 0.08), { r: 0.045 }); b.box(0.26, 0.22, 0.02, 0, 0.16, 0.18, mark, { r: 0.01 }); }, { s, ry }); shadow(k, x, z, 0.42 * s, 0.34 * s); }
export function barrel(k, x, z, col = PETROL, s = 1, water = false) { const b = k.L; b.group(x, 0, z, () => { b.cyl(0.3, 0.3, 0.76, 0, 0, 0, col, { seg: 16 }); for (const y of [0.08, 0.36, 0.64]) b.cyl(0.32, 0.32, 0.06, 0, y, 0, dark(col, 0.15), { seg: 16 }); b.cyl(0.27, 0.27, 0.02, 0, 0.755, 0, water ? '#7cc6d6' : light(col, 0.12), { seg: 16 }); }, { s }); shadow(k, x, z, 0.46 * s, 0.42 * s); }
export function can(k, x, z, col = CORAL, ry = 0, y = 0) { const b = k.L; b.group(x, y, z, () => { b.cyl(0.15, 0.18, 0.27, 0, 0, 0, col); b.cyl(0.13, 0.13, 0.02, 0, 0.265, 0, dark(col, 0.4)); b.rod([0.14, 0.07, 0], [0.38, 0.32, 0], 0.03, dark(col, 0.1)); b.cyl(0.07, 0.03, 0.06, 0.4, 0.3, 0, light(col, 0.2), { rz: -0.8 }); b.tor(0.13, 0.02, -0.06, 0.27, 0, dark(col, 0.1), { arc: Math.PI, seg: 10 }); }, { ry }); if (!y) shadow(k, x, z, 0.3, 0.26); }
export function radio(k, x, y, z, col = CORAL) { const b = k.L; b.box(0.5, 0.3, 0.18, x, y, z, col, { r: 0.06, seg: 3 }); b.cyl(0.085, 0.085, 0.02, x - 0.12, y + 0.13, z + 0.095, CREAM, { rx: Math.PI / 2, ao: 0 }); b.cyl(0.05, 0.05, 0.03, x - 0.12, y + 0.13, z + 0.1, INK, { rx: Math.PI / 2, ao: 0 }); b.box(0.16, 0.08, 0.02, x + 0.11, y + 0.15, z + 0.09, AMBER, { r: 0 }); b.rod([x + 0.2, y + 0.28, z], [x + 0.32, y + 0.62, z], 0.012, '#8797a0'); }
export function rug(k, x, z, w, d, cols, round = false) { const r = Math.min(w, d); k.D.quad(w, d, x, 0.014, z, k.atlas.add(w, d, (c, W, H) => { c.beginPath(); if (round) c.ellipse(W / 2, H / 2, W / 2 - 1, H / 2 - 1, 0, 0, 7); else c.roundRect(1, 1, W - 2, H - 2, 8); c.clip(); const n = cols.length; cols.forEach((q, i) => { c.fillStyle = q; const t = (i / n) * Math.min(W, H) * 0.5; c.beginPath(); if (round) c.ellipse(W / 2, H / 2, W / 2 - t, H / 2 - t, 0, 0, 7); else c.roundRect(t, t, W - 2 * t, H - 2 * t, 6); c.fill(); }); }), { rx: -Math.PI / 2 }); }
export function ladder(k, x, z, h = 1.9, col = WOOD) { const b = k.L; for (const s of [-1, 1]) b.rod([x + s * 0.2, 0, z + 0.5], [x + s * 0.16, h, z + 0.06], 0.035, col); for (let i = 1; i < 6; i++) { const t = i / 6; b.rod([x - 0.19, h * t, z + 0.5 - 0.44 * t], [x + 0.19, h * t, z + 0.5 - 0.44 * t], 0.025, light(col, 0.15)); } }
export function bike(k, x, z, col = CORAL, ry = 0, y = 0) {
    const b = k.L; b.group(x, y, z, () => { for (const s of [-1, 1]) { b.tor(0.3, 0.035, s * 0.46, 0.33, 0, INK, { seg: 20 }); b.tor(0.26, 0.012, s * 0.46, 0.33, 0, '#c4ced3', { seg: 16 }); b.cyl(0.04, 0.04, 0.09, s * 0.46, 0.285, 0, '#c4ced3', { seg: 8 }); for (let i = 0; i < 3; i++) b.group(s * 0.46, 0.33, 0, () => b.rod([0, -0.26, 0], [0, 0.26, 0], 0.007, '#c4ced3', { seg: 4 }), { rz: (i * Math.PI) / 3 }); }
        const R = (p, q) => b.rod([...p, 0], [...q, 0], 0.03, col); R([-0.46, 0.33], [-0.16, 0.7]); R([-0.46, 0.33], [-0.02, 0.3]); R([-0.02, 0.3], [-0.18, 0.78]); R([-0.02, 0.3], [0.34, 0.68]); R([-0.16, 0.7], [0.34, 0.7]); R([0.34, 0.86], [0.46, 0.33]); b.box(0.25, 0.06, 0.13, -0.2, 0.78, 0, INK, { r: 0.028 }); b.rod([0.34, 0.86, -0.2], [0.34, 0.86, 0.2], 0.022, INK); b.box(0.24, 0.17, 0.28, 0.53, 0.68, 0, '#d9b07a', { r: 0.04 }); }, { ry }); shadow(k, x, z, 0.85, 0.3);
}
export function fridge(k, x, z, w, r, { col = PETROL, h = 1.85 } = {}) { // Getränkekühlschrank
    const b = k.L; b.box(w, h, 0.62, x, 0, z + 0.33, col, { r: 0.06 }); k.G.box(w - 0.18, h - 0.5, 0.02, x, 0.2, z + 0.64, '#e8f6ee', { r: 0, ao: 0 });
    for (let j = 0; j < 3; j++) { const y = 0.22 + j * 0.44; b.box(w - 0.18, 0.03, 0.08, x, y, z + 0.67, '#c9d6d8', { r: 0 }); for (let q = x - w / 2 + 0.18; q < x + w / 2 - 0.12; q += 0.145) { const c = pick(r, [CORAL, AMBER, LILAC, '#58b7a6', '#e79ab0', '#6fa9d8']); b.cyl(0.05, 0.055, 0.2, q, y + 0.03, z + 0.7, c, { seg: 7 }); b.cyl(0.025, 0.035, 0.09, q, y + 0.23, z + 0.7, light(c, 0.35), { seg: 6 }); } }
    k.G.box(w - 0.2, 0.2, 0.03, x, h - 0.25, z + 0.65, '#ffd98a', { r: 0, ao: 0 }); b.box(0.05, 0.6, 0.06, x + w / 2 - 0.06, 0.65, z + 0.68, CREAM, { r: 0.02 }); shadow(k, x, z + 0.4, w * 0.62, 0.55);
}
export function hose(k, x, y, z, col = '#5b9f62') { for (let i = 0; i < 3; i++) k.L.tor(0.2 + i * 0.03, 0.028, x, y, z + 0.05 + i * 0.03, i % 2 ? light(col, 0.15) : col); k.L.box(0.14, 0.1, 0.1, x, y - 0.05, z + 0.05, '#8797a0', { r: 0.02 }); }
export function pennants(k, x0, x1, y, z, cols, sag = 0.28) { const n = Math.round((x1 - x0) / 0.42); let p = null; for (let i = 0; i <= n; i++) { const t = i / n, q = [x0 + (x1 - x0) * t, y - Math.sin(t * Math.PI) * sag, z]; if (p) { k.L.rod(p, q, 0.012, CREAM, { seg: 4 }); k.L.cone(0.15, 0.24, (p[0] + q[0]) / 2, (p[1] + q[1]) / 2 - 0.25, z, cols[i % cols.length], { seg: 3, rx: Math.PI, sz: 0.12, ao: 0 }); } p = q; } }
export function bulbs(k, x0, x1, y, z, sag = 0.35, z1 = z) { const n = Math.round(Math.hypot(x1 - x0, z1 - z) / 0.5); let p = null; for (let i = 0; i <= n; i++) { const t = i / n, q = [x0 + (x1 - x0) * t, y - Math.sin(t * Math.PI) * sag, z + (z1 - z) * t]; if (p) k.L.rod(p, q, 0.012, INK, { seg: 4 }); k.G.sph(0.06, q[0], q[1] - 0.06, q[2], i % 3 ? '#ffe3a1' : '#ffc46b', { ao: 0, seg: 7 }); p = q; } }

// ---------- Draußen ----------
export function tree(k, x, z, s = 1, cols = ['#6fae5a', '#86c26a', '#5c9c52'], y = 0) { const b = k.L; b.group(x, y, z, () => { b.cyl(0.11, 0.17, 0.95, 0, 0, 0, '#8a5f43', { seg: 8 }); b.sph(0.62, 0, 1.35, 0, cols[0], { ao: 0.3 }); b.sph(0.46, 0.38, 1.2, 0.18, cols[1], { ao: 0.3 }); b.sph(0.44, -0.4, 1.25, 0.1, cols[2], { ao: 0.3 }); b.sph(0.42, 0.05, 1.78, 0.02, cols[1], { ao: 0.2 }); }, { s }); shadow(k, x, z, 0.85 * s, 0.75 * s, y + 0.012); }
export function bush(k, x, z, s = 1, col = '#74b35e', flower = null, y = 0) { const b = k.L; b.group(x, y, z, () => { b.sph(0.36, 0, 0.24, 0, col, { ao: 0.3, sy: 0.9 }); b.sph(0.27, 0.32, 0.18, 0.06, light(col, 0.12), { ao: 0.3 }); b.sph(0.26, -0.32, 0.18, 0.04, dark(col, 0.08), { ao: 0.3 }); if (flower) for (let i = 0; i < 6; i++) b.sph(0.06, Math.sin(i * 2.1) * 0.34, 0.36 + (i % 3) * 0.07, 0.12 + Math.cos(i * 2.1) * 0.15, flower, { seg: 6, ao: 0 }); }, { s }); shadow(k, x, z, 0.65 * s, 0.45 * s, y + 0.012); }
export function hedge(k, x0, x1, z, h = 0.6, col = '#69a85a') { for (let x = x0; x < x1; x += 0.8) k.L.box(0.86, h, 0.6, x + 0.4, 0, z, Math.round(x * 5) % 2 ? col : light(col, 0.06), { r: 0.16, seg: 2, ao: 0.3 }); }
export function fence(k, x0, x1, z, col = CREAM, h = 0.62) { for (let x = x0; x <= x1; x += 0.3) k.L.box(0.16, h, 0.06, x, 0, z, col, { r: 0.028 }); for (const y of [0.16, 0.4]) k.L.box(x1 - x0, 0.08, 0.05, (x0 + x1) / 2, y, z - 0.05, dark(col, 0.1), { r: 0.01 }); }
export function lampPost(k, x, z, col = INK, h = 2.3, glow = '#ffe3a1') { const b = k.L; b.cyl(0.13, 0.16, 0.14, x, 0, z, col, { seg: 10 }); b.cyl(0.045, 0.06, h, x, 0, z, col, { seg: 8 }); b.cyl(0.08, 0.26, 0.14, x, h + 0.1, z, col, { seg: 12 }); k.G.sph(0.15, x, h + 0.08, z, glow, { ao: 0 }); shadow(k, x, z, 0.3, 0.26); }
export function bench(k, x, z, col = WOOD, ry = 0, y = 0) { const b = k.L; b.group(x, y, z, () => { for (const s of [-1, 1]) b.box(0.08, 0.36, 0.44, s * 0.6, 0, 0, INK, { r: 0.02 }); for (let i = 0; i < 3; i++) b.box(1.5, 0.06, 0.14, 0, 0.36, -0.15 + i * 0.16, col, { r: 0.02 }); for (let i = 0; i < 2; i++) b.box(1.5, 0.13, 0.05, 0, 0.52 + i * 0.18, -0.25, light(col, 0.1), { r: 0.02, rx: -0.15 }); }, { ry }); shadow(k, x, z, 0.95, 0.42, y + 0.012); }
export function car(k, x, z, col, { ry = 0, van = false, y = 0 } = {}) {
    const b = k.L; b.group(x, y, z, () => { for (const s of [-1, 1]) for (const q of [-1, 1]) { b.cyl(0.25, 0.25, 0.18, s * 0.72, 0.16, q * 0.5, INK, { rx: Math.PI / 2, ao: 0 }); b.cyl(0.12, 0.12, 0.2, s * 0.72, 0.15, q * 0.5, '#d8dfe2', { rx: Math.PI / 2, ao: 0, seg: 8 }); }
        b.box(2.35, 0.5, 1.15, 0, 0.2, 0, col, { r: 0.17, seg: 3 });
        if (van) { b.box(1.9, 0.85, 1.12, -0.2, 0.55, 0, col, { r: 0.16, seg: 3 }); b.box(0.5, 0.4, 1.14, 0.38, 0.86, 0, '#cfe9ec', { r: 0.05 }); b.box(0.9, 0.4, 1.13, -0.45, 0.86, 0, light(col, 0.35), { r: 0.05 }); }
        else { b.box(1.35, 0.5, 1.0, -0.12, 0.6, 0, light(col, 0.12), { r: 0.17, seg: 3 }); b.box(1.12, 0.3, 1.02, -0.12, 0.7, 0, '#bfe0e6', { r: 0.06 }); b.box(0.09, 0.4, 1.04, -0.12, 0.66, 0, light(col, 0.12), { r: 0.02 }); }
        for (const q of [-1, 1]) { k.G.group(x, y, z, () => k.G.box(0.06, 0.14, 0.2, 1.16, 0.4, q * 0.38, '#fff2c4', { r: 0.02, ao: 0 }), { ry }); b.box(0.05, 0.12, 0.2, -1.17, 0.42, q * 0.38, CORAL, { r: 0.02 }); } }, { ry }); shadow(k, x, z, ry ? 0.95 : 1.5, ry ? 1.5 : 0.85, y + 0.012);
}
export function bin(k, x, z, col = SAGE) { const b = k.L; b.box(0.5, 0.72, 0.5, x, 0.06, z, col, { r: 0.06 }); b.box(0.56, 0.1, 0.56, x, 0.78, z, dark(col, 0.12), { r: 0.04, rx: -0.05 }); shadow(k, x, z, 0.44, 0.4); }
export function mailbox(k, x, z, col = AMBER) { k.L.box(0.09, 0.7, 0.09, x, 0, z, WOOD, { r: 0.02 }); k.L.box(0.34, 0.28, 0.5, x, 0.7, z, col, { r: 0.12, seg: 3 }); k.L.box(0.03, 0.2, 0.05, x + 0.18, 0.85, z, CORAL, { r: 0 }); shadow(k, x, z, 0.3, 0.3); }
export function rock(k, x, z, s, col, y = 0) { k.L.ico(s, x, y + s * 0.35, z, col, { det: 1, sy: 0.7, ry: x * 3, ao: 0.3 }); shadow(k, x, z, s * 1.4, s * 1.1, y + 0.012); }
// Hausblock mit Fensterreihen an der Front
export function house(k, x, z, w, d, h, col, r, { y = 0, lit = 0.4, roof = null, win = '#cfe6e6', winLit = '#ffd98a', ww = 0.42, wh = 0.55, gapX = 0.9, gapY = 1.05, deco = 1 } = {}) {
    const b = k.L; b.box(w, h, d, x, y, z, col, { r: 0.05, ao: 0.1 }); b.box(w + 0.16, 0.16, d + 0.16, x, y + h, z, roof || dark(col, 0.18), { r: 0.04 }); b.box(w - 0.2, 0.05, d - 0.2, x, y + h + 0.14, z, light(roof || col, 0.12), { r: 0 });
    if (deco) { // Dachaufbauten: Kamine, Luken, Lüfter, Pflanzkübel
        const Y = y + h + 0.17; for (const s of [-1, 1]) { b.box(w + 0.16, 0.2, 0.14, x, Y - 0.02, z + s * d / 2, light(col, 0.22), { r: 0 }); b.box(0.14, 0.2, d + 0.16, x + s * w / 2, Y - 0.02, z, light(col, 0.22), { r: 0 }); }
        for (let i = 0, n = Math.max(2, Math.round(w * d * 0.16)); i < n; i++) { const px = x - w * 0.38 + ((i + 0.5) / n) * w * 0.8, pz = z + (r() - 0.5) * d * 0.55, t = Math.floor(r() * 5);
            if (t === 0) chimney(k, px, pz, Y, 0.55 + r() * 0.3, mix(col, '#8d4a3c', 0.5)); else if (t === 1) { b.box(0.9, 0.16, 0.7, px, Y, pz, CREAM, { r: 0.03 }); b.box(0.74, 0.05, 0.54, px, Y + 0.14, pz, '#9fd0dc', { r: 0 }); b.box(0.04, 0.06, 0.54, px, Y + 0.15, pz, CREAM, { r: 0 }); }
            else if (t === 2) ac(k, px, pz, Y, mix('#dfe3dc', col, 0.25)); else if (t === 3) { b.box(1.3, 0.24, 0.5, px, Y, pz, WOOD, { r: 0.04 }); for (let j = 0; j < 4; j++) b.sph(0.2, px - 0.45 + j * 0.3, Y + 0.32, pz, j % 2 ? '#7fb868' : '#97c97a', { seg: 7 }); } else { b.cyl(0.16, 0.16, 0.5, px, Y, pz, '#c9c3bd', { seg: 9 }); b.cyl(0.27, 0.27, 0.12, px, Y + 0.5, pz, '#e6e0d6', { seg: 9 }); } }
    }
    const n = Math.floor((w - 0.4) / gapX), m = Math.floor((h - 0.4) / gapY);
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const on = r() < lit; (on ? k.G : b).box(ww, wh, 0.05, x + (i - (n - 1) / 2) * gapX, y + h - 0.95 - j * gapY, z + d / 2 + 0.02, on ? winLit : win, { r: 0, ao: 0 }); b.box(ww + 0.14, 0.06, 0.12, x + (i - (n - 1) / 2) * gapX, y + h - 1.02 - j * gapY, z + d / 2 + 0.04, light(col, 0.35), { r: 0 }); }
}
export function gable(k, x, z, w, d, h, col, roof, y = 0) { const b = k.L; b.box(w, h, d, x, y, z, col, { r: 0.04 }); for (const s of [-1, 1]) b.group(x, y + h + d * 0.2, z + s * d * 0.27, () => b.box(w + 0.4, 0.14, d * 0.68, 0, 0, 0, s > 0 ? roof : dark(roof, 0.15), { r: 0.04 }), { rx: s * 0.62 }); b.box(w + 0.44, 0.14, 0.2, x, y + h + d * 0.38, z, light(roof, 0.15), { r: 0.05 }); }
export function deckchair(k, x, z, col, ry = 0) { const b = k.L; b.group(x, 0, z, () => { b.box(0.55, 0.06, 0.95, 0, 0.26, 0.15, col, { r: 0.02 }); b.box(0.55, 0.06, 0.7, 0, 0.42, -0.5, col, { r: 0.02, rx: 0.75 }); for (const s of [-1, 1]) for (const q of [-0.25, 0.5]) b.box(0.05, 0.28, 0.05, s * 0.24, 0, q, WOOD, { r: 0 }); b.box(0.4, 0.09, 0.18, 0, 0.6, -0.62, CREAM, { r: 0.04, rx: 0.75 }); }, { ry }); shadow(k, x, z, 0.5, 0.85); }
export function parasol(k, x, z, a, c, s = 1) { const b = k.L; b.cyl(0.035, 0.035, 1.7, x, 0, z, WOOD, { seg: 7 }); for (let i = 0; i < 8; i++) b.geo(WEDGE, x, 1.5 * s, z, i % 2 ? a : c, { ry: (i * Math.PI) / 4, sx: 1.05 * s, sy: s, sz: 1.05 * s }); b.sph(0.07, x, 1.86 * s, z, a); shadow(k, x, z, 0.9 * s, 0.7 * s); }
export function lifebuoy(k, x, y, z, R = 0.3) { const b = k.L; b.tor(R, 0.09, x, y, z + 0.08, '#fffaf0', { seg: 24 }); for (let i = 0; i < 4; i++) b.tor(R, 0.096, x, y, z + 0.08, CORAL, { rz: (i / 4) * T + 0.5, arc: 0.55, seg: 6 }); }
export function railing(k, x0, x1, z, y = 0, col = '#fffaf0', h = 0.75) { const b = k.L; for (let x = x0; x <= x1 + 0.01; x += (x1 - x0) / Math.max(1, Math.round((x1 - x0) / 1.1))) b.cyl(0.04, 0.045, h, x, y, z, col, { seg: 7 }); b.rod([x0, y + h, z], [x1, y + h, z], 0.05, WOOD); for (const q of [0.25, 0.5]) b.rod([x0, y + h * q * 1.3, z], [x1, y + h * q * 1.3, z], 0.018, col, { seg: 5 }); }
export function ac(k, x, z, y = 0, col = '#dfe3dc') { const b = k.L; b.box(1, 0.66, 0.8, x, y, z, col, { r: 0.06 }); b.cyl(0.29, 0.29, 0.05, x, y + 0.65, z, dark(col, 0.3), { seg: 18 }); for (let i = 0; i < 3; i++) b.box(0.5, 0.03, 0.07, x, y + 0.69, z, '#f5f3ea', { r: 0, ry: (i * Math.PI) / 3 }); for (let i = 0; i < 4; i++) b.box(0.7, 0.04, 0.02, x, y + 0.13 + i * 0.11, z + 0.41, dark(col, 0.18), { r: 0 }); }
export function chimney(k, x, z, y = 0, h = 1.1, col = '#b9694c') { const b = k.L; b.box(0.62, h, 0.5, x, y, z, col, { r: 0.03 }); for (let j = 0; j < 3; j++) b.box(0.635, 0.03, 0.515, x, y + 0.25 + j * 0.26, z, light(col, 0.2), { r: 0 }); b.box(0.74, 0.12, 0.62, x, y + h, z, dark(col, 0.12), { r: 0.03 }); for (const s of [-1, 1]) b.cyl(0.1, 0.12, 0.24, x + s * 0.15, y + h + 0.1, z, TERRA, { seg: 10 }); }
export function waterTower(k, x, z, y = 0) { const b = k.L; for (const s of [-1, 1]) for (const q of [-1, 1]) b.rod([x + s * 0.55, y, z + q * 0.5], [x + s * 0.42, y + 1.1, z + q * 0.4], 0.055, '#6d4a3a'); b.cyl(0.75, 0.78, 1.25, x, y + 1.1, z, '#b57a50', { seg: 18 }); for (const h of [1.2, 1.7, 2.2]) b.cyl(0.79, 0.79, 0.06, x, y + h, z, '#6d4a3a', { seg: 18 }); b.cone(0.95, 0.6, x, y + 2.35, z, '#6b5470', { seg: 18 }); }
