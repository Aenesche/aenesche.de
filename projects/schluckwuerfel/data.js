/* ============================================================
   Schluckwürfel — Konfiguration (Werte hier anpassen)
   ============================================================ */
window.SW_DATA = {
  // Würfel 1: wie viel getrunken wird (immer ein W6)
  amountDice: {
    normal: [1, 2, 3, 4, 5, 6],
    light:  [1, 1, 2, 2, 3, 3]          // "Leicht"-Modus
  },

  // Würfel 2: an wen vergeben wird
  //  L / R   = Person links / rechts (nächste / vorherige in der Liste)
  //  L2 / R2 = zwei Plätze nach links / rechts
  //  O       = Person gegenüber
  //  W       = Person deiner Wahl (Werfer tippt jemanden an)
  //  S       = selbst trinken
  //  A       = alle anderen trinken
  // Anzahl Seiten = Würfelform: 6 → W6 (Würfel), 8 → W8 (Oktaeder)
  targetDice: {
    classic:  { label: 'Klassisch', desc: 'W6 · nur links & rechts',
                faces: ['L', 'R', 'L', 'R', 'L', 'R'] },
    extended: { label: 'Erweitert', desc: 'W6 · 1–2 Plätze, Wahl, Alle',
                faces: ['L', 'R', 'L2', 'R2', 'W', 'A'] },
    chaos:    { label: 'Chaos', desc: 'W8 · alles inkl. Gegenüber & Selbst',
                faces: ['L', 'R', 'L2', 'R2', 'O', 'W', 'S', 'A'] }
  },
  defaultTargetDie: 'extended',

  // face = Beschriftung auf dem 3D-Würfel (Text statt Pfeil, da Pfeile gedreht mehrdeutig sind)
  dirLabels: {
    L:  { icon: '←',  short: 'Links',     face: ['LINKS'],    long: 'nach links' },
    R:  { icon: '→',  short: 'Rechts',    face: ['RECHTS'],   long: 'nach rechts' },
    L2: { icon: '⇇',  short: '2 links',   face: ['2', 'LINKS'],  long: 'zwei nach links' },
    R2: { icon: '⇉',  short: '2 rechts',  face: ['2', 'RECHTS'], long: 'zwei nach rechts' },
    O:  { icon: '↕',  short: 'Gegenüber', face: ['GEGEN-', 'ÜBER'], long: 'nach gegenüber' },
    W:  { icon: '☝',  short: 'Wahl',      face: ['DEINE', 'WAHL'], long: 'an eine Person der Wahl' },
    S:  { icon: '●',  short: 'Selbst',    face: ['SELBST'],   long: 'an sich selbst' },
    A:  { icon: '✱',  short: 'Alle',      face: ['ALLE'],     long: 'an alle' }
  },
  dirOrder: ['L', 'R', 'L2', 'R2', 'O', 'W', 'S', 'A'],

  minPlayers: 2,
  maxPlayers: 16,
  maxNameLen: 24,

  // 3D-Arena
  arena: {
    width: 6.6,         // Innenmaß (Welt-Einheiten, Würfel ≈ 1)
    depth: 4.6,
    wallHeight: 0.9,
    playbackSpeed: 1.1,  // >1 = Wurf läuft schneller ab
    maxSimSeconds: 7
  },

  rollMs: 750,          // Dauer der 2D-Animation (Fallback ohne 3D)
  saveDelayMs: 1200,    // Debounce fürs Speichern in Supabase
  historyLimit: 30      // wie viele letzte Spiele geladen werden
};
