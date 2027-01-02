# Verlaufsprotokoll

## 0.63.0 (02.01.2027)

- Neu: Möbel für kleine WCs und Bäder: Fliesen halbhoch, Vorwand mit Ablage, Handwaschbecken, Spiegel, Handtuch am Haken und WC-Bürste. Ihre Höhe passt sich der Wand an, auch in kleinen Räumen.
- Neu: Leuchte „Deckenstrahler einflammig“.

## 0.62.1 (02.01.2027)

- Geändert: Das Repository heißt jetzt `easy-home-panel`. Die Links in Anleitung und Home Assistant zeigen auf die neue Adresse. An der Bedienung ändert sich nichts.

## 0.62.0 (02.01.2027)

- Neu: Höhe über dem Boden für alle stehenden Leuchten, zum Beispiel Lichtbalken, Lichtstab, Kugel- und Tischleuchten (0 bis 2,3 m). Ohne eigene Angabe stehen sie wie bisher auf dem Boden oder auf dem Möbelstück darunter. Hängende Leuchten und Möbel konnten das schon.

## 0.61.0 (02.01.2027)

- Neu: Möbelgruppe „Skandinavische Möbel“ mit 16 Stücken, darunter Kleiderschränke mit Schiebe- oder Drehtüren, offener Kleiderschrank, hohe Würfelregale, TV-Bank, Wohnwand, Kommode, Modulsofa mit Recamiere, Eckteil und Hocker. Schränke, Regale und Sofas bekommen beim Verlängern weitere Module.
- Neu: 14 Leuchten, zum Beispiel Lichtstab, Lichtbalken, Kugelleuchte, Einbau- und Schienenstrahler, Spiegelleuchte, Wege- und Gartenleuchte. Beim Einfügen einer Lampe schlägt Easy-Home-Panel die Form jetzt auch nach ihrem Modell vor, zum Beispiel bei Philips Hue.
- Neu: Zweite Farbe für 44 Möbel und Leuchten, zum Beispiel Arbeitsplatte, Fronten, Kissen, Gestell oder Bettwäsche.
- Neu: Freie Farbwahl für alle Möbel und sechs weitere feste Farben (Helle Eiche, Schwarz, Beton, Salbei, Dunkelblau, Senfgelb).
- Neu: „Arbeitsplatte einzeln“ mit eigener Länge, Tiefe, Stärke und Höhe.
- Hinweis: Ältere Versionen kennen die neuen Farben und Möbel nicht. Vor einer Rückkehr zu 0.60.0 die Einstellungen exportieren.

## 0.60.0 (02.01.2027)

- Geändert: Das Projekt heißt jetzt **Easy-Home-Panel** (vorher Home-Panel), in Seitenleiste, Einstellungen, Meldungen und Anleitung. Deine Einstellungen, die Adressen `/home-panel` und `/home-panel-mobil` und der Ordner `home_panel` bleiben gleich.
- Neu: Symbol und Banner, gezeichnet mit der 3D-Ansicht des Panels.
- Rückweg: Version 0.59.1 installieren. An den gespeicherten Einstellungen ändert sich nichts.

## 0.59.1 (01.01.2027)

- Technik: Kategorien für den Marketplace (Beschattung, Energie, Beleuchtung) im Manifest, Prüfungen auf aktuelle Bausteine von GitHub umgestellt. An der Bedienung ändert sich nichts.

## 0.59.0 (01.01.2027)

- Neu: Eigenes Symbol für Home-Panel, sichtbar in Home Assistant unter Geräte & Dienste und im Marketplace.
- Neu: Anleitung und Änderungsprotokoll auf Englisch (`README.md`, `CHANGELOG.md`). Die ausführlichen deutschen Fassungen heißen `README.de.md` und `CHANGELOG.de.md`.
- Geändert: Meldungen im Protokoll von Home Assistant sind auf Englisch, damit Tester aller Sprachen sie weitergeben können. Texte in der Oberfläche, Meldungen aufs Handy und Durchsagen bleiben in der eigenen Sprache.
- Technik: Angaben für den Marketplace im Manifest, automatische Prüfungen (`.github/workflows/validate.yml`, laufen erst bei öffentlichem Repository), Formulare für Fehler und Übersetzungen. Tests enthalten keine echten Namen mehr.

## 0.58.0 (01.01.2027)

- Neu: Französisch, Niederländisch, Spanisch und Italienisch, jeweils vollständig (2.206 Texte) für Oberfläche, Meldungen, Durchsagen und den Einrichtungsdialog. Die Oberfläche folgt der Sprache im Benutzerprofil, Meldungen und Durchsagen der Sprache von Home Assistant. Alle übrigen Sprachen zeigen Englisch.
- Neu: Die Raumart und Innentüren werden auch an Namen in diesen Sprachen erkannt.
- Behoben: Durchsagen nahmen immer eine deutsche Stimme, auch wenn der Text englisch war. Jetzt passt die Stimme zur Sprache.
- Behoben: Räume wie „Dressing“ oder „Gymnasium“ galten wegen einer Silbe als Esszimmer oder Technikraum.

## 0.57.0 (01.01.2027)

- Neu: Die Statuskarte „Rauchmelder“ lässt sich ausblenden und verschieben, getrennt für Tablet und iPhone: Einstellungen > Endgeräte > Seitenleiste (iPhone: Status). Ausgeblendet erscheint sie nur bei Rauch, schwacher Batterie oder einem nicht erreichbaren Melder, dann ganz oben. Alarmbild, Meldungen, Sirenen und Durchsage sind davon unabhängig. Nach dem Update bleibt sie zunächst sichtbar.
- Technik: Stand der Einstellungen 6.

## 0.56.0 (01.01.2027)

- Neu: Einrichtungs-Assistent in acht Schritten: Willkommen, Prüfung der Voraussetzungen, Räume auswählen, Grundriss, Aussehen, Personen und Inhalte, Sicherheit und Automationen, Abschluss. Er startet bei einer neuen Einrichtung von selbst (nur für Administratoren) und lässt sich jederzeit unter Einstellungen > System > Einrichtung öffnen. Wer Home-Panel schon nutzt, sieht ihn nicht ungefragt.
- Neu: „Prüfung der Voraussetzungen“ wie bei einer klassischen Installation: Version, Etagen, Bereiche mit Etage, Geräte ohne Bereich, unklare oder doppelte Namen, Energie-Dashboard, Personen mit Handy, Wetter und nicht erreichbare Geräte. Jeder Punkt nennt die Fundstellen, erklärt die Folge und öffnet die passende Seite von Home Assistant. Der Assistent ändert dort nichts.
- Technik: neue Einstellung `setup`, Stand der Einstellungen 5. Vorhandene Einstellungen werden beim ersten Start als „eingerichtet“ markiert.

## 0.55.1 (01.01.2027)

- Geändert: Überschriften und Beschreibungen aller Einstellungsseiten überarbeitet, über 300 Texte auf Deutsch und Englisch, dazu Regeln, Raum-Editor, Rückfragen und Hinweise. Jede Seite sagt am Anfang kurz, was sich dort einstellen lässt. Begriffe sind einheitlich: Endgeräte, Raumansicht, Raumlabel, Seitenleiste, Messwerte.

## 0.55.0 (01.01.2027)

