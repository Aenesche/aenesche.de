/* Menü und Dialoge. Reines DOM, kennt weder Netz noch 3D. Die Anzeige im Spiel steht in hud.js.
   Aufbau: fünf Bereiche in der Leiste (PAGES), oben immer Server, Münzen und Name. */
import { Hud } from './hud.js';
import { Locker, coin, BOXART } from './locker.js';
import { PlayPage } from './playpage.js';
import { buildSettings, loadSettings, showGuide } from './settings.js';
import { icon } from './icons.js';
import { $, el, de, ram, store } from './dom.js';

const PAGES = [['play', 'Spielen', 'play'], ['kit', 'Figur & Waffen', 'kit'], ['skins', 'Skins & Kisten', 'skins'], ['top', 'Bestenliste', 'top'], ['set', 'Einstellungen', 'set']];
const SHORT = { kit: 'Figur', skins: 'Skins', top: 'Liste', set: 'Optionen' };
const SUBS = { kit: [['figur', 'Figur'], ['gear', 'Waffen']], skins: [['boxes', 'Kisten'], ['skins', 'Sammlung']], set: [['ctrl', 'Steuerung'], ['view', 'Bild & Ton']] };

const GIFTART = {
  pixels: '<svg viewBox="0 0 160 100"><path d="M36 6h40v40H36z" fill="#d3402f"/><path d="M84 6h40v40H84z" fill="#ffc21a"/><path d="M36 54h40v40H36z" fill="#5c92ad"/><path d="M84 54h40v40H84z" fill="#5fb36a"/></svg>',
  gems: '<svg viewBox="0 0 160 100"><path d="M52 10h56l24 28-52 56-52-56z" fill="#17b8b0"/><path d="M52 10l10 28H28zM108 10l24 28H98z" fill="#6fe0d8"/><path d="M62 38h36L80 94z" fill="#0e8d87"/></svg>',
  part: '<svg viewBox="0 0 160 100"><path d="M42 16l76 68M118 16L42 84" stroke="#8d949c" stroke-width="9"/><path d="M62 32h36v36H62z" fill="#3a3d45"/><path d="M72 42h16v16H72z" fill="#ffc21a"/><path d="M18 12h48v7H18zM94 12h48v7H94zM18 81h48v7H18zM94 81h48v7H94z" fill="#d9dde0"/></svg>',
};

export class UI extends Hud {
  constructor(handlers) {
    super();
    this.h = handlers;
    this.c = {};            // zuletzt gezeichnete Werte
    this.dead = false; this.hasTarget = false; this.loadout = null;
    this.user = null; this.server = { state: 'checking' }; this.gifts = [];
    this.hist = [];
    this.settings = loadSettings();
    this.sfx = null; this.page = 'play'; this.kitMode = false; this.sub = { kit: 'figur', skins: 'boxes', set: 'ctrl' };
    this.build();
  }

  build() {
    const h = this.h;
    for (const [id, name, ic] of PAGES) {
      const b = el('button', '', icon(ic), el('span', 'long', name), el('span', 'short', SHORT[id] || name));
      b.dataset.page = id; b.setAttribute('aria-label', name); b.onclick = () => this.go(id); $('nav').append(b);
    }
    $('b-back').onclick = () => this.back();
    $('b-resume').onclick = () => h.resume?.();
    $('b-leave').onclick = $('b-cancel').onclick = () => h.leave?.();
    $('b-error').onclick = () => { $('error').hidden = true; h.leave?.(); };
    $('b-kit').onclick = () => this.openKit();
    $('b-set').onclick = () => this.openKit('set');
    $('svdot').onclick = () => { $('server').hidden = false; $('b-svclose').focus(); };
    $('b-svclose').onclick = () => { $('server').hidden = true; };
    $('server').onclick = (e) => { if (e.target === $('server')) $('server').hidden = true; };
    $('b-gift').onclick = () => this.closeGift();
    $('b-svcheck').onclick = () => h.saveServer?.(this.server.url || '');
    $('b-chaos').onclick = () => { $('server').hidden = true; if (!this.user) h.login?.(); else h.play?.({ mode: 'chaos', offline: false }); };
    $('sv-edit').querySelector('form').onsubmit = (e) => { e.preventDefault(); this.saveUrl(); };

    this.buildHud();
    this.locker = new Locker(this); this.drawPick();
    this.playpage = new PlayPage(this);
    buildSettings(this);
    this.setUser(null); this.setServer({ state: 'checking' }); this.setTop([]);
    this.go('play');
    if (!store.get('bruchbude.guide')) showGuide(this, true);
  }

