/* Bruchbude: gemeinsame Werte für Server und Browser.
   Hier liegen alle Stellschrauben (Waffen, Tempo, Materialien). */

export const PROTO_VERSION = 4;

// Welt: 1 Block = 0,5 m, insgesamt 96 x 24 x 96 m
export const VOX = 0.5;
export const W = 192, H = 48, D = 192;
export const GROUND = 4;              // Oberkante des Bodens in Blöcken

export const TICK = 60;               // Simulationsschritte pro Sekunde
export const DT = 1 / TICK;
export const SNAP_EVERY = 2;          // alle 2 Ticks ein Snapshot = 30/s
export const REWIND_MAX = 27;         // Lag-Ausgleich: höchstens 450 ms zurück
export const ROUND_TICKS = 5 * 60 * TICK;
export const BREAK_TICKS = 9 * TICK;

export const MOVE = {
  speed: 7.4, crouchSpeed: 3.4, accel: 75, friction: 9.5,
  airAccel: 24, airCap: 7.4, gravity: 22, jump: 7.7, coyote: 6,
  // Rutschen: ab slideMin m/s, Schub slidePush (frisch), dazu slideFall je m/s Fallhöhe. Der Schub läuft
  // bis slideCap aus und erholt sich in slideRest Ticks. Reibung wächst mit der Rutschdauer.
  slideMin: 4.6, slideEnd: 4, slidePush: 4.4, slideFall: 0.2, slideCap: 15, slideRest: 100,
  slideFriction: 0.3, slideGrow: 0.018, slideTurn: 15, slideHold: 10,
  half: 0.34, height: 1.75, crouchHeight: 1.15, eye: 1.58, crouchEye: 0.98,
  maxV: 28,
};

// interval, reload in Ticks. spread in Radiant. carve in Blöcken.
// kind: hit = sofort, proj = Geschoss (siehe PROJ), melee = Nahkampf
export const WEAPONS = [
  { id: 'rifle',   kind: 'hit',   name: 'Tacker',          info: 'Allrounder mit Dauerfeuer',            interval: 6,  mag: 30, reload: 84,  dmg: 19, head: 1.6, pellets: 1, spread: 0.011, zoomSpread: 0.004, zoom: 0.78, range: 120, voxDmg: 14, speed: 1 },
  { id: 'shotgun', kind: 'hit',   name: 'Kelle',           info: 'Doppelflinte für Treppenhäuser',       interval: 46, mag: 6,  reload: 108, dmg: 11, head: 1.3, pellets: 9, spread: 0.055, zoomSpread: 0.042, zoom: 0.9,  range: 45,  voxDmg: 22, speed: 1 },
  { id: 'sniper',  kind: 'hit',   name: 'Senkblei',        info: 'Ein Schuss, weit weg, mit Zielfernrohr', interval: 64, mag: 5,  reload: 126, dmg: 78, head: 2,   pellets: 1, spread: 0.05,  zoomSpread: 0,     zoom: 0.28, range: 140, voxDmg: 90, speed: 0.92 },
  { id: 'rocket',  kind: 'proj',  name: 'Abrissbirne',     info: 'Verschießt Kugeln, die Wände öffnen',  interval: 50, mag: 3,  reload: 138, dmg: 95, head: 1,   pellets: 0, spread: 0,     zoomSpread: 0,     zoom: 0.85, range: 0,   voxDmg: 0,  speed: 0.94, proj: 0 },
  { id: 'smg',     kind: 'hit',   name: 'Heftklammer',     info: 'Sehr schnell, streut, leicht',         interval: 4,  mag: 42, reload: 78,  dmg: 12, head: 1.4, pellets: 1, spread: 0.024, zoomSpread: 0.014, zoom: 0.86, range: 70,  voxDmg: 8,  speed: 1.08 },
  { id: 'revolver', kind: 'hit',  name: 'Nieter',          info: 'Sechs harte Nieten, belohnt Kopftreffer', interval: 22, mag: 6, reload: 96, dmg: 40, head: 2.2, pellets: 1, spread: 0.008, zoomSpread: 0.002, zoom: 0.75, range: 110, voxDmg: 40, speed: 1.03 },
  { id: 'saw',     kind: 'proj',  name: 'Kreissäge',       info: 'Sägeblätter prallen dreimal ab',       interval: 32, mag: 5,  reload: 110, dmg: 52, head: 1.5, pellets: 0, spread: 0,     zoomSpread: 0,     zoom: 0.88, range: 0,   voxDmg: 0,  speed: 0.98, proj: 2 },
  { id: 'hammer',  kind: 'melee', name: 'Presslufthammer', info: 'Gräbt Tunnel und schreddert Gegner',   interval: 5,  mag: 90, reload: 90,  dmg: 13, head: 1.2, pellets: 1, spread: 0,     zoomSpread: 0,     zoom: 1,    range: 3.1, voxDmg: 0,  speed: 1.1 },
  { id: 'sticky',  kind: 'proj',  name: 'Haftladung',      info: 'Klebt, piept, sprengt ganze Stützen weg', interval: 40, mag: 2, reload: 168, dmg: 110, head: 1,  pellets: 0, spread: 0,     zoomSpread: 0,     zoom: 0.9,  range: 0,   voxDmg: 0,  speed: 0.96, proj: 3 },
];
export const NONE = 255;              // leerer Waffenplatz
export const INF = 65535;             // Reserve ohne Ende, als abCd: Fähigkeiten aus
export const DEFAULT_LOADOUT = [0, 1, 2, 3];
export const HAMMER_CARVE8 = 11;      // Loch des Presslufthammers in Achtel-Blöcken

