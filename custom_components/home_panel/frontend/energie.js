/* ============================================================================
 * Easy-Home-Panel - Energie: aktuelle Fluesse, Tag/Woche/Monat/Jahr, groesste Verbraucher
 * Quelle sind die Einstellungen des Energie-Dashboards von Home Assistant und dessen
 * Langzeitstatistik. Das Panel liest nur, es speichert keine eigenen Energiewerte.
 * Alle Mengen in kWh, alle Leistungen in W. a = Panel, H = Hilfen aus home-panel.js
 * ========================================================================== */
import { tr, LOC } from "./texte.js?v=0.62.0";
export const ENERGY = "__energie";     // Auswahl neben den Etagen
const HOUR = 36e5, SPANS = [["day", tr("Tag")], ["week", tr("Woche")], ["month", tr("Monat")], ["year", tr("Jahr")]];
const pos = (n) => Math.max(0, n || 0);

/* Woher kam der Strom, wohin ging er? Gleiche Reihenfolge wie im Energie-Dashboard von HA:
   Solar laedt zuerst den Akku, dann geht es ins Netz, der Rest wird im Haus verbraucht. */
export function split({ imp = 0, exp = 0, sol = 0, chg = 0, dis = 0 }) {
  let i = pos(imp), e = pos(exp), s = pos(sol), c = pos(chg), d = pos(dis), need = pos(i + s + d - e - c);
  const take = (x, y) => Math.min(x, y), o = { total: need };
  o.gridBatt = pos(take(c, i - need)); c -= o.gridBatt; i -= o.gridBatt;      // mehr Bezug als Verbrauch: laedt den Akku
  o.solBatt = take(s, c); s -= o.solBatt; c -= o.solBatt;
  o.solGrid = take(s, e); s -= o.solGrid; e -= o.solGrid;
  o.battGrid = take(d, e); d -= o.battGrid;
  const more = take(i, c); o.gridBatt += more; i -= more;
  o.solar = take(need, s); need -= o.solar;
  o.batt = take(need, d); need -= o.batt;
  o.grid = take(need, i);
  return o;
}

// Quellen aus den Einstellungen des Energie-Dashboards, auch im aelteren Aufbau mit flow_from/flow_to
export function sources(prefs, costs = {}) {
  const o = { imp: [], exp: [], sol: [], chg: [], dis: [], cost: [], comp: [], price: null, power: { grid: [], solar: [], batt: [] }, soc: [], devices: [] };
  const add = (l, ...ids) => ids.forEach((i) => i && l.push(i));
  for (const s of prefs?.energy_sources || []) {
    if (s.type === "grid") {
      for (const f of s.flow_from || [s]) { add(o.imp, f.stat_energy_from); add(o.cost, f.stat_cost || costs[f.stat_energy_from]); o.price ??= f.entity_energy_price ?? f.number_energy_price ?? null; }
      for (const f of s.flow_to || [s]) { add(o.exp, f.stat_energy_to); add(o.comp, f.stat_compensation || costs[f.stat_energy_to]); }
      for (const p of s.power || [s]) add(o.power.grid, rate(p));
    } else if (s.type === "solar") { add(o.sol, s.stat_energy_from); add(o.power.solar, rate(s)); }
    else if (s.type === "battery") {
      if (s.stat_energy_from || s.stat_energy_to) { add(o.dis, s.stat_energy_from); add(o.chg, s.stat_energy_to); }
      else { add(o.dis, s.stat_energy_to_home, s.stat_energy_to_grid); add(o.chg, s.stat_energy_from_solar, s.stat_energy_from_grid); }
      add(o.power.batt, rate(s)); if (s.stat_soc) o.soc.push([s.stat_soc, s.capacity || 1, !!s.capacity]);
    }
  }
  o.devices = (prefs?.device_consumption || []).filter((d) => d.stat_consumption).map((d) => ({ id: d.stat_consumption, name: d.name, rate: d.stat_rate, part: d.included_in_stat }));
  return o;
}
// Leistung als Summe: [Sensoren mit Plus, Sensoren mit Minus]. Plus = zum Haus hin
function rate(s) {
  const p = s.power_config, l = (...x) => x.filter(Boolean);
  if (p?.stat_rate_from || p?.stat_rate_to) return [l(p.stat_rate_from), l(p.stat_rate_to)];
  if (p?.stat_rate_inverted) return [[], [p.stat_rate_inverted]];
  if (p && (p.stat_rate_to_home || p.stat_rate_to_grid || p.stat_rate_from_grid || p.stat_rate_from_solar)) return [l(p.stat_rate_to_home, p.stat_rate_to_grid), l(p.stat_rate_from_solar, p.stat_rate_from_grid)];
  return p?.stat_rate || s.stat_rate ? [[p?.stat_rate || s.stat_rate], []] : null;
}

// Zeitraum: n = 0 jetzt, -1 davor usw. Woche beginnt am Montag
export function range(span, n, now = new Date()) {
  const y = now.getFullYear(), m = now.getMonth(), d = now.getDate(), monday = d - ((now.getDay() + 6) % 7);
  const at = { day: (k) => new Date(y, m, d + k), week: (k) => new Date(y, m, monday + 7 * k), month: (k) => new Date(y, m + k, 1), year: (k) => new Date(y + k, 0, 1) }[span];
  return { start: at(n), end: at(n + 1), prev: at(n - 1) };
}
// Runde Obergrenze und Hilfslinien
export function scale(max) {
  if (!(max > 0)) return { top: 1, ticks: [0, .5, 1] };
  const raw = max / 3, p = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 2.5, 5, 10].map((k) => k * p).find((k) => k >= raw - 1e-9), n = Math.ceil(max / step - 1e-9);
  return { top: n * step, ticks: Array.from({ length: n + 1 }, (_, i) => i * step) };
}

/* Ersparnis: Solarstrom, der im Haus verbraucht wurde (direkt und ueber den Akku), haette sonst
   zum Fixpreis gekauft werden muessen. Strom, der aus dem Netz in den Akku ging, zaehlt nicht. */
export const saving = (part, price) => (part.solar + pos(part.batt - (part.gridBatt || 0))) * price;

