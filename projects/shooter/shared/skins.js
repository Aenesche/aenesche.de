/* Alles, was in den Lootboxen steckt. Münzen gibt es nur fürs Spielen, nie für Geld.
   Über das Netz gehen nur die Listenplätze, deshalb: Neues immer hinten anhängen. */
import { WEAPONS, CHARS, DEFAULT_LOADOUT } from './const.js';

export const RARITY = [
  { id: 0, name: 'Rohbau',       color: '#9aa3ad', weight: 550, refund: 25 },
  { id: 1, name: 'Handwerk',     color: '#5fb36a', weight: 270, refund: 45 },
  { id: 2, name: 'Meisterstück', color: '#4a90e2', weight: 120, refund: 90 },
  { id: 3, name: 'Denkmal',      color: '#b565e0', weight: 48,  refund: 220 },
  { id: 4, name: 'Weltwunder',   color: '#ffb020', weight: 12,  refund: 700 },
];

/* Waffenlackierungen, passen auf jede Waffe. style: plain, stripes, camo, checker, wood, speckle,
   metal, glow, lava, holo. pal = [Hauptfarbe, Zweitfarbe, Details] */
export const PATTERNS = [
  { id: 'std',      name: 'Standard',      rar: 0, style: 'plain',   pal: null },
  { id: 'rost',     name: 'Rostlaube',     rar: 0, style: 'speckle', pal: [0x8a4a2a, 0x5b3322, 0x3a3634] },
  { id: 'beton',    name: 'Sichtbeton',    rar: 0, style: 'speckle', pal: [0xa3a5a2, 0x7f8280, 0x4a4d50] },
  { id: 'holz',     name: 'Euro-Palette',  rar: 0, style: 'wood',    pal: [0xc29258, 0x8d6437, 0x4b3825] },
  { id: 'warn',     name: 'Absperrband',   rar: 0, style: 'stripes', pal: [0xe8e6df, 0xd0312d, 0x2b2d31] },
  { id: 'mint',     name: 'Badfliese',     rar: 1, style: 'checker', pal: [0x9fdccb, 0xf2f5f0, 0x3f6f66] },
  { id: 'tarn',     name: 'Gebüsch',       rar: 1, style: 'camo',    pal: [0x55693a, 0x8b8a52, 0x2c3324] },
  { id: 'wespe',    name: 'Wespe',         rar: 1, style: 'stripes', pal: [0xffc21a, 0x17181b, 0x3a3c41] },
  { id: 'blau',     name: 'Blaupause',     rar: 1, style: 'checker', pal: [0x1f4fa3, 0x2f66c4, 0xdce8ff] },
  { id: 'eis',      name: 'Frostschutz',   rar: 2, style: 'camo',    pal: [0xd8eefa, 0x8fc6e8, 0x3d6a8c] },
  { id: 'rosa',     name: 'Bauschaum',     rar: 2, style: 'plain',   pal: [0xff7fb2, 0xffb3d1, 0xfff3f8] },
  { id: 'chrom',    name: 'Chromschlüssel', rar: 2, style: 'metal',  pal: [0xdfe6ec, 0x9aa6b2, 0x31363c] },
  { id: 'neon',     name: 'Nachtschicht',  rar: 3, style: 'glow',    pal: [0x15161c, 0x23f0d0, 0xff3df0] },
  { id: 'lava',     name: 'Heißasphalt',   rar: 3, style: 'lava',    pal: [0x1c1413, 0xff5a1c, 0xffc04a] },
  { id: 'gold',     name: 'Richtfest',     rar: 4, style: 'metal',   pal: [0xffc83d, 0xfff0a8, 0x6b4310] },
  { id: 'holo',     name: 'Seifenblase',   rar: 4, style: 'holo',    pal: [0xb8a4ff, 0x8ff5ff, 0xffb8ec] },
];

