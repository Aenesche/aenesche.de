// Die sechs Sorten: Pflanze (Grün und Blüten getrennt, damit die Blüten extra wachsen), Topf und Glas.
import { model, hash } from './kit.js';
import { PRODUCTS } from '../data.js';

const TAU = Math.PI * 2;
export const DARK = { mint: '#1f9c66', lemon: '#dba514', haze: '#7434c4', kush: '#d9601a', crystal: '#1b8fc9', og: '#b81f42' };
export const LIGHT = { mint: '#8df0c4', lemon: '#fff08a', haze: '#cf9bff', kush: '#ffb765', crystal: '#b4efff', og: '#ff8a96' };

// Gefingertes Blatt, wächst vom Stiel nach außen
const fan = (b, y, a, size, color, up = 0.5) => b.group(0, y, 0, () => {
    b.group(0, 0, size * 0.35, () => {
        for (const [r, k] of [[0, 1], [0.7, 0.8], [-0.7, 0.8], [1.35, 0.5], [-1.35, 0.5]]) {
            b.plate('fan', [[0, 0], [0.13, 0.4], [0, 1], [-0.13, 0.4]], 0.08, 0, 0, 0, color, { rz: r, sx: size * k * 1.3, sy: size * k, sz: size });
        }
    }, { rx: Math.PI / 2 - up });
    b.rod([0, -0.04, 0], [0, 0, size * 0.35], 0.012, color, { seg: 4 });
}, { ry: a });
const fans = (b, n, y, size, color, up, off = 0) => { for (let i = 0; i < n; i++) fan(b, y, off + (i / n) * TAU, size, color, up); };
const stem = (b, h, color = '#4c8f3c') => b.cyl(0.022, 0.034, h, 0, 0, 0, color, { seg: 6 });

export const PLANTS = {
    // rund und buschig
    mint: {
        green(b) {
            stem(b, 0.2);
            fans(b, 5, 0.1, 0.27, '#2b9b5b', 0.25);
            b.rock(0.24, 0, 0.28, 0, '#2fae69', { sy: 0.8, seed: 2 });
        },
        buds(b) {
            for (const [x, y, z, r] of [[0, 0.46, 0, 0.15], [0.17, 0.36, 0.07, 0.115], [-0.15, 0.37, 0.1, 0.115], [0.02, 0.34, 0.2, 0.1], [-0.08, 0.38, -0.16, 0.11], [0.13, 0.37, -0.13, 0.1]])
                b.rock(r, x, y, z, PRODUCTS.mint.color, { bump: 0.1, seed: x * 7 });
            for (const s of [-1, 1]) b.ball(0.075, s * 0.07, 0.62, 0, LIGHT.mint, { sx: 1.1, sy: 0.35, sz: 0.62, rz: s * 0.5, seg: 6 });
        },
    },
    // Bäumchen mit dicken Zitronen
    lemon: {
        green(b) {
            stem(b, 0.34, '#9a6a3c');
            b.rock(0.23, 0, 0.42, 0, '#5fae3a', { sy: 0.85, seed: 4 });
            b.rock(0.14, 0.13, 0.36, 0.06, '#6fc046', { seed: 5 }); b.rock(0.14, -0.14, 0.36, 0.02, '#6fc046', { seed: 6 });
        },
        buds(b) {
            for (const [x, y, z, r] of [[0.02, 0.62, 0.02, 0.13], [0.2, 0.44, 0.1, 0.115], [-0.19, 0.47, 0.09, 0.115], [0.02, 0.4, 0.23, 0.115], [0.12, 0.5, -0.17, 0.105], [-0.12, 0.5, -0.17, 0.105]]) {
                b.ball(r, x, y, z, PRODUCTS.lemon.color, { sy: 1.15, rz: x * 2, rx: z * 2, seg: 8 });
                b.ball(r * 0.36, x + Math.sin(-x * 2) * r * 1.1, y + r * 1.12, z + z * r * 2, DARK.lemon, { seg: 6 });
            }
        },
    },
    // hohe schlanke Kerze
    haze: {
        green(b) {
            stem(b, 0.4);
            fans(b, 5, 0.1, 0.27, '#4a7f3c', 0.3);
            fans(b, 4, 0.24, 0.2, '#5a9447', 0.45, 0.5);
        },
        buds(b) {
            for (let i = 0; i < 5; i++) b.rock(0.155 - i * 0.022, 0, 0.32 + i * 0.125, 0, i % 2 ? LIGHT.haze : PRODUCTS.haze.color, { sy: 0.75, seed: i, ry: i });
            b.cone(0.055, 0.14, 0, 0.86, 0, LIGHT.haze, { seg: 6 });
            for (let i = 0; i < 3; i++) { const a = i * 2.1 + 0.6; b.rock(0.08, Math.sin(a) * 0.19, 0.3, Math.cos(a) * 0.19, PRODUCTS.haze.color, { sy: 1.4 }); }
        },
    },
    // breit, drei dicke Knubbel
    kush: {
        green(b) {
            stem(b, 0.18);
            fans(b, 7, 0.1, 0.32, '#23693a', 0.2);
        },
        buds(b) {
            for (let i = 0; i < 3; i++) {
                const a = i * (TAU / 3) + Math.PI / 6, x = Math.sin(a) * 0.15, z = Math.cos(a) * 0.15;
                b.rock(0.155, x, 0.25, z, PRODUCTS.kush.color, { seed: i, bump: 0.12 });
                b.rock(0.085, x, 0.38, z, LIGHT.kush, { seed: i + 3, bump: 0.12 });
            }
            b.rock(0.14, 0, 0.42, 0, PRODUCTS.kush.color, { seed: 8, bump: 0.12 });
        },
    },
    // Kristallspitzen
    crystal: {
        green(b) {
            stem(b, 0.16, '#2f8f8a');
            fans(b, 5, 0.09, 0.28, '#2c9488', 0.25);
        },
        buds(b) {
            const shard = (x, z, h, r, rx, rz, c) => b.group(x, 0.12, z, () => { b.cyl(r, r * 0.75, h * 0.68, 0, 0, 0, c, { seg: 5 }); b.cone(r, h * 0.32, 0, h * 0.68, 0, LIGHT.crystal, { seg: 5 }); }, { rx, rz });
            shard(0, 0, 0.64, 0.1, 0, 0, PRODUCTS.crystal.color);
            for (let i = 0; i < 5; i++) { const a = i * (TAU / 5) + 0.3; shard(Math.sin(a) * 0.1, Math.cos(a) * 0.1, 0.36 + hash(i) * 0.12, 0.07, Math.cos(a) * 0.6, -Math.sin(a) * 0.6, i % 2 ? '#6fdcff' : PRODUCTS.crystal.color); }
        },
    },
    // Tanne aus roten Flammen
    og: {
        green(b) {
            stem(b, 0.3);
            fans(b, 6, 0.09, 0.29, '#2f7a34', 0.22);
        },
        buds(b) {
            [[0.24, 0.2, 0.2], [0.19, 0.34, 0.2], [0.13, 0.48, 0.22]].forEach(([r, y, h], i) => {
                for (let k = 0; k < 6; k++) {
                    const a = (k / 6) * TAU + i * 0.5;
                    b.group(Math.sin(a) * r * 0.55, y, Math.cos(a) * r * 0.55, () => b.cone(0.085 - i * 0.012, h, 0, 0, 0, k % 2 ? PRODUCTS.og.color : '#ff6a5c', { seg: 5 }), { ry: a, rx: 0.75 - i * 0.12 });
                }
            });
            b.cone(0.085, 0.24, 0, 0.56, 0, '#ffb14a', { seg: 6 });
        },
    },
};

