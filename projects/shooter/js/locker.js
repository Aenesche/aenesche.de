/* Figur, Ausrüstung, Skins und Kisten. Teil der UI, wird von ui.js erzeugt.
   Im Menü mit allen vier Bereichen, im Spiel (kit) nur Figur und Ausrüstung. */
import { WEAPONS, CHARS, PROJ, TICK, ULT_PASSIVE } from '../shared/const.js';
import { RARITY, PATTERNS, OUTFITS, BOXES, REWARD, START_COINS, itemInfo, boxItems, cleanLook } from '../shared/skins.js';

const $ = (id) => document.getElementById(id);
const el = (tag, cls, ...kids) => { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...kids.filter((k) => k != null)); return e; };
const btn = (cls, fn, ...kids) => { const b = el('button', cls, ...kids); b.type = 'button'; b.onclick = fn; return b; };
const de = (n, d = 0) => n.toLocaleString('de-DE', { maximumFractionDigits: d });
const hex = (c) => '#' + (c ?? 0x555a63).toString(16).padStart(6, '0');
const NUT = '<svg class="nut" viewBox="0 0 20 20" aria-hidden="true"><path fill-rule="evenodd" d="M5.500 2h9L19 10l-4.500 8h-9L1 10zM10 6.200a3.800 3.800 0 1 0 0 7.600 3.800 3.800 0 0 0 0-7.600z"/></svg>';
export const coin = (text) => { const s = el('span', 'coin'); s.innerHTML = NUT; s.append(text); return s; };
const BOXART = {
  werkzeug: '<svg viewBox="0 0 160 100"><path d="M52 30V14h56v16h-9v-7H61v7z" fill="#8d949c"/><path d="M12 30h136v18H12z" fill="#d3402f"/><path d="M18 48h124v40H18z" fill="#a82d20"/><path d="M34 42h16v16H34zM110 42h16v16h-16z" fill="#d9dde0"/><path d="M18 78h124v10H18z" fill="#7c1f16"/></svg>',
  spind: '<svg viewBox="0 0 160 100"><path d="M36 4h88v90H36z" fill="#3d6d86"/><path d="M41 9h37v80H41zM82 9h37v80H82z" fill="#5c92ad"/><path d="M48 16h23v3H48zM48 23h23v3H48zM48 30h23v3H48zM89 16h23v3H89zM89 23h23v3H89zM89 30h23v3H89z" fill="#2c5166"/><path d="M71 48h4v12h-4zM86 48h4v12h-4z" fill="#ffc21a"/><path d="M42 94h8v4h-8zM110 94h8v4h-8z" fill="#22323c"/></svg>',
};

// ---------- Werte der Waffen, direkt aus const.js ----------
const shotDmg = (w) => (w.kind === 'proj' ? PROJ[w.proj].dmg : w.dmg * w.pellets);
const STATS = [
  ['Schaden', shotDmg, (w) => (w.pellets > 1 ? `${w.pellets} x ${w.dmg}` : de(shotDmg(w)))],
  ['Schuss/s', (w) => TICK / w.interval, (w) => de(TICK / w.interval, 1)],
  ['Magazin', (w) => w.mag, (w) => de(w.mag)],
  ['Reichweite', (w) => w.range, (w) => (w.kind === 'proj' ? 'fliegt' : de(w.range) + ' m')],
];
const MAXS = STATS.map(([, f]) => Math.max(...WEAPONS.map(f)));

// ---------- Vorschaubilder ----------
let mod = null;
const loadPreview = () => (mod ||= import('./preview.js').catch(() => null));
const thumbs = new Map();
function picture(id, w, char) {
  // Platzhalter in den Farben des Teils, das echte Bild kommt nach
  const box = el('span', 'pic'), it = id ? itemInfo(id) : null;
  const outfit = it ? it.type === 'outfit' : w === undefined, c = it && (outfit ? OUTFITS[it.index].colors : PATTERNS[it.index].pal);
  const cols = !c ? [0x3a3d45, 0x4a4e57, 0x2c2e34] : outfit ? [c.hat, c.vest, c.pants] : c;
  box.style.background = `linear-gradient(115deg, ${hex(cols[0])} 0 58%, ${hex(cols[1])} 58% 84%, ${hex(cols[2])} 84%)`;
  const arg = outfit ? { type: 'outfit', outfit: it ? it.index : 0, char } : { type: 'weapon', w: it ? it.weapon : w, skin: it ? it.index : 0 };
  const key = JSON.stringify(arg);
  const show = (url) => { if (!url) return; const i = el('img'); i.src = url; i.alt = ''; box.style.background = ''; box.replaceChildren(i); };
  const t = thumbs.get(key);
  if (typeof t === 'string') { show(t); return box; }
  // erst laden, wenn das Bild wirklich in Sicht ist
  seen.observe(box);
  box.load = () => {
    const p = thumbs.get(key) || loadPreview().then((m) => m && m.thumb(arg)).then((u) => { if (u) thumbs.set(key, u); else thumbs.delete(key); return u; }).catch(() => { thumbs.delete(key); return null; });
    if (!thumbs.has(key)) thumbs.set(key, p);
    Promise.resolve(p).then(show);
  };
  return box;
}
const seen = new IntersectionObserver((l) => { for (const e of l) if (e.isIntersecting) { seen.unobserve(e.target); e.target.load?.(); } }, { rootMargin: '120px' });

