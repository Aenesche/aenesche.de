// Spielwerte - alles hier sind Startwerte zum Testen.
// Koordinaten: eigene Hälfte z > 0, gegnerische Hälfte z < 0, Mittelmauer bei z = 0.

export const MAP = {
  width: 84,            // m (x von -42 bis 42)
  halfDepth: 50,        // m pro Hälfte
  wallHeight: 6,
  wallThickness: 1.2,
  barrierZ: 0.8,        // Spieler kommen nicht näher an die Mitte
  riverZ: 48.5,         // Fluss am hinteren Rand jeder Hälfte
  riverWidth: 3.4,
  hill: { x: -14, z: 40, r: 9, h: 2.2 },
  buildMaxZ: 46.4,      // dahinter liegt der Fluss
  buildReach: 10,       // m, wie weit man bauen kann
  spawn: { x: 0, z: 42 },
};

export const PHASE = {
  prepSeconds: 300,     // Vorbereitungsphase
  startCoins: 3000,
  wallSinkSeconds: 3,
};

export const MATERIALS = {
  wood:  { name: 'Holz',  color: 0xa8743f, roughness: 0.85, metalness: 0.0 },
  stone: { name: 'Stein', color: 0xb8b2a6, roughness: 0.95, metalness: 0.0 },
  iron:  { name: 'Eisen', color: 0x8b95a0, roughness: 0.5, metalness: 0.3 },
  core:  { name: 'Kern',  color: 0x9a9084, roughness: 0.8,  metalness: 0.1 },
};

// HP-Bauten: HP = Preis. size = [Breite x, Höhe y, Tiefe z] in Metern.
// key = Taste (KeyboardEvent.code) und Beschriftung in der Hotbar.
// Treppen steigen in Blickrichtung an (bei 0° Richtung Mitte). Leitern sind kletterbar und blockieren nicht.
export const PIECES = [
  { id: 'wall_wood',    name: 'Holzwand',    material: 'wood',  shape: 'wall',   size: [2, 2, 0.25], price: 40,  key: 'Digit1', label: '1' },
  { id: 'wall_stone',   name: 'Steinwand',   material: 'stone', shape: 'wall',   size: [2, 2, 0.4],  price: 80,  key: 'Digit2', label: '2' },
  { id: 'wall_iron',    name: 'Eisenwand',   material: 'iron',  shape: 'wall',   size: [2, 2, 0.2],  price: 150, key: 'Digit3', label: '3' },
  { id: 'floor_wood',   name: 'Holzboden',   material: 'wood',  shape: 'floor',  size: [2, 0.2, 2],  price: 30,  key: 'Digit4', label: '4' },
  { id: 'floor_stone',  name: 'Steinboden',  material: 'stone', shape: 'floor',  size: [2, 0.3, 2],  price: 60,  key: 'Digit5', label: '5' },
  { id: 'stairs_wood',  name: 'Holztreppe',  material: 'wood',  shape: 'stairs', size: [2, 2, 2],    price: 50,  key: 'Digit6', label: '6', steps: 5 },
  { id: 'ladder_wood',  name: 'Leiter',      material: 'wood',  shape: 'ladder', size: [0.8, 2, 0.14], price: 15, key: 'Digit7', label: '7', climb: true },
  { id: 'pillar_wood',  name: 'Holzpfeiler', material: 'wood',  shape: 'pillar', size: [0.4, 2, 0.4], price: 15,  key: 'Digit8', label: '8' },
  { id: 'pillar_stone', name: 'Steinpfeiler',material: 'stone', shape: 'pillar', size: [0.6, 2, 0.6], price: 30,  key: 'Digit9', label: '9' },
  { id: 'roof_wood',    name: 'Holzdach',    material: 'wood',  shape: 'roof',   size: [2, 1, 2],    price: 40,  key: 'Digit0', label: '0' },
  { id: 'block_stone',  name: 'Steinblock',  material: 'stone', shape: 'block',  size: [1, 1, 1],    price: 40,  key: 'Minus',  label: 'ß' },
  { id: 'core',         name: 'Kerngebäude', material: 'core',  shape: 'core',   size: [4, 4, 4],    price: 0, hp: 1000, unique: true, key: 'KeyK', label: 'K' },
  { id: 'shop',         name: 'Shop',        material: 'wood',  shape: 'shop',   size: [3, 3, 2],    price: 50, hp: 150, unique: true, scoreless: true, custom: true, key: 'KeyL', label: 'L' },
];

