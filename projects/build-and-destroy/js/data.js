// Spielwerte - alles hier sind Startwerte zum Testen.
// Koordinaten: eigene Hälfte z > 0, gegnerische Hälfte z < 0, Mittelmauer bei z = 0.

export const MAP = {
  width: 84,            // m (x von -42 bis 42)
  halfDepth: 50,        // m pro Hälfte
  wallHeight: 6,
  wallThickness: 1.2,
  barrierZ: 0.8,        // Spieler kommen nicht näher an die Mitte
  buildReach: 10,       // m, wie weit man bauen kann
  spawn: { x: 0, z: 42 },
  // Rest kommt aus der gewählten Karte (applyMap)
};

// ---------- Karten ----------
// sym: wie die Gegnerhälfte entsteht. 'mirror' = an der Mitte gespiegelt (z -> -z),
// 'rotate' = um die Mitte gedreht (x -> -x, z -> -z); so sieht ein schräger Fluss auf beiden Seiten gleich aus.
// river.kind 'back' = je ein Fluss am hinteren Rand (z = ±river.z), 'line' = eine Gerade durch die Mitte (Richtung dx, dz).
// coreZone: Rechteck auf der eigenen Hälfte, in dem das Kerngebäude stehen darf.
const deg = a => [Math.cos(a * Math.PI / 180), Math.sin(a * Math.PI / 180)];
export const MAPS = {
  meadow: {
    id: 'meadow', name: 'Wiesental', sym: 'mirror',
    river: { kind: 'back', z: 48.5, width: 3.4 },
    buildMaxZ: 46.4,
    hills: [{ x: -14, z: 40, r: 9, h: 2.2 }],
    coreZone: { x0: -18, x1: 18, z0: 1, z1: 32 },
    cane: [[-28, 45.5]],
    palette: {
      sky: [0x4f86c6, 0xbcd6ea, 0xe8dcc4], fog: 0xbcd6ea, hemi: [0xcfe3ff, 0x5a4a35], sun: 0xfff1dc,
      grass: [0x5f8f3e, 0x87a64a], dirt: 0x8a7354, sand: 0xc2ad84, gravel: 0x9a9286, rock: 0x8b8780, water: 0x3b7ea8,
      leafHue: [0.24, 0.06], grassHue: [0.2, 0.08], stone: 0x9a958c,
    },
  },
  delta: {
    id: 'delta', name: 'Herbstdelta', sym: 'rotate',
    river: { kind: 'line', dir: deg(34), width: 4 },
    buildMaxZ: 49,
    hills: [{ x: 2, z: 30, r: 8, h: 2 }, { x: -30, z: 46, r: 7, h: 1.6 }],
    coreZone: { x0: -20, x1: 10, z0: 1, z1: 30 },
    cane: [[19.8, 17.2]],
    palette: {
      sky: [0x6b80b6, 0xe6cfb0, 0xf0d9b8], fog: 0xe2c9a8, hemi: [0xffe6c8, 0x6a4a30], sun: 0xffdcae,
      grass: [0x7c853c, 0x9c9548], dirt: 0x8e5f3e, sand: 0xd2b07a, gravel: 0xa38c76, rock: 0xa1846c, water: 0x3e8c8f,
      leafHue: [0.04, 0.09], grassHue: [0.13, 0.06], stone: 0xa88f7a,
    },
  },
};
export const MAP_LIST = Object.values(MAPS);
export function applyMap(id) {
  const m = MAPS[id] || MAPS.meadow;
  Object.assign(MAP, m, { riverZ: m.river.kind === 'back' ? m.river.z : null, riverWidth: m.river.width });
  return MAP;
}
applyMap('meadow');
// Gegenstück auf der anderen Hälfte (je nach Symmetrie der Karte)
export const otherSide = (x, z) => (MAP.sym === 'rotate' ? [-x, -z] : [x, -z]);
// Abstand zum Fluss (Mitte des Wassers)
export function riverDist(x, z) {
  const r = MAP.river;
  if (r.kind === 'back') return Math.abs(Math.abs(z) - r.z);
  return Math.abs(x * r.dir[1] - z * r.dir[0]);
}

// Einstellungen beim Start eines Matches (Solo und online). Der Host legt sie fest.
export const MATCH_OPTIONS = {
  prep:   { label: 'Vorbereitung', def: 300,  opts: [[180, '3 Min'], [300, '5 Min'], [480, '8 Min']] },
  battle: { label: 'Kampfzeit',    def: 1800, opts: [[900, '15 Min'], [1800, '30 Min'], [2700, '45 Min'], [3600, '60 Min'], [0, 'ohne Limit']] },
  coins:  { label: 'Start-Coins',  def: 3000, opts: [[2000, '2000'], [3000, '3000'], [5000, '5000']] },
  start:  { label: 'Startmaterial', def: 'little', opts: [['none', 'Nichts'], ['little', 'Wenig'], ['medium', 'Mittel'], ['lots', 'Viel']] },
  map:    { label: 'Karte', def: 'meadow', opts: [['meadow', 'Wiesental'], ['delta', 'Herbstdelta']] },
  diff:   { label: 'Schwierigkeit', def: 'normal', opts: [['easy', 'Leicht'], ['normal', 'Normal'], ['hard', 'Schwer']] },
  rounds: { label: 'Runden', def: 15, opts: [[10, '10'], [15, '15'], [25, '25']] },
};

