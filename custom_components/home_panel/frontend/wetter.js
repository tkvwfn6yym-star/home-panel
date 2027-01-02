/* ============================================================================
 * Easy-Home-Panel - Wetter-Popup: jetzt, naechste 24 Stunden, naechste Tage
 * Die Tageswerte abonniert das Panel ohnehin (fuer den Bildschirmschoner), die
 * Stundenwerte nur, solange das Popup offen ist. Liefert die Wetterquelle eine
 * der Vorhersagen nicht, fehlt nur dieser Abschnitt.
 * a = Panel, H = Hilfen aus home-panel.js
 * ========================================================================== */
import { tr, LOC } from "./texte.js?v=0.62.1";
const HOUR = 36e5, DAY = 864e5;

// Mondphase 0..1 (0 = Neumond, 0.5 = Vollmond), gerechnet ab einem bekannten Neumond
export const moonPhase = (t) => { const p = ((t - Date.UTC(2000, 0, 6, 18, 14)) / DAY / 29.530588853) % 1; return p < 0 ? p + 1 : p; };
function moon(t) {
  const p = moonPhase(t), r = 30, q = p > .5 ? 1 - p : p, rx = Math.abs(Math.cos(2 * Math.PI * q)) * r;
  return `<g transform="translate(330 58)"><circle r="${r}" fill="#fff" opacity=".1"/><path transform="scale(${p > .5 ? -1 : 1} 1)" d="M0 ${-r}A${r} ${r} 0 0 1 0 ${r}A${rx.toFixed(1)} ${r} 0 0 ${q < .25 ? 0 : 1} 0 ${-r}z" fill="#f3ead0" style="filter:drop-shadow(0 0 9px #f3ead088)"/></g>`;
}
const noise = (i) => { const x = Math.sin(i * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };      // immer gleiche "Zufalls"-Lage
const cloud = (x, y, s, o) => `<path transform="translate(${x} ${y}) scale(${s})" opacity="${o}" fill="#fff" d="M20 60a22 22 0 0 1 4-43 34 34 0 0 1 64-6 25 25 0 0 1 14 49z"/>`;

export function makeWeather(H) {
  const { esc, ico, num, WEATHER, HM } = H;
  const icon = (c, night) => night && c === "partlycloudy" ? "mdi:weather-night-partly-cloudy" : night && c === "sunny" ? "mdi:weather-night" : (WEATHER[c] || WEATHER.cloudy)[0];

  function open(a) {
    a._wx = true; a._hourly = null; a._back0 = a.shadowRoot.activeElement;
    const id = a._weatherId(), s = a._hass.states[id];
    if (s && s.attributes.supported_features & 2) {
      a._wxOff = a._hass.connection.subscribeMessage((m) => { a._hourly = m.forecast || []; a._queue(); }, { type: "weather/subscribe_forecast", entity_id: id, forecast_type: "hourly" });
      a._wxOff.catch(() => { a._hourly = []; a._queue(); });
    }
    a._queue(); requestAnimationFrame(() => requestAnimationFrame(() => a.shadowRoot.querySelector(".pop.on [data-act=wxclose]")?.focus()));
  }
  function close(a) {
    if (!a._wx) return;
    a._wx = false; a._wxOff?.then((u) => u()).catch(() => {}); a._wxOff = null; a._back0?.focus?.(); a._queue();
  }

  // Nacht zu einer beliebigen Stunde: aus den naechsten Sonnenzeiten (Uhrzeit aendert sich kaum von Tag zu Tag)
  function nightAt(a, t) {
    const s = a._hass.states["sun.sun"]?.attributes; if (!s?.next_rising) return false;
    const m = (d) => { const x = new Date(d); return x.getHours() * 60 + x.getMinutes(); }, x = m(t), up = m(s.next_rising), down = m(s.next_setting);
    return x < up || x >= down;
  }

  /* ---- Himmel passend zu Wetter und Tageszeit ---- */
  function sky(state, night) {
    const rain = /rain|pouring|lightning|hail/.test(state), snow = /snow/.test(state), grey = rain || snow || /^(cloudy|fog|windy|windy-variant|exceptional)$/.test(state);
    const col = night ? (grey ? ["#141a2b", "#333b52"] : ["#0e1033", "#2c2c58"]) : grey ? ["#4b5a68", "#74838f"] : ["#1f62a6", "#4a8cc4"];
    let s = "";
    if (night && !rain && !snow) for (let i = 0; i < (grey ? 9 : 34); i++) s += `<circle cx="${(noise(i) * 400).toFixed(0)}" cy="${(noise(i + 50) * 130).toFixed(0)}" r="${(.6 + noise(i + 99) * .7).toFixed(1)}" fill="#fff" opacity="${(.35 + noise(i + 7) * .5).toFixed(2)}"/>`;
    if (!grey) s += night ? moon(Date.now()) : `<circle cx="330" cy="58" r="52" fill="#ffe08a" opacity=".22"/><circle cx="330" cy="58" r="30" fill="#ffd45c"/>`;
    if (state === "partlycloudy") s += cloud(262, 50, .8, night ? .3 : .85);
    if (grey) s += cloud(238, 14, 1.15, night ? .22 : .5) + cloud(300, 44, .85, night ? .3 : .7);
    if (rain) for (let i = 0; i < 26; i++) { const x = 190 + noise(i) * 210, y = 80 + noise(i + 31) * 120; s += `<path d="M${x.toFixed(0)} ${y.toFixed(0)}l-4 13" stroke="#cfe4f7" stroke-width="1.6" stroke-linecap="round" opacity=".55"/>`; }
    if (snow) for (let i = 0; i < 30; i++) s += `<circle cx="${(180 + noise(i) * 220).toFixed(0)}" cy="${(76 + noise(i + 31) * 120).toFixed(0)}" r="${(1.2 + noise(i + 5) * 1.6).toFixed(1)}" fill="#fff" opacity=".8"/>`;
    if (/lightning/.test(state)) s += `<path d="M318 78l-14 26h11l-8 24 24-32h-12l9-18z" fill="#ffd45c"/>`;
    return `<div class="sky" style="background:linear-gradient(${col[0]},${col[1]})"><svg viewBox="0 0 400 200" preserveAspectRatio="xMaxYMin slice" aria-hidden="true">${s}</svg></div>`;
  }

  /* ---- Temperaturkurve der naechsten 24 Stunden ---- */
  function hours(a, w) {
    const now = Date.now(), list = (a._hourly || []).map((h) => ({ ...h, at: +new Date(h.datetime) })).filter((h) => h.at > now && h.at <= now + DAY && h.temperature != null);
    if (list.length < 3) return a._hourly === null && w.attributes.supported_features & 2 ? `<section class="wc"><h3>${tr("Nächste 24 Stunden")}</h3><p class="hint">${tr("Wird geladen")}</p></section>` : "";
    const P = [{ at: now, temperature: w.attributes.temperature ?? list[0].temperature }, ...list], T = P.map((p) => p.temperature), lo = Math.min(...T), span = Math.max(Math.max(...T) - lo, 4);
    const X = (t) => (t - now) / DAY * 1000, Y = (v) => 96 - (v - lo) / span * 78, q = P.map((p) => [X(p.at), Y(p.temperature)]);
    let d = `M${q[0][0].toFixed(1)} ${q[0][1].toFixed(1)}`;                       // weiche Kurve durch alle Punkte
    for (let i = 0; i < q.length - 1; i++) { const [p0, p1, p2, p3] = [q[i - 1] || q[i], q[i], q[i + 1], q[i + 2] || q[i + 1]]; d += `C${(p1[0] + (p2[0] - p0[0]) / 6).toFixed(1)} ${(p1[1] + (p2[1] - p0[1]) / 6).toFixed(1)} ${(p2[0] - (p3[0] - p1[0]) / 6).toFixed(1)} ${(p2[1] - (p3[1] - p1[1]) / 6).toFixed(1)} ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`; }
    const end = q[q.length - 1][0].toFixed(1), unit = w.attributes.precipitation_unit || "mm";
    const marks = [3, 6, 9, 12, 15, 18, 21].map((n) => { const t = now + n * HOUR, h = list.reduce((x, y) => Math.abs(y.at - t) < Math.abs(x.at - t) ? y : x); return Math.abs(h.at - t) > 1.6 * HOUR ? null : { ...h, rain: list.filter((y) => Math.abs(y.at - h.at) <= 1.1 * HOUR).reduce((s, y) => s + (y.precipitation || 0), 0) }; }).filter((h, i, l) => h && l.findIndex((x) => x?.at === h.at) === i);
    const wet = marks.some((h) => h.rain >= .1);
    return `<section class="wc"><h3>${tr("Nächste 24 Stunden")}</h3><div class="curve"><svg viewBox="0 0 1000 130" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="wxg" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="var(--acc)" stop-opacity=".42"/><stop offset="1" stop-color="var(--acc)" stop-opacity="0"/></linearGradient></defs><path d="${d}L${end} 130L0 130z" fill="url(#wxg)"/><path d="${d}" fill="none" stroke="var(--acc)" stroke-width="3.5" stroke-linecap="round" vector-effect="non-scaling-stroke"/></svg><i style="top:${(q[0][1] / 1.3).toFixed(1)}%"></i></div>
      <ol class="hrs">${marks.map((h) => `<li style="left:${(X(h.at) / 10).toFixed(1)}%"><b>${num(h.temperature, 0)}°</b>${ico(icon(h.condition, nightAt(a, h.at)))}${wet ? `<em title="${tr("Niederschlag")}">${h.rain >= .1 ? `${num(h.rain)}<u> ${esc(unit)}</u>` : "&nbsp;"}</em>` : ""}<span>${HM(new Date(h.at))}</span></li>`).join("")}</ol></section>`.replace('class="hrs"', `class="hrs${wet ? " wet" : ""}"`);
  }

  /* ---- Tage mit Temperaturbalken ---- */
  function days(a, w) {
    const today = new Date().setHours(0, 0, 0, 0), list = (a._daily || []).map((x) => ({ ...x, day: new Date(x.datetime).setHours(0, 0, 0, 0) })).filter((x) => x.day >= today && x.temperature != null).slice(0, 7);
    if (list.length < 2) return "";
    const lows = list.map((x) => x.templow ?? x.temperature), lo = Math.min(...lows), hi = Math.max(...list.map((x) => x.temperature)), span = Math.max(hi - lo, 1), unit = w.attributes.precipitation_unit || "mm";
    return `<section class="wc"><h3>${tr("Nächste {0} Tage", list.length)}</h3><ol class="dys">${list.map((x, i) => {
      const l = lows[i], from = (l - lo) / span * 100, to = (x.temperature - lo) / span * 100, date = new Date(x.day), wide = Math.max(to - from, 3);
      return `<li><b>${x.day === today ? tr("Heute") : date.toLocaleDateString(LOC, { weekday: "short" }).replace(".", "")}</b><span class="wi">${ico(icon(x.condition))}<em>${x.precipitation >= .5 ? `${num(x.precipitation, 0)} ${esc(unit)}` : ""}</em></span><span class="lo">${x.templow != null ? `${num(l, 0)}°` : ""}</span>
        <span class="wxb" aria-hidden="true"><i style="left:${Math.min(from, 97).toFixed(1)}%;width:${wide.toFixed(1)}%"></i></span><b class="hi">${num(x.temperature, 0)}°</b></li>`; }).join("")}</ol></section>`;
  }

  function view(a) {
    const w = a._wx && a._hass.states[a._weatherId()]; if (!w) return `<div class="pop"></div>`;
    const A = w.attributes, sun = a._hass.states["sun.sun"], night = sun ? sun.state === "below_horizon" : false, d = (a._daily || []).find((x) => new Date(x.datetime).toDateString() === new Date().toDateString());
    const rise = sun && new Date(sun.attributes.next_rising), set = sun && new Date(sun.attributes.next_setting), up = sun && rise < set;
    const dirs = [tr("Norden"), tr("Nordosten"), tr("Osten"), tr("Südosten"), tr("Süden"), tr("Südwesten"), tr("Westen"), tr("Nordwesten")], wb = typeof A.wind_bearing === "number" ? tr(" aus {0}", dirs[Math.round(A.wind_bearing / 45) % 8]) : "";
    const stat = (i, v, t) => `<div>${ico(i)}<b>${esc(v)}</b><small>${esc(t)}</small></div>`, stats = [];
    if (A.humidity != null) stats.push(stat("mdi:water-percent", `${num(A.humidity, 0)} %`, tr("Luftfeuchte")));
    if (A.wind_speed != null) stats.push(stat("mdi:weather-windy", `${num(A.wind_speed, 0)} ${A.wind_speed_unit || ""}`, tr("Wind{0}", wb)));
    if (sun?.attributes.next_rising) stats.push(stat(up ? "mdi:weather-sunset-up" : "mdi:weather-sunset-down", HM(up ? rise : set), up ? tr("Sonnenaufgang") : tr("Sonnenuntergang")));
    return `<div class="pop on"><div class="pbox" role="dialog" aria-modal="true" aria-label="${tr("Wetter")}"><header><h2>${tr("Wetter")}</h2><button class="rb" data-act="wxclose" aria-label="${tr("Schließen")}">${ico("mdi:close")}</button></header>
      <section class="wxn">${sky(w.state, night)}<div class="wxt">${A.temperature != null ? `${num(A.temperature, 0)}°` : ""}</div><b>${esc((WEATHER[w.state] || ["", tr("Zurzeit keine Wetterdaten")])[1])}</b>${d ? `<p>${ico("mdi:arrow-up")}${num(d.temperature, 0)}°${d.templow != null ? `${ico("mdi:arrow-down")}${num(d.templow, 0)}°` : ""}</p>` : ""}${stats.length ? `<div class="sts">${stats.join("")}</div>` : ""}</section>
      ${hours(a, w)}${days(a, w)}${A.attribution ? `<p class="hint">${esc(A.attribution)}</p>` : ""}</div></div>`;
  }
  function click(a, act) {
    if (act === "weather") { open(a); return true; }
    if (act === "wxclose") { close(a); return true; }
    return false;
  }
  return { view, click, close };
}

export const WEATHER_CSS = `
.pop{display:none;position:absolute;inset:0;z-index:4;background:#0008;padding:20px;overflow:hidden}.pop.on{display:grid;place-items:center}@supports (backdrop-filter:blur(1px)){.pop{background:#0006;backdrop-filter:blur(14px)}}
.pbox{width:min(620px,100%);max-height:100%;overflow-y:auto;background:var(--bg);border-radius:32px;padding:22px 26px 24px;box-shadow:0 24px 70px #0007}.pbox header{display:flex;align-items:center;justify-content:space-between;margin-bottom:14px}.pbox h2{font-size:26px;letter-spacing:-.02em}.pbox .rb{background:var(--card)}
.wxn{position:relative;isolation:isolate;overflow:hidden;border-radius:24px;color:#fff;padding:20px 18px 14px 24px}.sky{position:absolute;inset:0;z-index:-1}.sky svg{position:absolute;inset:0;width:100%;height:100%}.wxn .wxt{font-size:68px;font-weight:720;line-height:1;letter-spacing:-.04em;text-shadow:0 2px 12px #0005}.wxn>b{display:block;font-size:21px;font-weight:600;margin-top:8px;text-shadow:0 1px 6px #0006}.wxn>p{display:flex;align-items:center;gap:2px;margin:4px 0 0;font-size:17px;text-shadow:0 1px 6px #0006}.wxn>p ha-icon{width:18px;height:18px;--ha-icon-size:18px;--mdc-icon-size:18px}.wxn>p ha-icon+ha-icon,.wxn>p ha-icon:nth-of-type(2){margin-left:8px}
.sts{display:grid;grid-auto-flow:column;grid-auto-columns:1fr;margin:14px -6px 0 -12px;padding:12px 6px;border-radius:20px;background:#0a0f2a66;text-align:center}.sts ha-icon{display:block;margin:0 auto 4px;width:20px;height:20px;--ha-icon-size:20px;--mdc-icon-size:20px;opacity:.9}.sts b{display:block;font-size:17px}.sts small{display:block;color:#ffffffd9;font-size:13.5px;line-height:1.25;hyphens:auto}
.wc{background:var(--card);border-radius:24px;padding:16px 20px;margin-top:14px;box-shadow:var(--sh)}.wc h3{font-size:15px;color:var(--mut);margin:0 0 10px}.curve{position:relative;height:96px;margin:0 12px}.curve svg{width:100%;height:100%;overflow:visible}.curve i{position:absolute;left:0;width:18px;height:18px;margin:-9px;border-radius:50%;background:#fff;border:4px solid var(--acc)}
.hrs{position:relative;height:74px;margin:6px 12px 0;padding:0;list-style:none}.hrs.wet{height:92px}.hrs li{position:absolute;transform:translateX(-50%);display:grid;justify-items:center;gap:3px;font-size:14px}.hrs b{font-size:16px}.hrs span{color:var(--mut)}.hrs em,.dys em{font-style:normal;font-size:12.5px;color:var(--rain);white-space:nowrap}.hrs ha-icon{width:24px;height:24px}
.dys{margin:0;padding:0;list-style:none}.dys li{display:grid;grid-template-columns:54px 84px 38px minmax(40px,1fr) 38px;align-items:center;gap:8px;min-height:44px;border-top:1px solid var(--line)}.dys li:first-child{border:0}.dys .wi{display:flex;align-items:center;gap:6px}.dys .lo{color:var(--mut);text-align:end}.dys .hi{text-align:end}.wxb{position:relative;height:7px;border-radius:4px;background:var(--bg2)}.wxb i{position:absolute;height:100%;border-radius:4px;background:linear-gradient(90deg,#6fb1ec,#f1c14d,#ee9a3f)}.pbox>.hint{margin:12px 6px 0;font-size:13px}
.phone .pop{padding:calc(8px + var(--st)) 8px calc(8px + env(safe-area-inset-bottom))}.phone .pbox{padding:16px 14px 18px;border-radius:28px}.phone .wc{padding:14px}.phone .hrs li{font-size:12.5px}.phone .hrs span{font-size:11.5px;letter-spacing:-.02em}.hrs u{text-decoration:none}.phone .hrs u{display:none}.phone .hrs em{font-size:12px}.phone .dys li{grid-template-columns:50px 78px 32px minmax(30px,1fr) 34px;gap:6px}
`;