- Geändert: Einstellungen neu gegliedert: Allgemein, Grundriss und Einrichtung, Räume und Geräte, Endgeräte, Automationen, Sicherheit, Energie, System. Alle Werte bleiben erhalten.
- Geändert: „Grundriss und Einrichtung“ führt von Alles (Wände, Böden, Fenster und Türen) über Etagen (Räume anordnen, Ebenen) zu Räume.
- Neu: „Endgeräte“ fasst beide Dashboards und „Dieses Gerät“ zusammen, oben umschaltbar. Seiten: Start, Haus und Etagen, Raumansicht, Raumlabel, Seitenleiste, Kopf und Reiter, Bildschirmschoner, Wandpanel. Beim Umschalten bleibt dieselbe Seite offen.
- Neu: Unter Räume und Geräte eine Übersicht der Szenen je Raum. Personen stehen jetzt unter Allgemein.
- Geändert: Einheitliche Namen: „Raumlabel“ statt Namensschild und „Seitenleiste“ statt rechte Spalte. Von dort geht es direkt zum Verschieben der Labels.

## 0.54.0 (01.01.2027)

- Neu: Home-Panel gibt es auch auf Englisch. Die Oberfläche folgt der Sprache im Benutzerprofil von Home Assistant, auch beim 12- oder 24-Stunden-Format. Handy-Meldungen, Durchsagen und Fehlermeldungen folgen der Sprache der Installation. Andere Sprachen zeigen vorerst Englisch.
- Neu: Englische Namen von Räumen, Lampen und Geräten werden für Einrichtung, Symbole und Türarten erkannt.
- Neu: Ausschalt-Timer für alle Lampen eines Raums, einer Etage oder des Hauses. Er läuft in Home Assistant, übersteht einen Neustart und schaltet aus, was am Ende noch brennt. Sind vorher alle aus, entfällt er.
- Geändert: „Aus“, „An“ und „Mehr…“ sind jetzt ein Schalter und ein Regler-Symbol ohne Schrift, oben neben der Überschrift.
- Geändert: Home Assistant lädt zuerst `start.js`, damit die Texte vor der Oberfläche da sind.

## 0.53.2 (01.01.2027)

- Neu: Link „Buy me a coffee“ unter System > Über Home-Panel und in der Anleitung. Freiwillig, alle Funktionen bleiben kostenlos.

## 0.53.1 (01.01.2027)

- Geändert: Die Lampenliste hat keine eigene Auswahl des Bereichs mehr. Es gilt, was oben gewählt ist: Haus, Etage oder Raum. Der Bereich steht rechts neben „Beleuchtung“, beim Wechsel der Etage bleibt die Liste offen. Nur im Status am iPhone bleibt die Auswahl, weil es dort keine Etagen darüber gibt.
- Geändert: Kurze Tasten „Aus“, „An“ und „Mehr…“ (Helligkeit und Farbe). „An“ schaltet auch dann ein, wenn schon einzelne Lampen brennen.

## 0.53.0 (01.01.2027)

- Neu: „Alle ausschalten“ richtet sich danach, wo man gerade ist: geöffneter Raum, Etage oder ganzes Haus. Die Statuskarte „Beleuchtung“, die Lampenliste, die rechte Spalte einer Etage und der geöffnete Raum gehen alle danach. In der Lampenliste lässt sich der Bereich mit einem Tipp umschalten.
- Neu: Helligkeit, Lichtfarbe und Farbe für alle Lampen eines Bereichs in einem Fenster. Es gilt zuerst nur für die eingeschalteten Lampen, auf Wunsch für alle. Jede Lampe bekommt nur, was sie kann.
- Geändert: Brennt im Bereich nichts, heißt die Taste „Alle einschalten“. Für das ganze Haus fragt Home-Panel vorher nach. Gesperrte und nicht erreichbare Lampen bleiben außen vor.

## 0.52.1 (01.01.2027)

- Behoben (wichtig): Wurde ein Rauchmelder während des Alarms am Gerät stummgeschaltet, meldete Home-Panel „Entwarnung“. Jetzt heißt es „Melder stummgeschaltet, keine Entwarnung“, der Hinweis bleibt auf allen Geräten stehen. Entwarnung kommt erst, wenn die Stummschaltung vorbei ist und der Melder keinen Rauch mehr meldet. Meldet er danach wieder Rauch, läuft der volle Alarm erneut.

## 0.52.0 (01.01.2027)

- Neu: Gesprochene Durchsage bei Rauchalarm auf den gewählten Lautsprechern, mit Raum und Etage, alle 30 Sekunden bis „Gesehen“, danach Entwarnung. Einstellbar: Lautsprecher, Lautstärke, Stimme, dazu eine Testdurchsage. Anfangs aus.
- Neu: Die Texte werden im Voraus erzeugt und gespeichert, damit die Durchsage auch ohne Internet klappt. Fällt eine Sprachausgabe aus, spricht die nächste, sonst läuft ein Alarmton.
- Neu: Wählbar, was ein Probealarm mitprüft: Durchsage, Lampen, Rollläden. Danach steht alles wieder wie vorher, die Regeln für Licht und Rollläden werten die Probe nicht als Handbedienung. Bei einem offenen Fenster oder einer offenen Balkontür bleibt der Rollladen oben.
- Geändert: Der Rauchmelder im Alarmbild steht mittig, ohne Ausrufezeichen.

## 0.51.0 (01.01.2027)

- Behoben: Heulten die Rauchmelder, ohne dass ein Melder „Rauch“ an Home Assistant sendete, blieb das Panel still. Jetzt erscheint auf allen Geräten ein Alarmbild „Rauchmelder heulen!“, und die gewählten Handys bekommen eine kritische Meldung, bis jemand reagiert. Die Sirenen lassen sich dort ausschalten.
- Neu: Probealarm auf allen Geräten: Alarmbild mit dem Hinweis „Probe“ und Meldung auf die Handys. Auch die Prüftaste oder der Testmodus eines Melders löst ihn aus. Er endet nach einer Minute oder per Taste, ein echter Alarm geht vor. Das Wandpanel schaltet sich dafür ein.
- Neu: Bleibt nach einer Sirenenprobe eine Sirene an, schaltet Home-Panel sie noch einmal aus. Hilft das nicht, gibt es Alarm.

## 0.50.0 (01.01.2027)

- Neu: Angaben auf den Namensschildern direkt unter Grundriss > Etage > „Namen“ wählen und dort gleich im Bild sehen.
- Neu: Eigene Angaben je Raum. Namen im Bild antippen und „Eigene Auswahl für diesen Raum“ einschalten, samt den Messwerten des Raums, zum Beispiel Solarleistung und Ertrag heute beim Dach.
- Geändert: Ein Schild zeigt bis zu drei zusätzliche Werte eines Raums statt nur des ersten.

## 0.49.0 (01.01.2027)

- Neu: Inhalt der rechten Spalte je Etage wählbar (Tablet und PC): Statuskarten des Hauses oder nur die Geräte dieser Etage, direkt bedienbar. Welche Gerätearten erscheinen, legst du unter Einstellungen > Dashboard Tablet und PC > Etage fest.
- Geändert: Eine Etage im Freien zeigt dort von Anfang an nur Beschattung und Licht.

## 0.48.0 (01.01.2027)

- Behoben: Ein Bereich wie „Dach“ verschwand, sobald dort nur noch Messwerte lagen. Ein eingerichteter Raum und ein Raum mit Solarwerten bleiben jetzt sichtbar.
- Neu: Bereich „Solaranlage“ in der Raumansicht: aktuelle Leistung, Ertrag heute und insgesamt, Prognose, dazu die Prognose je Dachfläche aus Solcast. Reihenfolge und Sichtbarkeit unter Einstellungen > Dashboard > Raum.

## 0.47.0 (01.01.2027)

- Neu: Angaben auf den Namensschildern im Haus und im Grundriss auswählen und ordnen: Reinigung, offene Fenster und Türen, laufende Musik, Haushaltsgeräte, Beschattung, Heizung, Temperatur, Luftfeuchte, zusätzlicher Wert. Wahlweise bis zu drei zugleich.
- Neu: Symbole im Schild einzeln wählbar: Licht, Anwesenheit, Musik.
- Geändert: „Nur Name“ zeigt wirklich nur den Namen. Wer das bisher eingestellt hatte, behält die Meldungen zu Reinigung und offenen Fenstern. Ein Rauchalarm erscheint immer.

