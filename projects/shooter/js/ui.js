/* Menü, HUD und Dialoge. Reines DOM, kennt weder Netz noch 3D. */
import { WEAPONS, CHARS, CAUSE, COAT } from '../shared/const.js';
import { Locker, coin } from './locker.js';

const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const KEY = 'bruchbude.settings';
const DEFAULTS = { sens: 1, fov: 85, volume: 0.45, quality: 'auto', invertY: false, touchFire: true };
const CAUSES = Object.assign(WEAPONS.map((w) => w.name), { [CAUSE.NADE]: 'Granate', [CAUSE.CRUSH]: 'Trümmer', [CAUSE.ABILITY]: 'Fähigkeit' });
const de = (n, d = 0) => (Number.isFinite(n) ? n.toLocaleString('de-DE', { minimumFractionDigits: d, maximumFractionDigits: d }) : '–');
const ram = (mb) => (mb >= 1024 ? de(mb / 1024, 1) + ' GB' : de(mb) + ' MB');

export class UI {
  constructor(handlers) {
    this.h = handlers;
    this.c = {};            // zuletzt gezeichnete Werte
    this.dead = false;
    this.hasTarget = false;
    this.user = null;
    this.server = { state: 'checking' };
    this.hist = [];
    this.settings = { ...DEFAULTS };
    try {
      const saved = JSON.parse(localStorage.getItem(KEY)) || {};
      for (const k in DEFAULTS) if (typeof saved[k] === typeof DEFAULTS[k]) this.settings[k] = saved[k];
    } catch { /* kaputte Einstellungen ignorieren */ }
    this.sfx = null;
    this.build();
  }

  /* Setzt nur, wenn sich der Wert geändert hat */
  put(key, val, fn) { if (this.c[key] !== val) { this.c[key] = val; fn(val); } }

  build() {
    const h = this.h;
    this.modes = [...document.querySelectorAll('#modes button')];
    for (const b of this.modes) b.onclick = () => {
      const m = b.dataset.mode;
      if (b.getAttribute('aria-disabled') === 'true') { this.tab('server'); return; }
      if (m !== 'offline' && !this.user) h.login?.(); else h.play?.(m);
    };
    for (const b of document.querySelectorAll('#tabs button')) b.onclick = () => this.tab(b.dataset.tab);
    $('b-resume').onclick = () => h.resume?.();
    $('b-leave').onclick = $('b-cancel').onclick = () => h.leave?.();
    $('b-error').onclick = () => { $('error').hidden = true; h.leave?.(); };
    $('b-respawn').onclick = () => h.respawn?.();
    $('b-stats').onclick = () => this.toggleStats();
    $('sv-edit').querySelector('form').onsubmit = (e) => { e.preventDefault(); this.saveUrl(); };

    for (let i = 0; i < 4; i++) {
      const b = el('button'); b.dataset.w = i;
      b.append(el('kbd', '', i + 1), document.createTextNode(''));
      $('weapons').append(b);
    }
    CHARS.forEach((c, i) => {
      const b = el('button'); b.append(el('kbd', '', i + 1), document.createTextNode(c.name)); b.onclick = () => this.pickChar(i);
      $('pick').append(b);
    });
    const kit = el('button', '', 'Waffen'); kit.prepend(el('kbd', '', 'B')); kit.onclick = () => this.onKit?.(); $('pick').append(kit, el('small', '', 'Gilt ab dem nächsten Leben'));
    $('b-kit').onclick = () => this.openKit();
    this.wbtn = [...$('weapons').children];
    this.dirs = Array.from({ length: 6 }, () => { const i = el('i'); $('dmgdirs').append(i); return { e: i, id: 0, t: -1e9, ms: 1, x: 0, z: 0, dmg: 0, on: false }; });

    const keys = matchMedia('(pointer: coarse)').matches
      ? [['Links ziehen', 'Laufen'], ['Rechts ziehen', 'Umsehen'], ['Fadenkreuz-Knopf', 'Schießen, beim Halten weiter zielen'], ['Pfeil runter', 'Ducken, im Lauf rutschen'], ['Waffenname', 'Waffe wechseln'], ['E und X', 'Fähigkeit und Ultimate']]
      : [['WASD', 'Laufen'], ['Leertaste', 'Springen, halten zum Weiterhüpfen'], ['Shift / C', 'Ducken, im Lauf rutschen'], ['Maus links', 'Schießen'], ['Maus rechts', 'Zielen'], ['1-4 / Mausrad', 'Waffe wechseln'], ['E', 'Fähigkeit deiner Figur'], ['X / F', 'Ultimate, wenn die Punkte reichen'], ['R', 'Nachladen'], ['G / Q', 'Granate'], ['B', 'Figur und Waffen ändern'], ['Tab', 'Punktestand'], ['F2', 'Server-Anzeige']];
    for (const [k, v] of keys) $('keys').append(el('dt', '', k), el('dd', '', v));

    this.buildSettings();
    this.locker = new Locker(this); this.drawPick();
    this.tab('server');
    this.setUser(null); this.setServer({ state: 'checking' }); this.setTop([]);
  }

