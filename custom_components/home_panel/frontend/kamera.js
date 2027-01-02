/* ============================================================================
 * Easy-Home-Panel - Kameras: Einzelbilder, die sich selbst erneuern
 * Geladen wird nur, was gerade zu sehen ist. Das alte Bild bleibt stehen, bis
 * das neue da ist. Akku-Kameras laedt das Panel nur auf Antippen, weil jedes
 * Bild sie aufweckt (abschaltbar mit cam_battery).
 * Livebild und Ton: "Live" oeffnet den Dialog von Home Assistant.
 * a = Panel, H = Hilfen aus home-panel.js
 * ========================================================================== */
import { tr, LOC, HOUR } from "./texte.js?v=0.62.0";
const SEEN = [[/_person$/, tr("Person")], [/_(haustier|tier|pet|animal|dog_cat)$/, tr("Haustier")], [/_(fahrzeug|vehicle)$/, tr("Fahrzeug")],
  [/_(besucher|visitor|klingel|doorbell)$/, tr("Besucher")], [/_(paket|package)$/, tr("Paket")]];

export function makeCamera(H) {
  const { esc, ico, label } = H;
  const store = (a) => a._cams ??= {};                    // id -> { url, at, busy, bad }
  const siblings = (a, id) => { const E = a._hass.entities || {}, d = E[id]?.device_id; return d ? Object.keys(E).filter((i) => i !== id && E[i].device_id === d && a._hass.states[i]) : []; };
  const battery = (a, id) => siblings(a, id).some((i) => i.startsWith("sensor.") && a._hass.states[i].attributes.device_class === "battery");
  const found = (a, id) => [...new Set(siblings(a, id).filter((i) => i.startsWith("binary_sensor.") && a._isOn(i)).map((i) => SEEN.find(([re]) => re.test(i))?.[1]).filter(Boolean))];

  async function load(a, id, width) {
    const c = store(a)[id] ??= {}, pic = a._hass.states[id]?.attributes.entity_picture;
    if (c.busy || !pic) return;
    c.busy = true;
    try {
      const r = await fetch(`${pic}${pic.includes("?") ? "&" : "?"}width=${width}&height=${Math.round(width * .75)}&t=${Date.now()}`, { cache: "no-store" });
      const b = r.ok ? await r.blob() : null;
      if (!b?.type.startsWith("image/") || !b.size) throw new Error(tr("kein Bild"));
      const old = c.url; c.url = URL.createObjectURL(b); c.at = Date.now(); c.bad = false;
      if (old) setTimeout(() => URL.revokeObjectURL(old), 3000);
    } catch { c.bad = true; }
    c.busy = false; c.tried = Date.now(); a._queue();
  }

  /* Bild anfordern: auf der Kachel seltener als in der geoeffneten Ansicht */
  function want(a, id, width, slow) {
    const sec = a._cfg.cam_refresh, manual = battery(a, id) && !a._cfg.cam_battery;
    const w = a._camWant ??= new Map(), old = w.get(id);
    w.set(id, { width: Math.max(width, old?.width || 0), manual, every: manual || !sec ? 0 : Math.min(old?.every || 1e9, 1000 * (slow ? Math.max(sec, 60) : sec)) });
    return { ...(store(a)[id] || {}), manual };
  }
  const begin = (a) => { a._camWant = new Map(); };       // vor jedem Zeichnen
  function pump(a) {                                      // nach jedem Zeichnen: Faelliges laden
    clearTimeout(a._camT);
    if (!a.isConnected || document.hidden || a._saver) { if (a._camWant?.size) a._camT = setTimeout(() => pump(a), 3000); return; }
    let next = 1e9;
    for (const [id, w] of a._camWant || []) {
      const c = store(a)[id] || {}; if (a._dead(id) || c.busy) continue;
      if (!c.tried) { if (!w.manual) load(a, id, w.width); continue; }          // erstes Bild
      if (!w.every) continue;
      const due = c.tried + (c.bad ? Math.max(w.every, 30000) : w.every) - Date.now();
      if (due <= 0) load(a, id, w.width); else next = Math.min(next, due);
    }
    if (next < 1e9) a._camT = setTimeout(() => pump(a), next + 20);
  }
  const stop = (a) => { clearTimeout(a._camT); for (const c of Object.values(store(a))) if (c.url) URL.revokeObjectURL(c.url); a._cams = {}; };

  const clock = (t) => new Date(t).toLocaleTimeString(LOC, { hour: HOUR(), minute: "2-digit", second: "2-digit" });
  const img = (c, name) => c.url ? `<img src="${c.url}" alt="${tr("Kamerabild {0}", esc(name))}">` : "";

  // Karte in der Raumansicht und in der Liste "Kameras"
  function card(a, id, room, showRoom) {
    const dead = a._dead(id), name = nameOf(a, id, room), c = dead ? {} : want(a, id, 900), e = esc(id), tags = dead ? [] : found(a, id);
    const note = dead ? tr("Nicht erreichbar") : c.bad && !c.url ? tr("Die Kamera liefert gerade kein Bild") : !c.url ? (c.manual && !c.busy ? tr("Akku-Kamera: Bild erst auf Antippen") : tr("Bild wird geladen")) : "";
    return `<figure class="cam" data-key="cam-${e}"><button class="shot${c.url ? "" : " none"}" data-act="${c.url ? "cambig" : "camload"}" data-e="${e}"${dead ? " disabled" : ""} aria-label="${c.url ? tr("{0} groß zeigen", esc(name)) : tr("Bild von {0} laden", esc(name))}">${img(c, name)}${note ? `<span>${ico(dead || c.bad ? "mdi:camera-off-outline" : "mdi:cctv")}${note}</span>` : ""}</button>
      ${tags.length ? `<div class="tags">${tags.map((t) => `<b>${t}</b>`).join("")}</div>` : ""}
      <figcaption><span class="tx"><b>${esc(showRoom && room ? room.name : name)}</b><small>${c.url ? tr("Bild von {0}{1}", clock(c.at), c.bad ? tr(", zurzeit kein neues") : "") : esc(showRoom ? name : "")}</small></span>${dead ? "" : `<button class="rb" data-act="camload" data-e="${e}" aria-label="${tr("Neues Bild von {0}", esc(name))}">${ico("mdi:refresh")}</button>`}</figcaption></figure>`;
  }
  const nameOf = (a, id, room) => label(a._hass, id, room).replace(/^Schnappschüsse.*$/i, tr("Kamera")) || tr("Kamera");

  // Kamerabild auf der Raumkachel; ohne Bild bleibt das Raumbild
  function tile(a, id) { if (a._dead(id)) return ""; const c = want(a, id, 600, true); return c.url ? `<span class="tcam">${img(c, nameOf(a, id, a._roomOf(id)))}</span>` : ""; }

  // Grosse Ansicht ueber dem ganzen Panel
  function big(a) {
    const id = a._camBig; if (!id || !a._hass.states[id]) return `<div class="cbig"></div>`;
    const c = want(a, id, 1600), room = a._roomOf(id), e = esc(id), t = [room?.name, nameOf(a, id, room)].filter(Boolean).join(", ");
    return `<div class="cbig on" role="dialog" aria-label="${esc(t)}">${img(c, t)}<div class="cbar"><span class="tx"><b>${esc(t)}</b><small>${c.at ? tr("Bild von {0}", clock(c.at)) : ""}</small></span>
      <button class="chip" data-act="camload" data-e="${e}">${ico("mdi:refresh")}${tr("Neues Bild")}</button><button class="chip" data-act="more" data-e="${e}">${ico("mdi:video-outline")}${tr("Live")}</button><button class="chip" data-act="camclose">${ico("mdi:close")}${tr("Schließen")}</button></div></div>`;
  }
  function click(a, act, d) {
    if (act === "camload") { load(a, d.e, a._camBig === d.e ? 1600 : 900); a._queue(); return true; }
    if (act === "cambig") { if (a._cfg.locked_entities.includes(d.e)) a._say(tr("Dieses Gerät ist in Easy-Home-Panel gesperrt")); else { a._camBig = d.e; if (!battery(a, d.e) || a._cfg.cam_battery) load(a, d.e, 1600); a._queue(); } return true; }
    if (act === "camclose") { a._camBig = null; a._queue(); return true; }
    return false;
  }
  return { begin, pump, stop, card, tile, big, click };
}

