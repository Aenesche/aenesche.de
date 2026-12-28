// Beete: Holzkasten mit Erde, wächst mit den Meilensteinen; gesperrt als Baustelle.
import * as THREE from 'three';
import { Builder } from './geo.js';
import { PRODUCTS } from '../data.js';
import { mix, dark, light, CREAM, AMBER, CORAL, TERRA, INK, WOOD } from '../art.js';

// lokale Achsen: x entlang des Beets, z quer; back = Seite gegenüber dem Personal (+1/-1)
function frame(st) {
    const v = st.dir === 'v', x = v ? st.x + 0.5 : st.x + 1.5, z = v ? st.y + 1.5 : st.y + 0.5, ry = v ? -Math.PI / 2 : 0;
    // bei ry=-90 Grad zeigt lokales +z nach Welt -x
    const back = v ? (st.side === 'e' ? 1 : -1) : st.side === 's' ? -1 : 1;
    return { x, z, ry, back, v };
}
export const tierOf = (i) => (i.level >= 100 ? 4 : i.level >= 50 ? 3 : i.level >= 20 ? 2 : i.level >= 10 ? 1 : 0);
export const SOIL = 0.33;

export function buildBed(st, info, [wood, wood2]) {
    const b = new Builder(), g = new Builder(), f = frame(st), col = PRODUCTS[st.product].color, t = tierOf(info);
    b.group(f.x, 0, f.z, () => {
        if (!info.unlocked) { // Baustelle: Kreidelinie, Erdhaufen, Latten, Absperrung
            b.box(2.86, 0.05, 0.86, 0, 0, 0, '#8a6353', { r: 0.02 }); for (const s of [-1, 1]) { b.box(2.9, 0.1, 0.07, 0, 0, s * 0.42, '#d9b27f', { r: 0.02 }); b.box(0.07, 0.1, 0.84, s * 1.42, 0, 0, '#d9b27f', { r: 0.02 }); }
            b.sph(0.34, -0.95, 0.05, -0.05, '#75503f', { sy: 0.6, sz: 0.8, ao: 0 }); b.sph(0.2, -0.65, 0.05, 0.1, '#805a47', { sy: 0.6, ao: 0 });
            for (let i = 0; i < 3; i++) b.box(0.95, 0.06, 0.14, 0.88, 0.05 + i * 0.06, 0.02 + (i % 2) * 0.05, i % 2 ? '#e2b880' : '#cf9e66', { r: 0.015, ry: (i - 1) * 0.09 });
            b.box(0.05, 0.6, 0.05, -0.62, 0, -0.18, WOOD, { r: 0.01, rz: 0.16 }); b.box(0.19, 0.24, 0.04, -0.71, 0.5, -0.18, '#9fb0b8', { r: 0.03, rz: 0.16 });
            for (const s of [-1, 1]) { b.box(0.07, 0.42, 0.07, s * 1.3, 0, 0.34, INK, { r: 0.02 }); } return;
        }
        const H = 0.36, w1 = t >= 4 ? light(wood, 0.12) : wood;
        for (const s of [-1, 1]) { b.box(2.92, H, 0.1, 0, 0, s * 0.41, w1, { r: 0.035, ao: 0.25 }); b.box(0.1, H, 0.8, s * 1.41, 0, 0, w1, { r: 0.035, ao: 0.25 }); b.box(2.96, 0.07, 0.15, 0, H - 0.02, s * 0.405, wood2, { r: 0.028 }); b.box(0.15, 0.07, 0.86, s * 1.405, H - 0.02, 0, wood2, { r: 0.028 }); }
        // Farbband der Sorte
        for (const s of [-1, 1]) { b.box(2.7, 0.09, 0.03, 0, 0.13, s * 0.465, col, { r: 0.012 }); b.box(0.03, 0.09, 0.62, s * 1.465, 0.13, 0, col, { r: 0.012 }); }
        b.box(2.78, 0.05, 0.76, 0, SOIL - 0.05, 0, '#5d3d38', { r: 0, ao: 0 });
        for (let i = 0; i < 3; i++) {
            const x = (i - 1) * 1; // Welt-Slot i liegt lokal bei x = i-1
            if (i < info.slots) { b.sph(0.36, x, SOIL - 0.05, 0, '#6d483f', { sy: 0.24, ao: 0, seg: 10 }); for (let j = 0; j < 4; j++) b.sph(0.045, x + Math.sin(j * 2.1 + i) * 0.3, SOIL, Math.cos(j * 2.1 + i) * 0.27, j % 2 ? '#8a6353' : '#4d322f', { seg: 5, ao: 0 }); }
            else { b.box(0.84, 0.05, 0.64, x, SOIL, 0, '#d7b68a', { r: 0.02 }); for (let j = 0; j < 3; j++) b.box(0.8, 0.02, 0.17, x, SOIL + 0.045, (j - 1) * 0.2, j % 2 ? '#c9a274' : '#e0c198', { r: 0 }); b.box(0.2, 0.05, 0.06, x, SOIL + 0.07, 0, dark(wood, 0.2), { r: 0.015 }); }
            if (i) b.box(0.06, 0.08, 0.72, x - 0.5, SOIL - 0.02, 0, wood2, { r: 0.02 });
        }
        const B = f.back;
        if (t >= 1) for (const x of [-1.4, 1.4]) for (const s of [-1, 1]) { b.box(0.17, H + 0.1, 0.17, x, 0, s * 0.4, dark(wood, 0.12), { r: 0.04 }); b.sph(0.085, x, H + 0.13, s * 0.4, t >= 3 ? AMBER : wood2, { seg: 9 }); }
        if (t >= 2) { // Rankgitter, vorne nur niedrig
            const low = B > 0 && !f.v, hh = low ? 0.2 : 0.62; for (let x = -1.32; x <= 1.33; x += 0.44) b.box(0.04, hh, 0.04, x, H, B * 0.41, light(wood2, 0.3), { r: 0 }); b.box(2.72, 0.045, 0.045, 0, H + hh - 0.05, B * 0.41, light(wood2, 0.3), { r: 0.01 }); if (!low) b.box(2.72, 0.045, 0.045, 0, H + 0.28, B * 0.41, light(wood2, 0.3), { r: 0.01 });
            if (!low) for (let i = 0; i < 12; i++) b.sph(0.085, -1.25 + i * 0.227, H + 0.16 + Math.abs(Math.sin(i * 1.9)) * 0.42, B * 0.41, i % 2 ? '#79b95e' : '#619f50', { sz: 0.6, seg: 6 });
        }
        if (t >= 3) { // Kupferrohr mit Tropfern
            const z = B * 0.24, y = SOIL + 0.1; b.rod([-1.34, y, z], [1.34, y, z], 0.03, '#d98a55'); for (let i = 0; i < 3; i++) { b.rod([i - 1, y, z], [i - 1, y + 0.04, z - B * 0.1], 0.03, '#d98a55'); b.sph(0.045, i - 1, y + 0.02, z - B * 0.12, '#8fd6e2', { seg: 6 }); } b.tor(0.09, 0.025, 1.3, y + 0.12, z, CORAL, { rx: Math.PI / 2, seg: 10 }); }
        if (t >= 4) { // Leuchtbogen
            for (const x of [-1.38, 1.38]) b.rod([x, H, B * 0.4], [x, 1.05, B * 0.4], 0.035, INK); b.rod([-1.38, 1.05, B * 0.4], [1.38, 1.05, B * 0.4], 0.035, INK); for (let i = 0; i < 7; i++) g.group(f.x, 0, f.z, () => g.sph(0.065, -1.2 + i * 0.4, 0.99, B * 0.4, i % 2 ? '#ffe3a1' : light(col, 0.4), { ao: 0, seg: 8 }), { ry: f.ry });
        }
    }, { ry: f.ry });
    // Schild mit Stufe hängt vorn rechts bzw. unten
    return { lit: b.build(), glow: g.empty ? null : g.build() };
}
export function selectGeo(st) { // vier Eckwinkel um das Beet
    const b = new Builder(), f = frame(st); b.group(f.x, 0, f.z, () => { for (const x of [-1, 1]) for (const z of [-1, 1]) { b.box(0.46, 0.05, 0.08, x * 1.38, 0.02, z * 0.62, '#ffffff', { r: 0.02, ao: 0 }); b.box(0.08, 0.05, 0.34, x * 1.6, 0.02, z * 0.48, '#ffffff', { r: 0.02, ao: 0 }); } }, { ry: f.ry }); return b.build();
}
