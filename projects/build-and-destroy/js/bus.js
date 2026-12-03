// Nachrichten zwischen allen Spielern eines Matches. Stern über den Host:
// Gäste schicken alles an den Host, der Host verteilt weiter. Jede Nachricht trägt _f (Absender-Nummer).
// send(msg, { to, team, fast }): to = nur an diesen Spieler, team = nur an dieses Team, fast = darf verloren gehen.
export function createBus({ me, roster, hostLinks = null, link = null }) {
  const isHost = !!hostLinks;               // hostLinks: Map pid -> Verbindung zum Gast
  const handlers = new Set();
  const teamOf = pid => roster.find(p => p.pid === pid)?.team;
  const wants = (pid, env) => (env._to == null || env._to === pid) && (env._tm == null || teamOf(pid) === env._tm);
  const deliver = env => { if (wants(me, env)) handlers.forEach(h => h(env)); };

  function out(env, fast, except = null) {
    if (isHost) {
      for (const [pid, l] of hostLinks) if (pid !== except && wants(pid, env)) l.send(env, fast);
    } else link.send(env, fast);
  }
  function send(msg, { to = null, team = null, fast = false } = {}) {
    const env = { ...msg, _f: me };
    if (to != null) env._to = to;
    if (team != null) env._tm = team;
    if (to === me) return deliver(env);
    out(env, fast);
  }
  // Eingehend
  if (isHost) {
    for (const [pid, l] of hostLinks) l.on(m => {
      if (m.t === '_ping') return;
      const env = { ...m, _f: pid };               // Absender kommt von der Verbindung, nicht aus der Nachricht
      deliver(env);
      if (env._to !== me) out(env, env.t === 'pl', pid);   // an die anderen Gäste weiterreichen
    });
  } else link.on(m => { if (m.t !== '_ping') deliver(m); });

  return {
    me, roster, isHost, teamOf,
    send,
    on(fn) { handlers.add(fn); return () => handlers.delete(fn); },
    // Verbindungsstatus: Host bekommt pid des Gasts, der weg ist; Gast bekommt -1, wenn der Host weg ist
    onLost(fn) {
      if (isHost) for (const [pid, l] of hostLinks) l.onStatus(s => { if (s === 'getrennt') fn(pid); });
      else link.onStatus(s => { if (s === 'getrennt') fn(-1); });
    },
    get fastOk() { return isHost ? [...hostLinks.values()].every(l => l.mode === 'p2p') : link.mode === 'p2p'; },
    close() { if (isHost) for (const l of hostLinks.values()) l.close(); else link.close(); },
  };
}