## 0.46.0 (01.01.2027)

- Neu: Höhe je Raum im Grundriss einer Etage, in Etagen oder in Schritten von 0,1 m bis 9 m. So liegt das Dach über dem Balkon. Darunter steht wahlweise eine Hauswand oder nichts. Räume auf verschiedenen Höhen dürfen übereinander liegen.

## 0.45.0 (01.01.2027)

- Neu: Vorlage „Flachdach mit PV“ für einen Bereich wie „Dach“: Gründach mit Kiesrand, Blechkante rundum, geneigte PV-Reihen, Dachabläufe und Lüfterrohre. Alles lässt sich auch einzeln einfügen und verschieben.
- Neu: PV-Reihe mit 1 bis 8 Modulen, die Neigung folgt der Drehung.
- Neu: Ein Raum mit PV-Modulen zeigt im Namensschild die aktuelle Solarleistung, wenn dort Werte eingeschaltet sind.
- Geändert: Die Seite „Räume“ in den Einstellungen weist darauf hin, dass man einen Raum antippen kann, und zeigt je Raum „Einstellen“.
- Geändert: Eine Vorlage im Freien setzt auch das Geländer oder die Dachkante.

## 0.44.0 (01.01.2027)

- Geändert: Die Ansicht „Medien“ ist ein großer Player: links Cover, Titel, Fortschritt, Wiedergabe und Lautstärke, rechts „Als Nächstes“, „Musik“ und „Lautsprecher“. Der Hintergrund nimmt die Farben des Covers an. Oben wählst du den Raum. Ein Tipp auf das Cover öffnet ihn bildschirmfüllend.
- Neu: Warteschlange von Music Assistant. Antippen startet einen Titel, am Griff lässt er sich verschieben.
- Neu: Stern legt den laufenden Titel bei Music Assistant als Favorit ab.
- Geändert: In der Raumansicht und auf der Statuskarte steht ein kompakter Player mit Bild, Titel, Pause, Weiter und Lautstärke. Antippen öffnet den großen.
- Geändert: Steht in einem Raum nur ein Lautsprecher, heißt er wie der Raum.

## 0.43.1 (01.01.2027)

- Neu: Sichtbare Szenen je Raum auswählen, einzeln oder eine ganze Gruppe (z. B. „Obergeschoss“) auf einmal. Zu finden unter Räume und Geräte > Raum > „Szenen“ oder über „Auswählen“ neben den Szenen in der Seitenleiste.
- Geändert: Szenen stehen in der Seitenleiste nach Hue-Raum und Zone getrennt, der Gruppenname steht als Überschrift statt auf jeder Taste.

## 0.43.0 (01.01.2027)

- Neu: Medien. Eigene Ansicht mit allen Lautsprechern, Karte im Raum, Statuskarte und Fenster mit Wiedergabe, Lautstärke, Quelle und gemeinsamem Abspielen. Mit Music Assistant auch Playlists, Radio, Alben, Künstler, Titel, Podcasts und Suche.
- Neu: Ist ein Lautsprecher doppelt vorhanden (Sonos oder Apple TV und Music Assistant), erscheint er einmal und wird über Music Assistant gesteuert. Fällt Music Assistant aus, steuert das Panel ihn direkt.
- Neu: Möbel „Lautsprecher“: Soundbar, Regallautsprecher, kleiner Lautsprecher, Bild mit Lautsprecher, Standlautsprecher, Subwoofer. Läuft Musik, zeigt das Bild eine Note, Antippen öffnet das Fenster.
- Neu: Anwesenheit simulieren für den Urlaub, unter Einstellungen > Automationen. Vorgabe: Aus.
- Geändert: Einstellungen neu gegliedert. „Dashboard Tablet und PC“ und „Dashboard iPhone“ sind getrennt, jeweils mit Start, Haus, Etage, Raum, Statuskarten sowie Kopf und Reiter. Das iPhone startet mit den bisherigen Werten. Hinweistexte überarbeitet.
- Neu: Etagen der Ansicht „Haus“ ein- und ausblenden und sortieren, getrennt für Tablet und iPhone.
- Neu: Einzelne Geräte je Raum mit einem Schalter ausblenden. Die Taste neben der Temperatur öffnet diese Liste. Der Musik-Schalter eines LED-Streifens ist ausgeblendet, er steckt im Fenster der Lampe.
- Geändert: Seitenleiste breiter, Szenen und lange Namen brechen um statt bis an den Rand zu laufen.
- Behoben: Die Datumsfelder der geplanten Abwesenheiten überlappten auf dem iPad.
- Behoben: Nicht vorhandene Symbole wie `mdi:tv` werden durch das passende ersetzt.
- Hinweis: Vor einer Rückkehr zu 0.42.0 einen Export machen, ältere Versionen kennen die neuen Felder nicht.

## 0.42.0 (31.12.2026)

- Neu: Lampen mit Musikmodus (Aqara LED Strip T1 über Zigbee2MQTT) zeigen im Fenster den Abschnitt „Musikmodus“ mit Muster und Empfindlichkeit. Bei einer Lampengruppe gilt die Auswahl für alle Streifen.

## 0.41.0 (31.12.2026)

- Neu: Das Fenster einer Lampe zeigt ihre Effekte (z. B. Kerze, Feuer, Funkeln) zum Auswählen, der laufende Effekt ist markiert.
- Neu: Darunter stehen die Szenen, die diese Lampe mitschalten, getrennt nach Raum und Zone. Dabei steht, wie viele Lampen eine Szene schaltet.

## 0.40.2 (31.12.2026)

- Geändert: Der geöffnete Raum ist am Rahmen um sein Namensschild zu erkennen. Der Rahmen auf dem Boden entfällt, er lag über den Möbeln. Beim Anordnen der Räume im Grundriss bleibt er.
- Geändert: Die Taste „… saugen“ heißt überall „Schnellreinigung“.
- Behoben: Unter dem gewählten Raum in der Raumleiste war eine Kante im Hintergrund zu sehen.

## 0.40.1 (31.12.2026)

- Geändert (iPhone): Beide Etagen passen in der Ansicht „Haus“ auf größeren Geräten ohne Scrollen auf den Bildschirm, die Tasten „OG“ und „EG“ liegen im freien Eck des Bildes.
- Geändert (iPhone): Namensschilder kleiner, weniger Leerraum unter der Leiste, gleichmäßige Abstände im Kopf.
- Behoben (iPhone): Unter den Etagen war eine Kante im Hintergrund zu sehen. Beim Scrollen scheint der Inhalt nicht mehr zwischen den Tasten durch.

## 0.40.0 (31.12.2026)

- Geändert: iPhone-Ansicht überarbeitet. Haus, Etage und Raum liegen in einem Reiter: oben die Etagen, darunter der Grundriss und die Räume als Liste mit Temperatur, Zustand und Schnelltasten. Der Reiter „Räume“ entfällt.
- Neu: Raumleiste im geöffneten Raum, damit wechselst du direkt in den Nachbarraum.
- Geändert: Kopf auf dem iPhone in einer Zeile. In der Energie-Ansicht erscheinen Solar, Netz und Speicher nicht mehr doppelt.
- Geändert: Schnelltasten auf den Kacheln stehen unter dem Raum statt über dem Bild.
- Behoben: Zeigt die App die Seite erst unter der Statusleiste, blieb oben doppelt Platz frei und unten war die Leiste abgeschnitten. Höhe und Abstand werden jetzt gemessen.

## 0.39.0 (31.12.2026)

