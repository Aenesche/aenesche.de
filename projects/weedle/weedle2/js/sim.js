// Spiellogik von Weedle 2.0. Kein DOM, läuft auch in Node.

import { PRODUCTS, LOCATIONS, UPGRADES, SKILLS, HATS, MILESTONES, QUESTS, moveSeeds } from './data.js';
import { fmt } from './format.js';

export const SAVE_VERSION = 2;
// Umzugspreise der ersten Fassung: alte Spielstände behalten ihren Anteil am Ziel
const V1_MOVE_COST = [64e3, 81e6, 1.2e9, 260e9, 12e15, 7e18, 4.4e21, 1.5e24], V1_MAX_SHARE = 0.3;

const STEP = 0.1;             // größter Teilschritt in Sekunden
const LIVE_MAX = 120;         // was darüber hinausgeht, zählt als Abwesenheit
const WALK = 2.6, CUSTOMER_WALK = 2.3;
const T_ORDER = 0.5, T_SERVE = 0.35, T_SHELF = 0.2;
const QUEUE_DEPTH = 3;
const SHELF_EACH = 2;         // Vorrat je Sorte auf der Ablage
const VIP_MUL = 5;
const BOOST_MUL = 2, BOOST_COOLDOWN = 480, BOOST_CAP = 4 * 3600;
const GOLDEN_TTL = 14, GOLDEN_SECONDS = 20;
const OFFLINE_FACTOR = 0.5, OFFLINE_MIN = 30;
const JOB_TIMEOUT = 60;
const MONEY_MAX = 1e300;
const ROUND_PROFIT = 1e3, ROUND_COST = 2.5e3;

const SIDE = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] };

const num = (v, def = 0, min = 0, max = MONEY_MAX) =>
    typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : def;
const int = (v, def, min, max) => Math.floor(num(v, def, min, max));
const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v);
const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

