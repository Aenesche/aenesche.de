/* Einstellungen: laden, speichern, Seite bauen. Dazu die Kurzanleitung beim ersten Besuch. */
import { ACTIONS, FIXED, bindings, keyLabel, keyOf } from './keys.js';
import { editTouch, layoutTouch } from './touchlayout.js';
import { $, el, de, store } from './dom.js';

const KEY = 'bruchbude.settings';
const DEFAULTS = {
  sens: 1, fov: 85, volume: 0.45, quality: 'auto', invertY: false, touchFire: true, camRoll: true,
  controls: 'auto', touch: { left: false, size: 1, alpha: 0.75, sens: 1, pos: {} }, keys: {},
};
export function loadSettings() {
  const s = structuredClone(DEFAULTS), saved = store.get(KEY, {});
  for (const k in DEFAULTS) {
    if (typeof saved[k] !== typeof DEFAULTS[k] || saved[k] === null) continue;
    if (k === 'touch') { for (const t in DEFAULTS.touch) if (typeof saved.touch[t] === typeof DEFAULTS.touch[t] && saved.touch[t]) s.touch[t] = saved.touch[t]; } else s[k] = saved[k];
  }
  if (!['auto', 'touch', 'desktop'].includes(s.controls)) s.controls = 'auto';
  for (const k in s.touch.pos) if (!Array.isArray(s.touch.pos[k]) || !s.touch.pos[k].every(Number.isFinite)) delete s.touch.pos[k];
  return s;
}

export function buildSettings(ui) {
  const f = $('settings'), s = ui.settings, hasTouch = navigator.maxTouchPoints > 0;
  f.onsubmit = (e) => e.preventDefault();
  const save = () => { store.set(KEY, s); ui.h.settings?.(s); ui.onInput?.(); ui.keyCaps(); show(); };
  const group = (sub, title, ...kids) => { const g = el('fieldset', '', el('legend', '', title), ...kids); g.dataset.sub = sub; f.append(g); return g; };
  let n = 0;
  const range = (o, key, label, min, max, step, fmt) => {
    const id = 'set-' + n++, l = el('label', '', label), r = el('input'), out = el('output', '', fmt(o[key]));
    Object.assign(r, { type: 'range', min, max, step, id }); r.value = o[key]; l.htmlFor = id;
    r.oninput = () => { o[key] = +r.value; out.textContent = fmt(o[key]); save(); };
    return el('div', 'opt', l, r, out);
  };
  const seg = (o, key, label, opts) => {
    const box = el('div', 'seg'); box.setAttribute('role', 'radiogroup'); box.setAttribute('aria-label', label);
    const mark = () => { for (const b of box.children) { const on = b.dataset.v === String(o[key]); b.classList.toggle('on', on); b.setAttribute('aria-checked', on); } };
    box.append(...opts.map(([v, t]) => { const b = el('button', '', t); b.type = 'button'; b.dataset.v = String(v); b.setAttribute('role', 'radio'); b.onclick = () => { o[key] = v; mark(); save(); }; return b; }));
    mark(); return el('div', 'opt wide', el('span', '', label), box);
  };
  const yes = (o, key, label, a = 'An', b = 'Aus') => seg(o, key, label, [[true, a], [false, b]]);
  const button = (text, fn) => { const b = el('button', 'plain', text); b.type = 'button'; b.onclick = fn; return b; };
  const x = (v) => de(v, 2), pc = (v) => Math.round(v * 100) + '%';

  group('ctrl', 'Steuerung', seg(s, 'controls', 'Gesteuert wird mit', [['auto', 'Automatisch'], ['desktop', 'Maus & Tasten'], ['touch', 'Touch']]),
    el('p', '', 'Automatisch nimmt, was du zuletzt benutzt hast.'), button('Kurzanleitung zeigen', () => showGuide(ui)));
  const touch = group('ctrl', 'Touch', range(s.touch, 'sens', 'Umsehen', 0.3, 2.5, 0.05, x), range(s.touch, 'size', 'Knopfgröße', 0.8, 1.35, 0.05, pc), range(s.touch, 'alpha', 'Deckkraft', 0.3, 1, 0.05, pc),
    seg(s.touch, 'left', 'Knöpfe', [[false, 'Rechts'], [true, 'Links']]), yes(s, 'touchFire', 'Von selbst feuern'), button('Knöpfe verschieben', () => editTouch(s.touch, save, () => { ui.onInput?.(); })));
  const mouse = group('ctrl', 'Maus', range(s, 'sens', 'Empfindlichkeit', 0.2, 3, 0.05, x), yes(s, 'invertY', 'Hoch und runter tauschen'));
  const keys = group('ctrl', 'Tasten');
  // Tasten: antippen, dann neue Taste drücken
  let wait = null;
  const drawKeys = () => {
    const map = bindings(s.keys);
    const list = ACTIONS.map((a) => {
      const c = keyOf(s.keys, a.id), b = el('button', wait === a.id ? 'wait' : map.get(c)?.id !== a.id ? 'clash' : '', wait === a.id ? 'Taste drücken' : keyLabel(c));
      b.type = 'button'; b.setAttribute('aria-label', `${a.name}: ${keyLabel(c)}, ändern`); b.onclick = () => { wait = wait === a.id ? null : a.id; drawKeys(); };
      return el('div', 'keyrow', el('span', '', a.name), b);
    });
    keys.replaceChildren(el('legend', '', 'Tasten'), ...list, el('p', '', 'Fest: Maus links schießt, rechts zielt, 1-4 oder Mausrad wechselt die Waffe, Esc ist Pause, F2 die Server-Anzeige.'));
    if (Object.keys(s.keys).length) keys.append(button('Tasten zurücksetzen', () => { s.keys = {}; save(); drawKeys(); }));
  };
  addEventListener('keydown', (e) => {
    if (!wait) return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (e.code !== 'Escape' && !FIXED.test(e.code)) {
      const a = ACTIONS.find((q) => q.id === wait);
      // Wem die Taste vorher gehörte, der bekommt die alte
      const other = ACTIONS.find((q) => q !== a && keyOf(s.keys, q.id) === e.code), old = keyOf(s.keys, a.id);
      if (e.code === a.key) delete s.keys[a.id]; else s.keys[a.id] = e.code;
      if (other) s.keys[other.id] = old;
      save();
    }
    wait = null; drawKeys();
  }, true);
  drawKeys();

  group('view', 'Bild', range(s, 'fov', 'Sichtfeld', 65, 110, 1, (v) => v + '°'), seg(s, 'quality', 'Grafik', [['auto', 'Auto'], ['low', 'Niedrig'], ['mid', 'Mittel'], ['high', 'Hoch']]), yes(s, 'camRoll', 'Kamera neigt sich beim Rutschen'));
  group('view', 'Ton', range(s, 'volume', 'Lautstärke', 0, 1, 0.05, pc));
  const show = () => {
    touch.hidden = s.controls === 'desktop' || (s.controls === 'auto' && !hasTouch);
    mouse.hidden = keys.hidden = s.controls === 'touch' || (s.controls === 'auto' && hasTouch && !matchMedia('(any-pointer: fine)').matches);
  };
  show(); layoutTouch(s.touch);
}

