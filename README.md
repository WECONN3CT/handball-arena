# HARZ Handball

3D-Handballspiel für den Browser: Querformat, mobil, 7 gegen 7 gegen den Computer. Reines HTML und JavaScript ohne Build-Schritt, läuft direkt auf GitHub Pages.

- `index.html` Oberfläche und Styles
- `js/sim.js` Spiellogik (läuft auch in Node)
- `js/render.js` 3D-Darstellung mit Three.js
- `js/teams.js` Vereine und Kader
- `js/input.js`, `js/audio.js`, `js/main.js` Steuerung, Ton, Ablauf
- `lib/three.module.min.js` Three.js 0.160 (MIT-Lizenz)

Inoffizielles Fanprojekt ohne Verbindung zu Liga oder Vereinen.

## Fremdes Material

Spielerfigur (Körper, Frisuren, Hauttextur): "Universal Base Characters" und Laufbewegungen aus der "Universal Animation Library" von Quaternius (quaternius.com), Lizenz CC0 1.0. Für das Spiel verkleinert mit `tools/convert.py`. Lizenztext: `models/LIZENZ-Quaternius.txt`.
Trikots, Schuhe, Ball, Halle und alle Bewegungen sind selbst gebaut.

Nationalteams: Namen, Rückennummern und Positionen aus den offiziellen Kaderlisten der EHF zur EM 2026 (je Team 35 gemeldete Spieler). Aufstellung und Bank im Spiel sind eine eigene Auswahl daraus, keine tatsächliche Nominierung. Deutschland: WM-Aufgebot 2027 laut Nominierung vom 14.12.2026, Nummern aus derselben EHF-Liste.

Montpellier HB, Limoges Hand 87, TTH Holstebro und Skanderborg Håndbold: Kader mit Rückennummern aus den Kaderseiten des Spieltickers von ran.de zu den Playoff-Hinspielen der EHF European League 2026/27. Dort stehen nur die Gruppen Tor, Rückraum, Außen und Kreis; Seiten, Startsieben und Trikotfarben sind eine eigene Auswahl. Für die übrigen Vereine der französischen und dänischen Liga lag keine abrufbare Kaderliste der Saison 2026/27 mit Nummern vor, sie fehlen deshalb.

Weltmeisterschaft: eigener Turniermodus nach dem Modus der Handball-WM 2027 (Vorrundengruppen laut Auslosung der IHF, Hauptrunde, Viertelfinale, Halbfinale, Finale), kein offizielles Produkt und ohne Turnier- oder Verbandslogos. Die Paarungen ab dem Viertelfinale sind über Kreuz angesetzt und nicht aus einer offiziellen Quelle übernommen. Serbien, Italien, Färöer, Polen und Nordmazedonien: EHF-Kaderlisten zur EM 2026. Ägypten, Tunesien, Algerien und Argentinien: bei der Sportschau hinterlegte Turnierkader (Stand Dezember 2026, nicht die Nominierung zur WM 2027), Seiten und Startsieben eigene Auswahl. Für Uruguay, Kap Verde, Saudi-Arabien, Chile, Türkei, Brasilien, Kuwait, Griechenland, Katar, USA, Angola, Bahrain und Japan liegt noch kein belegter Kader vor: ihre Spieler tragen nur Position und Nummer, es sind keine Namen erfunden.

Regeln und Abstimmung: Festmachen mit Freiwurf, Drei-Meter-Abstand, Zeitspiel mit vier Pässen nach der Warnung und Gelbe Karte vor der Zeitstrafe folgen den Hallenhandballregeln der IHF (hier vereinfacht). Die Wurfquoten des Computers sind an veröffentlichte Ligawerte angelehnt (Zahlenkolumne der Handball-Bundesliga: Rückraum 43,1 Prozent im Dreijahresschnitt 2017 bis 2020, Rückraumanteil 31,0 Prozent und Gesamtquote 62,2 Prozent in der Saison 2020/21, durchschnittliche Paradenquote 28,1 Prozent in der Saison 2024/25). Alle Spielstärken bleiben eigene Schätzungen.

WECONN3CT-Logo auf Bande und Boden: img/weconn3ct.png, übernommen aus dem öffentlichen Repository der Firmenseite (WECONN3CT/weconn3ctseite, assets/logo.png), zugeschnitten und verkleinert.

Online-Duell: PeerJS 1.5.5 (peerjs.com, MIT-Lizenz, `lib/peerjs.min.js`, Lizenztext `lib/LIZENZ-PeerJS.txt`). Die Verbindung läuft direkt zwischen zwei Geräten (WebRTC), vermittelt über den freien PeerJS-Dienst. Es gibt keinen eigenen Server und kein Konto: Profil, Bilanz und Freunde liegen nur im Browser des jeweiligen Geräts.
