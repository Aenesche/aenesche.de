import { ITEMS, INVENTORY, START_ITEMS } from './data.js';

// Freie Inventar-Slots: jeder Slot hält eine Item-Sorte bis zu ITEMS[type].max Stück
export function createInventory() {
  const slots = Array.from({ length: INVENTORY.slots }, () => null);   // { type, count } | null
  let sel = 0;

  // Fügt so viel wie möglich hinzu (erst auf vorhandene Stapel, dann in leere Slots). Rückgabe: was nicht passt.
  function add(type, n = 1) {
    const max = ITEMS[type].max;
    for (const s of slots) {
      if (n <= 0) break;
      if (s && s.type === type && s.count < max) { const k = Math.min(n, max - s.count); s.count += k; n -= k; }
    }
    for (let i = 0; i < slots.length && n > 0; i++) {
      if (!slots[i]) { const k = Math.min(n, max); slots[i] = { type, count: k }; n -= k; }
    }
    return n;
  }
  const count = type => slots.reduce((s, x) => s + (x && x.type === type ? x.count : 0), 0);
  // Nimmt bis zu n Stück, zuerst aus dem gewählten Slot. Rückgabe: wie viele genommen wurden.
  function take(type, n = 1) {
    let got = 0;
    const order = [sel, ...slots.keys()].filter((v, i, a) => a.indexOf(v) === i);
    for (const i of order) {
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
  // Passt eine Menge noch rein?
  function room(type) {
    const max = ITEMS[type].max;
    return slots.reduce((r, s) => r + (!s ? max : s.type === type ? max - s.count : 0), 0);
  }
  function dropSelected(all) {
    const s = slots[sel]; if (!s) return null;
    const n = all ? s.count : 1;
    s.count -= n;
    const out = { type: s.type, count: n };
    if (s.count <= 0) slots[sel] = null;
    return out;
  }

  for (const it of START_ITEMS) add(it.type, it.count);

  return {
    slots, add, count, take, has, pay, room, dropSelected,
    get sel() { return sel; },
    select(i) { sel = (i + slots.length) % slots.length; },
    get held() { return slots[sel]?.type || null; },
  };
}
