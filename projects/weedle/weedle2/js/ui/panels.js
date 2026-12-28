// Inhalte der Panels. Jedes Panel: {title, root, build(), refresh()}.
// build() nur bei neuem Laden/Spielstand, refresh() ändert nur Werte.
import { el, nb, icon, setIcon, txt, flag, hide, attr, fill, bar, priceBtn } from './dom.js';
import { fmt, fmtTime } from '../format.js';
import { LOCATIONS, PRODUCTS, SKILLS, moveSeeds } from '../data.js';
import { LOGIN_URL } from '../cloud.js';

const productOf = u => (u.effect && u.effect.product && PRODUCTS[u.effect.product] ? u.effect.product : null);

export function upgradesPanel(app) {
  const list = el('ul', 'list');
  const empty = el('p', 'empty', 'Alles gekauft. Zeit für einen Umzug!');
  const sum = el('summary');
  const doneList = el('ul', 'list');
  const done = el('details', 'old', sum, doneList);
  const root = el('div', '', list, empty, done);
  let rows = new Map();

  function row(u) {
    const name = el('strong', '', u.name);
    const desc = el('span', 'desc', nb(u.desc));
    const p = productOf(u);
    const pic = el('span', 'pic', icon(p || u.icon, 40));
    if (p) pic.append(icon(u.effect.type, 22, 'sub'));
    const btn = priceBtn();
    btn.setAttribute('aria-label', `${u.name} kaufen, ${fmt(u.cost)}`);
    const li = el('li', 'item', pic, el('div', 'txt', name, desc), btn);
    btn.onclick = () => {
      if (rows.get(u.id).bought) return;
      if (app.sim.buyUpgrade(u.id)) app.refresh(); else app.nope(btn);
    };
    return { li, btn, cost: u.cost, bought: false };
  }
  return {
    title: 'Upgrades', root,
    // Gekauftes wandert erst beim nächsten Öffnen nach unten, damit nichts unter dem Finger verrutscht
    build() {
      rows = new Map();
      const a = [], b = [];
      for (const u of app.sim.upgrades()) {
        const r = row(u);
        rows.set(u.id, r);
        (u.bought ? b : a).push(r.li);
      }
      list.replaceChildren(...a);
      doneList.replaceChildren(...b);
      hide(empty, a.length > 0);
      hide(done, b.length === 0);
      sum.textContent = `Schon gekauft (${b.length})`;
    },
    onOpen() { this.build(); },
    refresh() {
      for (const u of app.sim.upgrades()) {
        const r = rows.get(u.id);
        if (!r) { this.build(); return this.refresh(); }
        r.bought = u.bought;
        flag(r.li, 'bought', u.bought);
        r.btn.set(u.bought ? 'Gekauft' : fmt(u.cost), !u.bought && u.affordable, !u.bought);
      }
    },
  };
}

export function skillsPanel(app) {
  const list = el('ol', 'tree');
  const root = el('div', '', el('p', 'lead', 'Bleibt für immer, auch nach einem Umzug. Goldsamen gibt es für Nandos Aufträge.'), list);
  let rows = new Map();
  return {
    title: 'Zuchtbaum', root, seeds: true,
    build() {
      rows = new Map();
      list.replaceChildren(...app.sim.skills().map(s => {
        const lvl = el('span', 'num lvl');
        const desc = el('span', 'desc');
        const btn = priceBtn('seed');
        const b = bar('thin');
        const li = el('li', 'item', el('span', 'pic', icon(s.icon || s.id, 40)),
          el('div', 'txt', el('strong', '', s.name), desc, el('div', 'head', b, lvl)), btn);
        btn.onclick = () => {
          if (li._done) return;
          if (app.sim.buySkill(s.id)) { app.audio?.play('upgrade'); app.refresh(); } else app.nope(btn);
        };
        rows.set(s.id, { li, lvl, desc, btn, b });
        return li;
      }));
    },
    refresh() {
      for (const s of app.sim.skills()) {
        const r = rows.get(s.id);
        const full = s.level >= s.max;
        r.li._done = full;
        flag(r.li, 'grown', s.level > 0);
        txt(r.lvl, `${s.level}/${s.max}`);
        const t = SKILLS.find(x => x.id === s.id);
        txt(r.desc, nb(full ? t.desc(s.level) : `Nächste Stufe: ${t.desc(s.level + 1)}`));
        fill(r.b, s.level / s.max);
        r.btn.set(full ? 'Voll' : fmt(s.cost), !full && s.affordable, !full);
        attr(r.btn, 'aria-label', full ? `${s.name}, voll ausgebaut` : `${s.name} verbessern, ${fmt(s.cost)} Goldsamen`);
      }
    },
  };
}