// Spielmodi. vs = zwei Teams gegeneinander (Mittelmauer), coop = alle in einem Team gegen Wellen (Tower-Defense).
// options: welche Einstellungen der Host wählen kann. local = nur offline (Übung).
export const MODES = {
  duel:     { id: 'duel',     name: '1v1',           vs: true,  min: 2, max: 2, perTeam: 1, options: ['map', 'prep', 'battle', 'coins', 'start'] },
  teams:    { id: 'teams',    name: '2v2',           vs: true,  min: 2, max: 4, perTeam: 2, options: ['map', 'prep', 'battle', 'coins', 'start'] },
  td_path:  { id: 'td_path',  name: 'TD Klassisch',  coop: true, min: 1, max: 4, options: ['map', 'diff', 'rounds', 'start'],
    info: 'Gegner laufen einen festen Weg entlang. Jeder, der durchkommt, kostet Leben.' },
  td_siege: { id: 'td_siege', name: 'TD Belagerung', coop: true, min: 1, max: 4, options: ['map', 'diff', 'rounds', 'start'],
    info: 'Eure Basis steht in der Mitte, Gegner kommen von allen Seiten und greifen alles an, was im Weg steht.' },
  practice: { id: 'practice', name: 'Übung',         vs: true,  local: true, min: 1, max: 1, options: ['map', 'prep', 'battle', 'coins', 'start'],
    info: 'Allein gegen eine Dummy-Basis, zum Ausprobieren.' },
};
// Startmaterial: kommt zu Beginn der Kampfphase ins Inventar (Rest fällt vor die Füße), dazu Münzen
export const START_KITS = {
  none:   { items: {}, coins: 0 },
  little: { items: { wood: 12, stone: 32 }, coins: 0 },
  medium: { items: { wood: 32, stone: 48, iron: 10 }, coins: 100 },
  lots:   { items: { wood: 64, stone: 64, iron: 32, sulfur: 8 }, coins: 300 },
};
export const defaultSettings = () => Object.fromEntries(Object.entries(MATCH_OPTIONS).map(([k, o]) => [k, o.def]));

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
  { id: 'core',         name: 'Kerngebäude', material: 'core',  shape: 'core',   size: [4, 4, 4],    price: 0, hp: 1000, unique: true, key: 'Digit1', label: '1' },
  { id: 'shop',         name: 'Shop',        material: 'wood',  shape: 'shop',   size: [3, 3, 2],    price: 50, hp: 150, unique: true, scoreless: true, custom: true, key: 'Digit2', label: '2' },
  { id: 'wall_wood',    name: 'Holzwand',    material: 'wood',  shape: 'wall',   size: [2, 2, 0.25], price: 40,  key: 'Digit3', label: '3' },
  { id: 'wall_stone',   name: 'Steinwand',   material: 'stone', shape: 'wall',   size: [2, 2, 0.4],  price: 80,  key: 'Digit4', label: '4' },
  { id: 'wall_iron',    name: 'Eisenwand',   material: 'iron',  shape: 'wall',   size: [2, 2, 0.2],  price: 150, key: 'Digit5', label: '5' },
  { id: 'floor_wood',   name: 'Holzboden',   material: 'wood',  shape: 'floor',  size: [2, 0.2, 2],  price: 30,  key: 'Digit6', label: '6' },
  { id: 'floor_stone',  name: 'Steinboden',  material: 'stone', shape: 'floor',  size: [2, 0.3, 2],  price: 60,  key: 'Digit7', label: '7' },
  { id: 'stairs_wood',  name: 'Holztreppe',  material: 'wood',  shape: 'stairs', size: [2, 2, 2],    price: 50,  key: 'Digit8', label: '8', steps: 5 },
  { id: 'ladder_wood',  name: 'Leiter',      material: 'wood',  shape: 'ladder', size: [0.8, 2, 0.14], price: 15, key: 'Digit9', label: '9', climb: true },
  { id: 'roof_wood',    name: 'Holzdach',    material: 'wood',  shape: 'roof',   size: [2, 1, 2],    price: 40,  key: 'Digit0', label: '0' },
  { id: 'pillar_wood',  name: 'Holzpfeiler', material: 'wood',  shape: 'pillar', size: [0.4, 2, 0.4], price: 15,  key: 'Minus', label: 'ß' },
  { id: 'pillar_stone', name: 'Steinpfeiler',material: 'stone', shape: 'pillar', size: [0.6, 2, 0.6], price: 30,  key: 'KeyK', label: 'K' },
  { id: 'block_stone',  name: 'Steinblock',  material: 'stone', shape: 'block',  size: [1, 1, 1],    price: 40,  key: 'KeyL', label: 'L' },
];

// Abwehr-Bauten: im Kampf im Inventar (E, Abschnitt Rüstung) herstellen und aus der Hotbar bauen.
// Gegen Spam: jedes weitere kostet mehr (siehe DEFENSE_SCALE), sie zählen nicht zur HP-Wertung
// und Treffer darauf bringen dem Gegner Münzen.
export const DEFENSES = [
  { id: 'def_palisade', name: 'Palisade',   material: 'wood',  shape: 'palisade', size: [2, 2.6, 0.45], hp: 160, defense: true, scoreless: true },
  { id: 'def_stone',    name: 'Steinwall',  material: 'stone', shape: 'wall',     size: [2, 2.4, 0.8],  hp: 320, defense: true, scoreless: true },
  { id: 'def_iron',     name: 'Eisenschild', material: 'iron', shape: 'wall',     size: [2, 2.2, 0.25], hp: 420, defense: true, scoreless: true },
  // Sieht für den Gegner aus wie ein Kerngebäude (Name, HP-Anzeige, Zielwahl "meiste HP"), hält aber kaum etwas aus
  { id: 'decoy',        name: 'Kern-Attrappe', material: 'wood', look: 'core', shape: 'core', size: [4, 4, 4], hp: 60, defense: true, scoreless: true,
    decoy: { name: 'Kerngebäude', hp: 1000 } },
];
export const DEFENSE_SCALE = 0.5;   // jedes Abwehr-Teil, das schon steht oder bereitliegt, macht das nächste 50 % teurer

