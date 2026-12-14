/* ============================================================
   Schluckwürfel — Trinkspiel mit 2 Würfeln
   Speicherung ohne Account: geheimer Geräte-Key in localStorage,
   Supabase speichert nur dessen SHA-256-Hash (RPCs schluck_*).
   3D-Würfel: dice3d.js (lädt als Modul nach, sonst 2D-Fallback)
   ============================================================ */
(function () {
  'use strict';

  const D = window.SW_DATA;
  const SB_URL = 'https://usihbregbanpfspblrnw.supabase.co';
  const SB_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InVzaWhicmVnYmFucGZzcGJscm53Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzIxMDkyNzEsImV4cCI6MjA4NzY4NTI3MX0.U_f2brykxMbegtddye-hpy0lcJgtEzl1AB9lQGpd5UY';

  const LS = {
    key: 'sw_key',
    players: 'sw_last_players',
    settings: 'sw_settings',
    current: 'sw_current',
    unsynced: 'sw_unsynced'
  };

  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const sipWord = (n) => (n === 1 ? 'Schluck' : 'Schlücke');
  const dirLabel = (d) => D.dirLabels[d] || { icon: '?', short: d, face: d, long: d };

  /* ── Storage helpers ── */
  const mem = {};
  function lsGet(k, fallback) {
    try {
      const v = localStorage.getItem(k);
      return v == null ? fallback : JSON.parse(v);
    } catch (e) { return k in mem ? mem[k] : fallback; }
  }
  function lsSet(k, v) {
    try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { mem[k] = v; }
  }
  function lsDel(k) {
    try { localStorage.removeItem(k); } catch (e) { delete mem[k]; }
  }

  function getKey() {
    let k = lsGet(LS.key, null);
    if (!k || typeof k !== 'string' || k.length < 20) {
      const a = new Uint8Array(24);
      crypto.getRandomValues(a);
      k = Array.from(a, (b) => b.toString(16).padStart(2, '0')).join('');
      lsSet(LS.key, k);
    }
    return k;
  }
  const KEY = getKey();

  // gleichverteilte Ganzzahl 0..n-1 ohne Modulo-Bias
  function randInt(n) {
    const a = new Uint32Array(1);
    const lim = Math.floor(4294967296 / n) * n;
    do { crypto.getRandomValues(a); } while (a[0] >= lim);
    return a[0] % n;
  }

  /* ── Supabase RPC ── */
  async function rpc(fn, body) {
    const r = await fetch(SB_URL + '/rest/v1/rpc/' + fn, {
      method: 'POST',
      headers: {
        apikey: SB_KEY,
        Authorization: 'Bearer ' + SB_KEY,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(body || {})
    });
    const data = await r.json().catch(() => null);
    if (!r.ok) throw new Error((data && data.message) || 'Fehler ' + r.status);
    return data;
  }

  /* ── Toast ── */
  let toastT = null;
  function toast(msg) {
    const t = $('toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastT);
    toastT = setTimeout(() => t.classList.remove('show'), 2200);
  }

  /* ── Screens ── */
  const screens = ['screenSetup', 'screenGame', 'screenSummary', 'screenStats'];
  let current = 'screenSetup';
  function show(id) {
    current = id;
    screens.forEach((s) => { $(s).hidden = s !== id; });
    window.scrollTo(0, 0);
  }

  /* ════════════════════════════════════════════
     Spiellogik (rein)
     ════════════════════════════════════════════ */
  // i+1 = links, i-1 = rechts (Liste = Sitzordnung im Uhrzeigersinn)
  function targetsOf(r, d, n, w) {
    const at = (k) => (((r + k) % n) + n) % n;
    switch (d) {
      case 'L': return [at(1)];
      case 'R': return [at(-1)];
      case 'L2': return [at(2)];
      case 'R2': return [at(-2)];
      case 'O': return [at(Math.floor(n / 2))];
      case 'S': return [r];
      case 'W': return typeof w === 'number' && w >= 0 && w < n ? [w] : [];
      case 'A': {
        const out = [];
        for (let i = 0; i < n; i++) if (i !== r) out.push(i);
        return out;
      }
      default: return [];
    }
  }

  function computeStats(game) {
    const n = game.players.length;
    const received = new Array(n).fill(0);
    const given = new Array(n).fill(0);
    const rollsBy = new Array(n).fill(0);
    const rolledSum = new Array(n).fill(0);
    const targeted = new Array(n).fill(0);
    const faces = {};
    const dirs = {};
    let total = 0;
    let maxHit = null;

    game.rolls.forEach((roll) => {
      const { r, s, d, w } = roll;
      if (r < 0 || r >= n) return;
      rollsBy[r]++;
      rolledSum[r] += s;
      faces[s] = (faces[s] || 0) + 1;
      dirs[d] = (dirs[d] || 0) + 1;
      const ts = targetsOf(r, d, n, w);
      ts.forEach((t) => {
        received[t] += s;
        targeted[t]++;
        total += s;
      });
      ts.forEach((t) => { if (t !== r) given[r] += s; });
      const hit = s * ts.length;
      if (!maxHit || hit > maxHit.hit) maxHit = { hit, s, r, d, ts };
    });

    let duration = 0;
    const last = game.rolls[game.rolls.length - 1];
    if (last && typeof last.t === 'number') duration = last.t;
    else if (game.started_at && game.updated_at) {
      duration = Math.max(0, (new Date(game.updated_at) - new Date(game.started_at)) / 1000);
    }

    return { n, received, given, rollsBy, rolledSum, targeted, faces, dirs, total, maxHit, duration, rolls: game.rolls.length };
  }

  function argBy(arr, cmp) {
    let best = -1;
    arr.forEach((v, i) => { if (best < 0 || cmp(v, arr[best])) best = i; });
    return best;
  }

  // Einstellungen normalisieren (alte Spiele hatten {chaos: bool})
  function normSettings(st) {
    st = st || {};
    let target = st.target;
    if (!D.targetDice[target]) target = st.chaos === true ? 'chaos' : st.chaos === false ? 'classic' : D.defaultTargetDie;
    return { target, light: !!st.light };
  }

  /* ════════════════════════════════════════════
     SETUP
     ════════════════════════════════════════════ */
  let setupPlayers = lsGet(LS.players, []);
  if (!Array.isArray(setupPlayers)) setupPlayers = [];
  const storedSettings = lsGet(LS.settings, {}) || {};
  let settings = Object.assign(normSettings(storedSettings), { three: storedSettings.three !== false });
  function saveSettings() { lsSet(LS.settings, settings); }

  function faceSummary(faces) {
    const counts = {};
    faces.forEach((f) => { counts[f] = (counts[f] || 0) + 1; });
    return D.dirOrder.filter((k) => counts[k]).map((k) =>
      '<span><i>' + dirLabel(k).icon + '</i>' + dirLabel(k).short + (counts[k] > 1 ? '<small>×' + counts[k] + '</small>' : '') + '</span>'
    ).join('');
  }

  function renderDiePick() {
    $('diePick').innerHTML = Object.keys(D.targetDice).map((k) => {
      const t = D.targetDice[k];
      return '<button class="die-opt' + (settings.target === k ? ' active' : '') + '" data-k="' + k + '" role="radio" aria-checked="' + (settings.target === k) + '">' +
        '<b>' + esc(t.label) + '</b><small>' + esc(t.desc) + '</small></button>';
    }).join('');
    $('diePick').querySelectorAll('.die-opt').forEach((b) => b.addEventListener('click', () => {
      settings.target = b.dataset.k;
      saveSettings();
      renderDiePick();
    }));
    $('faceChips').innerHTML = faceSummary(D.targetDice[settings.target].faces);
  }

  function renderSetup() {
    const ol = $('playerList');
    ol.innerHTML = '';
    setupPlayers.forEach((name, i) => {
      const li = document.createElement('li');
      li.innerHTML =
        '<input type="text" maxlength="' + D.maxNameLen + '" value="' + esc(name) + '" aria-label="Name ' + (i + 1) + '">' +
        '<button class="ib" data-act="up" aria-label="Nach oben"' + (i === 0 ? ' disabled' : '') + '>↑</button>' +
        '<button class="ib" data-act="down" aria-label="Nach unten"' + (i === setupPlayers.length - 1 ? ' disabled' : '') + '>↓</button>' +
        '<button class="ib del" data-act="del" aria-label="Entfernen">✕</button>';
      li.querySelector('input').addEventListener('input', (e) => {
        setupPlayers[i] = e.target.value;
        lsSet(LS.players, setupPlayers);
      });
      li.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => {
        const act = b.dataset.act;
        if (act === 'del') setupPlayers.splice(i, 1);
        if (act === 'up' && i > 0) [setupPlayers[i - 1], setupPlayers[i]] = [setupPlayers[i], setupPlayers[i - 1]];
        if (act === 'down' && i < setupPlayers.length - 1) [setupPlayers[i + 1], setupPlayers[i]] = [setupPlayers[i], setupPlayers[i + 1]];
        lsSet(LS.players, setupPlayers);
        renderSetup();
      }));
      ol.appendChild(li);
    });
    $('playerCount').textContent = setupPlayers.length + ' / ' + D.maxPlayers;
    $('addName').disabled = setupPlayers.length >= D.maxPlayers;
    $('optLight').checked = !!settings.light;
    $('opt3d').checked = !!settings.three;
    renderDiePick();

    const cur = lsGet(LS.current, null);
    $('resumeBox').hidden = !(cur && !cur.finished && ((cur.rolls && cur.rolls.length) || cur.pending));
  }

  $('addForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const v = $('addName').value.trim().slice(0, D.maxNameLen);
    if (!v) return;
    if (setupPlayers.length >= D.maxPlayers) return toast('Maximal ' + D.maxPlayers + ' Spieler');
    setupPlayers.push(v);
    lsSet(LS.players, setupPlayers);
    $('addName').value = '';
    renderSetup();
    $('addName').focus();
  });

  $('optLight').addEventListener('change', (e) => { settings.light = e.target.checked; saveSettings(); });
  $('opt3d').addEventListener('change', (e) => { settings.three = e.target.checked; saveSettings(); });

  $('btnStart').addEventListener('click', () => {
    const names = setupPlayers.map((p) => p.trim()).filter(Boolean);
    if (names.length < D.minPlayers) return toast('Mindestens ' + D.minPlayers + ' Spieler');
    const lower = names.map((n) => n.toLowerCase());
    if (new Set(lower).size !== lower.length) return toast('Jeder Name nur einmal');
    setupPlayers = names;
    lsSet(LS.players, names);
    const cur = lsGet(LS.current, null);
    if (cur && !cur.finished && cur.rolls && cur.rolls.length) {
      if (!confirm('Das laufende Spiel wird beendet und gespeichert. Neues Spiel starten?')) return;
      finishGame(cur, false);
    }
    startGame(names, { target: settings.target, light: settings.light });
  });

  $('btnResume').addEventListener('click', () => {
    const cur = lsGet(LS.current, null);
    if (!cur) return;
    game = cur;
    game.settings = normSettings(game.settings);
    enterGame();
  });

  $('toStats').addEventListener('click', openStats);

  /* ════════════════════════════════════════════
     3D-ARENA
     ════════════════════════════════════════════ */
  let arena = null;
  let arenaFailed = false;

  function use3d() { return settings.three && !arenaFailed && window.SW_Dice3D && window.SW_Dice3D.supported; }

  function ensureArena() {
    const box = $('arena');
    if (!settings.three || arenaFailed) {
      box.classList.remove('has3d', 'loading');
      if (arena) arena.renderer.domElement.hidden = true;
      return;
    }
    if (!window.SW_Dice3D) { box.classList.add('loading'); return; } // Modul lädt noch
    box.classList.remove('loading');
    if (!window.SW_Dice3D.supported) { arenaFailed = true; ensureArena(); return; }
    try {
      if (!arena) arena = window.SW_Dice3D.create(box);
      arena.renderer.domElement.hidden = false;
      arena.setDice(amountFaces(), targetFaces());
      box.classList.add('has3d');
      $('btnMute').textContent = arena.muted ? '🔇' : '🔊';
    } catch (e) {
      console.error(e);
      arenaFailed = true;
      box.classList.remove('has3d');
    }
  }
  window.addEventListener('sw-dice3d-ready', () => { if (game && current === 'screenGame') ensureArena(); });
  // Modul konnte nicht laden (z. B. CDN blockiert) → nach 8 s 2D
  setTimeout(() => {
    if (!window.SW_Dice3D) { arenaFailed = true; $('arena').classList.remove('loading'); }
  }, 8000);

  $('btnMute').addEventListener('click', (e) => {
    e.stopPropagation();
    if (!arena) return;
    arena.setMuted(!arena.muted);
    $('btnMute').textContent = arena.muted ? '🔇' : '🔊';
  });
  $('arena').addEventListener('click', () => {
    if (rolling && arena && arena.playing) arena.skip();
    else if (!rolling && game && !game.pending) roll();
  });

  /* ════════════════════════════════════════════
     SPIEL
     ════════════════════════════════════════════ */
  let game = null;
  let rolling = false;

  function startGame(players, opts) {
    game = {
      id: null,
      players: players.slice(),
      settings: normSettings(opts),
      rolls: [],
      next: 0,
      pending: null,
      startedMs: Date.now(),
      finished: false
    };
    lsSet(LS.current, game);
    enterGame();
  }

  function enterGame() {
    show('screenGame');
    const last = game.rolls[game.rolls.length - 1];
    setDie($('dieAmount'), 'amount', last ? last.s : 1);
    setDie($('dieTarget'), 'target', last ? last.d : 'L');
    ensureArena();
    renderGame(!!last);
    setSync(game.id ? 'ok' : '');
  }

  function amountFaces() { return game && game.settings.light ? D.amountDice.light : D.amountDice.normal; }
  function targetFaces() { return D.targetDice[(game && game.settings.target) || D.defaultTargetDie].faces; }

  // 2D-Würfel (Fallback)
  const PIPS = { 1: [4], 2: [2, 6], 3: [2, 4, 6], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
  function setDie(el, kind, v) {
    if (kind === 'amount') {
      el.dataset.v = v;
      let h = '';
      const on = PIPS[v] || [];
      for (let i = 0; i < 9; i++) h += on.includes(i) ? '<i></i>' : '<b></b>';
      el.innerHTML = h;
      el.setAttribute('aria-label', v + ' ' + sipWord(v));
    } else {
      const L = dirLabel(v);
      el.innerHTML = '<span>' + L.icon + '</span><small>' + L.short + '</small>';
      el.setAttribute('aria-label', L.short);
    }
  }

  function renderTable(highlight) {
    const svg = $('tableSvg');
    const n = game.players.length;
    const st = computeStats(game);
    const C = 160, R = 124;
    const seatR = Math.max(17, Math.min(30, R * Math.sin(Math.PI / n) - 5));
    const pos = (i) => {
      const a = -Math.PI / 2 + (i / n) * Math.PI * 2;   // Uhrzeigersinn: i+1 = links von i
      return { x: C + R * Math.cos(a), y: C + R * Math.sin(a) };
    };
    const maxChars = seatR > 26 ? 8 : seatR > 21 ? 6 : 4;
    const choosing = game.pending;

    let h = '<defs><marker id="ah" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">' +
      '<path class="arrow-head" d="M0,0 L10,5 L0,10 z"/></marker></defs>';
    h += '<circle class="rim" cx="' + C + '" cy="' + C + '" r="' + (R - seatR - 8) + '"/>';

    // Pfeil vom Werfer zum Ziel (alle Einzel-Ziele außer selbst)
    if (highlight && highlight.d !== 'A' && highlight.ts.length === 1 && highlight.ts[0] !== highlight.r) {
      const p1 = pos(highlight.r), p2 = pos(highlight.ts[0]);
      const pull = 0.55;
      let mx = C + ((p1.x + p2.x) / 2 - C) * pull, my = C + ((p1.y + p2.y) / 2 - C) * pull;
      // genau gegenüber: Kurve leicht seitlich ziehen
      if (Math.hypot(mx - C, my - C) < 6) {
        const dx = p2.x - p1.x, dy = p2.y - p1.y, l = Math.hypot(dx, dy) || 1;
        mx = C - (dy / l) * 30; my = C + (dx / l) * 30;
      }
      const shrink = (p) => {
        const dx = mx - p.x, dy = my - p.y, len = Math.hypot(dx, dy) || 1;
        return { x: p.x + (dx / len) * (seatR + 5), y: p.y + (dy / len) * (seatR + 5) };
      };
      const a = shrink(p1), b = shrink(p2);
      h += '<path class="arrow" marker-end="url(#ah)" d="M' + a.x.toFixed(1) + ',' + a.y.toFixed(1) +
        ' Q' + mx.toFixed(1) + ',' + my.toFixed(1) + ' ' + b.x.toFixed(1) + ',' + b.y.toFixed(1) + '"/>';
    }

    const targets = highlight ? highlight.ts : [];
    for (let i = 0; i < n; i++) {
      const p = pos(i);
      const name = game.players[i];
      const label = name.length > maxChars ? name.slice(0, maxChars - 1) + '…' : name;
      const cls = ['seat'];
      if (choosing) {
        if (i === choosing.r) cls.push('active');
        else cls.push('choosable');
      } else {
        if (i === game.next && !rolling) cls.push('active');
        if (targets.includes(i)) cls.push('target');
      }
      h += '<g class="' + cls.join(' ') + '" data-i="' + i + '" role="button" aria-label="' + esc(name) + '">' +
        '<title>' + esc(name) + ': ' + st.received[i] + ' ' + sipWord(st.received[i]) + '</title>' +
        '<circle cx="' + p.x.toFixed(1) + '" cy="' + p.y.toFixed(1) + '" r="' + seatR.toFixed(1) + '"/>' +
        '<text x="' + p.x.toFixed(1) + '" y="' + (p.y - 5).toFixed(1) + '">' + esc(label) + '</text>' +
        '<text class="sips" x="' + p.x.toFixed(1) + '" y="' + (p.y + 8).toFixed(1) + '">' + st.received[i] + '</text>' +
        '</g>';
    }
    svg.innerHTML = h;
    svg.querySelectorAll('.seat').forEach((g) => g.addEventListener('click', () => onSeat(+g.dataset.i)));
  }

  function onSeat(i) {
    if (rolling || !game) return;
    if (game.pending) {
      if (i === game.pending.r) return toast('Jemand anderes wählen');
      const p = game.pending;
      game.pending = null;
      commitRoll({ r: p.r, s: p.s, d: 'W', w: i, t: p.t });
      return;
    }
    game.next = i;
    lsSet(LS.current, game);
    renderGame(false);
  }

  function barsHTML(names, values, opts) {
    opts = opts || {};
    const max = Math.max(1, ...values);
    const order = names.map((_, i) => i);
    if (opts.sort !== false) order.sort((a, b) => values[b] - values[a]);
    return order.map((i) =>
      '<div class="bar-row" title="' + esc(names[i]) + ': ' + values[i] + '">' +
        '<span class="nm">' + esc(names[i]) + '</span>' +
        '<span class="track"><span class="fill' + (opts.alt ? ' alt' : '') + '" style="width:' + (values[i] / max * 100).toFixed(1) + '%"></span></span>' +
        '<span class="val">' + values[i] + (opts.suffix || '') + '</span>' +
      '</div>'
    ).join('');
  }
  function renderBars(container, names, values, alt) {
    container.innerHTML = barsHTML(names, values, { alt });
  }

  function describeRoll(roll, n) {
    const P = game.players;
    const roller = P[roll.r];
    const ts = targetsOf(roll.r, roll.d, n, roll.w);
    const L = dirLabel(roll.d);
    let main;
    if (roll.d === 'A') main = '<em>Alle</em> außer ' + esc(roller) + ' trinken <em>' + roll.s + '</em>';
    else if (roll.d === 'S') main = esc(roller) + ' trinkt selbst <em>' + roll.s + '</em>';
    else main = esc(P[ts[0]]) + ' trinkt <em>' + roll.s + '</em>';
    const sub = roll.d === 'S' || roll.d === 'A'
      ? roll.s + ' ' + sipWord(roll.s) + ' · von ' + roller
      : roll.s + ' ' + sipWord(roll.s) + ' · ' + roller + ' verteilt ' + L.long;
    return { main, sub };
  }

  function renderGame(withHighlight) {
    const n = game.players.length;
    const last = game.rolls[game.rolls.length - 1];
    const pend = game.pending;
    let hl = null;
    if (withHighlight && last && !pend) hl = { r: last.r, d: last.d, ts: targetsOf(last.r, last.d, n, last.w) };
    renderTable(hl);

    $('rollCounter').textContent = 'Wurf ' + (game.rolls.length + (pend ? 1 : 0));
    $('btnRoll').disabled = rolling || !!pend;
    $('btnUndo').disabled = rolling || (!game.rolls.length && !pend);
    $('result').classList.toggle('choosing', !!pend);

    if (rolling) {
      $('rollLabel').textContent = 'Rollt …';
    } else if (pend) {
      $('rollLabel').textContent = game.players[pend.r] + ' wählt …';
    } else {
      $('rollLabel').textContent = game.players[game.next] + ' würfelt';
    }

    if (pend) {
      $('rMain').innerHTML = esc(game.players[pend.r]) + ' wählt, wer <em>' + pend.s + '</em> trinkt';
      $('rSub').textContent = 'Deine Wahl · Person unten am Tisch antippen';
      $('seatHint').textContent = 'Person antippen = bekommt die Schlücke';
    } else if (rolling) {
      $('rMain').innerHTML = '&nbsp;';
      $('rSub').innerHTML = '&nbsp;';
    } else if (last) {
      const dsc = describeRoll(last, n);
      $('rMain').innerHTML = dsc.main;
      $('rSub').textContent = dsc.sub;
    } else {
      $('rMain').innerHTML = 'Los geht’s';
      $('rSub').textContent = 'Würfeln oder Spieler antippen, um zu wählen, wer anfängt';
    }
    if (!pend) $('seatHint').textContent = 'Spieler antippen = ist dran';

    const st = computeStats(game);
    $('totalSips').textContent = st.total + ' ' + sipWord(st.total);
    renderBars($('liveBars'), game.players, st.received);
  }

  $('btnRoll').addEventListener('click', roll);

  async function roll() {
    if (rolling || !game || game.pending) return;
    rolling = true;
    const aF = amountFaces(), tF = targetFaces();
    // Ergebnis: gleichverteilt per Krypto-Zufall
    const sa = randInt(aF.length), sd = randInt(tF.length);
    const s = aF[sa], d = tF[sd];
    const r = game.next;
    renderGame(false);
    if (navigator.vibrate) navigator.vibrate(15);

    let done = false;
    if (use3d()) {
      ensureArena();
      if (arena) {
        $('arena').classList.add('playing');
        try {
          arena.setDice(aF, tF);
          await arena.roll([sa, sd]);
          done = true;
        } catch (e) { console.error(e); arenaFailed = true; ensureArena(); }
        $('arena').classList.remove('playing');
      }
    }
    if (!done) await roll2D(s, d, aF, tF);
    setDie($('dieAmount'), 'amount', s);
    setDie($('dieTarget'), 'target', d);

    rolling = false;
    const t = Math.round((Date.now() - game.startedMs) / 1000);
    if (navigator.vibrate) navigator.vibrate([30, 40, 30]);
    if (d === 'W' && game.players.length === 2) {
      commitRoll({ r, s, d, w: 1 - r, t });   // bei 2 Spielern gibt es nur eine Wahl
      return;
    }
    if (d === 'W') {
      game.pending = { r, s, t };
      lsSet(LS.current, game);
      renderGame(false);
      return;
    }
    commitRoll({ r, s, d, t });
  }

  function roll2D(s, d, aF, tF) {
    return new Promise((resolve) => {
      const dA = $('dieAmount'), dT = $('dieTarget');
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      dA.classList.remove('landed'); dT.classList.remove('landed');
      if (!reduced) { dA.classList.add('rolling'); dT.classList.add('rolling'); }
      const flick = setInterval(() => {
        setDie(dA, 'amount', aF[randInt(aF.length)]);
        setDie(dT, 'target', tF[randInt(tF.length)]);
      }, 70);
      setTimeout(() => {
        clearInterval(flick);
        setDie(dA, 'amount', s);
        setDie(dT, 'target', d);
        dA.classList.remove('rolling'); dT.classList.remove('rolling');
        void dA.offsetWidth;
        dA.classList.add('landed'); dT.classList.add('landed');
        resolve();
      }, reduced ? 200 : D.rollMs);
    });
  }

  function commitRoll(rollObj) {
    game.rolls.push(rollObj);
    game.next = (rollObj.r + 1) % game.players.length;
    lsSet(LS.current, game);
    renderGame(true);
    scheduleSave();
  }

  $('btnUndo').addEventListener('click', () => {
    if (rolling) return;
    if (game.pending) {
      game.next = game.pending.r;
      game.pending = null;
      lsSet(LS.current, game);
      renderGame(true);
      toast('Wahl abgebrochen – nochmal würfeln');
      return;
    }
    if (!game.rolls.length) return;
    const last = game.rolls.pop();
    game.next = last.r;
    lsSet(LS.current, game);
    const prev = game.rolls[game.rolls.length - 1];
    setDie($('dieAmount'), 'amount', prev ? prev.s : 1);
    setDie($('dieTarget'), 'target', prev ? prev.d : 'L');
    renderGame(!!prev);
    toast('Letzter Wurf zurückgenommen');
    scheduleSave();
  });

  $('btnQuit').addEventListener('click', () => {
    if (rolling) return;
    if (!game.rolls.length) {
      lsDel(LS.current);
      game = null;
      renderSetup();
      show('screenSetup');
      return;
    }
    if (!confirm('Spiel beenden und auswerten?')) return;
    game.pending = null;
    finishGame(game, true);
  });

  // Tastatur: Leertaste/Enter würfelt, Zahlen wählen bei "Deine Wahl"
  document.addEventListener('keydown', (e) => {
    if (current !== 'screenGame' || !game) return;
    if (e.target && e.target.tagName === 'INPUT') return;
    if (e.code === 'Space' || e.code === 'Enter') {
      e.preventDefault();
      if (rolling && arena && arena.playing) arena.skip(); else roll();
    }
    if ((e.ctrlKey || e.metaKey) && e.key === 'z') $('btnUndo').click();
  });

  /* ── Speichern (seriell, damit keine Doppel-Inserts entstehen) ── */
  let saveTimer = null;
  let saveChain = Promise.resolve();

  function setSync(state) {
    const el = $('syncState');
    el.className = 'sync mono ' + (state || '');
    el.textContent = state === 'ok' ? '● gespeichert' : state === 'busy' ? '○ speichert' : state === 'err' ? '● offline' : '';
  }

  function scheduleSave() {
    clearTimeout(saveTimer);
    setSync('busy');
    saveTimer = setTimeout(() => { if (game) saveGame(game); }, D.saveDelayMs);
  }

  function payload(g) {
    return {
      p_key: KEY,
      p_id: g.id,
      p_players: g.players,
      p_settings: normSettings(g.settings),
      p_rolls: g.rolls,
      p_finished: !!g.finished
    };
  }

  function saveGame(g) {
    if (!g.rolls.length) return Promise.resolve(true);
    saveChain = saveChain.then(async () => {
      try {
        const id = await rpc('schluck_save', payload(g));
        g.id = id;
        if (g === game && !g.finished) lsSet(LS.current, g);
        if (g === game) setSync('ok');
        return true;
      } catch (e) {
        if (g === game) setSync('err');
        return false;
      }
    });
    return saveChain;
  }

  async function finishGame(g, showSummary) {
    clearTimeout(saveTimer);
    g.finished = true;
    g.pending = null;
    lsDel(LS.current);
    const snapshot = JSON.parse(JSON.stringify(g));
    if (showSummary) openSummary(snapshot, 'after');
    const ok = await saveGame(g);
    snapshot.id = g.id;
    if (!ok) {
      const list = lsGet(LS.unsynced, []);
      list.push(snapshot);
      lsSet(LS.unsynced, list.slice(-20));
      toast('Offline – wird später gespeichert');
    }
    if (g === game) game = null;
  }

  async function flushUnsynced() {
    const list = lsGet(LS.unsynced, []);
    if (!list.length) return;
    const rest = [];
    for (const g of list) {
      try { g.id = await rpc('schluck_save', payload(g)); } catch (e) { rest.push(g); }
    }
    lsSet(LS.unsynced, rest);
  }

  /* ════════════════════════════════════════════
     AUSWERTUNG
     ════════════════════════════════════════════ */
  let summaryGame = null;

  function fmtDuration(sec) {
    sec = Math.round(sec || 0);
    if (sec < 60) return sec + 's';
    const m = Math.floor(sec / 60);
    if (m < 60) return m + 'min';
    return Math.floor(m / 60) + 'h ' + (m % 60) + 'm';
  }
  function fmtDate(d) {
    return new Date(d).toLocaleString('de-DE', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' });
  }

  function statTiles(items) {
    return '<div class="stats-grid">' + items.map(([n, l]) =>
      '<div class="stat"><span class="n">' + n + '</span><span class="l">' + l + '</span></div>').join('') + '</div>';
  }

  function histogram(faces, keys) {
    const max = Math.max(1, ...keys.map((k) => faces[k] || 0));
    return '<div class="hist" style="grid-template-columns:repeat(' + keys.length + ',1fr)">' + keys.map((k) => {
      const v = faces[k] || 0;
      return '<div class="col" title="' + k + ' ' + sipWord(+k) + ': ' + v + '×"><span class="v">' + v + '</span>' +
        '<span class="b" style="height:' + (v / max * 80).toFixed(1) + '%"></span><span class="k">' + k + '</span></div>';
    }).join('') + '</div>';
  }

  // Ziel-Würfel-Verteilung als Balken (eine Farbe, Beschriftung direkt dran)
  function dirBars(dirs) {
    const keys = D.dirOrder.filter((k) => dirs[k]);
    if (!keys.length) return '<div class="empty">Noch keine Würfe</div>';
    const sum = keys.reduce((a, k) => a + dirs[k], 0) || 1;
    const names = keys.map((k) => dirLabel(k).icon + ' ' + dirLabel(k).short);
    const vals = keys.map((k) => dirs[k]);
    return '<div class="bars">' + barsHTML(names, vals, { sort: false, alt: true }) + '</div>' +
      '<p class="hint mono">' + keys.map((k) => dirLabel(k).short + ' ' + Math.round(dirs[k] / sum * 100) + '%').join(' · ') + '</p>';
  }

  function award(title, who, detail) {
    return '<div class="award"><span class="t">' + title + '</span><span class="w">' + esc(who) + '</span><span class="d">' + detail + '</span></div>';
  }

  function renderGameSummary(g) {
    const st = computeStats(g);
    const P = g.players;
    const most = argBy(st.received, (a, b) => a > b);
    const least = argBy(st.received, (a, b) => a < b);
    const giver = argBy(st.given, (a, b) => a > b);
    const avg = st.rollsBy.map((c, i) => (c ? st.rolledSum[i] / c : 0));
    const lucky = argBy(avg, (a, b) => a > b);
    const magnet = argBy(st.targeted, (a, b) => a > b);

    let h = statTiles([
      [st.rolls, 'Würfe'],
      [st.total, sipWord(st.total)],
      [fmtDuration(st.duration), 'Dauer']
    ]);

    h += '<div class="awards">' +
      award('Schluckspecht', P[most], st.received[most] + ' ' + sipWord(st.received[most])) +
      award('Glückspilz', P[least], 'nur ' + st.received[least] + ' ' + sipWord(st.received[least])) +
      award('Spendierhosen', P[giver], st.given[giver] + ' verteilt') +
      award('Würfelkönig', P[lucky], 'Ø ' + avg[lucky].toFixed(1) + ' pro Wurf') +
      award('Zielscheibe', P[magnet], st.targeted[magnet] + '× getroffen') +
      award('Dauerwerfer', P[argBy(st.rollsBy, (a, b) => a > b)], st.rollsBy[argBy(st.rollsBy, (a, b) => a > b)] + ' Würfe') +
      '</div>';

    if (st.maxHit && st.maxHit.hit > 0) {
      const m = st.maxHit;
      const who = m.d === 'A' ? 'alle außer ' + P[m.r] : m.d === 'S' ? P[m.r] + ' (selbst)' : P[m.ts[0]] + ' (von ' + P[m.r] + ', ' + dirLabel(m.d).short + ')';
      h += '<div class="card compact"><div class="card-head"><h2>Härtester Wurf</h2><span class="mono muted">' + m.hit + ' ' + sipWord(m.hit) + ' gesamt</span></div>' +
        '<div style="font-size:14px">' + m.s + ' ' + sipWord(m.s) + ' → ' + esc(who) + '</div></div>';
    }

    h += '<div class="card"><div class="card-head"><h2>Getrunken</h2><span class="mono muted">Schlücke</span></div><div class="bars" id="sbRec"></div></div>';
    h += '<div class="card"><div class="card-head"><h2>Verteilt</h2><span class="mono muted">an andere</span></div><div class="bars" id="sbGiv"></div></div>';

    const ns = normSettings(g.settings);
    const faceKeys = ns.light ? [1, 2, 3] : [1, 2, 3, 4, 5, 6];
    h += '<div class="card"><div class="card-head"><h2>Mengen-Würfel</h2><span class="mono muted">Häufigkeit</span></div>' + histogram(st.faces, faceKeys) + '</div>';
    h += '<div class="card"><div class="card-head"><h2>Ziel-Würfel</h2><span class="mono muted">' + esc(D.targetDice[ns.target].label) + '</span></div>' + dirBars(st.dirs) + '</div>';

    h += '<div class="card compact"><details class="tv"><summary>Tabelle anzeigen</summary><table><thead><tr>' +
      '<th>Spieler</th><th>getrunken</th><th>verteilt</th><th>Würfe</th><th>Ø Wurf</th></tr></thead><tbody>' +
      P.map((p, i) => '<tr><td>' + esc(p) + '</td><td>' + st.received[i] + '</td><td>' + st.given[i] + '</td><td>' +
        st.rollsBy[i] + '</td><td>' + (st.rollsBy[i] ? avg[i].toFixed(1) : '–') + '</td></tr>').join('') +
      '</tbody></table></details></div>';

    $('summaryBody').innerHTML = h;
    renderBars($('sbRec'), P, st.received);
    renderBars($('sbGiv'), P, st.given, true);
  }

  function openSummary(g, ctx) {
    summaryGame = g;
    renderGameSummary(g);
    const date = g.started_at || g.startedMs;
    $('sumDate').textContent = date ? fmtDate(date) : '';
    const acts = $('sumActions');
    if (ctx === 'after') {
      acts.innerHTML = '<button class="btn primary" id="btnRematch">Revanche</button><button class="btn ghost" id="btnNew">Neues Spiel</button>';
    } else {
      acts.innerHTML = '<button class="btn primary" id="btnRematch">Revanche</button><button class="btn ghost danger" id="btnDelete">Löschen</button>';
    }
    $('btnRematch').addEventListener('click', () => {
      const g2 = summaryGame;
      setupPlayers = g2.players.slice();
      lsSet(LS.players, setupPlayers);
      startGame(g2.players, normSettings(g2.settings));
    });
    const bn = $('btnNew');
    if (bn) bn.addEventListener('click', () => { renderSetup(); show('screenSetup'); });
    const bd = $('btnDelete');
    if (bd) bd.addEventListener('click', async () => {
      if (!summaryGame.id || !confirm('Dieses Spiel wirklich löschen?')) return;
      try {
        await rpc('schluck_delete', { p_key: KEY, p_id: summaryGame.id });
        toast('Gelöscht');
        openStats();
      } catch (e) { toast('Löschen fehlgeschlagen'); }
    });
    $('sumBack').onclick = () => {
      if (ctx === 'after') { renderSetup(); show('screenSetup'); }
      else show('screenStats');
    };
    show('screenSummary');
  }

  /* ════════════════════════════════════════════
     STATISTIKEN
     ════════════════════════════════════════════ */
  let myGames = [];
  let statsTab = 'mine';

  document.querySelectorAll('.seg-btn').forEach((b) => b.addEventListener('click', () => {
    statsTab = b.dataset.tab;
    document.querySelectorAll('.seg-btn').forEach((x) => x.classList.toggle('active', x === b));
    $('tabMine').hidden = statsTab !== 'mine';
    $('tabGlobal').hidden = statsTab !== 'global';
    if (statsTab === 'global') loadGlobal();
  }));

  $('statsBack').addEventListener('click', () => { renderSetup(); show('screenSetup'); });
  $('statsReload').addEventListener('click', () => (statsTab === 'global' ? loadGlobal() : loadMine()));

  function openStats() {
    show('screenStats');
    loadMine();
    if (statsTab === 'global') loadGlobal();
  }

  async function loadMine() {
    $('gameList').innerHTML = '<div class="empty">Lädt …</div>';
    $('mineAgg').innerHTML = '';
    try {
      await flushUnsynced();
      myGames = await rpc('schluck_my_games', { p_key: KEY, p_limit: D.historyLimit }) || [];
    } catch (e) {
      $('gameList').innerHTML = '<div class="empty">Konnte nicht laden – offline?</div>';
      return;
    }
    renderMine();
  }

  function renderMine() {
    $('mineCount').textContent = myGames.length ? myGames.length + '' : '';
    if (!myGames.length) {
      $('gameList').innerHTML = '<div class="empty">Noch keine Spiele gespeichert.</div>';
      return;
    }

    // Aggregat über alle eigenen Spiele, Spieler nach Name zusammengefasst
    const agg = {};
    let rolls = 0, sips = 0;
    myGames.forEach((g) => {
      const st = computeStats(g);
      rolls += st.rolls;
      sips += st.total;
      g.players.forEach((p, i) => {
        const k = p.trim().toLowerCase();
        if (!agg[k]) agg[k] = { name: p.trim(), sips: 0, given: 0, games: 0 };
        agg[k].sips += st.received[i];
        agg[k].given += st.given[i];
        agg[k].games++;
      });
    });
    const people = Object.values(agg).sort((a, b) => b.sips - a.sips);
    const top = people.slice(0, 10);

    let h = statTiles([[myGames.length, 'Spiele'], [rolls, 'Würfe'], [sips, sipWord(sips)]]);
    h += '<div class="card"><div class="card-head"><h2>Rangliste</h2><span class="mono muted">Schlücke gesamt</span></div><div class="bars" id="mineBars"></div>' +
      '<details class="tv"><summary>Tabelle anzeigen</summary><table><thead><tr><th>Spieler</th><th>Spiele</th><th>getrunken</th><th>Ø / Spiel</th><th>verteilt</th></tr></thead><tbody>' +
      people.map((p) => '<tr><td>' + esc(p.name) + '</td><td>' + p.games + '</td><td>' + p.sips + '</td><td>' +
        (p.sips / p.games).toFixed(1) + '</td><td>' + p.given + '</td></tr>').join('') +
      '</tbody></table></details></div>';
    $('mineAgg').innerHTML = h;
    renderBars($('mineBars'), top.map((p) => p.name), top.map((p) => p.sips));

    $('gameList').innerHTML = myGames.map((g, idx) => {
      const st = computeStats(g);
      const names = g.players.join(', ');
      return '<button class="game-item" data-idx="' + idx + '">' +
        '<div class="gi-main"><div class="gi-names">' + esc(names) + (g.finished ? '' : '<span class="gi-open">offen</span>') + '</div>' +
        '<div class="gi-meta">' + fmtDate(g.started_at) + ' · ' + st.rolls + ' Würfe · ' + fmtDuration(st.duration) + '</div></div>' +
        '<span class="gi-sips">' + st.total + '</span></button>';
    }).join('');
    $('gameList').querySelectorAll('.game-item').forEach((b) => b.addEventListener('click', () => {
      openSummary(myGames[+b.dataset.idx], 'history');
    }));
  }

  async function loadGlobal() {
    const box = $('tabGlobal');
    box.innerHTML = '<div class="empty">Lädt …</div>';
    let g;
    try { g = await rpc('schluck_global', {}); } catch (e) {
      box.innerHTML = '<div class="empty">Konnte nicht laden – offline?</div>';
      return;
    }
    const faces = g.faces || {};
    const dirs = g.dirs || {};
    const totalFaces = Object.values(faces).reduce((a, b) => a + b, 0);
    let h = statTiles([[g.games, 'Spiele'], [g.rolls, 'Würfe'], [g.sips, sipWord(g.sips)]]);
    h += statTiles([[g.avg_players || 0, 'Ø Spieler'], [g.avg_rolls || 0, 'Ø Würfe/Spiel'], [g.longest || 0, 'Längstes Spiel']]);
    h += '<div class="card"><div class="card-head"><h2>Mengen-Würfel</h2><span class="mono muted">alle Würfe</span></div>' +
      histogram(faces, [1, 2, 3, 4, 5, 6]) +
      '<p class="hint">Bei einem fairen Würfel landet jede Zahl auf ca. ' + (totalFaces ? Math.round(totalFaces / 6) : 0) + '× (im Leicht-Modus nur 1–3).</p></div>';
    h += '<div class="card"><div class="card-head"><h2>Ziel-Würfel</h2><span class="mono muted">alle Würfe</span></div>' + dirBars(dirs) + '</div>';
    box.innerHTML = h;
  }

  /* ── Init ── */
  const heroDice = document.querySelectorAll('.hero-dice .die');
  setDie(heroDice[0], 'amount', 5);
  setDie(heroDice[1], 'target', 'L');
  renderSetup();
  show('screenSetup');
  flushUnsynced();
})();