export function hatsPanel(app) {
  const grid = el('ul', 'hats');
  const pic = el('span', 'wear', icon('weedle', 104, 'body'));
  const hat = icon('hat-cap', 84, 'hat');
  pic.append(hat);
  const name = el('strong'), desc = el('span', 'desc');
  const show = el('div', 'mirror', pic, el('div', 'txt', name, desc));
  const root = el('div', '', show, grid);
  let rows = new Map(), look = null;
  return {
    title: 'Hüte', root, seeds: true,
    onOpen() { look = null; },
    build() {
      rows = new Map();
      grid.replaceChildren(...app.sim.hats().map(h => {
        const btn = priceBtn('seed');
        const face = el('button', 'face', icon('hat-' + h.id, 64), el('strong', '', h.name), el('span', 'desc', nb(h.desc)));
        face.setAttribute('aria-label', `${h.name} anprobieren`);
        const li = el('li', '', face, btn);
        face.onclick = () => { look = h.id; app.click(); this.refresh(); };
        btn.onclick = () => {
          const now = app.sim.hats().find(x => x.id === h.id);
          look = h.id;
          let ok;
          if (!now.owned) {
            ok = app.sim.buyHat(h.id);
            if (ok) { app.sim.equipHat(h.id); app.audio?.play('upgrade'); }
          } else { ok = app.sim.equipHat(now.equipped ? null : h.id); if (now.equipped) look = null; app.click(); }
          if (!ok) app.nope(btn);
          this.refresh(); app.refresh();
        };
        rows.set(h.id, { li, btn, face });
        return li;
      }));
    },
    refresh() {
      const all = app.sim.hats();
      for (const h of all) {
        const r = rows.get(h.id);
        flag(r.li, 'on', h.equipped);
        r.btn.set(h.equipped ? 'Ablegen' : h.owned ? 'Aufsetzen' : fmt(h.cost), !h.equipped && (h.owned || h.affordable), !h.owned);
        flag(r.btn, 'plain', h.equipped);
        if (h.owned) attr(r.btn, 'aria-disabled', false);
        attr(r.btn, 'aria-label', h.equipped ? `${h.name} ablegen` : h.owned ? `${h.name} aufsetzen` : `${h.name} kaufen, ${fmt(h.cost)} Goldsamen`);
      }
      const cur = all.find(h => h.id === look) || all.find(h => h.equipped);
      hide(hat, !cur);
      if (cur) setIcon(hat, 'hat-' + cur.id);
      txt(name, cur ? cur.name : 'Kein Hut');
      txt(desc, !cur ? 'Tippe auf einen Hut, um ihn anzuprobieren.'
        : `${nb(cur.desc)}${cur.equipped ? '. Weedle trägt ihn gerade.' : cur.owned ? '' : '. Nur anprobiert.'}`);
    },
  };
}

