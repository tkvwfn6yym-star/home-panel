/* ============================================================================
 * Easy-Home-Panel - Wandpanel: Tablet an der Wand mit eigenem Bewegungsmelder
 * Hier: Bildschirmschoner nach Bewegung beenden und starten (laeuft nur auf dem
 * Tablet selbst) und die Einstellungen. Den Bildschirm schaltet tablet.py in
 * Home Assistant. Tasten "wp...", gespeichert unter "tablet".
 * ========================================================================== */
import { tr, LOC, HOUR } from "./texte.js?v=0.61.0";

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
  const sensors = (a) => Object.keys(S(a)).filter((i) => i.startsWith("binary_sensor.") && ["motion", "occupancy", "presence"].includes(S(a)[i].attributes.device_class) && !a._hass.entities[i]?.hidden).sort((x, y) => nm(a, x).localeCompare(nm(a, y), LOC));
  const only = (l) => (l.length === 1 ? l[0] : "");
  const clock = (iso) => { const d = new Date(iso); return tr("{0}, {1} Uhr", d.toLocaleDateString(LOC, { day: "numeric", month: "long" }), d.toLocaleTimeString(LOC, { hour: HOUR(), minute: "2-digit" })); };
  const MIN = (n) => tr("{0} min", n);

  function page(a, { grp, text, toggle, pick, drop, select }) {
    const r = rule(a), intro = tr("Ein fest montiertes Tablet wacht auf, sobald sein Bewegungsmelder jemanden bemerkt, und kann danach wieder dunkel werden.");
    if (!("on" in r)) return [tr("Wandpanel"), intro, grp("", "", tr("Verfügbar nach dem Neustart von Home Assistant."))];
    const F = fully(a), scr = r.screen, devs = Object.entries(a._base?.devices || {}), set = (k, x = "") => `data-act="wpset" data-k="${k}"${x}`, val = (k) => `data-act="wpval" data-k="${k}"`;
    const list = r.sensors, rest = sensors(a).filter((i) => !list.includes(i)), st = a._cfg.tablet_state || {}, own = mine(a), known = !!scr && !!S(a)[scr];
    const here = [["", model(a) ? tr("Automatisch am Modell {0}", model(a)) : tr("Automatisch")], ...(a._dev && !devs.some(([i]) => i === a._dev) ? [[a._dev, tr("Dieses Gerät")]] : []), ...devs.map(([i, d]) => [i, i === a._dev ? tr("{0} (dieses Gerät)", d.name) : d.name]), ...(r.client && r.client !== a._dev && !devs.some(([i]) => i === r.client) ? [[r.client, tr("Festgelegtes Tablet")]] : [])];
    return [tr("Wandpanel"), intro,
      grp("", toggle(tr("Bei Bewegung aufwecken"), "", r.on, set("on"))) +
      grp("Tablet", drop(tr("Bildschirm"), tr("Tablet mit Fully Kiosk Browser"), "wp-screen", [["", F.length ? tr("Keins") : tr("Kein Fully Kiosk gefunden")], ...F.map((i) => [i, a._hass.devices?.[a._hass.entities[i].device_id]?.name_by_user || a._hass.devices?.[a._hass.entities[i].device_id]?.name || nm(a, i)]), ...(scr && !F.includes(scr) ? [[scr, tr("{0} (nicht erreichbar)", nm(a, scr))]] : [])], scr, val("screen")) +
        drop("Easy-Home-Panel auf dem Tablet", own ? tr("Das ist dieses Gerät") : st.seen ? tr("Zuletzt gemeldet: {0}", clock(st.seen)) : tr("Hat sich noch nicht gemeldet"), "wp-client", here, r.client, val("client")) +
        (own ? "" : `<button class="sr" data-act="wphere"><span class="ic">${ico("mdi:tablet")}</span>${text(tr("Dieses Gerät ist das Wandpanel"), tr("Nur antippen, wenn du gerade am Tablet stehst"))}</button>`),
        tr("Ohne Fully Kiosk kann Easy-Home-Panel nur den Bildschirmschoner beenden, nicht den Bildschirm einschalten.")) +
      grp(tr("Bewegungsmelder"), list.map((i) => `<div class="sr" data-key="wp-${esc(i)}"><span class="ic">${ico("mdi:motion-sensor")}</span>${text(nm(a, i), !S(a)[i] || ["unavailable", "unknown"].includes(S(a)[i].state) ? tr("Nicht erreichbar") : S(a)[i].state === "on" ? tr("Bewegung") : tr("Ruhig"))}<button class="rb" data-act="wpdel" data-id="${esc(i)}" aria-label="${tr("{0} entfernen", esc(nm(a, i)))}">${ico("mdi:close")}</button></div>`).join("") +
        drop(list.length ? tr("Weiterer Melder") : tr("Melder"), list.length ? tr("Ein Melder genügt zum Aufwecken") : tr("Welcher Melder gehört zum Tablet?"), "wp-add", [["", tr("Auswählen")], ...rest.map((i) => [i, nm(a, i)])], "", val("add"))) +
      grp(tr("Bei Bewegung"), (known ? toggle(tr("Bildschirm einschalten"), tr("Und nach der Wartezeit wieder aus"), r.power, set("power")) : "") + toggle(tr("Bildschirmschoner beenden"), tr("Das Dashboard bleibt sichtbar, solange sich jemand bewegt"), r.wake, set("wake"))) +
      grp(tr("Ohne Bewegung"), select(tr("Bildschirmschoner nach"), tr("Seit der letzten Bewegung oder Berührung"), "wp-saver", [[0, tr("Wie unter „Bildschirmschoner“")], ...[1, 2, 5, 10, 15, 30].map((n) => [n, MIN(n)])], r.saver, val("saver")) +
        (known && r.power ? select(tr("Bildschirm aus nach"), tr("Spart Strom und schont das Display"), "wp-off", [[0, tr("Nie")], ...[1, 2, 5, 10, 15, 30, 60].map((n) => [n, MIN(n)])], r.off, val("off")) : ""), known && r.power && r.off && r.saver && r.off <= r.saver ? tr("Der Bildschirm geht aus, bevor der Bildschirmschoner erscheint.") : "") +
      grp(tr("Nachts"), pick(tr("Verhalten"), "", "wp-night", [["gleich", tr("Wie tagsüber")], ...(known ? [["dunkel", tr("Gedimmt")]] : []), ["aus", tr("Nicht wecken")]], r.night, val("night")) +
        (r.night === "gleich" ? "" : `<label class="sr">${text(tr("Von"))}<input type="time" id="wp-from" ${val("from")} value="${esc(r.from)}"></label><label class="sr">${text(tr("Bis"))}<input type="time" id="wp-to" ${val("to")} value="${esc(r.to)}"></label>`) +
        (r.night === "dunkel" && known ? [["bright", tr("Helligkeit tagsüber")], ["dim", tr("Helligkeit nachts")]].map(([k, t]) => { const b = (n, icon, w) => `<button class="rb" data-act="wpstep" data-k="${k}" data-v="${n}" aria-label="${t} ${w}"${(n < 0 ? r[k] <= 1 : r[k] >= 100) ? " disabled" : ""}>${ico(icon)}</button>`;
          return `<div class="sr" data-key="wp-${k}">${text(t)}${b(-5, "mdi:minus", tr("kleiner"))}<label class="mtr"><input type="number" inputmode="numeric" min="1" max="100" value="${r[k]}" id="wp-${k}" ${val(k)} aria-label="${t}"/>%</label>${b(5, "mdi:plus", tr("größer"))}</div>`; }).join("") : ""),
        r.night === "aus" ? tr("Bewegung weckt das Tablet in dieser Zeit nicht.{0}", known && r.power ? tr(" Der Bildschirm geht aus und lässt sich nur am Gerät selbst einschalten, zum Beispiel mit der Einschalttaste.") : "") : "") +
      (known ? grp(tr("Sicherheit"), toggle(tr("Bei Rauchalarm einschalten"), tr("Auch nachts und immer mit voller Helligkeit"), r.smoke, set("smoke"))) +
        grp(tr("Probe"), `<button class="sr" data-act="wptest"><span class="ic">${ico("mdi:monitor-shimmer")}</span>${text(tr("Bildschirm kurz aus- und einschalten"), tr("Bleibt etwa sechs Sekunden dunkel"))}</button>`) : "")];
  }
  const value = (a) => { const r = rule(a); return !r.on ? tr("Aus") : !r.sensors?.length ? tr("Melder fehlt") : moving(a) ? tr("Bewegung") : tr("Ein"); };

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
    if (act === "wphere") { const id = H.ensureDevice(a); if (id) save(a, { client: id }); else a._say(tr("Dieser Browser speichert nichts dauerhaft, das Tablet lässt sich hier nicht festlegen")); return true; }
    if (act === "wptest") { a._say(tr("Probe läuft")); a._hass.callWS({ type: "home_panel/tablet/test" }).then(() => a._say(tr("Bildschirm wurde aus- und wieder eingeschaltet")), (e) => a._say(tr("Probe fehlgeschlagen: {0}", e?.message || tr("unbekannter Fehler")))); return true; }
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
