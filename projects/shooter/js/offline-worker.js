/* "Allein üben": dieselbe Arena wie auf dem Server, nur im Browser. */
import { Arena } from '../shared/arena.js';

let arena = null, next = 0, sum = 0, max = 0, n = 0, all = [];
const MS = 1000 / 60;

onmessage = (ev) => {
  const m = ev.data;
  if (m.t === 'start') {
    arena = new Arena({
      mode: m.mode, rules: m.rules, offline: true, seed: (Math.random() * 1e9) | 0, bots: m.bots ?? 60, maxBots: 150,
      send: (_id, d) => { if (typeof d === 'string') postMessage(d); else postMessage(d, [d.buffer]); },
    });
    arena.join(1, { uid: 'local', name: m.name, look: m.look });
    next = performance.now(); loop();
    setInterval(() => {
      all.sort((a, b) => a - b);
      arena.broadcastJson({ t: 'stats', tickMs: n ? sum / n : 0, tickP99: all[(all.length * 0.99) | 0] || 0, tickMax: max, hz: n * 2, humans: 1, bots: arena.botCount });
      sum = max = n = 0; all = [];
    }, 500);
  } else if (m.t === 'look') { if (arena) arena.look(1, m.look); }
  else if (arena) arena.message(1, m);
};

function loop() {
  const now = performance.now();
  if (now - next > 250) next = now;
  let k = 0;
  while (now >= next && k++ < 5) {
    const t = performance.now();
    arena.tick();
    const d = performance.now() - t;
    sum += d; n++; all.push(d); if (d > max) max = d;
    next += MS;
  }
  setTimeout(loop, Math.max(0, next - performance.now()));
}
