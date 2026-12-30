// Verlauf im Detailfenster: Stufen der Leistung und Zeiten, in denen ein Schalter an war
import test from "node:test";
import assert from "node:assert/strict";
import { steps, spans } from "../custom_components/home_panel/frontend/detail.js";

test("Stufen: kurze Spitze bleibt sichtbar, vor dem ersten Wert keine Daten", () => {
  assert.deepEqual(steps([[20, 3], [41, 19], [42, 3]], 0, 100, 5), [null, 3, 19, 3, 3]);
  assert.deepEqual(steps([[0, 4], [50, null], [75, 2]], 0, 100, 4), [4, 4, null, 2]);       // Ausfall ist eine Luecke
  assert.deepEqual(steps([], 0, 100, 2), [null, null]);
});
test("An-Zeiten: kurzer Ausfall zaehlt weiter als an, langer nicht", () => {
  const m = 6e4;
  assert.deepEqual(spans([[0, "on"], [10 * m, "off"], [20 * m, "on"]], 0, 60 * m), [[0, 10 * m], [20 * m, 60 * m]]);
  assert.deepEqual(spans([[0, "on"], [10 * m, "unavailable"], [12 * m, "on"]], 0, 60 * m), [[0, 60 * m]]);
  assert.deepEqual(spans([[0, "on"], [10 * m, "unavailable"], [40 * m, "on"]], 0, 60 * m), [[0, 10 * m], [40 * m, 60 * m]]);
  assert.deepEqual(spans([[-5, "on"], [10, "off"]], 0, 100), [[0, 10]]);                    // beginnt vor dem Zeitraum
  assert.deepEqual(spans([[0, "off"]], 0, 100), []);
});
