import { ITEMS, INVENTORY, START_ITEMS } from './data.js';

// Allgemein für jede Slot-Liste (Inventar, Kiste): erst vorhandene Stapel auffüllen, dann leere Slots. Rückgabe: Rest.
export function fillSlots(slots, type, n, order = [...slots.keys()]) {
  const max = ITEMS[type].max;
  for (const i of order) {
    if (n <= 0) break;
    const s = slots[i];
    if (s && s.type === type && s.count < max) { const k = Math.min(n, max - s.count); s.count += k; n -= k; }
  }
  for (const i of order) {
    if (n <= 0) break;
    if (!slots[i]) { const k = Math.min(n, max); slots[i] = { type, count: k }; n -= k; }
  }
  return n;
}
export const slotRoom = (slots, type) => slots.reduce((r, s) => r + (!s ? ITEMS[type].max : s.type === type ? ITEMS[type].max - s.count : 0), 0);
// Ein Item aus dem ersten belegten Slot nehmen
export function takeFirst(slots) {
  for (let i = 0; i < slots.length; i++) {
    const s = slots[i]; if (!s) continue;
    s.count--; const type = s.type;
    if (s.count <= 0) slots[i] = null;
    return type;
  }
  return null;
}

// Inventar: Slots 0-4 = Hotbar, 5-14 = Rucksack. Jeder Slot hält eine Item-Sorte bis ITEMS[type].max.
export function createInventory() {
  const N = INVENTORY.slots, H = INVENTORY.hotbar;
  const slots = Array.from({ length: N }, () => null);   // { type, count } | null
  let sel = 0;

  const fill = (type, n, order) => fillSlots(slots, type, n, order);
  const all = [...slots.keys()];
  const add = (type, n = 1) => fill(type, n, all);
  const count = type => slots.reduce((s, x) => s + (x && x.type === type ? x.count : 0), 0);
  // Nimmt bis zu n Stück, zuerst aus dem gewählten Slot. Rückgabe: wie viele genommen wurden.
  function take(type, n = 1) {
    let got = 0;
    for (const i of [sel, ...all.filter(i => i !== sel)]) {
      const s = slots[i];
      if (!s || s.type !== type) continue;
      const k = Math.min(n - got, s.count);
      s.count -= k; got += k;
      if (s.count <= 0) slots[i] = null;
      if (got >= n) break;
    }
    return got;
  }
  const has = cost => Object.entries(cost).every(([k, v]) => count(k) >= v);
  const pay = cost => { for (const [k, v] of Object.entries(cost)) take(k, v); };
  const room = type => slotRoom(slots, type);
  function dropSelected(whole) {
    const s = slots[sel]; if (!s) return null;
    const n = whole ? s.count : 1;
    s.count -= n;
    if (s.count <= 0) slots[sel] = null;
    return { type: s.type, count: n };
  }
  // Shift-Klick: Stapel zwischen Hotbar und Rucksack verschieben
  function quickMove(i) {
    const s = slots[i]; if (!s) return;
    slots[i] = null;
    const target = i < H ? all.slice(H) : all.slice(0, H);
    const left = fill(s.type, s.count, target);
    if (left > 0) { if (!slots[i]) slots[i] = { type: s.type, count: left }; else fill(s.type, left, all); }
  }

  for (const it of START_ITEMS) add(it.type, it.count);

  return {
    slots, size: N, hotbar: H, add, count, take, has, pay, room, dropSelected, quickMove,
    get sel() { return sel; },
    select(i) { sel = ((i % H) + H) % H; },
    get held() { return slots[sel]?.type || null; },
  };
}
