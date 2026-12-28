// Alle Spielwerte von Weedle 2.0. Reine Daten, keine Logik.

export const SAVE_KEY = 'weedle2.save';       // getrennt von Weedle 1
export const SETTINGS_KEY = 'weedle2.settings';

// Sorten. shape steuert das Aussehen der Blüte in art.js.
export const PRODUCTS = {
    mint:    { name: 'Mint',    color: '#5fd6a0', shape: 'leaf' },
    lemon:   { name: 'Lemon',   color: '#f2d64b', shape: 'drop' },
    haze:    { name: 'Haze',    color: '#a884e8', shape: 'cloud' },
    kush:    { name: 'Kush',    color: '#f08a3c', shape: 'cone' },
    viola:   { name: 'Viola',   color: '#d45fae', shape: 'star' },
    crystal: { name: 'Crystal', color: '#6fd0ee', shape: 'gem' },
    mango:   { name: 'Mango',   color: '#ff9d5c', shape: 'drop' },
    og:      { name: 'OG',      color: '#e5484d', shape: 'cone' },
    nebula:  { name: 'Nebula',  color: '#7f7bf5', shape: 'cloud' },
    aurum:   { name: 'Aurum',   color: '#ffc94a', shape: 'gem' },
};

// Beet: Sorte, Lage, dann Freischaltpreis, Preis Stufe 2, Preiswachstum, Ertrag je Ware, Pflegezeit (s).
const bed = (product, x, y, dir, side, unlock, cost, growth, profit, time) =>
    ({ id: product, product, x, y, dir, side, unlock, cost, growth, profit, time });

