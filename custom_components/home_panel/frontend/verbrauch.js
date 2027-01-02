/* ============================================================================
 * Easy-Home-Panel - Energie > Geraete: Leistung, Verbrauch und Kosten je Raum
 * Es erscheinen die Geraete aus dem Energie-Dashboard von Home Assistant.
 * Kosten: Strom vom eigenen Dach kostet nichts. Je Stunde zaehlt nur der Anteil, den das
 * ganze Haus in dieser Stunde aus dem Netz bezogen hat, mal Fixpreis. Im Jahr je Monat, weil
 * aeltere Werte in der Statistik nur monatlich vorliegen.
 * a = Panel, H = Hilfen aus home-panel.js und energie.js
 * ========================================================================== */
import { tr } from "./texte.js?v=0.62.1";
const HOUR = 36e5, MIN5 = 3e5;
const monthOf = (t) => { const d = new Date(t); return +new Date(d.getFullYear(), d.getMonth(), 1); };

/* Netzanteil je Zeitabschnitt: { Beginn: 0..1 }. slots = Zaehlerwerte des Hauses aus energie.js,
   monthly = zu Monaten zusammenfassen */
export function shares(slots, split, monthly) {
  const sum = new Map(), out = new Map();
  for (const [t, x] of slots) { const k = monthly ? monthOf(t) : t; if (!sum.has(k)) sum.set(k, {}); const y = sum.get(k); for (const i in x) y[i] = (y[i] || 0) + x[i]; }
  for (const [k, x] of sum) { const p = split(x); if (p.total > .001) out.set(k, p.grid / p.total); }
  return out;
}
/* Verbrauch und Netzstrom eines Geraets. rows = [{start, change}]. Ein Minus ist kein Verbrauch, sondern ein
   Zaehler, der neu begonnen hat. Ohne Angabe zum Haus gilt der Strom als bezogen */
export function tally(rows, share, monthly) {
  let kwh = 0, grid = 0;
  for (const r of rows) { const c = Math.max(0, r.change || 0), k = monthly ? monthOf(r.start) : Math.floor(r.start / HOUR) * HOUR; kwh += c; grid += c * (share.get(k) ?? 1); }
  return { kwh, grid };
}

const ICONS = [[/xbox/, "mdi:microsoft-xbox"], [/playstation|ps5/, "mdi:sony-playstation"], [/nintendo|switch/, "mdi:nintendo-switch"], [/tv|fernseh/, "mdi:television"], [/kaffee|coffee/, "mdi:coffee-maker-outline"], [/wasserkocher|kettle/, "mdi:kettle-outline"], [/geschirr|sp(ü|u)l|dishwasher/, "mdi:dishwasher"],
  [/trockner|wasch|dryer|washer|washing/, "mdi:washing-machine"], [/roborock|saros|saug|vacuum/, "mdi:robot-vacuum"], [/macbook|laptop|notebook/, "mdi:laptop"], [/^pc|computer/, "mdi:desktop-tower-monitor"], [/schreibtisch|desk/, "mdi:desk"], [/split|klima|air ?con/, "mdi:air-conditioner"], [/lade|charger|prime|qi2/, "mdi:power-plug-battery-outline"],
  [/smart ?home|netzwerk|network|server/, "mdi:server-network"], [/dashboard|tablet/, "mdi:tablet-dashboard"], [/k(ü|u)hl|gefrier|fridge|freezer/, "mdi:fridge-outline"]];
const iconOf = (n) => ICONS.find(([re]) => re.test(n.toLowerCase()))?.[1] || "mdi:power-socket-de";

