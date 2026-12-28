// Acht Ladenwelten: Raum, Einrichtung und Umgebung. Bewegliches liefert mover-Einträge zurück.
import * as Q from './props.js';
import { mix, dark, light, INK, CREAM, TERRA, WOOD, SAGE, PETROL, GREEN, AMBER, CORAL, LILAC } from '../art.js';
const { rnd } = Q, WT = 0.22;

// ---------- gemeinsame Teile ----------
function checker(k, w, h, a, b, { y = 0.004, j = 0, s = 1, x0 = 0, z0 = 0, r = null } = {}) {
    for (let i = 0; i < w / s; i++) for (let q = 0; q < h / s; q++) { let c = (i + q) % 2 ? a : b; if (r) c = mix(c, r() < 0.5 ? '#ffffff' : INK, r() * j); k.L.rect(x0 + i * s, z0 + q * s, Math.min(x0 + w, x0 + (i + 1) * s), Math.min(z0 + h, z0 + (q + 1) * s), y, c); }
}
function planks(k, x0, z0, x1, z1, col, r, { d = 0.5, y = 0.004, gap = 0.025, v = 0.09, len = 3.2 } = {}) {
    k.L.rect(x0, z0, x1, z1, y - 0.003, dark(col, 0.28));
    for (let z = z0, n = 0; z < z1 - 0.01; z += d, n++) for (let x = x0 - ((n * 1.37) % len); x < x1; x += len) { const a = Math.max(x, x0), b = Math.min(x + len, x1); if (b - a > 0.05) k.L.rect(a + gap / 2, z + gap / 2, b - gap / 2, Math.min(z + d, z1) - gap / 2, y, mix(col, r() < 0.5 ? '#fff0d8' : '#6a3f3a', r() * v)); }
}
function walls(k, { back, side = back, wain = null, wainH = 0.7, skirt = null, cap = null, H = 2.1, low = 0.85, left = true, right = true, upTo = k.h }) {
    const { L, w } = k; cap = cap || light(back, 0.35);
    L.box(w + WT * 2, H, WT, w / 2, 0, -WT / 2, back, { r: 0, ao: 0.1 });
    if (wain) { L.box(w, wainH, 0.05, w / 2, 0, 0.02, wain, { r: 0, ao: 0.15 }); L.box(w, 0.06, 0.09, w / 2, wainH, 0.04, light(wain, 0.3), { r: 0.02 }); }
    if (skirt) L.box(w, 0.13, 0.07, w / 2, 0, 0.035, skirt, { r: 0.01 });
    L.box(w + WT * 2 + 0.08, 0.1, WT + 0.08, w / 2, H, -WT / 2, cap, { r: 0.03 });
    for (const [on, x] of [[left, -WT / 2], [right, w + WT / 2]]) if (on) { L.box(WT, low, upTo, x, 0, upTo / 2, side, { r: 0, ao: 0.1 }); L.box(WT + 0.08, 0.09, upTo + 0.04, x, low, upTo / 2, cap, { r: 0.03 }); L.box(WT + 0.14, low + 0.2, WT + 0.14, x, 0, upTo, cap, { r: 0.04 }); }
}
// Tresen mit Schild vorn, Kasse und Ablage
function counter(k, { base, top, trim, sign: [txt, bg, fg], style = 'plank' }) {
    const { L, w, cy, loc } = k, z = cy + 0.5, H = 0.72;
    L.box(w - 0.1, H, 0.66, w / 2, 0, z, base, { r: 0.05, ao: 0.2 });
    if (style === 'plank') for (let x = 0.45; x < w - 0.3; x += 0.45) L.box(0.03, H - 0.16, 0.02, x, 0.08, z + 0.33, dark(base, 0.22), { r: 0 });
    if (style === 'panel') for (let i = 0; i < 6; i++) L.box(1.2, H - 0.24, 0.05, 0.85 + i * 1.46, 0.12, z + 0.325, light(base, 0.14), { r: 0.02 });
    if (style === 'tile') for (let i = 0; i < 18; i++) for (let j = 0; j < 2; j++) L.box(0.45, 0.24, 0.03, 0.47 + i * 0.474, 0.1 + j * 0.27, z + 0.33, (i + j) % 2 ? light(base, 0.35) : base, { r: 0.01 });
    if (style === 'rib') for (let x = 0.25; x < w - 0.1; x += 0.24) L.cyl(0.07, 0.07, H - 0.12, x, 0.05, z + 0.31, light(base, 0.1), { seg: 7 });
    L.box(w - 0.02, 0.1, 0.84, w / 2, H, z, top, { r: 0.045 }); L.box(w - 0.08, 0.07, 0.7, w / 2, 0, z, trim, { r: 0.01 });
    // Ladenschild auf der Rückwand
    const sy = k.signY ?? 2.12, sw = 3.7; L.box(sw + 0.16, 0.72, 0.14, w / 2, sy, 0.02, trim, { r: 0.07 }); Q.sign(k, w / 2, sy + 0.36, 0.1, sw, 0.6, txt, bg, fg, { border: 'rgba(58,36,64,.18)' }); for (const s of [-1, 1]) { L.box(0.1, 0.2, 0.1, w / 2 + s * 1.5, sy - 0.1, -0.05, trim, { r: 0.02 }); k.G.sph(0.075, w / 2 + s * (sw / 2 - 0.02), sy + 0.74, 0.04, '#ffe3a1', { ao: 0, seg: 8 }); }
    // Matten an den Bedienplätzen
    for (const x of loc.counterSlots) k.D.quad(0.86, 0.6, x + 0.5, 0.013, cy + 1.5, k.atlas.add(0.86, 0.6, (c, W, H2) => { c.fillStyle = mix(trim, '#ffffff', 0.35); c.globalAlpha = 0.34; c.beginPath(); c.roundRect(2, 2, W - 4, H2 - 4, 14); c.fill(); c.globalAlpha = 0.6; c.fillStyle = CREAM; for (const s of [-1, 1]) { c.beginPath(); c.ellipse(W / 2 + s * W * 0.13, H2 * 0.5, W * 0.075, H2 * 0.2, 0, 0, 7); c.fill(); } }, 'mat' + trim), { rx: -Math.PI / 2 });
    // Kasse und Kleinkram auf freien Spalten
    const y = H + 0.1, frei = [...Array(w).keys()].filter((x) => !loc.counterSlots.includes(x) && !(loc.roles === 'split' && Math.abs(x - loc.shelfX) < 1));
    const kx = (frei.at(-1) ?? 7.5) + 0.5;
    L.box(0.5, 0.16, 0.42, kx, y, z, INK, { r: 0.04 }); L.box(0.46, 0.2, 0.2, kx, y + 0.12, z - 0.1, PETROL, { r: 0.04, rx: -0.35 }); k.G.box(0.3, 0.09, 0.02, kx, y + 0.22, z + 0.01, '#bff0d0', { r: 0, ao: 0, rx: -0.35 }); L.box(0.36, 0.05, 0.16, kx, y + 0.13, z + 0.1, CREAM, { r: 0.01 });
    if (frei.length > 1) { const jx = frei[0] + 0.5; L.cyl(0.13, 0.12, 0.24, jx, y, z, '#d6ebe2', { seg: 12 }); L.cyl(0.1, 0.1, 0.12, jx, y + 0.135, z, AMBER, { seg: 12 }); }
    if (frei.length > 2) Q.pot(k, frei[1] + 0.5, y, z, 0.5, CREAM, 3);
    if (loc.roles === 'split') { const sx = loc.shelfX + 0.5; L.box(1.02, 0.05, 0.72, sx, y, z, light(WOOD, 0.35), { r: 0.02 }); for (const s of [-1, 1]) L.box(0.05, 0.13, 0.72, sx + s * 0.5, y, z, WOOD, { r: 0.015 }); L.box(1.02, 0.13, 0.05, sx, y, z - 0.35, WOOD, { r: 0.015 }); }
    k.S.quad(w + 0.5, 1.5, w / 2, 0.012, z + 0.05, [0.3, 0, 0.7, 1], { rx: -Math.PI / 2 });
}
// Eingang vorn: Schwelle, Matte und Pfosten, die Kante bleibt offen
function entrance(k, { sill, mat, matText = 'HOLA', post = null, plants = true }) {
    const { L, w, h } = k; L.box(w + WT * 2, 0.05, 0.3, w / 2, -0.02, h + 0.06, sill, { r: 0.02 });
    k.D.quad(2.3, 0.72, w / 2, 0.018, h - 0.5, k.atlas.add(2.3, 0.72, (c, W, H) => { c.fillStyle = mat; c.beginPath(); c.roundRect(2, 2, W - 4, H - 4, 12); c.fill(); c.strokeStyle = 'rgba(255,244,224,.55)'; c.lineWidth = 5; c.beginPath(); c.roundRect(12, 12, W - 24, H - 24, 7); c.stroke(); c.fillStyle = CREAM; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `800 ${H * 0.42}px Sora, "Trebuchet MS", sans-serif`; c.fillText(matText, W / 2, H * 0.54); }), { rx: -Math.PI / 2 });
    if (plants) for (const s of [0, 1]) Q.pot(k, s ? w + 0.75 : -0.75, 0, h + 0.15, 1.15, post || TERRA, s ? 3 : 0);
}
// Straße vor dem Laden
function street(k, { walk = '#e6d6c3', edge = '#c9b6a4', road = '#8b8291', dash = '#e9dcc8', far = '#d9c9b8', beyond = far, z = k.h, depth = 1.9, roadW = 3.4 }) {
    const { L } = k, X0 = -24, X1 = 33, a = z, b = z + depth, c = b + roadW;
    L.rect(X0, a - 0.02, X1, b, -0.012, walk); for (let x = X0; x < X1; x += 1.1) L.rect(x, a, x + 0.03, b, -0.009, edge); L.rect(X0, a + depth * 0.5, X1, a + depth * 0.5 + 0.03, -0.009, edge);
    L.box(X1 - X0, 0.12, 0.16, (X0 + X1) / 2, -0.13, b + 0.06, light(edge, 0.25), { r: 0 }); L.rect(X0, b, X1, c, -0.12, road);
    for (let x = X0; x < X1; x += 1.7) L.rect(x, (b + c) / 2 - 0.045, x + 0.85, (b + c) / 2 + 0.045, -0.115, dash);
    L.box(X1 - X0, 0.12, 0.16, (X0 + X1) / 2, -0.13, c + 0.04, light(edge, 0.25), { r: 0 }); L.rect(X0, c, X1, c + 1.6, -0.012, far); for (let x = X0; x < X1; x += 1.1) L.rect(x, c, x + 0.03, c + 1.6, -0.009, edge);
    L.rect(-40, c + 1.6, 50, 60, -0.02, beyond);
    return { road: (b + c) / 2, far: c + 1.6 };
}
const ground = (k, col, z0 = -30, z1 = k.h, y = -0.03) => k.L.rect(-40, z0, 50, z1, y, col);
function tufts(k, r, n, cols, avoid) { for (let i = 0; i < n; i++) { const x = -14 + r() * 37, z = -9 + r() * 38; if (avoid(x, z)) continue; for (let j = 0; j < 3; j++) k.L.leaf(0.2 + r() * 0.1, 0.09, x + j * 0.07, -0.03, z, cols[(i + j) % cols.length], { rz: (j - 1) * 0.5 }); } }
// Fahrzeuge auf der Straße; Runde = sehr breite Strecke
const drive = (build, z, speed, x0, y = 0) => ({ build, update: (m, t) => { const span = 70; m.position.set(((((x0 + t * speed) % span) + span) % span) - 30, y + Math.sin(t * 9 + x0) * 0.012, z); } });