/* Kurzanleitung, passend zum Gerät */
export function showGuide(ui, first) {
  const g = $('guide'), s = ui.settings, touch = s.controls === 'touch' || (s.controls === 'auto' && matchMedia('(pointer: coarse)').matches);
  const k = (id) => el('kbd', '', keyLabel(keyOf(s.keys, id))), kb = (t) => el('kbd', '', t);
  const row = (keys, text) => el('div', '', el('span', '', ...keys), el('p', '', text));
  const rows = touch
    ? [row([kb('Links ziehen')], 'Laufen'), row([kb('Rechts ziehen')], s.touchFire ? 'Umsehen. Hast du jemanden im Visier, feuerst du von selbst.' : 'Umsehen. Geht auch, während du einen Knopf hältst.'), row([kb('Pfeil runter')], 'Im Lauf oder im Sprung drücken: Du rutschst.'), row([kb('E'), kb('X')], 'Fähigkeit und Ultimate deiner Figur')]
    : [row([k('fwd'), k('left'), k('back'), k('right')], 'Laufen. Umsehen und schießen mit der Maus, rechte Taste zielt.'), row([k('crouch')], 'Im Lauf oder im Sprung drücken: Du rutschst.'), row([k('ability'), k('ult')], 'Fähigkeit und Ultimate deiner Figur'), row([k('reload'), k('nade'), k('use')], 'Nachladen, Granate, Waffe aufheben')];
  const ok = el('button', 'go', first ? 'Alles klar' : 'Fertig'), all = el('button', '', 'Steuerung anpassen');
  const close = () => { g.hidden = true; store.set('bruchbude.guide', 1); };
  ok.onclick = close; all.onclick = () => { close(); ui.go('set', 'ctrl'); };
  g.replaceChildren(el('div', '', el('h2', '', first ? 'Kurz erklärt' : 'Steuerung'), ...rows, el('p', 'tip', 'Tipp: Schieß die Stützen weg, dann kommt das Haus runter.'), el('div', 'row', ok, first ? all : null)));
  g.hidden = false; if (!touch) ok.focus();
}
