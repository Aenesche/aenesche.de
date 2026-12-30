/* Anzeige im Spiel: Stand, Waffen, Meldungen, Runden. Basisklasse von UI, reines DOM. */
import { WEAPONS, CHARS, CAUSE, COAT, NONE, INF } from '../shared/const.js';
import { TEAMS, modeOf } from '../shared/modes.js';
import { gun } from './icons.js';
import { keyLabel, keyOf } from './keys.js';
import { $, el, de, ram } from './dom.js';

const CAUSES = Object.assign(WEAPONS.map((w) => w.name), { [CAUSE.NADE]: 'Granate', [CAUSE.CRUSH]: 'Trümmer', [CAUSE.ABILITY]: 'Fähigkeit' });
const calm = matchMedia('(prefers-reduced-motion: reduce)');

export class Hud {
  /* Setzt nur, wenn sich der Wert geändert hat */
  put(key, val, fn) { if (this.c[key] !== val) { this.c[key] = val; fn(val); } }

  buildHud() {
    const h = this.h;
    $('b-respawn').onclick = () => h.respawn?.();
    $('b-stats').onclick = () => this.toggleStats();
    for (let i = 0; i < 4; i++) {
      const b = el('button'); b.dataset.w = i;
      b.append(el('kbd', '', i + 1), el('span'), el('em'));
      $('weapons').append(b);
    }
    this.wbtn = [...$('weapons').children];
    CHARS.forEach((c, i) => {
      const b = el('button'); b.append(el('kbd', '', i + 1), c.name); b.onclick = () => this.pickChar(i);
      $('pick').append(b);
    });
    const kit = el('button', '', 'Waffen'); kit.prepend(el('kbd', '', 'B')); kit.onclick = () => this.onKit?.(); $('pick').append(kit, el('small', '', 'Gilt ab dem nächsten Leben'));
    this.dirs = Array.from({ length: 6 }, () => { const i = el('i'); $('dmgdirs').append(i); return { e: i, id: 0, t: -1e9, ms: 1, x: 0, z: 0, dmg: 0, on: false }; });
    this.tms = [...document.querySelectorAll('.tm')];
    this.tms.forEach((t, i) => { t.style.setProperty('--t', TEAMS[i].css); t.setAttribute('aria-label', 'Team ' + TEAMS[i].name); });
    this.keyCaps();
  }
  keyCaps() {
    const k = this.settings.keys, cap = (id) => keyLabel(keyOf(k, id));
    $('sk-e').querySelector('kbd').textContent = cap('ability'); $('sk-x').querySelector('kbd').textContent = cap('ult');
    $('nade').querySelector('kbd').textContent = cap('nade'); $('prompt').firstChild.textContent = cap('use');
    $('pick').lastChild.previousSibling.firstChild.textContent = cap('kit');
  }

  hud(show) {
    $('hud').hidden = !show; document.body.classList.toggle('ingame', !!show);
    if (show) { this.hist.length = 0; return; }
    this.death(null); this.killcam(null); this.target(null); this.prompt(null); this.spectate(null); this.hang(false); this.banner('');
    this.mt = null; this.rm = null; this.loadout = null; this.rk = null; $('intro').hidden = $('lobby').hidden = true; $('feed').replaceChildren(); $('coinpop').replaceChildren();
    this.drawTop();
  }

  // ── Partie: Teams, Runden, Phasen ──
  room(r) { this.rm = r; this.drawLobby(); this.drawTop(); this.drawPauseRoom(); }
  get rounds() { return this.rm?.rules?.flow === 'rounds'; }

