// Alle Spielwerte von Weedle 3.0. Reine Daten und Formeln, kein Zustand.

export const SAVE_KEY = 'weedle3.save';
export const SETTINGS_KEY = 'weedle3.settings';
export const SAVE_VERSION = 1;

// ---------- Sorten ----------
// time: Pflegezeit in Sekunden
export const PRODUCTS = {
    mint:    { name: 'Mint',    color: '#35cf8b', time: 2.2 },
    lemon:   { name: 'Lemon',   color: '#f5d33b', time: 2.8 },
    haze:    { name: 'Haze',    color: '#a45cf0', time: 3.4 },
    kush:    { name: 'Kush',    color: '#ff8a2a', time: 4 },
    crystal: { name: 'Crystal', color: '#35c6f4', time: 4.6 },
    og:      { name: 'OG',      color: '#f0405c', time: 5.2 },
};

// ---------- Läden ----------
// Maße in Kacheln. y wächst nach unten zum Spieler hin, der Tresen liegt bei y = COUNTER_Y.
// stations: [Sorte, Wand (L links, R rechts, B unten), Startposition entlang der Wand]
// range: Umzugskosten geteilt durch den Startertrag. pace: wie lange sich neue Beete erst lohnen müssen.
// Beide bestimmen die Dauer, eingestellt mit dem Balance-Bot.
export const COUNTER_Y = 2;
const shop = (id, name, theme, w, h, stations, slots, range, pace) => ({ id, name, theme, w, h, slots, range, pace, stations });

