/* Eine Arena in einem eigenen Thread (und damit auf einem eigenen CPU-Kern). */
import { parentPort, workerData } from 'node:worker_threads';
import { Arena } from '../shared/arena.js';

const STEP = 1000 / 60;
let out = [];

const arena = new Arena({
  ...workerData,
  seed: (Math.random() * 2 ** 32) >>> 0,
  send(id, data, droppable) { out.push(id, data, droppable ? 1 : 0); },
  onStat(s) { parentPort.postMessage({ t: 'stat', s }); },
});

/* Alles, was seit dem letzten Mal anfiel, in einer Nachricht. Puffer werden
   übergeben statt kopiert, die Arena darf sie nach send() nicht mehr anfassen. */
function flush() {
  if (!out.length) return;
  const seen = new Map();
  for (let i = 1; i < out.length; i += 3) {
    const d = out[i];
    if (typeof d === 'string') continue;
    if (!seen.has(d)) seen.set(d, d.byteLength === d.buffer.byteLength ? d : d.slice());
    out[i] = seen.get(d);
  }
  const buffers = new Set([...seen.values()].map((d) => d.buffer));
  parentPort.postMessage({ t: 'out', out }, [...buffers]);
  out = [];
}

parentPort.on('message', (m) => {
  if (m.t === 'in') arena.message(m.id, m.data);
  else if (m.t === 'join') { arena.join(m.id, m.user); flush(); }
  else if (m.t === 'leave') arena.leave(m.id);
  else if (m.t === 'look') arena.look(m.id, m.look);
  else if (m.t === 'json') { arena.broadcastJson(m.obj); flush(); }
});

const times = [];
let next = performance.now(), lastReport = next;
function loop() {
  let now = performance.now();
  if (now - next > 250) next = now; // zu weit hinten: Rückstand aufgeben
  for (let n = 0; now >= next && n < 5; n++) {
    arena.tick();
    const t = performance.now();
    times.push(t - now);
    now = t; next += STEP;
  }
  flush();
  if (now - lastReport >= 1000) {
    const s = times.sort((a, b) => a - b), sum = s.reduce((a, b) => a + b, 0);
    const r = (v) => Math.round((v || 0) * 100) / 100;
    parentPort.postMessage({
      t: 'perf', phase: arena.phase, humans: arena.humans, bots: arena.botCount,
      tickMs: r(sum / s.length), tickMax: r(s[s.length - 1]), tickP99: r(s[Math.floor((s.length - 1) * 0.99)]),
      hz: Math.round(s.length * 1000 / (now - lastReport)),
    });
    times.length = 0; lastReport = now;
  }
  setTimeout(loop, Math.max(0, next - performance.now()));
}
parentPort.postMessage({ t: 'ready' });
loop();
