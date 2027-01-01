/* Prüft das Supabase-Login. Supabase wird nur hier gebraucht, einmal beim Beitreten. */
import { createHash } from 'node:crypto';

const URL_ = process.env.SUPABASE_URL || 'https://usihbregbanpfspblrnw.supabase.co';
// Öffentlicher Schlüssel, steht genauso in /js/auth-global.js
const KEY = process.env.SUPABASE_ANON_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InVzaWhicmVnYmFucGZzcGJscm53Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzIxMDkyNzEsImV4cCI6MjA4NzY4NTI3MX0.U_f2brykxMbegtddye-hpy0lcJgtEzl1AB9lQGpd5UY';
const TTL = 5 * 60 * 1000;
const cache = new Map();

export const DEV_AUTH = process.env.DEV_AUTH === '1';
if (DEV_AUTH && process.env.NODE_ENV === 'production') {
  console.error('DEV_AUTH ist nur für Lasttests und in Produktion verboten.');
  process.exit(1);
}

export function cleanName(s) {
  const n = String(s ?? '').normalize('NFC').replace(/[\p{C}\p{Zl}\p{Zp}<>&"'`]/gu, '')
    .replace(/\s+/g, ' ').trim();
  return [...n].slice(0, 24).join('') || 'Spieler';
}

const get = (path, token) => fetch(URL_ + path, {
  headers: { apikey: KEY, Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(6000),
});

/* Rewards aus den anderen Spielen, immer im Namen des Spielers (supabase: rewards_pending, rewards_claim) */
export async function rewards(fn, token, args) {
  if (DEV_AUTH && token.startsWith('dev:')) return [];
  const res = await fetch(`${URL_}/rest/v1/rpc/${fn}`, {
    method: 'POST', headers: { apikey: KEY, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ p_game: 'bruchbude', ...args }), signal: AbortSignal.timeout(6000),
  });
  if (!res.ok) throw new Error('Supabase HTTP ' + res.status);
  const list = await res.json();
  return Array.isArray(list) ? list : [];
}

/* null = Login ungültig. Wirft, wenn Supabase nicht erreichbar ist. */
export async function verify(token) {
  if (typeof token !== 'string' || !token || token.length > 3500) return null;
  if (DEV_AUTH && token.startsWith('dev:')) {
    const name = cleanName(token.slice(4));
    return { uid: 'dev-' + name, name };
  }
  // Nur Zeichen, die in einem JWT vorkommen (landet in einem Header)
  if (!/^[\w-]+\.[\w-]+\.[\w-]+$/.test(token)) return null;
  const key = createHash('sha256').update(token).digest('base64');
  const hit = cache.get(key), now = Date.now();
  if (hit && hit.until > now) return hit.user;

  const res = await get('/auth/v1/user', token);
  if (res.status >= 400 && res.status < 500 && res.status !== 429) return null;
  if (!res.ok) throw new Error('Supabase HTTP ' + res.status);
  const uid = (await res.json()).id;
  if (!uid) return null;
  let name = 'Spieler';
  try {
    const p = await get(`/rest/v1/profiles?id=eq.${encodeURIComponent(uid)}&select=username`, token);
    if (p.ok) name = cleanName((await p.json())[0]?.username);
  } catch { /* ohne Alias geht es auch */ }
  const user = { uid, name };
  for (const [k, v] of cache) if (v.until <= now) cache.delete(k);
  if (cache.size < 5000) cache.set(key, { user, until: now + TTL });
  return user;
}
