/* Konten: Münzen, Skins, Ausrüstung. Münzen kommen nur aus dem Spiel, nie gegen Geld.
   Gewürfelt wird ausschließlich hier auf dem Server. */
import { readFileSync, writeFileSync, renameSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { randomInt } from 'node:crypto';
import { BOXES, RARITY, START_COINS, REWARD, boxItems, itemInfo, cleanLook } from '../shared/skins.js';

const TOTAL = RARITY.reduce((n, r) => n + r.weight, 0);
// Kiste -> Seltenheit -> Items
const POOLS = new Map(BOXES.map((b) => {
  const pool = RARITY.map(() => []);
  for (const id of boxItems(b.id)) pool[itemInfo(id).rar].push(id);
  return [b.id, pool];
}));

export function roll(boxId) {
  const pool = POOLS.get(boxId);
  let n = randomInt(TOTAL), rar = 0;
  while (n >= RARITY[rar].weight) n -= RARITY[rar++].weight;
  while (rar > 0 && !pool[rar].length) rar--;
  return { item: pool[rar][randomInt(pool[rar].length)], rarity: rar };
}

export class Economy {
  constructor(dir) {
    this.dir = dir;
    this.file = join(dir, 'konten.json');
    this.users = new Map();
    this.timer = null; this.due = 0;
    this.ok = true;       // false = Datei nicht lesbar, dann nichts überschreiben
    let raw = null;
    try { raw = readFileSync(this.file, 'utf8'); } catch (e) {
      if (e.code !== 'ENOENT') { this.ok = false; console.error('Konten nicht lesbar, Skins bleiben aus:', e.message); }
    }
    if (raw === null) return;
    try {
      for (const [uid, u] of Object.entries(JSON.parse(raw))) {
        this.users.set(uid, { coins: Math.max(0, Math.floor(Number(u.coins) || 0)), items: new Set(u.items || []), look: u.look || null, opened: u.opened || 0, free: u.free || 0, gifts: new Set(u.gifts || []) });
      }
    } catch (e) {
      const keep = `${this.file}.kaputt-${Date.now()}`;
      console.error('Konten beschädigt, gesichert als', keep, e.message);
      this.users.clear();
      try { renameSync(this.file, keep); } catch { this.ok = false; }
    }
  }

  get(uid) {
    let u = this.users.get(uid);
    if (!u) this.users.set(uid, u = { coins: START_COINS, items: new Set(), look: null, opened: 0, free: 0, gifts: new Set() });
    return u;
  }

  look(uid) {
    const u = this.get(uid);
    return cleanLook(u.look, (id) => u.items.has(id));
  }
  view(uid) {
    const u = this.get(uid);
    return { coins: u.coins, items: [...u.items], look: this.look(uid), opened: u.opened, free: u.free };
  }
  equip(uid, look) {
    this.get(uid).look = look;
    const clean = this.look(uid);
    this.get(uid).look = clean;
    this.later(1000);
    return clean;
  }

  /* Gratis-Kisten aus anderen Spielen. Jede Reward-Kennung zählt nur einmal, liefert die neuen */
  gift(uid, list) {
    const u = this.get(uid), fresh = list.filter((r) => r.kind === 'box' && !u.gifts.has(r.id));
    for (const r of fresh) { u.gifts.add(r.id); u.free += r.amount; }
    if (fresh.length) this.save();
    return fresh;
  }

  /* Ohne await, dadurch können parallele Anfragen nichts doppelt ausgeben. null = zu wenig Münzen */
  open(uid, boxId) {
    const box = BOXES.find((b) => b.id === boxId), u = this.get(uid);
    if (!box || (!u.free && u.coins < box.price)) return null;
    if (u.free) u.free--; else u.coins -= box.price;
    u.opened++;
    const { item, rarity } = roll(boxId), dup = u.items.has(item), refund = dup ? RARITY[rarity].refund : 0;
    u.items.add(item); u.coins += refund;
    this.later(1000);
    return { item, rarity, dup, refund, coins: u.coins, free: u.free };
  }

  /* Belohnung für eine Meldung der Arena, liefert { add, why } */
  reward(s) {
    let add = 0, why = 'kill';
    if (s.k > 0) add += s.k * (s.bot === false ? REWARD.killHuman : REWARD.killBot);
    if (s.r > 0) { add += REWARD.round; why = 'round'; }
    if (s.s > 0) { add += REWARD.win; why = 'win'; }
    if (add && s.uid) { this.get(s.uid).coins += add; this.later(10000); }
    return { add, why };
  }

  later(ms) {
    const at = Date.now() + ms;
    if (this.timer && this.due <= at) return;
    clearTimeout(this.timer); this.due = at;
    this.timer = setTimeout(() => this.save(), ms).unref();
  }
  save() {
    clearTimeout(this.timer); this.timer = null;
    if (!this.ok) return;
    try {
      mkdirSync(this.dir, { recursive: true });
      const tmp = this.file + '.tmp';
      writeFileSync(tmp, JSON.stringify(Object.fromEntries([...this.users].map(([uid, u]) => [uid, { ...u, items: [...u.items], gifts: [...u.gifts] }]))));
      renameSync(tmp, this.file);
    } catch (e) { console.error('Konten nicht gespeichert:', e.message); this.later(30000); }
  }
}
