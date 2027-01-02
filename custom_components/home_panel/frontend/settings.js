/* ============================================================================
 * Easy-Home-Panel - Einstellungsseite (ganzer Bildschirm)
 * Aufbau wie ein Verzeichnis: NAV = Gruppen links, PAGES = Inhalt der Seiten.
 * Unterseiten haben einen Pfad mit Schraegstrich, z. B. "raeume/buro".
 * Jede Aenderung wird sofort gespeichert und laesst sich rueckgaengig machen.
 * "a" ist immer das Panel (HomePanelApp), "H" sind Hilfen aus home-panel.js.
 * ========================================================================== */
import { tr, LOC } from "./texte.js?v=0.62.0";
export const TILE_INFO = { picture: tr("Raumbild"), temp: tr("Temperatur"), humidity: tr("Luftfeuchte"), motion: tr("Bewegung und Präsenz"), lights: tr("Licht"),
  covers: tr("Beschattung"), openings: tr("Offene Fenster und Türen"), climate: tr("Heizung"), media: tr("Laufende Musik"), sensors: tr("Messwerte"), camera: tr("Kamerabild statt Raumbild") };
export const TILE_BUTTONS = { b_light: tr("Licht schalten"), b_clean: tr("Schnellreinigung"), b_cover: tr("Beschattung öffnen und schließen") };
// Angaben und Symbole auf den Namensschildern im Haus und im Grundriss einer Etage
export const SIGN_INFO = { robot: tr("Reinigung"), openings: tr("Offene Fenster und Türen"), media: tr("Laufende Musik oder Fernsehton"), machine: tr("Haushaltsgeräte"), cover: tr("Beschattung"), heat: tr("Heizung"), temp: tr("Temperatur"), humidity: tr("Luftfeuchte"), value: tr("Messwert") };
export const SIGN_ICONS = { light: tr("Licht"), motion: tr("Anwesenheit"), media: tr("Musik") };
export const DETAIL = { picture: tr("Raumbild und Haushaltsgeräte"), solar: tr("Solaranlage"), camera: tr("Kamera"), light: tr("Licht"), clean: tr("Reinigung"), cover: tr("Beschattung"), climate: tr("Heizung"), motion: tr("Bewegung und Präsenz"),
  binary_sensor: tr("Fenster und Türen"), sensor: tr("Messwerte"), scene: tr("Szenen"), media_player: tr("Medien"), lock: tr("Schloss"), vacuum: tr("Saugroboter"), switch: tr("Schalter und Steckdosen") };
export const CARDS = { light: tr("Beleuchtung"), cover: tr("Beschattung"), climate: tr("Heizung"), motion: tr("Bewegung und Präsenz"), binary_sensor: tr("Fenster und Türen"), media_player: tr("Medien"),
  camera: tr("Kameras"), vacuum: tr("Saugroboter"), events: tr("Termine"), todo: tr("Listen"), smoke: tr("Rauchmelder") };
// Rechte Spalte einer Etage (Tablet, PC), Reihenfolge wie dort
export const SIDE = { cover: tr("Beschattung"), light: tr("Licht"), climate: tr("Heizung"), switch: tr("Schalter und Steckdosen"), media_player: tr("Medien"), binary_sensor: tr("Fenster und Türen"), motion: tr("Bewegung und Präsenz"), lock: tr("Schloss"), camera: tr("Kamera"), solar: tr("Solaranlage") };
// Was ein Schalter bewirkt, in einem Satz
const HINT = {
  sign: { robot: tr("„Wird gereinigt“"), openings: tr("Zum Beispiel „Fenster offen“, farbig"), media: tr("Der Titel, der gerade läuft"), machine: tr("Zum Beispiel „Waschtrockner 45 min“ oder „fertig“"), cover: tr("Sobald etwas ganz oder teilweise geschlossen ist"), heat: tr("Solange geheizt wird"), temp: tr("Sensor des Raums, sonst das Thermostat"), humidity: tr("Wenn der Raum einen Feuchtesensor hat"), value: tr("Messwert des Raums, auf dem Dach die Solarleistung") },
  signicon: { light: tr("Lampe auf gelbem Grund, solange Licht brennt"), motion: tr("Person, solange jemand erkannt wird"), media: tr("Note, solange Musik läuft") },
  tile: { picture: tr("Kleines 3D-Bild mit Licht, Rollladen und Möbeln"), temp: tr("Sensor des Raums, sonst das Thermostat"), humidity: tr("Wenn der Raum einen Feuchtesensor hat"), motion: tr("„Belegt“ oder „Frei“, dazu die Figur im Raumbild"), lights: tr("Zum Beispiel „2 Lichter an“"),
    covers: tr("Sobald etwas ganz oder teilweise geschlossen ist"), openings: tr("Zum Beispiel „Fenster offen“"), climate: tr("Solange geheizt wird"), media: tr("Der Titel, der gerade läuft"), sensors: tr("Welche, wählst du beim Raum unter „Messwerte“"), camera: tr("In Räumen mit Kamera, nur auf Kacheln"),
    b_light: tr("Schaltet alle Lampen des Raums"), b_clean: tr("Reinigt den Raum sofort, Werte unter Automationen > „Reinigung“"), b_cover: tr("Öffnet oder schließt alle Rollläden des Raums") },
  detail: { picture: tr("Am iPhone mit großem Raumbild, am Tablet nur die Haushaltsgeräte"), solar: tr("Leistung, Ertrag und Prognose"), camera: tr("Aktuelles Kamerabild"), light: tr("Alle Lampen mit Helligkeit, ein Tipp öffnet Farben und Effekte"), clean: tr("Schnellreinigung, Art, Saugstufe und weitere Räume"), cover: tr("Öffnen, schließen und Position"), climate: tr("Thermostat mit Zieltemperatur"),
    motion: tr("Belegt oder frei, mit Uhrzeit"), binary_sensor: tr("Offen oder geschlossen, mit Uhrzeit"), sensor: tr("Welche, wählst du beim Raum unter „Messwerte“"), scene: tr("Ausgewählte Lichtszenen"), media_player: tr("Lautsprecher und Fernseher mit Bedienung"), lock: tr("Lässt sich nur abschließen, nicht öffnen"), vacuum: tr("Roboter, deren Station in diesem Raum steht"), switch: tr("Ausschalten erst nach Rückfrage") },
  cards: { light: tr("Anzahl der eingeschalteten Lichter"), cover: tr("Anzahl der offenen Rollläden"), climate: tr("Anzahl der beheizten Räume"), motion: tr("Belegte Räume"), binary_sensor: tr("Was gerade offen ist"), media_player: tr("Laufende Musik und Fernseher"), camera: tr("Aktuelle Bilder aller Kameras"), vacuum: tr("In der Station oder unterwegs"), events: tr("Nächster Termin aus deinen Kalendern"), todo: tr("Offene Einträge deiner Listen"), smoke: tr("Ausgeschaltet erscheint die Karte nur bei Rauch oder einer Störung") } };

// Derselbe Text wie in der Datei LICENSE (durch Test abgesichert)
const LICENSE = [
  "MIT License",
  "Copyright (c) 2026 Thomas Lang",
  "Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the \"Software\"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:",
  "The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.",
  "THE SOFTWARE IS PROVIDED \"AS IS\", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE."
];

