# Changelog

Entries before 0.59.0 are a summary. The complete history is available in German: [CHANGELOG.de.md](CHANGELOG.de.md).

## 0.63.0 (2027-01-02)

- New: furniture for small toilets and bathrooms: half-height tiles, pre-wall with ledge, hand basin, mirror, towel on a hook and toilet brush. Their height follows the walls, even in small rooms.
- New: single ceiling spotlight.

## 0.62.1 (2027-01-02)

- Changed: the repository is now called `easy-home-panel`. Links in the documentation and in Home Assistant point to the new address. No changes to the interface.

## 0.62.0 (2027-01-02)

- New: height above the floor for all standing lamps, such as light bars, light sticks, globe and table lamps (0 to 2.3 m). Without your own value they stand on the floor or on the furniture below, as before.

## 0.61.0 (2027-01-02)

- New: furniture group "Scandinavian furniture" with 16 pieces, including wardrobes with sliding or hinged doors, open wardrobe, tall cube shelves, TV bench, wall unit, chest of drawers and a modular sofa. Wardrobes, shelves and sofas gain modules when you make them longer.
- New: 14 lamps, such as light sticks, light bars, globe lamp, recessed and track spotlights, mirror light, path and garden lights. When you add a lamp, Easy-Home-Panel now also uses its model to suggest the shape, for example for Philips Hue.
- New: a second colour for 44 pieces of furniture and lamps, such as worktop, fronts, cushions, frame or bed linen.
- New: free choice of colour for all furniture, and six more fixed colours.
- New: a separate worktop with its own length, depth, thickness and height.
- Note: older versions do not know the new colours and furniture. Export your settings before going back to 0.60.0.

## 0.60.0 (2027-01-02)

- Changed: the project is now called **Easy-Home-Panel** (before: Home-Panel), in the sidebar, settings, notifications and documentation. Your settings, the addresses `/home-panel` and `/home-panel-mobil` and the folder `home_panel` stay the same.
- New: icon and banner drawn with the panel's own 3D view.

## 0.59.1 (2027-01-01)

- Technical: Marketplace categories (blinds, energy, lighting) in the manifest, updated check workflow. No changes to the interface.

## 0.59.0 (2027-01-01)

- New: Home-Panel has its own icon, shown in Home Assistant under Devices & services and in the Marketplace.
- New: README and changelog in English. The detailed German versions are `README.de.md` and `CHANGELOG.de.md`.
- Changed: messages in the Home Assistant log are now in English. The interface, notifications and announcements keep your own language.
- Technical: manifest details for the Marketplace, automatic checks, forms for bug reports and translations.

## 0.54.0 to 0.58.0 (2027-01-01)

- New: six languages: English, German, French, Dutch, Spanish and Italian. Announcements use a matching voice.
- New: setup wizard with a check of the requirements in Home Assistant.
- New: switch-off timer for all lights of a room, a floor or the house.
- New: the smoke detector status card can be hidden. It still appears on smoke, low battery or an unreachable detector.
- Changed: settings reorganised into General, Floor plan and furnishing, Rooms and devices, Displays, Automations, Safety, Energy and System.

## 0.43.0 to 0.53.2 (2027-01-01)

- New: media view with player, queue, favourites and search (Music Assistant), speakers as furniture.
- New: presence simulation while you are away.
- New: spoken smoke alarm announcements, test alarm, and an alarm when sirens sound without a smoke report.
- Fixed (important): silencing a detector during an alarm was reported as an all-clear.
- New: brightness and colour for all lights of an area, free choice of details on room labels, roof with solar panels, height per room.

## 0.30.0 to 0.42.0 (2026-12-30 to 2026-12-31)

- New: smoke, gas and CO alarm on all open panels, with notifications, sirens, lights and shutters.
- New: solar forecast for up to seven days and a hint when there is surplus solar power.
- New: wall panel mode with motion sensor and Fully Kiosk Browser.
- New: export and import of selected parts and single rooms.
- New: navigation from house to floor to room, redesigned iPhone view, light effects, pergola, many more pieces of furniture and room templates.

## 0.18.0 to 0.29.0 (2026-12-30)

- New: energy view with power flow, history, costs, forecast and devices per room.
- New: windows for lights and plugs with switch-off timer, wall buttons take priority over light rules.
- New: Home-Panel as start page for everyone, devices in several rooms, TV with Ambilight, battery control by forecast.
- New: MIT license.

## 0.1.0 to 0.17.0 (2026-12-29 to 2026-12-30)

- First versions: tablet and iPhone view, 3D rooms with furniture editor, floor plan, room cleaning, people with map, weather, cameras, screensaver, shading rules, light on motion, cleaning schedules, settings per device, export and import.
