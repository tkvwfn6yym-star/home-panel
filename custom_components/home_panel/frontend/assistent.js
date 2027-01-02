/* ============================================================================
 * Easy-Home-Panel - Einrichtungs-Assistent
 * Fuehrt beim ersten Start Schritt fuer Schritt durch die wichtigsten Einstellungen.
 * Erster Pruefpunkt sind die Voraussetzungen in Home Assistant (requirements): Ohne
 * Etagen, Bereiche, gute Namen und Energie-Dashboard bleibt Easy-Home-Panel leer. In Home
 * Assistant aendert der Assistent nichts, er nennt nur, was fehlt, und wo man es findet.
 * Jeder Schritt schreibt in dieselben Einstellungen wie die normalen Seiten.
 * a = Panel, H = Hilfen aus home-panel.js, UI = Bausteine aus settings.js
 * ========================================================================== */
import { tr } from "./texte.js?v=0.62.1";

const NEED = [2026, 10];               // wie "homeassistant" in hacs.json
/* Namen, die nichts ueber das Geraet sagen: Funkadressen ("0x2868..."), Modell mit Kennung ("lumi.sensor_a1b2"),
   nackte Entitaets-Kennungen ("light.lampe_3") oder nur die Art ("Light 2"). */
const VAGUE = [/0x[0-9a-f]{6,}/i, /\b(?:[0-9a-f]{2}[:_-]){4,}[0-9a-f]{2}\b/i, /^[a-z_]+\.[a-z0-9_]+$/, /\b(?=[a-z]*\d)(?=\d*[a-z])[0-9a-f]{8,}\b/i,
  /^(?:light|lamp|lampe|licht|switch|schalter|plug|steckdose|sensor|cover|rollladen|device|ger(?:ä|ae)t|entity|unknown|unbenannt|shelly|tasmota|sonoff|esp(?:home)?|tuya|lumi[eè]re|luz|luce|lampada|l[aá]mpara|prise|stekker|enchufe|presa|interrupteur|interruptor|interruttore|schakelaar|capteur|sensore|volet|rolluik|persiana|tapparella|appareil|apparaat|dispositivo)[ _-]*\d*$/i];
export const vague = (name) => { const n = String(name || "").trim(); return !n || VAGUE.some((re) => re.test(n)); };

/* Pruefung der Voraussetzungen. Rein rechnend, damit sie sich testen laesst.
   energy: undefined = wird noch gelesen, null = nicht eingerichtet, sonst Quellen aus energie.js
   Ergebnis je Punkt: { id, state: "ok" | "warn" | "bad", items: [Namen], n: Anzahl, ... } */
