/* ============================================================================
 * Easy-Home-Panel - Medien
 * Ist Music Assistant eingerichtet, steuert das Panel die Lautsprecher darueber. Derselbe
 * Lautsprecher kommt dann oft doppelt vor (z. B. als Sonos und als Music Assistant): twins()
 * findet die Paare an ihrer Kennung, das Original verschwindet. Faellt Music Assistant aus,
 * erscheint wieder das Original.
 *   Kompakt:  eine Zeile mit Bild, Titel, Wiedergabe und Lautstaerke (Raumansicht, Statusliste)
 *   Player:   links Bild und Bedienung, rechts Warteschlange, Musik und Lautsprecher, der Hintergrund
 *             kommt aus dem Bild. Steht in der Ansicht "Medien" und gross ueber allem, wenn man
 *             einen Lautsprecher antippt. Die Warteschlange liest media.py aus Music Assistant.
 * Zustand des Players: a._mp (grosses Fenster) oder a._mv (Ansicht "Medien"), cur() ist der sichtbare.
 * "a" ist immer das Panel (HomePanelApp), "H" sind Hilfen aus home-panel.js.
 * ========================================================================== */
import { tr, LOC } from "./texte.js?v=0.60.0";
export const MEDIA = "__medien";        // Auswahl "Medien" neben den Etagen
const MA = "music_assistant", DEAD = ["unavailable", "unknown"];
const F = { seek: 2, volume: 4, mute: 8, prev: 16, next: 32, play_media: 512, browse: 131072, repeat: 262144, group: 524288, shuffle: 32768, search: 4194304 };
const can = (s, f) => !!((s?.attributes.supported_features || 0) & F[f]);
const plain = (x) => String(x).toLowerCase().replace(/[^a-z0-9]/g, "");

/* Alle Kennungen eines Geraets; die letzten zwoelf Zeichen sind bei AirPlay und UPnP die Netzwerkadresse */
function keysOf(hass, id) {
  const d = hass.devices?.[hass.entities?.[id]?.device_id]; if (!d) return [];
  return [...(d.identifiers || []), ...(d.connections || [])].map((x) => plain(x[1])).filter((x) => x.length >= 8);
}
/* { Original: Eintrag von Music Assistant } */
export function twins(hass) {
  const S = hass.states, all = Object.keys(S).filter((i) => i.startsWith("media_player.") && hass.entities?.[i]), out = {};
  const ma = all.filter((i) => hass.entities[i].platform === MA && !DEAD.includes(S[i].state)).map((i) => [i, keysOf(hass, i)]);
  for (const i of all) {
    if (hass.entities[i].platform === MA) continue;
    const mine = keysOf(hass, i), hit = ma.find(([, k]) => k.some((x) => mine.some((y) => x === y || (/^[a-z]{2}[0-9a-f]{12}$/.test(x) && x.slice(2) === y)))); if (hit) out[i] = hit[0];
  }
  return out;
}
/* Nicht ins Panel: Originale mit Zwilling und Eintraege von Music Assistant, die gerade nicht da sind */
export function dropped(hass) {
  const t = twins(hass), E = hass.entities || {};
  return new Set([...Object.keys(t), ...Object.keys(hass.states).filter((i) => i.startsWith("media_player.") && E[i]?.platform === MA && DEAD.includes(hass.states[i].state))]);
}