export function makeUsage(H) {
  const { esc, ico, num, split, power, watt, money, S } = H;
  const kwh = (v) => tr("{0}&nbsp;kWh", num(v, v >= 100 ? 0 : v >= 10 ? 1 : 2));

  /* Laden: erst wenn die Hauswerte desselben Zeitraums da sind, sie liefern den Netzanteil */
  async function load(a, e) {
    const d = e.data; if (!d || d.span !== e.span || !e.key) return;
    const src = a._enSrc, now = new Date(), year = e.span === "year", every = e.span === "day" || e.span === "week" ? MIN5 : 6 * MIN5;
    const key = [e.span, +d.start, d.live ? Math.floor((now - 2e4) / every) : ""].join("|");
    if (e.dev?.key === key || e.devBusy === key) return;
    e.devBusy = key;
    const ids = src.devices.map((x) => x.id), hour = new Date(Math.floor(now / HOUR) * HOUR);
    try {
      const [rows, cur] = await Promise.all([H.stats(a, ids, year ? "day" : "hour", d.start, new Date(d.end - 1)), d.live ? H.stats(a, ids, "5minute", hour, now) : {}]);
      if (e.devBusy !== key) return;
      const share = shares(d.slots, split, year);
      const list = src.devices.map((x) => ({ ...x, ...tally([...(rows[x.id] || []), ...(cur[x.id] || [])], share, year) }));
      e.dev = { key, start: +d.start, span: e.span, list };
    } catch (x) { e.dev = { key, start: +d.start, span: e.span, list: [], err: x?.message || tr("unbekannter Fehler") }; }
    e.devBusy = null; a._queue();
  }

  function row(a, x, fix) {
    const sw = H.switchFor(a, x.rate), on = sw ? a._isOn(sw) : (x.w || 0) >= 1, dead = sw ? a._dead(sw) : x.w == null, fixed = sw && a._fixed(sw), e = esc(sw || x.rate || x.id);
    const text = [dead ? tr("Nicht erreichbar") : watt(x.w || 0), kwh(x.kwh), fix > 0 ? money(a, x.grid * fix) : ""].filter(Boolean).join(" · ");
    return `<li class="ur${on && !dead ? " on" : ""}" data-key="ur-${esc(x.id)}"><button class="who" data-act="more" data-e="${e}"><span class="ic">${ico(iconOf(x.name))}</span><span class="tx"><b>${esc(x.name)}</b><small>${esc(text)}</small></span></button>
      ${!sw || dead ? "" : fixed ? `<span class="fix" role="img" aria-label="${tr("Geschützt, lässt sich hier nicht ausschalten")}" title="${tr("Geschützt")}">${ico("mdi:shield-lock-outline")}</span>` : `<button class="sw${on ? " on" : ""}" role="switch" aria-checked="${on}" aria-label="${esc(x.name)}" data-act="switch" data-e="${e}"><i></i></button>`}</li>`;
  }

  function view(a, e) {
    load(a, e);
    const d = e.data, v = e.dev && d && e.dev.start === +d.start && e.dev.span === e.span ? e.dev : null;
    if (e.err || v?.err) return `<p class="hint">${tr("Der Verbrauch konnte nicht geladen werden: {0}", esc(e.err || v.err))}</p>`;
    if (!v) return `<p class="hint">${tr("Verbrauch wird geladen.")}</p>`;
    const src = a._enSrc, fix = a._cfg.energy_price || H.haPrice(a), name = (x) => x.name || S(a)[x.id]?.attributes.friendly_name || x.id;
    const list = v.list.map((x) => ({ ...x, name: name(x), w: x.rate ? power(a, x.rate) : null })), top = list.filter((x) => !x.part || !list.some((o) => o.id === x.part));      // in einem anderen Geraet enthalten: nicht doppelt zaehlen
    const add = (l, k) => l.reduce((n, x) => n + (x[k] || 0), 0), W = add(top, "w"), K = add(top, "kwh"), G = add(top, "grid"), home = H.now(a).home, got = d.part.grid + d.part.solar + d.part.batt;
    const pct = (x, y) => (y > 0 ? `${num(Math.min(1, x / y) * 100, 0)}&nbsp;%` : ""), stat = (t, b, l) => `<div><h3>${t}</h3><b>${b}</b>${l.filter(Boolean).map((x) => `<small>${esc(x)}</small>`).join("")}</div>`;

    // Leistung jetzt als Band: die vier groessten mit eigener Farbe, der Rest zusammen
    const live = top.filter((x) => x.w >= 1).sort((x, y) => y.w - x.w), big = live.slice(0, 4), rest = add(live.slice(4), "w"), band = [...big.map((x, i) => [x.name, x.w, "c" + (i + 1)]), ...(rest ? [[tr("Weitere"), rest, "c0"]] : [])];
    const best = [...top].filter((x) => x.kwh >= .005).sort((x, y) => y.kwh - x.kwh).slice(0, 5);
    // Standby: eingeschaltet, braucht wenig, darf aus. Saugroboter muessen in der Station laden koennen
    const idle = list.filter((x) => x.w >= 2 && x.w <= 20 && !/roborock|saros|saug|vacuum/i.test(x.name)).map((x) => ({ ...x, sw: H.switchFor(a, x.rate) })).filter((x) => x.sw && a._isOn(x.sw) && !a._fixed(x.sw)).sort((x, y) => y.w - x.w).slice(0, 3);

    const rooms = new Map();
    for (const x of list) { const r = H.roomOf(a, x), k = r?.area_id || ""; if (!rooms.has(k)) rooms.set(k, { r, l: [] }); rooms.get(k).l.push(x); }
    const order = a._m.visible.map((r) => r.area_id), cards = [...rooms].sort(([x], [y]) => (x ? order.indexOf(x) : 1e3) - (y ? order.indexOf(y) : 1e3));
    return `<section class="ecard us" data-key="us"><div class="usl"><p class="usw"><b>${watt(W)}</b><span>${tr("jetzt gemessen")}${home ? tr(", {0} von {1} im Haus", pct(W, home), watt(home)) : ""}</span></p>
        <div class="us3">${stat(tr("Gemessen"), kwh(K), [tr("{0} aus dem Netz", kwh(G)), tr("{0} Solar und Akku", kwh(K - G))])}
        ${fix > 0 ? stat(tr("Kosten"), money(a, G * fix), [K > .01 ? tr("Ø {0} ct je kWh", num(G * fix / K * 100, 1)) : "", tr("{0} Netzstrom", pct(G, K))]) : ""}${stat(tr("Haus gesamt"), kwh(d.total), [tr("{0} gemessen", pct(K, d.total)), got > .01 ? tr("{0} aus dem Netz", pct(d.part.grid, got)) : ""])}</div>${idle.length ? `<h3 class="ush">${tr("Standby")}</h3><div class="usi">${idle.map((x) => `<button class="opt" data-act="more" data-e="${esc(x.sw)}">${ico("mdi:sleep")}${esc(x.name)}: ${watt(x.w)}${fix > 0 ? tr(", rund {0} im Jahr", money(a, x.w * 8.76 * fix).replace(/,\d\d/, "")) : ""}</button>`).join("")}</div>` : ""}</div>
      <div class="usr">${band.length ? `<h3>${tr("Leistung jetzt")}</h3><div class="usb" role="img" aria-label="${esc(band.map(([n, w]) => `${n} ${watt(w)}`).join(", "))}">${band.map(([, w, c]) => `<i class="${c}" style="flex-grow:${w.toFixed(1)}"></i>`).join("")}</div><ul class="usk">${band.map(([n, w, c]) => `<li><i class="k ${c}"></i>${esc(n)} <b>${watt(w)}</b></li>`).join("")}</ul>` : ""}
        ${best.length ? `<h3>${tr("Am meisten verbraucht")}</h3><ol class="ust">${best.map((x) => `<li><span>${esc(x.name)}</span><b>${kwh(x.kwh)}</b>${fix > 0 ? `<em>${money(a, x.grid * fix)}</em>` : ""}</li>`).join("")}</ol>` : ""}</div></section>
      <div class="ugr">${cards.map(([k, { r, l }]) => { l.sort((x, y) => (y.w || 0) - (x.w || 0) || y.kwh - x.kwh); const own = l.filter((x) => top.includes(x));
        return `<section class="ecard ug" data-key="ug-${esc(k)}"><header>${ico(r?.icon || (k ? "mdi:floor-plan" : "mdi:home-export-outline"))}<h3>${esc(r?.name || tr("Außen und Sonstiges"))}</h3><span>${watt(add(own, "w"))} · ${kwh(add(own, "kwh"))}</span></header><ul>${l.map((x) => row(a, x, fix)).join("")}</ul></section>`; }).join("")}</div>
      <p class="hint">${tr("Kosten entstehen nur für den Anteil aus dem Netz. Solarstrom, direkt oder über den Akku, zählt mit 0&nbsp;€. {0} Geräte aus dem Energie-Dashboard.", src.devices.length)}</p>`;
  }
  return { view };
}

