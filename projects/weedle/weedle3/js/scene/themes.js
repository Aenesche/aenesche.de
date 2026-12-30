// Zwölf Läden: gleicher Baukasten, eigene Farben, eigenes Licht, eigene Umgebung. Dunkel heißt hier: dunkler Boden
// und dunkle Umgebung, die Figuren stehen trotzdem im hellen Licht.
// g = Boden (wirft keinen Schatten), b = alles was steht, lit = leuchtet selbst, air = Lichtschein.
// w, h = Raum in Kacheln, z = -3 ist die Kante zum Gehweg. Raucher stehen bei z = -3.3, Tafeln über dem Eingang hängen darum höher als 2.1.
import { hash } from './kit.js';
import * as P from './props.js';

const FAR = 42;
const land = (g, w, h, color, y = -0.03) => g.rect(-FAR, -FAR, w + FAR, h + FAR, y, color);
const strip = (g, w, z0, z1, y, color) => g.rect(-FAR, z0, w + FAR, z1, y, color);

// Straße mit Gehweg auf beiden Seiten und Zebrastreifen
function street(g, w, { walk = '#c9c9c7', edge = '#b4b4b2', road = '#868787', line = '#d2d2cf', zebra = true, dashes = false } = {}) {
    strip(g, w, -4.6, -3, 0, walk);
    strip(g, w, -8.6, -4.6, -0.015, road);
    strip(g, w, -4.68, -4.58, 0.004, edge);
    strip(g, w, -10.1, -8.6, 0, walk); strip(g, w, -8.62, -8.5, 0.004, edge);
    if (zebra) for (let i = 0; i < 5; i++) g.rect(w / 2 - 1.45, -8.4 + i * 0.79, w / 2 + 1.45, -7.96 + i * 0.79, 0, line);
    if (dashes) for (let x = -30; x < w + 30; x += 2) if (Math.abs(x + 0.5 - w / 2) > 2.4) g.rect(x, -6.66, x + 1, -6.54, 0, line);
}
const slab = (g, w, h, color, z0 = -3) => g.rect(0, z0, w, h, 0.004, color);
// a darf eine Liste sein, dann wechselt der Ton zufällig
function tiles(g, w, h, a, c, { size = 1, z0 = -3, gap = 0 } = {}) {
    if (gap) slab(g, w, h, c, z0);
    for (let x = 0; x < w - 0.01; x += size) for (let z = z0; z < h - 0.01; z += size) {
        const odd = Math.round(x / size + z / size) & 1;
        if (gap) g.rect(x + gap, z + gap, Math.min(w, x + size) - gap, Math.min(h, z + size) - gap, 0.007, Array.isArray(a) ? P.pick(a, x * 3.7 + z * 1.9 + 5) : a);
        else g.rect(x, z, Math.min(w, x + size), Math.min(h, z + size), 0.005, odd ? a : c);
    }
}
function planks(g, w, h, tones, { z0 = -3, k = 0.5, along = 'x', x0 = 0, gap = '#b98a55' } = {}) {
    g.rect(x0, z0, w, h, 0.003, gap);
    if (along === 'x') for (let z = z0, i = 0; z < h - 0.01; z += k, i++) g.rect(x0, z, w, Math.min(h, z + k) - 0.03, 0.006, tones[Math.floor(hash(i + 3) * tones.length)]);
    else for (let x = x0, i = 0; x < w - 0.01; x += k, i++) g.rect(x, z0, Math.min(w, x + k) - 0.03, h, 0.006, tones[Math.floor(hash(i + 7) * tones.length)]);
}
const rug = (g, x0, z0, x1, z1, c1, c2) => { g.rect(x0, z0, x1, z1, 0.012, c1); g.rect(x0 + 0.12, z0 + 0.12, x1 - 0.12, z1 - 0.12, 0.016, c2); };


const { hemp, hempPot } = P;
const times = (n, fn) => { for (let i = 0; i < n; i++) fn(i); };
const sides = (fn) => { fn(0); fn(1); };

/* Raum mit schrägen Seitenwänden, damit man von oben auf sie schaut. off = Abstand der Wände vom Raum,
   mass = Farbe der Umgebung in Wandhöhe. Gibt eine Funktion zurück, die etwas an eine Wand hängt */
function room(g, b, w, h, { off = 0, H = 1.35, lean = 0.42, z0 = -3, wall, cap, base = cap, mass = null, bricks = null, front = 0.3, post = cap }) {
    const len = h - z0 + 0.2, mid = (h + z0 + 0.2) / 2, edge = off + Math.sin(lean) * H, top = Math.cos(lean) * H;
    const hang = (s, z, fn) => b.group(s ? w + off : -off, 0, z, fn, { ry: s ? Math.PI : 0, rz: lean });
    sides((s) => {
        hang(s, mid, () => {
            b.box(0.2, H, len, -0.1, 0, 0, wall); b.box(0.28, 0.08, len + 0.04, -0.12, H, 0, cap); b.box(0.04, 0.16, len, 0.01, 0, 0, base);
            if (bricks) for (let y = 0.2, r = 0; y < H - 0.12; y += 0.2, r++) for (let z = -len / 2 + 0.3 + (r % 2) * 0.24; z < len / 2 - 0.2; z += 0.48) if (hash(z * 5.1 + r * 3 + s) > 0.45) b.box(0.025, 0.15, 0.42, 0.005, y, z, P.pick(bricks, z * 3 + r));
        });
        if (mass) g.box(FAR, top, h - z0 + 0.2 + FAR, s ? w + edge + 0.16 + FAR / 2 : -edge - 0.16 - FAR / 2, 0, z0 + (h - z0 + 0.2 + FAR) / 2, mass);
        if (post) b.box(0.3, top + 0.5, 0.3, s ? w + off + 0.12 : -off - 0.12, 0, z0, post, { r: 0.03 });
    });
    if (front) { b.box(w + off * 2 + 0.3, front, 0.18, w / 2, 0, h + 0.11, wall); b.box(w + off * 2 + 0.36, 0.07, 0.24, w / 2, front, h + 0.11, cap); }
    return hang;
}
// Rückwand hinter dem Gang, auf dem die Gäste kommen
function backWall(g, b, w, z, H, wall, cap, base, mass, bricks = null) {
    strip(b, w, z - 0.3, z, H, cap); b.box(w + FAR * 2, H, 0.1, w / 2, 0, z - 0.05, wall); b.box(w + FAR * 2, 0.2, 0.06, w / 2, 0, z + 0.02, base); strip(g, w, -FAR, z - 0.3, H - 0.02, mass);
    if (bricks) for (let y = 0.26, r = 0; y < H - 0.12; y += 0.2, r++) for (let x = -14 + (r % 2) * 0.24; x < w + 14; x += 0.48) if (hash(x * 3.3 + r * 5) > 0.45) b.box(0.42, 0.15, 0.03, x, y, z + 0.005, P.pick(bricks, x * 3 + r));
}
// Häuser im Hintergrund, auf großen Bildschirmen zu sehen. Mit lit brennt in manchen Fenstern Licht
function houses(b, w, colors, lit = null, roof = null) {
    times(9, (i) => {
        const x = -19 + i * 5.3, H = 1.6 + hash(i + 2) * 0.9, c = P.pick(colors, i + 1);
        b.box(5, H, 2.6, x, 0, -12, c); if (roof) b.box(5.2, 0.14, 2.8, x, H, -12, roof);
        if (lit) times(5, (k) => { if (hash(i * 7 + k) > 0.35) lit.box(0.5, 0.42, 0.04, x - 1.8 + k * 0.9, 0.75, -10.68, hash(i + k * 3) > 0.7 ? '#ff9ad8' : '#ffd27a'); });
    });
}
// Flache Dächer links und rechts mit Oberlichtern, auf breiten Bildschirmen
function roofs(b, lit, air, w, h, y, colors, glow = '#ffcf7a') {
    sides((s) => times(6, (i) => {
        const x = s ? w + 4.6 + (i % 2) * 5.6 : -4.6 - (i % 2) * 5.6, z = -0.6 + Math.floor(i / 2) * 5.4, c = P.pick(colors, i + s * 5);
        b.box(5, 0.5, 4.8, x, y - 0.1, z, c); b.box(4.6, 0.06, 4.4, x, y + 0.4, z, P.pick(colors, i + s * 5 + 2));
        if (hash(i + s * 9) > 0.4) { b.box(1.3, 0.16, 0.9, x - 0.8, y + 0.44, z + 0.5, '#454a68'); lit.box(1.1, 0.02, 0.7, x - 0.8, y + 0.6, z + 0.5, glow); air.halo(1.7, x - 0.8, y + 0.7, z + 0.5, glow, 0.4); }
        else times(3, (k) => hempPot(b, x - 1 + k, z + 0.4, '#8a5a48', 0.8, 'night', y + 0.44));
        b.box(0.7, 0.4, 0.7, x + 1.3, y + 0.44, z - 1, '#5b6284', { r: 0.04 });
    }));
}
const posts = (b, w, x, H, c, z = -3) => sides((s) => b.cyl(0.06, 0.08, H, s ? w - x : x, 0, z, c, { seg: 6 }));

const NIGHT = { sky: '#eceaff', ground: '#8f88c0', fill: 1.95, sun: '#ffe9cf', power: 1.45, front: '#d9d4ff', face: 0.5 };
const DAY = { sky: '#ffffff', ground: '#b9b09a', fill: 2.05, sun: '#fff3d4', power: 1.55 };
const YELLOW = { top: '#ffdc84', side: '#dcae5e', base: '#6b4658', alt: '#fff6e6', altSide: '#cfc4c0' };
const RASTA = ['#ef4a4a', '#ffd23a', '#3fbf5a'];

