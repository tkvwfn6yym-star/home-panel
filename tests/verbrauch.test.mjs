// Verbrauch und Kosten je Geraet: Netzanteil des Hauses und neu begonnene Zaehler
import test from "node:test";
import assert from "node:assert/strict";
import { shares, tally } from "../custom_components/home_panel/frontend/verbrauch.js";
import { split } from "../custom_components/home_panel/frontend/energie.js";

const H = 36e5, near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} statt ${b}`);

test("Nur der Netzanteil der jeweiligen Stunde zaehlt", () => {
  const s = shares(new Map([[0, { imp: 1 }], [H, { imp: .5, sol: .5 }], [2 * H, { sol: 2, chg: 1 }], [3 * H, {}]]), split, false);
  assert.deepEqual([...s], [[0, 1], [H, .5], [2 * H, 0]]);                    // ohne Verbrauch keine Aussage
  const t = tally([{ start: 0, change: 1 }, { start: H, change: 1 }, { start: 2 * H, change: 1 }, { start: 2 * H + 3e5, change: 1 }], s, false);
  near(t.kwh, 4); near(t.grid, 1.5);                                          // 5-Minuten-Werte gehoeren zu ihrer Stunde
});
test("Neu begonnener Zaehler ist kein negativer Verbrauch, ohne Hausdaten gilt Netzstrom", () => {
  const t = tally([{ start: 0, change: 148.6 }, { start: H, change: -146.3 }, { start: 2 * H, change: 1.6 }], new Map(), false);
  near(t.kwh, 150.2); near(t.grid, 150.2);
});
test("Jahr: Netzanteil je Monat", () => {
  const jan = +new Date(2026, 0, 3), late = +new Date(2026, 0, 20), feb = +new Date(2026, 1, 2);
  const s = shares(new Map([[jan, { imp: 3 }], [late, { imp: 1, sol: 4 }], [feb, { sol: 2 }]]), split, true), t = tally([{ start: jan, change: 2 }, { start: feb, change: 5 }], s, true);
  near(t.kwh, 7); near(t.grid, 1);
});