export function requirements(hass, kindOf, energy) {
  const E = hass.entities || {}, D = hass.devices || {}, A = hass.areas || {}, S = hass.states, areas = Object.values(A), floors = Object.values(hass.floors || {});
  const use = Object.keys(S).filter((i) => E[i] && !E[i].hidden && !E[i].entity_category && kindOf(hass, i) && !i.startsWith("scene."));
  const areaOf = (i) => E[i].area_id || D[E[i].device_id]?.area_id || "", name = (i) => S[i].attributes.friendly_name || i;
  const device = (i) => { const d = D[E[i].device_id]; return d ? d.name_by_user || d.name || name(i) : name(i); };
  const uniq = (l) => [...new Set(l)].sort((x, y) => x.localeCompare(y)), used = new Set(use.map(areaOf));
  const v = String(hass.config?.version || "0.0").split(".").map(Number), newer = v[0] > NEED[0] || (v[0] === NEED[0] && v[1] >= NEED[1]);
  const homed = areas.filter((r) => r.floor_id), loose = uniq(areas.filter((r) => !r.floor_id && used.has(r.area_id)).map((r) => r.name));
  const stray = uniq(use.filter((i) => !areaOf(i)).map(device)), poor = uniq(use.filter((i) => vague(name(i))).map(name));
  // Gleicher Name, gleiche Art, gleicher Bereich: im Panel nicht zu unterscheiden
  const seen = new Map(); for (const i of use) if (areaOf(i)) { const k = [areaOf(i), kindOf(hass, i), name(i).toLowerCase()].join("|"); seen.set(k, [...(seen.get(k) || []), i]); }
  const twins = uniq([...seen.values()].filter((l) => l.length > 1).map((l) => `${name(l[0])} (${A[areaOf(l[0])]?.name || ""})`));
  const people = Object.keys(S).filter((i) => i.startsWith("person.")), blind = uniq(people.filter((i) => !(S[i].attributes.device_trackers || []).length).map(name));
  const gone = uniq(use.filter((i) => areaOf(i) && ["unavailable", "unknown"].includes(S[i].state)).map(name));
  const src = energy && { imp: !!energy.imp?.length, sol: !!energy.sol?.length, batt: !!energy.chg?.length || !!energy.dis?.length, dev: energy.devices?.length || 0 };
  return [
    { id: "version", must: true, state: newer ? "ok" : "bad", value: hass.config?.version || "" },
    { id: "floors", must: true, state: floors.length ? "ok" : "bad", n: floors.length, items: [] },
    { id: "areas", must: true, state: !homed.length ? "bad" : loose.length ? "warn" : "ok", n: homed.length, items: loose },
    { id: "devices", must: true, state: !use.some(areaOf) ? "bad" : stray.length ? "warn" : "ok", n: use.filter(areaOf).length, items: stray },
    { id: "names", must: false, state: poor.length || twins.length ? "warn" : "ok", n: use.length, items: [...poor, ...twins] },
    { id: "energy", must: false, state: energy === undefined ? "wait" : src && (src.imp || src.sol) ? (src.imp && src.dev ? "ok" : "warn") : "warn", src, items: [] },
    { id: "people", must: false, state: people.length && !blind.length ? "ok" : "warn", n: people.length, items: blind },
    { id: "weather", must: false, state: Object.keys(S).some((i) => i.startsWith("weather.")) ? "ok" : "warn", items: [] },
    { id: "online", must: false, state: gone.length ? "warn" : "ok", n: gone.length, items: gone },
  ];
}

const KEY = "home_panel_assistent";    // merkt sich den Schritt, solange der Reiter offen ist (Ausflug zu Home Assistant)
const remember = (s) => { try { if (s) sessionStorage.setItem(KEY, s); else sessionStorage.removeItem(KEY); } catch { /* gesperrt, dann beginnt er von vorn */ } };
const recall = () => { try { return sessionStorage.getItem(KEY); } catch { return null; } };

