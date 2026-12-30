/* ============================================================================
 * Home-Panel - Einstellungen > Energie > Speicher: Akku nach Prognose
 * Entschieden und geschaltet wird in Home Assistant (battery.py), hier stehen nur
 * Einstellungen und Anzeige. Erscheint nur mit einer steuerbaren Anker Solarbank.
 * Tasten "ba...", gespeichert unter "battery".
 * ========================================================================== */
export function makeBattery(H, UI) {
  const { esc, ico, num } = H, { grp, text, pick } = UI;
  const rule = (a) => a._cfg.battery, live = (a) => a._cfg.battery_state || {};
  const save = (a, part) => a._save({ battery: { ...a._cfg.battery, ...part } });
  const kwh = (n) => (n == null ? "unbekannt" : `${num(n, 1)}\u00a0kWh`);
  // Zahl mit Minus und Plus: Feld, Text, Erklaerung, Schritt, kleinster und groesster Wert, Einheit
  const number = (a, k, t, sub, step, lo, hi, unit) => { const v = rule(a)[k], d = `data-id="${k}" data-lo="${lo}" data-hi="${hi}"`,
    b = (n, icon, w) => `<button class="rb" data-act="bastep" ${d} data-v="${n}" aria-label="${esc(t)} ${w}"${(n < 0 ? v <= lo : v >= hi) ? " disabled" : ""}>${ico(icon)}</button>`;
    return `<div class="sr" data-key="ba-${k}">${text(t, sub)}${b(-step, "mdi:minus", "kleiner")}<label class="mtr"><input type="number" inputmode="numeric" step="1" min="${lo}" max="${hi}" value="${v}" id="ba-${k}" data-act="banum" ${d} aria-label="${esc(t)}"/>${unit}</label>${b(step, "mdi:plus", "größer")}</div>`; };
  const put = (a, d, v) => { const n = Math.round(v); if (!(n >= Number(d.lo) && n <= Number(d.hi))) return a._queue(); save(a, { [d.id]: n }); };

  // Was die Regel gerade tut und warum
  function status(a) {
    const r = rule(a), s = live(a), watch = r.mode === "watch", dyn = r.style === "dyn", limit = `${num(s.limit ?? r.limit, 0)}\u00a0W`;
    if (s.error) return ["mdi:alert-circle-outline", "Problem", s.error];
    if (s.paused) return ["mdi:hand-back-right-outline", "Pausiert bis morgen", "Der Betriebsmodus wurde außerhalb der Regel umgestellt"];
    const why = { offline: "Die Solarbank ist gerade nicht erreichbar", device: "Keine steuerbare Solarbank gefunden", forecast: "Keine Prognose vorhanden, es bleibt beim letzten Stand", capacity: "Die Kapazität des Speichers ist unbekannt", average: "Noch kein Durchschnittsverbrauch, es bleibt beim letzten Stand",
      sun: "Die Prognose deckt den Verbrauch", high: `Wenig Sonne, aber der Speicher ist voll genug. Gedrosselt wird ab ${r.low}\u00a0%`, low: `Wenig Sonne und höchstens ${r.low}\u00a0% im Speicher`, min: `Höchstens ${r.min}\u00a0% im Speicher, deshalb nur das Minimum`, share: "Speicher und Sonne, gleichmäßig auf 24 Stunden verteilt", enough: "Speicher und Sonne reichen für den Tag", fill: `Wenig Sonne. Volle Leistung gibt es ab ${r.high}\u00a0%` }[s.reason] || "Wird gerade berechnet";
    if (!s.want) return ["mdi:timer-sand", "Wartet", why];
    const full = s.want === "full";
    return [full ? "mdi:battery-arrow-down-outline" : "mdi:battery-lock", `${watch ? "Würde jetzt gelten: " : ""}${full ? "Volle Leistung" : `${dyn ? "Abgabe" : "Gedrosselt auf"} höchstens ${limit}`}`, why];
  }
  function section(a) {
    const r = rule(a), s = live(a); if (!r?.mode || (!s.found && r.mode === "off")) return "";      // vor dem Neustart nach einem Update fehlt die Regel noch
    const [icon, title, why] = r.mode === "off" ? [] : status(a), own = r.use > 0, dyn = r.style === "dyn";
    const row = (t, sub, v) => `<div class="sr">${text(t, sub)}<span class="val">${esc(v)}</span></div>`;
    return grp("Akku nach Prognose", pick("Regel", "Kommt wenig Sonne, gibt die Solarbank nur wenig ab und der Speicher füllt sich", "ba-mode", [["off", "Aus"], ["watch", "Nur anzeigen"], ["on", "Ein"]], r.mode, 'data-act="bamode"') +
      (r.mode === "off" ? "" : `<div class="sr" data-key="ba-now"><span class="ic">${ico(icon)}</span>${text(title, why)}${s.paused ? `<button class="wide" data-act="bago">Fortsetzen</button>` : ""}</div>` +
        (s.need != null || s.forecast != null ? row(`Prognose ${s.day || "heute"}`, "Aus dem Energie-Dashboard", kwh(s.forecast)) + (dyn && s.store != null ? row(`Im Speicher über ${r.min}\u00a0%`, "", kwh(s.store)) + row("Sonne in den nächsten 24 Stunden", "", kwh(s.sun)) : "") + (own ? "" : row("Durchschnitt je Tag", s.days ? `Aus ${s.days} ${s.days === 1 ? "Tag" : "Tagen"} mit Werten` : "", kwh(s.need))) : "")),
      r.mode === "watch" ? "Es wird nichts geschaltet. So siehst du vorher, wie die Regel entscheiden würde." : "") +
      grp("", pick("Abgabe bei wenig Sonne", dyn ? "Nach Ladestand und Prognose" : "Immer dieselbe Leistung", "ba-style", [["fix", "Fest"], ["dyn", "Dynamisch"]], r.style, 'data-act="bastyle"') +
        (dyn ? number(a, "min", "Mindestladestand", "Darunter gibt es nur noch das Minimum", 5, 5, 90, "%") + number(a, "least", "Minimum", "Kleinste Abgabeleistung", 10, 0, 500, "W") :
        number(a, "limit", "Gedrosselte Leistung", "So viel gibt die Solarbank höchstens ab", 50, 50, 2500, "W") +
        number(a, "low", "Drosseln bis", "Bis zu diesem Ladestand wird gespart", 5, 5, r.high - 5, "%") + number(a, "high", "Volle Leistung ab", "Danach darf der Speicher wieder bis zur unteren Grenze abgeben", 5, r.low + 5, 100, "%")) +
        pick("Durchschnitt aus", own ? "Zurzeit gilt dein eigener Wert" : "Die letzten vollen Tage", "ba-days", [[7, "7 Tage"], [14, "14 Tage"], [30, "30 Tage"], [90, "90 Tage"]], own ? null : r.days, 'data-act="badays"') +
        `<label class="sr">${text("Eigener Tagesverbrauch", "Leer: Durchschnitt aus der Statistik")}<span class="mtr"><input type="number" inputmode="decimal" step="0.1" min="0" max="200" id="ba-use" data-act="bause" value="${own ? r.use : ""}" aria-label="Eigener Tagesverbrauch in Kilowattstunden"/>kWh</span></label>`,
        (dyn ? "Verteilt wird, was über dem Mindestladestand im Speicher ist, dazu die Sonne der nächsten 24 Stunden. Reicht das für einen ganzen Tag, gilt die volle Leistung. " : "") + "Volle Leistung gilt, sobald die Prognose mindestens so hoch ist wie der Tagesverbrauch. Ab Sonnenuntergang zählt die Prognose für morgen. Bei voller Leistung regelt die Solarbank selbst nach deinem Verbrauch. Eine Begrenzung in der Anker-App muss dafür aufgehoben sein.");
  }
  // Kurzer Stand fuer die Liste der Seiten
  const value = (a) => ({ off: "Aus", watch: "Nur anzeigen", on: "Ein" }[rule(a)?.mode] || "");
  function click(a, act, d) {
    if (act === "bastep") { put(a, d, Number(rule(a)[d.id]) + Number(d.v)); return true; }
    if (act === "bago") { a._hass.callWS({ type: "home_panel/battery/resume" }).catch((e) => a._say(`Hat nicht geklappt: ${e?.message || "unbekannter Fehler"}`)); return true; }
    return false;
  }
  function change(a, act, d, value) {
    if (act === "bamode") {
      if (value === "on" && rule(a).mode !== "on") a._ask("Home-Panel steuert danach den Betriebsmodus und die Abgabeleistung der Solarbank. Hast du die Begrenzung in der Anker-App aufgehoben?", "Einschalten", () => save(a, { mode: "on" }));
      else save(a, { mode: value });
    } else if (act === "bastyle") save(a, { style: value });
    else if (act === "badays") save(a, { days: Number(value), use: 0 });
    else if (act === "banum") put(a, d, value === "" ? NaN : Number(value));
    else if (act === "bause") { const v = Number(String(value).replace(",", ".")); if (value !== "" && !(v >= 0 && v <= 200)) a._queue(); else save(a, { use: Math.round(v * 10) / 10 }); }
    else return false;
    return true;
  }
  return { section, value, click, change };
}
