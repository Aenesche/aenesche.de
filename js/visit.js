/* ============================================================
   aenesche.de - Besuchszähler für "Beliebteste" auf der Projektseite

   Einbinden im <head> der index.html eines Projekts:
   <script src="/js/visit.js" defer></script>

   Zählt einen Punkt, sobald die Seite 3 Sekunden offen ist (mit
   data-now sofort, z. B. für Auswahlseiten). Neu laden zählt erst
   nach 30 Minuten wieder. Gespeichert werden nur Tagessummen je
   Projekt (Supabase: project_visits), keine Daten über Personen.
   ============================================================ */
(function () {
  if (!/(^|\.)aenesche\.de$/.test(location.hostname)) return; // lokal nicht zählen

  const RPC = 'https://usihbregbanpfspblrnw.supabase.co/rest/v1/rpc/project_visit';
  const KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InVzaWhicmVnYmFucGZzcGJscm53Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzIxMDkyNzEsImV4cCI6MjA4NzY4NTI3MX0.U_f2brykxMbegtddye-hpy0lcJgtEzl1AB9lQGpd5UY';
  const PAUSE = 30 * 60 * 1000;
  const now = document.currentScript.hasAttribute('data-now');
  // "/projects/flip7/index.html" und "/projects/flip7/" -> "/projects/flip7"
  const project = location.pathname.replace(/index\.html$/, '').replace(/\/+$/, '');
  const mark = 'ae.visit.' + project;

  function count() {
    try {
      if (Date.now() - Number(localStorage.getItem(mark) || 0) < PAUSE) return;
      localStorage.setItem(mark, Date.now());
    } catch (e) { /* ohne localStorage zählt jeder Aufruf */ }
    fetch(RPC, {
      method: 'POST',
      keepalive: true,
      headers: { apikey: KEY, Authorization: 'Bearer ' + KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_project: project }),
    }).catch(() => {});
  }

  if (now) count();
  else setTimeout(count, 3000);
})();