export const pieceById = Object.fromEntries([...PIECES, ...DEFENSES].map(p => [p.id, p]));
export const pieceHp = def => def.hp ?? def.price;

export const BUILD = {
  grid: 0.5,
  rotStepDeg: 15,
};

// Werfen: Maustaste halten = mehr Kraft. Reichweite bei 45° = v² / g.
export const THROW = {
  stone: { name: 'Stein', minSpeed: 12, maxSpeed: 23.5, chargeTime: 1.2, damage: 3, radius: 0.16, color: 0x8f8b84 },
  apple: { name: 'Apfel', minSpeed: 9.5, maxSpeed: 19.8, chargeTime: 1.0, damage: 2, radius: 0.13, color: 0xc8312b },
  ball:  { name: 'Steinkugel', minSpeed: 6, maxSpeed: 13, chargeTime: 1.4, damage: 15, radius: 0.24, color: 0x6f6a62 },
  gravity: 9.81,
  cooldown: 0.55,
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
  iron:    { name: 'Eisenerz', mineTime: 1.4 },
  sulfur:  { name: 'Schwefel', mineTime: 1.6 },
  apple:   { name: 'Apfel' },
};
// Abbauen ohne passendes Werkzeug (mit der Hand) dauert so viel länger: Zeit / hand
export const MINING = { hand: 0.4 };



// Welches Item ein Rohstoff-Vorkommen liefert (Hand und Maschinen)
export const NODE_ITEM = { wood: 'wood', stone: 'stone', iron: 'iron_ore', sulfur: 'sulfur' };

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
// max = höchstens so viele pro Slot. throw = kann man werfen, tool = Werkzeug (speed = Abbau-Faktor), place = Bausatz.
export const ITEMS = {
  stone:      { name: 'Stein',           max: 32, throw: 'stone' },
  wood:       { name: 'Holz',            max: 32 },
  iron_ore:   { name: 'Eisenerz',        max: 32 },
  iron:       { name: 'Eisen',           max: 32 },
  sulfur:     { name: 'Schwefel',        max: 32 },
  apple:      { name: 'Apfel',           max: 8,  throw: 'apple' },
  ball:       { name: 'Steinkugel',      max: 16, throw: 'ball' },
  tnt:        { name: 'TNT',             max: 8,  throw: 'tnt' },
  bomb:       { name: 'Sprengkugel',     max: 8 },
  applepie:   { name: 'Apfelkuchen',     max: 8,  throw: 'applepie' },
  bolt:       { name: 'Bolzen',          max: 32 },
  gold:       { name: 'Gold',            max: 32 },
  sugarcane:  { name: 'Zuckerrohr',      max: 32 },
  paper:      { name: 'Papier',          max: 32 },
  balloon:    { name: 'Ballon',          max: 4 },
  smoke:      { name: 'Rauchbombe',      max: 8,  throw: 'smoke' },
  kite:       { name: 'Späher-Drache',   max: 4 },
  telescope:  { name: 'Fernrohr',        max: 1 },
  repair:     { name: 'Goldkitt',        max: 8 },
  decoy:      { name: 'Kern-Attrappe',   max: 2,  place: 'decoy' },
  stone_axe:  { name: 'Steinaxt',        max: 1, tool: 'axe',  speed: 2 },
  stone_pick: { name: 'Steinspitzhacke', max: 1, tool: 'pick', speed: 2 },
  iron_axe:   { name: 'Eisenaxt',        max: 1, tool: 'axe',  speed: 3.5 },
  iron_pick:  { name: 'Eisenspitzhacke', max: 1, tool: 'pick', speed: 3.5 },
  crossbow:   { name: 'Armbrust',        max: 1, weapon: 'crossbow' },
  // Bausätze: werden im Inventar gecraftet und aus der Hotbar platziert
  shaft:      { name: 'Welle',           max: 64, place: 'shaft' },
  gearbox:    { name: 'Getriebebox',     max: 8,  place: 'gearbox' },
  windmill:   { name: 'Windrad',         max: 1,  place: 'windmill' },
  waterwheel: { name: 'Wasserrad',       max: 1,  place: 'waterwheel' },
  miner:      { name: 'Miner',           max: 1,  place: 'miner' },
  lumberjack: { name: 'Holzfäller',      max: 1,  place: 'lumberjack' },
  furnace:    { name: 'Schmelzofen',     max: 1,  place: 'furnace' },
  compactor:  { name: 'Compactor',       max: 1,  place: 'compactor' },
  tntmixer:   { name: 'TNT-Mischer',     max: 1,  place: 'tntmixer' },
  combiner:   { name: 'Kombinierer',     max: 1,  place: 'combiner' },
  belt:       { name: 'Laufband',        max: 32, place: 'belt' },
  ramp_up:    { name: 'Steigband',       max: 16, place: 'ramp_up' },
  ramp_down:  { name: 'Gefälleband',     max: 16, place: 'ramp_down' },
  splitter:   { name: 'Splitter',        max: 8,  place: 'splitter' },
  sieve:      { name: 'Goldsieb',        max: 1,  place: 'sieve' },
  def_palisade: { name: 'Palisade',      max: 4,  place: 'def_palisade' },
  def_stone:  { name: 'Steinwall',       max: 4,  place: 'def_stone' },
  def_iron:   { name: 'Eisenschild',     max: 4,  place: 'def_iron' },
  chest:      { name: 'Kiste',           max: 4,  place: 'chest' },
  catapult:   { name: 'Katapult',        max: 1,  place: 'catapult' },
  ballista:   { name: 'Ballista',        max: 1,  place: 'ballista' },
  trebuchet:  { name: 'Trebuchet',       max: 1,  place: 'trebuchet' },
};
// 0-4 = Hotbar, 5-14 = Rucksack
export const INVENTORY = { slots: 15, hotbar: 5, pickupDist: 1.4, magnetDist: 2.6 };
export const START_ITEMS = [];   // Startmaterial kommt über START_KITS (Einstellung im Menü)
export const toolFor = type => (type === 'wood' ? 'axe' : 'pick');