// counterSlots: Kachelspalten am Tresen, Kunde und Personal stehen bei x + 0.5.
// roles 'split': Gärtner legen auf die Ablage (Tresen bei Spalte shelfX), Verkäufer bedienen.
export const LOCATIONS = [
    {
        id: 'garage', name: 'Nandos Garage', tagline: 'Hier fing alles an. Riecht noch nach Öl.',
        theme: 'garage', w: 9, h: 11, counterY: 7, counterSlots: [2, 4, 6], shelfX: 4,
        roles: 'all', baseCustomers: 3, maxLevel: 50, moveCost: 64e3,
        stations: [
            bed('mint', 1, 2, 'h', 's', 0, 5, 1.109, 2, 2.2),
            bed('lemon', 7, 2, 'v', 'w', 81, 28, 1.113, 16, 3),
        ],
        intro: [
            '¡Sobrino! Komm rein, Kopf einziehen. Das ist meine alte Garage, jetzt ist es dein Laden.',
            'Kunde bestellt, du pflegst die Pflanze, du bringst sie zum Tresen. Mehr Geheimnis gibt es nicht.',
            'Das Minzbeet schenke ich dir. Tipp es an und fang klein an. So wie ich, nur schneller, por favor.',
        ],
    },
    {
        id: 'hof', name: 'Hinterhof', tagline: 'Drei Beete, zwölf Fenster, ein neugieriger Hausmeister.',
        theme: 'hof', w: 9, h: 11, counterY: 7, counterSlots: [1, 4, 7], shelfX: 4,
        roles: 'all', baseCustomers: 3, maxLevel: 75, moveCost: 81e6,
        stations: [
            bed('mint', 1, 2, 'v', 'e', 0, 60, 1.087, 9, 2.2),
            bed('lemon', 3, 2, 'h', 's', 14e3, 3600, 1.091, 120, 3),
            bed('haze', 7, 2, 'v', 'w', 840e3, 220e3, 1.095, 6600, 4),
        ],
        intro: [
            'Sonne, sobrino! Pflanzen mögen das. Ich persönlich bleibe im Schatten.',
            'Neu im Sortiment: Haze. Wächst wie eine kleine Wolke. Nicht erschrecken, das soll so.',
            'Und grüß den Hausmeister. Immer freundlich. Er hat den Schlüssel zum Wasserhahn.',
        ],
    },
    {
        id: 'kiosk', name: 'Spätkauf', tagline: 'Hat offen, wenn alle anderen schlafen.',
        theme: 'kiosk', w: 9, h: 12, counterY: 7, counterSlots: [1, 3, 5, 7], shelfX: 4,
        roles: 'split', baseCustomers: 4, maxLevel: 100, moveCost: 1.2e9,
        stations: [
            bed('lemon', 1, 1, 'h', 's', 0, 900, 1.111, 240, 2.4),
            bed('haze', 5, 1, 'h', 's', 74e3, 15e3, 1.115, 1100, 3.2),
            bed('kush', 1, 4, 'h', 's', 1.5e6, 300e3, 1.119, 5800, 4),
            bed('viola', 5, 4, 'h', 's', 36e6, 7.2e6, 1.123, 38e3, 5),
        ],
        intro: [
            'Ein echter Laden mit Klingel an der Tür. Wenn das deine Großtante sehen könnte.',
            'Hier wird geteilt gearbeitet: Gärtner ernten und füllen die Ablage, Verkäufer bringen die Ware an den Tresen.',
            'Du kannst natürlich beides, sobrino. Bist ja mit mir verwandt.',
        ],
    },
    {
        id: 'treibhaus', name: 'Altes Treibhaus', tagline: 'Warm, feucht, und irgendwo tropft es immer.',
        theme: 'treibhaus', w: 9, h: 12, counterY: 7, counterSlots: [1, 3, 5, 7], shelfX: 4,
        roles: 'all', baseCustomers: 4, maxLevel: 100, moveCost: 260e9,
        stations: [
            bed('mint', 1, 1, 'v', 'e', 0, 100e3, 1.101, 13e3, 2.2),
            bed('haze', 3, 3, 'v', 'e', 11e6, 1.5e6, 1.105, 49e3, 3.2),
            bed('viola', 5, 1, 'v', 'e', 280e6, 38e6, 1.109, 220e3, 4.2),
            bed('mango', 7, 3, 'v', 'w', 12e9, 1.7e9, 1.113, 1.1e6, 5.2),
        ],
        intro: [
            'Dieses Treibhaus stand zwanzig Jahre leer. Die Spinnen waren übrigens sehr ordentlich.',
            'Die Mango braucht Wärme und gute Worte. Ich rede mit ihr spanisch, sie antwortet nicht. Educada.',
            'Trink genug Wasser, sobrino. Das gilt für dich und für die Beete.',
        ],
    },
    {
        id: 'dach', name: 'Dachgarten', tagline: 'Beste Aussicht der Stadt, schlechtester Aufzug.',
        theme: 'dach', w: 9, h: 13, counterY: 8, counterSlots: [1, 3, 5, 7], shelfX: 4,
        roles: 'split', baseCustomers: 5, maxLevel: 130, moveCost: 12e15,
        stations: [
            bed('lemon', 1, 1, 'v', 'e', 0, 5e6, 1.112, 2.6e6, 2.4),
            bed('kush', 3, 1, 'h', 's', 1.8e9, 300e6, 1.116, 23e6, 3.2),
            bed('mango', 7, 1, 'v', 'w', 110e9, 18e9, 1.12, 320e6, 4),
            bed('crystal', 1, 5, 'h', 's', 6.5e12, 1.1e12, 1.124, 6.8e9, 5),
            bed('og', 5, 5, 'h', 's', 390e12, 65e12, 1.128, 220e9, 6),
        ],
        intro: [
            'Elf Stockwerke, sobrino, und der Aufzug macht Siesta. Aber schau dir diesen Himmel an!',
            'Hier oben wachsen Crystal und OG. Die Königin braucht Platz, Ruhe und ein bisschen Applaus.',
            'Pass auf den Wind auf. Mir hat er hier mal ein ganzes Beet verkauft, an den Nachbarn.',
        ],
    },
    {
        id: 'ubahn', name: 'U-Bahnhof', tagline: 'Alle sind in Eile. Alle wollen noch schnell etwas.',
        theme: 'ubahn', w: 9, h: 13, counterY: 8, counterSlots: [1, 3, 5, 7], shelfX: 4,
        roles: 'all', baseCustomers: 5, maxLevel: 130, moveCost: 7e18,
        stations: [
            bed('haze', 1, 1, 'h', 's', 0, 8e9, 1.145, 1e9, 2.4),
            bed('viola', 5, 1, 'h', 's', 850e9, 280e9, 1.149, 7.1e9, 3.2),
            bed('crystal', 3, 3, 'h', 's', 29e12, 9.6e12, 1.153, 91e9, 4),
            bed('og', 1, 5, 'h', 's', 1e15, 340e12, 1.157, 2.1e12, 5),
            bed('nebula', 5, 5, 'h', 's', 36e15, 12e15, 1.161, 88e12, 6),
        ],
        intro: [
            'Unter der Erde, sobrino. Pflanzen ohne Sonne, Menschen ohne Zeit. Passt doch.',
            'Die Nebula leuchtet im Dunkeln. Spart Strom, sagt sie.',
            'Wenn die Bahn Verspätung hat, haben wir Hochbetrieb. Also: jeden Tag Hochbetrieb.',
        ],
    },
    {
        id: 'schiff', name: 'Kreuzfahrtschiff', tagline: 'Sieben Meere, sechs Beete, null Handyempfang.',
        theme: 'schiff', w: 9, h: 14, counterY: 9, counterSlots: [0, 2, 4, 6, 8], shelfX: 5,
        roles: 'split', baseCustomers: 6, maxLevel: 160, moveCost: 4.4e21,
        stations: [
            bed('mango', 1, 1, 'h', 's', 0, 300e9, 1.156, 330e9, 2.4),
            bed('kush', 5, 1, 'h', 's', 71e12, 7.3e12, 1.16, 2.7e12, 3),
            bed('viola', 1, 4, 'v', 'e', 2.3e15, 230e12, 1.164, 28e12, 3.8),
            bed('crystal', 7, 4, 'v', 'w', 97e15, 9.9e15, 1.168, 340e12, 4.6),
            bed('og', 3, 4, 'h', 'n', 5.5e18, 560e15, 1.172, 5e15, 5.4),
            bed('nebula', 3, 6, 'h', 's', 400e18, 41e18, 1.176, 88e15, 6.2),
        ],
        intro: [
            '¡Capitán! Ein Freund schuldete mir noch ein Schiff. Frag nicht, ich frage auch nicht.',
            'Alles schaukelt, also gut festschrauben. Die Beete, die Kasse, den Koch.',
            'Die Gäste haben Urlaub und Taschengeld. Die beste Kundschaft, die es gibt.',
        ],
    },
    {
        id: 'kuppel', name: 'Mondkuppel', tagline: 'Der erste Laden mit Erdblick. Lieferzeit: ja.',
        theme: 'kuppel', w: 9, h: 15, counterY: 10, counterSlots: [0, 2, 4, 6, 8], shelfX: 5,
        roles: 'split', baseCustomers: 6, maxLevel: 200, moveCost: 1.5e24,
        stations: [
            bed('haze', 3, 1, 'h', 's', 0, 40e12, 1.096, 35e12, 2.4),
            bed('mango', 1, 2, 'v', 'e', 13e15, 1.3e15, 1.1, 450e12, 3),
            bed('crystal', 7, 2, 'v', 'w', 590e15, 59e15, 1.104, 5.8e15, 3.8),
            bed('og', 1, 6, 'v', 'e', 38e18, 3.8e18, 1.108, 74e15, 4.6),
            bed('nebula', 7, 6, 'v', 'w', 3.5e21, 350e18, 1.112, 960e15, 5.4),
            bed('aurum', 3, 5, 'h', 's', 460e21, 45e21, 1.116, 12e18, 6.4),
        ],
        intro: [
            'Sobrino. Wir sind auf dem Mond. Deine Abuela glaubt mir kein Wort.',
            'Hier wächst Aurum, die goldene Blüte. Dreißig Jahre habe ich davon geredet, und du pflanzt sie einfach.',
            'Wenn das läuft, fangen wir unten in der Garage noch mal an. Größer. Weil wir es können, ¿entiendes?',
        ],
    },
];