- Geändert: Navigation auf Tablet und PC in drei Stufen: Haus, Etage, Raum. Eine Etage zeigt jetzt ihren ganzen Grundriss statt der einzelnen Räume.
- Neu: Raumleiste unter den Etagen. „Gesamt“ zeigt die Etage, die übrigen Tasten öffnen den Raum. Ein Punkt zeigt, wo Licht brennt. Sie ersetzt Zurück-Taste und Pfeile im geöffneten Raum. Der Doppeltipp auf einen Raum bleibt.
- Neu: Einstellungen > Übersicht > Etagenübersicht > „Etage zeigen als“: Grundriss oder Kacheln, je Gerät möglich. Ohne angeordnete Räume erscheinen immer Kacheln. Auf dem iPhone bleibt alles wie bisher.

## 0.38.0 (31.12.2026)

- Neu: Möbel fürs Kinderzimmer: Hochbett mit Schränken und LED-Streifen, Stufen aus Regalwürfeln, Lamellenwand mit Fernseher und zwei LED-Streifen, Kordsofa, Eckborde mit Modellen, Turmventilator.
- Die LED-Streifen im Hochbett und in der Lamellenwand folgen einer gewählten Lampe samt Farbe, Antippen im geöffneten Raum schaltet sie. Der Fernseher zeigt ein Bild, wenn das gewählte Gerät läuft.

## 0.37.0 (31.12.2026)

- Neu: Möbel „Doppelwaschtisch ohne Spiegel“ (Gruppe Bad), sonst gleich wie der Doppelwaschtisch mit Spiegeln.
- Behoben: Nach dem Einschalten des Wandpanels konnte der Bildschirm sofort ausgehen, weil die letzte alte Bewegung zählte. Die Wartezeit beginnt jetzt mit dem Einschalten.

## 0.36.0 (31.12.2026)

- Neu: Export und Wiederherstellen in Teilen. Elf Teile einzeln wählbar, beim Wiederherstellen auch einzelne Räume. Zu jedem Teil steht dabei, was drinsteckt.
- Behoben: Beim Import gingen in 0.35.0 die Einstellungen zum Wandpanel verloren. In der Exportdatei waren sie enthalten, ältere Dateien lassen sich also weiter verwenden.
- Ein Test prüft jetzt, dass jede Einstellung in der Sicherung enthalten ist.

## 0.35.0 (31.12.2026)

- Neu: Einstellungen > Wandpanel. Der Bewegungsmelder am Tablet beendet den Bildschirmschoner und schaltet mit Fully Kiosk Browser auch den Bildschirm ein. Einstellbar: Melder, Wartezeit bis zum Bildschirmschoner und bis der Bildschirm ausgeht, Verhalten nachts (wie tagsüber, gedimmt, nicht wecken), Einschalten bei Rauchalarm, Probe. Vorgabe: Aus.
- Solange Bewegung erkannt wird, bleibt das Dashboard an. Es reagiert nur das Tablet selbst, andere Geräte nicht.

## 0.34.0 (31.12.2026)

- Neu: 26 Möbel und Leuchten fürs Obergeschoss und den Balkon. Küche und Essen: Küchenzeile mit Spüle, Küchenzeile mit Kochfeld, Hochschrank mit Kühlschrank, Massivholztisch, Schalenstuhl, Holzbank. Wohnen: Ledersofa mit Holzgestell, Bücherregal halbhoch, Hochschrank mit Glastüren. Deko: Deckenventilator, Gitarren, Bild, große Zimmerpflanze, Orchideen. Bad: Wand-WC, Vorwand mit WC und Waschbecken. Licht: Deckenpanel länglich und quadratisch, Pendelleuchte länglich. Draußen: Gartentisch mit Glasplatte, Hochlehner, Gasgrill, Hochbeet, Batteriespeicher, Sichtschutz aus Holz, Senkrechtmarkise.
- Neu: Vorlagen „Küche in L-Form“, „Esszimmer mit Holztisch“, „Wohnzimmer mit Ledersofas“ und „Gäste-WC mit Vorwand“.
- Neu: Geländer wahlweise als Glas oder als gemauerte Brüstung mit Handlauf.
- Neue Möbelfarbe „Dunkelbraun“.

## 0.33.1 (31.12.2026)

- Geändert: Die Solarprognose steht nicht mehr in der rechten Spalte der Energie-Ansicht. Sie bleibt im Fenster „Energieübersicht“ (Solarleistung antippen) und auf dem iPhone in der Energie-Ansicht.

## 0.33.0 (31.12.2026)

- Neu: Boden „Graue Eiche“, Dielen mit versetzten Stößen, wechselnder Helligkeit und Maserung. Für alle Räume auf einmal unter Einstellungen > Grundriss und Einrichtung > „Böden“ oder je Raum. Dazu Boden „Beige Fliesen“.
- Neu: 21 Möbel und eine Lampe. Schlafen: Boxspringbett, Einbauschrank mit Holzstreifen, Kleiderschrank mit Spiegeln, Schwingsessel mit Hocker, CD- und Bücherwand, Standventilator, Vorhang. Arbeiten: Vitrinenwand, höhenverstellbarer Schreibtisch, Schreibtisch mit Joysticks, Gaming-Stuhl, Würfelregal niedrig und hoch, Akkusauger. Bad: Doppelwaschtisch mit Spiegeln, Badewanne gefliest, begehbare Dusche, Handtuchheizkörper, Badhochschrank. Flur: Schuhregal, Wandpaneel mit Tablet. Licht: Deckenstrahler zweiflammig.
- Neu: Vorlagen „Schlafzimmer mit Einbauschrank“, „Büro mit Vitrinenwand“, „Bad mit Dusche und Wanne“ und „Flur mit Spiegelschrank“. Sie passen sich der Raumgröße an, lange Möbel werden in kleineren Räumen kürzer.
- Neue Möbelfarben „Grau“ und „Beige Fliesen“.
- Behoben: In jeder Raumkachel stand seit 0.31.0 unten eine Linie mit viel Leerraum darüber. Ursache war ein doppelt vergebener CSS-Name im Solardiagramm. Die Raumbilder sind dadurch wieder größer.

## 0.32.0 (31.12.2026)

- Neu: Möbel „Pergola mit Lamellen“ (Einrichten > Draußen), Vorgabe 2,4 x 6 m, Maße und Farbe einstellbar. Die Lamellen zeigen ihre echte Stellung, das Lichtband im Rahmen leuchtet in der Farbe der Lampe, auch auf dem Boden und im Haus. Antippen im geöffneten Raum schaltet das Licht.
- Beim Einfügen werden Lamellen und Licht des Raums automatisch zugeordnet, wenn sie eindeutig sind. Möbel und Personen darunter bleiben sichtbar.

## 0.31.0 (31.12.2026)

- Neu: Solarprognose für bis zu sieben Tage, in der Energieübersicht und in der Energie-Ansicht. Die Linie zeigt den durchschnittlichen Tagesverbrauch, dazu steht, was heute noch kommt.
- Neu: Hinweis bei PV-Überschuss. Ist der Speicher voll genug und kommt genug Sonne, erscheint „Überschuss“ in der Kopfzeile und welche Geräte sich jetzt lohnen. Auf Wunsch dazu höchstens eine Mitteilung am Tag aufs Handy. Einstellungen > Energie > Überschuss, anfangs aus. Es wird nichts geschaltet.
- Ersetzt die Template-Sensoren `pv_prognose_tag_1` bis `_5` und `pv_ueberschuss_verfuegbar`. Eine nicht erreichbare Steckdose blockiert den Hinweis nicht mehr.

## 0.30.1 (30.12.2026)

