/* ============================================================================
 * Home-Panel - Export und Import der Einstellungen, komplett oder in Teilen
 * Welche Einstellung zu welchem Teil gehoert, steht nur in const.py (PARTS) und
 * kommt von Home Assistant mit (cfg.parts). Hier stehen Namen und Bedienung.
 * Tasten "bk...", die gelesene Datei liegt in a._imp, die Auswahl zum Export in a._exp.
 * ========================================================================== */
import { tr, LOC } from "./texte.js?v=0.54.0";
export const OWN = "geraete_eigen";
// Teil: Symbol, Name, Erklaerung. Reihenfolge = Reihenfolge auf der Seite
export const PART_INFO = {
  raeume: ["mdi:sofa-outline", tr("Grundriss und Einrichtung"), tr("Räume, Möbel, Wände, Böden, Fenster und Türen")],
  geraete: ["mdi:floor-plan", tr("Räume und Geräte"), tr("Reihenfolge, Ausgeblendetes, Medien, Kontakte, Kameras, Personen")],
  uebersicht: ["mdi:view-dashboard-outline", tr("Dashboards"), tr("Haus, Etage, Raum und Statuskarten für Tablet und iPhone, Kalender, Listen")],
  anzeige: ["mdi:palette-outline", tr("Anzeige"), tr("Titel, Farben, Startansicht, Bildschirmschoner")],
  beschattung: ["mdi:window-shutter-auto", tr("Beschattung"), tr("Regeln für Rollläden")],
  licht: ["mdi:lightbulb-auto-outline", tr("Licht"), tr("Regeln für Licht bei Bewegung")],
  reinigung: ["mdi:robot-vacuum", tr("Reinigung"), tr("Reinigungspläne und Raumreinigung")],
  energie: ["mdi:lightning-bolt-outline", tr("Energie"), tr("Anzeige, Speicher, Überschuss, Preis")],
  rauch: ["mdi:smoke-detector-variant", tr("Rauchmelder"), tr("Meldungen und Maßnahmen")],
  wandpanel: ["mdi:tablet-dashboard", tr("Wandpanel"), tr("Tablet mit Bewegungsmelder")],
  [OWN]: ["mdi:tablet-cellphone", tr("Eigene Einstellungen der Geräte"), tr("Auch die Bildschirmschoner")],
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
    const rules = (o) => (len(o) ? tr("{0}, {1} eingeschaltet", n(len(o), tr("Regel"), tr("Regeln")), on(o)) : tr("Keine Regeln"));
    return { raeume: () => (L.length ? `${n(L.length, tr("eingerichteter Raum"), tr("eingerichtete Räume"))}, ${n(L.reduce((k, l) => k + (l.items?.length || 0), 0), tr("Möbelstück"), tr("Möbelstücke"))}` : tr("Noch kein Raum eingerichtet")),
      beschattung: () => rules(c.shades), licht: () => `${rules(c.light_rules)}${c.away?.on ? tr(", Anwesenheit eingeschaltet") : ""}`, reinigung: () => (len(c.clean_plans) ? tr("{0}, {1} eingeschaltet", n(len(c.clean_plans), tr("Plan"), tr("Pläne")), on(c.clean_plans)) : tr("Keine Pläne")),
      wandpanel: () => (c.tablet?.on ? tr("Eingeschaltet") : tr("Aus")), [OWN]: () => (len(devices) ? n(len(devices), tr("Gerät"), tr("Geräte")) : tr("Kein Gerät")) }[p]?.() || PART_INFO[p][2];
  }
  const rows = (list, chosen, act, sub) => list.map((p) => `<div class="sr" data-key="${act}-${p}"><span class="ic">${ico(PART_INFO[p][0])}</span>${text(PART_INFO[p][1], sub(p))}<button class="sw${chosen.includes(p) ? " on" : ""}" role="switch" aria-checked="${chosen.includes(p)}" aria-label="${esc(PART_INFO[p][1])}" data-act="${act}" data-id="${p}"><i></i></button></div>`).join("");
  const all = (list, chosen, act) => `<button class="sr" data-act="${act}" data-id="*">${text(chosen.length === list.length ? tr("Alle abwählen") : tr("Alle auswählen"))}</button>`;
  const flip = (l, x) => (l.includes(x) ? l.filter((y) => y !== x) : [...l, x]);

  function page(a) {
    const P = ids(a), f = a._imp, prev = a._cfg.previous, intro = tr("Sichert alle Einstellungen des Panels in einer Datei, komplett oder nur ausgewählte Teile.");
    if (!a._cfg.parts) return [tr("Export und Import"), intro, grp("", "", tr("Verfügbar nach dem Neustart von Home Assistant."))];
    const back = prev ? grp(tr("Stand davor"), "", tr("Gesichert am {0}, vor dem letzten Import oder Zurücksetzen.", dev.when(prev))) + `<button class="wide" data-act="impback">${tr("Zu diesem Stand zurückkehren")}</button>` : "";
    if (f) {
      const some = f.rooms !== null, looks = Object.keys(f.config.looks || {}).sort((x, y) => (room(a, x) || x).localeCompare(room(a, y) || y, LOC)), bad = !f.pick.length || (f.pick.includes("raeume") && some && !f.rooms.length);
      return [tr("Wiederherstellen"), tr("{0}, gesichert am {1} mit Version {2}", f.name, dev.when(f.created), f.version),
        grp(tr("Was soll wiederhergestellt werden?"), (f.parts.length > 1 ? all(f.parts, f.pick, "bkin") : "") + rows(f.parts, f.pick, "bkin", (p) => sum(p, f.config, f.devices)), tr("Ausgewähltes wird vollständig ersetzt, alles andere bleibt, wie es ist.{0}{1}", f.parts.length < P.length ? tr(" Die Datei enthält nur diese Teile.") : "", f.odd ? tr(" Die Datei stammt aus einer neueren Version. Was diese Version nicht kennt, wird ausgelassen.") : "")) +
        (f.pick.includes("raeume") && looks.length ? grp(tr("Welche Räume?"), toggle(tr("Nur einzelne Räume"), some ? tr("Grundriss, Wandhöhen und Vorgaben bleiben unverändert") : tr("Aus: alles aus „Grundriss und Einrichtung“"), some, 'data-act="bksome"') +
          (some ? looks.map((r) => toggle(room(a, r) || r, room(a, r) ? n(f.config.looks[r].items?.length || 0, tr("Möbelstück"), tr("Möbelstücke")) : tr("Diesen Raum gibt es nicht mehr"), f.rooms.includes(r), `data-act="bkroom" data-id="${esc(r)}"`)).join("") : "")) : "") +
        `<button class="wide go" data-act="bkgo"${bad ? " disabled" : ""}>${tr("Wiederherstellen")}</button><button class="wide" data-act="bkno">${tr("Abbrechen")}</button>`];
    }
    const chosen = a._exp || P, own = a._base?.devices || {};
    return [tr("Export und Import"), intro,
      grp(tr("Exportieren"), all(P, chosen, "bkout") + rows(P, chosen, "bkout", (p) => sum(p, a._base || {}, own)), tr("Die Datei enthält Namen von Räumen, Geräten und Personen, aber keine Passwörter. Nicht enthalten ist, was Home Assistant selbst verwaltet: die Geräte und Bereiche, die Quellen des Energie-Dashboards, die Startseite für alle und Verlaufsdaten. Dafür ist die Sicherung von Home Assistant da.")) +
      `<button class="wide go" data-act="bkexp"${chosen.length ? "" : " disabled"}>${chosen.length === P.length ? tr("Alles exportieren") : tr("{0} exportieren", n(chosen.length, tr("Teil"), tr("Teile")))}</button>` +
      grp(tr("Wiederherstellen"), "", tr("Du siehst zuerst, was in der Datei steckt, und wählst dann aus. Geändert wird erst nach deiner Bestätigung.")) + `<label class="wide file">${tr("Datei auswählen")}<input type="file" id="f-imp" data-act="impfile" accept=".json,application/json"></label>` + back];
  }

  async function download(a) {
    const P = ids(a), l = a._exp || P;
    try {                                // unterschriebene Adresse wie bei den Sicherungen von HA, laeuft auch in der App
      const { path } = await a._hass.callWS({ type: "auth/sign_path", path: `/api/home_panel/export${l.length === P.length ? "" : `?parts=${l.join(",")}`}` });
      const e = document.createElement("a"); e.href = a._hass.hassUrl?.(path) ?? path; e.download = ""; e.style.display = "none";
      document.body.append(e); e.click(); e.remove();
    } catch (e) { a._say(tr("Export nicht möglich: {0}", e?.message || tr("unbekannter Fehler"))); }
  }
  function restore(a) {
    const f = a._imp, names = f.pick.map((p) => PART_INFO[p][1]), few = f.pick.includes("raeume") && f.rooms !== null;
    const what = few && f.pick.length === 1 ? n(f.rooms.length, tr("Raum"), tr("Räume")) : f.pick.length > 3 ? n(names.length, tr("Teil"), tr("Teile")) : names.map((x) => `„${x}“`).join(", ");
    a._ask(tr("Jetzige Einstellungen ersetzen: {0}?{1} Der jetzige Stand wird vorher gesichert.", what, f.pick.some((p) => RULES.includes(p)) ? tr(" Eingeschaltete Regeln gelten sofort.") : ""), tr("Ersetzen"), () =>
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
    if (x?.app !== "home-panel" || typeof x.config !== "object" || !x.config) { a._say(tr("Das ist keine Sicherung von Home-Panel")); return; }
    const known = new Set(Object.values(a._cfg.parts).flat()), P = ids(a), devices = x.devices && typeof x.devices === "object" ? x.devices : {};
    const config = Object.fromEntries(Object.entries(x.config).filter(([k]) => known.has(k)));      // Unbekanntes aus neueren Versionen weglassen
    const parts = Array.isArray(x.parts) ? P.filter((p) => x.parts.includes(p)) : P;               // aeltere Dateien enthalten immer alles
    if (!parts.length) { a._say(tr("In dieser Datei steckt nichts, was diese Version kennt")); return; }
    a._imp = { name: f.name, created: x.created, version: String(x.version || tr("unbekannt")), level: Number(x.level) || 0, config, devices, parts, pick: parts, rooms: null, odd: len(config) < len(x.config) };
    a._queue();
  }
  return { page, click, file };
}
