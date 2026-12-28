// Karte neben dem gewählten Beet
import { el, icon, setIcon, txt, flag, hide, attr, fill, bar, priceBtn, holdable } from './dom.js';
import { fmt, fmtTime } from '../format.js';
import { PRODUCTS } from '../data.js';

export function createCard(app) {
  const pic = icon('mint', 44), name = el('strong'), lvl = el('span', 'num');
  const stars = el('span', 'stars');
  const x = el('button', 'x', icon('close', 18));
  x.setAttribute('aria-label', 'Karte schließen');
  x.onclick = () => app.select(null);

  const next = el('span'), left = el('span', 'num'), prog = bar();
  const mile = el('div', 'mile', el('div', 'cols', next, left), prog);
  const gain = el('strong', 'num'), time = el('strong', 'num'), slots = el('strong', 'num');
  const cell = (ic, v, t) => { const d = el('div', '', icon(ic, 22), el('div', '', v, el('small', '', t))); return d; };
  const facts = el('div', 'facts', cell('coin', gain, 'je Ware'), cell('clock', time, 'Pflege'), cell('grower', slots, 'Plätze'));

  let mult = 1;
  const seg = el('div', 'seg');
  seg.setAttribute('role', 'radiogroup');
  seg.setAttribute('aria-label', 'Menge');
  const opts = [1, 10, 'max'].map(m => {
    const b = el('button', 'num', m === 'max' ? 'Max' : 'x' + m);
    b.setAttribute('role', 'radio');
    b.onclick = () => { mult = m; app.click(); mark(); refresh(); };
    b._m = m;
    seg.append(b);
    return b;
  });
  const mark = () => opts.forEach(b => b.setAttribute('aria-checked', String(b._m === mult)));
  mark();

  const buy = priceBtn();
  buy.id = 'buy';
  const what = el('span', 'what');
  buy.prepend(what);
  const key = el('p', 'key', el('kbd', '', 'Leertaste'), ' kauft, gedrückt halten geht auch');
  const row = el('div', 'buyrow', seg, buy);
  const root = el('section', 'card', el('header', '', pic, el('div', 'txt', name, el('div', 'sub', lvl, stars)), x), mile, facts, row, key);
  root.hidden = true;
  root.setAttribute('aria-label', 'Gewähltes Beet');
  const tip = el('i', 'tipp');
  root.append(tip);

  let id = null, w = 0, h = 0, side = '';
  function purchase(repeat) {
    if (!id) return false;
    const info = app.sim.stationInfo(id);
    if (info.maxed) return false;
    const n = info.unlocked ? mult : 1;
    let ok = app.sim.levelUp(id, n);
    // x10 zu teuer: Kauf ablehnen statt heimlich weniger kaufen
    if (!ok && !repeat) app.nope(buy);
    refresh(); app.refreshHud();
    return ok && info.unlocked;
  }
  holdable(buy, purchase);

  function refresh() {
    if (!id) return;
    const s = app.sim, i = s.stationInfo(id), p = PRODUCTS[i.product];
    setIcon(pic, i.product);
    txt(name, p.name);
    const lockedNow = !i.unlocked;
    if (root._locked !== lockedNow) { root._locked = lockedNow; h = 0; }
    flag(root, 'locked', lockedNow);
    hide(mile, lockedNow); hide(seg, lockedNow);
    txt(lvl, lockedNow ? 'Freier Bauplatz' : i.maxed ? `Stufe ${i.level}, voll` : `Stufe ${i.level}`);
    txt(gain, fmt(i.profit)); txt(time, i.time < 10 ? (i.time || 0).toFixed(1).replace('.', ',') + ' s' : fmtTime(i.time));
    txt(slots, `${Math.max(1, i.slots)}/${i.maxSlots}`);
    const n = i.stars || 0;
    if (stars._n !== n) {
      stars._n = n;
      stars.replaceChildren(...(n > 5 ? [icon('star', 16), el('span', 'num', '' + n)] : Array.from({ length: n }, () => icon('star', 16))));
      stars.setAttribute('aria-label', `${n} Sterne`);
    }
    if (lockedNow) {
      txt(what, 'Freischalten');
      buy.set(i.unlockCost > 0 ? fmt(i.unlockCost) : 'Gratis', i.affordable ?? s.money >= i.unlockCost);
      return;
    }
    const m = i.nextMilestone;
    if (m) {
      txt(next, [m.slot && 'Neuer Pflanzplatz', m.mul && `${m.slot ? '' : 'Ertrag '}x${String(m.mul).replace('.', ',')}`, m.seeds && `+${m.seeds} Goldsamen`].filter(Boolean).join(', '));
      txt(left, `Stufe ${m.level}`);
    } else { txt(next, 'Alle Meilensteine geschafft'); txt(left, ''); }
    fill(prog, m ? i.milestoneProgress : 1);
    if (i.maxed) { txt(what, ''); buy.set('Voll ausgebaut', false, false); return; }
    let c = s.bulkCost(id, mult);
    if (!c || !c.n) c = s.bulkCost(id, 1);
    txt(what, c.n === 1 ? '+1 Stufe' : `+${c.n} Stufen`);
    buy.set(fmt(c.cost), s.money >= c.cost);
  }

  // Rechteck des Beets in CSS-Pixeln
  function rect() {
    const st = app.sim.loc.stations.find(q => q.id === id);
    if (!st) return null;
    const dx = st.dir === 'h' ? 3 : 1, dy = st.dir === 'h' ? 1 : 3;
    const a = [[0, 0], [dx, 0], [0, dy], [dx, dy]].map(([u, v]) => app.view.worldToScreen(st.x + u, st.y + v));
    return { l: Math.min(...a.map(q => q.x)), r: Math.max(...a.map(q => q.x)), t: Math.min(...a.map(q => q.y)) - 22, b: Math.max(...a.map(q => q.y)) };
  }

  function place() {
    if (!id) return;
    const r = rect();
    if (!r) return;
    if (!h) { w = root.offsetWidth; h = root.offsetHeight; }
    const f = app.freeArea(), g = 14;
    const cx = (r.l + r.r) / 2, cy = (r.t + r.b) / 2;
    const cl = (v, a, b) => Math.max(a, Math.min(Math.max(a, b), v));
    const fits = { top: r.t - g - h >= f.t, bottom: r.b + g + h <= f.b, right: r.r + g + w <= f.r, left: r.l - g - w >= f.l };
    // Seite nur wechseln, wenn die alte nicht mehr passt
    if (!side || !fits[side]) side = ['top', 'bottom', 'right', 'left'].find(k => fits[k]) || (cy - f.t > f.b - cy ? 'top' : 'bottom');
    let px, py;
    if (side === 'top' || side === 'bottom') {
      px = cl(cx - w / 2, f.l, f.r - w);
      py = cl(side === 'top' ? r.t - g - h : r.b + g, f.t, f.b - h);
      tip.style.left = cl(cx - px, 24, w - 24) + 'px'; tip.style.top = '';
    } else {
      px = side === 'right' ? r.r + g : r.l - g - w;
      py = cl(cy - h / 2, f.t, f.b - h);
      tip.style.top = cl(cy - py, 24, h - 24) + 'px'; tip.style.left = '';
    }
    if (root.dataset.side !== side) root.dataset.side = side;
    root.style.transform = `translate3d(${Math.round(px)}px,${Math.round(py)}px,0)`;
  }

  return {
    root, place, refresh, purchase, buy,
    get id() { return id; },
    remeasure() { h = 0; },
    show(v) {
      id = v; side = ''; h = 0;
      hide(root, !v);
      if (v) { refresh(); place(); root.classList.remove('pop'); void root.offsetWidth; root.classList.add('pop'); }
    },
  };
}
