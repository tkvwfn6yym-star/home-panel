/* ============================================================================
 * Home-Panel - Oberflaeche (Tablet und iPhone)
 * Reines JavaScript ohne Build-Schritt. Home Assistant uebergibt laufend:
 *   hass  = Zustaende, Bereiche, Etagen, Geraete      panel = Layout der Ansicht
 * Aufbau: 1 Hilfen  2 Datenmodell  3 Raumbild  4 Bausteine  5 Ansichten
 *         6 Bedienung  7 Gestaltung (CSS)
 * ========================================================================== */

/* ---------- 1 Hilfen ------------------------------------------------------ */
// Namen aus HA immer maskieren, damit sie nie als HTML ausgefuehrt werden.
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const ico = (name) => `<ha-icon icon="${esc(name)}"></ha-icon>`;
const domainOf = (id) => id.split(".")[0];
const num = (v, d = 1) => Number(v).toLocaleString("de-DE", { maximumFractionDigits: d });
const DEAD = ["unavailable", "unknown"];

const DEFAULTS = { title: "Zuhause", theme: "auto", weather: "", idle_minutes: 2,
  area_order: [], hidden_areas: [], hidden_entities: [], locked_entities: [],
  calendars: [], todo_lists: [], saver_minutes: 5, saver_color: "#16302b", saver_show: ["clock", "date", "weather", "events", "todo"],
  clean_tiles: true, quick_fan: "max_plus", quick_passes: 1, clean_scripts: {}, clean: {} };

// Diese Geraetearten werden angezeigt (Reihenfolge = Reihenfolge im Raum).
const KINDS = {
  light: "Licht", cover: "Beschattung", climate: "Heizung", scene: "Szenen",
  media_player: "Medien", vacuum: "Saugroboter", lock: "Schloss",
  binary_sensor: "Fenster und Türen", switch: "Schalter und Steckdosen",
};
const OPENINGS = ["door", "window", "opening", "garage_door"];
const STATE_DE = { docked: "In der Station", cleaning: "Reinigt", returning: "Fährt zurück",
  paused: "Pausiert", idle: "Bereit", error: "Fehler", locked: "Abgeschlossen",
  unlocked: "Aufgeschlossen", locking: "Schließt ab", unlocking: "Schließt auf", playing: "Läuft" };

const WEATHER = {                    // Zustand aus HA -> [Symbol, Text]
  "sunny": ["mdi:weather-sunny", "Sonnig"], "clear-night": ["mdi:weather-night", "Klar"], "partlycloudy": ["mdi:weather-partly-cloudy", "Teils bewölkt"],
  "cloudy": ["mdi:weather-cloudy", "Bewölkt"], "rainy": ["mdi:weather-rainy", "Regen"], "pouring": ["mdi:weather-pouring", "Starker Regen"],
  "snowy": ["mdi:weather-snowy", "Schnee"], "snowy-rainy": ["mdi:weather-snowy-rainy", "Schneeregen"], "fog": ["mdi:weather-fog", "Nebel"],
  "windy": ["mdi:weather-windy", "Windig"], "windy-variant": ["mdi:weather-windy-variant", "Windig, bewölkt"], "hail": ["mdi:weather-hail", "Hagel"],
  "lightning": ["mdi:weather-lightning", "Gewitter"], "lightning-rainy": ["mdi:weather-lightning-rainy", "Gewitter mit Regen"], "exceptional": ["mdi:alert-outline", "Unwetter"],
};
const SAVER_PARTS = { clock: "Uhrzeit", date: "Datum", weather: "Wetter", events: "Termine", todo: "Einkaufsliste" };
const SAVER_COLORS = { "#16302b": "Tanne", "#14233f": "Nachtblau", "#3a1730": "Beere", "#7a2e1d": "Ziegel", "#d9a441": "Honig", "#cfe3df": "Eukalyptus", "#efe8da": "Leinen", "#000000": "Schwarz" };
const HM = (d) => d.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" });
const dayStart = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
// Ganztaegige Termine kommen als "2026-12-29" und meinen den Tag vor Ort (nicht UTC)
const parseWhen = (v) => { const s = typeof v === "string" ? v : v?.dateTime || v?.date || ""; const all = s.length === 10; return { all, at: new Date(all ? s + "T00:00:00" : s) }; };
// Helle oder dunkle Schrift, je nachdem was auf der Farbe besser lesbar ist
const isLight = (hex) => { const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * c[0] + .7152 * c[1] + .0722 * c[2] > .26; };

// Einstellungen der Saugroboter (Werte von HA -> deutsche Bezeichnung)
const CLEAN_DE = {
  mode: { vacuum: "Saugen", vac_and_mop: "Saugen und wischen", mop: "Wischen", custom: "Wie in der App", smart_mode: "Smart" },
  fan: { quiet: "Leise", balanced: "Ausgewogen", turbo: "Turbo", max: "Max", max_plus: "Max+" },
  water: { mild: "Leicht", standard: "Standard", intense: "Intensiv", extreme: "Extrem" },
  route: { fast: "Schnell", standard: "Standard", deep: "Gründlich", deep_plus: "Sehr gründlich" },
};
const CLEAN_TITLE = { fan: "Saugstufe", water: "Wassermenge", route: "Wischroute" };
// Diese Werte setzt der Modus selbst, sie sind einzeln nicht sinnvoll waehlbar
const CLEAN_SKIP = ["off", "custom", "smart_mode"];
const DOCK_DE = { water_empty: "Frischwasser leer", waste_water_tank_full: "Schmutzwasser voll", duct_blockage: "Absaugkanal verstopft",
  no_dustbin: "Staubbehälter fehlt", dirty_tank_latch_open: "Schmutztank nicht verriegelt", cleaning_tank_full_or_blocked: "Reinigungstank voll oder verstopft" };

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

/* ---------- 2 Datenmodell: Etagen > Raeume > Geraete ---------------------- */
function buildModel(hass, cfg) {
  const byArea = {};
  for (const [id, st] of Object.entries(hass.states)) {
    const kind = domainOf(id);
    if (!KINDS[kind]) continue;
    const reg = hass.entities?.[id];
    // Ausgeblendete, Einstellungs- und Diagnose-Entitaeten gehoeren nicht ins Panel
    // (z. B. "Loudness" oder "Auto-Wiedergabe" der Lautsprecher).
    if (!reg || reg.hidden || reg.entity_category) continue;
    if (kind === "binary_sensor" && !OPENINGS.includes(st.attributes.device_class)) continue;
    // Eigener Raum der Entitaet geht vor, sonst gilt der Raum des Geraets.
    const areaId = reg.area_id || hass.devices?.[reg.device_id]?.area_id;
    if (areaId) (byArea[areaId] ??= []).push(id);
  }
  const rank = (id) => { const i = cfg.area_order.indexOf(id); return i < 0 ? 1e6 : i; };
  const shown = (id) => !cfg.hidden_entities.includes(id);
  const rooms = Object.values(hass.areas || {}).map((a, i) => {
    const all = (byArea[a.area_id] || []).sort((x, y) => label(hass, x, a).localeCompare(label(hass, y, a), "de"));
    const of = (k) => all.filter((id) => domainOf(id) === k && shown(id));
    const climate = of("climate");
    // Temperatur: zuerst der in HA beim Bereich hinterlegte Sensor, sonst das Thermostat.
    const sensor = hass.states[a.temperature_entity_id];
    const raw = sensor && !DEAD.includes(sensor.state) ? sensor.state
      : climate.map((id) => hass.states[id].attributes.current_temperature).find((v) => v != null);
    return { ...a, i, all, of, temp: raw == null || isNaN(raw) ? null : Number(raw),
      // Raeume ohne Geraete bleiben weg, ausser ein Saugroboter kann sie reinigen
      empty: !all.some(shown) && raw == null && !Object.values(cfg.clean).some((v) => v.areas.includes(a.area_id)) };
  }).sort((a, b) => rank(a.area_id) - rank(b.area_id) || a.i - b.i);

  const floors = Object.values(hass.floors || {})
    // Erdgeschoss zuerst, Aussenbereich (Ebene 0 oder tiefer) ans Ende
    .sort((a, b) => ((a.level ?? 99) <= 0) - ((b.level ?? 99) <= 0) || (a.level ?? 99) - (b.level ?? 99))
    .map((f) => ({ ...f, rooms: rooms.filter((r) => r.floor_id === f.floor_id && !r.empty &&
      !cfg.hidden_areas.includes(r.area_id)) }));
  // Bereiche ohne Etage (Sammelraum "Default") erscheinen bewusst nirgends.
  const visible = floors.flatMap((f) => f.rooms);
  return { rooms, floors: floors.filter((f) => f.rooms.length), allFloors: floors, visible };
}

// Anzeigename ohne vorangestellten Raumnamen: "Büro Entspannen" -> "Entspannen"
function label(hass, id, area) {
  let n = hass.states[id]?.attributes.friendly_name || id;
  const room = area?.name;
  if (room) {
    if (n.toLowerCase().startsWith(room.toLowerCase() + " ")) n = n.slice(room.length + 1);
    else if (n.toLowerCase().endsWith(" " + room.toLowerCase())) n = n.slice(0, -room.length - 1);
  }
  return n.trim();
}

