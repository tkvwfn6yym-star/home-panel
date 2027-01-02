/* ============================================================================
 * Easy-Home-Panel - Oberflaeche (Tablet und iPhone)
 * Reines JavaScript ohne Build-Schritt. Home Assistant uebergibt laufend:
 *   hass  = Zustaende, Bereiche, Etagen, Geraete      panel = Layout der Ansicht
 * Die Einstellungsseite steht in settings.js, Raumbilder in raum.js, der Raum-Editor in editor.js.
 * Aufbau: 1 Hilfen  2 Datenmodell  3 Raumbild  4 Bausteine  5 Ansichten
 *         6 Bedienung  7 Gestaltung (CSS)
 * ========================================================================== */
import { tr, LOC, HOUR, LANG } from "./texte.js?v=0.63.0";

// Fester Import mit Versionsnummer (ein Test gleicht sie mit const.py ab), sonst mischt der
// Browser alt und neu. Kein "await import": darauf wartet Home Assistant beim Laden nicht.
import { makeSettings, SETTINGS_CSS, TILE_INFO, TILE_BUTTONS, DETAIL, CARDS, SIDE } from "./settings.js?v=0.63.0";
import * as R from "./raum.js?v=0.63.0";
import { makeWizard, WIZARD_CSS } from "./assistent.js?v=0.63.0";
import { makeEditor, EDITOR_CSS } from "./editor.js?v=0.63.0";
import { makePerson, PERSON_CSS } from "./person.js?v=0.63.0";
import { makeAutomations } from "./automationen.js?v=0.63.0";
import { makeBattery } from "./akku.js?v=0.63.0";
import { makeSmoke, SMOKE_CSS } from "./rauch.js?v=0.63.0";
import { makeRules } from "./regeln.js?v=0.63.0";
import { makeWeather, WEATHER_CSS } from "./wetter.js?v=0.63.0";
import { makeEnergy, ENERGY, ENERGY_CSS } from "./energie.js?v=0.63.0";
import { makeSolar, SOLAR_CSS } from "./solar.js?v=0.63.0";
import { makeTablet } from "./tablet.js?v=0.63.0";
import { makeBackup } from "./sicherung.js?v=0.63.0";
import { makeUsage, USAGE_CSS } from "./verbrauch.js?v=0.63.0";
import { makeDetail, sceneGroups, DETAIL_CSS } from "./detail.js?v=0.63.0";
import { makeMedia, MEDIA_CSS, MEDIA, dropped } from "./medien.js?v=0.63.0";
import { makeCamera, CAMERA_CSS } from "./kamera.js?v=0.63.0";
import { makeDevices, deviceId, ensureDevice, guessName, ALWAYS_OWN, GROUPS, PHONE_KEYS } from "./geraete.js?v=0.63.0";
import { ACCENTS, TONES, palette, schemeStyle } from "./farben.js?v=0.63.0";
const VERSION = new URL(import.meta.url).searchParams.get("v") || "Vorschau";

/* ---------- 1 Hilfen ------------------------------------------------------ */
// Namen aus HA immer maskieren, damit sie nie als HTML ausgefuehrt werden.
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const WRONG = { "mdi:tv": "mdi:television" };      // in Home Assistant eingetragen, als Symbol aber nicht vorhanden
const ico = (name) => `<ha-icon icon="${esc(WRONG[name] || name)}"></ha-icon>`;
const domainOf = (id) => id.split(".")[0];
const num = (v, d = 1) => Number(v).toLocaleString(LOC, { maximumFractionDigits: d });
const DEAD = ["unavailable", "unknown"];

const DEFAULTS = { title: tr("Zuhause¦Titel"), theme: "auto", weather: "", idle_minutes: 2,
  area_order: [], hidden_areas: [], hidden_entities: [], shown_entities: [],      // shown = trotz automatischem Ausblenden zeigen
  locked_entities: [],
  calendars: [], todo_lists: [], saver_minutes: 5, saver_color: "#16302b", saver_show: ["clock", "date", "weather", "events", "todo"],
  // Kacheln und Raumansicht: was erscheint (bei detail_show und cards auch in welcher Reihenfolge)
  tile_show: [...Object.keys(TILE_INFO).filter((k) => k !== "humidity" && k !== "camera"), "b_light", "b_clean"], detail_show: Object.keys(DETAIL), cards: Object.keys(CARDS),
  rooms: {}, sensors: {}, quiet_entities: [], openings: {}, inner_doors: false, hidden_persons: [], absences: [],
  accent: "#0f7a5e", tone: "leinen",      // Farbschema, siehe farben.js
  // Raumbilder, Anordnung im Haus, Raeume pro Zeile (0 = automatisch) und Startbildschirm
  looks: {}, plan: {}, columns: 0, columns_phone: 2, floor_view: "plan", start: "raeume", start_floor: "", house_floors: [],
  house_rooms: {},                        // Raum -> Etage im Haus, "__dach" oder "-" (nicht zeigen)
  guests: {},                            // Geraete aus anderen Raeumen: { Raum: [Geraete] }, der eigene Raum bleibt
  floor_all: "",                         // Boden fuer alle Raeume ohne eigenen, leer = je nach Raumart
  wall_color: "",                        // Wandfarbe fuer alle Raeume ohne eigene, leer = je nach Raumart
  signs: {}, sign_text: "wert", // Namensschilder im Haus: Platz von Hand (im Raum, Einheiten), wert | name | keine
  sign_show: ["robot", "openings", "temp", "value"], sign_icons: ["light", "motion"], sign_count: 1,      // Angaben und Symbole darauf
  presence: "schild",                     // Anwesenheit im Haus: schild (Symbol im Schild) | figur (steht im Raum)
  op_std: {},                             // Standardmasse fuer Fenster und Tueren
  hidden_kinds: [],                       // ganze Geraetearten, die nirgends erscheinen
  shades: {}, shade_defaults: {}, shades_state: {},      // Automationen: Regeln, Vorgaben und Stand aus Home Assistant
  away: {}, away_state: {},                                                  // Anwesenheit simulieren
  light_rules: {}, light_defaults: {}, light_times: {}, light_state: {},      // Licht bei Bewegung
  clean_plans: {}, plan_defaults: {}, plan_state: {},                          // Reinigungsplan
  energy_price: 0,                        // eigener Fixpreis in Euro je kWh, 0 = aus dem Energie-Dashboard
  smoke: {}, smoke_state: {},             // Rauchmelder: Massnahmen und Stand aus Home Assistant
  battery: {}, battery_state: {},         // Akku nach Prognose: Regel und Stand aus Home Assistant
  head_solar: true, head_grid: false, head_batt: false,      // im Kopf neben dem Wetter: Leistung von Solar, Netz, Speicher
  tablet: {}, tablet_state: {},           // Wandpanel: Einstellungen und Stand aus Home Assistant
  surplus: {}, surplus_state: {},         // Hinweis bei PV-Ueberschuss und Solarprognose aus Home Assistant
  energy: true,                           // Ansicht "Energie" neben den Etagen
  floor_side: {},                         // rechte Spalte je Etage: { Etage: [Arten] }, [] = Statuskarten des Hauses
  side_picture: false, media: true, players: {}, phone: {}, house_order: [],                    // Raumbild in der Bedienung neben den Kacheln (Tablet, PC)
  machines: true, badges: true,           // Haushaltsgeraete anzeigen, Restzeit in den Raumbildern
  wall_room: 2, wall_house: 1.4, wall_fit: true,      // Wandhoehe in Metern, siehe wallUnits in raum.js
  // Bewegung durch den Saugroboter ausfiltern: aus | raum | etage, Nachlauf in Minuten
  cam_refresh: 10, cam_battery: false,     // Kameras: neues Bild alle x Sekunden (0 = nur auf Antippen)
  clean_motion: "raum", clean_motion_min: 2, clean_motion_before: true,
  quick_fan: "max_plus", quick_passes: 1, clean_scripts: {}, clean: {} };

// Diese Geraetearten werden angezeigt (Reihenfolge = Reihenfolge im Raum).
const KINDS = {
  light: tr("Licht"), cover: tr("Beschattung"), climate: tr("Heizung"), scene: tr("Szenen"),
  media_player: tr("Medien"), vacuum: tr("Saugroboter"), lock: tr("Schloss"), camera: tr("Kamera"),
  motion: tr("Bewegung und Präsenz"), binary_sensor: tr("Fenster und Türen"), switch: tr("Schalter und Steckdosen"),
};
// Diese Arten duerfen zusaetzlich in anderen Raeumen stehen (Einstellungen > Raum > Geraete)
const GUEST_KINDS = ["light", "cover", "climate", "switch", "media_player", "motion", "camera"];
const OPENINGS = ["door", "window", "opening", "garage_door"];
// Drei Arten von Kontakten. Zimmertueren zaehlen nicht als "offen" (ausser inner_doors ist an).
const OPEN_KINDS = { fenster: tr("Fenster"), aussentuer: tr("Außentür"), zimmertuer: tr("Zimmertür") };
const openKind = (hass, own, id) => {      // eigene Wahl geht vor, sonst nach Geraeteklasse und Name
  if (own[id]) return own[id];
  const a = hass.states[id]?.attributes || {}, n = `${a.friendly_name || ""} ${id}`.toLowerCase();
  if (a.device_class === "window" || (a.device_class === "opening" && /fenster|window|fen[eê]tre|\braam|ventana|finestra/.test(n))) return "fenster";
  return /(zimmer|innen)t(ü|ue)r|(room|inner|interior)[ _-]?door|porte[ _-](int|de (la )?chambre)|(binnen|kamer)deur|puerta[ _-]int|porta[ _-]intern/.test(n) ? "zimmertuer" : "aussentuer";
};
const MOTION = ["motion", "occupancy", "presence"];
// Art eines Geraets im Panel. Binaersensoren sind je nach Klasse Oeffnung oder Bewegung.
const kindOf = (hass, id) => {
  const d = domainOf(id), c = hass.states[id]?.attributes.device_class;
  if (d === "binary_sensor") return OPENINGS.includes(c) ? "binary_sensor" : MOTION.includes(c) ? "motion" : null;
  return KINDS[d] ? d : null;
};
const isoDay = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const dayText = (iso) => new Date(iso + "T00:00:00").toLocaleDateString(LOC, { day: "numeric", month: "long" });
const STATE_DE = { docked: tr("In der Station"), cleaning: tr("Reinigt"), returning: tr("Fährt zurück"),
  paused: tr("Pausiert"), idle: tr("Bereit"), error: tr("Fehler"), locked: tr("Abgeschlossen"),
  unlocked: tr("Aufgeschlossen"), locking: tr("Schließt ab"), unlocking: tr("Schließt auf"), playing: tr("Läuft") };

const WEATHER = {                    // Zustand aus HA -> [Symbol, Text]
  "sunny": ["mdi:weather-sunny", tr("Sonnig")], "clear-night": ["mdi:weather-night", tr("Klar")], "partlycloudy": ["mdi:weather-partly-cloudy", tr("Teils bewölkt")],
  "cloudy": ["mdi:weather-cloudy", tr("Bewölkt")], "rainy": ["mdi:weather-rainy", tr("Regen")], "pouring": ["mdi:weather-pouring", tr("Starker Regen")],
  "snowy": ["mdi:weather-snowy", tr("Schnee")], "snowy-rainy": ["mdi:weather-snowy-rainy", tr("Schneeregen")], "fog": ["mdi:weather-fog", tr("Nebel")],
  "windy": ["mdi:weather-windy", tr("Windig")], "windy-variant": ["mdi:weather-windy-variant", tr("Windig, bewölkt")], "hail": ["mdi:weather-hail", tr("Hagel")],
  "lightning": ["mdi:weather-lightning", tr("Gewitter")], "lightning-rainy": ["mdi:weather-lightning-rainy", tr("Gewitter mit Regen")], "exceptional": ["mdi:alert-outline", tr("Unwetter")],
};
const SAVER_PARTS = { clock: tr("Uhrzeit"), date: tr("Datum"), weather: tr("Wetter"), events: tr("Termine"), todo: tr("Einkaufsliste") };
const SAVER_COLORS = { "#16302b": tr("Tanne"), "#14233f": tr("Nachtblau"), "#3a1730": tr("Beere"), "#7a2e1d": tr("Ziegel"), "#d9a441": tr("Honig"), "#cfe3df": tr("Eukalyptus"), "#efe8da": tr("Leinen"), "#000000": tr("Schwarz") };
const HM = (d) => d.toLocaleTimeString(LOC, { hour: HOUR(), minute: "2-digit" });
const dayStart = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
// Ganztaegige Termine kommen als "2026-12-29" und meinen den Tag vor Ort (nicht UTC)
const parseWhen = (v) => { const s = typeof v === "string" ? v : v?.dateTime || v?.date || ""; const all = s.length === 10; return { all, at: new Date(all ? s + "T00:00:00" : s) }; };
// Helle oder dunkle Schrift, je nachdem was auf der Farbe besser lesbar ist
const isLight = (hex) => { const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * c[0] + .7152 * c[1] + .0722 * c[2] > .26; };

// Einstellungen der Saugroboter (Werte von HA -> deutsche Bezeichnung)
const CLEAN_DE = {
  mode: { vacuum: tr("Saugen"), vac_and_mop: tr("Saugen und wischen"), mop: tr("Wischen"), custom: tr("Wie in der App"), smart_mode: tr("Smart") },
  fan: { quiet: tr("Leise"), balanced: tr("Ausgewogen"), turbo: tr("Turbo"), max: tr("Max"), max_plus: tr("Max+") },
  water: { mild: tr("Leicht"), standard: tr("Standard"), intense: tr("Intensiv"), extreme: tr("Extrem") },
  route: { fast: tr("Schnell"), standard: tr("Standard"), deep: tr("Gründlich"), deep_plus: tr("Sehr gründlich") },
};
const CLEAN_TITLE = { fan: tr("Saugstufe"), water: tr("Wassermenge"), route: tr("Wischroute") };
// Diese Werte setzt der Modus selbst, sie sind einzeln nicht sinnvoll waehlbar
const CLEAN_SKIP = ["off", "custom", "smart_mode"];
const DOCK_DE = { water_empty: tr("Frischwasser leer"), waste_water_tank_full: tr("Schmutzwasser voll"), duct_blockage: tr("Absaugkanal verstopft"),
  no_dustbin: tr("Staubbehälter fehlt"), dirty_tank_latch_open: tr("Schmutztank nicht verriegelt"), cleaning_tank_full_or_blocked: tr("Reinigungstank voll oder verstopft") };

// Neues HTML in bestehende Elemente uebernehmen. Nur Unterschiede werden geaendert,
// dadurch bleiben Scrollposition, Fokus und laufende Reglerbewegungen erhalten.
function morph(from, to) {
  if (from.nodeType !== to.nodeType || from.nodeName !== to.nodeName ||
      (from.nodeType === 1 && from.getAttribute("data-key") !== to.getAttribute("data-key"))) {
    from.replaceWith(to); return;
  }
  if (from.nodeType !== 1) { if (from.data !== to.data) from.data = to.data; return; }
  if (from._hold > Date.now()) return;             // Regler wird gerade bewegt
  for (const a of [...from.attributes]) if (!to.hasAttribute(a.name)) from.removeAttribute(a.name);
  for (const a of to.attributes) if (from.getAttribute(a.name) !== a.value) from.setAttribute(a.name, a.value);
  if (from.nodeName === "INPUT" && from.getRootNode().activeElement !== from || from.type === "range") {
    if (from.type === "checkbox") from.checked = to.hasAttribute("checked");
    else if (from.value !== to.getAttribute("value")) from.value = to.getAttribute("value") ?? "";
  }
  const picked = to.nodeName === "SELECT" ? to.value : null;   // vor dem Verschieben merken
  const a = [...from.childNodes], b = [...to.childNodes];
  b.forEach((n, i) => (a[i] ? morph(a[i], n) : from.appendChild(n)));
  a.slice(b.length).forEach((n) => n.remove());
  if (picked != null) from.value = picked;
}

// Manche Sensoren liefern °F, obwohl Home Assistant auf °C steht (oder umgekehrt)
function inUnit(s, hass) {
  const from = s.attributes.unit_of_measurement, to = hass.config?.unit_system?.temperature || "°C", v = Number(s.state);
  return isNaN(v) || from === to ? s.state : from === "°F" && to === "°C" ? (v - 32) / 1.8 : from === "°C" && to === "°F" ? v * 1.8 + 32 : s.state;
}

/* ---------- 2 Datenmodell: Etagen > Raeume > Geraete ---------------------- */
function buildModel(hass, cfg, solar = []) {      // solar = Raeume mit einer Solaranlage (nur Messwerte, keine Geraete)
  const byArea = {}, twice = dropped(hass);      // Lautsprecher, die es ueber Music Assistant schon gibt
  for (const id of Object.keys(hass.states)) {
    if (!kindOf(hass, id) || twice.has(id)) continue;
    const reg = hass.entities?.[id];
    // Ausgeblendete, Einstellungs- und Diagnose-Entitaeten gehoeren nicht ins Panel
    // (z. B. "Loudness" oder "Auto-Wiedergabe" der Lautsprecher).
    if (!reg || reg.hidden || reg.entity_category) continue;
    // Eigener Raum der Entitaet geht vor, sonst gilt der Raum des Geraets.
    const areaId = reg.area_id || hass.devices?.[reg.device_id]?.area_id;
    if (areaId) (byArea[areaId] ??= []).push(id);
  }
  const rank = (id) => { const i = cfg.area_order.indexOf(id); return i < 0 ? 1e6 : i; };
  // Der Schalter fuer den Musikmodus eines LED-Streifens steckt schon im Fenster der Lampe (detail.js)
  const extra = new Set(Object.values(byArea).flat().filter((id) => id.startsWith("switch.") && id.endsWith("_audio") && hass.states[id.replace(/^switch/, "select") + "_effect"] && !cfg.shown_entities.includes(id)));
  const shown = (id) => !cfg.hidden_entities.includes(id) && !extra.has(id) && !cfg.hidden_kinds.includes(kindOf(hass, id));
  const rooms = Object.values(hass.areas || {}).map((a, i) => {
    // own = Geraete, die in HA zu diesem Raum gehoeren; all = dazu die aus anderen Raeumen hinzugefuegten
    const own = (byArea[a.area_id] || []).sort((x, y) => label(hass, x, a).localeCompare(label(hass, y, a), LOC));
    const all = [...own, ...(cfg.guests[a.area_id] || []).filter((id) => hass.states[id] && GUEST_KINDS.includes(kindOf(hass, id)) && !own.includes(id))];
    const of = (k) => all.filter((id) => kindOf(hass, id) === k && shown(id));
    // loud = zaehlt auch auf Kacheln und Statuskarten (nicht "Nur in der Raumansicht")
    const loud = (k) => of(k).filter((id) => !cfg.quiet_entities.includes(id) &&
      (k !== "binary_sensor" || cfg.inner_doors || openKind(hass, cfg.openings, id) !== "zimmertuer"));
    const climate = of("climate");
    // Temperatur: zuerst der in HA beim Bereich hinterlegte Sensor, sonst das Thermostat.
    const sensor = hass.states[a.temperature_entity_id];
    const raw = sensor && !DEAD.includes(sensor.state) ? inUnit(sensor, hass)
      : climate.map((id) => hass.states[id].attributes.current_temperature).find((v) => v != null);
    const hs = hass.states[a.humidity_entity_id]?.state;
    return { ...a, i, own, all, of, loud, hum: hs == null || isNaN(hs) ? null : Number(hs), temp: raw == null || isNaN(raw) ? null : Number(raw),
      // Raeume ohne Geraete bleiben weg, ausser sie sind eingerichtet, haben eine Solaranlage oder ein Saugroboter kann sie reinigen
      empty: !all.some(shown) && !cfg.looks[a.area_id] && !cfg.plan[a.area_id] && !solar.includes(a.area_id) && raw == null && !(cfg.house_rooms[a.area_id] && cfg.house_rooms[a.area_id] !== "-") && !Object.values(cfg.clean).some((v) => v.areas.includes(a.area_id)) };
  }).sort((a, b) => rank(a.area_id) - rank(b.area_id) || a.i - b.i);

  const floors = Object.values(hass.floors || {})
    // Erdgeschoss zuerst, Aussenbereich (Ebene 0 oder tiefer) ans Ende
    .sort((a, b) => ((a.level ?? 99) <= 0) - ((b.level ?? 99) <= 0) || (a.level ?? 99) - (b.level ?? 99))
    .map((f) => ({ ...f, rooms: rooms.filter((r) => r.floor_id === f.floor_id && !r.empty &&
      !cfg.hidden_areas.includes(r.area_id)) }));
  // Bereiche ohne Etage (Sammelraum "Default") erscheinen bewusst nirgends.
  const visible = floors.flatMap((f) => f.rooms);
  return { extra, rooms, floors: floors.filter((f) => f.rooms.length), allFloors: floors, visible };
}

