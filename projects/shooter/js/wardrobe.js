/* Wer trägt was: Farben und Hut aus Charakter und Outfit. */
import * as THREE from 'three';
import { CHARS } from '../shared/const.js';
import { OUTFITS } from '../shared/skins.js';

// Dienstkleidung je Charakter (Mira, Juri, Ilse, Tarek, Wanda)
const BASE = [
  { hat: 0xc65a3a, vest: 0xd9683f, shirt: 0xe6dcc6, pants: 0x5f6f80, skin: 0xe8b48c, w: 1.12, h: 0.96 },
  { hat: 0xf4f1e6, vest: 0xf2b51d, shirt: 0x3a4148, pants: 0x2c3a52, skin: 0xf0c8a4, w: 0.95, h: 1.06 },
  { hat: 0xd8432f, vest: 0xd8432f, shirt: 0x26282d, pants: 0x4a3b34, skin: 0xf3cda9, w: 0.95, h: 0.99 },
  { hat: 0x2c8fc4, vest: 0x2c8fc4, shirt: 0xf0efe8, pants: 0x3b4450, skin: 0xb97a4e, w: 1.0, h: 1.02 },
  { hat: 0x7d52c4, vest: 0x7d52c4, shirt: 0xf3eef8, pants: 0xe9e4da, skin: 0x7a4a30, w: 1.05, h: 1.0 },
];
const HAT_BOT = 0xffc31a;
export const HATS = ['helm', 'cap', 'cone', 'crown', 'bucket', 'beanie', 'tophat'];
const cache = new Map(), C = (x) => new THREE.Color(x);

export function lookOf(char, outfit, bot) {
  const key = char * 100 + outfit + (bot ? 10000 : 0);
  let l = cache.get(key);
  if (l) return l;
  const b = BASE[char] || BASE[0], o = OUTFITS[outfit] || OUTFITS[0], c = o.colors || b;
  l = {
    hat: C(!o.colors && bot ? HAT_BOT : c.hat), vest: C(c.vest), shirt: C(c.shirt), pants: C(c.pants), skin: C(bot ? 0xffffff : b.skin),
    own: C(CHARS[char] ? CHARS[char].color : 0xffffff), w: b.w, h: b.h, hatIx: HATS.indexOf(o.hat), fx: o.glow ? 1 : o.metal ? 2 : 0,
  };
  cache.set(key, l);
  return l;
}
