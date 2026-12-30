/* Wo die Touch-Knöpfe liegen. x und y zählen von der rechten unteren Ecke bis zur
   Knopfmitte. Verschobene Knöpfe stehen als Anteil des Bildschirms in den Einstellungen. */
const PADS = {
  fire: [122, 112, 88], jump: [42, 80, 62], crouch: [108, 38, 60], zoom: [42, 152, 56],
  ability: [198, 66, 60], ult: [206, 138, 60], nade: [148, 194, 52], reload: [80, 210, 52],
};
const $ = (q) => document.querySelector(q);
const inset = (n) => parseFloat(getComputedStyle(document.documentElement).getPropertyValue(n)) || 0;

export function layoutTouch(t) {
  const box = $('#touchui'), w = innerWidth, h = innerHeight;
  // Tablets haben längere Wege: dort alles etwas größer
  const k = t.size * Math.max(1, Math.min(1.2, h / 640));
  const pad = { l: inset('--sl'), r: inset('--sr'), b: inset('--sb') };
  box.style.setProperty('--ta', t.alpha);
  let near = 1e9;
  for (const n in PADS) {
    const [x0, y0, s0] = PADS[n], s = s0 * k, b = box.querySelector(`[data-t=${n}]`), p = t.pos[n];
    let x = p ? p[0] * w : t.left ? pad.l + x0 * k : w - pad.r - x0 * k, y = p ? p[1] * h : h - pad.b - y0 * k;
    x = Math.max(s / 2 + 4, Math.min(w - s / 2 - 4, x)); y = Math.max(s / 2 + 4, Math.min(h - s / 2 - 4, y));
    Object.assign(b.style, { left: x - s / 2 + 'px', top: y - s / 2 + 'px', width: s + 'px', height: s + 'px' });
    if (!p && y > h - 110) near = Math.min(near, t.left ? w - x - s / 2 : x - s / 2);
  }
  // Leben und Waffen in die Lücke zwischen Stick und Knöpfen
  if (near > 1e8) near = w - 230;
  const stick = 176 + (t.left ? pad.r : pad.l), room = Math.max(150, near - 10 - stick), bw = Math.min(340, room);
  const c = Math.max(stick + bw / 2, Math.min(near - 10 - bw / 2, w / 2));
  const st = document.body.style;
  st.setProperty('--bw', bw + 'px'); st.setProperty('--bx', (t.left ? w - c : c) + 'px');
  document.body.classList.toggle('lefty', !!t.left);
}

/* Knöpfe mit dem Finger oder der Maus verschieben */
export function editTouch(t, save, done) {
  const box = $('#touchui'), ed = $('#editor'), hud = $('#hud'), was = hud.hidden, touch = document.body.classList.contains('touch');
  document.body.classList.add('editing', 'touch'); ed.hidden = false; hud.hidden = false; layoutTouch(t);
  let drag = null;
  const down = (e) => {
    const b = e.target.closest('[data-t]'); if (!b || b.dataset.t === 'use') return;
    const r = b.getBoundingClientRect(); drag = { b, n: b.dataset.t, dx: e.clientX - r.left - r.width / 2, dy: e.clientY - r.top - r.height / 2, id: e.pointerId };
    b.classList.add('down'); e.preventDefault(); e.stopPropagation();
  };
  const move = (e) => { if (!drag || e.pointerId !== drag.id) return; t.pos[drag.n] = [(e.clientX - drag.dx) / innerWidth, (e.clientY - drag.dy) / innerHeight].map((v) => Math.round(v * 1e3) / 1e3); layoutTouch(t); };
  const up = (e) => { if (!drag || e.pointerId !== drag.id) return; drag.b.classList.remove('down'); drag = null; save(); };
  box.addEventListener('pointerdown', down); addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', up);
  $('#ed-reset').onclick = () => { for (const k in t.pos) delete t.pos[k]; layoutTouch(t); save(); };
  $('#ed-done').onclick = () => {
    box.removeEventListener('pointerdown', down); removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', up);
    ed.hidden = true; hud.hidden = was; document.body.classList.remove('editing'); document.body.classList.toggle('touch', touch); done?.();
  };
}