// ---------- Mechanik ----------
// Kraftquellen liefern Kraft (bei Tempo 1). Jede Maschine braucht Kraft = stress x Tempo.
// Braucht ein Netz mehr Kraft als da ist, bleibt das ganze Netz stehen.
export const MECH = {
  gearRatios: [0.5, 1, 1.5, 2, 3],
  connectDist: 0.2,         // so dicht müssen Teile beieinander sein, damit sie verbunden sind
  snapDist: 0.6,            // beim Bauen rasten Maschinen bündig an Nachbarteile, wenn sie so nah sind
};

// ---------- Spielbauten ----------
// Front = lokale -z-Richtung (Ausgang). kind bestimmt das Verhalten.
// Waffen: ammo = erlaubte Munition (use = Stück pro Schuss), aim 'arc' (Bogen) oder 'flat' (flach, feste Geschwindigkeit).
export const MACHINES = [
  // Kraft & Übertragung
  { id: 'windmill',   name: 'Windrad',     kind: 'source',  mech: 'source', capacity: 4,  material: 'wood',  shape: 'windmill',   size: [1.4, 6, 1.4],   hp: 60 },
  { id: 'waterwheel', name: 'Wasserrad',   kind: 'source',  mech: 'source', capacity: 10, material: 'wood',  shape: 'waterwheel', size: [2.4, 2.6, 1.0], hp: 60, inRiver: true },
  { id: 'shaft',      name: 'Welle',       kind: 'shaft',   mech: 'shaft',  material: 'wood',  shape: 'shaft',   size: [0.5, 0.8, 1],   hp: 15, riverOk: true },
  { id: 'gearbox',    name: 'Getriebebox', kind: 'gearbox', mech: 'gearbox', material: 'iron', shape: 'gearbox', size: [1, 1, 1],       hp: 40, riverOk: true },
  // Gold: im Fluss sieben. Mit Kraft automatisch, sonst F halten (manuell). time = Sekunden pro Nugget bei Tempo 1
  { id: 'sieve',      name: 'Goldsieb',    kind: 'sieve', mech: 'consumer', stress: 3, material: 'wood', shape: 'sieve',  size: [1.6, 1.6, 1.6], hp: 60, inRiver: true, time: 16, operateDist: 2.6 },
  // Abbau
  { id: 'miner',      name: 'Miner',       kind: 'miner', mech: 'consumer', stress: 4, material: 'iron', shape: 'miner',      size: [1.6, 2.2, 1.6], hp: 80, nodes: ['stone', 'iron', 'sulfur'], time: 3, nodeDist: 3.5 },
  { id: 'lumberjack', name: 'Holzfäller',  kind: 'miner', mech: 'consumer', stress: 3, material: 'wood', shape: 'lumberjack', size: [1.6, 2.0, 1.6], hp: 70, nodes: ['wood'], time: 3, nodeDist: 3.5 },
  // Verarbeitung: in = Zutaten pro Durchgang, out = Ergebnis
  { id: 'furnace',    name: 'Schmelzofen', kind: 'processor', mech: 'consumer', stress: 3, material: 'stone', shape: 'furnace',   size: [1.6, 2.0, 1.6], hp: 90, cap: 16, operateDist: 2.6, manualRate: 0.3, manualText: 'pusten',
    recipes: [{ in: { iron_ore: 1 }, out: 'iron', time: 3 }, { in: { sugarcane: 1 }, out: 'paper', time: 4 }] },
  { id: 'compactor',  name: 'Compactor',   kind: 'processor', mech: 'consumer', stress: 3, material: 'stone', shape: 'compactor', size: [1.6, 1.9, 1.6], hp: 100, recipe: { in: { stone: 3 }, out: 'ball', time: 2.5 }, cap: 16 },
  { id: 'tntmixer',   name: 'TNT-Mischer', kind: 'processor', mech: 'consumer', stress: 3, material: 'iron',  shape: 'tntmixer',  size: [1.6, 1.8, 1.6], hp: 70, recipe: { in: { sulfur: 2, wood: 1 }, out: 'tnt', time: 4 }, cap: 16 },
  { id: 'combiner',   name: 'Kombinierer', kind: 'processor', mech: 'consumer', stress: 3, material: 'iron',  shape: 'combiner',  size: [1.6, 1.8, 1.6], hp: 80, cap: 8,
    recipes: [{ in: { ball: 1, tnt: 1 }, out: 'bomb', time: 3 }, { in: { apple: 1, tnt: 1 }, out: 'applepie', time: 3 }] },
  // Transport & Lager (Laufbänder laufen ohne Kraft). inH/outH = Höhe von Eingang (hinten) / Ausgang (vorne) über dem Fuß.
  // speed = Anteil der Bandlänge pro Sekunde, gap = Mindestabstand der Items (Anteil der Länge)
  { id: 'belt',       name: 'Laufband',    kind: 'belt',  material: 'iron', shape: 'belt',  size: [1, 0.3, 1],     hp: 20, speed: 1.3, gap: 0.5, inH: 0, outH: 0 },
  { id: 'ramp_up',    name: 'Steigband',   kind: 'belt',  material: 'iron', shape: 'ramp',  size: [1, 1.3, 2],     hp: 25, speed: 0.6, gap: 0.25, inH: 0, outH: 1 },
  { id: 'ramp_down',  name: 'Gefälleband', kind: 'belt',  material: 'iron', shape: 'ramp',  size: [1, 1.3, 2],     hp: 25, speed: 0.7, gap: 0.25, inH: 1, outH: 0 },
  { id: 'splitter',   name: 'Splitter',    kind: 'belt',  material: 'iron', shape: 'splitter', size: [1, 0.5, 1],  hp: 25, speed: 1.3, gap: 0.5, inH: 0, outH: 0, split: true },
  { id: 'chest',      name: 'Kiste',       kind: 'chest', material: 'wood', shape: 'chest', size: [1, 0.9, 1],     hp: 40, slots: 20 },
  // Waffen: laufen mit Kraft oder solange ein Spieler F hält
  { id: 'catapult',   name: 'Katapult',    kind: 'weapon', mech: 'consumer', stress: 4, material: 'wood', shape: 'catapult',  size: [2.4, 2.4, 2.4], hp: 120,
    range: [25, 100], reload: 4, aim: 'arc', angleDeg: 50, ammoCap: 20, operateDist: 3.2, launchY: 2.8,
    ammo: { applepie: { use: 1, damage: 20, projectile: 'applepie' }, bomb: { use: 1, damage: 30, projectile: 'bomb' }, ball: { use: 1, damage: 30, projectile: 'ball' }, stone: { use: 2, damage: 14, projectile: 'rubble' } } },
  { id: 'ballista',   name: 'Ballista',    kind: 'weapon', mech: 'consumer', stress: 3, material: 'wood', shape: 'ballista',  size: [1.8, 1.6, 2.2], hp: 90,
    range: [8, 90], reload: 2.5, aim: 'flat', speed: 42, ammoCap: 24, operateDist: 3, launchY: 1.3,
    ammo: { bolt: { use: 1, damage: 35, projectile: 'bigbolt' } } },
  { id: 'trebuchet',  name: 'Trebuchet',   kind: 'weapon', mech: 'consumer', stress: 6, material: 'wood', shape: 'trebuchet', size: [3, 6, 3],       hp: 160,
    range: [50, 140], reload: 8, aim: 'arc', angleDeg: 45, ammoCap: 12, operateDist: 3.8, launchY: 6,
    ammo: { applepie: { use: 1, damage: 40, projectile: 'applepie' }, bomb: { use: 1, damage: 70, projectile: 'bomb' }, ball: { use: 1, damage: 60, projectile: 'ball' } } },
];
for (const m of MACHINES) { m.machine = true; if (m.recipe) m.recipes = [m.recipe]; }
export const machineById = Object.fromEntries(MACHINES.map(m => [m.id, m]));