/* Outfits. hat: helm, cap, cone, crown, bucket, beanie, tophat, none */
export const OUTFITS = [
  { id: 'std',      name: 'Dienstkleidung', rar: 0, hat: 'helm',   colors: null },
  { id: 'grau',     name: 'Aushilfe',       rar: 0, hat: 'cap',    colors: { hat: 0x7f858c, vest: 0x9aa0a6, shirt: 0x5d6369, pants: 0x3f444a } },
  { id: 'maler',    name: 'Maler',          rar: 0, hat: 'cap',    colors: { hat: 0xf4f4ef, vest: 0xf4f4ef, shirt: 0xe3e3dc, pants: 0xf4f4ef } },
  { id: 'eimer',    name: 'Eimerkopf',      rar: 0, hat: 'bucket', colors: { hat: 0x2f6fb5, vest: 0xffa51f, shirt: 0x4a5a6b, pants: 0x35506e } },
  { id: 'winter',   name: 'Winterbau',      rar: 1, hat: 'beanie', colors: { hat: 0xb8322a, vest: 0x2c4a66, shirt: 0xd8d2c4, pants: 0x27313c } },
  { id: 'gruen',    name: 'Gartenbau',      rar: 1, hat: 'cap',    colors: { hat: 0x3f7a3a, vest: 0x5a9a48, shirt: 0xd9c79a, pants: 0x5a4632 } },
  { id: 'kegel',    name: 'Pylone',         rar: 1, hat: 'cone',   colors: { hat: 0xff6a1f, vest: 0xff6a1f, shirt: 0xf2f2ee, pants: 0x2b2d31 } },
  { id: 'zimmer',   name: 'Zimmermann',     rar: 2, hat: 'tophat', colors: { hat: 0x17181a, vest: 0x1d1e21, shirt: 0xf3f0e6, pants: 0x17181a } },
  { id: 'taucher',  name: 'Tiefbau',        rar: 2, hat: 'helm',   colors: { hat: 0x18a5b8, vest: 0x0f5f7a, shirt: 0x123c4c, pants: 0x0d2c39 } },
  { id: 'chef',     name: 'Bauherr',        rar: 3, hat: 'tophat', colors: { hat: 0x5b1f2e, vest: 0x7a2a3c, shirt: 0xf6efe0, pants: 0x2a2430 } },
  { id: 'neon',     name: 'Nachtschicht',   rar: 3, hat: 'helm',   colors: { hat: 0x23f0d0, vest: 0xff3df0, shirt: 0x15161c, pants: 0x15161c }, glow: true },
  { id: 'koenig',   name: 'Bauhof-König',   rar: 4, hat: 'crown',  colors: { hat: 0xffc83d, vest: 0x9b1f2f, shirt: 0xf6efe0, pants: 0x3a2350 } },
  { id: 'gold',     name: 'Goldener Polier', rar: 4, hat: 'helm',  colors: { hat: 0xffd257, vest: 0xffc83d, shirt: 0xd99b1f, pants: 0xb67c12 }, metal: true },
];

export const BOXES = [
  { id: 'werkzeug', name: 'Werkzeugkiste', price: 150, info: 'Eine Lackierung für eine zufällige Waffe' },
  { id: 'spind',    name: 'Spind',         price: 200, info: 'Ein Outfit für deine Figur' },
];
export const START_COINS = 450;
export const REWARD = { killHuman: 15, killBot: 4, win: 120, round: 25 };

/* Item-Kennung: "w<Waffe>.<Lackierung>" oder "o.<Outfit>" */
export function itemInfo(id) {
  const [a, b] = String(id).split('.');
  if (a === 'o') {
    const index = OUTFITS.findIndex((o) => o.id === b);
    return index > 0 ? { id, type: 'outfit', index, name: OUTFITS[index].name, rar: OUTFITS[index].rar } : null;
  }
  const weapon = /^w\d$/.test(a) ? +a[1] : -1, index = PATTERNS.findIndex((p) => p.id === b);
  if (!WEAPONS[weapon] || index < 1) return null;
  return { id, type: 'weapon', weapon, index, name: `${WEAPONS[weapon].name} ${PATTERNS[index].name}`, rar: PATTERNS[index].rar };
}
export const boxItems = (box) => (box === 'spind' ? OUTFITS.slice(1).map((o) => 'o.' + o.id)
  : WEAPONS.flatMap((_w, i) => PATTERNS.slice(1).map((p) => `w${i}.${p.id}`)));

/* Aussehen und Ausrüstung: { char, loadout:[4 Waffen], outfit, skins:[Lackierung je Waffe] }, alles Listenplätze.
   owns(itemId) entscheidet, was erlaubt ist (weglassen = alles). Liefert immer ein gültiges Objekt. */
export function cleanLook(l, owns) {
  const int = (v, n, d) => (Number.isInteger(v) && v >= 0 && v < n ? v : d);
  const out = { char: int(l?.char, CHARS.length, 0), loadout: [], outfit: int(l?.outfit, OUTFITS.length, 0), skins: [] };
  for (let i = 0; i < 4; i++) {
    const w = int(l?.loadout?.[i], WEAPONS.length, -1);
    out.loadout.push(w >= 0 && !out.loadout.includes(w) ? w : -1);
  }
  for (let i = 0; i < 4; i++) if (out.loadout[i] < 0) out.loadout[i] = [...DEFAULT_LOADOUT, 4, 5, 6, 7, 8].find((w) => !out.loadout.includes(w));
  if (out.outfit && owns && !owns('o.' + OUTFITS[out.outfit].id)) out.outfit = 0;
  for (let i = 0; i < WEAPONS.length; i++) {
    const s = int(l?.skins?.[i], PATTERNS.length, 0);
    out.skins.push(s && owns && !owns(`w${i}.${PATTERNS[s].id}`) ? 0 : s);
  }
  return out;
}
