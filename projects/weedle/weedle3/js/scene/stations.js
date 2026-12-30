// Tresen, Beete mit Töpfen, gestrichelter Platz für das nächste Beet, getragene Gläser.
import * as THREE from 'three';
import { model, mesh, Pool, clamp, lerp, pop } from './kit.js';
import { PRODUCTS, COUNTER_Y, machinesAt } from '../data.js';
import { POT, SOIL, POT_Y, DARK, LIGHT, greenModel, budModel, jar } from './plants.js';

export const BENCH_TOP = 0.52;
const COUNTER_TOP = 0.62;
const YOUNG = 0.52;             // Größe einer Pflanze, um die sich gerade niemand kümmert
const JAR_FLY = 0.28;
const IDS = Object.keys(PRODUCTS);
const benchLength = (machines) => 1 + Math.max(1, machines) * 0.9 - 0.03;

// Rechteck eines Beets mit n Töpfen in Kacheln
export function footprint(def, i, n) {
    const [, wall, at] = def.stations[i], len = benchLength(n);
    if (wall === 'B') return { x0: at + 0.03, x1: at + len, z0: def.h - 0.96, z1: def.h - 0.03 };
    return wall === 'L' ? { x0: 0.03, x1: 0.96, z0: at + 0.03, z1: at + len } : { x0: def.w - 0.96, x1: def.w - 0.03, z0: at + 0.03, z1: at + len };
}

function benchModel(def, i, n, look, origin) {
    const f = footprint(def, i, n), id = def.stations[i][0], w = f.x1 - f.x0, d = f.z1 - f.z0, x = (f.x0 + f.x1) / 2 - origin.x, z = (f.z0 + f.z1) / 2 - origin.y;
    return model((b) => {
        b.box(w - 0.04, 0.2, d - 0.04, x, 0, z, look.base);
        b.box(w - 0.02, 0.05, d - 0.02, x, 0.2, z, DARK[id]);
        b.box(w - 0.04, 0.16, d - 0.04, x, 0.25, z, look.side);
        b.box(w, 0.12, d, x, BENCH_TOP - 0.12, z, look.top, { r: 0.025 });
        // Schild
        b.box(0.74, 0.035, 0.74, 0, BENCH_TOP, 0, LIGHT[id], { r: 0.02 }); b.box(0.64, 0.02, 0.64, 0, BENCH_TOP + 0.03, 0, '#fffdf6');
    });
}

function counterModel(w, look) {
    return model((b) => {
        const cut = Math.round(w * 0.6 * 2) / 2;
        for (const [x0, x1, top, side] of [[0.02, cut - 0.03, look.top, look.side], [cut + 0.03, w - 0.02, look.alt, look.altSide]]) {
            const x = (x0 + x1) / 2, len = x1 - x0;
            b.box(len, 0.13, 0.94, x, COUNTER_TOP - 0.13, COUNTER_Y, top, { r: 0.035 });
            b.box(len - 0.05, 0.14, 0.86, x, COUNTER_TOP - 0.27, COUNTER_Y, side);
            for (const p of [x0 + 0.12, x1 - 0.12]) for (const s of [-1, 1]) b.box(0.14, COUNTER_TOP - 0.27, 0.14, p, 0, COUNTER_Y + s * 0.34, look.base);
        }
    });
}

