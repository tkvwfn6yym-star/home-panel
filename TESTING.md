# Guide for testers

[Deutsch](TESTING.de.md)

Thank you for trying Easy-Home-Panel! You do not have to test everything. Every single observation helps.

## Before you start

- Make a full backup of Home Assistant.
- Install Easy-Home-Panel as described in the [README](README.md#installation).
- Your existing dashboards stay as they are. All automations of Easy-Home-Panel are switched off at first.

## What to try

1. **First start:** Does the wizard open? Is the list of missing requirements correct and understandable? Where did you get stuck?
2. **Rooms and devices:** Are rooms and devices complete? Is anything in the wrong place or wrongly named?
3. **Control:** Switch lights, shutters, heating and scenes. Does the picture follow the real state?
4. **Floor plan:** Arrange a floor and furnish one room. Is dragging easy on your device?
5. **Display:** Does everything fit on your screen, in light and dark mode? Which device do you use?
6. **Language:** Which text sounds wrong or odd? Please use the form for translations.
7. **Energy and media**, if you use the energy dashboard or Music Assistant: Are the values correct?

Test automations one at a time. If you switch on a rule, switch off your own automation for the same device, otherwise both will act.

**Smoke detectors:** test only with the test alarm under Settings > Safety > Smoke detectors, and tell everyone at home first. Sirens are loud. Do not rely on Easy-Home-Panel as your only alarm.

## Reporting

Open an [issue](https://github.com/tkvwfn6yym-star/easy-home-panel/issues), one per topic, in English or German. Praise and wishes are welcome too. Issues are public: remove names, addresses and tokens, and do not attach your export file.

## Going back

Export your settings if you want to keep them. Then delete the integration, restart Home Assistant and remove Easy-Home-Panel in the Marketplace.