// Shop (Gebäude, mit F öffnen): Werkzeuge und Maschinen kaufen mit Münzen (Preise sind Platzhalter)
export const SHOP = [
  { group: 'Werkzeuge', name: 'Steinaxt',        price: 25,  give: { item: 'stone_axe' },  info: 'Holz 2x schneller' },
  { group: 'Werkzeuge', name: 'Steinspitzhacke', price: 25,  give: { item: 'stone_pick' }, info: 'Stein, Erz, Schwefel 2x schneller' },
  { group: 'Werkzeuge', name: 'Eisenaxt',        price: 90,  give: { item: 'iron_axe' },   info: 'Holz 3,5x schneller' },
  { group: 'Werkzeuge', name: 'Eisenspitzhacke', price: 90,  give: { item: 'iron_pick' },  info: 'Stein, Erz, Schwefel 3,5x schneller' },
  { group: 'Kraft',     name: 'Windrad',         price: 40,  give: { item: 'windmill' },   info: 'liefert 4 Kraft' },
  { group: 'Kraft',     name: 'Wasserrad',       price: 90,  give: { item: 'waterwheel' }, info: 'liefert 10 Kraft, nur im Fluss' },
  { group: 'Kraft',     name: '4 Wellen',        price: 20,  give: { item: 'shaft', count: 4 }, info: 'übertragen Kraft' },
  { group: 'Kraft',     name: 'Getriebebox',     price: 40,  give: { item: 'gearbox' },    info: 'Tempo 0,5-3x (F)' },
  { group: 'Maschinen', name: 'Miner',           price: 100, give: { item: 'miner' },      info: 'neben Fels, Erz oder Schwefel · 4 Kraft' },
  { group: 'Maschinen', name: 'Holzfäller',      price: 80,  give: { item: 'lumberjack' }, info: 'neben einem Baum · 3 Kraft' },
  { group: 'Maschinen', name: 'Schmelzofen',     price: 50,  give: { item: 'furnace' },    info: 'Eisenerz zu Eisen, Zuckerrohr zu Papier · 3 Kraft' },
  { group: 'Maschinen', name: 'Compactor',       price: 80,  give: { item: 'compactor' },  info: '3 Steine = 1 Steinkugel · 3 Kraft' },
  { group: 'Maschinen', name: 'TNT-Mischer',     price: 120, give: { item: 'tntmixer' },   info: '2 Schwefel + 1 Holz = TNT · 3 Kraft' },
  { group: 'Maschinen', name: 'Kombinierer',     price: 100, give: { item: 'combiner' },   info: 'Steinkugel + TNT = Sprengkugel · Apfel + TNT = Apfelkuchen · 3 Kraft' },
  { group: 'Kraft',     name: 'Goldsieb',        price: 120, priceStep: 40, give: { item: 'sieve' },      info: 'im Fluss · F halten oder 3 Kraft · Gold im Shop verkaufen' },
  { group: 'Logistik',  name: '4 Laufbänder',    price: 30,  give: { item: 'belt', count: 4 }, info: 'laufen ohne Kraft' },
  { group: 'Logistik',  name: '2 Steigbänder',   price: 30,  give: { item: 'ramp_up', count: 2 }, info: '1 m hoch, zum Überbrücken' },
  { group: 'Logistik',  name: '2 Gefällebänder', price: 30,  give: { item: 'ramp_down', count: 2 }, info: '1 m runter' },
  { group: 'Logistik',  name: 'Splitter',        price: 35,  give: { item: 'splitter' },   info: 'verteilt reihum nach vorne, links, rechts' },
  { group: 'Logistik',  name: 'Kiste',           price: 25,  give: { item: 'chest' },      info: '20 Slots, Bänder rein und raus' },
];
// Verkaufen im Shop: Münzen pro Stück. Gold verliert 1 pro Goldsieb, das irgendwo steht (beide Spieler), mindestens minGold
export const SELL = { gold: 15 };
export const GOLD = { perSieve: 1, min: 2 };
// Zuckerrohr (hinten links am Fluss): F halten erntet, wächst nach
// Am Anfang steht nur ein Büschel pro Seite; Zuckerrohr in der Hand + Linksklick am Flussufer pflanzt ein neues
export const CANE = { harvestSeconds: 2.5, yield: 3, regrowSeconds: 90, bank: [0.2, 3.4], minGap: 1.5 };   // bank = Abstand zum Wasserrand
// Rauchbombe: Wolke, in der Maschinen weder zielen noch getroffen werden können
export const SMOKE = { radius: 6, seconds: 20 };
// Späher-Drache: fliegt hoch über die gegnerische Hälfte und schickt ein Foto von oben
export const KITE = { hp: 10, speed: 12, height: 22, photoZ: -22, maxDist: 110, photoHeight: 46 };
// Goldkitt: repariert ein eigenes Bauteil
export const REPAIR = { hp: 120, reach: 5 };
// Ballon: bis 16 Items, fliegt gerade los, schwebt am Ziel (20 HP, nur von Hand abschießbar) oder wirft automatisch ab
export const BALLOON = { slots: 16, hp: 20, speed: 5, height: 12, dist: [15, 100], defDist: 45, life: 300,
  // Beim automatischen Abwurf fallen diese als Geschoss (Schaden), alles andere als normales Item
  bombs: { stone: 8, ball: 30, rubble: 20, bomb: 30, tnt: 12, applepie: 12, apple: 2 } };

