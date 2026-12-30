// Eigene Zeichnungen als SVG: Symbole für Knöpfe, Tresor-Bilder und kleine Ladenbilder.

const svg = (box, body, cls = 'ico') => `<svg class="${cls}" viewBox="0 0 ${box} ${box}" aria-hidden="true">${body}</svg>`;
const f = (d) => `<path fill="currentColor" d="${d}"/>`;

const LINE = {
    hammer: f('M9 6.500 15.500 2.700c1.800-1 4-.7 5.500.7l1.100 1.100-1.600 1.700 2.200 2.200a1.500 1.500 0 0 1 0 2.100l-2.900 2.900a1.500 1.500 0 0 1-2.100 0l-2.200-2.200-9.300 9.300a2.400 2.400 0 0 1-3.400-3.400l9.300-9.300L9.700 5.400z'),
    vault: '<path fill="currentColor" fill-rule="evenodd" d="M4.500 3h15A1.500 1.500 0 0 1 21 4.500v14a1.500 1.500 0 0 1-1.500 1.500H19v1.500h-3V20H8v1.500H5V20h-.5A1.500 1.500 0 0 1 3 18.500v-14A1.500 1.500 0 0 1 4.500 3zM6 6v11h12V6z"/><path fill="currentColor" fill-rule="evenodd" d="M13 7.500a4 4 0 1 0 0 8 4 4 0 0 0 0-8zm0 2.500a1.500 1.500 0 1 1 0 3 1.500 1.500 0 0 1 0-3zM7 8h1.500v2.500H7zM7 12.500h1.500V15H7z"/>',
    person: '<circle cx="12" cy="7.500" r="4.700" fill="currentColor"/>' + f('M3.500 21c0-4.700 3.500-7.300 8.500-7.300s8.500 2.600 8.500 7.300c0 .6-.4 1-1 1h-15c-.6 0-1-.4-1-1z'),
    up: f('M12 2 21.500 12H16v9a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1v-9H2.500z'),
    bolt: f('M14 1 4 13.500h6L8.500 23 20 9.500h-6.500z'),
    cart: '<path fill="none" stroke="currentColor" stroke-width="2.600" stroke-linecap="round" stroke-linejoin="round" d="M2 4h3l2.600 11.500h10.600L21 7.500H6"/>' + f('M6.500 8h14l-1.700 6.500H8z') + '<circle cx="9" cy="20" r="2" fill="currentColor"/><circle cx="17" cy="20" r="2" fill="currentColor"/>',
    gear: '<path fill="currentColor" fill-rule="evenodd" d="m10 1.500-.6 2.700-1.900.8-2.300-1.500-2 2 1.500 2.300-.8 1.900-2.700.6v2.900l2.700.6.8 1.900-1.500 2.300 2 2 2.300-1.500 1.900.8.6 2.700h2.900l.6-2.700 1.900-.8 2.300 1.500 2-2-1.500-2.300.8-1.900 2.700-.6v-2.900l-2.700-.6-.8-1.900 1.500-2.300-2-2-2.300 1.500-1.900-.8-.6-2.700zm1.500 5.800a4.700 4.700 0 1 1 0 9.400 4.700 4.700 0 0 1 0-9.400z"/>',
    close: '<path fill="none" stroke="currentColor" stroke-width="4.200" stroke-linecap="round" d="m6 6 12 12M18 6 6 18"/>',
    check: '<path fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" d="m4.500 12.500 5 5 10-11"/>',
    clock: '<circle cx="12" cy="12" r="9.300" fill="none" stroke="currentColor" stroke-width="2.800"/>' + f('M12 6v6h6a6 6 0 1 1-6-6z'),
    right: '<path fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" d="M4 12h15m-6-6 6 6-6 6"/>',
    star: f('m12 1.800 3.100 6.500 7.100.9-5.200 4.900 1.300 7.100-6.300-3.500-6.300 3.500L7 14.100 1.800 9.200l7.100-.9z'),
};
export const icon = (name) => {
    const t = document.createElement('template');
    t.innerHTML = svg(24, LINE[name]);
    return t.content.firstChild;
};