/* ---------- 3 Raumbild: einfache 3D-Darstellung aus echten Zustaenden ----- */
// Licht, Rollladen und Heizung zeigen den echten Zustand. Die Moebel sind nur
// Symbole und richten sich nach Bereichs-Symbol oder Bereichs-Namen.
const FURN = {                      // [x, y, z, Breite, Tiefe, Hoehe, Farbe]
  bed: [[.4, 2.6, 0, .5, 5, 2.6, "wood"], [.9, 2.6, 0, 6.2, 5, 1.1, "soft"], [1.1, 3, 1.1, 1.5, 1.9, .4, "white"], [1.1, 5.3, 1.1, 1.5, 1.9, .4, "white"]],
  sofa: [[.5, 2, 0, 1, 6, 2.1, "rust"], [1.5, 2, 0, 2, 6, 1.1, "rust"], [5, 3.6, 0, 2, 3, .8, "wood"], [8.6, 3, 0, .7, 4.5, 1, "dark"]],
  desk: [[1, .5, 1.7, 7, 2.6, .3, "wood"], [1.1, .7, 0, .5, 2.2, 1.7, "dark"], [7.4, .7, 0, .5, 2.2, 1.7, "dark"], [2.6, .9, 2, 3.6, .3, 1.5, "dark"], [3.6, 4, 0, 1.8, 1.8, 1.1, "dark"], [3.6, 5.5, 1.1, 1.8, .4, 1.4, "dark"]],
  kids: [[.5, .6, 0, 3, 6, 1.1, "blue"], [.7, .8, 1.1, 2.6, 1.3, .4, "white"], [6, .5, 0, 3.2, 1.5, 2.6, "wood"], [5.5, 5, 0, 1.6, 1.6, .9, "rust"]],
  kitchen: [[.4, .4, 0, 2, 2, 4.2, "white"], [2.4, .4, 0, 6.8, 2, 2, "white"], [2.4, .4, 2, 6.8, 2, .2, "wood"], [3.4, 5, 0, 4.4, 2.2, 1.9, "white"], [3.2, 4.8, 1.9, 4.8, 2.6, .2, "wood"]],
  table: [[2, 5, 0, 1.2, 1.2, 1.1, "dark"], [4.6, 2, 0, 1.2, 1.2, 1.1, "dark"], [4.7, 4.7, 0, 1.2, 1.2, 1.5, "wood"], [2.6, 3.6, 1.5, 5.4, 3.4, .3, "wood"], [8.1, 4.7, 0, 1.2, 1.2, 1.1, "dark"], [4.6, 7.6, 0, 1.2, 1.2, 1.1, "dark"]],
  bath: [[.6, .6, 0, 6.4, 3, 1.4, "white"], [1, 1, 1.4, 5.6, 2.2, .05, "blue"], [.5, 6, 0, 1.8, 2.8, 1.8, "wood"], [.5, 6, 1.8, 1.8, 2.8, .3, "white"]],
  wc: [[.5, 3.6, 0, .8, 2, 2.6, "white"], [1.3, 3.8, 0, 2.2, 1.6, 1.1, "white"], [6, .5, 1.4, 2.4, 1.6, .6, "white"]],
  hall: [[.4, 1.6, 0, 1, 5, 1.2, "wood"], [.4, 1.6, 3.2, .8, 5, .3, "wood"], [3.6, 2.4, 0, 3, 6, .08, "rust"]],
  shelf: [[.5, 1, 0, 1.8, 7.5, .3, "dark"], [.5, 1, 1.6, 1.8, 7.5, .3, "dark"], [.7, 1.6, .3, 1.4, 2, 1.1, "wood"], [.7, 4.8, .3, 1.4, 2.4, .9, "rust"], [.7, 2.4, 1.9, 1.4, 2.6, 1.1, "soft"]],
  rack: [[1, 1, 0, 3, 3, 4.2, "dark"], [4, 1.4, .8, .05, 2.2, .3, "blue"], [4, 1.4, 1.8, .05, 2.2, .3, "blue"]],
  terrace: [[3.6, 3.8, 0, 2.8, 2.6, 1.3, "wood"], [1.4, 4.2, 0, 1.4, 1.6, 1, "soft"], [7.2, 4.2, 0, 1.4, 1.6, 1, "soft"], [1, 1, 0, 1.2, 1.2, 1, "rust"], [.9, .9, 1, 1.4, 1.4, 1.2, "plant"], [7.8, 1, 0, 1.2, 1.2, 1, "rust"], [7.7, .9, 1, 1.4, 1.4, 1.2, "plant"]],
  solar: [[1, 1, .2, 3.6, 3.6, .4, "panel"], [5.2, 1, .2, 3.6, 3.6, .4, "panel"], [1, 5.2, .2, 3.6, 3.6, .4, "panel"], [5.2, 5.2, .2, 3.6, 3.6, .4, "panel"]],
  bikes: [[1.4, 1, 0, .4, 5.4, 1.8, "blue"], [3.6, 1, 0, .4, 5.4, 1.8, "rust"], [6.4, .5, 0, 2.8, 1.4, 2.4, "wood"]],
  door: [[.4, 3.2, 0, .3, 3.2, 4, "wood"], [2.2, 3.2, 0, 2.6, 3.2, .1, "dark"], [.8, 7.4, 0, 1.2, 1.2, .9, "rust"], [.7, 7.3, .9, 1.4, 1.4, 1.2, "plant"]],
  plain: [[3, 3, 0, 3.4, 3.4, .08, "soft"]],
};
const FURN_RULES = [
  [/bed|schlaf/, "bed"], [/sofa|wohn/, "sofa"], [/chair-rolling|desk|b(ü|u)ro|studio|arbeit/, "desk"],
  [/controller|kinder|teddy/, "kids"], [/fridge|stove|k(ü|u)che/, "kitchen"], [/bowl|table|ess/, "table"],
  [/shower|bath|bad/, "bath"], [/paper-roll|toilet|wc/, "wc"], [/solar|pv/, "solar"],
  [/balcony|balkon|terras|garten/, "terrace"], [/garage|schuppen|bike/, "bikes"], [/door|eingang/, "door"],
  [/hanger|flur|diele/, "hall"], [/nas|server|netzwerk|fuse|sicherung/, "rack"], [/cart|tools|abstell|technik|keller/, "shelf"],
];
const OUTSIDE = ["terrace", "solar"];
const furnitureOf = (room) => {
  const test = (s) => FURN_RULES.find(([re]) => re.test((s || "").toLowerCase()))?.[1];
  return test(room.name) || test(room.icon) || "plain";
};

function roomPicture(room, info) {
  const S = 9, P = (x, y, z = 0) => `${((x - y) * .866 * S).toFixed(1)},${((x + y) * .5 * S - z * S).toFixed(1)}`;
  const poly = (pts, c, extra = "") => `<polygon points="${pts.join(" ")}" style="fill:${c}"${extra}/>`;
  const box = ([x, y, z, w, d, h, c]) =>
    poly([P(x, y + d, z), P(x + w, y + d, z), P(x + w, y + d, z + h), P(x, y + d, z + h)], `var(--f-${c}-2)`) +
    poly([P(x + w, y, z), P(x + w, y + d, z), P(x + w, y + d, z + h), P(x + w, y, z + h)], `var(--f-${c}-3)`) +
    poly([P(x, y, z + h), P(x + w, y, z + h), P(x + w, y + d, z + h), P(x, y + d, z + h)], `var(--f-${c}-1)`);
  const kind = furnitureOf(room), out = OUTSIDE.includes(kind), H = 5.2;
  const id = "g" + room.area_id.replace(/\W/g, "_");
  let s = "";
  // Boden mit Kante
  s += poly([P(0, 10), P(10, 10), P(10, 10, -.7), P(0, 10, -.7)], "var(--edge-1)");
  s += poly([P(10, 0), P(10, 10), P(10, 10, -.7), P(10, 0, -.7)], "var(--edge-2)");
  s += poly([P(0, 0), P(10, 0), P(10, 10), P(0, 10)], out ? "var(--deck)" : "var(--floor)");
  for (let i = 1; i < 6; i++) s += `<polyline points="${P(i * 10 / 6, 0)} ${P(i * 10 / 6, 10)}" class="plank"/>`;
  if (!out) {
    s += poly([P(0, 0), P(0, 10), P(0, 10, H), P(0, 0, H)], "var(--wall-1)");
    s += poly([P(0, 0), P(10, 0), P(10, 0, H), P(0, 0, H)], "var(--wall-2)");
    s += poly([P(-.35, -.35, H), P(10, -.35, H), P(10, 0, H), P(0, 0, H), P(0, 10, H), P(-.35, 10, H)], "var(--wall-top)");
  }
  // Fenster nur, wenn es einen Rollladen gibt; der Behang zeigt die echte Position.
  if (info.cover != null && !out) {
    const x1 = 3.4, x2 = 8.2, lo = 2.5, hi = 4.7, b = hi - (hi - lo) * (1 - info.cover / 100);
    s += poly([P(x1, 0, lo), P(x2, 0, lo), P(x2, 0, hi), P(x1, 0, hi)], "var(--glass)", ' class="frame"');
    if (b < hi) s += poly([P(x1, 0, b), P(x2, 0, b), P(x2, 0, hi), P(x1, 0, hi)], "var(--blind)");
  }
  // Heizkoerper nur, wenn es ein Thermostat gibt; orange = heizt gerade.
  if (info.heat != null && !out)
    s += poly([P(0, 8, .6), P(0, 9.6, .6), P(0, 9.6, 2.2), P(0, 8, 2.2)], info.heat ? "var(--heat)" : "var(--f-white-3)");
  if (info.lit) {                    // Lichtschein in der echten Lampenfarbe
    const c = info.color.join(",");
    s = `<defs><radialGradient id="${id}"><stop offset="0" stop-color="rgb(${c})" stop-opacity=".95"/><stop offset=".55" stop-color="rgb(${c})" stop-opacity=".4"/><stop offset="1" stop-color="rgb(${c})" stop-opacity="0"/></radialGradient></defs>` + s +
      `<ellipse cx="0" cy="${out ? 45 : 36}" rx="74" ry="${out ? 40 : 58}" fill="url(#${id})" opacity="${(.35 + .6 * info.level).toFixed(2)}" class="glow"/>`;
  }
  s += [...FURN[kind]].sort((a, b) => (a[0] + a[3] / 2 + a[1] + a[4] / 2 + a[2] * .6) - (b[0] + b[3] / 2 + b[1] + b[4] / 2 + b[2] * .6)).map(box).join("");
  if (info.lamp && !out) {
    const [lx, ly] = P(5.4, 5.4, 6.2).split(",").map(Number);
    s += `<line x1="${lx}" y1="${ly - 13}" x2="${lx}" y2="${ly}" class="cord"/><path d="M${lx - 8} ${ly + 6}q8 -15 16 0z" style="fill:${info.lit ? `rgb(${info.color.join(",")})` : "var(--f-white-2)"}" class="shade"/>`;
  }
  if (info.robot) {                  // Saugroboter faehrt gerade in diesem Raum
    const [rx, ry] = P(7.4, 7.4, .1).split(",").map(Number);
    s += `<g class="bot"><ellipse cx="${rx}" cy="${ry + 3}" rx="15" ry="8" style="fill:var(--f-dark-2)"/><ellipse cx="${rx}" cy="${ry}" rx="15" ry="8" style="fill:var(--f-white-1)"/><ellipse cx="${rx}" cy="${ry - 1}" rx="5" ry="2.6" style="fill:var(--acc)"/></g>`;
  }
  return `<svg viewBox="-86 ${out ? -20 : -54} 172 ${out ? 120 : 154}" aria-hidden="true">${s}</svg>`;
}

