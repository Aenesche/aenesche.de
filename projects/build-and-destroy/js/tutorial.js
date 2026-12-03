// Geführtes Tutorial: eine Aufgabe nach der anderen, abgehakt, sobald sie erledigt ist.
// Läuft im Übungsmodus gegen die Dummy-Basis.
export function createTutorial({ hud, audio, game, pieces, inv, player, combat }) {
  const el = hud.el('tut');
  const ours = p => p.owner !== 'enemy';
  const start = { x: player.state.pos.x, z: player.state.pos.z };
  let woodAt = 0, stoneAt = 0, throwsAt = 0;
  const steps = [
    { t: 'Umschauen und laufen', h: 'Maus = umschauen, WASD = laufen, Leertaste = springen. Lauf ein paar Schritte.',
      ok: () => Math.hypot(player.state.pos.x - start.x, player.state.pos.z - start.z) > 5 },
    { t: 'Kerngebäude setzen', h: 'Taste 1 wählt das Kerngebäude. Im gelb gestrichelten Bereich mit Linksklick setzen. Fällt es, ist das Spiel verloren.',
      ok: () => !!pieces.core('us') },
    { t: 'Shop setzen', h: 'Taste 2 wählt den Shop. Dort kaufst du später Maschinen und Baupläne.',
      ok: () => pieces.list.some(p => ours(p) && p.def.id === 'shop') },
    { t: 'Mauer bauen', h: 'Wähle mit 3-9 oder dem Mausrad eine Mauer und setz sie vor deinen Kern. R dreht, X reißt wieder ab.',
      ok: () => pieces.list.some(p => ours(p) && !p.def.machine && p.def.id !== 'core' && p.def.id !== 'shop') },
    { t: 'Kampf starten', h: 'Enter startet den Kampf. Online geht es los, wenn alle bereit sind. Die Mauer in der Mitte versinkt.',
      ok: () => game.phase === 'battle', done: () => { woodAt = inv.count('wood'); stoneAt = inv.count('stone'); } },
    { t: 'Holz sammeln', h: 'Geh zu einem Baum und halte die linke Maustaste gedrückt. Sammle 3 Holz.',
      ok: () => inv.count('wood') >= woodAt + 3 },
    { t: 'Stein sammeln', h: 'Halte die linke Maustaste an einem Felsen. Sammle 3 Stein.',
      ok: () => inv.count('stone') >= stoneAt + 3 },
    { t: 'Inventar öffnen', h: 'E öffnet das Inventar. Dort stellst du Waffen, Werkzeug und Maschinen her.',
      ok: () => game.ui === 'inv' },
    { t: 'Shop öffnen', h: 'Schließ das Inventar (E) und drück F, wenn du auf deinen Shop schaust.',
      ok: () => game.ui === 'shop', done: () => { throwsAt = combat.state.throws; } },
    { t: 'Stein werfen', h: 'Nimm Steine in die Hand (Taste 1-5), halte die linke Maustaste zum Ausholen und lass los. Ziel: die Dummy-Basis gegenüber.',
      ok: () => combat.state.throws > throwsAt },
  ];
  let i = 0, doneT = 0;
  el.hidden = false;
  function render() {
    el.replaceChildren();
    const head = document.createElement('div'); head.className = 'tut-h'; head.textContent = `Tutorial ${Math.min(i + 1, steps.length)}/${steps.length}`;
    el.append(head);
    if (i >= steps.length) {
      const p = document.createElement('p'); p.className = 'tut-t'; p.textContent = 'Geschafft! Du kennst die Grundlagen.';
      const q = document.createElement('p'); q.className = 'tut-d'; q.textContent = 'Spiel einfach weiter: Maschinen im Shop kaufen, Waffen herstellen und die Dummy-Basis zerstören. H zeigt alle Tasten. Wenn du fertig bist: Esc > Verlassen.';
      el.append(p, q);
      return;
    }
    const list = document.createElement('ol'); list.className = 'tut-list';
    steps.forEach((s, k) => {
      if (k < i - 2 || k > i) return;
      const li = document.createElement('li'); li.className = k < i ? 'done' : 'cur';
      li.textContent = (k < i ? '✓ ' : '') + s.t;
      list.append(li);
    });
    const d = document.createElement('p'); d.className = 'tut-d'; d.textContent = steps[i].h;
    el.append(list, d);
  }
  render();
  function update(dt) {
    if (i >= steps.length) { doneT += dt; if (doneT > 25) el.hidden = true; return; }
    if (steps[i].ok()) {
      steps[i].done?.();
      i++;
      audio.select();
      hud.toast(i >= steps.length ? 'Tutorial geschafft!' : `✓ ${steps[i - 1].t}`);
      render();
    }
  }
  return { update, get step() { return i; } };
}
