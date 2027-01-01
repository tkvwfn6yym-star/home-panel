/* ============================================================================
 * Home-Panel - Export und Import der Einstellungen, komplett oder in Teilen
 * Welche Einstellung zu welchem Teil gehoert, steht nur in const.py (PARTS) und
 * kommt von Home Assistant mit (cfg.parts). Hier stehen Namen und Bedienung.
 * Tasten "bk...", die gelesene Datei liegt in a._imp, die Auswahl zum Export in a._exp.
 * ========================================================================== */
export const OWN = "geraete_eigen";
// Teil: Symbol, Name, Erklaerung. Reihenfolge = Reihenfolge auf der Seite
export const PART_INFO = {
  raeume: ["mdi:sofa-outline", "Grundriss und Einrichtung", "Räume, Möbel, Wände, Böden, Fenster und Türen"],
  geraete: ["mdi:floor-plan", "Räume und Geräte", "Reihenfolge, Ausgeblendetes, Medien, Kontakte, Kameras, Personen"],
  uebersicht: ["mdi:view-dashboard-outline", "Dashboards", "Haus, Etage, Raum und Statuskarten für Tablet und iPhone, Kalender, Listen"],
  anzeige: ["mdi:palette-outline", "Anzeige", "Titel, Farben, Startansicht, Bildschirmschoner"],
  beschattung: ["mdi:window-shutter-auto", "Beschattung", "Regeln für Rollläden"],
  licht: ["mdi:lightbulb-auto-outline", "Licht", "Regeln für Licht bei Bewegung"],
  reinigung: ["mdi:robot-vacuum", "Reinigung", "Reinigungspläne und Raumreinigung"],
  energie: ["mdi:lightning-bolt-outline", "Energie", "Anzeige, Speicher, Überschuss, Preis"],
  rauch: ["mdi:smoke-detector-variant", "Rauchmelder", "Meldungen und Maßnahmen"],
  wandpanel: ["mdi:tablet-dashboard", "Wandpanel", "Tablet mit Bewegungsmelder"],
  [OWN]: ["mdi:tablet-cellphone", "Eigene Einstellungen der Geräte", "Auch die Bildschirmschoner"],
};
const RULES = ["beschattung", "licht", "reinigung", "energie", "rauch", "wandpanel"];      // steuern Geraete, wirken sofort