// Anzeigename ohne Raumnamen: "Büro Entspannen" -> "Entspannen",
// "Fenstersensor Büro" -> "Fenster", "Türsensor Küche Balkontür" -> "Balkontür"
function label(hass, id, area) {
  let n = hass.states[id]?.attributes.friendly_name || id;
  const room = area?.name, contact = kindOf(hass, id) === "binary_sensor" && /^(fenster|tür|tuer)(sensor|kontakt)\s+/i.exec(n);
  if (contact) {
    n = n.slice(contact[0].length);
    if (n.toLowerCase() === room?.toLowerCase()) return /^f/i.test(contact[1]) ? tr("Fenster") : tr("Tür");
  }
  if (room) {
    if (n.toLowerCase().startsWith(room.toLowerCase() + " ")) n = n.slice(room.length + 1);
    else if (n.toLowerCase().endsWith(" " + room.toLowerCase())) n = n.slice(0, -room.length - 1);
  }
  return n.trim();
}

/* ---------- 3 Raumbild und Haus: siehe raum.js, Bearbeiten: siehe editor.js --- */
const SU = makeSolar({ esc, ico, num, found: (a) => EN.found(a) });      // Solarprognose und Ueberschuss
const WP = makeTablet({ esc, ico, ensureDevice });      // Wandpanel mit Bewegungsmelder
const EN = makeEnergy({ SU, esc, ico, num, DEAD, makeUsage, switchOf: (a, rate) => (rate ? DV.switchOf(a, rate) : null), switchFor: (a, rate) => DV.switchFor(a, rate),
  roomOf: (a, d) => { const id = a._areaOf(DV.switchFor(a, d.rate) || "") || a._areaOf(d.rate || "") || a._areaOf(d.id); return a._m.visible.find((r) => r.area_id === id); } });
const SM = makeSmoke({ esc, ico, DEAD, media: () => MP });
const SETTINGS = makeSettings({ sceneGroups, SM, SU, WP, media: () => MP, esc, ico, num, label, kindOf, KINDS, DEAD, CLEAN_DE, SAVER_COLORS, SAVER_PARTS, VERSION, GUEST_KINDS, DEFAULTS, isoDay, dayText, openKind, OPEN_KINDS, R, makeEditor, makeBattery, makeDevices, makeBackup, makeAutomations, makeRules, makeWizard, readEnergy: (a) => EN.setup(a), energy: (a) => EN.found(a), haPrice: (a) => EN.haPrice(a), solarIn: (a, r) => EN.areas(a).includes(r.area_id), ACCENTS, TONES, palette });
const WX = makeWeather({ esc, ico, num, WEATHER, HM });
const CAMERA = makeCamera({ esc, ico, label });
const PERSON = makePerson({ esc, ico, num, isoDay, dayText });
const MP = makeMedia({ esc, ico, label });            // Lautsprecher und Fernseher
const DV = makeDetail({ esc, ico, num, DEAD, label, HM, price: (a) => EN.haPrice(a) });      // Fenster fuer Lampen und Steckdosen
const HOUSE = "__haus";                // Auswahl "Haus" neben den Etagen

const CSS_ESC = (s) => globalThis.CSS?.escape ? globalThis.CSS.escape(s) : s;

