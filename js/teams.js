// Vereine und Kader, Saison 2026/27. Quelle der Namen und Nummern: Kaderlisten der Sportschau (Stand Dezember 2026).
// Keine Logos, keine Fotos. Wappen im Spiel sind eigene Monogramme in Vereinsfarben.
// Reihenfolge der Startsieben: LA, RL, RM, RR, RA, KM, TW. Links und rechts sind teils angenommen.
// Spielwerte (OVR) sind eigene Schätzungen für das Spiel, keine offiziellen Daten.

export const POS = ['LA', 'RL', 'RM', 'RR', 'RA', 'KM', 'TW'];

export const COUNTRIES = [
  { id: 'de', name: 'Deutschland', flag: ['#111', '#d00', '#fc0'], dir: 'h', league: '1. Bundesliga' },
  { id: 'fr', name: 'Frankreich', flag: ['#0055a4', '#fff', '#ef4135'], dir: 'v', league: 'Starligue · Auswahl' },
  { id: 'dk', name: 'Dänemark', css: 'linear-gradient(#fff,#fff) 36% 0/14% 100% no-repeat,linear-gradient(#fff,#fff) 0 50%/100% 22% no-repeat,#c8102e', flag: ['#c8102e', '#fff', '#c8102e'], dir: 'v', league: 'Håndboldligaen · Auswahl' },
  { id: 'es', name: 'Spanien', flag: ['#aa151b', '#f1bf00', '#aa151b'], dir: 'h', league: 'Liga ASOBAL · Auswahl' },
  { id: 'hu', name: 'Ungarn', flag: ['#ce2939', '#fff', '#477050'], dir: 'h', league: 'NB I · Auswahl' },
  { id: 'pl', name: 'Polen', css: 'linear-gradient(to bottom,#fff 50%,#dc143c 50%)', flag: ['#fff', '#fff', '#dc143c'], dir: 'h', league: 'Superliga · Auswahl' },
  { id: 'pt', name: 'Portugal', css: 'linear-gradient(to right,#060 40%,#f00 40%)', flag: ['#006600', '#ff0000', '#ff0000'], dir: 'v', league: 'Andebol 1 · Auswahl' },
  { id: 'nat', name: 'Nationalteam', flag: ['#111', '#d00', '#fc0'], dir: 'h', league: 'Deutschland · WM-Aufgebot 2027' }
];

