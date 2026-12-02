// Kleine (i)-Knöpfe: Erklärungen nur auf Wunsch statt überall Text.
// Der offene Zustand bleibt erhalten, auch wenn ein Fenster neu gezeichnet wird.
const opened = new Set();

function make(key, text) {
  const btn = document.createElement('button');
  btn.type = 'button'; btn.className = 'ibtn'; btn.textContent = 'i';
  btn.setAttribute('aria-label', 'Info'); btn.title = text;
  const pop = document.createElement('p');
  pop.className = 'ipop'; pop.textContent = text; pop.hidden = !opened.has(key);
  btn.setAttribute('aria-expanded', String(!pop.hidden));
  btn.addEventListener('click', e => {
    e.stopPropagation();
    pop.hidden = !pop.hidden;
    if (pop.hidden) opened.delete(key); else opened.add(key);
    btn.setAttribute('aria-expanded', String(!pop.hidden));
  });
  return { btn, pop };
}

// Zeile: Hauptknopf + (i) daneben, Erklärung klappt darunter auf
export function infoRow(main, key, text) {
  const row = document.createElement('div');
  row.className = 'irow';
  if (!text) { row.append(main); return row; }
  const { btn, pop } = make(key, text);
  row.append(main, btn, pop);
  return row;
}

// Für Überschriften: (i) zum Anhängen + aufklappender Text
export const infoBtn = make;