export function movePanel(app) {
  const from = el('span', 'desc'), name = el('strong', 'big'), tag = el('p', 'lead');
  const route = el('ol', 'route');
  const b = bar('move'), have = el('span', 'num'), need = el('span', 'num');
  const btn = el('button', 'btn go wide');
  const li = (ic, a, c) => el('li', '', icon(ic, 28), el('span', '', el('strong', '', a), c));
  const bonus = el('span');
  const keep = el('ul', 'keep',
    li('seed', 'Kommt mit', 'Goldsamen, Hüte und Zuchtbaum'),
    li('coin', 'Bleibt zurück', 'Geld, Beete und Upgrades'),
    li('nando', 'Geschenk von Nando', bonus));
  const root = el('div', 'movebox', el('div', 'goal', from, name, tag), route,
    el('div', 'pay', el('div', 'cols', have, need), b), keep, btn);
  let nxt = null;
  btn.onclick = () => {
    if (!app.sim.canMove) return app.nope(btn);
    app.confirm({
      icon: 'move', title: `Nach ${nxt.name} umziehen?`,
      text: 'Geld, Beete und Upgrades bleiben hier. Goldsamen, Hüte und Zuchtbaum kommen mit.',
      yes: 'Umziehen', no: 'Noch bleiben',
      onYes() { if (app.sim.moveOn()) app.closePanel(true); },
    });
  };
  return {
    title: 'Umzug', root,
    build() {
      const s = app.sim;
      nxt = s.nextLocation || LOCATIONS[0];
      txt(from, `Von ${s.loc.name} nach`);
      txt(name, nxt.name);
      txt(bonus, `+${moveSeeds(s.locIndex, s.round)} Goldsamen zum Einzug`);
      txt(tag, s.locIndex === LOCATIONS.length - 1 ? 'Eine neue Runde beginnt: Alles wird größer, die Kunden zahlen mehr.' : nxt.tagline || '');
      route.replaceChildren(...LOCATIONS.map((l, i) => {
        const n = el('li', i < s.locIndex ? 'past' : i === s.locIndex ? 'here' : '', el('span', 'num', String(i + 1)));
        n.title = l.name;
        n.setAttribute('aria-label', `${l.name}${i === s.locIndex ? ', hier bist du' : ''}`);
        return n;
      }));
    },
    refresh() {
      const s = app.sim;
      txt(have, fmt(s.money)); txt(need, fmt(s.moveCost));
      fill(b, s.money / s.moveCost);
      flag(btn, 'go', s.canMove);
      attr(btn, 'aria-disabled', !s.canMove);
      const miss = s.moveCost - s.money;
      txt(btn, s.canMove ? 'Umziehen' : miss > 0 ? `Noch ${fmt(miss)}` : 'Noch nicht bereit');
    },
  };
}