// Bekannte Spieler mit eigenem Schätzwert, alle anderen werden aus der Teamstärke abgeleitet
const STARS = {
  'Mathias Gidsel': 97, 'Dika Mem': 95, 'Emil Nielsen': 94, 'Simon Pytlick': 93, 'Gisli Kristjánsson': 92, 'Ómar Ingi Magnússon': 92, 'Andreas Wolff': 92,
  'Niklas Landin': 91, 'Sander Sagosen': 91, 'Ludovic Fabregas': 91, 'Nedim Remili': 91, 'Martim Costa': 91, 'Juri Knorr': 90, 'Felix Claar': 90, 'Elohim Prandi': 90,
  'Luc Steins': 90, 'Johannes Golla': 90, 'Magnus Saugstrup Jensen': 90, 'Elias Ellefsen á Skipagøtu': 90, 'Aleix Gómez': 90, 'Francisco Costa': 90, 'Gonzalo Pérez de Vargas': 90,
  'Julian Köster': 89, 'Hugo Descat': 89, 'Emil Jakobsen': 89, 'Dejan Milosavljev': 89, 'Luka Cindrić': 89, 'Lukas Mertens': 88, 'Jannik Kohlbacher': 88, 'Andreas Palicka': 88,
  'Mads Hoxer': 88, 'Artsem Karalek': 88, 'Aleks Vlah': 88, 'Lukas Jørgensen': 88, 'Nicolas Tournat': 88, 'Alex Dujshebaev': 88, 'David Späth': 87, 'Dominik Kuzmanović': 87,
  'Rodrigo Corrales': 87, 'Viktor Hallgrímsson': 87, 'Szymon Sićko': 87, 'Dylan Nahi': 87, 'Marko Grgic': 87, 'Hendrik Pekeler': 87, 'Renars Uscins': 87, 'Magnus Landin Jacobsen': 87,
  'Kamil Syprzak': 87, 'Yahia Omar': 87, 'Lukas Zerbe': 86, 'Timo Kastening': 86, 'Justus Fischer': 86, 'Constantin Möstl': 86, 'Dani Baijens': 86, 'Dainis Krištopāns': 86,
  'Nebojša Simić': 86, 'Blaž Blagotinšek': 86, 'Simon Hald': 86, 'Jonathan Carlsbogård': 86, "Timothey N'Guessan": 86, 'Emil Madsen': 86, 'Domen Makuc': 86, 'Albin Lagergren': 86,
  'Mijajlo Marsenić': 86, 'Max Darj': 86, 'Kay Smits': 86, 'Arkadiusz Moryto': 86, 'Thibaud Briet': 86, 'Sergey Hernández': 88, 'Domagoj Duvnjak': 85, 'Tim Freihöfer': 85,
  'Matthes Langhoff': 85, 'Nils Lichtlein': 85, 'Sebastian Heymann': 85, 'Niclas Kirkeløkke': 85, 'Benjamin Burić': 85, 'Marcel Schiller': 85, 'Viggó Kristjánsson': 85,
  'Petar Cikusa Jelicic': 85, 'Miro Schluroff': 85, 'Elliði Snær Viðarsson': 85, 'Rune Dahmke': 85, 'Harald Reinkind': 85, 'Eric Johansson': 85, 'Daniel Pettersson': 85,
  'Elvar Örn Jónsson': 85, 'Domen Novak': 85, 'Lasse Møller': 85, 'Tobias Grøndahl': 85, 'Orri Freyr Þorkelsson': 85, 'Mamadou Gassama': 85, 'Manuel Zehnder': 85, 'Óli Mittun': 85,
  'Kevin Møller': 85, 'Kai Häfner': 84, 'Tim Suton': 84, 'Jacob Lassen': 84, 'Aaron Mensing': 84, 'Ian Barrufet Torrebejano': 84, 'Hákun av Teigum': 84, 'Fabian Wiede': 84,
  'Bertram Obling': 84, 'Philipp Weber': 84, 'Silvio Heinevetter': 80
};

function hash(s) { let h = 7; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return h; }
function parse(list, rating, bench) {
  return list.split(';').map(e => {
    const [a, short] = e.trim().split('|'), sp = a.indexOf(' '), num = a.slice(0, sp), name = a.slice(sp + 1);
    const base = Math.round(rating - 6 + (hash(name) % 7) - (bench ? 3 : 0));
    return { num: +num, name, short: short || name.split(' ').slice(-1)[0], ovr: Math.max(62, Math.min(99, STARS[name] || base)) };
  });
}
const T = (id, country, name, abbr, rating, main, trim, num, start, bench) => {
  const light = main === '#f4f4f4';
  const t = { id, country, name, abbr, rating, kit: { main, trim, num }, alt: light ? { main: '#17181c', trim: '#f4f4f4', num: '#ffffff' } : { main: '#f4f4f4', trim: main, num: main },
    start: parse(start, rating, false), bench: parse(bench, rating, true) };
  const s = t.start, avg = a => Math.round(a.reduce((x, p) => x + p.ovr, 0) / a.length);
  t.att = avg(s.slice(0, 6)); t.def = Math.round((avg([s[1], s[2], s[3], s[5]]) * 2 + rating) / 3); t.gk = s[6].ovr; t.ovr = Math.round((t.att * 2 + t.def * 2 + t.gk) / 5);
  return t;
};