- Personen: Akku, Verbindung und Adresse stehen als Zeilen über die ganze Breite und bei jeder Person gleich. Lange WLAN-Namen und Adressen passen hinein. Meldet das Handy etwas nicht, steht das dabei.
- Personen: Der Ort überlagert sich nicht mehr mit der Beschriftung der Karte.

## 0.30.0 (30.12.2026)

- Neu: Rauchmelder (auch Gas- und CO-Melder). Schlägt einer an, erscheint der Alarm mit Raum und Etage auf jedem geöffneten Panel über allem, auch über dem Bildschirmschoner.
- Neu: Einstellungen > Sicherheit > Rauchmelder. Einstellbar: laute Meldung aufs Handy mit Wiederholung, alle Rauchmelder mitheulen lassen, Lampen einschalten, Rollläden öffnen. Alles ist anfangs aus. Dazu Proben für Meldung und Sirenen und die letzten Alarme.
- Neu: Schwache Batterie und nicht erreichbare Melder werden gemeldet, Statuskarte „Rauchmelder“.

## 0.29.0 (30.12.2026)

- Kopfzeile: neben der Solarleistung jetzt auch Netz (Bezug oder Einspeisung) und Speicher (Leistung und Ladestand), einzeln einschaltbar unter Einstellungen > Energie, auch je Gerät.
- Einstellungen: „Energie“ ist jetzt ein eigener Bereich mit den Seiten Anzeige, Speicher sowie Preis und Quellen.
- „Über Home-Panel“ mit Urheber, MIT-Lizenz, Haftungsausschluss und Hinweis zu Marken. Neue Datei `LICENSE`.

## 0.28.0 (30.12.2026)

- Akku nach Prognose: „Abgabe bei wenig Sonne“ ist jetzt „Fest“ oder „Dynamisch“. Dynamisch verteilt den Speicher über dem Mindestladestand (Vorgabe 25 %) und die Sonne der nächsten 24 Stunden gleichmäßig. Ab dem Mindestladestand abwärts gibt es nur das Minimum (Vorgabe 50 W).

## 0.27.0 (30.12.2026)

- Haus: Ist jemand in einem Raum, steht jetzt eine kleine Person im Namensschild, neben der Lampe. Die Figur im Raum entfällt, damit überlagert sich nichts mehr. Ohne Beschriftung erscheint nur ein kleines rundes Schild. Zurück zur Figur: Einstellungen > Grundriss und Einrichtung > „Im Haus“ > „Anwesenheit“.

## 0.26.1 (30.12.2026)

- Einstellungen > Automationen: „Rollläden“ heißt jetzt „Beschattung“.
- Fenster der Solarleistung heißt jetzt „Energieübersicht“.

## 0.26.0 (30.12.2026)

- Neu: Einstellungen > Übersicht > Energie > „Akku nach Prognose“ für die Anker Solarbank. Kommt weniger Sonne als der durchschnittliche Tagesverbrauch, gibt sie nur wenig ab und der Speicher füllt sich auf 60 bis 80 %. Sonst gilt die volle Leistung. Grenzen, Leistung und Zeitraum sind einstellbar. Vorgabe: aus, zum Ausprobieren gibt es „Nur anzeigen“.

## 0.25.1 (30.12.2026)

- Energie, Kachel „Speicher“: Der Ladestand steht groß oben, in derselben Schrift wie die Autarkie, ohne „SOC“. Darunter Entladen und Geladen.

## 0.25.0 (30.12.2026)

- Neu: Ein Gerät kann zusätzlich in anderen Räumen stehen, zum Beispiel eine Lichterkette, die vom Wohnzimmer bis in die Küche reicht. Einstellungen > Räume und Geräte > Raum > Geräte > „Aus anderen Räumen“. In den Statuskarten zählt es nur einmal.
- Neu: Möbel „Fernseher mit Ambilight“, auf dem Lowboard oder an der Wand. Fernseher und Licht sind ein Element: Lampe wählen, fertig. Das Licht erscheint hinter dem Bildschirm in der echten Farbe.
- Neu: Fernseher können im Raumbild ein Bild zeigen, solange sie laufen, erkannt an einem Mediengerät oder am Stromverbrauch (über 30 W).
- Vorhandene Fernseher lassen sich umstellen, ohne sie neu zu platzieren.
- Fenster der Solarleistung heißt „Energieflussübersicht (heute)“, die Beschriftungen darin sind kürzer. Der Speicherstand steht in einer Zeile, zum Beispiel „2,6 kWh von 12,8 kWh“.

## 0.24.0 (30.12.2026)

- Neu: Einstellungen > Grundriss und Einrichtung > „Böden“ mit einem Boden für das ganze Haus, auf Wunsch auch für Räume mit eigenem Boden. Balkon und Terrasse behalten ihren.
- Neu: Einstellungen > Anzeige > Startbildschirm > „Home-Panel als Startseite für alle“. Home Assistant öffnet dann bei allen Benutzern zuerst das Home-Panel. Ausschalten oder Löschen der Integration stellt den Stand davor wieder her.

## 0.23.0 (30.12.2026)

- Neu: Energie > „Geräte“. Leistung, Verbrauch und Kosten je Raum mit Schalter, dazu Leistungsverteilung, die fünf größten Verbraucher und Hinweise auf Standby. Tag, Woche, Monat und Jahr.
- Neu: Rekordtag, Wirkungsgrad des Speichers und Speicherzyklen in der Energie-Übersicht.
- Neu: Einstellungen > Grundriss und Einrichtung > „Wände“ mit einer Wandfarbe für das ganze Haus, auf Wunsch auch für Räume mit eigener Farbe.
- Neu: Steckdosen mit dem Label „Always on“ sind geschützt und lassen sich im Panel nicht ausschalten.
- Geändert: Die Reiter heißen „Räume“ und „Wände“.
- Behoben: War ein Gerätezähler neu begonnen worden, fehlte sein früherer Verbrauch in der Jahres- und Monatsansicht.
- Geändert: Messwerte einer Steckdose werden schneller gefunden, das entlastet ältere Tablets.

## 0.22.2 (30.12.2026)

- Geändert: Die Kachel „Aus dem Akku“ heißt „Speicher“ und zeigt Entladen, Geladen und SOC (Ladestand). Der SOC ist der aktuelle Stand und entfällt bei vergangenen Zeiträumen.

## 0.22.1 (30.12.2026)

- Geändert: In der Kachel „Solarstrom“ steht die Prognose über der Ersparnis.

## 0.22.0 (30.12.2026)

- Neu: Eigenes Fenster für Lampen (Helligkeit, Lichtfarbe, Farben) und Steckdosen (Leistung, Verbrauch mit Kosten, Verlauf der letzten 24 Stunden). Es öffnet sich beim Antippen des Namens, „Mehr in Home Assistant“ führt zum bisherigen Dialog.
- Neu: Ausschalt-Timer für Lampen und Steckdosen. Er läuft in Home Assistant, auch wenn kein Panel geöffnet ist, und übersteht einen Neustart.
- Neu: Hausansicht ohne Beschriftung. Einstellungen > Grundriss und Einrichtung > „Im Haus“ > Beschriftung > „Nichts“, je Gerät möglich.
- Geändert: Auf Tablet und PC geht der Kopf über die ganze Breite. Inhalt und rechte Spalte beginnen darunter auf einer Linie.
- Geändert: In der Energie-Ansicht steht rechts nur noch „Größte Verbraucher“. Den Energiefluss zeigt das Fenster der Solarleistung. Ist sie im Kopf ausgeblendet, bleibt er in der Ansicht.
- Geändert: Energiewerte stehen immer mit Einheit und jede Angabe in eigener Zeile. „bis jetzt“ entfällt, verglichen wird weiter bis zur gleichen Uhrzeit.
- Geändert: Der Lichtkreis im Raumbild ist größer, liegt über dem Esstisch und reicht in offen angrenzende Räume.
- Behoben: In den Lichtregeln fehlten Leuchten, die in Home Assistant eine Gruppe sind, zum Beispiel eine Deckenlampe aus mehreren Birnen. Status-LEDs stehen nicht mehr zur Auswahl.
- Behoben: Der Pfeil in Auswahllisten war auf dem iPad kaum zu sehen.

