/* ============================================================================
 * Home-Panel - Editor: Raum einrichten und Grundriss je Etage
 * Bedienung: antippen waehlt aus, ziehen verschiebt. Gespeichert wird beim
 * Loslassen, "Rueckgaengig" in der Kopfzeile nimmt jeden Schritt zurueck.
 * a = Panel, H = Hilfen aus home-panel.js, UI = Bausteine der Einstellungsseite
 * ========================================================================== */
export function makeEditor(H, UI) {
  const { esc, ico, R } = H, { grp, text, select } = UI;
  const roomBy = (a, id) => a._m.rooms.find((r) => r.area_id === id);
  const look = (a, id) => R.lookOf(roomBy(a, id), a._cfg.looks[id]);
  const withLook = (a, id, part) => ({ looks: { ...a._cfg.looks, [id]: { ...a._cfg.looks[id], ...part } } });
  const meter = (n) => `${(n * R.UNIT).toLocaleString("de-DE", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} m`;
  const btn = (act, icon, t, extra = "") => `<button class="chip" data-act="${act}" ${extra}>${ico(icon)}${t}</button>`;
  const step = (id, k, name, v) => `<div class="sr">${text(name, "")}<button class="rb" data-act="esize" data-id="${esc(id)}" data-k="${k}" data-v="-1" aria-label="${name} kleiner"${v <= 4 ? " disabled" : ""}>${ico("mdi:minus")}</button><b class="set">${meter(v)}</b><button class="rb" data-act="esize" data-id="${esc(id)}" data-k="${k}" data-v="1" aria-label="${name} größer"${v >= 30 ? " disabled" : ""}>${ico("mdi:plus")}</button></div>`;

  /* ---- Seite "Raum einrichten" ---- */
  function roomPage(a, id) {
    const r = roomBy(a, id); if (!r) return null;
    const l = look(a, id), info = a._info(r), s = a._sel, places = R.openingPlaces(l, info), e = esc(id);
    const it = typeof s === "number" ? l.items[s] : null, op = places[s] ? s : null;
    const tools = it ? `<b>${esc(R.ITEMS[it.t][0])}</b>${btn("erot", "mdi:rotate-right", "Drehen", `data-id="${e}"`)}${btn("ecopy", "mdi:content-copy", "Kopieren", `data-id="${e}"`)}${btn("edel", "mdi:delete-outline", "Entfernen", `data-id="${e}"`)}
        <div class="cols">${Object.entries(R.COLORS).map(([c, n]) => { const on = (it.c || R.ITEMS[it.t][3]) === c; return `<button class="sq${on ? " on" : ""}" aria-label="${n}" title="${n}" aria-pressed="${on}" style="background:var(--f-${c}-1)" data-act="ecol" data-id="${e}" data-v="${c}"></button>`; }).join("")}</div>`
      : op ? `<b>${R.OPS[op]}</b>${btn("eside", "mdi:swap-horizontal", "Andere Wand", `data-id="${e}"`)}${btn("ehide", "mdi:eye-off-outline", "Nicht zeigen", `data-id="${e}"`)}`
      : `<p class="hint">Möbel, Fenster oder Tür antippen und ziehen.</p>`;
    const missing = l.wall === "keine" ? [] : Object.keys(R.OPS).filter((k) => !places[k]);
    const cat = R.ITEM_GROUPS[a._cat] ? a._cat : Object.keys(R.ITEM_GROUPS)[0];
    return [`${r.name} einrichten`, "", `<div class="ed" data-key="ed-${e}"><div class="stage" data-id="${e}">${R.roomPicture(id + "_ed", l, info, { edit: true, sel: it ? s : op })}</div><div class="tools">${tools}</div></div>` +
      grp("Hinzufügen", `<div class="cats">${Object.keys(R.ITEM_GROUPS).map((k) => `<button class="opt${k === cat ? " on" : ""}" aria-pressed="${k === cat}" data-act="ecat" data-v="${esc(k)}">${esc(k)}</button>`).join("")}</div>
        <div class="picks">${R.ITEM_GROUPS[cat].map((t) => `<button data-key="pk-${t}" data-act="eadd" data-id="${e}" data-v="${t}">${R.itemPreview(t)}<span>${esc(R.ITEMS[t][0])}</span></button>`).join("")}</div>` +
        (missing.length ? `<div class="cats">${missing.map((k) => `<button class="opt" data-act="eshow" data-id="${e}" data-v="${k}">${R.OPS[k]} zeigen</button>`).join("")}</div>` : "")) +
      grp("Raum", step(id, "w", "Länge der rechten Wand", l.w) + step(id, "d", "Länge der linken Wand", l.d) +
        select("Boden", "", "ef-" + id, Object.entries(R.FLOORS).map(([k, v]) => [k, v[0]]), l.floor, `data-act="elook" data-id="${e}" data-k="floor"`) +
        select("Wände", "", "ew-" + id, Object.entries(R.WALLS), l.wall, `data-act="elook" data-id="${e}" data-k="wall"`), "Die Maße gelten auch für den Grundriss in der Hausansicht.") +
      grp("Vorlage", select("Einrichtung übernehmen", "Ersetzt Möbel, Boden und Wände", "et-" + id, [["", "Auswählen"], ...Object.entries(R.TEMPLATES).map(([k, v]) => [k, v[0]])], "", `data-act="etpl" data-id="${e}"`)) +
      (a._cfg.looks[id] ? `<button class="wide" data-act="ereset" data-id="${e}">Auf Vorgabe zurücksetzen</button>` : "")];
  }

  /* ---- Seite "Grundriss" einer Etage ---- */
  const floorRooms = (a, fid) => a._m.floors.find((f) => f.floor_id === fid)?.rooms || [];
  const looksOf = (a, rooms) => Object.fromEntries(rooms.map((r) => [r.area_id, look(a, r.area_id)]));
  const layout = (a, fid) => { const rs = floorRooms(a, fid); return R.layoutFloor(rs, looksOf(a, rs), a._cfg.plan); };
  function planPage(a, fid) {
    const f = a._m.floors.find((x) => x.floor_id === fid); if (!f) return null;
    const pos = layout(a, fid), s = f.rooms.some((r) => r.area_id === a._sel) ? a._sel : null, l = s && look(a, s);
    const pic = R.floorPicture(f.rooms.map((r) => ({ id: r.area_id, name: r.name, note: "", look: look(a, r.area_id), info: {} })), pos, { edit: true, sel: s, box: a._drag?.box, fit: [a._phone ? (a._w || 390) - 60 : 620, a._phone ? 400 : 480] }, esc);
    a._box = pic.box;
    const hit = f.rooms.some((r) => f.rooms.some((q) => q !== r && R.overlaps(pos[r.area_id], pos[q.area_id])));
    return [`Grundriss ${f.name}`, "Räume ziehen, bis sie wie in deiner Wohnung liegen. Sie rasten an ihren Nachbarn ein.",
      `<div class="ed" data-key="pl-${esc(fid)}"><div class="stage big" data-id="${esc(fid)}">${pic.svg}</div><div class="tools">${s ? `<b>${esc(roomBy(a, s).name)}</b>${btn("spage", "mdi:sofa-outline", "Einrichten", `data-id="raeume/${esc(s)}/bild"`)}` : `<p class="hint">Raum antippen, um seine Größe zu ändern.</p>`}</div></div>` +
      (hit ? `<p class="warn">${ico("mdi:alert-outline")}Die markierten Räume überlappen sich.</p>` : "") +
      (s ? grp(roomBy(a, s).name, step(s, "w", "Länge der rechten Wand", l.w) + step(s, "d", "Länge der linken Wand", l.d)) : "") +
      (f.rooms.some((r) => a._cfg.plan[r.area_id]) ? `<button class="wide" data-act="preset" data-id="${esc(fid)}">Automatisch anordnen</button>` : "")];
  }
  // Etagen, die im Haus stehen: eigene Auswahl, sonst alle ueber der Ebene 0 (ohne Aussenbereich)
  const houseFloors = (a) => { const own = a._cfg.house_floors.filter((i) => a._m.floors.some((f) => f.floor_id === i)), F = a._m.floors;
    const auto = F.filter((f) => (f.level ?? 1) > 0); return own.length ? F.filter((f) => own.includes(f.floor_id)) : auto.length ? auto : F; };

  /* ---- Tasten ---- */
  function click(a, act, d) {
    const { id, k, v } = d;
    if (!/^(e(rot|copy|del|col|side|hide|cat|add|show|size|reset)|preset|hfloor)$/.test(act)) return false;
    if (act === "ecat") { a._cat = v; a._queue(); return true; }
    if (act === "hfloor") { const x = houseFloors(a).map((f) => f.floor_id), n = x.includes(id) ? x.filter((i) => i !== id) : [...x, id]; if (n.length) a._save({ house_floors: n }); else a._say("Mindestens eine Etage bleibt sichtbar"); return true; }
    if (act === "preset") { const p = { ...a._cfg.plan }; for (const r of floorRooms(a, id)) delete p[r.area_id]; a._save({ plan: p }); return true; }
    if (act === "ereset") { const x = { ...a._cfg.looks }; delete x[id]; a._sel = null; a._save({ looks: x }); return true; }
    const l = look(a, id), s = a._sel, put = (part) => a._save(withLook(a, id, part));
    const edit = (fn) => put({ items: l.items.map((it, i) => (i === s ? R.clampItem(fn(it), l) : it)) });
    switch (act) {
      case "erot": edit((it) => { const [w, h] = R.sizeOf(it), n = { ...it, r: (it.r + 1) % 4 }; return { ...n, x: Math.round((it.x + (w - h) / 2) * 2) / 2, y: Math.round((it.y + (h - w) / 2) * 2) / 2 }; }); break;   // um die Mitte drehen
      case "ecol": edit((it) => ({ ...it, c: v })); break;
      case "ecopy": if (l.items.length < 60) { put({ items: [...l.items, R.clampItem({ ...l.items[s], x: l.items[s].x + 1, y: l.items[s].y + 1 }, l)] }); a._sel = l.items.length; } break;
      case "edel": a._sel = null; put({ items: l.items.filter((_, i) => i !== s) }); break;
      case "eadd": {
        if (l.items.length >= 60) { a._say("Mehr als 60 Möbel passen nicht in einen Raum"); break; }
        const it = { t: v, x: 0, y: 0, r: 0 }, [w, h] = R.sizeOf(it), busy = l.items.map((i) => { const [p, q] = R.sizeOf(i); return { ...i, w: p, d: q }; });
        let spot = null;                 // freien Platz suchen, sonst in die Mitte
        for (let y = 0; y <= l.d - h && !spot; y += .5) for (let x = 0; x <= l.w - w && !spot; x += .5) if (!busy.some((b) => R.overlaps(b, { x, y, w, d: h }))) spot = { x, y };
        put({ items: [...l.items, R.clampItem({ ...it, ...(spot || { x: (l.w - w) / 2, y: (l.d - h) / 2 }) }, l)] }); a._sel = l.items.length;
        requestAnimationFrame(() => requestAnimationFrame(() => a.shadowRoot.querySelector(".ed")?.scrollIntoView({ block: "nearest", behavior: "smooth" })));   // neues Moebel zeigen
        break;
      }
      case "eside": { const p = R.openingPlaces(l, a._info(roomBy(a, id)))[s]; put({ [s]: [p.side === "l" ? "r" : "l", p.at] }); break; }
      case "ehide": a._sel = null; put({ [s]: ["-", 0] }); break;
      case "eshow": put({ [v]: ["r", v === "inner" ? .9 : 3.5] }); a._sel = v; break;
      case "esize": {
        const n = Math.max(4, Math.min(30, l[k] + Number(v))), part = withLook(a, id, { [k]: n });
        if (a._cfg.looks[id]?.items) part.looks[id].items = l.items.map((i) => R.clampItem(i, { ...l, [k]: n }));
        a._save(part); break;
      }
    }
    return true;
  }
  function change(a, act, d, value) {
    if (act === "elook") { a._save(withLook(a, d.id, { [d.k]: value })); return true; }
    if (act === "etpl") {
      if (!value) return true;
      const t = R.templateLook(value), o = look(a, d.id); a._sel = null;
      a._save(withLook(a, d.id, { floor: t.floor, wall: t.wall, items: t.items.map((i) => R.clampItem(i, o)) })); return true;
    }
    return false;
  }

  /* ---- Ziehen mit Finger oder Maus ---- */
  function down(a, ev) {
    const g = ev.target.closest?.("[data-drag]"), stage = ev.target.closest?.(".stage");
    if (!g) { if (stage && a._sel != null) { a._sel = null; a._queue(); } return; }
    if (ev.button || a._drag) return;
    ev.preventDefault();
    const kind = g.dataset.drag, id = kind === "item" ? Number(g.dataset.id) : g.dataset.id, room = stage.dataset.id;
    const z = g.ownerSVGElement.getScreenCTM().a, D = a._drag = { kind, id, room, z, x: ev.clientX, y: ev.clientY, pid: ev.pointerId, old: a._cfg };
    a._sel = id;
    if (kind === "room") { D.pos = layout(a, room); D.box = a._box; }
    else { D.look = look(a, room); if (kind === "op") D.op = R.openingPlaces(D.look, a._info(roomBy(a, room)))[id]; }
    try { a.setPointerCapture(ev.pointerId); } catch { /* aeltere Browser */ }
    a._queue();
  }
  function move(a, ev) {
    const D = a._drag; if (!D || ev.pointerId !== D.pid) return;
    const dx = (ev.clientX - D.x) / D.z, dy = (ev.clientY - D.y) / D.z;
    if (!D.on && Math.hypot(ev.clientX - D.x, ev.clientY - D.y) < 5) return;       // Antippen ist noch kein Ziehen
    D.on = true;
    const half = (n) => Math.round(n * 2) / 2, [mx, my] = R.unproject(dx, dy);
    let part;
    if (D.kind === "item") part = withLook({ _cfg: D.old }, D.room, { items: D.look.items.map((it, i) => i === D.id ? R.clampItem({ ...it, x: half(it.x + mx), y: half(it.y + my) }, D.look) : it) });
    else if (D.kind === "op") { const len = (D.op.side === "l" ? D.look.d : D.look.w) - D.op.w - .2; part = withLook({ _cfg: D.old }, D.room, { [D.id]: [D.op.side, Math.max(.2, Math.min(len, half(D.op.at + R.alongWall(D.op.side, dx))))] }); }
    else {
      const me = { ...D.pos[D.id] }; me.x = Math.round(me.x + mx); me.y = Math.round(me.y + my);
      for (const [k, s] of [["x", "w"], ["y", "d"]]) {     // an den Kanten der Nachbarn einrasten
        let best = 1.6, to = me[k];
        for (const [i, q] of Object.entries(D.pos)) if (i !== D.id) for (const e of [q[k], q[k] + q[s], q[k] - me[s], q[k] + q[s] - me[s]]) if (Math.abs(e - me[k]) < best) { best = Math.abs(e - me[k]); to = e; }
        me[k] = Math.max(-60, Math.min(200, to));
      }
      part = { plan: { ...D.old.plan, ...Object.fromEntries(Object.entries({ ...D.pos, [D.id]: me }).map(([i, q]) => [i, [q.x, q.y]])) } };
    }
    D.part = part; a._cfg = { ...a._cfg, ...part }; a._resetIdle(); a._queue();
  }
  function up(a, ev) {
    const D = a._drag; if (!D || ev.pointerId !== D.pid) return;
    a._drag = null;
    if (D.part) {
      a._cfg = { ...a._cfg, looks: D.old.looks, plan: D.old.plan };              // alter Stand fuer "Rueckgaengig"
      if (ev.type !== "pointercancel") a._save(D.part);
    }
    a._queue();
  }
  return { roomPage, planPage, houseFloors, layout, look, click, change, down, move, up };
}