// Geschosse, Index = kind im Protokoll. Schaden kommt von hier, wenn dmg gesetzt ist.
export const PROJ = [
  { id: 'rocket', speed: 36, radius: 4.4, carve: 4.6, life: 200, dmg: 95 },
  { id: 'nade',   speed: 17, radius: 5,   carve: 5.4, fuse: 100, dmg: 105, gravity: 18, bounce: 0.42 },
  { id: 'saw',    speed: 40, life: 150, dmg: 52, bounces: 3, carve: 1.3 },
  { id: 'sticky', speed: 15, radius: 5.2, carve: 6.4, fuse: 130, dmg: 110, gravity: 18 },
  { id: 'ball',   speed: 30, radius: 7,   carve: 9.5, life: 200, dmg: 170 },   // Juris Abrisskugel, fällt vom Himmel
  { id: 'bomb',   speed: 24, radius: 4.6, carve: 5,   life: 200, dmg: 90 },    // Ilses Bombenteppich
];
export const ROCKET = PROJ[0];
export const NADE = { ...PROJ[1], cd: 420 };
// Ursache eines Abschusses: 0-8 = Waffe, sonst:
export const CAUSE = { NADE: 12, CRUSH: 13, ABILITY: 14 };

/* Charaktere. e = Fähigkeit (Abklingzeit in Ticks), x = Ultimate (kostet Punkte:
   1 je Abschuss, dazu 1 alle ULT_PASSIVE Ticks). */
