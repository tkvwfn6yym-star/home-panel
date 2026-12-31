/* ============================================================================
 * Home-Panel - Wandpanel: Tablet an der Wand mit eigenem Bewegungsmelder
 * Hier: Bildschirmschoner nach Bewegung beenden und starten (laeuft nur auf dem
 * Tablet selbst) und die Einstellungen. Den Bildschirm schaltet tablet.py in
 * Home Assistant. Tasten "wp...", gespeichert unter "tablet".
 * ========================================================================== */

// Liegt die Uhrzeit im Zeitraum? Er darf ueber Mitternacht gehen. Wie in_window in tablet.py
export function inWindow(now, from, to) {
  const t = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
  return from <= to ? t >= from && t < to : t >= from || t < to;
}

export function makeTablet(H) {
  const { esc, ico } = H, rule = (a) => a._cfg.tablet || {}, S = (a) => a._hass.states;
  const nm = (a, i) => S(a)[i]?.attributes.friendly_name || i;
  const fully = (a) => Object.values(a._hass.entities || {}).filter((e) => e.platform === "fully_kiosk" && e.translation_key === "screen_on" && S(a)[e.entity_id]).map((e) => e.entity_id);
  const model = (a) => a._hass.devices?.[a._hass.entities?.[rule(a).screen]?.device_id]?.model || "";
  // Ist das hier das Tablet? Festgelegte Kennung, sonst am Modell im Namen des Browsers
  const mine = (a) => { const r = rule(a); return r.client ? r.client === a._dev : model(a).length > 3 && navigator.userAgent.includes(model(a)); };
  const moving = (a) => (rule(a).sensors || []).some((i) => S(a)[i]?.state === "on");
  const asleep = (a) => { const r = rule(a); return r.night === "aus" && inWindow(new Date(), r.from, r.to); };
  const active = (a) => !!rule(a).on && !!rule(a).wake && !!rule(a).sensors?.length && mine(a) && !a._phone;

  /* ---- Auf dem Tablet ---- */
  // Bei jeder Zustandsaenderung: neue Bewegung beendet den Bildschirmschoner, das Ende startet die Wartezeit neu
  function step(a) {
    if (!active(a)) { a._wpM = false; return; }
    const m = moving(a) && !asleep(a);
    if (m && !a._wpM) a._setSaver(false);
    if (m !== !!a._wpM) { a._wpM = m; a._resetIdle(); }
  }
  // Der Bildschirm ging an und die Seite laeuft wieder: gleich das Dashboard zeigen
  function shown(a) { if (active(a) && !asleep(a)) { a._setSaver(false); a._resetIdle(); } touch(a, false); }
  const holds = (a) => active(a) && !!a._wpM;                      // solange Bewegung ist, kein Bildschirmschoner
  const minutes = (a) => (active(a) && rule(a).saver) || a._cfg.saver_minutes;
  // Home Assistant sagen, dass hier jemand tippt. Hoechstens alle 20 Sekunden
  function touch(a, tapped = true) {
    if (!rule(a).on || !a._hass || !mine(a)) return;
    const now = Date.now(); if (tapped && now - (a._wpT || 0) < 20000) return;
    if (tapped) a._wpT = now;
    a._hass.callWS({ type: "home_panel/tablet/touch", active: tapped }).catch(() => {});
  }

  /* ---- Einstellungen > Wandpanel ---- */
  const save = (a, part) => a._save({ tablet: { ...rule(a), ...part } });
  const sensors = (a) => Object.keys(S(a)).filter((i) => i.startsWith("binary_sensor.") && ["motion", "occupancy", "presence"].includes(S(a)[i].attributes.device_class) && !a._hass.entities[i]?.hidden).sort((x, y) => nm(a, x).localeCompare(nm(a, y), "de"));
  const only = (l) => (l.length === 1 ? l[0] : "");
  const clock = (iso) => { const d = new Date(iso); return `${d.toLocaleDateString("de-DE", { day: "numeric", month: "long" })}, ${d.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" })} Uhr`; };
  const MIN = (n) => `${n} min`;

  function page(a, { grp, text, toggle, pick, drop, select }) {
    const r = rule(a), intro = "Weckt das Tablet an der Wand, sobald sein Bewegungsmelder jemanden bemerkt.";
    if (!("on" in r)) return ["Wandpanel", intro, grp("", "", "Verfügbar nach dem Neustart von Home Assistant.")];
    const F = fully(a), scr = r.screen, devs = Object.entries(a._base?.devices || {}), set = (k, x = "") => `data-act="wpset" data-k="${k}"${x}`, val = (k) => `data-act="wpval" data-k="${k}"`;
    const list = r.sensors, rest = sensors(a).filter((i) => !list.includes(i)), st = a._cfg.tablet_state || {}, own = mine(a), known = !!scr && !!S(a)[scr];
    const here = [["", model(a) ? `Automatisch am Modell ${model(a)}` : "Automatisch"], ...(a._dev && !devs.some(([i]) => i === a._dev) ? [[a._dev, "Dieses Gerät"]] : []), ...devs.map(([i, d]) => [i, i === a._dev ? `${d.name} (dieses Gerät)` : d.name]), ...(r.client && r.client !== a._dev && !devs.some(([i]) => i === r.client) ? [[r.client, "Festgelegtes Tablet"]] : [])];
    return ["Wandpanel", intro,
      grp("", toggle("Bei Bewegung aufwecken", "", r.on, set("on"))) +
      grp("Tablet", drop("Bildschirm", "Tablet mit Fully Kiosk Browser", "wp-screen", [["", F.length ? "Keins" : "Kein Fully Kiosk gefunden"], ...F.map((i) => [i, a._hass.devices?.[a._hass.entities[i].device_id]?.name_by_user || a._hass.devices?.[a._hass.entities[i].device_id]?.name || nm(a, i)]), ...(scr && !F.includes(scr) ? [[scr, `${nm(a, scr)} (nicht erreichbar)`]] : [])], scr, val("screen")) +
        drop("Home-Panel auf dem Tablet", own ? "Das ist dieses Gerät" : st.seen ? `Zuletzt gemeldet: ${clock(st.seen)}` : "Hat sich noch nicht gemeldet", "wp-client", here, r.client, val("client")) +
        (own ? "" : `<button class="sr" data-act="wphere"><span class="ic">${ico("mdi:tablet")}</span>${text("Dieses Gerät ist das Wandpanel", "Nur antippen, wenn du gerade am Tablet stehst")}</button>`),
        "Ohne Fully Kiosk kann Home-Panel nur den Bildschirmschoner beenden, nicht den Bildschirm einschalten.") +
      grp("Bewegungsmelder", list.map((i) => `<div class="sr" data-key="wp-${esc(i)}"><span class="ic">${ico("mdi:motion-sensor")}</span>${text(nm(a, i), !S(a)[i] || ["unavailable", "unknown"].includes(S(a)[i].state) ? "Nicht erreichbar" : S(a)[i].state === "on" ? "Bewegung" : "Ruhig")}<button class="rb" data-act="wpdel" data-id="${esc(i)}" aria-label="${esc(nm(a, i))} entfernen">${ico("mdi:close")}</button></div>`).join("") +
        drop(list.length ? "Weiterer Melder" : "Melder", list.length ? "Es genügt, wenn einer etwas bemerkt" : "Welcher Melder gehört zum Tablet?", "wp-add", [["", "Auswählen"], ...rest.map((i) => [i, nm(a, i)])], "", val("add"))) +
      grp("Bei Bewegung", (known ? toggle("Bildschirm einschalten", "Und nach der Wartezeit unten wieder ausschalten", r.power, set("power")) : "") + toggle("Bildschirmschoner beenden", "Zeigt sofort das Dashboard und lässt es an, solange Bewegung ist", r.wake, set("wake"))) +
      grp("Ohne Bewegung", select("Bildschirmschoner nach", "Seit der letzten Bewegung oder Berührung", "wp-saver", [[0, "Wie unter Anzeige"], ...[1, 2, 5, 10, 15, 30].map((n) => [n, MIN(n)])], r.saver, val("saver")) +
        (known && r.power ? select("Bildschirm aus nach", "Spart Strom und schont das Display", "wp-off", [[0, "Nie"], ...[1, 2, 5, 10, 15, 30, 60].map((n) => [n, MIN(n)])], r.off, val("off")) : ""), known && r.power && r.off && r.saver && r.off <= r.saver ? "Der Bildschirm geht aus, bevor der Bildschirmschoner erscheint." : "") +
      grp("Nachts", pick("Verhalten", "", "wp-night", [["gleich", "Wie tagsüber"], ...(known ? [["dunkel", "Gedimmt"]] : []), ["aus", "Nicht wecken"]], r.night, val("night")) +
        (r.night === "gleich" ? "" : `<label class="sr">${text("Von")}<input type="time" id="wp-from" ${val("from")} value="${esc(r.from)}"></label><label class="sr">${text("Bis")}<input type="time" id="wp-to" ${val("to")} value="${esc(r.to)}"></label>`) +
        (r.night === "dunkel" && known ? [["bright", "Helligkeit tagsüber"], ["dim", "Helligkeit nachts"]].map(([k, t]) => { const b = (n, icon, w) => `<button class="rb" data-act="wpstep" data-k="${k}" data-v="${n}" aria-label="${t} ${w}"${(n < 0 ? r[k] <= 1 : r[k] >= 100) ? " disabled" : ""}>${ico(icon)}</button>`;
          return `<div class="sr" data-key="wp-${k}">${text(t)}${b(-5, "mdi:minus", "kleiner")}<label class="mtr"><input type="number" inputmode="numeric" min="1" max="100" value="${r[k]}" id="wp-${k}" ${val(k)} aria-label="${t}"/>%</label>${b(5, "mdi:plus", "größer")}</div>`; }).join("") : ""),
        r.night === "aus" ? `Bewegung weckt das Tablet in dieser Zeit nicht.${known && r.power ? " Der Bildschirm geht aus und lässt sich nur am Gerät selbst einschalten, zum Beispiel mit der Einschalttaste." : ""}` : "") +
      (known ? grp("Sicherheit", toggle("Bei Rauchalarm einschalten", "Auch nachts, bei „Gedimmt“ mit voller Helligkeit", r.smoke, set("smoke"))) +
        grp("Probe", `<button class="sr" data-act="wptest"><span class="ic">${ico("mdi:monitor-shimmer")}</span>${text("Bildschirm kurz aus- und einschalten", "Bleibt etwa sechs Sekunden dunkel")}</button>`) : "")];
  }
  const value = (a) => { const r = rule(a); return !r.on ? "Aus" : !r.sensors?.length ? "Melder fehlt" : moving(a) ? "Bewegung" : "Ein"; };

  function click(a, act, d) {
    const r = rule(a);
    if (act === "wpset") {
      const part = { [d.k]: !r[d.k] };
      if (d.k === "on" && !r.on) {       // beim ersten Einschalten uebernehmen, was eindeutig ist
        if (!r.screen) part.screen = only(fully(a));
        if (!r.sensors.length) { const hit = only(sensors(a).filter((i) => /terminal|tablet|dashboard|wandpanel/i.test(`${i} ${nm(a, i)}`))); if (hit) part.sensors = [hit]; }
      }
      save(a, part); return true;
    }
    if (act === "wpdel") { save(a, { sensors: r.sensors.filter((i) => i !== d.id) }); return true; }
    if (act === "wpstep") { save(a, { [d.k]: Math.max(1, Math.min(100, r[d.k] === 1 && d.v > 0 ? 5 : r[d.k] + Number(d.v))) }); return true; }
    if (act === "wphere") { const id = H.ensureDevice(a); if (id) save(a, { client: id }); else a._say("Dieser Browser speichert nichts dauerhaft, das Tablet lässt sich hier nicht festlegen"); return true; }
    if (act === "wptest") { a._say("Probe läuft"); a._hass.callWS({ type: "home_panel/tablet/test" }).then(() => a._say("Bildschirm wurde aus- und wieder eingeschaltet"), (e) => a._say(`Probe fehlgeschlagen: ${e?.message || "unbekannter Fehler"}`)); return true; }
    return false;
  }
  function change(a, act, d, v) {
    if (act !== "wpval") return false;
    const k = d.k, r = rule(a);
    if (k === "add") { if (v) save(a, { sensors: [...r.sensors, v] }); }
    else if (["saver", "off"].includes(k)) save(a, { [k]: Number(v) });
    else if (["bright", "dim"].includes(k)) { const n = Math.round(Number(v)); if (v !== "" && n >= 1 && n <= 100) save(a, { [k]: n }); else a._queue(); }
    else if (["from", "to"].includes(k)) { if (/^\d\d:\d\d$/.test(v)) save(a, { [k]: v }); else a._queue(); }
    else save(a, { [k]: v });
    return true;
  }
  const watch = (a) => [...(rule(a).on ? rule(a).sensors : []), ...(a._view?.type === "settings" && a._view.id === "wandpanel" ? [rule(a).screen, ...(rule(a).sensors || [])] : [])];
  return { step, shown, holds, minutes, touch, page, value, click, change, watch };
}
