/* ============================================================================
 * Easy-Home-Panel - Rauchmelder: Alarm ueber den ganzen Bildschirm, Statuskarte, Einstellungen
 * Gemeldet und geschaltet wird in Home Assistant (smoke.py). Der Alarm hier haengt nur vom
 * Zustand der Melder ab, damit er auch ohne diesen Teil erscheint. Tasten "sm...".
 * ========================================================================== */
import { tr, LOC, HOUR } from "./texte.js?v=0.62.0";
const TYPES = { smoke: tr("Rauch"), gas: tr("Gas"), carbon_monoxide: tr("Kohlenmonoxid") };

export function makeSmoke(H) {
  const { esc, ico, DEAD } = H, S = (a) => a._hass.states;
  const rule = (a) => a._cfg.smoke || {}, live = (a) => a._cfg.smoke_state || {};
  const all = (a) => Object.keys(S(a)).filter((i) => i.startsWith("binary_sensor.") && TYPES[S(a)[i].attributes.device_class]);
  const known = (a, id) => (live(a).detectors || []).find((d) => d.e === id) || {};
  const area = (a, id) => a._hass.areas[a._areaOf(id)];
  const place = (a, id) => { const r = area(a, id), f = r && a._hass.floors?.[r.floor_id]; return r ? [r.name, f?.name].filter(Boolean).join(", ") : tr("Melder ohne Raum"); };
  // Alarm: Melder ist an, oder Home Assistant kennt ihn als ausgeloest, obwohl er inzwischen verschwunden ist
  const active = (a) => { const h = live(a).alarms || {}, l = all(a).filter((i) => S(a)[i].state === "on" || h[i]);      // h kommt aus smoke.py und endet erst mit der Entwarnung
    return [...l, ...Object.keys(h).filter((i) => !S(a)[i])].map((i) => ({ id: i, at: h[i] || S(a)[i]?.last_changed })).sort((x, y) => (x.at < y.at ? -1 : 1)); };
  // Sirenen heulen ohne Rauchmeldung, oder es laeuft ein Probealarm fuer alle Geraete (beides aus smoke.py)
  const wail = (a) => (active(a).length ? null : live(a).siren || null), probe = (a) => (active(a).length || live(a).siren ? null : live(a).probe || null);
  const loud = (a) => !!(active(a).length || wail(a) || probe(a));
  const seen = (a, l) => live(a).ack || a._smSeen === l.map((x) => x.id).join();
  // Zustand eines Melders: [Art, Text]
  function health(a, id) {
    const s = S(a)[id], d = known(a, id), level = Number(S(a)[d.level]?.state);
    if (s?.state === "on") return ["alarm", tr("{0} erkannt", TYPES[s.attributes.device_class])];
    if (!s || DEAD.includes(s.state)) return ["bad", tr("Nicht erreichbar")];
    if (S(a)[d.low]?.state === "on" || level <= 10) return ["bad", tr("Batterie schwach{0}", Number.isFinite(level) ? `, ${Math.round(level)} %` : "")];
    return ["ok", tr("In Ordnung{0}", Number.isFinite(level) ? tr(", Batterie {0} %", Math.round(level)) : "")];
  }

  /* ---- Alarm ueber alles ---- */
  const clock = (t) => new Date(t).toLocaleTimeString(LOC, { hour: HOUR(), minute: "2-digit" });
  const screen = (tag, title, places, text, buttons, note) => `<div class="smoke" data-key="smoke" role="alertdialog" aria-modal="true" aria-label="${esc(title)}"><div>
      ${tag ? `<p class="probe">${esc(tag)}</p>` : ""}${ico("mdi:smoke-detector-variant")}<h1>${esc(title)}</h1><ul>${places.map((r) => `<li>${esc(r)}</li>`).join("")}</ul>
      <p>${esc(text)}</p><div class="smb">${buttons}</div><small>${esc(note)}</small></div></div>`;
  function sirens(a, w) {                // Sirene laeuft, aber kein Melder meldet Rauch
    if (live(a).ack && !a._smOpen) return `<button class="smbar" data-key="smbar" data-act="smopen" role="alert">${ico("mdi:smoke-detector-variant-alert")}<b>${tr("Rauchmelder heulen: {0}", esc(w.places.join("; ")))}</b></button>`;
    return screen("", tr("Rauchmelder heulen!"), w.places, tr("Seit {0} Uhr. Kein Melder hat Rauch gemeldet. Sofort nachsehen, bei Rauch alle warnen, Haus verlassen, Notruf 112.", clock(w.at)),
      `${a._phone ? `<a class="wide" href="tel:112">${ico("mdi:phone")}${tr("112 anrufen")}</a>` : ""}<button class="wide" data-act="smoff">${tr("Sirenen ausschalten")}</button><button class="wide" data-act="${live(a).ack ? "smclose" : "smack"}">${live(a).ack ? tr("Verkleinern") : tr("Gesehen")}</button>`, tr("Der Alarm endet, sobald alle Sirenen aus sind."));
  }
  function overlay(a) {
    const w = wail(a), p = probe(a); if (!a._smDemo && (w || p)) return w ? sirens(a, w) : screen(tr("Probe, kein echter Alarm"), tr("Rauch erkannt!"), [p.place], tr("Seit {0} Uhr. So sieht der Alarm auf allen Endgeräten aus.", clock(p.at)), `<button class="wide" data-act="smack">${tr("Probe beenden")}</button>`, tr("Endet nach einer Minute von selbst."));
    const demo = a._smDemo, l = demo ? [{ id: "", at: new Date(demo).toISOString() }] : active(a); if (!l.length) { a._smSeen = null; return ""; }
    const kinds = demo ? tr("Rauch") : [...new Set(l.map((x) => TYPES[S(a)[x.id]?.attributes.device_class] || tr("Rauch")))].join(tr(tr(" und "))), rooms = demo ? [tr("Beispielraum, EG")] : [...new Set(l.map((x) => place(a, x.id)))];
    const mute = !demo && l.every((x) => (live(a).muted || []).includes(x.id));      // alle am Geraet stummgeschaltet
    if (!demo && seen(a, l) && !a._smOpen) return `<button class="smbar" data-key="smbar" data-act="smopen" role="alert">${ico("mdi:smoke-detector-variant-alert")}<b>${mute ? tr("Melder stummgeschaltet, keine Entwarnung") : esc(kinds)}: ${esc(rooms.join("; "))}</b></button>`;
    const at = new Date(l[0].at).toLocaleTimeString(LOC, { hour: HOUR(), minute: "2-digit" });
    return `<div class="smoke" data-key="smoke" role="alertdialog" aria-modal="true" aria-label="${tr("{0} erkannt", esc(kinds))}"><div>
      ${demo ? `<p class="probe">${tr("Probe, kein echter Alarm")}</p>` : ""}${ico("mdi:smoke-detector-variant")}<h1>${tr("{0} erkannt!", esc(kinds))}</h1><ul>${rooms.map((r) => `<li>${esc(r)}</li>`).join("")}</ul>
      <p>${tr("Seit {0} Uhr. {1}", at, mute ? tr("Der Melder wurde stummgeschaltet und misst gerade nicht. Das ist keine Entwarnung: selbst nachsehen, bei Rauch Haus verlassen, Notruf 112.") : tr("Alle warnen, Haus verlassen, Notruf 112."))}</p>
      <div class="smb">${a._phone && !demo ? `<a class="wide" href="tel:112">${ico("mdi:phone")}${tr("112 anrufen")}</a>` : ""}<button class="wide" data-act="${demo ? "smdemo" : seen(a, l) ? "smclose" : "smack"}">${demo ? tr("Probe beenden") : seen(a, l) ? tr("Verkleinern") : tr("Gesehen")}</button></div>
      <small>${tr("{0} Der auslösende Melder lässt sich nur am Gerät stummschalten.", seen(a, l) && !demo ? mute ? tr("Der Alarm endet, sobald die Stummschaltung vorbei ist und der Melder keinen Rauch mehr meldet.") : tr("Der Alarm endet, sobald kein Melder mehr anschlägt.") : tr("„Gesehen“ beendet die Wiederholung auf den Handys und die mitlaufenden Sirenen."))}</small></div></div>`;
  }

  /* ---- Statuskarte: [Kennung, Symbol, Titel, Unterzeile, hervorheben, Geraete], wie _groups in home-panel.js ---- */
  function card(a) {
    const l = all(a); if (!l.length) return null;
    const h = l.map((i) => [i, ...health(a, i)]), hot = h.filter((x) => x[1] === "alarm"), bad = h.filter((x) => x[1] === "bad");
    const title = hot.length ? hot[0][2] : bad.length === 1 ? `${area(a, bad[0][0])?.name || tr("Melder ohne Raum")}: ${bad[0][2]}` : bad.length ? tr("{0} Melder prüfen", bad.length) : l.length === 1 ? tr("In Ordnung") : tr("Alle {0} in Ordnung", l.length);
    return ["smoke", hot.length ? "mdi:smoke-detector-variant-alert" : bad.length ? "mdi:smoke-detector-variant-off" : "mdi:smoke-detector-variant", title, tr("Rauchmelder"), hot.length + bad.length, l];
  }
  const rows = (a, l) => `<ul class="rows">${l.map((i) => { const [k, t] = health(a, i), r = area(a, i); return `<li class="row${k === "alarm" ? " on" : ""}${k === "bad" ? " smbad" : ""}" data-key="r-${esc(i)}"><button class="who" data-act="more" data-e="${esc(i)}"><span class="ic">${ico(k === "ok" ? "mdi:smoke-detector-variant" : "mdi:smoke-detector-variant-alert")}</span><span class="tx"><b>${esc(r?.name || tr("Noch kein Raum"))}</b><small>${esc(t)}</small></span></button></li>`; }).join("")}</ul>`;
  const inRoom = (a, r) => { const l = all(a).filter((i) => a._areaOf(i) === r.area_id); return l.length ? `<section data-key="k-smoke"><h3>${tr("Rauchmelder")}</h3>${rows(a, l)}</section>` : ""; };
  const hot = (a, r) => { const i = active(a).find((x) => a._areaOf(x.id) === r.area_id); return i ? tr("{0} erkannt!", TYPES[S(a)[i.id]?.attributes.device_class] || tr("Rauch")) : ""; };

  /* ---- Einstellungen > Sicherheit ---- */
  function page(a, { grp, text, toggle, pick, select }) {
    const r = rule(a), s = live(a), l = all(a), ready = "phones" in r, lost = l.filter((i) => !area(a, i)), nm = (i) => S(a)[i]?.attributes.friendly_name || i;
    const phones = [...new Set([...Object.keys(s.phones || {}), ...(r.phones || [])])], covers = Object.keys(S(a)).filter((i) => i.startsWith("cover.") && !a._hass.entities[i]?.hidden && a._areaOf(i) && !Array.isArray(S(a)[i].attributes.entity_id)).sort((x, y) => nm(x).localeCompare(nm(y), LOC));
    const siren = (s.detectors || []).some((d) => d.siren), on = (k, v) => `data-act="smset" data-k="${k}"${v ? ` data-id="${esc(v)}"` : ""}`;
    const day = (t) => new Date(t).toLocaleString(LOC, { day: "numeric", month: "long", hour: HOUR(), minute: "2-digit" });
    if (!l.length) return [tr("Rauchmelder"), "", grp("", "", tr("In Home Assistant gibt es keinen Rauch-, Gas- oder CO-Melder."))];
    return [tr("Rauchmelder"), tr("Bei Rauch erscheint der Alarm immer auf allen Endgeräten mit geöffnetem Easy-Home-Panel. Hier wählst du, was zusätzlich geschieht."),
      grp(tr("Melder"), l.map((i) => { const [k, t] = health(a, i), ok = area(a, i); return `<div class="sr" data-key="sd-${esc(i)}"><span class="ic${k === "ok" ? "" : " smi"}">${ico(k === "ok" ? "mdi:smoke-detector-variant" : "mdi:smoke-detector-variant-alert")}</span>${text(ok ? place(a, i) : tr("Noch kein Raum"), ok ? t : `${t}. ${nm(i)}`)}</div>`; }).join(""),
        lost.length ? `<b>${tr("{0} noch keinen Raum.", lost.length === 1 ? tr("Ein Melder hat") : tr("{0} Melder haben", lost.length))}</b> ${tr("Bei Alarm fehlt dann die Angabe, wo es brennt. Weise ihn in Home Assistant unter Einstellungen > Geräte einem Bereich zu.")}` : "") +
      (!ready ? grp("", "", tr("Meldungen aufs Handy sind nach dem Neustart von Home Assistant verfügbar.")) :
        grp(tr("Meldung aufs Handy"), phones.map((p) => toggle(s.phones?.[p] || p, s.phones?.[p] ? "" : tr("Zurzeit nicht vorhanden"), r.phones.includes(p), on("phones", p))).join("") || "", phones.length ? tr("Laut, auch bei „Nicht stören“. Wiederholt alle zwei Minuten, bis jemand auf „Gesehen“ tippt. Auf dem iPhone müssen kritische Hinweise in der App von Home Assistant erlaubt sein.{0}", r.phones.length ? "" : ` <b>${tr("Zurzeit bekommt niemand eine Meldung.")}</b>`) : tr("Kein Handy mit der App von Home Assistant gefunden.")) +
        grp(tr("Bei Alarm einschalten"), (siren ? toggle(tr("Sirenen aller Rauchmelder"), tr("Der Alarm ist im ganzen Haus zu hören"), r.sirens, on("sirens")) : "") + toggle(tr("Alle Lampen mit voller Helligkeit"), tr("Nur Lampen, die einem Raum zugeordnet sind"), r.lights, on("lights"))) +
        (covers.length ? grp(tr("Bei Alarm öffnen"), covers.map((c) => toggle(nm(c), area(a, c)?.name || "", r.covers.includes(c), on("covers", c))).join(""), tr("Offene Rollläden halten Fluchtwege frei und Helfer sehen hinein. Nach dem Alarm bleiben sie offen.")) : "") +
        ("voice" in r ? voicePage(a, r, s, { grp, toggle, pick, select, on }) : "") +
        grp(tr("Umfang des Probealarms"), toggle(tr("Durchsage"), r.voice ? "" : tr("Zurzeit ausgeschaltet, siehe oben"), (r.scope || []).includes("voice"), on("scope", "voice"), !r.voice) +
          toggle(tr("Lampen"), r.lights ? tr("Alle Lampen gehen hell an") : tr("Oben unter „Bei Alarm einschalten“ ausgeschaltet"), (r.scope || []).includes("lights"), on("scope", "lights"), !r.lights) +
          toggle(tr("Rollläden"), r.covers.length ? tr("{0} hoch", r.covers.length === 1 ? tr("Der gewählte fährt") : tr("Die {0} gewählten fahren", r.covers.length)) : tr("Oben ist keiner gewählt"), (r.scope || []).includes("covers"), on("scope", "covers"), !r.covers.length),
          tr("Alarmbild und Handymeldung gehören immer dazu. Danach stehen Lampen und Rollläden wieder wie vorher. Gilt auch für die Prüftaste am Melder.")) +
        grp(tr("Hinweise zur Wartung"), toggle(tr("Bei Störung benachrichtigen"), tr("Bei schwacher Batterie oder wenn ein Melder über eine Stunde fehlt"), r.service, on("service"))) +
        `<section class="sg" data-key="sm-test"><h3>${tr("Probe")}</h3><div class="smt"><button class="wide" data-act="smdemo">${tr("Alarmbild nur hier zeigen")}</button><button class="wide" data-act="smtest" data-id="push">${tr("Probealarm auf allen Endgeräten")}</button>${siren ? `<button class="wide" data-act="smtest" data-id="siren">${tr("Sirenen testen")}</button>` : ""}</div><p class="hint">${tr("Der Probealarm zeigt das Alarmbild auf allen Endgeräten mit geöffnetem Easy-Home-Panel und schickt die Meldung an die gewählten Handys. Dasselbe geschieht, wenn du die Prüftaste eines Melders etwa drei Sekunden drückst. Teste so regelmäßig jeden Melder. Easy-Home-Panel ergänzt Rauchmelder, ersetzt sie aber nicht.")}</p></section>` +
        (s.log?.length ? grp(tr("Letzte Alarme"), s.log.map((x) => `<div class="sr">${text(x.place, x.kind)}<span class="val">${esc(day(x.from))}</span></div>`).join("")) : ""))];
  }
  /* Durchsage auf Lautsprechern. Beim ersten Einschalten sind alle echten Lautsprecher gewaehlt */
  function voicePage(a, r, s, { grp, toggle, pick, select, on }) {
    const list = H.media().speakers(a), lost = r.speakers.filter((i) => !list.some(([e]) => e === i)).map((i) => [i, S(a)[i]?.attributes.friendly_name || i, tr("Zurzeit nicht erreichbar")]), eng = Object.entries(s.engines || {});
    if (!eng.length) return grp(tr("Durchsage"), "", tr("Dafür braucht Home Assistant eine Sprachausgabe, zum Beispiel Piper, Home Assistant Cloud oder Google Übersetzer."));
    return grp(tr("Durchsage"), toggle(tr("Alarm auf Lautsprechern durchsagen"), tr("Nennt Raum und Etage, alle 30 Sekunden, bis jemand „Gesehen“ antippt"), r.voice, 'data-act="smvoice"') +
        (r.voice ? pick(tr("Lautstärke"), tr("Nur für die Durchsage"), "sm-vol", [[30, "30 %"], [50, "50 %"], [70, "70 %"], [100, "100 %"]], r.volume, 'data-act="smval" data-k="volume"') +
          (eng.length > 1 ? select(tr("Stimme"), tr("Fällt sie aus, übernimmt die nächste"), "sm-eng", [["", tr("Automatisch")], ...eng], r.engine, 'data-act="smval" data-k="engine"') : "") : ""),
        r.voice ? tr("Laufende Musik geht danach weiter. Die Durchsagen sind gespeichert und funktionieren auch ohne Internet.") : "") +
      (r.voice ? grp(tr("Lautsprecher"), [...list, ...lost].map(([i, n, sub]) => toggle(n, sub, r.speakers.includes(i), on("speakers", i))).join("") + `<button class="sr go2" data-act="smtest" data-id="voice"${r.speakers.length ? "" : " disabled"}><span class="tx"><b>${tr("Durchsage testen")}</b><small>${tr("Kurzer Satz auf allen gewählten Lautsprechern")}</small></span>${ico("mdi:volume-high")}</button>`, r.speakers.length ? "" : `<b>${tr("Zurzeit ist kein Lautsprecher gewählt.")}</b>`) : "");
  }
  const status = (a) => { const c = card(a); return c ? (c[4] ? tr("Prüfen") : tr("{0} in Ordnung", c[5].length)) : ""; };

  // Was ein Probealarm alles tut, fuer die Rueckfrage
  function also(a) {
    const r = rule(a), sc = r.scope || [], l = [tr("Alarmbild auf allen Endgeräten")];
    if (r.phones.length) l.push(tr("laute Meldung auf die gewählten Handys")); if (r.voice && r.speakers.length && sc.includes("voice")) l.push(tr("Durchsage")); if (r.lights && sc.includes("lights")) l.push(tr("alle Lampen hell")); if (r.covers.length && sc.includes("covers")) l.push(tr("Rollläden hoch"));
    return tr("Eine Minute lang: {0}.", l.join(", "));
  }
  // Auswahlfelder: Lautstaerke und Stimme
  function change(a, act, d, v) {
    if (act !== "smval") return false;
    a._save({ smoke: { ...rule(a), [d.k]: d.k === "volume" ? Number(v) : v } }); return true;
  }
  function click(a, act, d) {
    const ws = (m, ok) => a._hass.callWS(m).then(ok).catch((e) => a._say(tr("Hat nicht geklappt: {0}", e?.message || tr("unbekannter Fehler"))));
    if (act === "smack") { a._smSeen = active(a).map((x) => x.id).join(); a._smOpen = false; a._queue(); ws({ type: "home_panel/smoke/ack" }); return true; }
    if (act === "smoff") { a._say(tr("Sirenen werden ausgeschaltet")); ws({ type: "home_panel/smoke/silence" }); return true; }
    if (act === "smopen" || act === "smclose") { a._smOpen = act === "smopen"; a._queue(); return true; }
    if (act === "smdemo") { a._smDemo = a._smDemo ? 0 : Date.now(); a._queue(); return true; }
    if (act === "smtest") {
      if (d.id === "voice") { a._ask(tr("Testdurchsage auf allen gewählten Lautsprechern abspielen?"), tr("Abspielen"), () => { a._say(tr("Durchsage wird gestartet")); ws({ type: "home_panel/smoke/test", what: "voice" }, (r) => a._say(tr("Auf {0} gestartet", r.done === 1 ? tr("einem Lautsprecher") : tr("{0} Lautsprechern", r.done)))); }); return true; }
      const push = d.id === "push", go = () => { a._say(push ? tr("Probealarm startet") : tr("Sirenen laufen fünf Sekunden")); ws({ type: "home_panel/smoke/test", what: d.id }, (r) => a._say(push && !r.done ? tr("Probealarm läuft, kein Handy gewählt") : push ? tr("An {0} gesendet", r.done === 1 ? tr("ein Gerät") : tr("{0} Geräte", r.done)) : tr("{0} angesprochen", r.done === 1 ? tr("Eine Sirene") : tr("{0} Sirenen", r.done)))); };
      a._ask(push ? tr("Probealarm starten? {0}", also(a)) : tr("Alle Rauchmelder für fünf Sekunden heulen lassen? Das ist sehr laut."), push ? tr("Starten") : tr("Testen"), go); return true;
    }
    if (act === "smvoice") { const r = rule(a), on = !r.voice; a._save({ smoke: { ...r, voice: on, ...(on && !r.speakers.length ? { speakers: H.media().speakers(a).filter((x) => x[3]).map((x) => x[0]) } : {}) } }); return true; }
    if (act === "smset") { const r = rule(a), v = r[d.k]; a._save({ smoke: { ...r, [d.k]: Array.isArray(v) ? (v.includes(d.id) ? v.filter((x) => x !== d.id) : [...v, d.id]) : !v } }); return true; }
    return false;
  }
  const watch = (a) => (live(a).detectors || []).flatMap((d) => [d.level, d.low]);
  return { change, overlay, active, loud, card, rows, inRoom, hot, page, status, click, watch, has: (a) => all(a).length > 0 };
}

