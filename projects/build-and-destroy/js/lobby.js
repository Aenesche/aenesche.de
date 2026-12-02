import { MATCH_OPTIONS, defaultSettings } from './data.js';
import { infoBtn } from './ui.js';
import { supabaseTransport, localTransport, createLink, lobbyList, newCode } from './net.js';

// Startmenü: Einstellungen, Solo-Test, Online-Match erstellen / beitreten.
// Ergebnis: { mode: 'solo', settings } oder { mode: 'online', settings, link, role, myName, peerName }
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const optLabel = (k, v) => (MATCH_OPTIONS[k].opts.find(o => o[0] === v) || [v, String(v)])[1];
export const settingsText = s => Object.keys(MATCH_OPTIONS).map(k => `${MATCH_OPTIONS[k].label}: ${optLabel(k, s[k])}`).join(' · ');

export function runMenu(root) {
  return new Promise(resolve => {
    const params = new URLSearchParams(location.search);
    const sb = window.aeAuth ? window.sbClient : null;
    let settings = loadSettings();
    let user = null, myName = 'Spieler', list = null, lobby = null, openMatches = [];
    let link = null, offUI = [];
    const keysTpl = document.getElementById('keysTpl');

    function loadSettings() {
      try { return { ...defaultSettings(), ...JSON.parse(localStorage.getItem('bnd-settings') || '{}') }; } catch { return defaultSettings(); }
    }
    const saveSettings = () => { try { localStorage.setItem('bnd-settings', JSON.stringify(settings)); } catch { /* egal */ } };

    function finish(res) {
      offUI.forEach(f => f()); offUI = [];
      lobby?.close(); lobby = null;
      resolve(res);
    }

    // ---------- Einstellungen (Knöpfe je Option) ----------
    function settingsBlock(editable) {
      const box = el('div', 'set-grid');
      for (const [k, o] of Object.entries(MATCH_OPTIONS)) {
        box.append(el('span', 'set-l', o.label));
        const row = el('div', 'seg');
        for (const [v, l] of o.opts) {
          const b = el('button', 'seg-b', l); b.type = 'button';
          b.setAttribute('aria-pressed', String(settings[k] === v));
          b.disabled = !editable && settings[k] !== v;
          if (editable) b.addEventListener('click', () => { settings[k] = v; saveSettings(); render(); });
          row.append(b);
        }
        box.append(row);
      }
      return box;
    }
    const keys = () => { const d = el('details', 'keys-d'); d.append(el('summary', null, 'Steuerung')); if (keysTpl) d.append(keysTpl.content.cloneNode(true)); return d; };

    // ---------- Hauptseite ----------
    function render(msg = '') {
      const c = [];
      c.push(el('h1', null, 'Build and Destroy'));
      const ib = infoBtn('menu', 'Erst baust du mit Start-Coins dein Kerngebäude und die Verteidigung. Dann versinkt die Mauer: abbauen, Maschinen kaufen, Waffen bauen, den Kern des Gegners zerstören.');
      const sub = el('p', 'sub', '1v1 Bau- und Belagerungsspiel '); sub.append(ib.btn);
      c.push(sub, ib.pop);
      c.push(settingsBlock(true));

      const acts = el('div', 'menu-acts');
      const solo = el('button', null, 'Solo-Test'); solo.type = 'button'; solo.id = 'solo';
      solo.addEventListener('click', () => finish({ mode: 'solo', settings: { ...settings } }));
      const host = el('button', 'ghost', 'Online-Match erstellen'); host.type = 'button'; host.id = 'host';
      host.addEventListener('click', () => (needLogin() ? null : hostGame()));
      acts.append(solo, host);
      c.push(acts);

      // Beitreten
      const join = el('form', 'join');
      const inp = el('input'); inp.placeholder = 'Code'; inp.maxLength = 5; inp.autocomplete = 'off'; inp.id = 'joinCode'; inp.setAttribute('aria-label', 'Match-Code');
      const jb = el('button', 'ghost', 'Beitreten'); jb.type = 'submit';
      join.append(inp, jb);
      join.addEventListener('submit', e => { e.preventDefault(); const code = inp.value.trim().toUpperCase(); if (code.length >= 4 && !needLogin()) joinGame(code); });
      c.push(join);

      if (openMatches.length) {
        const ol = el('div', 'open-list');
        ol.append(el('h3', null, 'Offene Matches'));
        for (const m of openMatches) {
          const b = el('button', 'open-m'); b.type = 'button';
          b.append(el('span', 'n', m.name), el('span', 'i', settingsText(m.settings || {})), el('span', 'p', m.code));
          b.addEventListener('click', () => (needLogin() ? null : joinGame(m.code)));
          ol.append(b);
        }
        c.push(ol);
      }

      const acc = el('div', 'note');
      if (!sb && !params.get('mock')) acc.textContent = 'Online-Spiele gibt es nur auf aenesche.de (Login).';
      else if (user) acc.textContent = `Angemeldet als ${myName}`;
      else if (sb) {
        acc.append('Für Online-Matches anmelden: ');
        const a = el('a', null, 'zum Login'); a.href = '/projects/index.html?login=1&redirect=' + encodeURIComponent(location.pathname + location.search);
        acc.append(a);
      }
      c.push(acc);
      if (msg) c.push(el('div', 'note err', msg));
      c.push(keys());
      root.replaceChildren(...c);
    }

    function needLogin() {
      if (params.get('mock')) return false;
      if (!sb) { render('Online-Spiele gibt es nur auf aenesche.de.'); return true; }
      if (!user) { render('Bitte zuerst anmelden.'); return true; }
      return false;
    }

    // ---------- Online: erstellen / beitreten ----------
    function transportFor(code) { return params.get('mock') ? localTransport(code) : supabaseTransport(sb, code); }

    function waitScreen(title, lines, onCancel, startBtn = null) {
      const c = [el('h1', null, title)];
      for (const l of lines) c.push(l instanceof Node ? l : el('p', null, l));
      const acts = el('div', 'menu-acts');
      if (startBtn) acts.append(startBtn);
      const cancel = el('button', 'ghost', 'Abbrechen'); cancel.type = 'button';
      cancel.addEventListener('click', onCancel);
      acts.append(cancel);
      c.push(acts);
      root.replaceChildren(...c);
    }
    const connText = l => (l.mode === 'p2p' ? 'direkt verbunden' : 'über den Server verbunden (etwas langsamer)');

    function hostGame(codeIn = null) {
      const code = codeIn || newCode();
      const s = { ...settings };
      link = createLink({ transport: transportFor(code), role: 'host', name: myName, useP2P: params.get('p2p') !== '0' });
      lobby?.announce({ code, name: myName, settings: s }).catch?.(() => {});
      const cancel = () => { lobby?.hide(); link.close(); link = null; render(); };
      const startBtn = el('button', null, 'Match starten'); startBtn.type = 'button'; startBtn.id = 'startMatch'; startBtn.disabled = true;
      startBtn.addEventListener('click', () => {
        if (link.status !== 'verbunden') return;
        link.send({ t: 'start', settings: s });
        lobby?.hide();
        finish({ mode: 'online', settings: s, link, role: 'host', myName, peerName: link.peerName });
      });
      const codeEl = el('div', 'code', code); codeEl.id = 'matchCode';
      const info = el('p', null, 'Warte auf einen Gegner. Gib ihm den Code oder er findet das Match unter „Offene Matches“.');
      const set = el('p', 'note', settingsText(s));
      const draw = st => {
        if (st === 'verbinde') info.textContent = `${link.peerName} tritt bei, verbinde …`;
        else if (st === 'verbunden') {
          info.textContent = `${link.peerName} ist da · ${connText(link)}`;
          startBtn.disabled = false;
          link.send({ t: 'lobby', settings: s, name: myName });
        } else if (st === 'getrennt') { info.textContent = 'Der Gegner ist wieder weg. Warte auf einen neuen …'; startBtn.disabled = true; lobby?.hide(); link.close(); hostGame(code); }
        else if (st === 'wartet') info.textContent = 'Warte auf einen Gegner. Gib ihm den Code oder er findet das Match unter „Offene Matches“.';
        else if (st === 'fehler') info.textContent = 'Der Server ist gerade nicht erreichbar. Später nochmal versuchen.';
      };
      waitScreen('Match erstellt', [codeEl, info, set], cancel, startBtn);
      offUI.push(link.onStatus(draw));
    }

    function joinGame(code) {
      link = createLink({ transport: transportFor(code), role: 'guest', name: myName, useP2P: params.get('p2p') !== '0' });
      const info = el('p', null, `Suche Match ${code} …`);
      const set = el('p', 'note', '');
      const cancel = () => { link.close(); link = null; render(); };
      let found = false;
      const t = setTimeout(() => { if (!found) { link.close(); link = null; render(`Kein Match mit dem Code ${code} gefunden.`); } }, 15000);
      offUI.push(link.onStatus(st => {
        if (st === 'verbinde') { found = true; info.textContent = `Verbinde mit ${link.peerName} …`; }
        else if (st === 'verbunden') { found = true; info.textContent = `Verbunden mit ${link.peerName} · ${connText(link)}. Warte, bis ${link.peerName} startet …`; }
        else if (st === 'voll') { clearTimeout(t); link.close(); link = null; render('Das Match ist schon voll.'); }
        else if (st === 'fehler') { clearTimeout(t); link.close(); link = null; render('Der Server ist gerade nicht erreichbar.'); }
        else if (st === 'getrennt') { clearTimeout(t); link.close(); link = null; render('Der Host hat das Match verlassen.'); }
      }));
      offUI.push(link.on(m => {
        if (m.t === 'lobby') set.textContent = settingsText(m.settings);
        if (m.t === 'start') { clearTimeout(t); finish({ mode: 'online', settings: m.settings, link, role: 'guest', myName, peerName: link.peerName }); }
      }));
      waitScreen(`Match ${code}`, [info, set], () => { clearTimeout(t); cancel(); });
    }

    // ---------- Start ----------
    render();
    const mock = params.get('mock');
    if (mock) {
      myName = mock === 'host' ? 'Host-Test' : 'Gast-Test';
      if (mock === 'host') hostGame(params.get('room') || 'TEST1'); else joinGame(params.get('room') || 'TEST1');
      return;
    }
    if (sb) {
      window.aeAuth.getUser().then(async u => {
        user = u;
        if (!u) return render();
        myName = (u.email || 'Spieler').split('@')[0];
        try {
          const { data } = await sb.from('profiles').select('username').eq('id', u.id).maybeSingle();
          if (data?.username) myName = data.username;
        } catch { /* Name aus der Mail reicht */ }
        lobby = lobbyList(sb, l => { openMatches = l.filter(m => m.name !== myName).slice(0, 6); if (!link) render(); });
        if (!link) render();
      }).catch(() => render());
    }
  });
}
