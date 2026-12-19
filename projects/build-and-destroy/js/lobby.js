import { MATCH_OPTIONS, MODES, defaultSettings } from './data.js';
import { infoBtn } from './ui.js';
import { supabaseTransport, localTransport, createLink, createHub, lobbyList, newCode } from './net.js';
import { createBus } from './bus.js';

// Hauptmenü und Lobby.
// Ergebnis: { kind: 'tutorial' } | { kind: 'local', mode, settings } | { kind: 'online', mode, settings, bus, roster, me }
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const optLabel = (k, v) => (MATCH_OPTIONS[k].opts.find(o => o[0] === v) || [v, String(v)])[1];
export const settingsText = (s, mode = 'duel') => (MODES[mode]?.options || Object.keys(MATCH_OPTIONS)).map(k => `${MATCH_OPTIONS[k].label}: ${optLabel(k, s[k])}`).join(' · ');
export const TEAM_NAMES = { A: 'Team Blau', B: 'Team Rot' };

export function runMenu(root) {
  return new Promise(resolve => {
    const params = new URLSearchParams(location.search);
    const mock = params.get('mock');
    const sb = window.aeAuth ? window.sbClient : null;
    let settings = load('bnd-settings', defaultSettings());
    let modeId = load('bnd-mode', 'duel');
    if (!MODES[modeId]) modeId = 'duel';
    let user = null, myName = 'Spieler', lobby = null, openGames = [];
    let cleanup = [], done = false;
    const keysTpl = document.getElementById('keysTpl');

    function load(key, def) {
      try { const v = JSON.parse(localStorage.getItem(key)); return v == null ? def : typeof def === 'object' ? { ...def, ...v } : v; } catch { return def; }
    }
    const save = () => { try { localStorage.setItem('bnd-settings', JSON.stringify(settings)); localStorage.setItem('bnd-mode', JSON.stringify(modeId)); } catch { /* egal */ } };
    const clean = () => { cleanup.forEach(f => f()); cleanup = []; joinScreen.redraw = null; };
    function finish(res) { done = true; clean(); lobby?.close(); lobby = null; resolve(res); }

    const btn = (text, cls, fn, id) => { const b = el('button', cls, text); b.type = 'button'; if (id) b.id = id; b.addEventListener('click', fn); return b; };
    const acts = (...b) => { const a = el('div', 'menu-acts'); a.append(...b); return a; };
    const keys = () => { const d = el('details', 'keys-d'); d.append(el('summary', null, 'Steuerung')); if (keysTpl) d.append(keysTpl.content.cloneNode(true)); return d; };
    const online = () => !!(sb || mock);

    // ---------- Bausteine ----------
    function settingsBlock(editable, onChange) {
      const box = el('div', 'set-grid');
      for (const k of MODES[modeId].options) {
        const o = MATCH_OPTIONS[k];
        box.append(el('span', 'set-l', o.label));
        const row = el('div', 'seg');
        for (const [v, l] of o.opts) {
          const b = el('button', 'seg-b', l); b.type = 'button';
          b.setAttribute('aria-pressed', String(settings[k] === v));
          b.disabled = !editable && settings[k] !== v;
          if (editable) b.addEventListener('click', () => { settings[k] = v; save(); onChange(); });
          row.append(b);
        }
        box.append(row);
      }
      return box;
    }
    function modeBlock(list, editable, onChange) {
      const wrap = el('div', 'mode-wrap'), row = el('div', 'seg mode-seg');
      for (const id of list) {
        const b = el('button', 'seg-b', MODES[id].name); b.type = 'button';
        b.setAttribute('aria-pressed', String(modeId === id));
        b.disabled = !editable && modeId !== id;
        if (editable) b.addEventListener('click', () => { modeId = id; save(); onChange(); });
        row.append(b);
      }
      wrap.append(row);
      const m = MODES[modeId];
      if (m.info) { const i = infoBtn('mode:' + modeId, m.info); row.append(i.btn); wrap.append(i.pop); }
      return wrap;
    }

    // ---------- Hauptmenü ----------
    function main(msg = '') {
      clean();
      const ib = infoBtn('menu', 'Im Versus baut ihr erst mit Start-Coins Kerngebäude und Verteidigung. Dann versinkt die Mauer: abbauen, Maschinen kaufen, Waffen bauen, den Kern der Gegner zerstören. Im Tower-Defense haltet ihr zusammen Wellen von Gegnern auf.');
      const sub = el('p', 'sub', '1v1, 2v2 und Tower-Defense · Pre-Release '); sub.append(ib.btn);
      const menu = el('div', 'menu-main');
      menu.append(
        btn('Tutorial', 'big', () => finish({ kind: 'tutorial' }), 'tutorial'),
        btn('Allein spielen', 'big ghost', () => localLobby(), 'practice'),
        btn('Spiel hosten', 'big ghost', () => (needLogin() ? null : hostLobby()), 'host'),
        btn('Spiel beitreten', 'big ghost', () => (needLogin() ? null : joinScreen()), 'join'),
      );
      const acc = el('div', 'note');
      if (!online()) acc.textContent = 'Online-Spiele gibt es nur auf aenesche.de (Login).';
      else if (user || mock) acc.textContent = `Angemeldet als ${myName}`;
      else {
        acc.append('Für Online-Spiele anmelden: ');
        const a = el('a', null, 'zum Login'); a.href = '/projects/index.html?login=1&redirect=' + encodeURIComponent(location.pathname + location.search);
        acc.append(a);
      }
      root.replaceChildren(el('h1', null, 'Build and Destroy'), sub, ib.pop, menu, acc, ...(msg ? [el('div', 'note err', msg)] : []), keys());
    }
    function needLogin() {
      if (mock) return false;
      if (!sb) { main('Online-Spiele gibt es nur auf aenesche.de.'); return true; }
      if (!user) { main('Bitte zuerst anmelden.'); return true; }
      return false;
    }

    // ---------- Übung (offline, allein) ----------
    const LOCAL_MODES = ['practice', 'td_path', 'td_siege'];
    function localLobby() {
      clean();
      if (!LOCAL_MODES.includes(modeId)) modeId = 'practice';
      const draw = () => root.replaceChildren(el('h1', null, 'Allein spielen'), modeBlock(LOCAL_MODES, true, draw), settingsBlock(true, draw),
        acts(btn('Starten', null, () => finish({ kind: 'local', mode: modeId, settings: { ...settings } }), 'solo'), btn('Zurück', 'ghost', () => main())));
      draw();
    }

    // ---------- Online ----------
    const transportFor = code => (mock ? localTransport(code) : supabaseTransport(sb, code));
    const useP2P = params.get('p2p') !== '0';

    // Teams auffüllen: Koop alle in A, Versus abwechselnd und höchstens perTeam
    function fitTeams(roster) {
      const m = MODES[modeId];
      const count = t => roster.filter(q => q.team === t).length;
      for (const p of roster) {
        if (m.coop) p.team = 'A';
        else if (p.team !== 'A' && p.team !== 'B') p.team = count('A') <= count('B') ? 'A' : 'B';
      }
      if (m.vs) for (const t of ['A', 'B']) {
        const o = t === 'A' ? 'B' : 'A';
        for (const p of roster.filter(q => q.team === t).slice(m.perTeam)) if (count(o) < m.perTeam) p.team = o;
      }
    }
    function startProblem(roster) {
      const m = MODES[modeId];
      if (roster.length > m.max) return `${m.name}: höchstens ${m.max} Spieler`;
      if (m.vs) {
        const a = roster.filter(p => p.team === 'A').length, b = roster.filter(p => p.team === 'B').length;
        if (!a || !b) return 'Wartet auf Mitspieler';
        if (a > m.perTeam || b > m.perTeam) return `Höchstens ${m.perTeam} pro Team`;
      }
      return '';
    }
    function rosterBlock(roster, me, onSwitch) {
      const m = MODES[modeId], box = el('div', 'roster');
      for (const t of m.coop ? ['A'] : ['A', 'B']) {
        const col = el('div', 'roster-team t' + t);
        col.append(el('h3', null, m.coop ? 'Team' : TEAM_NAMES[t]));
        for (const p of roster.filter(q => q.team === t)) col.append(el('div', 'roster-p' + (p.pid === me ? ' me' : ''), p.pid === 0 ? `${p.name} (Host)` : p.name));
        box.append(col);
      }
      const wrap = el('div', 'roster-wrap'); wrap.append(box);
      if (m.vs && onSwitch) wrap.append(btn('Team wechseln', 'ghost small', onSwitch, 'switchTeam'));
      return wrap;
    }

    // ---------- Host ----------
    const ONLINE_MODES = ['duel', 'teams', 'td_path', 'td_siege'];
    function hostLobby(codeIn = null) {
      clean();
      if (!ONLINE_MODES.includes(modeId)) modeId = 'duel';
      const code = codeIn || newCode();
      const hub = createHub({ transport: transportFor(code), name: myName, max: 3, useP2P });
      const roster = [{ pid: 0, name: myName, team: 'A' }];
      const links = new Map();         // pid -> link
      let nextPid = 1;
      fitTeams(roster);
      const announce = () => lobby?.announce({ code, name: myName, mode: MODES[modeId].name, n: roster.length, max: MODES[modeId].max })?.catch?.(() => {});
      const share = () => { for (const [pid, l] of links) l.send({ t: 'lobby', roster, mode: modeId, settings, code, you: pid }); announce(); };
      const changed = () => { fitTeams(roster); share(); draw(); };
      cleanup.push(hub.onPeer(link => {
        let pid = null;
        link.onStatus(st => {
          if (done) return;
          if (st === 'verbunden' && pid == null) {
            pid = nextPid++;
            roster.push({ pid, name: link.peerName, team: null });
            links.set(pid, link);
            changed();
          } else if (st === 'getrennt' && pid != null) {
            const i = roster.findIndex(p => p.pid === pid); if (i >= 0) roster.splice(i, 1);
            links.delete(pid); pid = null; changed();
          }
        });
        link.on(m => {
          if (done || pid == null || m.t !== 'team' || !MODES[modeId].vs) return;
          const p = roster.find(q => q.pid === pid);
          if (p) { p.team = p.team === 'A' ? 'B' : 'A'; changed(); }
        });
      }));
      const leave = () => { lobby?.hide(); hub.close(); main(); };
      function draw() {
        if (done) return;
        const problem = startProblem(roster);
        const start = btn('Spiel starten', null, () => {
          if (startProblem(roster)) return;
          lobby?.hide();
          const s = { ...settings }, r = roster.map(p => ({ ...p }));
          for (const [pid, l] of links) l.send({ t: 'start', roster: r, mode: modeId, settings: s, you: pid });
          const bus = createBus({ me: 0, roster: r, hostLinks: links });
          finish({ kind: 'online', mode: modeId, settings: s, bus, roster: r, me: 0, hub });
        }, 'startMatch');
        start.disabled = !!problem;
        const codeEl = el('div', 'code', code); codeEl.id = 'matchCode';
        root.replaceChildren(el('h1', null, 'Lobby'), el('p', 'sub', 'Code für deine Mitspieler'), codeEl,
          modeBlock(ONLINE_MODES, true, changed),
          rosterBlock(roster, 0, () => { roster[0].team = roster[0].team === 'A' ? 'B' : 'A'; changed(); }),
          settingsBlock(true, () => { share(); draw(); }), ...(problem ? [el('p', 'note', problem)] : []),
          acts(start, btn('Verlassen', 'ghost', leave)));
      }
      draw(); announce();
    }

    // ---------- Beitreten ----------
    function joinScreen(msg = '') {
      clean();
      const form = el('form', 'join');
      const inp = el('input'); inp.placeholder = 'Code'; inp.maxLength = 5; inp.autocomplete = 'off'; inp.id = 'joinCode'; inp.setAttribute('aria-label', 'Code');
      const jb = el('button', 'ghost', 'Beitreten'); jb.type = 'submit';
      form.append(inp, jb);
      form.addEventListener('submit', e => { e.preventDefault(); const c = inp.value.trim().toUpperCase(); if (c.length >= 4) guestLobby(c); });
      const list = el('div', 'open-list');
      if (openGames.length) {
        list.append(el('h3', null, 'Offene Spiele'));
        for (const g of openGames) {
          const b = el('button', 'open-m'); b.type = 'button';
          b.append(el('span', 'n', g.name), el('span', 'i', `${g.mode || ''} · ${g.n || 1}/${g.max || 2}`), el('span', 'p', g.code));
          b.addEventListener('click', () => guestLobby(g.code));
          list.append(b);
        }
      } else list.append(el('p', 'note', 'Gerade keine offenen Spiele.'));
      root.replaceChildren(el('h1', null, 'Spiel beitreten'), form, list, ...(msg ? [el('div', 'note err', msg)] : []), acts(btn('Zurück', 'ghost', () => main())));
      setTimeout(() => inp.focus(), 50);
      joinScreen.redraw = () => { if (!inp.value) joinScreen(msg); };
    }

    function guestLobby(code) {
      clean();
      const link = createLink({ transport: transportFor(code), role: 'guest', name: myName, useP2P });
      let state = null, found = false;
      const t = setTimeout(() => { if (!found) fail(`Kein Spiel mit dem Code ${code} gefunden.`); }, 15000);
      cleanup.push(() => clearTimeout(t));
      const fail = msg => { link.close(); joinScreen(msg); };
      const leave = () => { link.close(); main(); };
      const draw = () => {
        if (!state) {
          root.replaceChildren(el('h1', null, `Spiel ${code}`), el('p', null, found ? 'Verbinde …' : 'Suche Spiel …'), acts(btn('Abbrechen', 'ghost', leave)));
          return;
        }
        modeId = state.mode; settings = { ...defaultSettings(), ...state.settings };
        root.replaceChildren(el('h1', null, 'Lobby'), el('p', 'sub', 'Der Host wählt Modus und Einstellungen'), modeBlock([modeId], false, () => {}),
          rosterBlock(state.roster, state.you, () => link.send({ t: 'team' })), settingsBlock(false, () => {}), acts(btn('Verlassen', 'ghost', leave)));
      };
      cleanup.push(link.onStatus(st => {
        if (st === 'verbinde' || st === 'verbunden') { found = true; draw(); }
        else if (st === 'voll') fail('Das Spiel ist schon voll.');
        else if (st === 'fehler') fail('Der Server ist gerade nicht erreichbar.');
        else if (st === 'getrennt') fail('Der Host hat das Spiel verlassen.');
      }));
      cleanup.push(link.on(m => {
        if (m.t === 'lobby') { state = m; draw(); }
        else if (m.t === 'start') {
          const bus = createBus({ me: m.you, roster: m.roster, link });
          finish({ kind: 'online', mode: m.mode, settings: { ...defaultSettings(), ...m.settings }, bus, roster: m.roster, me: m.you });
        }
      }));
      draw();
    }

    // ---------- Start ----------
    if (mock) {
      myName = mock === 'host' ? 'Host-Test' : `Gast-${params.get('n') || 'Test'}`;
      if (MODES[params.get('mode')]) modeId = params.get('mode');
      if (mock === 'host') hostLobby(params.get('room') || 'TEST1'); else guestLobby(params.get('room') || 'TEST1');
      return;
    }
    main();
    if (sb) {
      window.aeAuth.getUser().then(async u => {
        user = u;
        if (!u) return main();
        myName = (u.email || 'Spieler').split('@')[0];
        try {
          const { data } = await sb.from('profiles').select('username').eq('id', u.id).maybeSingle();
          if (data?.username) myName = data.username;
        } catch { /* Name aus der Mail reicht */ }
        lobby = lobbyList(sb, l => { openGames = l.filter(g => g.name !== myName).slice(0, 6); joinScreen.redraw?.(); });
        if (root.querySelector('.menu-main')) main();
      }).catch(() => main());
    }
  });
}
