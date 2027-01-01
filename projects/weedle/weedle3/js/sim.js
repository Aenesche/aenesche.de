// Spiellogik ohne DOM: läuft im Browser und im Balance-Bot (Node).
import {
    SAVE_VERSION, SHOPS, COUNTER_Y, WALK, GUEST_WALK, ORDER_TIME, ORDER_MAX, SMOKE, ORDER, SKILLS, HELPER, STARS, STAR_GEMS, BOOST, VIP, TIP,
    OFFLINE, VAULT, RARITIES, ITEMS, ITEM, SLOTS, BOXES, FREE_BOX_SECONDS, FEATURES, MAX_ITEM_LEVEL,
    economy, stationLayout, slotX, levelCost, levelProfit, startMoney, baseProfit, starsAt, maxLevel, machinesAt, vaultCost, itemProfit, itemStat, itemPoints,
} from './data.js';

const CRATE_WAIT = 20;          // danach packt sich neues Personal selbst aus
const GOLD_VALUE = 5;
const now = () => Date.now() / 1000;
const num = (v, d = 0) => (Number.isFinite(v) && v >= 0 ? v : d);

export function createSim(save = null, { random = Math.random, clock = now } = {}) {
    const rnd = (a, b) => a + random() * (b - a);
    const events = [];
    const emit = (type, data = {}) => events.push({ type, ...data });

    const sim = {
        loop: 0, shop: 0, money: 0, gems: 0,
        levels: [], bought: [],
        vault: {}, items: {}, worn: { hat: null, body: null, hand: null },
        boostUntil: 0, boostReady: 0, freeBoxAt: 0,
        skills: { popular: { station: -1, until: 0, ready: 0 }, soldout: { station: -1, until: 0, ready: 0 } },
        helper: null,           // {name, look, worn, until, ready}, bleibt bis zur nächsten Einladung stehen
        stats: { playTime: 0, served: 0, earned: 0, shopTime: 0 },
        rate: 0,                // gemessenes Einkommen pro Sekunde, ohne Boost
        tutorial: 0,            // Fortschritt der Einführung, gehört der Oberfläche
        offline: null,          // {seconds, money} nach einer Pause, bis die Oberfläche es abholt
        workers: [], guests: [], crates: [], tips: [], vip: null,
        machines: [],           // [Beet][Pflanze] -> true, wenn besetzt
        def: null, eco: null, layout: [], mods: null,
    };
    let guestTimer = 0, vipTimer = 0, tipTimer = 0, ids = 1, lastOrder = -1;

    // ---------- Werte ----------
    function refresh() {
        const m = { profit: 1, walk: 1, guests: sim.shop ? 1 : 2, workers: 1, station: sim.eco.stations.map(() => ({ profit: 1, speed: 1 })), team: 1, own: {} };
        for (const u of sim.eco.upgrades) {
            if (!sim.bought.includes(u.id)) continue;
            if (u.type === 'worker') m.workers++;
            else if (u.type === 'guest') m.guests++;
            else if (u.type === 'walk') m.walk *= u.value;
            else m.station[u.station][u.type] *= u.value;
        }
        let gear = 0;
        for (const id of Object.values(sim.worn)) {
            if (!id || !sim.items[id]) continue;
            const { level } = sim.items[id];
            gear += itemProfit(ITEM[id], level);
            const value = itemStat(ITEM[id], level) / 100;
            if (ITEM[id].stat === 'team') m.team += value;
            else m.own[ITEM[id].stat] = (m.own[ITEM[id].stat] || 0) + value;
        }
        m.gear = gear;          // gilt nur für das, was die eigene Figur erntet
        m.profit = 1 + (sim.vault.can || 0) * 0.2;
        sim.mods = m;
    }

    sim.boostPower = () => BOOST.power + (sim.vault.speaker || 0) * 0.2;
    sim.boostLeft = () => Math.max(0, sim.boostUntil - clock());
    sim.boostWait = () => Math.max(0, sim.boostReady - clock());
    sim.has = (feature) => sim.loop > 0 || sim.shop >= FEATURES[feature];
    sim.maxLevel = () => maxLevel(sim.shop);

    // Normaler Ertrag je Ware, ohne Boost und ohne Kleidung
    sim.profit = (i, level = sim.levels[i]) => {
        const st = sim.eco.stations[i];
        return st.profit * levelProfit(level) * sim.mods.station[i].profit * sim.mods.profit;
    };
    sim.workTime = (i) => sim.eco.stations[i].time / sim.mods.station[i].speed;
    sim.levelCost = (i) => (sim.levels[i] ? levelCost(sim.eco.stations[i], sim.levels[i]) : sim.eco.stations[i].unlock);
    sim.canLevel = (i) => sim.levels[i] < sim.maxLevel() && sim.money >= sim.levelCost(i) && (i === 0 || sim.levels[i - 1] > 0);
    // {from, to} der Leiste bis zum nächsten Stern, null bei Höchststufe
    sim.nextStar = (i) => {
        const to = STARS.find((s) => s > sim.levels[i]);
        return !to || to > sim.maxLevel() ? null : { from: STARS[STARS.indexOf(to) - 1] || 0, to, gems: STAR_GEMS[STARS.indexOf(to)] };
    };
    sim.openUpgrades = () => sim.eco.upgrades.filter((u) => !sim.bought.includes(u.id));
    sim.maxed = () => sim.levels.filter((l) => l >= sim.maxLevel()).length;
    sim.canMove = () => sim.maxed() === sim.levels.length;      // alles auf Max, mehr kostet der Umzug nicht

    // ---------- Aktionen ----------
    sim.levelUp = (i) => {
        if (!sim.canLevel(i)) return false;
        sim.money -= sim.levelCost(i);
        const stars = starsAt(sim.levels[i]);
        sim.levels[i]++;
        const p = sim.layout[i].center;
        if (sim.levels[i] === 1) emit('unlock', { station: i, ...p });
        else if (starsAt(sim.levels[i]) > stars) {
            sim.gems += STAR_GEMS[stars];
            emit('star', { station: i, gems: STAR_GEMS[stars], ...p });
        } else emit('level', { station: i, ...p });
        return true;
    };

    sim.buyUpgrade = (id) => {
        const u = sim.eco.upgrades.find((o) => o.id === id);
        if (!u || sim.bought.includes(id) || sim.money < u.cost) return false;
        sim.money -= u.cost;
        sim.bought.push(id);
        refresh();
        if (u.type === 'worker') {
            const c = { id: ids++, x: sim.def.w / 2 + rnd(-0.8, 0.8), y: (COUNTER_Y + sim.def.h) / 2 + rnd(-0.6, 0.6), t: CRATE_WAIT };
            sim.crates.push(c);
            emit('crate', c);
        }
        emit('upgrade', { upgrade: u });
        return true;
    };

    sim.openCrate = (id) => {
        const i = sim.crates.findIndex((c) => c.id === id);
        if (i < 0) return false;
        const [c] = sim.crates.splice(i, 1);
        addWorker(c.x, c.y);
        emit('crate-open', { id, x: c.x, y: c.y });
        return true;
    };

    sim.boost = () => {
        if (sim.boostWait() > 0) return false;
        sim.boostUntil = clock() + BOOST.time;
        sim.boostReady = clock() + BOOST.ready;
        emit('boost');
        return true;
    };

    // ---------- Beliebt und ausverkauft ----------
    sim.skillLeft = (kind) => Math.max(0, sim.skills[kind].until - clock());
    sim.skillWait = (kind) => Math.max(0, sim.skills[kind].ready - clock());
    sim.skillOn = (kind) => (sim.skillLeft(kind) > 0 ? sim.skills[kind].station : -1);
    const openStations = () => sim.levels.map((l, i) => (l ? i : -1)).filter((i) => i >= 0);
    // Mindestens zwei Sorten, und nicht dieselbe beliebt und ausverkauft
    sim.canSkill = (kind, i) => sim.has('skills') && sim.skillWait(kind) <= 0 && sim.levels[i] > 0 && openStations().length > 1
        && sim.skillOn(kind === 'popular' ? 'soldout' : 'popular') !== i;
    sim.useSkill = (kind, i) => {
        if (!sim.canSkill(kind, i)) return false;
        const { time, rest } = SKILLS[kind];
        sim.skills[kind] = { station: i, until: clock() + time, ready: clock() + time + rest };
        // Wer noch nicht bestellt hat, überlegt es sich neu
        for (const g of sim.guests) if (g.state === 'wait' && !g.taken) g.order = newOrder(g);
        emit('skill', { kind, station: i, ...sim.layout[i].center });
        return true;
    };

    // ---------- Helfer ----------
    sim.helperLeft = () => Math.max(0, (sim.helper?.until || 0) - clock());
    sim.helperWait = () => Math.max(0, (sim.helper?.ready || 0) - clock());
    // Kommt von anderen Spielern: nur übernehmen, was es gibt
    function cleanHelper(h) {
        const worn = {};
        for (const s of Object.keys(SLOTS)) {
            const it = Object.hasOwn(ITEM, h?.worn?.[s]?.id) && ITEM[h.worn[s].id];
            if (it && it.slot === s) worn[s] = { id: it.id, level: Math.min(MAX_ITEM_LEVEL, Math.floor(num(h.worn[s].level))) };
        }
        return { name: String(h?.name || 'Gast').slice(0, 18), look: Math.floor(num(h?.look)) % 1e6, worn };
    }
    sim.invite = (h) => {
        if (!sim.has('helper') || sim.helperWait() > 0) return false;
        sim.helper = { ...cleanHelper(h), until: clock() + HELPER.time, ready: clock() + HELPER.time + HELPER.rest };
        emit('helper', addHelper());
        return true;
    };
    function addHelper() {
        addWorker(sim.def.w / 2, COUNTER_Y + 2.4);
        const w = sim.workers.at(-1);
        w.helper = true; w.look = sim.helper.look; w.own = {};
        // Was das ganze Team schneller macht, gilt nur beim Besitzer
        for (const { id, level } of Object.values(sim.helper.worn)) {
            const { stat } = ITEM[id];
            if (stat !== 'team') w.own[stat] = (w.own[stat] || 0) + itemStat(ITEM[id], level) / 100;
        }
        return { x: w.x, y: w.y };
    }

    sim.tapVip = () => {
        const v = sim.vip;
        if (!v || v.leaving) return false;
        const money = Math.max(sim.rate, sim.profit(0) * 0.3) * VIP.seconds;
        const gems = sim.has('vault') && random() < VIP.gemChance ? 1 : 0;
        earn(money); sim.gems += gems;
        v.leaving = true;
        emit('vip-tap', { x: v.x, y: v.y, money, gems });
        return true;
    };

    // Erschrockene Raucher verlieren ihre Kippe und gehen gleich
    sim.scare = (id) => {
        const g = sim.guests.find((o) => o.id === id && o.smoking);
        if (!g) return false;
        g.t = Math.min(g.t, 1.6);
        return true;
    };

    sim.tapTip = (id) => {
        const i = sim.tips.findIndex((t) => t.id === id);
        if (i < 0) return false;
        const [t] = sim.tips.splice(i, 1);
        const money = Math.max(sim.rate, sim.profit(0) * 0.3) * TIP.seconds * (1 + (sim.vault.jar || 0));
        earn(money);
        emit('tip-tap', { id, x: t.x, y: t.y, money });
        return true;
    };

    sim.vaultCost = (id) => vaultCost(VAULT.find((v) => v.id === id), sim.vault[id] || 0);
    sim.buyVault = (id) => {
        const v = VAULT.find((o) => o.id === id), level = sim.vault[id] || 0, cost = sim.vaultCost(id);
        if (level >= v.max || sim.gems < cost) return false;
        sim.gems -= cost;
        sim.vault[id] = level + 1;
        refresh();
        emit('vault', { id });
        return true;
    };

    // ---------- Kisten und Kleidung ----------
    function roll(odds) {
        let r = random() * 100;
        for (let i = 0; i < odds.length; i++) { r -= odds[i]; if (r < 0) return i; }
        return 0;
    }
    function openBox(kind) {
        const found = [];
        for (let k = 0; k < BOXES[kind].items; k++) {
            const rarity = roll(BOXES[kind].odds);
            const pool = ITEMS.filter((i) => i.rarity === rarity);
            const it = pool[Math.floor(random() * pool.length)];
            const own = sim.items[it.id];
            if (own) own.n++; else sim.items[it.id] = { n: 1, level: 0, points: 0 };
            found.push({ id: it.id, fresh: !own });
        }
        emit('box', { kind, items: found });
        return found;
    }
    sim.buyBox = (kind) => {
        if (sim.gems < BOXES[kind].cost) return null;
        sim.gems -= BOXES[kind].cost;
        return openBox(kind);
    };
    sim.freeBoxWait = () => Math.max(0, sim.freeBoxAt - clock());
    sim.openFreeBox = () => {
        if (!sim.has('gear') || sim.freeBoxWait() > 0) return null;
        sim.freeBoxAt = clock() + FREE_BOX_SECONDS;
        return openBox('small');
    };
    sim.wear = (id) => {
        if (!sim.items[id]) return false;
        sim.worn[ITEM[id].slot] = id;
        refresh();
        emit('wear', { id });
        return true;
    };

    // Welche Teile beim Aufwerten verbraucht würden: billigste zuerst, nie etwas Besseres als das Ziel
    sim.feedPlan = (id) => {
        const target = ITEM[id], own = sim.items[id];
        if (!own) return null;
        const need = itemPoints(target, own.level) - own.points;
        const stock = [];
        for (const [other, o] of Object.entries(sim.items)) {
            const it = ITEM[other];
            if (it.slot !== target.slot || it.rarity > target.rarity) continue;
            const free = other === id || sim.worn[it.slot] === other || o.level > 0 ? o.n - 1 : o.n;
            if (free > 0) stock.push({ id: other, free, points: RARITIES[it.rarity].points });
        }
        stock.sort((a, b) => a.points - b.points);
        let have = 0; const use = [];
        const total = stock.reduce((s, o) => s + o.free * o.points, 0);
        for (const o of stock) {
            const n = Math.min(o.free, Math.ceil(Math.max(0, need - have) / o.points));
            if (n) { use.push({ id: o.id, n }); have += n * o.points; }
        }
        return { need, total, use, ready: own.level < MAX_ITEM_LEVEL && total >= need, max: own.level >= MAX_ITEM_LEVEL };
    };
    sim.upgradeItem = (id) => {
        const plan = sim.feedPlan(id);
        if (!plan?.ready) return false;
        const own = sim.items[id];
        let points = own.points;
        for (const u of plan.use) {
            points += u.n * RARITIES[ITEM[u.id].rarity].points;
            sim.items[u.id].n -= u.n;
            if (sim.items[u.id].n <= 0) delete sim.items[u.id];
        }
        while (own.level < MAX_ITEM_LEVEL && points >= itemPoints(ITEM[id], own.level)) {
            points -= itemPoints(ITEM[id], own.level);
            own.level++;
        }
        own.points = own.level >= MAX_ITEM_LEVEL ? 0 : points;
        refresh();
        emit('item-up', { id });
        return true;
    };

    // ---------- Umzug ----------
    sim.moveReward = () => ({ gems: 3 + Math.floor(sim.shop / 2), box: sim.shop + 1 >= FEATURES.gear || sim.loop ? (sim.shop >= 5 ? 'big' : 'small') : null });
    sim.move = () => {
        if (!sim.canMove()) return false;
        const reward = sim.moveReward();
        sim.gems += reward.gems;
        const items = reward.box ? openBox(reward.box) : [];
        sim.shop++;
        if (sim.shop >= SHOPS.length) { sim.shop = 0; sim.loop++; }
        sim.levels = []; sim.bought = []; sim.rate = 0; sim.stats.shopTime = 0;
        for (const s of Object.values(sim.skills)) s.until = 0;
        setup();
        sim.money = startMoney(sim.vault.pig || 0, sim.shop);
        emit('move', { reward, items });
        return true;
    };

    // ---------- Figuren ----------
    function addWorker(x, y) {
        sim.workers.push({
            id: ids++, x, y, player: !sim.workers.length, state: 'idle', moving: false, dir: 0,
            t: 0, dur: 0, job: null, carry: null,
        });
    }

    function setup() {
        sim.def = SHOPS[sim.shop];
        sim.eco = economy(sim.shop, sim.loop);
        sim.layout = sim.def.stations.map((_, i) => stationLayout(sim.def, i));
        sim.levels = sim.def.stations.map((_, i) => Math.min(sim.maxLevel(), Math.floor(num(sim.levels[i]))));
        sim.machines = sim.def.stations.map(() => []);
        sim.workers = []; sim.guests = []; sim.crates = []; sim.tips = []; sim.vip = null;
        guestTimer = 0; tipTimer = TIP.every; vipTimer = rnd(...VIP.every);
        refresh();
        for (let i = 0; i < sim.mods.workers; i++) addWorker(sim.def.w / 2 + (i % 3 - 1) * 0.9, COUNTER_Y + 1.6 + Math.floor(i / 3) * 0.8);
        if (sim.helperLeft() > 0) addHelper();
    }

    function earn(money) {
        sim.money += money;
        sim.stats.earned += money;
    }

    // Bewegt eine Figur, gibt true zurück, wenn sie da ist
    function go(a, x, y, speed, dt) {
        const dx = x - a.x, dy = y - a.y, d = Math.hypot(dx, dy), step = speed * dt;
        if (d > 0.02) a.dir = Math.atan2(dx, dy);
        a.moving = d > step;
        if (!a.moving) { a.x = x; a.y = y; return true; }
        a.x += dx / d * step; a.y += dy / d * step;
        return false;
    }

    // ---------- Kunden ----------
    const spots = () => [0.35, sim.def.w - 0.35, 1.15, sim.def.w - 1.15];       // Raucherplätze vor dem Laden
    // Halb zufällig, damit nicht alle dasselbe wollen
    function pickStation(guest) {
        const popular = sim.skillOn('popular'), soldout = sim.skillOn('soldout');
        if (sim.levels[popular] && random() < ORDER.popular) return lastOrder = popular;
        const open = openStations().filter((i, _, all) => i !== popular && (i !== soldout || all.length < 2));
        if (!open.length) return lastOrder = popular;
        const weight = open.map((i) => {
            const same = sim.guests.filter((g) => g !== guest && g.state === 'wait' && g.order.station === i).length;
            return (i === lastOrder ? ORDER.last : 1) / (1 + same * ORDER.same);
        });
        let r = random() * weight.reduce((a, b) => a + b, 0);
        return lastOrder = open[weight.findIndex((w) => (r -= w) < 0)] ?? open[0];
    }
    function newOrder(guest) {
        return { station: pickStation(guest), left: 1 + Math.floor(random() * ORDER_MAX), promised: 0 };
    }

    function tickGuests(dt) {
        guestTimer -= dt;
        const here = sim.guests.filter((g) => g.state !== 'leave' && g.state !== 'smoke').length;
        if (here < sim.mods.guests && guestTimer <= 0) {
            guestTimer = rnd(0.5, 1.4);
            const left = random() < 0.5;
            sim.guests.push({
                id: ids++, look: Math.floor(random() * 1e6), x: left ? -4 : sim.def.w + 4, y: -4.2 + random() * 0.6,
                slot: -1, state: 'come', order: null, asked: false, taken: false, moving: false, dir: 0, t: 0, side: left ? -1 : 1,
            });
        }
        // Freie Plätze am Tresen der Reihe nach vergeben, der Rest wartet dahinter
        let waiting = 0;
        const open = sim.levels.some((l) => l > 0);
        for (const g of sim.guests) {
            if (g.state === 'smoke') {
                // erst geradeaus hinaus, dann zum Platz
                if (g.t > 0 && go(g, g.y > -3 ? g.x : spots()[g.spot], g.y > -3 ? -3.05 : -3.3, GUEST_WALK, dt) && g.y < -3.2) {
                    g.dir = 0; g.smoking = true; g.t -= dt;
                } else if (g.t <= 0) { g.state = 'leave'; g.smoking = false; g.out = true; }
                continue;
            }
            if (g.state === 'leave') {
                if (g.y > -3.6 && g.x > -0.5 && g.x < sim.def.w + 0.5 && !g.out) { if (go(g, g.x, -3.7, GUEST_WALK, dt)) g.out = true; }
                else if (go(g, g.side < 0 ? sim.def.w + 5 : -5, -3.9, GUEST_WALK, dt)) g.gone = true;
                continue;
            }
            if (g.slot < 0) {
                for (let s = 0; s < sim.def.slots; s++) if (!sim.guests.some((o) => o.slot === s)) { g.slot = s; break; }
            }
            const x = g.slot >= 0 ? slotX(sim.def, g.slot) : slotX(sim.def, waiting % sim.def.slots) + 0.35;
            const y = g.slot >= 0 ? COUNTER_Y - 1.05 : COUNTER_Y - 2.1;
            if (g.slot < 0) waiting++;
            // erst auf dem Gehweg bis vor den Laden, dann hinein
            const inside = g.y > -3.5 || Math.abs(g.x - x) < 0.6;
            if (!inside) go(g, x, -3.8, GUEST_WALK, dt);
            else if (go(g, x, y, GUEST_WALK, dt)) {
                g.dir = 0;
                if (g.slot >= 0 && g.state === 'come' && open) { g.order = newOrder(g); g.state = 'wait'; }
            }
        }
        if (sim.guests.some((g) => g.gone)) sim.guests = sim.guests.filter((g) => !g.gone);
    }

    // ---------- Personal ----------
    const freeMachine = (i) => {
        for (let m = 0; m < machinesAt(sim.levels[i]); m++) if (!sim.machines[i][m]) return m;
        return -1;
    };

    const gearOf = (w) => (w.player ? sim.mods.own : w.own || {});

    function findJob(w) {
        let best = null, bestD = Infinity;
        for (const g of sim.guests) {
            if (g.state !== 'wait' || g.asked) continue;
            const d = Math.abs(slotX(sim.def, g.slot) - w.x) + Math.abs(COUNTER_Y + 1 - w.y) * 0.5;
            if (d < bestD) { bestD = d; best = g; }
        }
        if (best) { best.asked = true; return { type: 'ask', guest: best }; }
        for (const g of sim.guests) {
            if (!g.taken || g.state !== 'wait' || g.order.left - g.order.promised <= 0) continue;
            const i = g.order.station, m = freeMachine(i);
            if (m < 0) continue;
            const own = gearOf(w);
            const count = g.order.left - g.order.promised > 1 && random() < (own.double || 0) ? 2 : 1;
            g.order.promised += count;
            sim.machines[i][m] = true;
            return { type: 'make', guest: g, station: i, machine: m, count };
        }
        return null;
    }

    function tickWorker(w, dt) {
        const own = gearOf(w);
        const speed = WALK * sim.mods.walk * sim.mods.team * (1 + (own.walk || 0));
        if (!w.job) {
            if (w.helper && sim.helperLeft() <= 0) { w.gone = true; return; }     // erst fertig machen, dann gehen
            w.job = findJob(w);
            w.state = w.job ? 'walk' : 'idle';
            if (!w.job) { w.moving = false; return; }
        }
        const j = w.job;
        const gx = slotX(sim.def, j.guest.slot), gy = COUNTER_Y + 1.05;
        if (w.state === 'walk') {
            const p = j.type === 'ask' ? { x: gx, y: gy } : sim.layout[j.station].stands[j.machine];
            if (!go(w, p.x, p.y, speed, dt)) return;
            w.state = 'work'; w.t = 0;
            if (j.type === 'ask') { w.dur = ORDER_TIME; w.dir = Math.PI; } else {
                const wall = sim.layout[j.station].wall;
                w.dir = wall === 'L' ? -Math.PI / 2 : wall === 'R' ? Math.PI / 2 : 0;
                w.dur = random() < (own.instant || 0) ? 0.15 : sim.workTime(j.station) / (sim.mods.team * (1 + (own.work || 0)));
            }
        } else if (w.state === 'work') {
            w.t += dt;
            if (w.t < w.dur) return;
            if (j.type === 'ask') {
                j.guest.taken = true;
                emit('order', { x: j.guest.x, y: j.guest.y });
                w.job = null;
                return;
            }
            sim.machines[j.station][j.machine] = false;
            const gold = random() < (own.gold || 0);
            // Der Wert steht mit der Ernte fest, spätere Verbesserungen ändern ihn nicht mehr
            const value = sim.profit(j.station) * (w.player ? 1 + sim.mods.gear / 100 : 1) * j.count * (gold ? GOLD_VALUE : 1);
            w.carry = {
                station: j.station, product: sim.eco.stations[j.station].product, count: j.count, gold,
                value, money: value * (sim.boostLeft() > 0 ? sim.boostPower() : 1),
            };
            w.state = 'carry';
            emit('harvest', { station: j.station, machine: j.machine, gold, player: w.player });
        } else if (w.state === 'carry') {
            if (!go(w, gx, gy, speed, dt)) return;
            earn(w.carry.money);
            sim.rate += w.carry.value / 60;
            const o = j.guest.order;
            o.left -= j.count; o.promised -= j.count;
            sim.stats.served += j.count;
            emit('pay', { x: gx, y: COUNTER_Y, money: w.carry.money, gold: w.carry.gold });
            if (o.left <= 0) {
                const g = j.guest;
                g.state = 'leave'; g.slot = -1;
                const smokers = sim.guests.filter((o) => o.state === 'smoke');
                if (smokers.length < SMOKE.max && random() < SMOKE.chance) {
                    g.state = 'smoke'; g.t = rnd(...SMOKE.time);
                    g.spot = spots().findIndex((_, i) => !smokers.some((o) => o.spot === i));
                }
                emit('happy', { id: j.guest.id });
            }
            w.carry = null; w.job = null; w.state = 'idle';
        }
    }

    function tickExtras(dt) {
        for (const c of [...sim.crates]) if ((c.t -= dt) <= 0) sim.openCrate(c.id);
        // VIP steht rechts oder links vor dem Tresen
        vipTimer -= dt;
        if (!sim.vip && vipTimer <= 0 && sim.stats.served > 25) {
            vipTimer = rnd(...VIP.every);
            const side = random() < 0.5 ? -1 : 1;
            sim.vip = { x: side < 0 ? -4 : sim.def.w + 4, y: -1.9, side, t: VIP.stay, leaving: false, moving: true, dir: 0 };
            emit('vip');
        }
        const v = sim.vip;
        if (v) {
            const home = v.side < 0 ? 0.8 : sim.def.w - 0.8;
            if (v.leaving) { if (go(v, v.side < 0 ? -5 : sim.def.w + 5, -1.9, GUEST_WALK, dt)) sim.vip = null; }
            else if (go(v, home, -1.9, GUEST_WALK, dt)) { v.dir = 0; if ((v.t -= dt) <= 0) v.leaving = true; }
        }
        if (sim.vault.jar) {
            tipTimer -= dt;
            if (tipTimer <= 0) {
                tipTimer = TIP.every * rnd(0.8, 1.2);
                if (sim.tips.length < 3) {
                    const t = { id: ids++, x: rnd(0.7, sim.def.w - 0.7), y: COUNTER_Y };
                    sim.tips.push(t);
                    emit('tip', t);
                }
            }
        }
    }

    sim.tick = (dt) => {
        sim.stats.playTime += dt; sim.stats.shopTime += dt;
        sim.rate *= Math.exp(-dt / 60);
        tickGuests(dt);
        for (const w of sim.workers) tickWorker(w, dt);
        for (const w of sim.workers) if (w.gone) emit('helper-gone', { x: w.x, y: w.y });
        if (sim.workers.some((w) => w.gone)) sim.workers = sim.workers.filter((w) => !w.gone);
        tickExtras(dt);
    };
    sim.drainEvents = () => events.splice(0);

    // ---------- Speichern ----------
    sim.serialize = () => ({
        v: SAVE_VERSION, loop: sim.loop, shop: sim.shop, money: sim.money, gems: sim.gems,
        levels: [...sim.levels], bought: [...sim.bought], vault: { ...sim.vault },
        items: JSON.parse(JSON.stringify(sim.items)), worn: { ...sim.worn },
        boostUntil: sim.boostUntil, boostReady: sim.boostReady, freeBoxAt: sim.freeBoxAt,
        skills: JSON.parse(JSON.stringify(sim.skills)), helper: sim.helper && JSON.parse(JSON.stringify(sim.helper)),
        stats: { ...sim.stats }, rate: sim.rate, tutorial: sim.tutorial, seen: clock(),
    });

    if (save && typeof save === 'object') {
        // Bis Version 1 galt eine andere Economy: Laden behalten, darin neu anfangen
        if (save.v < 2) save = { ...save, levels: [], bought: [], rate: 0, money: startMoney(num(save.vault?.pig), Math.min(SHOPS.length - 1, Math.floor(num(save.shop)))) };
        // Bis Version 2 waren zwei weitere Kunden von Anfang an dabei
        if (save.v === 2 && save.shop > 0 && Array.isArray(save.bought)) {
            save = { ...save, bought: ['guest_0', 'guest_1', ...save.bought.map((id) => String(id).replace(/^guest_(\d)$/, (_, n) => `guest_${+n + 2}`))] };
        }
        sim.loop = Math.floor(num(save.loop));
        sim.shop = Math.min(SHOPS.length - 1, Math.floor(num(save.shop)));
        sim.money = num(save.money); sim.gems = Math.floor(num(save.gems));
        sim.levels = Array.isArray(save.levels) ? save.levels : [];
        const { upgrades } = economy(sim.shop, sim.loop), known = upgrades.map((u) => u.id);
        // Bis Version 5 gab es je Stern genau eine Ertrag-Verbesserung, jetzt teils zwei kleinere
        if (save.v < 6 && Array.isArray(save.bought)) {
            const split = (id) => {
                const [, station, stage] = /^profit(\d)_(\d)$/.exec(id) || [];
                return stage ? upgrades.filter((u) => u.type === 'profit' && u.station === +station && u.stage === +stage).map((u) => u.id) : id;
            };
            save = { ...save, bought: save.bought.flatMap(split) };
        }
        sim.bought = Array.isArray(save.bought) ? known.filter((id) => save.bought.includes(id)) : [];
        for (const v of VAULT) if (num(save.vault?.[v.id])) sim.vault[v.id] = Math.min(v.max, Math.floor(save.vault[v.id]));
        for (const it of ITEMS) {
            const o = save.items?.[it.id];
            if (num(o?.n) >= 1) sim.items[it.id] = { n: Math.floor(o.n), level: Math.min(MAX_ITEM_LEVEL, Math.floor(num(o.level))), points: num(o.points) };
        }
        for (const s of Object.keys(SLOTS)) if (sim.items[save.worn?.[s]] && ITEM[save.worn[s]].slot === s) sim.worn[s] = save.worn[s];
        // Uhr verstellt? Dann nie länger warten als vorgesehen
        sim.boostUntil = Math.min(num(save.boostUntil), clock() + BOOST.time);
        sim.boostReady = Math.min(num(save.boostReady), clock() + BOOST.ready);
        sim.freeBoxAt = Math.min(num(save.freeBoxAt), clock() + FREE_BOX_SECONDS);
        for (const k of Object.keys(SKILLS)) {
            const s = save.skills?.[k], { time, rest } = SKILLS[k];
            if (s) sim.skills[k] = { station: Math.floor(num(s.station)), until: Math.min(num(s.until), clock() + time), ready: Math.min(num(s.ready), clock() + time + rest) };
        }
        if (save.helper) {
            sim.helper = { ...cleanHelper(save.helper), until: Math.min(num(save.helper.until), clock() + HELPER.time), ready: Math.min(num(save.helper.ready), clock() + HELPER.time + HELPER.rest) };
        }
        for (const k of Object.keys(sim.stats)) sim.stats[k] = num(save.stats?.[k]);
        sim.rate = num(save.rate); sim.tutorial = num(save.tutorial);
    }
    else sim.money = startMoney(0, 0);
    setup();
    // Bis Version 3 waren die Preise andere: Geld höchstens bis zum nächsten Kauf mitnehmen, Einkommen neu messen
    if (save?.v < 4) { sim.money = Math.min(sim.money, ...sim.levels.map((_, i) => sim.levelCost(i))); sim.rate = 0; }
    // Bis Version 4 war der Ertrag in jedem Laden gleich: Geld im selben Verhältnis mitnehmen
    else if (save?.v === 4) { sim.money *= baseProfit(sim.shop); sim.rate *= baseProfit(sim.shop); }
    if (!sim.levels[0]) sim.money = Math.max(sim.money, startMoney(0, sim.shop));   // die erste Pflanze ist immer drin
    if (save?.seen) {
        const seconds = Math.min(clock() - save.seen, (OFFLINE.hours + (sim.vault.lamp || 0)) * 3600);
        if (seconds > OFFLINE.min && sim.rate > 0) {
            const money = sim.rate * seconds * OFFLINE.share;
            earn(money);
            sim.offline = { seconds, money };
        }
    }
    return sim;
}