## 0.21.0 (30.12.2026)

- Neu: Taster übersteuern die Lichtregel ihres Raums. Nach einem Tastendruck schaltet die Regel weder ein noch aus, bis im Raum für die eingestellte Zeit keine Bewegung war. Taster lassen sich je Regel abwählen oder aus anderen Räumen ergänzen.
- Geändert: Schaltet jemand das Licht in der App aus, gilt das auch direkt nach dem automatischen Einschalten und auch dann, wenn das Licht nicht von der Regel kam.

## 0.20.0 (30.12.2026)

- Neu: Die Energie-Ansicht zeigt beim Solarstrom die Ersparnis: selbst verbrauchter Solarstrom, direkt und über den Akku, mal Fixpreis.
- Neu: Einstellungen > Übersicht > Energie > Fixpreis. Ohne Eintrag gilt der Preis aus dem Energie-Dashboard.
- Geändert: Namensschilder im Haus sind etwas kleiner und bleiben eher im eigenen Raum. In engen Räumen steht die Temperatur unter dem Namen.
- Neu: Einstellungen > Grundriss und Einrichtung > Grundriss > Etage > „Namen“. Dort lassen sich die Schilder verschieben, einzeln oder alle wieder automatisch platzieren und auf den reinen Namen kürzen.

## 0.19.0 (30.12.2026)

- Neu: Ein Tipp auf die Solarleistung im Kopf öffnet ein Popup mit dem aktuellen Energiefluss, Verbrauch, Solarstrom und Autarkie von heute sowie dem Speicherstand. Von dort geht es zur Energie-Ansicht.
- Geändert: Raumnamen stehen im Haus auf Schildern. Jedes Schild sucht sich einen freien Platz im eigenen Raum, möglichst nicht über Möbeln oder Wänden.
- Neu: Brennt in einem Raum Licht, ist sein Schild im Haus warm hinterlegt und zeigt eine Lampe. Der Lichtschein auf dem Boden ist im Haus kräftiger.

## 0.18.0 (30.12.2026)

- Neu: Ansicht „Energie“ neben den Etagen, auf dem iPhone in der unteren Leiste.
  - Gerade jetzt: Leistung und Fluss zwischen Solar, Netz, Akku und Haus
  - Tag, Woche, Monat und Jahr mit Zurückblättern
  - Verbrauch, Stromkosten, Solarstrom, Autarkie, Akku und Netzbezug mit Zählerstand
  - Diagramm für Verbrauch oder Solarstrom mit Prognose, auch als Tabelle
  - Größte Verbraucher und der Anteil, der nicht einzeln gemessen wird
- Die Quellen kommen aus dem Energie-Dashboard von Home Assistant. Das Panel liest nur.
- Neu: Die aktuelle Solarleistung steht im Kopf neben Wetter und Personen.
- Behoben: Wurde eine Rollladen-Regel eingeschaltet, während der Rollladen fuhr, konnte das als Bedienung von Hand gelten.
- Neu: Einstellungen > Übersicht > Energie zum Ein- und Ausblenden, je Gerät möglich.

## 0.17.0 (30.12.2026)

- Neu: Einstellungen > Grundriss und Einrichtung > „Im Haus“. Je Raum wählbar, auf welcher Etage er in der Hausansicht erscheint, auch auf einem Flachdach.
- Neu: Balkon mit Geländer. Bei der L-Form ist die Breite beider Arme einstellbar. Räume dürfen bis 20 m lang sein.
- Neu: Die Solaranlage auf dem Dach zeigt ihre aktuelle Leistung.
- Neu: Möbel haben eigene Maße (Breite, Tiefe, Höhe, bei Wandmöbeln auch der Abstand zum Boden).
- Neu: Fernseher an der Wand und Wandregal.
- Neu: „Fenster und Türen“ mit Standardmaßen und Farben für das ganze Haus.
- Geändert: Möbel haben realistische Höhen. Die Küchenzeile verdeckt das Fenster nicht mehr.
- Neu: Automationen > Licht. Licht bei Bewegung je Raum, mit Nachtlicht, Tageszeiten, Sonnenstand oder Helligkeitssensor und Pause bei laufendem Gerät oder Schlafmodus.
- Neu: Automationen > Reinigungsplan mit Wochentagen, Uhrzeit, Räumen und „nur wenn unterwegs“.
- Behoben: Der Doppeltipp auf einen Raum konnte auf langsamen Geräten verloren gehen. Eine hängende Animation sperrt den Wechsel nicht mehr.

## 0.16.0 (30.12.2026)

- Geändert: Die Einstellungen sind in sechs Bereiche gegliedert: Anzeige, Grundriss und Einrichtung, Räume und Geräte, Übersicht, Automationen, System. Auf Tablet und PC stehen die Seiten eines Bereichs als Reiter oben.
- Neu: „Räume einrichten“ zeigt alle Räume als Bild und führt direkt zum Einrichten.
- Neu: „Gerätearten“ blendet ganze Arten aus, zum Beispiel Szenen oder Steckdosen.
- Neu: Personen erscheinen im Kopf als Porträts mit Rand und Zeichen für zu Hause, unterwegs oder unbekannt. Ein Tipp öffnet direkt die Details, die Liste dazwischen entfällt.
- Geändert: Weiße Wände sind leicht gedeckt, damit sich Fensterrahmen und Möbel abheben.
- Geändert: Die Seite eines Raums ist in Raum, Geräte, Ansicht und zusätzliche Werte aufgeteilt.

## 0.15.0 (30.12.2026)

- Neu: Einstellungen > Automationen > Rollläden. Eine Regel je Rollladen ersetzt mehrere einzelne Automationen:
  - morgens öffnen, abends schließen, zusätzlich ein Schalter wie der Schlafmodus
  - Fensterkontakt mit Lüftungsspalt in der Nacht
  - Sonnenschutz nach Sonnenstand, Temperatur und Wetter
  - Beschattung, solange jemand im Raum ist oder ein Gerät läuft (Leistungsmessung), auf Wunsch mit Lichtszene
  - Schließen bei Sturm
- Die wichtigste Bedingung gewinnt: Sturm, Nacht, Fenster, Handbedienung, Nutzung, Sonnenschutz.
- Neue Regeln sind ausgeschaltet. Beim Einschalten bietet das Panel an, vorhandene Automationen für denselben Rollladen auszuschalten. Gelöscht wird nichts.

## 0.14.4 (30.12.2026)

- Geändert: Die Figur für Anwesenheit steht still und bewegt sich nicht mehr auf und ab.

## 0.14.3 (30.12.2026)

- Neu: Einstellungen > Raumansicht > „Raumbild in der Bedienung“ blendet auf Tablet und PC das kleine Raumbild in der rechten Spalte ein oder aus. Vorgabe: aus.
- Behoben: Neue Einstellungen eines Bereichs, der auf einem Gerät eigen ist, wurden für alle Geräte gespeichert.

## 0.14.2 (30.12.2026)

- Behoben: Die Einstellungsseiten ließen sich auf Tablet und PC nicht mehr scrollen (Fehler seit 0.14.0).
- Geändert: Der Bildschirmschoner wird immer für jedes Gerät einzeln gespeichert. Bis zur ersten Änderung gelten auf einem Gerät die bisherigen Werte.
- Geändert: Auf Tablet und PC steht in der Seitenleiste kein Raumbild mehr. Auf dem iPhone bleibt es.