function dashes(f) {
    return model((b) => {
        const w = f.x1 - f.x0, d = f.z1 - f.z0, t = 0.07;
        const row = (len, put) => { const n = Math.round(len / 0.26) | 1, k = len / n; for (let i = 0; i < n; i += 2) put(k * i, k * (i + 1)); };
        row(w, (a, c) => { b.rect(f.x0 + a, f.z0, f.x0 + c, f.z0 + t, 0.035, '#fff'); b.rect(f.x0 + a, f.z1 - t, f.x0 + c, f.z1, 0.035, '#fff'); });
        row(d, (a, c) => { b.rect(f.x0, f.z0 + a, f.x0 + t, f.z0 + c, 0.035, '#fff'); b.rect(f.x1 - t, f.z0 + a, f.x1, f.z0 + c, 0.035, '#fff'); });
    });
}

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _s = new THREE.Vector3();
const place = (x, y, z, s, sy = s, rx = 0, ry = 0, rz = 0) => _m.compose(_v.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), _s.set(s, sy, s));
const GOLD = new THREE.Color('#ffd23a'), WHITE = new THREE.Color(1, 1, 1);
const TINT = Object.fromEntries(IDS.map((id) => [id, new THREE.Color(LIGHT[id]).lerp(new THREE.Color('#fff4e0'), 0.55)]));

