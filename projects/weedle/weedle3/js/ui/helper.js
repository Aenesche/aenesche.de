// Figuren anderer Spieler einladen und Edelsteine abholen, wenn man selbst eingeladen wurde.
import { HELPER, NEIGHBOURS, ITEM, SLOTS, STATS, MAX_ITEM_LEVEL, itemStat } from '../data.js';
import { LOGIN_URL } from '../cloud.js';
import { h, setText, show, clock, nope } from './dom.js';

const CHECK_EVERY = 300;        // Sekunden
const SHOWN = 4;                // Auswahl je Fenster
const hash = (s) => [...s].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 999983, 7);

const wornIds = (worn) => Object.fromEntries(Object.entries(worn || {}).filter(([slot, o]) => Object.hasOwn(ITEM, o?.id) && ITEM[o.id].slot === slot).map(([slot, o]) => [slot, o.id]));

// Was die Teile zusammen bringen, ohne die Team-Werte, die bei Helfern nicht gelten
function perks(worn) {
    const sum = {};
    for (const s of Object.keys(SLOTS)) {
        const o = worn?.[s], it = o && Object.hasOwn(ITEM, o.id) && ITEM[o.id];
        if (it && it.stat !== 'team') sum[it.stat] = (sum[it.stat] || 0) + itemStat(it, Math.min(MAX_ITEM_LEVEL, Number(o.level) || 0));
    }
    return Object.entries(sum).map(([stat, value]) => STATS[stat](value));
}

export function openHelper(ctx) {
    const list = h('div.list'), about = h('div.helperabout'), status = h('span'), state = h('div.helperstate', about, status), note = h('p.hint');
    let shown = null;
    const login = h('a.btn.sm', { href: LOGIN_URL }, 'Anmelden');
    const mail = h('button.btn.wide', { onclick: () => { ctx.audio.play('click'); openInbox(ctx); } });

    const row = (who) => {
        const text = perks(who.worn);
        const btn = h('button.btn.sm', { onclick: () => {
            if (ctx.sim.helperWait() > 0) { ctx.audio.play('error'); nope(btn); return; }
            // Bei echten Spielern zählt die Einladung auf dem Server, geholfen wird auch ohne Verbindung
            if (who.id) ctx.cloud.call('weedle3_invite', { p_helper: who.id });
            if (ctx.sim.invite(who)) popup.close(true);
        } }, 'Einladen');
        return h('div.row', h('div.pics.face', h('img', { src: ctx.view.portrait(wornIds(who.worn), who.look) })),
            h('div.text', h('b', who.name), h('small', text.length ? text.join(', ') : 'Hilft ohne Extras')), btn);
    };
    const fill = (players) => list.replaceChildren(...[...players.map((p) => ({ ...p, name: String(p.name), look: hash(String(p.id)) })), ...NEIGHBOURS].slice(0, SHOWN).map(row));

    const popup = ctx.popups.open({
        name: 'helper', title: 'Helfer einladen', body: h('div.scroll', h('div.list', mail, state, list, note, login)),
        update() {
            const { sim, cloud, inbox } = ctx, left = sim.helperLeft(), wait = sim.helperWait();
            show(list, !wait); show(state, wait > 0);
            if (left > 0 && shown !== sim.helper) {
                shown = sim.helper;
                const bonus = perks(shown.worn);
                about.replaceChildren(h('img', { src: ctx.view.portrait(wornIds(shown.worn), shown.look) }), h('b', shown.name), h('small', bonus.length ? bonus.join(', ') : 'Hilft ohne Extras'));
            }
            show(about, left > 0);
            setText(status, left > 0 ? `Hilft noch ${clock(left)}` : `Nächster Helfer in ${clock(wait)}`);
            show(mail, inbox.invites.length > 0);
            setText(mail, `${inbox.invites.length === 1 ? 'Eine Einladung' : `${inbox.invites.length} Einladungen`} für dich`);
            const out = cloud.status === 'out';
            show(login, out);
            setText(note, `Helfer bleiben ${HELPER.time / 60} Minuten, danach ist ${HELPER.rest / 60} Minuten Pause. ${out ? 'Mit Anmeldung' : 'Lädt dich jemand ein,'} bekommst du ${HELPER.gems} Edelsteine${out ? ', wenn dich jemand einlädt' : ''}.`);
        },
    });
    fill([]);
    ctx.cloud.call('weedle3_helpers').then((players) => { if (Array.isArray(players) && players.length) fill(players); });
    ctx.inbox.check();
    return popup;
}

// Wer hat mich eingeladen? Meldet sich einmal von selbst und danach als Hinweis am Knopf
export function createInbox(ctx) {
    let timer = 0, busy = false, greeted = false, user = '';
    const inbox = {
        invites: [], today: 0,
        open: () => (inbox.today < HELPER.daily ? inbox.invites.length : 0),
        async check() {
            if (busy) return;
            busy = true;
            timer = CHECK_EVERY;
            const data = await ctx.cloud.call('weedle3_inbox');
            if (data && Array.isArray(data.invites)) { inbox.invites = data.invites; inbox.today = Number(data.today) || 0; }
            busy = false;
        },
        async claim(id) {
            if (!await ctx.cloud.call('weedle3_claim', { p_id: id })) { await inbox.check(); return false; }
            inbox.invites = inbox.invites.filter((i) => i.id !== id);
            inbox.today++;
            ctx.sim.gems += HELPER.gems;
            ctx.hud.gemPop();
            ctx.onSave();
            return true;
        },
        update(dt) {
            if (ctx.cloud.status !== 'ok') { if (ctx.cloud.status === 'out') { inbox.invites = []; user = ''; } return; }
            if (user !== ctx.cloud.email) { user = ctx.cloud.email; inbox.invites = []; greeted = false; timer = 0; }
            if ((timer -= dt) <= 0) inbox.check();
            if (!greeted && inbox.open() && !ctx.popups.top && !ctx.busy()) { greeted = true; openInbox(ctx); }
        },
    };
    return inbox;
}

function openInbox(ctx) {
    const { inbox } = ctx, list = h('div.list'), daily = h('b.daily');
    let shown = null;
    const row = (invite) => {
        const btn = h('button.btn.sm', { onclick: async () => {
            btn.disabled = true;
            if (await inbox.claim(invite.id)) ctx.audio.play('cash'); else { ctx.audio.play('error'); nope(btn); btn.disabled = false; }
        } }, 'Abholen');
        return h('div.row', h('div.text', h('b', String(invite.name)), h('small', 'hat dich eingeladen')), h('b.cost', ctx.img('gem'), `+${HELPER.gems}`), btn);
    };
    return ctx.popups.open({
        name: 'inbox', title: 'Du warst Helfer!', body: h('div.scroll', list, daily),
        update() {
            if (shown !== inbox.invites) {
                shown = inbox.invites;
                list.replaceChildren(...(shown.length ? shown.map(row) : [h('p.empty', 'Alles abgeholt.')]));
            }
            if (inbox.today >= HELPER.daily) for (const b of list.querySelectorAll('button')) b.disabled = true;
            setText(daily, inbox.today >= HELPER.daily ? 'Für heute ist Schluss, morgen geht es weiter.' : `Heute abgeholt: ${inbox.today} von ${HELPER.daily}`);
        },
    });
}
