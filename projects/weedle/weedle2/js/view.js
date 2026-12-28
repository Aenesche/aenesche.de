// Spielansicht: three.js-Szene plus 2D-Ebene. Liest nur aus sim, ändert dort nichts.
import * as THREE from 'three';
import { Builder, Pool, blobTexture } from './scene/geo.js';
import { plantGeo, goldenGeo } from './scene/models.js';
import { Crowd, lookOf, setMatrix } from './scene/crowd.js';
import { spring, settle } from './scene/jiggle.js';
import { buildBed, selectGeo, tierOf, SOIL } from './scene/beds.js';
import { THEMES } from './scene/themes.js';
import { Overlay } from './scene/overlay.js';
import { drawIcon, GREEN, AMBER, CREAM, CORAL } from './art.js';
import { PRODUCTS } from './data.js';
import { fmt } from './format.js';

const PITCH = (53 * Math.PI) / 180, SIN = Math.sin(PITCH), COS = Math.cos(PITCH), WALL = 2.95;
const m = new THREE.Matrix4();
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

// Bildatlas für Schilder und Poster, je Laden neu gefüllt
class Atlas {
    constructor() { this.c = document.createElement('canvas'); this.c.width = this.c.height = 1024; this.x = this.c.getContext('2d'); this.tex = new THREE.CanvasTexture(this.c); this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.anisotropy = 4; this.reset(); }
    reset() { this.px = this.py = this.rowH = 0; this.keys = new Map(); this.jobs = []; this.x.clearRect(0, 0, 1024, 1024); }
    paint([X, Y, W, H, fn]) { const c = this.x; c.save(); c.clearRect(X, Y, W, H); c.beginPath(); c.rect(X, Y, W, H); c.clip(); c.translate(X, Y); fn(c, W, H); c.restore(); }
    add(w, h, fn, key) {
        if (key && this.keys.has(key)) return this.keys.get(key);
        const s = Math.min(150, 500 / w, 300 / h), W = Math.round(w * s), H = Math.round(h * s);
        if (this.px + W + 4 > 1024) { this.px = 0; this.py += this.rowH + 4; this.rowH = 0; }
        if (this.py + H > 1024) { this.px = this.py = 0; } // darf nicht vorkommen
        const X = this.px, Y = this.py; this.px += W + 4; this.rowH = Math.max(this.rowH, H);
        const job = [X, Y, W, H, fn]; this.jobs.push(job); this.paint(job); this.tex.needsUpdate = true;
        const uv = [(X + 0.5) / 1024, 1 - (Y + H - 0.5) / 1024, (X + W - 0.5) / 1024, 1 - (Y + 0.5) / 1024]; if (key) this.keys.set(key, uv); return uv;
    }
    repaint() { this.jobs.forEach((j) => this.paint(j)); this.tex.needsUpdate = true; } // nach dem Laden der Schrift
}