export const POT = model((b) => {
    b.cyl(0.25, 0.19, 0.24, 0, 0, 0, '#ffffff', { seg: 10 });
    b.cyl(0.275, 0.275, 0.07, 0, 0.19, 0, '#ffffff', { seg: 10 });
});
export const SOIL = model((b) => b.disc(0.225, 0, 0.264, 0, '#6b442c', { seg: 10 }));
export const POT_Y = 0.25;

// Glas mit Blüten: Fuß weiß, Inhalt in Sortenfarbe, Deckel in Sortenfarbe, oben die typische Blüte
export const jar = (id) => model((b) => {
    b.cyl(0.205, 0.19, 0.055, 0, 0, 0, '#dff3f2', { seg: 10 });
    b.cyl(0.205, 0.205, 0.2, 0, 0.055, 0, PRODUCTS[id].color, { seg: 10, low: DARK[id] });
    for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU, y = 0.1 + (i % 2) * 0.09; b.rock(0.058, Math.sin(a) * 0.185, y, Math.cos(a) * 0.185, i % 3 ? LIGHT[id] : PRODUCTS[id].color, { det: 0 }); }
    b.cyl(0.215, 0.205, 0.045, 0, 0.25, 0, '#effafa', { seg: 10 });
    b.cyl(0.235, 0.235, 0.085, 0, 0.29, 0, DARK[id], { seg: 10 });
    b.cyl(0.2, 0.235, 0.025, 0, 0.375, 0, PRODUCTS[id].color, { seg: 10 });
});

export const greenModel = (id) => model(PLANTS[id].green);
export const budModel = (id) => model(PLANTS[id].buds);
// Große Blüte mit Blättern im offenen Glas, das ist das Warensymbol
export const productModel = (id) => model((b) => {
    b.lathe('glass', [[0, 0], [0.2, 0], [0.235, 0.04], [0.235, 0.2], [0.205, 0.25], [0, 0.25]], 0, 0, 0, '#d5f0f1', { seg: 12 });
    b.cyl(0.241, 0.241, 0.1, 0, 0.065, 0, DARK[id], { seg: 12 });
    b.cyl(0.24, 0.24, 0.05, 0, 0.235, 0, '#f4ffff', { seg: 12 });
    b.group(0, 0.1, 0, () => PLANTS[id].buds(b), { s: 1.05 });
});