export const CAMERA_CSS = `
.cam{margin:0 0 16px;position:relative}.shot{display:block;position:relative;width:100%;aspect-ratio:16/10;border-radius:20px;overflow:hidden;background:#1a211f}.shot img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}.shot span{position:absolute;inset:auto 0 0;padding:12px 14px;display:flex;gap:8px;align-items:center;color:#fff;font-size:15px;background:linear-gradient(transparent,#000a)}.shot.none span{inset:0;justify-content:center;text-align:center;background:none;flex-direction:column}.shot:disabled{opacity:.6}
.cam figcaption{display:flex;align-items:center;gap:10px;padding:8px 2px 0}.cam .rb{background:var(--bg2);box-shadow:none}.tags{position:absolute;left:12px;top:12px;display:flex;gap:6px}.tags b{background:#f7c04f;color:#3a2900;border-radius:12px;padding:3px 11px;font-size:14px}
.tcam{flex:1 1 0;min-height:96px;border-radius:16px;overflow:hidden;position:relative;background:#1a211f}.tcam img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}.phone .tcam{flex:none;height:112px;margin-top:22px}.phone .tiny .tcam{height:84px;min-height:0;margin-top:4px}
.cbig{display:none;position:absolute;inset:0;z-index:4;background:#0c1110}.cbig.on{display:block}.cbig>img{width:100%;height:100%;object-fit:contain}.cbar{position:absolute;inset:auto 0 0;display:flex;flex-wrap:wrap;align-items:center;gap:10px;padding:40px 24px calc(20px + env(safe-area-inset-bottom));background:linear-gradient(transparent,#000c);color:#fff}.cbar small{color:#ffffffc0}.cbar .tx{flex:1 1 180px}.cbar .chip{color:var(--ink)}
`;