// Kurzformen für Upgrade-Wirkungen: [Icon, Effekt]
const P = (product, mul) => [product === 'all' ? 'profit' : product, { type: 'profit', product, mul }];
const S = (product, mul) => [product === 'all' ? 'speed' : product, { type: 'speed', product, mul }];
const N = (role, n = 1) => [role === 'all' ? 'staff' : role, { type: 'staff', role, n }];
const W = mul => ['walk', { type: 'walk', mul }];
const C = n => ['customers', { type: 'customers', n }];
const T = chance => ['tips', { type: 'tips', chance }];

// Zwei gültige Stellen, damit Preise lesbar bleiben.
const nice = n => { const e = 10 ** Math.max(0, Math.floor(Math.log10(n)) - 1); return Math.round(n / e) * e; };

// Preise laufen je Laden gleichmäßig (exponentiell) von from bis to.
const list = (loc, from, to, rows) => rows.map(([name, [icon, effect]], i) => ({
    id: `${loc}-${i + 1}`, loc, name, icon, effect,
    cost: nice(from * (to / from) ** (i / (rows.length - 1))),
}));

export const UPGRADES = [
    ...list('garage', 32, 27e3, [
        ['Gießkanne ohne Loch', P('mint', 2)],
        ['Aushilfe vom Schwarzen Brett', N('all')],
        ['Pappschild an der Einfahrt', C(1)],
        ['Nandos alte Turnschuhe', W(1.2)],
        ['Zitronige Blumenerde', P('lemon', 2)],
        ['Minze mag Mambo', S('mint', 1.3)],
        ['Trinkgeldglas mit Gesicht', T(0.06)],
        ['Cousin Paco hat Zeit', N('all')],
        ['Garagentor geht wieder auf', C(1)],
        ['Lupe gegen Blattläuse', P('mint', 2)],
        ['Radio, nur ein Sender', S('all', 1.25)],
        ['Rollbrett für Erdsäcke', W(1.2)],
        ['Etiketten in Schönschrift', P('all', 1.5)],
        ['Sonnenplatz am Fenster', P('lemon', 2)],
    ]),
    ...list('hof', 660, 59e6, [
        ['Regentonne mit Deckel', P('mint', 2)],
        ['Nachbarsjunge mit Zeugnis', N('all')],
        ['Kreidepfeil im Durchgang', C(1)],
        ['Schotter weg, Platten hin', W(1.15)],
        ['Zitronenkerne vom Markt', P('lemon', 2)],
        ['Hausmeister drückt ein Auge zu', S('all', 1.2)],
        ['Klappstuhl für Kundschaft', T(0.06)],
        ['Tante Rosalía packt an', N('all')],
        ['Kompost mit Charakter', P('all', 1.5)],
        ['Wäscheleine als Rankhilfe', P('haze', 2)],
        ['Hoffest mit Lichterkette', C(1)],
        ['Kaltes Wasser, warme Wurzeln', S('mint', 1.4)],
        ['Gummistiefel im Partnerlook', W(1.2)],
        ['Bienenhotel, drei Sterne', P('lemon', 2)],
        ['Der stille Bruno', N('all')],
        ['Wolkenfänger aus Tüll', P('haze', 2)],
        ['Zwölf Fenster, zwölf Stammkunden', C(1)],
        ['Mondkalender vom Flohmarkt', P('all', 2)],
    ]),
    ...list('kiosk', 4900, 760e6, [
        ['Klingel, die wirklich klingelt', P('lemon', 2)],
        ['Gärtner für die Nachtschicht', N('grower')],
        ['Verkäufer mit Kleingeld', N('seller')],
        ['Neonröhre ohne Flackern', C(1)],
        ['Zeitungsständer als Hochbeet', P('haze', 2)],
        ['Frisch gewischter Gang', W(1.15)],
        ['Dankeschön in elf Sprachen', T(0.06)],
        ['Wasser aus der guten Leitung', S('all', 1.2)],
        ['Kush im Körbchen', P('kush', 2)],
        ['Zweite Gießkanne, zweiter Gärtner', N('grower')],
        ['Schaufenster mit Katze', C(1)],
        ['Kassenrolle zum Selbstmalen', P('all', 1.5)],
        ['Zitrone im Sonderangebot', P('lemon', 2)],
        ['Rollschuhe hinterm Tresen', W(1.2)],
        ['Violas Lieblingsplaylist', P('viola', 2)],
        ['Verkäuferin mit Gedächtnis', N('seller')],
        ['Kush-Etagere', S('kush', 1.4)],
        ['Offen bis zum Frühstück', C(2)],
        ['Nebelmaschine vom Schultheater', P('haze', 2)],
        ['Samttuch für Viola', P('viola', 2)],
        ['Gärtnerin mit grünem Daumen', N('grower')],
        ['Nandos Treuekarte', P('all', 2)],
    ]),
    ...list('treibhaus', 400e3, 62e9, [
        ['Fugenkitt gegen Zugluft', P('mint', 2)],
        ['Botanikstudent im Praktikum', N('all')],
        ['Schild: Bitte Tür zu', C(1)],
        ['Trittsteine im Matsch', W(1.15)],
        ['Tropfschlauch Marke Eigenbau', S('all', 1.2)],
        ['Haze-Beet mit Sprühnebel', P('haze', 2)],
        ['Minze nach Omas Art', P('mint', 2)],
        ['Rentnerin mit Rosenschere', N('all')],
        ['Führung mit Limonade', C(1)],
        ['Spendenschwein aus Terrakotta', T(0.07)],
        ['Regenwurm-Orchester', P('all', 1.5)],
        ['Violas Fußbodenheizung', P('viola', 2)],
        ['Schubkarre mit Kugellager', W(1.2)],
        ['Ventilator namens Jorge', S('haze', 1.4)],
        ['Mango-Flüsterer', P('mango', 2)],
        ['Zwei Hände, zehn Töpfe', N('all')],
        ['Gewächshaus-Konzert', C(1)],
        ['Handschuhe aus Kunstleder', S('all', 1.2)],
        ['Doppelt verglaste Haze', P('haze', 2)],
        ['Violas neue Lampe', P('viola', 2)],
        ['Der Gärtner war es diesmal', N('all')],
        ['Tropentag mit Strohschirmchen', C(1)],
        ['Mango im Bademantel', P('mango', 2)],
        ['Preisgekrönte Blumenerde', P('all', 2)],
    ]),
    ...list('dach', 30e6, 6.2e15, [
        ['Windschutz aus Bettlaken', P('lemon', 2)],
        ['Gärtner ohne Höhenangst', N('grower')],
        ['Verkäufer mit Fernglas', N('seller')],
        ['Pfeil im Treppenhaus', C(1)],
        ['Holzdielen statt Kies', W(1.15)],
        ['Kush mit Skyline', P('kush', 2)],
        ['Regenrinne umgeleitet', S('all', 1.2)],
        ['Trinkgeld im Taubenkorb', T(0.06)],
        ['Bienenvolk im Homeoffice', P('all', 1.5)],
        ['Mango am Schornstein', P('mango', 2)],
        ['Gärtnerin mit Kletterschein', N('grower')],
        ['Aufzug fährt bis oben', C(1)],
        ['Zitronen-Abendsonne', P('lemon', 2)],
        ['Seilbahn für Blumentöpfe', W(1.2)],
        ['Crystal unter Glas', P('crystal', 2)],
        ['Schirm gegen Tauben', S('mango', 1.4)],
        ['Verkäufer mit Abendschule', N('seller')],
        ['Kush-Terrasse', P('kush', 2)],
        ['Sonnenuntergang mit Eintritt', C(2)],
        ['Thron für die Königin', P('og', 2)],
        ['Solarzelle vom Nachbarn', S('all', 1.2)],
        ['Mango-Penthouse', P('mango', 2)],
        ['Gärtnerduo Hoch und Höher', N('grower')],
        ['Kristallklares Regenwasser', P('crystal', 2)],
        ['Applaus für OG', P('og', 2)],
        ['Dachgarten im Reiseführer', P('all', 2)],
    ]),
    ...list('ubahn', 96e9, 4.4e18, [
        ['Haze im Tunnelwind', P('haze', 2)],
        ['Aushilfe mit Monatskarte', N('all')],
        ['Durchsage in Reimen', C(1)],
        ['Rolltreppe rollt wieder', W(1.15)],
        ['Viola auf Gleis zwei', P('viola', 2)],
        ['Tageslichtlampe Modell Sofía', S('all', 1.2)],
        ['Straßenmusiker mit Rabatt', T(0.06)],
        ['Kollegin aus dem Fundbüro', N('all')],
        ['Fahrplan mit Lücken', C(1)],
        ['Crystal im Schaukasten', P('crystal', 2)],
        ['Pünktlichkeit als Dünger', P('all', 1.5)],
        ['Haze-Waggon', P('haze', 2)],
        ['Schnürsenkel doppelt gebunden', W(1.2)],
        ['Kontrolleur wechselt die Seite', N('all')],
        ['OG mit Sitzplatzreservierung', P('og', 2)],
        ['Violas Verspätungsbonus', P('viola', 2)],
        ['Umsteigen lohnt sich', C(1)],
        ['Gießplan im Minutentakt', S('all', 1.2)],
        ['Nebula am Tunnelende', P('nebula', 2)],
        ['Lokführer außer Dienst', N('all')],
        ['Crystal-Fliesen', P('crystal', 2)],
        ['Endstation Beet', C(1)],
        ['OG fährt erste Klasse', P('og', 2)],
        ['Weichensteller mit Gefühl', N('all')],
        ['Schnellzug für Setzlinge', S('nebula', 1.4)],
        ['Nebula-Notbeleuchtung', P('nebula', 2)],
        ['Station Tío Nando', P('all', 2)],
    ]),
    ...list('schiff', 1.5e12, 3.5e21, [
        ['Mango auf Kurs', P('mango', 2)],
        ['Leichtmatrose mit Harke', N('grower')],
        ['Steward mit Fliege', N('seller')],
        ['Begrüßung mit Tröte', C(1)],
        ['Rutschfestes Deck', W(1.15)],
        ['Kush in der Kajüte', P('kush', 2)],
        ['Süßwasser im Überfluss', S('all', 1.2)],
        ['Kapitänsdinner mit Trinkgeld', T(0.07)],
        ['Viola im Bullauge', P('viola', 2)],
        ['Gärtner mit Seemannsbeinen', N('grower')],
        ['Landgang nur gegen Los', C(1)],
        ['Seekarte voller Gießkannen', P('all', 1.5)],
        ['Mango-Buffet', P('mango', 2)],
        ['Stewardess mit drei Armen', N('seller')],
        ['Crystal vor Anker', P('crystal', 2)],
        ['Shuffleboard als Laufband', W(1.2)],
        ['Kush mit Meerblick', P('kush', 2)],
        ['Bordkapelle spielt Wachstum', S('all', 1.2)],
        ['Sonnendeck ausgebucht', C(2)],
        ['OG in der Suite', P('og', 2)],
        ['Bootsmann zieht um', N('grower')],
        ['Violas Rettungsring', P('viola', 2)],
        ['Leuchtturm im Vorgarten', S('og', 1.4)],
        ['Nebula nach Sternenkarte', P('nebula', 2)],
        ['Crystal vom Eisberg', P('crystal', 2)],
        ['Zahlmeister verkauft selbst', N('seller')],
        ['OG am Kapitänstisch', P('og', 2)],
        ['Nebula, volle Kraft voraus', P('nebula', 2)],
        ['Weltreise mit Nando', P('all', 2)],
    ]),
    ...list('kuppel', 360e12, 1.2e24, [
        ['Haze ohne Schwerkraft', P('haze', 2)],
        ['Gärtner im Raumanzug', N('grower')],
        ['Verkäufer mit Funkgerät', N('seller')],
        ['Landeplatz mit Blinklicht', C(1)],
        ['Magnetsohlen', W(1.15)],
        ['Mango im Orbit', P('mango', 2)],
        ['Wasser aus Mondeis', S('all', 1.2)],
        ['Trinkgeld in Mondsteinen', T(0.08)],
        ['Crystal vom Kraterrand', P('crystal', 2)],
        ['Rover mit Blumenkasten', N('grower')],
        ['Schulausflug mit Rakete', C(1)],
        ['Mondstaub, fein gesiebt', P('all', 1.5)],
        ['Haze auf der Rückseite', P('haze', 2)],
        ['Kosmonautin am Tresen', N('seller')],
        ['OG und die Schwerelosigkeit', P('og', 2)],
        ['Känguru-Sprungtraining', W(1.25)],
        ['Mango mit Erdblick', P('mango', 2)],
        ['Zeitzone: immer Gießzeit', S('all', 1.2)],
        ['Parkverbot für Satelliten', C(2)],
        ['Nebula trifft Nebel', P('nebula', 2)],
        ['Gärtnerroboter Rosita', N('grower')],
        ['Crystal-Teleskop', P('crystal', 2)],
        ['Halber Tag, doppelte Schicht', S('all', 1.2)],
        ['Aurum, streng geheim', P('aurum', 2)],
        ['OG regiert den Mond', P('og', 2)],
        ['Drohne mit Manieren', N('seller')],
        ['Sternschnuppen-Express', C(1)],
        ['Nebula, zweite Umlaufbahn', P('nebula', 2)],
        ['Aurum im Rampenlicht', P('aurum', 2)],
        ['Nandos Fahne im Krater', P('all', 2)],
    ]),
];

