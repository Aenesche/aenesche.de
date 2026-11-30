import { ITEMS } from './data.js';

// Inventar-Fenster: Slots per Drag & Drop verschieben, Crafting rechts daneben.
// Ziehen = Stapel nehmen · Rechtsklick = halben Stapel nehmen · Shift-Klick = Hotbar <-> Rucksack · aus dem Fenster ziehen = wegwerfen
export function createInventoryUI({ root, inv, icons, recipes, onCraft, onDropOut, onChange, onClose, fmtCost }) {
  let carried = null, from = -1;
  const ghost = document.createElement('div');
  ghost.className = 'inv-ghost'; ghost.hidden = true;
  document.body.append(ghost);

  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  function slotEl(i) {
    const s = inv.slots[i], d = el('div', 'islot' + (i === inv.sel ? ' sel' : ''));
    d.dataset.i = i;
    if (i < inv.hotbar) d.append(el('span', 'k', String(i + 1)));
    if (s) {
      if (icons[s.type]) { const img = el('img'); img.src = icons[s.type]; img.alt = ''; img.draggable = false; d.append(img); }
      d.append(el('span', 'nm', ITEMS[s.type].name));
      if (ITEMS[s.type].max > 1) d.append(el('span', 'c', String(s.count)));
      d.title = `${ITEMS[s.type].name} ${s.count}/${ITEMS[s.type].max}`;
    }
    return d;
  }

  function render() {
    if (root.hidden) return;
    const head = el('div', 'inv-head');
    head.append(el('h2', null, 'Inventar'), el('span', 'inv-tip', 'Ziehen = verschieben · Rechtsklick = halber Stapel · Shift-Klick = Hotbar/Rucksack · rausziehen = wegwerfen'));
    const close = el('button', 'shop-close', 'Schließen (E)'); close.type = 'button';
    close.addEventListener('click', onClose);
    head.append(close);

    const left = el('div', 'inv-left');
    left.append(el('h3', null, 'Rucksack'));
    const bag = el('div', 'inv-grid');
    for (let i = inv.hotbar; i < inv.size; i++) bag.append(slotEl(i));
    left.append(bag, el('h3', null, 'Hotbar'));
    const bar = el('div', 'inv-grid');
    for (let i = 0; i < inv.hotbar; i++) bar.append(slotEl(i));
    left.append(bar);

    const right = el('div', 'inv-craft');
    right.append(el('h3', null, 'Herstellen'));
    for (const r of recipes()) {
      const b = el('button', 'craft-item' + (r.locked ? ' locked' : '')); b.type = 'button';
      b.disabled = r.locked || !inv.has(r.cost);
      if (icons[r.give.item]) { const img = el('img'); img.src = icons[r.give.item]; img.alt = ''; b.append(img); }
      b.append(el('span', 'n', r.name), el('span', 'p', r.locked ? 'Bauplan im Shop' : fmtCost(r.cost)));
      b.addEventListener('click', () => { onCraft(r); render(); });
      right.append(b);
    }
    const body = el('div', 'inv-body'); body.append(left, right);
    root.replaceChildren(head, body);
  }

  // ---------- Ziehen & Ablegen ----------
  const slotAt = (x, y) => document.elementFromPoint(x, y)?.closest?.('.islot');
  function showGhost(x, y) {
    if (!carried) { ghost.hidden = true; return; }
    ghost.hidden = false;
    ghost.replaceChildren();
    if (icons[carried.type]) { const img = document.createElement('img'); img.src = icons[carried.type]; ghost.append(img); }
    const c = document.createElement('span'); c.textContent = carried.count > 1 ? carried.count : ''; ghost.append(c);
    ghost.style.transform = `translate(${x - 28}px, ${y - 28}px)`;
  }
  function putBack() {
    if (!carried) return;
    const s = inv.slots[from];
    if (!s) inv.slots[from] = carried;
    else if (s.type === carried.type) s.count += carried.count;
    else { const left = inv.add(carried.type, carried.count); if (left) onDropOut({ type: carried.type, count: left }); }
    carried = null;
  }
  function placeAt(j) {
    const t = inv.slots[j], max = ITEMS[carried.type].max;
    if (!t) { inv.slots[j] = carried; carried = null; return; }
    if (t.type === carried.type) {
      const k = Math.min(carried.count, max - t.count);
      t.count += k; carried.count -= k;
      if (carried.count <= 0) carried = null; else putBack();
      return;
    }
    // Tauschen
    inv.slots[j] = carried; carried = t;
    if (!inv.slots[from]) { inv.slots[from] = carried; carried = null; }
    else putBack();
  }

  root.addEventListener('contextmenu', e => e.preventDefault());
  root.addEventListener('pointerdown', e => {
    const d = e.target.closest('.islot'); if (!d) return;
    const i = Number(d.dataset.i), s = inv.slots[i];
    e.preventDefault();
    if (!s) return;
    if (e.shiftKey && e.button === 0) { inv.quickMove(i); render(); onChange(); return; }
    from = i;
    if (e.button === 2 && s.count > 1) {
      const half = Math.ceil(s.count / 2);
      carried = { type: s.type, count: half }; s.count -= half;
    } else { carried = s; inv.slots[i] = null; }
    showGhost(e.clientX, e.clientY);
    render();
  });
  document.addEventListener('pointermove', e => { if (carried) showGhost(e.clientX, e.clientY); });
  document.addEventListener('pointerup', e => {
    if (!carried) return;
    const d = slotAt(e.clientX, e.clientY);
    if (d) placeAt(Number(d.dataset.i));
    else if (!root.contains(document.elementFromPoint(e.clientX, e.clientY))) { onDropOut(carried); carried = null; }
    else putBack();
    showGhost(0, 0); render(); onChange();
  });

  return { render, cancel() { putBack(); showGhost(0, 0); } };
}