/* ---------- Panel ---------------------------------------------------------- */
class HomePanelApp extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this.shadowRoot.innerHTML = `<style>${CSS}${SETTINGS_CSS}${EDITOR_CSS}${PERSON_CSS}${CAMERA_CSS}${WEATHER_CSS}${ENERGY_CSS}${DETAIL_CSS}${MEDIA_CSS}${USAGE_CSS}${SOLAR_CSS}${SMOKE_CSS}${WIZARD_CSS}</style><div id="app"></div><div id="saver" popover="manual"></div>`;
    this._cfg = { ...DEFAULTS };
    this._base = {}; this._own = null; this._dev = deviceId();      // gemeinsame Werte, eigene Werte und Kennung dieses Geraets
    this._view = null;               // null | {type: room|group|settings, id}
    this._focus = null;              // Raum, der gross im Hauptbereich steht (Doppeltipp)
    this._undo = [];                 // fuer "Rueckgaengig" in den Einstellungen
    this._opt = {};                  // gewaehlte Reinigung je Roboter
    this._events = {}; this._todos = {}; this._forecast = null; this._daily = []; this._feedKey = null; this._feedOff = [];
    this._poke = () => { this._resetIdle(); WP.touch(this); };
    this._shown = () => { if (!document.hidden && this._hass && this._ready) WP.shown(this); };      // Wandpanel: Bildschirm ging an
    this._floor = null; this._tab = "house"; this._confirm = null; this._toast = "";
    const root = this.shadowRoot;
    root.addEventListener("click", (e) => this._click(e));
    root.addEventListener("change", (e) => this._change(e));
    root.addEventListener("pointerover", (e) => EN.hover(this, e));
    root.addEventListener("input", (e) => this._input(e));
    root.addEventListener("keydown", (e) => {
      if (e.key === "Escape") this._back();
      DV.key(this, e);
      // Raeume in der Hausansicht sind keine echten Tasten, sollen sich aber so bedienen lassen
      const g = e.target.closest?.("g[data-act]"); if (g && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); this._run(g); }
    });
    root.addEventListener("pointerdown", (e) => { SETTINGS.editor.down(this, e); DV.down(this, e); MP.down(this, e); });
    root.addEventListener("keydown", (e) => MP.keydown(this, e));
    this.addEventListener("pointermove", (e) => { SETTINGS.editor.move(this, e); DV.move(this, e); });
    for (const t of ["pointerup", "pointercancel"]) this.addEventListener(t, (e) => { SETTINGS.editor.up(this, e); DV.up(this, e); });
    root.addEventListener("submit", (e) => { e.preventDefault(); SETTINGS.submit(this, e.target) || MP.submit(this, e.target) || this._addTodo(e.target); });
  }
  /* Home Assistant setzt diese Eigenschaften. */
  set hass(h) {
    const old = this._hass; this._hass = h;
    if (!old || old.connection !== h.connection) { this._feedKey = null; this._subscribe(); }
    // Nur neu zeichnen, wenn sich etwas Sichtbares geaendert hat (schont das Tablet).
    if (!old || old.areas !== h.areas || old.floors !== h.floors || old.entities !== h.entities ||
        old.devices !== h.devices || this._changed(old.states, h.states)) this._queue();
  }
  get hass() { return this._hass; }
  set panel(p) { this._panel = p; this._queue(); }
  set narrow(n) { this._narrow = n; this._queue(); }

  /* Die iPhone-App zeigt die Seite mal unter der Statusleiste (dann muss oben Platz bleiben), mal erst
     darunter. Im zweiten Fall waere der Platz doppelt und unten fehlte ein Stueck. Deshalb wird gemessen:
     --off = was oben schon frei ist, --hh = wirklich sichtbare Hoehe. */
  _fit() {
    const top = Math.max(0, Math.round(this.getBoundingClientRect().top + (window.scrollY || 0))), tall = Math.max(screen.width, screen.height), wide = Math.min(screen.width, screen.height), full = innerWidth > innerHeight ? wide : tall;
    const off = Math.max(top, full - innerHeight), set = (k, v) => { if (this.style.getPropertyValue(k) !== v) this.style.setProperty(k, v); };
    set("--off", Math.max(0, off) + "px"); set("--hh", Math.max(200, innerHeight - top) + "px");
  }
  connectedCallback() {
    // Falls HA die Werte schon vor dem Laden dieser Datei gesetzt hat: nachtraeglich uebernehmen
    for (const k of ["hass", "panel", "narrow"]) if (Object.hasOwn(this, k)) { const v = this[k]; delete this[k]; this[k] = v; }
    this._ro = new ResizeObserver(([e]) => {
      const phone = e.contentRect.width < 700, w = Math.round(e.contentRect.width), h = Math.round(e.contentRect.height);
      if (w !== this._w || h !== this._h) { this._w = w; this._h = h; this._queue(); }   // fuer "Raeume pro Zeile"
      if (phone !== this._small) { this._small = phone; this._queue(); }
    });
    this._ro.observe(this);
    // Uhrzeit: genau zum Minutenwechsel neu zeichnen
    const tick = () => { this._queue(); this._clock = setTimeout(tick, 60050 - (Date.now() % 60000)); };
    tick();
    // Auf das ganze Fenster hoeren, damit auch Dialoge von HA als Bedienung zaehlen
    for (const e of ["pointerdown", "keydown", "wheel"]) window.addEventListener(e, this._poke, { capture: true, passive: true });
    document.addEventListener("visibilitychange", this._shown);
    // Beim Start und nach dem Zurueckkehren stimmen die Masse der App manchmal erst kurz danach
    this._refit = () => { this._fit(); for (const t of [250, 900, 2500]) setTimeout(() => this.isConnected && this._fit(), t); };
    for (const e of ["resize", "orientationchange", "pageshow", "focus"]) window.addEventListener(e, this._refit);
    this._refit();
    if (this._hass) this._subscribe();
    this._resetIdle();
  }
  disconnectedCallback() {
    this._ro?.disconnect(); clearTimeout(this._clock); clearTimeout(this._idle); clearTimeout(this._saverT);
    for (const e of ["pointerdown", "keydown", "wheel"]) window.removeEventListener(e, this._poke, { capture: true });
    document.removeEventListener("visibilitychange", this._shown);
    for (const e of ["resize", "orientationchange", "pageshow", "focus"]) window.removeEventListener(e, this._refit);
    WX.close(this); EN.close(this); DV.close(this); MP.close(this); this._setSaver(false); this._closeFeeds(); this._feedKey = null; CAMERA.stop(this);
    this._unsub?.then?.((u) => u()).catch(() => {}); this._unsub = null;
  }
  _changed(a, b) {
    if (a === b) return false;
    for (const id in b) if (a[id] !== b[id] && (KINDS[domainOf(id)] || /^(person|weather|sun|todo|calendar)\./.test(id) ||
      this._tempIds?.has(id))) return true;
    return Object.keys(a).length !== Object.keys(b).length;
  }
  _subscribe() {
    if (!this.isConnected) return;
    this._unsub?.then?.((u) => u()).catch(() => {});
    this._unsub = this._hass.connection.subscribeMessage(
      (c) => {
        if (c.title === "Zuhause") c.title = tr("Zuhause¦Titel");      // Vorgabe aus const.py, steht dort deutsch
        this._base = c; this._apply();
        if (!this._ready) { this._ready = true; this._goHome(); SETTINGS.wizard.begin(this); WP.touch(this, false); }        // beim Oeffnen: Startbildschirm
        this._resetIdle(); this._queue();
      },
      { type: "home_panel/config/subscribe" });
    this._unsub.catch(() => this._say(tr("Einstellungen konnten nicht geladen werden")));
    EN.setup(this);                    // Quellen des Energie-Dashboards
  }
  // Es gelten: Vorgaben, darueber das Gemeinsame, darueber die eigenen Werte dieses Geraets
  _apply() { this._own = this._base.devices?.[this._dev] || null; this._kind = this._which; this._cfg = this._layer(this._which); this._queue(); }
  /* Zwei Dashboards: "tablet" (Tablet und PC) und "phone" (iPhone). Felder aus PHONE_KEYS hat das iPhone fuer
     sich (this._base.phone), alles andere ist gemeinsam. Eigene Werte eines Geraets gehen immer vor. */
  // Breite der rechten Spalte und was daneben fuer das Hauptbild bleibt (auch in energie.js)
  get _sideW() { const w = this._w || 1280; return w < 900 ? 372 : w < 1200 ? 424 : 446; }
  get _mainW() { return (this._w || 1280) - this._sideW - 42; }
  get _which() { return this._phone ? "phone" : "tablet"; }
  _layer(which) {
    const c = { ...DEFAULTS, ...this._base }; if (which === "phone") for (const k of PHONE_KEYS) c[k] = this._base.phone?.[k] ?? DEFAULTS[k];
    return which === this._which ? Object.assign(c, this._own?.config) : c;
  }
  // Einstellungsseiten eines Dashboards arbeiten mit dessen Werten, auch wenn gerade das andere zu sehen ist
  _with(which, run) { const was = [this._cfg, this._edit], data = [this._base, this._own]; this._edit = which; this._cfg = this._layer(which); try { return run(); } finally { this._edit = was[1]; this._cfg = this._base === data[0] && this._own === data[1] ? was[0] : this._layer(was[1] || this._which); } }
  _queue() {
    if (this._raf || !this._hass) return;
    this._raf = requestAnimationFrame(() => { this._raf = 0; this._render(); });
  }
  /* Termine, Listen und Wettervorhersage: HA schickt Aenderungen von selbst. */
  _feeds() {
    const c = this._cfg, day = dayStart(new Date()), w = this._weatherId();
    // nur vorhandene Entitaeten: nach einem HA-Neustart erscheinen manche spaeter
    const there = (x) => x.filter((i) => this._hass.states[i]);
    const key = JSON.stringify([there(c.calendars), there(c.todo_lists), w, day.getTime()]);
    if (key === this._feedKey || !this.isConnected) return;       // nur bei Aenderung oder neuem Tag
    this._feedKey = key; this._closeFeeds();
    const S = this._hass.states;
    const sub = (msg, cb) => {
      const p = this._hass.connection.subscribeMessage(cb, msg);
      p.catch(() => {});             // z. B. Kalender gerade nicht erreichbar
      this._feedOff.push(p);
    };
    this._events = {}; this._todos = {}; this._forecast = null;
    for (const id of c.calendars) if (S[id]) sub({ type: "calendar/event/subscribe", entity_id: id, start: day.toISOString(), end: addDays(day, 14).toISOString() },
      (m) => { this._events[id] = m.events || []; this._queue(); });
    for (const id of c.todo_lists) if (S[id]) sub({ type: "todo/item/subscribe", entity_id: id }, (m) => { this._todos[id] = m.items || []; this._queue(); });
    if (w && S[w].attributes.supported_features & 1) sub({ type: "weather/subscribe_forecast", entity_id: w, forecast_type: "daily" }, (m) => { this._daily = m.forecast || []; this._forecast = this._daily[0]; this._queue(); });
  }
  _closeFeeds() { for (const p of this._feedOff) p.then((u) => u()).catch(() => {}); this._feedOff = []; }
  _weatherId() { const S = this._hass.states; return S[this._cfg.weather] ? this._cfg.weather : Object.keys(S).find((i) => i.startsWith("weather.")); }
  _agenda() {                        // naechste Termine aller gewaehlten Kalender
    const now = new Date(), many = this._cfg.calendars.length > 1;
    return Object.entries(this._events).flatMap(([id, list]) => list.map((e) => {
      const a = parseWhen(e.start), b = parseWhen(e.end);
      return { title: e.summary || tr("Ohne Titel"), place: e.location || "", from: a.at, to: b.at, all: a.all, cal: many ? this._hass.states[id]?.attributes.friendly_name || "" : "" };
    })).filter((e) => e.to > now || +e.from === +e.to && e.from > now).sort((x, y) => x.from - y.from || y.all - x.all);
  }
  _dayName(d) {
    const n = Math.round((dayStart(d) - dayStart(new Date())) / 864e5);
    return n <= 0 ? tr("Heute") : n === 1 ? tr("Morgen") : d.toLocaleDateString(LOC, { weekday: "long", day: "numeric", month: "long" });
  }
  _when(e) { return e.all ? tr("Ganztägig") : tr("{0} bis {1}{2}", HM(e.from), HM(e.to), dayStart(e.to) > dayStart(e.from) ? ` (${e.to.toLocaleDateString(LOC, { weekday: "short" })})` : ""); }
  _openTodos() { return this._cfg.todo_lists.flatMap((id) => (this._todos[id] || []).filter((t) => t.status !== "completed").map((t) => ({ ...t, list: id }))); }
  async _addTodo(form) {
    const f = form.elements.entry, text = f.value.trim();
    if (!text) return;
    f.value = ""; await this._call("todo", "add_item", form.dataset.e, { item: text });
  }

  /* Bildschirmschoner: liegt in der obersten Ebene ueber allem, auch ueber HA. */
  _setSaver(on) {
    if (!!on === !!this._saver || on && SM.loud(this)) return;
    this._saver = !!on;
    const el = this.shadowRoot.getElementById("saver");
    el.classList.toggle("on", this._saver);
    try { on ? el.showPopover() : el.hidePopover(); } catch { /* aeltere Browser: normale Ebene genuegt */ }
    if (on) { WX.close(this); EN.close(this); DV.close(this); MP.close(this); this._camBig = null; this._view = null; this._confirm = null; this._goHome(); }
    this._queue();
  }
  _saverView() {
    const c = this._cfg, has = (k) => c.saver_show.includes(k), now = new Date(), S = this._hass.states;
    const w = S[this._weatherId()], f = this._forecast;
    const ev = has("events") && c.calendars.length ? this._agenda().slice(0, 5) : null, td = has("todo") && c.todo_lists.length ? this._openTodos() : null;
    let last = "";
    const events = ev && `<section><h2>${tr("Termine")}</h2>${ev.length ? `<ul>${ev.map((e) => { const d = this._dayName(e.from), head = d !== last ? `<li class="day">${esc(d)}</li>` : ""; last = d; return `${head}<li><time>${e.all ? tr("Ganztägig") : HM(e.from)}</time><span>${esc(e.title)}</span></li>`; }).join("")}</ul>` : `<p>${tr("Nichts geplant in den nächsten 14 Tagen")}</p>`}</section>`;
    const todos = td && `<section><h2>${esc(c.todo_lists.length === 1 ? S[c.todo_lists[0]]?.attributes.friendly_name || tr("Liste") : tr("Listen"))}</h2>${td.length ? `<ul class="two">${td.slice(0, 10).map((t) => `<li><span>${esc(t.summary)}</span></li>`).join("")}</ul>${td.length > 10 ? `<p>${tr("und {0} weitere", td.length - 10)}</p>` : ""}` : `<p>${tr("Alles erledigt")}</p>`}</section>`;
    const side = [events, todos].filter(Boolean).join("");
    const m = Math.floor(now / 60000);   // langsames Verschieben schont das Display
    return `<div class="sv${side ? " duo" : ""}${isLight(c.saver_color) ? " light" : ""}" data-act="wake" style="background:${esc(c.saver_color)}"><div class="mv" style="transform:translate(${(m % 5 - 2) * 7}px,${(Math.floor(m / 5) % 5 - 2) * 6}px)">
      <div class="big">${has("clock") ? `<time class="clock">${HM(now)}</time>` : ""}
        ${has("date") ? `<p class="date">${now.toLocaleDateString(LOC, { weekday: "long", day: "numeric", month: "long" })}</p>` : ""}
        ${has("weather") && w && w.attributes.temperature != null ? `<p class="wx">${ico((WEATHER[w.state] || WEATHER.cloudy)[0])}<b>${num(w.attributes.temperature)}°</b><span>${esc((WEATHER[w.state] || ["", ""])[1])}${f?.temperature != null ? `<br>${f.templow != null ? tr("{0}° bis ", num(f.templow, 0)) : tr("bis ")}${num(f.temperature, 0)}°` : ""}</span></p>` : ""}</div>
      ${side ? `<div class="info">${side}</div>` : ""}</div></div>`;
  }

  _resetIdle(late) {                     // Wandtablet: nach Leerlauf zur Uebersicht
    clearTimeout(this._idle); clearTimeout(this._saverT);
    const wait = WP.minutes(this);         // Wandpanel: eigene Wartezeit
    if (wait > 0 && !this._saver) this._saverT = setTimeout(() => {
      if (WP.holds(this)) return this._resetIdle();                    // es ist noch jemand da
      // nur Tablet und PC, und nur wenn ueberhaupt etwas angezeigt werden soll
      if (!this._phone && this._cfg.saver_show.length) this._setSaver(true);
    }, wait * 60000);
    if (this._cfg.idle_minutes > 0) this._idle = setTimeout(() => {
      if (this._phone) return;
      if (this._view?.type === "settings" && (!late || this._wiz || this._view.id?.startsWith("assistent"))) return this._resetIdle(true);   // Einstellungen laenger offen lassen
      WX.close(this); EN.close(this); DV.close(this); MP.close(this); this._camBig = null; this._view = null; this._confirm = null; this._goHome(); this._queue();
    }, late ? 300000 : this._cfg.idle_minutes * 60000);
  }
  _goHome() {                            // Startbildschirm: Haus oder eine Etage
    const c = this._cfg; this._floor = c.start === "haus" ? HOUSE : c.start_floor || null;
    this._tab = "house";                 // iPhone: Haus und Etagen teilen sich einen Reiter
  }
  get _phone() { return this._panel?.config?.layout === "mobil" || this._small; }
  _dark() {
    if (this._cfg.theme !== "auto") return this._cfg.theme === "dunkel";
    const sun = this._hass.states["sun.sun"];
    return sun ? sun.state === "below_horizon" : !!this._hass.themes?.darkMode;
  }

  _render() {
    const h = this._hass;
    if (this._kind !== this._which) this._apply();      // Fenster schmal oder breit gezogen: anderes Dashboard
    this._feeds(); WP.step(this);
    if (this._saver && SM.loud(this)) this._setSaver(false);      // Rauchalarm geht vor
    const sv = document.createElement("div"); sv.innerHTML = this._saver ? this._saverView() : "";
    const el = this.shadowRoot.getElementById("saver"), a = [...el.childNodes], b = [...sv.childNodes];
    b.forEach((n, i) => (a[i] ? morph(a[i], n) : el.appendChild(n))); a.slice(b.length).forEach((n) => n.remove());
    R.setDark(this._dark()); R.setStd(this._cfg.op_std); R.setWall(this._cfg.wall_color); R.setFloor(this._cfg.floor_all);
    this._m = buildModel(h, this._cfg, EN.areas(this));
    this._trackRobots(); CAMERA.begin(this);
    // Zusaetzlich beobachten: Temperatursensoren und die Entitaeten der Saugroboter
    this._tempIds = new Set([...this._m.rooms.map((r) => r.temperature_entity_id),
      ...Object.values(this._cfg.clean).flatMap((v) => Object.values(v.entities)), ...Object.values(this._cfg.clean_scripts),
      ...this._m.rooms.map((r) => r.humidity_entity_id), ...this._m.visible.map((r) => this._valueId(r)), ...Object.keys(this._cfg.sensors),
      ...Object.values(this._cfg.looks).flatMap((l) => (l.items || []).map((i) => i.v)),      // Fernseher im Raumbild
      ...this._machineDefs().flatMap((m) => [m.id, m.end, m.progress, m.program]),
      ...(this._view?.type === "person" ? PERSON.watch(this, this._view.id) : []), ...(this._view?.type === "settings" ? SETTINGS.watch(this) : []), ...EN.watch(this), ...DV.watch(this), ...SM.watch(this), ...WP.watch(this)].filter(Boolean));
    if (this._floor !== HOUSE && !(this._floor === ENERGY && EN.has(this)) && !(this._floor === MEDIA && MP.has(this)) && !this._m.floors.some((f) => f.floor_id === this._floor)) this._floor = this._m.floors[0]?.floor_id;
    // Der grosse Raum gilt nur, solange er auch daneben geoeffnet ist
    if (this._focus && (this._phone || this._view?.type !== "room" || this._view.id !== this._focus || !this._m.rooms.some((r) => r.area_id === this._focus))) this._focus = null;
    const next = document.createElement("div");
    next.id = "app"; next.lang = LANG;   // fuer die Silbentrennung
    next.className = (this._phone ? "phone" : "tablet") + (this._dark() ? " dark" : "");
    next.setAttribute("style", schemeStyle(this._cfg.accent, this._cfg.tone, this._dark()) + `;--side:${this._sideW}px`);
    next.innerHTML = (this._view?.type === "settings" ? SETTINGS.view(this) : this._phone ? this._phoneView() : this._tabletView()) + CAMERA.big(this) + WX.view(this) + EN.popup(this) + DV.view(this) + MP.view(this) + this._dialog() + SM.overlay(this) +
      `<div class="toast${this._toast ? " on" : ""}" role="status">${esc(this._toast)}</div>`;
    morph(this.shadowRoot.getElementById("app"), next);
    CAMERA.pump(this);
  }

  /* ---------- 4 Bausteine ---------- */
  _isOn(id) { return this._hass.states[id]?.state === "on"; }
  /* Nicht ausschaltbar: im Panel gesperrt, oder eine Steckdose mit dem Label "Always on" ist an.
     So bleibt zum Beispiel die Steckdose von Home Assistant selbst geschuetzt */
  _fixed(id) { return this._cfg.locked_entities.includes(id) || id.startsWith("switch.") && this._isOn(id) && !!this._hass.entities?.[id]?.labels?.includes("always_on"); }
  _dead(id) { return DEAD.includes(this._hass.states[id]?.state) && domainOf(id) !== "scene"; }
  /* Bewegungsfilter: Ein Melder zaehlt nicht, solange dort ein Saugroboter faehrt (plus Nachlauf).
     Wer schon vor dem Roboter im Raum war, zaehlt auf Wunsch weiter. */
  _trackRobots() {                   // bei jedem Zeichnen merken, wo gerade gereinigt wird
    const now = Date.now(), T = this._seen ??= {};
    for (const area of new Set(this._robots().flatMap((v) => this._cfg.clean[v].areas))) {
      if (!this._cleaningHere(area)) continue;
      if (!T[area] || now - T[area].at > 90000) {              // gerade hineingefahren
        const v = this._robots().find((x) => this._cfg.clean[x].areas.includes(area) && this._botBusy(x)), s = v && (this._sib(v, "room") || this._hass.states[v]);
        T[area] = { from: Math.min(now, s ? new Date(s.last_changed).getTime() || now : now) };
      }
      T[area].at = now;
    }
  }
  _robotMotion(id) {                 // true = Bewegung stammt vermutlich vom Saugroboter
    const c = this._cfg, area = this._areaOf(id), floor = (a) => this._hass.areas[a]?.floor_id;
    if (c.clean_motion === "aus" || !area) return false;
    const hit = Object.entries(this._seen || {}).find(([a, t]) => (a === area || (c.clean_motion === "etage" && floor(a) && floor(a) === floor(area))) &&
      Date.now() - t.at <= Math.max(c.clean_motion_min * 60000, 1000));
    if (!hit) return false;
    const on = new Date(this._hass.states[id].last_changed).getTime(), sure = !c.started || on > new Date(c.started).getTime() + 3e5;
    return !(c.clean_motion_before && sure && on < hit[1].from - 30000);      // 30 s: Melder sieht den Roboter schon in der Tuer
  }
  _moves(id) { return this._isOn(id) && !this._robotMotion(id); }
  _openKind(id) { return openKind(this._hass, this._cfg.openings, id); }
  _roomOf(id) { return this._m.rooms.find((r) => r.own.includes(id)); }      // eigentlicher Raum, auch wenn es noch woanders steht
  _areaOf(id) { const r = this._hass.entities?.[id]; return r?.area_id || this._hass.devices?.[r?.device_id]?.area_id; }
  _value(id) {                       // Messwert so, wie HA ihn formatiert
    const s = this._hass.states[id]; if (!s) return tr("Nicht vorhanden");
    if (DEAD.includes(s.state)) return tr("Kein Wert");
    return this._hass.formatEntityState?.(s) ?? `${isNaN(s.state) ? s.state : num(s.state)}${s.attributes.unit_of_measurement ? ` ${s.attributes.unit_of_measurement}` : ""}`;
  }
  _ago(iso) {                        // "vor 12 min", "um 08:15 Uhr", "am 3. Dezember"
    const t = this._since(iso), d = new Date(iso), m = Math.round((Date.now() - d) / 60000);
    return !t || m < 1 ? t : m < 60 ? tr("vor {0} min", m) : dayStart(d) >= dayStart(new Date()) ? tr("um {0} Uhr", HM(d)) : tr("am {0}", d.toLocaleDateString(LOC, { day: "numeric", month: "long" }));
  }
  _since(iso) {                      // "seit 12 min", "seit 08:15", "seit 3. Dezember"
    // Kurz nach dem Start setzt HA alle Zeiten neu. Dann lieber nichts sagen als etwas Falsches.
    if (this._cfg.started && new Date(iso) < new Date(this._cfg.started).getTime() + 3e5) return "";
    const d = new Date(iso), m = Math.round((Date.now() - d) / 60000);
    return isNaN(d) ? "" : m < 1 ? tr("gerade eben") : m < 60 ? tr("seit {0} min", m) : dayStart(d) >= dayStart(new Date()) ? tr("seit {0}", HM(d)) : tr("seit {0}", d.toLocaleDateString(LOC, { day: "numeric", month: "long" }));
  }
  _tileShow(area) { return this._cfg.rooms[area]?.tile || this._cfg.tile_show; }
  _detailShow(area) { return this._cfg.rooms[area]?.detail || this._cfg.detail_show; }

  /* ---------- Haushaltsgeraete ----------
     Erkannt an einem Zustandssensor mit den Werten "run"/"running" (z. B. Home Connect).
     Endzeit, Fortschritt und Programm kommen von den Nachbarn am selben Geraet. */
  _machineDefs() {
    const h = this._hass; if (this._mk?.e === h.entities && this._mk.n === Object.keys(h.states).length) return this._mk.list;
    const list = [], S = h.states;
    for (const id in S) {
      const e = id.startsWith("sensor.") && h.entities[id], o = e && S[id].attributes.options;
      if (!e?.device_id || !Array.isArray(o) || !o.some((x) => /^(run|running|in_use)$/.test(x))) continue;
      const sib = Object.values(h.entities).filter((x) => x.device_id === e.device_id && S[x.entity_id]), key = (x) => `${x.translation_key || ""} ${x.entity_id}`, d = h.devices[e.device_id];
      const find = (dom, re, cls) => sib.find((x) => x.entity_id.startsWith(dom + ".") && re.test(key(x)) && (!cls || S[x.entity_id].attributes.device_class === cls))?.entity_id;
      list.push({ id, name: d?.name_by_user || d?.name || S[id].attributes.friendly_name || id, end: find("sensor", /finish|remain|end|complet|rest/i, "timestamp"), progress: find("sensor", /progress|fortschritt/i), program: find("select", /active_program|aktives/i) || find("sensor", /active_program|program(?!.*(finish|progress|end|fort))/i) });
    }
    this._mk = { e: h.entities, n: Object.keys(S).length, list }; return list;
  }
  _machine(m) {                      // Zustand in Worten; short = Schild im Raumbild
    const S = this._hass.states, st = S[m.id]?.state, at = new Date(S[m.end]?.state || NaN), left = Math.round((at - Date.now()) / 60000), run = /^(run|running|in_use)$/.test(st), p = Number(S[m.progress]?.state);
    const time = run && left > 0 ? (left < 60 ? tr("{0} min", left) : `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")} h`) : "", done = /^(finished|end|complete|completed|finish)$/.test(st), bad = /^(error|actionrequired|action_required|failure)$/.test(st);
    const word = run ? tr("Läuft") : done ? tr("Fertig") : { pause: tr("Pausiert"), paused: tr("Pausiert"), delayedstart: tr("Startet später"), ready: tr("Bereit"), inactive: tr("Aus"), off: tr("Aus"), aborting: tr("Wird abgebrochen"), error: tr("Störung"), actionrequired: tr("Braucht dich") }[st] || (DEAD.includes(st) ? tr("Nicht erreichbar") : this._value(m.id));
    const prog = S[m.program], name = prog && !DEAD.includes(prog.state) ? this._value(m.program) : "";
    return { ...m, run, done, bad, word, time, pct: run && p >= 0 ? p : null, prog: name, until: time ? HM(at) : "", on: run || done || bad || /^paused?$/.test(st), short: run ? time || tr("läuft") : done ? tr("fertig") : bad ? tr("prüfen") : /^paused?$/.test(st) ? tr("Pause") : "" };
  }
  _machines(area) { return this._machineDefs().filter((m) => !this._cfg.hidden_entities.includes(m.id) && (!area || this._areaOf(m.id) === area)).map((m) => this._machine(m)); }

  /* ---------- Personen ---------- */
  _persons() { return Object.keys(this._hass.states).filter((i) => i.startsWith("person.") && !this._cfg.hidden_persons.includes(i)); }
  _place(st) { return st === "home" ? tr("Zuhause") : st === "not_home" ? tr("Unterwegs") : DEAD.includes(st) ? tr("Ort unbekannt") : st; }
  _presence(id) { return this._place(this._hass.states[id]?.state); }
  _absence(id) { const t = isoDay(new Date()); return this._cfg.absences.find((x) => x.person === id && x.to >= t); }
  async _setTrackers(id, list, old, isUndo) {   // aendert die Person in Home Assistant
    const p = this._hass.states[id];
    try {
      await this._hass.callWS({ type: "person/update", person_id: p.attributes.id, device_trackers: list });
      if (!isUndo) { this._undo.push(() => this._setTrackers(id, old, list, true)); this._queue(); }
    } catch (e) { this._say(tr("Nicht gespeichert: {0}", e?.message || tr("unbekannter Fehler"))); }
  }
  async _setArea(id, key, value, isUndo) {      // aendert den Bereich in Home Assistant
    const old = this._hass.areas[id]?.[key] ?? null;
    try {
      await this._hass.callWS({ type: "config/area_registry/update", area_id: id, [key]: value });
      if (!isUndo) { this._undo.push(() => this._setArea(id, key, old, true)); this._queue(); }
    } catch (e) { this._say(tr("Nicht gespeichert: {0}", e?.message || tr("unbekannter Fehler"))); this._queue(); }
  }
  _undoLast() { const f = this._undo.pop(); this._queue(); return f?.(); }

  // Laeuft der Fernseher? Leistung ueber 30 W (Standby liegt darunter), Wiedergabe oder eingeschaltet
  _tvOn(id) {
    const s = this._hass.states[id]; if (!s || DEAD.includes(s.state)) return false;
    return id.startsWith("sensor.") ? Number(s.state) * (s.attributes.unit_of_measurement === "kW" ? 1000 : 1) > 30 : !["off", "standby", "idle"].includes(s.state);
  }
  _info(room) {
    const S = this._hass.states, lights = room.loud("light"), on = lights.filter((i) => this._isOn(i));
    const lead = S[on.find((i) => S[i].attributes.rgb_color)]?.attributes.rgb_color;
    const covers = room.loud("cover").filter((i) => !this._dead(i)).map((i) => this._pos(i));
    const mo = room.loud("motion").filter((i) => !this._dead(i));
    const heat = room.loud("climate").filter((i) => !this._dead(i));
    // Kontakte fuer das Raumbild; nicht erreichbare gelten als geschlossen
    const contacts = room.of("binary_sensor").map((id) => ({ id, kind: this._openKind(id), glass: covers.length > 0 || /balkon|terras|schiebe|balcon|balc[oó]n|patio|sliding|terraz|schuif|coulissant|corredera|scorrevole|porta-?finestra/i.test(S[id].attributes.friendly_name || id) }));
    const machines = this._cfg.machines ? this._machines(room.area_id) : [];
    return { badges: this._cfg.badges, machines, machineOf: (i) => { const m = this._cfg.machines && this._machineDefs().find((x) => x.id === i); return m && this._machine(m); },
      wallRoom: this._cfg.wall_room, wallHouse: this._cfg.wall_house, fit: this._cfg.wall_fit, contacts, nameOf: (i) => this._hass.areas[i]?.name, tvOn: (i) => this._tvOn(i), soundOn: (i) => MP.playsAt(this, i), soundName: (i) => (S[i] ? esc(S[i].attributes.friendly_name || i) : ""), isOpen: (i) => this._isOn(i), lightOf: (i) => (this._isOn(i) ? Object.assign([...(S[i].attributes.rgb_color || [255, 190, 96])], { level: (S[i].attributes.brightness ?? 255) / 255 }) : null),
      canTap: (i) => (S[i] && !this._dead(i) && !this._cfg.locked_entities.includes(i) ? esc(`${S[i].attributes.friendly_name || i} ${this._isOn(i) ? tr("ausschalten") : tr("einschalten")}`) : ""), coverOf: (i) => (S[i] && !this._dead(i) ? this._pos(i) : null),
      motion: mo.length ? mo.some((i) => this._moves(i)) : null, robot: this._cleaningHere(room.area_id),
      lamp: lights.some((i) => !this._dead(i)),        // gibt es etwas zu schalten? (Schnelltaste auf der Kachel)
      lit: on.length > 0, on,
      color: lead || [255, 190, 96],
      level: on.length ? Math.max(...on.map((i) => (S[i].attributes.brightness ?? 255) / 255)) : 0,
      cover: covers.length ? covers.reduce((a, b) => a + b, 0) / covers.length : null,
      heat: heat.length ? heat.some((i) => S[i].attributes.hvac_action === "heating") : null };
  }
  _pos(id) { const s = this._hass.states[id]; return s.attributes.current_position ?? (s.state === "closed" ? 0 : 100); }
  _open(id) { const s = this._hass.states[id]; return this._dead(id) ? false : s.state !== "closed"; }

  _look(r) { return R.lookOf(r, this._cfg.looks[r.area_id]); }

  /* Raeume pro Zeile. Automatisch: so viele, dass die Raumbilder moeglichst gross werden. */
  _gridStyle(n) {
    if (this._phone) return `grid-template-columns:repeat(${this._cfg.columns_phone},minmax(0,1fr))`;
    const W = this._mainW, H = (this._h || 800) - 178 - (this._listed() ? 58 : 0), tile = (c) => (W - 14 * (c - 1)) / c;
    let cols = this._cfg.columns;
    if (!cols) {
      let best = 0;
      for (let c = 1; c <= 6; c++) {
        const rows = Math.ceil(n / c), size = Math.min(tile(c), (H - 14 * (rows - 1)) / rows - 76, 420);
        if (size > best * 1.04) { best = size; cols = c; }
      }
    }
    cols ||= Math.min(4, n || 1);
    // Kacheln nie viel hoeher als das Bild, sonst bleibt oben leerer Platz
    return `grid-template-columns:repeat(${cols},minmax(0,1fr));grid-auto-rows:minmax(${tile(cols) < 170 ? 176 : 196}px,${Math.round(Math.max(210, Math.min(480, tile(cols) + 84)))}px)`;
  }

  /* Haus: jede Etage aus den eigenen Raeumen, die oberste zuerst */
  /* Navigation: Haus > Etage > Raum. Eine Etage zeigt ihren ganzen Grundriss, sobald ihre Raeume darin
     angeordnet sind (floor_view "plan"), sonst und auf Wunsch ("kacheln") die Kacheln der Raeume. */
  _plan(f = this._m.floors.find((x) => x.floor_id === this._floor)) {
    if (!f || this._cfg.floor_view === "kacheln") return null;
    const l = SETTINGS.editor.level(this, f.floor_id); return l.rooms.some((r) => this._cfg.plan[r.area_id]) ? l : null;
  }
  // Raumleiste unter den Etagen: alles, was im Grundriss der Etage steht, dazu Raeume, die dort ausgeblendet sind
  _listed() {
    const f = this._m.floors.find((x) => x.floor_id === this._floor); if (!f || !(this._focus || this._phone || this._plan(f))) return null;
    return [...new Set([...f.rooms, ...SETTINGS.editor.level(this, f.floor_id).rooms])];
  }
  _houseView(only) {                 // only = nur diese Etage, sonst das ganze Haus
    const bar = only ? 58 : 0, F = only ? [only] : SETTINGS.editor.houseLevels(this), share = (f) => (f.roof ? .62 : 1), sum = F.reduce((n, f) => n + share(f), 0);      // das Dach braucht weniger Platz
    const flat = !this._phone && this._mainW / ((this._h || 800) - 178 - bar) > .95 * sum;      // breite Bildschirme: nebeneinander
    const plain = this._cfg.sign_text === "keine";      // ohne Namen, Etagen und Restzeiten
    const size = (f) => [this._phone ? (this._w || 390) - 32 : this._mainW / (flat ? sum / share(f) : 1), this._phone ? 1e4 : ((this._h || 800) - 178 - bar) / (flat ? 1 : sum / share(f))];
    return `<div class="house${flat ? " flat" : ""}" data-key="house">${F.map((f) => {
      const rooms = f.rooms.map((r) => {
        const info = this._info(r), open = r.loud("binary_sensor").filter((i) => this._isOn(i));
        return this._sign(r, info, open);
      });
      const chip = plain || only ? "" : f.roof ? `<span class="chip lvl2">${esc(f.name)}</span>` : `<button class="chip" data-act="floor" data-id="${esc(f.floor_id)}">${esc(f.name)}${ico("mdi:chevron-right")}</button>`;
      return `<section class="hf" data-key="hf-${esc(f.floor_id)}"${f.roof ? ' style="flex-grow:.62"' : ""}>${chip}${R.floorPicture(rooms, SETTINGS.editor.layout(this, f.floor_id), { plain, man: this._cfg.presence === "figur", sel: this._view?.type === "room" ? this._view.id : null, fit: size(f), ...(this._phone ? { px: 11 } : {}), ...(f.roof ? { roof: SETTINGS.editor.roofOf(this) } : {}) }, esc).svg}</section>`;
    }).join("")}</div>`;
  }

  /* Was auf einem Namensschild stehen kann. Leer = trifft gerade nicht zu, dann rueckt das Naechste nach */
  _signNote(k, r, info, open) {
    switch (k) {
      case "robot": return info.robot ? tr("Wird gereinigt") : "";
      case "openings": return open.length ? this._openText(open) : "";
      case "media": { const t = MP.brief(this, r); return t.length > 22 ? t.slice(0, 20).trimEnd() + "…" : t; }
      case "machine": return this._machines(r.area_id).filter((m) => m.run || m.bad || m.done).map((m) => `${m.name} ${m.short}`).slice(0, 1).join("");
      case "cover": return info.cover == null || info.cover > 99 ? "" : info.cover < 1 ? tr("Beschattung zu") : tr("Beschattung {0} %", num(info.cover, 0));
      case "heat": return info.heat ? tr("Heizt") : "";
      case "temp": return r.temp != null ? `${num(r.temp)}°` : "";
      case "humidity": return r.hum != null ? `${num(r.hum, 0)} %` : "";
      case "value": return this._signValues(r).slice(0, 3).join(", ");
    }
    return "";
  }
  // Raum fuer das Hausbild mit seinem Namensschild. Ein Rauchalarm steht immer dort, auch bei "name"
  _sign(r, info = this._info(r), open = r.loud("binary_sensor").filter((i) => this._isOn(i))) {
    const hot = SM.hot(this, r), c = this._cfg, own = c.rooms[r.area_id]?.sign, notes = hot ? [hot] : c.sign_text !== "wert" ? [] : (own || c.sign_show).map((k) => [k, this._signNote(k, r, info, open)]).filter(([, t]) => t).slice(0, own ? 3 : c.sign_count);      // eigene Wahl des Raums geht vor
    return { hot: !!hot, id: r.area_id, name: r.name, look: this._look(r), info, warn: !hot && notes.some(([k]) => k === "openings"), sign: c.signs[r.area_id], note: hot || notes.map(([, t]) => t).join(", "),
      icons: { light: c.sign_icons.includes("light"), motion: c.sign_icons.includes("motion"), media: c.sign_icons.includes("media") ? !!MP.brief(this, r) : null } };
  }

  /* Wert unter dem Raumnamen, wenn es keine Temperatur gibt: ein fuer die Kachel gewaehlter Wert,
     bei einer Solaranlage von allein die aktuelle Solarleistung. */
  _hasPv(r) { return this._look(r).items.some((i) => i.t === "pvrow" || i.t === "panel"); }      // PV-Module im Raumbild
  _roomValue(r) { if (!this._valueId(r) && (this._hasPv(r) || EN.areas(this).includes(r.area_id))) return EN.sun(this);      // Dach mit PV: aktuelle Solarleistung
    const id = this._valueId(r); return id && !DEAD.includes(this._hass.states[id].state) ? this._value(id) : ""; }
  // Alle fuer die Kachel gewaehlten Werte des Raums, ohne Wahl der eine von allein gefundene
  _signValues(r) {
    const S = this._hass.states, l = Object.keys(this._cfg.sensors).filter((i) => this._cfg.sensors[i] === "kachel" && S[i] && !DEAD.includes(S[i].state) && this._areaOf(i) === r.area_id);
    return l.length ? l.map((i) => this._value(i)) : [this._roomValue(r)].filter(Boolean);
  }
  _valueId(r) {
    const S = this._hass.states, own = Object.keys(this._cfg.sensors).find((i) => this._cfg.sensors[i] === "kachel" && S[i] && this._areaOf(i) === r.area_id);
    if (own || !/solar|pv/i.test(`${r.name} ${r.icon || ""}`)) return own;
    this._sun ??= {}; const c = this._sun[r.area_id]; if (c && S[c]) return c;
    return this._sun[r.area_id] = Object.keys(S).find((i) => i.startsWith("sensor.") && S[i].attributes.device_class === "power" && /solarstrom|solar_power|pv_power|pv_leistung|photovolt/.test(i) && !/forecast|prognose/.test(i) && this._areaOf(i) === r.area_id);
  }
  // Was ist offen? Eins oder zwei beim Namen, gleiche zusammengefasst: "Fenster offen", "2 Fenster offen"
  _openText(ids) {
    const c = {};
    for (const i of ids) { const n = label(this._hass, i, this._roomOf(i)); c[n] = (c[n] || 0) + 1; }
    const l = Object.entries(c).map(([n, x]) => x > 1 ? `${x} ${n}` : n);
    return !l.length ? "" : l.length <= 2 ? tr("{0} offen", l.join(tr(tr(" und ")))) : tr("{0} offen", ids.length);
  }

  // Kurztext und Werte eines Raums, fuer Kachel und Raumzeile gleich
  _brief(r) {
    const n = this._info(r), sub = [], T = this._tileShow(r.area_id), has = (k) => T.includes(k);
    const open = r.loud("binary_sensor").filter((i) => this._isOn(i));
    if (has("openings") && open.length) sub.push(this._openText(open));
    if (has("lights") && n.on.length) sub.push(n.on.length === 1 ? tr("1 Licht an") : tr("{0} Lichter an", n.on.length));
    if (has("covers") && n.cover != null && n.cover < 100) sub.push(n.cover <= 0 ? tr("Beschattung zu") : tr("Beschattung {0} %", Math.round(n.cover)));
    if (has("climate") && n.heat) sub.push(tr("Heizt"));
    if (has("media")) { const t = MP.brief(this, r); if (t) sub.push(t); }
    if (has("motion") && n.motion) sub.unshift(tr("Belegt"));
    // Ruhezustand ehrlich benennen: Licht aus / nicht erreichbar / nur Geraeteanzahl
    const devs = r.all.filter((i) => kindOf(this._hass, i) !== "scene" && !this._cfg.hidden_entities.includes(i));
    const bot = this._botFor(r.area_id);
    if (n.robot) sub.unshift(tr("Wird gereinigt"));
    if (!sub.length) sub.push(devs.length && devs.every((i) => this._dead(i)) ? tr("Nicht erreichbar")
      : has("motion") && n.motion === false ? tr("Frei") : n.lamp && has("lights") ? tr("Licht aus") : !devs.length ? (EN.areas(this).includes(r.area_id) && EN.sun(this) ? tr("Solarleistung {0}", EN.sun(this)) : tr("Keine Geräte")) : devs.length === 1 ? tr("1 Gerät") : tr("{0} Geräte", devs.length));
    const clim = [has("temp") && r.temp != null && `${num(r.temp)}°`, has("humidity") && r.hum != null && `<small>${num(r.hum, 0)} %</small>`].filter(Boolean);
    return { n, sub, has, bot, clim };
  }
  // Schnelltasten: Licht, Saugen, Beschattung
  _keys(r, { n, has, bot }) {
    const e = esc(r.area_id);
    return `${has("b_light") && n.lamp ? `<button class="lamp${n.lit ? " on" : ""}" data-act="roomlight" data-id="${e}" aria-pressed="${n.lit}" aria-label="${tr("Licht {0}", esc(r.name))}">${ico(n.lit ? "mdi:lightbulb-on" : "mdi:lightbulb-outline")}</button>` : ""}
      ${has("b_clean") && bot && !this._dead(bot) ? `<button class="lamp${n.robot ? " run" : ""}" data-act="quick" data-id="${e}" data-e="${esc(bot)}" aria-label="${n.robot ? tr("Reinigung abbrechen") : tr("Schnellreinigung {0}", esc(r.name))}">${ico("mdi:robot-vacuum")}</button>` : ""}
      ${has("b_cover") && n.cover != null ? `<button class="lamp" data-act="roomcover" data-id="${e}" data-v="${n.cover > 0 ? "close_cover" : "open_cover"}" aria-label="${tr("Beschattung {0} {1}", esc(r.name), n.cover > 0 ? tr("schließen") : tr("öffnen"))}">${ico(n.cover > 0 ? "mdi:window-shutter-open" : "mdi:window-shutter")}</button>` : ""}`;
  }
  // iPhone: ein Raum als Zeile unter dem Grundriss
  _line(r) {
    const b = this._brief(r), mach = b.n.machines.filter((m) => m.on).map((m) => (m.time ? `${m.name} ${m.time}` : `${m.name}: ${m.word}`));
    return `<li class="rline${b.n.lit ? " lit" : ""}" data-key="l-${esc(r.area_id)}"><button class="tx" data-act="room" data-id="${esc(r.area_id)}"><b>${esc(r.name)}</b><small>${[...b.clim.map((x) => x.replace(/<\/?small>/g, "")), esc([...b.sub, ...mach].join(", "))].join(" · ")}</small></button>${this._keys(r, b)}</li>`;
  }
  _tile(r) {
    const b = this._brief(r), { n, sub, has, clim } = b;
    const cams = has("camera") ? r.loud("camera") : [], cam = cams.length ? CAMERA.tile(this, cams[0]) : "";
    const vals = has("sensors") ? Object.keys(this._cfg.sensors).filter((i) => this._cfg.sensors[i] === "kachel" && this._hass.states[i] && this._areaOf(i) === r.area_id).map((i) => this._value(i)) : [];
    const sel = this._view?.type === "room" && this._view.id === r.area_id;
    return `<article class="tile${n.lit ? " lit" : ""}${sel ? " sel" : ""}" data-key="t-${esc(r.area_id)}">
      <button class="open" data-act="room" data-id="${esc(r.area_id)}">
        ${has("camera") && cam ? cam : has("picture") ? R.roomPicture(r.area_id, this._look(r), { ...n, motion: has("motion") && n.motion, ...(has("openings") ? {} : { isOpen: () => false }) }) : ""}
        <span class="cap"><b>${esc(r.name)}</b>${clim.length ? `<span class="temp">${clim.join(" ")}</span>` : ""}</span>
        <span class="sub">${esc(sub.join(", "))}</span>${n.machines.filter((m) => m.on).map((m) => `<span class="sub mach">${ico(m.run ? "mdi:progress-clock" : m.bad ? "mdi:alert-circle-outline" : m.done ? "mdi:check-circle-outline" : "mdi:pause-circle-outline")}<span>${esc(m.time ? `${m.name} ${m.time}` : `${m.name}: ${m.word}`)}</span></span>`).join("")}${vals.length ? `<span class="sub vals">${vals.map(esc).join(", ")}</span>` : ""}
      </button><div class="btns">${this._keys(r, b)}</div>
    </article>`;
  }

  // Eine Zeile je Geraet; showRoom = Raumname dazu (in den Sammellisten)
  _row(id, showRoom) {
    const s = this._hass.states[id], a = s.attributes, k = kindOf(this._hass, id) || "sensor", room = this._roomOf(id);
    const name = label(this._hass, id, room), dead = this._dead(id), locked = this._fixed(id);
    const e = esc(id), at = `data-e="${e}"`, off = dead || locked ? " disabled" : "";
    let icon = a.icon, text = "", ctl = "", extra = "", on = false;
    const sw = (act) => `<button class="sw${on ? " on" : ""}" role="switch" aria-checked="${on}" aria-label="${esc(name)}" data-act="${act}" ${at}${off}><i></i></button>`;
    const btn = (act, ic, lab, dis) => `<button class="rb" data-act="${act}" ${at} aria-label="${esc(name)}: ${lab}"${off || (dis ? " disabled" : "")}>${ico(ic)}</button>`;
    const range = (act, v, lab) => `<input type="range" min="0" max="100" value="${v}" style="--v:${v}%" data-act="${act}" ${at} aria-label="${esc(name)}: ${lab}"${off}>`;
    if (k === "light") {
      on = this._isOn(id); icon ||= on ? "mdi:lightbulb-on" : "mdi:lightbulb-outline";
      const dim = (a.supported_color_modes || []).some((m) => m !== "onoff"), v = Math.round((a.brightness ?? 0) / 2.55);
      text = on ? (dim ? `${v} %` : tr("An")) : tr("Aus"); ctl = sw("toggle");
      if (on && dim) extra = range("dim", v, tr("Helligkeit"));
    } else if (k === "cover") {
      const v = Math.round(this._pos(id)); on = v > 0; icon ||= on ? "mdi:window-shutter-open" : "mdi:window-shutter";
      text = v >= 100 ? tr("Offen") : v <= 0 ? tr("Geschlossen") : tr("{0} % offen", v);
      ctl = btn("c-open", "mdi:arrow-up", tr("öffnen"), v >= 100) + btn("c-stop", "mdi:stop", tr("anhalten")) + btn("c-close", "mdi:arrow-down", tr("schließen"), v <= 0);
      if (a.supported_features & 4) extra = range("pos", v, tr("Position"));
    } else if (k === "climate") {
      on = s.state !== "off"; icon ||= "mdi:thermostat";
      const t = a.temperature;
      text = (on ? (a.hvac_action === "heating" ? tr("Heizt") : tr("Bereit")) : tr("Aus")) + (a.current_temperature != null ? tr(", aktuell {0}°", num(a.current_temperature)) : "");
      ctl = on && t != null ? btn("t-down", "mdi:minus", tr("kälter")) + `<b class="set">${num(t)}°</b>` + btn("t-up", "mdi:plus", tr("wärmer")) : sw("heat");
    } else if (k === "media_player") {
      on = s.state === "playing"; icon ||= a.device_class === "tv" ? "mdi:television" : "mdi:speaker";
      text = [a.media_title, a.media_artist].filter(Boolean).join(", ") || STATE_DE[s.state] || s.state;
      ctl = btn("m-play", on ? "mdi:pause" : "mdi:play", on ? tr("Pause") : tr("abspielen"));
      if (a.volume_level != null) extra = range("vol", Math.round(a.volume_level * 100), tr("Lautstärke"));
    } else if (k === "vacuum") {
      on = s.state === "cleaning"; icon ||= "mdi:robot-vacuum"; text = STATE_DE[s.state] || s.state;
      ctl = on ? btn("v-pause", "mdi:pause", tr("pausieren")) + btn("v-home", "mdi:home-import-outline", tr("zur Station"))
        : btn("v-start", "mdi:play", tr("starten")) + (s.state !== "docked" ? btn("v-home", "mdi:home-import-outline", tr("zur Station")) : "");
    } else if (k === "lock") {
      // Aufschliessen bewusst nicht im Panel, damit am Wandtablet nichts versehentlich passiert.
      on = s.state !== "locked"; icon ||= on ? "mdi:lock-open-variant" : "mdi:lock"; text = STATE_DE[s.state] || s.state;
      if (on) ctl = btn("lock", "mdi:lock", tr("abschließen"));
    } else if (k === "motion") {
      const bot = this._isOn(id) && this._robotMotion(id);
      on = s.state === "on" && !bot; icon ||= a.device_class === "motion" ? "mdi:motion-sensor" : on ? "mdi:account" : "mdi:account-off-outline";
      text = bot ? tr("Vermutlich der Saugroboter") : `${on ? (a.device_class === "motion" ? tr("Bewegung") : tr("Belegt")) : tr("Frei")} ${this._since(s.last_changed)}`.trim();
    } else if (k === "sensor") {
      icon ||= { temperature: "mdi:thermometer", humidity: "mdi:water-percent", carbon_dioxide: "mdi:molecule-co2", power: "mdi:flash", energy: "mdi:lightning-bolt", illuminance: "mdi:brightness-5", battery: "mdi:battery" }[a.device_class] || "mdi:gauge";
      ctl = `<b class="set">${esc(this._value(id))}</b>`; text = "";
    } else if (k === "binary_sensor") {
      on = s.state === "on"; const w = openKind(this._hass, this._cfg.openings, id) === "fenster";
      icon ||= w ? (on ? "mdi:window-open" : "mdi:window-closed") : on ? "mdi:door-open" : "mdi:door-closed";
      text = `${on ? tr("Offen") : tr("Geschlossen")} ${on ? this._since(s.last_changed) : ""}`.trim();
    } else if (k === "switch") {
      on = this._isOn(id); icon ||= "mdi:power-socket-de"; text = on ? tr("An") : tr("Aus"); ctl = sw("switch");
    }
    if (dead) { text = tr("Nicht erreichbar"); ctl = extra = ""; }
    else if (locked) text += tr(", gesperrt");
    if (showRoom && room) text = `${room.name}, ${text}`;
    return `<li class="row${on && !dead ? " on" : ""}${dead ? " dead" : ""}" data-key="r-${e}">
      <button class="who" data-act="more" ${at}><span class="ic">${ico(icon)}</span><span class="tx"><b>${esc(name)}</b>${text ? `<small>${esc(text)}</small>` : ""}</span></button>
      <span class="ctl">${ctl}</span>${extra}</li>`;
  }
  // showRoom: immer den Raum nennen; here: nur bei Geraeten, die eigentlich in einem anderen Raum stehen
  _list(ids, showRoom, here) { return `<ul class="rows">${ids.map((i) => this._row(i, showRoom || !!here && !here.own.includes(i))).join("")}</ul>`; }

  /* ---------- Raumreinigung ---------- */
  _robots() { return Object.keys(this._cfg.clean).filter((v) => this._hass.states[v] && !this._cfg.hidden_entities.includes(v) && !this._cfg.locked_entities.includes(v)); }
  _botFor(area) { return this._cfg.hidden_kinds.includes("vacuum") ? undefined : this._robots().find((v) => this._cfg.clean[v].areas.includes(area)); }
  _sib(v, key) { return this._hass.states[this._cfg.clean[v]?.entities[key]]; }
  _botBusy(v) {
    const c = this._cfg.clean[v];
    return !!c.job || this._sib(v, "active")?.state === "on" || !["docked", "idle"].includes(this._hass.states[v].state);
  }
  _cleaningHere(area) {              // aus eigenem Auftrag oder dem Sensor "Aktueller Raum"
    return this._robots().some((v) => {
      const c = this._cfg.clean[v];
      if (!c.areas.includes(area) || !this._botBusy(v) || this._hass.states[v].state === "docked") return false;
      const now = c.rooms[this._sib(v, "room")?.state];
      return c.job ? c.job.areas.includes(area) && (c.job.areas.length === 1 || !now || now === area) : this._hass.states[v].state === "cleaning" && now === area;
    });
  }
  _choices(v, key) {                 // nur was dieser Roboter wirklich anbietet
    const raw = key === "fan" ? this._hass.states[v].attributes.fan_speed_list : this._sib(v, key)?.attributes.options;
    return (raw || []).filter((o) => key === "mode" || !CLEAN_SKIP.includes(o));
  }
  _optOf(v, area) {
    return (this._opt[v + "|" + (area || "")] ??= { areas: area ? [area] : [], mode: this._choices(v, "mode")[0], passes: 1,
      fan: this._choices(v, "fan").includes(this._cfg.quick_fan) ? this._cfg.quick_fan : this._choices(v, "fan").includes("balanced") ? "balanced" : this._choices(v, "fan")[0],
      water: this._choices(v, "water").includes("standard") ? "standard" : this._choices(v, "water")[0],
      route: this._choices(v, "route").includes("standard") ? "standard" : this._choices(v, "route")[0] });
  }
  _cleanBox(v, area) {
    const s = this._hass.states[v], c = this._cfg.clean[v], e = esc(v), a = esc(area || ""), at = `data-e="${e}" data-id="${a}"`;
    const nameOf = (id) => this._m.rooms.find((r) => r.area_id === id)?.name || id;
    const bat = this._sib(v, "battery")?.state, err = this._sib(v, "error")?.state, dock = this._sib(v, "dock")?.state, script = this._hass.states[this._cfg.clean_scripts[v]];
    const dockErr = dock && !["ok", ...DEAD].includes(dock) ? DOCK_DE[dock] || tr("Station meldet einen Fehler") : "";
    const text = [DEAD.includes(s.state) ? tr("Nicht erreichbar") : STATE_DE[s.state] || s.state, bat && !DEAD.includes(bat) ? tr("Akku {0} %", num(bat, 0)) : ""].filter(Boolean).join(", ");
    const notes = [err && !["none", ...DEAD].includes(err) ? tr("Roboter meldet einen Fehler. Tippe auf den Namen für Details.") : "", dockErr ? tr("Station: {0}", dockErr) : ""].filter(Boolean);
    const head = `<button class="who" data-act="more" data-e="${e}"><span class="ic">${ico("mdi:robot-vacuum")}</span><span class="tx"><b>${esc(s.attributes.friendly_name || v)}</b><small>${esc(text)}</small></span></button>${notes.map((n) => `<p class="warn">${ico("mdi:alert-outline")}${esc(n)}</p>`).join("")}`;
    if (DEAD.includes(s.state)) return `<div class="clean">${head}</div>`;
    // Auftrag offen, Roboter steht aber (noch oder wieder) in der Station
    if (c.job && s.state === "docked" && this._sib(v, "active")?.state !== "on")
      return `<div class="clean">${head}<p class="hint">${tr("Einen Moment, der Roboter startet oder beendet gerade die Reinigung. Danach gelten wieder die vorherigen Einstellungen.")}</p></div>`;
    if (this._botBusy(v)) {
      const pct = Number(this._sib(v, "percent")?.state), now = c.rooms[this._sib(v, "room")?.state];
      const where = c.job ? c.job.areas.map(nameOf).join(", ") : now ? nameOf(now) : "";
      return `<div class="clean">${head}<p class="now"><b>${where ? esc(where) : tr("Reinigung läuft")}</b>${pct > 0 ? `<span>${num(pct, 0)} %</span>` : ""}</p>
        ${pct > 0 ? `<div class="bar2"><i style="width:${Math.min(100, pct)}%"></i></div>` : ""}
        <div class="pair">${s.state === "paused" ? `<button class="wide" data-act="v-start" data-e="${e}">${tr("Weiter")}</button>` : `<button class="wide" data-act="v-pause" data-e="${e}">${tr("Pause")}</button>`}<button class="wide" data-act="v-home" data-e="${e}">${tr("Zur Station")}</button></div></div>`;
    }
    if (script?.state === "on") return `<div class="clean">${head}<p class="hint">${tr("Dein Skript „{0}“ läuft gerade. Danach kannst du hier wieder starten.", esc(script.attributes.friendly_name))}</p></div>`;
    const o = this._optOf(v, area), open = !area || this._cleanOpen === v + "|" + area;
    const seg = (key, title, list, names) => list.length < 2 ? "" : `<div class="seg" data-key="seg-${key}" role="radiogroup" aria-label="${title}"><h4>${title}</h4>${list.map((x) => `<button class="opt${o[key] === x ? " on" : ""}" role="radio" aria-checked="${o[key] === x}" data-act="copt" ${at} data-k="${key}" data-v="${esc(x)}">${esc(names?.[x] || x)}</button>`).join("")}</div>`;
    const set = [], sucks = ["vacuum", "vac_and_mop", undefined].includes(o.mode), mops = ["mop", "vac_and_mop"].includes(o.mode);
    if (open) {
      if (!area) set.push(`<div class="seg" data-key="seg-areas" role="group" aria-label="${tr("Räume")}"><h4>${tr("Räume")}</h4>${this._m.rooms.filter((r) => c.areas.includes(r.area_id)).map((r) => `<button class="opt${o.areas.includes(r.area_id) ? " on" : ""}" aria-pressed="${o.areas.includes(r.area_id)}" data-act="carea" ${at} data-v="${esc(r.area_id)}">${esc(r.name)}</button>`).join("")}</div>`);
      set.push(seg("mode", tr("Art"), this._choices(v, "mode"), CLEAN_DE.mode));
      if (o.mode === "custom") set.push(`<p class="hint">${tr("Verwendet die Einstellungen, die du in der App des Roboters je Raum hinterlegt hast.")}</p>`);
      if (sucks) set.push(seg("fan", CLEAN_TITLE.fan, this._choices(v, "fan"), CLEAN_DE.fan));
      if (mops) for (const k of ["water", "route"]) set.push(seg(k, CLEAN_TITLE[k], this._choices(v, k), CLEAN_DE[k]));
      if (c.repeat) set.push(seg("passes", tr("Durchgänge"), [1, 2, 3], Object.fromEntries([1, 2, 3].map((n) => [n, tr("{0}-mal", n)]))));
      if (mops && dockErr) set.push(`<p class="warn">${ico("mdi:alert-outline")}${tr("Zum Wischen bitte zuerst die Station prüfen: {0}.", esc(dockErr))}</p>`);
      set.push(`<button class="wide go" data-act="cstart" ${at}${o.areas.length ? "" : " disabled"}>${o.areas.length ? tr("{0} reinigen", esc(o.areas.length > 2 ? tr("{0} Räume", o.areas.length) : o.areas.map(nameOf).join(tr(tr(" und "))))) : tr("Räume auswählen")}</button>`);
    }
    return `<div class="clean" data-key="clean-${e}">${head}${area ? `<div class="pair"><button class="wide go" data-act="quick" ${at} aria-label="${tr("Schnellreinigung {0}", esc(nameOf(area)))}">${tr("Schnellreinigung")}</button><button class="wide" data-act="cmore" ${at} aria-expanded="${open}">${open ? tr("Weniger") : tr("Mehr Optionen")}</button></div>` : ""}${set.join("")}</div>`;
  }
  async _startClean(v, areas, o) {
    const msg = { type: "home_panel/clean/start", vacuum: v, areas, passes: Number(o.passes) || 1 };
    for (const k of ["mode", "fan", "water", "route"]) if (o[k]) msg[k] = o[k];
    try {
      await this._hass.callWS(msg);
      this._say(tr("{0} fährt los", this._hass.states[v].attributes.friendly_name || tr("Saugroboter")));
    } catch (e) { this._say(tr("Nicht gestartet: {0}", e?.message || tr("unbekannter Fehler"))); }
  }
  _quick(v, area) {                  // "Schnellreinigung" mit den Vorgaben aus den Einstellungen
    if (this._cleaningHere(area)) return this._ask(tr("Reinigung abbrechen? Der Roboter fährt zur Station zurück."), tr("Abbrechen"), () => this._call("vacuum", "return_to_base", v));
    if (this._botBusy(v)) return this._say(tr("Der Roboter ist gerade unterwegs"));
    const fan = this._choices(v, "fan").includes(this._cfg.quick_fan) ? this._cfg.quick_fan : undefined;
    const mode = this._choices(v, "mode").includes("vacuum") ? "vacuum" : undefined;
    return this._startClean(v, [area], { mode, fan, passes: this._cfg.clean[v].repeat ? this._cfg.quick_passes : 1 });
  }

  /* Fuer welche Lampen gilt "Alle ausschalten"? Es zaehlt der Standpunkt: geoeffneter Raum, Etage oder ganzes Haus.
     Kennung: "haus", "f:<Etage>" oder "r:<Raum>". Es gibt dafuer keine eigene Auswahl in der Liste (Vorgabe Nutzer).
     Nur der Status am iPhone hat keine Etagen darueber, dort laesst sich der Bereich in der Liste umschalten (_lsc). */
  _standpoint() {
    if (this._phone && this._tab === "status") return "haus";
    return this._focus ? `r:${this._focus}` : this._m.floors.some((f) => f.floor_id === this._floor) ? `f:${this._floor}` : "haus";
  }
  _lightScope(key = this._standpoint()) {      // { key, name, ids } = nur Lampen, die auch auf Statuskarten zaehlen
    const id = key.slice(2), f = key.startsWith("f:") && this._m.floors.find((x) => x.floor_id === id), r = key.startsWith("r:") && this._m.rooms.find((x) => x.area_id === id);
    const rooms = r ? [r] : f ? [...new Set([...f.rooms, ...SETTINGS.editor.level(this, id).rooms])] : this._m.visible;
    return { key: r || f ? key : "haus", name: r ? r.name : f ? f.name : tr("Haus"), ids: [...new Set(rooms.flatMap((x) => x.loud("light")))] };
  }
  _lampsOf(key) { return this._lightScope(key).ids.filter((i) => !this._dead(i) && !this._cfg.locked_entities.includes(i)); }      // schaltbar
  /* Bedienung fuer alle Lampen eines Bereichs: Regler (Helligkeit, Farbe, Timer) und Schalter, ohne Schrift.
     Brennt mindestens eine, steht der Schalter auf "an" und schaltet alle aus. */
  _lightSwitch(key) {
    const l = this._lampsOf(key), on = l.some((i) => this._isOn(i)); if (!l.length) return "";
    return `<span class="lsw" data-key="lsw"><button class="rb" data-act="lscset" data-id="${esc(key)}" aria-label="${tr("Helligkeit, Farbe und Timer für alle Lampen")}" title="${tr("Helligkeit, Farbe und Timer für alle Lampen")}">${ico("mdi:tune-vertical-variant")}</button><button class="sw${on ? " on" : ""}" role="switch" aria-checked="${on}" aria-label="${tr("Alle Lampen")}" data-act="lscall" data-id="${esc(key)}" data-v="${on ? "aus" : "an"}"><i></i></button></span>`;
  }
  _lightTimer(key) {                 // Zeile, solange fuer den Bereich ein Timer laeuft
    const at = this._cfg.timer_groups?.[key]; return at ? `<button class="lst" data-key="lst" data-act="lscset" data-id="${esc(key)}">${ico("mdi:timer-outline")}${tr("Schaltet um {0} Uhr aus", HM(new Date(at)))}</button>` : "";
  }
  _lightView() {
    const pick = this._phone && this._tab === "status", sc = this._lightScope(pick && this._lsc || this._standpoint());
    const opts = !pick ? [] : [["haus", tr("Haus")], ...this._m.floors.filter((f) => this._lightScope(`f:${f.floor_id}`).ids.length).map((f) => [`f:${f.floor_id}`, f.name])];
    const ids = [...sc.ids].sort((a, b) => this._isOn(b) - this._isOn(a));
    return this._side(pick ? tr("Beleuchtung") : tr("Licht {0}", sc.name), "", (opts.length > 2 ? `<div class="seg lsc" data-key="lsc" role="group" aria-label="${tr("Bereich")}">${opts.map(([v, t]) => `<button class="opt${v === sc.key ? " on" : ""}" aria-pressed="${v === sc.key}" data-act="lscope" data-id="${esc(v)}">${esc(t)}</button>`).join("")}</div>` : "")
      + this._lightTimer(sc.key) + (ids.length ? this._list(ids, !sc.key.startsWith("r:")) : `<p class="hint">${tr("Hier gibt es keine Lampen.")}</p>`), "group-light", "", this._lightSwitch(sc.key));
  }
  _groups() {                        // Statuskarten der Uebersicht
    const S = this._hass.states, all = (k) => [...new Set(this._m.visible.flatMap((r) => r.loud(k)))];      // in mehreren Raeumen: im Haus nur einmal zaehlen
    const g = [], sc = this._lightScope(), L = sc.ids, lo = L.filter((i) => this._isOn(i));
    if (L.length) g.push(["light", lo.length ? "mdi:lightbulb-on" : "mdi:lightbulb-outline", lo.length === 1 ? tr("1 Licht an") : lo.length ? tr("{0} Lichter an", lo.length) : tr("Alle Lichter aus"), sc.key === "haus" ? tr("Beleuchtung") : tr("Beleuchtung {0}", sc.name), lo.length, L]);
    const C = all("cover"), co = C.filter((i) => this._open(i)).length;
    if (C.length) g.push(["cover", "mdi:window-shutter", tr("{0} von {1} offen", co, C.length), tr("Beschattung"), 0, C]);
    const T = all("climate"), th = T.filter((i) => S[i].attributes.hvac_action === "heating").length;
    if (T.length) g.push(["climate", "mdi:radiator", th === 1 ? tr("1 Raum heizt") : th ? tr("{0} Räume heizen", th) : tr("Keine Heizung aktiv"), tr("Heizung"), th, T]);
    const M = all("motion"), mr = this._m.visible.filter((r) => r.loud("motion").some((i) => this._moves(i)));
    if (M.length) g.push(["motion", mr.length ? "mdi:motion-sensor" : "mdi:motion-sensor-off", mr.length === 1 ? tr("{0} belegt", mr[0].name) : mr.length ? tr("{0} Räume belegt", mr.length) : tr("Keine Bewegung"), tr("Bewegung und Präsenz"), mr.length, M]);
    const W = all("binary_sensor"), wx = W.filter((i) => this._isOn(i)), wo = wx.length, wr = this._m.visible.filter((r) => r.loud("binary_sensor").some((i) => this._isOn(i)));
    if (W.length) g.push(["binary_sensor", wo ? "mdi:window-open" : "mdi:window-closed", wr.length === 1 ? `${wr[0].name}: ${this._openText(wx)}` : wo ? tr("{0} offen", wo) : W.some((i) => this._dead(i)) ? tr("Nicht alle erreichbar") : tr("Alles zu"), tr("Fenster und Türen"), wo, W]);
    const V = all("vacuum"), va = V.filter((i) => S[i].state === "cleaning").length;
    if (V.length) g.push(["vacuum", "mdi:robot-vacuum", va ? tr("{0} reinigt", va) : V.every((i) => S[i].state === "docked") ? tr("In der Station") : tr("Nicht in der Station"), V.length > 1 ? tr("{0} Saugroboter", V.length) : tr("Saugroboter"), va, V]);
    const K = all("camera"), ko = K.filter((i) => this._dead(i)).length;
    if (K.length) g.push(["camera", "mdi:cctv", K.length === 1 ? tr("1 Kamera") : tr("{0} Kameras", K.length), ko ? tr("{0} nicht erreichbar", ko) : tr("Aktuelle Bilder"), 0, K]);
    const mg = MP.group(this); if (mg) g.push(mg);
    if (this._cfg.calendars.length) {
      const e = this._agenda()[0], d = e && this._dayName(e.from);
      g.push(["events", "mdi:calendar", e ? e.title : tr("Nichts geplant"), e ? `${d}${e.all ? "" : `, ${HM(e.from)}`}` : tr("Termine"), d === tr("Heute") ? 1 : 0, []]);
    }
    if (this._cfg.todo_lists.length) {
      const n = this._openTodos().length, one = this._cfg.todo_lists.length === 1 && S[this._cfg.todo_lists[0]]?.attributes.friendly_name;
      g.push(["todo", "mdi:cart-outline", n === 1 ? tr("1 Eintrag") : n ? tr("{0} Einträge", n) : tr("Alles erledigt"), one || tr("Listen"), n, []]);
    }
    const order = this._cfg.cards;     // Auswahl und Reihenfolge aus den Einstellungen
    const sm = SM.card(this); if (sm && !sm[4]) g.push(sm);      // Rauchmelder in Ordnung: eine Karte wie jede andere
    const list = g.filter((x) => order.includes(x[0])).sort((x, y) => order.indexOf(x[0]) - order.indexOf(y[0]));
    return sm?.[4] ? [sm, ...list] : list;                       // Rauch oder Mangel: immer und ganz oben, auch wenn abgewaehlt
  }
  /* Rechte Spalte einer Etage: nur die Bedienung ihrer eigenen Geraete statt der Statuskarten des Hauses.
     Welche Arten, steht in floor_side. Ohne eigene Wahl im Freien Beschattung und Licht. */
  _sideKinds(f) { return this._cfg.floor_side[f.floor_id] || ((f.level ?? 99) <= 0 ? ["cover", "light"] : []); }
  // Geraete je Art: [[Art, Entitaeten], ...], in fester Reihenfolge, nur was es auf der Etage gibt
  _sideItems(f, all) {
    const rooms = [...new Set([...f.rooms, ...SETTINGS.editor.level(this, f.floor_id).rooms])], want = all ? Object.keys(SIDE) : this._sideKinds(f);
    return Object.keys(SIDE).filter((k) => want.includes(k)).map((k) => [k, k === "solar" ? rooms.filter((r) => EN.areas(this).includes(r.area_id) || this._hasPv(r)) : [...new Set(rooms.flatMap((r) => k === "media_player" ? MP.inRoom(this, r) : r.of(k)))]]).filter(([, l]) => l.length);
  }
  _floorSide(f) {
    const l = this._sideItems(f); if (!l.length) return "";
    const names = new Set(l.filter(([k]) => k !== "solar").flatMap(([, ids]) => ids).map((i) => this._areaOf(i)));      // Raum nur nennen, wenn es mehrere sind
    return `<div class="side fsd" data-key="fside-${esc(f.floor_id)}"><div class="body">${l.map(([k, ids]) => k === "solar" ? EN.roof(this, ids[0], true)
      : `<section data-key="k-${k}"><h3>${SIDE[k]}${k === "light" && ids.length > 1 ? this._lightSwitch(`f:${f.floor_id}`) : ""}</h3>${k === "media_player" ? ids.map((i) => MP.card(this, i)).join("") : k === "camera" ? ids.map((i) => CAMERA.card(this, i, this._roomOf(i), true)).join("") : (k === "light" && ids.length > 1 ? this._lightTimer(`f:${f.floor_id}`) : "") + this._list(ids, names.size > 1)}</section>`).join("")}</div></div>`;
  }
  _groupCards() {
    return `<div class="cards">${this._groups().map(([k, ic, t, sub, act]) =>
      `<button class="card${act ? " on" : ""}" data-key="g-${k}" data-act="group" data-id="${k}"><span class="ic">${ico(ic)}</span><span class="tx"><b>${esc(t)}</b><small>${esc(sub)}</small></span>${ico("mdi:chevron-right")}</button>`).join("")}</div>`;
  }
  /* Portraet im Kopf: Rand und Zeichen zeigen, ob jemand da ist. Antippen oeffnet gleich die Details. */
  _portrait(id) {
    const s = this._hass.states[id], n = s.attributes.friendly_name || id, pic = s.attributes.entity_picture, sel = this._view?.type === "person" && this._view.id === id;
    const mode = s.state === "home" ? "home" : DEAD.includes(s.state) ? "none" : "away";
    const initials = n.split(/\s+/).map((x) => x[0]).slice(0, 2).join("").toUpperCase();
    return `<button class="por ${mode}${sel ? " sel" : ""}" data-key="po-${esc(id)}" data-act="person" data-id="${esc(id)}" title="${esc(n)}" aria-label="${esc(`${n}: ${this._presence(id)}`)}"><span>${pic ? `<img src="${esc(pic)}" alt="">` : esc(initials)}</span><i>${ico({ home: "mdi:home", away: "mdi:walk", none: "mdi:help" }[mode])}</i></button>`;
  }
  _head() {
    if (this._phone) return this._phoneHead();
    const S = this._hass.states, now = new Date();
    const wid = this._weatherId();
    const w = S[wid], P = this._persons();
    return `<header class="head">
      <button class="rb menu" data-act="menu" aria-label="${tr("Menü von Home Assistant")}">${ico("mdi:menu")}</button>
      <div class="ti"><h1>${esc(this._cfg.title)}</h1>
        <p><time>${now.toLocaleTimeString(LOC, { hour: HOUR(), minute: "2-digit" })}</time><span>${now.toLocaleDateString(LOC, { weekday: "long", day: "numeric", month: "long" })}</span></p></div>
      <div class="chips">${w && w.attributes.temperature != null ? `<button class="chip" data-act="weather">${ico((WEATHER[w.state] || WEATHER.cloudy)[0])}${num(w.attributes.temperature)}°</button>` : ""}
        ${EN.chip(this)}
        ${P.map((i) => this._portrait(i)).join("")}
        ${this._hass.user?.is_admin && !this._phone ? `<button class="rb" data-act="settings" aria-label="${tr("Einstellungen")}">${ico("mdi:cog-outline")}</button>` : ""}</div>
    </header>`;
  }

  // iPhone: alles in einer Zeile, darunter die Energiewerte. In der Energie-Ansicht stehen sie schon im Bild.
  _phoneHead() {
    const now = new Date(), w = this._hass.states[this._weatherId()], more = EN.shown(this) ? "" : EN.chip(this);
    return `<header class="phead"><button class="rb menu" data-act="menu" aria-label="${tr("Menü von Home Assistant")}">${ico("mdi:menu")}</button>
      <div class="ti"><h1>${esc(this._cfg.title)}</h1><p><time>${now.toLocaleTimeString(LOC, { hour: HOUR(), minute: "2-digit" })}</time><span>${now.toLocaleDateString(LOC, { weekday: "short" }).slice(0, 2)} ${now.toLocaleDateString(LOC, { day: "numeric", month: "numeric" })}</span></p></div>
      ${w && w.attributes.temperature != null ? `<button class="chip" data-act="weather">${ico((WEATHER[w.state] || WEATHER.cloudy)[0])}${num(w.attributes.temperature)}°</button>` : ""}${this._persons().map((i) => this._portrait(i)).join("")}${more}</header>`;
  }

  /* ---------- 5 Ansichten ---------- */
  _roomView(r) {
    const S = this._hass.states, info = this._info(r), secs = [], bot = this._botFor(r.area_id);
    const clean = bot ? `<section data-key="k-clean"><h3>${tr("Reinigung")}</h3>${this._cleanBox(bot, r.area_id)}</section>` : "";
    for (const k of this._detailShow(r.area_id)) {
      if (k === "picture") { if (this._phone || this._cfg.side_picture && this._focus !== r.area_id) secs.push(`<div class="hero${info.lit ? " lit" : ""}" data-key="k-pic">${R.roomPicture(r.area_id + "_gross", this._look(r), info, { tap: true })}</div>`);
        if (info.machines.length) secs.push(`<section data-key="k-mach"><h3>${tr("Haushaltsgeräte")}</h3><ul class="rows">${info.machines.map((m) => `<li class="row mr${m.run ? " on" : ""}" data-key="ma-${esc(m.id)}"><button class="who" data-act="more" data-e="${esc(m.id)}"><span class="ic">${ico(R.MACHINES.dish.test(m.name) ? "mdi:dishwasher" : R.MACHINES.stove.test(m.name) ? "mdi:stove" : "mdi:washing-machine")}</span><span class="tx"><b>${esc(m.name)}</b><small>${esc([m.time ? tr("{0}, noch {1}", m.word, m.time) : m.word, m.until && tr("fertig um {0}", m.until), m.prog].filter(Boolean).join(", "))}</small></span></button>${m.pct != null ? `<div class="mbar" role="img" aria-label="${tr("{0} Prozent", Math.round(m.pct))}"><i style="width:${Math.min(100, m.pct)}%"></i></div>` : ""}</li>`).join("")}</ul></section>`);
        continue; }
      if (k === "clean") { secs.push(clean); continue; }
      if (k === "solar") { secs.push(EN.roof(this, r, this._hasPv(r))); continue; }
      let ids = k === "sensor" ? Object.keys(this._cfg.sensors).filter((i) => S[i] && this._areaOf(i) === r.area_id) : r.of(k);
      if (k === "media_player") { ids = MP.inRoom(this, r); if (ids.length) secs.push(`<section data-key="k-media"><h3>${DETAIL[k]}</h3>${ids.map((i) => MP.card(this, i, r)).join("")}</section>`); continue; }
      if (k === "vacuum") ids = ids.filter((i) => i !== bot);        // steht schon unter "Reinigung"
      if (!ids.length) continue;
      if (k === "camera") { secs.push(`<section data-key="k-camera"><h3>${ids.length > 1 ? tr("Kameras") : tr("Kamera")}</h3>${ids.map((i) => CAMERA.card(this, i, r)).join("")}</section>`); continue; }
      const act = k === "scene" && this._hass.user?.is_admin ? `<button class="link" data-act="redit" data-id="${esc(r.area_id)}" data-v="szenen">${tr("Auswählen")}</button>` : "";
      const body = k === "scene" ? sceneGroups(S, ids, r.name, (i) => label(this._hass, i, r)).map((g) => `${g.name && g.name.toLowerCase() !== r.name.toLowerCase() ? `<h4 class="scg">${esc(g.name)}</h4>` : ""}<div class="scenes" data-key="sg-${esc(g.name)}">${g.scenes.map(([i, t]) => `<button class="chip" data-key="s-${esc(i)}" data-act="scene" data-e="${esc(i)}">${esc(t)}</button>`).join("")}</div>`).join("") : this._list(ids, false, k === "sensor" ? null : r);
      secs.push(`<section data-key="k-${k}"><h3>${DETAIL[k]}${act}${k === "light" && ids.length > 1 ? this._lightSwitch(`r:${r.area_id}`) : ""}</h3>${k === "light" && ids.length > 1 ? this._lightTimer(`r:${r.area_id}`) : ""}${body}</section>`);
    }
    secs.push(SM.inRoom(this, r));
    return this._side(r.name, [r.temp != null && `${num(r.temp)}°`, r.hum != null && `${num(r.hum, 0)} %`].filter(Boolean).join(", "), secs.join("") || `<p class="hint">${tr("Keine steuerbaren Geräte in diesem Raum.")}</p>`, "room-" + r.area_id, r.area_id);
  }
  _groupView(k) {
    if (k === "light") return this._lightView();
    const g = this._groups().find((x) => x[0] === k);
    if (!g) return "";
    if (k === "events") return this._eventsView();
    if (k === "smoke") return this._side(tr("Rauchmelder"), "", SM.rows(this, g[5]), "group-smoke");
    if (k === "todo") return this._todoView();
    if (k === "media_player") return this._side(tr("Medien"), "", g[5].map((i) => MP.card(this, i)).join(""), "group-media");
    if (k === "camera") return this._side(tr("Kameras"), "", g[5].map((i) => CAMERA.card(this, i, this._roomOf(i), true)).join(""), "group-camera");
    const ids = [...g[5]].sort((a, b) => ["light", "binary_sensor", "motion"].includes(k) ? (k === "motion" ? this._moves(b) - this._moves(a) : this._isOn(b) - this._isOn(a)) : 0);
    const act = k === "cover" ? `<div class="pair"><button class="wide" data-act="allcover" data-id="open_cover">${tr("Alle öffnen")}</button><button class="wide" data-act="allcover" data-id="close_cover">${tr("Alle schließen")}</button></div>` : "";
    return this._side(k === "vacuum" ? tr("Reinigung") : g[3], "", k === "vacuum" ? ids.map((v) => this._robots().includes(v) ? this._cleanBox(v) : this._list([v], true)).join("") : act + this._list(ids, true), "group-" + k);
  }
  _eventsView() {
    const byDay = new Map();
    for (const e of this._agenda()) { const d = this._dayName(e.from); byDay.set(d, [...(byDay.get(d) || []), e]); }
    return this._side(tr("Termine"), "", [...byDay].map(([d, list]) => `<h3>${esc(d)}</h3><ul class="rows">${list.map((e) =>
      `<li class="row ev"><time>${e.all ? tr("Ganz&shy;tägig") : HM(e.from)}</time><span class="tx"><b>${esc(e.title)}</b><small>${esc([e.all ? "" : this._when(e), e.place, e.cal].filter(Boolean).join(", "))}</small></span></li>`).join("")}</ul>`).join("") || `<p class="hint">${tr("In den nächsten 14 Tagen ist nichts geplant.")}</p>`, "group-events");
  }
  _todoView() {
    const many = this._cfg.todo_lists.length > 1;
    return this._side(many ? tr("Listen") : this._hass.states[this._cfg.todo_lists[0]]?.attributes.friendly_name || tr("Liste"), "", this._cfg.todo_lists.map((id) => {
      const s = this._hass.states[id], e = esc(id); if (!s) return "";
      const can = s.attributes.supported_features || 0, items = [...(this._todos[id] || [])].sort((a, b) => (a.status === "completed") - (b.status === "completed"));
      return `<section data-key="td-${e}">${many ? `<h3>${esc(s.attributes.friendly_name || id)}</h3>` : ""}
        ${can & 1 ? `<form class="add" data-e="${e}"><input name="entry" id="add-${e}" maxlength="120" autocomplete="off" placeholder="${tr("Eintrag hinzufügen")}" aria-label="${tr("Eintrag hinzufügen")}" value=""><button class="rb" aria-label="${tr("Hinzufügen")}">${ico("mdi:plus")}</button></form>` : ""}
        ${items.length ? `<ul class="rows">${items.map((t) => { const done = t.status === "completed"; return `<li class="row" data-key="ti-${esc(t.uid)}"><button class="who chk${done ? " done" : ""}" role="checkbox" aria-checked="${done}" data-act="tick" data-e="${e}" data-id="${esc(t.uid)}"${can & 4 ? "" : " disabled"}><span class="box">${done ? ico("mdi:check") : ""}</span><span class="tx"><b>${esc(t.summary)}</b>${t.description ? `<small>${esc(t.description)}</small>` : ""}</span></button></li>`; }).join("")}</ul>` : `<p class="hint">${tr("Die Liste ist leer.")}</p>`}</section>`;
    }).join(""), "group-todo");
  }
  _side(title, note, body, key, edit = "", tools = "") {
    return `<div class="side" data-key="${esc(key)}"><div class="bar"><button class="rb" data-act="back" aria-label="${tr("Zurück")}">${ico("mdi:chevron-left")}</button><h2>${esc(title)}</h2><span class="temp">${esc(note)}</span>${edit && this._hass.user?.is_admin ? `<button class="rb" data-act="redit" data-id="${esc(edit)}" aria-label="${tr("Geräte in {0} ein- und ausblenden", esc(title))}" title="${tr("Geräte ein- und ausblenden")}">${ico("mdi:tune-variant")}</button>` : ""}${tools}</div><div class="body">${body}</div></div>`;
  }
  _detail() {
    const v = this._view;
    if (v?.type === "room") { const r = this._m.rooms.find((x) => x.area_id === v.id); return r ? this._roomView(r) : ""; }
    if (v?.type === "person") return PERSON.view(this, v.id);
    if (v?.type === "group") return this._groupView(v.id);
    return "";
  }
  _tabletView() {
    const f = this._m.floors.find((x) => x.floor_id === this._floor), house = this._floor === HOUSE, plan = this._plan(f), list = this._listed();
    const lit = (x) => x.rooms.some((r) => r.of("light").some((i) => this._isOn(i))), dot = (x) => (lit(x) ? `<i class="dot" title="${tr("Licht an")}"></i>` : "");
    return `<div class="top">${this._head()}
      <nav class="floors" aria-label="${tr("Etagen")}"><button data-key="f-haus" data-act="floor" data-id="${HOUSE}" aria-pressed="${house}" class="${house ? "on" : ""}">${tr("Haus")}</button>${this._m.floors.map((x) => `<button data-key="f-${esc(x.floor_id)}" data-act="floor" data-id="${esc(x.floor_id)}" aria-pressed="${x === f}" class="${x === f ? "on" : ""}">${esc(x.name)}${dot(x)}</button>`).join("")}${EN.has(this) ? `<button data-key="f-energie" data-act="floor" data-id="${ENERGY}" aria-pressed="${this._floor === ENERGY}" class="${this._floor === ENERGY ? "on" : ""}">${tr("Energie")}</button>` : ""}${MP.has(this) ? `<button data-key="f-medien" data-act="floor" data-id="${MEDIA}" aria-pressed="${this._floor === MEDIA}" class="${this._floor === MEDIA ? "on" : ""}">${tr("Medien")}</button>` : ""}</nav>${list ? `<nav class="floors rlist" data-key="rlist" aria-label="${tr("Räume")}"><button data-key="r-all" data-act="floor" data-id="${esc(f.floor_id)}" aria-pressed="${!this._focus}" class="${this._focus ? "" : "on"}">${tr("Gesamt¦Etage")}</button>${list.map((r) => `<button data-key="r-${esc(r.area_id)}" data-act="goto" data-id="${esc(r.area_id)}" aria-pressed="${this._focus === r.area_id}" class="${this._focus === r.area_id ? "on" : ""}">${esc(r.name)}${dot({ rooms: [r] })}</button>`).join("")}</nav>` : ""}${!this._focus && EN.shown(this) ? EN.bar(this) : ""}</div>
      <main${(EN.wide(this) || MP.shown(this)) && !this._focus && !this._detail() ? ' class="full"' : ""}>${this._focus ? this._focusView() : EN.shown(this) ? EN.main(this) : MP.shown(this) ? MP.main(this) : house && this._m.floors.length ? this._houseView() : plan ? this._houseView(plan) : `<div class="grid${this._cfg.columns > 0 && this._mainW / this._cfg.columns < 175 ? " tiny" : ""}" style="${this._gridStyle(f?.rooms.length || 0)}" data-key="grid-${esc(f?.floor_id)}">${f ? f.rooms.map((r) => this._tile(r)).join("") : `<p class="hint">${tr("Noch keine Räume vorhanden. Lege in Home Assistant Bereiche an und ordne ihnen eine Etage und Geräte zu.")}</p>`}</div>`}</main>
      ${(EN.wide(this) || MP.shown(this)) && !this._focus && !this._detail() ? "" : `<aside>${this._detail() || (EN.shown(this) ? EN.side(this) : f && this._floorSide(f) || this._groupCards())}</aside>`}`;
  }
  /* iPhone: Haus > Etage > Raum in einem Reiter. Eine Etage zeigt ihren Grundriss und darunter die Raeume
     als Liste, der geoeffnete Raum hat oben dieselbe Raumleiste wie das Tablet. */
  _phoneView() {
    let d = this._detail(); const f = this._m.floors.find((x) => x.floor_id === this._floor), plan = this._plan(f), room = this._view?.type === "room" && this._m.rooms.find((r) => r.area_id === this._view.id);
    const lit = (l) => (l.some((r) => r.of("light").some((i) => this._isOn(i))) ? `<i class="dot" title="${tr("Licht an")}"></i>` : ""), on = (id) => ` aria-pressed="${this._floor === id}" class="${this._floor === id ? "on" : ""}"`;
    if (room) {                        // Nachbarraeume derselben Etage
      const at = f && this._listed().includes(room) ? f.floor_id : SETTINGS.editor.levelOf(this, room), all = [...new Set([...(this._m.floors.find((x) => x.floor_id === at)?.rooms || []), ...SETTINGS.editor.level(this, at).rooms])];
      if (all.length > 1) d = d.replace('<div class="body">', () => `<nav class="floors rlist" data-key="rlist" aria-label="${tr("Räume")}">${all.map((r) => `<button data-key="r-${esc(r.area_id)}" data-act="goto" data-id="${esc(r.area_id)}" aria-pressed="${r === room}" class="${r === room ? "on" : ""}">${esc(r.name)}${lit([r])}</button>`).join("")}</nav><div class="body">`);
    }
    const nav = () => `<nav class="floors pfl" aria-label="${tr("Etagen")}"><button data-key="f-haus" data-act="floor" data-id="${HOUSE}"${on(HOUSE)}>${tr("Haus")}</button>${this._m.floors.map((x) => `<button data-key="f-${esc(x.floor_id)}" data-act="floor" data-id="${esc(x.floor_id)}"${on(x.floor_id)}>${esc(x.name)}${lit(x.rooms)}</button>`).join("")}</nav>`;
    const home = () => nav() + (!f ? this._houseView() : plan ? `${this._houseView(plan)}<ul class="rlines" data-key="rl-${esc(f.floor_id)}">${this._listed().map((r) => this._line(r)).join("")}</ul>` : `<div class="grid${this._cfg.columns_phone > 2 ? " tiny" : ""}" style="${this._gridStyle()}" data-key="grid-${esc(f.floor_id)}">${f.rooms.map((r) => this._tile(r)).join("")}</div>`);
    const tab = (id, ic, t) => `<button data-act="tab" data-id="${id}" aria-pressed="${this._tab === id}" class="${this._tab === id ? "on" : ""}">${ico(ic)}<span>${t}</span></button>`;
    return `<main>${this._head()}${this._tab === "status" ? this._groupCards() : EN.shown(this) ? EN.main(this) : MP.shown(this) ? MP.main(this) : home()}</main>
      <nav class="tabs">${tab("house", "mdi:home-outline", tr("Haus"))}${EN.has(this) ? tab("energy", "mdi:lightning-bolt-outline", tr("Energie")) : ""}${MP.has(this) ? tab("media", "mdi:music", tr("Medien")) : ""}${tab("status", "mdi:home-analytics", tr("Status"))}${this._hass.user?.is_admin ? `<button data-act="settings">${ico("mdi:cog-outline")}<span>${tr("Einstellungen")}</span></button>` : ""}</nav>
      <div class="sheet${d ? " on" : ""}">${d}</div>`;
  }
  _dialog() {
    const c = this._confirm;
    return `<div class="ask${c ? " on" : ""}">${c ? `<div role="alertdialog" aria-label="${esc(c.text)}"><p>${esc(c.text)}</p><div class="pair"><button class="wide" data-act="no">${tr("Abbrechen")}</button><button class="wide yes" data-act="yes">${esc(c.yes)}</button></div></div>` : ""}</div>`;
  }

  /* ---------- 6 Bedienung ---------- */
  _say(t) { this._toast = t; this._queue(); clearTimeout(this._tt); this._tt = setTimeout(() => { this._toast = ""; this._queue(); }, 4000); }
  async _call(domain, service, id, data = {}) {
    try { await this._hass.callService(domain, service, data, { entity_id: id }); }
    catch (e) { this._say(tr("Hat nicht geklappt: {0}", e?.message || tr("unbekannter Fehler"))); }
  }
  async _save(part, isUndo, which = this._edit || this._which) {
    const now = this._layer(which), old = Object.fromEntries(Object.keys(part).map((k) => [k, now[k]])), here = which === this._which;
    if (!isUndo) this._undo.push(() => this._save(old, true, which));
    const was = [this._base, this._own], own = here ? this._own?.config || {} : {}, all = {}, mine = {};
    const fail = (e) => { [this._base, this._own] = was; this._cfg = this._layer(this._which); this._queue(); if (!isUndo) this._undo.pop(); this._say(tr("Nicht gespeichert: {0}", e?.message || tr("unbekannter Fehler"))); };
    // sofort zeigen, HA bestaetigt gleich danach
    const show = () => { this._cfg = this._layer(this._edit || this._which); this._queue(); };
    // Bildschirmschoner: gilt nie fuer andere Geraete. Beim ersten Aendern bekommt das Geraet eigene Werte.
    if (Object.keys(part).some((k) => ALWAYS_OWN.includes(k)) && !ALWAYS_OWN.every((k) => k in own)) {
      const id = ensureDevice(this), config = { ...own, ...Object.fromEntries(ALWAYS_OWN.map((k) => [k, now[k]])), ...part }, data = { name: this._own?.name || guessName(), config };
      this._own = data; show();
      try {
        if (!id) throw new Error(tr("Dieser Browser speichert nichts dauerhaft"));
        await this._hass.callWS({ type: "home_panel/device/save", device: id, data });
      } catch (e) { fail(e); }
      return;
    }
    // Jeder Wert geht dorthin, wo er herkommt: eigene Bereiche nur an dieses Geraet, sonst an das Dashboard
    // ganze Bereiche pruefen: neue Einstellungen fehlen in aelteren eigenen Werten noch
    const belongs = (k) => k in own || Object.values(GROUPS).some(([, , keys]) => keys.includes(k) && keys.some((x) => x in own));
    for (const [k, v] of Object.entries(part)) {
      if (belongs(k)) mine[k] = v;
      else if (which === "phone" && PHONE_KEYS.includes(k)) (all.phone ??= { ...this._base.phone })[k] = v;
      else all[k] = v;
    }
    this._base = { ...this._base, ...all }; if (Object.keys(mine).length) this._own = { ...this._own, config: { ...own, ...mine } }; show();
    try {
      if (Object.keys(mine).length) await this._hass.callWS({ type: "home_panel/config/save", device: this._dev, config: mine });
      if (Object.keys(all).length) await this._hass.callWS({ type: "home_panel/config/save", config: all });
    } catch (e) { fail(e); }
  }
  /* Uebergang Haus/Etage <-> Raum. Wer in seinem Geraet "Bewegung reduzieren" eingestellt hat,
     bekommt den Wechsel ohne Animation. */
  _animate(el, frames, ms, easing = "cubic-bezier(.3,.1,.2,1)") {
    if (!el?.animate || matchMedia("(prefers-reduced-motion:reduce)").matches) return Promise.resolve();
    // Im Hintergrund pausiert der Browser Animationen. Der Wechsel darf darauf nicht warten.
    return Promise.race([el.animate(frames, { duration: ms, easing, fill: "both" }).finished.catch(() => {}), new Promise((ok) => setTimeout(ok, ms + 250))]);
  }
  _drawn() { return new Promise((ok) => { requestAnimationFrame(() => requestAnimationFrame(ok)); setTimeout(ok, 400); }); }       // nach dem naechsten Zeichnen
  // Immer nur ein Uebergang. Die Sperre faellt auch dann, wenn unterwegs etwas schiefgeht.
  async _once(run) {
    if (this._zoom) return; this._zoom = true;
    try { await run(); } catch (e) { console.warn("Easy-Home-Panel: transition cancelled", e); } finally { this._zoom = false; this._queue(); }
  }
  _enter(id) { return this._once(() => this._enterNow(id)); }
  _leave() { return this._once(() => this._leaveNow()); }
  async _enterNow(id) {
    const $ = (q) => this.shadowRoot.querySelector(q), box = $(".house") || $(".tablet .grid"), safe = CSS_ESC(id);
    const parts = box ? [...box.querySelectorAll(box.matches(".house") ? `g.hr[data-id="${safe}"]` : `[data-key="t-${safe}"] svg`)].map((e) => e.getBoundingClientRect()).filter((q) => q.width) : [];
    if (parts.length) {                // Kamerafahrt: der Raum wandert in die Mitte und fuellt die Flaeche
      const B = box.getBoundingClientRect(), x0 = Math.min(...parts.map((q) => q.left)), x1 = Math.max(...parts.map((q) => q.right)), y0 = Math.min(...parts.map((q) => q.top)), y1 = Math.max(...parts.map((q) => q.bottom));
      const cx = (x0 + x1) / 2 - B.left, cy = (y0 + y1) / 2 - B.top, k = Math.max(1.15, Math.min(6, B.width * .85 / (x1 - x0), B.height * .85 / (y1 - y0))), transformOrigin = `${cx}px ${cy}px`;
      await this._animate(box, [{ transformOrigin, transform: "none", opacity: 1 }, { opacity: 1, offset: .55 }, { transformOrigin, transform: `translate(${B.width / 2 - cx}px,${B.height / 2 - cy}px) scale(${k})`, opacity: 0 }], 460);
    }
    if (!this._phone) this._into(id);
    this._show("room", id); await this._drawn();
    if (this._phone) box?.getAnimations().forEach((x) => x.cancel());
    else await this._animate($(".focus .fpic"), [{ transform: "scale(.8)", opacity: 0 }, { transform: "none", opacity: 1 }], 300);
  }
  // Aus dem Haus geht es ueber die Etage des Raums, damit die Raumleiste dazu passt
  _into(id) {
    this._focus = id; if (this._listed()?.some((r) => r.area_id === id)) return;
    const r = this._m.rooms.find((x) => x.area_id === id), on = SETTINGS.editor.levelOf(this, r); this._floor = this._m.floors.some((f) => f.floor_id === on) ? on : r.floor_id;
  }
  async _leaveNow() {
    const $ = (q) => this.shadowRoot.querySelector(q);
    await this._animate($(".focus .fpic"), [{ transform: "none", opacity: 1 }, { transform: "scale(.7)", opacity: 0 }], 220);
    this._focus = null; this._view = null; this._queue(); await this._drawn();
    const box = $(".house") || $(".tablet .grid");
    await this._animate(box, [{ transform: "scale(1.25)", opacity: 0 }, { transform: "none", opacity: 1 }], 300); box?.getAnimations().forEach((x) => x.cancel());
  }
  _focusView() {                     // ein Raum gross im Hauptbereich, Bedienung daneben
    const r = this._m.rooms.find((x) => x.area_id === this._focus);
    return `<section class="focus" data-key="focus"><div class="fpic" data-key="fp-${esc(r.area_id)}">${R.roomPicture(r.area_id + "_fokus", this._look(r), this._info(r), { tap: true })}</div></section>`;
  }
  async _saveDevice(id, data, isUndo) {          // Geraet mit eigenen Einstellungen anlegen, aendern, entfernen (null)
    const old = this._base.devices?.[id] || null;
    try {
      await this._hass.callWS({ type: "home_panel/device/save", device: id, data });
      if (!isUndo) { this._undo.push(() => this._saveDevice(id, old, true)); this._queue(); }
    } catch (e) { this._say(tr("Nicht gespeichert: {0}", e?.message || tr("unbekannter Fehler"))); }
  }
  _back() {
    if (this._confirm) this._confirm = null;
    else if (this._wx) return WX.close(this);
    else if (this._pv) return EN.close(this);
    else if (this._dv) return DV.close(this);
    else if (this._mp) return MP.close(this);
    else if (this._camBig) this._camBig = null;
    else if (this._view?.type === "settings" && this._from) { ({ view: this._view, focus: this._focus } = this._from); this._from = null; }
    else if (this._wiz) { this._wiz = null; this._view = null; }
    else if (this._focus) return this._leave();
    else this._view = null;
    this._queue();
  }
  _show(type, id) { this._view = { type, id }; this._queue();
    requestAnimationFrame(() => requestAnimationFrame(() => { const b = this.shadowRoot.querySelector(".side .body, .phone .sbody, .tablet .spage"); if (b) b.scrollTop = 0;
      const l = this.shadowRoot.querySelector(".rlist"), on = l?.querySelector(".on"); if (on) l.scrollLeft = on.offsetLeft - l.offsetLeft - (l.clientWidth - on.offsetWidth) / 2; })); }      // Raumleiste: gewaehlten Raum in die Mitte
  _click(ev) {
    this._stamp = ev.timeStamp;
    if (ev.target.closest("#saver")) { this._setSaver(false); return this._resetIdle(); }   // Antippen weckt nur auf
    if (ev.target.classList?.contains("pop")) { WX.close(this); DV.close(this); MP.close(this); return EN.close(this); }      // Tipp neben ein Popup
    const b = ev.target.closest("button[data-act],g[data-act]");
    if (b && !b.disabled) return this._run(b);
  }
  _run(b) {                          // b = Taste oder Raum in der Hausansicht
    if (b.dataset.do) return this._set({ ...b.dataset, act: b.dataset.do }, b.dataset.val);
    const { act, id, e } = b.dataset, s = e && this._hass.states[e], on = s?.state === "on";
    const lights = (ids) => ids.filter((i) => !this._dead(i) && !this._cfg.locked_entities.includes(i));
    const temp = (d) => {
      const a = s.attributes, st = a.target_temp_step || .5;
      this._call("climate", "set_temperature", e, { temperature: Math.min(a.max_temp ?? 30, Math.max(a.min_temp ?? 5, a.temperature + d * st)) });
    };
    if (SM.click(this, act, b.dataset) || SETTINGS.click(this, act, b.dataset) || PERSON.click(this, act, b.dataset) || CAMERA.click(this, act, b.dataset) || WX.click(this, act) || EN.click(this, act, b.dataset) || DV.click(this, act, b.dataset) || MP.click(this, act, b.dataset)) return;
    switch (act) {
      case "room": {                   // einmal tippen: Details daneben; doppelt: in den Raum hineinfahren
        // Zeit des Tipps, nicht der Verarbeitung: sonst zaehlt auf langsamen Geraeten das Zeichnen mit
        const now = this._stamp || performance.now(), twice = this._tap?.id === id && now - this._tap.t < 500; this._tap = { id, t: twice ? -1e9 : now };
        if (this._focus !== id && (twice || (this._phone && b.closest(".house")))) return this._enter(id);
        return this._show("room", id);
      }
      case "group": return this._show("group", id);
      case "redit": this._undo = []; this._from = { view: this._view, focus: this._focus }; return this._show("settings", `raeume/${id}/${b.dataset.v || "geraete"}`);      // danach zurueck in den Raum
      case "settings": this._wiz = null; this._undo = []; this._from = null; return this._show("settings", "");
      case "roomcover": { const ids = lights(this._m.rooms.find((r) => r.area_id === id).loud("cover")); return ids.length && this._call("cover", b.dataset.v, ids); }
      case "back": return this._back();
      case "goto": {                   // Raumleiste: hineinfahren, von Raum zu Raum nur ueberblenden
        if (this._phone) return this._view?.id !== id && this._show("room", id);
        if (this._focus === id) return; if (!this._focus) return this._enter(id);
        this._focus = id; this._show("room", id);
        return this._drawn().then(() => this._animate(this.shadowRoot.querySelector(".focus .fpic"), [{ opacity: 0 }, { opacity: 1 }], 200));
      }
      case "floor": if (this._focus && this._floor === id) return this._leave();      // "Gesamt" oder dieselbe Etage: aus dem Raum heraus
        this._focus = null; this._floor = id; if (this._view?.type === "room") this._view = null; this._queue();
        if (this._phone) { this._tab = "house"; requestAnimationFrame(() => requestAnimationFrame(() => { const m = this.shadowRoot.querySelector(".phone main"); if (m) m.scrollTop = 0; })); }
        return;
      case "tab": if (id === "house" && this._tab === id) this._floor = HOUSE;      // noch einmal auf Haus: zurueck zum ganzen Haus
        this._tab = id; this._view = null; return this._queue();
      case "menu": return this.dispatchEvent(new CustomEvent("hass-toggle-menu", { bubbles: true, composed: true }));
      // Detail-Dialog von HA (Farbe, Verlauf, alle Funktionen); gesperrte Geraete nicht
      case "more": if (this._cfg.locked_entities.includes(e)) return this._say(tr("Dieses Gerät ist in Easy-Home-Panel gesperrt"));
        if (e.startsWith("media_player.")) return MP.open(this, e);
        if (DV.can(e)) return DV.open(this, e);      // Lampen und Steckdosen: eigenes Fenster
        return this.dispatchEvent(new CustomEvent("hass-more-info", { bubbles: true, composed: true, detail: { entityId: e } }));
      case "toggle": return this._call("light", on ? "turn_off" : "turn_on", e);
      case "roomlight": {
        const ids = lights(this._m.rooms.find((r) => r.area_id === id).loud("light")), any = ids.some((i) => this._isOn(i));
        return ids.length && this._call("light", any ? "turn_off" : "turn_on", any ? ids.filter((i) => this._isOn(i)) : ids);
      }
      case "lscope": this._lsc = id; return this._queue();
      case "lscset": return DV.openAll(this, id);
      case "lscall": {               // alle Lampen des gewaehlten Bereichs
        const aus = b.dataset.v === "aus", ids = this._lampsOf(id).filter((i) => this._isOn(i) === aus); if (!ids.length) return;
        if (aus) return this._call("light", "turn_off", ids);
        return id === "haus" ? this._ask(ids.length === 1 ? tr("Eine Lampe im Haus einschalten?") : tr("{0} Lampen im Haus einschalten?", ids.length), tr("Einschalten"), () => this._call("light", "turn_on", ids)) : this._call("light", "turn_on", ids);
      }
      case "allcover": {
        const ids = lights([...new Set(this._m.visible.flatMap((r) => r.loud("cover")))]);
        return this._ask(id === "open_cover" ? tr("Alles öffnen?") : tr("Alles schließen?"), id === "open_cover" ? tr("Öffnen") : tr("Schließen"), () => this._call("cover", id, ids));
      }
      // Ausschalten einer Steckdose immer mit Rueckfrage (Tablet, Netzwerk, Geraete!)
      case "switch": if (this._fixed(e)) return this._say(tr("Diese Steckdose ist geschützt"));
        return on ? this._ask(tr("{0} wirklich ausschalten?", s.attributes.friendly_name), tr("Ausschalten"), () => this._call("switch", "turn_off", e)) : this._call("switch", "turn_on", e);
      case "scene": this._say(tr("{0} aktiviert", b.textContent.trim())); return this._call("scene", "turn_on", e);
      case "c-open": return this._call("cover", "open_cover", e);
      case "c-stop": return this._call("cover", "stop_cover", e);
      case "c-close": return this._call("cover", "close_cover", e);
      case "t-up": return temp(1);
      case "t-down": return temp(-1);
      case "heat": return this._call("climate", s.state === "off" ? "turn_on" : "turn_off", e);
      case "m-play": return this._call("media_player", "media_play_pause", e);
      case "v-start": return this._call("vacuum", "start", e);
      case "v-pause": return this._call("vacuum", "pause", e);
      case "v-home": return this._call("vacuum", "return_to_base", e);
      case "lock": return this._call("lock", "lock", e);
      case "saver": return this._setSaver(true);
      case "inlist": { const k = b.dataset.k, x = this._cfg[k]; return this._save({ [k]: x.includes(id) ? x.filter((i) => i !== id) : [...x, id] }); }
      case "tick": { const t = this._todos[e]?.find((i) => i.uid === id); return t && this._call("todo", "update_item", e, { item: id, status: t.status === "completed" ? "needs_action" : "completed" }); }
      case "quick": return this._quick(e, id);
      case "cmore": { const k = e + "|" + id; this._cleanOpen = this._cleanOpen === k ? null : k; return this._queue(); }
      case "copt": this._optOf(e, id)[b.dataset.k] = b.dataset.k === "passes" ? Number(b.dataset.v) : b.dataset.v; return this._queue();
      case "carea": { const o = this._optOf(e, id), x = b.dataset.v; o.areas = o.areas.includes(x) ? o.areas.filter((i) => i !== x) : [...o.areas, x]; return this._queue(); }
      case "cstart": { const o = this._optOf(e, id); return this._startClean(e, o.areas, o); }
      case "yes": { const f = this._confirm?.run; this._confirm = null; this._queue(); return f?.(); }
      case "no": this._confirm = null; return this._queue();
    }
  }
  _ask(text, yes, run) { this._confirm = { text, yes, run }; this._queue();
    requestAnimationFrame(() => requestAnimationFrame(() => this.shadowRoot.querySelector('.ask [data-act="no"]')?.focus())); }
  _input(ev) {                       // Regler beim Ziehen nur optisch mitfuehren
    const t = ev.target;
    if (t.dataset.flt) { this._flt = { ...this._flt, [t.dataset.flt]: t.value }; return this._queue(); }   // Suche in Listen
    if (t.type !== "range") return;
    t._hold = Date.now() + 60000; t.style.setProperty("--v", t.value + "%"); this._resetIdle();
  }
  _change(ev) {
    const t = ev.target, { act, e } = t.dataset, v = Number(t.value);
    if (t.type === "file") return SETTINGS.file(this, t);
    if (t.type === "range") {        // erst beim Loslassen senden, dann kurz auf HA warten
      t._hold = Date.now() + 1500; setTimeout(() => this._queue(), 1600);
      if (act === "dim") return v ? this._call("light", "turn_on", e, { brightness_pct: v }) : this._call("light", "turn_off", e);
      if (act === "pos") return this._call("cover", "set_cover_position", e, { position: v });
      if (act === "vol") return this._call("media_player", "volume_set", e, { volume_level: v / 100 });
    }
    this._set(t.dataset, t.value);
    // Zahlenfeld: danach immer den tatsaechlich geltenden Wert zeigen, auch nach einer ungueltigen Eingabe
    if (t.type === "number") { const typed = t.value; requestAnimationFrame(() => requestAnimationFrame(() => { if (t.value === typed) t.value = t.getAttribute("value"); })); }
  }
  // Wert aus einem Dropdown oder einer direkten Auswahl (Tasten, Farbfelder) uebernehmen
  _set(d, value) {
    const { act, id, e } = d, t = { value: String(value) }, v = Number(value);
    if (SETTINGS.change(this, act, d, t.value) || MP.change(this, act, d, t.value)) return;
    if (act === "cfg") return SETTINGS.inBoard(this, () => this._save({ [id]: ["idle_minutes", "quick_passes", "saver_minutes", "columns", "columns_phone", "clean_motion_min", "cam_refresh", "sign_count"].includes(id) ? v : t.value.trim() }));
    if (act === "cscript") {
      const m = { ...this._cfg.clean_scripts }; if (t.value) m[e] = t.value; else delete m[e];
      return this._save({ clean_scripts: m });
    }
  }
}

