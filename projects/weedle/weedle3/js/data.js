// Alle Spielwerte von Weedle 3.0. Reine Daten und Formeln, kein Zustand.

import { fmt } from './format.js';

export const SAVE_KEY = 'weedle3.save';
export const SETTINGS_KEY = 'weedle3.settings';
export const SAVE_VERSION = 6;

// ---------- Sorten ----------
export const PRODUCTS = {
    mint:    { name: 'Mint',    color: '#35cf8b' },
    lemon:   { name: 'Lemon',   color: '#f5d33b' },
    haze:    { name: 'Haze',    color: '#a45cf0' },
    kush:    { name: 'Kush',    color: '#ff8a2a' },
    crystal: { name: 'Crystal', color: '#35c6f4' },
    og:      { name: 'OG',      color: '#f0405c' },
};

// ---------- Läden ----------
// Maße in Kacheln. y wächst nach unten zum Spieler hin, der Tresen liegt bei y = COUNTER_Y.
// stations: [Sorte, Wand (L links, R rechts, B unten), Startposition entlang der Wand]
// stars: so viele Sterne kann jedes Beet hier bekommen. growth: Preisanstieg je Stern.
// wait: so viel länger spart man ab dem zweiten Stern auf etwas. Beide mit dem Balance-Bot eingestellt.
export const COUNTER_Y = 2;
const shop = (id, name, theme, w, h, stations, slots, stars, growth, wait) => ({ id, name, theme, w, h, slots, stars, growth, wait, stations });

export const SHOPS = [
    shop('gasse',      'Dunkle Gasse',      'gasse',      4, 7,  [['mint', 'B', 0]], 2, 2, 8, 1),
    shop('keller',     'Keller',            'keller',     5, 8,  [['mint', 'L', 3], ['lemon', 'B', 1.2]], 3, 2, 13.3, 4),
    shop('garage',     'Garage',            'garage',     6, 9,  [['mint', 'L', 3], ['lemon', 'R', 3], ['haze', 'B', 1.1]], 4, 2, 22.9, 4),
    shop('farm',       'Hanffarm',          'farm',       6, 9,  [['lemon', 'L', 3], ['haze', 'R', 3], ['kush', 'B', 1.1]], 4, 3, 21.6, 5),
    shop('coffeeshop', 'Coffeeshop',        'coffeeshop', 7, 11, [['mint', 'L', 3], ['haze', 'R', 3], ['kush', 'L', 7], ['crystal', 'R', 7]], 5, 3, 22.6, 6),
    shop('treibhaus',  'Treibhaus',         'treibhaus',  7, 11, [['lemon', 'L', 3], ['kush', 'R', 3], ['haze', 'L', 7], ['og', 'R', 7]], 5, 3, 24, 9),
    shop('ubahn',      'Alte U-Bahn',       'ubahn',      7, 12, [['mint', 'L', 3], ['lemon', 'R', 3], ['haze', 'L', 7], ['crystal', 'R', 7], ['og', 'B', 1.6]], 5, 4, 22.9, 11),
    shop('festival',   'Festival',          'festival',   7, 12, [['haze', 'L', 3], ['mint', 'R', 3], ['kush', 'L', 7], ['crystal', 'R', 7], ['og', 'B', 1.6]], 5, 4, 23.9, 15),
    shop('dschungel',  'Dschungelplantage', 'dschungel',  7, 12, [['lemon', 'L', 3], ['haze', 'R', 3], ['kush', 'L', 7], ['crystal', 'R', 7], ['og', 'B', 1.6]], 6, 5, 22.6, 19),
    shop('labor',      'Geheimlabor',       'labor',      8, 12, [['mint', 'L', 3], ['lemon', 'R', 3], ['haze', 'L', 7], ['kush', 'R', 7], ['crystal', 'B', 0], ['og', 'B', 4]], 6, 5, 22.9, 24),
    shop('club',       'Nachtclub',         'club',       8, 12, [['lemon', 'L', 3], ['mint', 'R', 3], ['kush', 'L', 7], ['haze', 'R', 7], ['og', 'B', 0], ['crystal', 'B', 4]], 6, 5, 23.9, 28),
    shop('mond',       'Mondfarm',          'mond',       8, 12, [['haze', 'L', 3], ['lemon', 'R', 3], ['crystal', 'L', 7], ['mint', 'R', 7], ['kush', 'B', 0], ['og', 'B', 4]], 6, 5, 24.5, 33),
];

