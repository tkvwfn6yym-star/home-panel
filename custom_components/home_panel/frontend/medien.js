/* ============================================================================
 * Home-Panel - Medien
 * Ist Music Assistant eingerichtet, steuert das Panel die Lautsprecher darueber. Derselbe
 * Lautsprecher kommt dann oft doppelt vor (z. B. als Sonos und als Music Assistant): twins()
 * findet die Paare an ihrer Kennung, das Original verschwindet. Faellt Music Assistant aus,
 * erscheint wieder das Original.
 *   Karte:    Titel, Bild, Wiedergabe, Lautstaerke (im Raum, unter "Medien" und in der Liste)
 *   Fenster:  grosses Bild, Fortschritt, Quelle, Gruppe, Musik auswaehlen und suchen
 * "a" ist immer das Panel (HomePanelApp), "H" sind Hilfen aus home-panel.js.
 * ========================================================================== */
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
  const SOURCES = { "music assistant queue": "Musik", tv: "Fernseher", "line-in": "Line-In", "line in": "Line-In" };
  const source = (x) => SOURCES[String(x).toLowerCase()] || x;
  const tvSound = (s) => /^tv/i.test(s.attributes.source || "") || s.attributes.app_id === "tv";
  function now(s) {                      // [Titel, Untertitel]
    const t = s.attributes; if (DEAD.includes(s.state)) return ["Nicht erreichbar", ""];
    if (!active(s)) return [s.state === "off" ? "Aus" : "Bereit", ""];
    if (tvSound(s)) return ["Fernsehton", ""];
    return [t.media_title || t.media_content_id?.split("/").pop() || "Wiedergabe", [t.media_artist, t.media_album_name].filter(Boolean).join(", ") || (t.media_channel || t.app_name || "")];
  }
  const pic = (s) => (active(s) && !tvSound(s) ? s.attributes.entity_picture_local || s.attributes.entity_picture || "" : "");
  const nameOf = (a, id) => { const r = a._roomOf(id); return label(a._hass, id, r) || r?.name || id; };
  // Im Raum selbst reicht der Geraetename, sonst steht der Raum davor
  const title = (a, id) => { const r = a._roomOf(id), n = nameOf(a, id); return !r || n.toLowerCase() === r.name.toLowerCase() ? r?.name || n : `${r.name}, ${n}`; };
  const cover = (s, big) => { const p = pic(s); return `<span class="mcov${big ? " big" : ""}">${p ? `<img src="${esc(p)}" alt="" loading="lazy">` : ico(tvSound(s) && active(s) ? "mdi:television" : active(s) ? "mdi:music" : s.attributes.device_class === "tv" ? "mdi:television" : "mdi:speaker")}</span>`; };
  const members = (s) => (Array.isArray(s?.attributes.group_members) ? s.attributes.group_members : []);
  const mates = (a, id) => members(S(a)[id]).filter((i) => i !== id && S(a)[i]);

  /* ---- Bedienteile ---- */
  const key = (act, id, icon, name, off, on) => `<button class="rb${on ? " on" : ""}" data-act="${act}" data-e="${esc(id)}" aria-label="${esc(name)}"${on == null ? "" : ` aria-pressed="${on}"`}${off ? " disabled" : ""}>${ico(icon)}</button>`;
  function volume(a, id, tag) {
    const s = S(a)[id], v = s.attributes.volume_level, off = s.attributes.is_volume_muted; if (v == null || !can(s, "volume")) return "";
    const n = Math.round(v * 100);
    return `<div class="mvol">${can(s, "mute") ? key("mmute", id, off ? "mdi:volume-off" : "mdi:volume-high", off ? "Ton einschalten" : "Stumm schalten", false, !!off) : ico("mdi:volume-high")}<input type="range" min="0" max="100" value="${n}" style="--v:${n}%" data-act="vol" data-e="${esc(id)}" aria-label="Lautstärke ${esc(tag || nameOf(a, id))}"><b>${n}</b></div>`;
  }
  const transport = (a, id, big) => { const s = S(a)[id], run = playing(s), tv = tvSound(s) && active(s);
    return `<div class="mkeys${big ? " big" : ""}">${big && can(s, "shuffle") ? key("mshuf", id, "mdi:shuffle-variant", "Zufällige Reihenfolge", tv, !!s.attributes.shuffle) : ""}${key("mprev", id, "mdi:skip-previous", "Zurück", !can(s, "prev") || !active(s) || tv)}<button class="rb play" data-act="m-play" data-e="${esc(id)}" aria-label="${run ? "Pause" : "Abspielen"}"${tv ? " disabled" : ""}>${ico(run ? "mdi:pause" : "mdi:play")}</button>${key("mnext", id, "mdi:skip-next", "Weiter", !can(s, "next") || !active(s) || tv)}${big && can(s, "repeat") ? key("mrep", id, s.attributes.repeat === "one" ? "mdi:repeat-once" : "mdi:repeat", "Wiederholen", tv, !!s.attributes.repeat && s.attributes.repeat !== "off") : ""}</div>`; };
  /* Karte eines Geraets; room = Raum, in dem sie steht (dann ohne Raumnamen) */
  function card(a, id, room) {
    const s = S(a)[id], [t, sub] = now(s), more = mates(a, id), lock = a._cfg.locked_entities.includes(id), n = room ? nameOf(a, id) : title(a, id);
    return `<article class="mcard${playing(s) ? " on" : ""}" data-key="mc-${esc(id)}"><button class="who" data-act="mopen" data-e="${esc(id)}">${cover(s)}<span class="tx"><small>${esc(n)}${more.length ? ` + ${more.length}` : ""}</small><b>${esc(t)}</b>${sub ? `<small>${esc(sub)}</small>` : ""}</span></button>
      ${DEAD.includes(s.state) || lock ? "" : transport(a, id) + volume(a, id)}</article>`;
  }
  const inRoom = (a, r) => r.of("media_player").filter((i) => visible(a, i));
  const order = (a, l) => [...l].sort((x, y) => active(S(a)[y]) - active(S(a)[x]) || title(a, x).localeCompare(title(a, y), "de"));
  function main(a) {                     // Ansicht "Medien": alle Raeume
    const l = order(a, all(a).filter((i) => visible(a, i))), run = l.filter((i) => playing(S(a)[i]) && !tvSound(S(a)[i]));
    return `<section class="mview" data-key="mview">${l.length ? `<div class="mgrid">${l.map((i) => card(a, i)).join("")}</div>` : `<p class="hint">Zurzeit ist kein Lautsprecher erreichbar.</p>`}${run.length > 1 ? `<button class="wide" data-act="mstopall">Alles anhalten</button>` : ""}</section>`;
  }
  const group = (a) => { const l = all(a).filter((i) => visible(a, i)); if (!l.length) return null; const on = l.filter((i) => playing(S(a)[i]));
    return ["media_player", on.length ? "mdi:music" : "mdi:speaker", on.length === 1 ? now(S(a)[on[0]])[0] : on.length ? `In ${on.length} Räumen läuft etwas` : "Nichts läuft", on.length === 1 ? title(a, on[0]) : "Medien", on.length, order(a, l)]; };
  const brief = (a, r) => { const i = r.loud("media_player").find((x) => visible(a, x) && playing(S(a)[x])); return i ? now(S(a)[i])[0] : ""; };      // Kurztext fuer Kachel und Raumliste

  /* ---- Fenster ---- */
  const clock = (x) => `${Math.floor(x / 60)}:${String(Math.floor(x % 60)).padStart(2, "0")}`;
  const position = (s) => { const t = s.attributes; if (!(t.media_duration > 0) || t.media_position == null) return null;
    const run = s.state === "playing" ? (Date.now() - new Date(t.media_position_updated_at)) / 1000 : 0; return Math.max(0, Math.min(t.media_duration, t.media_position + (run || 0))); };
  function open(a, id) {
    const f = a.shadowRoot.activeElement; a._mp = { id, path: [], back: f }; a._queue();
    clearInterval(a._mpT); a._mpT = setInterval(() => step(a), 1000);      // nur den Fortschritt bewegen, nicht alles neu zeichnen
    requestAnimationFrame(() => requestAnimationFrame(() => a.shadowRoot.querySelector('[data-act="mclose"]')?.focus()));
  }
  function close(a) { if (!a._mp) return; clearInterval(a._mpT); const b = a._mp.back; a._mp = null; b?.focus?.(); a._queue(); }
  function step(a) {
    const s = a._mp && S(a)[a._mp.id], el = a.shadowRoot.querySelector(".mpos"), p = s && position(s); if (!el || p == null) return;
    const r = el.querySelector("input"); if (!(r._hold > Date.now())) { const v = Math.round(p / s.attributes.media_duration * 1000); r.value = v; r.style.setProperty("--v", v / 10 + "%"); }
    el.querySelector("span").textContent = clock(p);
  }
  /* Bibliothek: bei Music Assistant feste Bereiche, sonst das, was der Lautsprecher selbst anbietet */
  const SHELVES = [["playlists", "Playlists"], ["radio", "Radio"], ["albums", "Alben"], ["artists", "Künstler"], ["tracks", "Titel"], ["podcasts", "Podcasts"]];
  async function load(a, item, push = true) {
    const m = a._mp; if (!m) return; const mine = m.req = (m.req || 0) + 1;
    m.path = push ? [...m.path, item] : [item]; m.list = null; m.found = null; m.err = ""; a._queue();
    try {
      const r = await a._hass.callWS({ type: "media_player/browse_media", entity_id: m.id, ...(item.id != null ? { media_content_id: item.id, media_content_type: item.type } : {}) });
      if (a._mp === m && m.req === mine) m.list = (r.children || []).filter((x) => x.media_class !== "app" || !isMA(a, m.id));
    } catch (e) { if (a._mp === m && m.req === mine) { m.list = []; m.err = e?.message || "unbekannter Fehler"; } }
    a._queue();
  }
  async function search(a, q) {
    const m = a._mp; if (!m || !q.trim()) return; const mine = m.req = (m.req || 0) + 1; m.path = []; m.list = null; m.found = q.trim(); m.err = ""; a._queue();
    try { const r = await a._hass.callWS({ type: "media_player/search_media", entity_id: m.id, search_query: q.trim() }); if (a._mp === m && m.req === mine) m.list = r.result || []; }
    catch (e) { if (a._mp === m && m.req === mine) { m.list = []; m.err = e?.message || "unbekannter Fehler"; } }
    a._queue();
  }
  const KIND = { artist: "Künstler", album: "Album", track: "Titel", playlist: "Playlist", music: "Musik", podcast: "Podcast", channel: "Sender", radio: "Sender", directory: "", app: "" };
  function library(a, id, s) {
    if (!can(s, "browse") && !can(s, "search")) return "";
    const m = a._mp, at = m.path[m.path.length - 1], ma = isMA(a, id), busy = (m.path.length || m.found) && !m.list;
    const rows = (m.list || []).slice(0, 200).map((x, n) => `<li data-key="ml-${n}-${esc(x.media_content_id)}"><button class="who" data-act="mpick" data-v="${n}">${x.thumbnail ? `<span class="mcov"><img src="${esc(x.thumbnail)}" alt="" loading="lazy"></span>` : `<span class="mcov">${ico(x.can_expand && !x.can_play ? "mdi:folder-music-outline" : "mdi:music-note")}</span>`}<span class="tx"><b>${esc(x.title)}</b>${KIND[x.media_class] && m.found ? `<small>${KIND[x.media_class]}</small>` : ""}</span>${x.can_expand ? ico("mdi:chevron-right") : ""}</button>${x.can_play ? `<button class="rb" data-act="mplay" data-v="${n}" aria-label="${esc(x.title)} abspielen">${ico("mdi:play")}</button>` : ""}</li>`).join("");
    return `<section class="dvc mlib" data-key="mlib"><h3>${ico("mdi:playlist-music-outline")}Musik auswählen</h3>${can(s, "search") ? `<form class="add" data-form="msearch"><input name="q" id="ms-q" type="search" maxlength="80" autocomplete="off" placeholder="Titel, Künstler, Album suchen" aria-label="Musik suchen" value=""><button class="rb" aria-label="Suchen">${ico("mdi:magnify")}</button></form>` : ""}
      ${ma ? `<div class="seg">${SHELVES.map(([k, n]) => `<button class="opt${m.path[0]?.id === k ? " on" : ""}" aria-pressed="${m.path[0]?.id === k}" data-act="mshelf" data-v="${k}">${n}</button>`).join("")}</div>` : m.path.length || m.found ? "" : `<button class="wide" data-act="mshelf" data-v="">Auswahl öffnen</button>`}
      ${m.path.length > 1 ? `<button class="link crumb" data-act="mup">${ico("mdi:chevron-left")}${esc(m.path[m.path.length - 2].title)}</button><p class="mhead">${esc(at.title)}</p>` : m.found ? `<p class="mhead">Gefunden zu „${esc(m.found)}“</p>` : ""}
      ${busy ? `<p class="hint">Wird geladen …</p>` : m.err ? `<p class="hint">Nicht geladen: ${esc(m.err)}</p>` : m.list ? (rows ? `<ul class="mlist">${rows}</ul>${m.list.length > 200 ? `<p class="hint">Die ersten 200 Einträge. Nutze die Suche für den Rest.</p>` : ""}` : `<p class="hint">Hier ist nichts vorhanden.</p>`) : ""}</section>`;
  }
  function together(a, id, s) {          // Lautsprecher zusammenschalten, nur innerhalb derselben Integration
    if (!can(s, "group")) return ""; const mine = members(s), lead = mine[0] || id, p = E(a)[id]?.platform;
    const o = all(a).filter((i) => i !== id && E(a)[i]?.platform === p && mode(a, i) === "an" && can(S(a)[i], "group") && !DEAD.includes(S(a)[i].state)); if (!o.length) return "";
    const in_ = mine.length > 1 ? mine.filter((i) => S(a)[i]) : [];
    return `<section class="dvc" data-key="mgrp"><h3>${ico("mdi:speaker-multiple")}Gemeinsam abspielen</h3><div class="seg">${o.map((i) => { const on = in_.includes(i); return `<button class="opt${on ? " on" : ""}" aria-pressed="${on}" data-act="mjoin" data-e="${esc(i)}" data-id="${esc(lead)}">${esc(title(a, i))}</button>`; }).join("")}</div>${in_.filter((i) => i !== id).map((i) => `<div class="mgv" data-key="mgv-${esc(i)}"><small>${esc(title(a, i))}</small>${volume(a, i, title(a, i))}</div>`).join("")}</section>`;
  }
  function view(a) {
    const m = a._mp, s = m && S(a)[m.id]; if (!s) return `<div class="pop"></div>`;
    const id = m.id, [t, sub] = now(s), dead = DEAD.includes(s.state), p = position(s), d = s.attributes.media_duration, src = s.attributes.source_list || [];
    return `<div class="pop on"><div class="pbox mpb" data-key="mp-${esc(id)}" role="dialog" aria-modal="true" aria-label="Medien ${esc(title(a, id))}"><header><div><h2>${esc(title(a, id))}</h2><small>${isMA(a, id) ? "über Music Assistant" : ""}</small></div><button class="rb" data-act="mclose" aria-label="Schließen">${ico("mdi:close")}</button></header>
      <div class="mnow">${cover(s, true)}<div class="tx"><b>${esc(t)}</b>${sub ? `<small>${esc(sub)}</small>` : ""}</div></div>
      ${dead ? "" : `${p != null && active(s) && !tvSound(s) ? `<div class="mpos"><input type="range" min="0" max="1000" value="${Math.round(p / d * 1000)}" style="--v:${p / d * 100}%" data-act="mseek" data-e="${esc(id)}" aria-label="Stelle im Titel"${can(s, "seek") ? "" : " disabled"}><div><span>${clock(p)}</span><span>${clock(d)}</span></div></div>` : ""}${transport(a, id, true)}${volume(a, id)}
      ${src.length > 1 ? `<section class="dvc" data-key="msrc"><h3>${ico("mdi:import")}Quelle</h3><div class="seg">${src.map((x) => `<button class="opt${s.attributes.source === x ? " on" : ""}" aria-pressed="${s.attributes.source === x}" data-act="msource" data-v="${esc(x)}">${esc(source(x))}</button>`).join("")}</div></section>` : ""}
      ${together(a, id, s)}${library(a, id, s)}`}
      <button class="wide" data-act="mmore">Mehr in Home Assistant</button></div></div>`;
  }

  /* ---- Bedienung; true = erledigt ---- */
  const call = (a, svc, id, data) => a._call("media_player", svc, id, data);
  async function start(a, x) {
    const id = a._mp.id; a._say(`${x.title} wird gestartet`);
    await call(a, "play_media", id, { media_content_id: x.media_content_id, media_content_type: x.media_content_type });
  }
  function click(a, act, d) {
    const m = a._mp, e = d.e, s = e && S(a)[e], locked = e && a._cfg.locked_entities.includes(e);
    if (/^m(prev|next|shuf|rep|mute|join)$/.test(act) && locked) { a._say("Dieses Gerät ist im Panel gesperrt"); return true; }
    switch (act) {
      case "mopen": if (locked) a._say("Dieses Gerät ist im Panel gesperrt"); else if (s) open(a, e); return true;
      case "mclose": close(a); return true;
      case "mprev": call(a, "media_previous_track", e); return true;
      case "mnext": call(a, "media_next_track", e); return true;
      case "mshuf": call(a, "shuffle_set", e, { shuffle: !s.attributes.shuffle }); return true;
      case "mrep": call(a, "repeat_set", e, { repeat: { off: "all", all: "one", one: "off" }[s.attributes.repeat] || "all" }); return true;
      case "mmute": call(a, "volume_mute", e, { is_volume_muted: !s.attributes.is_volume_muted }); return true;
      case "msource": call(a, "select_source", m.id, { source: d.v }); return true;
      case "mjoin": members(S(a)[d.id]).includes(e) && members(S(a)[d.id]).length > 1 ? call(a, "unjoin", e) : call(a, "join", d.id, { group_members: [e] }); return true;
      case "mshelf": load(a, d.v ? { id: d.v, type: MA, title: SHELVES.find((x) => x[0] === d.v)[1] } : { title: "Auswahl" }, false); return true;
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
    return ["Medien", "Welche Lautsprecher und Fernseher im Panel erscheinen. Gilt überall: in der Raumansicht, unter „Medien“ und auf der Statuskarte.",
      grp("Music Assistant", `<div class="sr"><span class="ic">${ico(ma ? "mdi:check-circle-outline" : "mdi:information-outline")}</span>${text(ma ? "Wird verwendet" : "Nicht gefunden", ma ? (n ? `${n} ${n === 1 ? "Lautsprecher war doppelt vorhanden und erscheint" : "Lautsprecher waren doppelt vorhanden und erscheinen"} nur einmal` : "Alle Lautsprecher sind eindeutig") : "Das Panel steuert die Lautsprecher direkt")}</div>`,
        ma ? "Fällt Music Assistant aus, steuert das Panel die Lautsprecher direkt. Playlists und Suche fehlen dann." : "Mit Music Assistant kommen Playlists, Radiosender und die Suche dazu.") +
      a._m.visible.filter((r) => r.own.some((i) => ids.includes(i))).map((r) => grp(r.name, r.own.filter((i) => ids.includes(i)).map((i) => pick(nameOf(a, i), now(S(a)[i])[0], "pm-" + i, [["an", "Immer"], ["aktiv", "Nur wenn etwas läuft"], ["aus", "Nie"]], mode(a, i), `data-act="pmode" data-e="${esc(i)}"`)).join(""))).join("") +
      (ids.length ? "" : grp("", "", "In deinen Räumen gibt es keinen Lautsprecher. Ordne ihn in Home Assistant einem Bereich mit Etage zu."))];
  }
  const value = (a) => { const n = all(a).filter((i) => mode(a, i) === "an").length; return n === 1 ? "1 Lautsprecher" : n ? `${n} Lautsprecher` : "Keine"; };
  const playsAt = (a, id) => !!id && playing(S(a)[id]);
  return { has, shown, main, card, inRoom, group, brief, view, open, close, click, change, submit, page, value, visible, mode, playsAt, all };
}

