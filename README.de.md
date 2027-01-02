# Easy-Home-Panel

![Easy-Home-Panel: dein Zuhause in 3D, Regeln inklusive](docs/images/banner-de.jpg)

[English](README.md) · [Verlaufsprotokoll](CHANGELOG.de.md)

Dashboard für Home Assistant, das sich aus Etagen, Bereichen und Geräten selbst aufbaut.

| Ansicht | Adresse |
|---|---|
| Tablet und PC | `/home-panel` (auf schmalen Bildschirmen automatisch Handy-Layout) |
| iPhone | `/home-panel-mobil` |

![Hausansicht mit beiden Etagen, Licht und Statuskarten](docs/images/house.jpg)

| Energie | Dach und Balkon |
|---|---|
| ![Energie mit Kosten, Solarstrom und größten Verbrauchern](docs/images/energy.jpg) | ![Flachdach mit PV und Balkon mit Pergola](docs/images/outdoor.jpg) |

<details>
<summary>Einstellungen</summary>

| Grundriss und Einrichtung | Automationen |
|---|---|
| ![Wandhöhe und Wandfarbe für das ganze Haus](docs/images/floor-plan.jpg) | ![Eine Regel je Rollladen](docs/images/automations.jpg) |
| **Gerätearten** | **Farben** |
| ![Ganze Gerätearten ein- und ausblenden](docs/images/device-types.jpg) | ![Hell und dunkel, Akzentfarbe und Hintergrund](docs/images/colours.jpg) |

</details>

Du möchtest Easy-Home-Panel testen? Die [Anleitung für Tester](TESTING.de.md) nennt, was du ausprobieren kannst.

## Installation
1. Vollbackup in Home Assistant erstellen.
2. Im Marketplace (HACS) dieses Repository als benutzerdefiniertes Repository vom Typ „Integration“ hinzufügen und Easy-Home-Panel herunterladen. Ohne Marketplace: Ordner `custom_components/home_panel` nach `/config/custom_components/home_panel` kopieren.
3. Home Assistant neu starten.
4. Einstellungen > Geräte & Dienste > Integration hinzufügen > Easy-Home-Panel.

## Voraussetzungen und Einrichtungs-Assistent
Easy-Home-Panel übernimmt alles aus Home Assistant. Die Grundkonfiguration dort ist deshalb entscheidend:
- **Etagen und Bereiche:** Etagen werden zu Etagen, Bereiche mit Etage zu Räumen.
- **Geräte:** Jedes Gerät ist einem Bereich zugeordnet, sonst erscheint es nicht.
- **Namen:** Geräte und Entitäten heißen verständlich („Deckenlampe“), nicht „0x00158d0001a2b3c4“.
- **Energie-Dashboard:** Quelle für Verbrauch, Solarstrom, Speicher, Kosten und Prognose.

Beim ersten Öffnen startet ein Assistent, prüft diese Voraussetzungen und führt durch die Einrichtung. Er ändert in Home Assistant nichts. Später: Einstellungen > System > Einrichtung (`frontend/assistent.js`).

## Update
1. Alten Ordner sichern, **außerhalb** von `custom_components`, z. B. nach `/config/backup/home_panel_0.1.0.bak`.
2. Neuen Ordner kopieren und Home Assistant neu starten.

## Rückweg
Integration löschen, neu starten, Ordner `home_panel` entfernen. Bestehende Dashboards werden nicht verändert.

## Regeln
- Bereiche ohne Etage (z. B. „Default“) und Räume ohne passende Geräte erscheinen nicht.
- Ausgeblendete, Konfigurations- und Diagnose-Entitäten erscheinen nicht.
- Temperatur: Sensor aus den Bereichseinstellungen von HA, sonst das Thermostat.
- Ausschalten eines Schalters fragt immer nach. Aufschließen von Schlössern ist nicht möglich.
- Lautsprecher und Fernseher erscheinen nur, solange etwas läuft oder pausiert ist.
- Einstellungen darf nur ein Administrator ändern. Sie liegen in `.storage/home_panel.config`.