export const pieceById = Object.fromEntries(PIECES.map(p => [p.id, p]));
export const pieceHp = def => def.hp ?? def.price;

export const BUILD = {
  grid: 0.5,
  rotStepDeg: 15,
};

// Werfen: Maustaste halten = mehr Kraft. Reichweite bei 45° = v² / g.
export const THROW = {
  stone: { name: 'Stein', minSpeed: 12, maxSpeed: 23.5, chargeTime: 1.2, damage: 5, radius: 0.16, color: 0x8f8b84 },
  apple: { name: 'Apfel', minSpeed: 9.5, maxSpeed: 19.8, chargeTime: 1.0, damage: 2, radius: 0.13, color: 0xc8312b },
  ball:  { name: 'Steinkugel', minSpeed: 6, maxSpeed: 13, chargeTime: 1.4, damage: 15, radius: 0.24, color: 0x6f6a62 },
  gravity: 9.81,
  cooldown: 0.35,
};

// Schaden x Multiplikator je nach Material des Ziels
export const DAMAGE_MULT = {
  stone: { wood: 1.0, stone: 0.7, iron: 0.4, core: 1.0 },
  apple: { wood: 1.0, stone: 0.7, iron: 0.4, core: 1.0 },
};

export const ECONOMY = {
  coinsPerDamage: 1,
  destroyBonus: 0.1,    // Bonus = 10 % der max. HP eines zerstörten Teils
};

export const RESOURCES = {
  wood:    { name: 'Holz',     mineTime: 0.9 },
  stone:   { name: 'Stein',    mineTime: 0.7 },
  iron:    { name: 'Eisen',    mineTime: 1.4 },
  sulfur:  { name: 'Schwefel', mineTime: 1.6 },
  apple:   { name: 'Apfel' },
};



export const APPLES = { perTree: 3, regrowSeconds: 120, appleTreeShare: 0.45 };

// Dummy-Basis des Gegners für den Test-Kampf.
// Koordinaten aus Sicht des Gegners (z = Abstand zur Mitte), werden auf z < 0 gespiegelt.
// rot = Drehung in Grad. Summe ca. 2500 Start-Coins + Kerngebäude.
export const DUMMY_BASE = [
  { id: 'core', x: 0, z: 30 },
  // Vordere Holzreihe
  ...[-7, -5, -3, -1, 1, 3, 5, 7].map(x => ({ id: 'wall_wood', x, z: 6 })),
  // Steinmauer mit Eisen-Aufsatz
  ...[-5, -3, -1, 1, 3, 5].map(x => ({ id: 'wall_stone', x, z: 12 })),
  { id: 'wall_iron', x: -1, z: 12, y: 2 },
  { id: 'wall_iron', x: 1, z: 12, y: 2 },
  // Ring um den Kern
  ...[-3, -1, 1, 3].map(x => ({ id: 'wall_stone', x, z: 26 })),
  ...[27, 29, 31, 33].map(z => ({ id: 'wall_wood', x: -4.25, z, rot: 90 })),
  ...[27, 29, 31, 33].map(z => ({ id: 'wall_wood', x: 4.25, z, rot: 90 })),
  ...[-3, -1, 1, 3].map(x => ({ id: 'wall_wood', x, z: 34 })),
  // Wachturm links
  { id: 'pillar_stone', x: -14.7, z: 19.3 }, { id: 'pillar_stone', x: -13.3, z: 19.3 },
  { id: 'pillar_stone', x: -14.7, z: 20.7 }, { id: 'pillar_stone', x: -13.3, z: 20.7 },
  { id: 'floor_stone', x: -14, z: 20, y: 2 },
  // Schuppen rechts hinten
  { id: 'wall_wood', x: 14, z: 36 }, { id: 'wall_wood', x: 14, z: 38 },
  { id: 'wall_wood', x: 12.875, z: 37, rot: 90 }, { id: 'wall_wood', x: 15.125, z: 37, rot: 90 },
  { id: 'roof_wood', x: 14, z: 37, y: 2, rot: 180 },
  // Steinblöcke
  { id: 'block_stone', x: -9, z: 16 }, { id: 'block_stone', x: 9, z: 16 },
  { id: 'block_stone', x: -20, z: 9 }, { id: 'block_stone', x: 20, z: 9 }, { id: 'block_stone', x: 0, z: 20 },
];

