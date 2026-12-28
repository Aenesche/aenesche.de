// Nando-Dialog (Schreibmaschine) und mittige Dialoge
import { el, icon } from './dom.js';

export function createTalk(app) {
  const text = el('p');
  const more = el('span', 'more', 'Weiter');
  const box = el('div', 'talkbox', icon('nando', 84, 'face'), el('div', 'say', el('strong', '', 'Tío Nando'), text, more));
  const root = el('button', 'talk', box);
  root.hidden = true;
  let queue = [], line = '', shown = 0, acc = 0, after = null;

  function start() {
    line = queue.shift(); shown = 0; acc = 0;
    root.hidden = false;
    // Höhe steht sofort fest, der Rest der Zeile ist nur unsichtbar
    text.replaceChildren(el('span'), el('span', 'rest', line));
    root.setAttribute('aria-label', `Tío Nando: ${line} Weiter`);
    more.style.visibility = 'hidden';
    if (app.settings.reduced) all();
  }
  function paint() {
    text.firstChild.textContent = line.slice(0, shown);
    text.lastChild.textContent = line.slice(shown);
    if (shown >= line.length) more.style.visibility = '';
  }
  const all = () => { shown = line.length; paint(); };
  function end() { queue = []; root.hidden = true; const f = after; after = null; f?.(); }
  root.onclick = () => {
    app.audio?.unlock?.();
    if (shown < line.length) return all();
    if (queue.length) { app.click(); start(); } else end();
  };
  return {
    root, end,
    get open() { return !root.hidden; },
    say(lines, done) {
      lines = (Array.isArray(lines) ? lines : [lines]).filter(Boolean);
      if (!lines.length) return done?.();
      queue.push(...lines);
      if (done) { const p = after; after = () => { p?.(); done(); }; }
      if (root.hidden) { start(); root.focus({ preventScroll: true }); }
    },
    update(dt) {
      if (root.hidden || shown >= line.length) return;
      acc += dt * 42;
      if (acc < 1) return;
      const before = shown;
      shown = Math.min(line.length, shown + Math.floor(acc));
      acc %= 1;
      paint();
      if (Math.floor(before / 3) !== Math.floor(shown / 3) && line[shown - 1] !== ' ') app.audio?.blip?.();
    },
  };
}

// buttons: [{label, icon, kind, note, run}] - run()===false lässt den Dialog offen
export function openModal(app, { icon: ic, title, text, body, buttons, onClose, dismiss = true }) {
  const h = el('h2', '', title);
  h.id = 'dlg' + Math.random().toString(36).slice(2, 7);
  const row = el('div', 'stack');
  const box = el('div', 'dialog', ic ? icon(ic, 72, 'top') : null, h, text ? el('p', '', text) : null, body, row);
  const root = el('div', 'modal', box);
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-labelledby', h.id);
  const back = document.activeElement;
  let open = true;
  const close = () => {
    if (!open) return;
    open = false;
    root.remove();
    app.modals.splice(app.modals.indexOf(api), 1);
    app.setInert();
    onClose?.();
    if (!app.modals.length && back?.isConnected && back !== document.body) back.focus({ preventScroll: true });
  };
  const api = { root, close, dismiss, row };
  for (const b of buttons) {
    const n = el('button', 'btn ' + (b.kind || ''), b.icon ? icon(b.icon, 24) : null, el('span', '', b.label));
    n.onclick = () => { app.click(); if (b.run?.() !== false) close(); };
    row.append(n);
    b.el = n;
  }
  root.addEventListener('pointerdown', e => { if (e.target === root && api.dismiss) close(); });
  app.root.append(root);
  app.modals.push(api);
  app.setInert();
  app.audio?.play('open');
  (row.querySelector('.danger') ? row.lastChild : row.firstChild)?.focus({ preventScroll: true });
  return api;
}
