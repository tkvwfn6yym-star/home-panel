/* ============================================================================
 * Home-Panel - Einstellungen > Automationen
 * Bisher: Rolllaeden, eine Regel je Rollladen. Gerechnet und gefahren wird in Home
 * Assistant (shades.py), hier stehen nur Einstellungen und Anzeige. Alles erscheint nur,
 * wenn es passende Geraete gibt (Melder, Steckdosen mit Leistungsmessung, Szenen).
 * ========================================================================== */
const COMPASS = [[0, "Nord"], [45, "Nordost"], [90, "Ost"], [135, "Südost"], [180, "Süd"], [225, "Südwest"], [270, "West"], [315, "Nordwest"]];
const nearest = (deg) => COMPASS[Math.round(deg / 45) % 8][1];

export function makeAutomations(H, UI) {
  const { esc, ico, num, DEAD } = H, { grp, text, toggle, link, pick, drop } = UI;
  const S = (a) => a._hass.states, name = (a, id) => S(a)[id]?.attributes.friendly_name || id;
  const sorted = (a, l) => [...l].sort((x, y) => name(a, x).localeCompare(name(a, y), "de"));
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
    return `<div class="sr" data-key="n-${k}${i}">${text(t, sub)}${b(-step, "mdi:minus", "kleiner")}<label class="mtr"><input type="number" inputmode="numeric" step="1" min="${lo}" max="${hi}" value="${v}" id="sh-${k}${i}" data-act="shnum" ${d} aria-label="${esc(t)}"/>${unit}</label>${b(step, "mdi:plus", "größer")}</div>`; };
  const sw = (c, k, t, sub, on) => toggle(t, sub, on, `data-act="shbool" data-id="${esc(c)}" data-k="${k}"`);
  const set = (c, k) => `data-act="shset" data-id="${esc(c)}" data-k="${k}"`;

  /* ---- Klartext ---- */
  function why(a, c) {
    const s = live(a, c), r = rule(a, c), by = (s.by || []).map((i) => name(a, i)).join(", ");
    if (!a._cfg.shades[c]) return "Noch keine Regel";
    if (!r.on) return "Regel ist ausgeschaltet";
    if (!s.reason) return "Wartet auf Home Assistant";
    const t = { sturm: "Sturm: geschlossen", nacht: "Nacht: geschlossen", fenster: "Fenster ist offen", fenster_nacht: "Nacht, Fenster ist offen",
      nutzung: `Raum in Nutzung${by ? `: ${by}` : ""}`, sonne: "Sonnenschutz", tag: "Tag: offen" }[s.reason] || s.reason;
    return s.held != null && !/^(sturm|fenster)/.test(s.reason) ? `Von Hand auf ${s.held} % gestellt` : t;
  }
  const status = (a) => { const n = covers(a).filter((c) => rule(a, c).on).length; return n ? `${n} aktiv` : "Aus"; };

  /* ---- Seiten ---- */
  function listPage(a) {
    return ["Beschattung", "Eine Regel je Rollladen oder Lamellendach: Zeiten, Sonne, Anwesenheit, laufende Geräte und Sturm. Die Regeln laufen in Home Assistant, auch wenn kein Panel geöffnet ist.",
      grp("", covers(a).map((c) => link("mdi:window-shutter-auto", name(a, c), [roomName(a, c), why(a, c)].filter(Boolean).join(", "), a._cfg.shades[c] ? (rule(a, c).on ? "Ein" : "Aus") : "", "rolllaeden/" + c)).join(""),
        "Fensterkontakt und Melder aus demselben Raum sind beim Anlegen schon eingetragen.")];
  }
  function coverPage(a, c) {
    if (!S(a)[c] || !ready(a)) return null;
    const e = esc(c), here = area(a, c), pos = S(a)[c].attributes.current_position;
    if (!a._cfg.shades[c]) return [name(a, c), roomName(a, c), grp("", "", "Für diesen Rollladen gibt es noch keine Regel. Sie wird ausgeschaltet angelegt, du kannst alles in Ruhe einstellen.") + `<button class="wide go" data-act="shnew" data-id="${e}">Regel anlegen</button>`];
    const r = rule(a, c), s = live(a, c), old = others(a, c), busy = old.filter((i) => a._isOn(i)), sun = S(a)["sun.sun"]?.attributes;
    const mel = sensors(a), near = mel.filter((i) => area(a, i) === here || r.presence.includes(i)), far = mel.filter((i) => !near.includes(i));
    const gone = r.presence.filter((i) => !S(a)[i]), pw = meters(a), free = pw.filter((i) => !r.devices.some((d) => d.e === i));
    const label2 = (i) => (area(a, i) && area(a, i) !== here ? `${name(a, i)} (${roomName(a, i)})` : name(a, i));
    const scenes = sorted(a, Object.keys(S(a)).filter((i) => i.startsWith("scene.") && (area(a, i) === here || i === r.scene)));
    const useful = r.presence.length || r.devices.length;
    let out = grp("", sw(c, "on", "Regel eingeschaltet", busy.length ? "Andere Automationen steuern diesen Rollladen noch, siehe unten" : "", r.on) +
      `<div class="sr"><span class="ic">${ico("mdi:information-outline")}</span>${text(why(a, c), pos === undefined ? "Zurzeit nicht erreichbar" : `Steht auf ${pos} % (0 = zu, 100 = offen)`)}${r.on ? `<button class="chip soft" data-act="shgo" data-id="${e}">${s.held != null ? "Automatik fortsetzen" : "Jetzt anwenden"}</button>` : ""}</div>`,
      "Beim Einschalten bewegt sich nichts. Verstellst du den Rollladen selbst, bleibt er so bis zum nächsten Öffnen oder Schließen nach Uhrzeit.");
    if (old.length) out += grp("Andere Automationen für diesen Rollladen", old.map((i) => toggle(name(a, i), a._isOn(i) ? "Aktiv" : "Ausgeschaltet", a._isOn(i), `data-act="shold" data-id="${esc(i)}"`)).join(""),
      "Schalte sie aus, bevor die Regel übernimmt, sonst arbeiten beide gegeneinander. Gelöscht wird nichts, du kannst sie jederzeit wieder einschalten.");
    out += grp("Zeiten", toggle("Morgens öffnen, abends schließen", "", !!(r.open && r.close), `data-act="shtimes" data-id="${e}"`) +
      (r.open && r.close ? `<label class="sr">${text("Öffnen")}<input type="time" id="sh-open" ${set(c, "open")} value="${esc(r.open)}"></label><label class="sr">${text("Schließen")}<input type="time" id="sh-close" ${set(c, "close")} value="${esc(r.close)}"></label>` : "") +
      drop("Zusätzlich geschlossen halten", "Solange dieser Schalter an ist, zum Beispiel ein Schlafmodus", "sh-night", [["", "Kein Schalter"], ...sorted(a, Object.keys(S(a)).filter((i) => i.startsWith("input_boolean."))).map((i) => [i, name(a, i)])], r.night, set(c, "night")));
    out += grp("Fenster oder Balkontür", drop("Kontakt", "Bei offenem Fenster fährt der Rollladen auf", "sh-window", [["", "Kein Kontakt"], ...contacts(a).sort((x, y) => (area(a, y) === here) - (area(a, x) === here)).map((i) => [i, label2(i)])], r.window, set(c, "window")) +
      (r.window ? number(c, "vent", "Spalt in der Nacht", "Stellung, wenn nachts gelüftet wird", r.vent, 5, 0, 100, "%") + sw(c, "back", "Nach dem Schließen zurückfahren", r.back ? "" : "Aus: Der Rollladen bleibt stehen", r.back) : ""));
    out += grp("Sonnenschutz", sw(c, "sun", "Bei Sonne und Wärme absenken", "Folgt dem Sonnenstand, damit es möglichst hell bleibt", r.sun) + (r.sun ? number(c, "temp_on", "Ab Außentemperatur", "", r.temp_on, 1, -10, 45, "°C") +
      number(c, "temp_off", "Beenden bei", "", r.temp_off, 1, -15, 44, "°C") + number(c, "sun_pos", "Tiefste Stellung", "", r.sun_pos, 5, 0, 100, "%") : ""), r.sun ? "Gilt bei sonnigem oder teils bewölktem Wetter. Nach 10 Minuten schlechtem Wetter endet er." : "");
    if (r.sun || r.use_sun) out += grp("Richtung des Fensters", pick("Himmelsrichtung", `Eingestellt: ${r.azimuth}°, ${nearest(r.azimuth)}`, "sh-dir", COMPASS, COMPASS.some(([d]) => d === r.azimuth) ? r.azimuth : null, set(c, "azimuth")) +
      number(c, "azimuth", "Genau in Grad", sun?.azimuth != null ? `Die Sonne steht gerade bei ${num(sun.azimuth, 0)}°` : "", r.azimuth, 1, 0, 359, "°"), "Tipp: Scheint die Sonne genau gerade auf das Fenster, übernimm die Gradzahl der Sonne.");
    if (mel.length || pw.length || useful) out += grp("Beschattung, solange der Raum genutzt wird",
      near.map((i) => toggle(label2(i), a._isOn(i) ? "Erkennt gerade jemanden" : DEAD.includes(S(a)[i].state) ? "Nicht erreichbar" : "Zurzeit niemand", r.presence.includes(i), `data-act="shpres" data-id="${e}" data-e="${esc(i)}"`)).join("") +
      gone.map((i) => toggle(i, "Nicht mehr vorhanden", true, `data-act="shpres" data-id="${e}" data-e="${esc(i)}"`)).join("") +
      (far.length ? drop("Melder aus einem anderen Raum", "", "sh-padd", [["", "Hinzufügen"], ...far.map((i) => [i, label2(i)])], "", `data-act="shpadd" data-id="${e}"`) : "") +
      (free.length ? drop("Gerät an einer Steckdose", "Erkannt am Stromverbrauch, zum Beispiel PC, Konsole oder Fernseher", "sh-dadd", [["", "Hinzufügen"], ...free.sort((x, y) => (area(a, y) === here) - (area(a, x) === here)).map((i) => [i, label2(i)])], "", `data-act="shdadd" data-id="${e}"`) : ""),
      "Es genügt, wenn jemand erkannt wird oder ein Gerät läuft. Geöffnet wird erst, wenn beides vorbei ist.");
    out += r.devices.map((d, i) => { const w = watts(a, d.e), on = (s.by || []).includes(d.e);
      return grp(label2(d.e), `<div class="sr"><span class="ic">${ico("mdi:power-socket-de")}</span>${text(w == null ? "Kein Messwert" : `Braucht gerade ${num(w, 0)} W`, r.on ? (on ? "Gilt als eingeschaltet" : "Gilt als ausgeschaltet") : "")}<button class="rb" data-act="shddel" data-id="${e}" data-i="${i}" aria-label="${esc(name(a, d.e))} entfernen">${ico("mdi:delete-outline")}</button></div>` +
        number(c, "on", "Eingeschaltet über", "", d.on, 5, d.off, 5000, "W", i) + number(c, "off", "Ausgeschaltet unter", "Etwas über dem Standby-Verbrauch", d.off, 5, 0, d.on, "W", i)); }).join("");
    if (useful) out += grp("So wird beschattet", number(c, "use_pos", "Stellung", "Steht er schon tiefer, bleibt er so", r.use_pos, 5, 0, 100, "%") + number(c, "use_after", "Nachlauf", "So lange warten, bis wieder geöffnet wird", r.use_after, 1, 0, 120, "min") +
      sw(c, "use_day", "Nur bei Tag", "Solange die Sonne über dem Horizont steht", r.use_day) + sw(c, "use_sun", "Nur wenn die Sonne auf das Fenster scheint", "Nach Sonnenstand und Wetter", r.use_sun) +
      (r.devices.length && scenes.length ? drop("Lichtszene bei laufendem Gerät", "Danach wird das Licht wie vorher", "sh-scene", [["", "Licht nicht ändern"], ...scenes.map((i) => [i, name(a, i)])], r.scene, set(c, "scene")) : ""));
    out += grp("Sturm", toggle("Bei Sturm schließen", "Nur bei geschlossenem Fenster. Hat immer Vorrang", !!r.storm, `data-act="shstorm" data-id="${e}"`) + (r.storm ? number(c, "storm", "Ab Windgeschwindigkeit", "Nach dem Wetterdienst, nicht am Haus gemessen", r.storm, 5, 20, 150, "km/h") : ""));
    return [name(a, c), roomName(a, c), out + `<button class="wide" data-act="shdel" data-id="${e}">Regel löschen</button>`];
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
      case "shdel": a._ask(`Regel für „${name(a, c)}“ löschen?`, "Löschen", () => { const all = { ...a._cfg.shades }; delete all[c]; a._save({ shades: all }); a._show("settings", "rolllaeden"); }); return true;
      case "shbool": {
        const busy = d.k === "on" && !r.on ? others(a, c).filter((i) => a._isOn(i)) : [];
        if (busy.length) a._ask(`${busy.map((i) => `„${name(a, i)}“`).join(" und ")} ausschalten und die neue Regel einschalten?`, "Umstellen", async () => {
          try { for (const i of busy) await a._hass.callService("automation", "turn_off", {}, { entity_id: i }); }
          catch (e) { return a._say(`Nicht umgestellt: ${e?.message || "unbekannter Fehler"}`); }      // sonst liefen beide
          save(a, c, { on: true }); });
        else save(a, c, { [d.k]: !r[d.k] });
        return true;
      }
      case "shold": {
        const on = a._isOn(c), rival = Object.keys(a._cfg.shades).filter((x) => rule(a, x).on && others(a, x).includes(c));
        if (!on && rival.length) a._ask(`„${name(a, c)}“ wieder einschalten? Die Regel für ${rival.map((x) => `„${name(a, x)}“`).join(" und ")} wird dafür ausgeschaltet.`, "Zurückstellen", async () => {
          await a._save({ shades: { ...a._cfg.shades, ...Object.fromEntries(rival.map((x) => [x, { ...a._cfg.shades[x], on: false }])) } }); service(a, c, true); });
        else service(a, c, !on);
        return true;
      }
      case "shgo": a._hass.callWS({ type: "home_panel/shade/resume", cover: c }).catch((e) => a._say(`Hat nicht geklappt: ${e?.message || "unbekannter Fehler"}`)); return true;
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
