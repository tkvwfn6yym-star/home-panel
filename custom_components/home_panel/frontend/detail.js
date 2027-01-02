/* ============================================================================
 * Easy-Home-Panel - Detailfenster fuer Lampen und Steckdosen
 * Lampe:     Helligkeit, Lichtfarbe, Farben, Effekte, Musikmodus, Szenen, Ausschalt-Timer
 * Mehrere:   Helligkeit, Lichtfarbe und Farben fuer alle Lampen eines Raums, einer Etage oder des Hauses
 * Steckdose: Ausschalt-Timer, Leistung, Verbrauch mit Kosten, Verlauf der letzten 24 Stunden
 * Der Timer laeuft in Home Assistant (timers.py). Verbrauch und Verlauf werden nur gelesen.
 * a = Panel, H = Hilfen aus home-panel.js
 * ========================================================================== */
import { tr, LOC } from "./texte.js?v=0.61.0";
const HOUR = 36e5, DAY = 864e5, HOLD = 2500;      // HOLD: so lange gilt der eigene Wert, bis HA ihn bestaetigt (ms)
const TIMES = [[15, tr("15 Min.")], [30, tr("30 Min.")], [60, tr("1 Std.")], [120, tr("2 Std.")]];
const COLORS = [[tr("Rot"), 4, 82], [tr("Orange"), 26, 75], [tr("Gelb"), 45, 70], [tr("Grün"), 90, 60], [tr("Mint"), 145, 50], [tr("Hellblau"), 200, 60], [tr("Blau"), 232, 75], [tr("Violett"), 268, 65], [tr("Pink"), 312, 65]];

/* Verlauf zu Stufen verdichten: je Abschnitt der hoechste Wert, damit kurze Spitzen sichtbar bleiben.
   rows = [[Zeit ms, Wert]], Rueckgabe je Abschnitt eine Zahl oder null (keine Daten) */
export function steps(rows, from, to, n) {
  const out = Array(n).fill(null), w = (to - from) / n;
  rows.forEach(([t, v], i) => {
    if (v == null) return;
    const end = rows[i + 1]?.[0] ?? to; if (end <= from || t >= to) return;
    for (let k = Math.max(0, Math.floor((t - from) / w)); k < n && from + k * w < end; k++) out[k] = Math.max(out[k] ?? 0, v);
  });
  return out;
}
// Zeiten, in denen ein Schalter an war: [[Beginn, Ende]]. Kurze Ausfaelle (z. B. HA-Neustart) zaehlen weiter als an
export function spans(rows, from, to, gap = 6e5) {
  const out = []; let on = null, lost = null;
  for (const [t0, s] of rows) {
    const t = Math.max(from, t0);
    if (s === "on") { if (lost != null && on != null && t - lost > gap) { out.push([on, lost]); on = t; } on ??= t; lost = null; }
    else if (s === "off") { if (on != null) out.push([on, lost ?? t]); on = lost = null; }
    else if (on != null) lost ??= t;
  }
  if (on != null) out.push([on, lost != null && to - lost > gap ? lost : to]);
  return out;
}

/* Effekte stehen an der Lampe selbst (effect_list). Unbekannte Namen erscheinen so, wie das Geraet sie meldet */
const EFFECTS = { candle: tr("Kerze"), fire: tr("Feuer"), prism: tr("Prisma"), sparkle: tr("Funkeln"), opal: tr("Opal"), glisten: tr("Glitzern"), underwater: tr("Unterwasser"), cosmos: tr("Kosmos"), sunbeam: tr("Sonnenstrahl"), enchant: tr("Zauber"), sunrise: tr("Sonnenaufgang"), sunset: tr("Sonnenuntergang"),
  breathing: tr("Atmen"), breathe: tr("Atmen"), chasing: tr("Lauflicht"), dash: tr("Striche"), flash: tr("Blitzen"), flicker: tr("Flackern"), hopping: tr("Springen"), rainbow: tr("Regenbogen"), colorloop: tr("Farbwechsel"), blink: tr("Blinken") };
export const effectName = (e) => { const [, base, n] = /^(.*?)[ _]?(\d*)$/.exec(e), t = EFFECTS[base.toLowerCase()]; return t ? `${t}${n ? ` ${n}` : ""}` : (e.charAt(0).toUpperCase() + e.slice(1)).replace(/_/g, " "); };
/* Musikmodus (z. B. Aqara LED Strip T1): Zigbee2MQTT legt dafuer am selben Geraet einen Schalter "..._audio" und
   Auswahlen "..._audio_effect", "..._audio_sensitivity" an. Eine Lampengruppe bedient alle ihre Streifen. */
export function musicFor(states, entities, id, seen = new Set()) {
  if (seen.has(id)) return []; seen.add(id);
  const l = states[id]?.attributes.entity_id, dev = entities?.[id]?.device_id;
  if (Array.isArray(l) && l.length) return l.flatMap((i) => musicFor(states, entities, i, seen));
  if (!dev) return [];
  const own = Object.keys(entities).filter((i) => entities[i].device_id === dev && states[i]), end = (t) => own.find((i) => i.endsWith(t)) || null;
  const sw = own.find((i) => i.startsWith("switch.") && i.endsWith("_audio")), effect = end("_audio_effect");
  return sw && effect ? [{ sw, effect, sens: end("_audio_sensitivity") }] : [];
}
const MUSIC = { random: tr("Zufall"), blink: tr("Blinken"), rainbow: tr("Regenbogen"), wave: tr("Welle"), low: tr("Niedrig"), high: tr("Hoch") };
/* Szenen, die eine Lampe mitschalten: [{ name, count, scenes: [entity_id] }], kleinste Gruppe zuerst.
   Hue: Szene und Raumlampe (is_hue_group) haengen am selben Geraet, die Raumlampe nennt ihre Lampen.
   Szenen aus Home Assistant nennen ihre Lampen selbst. */
