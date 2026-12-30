/* Verbindung zur Arena: per WebSocket zum Server oder zum Worker beim Üben. */
import { Writer, C } from '../shared/proto.js';
import { PROTO_VERSION } from '../shared/const.js';

export class Net {
  /* on: { binary(Uint8Array), json(obj), close(info|null) } */
  constructor(on) { this.on = on; this.bytesIn = 0; this.error = null; this.last = performance.now(); this.w = new Writer(64); }

  /* join: { mode, rules?, room? } */
  online(base, token, join) {
    this.local = false; this.last = performance.now();
    const ws = this.ws = new WebSocket(base.replace(/^http/, 'ws').replace(/\/+$/, '') + '/ws');
    ws.binaryType = 'arraybuffer';
    ws.onopen = () => ws.send(JSON.stringify({ t: 'join', v: PROTO_VERSION, token, ...join }));
    ws.onmessage = (e) => this.recv(typeof e.data === 'string' ? e.data : new Uint8Array(e.data));
    ws.onclose = () => { if (this.ws === ws) { this.ws = null; this.on.close(this.error); } };
  }
  offline(o) {
    this.local = true;
    const w = this.worker = new Worker(new URL('./offline-worker.js?v=5', import.meta.url), { type: 'module' });
    w.onmessage = (e) => this.recv(e.data);
    w.onerror = () => { this.close(); this.on.close({ code: 'local', msg: 'Die Übungsarena konnte nicht starten.' }); };
    w.postMessage({ t: 'start', ...o });
  }
  recv(d) {
    this.bytesIn += d.length; this.last = performance.now();
    if (typeof d !== 'string') { this.on.binary(d); return; }
    const m = JSON.parse(d);
    if (m.t === 'error') { this.error = m; return; }
    this.on.json(m);
  }
  look(l) { if (this.worker) this.worker.postMessage({ t: 'look', look: l }); }
  send(bytes) {
    if (this.worker) this.worker.postMessage(bytes, [bytes.buffer]);
    else if (this.ws && this.ws.readyState === 1) this.ws.send(bytes);
  }
  msg(type, fill) { this.w.o = 0; this.w.u8(type); if (fill) fill(this.w); this.send(this.w.done()); }
  /* So lange kam nichts mehr an, in ms */
  silence() { return this.local ? 0 : performance.now() - this.last; }
  /* Verbindung aufgeben, ohne auf den Abschied der toten Leitung zu warten */
  drop() { this.close(); this.on.close(null); }
  ack(tick) { if (!this.local) this.msg(C.ACK, (w) => w.u32(tick)); }
  ping() { this.msg(C.PING, (w) => w.u32(performance.now() >>> 0)); }
  close() {
    const ws = this.ws; this.ws = null;
    if (ws) { ws.onclose = null; ws.close(); }
    if (this.worker) { this.worker.terminate(); this.worker = null; }
  }
}
