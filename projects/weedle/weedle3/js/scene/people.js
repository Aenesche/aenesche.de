// Figuren: großer Kopf, kleiner Tonnenkörper, Punktaugen. Alle Leute teilen sich wenige Instanz-Töpfe.
import * as THREE from 'three';
import { model, mesh, Pool, lerp, clamp, pop } from './kit.js';
import { SLEEVE, gearModel, torso, dome } from './gear.js';

export const HEAD_Y = 0.77, HEAD_SIZE = 0.9;
const BUILD = 1.06;             // Grundgröße aller Leute
const FLOOR = 0.13;             // Höhe, auf der fallen gelassene Kippen liegen
const HEAD = [[0, -0.28], [0.12, -0.27], [0.215, -0.19], [0.285, -0.05], [0.31, 0.08], [0.265, 0.18], [0.165, 0.265], [0, 0.295]];

export const HEAD_GEO = model((b) => b.lathe('head', HEAD, 0, 0, 0, '#ffffff', { seg: 14, smooth: true }));
export const EYES = model((b) => { for (const s of [-1, 1]) b.ball(1, s * 0.098, 0.005, 0.288, '#2a211d', { sx: 0.027, sy: 0.052, sz: 0.022, rx: -0.22, seg: 8 }); });
// Entspannt: halb geschlossen, leicht gerötet, dazu ein Lächeln
const CHILL = model((b) => {
    for (const s of [-1, 1]) {
        b.ball(1, s * 0.1, 0.004, 0.281, '#f39a92', { sx: 0.042, sy: 0.044, sz: 0.02, rx: -0.22, seg: 8 });
        b.ball(1, s * 0.1, -0.01, 0.294, '#2a211d', { sx: 0.031, sy: 0.027, sz: 0.018, rx: -0.22, seg: 8 });
        b.box(0.085, 0.016, 0.02, s * 0.1, 0.012, 0.292, '#4a2f28', { rz: -s * 0.12 });
    }
    b.torus(0.055, 0.012, 0, -0.085, 0.272, '#7d3a30', { arc: Math.PI, rz: Math.PI, rx: 0.25, seg: 7 });
});
// Selbstgedrehte, Mundstück im Ursprung, Spitze nach +z
const JOINT = model((b) => {
    b.cyl(0.036, 0.021, 0.24, 0, -0.12, 0.12, '#fffdf4', { rx: Math.PI / 2, seg: 7 });
    b.cyl(0.0215, 0.0215, 0.06, 0, -0.03, 0.03, '#d8b27a', { rx: Math.PI / 2, seg: 7 });
});
const EMBER = model((b) => b.ball(0.041, 0, 0, 0.245, '#ff7a2a', { seg: 7, sz: 0.8 }));
export const BODY = model((b) => torso(b, '#ffffff'));
// Arm hängt vom Schultergelenk nach unten: Ärmel und Hand
export const SLEEVE_GEO = model((b) => b.lathe('sleeve', [[0, -0.15], [0.05, -0.14], [0.062, -0.06], [0.05, 0.02], [0, 0.04]], 0, 0, 0, '#ffffff', { seg: 8, smooth: true }));
export const HAND_GEO = model((b) => b.ball(0.058, 0, -0.185, 0.01, '#ffffff', { seg: 8, smooth: true }));
export const FOOT = model((b) => b.box(0.12, 0.075, 0.18, 0, 0, 0.02, '#3a3431', { r: 0.03 }));

