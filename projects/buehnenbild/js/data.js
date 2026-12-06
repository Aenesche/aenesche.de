// Bühnenbild-Editor - alle Standardwerte und Objekt-Definitionen.
// Maße in Metern, Winkel in Grad. Y = Höhe über Bühnenboden.

export const BLACK = '#161617';

export const DEFAULT_STAGE = {
  width: 10,          // Bühnenbreite
  depth: 7,           // Bühnentiefe
  height: 1.0,        // Podesthöhe der Bühne über Saalboden
  roomHeight: 8,      // Höhe bis Decke (über Bühnenboden)
  color: BLACK,
  gloss: 0.35,        // Glanz Tanzteppich 0..1
  soffits: {
    count: 3,         // Anzahl Soffitten
    bottom: 5.0,      // Unterkante über Bühnenboden
    drop: 1.6,        // Höhe der Soffitte
    legs: true,       // Seitenschals / Gassen
    legWidth: 1.4,
    backdrop: true,   // schwarzer Rückprospekt
    color: '#101011'
  },
  env: {
    work: 35,         // Arbeitslicht %
    exposure: 1.0,
    bloom: 0.9,
    haze: 40,         // Dunst % (sichtbare Lichtkegel)
    ortho: false,     // ohne Perspektive
    grid: true,
    shadows: false
  }
};

export const LIGHT_KINDS = {
  spot: { label: 'Profiler', angle: 18, penumbra: 0.25 },
  wash: { label: 'Wash',     angle: 45, penumbra: 0.85 },
  par:  { label: 'PAR',      angle: 26, penumbra: 0.5 },
  beam: { label: 'Beam',     angle: 4,  penumbra: 0.15 }
};

export const SWATCHES = ['#ff2d55', '#ff9500', '#ffd60a', '#ffffff', '#ffe2b8', '#34c759', '#00e5ff', '#0a84ff', '#bf5af2', '#ff3bd4'];

// Feldtypen: num, color, select, bool, media, preset, text
// Position/Drehung kommen für alle Typen automatisch dazu.
// Lampen strahlen entlang ihrer lokalen -Y-Achse (Drehung X > 0 kippt Richtung Bühnenrückwand).