export function makeEnergy(H) {      // H.makeUsage: Seite "Geraete" aus verbrauch.js
  const { esc, ico, num, DEAD, SU } = H;      // SU: Solarprognose und Ueberschuss aus solar.js
  const S = (a) => a._hass.states, st = (a) => (a._en ??= { span: "day", n: 0, mode: "use", at: null });
  const kwh = (v) => tr("{0} kWh", num(v, Math.abs(v) >= 100 ? 0 : 1)), watt = (v) => (Math.abs(v) >= 1e4 ? tr("{0} kW", num(v / 1000, 1)) : `${num(v, 0)} W`);
  const val = (a, id) => { const s = S(a)[id], v = Number(s?.state); return !s || DEAD.includes(s.state) || s.state === "" || isNaN(v) ? null : v; };
  const power = (a, id) => { const v = val(a, id), u = S(a)[id]?.attributes.unit_of_measurement; return v == null ? null : v * ({ kW: 1e3, MW: 1e6, mW: 1e-3 }[u] || 1); };
  const money = (a, v) => { try { return v.toLocaleString(LOC, { style: "currency", currency: a._hass.config?.currency || "EUR" }); } catch { return num(v, 2); } };
  const has = (a) => !!a._cfg.energy && !!a._enSrc && (a._enSrc.imp.length + a._enSrc.sol.length > 0);
  const shown = (a) => has(a) && a._view?.type !== "settings" && !a._saver && (a._phone ? a._tab === "energy" : a._floor === ENERGY);

  /* ---- Laden ---- */
  async function setup(a) {              // Quellen lesen; ohne eingerichtetes Energie-Dashboard bleibt die Ansicht weg
    clearTimeout(a._enT); a._enAt = Date.now();
    try {
      const [prefs, info] = await Promise.all([a._hass.callWS({ type: "energy/get_prefs" }), a._hass.callWS({ type: "energy/info" }).catch(() => ({}))]);
      a._enPrefs = prefs; a._enSrc = sources(prefs, info.cost_sensors);
    } catch (x) {                        // nicht eingerichtet: fertig. HA startet noch: spaeter erneut
      a._enSrc = null; if (x?.code !== "not_found" && a.isConnected) a._enT = setTimeout(() => setup(a), 60000);
    }
    a._queue();
  }
  const stats = (a, ids, period, start, end) => (ids.length ? a._hass.callWS({ type: "recorder/statistics_during_period", statistic_ids: ids, period, types: ["change"], units: { energy: tr("kWh") }, start_time: start.toISOString(), end_time: end.toISOString() }) : {});
  const flows = (src) => ["imp", "exp", "sol", "chg", "dis", "cost", "comp"].map((k) => [k, src[k]]);
  // Zeilen je Zeitabschnitt zusammenzaehlen: { Beginn: { imp, exp, ... } }
  function collect(src, res, slotOf, into = new Map()) {
    for (const [k, ids] of flows(src)) for (const id of ids) for (const r of res[id] || []) {
      const t = slotOf(r.start); if (!into.has(t)) into.set(t, {}); const x = into.get(t); x[k] = (x[k] || 0) + (k === "cost" || k === "comp" ? r.change || 0 : pos(r.change));
    }
    return into;
  }
  async function load(a, e = st(a)) {    // e = gewaehlter Zeitraum samt Ergebnis
    const src = a._enSrc, now = new Date(), { start, end, prev } = range(e.span, e.n, now), live = end > now;
    const key = [e.span, +start, live ? Math.floor((now - 2e4) / 3e5) : ""].join("|");      // laufender Zeitraum: alle 5 Minuten neu
    if (e.key === key || e.busy === key) return;
    e.busy = key;
    if (src.price != null && !src.cost.length && now - a._enAt > 3e5) setup(a);      // Kostensensor kommt nach einem HA-Start spaeter
    const fine = e.span === "year" ? "day" : "hour", hour = new Date(Math.floor(now / HOUR) * HOUR), ids = [...new Set(flows(src).flatMap(([, l]) => l))], dev = src.devices.map((d) => d.id);
    const stop = live ? now : end, mark = prev.getTime() + (stop - start), prevEnd = new Date(Math.min(mark, start));
    try {
      const [main, cur, old, each, fc] = await Promise.all([
        stats(a, ids, fine, start, new Date(end - 1)),
        live && hour >= start ? stats(a, [...new Set([...ids, ...dev])], "5minute", hour, now) : {},      // die Stunde, die noch laeuft, fehlt in der Langzeitstatistik
        stats(a, ids, fine, prev, new Date(prevEnd - 1)),
        stats(a, dev, { day: "hour", week: "day", month: "day", year: "day" }[e.span], start, new Date(end - 1)),
        e.span === "day" ? a._hass.callWS({ type: "energy/solar_forecast" }).catch(() => ({})) : {},
      ]);
      if (e.busy !== key) return;        // inzwischen wurde ein anderer Zeitraum gewaehlt
      const slots = collect(src, main, (t) => t), day0 = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      collect(src, cur, () => +(fine === "day" ? day0 : hour), slots);
      // Vorheriger Zeitraum nur vergleichen, wenn er von Anfang an aufgezeichnet wurde
      const before = [...collect(src, old, (t) => t)].filter(([t]) => t < prevEnd), first = Math.min(...before.map(([t]) => t));
      const width = fine === "day" ? 24 * HOUR : HOUR, was = before.length && first - prev < 24 * HOUR ? before.reduce((n, [t, x]) => n + net(x) * Math.min(1, (prevEnd - t) / width), 0) : null;
      const devices = src.devices.map((d) => ({ ...d, kwh: [...(each[d.id] || []), ...(cur[d.id] || [])].reduce((n, r) => n + pos(r.change), 0) }));      // ein Minus ist ein neu begonnener Zaehler, kein Verbrauch
      const wh = {}; for (const f of Object.values(fc || {})) for (const [t, v] of Object.entries(f.wh_hours || {})) { const x = new Date(t); if (x >= start && x < end) wh[x.getHours()] = (wh[x.getHours()] || 0) + v / 1000; }
      Object.assign(e, { key, data: build(e.span, start, end, slots, was, devices, Object.keys(wh).length ? wh : null, live), err: "" });
    } catch (x) { if (e.busy === key) Object.assign(e, { key, err: x?.message || tr("unbekannter Fehler"), data: null }); }
    if (e.busy === key) e.busy = null;
    a._queue();
  }
  const net = (x) => (x.imp || 0) + (x.sol || 0) + (x.dis || 0) - (x.exp || 0) - (x.chg || 0);
  function build(span, start, end, slots, was, devices, wh, live) {
    // Balken: Stunden, Tage oder Monate
    const step = { day: (i) => new Date(+start + i * HOUR), week: (i) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + i), year: (i) => new Date(start.getFullYear(), i, 1) }, at = step[span] || step.week, bars = [];
    for (let i = 0; at(i) < end; i++) bars.push({ from: at(i), to: at(i + 1), grid: 0, solar: 0, batt: 0, solBatt: 0, solGrid: 0, gridBatt: 0 });
    const sum = { imp: 0, exp: 0, sol: 0, chg: 0, dis: 0, cost: 0, comp: 0 }, part = { grid: 0, solar: 0, batt: 0, solBatt: 0, solGrid: 0, gridBatt: 0 };
    for (const [t, x] of slots) {
      const b = bars.find((y) => t >= y.from && t < y.to); if (!b) continue;
      const p = split(x); for (const k of Object.keys(part)) { b[k] += p[k]; part[k] += p[k]; }
      for (const k of Object.keys(sum)) sum[k] += x[k] || 0;
    }
    if (wh && span === "day") for (const b of bars) b.fc = wh[b.from.getHours()] || 0;
    const known = devices.filter((d) => !d.part || !devices.some((o) => o.id === d.part)).reduce((n, d) => n + d.kwh, 0), total = pos(net(sum));
    return { span, start, end, live, slots, bars, sum, part, total, was, devices: devices.filter((d) => d.kwh >= .005).sort((x, y) => y.kwh - x.kwh), rest: pos(total - known), fc: wh && Object.values(wh).reduce((n, v) => n + v, 0), any: slots.size > 0 };
  }

  /* ---- Rekordtag und Speicher ---- */
  async function record(a, year) {       // bester Solartag eines Jahres, hoechstens stuendlich neu
    const now = Date.now(), R = (a._enRec ??= {}); if (!a._enSrc.sol.length || R[year]?.at > now - HOUR) return;
    R[year] = { ...R[year], at: now };
    const res = await Promise.resolve(stats(a, a._enSrc.sol, "day", new Date(year, 0, 1), new Date(Math.min(now, +new Date(year + 1, 0, 1) - 1)))).catch(() => ({})), days = {};
    for (const l of Object.values(res)) for (const r of l) days[r.start] = (days[r.start] || 0) + pos(r.change);
    const best = Object.entries(days).sort((x, y) => y[1] - x[1])[0]; if (best) R[year] = { at: now, day: new Date(Number(best[0])), kwh: best[1] }; a._queue();
  }
  function records(a, d) {
    const y = d.start.getFullYear(), src = a._enSrc; record(a, y);
    const r = a._enRec?.[y], all = (l) => l.reduce((n, i) => n + (val(a, i) || 0) * ({ Wh: .001, MWh: 1000 }[S(a)[i]?.attributes.unit_of_measurement] || 1), 0), out = all(src.dis), into = all(src.chg), cap = src.soc.filter(([, , real]) => real).reduce((n, [, c]) => n + c, 0), out0 = [];
    if (r?.kwh) out0.push([tr("Rekordtag ") + y, kwh(r.kwh), tr("Solarstrom am {0}", r.day.toLocaleDateString(LOC, { day: "numeric", month: "long" }))]);
    if (into > 5 && out > 0 && out <= into * 1.05) out0.push([tr("Wirkungsgrad Speicher"), `${num(Math.min(1, out / into) * 100, 1)}\u00a0%`, tr("{0} von {1} entnommen", kwh(out), kwh(into))]);
    if (cap && out > cap) out0.push([tr("Speicherzyklen"), num(out / cap, 0), tr("Volle Entladungen insgesamt")]);
    return out0.length ? `<div class="erec">${out0.map(([t, v, s]) => `<div class="et" data-key="er-${esc(t)}"><h3>${esc(t)}</h3><b>${esc(v)}</b><small>${esc(s)}</small></div>`).join("")}</div>` : "";
  }

  /* ---- Texte ---- */
  function title(e) {
    const { start, end } = range(e.span, e.n), day = (d, o) => d.toLocaleDateString(LOC, o), last = new Date(end - 1);
    if (e.span === "day") return e.n === 0 ? tr("Heute") : e.n === -1 ? tr("Gestern") : day(start, { weekday: "short", day: "numeric", month: "long", ...(start.getFullYear() !== new Date().getFullYear() ? { year: "numeric" } : {}) });
    if (e.span === "week") return tr("{0} bis {1}", day(start, { day: "numeric", month: start.getMonth() === last.getMonth() ? undefined : "short" }).replace(/\.?$/, "."), day(last, { day: "numeric", month: "short" }));
    return e.span === "month" ? day(start, { month: "long", year: "numeric" }) : String(start.getFullYear());
  }
  function compare(d) {
    if (d.was == null || d.was < .05) return "";
    const p = Math.round((d.total / d.was - 1) * 100), then = { day: [tr("gestern"), tr("am Vortag")], week: [tr("Vorwoche"), tr("Vorwoche")], month: [tr("Vormonat"), tr("Vormonat")], year: [tr("Vorjahr"), tr("Vorjahr")] }[d.span][d.live ? 0 : 1];
    return p ? tr("{0} % {1} als {2}", Math.abs(p), p < 0 ? tr("weniger") : tr("mehr"), then) : tr("Genauso viel wie {0}", then);
  }

  /* ---- Kennzahlen ---- */
  // Zusatz unter einer Zahl: jede Angabe in eigener Zeile
  const lines = (sub) => { const l = [].concat(sub).filter(Boolean); return l.length ? `<small>${l.map((x) => `<span>${esc(x)}</span>`).join("")}</small>` : ""; };
  const haPrice = (a) => { const p = a._enSrc?.price; return typeof p === "string" ? val(a, p) : p ?? null; };
  function tiles(a, d) {
    const src = a._enSrc, s = d.sum, p = d.part, got = p.grid + p.solar + p.batt, price = haPrice(a), fix = a._cfg.energy_price || price;      // eigener Fixpreis, sonst der Preis aus dem Energie-Dashboard
    const box = (t, v, sub) => `<div class="et" data-key="et-${esc(t)}"><h3>${esc(t)}</h3><b>${esc(v)}</b>${lines(sub)}</div>`, meter = src.imp.length === 1 ? S(a)[src.imp[0]] : null, reading = meter && val(a, src.imp[0]);
    // Speicher: Ladestand gross oben wie die Autarkie. Er gilt jetzt, bei vergangenen Zeitraeumen stehen deshalb nur Entladen und Geladen
    const soc = d.live ? now(a).soc : null, rows = [[tr("Entladen"), kwh(s.dis)], [tr("Geladen"), kwh(s.chg)]];
    const store = soc != null ? box(tr("Speicher"), `${num(soc, 0)} %`, rows.map((r) => r.join(" "))) : `<div class="et" data-key="et-Speicher"><h3>${tr("Speicher")}</h3><dl>${rows.map(([t, v]) => `<div><dt>${t}</dt><dd>${v}</dd></div>`).join("")}</dl></div>`;
    const wide = a._mainW / 6 >= 132 ? 6 : 3;      // eine oder zwei volle Reihen, keine einzelne Kachel uebrig
    return `<div class="ets"${a._phone ? "" : ` style="grid-template-columns:repeat(${wide},minmax(0,1fr))"`}>${box(tr("Verbrauch"), kwh(d.total), compare(d))}
      ${src.cost.length ? box(tr("Stromkosten"), money(a, s.cost - s.comp), s.imp > .05 && price != null && Math.abs(s.cost / s.imp - price) > .006 ? [tr("Ø {0} je kWh", money(a, s.cost / s.imp)), tr("gerade {0} je kWh", money(a, price))] : price != null ? tr("{0} je kWh", money(a, price)) : "") : ""}
      ${src.sol.length ? box(tr("Solarstrom"), kwh(s.sol), [d.fc != null ? tr("Prognose {0}", kwh(d.fc)) : "", fix > 0 ? tr("{0} gespart", money(a, saving(p, fix))) : d.fc != null ? "" : tr("{0} direkt verbraucht", kwh(p.solar))]) : ""}
      ${src.sol.length ? box(tr("Autarkie"), got > .01 ? `${num((1 - p.grid / got) * 100, 0)} %` : tr("Keine Daten"), [tr("Solar {0}", kwh(p.solar)), src.dis.length ? tr("Akku {0}", kwh(p.batt)) : ""]) : ""}
      ${src.dis.length ? store : ""}
      ${src.imp.length ? box(tr("Netzbezug"), kwh(s.imp), [reading != null ? tr("Zähler {0} {1}", num(reading, 1), meter.attributes.unit_of_measurement || tr("kWh")) : "", src.exp.length && s.exp >= .05 ? tr("{0} eingespeist", kwh(s.exp)) : ""]) : ""}</div>`;
  }

  /* ---- Diagramm ---- */
  const MODES = { use: [["grid", tr("Netz"), "net"], ["solar", tr("Solar direkt"), "sol"], ["batt", tr("Akku"), "bat"]], sun: [["solar", tr("Direkt verbraucht"), "sol"], ["solBatt", tr("In den Akku"), "bat"], ["solGrid", tr("Ins Netz"), "net"]] };
  const barName = (d, b, long) => (d.span === "day" ? (long ? tr("{0} bis {1} Uhr", b.from.getHours(), b.from.getHours() + 1) : String(b.from.getHours())) : d.span === "year" ? b.from.toLocaleDateString(LOC, { month: long ? "long" : "narrow" }) :
    d.span === "week" && !long ? b.from.toLocaleDateString(LOC, { weekday: "short" }) : long ? b.from.toLocaleDateString(LOC, { weekday: "short", day: "numeric", month: "short" }) : String(b.from.getDate()));
  function chart(a, d) {
    const e = st(a), sun = e.mode === "sun" && a._enSrc.sol.length, M = MODES[sun ? "sun" : "use"].filter(([k]) => (k === "batt" || k === "solBatt" ? a._enSrc.dis.length : k === "solGrid" ? a._enSrc.exp.length : k === "solar" ? a._enSrc.sol.length : true));
    const all = (b) => M.reduce((n, [k]) => n + b[k], 0), fc = sun && d.fc != null, { top, ticks } = scale(Math.max(...d.bars.map(all), ...(fc ? d.bars.map((b) => b.fc) : [0]))), n = d.bars.length, sel = d.bars[e.at];
    const dec = top < 1 ? 2 : top < 10 ? 1 : 0, every = d.span === "day" ? 3 : d.span === "month" ? 5 : 1, f = (v) => num(v, v >= 100 ? 0 : v < 1 ? 2 : 1), tip = (b) => [tr("{0}: {1} kWh", barName(d, b, true), f(all(b))), ...M.map(([k, t]) => tr("{0} {1} kWh", t, f(b[k]))), ...(fc ? [tr("Prognose {0} kWh", f(b.fc))] : [])];
    const read = sel ? `<b>${esc(barName(d, sel, true))}</b> <strong>${tr("{0} kWh", f(all(sel)))}</strong>` : `<b>${tr("Gesamt")}</b> <strong>${tr("{0} kWh", f(sun ? d.sum.sol : d.total))}</strong>`;
    const head = `<div class="ech"><ul>${M.map(([k, t, c]) => `<li><i class="k ${c}"></i>${esc(t)} <span>${tr("{0} kWh", f(sel ? sel[k] : d.part[k]))}</span></li>`).join("")}${fc ? `<li><i class="k fcl"></i>${tr("Prognose")} <span>${tr("{0} kWh", f(sel ? sel.fc : d.fc))}</span></li>` : ""}</ul><p aria-live="polite">${read}</p></div>`;
    if (!d.any) return `<div class="ecard ec" data-key="ec">${modes(a, e)}<p class="hint">${tr("Für diesen Zeitraum gibt es keine Aufzeichnung.")}</p></div>`;
    if (e.table) return `<div class="ecard ec" data-key="ec">${modes(a, e)}<div class="etab"><table><thead><tr><th>${{ day: tr("Stunde"), year: tr("Monat") }[d.span] || tr("Tag")}</th>${M.map(([, t]) => `<th>${esc(t)}</th>`).join("")}${fc ? `<th>${tr("Prognose")}</th>` : ""}<th>${tr("Summe kWh")}</th></tr></thead><tbody>${d.bars.filter((b) => b.from <= Date.now()).map((b) => `<tr><th>${esc(barName(d, b, true))}</th>${M.map(([k]) => `<td>${f(b[k])}</td>`).join("")}${fc ? `<td>${f(b.fc)}</td>` : ""}<td><b>${f(all(b))}</b></td></tr>`).join("")}</tbody></table></div></div>`;
    return `<div class="ecard ec" data-key="ec">${modes(a, e)}${head}<div class="epl"><div class="eax" aria-hidden="true">${ticks.map((t) => `<span style="bottom:${(t / top * 100).toFixed(2)}%">${num(t, dec)}</span>`).join("")}</div>
      <div class="ebs" role="group" aria-label="${tr("{0} in Kilowattstunden", sun ? tr("Solarstrom") : tr("Verbrauch"))}">${ticks.map((t) => `<hr style="bottom:${(t / top * 100).toFixed(2)}%">`).join("")}
        ${d.bars.map((b, i) => { const segs = M.filter(([k]) => b[k] / top > .002); return `<button data-act="ebar" data-id="${i}" class="${e.at === i ? "on" : ""}" aria-pressed="${e.at === i}" aria-label="${esc(tip(b).join(", "))}"><span>${segs.map(([k, , c]) => `<i class="${c}" style="height:${(b[k] / top * 100).toFixed(2)}%"></i>`).join("")}</span></button>`; }).join("")}
        ${fc ? `<svg viewBox="0 0 ${n} 100" preserveAspectRatio="none" aria-hidden="true"><path d="${d.bars.map((b, i) => `${i ? "L" : "M"}${i + .5} ${(100 - b.fc / top * 100).toFixed(2)}`).join("")}"/></svg>` : ""}</div>
      <div class="exs" aria-hidden="true">${d.bars.map((b, i) => `<span>${(d.span === "month" ? i % every === 0 : i % every === 0) ? esc(barName(d, b)) : ""}</span>`).join("")}</div></div></div>`;
  }
  const seg = (act, list, cur, name) => `<div class="eseg" role="radiogroup" aria-label="${name}">${list.map(([k, t]) => `<button role="radio" aria-checked="${k === cur}" class="${k === cur ? "on" : ""}" data-act="${act}" data-id="${k}">${t}</button>`).join("")}</div>`;
  const modes = (a, e) => `<div class="emo">${a._enSrc.sol.length ? seg("emode", [["use", tr("Verbrauch")], ["sun", tr("Solarstrom")]], e.mode, tr("Was zeigen")) : `<b>${tr("Verbrauch")}</b>`}<button class="rb" data-act="etable" aria-pressed="${!!e.table}" aria-label="${e.table ? tr("Als Diagramm zeigen") : tr("Als Tabelle zeigen")}">${ico(e.table ? "mdi:chart-bar" : "mdi:table")}</button></div>`;

  /* ---- Gerade jetzt ---- */
  function now(a) {
    const P = a._enSrc.power, sum = (l) => { if (!l.length) return undefined; let n = 0; for (const [plus, minus] of l) for (const [ids, f] of [[plus, 1], [minus, -1]]) for (const i of ids) { const v = power(a, i); if (v == null) return null; n += f * v; } return n; };
    const g = sum(P.grid), s = sum(P.solar), b = sum(P.batt), cap = a._enSrc.soc.filter(([i]) => val(a, i) != null), soc = cap.length ? cap.reduce((n, [i, c]) => n + val(a, i) * c, 0) / cap.reduce((n, [, c]) => n + c, 0) : null;
    return { g, s, b, soc, home: g == null ? null : pos(g + pos(s) + (b || 0)), x: split({ imp: pos(g), exp: pos(-(g || 0)), sol: pos(s), dis: pos(b), chg: pos(-(b || 0)) }) };
  }
  function flow(a, title = tr("Gerade jetzt")) {      // ohne Titel im Popup, dort steht er schon im Kopf
    const n = now(a), src = a._enSrc, x = n.x, on = (v) => v >= 5;      // unter 5 W gilt als still
    if (n.g === undefined && n.s === undefined) return "";
    // Lage der Punkte in Prozent, Linien im selben Raster
    const L = [["solar", "M50 13C50 42 62 49 84 49", "sol"], ["grid", "M16 49L84 49", "net"], ["batt", "M50 86C50 57 62 49 84 49", "bat"], ["solBatt", "M50 13L50 86", "sol"], ["solGrid", "M50 13C50 42 38 49 16 49", "sol"], ["gridBatt", "M16 49C38 49 50 57 50 86", "net"], ["battGrid", "M50 86C50 57 38 49 16 49", "bat"]];
    const node = (k, l, t, icon, name, v, sub) => `<div class="en ${k}" style="left:${l}%;top:${t}%"><span>${ico(icon)}</span><b>${v == null ? tr("Keine Daten") : watt(Math.abs(v))}</b><small>${esc([name, sub].filter(Boolean).join(", "))}</small></div>`;
    const say = [["solar", tr("Solar ins Haus")], ["grid", tr("Netz ins Haus")], ["batt", tr("Akku ins Haus")], ["solBatt", tr("Solar in den Akku")], ["solGrid", tr("Solar ins Netz")], ["gridBatt", tr("Netz in den Akku")], ["battGrid", tr("Akku ins Netz")]].filter(([k]) => on(x[k])).map(([k, t]) => `${t} ${watt(x[k])}`).join(", ");
    return `<section class="ecard" data-key="eflow">${title ? `<h3>${esc(title)}</h3>` : ""}<div class="efl" role="img" aria-label="${esc(say || tr("Zurzeit fließt fast kein Strom"))}"><svg viewBox="0 0 100 100" preserveAspectRatio="none">${L.map(([k, p, c]) => (on(x[k]) ? `<path class="ln ${c}" d="${p}"/><path class="mv ${c}" d="${p}"/>` : k === "solar" && n.s !== undefined || k === "grid" && n.g !== undefined || k === "batt" && n.b !== undefined ? `<path class="ln" d="${p}"/>` : "")).join("")}</svg>
      ${n.s !== undefined ? node("sol", 50, 13, "mdi:solar-power-variant", tr("Solar"), n.s) : ""}${n.g !== undefined ? node("net", 16, 49, "mdi:transmission-tower", n.g < -4 ? tr("Einspeisung") : tr("Netz"), n.g) : ""}
      ${node("hom", 84, 49, "mdi:home-lightning-bolt-outline", tr("Haus"), n.home)}${n.b !== undefined || n.soc != null ? node("bat", 50, 86, "mdi:home-battery-outline", n.b < -4 ? tr("Akku lädt") : n.b > 4 ? tr("Akku entlädt") : tr("Akku"), n.b, n.soc != null ? `${num(n.soc, 0)} %` : "") : ""}</div></section>`;
  }

  /* ---- Verbraucher ---- */
  function users(a, d) {
    if (!a._enSrc.devices.length) return "";
    const e = st(a), l = e.all ? d.devices : d.devices.slice(0, 8), max = d.devices[0]?.kwh || 1;
    return `<section class="ecard" data-key="eusers"><h3>${tr("Größte Verbraucher")}</h3>${l.length ? `<ul class="eus">${l.map((x) => { const w = x.rate ? power(a, x.rate) : null; return `<li data-key="eu-${esc(x.id)}"><button data-act="more" data-e="${esc(H.switchOf(a, x.rate) || (x.rate && S(a)[x.rate] ? x.rate : x.id))}"><span>${esc(x.name || S(a)[x.id]?.attributes.friendly_name || x.id)}</span><em>${w != null && w >= 1 ? watt(w) : ""}</em><b>${tr("{0} kWh", num(x.kwh, x.kwh < 10 ? 2 : 1))}</b><i style="--w:${(x.kwh / max * 100).toFixed(1)}%"></i></button></li>`; }).join("")}</ul>` : `<p class="hint">${tr("In diesem Zeitraum wurde kein Gerät gemessen.")}</p>`}
      ${d.devices.length > 8 ? `<button class="wide" data-act="eall">${e.all ? tr("Weniger zeigen") : tr("Alle {0} zeigen", d.devices.length)}</button>` : ""}<p class="erest"><span>${tr("Nicht einzeln gemessen")}</span><b>${kwh(d.rest)}</b></p></section>`;
  }

  /* ---- Seite ---- */
  // Zeitraum waehlen. Auf dem Tablet steht die Zeile im Kopf, damit darunter alles auf einer Linie beginnt
  function bar(a) {
    const e = st(a);
    return `<div class="ebar">${seg("espan", SPANS, e.span, tr("Zeitraum"))}<div class="enav"><button class="rb" data-act="estep" data-v="-1" aria-label="${tr("Früher")}">${ico("mdi:chevron-left")}</button><b>${esc(title(e))}</b><button class="rb" data-act="estep" data-v="1" aria-label="${tr("Später")}"${e.n < 0 ? "" : " disabled"}>${ico("mdi:chevron-right")}</button></div>${a._enSrc.devices.length ? seg("epage", [["", tr("Übersicht")], ["dev", tr("Geräte")]], e.page || "", tr("Ansicht")) : ""}</div>`;
  }
  function main(a) {
    const e = st(a); load(a);
    const d = e.data;
    return `<div class="energy${e.busy && d && !e.key?.startsWith(e.busy.split("|").slice(0, 2).join("|")) ? " busy" : ""}" data-key="energy">${e.page ? "" : SU.banner(a)}${a._phone ? (e.page ? "" : flow(a)) + bar(a) : ""}${e.page && a._enSrc.devices.length ? U.view(a, e) : d ? tiles(a, d) + chart(a, d) + records(a, d) : `<p class="hint">${e.err ? tr("Die Energiedaten konnten nicht geladen werden: {0}", esc(e.err)) : tr("Energiedaten werden geladen.")}</p>`}${a._phone && d && !e.page ? SU.days(a) + users(a, d) : ""}</div>`;
  }
  // Der Energiefluss steht im Fenster der Solarleistung. Ist die ausgeblendet, bleibt er hier
  const side = (a) => `<div class="eside" data-key="eside">${chip(a) ? "" : flow(a)}${st(a).data ? users(a, st(a).data) : ""}</div>`;

  function click(a, act, d) {
    const e = st(a);
    if (act === "pvopen") { open(a); return true; }
    if (act === "pvclose") { close(a); return true; }
    if (act === "pvmore") { close(a); Object.assign(e, { span: "day", n: 0, at: null, page: "" }); a._view = null; a._focus = null; if (a._phone) a._tab = "energy"; else a._floor = ENERGY; a._queue(); return true; }
    switch (act) {
      case "epage": e.page = d.id; break;
      case "espan": Object.assign(e, { span: d.id, n: 0, at: null, all: false }); break;
      case "estep": e.n = Math.min(0, e.n + Number(d.v)); e.at = null; break;
      case "emode": e.mode = d.id; break;
      case "etable": e.table = !e.table; break;
      case "ebar": e.at = e.at === Number(d.id) && !e.over ? null : Number(d.id); break;
      case "eall": e.all = !e.all; break;
      default: return false;
    }
    a._queue(); return true;
  }
  // Maus: Werte schon beim Ueberfahren zeigen. Beruehrung laeuft ueber click
  function hover(a, ev) {
    if (ev.pointerType !== "mouse" || !shown(a)) return;
    const b = ev.target.closest?.('[data-act="ebar"]'), e = st(a), at = b ? Number(b.dataset.id) : e.over ? null : e.at;
    e.over = !!b; if (at !== e.at) { e.at = at; a._queue(); }
  }
  // Kopfzeile: Solar, Netz und Speicher, einzeln waehlbar, zusammen in einem Feld. Ohne Messwert bleibt der Platz leer
  const HEAD = [["head_solar", "solar"], ["head_grid", "grid"], ["head_batt", "batt"]];
  const headIds = (a) => { const s = a._enSrc; return s ? [...HEAD.filter(([k]) => a._cfg[k]).flatMap(([, p]) => s.power[p].flat(2)), ...(a._cfg.head_batt ? s.soc.map(([i]) => i) : [])] : []; };
  function chip(a) {
    if (!a._enSrc || !SU.on(a) && !HEAD.some(([k]) => a._cfg[k])) return "";
    const n = now(a), c = a._cfg, out = [], say = [], put = (cls, icon, v, extra, words) => { out.push(`<span class="${cls}">${ico(icon)}${v}${extra ? `<small>${extra}</small>` : ""}</span>`); say.push(words); };
    if (c.head_solar && n.s != null) { const w = watt(pos(n.s)); put("sol", "mdi:solar-power-variant", w, "", tr("Solaranlage liefert {0}", w)); }
    if (c.head_grid && n.g != null) { const w = watt(Math.abs(n.g)), out2 = n.g < -4; put("net", out2 ? "mdi:transmission-tower-import" : "mdi:transmission-tower", w, out2 ? tr("Einspeisung") : "", out2 ? tr("{0} gehen ins Netz", w) : tr("{0} kommen aus dem Netz", w)); }
    if (c.head_batt && (n.b != null || n.soc != null)) { const w = n.b != null ? watt(Math.abs(n.b)) : "", pc = n.soc != null ? `${num(n.soc, 0)}\u00a0%` : "", way = n.b < -4 ? tr("lädt mit") : n.b > 4 ? tr("gibt ab") : tr("ruht");
      put("bat", n.b < -4 ? "mdi:battery-arrow-up-outline" : n.b > 4 ? "mdi:battery-arrow-down-outline" : "mdi:battery-outline", w || pc, w ? pc : "", [tr("Speicher"), pc, w && `${way}${way === tr("ruht") ? "" : ` ${w}`}`].filter(Boolean).join(" ")); }
    if (SU.on(a)) put("suc", "mdi:weather-sunny", tr("Überschuss"), "", tr("Solarstrom ist übrig"));
    return out.length ? `<button class="chip pvc${out.length > 1 || a._cfg.head_batt ? " more" : ""}" data-key="pvc" data-act="pvopen" aria-haspopup="dialog" aria-label="${tr("{0}, Energieübersicht zeigen", esc(say.join(", ")))}">${out.join("")}</button>` : "";
  }

  /* ---- Popup der Kopfzeile: Energiefluss und die Summen von heute ---- */
  function open(a) { a._pv = { span: "day", n: 0, ...a._pvLast }; a._pvBack = a.shadowRoot.activeElement; a._queue(); requestAnimationFrame(() => requestAnimationFrame(() => a.shadowRoot.querySelector(".pop.on [data-act=pvclose]")?.focus())); }
  function close(a) { if (!a._pv) return; a._pvLast = { key: a._pv.key, data: a._pv.data }; a._pv = null; a._pvBack?.focus?.(); a._queue(); }
  function popup(a) {
    if (!a._pv || !a._enSrc) return `<div class="pop"></div>`;
    load(a, a._pv);
    const d = a._pv.data && +a._pv.data.start === +range("day", 0).start ? a._pv.data : null, src = a._enSrc, p = d?.part, got = p ? p.grid + p.solar + p.batt : 0, { soc } = now(a), wait = a._pv.err ? tr("Keine Daten") : tr("Lädt");
    const cap = src.soc.filter(([i, , real]) => real && val(a, i) != null), all = cap.reduce((n, [, c]) => n + c, 0), left = cap.reduce((n, [i, c]) => n + c * val(a, i) / 100, 0);
    const box = (cls, t, v, sub) => `<div class="et" data-key="pv-${esc(t)}"><h3><i class="k ${cls}"></i>${esc(t)}</h3><b>${esc(v)}</b>${lines(sub)}</div>`;
    return `<div class="pop on"><div class="pbox pvb" role="dialog" aria-modal="true" aria-label="${tr("Energieübersicht")}"><header><h2>${tr("Energieübersicht")}</h2><button class="rb" data-act="pvclose" aria-label="${tr("Schließen")}">${ico("mdi:close")}</button></header>
      ${SU.banner(a)}${flow(a, "")}<div class="ets">${box("use", tr("Verbrauch"), d ? kwh(d.total) : wait, d && compare(d))}${box("sol", tr("Solar"), d ? kwh(d.sum.sol) : wait, d?.fc != null ? tr("Prognose {0}", kwh(d.fc)) : "")}
        ${box("aut", tr("Autarkie"), d ? (got > .01 ? `${num((1 - p.grid / got) * 100, 0)} %` : tr("Keine Daten")) : wait, d ? tr("{0} aus dem Netz", kwh(p.grid)) : "")}
        ${src.soc.length ? box("bat", tr("Speicherstand"), soc != null ? `${num(soc, 0)} %` : tr("Keine Daten"), all ? tr("{0} von {1}", kwh(left), kwh(all)) : "") : ""}</div>
      ${SU.days(a)}${has(a) ? `<button class="wide" data-act="pvmore">${tr("Zur Energie-Ansicht")}</button>` : ""}</div></div>`;
  }
  function watch(a) {                    // diese Sensoren muessen sofort mitlaufen: Kopfzeile immer, der Rest nur in der Ansicht
    if (!shown(a) && !a._pv) return [...headIds(a), ...(a._enSrc?.power.solar.flat(2) || [])];      // Solarleistung auch fuer das Schild am Dach
    const s = a._enSrc, p = [...s.power.grid, ...s.power.solar, ...s.power.batt].flat(2);
    return [...p, ...s.soc.map(([i]) => i), ...s.devices.map((d) => d.rate), ...s.imp, typeof s.price === "string" ? s.price : ""];
  }
  const found = (a) => a._enSrc;
  const U = H.makeUsage({ ...H, S, split, stats, power, watt, money, haPrice, now });
  const wide = (a) => shown(a) && !!st(a).page && a._enSrc.devices.length > 0;      // Geraete: ganze Breite, keine rechte Spalte
  const sun = (a) => { const s = a._enSrc ? now(a).s : null; return s == null ? "" : watt(pos(s)); };      // fuer das Namensschild eines Dachs mit PV

  /* ---- Solaranlage in der Raumansicht, z. B. beim Dach ---- */
  // Raeume, denen in HA ein Solarwert aus dem Energie-Dashboard zugeordnet ist
  const areas = (a) => (a._enSrc ? [...new Set([...a._enSrc.sol, ...a._enSrc.power.solar.flat(2)].map((i) => a._areaOf(i)).filter(Boolean))] : []);
  function today(a) {                    // heute erzeugt, aus der Statistik, alle 5 Minuten neu
    const t = Date.now(), { start } = range("day", 0), c = a._enSun;
    if (!c || c.day !== +start || t - c.at > 3e5) {
      const e = a._enSun = { day: +start, at: t, kwh: c?.day === +start ? c.kwh : null, ready: false };
      Promise.resolve(stats(a, a._enSrc.sol, "5minute", start, new Date(t))).then((res) => { const l = Object.values(res).flat(); e.kwh = l.length ? l.reduce((n, r) => n + pos(r.change), 0) : null; }).catch(() => {}).finally(() => { e.ready = true; a._queue(); });
    }
    return a._enSun;
  }
  // Prognose je Dachflaeche: Solcast legt fuer jede eingerichtete Flaeche einen eigenen Sensor an
  const sites = (a) => Object.values(a._hass.entities || {}).filter((e) => e.platform === "solcast_solar" && e.translation_key === "site_data" && val(a, e.entity_id) != null).map((e) => {
    const d = a._hass.devices?.[e.device_id], own = d?.name_by_user || d?.name || "", n = S(a)[e.entity_id].attributes.friendly_name || e.entity_id;
    return [e.entity_id, own && n.startsWith(own + " ") ? n.slice(own.length + 1) : n, val(a, e.entity_id)];
  });
  function roof(a, r, pv) {              // pv = im Raumbild stehen PV-Module
    const src = a._enSrc; if (!src?.sol.length || !(pv || areas(a).includes(r.area_id))) return "";
    const n = now(a), done = today(a), all = src.sol.map((i) => { const v = val(a, i); return v == null ? null : v * ({ Wh: .001, MWh: 1000 }[S(a)[i].attributes.unit_of_measurement] || 1); }), sum = all.some((v) => v == null) ? null : all.reduce((x, v) => x + v, 0);
    const live = a._cfg.surplus_state || {}, l = sites(a), top = Math.max(.1, ...l.map(([, , v]) => v));
    const box = (t, v, sub) => `<div class="et" data-key="rf-${esc(t)}"><h3>${esc(t)}</h3><b>${esc(v)}</b>${sub ? `<small>${esc(sub)}</small>` : ""}</div>`;
    return `<section data-key="k-solar"><h3>${tr("Solaranlage")}</h3><div class="ets rfs">${src.power.solar.length ? box(tr("Jetzt"), n.s == null ? tr("Keine Daten") : watt(pos(n.s)), "") : ""}${box(tr("Heute"), done.kwh != null ? kwh(done.kwh) : done.ready ? tr("Keine Daten") : tr("Lädt"), live.left != null ? tr("Noch {0} erwartet", kwh(live.left)) : "")}
      ${live.days?.[1] ? box(tr("Morgen"), kwh(live.days[1][1]), tr("Prognose")) : ""}${sum != null ? box(tr("Insgesamt"), kwh(sum), tr("Zählerstand")) : ""}</div>
      ${l.length ? `<div class="ecard rff" data-key="rf-sites"><h3>${tr("Prognose heute je Dachfläche")}</h3><ul class="eus">${l.map(([i, t, v]) => `<li data-key="rs-${esc(i)}"><button data-act="more" data-e="${esc(i)}"><span>${esc(t)}</span><em></em><b>${kwh(v)}</b><i style="--w:${(v / top * 100).toFixed(1)}%"></i></button></li>`).join("")}</ul></div>` : ""}
      <button class="wide" data-act="pvopen">${tr("Energieübersicht")}</button></section>`;
  }
  return { areas, roof, sun, wide, setup, has, haPrice, chip, popup, close, shown, bar, main, side, click, hover, watch, found };
}

