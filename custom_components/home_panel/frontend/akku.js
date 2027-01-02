/* ============================================================================
 * Easy-Home-Panel - Einstellungen > Energie > Speicher: Akku nach Prognose
 * Entschieden und geschaltet wird in Home Assistant (battery.py), hier stehen nur
 * Einstellungen und Anzeige. Erscheint nur mit einer steuerbaren Anker Solarbank.
 * Tasten "ba...", gespeichert unter "battery".
 * ========================================================================== */
import { tr } from "./texte.js?v=0.61.0";
export function makeBattery(H, UI) {
  const { esc, ico, num } = H, { grp, text, pick } = UI;
  const rule = (a) => a._cfg.battery, live = (a) => a._cfg.battery_state || {};
  const save = (a, part) => a._save({ battery: { ...a._cfg.battery, ...part } });
  const kwh = (n) => (n == null ? tr("unbekannt") : tr("{0} kWh", num(n, 1)));
  // Zahl mit Minus und Plus: Feld, Text, Erklaerung, Schritt, kleinster und groesster Wert, Einheit
  const number = (a, k, t, sub, step, lo, hi, unit) => { const v = rule(a)[k], d = `data-id="${k}" data-lo="${lo}" data-hi="${hi}"`,
    b = (n, icon, w) => `<button class="rb" data-act="bastep" ${d} data-v="${n}" aria-label="${esc(t)} ${w}"${(n < 0 ? v <= lo : v >= hi) ? " disabled" : ""}>${ico(icon)}</button>`;
    return `<div class="sr" data-key="ba-${k}">${text(t, sub)}${b(-step, "mdi:minus", tr("kleiner"))}<label class="mtr"><input type="number" inputmode="numeric" step="1" min="${lo}" max="${hi}" value="${v}" id="ba-${k}" data-act="banum" ${d} aria-label="${esc(t)}"/>${unit}</label>${b(step, "mdi:plus", tr("größer"))}</div>`; };
  const put = (a, d, v) => { const n = Math.round(v); if (!(n >= Number(d.lo) && n <= Number(d.hi))) return a._queue(); save(a, { [d.id]: n }); };

  // Was die Regel gerade tut und warum
  function status(a) {
    const r = rule(a), s = live(a), watch = r.mode === "watch", dyn = r.style === "dyn", limit = `${num(s.limit ?? r.limit, 0)}\u00a0W`;
    if (s.error) return ["mdi:alert-circle-outline", tr("Problem"), s.error];
    if (s.paused) return ["mdi:hand-back-right-outline", tr("Pausiert bis morgen"), tr("Der Betriebsmodus wurde außerhalb der Regel umgestellt")];
    const why = { offline: tr("Die Solarbank ist gerade nicht erreichbar"), device: tr("Keine steuerbare Solarbank gefunden"), forecast: tr("Keine Prognose vorhanden, es bleibt beim letzten Stand"), capacity: tr("Die Kapazität des Speichers ist unbekannt"), average: tr("Noch kein Durchschnittsverbrauch, es bleibt beim letzten Stand"),
      sun: tr("Die Prognose deckt den Verbrauch"), high: tr("Wenig Sonne, aber der Speicher ist voll genug. Gedrosselt wird ab {0} %", r.low), low: tr("Wenig Sonne und höchstens {0} % im Speicher", r.low), min: tr("Höchstens {0} % im Speicher, deshalb nur das Minimum", r.min), share: tr("Speicher und Sonne, gleichmäßig auf 24 Stunden verteilt"), enough: tr("Speicher und Sonne reichen für den Tag"), fill: tr("Wenig Sonne. Volle Leistung gibt es ab {0} %", r.high) }[s.reason] || tr("Wird gerade berechnet");
    if (!s.want) return ["mdi:timer-sand", tr("Wartet"), why];
    const full = s.want === "full";
    return [full ? "mdi:battery-arrow-down-outline" : "mdi:battery-lock", `${watch ? tr("Würde jetzt gelten: ") : ""}${full ? tr("Volle Leistung") : tr("{0} höchstens {1}", dyn ? tr("Abgabe") : tr("Gedrosselt auf"), limit)}`, why];
  }
  function section(a) {
    const r = rule(a), s = live(a); if (!r?.mode || (!s.found && r.mode === "off")) return "";      // vor dem Neustart nach einem Update fehlt die Regel noch
    const [icon, title, why] = r.mode === "off" ? [] : status(a), own = r.use > 0, dyn = r.style === "dyn";
    const row = (t, sub, v) => `<div class="sr">${text(t, sub)}<span class="val">${esc(v)}</span></div>`;
    return grp(tr("Akku nach Prognose"), pick(tr("Regel"), tr("Bei wenig Sonne gibt die Solarbank weniger ab, und der Speicher kann sich füllen"), "ba-mode", [["off", tr("Aus")], ["watch", tr("Nur anzeigen")], ["on", tr("Ein")]], r.mode, 'data-act="bamode"') +
      (r.mode === "off" ? "" : `<div class="sr" data-key="ba-now"><span class="ic">${ico(icon)}</span>${text(title, why)}${s.paused ? `<button class="wide" data-act="bago">${tr("Fortsetzen")}</button>` : ""}</div>` +
        (s.need != null || s.forecast != null ? row(tr("Prognose {0}", s.day ? tr(s.day) : tr("heute")), tr("Aus dem Energie-Dashboard"), kwh(s.forecast)) + (dyn && s.store != null ? row(tr("Im Speicher über {0} %", r.min), "", kwh(s.store)) + row(tr("Sonne in den nächsten 24 Stunden"), "", kwh(s.sun)) : "") + (own ? "" : row(tr("Durchschnitt je Tag"), s.days ? tr("Aus {0} {1} mit Werten", s.days, s.days === 1 ? tr("Tag¦Anzahl") : tr("Tagen")) : "", kwh(s.need))) : "")),
      r.mode === "watch" ? tr("Die Regel schaltet noch nichts und zeigt nur, wie sie entscheiden würde.") : "") +
      grp("", pick(tr("Berechnung der Abgabe"), dyn ? tr("Nach Ladestand und Prognose") : tr("Immer dieselbe Leistung"), "ba-style", [["fix", tr("Fest")], ["dyn", tr("Dynamisch")]], r.style, 'data-act="bastyle"') +
        (dyn ? number(a, "min", tr("Mindestladestand"), tr("Darunter gibt die Solarbank nur noch das Minimum ab"), 5, 5, 90, "%") + number(a, "least", tr("Minimum"), tr("Kleinste Abgabeleistung"), 10, 0, 500, "W") :
        number(a, "limit", tr("Höchste Abgabe"), tr("Solange gedrosselt wird"), 50, 50, 2500, "W") +
        number(a, "low", tr("Drosseln bis"), tr("Bis zu diesem Ladestand wird gespart"), 5, 5, r.high - 5, "%") + number(a, "high", tr("Volle Leistung ab"), tr("Ab diesem Ladestand wird nicht mehr gedrosselt, bis die untere Grenze wieder erreicht ist"), 5, r.low + 5, 100, "%")) +
        pick(tr("Zeitraum für den Durchschnitt"), own ? tr("Zurzeit gilt dein eigener Wert") : tr("Die letzten vollen Tage"), "ba-days", [[7, tr("7 Tage")], [14, tr("14 Tage")], [30, tr("30 Tage")], [90, tr("90 Tage")]], own ? null : r.days, 'data-act="badays"') +
        `<label class="sr">${text(tr("Eigener Tagesverbrauch"), tr("Leer: Durchschnitt aus der Statistik"))}<span class="mtr"><input type="number" inputmode="decimal" step="0.1" min="0" max="200" id="ba-use" data-act="bause" value="${own ? r.use : ""}" aria-label="${tr("Eigener Tagesverbrauch in Kilowattstunden")}"/>${tr("kWh")}</span></label>`,
        (dyn ? tr("Die Energie über dem Mindestladestand und die erwartete Sonne werden auf 24 Stunden verteilt. Reicht beides für einen ganzen Tag, gilt die volle Leistung. ") : "") + tr("Volle Leistung gilt, sobald die Prognose mindestens so hoch ist wie der Tagesverbrauch. Ab Sonnenuntergang zählt die Prognose für morgen. Bei voller Leistung regelt die Solarbank selbst nach deinem Verbrauch. Eine Begrenzung in der Anker-App muss dafür aufgehoben sein."));
  }
  // Kurzer Stand fuer die Liste der Seiten
  const value = (a) => ({ off: tr("Aus"), watch: tr("Nur anzeigen"), on: tr("Ein") }[rule(a)?.mode] || "");
  function click(a, act, d) {
    if (act === "bastep") { put(a, d, Number(rule(a)[d.id]) + Number(d.v)); return true; }
    if (act === "bago") { a._hass.callWS({ type: "home_panel/battery/resume" }).catch((e) => a._say(tr("Hat nicht geklappt: {0}", e?.message || tr("unbekannter Fehler")))); return true; }
    return false;
  }
  function change(a, act, d, value) {
    if (act === "bamode") {
      if (value === "on" && rule(a).mode !== "on") a._ask(tr("Easy-Home-Panel steuert danach den Betriebsmodus und die Abgabeleistung der Solarbank. Hast du die Begrenzung in der Anker-App aufgehoben?"), tr("Einschalten"), () => save(a, { mode: "on" }));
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