export const ULT_PASSIVE = 25 * 60;
export const CHARS = [
  { id: 'mira',  name: 'Mira',  job: 'Maurerin',         info: 'Baut Deckung, wo keine ist.',
    e: { name: 'Schnellmauer',  cd: 720, info: 'Zieht vor dir eine Ziegelmauer hoch.' },
    x: { name: 'Betonbunker',   cost: 5, info: 'Ein Bunker aus Beton rund um dich.' }, color: 0xc65a3a },
  { id: 'juri',  name: 'Juri',  job: 'Kranführer',       info: 'Kommt überall hoch und lässt es von oben krachen.',
    e: { name: 'Kranhaken',     cd: 480, info: 'Zieht dich an die Stelle, auf die du zielst.' },
    x: { name: 'Abrisskugel',   cost: 7, info: 'Eine riesige Kugel fällt dorthin, wo du hinzielst.' }, color: 0xf2b51d },
  { id: 'ilse',  name: 'Ilse',  job: 'Sprengmeisterin',  info: 'Fliegt gern, am liebsten mit Knall.',
    e: { name: 'Sprengsprung',  cd: 480, info: 'Schleudert dich nach vorn oben und Gegner weg.' },
    x: { name: 'Bombenteppich', cost: 6, info: 'Eine Reihe Bomben entlang deiner Blickrichtung.' }, color: 0xd8432f },
  { id: 'tarek', name: 'Tarek', job: 'Vermesser',        info: 'Weiß, wo alle stehen.',
    e: { name: 'Echolot',       cd: 840, info: 'Zeigt Gegner im Umkreis von 30 m durch Wände.' },
    x: { name: 'Generalplan',   cost: 5, info: 'Zeigt acht Sekunden lang alle Gegner.' }, color: 0x2c8fc4 },
  { id: 'wanda', name: 'Wanda', job: 'Lackiererin',      info: 'Vernebelt die Sicht und steckt viel ein.',
    e: { name: 'Farbnebel',     cd: 840, info: 'Eine dichte Farbwolke nimmt allen die Sicht.' },
    x: { name: 'Zweitanstrich', cost: 6, info: 'Volle Gesundheit, Schutzschicht und mehr Tempo.' }, color: 0x7d52c4 },
];
// Art der Fähigkeit im Protokoll = Charakter * 2 (+1 beim Ultimate)
export const ABIL = { WALL: 0, BUNKER: 1, HOOK: 2, BALL: 3, LEAP: 4, CARPET: 5, SCAN: 6, PLAN: 7, SMOKE: 8, COAT: 9 };
export const HOOK = { range: 38, speed: 21, max: 110 };
export const SMOKE = { radius: 4.6, ticks: 420, range: 40 };
export const SCAN = { radius: 30, ticks: 210, planTicks: 480 };
export const COAT = { shield: 75, ticks: 480, haste: 1.25 };
export const BALL_DELAY = 70;

export const HP = 100, REGEN_DELAY = 300, REGEN_PER_TICK = 0.33;
export const RESPAWN_TICKS = 210, RESPAWN_MIN = 45, PROTECT_TICKS = 80;

// Knöpfe im Eingabepaket
export const BTN = { JUMP: 1, CROUCH: 2, FIRE: 4, ZOOM: 8, RELOAD: 16, NADE: 32, ABILITY: 64, ULT: 128, USE: 256 };

// blast: Anteil des Explosionsradius, der dieses Material zerlegt.
// hard: so viel Schaden hält ein Block gegen Kugeln aus (0 = kugelfest).
export const MAT = {
  AIR: 0, ROCK: 1, DIRT: 2, GRASS: 3, ASPHALT: 4, CONCRETE: 5, BRICK: 6, WOOD: 7,
  GLASS: 8, STEEL: 9, RED: 10, BLUE: 11, GREEN: 12, ORANGE: 13, PLASTER: 14,
  TILE: 15, LEAF: 16, TRUNK: 17, FENCE: 18, LINE: 19,
};
export const MATS = [
  null,
  { color: 0x4a4d55, blast: 0,    hard: 0 },    // ROCK
  { color: 0x7d5f45, blast: 0.85, hard: 0 },    // DIRT
  { color: 0x6f9a4a, blast: 0.9,  hard: 0 },    // GRASS
  { color: 0x555a63, blast: 0.7,  hard: 0 },    // ASPHALT
  { color: 0xa9aba8, blast: 0.82, hard: 130 },  // CONCRETE
  { color: 0xb0573c, blast: 0.92, hard: 70 },   // BRICK
  { color: 0xb98650, blast: 1.1,  hard: 28 },   // WOOD
  { color: 0x9fd6e8, blast: 1.6,  hard: 1 },    // GLASS
  { color: 0xf2b51d, blast: 0.55, hard: 0 },    // STEEL
  { color: 0xc23b32, blast: 0.6,  hard: 0 },    // RED
  { color: 0x2c6fae, blast: 0.6,  hard: 0 },    // BLUE
  { color: 0x2f8f6d, blast: 0.6,  hard: 0 },    // GREEN
  { color: 0xe07a2a, blast: 0.6,  hard: 0 },    // ORANGE
  { color: 0xe9e2d2, blast: 1,    hard: 45 },   // PLASTER
  { color: 0x6d3f3a, blast: 1,    hard: 40 },   // TILE
  { color: 0x4f8a3c, blast: 1.4,  hard: 1 },    // LEAF
  { color: 0x6b4a32, blast: 1,    hard: 50 },   // TRUNK
  { color: 0x33363d, blast: 0,    hard: 0 },    // FENCE
  { color: 0xe8e6df, blast: 0.7,  hard: 0 },    // LINE
];