export function scenesFor(states, entities, id) {
  const list = (i) => { const l = states[i]?.attributes.entity_id; return Array.isArray(l) ? l : []; };
  const flat = (i, seen = new Set()) => { if (!seen.has(i)) { seen.add(i); list(i).forEach((x) => flat(x, seen)); } return seen; };
  const mine = flat(id), hits = (l) => l.some((x) => mine.has(x)), dev = (i) => entities?.[i]?.device_id, groups = new Map();
  const rooms = Object.keys(states).filter((i) => i.startsWith("light.") && states[i].attributes.is_hue_group && dev(i));
  for (const s of Object.keys(states)) {
    if (!s.startsWith("scene.")) continue;
    const at = states[s].attributes, room = at.group_name ? rooms.find((r) => dev(r) === dev(s)) : null, lamps = room ? list(room) : list(s).filter((x) => x.startsWith("light."));
    if (room !== id && !hits(lamps)) continue;
    const key = room || ""; if (!groups.has(key)) groups.set(key, { name: room ? at.group_name : "", count: room ? lamps.length : 0, scenes: [] });
    groups.get(key).scenes.push(s);
  }
  const text = (s) => String(states[s].attributes.name || states[s].attributes.friendly_name || s);
  return [...groups.values()].map((g) => ({ ...g, scenes: g.scenes.sort((a, b) => text(a).localeCompare(text(b), LOC)) })).sort((a, b) => a.count - b.count);
}

/* Szenen eines Raums nach Hue-Raum oder -Zone getrennt: [{ name, scenes: [[Kennung, Anzeigename]] }].
   Die eigenen Szenen des Raums stehen vorn, Szenen ohne Gruppe hinten. text = Anzeigename ohne Gruppe. */
export function sceneGroups(states, ids, room, text) {
  const out = new Map();
  for (const i of ids) {
    const at = states[i]?.attributes; if (!at) continue;
    const g = at.group_name || ""; if (!out.has(g)) out.set(g, { name: g, scenes: [] });
    out.get(g).scenes.push([i, g && at.name ? String(at.name) : text(i)]);
  }
  const rank = (g) => (g.name.toLowerCase() === String(room).toLowerCase() ? 0 : g.name ? 1 : 2);
  return [...out.values()].map((g) => ({ ...g, scenes: g.scenes.sort((x, y) => x[1].localeCompare(y[1], LOC)) })).sort((x, y) => rank(x) - rank(y) || x.name.localeCompare(y.name, LOC));
}

/* Gemeinsame Werte mehrerer Lampen fuer ein Fenster. states = Zustaende, ids = Lampen, wanted = "an" | "alle".
   Von allein gelten die eingeschalteten, damit Dimmen nicht das ganze Haus anmacht. Brennt nichts, gelten alle.
   last = zuletzt eingeschaltete: wer im Fenster auf 0 zieht und wieder hoch, bekommt dieselben Lampen zurueck. */