export function makeSettings(H) {
  const { esc, ico, label, kindOf, KINDS, DEAD, CLEAN_DE, SAVER_COLORS, SAVER_PARTS, VERSION } = H;
  const name = (a, id) => a._hass.states[id]?.attributes.friendly_name || id;
  const ids = (a, dom) => Object.keys(a._hass.states).filter((i) => i.startsWith(dom + ".")).sort((x, y) => name(a, x).localeCompare(name(a, y), LOC));

  /* ---- Bausteine ---- */
  const grp = (title, body, hint) => `<section class="sg" data-key="${esc("sg-" + (title || hint || ""))}">${title ? `<h3>${esc(title)}</h3>` : ""}${body ? `<div class="box2">${body}</div>` : ""}${hint ? `<p class="hint">${hint}</p>` : ""}</section>`;
  const text = (t, sub) => `<span class="tx"><b>${esc(t)}</b>${sub ? `<small>${esc(sub)}</small>` : ""}</span>`;
  const toggle = (t, sub, on, data, off) => `<div class="sr" data-key="${esc(data + t)}">${text(t, sub)}<button class="sw${on ? " on" : ""}" role="switch" aria-checked="${!!on}" aria-label="${esc(t)}" ${data}${off ? " disabled" : ""}><i></i></button></div>`;
  const opts = (list, cur) => list.map(([v, t]) => `<option value="${esc(v)}"${String(v) === String(cur ?? "") ? " selected" : ""}>${esc(t)}</option>`).join("");
  /* Auswahl, ueberall gleich:
     Farben und Materialien = Farbfelder (swatch), kurze Listen = Tasten (pick),
     nur lange Listen und Geraetelisten = Dropdown (drop). "select" entscheidet selbst. */
  const direct = (data) => `data-act="choose" ${data.replace('data-act="', 'data-do="')}`;
  const pick = (t, sub, id, list, cur, data) => `<div class="sr ch" data-key="${esc(id)}">${text(t, sub)}<div class="seg" id="${esc(id)}" role="radiogroup" aria-label="${esc(t)}">${list.map(([v, n]) => { const on = cur !== null && String(v) === String(cur ?? ""); return `<button class="opt${on ? " on" : ""}" role="radio" aria-checked="${on}" ${direct(data)} data-val="${esc(v)}">${esc(n)}</button>`; }).join("")}</div></div>`;
  // list: [Wert, Name, CSS-Farbe, Klasse, Symbol]; own = eigene Farbe erlauben
  const swatch = (t, sub, id, list, cur, data, own) => { const hit = list.find(([v]) => String(v) === String(cur ?? ""));
    return `<div class="sr col" data-key="${esc(id)}">${text(t, [hit ? hit[1] : own ? tr("Eigene Farbe") : "", sub].filter(Boolean).join(". "))}<div class="seg sws" id="${esc(id)}" role="radiogroup" aria-label="${esc(t)}">${list.map(([v, n, css, cls, icon]) => `<button class="sq${cls ? " " + cls : ""}${icon ? " sy" : ""}${hit?.[0] === v ? " on" : ""}" role="radio" aria-checked="${hit?.[0] === v}" aria-label="${esc(n)}" title="${esc(n)}" style="background-color:${css}" ${direct(data)} data-val="${esc(v)}">${icon ? ico(icon) : ""}</button>`).join("")}${own ? `<input type="color" class="sq${hit ? "" : " on"}" id="${esc(id)}-own" aria-label="${tr("Eigene Farbe")}" title="${tr("Eigene Farbe")}" ${data} value="${esc(typeof own === "string" && hit ? own : cur)}">` : ""}</div></div>`; };      // own = true oder Farbe, mit der die freie Auswahl beginnt
  const select = (t, sub, id, list, cur, data) => (list.length <= 10 && list.reduce((n, [, x]) => n + String(x).length + 4, 0) <= 130 ? pick : drop)(t, sub, id, list, cur, data);
  const drop = (t, sub, id, list, cur, data) => `<label class="sr" data-key="${esc(id)}">${text(t, sub)}<select id="${esc(id)}" ${data}>${opts(list, cur)}</select></label>`;
  const link = (icon, t, sub, value, path) => `<button class="sr go2" data-key="${esc("go-" + path)}" data-act="spage" data-id="${esc(path)}"><span class="ic">${ico(icon)}</span>${text(t, sub)}<span class="val">${esc(value || "")}</span>${ico("mdi:chevron-right")}</button>`;
  const cfg = (id) => `data-act="cfg" data-id="${id}"`;
  const inList = (field, id) => `data-act="inlist" data-k="${field}" data-id="${esc(id)}"`;
  const filterBox = (a, key, n) => n > 10 ? `<div class="sr"><input class="flt" id="flt-${esc(key)}" type="search" data-flt="${esc(key)}" placeholder="${tr("Suchen")}" aria-label="${tr("Suchen")}" value="${esc(a._flt?.[key] || "")}"></div>` : "";
  const match = (a, key, s) => s.toLowerCase().includes((a._flt?.[key] || "").toLowerCase());
  // Liste mit Reihenfolge: erst die sichtbaren (sortierbar), dann die ausgeblendeten
  const ordered = (all, cur, scope, hint = {}) => [...cur.filter((k) => all[k]), ...Object.keys(all).filter((k) => !cur.includes(k))].map((k) => {
    const i = cur.indexOf(k), on = i >= 0, d = `data-k="${esc(scope)}" data-id="${k}"`;
    return `<div class="sr" data-key="o-${k}">${text(all[k], hint[k])}${on ? `<button class="rb" data-act="smove" ${d} data-v="-1" aria-label="${tr("{0} nach oben", esc(all[k]))}"${i ? "" : " disabled"}>${ico("mdi:arrow-up")}</button><button class="rb" data-act="smove" ${d} data-v="1" aria-label="${tr("{0} nach unten", esc(all[k]))}"${i < cur.length - 1 ? "" : " disabled"}>${ico("mdi:arrow-down")}</button>` : ""}
      <button class="sw${on ? " on" : ""}" role="switch" aria-checked="${on}" aria-label="${esc(all[k])}" data-act="sset" ${d}><i></i></button></div>`;
  }).join("");
  const flags = (all, cur, scope, hint = {}) => Object.entries(all).map(([k, t]) => toggle(t, hint[k], cur.includes(k), `data-act="sset" data-k="${esc(scope)}" data-id="${k}"`)).join("");
  const TILE_NOTE = tr("Es erscheint nur, was der Raum auch hat.");

  // Alle Fenster- und Tuerkontakte in sichtbaren Raeumen
  const contacts = (a) => a._m.visible.flatMap((r) => r.of("binary_sensor"));

  /* Angaben auf den Namensschildern. Dieselben Bausteine stehen beim Dashboard unter "Haus" und im
     Grundriss unter "Namen". signAll = alle Schilder, signRoom = eigene Wahl fuer einen Raum (rooms.<Raum>.sign). */
  const signAll = (a, k, where) => (a._cfg.sign_text === "wert" ? grp(tr("Angaben unter dem Namen") + where, pick(tr("Anzahl der Angaben"), tr("Höchstens so viele stehen gleichzeitig auf einem Label"), k + "-scount", [[1, "1"], [2, "2"], [3, "3"]], a._cfg.sign_count, cfg("sign_count")) + ordered(SIGN_INFO, a._cfg.sign_show, "sign_show", HINT.sign), tr("Es erscheint nur, was gerade zutrifft. Die Reihenfolge bestimmt, was Vorrang hat.")) : "") +
    (a._cfg.sign_text !== "keine" ? grp(tr("Symbole neben dem Namen") + where, flags(SIGN_ICONS, a._cfg.sign_icons, "sign_icons", HINT.signicon)) : "");
  // Messwerte eines Raums: die der Solaranlage aus dem Energie-Dashboard, dann nach Namen. first = gewaehlte ganz oben
  function valuesOf(a, r, first) {
    const c = a._cfg, src = H.energy(a), sun = src ? [...src.power.solar.flat(2), ...src.sol] : [], rank = (i) => (first && c.sensors[i] ? 0 : sun.includes(i) ? 1 : 2);
    return Object.keys(a._hass.states).filter((i) => /^(sensor|binary_sensor)\./.test(i) && a._areaOf(i) === r.area_id && !a._hass.entities[i]?.hidden && !kindOf(a._hass, i) && (!a._hass.entities[i]?.entity_category || c.sensors[i]))
      .sort((x, y) => rank(x) - rank(y) || label(a._hass, x, r).localeCompare(label(a._hass, y, r), LOC));
  }
  function signRoom(a, r) {
    const own = a._cfg.rooms[r.area_id]?.sign, e = esc(r.area_id), c = a._cfg, l = own?.includes("value") ? valuesOf(a, r) : [];
    return grp(tr("Angaben für ") + r.name, toggle(tr("Eigene Auswahl für diesen Raum"), own ? "" : tr("Ausgeschaltet gilt die Auswahl für alle Raumlabel"), !!own, `data-act="sown" data-k="sign" data-id="${e}"`) + (own ? ordered(SIGN_INFO, own, `rooms/${r.area_id}/sign`, { ...HINT.sign, value: tr("Welche Werte das sind, wählst du weiter unten") }) : ""),
      own ? tr("Es erscheint alles, was zutrifft, höchstens drei Angaben. Gilt für alle Endgeräte.") : "") +
      (l.length ? grp(tr("Messwerte für ") + r.name, l.map((i) => toggle(label(a._hass, i, r), a._value(i), c.sensors[i] === "kachel", `data-act="svalue" data-e="${esc(i)}"`)).join(""), tr("Diese Messwerte stehen auch auf der Kachel und im geöffneten Raum.") + (a._hasPv(r) || H.solarIn(a, r) ? tr(" Ohne Auswahl erscheint die aktuelle Solarleistung.") : "")) : "");
  }

  // Raum-Editor und Grundriss (editor.js) nutzen dieselben Bausteine
  const editor = H.makeEditor(H, { grp, text, select, pick, swatch, drop, signAll: (...x) => signAll(...x), signRoom: (...x) => signRoom(...x) });
  const dev = H.makeDevices(H, { grp, text, toggle, link });      // eigene Einstellungen je Geraet (geraete.js)
  const bk = H.makeBackup(H, { grp, text, toggle }, dev);         // Export und Import (sicherung.js)

  const auto = H.makeAutomations(H, { grp, text, toggle, link, pick, drop });      // Regeln fuer Rolllaeden (automationen.js)

  const akku = H.makeBattery(H, { grp, text, pick });                               // Akku nach Prognose (akku.js)
  const rules = H.makeRules(H, { grp, text, toggle, link, pick, drop });            // Licht bei Bewegung und Reinigungsplan (regeln.js)

  /* ---- Navigation ---- */
  /* Bereiche: [Kennung, Symbol, Name, Inhalt in Worten, Seiten]. Tablet: Bereiche links, Seiten als Reiter oben.
     iPhone: Bereich -> Seite. Seite: [Kennung, Symbol, Name, Wert, nur zeigen wenn]. Die Kennungen stehen auch in PAGES.
     Tablet und iPhone haben dieselben Seiten: "t_..." = Tablet und PC, "m_..." = iPhone. Ihre Werte sind getrennt. */
  const L = (k, f) => (a) => a._with(k === "m" ? "phone" : "tablet", () => f(a));
  const board = (k) => [
    [k + "_start", "mdi:home-outline", tr("Start"), L(k, (a) => a._cfg.start === "haus" ? tr("Haus") : a._m.floors.find((f) => f.floor_id === a._cfg.start_floor)?.name || tr("Erste Etage"))],
    [k + "_haus", "mdi:home-city-outline", tr("Haus und Etagen"), L(k, (a) => a._cfg.floor_view === "kacheln" ? tr("Kacheln") : tr("Grundriss"))],
    [k + "_raum", "mdi:format-list-bulleted", tr("Raumansicht"), L(k, (a) => tr("{0} Bereiche", a._cfg.detail_show.length))],
    [k + "_label", "mdi:label-outline", tr("Raumlabel"), L(k, (a) => ({ wert: tr("Name und Angaben"), name: tr("Nur Name"), keine: tr("Aus") })[a._cfg.sign_text])],
    [k + "_leiste", "mdi:view-agenda-outline", k === "m" ? tr("Status") : tr("Seitenleiste"), L(k, (a) => tr("{0} von {1}", a._cfg.cards.length, Object.keys(CARDS).length))],
    [k + "_kopf", "mdi:dock-top", tr("Kopf und Reiter"), L(k, (a) => ["energy", "media"].filter((x) => a._cfg[x]).length ? "" : tr("Nur Räume"))]];
  /* Gliederung nach Vorgabe des Nutzers (01.01.2027): 1 Allgemein, 2 alles Optische (Alles > Etagen > Räume),
     3 Räume und Geräte samt Szenen, 4 Endgeräte mit ihrer Darstellung, 5 Automationen, 6 Sicherheit, 7 Energie, 8 System.
     "Endgeräte" besteht aus drei Gruppen, zwischen denen eine eigene Reihe umschaltet (DEVS). */
  const DEVS = [["t_", "mdi:tablet", tr("Tablet und PC")], ["m_", "mdi:cellphone", tr("iPhone")], ["d_", "mdi:tablet-cellphone", tr("Dieses Gerät")]], isDev = (g) => DEVS.some((x) => x[0] === g?.[0]);
  const END = ["mdi:tablet-cellphone", tr("Endgeräte"), tr("Ansichten für Tablet, PC und iPhone")];
  // Kennungen bis 0.54: die Seiten sind zusammengelegt
  const MOVED = { haus: "grundriss", standard: "ganz", waende: "ganz", boeden: "ganz", t_etage: "t_haus", m_etage: "m_haus", t_status: "t_leiste", m_status: "m_leiste" };
  const NAV = [
    ["allgemein_", "mdi:tune-variant", tr("Allgemein"), tr("Titel, Wetter, Farben, Personen, Kalender"), [
      ["allgemein", "mdi:tune-variant", tr("Titel und Wetter"), (a) => a._cfg.title], ["aussehen", "mdi:theme-light-dark", tr("Farben"), (a) => H.ACCENTS[a._cfg.accent] || tr("Eigene")],
      ["personen", "mdi:account-multiple", tr("Personen"), (a) => String(a._persons().length)],
      ["kalender", "mdi:calendar", tr("Kalender"), (a) => a._cfg.calendars.length ? tr("{0} gewählt", a._cfg.calendars.length) : tr("Keiner")], ["listen", "mdi:cart-outline", tr("Listen"), (a) => a._cfg.todo_lists.length ? tr("{0} gewählt", a._cfg.todo_lists.length) : tr("Keine")]]],
    ["gestaltung", "mdi:sofa-outline", tr("Grundriss und Einrichtung"), tr("Räume anordnen, Wände, Böden und Möbel"), [
      ["ganz", "mdi:home-outline", tr("Ganzes Haus")], ["grundriss", "mdi:floor-plan", tr("Etagen")], ["einrichten", "mdi:sofa-outline", tr("Räume")]]],
    ["geraete", "mdi:devices", tr("Räume und Geräte"), tr("Sichtbare Räume, Geräte, Szenen und Sensoren"), [
      ["raeume", "mdi:floor-plan", tr("Räume"), (a) => tr("{0} sichtbar", a._m.visible.length)],
      ["szenen", "mdi:palette-outline", tr("Szenen"), (a) => { const l = a._m.rooms.flatMap((r) => scenesOf(a, r)); return tr("{0} von {1}", l.filter((i) => !a._cfg.hidden_entities.includes(i)).length, l.length); }, (a) => a._m.rooms.some((r) => scenesOf(a, r).length)],
      ["klassen", "mdi:shape-outline", tr("Gerätearten"), (a) => a._cfg.hidden_kinds.length ? tr("{0} ausgeblendet", a._cfg.hidden_kinds.length) : tr("Alle")],
      ["medien", "mdi:speaker", tr("Medien"), (a) => H.media().value(a)],
      ["fenster", "mdi:window-open-variant", tr("Kontakte"), (a) => { const n = contacts(a).filter((i) => a._isOn(i) && (a._cfg.inner_doors || a._openKind(i) !== "zimmertuer")).length; return n ? tr("{0} offen", n) : tr("Alles zu"); }],
      ["kameras", "mdi:cctv", tr("Kameras"), (a) => { const n = new Set(a._m.visible.flatMap((r) => r.of("camera"))).size; return n ? String(n) : tr("Keine"); }]]],
    ["t_", ...END, [...board("t"),
      ["schoner", "mdi:clock-outline", tr("Bildschirmschoner"), (a) => a._cfg.saver_minutes ? tr("nach {0} min", a._cfg.saver_minutes) : tr("Aus")],
      ["wandpanel", "mdi:motion-sensor", tr("Wandpanel"), (a) => H.WP.value(a)]]],
    ["m_", ...END, board("m")],
    ["d_", ...END, [["geraet", "mdi:tablet-cellphone", tr("Dieses Gerät"), (a) => dev.owns(a) ? tr("Eigene") : tr("Wie alle")]]],
    ["auto", "mdi:window-shutter-auto", tr("Automationen"), tr("Beschattung, Licht, Reinigung, Urlaub"), [
      ["rolllaeden", "mdi:window-shutter-auto", tr("Beschattung"), (a) => auto.status(a), (a) => auto.covers(a).length],
      ["licht", "mdi:lightbulb-auto-outline", tr("Licht"), (a) => rules.lightStatus(a), (a) => rules.lightCount(a)],
      ["urlaub", "mdi:home-clock-outline", tr("Anwesenheit simulieren"), (a) => rules.awayStatus(a)],
      ["putzplan", "mdi:calendar-clock", tr("Reinigungsplan"), (a) => rules.planStatus(a), (a) => rules.planCount(a)], ["reinigung", "mdi:robot-vacuum", tr("Reinigung")]]],
    ["schutz", "mdi:shield-home-outline", tr("Sicherheit"), tr("Rauchmelder, Alarm und Durchsagen"), [
      ["rauch", "mdi:smoke-detector-variant", tr("Rauchmelder"), (a) => H.SM.status(a)]]],
    ["strom", "mdi:lightning-bolt-outline", tr("Energie"), tr("Speicher, Solarüberschuss, Strompreis"), [
      ["speicher", "mdi:home-battery-outline", tr("Speicher"), (a) => akku.value(a), (a) => akku.section(a)],
      ["ueberschuss", "mdi:solar-power-variant-outline", tr("Überschuss"), (a) => H.SU.value(a), (a) => H.energy(a)?.sol.length],
      ["preis", "mdi:currency-eur", tr("Preis und Quellen"), (a) => (a._cfg.energy_price ? tr("{0} ct", H.num(a._cfg.energy_price * 100, 2)) : "")]]],
    ["system", "mdi:cog-outline", tr("System"), tr("Einrichtung, Sicherung und Version"), [
      ["sicherung", "mdi:content-save-outline", tr("Export und Import")], ["einrichtung", "mdi:clipboard-check-outline", tr("Einrichtung")], ["info", "mdi:information-outline", tr("Über Easy-Home-Panel"), () => VERSION]]],
  ];
  const scenesOf = (a, r) => r.own.filter((i) => kindOf(a._hass, i) === "scene");
  const pagesOf = (a, area) => area[4].filter((n) => !n[4] || n[4](a));
  const areaOf = (root) => NAV.find((g) => g[4].some((n) => n[0] === root));
  const KIND_ICONS = { light: "mdi:lightbulb-outline", cover: "mdi:window-shutter", climate: "mdi:radiator", scene: "mdi:palette-outline", media_player: "mdi:speaker", vacuum: "mdi:robot-vacuum", lock: "mdi:lock-outline",
    camera: "mdi:cctv", motion: "mdi:motion-sensor", binary_sensor: "mdi:window-open-variant", switch: "mdi:power-socket-de" };

  /* ---- Seiten ---- */
  const PAGES = {
    rolllaeden: auto.listPage, licht: rules.lightList, urlaub: rules.awayPage, putzplan: rules.planList,
    geraet: dev.devicePage, sicherung: bk.page,
    einrichtung: (a) => { const open = wiz.checks(a).filter((c) => c.state === "warn" || c.state === "bad").length;
      return [tr("Einrichtung"), tr("Prüfe die Voraussetzungen in Home Assistant oder geh die Einrichtung noch einmal Schritt für Schritt durch."), grp("", [["pruefung", "mdi:clipboard-check-outline", tr("Prüfung der Voraussetzungen"), open ? tr("Offene Punkte: {0}", open) : tr("Alles bereit")], ["start", "mdi:auto-fix", tr("Einrichtungs-Assistent"), tr("Deine Einstellungen bleiben erhalten")]].map(([id, ic, t, s]) =>
        `<button class="sr go2" data-act="wzstep" data-id="${id}"><span class="ic">${ico(ic)}</span>${text(t, s)}${ico("mdi:chevron-right")}</button>`).join(""))]; },
allgemein: (a) => [tr("Titel und Wetter"), tr("Überschrift, Wetterquelle und Startseite."), grp("", `<label class="sr">${text(tr("Titel"), tr("Überschrift oben links im Dashboard"))}<input id="f-title" ${cfg("title")} maxlength="60" value="${esc(a._cfg.title)}"></label>` +
      select(tr("Wetter"), tr("Quelle für Temperatur und Vorhersage"), "f-weather", [["", tr("Automatisch")], ...ids(a, "weather").map((i) => [i, name(a, i)])], a._cfg.weather, cfg("weather"))) +
      (a._cfg.start_panel == null ? "" : grp("Home Assistant", toggle(tr("Easy-Home-Panel als Startseite für alle"), a._cfg.start_panel ? tr("Home Assistant öffnet für alle Benutzer Easy-Home-Panel") : tr("Zurzeit ist eine andere Startseite eingestellt"), a._cfg.start_panel, 'data-act="startall"'),
        tr("Ersetzt auch eine eigene Startseite im Benutzerprofil. Beim Ausschalten gelten wieder die früheren Startseiten."))) ],

    /* ---- Dashboards: dieselben Seiten fuer Tablet/PC (t) und iPhone (m) ---- */
    ...Object.fromEntries(["t", "m"].flatMap((k) => { const phone = k === "m", put = (n, f) => [`${k}_${n}`, L(k, f)], bool = (id) => `data-act="sbool" data-k="${id}"`; return [
      put("start", (a) => { const c = a._cfg, r = (v, t, s) => `<button class="radio${c.start === v ? " on" : ""}" role="radio" aria-checked="${c.start === v}" data-act="sval" data-k="start" data-v="${v}"><i></i>${text(t, s)}</button>`;
        return [tr("Start"), phone ? tr("Diese Ansicht erscheint beim Öffnen der App.") : tr("Diese Ansicht erscheint beim Öffnen, nach dem Bildschirmschoner und nach einer Pause."),
          grp(tr("Startansicht"), `<div class="sr col" role="radiogroup" aria-label="${tr("Startansicht")}">${r("haus", tr("Haus"), tr("Alle Etagen auf einen Blick"))}${r("raeume", tr("Eine Etage"), tr("Nur die Räume einer Etage"))}</div>` +
            (c.start === "raeume" ? select(tr("Welche Etage"), "", k + "-sfloor", [["", tr("Erste Etage")], ...a._m.floors.map((f) => [f.floor_id, f.name])], c.start_floor, cfg("start_floor")) : "")) +
          (phone ? "" : grp(tr("Automatische Rückkehr"), select(tr("Zurück zur Startansicht"), tr("Nach dieser Zeit ohne Berührung. Geöffnete Räume schließen sich dabei."), "f-idle", [[0, tr("Nie")], ...[1, 2, 5, 10].map((n) => [n, tr("nach {0} min", n)])], c.idle_minutes, cfg("idle_minutes")))) ]; }),
      put("haus", (a) => { const c = a._cfg, tiles = c.floor_view === "kacheln";
        return [tr("Haus und Etagen"), phone ? tr("Der Reiter „Haus“: zuerst alle Etagen, nach einem Tipp eine einzelne Etage mit ihrer Raumliste.") : tr("Der große Bereich links: im Reiter „Haus“ alle Etagen, in den übrigen Reitern je eine Etage."), editor.housePart(a) +
          grp(tr("Etage"), select(tr("Darstellung"), tiles ? tr("Jeder Raum als eigene Kachel") : phone ? tr("Die ganze Etage als ein Bild, darunter die Raumliste") : tr("Die ganze Etage als ein Bild"), k + "-fview", [["plan", tr("Grundriss")], ["kacheln", tr("Kacheln")]], c.floor_view, cfg("floor_view")) +
            (phone ? select(tr("Kacheln pro Zeile"), tiles ? "" : tr("Für Etagen, die als Kacheln erscheinen"), "f-colsp", [1, 2, 3].map((n) => [n, String(n)]), c.columns_phone, cfg("columns_phone")) : select(tr("Kacheln pro Zeile"), tiles ? tr("„Automatisch“ nutzt den Platz am besten aus") : tr("Für Etagen, die als Kacheln erscheinen. „Automatisch“ nutzt den Platz am besten aus."), "f-cols", [[0, tr("Automatisch")], ...[1, 2, 3, 4, 5, 6].map((n) => [n, String(n)])], c.columns, cfg("columns"))), tr("Solange die Räume einer Etage nicht angeordnet sind, erscheinen sie als Kacheln.")) +
          grp(phone ? tr("Inhalt der Kacheln und der Raumliste") : tr("Inhalt der Kacheln"), flags(TILE_INFO, c.tile_show, "tile_show", HINT.tile), TILE_NOTE) +
          grp(tr("Schnelltasten"), flags(TILE_BUTTONS, c.tile_show, "tile_show", HINT.tile)) +
          grp(tr("Haushaltsgeräte"), toggle(tr("Waschmaschine und Spülmaschine"), tr("Zustand und Restzeit, auch in der Raumansicht"), c.machines, bool("machines")) + toggle(tr("Restzeit im Raumbild"), tr("Als Hinweis über dem Gerät"), c.badges, bool("badges"))) + grp("", "", tr("Für einen einzelnen Raum änderst du das unter Räume und Geräte > Räume > Raum > „Ansicht“."))]; }),
      put("raum", (a) => [tr("Raumansicht"), phone ? tr("Was ein geöffneter Raum zeigt und zur Bedienung anbietet.") : tr("Was ein geöffneter Raum zur Bedienung anbietet."), grp(tr("Abschnitte und Reihenfolge"), ordered(DETAIL, a._cfg.detail_show, "detail_show", HINT.detail), `${tr("{0} Einzelne Geräte blendest du im geöffneten Raum mit der Taste oben rechts aus.", TILE_NOTE)}`) +
        (phone ? "" : grp(tr("Seitenleiste"), toggle(tr("Raumbild über der Bedienung"), tr("Kleines Raumbild oben in der Seitenleiste"), a._cfg.side_picture, bool("side_picture"))))]),
      put("label", (a) => [tr("Raumlabel"), tr("Der Raumname im Bild, im ganzen Haus und im Grundriss einer Etage."),
        grp("", pick(tr("Label"), { wert: tr("Raumname, darunter die ausgewählten Angaben"), name: tr("Nur der Raumname, das Bild wirkt ruhiger"), keine: tr("Keine Raumlabel") }[a._cfg.sign_text], k + "-sign", [["wert", tr("Name und Angaben")], ["name", tr("Nur Name")], ["keine", tr("Nichts")]], a._cfg.sign_text, cfg("sign_text")) +
          pick(tr("Anwesenheit"), a._cfg.presence === "figur" ? tr("Figur im Raumbild") : tr("Personensymbol im Raumlabel"), k + "-pres", [["schild", tr("Im Label")], ["figur", tr("Als Figur")]], a._cfg.presence, cfg("presence")), tr("Ein Rauchalarm erscheint auch ohne Raumlabel.")) +
        signAll(a, k, "") + grp(tr("Lage der Raumlabel"), a._m.floors.map((f) => editor.level(a, f.floor_id)).filter((f) => f.rooms.length).map((f) => `<button class="sr go2" data-act="splace" data-id="${esc(f.floor_id)}"><span class="ic">${ico("mdi:cursor-move")}</span>${text(f.name)}${ico("mdi:chevron-right")}</button>`).join(""), tr("Öffne eine Etage, um Raumlabel zu verschieben oder einem Raum eigene Angaben zu geben. Die Lage ist auf allen Endgeräten gleich."))]),
      put("leiste", (a) => [phone ? tr("Status") : tr("Seitenleiste"), phone ? tr("Welche Karten der Reiter „Status“ zeigt.") : tr("Was rechts neben dem Bild steht, solange kein Raum geöffnet ist."), grp(phone ? tr("Statuskarten") : tr("Statuskarten"), ordered(CARDS, a._cfg.cards, "cards", HINT.cards), tr("Karten ohne passende Geräte entfallen. Rauch, eine schwache Batterie oder ein fehlender Rauchmelder erscheinen immer ganz oben.")) +
        (phone ? "" : a._m.floors.map((f) => { const own = a._sideKinds(f), all = a._sideItems(f, true), e = esc(f.floor_id);
          return grp(tr("Etage {0}", f.name), pick(tr("Inhalt"), "", "fs-" + f.floor_id, [["haus", tr("Statuskarten")], ["etage", tr("Geräte dieser Etage")]], own.length ? "etage" : "haus", `data-act="fsmode" data-id="${e}"`) +
            (own.length ? all.map(([x]) => toggle(SIDE[x], "", own.includes(x), `data-act="fskind" data-id="${e}" data-k="${x}"`)).join("") : ""), own.length ? (all.some(([x]) => own.includes(x)) ? tr("Diese Geräte bedienst du direkt in der Seitenleiste.") : tr("Auf dieser Etage gibt es keines der gewählten Geräte, deshalb erscheinen die Statuskarten.")) : ""); }).join(""))]),
      put("kopf", (a) => { const s = H.energy(a), c = a._cfg, P = [["head_solar", tr("Solar"), tr("Aktuelle Solarleistung"), "solar"], ["head_grid", tr("Netz"), tr("Bezug oder Einspeisung"), "grid"], ["head_batt", tr("Speicher"), tr("Leistung und Ladestand"), "batt"]].filter(([, , , p]) => s?.power[p].length || p === "batt" && s?.soc.length);
        return [tr("Kopf und Reiter"), phone ? tr("Die Kopfzeile und zusätzliche Reiter in der Leiste unten.") : tr("Die Kopfzeile oben rechts und zusätzliche Reiter neben den Etagen."),
          grp(tr("Zusätzliche Reiter"), toggle(tr("Energie"), tr("Verbrauch, Solarstrom und Speicher. Dafür muss in Home Assistant das Energie-Dashboard eingerichtet sein."), c.energy, bool("energy")) + toggle(tr("Medien"), tr("Alle Lautsprecher und Fernseher mit Musikauswahl"), c.media, bool("media"))) +
          (P.length ? grp(tr("Energie in der Kopfzeile"), P.map(([id, t, x]) => toggle(t, x, c[id], bool(id))).join(""), tr("Ein Tipp auf einen Wert öffnet die Energieübersicht.")) : "")]; }),
    ]; })),
    medien: (a) => H.media().page(a, { grp, text, pick }),

    // Alles = gilt fuer das ganze Haus
    ganz: (a) => { const std = editor.stdPage(a), part = (t, p) => `<div class="part"><h3>${t}</h3>${p ? `<p class="lead">${p}</p>` : ""}</div>`;
      return [tr("Ganzes Haus"), tr("Grundwerte für alle Räume. Was du bei einem einzelnen Raum festlegst, hat Vorrang."),
        part(tr("Wände")) + grp("", editor.wallPart(a) + toggle(tr("Wände kleiner Räume absenken"), tr("Sonst wirken sie im Verhältnis zu hoch"), a._cfg.wall_fit, 'data-act="sbool" data-k="wall_fit"'), tr("Fenster, Türen und Wandleuchten passen sich der Höhe an. Einzelne Wände änderst du unter „Räume“.")) + editor.wallColor(a) +
        part(tr("Böden")) + grp("", editor.floorPart(a), tr("Gilt für Räume ohne eigenen Boden. Balkon und Terrasse behalten ihren.")) +
        part(std[0], std[1]) + std[2]]; },
    grundriss: (a) => { const L = [...(editor.level(a, editor.ROOF).rooms.length ? [editor.level(a, editor.ROOF)] : []), ...a._m.floors.map((f) => editor.level(a, f.floor_id)).filter((f) => f.rooms.length)], zone = editor.housePage(a);
      return [tr("Etagen"), tr("Lege fest, welche Räume auf einer Etage liegen und wo."), grp(tr("Grundriss der Etagen"), L.map((f) => link(f.roof ? "mdi:home-roof" : "mdi:floor-plan", f.name, f.rooms.some((r) => a._cfg.plan[r.area_id]) ? tr("Von dir angeordnet") : tr("Automatisch angeordnet"), `${f.rooms.length} ${f.rooms.length === 1 ? tr("Raum") : tr("Räume")}`, "grundriss/" + f.floor_id)).join(""),
        tr("Öffne eine Etage, um Räume und Raumlabel zu verschieben.")) + `<div class="part"><h3>${zone[0]}</h3><p class="lead">${zone[1]}</p></div>` + zone[2]]; },

    // Alle Raeume als Bild, ein Tipp oeffnet den Raum-Editor
    einrichten: (a) => [tr("Räume"), tr("Tippe auf einen Raum, um Form, Größe, Möbel, Fenster und Türen festzulegen."), a._m.floors.map((f) => `<section class="sg" data-key="ein-${esc(f.floor_id)}"><h3>${esc(f.name)}</h3><div class="rpics">${f.rooms.map((r) =>
      `<button data-key="er-${esc(r.area_id)}" data-act="spage" data-id="einrichten/${esc(r.area_id)}">${H.R.roomPicture("ein_" + r.area_id, a._look(r), a._info(r))}<b>${esc(r.name)}</b><small>${a._cfg.looks[r.area_id] ? tr("Eingerichtet") : tr("Vorlage")}</small></button>`).join("")}</div></section>`).join("")],

    // Szenen: ein Eintrag je Raum, die Auswahl steht beim Raum
    szenen: (a) => [tr("Szenen"), tr("Öffne einen Raum, um seine Szenen auszuwählen."), grp("", a._m.rooms.map((r) => [r, scenesOf(a, r)]).filter(([, l]) => l.length).map(([r, l]) => { const n = l.filter((i) => !a._cfg.hidden_entities.includes(i)).length;
      return link(r.icon || "mdi:palette-outline", r.name, n === l.length ? tr("Alle sichtbar") : n ? tr("{0} von {1} sichtbar", n, l.length) : tr("Keine sichtbar"), String(n), `raeume/${r.area_id}/szenen`); }).join(""), a._cfg.hidden_kinds.includes("scene") ? tr("Szenen sind unter „Gerätearten“ zurzeit ganz ausgeblendet. ") : "")],

    // Ganze Geraetearten aus dem Panel nehmen
    klassen: (a) => { const all = a._m.allFloors.flatMap((f) => a._m.rooms.filter((r) => r.floor_id === f.floor_id)), n = (k) => all.map((r) => r.own.filter((i) => kindOf(a._hass, i) === k).length).filter(Boolean);
      const rows = Object.entries(KINDS).map(([k, t]) => [k, t, n(k)]).filter(([k, , c]) => c.length || a._cfg.hidden_kinds.includes(k));
      return [tr("Gerätearten"), tr("Blende ganze Gerätearten überall in Easy-Home-Panel aus."),
        grp("", rows.map(([k, t, c]) => { const on = !a._cfg.hidden_kinds.includes(k), sum = c.reduce((x, y) => x + y, 0);
          return `<div class="sr" data-key="kl-${k}"><span class="ic">${ico(KIND_ICONS[k])}</span>${text(t, c.length ? tr("{0} {1} in {2} {3}", sum, sum === 1 ? tr("Eintrag") : tr("Einträge"), c.length, c.length === 1 ? tr("Raum") : tr("Räumen")) : tr("Zurzeit nicht vorhanden"))}<button class="sw${on ? " on" : ""}" role="switch" aria-checked="${on}" aria-label="${esc(t)}" ${inList("hidden_kinds", k)}><i></i></button></div>`; }).join(""), tr("In Home Assistant ändert sich nichts, Automationen laufen weiter. Einzelne Geräte blendest du unter „Räume“ aus."))]; },

    aussehen: (a) => [tr("Farben"), "", grp("", `<div class="sr col" role="radiogroup" aria-label="${tr("Farben")}">${[["auto", tr("Nach Sonnenstand"), tr("Hell am Tag, dunkel nach Sonnenuntergang")], ["hell", tr("Immer hell"), ""], ["dunkel", tr("Immer dunkel"), ""]].map(([v, t, s]) =>
      `<button class="radio${a._cfg.theme === v ? " on" : ""}" role="radio" aria-checked="${a._cfg.theme === v}" data-act="sval" data-k="theme" data-v="${v}"><i></i>${text(t, s)}</button>`).join("")}</div>`) +
      grp(tr("Akzentfarbe"), swatch(tr("Farbe"), tr("Für Schalter, Tasten und Hervorhebungen. Zu helle oder dunkle Farben gleicht Easy-Home-Panel an, damit alles lesbar bleibt."), "f-accent", Object.entries(H.ACCENTS).map(([h, n]) => [h, n, h]), a._cfg.accent, cfg("accent"), true)) +
      grp(tr("Hintergrund"), `<div class="tones" role="radiogroup" aria-label="${tr("Hintergrund")}">${Object.entries(H.TONES).map(([k, n]) => { const p = H.palette(a._cfg.accent, k, a._dark()), on = a._cfg.tone === k;
        return `<button class="${on ? "on" : ""}" role="radio" aria-checked="${on}" data-act="sval" data-k="tone" data-v="${k}"><span style="background:${p.bg2}"><i style="background:${p.card}"></i><i style="background:${p.acc}"></i></span>${n}</button>`; }).join("")}</div>`, tr("Gilt für die helle und die dunkle Ansicht. Der Bildschirmschoner hat eine eigene Farbe.")) +
      (a._cfg.accent !== H.DEFAULTS.accent || a._cfg.tone !== H.DEFAULTS.tone ? `<button class="wide" data-act="scolor">${tr("Ausgangsfarben wiederherstellen")}</button>` : "")],

    schoner: (a) => { const c = a._cfg; return [tr("Bildschirmschoner"), tr("Zeigt nach einer Pause Uhrzeit und ausgewählte Inhalte. Der erste Tipp beendet ihn nur und schaltet nichts."),
      grp("", select(tr("Einschalten"), "", "f-saver", [[0, tr("Nie")], ...[1, 2, 3, 5, 10, 15, 30, 60].map((n) => [n, tr("nach {0} min", n)])], c.saver_minutes, cfg("saver_minutes")) +
        swatch(tr("Hintergrund"), tr("Die Schriftfarbe passt sich an"), "f-color", Object.entries(SAVER_COLORS).map(([h, n]) => [h, n, h]), c.saver_color, cfg("saver_color"), true)) +
      grp(tr("Inhalte"), Object.entries(SAVER_PARTS).map(([k, n]) => toggle(n, "", c.saver_show.includes(k), inList("saver_show", k))).join("")) +
      `<button class="wide" data-act="saver">${tr("Vorschau zeigen")}</button>`]; },

    raeume: (a) => [tr("Räume und Geräte"), tr("Blende Räume ein oder aus, ordne sie und öffne ihre Einstellungen."), `<div class="box2 tapinfo"><div class="sr"><span class="ic">${ico("mdi:gesture-tap")}</span>${text(tr("Tippe auf einen Raum"), tr("So kommst du zu seinen Geräten, Szenen, Messwerten und seiner Ansicht"))}</div></div>` + a._m.allFloors.map((f) => {
      const rs = a._m.rooms.filter((r) => r.floor_id === f.floor_id);
      return rs.length ? grp(f.name, rs.map((r, i) => { const vis = !a._cfg.hidden_areas.includes(r.area_id), e = esc(r.area_id), own = a._cfg.rooms[r.area_id];
        return `<div class="sr" data-key="x-${e}"><button class="who" data-act="spage" data-id="raeume/${e}"><span class="ic">${ico(r.icon || "mdi:floor-plan")}</span>${text(r.name, r.empty ? tr("Keine passenden Geräte") : [`${r.all.length} ${r.all.length === 1 ? tr("Eintrag") : tr("Einträge")}`, own?.tile || own?.detail ? tr("eigene Ansicht") : ""].filter(Boolean).join(", "))}<span class="gomore">${tr("Einstellen")}${ico("mdi:chevron-right")}</span></button>
          <button class="rb" data-act="amove" data-id="${e}" data-v="-1" aria-label="${tr("{0} nach oben", esc(r.name))}"${i ? "" : " disabled"}>${ico("mdi:arrow-up")}</button><button class="rb" data-act="amove" data-id="${e}" data-v="1" aria-label="${tr("{0} nach unten", esc(r.name))}"${i < rs.length - 1 ? "" : " disabled"}>${ico("mdi:arrow-down")}</button>
          <button class="sw${vis ? " on" : ""}" role="switch" aria-checked="${vis}" aria-label="${tr("{0} anzeigen", esc(r.name))}" data-act="inlist" data-k="hidden_areas" data-id="${e}"><i></i></button></div>`; }).join("")) : "";
    }).join("") + grp("", "", tr("Neue Bereiche und Geräte aus Home Assistant erscheinen von selbst. Ein Bereich braucht dafür eine Etage."))],

    wandpanel: (a) => H.WP.page(a, { grp, text, toggle, pick, drop, select }),
    rauch: (a) => H.SM.page(a, { grp, text, toggle, pick, select }),
    speicher: (a) => [tr("Speicher"), tr("Schont den Speicher, wenn wenig Sonne erwartet wird."), akku.section(a) || grp("", "", tr("Keine steuerbare Solarbank gefunden."))],
    ueberschuss: (a) => H.SU.page(a, { grp, text, toggle }),
    preis: (a) => { const s = H.energy(a), n = (l) => [...new Set(l)].map((i) => name(a, i)).join(", ") || tr("Nicht eingerichtet");
      const have = s && s.imp.length + s.sol.length;
      return [tr("Preis und Quellen"), "", (have ? grp(tr("Ersparnis berechnen"), `<label class="sr">${text(tr("Strompreis"), H.haPrice(a) != null ? tr("Leer: Preis aus Home Assistant, zurzeit {0} ct", H.num(H.haPrice(a) * 100, 2)) : tr("Ohne Strompreis zeigt die Energie-Ansicht keine Ersparnis"))}<span class="mtr"><input type="number" inputmode="decimal" step="0.01" min="0" max="200" id="f-eprice" data-act="eprice" value="${a._cfg.energy_price ? +(a._cfg.energy_price * 100).toFixed(4) : ""}" aria-label="${tr("Strompreis in Cent je Kilowattstunde")}"/>${tr("ct je kWh")}</span></label>`,
          tr("Ersparnis = selbst verbrauchter Solarstrom mal Strompreis, auch rückwirkend. Die Stromkosten kommen aus Home Assistant.")) : "") +
        (have ? grp(tr("Datenquellen"), [["mdi:transmission-tower", tr("Netzbezug"), n(s.imp)], ["mdi:transmission-tower-export", tr("Einspeisung"), n(s.exp)], ["mdi:solar-power-variant", tr("Solarstrom"), n(s.sol)], ["mdi:home-battery-outline", tr("Akku"), n([...s.dis, ...s.chg])], ["mdi:power-socket-de", tr("Einzelne Geräte"), `${s.devices.length}`]].map(([i, t, x]) => `<div class="sr"><span class="ic">${ico(i)}</span>${text(t, x)}</div>`).join(""), tr("Die Quellen änderst du im Energie-Dashboard von Home Assistant. Lade Easy-Home-Panel danach neu."))
          : grp("", "", tr("Richte zuerst das Energie-Dashboard in Home Assistant ein, mindestens Netzbezug oder Solarstrom. Danach erscheinen hier die Quellen.")))]; },

    fenster: (a) => {
      const S = a._hass.states, state = (i) => DEAD.includes(S[i].state) ? tr("Nicht erreichbar") : a._isOn(i) ? tr("Offen") : tr("Geschlossen");
      const rooms = a._m.allFloors.flatMap((f) => a._m.rooms.filter((r) => r.floor_id === f.floor_id)).filter((r) => r.all.some((i) => kindOf(a._hass, i) === "binary_sensor"));
      const placed = new Set(rooms.flatMap((r) => r.all)), rest = Object.keys(S).filter((i) => kindOf(a._hass, i) === "binary_sensor" && !placed.has(i) && a._hass.entities[i] && !a._hass.entities[i].hidden);
      return [tr("Kontakte an Fenstern und Türen"), tr("Lege fest, ob ein Kontakt ein Fenster, eine Außentür oder eine Zimmertür überwacht."),
        (rooms.map((r) => grp(r.name, r.all.filter((i) => kindOf(a._hass, i) === "binary_sensor").map((i) => select(label(a._hass, i, r), [state(i), a._cfg.hidden_entities.includes(i) ? "ausgeblendet" : ""].filter(Boolean).join(", "), "ok-" + i, Object.entries(H.OPEN_KINDS), a._openKind(i), `data-act="okind" data-e="${esc(i)}"`)).join(""))).join("") || grp("", "", tr("Kein Fenster- oder Türkontakt in deinen Räumen gefunden.")))
          + grp(tr("Zimmertüren"), `<div class="sr">${text(tr("Als offen melden"), tr("Auch Zimmertüren auf Kacheln und in der Seitenleiste melden"))}<button class="sw${a._cfg.inner_doors ? " on" : ""}" role="switch" aria-checked="${a._cfg.inner_doors}" aria-label="${tr("Zimmertüren als offen melden")}" data-act="sbool" data-k="inner_doors"><i></i></button></div>`, tr("Ausgeschaltet erscheinen Zimmertüren nur im Raumbild und in der Raumansicht.")) +
          (rest.length ? grp(tr("Ohne Raum"), rest.map((i) => `<div class="sr">${text(name(a, i), i)}<span class="val">${state(i)}</span></div>`).join(""), tr("Diese Kontakte erscheinen nicht, weil ihnen in Home Assistant ein Bereich mit Etage fehlt. Zusammenfassungen mehrerer Kontakte brauchen keinen.")) : "")]; },
    personen: (a) => { const S = a._hass.states, P = ids(a, "person"), today = H.isoDay(new Date()), abs = a._cfg.absences;
      return [tr("Personen"), tr("Lege fest, wer oben rechts erscheint und welches Gerät die Anwesenheit erkennt."),
        grp(tr("Personen"), P.map((p) => link("mdi:account", name(a, p), (S[p].attributes.device_trackers || []).map((t) => name(a, t)).join(", ") || tr("Kein Gerät zugeordnet"), a._cfg.hidden_persons.includes(p) ? tr("Ausgeblendet") : a._presence(p), "personen/" + p)).join("") || "", P.length ? "" : tr("In Home Assistant ist noch keine Person angelegt.")) +
        grp(tr("Geplante Abwesenheiten"), abs.map((x, i) => `<div class="sr${x.to < today ? " past" : ""}" data-key="ab-${i}-${esc(x.person + x.from)}">${text(`${name(a, x.person)}${x.text ? `, ${x.text}` : ""}`, tr("{0} bis {1}{2}", H.dayText(x.from), H.dayText(x.to), x.to < today ? tr(", vorbei") : ""))}<button class="rb" data-act="absdel" data-id="${i}" aria-label="${tr("Abwesenheit löschen")}">${ico("mdi:delete-outline")}</button></div>`).join("") +
          (P.length ? `<form class="abs" data-form="absence"><label>${tr("Person")}<select name="person" id="ab-p">${opts(P.map((p) => [p, name(a, p)]), P[0])}</select></label><label>${tr("Anlass")}<input name="text" id="ab-x" maxlength="60" placeholder="${tr("z. B. Urlaub")}" autocomplete="off" value=""></label><label>${tr("Von")}<input type="date" name="from" id="ab-f" required value=""></label><label>${tr("Bis")}<input type="date" name="to" id="ab-t" required value=""></label><button class="wide go">${tr("Abwesenheit eintragen")}</button></form>` : ""),
          tr("Erscheint nur als Hinweis bei der Person. Automationen richten sich nicht danach."))]; },
    reinigung: (a) => { const c = a._cfg, bots = Object.keys(c.clean).filter((v) => a._hass.states[v]);
      if (!bots.length) return [tr("Reinigung"), "", grp("", "", tr("Kein Saugroboter mit Raumzuordnung gefunden. Ordne in Home Assistant beim Roboter die Kartenräume deinen Bereichen zu."))];
      const fans = [...new Set(bots.flatMap((v) => a._choices(v, "fan")))], scripts = ids(a, "script").map((i) => [i, name(a, i)]);
      return [tr("Reinigung"), "", grp(tr("Schnellreinigung"), select(tr("Saugstufe"), "", "f-qfan", [["", tr("Nicht ändern")], ...fans.map((f) => [f, CLEAN_DE.fan[f] || f])], c.quick_fan, cfg("quick_fan")) + select(tr("Durchgänge"), "", "f-qpass", [1, 2, 3].map((n) => [n, tr("{0}-mal", n)]), c.quick_passes, cfg("quick_passes")), tr("Gilt für die Taste „Schnellreinigung“. Ob sie auch auf Kacheln erscheint, wählst du unter Endgeräte > „Haus und Etagen“.")) +
        grp(tr("Bewegung durch den Saugroboter"), select(tr("Bewegung ignorieren"), tr("Solange ein Roboter reinigt"), "f-cmo", [["aus", tr("Nie")], ["raum", tr("Im selben Raum")], ["etage", tr("Auf der ganzen Etage")]], c.clean_motion, cfg("clean_motion")) +
          (c.clean_motion === "aus" ? "" : select(tr("Nachlauf"), tr("So lange noch, nachdem der Roboter den Raum verlassen hat"), "f-cmm", [[0, tr("Keiner")], ...[1, 2, 5, 10].map((n) => [n, tr("{0} min", n)])], c.clean_motion_min, cfg("clean_motion_min")) +
          `<div class="sr">${text(tr("Anwesende weiter anzeigen"), tr("Ein vorher belegter Raum bleibt belegt"))}<button class="sw${c.clean_motion_before ? " on" : ""}" role="switch" aria-checked="${c.clean_motion_before}" aria-label="${tr("Anwesende weiter anzeigen")}" data-act="sbool" data-k="clean_motion_before"><i></i></button></div>`), tr("Betrifft nur die Anzeige. Automationen in Home Assistant reagieren weiter auf jede Bewegung.")) +
        grp(tr("Rücksicht auf eigene Skripte"), bots.map((v) => select(name(a, v), "", "cs-" + v, [["", tr("Kein Skript")], ...scripts], c.clean_scripts[v], `data-act="cscript" data-e="${esc(v)}"`)).join(""), tr("Solange das gewählte Skript läuft, startet Easy-Home-Panel keine Reinigung."))]; },

    kameras: (a) => { const rs = a._m.visible.filter((r) => r.of("camera").length);
      return [tr("Kameras"), tr("Kameras erscheinen in dem Raum, dem sie in Home Assistant zugeordnet sind."),
        grp("", select(tr("Neues Bild"), tr("Solange die Kamera zu sehen ist"), "f-cam", [[0, tr("Nur auf Antippen")], [2, tr("alle 2 s")], [5, tr("alle 5 s")], [10, tr("alle 10 s")], [30, tr("alle 30 s")], [60, tr("jede Minute")]], a._cfg.cam_refresh, cfg("cam_refresh")) +
          `<div class="sr">${text(tr("Akku-Kameras automatisch laden"), tr("Jedes Bild weckt die Kamera und verbraucht Akku"))}<button class="sw${a._cfg.cam_battery ? " on" : ""}" role="switch" aria-checked="${a._cfg.cam_battery}" aria-label="${tr("Akku-Kameras automatisch laden")}" data-act="sbool" data-k="cam_battery"><i></i></button></div>`, tr("Auf Kacheln kommt höchstens einmal pro Minute ein neues Bild. Kamerabilder auf Kacheln schaltest du unter Endgeräte > „Haus und Etagen“ ein.")) +
        (rs.length ? grp(tr("Gefundene Kameras"), rs.flatMap((r) => r.of("camera").filter((i) => r.own.includes(i)).map((i) => `<button class="sr go2" data-act="spage" data-id="raeume/${esc(r.area_id)}"><span class="ic">${ico("mdi:cctv")}</span>${text(name(a, i), r.name)}<span class="val">${DEAD.includes(a._hass.states[i].state) ? tr("Nicht erreichbar") : tr("Bereit")}</span>${ico("mdi:chevron-right")}</button>`)).join("")) : grp("", "", tr("Keine Kamera in deinen Räumen gefunden.")))]; },

    kalender: (a) => { const l = ids(a, "calendar"); return [tr("Kalender"), tr("Wähle die Kalender, deren Termine erscheinen. Gezeigt werden die nächsten 14 Tage."), grp("", l.map((i) => toggle(name(a, i), "", a._cfg.calendars.includes(i), inList("calendars", i))).join(""), l.length ? "" : tr("In Home Assistant ist noch kein Kalender eingerichtet.")) + `<button class="wide" data-act="hago" data-id="/config/integrations/dashboard">${tr("Integrationen in Home Assistant öffnen")}</button>`]; },
    listen: (a) => { const l = ids(a, "todo"); return [tr("Listen"), tr("Wähle die Listen, die erscheinen, zum Beispiel die Einkaufsliste. Einträge kannst du abhaken und ergänzen."), grp("", l.map((i) => toggle(name(a, i), "", a._cfg.todo_lists.includes(i), inList("todo_lists", i))).join(""), l.length ? "" : tr("In Home Assistant gibt es noch keine Liste."))]; },

    info: (a) => { const row = (k, v) => `<div class="sr">${text(k)}<span class="val">${esc(v)}</span></div>`; return [tr("Über Easy-Home-Panel"), "", grp("", row(tr("Version"), VERSION) + row("Home Assistant", a._hass.config?.version || tr("Unbekannt")) + row(tr("Sichtbare Räume"), a._m.visible.length) + row(tr("Sichtbare Geräte"), a._m.visible.reduce((n, r) => n + r.own.filter((i) => kindOf(a._hass, i) !== "scene").length, 0))) +
      grp(tr("Urheber"), row(tr("Idee, Konzept und Entwicklung"), "Thomas Lang") + row(tr("Mit Unterstützung von"), "Claude (Anthropic)")) +
      // freiwillig, schaltet nichts frei. Oeffnet die Seite ausserhalb des Panels
      grp(tr("Unterstützen"), `<a class="sr go2" href="https://buymeacoffee.com/25yytt5yzri" target="_blank" rel="noopener noreferrer" style="color:inherit;text-decoration:none"><span class="ic">${ico("mdi:coffee-outline")}</span>${text(tr("Buy me a coffee"), tr("Öffnet buymeacoffee.com"))}${ico("mdi:chevron-right")}</a>`, tr("Freiwillig. Alle Funktionen bleiben kostenlos, auch ohne Kaffee.")) +
      grp(tr("Lizenz"), row("© 2026 Thomas Lang", tr("MIT-Lizenz")), tr("Du darfst Easy-Home-Panel nutzen, ändern und weitergeben, solange Urheberhinweis und Lizenztext dabei bleiben. Verbindlich ist der englische Text am Ende dieser Seite.")) +
      grp(tr("Haftungsausschluss"), "", tr("Easy-Home-Panel ist ein privates Projekt und wird ohne Gewähr bereitgestellt. Es schaltet echte Geräte wie Licht, Rollläden, Saugroboter und Speicher. Prüfe neue Regeln deshalb selbst und verlasse dich bei Sicherheit, Alarm oder Heizung nicht allein darauf. Für Schäden wird im gesetzlich zulässigen Rahmen nicht gehaftet.")) +
      grp(tr("Marken"), "", tr("Home Assistant, Anker SOLIX, Roborock und andere genannte Namen gehören ihren jeweiligen Inhabern. Easy-Home-Panel steht mit ihnen in keiner Verbindung und wird von ihnen weder geprüft noch unterstützt.")) +
      grp(tr("Zurücksetzen"), "", tr("Setzt Easy-Home-Panel auf den Auslieferungszustand zurück. Der jetzige Stand wird vorher gesichert, Home Assistant bleibt unverändert.")) + `<button class="wide" data-act="sreset">${tr("Alle Einstellungen zurücksetzen")}</button>` + `<section class="sg lic" lang="en" data-key="lic"><h3 lang="de">${tr("Lizenztext")}</h3>${LICENSE.map((t) => `<p class="hint">${esc(t)}</p>`).join("")}</section>`]; },
  };

  function roomPage(a, id, part) {
    const r = a._m.rooms.find((x) => x.area_id === id); if (!r) return null;
    const c = a._cfg, S = a._hass.states, own = c.rooms[id] || {}, admin = `data-act="aset" data-id="${esc(id)}"`;
    const by = (cls) => [["", tr("Automatisch")], ...Object.keys(S).filter((i) => i.startsWith("sensor.") && S[i].attributes.device_class === cls && a._areaOf(i) === id).map((i) => [i, label(a._hass, i, r)])];
    const extra = valuesOf(a, r, true);
    const modeOf = (i) => c.hidden_entities.includes(i) || a._m.extra.has(i) ? "aus" : c.locked_entities.includes(i) ? "sperre" : c.quiet_entities.includes(i) ? "raum" : "an";
    const view = (key, title, all, std) => grp(title, `<div class="sr">${text(tr("Eigene Auswahl für diesen Raum"), own[key] ? "" : tr("Ausgeschaltet gilt die Auswahl unter „Endgeräte“"))}<button class="sw${own[key] ? " on" : ""}" role="switch" aria-checked="${!!own[key]}" aria-label="${tr("{0}: eigene Auswahl", title)}" data-act="sown" data-k="${key}" data-id="${esc(id)}"><i></i></button></div>` +
      (own[key] ? (key === "tile" ? flags(all, own[key], `rooms/${id}/${key}`, HINT.tile) : ordered(all, own[key], `rooms/${id}/${key}`, HINT.detail)) : ""));
    const scenes = r.own.filter((i) => kindOf(a._hass, i) === "scene"), devs = r.own.filter((i) => !scenes.includes(i));      // Szenen haben eine eigene Seite
    /* Szenen: je Gruppe (Hue-Raum oder Zone) ein Schalter fuer alle, darunter jede einzelne */
    const sceneBox = () => H.sceneGroups(S, scenes, r.name, (i) => label(a._hass, i, r)).map((g) => { const on = g.scenes.filter(([i]) => !c.hidden_entities.includes(i)).length, n = g.scenes.length;
      return grp(g.name || tr("Weitere Szenen"), (n > 1 ? `<div class="sr" data-key="sa-${esc(g.name)}">${text(tr("Alle anzeigen"), on === n ? tr("{0} Szenen sichtbar", n) : on ? tr("{0} von {1} sichtbar", on, n) : tr("Keine sichtbar"))}<button class="sw${on === n ? " on" : ""}" role="switch" aria-checked="${on === n}" aria-label="${tr("Alle Szenen {0} anzeigen", esc(g.name))}" data-act="scall" data-e="${esc(g.scenes.map(([i]) => i).join())}"><i></i></button></div>` : "") +
        g.scenes.map(([i, t]) => toggle(t, "", !c.hidden_entities.includes(i), `data-act="mtog" data-e="${esc(i)}"`)).join("")); }).join("") +
      grp("", "", (c.hidden_kinds.includes("scene") ? tr("Szenen sind unter „Gerätearten“ zurzeit ganz ausgeblendet. ") : "") + tr("Ausgeblendete Szenen fehlen nur in Easy-Home-Panel. In Home Assistant und in der Hue-App bleiben sie erhalten."));
    const tabs = [["", tr("Raum")], ["geraete", tr("Geräte")], ...(scenes.length ? [["szenen", tr("Szenen")]] : []), ["ansicht", tr("Ansicht")], ...(extra.length ? [["werte", tr("Messwerte")]] : [])].map(([k, n]) => [k ? `raeume/${id}/${k}` : `raeume/${id}`, n]);
    /* Geraete aus anderen Raeumen: stehen dort weiter und hier zusaetzlich, zum Beispiel eine Lichterkette ueber mehrere Raeume */
    const guests = (c.guests[id] || []).filter((i) => !r.own.includes(i)), from = (i) => a._roomOf(i)?.name || tr("Ohne Raum");
    const free = a._m.rooms.filter((q) => q !== r).flatMap((q) => q.own.filter((i) => H.GUEST_KINDS.includes(kindOf(a._hass, i)) && !guests.includes(i) && !c.hidden_entities.includes(i)).map((i) => [i, `${q.name}: ${label(a._hass, i, q)}`])).sort((x, y) => x[1].localeCompare(y[1], LOC));
    const guestBox = () => grp(tr("Aus anderen Räumen"), guests.map((i) => `<div class="sr" data-key="gu-${esc(i)}">${text(S[i] ? label(a._hass, i, a._roomOf(i)) : i, S[i] ? tr("{0}, gehört zu {1}", KINDS[kindOf(a._hass, i)] || tr("Gerät"), from(i)) : tr("Nicht mehr vorhanden"))}<button class="rb" data-act="gdel" data-id="${esc(id)}" data-e="${esc(i)}" aria-label="${tr("{0} aus {1} entfernen", esc(name(a, i)), esc(r.name))}">${ico("mdi:delete-outline")}</button></div>`).join("") +
      (free.length ? drop(tr("Gerät hinzufügen"), "", "gu-add", [["", tr("Bitte wählen")], ...free], "", `data-act="gadd" data-id="${esc(id)}"`) : ""), tr("Für Geräte, die zu mehreren Räumen gehören, zum Beispiel eine lange Lichterkette. Das Gerät erscheint zusätzlich hier und schaltet mit dem Licht dieses Raums. In Home Assistant ändert sich nichts."));
    const body = part === "szenen" && scenes.length ? sceneBox() : part === "geraete" ? (devs.length ? grp(tr("Geräte"), filterBox(a, "dev", devs.length) + devs.filter((i) => match(a, "dev", label(a._hass, i, r))).map((i) => { const m = modeOf(i), on = m !== "aus", n = label(a._hass, i, r), e = esc(i);
        return `<div class="sr" data-key="dm-${e}">${text(n, [KINDS[kindOf(a._hass, i)], a._m.extra.has(i) ? tr("gehört zur Bedienung der Lampe") : ""].filter(Boolean).join(", "))}${on ? `<select id="m-${e}" aria-label="${tr("{0}: wo", esc(n))}" data-act="mode" data-e="${e}">${opts([["an", tr("Überall")], ["raum", tr("Nur im Raum")], ["sperre", tr("Gesperrt")]], m)}</select>` : ""}<button class="sw${on ? " on" : ""}" role="switch" aria-checked="${on}" aria-label="${tr("{0} anzeigen", esc(n))}" data-act="mtog" data-e="${e}"><i></i></button></div>`; }).join(""),
        tr("„Überall“: erscheint im Raum, auf Kacheln und in der Seitenleiste. „Nur im Raum“: zählt sonst nirgends mit. „Gesperrt“: sichtbar, aber nicht bedienbar. Ausgeschaltete Geräte fehlen nur in Easy-Home-Panel, in Home Assistant laufen sie weiter.")) : "") + guestBox()
      : part === "ansicht" ? view("tile", tr("Inhalt der Kachel"), { ...TILE_INFO, ...TILE_BUTTONS }) + view("detail", tr("Raumansicht"), DETAIL)
      : part === "werte" && extra.length ? grp(tr("Messwerte"), filterBox(a, "sen", extra.length) + extra.filter((i) => match(a, "sen", label(a._hass, i, r))).map((i) => drop(label(a._hass, i, r), a._value(i), "s-" + i, [["", tr("Nicht anzeigen")], ["raum", tr("Nur im Raum")], ["kachel", tr("Im Raum und auf der Kachel")]], c.sensors[i], `data-act="ssensor" data-e="${esc(i)}"`)).join(""))
      : grp("", link("mdi:sofa-outline", tr("Raum einrichten"), tr("Möbel, Größe, Boden, Wände, Fenster und Türen"), "", `einrichten/${id}`)) + grp("", toggle(tr("Raum in Easy-Home-Panel anzeigen"), "", !c.hidden_areas.includes(id), inList("hidden_areas", id)) +
        select(tr("Temperatur"), r.temp == null ? tr("Zurzeit kein Wert") : tr("Zurzeit {0}°", H.num(r.temp)), "at-" + id, by("temperature"), r.temperature_entity_id, admin + ' data-k="temperature_entity_id"') +
        select(tr("Luftfeuchte"), r.hum == null ? tr("Zurzeit kein Wert") : tr("Zurzeit {0} %", H.num(r.hum, 0)), "ah-" + id, by("humidity"), r.humidity_entity_id, admin + ' data-k="humidity_entity_id"'), tr("Die Auswahl der Sensoren wird beim Bereich in Home Assistant gespeichert."));
    return [r.name, "", body, tabs];
  }

  function personPage(a, id) {
    const s = a._hass.states[id]; if (!s) return null;
    const S = a._hass.states, mine = s.attributes.device_trackers || [], src = { gps: "GPS", router: tr("Netzwerk"), bluetooth: tr("Bluetooth"), bluetooth_le: tr("Bluetooth") };
    const row = (t) => toggle(name(a, t), [src[S[t]?.attributes.source_type], !S[t] ? tr("Nicht vorhanden") : DEAD.includes(S[t].state) ? tr("liefert gerade keinen Ort") : a._place(S[t].state)].filter(Boolean).join(", "), mine.includes(t), `data-act="track" data-e="${esc(id)}" data-id="${esc(t)}"`, s.attributes.editable === false);
    const rest = ids(a, "device_tracker").filter((t) => !mine.includes(t));
    return [name(a, id), tr("Zurzeit: {0}", a._presence(id)), grp("", toggle(tr("Im Panel anzeigen"), "", !a._cfg.hidden_persons.includes(id), inList("hidden_persons", id))) +
      grp(tr("Erkennt die Anwesenheit"), mine.map(row).join(""), mine.length ? "" : tr("Noch kein Gerät. Ohne Gerät bleibt der Ort unbekannt.")) +
      (s.attributes.editable === false ? grp("", "", tr("Diese Person ist in der Datei configuration.yaml festgelegt und lässt sich nur dort ändern.")) : grp(tr("Weitere Geräte"), filterBox(a, "trk", rest.length) + rest.filter((t) => match(a, "trk", name(a, t))).map(row).join(""), tr("Die Zuordnung gilt auch für deine Automationen in Home Assistant. Am besten eignet sich das Handy, unterwegs über GPS und zu Hause über das WLAN. Wähle keine Geräte, die immer zu Hause sind."))) +
      `<button class="wide" data-act="hago" data-id="/config/person">${tr("Personen in Home Assistant öffnen")}</button>`];
  }

  /* ---- Einrichtungs-Assistent (assistent.js) ---- */
  const wiz = H.makeWizard(H, { grp, text, toggle, select, level: editor.level, demo: editor.demo, page: (a, id) => PAGES[id](a)[2], pageTitle: (a) => grp("", `<label class="sr">${text(tr("Titel"), tr("Überschrift oben links im Dashboard"))}<input id="f-title" ${cfg("title")} maxlength="60" value="${esc(a._cfg.title)}"></label>`),
    find: (a, id) => NAV.flatMap((g) => pagesOf(a, g)).find((n) => n[0] === id) });

  /* ---- Ganze Seite ---- */
  // Reiter: [Pfad, Name]; der laengste passende Pfad ist aktiv
  const tabBar = (list, cur) => list.length < 2 ? "" : `<div class="seg stabs" role="tablist">${list.map(([p, n]) => `<button class="opt${p === cur ? " on" : ""}" role="tab" aria-selected="${p === cur}" data-act="spage" data-id="${esc(p)}">${esc(n)}</button>`).join("")}</div>`;
  const row = (id, ic, n, sub, val, on) => `<button class="sr go2${on ? " cur" : ""}" data-key="nav-${esc(id)}" data-act="spage" data-id="${esc(id)}"${on ? ' aria-current="page"' : ""}><span class="ic">${ico(ic)}</span>${text(n, sub)}<span class="val">${esc(val || "")}</span>${ico("mdi:chevron-right")}</button>`;
  // Seiten eines Dashboards schalten auch beim Bedienen auf dessen Werte um
  const boardOf = (a) => ({ t: "tablet", m: "phone" })[/^([tm])_/.exec(a._view?.id || "")?.[1]];
  const inBoard = (a, run) => { const w = a._view?.type === "settings" && boardOf(a); return w ? a._with(w, run) : run(); };
  function view(a) {
    const path = (a._view.id || "").replace(/^raeume\/([^/]+)\/bild$/, "einrichten/$1").replace(/^[a-z_]+$/, (x) => MOVED[x] || x), cur = path || (a._phone ? "" : "allgemein"), [root, sub, part] = cur.split("/");
    if (root === "assistent") return wiz.view(a, sub);
    const areas = NAV.filter((g) => pagesOf(a, g).length), group = root === "b" ? areas.find((g) => g[0] === sub) : areaOf(root);
    let page = null;
    if (root === "b") page = group && [group[2], "", `<div class="box2 sg">${pagesOf(a, group).map(([id, ic, n, val]) => row(id, ic, n, "", val?.(a))).join("")}</div>`];     // iPhone: Seiten eines Bereichs
    else if (root === "einrichten" && sub) page = editor.roomPage(a, sub); else if (root === "grundriss" && sub) page = editor.planPage(a, sub);
    else if (root === "raeume" && sub) page = roomPage(a, sub, part); else if (root === "personen" && sub) page = personPage(a, sub); else if (root === "rolllaeden" && sub) page = auto.coverPage(a, sub); else if (root === "licht" && sub) page = rules.lightPage(a, sub); else if (root === "putzplan" && sub) page = rules.planPage(a, sub); else if (root === "geraet" && sub) page = dev.oneDevice(a, sub); else if (cur) page = PAGES[root]?.(a);
    const mine = isDev(group) ? group[0] : a._which === "phone" ? "m_" : "t_", list = areas.filter((g) => !isDev(g) || g[0] === mine);      // "Endgeräte" nur einmal nennen
    const nav = `<nav class="snav" aria-label="${tr("Einstellungen")}"><div class="box2">${list.map((g) => row(a._phone ? "b/" + g[0] : pagesOf(a, g)[0][0], g[1], g[2], g[3], "", g === group && !a._phone)).join("")}</div></nav>`;
    // Umschalter der Endgeraete; dieselbe Seite bleibt offen, wenn es sie dort auch gibt
    const same = (k) => (k === "d_" ? "geraet" : a._phone && root === "b" ? "b/" + k : areas.find((g) => g[0] === k)[4].find((n) => n[0] === k + root.slice(2) && /^[tm]_/.test(root))?.[0] || (a._phone ? "b/" + k : k + "start"));
    const devs = isDev(group) && !sub || root === "b" && isDev(group) ? `<div class="seg devs" role="tablist" aria-label="${tr("Endgeräte")}">${DEVS.map(([k, ic, n]) => `<button class="opt${k === group[0] ? " on" : ""}" role="tab" aria-selected="${k === group[0]}" data-act="spage" data-id="${same(k)}">${ico(ic)}${esc(n)}</button>`).join("")}</div>` : "";
    const parent = sub && group?.[4].find((n) => n[0] === root)?.[2], tabs = sub ? page?.[3] || [] : a._phone || !group ? [] : pagesOf(a, group).map((n) => [n[0], n[2]]);
    return `<div class="sets${page ? " open" : ""}" data-key="settings"><header class="shead"><button class="rb" data-act="${a._phone && path ? "sback" : "back"}" aria-label="${a._phone && path ? tr("Zurück") : tr("Einstellungen schließen")}">${ico(a._phone && path ? "mdi:chevron-left" : "mdi:close")}</button><h1>${a._phone && page ? esc(page[0]) : tr("Einstellungen")}</h1>${a._undo.length ? `<button class="chip" data-act="undo">${ico("mdi:undo")}${tr("Rückgängig")}</button>` : ""}${wiz.back(a)}</header>
      <div class="sbody">${a._phone && page ? "" : nav}${page ? `<main class="spage" data-key="pg-${esc(cur)}">${!a._phone ? `${sub ? `<button class="link crumb" data-act="sback">${ico("mdi:chevron-left")}${esc(parent || tr("Zurück"))}</button>` : ""}<h2>${esc(sub ? page[0] : group?.[2] || page[0])}</h2>` : ""}${devs}${tabBar(tabs, cur)}${page[1] ? `<p class="lead">${esc(page[1])}</p>` : ""}${root === "b" ? "" : dev.scope(a, root)}${page[2]}</main>` : ""}</div></div>`;
  }

  /* ---- Bedienung; true = erledigt ---- */
  const getScope = (a, k) => { const p = k.split("/"); return p.length === 3 ? a._cfg.rooms[p[1]]?.[p[2]] || [] : a._cfg[k]; };
  const setScope = (a, k, v) => { const p = k.split("/"); return a._save(p.length === 3 ? { rooms: { ...a._cfg.rooms, [p[1]]: { ...a._cfg.rooms[p[1]], [p[2]]: v } } } : { [k]: v }); };
  function click(a, act, d) {
    const { id, k, e, v } = d;
    if (wiz.click(a, act, d) || editor.click(a, act, d) || dev.click(a, act, d) || bk.click(a, act, d) || auto.click(a, act, d) || rules.click(a, act, d) || akku.click(a, act, d) || H.SU.click(a, act, d) || H.WP.click(a, act, d)) return true;
    switch (act) {
      case "spage": a._from = null; a._flt = {}; a._sel = null; a._show("settings", id); return true;
      case "sback": a._flt = {}; a._sel = null; if (a._from) { a._back(); return true; } { const [root, sub] = (a._view.id || "").split("/");      // Unterseite -> Seite -> (iPhone) Bereich -> Anfang
        a._show("settings", root === "b" ? "" : sub ? root : a._phone ? "b/" + (areaOf(root)?.[0] || "") : ""); return true; }
      case "svalue": { const s = { ...a._cfg.sensors }; if (s[e] === "kachel") delete s[e]; else s[e] = "kachel"; a._save({ sensors: s }); return true; }
      case "fskind": { const f = a._m.floors.find((x) => x.floor_id === id), o = a._sideKinds(f), n = o.includes(k) ? o.filter((x) => x !== k) : [...o, k]; if (!n.length) a._say(tr("Mindestens eine Geräteart muss bleiben. Für keine wähle „Statuskarten“.")); else a._save({ floor_side: { ...a._cfg.floor_side, [id]: n } }); return true; }
      case "splace": a._names = "1"; a._from = null; a._sel = null; a._show("settings", "grundriss/" + id); return true;      // Labels einer Etage verschieben
      case "sval": a._save({ [k]: v }); return true;
      case "sset": { const x = getScope(a, k); setScope(a, k, x.includes(id) ? x.filter((i) => i !== id) : [...x, id]); return true; }
      case "smove": { const x = [...getScope(a, k)], i = x.indexOf(id), j = i + Number(v); if (x[j] !== undefined) { [x[i], x[j]] = [x[j], x[i]]; setScope(a, k, x); } return true; }
      case "sown": { const r = { ...a._cfg.rooms }, o = { ...r[id] }; if (o[k]) delete o[k]; else o[k] = [...a._cfg[k + "_show"]]; if (Object.keys(o).length) r[id] = o; else delete r[id]; a._save({ rooms: r }); return true; }
      case "amove": { const me = a._m.rooms.find((r) => r.area_id === id), same = a._m.rooms.filter((r) => r.floor_id === me.floor_id), other = same[same.indexOf(me) + Number(v)]; if (!other) return true;
        const o = a._m.rooms.map((r) => r.area_id), i = o.indexOf(id), j = o.indexOf(other.area_id); [o[i], o[j]] = [o[j], o[i]]; a._save({ area_order: o }); return true; }
      case "track": { const p = a._hass.states[e], old = [...(p.attributes.device_trackers || [])]; a._setTrackers(e, old.includes(id) ? old.filter((t) => t !== id) : [...old, id], old); return true; }
      case "absdel": a._save({ absences: a._cfg.absences.filter((_, i) => i !== Number(id)) }); return true;
      case "scolor": a._save({ accent: H.DEFAULTS.accent, tone: H.DEFAULTS.tone }); return true;
      case "gdel": { const g = { ...a._cfg.guests }, l = (g[d.id] || []).filter((i) => i !== d.e); if (l.length) g[d.id] = l; else delete g[d.id]; a._save({ guests: g }); return true; }
      case "startall": { const on = !a._cfg.start_panel, set = async () => { try { await a._hass.callWS({ type: "home_panel/start/set", on }); a._say(on ? tr("Easy-Home-Panel ist jetzt die Startseite") : tr("Die früheren Startseiten gelten wieder")); } catch (x) { a._say(tr("Nicht geändert: {0}", x?.message || tr("unbekannter Fehler"))); } };
        if (on) a._ask(tr("Easy-Home-Panel für alle Benutzer als Startseite festlegen? Eigene Startseiten werden dabei ersetzt."), tr("Festlegen"), set); else set(); return true; }
      case "scall": {                    // alle Szenen einer Gruppe; "Alle aus" nur, wenn alle sichtbar sind
        const l = e.split(","), hid = a._cfg.hidden_entities, all = !l.some((i) => hid.includes(i)), rest = hid.filter((i) => !l.includes(i));
        a._save({ hidden_entities: all ? [...rest, ...l] : rest }); return true; }
      case "mtog": { const on = a._cfg.hidden_entities.includes(e) || a._m.extra.has(e); return change(a, "mode", d, on ? "an" : "aus"); }
      case "sbool": a._save({ [k]: !a._cfg[k] }); return true;
      case "undo": a._undoLast(); return true;
      case "hago": history.pushState(null, "", id); a.dispatchEvent(new CustomEvent("location-changed", { bubbles: true, composed: true, detail: { replace: false } })); return true;
    }
    return false;
  }
  function change(a, act, d, value) {
    if (act === "eprice") { const v = Number(String(value).replace(",", ".")); if (value !== "" && !(v >= 0 && v <= 200)) a._queue(); else a._save({ energy_price: Math.round(v * 100) / 10000 }); return true; }
    if (editor.change(a, act, d, value) || dev.change(a, act, d, value) || auto.change(a, act, d, value) || rules.change(a, act, d, value) || akku.change(a, act, d, value) || H.SU.change(a, act, d, value) || H.SM.change(a, act, d, value) || H.WP.change(a, act, d, value)) return true;
    if (act === "mode") {                // wo ein Geraet erscheint: an | raum | sperre | aus
      const w = (k) => a._cfg[k].filter((i) => i !== d.e), part = { hidden_entities: w("hidden_entities"), shown_entities: w("shown_entities"), locked_entities: w("locked_entities"), quiet_entities: w("quiet_entities") }, extra = a._m.extra.has(d.e) || a._cfg.shown_entities.includes(d.e);
      if (value === "aus") { if (!extra) part.hidden_entities.push(d.e); } else { if (extra) part.shown_entities.push(d.e); if (value === "raum") part.quiet_entities.push(d.e); if (value === "sperre") part.locked_entities.push(d.e); }
      a._save(part); return true;
    }
    if (act === "gadd") { if (value) a._save({ guests: { ...a._cfg.guests, [d.id]: [...(a._cfg.guests[d.id] || []), value] } }); return true; }
    if (act === "fsmode") {              // rechte Spalte einer Etage: Statuskarten oder nur ihre Geraete
      const f = a._m.floors.find((x) => x.floor_id === d.id), has = a._sideItems(f, true).map(([k]) => k), want = has.filter((k) => k === "cover" || k === "light");
      a._save({ floor_side: { ...a._cfg.floor_side, [d.id]: value === "haus" ? [] : want.length ? want : has.length ? has : ["cover", "light"] } }); return true;
    }
    if (act === "ssensor") { const s = { ...a._cfg.sensors }; if (value) s[d.e] = value; else delete s[d.e]; a._save({ sensors: s }); return true; }
    if (act === "okind") {               // nur Abweichungen von der automatischen Erkennung speichern
      const o = { ...a._cfg.openings };
      if (value === H.openKind(a._hass, {}, d.e)) delete o[d.e]; else o[d.e] = value;
      a._save({ openings: o }); return true;
    }
    if (act === "aset") { a._setArea(d.id, d.k, value || null); return true; }
    return false;
  }
  function submit(a, form) {
    if (form.dataset.form !== "absence") return false;
    const f = form.elements, x = { person: f.person.value, from: f.from.value, to: f.to.value, text: f.text.value.trim() };
    if (!x.from || !x.to) a._say(tr("Bitte Anfang und Ende wählen"));
    else if (x.to < x.from) a._say(tr("Das Ende liegt vor dem Anfang"));
    else { a._save({ absences: [...a._cfg.absences, x].sort((p, q) => p.from.localeCompare(q.from)) }); f.from.value = f.to.value = f.text.value = ""; }
    return true;
  }
  return { view, click: (a, ...x) => inBoard(a, () => click(a, ...x)), change: (a, ...x) => inBoard(a, () => change(a, ...x)), inBoard, submit, editor, wizard: wiz, file: bk.file, watch: (a) => [...auto.watch(a, a._view.id), ...rules.watch(a, a._view.id)] };
}

