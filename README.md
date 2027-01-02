# Easy-Home-Panel

![Easy-Home-Panel: your home in 3D, with the rules built in](docs/images/banner-en.jpg)

A dashboard for Home Assistant that builds itself from your floors, areas and devices. It runs on wall tablets, PCs and iPhones, and everything is configured in the panel itself, without YAML.

[Deutsche Anleitung](README.de.md) · [Changelog](CHANGELOG.md)

> **Test phase.** Easy-Home-Panel is young and was developed in a single home. Please make a full backup first and report anything that looks odd.

![House view with both floors, live light and status cards](docs/images/house.jpg)

*The screenshots show the German interface.*

## What it does

- **House, floor, room:** your home as a 3D picture with live light, open windows, shutters, presence and robot vacuum. You arrange rooms and furniture by dragging. More than 160 pieces of furniture and lamps, adjustable in size and colour.
- **Everyday control:** lights, shutters, heating, scenes, switches, appliances, cameras, media players and locks (locks can be closed, never opened).
- **Energy:** power flow, consumption, costs, solar forecast and devices per room, based on the Home Assistant energy dashboard.
- **Cleaning:** clean single rooms or several at once, with cleaning schedules.
- **Automations without YAML:** shading, light on motion, switch-off timers, presence simulation while you are away.
- **Smoke alarm:** full-screen alarm with room and floor, notifications, sirens and spoken announcements.
- **Wall panel:** screensaver with calendar and shopping list, screen control by motion with Fully Kiosk Browser.
- **Six languages:** English, German, French, Dutch, Spanish and Italian.

| View | Address |
|---|---|
| Tablet and PC | `/home-panel` (switches to the phone layout on narrow screens) |
| iPhone | `/home-panel-mobil` |

## More screenshots

| Energy | Roof and balcony |
|---|---|
| ![Energy view with costs, solar power and largest consumers](docs/images/energy.jpg) | ![Flat roof with solar panels and a balcony with a pergola](docs/images/outdoor.jpg) |

<details>
<summary>Settings</summary>

| Floor plan and furnishing | Automations |
|---|---|
| ![Wall height and wall colour for the whole house](docs/images/floor-plan.jpg) | ![One shading rule per shutter](docs/images/automations.jpg) |
| **Device types** | **Colours** |
| ![Show or hide whole device types](docs/images/device-types.jpg) | ![Light and dark mode, accent colour and background](docs/images/colours.jpg) |

</details>

## Requirements

Home Assistant 2026.10 or newer. Development and testing use 2026.12.

Easy-Home-Panel takes everything from Home Assistant, so the basic setup there matters:

- **Floors and areas:** floors become floors, areas assigned to a floor become rooms. Areas without a floor do not appear.
- **Devices:** every device is assigned to an area, otherwise it does not appear.
- **Names:** devices and entities have readable names, such as "Ceiling light" rather than "0x00158d0001a2b3c4".
- **Energy dashboard:** the source for consumption, solar power, battery, costs and forecast. Optional.

The setup wizard checks all of this on first start and shows you what is missing. It changes nothing in Home Assistant.

## Installation

1. Make a full backup in Home Assistant.
2. Open the Marketplace (HACS) and add this repository as a custom repository, type *Integration*.
3. Download Easy-Home-Panel and restart Home Assistant.
4. Go to **Settings > Devices & services > Add integration** and choose **Easy-Home-Panel**.
5. Open Easy-Home-Panel in the sidebar as an administrator. The wizard starts by itself. You find it later under **Settings > System > Setup**.

Without the Marketplace: copy `custom_components/home_panel` to `/config/custom_components/home_panel`, restart, then continue with step 4.

**Update:** export your settings first (**Settings > System > Export and import**), then update and restart.

**Removal:** delete the integration, restart and remove the files. Existing dashboards are not touched.

## Good to know

- Only administrators can change settings. They are stored in `.storage/home_panel.config`.
- All automations of Easy-Home-Panel run in Home Assistant, not in the browser. They start switched off, and you turn on what you want.
- Switching off a plug or switch always asks first.
- Easy-Home-Panel deliberately writes two things to Home Assistant itself: the devices that track a person, and the temperature and humidity sensor of an area.
- "Easy-Home-Panel as start page for everyone" changes the default dashboard and restores the previous one when you turn it off.
- The floor plan is the same on all devices. Most other display settings can differ per device.

## Smoke detectors

**Easy-Home-Panel adds to your smoke detectors, it does not replace them.** If the power, Wi-Fi or Home Assistant fails, only the detector itself warns you. Apart from the alarm screen, every action is off at first: choose notifications, sirens, lights, shutters and announcements under **Settings > Safety > Smoke detectors**, and run a test alarm afterwards.

## Optional integrations

| Integration | Used for |
|---|---|
| Music Assistant | search, favourites, playlists and queue |
| Fully Kiosk Browser | switching the screen of a wall tablet |
| Anker Solix (official) | battery discharge based on the solar forecast |
| Home Assistant app | location, battery level and notifications |

Repeated cleaning passes are only available for Roborock. Cleaning single rooms requires that the map rooms of the vacuum are assigned to areas in Home Assistant.

## Privacy

Easy-Home-Panel has no cloud service of its own and collects no usage data. The map of a person comes from OpenStreetMap through your Home Assistant server. Spoken announcements use the text-to-speech service you have set up, which may be an online service.

The export file contains your rooms, device names and settings. Do not post it publicly.

## Help and feedback

Would you like to test Easy-Home-Panel? The [guide for testers](TESTING.md) lists what to try.

Please open an [issue](https://github.com/tkvwfn6yym-star/easy-home-panel/issues), in English or German. Helpful details are the version of Easy-Home-Panel and Home Assistant, the device and browser, and messages containing `home_panel` from **Settings > System > Logs**. Remove names, addresses and tokens from screenshots and logs.

The translations have not yet been checked by native speakers. Corrections are very welcome.

## Add or improve a language

The source code and its comments are in German, texts are written as `tr("…")`. Translations are in `custom_components/home_panel/frontend/texte/<language>.json` (German text on the left, translation on the right).

1. Copy `en.json`, for example to `pl.json`, and translate the right-hand side. Keep `{0}`, `{1}` and leading or trailing spaces, and do not use straight double quotes inside a text.
2. Add the language code to `LANGS` in `frontend/texte.js` and `texte.py`.
3. Add `translations/<language>.json` for the setup dialog and typical room names to `RULES_MORE` in `frontend/raum.js`.
4. Run the tests: `tests/test_texte.py` reports missing and outdated texts.

## Credits

Idea, concept and development: Thomas Lang, with support from Claude (Anthropic).

Easy-Home-Panel is inspired by HausPanel and combines many good ideas from other dashboard projects. It is an independent project, and there is no connection to HausPanel.

Do you like Easy-Home-Panel? Thomas is happy about a coffee: [Buy me a coffee](https://buymeacoffee.com/25yytt5yzri). This is voluntary, all features remain free.

## License and liability

- MIT license, © 2026 Thomas Lang, see [LICENSE](LICENSE).
- This is a private project without warranty. It switches real devices: check your rules yourself and do not rely on it alone for safety, alarms or heating.
- Brands mentioned belong to their respective owners. There is no connection to them.
