// Netzwerk für 1v1: Spieler verbinden sich direkt (WebRTC). Supabase Realtime dient nur zum Kennenlernen
// (Signaling) und als Notlösung, falls keine Direktverbindung zustande kommt. Ein eigener Server ist nicht nötig.

const ICE = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }];
const P2P_WAIT_MS = 10000;      // so lange auf die Direktverbindung warten, danach über den Server
const LOST_MS = 30000;         // ohne Nachricht so lange = Verbindung weg (Hintergrund-Tabs melden sich seltener)
const rid = () => Math.random().toString(36).slice(2, 10);

// ---------- Transporte (Kanal pro Raum) ----------
// Supabase Realtime Broadcast
export function supabaseTransport(sb, room) {
  const handlers = new Set();
  const ch = sb.channel('bnd-' + room, { config: { broadcast: { self: false, ack: false } } });
  ch.on('broadcast', { event: 'm' }, ({ payload }) => handlers.forEach(h => h(payload)));
  const ready = new Promise((res, rej) => {
    const t = setTimeout(() => rej(new Error('Server nicht erreichbar')), 10000);
    ch.subscribe(s => {
      if (s === 'SUBSCRIBED') { clearTimeout(t); res(); }
      else if (s === 'CHANNEL_ERROR' || s === 'TIMED_OUT') { clearTimeout(t); rej(new Error('Server nicht erreichbar')); }
    });
  });
  return {
    ready,
    send(obj) { ch.send({ type: 'broadcast', event: 'm', payload: obj }); },
    on(fn) { handlers.add(fn); },
    close() { sb.removeChannel(ch); },
  };
}

// Lokaler Test: zwei Tabs im selben Browser (?mock=host / ?mock=guest)
export function localTransport(room) {
  const bc = new BroadcastChannel('bnd-' + room), handlers = new Set();
  bc.onmessage = e => handlers.forEach(h => h(e.data));
  return { ready: Promise.resolve(), send(obj) { bc.postMessage(obj); }, on(fn) { handlers.add(fn); }, close() { bc.close(); } };
}

// ---------- Verbindung zum Gegner ----------
// role 'host' | 'guest'. Ergebnis-Objekt: send(msg, fast), on(fn), status, mode ('p2p' | 'relay'), close()
// peerId: schon bekannter Partner (der Hub des Hosts legt pro Gast eine Verbindung an)
export function createLink({ transport, role, name, useP2P = true, peerId = null, peerNm = '' }) {
  const me = rid();
  const log = (window.__netlog ??= []);
  let peer = null, peerName = '', pc = null, chR = null, chU = null;
  let mode = null;                 // erst festgelegt, wenn die Verbindung steht (bleibt das ganze Match gleich)
  let lastSeen = 0, closed = false;
  const handlers = new Set(), statusFns = new Set();
  const emit = m => handlers.forEach(h => h(m));
  let status = 'wartet';
  const setStatus = s => { status = s; statusFns.forEach(f => f(s)); };

  const tsend = (k, extra = {}) => transport.send({ k, from: me, to: peer, ...extra });

  // ---- WebRTC ----
  function setupChannel(ch, reliable) {
    if (reliable) chR = ch; else chU = ch;
    ch.onmessage = e => { lastSeen = performance.now(); let m; try { m = JSON.parse(e.data); } catch { return; } if (m.t !== '_ping') emit(m); };
    ch.onopen = () => { if (chR?.readyState === 'open' && chU?.readyState === 'open' && !mode) decide('p2p'); };
    ch.onclose = () => { if (mode === 'p2p' && !closed) lose(); };
  }
  async function startRTC(initiator) {
    if (!useP2P || typeof RTCPeerConnection === 'undefined') return;
    pc = new RTCPeerConnection({ iceServers: ICE });
    pc.onicecandidate = e => { log.push('cand ' + (e.candidate?.candidate || 'end').slice(0, 60)); if (e.candidate) tsend('sig', { cand: e.candidate.toJSON() }); };
    pc.oniceconnectionstatechange = () => log.push('ice ' + pc.iceConnectionState);
    pc.onconnectionstatechange = () => { if (mode === 'p2p' && (pc.connectionState === 'failed' || pc.connectionState === 'closed')) lose(); };
    if (initiator) {
      setupChannel(pc.createDataChannel('r', { ordered: true }), true);
      setupChannel(pc.createDataChannel('u', { ordered: false, maxRetransmits: 0 }), false);
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      tsend('sig', { sdp: pc.localDescription.toJSON() });
    } else pc.ondatachannel = e => setupChannel(e.channel, e.channel.label === 'r');
  }
  const pendingCand = [];
  async function onSig(m) {
    log.push('sig ' + (m.sdp ? m.sdp.type : 'cand'));
    try {
      if (m.sdp) {
        if (!pc) await startRTC(false);
        if (!pc) return;
        await pc.setRemoteDescription(m.sdp);
        for (const c of pendingCand.splice(0)) await pc.addIceCandidate(c).catch(() => {});
        if (m.sdp.type === 'offer') { const a = await pc.createAnswer(); await pc.setLocalDescription(a); tsend('sig', { sdp: pc.localDescription.toJSON() }); }
      } else if (m.cand) {
        if (pc?.remoteDescription) await pc.addIceCandidate(m.cand).catch(() => {});
        else pendingCand.push(m.cand);
      }
    } catch (e) { log.push('sigerr ' + e); /* dann bleibt es beim Server-Weg */ }
  }

  let decideTimer = null;
  function decide(m) {
    if (mode) return;
    mode = m; clearTimeout(decideTimer);
    lastSeen = performance.now();
    setStatus('verbunden');
  }
  function lose() {
    if (status === 'getrennt' || closed) return;
    setStatus('getrennt');
  }

  // ---- Nachrichten über den Server ----
  transport.on(m => {
    if (!m || m.from === me || closed) return;
    if (m.to && m.to !== me) return;
    if (m.k === 'hello') {
      if (role === 'guest' && m.role === 'guest') return;                       // Gäste verbinden sich nur mit dem Host
      if (peer && m.from !== peer) return tsend('busy', { to: m.from });       // schon jemand verbunden
      if (!peer) pair(m.from, m.name);
      return;
    }
    if (m.from !== peer) return;
    lastSeen = performance.now();
    if (m.k === 'sig') onSig(m);
    else if (m.k === 'm') emit(m.d);
    else if (m.k === 'bye') lose();
  });
  transport.on(m => { if (m?.k === 'busy' && m.to === me) setStatus('voll'); });

  function pair(id, nm) {
    peer = id; peerName = nm || 'Mitspieler'; lastSeen = performance.now();
    tsend('hello', { name, role });                // Antwort, damit beide sich kennen
    setStatus('verbinde');
    if (role === 'host') startRTC(true);
    decideTimer = setTimeout(() => decide('relay'), useP2P ? P2P_WAIT_MS : 0);
  }
  if (peerId) transport.ready.then(() => { if (!closed) pair(peerId, peerNm); });
  else transport.ready.then(() => { if (!closed) transport.send({ k: 'hello', from: me, name, role }); }).catch(() => setStatus('fehler'));
  // Hallo wiederholen, bis jemand antwortet (falls der andere später kommt)
  const helloTimer = setInterval(() => { if (!peer && !closed && !peerId) transport.send({ k: 'hello', from: me, name, role }); }, 1500);

  // Lebenszeichen
  const pingTimer = setInterval(() => {
    if (!mode || closed) return;
    send({ t: '_ping' });
    if (performance.now() - lastSeen > LOST_MS) lose();
  }, 2000);

  function send(msg, fast = false) {
    if (!mode || closed) return false;
    if (mode === 'p2p') {
      const ch = fast ? chU : chR;
      if (ch?.readyState !== 'open') return false;
      ch.send(JSON.stringify(msg));
    } else if (msg.t !== '_ping' || Math.random() < 0.5) tsend('m', { d: msg });
    return true;
  }

  // Tab zu: dem anderen sofort Bescheid geben (sonst merkt er es erst nach LOST_MS)
  const onHide = () => close();
  addEventListener('pagehide', onHide);
  function close() {
    if (closed) return;
    try { if (peer) tsend('bye'); } catch { /* egal */ }
    closed = true;
    removeEventListener('pagehide', onHide);
    clearInterval(helloTimer); clearInterval(pingTimer); clearTimeout(decideTimer);
    try { pc?.close(); } catch { /* egal */ }
    setTimeout(() => transport.close(), 300);
  }

  return {
    send, close,
    on(fn) { handlers.add(fn); return () => handlers.delete(fn); },
    onStatus(fn) { statusFns.add(fn); fn(status); return () => statusFns.delete(fn); },
    get status() { return status; },
    get mode() { return mode; },
    get peerName() { return peerName; },
    role,
  };
}