/* ---------- 7 Gestaltung --------------------------------------------------- */
const CSS = `
/* Volle Bildschirmhoehe: Home Assistant gibt dem Element selbst keine feste Hoehe */
:host{display:block;height:100vh;height:var(--hh,100dvh);--st:max(0px,calc(env(safe-area-inset-top) - var(--off,0px)));overflow:hidden}
*{box-sizing:border-box;min-width:0;-webkit-tap-highlight-color:transparent}
#app{--rain:#2a6fa8;--bg:#f1efe7;--bg2:#e6e3d7;--card:#fffefb;--ink:#16211d;--mut:#5b6761;--line:#dcd8ca;--on:#c9f2e2;--on-ink:#0c5a45;--acc:#0f7a5e;--warnc:#9a4a12;
 --warm:#ffe9bf;--floor:#e5b47e;--deck:#b9836a;--wall-1:#f7f1e3;--wall-2:#ebe2cf;--wall-top:#fffdf6;--glass:#a9d3dd;--blind:#8d958f;--gap:#eef7f8;--heat:#ec7a3c;
 --f-oak-1:#dfc59c;--f-oak-2:#c7aa7e;--f-oak-3:#ae9269;--f-black-1:#2b2d30;--f-black-2:#1c1e20;--f-black-3:#121314;--f-concrete-1:#b9b8b4;--f-concrete-2:#a09f9b;--f-concrete-3:#8a8985;--f-sage-1:#a9b8a0;--f-sage-2:#8e9e85;--f-sage-3:#78886f;--f-navy-1:#3d5673;--f-navy-2:#2e435c;--f-navy-3:#233549;--f-mustard-1:#d6a93c;--f-mustard-2:#b98f2d;--f-mustard-3:#9d7822;--f-wood-1:#c98f58;--f-wood-2:#a8713f;--f-wood-3:#8d5c31;--f-white-1:#fff;--f-white-2:#e4e2da;--f-white-3:#cbc9bf;--f-dark-1:#4a4f55;--f-dark-2:#33383d;--f-dark-3:#24282c;
 --f-soft-1:#e6dccb;--f-soft-2:#cfc3af;--f-soft-3:#b8ab95;--f-rust-1:#c46a45;--f-rust-2:#a45332;--f-rust-3:#884327;--f-blue-1:#8cc3d2;--f-blue-2:#64a0b1;--f-blue-3:#4c8596;
 --f-plant-1:#6da36b;--f-plant-2:#4f8550;--f-plant-3:#3d6c40;--f-panel-1:#25406b;--f-panel-2:#cfd3d6;--f-panel-3:#aab0b5;--f-brown-1:#6b564a;--f-brown-2:#54423a;--f-brown-3:#43342d;--f-sun-1:#f0bf4a;--f-sun-2:#dba734;--f-sun-3:#c39226;--f-screen-1:#d8d2c699;--f-screen-2:#cbc4b699;--f-screen-3:#bfb8aa99;--f-grey-1:#9a9d9e;--f-grey-2:#7c8082;--f-grey-3:#66696b;
 --f-stone-1:#e9e1d2;--f-stone-2:#d6ccb9;--f-stone-3:#c2b7a2;--f-mirror-1:#cfe0e6;--f-mirror-2:#b4cbd4;--f-mirror-3:#a3bdc8;--f-glass-1:#dfece9;--f-glass-2:#c9dcd8;--f-glass-3:#b8cfca;
 --fl-holz:var(--floor);--fl-hell:#eed5ae;--fl-eiche:#988b7c;--fl-sand:#ddd2c1;--fl-dunkel:#9a6b45;--fl-fliese:#e0e4e1;--fl-anthrazit:#7a8085;--fl-teppich:#b9c6cb;--fl-deck:var(--deck);--fl-rasen:#a3c48a;--fl-gruendach:#9c6549;--fl-kies:#cdc6b6;--f-pv-1:#1b2233;--f-zinc-1:#a9b1b6;--f-zinc-2:#8b949a;--f-zinc-3:#757e85;
 --roof:#b4b9ba;--wl-creme:var(--wall-1);--wl-weiss:#eeede7;--wl-grau:#dcdcd6;--wl-salbei:#cfddc8;--wl-himmel:#cfe1ea;--wl-rose:#f1d8ce;--wl-ocker:#f1dcae;
 --sh:0 1px 2px #2b26121a,0 8px 24px #2b261214;height:100%;background:radial-gradient(120% 90% at 40% 30%,var(--bg),var(--bg2));color:var(--ink);
 font:16px/1.35 Inter,Roboto,system-ui,-apple-system,"Segoe UI",sans-serif;--mdc-icon-size:22px;--ha-icon-size:22px;position:relative}
#app.dark{--rain:#8cc4f0;--bg:#1d2522;--bg2:#121816;--card:#27312d;--ink:#eef3ef;--mut:#a5b3ac;--line:#3b4742;--on:#1e5546;--on-ink:#bff3e0;--acc:#5fd3ae;--warnc:#f3b27a;--warm:#4d4128;
 --floor:#8a6643;--deck:#6c4a3b;--wall-1:#4b5550;--wall-2:#3e4843;--wall-top:#e2ded2;--glass:#34506a;--blind:#69726d;--gap:#0f1c28;
 --f-oak-1:#a89170;--f-oak-2:#8d785b;--f-oak-3:#75634a;--f-black-1:#232527;--f-black-2:#17181a;--f-black-3:#0e0f10;--f-concrete-1:#8b8a87;--f-concrete-2:#757471;--f-concrete-3:#62615f;--f-sage-1:#7d8a76;--f-sage-2:#687461;--f-sage-3:#56614f;--f-navy-1:#2f435b;--f-navy-2:#243447;--f-navy-3:#1b2837;--f-mustard-1:#a4812f;--f-mustard-2:#8b6c24;--f-mustard-3:#74591c;--f-white-1:#e0e2dd;--f-white-2:#c4c7c1;--f-white-3:#a2a6a0;--f-soft-1:#a79c8a;--f-soft-2:#8b8171;--f-soft-3:#72695b;--f-wood-1:#96683e;--f-wood-2:#7a522e;--f-wood-3:#624022;--f-brown-1:#5d4b41;--f-brown-2:#493a33;--f-brown-3:#3a2d27;--f-sun-1:#c79a35;--f-sun-2:#ad8428;--f-sun-3:#94701f;--f-screen-1:#a39d9180;--f-screen-2:#948e8280;--f-screen-3:#867f7480;--f-grey-1:#7d8182;--f-grey-2:#646869;--f-grey-3:#525556;--f-stone-1:#aba392;--f-stone-2:#928a79;--f-stone-3:#7d7566;--f-mirror-1:#7d98a5;--f-mirror-2:#66818e;--f-mirror-3:#58727e;--f-glass-1:#a3b8b4;--f-glass-2:#889f9b;--f-glass-3:#758b87;--fl-hell:#bd9a6c;--fl-eiche:#665c50;--fl-sand:#a19683;--fl-dunkel:#5e402a;--fl-fliese:#adb2af;--fl-anthrazit:#4b5156;--fl-teppich:#84949c;--fl-rasen:#6d8f5d;
 --roof:#6c7376;--fl-gruendach:#6e4837;--fl-kies:#8e897c;--f-zinc-1:#7f888e;--f-zinc-2:#687177;--f-zinc-3:#565e64;--wl-creme:#bdb29a;--wl-weiss:#c2c2bc;--wl-grau:#8c8e8a;--wl-salbei:#8fa587;--wl-himmel:#85a5b9;--wl-rose:#bd978c;--wl-ocker:#bda267;--sh:0 1px 2px #0005,0 8px 24px #0004}
button,select,input{font:inherit;color:inherit}button{background:none;border:0;padding:0;cursor:pointer;text-align:start;touch-action:manipulation}
button:disabled{opacity:.35;cursor:default}:focus-visible{outline:3px solid var(--acc);outline-offset:2px}
h1,h2,h3,p,ul{margin:0;padding:0}ul{list-style:none}ha-icon{display:inline-flex;flex:none;width:22px;height:22px}small{font-size:14px;color:var(--mut);display:block}
/* Kopf */
.head{display:flex;align-items:center;gap:14px;flex-wrap:wrap}.ti{flex:1 1 220px}h1{font-size:36px;line-height:1.05;letter-spacing:-.03em;font-weight:750}
.ti p{color:var(--mut);display:flex;gap:10px;margin-top:4px}time{color:var(--ink);font-weight:600;font-variant-numeric:tabular-nums}
.chips{display:flex;gap:8px;flex-wrap:wrap;align-items:center}.chip{display:inline-flex;align-items:center;gap:8px;min-height:44px;padding:0 16px;border-radius:22px;background:var(--card);box-shadow:var(--sh);font-weight:600}
.por{position:relative;width:48px;height:48px;flex:none;border-radius:50%;--pc:var(--line)}.por.home{--pc:var(--acc)}.por.away{--pc:#e3a62c}.por span{display:grid;place-items:center;width:100%;height:100%;border-radius:50%;overflow:hidden;border:2px solid var(--card);background:var(--card);box-shadow:0 0 0 3px var(--pc),var(--sh);font-weight:700}.por img{width:100%;height:100%;object-fit:cover}.por.none img,.por.away img{filter:saturate(.45)}
.por i{position:absolute;right:-5px;bottom:-4px;display:grid;place-items:center;width:20px;height:20px;border-radius:50%;background:var(--pc);color:var(--card);border:2px solid var(--card);--mdc-icon-size:13px;--ha-icon-size:13px}.por i ha-icon{width:13px;height:13px}.por.away i{color:#2b1d00}.por.none i{color:var(--ink)}.por.sel span{box-shadow:0 0 0 3px var(--pc),0 0 0 6px var(--ink)}.chips>.por{margin:0 5px}
.chip.on{background:var(--on);color:var(--on-ink)}.chip:active,.card:active{transform:scale(.98)}
.rb{display:inline-grid;place-items:center;width:44px;height:44px;border-radius:50%;background:var(--card);box-shadow:var(--sh);flex:none}
/* Tablet */
/* Kopf, Etagen und Zeitraum ueber die ganze Breite, darunter beginnen Inhalt und rechte Spalte auf einer Linie */
.tablet{display:grid;grid-template:auto minmax(0,1fr)/minmax(0,1fr) var(--side,372px)}.top{grid-column:1/-1;display:flex;flex-direction:column;gap:14px;padding:22px 22px 14px 26px;position:relative;z-index:2}.tablet main{display:flex;flex-direction:column;gap:14px;padding:0 8px 18px 26px;height:100%;min-height:0}
.tablet aside{height:100%;min-height:0;padding:0 22px 18px 14px}
.floors{display:flex;gap:6px}.floors button{min-height:44px;padding:0 20px;border-radius:22px;font-weight:650;color:var(--mut);display:inline-flex;align-items:center;gap:8px}
.floors .on{background:var(--ink);color:var(--bg)}.dot{width:8px;height:8px;border-radius:50%;background:#f2b544}
.grid{display:grid;gap:14px;grid-template-columns:repeat(4,minmax(0,1fr))}
.tablet .grid{flex:1;min-height:0;overflow-y:auto;align-content:start;padding:0 4px 8px}
.tile{position:relative;border-radius:24px;transition:background .4s}.tile .open{display:flex;flex-direction:column;width:100%;height:100%;padding:10px 14px 12px;border-radius:24px;background:var(--card);box-shadow:var(--sh);transition:background .4s}
.tile.lit .open{background:var(--warm)}.tile.sel .open{box-shadow:0 0 0 3px var(--acc),var(--sh)}
svg{display:block;width:100%;overflow:visible}.tile svg{flex:1 1 0;min-height:96px}.wire{fill:none;stroke:var(--f-dark-1);stroke-width:1}.halo{pointer-events:none}.rail{fill:none;stroke:var(--f-dark-1);stroke-width:1.5;stroke-linecap:round;stroke-linejoin:round}.tablet .head,.floors{position:relative;z-index:2}.well{fill:none;stroke:#0000004d;stroke-width:1}.focus{flex:1;min-height:0;display:flex;flex-direction:column;gap:8px}.rlist{overflow-x:auto;scrollbar-width:none}.rlist button{flex:none;padding:0 16px}.rlist .on{background:var(--card);color:var(--ink);box-shadow:var(--sh)}.clean>.pair{display:flex}.clean>.pair .wide{flex:1 1 auto;width:auto;padding:0 12px;font-size:15px;white-space:nowrap}.top>.rlist{margin:-6px -8px -8px;padding:4px 8px 8px}.rlist .on{box-shadow:0 1px 3px #2b26121f}.fpic{flex:1;min-height:0}.fpic svg{width:100%;height:100%}.tablet main:not(.spage){overflow:hidden}.hr,.tile .open{touch-action:manipulation}.slat{fill:none;stroke:#0000004d;stroke-width:.8}.speck{fill:none;stroke-linecap:round}.dark .speck{opacity:.55}.grain{fill:none;stroke:#3a2a1a;stroke-opacity:.28;stroke-width:.6;stroke-linecap:round}.lam{stroke:#0000003d;stroke-width:.6;stroke-linejoin:round}.bdg{pointer-events:none}.bdg rect{fill:var(--card);stroke:var(--line);stroke-width:.6}.bdg text{fill:var(--ink);font-weight:700;text-anchor:middle}.bdg.run rect{fill:var(--acc)}.bdg.run text{fill:var(--card)}.bdg.done rect{fill:var(--on)}.bdg.done text{fill:var(--on-ink)}.bdg.bad rect{fill:#b3402a}.bdg.bad text{fill:#fff}.mach span{white-space:normal;line-height:1.2}.row.mr .who{grid-column:1/-1}.row.mr small{white-space:normal}.mach{display:flex!important;align-items:center;gap:5px;color:var(--ink);font-weight:600;--mdc-icon-size:17px}.mach ha-icon{flex:none}.mbar{grid-column:1/-1;height:8px;border-radius:4px;background:var(--bg2);overflow:hidden}.mbar i{display:block;height:100%;background:var(--acc)}.radl{stroke:#0000002e;stroke-width:.5;stroke-linejoin:round}.rib{fill:none;stroke:#00000038;stroke-width:.8}.beam{fill:none;stroke-width:9;opacity:.35;stroke-linecap:round;pointer-events:none}.plank{stroke:#0000001c;stroke-width:.6;fill:none}.frame{stroke:var(--wall-top);stroke-width:1.5}.leafl{stroke:#00000040;stroke-width:.7;stroke-linejoin:round}.cord{stroke:var(--mut);stroke-width:1}.shade{stroke:#0002;stroke-width:.5}.glow{pointer-events:none}
.cap{display:flex;justify-content:space-between;align-items:baseline;gap:8px;margin-top:6px}.cap b{font-size:17px;font-weight:680;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.temp{font-weight:650;font-variant-numeric:tabular-nums;flex:none}
.temp small{display:inline;font-size:.8em;font-weight:600}.vals{color:var(--ink)}.wrap .tx small{white-space:normal}.ic img{width:100%;height:100%;border-radius:50%;object-fit:cover}.tile .open{justify-content:flex-end}
.sub{font-size:14px;color:var(--mut);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.tile.lit .sub{color:var(--ink);opacity:.75}
.btns{position:absolute;top:10px;right:10px;display:grid;gap:8px}.lamp{width:44px;height:44px;border-radius:50%;display:grid;place-items:center;background:var(--bg2);color:var(--mut)}.lamp.on{background:#f7c04f;color:#3a2900}
.lamp.run{background:var(--acc);color:var(--card)}.bot{animation:bot 5s ease-in-out infinite alternate}@keyframes bot{to{transform:translate(var(--bx,-26px),var(--by,15px))}}
/* Reinigung */
.clean{display:grid;gap:10px;padding:4px 0 12px}.clean+.clean{border-top:1px solid var(--line);padding-top:14px}.clean .wide{margin:0}.wide.go{background:var(--acc);color:var(--card)}.wide.go:disabled{background:var(--line);color:var(--mut);opacity:1}
.seg{display:flex;flex-wrap:wrap;gap:8px}h4{flex-basis:100%;margin:4px 0 0;font-size:14px;font-weight:600;color:var(--mut)}.opt{min-height:44px;padding:0 15px;border-radius:22px;background:var(--bg2);font-weight:600}.opt.on{background:var(--on);color:var(--on-ink);box-shadow:inset 0 0 0 2px var(--acc)}
.warn{display:flex;gap:8px;align-items:center;font-size:15px;color:var(--warnc)}.now{display:flex;justify-content:space-between;gap:10px}.bar2{height:10px;border-radius:5px;background:var(--bg2);overflow:hidden}.bar2 i{display:block;height:100%;background:var(--acc)}
/* Statuskarten */
.cards{display:grid;gap:12px}.tablet aside .cards{max-height:calc(100% + 28px);overflow-y:auto;margin:0 -16px -10px;padding:0 16px 28px}.card{display:flex;align-items:center;gap:14px;width:100%;padding:14px 16px;border-radius:22px;background:var(--card);box-shadow:var(--sh)}.tx{flex:1;overflow:hidden}.tx b{display:block;font-weight:650;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.tx small{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ic{display:grid;place-items:center;width:42px;height:42px;border-radius:50%;background:var(--bg2);color:var(--mut);flex:none}.on>.ic,.on>.who .ic{background:var(--on);color:var(--on-ink)}
/* Raum, Liste, Einstellungen */
.fsd.side{height:auto;max-height:100%}.fsd .body{padding-top:16px}.fsd .body>section:first-child h3{margin-top:0}.side{height:100%;display:flex;flex-direction:column;background:var(--card);border-radius:28px;box-shadow:var(--sh);overflow:hidden}.bar{display:flex;align-items:center;gap:12px;padding:14px 18px 10px 14px}.bar h2{flex:1;font-size:24px;letter-spacing:-.02em;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.bar .temp{font-size:20px}.bar .rb{background:var(--bg2);box-shadow:none}
.body{flex:1;min-height:0;overflow-y:auto;overscroll-behavior:contain;padding:0 18px 24px}.hero{border-radius:20px;padding:12px;background:var(--bg2)}.hero svg{height:170px}.hero.lit{background:var(--warm)}
h3{font-size:16px;font-weight:680;margin:20px 0 6px;display:flex;justify-content:space-between;align-items:center;min-height:28px}.link{color:var(--acc);font-weight:650;min-height:44px;margin:-8px 0;padding:0 4px}
.row{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:4px 10px;padding:10px 0;border-top:1px solid var(--line)}.row:first-child{border:0}.who{display:flex;align-items:center;gap:12px;min-height:44px;width:100%}.ctl{display:flex;align-items:center;gap:6px}.row .rb{background:var(--bg2);box-shadow:none}.dead{opacity:.55}
.form .mtr,.mtr{display:inline-flex;flex:none;padding:0;border:0;width:auto;align-items:center;gap:4px;font-weight:600}.sr .mtr input[type]{width:62px;padding:0 4px;min-height:44px;text-align:center;border:1px solid var(--line);border-radius:12px;background:var(--bg);font-weight:600;font-variant-numeric:tabular-nums;appearance:textfield;-moz-appearance:textfield}.mtr input::-webkit-inner-spin-button{display:none}
.row b.set,b.set{min-width:48px;text-align:center;font-variant-numeric:tabular-nums}
.sw{width:56px;height:44px;display:grid;align-items:center;position:relative}.sw::before{content:"";height:32px;border-radius:16px;background:var(--line);transition:background .2s}.sw i{position:absolute;left:3px;width:26px;height:26px;border-radius:50%;background:#fff;box-shadow:0 1px 3px #0005;transition:transform .2s}.sw.on::before{background:var(--acc)}.sw.on i{transform:translateX(24px)}
input[type=range]{grid-column:1/-1;appearance:none;-webkit-appearance:none;width:100%;height:44px;margin:0;background:none;touch-action:pan-y;cursor:pointer}
input[type=range]::-webkit-slider-runnable-track{height:14px;border-radius:7px;background:linear-gradient(90deg,var(--acc) var(--v),var(--bg2) var(--v))}input[type=range]::-moz-range-track{height:14px;border-radius:7px;background:linear-gradient(90deg,var(--acc) var(--v),var(--bg2) var(--v))}
input[type=range]::-webkit-slider-thumb{-webkit-appearance:none;width:28px;height:28px;margin-top:-7px;border-radius:50%;background:#fff;box-shadow:0 1px 5px #0006}input[type=range]::-moz-range-thumb{border:0;width:28px;height:28px;border-radius:50%;background:#fff;box-shadow:0 1px 5px #0006}
.scg{font-size:14px;font-weight:600;color:var(--mut);margin:10px 0 2px}.scenes{display:flex;flex-wrap:wrap;gap:8px;padding:4px 0 8px}.scenes .chip{background:var(--bg2);box-shadow:none;padding:0 16px;max-width:100%}.side .row .tx b{white-space:normal;overflow-wrap:break-word;hyphens:auto}
.wide{min-height:48px;border-radius:24px;padding:0 18px;background:var(--bg2);font-weight:650;text-align:center;width:100%;margin-bottom:6px}.pair{display:flex;gap:10px}.lsw{display:flex;align-items:center;gap:10px;flex:none}h3 .lsw{margin:-6px 0}.lsw .rb{background:var(--bg2);box-shadow:none;--mdc-icon-size:22px;--ha-icon-size:22px}.lst{display:flex;align-items:center;gap:8px;min-height:44px;color:var(--mut);font-weight:600;font-size:15px;--mdc-icon-size:20px;--ha-icon-size:20px}.lsc{margin:4px 0 12px;gap:6px}.yes{background:#b3402a;color:#fff}.hint{color:var(--mut);font-size:15px;margin:14px 0}
.form label,.ents label{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:6px 0}.form label>span,.ents label>span{flex:1;overflow-wrap:anywhere}.ents select{width:138px}.form input,select{min-height:44px;border-radius:12px;border:1px solid var(--line);background:var(--bg);padding:0 10px;width:172px}select{appearance:none;-webkit-appearance:none;padding-inline-end:34px!important;text-overflow:ellipsis;background-image:linear-gradient(45deg,transparent 50%,currentColor 50%),linear-gradient(-45deg,transparent 50%,currentColor 50%)!important;background-size:7px 7px!important;background-position:right 18px center,right 12px center!important;background-repeat:no-repeat!important}select option{background:var(--card);color:var(--ink)}.ents{grid-column:1/-1;padding-inline-start:12px;border-inline-start:2px solid var(--line)}
/* Rueckfrage und Hinweis */
.ask{display:none;position:absolute;inset:0;background:#0007;z-index:5;place-items:center;padding:20px}.ask.on{display:grid}.ask>div{background:var(--card);border-radius:28px;padding:24px;width:min(420px,100%)}.ask p{font-size:19px;font-weight:650;margin-bottom:18px}
.toast{position:absolute;left:50%;bottom:calc(96px + env(safe-area-inset-bottom));transform:translate(-50%,20px);opacity:0;pointer-events:none;background:var(--ink);color:var(--bg);padding:12px 20px;border-radius:24px;transition:.25s;z-index:6;max-width:90%}.toast.on{opacity:1;transform:translate(-50%,0)}
/* Termine und Listen */
.ev{grid-template-columns:76px minmax(0,1fr)}.ev time{font-size:15px}.ev .tx small{white-space:normal}.add{display:flex;gap:10px;margin:4px 0 8px}.add input{flex:1;min-height:48px;border-radius:24px;border:1px solid var(--line);background:var(--bg);padding:0 18px}.add .rb{width:48px;height:48px;background:var(--acc);color:var(--card);box-shadow:none}
.box{width:28px;height:28px;border-radius:9px;border:2px solid var(--mut);display:grid;place-items:center;flex:none}.chk.done .box{background:var(--acc);border-color:var(--acc);color:var(--card)}.chk.done b{text-decoration:line-through;color:var(--mut);font-weight:500}.chk .tx b{white-space:normal}
.sq{width:44px;height:44px;border-radius:50%;box-shadow:inset 0 0 0 1px #8886;flex:none}.sq.ti{background-image:linear-gradient(#0003 1.5px,transparent 1.5px),linear-gradient(90deg,#0003 1.5px,transparent 1.5px)!important;background-size:12px 12px!important}.sq.pl{background-image:repeating-linear-gradient(60deg,transparent 0 9px,#0003 9px 10.5px)!important}.sq.sy{display:grid;place-items:center;color:var(--ink)}.sq.on{outline:3px solid var(--acc);outline-offset:2px}input.sq{width:44px;padding:0;border:0;overflow:hidden;background:conic-gradient(#d43,#db3,#4b5,#3ac,#54c,#c4a,#d43)}input.sq::-webkit-color-swatch-wrapper{padding:12px}input.sq::-webkit-color-swatch{border:2px solid #fff;border-radius:50%}
/* Bildschirmschoner */
#saver{display:none;position:fixed;inset:0;width:100vw;height:100vh;height:100dvh;max-width:none;max-height:none;margin:0;padding:0;border:0;z-index:99;overflow:hidden;font:20px/1.35 Inter,Roboto,system-ui,-apple-system,sans-serif}#saver.on{display:block}
.sv{height:100%;color:#fffdf6;cursor:none;--s:#fffdf6b8;--mdc-icon-size:56px;--ha-icon-size:56px}.sv.light{color:#14201c;--s:#14201cb0}.mv{height:100%;display:grid;align-items:center;justify-items:center;padding:5vh 6vw;transition:transform 3s}
.sv.duo .mv{grid-template-columns:minmax(0,1.25fr) minmax(0,1fr);gap:5vw;justify-items:start}.sv.duo .info{align-self:end}.clock{display:block;font-size:min(23vw,42vh);line-height:.9;font-weight:650;letter-spacing:-.055em;margin-left:-.045em;font-variant-numeric:tabular-nums;color:inherit}.sv.duo .clock{font-size:min(17.5vw,34vh)}
.date{font-size:clamp(24px,3vw,42px);font-weight:550;margin-top:3vh}.wx{display:flex;align-items:center;gap:16px;margin-top:3vh;font-size:20px;line-height:1.3}.wx ha-icon{width:56px;height:56px}.wx b{font-size:clamp(32px,4vw,54px);font-weight:600;font-variant-numeric:tabular-nums}.wx span,#saver section p{color:var(--s)}
.info{display:grid;gap:5vh;width:100%}#saver h2{font-size:clamp(22px,2.1vw,30px);font-weight:650;margin-bottom:1.2vh}#saver li{display:flex;gap:16px;padding:5px 0}#saver li span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}#saver li time{flex:0 0 5.4em;font-weight:500;color:var(--s);font-variant-numeric:tabular-nums}#saver .day{font-size:17px;font-weight:600;padding-top:10px}#saver .two{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));column-gap:24px}
@media(orientation:portrait){.sv.duo .mv{grid-template-columns:minmax(0,1fr);align-content:space-evenly}.sv.duo .clock{font-size:min(28vw,24vh)}}
/* iPhone */
.phone{display:flex;flex-direction:column}.phone main{flex:1;min-height:0;overflow-y:auto;padding:calc(10px + var(--st)) 16px 24px}.phone h1{font-size:22px;line-height:1.15}.phone .ti p span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.phead{display:flex;flex-wrap:wrap;align-items:center;gap:12px 8px;margin-bottom:14px}.phead .ti{flex:1 1 0;min-width:0}.phead h1{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.phead .ti p{display:flex;gap:6px;font-size:13.5px;white-space:nowrap}.phead time{margin:0}.phead .chips{flex:none}.phead .rb{width:40px;height:44px;margin-left:-6px;background:none;box-shadow:none}.phead .chip{padding:0 12px;gap:6px}.phead .por{margin:0 2px}.phead .pvc.more{min-height:42px}
.pfl{position:sticky;top:calc(-10px - var(--st));z-index:3;margin:0 -16px 8px;padding:calc(4px + var(--st)) 16px 4px;margin-top:calc(-6px - var(--st));overflow-x:auto;scrollbar-width:none;-webkit-backdrop-filter:blur(14px);backdrop-filter:blur(14px)}.pfl button{flex:1 0 auto;justify-content:center;padding:0 14px;background:var(--card);box-shadow:0 1px 3px #2b26121f}.pfl .on{background:var(--ink)}
.rlines{list-style:none;margin:12px 0 0;padding:0;background:var(--card);border-radius:24px;box-shadow:var(--sh);overflow:hidden}.rline{display:flex;align-items:center;gap:8px;padding:6px 12px 6px 16px;border-top:1px solid var(--line)}.rline:first-child{border:0}.rline.lit{background:var(--warm)}.rline>.tx{min-height:48px;text-align:left}.rline .lamp{width:42px;height:42px;flex:none}
.phone .side>.rlist{padding:2px 14px 10px}.phone .side>.rlist .on{background:var(--ink);color:var(--bg);box-shadow:none}.phone .side>.rlist button{padding:0 14px}
.phone .grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}.phone .tile{background:var(--card);box-shadow:var(--sh);display:flex;flex-direction:column}.phone .tile.lit{background:var(--warm)}.phone .tile .open{padding:8px 12px 10px;background:none;box-shadow:none;height:auto;flex:1}.phone .tile .btns{position:static;display:flex;gap:8px;padding:0 10px 10px}.phone .tile .btns:not(:has(button)){display:none}.phone .tile .lamp{flex:1;width:auto;height:38px;border-radius:19px}.phone .tile svg{flex:none;height:112px;margin-top:22px}.phone .tile .temp{position:absolute;top:18px;left:16px;font-size:18px}.fl{font-size:20px;margin:22px 0 10px;letter-spacing:-.01em}
.tabs{display:flex;padding:6px 10px max(6px,calc(env(safe-area-inset-bottom) - 14px));background:var(--card);border-top:1px solid var(--line)}.tabs button{flex:1;display:grid;justify-items:center;gap:2px;padding:6px 0;font-size:13px;font-weight:600;color:var(--mut);min-height:50px}.tabs .on{color:var(--acc)}
.sheet{position:absolute;inset:0;z-index:4;transform:translateY(100%);visibility:hidden;transition:transform .28s cubic-bezier(.2,.8,.2,1),visibility .28s}.sheet.on{transform:none;visibility:visible}.sheet .side{border-radius:0;padding-top:var(--st)}.sheet .body{padding-bottom:calc(24px + env(safe-area-inset-bottom))}
@media(prefers-reduced-motion:reduce){*{transition:none!important;animation:none!important}}
`;

// Beide Ansichten laden dieselbe Datei; doppelte Anmeldung vermeiden.
if (!customElements.get("home-panel-app")) customElements.define("home-panel-app", HomePanelApp);