// ---------- Themen ----------
export const THEMES = {
    // 1 Garage, Vormittag
    garage: {
        bg: '#b9d08a', sun: ['#fff1d6', 2.5, [-7, 12, 5]], hemi: ['#fdf6ea', '#c9a98c', 1.75], bed: [WOOD, '#e2b27c'], walkers: 5,
        build(k) {
            const r = rnd(3), { L, w, h, cy } = k;
            ground(k, '#a9c97c'); for (let i = 0; i < 26; i++) L.disc(0.8 + r() * 1.6, -14 + r() * 36, -0.026, -9 + r() * 8, r() < 0.5 ? '#b4d186' : '#9dc072', { sy: 0.6 });
            checker(k, w, h, '#e2d3c0', '#dccab6', { s: 1.5, j: 0.03, r }); L.rect(0.04, cy + 1, w - 0.04, h, 0.006, '#e9dcc9');
            for (const [x, z, s] of [[5.6, 5.4, 0.5], [6.1, 5.7, 0.2], [2.2, 5.1, 0.24]]) L.disc(s, x, 0.007, z, '#cdb8a4', { sy: 0.7 });
            walls(k, { back: '#f3dfbf', side: '#e9cfa9', wain: '#7fae9c', cap: '#fff4e0' });
            Q.toolboard(k, 2.05, 1.0, 0.03, 1.8); Q.windowPane(k, 4.35, 1.02, 0, 1.15, 0.74); Q.shelf(k, 6.75, 0.86, 0.02, 1.7, 2, r, { col: WOOD }); Q.wallClock(k, 5.45, 1.62, 0.02, CORAL); Q.iconPoster(k, 8.35, 1.42, 0.02, 0.56, 'nando', '#f7c9a3', '#8a5f43'); Q.wallLamp(k, 0.6, 1.62, 0, CORAL); Q.hose(k, 0.42, 0.5, 0.04);
            // Werkbank
            L.box(1.5, 0.08, 0.5, 1.85, 0.55, 0.33, '#b87f52', { r: 0.02 }); for (const x of [1.2, 2.5]) L.box(0.09, 0.55, 0.4, x, 0, 0.33, dark(WOOD, 0.2), { r: 0.01 }); Q.radio(k, 2.2, 0.63, 0.33); Q.can(k, 1.45, 0.35, PETROL, 0, 0.63); Q.shadow(k, 1.85, 0.4, 1, 0.45);
            for (let i = 0; i < 3; i++) L.tor(0.27, 0.11, 3.55, 0.12 + i * 0.2, 0.42, i % 2 ? '#544659' : INK, { rx: Math.PI / 2, seg: 18 }); Q.shadow(k, 3.55, 0.45, 0.5, 0.4);
            Q.crate(k, 5.1, 0.45, 0.6, WOOD, AMBER); Q.crate(k, 5.75, 0.42, 0.52, '#b87a4c', GREEN, 0, 0.12); Q.barrel(k, 8.45, 0.5, PETROL, 0.95); Q.ladder(k, 7.6, 0.02, 1.7);
            Q.rug(k, 4.5, 4.75, 3.2, 1.9, [CORAL, '#ffd9a8', TERRA, '#f3b27c'], true);
            Q.bike(k, 0.5, 5.4, CORAL, Math.PI / 2 - 0.12); Q.sack(k, 8.45, 5.55, '#d8b98c', 0.95, -0.3, GREEN); Q.sack(k, 8.35, 6.15, '#e6cda3', 0.8, 0.2, AMBER);
            Q.pot(k, 0.5, 0, 8.6, 1, TERRA, 2); Q.crate(k, 8.45, 8.7, 0.62, WOOD, '#e79ab0', 0, 0.1);
            counter(k, { base: '#c98f5e', top: '#eac495', trim: '#8a5a3c', sign: ['NANDOS GARAGE', '#fff4e0', INK] }); entrance(k, { sill: '#c9b39b', mat: '#5d8f72' });
            // Garagentor, halb offen über dem Eingang: Schienen und Rolle an der Seite
            for (const x of [-0.42, w + 0.42]) { L.box(0.24, 1.3, 0.24, x, 0, h - 0.2, '#e9cfa9', { r: 0.03 }); L.box(0.34, 0.1, 0.34, x, 1.3, h - 0.2, CREAM, { r: 0.03 }); Q.wallLamp(k, x, 0.95, h - 0.1, CORAL); }
            // Garten, Haus, Zaun
            Q.gable(k, -5.2, 0.8, 6.6, 5, 2.4, '#f0d9b8', '#c96f52'); for (const x of [-7, -5.2, -3.4]) { L.box(0.95, 1, 0.08, x, 0.85, 3.32, CREAM, { r: 0.02 }); k.G.box(0.75, 0.8, 0.04, x, 0.95, 3.37, '#c5e4e8', { r: 0, ao: 0 }); } L.box(6, 0.4, 0.4, -5.2, 0, 3.6, '#74b35e', { r: 0.15 });
            Q.hedge(k, -14, -0.6, -5.4); Q.hedge(k, 0, 23, -4.2); Q.tree(k, 1.4, -2.3, 1.1); Q.tree(k, 6.6, -2.5, 0.95, ['#86b95c', '#9cca6b', '#76a952']); Q.tree(k, 11.9, 0.6, 1.35); Q.tree(k, 19.2, 4.5, 1.2, ['#e29a5a', '#efb06a', '#d2854b']); Q.tree(k, -10.5, 5, 1.3); Q.bush(k, 3.9, -1.7, 1, '#74b35e', '#ffd9e2'); Q.bush(k, 9.6, -2, 1.1);
            Q.fence(k, 10.9, 24, h - 0.9); Q.fence(k, -14, -3.4, h - 0.9); Q.bush(k, 11.7, h - 2, 1, '#7ab765', CORAL); Q.bush(k, 14, h - 1.7, 1.1, '#6aa858', AMBER); Q.bush(k, -4.2, h - 1.8, 1, '#74b35e', LILAC); Q.mailbox(k, 11.1, h - 0.25); Q.bin(k, -2.1, h - 1.3, '#6d9fa3'); Q.bin(k, -2.8, h - 1.4, SAGE);
            L.rect(10, -4, 10.9, h, -0.02, '#d8c8b2'); tufts(k, r, 70, ['#8fb866', '#c2da92'], (x, z) => (x > -9 && x < 10.8 && z > -1.5) || z > h - 0.6);
            const s = street(k, {}); Q.car(k, -7.2, s.road - 0.85, '#6fa9b5'); Q.lampPost(k, 13.2, h + 0.25, '#5b4a62'); Q.lampPost(k, -5.8, h + 0.25, '#5b4a62');
            for (let q = 0; q < 3; q++) { L.box(4.2, 0.24, 0.8, 15.2, -0.03, 1.6 + q * 1.6, WOOD, { r: 0.05 }); L.box(4, 0.05, 0.62, 15.2, 0.2, 1.6 + q * 1.6, '#6d483f', { r: 0 }); for (let i = 0; i < 6; i++) { const x = 13.6 + i * 0.64, z = 1.6 + q * 1.6; if (q === 1) { L.sph(0.21, x, 0.34, z, '#9ccf7e', { sy: 0.8 }); L.sph(0.13, x, 0.44, z, '#c8e8a8', { seg: 8 }); } else { for (let j = 0; j < 4; j++) L.leaf(0.42, 0.16, x, 0.22, z, j % 2 ? '#5fae52' : '#7cbc62', { rx: 0.6, ry: j * 1.6 }); if (q) L.sph(0.11, x + 0.08, 0.42, z + 0.12, CORAL, { seg: 8 }); } } }
            L.box(1.9, 0.1, 0.9, 13.9, 0.62, 7.4, '#e2b27c', { r: 0.03 }); for (const q of [-1, 1]) { L.box(1.9, 0.08, 0.32, 13.9, 0.34, 7.4 + q * 0.85, WOOD, { r: 0.03 }); L.box(0.1, 0.62, 1.5, 13.9 + q * 0.65, 0, 7.4, dark(WOOD, 0.2), { r: 0.02 }); } Q.shadow(k, 13.9, 7.5, 1.3, 1.2); Q.pot(k, 13.9, 0.72, 7.4, 0.55, CREAM, 3); Q.bush(k, 17.5, 7, 1.2, '#6aa858', '#ffd9e2'); Q.can(k, 12.7, 3.2, AMBER, 0.4);
            for (let i = 0; i < 50; i++) { const x = r() < 0.5 ? -9 + r() * 7.5 : 11.3 + r() * 12, z = 5.6 + r() * 4; L.sph(0.055, x, 0.06, z, ['#fff6ea', '#ffd98a', '#ffb9c4'][i % 3], { seg: 5, ao: 0 }); }
            // Park gegenüber
            L.rect(-24, s.far, 33, s.far + 20, -0.01, '#a4c878'); for (let i = 0; i < 8; i++) Q.tree(k, -12 + i * 4.6, s.far + 1.6 + (i % 2) * 1.2, 1 + (i % 3) * 0.14, i % 3 === 1 ? ['#e29a5a', '#efb06a', '#d2854b'] : undefined); Q.bench(k, 3.8, s.far + 0.55); Q.bush(k, 6.1, s.far + 0.6, 1, '#74b35e', CORAL);
            return [drive((b) => Q.car({ ...k, L: b, G: b, S: Q0 }, 0, 0, CORAL), s.road + 0.75, 1.6, 8, -0.1)];
        },
    },
    // 2 Hinterhof, Mittag
    hof: {
        bg: '#cdb39a', sun: ['#fff6e2', 2.75, [-5, 14, 4]], hemi: ['#fdf4e6', '#c98f78', 1.65], bed: ['#c9714e', '#e39a74'], walkers: 5,
        build(k) {
            const r = rnd(5), { L, w, h, cy } = k;
            ground(k, '#d9c2a6'); L.rect(0, 0, w, h, 0.002, '#c9b092');
            for (let z = 0, q = 0; z < h; z += 0.5, q++) for (let x = q % 2 ? -0.4 : 0; x < w; x += 0.8) { const a = Math.max(0, x), b = Math.min(w, x + 0.8); if (b - a > 0.1) L.rect(a + 0.025, z + 0.025, b - 0.025, Math.min(h, z + 0.5) - 0.025, 0.006, mix('#ecd9bd', r() < 0.5 ? '#d3a98b' : '#fff6e6', r() * 0.4)); }
            // Ziegelmauer
            walls(k, { back: '#c4694c', side: '#c4694c', cap: '#f1dcc0', H: 2.25 }); for (let j = 0; j < 9; j++) for (let x = (j % 2) * 0.28; x < w; x += 0.56) { const W = Math.min(0.52, w - x); if (W > 0.1) L.box(W, 0.2, 0.03, x + W / 2, 0.06 + j * 0.24, 0.005, mix('#cf7656', r() < 0.5 ? '#a9543d' : '#e39a76', r() * 0.6), { r: 0, ao: 0 }); }
            Q.windowPane(k, 2.2, 1.0, 0.02, 0.95, 0.85, { frame: '#f6e6cb' }); Q.windowPane(k, 6.3, 1.0, 0.02, 0.95, 0.85, { frame: '#f6e6cb' }); for (const x of [2.2, 6.3]) { L.box(1.1, 0.2, 0.26, x, 0.72, 0.16, PETROL, { r: 0.04 }); for (let i = 0; i < 6; i++) L.sph(0.12, x - 0.42 + i * 0.17, 0.98, 0.18, i % 2 ? CORAL : '#ffd2c4', { seg: 7 }); }
            // Hoftür, Efeu, Wäscheleine
            L.box(1.0, 1.6, 0.08, 4.3, 0, 0.05, '#f1dcc0', { r: 0.02 }); L.box(0.8, 1.48, 0.08, 4.3, 0, 0.09, PETROL, { r: 0.02 }); L.sph(0.05, 4.58, 0.75, 0.16, AMBER); k.G.box(0.4, 0.4, 0.03, 4.3, 0.95, 0.12, '#ffe3a1', { r: 0, ao: 0 }); Q.wallLamp(k, 4.3, 1.78, 0.02, INK);
            for (let i = 0; i < 46; i++) { const x = 7.6 + r() * 1.35, y = 0.3 + r() * 1.9; if (r() < 0.35 && x < 8) continue; L.sph(0.13 + r() * 0.07, x, y, 0.1, r() < 0.5 ? '#6fae5a' : '#8cc46f', { sz: 0.5, seg: 7 }); }
            for (let i = 0; i < 16; i++) L.sph(0.12 + r() * 0.07, 0.1 + r() * 0.6, 1.2 + r() * 1.0, 0.08, r() < 0.5 ? '#6fae5a' : '#8cc46f', { sz: 0.5, seg: 7 });
            Q.barrel(k, 0.5, 0.5, '#5f8fa0', 1, true); Q.can(k, 1.1, 0.5, CORAL, 0.2); Q.pot(k, 3.35, 0, 0.45, 0.85, TERRA, 2); Q.pot(k, 5.25, 0, 0.45, 0.95, '#e8b04a', 0); Q.crate(k, 6.9, 0.45, 0.55, WOOD, LILAC); Q.bin(k, 8.4, 0.5, '#6f9a86');
            Q.sack(k, 8.45, 5.4, '#e6cda3', 0.9, -0.2, LILAC); Q.pot(k, 0.48, 0, 6.2, 0.8, PETROL, 3);
            counter(k, { base: '#8d6d9b', top: '#f1dcc0', trim: '#5e4569', sign: ['HINTERHOF', '#ffd98a', INK], style: 'panel' }); entrance(k, { sill: '#b99b80', mat: '#b8563f', matText: 'PASE', post: '#5f8fa0' });
            // Nachbarhäuser rundum
            const H = (x, z, W, D, HH, c, o) => Q.house(k, x, z, W, D, HH, c, r, { lit: 0.06, win: '#bcdde2', ...o });
            H(-5.4, -1.2, 9, 5, 4.6, '#efc68f'); H(4.6, -5.4, 10.4, 5, 3.6, '#e9a583'); H(15, -1.2, 9.4, 5, 5, '#d9c7a0'); H(-6.2, 5.8, 8, 4, 2.8, '#dfae96'); H(16, 6.4, 8, 4, 2.6, '#efcf9c');
            L.rect(-2.1, 1.4, -0.3, h, -0.02, '#cfb497'); L.rect(9.3, 1.4, 11.9, h, -0.02, '#cfb497'); Q.pennants(k, -0.2, 9.2, 2.62, 0.35, [CORAL, AMBER, PETROL, '#fff4e0', SAGE], 0.3);
            for (const [x, z] of [[10.1, 2.2], [10.1, 7.2]]) Q.pot(k, x, 0, z, 1.3, TERRA, z > 5 ? 0 : 3); Q.bike(k, -1.05, 3.4, PETROL, Math.PI / 2); Q.bench(k, 11.2, 4.8, WOOD, -Math.PI / 2); Q.bin(k, -1.2, 6.2, CORAL); Q.bin(k, -1.2, 6.9, '#6f9a86');
            // Leine mit Wäsche zwischen den Häusern links und rechts
            for (const [x0, x1, z] of [[-9.5, -2.2, 8.9], [12.4, 21, 9.5]]) { L.rod([x0, 1.9, z], [x1, 1.9, z], 0.015, CREAM); L.cyl(0.05, 0.05, 1.95, x0, 0, z, WOOD); L.cyl(0.05, 0.05, 1.95, x1, 0, z, WOOD); for (let i = 0; i < 6; i++) L.box(0.7, 0.75 + (i % 2) * 0.2, 0.03, x0 + 0.9 + i * 1.1, 1.12 - (i % 2) * 0.2, z, [CREAM, CORAL, '#9cc7cf', AMBER, LILAC][i % 5], { r: 0.01 }); }
            const s = street(k, { walk: '#dcc7ae', edge: '#bfa58b', road: '#a58c80', dash: '#b89f91', far: '#dcc7ae', beyond: '#cfb497', depth: 2, roadW: 2.6 });
            Q.lampPost(k, 12.2, h + 0.3, '#54404f'); Q.tree(k, -3, h + 0.6, 1.05); H(-5.5, s.far + 2.6, 9, 4, 1.6, '#dfae96', { lit: 0.1 }); H(4.5, s.far + 2.8, 9, 4, 1.3, '#efcf9c', { lit: 0.1 }); H(14.5, s.far + 2.6, 9, 4, 1.8, '#c9a9b4', { lit: 0.1 });
            return [drive((b) => Q.bike({ ...k, L: b, G: b, S: Q0 }, 0, 0, AMBER), s.road, 1.1, 4, -0.12)];
        },
    },
    // 3 Spätkauf, Abendrot
    kiosk: {
        bg: '#6d4a72', sun: ['#ffcfa6', 2.6, [-10, 9, 4]], hemi: ['#ffe9e2', '#9a6f98', 1.95], bed: ['#2f7f86', '#58a3a3'], walkers: 7,
        build(k) {
            const r = rnd(8), { L, G, w, h, cy } = k;
            ground(k, '#8b6484'); checker(k, w, h, '#fbeddb', '#d8a5a5', { s: 0.75, j: 0.02, r });
            walls(k, { back: '#f6c58f', side: '#e8a877', wain: '#b84f5a', cap: '#fff0d6', H: 2.2 });
            Q.fridge(k, 0.95, 0, 1.45, r, { col: '#3f7f8c' }); Q.shelf(k, 3.15, 0.12, 0.02, 2.2, 4, r, { col: '#8d5a6d', items: ['can', 'box', 'can', 'jar'], back: '#f3dcb4' }); Q.shelf(k, 5.75, 0.95, 0.02, 1.9, 2, r, { col: '#8d5a6d', items: ['jar', 'box', 'can'], back: '#f3dcb4' }); Q.fridge(k, 7.95, 0, 1.45, r, { col: CORAL });
            Q.crate(k, 5.2, 0.45, 0.6, AMBER, CORAL); Q.crate(k, 5.9, 0.45, 0.6, AMBER, '#8cc46f'); Q.sack(k, 6.6, 0.5, CREAM, 0.7, 0.1, CORAL); Q.wallClock(k, 4.52, 1.75, 0.02, PETROL);
            // Zeitungsständer
            L.box(0.5, 0.7, 0.4, 0.42, 0, 6.35, INK, { r: 0.03 }); for (let i = 0; i < 3; i++) L.box(0.42, 0.24, 0.03, 0.42, 0.1 + i * 0.2, 6.57 - i * 0.05, [CREAM, '#ffd98a', '#9cc7cf'][i], { r: 0, rx: -0.3 });
            counter(k, { base: '#b84f5a', top: '#ffe3b8', trim: '#5c2f4d', sign: ['SPÄTKAUF', '#ffd35c', '#5c2f4d'], style: 'rib' }); entrance(k, { sill: '#a77a86', mat: '#5c2f4d', matText: 'OFFEN', post: '#3f7f8c' });
            // Leuchtschild auf Pfosten am Eingang
            for (const [x, t] of [[-0.95, 'BIS'], [w + 0.95, 'SPÄT']]) { L.cyl(0.05, 0.06, 1.7, x, 0, h - 0.75, INK, { seg: 8 }); G.box(0.95, 0.5, 0.16, x, 1.55, h - 0.75, '#ffcf6b', { r: 0.06, ao: 0 }); Q.sign(k, x, 1.8, h - 0.655, 0.86, 0.4, t, null, '#7a2f4d'); }
            Q.bulbs(k, -0.2, 9.2, 2.75, 0.4, 0.35);
            const H = (x, z, W, D, HH, c, o) => Q.house(k, x, z, W, D, HH, c, r, { lit: 0.55, win: '#8f6f97', winLit: '#ffcf73', ...o });
            H(-5.6, 2.2, 9.6, 7, 4.4, '#c9727a'); H(4.5, -4.6, 10, 5, 4, '#a5648a'); H(15.2, 2.2, 10.4, 7, 5, '#b5677e'); H(-5.6, 8.1, 9.6, 3.6, 2.7, '#d98a72', { lit: 0.8 }); H(15.4, 8.1, 10.2, 3.6, 2.4, '#98608c', { lit: 0.8 });
            // Schaufenster der Nachbarn
            for (const [x, c, t] of [[-5.8, PETROL, 'RADIO'], [15.2, '#8a6fc9', 'BLUMEN']]) { G.box(5.6, 1.15, 0.06, x, 0.3, 9.93, '#ffd98a', { r: 0, ao: 0, top: '#ffb96b' }); for (let i = 0; i < 5; i++) L.box(0.08, 1.2, 0.1, x - 2.8 + i * 1.4, 0.28, 9.95, INK, { r: 0 }); L.box(6, 0.42, 0.14, x, 1.5, 9.98, c, { r: 0.04 }); Q.sign(k, x, 1.71, 10.07, 3, 0.36, t, null, CREAM); for (let i = 0; i < 6; i++) L.sph(0.17, x - 2.2 + i * 0.88, 0.45, 10.02, [CORAL, AMBER, LILAC, SAGE][i % 4], { seg: 8 }); }
            L.rect(-1, 0, -0.3, h, -0.02, '#7c5878'); L.rect(9.3, 0, 10, h, -0.02, '#7c5878');
            const s = street(k, { walk: '#c79a9c', edge: '#a67a88', road: '#5e4668', dash: '#d9a88f', far: '#b88a95', beyond: '#7c5878' });
            for (const x of [-3.4, 12.4]) { Q.lampPost(k, x, h + 0.3, '#3c2948', 2.4, '#ffd98a'); k.A.disc(1.5, x, 0.01, h + 0.6, '#ffd08a', { sy: 0.8 }); } Q.bench(k, -6.4, h + 0.45); Q.bike(k, 11.1, h + 0.25, CORAL, 0.05); Q.car(k, 6.5, s.road + 0.95, '#8d6fb8', { ry: Math.PI });
            H(-6, s.far + 2.6, 10, 4, 1.8, '#8a5a86'); H(5, s.far + 2.8, 10, 4, 1.4, '#b5677e'); H(16, s.far + 2.6, 10, 4, 1.9, '#a5648a');
            return [drive((b) => Q.car({ ...k, L: b, G: b, S: Q0 }, 0, 0, AMBER, { van: true }), s.road - 0.75, 1.9, 20, -0.1)];
        },
    },
    // 4 Treibhaus, grünes Licht
    treibhaus: {
        bg: '#7fae72', sun: ['#fbffd9', 2.35, [-6, 12, 5]], hemi: ['#f0ffe6', '#7fa06c', 1.85], bed: ['#b9694c', '#d98d6a'], walkers: 4,
        build(k) {
            const r = rnd(12), { L, G, A, w, h, cy } = k;
            ground(k, '#8dbb74'); L.rect(0, 0, w, h, 0.002, '#cfbf95'); for (let i = 0; i < 260; i++) L.disc(0.03 + r() * 0.05, r() * w, 0.005, r() * h, r() < 0.5 ? '#e2d6b2' : '#b3a279', { seg: 6 });
            for (let z = 0.35; z < h; z += 0.82) for (let q = 0; q < 2; q++) L.box(0.72, 0.03, 0.6, 4.1 + q * 0.8 + r() * 0.05, 0, z, mix('#d9d2bd', '#a9b094', r() * 0.6), { r: 0.012 });
            // Glasfront: Sockel, Rahmen, Scheiben
            const fr = '#3f7d5c', H = 2.5; L.box(w + 0.44, 0.55, 0.26, w / 2, 0, -0.13, '#b9694c', { r: 0 }); for (let x = 0.3; x < w; x += 0.6) for (let j = 0; j < 2; j++) L.box(0.54, 0.22, 0.02, x + (j % 2) * 0.02, 0.05 + j * 0.25, 0.005, mix('#c97a5a', '#e2a182', r() * 0.5), { r: 0 });
            L.box(w + 0.5, 0.08, 0.36, w / 2, 0.55, -0.1, '#efe3c8', { r: 0.02 }); for (let i = 0; i <= 6; i++) L.box(0.09, H - 0.6, 0.1, (i * w) / 6, 0.6, -0.1, fr, { r: 0.015 }); for (const y of [1.35, H]) L.box(w + 0.3, 0.09, 0.12, w / 2, y, -0.1, fr, { r: 0.015 });
            for (let i = 0; i < 6; i++) L.group((i + 0.5) * w / 6, H + 0.08, -0.1, () => { L.rod([-w / 12, 0, 0], [0, 0.55, 0], 0.045, fr); L.rod([w / 12, 0, 0], [0, 0.55, 0], 0.045, fr); }); L.rod([w / 12, H + 0.63, -0.1], [w - w / 12, H + 0.63, -0.1], 0.05, fr);
            for (let i = 0; i < 6; i++) for (const y of [0.63, 1.44]) A.box(w / 6 - 0.1, y < 1 ? 0.7 : 1.05, 0.02, (i + 0.5) * w / 6, y, -0.1, (i + (y > 1)) % 2 ? '#d9f5e6' : '#bfe9d8', { r: 0, ao: 0 });
            for (const x of [-0.11, w + 0.11]) { L.box(0.22, 0.55, h, x, 0, h / 2, '#b9694c', { r: 0, ao: 0.1 }); L.box(0.32, 0.08, h + 0.06, x, 0.55, h / 2, '#efe3c8', { r: 0.02 }); for (let z = 0; z <= h; z += 2) L.box(0.1, 0.8, 0.1, x, 0.6, Math.min(z, h - 0.05), fr, { r: 0.01 }); L.box(0.1, 0.08, h, x, 1.4, h / 2, fr, { r: 0.01 }); A.box(0.02, 0.78, h, x, 0.62, h / 2, '#cdeee0', { r: 0, ao: 0 }); }
            // Hängeampeln, Ranken
            for (const [x, kd] of [[1.4, 2], [3.0, 0], [6.1, 3], [7.6, 2]]) { L.rod([x, H, 0.3], [x, 1.72, 0.3], 0.012, INK); L.rod([x, H, -0.1], [x, H, 0.3], 0.02, fr); Q.pot(k, x, 1.45, 0.3, 0.75, [CREAM, TERRA, AMBER, PETROL][Math.round(x) % 4], kd); }
            for (let i = 0; i < 60; i++) { const t = i / 60; L.leaf(0.2 + r() * 0.12, 0.14, 4.5 + Math.sin(i * 1.7) * 0.25 + (t - 0.5) * 8.6, H + 0.05 - Math.abs(Math.sin(t * 9)) * 0.35, 0, r() < 0.5 ? '#5fae52' : '#86c46c', { rz: Math.PI + (r() - 0.5) * 1.4, rx: -0.3 }); }
            // Pflanztisch
            L.box(1.9, 0.08, 0.5, 4.2, 0.55, 0.36, WOOD, { r: 0.02 }); for (const x of [3.35, 5.05]) L.box(0.08, 0.55, 0.4, x, 0, 0.36, dark(WOOD, 0.2), { r: 0 }); for (let i = 0; i < 5; i++) Q.pot(k, 3.5 + i * 0.36, 0.63, 0.36, 0.42, i % 2 ? TERRA : CREAM, i % 4); Q.shadow(k, 4.2, 0.4, 1.15, 0.5);
            Q.can(k, 2.4, 0.42, '#7a9c9f', 0.3); Q.sack(k, 6.05, 0.45, '#cdb286', 0.85, 0.1, GREEN); Q.barrel(k, 8.4, 0.5, '#4f8a76', 1, true); Q.pot(k, 0.5, 0, 0.5, 1, TERRA, 1); Q.pot(k, 0.45, 0, 6.3, 0.9, CREAM, 2); Q.pot(k, 8.5, 0, 6.3, 0.95, TERRA, 0); Q.crate(k, 8.45, 1.6, 0.6, WOOD, '#ff9d5c');
            counter(k, { base: '#4f8a6a', top: '#e8cf9f', trim: '#2f5b48', sign: ['TREIBHAUS', '#f3f0d2', '#2f5b48'] }); entrance(k, { sill: '#b7a780', mat: '#2f5b48', matText: 'HOLA' });
            // Garten: Wiese, Gemüsereihen, Teich, Birken
            for (let i = 0; i < 30; i++) L.disc(0.7 + r() * 1.5, -14 + r() * 37, -0.026, -9 + r() * 30, r() < 0.5 ? '#97c47c' : '#83b26b', { sy: 0.6 });
            for (const x0 of [-8.6, 11.4]) for (let q = 0; q < 4; q++) { L.box(5.6, 0.12, 0.6, x0 + 2.8, -0.04, 2.2 + q * 1.35, '#7a5140', { r: 0.05 }); for (let i = 0; i < 7; i++) { const x = x0 + 0.4 + i * 0.8, z = 2.2 + q * 1.35; if (q % 2) { L.sph(0.24, x, 0.17, z, '#9ccf7e', { sy: 0.8 }); L.sph(0.15, x, 0.29, z, '#c2e4a0', { seg: 8 }); } else for (let j = 0; j < 4; j++) L.leaf(0.45, 0.14, x, 0.05, z, j % 2 ? '#5fae52' : '#7cbc62', { rz: (j - 1.5) * 0.4, ry: j }); } }
            L.disc(3, 3.2, -0.024, -5, '#d9cfa9', { sy: 0.62 }); L.disc(2.7, 3.2, -0.02, -5, '#6fb7bd', { sy: 0.6 }); for (const [x, z] of [[2, -5.3], [4.3, -4.6], [3.4, -5.6]]) { L.disc(0.34, x, -0.012, z, '#5a9f55'); L.sph(0.1, x + 0.05, 0.03, z, '#ffc4d4', { seg: 7 }); }
            for (const [x, z, s] of [[-2.4, -2.6, 1.2], [8.6, -3, 1.3], [12.6, -2, 1.1], [-7, -2.5, 1.3], [17, -1, 1.4], [19, 8, 1.2], [-11.5, 5, 1.3], [6, -8, 1.2], [-1, -8, 1.3]]) Q.tree(k, x, z, s, z < -2 ? ['#5f9e58', '#7cb868', '#518c4e'] : ['#8cbf5e', '#a5d072', '#76a952']);
            Q.fence(k, -14, -1.6, h - 0.5, '#e9dcbc'); Q.fence(k, 10.6, 24, h - 0.5, '#e9dcbc'); Q.bush(k, -3.1, h - 1.4, 1.1, '#6aa858', '#fff2f0'); Q.bush(k, 12.2, h - 1.3, 1.1, '#6aa858', LILAC); tufts(k, r, 80, ['#6da35a', '#b2d98f'], (x, z) => (x > -1 && x < 10 && z > -1) || z > h - 0.3);
            const X = (z0, z1, c) => L.rect(-24, z0, 33, z1, -0.015, c); X(h, h + 2.4, '#d6c295'); for (let i = 0; i < 150; i++) L.disc(0.04 + r() * 0.06, -16 + r() * 41, -0.01, h + r() * 2.4, r() < 0.5 ? '#e7d8b0' : '#bda878', { seg: 6 }); X(h + 2.4, h + 2.75, '#a9cf86'); X(h + 5.4, h + 40, '#8dbb74');
            // Bach statt Straße
            X(h + 2.75, h + 5.4, '#c6b98a'); L.rect(-24, h + 2.95, 33, h + 5.2, -0.01, '#63aeb8'); for (let i = 0; i < 24; i++) { const x = -15 + r() * 38, z = h + 3.1 + r() * 1.9; L.rect(x, z, x + 0.5 + r() * 0.6, z + 0.05, -0.006, '#a9dbdc'); } for (let i = 0; i < 12; i++) Q.rock(k, -12 + i * 3.1 + r(), h + (i % 2 ? 2.85 : 5.3), 0.24 + r() * 0.14, '#aab09c');
            for (let i = 0; i < 10; i++) Q.bush(k, -12 + i * 3.6, h + 6.2 + (i % 2) * 0.6, 1.2, i % 2 ? '#6aa858' : '#7ab765', [null, '#ffd9e2', AMBER][i % 3]); Q.tree(k, -5, h + 7, 1.3); Q.tree(k, 13.5, h + 7.2, 1.4);
            const duck = (b) => { b.sph(0.26, 0, 0.14, 0, '#fff6e0', { sx: 1.35, sy: 0.75 }); b.sph(0.16, 0.26, 0.42, 0, '#fff6e0'); b.cone(0.06, 0.15, 0.44, 0.34, 0, AMBER, { rz: -Math.PI / 2 }); b.sph(0.025, 0.36, 0.47, 0.12, INK, { seg: 6 }); b.leaf(0.28, 0.18, -0.28, 0.16, 0, '#f0dfba', { rz: 0.9 }); };
            return [drive(duck, h + 3.7, 0.45, 32), drive(duck, h + 4.3, 0.4, 30.5), drive(duck, h + 4, 0.42, 29)];
        },
    },
    // 5 Dachgarten, Sonnenuntergang
    dach: {
        bg: '#f3a27c', sun: ['#ffd8b0', 2.7, [-11, 9, 5]], hemi: ['#ffe6d8', '#a87a9c', 2.0], bed: ['#8d6d9b', '#b795bf'], walkers: 4, walkX: [-3, 12],
        build(k) {
            const r = rnd(21), { L, G, w, h, cy } = k;
            // Stadt tief unten
            const y0 = -9; L.rect(-40, -45, 50, 60, y0, '#6b5078');
            for (let i = -5; i < 7; i++) for (let q = -3; q < 5; q++) { const x = i * 4.6 + 1, z = q * 5.4 + (i % 2 ? 0 : 1.2); if (x > -3 && x < 12 && z > 0 && z < h) continue; const HH = 2.2 + r() * 4.2, c = mix(['#d98a80', '#a8759c', '#e8a07e', '#bd84a3', '#efb98c'][Math.floor(r() * 5)], '#7a5684', 0.18); Q.house(k, x, z, 3.5, 3.7, HH, c, r, { y: y0, lit: 0.5, win: '#7d5c86', winLit: '#ffc46b', gapX: 0.85, gapY: 0.95 }); if (r() < 0.18) Q.waterTower(k, x - 0.7, z - 0.4, y0 + HH + 0.12); }
            // eigenes Dach
            const X0 = -3.6, X1 = w + 3.6, Z0 = -1.9, Z1 = h + 2.9; L.box(X1 - X0, 10, Z1 - Z0, (X0 + X1) / 2, -10.02, (Z0 + Z1) / 2, '#c07a68', { r: 0 }); L.rect(X0, Z0, X1, Z1, 0, '#cfa794'); for (let i = 0; i < 90; i++) L.disc(0.05 + r() * 0.06, X0 + r() * (X1 - X0), 0.003, Z0 + r() * (Z1 - Z0), r() < 0.5 ? '#dcb9a6' : '#bd9482', { seg: 6 });
            for (let j = 0; j < 5; j++) for (let i = 0; i < 11; i++) { const on = r() < 0.55; (on ? G : L).box(0.8, 0.95, 0.06, X0 + 1.1 + i * 1.4, -2 - j * 1.6, Z1 + 0.02, on ? '#ffcf73' : '#7d5c86', { r: 0, ao: 0 }); L.box(0.98, 0.09, 0.14, X0 + 1.1 + i * 1.4, -2.1 - j * 1.6, Z1 + 0.05, '#e8b59c', { r: 0 }); }
            L.box(X1 - X0 + 0.2, 0.42, 0.26, (X0 + X1) / 2, 0, Z1 - 0.1, '#d9917a', { r: 0.03 }); L.box(X1 - X0 + 0.3, 0.09, 0.36, (X0 + X1) / 2, 0.42, Z1 - 0.1, '#f6d3b8', { r: 0.02 }); for (const x of [X0 + 0.1, X1 - 0.1]) { L.box(0.26, 0.42, Z1 - Z0, x, 0, (Z0 + Z1) / 2, '#d9917a', { r: 0.03 }); L.box(0.36, 0.09, Z1 - Z0 + 0.1, x, 0.42, (Z0 + Z1) / 2, '#f6d3b8', { r: 0.02 }); }
            planks(k, 0, 0, w, h, '#ecc9a6', r, { d: 0.45 });
            // Rückwand: halbhohe Brüstung mit Spalier
            L.box(w + 0.4, 0.62, 0.24, w / 2, 0, -0.12, '#d9917a', { r: 0.02 }); L.box(w + 0.5, 0.09, 0.36, w / 2, 0.62, -0.12, '#f6d3b8', { r: 0.02 }); for (let x = 0; x <= w; x += 0.45) L.box(0.05, 1.25, 0.05, x, 0.66, -0.12, '#f1d3ae', { r: 0 }); for (let j = 0; j < 4; j++) L.box(w + 0.1, 0.05, 0.05, w / 2, 0.88 + j * 0.32, -0.1, '#f1d3ae', { r: 0 });
            for (let i = 0; i < 80; i++) { const x = r() * w, y = 0.65 + r() * 1.3 * Math.abs(Math.sin(x * 0.9 + 0.5)); L.sph(0.12 + r() * 0.07, x, y, -0.06, r() < 0.5 ? '#6f9f5a' : '#8bb868', { sz: 0.6, seg: 7 }); if (r() < 0.25) L.sph(0.07, x, y + 0.08, 0.05, r() < 0.5 ? '#ff9db0' : '#ffd9c4', { seg: 6 }); }
            for (const x of [-0.11, w + 0.11]) { L.box(0.2, 0.4, h - 0.2, x, 0, h / 2, WOOD, { r: 0.03 }); for (let z = 0.35; z < h - 0.2; z += 0.42) L.sph(0.21, x, 0.45, z, Math.round(z * 10) % 3 ? '#7fae62' : '#97c274', { seg: 7, sx: 0.8 }); }
            Q.bulbs(k, -0.2, 9.2, 2.7, 0.2, 0.4); for (const x of [-0.25, 9.25]) L.cyl(0.05, 0.05, 2.75, x, 0, 0.2, INK, { seg: 7 });
            Q.shelf(k, 4.5, 0.08, 0.06, 1.9, 2, r, { items: ['pot', 'jar', 'pot'] }); Q.pot(k, 2.4, 0, 0.45, 0.9, PETROL, 2); Q.pot(k, 6.3, 0, 0.45, 0.95, AMBER, 3);  Q.can(k, 7.3, 0.45, PETROL, 0.2); Q.pot(k, 8.5, 0, 0.5, 0.95, TERRA, 0); Q.pot(k, 0.5, 0, 0.5, 0.85, CREAM, 1); Q.sack(k, 8.5, 4.4, '#e6cda3', 0.8, -0.2, CORAL);
            counter(k, { base: '#6d5a94', top: '#ffd9ac', trim: '#46355f', sign: ['DACHGARTEN', '#ffb98a', '#46355f'], style: 'panel' }); entrance(k, { sill: '#b98672', mat: '#46355f', matText: 'HOLA' });
            // Technik links und rechts
            Q.ac(k, -2.2, 1); Q.ac(k, -2.2, 2.3); Q.chimney(k, -2.4, 4.4, 0, 1.2); Q.waterTower(k, 11.2, 1.4); L.box(1.9, 1.7, 1.8, 11.2, 0, 5.8, '#d9917a', { r: 0.04 }); L.box(2.1, 0.14, 2, 11.2, 1.7, 5.8, '#f6d3b8', { r: 0.03 }); L.box(0.85, 1.35, 0.06, 11.2, 0, 6.72, PETROL, { r: 0.02 }); Q.sign(k, 11.2, 1.52, 6.73, 1, 0.24, 'TREPPE', '#ffd98a', INK);
            for (let i = 0; i < 2; i++) L.group(-2.1, 0.5, 6.6 + i * 1.5, () => { L.box(1.7, 0.07, 1.1, 0, 0, 0, '#3d5a86', { r: 0.02 }); for (let q = -2; q < 3; q++) L.box(0.025, 0.075, 1.1, q * 0.33, 0.002, 0, '#8fb0cf', { r: 0 }); L.box(1.8, 0.05, 1.2, 0, -0.03, 0, CREAM, { r: 0 }); }, { rx: 0.45 });
            Q.bench(k, -2.2, h + 0.6); Q.pot(k, 10.2, 0, h - 3.2, 1.2, AMBER, 2); Q.parasol(k, 11.7, h - 0.9, CORAL, CREAM); Q.deckchair(k, 11.1, h - 0.6, SAGE, -0.2);
            const bird = (b) => { b.sph(0.1, 0, 0, 0, '#5b3f66', { sx: 1.8 }); for (const s of [-1, 1]) b.leaf(0.45, 0.2, 0, 0, 0, '#5b3f66', { rx: s * 1.2 }); };
            return [0, 1, 2].map((i) => ({ build: bird, update: (m, t) => { m.position.set(((t * 1.3 + i * 0.9) % 44) - 18, 2.8 + Math.sin(t * 2 + i) * 0.2, -3.2 + i * 0.5); m.scale.set(1, 0.6 + Math.sin(t * 9 + i) * 0.7, 1); } }));
        },
    },
    // 6 U-Bahnhof, Kunstlicht
    ubahn: {
        bg: '#33283f', sun: ['#fff0d9', 2.0, [-4, 14, 5]], hemi: ['#f3f0ff', '#7d7a96', 1.95], bed: ['#5d6b8f', '#8b9abb'], walkers: 8,
        build(k) {
            const r = rnd(33), { L, G, w, h, cy } = k;
            ground(k, '#4a3d57'); const Z = h + 2.5; L.rect(-24, 0, 33, Z, -0.01, '#cfc6c8'); for (let x = -24; x < 33; x += 1.5) L.rect(x, 0, x + 0.03, Z, -0.006, '#b7acb2'); for (let z = 1.5; z < Z; z += 1.5) L.rect(-24, z, 33, z + 0.03, -0.006, '#b7acb2');
            checker(k, w, h, '#f0e6da', '#dcd6d6', { s: 1, j: 0.02, r });
            // geflieste Wand über die ganze Station
            L.box(57, 2.7, WT, 4.5, 0, -WT / 2, '#efe6d6', { r: 0, ao: 0.08 }); for (let j = 0; j < 7; j++) for (let x = -12; x < 21; x += 0.62) { const c = j < 2 ? '#3f7f86' : j === 5 ? CORAL : mix('#f7efe0', '#d9d0c4', r() * 0.6); L.box(0.58, 0.33, 0.02, x + (j % 2) * 0.31, 0.04 + j * 0.37, 0.004, c, { r: 0, ao: 0 }); } L.box(57, 0.14, 0.34, 4.5, 2.7, -0.08, '#6c5b78', { r: 0 });
            L.rect(-40, -30, 50, -0.2, 1.6, '#5b4b69'); for (const [z, c, R] of [[-0.85, CORAL, 0.2], [-1.55, PETROL, 0.26], [-2.35, '#e8c98a', 0.18], [-3.6, '#8a78a0', 0.34], [-4.7, CORAL, 0.16], [-5.4, '#4f8f8a', 0.24], [-6.8, '#e8c98a', 0.2]]) { L.rod([-22, 1.95, z], [32, 1.95, z], R, c, { seg: 10 }); for (let x = -20 + ((z * 7) % 3); x < 31; x += 3.4) L.group(x, 1.95, z, () => L.cyl(R + 0.06, R + 0.06, 0.26, 0, -0.13, 0, dark(c, 0.18), { seg: 10, ao: 0 }), { rz: Math.PI / 2 }); }
            for (let i = 0; i < 9; i++) { const x = -11 + i * 4.1; L.box(1.5, 0.8, 0.9, x, 1.6, -4.15 + (i % 2) * 1.2, i % 2 ? '#7a6890' : '#6c5b82', { r: 0.05 }); for (let j = 0; j < 4; j++) L.box(1.1, 0.05, 0.05, x, 1.75 + j * 0.15, -3.68 + (i % 2) * 1.2, INK, { r: 0 }); G.sph(0.08, x + 0.5, 2.44, -4.1 + (i % 2) * 1.2, i % 3 ? '#8ff0d0' : AMBER, { ao: 0, seg: 7 }); L.tor(0.24, 0.05, x + 2, 2.25, -1.55, AMBER, { rx: Math.PI / 2, seg: 14 }); }
            for (const x of [-7, 4.5, 16]) { L.box(4.6, 0.62, 0.08, x, 1.62, 0.05, CREAM, { r: 0.05 }); Q.sign(k, x, 1.93, 0.1, 4.4, 0.52, 'WEEDLEPLATZ', PETROL, CREAM); }
            for (const x of [-9.5, -3, 1.1, 7.9, 12.5, 19]) { G.box(1.5, 0.09, 0.14, x, 2.42, 0.2, '#fffbe6', { r: 0, ao: 0 }); L.box(1.6, 0.07, 0.2, x, 2.52, 0.2, INK, { r: 0 }); }
            Q.shelf(k, 1.15, 0.75, 0.02, 1.3, 2, r, { col: '#6c7ba0' }); Q.iconPoster(k, 7.55, 1.1, 0.03, 0.62, 'nebula', '#ffd98a', INK); Q.iconPoster(k, 8.35, 1.1, 0.03, 0.62, 'og', '#cfe6d8', INK); Q.fridge(k, 4.5, 0.02, 1.3, r, { col: '#8a6fc9', h: 1.55 }); Q.crate(k, 2.45, 0.45, 0.55, '#8b9abb', LILAC); Q.crate(k, 6.3, 0.45, 0.55, '#8b9abb', CORAL); Q.can(k, 0.5, 0.42, AMBER); Q.pot(k, 8.5, 0, 0.48, 0.85, PETROL, 2); Q.crate(k, 0.45, 3.5, 0.6, '#8b9abb', '#6fd0ee'); Q.pot(k, 8.5, 0, 3.6, 0.95, AMBER, 0);
            // Ladenrahmen im Bahnhof: niedrige Glaswände
            for (const x of [-0.11, w + 0.11]) { L.box(0.2, 0.5, h, x, 0, h / 2, '#6c5b78', { r: 0.02 }); k.A.box(0.05, 0.5, h, x, 0.5, h / 2, '#d9ecf2', { r: 0, ao: 0 }); L.box(0.14, 0.07, h, x, 1, h / 2, CREAM, { r: 0.02 }); L.box(0.3, 1.2, 0.3, x, 0, h, '#6c5b78', { r: 0.04 }); }
            counter(k, { base: '#3f7f86', top: '#f3ead9', trim: '#24474f', sign: ['GLEIS GRÜN', '#ffcf6b', '#24474f'], style: 'tile' }); entrance(k, { sill: '#9a8f9d', mat: '#3f7f86', matText: 'HOLA', plants: false });
            // Säulen, Bänke, Automaten
            for (const x of [-9, -3.6, 12.6, 18]) { L.box(0.8, 2.6, 0.8, x, 0, 4.2, '#3f7f86', { r: 0.08 }); L.box(0.95, 0.2, 0.95, x, 0, 4.2, INK, { r: 0.03 }); L.box(1.05, 0.25, 1.05, x, 2.5, 4.2, CREAM, { r: 0.05 }); Q.shadow(k, x, 4.3, 0.75, 0.7); } for (const x of [-6.2, 15.3]) { Q.bench(k, x, 1.1, CORAL); Q.bench(k, x, 7.4, AMBER); }
            for (const [x, c] of [[-1.7, CORAL], [10.8, '#8a6fc9']]) { L.box(1, 1.7, 0.7, x, 0, 0.5, c, { r: 0.06 }); G.box(0.55, 0.9, 0.03, x - 0.12, 0.6, 0.86, '#fff0c4', { r: 0, ao: 0 }); for (let i = 0; i < 9; i++) L.box(0.12, 0.17, 0.05, x - 0.3 + (i % 3) * 0.18, 0.68 + Math.floor(i / 3) * 0.27, 0.88, [AMBER, SAGE, LILAC, TERRA][i % 4], { r: 0 }); L.box(0.12, 0.3, 0.04, x + 0.33, 0.9, 0.86, INK, { r: 0.01 }); Q.shadow(k, x, 0.8, 0.75, 0.5); }
            Q.bin(k, -1.5, h - 0.4, AMBER); Q.pot(k, 10.6, 0, h - 0.5, 1.1, CREAM, 2);
            // Bahnsteigkante, Gleisbett
            L.rect(-24, Z - 0.55, 33, Z - 0.3, 0.004, AMBER); for (let x = -18; x < 28; x += 0.32) L.disc(0.045, x, 0.008, Z - 0.42, '#d98a2c', { seg: 6 }); L.box(57, 1.2, 0.2, 4.5, -1.2, Z - 0.1, '#8d8293', { r: 0 }); L.rect(-24, Z, 33, Z + 3.4, -1.2, '#4b3f52'); for (let x = -18; x < 28; x += 0.8) L.box(0.3, 0.08, 2.4, x, -1.2, Z + 1.7, '#6d5a5c', { r: 0 }); for (const z of [Z + 0.95, Z + 2.45]) L.box(57, 0.12, 0.1, 4.5, -1.12, z, '#b9b4bd', { r: 0 }); L.box(57, 1.2, 0.2, 4.5, -1.2, Z + 3.5, '#8d8293', { r: 0 });
            L.rect(-24, Z + 3.4, 33, Z + 12, 0, '#bcb2b8'); L.rect(-24, Z + 3.6, 33, Z + 3.85, 0.004, AMBER); for (const x of [-6, 1.5, 9, 16.5]) Q.bench(k, x, Z + 5.2, x % 2 ? CORAL : PETROL);
            const train = (b) => { const kk = { ...k, L: b, G: b, S: Q0 }; for (let c = 0; c < 3; c++) { const x = (c - 1) * 6.5; b.box(6.3, 1.9, 2.1, x, 0.25, 0, '#e8604f', { r: 0.22, seg: 3 }); b.box(6.32, 0.24, 2.12, x, 0.62, 0, CREAM, { r: 0 }); b.box(6.1, 0.1, 1.7, x, 2.12, 0, '#f3dcc4', { r: 0.04 }); for (let i = 0; i < 2; i++) b.box(1, 0.16, 0.7, x - 1.5 + i * 3, 2.2, 0, '#c9b3a4', { r: 0.03 }); for (let i = 0; i < 5; i++) b.box(0.85, 0.75, 2.13, x - 2.4 + i * 1.2, 1.08, 0, i % 2 ? '#ffe9b0' : '#fff3cf', { r: 0, ao: 0 }); } };
            return [{ build: train, update: (m, t) => { const p = (t + 7) % 26; const e = (q) => q * q * (3 - 2 * q); let x = -40; if (p < 4) x = -40 + 44.5 * (1 - (1 - p / 4) ** 2.2); else if (p < 11) x = 4.5; else if (p < 15) x = 4.5 + 45 * ((p - 11) / 4) ** 2.2; m.visible = p < 15; m.position.set(x, -1.15 + (p < 4 || p > 11 ? Math.sin(t * 22) * 0.012 : 0), Z + 1.7); } }];
        },
    },
    // 7 Kreuzfahrtschiff
    schiff: {
        bg: '#3f9fb0', sun: ['#fff3d6', 2.8, [-7, 13, 5]], hemi: ['#f2fbff', '#a9998a', 1.75], bed: ['#f3e3c6', '#ffffff'], walkers: 6, walkLook: ['lifering', 'sunhatTint'],
        build(k) {
            const r = rnd(44), { L, G, w, h, cy } = k, Y = -3.4;
            L.rect(-45, -40, 55, 70, Y, '#4aaabb'); for (let i = 0; i < 90; i++) { const x = -22 + r() * 54, z = -26 + r() * 62, W = 0.8 + r() * 1.8; L.rect(x, z, x + W, z + 0.07, Y + 0.01, r() < 0.4 ? '#8fd3da' : '#6cc0cc'); }
            // Rumpf
            const X0 = -19, X1 = 28, Z0 = -4.2, Z1 = h + 2.4; L.box(X1 - X0, 3.6, Z1 - Z0, (X0 + X1) / 2, Y - 0.22, (Z0 + Z1) / 2, '#fbf3e4', { r: 0.1, ao: 0.1 }); L.box(X1 - X0 + 0.02, 0.4, Z1 - Z0 + 0.04, (X0 + X1) / 2, -0.95, (Z0 + Z1) / 2, CORAL, { r: 0 }); L.box(X1 - X0 + 0.02, 0.5, Z1 - Z0 + 0.04, (X0 + X1) / 2, Y - 0.1, (Z0 + Z1) / 2, '#2c4a6e', { r: 0 });
            for (let i = 0; i < 22; i++) { const x = X0 + 1.5 + i * 2.05; L.cyl(0.33, 0.33, 0.1, x, -1.72, Z1 + 0.02, '#d9c39c', { rx: Math.PI / 2 }); G.cyl(0.24, 0.24, 0.1, x, -1.72, Z1 + 0.05, i % 3 ? '#9fdbe6' : '#ffe3a1', { rx: Math.PI / 2, ao: 0 }); }
            planks(k, X0 + 0.2, Z0 + 0.2, X1 - 0.2, Z1 - 0.1, '#dcab78', r, { d: 0.42, v: 0.06, len: 4.4 }); planks(k, 0, 0, w, h, '#eabf8b', r, { d: 0.42, y: 0.012, v: 0.06 });
            Q.railing(k, X0 + 0.3, X1 - 0.3, Z1 - 0.18);
            // Aufbau: weiße Kabinenwand mit Bullaugen
            walls(k, { back: '#fdf6e8', side: '#fdf6e8', wain: '#2c5f80', wainH: 0.55, cap: '#ffffff', H: 2.2, low: 0.6 }); for (const x of [1.4, 3.5, 5.5, 7.6]) { L.cyl(0.34, 0.34, 0.08, x, 1.3, 0.03, '#d9b26a', { rx: Math.PI / 2, seg: 20 }); G.cyl(0.25, 0.25, 0.08, x, 1.3, 0.05, '#8fd6e2', { rx: Math.PI / 2, ao: 0, seg: 20 }); } Q.lifebuoy(k, 4.5, 1.32, 0.02, 0.3); Q.lifebuoy(k, 8.5, 1.32, 0.02, 0.27); Q.lifebuoy(k, 0.5, 1.32, 0.02, 0.27);
            Q.crate(k, 4.5, 0.42, 0.55, WOOD, '#ff9d5c'); Q.barrel(k, 0.45, 0.45, '#b87a45', 0.85); Q.pot(k, 8.5, 0, 0.45, 0.9, '#2c5f80', 2); Q.shelf(k, 2.45, 0.1, 0.02, 0.95, 1, r, { items: ['can'] });
            Q.barrel(k, 0.45, 7.7 - 0.2, '#b87a45', 0.8); Q.pot(k, 8.5, 0, 7.6, 0.85, CORAL, 3);
            counter(k, { base: '#2c5f80', top: '#f0cd97', trim: '#1f3f58', sign: ['BORDLADEN', '#fff4e0', '#1f3f58'], style: 'panel' }); entrance(k, { sill: '#c9965f', mat: '#2c5f80', matText: 'AHOI', post: '#2c5f80' });
            // Kabinen links und rechts, Schornstein, Pool, Liegen
            for (const [x, W] of [[-6.2, 9.8], [15.2, 9.8]]) { L.box(W, 1.8, 3.6, x, 0, -1.6, '#fdf6e8', { r: 0.08 }); L.box(W + 0.2, 0.14, 3.8, x, 1.8, -1.6, '#ffffff', { r: 0.04 }); L.box(W + 0.02, 0.3, 3.62, x, 0.1, -1.6, '#2c5f80', { r: 0 }); for (let i = 0; i < 6; i++) G.box(0.9, 0.6, 0.06, x - 3.9 + i * 1.55, 0.85, 0.2, '#8fd6e2', { r: 0, ao: 0 }); } L.box(9, 1.7, 2.6, 4.5, 0, -2, '#f3e6cf', { r: 0.05 });
            L.cyl(1.0, 1.2, 1.9, 4.5, 1.6, -2.2, CORAL, { seg: 22 }); L.cyl(1.06, 1.1, 0.45, 4.5, 2.5, -2.2, CREAM, { seg: 22 }); L.cyl(1.03, 1.03, 0.2, 4.5, 3.45, -2.2, INK, { seg: 22 });
            for (const x0 of [-6, 15]) { L.box(5.4, 0.16, 3.2, x0, 0, 4.6, CREAM, { r: 0.07 }); G.box(4.8, 0.03, 2.6, x0, 0.15, 4.6, '#62c6d6', { r: 0, ao: 0 }); for (let i = 0; i < 6; i++) L.rect(x0 - 2 + r() * 3.4, 3.6 + i * 0.35, x0 - 1.4 + r() * 3.4, 3.65 + i * 0.35, 0.185, '#a9e6ea'); L.tor(0.34, 0.12, x0 + 0.9, 0.24, 4.9, x0 < 0 ? AMBER : '#e79ab0', { rx: Math.PI / 2 }); } for (let i = 0; i < 5; i++) { Q.deckchair(k, -8.4 + i * 1.15, 7.9, [CORAL, AMBER, SAGE][i % 3]); Q.deckchair(k, 12.6 + i * 1.15, 7.9, [SAGE, CORAL, AMBER][i % 3]); } Q.parasol(k, -2, 7.2, AMBER, CREAM); Q.parasol(k, 11.2, 7.4, CORAL, CREAM); Q.pot(k, -1.3, 0, 3, 1.2, '#2c5f80', 2); Q.pot(k, 10.3, 0, 3, 1.2, '#2c5f80', 2);
            // Inseln
            for (const [x, z, s] of [[-8, -13, 1.6], [14, -11, 1.2], [2.5, -17, 1.4], [-10, h + 11, 1.4], [19, h + 9, 1.5]]) { L.disc(2.3 * s, x, Y + 0.02, z, '#a5e0dc', { sy: 0.6 }); L.sph(1.6 * s, x, Y, z, '#f3dca6', { sy: 0.24, sz: 0.62 }); L.sph(0.9 * s, x - 0.3, Y + 0.25, z - 0.2, '#7fbf6c', { sy: 0.45, sz: 0.6 }); for (const q of [-0.5, 0.4]) { L.rod([x + q, Y + 0.3, z], [x + q * 1.5, Y + 1.7 * s, z], 0.07, '#a5744b'); for (let i = 0; i < 6; i++) L.leaf(0.9, 0.3, x + q * 1.5, Y + 1.7 * s, z, i % 2 ? '#5fae52' : '#79c062', { rx: 1.75, ry: i * 1.05 }); } }
            const boat = (c) => (b) => { b.box(1.9, 0.4, 0.8, 0, 0, 0, c, { r: 0.18, seg: 3 }); b.box(1.6, 0.08, 0.6, 0, 0.36, 0, '#e2b27c', { r: 0.03 }); b.cyl(0.035, 0.035, 2, 0.1, 0.35, 0, WOOD, { seg: 6 }); b.geo(TRI, 0.05, 0.6, 0, CREAM, { sx: -0.85, sy: 1.5 }); b.geo(TRI, 0.18, 0.6, 0, AMBER, { sx: 0.6, sy: 1.2 }); };
            const gull = (b) => { b.sph(0.12, 0, 0, 0, '#ffffff', { sx: 1.8 }); b.cone(0.04, 0.12, 0.24, -0.05, 0, AMBER, { rz: -Math.PI / 2 }); for (const s of [-1, 1]) b.leaf(0.55, 0.22, 0, 0, 0, '#ffffff', { rx: s * 1.25 }); };
            const foam = (b) => { for (let i = 0; i < 70; i++) b.sph(0.34 + (i % 4) * 0.07, X0 + i * 0.68, -0.02, Math.sin(i * 1.7) * 0.1, i % 3 ? '#e6f8f6' : '#c4ebec', { sy: 0.1, sz: 0.55, seg: 12, ao: 0 }); };
            return [drive(boat(CORAL), h + 6.5, 0.7, 28, Y), drive(boat(PETROL), -9.5, 0.5, 38, Y), { build: foam, still: true, update: (m, t) => m.position.set(Math.sin(t * 0.6) * 0.3, Y + 0.03 + Math.sin(t * 1.3) * 0.03, Z1 + 0.2) },
                ...[0, 1, 2].map((i) => ({ build: gull, update: (m, t) => { m.position.set(((t * 1.1 + i * 14) % 44) - 18, 2.6 + Math.sin(t * 1.5 + i) * 0.3, [-2.6, h + 3.4, 1.5 - 5][i]); m.scale.set(1, 0.7 + Math.sin(t * 6 + i * 2) * 0.6, 1); } }))];
        },
    },
    // 8 Mondkuppel
    kuppel: {
        bg: '#241a3d', sun: ['#fff1e0', 2.7, [-9, 10, 6]], hemi: ['#f8f2f6', '#8d80b0', 1.85], bed: ['#e9e2f2', '#ffffff'], walkers: 4, walkLook: ['antenna', 'antenna', 'antenna'], look: ['antenna'],
        build(k) {
            const r = rnd(55), { L, G, A, w, h, cy } = k, moon = '#7d78ae', HZ = -4.6;
            L.rect(-45, HZ, 55, 70, -0.03, moon); for (let i = 0; i < 70; i++) { const x = -20 + r() * 50, z = HZ + 0.6 + r() * 38, s = 0.35 + r() * 1.3; if (x > -2 && x < 11 && z > -1.6 && z < h + 2.4) continue; L.disc(s * 1.16, x - 0.05, -0.024, z - 0.05, light(moon, 0.35), { sy: 0.75, seg: 20 }); L.disc(s, x, -0.02, z, dark(moon, 0.16), { sy: 0.74, seg: 20 }); L.disc(s * 0.82, x + 0.05, -0.016, z + s * 0.09, dark(moon, 0.08), { sy: 0.7, seg: 20 }); }
            for (let i = 0; i < 22; i++) L.sph(2 + r() * 1.6, -21 + i * 2.5, -1.2, HZ - 0.1, mix(moon, '#9d92c4', r() * 0.6), { sy: 0.42, sz: 0.5 });
            // Himmel mit Erde und Sternen
            for (let i = 0; i < 170; i++) G.sph(0.03 + r() * 0.05, -24 + r() * 58, -1, HZ - 1.2 - r() * 20, r() < 0.25 ? '#ffe3a1' : '#ffffff', { seg: 4, ao: 0 });
            G.group(7.1, 1, HZ - 2.6, () => { G.disc(2.5, 0, 0, 0, '#5f8fd0', { rx: 0, seg: 40 }); G.disc(2.2, -0.12, 0.12, 0.02, '#7fb0e6', { rx: 0, seg: 40 }); for (const [x, y, s, q] of [[-0.8, 0.8, 0.75, 0.7], [0.7, 0.2, 0.62, 1.1], [-0.3, -0.9, 0.6, 0.6], [1.2, 1.2, 0.35, 0.8]]) G.disc(s, x, y, 0.04, '#8fd08a', { rx: 0, sy: q }); for (const [x, y, s] of [[0.2, 1.4, 0.7], [-1.1, -0.2, 0.6], [0.9, -0.8, 0.8]]) G.disc(s, x, y, 0.06, '#f6fbff', { rx: 0, sy: 0.22 }); }, { rx: -0.9 });
            // Boden: Metallplatten
            const hex = '#ece3dc'; checker(k, w, h, hex, '#fbf5ea', { s: 1.5 }); L.rect(0, cy - 1, w, cy - 0.94, 0.008, AMBER); L.rect(0, cy - 0.06, w, cy, 0.008, AMBER); L.rect(3.2, cy + 1, 5.8, h, 0.008, '#f3d9b8'); for (let x = 0; x <= w; x += 1.5) L.rect(x - 0.02, 0, x + 0.02, h, 0.007, '#cdbfd6'); for (let z = 0; z <= h; z += 1.5) L.rect(0, z - 0.02, w, z + 0.02, 0.007, '#cdbfd6');
            L.box(w + 0.6, 0.7, 0.3, w / 2, 0, -0.15, '#e8604f', { r: 0.03 }); L.box(w + 0.7, 0.1, 0.42, w / 2, 0.7, -0.15, '#fbf4ee', { r: 0.03 }); for (let i = 0; i < 9; i++) G.box(0.5, 0.06, 0.02, 0.5 + i, 0.5, 0.01, i % 3 ? '#8ff0d0' : '#ffd98a', { r: 0, ao: 0 });
            // Kuppelrippen hinter dem Raum
            const arch = (R, z, y) => { let p = null; for (let i = 0; i <= 14; i++) { const a = Math.PI * (i / 14), q = [w / 2 - Math.cos(a) * R, y + Math.sin(a) * 2.6, z - Math.sin(a) * 0.6]; if (p) L.rod(p, q, 0.055, '#fbf4ee'); p = q; } }; arch(w / 2 + 0.15, -0.15, 0.78); for (let i = 1; i < 6; i++) { const x = (i * w) / 6, u = (x - w / 2) / (w / 2 + 0.15), y = Math.sqrt(1 - u * u); L.rod([x, 0.78, -0.15], [x, 0.78 + y * 2.6, -0.15 - y * 0.6], 0.035, '#fbf4ee'); A.box(w / 6 - 0.06, y * 2.45, 0.02, x, 0.8, -0.2, i % 2 ? '#a9d9ff' : '#c9b9ff', { r: 0, ao: 0, rx: -0.12 }); }
            for (const x of [-0.13, w + 0.13]) { L.box(0.26, 0.6, h, x, 0, h / 2, '#8a78b5', { r: 0.03 }); L.box(0.36, 0.1, h + 0.05, x, 0.6, h / 2, '#fbf4ee', { r: 0.03 }); for (let z = 1; z < h; z += 2) G.box(0.38, 0.03, 0.13, x, 0.69, z, '#8ff0d0', { r: 0, ao: 0 }); L.box(0.44, 1.1, 0.44, x, 0, h, '#fbf4ee', { r: 0.06 }); G.sph(0.13, x, 1.18, h, '#ffd98a', { ao: 0 }); }
            // Technikpulte
            for (const [x, c] of [[1.3, PETROL], [7.7, CORAL]]) { L.box(1.6, 0.62, 0.5, x, 0, 0.32, '#fbf4ee', { r: 0.06 }); L.box(1.5, 0.45, 0.1, x, 0.6, 0.18, INK, { r: 0.03, rx: -0.25 }); G.box(1.36, 0.33, 0.02, x, 0.66, 0.25, c === PETROL ? '#7ff0cf' : '#ffc48a', { r: 0, ao: 0, rx: -0.25 }); for (let i = 0; i < 6; i++) G.sph(0.045, x - 0.55 + i * 0.22, 0.64, 0.42, [CORAL, AMBER, '#8ff0d0'][i % 3], { ao: 0, seg: 7 }); Q.shadow(k, x, 0.4, 1, 0.45); } for (let i = 0; i < 3; i++) { const x = 3.7 + i * 0.8; L.cyl(0.24, 0.24, 0.85, x, 0, 0.36, '#d6ccea', { seg: 14 }); G.cyl(0.25, 0.25, 0.36, x, 0.22, 0.36, ['#8ff0d0', '#ffb8c8', '#ffe08a'][i], { seg: 14, ao: 0 }); L.sph(0.24, x, 0.85, 0.36, '#fbf4ee', { sy: 0.5 }); Q.shadow(k, x, 0.4, 0.36, 0.34); }
            Q.pot(k, 0.5, 0, 5.45, 0.85, '#8a78b5', 2); Q.pot(k, 8.5, 0, 5.45, 0.85, '#8a78b5', 0); Q.crate(k, 0.5, 9.35 - 0.1, 0.55, '#a99bc9', '#ffc94a'); Q.crate(k, 8.5, 9.25, 0.55, '#a99bc9', '#8ff0d0');
            counter(k, { base: '#5a4a94', top: '#fdf3e4', trim: '#3a2c66', sign: ['MONDKUPPEL', '#8ff0d0', '#3a2c66'], style: 'rib' }); entrance(k, { sill: '#8a78b5', mat: '#3a2c66', matText: 'LUNA', post: '#8a78b5' });
            for (let i = 0; i < 40; i++) L.disc(0.5 + r() * 1.7, -20 + r() * 50, -0.027, HZ + 1.5 + r() * 34, light(moon, 0.06 + r() * 0.07), { sy: 0.6 });
            for (const q of [0, 0.9]) for (let x = -18; x < 30; x += 0.32) L.rect(x, h + 3.45 + q, x + 0.17, h + 3.6 + q, -0.012, dark(moon, 0.13)); // Reifenspur
            for (const [x, z] of [[11.2, 7.6], [-3.4, 6.2], [-2.6, 11]]) L.group(x, 0, z, () => { L.box(1.7, 0.07, 1.1, 0, 0.75, 0, '#3d5a86', { r: 0.02, rx: 0.5 }); for (let q = -2; q < 3; q++) L.box(0.03, 0.08, 1.1, q * 0.33, 0.752, 0, '#8fb0cf', { r: 0, rx: 0.5 }); L.cyl(0.07, 0.12, 0.75, 0, 0, 0, CREAM); });
            for (const [x, z, c] of [[10.6, 1.2, '#8ff0d0'], [16.8, 8.2, '#ffb8c8'], [17.8, 7.4, '#8ff0d0'], [-6, 11.8, '#ffe08a'], [-7, 6.4, '#ffb8c8']]) for (let i = 0; i < 4; i++) L.cone(0.16 + (i % 2) * 0.08, 0.6 + (i % 3) * 0.35, x + (i - 1.5) * 0.28, 0, z + (i % 2) * 0.2, c, { seg: 5, top: '#ffffff', rz: (1.5 - i) * 0.16 });
            // Landebahn, Module, Antenne, Flagge
            L.rect(-24, h, 33, h + 2.3, -0.012, '#c3bcd6'); for (let x = -22; x < 32; x += 1.8) { L.rect(x, h, x + 0.04, h + 2.3, -0.008, '#a99bc4'); G.sph(0.07, x + 0.9, 0.03, h + 2.25, x % 3.6 ? '#8ff0d0' : '#ffd98a', { ao: 0, seg: 6 }); }
            for (const [x, z, s, c] of [[-5.6, 2.6, 1, CORAL], [15, 3.4, 1.15, PETROL], [-8.5, 9, 0.9, AMBER]]) L.group(x, 0, z, () => { L.cyl(1.7, 1.8, 0.7, 0, 0, 0, '#fbf4ee', { seg: 26 }); L.cyl(1.82, 1.84, 0.2, 0, 0.12, 0, c, { seg: 26 }); L.sph(1.66, 0, 0.7, 0, '#d9cdec', { sy: 0.75, seg: 24 }); for (const q of [-0.8, 0, 0.8]) L.sph(0.3, q, 1.15, 1.35 - Math.abs(q) * 0.25, '#ffe3a1', { ao: 0, sz: 0.5 }); L.box(0.8, 0.95, 0.4, 0, 0, 1.68, '#8a78b5', { r: 0.1 }); }, { s }); for (const x of [-4.2, 13.6]) L.rod([x, 0.35, 3], [x < 0 ? -0.2 : 9.2, 0.35, 3], 0.34, '#d9cdec', { seg: 14 });
            L.cyl(0.07, 0.14, 1.2, 13.4, 0, 9.4, '#fbf4ee'); L.group(13.4, 1.4, 9.4, () => { L.sph(0.95, 0, 0, 0, '#fbf4ee', { sy: 0.25 }); L.sph(0.8, 0, 0.08, 0, '#a99bc4', { sy: 0.2 }); L.rod([0, 0, 0], [0, 0.7, 0], 0.03, CORAL); L.sph(0.09, 0, 0.7, 0, CORAL); }, { rx: 0.6, rz: -0.4 }); L.cyl(0.03, 0.03, 1.6, -2.6, 0, h - 1.6, '#fbf4ee', { seg: 6 }); L.box(0.95, 0.6, 0.03, -2.1, 1, h - 1.6, GREEN, { r: 0 }); L.leaf(0.36, 0.3, -2.1, 1.08, h - 1.575, CREAM);
            for (let i = 0; i < 22; i++) { const x = -15 + r() * 40, z = HZ + 0.8 + r() * 30; if (x > -2.4 && x < 11 && z > -2 && z < h + 6) continue; Q.rock(k, x, z, 0.2 + r() * 0.4, dark(moon, 0.12)); }
            const rover = (b) => { for (const x of [-0.7, 0, 0.7]) for (const q of [-1, 1]) b.cyl(0.24, 0.24, 0.18, x, 0.12, q * 0.55, INK, { rx: Math.PI / 2, seg: 12 }); b.box(1.9, 0.28, 0.9, 0, 0.36, 0, '#fbf4ee', { r: 0.1 }); b.box(0.9, 0.05, 0.8, -0.45, 0.66, 0, '#3d5a86', { r: 0 }); b.cyl(0.04, 0.04, 0.6, 0.6, 0.6, 0, '#a99bc4'); b.box(0.34, 0.24, 0.26, 0.66, 1.15, 0, AMBER, { r: 0.06 }); b.sph(0.08, 0.84, 1.27, 0, INK); };
            return [drive(rover, h + 3.9, 0.8, 26)];
        },
    },
};
import * as THREE from 'three';
const TRI = (() => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.01, 1, 0, 0.01, 0, 1, 0.01, 0, 0, -0.01, 0, 1, -0.01, 1, 0, -0.01], 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], 3)); g.setIndex([0, 1, 2, 3, 4, 5]); return g; })();
const Q0 = { quad() {} }; // schluckt Kontaktschatten bei Beweglichem