const PICS = {
    // Tresor
    can: '<path d="M11 20h22v20a4 4 0 0 1-4 4H15a4 4 0 0 1-4-4z" fill="#ffc53d"/><path d="M27 20h6v20a4 4 0 0 1-4 4h-2z" fill="#e8a020"/><path d="M13 20c0-11 18-11 18 0" fill="none" stroke="#e08a0a" stroke-width="3.500"/><path d="m33 34 9-15" stroke="#ffc53d" stroke-width="5"/><path d="m37 14 9 6-3 4-9-6z" fill="#e08a0a"/><path d="M22 27c4 3 4 7 0 11-4-4-4-8 0-11z" fill="#2f9a42"/>',
    pig: '<path d="M12 36h6v7h-6zM29 36h6v7h-6z" fill="#e0708c"/><ellipse cx="23" cy="28" rx="17" ry="12.500" fill="#ff9db3"/><path d="M36 22h7v10h-7z" fill="#ff9db3"/><rect x="40" y="23" width="5" height="9" rx="2" fill="#e0708c"/><path d="m29 17 7-4v8z" fill="#e0708c"/><circle cx="34" cy="25" r="1.800" fill="#20242c"/><rect x="17" y="17" width="10" height="2.600" rx="1.300" fill="#b84c69"/><circle cx="22" cy="9" r="6" fill="#ffc53d" stroke="#e08a0a" stroke-width="2"/>',
    speaker: '<rect x="4" y="13" width="40" height="28" rx="5" fill="#3d4757"/><path d="M12 13V9h24v4" fill="none" stroke="#3d4757" stroke-width="3.500"/><circle cx="14.500" cy="28" r="7.500" fill="#d9dee5"/><circle cx="33.500" cy="28" r="7.500" fill="#d9dee5"/><circle cx="14.500" cy="28" r="3.400" fill="#35b34a"/><circle cx="33.500" cy="28" r="3.400" fill="#35b34a"/><rect x="19" y="16" width="10" height="3.500" rx="1.700" fill="#ffc53d"/>',
    jar: '<rect x="11" y="14" width="26" height="30" rx="7" fill="#c9ecf7"/><path d="M11 30h26v7a7 7 0 0 1-7 7H18a7 7 0 0 1-7-7z" fill="#ffc53d"/><path d="M11 30h26v4H11z" fill="#ffe08a"/><rect x="13" y="8" width="22" height="7" rx="2.500" fill="#8a5a34"/><rect x="15" y="18" width="4" height="18" rx="2" fill="#fff" opacity=".7"/><circle cx="29" cy="25" r="5" fill="#ffc53d" stroke="#e08a0a" stroke-width="2"/>',
    lamp: '<path d="m15 8 18 0 7 17H8z" fill="#ffd95c"/><path d="m27 8 6 0 7 17H30z" fill="#efb93a"/><path d="M12 25h24l3 9H9z" fill="#fff2b5" opacity=".6"/><rect x="21.500" y="25" width="5" height="13" fill="#8a5a34"/><rect x="13" y="37" width="22" height="6" rx="3" fill="#6d4425"/>',
    shoe: '<path d="M6 15c5 3 9 2 12-3l10 10 12 4c4 1.500 5 4 5 8H6z" fill="#35b34a"/><path d="M5 34h41v3a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4z" fill="#eef1f4"/><path d="m22 18-5 4M26 22l-5 4" stroke="#fff" stroke-width="2.800" stroke-linecap="round"/><path d="M36 25c4 1 9 3 9 9H34c-1-4 0-7 2-9z" fill="#25863a"/>',
    // kleine Marken auf Sortenbildern
    tag: '<path d="M4 24 24 4h18a3 3 0 0 1 3 3v18L25 45a4 4 0 0 1-5 0L4 29a4 4 0 0 1 0-5z" fill="#20242c"/><circle cx="37" cy="12" r="3.500" fill="#fff"/><path d="M15 26h16M23 18v16" stroke="#ffc53d" stroke-width="6" stroke-linecap="round"/>',
    fast: '<rect x="20" y="1" width="9" height="7" fill="#20242c"/><circle cx="24.500" cy="27" r="19" fill="#20242c"/><circle cx="24.500" cy="27" r="13.500" fill="#fff"/><path d="M24.500 13.500A13.500 13.500 0 0 1 38 27H24.500z" fill="#35b34a"/>',
};
export const picture = (name, cls = 'pic') => {
    const t = document.createElement('template');
    t.innerHTML = svg(48, PICS[name], cls);
    return t.content.firstChild;
};

