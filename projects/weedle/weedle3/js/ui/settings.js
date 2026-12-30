// Einstellungen, Einnahmen während der Pause und die Frage nach dem richtigen Spielstand.
import { SHOPS, OFFLINE } from '../data.js';
import { LOGIN_URL } from '../cloud.js';
import { fmt, fmtTime } from '../format.js';
import { h, setText, show } from './dom.js';

export function openSettings(ctx) {
    const { settings, audio, cloud } = ctx;
    const toggle = (key, label) => {
        const b = h('button.switch', { onclick: () => {
            settings[key] = !settings[key];
            settings.save();
            audio.apply();
            audio.play('click');
            sync();
        } }, h('span', label), h('i'));
        b.setAttribute('role', 'switch');
        const sync = () => b.setAttribute('aria-checked', String(settings[key]));
        sync();
        return b;
    };
    const status = h('small'), login = h('a.btn.sm', { href: LOGIN_URL }, 'Anmelden');
    const cloudRow = h('div.line', h('div.text', h('b', 'Cloud-Spielstand'), status), login);
    const body = h('div.scroll.options',
        toggle('music', 'Musik'), toggle('sfx', 'Töne'), cloudRow,
        h('div.actions', h('a.btn.plain', { href: '../' }, 'Weedle-Auswahl'), h('button.btn.plain.danger', { onclick: () => confirmReset(ctx) }, 'Neu anfangen')));
    const TEXT = {
        load: () => 'Verbindung wird geprüft',
        out: () => 'Melde dich an, um auf allen Geräten weiterzuspielen.',
        ok: () => `Gespeichert für ${cloud.email}`,
        error: () => (cloud.email ? 'Gerade nicht erreichbar. Dein Stand liegt auf diesem Gerät.' : 'Gerade nicht erreichbar.'),
    };
    return ctx.popups.open({
        name: 'settings', title: 'Einstellungen', body,
        update() { setText(status, (TEXT[cloud.status] || TEXT.load)()); show(login, cloud.status === 'out'); },
    });
}

function confirmReset(ctx) {
    const popup = ctx.popups.open({
        name: 'reset', title: 'Neu anfangen?',
        body: h('div.plainbody', h('p', 'Dein ganzer Fortschritt wird gelöscht. Das lässt sich nicht rückgängig machen.'),
            h('div.actions', h('button.btn.plain', { onclick: () => popup.close() }, 'Abbrechen'),
                h('button.btn.red', { onclick: () => { ctx.popups.closeAll(); ctx.onReset(); } }, 'Alles löschen'))),
    });
}

export function openOffline(ctx) {
    const { sim } = ctx, { seconds, money } = sim.offline;
    sim.offline = null;
    const full = seconds >= (OFFLINE.hours + (sim.vault.lamp || 0)) * 3600 - 1;
    const popup = ctx.popups.open({
        name: 'offline', title: 'Während du weg warst',
        body: h('div.plainbody.offline', h('p', `Dein Team war ${fmtTime(seconds)} fleißig.`),
            h('div.haulmoney', ctx.img('coin'), h('b', `+${fmt(money)}`)),
            full && sim.has('vault') && h('p.hint', 'Mit der Nachtlampe im Tresor läuft es länger ohne dich.'),
            h('button.btn.wide', { onclick: () => { ctx.audio.play('cash'); popup.close(true); } }, 'Einsammeln')),
    });
}

export function askCloud(ctx, cloudSave, localSave, updatedAt) {
    return new Promise((resolve) => {
        let answer = null;
        const card = (save, title, when, value) => h('button.version', { onclick: () => { answer = value; popup.close(true); } },
            h('b', title), h('span', SHOPS[save.shop]?.name || 'Laden', save.loop ? ` (Runde ${save.loop + 1})` : ''),
            h('span', `${fmtTime(save.stats?.playTime)} gespielt`), h('small', when));
        const date = new Date(updatedAt);
        const when = Number.isNaN(+date) ? '' : date.toLocaleString('de-DE', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
        const popup = ctx.popups.open({
            name: 'cloud', title: 'Welcher Spielstand?', onClose: () => resolve(answer),
            body: h('div.plainbody', h('p', 'Du hast auf einem anderen Gerät weitergespielt. Womit geht es weiter?'),
                h('div.versions', card(cloudSave, 'Cloud', when, 'cloud'), card(localSave, 'Dieses Gerät', 'jetzt', 'local'))),
        });
    });
}