export const SMOKE_CSS = `
.smoke{position:fixed;inset:0;z-index:120;background:#b3140c;color:#fff;display:grid;place-items:center;padding:24px;overflow:auto;text-align:center}
.smoke>div{max-width:760px}.smoke>div>ha-icon{--mdc-icon-size:clamp(88px,16vh,150px);width:var(--mdc-icon-size);height:var(--mdc-icon-size);display:inline-block;animation:smp 1s ease-in-out infinite alternate}@keyframes smp{to{opacity:.45}}
.smoke h1{font-size:clamp(38px,7vw,76px);line-height:1.05;margin:8px 0 14px;color:#fff}.smoke ul{list-style:none;margin:0 0 18px;padding:0;font-size:clamp(26px,4.4vw,46px);font-weight:700;line-height:1.2}
.smoke p{font-size:20px;margin:0 0 24px}.smoke .probe{display:table;background:#fff;color:#8f0f09;font-weight:700;border-radius:20px;padding:6px 18px;margin:0 auto 12px}
.smb{display:flex;gap:12px;justify-content:center;flex-wrap:wrap}.smoke .wide{width:auto;min-width:230px;min-height:60px;font-size:20px;font-weight:700;background:#fff;color:#8f0f09;border-radius:30px;display:flex;align-items:center;justify-content:center;gap:10px;text-decoration:none;padding:0 26px;margin:0}
.smoke small{display:block;color:#ffe3e0;margin:22px auto 0;max-width:52ch;font-size:15px;line-height:1.45}
.smbar{position:fixed;width:max-content;text-align:left;left:50%;transform:translateX(-50%);top:max(10px,env(safe-area-inset-top));z-index:110;display:flex;align-items:center;gap:10px;background:#b3140c;color:#fff;border-radius:26px;padding:12px 22px;font-size:17px;box-shadow:0 6px 24px #0006;max-width:calc(100vw - 24px)}
.smi,.smbad .ic{color:var(--warnc)}.card.on[data-key="g-smoke"] .ic,.row.on[data-key*="smoke"] .ic{background:#b3140c;color:#fff}.smt{display:flex;gap:10px;flex-wrap:wrap}.smt .wide{flex:1 1 200px;margin:0;background:var(--card);box-shadow:var(--sh)}.smt .wide:disabled{opacity:.45}
.sgn .hotn{fill:#fff}.sgn.hot rect,.sgn.hot circle{fill:#b3140c;opacity:1}.sgn.hot text,.sgn.hot .nt{fill:#fff}.sgn.hot path{fill:#fff}
`;