export const SETTINGS_CSS = `
.sets{grid-column:1/-1;height:100%;min-height:0;display:flex;flex-direction:column}.shead{display:flex;align-items:center;gap:14px;padding:22px 26px 14px}.shead h1{flex:1;font-size:32px}.sbody{flex:1;min-height:0;display:grid;grid-template-columns:minmax(300px,390px) minmax(0,1fr)}
.snav,.spage{overscroll-behavior:contain}.snav{overflow-y:auto;padding:0 14px 30px 26px}.snav h3{margin:18px 6px 8px;color:var(--mut);font-size:15px}.snav h3:first-child{margin-top:4px}.spage{overflow-y:auto;padding:4px 26px 40px 22px}.tablet .spage{display:block;padding:4px 26px 40px 22px}.spage>*{max-width:760px}.spage h2{font-size:28px;letter-spacing:-.02em;margin-bottom:6px}.lead{color:var(--mut);max-width:62ch;margin-bottom:18px}.crumb{display:inline-flex;align-items:center;gap:4px;margin:-6px 0 2px -6px}
.sg{margin-bottom:22px}.sg h3{margin:0 6px 8px}.sg .hint{margin:8px 6px 0;max-width:64ch}.lic{margin-top:28px}.lic .hint{font-size:13px}.box2{background:var(--card);border-radius:22px;box-shadow:var(--sh);overflow:hidden}
.sr{display:flex;align-items:center;gap:12px;width:100%;min-height:60px;padding:8px 16px;border-top:1px solid var(--line)}.sr:first-child{border-top:0}.sr.col{flex-direction:column;align-items:stretch;padding-block:14px}.sr .tx{overflow:visible}.sr .tx b,.sr .tx small{white-space:normal;overflow-wrap:break-word;hyphens:auto}.sr .tx b{font-weight:600}.sr .who{flex:1}.sr .rb{background:var(--bg2);box-shadow:none}
.sr select,.sr input:not(.sq){min-height:44px;width:min(230px,46%);border-radius:12px;border:1px solid var(--line);background:var(--bg);padding:0 12px}.sr .flt{width:100%!important}.val{color:var(--mut);max-width:45%;text-align:end;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.go2 ha-icon:last-child{color:var(--mut)}.go2.cur{background:var(--on);color:var(--on-ink)}.go2.cur .val,.go2.cur ha-icon:last-child{color:inherit}.go2.cur .ic{background:var(--card);color:var(--on-ink)}.snav .ic{width:38px;height:38px}
.snav .tx small{white-space:normal}.snav .val:empty{display:none}.stabs{margin:10px 0 18px}.devs{margin:10px 0 4px;gap:4px;background:var(--bg2);border-radius:26px;padding:4px;width:fit-content;max-width:100%}.devs .opt{display:flex;align-items:center;gap:8px;background:none;--mdc-icon-size:20px;--ha-icon-size:20px}.devs .opt.on{background:var(--card);box-shadow:var(--sh);outline:none;border-color:transparent}.phone .devs{flex-wrap:nowrap;width:auto;margin:4px 0 14px}.phone .devs .opt{flex:1 1 auto;justify-content:center;padding:0 8px;white-space:nowrap}.phone .devs ha-icon{display:none}.part{margin-top:30px}.part:first-child{margin-top:0}.part>h3{font-size:22px;margin:0 0 4px}.spage>.stabs{max-width:none}.stabs .opt{background:var(--card);box-shadow:var(--sh)}.stabs .opt.on{background:var(--ink);color:var(--bg);box-shadow:none}
.rpics{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:12px}.rpics button{display:grid;grid-template-rows:1fr auto auto;background:var(--card);border-radius:22px;box-shadow:var(--sh);padding:12px 14px}.rpics svg{height:104px;pointer-events:none}.rpics b{margin-top:8px;font-weight:650}
.tones{display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:10px;padding:14px}.tones button{display:grid;gap:8px;justify-items:center;align-content:start;text-align:center;padding:10px 8px;border-radius:18px;font-size:14px;font-weight:600;line-height:1.2}.tones .on{box-shadow:inset 0 0 0 3px var(--acc)}.tones span{display:flex;gap:6px;align-items:end;justify-content:center;width:100%;height:62px;border-radius:12px;padding:12px;box-shadow:inset 0 0 0 1px #8884}.tones i{width:34%;height:100%;border-radius:8px}.tones i+i{width:16%}
.sr.ch{flex-wrap:wrap;padding-block:12px}.sr.ch .tx{flex:1 1 190px}.sr.ch .seg{flex:0 1 auto;max-width:100%}.sws{gap:12px;padding:6px 3px 4px}
.radio{display:flex;align-items:center;gap:14px;min-height:52px;width:100%}.radio i{width:26px;height:26px;border-radius:50%;border:2px solid var(--mut);flex:none}.radio.on i{border:8px solid var(--acc)}.past{opacity:.55}.spage>.wide{background:var(--card);box-shadow:var(--sh);margin-bottom:22px}
.tapinfo{margin:0 0 18px}.tapinfo .sr{background:var(--on);color:var(--on-ink);border-radius:inherit}.tapinfo small{color:inherit;opacity:.85}.gomore{display:inline-flex;align-items:center;gap:2px;margin-inline-start:auto;color:var(--acc);font-weight:600;font-size:15px;white-space:nowrap}.phone .gomore{font-size:0;gap:0}.phone .sr select[data-act=mode]{width:130px;padding-left:10px}.abs{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;padding:16px;border-top:1px solid var(--line)}.abs:first-child{border:0}.abs label{display:grid;gap:4px;font-size:15px;color:var(--mut)}.abs input,.abs select{display:block;width:100%;max-width:100%;min-width:0;height:48px;margin:0;font:inherit;font-size:16px;border-radius:12px;border:1px solid var(--line);background:var(--bg);color:var(--ink);padding:0 12px}.abs input[type=date]{-webkit-appearance:none;appearance:none;line-height:46px}.abs input::-webkit-date-and-time-value{text-align:left;margin:0}.abs .wide{grid-column:1/-1;margin:4px 0 0}
.scope{display:inline-flex;align-items:center;gap:8px;min-height:36px;padding:0 14px 0 10px;margin:0 0 16px;border-radius:18px;font-size:14px;font-weight:600;color:var(--mut);box-shadow:inset 0 0 0 1px var(--line);--mdc-icon-size:18px}.scope.mine{background:var(--on);color:var(--on-ink);box-shadow:none}.file{display:flex;align-items:center;justify-content:center;position:relative;cursor:pointer}.file input{position:absolute;inset:0;opacity:0;cursor:pointer;width:100%;height:100%}.file:focus-within{outline:3px solid var(--acc);outline-offset:2px}.spage>.wide.go{background:var(--acc);color:var(--card);margin-bottom:10px}.spage>.wide:disabled{opacity:.5}
.phone .sbody{display:block;overflow-y:auto;padding-bottom:env(safe-area-inset-bottom)}.phone .shead{padding:calc(14px + var(--st)) 16px 10px}.phone .shead h1{font-size:25px;overflow:hidden;text-overflow:ellipsis}.phone .sr{gap:8px;padding-inline:14px}.phone .spage .who .ic{display:none}.phone .spage .sr .rb{width:40px}.phone .snav,.phone .spage{overflow:visible;padding:4px 16px 30px}
`;
