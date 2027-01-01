// Verlauf im Detailfenster: Stufen der Leistung und Zeiten, in denen ein Schalter an war
import test from "node:test";
import assert from "node:assert/strict";
import { steps, spans, scenesFor, sceneGroups, effectName, musicFor, lampSet, kelvinCalls } from "../custom_components/home_panel/frontend/detail.js";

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

test("Szenen: nur Gruppen, die die Lampe enthalten, kleinste zuerst; auch ueber eine Lampengruppe", () => {
  const states = {
    "light.a": { attributes: {} }, "light.b": { attributes: {} }, "light.c": { attributes: {} }, "light.paar": { attributes: { entity_id: ["light.a", "light.b"] } },
    "light.raum": { attributes: { is_hue_group: true, entity_id: ["light.a", "light.b"] } }, "light.zone": { attributes: { is_hue_group: true, entity_id: ["light.a", "light.b", "light.c"] } },
    "scene.z": { attributes: { name: "Rio", group_name: "Etage" } }, "scene.r2": { attributes: { name: "Tokio", group_name: "Raum" } }, "scene.r1": { attributes: { name: "Lesen", group_name: "Raum" } },
    "scene.eigene": { attributes: { friendly_name: "Film", entity_id: ["light.c", "switch.x"] } } };
  const reg = { "light.raum": { device_id: "d1" }, "scene.r1": { device_id: "d1" }, "scene.r2": { device_id: "d1" }, "light.zone": { device_id: "d2" }, "scene.z": { device_id: "d2" } };
  const get = (id) => scenesFor(states, reg, id).map((g) => [g.name, g.count, g.scenes]);
  assert.deepEqual(get("light.a"), [["Raum", 2, ["scene.r1", "scene.r2"]], ["Etage", 3, ["scene.z"]]]);
  assert.deepEqual(get("light.paar"), get("light.a"));
  assert.deepEqual(get("light.c"), [["", 0, ["scene.eigene"]], ["Etage", 3, ["scene.z"]]]);
  assert.deepEqual(get("light.fremd"), []);
});
test("Effekte: deutsche Namen, unbekannte bleiben lesbar", () => {
  assert.deepEqual(["candle", "rainbow2", "dash", "neues_muster"].map(effectName), ["Kerze", "Regenbogen 2", "Striche", "Neues muster"]);
});

test("Musikmodus: Schalter und Auswahl am selben Geraet, auch ueber eine Lampengruppe", () => {
  const states = { "light.g": { attributes: { entity_id: ["light.a", "light.b", "light.hue"] } } }, reg = {};
  for (const [n, d] of [["a", "d1"], ["b", "d2"]]) for (const i of [`light.${n}`, `switch.${n}_audio`, `select.${n}_audio_effect`, `select.${n}_audio_sensitivity`]) { states[i] = { attributes: {} }; reg[i] = { device_id: d }; }
  states["light.hue"] = { attributes: {} }; reg["light.hue"] = { device_id: "d3" };
  const a = { sw: "switch.a_audio", effect: "select.a_audio_effect", sens: "select.a_audio_sensitivity" };
  assert.deepEqual(musicFor(states, reg, "light.a"), [a]);
  assert.deepEqual(musicFor(states, reg, "light.g").map((x) => x.sw), ["switch.a_audio", "switch.b_audio"]);
  assert.deepEqual(musicFor(states, reg, "light.hue"), []);
});

test("Szenen im Raum: eigene Gruppe zuerst, Zone danach ohne Gruppenname, Rest hinten", () => {
  const at = (g, n) => ({ attributes: { group_name: g, name: n, friendly_name: `${g} ${n}` } });
  const states = { "scene.o2": at("Obergeschoss", "Tokio"), "scene.o1": at("Obergeschoss", "Rio"), "scene.w": at("Wohnzimmer", "Tokio"), "scene.x": { attributes: { friendly_name: "Film" } } };
  assert.deepEqual(sceneGroups(states, [...Object.keys(states), "scene.weg"], "Wohnzimmer", (i) => states[i].attributes.friendly_name), [
    { name: "Wohnzimmer", scenes: [["scene.w", "Tokio"]] }, { name: "Obergeschoss", scenes: [["scene.o1", "Rio"], ["scene.o2", "Tokio"]] }, { name: "", scenes: [["scene.x", "Film"]] }]);
});

// Mehrere Lampen auf einmal: welche gemeint sind und was jede davon kann
const LAMPS = {
  "light.farbe": { state: "on", attributes: { supported_color_modes: ["color_temp", "xy"], brightness: 255, color_temp_kelvin: 3000, min_color_temp_kelvin: 2000, max_color_temp_kelvin: 6500 } },
  "light.weiss": { state: "on", attributes: { supported_color_modes: ["color_temp"], brightness: 51, color_temp_kelvin: 2500, min_color_temp_kelvin: 2200, max_color_temp_kelvin: 4000 } },
  "light.dimm": { state: "off", attributes: { supported_color_modes: ["brightness"] } },
  "light.schalter": { state: "on", attributes: { supported_color_modes: ["onoff"] } },
};
const ALL = Object.keys(LAMPS);
test("Lampengruppe: von allein gelten nur die eingeschalteten", () => {
  const g = lampSet(LAMPS, ALL);
  assert.equal(g.mode, "an"); assert.deepEqual(g.use, ["light.farbe", "light.weiss", "light.schalter"]);
  assert.deepEqual(g.dim, ["light.farbe", "light.weiss"]); assert.deepEqual(g.color, ["light.farbe"]);
  assert.equal(g.bri, 60); assert.equal(g.ct, 2750); assert.deepEqual([g.lo, g.hi], [2000, 6500]);
  assert.deepEqual(lampSet(LAMPS, ALL, "alle").dim, ["light.farbe", "light.weiss", "light.dimm"]);
  const off = lampSet(LAMPS, ["light.dimm"], "an");      // brennt nichts, gelten alle
  assert.equal(off.mode, "alle"); assert.deepEqual(off.use, ["light.dimm"]); assert.equal(off.bri, 0);
  const back = lampSet({ a: { ...LAMPS["light.farbe"], state: "off" }, "light.dimm": LAMPS["light.dimm"] }, ["a", "light.dimm"], undefined, ["a"]);      // eben auf 0 gezogen
  assert.equal(back.mode, "an"); assert.deepEqual(back.dim, ["a"]);
});
test("Lichtfarbe wird je Lampe auf ihren Bereich begrenzt", () => {
  assert.deepEqual(kelvinCalls(LAMPS, ["light.farbe", "light.weiss"], 5000), [[5000, ["light.farbe"]], [4000, ["light.weiss"]]]);
  assert.deepEqual(kelvinCalls(LAMPS, ["light.farbe", "light.weiss"], 3000), [[3000, ["light.farbe", "light.weiss"]]]);
});
