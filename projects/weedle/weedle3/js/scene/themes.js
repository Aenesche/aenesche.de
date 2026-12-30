// Zwölf Läden: gleicher Baukasten, eigene Farben, eigenes Licht, eigene Umgebung.
// g = Boden (wirft keinen Schatten), b = alles was steht. w, h = Raum in Kacheln, z = -3 ist die Kante zum Gehweg.
import { hash } from './kit.js';
import * as P from './props.js';
import { leaf } from './gear.js';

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
function tiles(g, w, h, a, c, { size = 1, z0 = -3, gap = 0 } = {}) {
    if (gap) slab(g, w, h, c, z0);
    for (let x = 0; x < w - 0.01; x += size) for (let z = z0; z < h - 0.01; z += size) {
        const odd = Math.round(x / size + z / size) & 1;
        if (gap) g.rect(x + gap, z + gap, Math.min(w, x + size) - gap, Math.min(h, z + size) - gap, 0.007, a);
        else g.rect(x, z, Math.min(w, x + size), Math.min(h, z + size), 0.005, odd ? a : c);
    }
}
function planks(g, w, h, tones, { z0 = -3, k = 0.5, along = 'x', x0 = 0, gap = '#b98a55' } = {}) {
    g.rect(x0, z0, w, h, 0.003, gap);
    if (along === 'x') for (let z = z0, i = 0; z < h - 0.01; z += k, i++) g.rect(x0, z, w, Math.min(h, z + k) - 0.03, 0.006, tones[Math.floor(hash(i + 3) * tones.length)]);
    else for (let x = x0, i = 0; x < w - 0.01; x += k, i++) g.rect(x, z0, Math.min(w, x + k) - 0.03, h, 0.006, tones[Math.floor(hash(i + 7) * tones.length)]);
}
const rug = (g, x0, z0, x1, z1, c1, c2) => { g.rect(x0, z0, x1, z1, 0.012, c1); g.rect(x0 + 0.12, z0 + 0.12, x1 - 0.12, z1 - 0.12, 0.016, c2); };

// Niedrige Wände um den Raum, vorne zur Straße offen. side = Höhe der Seitenwände
function walls(b, w, h, { inner, top, outer, side = 0.55, low = 0.3, t = 0.2, door = true, stripe = null, doorColor = '#f4f1e6' }) {
    for (const s of [0, 1]) {
        const x = s ? w + t / 2 : -t / 2;
        b.box(t, side, h + 3 + t, x, 0, (h - 3 + t) / 2, inner); b.box(t + 0.06, 0.07, h + 3 + t + 0.04, x, side, (h - 3 + t) / 2, top);
        if (stripe) b.box(0.03, side * 0.28, h + 3, s ? w - 0.012 : 0.012, side * 0.36, (h - 3) / 2, stripe);
        b.box(t + 0.14, side + 0.42, t + 0.14, x, 0, -3, top, { r: 0.03 });
    }
    const gap = door ? 0.72 : 0;
    for (const s of [0, 1]) { const len = w / 2 - gap; b.box(len, low, t, s ? w - len / 2 : len / 2, 0, h + t / 2, outer ?? inner); b.box(len + 0.02, 0.07, t + 0.06, s ? w - len / 2 : len / 2, low, h + t / 2, top); }
    if (door) {
        for (const s of [-1, 1]) b.box(0.12, 0.85, 0.26, w / 2 + s * gap, 0, h + t / 2, outer ?? top);
        b.group(w / 2 - gap + 0.06, 0, h + 0.2, () => { b.box(1.2, 0.8, 0.07, 0.6, 0.02, 0, doorColor); b.box(0.9, 0.45, 0.09, 0.6, 0.22, 0, '#c8e6ea'); b.ball(0.05, 1.08, 0.36, 0.06, '#e7b53c', { seg: 6 }); }, { ry: -0.5 });
    }
}
const leafSign = (b, x, y, z, size, board, color) => {
    b.box(size * 1.5, size * 0.95, 0.09, x, y, z, board, { r: 0.03, rx: -0.3 });
    leaf(b, size * 0.72, x, y + size * 0.16, z + 0.17, color, { rx: -0.3 });
};

const WARM = { sky: '#ffffff', ground: '#b9b0a2', fill: 2.05, sun: '#fff5e0', power: 1.5 };
const YELLOW = { top: '#ffdf87', side: '#e2b565', base: '#8c5a35', alt: '#fffaf0', altSide: '#d9d3c8' };