export function createView(canvas, sim) {
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.info.autoReset = false;
    const scene = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 260), over = new Overlay(canvas), atlas = new Atlas();
    const blobTex = blobTexture();
    const mats = {
        lit: new THREE.MeshLambertMaterial({ vertexColors: true }), glow: new THREE.MeshBasicMaterial({ vertexColors: true }),
        glass: new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 0.38, depthWrite: false }),
        decal: new THREE.MeshLambertMaterial({ map: atlas.tex, transparent: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
        blob: new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, opacity: 0.3, color: '#3a2440', depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }),
        select: new THREE.MeshBasicMaterial({ color: '#fffbe8' }),
    };
    const sun = new THREE.DirectionalLight('#fff', 2.5), hemi = new THREE.HemisphereLight('#fff', '#ccc', 1.7);
    sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.025; sun.shadow.radius = 3.2; scene.add(sun, sun.target, hemi);
    const crowd = new Crowd(scene, mats);
    const plants = { sprout: new Pool(scene, plantGeo('sprout'), mats.lit, 24), bush: new Pool(scene, plantGeo('bush'), mats.lit, 24) };
    const golden = new THREE.Mesh(goldenGeo(), mats.lit); golden.castShadow = true; golden.visible = false; scene.add(golden);
    const select = new THREE.Mesh(new THREE.BufferGeometry(), mats.select); select.visible = false; scene.add(select);

    let W = 1, H = 1, dpr = 1, u = 40, cx = 0, cz = 0, panY = 0, panX = 0, panMax = 0, ins = { top: 0, bottom: 0, left: 0, right: 0 };
    let world = null, built = -1, time = 0, selected = null, reduced = false, trans = null, pending = false, glowIn = 0, lastOrder = new Map(), info = {}, infoIn = 0;

    // ---------- Laden aufbauen ----------
    function clearWorld() {
        if (!world) return; for (const o of world.objs) { scene.remove(o); o.geometry.dispose(); } for (const b of Object.values(world.beds)) dropBed(b); world = null; renderer.renderLists.dispose();
    }
    function dropBed(b) { for (const o of [b.lit, b.glow]) if (o) { scene.remove(o); o.geometry.dispose(); } }
    function build() {
        clearWorld(); over.clear(); crowd.state.clear(); crowd.counterY = sim.loc.counterY; crowd.looks = crowd.vips = null; lastOrder.clear(); atlas.reset(); info = {}; infoIn = 0;
        const loc = sim.loc, th = THEMES[loc.theme] || THEMES.garage, k = { L: new Builder(), G: new Builder(), A: new Builder(), D: new Builder(), S: new Builder(), w: loc.w, h: loc.h, cy: loc.counterY, loc, atlas, icon: (c, n, s) => drawIcon(c, n, s) };
        const movers = th.build(k) || [], objs = [];
        const add = (b, mat, { cast = false, recv = false, order = 0 } = {}) => { if (b.empty) return null; const o = new THREE.Mesh(b.build(), mat); o.castShadow = cast; o.receiveShadow = recv; o.renderOrder = order; o.matrixAutoUpdate = false; scene.add(o); objs.push(o); return o; };
        add(k.L, mats.lit, { cast: true, recv: true }); add(k.G, mats.glow); add(k.D, mats.decal, { recv: true, order: 1 }); add(k.S, mats.blob, { order: 2 }); add(k.A, mats.glass, { order: 5 });
        const mv = movers.map((o) => { const b = new Builder(); o.build(b); const mesh = new THREE.Mesh(b.build(), mats.lit); mesh.castShadow = !o.still; mesh.receiveShadow = true; mesh.frustumCulled = false; scene.add(mesh); objs.push(mesh); return { mesh, update: o.update }; });
        scene.background = new THREE.Color(th.bg); sun.color.set(th.sun[0]); sun.intensity = th.sun[1] * 0.86; hemi.color.set(th.hemi[0]); hemi.groundColor.set(th.hemi[1]); hemi.intensity = th.hemi[2] * 0.9;
        // Passanten auf dem Gehweg
        const walkers = Array.from({ length: th.walkers }, (_, i) => { const l = lookOf(9000 + sim.locIndex * 71 + i * 37, th), dir = i % 2 ? 1 : -1; return { i, x: th.walkX ? th.walkX[0] + ((i + 0.5) / th.walkers) * (th.walkX[1] - th.walkX[0]) : -11 + i * (32 / th.walkers) + Math.random() * 2, z: loc.h + (dir > 0 ? 1.62 : 0.75) + (i % 3) * 0.08, dir, v: 0.75 + (i % 4) * 0.17, l, stop: 0 }; });
        world = { loc, th, objs, movers: mv, walkers, beds: {}, k: null }; built = sim.locIndex; time = 3 + Math.random() * 3; panY = panX = 0;
        select.visible = false; if (selected && !loc.stations.some((s) => s.id === selected)) selected = null; else if (selected) setSelected(selected);
        layout();
    }
    function syncBeds() {
        for (const st of world.loc.stations) {
            const i = info[st.id], key = i.unlocked ? `${tierOf(i)}/${i.slots}` : 'zu'; let b = world.beds[st.id]; if (b && b.key === key) continue;
            if (b) dropBed(b); const g = buildBed(st, i, world.th.bed), mk = (geo, mat, c) => { if (!geo) return null; const o = new THREE.Mesh(geo, mat); o.castShadow = o.receiveShadow = c; scene.add(o); return o; };
            world.beds[st.id] = { key, lit: mk(g.lit, mats.lit, true), glow: mk(g.glow, mats.glow, false), grow: b?.grow, wob: b?.wob, was: b?.was }; if (b) bump(st.id);
        }
    }

    // ---------- Kamera ----------
    // Bodenpunkt (x,y) in Höhe h -> CSS-Pixel
    const toScreen = (x, y, h = 0) => ({ x: W / 2 + (x - cx) * u, y: H / 2 + ((y - cz) * SIN - h * COS) * u });
    function layout() {
        if (!world) return; const { w, h } = world.loc, aw = Math.max(80, W - ins.left - ins.right), ah = Math.max(80, H - ins.top - ins.bottom);
        const top = -0.2 * SIN - WALL * COS - 0.15, bot = (h + 1.75) * SIN, span = bot - top, sw = aw / (w + 0.75), sh = ah / span;
        u = aw < ah * 1.1 ? Math.min(sw, Math.max(sh, sw * 0.9)) : Math.min(sw, sh);
        // Raum mittig in den freien Bereich, Überschuss eher der Straße geben
        const free = ah - span * u; panMax = Math.max(0, -free / 2); panY = clamp(panY, -panMax, panMax);
        const my = ins.top + ah / 2 + panY - Math.max(0, free) * 0.12, mx = ins.left + aw / 2 + panX; cx = w / 2 - (mx - W / 2) / u; cz = ((top + bot) / 2 - (my - H / 2) / u) / SIN;
        const D = 90; cam.left = -W / 2 / u; cam.right = W / 2 / u; cam.top = H / 2 / u; cam.bottom = -H / 2 / u; cam.position.set(cx, SIN * D, cz + COS * D); cam.rotation.set(-PITCH, 0, 0); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
        fitShadow(); over.resize(W, H, dpr, u);
    }
    function fitShadow() { // Schattenkamera genau auf den sichtbaren Boden legen
        const S = world.th.sun[2], ex = Math.min(17, W / 2 / u + 1.5), ez = Math.min(16, (H / 2 + panMax) / u / SIN + 2), tx = clamp(cx, -4, world.loc.w + 4), tz = clamp(cz, 0, world.loc.h);
        sun.target.position.set(tx, 0, tz); sun.position.set(tx + S[0] * 3, S[1] * 3, tz + S[2] * 5); sun.updateMatrixWorld(); sun.target.updateMatrixWorld();
        const c = sun.shadow.camera; c.position.copy(sun.position); c.lookAt(sun.target.position); c.updateMatrixWorld(); const inv = c.matrixWorldInverse.copy(c.matrixWorld).invert(), v = new THREE.Vector3(), bb = new THREE.Box3().makeEmpty();
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) for (const y of [0, 2.6]) bb.expandByPoint(v.set(tx + sx * ex, y, tz + sz * ez).applyMatrix4(inv));
        c.left = bb.min.x; c.right = bb.max.x; c.bottom = bb.min.y; c.top = bb.max.y; c.near = 1; c.far = 90; c.updateProjectionMatrix();
    }
    let maxDpr = 2;   // sinkt auf langsamen Geräten, siehe lowerQuality
    function resize() {
        W = canvas.clientWidth || innerWidth; H = canvas.clientHeight || innerHeight; dpr = Math.min(maxDpr, window.devicePixelRatio || 1);
        renderer.setPixelRatio(dpr); renderer.setSize(W, H, false); const ms = maxDpr < 2 ? 1024 : Math.max(W, H) * dpr > 1500 ? 2048 : 1536; if (sun.shadow.mapSize.x !== ms) { sun.shadow.mapSize.set(ms, ms); sun.shadow.map?.dispose(); sun.shadow.map = null; } layout();
    }

    // ---------- Bild ----------
    function drawPlants(dt) {
        plants.sprout.begin(); plants.bush.begin();
        for (const st of world.loc.stations) {
            const i = info[st.id]; if (!i.unlocked) continue; const b = world.beds[st.id];
            b.grow ||= []; sim.slots(st.id).forEach((s, n) => {
                const goal = 0.3 + (s.busy ? 0.7 * s.progress : 0); let g = b.grow[n] ?? goal; g += (goal - g) * (1 - Math.exp(-dt * (goal < g ? 14 : 20))); 
                // Pflanzen wackeln, wenn jemand vorbeiläuft, erntet oder das Beet wächst
                const wob = (b.wob ||= [])[n] ||= spring(); if (!reduced) { if (goal < g - 0.4 && !s.busy && b.was?.[n]) wob.v += n % 2 ? 7 : -7; for (const w of sim.workers) if (w.moving && Math.abs(w.x - s.x) < 1.1 && Math.abs(w.y - s.y) < 1.1) wob.v += w.dirX * dt * 9; }
                (b.was ||= [])[n] = s.busy; settle(wob, dt, 130, 5, 0, 0.5); b.grow[n] = g;
                const e = g * g * (3 - 2 * g), sway = reduced ? 0 : Math.sin(time * 1.7 + s.x * 2 + s.y) * 0.05 + (s.busy ? Math.sin(time * 13 + n) * 0.025 : 0) + wob.x, ry = s.x * 1.7 + s.y;
                // Trieb, dann Busch, dann Blüte
                if (g < 0.32) { const q = 1.25 + g; plants.sprout.push(setMatrix(m, s.x, SOIL, s.y, 0, ry, sway * 2, q, q, q)); }
                const bs = clamp((g - 0.12) / 0.6, 0, 1); if (bs > 0) { const q = 0.45 + bs * 0.7; plants.bush.push(setMatrix(m, s.x, SOIL, s.y, 0, ry, sway, q, q, q)); }
                // schon am Anfang eine kleine Knospe, damit die Sorte erkennbar bleibt
                const bl = 0.5 + 0.72 * clamp((g - 0.3) / 0.62, 0, 1), y = SOIL + 0.16 + e * 0.24; const bq = bl * (g > 0.94 ? 1 + Math.sin(time * 16) * 0.05 : 1); crowd.product(st.product, setMatrix(m, s.x - Math.sin(sway) * (y - SOIL + 0.1), y, s.y + 0.03, 0, 0, sway * 1.5, bq, bq * (1 + wob.x * 0.3), bq));
            });
        }
        plants.sprout.end(); plants.bush.end();
    }
    function render(dt = 0) {
        dt = clamp(dt, 0, 0.1); time += dt;
        if (built < 0) build(); else if (built !== sim.locIndex && !trans) startMove();
        if (trans) { trans.k += dt / (trans.k < 1 ? 0.75 : trans.k < 1.35 ? 0.9 : 0.8); if (trans.k >= 1 && !trans.done) { trans.done = true; build(); } if (trans.k >= 2.05) trans = null; }
        const live = !trans || trans.done, { loc } = world;
        if (live) {
            if ((infoIn -= dt) <= 0 || pending) { infoIn = 0.12; pending = false; for (const s of loc.stations) info[s.id] = sim.stationInfo(s.id); syncBeds(); }
            const boost = !!sim.boost?.active; crowd.begin(dt); crowd.setHat(hatId()); const tops = new Map();
            for (const w of sim.workers) tops.set(w, crowd.worker(w)); for (const c of sim.customers) tops.set(c, crowd.customer(c, world.th));
            for (const p of world.walkers) { if (p.stop > 0) p.stop -= dt; else { p.x += p.dir * p.v * dt; if (Math.random() < dt * 0.03) p.stop = 1 + Math.random() * 2.5; } const [xa, xb] = world.th.walkX || [-12, 21]; if (world.th.walkX) { if (p.x > xb) p.dir = -1; if (p.x < xa) p.dir = 1; } else if (p.x > xb) p.x = xa; else if (p.x < xa) p.x = xb; crowd.draw({ key: 'p' + p.i, x: p.x, y: p.z, dirX: p.stop > 0 ? 0 : p.dir, dirY: p.stop > 0 ? -1 : 0.35, moving: !(p.stop > 0), foot: '#5d4654', ...p.l }); }
            drawPlants(dt);
            // Ware auf der Ablage
            if (sim.shelf) { let n = 0; for (const id in sim.shelf.items) for (let q = 0; q < sim.shelf.items[id] && n < 8; q++, n++) crowd.putProduct(id, sim.shelf.x - 0.36 + (n % 4) * 0.24, 0.87, sim.shelf.y - 0.14 + Math.floor(n / 4) * 0.3, 0.62); }
            crowd.end();
            for (const b of Object.values(world.beds)) if (b.jelly) { const J = b.jelly, q = reduced ? 0 : settle(J, dt, 210, 7, 0, 0.35), side = 1 - q * 0.22; if (Math.abs(J.x) + Math.abs(J.v) < 0.004) b.jelly = null; for (const o of [b.lit, b.glow]) if (o) { o.scale.set(side, 1 + q, side); o.position.set(b.cx * (1 - side), 0, b.cz * (1 - side)); } }
            const G = sim.golden; golden.visible = !!G; if (G) { const late = G.ttl < 3 && !reduced ? 1 + Math.sin(time * 14) * 0.06 : 1; golden.position.set(G.x, 0.3 + Math.sin(time * 2.4) * 0.05, G.y + 0.05); golden.rotation.y = Math.sin(time * 1.3) * 0.3; golden.scale.setScalar(1.25 * late); }
            if (select.visible) { mats.select.color.set(GREEN).lerp(new THREE.Color('#ffffff'), 0.55 + Math.sin(time * 5) * 0.25); }
            for (const o of world.movers) o.update(o.mesh, reduced ? 9 : time);
            renderer.info.reset(); renderer.render(scene, cam); drawOver(dt, tops, boost);
        } else drawOver(0, null, false);
        if (trans) over.wipe(trans.k, trans.name);
    }
    const hatId = () => sim.hat?.id ?? (typeof sim.hat === 'string' ? sim.hat : null) ?? hatCache();
    let hatIn = 0, hatNow = null; function hatCache() { if ((hatIn -= 1) <= 0) { hatIn = 20; hatNow = sim.hats().find((h) => h.equipped)?.id ?? null; } return hatNow; }

    function drawOver(dt, tops, boost) {
        over.begin(); if (!tops) return; const { loc } = world;
        // Stufen- und Preisschilder
        for (const st of loc.stations) {
            const i = info[st.id], v = st.dir === 'v';
            if (i.unlocked) { const p = v ? toScreen(st.x + 0.5, st.y + 3.02, 0.06) : toScreen(st.x + 2.62, st.y + 1.0, 0.06); over.level(p.x, p.y + u * 0.06, i.level, i.affordable && !i.maxed, i.maxed, time + st.x); }
            else { const p = toScreen(st.x + (v ? 0.5 : 1.5), st.y + (v ? 1.5 : 0.5), 0.35); over.price(clamp(p.x, u * 1.3, W - u * 1.3), p.y + u * 0.3, st.product, i.unlockCost, sim.money >= i.unlockCost, time); }
        }
        for (const w of sim.workers) if (w.progress != null) { const p = toScreen(w.x, w.y, tops.get(w) + 0.5); const pr = w.carry || nearProduct(w); over.ring(p.x, p.y, w.progress, PRODUCTS[pr]?.color || AMBER); }
        // Bons, hintere Reihe zuerst
        for (const c of [...sim.customers].sort((a, b) => a.y - b.y)) {
            const p = toScreen(c.x, c.y, tops.get(c));
            if (c.order && c.state !== 'out') { let t = lastOrder.get(c.id); if (t === undefined) lastOrder.set(c.id, t = time); over.order(p.x, p.y - u * 0.05, c.order, c.vip, Math.max(0, time - t)); }
            else if (c.state === 'order') over.dots(p.x, p.y - u * 0.22, time);
            if (c.vip && !reduced) for (let i = 0; i < 2; i++) { const a = time * 1.6 + i * 3.1; over.star(p.x + Math.cos(a) * u * 0.62, p.y + u * 0.5 + Math.sin(a * 1.3) * u * 0.3, u * (0.1 + 0.05 * Math.sin(time * 5 + i)), '#ffe08a'); }
        }
        if (lastOrder.size > 80) lastOrder.clear();
        if (sim.golden) { const p = toScreen(sim.golden.x, sim.golden.y, 1.1); for (let i = 0; i < (reduced ? 3 : 7); i++) { const a = i * 2.4 + time * 0.5, r = u * (0.55 + 0.35 * Math.abs(Math.sin(i * 3.7))), s = Math.max(0, Math.sin(time * 3.2 + i * 1.9)); over.star(p.x + Math.cos(a) * r, p.y + Math.sin(a) * r * 0.8, u * 0.2 * s, i % 2 ? '#fffbe0' : '#ffd35c'); } }
        if (boost && !reduced && (glowIn -= dt) <= 0) { // Boost: kleine Streifen hinter dem Personal, Funken an Beeten
            glowIn = 0.05; const w = sim.workers[Math.floor(Math.random() * sim.workers.length)]; if (w) { const p = toScreen(w.x + (Math.random() - 0.5) * 0.6, w.y, 0.2 + Math.random() * 0.5); over.bit({ x: p.x, y: p.y, vx: -w.dirX * u, vy: -u * 1.2, size: u * 0.09, col: Math.random() < 0.5 ? AMBER : '#fff0b0', life: 0.45, shape: 'dash' }); }
            const s = loc.stations[Math.floor(Math.random() * loc.stations.length)]; if (info[s.id].unlocked) { const p = toScreen(s.x + (s.dir === 'h' ? Math.random() * 3 : Math.random()), s.y + (s.dir === 'v' ? Math.random() * 3 : 0.7), 0.4); over.bit({ x: p.x, y: p.y, vy: -u * 1.1, size: u * 0.15, col: '#ffd35c', life: 0.6, shape: 'star' }); }
        }
        over.end(dt, toScreen);
    }
    function nearProduct(w) { let best = null, bd = 9; for (const s of world.loc.stations) { const v = s.dir === 'v', x = clamp(w.x, s.x + 0.5, s.x + (v ? 0.5 : 2.5)), y = clamp(w.y, s.y + 0.5, s.y + (v ? 2.5 : 0.5)), d = Math.hypot(x - w.x, y - w.y); if (d < bd) { bd = d; best = s.product; } } return best; }

    function startMove() { over.clear(); trans = { k: reduced ? 0.6 : 0, done: false, name: sim.loc.name }; }
    function handleEvents(events) {
        for (const e of events) {
            if (e.type === 'move') { if (!trans && built !== sim.locIndex) startMove(); continue; }
            if (!world || (trans && !trans.done)) continue; const at = (h = 0.6) => toScreen(e.x, e.y, h);
            if (e.type === 'coin') { over.text(e.x + (Math.random() - 0.5) * 0.3, e.y, 1.5 + Math.random() * 0.3, '+' + fmt(e.amount), { icon: 'coin', color: e.vip ? '#ffe08a' : CREAM, size: e.vip ? 1.3 : 1, life: e.vip ? 1.6 : 1.1 }); if (e.vip) { const p = at(1); over.confetti(p.x, p.y, 16, 0.7, ['#ffd35c', AMBER, CREAM]); } }
            else if (e.type === 'harvest') { const p = at(0.9); over.bit({ icon: e.product, x: p.x, y: p.y, vy: -u * 1.1, g: u * 1.6, size: u * 0.72, life: 0.42 }); if (!reduced) for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + (i - 2) * 0.55; over.bit({ x: p.x, y: p.y + u * 0.2, vx: Math.cos(a) * u * 2.2, vy: Math.sin(a) * u * 2.4, g: u * 8, size: u * 0.1, col: i % 2 ? '#79c45e' : PRODUCTS[e.product].color, life: 0.5, rot: a, vr: 6, shape: 'leaf' }); } }
            else if (e.type === 'levelup') { const p = at(0.5); pending = true; bump(e.id); if (!reduced) for (let i = 0; i < 5; i++) over.bit({ x: p.x + (Math.random() - 0.5) * u * 2, y: p.y + Math.random() * u * 0.3, vy: -u * (1 + Math.random()), size: u * 0.16, col: i % 2 ? '#fffbe0' : '#a6e88f', life: 0.6, shape: 'star', delay: i * 0.03 }); }
            else if (e.type === 'milestone') { const p = at(0.8); pending = true; bump(e.id); over.confetti(p.x, p.y, 34); over.text(e.x, e.y, 1.2, e.slot ? 'Neuer Platz!' : e.mul ? 'x' + String(e.mul).replace('.', ',') : 'Stufe ' + e.level, { color: '#ffe08a', size: 1.25, life: 1.7 }); }
            else if (e.type === 'unlock') { const p = at(0.6); pending = true; over.confetti(p.x, p.y, 40, 1.1); bump(e.id); }
            else if (e.type === 'golden-tap') { const p = at(1); over.confetti(p.x, p.y, 46, 1.2, ['#ffd35c', AMBER, '#fff0b0', '#ffe08a']); if (!reduced) for (let i = 0; i < 12; i++) over.bit({ icon: 'coin', x: p.x, y: p.y, vx: (Math.random() - 0.5) * u * 9, vy: -u * (3 + Math.random() * 5), g: u * 13, size: u * 0.42, life: 0.95 }); over.text(e.x, e.y, 1.7, '+' + fmt(e.amount), { icon: 'coin', color: '#ffe08a', size: 1.6, life: 1.9 }); }
            else if (e.type === 'hire') { const w = sim.workers.find((q) => q.id === e.workerId); if (w) { const p = toScreen(w.x, w.y, 0.8); over.confetti(p.x, p.y, 22, 0.8); } }
            else if (e.type === 'boost') { const p = toScreen(world.loc.w / 2, world.loc.counterY / 2); if (!reduced) for (let i = 0; i < 26; i++) over.bit({ x: p.x + (Math.random() - 0.5) * u * 9, y: p.y + (Math.random() - 0.3) * u * 6, vy: -u * (3 + Math.random() * 4), size: u * 0.16, col: i % 2 ? AMBER : '#fff0b0', life: 0.7, shape: 'dash', delay: Math.random() * 0.25 }); }
        }
    }
    function bump(id, power = 1) {
        const b = world.beds[id], st = world.loc.stations.find((s) => s.id === id); if (!b) return;
        b.jelly ||= spring(); b.jelly.v = 3.6 * power; b.cx = st.x + (st.dir === 'v' ? 0.5 : 1.5); b.cz = st.y + (st.dir === 'v' ? 1.5 : 0.5);
        if (!reduced) for (const w of b.wob || []) w.v += (Math.random() < 0.5 ? -4 : 4) * power;
    }
    // Figur antippen: sie wabbelt
    function poke(px, py) {
        if (!world || trans) return false; let best = null, bd = Math.max(26, u * 0.62);
        for (const st of crowd.state.values()) { if (st.seen < crowd.frame - 1) continue; const p = toScreen(st.x, st.y, 0.45), d = Math.hypot(px - p.x, py - p.y); if (d < bd) { bd = d; best = st; } }
        if (!best) return false; const p = toScreen(best.x, best.y, 0.45); best.jelly.poke(px < p.x ? 1 : -1, -0.4, reduced ? 0.3 : 1.2); return true;
    }

    // ---------- Zeiger ----------
    function screenToWorld(px, py) { return { x: cx + (px - W / 2) / u, y: cz + (py - H / 2) / u / SIN }; }
    const worldToScreen = (x, y, h = 0) => toScreen(x, y, h);
    function pick(px, py) {
        if (!world || trans) return null; const pad = Math.max(4, 22 - u * 0.4);
        if (sim.golden) { const p = toScreen(sim.golden.x, sim.golden.y, 0.8); if (Math.hypot(px - p.x, py - p.y) < Math.max(34, u * 0.95)) return { type: 'golden' }; }
        let best = null, bd = Infinity;
        for (const s of world.loc.stations) { const v = s.dir === 'v', a = toScreen(s.x, s.y, 0.9), b = toScreen(s.x + (v ? 1 : 3), s.y + (v ? 3 : 1), 0); if (px < a.x - pad || px > b.x + pad || py < a.y - pad || py > b.y + pad + 6) continue; const d = Math.hypot(clamp(px, a.x, b.x) - px, clamp(py, a.y, b.y) - py) * 1e3 + Math.hypot((a.x + b.x) / 2 - px, (a.y + b.y) / 2 - py); if (d < bd) { bd = d; best = s.id; } }
        return best ? { type: 'station', id: best } : null;
    }
    function setSelected(id) { selected = id; const st = id && world?.loc.stations.find((s) => s.id === id); select.geometry.dispose(); if (st) { select.geometry = selectGeo(st); select.visible = true; } else { select.geometry = new THREE.BufferGeometry(); select.visible = false; } }

    const relayout = () => { atlas.repaint(); over.cache.clear(); }; document.fonts?.ready.then(relayout); document.fonts?.addEventListener?.('loadingdone', relayout);
    resize(); build();
    return {
        render, resize, handleEvents, screenToWorld, worldToScreen, pick, poke, setSelected,
        setInsets(i) { const n = { ...ins, ...i }; if (['top', 'bottom', 'left', 'right'].every((q) => n[q] === ins[q])) return; ins = n; layout(); },
        pan(dx, dy) { const o = panY; panY = clamp(panY + dy, -panMax, panMax); if (panY !== o) layout(); },
        setSim(s) { sim = s; trans = null; hatIn = 0; build(); },
        lowerQuality() { if (maxDpr <= 1) return false; maxDpr = maxDpr > 1.5 ? 1.5 : 1; resize(); return true; },
        setReducedMotion(b) { reduced = !!b; over.reduced = reduced; crowd.reduced = reduced; },
        // Messwerte für Tests
        get info() { const r = renderer.info; return { calls: r.render.calls, triangles: r.render.triangles, geometries: r.memory.geometries, textures: r.memory.textures, u }; },
        dispose() { document.fonts?.removeEventListener?.('loadingdone', relayout); clearWorld(); crowd.dispose(); for (const p of Object.values(plants)) p.dispose(); golden.geometry.dispose(); select.geometry.dispose(); for (const o of Object.values(mats)) o.dispose(); atlas.tex.dispose(); blobTex.dispose(); over.dispose(); renderer.dispose(); },
    };
}
