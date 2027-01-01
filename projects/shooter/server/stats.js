/* Ewige Bestenliste: im RAM, gesichert als JSON im Datenordner. */
import { readFileSync, writeFileSync, renameSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

export class Stats {
  constructor(dir) {
    this.dir = dir;
    this.file = join(dir, 'stats.json');
    this.users = new Map();
    this.timer = null;
    let raw = null;
    try { raw = readFileSync(this.file, 'utf8'); } catch (e) {
      if (e.code !== 'ENOENT') console.error('Bestenliste nicht lesbar:', e.message);
    }
    if (raw) {
      try {
        for (const [uid, u] of Object.entries(JSON.parse(raw))) this.users.set(uid, u);
      } catch {
        // Kaputte Datei aufheben statt überschreiben
        const keep = `${this.file}.kaputt-${Date.now()}`;
        console.error('Bestenliste beschädigt, gesichert als', keep);
        try { renameSync(this.file, keep); } catch { /* egal */ }
      }
    }
  }

  add({ uid, name, k = 0, h = 0, d = 0, s = 0 }) {
    if (!uid) return;
    const u = this.users.get(uid) || { name, k: 0, d: 0, w: 0 };
    u.name = name; u.k += k; u.h = (u.h || 0) + h; u.d += d; u.w += s;
    this.users.set(uid, u);
    if (!this.timer) this.timer = setTimeout(() => this.save(), 10000).unref();
  }

  /* Für die Rewards in anderen Spielen */
  of(uid) { const u = this.users.get(uid); return { kills: u?.k || 0, heads: u?.h || 0 }; }

  top(n = 20) {
    return [...this.users.values()].sort((a, b) => b.k - a.k || a.d - b.d).slice(0, n)
      .map(({ name, k, d }) => ({ name, k, d }));
  }

  save() {
    clearTimeout(this.timer); this.timer = null;
    try {
      mkdirSync(this.dir, { recursive: true });
      const tmp = this.file + '.tmp';
      writeFileSync(tmp, JSON.stringify(Object.fromEntries(this.users)));
      renameSync(tmp, this.file);
    } catch (e) { console.error('Bestenliste nicht gespeichert:', e.message); }
  }
}
