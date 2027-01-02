/* ============================================================================
 * Easy-Home-Panel - Solarprognose der naechsten Tage und Hinweis bei PV-Ueberschuss
 * Gerechnet wird in Home Assistant (surplus.py), hier stehen nur Anzeige und
 * Einstellungen (Energie > Ueberschuss). Geschaltet wird nichts.
 * Tasten "su...", gespeichert unter "surplus".
 * ========================================================================== */
import { tr, LOC } from "./texte.js?v=0.62.1";
const list = (l) => (l.length < 2 ? l.join("") : tr("{0} oder {1}", l.slice(0, -1).join(", "), l.at(-1)));

// Name eines Tages: Heute, Morgen, danach der Wochentag. iso = 2026-12-31
export function dayName(iso, now = new Date()) {
  const [y, m, d] = iso.split("-").map(Number), day = new Date(y, m - 1, d), n = Math.round((day - new Date(now.getFullYear(), now.getMonth(), now.getDate())) / 864e5);
  return n === 0 ? tr("Heute") : n === 1 ? tr("Morgen") : day.toLocaleDateString(LOC, { weekday: "short" }).replace(".", "");
}

export function makeSolar(H) {
  const { esc, ico, num } = H;
  const rule = (a) => a._cfg.surplus || {}, live = (a) => a._cfg.surplus_state || {};
  const kwh = (n) => (n == null ? tr("unbekannt") : tr("{0} kWh", num(n, 1))), watt = (n) => `${num(n, 0)}\u00a0W`;
  const on = (a) => !!live(a).on;

  /* ---- Energieuebersicht und Energie-Ansicht ---- */
  // Prognose je Tag als Balken. Die gestrichelte Linie ist der durchschnittliche Tagesverbrauch
  function days(a) {
    const s = live(a), l = s.days || []; if (l.length < 2) return "";
    const top = Math.max(...l.map(([, v]) => v), (s.need || 0) * 1.06, .1), need = s.need;
    return `<section class="ecard sud" data-key="sudays"><h3>${tr("Solarprognose")}</h3><div class="sup" role="img" aria-label="${esc(l.map(([d, v]) => tr("{0} {1} Kilowattstunden", dayName(d), num(v, 1))).join(", "))}">
      <div class="subar">${need ? `<hr style="bottom:${(need / top * 100).toFixed(1)}%">` : ""}${l.map(([, v]) => `<span><i class="${need && v >= need ? "full" : ""}" style="height:${Math.max(2, v / top * 100).toFixed(1)}%"></i></span>`).join("")}</div>
      <div class="sul">${l.map(([d, v]) => `<span><b>${num(v, v >= 10 ? 0 : 1)}</b><small>${esc(dayName(d))}</small></span>`).join("")}</div></div>
      <p class="hint">${tr("Angaben in kWh.")}${s.left != null ? tr(" Heute kommen noch {0}.", kwh(s.left)) : ""}${need ? tr(" Linie: dein Tagesverbrauch, {0}.", kwh(need)) : ""}</p></section>`;
  }
  const banner = (a) => (on(a) ? `<div class="suon" data-key="suon" role="status">${ico("mdi:weather-sunny")}<span><b>${tr("Solarstrom übrig")}</b><small>${esc(live(a).names?.length ? tr("Guter Zeitpunkt für {0}", list(live(a).names)) : tr("Guter Zeitpunkt für große Verbraucher"))}</small></span></div>` : "");

  /* ---- Einstellungen > Energie > Ueberschuss ---- */
  const save = (a, part) => a._save({ surplus: { ...rule(a), ...part } });
  function page(a, { grp, text, toggle }) {
    const r = rule(a), s = live(a), src = H.found(a), intro = tr("Meldet, wenn mehr Solarstrom da ist, als du brauchst. Geschaltet wird dabei nichts.");
    if (!("on" in r)) return [tr("Überschuss"), intro, grp("", "", tr("Verfügbar nach dem Neustart von Home Assistant."))];
    if (!s.days?.length) return [tr("Überschuss"), intro, grp("", "", tr("Im Energie-Dashboard von Home Assistant ist noch keine Solarprognose eingerichtet, oder sie ist gerade nicht verfügbar."))];
    const S = a._hass.states, phones = [...new Set([...Object.keys(a._cfg.smoke_state?.phones || {}), ...r.phones])], names = a._cfg.smoke_state?.phones || {};
    const known = (src?.devices || []).filter((d) => d.rate).map((d) => [d.rate, d.name || S[d.rate]?.attributes.friendly_name || d.rate]), devices = [...known, ...r.devices.filter((e) => !known.some(([k]) => k === e)).map((e) => [e, S[e]?.attributes.friendly_name || e])].sort((x, y) => x[1].localeCompare(y[1], LOC));
    const num2 = (k, t, sub, step, lo, hi, unit) => { const v = r[k], d = `data-id="${k}" data-lo="${lo}" data-hi="${hi}"`, b = (n, icon, w) => `<button class="rb" data-act="sustep" ${d} data-v="${n}" aria-label="${esc(t)} ${w}"${(n < 0 ? v <= lo : v >= hi) ? " disabled" : ""}>${ico(icon)}</button>`;
      return `<div class="sr" data-key="su-${k}">${text(t, sub)}${b(-step, "mdi:minus", tr("kleiner"))}<label class="mtr"><input type="number" inputmode="numeric" step="1" min="${lo}" max="${hi}" value="${v}" id="su-${k}" data-act="sunum" ${d} aria-label="${esc(t)}"/>${unit}</label>${b(step, "mdi:plus", tr("größer"))}</div>`; };
    const c = s.checks || {}, row = (ok, t, sub) => (ok == null ? "" : `<div class="sr" data-key="sc-${esc(t)}"><span class="ic${ok ? " suok" : ""}">${ico(ok ? "mdi:check" : "mdi:close")}</span>${text(t, sub)}</div>`);
    const pick = (k, v) => `data-act="suset" data-k="${k}" data-id="${esc(v)}"`;
    return [tr("Überschuss"), intro,
      grp("", toggle(tr("Hinweis bei Überschuss"), tr("Erscheint in der Kopfzeile und in der Energie-Ansicht"), r.on, 'data-act="suset" data-k="on"')) +
      (r.on && s.checks ? grp(s.on ? tr("Gerade ist Solarstrom übrig") : s.soon ? tr("Alle Bedingungen erfüllt, der Hinweis kommt in wenigen Minuten") : tr("Gerade kein Überschuss"),
        row(c.soc, tr("Speicher"), s.soc == null ? tr("Ladestand derzeit nicht verfügbar") : tr("{0} %, nötig sind {1} %", s.soc, r.soc)) + row(c.power, tr("Sonne in dieser Stunde"), tr("{0} erwartet, nötig sind {1}", watt(s.power), watt(r.power))) +
        row(c.left, tr("Sonne bis heute Abend"), s.want == null ? tr("Noch kein Tagesverbrauch bekannt") : tr("{0} erwartet, nötig sind {1}", kwh(s.left), kwh(s.want))) + row(r.devices.length ? c.free : null, tr("Große Verbraucher"), s.running?.length ? tr("Läuft oder war gerade erst fertig: {0}", s.running.join(", ")) : tr("Keiner läuft")), tr("Der Hinweis erscheint, wenn alle Bedingungen fünf Minuten lang erfüllt sind.")) : "") +
      grp(tr("Bedingungen"), num2("soc", tr("Mindestladestand des Speichers"), tr("Darunter soll die Sonne zuerst den Speicher laden"), 5, 10, 100, "%") + num2("power", tr("Mindestleistung der Sonne"), tr("Prognose für die laufende Stunde"), 100, 100, 10000, "W") + num2("share", tr("Mindestertrag bis zum Abend"), tr("Anteil an deinem Tagesverbrauch"), 10, 0, 200, "%"),
        tr("Easy-Home-Panel rechnet mit der Prognose. Ist der Speicher voll, drosselt die Anlage, und die gemessene Leistung wäre zu niedrig.")) +
      grp(tr("Große Verbraucher"), devices.map(([e, n]) => toggle(n, "", r.devices.includes(e), pick("devices", e))).join(""), devices.length ? tr("Der Hinweis schlägt diese Geräte vor. Läuft eines davon, pausiert er bis 30 Minuten nach dem Ende.") : tr("Im Energie-Dashboard gibt es kein Gerät mit Leistungsmessung.")) +
      grp(tr("Meldung aufs Handy"), phones.map((p) => toggle(names[p] || p, names[p] ? "" : tr("Zurzeit nicht vorhanden"), r.phones.includes(p), pick("phones", p))).join(""), phones.length ? tr("Höchstens eine normale Mitteilung am Tag.") : tr("Kein Handy mit der App von Home Assistant gefunden."))];
  }
  const value = (a) => (!rule(a).on ? tr("Aus") : on(a) ? tr("Gerade übrig") : tr("Ein"));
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
