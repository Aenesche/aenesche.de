// Zahlen und Zeiten in deutscher Schreibweise.

const UNITS = ['', 'K', 'M', 'B', 'T'];

// Nach T geht es mit aa, ab, ... weiter.
function unit(i) {
    if (i < UNITS.length) return UNITS[i];
    let n = i - UNITS.length, s = '';
    for (let k = 0; k < 2; k++) { s = String.fromCharCode(97 + n % 26) + s; n = Math.floor(n / 26); }
    return n > 0 ? String.fromCharCode(96 + n) + s : s;
}

export function fmt(n) {
    if (typeof n !== 'number' || Number.isNaN(n)) return '0';
    if (n < 0) return '-' + fmt(-n);
    if (n === Infinity) return '∞';
    if (n < 1000) return String(Math.floor(n + 1e-9));
    let i = Math.floor(Math.log10(n) / 3);
    let v = n / 10 ** (i * 3);
    if (v >= 1000) { v /= 1000; i++; } else if (v < 1) { v *= 1000; i--; }
    // abrunden, damit nie mehr angezeigt wird als da ist
    const d = v >= 100 ? 0 : v >= 10 ? 1 : 2;
    const f = 10 ** d;
    const s = (Math.floor(v * f + 1e-6) / f).toFixed(d);
    return (d ? s.replace(/\.?0+$/, '') : s).replace('.', ',') + unit(i);
}

export function fmtTime(sec) {
    const s = Math.max(0, Math.round(Number(sec) || 0));
    if (s < 60) return s + ' s';
    const m = Math.floor(s / 60);
    if (m < 60) return s % 60 && m < 10 ? `${m} min ${s % 60} s` : `${m} min`;
    const h = Math.floor(m / 60);
    if (h < 48) return m % 60 ? `${h} Std. ${m % 60} min` : `${h} Std.`;
    return `${Math.floor(h / 24)} Tage`;
}