// ---------- Hub des Hosts: eine Verbindung pro Gast (bis max) ----------
// Gäste sagen "hello" in den Raum-Kanal; der Hub legt für jeden eine eigene Verbindung an (createLink mit peerId).
export function createHub({ transport, name, max = 3, useP2P = true }) {
  const subs = new Map();          // Gast-ID -> { link, handlers }
  const peerFns = new Set();
  let closed = false;
  transport.on(m => {
    if (!m || closed) return;
    const sub = subs.get(m.from);
    if (sub) { sub.handlers.forEach(h => h(m)); return; }
    if (m.k !== 'hello' || m.role !== 'guest') return;
    if (subs.size >= max) return transport.send({ k: 'busy', to: m.from, from: 'hub' });
    const handlers = new Set();
    const vt = { ready: Promise.resolve(), send: o => transport.send(o), on: fn => handlers.add(fn), close() {} };
    const link = createLink({ transport: vt, role: 'host', name, useP2P, peerId: m.from, peerNm: m.name });
    const entry = { link, handlers, id: m.from };
    subs.set(m.from, entry);
    link.onStatus(st => { if (st === 'getrennt') setTimeout(() => subs.delete(m.from), 500); });
    peerFns.forEach(f => f(link, m.from));
  });
  return {
    ready: transport.ready,
    onPeer(fn) { peerFns.add(fn); return () => peerFns.delete(fn); },
    get links() { return [...subs.values()].map(s => s.link); },
    drop(id) { const s = subs.get(id); if (s) { s.link.close(); subs.delete(id); } },
    close() { closed = true; for (const s of subs.values()) s.link.close(); subs.clear(); setTimeout(() => transport.close(), 300); },
  };
}

// ---------- Liste offener Matches (Presence im Lobby-Kanal) ----------
export function lobbyList(sb, onList) {
  const ch = sb.channel('bnd-lobby', { config: { presence: { key: rid() } } });
  const sync = () => {
    const all = Object.values(ch.presenceState()).flat().filter(x => x.code && Date.now() - x.t < 30 * 60 * 1000);
    onList(all.sort((a, b) => b.t - a.t));
  };
  ch.on('presence', { event: 'sync' }, sync);
  ch.subscribe();
  return {
    announce(info) { return ch.track({ ...info, t: Date.now() }); },
    hide() { return ch.untrack(); },
    close() { sb.removeChannel(ch); },
  };
}

export const newCode = () => Array.from({ length: 5 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 32)]).join('');