export const MEDIA_CSS = `
.mcard{display:grid;gap:10px;padding:14px 16px;background:var(--card);border-radius:24px;box-shadow:var(--sh)}.side .mcard{box-shadow:none;padding:6px 0;border-radius:0;background:none}.side .mcard+.mcard{border-top:1px solid var(--line);padding-top:14px}.mcard .who{display:flex;align-items:center;gap:12px;min-width:0;text-align:left}.mcard .tx b{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.mcov{width:56px;height:56px;flex:none;border-radius:14px;background:var(--bg2);display:grid;place-items:center;overflow:hidden;color:var(--mut)}.mcov img{width:100%;height:100%;object-fit:cover;display:block}.mcard.on .mcov{color:var(--acc)}
.mkeys{display:flex;align-items:center;justify-content:center;gap:10px}.mkeys .rb{background:var(--bg2);box-shadow:none}.mkeys .play{width:56px;height:56px;background:var(--acc);color:var(--card)}.mkeys .rb:disabled{opacity:.4}.mkeys .rb.on,.mvol .rb.on{background:var(--on);color:var(--on-ink)}.mkeys.big{gap:14px;margin:14px 0}.mkeys.big .play{width:68px;height:68px;--mdc-icon-size:34px}.mkeys.big .play ha-icon{width:34px;height:34px}.mcov.big ha-icon{width:44px;height:44px}
.mvol{display:flex;align-items:center;gap:10px;min-height:44px}.mvol .rb{background:none;box-shadow:none;flex:none}.mvol input{flex:1;min-width:0}.mvol b{min-width:2ch;text-align:end;font-variant-numeric:tabular-nums;font-weight:600;color:var(--mut)}
.mview{width:100%;align-self:start}.mgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(270px,1fr));gap:14px;align-items:start}.mview>.wide{margin-top:16px;background:var(--card);box-shadow:var(--sh)}
.mpb{width:min(520px,100%)}.mpb header small{color:var(--mut)}.mnow{display:flex;align-items:center;gap:16px}.mcov.big{width:112px;height:112px;border-radius:22px;background:var(--card);--mdc-icon-size:44px}.mnow .tx b{font-size:20px;line-height:1.25;white-space:normal;display:block}.mnow .tx small{white-space:normal}.mpos{margin-top:14px}.mpos input{width:100%}.mpos div{display:flex;justify-content:space-between;font-size:13px;color:var(--mut);font-variant-numeric:tabular-nums}
.mgv{margin-top:10px}.mpb>.dvc{margin-top:14px}.mpb>.wide{margin-top:14px}.mpb .mlib .add .rb{background:var(--acc);color:var(--card)}.mgv small{color:var(--mut)}.mlib .add{margin:10px 0}.mlist{list-style:none;margin:8px 0 0;padding:0}.mlist li{display:flex;align-items:center;gap:8px;border-top:1px solid var(--line);padding:6px 0}.mlist li:first-child{border:0}.mlist .who{flex:1;display:flex;align-items:center;gap:12px;min-width:0;min-height:48px;text-align:left}.mlist .mcov{width:44px;height:44px;border-radius:10px}.mlist .tx b{font-weight:600}.mlist .rb{background:var(--bg2);box-shadow:none}.mhead{font-weight:650;margin:10px 0 0}.mlib .crumb{margin:10px 0 0 -6px}
`;