// Herstellen im Inventar (E): Waffen und Munition aus Material, Rüstung aus Material + Münzen (coins)
export const CRAFT = [
  { group: 'Waffen',  name: 'Armbrust',  cost: { wood: 4, iron: 3 },             give: { item: 'crossbow', count: 1 } },
  { group: 'Waffen',  name: '5 Bolzen',  cost: { wood: 2, iron: 1 },             give: { item: 'bolt', count: 5 } },
  { group: 'Waffen',  name: 'Katapult',  cost: { wood: 30, stone: 20, iron: 10 },            give: { item: 'catapult', count: 1 } },
  { group: 'Waffen',  name: 'Ballista',  cost: { wood: 32, iron: 24 },             give: { item: 'ballista', count: 1 } },
  { group: 'Waffen',  name: 'Ballon',    cost: { paper: 5, wood: 2 },            give: { item: 'balloon', count: 1 }, info: 'Rechtsklick = beladen (bis 16 Items, Abwurf und Strecke einstellen), Linksklick = in Blickrichtung starten.' },
  { group: 'Waffen',  name: 'Rauchbombe', cost: { sugarcane: 2, sulfur: 1 },  give: { item: 'smoke', count: 2 }, info: 'Werfen: 20 s Rauchwolke. Maschinen zielen nicht hinein, Maschinen darin schießen nicht.' },
  { group: 'Waffen',  name: 'Späher-Drache', cost: { paper: 3, wood: 2 },      give: { item: 'kite', count: 1 }, info: 'Linksklick: steigt in Blickrichtung auf und schickt über der gegnerischen Hälfte ein Foto von oben (V = groß/klein). 10 HP.' },
  { group: 'Waffen',  name: 'Fernrohr',  cost: { iron: 2, wood: 1, gold: 1 },  give: { item: 'telescope', count: 1 }, info: 'Rechtsklick halten = Zoom mit Entfernung.' },
  { group: 'Waffen',  name: 'Trebuchet', cost: { wood: 96, stone: 64, iron: 40 }, give: { item: 'trebuchet', count: 1 } },
  { group: 'Rüstung', name: 'Goldkitt',    cost: { gold: 8, iron: 4, coins: 80 }, give: { item: 'repair', count: 1 }, info: 'Linksklick auf ein beschädigtes eigenes Teil: +120 HP.' },
  { group: 'Rüstung', name: 'Kern-Attrappe', cost: { paper: 6, wood: 6, coins: 30 }, give: { item: 'decoy', count: 1 }, defense: true, info: 'Sieht für den Gegner aus wie ein Kerngebäude (1000 HP), hat aber nur 60. Maschinen im Modus „meiste HP“ zielen bevorzugt darauf.' },
  { group: 'Rüstung', name: 'Palisade',    cost: { wood: 12, coins: 40 },  give: { item: 'def_palisade', count: 1 }, defense: true, info: '160 HP. Abwehr-Bauten zählen nicht zur HP-Wertung, jedes weitere kostet mehr.' },
  { group: 'Rüstung', name: 'Steinwall',   cost: { stone: 24, coins: 80 }, give: { item: 'def_stone', count: 1 }, defense: true, info: '320 HP. Abwehr-Bauten zählen nicht zur HP-Wertung, jedes weitere kostet mehr.' },
  { group: 'Rüstung', name: 'Eisenschild', cost: { iron: 10, coins: 120 }, give: { item: 'def_iron', count: 1 }, defense: true, info: '420 HP, dünn. Abwehr-Bauten zählen nicht zur HP-Wertung, jedes weitere kostet mehr.' },
];