export const SHOPS = [
    shop('stand',     'Straßenstand',     'stand',     4, 7,  [['mint', 'B', 0]], 2, 1.8e4, 12),
    shop('park',      'Parkbude',         'park',      5, 8,  [['mint', 'L', 3], ['lemon', 'B', 1.2]], 3, 2.1e7, 16),
    shop('hof',       'Hinterhof',        'hof',       6, 9,  [['mint', 'L', 3], ['lemon', 'R', 3], ['haze', 'B', 1.1]], 4, 1.6e9, 24),
    shop('kiosk',     'Spätkauf',         'kiosk',     6, 9,  [['lemon', 'L', 3], ['haze', 'R', 3], ['kush', 'B', 1.1]], 4, 1.4e11, 32),
    shop('markt',     'Wochenmarkt',      'markt',     7, 11, [['mint', 'L', 3], ['haze', 'R', 3], ['kush', 'L', 7], ['crystal', 'R', 7]], 5, 5.7e11, 44),
    shop('ubahn',     'U-Bahnhof',        'ubahn',     7, 11, [['lemon', 'L', 3], ['kush', 'R', 3], ['haze', 'L', 7], ['og', 'R', 7]], 5, 2.5e13, 56),
    shop('strand',    'Strandbar',        'strand',    7, 12, [['mint', 'L', 3], ['lemon', 'R', 3], ['haze', 'L', 7], ['crystal', 'R', 7], ['og', 'B', 1.6]], 5, 1.8e15, 68),
    shop('treibhaus', 'Treibhaus',        'treibhaus', 7, 12, [['haze', 'L', 3], ['mint', 'R', 3], ['kush', 'L', 7], ['crystal', 'R', 7], ['og', 'B', 1.6]], 5, 2.5e15, 80),
    shop('dach',      'Dachgarten',       'dach',      7, 12, [['lemon', 'L', 3], ['haze', 'R', 3], ['kush', 'L', 7], ['crystal', 'R', 7], ['og', 'B', 1.6]], 6, 8.3e17, 92),
    shop('casino',    'Casino',           'casino',    8, 12, [['mint', 'L', 3], ['lemon', 'R', 3], ['haze', 'L', 7], ['kush', 'R', 7], ['crystal', 'B', 0], ['og', 'B', 4]], 6, 4.7e20, 104),
    shop('schiff',    'Kreuzfahrtschiff', 'schiff',    8, 12, [['lemon', 'L', 3], ['mint', 'R', 3], ['kush', 'L', 7], ['haze', 'R', 7], ['og', 'B', 0], ['crystal', 'B', 4]], 6, 2.6e21, 120),
    shop('mond',      'Mondbasis',        'mond',      8, 12, [['haze', 'L', 3], ['lemon', 'R', 3], ['crystal', 'L', 7], ['mint', 'R', 7], ['kush', 'B', 0], ['og', 'B', 4]], 6, 4.5e21, 136),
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
export const STARS = [25, 50, 100, 150, 200];       // Stufen, an denen sich der Ertrag verdoppelt
export const STAR_GEMS = [1, 1, 2, 2, 3];
export const GROWTH = 1.16;                         // Preis je Stufe

const COLORS = 7;                                   // so stark steigt der Grundwert von Laden zu Laden
const nice = (n) => { const e = 10 ** Math.max(0, Math.floor(Math.log10(n)) - 1); return Math.round(n / e) * e; };

// Preise liegen gleichmäßig auf einer Log-Skala zwischen Start und Umzug,
// dadurch gibt es in jedem Laden ständig ein nächstes erreichbares Ziel.
export function economy(index, loop = 0) {
    const def = SHOPS[index];
    const unit = COLORS ** index * 1000 ** loop * (index || loop ? 4 : 1);
    const span = Math.log(def.range);
    const price = (f) => Math.exp(span * f) * unit;
    const n = def.stations.length;

    const stations = def.stations.map(([product], i) => {
        const f = n === 1 ? 0 : (i / n) ** 0.75 * 0.88;
        const unlock = i ? nice(price(f + 0.035)) : 0;
        // Spätere Beete tragen mehr, brauchen aber länger, bis sie sich lohnen
        const profit = i ? unlock / (def.pace * (1 + i * 0.5)) : unit;
        return { product, unlock, profit, cost: i ? unlock * 0.12 : unit * 4, time: PRODUCTS[product].time };
    });

    const upgrades = [];
    const add = (f, u) => upgrades.push({ ...u, id: `${u.type}${u.station ?? ''}_${upgrades.filter((o) => o.type === u.type && o.station === u.station).length}`, f });
    const team = [0.12, 0.34, 0.56, 0.74, 0.88].slice(0, Math.min(5, 1 + Math.ceil(n * 0.8)));
    const guests = [0.2, 0.44, 0.65, 0.82].slice(0, def.slots - 2 + (index ? 1 : 0));
    team.forEach((f) => add(f, { type: 'worker' }));
    guests.forEach((f) => add(f, { type: 'guest' }));
    if (index) add(0.28, { type: 'walk', value: 1.25 });
    if (index > 2) add(0.7, { type: 'walk', value: 1.25 });
    stations.forEach((s, i) => {
        const from = i ? Math.log(s.unlock / unit) / span : 0.1;
        const room = 0.95 - from;
        add(from + room * 0.24, { type: 'profit', station: i, value: 2 });
        add(from + room * 0.46, { type: 'speed', station: i, value: 1.4 });
        if (index) add(from + room * 0.66, { type: 'profit', station: i, value: 3 });
        if (index > 3) add(from + room * 0.9, { type: 'profit', station: i, value: 4 });
    });
    upgrades.sort((a, b) => a.f - b.f);
    for (const u of upgrades) u.cost = nice(price(u.f));

    return { stations, upgrades, moveCost: nice(def.range * unit), start: index || loop ? unit * 4 : 0 };
}

export const levelCost = (st, level) => Math.ceil(st.cost * GROWTH ** (level - 1));
export const starsAt = (level) => STARS.filter((s) => level >= s).length;
export const maxLevel = (index) => STARS[Math.min(STARS.length - 1, 1 + Math.floor((index + 1) / 2))];
export const machinesAt = (level) => (level ? Math.min(MACHINES, 1 + starsAt(level)) : 0);

// Namen der Verbesserungen, je Laden der Reihe nach
export const UPGRADE_NAMES = {
    worker: ['Aushilfe', 'Praktikum', 'Cousin Paco', 'Stammkraft', 'Profigärtner'],
    guest:  ['Flyer', 'Neonschild', 'Mundpropaganda', 'Radiospot'],
    walk:   ['Turnschuhe', 'Rollschuhe'],
    speed:  ['Gute Schere'],
    profit: ['Frische Erde', 'Bio-Dünger', 'Hübsche Gläser'],
};

// ---------- Bewegung und Kundschaft ----------
export const WALK = 2.5;            // Kacheln pro Sekunde
export const GUEST_WALK = 2.6;
export const ORDER_TIME = 0.45;
export const ORDER_MAX = 3;

// ---------- Boost, VIP, Trinkgeld, Offline ----------
export const BOOST = { power: 2, time: 300, ready: 900 };    // 5 min an, 15 min nach Start wieder bereit
export const VIP = { every: [150, 240], stay: 25, seconds: 60, gemChance: 0.2 };
export const TIP = { every: 50, seconds: 5 };
export const OFFLINE = { min: 60, hours: 2, share: 0.5 };

// ---------- Tresor: dauerhaft, kostet Edelsteine ----------
export const VAULT = [
    { id: 'can',   name: 'Goldene Gießkanne', text: (n) => `Alle Erträge +${n * 20} %`, max: 10, cost: 4 },
    { id: 'pig',   name: 'Sparschwein',       text: (n) => `Startgeld in neuen Läden: Stufe ${n}`, max: 10, cost: 3 },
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
export const FEATURES = { vault: 1, gear: 2 };