export const THEMES = {
    // Nasser Asphalt, Backstein, Laternenlicht, Neonblatt
    gasse: {
        bg: '#171a30', light: NIGHT, bench: YELLOW, vehicle: 'car', night: true,
        lamps: (w) => [[w / 2, 2.7, -3, '#5dff95', 2.2, 1.4]],
        build(g, b, w, h, lit, air) {
            land(g, w, h, '#1e2340'); street(g, w, { walk: '#454d7a', edge: '#5f6899', road: '#272c4c', line: '#aab2dc' });
            for (let x = -21; x < w + 20; x += 1.5) g.rect(x, -4.58, x + 0.04, -3, 0.003, '#383f68');
            g.rect(-1.15, -3, w + 1.15, h + 4, 0.002, '#262c4e');
            for (let x = -1.1, i = 0; x < w + 1.1; x += 1.05, i++) for (let z = -3; z < h + 4; z += 1.05) g.rect(x + 0.02, z + 0.02, Math.min(w + 1.15, x + 1.03), z + 1.03, 0.004, P.pick(['#353d68', '#313861', '#3a4270'], x * 5 + z * 3));
            // Pfützen spiegeln das Neon
            for (const [x, z, r, sy] of [[0.7, 4.9, 0.55, 0.55], [w - 0.5, 0.2, 0.62, 0.6], [w + 0.35, 5.1, 0.4, 1.1], [0.2, -1.4, 0.42, 0.6]]) { g.disc(r, x, 0.008, z, '#465693', { sy, seg: 9 }); g.disc(r * 0.72, x - 0.05, 0.011, z - 0.03, '#5b70b8', { sy, seg: 8 }); air.halo(r * 0.9, x, 0.03, z, z < 1 ? '#5dff95' : '#ff7ad1', 0.14, { sz: sy }); }
            const hang = room(g, b, w, h, { off: 1.1, H: 1.7, lean: 0.4, wall: '#7c4058', cap: '#8f86b4', base: '#4d3152', mass: '#2b2a4c', bricks: ['#97506a', '#6a3450', '#a65c70'], front: 0, post: '#8a4a62' });
            hang(0, 1.7, () => { b.box(0.03, 0.75, 0.6, 0.02, 0.55, 0, '#f2ead2'); b.box(0.04, 0.4, 0.4, 0.025, 0.8, 0, '#3fbf5a'); }); hang(1, 1.2, () => { b.box(0.06, 0.8, 0.9, 0.02, 0.6, 0, '#3a2b4a'); });
            lit.group(w + 1.1, 0, 1.2, () => { lit.box(0.03, 0.62, 0.72, 0.06, 0.69, 0, '#ffd27a'); }, { ry: Math.PI, rz: 0.4 }); air.halo(1.3, w + 0.9, 0.5, 1.2, '#ffb84d', 0.45);
            // Laterne mit Lichtkegel auf dem Boden
            air.halo(3.6, w / 2 + 0.2, 0.025, 3.4, '#ffb45c', 0.4); air.halo(3, w / 2, 0.025, -3.7, '#ff9d5c', 0.2, { sz: 0.45 });
            for (const [x, z] of [[-0.75, 3.9], [w + 0.85, -2.2]]) { b.cyl(0.05, 0.09, 1.9, x, 0, z, '#5a5f86', { seg: 6 }); lit.ball(0.19, x, 1.98, z, '#fff0bd', { seg: 9, sy: 1.1 }); b.cyl(0.1, 0.17, 0.09, x, 2.12, z, '#5a5f86', { seg: 8 }); air.halo(1.3, x, 1.9, z + 0.3, '#ffb45c', 0.75, { rx: 0.5 }); }
            // Tor mit Neonblatt und Lichterkette
            P.neonLeaf(b, lit, air, w / 2, 2.45, -3.05, 0.6); posts(b, w, -0.85, 2.75, '#5a5f86', -3); for (const [x0, x1] of [[-0.85, w / 2], [w / 2, w + 0.85]]) { const n = 6, at = (t) => 2.75 - 0.2 * 4 * t * (1 - t); times(n, (i) => { const x = x0 + (x1 - x0) * (i + 0.5) / n, c = ['#ff6fb5', '#ffd86a', '#74e6ff'][i % 3], y = at((i + 0.5) / n); b.rod([x0 + (x1 - x0) * i / n, at(i / n), -3], [x0 + (x1 - x0) * (i + 1) / n, at((i + 1) / n), -3], 0.018, '#4d4a70', { seg: 4 }); if (Math.abs(x - w / 2) < 0.7) return; lit.ball(0.08, x, y - 0.06, -2.98, c, { seg: 7 }); air.halo(0.3, x, y - 0.06, -2.9, c, 0.25, { rx: 0.5 }); }); }
            // Müllcontainer mit Katze, Säcke, Tonnen
            b.box(0.82, 0.72, 1.35, -0.62, 0.05, 1.2, '#2f8f72', { r: 0.04 }); b.box(0.9, 0.1, 1.42, -0.62, 0.76, 1.2, '#3bb08c', { r: 0.03 }); for (const z of [0.75, 1.65]) b.box(0.84, 0.74, 0.06, -0.62, 0.05, z, '#26765e'); P.cat(b, -0.58, 0.86, 1.35);
            for (const [x, z, r] of [[-0.75, 2.35, 0.3], [-0.42, 2.55, 0.22], [w + 0.72, 3.3, 0.32], [w + 0.5, 3.75, 0.24]]) { b.rock(r, x, r * 0.75, z, '#4c4a78', { seed: x + z, sy: 0.85 }); b.cone(0.07, 0.16, x, r * 1.4, z, '#4c4a78', { seg: 5 }); }
            P.bin(b, w + 0.65, 2.3, '#4f7fb8'); hempPot(b, -0.65, 5.2, '#c9764f', 1.05); hempPot(b, w + 0.65, 6.3, '#7a6fd0', 1.05); P.crate(b, -0.6, 6.4, 1); P.crate(b, w + 0.6, -0.4, 1, null, 0.3);
            houses(b, w, ['#4a3f70', '#5a4068', '#3c4676'], lit, '#6a6696'); roofs(b, lit, air, w, h, 1.5, ['#3a3862', '#45406c', '#343a64']);
        },
    },
    // Rohbeton, Backstein, Wuchslampen. Die Gäste kommen oben die Treppe herunter
    keller: {
        bg: '#1a1530', light: { ...NIGHT, ground: '#a07ac0' }, bench: { ...YELLOW, base: '#4d3c66' }, vehicle: null, top: -5.9,
        lamps: (w) => [[w / 2, 1.7, -4.9, '#5dff95', 1.7]],
        build(g, b, w, h, lit, air) {
            land(g, w, h, '#241c3e'); strip(g, w, -5, -3, 0, '#443c63'); for (let x = -21; x < w + 20; x += 1.25) g.rect(x, -5, x + 0.035, -3, 0.003, '#352e52');
            g.rect(-1.15, -3, w + 1.15, h + 0.1, 0.003, '#39315a'); tiles(g, w, h, ['#544b78', '#4e4570', '#594f7e'], '#3c3460', { size: 1.25, gap: 0.02 });
            for (const [x, z, a] of [[1.4, 4.4, 0.6], [3.4, 0.4, -0.5], [2.2, 6.1, 0.2]]) times(3, (i) => g.group(x + i * 0.26, 0, z + (i % 2) * 0.12, () => g.rect(-0.16, -0.015, 0.16, 0.015, 0.012, '#352d55'), { ry: a + (i % 2) }));
            room(g, b, w, h, { off: 1.05, H: 1.8, lean: 0.4, wall: '#6a4468', cap: '#877fae', base: '#463761', mass: '#241c3e', bricks: ['#80527a', '#5b3a5c', '#8d5c80'], front: 0.32, post: '#7b739f' });
            backWall(g, b, w, -5, 1.75, '#5d4570', '#877fae', '#3f3358', '#241c3e', ['#6f5282', '#4f3a62']);
            // Pflanzenregale unter Wuchslampen
            for (const [z, len] of [[0.1, 3.1], [3.9, 3.1], [7.2, 1.6]]) sides((s) => { if (s && z > 7 && w < 5) return; P.rack(b, lit, air, s ? w + 0.62 : -0.62, z, len, { color: (s ? z < 2 : z > 2) ? '#c07bff' : '#ff5fd0' }); });
            air.halo(3.6, w / 2, 0.02, 4.6, '#a55cff', 0.32);
            // Kellertür mit Treppe, warmes Licht fällt herein
            const dx = w / 2 + 1.75; b.box(1.24, 1.62, 0.12, dx, 0, -4.98, '#a49cc8'); lit.box(0.96, 1.42, 0.05, dx, 0.02, -4.92, '#ffd58a'); times(4, (i) => b.box(1.02, 0.13 * (4 - i), 0.2, dx, 0, -4.8 + i * 0.2, i % 2 ? '#9a92c0' : '#aea6d2'));
            air.halo(2.1, dx, 0.03, -3.5, '#ffb45c', 0.75, { sz: 0.75 });
            P.neonLeaf(b, lit, air, w / 2 - 0.1, 1.2, -4.82, 0.5, { rx: -0.35 });
            // Rohre und Regal an der Rückwand
            for (const [y, c, r] of [[1.5, '#c77a4a', 0.07], [1.28, '#6f8fb0', 0.05]]) { b.rod([-16, y, -4.86], [dx - 0.75, y, -4.86], r, c); b.rod([dx + 0.75, y, -4.86], [w + 16, y, -4.86], r, c); }
            for (const x of [-0.7, 0.9]) b.cyl(0.1, 0.1, 0.1, x, 1.45, -4.86, '#e39a62', { seg: 8 });
            b.box(1.7, 0.06, 0.34, 0.55, 0.62, -4.8, '#a86f3c'); P.jars(b, -0.05, 0.68, -4.78, 4, 0.4, 0.85); P.barrel(b, -0.95, -4.55, '#5f8f6a'); P.crate(b, 0.55, -4.62, 0.85);
            for (const x of [-7, -3.8, w + 3.8, w + 7]) { P.tubeLight(b, lit, air, x - 1, x + 1, 1.05, -4.88, '#c07bff'); P.barrel(b, x + 1.6, -4.5, '#7a5fa8'); }
            // Nachbarräume
            sides((s) => times(3, (k) => { const x = s ? w + 4 + k * 3 : -4 - k * 3; g.rect(x - 1.15, -1.9, x + 1.15, h + 1, 1.67, '#39305c'); for (const z of [0, 3.6, 7.2]) b.group(0, 1.66, 0, () => lit.group(0, 1.66, 0, () => air.group(0, 1.66, 0, () => P.rack(b, lit, air, x, z, 2.8, { color: (k + s) % 2 ? '#c07bff' : '#ff5fd0' })))); }));
        },
    },
    // Halbdunkel, Arbeitslampe, offenes Rolltor zur Abendstraße
    garage: {
        bg: '#2a2444', light: { ...NIGHT, sky: '#fff0ea', ground: '#8c82b4', sun: '#ffdcae', power: 1.6 }, bench: { ...YELLOW, base: '#3d4a6b' }, vehicle: 'car', night: true, road: -7.5, top: -5.7,
        build(g, b, w, h, lit, air) {
            land(g, w, h, '#2c2747'); strip(g, w, -4.7, -3, 0, '#6a5674'); strip(g, w, -10.2, -4.7, -0.015, '#3f3658'); strip(g, w, -4.78, -4.66, 0.004, '#9a7f93'); strip(g, w, -11.6, -10.2, 0, '#6a5674');
            for (let x = -30; x < w + 30; x += 2) g.rect(x, -7.56, x + 1, -7.44, 0, '#c9a6b4');
            for (let x = -21; x < w + 20; x += 1.5) g.rect(x, -4.66, x + 0.04, -3, 0.003, '#584765');
            slab(g, w, h, '#454c6e'); for (let x = 1.5; x < w; x += 1.5) g.rect(x - 0.015, -3, x + 0.015, h, 0.007, '#3a4060'); for (let z = -1.5; z < h; z += 1.5) g.rect(0, z - 0.015, w, z + 0.015, 0.007, '#3a4060');
            // Parkplatz-Linien, Ölflecken, Abfluss
            for (const x of [1.35, w - 1.35]) g.rect(x - 0.05, 3.3, x + 0.05, h - 1.4, 0.009, '#e0b148'); g.rect(1.35, 3.25, w - 1.35, 3.35, 0.009, '#e0b148');
            for (const [x, z, r] of [[2.5, 5.2, 0.42], [2.9, 5.6, 0.25], [4.1, 0.1, 0.3]]) g.disc(r, x, 0.01, z, '#363b59', { sy: 0.75, seg: 9 });
            g.rect(w / 2 - 0.4, 0.55, w / 2 + 0.4, 0.75, 0.011, '#2b2f4a'); times(5, (i) => g.rect(w / 2 - 0.34 + i * 0.15, 0.58, w / 2 - 0.26 + i * 0.15, 0.72, 0.013, '#6b7296'));
            const hang = room(g, b, w, h, { off: 0.12, H: 1.8, lean: 0.46, wall: '#5a628a', cap: '#8a92ba', base: '#d98a3e', mass: '#2f2b4c', front: 0.34, post: '#d9573f' });
            // Werkzeugwand
            const tool = (z, y, i) => { const c = ['#ff6a4d', '#ffd23a', '#7fd0ff', '#e6e9f5'][i % 4]; b.box(0.05, 0.42, 0.08, 0.09, y, z, i % 2 ? '#c5cbe0' : '#8a5a34'); if (i % 3 === 0) b.box(0.07, 0.13, 0.27, 0.1, y + 0.36, z, c); else if (i % 3 === 1) b.torus(0.09, 0.035, 0.1, y + 0.47, z, c, { ry: Math.PI / 2, seg: 9 }); else b.box(0.06, 0.2, 0.15, 0.1, y - 0.1, z, c); };
            for (const [s, z] of [[0, 5], [1, -1.1], [1, 5.2], [0, -1]]) hang(s, z, () => { b.box(0.05, 1.05, 2.5, 0.03, 0.55, 0, s ? '#3e7a78' : '#b7774a'); times(7, (i) => tool(-1.02 + i * 0.34, 0.85, i + s)); });
            for (const [s, z] of [[0, 2.1], [1, 2.3], [0, 7.9], [1, 8]]) times(3, (i) => P.tyre(b, s ? w + 0.42 : -0.42, 0.62 + i * 0.2, z, 0.36));
            // Rolltor, halb eingerollt
            b.box(w + 0.7, 0.44, 0.5, w / 2, 2.3, -3.05, '#c94b3a', { r: 0.12 }); for (let i = 0; i < 3; i++) b.box(w + 0.3, 0.035, 0.52, w / 2, 2.4 + i * 0.12, -3.04, '#e8705a'); sides((s) => b.box(0.24, 2.4, 0.34, s ? w + 0.18 : -0.18, 0, -3.05, '#8a3a3c'));
            P.neonLeaf(b, lit, air, w / 2, 2.55, -2.82, 0.42, { frame: '#ffb347' });
            // Arbeitslampe
            sides((s) => { const x = s ? w - 0.28 : 0.28; b.rod([x, 0, 1.05], [x, 1.5, 1.05], 0.035, '#e0b148'); for (const k of [-1, 1]) b.rod([x, 0.5, 1.05], [x + k * 0.22, 0, 1.2], 0.025, '#e0b148'); b.box(0.44, 0.32, 0.16, x, 1.45, 1.08, '#ffd23a', { rx: 0.3 }); lit.box(0.34, 0.22, 0.03, x, 1.48, 1.19, '#fff6cf', { rx: 0.3 }); air.halo(1.2, x, 1.5, 1.35, '#ffb04a', 0.7, { rx: 0.5 }); });
            air.halo(4.2, w / 2, 0.02, 3.2, '#ff9d3c', 0.42, { sz: 1.05 }); air.halo(3.4, w / 2, 0.02, -4, '#ff7a5c', 0.45, { sz: 0.45 });
            // Alter Bus und Laterne an der Straße
            b.group(w - 1.15, 0, -5.45, () => { P.VEHICLES.van(b); b.box(2.92, 0.36, 1.32, 0, 0.24, 0, '#2fae8f', { r: 0.08 }); });
            P.barrel(b, 0.35, -5.25, '#d9573f'); hempPot(b, 1.15, -5.2, '#8a92ba', 1);
            hempPot(b, w - 0.4, -1.7, '#d9573f', 0.95); hempPot(b, 0.4, -1.7, '#d9573f', 0.95);
            houses(b, w, ['#6b4a70', '#7f5470', '#574a7c'], lit, '#8f7596'); roofs(b, lit, air, w, h, 1.62, ['#3f3960', '#48406a', '#393d66']);
        },
    },
    // Heller Tag, Hanfreihen, rote Scheune, Landstraße
    farm: {
        bg: '#86c558', light: DAY, bench: { ...YELLOW, base: '#8c4a35', alt: '#fffaf0' }, vehicle: 'tractor', speed: 2.4, top: -5.5,
        build(g, b, w, h) {
            land(g, w, h, '#86c558'); strip(g, w, -4.6, -3, 0, '#dcc48e'); strip(g, w, -8.5, -4.6, -0.01, '#a98a66'); for (const z of [-5.75, -7.35]) strip(g, w, z - 0.24, z + 0.24, 0, '#977855'); strip(g, w, -4.72, -4.5, 0.004, '#74b34a'); strip(g, w, -8.65, -8.35, 0.004, '#74b34a');
            for (let x = -24, i = 0; x < w + 24; x += 0.85, i++) b.cone(0.09, 0.2 + hash(i) * 0.14, x + hash(i * 3) * 0.4, 0, -4.62 - (i % 2) * 0.06, '#5fa83c', { seg: 4 });
            planks(g, w, h, ['#e0b274', '#d8a868', '#e7bd82'], { along: 'z', k: 0.6, gap: '#b98a55' });
            times(34, (i) => { const x = 0.3 + hash(i * 1.7) * (w - 0.6), z = -2.8 + hash(i * 4.1) * (h + 2.6); g.group(x, 0, z, () => g.rect(-0.13, -0.016, 0.13, 0.016, 0.012, i % 2 ? '#f5dc8a' : '#c8a058'), { ry: i }); });
            // Hanfreihen auf dunkler Erde
            sides((s) => times(10, (r) => { const x = s ? w + 0.95 + r * 1.2 : -0.95 - r * 1.2; g.rect(x - 0.42, -2.5, x + 0.42, h + 7, 0.002, '#7a5236'); g.rect(x - 0.24, -2.5, x + 0.24, h + 7, 0.006, '#8b6141'); for (let z = -2.1 + (r % 2) * 0.4, k = 0; z < h + 6.6; z += r < 2 ? 0.92 : 1.15, k++) if (!(r < 1 && ((!s && k === 2) || (s && k === 1)))) hemp(b, x, z, 0.92 + hash(z + r) * 0.2, r < 2 ? 'big' : 'far'); }));
            P.scarecrow(b, -0.82, 0, 1.12); P.hay(b, w + 0.82, -1.15, 0.5, 0.95);
            // Weißer Zaun, rote Scheunenfront mit weißem X
            sides((s) => { const x = s ? w + 0.14 : -0.14; for (let z = -2.7; z <= h + 0.1; z += 1.17) b.box(0.13, 0.66, 0.13, x, 0, z, '#fff8ea'); for (const y of [0.24, 0.48]) b.box(0.07, 0.11, h + 2.8, x, y, h / 2 - 1.35, '#fff8ea'); });
            for (let x = 0; x <= w + 0.05; x += w / 6) b.box(0.13, 0.5, 0.13, x, 0, h + 0.16, '#fff8ea'); for (const y of [0.16, 0.35]) b.box(w, 0.1, 0.07, w / 2, y, h + 0.16, '#fff8ea');
            sides((s) => { const x = s ? w + 0.28 : -0.28; b.box(0.62, 2.35, 0.3, x, 0, -3, '#c8402f'); for (const y of [0.05, 0.95]) { b.box(0.62, 0.09, 0.04, x, y, -2.83, '#fff8ea'); for (const k of [-1, 1]) b.box(0.07, 0.95, 0.03, x, y + 0.03, -2.835, '#fff8ea', { rz: k * 0.55 }); } });
            b.plate('gable', [[-w / 2 - 0.65, 0], [w / 2 + 0.65, 0], [w / 2 + 0.65, 0.12], [0, 1.25], [-w / 2 - 0.65, 0.12]], 0.24, w / 2, 2.4, -3, '#c8402f', { rx: -0.25 });
            for (const s of [-1, 1]) b.rod([w / 2, 3.61, -3.12], [w / 2 + s * (w / 2 + 0.75), 2.47, -2.93], 0.09, '#fff8ea'); b.box(w + 1.3, 0.1, 0.1, w / 2, 2.35, -2.86, '#fff8ea'); P.leaf7(b, 0.62, w / 2, 2.8, -2.88, '#ffd23a', { rx: -0.35 });
            hempPot(b, 0.36, -1.7, '#c9764f', 0.9); hempPot(b, w - 0.36, -1.7, '#c9764f', 0.9);
            // Scheunen und Bäume für breite Bildschirme
            for (const [x, z] of [[-9.5, -11.6], [w + 8, -11.8]]) { b.box(5, 2, 3.6, x, 0, z, '#c8402f'); for (const k of [-1, 1]) b.box(5.3, 0.14, 2.3, x, 2.42, z + k * 0.95, '#7d8596', { rx: k * 0.55 }); b.box(1.5, 1.4, 0.06, x, 0, z + 1.82, '#fff8ea'); b.box(1.3, 1.25, 0.08, x, 0, z + 1.83, '#a5322a'); }
            for (const [x, z] of [[-3.4, -10.6], [1.5, -11], [w + 2.5, -10.7], [w + 14, -11], [-15, -11]]) P.tree(b, x, z, 1.15, ['#8ccf3d', '#73b930', '#5fa526']);
        },
    },
    // Abend an der Gracht: grüne Wände, dunkles Holz, warme Lampen
    coffeeshop: {
        bg: '#1d2440', light: { ...NIGHT, sky: '#fff1e2', ground: '#a07a68', sun: '#ffdcae', power: 1.5, front: '#ffe2c4' }, bench: { ...YELLOW, top: '#f7cf7e', side: '#c58f49', base: '#4a2c2c', alt: '#f8e8cf', altSide: '#b99a80' }, vehicle: 'boat', night: true, puffs: false, speed: 1.2, road: -6.25, lane: 0.25, level: -0.12, top: -7,
        lamps: (w) => [[1.2, 2.5, -2.9, '#5dff95', 1.7]],
        build(g, b, w, h, lit, air) {
            land(g, w, h, '#252c4c'); strip(g, w, -5.15, -3, 0, '#5d5378');
            for (let x = -20, i = 0; x < w + 20; x += 0.42, i++) for (let z = -4.9; z < -3.1; z += 0.4) if (hash(x * 3 + z * 7) > 0.35) g.rect(x + 0.03 + (Math.round(z * 2.5) % 2) * 0.2, z + 0.03, x + 0.38 + (Math.round(z * 2.5) % 2) * 0.2, z + 0.36, 0.004, P.pick(['#6d628a', '#665b82', '#756992'], x + z));
            // Gracht mit Lichtern im Wasser
            strip(g, w, -8.2, -5.15, -0.02, '#27508c'); b.box(w + FAR * 2, 0.1, 0.16, w / 2, 0, -5.15, '#9d93bb'); strip(g, w, -10.3, -8.2, 0, '#5d5378');
            times(60, (i) => { const x = -20 + hash(i) * (w + 40), z = -5.4 - hash(i * 3.3) * 2.6; g.rect(x, z, x + 0.5 + hash(i * 2) * 0.6, z + 0.06, -0.012, i % 3 ? '#3f72b8' : '#ffc56e'); });
            for (let x = -14; x < w + 15; x += 3.5) air.halo(1.3, x, 0, -6.1, '#ffb45c', 0.4, { sx: 0.5, sz: 1.2 });
            for (const [x, ry, c] of [[0.75, 0.12, '#ef5a4a'], [2, -0.1, '#4fc3a0'], [w - 0.9, 0.1, '#ffc93a'], [w + 4, 0, '#7fb8ff'], [-3.5, 0.1, '#ff8fb8']]) P.bicycle(b, x, -4.88, ry, c);
            for (let x = -16.5; x < w + 17; x += 2.4) { b.cyl(0.07, 0.1, 0.42, x, 0, -5.12, '#3a3352', { seg: 7 }); b.ball(0.09, x, 0.46, -5.12, '#e8b93a', { seg: 6 }); }
            planks(g, w, h, ['#6a4542', '#613e3d', '#734c47'], { along: 'x', k: 0.5, gap: '#472c30' });
            // Teppich
            rug(g, 1.9, 4.6, w - 1.9, 8.8, '#d9a24a', '#7c3350'); times(9, (i) => { for (const z of [4.52, 8.88]) g.rect(2 + i * 0.36, z - 0.09, 2.12 + i * 0.36, z + 0.09, 0.01, '#f0dcb8'); });
            for (let z = 5.05; z < 8.6; z += 0.55) for (let x = 2.4; x < w - 2.1; x += 0.55) if (Math.hypot(x - w / 2, z - 6.7) > 1.05) g.disc(0.13, x, 0.019, z, Math.round((x + z) * 1.82) % 2 ? '#e0a950' : '#3f9c78', { seg: 4 });
            g.disc(0.95, w / 2, 0.02, 6.7, '#5f2540'); g.group(w / 2, 0.026, 7.1, () => P.leaf7(g, 0.82, 0, 0, 0, '#4fb47c', { rx: -Math.PI / 2 }), { sy: 0.1 });
            const hang = room(g, b, w, h, { off: 0.02, H: 1.85, lean: 0.46, wall: '#2c7a5c', cap: '#8a5240', base: '#6b3c30', mass: '#33293f', front: 0.34, post: '#6b3c30' });
            sides((s) => { hang(s, h / 2 - 1.4, () => b.box(0.05, 0.62, h + 3, 0.02, 0, 0, '#7d4936')); for (const [z, c] of [[2.4, '#ffb45c'], [6.2, '#ffb45c'], [9.6, '#ffb45c']]) { hang(s, z, () => { b.box(0.2, 0.05, 0.05, 0.1, 1.3, 0, '#e8b93a'); b.cone(0.17, 0.2, 0.22, 1.18, 0, '#e8b93a', { seg: 8 }); }); lit.ball(0.1, s ? w + 0.28 : -0.28, 1.08, z, '#fff0bd', { seg: 8 }); air.halo(1.25, s ? w + 0.1 : -0.1, 1, z + 0.2, c, 0.36, { rx: 0.4 }); }
                for (const [z, c] of [[0.4, '#ffc93a'], [4.3, '#ff7a5c'], [8, '#7fd0ff']]) hang(s, z, () => { b.box(0.05, 0.5, 0.66, 0.03, 0.85, 0, '#e8b93a'); b.box(0.06, 0.38, 0.54, 0.035, 0.91, 0, '#2a2440'); b.ball(0.13, 0.07, 1.08, 0, c, { sx: 0.2, seg: 7 }); }); });
            // Polsterbank für Gäste, Pflanzen
            sides((s) => { const x = s ? w - 0.3 : 0.3; b.box(0.5, 0.3, 1.7, x, 0.05, -0.2, '#c4633f', { r: 0.06 }); b.box(0.18, 0.62, 1.7, s ? w - 0.08 : 0.08, 0.05, -0.2, '#a84f34', { r: 0.05 }); for (const [z, c] of [[-0.75, '#ffc93a'], [0.3, '#3fae72']]) b.box(0.32, 0.26, 0.34, x + (s ? 0.02 : -0.02), 0.33, z, c, { r: 0.08, rz: s ? -0.35 : 0.35 }); hempPot(b, s ? w - 0.35 : 0.35, -1.7, '#e8dcc4', 0.95); });
            for (const z of [-1, 6.6]) air.halo(3.4, w / 2, 0.03, z, '#ffa85c', 0.16);
            // Vordach mit Neon
            b.box(w + 0.8, 0.5, 0.3, w / 2, 2.25, -3, '#24573f', { r: 0.04 }); b.box(w + 0.95, 0.09, 0.4, w / 2, 2.74, -3, '#e8b93a'); sides((s) => b.box(0.24, 2.3, 0.26, s ? w + 0.14 : -0.14, 0, -3, '#24573f', { r: 0.03 }));
            P.leaf7(lit, 0.42, 1.2, 2.47, -2.78, '#7dffa6', { rx: -0.5 }); air.halo(1.2, 1.2, 2.55, -2.5, '#5dff95', 0.5, { rx: 0.5 });
            // Schriftzug: Tasse und Dampf, dazu eine Leuchtleiste
            lit.group(w - 1.2, 2.33, -2.8, () => { lit.box(0.42, 0.26, 0.05, 0, 0, 0, '#ff9ad0'); lit.torus(0.1, 0.03, 0.26, 0.14, 0, '#ff9ad0', { seg: 9 }); for (const k of [-0.1, 0.1]) lit.box(0.035, 0.16, 0.04, k, 0.31, 0, '#ffe0f0'); }, { rx: -0.5 }); air.halo(0.9, w - 1.2, 2.55, -2.5, '#ff6fb5', 0.5, { rx: 0.5 });
            for (let x = 2; x < w - 1.75; x += 0.3) lit.ball(0.05, x, 2.5, -2.8, '#ffd98a', { seg: 6 });
            houses(b, w, ['#7a4a52', '#8a5a4a', '#5a4a72', '#4a5f72'], lit, '#a88f98'); roofs(b, lit, air, w, h, 1.66, ['#4a3550', '#54404f', '#3f3a5c']);
        },
    },
    // Glas, Sonne und überall Hanf
    treibhaus: {
        bg: '#9fce62', light: { sky: '#f4ffe9', ground: '#9fb27c', fill: 2.1, sun: '#fff6cf', power: 1.55 }, vehicle: 'tractor', speed: 2.4, top: -5.5,
        bench: { top: '#ffe08a', side: '#dfb060', base: '#5f8a4f', alt: '#fffaf0', altSide: '#d9d3c8' },
        build(g, b, w, h, lit, air) {
            land(g, w, h, '#9fce62'); strip(g, w, -4.6, -3, 0, '#e2cf9f'); strip(g, w, -8.8, -4.6, -0.01, '#b98d5e'); for (const z of [-5.9, -7.6]) strip(g, w, z - 0.25, z + 0.25, 0, '#a57a4d'); strip(g, w, -8.95, -8.6, 0.002, '#86b850'); strip(g, w, -4.75, -4.55, 0.002, '#86b850');
            tiles(g, w, h, '#e6f0d8', '#cfe2b8', { size: 1 }); g.rect(w / 2 - 0.09, 3, w / 2 + 0.09, h, 0.01, '#b5cf9a'); 
            // Beete unter Glas, links und rechts gleich weiter
            const glass = (x, z0, z1) => { for (let z = z0; z <= z1 + 0.05; z += 1.5) b.box(0.18, 1.1, 0.1, x, 0, z, '#ffffff'); b.box(0.14, 0.26, z1 - z0, x, 0, (z0 + z1) / 2, '#ffffff'); b.box(0.14, 0.09, z1 - z0 + 0.1, x, 1.06, (z0 + z1) / 2, '#ffffff'); air.box(0.04, 0.8, z1 - z0, x, 0.26, (z0 + z1) / 2, '#28503c'); };
            sides((s) => { times(9, (r) => { const x = s ? w + 0.78 + r * 1.25 : -0.78 - r * 1.25; g.rect(x - 0.45, -2.6, x + 0.45, h + 1, 0.002, '#7d5636'); b.box(0.9, 0.16, 0.08, x, 0, -2.6, '#f2f6ea'); for (let z = -2.1, k = 0; z < h + 0.7; z += 0.9, k++) hemp(b, x, z, 0.95 + hash(z * 3 + r) * 0.18, r > 1 ? 'far' : hash(r * 3 + k) > 0.86 ? 'deep' : 'big'); });
                glass(s ? w + 0.12 : -0.12, -3, h); for (const k of [2, 4, 6, 8]) glass(s ? w + 0.15 + k * 1.25 : -0.15 - k * 1.25, -3, h + 1); b.box(0.24, 2.1, 0.24, s ? w + 0.12 : -0.12, 0, -3, '#ffffff'); });
            b.box(w, 0.26, 0.16, w / 2, 0, h + 0.1, '#ffffff'); 
            // Giebel mit hängenden Pflanzen
            b.rod([-0.1, 2.1, -3], [w / 2, 3, -3], 0.075, '#ffffff'); b.rod([w + 0.1, 2.1, -3], [w / 2, 3, -3], 0.075, '#ffffff'); b.rod([-0.1, 2.1, -3], [w + 0.1, 2.1, -3], 0.06, '#ffffff');
            for (const x of [w * 0.25, w * 0.75]) b.rod([x, 2.1, -3], [x, 2.55, -3], 0.045, '#ffffff'); b.box(1.5, 0.95, 0.09, w / 2, 2.05, -2.95, '#2f8f4a', { r: 0.04, rx: -0.4 }); P.leaf7(b, 0.62, w / 2, 2.36, -2.78, '#f4ffe0', { rx: -0.4 });
            for (const x of [0.75, 1.75, w - 1.75, w - 0.75]) { b.rod([x, 2.1, -3], [x, 1.98, -3], 0.015, '#8a5a34', { seg: 4 }); b.cyl(0.15, 0.1, 0.15, x, 1.98, -3.05, '#d98a5a', { seg: 7 }); hemp(b, x, -3.05, 0.5, 'small', 2.08); }
            sides((s) => { for (const [i, z] of [-1.7, -0.8, 0.1].entries()) hempPot(b, s ? w - 0.4 : 0.4, z, i % 2 ? '#ffffff' : '#d98a5a', 0.9); });
            for (const [x, z] of [[-9, -11.5], [-3, -12], [4, -11.6], [w + 4, -12], [w + 10, -11.6]]) P.tree(b, x, z, 1.2, ['#a3cf4a', '#86b838', '#6fa12c']);
        },
    },
    // Verlassene Station, Graffiti, Neonröhren, ausrangierter Zug
    ubahn: {
        bg: '#171d33', light: { ...NIGHT, sky: '#e6f2ff', ground: '#7f8fc0' }, vehicle: 'train', night: true, puffs: false, speed: 7, road: -6.45, top: -5.9,
        bench: { top: '#ffd873', side: '#d6a548', base: '#3a4568', alt: '#eaf2ff', altSide: '#a9b8d8' },
        lamps: (w) => [[w / 2 - 0.95, 2.6, -2.9, '#5dff95', 1.5, 2.2]],
        build(g, b, w, h, lit, air) {
            land(g, w, h, '#1f2743'); strip(g, w, -4.9, -3, 0, '#4b5a86'); strip(g, w, -4.82, -4.6, 0.006, '#e0b13c'); strip(g, w, -8.2, -4.9, -0.02, '#2a2a40');
            for (let x = -22; x < w + 22; x += 1) g.rect(x, -4.6, x + 0.03, -3, 0.004, '#3c4a72');
            for (let x = -26; x < w + 26; x += 0.8) g.rect(x, -7.6, x + 0.36, -5.15, -0.01, '#453c4c'); for (const z of [-7.1, -5.5]) strip(b, w, z, z + 0.12, 0.07, '#8d9ac0'); strip(g, w, -11.5, -8.2, 0, '#3d4a72');
            tiles(g, w, h, ['#4a5a88', '#445380', '#50618f'], '#354268', { size: 1, gap: 0.025 });
            // fehlende Fliesen, Ranken
            for (const [x, z] of [[2, 4], [4, 9], [5, 6], [1, 0], [3, 7]]) { g.rect(x + 0.03, z + 0.03, x + 0.97, z + 0.97, 0.009, '#38456c'); g.rect(x + 0.12, z + 0.2, x + 0.5, z + 0.5, 0.011, '#2f3a5e'); }
            for (let x = -21; x < w + 20; x += 1) for (let z = -3; z < h + 7; z += 1) if (x < -1 || x >= w + 1) g.rect(x + 0.03, z + 0.03, x + 0.97, z + 0.97, -0.02, '#283253');
            const hang = room(g, b, w, h, { off: 0.03, H: 2, lean: 0.46, wall: '#5f74a6', cap: '#93a5d2', base: '#e0823c', mass: '#232b49', front: 0.35, post: '#e0823c' });
            // Fliesenfugen und Graffiti
            const tag = (kind, c1, c2) => { const o = { ry: Math.PI / 2 };
                if (kind === 0) { b.ball(0.5, 0.02, 0.85, 0, c1, { sx: 0.05, sy: 0.85, sz: 1.5, seg: 8 }); b.ball(0.32, 0.04, 0.9, 0.25, c2, { sx: 0.05, seg: 7 }); b.ball(0.2, 0.05, 0.95, -0.4, '#ffffff', { sx: 0.05, seg: 7 }); }
                if (kind === 1) { b.box(0.03, 0.75, 1.5, 0.015, 0.5, 0, c2); P.leaf7(b, 0.72, 0.06, 0.8, 0, c1, o); }
                if (kind === 2) { b.plate('bolt', [[-0.1, 0.55], [0.35, 0.55], [0.12, 0.12], [0.4, 0.12], [-0.25, -0.6], [-0.05, -0.05], [-0.35, -0.05]], 0.03, 0.05, 0.9, 0, c1, o); b.ball(0.55, 0.01, 0.9, 0, c2, { sx: 0.03, sz: 1.2, seg: 7 }); }
                if (kind === 3) { b.plate('krone', [[-0.6, -0.35], [0.6, -0.35], [0.7, 0.4], [0.3, 0], [0, 0.5], [-0.3, 0], [-0.7, 0.4]], 0.03, 0.04, 0.9, 0, c1, o); b.box(0.04, 0.12, 1.25, 0.03, 0.42, 0, c2); } };
            sides((s) => { const len = h + 3; hang(s, h / 2 - 1.5, () => { for (const y of [0.45, 0.85, 1.25, 1.65]) b.box(0.012, 0.02, len, 0.004, y, 0, '#4e6292'); for (let z = -len / 2 + 0.5; z < len / 2; z += 0.8) b.box(0.012, 2, 0.02, 0.004, 0, z, '#4e6292'); });
                [[-1.5, 0, '#ff5fa8', '#ffd23a'], [1.4, 1, '#5dff95', '#6a3fc0'], [4.4, 2, '#ffd23a', '#ff5fa8'], [7.4, 3, '#39d3e0', '#ff5fa8'], [10.4, 1, '#ffd23a', '#c0337a']].forEach(([z, k, c1, c2], i) => hang(s, z, () => tag(s ? (k + 2) % 4 : k, s ? c2 : c1, s ? c1 : c2)));
                for (const z of [0, 3, 6, 9]) { const x = s ? w + 0.82 : -0.82, c = z === 6 && s ? '#ff8ad8' : '#8fe9ff'; b.box(0.14, 0.09, 1.7, x, 1.78, z, '#2c3654'); lit.box(0.09, 0.07, 1.55, s ? x - 0.05 : x + 0.05, 1.84, z, c); air.halo(1.5, s ? x - 0.1 : x + 0.1, 1.93, z, c, 0.5, { sx: 0.75 }); air.halo(2, s ? w : 0, 0.03, z + 1.1, c, 0.28); } });
            // Stationsschild
            b.box(3, 0.6, 0.12, w / 2, 2.25, -2.95, '#1f3f8f', { rx: -0.45, r: 0.02 }); b.box(3.1, 0.07, 0.1, w / 2, 2.2, -2.9, '#ffffff', { rx: -0.45 }); P.leaf7(lit, 0.42, w / 2 - 0.95, 2.45, -2.8, '#8dffb4', { rx: -0.45 }); times(5, (i) => lit.box(0.26, 0.13, 0.03, w / 2 - 0.35 + i * 0.36, 2.47, -2.84, '#eaf4ff', { rx: -0.45 }));
            b.box(w + 0.4, 0.12, 0.12, w / 2, 2.2, -3.05, '#93a5d2'); sides((s) => { b.box(0.3, 2.3, 0.3, s ? w + 0.14 : -0.14, 0, -3.05, '#e0823c', { r: 0.03 }); hempPot(b, s ? w - 0.4 : 0.4, -1.7, '#6f86c0', 0.95, 'night'); P.bench(b, s ? w - 0.3 : 0.3, -0.2, s ? -Math.PI / 2 : Math.PI / 2, '#e0823c'); });
            b.box(0.7, 1, 0.45, w - 0.55, 0, h - 0.3, '#c0337a', { r: 0.03 }); lit.box(0.5, 0.02, 0.2, w - 0.55, 1.01, h - 0.28, '#8fe9ff'); P.crate(b, 0.55, h - 0.38, 0.95);
            air.halo(3.6, w / 2, 0.02, 0.2, '#7fd4ff', 0.24); air.halo(3.8, w / 2, 0.02, 6.4, '#7fa4ff', 0.28);
            for (const x of [-4.5, -9, w + 4.5, w + 9]) for (const z of [0.5, 6, 11.5]) { b.box(0.8, 2, 0.8, x, 1.7, z, '#4b5a86', { r: 0.05 }); b.box(0.84, 0.3, 0.84, x, 2.5, z, '#e0823c'); air.halo(2.4, x + 1.6, 1.82, z, '#7fd4ff', 0.25); }
            times(9, (i) => { const x = -14 + i * 4; b.box(3.7, 1.6, 0.3, x, 0, -11.7, '#56699a'); if (i % 2) lit.box(2.2, 0.09, 0.05, x, 1.3, -11.5, '#8fe9ff'); else b.ball(0.6, x, 0.75, -11.55, P.pick(['#ff5fa8', '#5dff95', '#ffd23a'], i), { sx: 1.6, sz: 0.05, seg: 8 }); });
        },
    },
    // Dämmerung auf der Wiese: Zelte, Bühne, Wimpel
    festival: {
        bg: '#2c3a63', light: { sky: '#ffe9f2', ground: '#8a86c4', fill: 1.95, sun: '#ffc99a', power: 1.65, front: '#ffd0e4', face: 0.45 }, vehicle: null, top: -7,
        bench: { ...YELLOW, base: '#7a4030' },
        lamps: (w) => [0, 1, 2, 3, 4].map((i) => [w / 2 - 2.6 + i * 1.3, 2.1, -5.7, ['#ff4f6a', '#ffd23a', '#4dff8a', '#5fb4ff', '#d070ff'][i], 1.5, 1.4 + i * 0.3]),
        build(g, b, w, h, lit, air) {
            land(g, w, h, '#2b5d60'); strip(g, w, -4.9, -3, 0, '#5c5a88'); times(60, (i) => { const x = -18 + hash(i) * (w + 36), z = -4.8 + hash(i * 3) * 1.6; g.disc(0.12 + hash(i * 2) * 0.12, x, 0.004, z, i % 2 ? '#6b6998' : '#504e79', { seg: 6 }); });
            slab(g, w, h, '#377d63'); for (let z = -3, i = 0; z < h; z += 1.5, i++) if (i % 2) g.rect(0, z, w, Math.min(h, z + 1.5), 0.006, '#3e886c');
            times(80, (i) => { const x = -9 + hash(i) * (w + 18), z = -2.8 + hash(i * 2.7) * (h + 8), inside = x > -0.2 && x < w + 0.2 && z < h; if (inside && i % 2) return; g.group(x, inside ? 0.01 : 0, z, () => { for (const k of [-0.5, 0, 0.5]) g.rect(-0.02 + k * 0.12, -0.12, 0.02 + k * 0.12, 0.06, 0, inside ? '#54a38c' : '#3a7a7c'); }, { ry: hash(i) }); });
            // Zertretenes Konfetti
            times(46, (i) => g.group(0.2 + hash(i * 5) * (w - 0.4), 0, -2.8 + hash(i * 7) * (h + 2.6), () => g.rect(-0.05, -0.03, 0.05, 0.03, 0.012, [...RASTA, '#ff8fd0', '#ffffff'][i % 5]), { ry: i }));
            // Bühne mit Boxen und Scheinwerfern
            const m = w / 2; b.box(7.4, 0.5, 2.6, m, 0, -6.5, '#4a3f78'); b.box(7.5, 0.08, 2.7, m, 0.5, -6.5, '#7d6fb8'); b.box(7.6, 0.4, 0.06, m, 0.04, -5.17, '#332a58'); times(12, (i) => lit.box(0.42, 0.08, 0.03, m - 3.3 + i * 0.6, 0.2, -5.12, RASTA[i % 3]));
            b.box(6, 1.9, 0.15, m, 0.5, -7.4, '#3a2f66'); P.leaf7(lit, 1.1, m, 1.2, -7.2, '#6dff9a', { rx: -0.2 });
            for (const s of [-1, 1]) { P.speaker(b, m + s * 3.1, -5.55, 0.95, '#2b2548', '#9a90d8', 0.55); P.speaker(b, m + s * 2.35, -5.75, 0.7, '#2b2548', '#ff8fd0', 0.55); b.box(0.16, 2.6, 0.16, m + s * 3.72, 0, -5.4, '#9a90c8'); }
            b.box(1.5, 0.6, 0.55, m, 0.55, -5.75, '#e2465a', { r: 0.04 }); for (const k of [-0.42, 0.42]) { b.cyl(0.25, 0.25, 0.04, m + k, 1.15, -5.72, '#1d1a30', { seg: 12 }); b.cyl(0.08, 0.08, 0.05, m + k, 1.16, -5.72, '#ffd23a', { seg: 8 }); }
            b.box(7.6, 0.14, 0.14, m, 2.55, -5.4, '#9a90c8'); [0, 1, 2, 3, 4].forEach((i) => { const c = ['#ff4f6a', '#ffd23a', '#4dff8a', '#5fb4ff', '#d070ff'][i], x = m - 2.6 + i * 1.3; b.cyl(0.13, 0.17, 0.24, x, 2.25, -5.4, '#26213f', { seg: 8 }); lit.cyl(0.13, 0.13, 0.03, x, 2.22, -5.38, c, { seg: 8 }); air.beam(x, 0.1, 2.2, -5.05, 1.9, 0.3, c, 0.5, (i - 2) * -0.5); air.halo(1.5, m + (i - 2) * 1.35, 0.03, -4, c, 0.42, { sz: 0.8 }); });
            // Zelte dicht neben dem Laden
            const cs = [['#ff7a5c', '#fff0d8'], ['#ffc93a', '#fff0d8'], ['#4fb4e8', '#fff0d8'], ['#a46be0', '#fff0d8'], ['#3fbf7a', '#fff0d8']];
            sides((s) => { for (const [i, z] of [0.2, 4.4, 8.6].entries()) P.tent(b, s ? w + 1.25 : -1.25, z, ...cs[(i + s * 2) % 5], 1.05); for (const z of [2.3, 6.5, 10.7]) { const x = s ? w + 0.55 : -0.55; b.rod([x, 0, z], [x, 0.95, z], 0.035, '#8a5a34'); lit.ball(0.13, x, 1.02, z, '#ffe09a', { seg: 8, sy: 1.25 }); air.halo(1.1, x, 1.05, z + 0.15, '#ffa845', 0.42, { rx: 0.5 }); air.halo(1.5, x, 0.03, z, '#ffa845', 0.4); }
                times(10, (i) => { const x = (s ? w + 4.6 : -4.6) + (s ? 1 : -1) * (i % 3) * 3.4, z = -0.8 + Math.floor(i / 3) * 4.2; P.tent(b, x, z, ...cs[(i * 2 + s) % 5], 1.1, hash(i + s) - 0.5); air.halo(1.6, x, 0.02, z + 2, '#ffa845', 0.35); }); });
            // Wimpel in Rot, Gelb, Grün
            for (const x of [-0.12, m, w + 0.12]) { b.cyl(0.05, 0.06, x === m ? 2.5 : 2.35, x, 0, -3, '#b98a5a', { seg: 6 }); b.ball(0.1, x, x === m ? 2.52 : 2.37, -3, '#ffd23a', { seg: 6 }); }
            P.string(b, -0.12, m, 2.35, -3, RASTA, { step: 0.36, sag: 0.16 }); P.string(b, m, w + 0.12, 2.35, -3, RASTA, { step: 0.36, sag: 0.16 });
            sides((s) => { const x = s ? w + 0.04 : -0.04; for (let z = -2.2; z < h; z += 1.9) b.cyl(0.045, 0.05, 0.6, x, 0, z, '#b98a5a', { seg: 6 }); for (let z = -2.8, i = 0; z < h - 0.1; z += 0.34, i++) b.box(0.05, 0.13, 0.26, x, 0.42, z, RASTA[i % 3]); hempPot(b, s ? w - 0.4 : 0.4, -1.7, '#e2465a', 0.9); });
            for (let x = 0; x < w; x += 0.34) b.box(0.26, 0.13, 0.05, x + 0.17, 0.4, h + 0.14, RASTA[Math.round(x * 3) % 3]); for (const x of [0, w / 2, w]) b.cyl(0.045, 0.05, 0.6, x, 0, h + 0.14, '#b98a5a', { seg: 6 });
            air.halo(3.8, m, 0.03, 0, '#ff6fb0', 0.13); air.halo(4.2, m, 0.03, 7, '#ffa870', 0.12);
            for (const [x, z] of [[-9, -10.5], [-4, -11.5], [w + 4.5, -11.2], [w + 9.5, -10.6], [w + 15, -11]]) P.tree(b, x, z, 1.3, ['#3f8f7a', '#2f7568', '#28655e']);
        },
    },
    // Tiefes Grün, Holzdeck, Fluss mit Wasserfall, versteckte Pflanzung
    dschungel: {
        bg: '#175540', light: { sky: '#f2ffe6', ground: '#6fa06a', fill: 1.95, sun: '#fff0b8', power: 1.65 }, vehicle: 'canoe', puffs: false, speed: 1.3, road: -5.65, lane: 0.05, level: -0.08, top: -7,
        bench: { ...YELLOW, base: '#7a4c2b' },
        build(g, b, w, h, lit, air) {
            land(g, w, h, '#1d6146'); strip(g, w, -4.8, -3, 0, '#8a6a45'); for (let x = -22, i = 0; x < w + 22; x += 0.55, i++) g.rect(x, -4.72, x + 0.5, -3.05, 0.005, ['#9d7350', '#926a49', '#a87d58'][i % 3]);
            strip(g, w, -6.6, -4.75, -0.02, '#1fa0a0'); strip(g, w, -4.95, -4.75, -0.015, '#6fd8c8');
            times(44, (i) => { const x = -18 + hash(i) * (w + 36), z = -5 - hash(i * 3.3) * 1.35; g.rect(x, z, x + 0.4 + hash(i) * 0.6, z + 0.06, -0.01, '#6fdcd0'); });
            // Felsen mit Wasserfall
            for (let x = -20, i = 0; x < w + 20; x += 1.3, i++) { const fall = Math.abs(x - 1.7) < 1; b.rock(0.95, x, fall ? -0.1 : 0.35, -7, P.pick(['#5d7a74', '#4f6c68', '#6b8a80'], i), { seed: i, sy: 1.1, bump: 0.16, sz: 0.8 }); if (!fall) b.rock(0.5, x + 0.4, 0.15, -6.5, '#3f8a56', { seed: i + 4, sy: 0.7 }); }
            b.box(1.5, 1.25, 0.5, 1.6, -0.1, -6.6, '#5fd0dc', { r: 0.1 }); times(5, (i) => b.box(0.12, 1.22 - (i % 2) * 0.3, 0.05, 1 + i * 0.3, 0, -6.34, i % 2 ? '#ffffff' : '#b8f4f4')); strip(g, 0, -9, -6.6, 0.9, '#1d6146'); b.box(1.5, 0.05, 2.4, 1.6, 1.13, -7.8, '#5fd0dc');
            times(7, (i) => b.rock(0.16 + (i % 3) * 0.05, 0.85 + i * 0.25, -0.03, -6.2 + (i % 2) * 0.12, '#f4ffff', { seed: i, sy: 0.7 }));
            planks(g, w, h, ['#86603f', '#7c5839', '#906948'], { along: 'x', k: 0.55, gap: '#523a28' });
            sides((s) => { const x = s ? w + 0.06 : -0.06; for (let z = -2.8; z <= h + 0.1; z += 1.85) { b.cyl(0.09, 0.1, 0.62, x, 0, z, '#7a4c2b', { seg: 7 }); b.cyl(0.1, 0.1, 0.05, x, 0.6, z, '#d8b27a', { seg: 7 }); } b.rod([x, 0.46, -2.8], [x, 0.46, h], 0.045, '#d9b36a'); });
            for (let x = 0; x <= w + 0.1; x += w / 4) b.cyl(0.09, 0.1, 0.5, x, 0, h + 0.14, '#7a4c2b', { seg: 7 }); b.rod([0, 0.36, h + 0.14], [w, 0.36, h + 0.14], 0.045, '#d9b36a');
            // Große Blätter ragen von den Seiten herein
            const big = (x, z, s, ry, c1, c2) => b.group(x, 0, z, () => { times(7, (i) => b.group(0, 0.25 + (i % 3) * 0.2, 0, () => { for (const [k, c] of [[-1, c1], [1, c2]]) b.plate(`dsch${k}`, [[0, 0], [k * 0.24, 0.3], [k * 0.27, 0.75], [k * 0.14, 1.15], [0, 1.4]].slice(0), 0.04, 0, 0, 0, c, { rx: Math.PI / 2 - 0.45, ry: k * 0.12 }); }, { ry: (i / 7) * Math.PI * 2 })); }, { s, ry });
            const T = [['#2f9a52', '#46b866'], ['#1f8566', '#35a380'], ['#5fae3a', '#7cc94e']];
            sides((s) => { for (const [i, z] of [-1.9, 1.6, 5.1, 8.6, 12.2].entries()) big(s ? w + 1.05 : -1.05, z, 0.95 + hash(i + s) * 0.25, i, ...T[(i + s) % 3]); for (const z of [-0.2, 0.6, 3, 3.8, 6.5, 7.3, 10, 10.8]) hemp(b, s ? w + 0.68 : -0.68, z, 0.95, hash(z + s) > 0.6 ? 'deep' : 'big');
                times(26, (i) => { const x = (s ? w + 2.6 : -2.6) + (s ? 1 : -1) * hash(i * 3) * 11, z = -2 + hash(i * 5) * (h + 6); if (i % 3) hemp(b, x, z, 1.1, 'far'); else big(x, z, 1.4, i, ...T[i % 3]); }); times(8, (i) => P.tree(b, (s ? w + 4 : -4) + (s ? 1 : -1) * (i % 3) * 3.8, 0.5 + i * 1.9, 1.4, ['#3fa65a', '#2a8a4c', '#1f7446'])); });
            // Eingang aus Holz mit Lianen
            sides((s) => b.cyl(0.13, 0.16, 2.35, s ? w + 0.1 : -0.1, 0, -2.95, '#7a4c2b', { seg: 7 })); b.rod([-0.4, 2.3, -2.95], [w + 0.4, 2.3, -2.95], 0.12, '#96643a');
            times(15, (i) => { const x = -0.1 + i * (w + 0.2) / 14; if (Math.abs(x - w / 2) < 0.8) return; b.rock(0.17, x, 2.38, -2.9, i % 2 ? '#3f9a4a' : '#5fb850', { seed: i, det: 0 }); if (i % 5 === 1) b.rock(0.09, x, 2.52, -2.8, '#ff7fb0', { det: 0 }); });
            b.box(1.45, 0.85, 0.09, w / 2, 2.15, -2.85, '#8a5a34', { r: 0.03, rx: -0.4 }); P.leaf7(b, 0.55, w / 2, 2.42, -2.7, '#ffe27a', { rx: -0.4 });
            sides((s) => { P.crate(b, s ? w - 0.4 : 0.4, -0.4, 0.95, null, 1.57); hemp(b, s ? w - 0.4 : 0.4, -0.4, 0.75, 'small', 0.3); hempPot(b, s ? w - 0.38 : 0.38, -1.7, '#c98a5a', 0.95); });
            for (const [x, z] of [[2.2, 0.6], [w - 1.6, 5], [2.6, 8.4]]) air.halo(1.5, x, 0.02, z, '#e6f08a', 0.13, { sx: 0.7 });
        },
    },
    // Dunkle Kacheln, grüne Tanks, Warnstreifen
    labor: {
        bg: '#111b2b', light: { ...NIGHT, sky: '#e4fff4', ground: '#6f9ab0', sun: '#f3ffe9' }, vehicle: null, top: -5.9,
        bench: { top: '#ffd873', side: '#d1a24a', base: '#2f4a5e', alt: '#e6f6f4', altSide: '#9dbcc4' },
        lamps: (w) => [0, 1, 2, 3].map((i) => [w / 2 - 3 + i * 2, 0.95, -4.4, '#4dff9a', 1.5, 0.6]),
        build(g, b, w, h, lit, air) {
            land(g, w, h, '#182538'); strip(g, w, -5, -3, 0, '#34475f'); for (let x = -21; x < w + 20; x += 1) g.rect(x, -5, x + 0.03, -3, 0.003, '#28384e');
            tiles(g, w, h, ['#3a4f68', '#364a62', '#3f556f'], '#26364b', { size: 1, gap: 0.02 });
            for (let x = 0, i = 0; x < w - 0.01; x += 0.25, i++) g.rect(x, -3.02, x + 0.25, -2.8, 0.01, i % 2 ? '#1c2331' : '#f2c230');
            // Leuchtlinien im Boden und Wappen
            for (const x of [1.42, w - 1.42]) { lit.rect(x - 0.025, 3, x + 0.025, h - 1.3, 0.012, '#3fe08a'); air.halo(1, x, 0.02, 6.5, '#3fe08a', 0.35, { sx: 0.5, sz: 4 }); }
            g.ring(0.95, 1.05, w / 2, 0.012, 6.2, '#5a7694'); g.group(w / 2, 0.012, 6.5, () => P.leaf7(g, 0.95, 0, 0, 0, '#5a7694', { rx: -Math.PI / 2 }), { sy: 0.1 });
            const hang = room(g, b, w, h, { off: 0.02, H: 1.9, lean: 0.46, wall: '#46607c', cap: '#7f9cba', base: '#f2c230', mass: '#182538', front: 0.34, post: '#f2c230' });
            backWall(g, b, w, -5.55, 1.8, '#2f435b', '#7f9cba', '#f2c230', '#182538'); strip(g, w, -5.6, -5, 0.002, '#2b3c53');
            for (let x = -15, i = 0; x < w + 15; x += 2, i++) { const tx = w / 2 - 15 + i * 2; P.tank(b, lit, air, tx, -5.05, 1, i % 4 === 1 ? '#c07bff' : '#4dff9a'); b.rod([tx, 1.6, -5.1], [tx + 1, 1.62, -5.35], 0.05, '#5fd0a0'); b.rod([tx + 1, 1.62, -5.35], [tx + 2, 1.6, -5.1], 0.05, '#5fd0a0'); }
            // Kabel, Anzeigen, Kolben an den Wänden
            sides((s) => { for (const [y, c] of [[1.62, '#ff6a4d'], [1.5, '#4fc3ff'], [1.38, '#ffd23a']]) hang(s, h / 2 - 1.4, () => b.box(0.06, 0.06, h + 3, 0.03, y, 0, c)); for (const z of [-1.4, 1, 3.4, 5.8, 8.2, 10.6]) { hang(s, z, () => { b.box(0.08, 0.72, 1.1, 0.03, 0.5, 0, '#22324a', { r: 0.02 }); }); lit.group(s ? w + 0.02 : -0.02, 0, z, () => { const k = Math.round(z * 10) % 3; if (k) times(5, (i) => lit.box(0.03, 0.1 + hash(z + i) * 0.36, 0.11, 0.08, 0.6, -0.36 + i * 0.18, i % 2 ? '#4dff9a' : '#39d3e0')); else { lit.box(0.03, 0.05, 0.85, 0.08, 0.95, 0, '#4dff9a'); lit.box(0.03, 0.05, 0.6, 0.08, 0.8, 0.1, '#ff8ad8'); lit.box(0.03, 0.05, 0.75, 0.08, 0.65, -0.05, '#4dff9a'); } }, { ry: s ? Math.PI : 0, rz: 0.46 }); air.halo(0.9, s ? w + 0.1 : -0.1, 0.85, z, '#3fe0a0', 0.3); }
                // Rollwagen mit Proben
                const x = s ? w - 0.34 : 0.34; b.box(0.55, 0.06, 1.2, x, 0.5, -1.1, '#5f7894', { r: 0.02 }); for (const kx of [-1, 1]) for (const kz of [-1, 1]) b.box(0.05, 0.5, 0.05, x + kx * 0.22, 0, -1.1 + kz * 0.54, '#6f88a4'); for (const [z, c] of [[-1.5, '#4dff9a'], [-1.1, '#ff8ad8'], [-0.7, '#ffd23a']]) { lit.cone(0.15, 0.2, x, 0.57, z, c, { seg: 8 }); b.cyl(0.045, 0.045, 0.14, x, 0.72, z, '#dff2ff', { seg: 7 }); } });
            P.neonLeaf(b, lit, air, w / 2, 2.3, -3, 0.46, { frame: '#39d3e0', board: '#142031' }); b.rod([-0.1, 2.25, -3.05], [w + 0.1, 2.25, -3.05], 0.05, '#7f9cba'); sides((s) => b.box(0.22, 2.35, 0.24, s ? w + 0.14 : -0.14, 0, -3.05, '#f2c230', { r: 0.03 }));
            air.halo(4.4, w / 2, 0.02, 0.4, '#3fd0a0', 0.26); air.halo(4.4, w / 2, 0.02, 7, '#39b4e0', 0.24);
            sides((s) => times(6, (i) => { const x = (s ? w + 3.6 : -3.6) + (s ? 1 : -1) * (i % 2) * 4, z = 0.5 + Math.floor(i / 2) * 4.4; b.group(0, 1.7, 0, () => lit.group(0, 1.7, 0, () => air.group(0, 1.7, 0, () => { g.rect(x - 1.7, z - 1.8, x + 1.7, z + 1.8, 1.72, '#26364b'); P.tank(b, lit, air, x - 0.8, z, 1.2); P.tank(b, lit, air, x + 0.8, z, 1.2, i % 3 ? '#4dff9a' : '#c07bff'); }))); }));
        },
    },
    // Leuchtboden, Schwarzlicht, Discokugel, DJ-Pult
    club: {
        bg: '#120d26', light: { ...NIGHT, sky: '#f0e6ff', ground: '#a070d8', sun: '#ffe6ee' }, vehicle: null, top: -6,
        bench: { top: '#ffd46e', side: '#cf9540', base: '#5a2a7a', alt: '#f2e6ff', altSide: '#b49ad8' },
        lamps: (w) => [[w / 2 - 3, 1.5, -5.2, '#ff4fc0', 2], [w / 2 + 3, 1.5, -5.2, '#4fb4ff', 2, 1.3], [w / 2, 2.9, -3, '#ffffff', 1.4, 2]],
        build(g, b, w, h, lit, air) {
            land(g, w, h, '#1b1438'); strip(g, w, -5.1, -3, 0, '#3a2a63'); for (let x = -21; x < w + 20; x += 1.4) g.rect(x, -5.1, x + 0.03, -3, 0.003, '#2d2050');
            tiles(g, w, h, ['#4a2f86', '#3a3a94', '#5f2f86', '#2f5490', '#452b78', '#3c2a72', '#6e2f7c'], '#1d1540', { size: 1, gap: 0.035 });
            // einzelne Felder glimmen
            times(26, (i) => { const x = Math.floor(hash(i * 3) * w), z = Math.floor(hash(i * 7) * (h + 3)) - 3; air.halo(0.68, x + 0.5, 0.02, z + 0.5, ['#ff4fc0', '#4f8fff', '#b45cff', '#39d3e0'][i % 4], 0.42, { seg: 8 }); });
            g.rect(w / 2 - 1, -5, w / 2 + 1, -3, 0.006, '#a8234f'); for (const s of [-1, 1]) g.rect(w / 2 + s - 0.05, -5, w / 2 + s + 0.05, -3, 0.01, '#ffc93a');
            const hang = room(g, b, w, h, { off: 0.02, H: 1.85, lean: 0.46, wall: '#4d3190', cap: '#a07be8', base: '#ff4fc0', mass: '#1b1438', front: 0.34, post: '#6f45c0' });
            sides((s) => { for (let z = -2.4, i = 0; z < h; z += 0.8, i++) hang(s, z, () => b.box(0.07, 1.5, 0.62, 0.02, 0.22, 0, i % 2 ? '#6a3fb4' : '#5a37a4', { r: 0.03 })); for (const [z, c] of [[-0.8, '#ff4fc0'], [2.6, '#4fb4ff'], [6, '#b45cff'], [9.4, '#ff4fc0']]) { lit.group(s ? w + 0.02 : -0.02, 0, z, () => lit.box(0.05, 0.06, 2.6, 0.09, 1.5, 0, c), { ry: s ? Math.PI : 0, rz: 0.46 }); air.halo(1.7, s ? w + 0.2 : -0.2, 1.2, z, c, 0.55, { sx: 0.7 }); air.halo(1.8, s ? w - 0.2 : 0.2, 0.03, z, c, 0.4, { sx: 0.8 }); } });
            // DJ-Pult vor der Rückwand
            backWall(g, b, w, -5.95, 1.7, '#3a2570', '#a07be8', '#ff4fc0', '#1b1438'); strip(g, w, -6, -5.1, 0.002, '#2d2050'); const m = w / 2;
            for (let x = -14, i = 0; x < w + 14; x += 0.32, i++) { if (Math.abs(x - m) > 4.4 || Math.abs(x - m) < 1.6) { const H = 0.25 + Math.abs(Math.sin(i * 0.9) + Math.sin(i * 0.37)) * 0.45; lit.box(0.2, H, 0.03, x, 0.3, -5.86, i % 3 ? '#b45cff' : '#ff4fc0'); } }
            b.box(2.3, 0.72, 0.62, m, 0, -5.25, '#241a48', { r: 0.05 }); lit.box(2.1, 0.07, 0.03, m, 0.12, -4.92, '#ff4fc0'); lit.box(2.1, 0.07, 0.03, m, 0.52, -4.92, '#4fb4ff'); P.leaf7(lit, 0.34, m, 0.28, -4.9, '#6dff9a', {});
            for (const k of [-0.68, 0.68]) { b.cyl(0.3, 0.3, 0.05, m + k, 0.72, -5.22, '#0f0b20', { seg: 14 }); b.cyl(0.1, 0.1, 0.06, m + k, 0.72, -5.22, k < 0 ? '#ffd23a' : '#ff6fb5', { seg: 9 }); } b.box(0.5, 0.07, 0.42, m, 0.72, -5.22, '#6f5fb0'); times(6, (i) => lit.box(0.05, 0.03, 0.05, m - 0.16 + (i % 3) * 0.16, 0.79, -5.3 + Math.floor(i / 3) * 0.16, ['#5dff95', '#ffd23a', '#ff5f8a'][i % 3]));
            for (const s of [-1, 1]) { P.speaker(b, m + s * 1.95, -5.35, 1.05, '#241a48', '#c79bff'); P.speaker(b, m + s * 2.85, -5.35, 0.85, '#241a48', '#ff8fd0'); air.beam(m + s * 3.4, 0.05, 2.1, -4.7, 1.7, 0.2, s < 0 ? '#ff4fc0' : '#4fb4ff', 0.45, -s * 1.3); }
            // Discokugel, Kordeln, Neon
            b.box(w + 0.5, 0.13, 0.13, w / 2, 2.35, -3.05, '#a07be8'); sides((s) => b.box(0.26, 2.4, 0.26, s ? w + 0.14 : -0.14, 0, -3.05, '#6f45c0', { r: 0.03 }));
            b.ball(0.42, m, 2.55, -2.95, '#b9c4ea', { seg: 14 }); times(34, (i) => { const y = 0.95 - (i / 33) * 1.3, r = Math.sqrt(Math.max(0, 1 - y * y)), a = i * 2.4, x = Math.sin(a) * r, z = Math.cos(a) * r; if (z > -0.4) lit.ball(0.055, m + x * 0.42, 2.55 + y * 0.42, -2.95 + z * 0.42, ['#ffffff', '#ffc4ec', '#bfe6ff'][i % 3], { seg: 5 }); }); air.halo(1.5, m, 2.6, -2.5, '#cfd8ff', 0.45, { rx: 0.5 });
            for (const [k, c] of [[-2.3, '#6dff9a'], [2.3, '#ff6fd0']]) { P.leaf7(lit, 0.4, m + k, 2.38, -2.94, c, { rx: -0.5 }); air.halo(1, m + k, 2.55, -2.6, c, 0.5, { rx: 0.5 }); }
            P.rope(b, m - 1.35, -3.05, m - 1.35, -1.7); P.rope(b, m + 1.35, -3.05, m + 1.35, -1.7);
            sides((s) => { const x = s ? w - 0.32 : 0.32; b.box(0.52, 0.3, 1.8, x, 0.04, -0.9, '#c0337a', { r: 0.07 }); b.box(0.18, 0.62, 1.8, s ? w - 0.09 : 0.09, 0.04, -0.9, '#8f2563', { r: 0.05 }); hempPot(b, s ? w - 0.38 : 0.38, -1.7, '#a07be8', 0.9, 'night'); });
            times(24, (i) => { const a = i * 2.39, r = 1.2 + hash(i) * 3; air.halo(0.17, m + Math.cos(a) * r, 0.025, 4.4 + Math.sin(a) * r * 1.3, '#ffffff', 0.55, { seg: 6 }); });
            sides((s) => times(6, (i) => { const x = (s ? w + 3.8 : -3.8) + (s ? 1 : -1) * (i % 2) * 4.2, z = 0.4 + Math.floor(i / 2) * 4.4, c = ['#ff4fc0', '#4fb4ff', '#b45cff'][(i + s) % 3]; g.rect(x - 1.8, z - 1.8, x + 1.8, z + 1.8, 1.7, '#2f2160'); air.halo(2.6, x, 1.74, z, c, 0.4); b.cyl(0.6, 0.6, 0.08, x, 2.15, z, '#8f6be0', { seg: 12 }); b.cyl(0.08, 0.2, 0.5, x, 1.7, z, '#5a37a4', { seg: 8 }); lit.ball(0.12, x, 2.33, z, c, { seg: 7 }); for (const k of [-1, 1]) b.box(0.6, 0.35, 1.5, x + k * 1.25, 1.7, z, '#c0337a', { r: 0.08 }); }));
        },
    },
    // Sternenhimmel, Erde, Hanf unter Glaskuppeln
    mond: {
        bg: '#0c1026', light: { sky: '#eef0ff', ground: '#7d80b0', fill: 1.9, sun: '#fff8ea', power: 1.75, front: '#cfd8ff', face: 0.4 }, vehicle: 'rover', night: true, puffs: false, speed: 1.6, road: -5.15, lane: 0.02, top: -7.3,
        bench: { top: '#ffe08a', side: '#d9ac58', base: '#4a5480', alt: '#ffffff', altSide: '#b9c4e0' },
        lamps: (w) => [[1.2, -2, -8.1, '#ffffff', 0.5, 1.7], [3.2, -2, -8.5, '#cfe0ff', 0.4, 2.3], [w / 2, 2.6, -3, '#5dff95', 1.6]],
        build(g, b, w, h, lit, air) {
            // Mondboden endet oben an einer gewölbten Kante, dahinter All
            g.rect(-FAR, -5.75, w + FAR, h + FAR, -0.03, '#5f6594'); for (let x = -30, i = 0; x < w + 30; x += 0.9, i++) b.rock(0.5 + hash(i) * 0.25, x, -0.32, -5.72 - hash(i * 3) * 0.12, i % 2 ? '#7a80ae' : '#6c72a2', { seed: i, sy: 0.75, bump: 0.13 });
            times(150, (i) => { const x = -26 + hash(i) * (w + 52), z = -30 + hash(i * 3.7) * 23, r = 0.025 + hash(i * 9) * 0.045; lit.box(r * 2, 0.01, r * 2, x, -2, z, ['#ffffff', '#cfe0ff', '#ffe9c0'][i % 3]); if (i % 12 === 0) air.halo(0.4, x, -1.98, z, '#9fc4ff', 0.6); });
            b.ball(1.75, w - 1.9, -2, -8.3, '#3f8fe8', { seg: 18 }); for (const [x, y, z, r, c] of [[-0.6, 1.35, 0.55, 0.8, '#55b86a'], [0.65, 1.1, 0.95, 0.62, '#55b86a'], [0.3, 1.5, -0.4, 0.55, '#7acb6f'], [-1.1, 1.05, -0.2, 0.42, '#ffffff'], [0.95, 1.3, 0.05, 0.36, '#ffffff']]) b.ball(r, w - 1.9 + x, -2 + y, -8.3 + z, c, { sy: 0.32, seg: 9, rx: z * 0.75, rz: -x * 0.7 }); air.halo(3.1, w - 1.9, -3.2, -9, '#4f9fff', 0.6, { rx: 0.3 });
            strip(g, w, -4.45, -3, 0, '#7f86b4'); strip(g, w, -4.53, -4.41, 0.004, '#4f5582'); for (let x = -26; x < w + 26; x += 0.45) for (const z of [-5.55, -4.9]) g.rect(x, z - 0.12, x + 0.26, z + 0.12, -0.02, '#525884');
            tiles(g, w, h, ['#4f5a8a', '#4a5484', '#556090'], '#3a4270', { size: 1, gap: 0.03 }); for (const x of [1.42, w - 1.42]) { lit.rect(x - 0.02, 3, x + 0.02, h - 1.3, 0.012, '#7fe3ff'); air.halo(0.9, x, 0.02, 6.4, '#5fc4ff', 0.3, { sx: 0.5, sz: 4 }); }
            times(40, (i) => { const x = -20 + hash(i) * (w + 40), z = -2 + hash(i * 3.7) * (h + 9), r = 0.35 + hash(i * 5) * 0.9; if (x + r < -1.5 || x - r > w + 1.5 || z - r > h + 0.6) P.crater(g, x, z, r, '#7a80ae', '#4b517d'); });
            times(24, (i) => { const x = hash(i * 9) > 0.5 ? w + 0.55 + hash(i) * 5 : -0.55 - hash(i) * 5; b.rock(0.1 + hash(i * 4) * 0.16, x, 0.06, -2 + hash(i * 6) * (h + 6), '#8086b4', { det: 0, seed: i }); });
            sides((s) => { const x = s ? w + 0.1 : -0.1; b.box(0.2, 0.62, h + 3.2, x, 0, h / 2 - 1.5, '#dfe4f6'); b.box(0.28, 0.08, h + 3.24, x, 0.62, h / 2 - 1.5, '#ffffff'); lit.box(0.02, 0.07, h + 2.9, s ? x - 0.11 : x + 0.11, 0.34, h / 2 - 1.5, '#5fd6f0'); for (let z = -1.5; z < h; z += 2.4) b.box(0.32, 0.74, 0.22, x, 0, z, '#7f8cc4', { r: 0.03 }); });
            b.box(w + 0.4, 0.36, 0.18, w / 2, 0, h + 0.11, '#dfe4f6'); b.box(w + 0.44, 0.07, 0.24, w / 2, 0.36, h + 0.11, '#ffffff');
            // Schleuse
            sides((s) => { const x = s ? w + 0.14 : -0.14; b.box(0.5, 2.2, 0.5, x, 0, -3.05, '#eef1fb', { r: 0.08 }); lit.box(0.13, 1.5, 0.03, x, 0.35, -2.78, '#5fd6f0'); air.halo(0.9, x, 1.1, -2.6, '#5fd6f0', 0.5); });
            b.box(w + 0.8, 0.3, 0.4, w / 2, 2.2, -3.05, '#eef1fb', { r: 0.08 }); lit.box(w - 0.6, 0.08, 0.03, w / 2, 2.31, -2.83, '#5fd6f0'); P.neonLeaf(b, lit, air, w / 2, 2.35, -2.85, 0.44, { frame: '#5fd6f0', board: '#27305c' });
            // Kuppeln
            sides((s) => { for (const [i, z] of [-1.5, 0.6, 2.7, 4.8, 6.9, 9, 11.1].entries()) P.dome(b, lit, air, s ? w + 0.92 : -0.92, z, 0.62); for (const [k, z] of [[3.6, 1.4], [3.9, 7.6], [8.2, 3.6], [8.6, 10]]) P.dome(b, lit, air, s ? w + k : -k, z, 1.6); P.solar(b, s ? w + 6.2 : -6.2, 0); P.solar(b, s ? w + 6.2 : -6.2, 6.4);
                const x = s ? w - 0.36 : 0.36; hempPot(b, x, -1.7, '#ffffff', 0.92); b.cyl(0.27, 0.27, 0.8, x, 0, -0.7, '#35b34a', { seg: 10 }); b.ball(0.27, x, 0.8, -0.7, '#8fe0a0', { seg: 10, sy: 0.6 }); b.cyl(0.27, 0.27, 0.8, x, 0, -0.05, '#ff9a3a', { seg: 10 }); b.ball(0.27, x, 0.8, -0.05, '#ffc98a', { seg: 10, sy: 0.6 }); });
            air.halo(4.2, w / 2, 0.02, 0, '#7fb4ff', 0.12); air.halo(4.4, w / 2, 0.02, 7, '#7f9cff', 0.14);
        },
    },
};
