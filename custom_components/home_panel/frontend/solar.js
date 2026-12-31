/* ============================================================================
 * Home-Panel - Solarprognose der naechsten Tage und Hinweis bei PV-Ueberschuss
 * Gerechnet wird in Home Assistant (surplus.py), hier stehen nur Anzeige und
 * Einstellungen (Energie > Ueberschuss). Geschaltet wird nichts.
 * Tasten "su...", gespeichert unter "surplus".
 * ========================================================================== */
const list = (l) => (l.length < 2 ? l.join("") : `${l.slice(0, -1).join(", ")} oder ${l.at(-1)}`);

// Name eines Tages: Heute, Morgen, danach der Wochentag. iso = 2026-12-31
export function dayName(iso, now = new Date()) {
  const [y, m, d] = iso.split("-").map(Number), day = new Date(y, m - 1, d), n = Math.round((day - new Date(now.getFullYear(), now.getMonth(), now.getDate())) / 864e5);
  return n === 0 ? "Heute" : n === 1 ? "Morgen" : day.toLocaleDateString("de-DE", { weekday: "short" }).replace(".", "");
}

export function makeSolar(H) {
  const { esc, ico, num } = H;
  const rule = (a) => a._cfg.surplus || {}, live = (a) => a._cfg.surplus_state || {};
  const kwh = (n) => (n == null ? "unbekannt" : `${num(n, 1)}\u00a0kWh`), watt = (n) => `${num(n, 0)}\u00a0W`;
  const on = (a) => !!live(a).on;

  /* ---- Energieuebersicht und Energie-Ansicht ---- */
  // Prognose je Tag als Balken. Die gestrichelte Linie ist der durchschnittliche Tagesverbrauch
  function days(a) {
    const s = live(a), l = s.days || []; if (l.length < 2) return "";
    const top = Math.max(...l.map(([, v]) => v), (s.need || 0) * 1.06, .1), need = s.need;
    return `<section class="ecard sud" data-key="sudays"><h3>Solarprognose</h3><div class="sup" role="img" aria-label="${esc(l.map(([d, v]) => `${dayName(d)} ${num(v, 1)} Kilowattstunden`).join(", "))}">
      <div class="subar">${need ? `<hr style="bottom:${(need / top * 100).toFixed(1)}%">` : ""}${l.map(([, v]) => `<span><i class="${need && v >= need ? "full" : ""}" style="height:${Math.max(2, v / top * 100).toFixed(1)}%"></i></span>`).join("")}</div>
      <div class="sul">${l.map(([d, v]) => `<span><b>${num(v, v >= 10 ? 0 : 1)}</b><small>${esc(dayName(d))}</small></span>`).join("")}</div></div>
      <p class="hint">Angaben in kWh.${s.left != null ? ` Heute kommen noch ${kwh(s.left)}.` : ""}${need ? ` Linie: dein Tagesverbrauch, ${kwh(need)}.` : ""}</p></section>`;
  }
  const banner = (a) => (on(a) ? `<div class="suon" data-key="suon" role="status">${ico("mdi:weather-sunny")}<span><b>Solarstrom übrig</b><small>${esc(live(a).names?.length ? `Guter Zeitpunkt für ${list(live(a).names)}` : "Guter Zeitpunkt für große Verbraucher")}</small></span></div>` : "");

  /* ---- Einstellungen > Energie > Ueberschuss ---- */
  const save = (a, part) => a._save({ surplus: { ...rule(a), ...part } });
  function page(a, { grp, text, toggle }) {
    const r = rule(a), s = live(a), src = H.found(a), intro = "Ein Hinweis, wenn Solarstrom übrig ist. Home-Panel schaltet dabei nichts.";
    if (!("on" in r)) return ["Überschuss", intro, grp("", "", "Verfügbar nach dem Neustart von Home Assistant.")];
    if (!s.days?.length) return ["Überschuss", intro, grp("", "", "Im Energie-Dashboard von Home Assistant ist noch keine Solarprognose eingerichtet, oder sie ist gerade nicht verfügbar.")];
    const S = a._hass.states, phones = [...new Set([...Object.keys(a._cfg.smoke_state?.phones || {}), ...r.phones])], names = a._cfg.smoke_state?.phones || {};
    const known = (src?.devices || []).filter((d) => d.rate).map((d) => [d.rate, d.name || S[d.rate]?.attributes.friendly_name || d.rate]), devices = [...known, ...r.devices.filter((e) => !known.some(([k]) => k === e)).map((e) => [e, S[e]?.attributes.friendly_name || e])].sort((x, y) => x[1].localeCompare(y[1], "de"));
    const num2 = (k, t, sub, step, lo, hi, unit) => { const v = r[k], d = `data-id="${k}" data-lo="${lo}" data-hi="${hi}"`, b = (n, icon, w) => `<button class="rb" data-act="sustep" ${d} data-v="${n}" aria-label="${esc(t)} ${w}"${(n < 0 ? v <= lo : v >= hi) ? " disabled" : ""}>${ico(icon)}</button>`;
      return `<div class="sr" data-key="su-${k}">${text(t, sub)}${b(-step, "mdi:minus", "kleiner")}<label class="mtr"><input type="number" inputmode="numeric" step="1" min="${lo}" max="${hi}" value="${v}" id="su-${k}" data-act="sunum" ${d} aria-label="${esc(t)}"/>${unit}</label>${b(step, "mdi:plus", "größer")}</div>`; };
    const c = s.checks || {}, row = (ok, t, sub) => (ok == null ? "" : `<div class="sr" data-key="sc-${esc(t)}"><span class="ic${ok ? " suok" : ""}">${ico(ok ? "mdi:check" : "mdi:close")}</span>${text(t, sub)}</div>`);
    const pick = (k, v) => `data-act="suset" data-k="${k}" data-id="${esc(v)}"`;
    return ["Überschuss", intro,
      grp("", toggle("Hinweis bei Überschuss", "In der Kopfzeile, der Energieübersicht und der Energie-Ansicht", r.on, 'data-act="suset" data-k="on"')) +
      (r.on && s.checks ? grp(s.on ? "Gerade ist Solarstrom übrig" : s.soon ? "Alles erfüllt, Hinweis kommt in wenigen Minuten" : "Gerade kein Überschuss",
        row(c.soc, "Speicher", s.soc == null ? "Ladestand zurzeit nicht verfügbar" : `${s.soc}\u00a0%, nötig sind ${r.soc}\u00a0%`) + row(c.power, "Sonne in dieser Stunde", `${watt(s.power)} erwartet, nötig sind ${watt(r.power)}`) +
        row(c.left, "Sonne bis heute Abend", s.want == null ? "Noch kein Tagesverbrauch bekannt" : `${kwh(s.left)} erwartet, nötig sind ${kwh(s.want)}`) + row(r.devices.length ? c.free : null, "Große Verbraucher", s.running?.length ? `Läuft oder war gerade erst fertig: ${s.running.join(", ")}` : "Keiner läuft"), "Der Hinweis erscheint, wenn alles fünf Minuten lang erfüllt ist.") : "") +
      grp("Wann ist etwas übrig?", num2("soc", "Speicher mindestens", "Vorher lädt die Sonne besser den Speicher", 5, 10, 100, "%") + num2("power", "Sonne mindestens", "Prognose für die laufende Stunde", 100, 100, 10000, "W") + num2("share", "Restliche Sonne mindestens", "Anteil an deinem Tagesverbrauch", 10, 0, 200, "%"),
        "Gerechnet wird mit der Prognose. Bei vollem Speicher regelt die Anlage ab, die gemessene Leistung zeigt dann nicht, was möglich wäre.") +
      grp("Große Verbraucher", devices.map(([e, n]) => toggle(n, "", r.devices.includes(e), pick("devices", e))).join(""), devices.length ? "Diese Geräte nennt der Hinweis. Läuft eines davon, gilt der Strom als verplant und der Hinweis verschwindet bis 30 Minuten nach dem Ende." : "Im Energie-Dashboard gibt es kein Gerät mit Leistungsmessung.") +
      grp("Meldung aufs Handy", phones.map((p) => toggle(names[p] || p, names[p] ? "" : "Zurzeit nicht vorhanden", r.phones.includes(p), pick("phones", p))).join(""), phones.length ? "Höchstens einmal am Tag, als normale Mitteilung." : "Kein Handy mit der App von Home Assistant gefunden.")];
  }
  const value = (a) => (!rule(a).on ? "Aus" : on(a) ? "Gerade übrig" : "Ein");
  const put = (a, d, v) => { const n = Math.round(v); if (!(n >= Number(d.lo) && n <= Number(d.hi))) return a._queue(); save(a, { [d.id]: n }); };
  function click(a, act, d) {
    if (act === "sustep") { put(a, d, Number(rule(a)[d.id]) + Number(d.v)); return true; }
    if (act === "suset") { const v = rule(a)[d.k]; save(a, { [d.k]: Array.isArray(v) ? (v.includes(d.id) ? v.filter((x) => x !== d.id) : [...v, d.id]) : !v }); return true; }
    return false;
  }
  const change = (a, act, d, v) => act === "sunum" && (put(a, d, v === "" ? NaN : Number(v)), true);
  return { on, days, banner, page, value, click, change };
}