  match(m, { team = -1, myId = 0 } = {}) {
    const was = this.mt, fresh = !was || was.phase !== m.phase || was.round !== m.round;
    this.mt = m; this.team = team; this.myId = myId;
    this.drawTop(); this.drawLobby();
    if (!fresh) return;
    const p = m.phase, intro = $('intro');
    intro.hidden = p !== 'ready';
    if (p === 'ready') { this.banner(''); this.drawIntro(m, team); }
    else if (p === 'live' && was?.phase === 'ready') this.banner('Los!', '', 900);
    else if (p === 'over') {
      const s = m.score ? `${m.score[0]} : ${m.score[1]}` : '', w = m.winner;
      this.banner(this.won(m) ? 'Runde gewonnen' : !w ? 'Unentschieden' : w.name ? `${w.name} holt die Runde` : `Runde für ${TEAMS[w.team].name}`, s, 3600);
    } else if (p === 'end') this.banner('');
    document.body.classList.toggle('matchend', p === 'end');
  }
  won(m) { const w = m.winner; return !!w && (m.score ? w.team === this.team : w.id === this.myId); }
  modeName() { return modeOf(this.rm?.mode)?.name || ''; }

  drawIntro(m, team) {
    const [t, s, w, n] = $('intro').children;
    t.textContent = this.rounds ? `Runde ${m.round}` : this.modeName();
    const g = m.goal, r = this.rm?.rules;
    s.textContent = team >= 0 ? `Du spielst für ${TEAMS[team].name}` : this.rounds ? 'Wer zuletzt steht, gewinnt' : g ? `Wer zuerst ${g} Abschüsse hat, gewinnt` : '';
    s.style.color = team >= 0 ? TEAMS[team].css : '';
    w.replaceChildren(...(m.weapon != null ? [gun(m.weapon), el('span', '', WEAPONS[m.weapon].name)]
      : r?.weapons === 'map' ? [el('span', '', 'Waffen liegen auf der Karte')] : []));
    w.hidden = !w.childNodes.length; n.textContent = '';
    this.c.count = null;
  }

  drawTop() {
    const m = this.mt, teams = !!m?.score && m.phase !== 'wait', size = this.rm?.rules?.size || 0;
    this.tms.forEach((e, i) => {
      e.hidden = !teams; if (!teams) return;
      e.classList.toggle('mine', i === this.team);
      e.querySelector('b').textContent = m.score[i];
      const left = Array.isArray(m.left) ? m.left[i] : null, live = e.querySelector('.live');
      live.replaceChildren(...(left == null ? [] : Array.from({ length: Math.max(size, left) }, (_, k) => el('i', k < left ? 'on' : ''))));
    });
    const lab = { wait: 'Warten', over: 'Pause', end: 'Ende' }[m?.phase] || (this.rounds && m?.round ? `Runde ${m.round}` : teams && m.goal ? `bis ${m.goal}` : '');
    $('timelabel').textContent = lab;
    $('time').hidden = m?.phase === 'wait';
    this.drawRank();
  }
  rank(pos, kills) { this.rk = [pos, kills]; this.drawRank(); }
  drawRank() {
    const m = this.mt, r = this.rk; let t = '';
    if (!m?.score) {
      if (this.rounds && m) t = m.phase === 'live' && Number.isFinite(m.left) ? `noch ${m.left} übrig` : r ? `Platz ${r[0]}` : '';
      else if (r) t = `Platz ${r[0]}, ${r[1]}${m?.goal ? ' von ' + m.goal : ''} ${r[1] === 1 && !m?.goal ? 'Abschuss' : 'Abschüsse'}`;
    }
    this.put('rank', t, (v) => { $('rank').textContent = v; });
  }

  timer(sec, isBreak) {
    const s = Math.max(0, Math.ceil(sec)), p = this.mt?.phase;
    if (p === 'ready') this.put('count', s, () => {
      const b = $('intro').lastChild; b.textContent = s || '';
      if (!calm.matches) b.animate([{ transform: 'scale(1.5)', opacity: 0 }, { transform: 'scale(1)', opacity: 1 }], { duration: 220, easing: 'ease-out' });
      if (s > 0 && s <= 3) this.sfx?.count?.(s);
    });
    const hurry = s <= 10 && !isBreak && p !== 'ready' && p !== 'end' && p !== 'over';
    this.put('time', s + (hurry ? '!' : ''), () => { $('time').textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; $('time').classList.toggle('hurry', hurry); });
    this.put('foot', p === 'end' ? s : p === 'over' ? 'over' : '', () => { $('sb-foot').textContent = p === 'end' ? `Neue Karte in ${s} s. Du bleibst automatisch dabei.` : ''; });
  }