// ---------- Frisuren ----------
const base = (b, cut = 92, tilt = -0.52, r = 0.345) => dome(b, r, cut, '#ffffff', { rx: tilt, y: 0.03, z: -0.012, sy: 1.02 });
export const HAIR = [
    (b) => base(b),                                                                                     // Topfschnitt
    (b) => { base(b); b.rock(0.15, 0, 0.44, -0.12, '#ffffff', { bump: 0.05 }); },                         // Dutt
    (b) => {                                                                                             // lang
        base(b, 96);
        b.lathe('long', [[0, -0.4], [0.24, -0.38], [0.33, -0.2], [0.345, 0.05], [0, 0.1]], 0, 0, -0.07, '#ffffff', { sz: 0.82, seg: 11 });
    },
    (b) => {                                                                                             // Locken
        for (const [x, y, z, r] of [[0, 0.31, -0.03, 0.2], [0.2, 0.24, 0.02, 0.17], [-0.2, 0.24, 0.02, 0.17], [0.27, 0.08, -0.12, 0.17], [-0.27, 0.08, -0.12, 0.17],
            [0, 0.24, 0.16, 0.15], [0.12, 0.05, -0.27, 0.2], [-0.12, 0.05, -0.27, 0.2], [0, 0.26, -0.22, 0.2]]) b.rock(r, x, y, z, '#ffffff', { bump: 0.05, seed: x * 9 });
    },
    (b) => {                                                                                             // Pferdeschwanz
        base(b);
        b.rock(0.09, 0, 0.22, -0.34, '#e0e0e0');
        b.lathe('tail', [[0, -0.4], [0.05, -0.36], [0.115, -0.2], [0.09, -0.02], [0, 0]], 0, 0.22, -0.4, '#ffffff', { seg: 8, rx: 0.32 });
    },
    (b) => {                                                                                             // Tolle
        base(b, 88);
        b.rock(0.2, 0.03, 0.3, 0.13, '#ffffff', { sx: 1.25, sy: 0.75, sz: 0.85, rx: -0.35 });
        b.rock(0.14, -0.13, 0.33, 0, '#ffffff', { sy: 0.75 });
    },
    (b) => {                                                                                             // zwei Zöpfe
        base(b);
        for (const s of [-1, 1]) b.lathe('pig', [[0, -0.3], [0.06, -0.27], [0.105, -0.13], [0.06, 0.01], [0, 0.02]], s * 0.33, 0.06, -0.06, '#ffffff', { seg: 8, rz: s * 0.35 });
    },
    (b) => { for (let i = 0; i < 5; i++) b.cone(0.1, 0.24, 0, 0.27 - i * 0.012 + (i === 2 ? 0.02 : 0), 0.19 - i * 0.11, '#ffffff', { seg: 6, rx: 0.35 - i * 0.28 }); base(b, 82, -0.5, 0.33); }, // Stacheln
].map(model);
const UNDER = model((b) => b.lathe('under', [[0, -0.25], [0.2, -0.245], [0.285, -0.14], [0.314, 0], [0.29, 0.08], [0, 0.09]], 0, 0, -0.026, '#ffffff', { seg: 12 }));     // schaut unter Hüten hervor

const VIP_HAT = model((b) => {
    b.group(0, 0.16, -0.05, () => {
        b.cyl(0.47, 0.47, 0.045, 0, 0, 0, '#ffd23a', { seg: 16 });
        b.cyl(0.285, 0.27, 0.09, 0, 0.045, 0, '#2a2520', { seg: 14 });
        b.cyl(0.31, 0.285, 0.26, 0, 0.13, 0, '#ffdf5e', { seg: 14 });
    }, { rx: -0.3 });
    for (const s of [-1, 1]) b.cyl(0.085, 0.085, 0.03, s * 0.105, 0.0, 0.295, '#2a2520', { rx: Math.PI / 2 - 0.2, seg: 10 });
    b.box(0.12, 0.025, 0.03, 0, 0.0, 0.305, '#2a2520');
});

// ---------- Farben ----------
const colors = (...a) => a.map((c) => new THREE.Color(c));
const SKIN = colors('#f0c08c', '#e9b27a', '#f6d0a6', '#c98d5a', '#a26a40', '#7c4d30');
const HAIR_COLOR = colors('#3a2a24', '#6b4320', '#2a2a30', '#e9b93c', '#8f8f95', '#c25a2c', '#4a332b', '#efe3c8', '#e77fb0', '#4fb3b8');
const SHIRT = colors('#e2465a', '#ef9a2b', '#3f7fe0', '#2b2f3a', '#8a55d8', '#2fae9f', '#f0e4c8', '#f2c230', '#e56aa3', '#5b7a3d');
const STAFF = colors('#f4f3ee', '#4f8fe6', '#e9edf2', '#4f8fe6', '#ffcf45', '#e8edf2');
const GOLD = new THREE.Color('#ffc628'), GOLD_SKIN = new THREE.Color('#ffd976'), SHOE = new THREE.Color(1, 1, 1);
export const PLAYER_SKIN = SKIN[1], PLAYER_HAIR = HAIR_COLOR[0];