export function makeWizard(H, UI) {
  const { esc, ico } = H, { grp, text, toggle, select } = UI;
  const STEPS = [["start", tr("Willkommen")], ["pruefung", tr("Prüfung der Voraussetzungen")], ["raeume", tr("Räume auswählen")], ["grundriss", tr("Grundriss")], ["aussehen", tr("Aussehen")], ["inhalte", tr("Personen und Inhalte")], ["automatik", tr("Sicherheit und Automationen")], ["fertig", tr("Abschluss")]];
  const index = (s) => Math.max(0, STEPS.findIndex(([k]) => k === s)), inList = (k, id) => `data-act="inlist" data-k="${k}" data-id="${esc(id)}"`;
  const checks = (a) => requirements(a._hass, H.kindOf, a._enSrc);
  const go = (icon, t, sub, val, path) => `<button class="sr go2" data-key="wz-${esc(path)}" data-act="wzopen" data-id="${esc(path)}"><span class="ic">${ico(icon)}</span>${text(t, sub)}<span class="val">${esc(val || "")}</span>${ico("mdi:chevron-right")}</button>`;
  const para = (t) => `<p class="lead">${t}</p>`;

  /* ---- Pruefung der Voraussetzungen ---- */
  const HELP = {
    version: { t: tr("Home Assistant"), ok: (c) => tr("Version {0} wird unterstützt", c.value), no: (c) => tr("Version {0} ist zu alt, nötig ist mindestens {1}", c.value, NEED.join(".")), why: tr("Aktualisiere Home Assistant unter Einstellungen > System > Updates."), to: "/config/updates" },
    floors: { t: tr("Etagen"), ok: (c) => tr("{0} eingerichtet", c.n), no: () => tr("Noch keine Etage vorhanden"), why: tr("Easy-Home-Panel baut das Haus aus den Etagen auf. Lege sie unter Einstellungen > Bereiche, Labels und Zonen an, zum Beispiel EG und OG."), to: "/config/areas/dashboard" },
    areas: { t: tr("Bereiche mit Etage"), ok: (c) => tr("Mit Etage: {0}", c.n), no: (c) => c.items.length ? tr("Ohne Etage: {0}", c.items.length) : tr("Noch kein Bereich mit Etage"), why: tr("Jeder Bereich wird zu einem Raum, aber nur mit Etage. Ein Sammelbereich darf ohne Etage bleiben, er erscheint dann nicht."), to: "/config/areas/dashboard" },
    devices: { t: tr("Geräte einem Bereich zugeordnet"), ok: () => tr("Alle Geräte haben einen Bereich"), no: (c) => c.items.length ? tr("Ohne Bereich: {0}", c.items.length) : tr("Noch kein Gerät zugeordnet"), why: tr("Nur zugeordnete Geräte erscheinen in einem Raum. Öffne das Gerät in Home Assistant und wähle seinen Bereich."), to: "/config/devices/dashboard" },
    names: { t: tr("Verständliche Namen"), ok: () => tr("Keine auffälligen Namen gefunden"), no: (c) => tr("Unklar oder doppelt: {0}", c.items.length), why: tr("Easy-Home-Panel zeigt die Namen aus Home Assistant und erkennt daran die Art von Lampen, Türen und Geräten. Gut ist „Deckenlampe“ oder „Fenster“, der Raum steht schon im Bereich. Schlecht ist „0x00158d0001a2b3c4“ oder „Light 2“."), to: "/config/entities" },
    energy: { t: tr("Energie-Dashboard"), ok: () => tr("Eingerichtet¦Assistent"), no: (c) => (c.src ? tr("Noch nicht vollständig") : tr("Nicht eingerichtet")), why: tr("Daraus liest Easy-Home-Panel Verbrauch, Solarstrom, Speicher, Kosten und Prognose. Ohne das Energie-Dashboard fehlen die Ansicht „Energie“ und die Werte in der Kopfzeile."), to: "/config/energy" },
    people: { t: tr("Personen mit Handy"), ok: (c) => tr("{0} erkannt", c.n), no: (c) => c.items.length ? tr("Ohne Gerät: {0}", c.items.length) : tr("Noch keine Person angelegt"), why: tr("Für Anwesenheit und Karte braucht jede Person ein Gerät, am besten das Handy mit der App von Home Assistant."), to: "/config/person" },
    weather: { t: tr("Wetter"), ok: () => tr("Quelle vorhanden"), no: () => tr("Keine Quelle gefunden"), why: tr("Für Temperatur und Vorhersage in der Kopfzeile. Füge zum Beispiel die Integration „Met.no“ hinzu."), to: "/config/integrations/dashboard" },
    online: { t: tr("Erreichbare Geräte"), ok: () => tr("Alle Geräte melden sich"), no: (c) => tr("Derzeit ohne Werte: {0}", c.items.length), why: tr("Diese Geräte sind ausgeschaltet, leer oder nicht verbunden. Für die Einrichtung ist das kein Hindernis."), to: "/config/entities" },
  };
  const LOOK = { ok: ["mdi:check-circle", tr("Erfüllt")], warn: ["mdi:alert-circle", tr("Unvollständig")], bad: ["mdi:close-circle", tr("Fehlt")], wait: ["mdi:progress-clock", tr("Wird geprüft")] };
  function checkRow(a, c) {
    const h = HELP[c.id], open = a._wzOpen === c.id, good = c.state === "ok", max = 12;
    const src = c.id === "energy" && c.src ? `<ul class="wzs">${[[c.src.imp, tr("Netzbezug")], [c.src.sol, tr("Solarstrom")], [c.src.batt, tr("Speicher")], [c.src.dev, tr("Einzelne Geräte")]].map(([on, t]) => `<li class="${on ? "ok" : ""}">${ico(on ? "mdi:check" : "mdi:minus")}${esc(t)}</li>`).join("")}</ul>` : "";
    return `<div class="wzc is-${c.state}" data-key="wzc-${c.id}"><button class="sr go2" data-act="wzinfo" data-id="${c.id}" aria-expanded="${open}"><span class="ic" role="img" aria-label="${LOOK[c.state][1]}">${ico(LOOK[c.state][0])}</span>${text(h.t, c.state === "wait" ? tr("Wird geprüft") : good ? h.ok(c) : h.no(c))}${ico(open ? "mdi:chevron-up" : "mdi:chevron-down")}</button>
      ${open ? `<div class="wzd"><p>${h.why}</p>${src}${c.items?.length ? `<ul>${c.items.slice(0, max).map((x) => `<li>${esc(x)}</li>`).join("")}${c.items.length > max ? `<li>${tr("und {0} weitere", c.items.length - max)}</li>` : ""}</ul>` : ""}<button class="opt" data-act="hago" data-id="${h.to}">${ico("mdi:open-in-new")}${tr("In Home Assistant öffnen")}</button></div>` : ""}</div>`;
  }
  function checkPage(a) {
    const L = checks(a), bad = L.filter((c) => c.state === "bad"), warn = L.filter((c) => c.state === "warn"), good = L.filter((c) => c.state === "ok").length;
    const sum = bad.length ? ["bad", tr("Es fehlt noch etwas Wichtiges"), tr("Ohne die Punkte mit rotem Zeichen bleibt Easy-Home-Panel leer. Richte sie zuerst in Home Assistant ein und prüfe dann erneut.")]
      : warn.length ? ["warn", tr("Du kannst fortfahren"), tr("Die Grundlage stimmt. Je vollständiger die übrigen Punkte sind, desto mehr zeigt Easy-Home-Panel von selbst.")]
      : ["ok", tr("Alles bereit"), tr("Home Assistant ist gut vorbereitet.")];
    return para(tr("Easy-Home-Panel übernimmt alles aus Home Assistant. Entscheidend sind deshalb Etagen und Bereiche, zugeordnete Geräte, verständliche Namen und das Energie-Dashboard. Tippe auf einen Punkt, um zu sehen, was zu tun ist.")) +
      `<div class="wzsum is-${sum[0]}" role="status">${ico(LOOK[sum[0]][0])}<span class="tx"><b>${sum[1]}</b><small>${sum[2]}</small></span><span class="val">${tr("{0} von {1}", good, L.length)}</span></div>` +
      grp(tr("Notwendig"), L.filter((c) => c.must).map((c) => checkRow(a, c)).join("")) + grp(tr("Empfohlen"), L.filter((c) => !c.must).map((c) => checkRow(a, c)).join(""), tr("In Home Assistant ändert der Assistent nichts. Alle Korrekturen machst du dort selbst.")) +
      `<button class="wide" data-act="wzcheck">${tr("Erneut prüfen")}</button>`;
  }

  /* ---- Die uebrigen Schritte ---- */
  const PAGE = {
    start: (a) => para(tr("In wenigen Schritten entsteht aus deinem Home Assistant ein Bild deines Zuhauses. Jede Auswahl kannst du später in den Einstellungen ändern, und jeder Schritt lässt sich überspringen.")) +
      grp(tr("Das Wichtigste zuerst"), [["mdi:floor-plan", tr("Etagen und Bereiche"), tr("Sie werden zu Etagen und Räumen im Bild")], ["mdi:devices", tr("Zugeordnete Geräte"), tr("Ein Gerät erscheint nur, wenn es einen Bereich hat")], ["mdi:tag-text-outline", tr("Verständliche Namen"), tr("Easy-Home-Panel übernimmt sie unverändert")], ["mdi:lightning-bolt-outline", tr("Energie-Dashboard"), tr("Quelle für Verbrauch, Solarstrom und Kosten")]].map(([i, t, s]) => `<div class="sr" data-key="wn-${i}"><span class="ic">${ico(i)}</span>${text(t, s)}</div>`).join(""), tr("Diese Grundkonfiguration in Home Assistant ist Voraussetzung. Der nächste Schritt prüft, ob alles da ist.")) +
      (a._phone ? grp(tr("Ablauf der Einrichtung"), STEPS.slice(1).map(([k, t], i) => `<div class="sr" data-key="wa-${k}"><span class="ic num">${i + 2}</span>${text(t)}</div>`).join("")) : "") +
      grp(tr("Schon einmal eingerichtet?"), go("mdi:backup-restore", tr("Sicherung einspielen"), tr("Übernimmt alle Einstellungen aus einer Datei"), "", "sicherung")),
    pruefung: checkPage,
    raeume: (a) => { const F = a._m.allFloors.map((f) => [f, a._m.rooms.filter((r) => r.floor_id === f.floor_id)]).filter(([, l]) => l.length);
      return para(tr("Jeder Bereich mit Etage wird zu einem Raum. Schalte aus, was nicht erscheinen soll.")) + (F.length ? F.map(([f, l]) => grp(f.name, l.map((r) => { const kind = H.R.roomKind(r);
        return toggle(r.name, `${r.own.length === 1 ? tr("1 Gerät") : tr("{0} Geräte", r.own.length)}, ${kind ? tr("erkannt als {0}", H.R.TEMPLATES[kind][0]) : tr("Raumart nicht erkannt")}`, !a._cfg.hidden_areas.includes(r.area_id), inList("hidden_areas", r.area_id)); }).join(""))).join("") +
        grp("", "", tr("Die Raumart bestimmt die ersten Möbel. Sie richtet sich nach dem Namen oder Symbol des Bereichs und lässt sich im nächsten Schritt beim Raum ändern.")) : grp("", "", tr("Noch keine Räume vorhanden. Lege in Home Assistant Bereiche an und ordne ihnen eine Etage und Geräte zu."))); },
    grundriss: (a) => { const F = a._m.floors.map((f) => UI.level(a, f.floor_id)).filter((f) => f.rooms.length), rooms = a._m.visible;
      return para(tr("Easy-Home-Panel hat deine Räume schon nebeneinander gestellt. Ordne sie so an, wie sie wirklich liegen, und richte sie ein. Das geht auch später, Stück für Stück.")) + (F.length ? `<div class="box2 wdemo">${UI.demo(a)}</div>` : "") +
        grp(tr("Räume anordnen"), F.map((f) => go("mdi:floor-plan", f.name, f.rooms.some((r) => a._cfg.plan[r.area_id]) ? tr("Von dir angeordnet") : tr("Automatisch angeordnet"), f.rooms.length === 1 ? tr("1 Raum") : tr("{0} Räume", f.rooms.length), "grundriss/" + f.floor_id)).join("")) +
        grp(tr("Räume einrichten"), rooms.map((r) => go(r.icon || "mdi:sofa-outline", r.name, a._cfg.looks[r.area_id] ? tr("Eingerichtet") : tr("Vorlage"), "", "einrichten/" + r.area_id)).join("")); },
    aussehen: (a) => para(tr("Wähle Titel, Helligkeit und Farben.")) + UI.pageTitle(a) + UI.page(a, "aussehen"),
    inhalte: (a) => { const S = a._hass.states, l = (d) => Object.keys(S).filter((i) => i.startsWith(d + ".")), n = (i) => S[i].attributes.friendly_name || i, P = l("person"), C = l("calendar"), T = l("todo"), W = l("weather");
      return para(tr("Was soll neben den Räumen erscheinen?")) +
        grp(tr("Personen"), P.map((p) => toggle(n(p), a._presence(p), !a._cfg.hidden_persons.includes(p), inList("hidden_persons", p))).join(""), P.length ? "" : tr("In Home Assistant ist noch keine Person angelegt.")) +
        (W.length > 1 ? grp(tr("Wetter"), select(tr("Wetter"), tr("Quelle für Temperatur und Vorhersage"), "wz-weather", [["", tr("Automatisch")], ...W.map((i) => [i, n(i)])], a._cfg.weather, 'data-act="cfg" data-id="weather"')) : "") +
        grp(tr("Kalender"), C.map((i) => toggle(n(i), "", a._cfg.calendars.includes(i), inList("calendars", i))).join(""), C.length ? "" : tr("In Home Assistant ist noch kein Kalender eingerichtet.")) +
        grp(tr("Listen"), T.map((i) => toggle(n(i), "", a._cfg.todo_lists.includes(i), inList("todo_lists", i))).join(""), T.length ? "" : tr("In Home Assistant gibt es noch keine Liste.")); },
    automatik: (a) => { const rows = (ids, lead) => ids.map((id) => { const p = UI.find(a, id); return p && go(p[1], p[2], lead?.[id] || "", p[3]?.(a), id); }).filter(Boolean).join("");
      return para(tr("Alles hier ist anfangs ausgeschaltet. Easy-Home-Panel zeigt nur, was zu deinen Geräten passt. Richte ein, was du brauchst, oder überspringe den Schritt.")) +
        grp(tr("Sicherheit"), rows(["rauch"], { rauch: tr("Empfohlen: Meldung aufs Handy, Sirenen und Durchsage bei Rauch") })) +
        grp(tr("Automationen"), rows(["rolllaeden", "licht", "putzplan", "urlaub"], { rolllaeden: tr("Rollläden nach Uhrzeit, Sonne und Sturm"), licht: tr("Licht bei Bewegung"), putzplan: tr("Saugroboter an festen Tagen"), urlaub: tr("Lampen im Urlaub wechselnd einschalten") })) +
        (rows(["speicher", "ueberschuss"]) ? grp(tr("Energie"), rows(["speicher", "ueberschuss"], { speicher: tr("Speicher nach Prognose schonen"), ueberschuss: tr("Hinweis, wenn Solarstrom übrig ist") })) : "") +
        grp(tr("Wandpanel"), rows(["wandpanel"], { wandpanel: tr("Tablet an der Wand bei Bewegung aufwecken") })); },
    fertig: (a) => { const open = checks(a).filter((c) => c.state === "bad" || c.state === "warn");
      return para(tr("Easy-Home-Panel ist startbereit. Alles Weitere findest du in den Einstellungen.")) +
        (open.length ? grp(tr("Noch offen in Home Assistant"), open.map((c) => `<div class="sr wzc is-${c.state}" data-key="wo-${c.id}"><span class="ic">${ico(LOOK[c.state][0])}</span>${text(HELP[c.id].t, HELP[c.id].no(c))}</div>`).join(""), tr("Diese Prüfung kannst du jederzeit wiederholen: Einstellungen > System > Einrichtung.")) : "") +
        grp(tr("Gut zu wissen"), [["mdi:gesture-tap", tr("Räume öffnen"), tr("Tippe auf einen Raum, um ihn zu bedienen")], ["mdi:tablet-cellphone", tr("Endgeräte"), tr("Tablet und iPhone haben eigene Ansichten")], ["mdi:content-save-outline", tr("Sicherung"), tr("Sichere deine Einstellungen nach der Einrichtung unter System > Export und Import")]].map(([i, t, s]) => `<div class="sr" data-key="wg-${i}"><span class="ic">${ico(i)}</span>${text(t, s)}</div>`).join("")); },
  };

  /* ---- Rahmen: Schritte links (iPhone: Balken), Tasten unten ---- */
  function view(a, step) {
    const i = index(step), [id, title] = STEPS[i], last = i === STEPS.length - 1, bad = id === "pruefung" && checks(a).some((c) => c.state === "bad");
    return `<div class="sets wz open" data-key="assistent"><header class="shead"><button class="rb" data-act="wzend" aria-label="${tr("Assistent beenden")}">${ico("mdi:close")}</button><h1>${tr("Einrichtung")}</h1><span class="temp">${tr("Schritt {0} von {1}", i + 1, STEPS.length)}</span></header>
      ${a._phone ? `<div class="wzbar" role="progressbar" aria-valuemin="1" aria-valuemax="${STEPS.length}" aria-valuenow="${i + 1}"><i style="width:${(i + 1) / STEPS.length * 100}%"></i></div>` : ""}
      <div class="sbody">${a._phone ? "" : `<nav class="snav" aria-label="${tr("Schritte")}"><ol class="box2 wzl">${STEPS.map(([k, t], n) => `<li><button class="sr go2${n === i ? " cur" : ""}${n < i ? " past2" : ""}" data-act="wzstep" data-id="${k}"${n === i ? ' aria-current="step"' : ""}><span class="ic num">${n < i ? ico("mdi:check") : n + 1}</span>${text(t)}</button></li>`).join("")}</ol></nav>`}
      <main class="spage" data-key="wz-${id}"><h2>${esc(title)}</h2>${PAGE[id](a)}</main><div class="wzf">${i ? `<button class="wide" data-act="wzstep" data-id="${STEPS[i - 1][0]}">${tr("Zurück")}</button>` : `<button class="wide" data-act="wzend">${tr("Später einrichten")}</button>`}<button class="wide go" data-act="${last ? "wzdone" : "wzstep"}" data-id="${last ? "" : STEPS[i + 1][0]}">${last ? tr("Fertig") : !i ? tr("Los geht’s") : bad ? tr("Trotzdem weiter") : tr("Weiter¦Assistent")}</button></div></div></div>`;
  }
  // Taste auf den normalen Seiten, solange man vom Assistenten aus dort ist
  const back = (a) => (a._wiz ? `<button class="chip wzb" data-act="wzback">${ico("mdi:arrow-left")}${a._phone ? tr("Assistent") : tr("Zum Assistenten")}</button>` : "");
  const show = (a, step) => { a._wiz = null; a._flt = {}; a._sel = null; a._from = null; remember(step); a._show("settings", "assistent/" + step); };
  const leave = (a) => { remember(null); a._wiz = null; a._undo = []; if (!a._cfg.setup) a._save({ setup: true }, true); a._view = null; a._goHome(); a._queue(); };

  function click(a, act, d) {
    if (act === "wzstep") show(a, d.id);
    else if (act === "wzback") show(a, a._wiz);
    else if (act === "wzopen") { const s = (a._view.id || "").split("/")[1] || "start"; a._wiz = s; a._from = null; a._sel = null; a._show("settings", d.id); }
    else if (act === "wzinfo") { a._wzOpen = a._wzOpen === d.id ? null : d.id; a._queue(); }
    else if (act === "wzcheck") { a._enSrc = undefined; H.readEnergy(a); a._wzOpen = null; a._say(tr("Voraussetzungen werden neu geprüft")); a._queue(); }
    else if (act === "wzend") a._ask(tr("Assistent beenden? Du findest ihn jederzeit unter Einstellungen > System > Einrichtung."), tr("Beenden"), () => leave(a));
    else if (act === "wzdone") leave(a);
    else return false;
    return true;
  }
  /* Beim Oeffnen: erster Start (nur Administratoren) oder zurueck von einem Ausflug zu Home Assistant */
  const begin = (a) => { const s = recall(); if (a._hass.user?.is_admin && (s || a._cfg.setup === false)) show(a, STEPS[index(s)][0]); };
  return { view, click, back, begin, checks, steps: STEPS };
}

