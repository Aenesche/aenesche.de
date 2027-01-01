// Cloud-Save über den globalen aenesche.de-Login (js/auth-global.js).
// Das Spiel läuft immer lokal, die Cloud ist die Kopie für andere Geräte.
//
// Jede Zeile in weedle3_saves hat eine revision, die der Server hochzählt.
// Geschrieben wird nur, wenn die zuletzt gesehene revision noch stimmt.
// Stimmt sie nicht, hat ein anderes Gerät weitergespielt.

import { SAVE_VERSION } from './data.js';

const SDK = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2';
const AUTH = '/js/auth-global.js';
const LINK_KEY = 'weedle3.cloud';       // {user, rev, play} vom letzten Abgleich
const BACKUP_KEY = 'weedle3.backup';    // letzter ersetzter Stand, zur Sicherheit
const PUSH_EVERY = 30;                  // Sekunden
const SMALL_LOSS = 60;                  // so viel ungesicherte Spielzeit fragt nicht nach
const TIMEOUT = 10000;

export const LOGIN_URL = '/projects/index.html?login=1&redirect=' + encodeURIComponent('/projects/weedle/weedle3/');

const playTime = (save) => save?.stats?.playTime || 0;
const isFresh = (save) => !save || (!save.shop && !save.loop && (save.stats?.served || 0) < 5);

function loadScript(src) {
    return new Promise((resolve, reject) => {
        const s = document.createElement('script');
        s.src = src;
        s.dataset.optional = '';        // Fehler hier dürfen den Spielstart nicht stoppen
        s.onload = resolve;
        s.onerror = () => reject(new Error(src));
        document.head.append(s);
    });
}

// Liegt im Browser schon ein Login? Dann lohnt es sich, beim Start kurz zu warten.
export function hasLogin() {
    try { return Object.keys(localStorage).some((k) => /^sb-.+-auth-token/.test(k)); } catch { return false; }
}

// getSave() -> aktueller Stand, applySave(save|null) ersetzt ihn,
// ask(cloudStand, lokalerStand, zeit) -> Promise<'cloud'|'local'|null>
export function createCloud({ getSave, applySave, ask }) {
    let session = null;
    let link = null;
    let synced = false;     // in dieser Sitzung schon abgeglichen
    let busy = false;
    let timer = 0;
    const cloud = { status: 'load', email: '', savedAt: 0 };   // load | out | ok | error

    try { link = JSON.parse(localStorage.getItem(LINK_KEY)); } catch { /* egal */ }

    function setLink(rev, save) {
        link = { user: session.user.id, rev, play: playTime(save) };
        try { localStorage.setItem(LINK_KEY, JSON.stringify(link)); } catch { /* privat */ }
        cloud.status = 'ok';
        cloud.savedAt = Date.now();
    }

    async function request(method, query, body) {
        const { supabaseUrl, supabaseKey } = window.aeAuth.client;
        const stop = new AbortController();
        const t = setTimeout(() => stop.abort(), TIMEOUT);
        try {
            const res = await fetch(`${supabaseUrl}/rest/v1/weedle3_saves?${query}`, {
                method,
                signal: stop.signal,
                keepalive: method !== 'GET',        // überlebt das Schließen der Seite
                headers: {
                    apikey: supabaseKey,
                    Authorization: `Bearer ${session.access_token}`,
                    'Content-Type': 'application/json',
                    Prefer: 'return=representation',
                },
                body: body && JSON.stringify(body),
            });
            if (!res.ok) throw new Error(`Cloud-Save: ${res.status}`);
            return await res.json();
        } finally { clearTimeout(t); }
    }

    // Gibt false zurück, wenn ein anderes Gerät schneller war
    async function write(rev) {
        const save = getSave();
        const rows = rev === null
            ? await request('POST', 'select=revision', { save_data: save })
            : await request('PATCH', `user_id=eq.${session.user.id}&revision=eq.${rev}&select=revision`, { save_data: save });
        if (!rows.length) return false;
        setLink(rows[0].revision, save);
        return true;
    }

    function take(row) {
        try { localStorage.setItem(BACKUP_KEY, JSON.stringify(getSave())); } catch { /* voll */ }
        applySave(row ? row.save_data : null);
        if (row) setLink(row.revision, row.save_data);
    }

    async function reconcile(live) {
        const user = session.user.id;
        const [row] = await request('GET', `user_id=eq.${user}&select=save_data,revision,updated_at`);
        if (session?.user.id !== user) return;
        if (row && row.save_data.v > SAVE_VERSION) throw new Error('Cloud-Stand stammt aus einer neueren Version, bitte Seite neu laden');
        const local = getSave();
        const mine = link?.user === user;

        if (link && !mine) {
            // Lokaler Stand gehört einem anderen Konto: nicht vermischen
            take(row);
            if (!row) await write(null);
        } else if (!row) {
            await write(null);
        } else if (mine && row.revision === link.rev) {
            await write(row.revision);
        } else if (isFresh(local) || (!live && mine && playTime(local) - link.play < SMALL_LOSS)) {
            take(row);
        } else if (isFresh(row.save_data)) {
            await write(row.revision);
        } else {
            const choice = await ask(row.save_data, local, row.updated_at);
            if (choice === 'cloud') take(row);
            else if (choice === 'local') await write(row.revision);
            else { synced = false; return; }
        }
        synced = true;
    }

    async function guarded(job) {
        if (busy || !session) return;
        busy = true;
        timer = 0;
        try { await job(); } catch (e) { cloud.status = 'error'; console.warn(e); }
        busy = false;
    }

    // Abgleich beim Start, nach dem Login und bei der Rückkehr zum Tab
    cloud.sync = () => guarded(() => reconcile(false));

    cloud.push = () => guarded(async () => {
        if (!synced) return reconcile(false);
        if (!await write(link.rev)) await reconcile(true);
    });

    cloud.tick = (dt) => { timer += dt; if (timer > PUSH_EVERY) cloud.push(); };

    function setSession(next) {
        const changed = next?.user.id !== session?.user.id;
        session = next;
        cloud.email = next?.user.email || '';
        if (!next) { cloud.status = 'out'; synced = false; return null; }
        if (!changed) return null;
        synced = false;
        return cloud.sync();
    }

    // Ruft eine Funktion in der Datenbank auf, null ohne Login oder Verbindung
    cloud.call = async (name, args) => {
        if (!session) return null;
        try {
            const { data, error } = await window.aeAuth.client.rpc(name, args).abortSignal(AbortSignal.timeout(TIMEOUT));
            if (error) throw error;
            return data;
        } catch (e) { console.warn(e); return null; }
    };

    cloud.start = async () => {
        try {
            if (!window.supabase) await loadScript(SDK);
            if (!window.aeAuth) await loadScript(AUTH);
            const first = await window.aeAuth.getSession();
            // Außerhalb des Auth-Callbacks arbeiten, sonst blockiert supabase-js
            window.aeAuth.onChange((s) => setTimeout(() => setSession(s), 0));
            await setSession(first);
        } catch (e) {
            cloud.status = 'error';
            console.warn(e);
        }
    };

    return cloud;
}