// Meilensteine je Beet. slot = zusätzlicher Pflanzplatz, mul = Ertrag, seeds = Goldsamen (einmal je Laden).
export const MILESTONES = [
    { level: 10, slot: true },
    { level: 20, mul: 2 },
    { level: 35, mul: 2, seeds: 1 },
    { level: 50, slot: true, mul: 1.5 },
    { level: 75, mul: 2, seeds: 1 },
    { level: 100, mul: 3, seeds: 1 },
    { level: 130, mul: 3, seeds: 2 },
    { level: 160, mul: 3, seeds: 2 },
    { level: 200, mul: 4, seeds: 3 },
];

const pct = n => Math.round(n * 100) + ' %';
const de = n => String(+n.toFixed(2)).replace('.', ',');

// Zuchtbaum. value(level) liefert die Wirkung, desc den Text dazu.
const skill = (id, name, max, base, grow, value, text) => ({
    id, name, icon: id, max, value,
    cost: level => Math.round(base * grow ** level),
    desc: level => text(value(level)),
});
export const SKILLS = [
    skill('ertrag', 'Ertragreiche Linie', 20, 4, 1.24, l => 1 + 0.15 * l, v => `Alle Erträge x${de(v)}`),
    skill('tempo', 'Schnelle Triebe', 15, 5, 1.28, l => 1 + 0.06 * l, v => `Pflege geht x${de(v)} so schnell`),
    skill('offline', 'Nachtwurzler', 10, 3, 1.28, l => 2 + l, v => `Der Laden läuft bis zu ${v} Std. ohne dich weiter`),
    skill('goldbluete', 'Goldpollen', 10, 4, 1.3, l => 1 + 0.2 * l, v => `Goldblüten bringen x${de(v)} und kommen öfter`),
    skill('boost', 'Langer Atem', 8, 4, 1.3, l => 90 + 20 * l, v => `Der Boost hält ${v} Sekunden`),
    skill('startkapital', 'Nandos Sparstrumpf', 10, 3, 1.3, l => l, v => v ? `Startgeld Stufe ${v} in jedem neuen Laden` : 'Startgeld in jedem neuen Laden'),
    skill('vip', 'Gästeliste', 10, 5, 1.3, l => 0.03 + 0.01 * l, v => `${pct(v)} der Kunden sind VIPs`),
];