  // ── Figur, Ausrüstung, Münzen ──
  setAccount(a) { this.locker.setAccount(a); this.drawPick(); }
  openKit() { this.locker.open('gear', true); }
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

  tab(name) {
    for (const b of document.querySelectorAll('#tabs button')) b.classList.toggle('on', b.dataset.tab === name);
    for (const p of document.querySelectorAll('[data-pane]')) p.classList.toggle('on', p.dataset.pane === name);
  }

  buildSettings() {
    const f = $('settings'), s = this.settings;
    f.onsubmit = (e) => e.preventDefault();
    const save = () => {
      try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* privater Modus */ }
      this.h.settings?.(s);
    };
    const range = (key, label, min, max, step, fmt) => {
      const l = el('label', '', label), r = el('input'), o = el('output', '', fmt(s[key]));
      r.type = 'range'; r.min = min; r.max = max; r.step = step; r.value = s[key]; r.id = 'set-' + key; l.htmlFor = r.id;
      r.oninput = () => { s[key] = +r.value; o.textContent = fmt(s[key]); save(); };
      f.append(l, r, o);
    };
    const check = (key, label) => {
      const l = el('label', 'wide', label), r = el('input');
      r.type = 'checkbox'; r.checked = s[key]; r.id = 'set-' + key; l.htmlFor = r.id;
      r.onchange = () => { s[key] = r.checked; save(); };
      f.append(l, r);
    };
    range('sens', 'Empfindlichkeit', 0.2, 3, 0.05, (v) => de(v, 2));
    range('fov', 'Sichtfeld', 65, 110, 1, (v) => v + '°');
    range('volume', 'Lautstärke', 0, 1, 0.05, (v) => Math.round(v * 100) + '%');
    const l = el('label', '', 'Grafik'), q = el('select'); q.id = 'set-quality'; l.htmlFor = q.id;
    for (const [v, t] of [['auto', 'Automatisch'], ['low', 'Niedrig'], ['mid', 'Mittel'], ['high', 'Hoch']]) { const o = el('option', '', t); o.value = v; q.append(o); }
    q.value = s.quality; q.onchange = () => { s.quality = q.value; save(); };
    f.append(l, q);
    check('invertY', 'Y-Achse umkehren');
    if (navigator.maxTouchPoints > 0) check('touchFire', 'Touch: selbst feuern, wenn ein Gegner im Fadenkreuz ist');
  }

  /* ── Menü ── */
  menu(show) {
    $('menu').hidden = !show;
    if (show) { $('settings').parentNode !== document.querySelector('[data-pane=set]') && document.querySelector('[data-pane=set]').append($('settings')); this.hud(false); this.pause(false); this.score([], false); }
    this.locker.close(); this.locker.stage();
  }

  setUser(u) {
    this.user = u; if (this.locker?.tab) this.locker.draw();
    const w = $('who'); w.replaceChildren();
    if (u) w.append('Eingeloggt als ', el('b', '', u.name));
    else {
      const b = el('button', '', 'Einloggen'); b.onclick = () => this.h.login?.();
      w.append('Für die Online-Arenen brauchst du dein Aenesche.de-Login. ', b);
    }
    this.drawModes();
  }

  setServer(sv) {
    this.server = sv = { ...sv };
    const line = $('sv-line'), list = $('sv-list'), i = sv.info || {};
    line.className = sv.state;
    list.replaceChildren();
    line.textContent = {
      none: 'Es ist noch kein Server eingetragen. Üben geht trotzdem.',
      checking: 'Server wird gesucht …',
      online: 'Server läuft',
      offline: 'Der Server antwortet nicht. Laptop aus oder Tunnel zu?',
      old: 'Der Server läuft noch mit der alten Version. Er braucht ein Update.',
    }[sv.state];
    if (sv.state === 'offline') { const b = el('button', '', 'Nochmal prüfen'); b.onclick = () => this.h.saveServer?.(sv.url || ''); line.append(b); }
    if (sv.state === 'online') {
      const a = this.sumArenas(i);
      const rows = [['Ping', de(sv.ping) + ' ms'], ['Spieler', de(a.humans)], ['RAM', Number.isFinite(i.rssMB) ? ram(i.rssMB) : '–'], ['Tick', Number.isFinite(a.tickMs) ? de(a.tickMs, 1) + ' ms' : 'Leerlauf']];
      for (const [k, v] of rows) { const d = el('div'); d.append(el('dt', '', k), el('dd', '', v)); list.append(d); }
    }
    if (sv.url && document.activeElement !== $('sv-url')) $('sv-url').value = sv.url;
    this.drawModes();
  }

  sumArenas(i) {
    const list = Array.isArray(i.arenas) ? i.arenas : Object.entries(i.arenas || {}).map(([mode, a]) => ({ mode, ...a }));
    return {
      list, humans: i.humans ?? list.reduce((n, a) => n + (a.humans || 0), 0),
      tickMs: i.tickMs ?? (list.length ? Math.max(...list.map((a) => a.tickMs || 0)) : NaN),
    };
  }

  drawModes() {
    if (!this.modes) return;
    const sv = this.server, on = sv.state === 'online', a = on ? this.sumArenas(sv.info || {}).list : [];
    for (const b of this.modes) {
      const m = b.dataset.mode, em = b.querySelector('em');
      if (m === 'offline') { b.classList.toggle('lead', !on); em.textContent = ''; continue; }
      b.setAttribute('aria-disabled', String(!on));
      b.classList.toggle('lead', on && m === 'live');
      const n = a.find((x) => x.mode === m)?.humans || 0;
      em.textContent = !on ? { none: 'kein Server', checking: 'suche …', offline: 'offline', old: 'braucht Update' }[sv.state]
        : !this.user ? 'mit Login' : n ? `${n} online` : 'gerade leer';
    }
  }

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
    } catch { note.textContent = 'Das ist keine gültige https-Adresse.'; note.style.color = 'var(--red)'; return; }
    note.textContent = v ? 'Gespeichert.' : 'Eintrag gelöscht.'; note.style.color = '';
    inp.value = v; inp.blur();
    this.h.saveServer?.(v);
  }

  setTop(list) {
    const o = $('toplist'); o.replaceChildren();
    if (!list?.length) { o.append(el('li', 'empty', 'Noch keine Einträge. Die Liste kommt vom Server und zählt alle Online-Runden.')); return; }
    for (const p of list.slice(0, 10)) { const li = el('li'); li.append(el('span', '', p.name), el('span', '', `${de(p.k)} / ${de(p.d)}`)); li.title = 'Abschüsse / Tode'; o.append(li); }
  }

  connecting(text) { $('connect').hidden = !text; if (text) $('connect').querySelector('p').textContent = text; }
  error(title, text) {
    $('error').hidden = !title; if (!title) return;
    this.connecting(null);
    $('error').querySelector('h2').textContent = title; $('error').querySelector('p').textContent = text || '';
  }
  pause(show) {
    $('pause').hidden = !show;
    if (show) $('pauseset').append($('settings')); else if (this.locker.kit) this.locker.close();
  }

  /* ── HUD ── */
  hud(show) { $('hud').hidden = !show; document.body.classList.toggle('ingame', !!show); if (!show) { this.death(null); this.killcam(null); this.target(null); } else this.hist.length = 0; }

  self(s) {
    const hp = Math.ceil(s.hp);
    this.put('hp', hp, () => {
      $('hp').textContent = hp; $('hpbar').firstChild.style.transform = `scaleX(${Math.max(0, hp) / 100})`;
      $('life').classList.toggle('low', hp <= 35);
      $('hurt').style.opacity = s.alive === false ? 0 : hp < 45 ? (45 - hp) / 60 : 0;
    });
    this.put('sh', Math.round((s.shield || 0) / COAT.shield * 50), (v) => { $('shield').firstChild.style.transform = `scaleX(${Math.min(1, v / 50)})`; $('shield').classList.toggle('on', v > 0); });
    this.put('haste', !!s.haste, (v) => $('life').classList.toggle('haste', v));
    if (s.loadout) this.put('lo', s.loadout.join(), () => { this.wbtn.forEach((b, i) => { b.lastChild.textContent = WEAPONS[s.loadout[i]].name; }); });
    this.put('w', s.slot, (w) => { this.wbtn.forEach((b, i) => b.classList.toggle('on', i === w)); });
    const ammo = s.ammo[s.slot];
    this.put('ammo', ammo * 1000 + s.mag, () => {
      const a = $('ammonum'); a.firstChild.textContent = ammo; a.lastChild.textContent = s.mag;
      $('ammo').classList.toggle('low', ammo <= s.mag * 0.2);
    });
    for (const [i, n] of (s.loadout ? s.ammo.entries() : [])) this.put('em' + i, n === 0, (v) => this.wbtn[i].classList.toggle('empty', v));
    if (s.char !== undefined) {
      const c = CHARS[s.char];
      this.put('ch', s.char, () => {
        for (const [k, a] of [['e', c.e], ['x', c.x]]) $('sk-' + k).querySelector('span').textContent = a.name;
        document.querySelector('[data-t=ability]').setAttribute('aria-label', c.e.name); document.querySelector('[data-t=ult]').setAttribute('aria-label', c.x.name);
      });
      const eOk = s.abCd >= 1, uMax = s.ultMax || c.x.cost, u = Math.min(uMax, s.ult), xOk = u >= uMax;
      this.skill('e', s.abCd, eOk, eOk ? 'bereit' : Math.max(1, Math.ceil(s.abSec)) + ' s');
      this.skill('x', u / uMax, xOk, xOk ? 'bereit' : `${Math.floor(u)}/${uMax}`);
    }
    this.put('rel', Math.round((s.reload || 0) * 50), (v) => { $('reload').firstChild.style.transform = `scaleX(${v / 50})`; });
    this.put('nade', Math.round(s.nade * 50), (v) => {
      $('nade').querySelector('i').style.transform = `scaleX(${v / 50})`; $('nade').classList.toggle('ready', v === 50);
      document.querySelector('[data-t=nade]').style.opacity = v === 50 ? 1 : 0.45;
    });
  }

  skill(k, part, ok, text) {
    const t = document.querySelector(k === 'e' ? '[data-t=ability]' : '[data-t=ult]'), d = $('sk-' + k);
    this.put('sp' + k, Math.round(Math.max(0, Math.min(1, part)) * 60), (v) => { d.firstElementChild.style.transform = `scaleX(${v / 60})`; t.firstElementChild.style.transform = `scaleY(${v / 60})`; });
    this.put('so' + k, ok, (v) => { d.classList.toggle('ready', v); t.classList.toggle('ready', v); });
    this.put('st' + k, text, () => { d.lastElementChild.textContent = text; t.lastElementChild.textContent = ok ? k.toUpperCase() : text.replace(' s', ''); });
  }

  crosshair(c) {
    const scope = !!c.sniper && c.zoom > 0.6 && !c.hidden;
    this.put('scope', scope, (v) => { $('scope').hidden = !v; });
    this.put('chide', !!c.hidden || (c.sniper && c.zoom > 0.6), (v) => { $('cross').style.visibility = v ? 'hidden' : ''; });
    this.put('cs', Math.round(Math.min(90, Math.max(2, c.spread)) * 2) / 2, (v) => { $('cross').style.setProperty('--s', v + 'px'); });
  }

  target(name) {
    this.hasTarget = !!name;
    this.put('target', name || '', (v) => { $('target').textContent = v; $('cross').classList.toggle('foe', !!v); });
  }

  hitmarker(head, kill, dmg) {
    const m = $('hitmark'); m.className = kill ? 'kill' : head ? 'head' : '';
    this.hm?.cancel();
    this.hm = m.animate([{ opacity: 1, transform: 'scale(1.35)' }, { opacity: 1, transform: 'scale(1)', offset: 0.35 }, { opacity: 0, transform: 'scale(1)' }], kill ? 480 : 230);
    if (!dmg) return;
    // Treffer kurz hintereinander zusammenzählen, sonst Zahlensalat bei der Schrotflinte
    const now = performance.now(), box = $('dmgnums');
    if (this.dn && now - this.dn.t < 260 && this.dn.e.isConnected) { this.dn.sum += dmg; this.dn.t = now; this.dn.e.textContent = Math.round(this.dn.sum); if (kill) this.dn.e.className = 'kill'; return; }
    const e = el('b', kill ? 'kill' : head ? 'head' : '', Math.round(dmg));
    box.append(e); this.dn = { e, t: now, sum: dmg };
    const x = (Math.random() - 0.5) * 14;
    e.animate([{ transform: `translate(${x}px,0)`, opacity: 1 }, { transform: `translate(${x + 8}px,-16px)`, opacity: 1, offset: 0.6 }, { transform: `translate(${x + 12}px,-34px)`, opacity: 0 }], { duration: 850, easing: 'ease-out' }).onfinish = () => e.remove();
  }

  /* Merkt sich den Ort des Schützen. aimHurt() dreht die Pfeile in jedem Bild nach,
     deshalb zeigen sie auch beim Umdrehen und Laufen weiter auf ihn. */
  hurtFrom(id, x, z, dmg) {
    const now = performance.now();
    let d = this.dirs.find((q) => q.id === id && now - q.t < q.ms);
    if (!d) d = this.dirs.reduce((a, q) => (q.t < a.t ? q : a));
    const sum = d.id === id && now - d.t < d.ms ? d.dmg * 0.6 + dmg : dmg;
    Object.assign(d, { id, x, z, t: now, dmg: sum, ms: 2600 });
    d.e.style.setProperty('--k', Math.min(1.5, 0.85 + sum / 70));
  }
  aimHurt(yaw, x, z) {
    const now = performance.now();
    for (const d of this.dirs) {
      const f = (now - d.t) / d.ms, on = f < 1 && !this.dead;
      if (!on) { if (d.on) { d.on = false; d.e.style.opacity = 0; } continue; }
      d.on = true;
      d.e.style.opacity = f < 0.55 ? 1 : (1 - f) / 0.45;
      d.e.style.transform = `rotate(${yaw - Math.atan2(-(d.x - x), -(d.z - z))}rad)`;
    }
  }

  feed(k) {
    const f = $('feed'), d = el('div', [k.head ? 'head' : '', k.mine || ''].join(' ').trim());
    const own = !k.killer || k.killer === k.victim;
    if (own) d.append(k.victim, el('span', '', k.cause === CAUSE.CRUSH ? 'von Trümmern begraben' : 'selbst erledigt'));
    else d.append(k.killer, el('span', '', CAUSES[k.cause] + (k.head ? ', Kopf' : '')), k.victim);
    // eigene Meldungen nie von Botgefechten verdrängen lassen
    f.prepend(d);
    while (f.children.length > 6) { const kids = [...f.children]; (kids.reverse().find((x) => !x.matches('.kill, .death')) || f.lastChild).remove(); }
    setTimeout(() => { d.style.opacity = 0; setTimeout(() => d.remove(), 400); }, k.mine ? 6500 : 4200);
  }

  hang(on) { $('hang').hidden = !on; }
  banner(text, sub, ms = 2500) {
    const b = $('banner'); clearTimeout(this.bt);
    b.firstChild.textContent = text || ''; b.lastChild.textContent = sub || '';
    b.classList.toggle('on', !!text);
    if (text) this.bt = setTimeout(() => b.classList.remove('on'), ms);
  }

  timer(sec, isBreak) {
    const s = Math.max(0, Math.ceil(sec));
    this.put('time', s, () => { $('time').textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; $('time').style.color = s <= 10 && !isBreak ? 'var(--red)' : ''; });
    this.put('brk', !!isBreak, (v) => { $('timelabel').textContent = v ? 'neues Viertel' : ''; });
  }
  rank(pos, kills) { this.put('rank', `Platz ${pos}, ${kills} ${kills === 1 ? 'Abschuss' : 'Abschüsse'}`, (v) => { $('rank').textContent = v; }); }

  score(list, show) {
    $('scorebox').hidden = !show; if (!show) return;
    const tb = $('scorebox').querySelector('tbody'), rows = [];
    const max = Math.max(5, Math.floor((innerHeight - 170) / (innerHeight < 520 ? 21 : 29)));
    const me = list.findIndex((p) => p.me);
    const row = (p, i) => { const r = el('tr', p.me ? 'me' : p.bot ? 'bot' : ''); r.append(el('td', '', i + 1), el('td', '', p.name + (p.bot ? ' (Bot)' : '')), el('td', '', p.k), el('td', '', p.d)); return r; };
    list.slice(0, me >= max ? max - 1 : max).forEach((p, i) => rows.push(row(p, i)));
    if (me >= max) { const g = el('tr', 'gap'); g.append(el('td')); rows.push(g, row(list[me], me)); }
    tb.replaceChildren(...rows);
  }

  death(d) {
    if (d && !this.dead) this.deadAt = performance.now();
    this.dead = !!d;
    this.put('death', !!d, (v) => { $('death').hidden = !v; if (v) $('hurt').style.opacity = 0; });
    if (!d) return;
    const own = !d.killer;
    this.put('dk', d.killer + '|' + d.cause, () => { $('death').querySelector('strong').textContent = own ? (d.cause === CAUSE.CRUSH ? 'Von Trümmern begraben' : 'Selbst erledigt') : `Erledigt von ${d.killer}`; });
    const cause = own ? '' : (CAUSES[d.cause] || '') + ', ';
    this.put('ds', cause + Math.ceil(d.seconds), () => {
      const s = Math.max(0, Math.ceil(d.seconds));
      $('death').querySelector('span').textContent = `${cause}${own ? 'W' : 'w'}eiter in ${s} s` + (document.body.classList.contains('touch') ? '' : ' oder mit Leertaste');
    });
  }
  killcam(name) { this.put('kc', name || '', (v) => { $('killcam').hidden = !v; $('killcam').textContent = v ? `Aus der Sicht von ${v}` : ''; }); }

  /* ── Server-Anzeige ── */
  toggleStats() { $('stats').hidden = !$('stats').hidden; if (!$('stats').hidden) this.drawStats(); }
  stats(o, net) {
    this.last = [o, net];
    this.hist.push([o.tickMs || 0, o.tickP99 || 0]); if (this.hist.length > 120) this.hist.shift();
    if (!$('stats').hidden) this.drawStats();
  }
  drawStats() {
    if (!this.last) return;
    const [o, n] = this.last;
    $('st-title').textContent = n.local ? 'Dein Browser als Server' : 'Server';
    $('st-tick').textContent = `${de(o.tickMs, 1)} ms je Tick`;
    const rows = [
      ['Ticks/s', de(o.hz)], ['Spitze', de(o.tickP99, 1) + ' ms'], ['Bots', de(o.bots)], ['Spieler', de(o.humans)],
      ['rein/s', de(o.inMsgs)], ['raus/s', de(o.outMsgs)], ['Ping', n.local ? '0 ms' : de(n.ping) + ' ms'], ['FPS', de(n.fps)],
      ['Senden', de(o.outKB) + ' kB/s'], ['Zu dir', de(n.kbIn) + ' kB/s'],
    ];
    if (!n.local) rows.push(['Leitung hing', de(n.gaps) + ' mal/min', 1], ['Server hing', Number.isFinite(o.hang) ? `längstens ${de(o.hang)} ms` : '–', 1]);
    if (Number.isFinite(o.rssMB)) rows.push(['RAM', ram(o.rssMB) + (o.ramTotalMB ? ' von ' + ram(o.ramTotalMB) : ''), 1]);
    if (Number.isFinite(o.load)) rows.push(['Last', `${de(o.load, 1)} bei ${o.cores} Kernen`, 1]);
    $('st-list').replaceChildren(...rows.map(([k, v, w]) => { const d = el('div', w ? 'wide' : ''); d.append(el('dt', '', k), el('dd', '', v)); return d; }));
    const c = $('st-graph'), g = c.getContext('2d'), w = c.width, hh = c.height, BUD = 16.7;
    const top = Math.max(20, ...this.hist.map((x) => x[1])) * 1.05, y = (v) => hh - (v / top) * hh, step = w / 119, x0 = w - (this.hist.length - 1) * step;
    g.clearRect(0, 0, w, hh); g.fillStyle = '#1d1d23'; g.fillRect(0, 0, w, hh);
    this.hist.forEach(([m, p], i) => {
      const x = x0 + i * step;
      g.fillStyle = p > BUD ? '#8a3a30' : '#4a4a56'; g.fillRect(x, y(p), step + 0.5, hh - y(p));
      g.fillStyle = m > BUD ? '#ff5a47' : '#f5c77e'; g.fillRect(x, y(m), step + 0.5, hh - y(m));
    });
    g.strokeStyle = '#ececf1'; g.lineWidth = 2; g.setLineDash([8, 6]); g.beginPath(); g.moveTo(0, y(BUD)); g.lineTo(w, y(BUD)); g.stroke(); g.setLineDash([]);
    g.font = '20px "Space Mono", monospace'; g.fillStyle = '#0c0c0f'; g.fillRect(0, y(BUD) + 3, 168, 25); g.fillStyle = '#ececf1'; g.fillText('Limit 16,7 ms', 6, y(BUD) + 22);
  }

  chaosControls(show, bots, max = 400) {
    $('chaos').hidden = !show; if (!show) return;
    $('chaos').querySelector('b').textContent = bots;
    const opts = [...new Set([16, 64, 128, 200, 300, max].filter((n) => n <= max))];
    $('chaos').lastElementChild.replaceChildren(...opts.map((n) => { const b = el('button', n === bots ? 'on' : '', n); b.onclick = () => { this.chaosControls(true, n, max); this.h.setBots?.(n); }; return b; }));
  }
}