## Räume einrichten und Grundriss
- Einstellungen > Grundriss und Einrichtung > Räume: Form, Größe, Boden und Wände wählen, Möbel, Fenster, Türen und Wände ziehen.
- Einstellungen > Grundriss und Einrichtung > Etagen: Räume einer Etage anordnen. Sie rasten an ihren Nachbarn ein.
- Einstellungen > Endgeräte > Start: Haus oder Etage. Unter „Haus und Etagen“ stehen die Etagen und ihre Reihenfolge.

Ohne eigene Angaben gilt eine Vorlage nach Name oder Symbol des Bereichs. Neue Möbel stehen in `raum.js` unter `ITEMS`, das Möbelpaket und weitere Leuchten in `paket.js`.

Jedes Möbelstück lässt sich in Größe und Farbe ändern: antippen, dann Maße und Farbe wählen. Viele haben eine zweite Farbe, zum Beispiel Arbeitsplatte, Fronten, Kissen oder Gestell. Der bunte Kreis am Ende der Farbfelder öffnet die freie Farbwahl.

Maße von Fenstern und Türen (Breite, Höhe, Brüstungshöhe, Abstand zur Ecke) gelten in Metern in Schritten von 0,1 m. Höhen beziehen sich auf 2,5 m Raumhöhe; wie hoch die Wände gezeichnet werden, steht unter Wände. Leuchten der Gruppe „Licht“ leuchten mit dem Licht im Raum oder mit der Lampe, die unter „Leuchtet mit“ gewählt ist.

## Personen und Karte
Die Angaben stammen aus der Home-Assistant-App auf den Geräten, die der Person zugeordnet sind. Die Karte kommt von OpenStreetMap über den Server von Home Assistant (ab 2026.12). Mit älteren Versionen fehlt nur die Karte.

## Mitwirkende
Idee, Konzept und Entwicklung: Thomas Lang, mit Unterstützung von Claude (Anthropic).

Easy-Home-Panel ist von HausPanel inspiriert und vereint viele gute Ideen aus anderen Dashboard-Projekten. Es ist ein eigenständiges Projekt ohne Verbindung zu HausPanel.