export class Stations {
    constructor(scene) {
        this.scene = scene;
        this.pot = new Pool(scene, POT, 18); this.soil = new Pool(scene, SOIL, 18, { cast: false, receive: true });
        this.green = {}; this.buds = {}; this.jars = {};
        for (const id of IDS) {
            this.green[id] = new Pool(scene, greenModel(id), 3);
            this.buds[id] = new Pool(scene, budModel(id), 3, { cast: false });
            this.jars[id] = new Pool(scene, jar(id), 24);
        }
        this.pools = [this.pot, this.soil, ...IDS.flatMap((id) => [this.green[id], this.buds[id], this.jars[id]])];
        this.fill = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.3, depthWrite: false });
        this.line = new THREE.MeshBasicMaterial({ color: '#ffffff' });
        this.glow = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.8, depthWrite: false });
        this.plane = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
        this.halo = new THREE.Mesh(this.plane, this.glow); this.halo.visible = false; scene.add(this.halo);
        this.free = new THREE.Mesh(this.plane, this.fill); scene.add(this.free);
        this.frame = new THREE.Mesh(new THREE.BufferGeometry(), this.line); scene.add(this.frame);
        this.counter = null; this.items = []; this.flying = [];
        this.selected = null;
    }

    build(def, look) {
        this.clear();
        this.def = def; this.look = look;
        this.counter = mesh(counterModel(def.w, look)); this.scene.add(this.counter);
        this.items = def.stations.map((_, i) => ({ i, machines: 0, mesh: null, bounce: 1, fresh: true, plants: [0, 1, 2].map(() => ({ grow: YOUNG, age: 0, kick: 0 })) }));
        this.next = -2;
    }
    clear() {
        if (this.counter) { this.counter.removeFromParent(); this.counter.geometry.dispose(); this.counter = null; }
        for (const it of this.items) if (it.mesh) { it.mesh.removeFromParent(); it.mesh.geometry.dispose(); }
        this.items = []; this.flying.length = 0;
    }

    // Passt Bänke und Vorschau an die Stufen an
    sync(sim) {
        for (const it of this.items) {
            const n = machinesAt(sim.levels[it.i]);
            if (n === it.machines) continue;
            const origin = sim.layout[it.i].sign;
            if (it.mesh) { it.mesh.removeFromParent(); it.mesh.geometry.dispose(); }
            it.mesh = mesh(benchModel(this.def, it.i, n, this.look, origin));
            it.mesh.position.set(origin.x, 0, origin.y);
            this.scene.add(it.mesh);
            for (let m = it.machines; m < n; m++) it.plants[m].age = it.fresh ? 1 : 0;
            it.machines = n;
        }
        for (const it of this.items) it.fresh = false;
        const next = sim.levels.findIndex((l) => !l);
        if (next === this.next) return;
        this.next = next;
        this.free.visible = this.frame.visible = next >= 0;
        if (next < 0) return;
        const f = footprint(this.def, next, 1);
        this.frame.geometry.dispose(); this.frame.geometry = dashes(f);
        this.free.position.set((f.x0 + f.x1) / 2, 0.028, (f.z0 + f.z1) / 2); this.free.scale.set(f.x1 - f.x0, 1, f.z1 - f.z0);
    }

    kick(i) { if (this.items[i]) this.items[i].bounce = 0; }
    harvested(i, m) { const p = this.items[i]?.plants[m]; if (p) p.kick = 1; }
    throwJar(product, from, x, z, gold) { if (this.flying.length < 12) this.flying.push({ product, x0: from.x, y0: from.y, z0: from.z, x, z, gold, t: 0 }); }

    begin() { for (const p of this.pools) p.begin(); }
    end() { for (const p of this.pools) p.end(); }
    jar(product, x, y, z, s, yaw = 0, gold = false) { this.jars[product].push(place(x, y, z, s, s, 0, yaw, 0), gold ? GOLD : WHITE); }

    update(sim, dt, time) {
        this.sync(sim);
        for (const it of this.items) {
            if (!it.machines) continue;
            it.bounce = Math.min(1, it.bounce + dt * 3);
            const b = it.bounce < 1 ? Math.sin(it.bounce * Math.PI * 3) * (1 - it.bounce) * 0.09 : 0;
            it.mesh.scale.set(1 - b * 0.6, 1 + b * 2, 1 - b * 0.6);
            const { product, plants } = sim.layout[it.i];
            for (let m = 0; m < it.machines; m++) {
                const p = it.plants[m];
                let goal = YOUNG, busy = false;
                for (const w of sim.workers) if (w.state === 'work' && w.job && w.job.type === 'make' && w.job.station === it.i && w.job.machine === m) { goal = lerp(YOUNG, 1.12, clamp(w.t / w.dur)); busy = true; }
                p.grow = lerp(p.grow, goal, Math.min(1, dt * (busy ? 14 : 9)));
                p.age = Math.min(1, p.age + dt * 2.6); p.kick = Math.max(0, p.kick - dt * 3.5);
                const s = pop(p.age), x = plants[m].x, z = plants[m].y, y = BENCH_TOP * (1 + b * 2);
                if (s < 0.02) continue;
                const sq = 1 + Math.sin(p.kick * Math.PI) * 0.22;
                this.pot.push(place(x, y, z, 1.12 * s, 1.12 * s / sq), TINT[product]); this.soil.push(_m);
                const sway = Math.sin(time * 1.8 + it.i * 2 + m) * 0.035 + (busy ? Math.sin(time * 15) * 0.03 : 0);
                this.green[product].push(place(x, y + POT_Y * 1.12 * s, z, s * (0.55 + p.grow * 0.6), s * (0.4 + p.grow * 0.75), 0, m * 1.3, sway));
                this.buds[product].push(place(x, y + POT_Y * 1.12 * s, z, s * (0.46 + p.grow * 0.72), s * (0.36 + p.grow * 0.78), 0, m * 1.3, sway));
            }
        }
        let k = 0;
        for (const f of this.flying) {
            f.t += dt / JAR_FLY;
            if (f.t >= 1) continue;
            this.flying[k++] = f;
            this.jar(f.product, lerp(f.x0, f.x, f.t), lerp(f.y0, 0.5, f.t) + Math.sin(f.t * Math.PI) * 0.35, lerp(f.z0, f.z, f.t), 1.1, f.t * 3, f.gold);
        }
        this.flying.length = k;
        const s = this.selected, show = s != null && this.items[s] && (sim.levels[s] > 0 || s === this.next);
        this.halo.visible = !!show;
        if (show) {
            const f = footprint(this.def, s, this.items[s].machines), pad = 0.15 + Math.sin(time * 5) * 0.03;
            this.halo.position.set((f.x0 + f.x1) / 2, 0.02, (f.z0 + f.z1) / 2); this.halo.scale.set(f.x1 - f.x0 + pad * 2, 1, f.z1 - f.z0 + pad * 2);
        }
        this.fill.opacity = this.next >= 0 && sim.canLevel(this.next) ? 0.38 + Math.sin(time * 4) * 0.12 : 0.24;
    }
}
