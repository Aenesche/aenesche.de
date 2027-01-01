// Rewards aus und für die anderen Spiele. Logik und Texte liegen in /js/rewards.js.
import { SHOPS } from '../data.js';
import { h } from './dom.js';

const CLAIM_EVERY = 300;        // Sekunden
const pic = (body) => { const el = h('span.pic'); el.innerHTML = `<svg viewBox="0 0 48 48" aria-hidden="true">${body}</svg>`; return el; };
const ART = {
    pixels: '<rect x="5" y="5" width="18" height="18" rx="3" fill="#ef4a4a"/><rect x="25" y="5" width="18" height="18" rx="3" fill="#ffc02e"/><rect x="5" y="25" width="18" height="18" rx="3" fill="#3b8de0"/><rect x="25" y="25" width="18" height="18" rx="3" fill="#35b34a"/>',
    box: '<path d="M16 15V9h16v6h-4v-2h-8v2z" fill="#8d949c"/><rect x="4" y="15" width="40" height="10" rx="2.500" fill="#ef4a4a"/><path d="M6 24h36v15a3 3 0 0 1-3 3H9a3 3 0 0 1-3-3z" fill="#c93636"/><rect x="11" y="21" width="6" height="7" rx="1.500" fill="#fff"/><rect x="31" y="21" width="6" height="7" rx="1.500" fill="#fff"/>',
    part: '<path d="M10 11l28 26M38 11L10 37" stroke="#8f9398" stroke-width="4" stroke-linecap="round"/><g fill="#17b8b0"><ellipse cx="10" cy="10" rx="9" ry="3.200"/><ellipse cx="38" cy="10" rx="9" ry="3.200"/><ellipse cx="10" cy="36" rx="9" ry="3.200"/><ellipse cx="38" cy="36" rx="9" ry="3.200"/></g><rect x="16" y="16" width="16" height="16" rx="5" fill="#20242c"/><circle cx="24" cy="24" r="4" fill="#ffc02e"/>',
};

export function createGifts(ctx) {
    const queue = [];
    let rewards = null, user = '', timer = 0, busy = false;
    import('/js/rewards.js').then(() => { rewards = window.aeRewards.create('weedle3', () => window.aeAuth.client); }).catch((e) => console.warn(e));

    const progress = () => ({ shops: ctx.sim.loop * SHOPS.length + ctx.sim.shop });

    function open({ list, earned }) {
        const { what, why, from, to, intro } = window.aeRewards.text;
        const row = (r) => h('div.row', h('div.pics', r.kind === 'gems' ? ctx.img('gem') : pic(ART[r.kind])),
            h('div.text', h('b', what(r)), h('small', earned ? `Wartet in ${to(r).name}` : `${from(r).name}: ${why(r)}`)),
            earned && h('a.btn.sm', { href: to(r).url, ariaLabel: `Zu ${to(r).name}`, onclick: () => ctx.onSave() }, 'Hin'));
        const popup = ctx.popups.open({
            name: 'gift', title: earned ? 'Überraschung!' : 'Post für dich',
            body: h('div.scroll', h('div.list', h('p.hint', earned ? intro(list) : 'Ein Geschenk aus einem anderen Spiel.'), ...list.map(row),
                h('button.btn.wide', { onclick: () => popup.close(true) }, earned ? 'Weiter' : 'Danke'))),
        });
        ctx.audio.play(earned ? 'unlock' : 'cash');
    }

    async function check() {
        busy = true;
        const list = await rewards.check(progress());
        if (list.length) queue.push({ list, earned: true });
        busy = false;
    }
    async function claim() {
        busy = true;
        timer = CLAIM_EVERY;
        const list = await rewards.claim();
        const gems = list.reduce((n, r) => n + (r.kind === 'gems' ? r.amount : 0), 0);
        if (gems) {
            ctx.sim.gems += gems;
            ctx.hud.gemPop();
            ctx.onSave();
            queue.push({ list, earned: false });
        }
        busy = false;
    }

    return {
        update(dt) {
            if (!rewards) return;
            const { cloud } = ctx;
            if (cloud.status !== 'ok') { if (cloud.status === 'out') user = ''; }
            else {
                // Anderes Konto: dessen Ziele neu holen
                if (user !== cloud.email) { user = cloud.email; rewards.reset(); timer = 0; }
                timer -= dt;
                if (!busy) { if (rewards.due(progress())) check(); else if (timer <= 0) claim(); }
            }
            if (queue.length && !ctx.popups.top && !ctx.busy()) open(queue.shift());
        },
    };
}