export function createSim(save = null, { now = Date.now, rng = Math.random } = {}) {
    // ---------- Zustand ----------
    let locIndex = 0, round = 0, money = 0, seeds = 0, time = 0;
    let levels = {}, bought = new Set(), skillLv = {}, hatsOwned = new Set(), hat = null;
    let quest = null, questCount = 0, income = 0, offline = null, golden = null, goldenIn = 40;
    let boostLeft = 0, boostCd = 0;
    let stats = { served: 0, earned: 0, golden: 0, vips: 0, playTime: 0, moves: 0 };
    let workers = [], customers = [], queues = [], shelf = null, nextId = 1;
    let spawnIn = 0, healIn = 2, earnedStep = 0;
    let events = [];
    let loc, grid, mods;

    const emit = e => { events.push(e); if (events.length > 400) events.splice(0, 200); };
    const pick = a => a[Math.min(a.length - 1, Math.floor(rng() * a.length))];
    const stationOf = id => loc.stations.find(s => s.id === id);
    const center = s => s.dir === 'h' ? { x: s.x + 1.5, y: s.y + 0.5 } : { x: s.x + 0.5, y: s.y + 1.5 };
    const slotPos = (s, i) => s.dir === 'h' ? { x: s.x + i + 0.5, y: s.y + 0.5 } : { x: s.x + 0.5, y: s.y + i + 0.5 };
    const costScale = () => ROUND_COST ** round;
    const skillVal = id => SKILLS.find(s => s.id === id).value(skillLv[id] || 0);
    const locUpgrades = () => UPGRADES.filter(u => u.loc === loc.id);
    const open = () => loc.stations.filter(s => levels[s.id] > 0);

    // ---------- Boni ----------
    function refreshMods() {
        const m = {
            profit: { all: skillVal('ertrag') }, speed: { all: skillVal('tempo') }, walk: 1, tips: 0, customers: 0,
            vip: skillVal('vip'), offline: 1, golden: skillVal('goldbluete'), staff: [],
        };
        const apply = e => {
            if (e.type === 'profit' || e.type === 'speed') {
                const p = e.product || 'all';
                m[e.type][p] = (m[e.type][p] || 1) * e.mul;
            } else if (e.type === 'staff') for (let i = 0; i < e.n; i++) m.staff.push(e.role);
            else if (e.type === 'customers') m.customers += e.n;
            else if (e.type === 'tips' || e.type === 'vip') m[e.type] += e.chance;
            else if (has(m, e.type)) m[e.type] *= e.mul;
        };
        for (const u of locUpgrades()) if (bought.has(u.id)) apply(u.effect);
        const h = HATS.find(h => h.id === hat);
        if (h) apply(h.effect);
        mods = m;
    }

    const milestonesOf = () => MILESTONES.filter(m => m.level <= loc.maxLevel);
    function slotCount(level) {
        if (level < 1) return 0;
        return Math.min(3, 1 + MILESTONES.filter(m => m.slot && m.level <= level).length);
    }
    function profitOf(s, level = Math.max(1, levels[s.id])) {
        let v = s.profit * level * ROUND_PROFIT ** round * mods.profit.all * (mods.profit[s.product] || 1);
        for (const m of MILESTONES) if (m.mul && m.level <= level) v *= m.mul;
        return Math.max(1, Math.round(v));
    }
    const tendTime = s => Math.max(0.2, s.time / (mods.speed.all * (mods.speed[s.product] || 1)));

    // ---------- Wege ----------
    function buildGrid() {
        grid = Array.from({ length: loc.counterY }, () => new Array(loc.w).fill(true));
        for (const s of loc.stations) for (let i = 0; i < 3; i++) {
            if (s.dir === 'h') grid[s.y][s.x + i] = false; else grid[s.y + i][s.x] = false;
        }
    }
    const free = (x, y) => y >= 0 && y < grid.length && x >= 0 && x < loc.w && grid[y][x];

    // Sichtlinie mit etwas Abstand zu Beeten
    function clear(a, b) {
        const d = Math.hypot(b.x - a.x, b.y - a.y), n = Math.ceil(d / 0.12) || 1, r = 0.24;
        for (let i = 1; i < n; i++) {
            const x = a.x + (b.x - a.x) * i / n, y = a.y + (b.y - a.y) * i / n;
            if (!free(Math.floor(x - r), Math.floor(y - r)) || !free(Math.floor(x + r), Math.floor(y - r))
                || !free(Math.floor(x - r), Math.floor(y + r)) || !free(Math.floor(x + r), Math.floor(y + r))) return false;
        }
        return true;
    }

    // Breitensuche über Kacheln, danach geglättet
    function findPath(from, to, off = 0) {
        const sx = Math.floor(from.x), sy = Math.floor(from.y), tx = Math.floor(to.x), ty = Math.floor(to.y);
        if (sx === tx && sy === ty) return [{ x: to.x, y: to.y }];
        const w = loc.w, prev = new Int16Array(w * grid.length).fill(-1);
        const start = sy * w + sx, goal = ty * w + tx, q = [start];
        prev[start] = start;
        for (let i = 0; i < q.length && prev[goal] < 0; i++) {
            const cx = q[i] % w, cy = (q[i] - cx) / w;
            for (const [dx, dy] of [[0, 1], [1, 0], [-1, 0], [0, -1]]) {
                const nx = cx + dx, ny = cy + dy;
                if (free(nx, ny) && prev[ny * w + nx] < 0) { prev[ny * w + nx] = q[i]; q.push(ny * w + nx); }
            }
        }
        if (prev[goal] < 0) return null;
        const pts = [{ x: to.x, y: to.y }];
        for (let k = goal; k !== start; k = prev[k]) {
            if (k !== goal) pts.push({ x: k % w + 0.5 + off, y: Math.floor(k / w) + 0.5 + off });
        }
        pts.push({ x: sx + 0.5 + off, y: sy + 0.5 + off }, { x: from.x, y: from.y });
        pts.reverse();
        const out = [];
        for (let a = 0; a < pts.length - 1;) {
            let b = pts.length - 1;
            while (b > a + 1 && !clear(pts[a], pts[b])) b--;
            out.push(pts[b]);
            a = b;
        }
        return out;
    }

    // Bewegt e entlang e.path; true sobald angekommen
    function follow(e, dist) {
        const ox = e.x, oy = e.y;
        while (dist > 0 && e.path && e.path.length) {
            const p = e.path[0], dx = p.x - e.x, dy = p.y - e.y, d = Math.hypot(dx, dy);
            if (d <= dist) { e.x = p.x; e.y = p.y; dist -= d; e.path.shift(); }
            else { e.x += dx / d * dist; e.y += dy / d * dist; dist = 0; }
        }
        const mx = e.x - ox, my = e.y - oy, m = Math.hypot(mx, my);
        if (m > 1e-6) { e.dirX = mx / m; e.dirY = my / m; }
        e.moving = !!(e.path && e.path.length);
        return !e.moving;
    }

    // ---------- Personal ----------
    const counterY = () => loc.counterY - 0.5;
    const homeOf = w => {
        const cols = [4, 2, 6, 1, 7, 3, 5, 0, 8];
        return { x: cols[workers.indexOf(w) % cols.length] + 0.5, y: counterY() };
    };
    function addWorker(role, isWeedle) {
        const w = {
            id: isWeedle ? 0 : nextId++, role, isWeedle, x: 4.5, y: counterY(), dirX: 0, dirY: 1, moving: false,
            action: 'idle', carry: null, carryN: 0, progress: null, tint: isWeedle ? 0 : (workers.length - 1) % 8,
            job: null, path: null, timer: 0, idle: 0,
        };
        workers.push(w);
        const h = homeOf(w);
        w.x = h.x; w.y = h.y;
        return w;
    }
    function syncStaff(announce) {
        if (!workers.length) addWorker('all', true);
        // Personal wächst nur, Reihenfolge wie gekauft
        for (let i = workers.length - 1; i < mods.staff.length; i++) {
            const w = addWorker(mods.staff[i], false);
            if (announce) emit({ type: 'hire', workerId: w.id });
        }
    }

    const slotTaken = (id, i) => workers.some(w => w.job && w.job.station === id && w.job.slot === i && w.job.growing);
    function freeSlot(id) {
        for (let i = 0, n = slotCount(levels[id] || 0); i < n; i++) if (!slotTaken(id, i)) return i;
        return -1;
    }
    const assigned = c => workers.reduce((n, w) => n + (w.job && w.job.cust === c.id ? 1 : 0), 0);
    const waiting = () => customers.filter(c => c.state === 'wait' && c.order && c.order.left > assigned(c));
    // Ware auf der Ablage, die noch keiner abholt
    const shelfFree = p => (shelf.items[p] || 0)
        - workers.filter(w => w.job && w.job.kind === 'shelf' && !w.job.picked && w.job.product === p).length;
    const incoming = p => workers.filter(w => w.job && w.job.kind === 'stock' && w.job.product === p).length;

    function growJob(w, kind, product, slot, cust = null) {
        w.job = { kind, cust, station: product, product, slot, growing: true, phase: 'toSlot', age: 0 };
        const s = stationOf(product), p = slotPos(s, slot), [dx, dy] = SIDE[s.side];
        go(w, { x: p.x + dx, y: p.y + dy });
    }
    function go(w, to) {
        w.path = findPath(w, to, ((w.id % 3) - 1) * 0.12);
        if (!w.path) { // sollte nie passieren: zurück an den Tresen
            const h = homeOf(w);
            w.x = h.x; w.y = h.y;
            w.path = findPath(w, to) || [];
        }
        w.moving = true;
    }
    const goShelf = w => go(w, { x: loc.shelfX + (w.job.kind === 'stock' ? 0.28 : 0.72), y: counterY() });
    function goCounter(w) {
        const c = customers.find(c => c.id === w.job.cust);
        go(w, { x: loc.counterSlots[c.slot] + 0.5 + ((w.id % 3) - 1) * 0.2, y: counterY() });
        w.job.phase = 'toCounter';
    }

    function assign(w) {
        const list = waiting();
        if (shelf && (w.isWeedle || w.role !== 'grower')) {
            for (const c of list) if (shelfFree(c.order.product) > 0) {
                w.job = { kind: 'shelf', cust: c.id, product: c.order.product, station: null, slot: -1, phase: 'toShelf', age: 0 };
                goShelf(w);
                return true;
            }
        }
        if (w.role === 'seller') return false;
        // offene Menge je Sorte, die nicht schon unterwegs ist
        const need = {};
        for (const c of list) need[c.order.product] = (need[c.order.product] || 0) + c.order.left - assigned(c);
        for (const c of list) {
            const p = c.order.product;
            if (shelf && need[p] <= shelfFree(p) + incoming(p)) continue;
            const slot = freeSlot(p);
            if (slot < 0) continue;
            if (w.role === 'grower') growJob(w, 'stock', p, slot);
            else growJob(w, 'direct', p, slot, c.id);
            return true;
        }
        if (shelf && w.role === 'grower') {
            const total = Object.values(shelf.items).reduce((a, b) => a + b, 0);
            if (total < 8) {
                const s = open().filter(s => (shelf.items[s.id] || 0) + incoming(s.id) < SHELF_EACH && freeSlot(s.id) >= 0)
                    .sort((a, b) => (shelf.items[a.id] || 0) + incoming(a.id) - (shelf.items[b.id] || 0) - incoming(b.id))[0];
                if (s) { growJob(w, 'stock', s.id, freeSlot(s.id)); return true; }
            }
        }
        return false;
    }

    function dropJob(w) {
        w.job = null; w.path = null; w.moving = false; w.timer = 0;
        w.carry = null; w.carryN = 0; w.progress = null; w.idle = 0; w.action = 'idle';
    }

    function stepWorker(w, dt) {
        if (!w.job || w.job.kind === 'home') {
            if (assign(w)) w.idle = 0;
            else {
                w.idle += dt;
                if (w.job) { if (follow(w, WALK * mods.walk * 0.7 * dt)) { dropJob(w); w.dirX = 0; w.dirY = 1; w.idle = -1e9; } }
                else if (w.idle > 1.2) {
                    w.job = { kind: 'home', cust: null, station: null, slot: -1, age: 0 };
                    go(w, homeOf(w));
                }
                w.action = w.job ? 'walk' : 'idle';
                return;
            }
        }
        const j = w.job;
        j.age += dt;
        if (j.phase === 'toSlot' || j.phase === 'toCounter' || j.phase === 'toShelf') {
            w.action = 'walk';
            if (!follow(w, WALK * mods.walk * dt)) return;
            if (j.phase === 'toSlot') {
                const [dx, dy] = SIDE[stationOf(j.station).side];
                w.dirX = -dx; w.dirY = -dy; w.progress = 0; w.action = 'tend'; j.phase = 'tend';
            } else {
                w.dirX = 0; w.dirY = 1; w.action = 'serve';
                j.phase = j.phase === 'toCounter' ? 'serve' : 'shelf';
            }
            w.timer = 0;
            return;
        }
        w.timer += dt;
        if (j.phase === 'tend') {
            const t = tendTime(stationOf(j.station));
            w.progress = Math.min(1, w.timer / t);
            if (w.timer < t) return;
            const p = slotPos(stationOf(j.station), j.slot);
            emit({ type: 'harvest', x: p.x, y: p.y, product: j.product });
            note('harvest', 1, j.product);
            j.growing = false; w.progress = null; w.carry = j.product; w.carryN = 1;
            if (j.kind === 'stock') { j.phase = 'toShelf'; goShelf(w); } else goCounter(w);
        } else if (j.phase === 'shelf' && w.timer >= T_SHELF) {
            if (j.kind === 'stock') {
                shelf.items[j.product] = (shelf.items[j.product] || 0) + 1;
                dropJob(w);
            } else {
                shelf.items[j.product]--;
                j.picked = true; w.carry = j.product; w.carryN = 1;
                goCounter(w);
            }
        } else if (j.phase === 'serve' && w.timer >= T_SERVE) {
            const c = customers.find(c => c.id === j.cust);
            dropJob(w);
            if (c && c.order) deliver(c);
        }
    }

    // ---------- Kunden ----------
    function deliver(c) {
        const base = profitOf(stationOf(c.order.product)) * (c.vip ? VIP_MUL : 1) * (rng() < mods.tips ? 2 : 1);
        const amount = base * (boostLeft > 0 ? BOOST_MUL : 1);
        gain(amount);
        earnedStep += base;
        emit({ type: 'coin', x: c.x, y: loc.counterY + 0.5, amount, vip: c.vip });
        if (--c.order.left > 0) return;
        c.state = 'out'; c.happy = true; c.order = null;
        queues[c.slot] = queues[c.slot].filter(o => o !== c);
        stats.served++; note('serve', 1);
        if (c.vip) { stats.vips++; note('vip', 1); }
        const side = c.x < 1 ? 1 : c.x > loc.w - 1 ? -1 : rng() < 0.5 ? -1 : 1;
        const lane = c.x + side * (0.75 + rng() * 0.35), end = rng() < 0.5 ? -2.5 : loc.w + 2.5;
        const street = loc.h + 0.7 + rng() * 0.8;
        c.path = [
            { x: lane, y: c.y + 0.3 + rng() * 0.4 },
            { x: lane + (rng() - 0.5) * 0.3, y: loc.h - 0.2 },
            { x: lane + (end < 0 ? -1 : 1) * rng(), y: street },
            { x: end, y: street + (rng() - 0.5) * 0.4 },
        ];
    }

    function customerTarget() {
        return Math.min(loc.counterSlots.length * QUEUE_DEPTH, loc.baseCustomers + mods.customers);
    }
    function spawnCustomer() {
        const count = loc.counterSlots.map((_, i) => customers.filter(c => c.slot === i && c.state !== 'out').length);
        const min = Math.min(...count);
        const slot = pick(count.map((n, i) => i).filter(i => count[i] === min));
        const left = rng() < 0.5, y = loc.h + 0.7 + rng() * 0.8;
        const c = {
            id: nextId++, x: left ? -2.5 : loc.w + 2.5, y, dirX: left ? 1 : -1, dirY: 0, moving: true, state: 'in',
            order: null, vip: rng() < mods.vip, look: Math.floor(rng() * 1000), happy: false,
            slot, speed: CUSTOMER_WALK * (0.88 + rng() * 0.3), jitter: (rng() - 0.5) * 0.24, timer: 0, path: null,
        };
        const x = loc.counterSlots[slot] + 0.5;
        c.path = [
            { x: x + (left ? -1 : 1) * (0.2 + rng() * 0.8), y: loc.h + 0.6 + rng() * 0.6 },
            { x: x + c.jitter, y: loc.h - 0.1 },
        ];
        customers.push(c);
        emit({ type: 'customer-in' });
    }
    function chooseOrder(c) {
        const list = open();
        // neuere Sorten etwas beliebter
        const w = list.map((_, i) => 1 + i * 0.25);
        let r = rng() * w.reduce((a, b) => a + b, 0), k = 0;
        while (k < list.length - 1 && (r -= w[k]) > 0) k++;
        const q = rng(), n = q < 0.5 ? 1 : q < 0.82 ? 2 : 3;
        c.order = { product: list[k].product, n, left: n };
        c.state = 'wait';
        emit({ type: 'order', x: c.x, y: c.y });
    }
    function stepCustomer(c, dt) {
        const dist = c.speed * dt;
        if (c.state === 'out') { if (follow(c, dist)) c.gone = true; return; }
        if (c.state === 'in') {
            if (follow(c, dist)) { queues[c.slot].push(c); c.state = 'queue'; }
            return;
        }
        const i = queues[c.slot].indexOf(c);
        const tx = loc.counterSlots[c.slot] + 0.5 + (i ? c.jitter : 0), ty = loc.counterY + 1.5 + i * 0.95;
        if (Math.hypot(tx - c.x, ty - c.y) > 0.01) {
            c.path = [{ x: tx, y: ty }];
            if (!follow(c, dist)) return;
        }
        c.moving = false; c.dirX = 0; c.dirY = -1;
        if (c.state === 'queue' && i === 0) { c.state = 'order'; c.timer = 0; }
        else if (c.state === 'order' && (c.timer += dt) >= T_ORDER && open().length) chooseOrder(c);
    }

    // ---------- Selbstheilung ----------
    function heal() {
        for (const w of workers) {
            const bad = !Number.isFinite(w.x) || !Number.isFinite(w.y) || !free(Math.floor(w.x), Math.floor(w.y));
            const j = w.job;
            const lost = j && j.cust !== null && !customers.some(c => c.id === j.cust && c.order);
            if (bad || lost || (j && j.age > JOB_TIMEOUT)) {
                dropJob(w);
                if (bad) { const h = homeOf(w); w.x = h.x; w.y = h.y; }
            }
        }
        if (shelf) for (const p in shelf.items) if (!(shelf.items[p] >= 0)) shelf.items[p] = 0;
        customers = customers.filter(c => Number.isFinite(c.x) && Number.isFinite(c.y));
        queues = queues.map((q, i) => q.filter(c => customers.includes(c) && c.slot === i && c.state !== 'out'));
        for (const c of customers) {
            if (c.state !== 'in' && c.state !== 'out' && !queues[c.slot].includes(c)) queues[c.slot].push(c);
        }
    }

    // ---------- Geld ----------
    function gain(n) {
        if (!(n > 0)) return;
        money = Math.min(MONEY_MAX, money + n);
        stats.earned = Math.min(MONEY_MAX, stats.earned + n);
        note('earn', n);
    }
    function pay(n) {
        if (!(money >= n)) return false;
        money = Math.max(0, money - n);
        return true;
    }

    // ---------- Aufträge ----------
    function makeQuest() {
        const list = open(), left = locUpgrades().filter(u => !bought.has(u.id)).length;
        const options = [];
        for (const t of QUESTS) {
            const goal = t.goal ? t.goal(locIndex) : 0;
            if (t.type === 'level') {
                for (const s of list) {
                    const m = milestonesOf().find(m => m.level > levels[s.id] + 2);
                    if (m) options.push({ t, goal: m.level, product: s.product });
                }
            } else if (t.type === 'harvest') { if (list.length) options.push({ t, goal, product: pick(list).product }); }
            else if (t.type === 'levels') {
                if (loc.stations.reduce((n, s) => n + loc.maxLevel - (levels[s.id] || 0), 0) >= goal * 2) options.push({ t, goal });
            } else if (t.type === 'upgrade') { if (left >= goal + 1) options.push({ t, goal }); }
            else if (t.type === 'earn') {
                const raw = income * 900, e = 10 ** Math.max(0, Math.floor(Math.log10(raw || 1)) - 1);
                if (raw >= 10) options.push({ t, goal: Math.ceil(raw / e) * e });
            } else options.push({ t, goal });
        }
        // nicht zweimal dieselbe Art hintereinander
        const kinds = [...new Set(options.map(o => o.t.type))].filter(k => !quest || k !== quest.type);
        const kind = questCount === 0 ? 'levels' : pick(kinds);
        const o = pick(options.filter(o => o.t.type === kind)) || options.find(o => o.t.type === 'serve');
        const goal = questCount === 0 ? 5 : o.goal;
        quest = {
            id: ++questCount, type: o.t.type, product: o.product || null, goal, progress: 0,
            reward: o.t.reward + Math.floor(locIndex / 2), done: false,
        };
        checkLevelQuest();
    }
    function questText(q) {
        return QUESTS.find(t => t.type === q.type).text
            .replace('{n}', fmt(q.goal)).replace('{p}', q.product ? PRODUCTS[q.product].name : '');
    }
    function note(type, n, product) {
        if (!quest || quest.done || quest.type !== type || (quest.product && product && quest.product !== product)) return;
        quest.progress = Math.min(quest.goal, quest.progress + n);
        questCheck();
    }
    function checkLevelQuest() {
        if (!quest || quest.done || quest.type !== 'level') return;
        quest.progress = Math.min(quest.goal, levels[quest.product] || 0);
        questCheck();
    }
    function questCheck() {
        if (!quest.done && quest.progress >= quest.goal) { quest.done = true; emit({ type: 'quest-done' }); }
    }
    // Aufträge, die im jetzigen Laden nicht mehr gehen, werden ersetzt
    function questStuck() {
        if (!quest || quest.done) return !quest;
        const rest = quest.goal - quest.progress;
        if (quest.product && !(levels[quest.product] > 0)) return true;
        if (quest.type === 'level') return quest.goal > loc.maxLevel;
        if (quest.type === 'upgrade') return locUpgrades().filter(u => !bought.has(u.id)).length < rest;
        if (quest.type === 'levels') return loc.stations.reduce((n, s) => n + loc.maxLevel - (levels[s.id] || 0), 0) < rest;
        return false;
    }

    // ---------- Goldblüte ----------
    const goldenPause = () => (55 + rng() * 60) / (1 + 0.05 * (skillLv.goldbluete || 0));
    function stepGolden(dt) {
        if (golden) {
            if ((golden.ttl -= dt) <= 0) { golden = null; goldenIn = goldenPause(); }
        } else if (open().length && (goldenIn -= dt) <= 0) {
            const s = pick(open()), p = center(s);
            golden = { stationId: s.id, x: p.x, y: p.y, ttl: GOLDEN_TTL };
            emit({ type: 'golden-spawn', x: p.x, y: p.y, amount: goldenAmount() });
        }
    }
    function goldenAmount() {
        const best = Math.max(0, ...open().map(s => profitOf(s)));
        return Math.round(Math.max(income * GOLDEN_SECONDS, best * 4) * mods.golden);
    }

    // ---------- Offline ----------
    function addOffline(sec) {
        if (!(sec > 0) || !(income > 0)) return;
        const cap = skillVal('offline') * 3600, rate = income * OFFLINE_FACTOR * mods.offline;
        const old = offline || { seconds: 0, amount: 0 };
        const add = Math.min(sec, Math.max(0, cap - old.seconds));
        const amount = Math.floor(old.amount + add * rate);
        if (amount >= 1) offline = { seconds: Math.floor(old.seconds + add), amount };
    }

    // ---------- Ladenwechsel ----------
    function enterLocation() {
        loc = LOCATIONS[locIndex];
        buildGrid();
        workers = []; customers = []; queues = loc.counterSlots.map(() => []);
        shelf = loc.roles === 'split' ? { x: loc.shelfX + 0.5, y: loc.counterY + 0.5, items: {} } : null;
        golden = null; goldenIn = 40 + rng() * 40; spawnIn = 0.3;
        refreshMods();
        syncStaff(false);
    }

    // ---------- Takt ----------
    function step(dt) {
        time += dt; stats.playTime += dt;
        earnedStep = 0;
        if (boostLeft > 0) boostLeft = Math.max(0, boostLeft - dt);
        if (boostCd > 0) boostCd = Math.max(0, boostCd - dt);
        spawnIn -= dt;
        if (spawnIn <= 0 && open().length && customers.filter(c => c.state !== 'out').length < customerTarget()) {
            spawnCustomer();
            spawnIn = 0.35 + rng() * 0.6;
        }
        for (const w of workers) stepWorker(w, dt);
        for (const c of customers) stepCustomer(c, dt);
        if (customers.some(c => c.gone)) customers = customers.filter(c => !c.gone);
        stepGolden(dt);
        if ((healIn -= dt) <= 0) { healIn = 2; heal(); if (questStuck()) makeQuest(); }
        // geglättet, ohne Boost und Goldblüten
        income += (earnedStep / dt - income) * (1 - Math.exp(-dt / 30));
        if (income < 1e-6) income = 0;
    }

    // ---------- Laden und Speichern ----------
    function load(s) {
        if (typeof s === 'string') { try { s = JSON.parse(s); } catch { s = null; } }
        if (!isObj(s) || !(s.v >= 1) || s.v > SAVE_VERSION) return;
        locIndex = int(s.locIndex, 0, 0, LOCATIONS.length - 1);
        round = int(s.round, 0, 0, 60);
        money = num(s.money); seeds = int(s.seeds, 0, 0, 1e9); time = num(s.time);
        const L = LOCATIONS[locIndex], lv = isObj(s.levels) ? s.levels : {};
        levels = {};
        for (const st of L.stations) levels[st.id] = has(lv, st.id) ? int(lv[st.id], 0, 0, L.maxLevel) : 0;
        if (Array.isArray(s.upgrades)) for (const u of UPGRADES) if (u.loc === L.id && s.upgrades.includes(u.id)) bought.add(u.id);
        if (isObj(s.skills)) for (const k of SKILLS) if (has(s.skills, k.id)) skillLv[k.id] = int(s.skills[k.id], 0, 0, k.max);
        if (Array.isArray(s.hats)) for (const h of HATS) if (s.hats.includes(h.id)) hatsOwned.add(h.id);
        hat = hatsOwned.has(s.hat) ? s.hat : null;
        income = num(s.income);
        if (s.v === 1) {
            const share = Math.min(V1_MAX_SHARE, money / (V1_MOVE_COST[locIndex] * ROUND_COST ** round));
            money = Math.floor(share * L.moveCost * ROUND_COST ** round);
            income = 0;
        }
        boostLeft = num(s.boostLeft, 0, 0, BOOST_CAP); boostCd = num(s.boostCd, 0, 0, BOOST_COOLDOWN);
        if (isObj(s.stats)) for (const k in stats) stats[k] = num(s.stats[k]);
        questCount = int(s.questCount, 0, 0, 1e9);
        const q = s.quest, t = isObj(q) && QUESTS.find(t => t.type === q.type);
        const needsProduct = t && t.text.includes('{p}');
        if (t && num(q.goal, 0) >= 1 && (!needsProduct || (typeof q.product === 'string' && has(PRODUCTS, q.product)))) {
            const goal = num(q.goal, 1, 1), progress = num(q.progress, 0, 0, goal);
            quest = {
                id: int(q.id, questCount, 0, 1e9), type: t.type, product: needsProduct ? q.product : null, goal, progress,
                reward: int(q.reward, t.reward, 1, 20), done: progress >= goal,
            };
        }
        if (s.v > 1 && isObj(s.offline) && num(s.offline.amount) >= 1) {
            offline = { seconds: num(s.offline.seconds, 0, 0, 12 * 3600), amount: Math.floor(num(s.offline.amount)) };
        }
        return num(s.savedAt, 0) || null;
    }

    for (const s of LOCATIONS[0].stations) levels[s.id] = 0;
    const savedAt = load(save);
    enterLocation();
    if (savedAt) {
        const away = (now() - savedAt) / 1000;
        if (away > 0) { boostLeft = Math.max(0, boostLeft - away); boostCd = Math.max(0, boostCd - away); }
        if (away >= OFFLINE_MIN) addOffline(away);
    }
    if (questStuck()) makeQuest();

    // ---------- Preise ----------
    function bulkCost(id, n = 1) {
        const s = stationOf(id);
        if (!s) return { n: 0, cost: 0 };
        const lv = levels[id], k = costScale();
        if (lv === 0) return { n: 1, cost: Math.ceil(s.unlock * k) };
        const room = loc.maxLevel - lv;
        if (room <= 0) return { n: 0, cost: 0 };
        const first = s.cost * s.growth ** (lv - 1) * k;
        const sum = m => Math.ceil(first * (s.growth ** m - 1) / (s.growth - 1) - 1e-6);
        if (n === 'max') {
            n = Math.floor(Math.log1p(money * (s.growth - 1) / first) / Math.log(s.growth)) + 1;
            n = Math.max(1, Math.min(room, n));
            while (n > 1 && sum(n) > money) n--;
        } else n = Math.max(1, Math.min(room, Math.floor(Number(n)) || 1));
        return { n, cost: sum(n) };
    }

    const effectText = e => {
        const who = e.product && e.product !== 'all' ? PRODUCTS[e.product].name : 'Alle Sorten';
        const m = String(e.mul).replace('.', ',');
        switch (e.type) {
            case 'profit': return `${who}: Ertrag x${m}`;
            case 'speed': return `${who}: Pflege ${Math.round((e.mul - 1) * 100)} % schneller`;
            case 'walk': return `Alle laufen ${Math.round((e.mul - 1) * 100)} % schneller`;
            case 'customers': return e.n > 1 ? `${e.n} Kunden mehr zur gleichen Zeit` : 'Ein Kunde mehr zur gleichen Zeit';
            case 'tips': return `${Math.round(e.chance * 100)} % Chance auf doppeltes Geld`;
            case 'staff': return { all: 'Eine Aushilfe, die alles kann', grower: 'Ein Gärtner, füllt die Ablage', seller: 'Ein Verkäufer, bedient am Tresen' }[e.role];
        }
        return '';
    };

    // ---------- Schnittstelle ----------
    return {
        get loc() { return loc; },
        get locIndex() { return locIndex; },
        get round() { return round; },
        get money() { return money; },
        get seeds() { return seeds; },
        get time() { return time; },
        get workers() { return workers; },
        get customers() { return customers; },
        get shelf() { return shelf; },
        get golden() { return golden; },
        get stats() { return stats; },
        get incomePerSec() { return income; },
        get offline() { return offline; },
        get boost() {
            return { active: boostLeft > 0, left: boostLeft, mul: BOOST_MUL, cooldown: boostCd, ready: boostCd <= 0 && boostLeft <= 0, duration: skillVal('boost') };
        },
        get quest() {
            return quest && {
                id: quest.id, type: quest.type, product: quest.product, icon: QUESTS.find(t => t.type === quest.type).icon,
                text: questText(quest), progress: quest.progress, goal: quest.goal, reward: quest.reward, done: quest.done,
            };
        },
        get moveCost() { return loc.moveCost * costScale(); },
        get canMove() { return money >= loc.moveCost * costScale(); },
        get moveReward() { return moveSeeds(locIndex, round); },
        get nextLocation() { return LOCATIONS[(locIndex + 1) % LOCATIONS.length]; },

        tick(dt) {
            if (!Number.isFinite(dt) || dt <= 0) return;
            if (dt > LIVE_MAX) { addOffline(dt - LIVE_MAX); dt = LIVE_MAX; }
            const n = Math.ceil(dt / STEP - 1e-9);
            for (let i = 0; i < n; i++) step(dt / n);
        },
        drainEvents() { const e = events; events = []; return e; },

        serialize() {
            return {
                v: SAVE_VERSION, savedAt: now(), locIndex, round, money, seeds, time, levels: { ...levels },
                upgrades: [...bought], skills: { ...skillLv }, hats: [...hatsOwned], hat, income, boostLeft, boostCd,
                quest: quest && { ...quest }, questCount, offline: offline && { ...offline }, stats: { ...stats },
            };
        },

        slots(id) {
            const s = stationOf(id), out = [];
            if (!s) return out;
            for (let i = 0, n = slotCount(levels[id]); i < n; i++) {
                const w = workers.find(w => w.job && w.job.growing && w.job.station === id && w.job.slot === i);
                out.push({ busy: !!w, progress: w && w.progress || 0, ...slotPos(s, i) });
            }
            return out;
        },
        stationInfo(id) {
            const s = stationOf(id);
            if (!s) return null;
            const level = levels[id], ms = milestonesOf(), next = ms.find(m => m.level > level);
            const from = ms.reduce((a, m) => m.level <= level ? m.level : a, 0);
            const maxed = level >= loc.maxLevel, { cost } = bulkCost(id, 1);
            return {
                id, product: s.product, level, maxLevel: loc.maxLevel, unlocked: level > 0,
                unlockCost: Math.ceil(s.unlock * costScale()), cost, profit: profitOf(s), time: tendTime(s),
                slots: slotCount(level), maxSlots: slotCount(loc.maxLevel),
                nextMilestone: next ? { level: next.level, from, slot: !!next.slot, mul: next.mul || 0, seeds: next.seeds || 0 } : null,
                milestoneProgress: next ? (level - from) / (next.level - from) : 1,
                stars: ms.filter(m => m.level <= level).length, maxStars: ms.length,
                maxed, affordable: !maxed && money >= cost,
            };
        },
        bulkCost,
        upgrades() {
            const k = costScale();
            return locUpgrades().map(u => ({
                ...u, cost: u.cost * k, desc: effectText(u.effect), bought: bought.has(u.id),
                affordable: !bought.has(u.id) && money >= u.cost * k,
            })).sort((a, b) => a.cost - b.cost);
        },
        skills() {
            return SKILLS.map(s => {
                const level = skillLv[s.id] || 0, maxed = level >= s.max, cost = maxed ? 0 : s.cost(level);
                return {
                    id: s.id, name: s.name, icon: s.icon, level, max: s.max, maxed, cost, desc: s.desc(level),
                    nextDesc: maxed ? '' : s.desc(level + 1), affordable: !maxed && seeds >= cost,
                };
            });
        },
        hats() {
            return HATS.map(h => {
                const owned = hatsOwned.has(h.id);
                return { ...h, owned, equipped: hat === h.id, affordable: !owned && seeds >= h.cost };
            });
        },

        levelUp(id, n = 1) {
            const s = stationOf(id);
            if (!s) return false;
            const b = bulkCost(id, n), before = levels[id];
            if (!b.n || !pay(b.cost)) return false;
            const level = levels[id] = before + b.n, p = center(s);
            if (!before) emit({ type: 'unlock', id, ...p });
            emit({ type: 'levelup', id, level, ...p });
            for (const m of milestonesOf()) if (m.level > before && m.level <= level) {
                if (m.seeds) seeds += m.seeds;
                emit({ type: 'milestone', id, level: m.level, slot: !!m.slot, mul: m.mul || 0, seeds: m.seeds || 0, ...p });
            }
            note('levels', b.n);
            checkLevelQuest();
            return true;
        },
        buyUpgrade(id) {
            const u = locUpgrades().find(u => u.id === id);
            if (!u || bought.has(id) || !pay(u.cost * costScale())) return false;
            bought.add(id);
            refreshMods();
            emit({ type: 'upgrade', id });
            syncStaff(true);
            note('upgrade', 1);
            return true;
        },
        buySkill(id) {
            const s = SKILLS.find(s => s.id === id), level = skillLv[id] || 0;
            if (!s || level >= s.max || seeds < s.cost(level)) return false;
            seeds -= s.cost(level);
            skillLv[id] = level + 1;
            refreshMods();
            return true;
        },
        buyHat(id) {
            const h = HATS.find(h => h.id === id);
            if (!h || hatsOwned.has(id) || seeds < h.cost) return false;
            seeds -= h.cost;
            hatsOwned.add(id);
            hat = id;
            refreshMods();
            return true;
        },
        equipHat(id) {
            if (id !== null && !hatsOwned.has(id)) return false;
            hat = id;
            refreshMods();
            return true;
        },
        moveOn() {
            if (!(money >= loc.moveCost * costScale())) return false;
            seeds += moveSeeds(locIndex, round);
            if (++locIndex >= LOCATIONS.length) { locIndex = 0; round++; }
            levels = {}; bought = new Set(); income = 0; offline = null;
            const L = LOCATIONS[locIndex], v = skillVal('startkapital');
            for (const s of L.stations) levels[s.id] = 0;
            money = v ? Math.round(Math.min(L.moveCost * 0.03, L.stations[1].unlock * 0.08 * 1.35 ** (v - 1)) * costScale()) : 0;
            stats.moves++;
            enterLocation();
            if (questStuck()) makeQuest();
            emit({ type: 'move', locIndex });
            return true;
        },
        startBoost(minutes) {
            if (minutes === undefined) {
                if (boostCd > 0 || boostLeft > 0) return false;
                boostLeft = skillVal('boost');
                boostCd = BOOST_COOLDOWN;
            } else {
                if (!(num(minutes, 0) > 0)) return false;
                boostLeft = Math.min(BOOST_CAP, boostLeft + minutes * 60);
            }
            emit({ type: 'boost' });
            return true;
        },
        tapGolden() {
            if (!golden) return false;
            const { x, y } = golden, amount = goldenAmount();
            golden = null; goldenIn = goldenPause();
            stats.golden++;
            gain(amount);
            note('golden', 1);
            emit({ type: 'golden-tap', x, y, amount });
            return true;
        },
        claimQuest() {
            if (!quest || !quest.done) return false;
            const r = quest.reward;
            seeds += r;
            makeQuest();
            emit({ type: 'quest-claimed', seeds: r });
            return true;
        },
        claimOffline(double = false) {
            if (!offline) return false;
            const amount = offline.amount * (double ? 2 : 1);
            offline = null;
            gain(amount);
            return true;
        },
    };
}
