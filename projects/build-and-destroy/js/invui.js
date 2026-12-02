import { ITEMS } from './data.js';
import { fillSlots } from './inventory.js';
import { infoRow, infoBtn } from './ui.js';

// Inventar-Fenster (mit Crafting) und Kisten-Fenster (Kiste + eigenes Inventar).
// Ziehen = Stapel nehmen · Rechtsklick = halben Stapel nehmen · Shift-Klick = schnell verschieben · aus dem Fenster ziehen = wegwerfen
export function createInventoryUI({ root, inv, icons, recipes, onCraft, onDropOut, onChange, onClose, fmtCost }) {
  let mode = 'inv', chest = null, opts = {};       // opts (Kisten-Modus): title, label, extra() = Zusatz-Element
  let carried = null, from = null;                  // from = { k: 'inv' | 'chest', i }
  const arr = k => (k === 'chest' ? chest : inv.slots);
  const ghost = document.createElement('div');
  ghost.className = 'inv-ghost'; ghost.hidden = true;
  document.body.append(ghost);

  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  function slotEl(k, i) {
    const s = arr(k)[i], d = el('div', 'islot' + (k === 'inv' && i === inv.sel ? ' sel' : ''));
    d.dataset.k = k; d.dataset.i = i;
    if (k === 'inv' && i < inv.hotbar) d.append(el('span', 'k', String(i + 1)));
    if (s) {
      if (icons[s.type]) { const img = el('img'); img.src = icons[s.type]; img.alt = ''; img.draggable = false; d.append(img); }
      d.append(el('span', 'nm', ITEMS[s.type].name));
      if (ITEMS[s.type].max > 1) d.append(el('span', 'c', String(s.count)));
      d.title = `${ITEMS[s.type].name} ${s.count}/${ITEMS[s.type].max}`;
    }
    return d;
  }
  function grid(k, a, b, cls = 'inv-grid') { const g = el('div', cls); for (let i = a; i < b; i++) g.append(slotEl(k, i)); return g; }

  function render() {
    if (root.hidden) return;
    const head = el('div', 'inv-head');
    const ib = infoBtn('inv:' + mode, mode === 'chest' ? 'Ziehen = verschieben · Rechtsklick = halber Stapel · Shift-Klick = zwischen hier und Inventar · rausziehen = wegwerfen' : 'Ziehen = verschieben · Rechtsklick = halber Stapel · Shift-Klick = Hotbar/Rucksack · rausziehen = wegwerfen');
    head.append(el('h2', null, mode === 'chest' ? opts.title || 'Kiste' : 'Inventar'), ib.btn);
    const close = el('button', 'shop-close', mode === 'chest' ? 'Schließen (F)' : 'Schließen (E)'); close.type = 'button';
    close.addEventListener('click', onClose);
    head.append(close);

    const left = el('div', 'inv-left');
    const body = el('div', 'inv-body' + (mode === 'chest' ? ' chest' : ''));
    if (mode === 'chest') {
      const cl = el('div', 'inv-left');
      cl.append(el('h3', null, opts.label || 'Kiste'), grid('chest', 0, chest.length));
      if (opts.extra) cl.append(opts.extra());
      body.append(cl);
    }
    left.append(el('h3', null, 'Rucksack'), grid('inv', inv.hotbar, inv.size), el('h3', null, 'Hotbar'), grid('inv', 0, inv.hotbar));
    body.append(left);

    if (mode === 'inv') {
      const right = el('div', 'inv-craft');
      let group = null;
      for (const r of recipes()) {
        if (r.group !== group) { group = r.group; right.append(el('h3', null, group ? `Herstellen · ${group}` : 'Herstellen')); }
        const b = el('button', 'craft-item' + (r.locked ? ' locked' : '')); b.type = 'button';
        b.disabled = r.locked || !(r.afford ?? inv.has(r.cost));
        if (icons[r.give.item]) { const img = el('img'); img.src = icons[r.give.item]; img.alt = ''; b.append(img); }
        b.append(el('span', 'n', r.name), el('span', 'p', r.locked ? 'gesperrt' : fmtCost(r.cost)));
        b.addEventListener('click', () => { onCraft(r); render(); });
        right.append(infoRow(b, 'craft:' + r.name, r.info || ''));
      }
      body.append(right);
    }
    root.replaceChildren(head, ib.pop, body);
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
    const a = arr(from.k), s = a[from.i];
    if (!s) a[from.i] = carried;
    else if (s.type === carried.type) s.count += carried.count;
    else { const left = fillSlots(a, carried.type, carried.count); if (left) onDropOut({ type: carried.type, count: left }); }
    carried = null;
  }
  function placeAt(k, j) {
    const a = arr(k), t = a[j], max = ITEMS[carried.type].max;
    if (!t) { a[j] = carried; carried = null; return; }
    if (t.type === carried.type) {
      const n = Math.min(carried.count, max - t.count);
      t.count += n; carried.count -= n;
      if (carried.count <= 0) carried = null; else putBack();
      return;
    }
    // Tauschen
    a[j] = carried; carried = t;
    const fa = arr(from.k);
    if (!fa[from.i]) { fa[from.i] = carried; carried = null; } else putBack();
  }
  // Shift-Klick: Kiste <-> Inventar bzw. Hotbar <-> Rucksack
  function quickMove(k, i) {
    if (mode !== 'chest') return inv.quickMove(i);
    const a = arr(k), s = a[i]; if (!s) return;
    a[i] = null;
    const left = k === 'chest' ? inv.add(s.type, s.count) : fillSlots(chest, s.type, s.count);
    if (left > 0) { if (!a[i]) a[i] = { type: s.type, count: left }; else fillSlots(a, s.type, left); }
  }

  root.addEventListener('contextmenu', e => e.preventDefault());
  root.addEventListener('pointerdown', e => {
    const d = e.target.closest('.islot'); if (!d) return;
    const k = d.dataset.k, i = Number(d.dataset.i), a = arr(k), s = a[i];
    e.preventDefault();
    if (!s) return;
    if (e.shiftKey && e.button === 0) { quickMove(k, i); render(); onChange(); return; }
    from = { k, i };
    if (e.button === 2 && s.count > 1) {
      const half = Math.ceil(s.count / 2);
      carried = { type: s.type, count: half }; s.count -= half;
    } else { carried = s; a[i] = null; }
    showGhost(e.clientX, e.clientY);
    render();
  });
  document.addEventListener('pointermove', e => { if (carried) showGhost(e.clientX, e.clientY); });
  document.addEventListener('pointerup', e => {
    if (!carried) return;
    const d = slotAt(e.clientX, e.clientY);
    if (d) placeAt(d.dataset.k, Number(d.dataset.i));
    else if (!root.contains(document.elementFromPoint(e.clientX, e.clientY))) { onDropOut(carried); carried = null; }
    else putBack();
    showGhost(0, 0); render(); onChange();
  });

  return {
    render,
    open(m, chestSlots = null, o = {}) { mode = m; chest = chestSlots; opts = o; render(); },
    cancel() { putBack(); showGhost(0, 0); },
    get mode() { return mode; },
  };
}
