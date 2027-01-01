// Medien: doppelte Lautsprecher erkennen und passende Moebel vorschlagen
import test from "node:test";
import assert from "node:assert/strict";
import { twins, dropped } from "../custom_components/home_panel/frontend/medien.js";
import { guessSpeaker } from "../custom_components/home_panel/frontend/raum.js";

const hass = (ma = "idle") => ({
  states: { "media_player.sonos": { state: "idle", attributes: {} }, "media_player.ma": { state: ma, attributes: {} }, "media_player.tv": { state: "off", attributes: {} } },
  entities: { "media_player.sonos": { platform: "sonos", device_id: "a" }, "media_player.ma": { platform: "music_assistant", device_id: "b" }, "media_player.tv": { platform: "samsungtv", device_id: "c" } },
  devices: { a: { identifiers: [["sonos", "RINCON_AABBCCDDEEFF01400"]] }, b: { identifiers: [["music_assistant", "RINCON_AABBCCDDEEFF01400"]] }, c: { identifiers: [["samsungtv", "112233445566"]] } } });

test("Doppelte Lautsprecher: Music Assistant bleibt, das Original verschwindet", () => {
  assert.deepEqual(twins(hass()), { "media_player.sonos": "media_player.ma" });
  assert.deepEqual([...dropped(hass())], ["media_player.sonos"]);
});
test("Music Assistant nicht erreichbar: das Original erscheint wieder", () => {
  assert.deepEqual(twins(hass("unavailable")), {});
  assert.deepEqual([...dropped(hass("unavailable"))], ["media_player.ma"]);
});
test("Gleiche Netzwerkadresse mit Vorsatz zaehlt als Paar", () => {
  const h = hass(); h.devices.a = { identifiers: [], connections: [["mac", "aa:bb:cc:dd:ee:ff"]] }; h.devices.b = { identifiers: [["music_assistant", "apaabbccddeeff"]] };
  assert.deepEqual(twins(h), { "media_player.sonos": "media_player.ma" });
});
test("Moebel nach Modell", () => {
  for (const [n, t] of [["Arc", "soundbar"], ["SYMFONISK Picture frame", "framespk"], ["SYMFONISK Bookshelf", "speaker"], ["HomePod Mini", "ballspk"], ["Sub Mini", "subwoofer"]]) assert.equal(guessSpeaker(n), t, n);
});