export function makeBackup(H, UI, dev) {
  const { esc, ico } = H, { grp, text, toggle } = UI;
  const n = (k, one, many) => `${k} ${k === 1 ? one : many}`, len = (o) => Object.keys(o || {}).length;
  const ids = (a) => Object.keys(PART_INFO).filter((p) => p === OWN || a._cfg.parts?.[p]);
  const room = (a, id) => a._hass.areas?.[id]?.name;
  // Was in einem Teil steckt, fuer die Zeile unter dem Namen
  function sum(p, c, devices) {
    const L = Object.values(c.looks || {}), on = (o) => Object.values(o || {}).filter((r) => r?.on).length;
    const rules = (o) => (len(o) ? `${n(len(o), "Regel", "Regeln")}, ${on(o)} eingeschaltet` : "Keine Regeln");
    return { raeume: () => (L.length ? `${n(L.length, "eingerichteter Raum", "eingerichtete Räume")}, ${n(L.reduce((k, l) => k + (l.items?.length || 0), 0), "Möbelstück", "Möbelstücke")}` : "Noch kein Raum eingerichtet"),
      beschattung: () => rules(c.shades), licht: () => `${rules(c.light_rules)}${c.away?.on ? ", Anwesenheit eingeschaltet" : ""}`, reinigung: () => (len(c.clean_plans) ? `${n(len(c.clean_plans), "Plan", "Pläne")}, ${on(c.clean_plans)} eingeschaltet` : "Keine Pläne"),
      wandpanel: () => (c.tablet?.on ? "Eingeschaltet" : "Aus"), [OWN]: () => (len(devices) ? n(len(devices), "Gerät", "Geräte") : "Kein Gerät") }[p]?.() || PART_INFO[p][2];
  }
  const rows = (list, chosen, act, sub) => list.map((p) => `<div class="sr" data-key="${act}-${p}"><span class="ic">${ico(PART_INFO[p][0])}</span>${text(PART_INFO[p][1], sub(p))}<button class="sw${chosen.includes(p) ? " on" : ""}" role="switch" aria-checked="${chosen.includes(p)}" aria-label="${esc(PART_INFO[p][1])}" data-act="${act}" data-id="${p}"><i></i></button></div>`).join("");
  const all = (list, chosen, act) => `<button class="sr" data-act="${act}" data-id="*">${text(chosen.length === list.length ? "Alle abwählen" : "Alle auswählen")}</button>`;
  const flip = (l, x) => (l.includes(x) ? l.filter((y) => y !== x) : [...l, x]);

  function page(a) {
    const P = ids(a), f = a._imp, prev = a._cfg.previous, intro = "Sichert alle Einstellungen des Panels in einer Datei, komplett oder nur ausgewählte Teile.";
    if (!a._cfg.parts) return ["Export und Import", intro, grp("", "", "Verfügbar nach dem Neustart von Home Assistant.")];
    const back = prev ? grp("Stand davor", "", `Gesichert am ${dev.when(prev)}, vor dem letzten Import oder Zurücksetzen.`) + `<button class="wide" data-act="impback">Zu diesem Stand zurückkehren</button>` : "";
    if (f) {
      const some = f.rooms !== null, looks = Object.keys(f.config.looks || {}).sort((x, y) => (room(a, x) || x).localeCompare(room(a, y) || y, "de")), bad = !f.pick.length || (f.pick.includes("raeume") && some && !f.rooms.length);
      return ["Wiederherstellen", `${f.name}, gesichert am ${dev.when(f.created)} mit Version ${f.version}`,
        grp("Was soll wiederhergestellt werden?", (f.parts.length > 1 ? all(f.parts, f.pick, "bkin") : "") + rows(f.parts, f.pick, "bkin", (p) => sum(p, f.config, f.devices)), `Ausgewähltes wird vollständig ersetzt, alles andere bleibt, wie es ist.${f.parts.length < P.length ? " Die Datei enthält nur diese Teile." : ""}${f.odd ? " Die Datei stammt aus einer neueren Version. Was diese Version nicht kennt, wird ausgelassen." : ""}`) +
        (f.pick.includes("raeume") && looks.length ? grp("Welche Räume?", toggle("Nur einzelne Räume", some ? "Grundriss, Wandhöhen und Vorgaben bleiben unverändert" : "Aus: alles aus „Grundriss und Einrichtung“", some, 'data-act="bksome"') +
          (some ? looks.map((r) => toggle(room(a, r) || r, room(a, r) ? n(f.config.looks[r].items?.length || 0, "Möbelstück", "Möbelstücke") : "Diesen Raum gibt es nicht mehr", f.rooms.includes(r), `data-act="bkroom" data-id="${esc(r)}"`)).join("") : "")) : "") +
        `<button class="wide go" data-act="bkgo"${bad ? " disabled" : ""}>Wiederherstellen</button><button class="wide" data-act="bkno">Abbrechen</button>`];
    }
    const chosen = a._exp || P, own = a._base?.devices || {};
    return ["Export und Import", intro,
      grp("Exportieren", all(P, chosen, "bkout") + rows(P, chosen, "bkout", (p) => sum(p, a._base || {}, own)), "Die Datei enthält Namen von Räumen, Geräten und Personen, aber keine Passwörter. Nicht enthalten ist, was Home Assistant selbst verwaltet: die Geräte und Bereiche, die Quellen des Energie-Dashboards, die Startseite für alle und Verlaufsdaten. Dafür ist die Sicherung von Home Assistant da.") +
      `<button class="wide go" data-act="bkexp"${chosen.length ? "" : " disabled"}>${chosen.length === P.length ? "Alles exportieren" : `${n(chosen.length, "Teil", "Teile")} exportieren`}</button>` +
      grp("Wiederherstellen", "", "Du siehst zuerst, was in der Datei steckt, und wählst dann aus. Geändert wird erst nach deiner Bestätigung.") + `<label class="wide file">Datei auswählen<input type="file" id="f-imp" data-act="impfile" accept=".json,application/json"></label>` + back];
  }

  async function download(a) {
    const P = ids(a), l = a._exp || P;
    try {                                // unterschriebene Adresse wie bei den Sicherungen von HA, laeuft auch in der App
      const { path } = await a._hass.callWS({ type: "auth/sign_path", path: `/api/home_panel/export${l.length === P.length ? "" : `?parts=${l.join(",")}`}` });
      const e = document.createElement("a"); e.href = a._hass.hassUrl?.(path) ?? path; e.download = ""; e.style.display = "none";
      document.body.append(e); e.click(); e.remove();
    } catch (e) { a._say(`Export nicht möglich: ${e?.message || "unbekannter Fehler"}`); }
  }
  function restore(a) {
    const f = a._imp, names = f.pick.map((p) => PART_INFO[p][1]), few = f.pick.includes("raeume") && f.rooms !== null;
    const what = few && f.pick.length === 1 ? n(f.rooms.length, "Raum", "Räume") : f.pick.length > 3 ? n(names.length, "Teil", "Teile") : names.map((x) => `„${x}“`).join(", ");
    a._ask(`Jetzige Einstellungen ersetzen: ${what}?${f.pick.some((p) => RULES.includes(p)) ? " Eingeschaltete Regeln gelten sofort." : ""} Der jetzige Stand wird vorher gesichert.`, "Ersetzen", () =>
      dev.replace(a, { config: f.config, level: f.level, devices: f.devices, parts: f.pick, ...(few ? { rooms: f.rooms } : {}) }, "Einstellungen wiederhergestellt"));
  }
  function click(a, act, d) {
    const f = a._imp, P = ids(a), set = (x) => { a._imp = { ...f, ...x }; };
    if (act === "bkout") { const l = a._exp || P; a._exp = d.id === "*" ? (l.length === P.length ? [] : P) : P.filter((p) => flip(l, d.id).includes(p)); }
    else if (act === "bkexp") download(a);
    else if (act === "bkno") a._imp = null;
    else if (!f) return false;
    else if (act === "bkin") set({ pick: d.id === "*" ? (f.pick.length === f.parts.length ? [] : f.parts) : f.parts.filter((p) => flip(f.pick, d.id).includes(p)) });
    else if (act === "bksome") set({ rooms: f.rooms === null ? [] : null });
    else if (act === "bkroom") set({ rooms: flip(f.rooms, d.id) });
    else if (act === "bkgo") restore(a);
    else return false;
    a._queue(); return true;
  }
  async function file(a, input) {        // Datei lesen und pruefen, noch nichts aendern
    const f = input.files?.[0]; input.value = ""; if (!f) return;
    let x = null;
    try { if (f.size < 2e6) x = JSON.parse(await f.text()); } catch { /* keine JSON-Datei */ }
    if (x?.app !== "home-panel" || typeof x.config !== "object" || !x.config) { a._say("Das ist keine Sicherung von Home-Panel"); return; }
    const known = new Set(Object.values(a._cfg.parts).flat()), P = ids(a), devices = x.devices && typeof x.devices === "object" ? x.devices : {};
    const config = Object.fromEntries(Object.entries(x.config).filter(([k]) => known.has(k)));      // Unbekanntes aus neueren Versionen weglassen
    const parts = Array.isArray(x.parts) ? P.filter((p) => x.parts.includes(p)) : P;               // aeltere Dateien enthalten immer alles
    if (!parts.length) { a._say("In dieser Datei steckt nichts, was diese Version kennt"); return; }
    a._imp = { name: f.name, created: x.created, version: String(x.version || "unbekannt"), level: Number(x.level) || 0, config, devices, parts, pick: parts, rooms: null, odd: len(config) < len(x.config) };
    a._queue();
  }
  return { page, click, file };
}
