/* Startseite: wo (online oder gegen Bots), welcher Modus, los. Dazu das eigene Spiel. */
import { MODES, CUSTOM, LIMITS, cleanRules, slotsOf } from '../shared/modes.js';
import { icon, pips } from './icons.js';
import { $, el, store } from './dom.js';

const KEY = 'bruchbude.play';
const WEAP = { loadout: ['own', 'Eigene Waffen', 'eigene'], random: ['dice', 'Zufallswaffe', 'Zufall'], map: ['map', 'Waffen auf der Karte', 'Fundstücke'] };
const LIFE = { respawn: ['again', 'Sofort wieder rein', 'Respawn'], rounds: ['once', 'Ein Leben pro Runde', 'Runden'] };
export const players = (r) => (r.teams ? `${r.size} gegen ${r.size}` : `bis ${r.size} Spieler`);

export class PlayPage {
  constructor(ui) {
    this.ui = ui;
    const s = store.get(KEY, {});
    this.mode = MODES.some((m) => m.id === s.mode) ? s.mode : MODES[0].id;
    this.bots = !!s.bots;                       // Wunsch: gegen Bots üben
    this.rules = cleanRules(s.rules);
    this.code = (new URLSearchParams(location.search).get('raum') || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
    this.build();
    if (this.code) setTimeout(() => ui.go('custom'));
  }
  save() { store.set(KEY, { mode: this.mode, bots: this.bots, rules: this.rules }); }
  get can() { return this.ui.server.state === 'online' || this.ui.server.state === 'checking'; }
  /* Ohne Server bleibt nur Üben, der Wunsch online zu spielen bleibt aber gemerkt */
  get offline() { return this.bots || !this.can; }

  build() {
    const pick = (v) => { this.bots = v; this.save(); this.draw(); };
    this.where = [['Online', false], ['Gegen Bots üben', true]].map(([t, v]) => { const b = el('button', '', t); b.setAttribute('role', 'radio'); b.onclick = () => { if (!v && !this.can) $('svdot').click(); else pick(v); }; return b; });
    $('where').append(...this.where);
    this.cards = MODES.map((m) => {
      const r = m.rules, w = WEAP[r.weapons], l = LIFE[r.flow];
      const b = el('button', 'card', el('strong', '', m.name), pips(r), el('span', 'fact', icon(w[0]), w[2]), el('span', 'fact', icon(l[0]), l[2]), el('em'));
      b.setAttribute('role', 'radio'); b.setAttribute('aria-label', `${m.name}: ${players(r)}, ${w[1]}, ${l[1]}`);
      b.onclick = () => { this.mode = m.id; this.save(); this.draw(); };
      b.ondblclick = () => this.play();
      return b;
    });
    const own = el('button', 'card own', el('strong', '', CUSTOM.name), icon('set'), el('span', 'fact', 'Eigene Regeln'), el('span', 'fact', 'Freunde einladen'));
    own.onclick = () => this.ui.go('custom');
    const join = el('button', 'card own', el('strong', '', 'Mit Code beitreten'), icon('key'), el('span', 'fact', 'Raumcode eingeben'), el('span', 'fact', 'Offene Räume'));
    join.onclick = () => { this.ui.go('custom'); this.codeIn.focus(); };
    $('modes').append(...this.cards, own, join);
    $('b-play').onclick = () => this.play();
    this.buildCustom();
  }

  play() {
    const off = this.offline;
    if (!off && this.ui.server.state === 'checking') return;
    if (!off && !this.ui.user) { this.ui.h.login?.(); return; }
    this.ui.h.play?.({ mode: this.mode, offline: off });
  }

  draw() {
    const ui = this.ui, st = ui.server.state, off = this.offline, all = ui.arenas(), m = MODES.find((x) => x.id === this.mode), r = m.rules;
    this.where.forEach((b, i) => { const on = off === !!i; b.classList.toggle('on', on); b.setAttribute('aria-checked', on); b.classList.toggle('no', !i && !this.can); });
    const hint = $('svhint'), text = { offline: 'Online geht gerade nicht, der Server antwortet nicht. Gegen Bots kannst du alles spielen.', old: 'Online geht erst wieder, wenn der Server das Update hat. Gegen Bots kannst du alles spielen.', none: 'Es ist kein Server eingetragen. Gegen Bots kannst du alles spielen.' }[st];
    hint.hidden = !text; hint.textContent = text || '';
    this.cards.forEach((b, i) => {
      const id = MODES[i].id, on = id === this.mode, n = all.filter((a) => a.mode === id).reduce((s, a) => s + (a.humans || 0), 0);
      b.classList.toggle('on', on); b.setAttribute('aria-checked', on);
      b.lastChild.textContent = !off && n ? n : ''; b.lastChild.title = `${n} online`;
    });
    const go = $('go').firstElementChild, li = (k, t) => el('li', '', icon(k), t);
    go.children[0].textContent = m.name; go.children[1].textContent = off && !r.bots ? 'Dein Gegner ist ein Bot. Jede Runde eine andere Waffe, für beide dieselbe.' : m.info;
    go.children[2].replaceChildren(li('kit', players(r)), li(WEAP[r.weapons][0], WEAP[r.weapons][1]), li(LIFE[r.flow][0], LIFE[r.flow][1]), li('bot', off ? 'Nur Bots' : r.bots ? 'Bots füllen auf' : 'Ohne Bots'));
    const b = $('b-play'), wait = !off && st === 'checking';
    b.textContent = wait ? 'Suche Server ...' : !off && !ui.user ? 'Einloggen und spielen' : 'Spielen';
    b.classList.toggle('wait', wait); b.classList.toggle('slim', b.textContent !== 'Spielen');
    this.drawCustom();
  }

  // ── Eigenes Spiel ──
  buildCustom() {
    const page = document.querySelector('[data-page=custom].page'), form = el('div', 'rules');
    this.rows = {};
    const row = (key, name, node) => { const d = el('div', 'rule', el('span', '', name), node); this.rows[key] = d; form.append(d); return d; };
    const seg = (key, name, opts) => {
      const box = el('div', 'seg'); box.setAttribute('role', 'radiogroup'); box.setAttribute('aria-label', name);
      box.append(...opts.map(([v, t]) => { const b = el('button', '', t); b.type = 'button'; b.setAttribute('role', 'radio'); b.dataset.v = String(v); b.onclick = () => this.set({ [key]: v }); return b; }));
      row(key, name, box);
    };
    const step = (key, name, by) => {
      const out = el('output'), mk = (t, s, l) => { const b = el('button', '', t); b.type = 'button'; b.setAttribute('aria-label', `${name} ${l}`); b.onclick = () => this.set({ [key]: this.rules[key] + s * by() }); return b; };
      row(key, name, el('div', 'step', mk('-', -1, 'weniger'), out, mk('+', 1, 'mehr')));
    };
    seg('teams', 'Wer gegen wen', [[0, 'Alle gegen alle'], [2, 'Zwei Teams']]); step('size', 'Plätze', () => 1);
    seg('weapons', 'Waffen', [['loadout', 'Eigene'], ['random', 'Zufall'], ['map', 'Auf der Karte']]);
    seg('flow', 'Nach dem Tod', [['respawn', 'Sofort weiter'], ['rounds', 'Runde aussetzen']]);
    step('goal', 'Ziel', () => (this.rules.flow === 'rounds' ? 1 : 5)); step('time', 'Zeit', () => 1);
    seg('map', 'Karte', [['small', 'Klein'], ['big', 'Groß']]); seg('abilities', 'Fähigkeiten', [[true, 'An'], [false, 'Aus']]);
    seg('bots', 'Freie Plätze', [[true, 'Bots'], [false, 'Leer lassen']]); seg('skill', 'Bots sind', [[0, 'Leicht'], [1, 'Normal'], [2, 'Schwer']]);
    this.make = el('button', 'go big'); this.make.onclick = () => this.create();
    this.sum = el('p');
    // Beitreten
    const inp = this.codeIn = el('input'); Object.assign(inp, { value: this.code, maxLength: 6, autocomplete: 'off', spellcheck: false, placeholder: 'ABCD' }); inp.setAttribute('aria-label', 'Raumcode'); inp.setAttribute('autocapitalize', 'characters');
    inp.oninput = () => { inp.value = inp.value.toUpperCase().replace(/[^A-Z0-9]/g, ''); this.drawCustom(); };
    this.joinB = el('button', 'go', 'Beitreten');
    const f = el('form', 'code-in', inp, this.joinB); f.onsubmit = (e) => { e.preventDefault(); this.join(inp.value); };
    this.open = el('div', 'open');
    page.append(el('div', 'make', el('h3', '', 'Neues Spiel'), form, el('div', 'foot', this.sum, this.make)),
      el('div', 'join', el('h3', '', 'Beitreten'), el('p', '', 'Den Code sieht der Gastgeber in der Pause.'), f, this.joinNote = el('p', 'note'), el('h3', '', 'Offene Räume'), this.open));
  }
  set(o) {
    const flow = this.rules.flow;
    this.rules = { ...this.rules, ...o };
    if (o.flow && o.flow !== flow) { this.rules.goal = o.flow === 'rounds' ? 5 : 30; this.rules.time = o.flow === 'rounds' ? 2 : 6; }
    if (o.teams !== undefined) this.rules.size = o.teams ? 4 : 12;
    this.rules = cleanRules(this.rules); this.save(); this.drawCustom();
  }
  create() {
    if (this.offline) { this.ui.h.play?.({ mode: 'custom', offline: true, rules: cleanRules({ ...this.rules, bots: true }) }); return; }
    if (this.ui.server.state === 'checking') return;
    if (!this.ui.user) { this.ui.h.login?.(); return; }
    this.ui.h.play?.({ mode: 'custom', offline: false, rules: this.rules });
  }
  join(room) {
    if (!room || this.ui.server.state !== 'online') return;
    if (!this.ui.user) { this.ui.h.login?.(); return; }
    this.ui.h.play?.({ mode: 'custom', offline: false, room });
  }
  drawCustom() {
    const r = this.rules, off = this.offline, ui = this.ui, st = ui.server.state;
    const val = { size: r.teams ? `${r.size} je Team` : `${r.size}`, goal: r.flow === 'rounds' ? `${r.goal} ${r.goal === 1 ? 'Runde' : 'Runden'}` : `${r.goal} Abschüsse`, time: `${r.time} min${r.flow === 'rounds' ? ' je Runde' : ''}` };
    const lim = { size: r.teams ? LIMITS.sizeTeam : LIMITS.sizeFfa, goal: r.flow === 'rounds' ? LIMITS.goalRounds : LIMITS.goalKills, time: LIMITS.time };
    for (const k in this.rows) {
      const box = this.rows[k].lastChild, cur = k === 'bots' && off ? true : r[k];
      if (val[k]) { box.children[1].textContent = val[k]; box.children[0].disabled = r[k] <= lim[k][0]; box.children[2].disabled = r[k] >= lim[k][1]; continue; }
      const dis = (k === 'bots' && off) || (k === 'skill' && !r.bots && !off);
      for (const b of box.children) { const on = b.dataset.v === String(cur) && !(k === 'skill' && dis); b.classList.toggle('on', on); b.setAttribute('aria-checked', on); b.disabled = dis; }
      this.rows[k].classList.toggle('off', dis);
    }
    this.sum.textContent = off ? `Läuft in deinem Browser, nur du und ${slotsOf(r) - 1} Bots.` : 'Du bekommst einen Code, mit dem Freunde beitreten.';
    this.make.textContent = off ? 'Gegen Bots starten' : !ui.user ? 'Einloggen und erstellen' : 'Raum erstellen';
    const list = ui.arenas().filter((a) => a.mode === 'custom' && a.open), known = ui.arenas().find((a) => a.code && a.code === this.codeIn.value);
    this.joinB.disabled = this.codeIn.value.length < 4 || st !== 'online'; this.joinB.textContent = !ui.user && st === 'online' ? 'Einloggen' : 'Beitreten';
    this.joinNote.textContent = st !== 'online' ? (st === 'checking' ? 'Suche Server ...' : 'Dafür muss der Server laufen.') : known ? `Raum von ${known.name}, ${known.humans} von ${known.slots} da` : '';
    this.open.replaceChildren(...(list.length ? list.map((a) => {
      const q = a.rules || {}, b = el('button', 'roomrow', el('strong', '', a.name || a.code), el('span', '', [q.teams ? `${q.size} gegen ${q.size}` : 'Alle gegen alle', WEAP[q.weapons]?.[1], LIFE[q.flow]?.[2]].filter(Boolean).join(', ')), el('em', '', `${a.humans}/${a.slots}`));
      b.disabled = a.humans >= a.slots; b.onclick = () => this.join(a.code); return b;
    }) : [el('p', '', st === 'online' ? 'Gerade keine. Mach einen auf.' : 'Ohne Server gibt es keine Räume.')]));
  }
}