  // ── Bereiche ──
  go(page, sub) {
    if (this.locker.busy) return;
    if (sub) this.sub[page] = sub;
    this.page = page;
    const lk = page === 'kit' || page === 'skins', p = PAGES.find((x) => x[0] === page);
    for (const b of $('nav').children) { const on = b.dataset.page === page || (page === 'custom' && b.dataset.page === 'play'); b.classList.toggle('on', on); if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); }
    for (const s of document.querySelectorAll('.page')) s.classList.toggle('on', lk ? s.id === 'lk-body' : s.dataset.page === page);
    $('ptitle').textContent = page === 'custom' ? 'Eigenes Spiel' : p[1];
    document.body.dataset.at = page;
    const back = $('b-back'); back.hidden = !(this.kitMode || page === 'custom');
    back.replaceChildren(icon('back'), el('span', '', this.kitMode ? 'Zurück ins Spiel' : 'Modi'));
    $('subs').replaceChildren(...(SUBS[page] || []).map(([id, name]) => { const b = el('button', id === this.sub[page] ? 'on' : '', name); b.onclick = () => this.go(page, id); return b; }));
    if (page === 'set') $('settings').dataset.sub = this.sub.set;
    if (lk) this.locker.show(this.sub[page]); else this.locker.hide();
  }
  /* Eine Ebene zurück. false = hier war nichts zu schließen. */
  back() {
    if (!$('gift').hidden) { this.closeGift(); return true; }
    for (const id of ['guide', 'server']) if (!$(id).hidden) { if (id === 'guide') store.set('bruchbude.guide', 1); $(id).hidden = true; return true; }
    if (!$('editor').hidden) { $('ed-done').click(); return true; }
    if (this.locker.busy) return true;
    if (this.kitMode) { this.closeKit(); return true; }
    if ($('menu').hidden) return false;
    if (this.page !== 'play') this.go('play');
    return true;
  }
  /* Dieselben Seiten im laufenden Spiel, über der Pause */
  openKit(page = 'kit') { this.kitMode = true; $('menu').hidden = false; $('menu').classList.add('kit'); $('kitnote').hidden = page !== 'kit'; if (page === 'kit') this.sub.kit = 'gear'; this.go(page); }
  closeKit() { if (this.locker.busy || !this.kitMode) return; this.kitMode = false; $('menu').hidden = true; $('menu').classList.remove('kit'); $('kitnote').hidden = true; this.locker.hide(); }

  menu(show) {
    this.kitMode = false; $('menu').classList.remove('kit'); $('kitnote').hidden = true;
    $('menu').hidden = !show;
    if (show) { this.hud(false); this.pause(false); this.score([], false); document.body.classList.remove('matchend'); this.go(this.page === 'custom' ? 'custom' : 'play'); this.nextGift(); }
    else { $('server').hidden = $('guide').hidden = true; this.locker.hide(); }
  }

  // ── Figur, Ausrüstung, Münzen ──
  setAccount(a) { this.locker.setAccount(a); this.drawPick(); }
  freeBoxes(n) { const l = this.locker; if (l.acc) { l.acc.free = n; if (l.tab === 'boxes' && !l.busy) l.draw(); } }

  // ── Rewards aus und für andere Spiele ──
  gift(list, earned) { if (list && list.length) { this.gifts.push({ list, earned }); this.nextGift(); } }
  nextGift() {
    const g = this.gifts[0];
    if (!g || $('menu').hidden || this.kitMode || !$('gift').hidden) return;
    const t = window.aeRewards.text;
    $('gift-title').textContent = g.earned ? 'Fundstück auf der Baustelle' : 'Lieferung für dich';
    $('gift-intro').textContent = g.earned ? t.intro(g.list) : 'Kommt aus einem anderen Spiel. Jede Gratis-Kiste öffnet, was du willst: Werkzeug oder Spind.';
    $('gift-list').replaceChildren(...g.list.map((r) => {
      const art = el('span', 'gart'); art.innerHTML = r.kind === 'box' ? BOXART.werkzeug : GIFTART[r.kind];
      const row = el('li', '', art, el('div', '', el('strong', '', t.what(r)), el('small', '', g.earned ? `wartet in ${t.to(r).name}` : `${t.from(r).name}: ${t.why(r)}`)));
      if (g.earned) { const a = el('a', '', 'Hin'); a.href = t.to(r).url; a.setAttribute('aria-label', 'Zu ' + t.to(r).name); row.append(a); }
      return row;
    }));
    const open = $('b-giftopen'); open.hidden = g.earned;
    open.onclick = () => { this.closeGift(); this.go('skins', 'boxes'); };
    $('b-gift').textContent = g.earned ? 'Weiter' : 'Später'; $('b-gift').classList.toggle('go', g.earned);
    $('gift').hidden = false; (g.earned ? $('b-gift') : open).focus();
    this.sfx?.coins?.();
  }
  closeGift() { $('gift').hidden = true; this.gifts.shift(); this.nextGift(); }
  pickChar(i) { if (i !== this.locker.look.char) this.locker.equip({ char: i }); }
  drawPick() { if (this.locker) [...$('pick').querySelectorAll('button')].forEach((b, i) => b.classList.toggle('on', i === this.locker.look.char)); }
  coins(total, add, why) {
    const l = this.locker;
    if (l.acc) { l.acc.coins = total; l.coins(); }
    if (!add) return;
    this.sfx?.coins?.();
    const box = $('coinpop'), now = performance.now();
    // schnelle Folgen zusammenzählen
    if (this.cp && this.cp.why === (why || '') && now - this.cp.t < 1500 && this.cp.e.isConnected) { this.cp.n += add; clearTimeout(this.cp.k); }
    else { this.cp = { n: add, why: why || '', e: el('div') }; box.prepend(this.cp.e); while (box.children.length > 3) box.lastChild.remove(); }
    const c = this.cp; c.t = now; c.e.replaceChildren(coin('+' + de(c.n)), ...(why ? [' ' + why] : []));
    c.k = setTimeout(() => c.e.remove(), 2400);
  }

  setUser(u) {
    this.user = u;
    const w = $('who');
    if (u) w.replaceChildren(el('b', '', u.name));
    else { const b = el('button', '', 'Einloggen'); b.onclick = () => this.h.login?.(); w.replaceChildren(b); }
    if (this.locker.tab) this.locker.draw();
    this.playpage?.draw();
  }

  // ── Server ──
  setServer(sv) {
    this.server = sv = { ...sv };
    const i = sv.info || {}, list = $('sv-list'), a = this.arenas(), n = a.reduce((s, x) => s + (x.humans || 0), 0);
    $('svdot').className = sv.state;
    $('svdot').lastChild.textContent = { none: 'Kein Server', checking: 'Suche Server', online: n ? `${n} online` : 'Online', offline: 'Offline', old: 'Update nötig' }[sv.state];
    $('svdot').setAttribute('aria-label', 'Serverstatus: ' + $('svdot').lastChild.textContent);
    $('sv-line').textContent = {
      none: 'Es ist noch kein Server eingetragen. Gegen Bots üben geht trotzdem.',
      checking: 'Der Server wird gesucht ...',
      online: 'Der Server läuft.',
      offline: 'Der Server antwortet nicht. Ist der Laptop aus oder der Tunnel zu? Gegen Bots üben geht trotzdem.',
      old: 'Auf dem Server läuft eine andere Version als hier. Er braucht das Update, dann geht online wieder alles. Gegen Bots üben geht jetzt schon.',
    }[sv.state];
    const tick = a.length ? Math.max(...a.map((x) => x.tickMs || 0)) : NaN;
    const rows = sv.state === 'online' ? [['Ping', de(sv.ping) + ' ms'], ['Spieler', de(n)], ['Räume', de(a.length)], ['RAM', Number.isFinite(i.rssMB) ? ram(i.rssMB) : '–'], ['Tick', Number.isFinite(tick) ? de(tick, 1) + ' ms' : 'Leerlauf']] : [];
    list.replaceChildren(...rows.map(([k, v]) => el('div', '', el('dt', '', k), el('dd', '', v))));
    $('sv-chaos').hidden = sv.state !== 'online'; $('b-svcheck').hidden = sv.state === 'online' || sv.state === 'checking';
    if (sv.url && document.activeElement !== $('sv-url')) $('sv-url').value = sv.url;
    this.playpage?.draw();
  }
  arenas() { const l = this.server.info?.arenas; return this.server.state === 'online' && Array.isArray(l) ? l : []; }

  saveUrl() {
    const inp = $('sv-url'), note = $('sv-note');
    let v = inp.value.trim();
    if (v && !/^[a-z]+:\/\//i.test(v)) v = 'https://' + v;
    try {
      if (v) {
        const u = new URL(v), local = u.hostname === 'localhost' || u.hostname === '127.0.0.1';
        if (u.protocol !== 'https:' && !(local && u.protocol === 'http:')) throw 0;
        v = u.origin;
      }
    } catch { note.textContent = 'Das ist keine gültige https-Adresse.'; note.classList.add('bad'); return; }
    note.textContent = v ? 'Gespeichert.' : 'Eintrag gelöscht.'; note.classList.remove('bad');
    inp.value = v; inp.blur();
    this.h.saveServer?.(v);
  }

  setTop(list) {
    const o = $('toplist');
    if (!list?.length) { o.replaceChildren(el('li', 'empty', 'Noch keine Einträge. Die Liste kommt vom Server und zählt alle Online-Partien.')); return; }
    o.replaceChildren(el('li', 'head', el('span', '', 'Name'), el('span', '', 'Abschüsse'), el('span', '', 'Tode'), el('span', '', 'Verhältnis')),
      ...list.slice(0, 20).map((p) => el('li', this.user?.name === p.name ? 'me' : '', el('span', '', p.name), el('span', '', de(p.k)), el('span', '', de(p.d)), el('span', '', de(p.k / Math.max(1, p.d), 1)))));
  }

  // ── Dialoge ──
  connecting(text) { $('connect').hidden = !text; if (text) $('connect').querySelector('p').textContent = text; }
  error(title, text) {
    $('error').hidden = !title; if (!title) return;
    this.connecting(null);
    $('error').querySelector('h2').textContent = title; $('error').querySelector('p').textContent = text || '';
  }
  pause(show) {
    $('pause').hidden = !show;
    if (show) this.drawPauseRoom(); else this.closeKit();
  }
}
