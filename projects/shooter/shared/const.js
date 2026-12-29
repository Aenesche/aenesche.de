/* Bruchbude: gemeinsame Werte für Server und Browser.
   Hier liegen alle Stellschrauben (Waffen, Tempo, Materialien). */

export const PROTO_VERSION = 1;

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
  airAccel: 16, airCap: 7.4, gravity: 22, jump: 7.7,
  slideSpeed: 11.8, slideTicks: 36, slideCd: 60, slideFriction: 1.1,
  half: 0.34, height: 1.75, crouchHeight: 1.15, eye: 1.58, crouchEye: 0.98,
  maxV: 28,
};

// interval, reload in Ticks. spread in Radiant. carve in Blöcken.
export const WEAPONS = [
  { id: 'rifle',   name: 'Tacker',      interval: 6,  mag: 30, reload: 84,  dmg: 19, head: 1.6, pellets: 1, spread: 0.011, zoomSpread: 0.004, zoom: 0.78, range: 120, voxDmg: 14, speed: 1 },
  { id: 'shotgun', name: 'Kelle',       interval: 46, mag: 6,  reload: 108, dmg: 11, head: 1.3, pellets: 9, spread: 0.055, zoomSpread: 0.042, zoom: 0.9,  range: 45,  voxDmg: 22, speed: 1 },
  { id: 'sniper',  name: 'Senkblei',    interval: 64, mag: 5,  reload: 126, dmg: 78, head: 2,   pellets: 1, spread: 0.05,  zoomSpread: 0,     zoom: 0.28, range: 140, voxDmg: 90, speed: 0.92 },
  { id: 'rocket',  name: 'Abrissbirne', interval: 50, mag: 3,  reload: 138, dmg: 95, head: 1,   pellets: 0, spread: 0,     zoomSpread: 0,     zoom: 0.85, range: 0,   voxDmg: 0,  speed: 0.94 },
];
export const ROCKET = { speed: 36, radius: 4.4, carve: 4.6, life: 200 };
export const NADE = { speed: 17, radius: 5, carve: 5.4, fuse: 100, cd: 420, dmg: 105, gravity: 18, bounce: 0.42 };
// Ursache eines Abschusses (Index 0-3 = Waffen)
export const CAUSE = { NADE: 4, CRUSH: 5 };

export const HP = 100, REGEN_DELAY = 300, REGEN_PER_TICK = 0.33;
export const RESPAWN_TICKS = 210, RESPAWN_MIN = 45, PROTECT_TICKS = 80;

// Knöpfe im Eingabepaket
export const BTN = { JUMP: 1, CROUCH: 2, FIRE: 4, ZOOM: 8, RELOAD: 16, NADE: 32 };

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
