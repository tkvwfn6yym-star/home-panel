/* ============================================================================
 * Home-Panel - Eigene Einstellungen je Geraet, Export und Import
 * Ein Geraet erkennt sich an einer Kennung im Speicher seines Browsers. In Home
 * Assistant liegen dazu nur die abweichenden Werte: { kennung: { name, config } }.
 * Welche Werte abweichen duerfen, prueft auch der Server (DEVICE_KEYS in const.py).
 * ========================================================================== */

// Bereiche, die ein Geraet fuer sich allein haben kann: Name, Erklaerung, Felder
export const GROUPS = {
  anzeige: ["Allgemein und Startbildschirm", "Titel, Wetter, Rückkehr zur Übersicht, Etage beim Öffnen", ["title", "weather", "idle_minutes", "start", "start_floor"]],
  farben: ["Farben", "Hell oder dunkel, Akzentfarbe, Hintergrund", ["theme", "accent", "tone"]],
  schoner: ["Bildschirmschoner", "Zeit, Farbe und Inhalte", ["saver_minutes", "saver_color", "saver_show"]],
  inhalte: ["Kacheln, Raumansicht und Statuskarten", "Was erscheint, Räume pro Zeile", ["tile_show", "detail_show", "cards", "columns", "columns_phone", "machines", "badges", "side_picture", "energy", "head_solar", "head_grid", "head_batt", "sign_text", "presence"]],
  raeume: ["Räume und Geräte", "Reihenfolge, ausgeblendete Räume und Geräte", ["area_order", "hidden_areas", "hidden_kinds", "hidden_entities", "locked_entities", "quiet_entities", "rooms", "sensors"]],
  listen: ["Kalender und Listen", "Welche Termine und Listen erscheinen", ["calendars", "todo_lists"]],
  kameras: ["Kameras", "Wie oft ein neues Bild geladen wird", ["cam_refresh", "cam_battery"]],
};
// Zu welchem Bereich eine Einstellungsseite gehoert; alle anderen gelten immer fuer alle Geraete
const PAGE_GROUP = { allgemein: "anzeige", start: "anzeige", aussehen: "farben", schoner: "schoner", status: "inhalte", kacheln: "inhalte", detail: "inhalte", energie: "inhalte", raeume: "raeume", klassen: "raeume", kalender: "listen", listen: "listen", kameras: "kameras" };
const SHARED = ["wandpanel", "rauch", "speicher", "preis", "grundriss", "haus", "standard", "einrichten", "waende", "fenster", "personen", "reinigung", "rolllaeden", "licht", "putzplan"];