export function makeMedia(H) {
  const { esc, ico, label } = H;
  const S = (a) => a._hass.states, E = (a) => a._hass.entities || {};
  const active = (s) => ["playing", "paused", "buffering"].includes(s?.state), playing = (s) => ["playing", "buffering"].includes(s?.state);
  const isMA = (a, id) => E(a)[id]?.platform === MA;
  function memo(a) {                     // Paare nur neu suchen, wenn sich Geraete oder Erreichbarkeit aendern
    const h = a._hass, k = Object.keys(h.states).filter((i) => i.startsWith("media_player.")).map((i) => i + (DEAD.includes(h.states[i].state) ? "-" : "+")).join();
    if (a._mpm?.k !== k || a._mpm.e !== h.entities || a._mpm.d !== h.devices) a._mpm = { k, e: h.entities, d: h.devices, real: new Set(Object.values(twins(h))) };
    return a._mpm;
  }
  /* Wann erscheint ein Geraet? "an" = immer, "aktiv" = nur bei Wiedergabe, "aus" = nie.
     Von allein: echte Lautsprecher immer. Fernseher, Konsolen, Rechner und Tablets nur, wenn dort etwas laeuft. */
  function auto(a, id) {
    const s = S(a)[id], n = `${id} ${s?.attributes.friendly_name || ""}`;
    if (s?.attributes.device_class === "tv" || E(a)[id]?.platform === "fully_kiosk" || /fernseh|\btv\b|xbox|playstation|macbook|imac|monitor|odyssey/i.test(n) || /television/.test(s?.attributes.icon || "")) return "aktiv";
    return memo(a).real.has(id) || !isMA(a, id) ? "an" : "aktiv";
  }
  const mode = (a, id) => a._cfg.players[id] || auto(a, id);
  const visible = (a, id) => { const s = S(a)[id], m = mode(a, id); return !!s && m !== "aus" && (active(s) || m === "an"); };
  const all = (a) => [...new Set(a._m.visible.flatMap((r) => r.of("media_player")))];
  const has = (a) => !!a._cfg.media && all(a).some((i) => mode(a, i) !== "aus");
  const shown = (a) => has(a) && a._view?.type !== "settings" && !a._saver && (a._phone ? a._tab === "media" : a._floor === MEDIA);

  /* ---- Texte ---- */
  const SOURCES = { "music assistant queue": tr("Musik"), tv: tr("Fernseher"), "line-in": tr("Line-In"), "line in": tr("Line-In") };
  const source = (x) => SOURCES[String(x).toLowerCase()] || x;
  const tvSound = (s) => /^tv/i.test(s.attributes.source || "") || s.attributes.app_id === "tv";
  function now(s) {                      // [Titel, Untertitel]
    const t = s.attributes; if (DEAD.includes(s.state)) return [tr("Nicht erreichbar"), ""];
    if (!active(s)) return [s.state === "off" ? tr("Aus") : tr("Bereit"), ""];
    if (tvSound(s)) return [tr("Fernsehton"), ""];
    return [t.media_title || t.media_content_id?.split("/").pop() || tr("Wiedergabe"), [t.media_artist, t.media_album_name].filter(Boolean).join(", ") || (t.media_channel || t.app_name || "")];
  }
  const pic = (s) => (active(s) && !tvSound(s) ? s.attributes.entity_picture_local || s.attributes.entity_picture || "" : "");
  const nameOf = (a, id) => { const r = a._roomOf(id); return label(a._hass, id, r) || r?.name || id; };
  // Im Raum selbst reicht der Geraetename, sonst steht der Raum davor. Steht dort nur ein Geraet, genuegt der Raum
  const title = (a, id) => { const r = a._roomOf(id), n = nameOf(a, id); return !r || n.toLowerCase() === r.name.toLowerCase() || r.of("media_player").filter((i) => i === id || visible(a, i)).length < 2 ? r?.name || n : `${r.name}, ${n}`; };
  const cover = (s, big) => { const p = pic(s); return `<span class="mcov${big ? " big" : ""}">${p ? `<img src="${esc(p)}" alt="" loading="lazy">` : ico(tvSound(s) && active(s) ? "mdi:television" : active(s) ? "mdi:music" : s.attributes.device_class === "tv" ? "mdi:television" : "mdi:speaker")}</span>`; };
  const members = (s) => (Array.isArray(s?.attributes.group_members) ? s.attributes.group_members : []);
  const mates = (a, id) => members(S(a)[id]).filter((i) => i !== id && S(a)[i]);

  /* ---- Bedienteile ---- */
  const key = (act, id, icon, name, off, on) => `<button class="rb${on ? " on" : ""}" data-act="${act}" data-e="${esc(id)}" aria-label="${esc(name)}"${on == null ? "" : ` aria-pressed="${on}"`}${off ? " disabled" : ""}>${ico(icon)}</button>`;
  function volume(a, id, tag) {
    const s = S(a)[id], v = s.attributes.volume_level, off = s.attributes.is_volume_muted; if (v == null || !can(s, "volume")) return "";
    const n = Math.round(v * 100);
    return `<div class="mvol">${can(s, "mute") ? key("mmute", id, off ? "mdi:volume-off" : "mdi:volume-high", off ? tr("Ton einschalten") : tr("Stumm schalten"), false, !!off) : ico("mdi:volume-high")}<input type="range" min="0" max="100" value="${n}" style="--v:${n}%" data-act="vol" data-e="${esc(id)}" aria-label="${tr("Lautstärke {0}", esc(tag || nameOf(a, id)))}"><b>${n}</b></div>`;
  }
  const transport = (a, id) => { const s = S(a)[id], run = playing(s), tv = tvSound(s) && active(s);
    return `<div class="mkeys">${can(s, "shuffle") ? key("mshuf", id, "mdi:shuffle-variant", tr("Zufällige Reihenfolge"), tv, !!s.attributes.shuffle) : ""}${key("mprev", id, "mdi:rewind", tr("Zurück¦Musik"), !can(s, "prev") || !active(s) || tv)}<button class="rb play" data-act="m-play" data-e="${esc(id)}" aria-label="${run ? tr("Pause") : tr("Abspielen")}"${tv ? " disabled" : ""}>${ico(run ? "mdi:pause" : "mdi:play")}</button>${key("mnext", id, "mdi:fast-forward", tr("Weiter¦Musik"), !can(s, "next") || !active(s) || tv)}${can(s, "repeat") ? key("mrep", id, s.attributes.repeat === "one" ? "mdi:repeat-once" : "mdi:repeat", tr("Wiederholen"), tv, !!s.attributes.repeat && s.attributes.repeat !== "off") : ""}</div>`; };
  /* Kompakter Player; room = Raum, in dem er steht (dann ohne Raumnamen). Antippen oeffnet den grossen */
  function card(a, id, room) {
    const s = S(a)[id], [t, sub] = now(s), more = mates(a, id), dead = DEAD.includes(s.state) || a._cfg.locked_entities.includes(id), run = playing(s), tv = tvSound(s) && active(s), n = `${room ? nameOf(a, id) : title(a, id)}${more.length ? ` + ${more.length}` : ""}`;
    return `<article class="mcard${run ? " on" : ""}" data-key="mc-${esc(id)}"><div class="mrow"><button class="who" data-act="mopen" data-e="${esc(id)}" aria-label="${tr("{0}: {1}, Player öffnen", esc(n), esc(t))}">${cover(s)}<span class="tx"><b>${esc(active(s) ? t : n)}</b><small>${esc(active(s) ? sub || n : t)}</small></span></button>
      ${dead || tv ? "" : `<button class="rb" data-act="m-play" data-e="${esc(id)}" aria-label="${run ? tr("Pause") : tr("Abspielen")}">${ico(run ? "mdi:pause" : "mdi:play")}</button>${active(s) && can(s, "next") ? key("mnext", id, "mdi:fast-forward", tr("Weiter¦Musik")) : ""}`}</div>${dead ? "" : volume(a, id)}</article>`;
  }
  const inRoom = (a, r) => r.of("media_player").filter((i) => visible(a, i));
  const order = (a, l) => [...l].sort((x, y) => active(S(a)[y]) - active(S(a)[x]) || title(a, x).localeCompare(title(a, y), LOC));
  /* Ansicht "Medien": oben die Lautsprecher, darunter der Player. Ohne eigene Wahl zeigt er den, der gerade spielt */
  function main(a) {
    const l = order(a, all(a).filter((i) => visible(a, i))), music = (i) => playing(S(a)[i]) && !tvSound(S(a)[i]), run = l.filter(music);
    if (!l.length) return `<section class="mview" data-key="mview"><p class="hint">${tr("Zurzeit ist kein Lautsprecher erreichbar.")}</p></section>`;
    const v = a._mv ||= { id: "", path: [], tab: "queue" }; if (!v.pick || !l.includes(v.id)) { v.pick = false; const id = l.find(music) || (l.includes(v.id) ? v.id : l.find((i) => !tvSound(S(a)[i])) || l[0]); if (id !== v.id) a._mv = { id, path: [], tab: v.tab }; }
    clock_(a); const names = [...l].sort((x, y) => title(a, x).localeCompare(title(a, y), LOC));
    return `<section class="mview" data-key="mview"><nav class="floors mspk" aria-label="${tr("Lautsprecher")}">${names.map((i) => `<button data-key="ms-${esc(i)}" data-act="mselect" data-e="${esc(i)}" aria-pressed="${i === a._mv.id}" class="${i === a._mv.id ? "on" : ""}">${playing(S(a)[i]) ? ico(tvSound(S(a)[i]) ? "mdi:television" : "mdi:music") : ""}${esc(title(a, i))}</button>`).join("")}${run.length > 1 ? `<button data-key="ms-alle" data-act="mstopall">${ico("mdi:pause")}${tr("Alles anhalten")}</button>` : ""}</nav>${player(a, a._mv)}</section>`;
  }
  const group = (a) => { const l = all(a).filter((i) => visible(a, i)); if (!l.length) return null; const on = l.filter((i) => playing(S(a)[i]));
    return ["media_player", on.length ? "mdi:music" : "mdi:speaker", on.length === 1 ? now(S(a)[on[0]])[0] : on.length ? tr("In {0} Räumen läuft etwas", on.length) : tr("Nichts läuft"), on.length === 1 ? title(a, on[0]) : tr("Medien"), on.length, order(a, l)]; };
  const brief = (a, r) => { const i = r.loud("media_player").find((x) => visible(a, x) && playing(S(a)[x])); return i ? now(S(a)[i])[0] : ""; };      // Kurztext fuer Kachel und Raumliste

  /* ---- Fenster ---- */
  const clock = (x) => `${Math.floor(x / 60)}:${String(Math.floor(x % 60)).padStart(2, "0")}`;
  const position = (s) => { const t = s.attributes; if (!(t.media_duration > 0) || t.media_position == null) return null;
    const run = s.state === "playing" ? (Date.now() - new Date(t.media_position_updated_at)) / 1000 : 0; return Math.max(0, Math.min(t.media_duration, t.media_position + (run || 0))); };
  const cur = (a) => a._mp || a._mv;
  function clock_(a) { a._mpT ||= setInterval(() => step(a), 1000); }      // nur den Fortschritt bewegen, nicht alles neu zeichnen
  function open(a, id) {
    const f = a.shadowRoot.activeElement; a._mp = { id, path: [], back: f, tab: "queue" }; a._queue(); clock_(a);
    requestAnimationFrame(() => requestAnimationFrame(() => a.shadowRoot.querySelector('[data-act="mclose"]')?.focus()));
  }
  function close(a) { if (!a._mp) return; const b = a._mp.back; a._mp = null; b?.focus?.(); a._queue(); }
  function step(a) {
    if (!a.isConnected || (!a._mp && !shown(a))) { clearInterval(a._mpT); a._mpT = null; return; }
    const m = cur(a), s = m && S(a)[m.id]; if (!s) return;
    if (m.tab === "queue" && m.q && Date.now() - m.qAt > 20000 && !m.drag) readQueue(a, m);      // Aenderungen aus anderen Apps
    const p = position(s); for (const el of a.shadowRoot.querySelectorAll(".mpos")) { if (p == null) continue;
      const r = el.querySelector("input"); if (!(r._hold > Date.now())) { const v = Math.round(p / s.attributes.media_duration * 1000); r.value = v; r.style.setProperty("--v", v / 10 + "%"); }
      const [x, y] = el.querySelectorAll("span"); x.textContent = clock(p); y.textContent = "-" + clock(s.attributes.media_duration - p); }
  }

  /* ---- Warteschlange (Music Assistant) ---- */
  const stamp = (s) => [s.state, s.attributes.media_content_id, s.attributes.media_title, s.attributes.shuffle].join("|");
  async function readQueue(a, m) {
    const mine = m.qReq = (m.qReq || 0) + 1; m.qAt = Date.now();
    try { const q = await a._hass.callWS({ type: "home_panel/queue", entity: m.id }); if (m.qReq === mine && !m.drag) { m.q = q || { none: true }; a._queue(); } }
    catch (e) { if (m.qReq === mine) { m.q = { err: e?.code === "unknown_command" ? tr("Verfügbar nach dem Neustart von Home Assistant") : e?.message || tr("unbekannter Fehler") }; a._queue(); } }
  }
  async function doQueue(a, m, item, what, shift) {
    try { await a._hass.callWS({ type: "home_panel/queue/do", entity: m.id, item, what, ...(shift ? { shift } : {}) }); } catch (e) { a._say(tr("Hat nicht geklappt: {0}", e?.message || tr("unbekannter Fehler"))); }
    setTimeout(() => readQueue(a, m), what === "play" ? 1200 : 300);
  }
  const small = (src, icon) => `<span class="mcov">${src ? `<img src="${esc(src)}" alt="" loading="lazy">` : ico(icon)}</span>`;
  function queue(a, m, s) {
    if (!isMA(a, m.id)) return `<p class="hint">${tr("Die Warteschlange gibt es nur mit Music Assistant.")}</p>`;
    const k = stamp(s); if (m.qKey !== k) { m.qKey = k; setTimeout(() => readQueue(a, m), m.q ? 800 : 0); }      // neuer Titel: Liste neu holen
    const q = m.q; if (!q) return `<p class="hint">${tr("Wird geladen …")}</p>`; if (q.err) return `<p class="hint">${esc(q.err)}</p>`;
    if (q.none || !q.items.length) return `<p class="hint">${active(s) && tvSound(s) ? tr("Hier läuft gerade der Fernsehton.") : active(s) && q.none ? tr("Diese Musik kommt nicht von Music Assistant, deshalb ist die Liste hier unbekannt.") : tr("Die Warteschlange ist leer. Wähle unter „Musik“ etwas aus.")}</p>`;
    const lock = a._cfg.locked_entities.includes(m.id);
    return `${q.from ? `<p class="mfrom">${tr("Aus {0}", esc(q.from))}</p>` : ""}<ul class="mlist mq">${q.items.map((x, n) => `<li data-key="mq-${esc(x.id)}" data-n="${n}"><button class="who" data-act="mqplay" data-v="${esc(x.id)}"${lock ? " disabled" : ""} aria-label="${tr("{0} jetzt abspielen", esc(x.title))}">${small(x.img, "mdi:music-note")}<span class="tx"><b>${esc(x.title)}</b>${x.sub ? `<small>${esc(x.sub)}</small>` : ""}</span></button>${n < q.fixed || lock ? "" : `<span class="mgrip" data-mgrip="${n}" role="button" tabindex="0" aria-label="${tr("{0} verschieben, Pfeiltasten hoch und runter", esc(x.title))}">${ico("mdi:drag-horizontal-variant")}</span>`}</li>`).join("")}</ul>${q.more ? `<p class="hint">${tr("und {0} weitere Titel", q.more)}</p>` : ""}`;
  }
  function moveRow(a, m, from, to) {     // gleich zeigen, Music Assistant bestaetigt danach
    const q = m.q, n = Math.max(q.fixed, Math.min(q.items.length - 1, to)); if (n === from) return a._queue();
    const it = q.items[from], list = q.items.filter((x) => x !== it); list.splice(n, 0, it); m.q = { ...q, items: list }; a._queue(); doQueue(a, m, it.id, "move", n - from);
  }
  function down(a, e) {                  // Ziehen am Griff
    const g = e.target.closest?.("[data-mgrip]"), m = cur(a); if (!g || !m?.q?.items || m.drag) return; e.preventDefault();
    const li = g.closest("li"), rows = [...li.parentNode.children], from = Number(li.dataset.n), h = li.offsetHeight, y0 = e.clientY, sc = li.closest(".mbody"), s0 = sc.scrollTop; let to = from; m.drag = true; li.classList.add("drag"); g.setPointerCapture?.(e.pointerId);
    const move = (ev) => { const b = sc.getBoundingClientRect(); if (ev.clientY > b.bottom - 50) sc.scrollTop += 9; else if (ev.clientY < b.top + 50) sc.scrollTop -= 9;
      const dy = ev.clientY - y0 + sc.scrollTop - s0; to = Math.max(m.q.fixed, Math.min(rows.length - 1, from + Math.round(dy / h)));
      rows.forEach((r, i) => { r.style.transform = r === li ? `translateY(${dy}px)` : i > from && i <= to ? `translateY(${-h}px)` : i < from && i >= to ? `translateY(${h}px)` : ""; }); };
    const end = (ev) => { g.removeEventListener("pointermove", move); g.removeEventListener("pointerup", end); g.removeEventListener("pointercancel", end); rows.forEach((r) => { r.style.transform = ""; }); li.classList.remove("drag"); m.drag = false; ev.type === "pointerup" ? moveRow(a, m, from, to) : a._queue(); };
    g.addEventListener("pointermove", move); g.addEventListener("pointerup", end); g.addEventListener("pointercancel", end);
  }
  function keydown(a, e) {
    const g = e.target.closest?.("[data-mgrip]"), m = cur(a), d = { ArrowUp: -1, ArrowDown: 1 }[e.key]; if (!g || !d || !m?.q?.items) return; e.preventDefault(); const n = Number(g.dataset.mgrip);
    moveRow(a, m, n, n + d); requestAnimationFrame(() => requestAnimationFrame(() => a.shadowRoot.querySelector(`.mpl [data-mgrip="${Math.max(m.q.fixed, Math.min(m.q.items.length - 1, n + d))}"]`)?.focus()));
  }
  /* Bibliothek: bei Music Assistant feste Bereiche, sonst das, was der Lautsprecher selbst anbietet */
  const SHELVES = [["playlists", tr("Playlists")], ["radio", tr("Radio")], ["albums", tr("Alben")], ["artists", tr("Künstler")], ["tracks", tr("Titel¦Musik")], ["podcasts", tr("Podcasts")]];
  async function load(a, item, push = true) {
    const m = cur(a); if (!m) return; const mine = m.req = (m.req || 0) + 1;
    m.path = push ? [...m.path, item] : [item]; m.list = null; m.found = null; m.err = ""; a._queue();
    try {
      const r = await a._hass.callWS({ type: "media_player/browse_media", entity_id: m.id, ...(item.id != null ? { media_content_id: item.id, media_content_type: item.type } : {}) });
      if (cur(a) === m && m.req === mine) m.list = (r.children || []).filter((x) => x.media_class !== "app" || !isMA(a, m.id));
    } catch (e) { if (cur(a) === m && m.req === mine) { m.list = []; m.err = e?.message || tr("unbekannter Fehler"); } }
    a._queue();
  }
  async function search(a, q) {
    const m = cur(a); if (!m || !q.trim()) return; const mine = m.req = (m.req || 0) + 1; m.path = []; m.list = null; m.found = q.trim(); m.err = ""; a._queue();
    try { const r = await a._hass.callWS({ type: "media_player/search_media", entity_id: m.id, search_query: q.trim() }); if (cur(a) === m && m.req === mine) m.list = r.result || []; }
    catch (e) { if (cur(a) === m && m.req === mine) { m.list = []; m.err = e?.message || tr("unbekannter Fehler"); } }
    a._queue();
  }
  const KIND = { artist: tr("Künstler"), album: tr("Album"), track: tr("Titel¦Musik"), playlist: tr("Playlist"), music: tr("Musik"), podcast: tr("Podcast"), channel: tr("Sender"), radio: tr("Sender"), directory: "", app: "" };
  function library(a, m, id, s) {
    if (!can(s, "browse") && !can(s, "search")) return `<p class="hint">${tr("Dieser Lautsprecher bietet keine Musikauswahl an.")}</p>`;
    const at = m.path[m.path.length - 1], ma = isMA(a, id), busy = (m.path.length || m.found) && !m.list;
    const rows = (m.list || []).slice(0, 200).map((x, n) => `<li data-key="ml-${n}-${esc(x.media_content_id)}"><button class="who" data-act="mpick" data-v="${n}">${small(x.thumbnail, x.can_expand && !x.can_play ? "mdi:folder-music-outline" : "mdi:music-note")}<span class="tx"><b>${esc(x.title)}</b>${KIND[x.media_class] && m.found ? `<small>${KIND[x.media_class]}</small>` : ""}</span>${x.can_expand ? ico("mdi:chevron-right") : ""}</button>${x.can_play ? `<button class="rb" data-act="mplay" data-v="${n}" aria-label="${tr("{0} abspielen", esc(x.title))}">${ico("mdi:play")}</button>` : ""}</li>`).join("");
    return `<section class="mlib" data-key="mlib">${can(s, "search") ? `<form class="add" data-form="msearch"><input name="q" id="ms-q" type="search" maxlength="80" autocomplete="off" placeholder="${tr("Titel, Künstler, Album suchen")}" aria-label="${tr("Musik suchen")}" value=""><button class="rb" aria-label="${tr("Suchen")}">${ico("mdi:magnify")}</button></form>` : ""}
      ${ma ? `<div class="seg">${SHELVES.map(([k, n]) => `<button class="opt${m.path[0]?.id === k ? " on" : ""}" aria-pressed="${m.path[0]?.id === k}" data-act="mshelf" data-v="${k}">${n}</button>`).join("")}</div>` : m.path.length || m.found ? "" : `<button class="wide" data-act="mshelf" data-v="">${tr("Auswahl öffnen")}</button>`}
      ${m.path.length > 1 ? `<button class="link crumb" data-act="mup">${ico("mdi:chevron-left")}${esc(m.path[m.path.length - 2].title)}</button><p class="mhead">${esc(at.title)}</p>` : m.found ? `<p class="mhead">${tr("Gefunden zu „{0}“", esc(m.found))}</p>` : ""}
      ${busy ? `<p class="hint">${tr("Wird geladen …")}</p>` : m.err ? `<p class="hint">${tr("Nicht geladen: {0}", esc(m.err))}</p>` : m.list ? (rows ? `<ul class="mlist">${rows}</ul>${m.list.length > 200 ? `<p class="hint">${tr("Die ersten 200 Einträge. Nutze die Suche für den Rest.")}</p>` : ""}` : `<p class="hint">${tr("Keine Einträge vorhanden.")}</p>`) : ""}</section>`;
  }
  function together(a, id, s) {          // Lautsprecher zusammenschalten, nur innerhalb derselben Integration
    if (!can(s, "group")) return ""; const mine = members(s), lead = mine[0] || id, p = E(a)[id]?.platform;
    const o = all(a).filter((i) => i !== id && E(a)[i]?.platform === p && mode(a, i) === "an" && can(S(a)[i], "group") && !DEAD.includes(S(a)[i].state)); if (!o.length) return "";
    const in_ = mine.length > 1 ? mine.filter((i) => S(a)[i]) : [];
    return `<section class="msec" data-key="mgrp"><h3>${tr("Gemeinsam abspielen")}</h3><div class="seg">${o.map((i) => { const on = in_.includes(i); return `<button class="opt${on ? " on" : ""}" aria-pressed="${on}" data-act="mjoin" data-e="${esc(i)}" data-id="${esc(lead)}">${esc(title(a, i))}</button>`; }).join("")}</div>${in_.filter((i) => i !== id).map((i) => `<div class="mgv" data-key="mgv-${esc(i)}"><small>${esc(title(a, i))}</small>${volume(a, i, title(a, i))}</div>`).join("")}</section>`;
  }
  /* Knopf "Zu Favoriten" bringt Music Assistant je Lautsprecher mit */
  const star = (a, id) => { const d = E(a)[id]?.device_id; return d && isMA(a, id) ? Object.keys(E(a)).find((i) => i.startsWith("button.") && E(a)[i].device_id === d && E(a)[i].translation_key === "favorite_now_playing" && S(a)[i]) : null; };
  function player(a, m, big) {
    const id = m.id, s = S(a)[id], [t, sub] = now(s), off = DEAD.includes(s.state), lock = a._cfg.locked_entities.includes(id), p = position(s), d = s.attributes.media_duration, src = s.attributes.source_list || [], img = pic(s), fav = active(s) && !tvSound(s) && star(a, id), more = mates(a, id);
    const TABS = [["queue", tr("Als Nächstes")], ["music", tr("Musik")], ["spk", tr("Lautsprecher")]], tab = TABS.some((x) => x[0] === m.tab) ? m.tab : "queue";
    const sound = () => (src.length > 1 ? `<section class="msec" data-key="msrc"><h3>${tr("Quelle")}</h3><div class="seg">${src.map((x) => `<button class="opt${s.attributes.source === x ? " on" : ""}" aria-pressed="${s.attributes.source === x}" data-act="msource" data-v="${esc(x)}">${esc(source(x))}</button>`).join("")}</div></section>` : "") + together(a, id, s);
    return `<div class="mpl${img ? "" : " nopic"}${big ? " big" : ""}" data-key="mpl-${esc(id)}"><div class="mbg" aria-hidden="true">${img ? `<img src="${esc(img)}" alt="">` : ""}</div>${big ? `<button class="rb mx" data-act="mclose" aria-label="${tr("Schließen")}">${ico("mdi:chevron-down")}</button>` : ""}
      <div class="mleft"><div class="mart"><${big ? "span" : `button data-act="mopen" data-e="${esc(id)}" aria-label="${tr("Player groß öffnen")}"`} class="mpic">${img ? `<img src="${esc(img)}" alt="">` : ico(tvSound(s) && active(s) || s.attributes.device_class === "tv" ? "mdi:television" : active(s) ? "mdi:music" : "mdi:speaker")}</${big ? "span" : "button"}></div>
      <div class="mtit"><div class="tx"><small class="mroom">${esc(title(a, id))}${more.length ? ` + ${more.length}` : ""}</small><b>${esc(t)}</b><small>${esc(sub) || "&nbsp;"}</small></div>${fav ? `<button class="rb" data-act="mfav" data-e="${esc(id)}" data-v="${esc(fav)}" aria-label="${tr("Zu Favoriten hinzufügen")}">${ico("mdi:star-outline")}</button>` : ""}<button class="rb" data-act="mmore" aria-label="${tr("Mehr in Home Assistant")}">${ico("mdi:dots-horizontal")}</button></div>
      ${off || lock ? `<p class="hint">${lock ? tr("Dieses Gerät ist in Easy-Home-Panel gesperrt.") : tr("Der Lautsprecher ist gerade nicht erreichbar.")}</p>` : `<div class="mpos${p != null && active(s) && !tvSound(s) ? "" : " none"}"><input type="range" min="0" max="1000" value="${p == null ? 0 : Math.round(p / d * 1000)}" style="--v:${p == null ? 0 : p / d * 100}%" data-act="mseek" data-e="${esc(id)}" aria-label="${tr("Stelle im Titel")}"${p != null && can(s, "seek") ? "" : " disabled"}><div><span>${p == null ? "" : clock(p)}</span><span>${p == null ? "" : "-" + clock(d - p)}</span></div></div>${transport(a, id)}${volume(a, id)}`}</div>
      <div class="mright"><div class="seg mtabs" role="tablist">${TABS.map(([k, n]) => `<button class="opt${k === tab ? " on" : ""}" role="tab" aria-selected="${k === tab}" data-act="mtab" data-v="${k}">${n}</button>`).join("")}</div>
      <div class="mbody" data-key="mb-${tab}">${off ? "" : tab === "queue" ? queue(a, m, s) : lock ? "" : tab === "music" ? library(a, m, id, s) : sound() || `<p class="hint">${tr("Dieser Lautsprecher lässt sich mit keinem anderen verbinden.")}</p>`}</div></div></div>`;
  }
  function view(a) {
    const m = a._mp; return !m || !S(a)[m.id] ? `<div class="pop"></div>` : `<div class="pop on mpop"><div class="mpb" data-key="mp-${esc(m.id)}" role="dialog" aria-modal="true" aria-label="${tr("Player {0}", esc(title(a, m.id)))}">${player(a, m, true)}</div></div>`;
  }

  /* ---- Bedienung; true = erledigt ---- */
  const call = (a, svc, id, data) => a._call("media_player", svc, id, data);
  async function start(a, x) {
    const id = cur(a).id; a._say(tr("{0} wird gestartet", x.title));
    await call(a, "play_media", id, { media_content_id: x.media_content_id, media_content_type: x.media_content_type });
  }
  function click(a, act, d) {
    const m = cur(a), e = d.e, s = e && S(a)[e], locked = e && a._cfg.locked_entities.includes(e);
    if (/^m(prev|next|shuf|rep|mute|join)$/.test(act) && locked) { a._say(tr("Dieses Gerät ist in Easy-Home-Panel gesperrt")); return true; }
    switch (act) {
      case "mopen": if (locked) a._say(tr("Dieses Gerät ist in Easy-Home-Panel gesperrt")); else if (s) open(a, e); return true;
      case "mclose": close(a); return true;
      case "mselect": a._mv = { id: e, path: [], tab: a._mv?.tab || "queue", pick: true }; a._queue(); return true;
      case "mtab": m.tab = d.v; if (d.v === "queue") m.qKey = null; a._queue(); return true;
      case "mqplay": doQueue(a, m, d.v, "play"); return true;
      case "mfav": a._call("button", "press", d.v); a._say(tr("Zu den Favoriten hinzugefügt")); return true;
      case "mprev": call(a, "media_previous_track", e); return true;
      case "mnext": call(a, "media_next_track", e); return true;
      case "mshuf": call(a, "shuffle_set", e, { shuffle: !s.attributes.shuffle }); return true;
      case "mrep": call(a, "repeat_set", e, { repeat: { off: "all", all: "one", one: "off" }[s.attributes.repeat] || "all" }); return true;
      case "mmute": call(a, "volume_mute", e, { is_volume_muted: !s.attributes.is_volume_muted }); return true;
      case "msource": call(a, "select_source", m.id, { source: d.v }); return true;
      case "mjoin": members(S(a)[d.id]).includes(e) && members(S(a)[d.id]).length > 1 ? call(a, "unjoin", e) : call(a, "join", d.id, { group_members: [e] }); return true;
      case "mshelf": load(a, d.v ? { id: d.v, type: MA, title: SHELVES.find((x) => x[0] === d.v)[1] } : { title: tr("Auswahl") }, false); return true;
      case "mup": { const p = m.path.slice(0, -1), to = p.pop(); m.path = p; load(a, to); return true; }
      case "mpick": { const x = m.list[d.v]; if (x.can_expand) { if (m.found && !m.path.length) m.path = []; load(a, { id: x.media_content_id, type: x.media_content_type, title: x.title }); } else if (x.can_play) start(a, x); return true; }
      case "mplay": start(a, m.list[d.v]); return true;
      case "mstopall": { const l = all(a).filter((i) => visible(a, i) && playing(S(a)[i]) && !tvSound(S(a)[i]) && !a._cfg.locked_entities.includes(i)); if (l.length) call(a, "media_pause", l); return true; }
      case "mmore": { const id = m.id; close(a); a.dispatchEvent(new CustomEvent("hass-more-info", { bubbles: true, composed: true, detail: { entityId: id } })); return true; }
      case "pmode": { const p = { ...a._cfg.players }; if (d.v === auto(a, e)) delete p[e]; else p[e] = d.v; a._save({ players: p }); return true; }
    }
    return false;
  }
  function change(a, act, d, value) {
    if (act === "mseek") { const s = S(a)[d.e]; call(a, "media_seek", d.e, { seek_position: Math.round(Number(value) / 1000 * s.attributes.media_duration) }); return true; }
    if (act === "pmode") return click(a, act, { ...d, v: value });
    return false;
  }
  const submit = (a, form) => { if (form.dataset.form !== "msearch") return false; search(a, form.elements.q.value); return true; };

  /* ---- Einstellungen ---- */
  function page(a, { grp, text, pick }) {
    const E_ = E(a), ma = Object.keys(E_).some((i) => E_[i].platform === MA && i.startsWith("media_player.")), ids = all(a), n = Object.keys(twins(a._hass)).length;
    return [tr("Medien"), tr("Bestimme je Lautsprecher und Fernseher, wann er erscheint: in der Raumansicht, unter „Medien“ und in der Seitenleiste."),
      grp(tr("Music Assistant"), `<div class="sr"><span class="ic">${ico(ma ? "mdi:check-circle-outline" : "mdi:information-outline")}</span>${text(ma ? tr("Wird verwendet") : tr("Nicht gefunden"), ma ? (n ? tr("{0} {1} nur einmal", n, n === 1 ? tr("Lautsprecher war doppelt vorhanden und erscheint") : tr("Lautsprecher waren doppelt vorhanden und erscheinen")) : tr("Alle Lautsprecher sind eindeutig")) : tr("Easy-Home-Panel steuert die Lautsprecher direkt"))}</div>`,
        ma ? tr("Fällt Music Assistant aus, steuert Easy-Home-Panel die Lautsprecher direkt, dann ohne Playlists und Suche.") : tr("Mit Music Assistant kommen Playlists, Radiosender und die Suche dazu.")) +
      a._m.visible.filter((r) => r.own.some((i) => ids.includes(i))).map((r) => grp(r.name, r.own.filter((i) => ids.includes(i)).map((i) => pick(nameOf(a, i), now(S(a)[i])[0], "pm-" + i, [["an", tr("Immer")], ["aktiv", tr("Nur wenn etwas läuft")], ["aus", tr("Nie")]], mode(a, i), `data-act="pmode" data-e="${esc(i)}"`)).join(""))).join("") +
      (ids.length ? "" : grp("", "", tr("In deinen Räumen gibt es keinen Lautsprecher. Ordne ihn in Home Assistant einem Bereich mit Etage zu.")))];
  }
  const value = (a) => { const n = all(a).filter((i) => mode(a, i) === "an").length; return n === 1 ? tr("1 Lautsprecher") : n ? tr("{0} Lautsprecher", n) : tr("Keine"); };
  const playsAt = (a, id) => !!id && playing(S(a)[id]);
  /* Auswahl fuer Durchsagen bei Rauchalarm: [Entitaet, Name mit Raum, echter Lautsprecher].
     Doppelte Eintraege und nicht erreichbare Geraete fehlen, auf "Nie" gestellte ebenso. */
  const speakers = (a) => { const gone = dropped(a._hass); return Object.keys(S(a)).filter((i) => i.startsWith("media_player.") && E(a)[i] && !E(a)[i].hidden && !gone.has(i) && !DEAD.includes(S(a)[i].state) && S(a)[i].attributes.supported_features & 512 && a._cfg.players[i] !== "aus")
    .map((i) => { const n = S(a)[i].attributes.friendly_name || i, r = a._hass.areas?.[a._areaOf(i)]?.name; return [i, n, r && r !== n ? r : "", auto(a, i) === "an" || E(a)[i].platform === "fully_kiosk"]; }).sort((x, y) => y[3] - x[3] || x[1].localeCompare(y[1], LOC)); };
  return { speakers, has, shown, main, card, inRoom, group, brief, view, open, close, down, keydown, click, change, submit, page, value, visible, mode, playsAt, all };
}