/* Farben des Bandes: geprueft auf Unterscheidbarkeit bei Farbsehschwaeche, dazu immer Name und Wert */
export const USAGE_CSS = `
#app{--u1:#257de0;--u2:#f47230;--u3:#00b894;--u4:#f2a600}#app.dark{--u1:#338ced;--u2:#e76624;--u3:#00a888;--u4:#d28e05}i.c1{background:var(--u1)}i.c2{background:var(--u2)}i.c3{background:var(--u3)}i.c4{background:var(--u4)}i.c0{background:var(--mut)}
.us{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.25fr);gap:14px 30px;flex:none;padding:16px 20px}.us h3{min-height:0}.usw{display:flex;align-items:baseline;gap:10px;flex-wrap:wrap;color:var(--mut);font-size:14px}.usw b{font-size:36px;font-weight:650;letter-spacing:-.02em;color:var(--ink);font-variant-numeric:tabular-nums;white-space:nowrap}
.us3{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;margin-top:10px;padding-top:12px;border-top:1px solid var(--line)}.us3 b{display:block;font-size:20px;font-weight:650;font-variant-numeric:tabular-nums;white-space:nowrap}.us3 small{font-size:13px}
.usb{display:flex;gap:2px;height:20px;border-radius:10px;overflow:hidden;margin:8px 0}.usb i{min-width:3px;flex-basis:0}.usk{display:flex;flex-wrap:wrap;gap:4px 16px;font-size:14px;color:var(--mut)}.usk li{display:flex;align-items:center;gap:6px}.usk b{color:var(--ink);font-weight:650}.us .usk+h3{margin-top:12px}
.ust{list-style:none;margin:4px 0 0;padding:0;display:grid;font-size:14px;font-variant-numeric:tabular-nums}.ust li{display:grid;grid-template-columns:minmax(0,1fr) auto 72px;gap:12px;padding:3px 0}.ust b{font-weight:650}.ust em{font-style:normal;color:var(--mut);text-align:right}.us h3.ush{margin-top:16px}.usi{display:flex;flex-wrap:wrap;gap:8px;margin-top:6px}.usi .opt{display:inline-flex;align-items:center;gap:8px;font-size:14px}
.ugr{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,300px),1fr));gap:12px}.ug{padding:14px 18px 8px}.ug header{display:flex;align-items:center;gap:10px;color:var(--mut)}.ug header h3{flex:1;min-height:0;color:var(--ink);font-size:16px;font-weight:680;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.ug header span{font-size:14px;font-weight:600;white-space:nowrap;font-variant-numeric:tabular-nums}
.ur{display:flex;align-items:center;gap:8px;padding:8px 0;border-top:1px solid var(--line)}.ur:first-child{border:0}.ur .who{flex:1}.ur b{font-weight:600}.ur small{font-variant-numeric:tabular-nums}.ur:not(.on) .ic{opacity:.55}.ur .sw,.fix{flex:none}.fix{display:grid;place-items:center;width:56px;height:44px;color:var(--mut)}
.phone .us{grid-template-columns:minmax(0,1fr);padding:14px 16px}.phone .us3{gap:8px}.phone .us3 b{font-size:17px}.phone .us3 small{font-size:12px}.erec{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;flex:none}.phone .erec{grid-template-columns:minmax(0,1fr)}
.tablet main.full{grid-column:1/-1;padding-right:22px}
`;