export const WIZARD_CSS = `
.wz .shead .temp{margin-inline-start:auto;color:var(--mut);font-weight:600;font-size:15px}.wzl{list-style:none;margin:0;padding:0 16px}.wzl li+li{border-top:1px solid var(--line)}.wzl .sr{border:0;width:100%}.ic.num{font-weight:700;font-size:16px}.wzl .cur .ic{background:var(--acc);color:var(--card)}.wzl .past2 .ic{color:var(--acc)}
.wz .sbody{grid-template-rows:minmax(0,1fr) auto}.wz .snav{grid-row:1/-1}.wzf{display:flex;gap:12px;grid-column:2;max-width:808px;padding:12px 26px calc(16px + env(safe-area-inset-bottom)) 22px;border-top:1px solid var(--line)}.wzf .wide{flex:1;margin:0;background:var(--card);box-shadow:var(--sh)}.wzf .go{background:var(--acc);color:var(--card)}.wz .spage{padding-bottom:20px}
.phone .wz .sbody{display:flex;flex-direction:column;overflow:hidden;padding:0}.phone .wz .spage{flex:1;min-height:0;overflow-y:auto}.phone .wzf{padding-inline:16px}.wz .wdemo{margin-bottom:22px}
.spage>.wzsum{display:flex;max-width:760px;align-items:center;gap:14px;padding:16px;border-radius:20px;background:var(--card);box-shadow:var(--sh);margin:0 0 20px;--mdc-icon-size:30px;--ha-icon-size:30px}.wzsum .tx{flex:1;min-width:0}.wzsum small{white-space:normal}.wzsum .val{font-weight:650;font-variant-numeric:tabular-nums;white-space:nowrap}
.wz{--good:#1d8a5b;--some:#b87400;--miss:#c0392b}.dark .wz{--good:#5fd3ae;--some:#f0b35a;--miss:#ff8a7a}.wz .wzc.is-ok .ic ha-icon,.wzsum.is-ok>ha-icon{color:var(--good)}.wz .wzc.is-warn .ic ha-icon,.wzsum.is-warn>ha-icon{color:var(--some)}.wz .wzc.is-bad .ic ha-icon,.wzsum.is-bad>ha-icon{color:var(--miss)}.wzc+.wzc{border-top:1px solid var(--line)}.wzc .go2{width:100%;border:0}.wzc .tx small{white-space:normal}
.wzd{padding:0 0 16px 50px;color:var(--mut);font-size:15px;line-height:1.45}.wzd p{margin:0 0 10px;max-width:62ch}.wzd ul{margin:0 0 12px;padding:0 0 0 18px;columns:2;column-gap:24px}.wzd li{overflow-wrap:anywhere}.wzd .wzs{list-style:none;padding:0;columns:auto;display:flex;flex-wrap:wrap;gap:6px 16px;--mdc-icon-size:18px;--ha-icon-size:18px}.wzs li{display:flex;align-items:center;gap:6px}.wzs .ok{color:var(--ink)}.wzd .opt{display:inline-flex;align-items:center;gap:8px;--mdc-icon-size:18px;--ha-icon-size:18px}
.wzbar{height:6px;border-radius:3px;background:var(--bg2);margin:0 16px 12px;overflow:hidden}.wzbar i{display:block;height:100%;background:var(--acc)}.wzb{margin-inline-start:auto}.phone .wzd{padding-inline:14px}.phone .wzd ul{columns:1}
`;