export const MEDIA_CSS = `
/* Kompakter Player */
.mcard{background:var(--bg2);border-radius:20px;padding:10px 12px 4px}.mcard+.mcard{margin-top:10px}.mcard .mrow{display:flex;align-items:center;gap:4px}.mcard .who{flex:1;display:flex;align-items:center;gap:12px;min-width:0;text-align:left}.mcard .tx{min-width:0;flex:1}.mcard .tx b,.mcard .tx small{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.mcard .rb{background:none;box-shadow:none;--mdc-icon-size:28px}.mcard .rb ha-icon{width:28px;height:28px}.mcard .mcov{background:var(--card)}.mcard.on .mcov{color:var(--acc)}.mcard .mvol{min-height:36px}.mcard .mvol .rb{width:36px;height:36px;--mdc-icon-size:20px}.mcard .mvol .rb ha-icon{width:20px;height:20px}.mcard .mvol b{display:none}.mcard input[type=range]{height:36px;--bg2:var(--line)}
.mcov{width:48px;height:48px;flex:none;border-radius:10px;background:var(--bg2);display:grid;place-items:center;overflow:hidden;color:var(--mut)}.mcov img{width:100%;height:100%;object-fit:cover;display:block}
.mcard input[type=range]::-webkit-slider-runnable-track,.mpl input[type=range]::-webkit-slider-runnable-track{height:7px}.mcard input[type=range]::-moz-range-track,.mpl input[type=range]::-moz-range-track{height:7px}.mcard input[type=range]::-webkit-slider-thumb{width:18px;height:18px;margin-top:-5.5px}.mpl input[type=range]::-webkit-slider-thumb{width:28px;height:28px;margin-top:-10.5px;opacity:0}.mpl input[type=range]::-moz-range-thumb{opacity:0}
/* Grosser Player: eigene helle Schrift auf dunklem Grund, in der hellen und dunklen Ansicht gleich */
.mview{width:100%;height:100%;min-height:0;display:flex;flex-direction:column;gap:12px}.mspk{flex-wrap:nowrap;overflow-x:auto;scrollbar-width:none;flex:none}.mspk button{display:inline-flex;align-items:center;gap:8px;flex:none;white-space:nowrap}.mspk ha-icon{width:18px;height:18px;--mdc-icon-size:18px}
.mpl{--ink:#fff;--mut:#ffffffb8;--card:#ffffff21;--bg2:#ffffff2b;--line:#ffffff26;--acc:#fff;--on:#ffffffe6;--on-ink:#1d1a16;--sh:none;position:relative;isolation:isolate;overflow:hidden;color:var(--ink);background:#33413b;border-radius:28px;flex:1;min-height:0;display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:clamp(20px,4cqw,56px);padding:26px 30px}
.mbg{position:absolute;inset:0;z-index:-1;overflow:hidden;background:#33413b}.mbg img{position:absolute;left:50%;top:50%;width:120px;height:120px;object-fit:cover;filter:blur(18px) saturate(1.5);transform:translate(-50%,-50%) scale(20);will-change:transform}.mbg::after{content:"";position:absolute;inset:0;background:linear-gradient(#0008,#000a)}.mpl.nopic .mbg::after{background:radial-gradient(circle at 20% 0,#ffffff1f,#0000 60%),linear-gradient(#0000,#0006)}
.mleft,.mright{min-width:0;min-height:0;display:flex;flex-direction:column}.mart{flex:1 1 0;min-height:110px;container-type:size;display:grid;place-items:center start}.mpic{width:min(100cqw,100cqh);aspect-ratio:1;border-radius:14px;overflow:hidden;background:var(--card);display:grid;place-items:center;box-shadow:0 18px 44px #0006;--mdc-icon-size:84px}.mart ha-icon{width:84px;height:84px}.mart img{width:100%;height:100%;object-fit:cover;display:block}
.mtit{display:flex;align-items:center;gap:4px;margin-top:18px}.mtit .tx{flex:1;min-width:0}.mtit .tx b{display:block;font-size:22px;font-weight:680;line-height:1.25;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.mtit .tx small{font-size:17px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.mtit .tx .mroom{font-size:14px;margin-bottom:2px}.mpl .rb{background:none;box-shadow:none;color:var(--ink)}
.mpl:not(.big) .mroom{display:none}.mpos{margin-top:4px}.mpos.none{visibility:hidden}.mpos input{height:34px}.mpos div{display:flex;justify-content:space-between;font-size:13px;font-weight:600;color:var(--mut);font-variant-numeric:tabular-nums;margin-top:-6px}
.mkeys{display:flex;align-items:center;justify-content:center;gap:clamp(6px,3cqw,26px);margin:4px 0}.mkeys .rb{width:56px;height:56px;--mdc-icon-size:42px}.mkeys .rb ha-icon{width:42px;height:42px}.mkeys .play{width:72px;height:72px;--mdc-icon-size:62px}.mkeys .play ha-icon{width:62px;height:62px}.mkeys .rb[aria-pressed]{width:44px;height:44px;--mdc-icon-size:22px;opacity:.6}.mkeys .rb[aria-pressed] ha-icon{width:22px;height:22px}.mkeys .rb[aria-pressed=true]{opacity:1;background:var(--bg2)}.mkeys .rb:disabled{opacity:.35}
.mvol{display:flex;align-items:center;gap:8px;min-height:44px}.mvol .rb{background:none;box-shadow:none;flex:none}.mvol input{flex:1;min-width:0}.mvol b{min-width:3ch;text-align:end;font-variant-numeric:tabular-nums;font-weight:600;font-size:14px;color:var(--mut)}
.mtabs{flex-wrap:nowrap;overflow-x:auto;scrollbar-width:none;flex:none;margin-bottom:12px;padding-right:0}.mtabs .opt{flex:none}.mpl .opt.on{box-shadow:none}.mpl.big .mtabs{padding-right:52px}.mbody{flex:1;min-height:0;overflow-y:auto;scrollbar-width:none;padding-bottom:20px;-webkit-mask:linear-gradient(#000 calc(100% - 40px),#0000);mask:linear-gradient(#000 calc(100% - 40px),#0000)}.mx{position:absolute;right:22px;top:24px;z-index:2;--mdc-icon-size:32px}.mpl .mx{background:var(--bg2)}.mx ha-icon{width:32px;height:32px}
.mpl .hint{color:var(--mut)}.mfrom{color:var(--mut);font-size:14px;margin:0 0 6px}.mlist{list-style:none;margin:0;padding:0}.mlist li{display:flex;align-items:center;gap:8px;padding:5px 0;border-bottom:1px solid var(--line);position:relative}.mlist li:last-child{border:0}.mlist .who{flex:1;display:flex;align-items:center;gap:14px;min-width:0;min-height:48px;text-align:left}.mlist .tx{min-width:0}.mlist .tx b{display:block;font-weight:550;font-size:16px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.mlist .tx small{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.mgrip{width:44px;height:48px;display:grid;place-items:center;flex:none;color:var(--mut);touch-action:none;cursor:grab}.mq li.drag{z-index:2;background:#0007;border-radius:12px;border-color:#0000}
.msec+.msec{margin-top:22px}.msec h3{margin:0 0 8px}.mgv{margin-top:12px}.mgv small{color:var(--mut)}.mlib .add{margin:0 0 12px}.mlib .add input{background:var(--card);border-color:#0000;color:var(--ink)}.mlib .add input::placeholder{color:var(--mut)}.mlib .add .rb{background:var(--on);color:var(--on-ink)}.mhead{font-weight:650;margin:12px 0 6px}.mlib .mlist{margin-top:10px}.mlib .crumb{margin:10px 0 0 -6px}
.mpop.on{padding:22px;grid-template:minmax(0,1fr)/minmax(0,1fr)}.mpb{width:min(1180px,100%);height:min(820px,100%);display:flex;container:player/inline-size}.mview{container:player/inline-size}
/* Schmal: untereinander, die Seite scrollt als Ganzes */
@container player (max-width:699px){.mpl{display:block;flex:none;width:100%;padding:20px 18px;overflow:hidden}.mart{flex:none;container-type:inline-size;height:auto;min-height:0;place-items:center}.mpic{width:min(100cqw,340px)}.mright{margin-top:22px}.mtabs{gap:6px}.mtabs .opt{padding:0 13px;font-size:15px}.mbody{overflow:visible;-webkit-mask:none;mask:none;padding-bottom:0}.mpl.big{overflow-y:auto;height:100%;padding-top:64px}.mpl.big .mtabs{padding-right:0}.mx{right:14px;top:12px}}
.phone .mview{height:auto}.phone .mpop{padding:calc(8px + var(--st)) 8px calc(8px + env(safe-area-inset-bottom))}.phone .mpb{height:100%}
`;
