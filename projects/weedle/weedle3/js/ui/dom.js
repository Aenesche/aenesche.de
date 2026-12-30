// Kleine DOM-Helfer. Schreiben nur, wenn sich ein Wert wirklich ändert.

// h('button.btn.go', {ariaLabel: 'x', onclick}, 'Text', kind, ...)
export function h(spec, props, ...kids) {
    const [tag, ...cls] = spec.split('.');
    const el = document.createElement(tag || 'div');
    if (cls.length) el.className = cls.join(' ');
    if (tag === 'button') el.type = 'button';
    if (tag === 'img') { el.alt = ''; el.draggable = false; }
    if (props && (typeof props === 'string' || props instanceof Node)) { kids.unshift(props); props = null; }
    if (props) Object.assign(el, props);
    el.append(...kids.filter((k) => k !== null && k !== undefined && k !== false));
    return el;
}

export function setText(el, value) {
    if (el._text !== value) { el._text = value; el.textContent = value; }
}
export function setClass(el, name, on) {
    const key = '_' + name;
    if (el[key] !== !!on) { el[key] = !!on; el.classList.toggle(name, !!on); }
}
export function setVar(el, name, value) {
    if (el[name] !== value) { el[name] = value; el.style.setProperty(name, value); }
}
export function show(el, on) {
    if (el.hidden === !!on) el.hidden = !on;
}

export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
export const SPRING = 'cubic-bezier(.3,1.7,.5,1)';

export function animate(el, frames, opts) {
    const o = typeof opts === 'number' ? { duration: opts } : { ...opts };
    if (calm()) { o.duration = 1; o.delay = 0; o.iterations = 1; }
    return el.animate(frames, { easing: 'ease-out', ...o });
}
export const pop = (el, from = 0.8) => animate(el, [{ transform: `scale(${from})` }, { transform: 'scale(1)' }], { duration: 260, easing: SPRING });
export const nope = (el) => animate(el, [0, -5, 5, -3, 3, 0].map((x) => ({ transform: `translateX(${x}px)` })), 240);

// Zeile entfernen, die anderen rutschen weich nach
export function removeRow(list, row) {
    const others = [...list.children].filter((r) => r !== row);
    const before = others.map((r) => r.offsetTop);
    row.remove();
    others.forEach((r, i) => {
        const d = before[i] - r.offsetTop;
        if (d) animate(r, [{ transform: `translateY(${d}px)` }, { transform: 'none' }], 220);
    });
}

// 4:05
export function clock(sec) {
    const s = Math.ceil(sec);
    const m = Math.floor(s / 60);
    if (m >= 60) return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
    return `${m}:${String(s % 60).padStart(2, '0')}`;
}