export function newFigure(look, kind = 'guest') {
    const pick = (list, salt) => list[Math.floor(((look * (salt * 2 + 1) * 0.618033) % 1) * list.length)];
    return {
        kind, x: 0, z: 0, yaw: 0, age: 0, move: 0, phase: look % 7, scale: 1, arms: 'swing', reach: 0, work: 0,
        skin: kind === 'vip' ? GOLD_SKIN : pick(SKIN, 1),
        hair: kind === 'vip' ? GOLD : HAIR_COLOR[Math.floor(((look * 0.7548) % 1) ** 2.1 * HAIR_COLOR.length)],
        shirt: kind === 'vip' ? GOLD : kind === 'staff' ? STAFF[look % STAFF.length] : pick(SHIRT, 3),
        style: look % HAIR.length, seen: 0,
        jolt: 0, trick: 'hop', dropped: false,       // Reaktion aufs Antippen: Rest 1 bis 0, Art, Kippe verloren
        hand: new THREE.Vector3(),       // Punkt vor dem Bauch, hier schwebt getragene Ware
        lift: 0, ember: 0, chill: 0, puffs: 0, side: 1,      // Rauchpause: Hand am Mund, Glut, Zeit seit Beginn
        tip: new THREE.Vector3(), mouth: new THREE.Vector3(),
    };
}

const _root = new THREE.Matrix4(), _part = new THREE.Matrix4(), _loc = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), _v = new THREE.Vector3(), _s = new THREE.Vector3(), _glow = new THREE.Color();
const at = (out, x, y, z, rx, ry, rz, s = 1) => out.compose(_v.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), _s.set(s, s, s));

export class Crowd {
    constructor(scene, max = 40) {
        const pool = (g, n = max, o) => new Pool(scene, g, n, o);
        this.head = pool(HEAD_GEO); this.eyes = pool(EYES, max, { cast: false }); this.body = pool(BODY);
        this.sleeve = pool(SLEEVE_GEO, max * 2, { cast: false }); this.hand = pool(HAND_GEO, max * 2, { cast: false }); this.foot = pool(FOOT, max * 2, { cast: false });
        this.hair = HAIR.map((g) => pool(g, 20)); this.under = pool(UNDER, 12, { cast: false });
        this.cap = pool(gearModel('cap'), 12); this.vip = pool(VIP_HAT, 1);
        this.chill = pool(CHILL, 4, { cast: false }); this.joint = pool(JOINT, 8, { cast: false }); this.ember = pool(EMBER, 8, { cast: false });
        this.drops = [];        // fallen gelassene Kippen
        this.pools = [this.head, this.eyes, this.body, this.sleeve, this.hand, this.foot, ...this.hair, this.under, this.cap, this.vip, this.chill, this.joint, this.ember];
        // Die Spielerfigur und der eingeladene Helfer tragen eigene Teile
        this.outfits = {};
        for (const kind of ['player', 'helper']) {
            const o = this.outfits[kind] = { gear: {}, worn: {}, sleeve: new THREE.Color() };
            for (const slot of ['hat', 'body', 'hand']) {
                const m = o.gear[slot] = mesh(gearModel('cap'), { receive: false });
                m.matrixAutoUpdate = false; m.frustumCulled = false; m.visible = false;
                scene.add(m);
            }
        }
    }

    dress(worn, kind = 'player') {
        const o = this.outfits[kind];
        o.worn = { hat: worn.hat || 'cap', body: worn.body || 'shirt', hand: worn.hand };
        for (const slot of ['hat', 'body', 'hand']) if (o.worn[slot]) o.gear[slot].geometry = gearModel(o.worn[slot]);
        o.sleeve.set(SLEEVE[o.worn.body]);
    }

    begin() { for (const p of this.pools) p.begin(); for (const o of Object.values(this.outfits)) for (const k in o.gear) o.gear[k].visible = false; }
    end() { for (const p of this.pools) p.end(); }

