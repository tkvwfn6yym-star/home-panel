# Anleitung für Tester

[English](TESTING.md)

Danke, dass du Easy-Home-Panel ausprobierst! Du musst nicht alles testen. Jede einzelne Beobachtung hilft.

## Bevor du anfängst

- Erstelle ein Vollbackup von Home Assistant.
- Installiere Easy-Home-Panel wie in der [Anleitung](README.de.md#installation) beschrieben.
- Deine bisherigen Dashboards bleiben unverändert. Alle Automationen von Easy-Home-Panel sind anfangs aus.

## Was du ausprobieren kannst

1. **Erster Start:** Öffnet sich der Assistent? Stimmt die Liste der fehlenden Voraussetzungen, und ist sie verständlich? Wo kamst du nicht weiter?
2. **Räume und Geräte:** Sind Räume und Geräte vollständig? Ist etwas falsch zugeordnet oder benannt?
3. **Bedienung:** Schalte Licht, Rollläden, Heizung und Szenen. Zeigt das Bild den echten Zustand?
4. **Grundriss:** Ordne eine Etage an und richte einen Raum ein. Klappt das Ziehen auf deinem Gerät gut?
5. **Darstellung:** Passt alles auf deinen Bildschirm, hell und dunkel? Welches Gerät nutzt du?
6. **Sprache:** Welcher Text klingt falsch oder seltsam? Dafür gibt es ein eigenes Formular.
7. **Energie und Medien**, falls du das Energie-Dashboard oder Music Assistant nutzt: Stimmen die Werte?

Teste Automationen einzeln. Schaltest du eine Regel ein, schalte deine eigene Automation für dasselbe Gerät aus, sonst greifen beide ein.

**Rauchmelder:** Teste nur mit dem Probealarm unter Einstellungen > Sicherheit > Rauchmelder und sag vorher allen im Haus Bescheid. Sirenen sind laut. Verlass dich nicht allein auf Easy-Home-Panel.

## Rückmeldung geben

Öffne ein [Issue](https://github.com/tkvwfn6yym-star/easy-home-panel/issues), je Thema eines, auf Deutsch oder Englisch. Auch Lob und Wünsche sind willkommen. Issues sind öffentlich: Entferne Namen, Adressen und Token, und hänge deine Exportdatei nicht an.

## Zurück zum alten Stand

Exportiere deine Einstellungen, wenn du sie behalten möchtest. Lösche dann die Integration, starte Home Assistant neu und entferne Easy-Home-Panel im Marketplace.