  // Warten auf Mitspieler, mit Raumcode
  drawLobby() {
    const b = $('lobby'), m = this.mt, r = this.rm, on = m?.phase === 'wait' && !!r;
    b.hidden = !on; if (!on) return;
    b.replaceChildren(el('strong', '', 'Warte auf Mitspieler'), ...(r.code
      ? [el('span', 'code', r.code), el('p', '', document.body.classList.contains('touch') ? 'Der Link zum Einladen steht in der Pause.' : 'Mit Esc in die Pause, dort kannst du den Link kopieren.')]
      : [el('p', '', 'Sobald jemand dazukommt, geht es los. Lauf dich solange warm.')]));
  }
  drawPauseRoom() {
    const b = $('p-room'), r = this.rm; b.hidden = !r?.code; if (!r?.code) return;
    const copy = el('button', '', 'Link kopieren');
    copy.onclick = async () => {
      const link = `${location.origin}${location.pathname}?raum=${r.code}`;
      try { await navigator.clipboard.writeText(link); copy.textContent = 'Kopiert'; } catch { copy.replaceWith(Object.assign(el('input'), { value: link, readOnly: true, onfocus() { this.select(); } })); }
      setTimeout(() => { copy.textContent = 'Link kopieren'; }, 2000);
    };
    b.replaceChildren(el('div', '', el('small', '', 'Raumcode'), el('span', 'code', r.code)), copy);
  }

  spectate(name) {
    this.put('spec', name || '', (v) => { $('spec').hidden = !v; $('spec').firstChild.textContent = 'Du schaust zu:'; $('spec').lastChild.textContent = v; });
  }
  prompt(text) {
    this.put('prompt', text || '', (v) => {
      const t = v.replace(/^\S{1,9}\s{2,}/, ''), u = document.querySelector('[data-t=use]');
      $('prompt').hidden = u.hidden = !v; $('prompt').lastChild.textContent = t; u.firstChild.textContent = t;
    });
  }