// Ladenbilder: Himmel, Boden, zwei Markisenfarben, Zusatz
const sun = '<circle cx="78" cy="17" r="8" fill="#ffe27a"/>';
const stars = '<g fill="#fff"><circle cx="14" cy="12" r="1.500"/><circle cx="34" cy="7" r="1"/><circle cx="60" cy="10" r="1.500"/><circle cx="88" cy="24" r="1"/><circle cx="8" cy="32" r="1"/></g>';
const houses = (c) => `<path d="M0 62V28h16v-8h18v14h32V16h18v12h16v34z" fill="${c}"/>`;
const tree = '<rect x="7" y="46" width="5" height="18" fill="#8a4b3a"/><circle cx="9" cy="38" r="13" fill="#5cb832"/><circle cx="92" cy="50" r="10" fill="#5cb832"/>';
const THEMES = {
    stand: ['#a9dcf5', '#c9ccd1', '#ffc53d', '#fff', sun],
    park: ['#a9dcf5', '#6bb544', '#4a9df5', '#fff', sun + tree],
    hof: ['#d6e6ee', '#a7a9ad', '#e8745a', '#fff', '<path d="M0 62V18h100v44z" fill="#c98063"/><path d="M0 30h100M0 44h100M22 18v12M62 18v12M40 30v14M80 30v14" stroke="#b26a50" stroke-width="2"/>'],
    kiosk: ['#2c3658', '#6c7280', '#f05a8a', '#fff', stars + houses('#3d4a72')],
    markt: ['#ffe0ae', '#cbb79a', '#ef4a4a', '#fff', sun + houses('#f2c284')],
    ubahn: ['#e9edf0', '#8d949e', '#2f7ddb', '#fff', '<path d="M0 34h100v14H0z" fill="#ffc53d"/><path d="M0 50h100" stroke="#c6ccd2" stroke-width="3"/>'],
    strand: ['#8fdcf5', '#f6dc9c', '#ff8a2a', '#fff', sun + '<path d="M0 46h100v18H0z" fill="#3bb4dd"/>'],
    treibhaus: ['#c8efd8', '#8cc46c', '#35b34a', '#eafff0', '<path d="M0 64V34L50 6l50 28v30" fill="#e4fbf0"/><path d="M50 6v58M20 23v41M80 23v41" stroke="#a5d8c0" stroke-width="2.500"/>'],
    dach: ['#ffb38a', '#9a8f9b', '#7b5bd6', '#fff', '<circle cx="80" cy="24" r="10" fill="#fff0c0"/>' + houses('#c87f8f')],
    casino: ['#3a1748', '#8a1f3c', '#e8364f', '#ffd257', stars + '<path d="M0 64V24h100v40z" fill="#52205f"/><g fill="#ffd257"><circle cx="10" cy="30" r="2.500"/><circle cx="26" cy="30" r="2.500"/><circle cx="74" cy="30" r="2.500"/><circle cx="90" cy="30" r="2.500"/></g>'],
    schiff: ['#a9dcf5', '#b98556', '#2456a8', '#fff', sun + '<path d="M0 44h100v18H0z" fill="#2f8fc9"/><circle cx="8" cy="52" r="5" fill="#ef4a4a"/><circle cx="8" cy="52" r="2" fill="#fff"/>'],
    mond: ['#12152b', '#b9bdc9', '#35c6f4', '#fff', stars + '<circle cx="82" cy="22" r="11" fill="#4a9df5"/><path d="M74 20c4-5 8 0 12-4 2 6-4 10-8 9z" fill="#5cb832"/>'],
};
export function shopArt(theme) {
    const [sky, ground, a, b, extra] = THEMES[theme] || THEMES.stand;
    const stripes = [0, 1, 2, 3, 4, 5].map((i) => {
        const x = 20 + i * 10;
        return `<path d="M${x} 26h10v12a5 5 0 0 1-10 0z" fill="${i % 2 ? b : a}"/>`;
    }).join('');
    const t = document.createElement('template');
    t.innerHTML = `<svg class="shopart" viewBox="0 0 100 80" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <path fill="${sky}" d="M0 0h100v80H0z"/>${extra}<path fill="${ground}" d="M0 62h100v18H0z"/>
        <path d="M23 28h4v42h-4zM73 28h4v42h-4z" fill="#8a5a34"/><path d="M27 36h46v18H27z" fill="#20242c" opacity=".22"/>
        ${stripes}<path d="M20 22h60v5H20z" fill="${a}"/>
        <path d="M20 53h60v7H20z" fill="#ffdc8c"/><path d="M20 60h60v12H20z" fill="#e2ac54"/><path d="M20 70h60v3H20z" fill="#9b6136"/></svg>`;
    return t.content.firstChild;
}