export const THEMES = {
    // Wiese, Hecke, Markise
    stand: {
        bg: '#67ab55', light: WARM, bench: YELLOW, vehicle: 'car',
        build(g, b, w, h) {
            land(g, w, h, '#67ab55'); street(g, w); slab(g, w, h, '#bfc0bf');
            P.awning(b, -0.35, w + 0.35, -2.55, '#45b957', '#fff8e4');
            P.hedge(b, -6.5, -2.4, -1, -0.9); P.hedge(b, w + 1, -2.4, w + 7, -0.9);
            P.hedge(b, -14, -2.4, -7.2, -0.9); P.hedge(b, w + 7.7, -2.4, w + 15, -0.9);
            P.tree(b, w + 2.35, 1.5, 1.15); P.tree(b, -2.5, 6.6, 0.95);
            P.sandwich(b, -0.95, 0.35, 0.45);
            P.bin(b, -0.9, 3.6); P.bush(b, w + 1.3, 5.4, 1.1); P.bush(b, -1.6, h + 1.5, 1.2);
            P.flowers(b, w + 1.4, 3.8); P.flowers(b, -1.5, 4.9); P.flowers(b, w + 1.2, h + 1.2); P.flowers(b, 1, h + 2.2);
            for (const [x, z, s] of [[-7, 3, 1.2], [w + 7, 5, 1.3], [-10, 7, 1.1], [w + 11, 1.5, 1.2], [-6, -12, 1.2], [w + 4, -12.4, 1.3], [1, -12.6, 1.1], [-12, -12, 1.2], [w + 12, 10, 1.1]]) P.tree(b, x, z, s);
        },
    },
    // Sonnenschirme, Teich, Blumen
    park: {
        bg: '#74b558', light: { ...WARM, sun: '#fff2cf', power: 1.55 }, bench: YELLOW, vehicle: 'car',
        build(g, b, w, h) {
            land(g, w, h, '#74b558'); street(g, w, { dashes: true }); slab(g, w, h, '#d9c79f');
            for (let i = 0; i < 26; i++) g.disc(0.09 + hash(i) * 0.08, hash(i * 3) * w, 0.008, -3 + hash(i * 7) * (h + 3), i % 2 ? '#cbb88d' : '#e4d5b2', { seg: 6 });
            g.rect(-FAR, h + 1.1, w + FAR, h + 2.5, 0, '#d9c79f');
            P.umbrella(b, -1.25, 2.25, '#ff8f4a', '#fff6e0'); P.umbrella(b, w + 1.25, 2.75, '#ff8f4a', '#fff6e0');
            P.hedge(b, -7, -2.5, -0.9, -1.1); P.hedge(b, w + 0.9, -2.5, w + 7, -1.1);
            P.tree(b, w + 2.4, 0.2, 1.1, ['#8ccf3d', '#73b930', '#5fa526']); P.tree(b, -2.4, 6.4, 1.15);
            P.sandwich(b, -0.85, 0.3, 0.5);
            // Teich mit Seerosen
            g.disc(2.1, w + 2.9, 0.004, 6.9, '#cfe3c0', { sy: 0.9 }); g.disc(1.85, w + 2.9, 0.008, 6.9, '#5fc3e4', { sy: 0.9 });
            for (const [x, z] of [[1.6, 6.5], [2.2, 7.6], [2.9, 6.2]]) b.cyl(0.2, 0.2, 0.03, w + x, 0.01, z, '#4fae4b', { seg: 8 });
            P.bench(b, -1.3, h + 0.6, 0); P.bench(b, w + 2, h + 3, Math.PI); P.lamp(b, -0.5, h + 0.7);
            P.flowers(b, -1.1, 4.3, 9); P.flowers(b, w + 0.9, 4.6, 7); P.flowers(b, 2.5, h + 0.55, 9, ['#ff7f9f', '#ffffff', '#b57bff']);
            for (const [x, z, s] of [[-7, 2, 1.3], [-6.5, 10, 1.2], [w + 8, 3, 1.3], [w + 7, h + 5, 1.2], [-11, 5, 1.1], [w + 13, 8, 1.2], [-4, -12.3, 1.2], [w + 2, -12.6, 1.3], [w + 9, -12, 1.2]]) P.tree(b, x, z, s, x % 2 ? undefined : ['#8ccf3d', '#73b930', '#5fa526']);
        },
    },
    // Backstein, Bretterzaun, Lichterkette
    hof: {
        bg: '#a79a89', light: { sky: '#fff6ec', ground: '#a8968a', fill: 1.95, sun: '#ffe3b8', power: 1.55 }, bench: YELLOW, vehicle: 'car',
        build(g, b, w, h) {
            land(g, w, h, '#a79a89'); street(g, w, { walk: '#bdb6ac', edge: '#a29a8f', road: '#77767a' });
            tiles(g, w, h, '#b6b0a8', '#aaa39a', { size: 0.98, gap: 0.03 });
            for (let i = 0; i < 40; i++) { const x = -9 + hash(i) * (w + 18), z = -2.4 + hash(i * 2.3) * (h + 7); if (x < -0.8 || x > w + 0.8 || z > h + 0.6) g.rect(x, z, x + 0.55, z + 0.28, 0, i % 2 ? '#b5a897' : '#9a8d7d'); }
            // Backsteinmauern links und rechts
            for (const s of [0, 1]) {
                const x = s ? w + 0.22 : -0.22;
                b.box(0.34, 0.62, h + 3, x, 0, (h - 3) / 2, '#b8583f'); b.box(0.44, 0.1, h + 3.1, x, 0.62, (h - 3) / 2, '#e0d4c2');
                for (let z = -2.7, i = 0; z < h; z += 0.42, i++) b.box(0.03, 0.12, 0.3, s ? w + 0.045 : -0.045, 0.1 + (i % 3) * 0.17, z, i % 2 ? '#cf6f52' : '#a34a34');
                b.box(0.56, 1.75, 0.56, x, 0, -2.8, '#b8583f'); b.box(0.68, 0.13, 0.68, x, 1.75, -2.8, '#e0d4c2');
            }
            P.string(b, 0, w, 1.95, -2.8, ['#ffd23a', '#ff7f6e', '#7fe08c', '#7fd0ff'], { bulb: true, step: 0.4 });
            for (let x = -0.2, i = 0; x < w + 0.2; x += 0.42, i++) b.box(0.37, 0.42 + hash(i) * 0.06, 0.1, x + 0.2, 0, h + 0.2, i % 3 ? '#b9854f' : '#a87441');
            b.box(w + 0.5, 0.08, 0.06, w / 2, 0.2, h + 0.28, '#8a5a34');
            // Container, Paletten, Fass
            b.box(1.7, 0.85, 1.05, -1.6, 0.06, 3.2, '#3e8f6a', { r: 0.04 }); b.box(1.78, 0.12, 1.12, -1.6, 0.9, 3.2, '#2f7354', { rx: 0.06 });
            P.barrel(b, w + 1, 2.4); P.barrel(b, w + 1.65, 2.7, '#e08a3a'); P.crate(b, w + 1.2, 4, 1.2); P.crate(b, -1.2, 5.4, 1.2, null, 0.3);
            P.bicycle(b, -1.3, 0.3, 1.25); P.planter(b, w + 1.1, 6, '#c9764f'); P.planter(b, w + 1.1, 7, '#c9764f', '#73b930');
            P.bin(b, w + 1.2, 0, '#5f7a86'); P.crate(b, 1, h + 1.3, 1.2, '#8dc63f'); P.planter(b, w - 0.8, h + 1.1, '#c9764f');
            for (const [x, z, a] of [[-6.2, 1, 5], [-6.2, 7.5, 6], [w + 6.2, 1.5, 6], [w + 6.2, 8.5, 5]]) { b.box(6.4, 1.5, a, x, 0, z, '#c4694c'); b.box(6.7, 0.2, a + 0.3, x, 1.5, z, '#8d8f96'); b.box(0.9, 0.6, 0.9, x + 1, 1.7, z, '#b8583f'); }
            for (let i = 0; i < 7; i++) b.box(5, 1.4 + hash(i) * 0.8, 2.6, -14 + i * 5.6, 0, -12, P.pick(['#c4694c', '#d9b48a', '#a9b0b8'], i));
        },
    },
    // Späti in der Stadt: Karoboden, rotes Vordach, Kühlschränke
    kiosk: {
        bg: '#b9bcc4', light: { sky: '#ffffff', ground: '#a9adb8', fill: 2.05, sun: '#fff1dc', power: 1.45 }, bench: YELLOW, vehicle: 'car',
        build(g, b, w, h) {
            land(g, w, h, '#b9bcc4'); street(g, w, { walk: '#cfd1d6', edge: '#aeb1b8', road: '#6f737d', dashes: true });
            for (let x = -20; x < w + 20; x += 1.4) for (let z = -2.9; z < h + 8; z += 1.4) if (x < -1.2 || x > w || z > h) g.rect(x + 0.03, z + 0.03, x + 1.37, z + 1.37, -0.02, hash(x * 3 + z) > 0.5 ? '#c3c6cd' : '#bdc0c8');
            tiles(g, w, h, '#f1e7cf', '#8fc9c2');
            walls(b, w, h, { inner: '#fff1d2', top: '#e2465a', outer: '#c93a4c', side: 0.75, door: false });
            P.awning(b, -0.2, w + 0.2, -3, '#e2465a', '#fff8ea', { y: 1.85, depth: 0.7, post: '#7b7f88', drop: 0.04 });
            leafSign(b, w / 2, 2.02, -3.2, 0.62, '#20242c', '#6ff08a');
            P.fridge(b, -1, 1.5, '#3f7fe0', 0.5); P.fridge(b, -1.1, 3, '#e2465a', 0.5);
            P.bicycle(b, w + 1.3, 1.6, -1.2, '#3f7fe0'); P.lamp(b, w + 1, -2.4);
            for (let i = 0; i < 3; i++) P.crate(b, w + 1, 4.6 + i * 0.75, 1, ['#8dc63f', '#ff8a2a', '#e2465a'][i], Math.PI / 2);
            P.crate(b, -1, 5.4, 1.1, null, 0.2); P.bin(b, -1, 6.9, '#6f737d'); P.planter(b, w + 1, 8, '#7b7f88');
            P.sandwich(b, -0.95, -1.6, 0.5); P.planter(b, 0.7, h + 1.1, '#7b7f88', '#5fae3a');
            for (const [x, z, a, c] of [[-6, 1, 6, '#e0b98a'], [-6, 8, 7, '#c9d2dc'], [w + 6, 1.5, 6, '#d98c78'], [w + 6, 8.6, 7, '#b7c7b0']]) { b.box(6, 1.6, a, x, 0, z, c); b.box(6.2, 0.18, a + 0.2, x, 1.6, z, '#f3efe4'); b.box(1.2, 0.5, 0.9, x - 1, 1.75, z + 0.6, '#9aa0aa'); }
            for (let i = 0; i < 7; i++) b.box(5, 1.5 + hash(i + 4), 2.6, -14 + i * 5.6, 0, -12, P.pick(['#e0b98a', '#d98c78', '#c9d2dc', '#b7c7b0'], i + 2));
        },
    },
    // Marktplatz mit bunten Ständen
    markt: {
        bg: '#d8b98e', light: { sky: '#fff9ee', ground: '#c0a585', fill: 2, sun: '#ffeaba', power: 1.6 }, bench: YELLOW, vehicle: 'car',
        build(g, b, w, h) {
            land(g, w, h, '#d8b98e'); street(g, w, { walk: '#e3d0b0', edge: '#c4a77e', road: '#94897f', line: '#ecdfc8' });
            for (let i = 0; i < 90; i++) { const x = -12 + hash(i) * (w + 24), z = -2.6 + hash(i * 2.7) * (h + 9); if (x < -0.6 || x > w + 0.1 || z > h) g.rect(x, z, x + 0.5, z + 0.36, -0.02, i % 2 ? '#e3c79f' : '#cba97b'); }
            tiles(g, w, h, '#ead6b0', '#dcc196', { size: 1 });
            for (const s of [0, 1]) for (let i = 0; i < 4; i++) P.stall(b, s ? w + 1.75 : -1.75, -1.3 + i * 3.6, ['#e2465a', '#3f9fe0', '#ffb02e', '#8a55d8'][(i + s * 2) % 4], '#fff6e4', [['#ff8a2a', '#e2465a', '#8dc63f'], ['#ffd23a', '#8a55d8', '#ff8a2a'], ['#8dc63f', '#ffd23a', '#e2465a']][(i + s) % 3]);
            P.string(b, -0.3, w / 2, 2.05, -2.9, ['#e2465a', '#ffd23a', '#3f9fe0', '#45b957']); P.string(b, w / 2, w + 0.3, 2.05, -2.9, ['#ffd23a', '#3f9fe0', '#45b957', '#e2465a']);
            for (const x of [-0.3, w / 2, w + 0.3]) { b.cyl(0.06, 0.07, 2.1, x, 0, -2.9, '#8a5a34', { seg: 6 }); b.ball(0.1, x, 2.15, -2.9, '#ffd23a', { seg: 6 }); }
            // Brunnen unten
            b.cyl(1.05, 1.15, 0.35, w / 2, 0, h + 1.35, '#cdb99a', { seg: 12 }); b.cyl(0.88, 0.88, 0.02, w / 2, 0.345, h + 1.35, '#6fcbe8', { seg: 12 }); b.cyl(0.14, 0.2, 0.8, w / 2, 0.3, h + 1.35, '#cdb99a', { seg: 8 }); b.cyl(0.42, 0.24, 0.13, w / 2, 1.0, h + 1.35, '#dccbb0', { seg: 10 }); b.cyl(0.34, 0.34, 0.02, w / 2, 1.12, h + 1.35, '#9fe2f5', { seg: 10 });
            P.crate(b, 2, h - 0.35, 0.95, '#ffd23a'); P.crate(b, 3.1, h - 0.35, 0.95, '#e2465a'); P.crate(b, 4.8, h - 0.35, 0.95, '#8dc63f');
            P.planter(b, 0.3, h + 1, '#c9764f'); P.planter(b, w - 0.3, h + 1, '#c9764f');
            for (const [x, z, c] of [[-7, 2, 1], [-7, 7, 2], [w + 7, 0, 3], [w + 7, 6, 4], [-12, 4, 5], [w + 12, 4, 6]]) P.stall(b, x, z, ['#45b957', '#ffb02e', '#e2465a', '#3f9fe0'][c % 4]);
            for (let i = 0; i < 7; i++) { const c = P.pick(['#f0c98f', '#e8a583', '#f3e0b8'], i); b.box(4.6, 1.6 + hash(i) * 0.7, 2.6, -14 + i * 5.2, 0, -12, c); b.plate('dachl', [[-1.6, 0], [1.6, 0], [0, 0.9]], 4.8, -14 + i * 5.2, 1.6 + hash(i) * 0.7, -12, '#cf6f52', { ry: Math.PI / 2 }); }
        },
    },
    // Bahnsteig mit durchfahrendem Zug
    ubahn: {
        bg: '#3b4454', light: { sky: '#f3f8ff', ground: '#8f9bb0', fill: 2.05, sun: '#ffffff', power: 1.3 }, vehicle: 'train', puffs: false, speed: 9, road: -6.35, top: -5.7,
        bench: { top: '#ffd873', side: '#dba94a', base: '#4a5568', alt: '#f4f6f8', altSide: '#c6ced6' },
        build(g, b, w, h) {
            land(g, w, h, '#4a5467');
            strip(g, w, -4.75, -3, 0, '#c3cad3'); strip(g, w, -4.62, -4.42, 0.006, '#ffd23a');
            strip(g, w, -8.1, -4.75, -0.02, '#4f4a48');
            for (let x = -26; x < w + 26; x += 0.8) g.rect(x, -7.5, x + 0.36, -5, -0.01, '#6b5a4c');
            for (const z of [-7, -5.4]) strip(b, w, z, z + 0.12, 0.07, '#c5cbd3');
            strip(g, w, -11.5, -8.1, 0, '#c3cad3'); strip(g, w, -8.25, -8.1, 0.006, '#ffd23a');
            tiles(g, w, h, '#d5dbe2', '#b9c2cc', { size: 1, gap: 0.025 });
            for (let x = -21; x < w + 20; x += 1) for (let z = -3; z < h + 7; z += 1) if (x < -1 || x >= w + 1 || z > h) g.rect(x + 0.03, z + 0.03, x + 0.97, z + 0.97, -0.02, '#566075');
            walls(b, w, h, { inner: '#eef3f7', top: '#5b677c', outer: '#5b677c', side: 0.95, low: 0.35, stripe: '#ff8a2a', doorColor: '#9fb0c4' });
            for (const s of [0, 1]) { const x = s ? w + 0.02 : -0.02; b.box(0.34, 2, 0.34, x, 0, -2.95, '#ff8a2a', { r: 0.03 }); b.box(0.44, 0.14, 0.44, x, 2, -2.95, '#5b677c'); }
            b.box(w + 0.4, 0.13, 0.13, w / 2, 1.95, -2.95, '#5b677c');
            b.box(2.6, 0.5, 0.1, w / 2, 1.75, -2.85, '#2a62c4', { rx: -0.3, r: 0.02 }); leaf(b, 0.36, w / 2 - 0.9, 1.84, -2.72, '#ffffff', { rx: -0.3 });
            for (let i = 0; i < 4; i++) b.box(0.27, 0.12, 0.03, w / 2 - 0.35 + i * 0.36, 1.93, -2.8, '#ffffff', { rx: -0.3 });
            // Fahrkartenautomaten und Bank unten
            for (const [x, c] of [[2.2, '#2a62c4'], [4.8, '#e2465a']]) { b.box(0.75, 1.05, 0.45, x, 0, h - 0.25, c, { r: 0.03 }); b.box(0.5, 0.03, 0.2, x, 1.05, h - 0.25, '#bfeaf2'); }
            for (const x of [-3, w + 3]) for (const z of [-1, 4.5, 10]) { b.box(0.7, 1.9, 0.7, x, 0, z, '#8b97aa', { r: 0.05 }); b.box(0.74, 0.35, 0.74, x, 0.8, z, '#ff8a2a'); }
            for (const [x, z] of [[-1.5, 2], [-1.5, 8], [w + 1.5, 5], [w + 1.5, 11]]) P.bench(b, x, z, x < 0 ? Math.PI / 2 : -Math.PI / 2, '#ff8a2a');
            for (let i = 0; i < 8; i++) { b.box(3.6, 1.5, 0.3, -12 + i * 4, 0, -11.7, i % 2 ? '#e8eef4' : '#dbe3ec'); b.box(2.4, 0.8, 0.05, -12 + i * 4, 0.4, -11.52, P.pick(['#ffb02e', '#45b957', '#e2465a', '#3f9fe0'], i)); }
        },
    },
    // Sand, Palmen, Meer
    strand: {
        bg: '#f0d79a', light: { sky: '#ffffff', ground: '#d9c08f', fill: 2.1, sun: '#fff3cc', power: 1.65 }, vehicle: 'boat', puffs: false, speed: 1.7, road: -8.2, top: -5.6,
        bench: { top: '#ffe08a', side: '#dfb060', base: '#a0683a', alt: '#fffaf0', altSide: '#d9d3c8' },
        build(g, b, w, h) {
            land(g, w, h, '#f3dca2');
            strip(g, w, -FAR, -5.5, -0.02, '#3fb8dc'); strip(g, w, -6.6, -5.9, -0.015, '#7fd8ea'); strip(g, w, -5.95, -5.55, -0.01, '#ffffff'); strip(g, w, -5.55, -5.1, -0.012, '#e0c081');
            for (let i = 0; i < 46; i++) { const x = -24 + hash(i) * (w + 48), z = -7 - hash(i * 3.3) * 16; g.rect(x, z, x + 0.9 + hash(i * 2) * 0.8, z + 0.09, -0.01, '#8fe0f0'); }
            for (let i = 0; i < 24; i++) { const x = -14 + i * 1.6; g.disc(0.55, x, -0.008, -5.62, '#ffffff', { sy: 0.35, seg: 10 }); }
            for (let x = -26, i = 0; x < w + 26; x += 0.6, i++) g.rect(x, -4.6, x + 0.56, -3.05, 0, ['#cf9a5d', '#c48e50', '#d8a66b'][i % 3]);
            planks(g, w, h, ['#e3b578', '#dcab6b', '#e9bf86']);
            for (const s of [0, 1]) for (let z = -2.8; z <= h; z += 1.6) { b.cyl(0.07, 0.08, 0.55, s ? w + 0.1 : -0.1, 0, z, '#a0683a', { seg: 6 }); if (z + 1.6 <= h) b.rod([s ? w + 0.1 : -0.1, 0.48, z], [s ? w + 0.1 : -0.1, 0.48, z + 1.6], 0.035, '#f7efdc'); }
            // Strohdach-Rand am Eingang
            for (const x of [-0.15, w + 0.15]) b.cyl(0.08, 0.1, 1.9, x, 0, -2.75, '#a0683a', { seg: 6 });
            for (let i = 0; i < w * 2 + 1; i++) b.box(0.5, 0.05, 0.62, i * 0.5, 1.72 + (i % 2) * 0.03, -2.75, i % 2 ? '#e8c46c' : '#d9b154', { rx: 0.75 });
            P.palm(b, w + 1.7, 0.4, 1.1); P.palm(b, -1.8, 5.2, 1.15); P.palm(b, w + 2, 9.4, 1);
            P.umbrella(b, -1.7, 1.2, '#ff5f7e', '#fff6e0'); P.umbrella(b, w + 1.75, 5, '#2fb8c9', '#fff6e0');
            P.umbrella(b, -1.9, h - 0.4, '#ffb02e', '#fff6e0');
            const towel = (x, z, c, ry) => g.group(x, 0, z, () => { g.rect(-0.45, -0.9, 0.45, 0.9, 0.01, c); g.rect(-0.45, -0.5, 0.45, -0.3, 0.014, '#ffffff'); g.rect(-0.45, 0.3, 0.45, 0.5, 0.014, '#ffffff'); }, { ry });
            towel(w + 1.6, 7, '#ff7a5c', 0.2); towel(-1.4, 8.6, '#3f9fe0', -0.15); towel(w / 2 - 1.3, h + 1.4, '#8a55d8', 1.3);
            for (const [i, c] of ['#ff7a5c', '#ffd23a', '#3f9fe0'].entries()) b.ball(1, -0.65 - i * 0.42, 0.72, 3.2 + i * 0.05, c, { sx: 0.19, sy: 0.8, sz: 0.05, seg: 8 });
            b.ball(0.24, w / 2 + 1.2, 0.24, h + 1.1, '#ff5f7e', { seg: 8 }); b.ball(0.243, w / 2 + 1.2, 0.24, h + 1.1, '#ffffff', { seg: 8, sx: 0.4 });
            for (const [x, z] of [[-7, 1], [-8, 8], [w + 7, 2], [w + 8, 8], [w + 12, 5], [-12, 4]]) P.palm(b, x, z, 1.15);
            for (const [x, z, c] of [[-5, 4, '#2fb8c9'], [w + 5, 10, '#ff5f7e'], [-6, 11, '#ffb02e'], [w + 9.5, 0, '#ffb02e']]) P.umbrella(b, x, z, c, '#fff6e0');
        },
    },
    // Glaswände, Beete, Feldweg
    treibhaus: {
        bg: '#a8c66a', light: { sky: '#f4ffe9', ground: '#9fb27c', fill: 2.15, sun: '#fff6cf', power: 1.5 }, vehicle: 'tractor', speed: 2.4,
        bench: { top: '#ffe08a', side: '#dfb060', base: '#6f8a4f', alt: '#fffaf0', altSide: '#d9d3c8' },
        build(g, b, w, h) {
            land(g, w, h, '#a5c667');
            strip(g, w, -4.6, -3, 0, '#d8c39a'); strip(g, w, -8.8, -4.6, -0.01, '#b98d5e'); for (const z of [-5.9, -7.6]) strip(g, w, z - 0.25, z + 0.25, 0, '#a57a4d');
            strip(g, w, -8.95, -8.6, 0.002, '#93b856'); strip(g, w, -4.75, -4.55, 0.002, '#93b856');
            tiles(g, w, h, '#e3ead2', '#c9d8ae', { size: 1 });
            // Felder mit Reihen
            for (const s of [0, 1]) for (let r = 0; r < 9; r++) {
                const x = s ? w + 1.5 + r * 1.3 : -1.5 - r * 1.3;
                g.rect(x - 0.45, -2.4, x + 0.45, h + 6, 0, '#7d5636');
                for (let z = -2; z < h + 5.6; z += r < 2 ? 0.95 : 1.4) { const c = ['#4fae4b', '#ff9a3a', '#73b930'][(r + s) % 3]; b.rock(c === '#ff9a3a' ? 0.3 : 0.34, x, 0.24, z, c, { seed: z + r, sy: 0.75, det: r < 2 ? 1 : 0 }); if (c === '#ff9a3a' && r < 2) b.cyl(0.03, 0.04, 0.14, x, 0.42, z, '#3f8a3a', { seg: 5 }); }
            }
            // Glaswände mit weißen Rahmen
            for (const s of [0, 1]) {
                const x = s ? w + 0.1 : -0.1;
                b.box(0.16, 0.28, h + 3.2, x, 0, (h - 3) / 2, '#ffffff'); b.box(0.1, 0.72, h + 3, x, 0.28, (h - 3) / 2, '#bfe9e4'); b.box(0.16, 0.09, h + 3.2, x, 1, (h - 3) / 2, '#ffffff');
                for (let z = -3; z <= h + 0.05; z += 1.5) b.box(0.2, 1.08, 0.1, x, 0, z, '#ffffff');
                b.box(0.24, 1.9, 0.24, x, 0, -3, '#ffffff');
            }
            b.box(w, 0.28, 0.16, w / 2, 0, h + 0.1, '#ffffff'); b.box(w, 0.1, 0.1, w / 2, 0.28, h + 0.1, '#bfe9e4');
            // Giebel am Eingang
            b.rod([-0.1, 1.85, -3], [w / 2, 2.75, -3], 0.07, '#ffffff'); b.rod([w + 0.1, 1.85, -3], [w / 2, 2.75, -3], 0.07, '#ffffff'); b.rod([-0.1, 1.85, -3], [w + 0.1, 1.85, -3], 0.055, '#ffffff');
            leafSign(b, w / 2, 1.95, -2.95, 0.6, '#ffffff', '#35b34a');
            for (let i = 0; i < 7; i++) { const x = 0.6 + i * (w - 1.2) / 6; b.rod([x, 1.85, -3], [x, 1.6 - hash(i) * 0.25, -3], 0.015, '#8a5a34', { seg: 4 }); b.rock(0.15, x, 1.5 - hash(i) * 0.25, -3, i % 2 ? '#5fae3a' : '#73c23c', { seed: i }); }
            P.bush(b, -0.9, -2.2, 0.8); P.bush(b, w + 0.8, -2.2, 0.8);
            for (const [x, z] of [[-9, -11.5], [-3, -12], [4, -11.6], [w + 4, -12], [w + 10, -11.6]]) P.tree(b, x, z, 1.2, ['#a3cf4a', '#86b838', '#6fa12c']);
        },
    },
    // Über der Stadt, Luftschiff zieht vorbei
    dach: {
        bg: '#8fb7d8', light: { sky: '#fff2e8', ground: '#a79fb4', fill: 1.95, sun: '#ffd49a', power: 1.75 }, vehicle: 'blimp', puffs: false, speed: 1.6, road: -7.2,
        bench: { top: '#ffdf87', side: '#e2b565', base: '#7a6a62', alt: '#fffaf0', altSide: '#d9d3c8' },
        build(g, b, w, h) {
            land(g, w, h, '#6d8fb3', -9);
            // Dächer der Stadt weit unten
            for (let i = 0; i < 150; i++) {
                const x = -24 + (i % 15) * 3.9 + hash(i) * 0.8, z = -26 + Math.floor(i / 15) * 5 + hash(i * 3) * 1.2, y = -7.5 + hash(i * 5) * 3.6, c = P.pick(['#c98d74', '#9fb0c4', '#d9c4a0', '#8496b0', '#b8c3cf', '#c9a0a0'], i * 1.7);
                b.box(2.9, 0.5, 3.6, x, y, z, c); b.box(2.5, 0.05, 3.2, x, y + 0.5, z, '#d9e2ea'); if (i % 3 === 0) b.box(0.7, 0.4, 0.7, x + 0.5, y + 0.55, z, '#8f9bab'); b.box(2.9, 5, 0.05, x, y - 5, z + 1.8, c);
            }
            // eigenes Dach
            const x0 = -2.7, x1 = w + 2.7, z1 = h + 2.6;
            b.box(x1 - x0, 4, z1 + 4.6, (x0 + x1) / 2, -4.02, (z1 - 4.6) / 2, '#c7a38b'); g.rect(x0, -4.6, x1, z1, 0, '#b9b3b8');
            for (let x = x0, i = 0; x < x1 - 0.1; x += 1.35, i++) for (let z = -4.6; z < z1; z += 1.35) g.rect(x + 0.03, z + 0.03, Math.min(x1, x + 1.32), Math.min(z1, z + 1.32), 0.002, hash(i + z) > 0.5 ? '#c2bcc0' : '#bbb5ba');
            for (const s of [0, 1]) { b.box(0.22, 0.4, z1 + 4.6, s ? x1 : x0, 0, (z1 - 4.6) / 2, '#e8ddd0'); b.box(x1 - x0 + 0.22, 0.28, 0.22, (x0 + x1) / 2, 0, s ? z1 : -4.65, '#e8ddd0'); }
            planks(g, w, h, ['#c08a5e', '#b67f53', '#ca966a'], { along: 'z', gap: '#96663f' });
            for (const s of [0, 1]) for (let z = -1.6; z < h; z += 1.8) { const x = s ? w + 0.45 : -0.45; b.box(0.55, 0.42, 1.5, x, 0, z + 0.2, '#e8ddd0', { r: 0.03 }); for (let k = 0; k < 3; k++) b.rock(0.27, x, 0.52, z - 0.3 + k * 0.48, ['#4fae4b', '#73c23c', '#3f9a4a'][k], { seed: z + k }); if (hash(z + s) > 0.4) b.rock(0.1, x, 0.8, z + 0.2, '#ff7f9f', { det: 0 }); }
            for (const x of [-0.3, w + 0.3]) b.cyl(0.05, 0.06, 2.1, x, 0, -2.8, '#6b5a52', { seg: 6 });
            P.string(b, -0.3, w + 0.3, 2.1, -2.8, ['#ffe28a', '#ffcf5a'], { bulb: true, step: 0.4, sag: 0.2 });
            P.solar(b, -1.75, 2, 0); P.solar(b, -1.75, 4, 0); b.box(1.1, 0.75, 0.9, w + 1.8, 0, 2.2, '#dfe5ea', { r: 0.03 }); b.cyl(0.36, 0.36, 0.03, w + 1.8, 0.75, 2.2, '#5c6672'); b.box(0.62, 0.02, 0.07, w + 1.8, 0.785, 2.2, '#aab3bc'); b.box(0.07, 0.02, 0.62, w + 1.8, 0.785, 2.2, '#aab3bc');
            b.cyl(0.75, 0.75, 1, w + 1.7, 0.4, 6, '#a86f3c', { seg: 12 }); b.cone(0.85, 0.5, w + 1.7, 1.4, 6, '#7a4c2b', { seg: 12 }); for (const a of [0.8, 2.4, 3.9, 5.5]) b.cyl(0.05, 0.05, 0.42, w + 1.7 + Math.sin(a) * 0.55, 0, 6 + Math.cos(a) * 0.55, '#5c4a40', { seg: 5 });
            P.sandwich(b, -1.2, -1.2, 0.5); P.bench(b, w / 2 - 1.5, h + 1.1, 0); P.planter(b, w / 2 + 1.5, h + 1.1, '#e8ddd0', '#4fae4b', 1.2);
        },
    },
    // Roter Teppich, Automaten, Neon
    casino: {
        bg: '#33264d', light: { sky: '#ffeef6', ground: '#8f76a0', fill: 2, sun: '#ffe4bd', power: 1.4 }, vehicle: 'limo',
        bench: { top: '#ffd976', side: '#dca63e', base: '#7a1f3a', alt: '#2f9f5a', altSide: '#1f7a42' },
        build(g, b, w, h) {
            land(g, w, h, '#3a2c57'); street(g, w, { walk: '#6d5f8a', edge: '#54486f', road: '#3f3a52', line: '#8d84a8', dashes: true });
            for (let i = 0; i < 80; i++) { const x = -18 + hash(i) * (w + 36), z = -2.6 + hash(i * 3.1) * (h + 9); if (x < -1 || x > w + 0.6 || z > h + 0.4) g.disc(0.2, x, -0.02, z, '#443465', { seg: 4 }); }
            g.rect(w / 2 - 1.5, -4.6, w / 2 + 1.5, -3, 0.008, '#d3304a'); for (const s of [-1, 1]) g.rect(w / 2 + s * 1.5 - 0.06, -4.6, w / 2 + s * 1.5 + 0.06, -3, 0.012, '#ffc93a');
            slab(g, w, h, '#b32743');
            for (let x = 0; x <= w; x++) for (let z = -3; z <= h; z++) if ((x + z) & 1) { g.disc(0.33, x + 0.5 > w ? x : x + 0.5, 0.008, z + 0.5 > h ? z : z + 0.5, '#c93a54', { seg: 4 }); g.disc(0.12, x + 0.5 > w ? x : x + 0.5, 0.011, z + 0.5 > h ? z : z + 0.5, '#ffc93a', { seg: 4 }); }
            walls(b, w, h, { inner: '#6b2f7d', top: '#ffc93a', outer: '#5a2569', side: 0.95, stripe: '#8f45a3', door: false });
            // Neon-Bogen über dem Eingang
            for (const x of [-0.1, w + 0.1]) { b.box(0.4, 2.1, 0.4, x, 0, -3, '#7a1f3a', { r: 0.03 }); for (let i = 0; i < 6; i++) b.ball(0.06, x, 0.25 + i * 0.34, -2.78, '#ffe9a0', { seg: 6 }); }
            b.box(w + 0.5, 0.26, 0.24, w / 2, 1.98, -3, '#7a1f3a', { r: 0.02 }); for (let i = 0; i < w * 2.4; i++) b.ball(0.055, 0.1 + i / 2.4, 2.24, -2.92, i % 2 ? '#ffe9a0' : '#ff8fb8', { seg: 6 });
            b.box(3, 0.72, 0.12, w / 2, 2.0, -2.92, '#20242c', { rx: -0.3, r: 0.03 });
            for (const [i, k] of [-1.05, -0.35, 0.35, 1.05].entries()) b.group(w / 2 + k, 2.32, -2.92, () => { if (i === 1) leaf(b, 0.42, 0, -0.18, 0.1, '#6ff08a'); else if (i === 3) b.plate('dia', [[0, -0.22], [0.17, 0], [0, 0.22], [-0.17, 0]], 0.05, 0, 0, 0.1, '#7fe3ff'); else b.box(0.24, 0.32, 0.05, 0, -0.16, 0.1, i ? '#ffd23a' : '#ff5f8a', { r: 0.02 }); }, { rx: -0.3 });
            for (const s of [0, 1]) for (let i = 0; i < 6; i++) P.slotMachine(b, s ? w + 0.95 : -0.95, -1.7 + i * 1.5, ['#e2465a', '#3f7fe0', '#35b34a', '#ff8a2a'][(i + s) % 4], s ? -0.5 : 0.5);
            for (const [x, z] of [[-3.6, 2], [-3.6, 7], [w + 3.6, 4], [w + 3.6, 9], [-8, 4], [w + 8, 6]]) { b.cyl(1.15, 1.15, 0.14, x, 0.5, z, '#8a5a34', { seg: 14 }); b.cyl(1.02, 1.02, 0.03, x, 0.64, z, '#2f9f5a', { seg: 14 }); b.cyl(0.3, 0.4, 0.5, x, 0, z, '#7a1f3a'); for (let i = 0; i < 4; i++) b.cyl(0.1, 0.1, 0.06 + i * 0.03, x + Math.sin(i * 1.7) * 0.5, 0.67, z + Math.cos(i * 1.7) * 0.5, ['#e2465a', '#ffffff', '#3f7fe0', '#ffc93a'][i], { seg: 8 }); }
            for (const x of [0.5, w - 0.5]) P.planter(b, x, h + 1, '#ffc93a', '#45a04a', 1.1);
            for (let i = 0; i < 7; i++) { b.box(4.4, 1.8 + hash(i), 2.6, -14 + i * 5.2, 0, -12, P.pick(['#5a4580', '#6d3f78', '#46518a'], i)); for (let k = 0; k < 5; k++) b.box(0.4, 0.35, 0.05, -15.6 + i * 5.2 + k * 0.8, 0.8, -10.68, '#ffdf8a'); }
        },
    },
    // Teakdeck, Reling, Meer rundherum
    schiff: {
        bg: '#2f86c4', light: { sky: '#ffffff', ground: '#a9c0cf', fill: 2.1, sun: '#fff6e0', power: 1.55 }, vehicle: 'boat', puffs: false, speed: 2, road: -7.9, top: -5.1,
        bench: { top: '#ffdf87', side: '#e2b565', base: '#2b5288', alt: '#ffffff', altSide: '#cfd8e0' },
        build(g, b, w, h) {
            land(g, w, h, '#3390cc', -3);
            for (let i = 0; i < 130; i++) { const x = -26 + hash(i) * (w + 52), z = -28 + hash(i * 3.3) * (h + 46); g.rect(x, z, x + 0.9 + hash(i * 2) * 1.1, z + 0.12, -2.98, i % 3 ? '#4fa9dc' : '#8fd0ee'); }
            const x0 = -1.75, x1 = w + 1.75, z0 = -4.75, z1 = h + 2.2;
            // Rumpf, rund nach vorne und hinten
            const hull = (d) => { const pts = []; for (let i = 0; i <= 10; i++) { const a = Math.PI * i / 10; pts.push([(x0 + x1) / 2 + Math.cos(a) * ((x1 - x0) / 2 + d), -(z0 + 0.4) + Math.sin(a) * (0.75 + d)]); } for (let i = 0; i <= 10; i++) { const a = Math.PI + Math.PI * i / 10; pts.push([(x0 + x1) / 2 + Math.cos(a) * ((x1 - x0) / 2 + d), -z1 + Math.sin(a) * (3 + d)]); } return pts; };
            b.plate(`foam${w}`, hull(0.75), 0.02, 0, -2.95, 0, '#e8f8ff', { rx: -Math.PI / 2 });
            b.plate(`hull${w}`, hull(0.25), 2.6, 0, -1.65, 0, '#f4f7fa', { rx: -Math.PI / 2 }); b.plate(`hullb${w}`, hull(0.3), 0.4, 0, -1.2, 0, '#2b5288', { rx: -Math.PI / 2 });
            g.plate(`deck${w}`, hull(0), 0.3, 0, -0.16, 0, '#d2a06a', { rx: -Math.PI / 2 });
            for (let z = z0; z < z1 + 2; z += 0.55) g.rect(x0 + (z > z1 ? 1.4 : 0.1), z, x1 - (z > z1 ? 1.4 : 0.1), z + 0.03, 0, '#b98852');
            planks(g, w, h, ['#e7bd88', '#e0b37b', '#edc795'], { along: 'z', k: 0.5 });
            for (const s of [0, 1]) { const x = s ? w + 0.02 : -0.02; g.rect(x - 0.08, -3, x + 0.08, h, 0.012, '#2b5288'); }
            // Reling
            const post = (x, z) => b.cyl(0.04, 0.05, 0.62, x, 0, z, '#ffffff', { seg: 5 });
            for (const s of [0, 1]) { const x = s ? x1 : x0; for (let z = z0 + 0.5; z <= z1 + 0.1; z += 1.35) post(x, z); for (const y of [0.32, 0.62]) b.rod([x, y, z0 + 0.4], [x, y, z1], 0.035, '#ffffff', { seg: 5 }); }
            for (let x = x0; x <= x1 + 0.1; x += (x1 - x0) / 9) post(x, z0 - 0.02); for (const y of [0.32, 0.62]) b.rod([x0, y, z0], [x1, y, z0], 0.035, '#ffffff', { seg: 5 });
            for (const s of [0, 1]) for (const z of [0.5, 5.6, 10.4]) P.lifebuoy(b, s ? x1 - 0.06 : x0 + 0.06, 0.45, z, 1.25, Math.PI / 2 * (s ? -0.6 : 0.6));
            for (const s of [0, 1]) for (const [i, z] of [2.6, 7.8].entries()) { const x = s ? w + 0.85 : -0.85; b.box(0.62, 0.2, 1.35, x, 0.1, z, '#ffffff', { r: 0.03 }); b.box(0.6, 0.1, 1.0, x, 0.28, z + 0.15, (i + s) % 2 ? '#ff7a5c' : '#3f9fe0', { r: 0.03 }); b.box(0.6, 0.1, 0.55, x, 0.36, z - 0.5, (i + s) % 2 ? '#ff7a5c' : '#3f9fe0', { r: 0.03, rx: 0.6 }); }
            // Eingangsbogen
            for (const x of [-0.05, w + 0.05]) { b.cyl(0.09, 0.11, 2, x, 0, -2.95, '#ffffff', { seg: 8 }); b.ball(0.14, x, 2.05, -2.95, '#ffc93a', { seg: 8 }); }
            P.string(b, 0, w / 2, 2, -2.95, ['#2b5288', '#ffffff', '#ef4a4a']); P.string(b, w / 2, w, 2, -2.95, ['#ef4a4a', '#ffffff', '#2b5288']);
            b.cyl(0.07, 0.08, 2, w / 2, 0, -3, '#ffffff', { seg: 8 });
            // Pool am Heck
            b.box(3.4, 0.22, 1.7, w / 2, 0, h + 1.35, '#ffffff', { r: 0.05 }); b.box(3, 0.02, 1.3, w / 2, 0.215, h + 1.35, '#5fd0ea'); P.lifebuoy(b, w / 2 + 0.7, 0.24, h + 1.3, 1, 0);
        },
    },
    // Krater, Kuppeln, Rover
    mond: {
        bg: '#8b8aa6', light: { sky: '#eaf0ff', ground: '#77769a', fill: 1.95, sun: '#f4f6ff', power: 1.75 }, vehicle: 'rover', puffs: false, speed: 2.2,
        bench: { top: '#ffe08a', side: '#d9ac58', base: '#5a6282', alt: '#ffffff', altSide: '#c5cde0' },
        build(g, b, w, h) {
            land(g, w, h, '#8f8dae'); strip(g, w, -4.6, -3, 0, '#c3c7da'); strip(g, w, -4.68, -4.58, 0.004, '#7e83a5');
            strip(g, w, -8.8, -4.6, -0.012, '#8d8cab'); for (const z of [-5.9, -7.4]) for (let x = -26; x < w + 26; x += 0.5) g.rect(x, z - 0.16, x + 0.28, z + 0.16, -0.004, '#7f7e9e');
            tiles(g, w, h, '#e6eaf4', '#c2cae0', { size: 1, gap: 0.03 });
            for (let i = 0; i < 26; i++) { const x = -20 + hash(i) * (w + 40), z = -2 + hash(i * 3.7) * (h + 9); if (x < -1.6 || x > w + 1.6 || z > h + 1) { const r = 0.35 + hash(i * 5) * 0.9; if (x + r < -0.9 || x - r > w + 0.9 || z - r > h + 0.5) P.crater(g, x, z, r, '#aeadc9', '#83829f'); } }
            for (let i = 0; i < 12; i++) P.crater(g, -20 + i * 4.3, -11 - hash(i) * 4, 0.6 + hash(i * 2), '#aeadc9', '#83829f');
            for (let i = 0; i < 20; i++) { const x = hash(i * 9) > 0.5 ? w + 1 + hash(i) * 6 : -1 - hash(i) * 6; b.rock(0.12 + hash(i * 4) * 0.2, x, 0.08, -2 + hash(i * 6) * (h + 6), '#aeadc9', { det: 0, seed: i }); }
            walls(b, w, h, { inner: '#f3f6fc', top: '#5f6fa8', outer: '#cfd6e8', side: 0.95, stripe: '#5fd6f0', door: false, low: 0.4 });
            // Leuchtbogen über der Schleuse
            for (const x of [-0.1, w + 0.1]) { b.box(0.45, 1.9, 0.5, x, 0, -3, '#f3f6fc', { r: 0.06 }); b.box(0.15, 1.3, 0.03, x, 0.3, -2.74, '#5fd6f0'); }
            b.box(w + 0.5, 0.24, 0.34, w / 2, 1.88, -3, '#f3f6fc', { r: 0.06 }); b.box(w - 0.4, 0.09, 0.03, w / 2, 1.96, -2.82, '#5fd6f0');
            leafSign(b, w / 2, 1.85, -2.86, 0.62, '#3a4474', '#7ff0a0');
            // Wohnkuppeln, Tanks, Sonnenpaneele
            const domes = (x, z, r, c) => { b.cyl(r * 1.05, r * 1.12, 0.35, x, 0, z, '#e6eaf4', { seg: 14 }); b.ball(r, x, 0.3, z, c, { seg: 12, sy: 0.8 }); b.box(0.5, 0.6, 0.3, x, 0, z + r * 1.02, '#5f6fa8', { r: 0.04 }); };
            domes(-2.4, 2.2, 1.3, '#9fdcf2'); domes(w + 2.4, 6.2, 1.3, '#a8e8b8'); domes(-6.5, 7, 1.9, '#e6eaf4'); domes(w + 7, 1.5, 2, '#9fdcf2');
            P.solar(b, w + 1.5, 1); P.solar(b, w + 1.5, 2.8); P.solar(b, -1.6, 6.6); P.solar(b, -1.6, 8.4);
            for (const z of [9.6, 10.5]) { b.cyl(0.36, 0.36, 0.95, w + 1.1, 0, z, '#ff9a3a', { seg: 10 }); b.ball(0.36, w + 1.1, 0.95, z, '#ffc07a', { seg: 10, sy: 0.6 }); }
            b.cyl(0.035, 0.035, 1.7, w / 2 - 1.8, 0, h + 1.3, '#dfe5ea', { seg: 5 }); b.box(0.95, 0.6, 0.04, w / 2 - 1.3, 1.08, h + 1.3, '#35b34a'); leaf(b, 0.42, w / 2 - 1.3, 1.16, h + 1.34, '#f4ffe9');
            for (const [x, z] of [[w / 2 + 0.6, h + 1.4], [w / 2 + 2.2, h + 1.1]]) b.rock(0.34, x, 0.2, z, '#aeadc9', { seed: x });
        },
    },
};