export class Locker {
  constructor(ui) {
    this.ui = ui; this.acc = null; this.look = cleanLook({});
    this.tab = null; this.slot = 0; this.cat = 'o'; this.kit = false; this.busy = false; this.try = null;
    $('lockernav').append(...[['figur', 'Figur'], ['gear', 'Ausrüstung'], ['skins', 'Skins'], ['boxes', 'Kisten']].map(([k, t]) => btn('', () => this.open(k), t)));
    for (const b of $('lk-tabs').children) b.onclick = () => this.show(b.dataset.lk);
    $('lk-close').onclick = () => this.close();
    $('stage').onclick = () => this.open('figur');
    this.canvas = el('canvas'); this.canvas.id = 'preview'; this.preview = null;
    this.draw();
  }

  get online() { return !!this.acc?.online; }
  owns(id) { return this.online && this.acc.items.includes(id); }

  setAccount(a) {
    const old = JSON.stringify(this.look);
    this.acc = a ? { coins: 0, items: [], ...a } : null;
    if (a?.look) this.look = cleanLook(a.look, this.online ? (id) => this.owns(id) : () => false);
    if (this.busy) { this.coins(); return; }
    if (old !== JSON.stringify(this.look) || this.tab) this.draw(); else this.coins();
    this.stage();
  }
  coins() {
    for (const c of document.querySelectorAll('[data-coins]')) c.replaceChildren(...(this.online ? [coin(de(this.acc.coins))] : []));
  }

  equip(change) {
    this.look = cleanLook({ ...this.look, ...change }, this.online ? (id) => this.owns(id) : () => false);
    if (this.acc) this.acc.look = this.look;
    this.ui.h.equip?.(this.look);
    if (this.tab && !this.busy) this.draw();
    this.stage(); this.ui.drawPick();
  }

  // ---------- Öffnen und Schließen ----------
  open(tab, kit = false) {
    this.kit = kit; $('locker').hidden = false; document.body.classList.add('lockeropen');
    $('locker').classList.toggle('kit', kit); $('lk-note').hidden = !kit;
    this.show(tab);
  }
  close() {
    if (this.busy) return;
    this.tab = null; this.try = null; $('locker').hidden = true; document.body.classList.remove('lockeropen');
    this.stage();
  }
  show(tab) {
    if (this.busy) return;
    this.tab = tab; this.try = null;
    for (const b of $('lk-tabs').children) { b.classList.toggle('on', b.dataset.lk === tab); b.hidden = this.kit && (b.dataset.lk === 'skins' || b.dataset.lk === 'boxes'); }
    this.draw(); $('lk-body').scrollTop = 0;
  }
  draw() {
    this.coins();
    if (!this.tab) { this.stage(); return; }
    const body = $('lk-body'), top = body.scrollTop, cats = body.querySelector('.cats')?.scrollLeft || 0;
    body.className = 'lk-' + this.tab;
    body.replaceChildren(...this[this.tab]());
    body.scrollTop = top;
    const c = body.querySelector('.cats'); if (c) c.scrollLeft = cats;
  }

  // ---------- 3D-Vorschau: ein Canvas, der dorthin wandert, wo er gebraucht wird ----------
  async view(host, what) {
    if (this.canvas.parentNode !== host) host.prepend(this.canvas);
    this.want = what;
    const m = await loadPreview();
    if (!m || this.want !== what || !this.canvas.isConnected) return;
    try {
      this.preview ||= new m.Preview(this.canvas);
      if (what.w !== undefined) this.preview.weapon(what.w, what.skin); else this.preview.character(what.char, what.outfit, this.look.loadout[0], this.look.skins[this.look.loadout[0]]);
      this.preview.start();
    } catch (e) { console.warn('Vorschau:', e); }
  }
  stage() {
    const inMenu = !$('menu').hidden, wide = matchMedia('(min-width: 1001px)').matches;
    $('st-name').textContent = CHARS[this.look.char].name; $('st-job').textContent = CHARS[this.look.char].job;
    if (this.tab) return;
    if (inMenu && wide) this.view($('stage'), { char: this.look.char, outfit: this.look.outfit });
    else { this.want = null; this.preview?.stop(); }
  }