export function lampSet(states, ids, wanted, last = []) {
  const at = (i) => states[i].attributes, modes = (i) => at(i).supported_color_modes || [], is = (i) => states[i].state === "on", lit = ids.filter(is), some = lit.length ? lit : ids.filter((i) => last.includes(i));
  const mode = some.length && wanted !== "alle" ? "an" : "alle", use = mode === "an" ? some : ids, on = use.filter(is);
  const dim = use.filter((i) => modes(i).some((m) => m !== "onoff")), white = use.filter((i) => modes(i).includes("color_temp")), color = use.filter((i) => modes(i).some((m) => ["hs", "xy", "rgb", "rgbw", "rgbww"].includes(m)));
  const mean = (l, f) => { const v = l.map(f).filter((x) => x != null); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
  return { mode, use, lit, some, dim, white, color, bri: Math.round(mean(dim.filter(is), (i) => (at(i).brightness ?? 255) / 2.55) ?? 0),
    ct: mean(white.filter((i) => on.includes(i)), (i) => at(i).color_temp_kelvin) ?? 2700,
    lo: Math.max(2000, Math.min(6500, ...white.map((i) => at(i).min_color_temp_kelvin || 2000))), hi: Math.min(6500, Math.max(2000, ...white.map((i) => at(i).max_color_temp_kelvin || 6500))) };
}
// Lichtfarbe je Lampe auf das begrenzen, was sie kann: [[Kelvin, [Lampen]], ...]
export function kelvinCalls(states, ids, k) {
  const out = new Map();
  for (const i of ids) { const a = states[i].attributes, v = Math.round(Math.min(a.max_color_temp_kelvin || 6500, Math.max(a.min_color_temp_kelvin || 2000, k))); out.set(v, [...(out.get(v) || []), i]); }
  return [...out];
}

export function makeDetail(H) {
  const { esc, ico, num, DEAD, label, HM } = H;
  const S = (a) => a._hass.states, obj = (id) => id.split(".")[1], kind = (id) => id.split(".")[0];
  const can = (id) => ["light", "switch"].includes(kind(id));
  const value = (a, id) => { const s = S(a)[id], v = Number(s?.state); return !s || DEAD.includes(s.state) || s.state === "" || isNaN(v) ? null : v; };
  const watts = (a, id) => { const v = value(a, id); return v == null ? null : v * ({ kW: 1000, mW: .001 }[S(a)[id].attributes.unit_of_measurement] || 1); };

  /* ---- Messwerte finden: am selben Geraet oder am gleichen Namen erkennbar ----
     Die Suche geht durch alle Entitaeten, deshalb wird das Ergebnis eine Minute gemerkt */
  function memo(a, key, find) { const n = Date.now(); if (!a._dvm || a._dvm.reg !== a._hass.entities || n - a._dvm.at > 6e4) a._dvm = { reg: a._hass.entities, at: n, m: new Map() }; const m = a._dvm.m; if (!m.has(key)) m.set(key, find()); return m.get(key); }
  const meter = (a, id, cls) => memo(a, id + cls, () => search(a, id, cls));
  function search(a, id, cls) {
    const dev = a._hass.entities?.[id]?.device_id, base = obj(id), is = (i) => i.startsWith("sensor.") && S(a)[i].attributes.device_class === cls;
    const all = Object.keys(S(a)).filter(is), named = all.filter((i) => obj(i).startsWith(base + "_") && /^(power|leistung|energy|energie|verbrauch)/.test(obj(i).slice(base.length + 1)));
    const same = dev ? all.filter((i) => a._hass.entities?.[i]?.device_id === dev) : [];
    return named.find((i) => same.includes(i)) || (same.length === 1 ? same[0] : null) || named[0] || null;
  }
  const power = (a, id) => (kind(id) === "switch" ? meter(a, id, "power") : null);
  // Verbrauch: zuerst der Zaehler, der im Energie-Dashboard zu dieser Leistung gehoert
  const energy = (a, id, p) => EN(a)?.devices.find((d) => d.rate && d.rate === p)?.id || meter(a, id, "energy");
  const EN = (a) => a._enSrc;
  // Steckdose zu einem Leistungssensor, auch aus Raeumen, die das Panel nicht zeigt
  const switchFor = (a, rate) => (rate ? memo(a, "sw" + rate, () => Object.keys(S(a)).filter((i) => i.startsWith("switch.") && !a._hass.entities?.[i]?.entity_category && obj(rate).startsWith(obj(i)) || a._hass.entities?.[i]?.device_id && i.startsWith("switch.") && a._hass.entities[i].device_id === a._hass.entities?.[rate]?.device_id).sort((x, y) => obj(rate).startsWith(obj(y)) - obj(rate).startsWith(obj(x)) || y.length - x.length).find((i) => power(a, i) === rate) || null) : null);
  // Steckdose zu einem Leistungssensor, nur wenn sie im Panel bedient werden darf
  const switchOf = (a, rate) => a._m.visible.flatMap((r) => r.of("switch")).find((i) => !a._cfg.locked_entities.includes(i) && power(a, i) === rate);

  /* ---- Oeffnen, Schliessen, Laden ---- */
  function open(a, id) {
    a._dv = { id }; a._dvBack = a.shadowRoot.activeElement; a._queue();
    requestAnimationFrame(() => requestAnimationFrame(() => a.shadowRoot.querySelector(".pop.on [data-act=dvclose]")?.focus()));
  }
  function openAll(a, key) { open(a, null); a._dv.all = key; }      // alle Lampen eines Bereichs, key wie in _lightScope
  function close(a) { if (!a._dv) return; a._dv = null; a._dvBack?.focus?.(); a._queue(); }
  const ws = (a, m) => a._hass.callWS(m).catch(() => ({}));
  async function load(a) {
    const v = a._dv, p = power(a, v.id), e = p || kind(v.id) === "switch" ? energy(a, v.id, p) : null, now = new Date();
    const key = Math.floor((now - 2e4) / 3e5);        // alle 5 Minuten neu, so oft schreibt HA die Statistik
    if (v.key === key || v.busy) return;
    v.busy = true;
    const day = new Date(now.getFullYear(), now.getMonth(), now.getDate()), month = new Date(now.getFullYear(), now.getMonth(), 1), week = new Date(day.getFullYear(), day.getMonth(), day.getDate() - 6), hour = new Date(Math.floor(now / HOUR) * HOUR), from = new Date(now - DAY);
    const stat = (period, start) => (e ? ws(a, { type: "recorder/statistics_during_period", statistic_ids: [e], period, types: ["change"], units: { energy: tr("kWh") }, start_time: start.toISOString(), end_time: now.toISOString() }).then((r) => r[e] || []) : []);
    const [days, hours, cur, hist] = await Promise.all([stat("day", new Date(Math.min(month, week))), stat("hour", new Date(hour - 23 * HOUR)), stat("5minute", hour),
      ws(a, { type: "history/history_during_period", entity_ids: [v.id, p].filter(Boolean), start_time: from.toISOString(), end_time: now.toISOString(), minimal_response: true, no_attributes: true, significant_changes_only: false })]);
    if (a._dv !== v) return;                          // inzwischen geschlossen
    const live = cur.reduce((n, r) => n + Math.max(0, r.change || 0), 0), sum = (t) => days.filter((r) => r.start >= +t).reduce((n, r) => n + Math.max(0, r.change || 0), live);
    const rows = (i) => (hist[i] || []).map((r) => [(r.lu ?? r.lc) * 1000, r.s]), unit = p && S(a)[p]?.attributes.unit_of_measurement === "kW" ? 1000 : 1;
    const bars = Array.from({ length: 24 }, (_, i) => ({ from: +hour - (23 - i) * HOUR, kwh: 0 }));
    for (const r of hours) { const b = bars.find((x) => x.from === r.start); if (b) b.kwh += Math.max(0, r.change || 0); } bars[23].kwh += hours.some((r) => r.start === +hour) ? 0 : live;
    Object.assign(v, { key, busy: false, from: +from, to: +now, bars: e && hours.length + cur.length ? bars : null, sums: e && days.length + cur.length ? { day: sum(day), week: sum(week), month: sum(month) } : null,
      watt: p ? steps(rows(p).map(([t, s]) => [t, isNaN(Number(s)) || s === "" ? null : Number(s) * unit]), +from, +now, 240) : null, on: spans(rows(v.id), +from, +now), rows: rows(v.id).length });
    a._queue();
  }

  /* ---- Bausteine ---- */
  const chip = (act, t, data = "", on = false) => `<button class="opt${on ? " on" : ""}" data-act="${act}" ${data}>${esc(t)}</button>`;
  function timer(a, id, on) {
    if (!a._cfg.timers) return "";                    // fehlt, solange HA nach einem Update noch nicht neu gestartet ist
    return timerBox(a, a._cfg.timers[id], on);
  }
  function timerBox(a, at, on) {                     // laufender Timer oder Auswahl der Zeit
    if (at) { const t = new Date(at), left = Math.max(0, Math.ceil((t - Date.now()) / 6e4)); return `<section class="dvc" data-key="dv-timer"><h3>${ico("mdi:timer-outline")}${tr("Schaltet um {0} Uhr aus", HM(t))}</h3><div class="dvt"><span>${left > 1 ? tr("Noch {0}", left >= 60 ? tr("{0} Std. {1}", Math.floor(left / 60), left % 60 ? tr("{0} Min.", left % 60) : "") : tr("{0} Min.", left)) : tr("Gleich")}</span>${chip("dvtime", tr("Timer abbrechen"), 'data-v="0"')}</div></section>`; }
    if (!on) return "";
    return `<section class="dvc" data-key="dv-timer"><h3>${ico("mdi:timer-outline")}${tr("Ausschalten in")}</h3><div class="seg">${TIMES.map(([m, t]) => chip("dvtime", t, `data-v="${m}"`)).join("")}${chip("dvother", tr("Andere Zeit"), `aria-expanded="${!!a._dv.other}"`, a._dv.other)}</div>
      ${a._dv.other ? `<div class="dvt"><label class="mtr"><input type="number" inputmode="numeric" min="1" max="1440" step="1" value="45" id="dv-min" data-act="dvmin" aria-label="${tr("Minuten bis zum Ausschalten")}"/>${tr("Minuten")}</label><button class="opt go" data-act="dvstart">${tr("Starten")}</button></div>` : ""}</section>`;
  }
  // Regler: Wert waehrend des Ziehens und kurz danach aus a._dv.drag, sonst aus HA
  const held = (a, k, v) => { const d = a._dv.drag?.[k]; return d && (d.until == null || d.until > Date.now()) ? d.v : v; };
  const slide = (k, cls, v, lo, hi, text, name, style) => `<div class="sl ${cls}" data-sl="${k}" data-lo="${lo}" data-hi="${hi}" role="slider" tabindex="0" aria-label="${name}" aria-orientation="${cls === "up" ? "vertical" : "horizontal"}" aria-valuemin="${lo}" aria-valuemax="${hi}" aria-valuenow="${Math.round(v)}" aria-valuetext="${esc(text)}" style="--v:${((v - lo) / (hi - lo) * 100).toFixed(1)}%;${style}"><i></i></div>`;
  const kelvin = (s) => [Math.max(2000, s.attributes.min_color_temp_kelvin || 2000), Math.min(6500, s.attributes.max_color_temp_kelvin || 6500)];
  function lamp(a, id, s, on) {
    const at = s.attributes, modes = at.supported_color_modes || [], dim = modes.some((m) => m !== "onoff"), bri = Math.round(held(a, "bri", on ? (at.brightness ?? 255) / 2.55 : 0));
    const [lo, hi] = kelvin(s), ct = Math.min(hi, Math.max(lo, held(a, "ct", at.color_temp_kelvin || 2700))), hue = at.color_mode && at.color_mode !== "color_temp" ? at.hs_color : null;
    const tint = at.rgb_color && on ? `rgb(${at.rgb_color.join(",")})` : "#f7d9a8";
    return `${dim ? slide("bri", "up", bri, 0, 100, `${bri} %`, tr("Helligkeit"), `--c:${tint}`) : ""}
      ${modes.includes("color_temp") ? slide("ct", "ct", ct, lo, hi, tr("{0} Kelvin", Math.round(ct)), tr("Lichtfarbe, warm bis kühl"), "") : ""}
      ${modes.some((m) => ["hs", "xy", "rgb", "rgbw", "rgbww"].includes(m)) ? `<div class="dvf" role="group" aria-label="${tr("Farbe")}">${COLORS.map(([n, h, l]) => { const sel = hue && hue[1] > 35 && Math.min(Math.abs(hue[0] - h), 360 - Math.abs(hue[0] - h)) < 9; return `<button class="sq${sel ? " on" : ""}" data-act="dvcol" data-v="${h}" aria-label="${n}" aria-pressed="${!!sel}" style="background:hsl(${h} ${l}% 58%)"></button>`; }).join("")}</div>` : ""}`;
  }
  function effects(a, id, s) {
    const all = s.attributes.effect_list; if (!Array.isArray(all) || !all.length) return "";
    const l = all.filter((e) => e !== "off"), cur = s.state === "on" && s.attributes.effect !== "off" ? s.attributes.effect : null, one = (v, t, on) => `<button class="opt${on ? " on" : ""}" data-act="dveff" data-v="${esc(v)}" aria-pressed="${on}">${esc(t)}</button>`;
    return l.length ? `<section class="dvc" data-key="dv-eff"><h3>${ico("mdi:creation")}${tr("Effekt")}</h3><div class="seg">${one("off", tr("Kein Effekt"), !cur && all.includes("off"))}${l.map((e) => one(e, effectName(e), e === cur)).join("")}</div></section>` : "";
  }
  const strips = (a, id) => memo(a, id + "music", () => musicFor(S(a), a._hass.entities, id));
  function music(a, id) {
    const m = strips(a, id).filter((x) => S(a)[x.sw] && !DEAD.includes(S(a)[x.sw].state)); if (!m.length) return "";
    const run = m.some((x) => S(a)[x.sw].state === "on"), of = (k) => S(a)[m[0][k]], one = (act, v, on) => `<button class="opt${on ? " on" : ""}" data-act="${act}" data-v="${esc(v)}" aria-pressed="${on}">${esc(v === "off" ? tr("Aus") : MUSIC[v] || effectName(v))}</button>`;
    return `<section class="dvc" data-key="dv-mus"><h3>${ico("mdi:music")}${tr("Musikmodus")}</h3><div class="seg">${one("dvmus", "off", !run)}${(of("effect")?.attributes.options || []).map((v) => one("dvmus", v, run && of("effect").state === v)).join("")}</div>
      ${run && m[0].sens ? `<h3 class="dvs">${tr("Empfindlichkeit")}</h3><div class="seg">${(of("sens")?.attributes.options || []).map((v) => one("dvsen", v, of("sens").state === v)).join("")}</div>` : ""}</section>`;
  }
  // Szenen gelten immer fuer die ganze Gruppe, deshalb steht die Zahl der Lampen dabei
  function scenes(a, id) {
    return memo(a, id + "scenes", () => scenesFor(S(a), a._hass.entities, id)).map((g, n) => { const l = g.scenes.filter((i) => S(a)[i] && !a._cfg.hidden_entities.includes(i)); return !l.length ? "" : `<section class="dvc" data-key="dv-sc${n}"><h3>${ico("mdi:palette-outline")}${esc(g.name ? tr("Szenen {0}", g.name) : tr("Szenen"))}${g.count > 1 ? `<span>${tr("{0} Lampen", g.count)}</span>` : ""}</h3>
      <div class="seg">${l.map((i) => `<button class="opt" data-key="${esc(i)}" data-act="scene" data-e="${esc(i)}">${esc(S(a)[i].attributes.name || label(a._hass, i, a._hass.areas[a._areaOf(i)]))}</button>`).join("")}</div></section>`; }).join("");
  }
  const kwh = (v) => tr("{0} kWh", num(v, v < 10 ? 2 : 1));
  function usage(a, id, on) {
    const v = a._dv, p = power(a, id), w = p ? watts(a, p) : null, fix = a._cfg.energy_price || H.price(a), eur = (x) => { try { return x.toLocaleString(LOC, { style: "currency", currency: a._hass.config?.currency || "EUR" }); } catch { return num(x, 2); } };
    let out = p ? `<section class="dvc now1" data-key="dv-now">${ico("mdi:flash")}<div><h3>${tr("Leistung jetzt")}</h3><b>${w == null ? tr("Keine Daten") : `${num(w, w < 10 ? 1 : 0)} W`}</b></div></section>` : "";
    if (v.busy && v.key == null) return out + `<p class="hint">${tr("Verlauf wird geladen.")}</p>`;
    if (v.sums) out += `<div class="dv3" data-key="dv-sums">${[[tr("Heute"), v.sums.day], [tr("Letzte 7 Tage"), v.sums.week], [tr("Dieser Monat"), v.sums.month]].map(([t, x]) => `<div class="dvc"><h3>${t}</h3><b>${kwh(x)}</b>${fix > 0 ? `<small>${eur(x * fix)}</small>` : ""}</div>`).join("")}</div>`;
    if (v.bars) { const max = Math.max(...v.bars.map((b) => b.kwh)); out += `<section class="dvc" data-key="dv-bars"><h3>${tr("Verbrauch, letzte 24 Stunden")}<span>${max > 0 ? tr("bis {0} je Stunde", kwh(max)) : tr("nichts verbraucht")}</span></h3>
      <div class="dvb" role="img" aria-label="${tr("Verbrauch je Stunde, höchstens {0}", kwh(max))}">${v.bars.map((b) => `<i style="height:${max > 0 ? (b.kwh / max * 100).toFixed(1) : 0}%"></i>`).join("")}</div><p class="dvx"><span>${HM(new Date(v.bars[0].from))}</span><span>${tr("Jetzt")}</span></p></section>`; }
    const l = v.watt?.filter((x) => x != null) || [];
    if (l.length || v.rows) {
      const max = Math.max(...l, 1), min = Math.min(...l), n = v.watt?.length || 1; let path = "", area = "", open = null;
      v.watt?.forEach((x, i) => { if (x == null) { if (open != null) area += `L${i} 100Z`; open = null; return; } const y = (100 - x / max * 94).toFixed(1); path += `${open == null ? "M" : "L"}${i} ${y}L${i + 1} ${y}`; area += `${open == null ? `M${i} 100L` : "L"}${i} ${y}L${i + 1} ${y}`; open = i; }); if (open != null) area += `L${n} 100Z`;
      const T = v.to - v.from, last = v.on.at(-1), whole = last && last[0] <= v.from + 1000;
      const since = on ? (last ? (whole ? tr("An seit mehr als 24 Stunden") : tr("An seit {0} Uhr", HM(new Date(last[0])))) : "") : last ? tr("Aus seit {0} Uhr", HM(new Date(last[1]))) : tr("Aus seit mehr als 24 Stunden");
      out += `<section class="dvc" data-key="dv-hist"><h3>${tr("{0}, letzte 24 Stunden", l.length ? tr("Leistung") : tr("Verlauf"))}${l.length ? `<span>${num(min, 0) === num(max, 0) ? "" : tr("{0} bis ", num(min, 0))}${num(max, 0)} W</span>` : ""}</h3>
        ${l.length ? `<svg class="dvl" viewBox="0 0 ${n} 100" preserveAspectRatio="none" role="img" aria-label="${tr("Leistung zwischen {0} und {1} Watt", num(min, 0), num(max, 0))}"><path class="ar" d="${area}"/><path d="${path}"/></svg>` : ""}
        ${v.rows ? `<div class="dvo" aria-hidden="true">${v.on.map(([x, y]) => `<i style="left:${((x - v.from) / T * 100).toFixed(2)}%;width:${((y - x) / T * 100).toFixed(2)}%"></i>`).join("")}</div>` : ""}<p class="dvx"><span>${esc(since)}</span></p></section>`;
    }
    return out;
  }

  /* ---- Fenster fuer mehrere Lampen ---- */
  const group = (a) => { const v = a._dv, n = a._lampsOf(v.all), g = lampSet(S(a), n, v.wanted, v.last); if (g.lit.length) v.last = g.lit; return { sc: a._lightScope(v.all), n, ...g }; };
  function viewAll(a) {
    const g = group(a), on = g.lit.length > 0, bri = Math.round(held(a, "bri", g.bri)), ct = Math.min(g.hi, Math.max(g.lo, held(a, "ct", g.ct))), name = tr("Licht {0}", g.sc.name), rest = g.use.length - g.color.length;
    const opt = (v, t) => `<button class="opt${g.mode === v ? " on" : ""}" aria-pressed="${g.mode === v}" data-act="dvwho" data-v="${v}">${t}</button>`;
    return `<div class="pop on"><div class="pbox dvb0" data-key="dv-all" role="dialog" aria-modal="true" aria-label="${esc(name)}"><header><div><h2>${esc(name)}</h2><small>${tr("{0} von {1} an", g.lit.length, g.n.length)}</small></div><button class="rb" data-act="dvclose" aria-label="${tr("Schließen")}">${ico("mdi:close")}</button></header>
      <div class="dvh${on ? " on" : ""}"><span class="ic"${on ? ' style="background:#f7c04f;color:#2b2114"' : ""}>${ico(on ? "mdi:lightbulb-group" : "mdi:lightbulb-group-outline")}</span><b>${on ? (g.dim.length ? `${bri} %` : tr("An")) : tr("Aus")}</b><button class="opt pw${on ? "" : " go"}" data-act="lscall" data-id="${esc(g.sc.key)}" data-v="${on ? "aus" : "an"}">${ico("mdi:power")}${on ? tr("Ausschalten") : tr("Einschalten")}</button></div>
      ${g.some.length && g.some.length < g.n.length ? `<div class="seg dvw" data-key="dv-who" role="group" aria-label="${tr("Gilt für")}">${opt("an", on ? tr("{0} eingeschaltete", g.some.length) : tr("{0} von eben", g.some.length))}${opt("alle", tr("Alle {0}", g.n.length))}</div>` : ""}
      ${g.dim.length ? slide("bri", "up", bri, 0, 100, `${bri} %`, tr("Helligkeit"), "--c:#f7d9a8") : ""}
      ${g.white.length ? slide("ct", "ct", ct, g.lo, g.hi, tr("{0} Kelvin", Math.round(ct)), tr("Lichtfarbe, warm bis kühl"), "") : ""}
      ${g.color.length ? `<div class="dvf" role="group" aria-label="${tr("Farbe")}">${COLORS.map(([n, h, l]) => `<button class="sq" data-act="dvcol" data-v="${h}" aria-label="${n}" style="background:hsl(${h} ${l}% 58%)"></button>`).join("")}</div>${rest ? `<p class="hint dvn">${tr("{0} keine Farbe und {1} dabei unverändert.", rest === 1 ? tr("Eine Lampe kann") : tr("{0} Lampen können", rest), rest === 1 ? tr("bleibt") : tr("bleiben"))}</p>` : ""}` : ""}
      ${g.use.length > g.lit.length ? `<p class="hint dvn">${tr("Ausgeschaltete Lampen gehen dabei an.")}</p>` : ""}
      ${a._cfg.timer_groups ? timerBox(a, a._cfg.timer_groups[g.sc.key], on) : ""}</div></div>`;
  }

  /* ---- Fenster ---- */
  function view(a) {
    if (a._dv?.all) return viewAll(a);
    const id = a._dv?.id, s = id && S(a)[id]; if (!s) return `<div class="pop"></div>`;
    const sw = kind(id) === "switch"; if (sw) load(a);
    const on = s.state === "on", dead = DEAD.includes(s.state), area = a._hass.areas[a._areaOf(id)], name = label(a._hass, id, area), modes = s.attributes.supported_color_modes || [];
    const bri = Math.round(held(a, "bri", (s.attributes.brightness ?? 255) / 2.55)), text = dead ? tr("Nicht erreichbar") : !on ? tr("Aus") : !sw && modes.some((m) => m !== "onoff") ? `${bri} %` : tr("An");
    const tint = !sw && on ? ` style="background:${s.attributes.rgb_color ? `rgb(${s.attributes.rgb_color.join(",")})` : "#f7c04f"};color:#2b2114"` : "";
    return `<div class="pop on"><div class="pbox dvb0" data-key="dv-${esc(id)}" role="dialog" aria-modal="true" aria-label="${esc(name)}"><header><div><h2>${esc(name)}</h2>${area ? `<small>${esc(area.name)}</small>` : ""}</div><button class="rb" data-act="dvclose" aria-label="${tr("Schließen")}">${ico("mdi:close")}</button></header>
      <div class="dvh${on ? " on" : ""}"><span class="ic"${tint}>${ico(s.attributes.icon || (sw ? "mdi:power-socket-de" : on ? "mdi:lightbulb-on" : "mdi:lightbulb-outline"))}</span><b>${text}</b><button class="opt pw${on ? "" : " go"}" data-act="${sw ? "switch" : "toggle"}" data-e="${esc(id)}"${dead || a._fixed(id) ? " disabled" : ""}>${ico(a._fixed(id) ? "mdi:shield-lock-outline" : "mdi:power")}${a._fixed(id) ? tr("Geschützt") : on ? tr("Ausschalten") : tr("Einschalten")}</button></div>
      ${dead ? "" : sw ? "" : lamp(a, id, s, on) + effects(a, id, s) + music(a, id) + scenes(a, id)}${dead || a._fixed(id) ? "" : timer(a, id, on)}${sw ? usage(a, id, on) : ""}
      <button class="wide" data-act="dvmore" data-e="${esc(id)}">${tr("Mehr in Home Assistant")}</button></div></div>`;
  }

  /* ---- Bedienung ---- */
  async function set(a, minutes) {
    const id = a._dv.id, all = a._dv.all; a._dv.other = false;
    try { await a._hass.callWS(all ? { type: "home_panel/timer/group", key: a._lightScope(all).key, entities: a._lampsOf(all), minutes } : { type: "home_panel/timer/set", entity: id, minutes }); } catch (x) { a._say(tr("Timer nicht gestellt: {0}", x?.message || tr("unbekannter Fehler"))); }
    a._queue();
  }
  // Musikmodus: erst das Muster waehlen, dann einschalten. Ausschalten laesst die Lampe an
  async function play(a, v) {
    const m = strips(a, a._dv.id), lamp = a._dv.id; if (!m.length) return;
    if (v === "off") return a._call("switch", "turn_off", m.map((x) => x.sw));
    if (!a._isOn(lamp)) await a._call("light", "turn_on", lamp);
    await a._call("select", "select_option", m.map((x) => x.effect), { option: v }); a._call("switch", "turn_on", m.map((x) => x.sw));
  }
  function click(a, act, d) {
    if (act === "dvclose") close(a);
    else if (act === "dvmore") { close(a); a.dispatchEvent(new CustomEvent("hass-more-info", { bubbles: true, composed: true, detail: { entityId: d.e } })); }
    else if (act === "dvtime") set(a, Number(d.v));
    else if (act === "dvother") { a._dv.other = !a._dv.other; a._queue(); }
    else if (act === "dvstart") { const n = Math.round(Number(a.shadowRoot.getElementById("dv-min")?.value)); if (n >= 1 && n <= 1440) set(a, n); else a._say(tr("Bitte 1 bis 1440 Minuten eingeben")); }
    else if (act === "dvwho") { a._dv.wanted = d.v; a._queue(); }
    else if (act === "dvcol" && a._dv.all) a._call("light", "turn_on", group(a).color, { hs_color: [Number(d.v), 100] });
    else if (act === "dvcol") a._call("light", "turn_on", a._dv.id, { hs_color: [Number(d.v), 100] });
    else if (act === "dveff") {
      const at = S(a)[a._dv.id].attributes, all = at.effect_list || [];
      // Geraete ohne eigenes "aus" (z. B. Aqara): die bisherige Farbe neu setzen, sonst warmweiss
      const stop = all.includes("off") ? { effect: "off" } : at.hs_color && at.color_mode !== "color_temp" ? { hs_color: at.hs_color } : { color_temp_kelvin: at.color_temp_kelvin || 2700 };
      const loud = strips(a, a._dv.id).map((x) => x.sw).filter((i) => S(a)[i]?.state === "on"); if (loud.length) a._call("switch", "turn_off", loud);      // sonst liefen beide
      if (d.v !== "off" || a._isOn(a._dv.id)) a._call("light", "turn_on", a._dv.id, d.v === "off" ? stop : { effect: d.v });
    }
    else if (act === "dvmus") play(a, d.v);
    else if (act === "dvsen") a._call("select", "select_option", strips(a, a._dv.id).map((x) => x.sens).filter(Boolean), { option: d.v });
    else return false;
    return true;
  }
  // Wert eines Reglers uebernehmen. done = losgelassen, erst dann wird geschaltet
  function put(a, k, v, done) {
    const id = a._dv.id; (a._dv.drag ??= {})[k] = { v, until: done ? Date.now() + HOLD : null };
    if (done) { setTimeout(() => a._queue(), HOLD + 50);
      if (a._dv.all) putAll(a, k, v);
      else if (k === "ct") a._call("light", "turn_on", id, { color_temp_kelvin: Math.round(v) });
      else if (v < 1) a._call("light", "turn_off", id); else a._call("light", "turn_on", id, { brightness_pct: Math.round(v) }); }
    a._queue();
  }
  function putAll(a, k, v) {
    const g = group(a);
    if (k === "ct") kelvinCalls(S(a), g.white, v).forEach(([t, ids]) => a._call("light", "turn_on", ids, { color_temp_kelvin: t }));
    else if (v < 1) { const l = g.dim.filter((i) => S(a)[i].state === "on"); if (l.length) a._call("light", "turn_off", l); }
    else a._call("light", "turn_on", g.dim, { brightness_pct: Math.round(v) });
  }
  const at = (el, ev) => { const r = el.getBoundingClientRect(), f = el.classList.contains("up") ? (r.bottom - ev.clientY) / r.height : (ev.clientX - r.left) / r.width, lo = Number(el.dataset.lo), hi = Number(el.dataset.hi); return lo + Math.min(1, Math.max(0, f)) * (hi - lo); };
  function down(a, ev) {
    const el = a._dv && ev.target.closest?.("[data-sl]"); if (!el || ev.button > 0) return;
    ev.preventDefault(); el.focus({ preventScroll: true }); try { a.setPointerCapture(ev.pointerId); } catch { /* schon losgelassen */ }
    a._sl = { el, k: el.dataset.sl, p: ev.pointerId }; put(a, a._sl.k, at(el, ev), false);
  }
  function move(a, ev) { if (a._sl?.p === ev.pointerId && a._dv) { a._resetIdle(); put(a, a._sl.k, at(a._sl.el, ev), false); } }
  function up(a, ev) {
    const s = a._sl; if (s?.p !== ev.pointerId) return; a._sl = null; if (!a._dv) return;
    if (ev.type === "pointercancel") { delete a._dv.drag[s.k]; return a._queue(); }
    put(a, s.k, at(s.el, ev), true);
  }
  function key(a, ev) {                               // Pfeiltasten auf einem Regler
    const el = a._dv && ev.target.closest?.("[data-sl]"), dir = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 }[ev.key]; if (!el || !dir) return;
    ev.preventDefault(); const lo = Number(el.dataset.lo), hi = Number(el.dataset.hi); put(a, el.dataset.sl, Math.min(hi, Math.max(lo, Number(el.getAttribute("aria-valuenow")) + dir * (hi - lo) / 20)), true);
  }
  const watch = (a) => (a._dv?.all ? a._lightScope(a._dv.all).ids : a._dv ? [a._dv.id, power(a, a._dv.id), ...strips(a, a._dv.id).flatMap((x) => Object.values(x))] : []);
  return { can, open, openAll, close, view, click, down, move, up, key, watch, switchOf, switchFor };
}