// Hüte. Nur der getragene Hut wirkt.
export const HATS = [
    { id: 'cap', name: 'Schiefe Cap', cost: 5, effect: { type: 'walk', mul: 1.1 }, desc: 'Alle laufen 10 % schneller' },
    { id: 'beanie', name: 'Strickmütze', cost: 10, effect: { type: 'profit', mul: 1.15 }, desc: 'Erträge +15 %' },
    { id: 'stroh', name: 'Strohhut', cost: 18, effect: { type: 'speed', mul: 1.15 }, desc: 'Pflege 15 % schneller' },
    { id: 'koch', name: 'Kochmütze', cost: 28, effect: { type: 'tips', chance: 0.12 }, desc: '12 % mehr Chance auf Trinkgeld' },
    { id: 'zylinder', name: 'Zylinder', cost: 40, effect: { type: 'vip', chance: 0.05 }, desc: '5 % mehr VIP-Kunden' },
    { id: 'wikinger', name: 'Wikingerhelm', cost: 55, effect: { type: 'profit', mul: 1.35 }, desc: 'Erträge +35 %' },
    { id: 'kapitaen', name: 'Kapitänsmütze', cost: 75, effect: { type: 'offline', mul: 1.5 }, desc: 'Offline-Einnahmen +50 %' },
    { id: 'pilz', name: 'Pilzhut', cost: 95, effect: { type: 'golden', mul: 2 }, desc: 'Goldblüten bringen doppelt' },
    { id: 'astro', name: 'Raumhelm', cost: 130, effect: { type: 'speed', mul: 1.4 }, desc: 'Pflege 40 % schneller' },
    { id: 'krone', name: 'Nandos Krone', cost: 200, effect: { type: 'profit', mul: 2 }, desc: 'Erträge x2' },
];