Dir gefällt Easy-Home-Panel? Dann freut sich Thomas über einen Kaffee: [Buy me a coffee](https://buymeacoffee.com/25yytt5yzri). Das ist freiwillig, alle Funktionen bleiben kostenlos.

## Lizenz und Haftung
- MIT-Lizenz, © 2026 Thomas Lang. Der Text steht in der Datei `LICENSE` und im Panel unter Einstellungen > System > Über Easy-Home-Panel.
- Privates Projekt ohne Gewähr. Es schaltet echte Geräte: Regeln selbst prüfen und sich bei Sicherheit, Alarm oder Heizung nicht allein darauf verlassen.
- Genannte Marken gehören ihren jeweiligen Inhabern. Es besteht keine Verbindung zu ihnen.

## Sicherung und Geräte

- Einstellungen > System > Export und Import: Datei herunterladen und wieder einspielen (nur Administratoren). Komplett oder in Teilen (`PARTS` in `const.py`), beim Wiederherstellen auch einzelne Räume. Ausgewählte Teile werden vollständig ersetzt, der Rest bleibt. Dateien mit einer Auswahl nicht in Versionen vor 0.36.0 einspielen, dort würde alles andere zurückgesetzt. Der Stand vor dem letzten Import liegt in `.storage/home_panel.vorher`.
- Einstellungen > Endgeräte > Dieses Gerät: eigene Werte je Tablet, iPhone oder PC. Das Gerät erkennt sich an einer Kennung im Speicher seines Browsers. Gehen die App-Daten verloren, das Gerät dort in der Liste öffnen und „Auf diesem Gerät verwenden“ wählen.
- Grundriss, Raumbilder, Reinigung, Personen sowie Fenster und Türen gelten immer für alle Geräte.

## Fenster und Türen
Kontakte kommen aus dem Raum in Home Assistant (Geräteklasse Fenster, Tür, Öffnung oder Garagentor). Das Panel unterscheidet:

| Art | Erkennung | Zählt als „offen“ |
|---|---|---|
| Fenster | Geräteklasse Fenster | ja |
| Außentür | alle übrigen Türen, z. B. Balkontür | ja |
| Zimmertür | Name enthält „Zimmertür“ oder „Innentür“ | nein, einschaltbar |

Ändern unter Einstellungen > Räume und Geräte > Kontakte.

## Was außerhalb des Panels geändert wird
Zwei Einstellungen speichert Easy-Home-Panel bewusst direkt in Home Assistant, damit es nur eine Quelle gibt:
- Geräte zur Anwesenheitserkennung (an der Person)
- Sensoren für Raumtemperatur und Luftfeuchte (am Bereich)

Alles andere liegt in `.storage/home_panel.config`.

## Reinigung
- Voraussetzung: Beim Saugroboter sind in Home Assistant die Kartenräume den Bereichen zugeordnet.
- Der Ablauf läuft in Home Assistant (`cleaning.py`), nicht im Browser.
- Fertig ist eine Reinigung erst, wenn der Sensor „Reinigen“ aus ist und der Roboter 2 Minuten ruht. „In der Station“ allein reicht nicht, weil Roborock das auch beim Waschen der Mopps meldet.
- Mehrere Durchgänge gibt es nur bei Roborock (Befehl `app_segment_clean`).
- Offene Aufträge stehen in `.storage/home_panel.jobs`.

## Automationen: Beschattung (Rollläden)
- Einstellungen > Automationen > Beschattung > Rollladen > Regel anlegen. Neue Regeln sind ausgeschaltet.
- Die Regeln laufen in Home Assistant (`shades.py`), nicht im Browser. Geprüft wird bei jeder Änderung und alle 30 Sekunden.
- Reihenfolge: Sturm, Nacht, offenes Fenster, Handbedienung, Raum in Nutzung, Sonnenschutz, sonst offen.
- Handbedienung gilt bis zum nächsten Wechsel zwischen Tag und Nacht oder bis „Automatik fortsetzen“.
- Nach einem Neustart von Home Assistant wartet das Panel 2 Minuten. Der Stand liegt in `.storage/home_panel.shades`.
- Zurück zur alten Automation: auf derselben Seite unter „Andere Automationen“ wieder einschalten. Die Regel wird dabei ausgeschaltet.

## Geräte in mehreren Räumen

- Einstellungen > Räume und Geräte > Raum > Geräte > „Aus anderen Räumen“: Lampen, Beschattung, Heizung, Schalter, Medien, Melder und Kameras.
- Das Gerät bleibt in Home Assistant in seinem Bereich. Im Panel zählt es in jedem gewählten Raum, im ganzen Haus nur einmal. „Alle aus“ in einem Raum schaltet es mit aus.
- Zum Einzeichnen in jedem Raum eine Leuchte einfügen und unter „Leuchtet mit“ das Gerät wählen.

## Szenen
- Einstellungen > Räume und Geräte > Raum > Szenen: einzelne Szenen oder ganze Gruppen zeigen und ausblenden. Gespeichert unter `hidden_entities`, in Home Assistant und der Hue-App ändert sich nichts.
- Ausgeblendete Szenen fehlen auch im Fenster der Lampen. Neue Szenen erscheinen von allein.

## Fernseher mit Ambilight

- Möbel > Wohnen > „Fernseher mit Ambilight“, auf dem Lowboard oder an der Wand. Vorhandene Fernseher unter „Ambilight“ auf „Mit“ stellen.
- „Lampe für das Ambilight“ bestimmt Farbe und Helligkeit des Scheins hinter dem Bildschirm. Antippen im geöffneten Raum schaltet sie.
- „Bild an, wenn läuft“: Mediengerät (spielt oder ist an) oder Leistungssensor (über 30 W).

## Boden und Raumvorlagen
- Boden für alle Räume: Einstellungen > Grundriss und Einrichtung > Alles > „Böden“. Räume mit eigenem Boden behalten ihren.
- Einstellungen > Grundriss und Einrichtung > Räume > Raum > „Vorlage“ ersetzt Möbel, Boden und Wandfarbe. Größe, Fenster und Türen bleiben. Maße der Möbel sind geschätzt und lassen sich ändern.
- Balkon und Terrasse: „Geländer“ kennt Keins, Glas und Gemauerte Brüstung (`rail` 0, 1, 2).
- Neue Böden stehen in `raum.js` unter `FLOORS` und in `home-panel.js` als `--fl-<name>` (hell und dunkel), dazu in `websocket.py` bei `floor_all`.

## Pergola
- Möbel > Draußen > „Pergola mit Lamellen“, Vorgabe 2,4 x 6 m. „Lamellen“ wählt den Antrieb (`cover`), „Lichtband“ die Lampe. Beides wird beim Einfügen automatisch zugeordnet, wenn es im Raum eindeutig ist.
- 0 % = geschlossen, 100 % = offen. Gezeichnet werden offene Lamellen höchstens 40 Grad geneigt, damit man aus dem schrägen Blickwinkel hindurchsieht.

## Startseite von Home Assistant

- Einstellungen > Allgemein > Titel und Wetter > „Easy-Home-Panel als Startseite für alle“, nur für Administratoren.
- Gesetzt wird die Startseite des Systems (`default_panel` in `frontend.system_data`). Eine eigene Startseite im Benutzerprofil hätte Vorrang und wird deshalb entfernt.
- Der Stand davor liegt in `.storage/home_panel.start` und kommt beim Ausschalten oder beim Löschen der Integration zurück. Wer danach selbst eine andere Startseite wählt, behält sie.
- Eine feste Adresse in Fully Kiosk oder einem Lesezeichen ändert sich dadurch nicht.

## Energie: Geräte

- Energie > „Geräte“ zeigt alle Geräte aus dem Energie-Dashboard nach Räumen, mit Leistung, Verbrauch und Kosten im gewählten Zeitraum.
- Kosten: Verbrauch mal Netzanteil des Hauses in derselben Stunde mal Fixpreis. Im Jahr gilt der Netzanteil je Monat. Solarstrom, auch aus dem Akku, zählt mit 0 €.
- Beginnt ein Zähler neu, enthält die Statistik von Home Assistant ein Minus. Es zählt nicht als Verbrauch.
- Standby: eingeschaltete Geräte mit 2 bis 20 W, ohne Saugroboter und geschützte Steckdosen.
- Geschützt sind im Panel gesperrte Geräte und Steckdosen mit dem Label „Always on“ (`always_on`), solange sie an sind.
- Rekordtag: bester Solartag des Jahres. Wirkungsgrad: entnommene durch geladene Energie seit Beginn der Zähler. Zyklen: entnommene Energie durch Kapazität aus dem Energie-Dashboard.

## Lampen und Steckdosen im Detail

- Antippen des Namens öffnet das Fenster, der Schalter daneben schaltet weiter direkt.
- Der Leistungssensor einer Steckdose wird am selben Gerät oder am gleichen Namen erkannt (`switch.pc` und `sensor.pc_power`). Der Verbrauch kommt vom Zähler, der im Energie-Dashboard zu dieser Leistung gehört, sonst vom Zähler des Geräts. Kosten: Verbrauch mal Fixpreis.
- Der Ausschalt-Timer liegt in `.storage/home_panel.timers`. Wird das Gerät vorher ausgeschaltet, entfällt er. Ist es beim Ablauf nicht erreichbar, wird es 15 Minuten lang weiter versucht.

## Automationen: Licht bei Bewegung
- Einstellungen > Automationen > Licht > Raum > Regel anlegen. Neue Regeln sind ausgeschaltet.
- Eingeschaltet wird, wenn ein Melder neu anspringt oder eine Tür aufgeht, es dunkel genug ist und noch keine der gewählten Lampen brennt. Wird es dunkel, während jemand im Raum sitzt, geht das Licht erst bei der nächsten neuen Meldung an.
- Ausgeschaltet wird nur Licht, das die Regel eingeschaltet hat. Nach einer Änderung von Hand pausiert sie, bis der Raum leer ist.
- Taster des Raums (Entitäten `event.*` mit der Geräteklasse `button`) haben Vorrang: Nach einem Druck schaltet die Regel weder ein noch aus, bis der Raum für den Nachlauf ohne Bewegung war. Was die Taste selbst schaltet, bestimmt weiter das Gerät, zum Beispiel die Hue Bridge.
- Helligkeit, Lichtfarbe und Beginn von Tag, Abend und Nacht gelten für alle Lichtregeln.
- „Andere Automationen dafür“ zeigt nur Automationen, die einen Melder und eine Lampe der Regel verbinden. Auslöser, die nur in Vorlagen stehen, erkennt das Panel nicht.
- Der Stand liegt in `.storage/home_panel.lights`.

## Automationen: Reinigungsplan
- Einstellungen > Automationen > Reinigungsplan > Neuer Plan. Wochentage, Uhrzeit, Räume und Art der Reinigung wählen.
- Anlegen, Ändern oder Einschalten lässt den Roboter nie sofort losfahren. Es zählt der nächste Termin.
- Ist der Roboter beschäftigt oder jemand zu Hause, wird bis zu drei Stunden gewartet. Danach gibt es eine Meldung in Home Assistant, außer wenn nur jemand zu Hause war.
- Eigene Automationen, die ein Skript statt des Roboters aufrufen, erkennt das Panel nicht immer.
- Der Stand liegt in `.storage/home_panel.plans`.

## Automationen: Anwesenheit simulieren
- Einstellungen > Automationen > Anwesenheit simulieren. Lampen wählen, einschalten, bei Bedarf den letzten Tag angeben. Vorgabe: Aus.
- Abends brennen abwechselnd höchstens so viele Lampen wie eingestellt, jede für eine zufällige Dauer. Beginn bei Sonnenuntergang oder zu einer Uhrzeit, Beginn und Ende verschieben sich täglich um bis zu 12 Minuten.
- Mit „Nur wenn niemand zu Hause ist“ ruht sie, sobald eine Person `home` ist. Ein unbekannter Ort zählt als abwesend. Eine brennende Lampe läuft bis zum Ende ihrer Zeit.
- Ausgeschaltet wird nur, was die Simulation eingeschaltet hat, auch nach einem Neustart. Ist eine Lampe dann nicht erreichbar, wird sie später ausgeschaltet.
- Der Stand liegt in `.storage/home_panel.away`.

## Medien
- Lautsprecher kommen aus Home Assistant (`media_player`). Ist Music Assistant eingerichtet, laufen Wiedergabe, Suche und Auswahl darüber.
- Die Warteschlange liest `media.py` über die Verbindung der Integration `music_assistant` (geprüft mit HA 2026.12), weil Home Assistant selbst nur den laufenden und den nächsten Titel anbietet. Gezeigt werden bis zu 100 kommende Titel. Ändert sich die Integration, fehlt nur diese Liste.
- Kommt die Musik aus einer anderen App, kennt Music Assistant die Warteschlange nicht.
- Doppelte Einträge erkennt das Panel an der Kennung oder Netzwerkadresse des Geräts.
- Einstellungen > Räume und Geräte > Medien: je Gerät immer, nur bei Wiedergabe oder nie zeigen. Ohne Angabe erscheinen Lautsprecher immer, Fernseher, Konsolen und Rechner nur bei Wiedergabe.
- Einstellungen > Grundriss und Einrichtung > Räume > Raum > „Lautsprecher“ stellt das passende Möbel in den Raum.

## Dashboards
- Tablet und PC sowie iPhone haben getrennte Werte (`PHONE_KEYS` in `const.py`, gespeichert unter `phone`). Was dort fehlt, gilt wie am Tablet. Eigene Werte je Gerät stehen darüber.
- Räume, Grundriss, Farben, Automationen und Energie gelten für alle.

## Energie
- Quellen sind die Einstellungen des Energie-Dashboards von Home Assistant und dessen Langzeitstatistik. Ist dort nichts eingerichtet, erscheint die Ansicht nicht.
- Aufteilung wie im Energie-Dashboard: Solarstrom lädt zuerst den Akku, dann geht er ins Netz, der Rest wird im Haus verbraucht.
- Der laufende Zeitraum wird alle 5 Minuten neu geladen, die aktuelle Leistung läuft sofort mit.
- Der Vergleich mit dem vorherigen Zeitraum reicht bis zur gleichen Stelle und erscheint nur, wenn dieser vollständig aufgezeichnet wurde.

## Rauchmelder

- Easy-Home-Panel ergänzt die Rauchmelder, es ersetzt sie nicht. Fällt Strom, WLAN oder Home Assistant aus, warnt nur noch der Melder selbst.
- Beobachtet werden alle Entitäten der Klassen `smoke`, `gas` und `carbon_monoxide`. Jeder Melder braucht einen Raum, sonst steht im Alarm nicht, wo es brennt.
- Der Alarm im Panel kommt immer. Alles Weitere unter Einstellungen > Sicherheit > Rauchmelder, anfangs aus.
- Meldung aufs Handy als kritischer Hinweis, wiederholt alle 2 Minuten (höchstens 15-mal), bis jemand auf „Gesehen“ tippt oder der Alarm endet.
- „Mitheulen lassen“ schaltet die Sirenen (`siren`) der übrigen Rauchmelder ein. Bosch BSD-2 an Zigbee2MQTT lösen sich nicht gegenseitig aus. Der auslösende Melder lässt sich nur am Gerät stummschalten.
- Verschwindet ein Melder während des Alarms, gilt das nicht als Entwarnung.

## Akku nach Prognose (Anker Solarbank)

- Einstellungen > Energie > Speicher > „Akku nach Prognose“. Erscheint nur mit der offiziellen Anker-Integration (`anker_solix_official`) und einer steuerbaren Solarbank. Vorgabe: Aus.
- Prognose mindestens so hoch wie der Durchschnittsverbrauch: volle Leistung. Sonst gilt „Abgabe bei wenig Sonne“: fest oder dynamisch.
- Fest: gedrosselt auf eine feste Leistung, bis der Speicher die obere Grenze erreicht. Danach volle Leistung bis zur unteren Grenze.
- Tagsüber zählt die Prognose für heute, ab Sonnenuntergang die für morgen. Prognose und Verbrauch kommen aus dem Energie-Dashboard.
- Volle Leistung: Modus Eigenverbrauch, die Solarbank regelt selbst. Gedrosselt: Drittanbieter-Steuerung mit fester Leistung am Netzanschluss, alle 30 s an den Verbrauch angepasst.
- Dynamisch: (Speicher über dem Mindestladestand + Solarprognose der nächsten 24 Stunden) geteilt durch 24 Stunden. Reicht das für einen ganzen Tag, gilt die volle Leistung. Ab dem Mindestladestand abwärts nur das Minimum, auch bei guter Prognose. Die Kapazität kommt aus dem Energie-Dashboard, sonst vom Gerät.
- „Nur anzeigen“ rechnet mit, schaltet aber nichts.
- Aus dem Netz wird nicht geladen. Stellt jemand den Modus von Hand um, pausiert die Regel bis zum nächsten Tag.
- Fällt Home Assistant aus, bleibt laut Anker der letzte Wert bestehen.
- Ausschalten der Regel oder Löschen der Integration stellt den Modus wieder auf Eigenverbrauch.

## Wandpanel
- Einstellungen > Endgeräte > Tablet und PC > Wandpanel, Vorgabe: Aus. Beim Einschalten werden Tablet und Melder übernommen, wenn sie eindeutig sind (Melder mit „Terminal“, „Tablet“, „Dashboard“ oder „Wandpanel“ im Namen).
- Den Bildschirm schaltet Home Assistant (`tablet.py`) über die Integration Fully Kiosk Browser, Schalter „Bildschirm“. Den Bildschirmschoner beendet das Panel auf dem Tablet (`tablet.js`).
- Das Tablet wird am Modell im Browsernamen erkannt. Klappt das nicht: am Tablet „Dieses Gerät ist das Wandpanel“ antippen.
- Ausgeschaltet wird nur ohne Bewegung und ohne Berührung. Ist kein Melder erreichbar oder wird die Funktion ausgeschaltet, geht der Bildschirm wieder an. Von Hand ausgeschaltet bleibt er aus bis zur nächsten Bewegung.
- Mit „Nicht wecken“ lässt sich der Bildschirm nachts nur am Gerät einschalten. Rauchalarm schaltet ihn trotzdem ein.

## Solarprognose und Überschuss

- Die Prognose kommt aus dem Energie-Dashboard (dort bei der Solaranlage eingerichtet). Wie viele Tage erscheinen, hängt vom Prognosedienst ab, höchstens sieben.
- Einstellungen > Energie > Überschuss, Vorgabe: Aus. Der Hinweis erscheint, wenn fünf Minuten lang alles zutrifft: Speicher mindestens 90 %, Prognose der laufenden Stunde mindestens 500 W, restliche Prognose von heute mindestens 50 % eines Tagesverbrauchs, keiner der gewählten Verbraucher läuft (über 50 W, danach 30 Minuten Nachlauf). Die Grenzen sind einstellbar.
- Steht der Hinweis, gelten etwas gelockerte Grenzen (Speicher 3 Prozentpunkte, Sonne 20 %), damit er nicht flackert.
- Gerechnet wird mit der Prognose, weil eine Anlage ohne Einspeisung bei vollem Speicher abregelt.
- Geschaltet wird nichts.

## Namensschilder
- Einstellungen > Endgeräte > Raumlabel, getrennt für Tablet und iPhone. Die oberste zutreffende Angabe erscheint zuerst (`sign_show`, höchstens `sign_count` zugleich), dazu Symbole (`sign_icons`). Gilt für „Haus“ und den Grundriss einer Etage.

## Haus mit Balkon und Dach
- Höhe eines Raums: Einstellungen > Grundriss und Einrichtung > Etagen > Etage > Raum antippen > „Höhe“ (`looks[].lift` in Metern, `base` = Hauswand darunter). Ein hoher Raum verdeckt, was im Bild hinter ihm steht.
- Ein Bereich „Dach“ mit Etage (z. B. „Außen“) lässt sich wie ein Raum zeichnen: Einstellungen > Grundriss und Einrichtung > Räume > Dach > Vorlage „Flachdach mit PV“. Die Größe bleibt, danach Module antippen, verschieben, drehen oder ihre Zahl ändern.
- Einstellungen > Grundriss und Einrichtung > Etagen > „Zuordnung der Räume“: je Raum die Etage wählen, „Dach“ oder „Nicht zeigen“. Danach oben im Grundriss der Etage verschieben.
- Eine Solaranlage auf dem Dach zeigt ihre aktuelle Leistung, wenn dem Bereich ein passender Sensor zugeordnet ist.

## Bildschirmschoner, Termine und Listen
- Die Einstellungen des Bildschirmschoners gelten immer nur für das Gerät, auf dem du sie änderst.
- Der Bildschirmschoner läuft nur im Tablet-Layout, nicht auf dem iPhone. Der Inhalt verschiebt sich jede Minute leicht, um das Display zu schonen.
- Kalender und Listen kommen aus Home Assistant (`calendar.*`, `todo.*`). Neue Kalender werden dort eingerichtet und dann im Panel ausgewählt.

## Dateien
| Datei | Aufgabe |
|---|---|
| `__init__.py` | Start, Ansichten an- und abmelden |
| `websocket.py` | Einstellungen lesen und speichern |
| `cleaning.py` | Raumreinigung |
| `config_flow.py` | Einrichtung über die Oberfläche |
| `const.py` | Adressen, Startwerte, Version |
| `frontend/home-panel.js` | Oberfläche: Räume, Reinigung, Termine, Bildschirmschoner |
| `frontend/start.js` | Wird von Home Assistant geladen: erst Sprache, dann Oberfläche |
| `frontend/texte.js`, `texte.py` | Sprache der Oberfläche und der Meldungen |
| `frontend/texte/en.json` | Übersetzung Englisch: deutscher Text -> englischer Text |
| `frontend/settings.js` | Einstellungsseite |
| `frontend/raum.js` | Möbel, Raumbilder und Hausansicht zeichnen |
| `frontend/paket.js` | Möbelpaket, weitere Leuchten, zweite Farbe, Form nach dem Lampenmodell |
| `frontend/automationen.js` | Einstellungen der Rollladen-Regeln |
| `shades.py` | Rollladen-Regeln auswerten und fahren |
| `smoke.py` | Rauchmelder: Alarm, Maßnahmen, Zustand der Melder |
| `frontend/rauch.js` | Alarmbild, Statuskarte und Einstellungen dazu |
| `battery.py` | Akku nach Prognose: Entscheidung und Steuerung der Anker Solarbank |
| `frontend/akku.js` | Einstellungen dazu |
| `surplus.py` | Solarprognose je Tag und Hinweis bei PV-Überschuss |
| `tablet.py`, `frontend/tablet.js` | Wandpanel: Bildschirm und Bildschirmschoner nach Bewegung |
| `frontend/solar.js` | Anzeige und Einstellungen dazu |
| `frontend/regeln.js` | Einstellungen für Licht bei Bewegung und Reinigungsplan |
| `frontend/verbrauch.js` | Energie: Geräte, Verbrauch und Kosten je Raum |
| `frontend/detail.js` | Fenster für Lampen und Steckdosen |
| `startpage.py` | Easy-Home-Panel als Startseite von Home Assistant |
| `timers.py` | Ausschalt-Timer |
| `lights.py` | Lichtregeln auswerten und schalten |
| `away.py` | Anwesenheit im Urlaub simulieren |
| `media.py` | Warteschlange von Music Assistant |
| `frontend/medien.js` | Medien: großer und kompakter Player, Music Assistant |
| `plan.py` | Geplante Reinigungen starten |
| `frontend/energie.js` | Ansicht Energie |
| `frontend/geraete.js` | Eigene Einstellungen je Gerät |
| `frontend/sicherung.js` | Export und Import, komplett oder in Teilen |
| `brand/` | Symbol für Home Assistant und Marketplace |
| `backup.py` | Exportdatei, Speichern, alte Stände anpassen |
| `frontend/editor.js` | Raum einrichten, Grundriss anordnen |
| `frontend/person.js` | Ansicht einer Person mit Karte |
| `frontend/farben.js` | Farbschema |
| `frontend/kamera.js` | Kamerabilder |
| `frontend/wetter.js` | Wetter-Popup |

## Sprachen

Vorhanden: Deutsch, Englisch, Französisch, Niederländisch, Spanisch, Italienisch. Alle anderen zeigen Englisch.

Im Code stehen die Texte auf Deutsch, in `tr("…")`. Übersetzungen liegen in `frontend/texte/<sprache>.json`. So kommt eine Sprache dazu:

1. `frontend/texte/en.json` kopieren, zum Beispiel nach `pl.json`, und die rechte Seite übersetzen. `{0}`, `{1}` und Leerzeichen am Rand stehen lassen, keine geraden Anführungszeichen (`"`) verwenden.
2. Das Kürzel in `LANGS` eintragen, in `frontend/texte.js` und in `texte.py`.
3. Den Einrichtungsdialog in `translations/<sprache>.json` ergänzen und typische Raumnamen in `RULES_MORE` (`frontend/raum.js`).
4. Tests laufen lassen: `tests/test_texte.py` meldet fehlende und veraltete Texte.

Hat ein deutsches Wort zwei Bedeutungen, unterscheidet sie ein Zusatz, der nie angezeigt wird: `tr("Titel¦Musik")`.