## 0.14.1 (30.12.2026)

- Geändert: Der Boden wird nicht mehr komplett in der Lichtfarbe eingefärbt. Jede brennende Leuchte hat ihren eigenen Schein am Schirm und einen weichen Lichtfleck auf dem Boden, in ihrer Farbe und Helligkeit. Brennt nur Licht, das nicht im Raum eingezeichnet ist, erscheint ein dezenter Fleck in der Raummitte.
- Geändert: Offene Türen und Fenster haben keinen braunen Rahmen mehr.

## 0.14.0 (30.12.2026)

- Neu: Doppeltipp auf einen Raum (im Haus oder auf der Kachel) fährt mit einer Animation in den Raum hinein. Er steht dann groß im Hauptbereich, daneben die Bedienung. Auf dem iPhone genügt im Haus ein Tipp.
- Neu: Treppe als Element im Raum: nach oben oder unten, gerade oder mit Kehre, mit Geländer, Länge, Breite und Höhe in 0,1 m. Sie darf auch im Ausschnitt neben dem Raum liegen.
- Behoben: Offene Türen und Fenster sind im Haus als geöffneter Flügel zu sehen. Bisher war dort nur ein heller Rahmen.
- Geändert: Türen, die nach außen öffnen, bleiben auch geöffnet erkennbar.

## 0.13.1 (30.12.2026)

- Geändert: Rollläden zeigen ihre Stellung nur noch als Bild, ohne Text. Fensterrahmen, Lamellen und Endstab sind deutlicher gezeichnet.

## 0.13.0 (30.12.2026)

- Neu: Haushaltsgeräte (z. B. Waschtrockner und Geschirrspüler über Home Connect) mit Zustand, Restzeit, Endzeit, Programm und Fortschritt auf Kachel, im Raumbild und in der Raumansicht.
- Neu: Rollläden mit Kasten, Lamellen und Schild (zu, offen, Prozent, öffnet, schließt), auch an den vorderen Wänden gut sichtbar.
- Neu: Öffnungsrichtung der Türen einstellbar (Anschlag links oder rechts, in den Raum oder nach außen). Zimmertüren im Flur öffnen von allein in das Zimmer. Geschlossene Türen haben eine Klinke.
- Neu: Fenster mit 1 bis 4 Flügeln, Ausrichten links, mittig, rechts oder gleichmäßig verteilt. Fenster an offenen Seiten haben eine Brüstung und hängen nicht mehr in der Luft.
- Neu: Möbel „Hochbett mit Regal“ und „Geschirrspüler“.
- Geändert: Vorgabe für Fenster: Brüstung 0,9 m und Höhe 1,3 m (vorher 1,2 m und 1,1 m).
- Behoben: Im Bildschirmschoner lagen Listen und Termine über der Uhrzeit (Fehler aus 0.12.0). Sie stehen jetzt unten rechts.

## 0.12.0 (30.12.2026)

- Neu: Wandhöhe einstellbar, getrennt für Raumbilder und Haus, mit Vorschau (Haus und Grundriss > Wandhöhe). Vorgabe Raumbilder 2,0 m (vorher 2,5 m), Haus 1,4 m (vorher 1,1 m).
- Neu: Kleine Räume wie ein WC werden im Bild nicht mehr so stark vergrößert, ihre Wände wirken dadurch nicht mehr riesig.
- Neu: Die Person steht auf einer freien Fläche statt im Möbel und lässt sich beim Einrichten verschieben.
- Neu: Lampen aus Home Assistant mit einem Tipp als Leuchte einfügen. Fünf weitere Arten: Lichtsäule, Schreibtischlampe, flache Deckenleuchte, Deckenstrahler und beleuchteter Weihnachtsbaum. Einstellbar sind Art, Größe, Höhe, Lichtfarbe und Lampe. Der Schein richtet sich nach der Helligkeit.
- Neu: Im geöffneten Raum schaltet Antippen einer Leuchte die zugeordnete Lampe.
- Entfernt: automatische Deckenlampe in den Raumbildern.

## 0.11.2 (30.12.2026)

- Geändert: Raumgröße, Ausschnitte und Längen (Trennwand, Bücherregal, Lichterkette, LED-Streifen) in Schritten von 0,1 m, mit Tasten, durch Eintippen oder Ziehen. Räume sind von 1 bis 12 m möglich (vorher 1,2 bis 9 m).

## 0.11.1 (30.12.2026)

- Geändert: Grundriss und Raumbilder gelten immer für alle Geräte. Hat ein Gerät seit 0.11.0 eigene, ergänzen sie das Gemeinsame. Der alte Stand liegt danach in `.storage/home_panel.config_0_11_0`.
- Behoben: Eigene Reihenfolge oder ausgeblendete Räume eines Geräts haben dort den automatisch angeordneten Grundriss verschoben.

## 0.11.0 (30.12.2026)

- Neu: Export und Import. Alle Einstellungen lassen sich als Datei sichern und wiederherstellen, wahlweise nur die gemeinsamen oder nur die der einzelnen Geräte. Vor jedem Import und Zurücksetzen wird der bisherige Stand gesichert und lässt sich zurückholen.
- Neu: Eigene Einstellungen je Gerät (Einstellungen > Dieses Gerät), einzeln wählbar für acht Bereiche. Jede Seite zeigt an, ob sie für alle Geräte oder nur für dieses gilt.
- Neu: Raumform „Flur-Form“ mit zwei unabhängigen Ausschnitten. Aus einer L-Form wird sie passend erweitert, Möbel und Türen wandern mit.
- Neu: Türen zu anderen Räumen mit einem Tipp einfügen, samt Türsensor und Namen im Bild.
- Neu: Heizkörper ist als solcher erkennbar und lässt sich verschieben, in Größe und Farbe ändern oder entfernen.
- Behoben: Die Bodenkante hatte immer die Farbe von Holz, jetzt die des gewählten Bodens.
- Behoben: Temperatursensoren in °F wurden als °C angezeigt.

## 0.10.0 (29.12.2026)
- Neu: Wetter-Popup beim Antippen der Temperatur: aktuelles Wetter mit passendem Himmel und echter Mondphase, Temperaturkurve für 24 Stunden, Vorhersage für die nächsten Tage.
- Neu: Farbe für Türen, dazu die Rahmenfarbe von Fenstern, Balkontüren und Durchgängen.
- Neu: Möbel „Bücherregal“ (Länge einstellbar) und Gruppe „Licht“ mit Steh-, Tisch-, Hänge- und Wandleuchte, Lichterkette, LED-Streifen, Leuchtwürfel, Kerzen und Laterne. Sie leuchten im Bild mit dem Licht im Raum oder mit einer bestimmten Lampe.
- Neu: Fenster und Türen in Schritten von 0,1 m: Breite, Höhe, Abstand zur Ecke und bei Fenstern die Brüstungshöhe. Werte lassen sich auch eintippen.
- Geändert: Farben und Böden wählst du überall direkt über Farbfelder, kurze Listen über Tasten. Dropdowns gibt es nur noch bei langen Listen und bei den Geräten eines Raums.
- Geändert: Weiße Möbel und Türen sind in der dunklen Ansicht heller.

## 0.9.1 (29.12.2026)
- Behoben: In der dunklen Ansicht waren Wand- und Bodenfarben so stark abgedunkelt, dass sie nicht mehr zur Einstellung passten (Weiß erschien graugrün).

