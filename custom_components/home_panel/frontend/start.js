/* ============================================================================
 * Easy-Home-Panel - Start: erst die Sprache laden, dann die Oberflaeche
 * Home Assistant laedt diese Datei und setzt hass, panel, narrow und route. Das
 * Element gibt es sofort, es reicht die Werte an home-panel-app weiter, sobald
 * Texte und Oberflaeche da sind. So kennt jede Datei beim Laden schon die Sprache.
 * ========================================================================== */
import { load, pick, locale } from "./texte.js?v=0.63.0";
const PROPS = ["hass", "panel", "narrow", "route"], key = (h) => `${pick(h?.language)}|${locale(h?.language, h?.locale?.time_format)}`;
let ready = null, used = null;

class HomePanelStart extends HTMLElement {
  connectedCallback() {
    this.style.display = "contents";      // selbst unsichtbar, Masse und Hoehe bestimmt home-panel-app
    // Werte, die vor dem Laden dieser Datei gesetzt wurden, nachtraeglich uebernehmen
    for (const k of PROPS) if (Object.hasOwn(this, k)) { const v = this[k]; delete this[k]; this[k] = v; }
  }
  _set(k, v) {
    (this._v ??= {})[k] = v;
    if (this._app) this._app[k] = v; else if (k === "hass" && v) this._start(v);
    // Sprache im Benutzerprofil geaendert: einmal neu laden, damit alle Texte stimmen
    if (k === "hass" && v && used && key(v) !== used) { used = null; location.reload(); }
  }
  async _start(hass) {
    if (this._busy) return; this._busy = true;
    try {
      ready ??= load(hass).catch((e) => console.warn("Easy-Home-Panel: could not load the language, falling back to German", e)).then(() => { used = key(hass); return import("./home-panel.js?v=0.63.0"); });
      await ready;
      const app = document.createElement("home-panel-app"); for (const k of PROPS) if (this._v[k] !== undefined) app[k] = this._v[k];
      this._app = app; this.replaceChildren(app);
    } catch (e) {
      ready = null; this._busy = false; console.error("Easy-Home-Panel", e);
      this.textContent = "Easy-Home-Panel konnte nicht geladen werden. Bitte Seite neu laden. / Easy-Home-Panel could not be loaded. Please reload the page.";
    }
  }
}
for (const k of PROPS) Object.defineProperty(HomePanelStart.prototype, k, { get() { return this._v?.[k]; }, set(v) { this._set(k, v); } });
if (!customElements.get("home-panel-start")) customElements.define("home-panel-start", HomePanelStart);