/* ---------- Panel ---------------------------------------------------------- */
class HomePanelApp extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this.shadowRoot.innerHTML = `<style>${CSS}</style><div id="app"></div><div id="saver" popover="manual"></div>`;
    this._cfg = { ...DEFAULTS };
    this._view = null;               // null | {type: room|group|settings, id}
    this._opt = {};                  // gewaehlte Reinigung je Roboter
    this._events = {}; this._todos = {}; this._forecast = null; this._feedKey = null; this._feedOff = [];
    this._poke = () => this._resetIdle();
    this._floor = null; this._tab = "rooms"; this._confirm = null; this._toast = "";
    const root = this.shadowRoot;
    root.addEventListener("click", (e) => this._click(e));
    root.addEventListener("change", (e) => this._change(e));
    root.addEventListener("input", (e) => this._input(e));
    root.addEventListener("keydown", (e) => { if (e.key === "Escape") this._back(); });
    root.addEventListener("submit", (e) => { e.preventDefault(); this._addTodo(e.target); });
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

  connectedCallback() {
    this._ro = new ResizeObserver(([e]) => {
      const phone = e.contentRect.width < 700;
      if (phone !== this._small) { this._small = phone; this._queue(); }
    });
    this._ro.observe(this);
    // Uhrzeit: genau zum Minutenwechsel neu zeichnen
    const tick = () => { this._queue(); this._clock = setTimeout(tick, 60050 - (Date.now() % 60000)); };
    tick();
    // Auf das ganze Fenster hoeren, damit auch Dialoge von HA als Bedienung zaehlen
    for (const e of ["pointerdown", "keydown", "wheel"]) window.addEventListener(e, this._poke, { capture: true, passive: true });
    if (this._hass) this._subscribe();
    this._resetIdle();
  }
  disconnectedCallback() {
    this._ro?.disconnect(); clearTimeout(this._clock); clearTimeout(this._idle); clearTimeout(this._saverT);
    for (const e of ["pointerdown", "keydown", "wheel"]) window.removeEventListener(e, this._poke, { capture: true });
    this._setSaver(false); this._closeFeeds(); this._feedKey = null;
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
      (c) => { this._cfg = { ...DEFAULTS, ...c }; this._resetIdle(); this._queue(); },
      { type: "home_panel/config/subscribe" });
    this._unsub.catch(() => this._say("Einstellungen konnten nicht geladen werden"));
  }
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
    if (w && S[w].attributes.supported_features & 1) sub({ type: "weather/subscribe_forecast", entity_id: w, forecast_type: "daily" }, (m) => { this._forecast = m.forecast?.[0]; this._queue(); });
  }
  _closeFeeds() { for (const p of this._feedOff) p.then((u) => u()).catch(() => {}); this._feedOff = []; }
  _weatherId() { const S = this._hass.states; return S[this._cfg.weather] ? this._cfg.weather : Object.keys(S).find((i) => i.startsWith("weather.")); }
  _agenda() {                        // naechste Termine aller gewaehlten Kalender
    const now = new Date(), many = this._cfg.calendars.length > 1;
    return Object.entries(this._events).flatMap(([id, list]) => list.map((e) => {
      const a = parseWhen(e.start), b = parseWhen(e.end);
      return { title: e.summary || "Ohne Titel", place: e.location || "", from: a.at, to: b.at, all: a.all, cal: many ? this._hass.states[id]?.attributes.friendly_name || "" : "" };
    })).filter((e) => e.to > now || +e.from === +e.to && e.from > now).sort((x, y) => x.from - y.from || y.all - x.all);
  }
  _dayName(d) {
    const n = Math.round((dayStart(d) - dayStart(new Date())) / 864e5);
    return n <= 0 ? "Heute" : n === 1 ? "Morgen" : d.toLocaleDateString("de-DE", { weekday: "long", day: "numeric", month: "long" });
  }
  _when(e) { return e.all ? "Ganztägig" : `${HM(e.from)} bis ${HM(e.to)}${dayStart(e.to) > dayStart(e.from) ? ` (${e.to.toLocaleDateString("de-DE", { weekday: "short" })})` : ""}`; }
  _openTodos() { return this._cfg.todo_lists.flatMap((id) => (this._todos[id] || []).filter((t) => t.status !== "completed").map((t) => ({ ...t, list: id }))); }
  async _addTodo(form) {
    const f = form.elements.entry, text = f.value.trim();
    if (!text) return;
    f.value = ""; await this._call("todo", "add_item", form.dataset.e, { item: text });
  }

  /* Bildschirmschoner: liegt in der obersten Ebene ueber allem, auch ueber HA. */
  _setSaver(on) {
    if (!!on === !!this._saver) return;
    this._saver = !!on;
    const el = this.shadowRoot.getElementById("saver");
    el.classList.toggle("on", this._saver);
    try { on ? el.showPopover() : el.hidePopover(); } catch { /* aeltere Browser: normale Ebene genuegt */ }
    if (on) { this._view = null; this._confirm = null; this._floor = null; }
    this._queue();
  }
  _saverView() {
    const c = this._cfg, has = (k) => c.saver_show.includes(k), now = new Date(), S = this._hass.states;
    const w = S[this._weatherId()], f = this._forecast;
    const ev = has("events") && c.calendars.length ? this._agenda().slice(0, 5) : null, td = has("todo") && c.todo_lists.length ? this._openTodos() : null;
    let last = "";
    const events = ev && `<section><h2>Termine</h2>${ev.length ? `<ul>${ev.map((e) => { const d = this._dayName(e.from), head = d !== last ? `<li class="day">${esc(d)}</li>` : ""; last = d; return `${head}<li><time>${e.all ? "Ganztägig" : HM(e.from)}</time><span>${esc(e.title)}</span></li>`; }).join("")}</ul>` : "<p>Nichts geplant in den nächsten 14 Tagen</p>"}</section>`;
    const todos = td && `<section><h2>${esc(c.todo_lists.length === 1 ? S[c.todo_lists[0]]?.attributes.friendly_name || "Liste" : "Listen")}</h2>${td.length ? `<ul class="two">${td.slice(0, 10).map((t) => `<li><span>${esc(t.summary)}</span></li>`).join("")}</ul>${td.length > 10 ? `<p>und ${td.length - 10} weitere</p>` : ""}` : "<p>Alles erledigt</p>"}</section>`;
    const side = [events, todos].filter(Boolean).join("");
    const m = Math.floor(now / 60000);   // langsames Verschieben schont das Display
    return `<div class="sv${side ? " duo" : ""}${isLight(c.saver_color) ? " light" : ""}" data-act="wake" style="background:${esc(c.saver_color)}"><div class="mv" style="transform:translate(${(m % 5 - 2) * 7}px,${(Math.floor(m / 5) % 5 - 2) * 6}px)">
      <div class="big">${has("clock") ? `<time class="clock">${HM(now)}</time>` : ""}
        ${has("date") ? `<p class="date">${now.toLocaleDateString("de-DE", { weekday: "long", day: "numeric", month: "long" })}</p>` : ""}
        ${has("weather") && w && w.attributes.temperature != null ? `<p class="wx">${ico((WEATHER[w.state] || WEATHER.cloudy)[0])}<b>${num(w.attributes.temperature)}°</b><span>${esc((WEATHER[w.state] || ["", ""])[1])}${f?.temperature != null ? `<br>${f.templow != null ? `${num(f.templow, 0)}° bis ` : "bis "}${num(f.temperature, 0)}°` : ""}</span></p>` : ""}</div>
      ${side ? `<div class="info">${side}</div>` : ""}</div></div>`;
  }

  _resetIdle() {                     // Wandtablet: nach Leerlauf zur Uebersicht
    clearTimeout(this._idle); clearTimeout(this._saverT);
    if (this._cfg.saver_minutes > 0 && !this._saver) this._saverT = setTimeout(() => {
      // nur Tablet und PC, und nur wenn ueberhaupt etwas angezeigt werden soll
      if (!this._phone && this._cfg.saver_show.length) this._setSaver(true);
    }, this._cfg.saver_minutes * 60000);
    if (this._cfg.idle_minutes > 0) this._idle = setTimeout(() => {
      if (this._phone) return;
      this._view = null; this._confirm = null; this._floor = null; this._queue();
    }, this._cfg.idle_minutes * 60000);
  }
  get _phone() { return this._panel?.config?.layout === "mobil" || this._small; }
  _dark() {
    if (this._cfg.theme !== "auto") return this._cfg.theme === "dunkel";
    const sun = this._hass.states["sun.sun"];
    return sun ? sun.state === "below_horizon" : !!this._hass.themes?.darkMode;
  }

  _render() {
    const h = this._hass;
    this._feeds();
    const sv = document.createElement("div"); sv.innerHTML = this._saver ? this._saverView() : "";
    const el = this.shadowRoot.getElementById("saver"), a = [...el.childNodes], b = [...sv.childNodes];
    b.forEach((n, i) => (a[i] ? morph(a[i], n) : el.appendChild(n))); a.slice(b.length).forEach((n) => n.remove());
    this._m = buildModel(h, this._cfg);
    // Zusaetzlich beobachten: Temperatursensoren und die Entitaeten der Saugroboter
    this._tempIds = new Set([...this._m.rooms.map((r) => r.temperature_entity_id),
      ...Object.values(this._cfg.clean).flatMap((v) => Object.values(v.entities)), ...Object.values(this._cfg.clean_scripts)].filter(Boolean));
    if (!this._m.floors.some((f) => f.floor_id === this._floor)) this._floor = this._m.floors[0]?.floor_id;
    const next = document.createElement("div");
    next.id = "app";
    next.className = (this._phone ? "phone" : "tablet") + (this._dark() ? " dark" : "");
    next.innerHTML = (this._phone ? this._phoneView() : this._tabletView()) + this._dialog() +
      `<div class="toast${this._toast ? " on" : ""}" role="status">${esc(this._toast)}</div>`;
    morph(this.shadowRoot.getElementById("app"), next);
  }

  /* ---------- 4 Bausteine ---------- */
  _isOn(id) { return this._hass.states[id]?.state === "on"; }
  _dead(id) { return DEAD.includes(this._hass.states[id]?.state) && domainOf(id) !== "scene"; }
  _roomOf(id) { return this._m.rooms.find((r) => r.all.includes(id)); }
  _info(room) {
    const S = this._hass.states, lights = room.of("light"), on = lights.filter((i) => this._isOn(i));
    const lead = S[on.find((i) => S[i].attributes.rgb_color)]?.attributes.rgb_color;
    const covers = room.of("cover").filter((i) => !this._dead(i)).map((i) => this._pos(i));
    const heat = room.of("climate").filter((i) => !this._dead(i));
    return { robot: this._cleaningHere(room.area_id), lamp: lights.some((i) => !this._dead(i)), lit: on.length > 0, on,
      color: lead || [255, 190, 96],
      level: on.length ? Math.max(...on.map((i) => (S[i].attributes.brightness ?? 255) / 255)) : 0,
      cover: covers.length ? covers.reduce((a, b) => a + b, 0) / covers.length : null,
      heat: heat.length ? heat.some((i) => S[i].attributes.hvac_action === "heating") : null };
  }
  _pos(id) { const s = this._hass.states[id]; return s.attributes.current_position ?? (s.state === "closed" ? 0 : 100); }
  _open(id) { const s = this._hass.states[id]; return this._dead(id) ? false : s.state !== "closed"; }

  _tile(r) {
    const n = this._info(r), sub = [];
    const open = r.of("binary_sensor").filter((i) => this._isOn(i)).length;
    if (n.on.length) sub.push(n.on.length === 1 ? "1 Licht an" : `${n.on.length} Lichter an`);
    if (n.cover != null && n.cover < 100) sub.push(n.cover <= 0 ? "Beschattung zu" : `Beschattung ${Math.round(n.cover)} %`);
    if (open) sub.push(`${open} offen`);
    // Ruhezustand ehrlich benennen: Licht aus / nicht erreichbar / nur Geraeteanzahl
    const devs = r.all.filter((i) => domainOf(i) !== "scene" && !this._cfg.hidden_entities.includes(i));
    const bot = this._botFor(r.area_id);
    if (n.robot) sub.unshift("Wird gereinigt");
    if (!sub.length) sub.push(devs.length && devs.every((i) => this._dead(i)) ? "Nicht erreichbar"
      : n.lamp ? "Licht aus" : !devs.length ? "Keine Geräte" : devs.length === 1 ? "1 Gerät" : `${devs.length} Geräte`);
    const sel = this._view?.type === "room" && this._view.id === r.area_id;
    return `<article class="tile${n.lit ? " lit" : ""}${sel ? " sel" : ""}" data-key="t-${esc(r.area_id)}">
      <button class="open" data-act="room" data-id="${esc(r.area_id)}">
        ${roomPicture(r, n)}
        <span class="cap"><b>${esc(r.name)}</b>${r.temp == null ? "" : `<span class="temp">${num(r.temp)}°</span>`}</span>
        <span class="sub">${esc(sub.join(", "))}</span>
      </button>
      ${n.lamp ? `<button class="lamp${n.lit ? " on" : ""}" data-act="roomlight" data-id="${esc(r.area_id)}" aria-pressed="${n.lit}" aria-label="Licht ${esc(r.name)}">${ico(n.lit ? "mdi:lightbulb-on" : "mdi:lightbulb-outline")}</button>` : ""}
      ${bot && this._cfg.clean_tiles && !this._dead(bot) ? `<button class="lamp vac${n.robot ? " run" : ""}${n.lamp ? "" : " solo"}" data-act="quick" data-id="${esc(r.area_id)}" data-e="${esc(bot)}" aria-label="${n.robot ? "Reinigung abbrechen" : `${esc(r.name)} saugen`}">${ico("mdi:robot-vacuum")}</button>` : ""}
    </article>`;
  }

  // Eine Zeile je Geraet; showRoom = Raumname dazu (in den Sammellisten)
  _row(id, showRoom) {
    const s = this._hass.states[id], a = s.attributes, k = domainOf(id), room = this._roomOf(id);
    const name = label(this._hass, id, room), dead = this._dead(id), locked = this._cfg.locked_entities.includes(id);
    const e = esc(id), at = `data-e="${e}"`, off = dead || locked ? " disabled" : "";
    let icon = a.icon, text = "", ctl = "", extra = "", on = false;
    const sw = (act) => `<button class="sw${on ? " on" : ""}" role="switch" aria-checked="${on}" aria-label="${esc(name)}" data-act="${act}" ${at}${off}><i></i></button>`;
    const btn = (act, ic, lab, dis) => `<button class="rb" data-act="${act}" ${at} aria-label="${esc(name)}: ${lab}"${off || (dis ? " disabled" : "")}>${ico(ic)}</button>`;
    const range = (act, v, lab) => `<input type="range" min="0" max="100" value="${v}" style="--v:${v}%" data-act="${act}" ${at} aria-label="${esc(name)}: ${lab}"${off}>`;
    if (k === "light") {
      on = this._isOn(id); icon ||= on ? "mdi:lightbulb-on" : "mdi:lightbulb-outline";
      const dim = (a.supported_color_modes || []).some((m) => m !== "onoff"), v = Math.round((a.brightness ?? 0) / 2.55);
      text = on ? (dim ? `${v} %` : "An") : "Aus"; ctl = sw("toggle");
      if (on && dim) extra = range("dim", v, "Helligkeit");
    } else if (k === "cover") {
      const v = Math.round(this._pos(id)); on = v > 0; icon ||= on ? "mdi:window-shutter-open" : "mdi:window-shutter";
      text = v >= 100 ? "Offen" : v <= 0 ? "Geschlossen" : `${v} % offen`;
      ctl = btn("c-open", "mdi:arrow-up", "öffnen", v >= 100) + btn("c-stop", "mdi:stop", "anhalten") + btn("c-close", "mdi:arrow-down", "schließen", v <= 0);
      if (a.supported_features & 4) extra = range("pos", v, "Position");
    } else if (k === "climate") {
      on = s.state !== "off"; icon ||= "mdi:thermostat";
      const t = a.temperature;
      text = (on ? (a.hvac_action === "heating" ? "Heizt" : "Bereit") : "Aus") + (a.current_temperature != null ? `, aktuell ${num(a.current_temperature)}°` : "");
      ctl = on && t != null ? btn("t-down", "mdi:minus", "kälter") + `<b class="set">${num(t)}°</b>` + btn("t-up", "mdi:plus", "wärmer") : sw("heat");
    } else if (k === "media_player") {
      on = s.state === "playing"; icon ||= a.device_class === "tv" ? "mdi:television" : "mdi:speaker";
      text = [a.media_title, a.media_artist].filter(Boolean).join(", ") || STATE_DE[s.state] || s.state;
      ctl = btn("m-play", on ? "mdi:pause" : "mdi:play", on ? "Pause" : "abspielen");
      if (a.volume_level != null) extra = range("vol", Math.round(a.volume_level * 100), "Lautstärke");
    } else if (k === "vacuum") {
      on = s.state === "cleaning"; icon ||= "mdi:robot-vacuum"; text = STATE_DE[s.state] || s.state;
      ctl = on ? btn("v-pause", "mdi:pause", "pausieren") + btn("v-home", "mdi:home-import-outline", "zur Station")
        : btn("v-start", "mdi:play", "starten") + (s.state !== "docked" ? btn("v-home", "mdi:home-import-outline", "zur Station") : "");
    } else if (k === "lock") {
      // Aufschliessen bewusst nicht im Panel, damit am Wandtablet nichts versehentlich passiert.
      on = s.state !== "locked"; icon ||= on ? "mdi:lock-open-variant" : "mdi:lock"; text = STATE_DE[s.state] || s.state;
      if (on) ctl = btn("lock", "mdi:lock", "abschließen");
    } else if (k === "binary_sensor") {
      on = s.state === "on"; const w = a.device_class === "window";
      icon ||= w ? (on ? "mdi:window-open" : "mdi:window-closed") : on ? "mdi:door-open" : "mdi:door-closed";
      text = on ? "Offen" : "Geschlossen";
    } else if (k === "switch") {
      on = this._isOn(id); icon ||= "mdi:power-socket-de"; text = on ? "An" : "Aus"; ctl = sw("switch");
    }
    if (dead) { text = "Nicht erreichbar"; ctl = extra = ""; }
    else if (locked) text += ", gesperrt";
    if (showRoom && room) text = `${room.name}, ${text}`;
    return `<li class="row${on && !dead ? " on" : ""}${dead ? " dead" : ""}" data-key="r-${e}">
      <button class="who" data-act="more" ${at}><span class="ic">${ico(icon)}</span><span class="tx"><b>${esc(name)}</b><small>${esc(text)}</small></span></button>
      <span class="ctl">${ctl}</span>${extra}</li>`;
  }
  _list(ids, showRoom) { return `<ul class="rows">${ids.map((i) => this._row(i, showRoom)).join("")}</ul>`; }

  /* ---------- Raumreinigung ---------- */
  _robots() { return Object.keys(this._cfg.clean).filter((v) => this._hass.states[v] && !this._cfg.hidden_entities.includes(v) && !this._cfg.locked_entities.includes(v)); }
  _botFor(area) { return this._robots().find((v) => this._cfg.clean[v].areas.includes(area)); }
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
    const dockErr = dock && !["ok", ...DEAD].includes(dock) ? DOCK_DE[dock] || "Station meldet einen Fehler" : "";
    const text = [DEAD.includes(s.state) ? "Nicht erreichbar" : STATE_DE[s.state] || s.state, bat && !DEAD.includes(bat) ? `Akku ${num(bat, 0)} %` : ""].filter(Boolean).join(", ");
    const notes = [err && !["none", ...DEAD].includes(err) ? "Roboter meldet einen Fehler. Tippe auf den Namen für Details." : "", dockErr ? `Station: ${dockErr}` : ""].filter(Boolean);
    const head = `<button class="who" data-act="more" data-e="${e}"><span class="ic">${ico("mdi:robot-vacuum")}</span><span class="tx"><b>${esc(s.attributes.friendly_name || v)}</b><small>${esc(text)}</small></span></button>${notes.map((n) => `<p class="warn">${ico("mdi:alert-outline")}${esc(n)}</p>`).join("")}`;
    if (DEAD.includes(s.state)) return `<div class="clean">${head}</div>`;
    // Auftrag offen, Roboter steht aber (noch oder wieder) in der Station
    if (c.job && s.state === "docked" && this._sib(v, "active")?.state !== "on")
      return `<div class="clean">${head}<p class="hint">Einen Moment, der Roboter startet oder schließt gerade ab. Danach gelten wieder die vorherigen Einstellungen.</p></div>`;
    if (this._botBusy(v)) {
      const pct = Number(this._sib(v, "percent")?.state), now = c.rooms[this._sib(v, "room")?.state];
      const where = c.job ? c.job.areas.map(nameOf).join(", ") : now ? nameOf(now) : "";
      return `<div class="clean">${head}<p class="now"><b>${where ? esc(where) : "Reinigung läuft"}</b>${pct > 0 ? `<span>${num(pct, 0)} %</span>` : ""}</p>
        ${pct > 0 ? `<div class="bar2"><i style="width:${Math.min(100, pct)}%"></i></div>` : ""}
        <div class="pair">${s.state === "paused" ? `<button class="wide" data-act="v-start" data-e="${e}">Weiter</button>` : `<button class="wide" data-act="v-pause" data-e="${e}">Pause</button>`}<button class="wide" data-act="v-home" data-e="${e}">Zur Station</button></div></div>`;
    }
    if (script?.state === "on") return `<div class="clean">${head}<p class="hint">Dein Skript „${esc(script.attributes.friendly_name)}“ läuft gerade. Danach kannst du hier wieder starten.</p></div>`;
    const o = this._optOf(v, area), open = !area || this._cleanOpen === v + "|" + area;
    const seg = (key, title, list, names) => list.length < 2 ? "" : `<div class="seg" data-key="seg-${key}" role="radiogroup" aria-label="${title}"><h4>${title}</h4>${list.map((x) => `<button class="opt${o[key] === x ? " on" : ""}" role="radio" aria-checked="${o[key] === x}" data-act="copt" ${at} data-k="${key}" data-v="${esc(x)}">${esc(names?.[x] || x)}</button>`).join("")}</div>`;
    const set = [], sucks = ["vacuum", "vac_and_mop", undefined].includes(o.mode), mops = ["mop", "vac_and_mop"].includes(o.mode);
    if (open) {
      if (!area) set.push(`<div class="seg" data-key="seg-areas" role="group" aria-label="Räume"><h4>Räume</h4>${this._m.rooms.filter((r) => c.areas.includes(r.area_id)).map((r) => `<button class="opt${o.areas.includes(r.area_id) ? " on" : ""}" aria-pressed="${o.areas.includes(r.area_id)}" data-act="carea" ${at} data-v="${esc(r.area_id)}">${esc(r.name)}</button>`).join("")}</div>`);
      set.push(seg("mode", "Art", this._choices(v, "mode"), CLEAN_DE.mode));
      if (o.mode === "custom") set.push(`<p class="hint">Verwendet die Einstellungen, die du in der App des Roboters je Raum hinterlegt hast.</p>`);
      if (sucks) set.push(seg("fan", CLEAN_TITLE.fan, this._choices(v, "fan"), CLEAN_DE.fan));
      if (mops) for (const k of ["water", "route"]) set.push(seg(k, CLEAN_TITLE[k], this._choices(v, k), CLEAN_DE[k]));
      if (c.repeat) set.push(seg("passes", "Durchgänge", [1, 2, 3], { 1: "1-mal", 2: "2-mal", 3: "3-mal" }));
      if (mops && dockErr) set.push(`<p class="warn">${ico("mdi:alert-outline")}Zum Wischen bitte zuerst die Station prüfen: ${esc(dockErr)}.</p>`);
      set.push(`<button class="wide go" data-act="cstart" ${at}${o.areas.length ? "" : " disabled"}>${o.areas.length ? `${esc(o.areas.length > 2 ? `${o.areas.length} Räume` : o.areas.map(nameOf).join(" und "))} reinigen` : "Räume auswählen"}</button>`);
    }
    return `<div class="clean" data-key="clean-${e}">${head}${area ? `<div class="pair"><button class="wide go" data-act="quick" ${at}>${esc(nameOf(area))} saugen</button><button class="wide" data-act="cmore" ${at} aria-expanded="${open}">${open ? "Weniger" : "Mehr Optionen"}</button></div>` : ""}${set.join("")}</div>`;
  }
  async _startClean(v, areas, o) {
    const msg = { type: "home_panel/clean/start", vacuum: v, areas, passes: Number(o.passes) || 1 };
    for (const k of ["mode", "fan", "water", "route"]) if (o[k]) msg[k] = o[k];
    try {
      await this._hass.callWS(msg);
      this._say(`${this._hass.states[v].attributes.friendly_name || "Saugroboter"} fährt los`);
    } catch (e) { this._say(`Nicht gestartet: ${e?.message || "unbekannter Fehler"}`); }
  }
  _quick(v, area) {                  // "Raum saugen" mit den Vorgaben aus den Einstellungen
    if (this._cleaningHere(area)) return this._ask("Reinigung abbrechen? Der Roboter fährt zur Station zurück.", "Abbrechen", () => this._call("vacuum", "return_to_base", v));
    if (this._botBusy(v)) return this._say("Der Roboter ist gerade unterwegs");
    const fan = this._choices(v, "fan").includes(this._cfg.quick_fan) ? this._cfg.quick_fan : undefined;
    const mode = this._choices(v, "mode").includes("vacuum") ? "vacuum" : undefined;
    return this._startClean(v, [area], { mode, fan, passes: this._cfg.clean[v].repeat ? this._cfg.quick_passes : 1 });
  }

  _groups() {                        // Statuskarten der Uebersicht
    const S = this._hass.states, all = (k) => this._m.visible.flatMap((r) => r.of(k));
    const g = [], L = all("light"), lo = L.filter((i) => this._isOn(i));
    if (L.length) g.push(["light", lo.length ? "mdi:lightbulb-on" : "mdi:lightbulb-outline", lo.length === 1 ? "1 Licht an" : lo.length ? `${lo.length} Lichter an` : "Alle Lichter aus", "Beleuchtung", lo.length, L]);
    const C = all("cover"), co = C.filter((i) => this._open(i)).length;
    if (C.length) g.push(["cover", "mdi:window-shutter", `${co} von ${C.length} offen`, "Beschattung", 0, C]);
    const T = all("climate"), th = T.filter((i) => S[i].attributes.hvac_action === "heating").length;
    if (T.length) g.push(["climate", "mdi:radiator", th === 1 ? "1 Raum heizt" : th ? `${th} Räume heizen` : "Keine Heizung aktiv", "Heizung", th, T]);
    const W = all("binary_sensor"), wo = W.filter((i) => this._isOn(i)).length;
    if (W.length) g.push(["binary_sensor", wo ? "mdi:window-open" : "mdi:window-closed", wo ? `${wo} offen` : "Alles zu", "Fenster und Türen", wo, W]);
    const V = all("vacuum"), va = V.filter((i) => S[i].state === "cleaning").length;
    if (V.length) g.push(["vacuum", "mdi:robot-vacuum", va ? `${va} reinigt` : V.every((i) => S[i].state === "docked") ? "In der Station" : "Nicht in der Station", V.length > 1 ? `${V.length} Saugroboter` : "Saugroboter", va, V]);
    if (this._cfg.calendars.length) {
      const e = this._agenda()[0], d = e && this._dayName(e.from);
      g.push(["events", "mdi:calendar", e ? e.title : "Nichts geplant", e ? `${d}${e.all ? "" : `, ${HM(e.from)}`}` : "Termine", d === "Heute" ? 1 : 0, []]);
    }
    if (this._cfg.todo_lists.length) {
      const n = this._openTodos().length, one = this._cfg.todo_lists.length === 1 && S[this._cfg.todo_lists[0]]?.attributes.friendly_name;
      g.push(["todo", "mdi:cart-outline", n === 1 ? "1 Eintrag" : n ? `${n} Einträge` : "Alles erledigt", one || "Listen", n, []]);
    }
    return g;
  }
  _groupCards() {
    return `<div class="cards">${this._groups().map(([k, ic, t, sub, act]) =>
      `<button class="card${act ? " on" : ""}" data-key="g-${k}" data-act="group" data-id="${k}"><span class="ic">${ico(ic)}</span><span class="tx"><b>${esc(t)}</b><small>${esc(sub)}</small></span>${ico("mdi:chevron-right")}</button>`).join("")}</div>`;
  }
  _head() {
    const S = this._hass.states, now = new Date();
    const wid = this._weatherId();
    const w = S[wid], home = Object.entries(S).filter(([i, s]) => i.startsWith("person.") && s.state === "home").map(([, s]) => (s.attributes.friendly_name || "").split(" ")[0]);
    const persons = Object.keys(S).some((i) => i.startsWith("person."));
    // "Niemand da" nur, wenn HA das von allen sicher weiss
    const unsure = Object.keys(S).some((i) => i.startsWith("person.") && DEAD.includes(S[i].state));
    return `<header class="head">
      <button class="rb menu" data-act="menu" aria-label="Menü von Home Assistant">${ico("mdi:menu")}</button>
      <div class="ti"><h1>${esc(this._cfg.title)}</h1>
        <p><time>${now.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" })}</time><span>${now.toLocaleDateString("de-DE", { weekday: "long", day: "numeric", month: "long" })}</span></p></div>
      <div class="chips">${w && w.attributes.temperature != null ? `<button class="chip" data-act="more" data-e="${esc(wid)}">${ico((WEATHER[w.state] || WEATHER.cloudy)[0])}${num(w.attributes.temperature)}°</button>` : ""}
        ${persons ? `<span class="chip${home.length ? " on" : ""}">${ico("mdi:account-multiple")}${esc(home.join(" und ") || (unsure ? "Anwesenheit unklar" : "Niemand da"))}</span>` : ""}
        ${this._hass.user?.is_admin && !this._phone ? `<button class="rb" data-act="settings" aria-label="Einstellungen">${ico("mdi:cog-outline")}</button>` : ""}</div>
    </header>`;
  }

  /* ---------- 5 Ansichten ---------- */
  _roomView(r) {
    const S = this._hass.states, info = this._info(r), secs = [], bot = this._botFor(r.area_id);
    const clean = bot ? `<section data-key="k-clean"><h3>Reinigung</h3>${this._cleanBox(bot, r.area_id)}</section>` : "";
    for (const k of Object.keys(KINDS)) {
      let ids = r.of(k);
      // Lautsprecher nur zeigen, wenn etwas laeuft (vermeidet doppelte Eintraege
      // durch Sonos und Music Assistant).
      if (k === "media_player") ids = ids.filter((i) => ["playing", "paused"].includes(S[i].state));
      if (k === "vacuum") ids = ids.filter((i) => i !== bot);        // steht schon unter "Reinigung"
      if (k === "cover" && clean) secs.push(clean);                  // Reinigung direkt nach dem Licht
      if (!ids.length) continue;
      const act = k === "light" && ids.length > 1 ? `<button class="link" data-act="roomlight" data-id="${esc(r.area_id)}">${info.lit ? "Alle aus" : "Alle an"}</button>` : "";
      const body = k === "scene" ? `<div class="scenes">${ids.map((i) => `<button class="chip" data-key="s-${esc(i)}" data-act="scene" data-e="${esc(i)}">${ico("mdi:palette-outline")}${esc(label(this._hass, i, r))}</button>`).join("")}</div>` : this._list(ids);
      secs.push(`<section data-key="k-${k}"><h3>${KINDS[k]}${act}</h3>${body}</section>`);
    }
    return this._side(r.name, r.temp == null ? "" : `${num(r.temp)}°`, `<div class="hero${info.lit ? " lit" : ""}">${roomPicture({ ...r, area_id: r.area_id + "_gross" }, info)}</div>` +
      (secs.join("") || `<p class="hint">Keine steuerbaren Geräte in diesem Raum.</p>`), "room-" + r.area_id);
  }
  _groupView(k) {
    const g = this._groups().find((x) => x[0] === k);
    if (!g) return "";
    if (k === "events") return this._eventsView();
    if (k === "todo") return this._todoView();
    const ids = [...g[5]].sort((a, b) => (k === "light" || k === "binary_sensor") ? this._isOn(b) - this._isOn(a) : 0);
    const act = k === "light" && g[4] ? `<button class="wide" data-act="alloff">Alle Lichter ausschalten</button>`
      : k === "cover" ? `<div class="pair"><button class="wide" data-act="allcover" data-id="open_cover">Alle öffnen</button><button class="wide" data-act="allcover" data-id="close_cover">Alle schließen</button></div>` : "";
    return this._side(k === "vacuum" ? "Reinigung" : g[3], "", k === "vacuum" ? ids.map((v) => this._robots().includes(v) ? this._cleanBox(v) : this._list([v], true)).join("") : act + this._list(ids, true), "group-" + k);
  }
  _eventsView() {
    const byDay = new Map();
    for (const e of this._agenda()) { const d = this._dayName(e.from); byDay.set(d, [...(byDay.get(d) || []), e]); }
    return this._side("Termine", "", [...byDay].map(([d, list]) => `<h3>${esc(d)}</h3><ul class="rows">${list.map((e) =>
      `<li class="row ev"><time>${e.all ? "Ganz&shy;tägig" : HM(e.from)}</time><span class="tx"><b>${esc(e.title)}</b><small>${esc([e.all ? "" : this._when(e), e.place, e.cal].filter(Boolean).join(", "))}</small></span></li>`).join("")}</ul>`).join("") || `<p class="hint">In den nächsten 14 Tagen ist nichts geplant.</p>`, "group-events");
  }
  _todoView() {
    const many = this._cfg.todo_lists.length > 1;
    return this._side(many ? "Listen" : this._hass.states[this._cfg.todo_lists[0]]?.attributes.friendly_name || "Liste", "", this._cfg.todo_lists.map((id) => {
      const s = this._hass.states[id], e = esc(id); if (!s) return "";
      const can = s.attributes.supported_features || 0, items = [...(this._todos[id] || [])].sort((a, b) => (a.status === "completed") - (b.status === "completed"));
      return `<section data-key="td-${e}">${many ? `<h3>${esc(s.attributes.friendly_name || id)}</h3>` : ""}
        ${can & 1 ? `<form class="add" data-e="${e}"><input name="entry" id="add-${e}" maxlength="120" autocomplete="off" placeholder="Eintrag hinzufügen" aria-label="Eintrag hinzufügen" value=""><button class="rb" aria-label="Hinzufügen">${ico("mdi:plus")}</button></form>` : ""}
        ${items.length ? `<ul class="rows">${items.map((t) => { const done = t.status === "completed"; return `<li class="row" data-key="ti-${esc(t.uid)}"><button class="who chk${done ? " done" : ""}" role="checkbox" aria-checked="${done}" data-act="tick" data-e="${e}" data-id="${esc(t.uid)}"${can & 4 ? "" : " disabled"}><span class="box">${done ? ico("mdi:check") : ""}</span><span class="tx"><b>${esc(t.summary)}</b>${t.description ? `<small>${esc(t.description)}</small>` : ""}</span></button></li>`; }).join("")}</ul>` : `<p class="hint">Die Liste ist leer.</p>`}</section>`;
    }).join(""), "group-todo");
  }
  _infoSettings(opt) {               // Kalender, Listen, Bildschirmschoner
    const c = this._cfg, S = this._hass.states, on = (x) => `class="sw${x ? " on" : ""}" role="switch" aria-checked="${x}"`;
    const pick = (field, dom, none) => {
      const ids = Object.keys(S).filter((i) => i.startsWith(dom + "."));
      return ids.length ? `<div class="form">${ids.map((i) => `<label data-key="${esc(i)}"><span>${esc(S[i].attributes.friendly_name || i)}</span><button ${on(c[field].includes(i))} aria-label="${esc(S[i].attributes.friendly_name || i)}" data-act="inlist" data-k="${field}" data-id="${esc(i)}"><i></i></button></label>`).join("")}</div>` : `<p class="hint">${none}</p>`;
    };
    return `<section data-key="set-info"><h3>Kalender</h3>${pick("calendars", "calendar", "In Home Assistant ist noch kein Kalender eingerichtet. Sobald du einen hinzufügst, kannst du ihn hier auswählen.")}
      <h3>Listen</h3>${pick("todo_lists", "todo", "In Home Assistant gibt es noch keine Liste.")}
      <h3>Bildschirmschoner</h3><div class="form">
      <label><span>Einschalten</span><select id="f-saver" data-act="cfg" data-id="saver_minutes">${opt(0, "Nie", c.saver_minutes)}${[1, 2, 3, 5, 10, 15, 30, 60].map((n) => opt(n, `nach ${n} min`, c.saver_minutes)).join("")}</select></label>
      <div class="seg" role="radiogroup" aria-label="Hintergrundfarbe"><h4>Hintergrund</h4>${Object.entries(SAVER_COLORS).map(([h, n]) => `<button class="sq${c.saver_color === h ? " on" : ""}" role="radio" aria-checked="${c.saver_color === h}" aria-label="${n}" title="${n}" style="background:${h}" data-act="scolor" data-id="${h}"></button>`).join("")}<input type="color" class="sq" id="f-color" aria-label="Eigene Farbe" title="Eigene Farbe" data-act="cfg" data-id="saver_color" value="${esc(c.saver_color)}"></div>
      ${Object.entries(SAVER_PARTS).map(([k, n]) => `<label data-key="sp-${k}"><span>${n}</span><button ${on(c.saver_show.includes(k))} aria-label="${n} anzeigen" data-act="inlist" data-k="saver_show" data-id="${k}"><i></i></button></label>`).join("")}</div>
      <button class="wide" data-act="saver">Jetzt ansehen</button></section>`;
  }
  _settings() {
    const c = this._cfg, opt = (v, t, cur) => `<option value="${esc(v)}"${String(v) === String(cur) ? " selected" : ""}>${esc(t)}</option>`;
    const weather = Object.keys(this._hass.states).filter((i) => i.startsWith("weather."));
    const rooms = this._m.allFloors.map((f) => {
      const rs = this._m.rooms.filter((r) => r.floor_id === f.floor_id);
      return `<h3>${esc(f.name)}</h3><ul class="rows">${rs.map((r, i) => {
        const vis = !c.hidden_areas.includes(r.area_id), open = this._edit === r.area_id, e = esc(r.area_id);
        return `<li class="row set" data-key="x-${e}"><button class="who" data-act="edit" data-id="${e}" aria-expanded="${open}"><span class="ic">${ico(r.icon || "mdi:floor-plan")}</span><span class="tx"><b>${esc(r.name)}</b><small>${r.all.length === 0 && r.empty ? "Keine passenden Geräte" : r.all.length === 1 ? "1 Eintrag" : `${r.all.length} Einträge`}</small></span></button>
          <span class="ctl"><button class="rb" data-act="up" data-id="${e}" aria-label="${esc(r.name)} nach oben"${i ? "" : " disabled"}>${ico("mdi:arrow-up")}</button>
          <button class="sw${vis ? " on" : ""}" role="switch" aria-checked="${vis}" aria-label="${esc(r.name)} anzeigen" data-act="hidearea" data-id="${e}"><i></i></button></span>
          ${open ? `<div class="ents">${r.all.map((id) => {
            const m = c.hidden_entities.includes(id) ? "aus" : c.locked_entities.includes(id) ? "sperre" : "an";
            return `<label data-key="m-${esc(id)}"><span>${esc(label(this._hass, id, r))}<small>${KINDS[domainOf(id)]}</small></span><select data-act="mode" data-e="${esc(id)}">${opt("an", "Anzeigen", m)}${opt("sperre", "Nur anzeigen, gesperrt", m)}${opt("aus", "Ausblenden", m)}</select></label>`;
          }).join("")}</div>` : ""}</li>`;
      }).join("")}</ul>`;
    }).join("");
    return this._side("Einstellungen", "", `<div class="form">
      <label><span>Titel</span><input id="f-title" data-act="cfg" data-id="title" maxlength="60" value="${esc(c.title)}"></label>
      <label><span>Farben</span><select id="f-theme" data-act="cfg" data-id="theme">${opt("auto", "Nach Sonnenstand", c.theme)}${opt("hell", "Immer hell", c.theme)}${opt("dunkel", "Immer dunkel", c.theme)}</select></label>
      <label><span>Wetter</span><select id="f-weather" data-act="cfg" data-id="weather">${opt("", "Automatisch", c.weather)}${weather.map((i) => opt(i, this._hass.states[i].attributes.friendly_name || i, c.weather)).join("")}</select></label>
      <label><span>Tablet: zurück zur Übersicht</span><select id="f-idle" data-act="cfg" data-id="idle_minutes">${opt(0, "Nie", c.idle_minutes)}${[1, 2, 5, 10].map((n) => opt(n, `nach ${n} min`, c.idle_minutes)).join("")}</select></label>
      </div>${this._infoSettings(opt)}${this._cleanSettings(opt)}<h3>Räume und Geräte</h3><p class="hint">Neue Räume und Geräte erscheinen automatisch. Raum antippen, um einzelne Geräte zu sperren oder auszublenden.</p>${rooms}`, "settings");
  }
  _cleanSettings(opt) {
    const c = this._cfg, bots = Object.keys(c.clean).filter((v) => this._hass.states[v]);
    if (!bots.length) return "";
    const fans = [...new Set(bots.flatMap((v) => this._choices(v, "fan")))];
    const scripts = Object.keys(this._hass.states).filter((i) => i.startsWith("script."));
    return `<h3>Reinigung</h3><div class="form">
      <label><span>Saug-Taste auf den Raumkacheln</span><button class="sw${c.clean_tiles ? " on" : ""}" role="switch" aria-checked="${c.clean_tiles}" aria-label="Saug-Taste auf den Raumkacheln" data-act="ctiles"><i></i></button></label>
      <label><span>„Raum saugen“: Saugstufe</span><select id="f-qfan" data-act="cfg" data-id="quick_fan">${opt("", "Nicht ändern", c.quick_fan)}${fans.map((f) => opt(f, CLEAN_DE.fan[f] || f, c.quick_fan)).join("")}</select></label>
      <label><span>„Raum saugen“: Durchgänge</span><select id="f-qpass" data-act="cfg" data-id="quick_passes">${[1, 2, 3].map((n) => opt(n, `${n}-mal`, c.quick_passes)).join("")}</select></label>
      ${bots.map((v) => `<label data-key="cs-${esc(v)}"><span>${esc(this._hass.states[v].attributes.friendly_name || v)}<small>Nicht starten, solange dieses Skript läuft</small></span><select data-act="cscript" data-e="${esc(v)}">${opt("", "Keines", c.clean_scripts[v] || "")}${scripts.map((i) => opt(i, this._hass.states[i].attributes.friendly_name || i, c.clean_scripts[v])).join("")}</select></label>`).join("")}</div>`;
  }
  _side(title, note, body, key) {
    return `<div class="side" data-key="${esc(key)}"><div class="bar"><button class="rb" data-act="back" aria-label="Zurück">${ico("mdi:chevron-left")}</button><h2>${esc(title)}</h2><span class="temp">${esc(note)}</span></div><div class="body">${body}</div></div>`;
  }
  _detail() {
    const v = this._view;
    if (v?.type === "room") { const r = this._m.rooms.find((x) => x.area_id === v.id); return r ? this._roomView(r) : ""; }
    if (v?.type === "group") return this._groupView(v.id);
    if (v?.type === "settings") return this._settings();
    return "";
  }
  _tabletView() {
    const f = this._m.floors.find((x) => x.floor_id === this._floor);
    const lit = (x) => x.rooms.some((r) => r.of("light").some((i) => this._isOn(i)));
    return `<main>${this._head()}
      <nav class="floors" aria-label="Etagen">${this._m.floors.map((x) => `<button data-key="f-${esc(x.floor_id)}" data-act="floor" data-id="${esc(x.floor_id)}" aria-pressed="${x === f}" class="${x === f ? "on" : ""}">${esc(x.name)}${lit(x) ? `<i class="dot" title="Licht an"></i>` : ""}</button>`).join("")}</nav>
      <div class="grid n${Math.min(f?.rooms.length || 0, 8)}" data-key="grid-${esc(f?.floor_id)}">${f ? f.rooms.map((r) => this._tile(r)).join("") : `<p class="hint">Noch keine Räume mit Etage. Ordne deinen Bereichen in Home Assistant eine Etage zu.</p>`}</div></main>
      <aside>${this._detail() || this._groupCards()}</aside>`;
  }
  _phoneView() {
    const d = this._detail();
    const rooms = this._m.floors.map((f) => `<section data-key="p-${esc(f.floor_id)}"><h2 class="fl">${esc(f.name)}</h2><div class="grid">${f.rooms.map((r) => this._tile(r)).join("")}</div></section>`).join("");
    const tab = (id, ic, t) => `<button data-act="tab" data-id="${id}" aria-pressed="${this._tab === id}" class="${this._tab === id ? "on" : ""}">${ico(ic)}<span>${t}</span></button>`;
    return `<main>${this._head()}${this._tab === "status" ? this._groupCards() : rooms}</main>
      <nav class="tabs">${tab("rooms", "mdi:floor-plan", "Räume")}${tab("status", "mdi:home-analytics", "Status")}${this._hass.user?.is_admin ? `<button data-act="settings">${ico("mdi:cog-outline")}<span>Einstellungen</span></button>` : ""}</nav>
      <div class="sheet${d ? " on" : ""}">${d}</div>`;
  }
  _dialog() {
    const c = this._confirm;
    return `<div class="ask${c ? " on" : ""}">${c ? `<div role="alertdialog" aria-label="${esc(c.text)}"><p>${esc(c.text)}</p><div class="pair"><button class="wide" data-act="no">Abbrechen</button><button class="wide yes" data-act="yes">${esc(c.yes)}</button></div></div>` : ""}</div>`;
  }

  /* ---------- 6 Bedienung ---------- */
  _say(t) { this._toast = t; this._queue(); clearTimeout(this._tt); this._tt = setTimeout(() => { this._toast = ""; this._queue(); }, 4000); }
  async _call(domain, service, id, data = {}) {
    try { await this._hass.callService(domain, service, data, { entity_id: id }); }
    catch (e) { this._say(`Hat nicht geklappt: ${e?.message || "unbekannter Fehler"}`); }
  }
  async _save(part) {
    try { await this._hass.callWS({ type: "home_panel/config/save", config: part }); }
    catch (e) { this._say(`Nicht gespeichert: ${e?.message || "unbekannter Fehler"}`); }
  }
  _back() { if (this._confirm) this._confirm = null; else this._view = null; this._queue(); }
  _show(type, id) { this._view = { type, id }; this._queue();
    requestAnimationFrame(() => requestAnimationFrame(() => { const b = this.shadowRoot.querySelector(".side .body"); if (b) b.scrollTop = 0; })); }
  _click(ev) {
    if (ev.target.closest("#saver")) { this._setSaver(false); return this._resetIdle(); }   // Antippen weckt nur auf
    const b = ev.target.closest("button[data-act]");
    if (!b || b.disabled) return;
    const { act, id, e } = b.dataset, s = e && this._hass.states[e], on = s?.state === "on";
    const lights = (ids) => ids.filter((i) => !this._dead(i) && !this._cfg.locked_entities.includes(i));
    const temp = (d) => {
      const a = s.attributes, st = a.target_temp_step || .5;
      this._call("climate", "set_temperature", e, { temperature: Math.min(a.max_temp ?? 30, Math.max(a.min_temp ?? 5, a.temperature + d * st)) });
    };
    switch (act) {
      case "room": return this._show("room", id);
      case "group": return this._show("group", id);
      case "settings": return this._show("settings");
      case "back": return this._back();
      case "floor": this._floor = id; if (this._view?.type === "room") this._view = null; return this._queue();
      case "tab": this._tab = id; this._view = null; return this._queue();
      case "menu": return this.dispatchEvent(new CustomEvent("hass-toggle-menu", { bubbles: true, composed: true }));
      // Detail-Dialog von HA (Farbe, Verlauf, alle Funktionen); gesperrte Geraete nicht
      case "more": if (this._cfg.locked_entities.includes(e)) return this._say("Dieses Gerät ist im Panel gesperrt");
        return this.dispatchEvent(new CustomEvent("hass-more-info", { bubbles: true, composed: true, detail: { entityId: e } }));
      case "toggle": return this._call("light", on ? "turn_off" : "turn_on", e);
      case "roomlight": {
        const ids = lights(this._m.rooms.find((r) => r.area_id === id).of("light")), any = ids.some((i) => this._isOn(i));
        return ids.length && this._call("light", any ? "turn_off" : "turn_on", any ? ids.filter((i) => this._isOn(i)) : ids);
      }
      case "alloff": { const ids = lights(this._m.visible.flatMap((r) => r.of("light"))).filter((i) => this._isOn(i)); return ids.length && this._call("light", "turn_off", ids); }
      case "allcover": {
        const ids = lights(this._m.visible.flatMap((r) => r.of("cover")));
        return this._ask(id === "open_cover" ? "Alles öffnen?" : "Alles schließen?", id === "open_cover" ? "Öffnen" : "Schließen", () => this._call("cover", id, ids));
      }
      // Ausschalten einer Steckdose immer mit Rueckfrage (Tablet, Netzwerk, Geraete!)
      case "switch": return on ? this._ask(`${s.attributes.friendly_name} wirklich ausschalten?`, "Ausschalten", () => this._call("switch", "turn_off", e)) : this._call("switch", "turn_on", e);
      case "scene": this._say(`${b.textContent.trim()} aktiviert`); return this._call("scene", "turn_on", e);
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
      case "scolor": return this._save({ saver_color: id });
      case "inlist": { const k = b.dataset.k, x = this._cfg[k]; return this._save({ [k]: x.includes(id) ? x.filter((i) => i !== id) : [...x, id] }); }
      case "tick": { const t = this._todos[e]?.find((i) => i.uid === id); return t && this._call("todo", "update_item", e, { item: id, status: t.status === "completed" ? "needs_action" : "completed" }); }
      case "quick": return this._quick(e, id);
      case "cmore": { const k = e + "|" + id; this._cleanOpen = this._cleanOpen === k ? null : k; return this._queue(); }
      case "copt": this._optOf(e, id)[b.dataset.k] = b.dataset.k === "passes" ? Number(b.dataset.v) : b.dataset.v; return this._queue();
      case "carea": { const o = this._optOf(e, id), x = b.dataset.v; o.areas = o.areas.includes(x) ? o.areas.filter((i) => i !== x) : [...o.areas, x]; return this._queue(); }
      case "cstart": { const o = this._optOf(e, id); return this._startClean(e, o.areas, o); }
      case "ctiles": return this._save({ clean_tiles: !this._cfg.clean_tiles });
      case "yes": { const f = this._confirm?.run; this._confirm = null; this._queue(); return f?.(); }
      case "no": this._confirm = null; return this._queue();
      case "edit": this._edit = this._edit === id ? null : id; return this._queue();
      case "hidearea": { const x = this._cfg.hidden_areas; return this._save({ hidden_areas: x.includes(id) ? x.filter((i) => i !== id) : [...x, id] }); }
      case "up": {                   // mit dem Raum darueber (gleiche Etage) tauschen
        const me = this._m.rooms.find((r) => r.area_id === id), same = this._m.rooms.filter((r) => r.floor_id === me.floor_id);
        const prev = same[same.indexOf(me) - 1]; if (!prev) return;
        const o = this._m.rooms.map((r) => r.area_id), i = o.indexOf(id), j = o.indexOf(prev.area_id);
        [o[i], o[j]] = [o[j], o[i]]; return this._save({ area_order: o });
      }
    }
  }
  _ask(text, yes, run) { this._confirm = { text, yes, run }; this._queue();
    requestAnimationFrame(() => requestAnimationFrame(() => this.shadowRoot.querySelector('.ask [data-act="no"]')?.focus())); }
  _input(ev) {                       // Regler beim Ziehen nur optisch mitfuehren
    const t = ev.target; if (t.type !== "range") return;
    t._hold = Date.now() + 60000; t.style.setProperty("--v", t.value + "%"); this._resetIdle();
  }
  _change(ev) {
    const t = ev.target, { act, id, e } = t.dataset, v = Number(t.value);
    if (t.type === "range") {        // erst beim Loslassen senden, dann kurz auf HA warten
      t._hold = Date.now() + 1500; setTimeout(() => this._queue(), 1600);
      if (act === "dim") return v ? this._call("light", "turn_on", e, { brightness_pct: v }) : this._call("light", "turn_off", e);
      if (act === "pos") return this._call("cover", "set_cover_position", e, { position: v });
      if (act === "vol") return this._call("media_player", "volume_set", e, { volume_level: v / 100 });
    }
    if (act === "cfg") return this._save({ [id]: ["idle_minutes", "quick_passes", "saver_minutes"].includes(id) ? v : t.value.trim() });
    if (act === "cscript") {
      const m = { ...this._cfg.clean_scripts }; if (t.value) m[e] = t.value; else delete m[e];
      return this._save({ clean_scripts: m });
    }
    if (act === "mode") {
      const w = (k) => this._cfg[k].filter((i) => i !== e);
      const hidden = w("hidden_entities"), locked = w("locked_entities");
      if (t.value === "aus") hidden.push(e); if (t.value === "sperre") locked.push(e);
      return this._save({ hidden_entities: hidden, locked_entities: locked });
    }
  }
}

