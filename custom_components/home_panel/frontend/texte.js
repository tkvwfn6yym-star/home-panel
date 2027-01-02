/* ============================================================================
 * Easy-Home-Panel - Sprache der Oberflaeche
 * Die Texte stehen im Code auf Deutsch. Fuer jede weitere Sprache gibt es eine
 * Datei texte/<sprache>.json mit { "deutscher Text": "Uebersetzung" }. Fehlt ein
 * Eintrag, erscheint der deutsche Text. {0}, {1} ... sind Platzhalter fuer Werte.
 *
 * Neue Sprache: texte/en.json kopieren, uebersetzen, Kuerzel in LANGS eintragen
 * (und in LANGS in texte.py, dort fuer Handy-Meldungen und Durchsagen).
 * Die Texte muessen geladen sein, bevor home-panel.js startet, das macht start.js.
 * ========================================================================== */
export const LANGS = ["de", "en", "fr", "nl", "es", "it"];
let dict = {};
export let LANG = "de", LOC = "de-DE";          // LOC = Schreibweise von Zahlen, Datum und Uhrzeit

// Sprache zu einer Angabe aus Home Assistant ("de", "de-CH", "en-GB" ...); Unbekanntes wird Englisch
export const pick = (l) => { const k = String(l || "de").toLowerCase().split(/[-_]/)[0]; return LANGS.includes(k) ? k : "en"; };
// 12 oder 24 Stunden richtet sich nach dem Benutzerprofil in Home Assistant
export const locale = (l, time) => { const base = pick(l) === "de" ? "de-DE" : pick(l) === String(l).toLowerCase().split(/[-_]/)[0] ? String(l).replace("_", "-") : "en"; return time === "24" ? `${base}-u-hc-h23` : time === "12" ? `${base}-u-hc-h12` : base; };

// Stunden mit fuehrender Null nur im Deutschen (08:05, aber 8:05 PM)
export const HOUR = () => (LANG === "de" ? "2-digit" : "numeric");

export function use(lang, words, loc = locale(lang)) { LANG = pick(lang); dict = words || {}; LOC = loc; }
export async function load(hass) {
  const l = pick(hass?.language), loc = locale(hass?.language, hass?.locale?.time_format);
  if (l === "de") return use("de", {}, loc);
  const url = new URL(`./texte/${l}.json`, import.meta.url); url.search = new URL(import.meta.url).search;      // gleiche Version wie diese Datei
  const r = await fetch(url); if (!r.ok) throw new Error(`${l}.json: ${r.status}`);
  use(l, await r.json(), loc);
}
// Text in der eingestellten Sprache, Werte werden der Reihe nach eingesetzt.
// Hat ein deutsches Wort zwei Bedeutungen, unterscheidet sie ein Zusatz: "Titel¦Musik" (wird nie angezeigt).
export const tr = (text, ...v) => { const s = Object.hasOwn(dict, text) ? dict[text] : text.split("¦")[0]; return v.length ? s.replace(/\{(\d)\}/g, (m, i) => (i < v.length ? String(v[i] ?? "") : m)) : s; };