export function settingsPanel(app) {
  const S = app.settings;
  const slider = (label, ic, key, setter) => {
    const i = el('input');
    i.type = 'range'; i.min = 0; i.max = 100; i.step = 5;
    i.setAttribute('aria-label', label);
    i.oninput = () => {
      S[key] = i.value / 100; i.style.setProperty('--v', i.value + '%');
      app.audio?.[setter]?.(S[key]);
    };
    i.onchange = () => { S.save?.(); if (key === 'sfx') app.click(); };
    const sync = () => { i.value = Math.round((S[key] ?? 0) * 100); i.style.setProperty('--v', i.value + '%'); };
    return { row: el('label', 'set', icon(ic, 28), el('span', '', label), i), sync };
  };
  const music = slider('Musik', 'music', 'music', 'setMusic');
  const sfx = slider('Sounds', 'sound', 'sfx', 'setSfx');
  const sw = el('button', 'switch', el('i'));
  sw.setAttribute('role', 'switch');
  sw.setAttribute('aria-label', 'Weniger Bewegung');
  sw.onclick = () => { S.reduced = !S.reduced; S.save?.(); app.applyReduced(); app.click(); sync(); };
  const sync = () => { music.sync(); sfx.sync(); sw.setAttribute('aria-checked', String(!!S.reduced)); };

  const area = el('textarea');
  area.rows = 3; area.spellcheck = false;
  area.setAttribute('aria-label', 'Spielstand als Text');
  area.placeholder = 'Spielstand hier einfügen';
  const note = el('p', 'note'); note.setAttribute('role', 'status');
  const exp = el('button', 'btn', 'Kopieren');
  const imp = el('button', 'btn', 'Einfügen und laden');
  exp.onclick = async () => {
    area.value = app.exportText();
    app.click();
    try { await navigator.clipboard.writeText(area.value); txt(note, 'Spielstand kopiert. Bewahre den Text gut auf.'); }
    catch { area.focus(); area.select(); txt(note, 'Markiert. Kopiere den Text jetzt von Hand.'); }
  };
  imp.onclick = () => {
    const t = area.value.trim();
    if (!t) { txt(note, 'Füge zuerst einen Spielstand in das Feld ein.'); area.focus(); return; }
    app.confirm({
      icon: 'offline', title: 'Spielstand laden?', text: 'Dein jetziger Fortschritt wird dabei ersetzt.',
      yes: 'Laden', no: 'Abbrechen',
      onYes() {
        let ok = false;
        try { ok = app.opts.onImport?.(t); } catch { ok = false; }
        txt(note, ok ? 'Spielstand geladen.' : 'Dieser Text ist kein gültiger Spielstand. Es wurde nichts geändert.');
        if (ok) { area.value = ''; app.ui.tut = 99; app.saveUi(); } else app.audio?.play('error');
      },
    });
  };
  const reset = el('button', 'btn danger', 'Alles zurücksetzen');
  reset.onclick = () => app.confirm({
    title: 'Wirklich von vorn anfangen?',
    text: `Läden, Goldsamen, Hüte und Zuchtbaum werden gelöscht${app.opts.cloud?.email ? ', auch in der Cloud' : ''}. Das lässt sich nicht rückgängig machen.`,
    yes: 'Alles löschen', no: 'Behalten', danger: true,
    onYes() { app.clearUi(); app.closePanel(true); app.opts.onReset?.(); },
  });
  const stat = el('dl', 'stats');
  const names = { served: 'Kunden bedient', earned: 'Geld verdient', golden: 'Goldblüten', vips: 'VIP-Kunden', moves: 'Umzüge', playTime: 'Spielzeit' };
  const vals = {};
  for (const k in names) { vals[k] = el('dd', 'num'); stat.append(el('div', '', el('dt', '', names[k]), vals[k])); }
  const link = (t, h) => { const a = el('a', '', t); a.href = h; return a; };
  const cloud = app.opts.cloud;
  const cloudText = el('p', 'cloud-state'); cloudText.setAttribute('role', 'status');
  const login = el('a', 'btn go', 'Anmelden'); login.href = LOGIN_URL;
  const cloudInfo = () => {
    const c = cloud || { status: 'out' };
    hide(login, c.status !== 'out');
    txt(cloudText, {
      load: 'Verbindung wird aufgebaut...',
      out: 'Mit deinem aenesche.de-Login wird dein Spielstand gesichert und läuft auf allen Geräten weiter.',
      ok: `Angemeldet als ${c.email}. Dein Spielstand wird automatisch gesichert.`,
      error: 'Cloud gerade nicht erreichbar. Dein Spielstand bleibt auf diesem Gerät gespeichert.',
    }[c.status]);
  };
  const root = el('div', 'settings', el('h3', '', 'Cloud-Speicher'), cloudText, login, music.row, sfx.row,
    el('div', 'set', icon('walk', 28), el('span', '', 'Weniger Bewegung'), sw),
    el('h3', '', 'Statistik'), stat,
    el('h3', '', 'Spielstand als Text'), area, el('div', 'row', exp, imp), note, reset,
    el('nav', 'links', link('Weedle-Auswahl', '../'), link('Alle Projekte', '/projects/'), link('Datenschutz', '/datenschutz/'), link('Impressum', '/impressum/')));
  return {
    title: 'Einstellungen', root,
    build() { sync(); },
    onOpen() { sync(); cloudInfo(); txt(note, ''); },
    refresh() {
      cloudInfo();
      const s = app.sim.stats || {};
      for (const k in names) txt(vals[k], k === 'playTime' ? fmtTime(Math.floor((s[k] || 0) / 60) * 60) : fmt(s[k] || 0));
    },
  };
}
