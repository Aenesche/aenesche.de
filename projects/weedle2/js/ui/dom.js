// Kleine DOM-Helfer. Setter schreiben nur, wenn sich der Wert geändert hat.
import { iconURL } from '../art.js';

export function el(tag, cls, ...kids) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (tag === 'button') n.type = 'button';
  for (const k of kids) if (k != null) n.append(k);
  return n;
}

export function icon(name, size = 24, cls = '') {
  const n = el('img', 'ic ' + cls);
  n.alt = '';
  n.draggable = false;
  n.width = n.height = size;
  setIcon(n, name);
  return n;
}

export function setIcon(img, name) {
  if (img._icon === name) return;
  img._icon = name;
  try { img.src = iconURL(name, 128); } catch { img.removeAttribute('src'); }
}

export const nb = s => String(s ?? '').replace(/(\d) (?=%|Std|min|s\b)/g, '$1\u00a0');   // Zahl und Einheit zusammenhalten
export function txt(n, s) {
  s = String(s);
  if (n._t !== s) { n._t = s; n.textContent = s; }
}
export function flag(n, cls, on) {
  on = !!on;
  const k = '_f' + cls;
  if (n[k] !== on) { n[k] = on; n.classList.toggle(cls, on); }
}
export function hide(n, on) { if (n.hidden !== !!on) n.hidden = !!on; }
export function attr(n, k, v) {
  v = String(v);
  if (n.getAttribute(k) !== v) n.setAttribute(k, v);
}
// Balken 0..1, auf halbe Prozent gerundet
export function fill(bar, p) {
  const v = Math.round(Math.max(0, Math.min(1, p || 0)) * 200) / 200;
  if (bar._p !== v) { bar._p = v; bar.firstChild.style.transform = `scaleX(${v})`; }
}
export const bar = (cls = '') => el('div', 'bar ' + cls, el('i'));

// Preis-Knopf mit fester Breite
export function priceBtn(kind = 'coin') {
  const label = el('span', 'num');
  const ic = icon(kind, 20);
  const b = el('button', 'btn buy', ic, label);
  b.set = (text, can, withIcon = true) => {
    txt(label, text); flag(b, 'go', can); hide(ic, !withIcon);
    attr(b, 'aria-disabled', !can);
  };
  return b;
}

// Gedrückthalten wiederholt fn, bis fn false liefert
export function holdable(btn, fn) {
  let t = 0, pid = null;
  const stop = () => { clearTimeout(t); t = 0; pid = null; };
  btn.addEventListener('pointerdown', e => {
    if (e.button || pid !== null) return;
    pid = e.pointerId;
    try { btn.setPointerCapture(pid); } catch { /* egal */ }
    if (!fn(false)) return stop();
    let wait = 150;
    const again = () => {
      if (!fn(true)) return stop();
      wait = Math.max(45, wait * 0.9);
      t = setTimeout(again, wait);
    };
    t = setTimeout(again, 380);
  });
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) btn.addEventListener(ev, stop);
  window.addEventListener('blur', stop);
  btn.addEventListener('click', e => { if (e.detail === 0) fn(false); }); // Tastatur, Screenreader
}