export const TYPES = {
  podest: {
    label: 'Podest', icon: '▭',
    defaults: { w: 2, d: 1, h: 0.4, color: BLACK, skirt: true },
    fields: [
      { k: 'size', t: 'preset', label: 'Größe', options: [
        ['2 × 1 m', { w: 2, d: 1 }], ['1 × 1 m', { w: 1, d: 1 }], ['2 × 2 m', { w: 2, d: 2 }],
        ['1 × 0,5 m', { w: 1, d: 0.5 }], ['2 × 0,5 m', { w: 2, d: 0.5 }], ['3 × 2 m', { w: 3, d: 2 }]
      ] },
      { k: 'hpre', t: 'preset', label: 'Höhe', options: [
        ['20', { h: 0.2 }], ['40', { h: 0.4 }], ['60', { h: 0.6 }], ['80', { h: 0.8 }], ['100 cm', { h: 1 }]
      ] },
      { k: 'w', t: 'num', label: 'Breite', unit: 'm', min: 0.1, max: 60, step: 0.1 },
      { k: 'd', t: 'num', label: 'Tiefe', unit: 'm', min: 0.1, max: 60, step: 0.1 },
      { k: 'h', t: 'num', label: 'Höhe', unit: 'm', min: 0.05, max: 6, step: 0.05 },
      { k: 'skirt', t: 'bool', label: 'Molton-Verkleidung' },
      { k: 'color', t: 'color', label: 'Farbe' }
    ]
  },

  neon: {
    label: 'LED / Neon', icon: '━',
    defaults: { shape: 'gerade', length: 2, h: 1, thick: 0.035, color: '#ff2d55', glow: 70, castLight: true, pos: { x: 0, y: 1.5, z: 0 } },
    fields: [
      { k: 'shape', t: 'select', label: 'Form', options: [['gerade', 'Gerade Röhre'], ['ring', 'Ring'], ['rechteck', 'Rechteck'], ['bogen', 'Bogen']] },
      { k: 'length', t: 'num', label: 'Länge / Ø / Breite', unit: 'm', min: 0.1, max: 40, step: 0.1 },
      { k: 'h', t: 'num', label: 'Höhe (Rechteck)', unit: 'm', min: 0.1, max: 40, step: 0.1, show: o => o.shape === 'rechteck' },
      { k: 'thick', t: 'num', label: 'Dicke', unit: 'm', min: 0.005, max: 0.3, step: 0.005 },
      { k: 'color', t: 'color', label: 'Farbe', swatches: true },
      { k: 'glow', t: 'num', label: 'Helligkeit', unit: '%', min: 0, max: 100, step: 1, range: true },
      { k: 'castLight', t: 'bool', label: 'Wirft Licht auf Umgebung' }
    ]
  },

  screen: {
    label: 'Screen / Leinwand', icon: '▣',
    defaults: { kind: 'led', w: 4, h: 2.25, color: '#1d2a45', media: '', mediaType: 'image', brightness: 80, pos: { x: 0, y: 1.2, z: -2.5 } },
    fields: [
      { k: 'kind', t: 'select', label: 'Art', options: [['led', 'LED-Wand'], ['leinwand', 'Leinwand (Projektion)'], ['tv', 'Monitor / TV']] },
      { k: 'media', t: 'media', label: 'Bild / Video' },
      { k: 'w', t: 'num', label: 'Breite', unit: 'm', min: 0.2, max: 60, step: 0.1 },
      { k: 'h', t: 'num', label: 'Höhe', unit: 'm', min: 0.2, max: 40, step: 0.05 },
      { k: 'brightness', t: 'num', label: 'Helligkeit', unit: '%', min: 0, max: 200, step: 1, range: true },
      { k: 'color', t: 'color', label: 'Farbe ohne Medium' }
    ]
  },

  light: {
    label: 'Scheinwerfer', icon: '◉',
    defaults: { kind: 'spot', color: '#ffe2b8', intensity: 70, angle: 18, penumbra: 0.25, beam: true, pos: { x: 0, y: 5.5, z: 2 }, rot: { x: 25, y: 0, z: 0 } },
    fields: [
      { k: 'kind', t: 'select', label: 'Typ', options: Object.entries(LIGHT_KINDS).map(([k, v]) => [k, v.label]) },
      { k: 'color', t: 'color', label: 'Farbe', swatches: true },
      { k: 'intensity', t: 'num', label: 'Dimmer', unit: '%', min: 0, max: 100, step: 1, range: true },
      { k: 'angle', t: 'num', label: 'Abstrahlwinkel', unit: '°', min: 1, max: 90, step: 1, range: true },
      { k: 'penumbra', t: 'num', label: 'Weichheit', min: 0, max: 1, step: 0.05, range: true },
      { k: 'beam', t: 'bool', label: 'Lichtkegel sichtbar' },
      { k: 'shadow', t: 'bool', label: 'Wirft Schatten (z. B. auf Vorhang)' }
    ]
  },

  vorhang: {
    label: 'Vorhang (transparent)', icon: '▒',
    defaults: { kind: 'falten', w: 8, h: 5, color: '#3a3a40', opacity: 35, media: '', mediaType: 'image', brightness: 100, pos: { x: 0, y: 0, z: 0 } },
    fields: [
      { k: 'kind', t: 'select', label: 'Art', options: [['falten', 'Faltenvorhang'], ['gaze', 'Gaze (glatt)'], ['faden', 'Fadenvorhang']] },
      { k: 'w', t: 'num', label: 'Breite', unit: 'm', min: 0.2, max: 60, step: 0.1 },
      { k: 'h', t: 'num', label: 'Höhe', unit: 'm', min: 0.2, max: 40, step: 0.1 },
      { k: 'opacity', t: 'num', label: 'Deckkraft', unit: '%', min: 2, max: 100, step: 1, range: true },
      { k: 'color', t: 'color', label: 'Farbe' },
      { k: 'media', t: 'media', label: 'Projektion', show: o => o.kind !== 'faden' },
      { k: 'note', t: 'hint', text: 'Schattenspiel: Scheinwerfer hinter den Vorhang hängen, auf das Publikum richten und dort „Wirft Schatten“ anhaken. Objekte dazwischen werfen dann Schatten auf den Vorhang.', show: o => o.kind !== 'faden' },
      { k: 'note2', t: 'hint', text: 'Fadenvorhang fängt keine Schatten auf - dafür Falten oder Gaze nehmen.', show: o => o.kind === 'faden' },
      { k: 'brightness', t: 'num', label: 'Helligkeit Projektion', unit: '%', min: 0, max: 300, step: 1, range: true, show: o => o.kind !== 'faden' && !!o.media }
    ]
  },

  truss: {
    label: 'Traverse', icon: '⊞',
    defaults: { length: 8, size: 0.3, color: BLACK, pos: { x: 0, y: 5.8, z: 1.5 } },
    fields: [
      { k: 'length', t: 'num', label: 'Länge', unit: 'm', min: 0.5, max: 60, step: 0.5 },
      { k: 'size', t: 'num', label: 'Querschnitt', unit: 'm', min: 0.15, max: 0.6, step: 0.05 },
      { k: 'color', t: 'color', label: 'Farbe' }
    ]
  },

  box: {
    label: 'Quader / Requisite', icon: '■',
    defaults: { name: 'Amp', w: 0.7, d: 0.4, h: 0.6, color: '#1e1e20' },
    fields: [
      { k: 'name', t: 'text', label: 'Name' },
      { k: 'w', t: 'num', label: 'Breite', unit: 'm', min: 0.05, max: 60, step: 0.05 },
      { k: 'd', t: 'num', label: 'Tiefe', unit: 'm', min: 0.05, max: 60, step: 0.05 },
      { k: 'h', t: 'num', label: 'Höhe', unit: 'm', min: 0.05, max: 40, step: 0.05 },
      { k: 'color', t: 'color', label: 'Farbe' }
    ]
  },

  person: {
    label: 'Person (Maßstab)', icon: '♙',
    defaults: { h: 1.8, color: '#6b6b70' },
    fields: [
      { k: 'h', t: 'num', label: 'Größe', unit: 'm', min: 0.5, max: 2.3, step: 0.05 },
      { k: 'color', t: 'color', label: 'Farbe' }
    ]
  }
};

export const VIEWS = {
  publikum: { label: 'Publikum', pos: [0, 2.2, 14], target: [0, 2, 0] },
  totale:   { label: 'Totale',   pos: [7, 6, 16],   target: [0, 1.6, 0] },
  oben:     { label: 'Von oben', pos: [0, 18, 0.01], target: [0, 0, 0] },
  seite:    { label: 'Seite',    pos: [15, 3, 0],   target: [0, 2, 0] }
};
