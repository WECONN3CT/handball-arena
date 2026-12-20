// Vereine und Kader, Saison 2026/27. Quelle: Kaderlisten der Sportschau (Stand Dezember 2026).
// Nur Namen, Nummern und Trikotfarben. Keine Logos, keine Fotos.
// Reihenfolge der Startsieben: LA, RL, RM, RR, RA, KM, TW
// Die Zuordnung links/rechts im Rückraum und auf Außen ist eine Annahme und lässt sich hier ändern.

const P = (num, name, short) => ({ num, name, short: short || name.split(' ').slice(-1)[0] });

export const TEAMS = [
  {
    id: 'scm', name: 'SC Magdeburg', abbr: 'SCM', city: 'Magdeburg', rating: 92,
    kit: { main: '#14a04f', trim: '#d5202a', num: '#ffffff' }, alt: { main: '#f4f4f4', trim: '#14a04f', num: '#14a04f' },
    start: [P(22, 'Lukas Mertens'), P(7, 'Felix Claar'), P(10, 'Gisli Kristjánsson'), P(14, 'Ómar Ingi Magnússon'), P(11, 'Daniel Pettersson'), P(23, 'Magnus Saugstrup Jensen', 'Saugstrup'), P(1, 'Dominik Kuzmanović')],
    bench: [P(12, 'Matej Mandić'), P(19, 'Elvar Örn Jónsson'), P(21, 'Albin Lagergren'), P(20, 'Philipp Weber'), P(15, 'Antonio Serradilla'), P(6, 'Matthias Musche'), P(54, 'Oscar Bergendahl')]
  },
  {
    id: 'fbe', name: 'Füchse Berlin', abbr: 'FBE', city: 'Berlin', rating: 90,
    kit: { main: '#0c5c3a', trim: '#ffffff', num: '#ffffff' }, alt: { main: '#f4f4f4', trim: '#0c5c3a', num: '#0c5c3a' },
    start: [P(20, 'Tim Freihöfer'), P(25, 'Matthes Langhoff'), P(15, 'Tobias Grøndahl'), P(19, 'Mathias Gidsel'), P(34, 'Hákun av Teigum', 'av Teigum'), P(93, 'Mijajlo Marsenić'), P(1, 'Lasse Ludwig')],
    bench: [P(12, 'Andreas Palicka'), P(17, 'Nils Lichtlein'), P(3, 'Fabian Wiede'), P(9, 'Frederik Simak'), P(14, 'Aitor Arino'), P(6, 'Leo Prantner'), P(5, 'Max Darj')]
  },
  {
    id: 'sgf', name: 'SG Flensburg-Handewitt', abbr: 'SGF', city: 'Flensburg', rating: 89,
    kit: { main: '#12327a', trim: '#e02a2a', num: '#ffffff' }, alt: { main: '#f4f4f4', trim: '#12327a', num: '#12327a' },
    start: [P(31, 'Emil Jakobsen'), P(2, 'Simon Pytlick'), P(64, 'Lasse Møller'), P(5, 'Niclas Kirkeløkke'), P(63, 'Domen Novak'), P(43, 'Blaž Blagotinšek'), P(1, 'Benjamin Burić')],
    bench: [P(30, 'Simon Möller'), P(17, 'Marko Grgic'), P(44, 'Aymeric Minne'), P(23, 'Kent Robin Tønnesen'), P(27, 'Aksel Horgen'), P(14, 'Emil Siersbaek Bergholt', 'Bergholt'), P(41, 'Arnar Freyr Arnarsson')]
  },
  {
    id: 'vfl', name: 'VfL Gummersbach', abbr: 'VFL', city: 'Gummersbach', rating: 86,
    kit: { main: '#1e56d8', trim: '#ffffff', num: '#ffffff' }, alt: { main: '#f4f4f4', trim: '#1e56d8', num: '#1e56d8' },
    start: [P(6, 'Miloš Vujović'), P(15, 'Miro Schluroff'), P(10, 'Alex Dujshebaev'), P(31, 'Kay Smits'), P(8, 'Lukas Blohme'), P(4, 'Elliði Snær Viðarsson'), P(16, 'Bertram Obling')],
    bench: [P(1, 'Ignacio Biosca'), P(30, 'Tom Kiesler'), P(20, 'Ludvig Hallbäck'), P(14, 'Teitur Örn Einarsson'), P(5, 'Tilen Kodrin'), P(11, 'Mathis Häseler'), P(27, 'Kristjan Horžen')]
  },
  {
    id: 'thw', name: 'THW Kiel', abbr: 'THW', city: 'Kiel', rating: 87,
    kit: { main: '#f4f4f4', trim: '#141414', num: '#141414' }, alt: { main: '#17181c', trim: '#f4f4f4', num: '#ffffff' },
    start: [P(23, 'Rune Dahmke'), P(7, 'Julian Köster'), P(71, 'Elias Ellefsen á Skipagøtu', 'á Skipagøtu'), P(11, 'Emil Madsen'), P(24, 'Lukas Zerbe'), P(61, 'Hendrik Pekeler'), P(33, 'Andreas Wolff')],
    bench: [P(1, 'Gonzalo Pérez de Vargas', 'Pérez de Vargas'), P(4, 'Domagoj Duvnjak'), P(35, 'Domen Makuc'), P(21, 'Eric Johansson'), P(6, 'Harald Reinkind'), P(74, 'Vincent Büchner'), P(3, 'Jarnes Faust'), P(93, 'Veron Načinović')]
  },
  {
    id: 'tbv', name: 'TBV Lemgo Lippe', abbr: 'TBV', city: 'Lemgo', rating: 85,
    kit: { main: '#2a7de1', trim: '#ffffff', num: '#ffffff' }, alt: { main: '#f4f4f4', trim: '#2a7de1', num: '#2a7de1' },
    start: [P(4, 'Samuel Zehnder'), P(23, 'Tim Suton'), P(9, "Christian O'Sullivan"), P(25, 'Niels Versteijnen'), P(14, 'Bobby Schagen'), P(22, 'Adam Nyfjäll'), P(1, 'Constantin Möstl')],
    bench: [P(94, 'Domenico Ebner'), P(2, 'Lukas Hutecek'), P(3, 'Nicolai Theilinger'), P(26, 'Janis Pavels Valkovskis', 'Valkovskis'), P(21, 'Leve Carstensen'), P(24, 'Joel Willecke')]
  },
  {
    id: 'mtm', name: 'MT Melsungen', abbr: 'MTM', city: 'Melsungen', rating: 85,
    kit: { main: '#d81f2a', trim: '#ffffff', num: '#ffffff' }, alt: { main: '#f4f4f4', trim: '#d81f2a', num: '#d81f2a' },
    start: [P(7, 'David Mandić'), P(33, 'Aaron Mensing'), P(6, 'Erik Balenciaga'), P(10, 'Dainis Krištopāns'), P(73, 'Timo Kastening'), P(14, 'Johannes Golla'), P(16, 'Nebojša Simić')],
    bench: [P(32, 'Kristóf Palasics'), P(24, 'Daniel Dujshebaev'), P(4, 'Nikolaj Enderleit'), P(25, 'Olle Forsell-Schefvert'), P(19, 'Reynir Stefánsson'), P(11, 'Dimitri Ignatow'), P(2, 'Rubén Marchán')]
  },
  {
    id: 'rnl', name: 'Rhein-Neckar Löwen', abbr: 'RNL', city: 'Mannheim', rating: 84,
    kit: { main: '#f6c915', trim: '#1c3f94', num: '#1c3f94' }, alt: { main: '#1c3f94', trim: '#f6c915', num: '#f6c915' },
    start: [P(8, 'Tim Nothdurft'), P(13, 'Sebastian Heymann'), P(77, 'Dani Baijens'), P(9, 'Jacob Lassen'), P(19, 'Marius Steinhauser'), P(80, 'Jannik Kohlbacher'), P(29, 'David Späth')],
    bench: [P(20, 'Mike Jensen'), P(35, 'Kentin Mahé'), P(25, 'Haukur Thrastarson'), P(45, 'Halil Jaganjac'), P(14, 'Gino Steenaerts'), P(11, 'Niclas Mierzwa'), P(21, 'Aron Seesing')]
  }
];

export const POS = ['LA', 'RL', 'RM', 'RR', 'RA', 'KM', 'TW'];

// Farbabstand, damit sich Heim- und Gasttrikot nicht gleichen
function rgb(h) { const n = parseInt(h.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
function dist(a, b) { const x = rgb(a), y = rgb(b); return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]); }
export function pickKits(home, away) {
  const hk = home.kit;
  let ak = away.kit;
  if (dist(hk.main, ak.main) < 120) ak = away.alt;
  if (dist(hk.main, ak.main) < 120) ak = { main: '#17181c', trim: away.kit.main, num: '#ffffff' };
  return [hk, ak];
}
