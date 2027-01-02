/* ============================================================================
 * Easy-Home-Panel - Einstellungen > Automationen
 * Bisher: Rolllaeden, eine Regel je Rollladen. Gerechnet und gefahren wird in Home
 * Assistant (shades.py), hier stehen nur Einstellungen und Anzeige. Alles erscheint nur,
 * wenn es passende Geraete gibt (Melder, Steckdosen mit Leistungsmessung, Szenen).
 * ========================================================================== */
import { tr, LOC } from "./texte.js?v=0.62.0";
const COMPASS = [[0, tr("Nord")], [45, tr("Nordost")], [90, tr("Ost")], [135, tr("Südost")], [180, tr("Süd")], [225, tr("Südwest")], [270, tr("West")], [315, tr("Nordwest")]];
const nearest = (deg) => COMPASS[Math.round(deg / 45) % 8][1];

export function makeAutomations(H, UI) {
  const { esc, ico, num, DEAD } = H, { grp, text, toggle, link, pick, drop } = UI;
  const S = (a) => a._hass.states, name = (a, id) => S(a)[id]?.attributes.friendly_name || id;
  const sorted = (a, l) => [...l].sort((x, y) => name(a, x).localeCompare(name(a, y), LOC));
  const ready = (a) => "on" in a._cfg.shade_defaults;      // fehlt, solange HA nach einem Update noch nicht neu gestartet ist
  const covers = (a) => !ready(a) ? [] : sorted(a, Object.keys(S(a)).filter((i) => i.startsWith("cover.") && !S(a)[i].attributes.entity_id && a._roomOf(i) && !["awning", "garage", "gate", "door", "damper", "window"].includes(S(a)[i].attributes.device_class) &&
    (S(a)[i].attributes.current_position !== undefined || a._cfg.shades[i])));             // ohne Stellung keine Regel, Gruppen auch nicht
  const rule = (a, c) => ({ ...a._cfg.shade_defaults, ...a._cfg.shades[c] });
  const live = (a, c) => a._cfg.shades_state?.[c] || {};
  const save = (a, c, part) => a._save({ shades: { ...a._cfg.shades, [c]: { ...a._cfg.shades[c], ...part } } });
  const others = (a, c) => (live(a, c).automations || []).filter((i) => S(a)[i]);
  const watts = (a, id) => { const s = S(a)[id], v = Number(s?.state); return !s || DEAD.includes(s.state) || isNaN(v) ? null : s.attributes.unit_of_measurement === "kW" ? v * 1000 : v; };
  const area = (a, id) => a._areaOf(id), roomName = (a, id) => a._hass.areas[area(a, id)]?.name || "";
  const meters = (a) => sorted(a, Object.keys(S(a)).filter((i) => i.startsWith("sensor.") && S(a)[i].attributes.device_class === "power" && !a._hass.entities[i]?.hidden));
  const sensors = (a) => sorted(a, Object.keys(S(a)).filter((i) => i.startsWith("binary_sensor.") && ["motion", "occupancy", "presence"].includes(S(a)[i].attributes.device_class) && !a._hass.entities[i]?.hidden));
  const contacts = (a) => sorted(a, Object.keys(S(a)).filter((i) => i.startsWith("binary_sensor.") && ["window", "door", "opening"].includes(S(a)[i].attributes.device_class) && area(a, i)));

  // Zahl mit Minus und Plus, laesst sich auch eintippen. i = Nummer des Geraets, sonst leer
  const number = (c, k, t, sub, v, step, lo, hi, unit, i = "") => { const d = `data-id="${esc(c)}" data-k="${k}" data-i="${i}" data-lo="${lo}" data-hi="${hi}"`,
    b = (n, icon, w) => `<button class="rb" data-act="shstep" ${d} data-v="${n}" aria-label="${esc(t)} ${w}"${n < 0 ? (v <= lo ? " disabled" : "") : v >= hi ? " disabled" : ""}>${ico(icon)}</button>`;
    return `<div class="sr" data-key="n-${k}${i}">${text(t, sub)}${b(-step, "mdi:minus", tr("kleiner"))}<label class="mtr"><input type="number" inputmode="numeric" step="1" min="${lo}" max="${hi}" value="${v}" id="sh-${k}${i}" data-act="shnum" ${d} aria-label="${esc(t)}"/>${unit}</label>${b(step, "mdi:plus", tr("größer"))}</div>`; };
  const sw = (c, k, t, sub, on) => toggle(t, sub, on, `data-act="shbool" data-id="${esc(c)}" data-k="${k}"`);
  const set = (c, k) => `data-act="shset" data-id="${esc(c)}" data-k="${k}"`;

  /* ---- Klartext ---- */
  function why(a, c) {
    const s = live(a, c), r = rule(a, c), by = (s.by || []).map((i) => name(a, i)).join(", ");
    if (!a._cfg.shades[c]) return tr("Noch keine Regel");
    if (!r.on) return tr("Regel ist ausgeschaltet");
    if (!s.reason) return tr("Wartet auf Home Assistant");
    const t = { sturm: tr("Sturm: geschlossen"), nacht: tr("Nacht: geschlossen"), fenster: tr("Fenster ist offen"), fenster_nacht: tr("Nacht, Fenster ist offen"),
      nutzung: tr("Raum in Nutzung{0}", by ? `: ${by}` : ""), sonne: tr("Sonnenschutz"), tag: tr("Tag: offen") }[s.reason] || s.reason;
    return s.held != null && !/^(sturm|fenster)/.test(s.reason) ? tr("Von Hand auf {0} % gestellt", s.held) : t;
  }
  const status = (a) => { const n = covers(a).filter((c) => rule(a, c).on).length; return n ? tr("{0} aktiv", n) : tr("Aus"); };

  /* ---- Seiten ---- */
  function listPage(a) {
    return [tr("Beschattung"), tr("Rollläden und Lamellen fahren von selbst: nach Uhrzeit, Sonne, Anwesenheit, laufenden Geräten und Sturm. Jeder Rollladen hat seine eigene Regel."),
      grp("", covers(a).map((c) => link("mdi:window-shutter-auto", name(a, c), [roomName(a, c), why(a, c)].filter(Boolean).join(", "), a._cfg.shades[c] ? (rule(a, c).on ? tr("Ein") : tr("Aus")) : "", "rolllaeden/" + c)).join(""),
        tr("Beim Anlegen einer Regel trägt Easy-Home-Panel Fensterkontakt und Melder aus demselben Raum ein."))];
  }
  function coverPage(a, c) {
    if (!S(a)[c] || !ready(a)) return null;
    const e = esc(c), here = area(a, c), pos = S(a)[c].attributes.current_position;
    if (!a._cfg.shades[c]) return [name(a, c), roomName(a, c), grp("", "", tr("Für diesen Rollladen gibt es noch keine Regel. Eine neue Regel ist zuerst ausgeschaltet, damit du alles in Ruhe einstellen kannst.")) + `<button class="wide go" data-act="shnew" data-id="${e}">${tr("Regel anlegen")}</button>`];
    const r = rule(a, c), s = live(a, c), old = others(a, c), busy = old.filter((i) => a._isOn(i)), sun = S(a)["sun.sun"]?.attributes;
    const mel = sensors(a), near = mel.filter((i) => area(a, i) === here || r.presence.includes(i)), far = mel.filter((i) => !near.includes(i));
    const gone = r.presence.filter((i) => !S(a)[i]), pw = meters(a), free = pw.filter((i) => !r.devices.some((d) => d.e === i));
    const label2 = (i) => (area(a, i) && area(a, i) !== here ? `${name(a, i)} (${roomName(a, i)})` : name(a, i));
    const scenes = sorted(a, Object.keys(S(a)).filter((i) => i.startsWith("scene.") && (area(a, i) === here || i === r.scene)));
    const useful = r.presence.length || r.devices.length;
    let out = grp("", sw(c, "on", tr("Regel eingeschaltet"), busy.length ? tr("Eine andere Automation steuert diesen Rollladen noch, siehe unten") : "", r.on) +
      `<div class="sr"><span class="ic">${ico("mdi:information-outline")}</span>${text(why(a, c), pos === undefined ? tr("Zurzeit nicht erreichbar") : tr("Steht auf {0} % (0 = zu, 100 = offen)", pos))}${r.on ? `<button class="chip soft" data-act="shgo" data-id="${e}">${s.held != null ? tr("Automatik fortsetzen") : tr("Jetzt anwenden")}</button>` : ""}</div>`,
      tr("Beim Einschalten der Regel bewegt sich noch nichts. Verstellst du den Rollladen von Hand, bleibt er so, bis er das nächste Mal nach Uhrzeit öffnet oder schließt."));
    if (old.length) out += grp(tr("Andere Automationen für diesen Rollladen"), old.map((i) => toggle(name(a, i), a._isOn(i) ? tr("Aktiv") : tr("Ausgeschaltet"), a._isOn(i), `data-act="shold" data-id="${esc(i)}"`)).join(""),
      tr("Schalte sie aus, bevor du die Regel einschaltest, sonst arbeiten beide gegeneinander. Gelöscht wird nichts."));
    out += grp(tr("Zeiten"), toggle(tr("Morgens öffnen, abends schließen"), "", !!(r.open && r.close), `data-act="shtimes" data-id="${e}"`) +
      (r.open && r.close ? `<label class="sr">${text(tr("Öffnen"))}<input type="time" id="sh-open" ${set(c, "open")} value="${esc(r.open)}"></label><label class="sr">${text(tr("Schließen"))}<input type="time" id="sh-close" ${set(c, "close")} value="${esc(r.close)}"></label>` : "") +
      drop(tr("Geschlossen halten, solange dieser Schalter an ist"), tr("Zum Beispiel ein Schlafmodus"), "sh-night", [["", tr("Kein Schalter")], ...sorted(a, Object.keys(S(a)).filter((i) => i.startsWith("input_boolean."))).map((i) => [i, name(a, i)])], r.night, set(c, "night")));
    out += grp(tr("Fenster oder Balkontür"), drop(tr("Kontakt"), tr("Bei offenem Fenster öffnet der Rollladen"), "sh-window", [["", tr("Kein Kontakt")], ...contacts(a).sort((x, y) => (area(a, y) === here) - (area(a, x) === here)).map((i) => [i, label2(i)])], r.window, set(c, "window")) +
      (r.window ? number(c, "vent", tr("Lüftungsspalt in der Nacht"), tr("Stellung bei offenem Fenster"), r.vent, 5, 0, 100, "%") + sw(c, "back", tr("Nach dem Lüften wieder schließen"), r.back ? "" : tr("Ausgeschaltet bleibt der Rollladen stehen"), r.back) : ""));
    out += grp(tr("Sonnenschutz"), sw(c, "sun", tr("Bei Sonne und Wärme absenken"), tr("Folgt dem Sonnenstand und lässt so viel Licht wie möglich herein"), r.sun) + (r.sun ? number(c, "temp_on", tr("Ab Außentemperatur"), "", r.temp_on, 1, -10, 45, "°C") +
      number(c, "temp_off", tr("Beenden bei"), "", r.temp_off, 1, -15, 44, "°C") + number(c, "sun_pos", tr("Tiefste Stellung"), "", r.sun_pos, 5, 0, 100, "%") : ""), r.sun ? tr("Wirkt bei sonnigem oder teils bewölktem Wetter und endet, wenn es 10 Minuten lang trüb ist.") : "");
    if (r.sun || r.use_sun) out += grp(tr("Richtung des Fensters"), pick(tr("Himmelsrichtung"), tr("Eingestellt: {0}°, {1}", r.azimuth, nearest(r.azimuth)), "sh-dir", COMPASS, COMPASS.some(([d]) => d === r.azimuth) ? r.azimuth : null, set(c, "azimuth")) +
      number(c, "azimuth", tr("Genau in Grad"), sun?.azimuth != null ? tr("Die Sonne steht gerade bei {0}°", num(sun.azimuth, 0)) : "", r.azimuth, 1, 0, 359, "°"), tr("Tipp: Übernimm die Gradzahl der Sonne in dem Moment, in dem sie genau gerade auf das Fenster scheint."));
    if (mel.length || pw.length || useful) out += grp(tr("Beschattung, solange der Raum genutzt wird"),
      near.map((i) => toggle(label2(i), a._isOn(i) ? tr("Erkennt gerade jemanden") : DEAD.includes(S(a)[i].state) ? tr("Nicht erreichbar") : tr("Zurzeit niemand"), r.presence.includes(i), `data-act="shpres" data-id="${e}" data-e="${esc(i)}"`)).join("") +
      gone.map((i) => toggle(i, tr("Nicht mehr vorhanden"), true, `data-act="shpres" data-id="${e}" data-e="${esc(i)}"`)).join("") +
      (far.length ? drop(tr("Melder aus einem anderen Raum"), "", "sh-padd", [["", tr("Hinzufügen")], ...far.map((i) => [i, label2(i)])], "", `data-act="shpadd" data-id="${e}"`) : "") +
      (free.length ? drop(tr("Gerät an einer Steckdose"), tr("Erkannt am Stromverbrauch, zum Beispiel PC, Konsole oder Fernseher"), "sh-dadd", [["", tr("Hinzufügen")], ...free.sort((x, y) => (area(a, y) === here) - (area(a, x) === here)).map((i) => [i, label2(i)])], "", `data-act="shdadd" data-id="${e}"`) : ""),
      tr("Eines davon genügt. Der Rollladen öffnet erst wieder, wenn niemand mehr da ist und kein Gerät mehr läuft."));
    out += r.devices.map((d, i) => { const w = watts(a, d.e), on = (s.by || []).includes(d.e);
      return grp(label2(d.e), `<div class="sr"><span class="ic">${ico("mdi:power-socket-de")}</span>${text(w == null ? tr("Kein Messwert") : tr("Braucht gerade {0} W", num(w, 0)), r.on ? (on ? tr("Gilt als eingeschaltet") : tr("Gilt als ausgeschaltet")) : "")}<button class="rb" data-act="shddel" data-id="${e}" data-i="${i}" aria-label="${tr("{0} entfernen", esc(name(a, d.e)))}">${ico("mdi:delete-outline")}</button></div>` +
        number(c, "on", tr("Eingeschaltet über"), "", d.on, 5, d.off, 5000, "W", i) + number(c, "off", tr("Ausgeschaltet unter"), tr("Wert etwas über dem Standby-Verbrauch wählen"), d.off, 5, 0, d.on, "W", i)); }).join("");
    if (useful) out += grp(tr("So wird beschattet"), number(c, "use_pos", tr("Stellung"), tr("Steht er schon tiefer, bleibt er so"), r.use_pos, 5, 0, 100, "%") + number(c, "use_after", tr("Nachlauf"), tr("So lange warten, bis wieder geöffnet wird"), r.use_after, 1, 0, 120, "min") +
      sw(c, "use_day", tr("Nur bei Tag"), tr("Solange die Sonne über dem Horizont steht"), r.use_day) + sw(c, "use_sun", tr("Nur wenn die Sonne auf das Fenster scheint"), tr("Nach Sonnenstand und Wetter"), r.use_sun) +
      (r.devices.length && scenes.length ? drop(tr("Lichtszene bei laufendem Gerät"), tr("Danach stellt Easy-Home-Panel das vorherige Licht wieder her"), "sh-scene", [["", tr("Licht nicht ändern")], ...scenes.map((i) => [i, name(a, i)])], r.scene, set(c, "scene")) : ""));
    out += grp(tr("Sturm"), toggle(tr("Bei Sturm schließen"), tr("Hat Vorrang vor allem anderen, aber nur bei geschlossenem Fenster"), !!r.storm, `data-act="shstorm" data-id="${e}"`) + (r.storm ? number(c, "storm", tr("Ab Windgeschwindigkeit"), tr("Angabe des Wetterdienstes, nicht am Haus gemessen"), r.storm, 5, 20, 150, "km/h") : ""));
    return [name(a, c), roomName(a, c), out + `<button class="wide" data-act="shdel" data-id="${e}">${tr("Regel löschen")}</button>`];
  }

  /* ---- Bedienung ---- */
  function create(a, c) {                // Vorschlag aus den Geraeten desselben Raums
    const here = area(a, c), shape = Object.values(a._cfg.looks).flatMap((l) => l.ops || []).find((o) => o.b === c && o.e);
    const contact = shape?.e || contacts(a).find((i) => area(a, i) === here && a._openKind(i) !== "zimmertuer") || "";
    save(a, c, { on: false, storm: 55, window: contact, presence: sensors(a).filter((i) => area(a, i) === here) });
  }
  const withDevice = (r, i, part) => ({ devices: r.devices.map((d, n) => (n === Number(i) ? { ...d, ...part } : d)) });
  function put(a, d, value) {            // Zahl uebernehmen, immer innerhalb der Grenzen
    const v = Math.round(Math.max(Number(d.lo), Math.min(Number(d.hi), value))), r = rule(a, d.id);
    if (!Number.isFinite(v)) return a._queue();
    if (d.i !== "") return save(a, d.id, withDevice(r, d.i, { [d.k]: v }));
    const part = { [d.k]: v };           // Ende liegt immer unter dem Beginn
    if (d.k === "temp_on" && r.temp_off >= v) part.temp_off = v - 1;
    if (d.k === "temp_off" && r.temp_on <= v) part.temp_on = v + 1;
    save(a, d.id, part);
  }
  const service = (a, id, on) => a._call("automation", on ? "turn_on" : "turn_off", id);
  function click(a, act, d) {
    if (!act.startsWith("sh")) return false;
    const c = d.id, r = a._cfg.shades?.[c] ? rule(a, c) : null;
    switch (act) {
      case "shnew": create(a, c); return true;
      case "shdel": a._ask(tr("Regel für „{0}“ löschen?", name(a, c)), tr("Löschen"), () => { const all = { ...a._cfg.shades }; delete all[c]; a._save({ shades: all }); a._show("settings", "rolllaeden"); }); return true;
      case "shbool": {
        const busy = d.k === "on" && !r.on ? others(a, c).filter((i) => a._isOn(i)) : [];
        if (busy.length) a._ask(tr("{0} ausschalten und die neue Regel einschalten?", busy.map((i) => tr("„{0}“", name(a, i))).join(tr(tr(" und ")))), tr("Umstellen"), async () => {
          try { for (const i of busy) await a._hass.callService("automation", "turn_off", {}, { entity_id: i }); }
          catch (e) { return a._say(tr("Nicht umgestellt: {0}", e?.message || tr("unbekannter Fehler"))); }      // sonst liefen beide
          save(a, c, { on: true }); });
        else save(a, c, { [d.k]: !r[d.k] });
        return true;
      }
      case "shold": {
        const on = a._isOn(c), rival = Object.keys(a._cfg.shades).filter((x) => rule(a, x).on && others(a, x).includes(c));
        if (!on && rival.length) a._ask(tr("„{0}“ wieder einschalten? Die Regel für {1} wird dafür ausgeschaltet.", name(a, c), rival.map((x) => tr("„{0}“", name(a, x))).join(tr(tr(" und ")))), tr("Zurückstellen"), async () => {
          await a._save({ shades: { ...a._cfg.shades, ...Object.fromEntries(rival.map((x) => [x, { ...a._cfg.shades[x], on: false }])) } }); service(a, c, true); });
        else service(a, c, !on);
        return true;
      }
      case "shgo": a._hass.callWS({ type: "home_panel/shade/resume", cover: c }).catch((e) => a._say(tr("Hat nicht geklappt: {0}", e?.message || tr("unbekannter Fehler")))); return true;
      case "shtimes": { const D = a._cfg.shade_defaults; save(a, c, r.open && r.close ? { open: "", close: "" } : { open: D.open, close: D.close }); return true; }
      case "shstorm": save(a, c, { storm: r.storm ? 0 : 55 }); return true;
      case "shpres": save(a, c, { presence: r.presence.includes(d.e) ? r.presence.filter((i) => i !== d.e) : [...r.presence, d.e] }); return true;
      case "shddel": save(a, c, { devices: r.devices.filter((_, i) => i !== Number(d.i)) }); return true;
      case "shstep": put(a, d, (d.i !== "" ? r.devices[d.i] : r)[d.k] + Number(d.v)); return true;
    }
    return false;
  }
  function change(a, act, d, value) {
    if (!act?.startsWith("sh")) return false;
    const r = rule(a, d.id);
    if (act === "shset") { if (/^(open|close)$/.test(d.k) && !value) a._queue(); else save(a, d.id, { [d.k]: d.k === "azimuth" ? Number(value) : value }); }
    else if (act === "shnum") put(a, d, value === "" ? NaN : Number(value));
    else if (act === "shpadd") { if (value) save(a, d.id, { presence: [...r.presence, value] }); }
    else if (act === "shdadd") { if (value) save(a, d.id, { devices: [...r.devices, { e: value, on: 50, off: 15 }] }); }
    else return false;
    return true;
  }
  // Diese Werte sollen auf der geoeffneten Seite sofort mitlaufen
  const watch = (a, path) => { const c = path?.split("/")[1]; if (!path?.startsWith("rolllaeden") || !c || !ready(a)) return []; const r = rule(a, c); return [...others(a, c), ...r.devices.map((d) => d.e), r.night]; };
  return { covers, status, listPage, coverPage, click, change, watch };
}
