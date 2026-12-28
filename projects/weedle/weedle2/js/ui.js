// Oberfläche von Weedle 2.0: HUD, Beet-Karte, Panels, Dialoge, Eingaben.
import { el, icon, txt, flag, hide, attr, fill, bar } from './ui/dom.js';
import { createCard } from './ui/card.js';
import { createTalk, openModal } from './ui/dialogs.js';
import { createTutorial } from './ui/tutorial.js';
import { bindInput } from './ui/input.js';
import { upgradesPanel, skillsPanel, hatsPanel, movePanel, settingsPanel } from './ui/panels.js';
import { openTrailer } from './trailer.js';
import { fmt, fmtTime } from './format.js';
import * as DATA from './data.js';

const UI_KEY = 'weedle2.ui';
const BOOST_MIN = 10;
const clock = s => { s = Math.ceil(s); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

function loadUi() {
  try { return JSON.parse(localStorage.getItem(UI_KEY)) || {}; } catch { return {}; }
}

export function createUI(opts) {
  const root = document.getElementById('ui');
  root.replaceChildren();
  const app = {
    opts, root, sim: opts.sim, view: opts.view, audio: opts.audio, settings: opts.settings || {},
    ui: loadUi(), modals: [], panel: null, els: { tabs: {} }, leveled: false, claimed: false,
  };
  app.saveUi = () => { try { localStorage.setItem(UI_KEY, JSON.stringify(app.ui)); } catch { /* privat */ } };
  app.clearUi = () => { app.ui = {}; try { localStorage.removeItem(UI_KEY); } catch { /* privat */ } };
  app.click = () => app.audio?.play('click');
  app.nope = n => {
    app.audio?.play('error');
    n.classList.remove('nope'); void n.offsetWidth; n.classList.add('nope');
  };
  app.exportText = () => {
    const s = opts.onExport ? opts.onExport() : app.sim.serialize();
    return typeof s === 'string' ? s : JSON.stringify(s);
  };
  app.confirm = o => openModal(app, {
    icon: o.icon, title: o.title, text: o.text,
    buttons: [{ label: o.yes, kind: o.danger ? 'danger' : 'go', run: o.onYes }, { label: o.no }],
  });

  // Knöpfe wabbeln beim Antippen
  root.addEventListener('pointerdown', e => {
    const b = e.target.closest?.('.btn, .tab, .gear, .chip, .quest');
    if (!b || app.settings.reduced) return;
    b.classList.remove('jelly'); void b.offsetWidth; b.classList.add('jelly');
  });
  root.addEventListener('animationend', e => { if (e.animationName === 'jelly') e.target.classList.remove('jelly'); });

  // ---------- HUD ----------
  const money = el('span', 'num amount'), rate = el('span', 'num rate'), seeds = el('span', 'num');
  const tag = el('div', 'tag', icon('coin', 30), el('div', '', money, rate));
  const seedChip = el('div', 'chip', icon('seed', 22), seeds);
  const gear = el('button', 'gear', icon('settings', 28));
  gear.setAttribute('aria-label', 'Einstellungen');
  gear.onclick = () => app.togglePanel('settings');
  const qText = el('span', 'qtext'), qNum = el('span', 'num'), qBar = bar('thin');
  const qGet = el('span', 'qget', el('span', '', 'Abholen'), icon('seed', 18), el('span', 'num'));
  const quest = el('button', 'quest', icon('nando', 36), el('div', 'txt', el('div', 'cols', qText, qNum), qBar), qGet);
  quest.onclick = () => {
    const q = app.sim.quest;
    if (q?.done && app.sim.claimQuest()) { app.claimed = true; app.refresh(); }
    else app.nope(quest);
  };
  const toasts = el('div', 'toasts');
  toasts.setAttribute('role', 'status');
  const hud = el('div', 'hud', el('div', 'top', tag, seedChip, gear), quest, toasts);
  Object.assign(app.els, { money: tag, quest, gear });

  // ---------- Tab-Leiste ----------
  const nav = el('nav', 'tabs');
  nav.setAttribute('aria-label', 'Menü');
  const badges = {};
  const tab = (id, label, ic, key) => {
    const badge = el('span', 'badge num'); badge.hidden = true;
    const b = el('button', 'tab', icon(ic, 34), el('span', 'lab', label), badge, el('kbd', '', key));
    b.onclick = () => (id === 'boost' ? app.boost() : app.togglePanel(id));
    if (id !== 'boost') b.setAttribute('aria-expanded', 'false');
    badges[id] = badge; app.els.tabs[id] = b; nav.append(b);
    return b;
  };
  tab('upgrades', 'Upgrades', 'upgrade', 'U');
  tab('skills', 'Zuchtbaum', 'tree', 'Z');
  const boostBtn = tab('boost', 'Boost x2', 'boost', 'B');
  boostBtn.classList.add('boost');
  const boostFill = el('i', 'charge');
  boostBtn.prepend(boostFill);
  const boostLab = boostBtn.querySelector('.lab');
  tab('hats', 'Hüte', 'hats', 'H');
  tab('move', 'Umzug', 'move', 'M');

  // ---------- Panel ----------
  const pTitle = el('h2'), pSeeds = el('span', 'num');
  const pWallet = el('span', 'wallet', icon('seed', 20), pSeeds);
  const pClose = el('button', 'x', icon('close', 20));
  pClose.setAttribute('aria-label', 'Panel schließen');
  pClose.onclick = () => app.closePanel();
  const pHead = el('header', '', pTitle, pWallet, pClose);
  const pBody = el('div', 'body');
  const panel = el('aside', 'panel', pHead, pBody);
  panel.tabIndex = -1;
  panel.hidden = true;
  const panels = {
    upgrades: upgradesPanel(app), skills: skillsPanel(app), hats: hatsPanel(app),
    move: movePanel(app), settings: settingsPanel(app),
  };
  const scroll = {};

  // Wischen am Kopf nach unten schließt das Sheet
  let sy = null;
  pHead.addEventListener('pointerdown', e => { if (!wide() && !e.target.closest('button')) { sy = e.clientY; pHead.setPointerCapture(e.pointerId); } });
  pHead.addEventListener('pointermove', e => { if (sy !== null) panel.style.transform = `translateY(${Math.max(0, e.clientY - sy)}px)`; });
  const drop = e => {
    if (sy === null) return;
    const d = e.clientY - sy; sy = null; panel.style.transform = '';
    if (d > 70) app.closePanel();
  };
  pHead.addEventListener('pointerup', drop);
  pHead.addEventListener('pointercancel', drop);

  const wideQ = matchMedia('(min-aspect-ratio: 11/10)');
  const wide = () => wideQ.matches;
  const roomy = () => wide() && innerHeight >= 560;   // Platz für Karte und Panel zugleich

  app.togglePanel = id => (app.panel === id ? app.closePanel() : openPanel(id));
  function openPanel(id) {
    if (app.panel) scroll[app.panel] = pBody.scrollTop;
    else app.audio?.play('open');
    const p = panels[id];
    app.panel = id;
    if (!roomy()) app.select(null);
    pTitle.textContent = p.title;
    panel.setAttribute('aria-label', p.title);
    hide(pWallet, !p.seeds);
    pBody.replaceChildren(p.root);
    p.onOpen?.();
    p.refresh();
    hide(panel, false);
    pBody.scrollTop = id === 'upgrades' ? 0 : scroll[id] || 0;
    markTabs();
    panel.focus({ preventScroll: true });
  }
  app.closePanel = quiet => {
    if (!app.panel) return;
    const t = app.els.tabs[app.panel] || gear;
    scroll[app.panel] = pBody.scrollTop;
    app.panel = null;
    if (panel.contains(document.activeElement)) t.focus({ preventScroll: true });
    hide(panel, true);
    if (!quiet) app.audio?.play('close');
    markTabs();
  };
  function markTabs() {
    for (const k in app.els.tabs) if (k !== 'boost') attr(app.els.tabs[k], 'aria-expanded', app.panel === k);
    attr(gear, 'aria-expanded', app.panel === 'settings');
    flag(root, 'has-panel', app.panel);
    layout();
  }

  // ---------- Karte, Dialoge, Tutorial ----------
  const card = app.card = createCard(app);
  const talk = createTalk(app);
  const tut = createTutorial(app);
  root.append(card.root, hud, panel, nav, tut.root, talk.root);

  app.select = id => {
    if (id === card.id) return;
    if (id && !roomy()) app.closePanel(true);
    card.show(id);
    app.view.setSelected(id);
    if (id) app.click();
  };
  app.tapWorld = (hit, x, y) => {
    if (!hit && app.view.poke(x, y)) return app.audio?.play('squish');
    if (hit?.type === 'golden') app.sim.tapGolden();
    else if (hit?.type === 'station') app.select(hit.id === card.id ? null : hit.id);
    else if (card.id) app.select(null);
    else if (app.panel && !roomy()) app.closePanel();
  };
  Object.defineProperty(app, 'blocked', { get: () => app.modals.length > 0 || talk.open || !!trailer });
  app.setInert = () => {
    const on = app.modals.length > 0 || !!trailer;
    for (const n of [card.root, hud, panel, nav, tut.root, talk.root]) n.inert = on;
    app.modals.forEach((m, i) => { m.root.inert = !!trailer || i < app.modals.length - 1; });
  };
  app.escape = () => {
    if (trailer) return trailer.close();
    const m = app.modals.at(-1);
    if (m) { if (m.dismiss) m.close(); return; }
    if (talk.open) return talk.end();
    if (app.panel) return app.closePanel();
    if (card.id) app.select(null);
  };

  // ---------- Maße ----------
  // Freie Fläche für Karte; die Szene bekommt nur feste Leisten als Inset, damit nichts springt
  let area = { t: 0, l: 0, r: innerWidth, b: innerHeight };
  app.freeArea = () => area;
  function layout() {
    const n = nav.getBoundingClientRect(), h = hud.firstChild.getBoundingClientRect(), q = quest.getBoundingClientRect();
    const W = innerWidth, H = innerHeight, m = 10;
    if (wide() && !roomy()) {
      // Handy quer: HUD links, Szene daneben, Panel legt sich darüber
      const l = Math.round(h.right + 6);
      area = { t: 6, l, r: n.left - 6, b: H - 6 };
      app.view.setInsets({ top: 6, bottom: 6, left: l, right: Math.round(W - n.left) });
    } else if (wide()) {
      const p = app.panel ? panel.getBoundingClientRect().left : n.left;
      area = { t: m, l: m, r: p - m, b: H - m };
      // Bei wenig Breite rückt der Raum neben das HUD, sonst verdeckt es das erste Beet
      app.view.setInsets({ top: 12, bottom: 12, left: p < 1300 ? Math.round(h.right + 8) : 0, right: Math.max(0, W - p) });
    } else {
      const top = Math.max(h.bottom, q.height ? q.bottom : 0);
      area = { t: top + m, l: m, r: W - m, b: n.top - m };
      app.view.setInsets({ top: Math.round(top + 4), bottom: Math.round(H - n.top), left: 0, right: 0 });
    }
    card.remeasure();
  }
  const relayout = () => requestAnimationFrame(layout);
  addEventListener('resize', relayout);
  addEventListener('orientationchange', relayout);
  wideQ.addEventListener('change', relayout);

  app.stationRect = st => {
    if (!st) return null;
    const w = st.dir === 'h' ? 3 : 1, d = st.dir === 'h' ? 1 : 3;
    const a = app.view.worldToScreen(st.x, st.y), b = app.view.worldToScreen(st.x + w, st.y + d);
    return { left: a.x, top: a.y - 26, right: b.x, bottom: b.y, width: b.x - a.x, height: b.y - a.y + 26 };
  };

  // ---------- Meldungen ----------
  function toast(ic, text, ms = 2600) {
    const t = el('div', 'toast' + (ic === 'nando' ? ' voice' : ''), icon(ic, 26), el('span', '', text));
    toasts.append(t);
    while (toasts.children.length > 2) toasts.firstChild.remove();
    setTimeout(() => t.classList.add('bye'), ms);
    setTimeout(() => t.remove(), ms + 300);
  }
  // Nando kommentiert jedes Ereignis nur beim allerersten Mal, ohne zu unterbrechen
  function remark(kind) {
    const said = app.ui.said || (app.ui.said = {});
    const lines = DATA.NANDO?.[kind];
    if (said[kind] || !lines?.length || app.blocked) return;
    said[kind] = 1; app.saveUi();
    toast('nando', lines[0], 5200);
  }

  // ---------- Boost und Trailer ----------
  let trailer = null;
  function watch(reward, onReward) {
    if (trailer) return;
    trailer = openTrailer({
      parent: root, reward,
      onStart: () => app.audio?.setMusic?.(0),
      onReward,
      onClose() { trailer = null; app.audio?.setMusic?.(app.settings.music ?? 0.5); app.setInert(); },
    });
    app.setInert();
  }
  let boostDlg = null;
  app.boost = () => {
    if (app.blocked) return;
    if (app.sim.boost.ready && app.sim.startBoost()) return app.refresh();
    const state = el('p', 'num clockline');
    boostDlg = {
      paint() {
        const b = app.sim.boost;
        txt(state, b.active ? `Läuft noch ${clock(b.left)}` : b.ready ? 'Bereit' : `Wieder bereit in ${clock(b.cooldown)}`);
      },
    };
    boostDlg.paint();
    openModal(app, {
      icon: 'boost', title: `Boost x${app.sim.boost.mul || 2}`, body: state,
      text: 'Solange der Boost läuft, ist jede Ernte mehr wert. Wenn du magst, verlängert ein kurzer Trailer die Zeit.',
      onClose() { boostDlg = null; },
      buttons: [
        { label: `Trailer ansehen, +${BOOST_MIN} min`, icon: 'video', kind: 'go',
          run: () => watch(`${BOOST_MIN} Minuten Boost`, () => { app.sim.startBoost(BOOST_MIN); app.refresh(); }) },
        { label: 'Schließen' },
      ],
    });
  };

  // ---------- Offline ----------
  function offline() {
    const o = app.sim.offline;
    if (!o || !(o.amount > 0)) return;
    const take = dbl => {
      if (!app.sim.offline) return;
      app.sim.claimOffline(dbl); app.audio?.play('coin'); app.refresh();
    };
    const m = openModal(app, {
      icon: 'offline', title: 'Während du weg warst', dismiss: false,
      text: `Deine Leute haben ${fmtTime(o.seconds)} lang weitergemacht.`,
      body: el('p', 'num haul', icon('coin', 34), el('span', '', fmt(o.amount))),
      buttons: [
        { label: 'Einsammeln', kind: 'go', run: () => take(false) },
        { label: 'Trailer ansehen für x2', icon: 'video',
          run() { watch(`das Doppelte: ${fmt(o.amount * 2)}`, () => { take(true); m.close(); }); return false; } },
      ],
    });
  }

  // ---------- Nando ----------
  function intro() {
    const again = app.sim.round > 0 && app.sim.locIndex === 0;
    talk.say(again ? DATA.NANDO?.round || app.sim.loc.intro : app.sim.loc.intro || []);
  }
  const key = () => `${app.sim.round || 0}:${app.sim.locIndex}`;
  let where = null;
  function arrive(first) {
    where = key();
    for (const k in panels) { panels[k].build(); scroll[k] = 0; }
    if (app.panel) panels[app.panel].refresh();
    if (app.ui.intro !== where) {
      const known = app.ui.intro;
      app.ui.intro = where; app.saveUi();
      // Bekannter Spielstand ohne UI-Merker: Begrüßung nicht nachholen
      if (!first || known || !(app.sim.stats?.earned > 0)) intro();
    }
  }

  // ---------- Auffrischen ----------
  const live = el('span', 'sr');
  app.applyReduced = () => { flag(root, 'reduced', app.settings.reduced); app.view.setReducedMotion?.(!!app.settings.reduced); };
  app.refreshHud = () => {
    const s = app.sim;
    txt(money, fmt(s.money));
    txt(rate, `${fmt(s.incomePerSec || 0)}/s`);
    txt(seeds, fmt(s.seeds)); txt(pSeeds, fmt(s.seeds));
    attr(seedChip, 'aria-label', `${fmt(s.seeds)} Goldsamen`);
    const q = s.quest;
    if (quest.hidden !== !q) { hide(quest, !q); relayout(); }
    if (q) {
      txt(qText, q.text);
      txt(qNum, `${fmt(Math.min(q.progress, q.goal))}/${fmt(q.goal)}`);
      fill(qBar, q.progress / q.goal);
      flag(quest, 'done', q.done);
      txt(qGet.lastChild, `+${q.reward}`);
      attr(quest, 'aria-label', q.done ? `Auftrag erfüllt: ${q.text}. ${q.reward} Goldsamen abholen` : `Auftrag: ${q.text}, ${Math.floor(q.progress)} von ${q.goal}`);
    }
    const b = s.boost;
    flag(boostBtn, 'active', b.active);
    flag(boostBtn, 'ready', b.ready && !b.active);
    txt(boostLab, b.active ? clock(b.left) : b.ready ? `Boost x${b.mul || 2}` : clock(b.cooldown));
    if (b.active) top = Math.max(top, b.left); else top = 0;
    fillCharge(b.active ? b.left / (top || 1) : 0);
    attr(boostBtn, 'aria-label', b.active ? 'Boost läuft' : b.ready ? 'Boost starten' : 'Boost lädt auf');
    boostDlg?.paint();
  };
  let top = 0, chargeV = -1;
  const fillCharge = v => { v = Math.round(v * 100) / 100; if (v !== chargeV) { chargeV = v; boostFill.style.transform = `scaleX(${v})`; } };
  function refreshBadges() {
    const s = app.sim;
    const put = (id, n, dot) => { hide(badges[id], !n); txt(badges[id], dot ? '' : n > 99 ? '99' : n); flag(badges[id], 'dot', dot); };
    put('upgrades', s.upgrades().filter(u => !u.bought && u.affordable).length);
    put('skills', s.skills().filter(k => k.level < k.max && k.affordable).length);
    put('hats', s.hats().filter(h => !h.owned && h.affordable).length);
    put('move', s.canMove ? 1 : 0, true);
  }
  app.refresh = () => {
    app.refreshHud(); refreshBadges(); card.refresh();
    if (app.panel) panels[app.panel].refresh();
  };

  bindInput(app, document.getElementById('stage'));
  root.append(live);
  app.applyReduced();
  layout();
  arrive(true);
  app.refresh();
  layout();
  document.fonts?.ready.then(relayout);
  offline();

  const productName = id => DATA.PRODUCTS[id]?.name || id;
  let fast = 0, slow = 0;
  return {
    update(dt) {
      if (where !== key()) {
        app.closePanel(true); app.select(null);
        arrive(false);
      }
      talk.update(dt);
      card.place();
      tut.update(dt);
      fast += dt; slow += dt;
      if (fast >= 0.1) {
        fast = 0;
        app.refreshHud(); card.refresh();
      }
      if (slow >= 0.4) {
        slow = 0;
        refreshBadges();
        if (app.sim.canMove) remark('canMove');
        if (app.panel) panels[app.panel].refresh();
      }
    },
    handleEvents(events) {
      for (const e of events) {
        if (e.type === 'levelup') app.leveled = true;
        else if (e.type === 'unlock') { toast(e.id, `${productName(e.id)} freigeschaltet`); remark('unlock'); }
        else if (e.type === 'hire') remark('hire');
        else if (e.type === 'golden-spawn') remark('golden');
        else if (e.type === 'milestone') {
          const what = [e.slot && 'neuer Pflanzplatz', e.mul && `Ertrag x${String(e.mul).replace('.', ',')}`, e.seeds && `+${e.seeds} Goldsamen`].filter(Boolean).join(', ');
          toast(e.id, `${productName(e.id)} Stufe ${e.level}: ${what}`);
        } else if (e.type === 'golden-tap') toast('golden', `Goldblüte: +${fmt(e.amount)}`);
        else if (e.type === 'quest-claimed') toast('seed', `+${e.seeds} Goldsamen`);
      }
    },
    // Zwei verschiedene Spielstände: Spieler entscheidet
    askCloud(cloudSave, localSave, updatedAt) {
      const line = (name, s, when) => el('li', '', el('strong', '', name),
        el('span', '', `${DATA.LOCATIONS[s.locIndex]?.name || DATA.LOCATIONS[0].name}${s.round ? `, Runde ${s.round + 1}` : ''}`),
        el('span', '', `${fmtTime(Math.floor((s.stats?.playTime || 0) / 60) * 60)} gespielt, ${when}`));
      const date = new Date(updatedAt).toLocaleString('de-DE', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
      return new Promise(resolve => openModal(app, {
        title: 'Welcher Spielstand?', text: 'Auf einem anderen Gerät wurde weitergespielt. Der andere Stand wird ersetzt.',
        body: el('ul', 'versions', line('Cloud', cloudSave, `zuletzt ${date}`), line('Dieses Gerät', localSave, 'jetzt')),
        dismiss: false,
        buttons: [
          { label: 'Cloud-Stand laden', kind: 'go', run: () => resolve('cloud') },
          { label: 'Diesen Stand behalten', run: () => resolve('local') },
        ],
        onClose: () => resolve(null),     // ohne Wahl geschlossen: später noch einmal fragen
      }));
    },
    setSim(sim) {
      app.sim = sim;
      app.modals.slice().forEach(m => m.close());
      app.closePanel(true); app.select(null);
      talk.end();
      app.leveled = false; app.claimed = false; top = 0;
      tut.reset();
      arrive(true);
      app.refresh(); layout(); offline();
    },
  };
}
