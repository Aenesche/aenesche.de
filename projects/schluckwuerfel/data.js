/* ============================================================
   Schluckwürfel — Konfiguration (Werte hier anpassen)
   ============================================================ */
window.SW_DATA = {
  // Würfel 1: wie viel getrunken wird
  amountDice: {
    normal: [1, 2, 3, 4, 5, 6],
    light:  [1, 1, 2, 2, 3, 3]          // "Leicht"-Modus
  },

  // Würfel 2: an wen vergeben wird
  // L = Person links (nächste in der Liste), R = rechts (vorherige)
  // S = selbst trinken, A = alle anderen trinken
  targetDice: {
    classic: ['L', 'R', 'L', 'R', 'L', 'R'],
    chaos:   ['L', 'R', 'L', 'R', 'S', 'A']
  },

  dirLabels: {
    L: { icon: '←', short: 'Links',  long: 'nach links' },
    R: { icon: '→', short: 'Rechts', long: 'nach rechts' },
    S: { icon: '●', short: 'Selbst', long: 'an sich selbst' },
    A: { icon: '✱', short: 'Alle',   long: 'an alle' }
  },

  minPlayers: 2,
  maxPlayers: 16,
  maxNameLen: 24,

  rollMs: 750,          // Dauer der Würfelanimation
  saveDelayMs: 1200,    // Debounce fürs Speichern in Supabase
  historyLimit: 30      // wie viele letzte Spiele geladen werden
};
