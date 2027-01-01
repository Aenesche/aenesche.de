// 3D-Ansicht: Kamera, Licht, Laden, Figuren und alles, was in der Welt schwebt.
import * as THREE from 'three';
import { COUNTER_Y, machinesAt } from './data.js';
import { fmt } from './format.js';
import { Builder, mesh, LIT, AIR, Pool, model, clamp, lerp, pop } from './scene/kit.js';
import { THEMES } from './scene/themes.js';
import { VEHICLES, headlights } from './scene/props.js';
import { Crowd, newFigure } from './scene/people.js';
import { Stations, footprint, BENCH_TOP } from './scene/stations.js';
import { Overlay } from './scene/overlay.js';
import { Studio, COIN, CRATE } from './scene/icons.js';

const PITCH = 61 * Math.PI / 180, FOV = 10;
const SIN = Math.sin(PITCH), COS = Math.cos(PITCH);
const MIN_COLUMNS = 7.4, MIN_ROWS = 13.4;       // kleine Läden nicht größer als so zeigen
const TOUCH = 26;                               // halbe Mindestgröße zum Antippen in px
const PARTY = ['#35b34a', '#ffd23a', '#ff7f9f', '#5fc3ff', '#ffffff'], GOLDS = ['#ffd23a', '#fff0a8', '#ffb81f'], WOOD = ['#c98f4e', '#e0aa66', '#a86f36'];
const CARS = ['#e59bd8', '#ffd23a', '#7fb8ff', '#ff7a5c', '#8fd67a', '#f4f1e6', '#b18cf0'];