/* Farben fuer Netz, Solar und Akku sind auf Unterscheidbarkeit bei Farbsehschwaeche geprueft,
   je eine Reihe fuer hell und dunkel. */
export const ENERGY_CSS = `
#app{--e-net:#2a78c8;--e-sol:#cc8414;--e-bat:#b0408c}#app.dark{--e-net:#3987d8;--e-sol:#c98a22;--e-bat:#c85fa4}
.pvb{width:min(480px,100%)}.pvb .ets{grid-template-columns:1fr 1fr;margin-top:12px}.pvb .et h3{display:flex;align-items:center;justify-content:flex-start;gap:7px}.pvb .et b{font-size:25px}.pvb>.wide{background:var(--card);margin-top:12px}.k.use{background:var(--ink)}.k.aut{background:linear-gradient(90deg,var(--e-sol) 50%,var(--e-bat) 50%)}
.pvc{font-variant-numeric:tabular-nums;white-space:nowrap}.pvc span{display:flex;align-items:center;gap:7px}.pvc.more{gap:14px}.phone .pvc.more{order:9;flex:1 0 100%;justify-content:space-around}.pvc.more span{gap:5px}.pvc small{font-size:.82em;color:var(--mut);font-weight:600}.pvc .sol ha-icon{color:var(--e-sol)}.pvc .net ha-icon{color:var(--e-net)}.pvc .bat ha-icon{color:var(--e-bat)}
.energy{flex:1;min-height:0;display:flex;flex-direction:column;gap:12px;transition:opacity .2s}.energy.busy{opacity:.55}.tablet .energy{overflow-y:auto;margin:0 -12px;padding:0 12px 18px}
.ebar{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}.enav{display:flex;align-items:center;gap:8px}.enav b{min-width:150px;text-align:center;font-weight:650}.enav .rb:disabled{opacity:.4}
.eseg{display:inline-flex;background:var(--card);border-radius:22px;box-shadow:var(--sh);padding:4px}.eseg button{text-align:center;min-height:40px;padding:0 16px;border-radius:20px;font-weight:600;color:var(--mut)}.eseg .on{background:var(--ink);color:var(--bg)}
.ets{display:grid;gap:10px;flex:none}.et{background:var(--card);border-radius:20px;box-shadow:var(--sh);padding:10px 13px 11px}.et h3,.ecard h3{font-size:14px;color:var(--mut);font-weight:600;margin:0}.et b{display:block;font-size:21px;letter-spacing:-.015em;white-space:nowrap;font-weight:650;margin:1px 0;font-variant-numeric:tabular-nums}.et small span{display:block}.et dl{margin:4px 0 0;display:grid;gap:3px;font-size:13px;line-height:1.4;letter-spacing:-.015em}.et dl div{display:flex;flex-wrap:wrap;justify-content:space-between;column-gap:3px}.et dt{color:var(--mut)}.et dd{margin:0;font-weight:650;white-space:nowrap;font-variant-numeric:tabular-nums}.et small{display:block;color:var(--mut);font-size:13px;line-height:1.3;letter-spacing:-.025em}
.rfs{grid-template-columns:1fr 1fr;margin-bottom:10px}.rff{margin-bottom:10px}.rff .eus i{--acc:var(--e-sol)}
.ecard{background:var(--card);border-radius:24px;box-shadow:var(--sh);padding:14px 18px}.ec{display:flex;flex-direction:column;gap:10px;flex:1 0 310px}.phone .ec{flex:none}
.emo{display:flex;align-items:center;justify-content:space-between;gap:10px}.emo .eseg{background:var(--bg2);box-shadow:none}.emo .rb{background:var(--bg2);box-shadow:none}
.ech{display:flex;justify-content:space-between;gap:4px 18px;flex-wrap:wrap;font-size:14px;font-variant-numeric:tabular-nums}.ech ul{display:flex;flex-wrap:wrap;gap:4px 16px;list-style:none;margin:0;padding:0;color:var(--mut)}.ech li{display:flex;align-items:center;gap:6px}.ech li span,.ech strong{color:var(--ink);font-weight:650}.ech p{margin:0;color:var(--mut)}.ech p b{font-weight:600}
.k{width:12px;height:12px;border-radius:4px;flex:none}.k.fcl{height:0;width:16px;border-radius:0;border-top:2px dashed var(--ink)}i.net{background:var(--e-net)}i.sol{background:var(--e-sol)}i.bat{background:var(--e-bat)}
.epl{flex:1;min-height:170px;display:grid;grid-template:minmax(0,1fr) 20px/34px minmax(0,1fr);column-gap:8px;row-gap:4px;padding-top:8px}.phone .epl{height:250px}.eax{position:relative;font-size:12px;color:var(--mut);font-variant-numeric:tabular-nums}.eax span{position:absolute;right:0;transform:translateY(50%)}
.ebs{position:relative;display:flex}.ebs hr{position:absolute;left:0;right:0;margin:0;border:0;border-top:1px solid var(--line);pointer-events:none}.ebs button{position:relative;flex:1;height:100%;display:flex;justify-content:center;padding:0 1px;border-radius:6px 6px 0 0}.ebs button.on{background:color-mix(in srgb,var(--ink) 9%,transparent)}
.ebs button span{display:flex;flex-direction:column-reverse;gap:2px;width:82%;max-width:24px;height:100%}.ebs button i{display:block;flex:none;min-height:1px}.ebs button i:last-child{border-radius:4px 4px 0 0}
.ebs svg{position:absolute;inset:0;height:100%;pointer-events:none}.ebs path{fill:none;stroke:var(--ink);stroke-width:2;stroke-dasharray:6 4;stroke-linejoin:round;vector-effect:non-scaling-stroke}
.exs{grid-column:2;display:flex;font-size:12px;color:var(--mut)}.exs span{flex:1;display:flex;justify-content:center;white-space:nowrap}
.etab{overflow:auto;flex:1;min-height:0}.phone .etab{max-height:420px}.etab table{width:100%;border-collapse:collapse;font-size:14px;font-variant-numeric:tabular-nums}.etab th,.etab td{text-align:right;padding:7px 8px;border-top:1px solid var(--line);white-space:nowrap}.etab th:first-child{text-align:left;font-weight:600}.etab thead th{color:var(--mut);font-weight:600;border-top:0;position:sticky;top:0;background:var(--card)}
.eside{height:calc(100% + 18px);overflow-y:auto;display:grid;gap:12px;align-content:start;margin:0 -16px;padding:0 16px 28px}.efl{position:relative;height:244px}.efl svg{position:absolute;inset:0;height:100%}
.efl path{fill:none;vector-effect:non-scaling-stroke;stroke:var(--line);stroke-width:2}.efl .ln.net,.efl .mv.net{stroke:var(--e-net)}.efl .ln.sol,.efl .mv.sol{stroke:var(--e-sol)}.efl .ln.bat,.efl .mv.bat{stroke:var(--e-bat)}.efl .ln:not([class="ln"]){opacity:.35}.efl .mv{stroke-width:4;stroke-linecap:round;stroke-dasharray:.1 14;animation:eflow 1.1s linear infinite}@keyframes eflow{to{stroke-dashoffset:-14.1}}
.en{position:absolute;transform:translate(-50%,-24px);display:grid;justify-items:center;text-align:center;line-height:1.2;pointer-events:none}.en span{display:grid;place-items:center;width:48px;height:48px;border-radius:50%;background:var(--card);border:2px solid var(--ink);margin-bottom:2px}.en.net span{border-color:var(--e-net)}.en.sol span{border-color:var(--e-sol)}.en.bat span{border-color:var(--e-bat)}.en b,.en small{background:var(--card);padding:0 4px;border-radius:6px;white-space:nowrap}.en b{font-weight:650;font-variant-numeric:tabular-nums}.en small{color:var(--mut);font-size:12.5px}
.en.sol,.en.bat{grid-template-columns:auto auto;column-gap:4px;justify-items:start;text-align:left;transform:translate(-24px,-24px)}.en.sol span,.en.bat span{grid-row:1/3;margin:0}.en.sol b,.en.bat b{align-self:end}.en.sol small,.en.bat small{align-self:start}
.eus{list-style:none;margin:6px 0 0;padding:0}.eus button{display:grid;grid-template-columns:minmax(0,1fr) auto auto;gap:2px 10px;align-items:baseline;width:100%;padding:8px 0;text-align:left}.eus span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:600}.eus em{font-style:normal;color:var(--mut);font-size:14px}.eus b{font-weight:650;min-width:78px;text-align:right}.eus b,.eus em{font-variant-numeric:tabular-nums}.eus i{grid-column:1/-1;height:6px;border-radius:3px;background:linear-gradient(var(--acc),var(--acc)) 0/var(--w) 100% no-repeat,var(--line)}
.erest{display:flex;justify-content:space-between;margin:8px 0 0;padding-top:10px;border-top:1px solid var(--line);color:var(--mut)}.erest b{color:var(--ink);font-weight:650}.phone .energy{gap:14px}.phone .ets{grid-template-columns:1fr 1fr}.phone .enav{width:100%;justify-content:space-between}.phone .eseg{max-width:100%}.phone .ebar .eseg{width:100%}.phone .ebar .eseg button{flex:1;padding:0 6px}.phone .tabs button{font-size:12px}
@media(prefers-reduced-motion:reduce){.efl .mv{animation:none}}`;
