// Einführung ohne Text: ein weißes Dreieck zeigt auf das, was gerade dran ist.
// Fortschritt steht in sim.tutorial.
import { h, show, setClass } from './dom.js';

// Zeigt von oben auf ein Element, mit below von unten (dann bleibt die Schrift darüber lesbar)
const at = (el, below = false) => {
    if (!el || el.disabled) return null;
    const r = el.getBoundingClientRect();
    return r.width ? { x: r.left + r.width / 2, y: below ? r.bottom - 6 : r.top + 4, below } : null;
};
const inPopup = (open, name) => open.name === name && at(open.card.querySelector('.price.can'), true);

export function createGuide(root, ctx) {
    const el = h('div.pointer', { hidden: true }, h('i'));
    el.setAttribute('aria-hidden', 'true');
    root.append(el);

    // done(sim): Schritt erledigt. at(sim, offenes Fenster): Ziel oder null
    const steps = [
        {   // erstes Beet ausbauen
            done: (s) => s.levels[0] >= 4 || s.shop > 0 || s.loop > 0,
            at: (s, open) => (open || !s.canLevel(0) ? null : ctx.card.index === 0 ? at(ctx.card.buy, true) : ctx.view.anchor(0)),
        },
        {   // erste Verbesserung
            done: (s) => s.bought.length > 0 || s.shop > 0 || s.loop > 0,
            at: (s, open) => {
                if (!s.openUpgrades().some((u) => u.cost <= s.money)) return null;
                return open ? inPopup(open, 'upgrades') : at(ctx.hud.upgrades);
            },
        },
        {   // neues Personal auspacken
            done: (s) => !s.crates.length,
            at: (s, open) => (open ? null : ctx.view.project(s.crates[0].x, s.crates[0].y, 1.1)),
        },
        {   // Umzug
            done: (s) => s.shop > 0 || s.loop > 0,
            at: (s, open) => (!s.canMove() ? null : open ? inPopup(open, 'move') : at(ctx.hud.hammer)),
        },
        {   // Tresor
            done: (s) => Object.keys(s.vault).length > 0 || s.shop > 2 || s.loop > 0,
            at: (s, open) => (!ctx.vaultAffordable() ? null : open ? inPopup(open, 'vault') : at(ctx.hud.vault)),
        },
    ];

    return {
        update() {
            const { sim } = ctx, open = ctx.popups.top;
            while (steps[sim.tutorial]?.done(sim)) sim.tutorial++;
            const p = !ctx.busy() && steps[sim.tutorial]?.at(sim, open);
            show(el, !!p);
            if (!p) return;
            setClass(el, 'below', !!p.below);
            el.style.transform = `translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px)`;
        },
    };
}
