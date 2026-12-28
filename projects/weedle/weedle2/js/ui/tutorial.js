// Sechs kurze Hinweise. Jeder erscheint erst, wenn er gebraucht wird, und blockiert nichts.
import { el, icon, txt, hide } from './dom.js';

export function createTutorial(app) {
  const ring = el('i', 'ring');
  const text = el('p');
  const ok = el('button', 'btn go', 'Verstanden');
  const skip = el('button', 'x', icon('close', 16));
  skip.setAttribute('aria-label', 'Hinweise ausblenden');
  const tip = el('div', 'tip', text, ok, skip);
  tip.setAttribute('role', 'status');
  const root = el('div', 'tut', ring, tip);
  root.hidden = true;
  const box = n => () => (n().offsetParent === null && getComputedStyle(n()).position !== 'fixed' ? null : n().getBoundingClientRect());
  const first = () => app.sim.loc.stations.find(s => app.sim.stationInfo(s.id).unlocked) || app.sim.loc.stations[0];
  const cheapest = () => Math.min(...app.sim.upgrades().filter(u => !u.bought).map(u => u.cost));

  const open = () => app.sim.loc.stations.some(s => app.sim.stationInfo(s.id).unlocked);

  const steps = [
    { text: 'Hier kommt dein erstes Beet hin. Tippe auf den Bauplatz.', at: () => app.stationRect(first()), when: () => true, done: () => app.card.id },
    { text: 'Der erste Platz ist geschenkt. Schalte ihn frei!', at: box(() => app.card.buy), when: () => app.card.id, done: open },
    { text: 'Jede Stufe bringt mehr Geld pro Ernte. Halte den Knopf gedrückt, um schneller zu kaufen.', at: box(() => app.card.buy),
      when: () => app.card.id && app.sim.money >= app.sim.bulkCost(app.card.id, 1).cost, done: () => app.leveled },
    { text: 'So viel verdienst du gerade pro Sekunde. Neue Beete bringen neue Kunden.', at: box(() => app.els.money), when: () => app.sim.stats.served >= 2, ok: true },
    { text: 'Du kannst dir ein Upgrade leisten. Schau mal rein.', at: box(() => app.els.tabs.upgrades), when: () => app.sim.money >= cheapest(), done: () => app.panel === 'upgrades' },
    { text: 'Auftrag erfüllt! Hol dir die Goldsamen ab.', at: box(() => app.els.quest), when: () => app.sim.quest?.done, done: () => app.claimed },
  ];
  let i = app.ui.tut || 0, acc = 1, shown = -1;
  const next = () => { i++; app.ui.tut = i; app.saveUi(); shown = -1; root.hidden = true; };
  ok.onclick = () => { app.click(); next(); };
  skip.onclick = () => { app.click(); i = 99; next(); };

  function place(r) {
    const pad = 6, W = innerWidth, H = innerHeight;
    ring.style.transform = `translate3d(${Math.round(r.left - pad)}px,${Math.round(r.top - pad)}px,0)`;
    ring.style.width = Math.round(r.width + 2 * pad) + 'px';
    ring.style.height = Math.round(r.height + 2 * pad) + 'px';
    const w = tip.offsetWidth, h = tip.offsetHeight;
    const cl = (v, a, b) => Math.max(a, Math.min(b, v));
    let x = cl(r.left + r.width / 2 - w / 2, 12, W - w - 12), y = r.bottom + 16;
    if (y + h > H - 12) y = r.top - h - 16;
    if (y < 12) { y = cl(r.top + r.height / 2 - h / 2, 12, H - h - 12); x = r.left > W / 2 ? r.left - w - 16 : r.right + 16; }
    tip.style.transform = `translate3d(${Math.round(x)}px,${Math.round(y)}px,0)`;
  }
  // Wer schon weiter ist (z.B. importierter Spielstand), braucht keine Hinweise
  const start = () => (app.sim.locIndex > 0 || app.sim.round > 0 ? steps.length : app.ui.tut || 0);
  i = start();
  return {
    root,
    reset() { i = start(); shown = -1; root.hidden = true; },
    update(dt) {
      if (i >= steps.length) return;
      acc += dt;
      if (acc < 0.1 && root.hidden) return;
      acc = 0;
      const s = steps[i];
      if (s.done?.()) return next();
      const r = !app.blocked && !app.panel && s.when() ? s.at() : null;
      if (!r) return hide(root, true);
      hide(root, false);
      if (shown !== i) { shown = i; txt(text, s.text); hide(ok, !s.ok); }
      place(r);
    },
  };
}
