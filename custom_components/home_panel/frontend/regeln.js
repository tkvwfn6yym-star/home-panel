/* ============================================================================
 * Home-Panel - Einstellungen > Automationen: Licht bei Bewegung und Reinigungsplan
 * Gerechnet und geschaltet wird in Home Assistant (lights.py und plan.py), hier stehen nur
 * Einstellungen und Anzeige. Alles erscheint nur, wenn es passende Geraete gibt.
 *   Licht:  Seiten "licht", "licht/<Raum>", "licht/__zeiten"      Tasten "rl..."
 *   Anwesenheit simulieren: Seite "urlaub"                      Tasten "ra..."
 *   Plan:   Seiten "putzplan", "putzplan/<Kennung>"               Tasten "rp..."
 * ========================================================================== */
import { tr, LOC, HOUR } from "./texte.js?v=0.54.0";
const DAYS = [tr("Mo"), tr("Di"), tr("Mi"), tr("Do"), tr("Fr"), tr("Sa"), tr("So")];
const PARTS = [["day", tr("Tag")], ["eve", tr("Abend")], ["night", tr("Nacht")]];

export function makeRules(H, UI) {
  const { esc, ico, num, DEAD, CLEAN_DE } = H, { grp, text, toggle, link, pick, drop } = UI;
  const S = (a) => a._hass.states, name = (a, id) => S(a)[id]?.attributes.friendly_name || id;
  const sorted = (a, l) => [...l].sort((x, y) => name(a, x).localeCompare(name(a, y), LOC));
  const area = (a, id) => a._areaOf(id), room = (a, id) => a._hass.areas[id]?.name || "";
  const all = (a, dom, ok = () => true) => sorted(a, Object.keys(S(a)).filter((i) => i.startsWith(dom + ".") && !a._hass.entities[i]?.hidden && ok(S(a)[i].attributes, i)));
  const ready = (a) => "on" in a._cfg.light_defaults;      // fehlt, solange HA nach einem Update noch nicht neu gestartet ist
  const motions = (a) => all(a, "binary_sensor", (x) => ["motion", "occupancy", "presence"].includes(x.device_class));
  const doors = (a) => all(a, "binary_sensor", (x, i) => ["door", "opening", "garage_door"].includes(x.device_class) && area(a, i));
  /* Zur Auswahl stehen dieselben Lampen wie in der Raumansicht. Eine Leuchte aus mehreren Birnen ist in Home
   * Assistant oft eine Gruppe, deren Birnen ausgeblendet sind: Dann steht die Gruppe hier. Sind die Birnen selbst
   * sichtbar, stehen sie statt der Gruppe da, sonst wuerde doppelt geschaltet. Hue-Raeume und Status-LEDs nie. */
  const lamps = (a) => { const E = a._hass.entities, bulbs = all(a, "light", (x, i) => !x.is_hue_group && area(a, i) && !E[i]?.entity_category && !a._cfg.hidden_entities.includes(i) && !/status[_ -]?led/i.test(`${i} ${x.friendly_name}`));
    return bulbs.filter((i) => { const m = S(a)[i].attributes.entity_id; return !Array.isArray(m) || !m.some((x) => bulbs.includes(x)); }); };
  // Taster je Geraet zusammengefasst: [Schluessel, Name, Raum, Tasten]
  const switches = (a) => { const by = {};
    for (const i of all(a, "event", (x) => x.device_class === "button")) { const dev = a._hass.entities[i]?.device_id, d = a._hass.devices?.[dev]; (by[dev || i] ||= [dev || i, d?.name_by_user || d?.name || name(a, i), area(a, i), []])[3].push(i); }
    return Object.values(by).sort((x, y) => x[1].localeCompare(y[1], LOC)); };
  const lux = (a) => all(a, "sensor", (x) => x.device_class === "illuminance");
  const meters = (a) => all(a, "sensor", (x) => x.device_class === "power");
  const toggled = (l, v) => (l.includes(v) ? l.filter((x) => x !== v) : [...l, v]);
  const service = (a, id, on) => a._call("automation", on ? "turn_on" : "turn_off", id);
  const secs = (n) => (n < 60 ? `${n} s` : n % 60 ? tr("{0} min", num(n / 60)) : tr("{0} min", n / 60));

  // Zahl mit Minus und Plus. set = Speicherziel "Bereich|Kennung|Feld|Nummer"
  const number = (set, t, sub, v, step, lo, hi, unit) => { const d = `data-id="${esc(set)}" data-lo="${lo}" data-hi="${hi}"`,
    b = (n, icon, w) => `<button class="rb" data-act="rstep" ${d} data-v="${n}" aria-label="${esc(t)} ${w}"${(n < 0 ? v <= lo : v >= hi) ? " disabled" : ""}>${ico(icon)}</button>`;
    return `<div class="sr" data-key="${esc(set)}">${text(t, sub)}${b(-step, "mdi:minus", tr("kleiner"))}<label class="mtr"><input type="number" inputmode="numeric" step="1" min="${lo}" max="${hi}" value="${v}" id="${esc("rn-" + set)}" data-act="rnum" ${d} aria-label="${esc(t)}"/>${unit}</label>${b(step, "mdi:plus", tr("größer"))}</div>`; };
  // Andere Automationen fuer dieselben Geraete, mit Schalter
  const oldList = (a, ids, hint) => (ids.length ? grp(tr("Andere Automationen dafür"), ids.map((i) => toggle(name(a, i), a._isOn(i) ? tr("Aktiv") : tr("Ausgeschaltet"), a._isOn(i), `data-act="rold" data-id="${esc(i)}"`)).join(""), hint) : "");
  // Vor dem Einschalten anbieten, alte Automationen auszuschalten. Sonst liefen beide
  function takeOver(a, ids, done) {
    const busy = ids.filter((i) => a._isOn(i));
    if (!busy.length) return done();
    a._ask(tr("{0} ausschalten und die neue Regel einschalten?", busy.map((i) => tr("„{0}“", name(a, i))).join(tr(tr(" und ")))), tr("Umstellen"), async () => {
      try { for (const i of busy) await a._hass.callService("automation", "turn_off", {}, { entity_id: i }); }
      catch (e) { return a._say(tr("Nicht umgestellt: {0}", e?.message || tr("unbekannter Fehler"))); }
      done(); });
  }

  /* ---- Licht bei Bewegung ---- */
  const L = {
    rule: (a, r) => ({ ...a._cfg.light_defaults, ...a._cfg.light_rules[r] }),
    save: (a, r, part) => a._save({ light_rules: { ...a._cfg.light_rules, [r]: { ...a._cfg.light_rules[r], ...part } } }),
    live: (a, r) => a._cfg.light_state?.[r] || {},
    others: (a, r) => (L.live(a, r).automations || []).filter((i) => S(a)[i]),
    // Raeume mit Lampen: erst die mit eigenem Melder oder Regel, dann der Rest
    rooms: (a) => { if (!ready(a)) return [[], []]; const lit = new Set(lamps(a).map((i) => area(a, i))), sense = motions(a), own = new Set(sense.map((i) => area(a, i)));
      const list = a._m.visible.filter((r) => a._cfg.light_rules[r.area_id] || (sense.length && lit.has(r.area_id))); const near = (r) => a._cfg.light_rules[r.area_id] || own.has(r.area_id);
      return [list.filter(near), list.filter((r) => !near(r))]; },
    why: (a, r) => { const s = L.live(a, r), x = L.rule(a, r); if (!a._cfg.light_rules[r]) return tr("Noch keine Regel"); if (!x.on) return tr("Regel ist ausgeschaltet");
      if (!x.motion.length && !x.doors.length) return tr("Es fehlt ein Melder"); if (!x.lights.length) return tr("Es fehlt eine Lampe");
      return s.lit ? tr("Licht ist durch die Regel an") : s.hand ? tr("Von Hand bedient, pausiert bis der Raum leer ist") : tr("Wartet auf Bewegung"); },
  };
  const lightCount = (a) => L.rooms(a).flat().length;
  const lightStatus = (a) => { const n = Object.keys(a._cfg.light_rules).filter((r) => L.rule(a, r).on).length; return n ? tr("{0} aktiv", n) : tr("Aus"); };
  function lightList(a) {
    const [near, far] = L.rooms(a), row = (r) => link(r.icon || "mdi:lightbulb-auto-outline", r.name, L.why(a, r.area_id), a._cfg.light_rules[r.area_id] ? (L.rule(a, r.area_id).on ? tr("Ein") : tr("Aus")) : "", "licht/" + r.area_id);
    return [tr("Licht bei Bewegung"), tr("Eine Regel je Raum. Ausgeschaltet wird nur Licht, das die Regel selbst eingeschaltet hat."),
      grp(tr("Räume mit Melder"), near.map(row).join("")) + (far.length ? grp(tr("Räume ohne eigenen Melder"), far.map(row).join(""), tr("Hier kannst du einen Melder aus einem anderen Raum verwenden.")) : "") +
      grp(tr("Für alle Räume"), link("mdi:theme-light-dark", tr("Helligkeit nach Tageszeit"), PARTS.map(([k, t]) => tr("{0} ab {1}", t, a._cfg.light_times[k])).join(", "), "", "licht/__zeiten"))];
  }
  function timesPage(a) {
    const t = a._cfg.light_times;
    return [tr("Helligkeit nach Tageszeit"), tr("Gilt für alle Lichtregeln, bei denen „Nach Tageszeit“ eingeschaltet ist."), PARTS.map(([k, n]) => grp(n, `<label class="sr">${text(tr("Beginnt um"))}<input type="time" id="rt-${k}" data-act="rtime" data-id="${k}" value="${esc(t[k])}"></label>` +
      number(`t||${k}_bri`, tr("Helligkeit"), "", t[k + "_bri"], 5, 1, 100, "%") + number(`t||${k}_ct`, tr("Lichtfarbe"), k === "day" ? tr("Hohe Werte sind kühl, niedrige warm") : "", t[k + "_ct"], 100, 1500, 7000, "K"))).join("") +
      grp("", "", tr("Kann eine Lampe einen Wert nicht, nimmt sie den nächstmöglichen. Lampen ohne Dimmer werden nur ein- und ausgeschaltet."))];
  }
  function lightPage(a, r) {
    if (r === "__zeiten") return ready(a) ? timesPage(a) : null;
    if (!a._hass.areas[r] || !ready(a)) return null;
    const e = esc(r), title = room(a, r);
    if (!a._cfg.light_rules[r]) return [title, tr("Licht bei Bewegung"), grp("", "", tr("Für diesen Raum gibt es noch keine Regel. Sie wird ausgeschaltet angelegt, du kannst alles in Ruhe einstellen.")) + `<button class="wide go" data-act="rlnew" data-id="${e}">${tr("Regel anlegen")}</button>`];
    const x = L.rule(a, r), old = L.others(a, r), busy = old.some((i) => a._isOn(i));
    const label = (i) => (area(a, i) && area(a, i) !== r ? `${name(a, i)} (${room(a, area(a, i))})` : name(a, i));
    // Geraete des Raums als Schalter, weitere aus anderen Raeumen als Auswahl
    const choose = (k, every, sub, more, stop = []) => { const near = every.filter((i) => area(a, i) === r || x[k].includes(i)), far = every.filter((i) => !near.includes(i) && !stop.includes(i));
      return near.map((i) => toggle(label(i), sub(i), x[k].includes(i), `data-act="rlin" data-id="${e}" data-k="${k}" data-e="${esc(i)}"`)).join("") +
        x[k].filter((i) => !every.includes(i)).map((i) => toggle(S(a)[i] ? label(i) : i, S(a)[i] ? tr("In der Raumansicht ausgeblendet") : tr("Nicht mehr vorhanden"), true, `data-act="rlin" data-id="${e}" data-k="${k}" data-e="${esc(i)}"`)).join("") +
        (far.length ? drop(more, "", `rl-${k}`, [["", tr("Hinzufügen")], ...far.map((i) => [i, label(i)])], "", `data-act="rladd" data-id="${e}" data-k="${k}"`) : ""); };
    const seen = (i) => (a._isOn(i) ? tr("Erkennt gerade jemanden") : DEAD.includes(S(a)[i].state) ? tr("Nicht erreichbar") : tr("Zurzeit niemand"));
    const lit = (i) => (a._isOn(i) ? tr("An") : DEAD.includes(S(a)[i].state) ? tr("Nicht erreichbar") : tr("Aus")), used = Object.keys(a._cfg.light_rules).filter((o) => o !== r).flatMap((o) => [...L.rule(a, o).lights, ...L.rule(a, o).night_lights]);
    const sensors = lux(a), here = (l) => l.sort((p, q) => (area(a, q) === r) - (area(a, p) === r)), sun = S(a)["sun.sun"]?.attributes.elevation, lx = Number(S(a)[x.lux_e]?.state);
    const own = `data-id="${e}"`, pw = meters(a).filter((i) => !x.devices.some((d) => d.e === i)), t = a._cfg.light_times;
    let out = grp("", toggle(tr("Regel eingeschaltet"), busy ? tr("Eine andere Automation macht dasselbe, siehe unten") : "", x.on, `data-act="rlon" ${own}`) +
      `<div class="sr"><span class="ic">${ico("mdi:information-outline")}</span>${text(L.why(a, r))}</div>`, tr("Änderst du das Licht mit Taster, App oder Szene, greift die Regel nicht mehr ein, bis der Raum wieder leer ist."));
    out += oldList(a, old, tr("Schalte sie aus, bevor die Regel übernimmt. Gelöscht wird nichts, du kannst sie jederzeit wieder einschalten."));
    out += grp(tr("Einschalten bei Bewegung"), choose("motion", motions(a), seen, tr("Melder aus einem anderen Raum")));
    const dr = doors(a); if (dr.length) out += grp(tr("Einschalten, wenn eine Tür aufgeht"), choose("doors", dr, (i) => (a._isOn(i) ? tr("Offen") : tr("Geschlossen")), tr("Tür aus einem anderen Raum")));
    out += grp(tr("Diese Lampen"), choose("lights", lamps(a), lit, tr("Lampe aus einem anderen Raum"), used));
    out += grp(tr("Nachtlicht"), choose("night_lights", lamps(a), (i) => "", tr("Lampe aus einem anderen Raum"), used), x.night_lights.length ? tr("Von {0} bis {1} Uhr gehen nur diese Lampen an.", t.night, t.day) : tr("Ohne Auswahl gehen nachts dieselben Lampen an, nur dunkler."));
    if ("buttons" in a._cfg.light_defaults) {      // Taster des Raums zaehlen von selbst, andere lassen sich ergaenzen
      const sw = switches(a), nearSw = sw.filter((s) => s[2] === r), extra = sw.filter((s) => s[2] !== r && s[3].some((i) => x.buttons.includes(i))), farSw = sw.filter((s) => s[2] !== r && !extra.includes(s));
      const btn = (s, k, on, sub) => toggle(s[1], sub, on, `data-act="rlbtn" ${own} data-k="${k}" data-e="${esc(s[3].join())}"`);
      if (sw.length) out += grp(tr("Taster haben Vorrang"), nearSw.map((s) => btn(s, "no_buttons", !s[3].every((i) => x.no_buttons.includes(i)), "")).join("") + extra.map((s) => btn(s, "buttons", true, room(a, s[2]))).join("") +
        (farSw.length ? drop(tr("Taster aus einem anderen Raum"), "", "rl-buttons", [["", tr("Hinzufügen")], ...farSw.map((s) => [s[3].join(), room(a, s[2]) ? `${s[1]} (${room(a, s[2])})` : s[1]])], "", `data-act="rlbadd" ${own}`) : ""),
        tr("Drückst du hier eine Taste, schaltet die Regel weder ein noch aus, bis {0} lang keine Bewegung war.", secs(x.after)));
    }
    out += grp(tr("Nur wenn es dunkel ist"), pick(tr("Bedingung"), "", "rl-cond", [["sun", tr("Nach Sonnenstand")], ...(sensors.length ? [["lux", tr("Nach Helligkeit")]] : []), ["always", tr("Immer einschalten")]], x.cond, `data-act="rlset" ${own} data-k="cond"`) +
      (x.cond === "sun" ? number(`l|${r}|sun`, tr("Sonne tiefer als"), sun != null ? tr("Sie steht gerade bei {0}°, der Horizont ist 0°", num(sun, 0)) : tr("Der Horizont ist 0°"), x.sun, 1, -15, 40, "°") : "") +
      (x.cond === "lux" ? drop(tr("Helligkeitssensor"), isNaN(lx) ? "" : tr("Misst gerade {0} lx", num(lx, 0)), "rl-lux", [["", tr("Bitte wählen")], ...here(sensors).map((i) => [i, label(i)])], x.lux_e, `data-act="rlset" ${own} data-k="lux_e"`) + number(`l|${r}|lux`, tr("Dunkler als"), "", x.lux, 5, 1, 5000, "lx") : ""),
      x.cond === "lux" ? tr("Geprüft wird nur beim Einschalten. Fällt der Sensor aus, gilt der Sonnenstand.") : "");
    out += grp(tr("Ausschalten"), pick(tr("Ohne Bewegung nach"), tr("Eingestellt: {0}", secs(x.after)), "rl-aft", [10, 30, 60, 120, 180, 300, 600].map((n) => [n, secs(n)]), x.after, `data-act="rlset" ${own} data-k="after"`));
    out += grp(tr("Helligkeit"), toggle(tr("Nach Tageszeit"), x.adapt ? "" : tr("Aus: Die Lampen gehen an wie zuletzt"), x.adapt, `data-act="rlbool" ${own} data-k="adapt"`) + (x.adapt ? link("mdi:theme-light-dark", tr("Tageszeiten einstellen"), PARTS.map(([k, n]) => `${n} ${t[k + "_bri"]} %`).join(", "), "", "licht/__zeiten") : ""));
    out += grp(tr("Nicht einschalten, solange"), drop(tr("Ein Schalter an ist"), tr("Zum Beispiel ein Schlafmodus"), "rl-block", [["", tr("Kein Schalter")], ...all(a, "input_boolean").map((i) => [i, name(a, i)])], x.block, `data-act="rlset" ${own} data-k="block"`) +
      x.devices.map((d, i) => { const w = Number(S(a)[d.e]?.state); return `<div class="sr"><span class="ic">${ico("mdi:power-socket-de")}</span>${text(label(d.e), isNaN(w) ? tr("Kein Messwert") : tr("Braucht gerade {0} {1}", num(w, 0), S(a)[d.e].attributes.unit_of_measurement || "W"))}<button class="rb" data-act="rldel" ${own} data-i="${i}" aria-label="${tr("{0} entfernen", esc(name(a, d.e)))}">${ico("mdi:delete-outline")}</button></div>` + number(`l|${r}|devices|${i}`, tr("Läuft über"), "", d.on, 5, 1, 5000, "W"); }).join("") +
      (pw.length ? drop(tr("Ein Gerät läuft"), tr("Erkannt am Stromverbrauch, zum Beispiel der Fernseher"), "rl-dev", [["", tr("Hinzufügen")], ...here(pw).map((i) => [i, label(i)])], "", `data-act="rldev" ${own}`) : ""));
    return [title, tr("Licht bei Bewegung"), out + `<button class="wide" data-act="rldrop" ${own}>${tr("Regel löschen")}</button>`];
  }
  function lightNew(a, r) {              // Vorschlag aus den Geraeten des Raums
    const used = Object.keys(a._cfg.light_rules).flatMap((o) => [...L.rule(a, o).lights, ...L.rule(a, o).night_lights]);
    L.save(a, r, { on: false, motion: motions(a).filter((i) => area(a, i) === r), lights: lamps(a).filter((i) => area(a, i) === r && !used.includes(i)) });
  }

  /* ---- Anwesenheit simulieren (away.py): eine Seite, Tasten "ra..." ---- */
  const A = {
    get: (a) => a._cfg.away || {}, ready: (a) => "on" in (a._cfg.away || {}),
    save: (a, part) => a._save({ away: { ...A.get(a), ...part } }),
    WHY: { off: tr("Ausgeschaltet"), lights: tr("Es fehlt eine Lampe"), ended: tr("Zeitraum ist vorbei"), home: tr("Ruht, weil jemand zu Hause ist"), day: tr("Wartet auf den Abend"), run: tr("Läuft gerade") },
  };
  const awayStatus = (a) => (!A.ready(a) || !A.get(a).on ? tr("Aus") : a._cfg.away_state?.why === "ended" ? tr("Beendet") : tr("Ein"));
  function awayPage(a) {
    if (!A.ready(a)) return null;
    const x = A.get(a), s = a._cfg.away_state || {}, every = lamps(a), lit = (s.lit || []).map((i) => name(a, i));
    const date = (d) => new Date(d + "T12:00").toLocaleDateString(LOC, { weekday: "short", day: "numeric", month: "long" });
    const here = new Set(every.map((i) => area(a, i))), rooms = a._m.visible.filter((r) => here.has(r.area_id)), gone = x.lights.filter((i) => !every.includes(i));
    return [tr("Anwesenheit simulieren"), tr("Im Urlaub gehen abends abwechselnd Lampen an und aus, als wäre jemand zu Hause."),
      grp("", toggle(tr("Simulation eingeschaltet"), x.lights.length ? "" : tr("Wähle zuerst unten die Lampen aus"), x.on, 'data-act="raon"') +
        `<div class="sr"><span class="ic">${ico("mdi:information-outline")}</span>${text(A.WHY[s.why] || "", lit.length ? tr("An: {0}", lit.join(", ")) : "")}</div>`, tr("Ausgeschaltet werden nur Lampen, die die Simulation selbst eingeschaltet hat. Schaltet jemand eine davon aus, macht sie 30 bis 60 Minuten Pause.")) +
      grp(tr("Zeitraum"), `<label class="sr">${text(tr("Letzter Tag"), x.until ? date(x.until) : tr("Ohne Datum läuft sie, bis du sie ausschaltest"))}<input type="date" id="ra-until" data-act="raset" data-k="until" value="${esc(x.until)}"></label>` +
        toggle(tr("Nur wenn niemand zu Hause ist"), tr("Kommt jemand heim, geht keine weitere Lampe an"), x.home, 'data-act="rabool" data-k="home"'), x.home ? tr("Geprüft werden alle Personen aus Home Assistant.") : "") +
      grp(tr("Abends"), pick(tr("Beginn"), "", "ra-start", [["", tr("Bei Sonnenuntergang")], ["zeit", tr("Feste Uhrzeit")]], x.start ? "zeit" : "", 'data-act="rafrom"') +
        (x.start ? `<label class="sr">${text(tr("Beginnt um"))}<input type="time" id="ra-from" data-act="raset" data-k="start" value="${esc(x.start)}"></label>` : "") +
        `<label class="sr">${text("Endet um", tr("Auch nach Mitternacht möglich"))}<input type="time" id="ra-end" data-act="raset" data-k="end" value="${esc(x.end)}"></label>`, tr("Beginn und Ende verschieben sich jeden Tag zufällig um bis zu 12 Minuten.")) +
      grp(tr("Ablauf"), number("a||count", tr("Lampen gleichzeitig"), tr("Höchstens"), x.count, 1, 1, 6, "") + number("a||min", tr("Kürzeste Brenndauer"), "", x.min, 5, 5, 240, "min") + number("a||max", tr("Längste Brenndauer"), "", Math.max(x.min, x.max), 5, x.min, 240, "min")) +
      rooms.map((r) => grp(r.name, every.filter((i) => area(a, i) === r.area_id).map((i) => toggle(name(a, i), "", x.lights.includes(i), `data-act="ralamp" data-e="${esc(i)}"`)).join(""))).join("") +
      (gone.length ? grp(tr("Nicht mehr verfügbar"), gone.map((i) => toggle(name(a, i), "", true, `data-act="ralamp" data-e="${esc(i)}"`)).join("")) : "")];
  }

  /* ---- Reinigungsplan ---- */
  const P = {
    plan: (a, p) => ({ ...a._cfg.plan_defaults, ...a._cfg.clean_plans[p] }),
    save: (a, p, part) => a._save({ clean_plans: { ...a._cfg.clean_plans, [p]: { ...a._cfg.clean_plans[p], ...part } } }),
    bots: (a) => (ready(a) ? Object.keys(a._cfg.clean).filter((v) => S(a)[v]) : []),
    others: (a, v) => (a._cfg.plan_state?.automations?.[v] || []).filter((i) => S(a)[i]),
    days: (l) => (l.length === 7 ? tr("Täglich") : !l.length ? tr("Kein Tag gewählt") : l.join() === "0,1,2,3,4" ? tr("Montag bis Freitag") : l.join() === "5,6" ? tr("Am Wochenende") : l.map((d) => DAYS[d]).join(", ")),
    title: (p) => tr("{0}, {1} Uhr", P.days(p.days), p.time),
    rooms: (a, p) => p.areas.map((r) => room(a, r)).filter(Boolean).join(", ") || tr("Kein Raum gewählt"),
    // Naechster Termin in Worten
    next: (p) => { if (!p.days.length) return ""; const now = new Date(), [h, m] = p.time.split(":").map(Number);
      for (let i = 0; i < 8; i++) { const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i, h, m); if (d > now && p.days.includes((d.getDay() + 6) % 7)) return tr("{0} um {1} Uhr", i === 0 ? tr("Heute") : i === 1 ? tr("Morgen") : d.toLocaleDateString(LOC, { weekday: "long" }), p.time); } return ""; },
    state: (a, id) => { const s = a._cfg.plan_state?.plans?.[id], p = P.plan(a, id); if (!p.on) return tr("Ausgeschaltet"); if (!p.areas.length || !p.days.length) return tr("Noch unvollständig, läuft nicht");
      const when = s?.at ? new Date(s.at).toLocaleString(LOC, { weekday: "short", hour: HOUR(), minute: "2-digit" }) : "";
      return s?.result === "warten" ? tr("Wartet: {0}", s.text) : s?.result === "ok" ? tr("Zuletzt gestartet: {0} Uhr", when) : s?.result === "fehler" ? tr("Zuletzt ausgefallen: {0}", s.text) : tr("Noch nicht gelaufen"); },
  };
  const planStatus = (a) => { const n = Object.keys(a._cfg.clean_plans).filter((p) => P.plan(a, p).on).length; return n ? tr("{0} aktiv", n) : tr("Aus"); };
  function planList(a) {
    const bots = P.bots(a), ids = Object.keys(a._cfg.clean_plans).sort((x, y) => P.plan(a, x).time.localeCompare(P.plan(a, y).time));
    return [tr("Reinigungsplan"), tr("Regelmäßige Reinigungen nach Wochentag und Uhrzeit. Sie starten auch, wenn kein Panel geöffnet ist."),
      (ids.length ? grp(tr("Pläne"), ids.map((i) => { const p = P.plan(a, i); return link("mdi:calendar-clock", P.title(p), `${P.rooms(a, p)}. ${P.state(a, i)}`, p.on ? tr("Ein") : tr("Aus"), "putzplan/" + i); }).join("")) : grp("", "", tr("Es gibt noch keinen Plan."))) +
      bots.map((v) => `<button class="wide go" data-act="rpnew" data-id="${esc(v)}">${tr("Neuer Plan")}${bots.length > 1 ? tr(" für ") + esc(name(a, v)) : ""}</button>`).join("") +
      grp("", "", tr("Ist der Roboter gerade beschäftigt, wird bis zu drei Stunden gewartet. Klappt es dann nicht, erhältst du eine Meldung in Home Assistant."))];
  }
  function planPage(a, id) {
    if (!a._cfg.clean_plans[id] || !ready(a)) return null;
    const p = P.plan(a, id), v = p.vacuum, e = `data-id="${esc(id)}"`, info = a._cfg.clean[v];
    if (!info || !S(a)[v]) return [P.title(p), "", grp("", "", tr("Der Roboter dieses Plans ist nicht mehr vorhanden oder hat keine Raumzuordnung.")) + `<button class="wide" data-act="rpdrop" ${e}>${tr("Plan löschen")}</button>`];
    const old = P.others(a, v), opt = (k, t, sub, extra) => { const l = a._choices(v, k); return l.length ? pick(t, sub, "rp-" + k, [...(extra ? [["", tr("Nicht ändern")]] : []), ...l.map((o) => [o, CLEAN_DE[k][o] || o])], p[k], `data-act="rpset" ${e} data-k="${k}"`) : ""; };
    const sucks = /^(|vacuum|vac_and_mop)$/.test(p.mode), mops = /^(mop|vac_and_mop)$/.test(p.mode), people = all(a, "person");
    return [P.title(p), name(a, v), grp("", toggle(tr("Plan eingeschaltet"), old.some((i) => a._isOn(i)) ? tr("Eine andere Automation steuert diesen Roboter, siehe unten") : "", p.on, `data-act="rpon" ${e}`) +
        `<div class="sr"><span class="ic">${ico("mdi:information-outline")}</span>${text(P.state(a, id), p.on && p.areas.length && P.next(p) ? tr("Nächster Termin: {0}", P.next(p)) : "")}</div>`, tr("Änderungen lassen den Roboter nie sofort losfahren. Es zählt immer der nächste Termin.")) +
      oldList(a, old, tr("Schalte sie aus, wenn der Plan ihre Aufgabe übernimmt. Gelöscht wird nichts.")) +
      grp(tr("Wann"), `<div class="sr ch" data-key="rp-days">${text(tr("Wochentage"), P.days(p.days))}<div class="seg" role="group" aria-label="${tr("Wochentage")}">${DAYS.map((d, i) => `<button class="opt${p.days.includes(i) ? " on" : ""}" aria-pressed="${p.days.includes(i)}" data-act="rpday" ${e} data-v="${i}">${d}</button>`).join("")}</div></div>` +
        `<label class="sr">${text(tr("Uhrzeit"))}<input type="time" id="rp-time" data-act="rpset" ${e} data-k="time" value="${esc(p.time)}"></label>`) +
      grp(tr("Räume"), info.areas.map((r) => toggle(room(a, r) || r, "", p.areas.includes(r), `data-act="rproom" ${e} data-e="${esc(r)}"`)).join("")) +
      grp(tr("Reinigung"), opt("mode", tr("Art"), "") + (sucks ? opt("fan", tr("Saugstufe"), "", true) : "") + (mops ? opt("water", tr("Wassermenge"), "", true) + opt("route", tr("Wischroute"), "", true) : "") +
        (info.repeat ? pick(tr("Durchgänge"), "", "rp-pass", [1, 2, 3].map((n) => [n, tr("{0}-mal", n)]), p.passes, `data-act="rpset" ${e} data-k="passes"`) : ""), tr("Danach stellt das Panel die Einstellungen des Roboters wieder zurück.")) +
      (people.length ? grp(tr("Nur starten, wenn unterwegs ist"), people.map((i) => toggle(name(a, i), DEAD.includes(S(a)[i].state) ? tr("Aufenthalt unbekannt, der Plan würde nie starten") : S(a)[i].state === "home" ? tr("Gerade zu Hause") : tr("Gerade unterwegs"), p.away.includes(i), `data-act="rpaway" ${e} data-e="${esc(i)}"`)).join(""), tr("Ohne Auswahl startet der Plan immer.")) : "") +
      `<button class="wide" data-act="rpdrop" ${e}>${tr("Plan löschen")}</button>`];
  }

  /* ---- Bedienung ---- */
  function put(a, d, value) {            // Zahl uebernehmen, immer innerhalb der Grenzen
    const v = Math.round(Math.max(Number(d.lo), Math.min(Number(d.hi), value))), [kind, id, k, i] = d.id.split("|");
    if (!Number.isFinite(v)) return a._queue();
    if (kind === "t") return a._save({ light_times: { ...a._cfg.light_times, [k]: v } });
    if (kind === "a") return A.save(a, k === "min" ? { min: v, max: Math.max(v, A.get(a).max) } : { [k]: v });   // Anwesenheit: laengste nie unter der kuerzesten
    const x = L.rule(a, id);
    L.save(a, id, i === undefined ? { [k]: v } : { devices: x.devices.map((y, n) => (n === Number(i) ? { ...y, on: v } : y)) });
  }
  const read = (a, set) => { const [kind, id, k, i] = set.split("|"); return kind === "t" ? a._cfg.light_times[k] : kind === "a" ? A.get(a)[k] : i === undefined ? L.rule(a, id)[k] : L.rule(a, id).devices[i].on; };
  function set(a, act, d, value) {       // Auswahl aus Tasten, Listen und Uhrzeiten
    if (act === "rlset") { L.save(a, d.id, { [d.k]: d.k === "after" ? Number(value) : value }); return true; }
    if (act === "rpset") { if (d.k === "time" && !value) a._queue(); else P.save(a, d.id, { [d.k]: d.k === "passes" ? Number(value) : value }); return true; }
    return false;
  }
  function click(a, act, d) {
    const r = d.id;
    switch (act) {
      case "rstep": put(a, d, read(a, r) + Number(d.v)); return true;
      case "rold": {
        if (a._isOn(r)) { service(a, r, false); return true; }
        const rl = Object.keys(a._cfg.light_rules).filter((x) => L.rule(a, x).on && L.others(a, x).includes(r)), rp = Object.keys(a._cfg.clean_plans).filter((x) => P.plan(a, x).on && P.others(a, P.plan(a, x).vacuum).includes(r));
        if (!rl.length && !rp.length) { service(a, r, true); return true; }
        a._ask(tr("„{0}“ wieder einschalten? {1} wird dafür ausgeschaltet.", name(a, r), [...rl.map((x) => tr("Die Lichtregel für „{0}“", room(a, x))), ...rp.map((x) => tr("Der Plan „{0}“", P.title(P.plan(a, x))))].join(tr(tr(" und ")))), tr("Zurückstellen"), async () => {
          const off = (all, l) => ({ ...all, ...Object.fromEntries(l.map((x) => [x, { ...all[x], on: false }])) });
          await a._save({ light_rules: off(a._cfg.light_rules, rl), clean_plans: off(a._cfg.clean_plans, rp) }); service(a, r, true); });
        return true;
      }
      case "raon": if (!A.get(a).on && !A.get(a).lights.length) a._say(tr("Wähle zuerst mindestens eine Lampe aus")); else A.save(a, { on: !A.get(a).on }); return true;
      case "rabool": A.save(a, { [d.k]: !A.get(a)[d.k] }); return true;
      case "ralamp": A.save(a, { lights: toggled(A.get(a).lights, d.e) }); return true;
      case "rlnew": lightNew(a, r); return true;
      case "rlon": if (L.rule(a, r).on) L.save(a, r, { on: false }); else takeOver(a, L.others(a, r), () => L.save(a, r, { on: true })); return true;
      case "rlbool": L.save(a, r, { [d.k]: !L.rule(a, r)[d.k] }); return true;
      case "rlin": L.save(a, r, { [d.k]: toggled(L.rule(a, r)[d.k], d.e) }); return true;
      case "rlbtn": { const ids = d.e.split(","), l = L.rule(a, r)[d.k], rest = l.filter((i) => !ids.includes(i)); L.save(a, r, { [d.k]: ids.every((i) => l.includes(i)) || d.k === "buttons" ? rest : [...rest, ...ids] }); return true; }
      case "rldel": L.save(a, r, { devices: L.rule(a, r).devices.filter((_, i) => i !== Number(d.i)) }); return true;
      case "rldrop": a._ask(tr("Lichtregel für „{0}“ löschen?", room(a, r)), tr("Löschen"), () => { const l = { ...a._cfg.light_rules }; delete l[r]; a._save({ light_rules: l }); a._show("settings", "licht"); }); return true;
      case "rpnew": { const id = "p" + Date.now().toString(36), mode = a._choices(r, "mode"); a._save({ clean_plans: { ...a._cfg.clean_plans, [id]: { on: false, vacuum: r, areas: [], mode: mode.includes("vacuum") ? "vacuum" : mode[0] || "" } } }); a._show("settings", "putzplan/" + id); return true; }
      case "rpon": { const p = P.plan(a, r); if (p.on) P.save(a, r, { on: false }); else takeOver(a, P.others(a, p.vacuum), () => P.save(a, r, { on: true })); return true; }
      case "rpday": P.save(a, r, { days: toggled(P.plan(a, r).days, Number(d.v)).sort() }); return true;
      case "rproom": P.save(a, r, { areas: toggled(P.plan(a, r).areas, d.e) }); return true;
      case "rpaway": P.save(a, r, { away: toggled(P.plan(a, r).away, d.e) }); return true;
      case "rpdrop": a._ask(tr("Plan „{0}“ löschen?", P.title(P.plan(a, r))), tr("Löschen"), () => { const l = { ...a._cfg.clean_plans }; delete l[r]; a._save({ clean_plans: l }); a._show("settings", "putzplan"); }); return true;
    }
    return false;
  }
  function change(a, act, d, value) {
    if (set(a, act, d, value)) return true;
    if (act === "rnum") put(a, d, value === "" ? NaN : Number(value));
    else if (act === "rtime") { if (value) a._save({ light_times: { ...a._cfg.light_times, [d.id]: value } }); else a._queue(); }
    else if (act === "rafrom") A.save(a, { start: value ? "18:00" : "" });
    else if (act === "raset") { if (value || d.k === "until") A.save(a, { [d.k]: value }); else a._queue(); }
    else if (act === "rladd") { if (value) L.save(a, d.id, { [d.k]: [...L.rule(a, d.id)[d.k], value] }); }
    else if (act === "rlbadd") { if (value) L.save(a, d.id, { buttons: [...L.rule(a, d.id).buttons, ...value.split(",")] }); }
    else if (act === "rldev") { if (value) L.save(a, d.id, { devices: [...L.rule(a, d.id).devices, { e: value, on: 50 }] }); }
    else return false;
    return true;
  }
  // Diese Werte sollen auf der geoeffneten Seite sofort mitlaufen
  function watch(a, path) {
    const [root, id] = (path || "").split("/"); if (!id || !ready(a)) return [];
    if (root === "licht" && a._cfg.light_rules[id]) { const x = L.rule(a, id); return [...L.others(a, id), ...x.motion, ...x.doors, ...x.lights, ...x.devices.map((d) => d.e), x.lux_e]; }
    return root === "putzplan" && a._cfg.clean_plans[id] ? P.others(a, P.plan(a, id).vacuum) : [];
  }
  return { awayStatus, awayPage, lightCount, lightStatus, lightList, lightPage, planCount: (a) => P.bots(a).length, planStatus, planList, planPage, click, change, watch };
}