    // Führt eine Figur weich nach und zeichnet sie
    draw(f, x, z, dir, moving, dt) {
        f.x = x; f.z = z; f.age += dt;
        let d = (dir - f.yaw) % (Math.PI * 2);
        if (d > Math.PI) d -= Math.PI * 2; else if (d < -Math.PI) d += Math.PI * 2;
        f.yaw += d * Math.min(1, dt * 12);
        f.move = lerp(f.move, moving ? 1 : 0, Math.min(1, dt * 10));
        f.phase += dt * (moving ? 11 : f.arms === 'smoke' ? 1.3 : 2.6);
        f.reach = lerp(f.reach, f.arms === 'carry' ? 1 : 0, Math.min(1, dt * 14));
        const step = Math.sin(f.phase), m = f.move, busy = f.arms === 'work' ? 1 : 0, rest = f.arms === 'smoke' ? 1 : 0, shock = f.arms === 'shock';
        const bob = Math.abs(step) * 0.055 * m + (1 - m) * step * 0.006;
        const s = BUILD * f.scale * pop(clamp(f.age * 3.2));
        if (s < 0.02) return;
        let up = 0, spin = 0, tilt = 0;
        if (f.jolt > 0) {
            f.jolt = Math.max(0, f.jolt - dt / 0.6);
            const u = 1 - f.jolt;
            up = Math.sin(u * Math.PI) * (f.trick === 'wiggle' ? 0.06 : f.trick === 'scare' ? 0.42 : 0.26);
            if (f.trick === 'spin') spin = u * u * (3 - 2 * u) * Math.PI * 2;
            else if (f.trick !== 'hop') tilt = Math.sin(u * Math.PI * 6) * 0.24 * (1 - u);
        }
        at(_root, x, up, z, 0, f.yaw + spin, tilt, s);
        // Füße bleiben unten, der Rest wippt
        for (const k of [-1, 1]) {
            const w = Math.sin(f.phase + (k > 0 ? 0 : Math.PI));
            at(_loc, k * 0.095, Math.max(0, w) * 0.06 * m, Math.cos(f.phase + (k > 0 ? 0 : Math.PI)) * -0.09 * m, 0, 0, 0);
            this.foot.push(_part.multiplyMatrices(_root, _loc), SHOE);
        }
        at(_loc, 0, bob, 0, 0.07 * m + busy * 0.1 - rest * 0.05, 0, step * (0.075 * m + rest * 0.055));
        _root.multiply(_loc);
        const outfit = this.outfits[f.kind];
        if (outfit) this.wear(outfit, 'body', _root); else this.body.push(_root, f.shirt);
        const shirt = outfit ? outfit.sleeve : f.shirt;
        for (const k of [-1, 1]) {
            const swing = step * k * 0.6 * m;
            let rx = lerp(swing, -1.75, f.reach) - busy * (1.15 + Math.sin(f.age * 13 + k) * 0.28), rz = lerp(k * 0.32, -k * 0.3, Math.max(f.reach, busy));
            if (rest) { rx = k < 0 ? -1.2 : lerp(-0.8, -2.2, f.lift); rz = k < 0 ? -0.12 : lerp(0.38, -0.42, f.lift); }
            if (shock) { rx = k < 0 ? -1.2 : -2.75 + Math.sin(f.age * 22) * 0.2; rz = k < 0 ? -0.12 : 0.35; }
            at(_loc, k * 0.2, 0.41, 0.01, rx, 0, rz, 1 + (rest && k > 0 ? f.lift * 0.22 : 0));
            _part.multiplyMatrices(_root, _loc);
            this.sleeve.push(_part, shirt); this.hand.push(_part, f.skin);
            if (outfit && k > 0 && outfit.worn.hand && f.arms !== 'carry') {
                at(_loc, 0, -0.185, 0.03, Math.PI / 2 + (busy ? 0.35 : -0.35), 0, 0, 1);
                _part.multiply(_loc);
                this.wear(outfit, 'hand', _part);
            }
        }
        if (rest) {
            // zwischen Hand und Mund
            const u = f.lift, grow = pop(clamp(f.chill * 3));
            at(_loc, lerp(0.29, 0.03, u), lerp(0.3, 0.665, u), lerp(0.17, 0.245, u), lerp(-0.45, 0.1, u), lerp(0.5, 0.45, u), 0, grow * 1.1);
            _part.multiplyMatrices(_root, _loc);
            this.joint.push(_part, SHOE);
            _glow.setRGB(0.75 + f.ember * 0.9, 0.55 + f.ember * 1.6, 0.6 + f.ember * 1.6); this.ember.push(_part, _glow);
            f.tip.set(0, 0, 0.25).applyMatrix4(_part); f.mouth.set(0, 0.66, 0.32).applyMatrix4(_root);
        }
        at(_loc, 0, HEAD_Y + bob * 0.25, 0, rest * -0.16, 0, -step * 0.05 * m + rest * step * 0.05, HEAD_SIZE);
        _part.multiplyMatrices(_root, _loc);
        this.head.push(_part, f.skin);
        (rest ? this.chill : this.eyes).push(_part, SHOE);
        if (f.kind === 'guest') this.hair[f.style].push(_part, f.hair);
        else if (f.kind === 'vip') { this.vip.push(_part, SHOE); this.under.push(_part, f.hair); }
        else {
            this.under.push(_part, f.kind === 'player' ? PLAYER_HAIR : f.hair);
            if (outfit) this.wear(outfit, 'hat', _part); else this.cap.push(_part, SHOE);
        }
        if (rest || shock) f.hand.set(-0.27, 0.36, 0.27).applyMatrix4(_root); else f.hand.set(0, 0.47, 0.45).applyMatrix4(_root);
    }

