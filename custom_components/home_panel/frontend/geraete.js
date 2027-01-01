/* ============================================================================
 * Home-Panel - Eigene Einstellungen je Geraet (Export und Import: sicherung.js)
 * Ein Geraet erkennt sich an einer Kennung im Speicher seines Browsers. In Home
 * Assistant liegen dazu nur die abweichenden Werte: { kennung: { name, config } }.
 * Welche Werte abweichen duerfen, prueft auch der Server (DEVICE_KEYS in const.py).
 * ========================================================================== */
import { tr, LOC, HOUR } from "./texte.js?v=0.54.0";

// Bereiche, die ein Geraet fuer sich allein haben kann: Name, Erklaerung, Felder
export const GROUPS = {
  anzeige: [tr("Allgemein und Startbildschirm"), tr("Titel, Wetter, Startansicht und Rückkehr dorthin"), ["title", "weather", "idle_minutes", "start", "start_floor"]],
  farben: [tr("Farben"), tr("Hell oder dunkel, Akzentfarbe, Hintergrund"), ["theme", "accent", "tone"]],
  schoner: [tr("Bildschirmschoner"), tr("Zeit, Farbe und Inhalte"), ["saver_minutes", "saver_color", "saver_show"]],
  inhalte: [tr("Haus, Etage, Raum und Statuskarten"), tr("Alles aus dem Dashboard dieses Geräts außer der Startansicht"), ["tile_show", "detail_show", "cards", "columns", "columns_phone", "floor_view", "machines", "badges", "side_picture", "floor_side", "energy", "media", "head_solar", "head_grid", "head_batt", "sign_text", "sign_show", "sign_icons", "sign_count", "presence", "house_order"]],
  raeume: [tr("Räume und Geräte"), tr("Reihenfolge, ausgeblendete Räume und Geräte"), ["area_order", "hidden_areas", "hidden_kinds", "hidden_entities", "shown_entities", "locked_entities", "quiet_entities", "rooms", "sensors"]],
  listen: [tr("Kalender und Listen"), tr("Welche Termine und Listen erscheinen"), ["calendars", "todo_lists"]],
  kameras: [tr("Kameras"), tr("Wie oft ein neues Bild geladen wird"), ["cam_refresh", "cam_battery"]],
};
// Das iPhone-Dashboard hat hierfuer eigene Werte (PHONE_KEYS in const.py)
export const PHONE_KEYS = ["start", "start_floor", "floor_view", "tile_show", "detail_show", "cards", "machines", "badges", "energy", "media", "head_solar", "head_grid", "head_batt", "sign_text", "sign_show", "sign_icons", "sign_count", "presence", "house_order"];
// Zu welchem Bereich eine Einstellungsseite gehoert; alle anderen gelten immer fuer alle Geraete
const PAGE_GROUP = { allgemein: "anzeige", aussehen: "farben", schoner: "schoner", raeume: "raeume", klassen: "raeume", kalender: "listen", listen: "listen", kameras: "kameras" };
const SHARED = ["wandpanel", "medien", "boeden", "rauch", "speicher", "preis", "grundriss", "haus", "standard", "einrichten", "waende", "fenster", "personen", "reinigung", "rolllaeden", "licht", "putzplan"];

/* ---- Kennung im Browser ---- */
const KEY = "home_panel_geraet";
export function deviceId() { try { return localStorage.getItem(KEY); } catch { return null; } }      // z. B. im privaten Modus gesperrt
function keepId(id) { try { localStorage.setItem(KEY, id); return localStorage.getItem(KEY) === id; } catch { return false; } }
export function guessName() {
  const u = navigator.userAgent;
  if (/iPhone/.test(u)) return tr("iPhone");
  if (/iPad/.test(u) || (/Macintosh/.test(u) && navigator.maxTouchPoints > 1)) return tr("iPad");       // iPads melden sich als Mac
  return /Android/.test(u) ? (/Mobile/.test(u) ? "Android-Handy" : "Android-Tablet") : /Windows/.test(u) ? tr("Windows-PC") : /Macintosh/.test(u) ? tr("Mac") : tr("Dieses Gerät");
}

// Der Bildschirmschoner gehoert immer zum einzelnen Geraet, ohne dass man etwas einschalten muss
export const ALWAYS_OWN = GROUPS.schoner[2];
export function ensureDevice(a) {        // Kennung dieses Geraets, bei Bedarf neu; null = Browser speichert nichts
  if (a._dev) return a._dev;
  const id = `g-${Array.from(crypto.getRandomValues(new Uint8Array(8)), (n) => n.toString(16).padStart(2, "0")).join("")}`;
  return keepId(id) ? (a._dev = id) : null;
}