// ---------- Aufbau eines Beets ----------
export const MACHINES = 3;                  // Pflanzen je Beet: 1 zu Beginn, je Stern eine mehr
export const STATION_LEN = 1 + MACHINES * 0.9;

// Alle Punkte, die Logik und Ansicht gemeinsam brauchen
export function stationLayout(shopDef, i) {
    const [product, wall, at] = shopDef.stations[i];
    const along = (d) => (wall === 'B' ? { x: at + d, y: shopDef.h - 0.5 }
        : { x: wall === 'L' ? 0.5 : shopDef.w - 0.5, y: at + d });
    const stand = (p) => (wall === 'B' ? { x: p.x, y: p.y - 1 } : { x: p.x + (wall === 'L' ? 1 : -1), y: p.y });
    const plants = Array.from({ length: MACHINES }, (_, m) => along(1.35 + m * 0.9));
    return { product, wall, center: along(STATION_LEN / 2), sign: along(0.5), plants, stands: plants.map(stand) };
}

export const slotX = (shopDef, i) => shopDef.w / 2 + (i - (shopDef.slots - 1) / 2) * Math.min(1.25, (shopDef.w - 1) / (shopDef.slots - 1 || 1));

// ---------- Economy ----------
// Alle Beete eines Ladens liegen auf derselben Kurve, jedes weitere genau einen Stern versetzt:
// Beet 1 kurz vor seinem ersten Stern kostet so viel wie das Freischalten von Beet 2.
// Von da an kosten beide gleich viel und bringen pro Sekunde Pflege etwa gleich viel.
// Die erste Pflanze bringt im ersten Laden 1, im zweiten 2 und so weiter. Alle anderen Zahlen
// des Ladens verschieben sich mit, damit das Tempo bleibt.
export const baseProfit = (index) => index + 1;
export const STARS = [10, 25, 50, 75, 100];         // Stufen, an denen sich der Ertrag verdoppelt
export const STAR_GEMS = [1, 1, 1, 2, 2];
const FIRST_PRICE = 5;                              // erste Pflanze, zugleich das Startgeld
const SECOND_PRICE = 100;                           // zweite Pflanze
const TIMES = [3, 5, 8, 12, 17, 23];                // Pflegezeit nach Reihenfolge der Beete
const STAR_PROFIT = 20;                             // Ertrag steigt je Stern etwa auf das 20-fache, genau wie der Abstand der Beete
// Ertrag-Verbesserungen nach Sternen im Laden, je Muster ein Eintrag pro Stern. Jede Reihe ergibt insgesamt
// etwa dasselbe (x5 je Stern, beim letzten x10), damit die Beete gleich viel wert bleiben.
const BOOSTS = {
    2: [[[2, 3]], [[5]], [[3, 2]]],
    3: [[[5], [2, 3]], [[2, 3], [5]], [[3], [2, 5]]],
    4: [[[5], [2, 3], [5]], [[2, 3], [3], [10]], [[3, 2], [5], [2, 3]], [[3], [5], [10]]],
    5: [[[5], [2, 3], [5], [10]], [[2, 3], [5], [3], [20]], [[3], [2, 5], [2, 3], [10]], [[5], [3], [5], [20]]],
};

const nice = (n) => { const e = 10 ** Math.max(0, Math.floor(Math.log10(n)) - 1); return Math.round(n / e) * e; };