export const CROSSBOW = { speed: 55, damage: 14, reload: 1.0, radius: 0.05 };

// Projektile (Schaden kommt vom Abschuss). explode = Flächenschaden mit Radius.
export const PROJECTILES = {
  bolt:    { radius: 0.05, color: 0x7a5a38 },
  smoke:   { radius: 0.12, color: 0x8a8f96, smoke: true },
  bigbolt: { radius: 0.1,  color: 0x6b4a2e },
  ball:    { radius: 0.24, color: 0x6f6a62 },
  rubble:  { radius: 0.2,  color: 0x8f8b84 },
  bomb:    { radius: 0.26, color: 0x2f2f33, explode: { radius: 3.2, damage: 25, knock: 9 } },
  tnt:     { radius: 0.15, color: 0xc8312b, explode: { radius: 3.0, damage: 30, knock: 10 } },
  // Apfelkuchen = Streubombe: kleine Explosion, dann fliegen Apfelstücke in alle Richtungen und explodieren einzeln
  applepie: { radius: 0.2, color: 0xd9a35a, explode: { radius: 2.0, damage: 12, knock: 6 }, cluster: { count: 7, type: 'crumb', speed: 7, damage: 4 } },
  crumb:   { radius: 0.09, color: 0xc8312b, explode: { radius: 1.8, damage: 14, knock: 4 } },
};
THROW.tnt = { name: 'TNT', minSpeed: 8, maxSpeed: 17, chargeTime: 1.2, damage: 10, radius: 0.15, color: 0xc8312b };
DAMAGE_MULT.bolt    = { wood: 1.2, stone: 0.3, iron: 0.2, core: 0.8 };
DAMAGE_MULT.bigbolt = { wood: 1.2, stone: 0.4, iron: 0.3, core: 0.8 };
DAMAGE_MULT.ball    = { wood: 1.0, stone: 0.7, iron: 0.4, core: 1.0 };
DAMAGE_MULT.rubble  = { wood: 1.0, stone: 0.7, iron: 0.4, core: 1.0 };
DAMAGE_MULT.bomb    = { wood: 1.5, stone: 1.2, iron: 0.8, core: 1.2 };
DAMAGE_MULT.tnt     = { wood: 1.5, stone: 1.2, iron: 0.8, core: 1.2 };
DAMAGE_MULT.applepie = { wood: 1.5, stone: 1.1, iron: 0.7, core: 1.1 };
DAMAGE_MULT.crumb   = { wood: 1.5, stone: 1.1, iron: 0.7, core: 1.1 };
THROW.smoke = { name: 'Rauchbombe', minSpeed: 8, maxSpeed: 18, chargeTime: 1, damage: 0, radius: 0.12, color: 0x8a8f96 };
DAMAGE_MULT.smoke = {};
THROW.applepie = { name: 'Apfelkuchen', minSpeed: 8, maxSpeed: 16, chargeTime: 1.2, damage: 6, radius: 0.2, color: 0xd9a35a };

// Test-Taste G: Münzen + Material (fällt vor die Füße) zum schnellen Ausprobieren (nur Prototyp)
export const CHEAT = { coins: 800, items: { wood: 64, stone: 64, iron: 32 } };