export function makeDevices(H, UI) {
  const { esc, ico } = H, { grp, text, toggle, link } = UI;
  const pick = (o, keys) => Object.fromEntries(keys.map((k) => [k, o[k]]));
  const has = (dev, g) => !!dev && GROUPS[g][2].some((k) => k in dev.config);
  const optional = Object.keys(GROUPS).filter((g) => g !== "schoner"), owns = (a) => optional.some((g) => has(a._own, g));
  const count = (dev) => Object.keys(GROUPS).filter((g) => has(dev, g)).length;
  const areas = (n) => (n === 1 ? tr("1 Bereich eigen") : tr("{0} Bereiche eigen", n));
  const devices = (a) => a._base?.devices || {};
  const when = (iso) => { const d = new Date(iso); return isNaN(d) ? tr("unbekanntem Datum") : `${d.toLocaleDateString(LOC, { day: "numeric", month: "long", year: "numeric" })}, ${d.toLocaleTimeString(LOC, { hour: HOUR(), minute: "2-digit" })}`; };

  /* ---- Seiten ---- */
  function devicePage(a) {
    const own = a._own, on = owns(a), D = Object.entries(devices(a));
    return [tr("Dieses Gerät"), tr("Normalerweise gelten alle Einstellungen für jedes Gerät. Hier legst du fest, was nur auf diesem Gerät gelten soll. Der Bildschirmschoner ist immer für jedes Gerät einzeln einstellbar."),
      grp("", toggle(tr("Eigene Einstellungen"), on ? tr("Aus: es gilt wieder das Gemeinsame") : tr("Beginnt mit dem, was jetzt eingestellt ist"), on, 'data-act="devown"') +
        (own ? `<label class="sr">${text(tr("Name"), "")}<input id="f-dev" data-act="devname" maxlength="40" value="${esc(own.name)}"></label>` : "")) +
      (on ? grp(tr("Nur auf diesem Gerät"), optional.map((g) => [g, GROUPS[g]]).map(([g, [n, sub]]) => toggle(n, sub, has(own, g), `data-act="devgroup" data-id="${g}"`)).join(""),
        tr("Eingeschaltet: Änderungen in diesem Bereich bleiben auf diesem Gerät. Ausgeschaltet: Der Bereich ist überall gleich. Grundriss, Raumbilder, Automationen, Reinigung, Personen sowie Fenster und Türen gelten immer für alle.")) : "") +
      (D.length ? grp(tr("Geräte mit eigenen Einstellungen"), D.map(([i, d]) => link("mdi:tablet-cellphone", d.name, areas(count(d)), i === a._dev ? tr("Dieses Gerät") : "", "geraet/" + i)).join(""),
        own ? "" : tr("War dieses Gerät schon eingerichtet und wurde nicht erkannt, zum Beispiel nach dem Löschen der App-Daten? Dann öffne es hier und wähle „Auf diesem Gerät verwenden“.")) : "")];
  }
  function oneDevice(a, id) {
    const d = devices(a)[id]; if (!d) return null;
    const me = id === a._dev, e = esc(id), b = (act, t) => `<button class="wide" data-act="${act}" data-id="${e}">${t}</button>`;
    return [d.name, me ? tr("Dieses Gerät") : "", grp(tr("Eigene Bereiche"), Object.keys(GROUPS).filter((g) => has(d, g)).map((g) => `<div class="sr">${text(GROUPS[g][0], GROUPS[g][1])}</div>`).join("") || `<div class="sr">${text(tr("Keine"), tr("Es gilt überall das Gemeinsame"))}</div>`) +
      (me ? "" : grp("", "", tr("„Als Vorlage kopieren“ übernimmt die Werte einmalig. Mit „Auf diesem Gerät verwenden“ teilen sich beide Geräte dauerhaft dieselben Einstellungen.")) + b("devcopy", tr("Als Vorlage kopieren")) + b("devuse", tr("Auf diesem Gerät verwenden"))) + b("devdel", tr("Eigene Einstellungen löschen"))];
  }
  // Hinweis auf jeder Seite, fuer wen sie gilt
  function scope(a, root) {
    const b = /^([tm])_(.*)/.exec(root);
    if (b) { const which = b[1] === "m" ? "phone" : "tablet", mine = which === a._which && has(a._own, b[2] === "start" ? "anzeige" : "inhalte");
      return `<button class="scope${mine ? " mine" : ""}" data-act="spage" data-id="geraet">${ico(mine ? "mdi:tablet-cellphone" : which === "phone" ? "mdi:cellphone" : "mdi:tablet")}${mine ? tr("Nur auf diesem Gerät ({0})", esc(a._own?.name || guessName())) : which === "phone" ? tr("Gilt nur für iPhones") : tr("Gilt nur für Tablets und PCs")}</button>`; }
    if (SHARED.includes(root)) return `<p class="scope">${ico("mdi:devices")}${tr("Gilt für alle Geräte")}</p>`;
    const g = PAGE_GROUP[root]; if (!g) return "";
    const always = g === "schoner", mine = always || has(a._own, g);
    return `<button class="scope${mine ? " mine" : ""}" data-act="spage" data-id="geraet">${ico(mine ? "mdi:tablet-cellphone" : "mdi:devices")}${mine ? tr("Nur auf diesem Gerät ({0})", esc(a._own?.name || guessName())) : tr("Gilt für alle Geräte")}</button>`;
  }

  /* ---- Bedienung ---- */
  async function replace(a, msg, done) {
    try { await a._hass.callWS({ type: "home_panel/config/replace", ...msg }); a._undo = []; a._imp = null; a._say(done); }
    catch (e) { a._say(tr("Nicht wiederhergestellt: {0}", e?.message || tr("unbekannter Fehler"))); }
    a._queue();
  }
  function click(a, act, d) {
    const own = a._own, D = devices(a), id = d.id;
    switch (act) {
      case "devown": {
        if (owns(a)) {                   // der Bildschirmschoner bleibt dabei erhalten
          const saver = has(own, "schoner") ? { name: own.name, config: pick(a._cfg, ALWAYS_OWN) } : null;
          a._ask(tr("Eigene Einstellungen dieses Geräts entfernen? Der Bildschirmschoner bleibt, wie er ist."), tr("Entfernen"), () => a._saveDevice(a._dev, saver)); return true;
        }
        const key = ensureDevice(a);
        if (!key) { a._say(tr("Dieser Browser speichert nichts dauerhaft, eigene Einstellungen sind hier nicht möglich")); return true; }
        // anfangs ist jeder waehlbare Bereich eigen
        const keys = Object.keys(GROUPS).flatMap((g) => GROUPS[g][2]);
        a._saveDevice(key, { name: own?.name || guessName(), config: pick(a._cfg, keys) }); return true;
      }
      case "devgroup": {
        const c = { ...own.config }, keys = GROUPS[id][2];
        if (has(own, id)) for (const k of keys) delete c[k]; else Object.assign(c, pick(a._cfg, keys));
        a._saveDevice(a._dev, { ...own, config: c }); return true;
      }
      case "devcopy": {
        if (!ensureDevice(a)) { a._say(tr("Dieser Browser speichert nichts dauerhaft")); return true; }
        a._saveDevice(a._dev, { name: own?.name || guessName(), config: { ...D[id].config } }); a._show("settings", "geraet"); return true;
      }
      case "devuse": if (keepId(id)) { a._dev = id; a._undo = []; a._apply(); a._show("settings", "geraet"); } else a._say(tr("Dieser Browser speichert nichts dauerhaft")); return true;
      case "devdel": a._ask(tr("Eigene Einstellungen von „{0}“ löschen?", D[id].name), tr("Löschen"), () => { a._saveDevice(id, null); a._show("settings", "geraet"); }); return true;
      case "impback": a._ask(tr("Zum gesicherten Stand zurückkehren? Der jetzige Stand wird dabei ebenfalls gesichert."), tr("Zurückkehren"), () => replace(a, { previous: true }, tr("Früherer Stand wiederhergestellt"))); return true;
      case "sreset": a._ask(tr("Alle Einstellungen des Panels zurücksetzen, auch die der einzelnen Geräte?"), tr("Zurücksetzen"), () => replace(a, { config: {}, devices: {} }, tr("Zurückgesetzt. Unter „Export und Import“ kommst du zum Stand davor zurück."))); return true;
    }
    return false;
  }
  function change(a, act, d, value) {
    if (act !== "devname") return false;
    if (value.trim() && a._own) a._saveDevice(a._dev, { ...a._own, name: value.trim() }); else a._queue();
    return true;
  }
  return { devicePage, oneDevice, scope, click, change, count, owns, replace, when };
}