export const EDITOR_CSS = `
.ed{background:var(--card);border-radius:22px;box-shadow:var(--sh);overflow:hidden;margin-bottom:22px}.stage{padding:14px;background:var(--bg2);user-select:none;-webkit-user-select:none}.stage svg{height:min(46vh,420px);touch-action:none}.stage.big svg{height:min(58vh,560px)}
.mv{cursor:grab;touch-action:none}.picked{stroke:var(--acc);stroke-width:2.4;stroke-linejoin:round;fill-opacity:0}.picked.bad{stroke:#c23b22}.tools{display:flex;flex-wrap:wrap;align-items:center;gap:8px;padding:12px 16px;min-height:69px}.tools b{margin-inline-end:6px}.tools .hint{margin:0}.tools .chip{background:var(--bg2);box-shadow:none}.cols{display:flex;flex-wrap:wrap;gap:8px;flex-basis:100%;padding:4px 2px}
.cats{display:flex;gap:8px;overflow-x:auto;padding:14px 16px 6px;scrollbar-width:none}.cats .opt{flex:none}.picks{display:grid;grid-template-columns:repeat(auto-fill,minmax(112px,1fr));gap:8px;padding:8px 16px 16px}.picks button{display:grid;gap:6px;justify-items:center;padding:10px 6px;border-radius:16px;background:var(--bg);text-align:center;font-size:14px;font-weight:600;line-height:1.2;grid-template-rows:56px auto;hyphens:auto;overflow-wrap:break-word}.picks span{max-width:100%}.spage>.warn{margin:-8px 6px 18px}.picks svg{height:56px}
.house{flex:1;min-height:0;display:flex;flex-direction:column;gap:4px;overflow-y:auto}.house.flat{flex-direction:row}.hf{flex:1 1 0;min-height:0;min-width:0;position:relative;display:flex}.hf>button{position:absolute;left:4px;top:4px;z-index:1}.hf svg{height:100%;width:100%}.hr{cursor:pointer;outline:none}.hr:focus-visible .plank{stroke:var(--acc);stroke-width:2}
.lbl{font-size:var(--ls,11px);font-weight:700;text-anchor:middle;fill:var(--ink);stroke:var(--card);stroke-width:3.5px;stroke-linejoin:round;paint-order:stroke;pointer-events:none}.nt{font-weight:600;font-size:.88em;fill:var(--mut)}.nt.wn{fill:var(--warnc)}.phone .house{gap:18px;overflow:visible}.phone .hf{flex:none;display:block}.phone .hf>button{position:static;margin-bottom:4px}.phone .stage svg{height:auto;max-height:46vh}
.tiny{gap:10px!important}.phone .tiny .btns{display:flex;left:6px;right:6px;top:6px;justify-content:center}.phone .tiny .lamp{width:42px;height:42px}.phone .tiny .open{padding:52px 9px 10px}.phone .tiny .cap{display:block}.phone .tiny .cap b{display:block;font-size:14px;white-space:normal;hyphens:auto;line-height:1.2}.phone .tiny .temp{position:static}.phone .tiny .tile svg{height:84px;min-height:0;margin-top:4px}.tablet .tiny .cap{display:block}.tablet .tiny .cap b{display:block;font-size:15px;white-space:normal;hyphens:auto;line-height:1.2}.phone .tiny .sub{font-size:13px}.phone .hf svg{height:auto}
`;