export const TEAMS = [
  // Nationalteam Deutschland: Aufgebot für die WM 2027 (Nominierung vom 14.12.2026). Rückennummern aus der offiziellen Kaderliste der EHF zur EM 2026;
  // Niklas Theiß steht dort nicht und fehlt deshalb hier. Ob bei der WM dieselben Nummern getragen werden, ist nicht belegt.
  T('ger', 'nat', 'Deutschland', 'GER', 90, '#f4f4f4', '#141414', '#141414', '36 Lukas Mertens;18 Julian Köster;15 Juri Knorr;23 Renars Uscins;17 Lukas Zerbe;4 Johannes Golla;33 Andreas Wolff', '1 David Späth;71 Marko Grgic;3 Nils Lichtlein;32 Franz Semper;2 Tim Freihöfer;14 Mathis Häseler;80 Jannik Kohlbacher;54 Justus Fischer;5 Miro Schluroff;13 Matthes Langhoff;30 Tom Kiesler;12 Lasse Ludwig'),
  T('scm', 'de', 'SC Magdeburg', 'SCM', 92, '#14a04f', '#d5202a', '#ffffff', '22 Lukas Mertens;7 Felix Claar;10 Gisli Kristjánsson;14 Ómar Ingi Magnússon;11 Daniel Pettersson;23 Magnus Saugstrup Jensen|Saugstrup;1 Dominik Kuzmanović', '12 Matej Mandić;19 Elvar Örn Jónsson;21 Albin Lagergren;20 Philipp Weber;15 Antonio Serradilla;6 Matthias Musche;54 Oscar Bergendahl'),
  T('fbe', 'de', 'Füchse Berlin', 'FBE', 90, '#0c5c3a', '#ffffff', '#ffffff', '20 Tim Freihöfer;25 Matthes Langhoff;15 Tobias Grøndahl;19 Mathias Gidsel;34 Hákun av Teigum|av Teigum;93 Mijajlo Marsenić;1 Lasse Ludwig', '12 Andreas Palicka;17 Nils Lichtlein;3 Fabian Wiede;9 Frederik Simak;14 Aitor Arino;6 Leo Prantner;5 Max Darj'),
  T('sgf', 'de', 'SG Flensburg-Handewitt', 'SGF', 89, '#12327a', '#e02a2a', '#ffffff', '31 Emil Jakobsen;2 Simon Pytlick;64 Lasse Møller;5 Niclas Kirkeløkke;63 Domen Novak;43 Blaž Blagotinšek;1 Benjamin Burić', '30 Simon Möller;17 Marko Grgic;44 Aymeric Minne;23 Kent Robin Tønnesen;27 Aksel Horgen;14 Emil Siersbaek Bergholt|Bergholt;41 Arnar Freyr Arnarsson'),
  T('thw', 'de', 'THW Kiel', 'THW', 88, '#f4f4f4', '#141414', '#141414', '23 Rune Dahmke;7 Julian Köster;71 Elias Ellefsen á Skipagøtu|á Skipagøtu;11 Emil Madsen;24 Lukas Zerbe;61 Hendrik Pekeler;33 Andreas Wolff', '1 Gonzalo Pérez de Vargas|Pérez de Vargas;4 Domagoj Duvnjak;35 Domen Makuc;21 Eric Johansson;6 Harald Reinkind;74 Vincent Büchner;3 Jarnes Faust;93 Veron Načinović'),
  T('vfl', 'de', 'VfL Gummersbach', 'VFL', 86, '#1e56d8', '#ffffff', '#ffffff', '6 Miloš Vujović;15 Miro Schluroff;10 Alex Dujshebaev;31 Kay Smits;8 Lukas Blohme;4 Elliði Snær Viðarsson;16 Bertram Obling', '1 Ignacio Biosca;30 Tom Kiesler;20 Ludvig Hallbäck;14 Teitur Örn Einarsson;5 Tilen Kodrin;11 Mathis Häseler;27 Kristjan Horžen'),
  T('tbv', 'de', 'TBV Lemgo Lippe', 'TBV', 85, '#2a7de1', '#ffffff', '#ffffff', "4 Samuel Zehnder;23 Tim Suton;9 Christian O'Sullivan;25 Niels Versteijnen;14 Bobby Schagen;22 Adam Nyfjäll;1 Constantin Möstl", '94 Domenico Ebner;2 Lukas Hutecek;3 Nicolai Theilinger;26 Janis Pavels Valkovskis|Valkovskis;21 Leve Carstensen;24 Joel Willecke'),
  T('mtm', 'de', 'MT Melsungen', 'MTM', 85, '#d81f2a', '#ffffff', '#ffffff', '7 David Mandić;33 Aaron Mensing;6 Erik Balenciaga;10 Dainis Krištopāns;73 Timo Kastening;14 Johannes Golla;16 Nebojša Simić', '32 Kristóf Palasics;24 Daniel Dujshebaev;4 Nikolaj Enderleit;25 Olle Forsell-Schefvert;19 Reynir Stefánsson;11 Dimitri Ignatow;2 Rubén Marchán'),
  T('rnl', 'de', 'Rhein-Neckar Löwen', 'RNL', 84, '#f6c915', '#1c3f94', '#1c3f94', '8 Tim Nothdurft;45 Halil Jaganjac;77 Dani Baijens;9 Jacob Lassen;19 Marius Steinhauser;80 Jannik Kohlbacher;29 David Späth', '20 Mike Jensen;35 Kentin Mahé;25 Haukur Thrastarson;78 Edwin Aspenback;14 Gino Steenaerts;11 Niclas Mierzwa;21 Aron Seesing'),
  T('han', 'de', 'TSV Hannover-Burgdorf', 'HAN', 83, '#1f7a3d', '#ffffff', '#ffffff', '17 August Pedersen;22 Marian Michalczik;7 Leif Tissier;10 Renars Uscins;48 Sigvaldi Guðjónsson;54 Justus Fischer;16 Simon Gade', '35 Joel Birlehm;11 Sebastian Heymann;9 Vilhelm Poulsen;26 Jonathan Edvardsson;39 Lukas Stutzke;56 Hannes Feise;55 Tim Zechel'),
  T('fag', 'de', 'Frisch Auf Göppingen', 'FAG', 81, '#0a8a3a', '#ffffff', '#ffffff', '24 Marcel Schiller;27 Oskar Sunnefeldt;23 Ole Pregler;22 Erik Persson;5 Rutger ten Velde|ten Velde;33 Ýmir Örn Gíslason;12 Kristian Sæverås', '1 Julian Buchele;7 Victor Kløve;42 Martin Hanne;2 Oskar Neudeck;17 Tim Goßner;25 Ludvig Aström'),
  T('hch', 'de', 'Handball Club Hamburg', 'HCH', 80, '#14213d', '#e63946', '#ffffff', '22 Noah Beyer;23 Einar Ólafsson;6 Elias Kofler;11 Nicolaj Jorgensen;21 Frederik Andersen;81 Martin Hernes Hovde|Hovde;16 Robin Haug', '74 Leon Nowottny;15 Dominik Axmann;33 Moritz Sauter;2 Toma Gadza;55 Azat Valiullin;17 Kaj Geenen;42 Jan Schmidt'),
  T('tvb', 'de', 'TVB Stuttgart', 'TVB', 79, '#1a4fa0', '#ffffff', '#ffffff', '25 Patrick Zieker;5 Philipp Ahouansou;3 Max Häfner;34 Kai Häfner;7 Kasper Lien;17 Samuel Röthlisberger;1 Mateusz Kornecki', '21 Jorick Pol;70 Mohamed Darmoul;39 Malte Donker;30 Marco Mengon;15 Simone Mengon;57 Jakob Nigg;27 Philipp Meyer'),
  T('hce', 'de', 'HC Erlangen', 'HCE', 79, '#c8102e', '#111111', '#ffffff', '21 Christopher Bissel;6 Marek Nissen;8 Sander Øverjordet;73 Viggó Kristjánsson;44 Christoph Steinert;77 Maciej Gębala;96 Khalifa Ghedbane', '99 Tin Herceg;4 Andri Rúnarsson;3 Lars Genz;2 Frieder Bandlow;95 Tim Gömmel;9 Philipp Senft;18 Sebastian Firnhaber'),
  T('eis', 'de', 'ThSV Eisenach', 'EIS', 79, '#1d4f9c', '#ffffff', '#ffffff', '11 Gian Attenhofer;30 Dominik Solák;44 Stephan Seitz;22 Felix Aellen;21 Moritz Ende;14 Peter Walz;1 Matija Spikic', '12 Silvio Heinevetter;41 Vukašin Antonijevic;3 Oskar Joelsson;66 Jannis Schneibel;4 Elias Scholtes;15 David Móré;52 Justin Kurch'),
  T('wet', 'de', 'HSG Wetzlar', 'WET', 78, '#17a34a', '#ffffff', '#ffffff', '20 Cyrill Akakpo;19 Doruk Pehlivan;7 Dominik Mappes;9 Niklas Theiß;23 Martí Soler;11 Petter Øverby;16 László Bartucz', '1 Bart Ravensbergen;32 Nikolaj Laesø;13 Tomáš Piroch;22 Jona Schoch;5 Tristan Kirschner;79 Ahmed Nafea;10 Josip Simic'),
  T('bhc', 'de', 'Bergischer HC', 'BHC', 78, '#2256a8', '#ffffff', '#ffffff', '7 Lukas Becher;14 Gerdas Babarskas;19 Tomáš Babák;23 Janik Schrader;18 Yannick Fraatz;15 Lars Kooij;1 Christopher Rudeck', '16 Louis Oberosler;10 Fynn Hangstein;8 Nico Schöttle;53 Soeren Steinhaus;77 Johannes Wasielewski;46 Julian Fuchs;28 Tom Bergner'),
  T('hbw', 'de', 'HBW Balingen-Weilstetten', 'HBW', 76, '#005ca9', '#ffd500', '#ffd500', '4 Tim Ruggiero-Matthes;55 Csaba Leimeter;7 Elias Huber;94 Georg Pöhle;30 Sascha Pfattheicher;28 Tobias Heinzelmann;1 Vladimir Cupara', '12 Daniel Rebmann;8 Magnus Grupe;34 Yonatan Dayan;21 Till Wente;24 Elias Fügel;20 Mischa Locher;11 Bennet Strobel'),
  T('bbm', 'de', 'SG BBM Bietigheim', 'BBM', 76, '#0e9f6e', '#ffffff', '#ffffff', "31 Alexander Pfeifer;3 Nikola Vlahovic;10 Jonas Josef;33 Djibril M'Bengue;29 Moritz Strosack;18 Fabian Wiederstein;12 Martin Tomovski", '96 Jan Hrdlicka;7 Dominik Claus;61 Mathias Larson;23 Marcus Norrbrink;24 Maxim Orlov;41 Till Hermann;36 Jonathan Fischer'),
  T('psg', 'fr', 'Paris Saint-Germain', 'PSG', 90, '#0a1f44', '#da291c', '#ffffff', '22 Emil Mellegård;15 Elohim Prandi;17 Luc Steins;13 Yahia Omar;23 Ferran Solé;28 Kamil Syprzak;2 Rodrigo Corrales', '3 Mikkel Møller Løvkvist|Løvkvist;10 Mateo Maraš;9 Simen Ulstad Lyse|Lyse;14 Wallem Peleka;19 Bjarki Már Elísson;21 Sebastian Karlsson;25 Luka Karabatić'),
  T('nan', 'fr', 'HBC Nantes', 'HBC', 88, '#5b2a86', '#ffffff', '#ffffff', '4 Mateja Dodic;3 Thibaud Briet;9 Ian Tarrafeta;14 Imanol Garciandia;19 Kauldi Odriozola;11 Nicolas Tournat;1 Ivan Pešić', '16 Christoffer Bonde;2 Romain Lagarde;10 Rok Ovniček;18 Ayoub Abdi;7 Ihor Turchenko;17 Noam Leopold;15 Matej Gaber'),
  T('aal', 'dk', 'Aalborg Håndbold', 'AAL', 91, '#c8102e', '#ffffff', '#ffffff', '19 Magnus Landin Jacobsen|M. Landin;5 Sander Sagosen;21 Juri Knorr;14 Mads Hoxer;18 Tobias Nielsen;11 Simon Hald;1 Niklas Landin|N. Landin', '12 Fabian Norsten;3 Lukas Nilsson;7 Thomas Sommer Arnoldsen|Arnoldsen;9 Patrick Helland Anderson|Anderson;17 Alexander Blonz;4 Patrick Larsen;20 Felix Möller'),
  T('gog', 'dk', 'GOG Håndbold', 'GOG', 84, '#ffd200', '#d0021b', '#d0021b', '10 Lucas Pellas;78 Óli Mittun;8 Manuel Zehnder;79 Emil Tonnesen;15 Kasper Jacobsen;4 Andreas Magaard;1 Kevin Møller', '12 Frederik Wolff;3 Nicolai Pedersen;7 Lasse Vilhelmsen;27 Oskar Jakobsen;17 William Dalby;33 Isak Persson;13 Lasse Balstad'),
  T('fcb', 'es', 'FC Barcelona', 'FCB', 94, '#a50044', '#004d98', '#ffd23a', "83 Ian Barrufet Torrebejano|Barrufet;19 Timothey N'Guessan;88 Petar Cikusa Jelicic|P. Cikusa;10 Dika Mem;20 Aleix Gómez;72 Ludovic Fabregas;1 Viktor Hallgrímsson", '25 Sergey Hernández;9 Jonathan Carlsbogård;11 Djordje Cikusa Jilicic|D. Cikusa;3 Janus Smárason;18 Blaž Janc;6 Daniel Fernández;82 Luis Diogo De Sousa Frade|Frade'),
  T('vkc', 'hu', 'Veszprém KC', 'VKC', 92, '#d3122a', '#ffffff', '#ffffff', '9 Hugo Descat;15 Ahmed Hesham;25 Luka Cindrić;29 Nedim Remili;91 Bence Imre;42 Lukas Jørgensen;12 Emil Nielsen', '1 Mikael Appelgren;5 Ivan Martinović;44 Stefan Dodić;23 Patrik Ligetvári;32 Yanis Lenne;46 Dragan Pechmalbec;80 Ahmed Mesilhy'),
  T('ksk', 'pl', 'KS Kielce', 'KSK', 89, '#ffd500', '#003a8c', '#003a8c', '99 Dylan Nahi;9 Szymon Sićko;88 Aleks Vlah;10 Luka Lovre Klarica|Klarica;23 Arkadiusz Moryto;50 Artsem Karalek;96 Dejan Milosavljev', '1 Adam Morawski;13 Julien Bos;42 Hassan Kaddah;4 Piotr Jędraszczyk;11 Benoît Kounkoud;5 Michał Olejniczak;97 Théo Monar'),
  T('scp', 'pt', 'Sporting CP', 'SCP', 89, '#008057', '#ffffff', '#ffffff', '17 Orri Freyr Þorkelsson;79 Martim Costa|M. Costa;7 Natán Suárez;6 Francisco Costa|F. Costa;19 Mamadou Gassama;2 Edney Oliveira;20 André Kristensen', '92 Mohamed Aly;13 Salvador Salvador;3 Emil Berlin;8 Jan Gurri Aregay|Gurri;22 Diogo Branquinho;5 Carlos Álvarez;44 Christian Moga')
];