export const DETAIL_CSS = `
.dvb0{width:min(480px,100%);display:grid;gap:12px;align-content:start}.dvb0 header{margin:0}.dvb0 header small{font-size:15px}.dvb0>.wide{background:var(--card);margin:0}
.dvh{display:flex;align-items:center;gap:14px}.dvh .ic{width:56px;height:56px;border-radius:18px;--mdc-icon-size:28px;--ha-icon-size:28px}.dvh .ic ha-icon{width:28px;height:28px}.dvh b{flex:1;font-size:26px;font-weight:600;letter-spacing:-.01em;font-variant-numeric:tabular-nums}
.pw{display:inline-flex;align-items:center;gap:8px;min-height:48px;padding:0 20px;border-radius:24px;background:var(--card);box-shadow:var(--sh)}.opt.go{background:var(--acc);color:var(--card)}
.sl{position:relative;cursor:pointer;touch-action:none;overflow:hidden;background:var(--card);box-shadow:var(--sh)}.sl.up{width:112px;height:min(260px,34vh);border-radius:34px;justify-self:center}.sl.up i{position:absolute;left:0;right:0;bottom:0;height:var(--v);background:var(--c)}.sl.up i::after{content:"";position:absolute;left:50%;top:8px;width:36px;height:4px;margin-left:-18px;border-radius:2px;background:#0004}
.sl.ct{height:44px;border-radius:22px;background:linear-gradient(90deg,#f6b25c,#f3dcc0 50%,#d6e4fb)}.sl.ct i{position:absolute;top:6px;bottom:6px;left:clamp(8px,var(--v),calc(100% - 14px));width:6px;border-radius:3px;background:#2b2114}
.dvf{display:grid;grid-template-columns:repeat(9,minmax(0,1fr));gap:8px}.dvf .sq{width:100%;height:auto;aspect-ratio:1}
.dvc{background:var(--card);border-radius:20px;box-shadow:var(--sh);padding:12px 16px}.dvc h3{display:flex;flex-wrap:wrap;justify-content:flex-start;gap:8px;min-height:0;margin:0;font-size:14px;font-weight:600;color:var(--mut)}.dvc h3 span{margin-inline-start:auto;font-weight:500}.dvc b{font-size:20px;font-weight:650;font-variant-numeric:tabular-nums;white-space:nowrap}.dvc .seg{margin-top:10px;gap:6px}.dvc h3.dvs{margin-top:14px}.dvc .opt{padding:0 10px;font-size:15px}
.dvt{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-top:10px}.dvt input[type]{width:76px;min-height:44px;text-align:center;border:1px solid var(--line);border-radius:12px;background:var(--bg);font-weight:600}
.now1{display:flex;align-items:center;gap:14px}.now1>ha-icon{color:var(--acc)}.dv3{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}.dv3 .dvc{padding:12px 13px}.dv3 b{font-size:18px}
.dvb{display:flex;align-items:flex-end;gap:3px;height:92px;margin-top:10px;border-bottom:1px solid var(--line)}.dvb i{flex:1;background:var(--acc);border-radius:3px 3px 0 0}.dvx{display:flex;justify-content:space-between;margin-top:6px;font-size:13px;color:var(--mut)}
.dvl{height:92px;margin-top:10px;overflow:hidden}.dvl path{fill:none;stroke:var(--e-sol);stroke-width:2;vector-effect:non-scaling-stroke;stroke-linejoin:round}.dvl .ar{fill:var(--e-sol);stroke:none;opacity:.18}.dvo{position:relative;height:8px;border-radius:4px;background:var(--bg2);overflow:hidden;margin-top:8px}.dvo i{position:absolute;top:0;bottom:0;background:var(--acc)}
.dvw{justify-content:center;gap:8px}.dvn{margin:0;text-align:center}.phone .dv3{gap:8px}.phone .dv3 .dvc{padding:10px}.phone .dv3 b{font-size:16px}.phone .sl.up{height:min(240px,32vh)}
`;