## 0.9.0 (29.12.2026)
- Neu: Raumformen Rechteck, L, T, U und Z, drehbar, Ausschnitt per Anfasser oder in Schritten einstellbar. Räume dürfen im Grundriss ineinandergreifen.
- Neu: Fenster und Türen in beliebiger Zahl an jeder Wand platzieren, mit Art, Breite, Sensor (auch aus dem Nachbarraum) und Rollladen.
- Neu: Wände einzeln hoch, niedrig oder offen, mit eigener Farbe. Ziehen einer Außenwand ändert die Raumgröße.
- Neu: Trennwand, halbhohe Wand und Säule zum freien Aufstellen.
- Neu: Fenster und Türen sind auch in der Hausansicht zu sehen.
- Geändert: Sind mehrere Kontakte einer Art im Raum, bekommt jeder seinen eigenen Platz.
- Einstellungen aus 0.6 bis 0.8 werden übernommen.

## 0.8.0 (29.12.2026)
- Neu: Kamerabilder in der Raumansicht, als Statuskarte „Kameras“ und auf Wunsch auf der Raumkachel. Antippen zeigt das Bild groß, „Live“ öffnet den Dialog von Home Assistant.
- Neu: Einstellungen > Kameras: Abstand der Bilder, Schutz für Akku-Kameras (laden nur auf Antippen).
- Neu: Hinweis auf erkannte Person, Haustier, Fahrzeug, Besucher oder Paket, wenn die Kamera das meldet.
- Intern: neue Datei `kamera.js`.

## 0.7.0 (29.12.2026)
- Neu: Ansicht je Person mit Foto, Ort, Karte, Akku, Verbindung, Entfernung nach Hause, Alter der Daten und geplanter Abwesenheit. Fehlt der Standort, nennt sie den Grund.
- Neu: Farbschema für das ganze Panel: Akzentfarbe (auch eigene) und Hintergrund. Vorgabe sind die bisherigen Farben.
- Neu: Bewegungsfilter. Bewegung zählt nicht, solange ein Saugroboter im Raum oder auf der Etage reinigt, mit einstellbarem Nachlauf (Einstellungen > Reinigung).
- Neu: „Mitwirkende“ unter „Über Home-Panel“.
- Geändert: Oben steht statt „Anwesenheit unklar“ jetzt z. B. „1 unterwegs, 1 unbekannt“.
- Behoben: Der Saugroboter fuhr im Raumbild über die Kante hinaus und war im Haus von Wänden verdeckt.
- Intern: neue Dateien `person.js` und `farben.js`.

## 0.6.0 (29.12.2026)
- Neu: Raum einrichten. Möbel antippen, ziehen, drehen, umfärben, kopieren und entfernen; Raumgröße, Boden, Wände sowie Lage von Fenstern und Türen einstellen.
- Neu: Hausansicht mit allen Räumen als 3D-Bild, Licht, offenen Fenstern, Bewegung und Saugroboter.
- Neu: Grundriss je Etage durch Ziehen anordnen.
- Neu: Startbildschirm wählbar: Haus oder eine bestimmte Etage.
- Neu: Räume pro Zeile, getrennt für Tablet und iPhone. Die Automatik wählt jetzt die größten Raumbilder.
- Geändert: Kacheln sind nicht mehr höher als nötig. Offene Zimmertüren verdecken die Deckenlampe nicht mehr.
- Intern: Raumbilder in `raum.js`, Bearbeiten in `editor.js`.

## 0.5.0 (29.12.2026)
- Neu: Fenster, Außentüren und Zimmertüren werden unterschieden (automatisch erkannt, änderbar unter Einstellungen > Fenster und Türen).
- Geändert: Zimmertüren melden auf Kacheln und in der Statuskarte nicht mehr „offen“. Abschaltbar mit „Als offen melden“.
- Neu: Kachel und Statuskarte nennen, was offen ist, z. B. „Schlafzimmer: Fenster offen“.
- Neu: Fenster und Türen erscheinen offen oder geschlossen im Raumbild.
- Neu: Liste der Kontakte ohne Raum, die deshalb nicht im Panel stehen.
- Behoben: „seit …“ zeigte nach einem Neustart von Home Assistant die Startzeit statt der echten Zeit. Unsichere Zeiten bleiben jetzt weg.

## 0.4.0 (29.12.2026)
- Neu: Einstellungen als ganze Seite, nach Themen gruppiert, mit Unterseiten und „Rückgängig“.
- Neu: Personen und Anwesenheit: Personen ein- und ausblenden, Geräte zur Erkennung zuordnen (gilt für ganz Home Assistant), geplante Abwesenheiten eintragen.
- Neu: Bewegungs- und Präsenzmelder in Kachel, Raumbild, Raumansicht und als Statuskarte.
- Neu: Inhalte von Kachel und Raumansicht wählbar, allgemein und je Raum; Reihenfolge der Bereiche und Statuskarten änderbar.
- Neu: zusätzliche Werte je Raum (z. B. CO2), Luftfeuchte, Sensor für die Raumtemperatur, Schnelltaste für die Beschattung.
- Neu: Geräte auf „Nur in der Raumansicht“ stellen, z. B. Zimmertüren.
- Geändert: Die Oberfläche besteht jetzt aus `home-panel.js` und `settings.js`.
- Test ergänzt: Versionsnummern in Python, Manifest und JavaScript müssen übereinstimmen.

## 0.3.0 (29.12.2026)
- Neu: Bildschirmschoner (Tablet und PC) mit einstellbarer Zeit, wählbarer Hintergrundfarbe und wählbaren Inhalten: Uhrzeit, Datum, Wetter, Termine, Einkaufsliste. Antippen weckt auf, ohne etwas zu schalten.
- Neu: Kalender und Listen in den Einstellungen auswählbar, auch mehrere.
- Neu: Statuskarten für Termine (14 Tage) und Einkaufsliste (abhaken, hinzufügen).

## 0.2.0 (29.12.2026)
- Behoben: gleichmäßige Abstände zwischen den Kachelreihen auf großen Bildschirmen (iPad).
- Behoben: „Niemand da“ erscheint nur noch, wenn der Aufenthaltsort aller Personen bekannt ist.
- Neu: Reinigung einzelner Räume mit dem zuständigen Saugroboter (Zuordnung aus Home Assistant).
- Neu: Schnelltaste „Raum saugen“ auf jeder Raumkachel und im Raum.
- Neu: Art, Saugstufe, Wassermenge, Wischroute und Durchgänge; angeboten wird nur, was der Roboter kann.
- Neu: mehrere Räume zusammen reinigen (Statuskarte Saugroboter).
- Neu: Fortschritt, Pause, Zur Station, Hinweise bei Fehlern der Station (z. B. Frischwasser leer).
- Nach der Reinigung werden die vorherigen Einstellungen des Roboters wiederhergestellt, auch nach einem HA-Neustart.
- Neu in den Einstellungen: Saug-Taste ein/aus, Vorgaben für „Raum saugen“, Sperre durch ein eigenes Skript.

## 0.1.1 (29.12.2026)
- Behoben: neue Prüfbibliothek `probatio` von Home Assistant 2026.12 wird verwendet (ältere Versionen weiter mit `voluptuous`).
- Behoben: Panel füllt in Home Assistant die volle Bildschirmhöhe.
- Behoben: einzelne Räume einer Etage werden nicht mehr überhoch dargestellt.
- Getestet: kompletter Durchlauf mit Home Assistant 2026.12.3.

## 0.1.0 (29.12.2026)
- Projektname „Home-Panel“ (vorher Arbeitstitel „Raumpanel“).
- Erste Version: Tablet- und iPhone-Ansicht aus Etagen und Bereichen.
- Licht, Beschattung, Heizung, Szenen, Medien, Saugroboter, Schlösser, Fenster/Türen, Schalter.
- Raumbilder mit echtem Licht-, Rollladen- und Heizungszustand.
- Einstellungen: Titel, Farben, Wetter, Rückkehrzeit, Räume sortieren/ausblenden, Geräte sperren/ausblenden.
