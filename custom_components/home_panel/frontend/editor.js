/* ============================================================================
 * Easy-Home-Panel - Editor: Raum einrichten und Grundriss je Etage
 * Bedienung: antippen waehlt aus, ziehen verschiebt. Gespeichert wird beim
 * Loslassen, "Rueckgaengig" in der Kopfzeile nimmt jeden Schritt zurueck.
 * a = Panel, H = Hilfen aus home-panel.js, UI = Bausteine der Einstellungsseite
 * ========================================================================== */
import { tr, LOC } from "./texte.js?v=0.63.0";
export function makeEditor(H, UI) {
  const { esc, ico, R } = H, { grp, text, select, pick, swatch, drop } = UI;
  const roomBy = (a, id) => a._m.rooms.find((r) => r.area_id === id);
  const look = (a, id) => R.lookOf(roomBy(a, id), a._cfg.looks[id]);
  const withLook = (a, id, part) => ({ looks: { ...a._cfg.looks, [id]: { ...a._cfg.looks[id], ...part } } });
  const meter = (n) => `${(n * R.UNIT).toLocaleString(LOC, { minimumFractionDigits: 1, maximumFractionDigits: 1 })} m`;
  const btn = (act, icon, t, extra = "") => `<button class="chip" data-act="${act}" ${extra}>${ico(icon)}${t}</button>`;

  /* ---- Seite "Raum einrichten" ----
   * a._sel: Zahl = Moebel, "op3" = Fenster/Tuer, "wall2" = Wand */
  const selected = (a, kind) => typeof a._sel === "string" && a._sel.startsWith(kind) ? Number(a._sel.slice(kind.length)) : -1;
  const opsNow = (a, id, l = look(a, id)) => R.opsOf(l, a._info(roomBy(a, id)));
  const isContact = (a, i) => H.kindOf(a._hass, i) === "binary_sensor";
  function contactList(a, r) {           // erst der eigene Raum, dann alle anderen
    const S = a._hass.states, own = r.of("binary_sensor"), rest = a._m.rooms.filter((q) => q !== r).flatMap((q) => q.of("binary_sensor").filter((i) => q.own.includes(i)).map((i) => [i, `${q.name}: ${H.label(a._hass, i, q)}`]));
    return [["", tr("Kein Sensor")], ...own.filter((i) => S[i]).map((i) => [i, H.label(a._hass, i, r)]), ...rest];
  }
  // Mass in Metern: Tasten in Schritten von 0,1 m, die Zahl laesst sich auch direkt eintippen
  const measure = (id, k, name, sub, v, lo, hi, act = "osize", set = "om") => { const n = v.toFixed(1), t = (d, icon, w) => `<button class="rb" data-act="${act}" data-id="${id}" data-k="${k}" data-v="${d}" aria-label="${name} ${w}"${d < 0 ? (v <= lo + .01 ? " disabled" : "") : v >= hi - .01 ? " disabled" : ""}>${ico(icon)}</button>`;
    return `<div class="sr">${text(name, sub)}${t(-.1, "mdi:minus", tr("kleiner"))}<label class="mtr"><input type="number" inputmode="decimal" step="0.1" min="${lo.toFixed(1)}" max="${hi.toFixed(1)}" value="${n}" data-act="${set}" data-id="${id}" data-k="${k}" aria-label="${tr("{0} in Metern", name)}"/>m</label>${t(.1, "mdi:plus", tr("größer"))}</div>`; };
  const toM = (n) => Math.round(n * R.UNIT * 10) / 10, toU = (m) => R.dm(m / R.UNIT);
  const wallSizes = (id, l) => measure(esc(id), "w", tr("Länge der rechten Wand"), "", toM(l.w), toM(R.MIN), toM(R.MAX), "esize", "esm") + measure(esc(id), "d", tr("Länge der linken Wand"), "", toM(l.d), toM(R.MIN), toM(R.MAX), "esize", "esm");
  // Hoehe eines Raums im Grundriss: schnell in Etagen oder genau in Metern
  const liftBox = (id, l) => { const v = l.lift || 0, e = esc(id); return pick(tr("Lage"), tr("Hebt den Raum im Bild der Etage an, zum Beispiel das Dach über den Balkon"), "li-" + id, [[0, tr("Auf dem Boden")], [3, tr("Eine Etage höher")], [6, tr("Zwei Etagen höher")]], [0, 3, 6].includes(v) ? v : null, `data-act="eliftp" data-id="${e}"`) +
    measure(e, "lift", tr("Höhe über dem Boden"), "", v, 0, R.LIFT_MAX, "elift", "eliftm") + (v ? pick(tr("Darunter"), "", "lb-" + id, [[1, tr("Hauswand")], [0, tr("Nichts")]], R.baseOf(l) ? 1 : 0, `data-act="ebase" data-id="${e}"`) : ""); };
  // Aktuelle Masse eines Fensters oder einer Tuer in Metern, p = Abstand zur hinteren Ecke
  const opMeters = (o, l) => { const p = R.placeOp(o, l), { u, h } = R.opHeight(o), W = p.q.b - p.q.a, r = (n) => Math.round(n * R.UNIT * 10) / 10; return { w: r(p.w), p: r(p.a - p.q.a), h, u, maxW: Math.min(6, Math.floor(W * R.UNIT * 10) / 10), maxP: Math.max(0, r(W - p.w)) }; };
  function sizeOp(a, id, k, value) {     // k = w Breite, p Abstand, h Hoehe, u Unterkante
    const l = look(a, id), on = selected(a, "op"), lim = (n, lo, hi) => Math.round(Math.max(lo, Math.min(hi, n)) * 10) / 10;
    if (!Number.isFinite(value)) { a._queue(); return; }
    a._save(withLook(a, id, { rad: 1, ops: opsNow(a, id, l).map((o, i) => {
      const p = R.placeOp(o, l), m = opMeters(o, l), n = { ...o, ...R.wallPoint(p.q, p.t), w: p.w }; if (i !== on) return n;
      if (k === "h") return { ...n, h: lim(value, .3, R.ROOM_H - m.u) };
      if (k === "u") { const u = lim(value, 0, R.ROOM_H - .3); return { ...n, u, h: lim(m.h, .3, R.ROOM_H - u) }; }
      const w = k === "w" ? lim(value, .3, m.maxW) : m.w, at = k === "p" ? lim(value, 0, m.maxP) : Math.min(m.p, Math.max(0, m.maxP + m.w - w));      // die hintere Kante bleibt stehen
      return { ...n, w: w / R.UNIT, ...R.wallPoint(p.q, p.q.a + (at + w / 2) / R.UNIT) };
    }) }));
  }
  // Raeume derselben Etage und der Sensor ihrer Zimmertuer
  const near = (a, r) => a._m.visible.filter((q) => q !== r && q.floor_id === r.floor_id);
  const doorOf = (a, q) => q.of("binary_sensor").find((i) => a._openKind(i) === "zimmertuer") || "";
  function roomPage(a, id) {
    const r = roomBy(a, id); if (!r) return null;
    const l = look(a, id), info = a._info(r), e = esc(id), G = R.geometry(l), ops = R.opsOf(l, info), none = l.wall === "keine";
    const it = typeof a._sel === "number" ? l.items[a._sel] : null, on = none ? -1 : selected(a, "op"), op = ops[on], wn = none ? -1 : selected(a, "wall"), wall = G.walls[wn], shape = R.shapeOf(l);
    let tools = `<p class="hint">${tr("Tippe auf Möbel, Fenster, Tür, Wand oder Person und ziehe sie an ihren Platz.")}</p>`, extra = "";
    const paints = Object.entries(R.COLORS).map(([k, n]) => [k, n, `var(--f-${k}-1)`]), walls = Object.entries(R.WALLS).filter(([k]) => k !== "keine").map(([k, n]) => [k, n, `var(--wl-${k})`]);
    if (a._sel === "man0") tools = `<b>${tr("Person")}</b>${l.man ? btn("mreset", "mdi:auto-fix", tr("Automatisch"), `data-id="${e}"`) : ""}<p class="hint">${tr("Erscheint, sobald Bewegung oder Präsenz erkannt wird.")}</p>`;
    else if (it) {
      tools = `<b>${esc(R.ITEMS[it.t][0])}</b>${btn("erot", "mdi:rotate-right", tr("Drehen"), `data-id="${e}"`)}${btn("ecopy", "mdi:content-copy", tr("Kopieren"), `data-id="${e}"`)}${btn("edel", "mdi:delete-outline", tr("Entfernen"), `data-id="${e}"`)}`;
      const lamp = R.LIGHTS.includes(it.t);
      if (lamp) extra += select(tr("Art"), "", "ia-" + id, R.LIGHTS.map((k) => [k, R.ITEMS[k][0]]), it.t, `data-act="eart" data-id="${e}"`);
      if (it.t !== "pvrow") extra += swatch(lamp ? tr("Farbe der Leuchte") : tr("Farbe"), lamp ? tr("Sichtbar, solange die Lampe aus ist") : "", "ic-" + id, paints, it.c || R.ITEMS[it.t][3], `data-act="ecol" data-id="${e}" data-k="c"`, "#b0a08a");
      const sec = R.secondOf(it.t); if (sec) extra += swatch(sec.name, "", "ic2-" + id, paints, it.c2 || sec.std, `data-act="ecol" data-id="${e}" data-k="c2"`, "#b0a08a");      // z. B. Arbeitsplatte, Fronten, Kissen
      if (R.canSize(it.t)) { const m = R.itemMeters(it), own = ["iw", "id", "ih", "iz"].some((k) => it[k] != null);
        extra += measure(e, "iw", tr("Breite"), "", m.iw, .1, 6, "eown", "eownm") + (R.LONG.includes(it.t) ? "" : measure(e, "id", tr("Tiefe"), "", m.id, .1, 6, "eown", "eownm")) + (it.t === "pvrow" ? "" : measure(e, "ih", tr("Höhe"), tr("2,5 m entspricht der Raumhöhe"), m.ih, .1, 2.5, "eown", "eownm")) +
          measure(e, "iz", tr("Abstand zum Boden"), tr("0 = steht auf dem Boden"), m.iz, 0, 2.3, "eown", "eownm") + (own ? `<button class="sr go2" data-act="eown0" data-id="${e}">${text(tr("Normale Größe"), tr("Eigene Maße entfernen"))}${ico("mdi:restore")}</button>` : ""); }
      if (R.TVS.includes(it.t)) {      // Fernseher und Ambilight als ein Moebel
        const amb = R.AMBI.includes(it.t), S = a._hass.states, put = (k) => `data-act="tvset" data-id="${e}" data-k="${k}"`, tag = (q, i) => (q === r.area_id ? "" : `${a._hass.areas[q]?.name || tr("Ohne Raum")}: `) + (S[i].attributes.friendly_name || i);
        const src = Object.keys(S).filter((i) => (i.startsWith("media_player.") || (i.startsWith("sensor.") && S[i].attributes.device_class === "power")) && !a._hass.entities[i]?.hidden && a._areaOf(i)).sort((x, y) => (a._areaOf(y) === r.area_id) - (a._areaOf(x) === r.area_id) || /tv|fernseh/i.test(tag("", y)) - /tv|fernseh/i.test(tag("", x)) || tag(a._areaOf(x), x).localeCompare(tag(a._areaOf(y), y), LOC));
        extra = pick(tr("Platz"), "", "tp-" + id, [["", tr("Auf dem Lowboard")], ["w", tr("An der Wand")]], it.t.startsWith("tvw") ? "w" : "", put("w")) + pick(tr("Ambilight"), amb ? tr("Ein Tipp im geöffneten Raum schaltet es") : "", "ta-" + id, [["", tr("Ohne")], ["a", tr("Mit")]], amb ? "a" : "", put("a")) +
          (amb ? select(tr("Lampe für das Ambilight"), "", "tl-" + id, [["", tr("Bitte wählen")], ...a._m.rooms.flatMap((q) => q.of("light").filter((i) => q === r || (q.own.includes(i) && !r.all.includes(i))).map((i) => [q !== r, i, q === r ? H.label(a._hass, i, q) : `${q.name}: ${H.label(a._hass, i, q)}`])).sort((x, y) => x[0] - y[0]).map((x) => [x[1], x[2]])], it.e || "", put("e")) +
            swatch(tr("Lichtfarbe"), "", "ig-" + id, [["", tr("Wie die Lampe"), "var(--bg2)", "", "mdi:lightbulb-outline"], ...Object.entries(R.GLOWS).map(([k, [n, c]]) => [k, n, `rgb(${c.join(",")})`])], it.g || "", `data-act="eglow" data-id="${e}"`) : "") +
          drop(tr("Bild an, wenn läuft"), tr("Bei einem Leistungssensor ab 30 W"), "tv-" + id, [["", amb ? tr("Mit dem Ambilight") : tr("Nie")], ...src.map((i) => [i, tag(a._areaOf(i), i)])], it.v || "", put("v")) + extra;      // das Wichtigste zuerst, darunter Farbe und Masse
      }
      if (R.SPEAKERS.includes(it.t)) {      // welches Geraet hier steht
        const S = a._hass.states, sp = [...r.of("media_player"), ...a._m.rooms.filter((q) => q !== r).flatMap((q) => q.of("media_player")).filter((i) => !r.all.includes(i))];
        extra = select(tr("Lautsprecher"), tr("Ein Tipp im geöffneten Raum öffnet die Steuerung. Eine Note zeigt, dass etwas läuft."), "sp-" + id, [["", tr("Keiner")], ...sp.map((i) => [i, r.all.includes(i) ? H.label(a._hass, i, r) : `${a._roomOf(i)?.name || tr("Ohne Raum")}: ${S[i].attributes.friendly_name || i}`])], it.v || "", `data-act="stair" data-id="${e}" data-k="v"`) + extra;
      }
      if (["cabinbed", "tvpanel"].includes(it.t)) {      // LED-Streifen im Moebel, bei der Lamellenwand auch der Fernseher
        const S = a._hass.states, tv = Object.keys(S).filter((i) => (i.startsWith("media_player.") || (i.startsWith("sensor.") && S[i].attributes.device_class === "power")) && a._areaOf(i) === r.area_id);
        extra = select(tr("LED-Streifen"), tr("Ein Tipp im geöffneten Raum schaltet ihn"), "ll-" + id, [["", tr("Ohne")], ...r.of("light").map((i) => [i, H.label(a._hass, i, r)])], it.e || "", `data-act="ilight" data-id="${e}"`) +
          (it.t === "tvpanel" ? select(tr("Bild an, wenn läuft"), tr("Bei einem Leistungssensor ab 30 W"), "lv-" + id, [["", tr("Mit dem LED-Streifen")], ...tv.map((i) => [i, S[i].attributes.friendly_name || i])], it.v || "", `data-act="stair" data-id="${e}" data-k="v"`) : "") +
          swatch(tr("Lichtfarbe"), "", "ig-" + id, [["", tr("Wie die Lampe"), "var(--bg2)", "", "mdi:lightbulb-outline"], ...Object.entries(R.GLOWS).map(([k, [n, c]]) => [k, n, `rgb(${c.join(",")})`])], it.g || "", `data-act="eglow" data-id="${e}"`) + extra;
      }
      if (it.t === "pergola") {        // Antrieb der Lamellen und Lichtband
        const S = a._hass.states, C = Object.keys(S).filter((i) => i.startsWith("cover.") && !S[i].attributes.entity_id).sort((x, y) => (a._areaOf(y) === r.area_id) - (a._areaOf(x) === r.area_id));
        extra = select(tr("Lamellen"), tr("Das Bild zeigt ihre echte Stellung"), "pv-" + id, [["", tr("Immer zu")], ...C.map((i) => [i, (a._areaOf(i) === r.area_id ? "" : `${a._hass.areas[a._areaOf(i)]?.name || tr("Ohne Raum")}: `) + (S[i].attributes.friendly_name || i)])], it.v || "", `data-act="stair" data-id="${e}" data-k="v"`) +
          select(tr("Lichtband"), tr("Ein Tipp im geöffneten Raum schaltet es"), "pl-" + id, [["", tr("Ohne")], ...a._m.rooms.flatMap((q) => q.of("light").filter((i) => q === r || (q.own.includes(i) && !r.all.includes(i))).map((i) => [q !== r, i, q === r ? H.label(a._hass, i, q) : `${q.name}: ${H.label(a._hass, i, q)}`])).sort((x, y) => x[0] - y[0]).map((x) => [x[1], x[2]])], it.e || "", `data-act="ilight" data-id="${e}"`) +
          swatch(tr("Lichtfarbe"), "", "ig-" + id, [["", tr("Wie die Lampe"), "var(--bg2)", "", "mdi:lightbulb-outline"], ...Object.entries(R.GLOWS).map(([k, [n, c]]) => [k, n, `rgb(${c.join(",")})`])], it.g || "", `data-act="eglow" data-id="${e}"`) + extra;
      }
      if (it.t === "pvrow") extra += pick(tr("Module in der Reihe"), tr("Je 1,76 m lang und quer montiert"), "ip-" + id, [1, 2, 3, 4, 5, 6, 7, 8].map((n) => [n, String(n)]), R.pvCount(it), `data-act="epv" data-id="${e}"`);
      else if (R.LONG.includes(it.t)) extra += measure(e, "l", tr("Länge"), "", toM(it.l || R.ITEMS[it.t][2]), .3, 9, "elong", "elm");
      if (lamp && !R.LONG.includes(it.t)) extra += pick(tr("Größe"), "", "iz-" + id, [[.7, tr("Klein")], [1, tr("Normal")], [1.4, tr("Groß")], [1.8, tr("Sehr groß")]], it.s || 1, `data-act="esz" data-id="${e}"`);
      if (it.t === "stairs") { const turn = it.f === "l" || it.f === "r", put = (k) => `data-act="stair" data-id="${e}" data-k="${k}"`;
        extra += pick(tr("Richtung"), "", "sd-" + id, [["0", tr("Nach oben")], ["1", tr("Nach unten")]], it.dn ? "1" : "0", put("dn")) + pick(tr("Form"), "", "sf-" + id, [["g", tr("Gerade")], ["l", tr("Kehre links")], ["r", tr("Kehre rechts")]], it.f || "g", put("f")) +
          pick(tr("Geländer"), tr("Links und rechts beim Hinaufgehen"), "sp-" + id, [["", tr("Ohne")], ["l", tr("Links")], ["r", tr("Rechts")], ["b", tr("Beide")]], it.p || "", put("p")) +
          measure(e, "b", tr("Breite"), "", toM(it.b || 3), .5, 3, "stairm", "stairs") + (turn ? measure(e, "m", tr("Zweiter Lauf"), tr("Nach der Kehre"), toM(it.m || 5), .3, 6, "stairm", "stairs") : "") + measure(e, "h", tr("Höhe"), tr("2,5 m entspricht der Raumhöhe"), it.h ?? 2.5, .5, 3, "stairm", "stairs"); }
      if (R.MACHINES[it.t]) extra += select(tr("Zeigt den Status von"), tr("Läuft das Gerät, steht die Restzeit im Bild"), "im-" + id, [["", tr("Automatisch")], ["-", tr("Keinem Gerät")], ...a._machines().map((m) => [m.id, m.name])], it.e || "", `data-act="ilight" data-id="${e}"`);
      if (R.canLift(it.t)) extra += measure(e, "iz", tr("Höhe über dem Boden"), it.iz == null ? tr("Automatisch") : tr("0 = steht auf dem Boden"), R.standHeight(it, l.items), 0, 2.3, "estand", "estandm") +
        (it.iz == null ? "" : `<button class="sr go2" data-act="estand0" data-id="${e}">${text(tr("Automatische Höhe"), tr("Richtet sich wieder nach dem Möbelstück darunter"))}${ico("mdi:restore")}</button>`);
      if (R.hangs(it.t)) extra += measure(e, "h", tr("Höhe über dem Boden"), tr("Bezogen auf 2,5 m Raumhöhe"), R.hangHeight(it), .3, 2.5, "ehang", "ehangm");
      if (lamp) extra += swatch(tr("Lichtfarbe"), "", "ig-" + id, [["", tr("Wie die Lampe"), "var(--bg2)", "", "mdi:lightbulb-outline"], ...Object.entries(R.GLOWS).map(([k, [n, c]]) => [k, n, `rgb(${c.join(",")})`])], it.g || "", `data-act="eglow" data-id="${e}"`);
      if (lamp) extra += select(tr("Leuchtet mit"), tr("Welche Lampe sie im Bild einschaltet"), "il-" + id, [["", tr("Licht im Raum")], ...a._m.rooms.flatMap((q) => q.of("light").filter((i) => q === r || (q.own.includes(i) && !r.all.includes(i))).map((i) => [i, q === r ? H.label(a._hass, i, q) : `${q.name}: ${H.label(a._hass, i, q)}`]).map((p) => [q !== r, p])).sort((p, q) => p[0] - q[0]).map((p) => p[1])], it.e || "", `data-act="ilight" data-id="${e}"`);
    } else if (op) {
      const m = opMeters(op, l), glass = R.OPS[op.t][4] === "glass", C = contactList(a, r);
      if (op.e && !C.some(([i]) => i === op.e)) C.push([op.e, op.e]);
      tools = `<b>${R.OPS[op.t][0]}</b>${btn("odel", "mdi:delete-outline", tr("Entfernen"), `data-id="${e}"`)}`;
      extra = select(tr("Art"), "", "ot-" + id, Object.entries(R.OPS).map(([k, v]) => [k, v[0]]), op.t, `data-act="oset" data-id="${e}" data-k="t"`) +
        swatch(glass || op.t === "gap" ? tr("Farbe des Rahmens") : op.t === "rad" ? tr("Farbe") : tr("Farbe der Tür"), op.t === "rad" ? tr("Orange, solange die Heizung läuft") : "", "oc-" + id, paints, op.c || R.OPS[op.t][5], `data-act="oset" data-id="${e}" data-k="c"`) +
        (["door", "exit", "gap"].includes(op.t) ? select(tr("Führt nach"), tr("Der Raum hinter der Tür"), "od-" + id, [["", tr("Keine Angabe")], ...near(a, r).map((q) => [q.area_id, q.name])], op.to || "", `data-act="oset" data-id="${e}" data-k="to"`) : "") +
        (op.t === "gap" || op.t === "rad" ? "" : select(tr("Sensor"), tr("Zeigt offen und geschlossen"), "oe-" + id, C, op.e || "", `data-act="oset" data-id="${e}" data-k="e"`)) +
        (glass ? select(tr("Rollladen"), "", "ob-" + id, [["", tr("Aus diesem Raum")], ["-", tr("Keiner")], ...Object.keys(a._hass.states).filter((i) => i.startsWith("cover.")).map((i) => [i, a._hass.states[i].attributes.friendly_name || i])], op.b || "", `data-act="oset" data-id="${e}" data-k="b"`) : "") +
        (["door", "exit", "french"].includes(op.t) ? (() => { const sw = R.swingOf(op, l, R.placeOp(op, l).q);
          return pick(tr("Anschlag"), tr("Seite mit den Bändern, aus deiner Sicht auf das Bild"), "os-" + id, [["l", tr("Links")], ["r", tr("Rechts")]], sw.side, `data-act="oset" data-id="${e}" data-k="s"`) +
            pick(tr("Öffnet"), tr("Solange die Tür ausgewählt ist, zeigt das Bild sie offen"), "ov-" + id, [["0", tr("In den Raum")], ["1", tr("Nach außen")]], sw.out ? "1" : "0", `data-act="oset" data-id="${e}" data-k="v"`); })() : "") +
        (glass ? pick(tr("Flügel"), "", "on-" + id, [1, 2, 3, 4].map((x) => [x, String(x)]), R.panesOf(op, m.w / R.UNIT), `data-act="oset" data-id="${e}" data-k="n"`) : "") +
        `<div class="sr">${text(tr("Ausrichten"), tr("An der Wand, links und rechts wie im Bild"))}<div class="seg">${[["l", "mdi:format-horizontal-align-left", tr("Links")], ["m", "mdi:format-horizontal-align-center", tr("Mittig")], ["r", "mdi:format-horizontal-align-right", tr("Rechts")], ["v", "mdi:distribute-horizontal-center", tr("Alle Öffnungen dieser Wand gleichmäßig verteilen")]].map(([v, i, n]) => `<button class="opt" data-act="oalign" data-id="${e}" data-v="${v}" aria-label="${n}" title="${n}">${ico(i)}</button>`).join("")}</div></div>` +
        measure(e, "w", tr("Breite"), "", m.w, .3, m.maxW) + measure(e, "h", tr("Höhe"), "", m.h, .3, R.ROOM_H - m.u) + (op.t === "win" || op.t === "rad" ? measure(e, "u", op.t === "rad" ? tr("Abstand zum Boden") : tr("Brüstungshöhe"), tr("Abstand vom Boden bis zur Unterkante"), m.u, 0, R.ROOM_H - .3) : "") +
        measure(e, "p", tr("Abstand zur Ecke"), tr("Von der hinteren Ecke gemessen"), m.p, 0, m.maxP);
    } else if (wall) {
      const st = R.wallStyle(l, wall);
      tools = `<b>${wall.back ? tr("Wand hinten") : tr("Wand vorn")}</b><span class="val">${meter(wall.b - wall.a)}</span>${st.own ? btn("wreset", "mdi:undo", tr("Vorgabe"), `data-id="${e}"`) : ""}`;
      extra = pick(tr("Höhe"), wall.back ? "" : tr("Hohe Wände vorn sind durchsichtig"), "wh-" + id, Object.entries(R.HEIGHTS), st.h, `data-act="wset" data-id="${e}" data-k="h"`) +
        swatch(tr("Farbe"), "", "wc-" + id, [["", tr("Wie der Raum"), `var(--wl-${l.wall})`, "", "mdi:home-outline"], ...walls], st.own?.c || "", `data-act="wcol" data-id="${e}"`);
    }
    const doors = near(a, r).filter((q) => !ops.some((o) => o.to === q.area_id));
    const lit = l.items.map((n, i) => [i, n]).filter(([, n]) => R.LIGHTS.includes(n.t)), free = r.of("light").filter((i) => !l.items.some((n) => n.e === i));
    const cat = R.ITEM_GROUPS[a._cat] ? a._cat : "Wohnen", lost = none ? [] : r.of("binary_sensor").filter((i) => !ops.some((o) => o.e === i));
    return [tr("{0} einrichten", r.name), "", `<div class="ed" data-key="ed-${e}"><div class="stage" data-id="${e}">${R.roomPicture(id + "_ed", l, info, { edit: true, sel: a._sel, fit: [a._phone ? (a._w || 390) - 60 : 720, a._phone ? 330 : 400] })}</div><div class="tools">${tools}</div>${extra ? `<div class="more">${extra}</div>` : ""}</div>` +
      grp(tr("Form und Größe"), `<div class="forms" role="radiogroup" aria-label="${tr("Raumform")}">${Object.entries(R.SHAPES).map(([k, n]) => { const cur = (shape?.k || "") === k; return `<button class="${cur ? "on" : ""}" role="radio" aria-checked="${cur}" data-act="shape" data-id="${e}" data-v="${k}">${R.shapeIcon(k, cur ? shape?.r : 0)}${n}</button>`; }).join("")}</div>` +
        (shape ? `<div class="sr">${text(tr("Ausrichtung"), tr("Dreht den Ausschnitt"))}<button class="chip soft" data-act="sturn" data-id="${e}">${ico("mdi:rotate-right")}${tr("Drehen")}</button></div>` + (shape.k === "f" ? [["cw", tr("Ausschnitt 1 breit")], ["cd", tr("Ausschnitt 1 tief")], ["cw2", tr("Ausschnitt 2 breit")], ["cd2", tr("Ausschnitt 2 tief")]] : shape.k === "l" ? [["aw", tr("Breite des einen Arms")], ["ad", tr("Breite des anderen Arms")]] : [["cw", tr("Ausschnitt breit")], ["cd", tr("Ausschnitt tief")]]).map(([k, n]) => measure(e, k, n, "", k === "aw" ? toM(l.w - shape.cw) : k === "ad" ? toM(l.d - shape.cd) : toM(shape[k]), .3, 12, "scut", "scm")).join("") : "") +
        wallSizes(id, l), tr("Wände kannst du auch direkt im Bild ziehen. Die Maße gelten ebenso für den Grundriss.")) +
      (none ? "" : grp(tr("Fenster, Türen und Heizkörper"), (ops.length ? pick(tr("Auswählen und bearbeiten"), tr("Auch wenn ein Möbelstück davor steht"), "op-" + id, ops.map((o, i) => {
          if (o.to && roomBy(a, o.to)) return [i, tr("Tür {0}", roomBy(a, o.to).name)];
          const same = ops.filter((q) => q.t === o.t), S = a._hass.states;              // gleiche Arten unterscheidbar benennen
          return [i, same.length < 2 ? R.OPS[o.t][0] : `${R.OPS[o.t][0]} ${o.e && S[o.e] && a._roomOf(o.e) && a._roomOf(o.e) !== r ? a._roomOf(o.e).name : same.indexOf(o) + 1}`];
        }), on, `data-act="opick" data-id="${e}"`) : "") + `<div class="sr col">${text(tr("Einfügen"), "")}<div class="cats in wrap2">${Object.entries(R.OPS).map(([k, v]) => `<button class="opt" data-act="oadd" data-id="${e}" data-v="${k}">${ico("mdi:plus")}${v[0]}</button>`).join("")}</div></div>` +
        (doors.length ? `<div class="sr col">${text(tr("Tür zu einem anderen Raum"), tr("Übernimmt den Türsensor des Raums, falls vorhanden. Ziehe die Tür danach an die richtige Wand."))}<div class="cats in wrap2">${doors.map((q) => `<button class="opt" data-act="oadd" data-id="${e}" data-v="door" data-to="${esc(q.area_id)}" data-e="${esc(doorOf(a, q))}">${ico("mdi:plus")}${esc(q.name)}</button>`).join("")}</div></div>` : "") +
        lost.map((i) => `<div class="sr">${text(H.label(a._hass, i, r), tr("Sensor ohne Platz im Raumbild"))}<button class="chip soft" data-act="oadd" data-id="${e}" data-v="${{ fenster: "win", zimmertuer: "door" }[a._openKind(i)] || (/balkon|terras|balcon|balc[oó]n|patio|terraz|porta-?finestra/i.test(a._hass.states[i].attributes.friendly_name || "") ? "french" : "exit")}" data-e="${esc(i)}">${ico("mdi:plus")}${tr("Einfügen")}</button></div>`).join("") +
        (l.ops ? `<button class="sr go2" data-act="oauto" data-id="${e}">${text(tr("Automatisch anordnen"), tr("Verwirft die eigene Lage von Fenstern, Türen und Heizkörpern"))}${ico("mdi:auto-fix")}</button>` : ""), tr("Ziehe sie im Bild an die richtige Stelle, auch an eine andere Wand."))) +
      grp(tr("Leuchten"), (lit.length ? pick(tr("Auswählen und bearbeiten"), "", "le-" + id, lit.map(([i, n]) => { const same = lit.filter(([, q]) => q.t === n.t), S = a._hass.states[n.e]; return [i, S ? H.label(a._hass, n.e, r) : same.length < 2 ? R.ITEMS[n.t][0] : `${R.ITEMS[n.t][0]} ${same.findIndex(([q]) => q === i) + 1}`]; }), typeof a._sel === "number" ? a._sel : -1, `data-act="lpick" data-id="${e}"`) : "") +
        (free.length ? `<div class="sr col">${text(tr("Lampen aus diesem Raum"), tr("Einfügen und an die richtige Stelle ziehen. Im Bild leuchten sie zusammen mit der echten Lampe."))}<div class="cats in wrap2">${free.map((i) => `<button class="opt" data-act="eadd" data-id="${e}" data-v="${R.guessLight(H.label(a._hass, i, r), a._hass.states[i].attributes.icon, a._hass.devices?.[a._hass.entities[i]?.device_id]?.model)}" data-e="${esc(i)}">${ico("mdi:plus")}${esc(H.label(a._hass, i, r))}</button>`).join("")}</div></div>` : ""),
        tr("{0}Weitere Leuchten findest du bei den Möbeln unter „Licht“. Im geöffneten Raum schaltet ein Tipp auf die Leuchte die zugeordnete Lampe.", lit.length || free.length ? "" : tr("In diesem Raum gibt es in Home Assistant keine Lampe. "))) +
      (() => { const box = l.items.map((n, i) => [i, n]).filter(([, n]) => R.SPEAKERS.includes(n.t)), open = r.of("media_player").filter((i) => !l.items.some((n) => n.v === i) && H.media().mode(a, i) === "an"), model = (i) => { const d = a._hass.devices?.[a._hass.entities[i]?.device_id]; return `${d?.model || ""} ${a._hass.states[i].attributes.friendly_name || ""}`; };
        return !box.length && !open.length ? "" : grp(tr("Lautsprecher"), (box.length ? pick(tr("Auswählen und bearbeiten"), "", "ls-" + id, box.map(([i, n]) => [i, a._hass.states[n.v] ? H.label(a._hass, n.v, r) : R.ITEMS[n.t][0]]), typeof a._sel === "number" ? a._sel : -1, `data-act="lpick" data-id="${e}"`) : "") +
          (open.length ? `<div class="sr col">${text(tr("Lautsprecher aus diesem Raum"), tr("Einfügen und an die richtige Stelle ziehen. Die Form richtet sich nach dem Modell."))}<div class="cats in wrap2">${open.map((i) => `<button class="opt" data-act="eadd" data-id="${e}" data-v="${R.guessSpeaker(model(i))}" data-e="${esc(i)}">${ico("mdi:plus")}${esc(H.label(a._hass, i, r))} (${esc(R.ITEMS[R.guessSpeaker(model(i))][0])})</button>`).join("")}</div></div>` : ""), tr("Andere Formen findest du bei den Möbeln unter „Lautsprecher“.")); })() +
      grp(tr("Möbel und Wände im Raum"), `<div class="cats">${Object.keys(R.ITEM_GROUPS).map((k) => `<button class="opt${k === cat ? " on" : ""}" aria-pressed="${k === cat}" data-act="ecat" data-v="${esc(k)}">${esc(tr(k))}</button>`).join("")}</div>
        <div class="picks">${R.ITEM_GROUPS[cat].map((t) => `<button data-key="pk-${t}" data-act="eadd" data-id="${e}" data-v="${t}">${R.itemPreview(t)}<span>${esc(R.ITEMS[t][0])}</span></button>`).join("")}</div>`) +
      grp(tr("Boden und Wände"), swatch(tr("Boden"), "", "ef-" + id, Object.entries(R.FLOORS).map(([k, v]) => [k, v[0], `var(--fl-${k})`, ["", "pl", "ti", "pl"][v[1]]]), l.floor, `data-act="elook" data-id="${e}" data-k="floor"`) +
        swatch(tr("Wandfarbe"), "", "ew-" + id, [...walls, ["keine", R.WALLS.keine, "var(--bg2)", "", "mdi:tree-outline"]], l.wall, `data-act="elook" data-id="${e}" data-k="wall"`), none ? "" : tr("Tippe im Bild auf eine Wand, um ihre Höhe und Farbe zu ändern.")) +
      (none ? grp(tr("Geländer"), pick(tr("Geländer"), tr("Wo ein anderer Raum anschließt, entfällt das Geländer"), "er-" + id, [[0, tr("Keins")], [1, tr("Glas")], [2, tr("Gemauerte Brüstung")], [3, tr("Blechkante (Flachdach)")]], l.rail || 0, `data-act="erail" data-id="${e}"`)) : "") +
      grp(tr("Vorlage"), pick(tr("Fertige Einrichtung"), tr("Ersetzt Möbel, Boden und Wandfarbe dieses Raums"), "et-" + id, Object.entries(R.TEMPLATES).map(([k, v]) => [k, v[0]]), null, `data-act="etpl" data-id="${e}"`)) +
      (a._cfg.looks[id] ? `<button class="wide" data-act="ereset" data-id="${e}">${tr("Auf Vorgabe zurücksetzen")}</button>` : "")];
  }

  /* ---- Seite "Grundriss" einer Etage ---- */
  /* Welche Raeume stehen auf welcher Ebene? Von allein auf ihrer Etage, sonst wie in den Einstellungen
   * gewaehlt (house_rooms): andere Etage, "__dach" (Flachdach ueber der obersten Etage) oder "-" = gar nicht. */
  const ROOF = "__dach", levelOf = (a, r) => a._cfg.house_rooms[r.area_id] || r.floor_id;
  const floorRooms = (a, fid) => a._m.visible.filter((r) => levelOf(a, r) === fid);
  const looksOf = (a, rooms) => Object.fromEntries(rooms.map((r) => [r.area_id, look(a, r.area_id)]));
  /* Der Grundriss ist auf jedem Geraet gleich. Die automatische Anordnung richtet sich deshalb
   * nach der gemeinsamen Reihenfolge und Auswahl, nicht nach der eigenen dieses Geraets.
   * Raeume, die nur hier sichtbar sind, kommen danach und verschieben nichts. */
  function layout(a, fid) {
    const base = a._base || {}, order = base.area_order || [], off = base.hidden_areas || [], rank = (r) => { const i = order.indexOf(r.area_id); return i < 0 ? 1e6 + r.i : i; };
    const all = a._m.rooms.filter((r) => levelOf(a, r) === fid && !r.empty && a._m.allFloors.some((f) => f.floor_id === r.floor_id)).sort((x, y) => (y.floor_id === fid) - (x.floor_id === fid) || rank(x) - rank(y)), same = all.filter((r) => !off.includes(r.area_id));
    if (fid === ROOF) {                // ohne eigene Position: mitten auf das Dach
      const F = roofOf(a), lo = (k) => Math.min(...F.map((q) => q[k])), hi = (k, s) => Math.max(...F.map((q) => q[k] + q[s])), set = floorRooms(a, fid), L = looksOf(a, set), fix = a._cfg.plan, auto = {};
      let x = (lo("x") + hi("x", "w") - set.reduce((n, r) => n + (fix[r.area_id] ? 0 : L[r.area_id].w), 0)) / 2;
      for (const r of set) if (!fix[r.area_id]) { auto[r.area_id] = [R.dm(x), R.dm((lo("y") + hi("y", "d") - L[r.area_id].d) / 2)]; x += L[r.area_id].w; }
      return R.layoutFloor(set, L, { ...auto, ...fix });
    }
    const pos = R.layoutFloor(same, looksOf(a, same), a._cfg.plan), here = floorRooms(a, fid), plan = { ...a._cfg.plan, ...Object.fromEntries(Object.entries(pos).map(([i, q]) => [i, [q.x, q.y]])) };
    return R.layoutFloor(here, looksOf(a, here), plan);
  }
  /* Namensschilder verschieben: gezeigt wird genau das Bild der Hausansicht */
  const modeRow = (a) => `<div class="pmode">${[["", tr("Räume")], ["1", tr("Raumlabel")]].map(([v, t]) => `<button class="opt${!!a._names === !!v ? " on" : ""}" aria-pressed="${!!a._names === !!v}" data-act="names" data-v="${v}">${t}</button>`).join("")}</div>`;
  function namePage(a, fid, f) {
    const fit = [a._phone ? (a._w || 390) - 60 : 700, a._phone ? 400 : 520], sel = String(a._sel || "").startsWith("sign:") ? a._sel.slice(5) : null, r = sel && f.rooms.find((x) => x.area_id === sel);
    const pic = R.floorPicture(f.rooms.map((x) => a._sign(x)), layout(a, fid), { names: true, man: a._cfg.presence === "figur", sel: a._sel, fit, ...(f.roof ? { roof: roofOf(a) } : {}) }, esc), own = f.rooms.some((x) => a._cfg.signs[x.area_id]);
    return [tr("Grundriss {0}", f.name), tr("Ziehe die Raumlabel dorthin, wo sie gut lesbar sind."),
      `${modeRow(a)}<div class="ed" data-key="nm-${esc(fid)}"><div class="stage big" data-id="${esc(fid)}">${pic.svg}</div><div class="tools">${r ? `<b>${esc(r.name)}</b>${a._cfg.signs[sel] ? btn("signauto", "mdi:auto-fix", tr("Automatisch"), `data-id="${esc(sel)}"`) : ""}` : `<p class="hint">${tr("Raumlabel stehen von selbst auf freiem Boden, bis du sie verschiebst.")}</p>`}</div></div>` +
      grp("", pick(tr("Auf den Labels"), "", "f-sign", [["wert", tr("Name und Angaben")], ["name", tr("Nur Name")], ["keine", tr("Nichts")]], a._cfg.sign_text, 'data-act="cfg" data-id="sign_text"'), a._cfg.sign_text === "wert" && !r ? tr("Tippe im Bild auf ein Raumlabel, um für diesen Raum eigene Angaben zu wählen.") : "") +
      (r && a._cfg.sign_text === "wert" ? UI.signRoom(a, r) : "") + UI.signAll(a, "nm", tr(", alle Räume ({0})", a._phone ? tr("iPhone") : tr("Tablet und PC"))) +
      (own ? `<button class="wide" data-act="signauto" data-id="*${esc(fid)}">${tr("Alle Raumlabel automatisch platzieren")}</button>` : "")];
  }
  function planPage(a, fid) {
    const f = level(a, fid); if (!f || !f.rooms.length) return null;
    if (a._names) return namePage(a, fid, f);
    const pos = layout(a, fid), s = f.rooms.some((r) => r.area_id === a._sel) ? a._sel : null, l = s && look(a, s);
    const pic = R.floorPicture(f.rooms.map((r) => ({ id: r.area_id, name: r.name, note: "", look: look(a, r.area_id), info: { contacts: a._info(r).contacts, cover: a._info(r).cover, wallHouse: a._cfg.wall_house } })), pos, { edit: true, sel: s, box: a._drag?.box, fit: [a._phone ? (a._w || 390) - 60 : 620, a._phone ? 400 : 480], ...(f.roof ? { roof: roofOf(a) } : {}) }, esc);
    a._box = pic.box;
    const hit = f.rooms.some((r) => f.rooms.some((q) => q !== r && R.liftOf(look(a, q.area_id)) === R.liftOf(look(a, r.area_id)) && R.overlaps(pos[r.area_id], pos[q.area_id])));
    return [tr("Grundriss {0}", f.name), tr("Ziehe die Räume, bis sie wie in deinem Zuhause liegen. Sie rasten aneinander ein."),
      `${modeRow(a)}<div class="ed" data-key="pl-${esc(fid)}"><div class="stage big" data-id="${esc(fid)}">${pic.svg}</div><div class="tools">${s ? `<b>${esc(roomBy(a, s).name)}</b>${btn("spage", "mdi:sofa-outline", tr("Einrichten"), `data-id="einrichten/${esc(s)}"`)}` : `<p class="hint">${tr("Tippe auf einen Raum, um Größe und Höhe zu ändern.")}</p>`}</div></div>` +
      (hit ? `<p class="warn">${ico("mdi:alert-outline")}${tr("Die markierten Räume überlappen sich.")}</p>` : "") +
      (s ? grp(roomBy(a, s).name, wallSizes(s, l)) + grp(tr("Höhe"), liftBox(s, l), tr("Räume mit unterschiedlicher Höhe dürfen übereinander liegen. Ein angehobener Raum verdeckt, was hinter ihm liegt.")) : "") +
      (f.rooms.some((r) => a._cfg.plan[r.area_id]) ? `<button class="wide" data-act="preset" data-id="${esc(fid)}">${tr("Automatisch anordnen")}</button>` : "")];
  }
  // Etagen, die im Haus stehen: eigene Auswahl, sonst alle ueber der Ebene 0 (ohne Aussenbereich)
  const houseFloors = (a) => { const own = a._cfg.house_floors.filter((i) => a._m.floors.some((f) => f.floor_id === i)), F = a._m.floors;
    const auto = F.filter((f) => (f.level ?? 1) > 0); return own.length ? F.filter((f) => own.includes(f.floor_id)) : auto.length ? auto : F; };

  const level = (a, fid) => { if (fid === ROOF) return { floor_id: ROOF, name: tr("Dach"), roof: true, rooms: floorRooms(a, ROOF) };
    const f = a._m.allFloors.find((x) => x.floor_id === fid); return f && { ...f, rooms: floorRooms(a, fid) }; };
  // Alle Ebenen der Hausansicht, oben zuerst
  /* Haus-Ansicht: welche Etagen erscheinen und in welcher Reihenfolge (house_order, je Dashboard, von oben nach
     unten, ROOF = Dach). Leer = alle wie im echten Haus, die oberste zuerst. */
  const houseAll = (a) => [...(level(a, ROOF).rooms.length ? [ROOF] : []), ...[...a._m.floors].sort((x, y) => (y.level ?? 0) - (x.level ?? 0)).map((f) => f.floor_id)].filter((i) => level(a, i).rooms.length);
  const houseShown = (a) => { const all = houseAll(a), own = a._cfg.house_order.filter((i) => all.includes(i)); return own.length ? own : houseNatural(a).map((l) => l.floor_id); };
  const houseLevels = (a) => houseShown(a).map((i) => level(a, i));
  const houseNatural = (a) => { const F = houseFloors(a).map((f) => level(a, f.floor_id)).filter((f) => f.rooms.length).sort((x, y) => (y.level ?? 0) - (x.level ?? 0)), top = level(a, ROOF);
    return top.rooms.length ? [top, ...F] : F; };
  // Dachflaeche = alle geschlossenen Raeume der obersten Etage
  const roofOf = (a) => {
    const closed = (r) => look(a, r.area_id).wall !== "keine", f = houseNatural(a).find((x) => !x.roof && x.rooms.some(closed)); if (!f) return [{ x: 0, y: 0, w: 20, d: 14 }];
    const pos = layout(a, f.floor_id); return f.rooms.filter(closed).flatMap((r) => { const p = pos[r.area_id]; return p.rects.map((q) => ({ x: p.x + q.x, y: p.y + q.y, w: q.w, d: q.d })); });
  };

  /* ---- Tasten ---- */
  function click(a, act, d) {
    const { id, k, v } = d;
    if (act === "names") { a._names = !!v; a._sel = null; a._queue(); return true; }
    if (act === "signauto") { const s = { ...a._cfg.signs }; for (const r of id[0] === "*" ? floorRooms(a, id.slice(1)) : [{ area_id: id }]) delete s[r.area_id]; a._sel = null; a._save({ signs: s }); return true; }
    if (!/^(e(rot|copy|del|col|cat|add|size|long|reset|own|own0)|o(add|del|size|auto|align)|w(set|reset)|shape|sturn|scut|preset|std|stdall|hfloor|hmove|hauto|mreset|wallh|ehang|estand|estand0|elift|stairm|names|signauto|wallall|floorall)$/.test(act)) return false;
    if (act === "ecat") { a._cat = v; a._queue(); return true; }
    if (act === "hfloor") { const x = houseShown(a), n = x.includes(id) ? x.filter((i) => i !== id) : [...x, id]; if (n.length) a._save({ house_order: n }); else a._say(tr("Mindestens eine Etage bleibt sichtbar")); return true; }
    if (act === "hmove") { const x = [...houseShown(a)], i = x.indexOf(id), j = i + Number(v); if (x[j] !== undefined) { [x[i], x[j]] = [x[j], x[i]]; a._save({ house_order: x }); } return true; }
    if (act === "hauto") { a._save({ house_order: [] }); return true; }
    if (act === "wallh") { const n = Math.round((d.set ? Number(v) : a._cfg[k] + Number(v)) * 10) / 10; a._save({ [k]: Math.max(.5, Math.min(3, n)) }); return true; }
    if (act === "mreset") { const { man, ...rest } = a._cfg.looks[id] || {}; a._save({ looks: { ...a._cfg.looks, [id]: rest } }); return true; }
    if (act === "std") { const s = R.stdOf(id), n = Math.round((d.set ? Number(v) : s[k] + Number(v)) * 10) / 10, lim = { w: [.3, 5], h: [.3, 2.5 - s.u], u: [0, 2.2] }[k], x = Math.round(Math.max(lim[0], Math.min(lim[1], n)) * 10) / 10;
      setStd(a, id, { [k]: x, ...(k === "u" && x + s.h > 2.5 ? { h: Math.round((2.5 - x) * 10) / 10 } : {}) }); return true; }
    if (act === "stdall") { const name = { win: tr("Fenster"), french: tr("Balkontüren"), door: tr("Zimmertüren"), exit: tr("Haustüren") }[id];
      a._ask(tr("Alle {0} auf die Standardwerte setzen? Eigene Maße und Farben gehen dabei verloren.", name), tr("Übertragen"), () => a._save({ looks: Object.fromEntries(Object.entries(a._cfg.looks).map(([i, l]) => [i, !l.ops ? l : { ...l, ops: l.ops.map((o) => { if (o.t !== id) return o; const { h, u, c, n, ...rest } = o; return { ...rest, w: R.opWidth(id) }; }) }])) })); return true; }
    if (act === "wallall") {
      a._ask(tr("Eigene Wandfarben aller Räume entfernen? Danach gilt überall die Farbe für das ganze Haus."), tr("Übertragen"), () => a._save({ looks: Object.fromEntries(Object.entries(a._cfg.looks).map(([i, l]) => {
        const { wall, walls, ...rest } = l, keep = (walls || []).map(({ c, ...w }) => w).filter((w) => w.h); return [i, { ...rest, ...(wall === "keine" ? { wall } : {}), ...(keep.length ? { walls: keep } : {}) }]; })) })); return true; }
    if (act === "floorall") {
      a._ask(tr("Eigene Böden aller Räume entfernen? Danach gilt überall der Boden für das ganze Haus."), tr("Übertragen"), () => a._save({ looks: Object.fromEntries(Object.entries(a._cfg.looks).map(([i, l]) => { const { floor, ...rest } = l; return [i, ownFloor(a, i) ? rest : l]; })) })); return true; }
    if (act === "preset") { const p = { ...a._cfg.plan }; for (const r of floorRooms(a, id)) delete p[r.area_id]; a._save({ plan: p }); return true; }
    if (act === "ereset") { const x = { ...a._cfg.looks }; delete x[id]; a._sel = null; a._save({ looks: x }); return true; }
    const l = look(a, id), s = a._sel, put = (part) => a._save(withLook(a, id, part));
    const edit = (fn) => put({ items: l.items.map((it, i) => (i === s ? R.clampItem(fn(it), l) : it)) });
    const ops = () => opsNow(a, id, l).map((o) => { const p = R.placeOp(o, l); return { ...o, ...R.wallPoint(p.q, p.t), w: p.w }; });      // feste Plaetze statt Automatik
    const on = selected(a, "op"), wq = R.geometry(l).walls[selected(a, "wall")];
    const items = (n) => a._cfg.looks[id]?.items ? { items: l.items.map((i) => R.clampItem(i, n)) } : {};
    switch (act) {
      case "shape": { a._sel = null;
        const hall = v === "f" && R.hallFromL(l), at = a._cfg.plan[id];
        if (hall) { a._save({ ...withLook(a, id, hall.look), ...(at ? { plan: { ...a._cfg.plan, [id]: [at[0] + hall.shift[0], at[1] + hall.shift[1]] } } : {}) }); break; }
        const n = { ...l, shape: v === "f" ? { k: v, r: 0 } : v ? { k: v, r: 0, cw: v === "l" || v === "u" ? l.w * .4 : l.w * .3, cd: l.d * .5 } : null }; n.shape = R.shapeOf(n); put({ shape: n.shape, ...items(n) }); break; }
      case "sturn": { a._sel = null; const n = { ...l, shape: { ...l.shape, r: ((l.shape.r || 0) + 1) % 4 } }; n.shape = R.shapeOf(n); put({ shape: n.shape, ...items(n) }); break; }
      case "scut": { const q = R.shapeOf(l), arm = { aw: ["w", "cw"], ad: ["d", "cd"] }[k], now = arm ? l[arm[0]] - q[arm[1]] : q[k], size = toU(d.set ? Number(v) : toM(now) + Number(v)), n = { ...l, shape: { ...q, ...(arm ? { [arm[1]]: l[arm[0]] - size } : { [k]: size }) } }; n.shape = R.shapeOf(n); put({ shape: n.shape, ...items(n) }); break; }
      case "oadd": {
        const list = ops(); if (list.length >= 30) { a._say(tr("In einen Raum passen höchstens 30 Fenster und Türen")); break; }
        const w = R.opWidth(v), P = list.map((o) => R.placeOp(o, l)), walls = R.geometry(l).walls.filter((q) => R.wallStyle(l, q).h !== "keine" || q.back); let spot = null;
        for (const q of walls) for (let i = 0; i < 80 && !spot; i++) {      // von der Mitte der Wand nach aussen suchen
          const m = (q.a + q.b) / 2 + Math.ceil(i / 2) * .5 * (i % 2 ? 1 : -1); if (m - w / 2 < q.a + .1 || m + w / 2 > q.b - .1) continue;
          if (!P.some((p) => p.q === q && m - w / 2 < p.b + .2 && m + w / 2 > p.a - .2)) spot = R.wallPoint(q, m);
        }
        spot ||= R.wallPoint(walls[0]); put({ rad: 1, ops: [...list, { t: v, ...spot, w, ...(d.e ? { e: d.e } : {}), ...(d.to ? { to: d.to } : {}) }] }); a._sel = "op" + list.length; show(a); break;
      }
      case "odel": a._sel = null; put({ rad: 1, ops: ops().filter((_, i) => i !== on) }); break;
      case "osize": { const o = ops()[on]; if (o) sizeOp(a, id, k, opMeters(o, l)[k] + Number(v)); break; }
      case "oalign": {
        const list = ops(), me = list[on]; if (!me) break; const q = R.placeOp(me, l).q, left = (v === "l") === (q.ax === "x");      // links im Bild ist je nach Wand Anfang oder Ende
        if (v === "v") {
          const row = list.map((o, i) => ({ i, p: R.placeOp(o, l) })).filter((x) => x.p.q === q && list[x.i].t !== "rad").sort((x, y) => x.p.t - y.p.t), gap = (q.b - q.a - row.reduce((n, x) => n + x.p.w, 0)) / (row.length + 1); let t = q.a;
          for (const x of row) { t += gap; Object.assign(list[x.i], R.wallPoint(q, t + x.p.w / 2)); t += x.p.w; }
        } else Object.assign(me, R.wallPoint(q, v === "m" ? (q.a + q.b) / 2 : left ? q.b - me.w / 2 - .1 : q.a + me.w / 2 + .1));
        put({ rad: 1, ops: list }); break;
      }
      case "oauto": a._sel = null; put({ ops: null, rad: 0 }); break;
      case "wset": case "wreset": {
        if (!wq) break; const st = R.wallStyle(l, wq), rest = (l.walls || []).filter((w) => w !== st.own);
        put({ walls: act === "wreset" ? rest : [...rest, { ...st.own, ...R.wallPoint(wq), [k]: v }] }); break;
      }
      case "eown": edit((i) => { const now = R.itemMeters(i)[k], [lo, hi] = { iw: [.1, 6], id: [.1, 6], ih: [.1, 2.5], iz: [0, 2.3] }[k]; return { ...i, [k]: Math.round(Math.max(lo, Math.min(hi, d.set ? Number(v) : now + Number(v))) * 10) / 10 }; }); break;
      case "eown0": edit(({ iw, id: x, ih, iz, ...i }) => i); break;
      case "elong": edit((i) => ({ ...i, l: Math.max(1, Math.min(30, toU(d.set ? Number(v) : toM(i.l || R.ITEMS[i.t][2]) + Number(v)))) })); break;
      case "stairm": edit((i) => { const now = k === "h" ? i.h ?? 2.5 : toM(i[k] || { b: 3, m: 5 }[k]), n = Math.round((d.set ? Number(v) : now + Number(v)) * 10) / 10, [lo, hi] = { h: [.5, 3], b: [.5, 3], m: [.3, 6] }[k], c = Math.max(lo, Math.min(hi, n)); return { ...i, [k]: k === "h" ? c : toU(c) }; }); break;
      case "elift": { const n = Math.round(Math.max(0, Math.min(R.LIFT_MAX, d.set ? Number(v) : (l.lift || 0) + Number(v))) * 10) / 10; a._save(withLook(a, id, { lift: n })); break; }
      case "estand": edit((i) => ({ ...i, iz: Math.round(Math.max(0, Math.min(2.3, d.set ? Number(v) : R.standHeight(i, l.items) + Number(v))) * 10) / 10 })); break;      // stehende Leuchte anheben
      case "estand0": edit(({ iz, ...i }) => i); break;
      case "ehang": edit((i) => ({ ...i, h: Math.round(Math.max(.3, Math.min(2.5, d.set ? Number(v) : R.hangHeight(i) + Number(v))) * 10) / 10 })); break;
      case "erot": edit((it) => { const [w, h] = R.sizeOf(it), n = { ...it, r: (it.r + 1) % 4 }; return { ...n, x: Math.round((it.x + (w - h) / 2) * 2) / 2, y: Math.round((it.y + (h - w) / 2) * 2) / 2 }; }); break;   // um die Mitte drehen
      case "ecol": edit((it) => ({ ...it, [k === "c2" ? "c2" : "c"]: v })); break;
      case "ecopy": if (l.items.length < 60) { put({ items: [...l.items, R.clampItem({ ...l.items[s], x: l.items[s].x + 1, y: l.items[s].y + 1 }, l)] }); a._sel = l.items.length; } break;
      case "edel": a._sel = null; put({ items: l.items.filter((_, i) => i !== s) }); break;
      case "eadd": {
        if (l.items.length >= 60) { a._say(tr("In einen Raum passen höchstens 60 Möbelstücke")); break; }
        const it = { t: v, x: 0, y: 0, r: v === "pergola" && l.w > l.d ? 1 : 0, ...(d.e ? { [R.SPEAKERS.includes(v) ? "v" : "e"]: d.e } : {}) }, [w, h] = R.sizeOf(it), busy = l.items.map((i) => { const [p, q] = R.sizeOf(i); return { ...i, w: p, d: q }; });
        if (v === "pergola") {           // Lamellen und Licht dieses Raums gleich zuordnen, wenn sie eindeutig sind
          const rm = roomBy(a, id), S = a._hass.states, one = (dom, re) => { const l2 = rm.of(dom), hit = l2.filter((i) => re.test(`${i} ${S[i]?.attributes.friendly_name || ""}`)); return hit.length === 1 ? hit[0] : l2.length === 1 ? l2[0] : ""; };
          const cv = one("cover", /pergola|lamell/i), li = one("light", /pergola/i); if (cv) it.v = cv; if (li && !l.items.some((i) => i.e === li)) it.e = li;
        }
        let spot = null;                 // freien Platz suchen, sonst in die Mitte
        const base = R.ONTOP.includes(v) && l.items.find((i) => (v === "dlamp" ? ["desk", "desk2", "lift", "liftj", "piano"] : v === "soundbar" ? ["low", "tv", "tva", "tvbench", "wallunit", "lowbooks"] : ["dtable", "ttable", "glasstable", "desk", "desk2", "lift", "liftj", "night", "dresser", "coffee", "low", "gtable", "counter", "island", "tvbench", "chest", "sidetable", "worktop"]).includes(i.t) && !l.items.some((q) => R.ONTOP.includes(q.t) && R.overlaps({ ...q, w: 1, d: 1 }, { ...i, w: R.sizeOf(i)[0], d: R.sizeOf(i)[1] })));
        if (base) { const [p, q] = R.sizeOf(base); spot = { x: base.x + (p - w) / 2, y: base.y + (q - h) / 2 }; }          // Lampe gleich auf oder ueber einen Tisch
        else if (R.HUNG.includes(v)) spot = { x: 0, y: (l.d - h) / 2 };
        else if (!R.CEILING.includes(v) && !R.WALLISH.includes(v) && v !== "pergola") for (let y = 0; y <= l.d - h && !spot; y += .5) for (let x = 0; x <= l.w - w && !spot; x += .5) if (!busy.some((b) => R.overlaps(b, { x, y, w, d: h }))) spot = { x, y };
        put({ items: [...l.items, R.clampItem({ ...it, ...(spot || { x: (l.w - w) / 2, y: (l.d - h) / 2 }) }, l)] }); a._sel = l.items.length;
        show(a);
        break;
      }
      case "esize": {
        const n = R.dragWall(l, { ax: k === "w" ? "x" : "y", c: l[k] }, toU(d.set ? Number(v) : toM(l[k]) + Number(v)) - l[k]).look;
        put(slim(a, id, n)); break;
      }
    }
    return true;
  }
  // Nur speichern, was der Nutzer selbst festgelegt hat (Moebel aus der Vorlage bleiben Vorlage)
  const slim = (a, id, n) => ({ w: n.w, d: n.d, ...(n.shape ? { shape: R.shapeOf(n) } : {}), ...(n.ops ? { ops: n.ops } : {}), ...(n.walls ? { walls: n.walls } : {}), ...(n.man ? { man: n.man } : {}), ...(a._cfg.looks[id]?.items ? { items: n.items } : {}) });
  const show = (a) => requestAnimationFrame(() => requestAnimationFrame(() => a.shadowRoot.querySelector(".tablet .spage, .phone .sbody")?.scrollTo({ top: 0, behavior: "smooth" })));   // Neues im Bild zeigen
  function change(a, act, d, value) {
    if (act === "stair") {                 // Richtung, Form und Gelaender einer Treppe
      const l = look(a, d.id); a._save(withLook(a, d.id, { items: l.items.map((i, n) => { if (n !== a._sel) return i; const m = { ...i }; if (d.k === "dn") { if (value === "1") m.dn = 1; else delete m.dn; } else if (value && value !== "g") m[d.k] = value; else delete m[d.k]; return R.clampItem(m, l); }) })); return true;
    }
    if (act === "lpick") { a._sel = Number(value); a._queue(); show(a); return true; }
    if (act === "tvset") {                 // Platz, Ambilight, Lampe und Erkennung eines Fernsehers
      const l = look(a, d.id); a._save(withLook(a, d.id, { items: l.items.map((i, n) => { if (n !== a._sel) return i;
        const m = { ...i }, wall = d.k === "w" ? !!value : i.t.startsWith("tvw"), amb = d.k === "a" ? !!value : R.AMBI.includes(i.t);
        if (d.k === "e" || d.k === "v") { if (value) m[d.k] = value; else delete m[d.k]; }
        m.t = "tv" + (wall ? "w" : "") + (amb ? "a" : ""); if (!amb) { delete m.e; delete m.g; }
        if (wall !== i.t.startsWith("tvw")) for (const k of ["iw", "id", "ih", "iz", "c", "c2"]) delete m[k];      // andere Bauart, andere Masse
        return R.clampItem(m, l); }) })); return true;
    }
    if (act === "epv") { const l = look(a, d.id); a._save(withLook(a, d.id, { items: l.items.map((i, n) => (n === a._sel ? R.clampItem({ ...i, l: R.pvLength(Number(value)) }, l) : i)) })); return true; }      // Zahl der PV-Module
    if (act === "eart" || act === "esz" || act === "eglow") {      // Art, Groesse und Lichtfarbe einer Leuchte
      const l = look(a, d.id); a._save(withLook(a, d.id, { items: l.items.map((i, n) => { if (n !== a._sel) return i;
        const m = { ...i }; if (act === "eart") { m.t = value; delete m.h; delete m.l; delete m.s; delete m.c; delete m.c2; } else if (act === "esz") { if (Number(value) === 1) delete m.s; else m.s = Number(value); } else if (value) m.g = value; else delete m.g;
        return R.clampItem(act === "eart" && R.HUNG.includes(value) && !R.HUNG.includes(i.t) ? { ...m, x: 0, r: 0 } : m, l); }) })); return true;
    }
    if (act === "opick") { a._sel = "op" + value; a._queue(); show(a); return true; }
    if (act === "ecol" || act === "wset") return click(a, act, { ...d, v: value });
    const typed = { eownm: "eown", esm: "esize", scm: "scut", elm: "elong", ehangm: "ehang", estandm: "estand", eliftm: "elift", stairs: "stairm", wallm: "wallh" }[act];      // eingetipptes Mass in Metern
    if (typed) { const n = parseFloat(String(value).replace(",", ".")); if (n > 0 || (n === 0 && ["iz", "lift"].includes(d.k))) click(a, typed, { ...d, v: n, set: true }); a._queue(); return true; }
    if (act === "om") { sizeOp(a, d.id, d.k, parseFloat(String(value).replace(",", "."))); return true; }
    if (act === "ilight") {                // welche Lampe die Leuchte im Bild einschaltet
      const l = look(a, d.id); a._save(withLook(a, d.id, { items: l.items.map((i, n) => { if (n !== a._sel) return i; const { e, ...rest } = i; return value ? { ...rest, e: value } : rest; }) })); return true;
    }
    if (act === "oset") {
      const l = look(a, d.id), on = selected(a, "op");
      const list = opsNow(a, d.id, l).map((o, i) => { const p = R.placeOp(o, l), n = { ...o, ...R.wallPoint(p.q, p.t), w: p.w }; if (i !== on) return n; if (value) n[d.k] = value; else delete n[d.k]; if ("nv".includes(d.k)) n[d.k] = Number(value); if (d.k === "to" && value && !n.e) { const s = doorOf(a, roomBy(a, value)); if (s) n.e = s; } if (d.k === "t") { n.w = R.opWidth(value); delete n.c; delete n.h; delete n.u; delete n.n; delete n.s; delete n.v; if (value === "rad") { delete n.e; delete n.to; } } return n; });
      a._save(withLook(a, d.id, { rad: 1, ops: list })); return true;
    }
    if (act === "wcol") {
      const l = look(a, d.id), q = R.geometry(l).walls[selected(a, "wall")]; if (!q) return true;
      const own = R.wallStyle(l, q).own, n = { ...own, ...R.wallPoint(q) }; if (value) n.c = value; else delete n.c;
      a._save(withLook(a, d.id, { walls: [...(l.walls || []).filter((w) => w !== own), ...(n.h || n.c ? [n] : [])] })); return true;
    }
    if (act === "stdc") { setStd(a, d.id, { c: value }); return true; }
    if (act === "stdm") { const n = parseFloat(String(value).replace(",", ".")); if (n >= 0) click(a, "std", { ...d, v: n, set: true }); a._queue(); return true; }
    if (act === "hroom") {               // neue Ebene: alte Position verwerfen, sie gehoerte zur anderen Etage
      const H2 = { ...a._cfg.house_rooms }, plan = { ...a._cfg.plan }; if (value) H2[d.id] = value; else delete H2[d.id]; delete plan[d.id];
      a._save({ house_rooms: H2, plan }); return true;
    }
    if (act === "eliftp") { a._save(withLook(a, d.id, { lift: Number(value) })); return true; }
    if (act === "ebase") { a._save(withLook(a, d.id, { base: Number(value) })); return true; }
    if (act === "erail") { a._save(withLook(a, d.id, { rail: Number(value) })); return true; }
    if (act === "elook") { a._save(withLook(a, d.id, { [d.k]: value })); return true; }
    if (act === "etpl") {
      if (!value) return true;
      const t = R.templateLook(value), o = look(a, d.id); a._sel = null;
      a._save(withLook(a, d.id, { floor: t.floor, wall: t.wall, ...(t.rail != null ? { rail: t.rail } : {}), items: t.items.map((i) => {      // in groesseren und kleineren Raeumen den Abstand zu beiden Waenden im Verhaeltnis halten
        const big = R.TEMPLATES[value][2]; if (big && i.l) { const [now, plan] = i.r % 2 ? [o.w, big.w] : [o.d, big.d]; i = { ...i, l: Math.max(1, Math.floor(i.l * Math.min(1, now / plan) * 10) / 10) }; }   // lange Moebel in kleineren Raeumen kuerzen
        const [w, h] = R.sizeOf(i), at = (p, size, from, to) => (from - size > .1 ? Math.round(p / (from - size) * Math.max(0, to - size) * 100) / 100 : p);
        return R.clampItem(big ? { ...i, x: at(i.x, w, big.w, o.w), y: at(i.y, h, big.d, o.d) } : i, o); }) })); return true;
    }
    return false;
  }

  /* ---- Ziehen mit Finger oder Maus ---- */
  function down(a, ev) {
    const g = ev.target.closest?.("[data-drag]"), stage = ev.target.closest?.(".stage");
    if (!g) { if (stage && a._sel != null) { a._sel = null; a._queue(); } return; }
    if (ev.button || a._drag) return;
    ev.preventDefault();
    const kind = g.dataset.drag, id = kind === "room" || kind === "sign" ? g.dataset.id : Number(g.dataset.id), room = stage.dataset.id;
    const z = g.ownerSVGElement.getScreenCTM().a, D = a._drag = { kind, id, room, z, x: ev.clientX, y: ev.clientY, pid: ev.pointerId, old: a._cfg };
    a._sel = kind === "sign" ? "sign:" + id : kind === "item" || kind === "room" ? id : kind === "cut" ? null : kind + id;
    if (kind === "sign") D.at = [Number(g.dataset.x), Number(g.dataset.y)];
    else if (kind === "room") { D.pos = layout(a, room); D.box = a._box; }
    else {
      const l = D.look = look(a, room);
      if (kind === "op") { D.ops = opsNow(a, room, l).map((o) => { const p = R.placeOp(o, l); return { ...o, ...R.wallPoint(p.q, p.t), w: p.w }; }); }
      if (kind === "wall") D.wall = R.geometry(l).walls[id];
      if (kind === "man") D.man = R.manSpot(l, undefined, false);
      if (kind === "cut") D.grip = R.gripOf(l, id);
    }
    try { a.setPointerCapture(ev.pointerId); } catch { /* aeltere Browser */ }
    a._queue();
  }
  const edges = (r, k, s) => [...new Set(r.rects.flatMap((q) => [q[k], q[k] + q[s]]))];      // Kanten eines Raums, auch die von Ausschnitten
  function move(a, ev) {
    const D = a._drag; if (!D || ev.pointerId !== D.pid) return;
    const dx = (ev.clientX - D.x) / D.z, dy = (ev.clientY - D.y) / D.z;
    if (!D.on && Math.hypot(ev.clientX - D.x, ev.clientY - D.y) < 5) return;       // Antippen ist noch kein Ziehen
    D.on = true;
    const half = (n) => Math.round(n * 2) / 2, [mx, my] = R.unproject(dx, dy);
    let part;
    if (D.kind === "sign") part = { signs: { ...D.old.signs, [D.id]: [D.at[0] + mx, D.at[1] + my].map((n) => Math.round(n * 100) / 100) } };
    else if (D.kind === "item") part = withLook({ _cfg: D.old }, D.room, { items: D.look.items.map((it, i) => i === D.id ? R.clampItem({ ...it, x: half(it.x + mx), y: half(it.y + my) }, D.look) : it) });
    else if (D.kind === "op") {            // folgt dem Finger und rastet an der naechsten Wand ein
      const l = D.look, o = D.ops[D.id], p = R.placeOp({ ...o, x: o.x + mx, y: o.y + my }, l);
      part = withLook({ _cfg: D.old }, D.room, { rad: 1, ops: D.ops.map((q, i) => (i === D.id ? { ...o, ...R.wallPoint(p.q, Math.max(p.q.a + p.w / 2, Math.min(p.q.b - p.w / 2, p.q.a + Math.round((p.a - p.q.a) * R.UNIT * 10) / 10 / R.UNIT + p.w / 2))) } : q)) });
    } else if (D.kind === "wall") {
      const { look: n, shift } = R.dragWall(D.look, D.wall, R.dm(D.wall.ax === "x" ? mx : my)), at = D.old.plan[D.room];
      part = withLook({ _cfg: D.old }, D.room, slim({ _cfg: D.old }, D.room, n));
      if (at && (shift[0] || shift[1])) part.plan = { ...D.old.plan, [D.room]: [at[0] + shift[0], at[1] + shift[1]] };
    } else if (D.kind === "man") {         // bleibt im Raum, darf aber ueberall stehen
      part = withLook({ _cfg: D.old }, D.room, { man: R.manSpot({ ...D.look, man: [R.dm(D.man[0] + mx), R.dm(D.man[1] + my)] }) });
    } else if (D.kind === "cut") {
      const n = { ...D.look, shape: R.dragCut(D.look, D.grip[0] + mx, D.grip[1] + my, D.id) }; n.shape = R.shapeOf(n);
      part = withLook({ _cfg: D.old }, D.room, { shape: n.shape, ...(D.old.looks[D.room]?.items ? { items: D.look.items.map((i) => R.clampItem(i, n)) } : {}) });
    }
    else {
      const me = { ...D.pos[D.id] }; me.x = R.dm(me.x + mx); me.y = R.dm(me.y + my);
      for (const [k, s] of [["x", "w"], ["y", "d"]]) {     // an den Kanten der Nachbarn einrasten
        let best = 1.6, to = me[k];
        for (const [i, q] of Object.entries(D.pos)) if (i !== D.id) for (const e of edges(q, k, s).flatMap((n) => edges({ ...me, [k]: 0 }, k, s).map((o) => q[k] + n - o))) if (Math.abs(e - me[k]) < best) { best = Math.abs(e - me[k]); to = e; }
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
      a._cfg = { ...a._cfg, looks: D.old.looks, plan: D.old.plan, signs: D.old.signs };              // alter Stand fuer "Rueckgaengig"
      if (ev.type !== "pointercancel") a._save(D.part);
    }
    a._queue();
  }
  /* ---- Seite "Im Haus": was die Hausansicht zeigt ---- */
  // Teil der Seite "Haus-Ansicht": Etagen mit Schalter und Reihenfolge
  function housePart(a) {
    const shown = houseShown(a), rest = houseAll(a).filter((i) => !shown.includes(i)), name = (i) => (i === ROOF ? tr("Dach") : level(a, i).name);
    return grp(tr("Etagen"), [...shown, ...rest].map((i) => { const n = shown.indexOf(i), on = n >= 0, e = esc(i), t = esc(name(i)), k = level(a, i).rooms.length;
      return `<div class="sr" data-key="hf-${e}">${text(name(i), on ? tr("Position {0}, {1} {2}", n + 1, k, k === 1 ? tr("Raum") : tr("Räume")) : tr("Ausgeblendet"))}${on ? `<button class="rb" data-act="hmove" data-id="${e}" data-v="-1" aria-label="${tr("{0} nach oben", t)}"${n ? "" : " disabled"}>${ico("mdi:arrow-up")}</button><button class="rb" data-act="hmove" data-id="${e}" data-v="1" aria-label="${tr("{0} nach unten", t)}"${n < shown.length - 1 ? "" : " disabled"}>${ico("mdi:arrow-down")}</button>` : ""}<button class="sw${on ? " on" : ""}" role="switch" aria-checked="${on}" aria-label="${tr("{0} anzeigen", t)}" data-act="hfloor" data-id="${e}"><i></i></button></div>`; }).join("") +
      (a._cfg.house_order.length ? `<button class="sr go2" data-act="hauto">${text(tr("Wie im echten Haus"), tr("Alle Etagen, die oberste zuerst"))}${ico("mdi:restore")}</button>` : ""), tr("Die oberste in der Liste steht im Bild oben, auf breiten Bildschirmen links. Ausgeblendete Etagen erreichst du weiter über ihren Reiter."));
  }
  // Seite "Ebenen": welcher Raum wird auf welcher Etage gezeichnet
  function housePage(a) {
    const F = a._m.allFloors.filter((f) => a._m.rooms.some((r) => r.floor_id === f.floor_id));
    return [tr("Zuordnung der Räume"), tr("Zeichne einen Raum auf einer anderen Etage als in Home Assistant, zum Beispiel den Balkon im Obergeschoss oder die Solaranlage auf dem Dach. In Home Assistant ändert sich nichts."),
      F.map((f) => grp(f.name, a._m.rooms.filter((r) => r.floor_id === f.floor_id && !a._cfg.hidden_areas.includes(r.area_id)).map((r) => UI.drop(r.name, "", "hr-" + r.area_id, [["", tr("Bei {0}", f.name)], ...F.filter((q) => q !== f).map((q) => [q.floor_id, tr("Bei {0}", q.name)]), [ROOF, tr("Auf dem Dach")], ["-", tr("Nicht zeichnen")]], a._cfg.house_rooms[r.area_id] || "", `data-act="hroom" data-id="${esc(r.area_id)}"`)).join(""))).join("") +
      grp("", "", tr("Die genaue Lage bestimmst du danach oben im Grundriss der Etage."))];
  }
  /* ---- Seite "Fenster und Türen": Standardmasse fuer das ganze Haus ---- */
  function stdPage(a) {
    const looks = Object.values(a._cfg.looks), own = (t) => looks.reduce((n, l) => n + (l.ops || []).filter((o) => o.t === t).length, 0), colors = Object.entries(R.COLORS).map(([k, n]) => [k, n, `var(--f-${k}-1)`]);
    return [tr("Fenster und Türen"), tr("Standardmaße und Farben. Einzelne Fenster und Türen kannst du beim Raum anders einstellen."),
      R.STD_KINDS.map((t) => { const s = R.stdOf(t), n = own(t), glass = R.OPS[t][4] === "glass", m = (k, name, sub, lo, hi) => measure(t, k, name, sub, s[k], lo, hi, "std", "stdm");
        return grp({ win: tr("Fenster"), french: tr("Balkontüren"), door: tr("Zimmertüren"), exit: tr("Haustür") }[t], m("w", tr("Breite"), "", .3, 5) + m("h", tr("Höhe"), "", .3, 2.5 - s.u) + (t === "win" ? m("u", tr("Brüstungshöhe"), tr("Abstand vom Boden bis zur Unterkante"), 0, 2.2) : "") +
          swatch(glass ? tr("Rahmenfarbe") : tr("Farbe"), "", "std-c-" + t, [["", tr("Standardfarbe"), `var(--f-${R.OPS[t][5]}-1)`, "", "mdi:restore"], ...colors], s.c, `data-act="stdc" data-id="${t}"`) +
          (n ? `<button class="sr go2" data-act="stdall" data-id="${t}">${text(tr("Für alle Räume übernehmen"), tr("{0} schon eingesetzt, eigene Maße und Farben werden ersetzt", n))}${ico("mdi:arrow-expand-all")}</button>` : "")); }).join("")];
  }
  function setStd(a, t, part) { a._save({ op_std: { ...a._cfg.op_std, [t]: { ...a._cfg.op_std[t], ...part } } }); }
  // Wandfarbe fuer das ganze Haus. Eigene Farben eines Raums oder einer Wand gehen vor, bis man sie ersetzt
  const ownWall = (l) => (l.wall && l.wall !== "keine") || (l.walls || []).some((w) => w.c);
  function wallColor(a) {
    const n = Object.values(a._cfg.looks).filter(ownWall).length, colors = Object.entries(R.WALLS).filter(([k]) => k !== "keine").map(([k, t]) => [k, t, `var(--wl-${k})`]);
    return grp(tr("Farbe"), swatch(tr("Wandfarbe"), "", "wcol-all", [["", tr("Je nach Raumart"), "var(--bg2)", "", "mdi:restore"], ...colors], a._cfg.wall_color, 'data-act="cfg" data-id="wall_color"') +
      (n ? `<button class="sr go2" data-act="wallall">${text(tr("Für alle Räume übernehmen"), tr("{0} eigene Wandfarben, sie werden ersetzt", n === 1 ? tr("Ein Raum hat") : tr("{0} Räume haben", n)))}${ico("mdi:arrow-expand-all")}</button>` : ""), tr("Gilt für Räume ohne eigene Wandfarbe. Balkon und Terrasse haben keine Wände."));
  }
  // Boden fuer das ganze Haus, gleiche Regeln wie bei der Wandfarbe
  const ownFloor = (a, id) => { const l = a._cfg.looks[id], r = roomBy(a, id); return !!l?.floor && (!r || look(a, id).wall !== "keine"); };
  function floorPart(a) {
    const n = Object.keys(a._cfg.looks).filter((i) => ownFloor(a, i)).length;
    return `<div class="wdemo">${demo(a)}</div>` + swatch(tr("Boden"), "", "floor-all", [["", tr("Je nach Raumart"), "var(--bg2)", "sy", "mdi:restore"], ...Object.entries(R.FLOORS).map(([k, v]) => [k, v[0], `var(--fl-${k})`, ["", "pl", "ti", "pl"][v[1]]])], a._cfg.floor_all, 'data-act="cfg" data-id="floor_all"') +
      (n ? `<button class="sr go2" data-act="floorall">${text(tr("Für alle Räume übernehmen"), tr("{0} einen eigenen Boden, er wird ersetzt", n === 1 ? tr("Ein Raum hat") : tr("{0} Räume haben", n)))}${ico("mdi:arrow-expand-all")}</button>` : "");
  }
  // Beispiel: ein eingerichteter Raum und die erste Etage des Hauses
  function demo(a) {
    const c = a._cfg, vis = a._m.visible.filter((r) => look(a, r.area_id).wall !== "keine"), r = vis.find((q) => c.looks[q.area_id]?.items) || vis[0], f = houseFloors(a)[0];
    const quiet = (q) => ({ ...a._info(q), motion: null, robot: false });
    return `<figure>${r ? R.roomPicture("wandprobe", look(a, r.area_id), quiet(r)) : ""}<figcaption>${esc(r?.name || "")}</figcaption></figure><figure>${f ? R.floorPicture(f.rooms.map((q) => ({ id: q.area_id, name: "", note: "", look: look(a, q.area_id), info: quiet(q) })), layout(a, f.floor_id), {}, esc).svg.replace(/data-act="room"|role="button"|tabindex="0"/g, "") : ""}<figcaption>${esc(f?.name || "")}</figcaption></figure>`;
  }
  function wallPart(a) {
    const c = a._cfg;
    const row = (k, n, sub) => measure("", k, n, sub, c[k], .5, 3, "wallh", "wallm");
    return `<div class="wdemo">${demo(a)}</div>` +
      row("wall_room", tr("Raumbilder"), tr("Wandhöhe auf Kacheln und im geöffneten Raum")) + row("wall_house", tr("Haus und Grundriss"), tr("Wandhöhe im Gesamtbild. Niedrige Wände verdecken weniger."));
  }
  return { demo, ROOF, housePart, levelOf, houseLevels, roofOf, level, stdPage, housePage, wallPart, wallColor, floorPart, roomPage, planPage, houseFloors, layout, look, click, change, down, move, up };
}

export const EDITOR_CSS = `
.note path{fill:var(--acc);stroke:var(--card);stroke-width:5;paint-order:stroke}
.ed{background:var(--card);border-radius:22px;box-shadow:var(--sh);overflow:hidden;margin-bottom:22px}.stage{padding:14px;background:var(--bg2);user-select:none;-webkit-user-select:none}.stage svg{height:min(46vh,420px);touch-action:none}.stage.big svg{height:min(58vh,560px)}
.mv{cursor:grab;touch-action:none}.tap{cursor:move}.edge{stroke:var(--mut);stroke-width:1.6;stroke-dasharray:4 4;fill:none}.edge.has{stroke:transparent}.edge.pick2{stroke:var(--acc);stroke-width:3.4;stroke-dasharray:none}.hit{stroke:transparent;stroke-width:16;fill:none;stroke-linecap:round}.grip{fill:var(--acc);stroke:#fff;stroke-width:1.5}polyline.picked{fill:none}
.more{border-top:1px solid var(--line)}.cats.in{padding:0}.cats.wrap2{flex-wrap:wrap;overflow:visible}.cats .opt{display:inline-flex;align-items:center;gap:6px}.chip.soft{background:var(--bg2);box-shadow:none}.forms{display:grid;grid-template-columns:repeat(auto-fit,minmax(92px,1fr));gap:8px;padding:14px}.forms button{display:grid;justify-items:center;gap:6px;padding:10px 6px;border-radius:16px;font-size:14px;font-weight:600;color:var(--ink)}.forms svg{height:40px;color:var(--mut)}.forms .on{background:var(--on);color:var(--on-ink);box-shadow:inset 0 0 0 2px var(--acc)}.forms .on svg{color:var(--acc)}
.picked{stroke:var(--acc);stroke-width:2.4;stroke-linejoin:round;fill-opacity:0}.picked.bad{stroke:#c23b22}.tools{display:flex;flex-wrap:wrap;align-items:center;gap:8px;padding:12px 16px;min-height:69px}.tools b{margin-inline-end:6px}.tools .hint{margin:0}.tools .chip{background:var(--bg2);box-shadow:none}.cols{display:flex;flex-wrap:wrap;gap:8px;flex-basis:100%;padding:4px 2px}
.cats{display:flex;gap:8px;overflow-x:auto;padding:14px 16px 6px;scrollbar-width:none}.cats .opt{flex:none}.picks{display:grid;grid-template-columns:repeat(auto-fill,minmax(112px,1fr));gap:8px;padding:8px 16px 16px}.picks button{display:grid;gap:6px;justify-items:center;padding:10px 6px;border-radius:16px;background:var(--bg);text-align:center;font-size:14px;font-weight:600;line-height:1.2;grid-template-rows:56px auto;hyphens:auto;overflow-wrap:break-word}.picks span{max-width:100%}.spage>.warn{margin:-8px 6px 18px}.picks svg{height:56px}
.wdemo{display:grid;grid-template-columns:1fr 1fr;gap:10px;padding:14px;background:var(--bg2)}.wdemo figure{margin:0;display:grid;grid-template-rows:200px auto;justify-items:center;gap:6px;min-width:0}.wdemo svg{width:100%;height:200px;pointer-events:none}.wdemo figcaption{font-size:14px;color:var(--mut)}.phone .wdemo figure{grid-template-rows:130px auto}.phone .wdemo svg{height:130px}
.house{flex:1;min-height:0;display:flex;flex-direction:column;gap:4px;overflow-y:auto}.house.flat{flex-direction:row}.hf{flex:1 1 0;min-height:0;min-width:0;position:relative;display:flex}.hf>.lvl2{position:absolute;left:4px;top:4px;z-index:1;min-height:36px;padding:0 14px}.hf>button{position:absolute;left:4px;top:4px;z-index:1}.hf svg{height:100%;width:100%}.hr{cursor:pointer;outline:none}.hr:focus-visible .plank{stroke:var(--acc);stroke-width:2}
.lbl{font-size:var(--ls,11px);font-weight:700;text-anchor:middle;fill:var(--ink);stroke:var(--card);stroke-width:3.5px;stroke-linejoin:round;paint-order:stroke;pointer-events:none}.pmode{display:flex;gap:8px;margin:0 0 12px}.sgn{pointer-events:none}.sgn.mv{pointer-events:auto}.sgn.pickd rect{stroke:var(--acc);stroke-width:1.6px}.sgn.act rect{stroke:var(--acc);stroke-width:calc(var(--ls,11px)*.2);opacity:1}.sgn rect{stroke:transparent;stroke-width:calc(var(--ls,11px)*.2);fill:var(--card);opacity:.93;filter:drop-shadow(0 1px 1.5px #0003)}.sgn text{font-family:Roboto,system-ui,sans-serif;font-size:var(--ls,11px);font-weight:700;fill:var(--ink)}.sgn.lit rect{fill:var(--sign);opacity:1}.sgn path{fill:var(--bulb)}.sgn .who{fill:var(--acc)}.sgn circle{fill:var(--card);filter:drop-shadow(0 1px 1.5px #0003)}.sgn.lit circle{fill:var(--sign)}#app{--sign:#ffdf9e;--bulb:#a35c00}#app.dark{--sign:#6a5222;--bulb:#ffd166}.sgn .nt{font-weight:600;font-size:calc(var(--ls,11px)*.92);fill:var(--mut)}.sgn .nt.wn{fill:var(--warnc)}.phone .house{gap:18px;overflow:visible}.phone .hf{flex:none;display:block}.phone .hf>button{left:0;top:0;min-height:40px;padding:0 10px 0 14px}.phone .hf+.hf{margin-top:4px}.phone .stage svg{height:auto;max-height:46vh}
.tiny{gap:10px!important}.phone .tiny .btns{gap:4px;padding:0 6px 8px}.phone .tiny .open{padding:8px 9px 8px}.phone .tiny .cap{display:block}.phone .tiny .cap b{display:block;font-size:14px;white-space:normal;hyphens:auto;line-height:1.2}.phone .tiny .temp{position:static}.phone .tiny .tile svg{height:84px;min-height:0;margin-top:4px}.tablet .tiny .cap{display:block}.tablet .tiny .cap b{display:block;font-size:15px;white-space:normal;hyphens:auto;line-height:1.2}.phone .tiny .sub{font-size:13px}.phone .hf svg{height:auto}
`;
