// Weiße Fenster mit rotem X, stapelbar.
import { h, animate, SPRING } from './dom.js';
import { icon } from './icons.js';

export function createPopups(root, ctx) {
    const stack = [];
    const hud = () => root.querySelector('.hud');

    function open({ name, title, cls = '', body, side = null, update = null, onClose = null, locked = false }) {
        const closeBtn = locked ? null : h('button.close', { ariaLabel: 'Schließen', onclick: () => close() }, icon('close'));
        const card = h('div.card', { tabIndex: -1 },
            h('header', h('div.side', side || ''), h('h2', title), closeBtn || h('div.side')), body);
        if (cls) card.classList.add(...cls.split(' '));
        card.setAttribute('role', 'dialog');
        card.setAttribute('aria-modal', 'true');
        card.setAttribute('aria-label', title);
        const layer = h('div.layer', card);
        layer.addEventListener('pointerdown', (e) => { if (e.target === layer && !locked) close(); });
        const before = document.activeElement;
        const handle = { name, card, layer, update, locked, close };

        function close(quiet = false) {
            const i = stack.indexOf(handle);
            if (i < 0) return;
            stack.splice(i, 1);
            if (!stack.length) hud()?.removeAttribute('inert');
            if (!quiet) ctx.audio.play('close');
            layer.classList.add('out');
            animate(card, [{ transform: 'scale(1)', opacity: 1 }, { transform: 'scale(.9)', opacity: 0 }], { duration: 120, fill: 'forwards' });
            animate(layer, [{ opacity: 1 }, { opacity: 0 }], { duration: 130, fill: 'forwards' }).onfinish = () => layer.remove();
            before?.focus?.({ preventScroll: true });
            onClose?.();
        }

        stack.push(handle);
        root.append(layer);
        hud()?.setAttribute('inert', '');
        update?.();
        animate(layer, [{ opacity: 0 }, { opacity: 1 }], 120);
        animate(card, [{ transform: 'scale(.75)' }, { transform: 'scale(1)' }], { duration: 260, easing: SPRING });
        card.focus({ preventScroll: true });
        ctx.audio.play('open');
        return handle;
    }

    return {
        open,
        get top() { return stack[stack.length - 1] || null; },
        update() { for (const p of [...stack]) p.update?.(); },
        closeAll() { for (const p of [...stack].reverse()) p.close(true); },
    };
}
