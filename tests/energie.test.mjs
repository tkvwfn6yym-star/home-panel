// Prueft die Rechenregeln der Energie-Ansicht. Aufruf: node --test tests/energie.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { saving, split, sources, range, scale } from "../custom_components/home_panel/frontend/energie.js";
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} statt ${b}`);

test("Aufteilung geht in allen Faellen auf", () => {
  for (let i = 0; i < 5000; i++) {
    const r = () => (Math.random() < .3 ? 0 : Math.random() * 5), sol = r(), dis = r(), imp = r();
    const all = sol + dis + imp, exp = Math.random() * Math.min(all, sol + dis), chg = Math.random() * Math.min(all - exp, sol + imp);
    const p = split({ imp, exp, sol, chg, dis });
    near(p.grid + p.solar + p.batt, p.total); near(p.total, all - exp - chg);
    for (const v of Object.values(p)) assert.ok(v >= -1e-9);
  }
});
test("Echter Tag des Nutzers: 3,7 kWh Verbrauch, 27 % Autarkie", () => {      // 30.12.2026, 0 bis 14 Uhr
  const imp = [.2, .5, .4, .3, .1, .3, .2, .3, .1, .1, 0, 0, .1, .1], sol = [0, 0, 0, 0, 0, 0, 0, 0, .1, .5, .7, .9, .5, .5], chg = [0, 0, 0, 0, 0, 0, 0, 0, .1, .2, .6, .7, .3, .3];
  const s = imp.map((x, i) => split({ imp: x, sol: sol[i], chg: chg[i] })).reduce((n, p) => ({ t: n.t + p.total, g: n.g + p.grid }), { t: 0, g: 0 });
  near(s.t, 3.7); assert.equal(Math.round((1 - s.g / s.t) * 100), 27);
});
test("Akku aus dem Netz laden zaehlt nicht als Verbrauch", () => { const p = split({ imp: 3, chg: 2 }); near(p.total, 1); near(p.grid, 1); near(p.gridBatt, 2); });
test("Quellen im neuen und im aelteren Aufbau", () => {
  const neu = sources({ energy_sources: [{ type: "grid", stat_energy_from: "a", stat_energy_to: null, stat_cost: null, entity_energy_price: "p", power_config: { stat_rate_from: "x", stat_rate_to: "y" } },
    { type: "battery", stat_energy_to_home: "h", stat_energy_from_solar: "s", stat_soc: "soc" }] }, { a: "sensor.kosten" });
  assert.deepEqual([neu.imp, neu.exp, neu.cost, neu.price, neu.power.grid, neu.dis, neu.chg, neu.soc], [["a"], [], ["sensor.kosten"], "p", [[["x"], ["y"]]], ["h"], ["s"], [["soc", 1, false]]]);
  const alt = sources({ energy_sources: [{ type: "grid", flow_from: [{ stat_energy_from: "a" }, { stat_energy_from: "b" }], flow_to: [{ stat_energy_to: "c" }] }] });
  assert.deepEqual([alt.imp, alt.exp], [["a", "b"], ["c"]]);
});
test("Zeitraeume", () => {
  const now = new Date(2026, 11, 30, 14, 20), d = (x) => x.toLocaleDateString("sv");
  const r = (s, n) => { const x = range(s, n, now); return [d(x.start), d(x.end), d(x.prev)]; };
  assert.deepEqual(r("day", 0), ["2026-12-30", "2026-12-31", "2026-12-29"]); assert.deepEqual(r("week", 0), ["2026-12-28", "2027-01-04", "2026-12-21"]);
  assert.deepEqual(r("month", -1), ["2026-11-01", "2026-12-01", "2026-10-01"]); assert.deepEqual(r("year", 0), ["2026-01-01", "2027-01-01", "2025-01-01"]);
});
test("Achse", () => { for (const m of [.03, .7, 1, 9.3, 14.9, 316, 1011]) { const s = scale(m); assert.ok(s.top >= m && s.ticks.length <= 5 && Math.abs(s.ticks.at(-1) - s.top) < 1e-9); } });
test("Ersparnis: direkt und ueber den Akku, ohne Netzstrom im Akku", () => {
  near(saving({ solar: 242, batt: 240, gridBatt: 0 }, .3207), 482 * .3207); near(saving({ solar: 1, batt: 2, gridBatt: 1.5 }, .3), .45); near(saving({ solar: 1, batt: 1, gridBatt: 4 }, .3), .3);
});