function rgb(h) { const n = parseInt(h.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
function dist(a, b) { const x = rgb(a), y = rgb(b); return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]); }
export function pickKits(home, away) {
  const hk = home.kit; let ak = away.kit;
  if (dist(hk.main, ak.main) < 130) ak = away.alt;
  if (dist(hk.main, ak.main) < 130) ak = { main: '#17181c', trim: away.kit.main, num: '#ffffff' };
  return [hk, ak];
}

// Eigenes Wappen: Schild in Vereinsfarben mit Kürzel. Kein Vereinslogo.
export function crest(t, size) {
  const m = t.kit.main, tr = t.kit.trim, light = rgb(m)[0] * 0.3 + rgb(m)[1] * 0.59 + rgb(m)[2] * 0.11 > 150, tx = light ? '#14161b' : '#ffffff';
  return `<svg viewBox="0 0 60 68" width="${size}" height="${Math.round(size * 68 / 60)}" aria-hidden="true"><path d="M30 2 56 9v25c0 16-11 26-26 32C15 60 4 50 4 34V9z" fill="${m}" stroke="${tr}" stroke-width="3.5"/><path d="M8 20h44v6H8z" fill="${tr}" opacity=".9"/><text x="30" y="48" text-anchor="middle" font-family="Big Shoulders Display,Arial Narrow,sans-serif" font-weight="900" font-size="19" fill="${tx}">${t.abbr}</text></svg>`;
}