export const starsAt = (level) => STARS.filter((s) => level >= s).length;
export const maxLevel = (index) => STARS[SHOPS[index].stars - 1];
export const machinesAt = (level) => (level ? Math.min(MACHINES, 1 + starsAt(level)) : 0);
export const levelProfit = (level) => Math.max(1, level) * 2 ** starsAt(level);
// Fortschritt in Sternen, auch dazwischen: Stufe 1 ist 0, Stufe 10 ist 1, Stufe 25 ist 2
export const starPos = (level) => {
    const k = starsAt(level), from = STARS[k - 1] ?? 1, to = STARS[k];
    return to ? k + (level - from) / (to - from) : k;
};
export const levelCost = (st, level) => Math.ceil(st.cost(level));

export function economy(index, loop = 0) {
    const def = SHOPS[index], { growth } = def, n = def.stations.length;
    const base = baseProfit(index);
    const hard = 3 ** loop;                         // jede weitere Runde ist teurer
    // Preis einer Stufe an der Stelle x der gemeinsamen Kurve, x in Sternen
    const price = (x) => {
        const late = Math.max(0, x - 1);            // bis zum ersten Stern ist jeder Laden gleich
        return hard * base * 3 * (SECOND_PRICE / 3) ** Math.min(1, x) * growth ** late * def.wait ** (1 - Math.exp(-late / 1.2));
    };

    const stations = def.stations.map(([product], i) => ({
        product, time: TIMES[i],
        cost: (level) => price(i + starPos(level)),
        profit: base * STAR_PROFIT ** i * TIMES[i] / TIMES[0],
        unlock: i ? nice(price(i)) : startMoney(0, index),
    }));

    const upgrades = [];
    // x: Stelle auf der Kurve, ab der sich die Verbesserung lohnt. size: Preis in Stufen
    const add = (x, size, u) => upgrades.push({ ...u, id: `${u.type}${u.station ?? ''}_${upgrades.filter((o) => o.type === u.type && o.station === u.station).length}`, cost: nice(price(x) * size) });
    const end = n - 1 + def.stars;
    const spread = (list, u) => list.forEach((f) => add(f * end, 4, u));
    spread([0.16, 0.38, 0.58, 0.76, 0.88].slice(0, Math.min(5, 1 + Math.ceil(n * 0.8))), { type: 'worker' });
    // Ab dem zweiten Laden kommt anfangs nur ein Kunde, jeder weitere ist eine Verbesserung
    if (index) spread([0.05, 0.13, 0.24, 0.38, 0.52, 0.68, 0.82].slice(0, def.slots + 1), { type: 'guest' });
    if (index) spread(index > 2 ? [0.32, 0.64] : [0.32], { type: 'walk', value: 1.25 });
    stations.forEach((s, i) => {
        const at = (stars, size, u) => { if (stars < def.stars) add(i + stars, size, { ...u, station: i }); };
        const pattern = BOOSTS[def.stars][(index + i) % BOOSTS[def.stars].length];
        pattern.forEach((values, stage) => values.forEach((value, k) => {
            at(stage + (values.length > 1 ? [1.2, 1.6][k] : 1.35), value > 5 ? 8 : value < 5 ? 4 : 5, { type: 'profit', value, stage });
        }));
        at(1.6, 5, { type: 'speed', value: 1.4 });
        at(3.6, 6, { type: 'speed', value: 1.4 });
    });
    upgrades.sort((a, b) => a.cost - b.cost);
    return { stations, upgrades };
}

// Namen der Verbesserungen, je Laden der Reihe nach
export const UPGRADE_NAMES = {
    worker: ['Aushilfe', 'Praktikum', 'Cousin Paco', 'Stammkraft', 'Profigärtner'],
    guest:  ['Flyer', 'Neonschild', 'Mundpropaganda', 'Aufkleber', 'Radiospot', 'Stammkunden', 'Plakatwand'],
    walk:   ['Turnschuhe', 'Rollschuhe'],
    speed:  ['Gute Schere', 'Wachstumslampe'],
    profit: ['Frische Erde', 'Bio-Dünger', 'Hübsche Gläser', 'Goldetikett', 'Handverlesen', 'Geheimrezept'],
};