export function createView(canvas, firstSim) {
    let sim = firstSim, def = null, theme = null, world = [], lamps = [], time = 0, zoom = 0;
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(FOV, 1, 10, 300);
    scene.background = new THREE.Color();
    const sky = new THREE.HemisphereLight(), sun = new THREE.DirectionalLight(), front = new THREE.DirectionalLight('#ffffff', 0.32);
    sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.025; sun.shadow.radius = 1.6;
    front.position.set(0.3, 0.5, 1);
    scene.add(sky, sun, sun.target, front);

    const studio = new Studio(), overlay = new Overlay(scene, studio), crowd = new Crowd(scene), stations = new Stations(scene);
    const crates = new Pool(scene, CRATE, 5), coins = new Pool(scene, COIN, 6), puffs = new Pool(scene, model((b) => b.rock(1, 0, 0, 0, '#ffffff', { bump: 0.12 })), 14, { cast: false });
    const figures = new WeakMap(), crateAge = new Map(), tipAge = new Map();
    const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _s = new THREE.Vector3();
    const place = (x, y, z, s, rx = 0, ry = 0, rz = 0, sy = s) => _m.compose(_v.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), _s.set(s, sy, s));

    // ---------- Laden aufbauen ----------
    function build() {
        def = sim.def; theme = THEMES[def.theme] ?? THEMES.gasse;
        for (const m of world) { m.removeFromParent(); m.geometry.dispose(); }
        const ground = new Builder(), props = new Builder(), lit = new Builder(), air = new Builder();
        theme.build(ground, props, def.w, def.h, lit, air);
        world = [mesh(ground.build(), { cast: false }), mesh(props.build())];
        if (!lit.empty) world.push(mesh(lit.build(), { cast: false, receive: false, material: LIT }));
        if (!air.empty) world.push(mesh(air.build(), { cast: false, receive: false, material: AIR }));
        lamps = (theme.lamps?.(def.w, def.h) ?? []).map(([x, y, z, color, size, speed = 1]) => ({ x, y, z, size, speed, c: new THREE.Color(color).convertLinearToSRGB() }));
        scene.add(...world);
        scene.background.set(theme.bg);
        const L = theme.light;
        sky.color.set(L.sky); sky.groundColor.set(L.ground); sky.intensity = L.fill;
        sun.color.set(L.sun); sun.intensity = L.power; front.color.set(L.front ?? '#ffffff'); front.intensity = L.face ?? 0.32;
        stations.selected = null; stations.build(def, theme.bench);
        overlay.clear(); for (const p of fumes) p.t = p.life; crateAge.clear(); tipAge.clear(); crowd.drops.length = 0;
        crowd.dress(sim.worn); dressHelper();
        setupVehicle();
        zoom = 0.22;
        fit();
    }

    // ---------- Kamera ----------
    const size = { w: 1, h: 1, left: 0, top: 0 }, insets = { top: 0, right: 0, bottom: 0, left: 0 };
    const target = new THREE.Vector3();
    let dist = 40, unit = 50, ratio = 1;
    const mvp = new THREE.Matrix4(), out = { x: 0, y: 0 };
    // Weltpunkt in CSS-Pixel relativ zur Leinwand
    function proj(x, y, z) {
        const e = mvp.elements, w = e[3] * x + e[7] * y + e[11] * z + e[15];
        out.x = ((e[0] * x + e[4] * y + e[8] * z + e[12]) / w * 0.5 + 0.5) * size.w;
        out.y = (0.5 - (e[1] * x + e[5] * y + e[9] * z + e[13]) / w * 0.5) * size.h;
        return out;
    }
    function aim(d = dist) {
        camera.position.set(target.x, target.y + SIN * d, target.z + COS * d);
        camera.lookAt(target);
        camera.updateMatrixWorld();
        mvp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    }
    // Rückt den Raum in den Bereich, den die Oberfläche frei lässt
    function fit() {
        if (!def) return;
        const fw = Math.max(80, size.w - insets.left - insets.right), fh = Math.max(80, size.h - insets.top - insets.bottom);
        const side = Math.max(0.42, (MIN_COLUMNS - def.w) / 2), z1 = def.h + 0.35, z0 = Math.min(theme.top ?? -4.9, z1 - MIN_ROWS);
        const x0 = -side, x1 = def.w + side;
        camera.aspect = size.w / size.h;
        target.set(def.w / 2, 0, (z0 + z1) / 2);
        dist = 90;
        for (let i = 0; i < 12; i++) {
            camera.near = Math.max(5, dist * 0.5); camera.far = dist * 1.8; camera.updateProjectionMatrix();
            aim();
            const a = proj(x0, 0, z0), top = a.y, l0 = a.x, r0 = proj(x1, 0, z0).x, c = proj(x0, 0, z1), bottom = c.y, l1 = c.x, r1 = proj(x1, 0, z1).x;
            const left = Math.min(l0, l1), right = Math.max(r0, r1);
            unit = (right - left) / (x1 - x0);
            target.x += ((left + right) / 2 - insets.left - fw / 2) / unit;
            target.z += ((top + bottom) / 2 - insets.top - fh / 2) / (unit * SIN);
            dist *= lerp(1, Math.max((right - left) / fw, (bottom - top) / fh), 0.9);
        }
        aim();
        const p = proj(def.w / 2, 0, def.h / 2).x;
        unit = Math.abs(proj(def.w / 2 + 1, 0, def.h / 2).x - p);
        shadowArea();
    }
    // Der Schatten deckt nur ab, was zu sehen ist
    const ray = new THREE.Vector3(), toLight = new THREE.Matrix4(), SUN = new THREE.Vector3(-6, 13, -4.5);
    function shadowArea() {
        let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
        for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
            ray.set(sx, sy, 0.5).unproject(camera).sub(camera.position);
            const t = -camera.position.y / ray.y;
            const x = camera.position.x + ray.x * t, z = camera.position.z + ray.z * t;
            x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z);
        }
        x0 = Math.max(x0 - 1, -13); x1 = Math.min(x1 + 1, def.w + 13); z0 = Math.max(z0 - 1, -13); z1 = Math.min(z1 + 2, def.h + 6);
        sun.target.position.set((x0 + x1) / 2, 0, (z0 + z1) / 2);
        sun.position.copy(sun.target.position).add(SUN).addScaledVector(SUN, 1.2);
        sun.target.updateMatrixWorld(); sun.updateMatrixWorld();
        toLight.lookAt(sun.position, sun.target.position, camera.up).setPosition(sun.position).invert();
        const cam = sun.shadow.camera; let l = Infinity, r = -Infinity, b = Infinity, t = -Infinity, n = Infinity, f = -Infinity;
        for (const x of [x0, x1]) for (const z of [z0, z1]) for (const y of [-0.2, 2.6]) {
            ray.set(x, y, z).applyMatrix4(toLight);
            l = Math.min(l, ray.x); r = Math.max(r, ray.x); b = Math.min(b, ray.y); t = Math.max(t, ray.y); n = Math.min(n, -ray.z); f = Math.max(f, -ray.z);
        }
        Object.assign(cam, { left: l, right: r, bottom: b, top: t, near: Math.max(0.1, n - 4), far: f + 12 });
        cam.updateProjectionMatrix();
    }
    function resize() {
        const r = canvas.getBoundingClientRect();
        size.w = Math.max(1, Math.round(r.width || innerWidth)); size.h = Math.max(1, Math.round(r.height || innerHeight)); size.left = r.left; size.top = r.top;
        ratio = Math.min(2, devicePixelRatio || 1);
        renderer.setPixelRatio(ratio);
        renderer.setSize(size.w, size.h, false);
        fit();
    }

    // Wird es zu langsam, sinkt zuerst die Auflösung
    let lastFrame = 0, slow = 16, frames = 0;
    function watchSpeed() {
        const now = performance.now(), ms = now - lastFrame; lastFrame = now;
        if (ms > 250) return;
        slow += (ms - slow) * 0.03;
        if (++frames < 150 || slow < 22 || ratio <= 1) return;
        ratio = Math.max(1, ratio * 0.82); frames = 0; slow = 16;
        renderer.setPixelRatio(ratio); renderer.setSize(size.w, size.h, false);
    }

    // ---------- Verkehr ----------
    const car = { mesh: null, x: 0, dir: 1, wait: 2, on: false, mask: null, puff: 0 };
    const smoke = Array.from({ length: 14 }, () => ({ x: 0, y: 0, z: 0, t: 9 }));
    function setupVehicle() {
        if (car.mesh) { car.mesh.removeFromParent(); car.mesh.traverse((o) => o.geometry.dispose()); }
        car.mesh = null; for (const p of smoke) p.t = 9;
        if (!theme.vehicle) return;
        car.mesh = mesh(model(VEHICLES[theme.vehicle]), { receive: false });
        if (theme.night) car.mesh.add(mesh(model(headlights[theme.vehicle] ?? headlights.car), { cast: false, receive: false, material: AIR })); car.mesh.visible = false; scene.add(car.mesh);
        // Weiße Flächen sind Lack und werden je Fahrt umgefärbt
        const c = car.mesh.geometry.attributes.color; car.mask = [];
        if (theme.vehicle === 'car' || theme.vehicle === 'tractor' || theme.vehicle === 'van') for (let i = 0; i < c.count; i++) if (c.getX(i) === 1 && c.getY(i) === 1 && c.getZ(i) === 1) car.mask.push(i);
        car.on = false; car.wait = 1.5;
    }
    const paint = new THREE.Color();
    function traffic(dt) {
        if (!car.mesh) return;
        const speed = theme.speed ?? 5, road = theme.road ?? -6.6, reach = Math.min(20, size.w / unit / 2 + 5), mid = def.w / 2;
        if (!car.on) {
            if ((car.wait -= dt) > 0) { car.mesh.visible = false; return; }
            car.on = true; car.dir = Math.random() < 0.5 ? 1 : -1; car.x = mid - car.dir * reach;
            if (car.mask.length) {
                paint.set(CARS[Math.floor(Math.random() * CARS.length)]);
                const c = car.mesh.geometry.attributes.color;
                for (const i of car.mask) c.setXYZ(i, paint.r, paint.g, paint.b);
                c.needsUpdate = true;
            }
        }
        car.x += car.dir * speed * dt;
        const tail = theme.vehicle === 'train' ? 26 : 0;
        if ((car.x - mid) * car.dir > reach + tail) { car.on = false; car.wait = 5 + Math.random() * 9; return; }
        const z = road + (theme.vehicle === 'train' ? 0.2 : car.dir * (theme.lane ?? 0.95)), sea = theme.vehicle === 'boat' || theme.vehicle === 'canoe';
        car.mesh.visible = true;
        car.mesh.position.set(car.x, (theme.level ?? 0) + (sea ? Math.sin(time * 1.6) * 0.08 : Math.abs(Math.sin(time * 9)) * 0.025), z);
        car.mesh.rotation.set(sea ? Math.sin(time * 1.3) * 0.05 : 0, car.dir > 0 ? 0 : Math.PI, 0);
        if (theme.puffs !== false && (car.puff -= dt) <= 0) {
            car.puff = 0.13;
            const p = smoke.reduce((a, b) => (b.t > a.t ? b : a));
            p.x = car.x - car.dir * 1.5; p.y = 0.35; p.z = z + 0.3; p.t = 0;
        }
    }
    function drawSmoke(dt) {
        puffs.begin();
        for (const p of smoke) {
            if (p.t > 0.8) continue;
            p.t += dt; p.y += dt * 0.55; p.x -= car.dir * dt * 0.5;
            const u = p.t / 0.8, s = Math.sin(Math.min(1, u * 1.15 + 0.12) * Math.PI) * 0.34;
            if (s > 0.01) puffs.push(place(p.x, p.y, p.z, s, u * 2, u * 3 + p.x));
        }
        puffs.end();
    }

    // ---------- Figuren ----------
    function figure(o, kind) {
        let f = figures.get(o);
        if (!f) { f = newFigure(o.look ?? o.id ?? 7, kind); f.yaw = o.dir; figures.set(o, f); }
        return f;
    }
    const dressHelper = () => { if (sim.helper) crowd.dress(Object.fromEntries(Object.entries(sim.helper.worn).map(([slot, o]) => [slot, o.id])), 'helper'); };
    const edgeFade = (x) => clamp(Math.min(x + 4.9, def.w + 4.9 - x) / 0.9);
    const drawWorker = (w, dt) => {
        const f = figure(w, w.player ? 'player' : w.helper ? 'helper' : 'staff'), work = w.state === 'work', make = work && w.job && w.job.type === 'make';
        f.arms = w.carry ? 'carry' : make ? 'work' : 'swing';
        crowd.draw(f, w.x, w.y, w.dir, w.moving && !work, dt);
        if (w.carry) {
            if (f.carry !== w.carry) { f.carry = w.carry; f.price = fmt(w.carry.money); }
            const n = w.carry.count, rx = Math.cos(f.yaw) * 0.22, rz = -Math.sin(f.yaw) * 0.22, s = 1.3 * pop(clamp(f.reach * 1.2));
            for (let k = 0; k < n; k++) { const d = n > 1 ? (k ? 1 : -1) : 0; stations.jar(w.carry.product, f.hand.x + rx * d, f.hand.y, f.hand.z + rz * d, s, f.yaw, w.carry.gold); }
        } else if (f.carry) {       // gerade übergeben
            stations.throwJar(f.carry.product, f.hand, w.x, COUNTER_Y - 0.75, f.carry.gold);
            f.carry = null;
        }
    };
    // Rauchpause: Hand zum Mund, ziehen, absetzen, ausatmen, eine Weile nichts tun
    const fumes = Array.from({ length: 48 }, () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, size: 0, rot: 0, t: 1, life: 1 }));
    let lastFume = 0;
    function fume(x, y, z, vx, vy, vz, size, life) {
        const p = fumes[lastFume = (lastFume + 1) % fumes.length];
        p.x = x; p.y = y; p.z = z; p.vx = vx; p.vy = vy; p.vz = vz; p.size = size; p.life = life; p.t = 0; p.rot = Math.random() * 6;
    }
    const soft = (v) => { const u = clamp(v); return u * u * (3 - 2 * u); };
    function smokeBreak(f, dt) {
        if (!f.chill) { f.phase = Math.random() * 6; f.side = f.x < def.w / 2 ? 1 : -1; }
        f.chill += dt;
        const t = f.chill % (4.9 + f.style * 0.12);
        f.lift = soft((t - 0.7) / 0.5) * (1 - soft((t - 2.2) / 0.5));
        const drag = soft((t - 1.2) / 0.3) * (1 - soft((t - 2) / 0.35));
        f.ember = drag + (0.5 + Math.sin(time * 7 + f.style) * 0.5) * 0.12 * (1 - drag);
        if ((f.puffs -= dt) > 0) return;
        if (t > 2.6 && t < 3.7) {
            f.puffs = 0.11;
            const u = (t - 2.6) / 1.1;
            fume(f.mouth.x + f.side * 0.04, f.mouth.y, f.mouth.z, f.side * (0.75 - u * 0.4 + Math.random() * 0.2), 0.6 + Math.random() * 0.3, 0.3 * (1 - u), 0.42 + Math.random() * 0.24, 1.8 + Math.random() * 0.7);
        } else { f.puffs = 0.42; fume(f.tip.x, f.tip.y + 0.02, f.tip.z, 0.06, 0.38, 0, 0.2, 1.3); }
    }
    function drawFumes(dt) {
        for (const p of fumes) {
            if (p.t >= p.life) continue;
            p.t += dt;
            const u = clamp(p.t / p.life), slow = Math.exp(-dt * 1.2);
            p.x += p.vx * dt + Math.sin(time * 1.7 + p.rot) * dt * 0.08; p.y += p.vy * dt; p.z += p.vz * dt; p.vx *= slow; p.vz *= slow; p.vy *= Math.exp(-dt * 0.35);
            const s = proj(p.x, p.y, p.z);
            overlay.image('puff', s.x, s.y, unit * p.size * (0.3 + 0.95 * Math.sqrt(u)), Math.min(1, u * 9) * (1 - u) ** 1.2 * 0.85, p.rot + p.t * 0.5);
        }
    }
    const drawGuest = (g, dt) => {
        const f = figure(g, 'guest'), smoking = g.state === 'smoke' && g.smoking, got = (g.state === 'leave' || g.state === 'smoke') && g.order;
        f.scale = edgeFade(g.x);
        f.arms = smoking ? (f.dropped ? 'shock' : 'smoke') : got ? 'carry' : 'swing';
        if (smoking && !f.dropped) smokeBreak(f, dt);
        // Wartende wippen ungeduldig, wer dran ist schaut zum Tresen
        crowd.draw(f, g.x, g.y, g.dir, g.moving, dt);
        if (got && f.scale > 0.05) stations.jar(sim.eco.stations[g.order.station].product, f.hand.x, f.hand.y, f.hand.z, (smoking ? 0.85 : 1.05) * f.scale, f.yaw);
        const ask = g.state === 'wait' && g.taken && g.order.left > 0;
        f.seen = clamp(f.seen + (ask ? dt * 5 : -dt * 8));
    };

    // ---------- Schwebendes ----------
    const HEAD = 1.12;
    function floating(dt) {
        overlay.begin(size.w, size.h);
        for (const l of lamps) { const p = proj(l.x, l.y, l.z), k = 0.5 + Math.sin(time * 2.4 * l.speed + l.x * 2.1) * 0.5; overlay.glow(p.x, p.y, unit * l.size * (0.92 + k * 0.12), l.c.r, l.c.g, l.c.b, 0.1 + k * 0.22); }
        for (const g of sim.guests) if (g.smoking) { const f = figures.get(g); if (!f || f.dropped) continue; const p = proj(f.tip.x, f.tip.y, f.tip.z); overlay.glow(p.x, p.y, unit * (0.3 + f.ember * 0.5), 1, 0.5, 0.12, 0.35 + f.ember * 0.65); }
        drawFumes(dt);
        for (let i = 0; i < def.stations.length; i++) {
            const open = sim.levels[i] > 0, next = i === stations.next;
            if (!open && !next) continue;
            const { sign, product, wall } = sim.layout[i];
            if (open) { const p = proj(sign.x, BENCH_TOP + 0.05, sign.y); overlay.image(product, p.x, p.y, unit * 0.7); } else {
                const f = footprint(def, i, 1), p = proj((f.x0 + f.x1) / 2, 0.03, (f.z0 + f.z1) / 2);
                overlay.image(product, p.x, p.y, unit * 0.66, 0.55);
            }
            const mark = i === sim.skillOn('popular') ? 'heart' : i === sim.skillOn('soldout') ? 'stop' : null;
            if (mark) { const p = proj(sign.x, BENCH_TOP, sign.y); overlay.image(mark, p.x + (wall === 'R' ? -0.3 : 0.3) * unit, p.y + unit * 0.24, Math.max(18, unit * 0.46) * (1 + Math.sin(time * 4) * 0.06)); }
            if (stations.selected !== i && sim.canLevel(i)) {
                const p = proj(sign.x, open ? BENCH_TOP : 0, sign.y), s = Math.max(20, unit * 0.52) * (1 + Math.sin(time * 5 + i) * 0.05);
                overlay.image('up', p.x + (wall === 'R' ? 0.36 : -0.36) * unit, p.y - unit * 0.46, s);
            }
        }
        const d = Math.max(26, unit * 0.98);
        for (const g of sim.guests) {
            const f = figures.get(g);
            if (!f || f.seen <= 0 || !g.order) continue;
            const p = proj(f.x, HEAD, f.z), s = d * pop(f.seen);
            overlay.bubble(p.x + d * 0.5, p.y - d * 0.12 + (d - s) * 0.4, s, sim.eco.stations[g.order.station].product, Math.max(1, g.order.left));
        }
        for (const w of sim.workers) {
            if (w.state !== 'work' || !w.job || w.dur < 0.3) continue;
            const p = proj(w.x, HEAD + 0.2, w.y);
            overlay.pie(p.x, p.y - unit * 0.12, Math.max(17, unit * 0.46), clamp(w.t / w.dur));
        }
        for (const w of sim.workers) {      // Wert der Ware über dem Kopf
            const f = w.carry && figures.get(w);
            if (!f || !f.price) continue;
            const top = proj(w.x, HEAD + 0.35, w.y).y, p = proj(f.hand.x, f.hand.y + 0.62, f.hand.z);
            overlay.price(p.x, Math.min(top, p.y), f.price, Math.max(16, unit * 0.36) * pop(clamp(f.reach * 1.2)), w.carry.gold);
        }
        for (const w of sim.workers) if (w.carry && w.carry.gold) { const f = figures.get(w), p = proj(f.hand.x, f.hand.y + 0.25, f.hand.z); overlay.glow(p.x, p.y, unit * 1.7, 1, 0.8, 0.2, 0.55); overlay.image('spark', p.x + Math.sin(time * 4) * unit * 0.3, p.y - unit * 0.2, unit * 0.22, 0.6 + Math.sin(time * 9) * 0.4, time); }
        const v = sim.vip;
        if (v) {
            const p = proj(v.x, 0.7, v.y), a = edgeFade(v.x), x = p.x, y = p.y;
            overlay.glow(x, y, unit * (2.7 + Math.sin(time * 3) * 0.2), 1, 0.78, 0.2, 0.6 * a);
            for (let i = 0; i < 4; i++) { const u = (time * 0.7 + i / 4) % 1, q = i * 1.9 + Math.floor(time * 0.7 + i / 4) * 2.3; overlay.image('spark', x + Math.sin(q) * unit * 0.6, y + (0.4 - u) * unit * 1.1, unit * 0.26 * Math.sin(u * Math.PI), a, u * 2); }
            if (!v.leaving && a > 0.9) { const s = Math.max(30, unit * 1.05), b = Math.abs(Math.sin(time * 3)) * unit * 0.12; overlay.bubble(x + s * (v.side < 0 ? 0.55 : 0.4), y - unit * 0.72 - b, s, 'coin', 0, true); }
        }
        for (const t of sim.tips) { const p = proj(t.x, 0.8, t.y); overlay.glow(p.x, p.y, unit * 1.3, 1, 0.8, 0.25, 0.4 + Math.sin(time * 5) * 0.12); }
        overlay.effects(dt, proj, unit);
        overlay.end();
    }

    function extras(dt) {
        crates.begin(); coins.begin();
        for (const c of sim.crates) {
            const age = (crateAge.get(c.id) ?? 0) + dt; crateAge.set(c.id, age);
            const fall = clamp(age / 0.35), y = (1 - fall * fall) * 5, beat = (age * 0.9) % 1, shake = age > 0.6 && beat < 0.5 ? Math.sin(beat * 50) * 0.075 * (1 - beat * 2) : 0;
            const squash = age > 0.35 && age < 0.6 ? 1 - Math.sin((age - 0.35) * 12.5) * 0.18 : 1;
            crates.push(place(c.x, y + Math.abs(shake) * 0.6, c.y, 1, 0, shake * 0.8 + 0.12, shake, squash));
        }
        for (const t of sim.tips) {
            const age = (tipAge.get(t.id) ?? 0) + dt; tipAge.set(t.id, age);
            const hop = Math.abs(Math.sin(time * 2.6 + t.id)) * 0.16;
            coins.push(place(t.x, 0.66 + 0.26 + hop, t.y, 0.56 * pop(clamp(age * 3)), Math.PI / 2 - 0.55, Math.sin(time * 2 + t.id) * 0.5));
        }
        crates.end(); coins.end();
    }

    // ---------- Ereignisse ----------
    const middle = (i) => { const f = footprint(def, i, Math.max(1, machinesAt(sim.levels[i]))); return { x: (f.x0 + f.x1) / 2, z: (f.z0 + f.z1) / 2 }; };
    const on = {
        pay: (e) => { overlay.label(e.x, 0.95, e.y, fmt(e.money), { gold: e.gold, size: e.gold ? 1.3 : 1 }); if (e.gold) overlay.burst(e.x, 0.9, e.y, GOLDS, 10, 0.8); },
        harvest: (e) => {
            stations.harvested(e.station, e.machine);
            const p = sim.layout[e.station]?.plants[e.machine]; if (!p) return;
            overlay.burst(p.x, 1.05, p.y, e.gold ? GOLDS : ['#5fc24a', '#8fe07a'], e.gold ? 16 : 5, e.gold ? 1 : 0.55);
        },
        level: (e) => { stations.kick(e.station); const p = middle(e.station); overlay.burst(p.x, 0.7, p.z, ['#8fe07a', '#ffffff', '#35b34a'], 6, 0.7); },
        unlock: (e) => { stations.kick(e.station); const p = middle(e.station); overlay.ringAt(p.x, 0.5, p.z); overlay.burst(p.x, 0.7, p.z, PARTY, 34, 1.15); },
        star: (e) => {
            stations.kick(e.station); const p = middle(e.station);
            overlay.ringAt(p.x, 0.5, p.z); overlay.burst(p.x, 0.7, p.z, [...GOLDS, ...PARTY], 34, 1.15);
            overlay.float(p.x, 1.1, p.z, 'star', 0.95); overlay.label(p.x + 0.95, 1.2, p.z, '+' + e.gems, { icon: 'gem', size: 1.15 });
        },
        upgrade: ({ upgrade: u }) => {
            if (u.station != null && sim.levels[u.station]) { stations.kick(u.station); const p = middle(u.station); overlay.burst(p.x, 0.8, p.z, PARTY, 20); overlay.float(p.x, 1, p.z, 'up', 0.7); } else if (u.type === 'walk') for (const w of sim.workers) overlay.float(w.x, 1.2, w.y, 'up', 0.45); else if (u.type === 'guest') overlay.burst(def.w / 2, 1, -2.4, PARTY, 26, 1.2);
        },
        crate: (e) => { overlay.ringAt(e.x, 0.1, e.y); },
        'crate-open': (e) => { crateAge.delete(e.id); overlay.ringAt(e.x, 0.4, e.y); overlay.burst(e.x, 0.5, e.y, [...WOOD, '#8fe07a', '#ffd23a'], 28, 1.1); },
        'vip-tap': (e) => { overlay.burst(e.x, 1, e.y, GOLDS, 40, 1.3); overlay.label(e.x, 1.4, e.y, fmt(e.money), { gold: true, size: 1.5 }); if (e.gems) overlay.label(e.x, 2, e.y, '+' + e.gems, { icon: 'gem', size: 1.2 }); },
        'tip-tap': (e) => { tipAge.delete(e.id); overlay.burst(e.x, 0.9, e.y, GOLDS, 12, 0.8); overlay.label(e.x, 1.1, e.y, fmt(e.money), { gold: true, size: 1.15 }); },
        happy: (e) => { const g = sim.guests.find((o) => o.id === e.id); if (g) overlay.float(g.x, 1.6, g.y, 'heart', 0.42); },
        boost: () => { for (const w of sim.workers) { overlay.float(w.x, 1.25, w.y, 'spark', 0.5); overlay.burst(w.x, 0.9, w.y, GOLDS, 10, 0.8); } },
        skill: (e) => { stations.kick(e.station); const p = middle(e.station); overlay.ringAt(p.x, 0.5, p.z); overlay.float(p.x, 1.1, p.z, e.kind === 'popular' ? 'heart' : 'stop', 0.9); },
        helper: (e) => { dressHelper(); overlay.ringAt(e.x, 0.3, e.y); overlay.burst(e.x, 0.9, e.y, PARTY, 34, 1.15); },
        'helper-gone': (e) => { overlay.burst(e.x, 0.8, e.y, ['#ffffff', '#dfe6ea'], 18, 0.7); },
        wear: () => { crowd.dress(sim.worn); const w = sim.workers.find((o) => o.player); if (w) overlay.burst(w.x, 0.9, w.y, PARTY, 16, 0.9); },
        'item-up': () => { const w = sim.workers.find((o) => o.player); if (w) overlay.burst(w.x, 0.9, w.y, GOLDS, 14, 0.9); },
    };

    // ---------- Antippen ----------
    const near = (x, y, px, py, r) => { const d = Math.hypot(px - x, py - y); return d <= Math.max(TOUCH, r) ? d : Infinity; };
    function pick(clientX, clientY) {
        const x = clientX - size.left, y = clientY - size.top;
        let best = null, bestD = Infinity;
        const test = (hit, wx, wy, wz, r) => { const p = proj(wx, wy, wz), d = near(x, y, p.x, p.y, r); if (d < bestD) { bestD = d; best = hit; } };
        for (const t of sim.tips) test({ type: 'tip', id: t.id }, t.x, 0.9, t.y, unit * 0.5);
        for (const c of sim.crates) test({ type: 'crate', id: c.id }, c.x, 0.35, c.y, unit * 0.75);
        if (sim.vip && !sim.vip.leaving) { test({ type: 'vip' }, sim.vip.x, 0.55, sim.vip.y, unit * 0.75); test({ type: 'vip' }, sim.vip.x + 0.4, 1.7, sim.vip.y, unit * 0.7); }
        if (best) return best;
        for (let i = 0; i < def.stations.length; i++) {
            if (!sim.levels[i] && i !== stations.next) continue;
            const f = footprint(def, i, Math.max(1, stations.items[i].machines));
            const a = proj(f.x0, 0, f.z1), ax = a.x, ay = a.y, b = proj(f.x1, 0.9, f.z0), bx = b.x, by = b.y;
            const padX = Math.max(5, (44 - (bx - ax)) / 2), padY = Math.max(5, (44 - (ay - by)) / 2);
            const dx = Math.max(ax - padX - x, x - bx - padX, 0), dy = Math.max(by - padY - y, y - ay - padY, 0);
            if (dx || dy) continue;
            const d = Math.hypot(x - (ax + bx) / 2, y - (ay + by) / 2);
            if (d < bestD) { bestD = d; best = { type: 'station', index: i }; }
        }
        if (best) return best;
        for (const g of sim.guests) test({ type: 'person', who: 'guest', person: g }, g.x, 0.6, g.y, unit * 0.5);
        for (const w of sim.workers) test({ type: 'person', who: w.player ? 'player' : w.helper ? 'helper' : 'staff', person: w }, w.x, 0.6, w.y, unit * 0.5);
        return best;
    }

    // Figur angetippt: Raucher erschrecken, alle anderen hüpfen, drehen sich oder wackeln. Gibt die Art zurück
    const TRICKS = ['hop', 'spin', 'wiggle'];
    function poke(o) {
        const f = figures.get(o);
        if (!f) return null;
        const trick = o.smoking && !f.dropped ? 'scare' : TRICKS[Math.floor(Math.random() * TRICKS.length)];
        if (!crowd.poke(f, trick)) return null;
        if (trick === 'scare') {
            overlay.float(f.x, 1.5, f.z, 'alarm', 0.7);
            for (let i = 0; i < 5; i++) fume(f.mouth.x, f.mouth.y, f.mouth.z, (Math.random() - 0.5) * 1.4, 0.5 + Math.random() * 0.4, 0.2, 0.4, 1.2);
        }
        return trick;
    }

    const client = (x, y, z) => { const p = proj(x, y, z); return { x: p.x + size.left, y: p.y + size.top }; };

    renderer.setPixelRatio(1);
    resize();
    build();

    return {
        setSim(next) { sim = next; build(); },
        resize,
        setInsets(next) {
            let changed = false;
            for (const k in insets) { const v = Math.round(next[k] ?? 0); if (v !== insets[k]) { insets[k] = v; changed = true; } }
            if (changed) fit();
        },
        render(dt) {
            if (sim.def !== def) build();
            time += dt;
            if (zoom > 0.0005) { zoom *= Math.exp(-dt * 6); aim(dist * (1 + zoom)); } else if (zoom) { zoom = 0; aim(); }
            stations.begin(); crowd.begin();
            for (const w of sim.workers) drawWorker(w, dt);
            for (const g of sim.guests) drawGuest(g, dt);
            if (sim.vip) { const f = figure(sim.vip, 'vip'); f.scale = edgeFade(sim.vip.x) * 1.12; crowd.draw(f, sim.vip.x, sim.vip.y, sim.vip.dir, sim.vip.moving, dt); }
            crowd.drawDrops(dt);
            stations.update(sim, dt, time);
            stations.end(); crowd.end();
            extras(dt); traffic(dt); drawSmoke(dt);
            floating(dt);
            renderer.render(scene, camera);
            watchSpeed();
        },
        handleEvents(events) {
            if (sim.def !== def) build();
            for (const e of events) on[e.type]?.(e);
        },
        pick, poke,
        anchor(i) { const s = sim.layout[i]?.sign; if (!s) return { x: 0, y: 0 }; const p = client(s.x, BENCH_TOP, s.y); p.y -= unit * 0.42; return p; },
        project: (x, y, height = 0) => client(x, height, y),
        select(i) { stations.selected = i; if (i != null) stations.kick(i); },
        icon: (kind, id) => studio.icon(kind, id),
        portrait: (worn, look) => studio.portrait(worn ?? {}, look),
        stats: () => ({ calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, geometries: renderer.info.memory.geometries }),
    };
}