// ---------- Tower-Defense ----------
// Durchgerechnet in tools/econ4.py (1 Spieler, Ballisten als Hauptwaffe):
// Gesamt-HP einer Welle wächst pro Runde um q, Abschüsse bringen 10 % der Gegner-HP als Münzen,
// dazu ein Rundenbonus. Wer gut ausbaut, kommt knapp durch; wer ca. 15 % schlechter trifft/plant, scheitert in den letzten Runden.
export const TD = {
  // Arten: w = HP-Gewicht (Läufer = 1), Tempo, Schaden je Sekunde an Bauten (Belagerung), Leben-Abzug (Klassisch), Größe
  mobs: {
    grunt:  { name: 'Läufer',  w: 1,   speed: 2.2, dps: 2,  lives: 1,  size: 1,    color: 0x6f9a3a },
    runner: { name: 'Flitzer', w: 0.6, speed: 3.6, dps: 1.5,  lives: 1,  size: 0.8,  color: 0xd1b13c },
    brute:  { name: 'Brocken', w: 4,   speed: 1.4, dps: 7, lives: 3,  size: 1.45, color: 0x6d4f8a },
    boss:   { name: 'Koloss',  w: 10,  speed: 1.0, dps: 20, lives: 10, size: 2.3,  color: 0x8a2f2a },
  },
  waveHp1: 160,                                     // Gesamt-HP der ersten Welle (1 Spieler)
  growth: { easy: 1.2, normal: 1.23, hard: 1.25 }, // Faktor pro Runde
  lives: { easy: 30, normal: 20, hard: 12 },
  perPlayer: 0.5,                                   // jeder weitere Spieler +50 % HP
  coinsPerHp: 0.1,                                  // Münzen pro Abschuss = 10 % seiner HP
  roundBonus: r => 50 + 6 * r,
  startCoins: 300,
  spawnGap: 0.9,
  // Bauteile im TD: in der Pause mit B kaufen (Münzen), HP wie im Versus
  piecePrice: { wall_wood: 20, wall_stone: 40, wall_iron: 80, floor_wood: 20, floor_stone: 35, stairs_wood: 30, ladder_wood: 20, roof_wood: 25, pillar_wood: 20, pillar_stone: 30, block_stone: 25 },
  // Material im TD-Shop (Maschinen laufen nur in der Runde, das hier ist der Notnagel)
  shop: [
    { group: 'Material', name: '10 Holz',  price: 15, give: { item: 'wood', count: 10 },  info: 'Maschinen sind auf Dauer billiger' },
    { group: 'Material', name: '10 Stein', price: 10, give: { item: 'stone', count: 10 }, info: 'Maschinen sind auf Dauer billiger' },
    { group: 'Material', name: '5 Eisen',  price: 30, give: { item: 'iron', count: 5 },   info: 'Maschinen sind auf Dauer billiger' },
  ],
  // Weg im Modus Klassisch (Gegner kommen von z < 0 und laufen hinten bei z > 0 raus)
  paths: {
    meadow: [[-6, -53], [-6, -36], [16, -30], [16, -12], [-12, -8], [-12, 6], [18, 12], [18, 26], [-14, 30], [-16, 40], [-4, 46], [-4, 53]],
    delta: [[4, -53], [4, -38], [-14, -30], [-14, -14], [14, -10], [14, 4], [-12, 10], [-12, 22], [16, 26], [16, 34], [0, 38], [0, 53]],
  },
  pathWidth: 2.6,
  shopAt: { meadow: [6, 40], delta: [6, 42] },
  // Belagerung: Basis in der Mitte, Gegner von allen Rändern
  siege: {
    meadow: { coreZone: { x0: -12, x1: 12, z0: -10, z1: 10 }, core: [0, 0], spawn: { x: 0, z: 14 }, shop: [6, 12] },
    delta:  { coreZone: { x0: -17, x1: 3, z0: 2, z1: 20 }, core: [-7, 11], spawn: { x: -8, z: 24 }, shop: [-2, 24] },
  },
};
// Gesamt-HP einer Welle (ohne Bosse)
export const tdWaveHp = (r, diff = 'normal', players = 1) => TD.waveHp1 * (TD.growth[diff] || TD.growth.normal) ** (r - 1) * (1 + TD.perPlayer * (players - 1));
// Welle einer Runde: Liste { kind, hp } (gemischt, Bosse am Ende)
export function tdWave(r, diff = 'normal', players = 1) {
  const kinds = [];
  for (let i = 0; i < 6 + r; i++) kinds.push('grunt');
  if (r >= 3) for (let i = 0; i < Math.round((r - 2) * 0.6); i++) kinds.push('runner');
  if (r >= 4) for (let i = 0; i < Math.floor((r - 2) / 2.5); i++) kinds.push('brute');
  if (r % 5 === 0) for (let i = 0; i < (r >= 20 ? 2 : 1); i++) kinds.push('boss');
  // Bosse kommen obendrauf (Boss-Runden sind härter, bringen aber auch mehr)
  const unit = tdWaveHp(r, diff, players) / kinds.reduce((s, k) => s + (k === 'boss' ? 0 : TD.mobs[k].w), 0);
  for (let i = kinds.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [kinds[i], kinds[j]] = [kinds[j], kinds[i]]; }
  kinds.sort((a, b) => (a === 'boss') - (b === 'boss'));
  return kinds.map(kind => ({ kind, hp: Math.max(1, Math.round(TD.mobs[kind].w * unit)), unit }));
}
// Münzen pro Abschuss
export const tdCoins = hp => Math.max(1, Math.round(hp * TD.coinsPerHp));