// ---------- Bewegung und Kundschaft ----------
export const WALK = 1.6;            // Kacheln pro Sekunde
export const GUEST_WALK = 1.9;
export const ORDER_TIME = 0.45;
export const ORDER_MAX = 3;
export const SMOKE = { chance: 0.3, max: 3, time: [12, 22] };   // manche bleiben draußen noch kurz stehen

// Was bestellt wird: Was schon jemand haben will oder zuletzt dran war, kommt seltener nochmal.
// popular: Anteil der Bestellungen für die beliebte Sorte
export const ORDER = { same: 3, last: 0.4, popular: 0.75 };
// Sorten auf Zeit beliebt oder ausverkauft machen. time und danach rest in Sekunden
export const SKILLS = {
    popular: { name: 'Beliebte Sorte', text: 'Wird viel öfter bestellt', time: 180, rest: 420 },
    soldout: { name: 'Ausverkauft', text: 'Wird gerade nicht bestellt', time: 120, rest: 420 },
};

// ---------- Helfer: Figuren anderer Spieler ----------
// gems und daily (Einladungen am Tag) gelten für den Eingeladenen, das Tageslimit prüft der Server
export const HELPER = { time: 480, rest: 1800, gems: 5, daily: 5 };
// Springen ein, wenn es zu wenige andere Spieler gibt
export const NEIGHBOURS = [
    { name: 'Oma Hilde',   look: 31, worn: { hat: 'straw', body: 'dungaree', hand: 'trowel' } },
    { name: 'DJ Nebel',    look: 12, worn: { hat: 'bucket', body: 'track', hand: 'spray' } },
    { name: 'Gärtner Urs', look: 8,  worn: { hat: 'beanie', body: 'raincoat', hand: 'rake' } },
    { name: 'Tío Nando',   look: 5,  worn: { hat: 'sombrero', body: 'hawaii', hand: 'can' } },
].map((n) => ({ ...n, worn: Object.fromEntries(Object.entries(n.worn).map(([slot, id]) => [slot, { id, level: 0 }])) }));

// ---------- Boost, VIP, Trinkgeld, Offline ----------
export const BOOST = { power: 2, time: 300, ready: 900 };    // 5 min an, 15 min nach Start wieder bereit
export const VIP = { every: [150, 240], stay: 25, seconds: 60, gemChance: 0.2 };
export const TIP = { every: 50, seconds: 5 };
export const OFFLINE = { min: 60, hours: 2, share: 0.5 };

// ---------- Tresor: dauerhaft, kostet Edelsteine ----------
export const startMoney = (level, index) => FIRST_PRICE * baseProfit(index) * 3 ** level;
export const VAULT = [
    { id: 'can',   name: 'Goldene Gießkanne', text: (n) => `Alle Erträge +${n * 20} %`, max: 10, cost: 4 },
    { id: 'pig',   name: 'Sparschwein',       text: (n) => `Startgeld in neuen Läden x${fmt(3 ** n)}`, max: 10, cost: 3 },
    { id: 'speaker', name: 'Musikbox',        text: (n) => `Boost x${(2 + n * 0.2).toFixed(1).replace('.', ',')}`, max: 10, cost: 3 },
    { id: 'jar',   name: 'Trinkgeldglas',     text: (n) => (n ? `Trinkgeld zum Antippen: Stufe ${n}` : 'Kunden lassen Trinkgeld liegen'), max: 10, cost: 2 },
    { id: 'lamp',  name: 'Nachtlampe',        text: (n) => `Läuft bis zu ${2 + n} Std. ohne dich`, max: 6, cost: 5 },
];
export const vaultCost = (v, level) => Math.round(v.cost * (1 + level * 0.8 + level * level * 0.15));