  // ---------- Figur ----------
  figur() {
    const c = CHARS[this.look.char];
    const list = el('div', 'chars', ...CHARS.map((k, i) => { const b = btn(i === this.look.char ? 'on' : '', () => this.equip({ char: i }), el('i'), el('strong', '', k.name), el('span', '', k.job)); b.style.setProperty('--c', hex(k.color)); return b; }));
    const skill = (key, s, cost) => el('div', 'skill', el('kbd', '', key), el('div', '', el('strong', '', s.name), el('p', '', s.info), el('small', '', cost)));
    const pv = el('div', 'pv');
    this.view(pv, { char: this.look.char, outfit: this.look.outfit });
    return [list, el('div', 'chinfo', el('h3', '', c.info), skill('E', c.e, `alle ${de(c.e.cd / TICK)} s`),
      skill('X', c.x, `${c.x.cost} Punkte: 1 je Abschuss, dazu 1 alle ${de(ULT_PASSIVE / TICK)} s`)), pv];
  }

  // ---------- Ausrüstung ----------
  kitPick(w) {
    const l = [...this.look.loadout], at = l.indexOf(w);
    if (at >= 0 && at !== this.slot) l[at] = l[this.slot]; // schon dabei: Plätze tauschen
    l[this.slot] = w; this.slot = (this.slot + 1) % 4;
    this.equip({ loadout: l });
  }
  gear() {
    const l = this.look.loadout;
    return [el('p', 'count', `Platz ${this.slot + 1} ist gewählt. Tipp eine Waffe an, um ihn zu belegen.`), this.slots(),
      el('div', 'guns', ...WEAPONS.map((w, i) => {
        const at = l.indexOf(i);
        return btn(at >= 0 ? 'on' : '', () => this.kitPick(i), el('div', 'gh', el('strong', '', w.name), at >= 0 ? el('kbd', '', at + 1) : null), el('p', '', w.info),
          el('dl', '', ...STATS.flatMap(([n, f, t], k) => { const bar = el('i'), v = f(w) / MAXS[k]; bar.style.transform = `scaleX(${Math.max(w.range || k < 3 ? 0.03 : 0, v)})`; return [el('dt', '', n), el('dd', '', el('span', 'bar', bar), t(w))]; })));
      }))];
  }
  slots() {
    return el('div', 'slots', ...this.look.loadout.map((w, i) => btn(i === this.slot ? 'on' : '', () => { this.slot = i; this.draw(); }, el('kbd', '', i + 1), picture(this.skinId(w), w), el('strong', '', WEAPONS[w].name))));
  }
  skinId(w) { const s = this.look.skins[w]; return s ? `w${w}.${PATTERNS[s].id}` : null; }

  // ---------- Skins ----------
  skins() {
    const cats = el('div', 'cats', btn(this.cat === 'o' ? 'on' : '', () => { this.cat = 'o'; this.try = null; this.draw(); }, 'Outfits'),
      ...WEAPONS.map((w, i) => btn(this.cat === i ? 'on' : '', () => { this.cat = i; this.try = null; this.draw(); }, w.name)));
    const o = this.cat === 'o', list = o ? OUTFITS : PATTERNS, cur = o ? this.look.outfit : this.look.skins[this.cat];
    const have = list.filter((x, i) => i && this.owns(o ? 'o.' + x.id : `w${this.cat}.${x.id}`)).length;
    const shown = this.try ?? cur;
    const grid = el('div', 'grid', ...list.map((x, i) => {
      const id = !i ? null : o ? 'o.' + x.id : `w${this.cat}.${x.id}`, own = !i || this.owns(id);
      const b = btn([own ? '' : 'locked', i === cur ? 'worn' : '', i === shown ? 'on' : ''].join(' ').trim(), () => {
        this.try = i;
        if (own) this.equip(o ? { outfit: i } : { skins: this.look.skins.map((s, k) => (k === this.cat ? i : s)) }); else this.draw();
      }, picture(id, o ? undefined : this.cat, this.look.char), el('strong', '', x.name), el('span', '', i === cur ? 'angelegt' : own ? (i ? RARITY[x.rar].name : 'immer dabei') : RARITY[x.rar].name));
      b.style.setProperty('--r', i ? RARITY[x.rar].color : '#6a6a75');
      if (!own) b.setAttribute('aria-label', `${x.name}, noch nicht gefunden`);
      return b;
    }));
    const x = list[shown], own = !shown || this.owns(o ? 'o.' + x.id : `w${this.cat}.${x.id}`);
    const pv = el('div', 'pv', el('div', 'pvtext', el('strong', '', x.name), el('span', '', own ? (shown === cur ? 'angelegt' : 'gehört dir') : `Steckt in der Kiste „${BOXES[o ? 1 : 0].name}“`)));
    this.view(pv, o ? { char: this.look.char, outfit: shown } : { w: this.cat, skin: shown });
    return [cats, this.online ? el('p', 'count', `${have} von ${list.length - 1} gefunden. Antippen legt an, Gesperrtes kannst du ansehen.`) : this.offnote('Deine Sammlung liegt auf dem Spielserver.'), grid, pv];
  }
  offnote(t) {
    const p = el('p', 'offnote', t + ' ');
    if (!this.ui.user) p.append(btn('link', () => this.ui.h.login?.(), 'Einloggen')); else p.append('Der antwortet gerade nicht.');
    return p;
  }

