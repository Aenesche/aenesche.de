// Zeiger auf dem Spielfeld und Tastatur
export function bindInput(app, canvas) {
  let p = null;
  const at = e => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };

  canvas.addEventListener('pointerdown', e => {
    app.audio?.unlock?.();
    if (p || e.button) return;
    p = { id: e.pointerId, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, drag: false, t: e.timeStamp, touch: e.pointerType !== 'mouse' };
    try { canvas.setPointerCapture(e.pointerId); } catch { /* egal */ }
  });
  let hover = 0;
  canvas.addEventListener('pointermove', e => {
    if (!p) {
      if (e.pointerType !== 'mouse' || e.timeStamp - hover < 60) return;
      hover = e.timeStamp;
      const c = app.view.pick(...at(e)) ? 'pointer' : '';
      if (canvas.style.cursor !== c) canvas.style.cursor = c;
      return;
    }
    if (e.pointerId !== p.id) return;
    if (!p.drag && Math.hypot(e.clientX - p.sx, e.clientY - p.sy) > (p.touch ? 10 : 5)) p.drag = true;
    if (p.drag) { app.view.pan(e.clientX - p.x, e.clientY - p.y); p.x = e.clientX; p.y = e.clientY; }
  });
  const up = e => {
    if (!p || e.pointerId !== p.id) return;
    const tap = !p.drag && e.type === 'pointerup' && e.timeStamp - p.t < 700;
    p = null;
    if (tap) app.tapWorld(app.view.pick(...at(e)), ...at(e));
  };
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('wheel', e => {
    e.preventDefault();
    const k = e.deltaMode === 1 ? 24 : 1;
    app.view.pan(0, -Math.max(-120, Math.min(120, e.deltaY * k)));
  }, { passive: false });
  canvas.addEventListener('contextmenu', e => e.preventDefault());

  // iOS: kein Zoom durch Kneifen oder Doppeltippen
  for (const ev of ['gesturestart', 'gesturechange', 'dblclick']) document.addEventListener(ev, e => e.preventDefault(), { passive: false });
  document.addEventListener('touchmove', e => { if (e.touches.length > 1) e.preventDefault(); }, { passive: false });

  // Mausklick auf Knöpfe nimmt keinen Fokus, damit die Leertaste beim Beet bleibt
  app.root.addEventListener('mousedown', e => { if (e.target.closest('button') && !e.target.closest('.modal')) e.preventDefault(); });

  const tabs = { u: 'upgrades', z: 'skills', h: 'hats', m: 'move' };
  let space = 0;
  window.addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const t = e.target;
    if (t.matches?.('textarea, input:not([type=range])') && e.key !== 'Escape') return;
    app.audio?.unlock?.();
    if (e.key === 'Escape') { app.escape(); return; }
    if (app.blocked) return;
    const k = e.key.toLowerCase();
    if (e.key === ' ') {
      if (t.closest?.('button, a, summary, input')) return;
      e.preventDefault();
      const now = performance.now();
      if (e.repeat && now - space < 70) return;
      space = now;
      app.card.purchase(e.repeat);
      return;
    }
    if (e.repeat) return;
    if (tabs[k]) app.togglePanel(tabs[k]);
    else if (k === 'b') app.boost();
    else if (k >= '1' && k <= '6') { const s = app.sim.loc.stations[k - 1]; if (s) app.select(s.id); }
  });
}