// Auftragsvorlagen. goal(locIndex) = Ziel, {n} Zahl, {p} Sorte.
export const QUESTS = [
    { type: 'serve', icon: 'customers', text: 'Mach {n} Kunden glücklich', goal: l => 12 + 6 * l, reward: 2 },
    { type: 'harvest', icon: 'grower', text: 'Ernte {n}x {p}', goal: l => 12 + 5 * l, reward: 2 },
    { type: 'level', icon: 'upgrade', text: 'Bring {p} auf Stufe {n}', reward: 2 },
    { type: 'levels', icon: 'plus', text: 'Kauf {n} Beetstufen', goal: l => 12 + 5 * l, reward: 2 },
    { type: 'upgrade', icon: 'upgrade', text: 'Kauf {n} Upgrades', goal: l => l < 1 ? 1 : 2, reward: 2 },
    { type: 'golden', icon: 'golden', text: 'Fang {n} Goldblüten', goal: l => l < 2 ? 1 : 2, reward: 3 },
    { type: 'vip', icon: 'vip', text: 'Bediene {n} VIP-Kunden', goal: l => l < 2 ? 1 : 2, reward: 3 },
    { type: 'earn', icon: 'coin', text: 'Nimm {n} ein', reward: 2 },
];

// Goldsamen beim Umzug.
export const moveSeeds = (locIndex, round) => 4 + 2 * locIndex + 4 * round;