// ---------- Kampfphase: Werkzeuge, Waffen, Maschinen ----------

// ---------- Items & Inventar ----------
// max = höchstens so viele pro Slot. throw = kann man werfen, tool = Werkzeug (speed = Abbau-Faktor).
export const ITEMS = {
  stone:      { name: 'Stein',           max: 32, throw: 'stone' },
  wood:       { name: 'Holz',            max: 32 },
  iron:       { name: 'Eisen',           max: 32 },
  sulfur:     { name: 'Schwefel',        max: 32 },
  apple:      { name: 'Apfel',           max: 8,  throw: 'apple' },
  ball:       { name: 'Steinkugel',      max: 16, throw: 'ball' },
  bolt:       { name: 'Bolzen',          max: 32 },
  stone_axe:  { name: 'Steinaxt',        max: 1, tool: 'axe',  speed: 2 },
  stone_pick: { name: 'Steinspitzhacke', max: 1, tool: 'pick', speed: 2 },
  iron_axe:   { name: 'Eisenaxt',        max: 1, tool: 'axe',  speed: 3.5 },
  iron_pick:  { name: 'Eisenspitzhacke', max: 1, tool: 'pick', speed: 3.5 },
  crossbow:   { name: 'Armbrust',        max: 1, weapon: 'crossbow' },
  // Bausätze: werden im Inventar gecraftet und aus der Hotbar platziert
  catapult:   { name: 'Katapult',        max: 1,  place: 'catapult' },
  miner:      { name: 'Stein-Miner',     max: 1,  place: 'miner' },
  belt:       { name: 'Laufband',        max: 32, place: 'belt' },
  compactor:  { name: 'Compactor',       max: 1,  place: 'compactor' },
  windmill:   { name: 'Windrad',         max: 1,  place: 'windmill' },
  waterwheel: { name: 'Wasserrad',       max: 1,  place: 'waterwheel' },
};
// 0-4 = Hotbar, 5-14 = Rucksack
export const INVENTORY = { slots: 15, hotbar: 5, pickupDist: 1.4, magnetDist: 2.6 };
export const START_ITEMS = [{ type: 'stone', count: 20 }];
export const toolFor = type => (type === 'wood' ? 'axe' : 'pick');

// Spielbauten (nur in der Kampfphase, kosten Material). Front = lokale -z-Richtung (Ausgang).
export const MACHINES = [
  { id: 'catapult',   name: 'Katapult',   machine: true, material: 'wood',  shape: 'catapult',   size: [2.4, 2.4, 2.4], hp: 120, cost: { wood: 12, iron: 4 },
    range: [25, 100], reload: 4, angleDeg: 50, ammoCap: 20, operateDist: 3.2 },
  { id: 'miner',      name: 'Stein-Miner', machine: true, material: 'iron', shape: 'miner',      size: [1.6, 2.2, 1.6], hp: 80,  cost: { wood: 4, stone: 4, iron: 4 },
    rate: 3, nodeDist: 3.5, bufferCap: 20, needsPower: true },
  { id: 'belt',       name: 'Laufband',   machine: true, material: 'iron',  shape: 'belt',       size: [1, 0.3, 1],     hp: 20,  cost: { wood: 1, stone: 1 },
    speed: 1.3 },
  { id: 'compactor',  name: 'Compactor',  machine: true, material: 'stone', shape: 'compactor',  size: [1.6, 1.9, 1.6], hp: 100, cost: { stone: 6, iron: 4 },
    rate: 2.5, stonesPerBall: 3, bufferCap: 12, needsPower: true },
  { id: 'windmill',   name: 'Windrad',    machine: true, material: 'wood',  shape: 'windmill',   size: [1.4, 6, 1.4],   hp: 60,  cost: { wood: 8, iron: 2 },
    power: 5.5 },
  { id: 'waterwheel', name: 'Wasserrad',  machine: true, material: 'wood',  shape: 'waterwheel', size: [2.4, 2.6, 1.0], hp: 60,  cost: { wood: 6 },
    power: 5.5, inRiver: true },
];
export const machineById = Object.fromEntries(MACHINES.map(m => [m.id, m]));