    // Antippen: kleine Reaktion. false, solange die letzte noch läuft
    poke(f, trick) {
        if (f.jolt > 0.3) return false;
        f.jolt = 1; f.trick = trick;
        if (trick === 'scare') {
            f.dropped = true;
            this.drops.push({ x: f.tip.x, y: f.tip.y, z: f.tip.z, vx: (Math.random() - 0.5) * 1.2, vy: 2, rot: 0, t: 0 });
        }
        return true;
    }

    // Kippen fallen, springen einmal auf, verglimmen und verschwinden
    drawDrops(dt) {
        for (const d of this.drops) {
            d.t += dt; d.vy -= 9 * dt; d.y += d.vy * dt;
            if (d.y < FLOOR) { d.y = FLOOR; d.vy = d.vy < -1 ? -d.vy * 0.35 : 0; d.vx *= 0.5; }
            if (d.y > FLOOR) d.rot += dt * 13;
            d.x += d.vx * dt;
            at(_part, d.x, d.y, d.z, 0, d.rot, 0, BUILD * 1.15 * clamp((3.5 - d.t) * 2));
            this.joint.push(_part, SHOE);
            const g = clamp(1 - d.t / 2); _glow.setRGB(0.35 + g, 0.3 + g * 0.7, 0.3 + g * 0.5); this.ember.push(_part, _glow);
        }
        if (this.drops.length && this.drops[0].t > 3.5) this.drops.shift();
    }

    wear(outfit, slot, matrix) { const g = outfit.gear[slot]; g.visible = true; g.matrix.copy(matrix); g.matrixWorldNeedsUpdate = true; }
}

// Standbild einer Figur für Symbole und Umkleide: Liste aus [Geometrie, Farbe, Matrix]
export function statue({ hat = 'cap', body = null, hand = null, shirt = '#f4f3ee', skin = PLAYER_SKIN, hair = PLAYER_HAIR, style = -1 } = {}) {
    const parts = [], root = new THREE.Matrix4();
    const add = (g, color, m = root) => parts.push([g, new THREE.Color(color), m.clone()]);
    add(body ? gearModel(body) : BODY, body ? '#ffffff' : shirt);
    for (const k of [-1, 1]) {
        add(FOOT, '#ffffff', at(_loc, k * 0.095, 0, 0, 0, k * 0.15, 0));
        at(_loc, k * 0.2, 0.41, 0.01, hand && k > 0 ? -0.75 : -0.1, 0, k * 0.42);
        add(SLEEVE_GEO, body ? SLEEVE[body] : shirt, _loc); add(HAND_GEO, skin, _loc);
        if (hand && k > 0) add(gearModel(hand), '#ffffff', _part.copy(_loc).multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0.75, 0.25, -0.5)).setPosition(0, -0.185, 0.035)));
    }
    at(_loc, 0, HEAD_Y, 0, 0, 0, 0, HEAD_SIZE);
    add(HEAD_GEO, skin, _loc); add(EYES, '#ffffff', _loc);
    if (style >= 0) add(HAIR[style], hair, _loc); else { add(UNDER, hair, _loc); add(gearModel(hat), '#ffffff', _loc); }
    return parts;
}