  // ---------- Kisten ----------
  boxes() {
    const c = this.online ? this.acc.coins : 0, total = RARITY.reduce((s, r) => s + r.weight, 0);
    const cards = el('div', 'boxes', ...BOXES.map((b) => {
      const art = el('div', 'art'); art.innerHTML = BOXART[b.id];
      const miss = b.price - c, o = btn('buy', () => this.openBox(b), this.online && miss > 0 ? `Dir fehlen ${de(miss)}` : 'Öffnen', coin(de(b.price)));
      o.disabled = !this.online || miss > 0;
      return el('div', 'box', art, el('h3', '', b.name), el('p', '', b.info), o);
    }));
    const odds = el('table', 'odds'); odds.innerHTML = '<caption>Chancen, für beide Kisten gleich</caption><thead><tr><th>Seltenheit</th><th>Chance</th><th>Doppelt gibt</th></tr></thead>';
    odds.append(el('tbody', '', ...RARITY.map((r) => { const n = el('td', '', el('i'), r.name); n.firstChild.style.background = r.color; return el('tr', '', n, el('td', '', de(r.weight / total * 100, 1) + ' %'), el('td', '', coin(de(r.refund)))); })));
    const earn = el('div', 'earn', el('h3', '', 'Münzen gibt es nur fürs Spielen'), el('p', '', 'Kaufen kann man sie nicht, und sie sind nichts wert außer hier.'),
      el('dl', '', ...[['Spieler erwischt', REWARD.killHuman], ['Bot erwischt', REWARD.killBot], ['Runde zu Ende gespielt', REWARD.round], ['Runde gewonnen', REWARD.win], ['Zum Start', START_COINS]].flatMap(([k, v]) => [el('dt', '', k), el('dd', '', '+' + v)])),
      el('p', 'fine', 'Zählt in Live-Arena und Stresstest, nicht beim Üben.'));
    return [this.online ? null : this.offnote('Kisten öffnet der Spielserver.'), cards, el('div', 'fair', odds, earn)].filter(Boolean);
  }