/* ---- Kennung im Browser ---- */
const KEY = "home_panel_geraet";
export function deviceId() { try { return localStorage.getItem(KEY); } catch { return null; } }      // z. B. im privaten Modus gesperrt
function keepId(id) { try { localStorage.setItem(KEY, id); return localStorage.getItem(KEY) === id; } catch { return false; } }
export function guessName() {
  const u = navigator.userAgent;
  if (/iPhone/.test(u)) return "iPhone";
  if (/iPad/.test(u) || (/Macintosh/.test(u) && navigator.maxTouchPoints > 1)) return "iPad";       // iPads melden sich als Mac
  return /Android/.test(u) ? (/Mobile/.test(u) ? "Android-Handy" : "Android-Tablet") : /Windows/.test(u) ? "Windows-PC" : /Macintosh/.test(u) ? "Mac" : "Dieses Gerät";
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
  const areas = (n) => (n === 1 ? "1 Bereich eigen" : `${n} Bereiche eigen`);
  const devices = (a) => a._base?.devices || {};
  const when = (iso) => { const d = new Date(iso); return isNaN(d) ? "unbekanntem Datum" : `${d.toLocaleDateString("de-DE", { day: "numeric", month: "long", year: "numeric" })}, ${d.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" })}`; };

  /* ---- Seiten ---- */
  function devicePage(a) {
    const own = a._own, on = owns(a), D = Object.entries(devices(a));
    return ["Dieses Gerät", "Normalerweise gelten alle Einstellungen für jedes Gerät. Hier legst du fest, was nur auf diesem Gerät gelten soll. Der Bildschirmschoner ist immer für jedes Gerät einzeln einstellbar.",
      grp("", toggle("Eigene Einstellungen", on ? "Aus: es gilt wieder das Gemeinsame" : "Beginnt mit dem, was jetzt eingestellt ist", on, 'data-act="devown"') +
        (own ? `<label class="sr">${text("Name", "")}<input id="f-dev" data-act="devname" maxlength="40" value="${esc(own.name)}"></label>` : "")) +
      (on ? grp("Nur auf diesem Gerät", optional.map((g) => [g, GROUPS[g]]).map(([g, [n, sub]]) => toggle(n, sub, has(own, g), `data-act="devgroup" data-id="${g}"`)).join(""),
        "Eingeschaltet: Änderungen in diesem Bereich bleiben auf diesem Gerät. Ausgeschaltet: Der Bereich ist überall gleich. Grundriss, Raumbilder, Automationen, Reinigung, Personen sowie Fenster und Türen gelten immer für alle.") : "") +
      (D.length ? grp("Geräte mit eigenen Einstellungen", D.map(([i, d]) => link("mdi:tablet-cellphone", d.name, areas(count(d)), i === a._dev ? "Dieses Gerät" : "", "geraet/" + i)).join(""),
        own ? "" : "War dieses Gerät schon eingerichtet und wurde nicht erkannt, zum Beispiel nach dem Löschen der App-Daten? Dann öffne es hier und wähle „Auf diesem Gerät verwenden“.") : "")];
  }
  function oneDevice(a, id) {
    const d = devices(a)[id]; if (!d) return null;
    const me = id === a._dev, e = esc(id), b = (act, t) => `<button class="wide" data-act="${act}" data-id="${e}">${t}</button>`;
    return [d.name, me ? "Dieses Gerät" : "", grp("Eigene Bereiche", Object.keys(GROUPS).filter((g) => has(d, g)).map((g) => `<div class="sr">${text(GROUPS[g][0], GROUPS[g][1])}</div>`).join("") || `<div class="sr">${text("Keine", "Es gilt überall das Gemeinsame")}</div>`) +
      (me ? "" : grp("", "", "„Als Vorlage kopieren“ übernimmt die Werte einmalig. Mit „Auf diesem Gerät verwenden“ teilen sich beide Geräte dauerhaft dieselben Einstellungen.") + b("devcopy", "Als Vorlage kopieren") + b("devuse", "Auf diesem Gerät verwenden")) + b("devdel", "Eigene Einstellungen löschen")];
  }
  function backupPage(a) {
    const f = a._imp, prev = a._cfg.previous, n = Object.keys(f?.devices || {}).length, rooms = Object.keys(f?.config?.looks || {}).length;
    return ["Export und Import", "Speichert alle Einstellungen des Panels in einer Datei, auch eingerichtete Räume und eigene Einstellungen der Geräte.",
      grp("Exportieren", "", "Die Datei enthält Namen von Räumen, Geräten und Personen, aber keine Passwörter.") + `<button class="wide" data-act="export">Einstellungen exportieren</button>` +
      grp("Importieren", f ? `<div class="sr">${text(f.name, `Vom ${when(f.created)}, Version ${f.version}`)}</div>` +
          toggle("Gemeinsame Einstellungen", rooms ? `${rooms} ${rooms === 1 ? "eingerichteter Raum" : "eingerichtete Räume"}` : "Ohne eingerichtete Räume", f.useConfig, 'data-act="impset" data-k="useConfig"') +
          toggle("Eigene Einstellungen der Geräte", n ? `${n} ${n === 1 ? "Gerät" : "Geräte"}` : "Keine in der Datei. Vorhandene werden entfernt.", f.useDevices, 'data-act="impset" data-k="useDevices"') : "",
        f ? "Was eingeschaltet ist, wird vollständig durch den Inhalt der Datei ersetzt." : "Du siehst zuerst, was in der Datei steckt. Geändert wird erst nach deiner Bestätigung.") +
      (f ? `<button class="wide go" data-act="import"${f.useConfig || f.useDevices ? "" : " disabled"}>Wiederherstellen</button><button class="wide" data-act="impno">Abbrechen</button>` : `<label class="wide file">Datei auswählen<input type="file" id="f-imp" data-act="impfile" accept=".json,application/json"></label>`) +
      (prev ? grp("Stand davor", "", `Gesichert am ${when(prev)}, vor dem letzten Import oder Zurücksetzen.`) + `<button class="wide" data-act="impback">Zu diesem Stand zurückkehren</button>` : "")];
  }
  // Hinweis auf jeder Seite, fuer wen sie gilt
  function scope(a, root) {
    if (SHARED.includes(root)) return `<p class="scope">${ico("mdi:devices")}Gilt für alle Geräte</p>`;
    const g = PAGE_GROUP[root]; if (!g) return "";
    const always = g === "schoner", mine = always || has(a._own, g);
    return `<button class="scope${mine ? " mine" : ""}" data-act="spage" data-id="geraet">${ico(mine ? "mdi:tablet-cellphone" : "mdi:devices")}${mine ? `Nur auf diesem Gerät (${esc(a._own?.name || guessName())})` : "Gilt für alle Geräte"}</button>`;
  }

  /* ---- Bedienung ---- */
  async function replace(a, msg, done) {
    try { await a._hass.callWS({ type: "home_panel/config/replace", ...msg }); a._undo = []; a._imp = null; a._say(done); }
    catch (e) { a._say(`Nicht wiederhergestellt: ${e?.message || "unbekannter Fehler"}`); }
    a._queue();
  }
  async function download(a) {
    try {                                // unterschriebene Adresse wie bei den Sicherungen von HA, laeuft auch in der App
      const { path } = await a._hass.callWS({ type: "auth/sign_path", path: "/api/home_panel/export" });
      const l = document.createElement("a"); l.href = a._hass.hassUrl?.(path) ?? path; l.download = ""; l.style.display = "none";
      document.body.append(l); l.click(); l.remove();
    } catch (e) { a._say(`Export nicht möglich: ${e?.message || "unbekannter Fehler"}`); }
  }
  function click(a, act, d) {
    const own = a._own, D = devices(a), id = d.id;
    switch (act) {
      case "devown": {
        if (owns(a)) {                   // der Bildschirmschoner bleibt dabei erhalten
          const saver = has(own, "schoner") ? { name: own.name, config: pick(a._cfg, ALWAYS_OWN) } : null;
          a._ask("Eigene Einstellungen dieses Geräts entfernen? Der Bildschirmschoner bleibt, wie er ist.", "Entfernen", () => a._saveDevice(a._dev, saver)); return true;
        }
        const key = ensureDevice(a);
        if (!key) { a._say("Dieser Browser speichert nichts dauerhaft, eigene Einstellungen sind hier nicht möglich"); return true; }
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
        if (!ensureDevice(a)) { a._say("Dieser Browser speichert nichts dauerhaft"); return true; }
        a._saveDevice(a._dev, { name: own?.name || guessName(), config: { ...D[id].config } }); a._show("settings", "geraet"); return true;
      }
      case "devuse": if (keepId(id)) { a._dev = id; a._undo = []; a._apply(); a._show("settings", "geraet"); } else a._say("Dieser Browser speichert nichts dauerhaft"); return true;
      case "devdel": a._ask(`Eigene Einstellungen von „${D[id].name}“ löschen?`, "Löschen", () => { a._saveDevice(id, null); a._show("settings", "geraet"); }); return true;
      case "export": download(a); return true;
      case "impset": a._imp = { ...a._imp, [d.k]: !a._imp[d.k] }; a._queue(); return true;
      case "impno": a._imp = null; a._queue(); return true;
      case "import": { const f = a._imp;
        a._ask("Jetzige Einstellungen durch die Datei ersetzen?", "Ersetzen", () => replace(a, { ...(f.useConfig ? { config: f.config, level: f.level } : {}), ...(f.useDevices ? { devices: f.devices } : {}) }, "Einstellungen wiederhergestellt")); return true; }
      case "impback": a._ask("Zum gesicherten Stand zurückkehren? Der jetzige Stand wird dabei ebenfalls gesichert.", "Zurückkehren", () => replace(a, { previous: true }, "Früherer Stand wiederhergestellt")); return true;
      case "sreset": a._ask("Alle Einstellungen des Panels zurücksetzen, auch die der einzelnen Geräte?", "Zurücksetzen", () => replace(a, { config: {}, devices: {} }, "Zurückgesetzt. Unter „Export und Import“ kommst du zum Stand davor zurück.")); return true;
    }
    return false;
  }
  function change(a, act, d, value) {
    if (act !== "devname") return false;
    if (value.trim() && a._own) a._saveDevice(a._dev, { ...a._own, name: value.trim() }); else a._queue();
    return true;
  }
  async function file(a, input) {        // Datei lesen und pruefen, noch nichts aendern
    const f = input.files?.[0]; input.value = ""; if (!f) return;
    let x = null;
    try { if (f.size < 2e6) x = JSON.parse(await f.text()); } catch { /* keine JSON-Datei */ }
    if (x?.app !== "home-panel" || typeof x.config !== "object" || !x.config) { a._say("Das ist keine Sicherung von Home-Panel"); return; }
    const config = Object.fromEntries(Object.entries(x.config).filter(([k]) => k in H.DEFAULTS && !["clean", "shade_defaults", "shades_state", "light_defaults", "light_state", "plan_defaults", "plan_state"].includes(k)));      // Unbekanntes aus neueren Versionen weglassen
    a._imp = { name: f.name, created: x.created, version: String(x.version || "unbekannt"), level: Number(x.level) || 0, config, devices: x.devices && typeof x.devices === "object" ? x.devices : {}, useConfig: true, useDevices: true };
    a._queue();
  }
  return { devicePage, oneDevice, backupPage, scope, click, change, file, count, owns };
}
