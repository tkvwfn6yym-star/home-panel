// Prueft die Voraussetzungen des Einrichtungs-Assistenten. Aufruf: node --test tests/assistent.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { requirements, vague } from "../custom_components/home_panel/frontend/assistent.js";
const kind = (h, i) => (i.startsWith("person.") || i.startsWith("weather.") ? null : i.split(".")[0]);
function house(change = () => {}) {                                // gut eingerichtetes Haus, change verschlechtert es
  const h = { config: { version: "2026.12.1" }, floors: { eg: { floor_id: "eg", name: "EG" } }, areas: { kueche: { area_id: "kueche", name: "Küche", floor_id: "eg" }, lager: { area_id: "lager", name: "Default", floor_id: null } },
    devices: { d1: { area_id: "kueche", name: "Lampe X" } }, entities: {}, states: {} };
  h.add = (id, name, state = "off", extra = {}, attributes = {}) => { h.entities[id] = { device_id: null, area_id: "kueche", ...extra }; h.states[id] = { state, attributes: { friendly_name: name, ...attributes } }; };
  h.add("light.decke", "Deckenlampe", "on", { area_id: null, device_id: "d1" }); h.add("weather.home", "Wetter", "sunny", { area_id: null }); h.add("person.a", "Anna", "home", { area_id: null }, { device_trackers: ["device_tracker.a"] });
  change(h); return h;
}
const full = { imp: ["a"], sol: ["b"], chg: [], dis: [], devices: [{ id: "c" }] };
const of = (h, e = full) => Object.fromEntries(requirements(h, kind, e).map((c) => [c.id, c]));

test("Gut eingerichtet: alles erfuellt, leerer Sammelbereich ohne Etage stoert nicht", () => {
  for (const c of Object.values(of(house()))) assert.equal(c.state, "ok", c.id);
});
test("Frisches Home Assistant: Notwendiges fehlt, nichts stuerzt ab", () => {
  const r = of({ config: {}, states: {} }, null);
  for (const k of ["version", "floors", "areas", "devices"]) assert.equal(r[k].state, "bad", k);
  for (const k of ["energy", "people", "weather"]) assert.equal(r[k].state, "warn", k);
});
test("Version: 2026.10 reicht, 2026.9 nicht, 2027.1 ja", () => {
  for (const [v, want] of [["2026.10.0", "ok"], ["2026.9.4", "bad"], ["2027.1.0", "ok"]]) assert.equal(of(house((h) => { h.config.version = v; })).version.state, want, v);
});
test("Geraete ohne Bereich und Bereiche ohne Etage werden genannt, je Geraet einmal", () => {
  const r = of(house((h) => { h.devices.d2 = { area_id: null, name: "Steckdose Keller" }; h.add("switch.a", "Dose 1 Keller", "off", { area_id: null, device_id: "d2" }); h.add("switch.b", "Dose 2 Keller", "off", { area_id: null, device_id: "d2" });
    h.add("light.l", "Regallicht", "off", { area_id: "lager" }); h.add("switch.cfg", "Einstellung", "off", { area_id: null, entity_category: "config" }); }));
  assert.deepEqual([r.devices.state, r.devices.items], ["warn", ["Steckdose Keller"]]); assert.deepEqual([r.areas.state, r.areas.items], ["warn", ["Default"]]);
});
test("Namen: Adressen, Kennungen und blosse Arten fallen auf, normale Namen nicht", () => {
  for (const n of ["0x00158d0001a2b3c4", "light.lampe_3", "Light 2", "", "Shelly", "AA:BB:CC:DD:EE:FF", "Plug 00158d0001a2b3c4"]) assert.ok(vague(n), n);
  for (const n of ["Deckenlampe", "Fenster links", "Licht Flur", "Sonos One", "WLED Regal", "Rollladen Süd", "L1", "Lampe Tisch 2", "Feedback"]) assert.ok(!vague(n), n);
});
test("Gleicher Name zweimal im Raum faellt auf, in verschiedenen Arten nicht", () => {
  const r = of(house((h) => { h.add("light.b", "Spot"); h.add("light.c", "Spot"); h.add("switch.d", "Deckenlampe"); }));
  assert.deepEqual([r.names.state, r.names.items], ["warn", ["Spot (Küche)"]]);
});
test("Energie: liest noch, fehlt, unvollstaendig, vollstaendig", () => {
  const h = house(), empty = { imp: [], sol: [], chg: [], dis: [], devices: [] };
  assert.deepEqual([of(h, undefined)].map(() => requirements(h, kind, undefined).find((c) => c.id === "energy").state), ["wait"]);
  for (const [e, want] of [[null, "warn"], [empty, "warn"], [{ ...empty, sol: ["x"] }, "warn"], [full, "ok"]]) assert.equal(of(h, e).energy.state, want);
});