// ---------- Kleidung ----------
export const RARITIES = [
    { id: 'common',    name: 'Normal',    color: '#9aa7b1', profit: 5,  points: 1 },
    { id: 'rare',      name: 'Selten',    color: '#4cb944', profit: 12, points: 3 },
    { id: 'epic',      name: 'Episch',    color: '#9b51e0', profit: 28, points: 9 },
    { id: 'legendary', name: 'Legendär',  color: '#f59a1c', profit: 60, points: 27 },
    { id: 'ultimate',  name: 'Ultimativ', color: '#e8364f', profit: 120, points: 81 },
];
export const SLOTS = { hat: 'Hut', body: 'Kleidung', hand: 'Werkzeug' };
export const STATS = {
    walk:    (v) => `Läuft ${v} % schneller`,
    work:    (v) => `Pflegt ${v} % schneller`,
    instant: (v) => `${v} % Chance: sofort fertig`,
    gold:    (v) => `${v} % Chance: goldene Ernte (x5)`,
    double:  (v) => `${v} % Chance: doppelte Ernte`,
    team:    (v) => `Ganzes Team ${v} % schneller`,
};
export const MAX_ITEM_LEVEL = 10;
const item = (id, slot, rarity, name, stat, value) => ({ id, slot, rarity, name, stat, value });
export const ITEMS = [
    item('cap',      'hat', 0, 'Grüne Kappe',      'walk', 10),
    item('beanie',   'hat', 0, 'Wollmütze',        'work', 10),
    item('straw',    'hat', 1, 'Strohhut',         'work', 20),
    item('bucket',   'hat', 1, 'Fischerhut',       'double', 10),
    item('beret',    'hat', 2, 'Baskenmütze',      'gold', 8),
    item('viking',   'hat', 2, 'Wikingerhelm',     'instant', 15),
    item('sombrero', 'hat', 3, 'Nandos Sombrero',  'gold', 15),
    item('crown',    'hat', 4, 'Blätterkrone',     'team', 25),

    item('shirt',    'body', 0, 'Weißes Shirt',    'walk', 10),
    item('stripes',  'body', 0, 'Ringelpulli',     'work', 10),
    item('dungaree', 'body', 1, 'Latzhose',        'work', 20),
    item('raincoat', 'body', 1, 'Regenjacke',      'walk', 20),
    item('hawaii',   'body', 2, 'Hawaiihemd',      'walk', 35),
    item('track',    'body', 2, 'Trainingsanzug',  'double', 18),
    item('suit',     'body', 3, 'Goldener Anzug',  'gold', 15),
    item('space',    'body', 4, 'Raumanzug',       'team', 25),

    item('shears',   'hand', 0, 'Alte Schere',     'work', 10),
    item('can',      'hand', 0, 'Gießkanne',       'instant', 6),
    item('trowel',   'hand', 1, 'Pflanzkelle',     'double', 10),
    item('spray',    'hand', 1, 'Sprühflasche',    'instant', 10),
    item('rake',     'hand', 2, 'Harke',           'work', 35),
    item('katana',   'hand', 2, 'Katana',          'instant', 15),
    item('lamp',     'hand', 3, 'UV-Lampe',        'instant', 25),
    item('wand',     'hand', 4, 'Zauberstab',      'team', 25),
];
export const ITEM = Object.fromEntries(ITEMS.map((i) => [i.id, i]));
export const itemProfit = (it, level) => Math.round(RARITIES[it.rarity].profit * (1 + level * 0.25));
export const itemStat = (it, level) => Math.round(it.value * (1 + level * 0.1));
export const itemPoints = (it, level) => RARITIES[it.rarity].points * (level + 2);  // Punkte bis zur nächsten Stufe

// Kisten: Anteile je Seltenheit in Prozent
export const BOXES = {
    small: { name: 'Paket',       cost: 8,  items: 1, odds: [70, 25, 5, 0, 0] },
    big:   { name: 'Große Kiste', cost: 28, items: 2, odds: [0, 62, 30, 7, 1] },
};
export const FREE_BOX_SECONDS = 4 * 3600;

// Was ab welchem Laden (Index) auftaucht. Bewusst nacheinander, damit es übersichtlich bleibt.
export const FEATURES = { vault: 1, skills: 1, gear: 2, helper: 2 };