  async openBox(box) {
    if (this.busy) return;
    this.busy = true; $('lk-close').disabled = true;
    const body = $('lk-body'), wait = el('p', 'wait', 'Kiste wird geholt ...');
    body.className = 'lk-open'; body.replaceChildren(wait);
    let res = null, err = null;
    try { res = await this.ui.h.openBox(box.id); } catch (e) { err = e; }
    const it = res && itemInfo(res.item);
    if (!it) {
      this.busy = false; $('lk-close').disabled = false;
      body.replaceChildren(el('div', 'reveal', el('h3', '', 'Die Kiste klemmt'), el('p', '', err?.message || 'Der Server hat nicht geantwortet.'), el('div', 'row', btn('', () => this.show('boxes'), 'Zurück'))));
      return;
    }
    if (this.acc) { this.acc.coins = res.coins; if (!this.acc.items.includes(res.item)) this.acc.items = [...this.acc.items, res.item]; }
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches && $('locker').hidden === false) await this.reel(box, res.item);
    this.busy = false; $('lk-close').disabled = false;
    this.ui.sfx?.open?.(it.rar);
    this.reveal(box, res, it);
  }

  /* Das Ergebnis steht schon fest, die Nachbarn sind mit den echten Chancen gezogen */
  reel(box, win) {
    const pool = RARITY.map((r) => boxItems(box.id).filter((i) => itemInfo(i).rar === r.id)), total = RARITY.reduce((s, r) => s + r.weight, 0);
    const roll = () => { let x = Math.random() * total, r = 0; while (r < 4 && (x -= RARITY[r].weight) > 0) r++; const l = pool[r].length ? pool[r] : pool[0]; return l[Math.floor(Math.random() * l.length)]; };
    const N = 42, at = 37, strip = el('div', 'strip', ...Array.from({ length: N }, (_, i) => {
      const id = i === at ? win : roll(), it = itemInfo(id), t = el('div', 'tile', picture(id, undefined, this.look.char), el('span', '', it.name));
      t.dataset.id = id; t.style.setProperty('--r', RARITY[it.rar].color); return t;
    }));
    const frame = el('div', 'frame'), rar = el('em'), name = el('strong'), now = el('div', 'now', rar, name);
    const win_ = el('div', 'reel', strip, frame), skip = btn('skip', null, 'Überspringen');
    $('lk-body').replaceChildren(el('div', 'spin', el('h3', '', box.name), win_, now, skip));
    const tw = strip.children[1].offsetLeft - strip.children[0].offsetLeft, mid = win_.clientWidth / 2;
    const centre = (i) => mid - (strip.children[i].offsetLeft + strip.children[i].offsetWidth / 2);
    // hält irgendwo auf der Gewinnkachel und rastet dann genau im Rahmen ein
    const end = centre(at), stop = end + tw * (Math.random() - 0.5) * 0.7, x0 = centre(1);
    const show = (i) => { const it = itemInfo(strip.children[i].dataset.id), r = RARITY[it.rar]; win_.parentNode.style.setProperty('--r', r.color); rar.textContent = r.name; name.textContent = it.name; };
    return new Promise((done) => {
      const sfx = this.ui.sfx, T = 6200, a = strip.animate([{ transform: `translateX(${x0}px)` }, { transform: `translateX(${stop}px)` }], { duration: T, easing: 'cubic-bezier(.12,.72,.12,1)', fill: 'forwards' });
      let last = -1, raf = 0, timer = 0;
      const tick = () => {
        const x = new DOMMatrixReadOnly(getComputedStyle(strip).transform).m41;
        const n = Math.max(0, Math.min(N - 1, Math.floor((mid - x - strip.children[0].offsetLeft + 4) / tw)));
        if (n !== last) { last = n; show(n); sfx?.tick?.((a.currentTime || 0) / T); }
        raf = requestAnimationFrame(tick);
      };
      sfx?.start?.(); tick();
      const fin = () => { cancelAnimationFrame(raf); clearTimeout(timer); done(); };
      skip.onclick = () => { a.onfinish = null; a.cancel(); fin(); };
      a.onfinish = () => {
        cancelAnimationFrame(raf); show(at);
        strip.animate([{ transform: `translateX(${stop}px)` }, { transform: `translateX(${end}px)` }], { duration: 220, easing: 'ease-out', fill: 'forwards' });
        strip.children[at].classList.add('won'); win_.parentNode.classList.add('done'); rar.textContent = 'Dein Gewinn: ' + rar.textContent;
        sfx?.lock?.(itemInfo(win).rar);
        timer = setTimeout(fin, 1700);
      };
    });
  }

  reveal(box, res, it) {
    const r = RARITY[it.rar], o = it.type === 'outfit', pv = el('div', 'pv');
    const wear = btn('go', () => { this.equip(o ? { outfit: it.index } : { skins: this.look.skins.map((s, k) => (k === it.weapon ? it.index : s)) }); wear.textContent = 'Angelegt'; wear.disabled = true; }, 'Anlegen');
    const again = btn('', () => this.openBox(box), 'Noch eine ', coin(de(box.price))); again.disabled = res.coins < box.price;
    const d = el('div', 'reveal', pv, el('div', 'rtext', el('em', '', r.name), el('h2', '', it.name),
      el('p', '', res.dup ? `Hast du schon. Dafür gibt es ${de(res.refund)} Münzen zurück.` : o ? 'Neues Outfit für alle fünf Figuren.' : `Neue Lackierung für: ${WEAPONS[it.weapon].name}.`),
      el('div', 'row', wear, again, btn('', () => this.show('boxes'), 'Fertig'))));
    d.style.setProperty('--r', r.color);
    const body = $('lk-body'); body.className = 'lk-open'; body.replaceChildren(d);
    this.view(pv, o ? { char: this.look.char, outfit: it.index } : { w: it.weapon, skin: it.index });
    this.coins();
  }
}
