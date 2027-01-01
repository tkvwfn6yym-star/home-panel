/* ============================================================================
 * Home-Panel - Ansicht einer Person: Ort, Karte, Akku und Verbindung
 * Die Angaben stammen von den Geraeten, die in Home Assistant der Person
 * zugeordnet sind (Home-Assistant-App). Fehlt ein Wert, steht das dabei.
 * Karte: Kacheln von OpenStreetMap ueber den Server von Home Assistant
 * ("map_tiles", ab 2026.12). Aeltere Versionen zeigen die Ansicht ohne Karte.
 * a = Panel, H = Hilfen aus home-panel.js
 * ========================================================================== */
import { tr } from "./texte.js?v=0.54.0";
const EMPTY = ["unknown", "unavailable", "none", "", "--", "not connected"];
const FIND = {                       // Ende der Entity-ID -> Angabe
  level: /_battery_level$/, charge: /_battery_state$/, net: /_(connection|network)_type$/, wifi: /_(ssid|wi_?fi_connection)$/,
  address: /_geocoded_location$/, permission: /_location_permission$/,
};
const CHARGE = { charging: tr("lädt"), full: tr("voll"), "not charging": tr("lädt nicht"), not_charging: tr("lädt nicht"), discharging: tr("lädt nicht") };

export function makePerson(H) {
  const { esc, ico, num } = H;

  // Alle Angaben eines Ortungsgeraets einsammeln
  function deviceOf(a, tracker) {
    const h = a._hass, dev = h.entities?.[tracker]?.device_id, out = { tracker, ids: [tracker] };
    if (!dev) return out;
    for (const id in h.entities) {
      if (h.entities[id].device_id !== dev || !h.states[id]) continue;
      const s = h.states[id], key = Object.keys(FIND).find((k) => FIND[k].test(id)) || (s.attributes.device_class === "battery" && id.startsWith("sensor.") ? "level" : null);
      if (!key) continue;
      out.ids.push(id);
      if (!EMPTY.includes(String(s.state).toLowerCase())) out[key] ??= s.state;
    }
    return out;
  }
  function info(a, id) {
    const S = a._hass.states, p = S[id], list = (p.attributes.device_trackers || []).filter((t) => S[t]).map((t) => deviceOf(a, t));
    // Hauptgeraet: das den Ort liefert, sonst das mit den meisten Angaben
    const main = list.find((d) => d.tracker === p.attributes.source) || [...list].sort((x, y) => Object.keys(y).length - Object.keys(x).length)[0];
    return { main, list, ids: list.flatMap((d) => d.ids) };
  }
  const watch = (a, id) => a._hass.states[id] ? info(a, id).ids : [];

  function km(a, p) {                // Luftlinie bis zu Hause
    const z = a._hass.states["zone.home"]?.attributes, { latitude: y, longitude: x } = p.attributes;
    if (!z || y == null) return null;
    const r = Math.PI / 180, s = Math.sin((y - z.latitude) * r / 2) ** 2 + Math.cos(y * r) * Math.cos(z.latitude * r) * Math.sin((x - z.longitude) * r / 2) ** 2;
    return 12742 * Math.asin(Math.sqrt(s));
  }

  /* ---- Karte: Kacheln rund um den Ort, der Punkt liegt bei cx/cy (Anteil) ---- */
  async function token(a) {
    if (a._mapBusy || Date.now() - (a._mapAt || 0) < 12e5) return;      // Schluessel gilt mindestens 30 min
    a._mapBusy = true;
    try { a._mapKey = (await a._hass.callWS({ type: "map_tiles/access_token" })).token; } catch { a._mapKey = null; }
    a._mapAt = Date.now(); a._mapBusy = false; a._queue();
  }
  function map(a, lat, lon, zoom, w, h, cx, cy) {
    const n = 2 ** zoom, r = lat * Math.PI / 180, X = (lon + 180) / 360 * n, Y = (1 - Math.asinh(Math.tan(r)) / Math.PI) / 2 * n, T = 256;
    let s = "";
    for (let y = Math.floor(Y - h * cy / T); y <= Math.floor(Y + h * (1 - cy) / T); y++) for (let x = Math.floor(X - w * cx / T); x <= Math.floor(X + w * (1 - cx) / T); x++) {
      if (y < 0 || y >= n) continue;
      s += `<img alt="" draggable="false" data-key="t${zoom}-${x}-${y}" src="/api/map_tiles/raster/${zoom}/${((x % n) + n) % n}/${y}.png?token=${esc(a._mapKey)}" style="left:calc(${cx * 100}% + ${Math.round((x - X) * T)}px);top:calc(${cy * 100}% + ${Math.round((y - Y) * T)}px)">`;
    }
    return `<div class="map" aria-hidden="true">${s}</div>`;
  }

  function view(a, id) {
    const S = a._hass.states, p = S[id]; if (!p) return "";
    const name = p.attributes.friendly_name || id, e = esc(id), { main, list } = info(a, id), st = p.state;
    const mode = st === "home" ? "home" : ["unknown", "unavailable"].includes(st) ? "none" : "away";
    const { latitude: lat, longitude: lon } = p.attributes, place = mode === "none" ? tr("Ort unbekannt") : mode === "home" ? tr("Zuhause") : st === "not_home" ? tr("Abwesend") : st;
    const since = mode === "none" ? "" : a._since(p.last_changed), far = mode === "away" ? km(a, p) : null;
    if (lat != null) token(a);
    const hasMap = lat != null && a._mapKey, big = hasMap && a._bigMap, zoom = a._zoom || 15, W = a._phone ? Math.min(a._w || 390, 700) : 340;
    const pic = p.attributes.entity_picture, face = `<span class="face ${mode}">${pic ? `<img src="${esc(pic)}" alt="">` : ico("mdi:account")}</span>`;
    const badge = `<span class="badge ${mode}">${mode === "home" ? tr("Zuhause") : mode === "away" ? tr("Unterwegs") : tr("Kein Standort")}</span>`;
    const pin = `<i class="pin ${mode}" style="left:${big ? 50 : 82}%;top:50%"></i>`, osm = `<small class="osm">${tr("© OpenStreetMap")}</small>`;
    const hero = big
      ? `<div class="ph big" data-key="ph-big">${map(a, lat, lon, zoom, W, 440, .5, .5)}${pin}${osm}<div class="zoom"><button class="rb" data-act="mapzoom" data-v="1" aria-label="${tr("Karte vergrößern")}"${zoom >= 18 ? " disabled" : ""}>${ico("mdi:plus")}</button><button class="rb" data-act="mapzoom" data-v="-1" aria-label="${tr("Karte verkleinern")}"${zoom <= 5 ? " disabled" : ""}>${ico("mdi:minus")}</button></div></div>`
      : `<div class="ph${hasMap ? " withmap" : ""}" data-key="ph">${hasMap ? map(a, lat, lon, 15, W, 190, .82, .5) + pin + osm : ""}<div class="who2">${face}<div>${mode === "away" ? badge : ""}<b class="place">${esc(place)}</b></div></div></div>`;
    /* Angaben als Zeilen ueber die ganze Breite. Akku, Verbindung und Adresse stehen bei jeder Person,
       auch wenn das Handy sie nicht meldet. So sehen alle Personen gleich aus. */
    const fact = (icon, t, sub, val = "", key = t, extra = "", off = false) => `<li class="${off ? "off" : ""}" data-key="fa-${esc(key)}">${ico(icon)}<div><b>${esc(t)}</b>${sub ? `<small>${esc(sub)}</small>` : ""}${extra}</div>${val ? `<span>${esc(val)}</span>` : ""}</li>`;
    const facts = [], d = main || {}, NONE = tr("Vom Handy nicht gemeldet");
    if (main) {
      const l = d.level != null && !isNaN(d.level) ? Math.round(d.level) : null, c = CHARGE[String(d.charge).toLowerCase()];
      facts.push(l == null ? fact("mdi:battery-unknown", tr("Akku"), NONE, "", "akku", "", true) : fact(c === CHARGE.charging ? "mdi:battery-charging" : l <= 20 ? "mdi:battery-alert-variant-outline" : "mdi:battery", tr("Akku"), c ? c[0].toUpperCase() + c.slice(1) : "", `${l} %`, "akku", `<span class="lvl${l <= 20 ? " low" : ""}"><i style="width:${l}%"></i></span>`));
      const cell = /cell|mobil/i.test(d.net), wifi = /wi-?fi|wlan/i.test(d.net);
      facts.push(!d.net ? fact("mdi:wifi-strength-off-outline", tr("Verbindung"), NONE, "", "netz", "", true) : fact(wifi ? "mdi:wifi" : "mdi:signal", wifi ? "WLAN" : cell ? tr("Mobilfunk") : d.net, wifi ? d.wifi || tr("Verbunden") : tr("Kein WLAN"), "", "netz"));
    }
    if (far != null) facts.push(fact("mdi:map-marker-distance", tr("Entfernung"), tr("Luftlinie bis nach Hause"), far < 1 ? `${Math.round(far * 100) * 10} m` : tr("{0} km", num(far)), "weg"));
    if (main && mode !== "none") {     // erste Zeile Strasse, darunter der Ort. Das eigene Land ist ueberfluessig
      const [street, ...rest] = String(d.address || "").split(/\s*(?:\n|, )\s*/).filter((x) => x && x !== "Deutschland");
      facts.push(street ? fact("mdi:map-marker-outline", street, rest.join(", ") || tr("Adresse"), "", "adresse") : fact("mdi:map-marker-outline", tr("Adresse"), NONE, "", "adresse", "", true));
    }
    const plan = a._absence(id), t = H.isoDay(new Date());
    if (plan) facts.push(fact("mdi:calendar-clock", plan.text || tr("Abwesend"), tr("{0}bis {1}", plan.from <= t ? "" : tr("ab {0} ", H.dayText(plan.from)), H.dayText(plan.to)), "", "plan"));
    // Haeufige Ursachen fuer einen fehlenden Ort beim Namen nennen
    const locked = list.length && list.every((x) => x.permission && !/^authorized|^always|^when/i.test(x.permission));
    const why = mode !== "none" ? "" : !list.length ? tr("Dieser Person ist kein Gerät zugeordnet. Das geht in den Einstellungen unter Räume und Geräte > Personen.")
      : locked ? tr("Das Handy gibt der Home-Assistant-App den Standort nicht frei. Erlaube ihn auf dem Handy mit „Immer“, dann erscheint hier der Ort.") : tr("Das zugeordnete Gerät meldet gerade keinen Ort.");
    const upd = d.tracker && S[d.tracker], age = upd && mode !== "none" ? a._ago(upd.last_updated) : "";
    return a._side(name, "", `${since ? `<p class="hint top">${esc(place === tr("Abwesend") ? tr("Unterwegs") : place)} ${esc(since)}</p>` : ""}${hero}
      ${why ? `<p class="warn">${ico("mdi:map-marker-off-outline")}<span>${why}</span></p>` : ""}
      ${facts.length ? `<ul class="facts">${facts.join("")}</ul>` : ""}
      ${upd ? `<p class="hint src">${ico("mdi:clock-outline")}<span>${tr("Daten von {0}", esc(upd.attributes.friendly_name || d.tracker))}${age ? `, ${esc(age)}` : ""}</span></p>` : ""}
      <div class="pair acts">${hasMap ? `<button class="wide" data-act="bigmap">${ico("mdi:map-outline")}${big ? tr("Karte schließen") : tr("Auf der Karte")}</button>` : ""}<button class="wide" data-act="more" data-e="${e}">${ico("mdi:dots-horizontal")}${tr("Mehr")}</button></div>`, "person-" + id);
  }
  function click(a, act, d) {
    if (act === "person") { a._bigMap = false; a._zoom = 15; a._show("person", d.id); return true; }
    if (act === "bigmap") { a._bigMap = !a._bigMap; a._queue(); return true; }
    if (act === "mapzoom") { a._zoom = Math.max(5, Math.min(18, (a._zoom || 15) + Number(d.v))); a._queue(); return true; }
    return false;
  }
  return { view, click, watch };
}