/* ---------- 7 Gestaltung --------------------------------------------------- */
const CSS = `
/* Volle Bildschirmhoehe: Home Assistant gibt dem Element selbst keine feste Hoehe */
:host{display:block;height:100vh;height:100dvh;overflow:hidden}
*{box-sizing:border-box;min-width:0;-webkit-tap-highlight-color:transparent}
#app{--bg:#f1efe7;--bg2:#e6e3d7;--card:#fffefb;--ink:#16211d;--mut:#5b6761;--line:#dcd8ca;--on:#c9f2e2;--on-ink:#0c5a45;--acc:#0f7a5e;--warnc:#9a4a12;
 --warm:#ffe9bf;--floor:#e5b47e;--deck:#b9836a;--wall-1:#f7f1e3;--wall-2:#ebe2cf;--wall-top:#fffdf6;--edge-1:#a98a67;--edge-2:#8d7152;--glass:#a9d3dd;--blind:#8d958f;--heat:#ec7a3c;
 --f-wood-1:#c98f58;--f-wood-2:#a8713f;--f-wood-3:#8d5c31;--f-white-1:#fff;--f-white-2:#e4e2da;--f-white-3:#cbc9bf;--f-dark-1:#4a4f55;--f-dark-2:#33383d;--f-dark-3:#24282c;
 --f-soft-1:#e6dccb;--f-soft-2:#cfc3af;--f-soft-3:#b8ab95;--f-rust-1:#c46a45;--f-rust-2:#a45332;--f-rust-3:#884327;--f-blue-1:#8cc3d2;--f-blue-2:#64a0b1;--f-blue-3:#4c8596;
 --f-plant-1:#6da36b;--f-plant-2:#4f8550;--f-plant-3:#3d6c40;--f-panel-1:#25406b;--f-panel-2:#cfd3d6;--f-panel-3:#aab0b5;
 --sh:0 1px 2px #2b26121a,0 8px 24px #2b261214;height:100%;background:radial-gradient(120% 90% at 40% 30%,var(--bg),var(--bg2));color:var(--ink);
 font:16px/1.35 Inter,Roboto,system-ui,-apple-system,"Segoe UI",sans-serif;--mdc-icon-size:22px;--ha-icon-size:22px;position:relative}
#app.dark{--bg:#1d2522;--bg2:#121816;--card:#27312d;--ink:#eef3ef;--mut:#a5b3ac;--line:#3b4742;--on:#1e5546;--on-ink:#bff3e0;--acc:#5fd3ae;--warnc:#f3b27a;--warm:#4d4128;
 --floor:#8a6643;--deck:#6c4a3b;--wall-1:#4b5550;--wall-2:#3e4843;--wall-top:#66726c;--edge-1:#54412d;--edge-2:#433322;--glass:#34506a;--blind:#69726d;
 --f-white-1:#c9cec9;--f-white-2:#a4aaa5;--f-white-3:#868d88;--f-soft-1:#a79c8a;--f-soft-2:#8b8171;--f-soft-3:#72695b;--f-wood-1:#96683e;--f-wood-2:#7a522e;--f-wood-3:#624022;--sh:0 1px 2px #0005,0 8px 24px #0004}
button,select,input{font:inherit;color:inherit}button{background:none;border:0;padding:0;cursor:pointer;text-align:start;touch-action:manipulation}
button:disabled{opacity:.35;cursor:default}:focus-visible{outline:3px solid var(--acc);outline-offset:2px}
h1,h2,h3,p,ul{margin:0;padding:0}ul{list-style:none}ha-icon{display:inline-flex;flex:none;width:22px;height:22px}small{font-size:14px;color:var(--mut);display:block}
/* Kopf */
.head{display:flex;align-items:center;gap:14px;flex-wrap:wrap}.ti{flex:1 1 220px}h1{font-size:36px;line-height:1.05;letter-spacing:-.03em;font-weight:750}
.ti p{color:var(--mut);display:flex;gap:10px;margin-top:4px}time{color:var(--ink);font-weight:600;font-variant-numeric:tabular-nums}
.chips{display:flex;gap:8px;flex-wrap:wrap;align-items:center}.chip{display:inline-flex;align-items:center;gap:8px;min-height:44px;padding:0 16px;border-radius:22px;background:var(--card);box-shadow:var(--sh);font-weight:600}
.chip.on{background:var(--on);color:var(--on-ink)}.chip:active,.card:active{transform:scale(.98)}
.rb{display:inline-grid;place-items:center;width:44px;height:44px;border-radius:50%;background:var(--card);box-shadow:var(--sh);flex:none}
/* Tablet */
.tablet{display:grid;grid-template-columns:minmax(0,1fr) 372px}.tablet main{display:flex;flex-direction:column;gap:14px;padding:22px 8px 18px 26px;height:100%;min-height:0}
.tablet aside{height:100%;min-height:0;padding:22px 22px 18px 14px;overflow:hidden}
.floors{display:flex;gap:6px}.floors button{min-height:44px;padding:0 20px;border-radius:22px;font-weight:650;color:var(--mut);display:inline-flex;align-items:center;gap:8px}
.floors .on{background:var(--ink);color:var(--bg)}.dot{width:8px;height:8px;border-radius:50%;background:#f2b544}
.grid{display:grid;gap:14px;grid-template-columns:repeat(4,minmax(0,1fr))}
.tablet .grid{flex:1;min-height:0;overflow-y:auto;grid-auto-rows:minmax(196px,400px);align-content:start;padding:4px 4px 8px}
.tablet .n1,.tablet .n2,.tablet .n3,.tablet .n4{grid-template-columns:repeat(2,minmax(0,1fr))}.tablet .n5,.tablet .n6{grid-template-columns:repeat(3,minmax(0,1fr))}
.tile{position:relative;border-radius:24px;transition:background .4s}.tile .open{display:flex;flex-direction:column;width:100%;height:100%;padding:10px 14px 12px;border-radius:24px;background:var(--card);box-shadow:var(--sh);transition:background .4s}
.tile.lit .open{background:var(--warm)}.tile.sel .open{box-shadow:0 0 0 3px var(--acc),var(--sh)}
svg{display:block;width:100%;overflow:visible}.tile svg{flex:1 1 0;min-height:96px}.plank{stroke:#0000001c;stroke-width:.6;fill:none}.frame{stroke:var(--wall-top);stroke-width:1.5}.cord{stroke:var(--mut);stroke-width:1}.shade{stroke:#0002;stroke-width:.5}.glow{pointer-events:none}
.cap{display:flex;justify-content:space-between;align-items:baseline;gap:8px;margin-top:6px}.cap b{font-size:17px;font-weight:680;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.temp{font-weight:650;font-variant-numeric:tabular-nums;flex:none}
.sub{font-size:14px;color:var(--mut);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.tile.lit .sub{color:var(--ink);opacity:.75}
.lamp{position:absolute;top:10px;right:10px;width:44px;height:44px;border-radius:50%;display:grid;place-items:center;background:var(--bg2);color:var(--mut)}.lamp.on{background:#f7c04f;color:#3a2900}
.lamp.vac{top:62px}.lamp.vac.solo{top:10px}.lamp.run{background:var(--acc);color:var(--card)}.bot{animation:bot 5s ease-in-out infinite alternate}@keyframes bot{to{transform:translate(-26px,15px)}}
/* Reinigung */
.clean{display:grid;gap:10px;padding:4px 0 12px}.clean+.clean{border-top:1px solid var(--line);padding-top:14px}.clean .wide{margin:0}.wide.go{background:var(--acc);color:var(--card)}.wide.go:disabled{background:var(--line);color:var(--mut);opacity:1}
.seg{display:flex;flex-wrap:wrap;gap:8px}h4{flex-basis:100%;margin:4px 0 0;font-size:14px;font-weight:600;color:var(--mut)}.opt{min-height:44px;padding:0 15px;border-radius:22px;background:var(--bg2);font-weight:600}.opt.on{background:var(--on);color:var(--on-ink);box-shadow:inset 0 0 0 2px var(--acc)}
.warn{display:flex;gap:8px;align-items:center;font-size:15px;color:var(--warnc)}.now{display:flex;justify-content:space-between;gap:10px}.bar2{height:10px;border-radius:5px;background:var(--bg2);overflow:hidden}.bar2 i{display:block;height:100%;background:var(--acc)}
/* Statuskarten */
.cards{display:grid;gap:12px}.card{display:flex;align-items:center;gap:14px;width:100%;padding:14px 16px;border-radius:22px;background:var(--card);box-shadow:var(--sh)}.tx{flex:1;overflow:hidden}.tx b{display:block;font-weight:650;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.tx small{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ic{display:grid;place-items:center;width:42px;height:42px;border-radius:50%;background:var(--bg2);color:var(--mut);flex:none}.on>.ic,.on>.who .ic{background:var(--on);color:var(--on-ink)}
/* Raum, Liste, Einstellungen */
.side{height:100%;display:flex;flex-direction:column;background:var(--card);border-radius:28px;box-shadow:var(--sh);overflow:hidden}.bar{display:flex;align-items:center;gap:12px;padding:14px 18px 10px 14px}.bar h2{flex:1;font-size:24px;letter-spacing:-.02em;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.bar .temp{font-size:20px}.bar .rb{background:var(--bg2);box-shadow:none}
.body{flex:1;min-height:0;overflow-y:auto;overscroll-behavior:contain;padding:0 18px 24px}.hero{border-radius:20px;padding:12px;background:var(--bg2)}.hero svg{height:170px}.hero.lit{background:var(--warm)}
h3{font-size:16px;font-weight:680;margin:20px 0 6px;display:flex;justify-content:space-between;align-items:center;min-height:28px}.link{color:var(--acc);font-weight:650;min-height:44px;margin:-8px 0;padding:0 4px}
.row{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:4px 10px;padding:10px 0;border-top:1px solid var(--line)}.row:first-child{border:0}.who{display:flex;align-items:center;gap:12px;min-height:44px;width:100%}.ctl{display:flex;align-items:center;gap:6px}.row .rb{background:var(--bg2);box-shadow:none}.dead{opacity:.55}
.row b.set,b.set{min-width:48px;text-align:center;font-variant-numeric:tabular-nums}
.sw{width:56px;height:44px;display:grid;align-items:center;position:relative}.sw::before{content:"";height:32px;border-radius:16px;background:var(--line);transition:background .2s}.sw i{position:absolute;left:3px;width:26px;height:26px;border-radius:50%;background:#fff;box-shadow:0 1px 3px #0005;transition:transform .2s}.sw.on::before{background:var(--acc)}.sw.on i{transform:translateX(24px)}
input[type=range]{grid-column:1/-1;appearance:none;-webkit-appearance:none;width:100%;height:44px;margin:0;background:none;touch-action:pan-y;cursor:pointer}
input[type=range]::-webkit-slider-runnable-track{height:14px;border-radius:7px;background:linear-gradient(90deg,var(--acc) var(--v),var(--bg2) var(--v))}input[type=range]::-moz-range-track{height:14px;border-radius:7px;background:linear-gradient(90deg,var(--acc) var(--v),var(--bg2) var(--v))}
input[type=range]::-webkit-slider-thumb{-webkit-appearance:none;width:28px;height:28px;margin-top:-7px;border-radius:50%;background:#fff;box-shadow:0 1px 5px #0006}input[type=range]::-moz-range-thumb{border:0;width:28px;height:28px;border-radius:50%;background:#fff;box-shadow:0 1px 5px #0006}
.scenes{display:flex;gap:8px;overflow-x:auto;margin:0 -18px;padding:4px 18px 8px;scrollbar-width:none}.scenes .chip{flex:none;background:var(--bg2);box-shadow:none}
.wide{min-height:48px;border-radius:24px;padding:0 18px;background:var(--bg2);font-weight:650;text-align:center;width:100%;margin-bottom:6px}.pair{display:flex;gap:10px}.yes{background:#b3402a;color:#fff}.hint{color:var(--mut);font-size:15px;margin:14px 0}
.form label,.ents label{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:6px 0}.form label>span,.ents label>span{flex:1;overflow-wrap:anywhere}.ents select{width:138px}.form input,select{min-height:44px;border-radius:12px;border:1px solid var(--line);background:var(--bg);padding:0 10px;width:172px}select option{background:var(--card);color:var(--ink)}.ents{grid-column:1/-1;padding-inline-start:12px;border-inline-start:2px solid var(--line)}
/* Rueckfrage und Hinweis */
.ask{display:none;position:absolute;inset:0;background:#0007;z-index:5;place-items:center;padding:20px}.ask.on{display:grid}.ask>div{background:var(--card);border-radius:28px;padding:24px;width:min(420px,100%)}.ask p{font-size:19px;font-weight:650;margin-bottom:18px}
.toast{position:absolute;left:50%;bottom:calc(96px + env(safe-area-inset-bottom));transform:translate(-50%,20px);opacity:0;pointer-events:none;background:var(--ink);color:var(--bg);padding:12px 20px;border-radius:24px;transition:.25s;z-index:6;max-width:90%}.toast.on{opacity:1;transform:translate(-50%,0)}
/* Termine und Listen */
.ev{grid-template-columns:76px minmax(0,1fr)}.ev time{font-size:15px}.ev .tx small{white-space:normal}.add{display:flex;gap:10px;margin:4px 0 8px}.add input{flex:1;min-height:48px;border-radius:24px;border:1px solid var(--line);background:var(--bg);padding:0 18px}.add .rb{width:48px;height:48px;background:var(--acc);color:var(--card);box-shadow:none}
.box{width:28px;height:28px;border-radius:9px;border:2px solid var(--mut);display:grid;place-items:center;flex:none}.chk.done .box{background:var(--acc);border-color:var(--acc);color:var(--card)}.chk.done b{text-decoration:line-through;color:var(--mut);font-weight:500}.chk .tx b{white-space:normal}
.sq{width:44px;height:44px;border-radius:50%;box-shadow:inset 0 0 0 1px #8886;flex:none}.sq.on{outline:3px solid var(--acc);outline-offset:2px}.form input.sq{width:44px;padding:0;border:0;overflow:hidden;background:conic-gradient(#d43,#db3,#4b5,#3ac,#54c,#c4a,#d43)}input.sq::-webkit-color-swatch-wrapper{padding:12px}input.sq::-webkit-color-swatch{border:2px solid #fff;border-radius:50%}
/* Bildschirmschoner */
#saver{display:none;position:fixed;inset:0;width:100vw;height:100vh;height:100dvh;max-width:none;max-height:none;margin:0;padding:0;border:0;z-index:99;overflow:hidden;font:20px/1.35 Inter,Roboto,system-ui,-apple-system,sans-serif}#saver.on{display:block}
.sv{height:100%;color:#fffdf6;cursor:none;--s:#fffdf6b8;--mdc-icon-size:56px;--ha-icon-size:56px}.sv.light{color:#14201c;--s:#14201cb0}.mv{height:100%;display:grid;align-items:center;justify-items:center;padding:5vh 6vw;transition:transform 3s}
.sv.duo .mv{grid-template-columns:minmax(0,1.15fr) minmax(0,1fr);gap:6vw;justify-items:start}.clock{display:block;font-size:min(23vw,42vh);line-height:.9;font-weight:650;letter-spacing:-.055em;margin-left:-.045em;font-variant-numeric:tabular-nums;color:inherit}.sv.duo .clock{font-size:min(17.5vw,34vh)}
.date{font-size:clamp(24px,3vw,42px);font-weight:550;margin-top:3vh}.wx{display:flex;align-items:center;gap:16px;margin-top:3vh;font-size:20px;line-height:1.3}.wx ha-icon{width:56px;height:56px}.wx b{font-size:clamp(32px,4vw,54px);font-weight:600;font-variant-numeric:tabular-nums}.wx span,#saver section p{color:var(--s)}
.info{display:grid;gap:5vh;width:100%}#saver h2{font-size:clamp(22px,2.1vw,30px);font-weight:650;margin-bottom:1.2vh}#saver li{display:flex;gap:16px;padding:5px 0}#saver li span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}#saver li time{flex:0 0 5.4em;font-weight:500;color:var(--s);font-variant-numeric:tabular-nums}#saver .day{font-size:17px;font-weight:600;padding-top:10px}#saver .two{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));column-gap:24px}
@media(orientation:portrait){.sv.duo .mv{grid-template-columns:minmax(0,1fr);align-content:center}.sv.duo .clock{font-size:min(28vw,24vh)}}
/* iPhone */
.phone{display:flex;flex-direction:column}.phone main{flex:1;min-height:0;overflow-y:auto;padding:calc(14px + env(safe-area-inset-top)) 16px 24px}.phone h1{font-size:30px}.phone .ti p span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.phone .chips{flex-basis:100%}.phone .head{margin-bottom:16px}
.phone .grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}.phone .tile .open{padding:8px 12px 12px}.phone .tile svg{flex:none;height:112px;margin-top:22px}.phone .tile .temp{position:absolute;top:18px;left:16px;font-size:18px}.fl{font-size:20px;margin:22px 0 10px;letter-spacing:-.01em}
.tabs{display:flex;padding:6px 10px calc(6px + env(safe-area-inset-bottom));background:var(--card);border-top:1px solid var(--line)}.tabs button{flex:1;display:grid;justify-items:center;gap:2px;padding:6px 0;font-size:13px;font-weight:600;color:var(--mut);min-height:50px}.tabs .on{color:var(--acc)}
.sheet{position:absolute;inset:0;z-index:4;transform:translateY(100%);visibility:hidden;transition:transform .28s cubic-bezier(.2,.8,.2,1),visibility .28s}.sheet.on{transform:none;visibility:visible}.sheet .side{border-radius:0;padding-top:env(safe-area-inset-top)}.sheet .body{padding-bottom:calc(24px + env(safe-area-inset-bottom))}
@media(prefers-reduced-motion:reduce){*{transition:none!important;animation:none!important}}
`;

// Beide Ansichten laden dieselbe Datei; doppelte Anmeldung vermeiden.
if (!customElements.get("home-panel-app")) customElements.define("home-panel-app", HomePanelApp);