export const SOLAR_CSS = `
.sup{margin-top:10px}.subar{position:relative;display:flex;height:84px;border-bottom:1px solid var(--line)}.subar span{flex:1;display:flex;align-items:flex-end;justify-content:center}.subar i{width:58%;max-width:34px;border-radius:5px 5px 0 0;background:var(--e-sol);opacity:.6}.subar i.full{opacity:1}
.subar hr{position:absolute;left:0;right:0;margin:0;border:0;border-top:2px dashed var(--ink);opacity:.55;z-index:1}.sul{display:flex;margin-top:5px}.sul span{flex:1;text-align:center;min-width:0}.sul b{display:block;font-size:15px;font-weight:650;font-variant-numeric:tabular-nums}.sul small{color:var(--mut);font-size:12px;letter-spacing:-.03em}.sud .hint{margin:8px 0 0;font-size:13px}
.suon{display:flex;align-items:center;gap:12px;background:var(--acc);color:var(--card);border-radius:20px;padding:12px 16px;flex:none}.suon b,.suon small{display:block}.suon small{font-size:14px;color:inherit}.pvb .suon{margin-bottom:12px}.pvb .sud{margin-top:12px}.pvc .suc{background:var(--acc);color:var(--card);border-radius:14px;padding:3px 10px}.pvc .suc ha-icon{color:inherit}.ic.suok{background:var(--acc);color:var(--card)}
`;