export const PERSON_CSS = `
.hint.top{margin:0 0 12px}.ph{position:relative;overflow:hidden;border-radius:22px;background:var(--bg2);min-height:190px;display:flex;align-items:center;isolation:isolate}.ph.big{height:min(440px,56vh)}
.map{position:absolute;inset:0;z-index:-2}.map img{position:absolute;width:256px;height:256px;max-width:none;user-select:none;-webkit-user-drag:none}.dark .map{filter:invert(1) hue-rotate(180deg) brightness(.85) contrast(.9) saturate(.5)}
.withmap::before{content:"";position:absolute;inset:0;z-index:-1;background:linear-gradient(90deg,var(--card) 60%,transparent 88%);opacity:.96}
.who2{display:flex;align-items:center;gap:16px;padding:18px;max-width:100%}.withmap .who2{max-width:84%}.face{width:104px;height:104px;border-radius:50%;flex:none;display:grid;place-items:center;background:var(--card);border:4px solid var(--card);box-shadow:0 0 0 4px var(--rc);--rc:var(--line);--mdc-icon-size:48px;--ha-icon-size:48px;color:var(--mut)}.face ha-icon{width:48px;height:48px}.face img{width:100%;height:100%;border-radius:50%;object-fit:cover}
.home{--rc:var(--acc)}.away{--rc:#e3a62c}.badge{display:inline-block;padding:4px 12px;border-radius:14px;font-size:14px;font-weight:650;background:var(--rc);color:var(--card);margin-bottom:6px}.badge.away{color:#2b1d00}.withmap .place{text-shadow:0 0 4px var(--card),0 0 4px var(--card),0 0 8px var(--card),0 0 12px var(--card)}.place{display:block;font-size:24px;line-height:1.12;letter-spacing:-.02em;overflow-wrap:break-word;hyphens:auto}
.pin{position:absolute;width:22px;height:22px;margin:-11px;border-radius:50%;background:var(--rc);border:4px solid #fff;box-shadow:0 1px 8px #0007}.osm{position:absolute;right:8px;bottom:6px;font-size:11px;padding:1px 6px;border-radius:6px;background:var(--card);color:var(--mut)}.zoom{position:absolute;right:12px;top:12px;display:grid;gap:8px}
.facts{list-style:none;margin:14px 0 0;padding:2px 16px;border-radius:18px;background:var(--bg2)}.facts li{display:flex;align-items:center;gap:14px;min-height:62px;padding:11px 0}.facts li+li{border-top:1px solid var(--line)}.facts ha-icon{color:var(--mut);flex:none}.facts li>div{flex:1;min-width:0}.facts b{display:block;font-weight:680;line-height:1.25;overflow-wrap:anywhere;hyphens:auto}.facts small{overflow-wrap:anywhere}.facts li>span{font-weight:680;white-space:nowrap}.facts .off b{color:var(--mut);font-weight:600}
.lvl{display:block;height:6px;border-radius:3px;background:var(--line);margin-top:8px;overflow:hidden}.lvl i{display:block;height:100%;background:var(--acc)}.lvl.low i{background:#c9512f}
.tablet .face{width:86px;height:86px}.tablet .who2{gap:12px;padding:16px;max-width:100%}.tablet .place{font-size:20px}.acts .wide{white-space:nowrap;padding:0 12px;flex:1}.acts .wide:first-child:not(:last-child){flex:1.6}
.src{display:flex;gap:8px;align-items:center;margin:14px 2px}.side .warn{align-items:flex-start;margin:14px 2px 0}.pair .wide{display:inline-flex;align-items:center;justify-content:center;gap:8px}
`;
