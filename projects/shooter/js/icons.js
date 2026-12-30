/* Eigene kleine Zeichen fürs Menü und das HUD, alles SVG ohne Dateien. */
const svg = (box, d, cls = '') => { const t = document.createElement('template'); t.innerHTML = `<svg class="${cls}" viewBox="${box}" aria-hidden="true">${d}</svg>`; return t.content.firstChild; };

const LINE = 'fill="none" stroke="currentColor" stroke-width="2.2"';
const D = {
  play: '<path d="M6 3l15 9-15 9z"/>',
  kit: '<path d="M4 13a8 8 0 0 1 5-7.400V11h2V4h2v7h2V5.600A8 8 0 0 1 20 13v2H4zM2 17h20v3H2z"/>',
  skins: '<path d="M3 4h14v7H3zM19 6h3v8h-9v3h-2v-5h9V8h-1zM10 18h4v5h-4z"/>',
  top: '<path d="M3 12h5v9H3zM9.500 5h5v16h-5zM16 9h5v12h-5z"/>',
  set: '<path d="M3 5h10v2H3zM19 5h2v2h-2zM14 3h4v6h-4zM3 11h2v2H3zM11 11h10v2H11zM6 9h4v6H6zM3 17h8v2H3zM17 17h4v2h-4zM12 15h4v6h-4z"/>',
  back: `<path d="M14 4l-8 8 8 8" ${LINE}/>`,
  close: '<path d="M5 3l7 7 7-7 2 2-7 7 7 7-2 2-7-7-7 7-2-2 7-7-7-7z"/>',
  own: '<path d="M4 7h16v13H4zM9 3h6v4h-2V5h-2v2H9zM4 12h16v2H4z" fill-rule="evenodd"/>',
  dice: '<path d="M4 4h16v16H4zM7 7v3h3V7zM14 14v3h3v-3zM10.500 10.500v3h3v-3z" fill-rule="evenodd"/>',
  map: '<path d="M12 2a7 7 0 0 1 7 7c0 5-7 13-7 13S5 14 5 9a7 7 0 0 1 7-7zm0 4.500a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5z" fill-rule="evenodd"/>',
  again: `<path d="M19 12a7 7 0 1 1-2-5" ${LINE}/><path d="M20 2v7h-7z"/>`,
  once: '<path d="M12 21S3 15 3 9a4.500 4.500 0 0 1 9-1.500A4.500 4.500 0 0 1 21 9c0 6-9 12-9 12z"/>',
  bot: '<path d="M11 2h2v3h6v13H5V5h6zM8 9v3h3V9zM13 9v3h3V9zM8 14.500v1.500h8v-1.500zM2 9h2v6H2zM20 9h2v6h-2zM8 19h8v3H8z" fill-rule="evenodd"/>',
  key: '<path d="M7 7h4a4 4 0 0 1 3.900 3H22v4h-2v3h-3v-3h-2.100A4 4 0 0 1 11 17H7a5 5 0 0 1 0-10zm0 3a2 2 0 1 0 0 4 2 2 0 0 0 0-4z" fill-rule="evenodd"/>',
};
export const icon = (n) => svg('0 0 24 24', D[n], 'ic');

const MAN = 'M3 0h4v4H3zM1 5h8v6H8v5H2v-5H1z';
/* Wer gegen wen, als kleine Figuren */
export function pips(rules) {
  let x = 0, d = '';
  const man = (c) => { d += `<path transform="translate(${x} 0)" fill="${c}" d="${MAN}"/>`; x += 11; };
  if (rules.teams) {
    for (let i = 0; i < Math.min(5, rules.size); i++) man('#ffa21a');
    x += 5; d += `<path transform="translate(${x} 3)" fill="#77777f" d="M0 0h2.500l3 5-3 5H0l3-5z"/>`; x += 12;
    for (let i = 0; i < Math.min(5, rules.size); i++) man('#3f9bff');
  } else for (let i = 0; i < Math.min(7, Math.ceil(rules.size / 2)); i++) man(['#ececf1', '#a3a3ae', '#6d6d78'][i % 3]);
  return svg(`0 0 ${x} 16`, d, 'pips');
}

const G = [
  'M2 9h10l4-3h24v3h20v3H42v2h-6l3 8h-6l-3-8h-4l1 7h-5l-2-7H9l-7 5z',
  'M2 11l14-4h44v3H32v1h24v3H30l-12 1-16 6z',
  'M2 12l12-3h12V6h-4V2h19v4h-4v3h25v2H45v3H26l-8 1-3 7h-6l2-7-9 2zM45 14l4 7h-3l-3-6z',
  'M4 6h38l4-3h15v14H46l-4-3H29l2 7h-6l-2-7H4z',
  'M12 6h32v3h11v3H44v2h-7l1 9h-6l-1-9h-7l3 7h-6l-2-7h-7z',
  'M13 6l5-2h34v4H36v5H25l-4 9h-9l4-12z',
  'M4 8h26a11 11 0 1 1 0 8h-7l2 6h-6l-2-6H4zM41 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
  'M5 3h9v5h10V5h7v3h7v2h23v4H38v2h-7v3h-7v-3H14v5H5z',
  'M30 0h3v4h9v17H20V4h10zM25 9v5h12V9z',
];
/* Umriss einer Waffe (Index wie in WEAPONS) */
export const gun = (i) => svg('0 0 64 24', `<path fill-rule="evenodd" d="${G[i] || ''}"/>`, 'gun');