// Shop (Gebäude, mit F öffnen): Kaufen mit Münzen. Baupläne schalten das Rezept im Inventar frei.
export const SHOP = [
  { group: 'Werkzeuge', name: 'Steinaxt',        price: 25,  give: { item: 'stone_axe' },  info: 'Holz 2x schneller' },
  { group: 'Werkzeuge', name: 'Steinspitzhacke', price: 25,  give: { item: 'stone_pick' }, info: 'Stein, Eisen, Schwefel 2x schneller' },
  { group: 'Werkzeuge', name: 'Eisenaxt',        price: 90,  give: { item: 'iron_axe' },   info: 'Holz 3,5x schneller' },
  { group: 'Werkzeuge', name: 'Eisenspitzhacke', price: 90,  give: { item: 'iron_pick' },  info: 'Stein, Eisen, Schwefel 3,5x schneller' },
  { group: 'Baupläne',  name: 'Katapult',        price: 120, give: { plan: 'catapult' },   info: 'zielt selbst, 25-100 m' },
  { group: 'Baupläne',  name: 'Stein-Miner',     price: 100, give: { plan: 'miner' },      info: 'baut neben Fels/Erz ab' },
  { group: 'Baupläne',  name: 'Laufband',        price: 30,  give: { plan: 'belt' },       info: 'transportiert Items' },
  { group: 'Baupläne',  name: 'Compactor',       price: 80,  give: { plan: 'compactor' },  info: '3 Steine = 1 Steinkugel' },
  { group: 'Baupläne',  name: 'Windrad',         price: 60,  give: { plan: 'windmill' },   info: 'Strom im Umkreis 5,5 m' },
  { group: 'Baupläne',  name: 'Wasserrad',       price: 40,  give: { plan: 'waterwheel' }, info: 'Strom, nur im Fluss' },
];
// Rezepte im Inventar (E). plan = braucht den Bauplan aus dem Shop. Kosten kommen aus dem Inventar.
export const CRAFT = [
  { name: 'Armbrust',      cost: { wood: 4, iron: 3 }, give: { item: 'crossbow', count: 1 } },
  { name: '5 Bolzen',      cost: { wood: 2, iron: 1 }, give: { item: 'bolt', count: 5 } },
  { name: 'Katapult',      plan: 'catapult',   cost: { wood: 12, iron: 4 },          give: { item: 'catapult', count: 1 } },
  { name: 'Stein-Miner',   plan: 'miner',      cost: { wood: 4, stone: 4, iron: 4 }, give: { item: 'miner', count: 1 } },
  { name: '4 Laufbänder',  plan: 'belt',       cost: { wood: 4, stone: 4 },          give: { item: 'belt', count: 4 } },
  { name: 'Compactor',     plan: 'compactor',  cost: { stone: 6, iron: 4 },          give: { item: 'compactor', count: 1 } },
  { name: 'Windrad',       plan: 'windmill',   cost: { wood: 8, iron: 2 },           give: { item: 'windmill', count: 1 } },
  { name: 'Wasserrad',     plan: 'waterwheel', cost: { wood: 6 },                    give: { item: 'waterwheel', count: 1 } },
];

export const CROSSBOW = { speed: 55, damage: 8, reload: 1.1, radius: 0.05 };

// Katapult-Munition: Steinkugel (aus dem Compactor) oder 2 lose Steine
export const CATAPULT_AMMO = {
  ball:  { use: 1, damage: 30, projectile: 'ball' },
  stone: { use: 2, damage: 14, projectile: 'rubble' },
};

// Zusätzliche Projektile (Schaden kommt vom Abschuss)
export const PROJECTILES = {
  bolt:   { radius: 0.05, color: 0x7a5a38 },
  ball:   { radius: 0.24, color: 0x6f6a62 },
  rubble: { radius: 0.2,  color: 0x8f8b84 },
};
DAMAGE_MULT.bolt   = { wood: 1.2, stone: 0.3, iron: 0.2, core: 0.8 };
DAMAGE_MULT.ball   = { wood: 1.0, stone: 0.7, iron: 0.4, core: 1.0 };
DAMAGE_MULT.ball   = { wood: 1.0, stone: 0.7, iron: 0.4, core: 1.0 };
DAMAGE_MULT.rubble = { wood: 1.0, stone: 0.7, iron: 0.4, core: 1.0 };

// Test-Taste G: Münzen + Material (fällt vor die Füße) zum schnellen Ausprobieren (nur Prototyp)
export const CHEAT = { coins: 500, items: { wood: 32, stone: 32, iron: 32 } };