  // ── Eigene Werte ──
  self(s) {
    const hp = Math.ceil(s.hp);
    this.put('hp', hp, () => {
      $('hp').textContent = hp; $('hpbar').firstChild.style.transform = `scaleX(${Math.max(0, hp) / 100})`;
      $('life').classList.toggle('low', hp <= 35);
      $('hurt').style.opacity = s.alive === false ? 0 : hp < 45 ? (45 - hp) / 60 : 0;
    });
    this.put('sh', Math.round((s.shield || 0) / COAT.shield * 50), (v) => { $('shield').firstChild.style.transform = `scaleX(${Math.min(1, v / 50)})`; $('shield').classList.toggle('on', v > 0); });
    this.put('haste', !!s.haste, (v) => $('life').classList.toggle('haste', v));
    if (s.loadout) this.put('lo', s.loadout.join(), () => {
      this.loadout = [...s.loadout];
      this.wbtn.forEach((b, i) => { const w = s.loadout[i], no = w === NONE; b.hidden = no; if (no) return; b.children[1].replaceChildren(gun(w)); b.children[2].textContent = WEAPONS[w].name; b.setAttribute('aria-label', WEAPONS[w].name); });
      $('weapons').classList.toggle('single', s.loadout.filter((w) => w !== NONE).length < 2);
    });
    this.put('w', s.slot, (w) => { this.wbtn.forEach((b, i) => b.classList.toggle('on', i === w)); });
    const ammo = s.ammo[s.slot], res = s.reserve ? s.reserve[s.slot] : INF;
    this.put('ammo', ammo + '/' + s.mag + '/' + res, () => {
      $('ammonum').firstChild.textContent = ammo; $('ammonum').lastChild.textContent = res === INF ? '' : res;
      $('ammo').classList.toggle('low', ammo <= s.mag * 0.2); $('ammo').classList.toggle('dry', res === 0);
    });
    if (s.loadout) s.ammo.forEach((n, i) => this.put('em' + i, n === 0 && (!s.reserve || s.reserve[i] === 0), (v) => this.wbtn[i].classList.toggle('empty', v)));
    if (s.char !== undefined) {
      const c = CHARS[s.char], off = this.rm?.rules?.abilities === false;
      this.put('ch', s.char, () => {
        for (const [k, a] of [['e', c.e], ['x', c.x]]) $('sk-' + k).querySelector('span').textContent = a.name;
        document.querySelector('[data-t=ability]').setAttribute('aria-label', c.e.name); document.querySelector('[data-t=ult]').setAttribute('aria-label', c.x.name);
      });
      this.put('noab', off, (v) => document.body.classList.toggle('noabil', v));
      if (!off) {
        const eOk = s.abCd >= 1, uMax = s.ultMax || c.x.cost, u = Math.min(uMax, s.ult), xOk = u >= uMax;
        this.skill('e', s.abCd, eOk, eOk ? '' : Math.max(1, Math.ceil(s.abSec)) + ' s');
        this.skill('x', u / uMax, xOk, xOk ? 'bereit' : `${Math.floor(u)}/${uMax}`);
      }
    }
    this.put('rel', Math.round((s.reload || 0) * 50), (v) => { $('reload').firstChild.style.transform = `scaleX(${v / 50})`; $('ammo').classList.toggle('loading', v > 0); });
    this.put('nade', Math.round(s.nade * 50), (v) => {
      const t = document.querySelector('[data-t=nade]');
      $('nade').firstElementChild.style.transform = `scaleX(${v / 50})`; $('nade').classList.toggle('ready', v === 50);
      t.firstElementChild.style.transform = `scaleY(${v === 50 ? 0 : v / 50})`; t.classList.toggle('wait', v !== 50);
    });
  }
  skill(k, part, ok, text) {
    const t = document.querySelector(k === 'e' ? '[data-t=ability]' : '[data-t=ult]'), d = $('sk-' + k);
    this.put('sp' + k, Math.round(Math.max(0, Math.min(1, part)) * 60), (v) => { d.firstElementChild.style.transform = `scaleX(${v / 60})`; t.firstElementChild.style.transform = `scaleY(${v / 60})`; });
    this.put('so' + k, ok, (v) => { d.classList.toggle('ready', v); t.classList.toggle('ready', v); });
    this.put('st' + k, text + ok, () => { d.lastElementChild.textContent = text; t.lastElementChild.textContent = ok ? k.toUpperCase() : text.replace(' s', ''); });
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

  // ── Meldungen ──
  feed(k) {
    const f = $('feed'), d = el('div', [k.head ? 'head' : '', k.mine || ''].join(' ').trim());
    const own = !k.killer || k.killer === k.victim, who = (n, t) => { const b = el('b', '', n); if (t >= 0) b.style.color = TEAMS[t].css; return b; };
    if (own) d.append(who(k.victim, k.vTeam), el('span', '', k.cause === CAUSE.CRUSH ? 'von Trümmern begraben' : 'selbst erledigt'));
    else {
      const m = el('span', '', WEAPONS[k.cause] ? gun(k.cause) : CAUSES[k.cause], k.head ? 'Kopf' : null); m.title = CAUSES[k.cause] || '';
      d.append(who(k.killer, k.kTeam), m, who(k.victim, k.vTeam));
    }
    // eigene Meldungen nie von Botgefechten verdrängen lassen
    f.prepend(d);
    while (f.children.length > 5) { const kids = [...f.children]; (kids.reverse().find((x) => !x.matches('.kill, .death')) || f.lastChild).remove(); }
    setTimeout(() => { d.style.opacity = 0; setTimeout(() => d.remove(), 400); }, k.mine ? 6500 : 4200);
  }
  hang(on) { $('hang').hidden = !on; }
  banner(text, sub, ms = 2500) {
    const b = $('banner'); clearTimeout(this.bt);
    if (text) { b.firstChild.textContent = text; b.lastChild.textContent = sub || ''; }
    b.classList.toggle('on', !!text);
    if (text) this.bt = setTimeout(() => b.classList.remove('on'), ms);
  }

  // ── Punktestand ──
  score(list, show) {
    $('scorebox').hidden = !show; if (!show) return;
    const m = this.mt, teams = !!m?.score, end = m?.phase === 'end', wins = this.rounds && !teams, body = $('sb-body');
    const room = innerHeight - (end ? 210 : 150), rowH = innerHeight < 520 ? 22 : 30;
    const max = Math.max(4, Math.floor(room / rowH));
    const table = (rows, t) => {
      const tb = el('table'), h = el('tr', '', el('th'), el('th', '', t >= 0 ? t === this.team ? 'Dein Team' : TEAMS[t].name : 'Name'), wins ? el('th', '', 'Runden') : null, el('th', '', 'Abschüsse'), el('th', '', 'Tode'));
      const row = (p, i) => el('tr', [p.me ? 'me' : p.bot ? 'bot' : '', this.rounds && p.alive === false && !end ? 'out' : ''].join(' ').trim(), el('td', '', i + 1), el('td', '', p.name + (p.bot ? ' (Bot)' : '')), wins ? el('td', '', p.wins || 0) : null, el('td', '', p.k), el('td', '', p.d));
      const me = rows.findIndex((p) => p.me);
      tb.append(h, ...rows.slice(0, me >= max ? max - 1 : max).map(row));
      if (me >= max) tb.append(el('tr', 'gap', el('td')), row(rows[me], me));
      if (t >= 0) tb.style.setProperty('--t', TEAMS[t].css);
      return tb;
    };
    body.className = teams ? 'two' : '';
    body.replaceChildren(...(teams ? [0, 1].map((t) => table(list.filter((p) => p.team === t), t)) : [table(list, -1)]));
    const head = $('sb-head'), me = list.findIndex((p) => p.me);
    if (end) {
      const w = m.winner, t = this.won(m) ? 'Gewonnen' : !w ? 'Unentschieden' : teams ? 'Verloren' : `Platz ${me + 1}`;
      head.className = this.won(m) ? 'won' : '';
      head.replaceChildren(el('strong', '', t), el('span', '', teams ? `${TEAMS[0].name} ${m.score[0]} : ${m.score[1]} ${TEAMS[1].name}` : w && !this.won(m) ? `${w.name} gewinnt` : ''));
    } else { head.className = 'small'; head.replaceChildren(el('strong', '', this.modeName()), el('span', '', m?.goal ? this.rounds ? `bis ${m.goal} Runden` : `bis ${m.goal} Abschüsse` : '')); }
  }

  death(d) {
    if (d && !this.dead) this.deadAt = performance.now();
    this.dead = !!d;
    const out = this.rounds;
    this.put('death', !!d, (v) => { $('death').hidden = !v; if (v) { $('hurt').style.opacity = 0; $('b-respawn').hidden = out; } });
    if (!d) return;
    const own = !d.killer;
    this.put('dk', d.killer + '|' + d.cause, () => { $('death').querySelector('strong').textContent = own ? (d.cause === CAUSE.CRUSH ? 'Von Trümmern begraben' : 'Selbst erledigt') : `Erledigt von ${d.killer}`; });
    const cause = own ? '' : (CAUSES[d.cause] || '') + ', ', s = Math.max(0, Math.ceil(d.seconds));
    this.put('ds', cause + (out ? 'r' : s), () => {
      $('death').querySelector('span').textContent = out ? `${cause}${own ? 'N' : 'n'}ächste Runde bist du wieder dabei`
        : `${cause}${own ? 'W' : 'w'}eiter in ${s} s` + (document.body.classList.contains('touch') ? '' : ` oder mit ${keyLabel(keyOf(this.settings.keys, 'jump'))}`);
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