// Nandos Sprüche: je Ereignis eine Auswahl.
export const NANDO = {
    unlock: [
        'Neues Beet, neues Glück. Sprich mit der Erde, sobrino, sie hört besser zu als mein Bruder.',
        'Muy bien. Noch eine Sorte, noch eine Ausrede, früh aufzustehen.',
        'Schau, wie sie sich streckt. Genau wie du früher beim Abendessen.',
    ],
    milestone: [
        '¡Eso es! Das Beet wächst dir über den Kopf. Im guten Sinn.',
        'So sieht Handwerk aus. Ich schaue nur zu und bin stolz.',
        'Qualität, sobrino. Die riecht man bis zur Straße.',
    ],
    hire: [
        'Neue Hände im Laden. Sei nett zu ihnen, dann sind sie nett zu den Pflanzen.',
        'Delegieren, sobrino. Das schwerste Wort, das ich je gelernt habe.',
        'Bezahl pünktlich. Und zeig ihnen, wo der Kaffee steht.',
    ],
    golden: [
        '¡Mira! Eine Goldblüte. Schnell antippen, die ist schüchtern.',
        'Gold am Beet! Nicht staunen, zugreifen.',
    ],
    vip: [
        'Der mit dem Stern zahlt gut. Lächeln, sobrino. Nein, normaler.',
        'Wichtiger Besuch. Die Schürze sitzt schief.',
    ],
    boost: [
        '¡Vamos! Jetzt wird doppelt kassiert.',
        'Ärmel hoch. Ich halte so lange den Stuhl warm.',
    ],
    quest: [
        'Ich hätte da eine Kleinigkeit für dich. Nur eine. Vorerst.',
        'Erledigt? Dann hol dir deine Goldsamen, versprochen ist versprochen.',
    ],
    canMove: [
        'Du hast genug beisammen, sobrino. Ich hätte da einen größeren Laden im Auge.',
        'Pack die Gießkanne ein. Wenn du willst, ziehen wir um.',
    ],
    move: [
        'Schlüssel gedreht, Licht an. Willkommen im neuen Laden.',
        'Umziehen heißt neu anfangen. Aber mit besseren Schuhen.',
    ],
    round: [
        'Zurück in der Garage. Alles größer, alles teurer, und du viel klüger. ¡Otra vez!',
    ],
    offline: [
        'Du hast geschlafen, der Laden nicht. Hier ist die Kasse.',
        'Da bist du ja. Ich habe aufgepasst. Meistens.',
    ],
    hat: [
        'Steht dir. Ich hatte früher auch so einen. Ohne Löcher sogar.',
    ],
    idle: [
        'Geduld, sobrino. Pflanzen kann man nicht anschreien. Ich habe es versucht.',
        'Ein sauberer Laden ist ein guter Laden. Hat mein Vater immer gesagt.',
        'Wer hektisch gießt, hat nasse Schuhe. Tranquilo.',
        'Rechne nicht jeden Taler nach. Nur jeden zweiten.',
    ],
};
