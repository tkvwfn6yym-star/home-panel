"""Rauchmelder: Alarm, Massnahmen, Wiederholung, Entwarnung und Wartung mit nachgestellten Meldern."""

from datetime import timedelta

import pytest
from homeassistant.helpers import area_registry as ar, device_registry as dr, entity_registry as er, floor_registry as fr
from homeassistant.setup import async_setup_component
from homeassistant.util import dt as dt_util
from pytest_homeassistant_custom_component.common import MockConfigEntry, async_fire_time_changed

from custom_components.home_panel import smoke
from custom_components.home_panel.const import DOMAIN


@pytest.fixture(autouse=True)
def _custom(enable_custom_integrations):
    pass


@pytest.fixture
async def haus(hass, freezer, hass_storage):
    assert await async_setup_component(hass, "http", {})
    z2m, phone = MockConfigEntry(domain="mqtt"), MockConfigEntry(domain="mobile_app", data={"device_name": "iPhone von T"})
    z2m.add_to_hass(hass)
    phone.add_to_hass(hass)
    floor = fr.async_get(hass).async_create("EG")

    class Haus:
        log, broken = [], set()

        def melder(self, key, room=True):
            area = ar.async_get(hass).async_get_or_create(key).id if room else None
            if area:
                ar.async_get(hass).async_update(area, floor_id=floor.floor_id)
            d = dr.async_get(hass).async_get_or_create(config_entry_id=z2m.entry_id, identifiers={("mqtt", key)})
            dr.async_get(hass).async_update_device(d.id, area_id=area)
            for dom, name, cls, state in (("binary_sensor", "smoke", "smoke", "off"), ("binary_sensor", "low", "battery", "off"),
                                          ("sensor", "level", "battery", "100"), ("siren", "siren", None, "off")):
                e = er.async_get(hass).async_get_or_create(dom, "mqtt", f"{key}_{name}", device_id=d.id, config_entry=z2m,
                                                           original_device_class=cls, suggested_object_id=f"{key}_{name}")
                hass.states.async_set(e.entity_id, state, {"device_class": cls, "available_tones": ["smoke", "burglar"]})

        def rauch(self, key, state="on"):
            hass.states.async_set(f"binary_sensor.{key}_smoke", state, {"device_class": "smoke"})

        async def wait(self, seconds=0):
            for _ in range(seconds // 30):
                freezer.tick(timedelta(seconds=30))
                async_fire_time_changed(hass, dt_util.utcnow())
                await hass.async_block_till_done(wait_background_tasks=True)
            await hass.async_block_till_done(wait_background_tasks=True)

        def calls(self, service):
            return [d for s, d in self.log if s == service]

        def rule(self, **values):
            hass.data[DOMAIN]["config"]["smoke"] = values

        def state(self):
            return hass.data[DOMAIN]["smoke"].describe()

    h = Haus()
    h.log, h.broken = [], set()

    def record(name):
        async def run(call):
            h.log.append((name, dict(call.data)))
            if name in h.broken:
                raise ValueError("kaputt")
        return run

    for dom, srv in (("notify", "mobile_app_iphone_von_t"), ("siren", "turn_on"), ("siren", "turn_off"), ("light", "turn_on"), ("cover", "open_cover")):
        hass.services.async_register(dom, srv, record(f"{dom}.{srv}"))
    for key in ("buero", "kind"):
        h.melder(key)
    h.melder("keller", room=False)
    entry = MockConfigEntry(domain=DOMAIN)
    entry.add_to_hass(hass)
    h.entry = entry
    assert await hass.config_entries.async_setup(entry.entry_id)
    return h


ALL = {"phones": ["mobile_app_iphone_von_t"], "sirens": True, "lights": True, "covers": ["cover.a"]}


async def test_defaults_only_show(haus):
    """Ohne Einrichtung schaltet nichts, der Alarm steht aber fuers Panel bereit."""
    haus.rauch("buero")
    await haus.wait(300)
    assert haus.log == [] and list(haus.state()["alarms"]) == ["binary_sensor.buero_smoke"]
    assert haus.state()["phones"] == {"mobile_app_iphone_von_t": "iPhone von T"} and len(haus.state()["detectors"]) == 3


async def test_full_alarm(hass, haus):
    lamp = er.async_get(hass).async_get_or_create("light", "x", "1", suggested_object_id="a")
    er.async_get(hass).async_update_entity(lamp.entity_id, area_id="buero")
    hass.states.async_set("light.a", "off", {"supported_color_modes": ["brightness"]})
    hass.states.async_set("light.ohne_raum", "off")
    haus.rule(**ALL)
    haus.rauch("buero")
    await haus.wait()
    push = haus.calls("notify.mobile_app_iphone_von_t")
    assert len(push) == 1 and push[0]["title"] == "Rauch erkannt!" and push[0]["message"] == "buero, EG"
    assert push[0]["data"]["push"]["sound"]["critical"] == 1
    # der ausloesende Melder heult von selbst, nur die anderen werden eingeschaltet
    assert {d["entity_id"] for d in haus.calls("siren.turn_on")} == {"siren.kind_siren", "siren.keller_siren"}
    assert all(d["tone"] == "smoke" for d in haus.calls("siren.turn_on"))
    assert haus.calls("light.turn_on") == [{"entity_id": "light.a", "brightness_pct": 100}] and haus.calls("cover.open_cover") == [{"entity_id": "cover.a"}]
    await haus.wait(270)                                  # wiederholt alle zwei Minuten
    assert len(haus.calls("notify.mobile_app_iphone_von_t")) == 3
    haus.rauch("buero", "off")
    await haus.wait(300)
    assert {d["entity_id"] for d in haus.calls("siren.turn_off")} == {"siren.kind_siren", "siren.keller_siren"}
    push = haus.calls("notify.mobile_app_iphone_von_t")
    assert len(push) == 4 and push[-1]["title"] == "Entwarnung" and "push" not in push[-1]["data"]
    assert haus.state()["alarms"] == {} and haus.state()["log"][0]["place"] == "buero, EG"


async def test_detector_without_area(haus):
    haus.rule(**ALL)
    haus.rauch("keller")
    await haus.wait()
    assert "ohne Raum" in haus.calls("notify.mobile_app_iphone_von_t")[0]["message"]


async def test_ack(hass, haus):
    """Gesehen: Ruhe, bis ein weiterer Melder ausloest."""
    haus.rule(**ALL)
    haus.rauch("buero")
    await haus.wait()
    hass.data[DOMAIN]["smoke"].async_ack()
    await haus.wait(600)
    assert haus.state()["ack"] and len(haus.calls("notify.mobile_app_iphone_von_t")) == 1 and len(haus.calls("siren.turn_off")) == 2
    haus.rauch("kind")
    await haus.wait()
    push = haus.calls("notify.mobile_app_iphone_von_t")
    assert not haus.state()["ack"] and len(push) == 2 and push[-1]["message"] == "buero, EG; kind, EG"


async def test_lost_detector_keeps_alarm(haus):
    """Verbrennt der Melder, ist das keine Entwarnung."""
    haus.rule(**ALL)
    haus.rauch("buero")
    await haus.wait()
    haus.rauch("buero", "unavailable")
    await haus.wait(150)
    assert haus.state()["alarms"] and len(haus.calls("notify.mobile_app_iphone_von_t")) == 2 and haus.calls("siren.turn_off") == []


async def test_siren_echo_does_not_latch(haus):
    """Meldet ein Geraet nur wegen der eingeschalteten Sirene Rauch, endet der Alarm trotzdem."""
    haus.rule(**ALL)
    haus.rauch("buero")
    await haus.wait()
    haus.rauch("kind")                                    # Echo
    await haus.wait()
    haus.rauch("buero", "off")
    await haus.wait()
    assert len(haus.calls("siren.turn_off")) == 2         # Sirenen aus, danach verstummt das Echo
    haus.rauch("kind", "off")
    await haus.wait()
    assert haus.state()["alarms"] == {}


async def test_one_failure_does_not_stop_the_rest(haus):
    haus.broken = {"notify.mobile_app_iphone_von_t", "siren.turn_on"}
    haus.rule(**ALL)
    haus.rauch("buero")
    await haus.wait()
    assert len(haus.calls("siren.turn_on")) == 2 and haus.calls("cover.open_cover")


async def test_retries_until_reached(hass, haus):
    """Der Dienst des Handys kommt erst spaeter: Die Meldung wird nachgeholt."""
    haus.rule(**ALL)
    hass.services.async_remove("notify", "mobile_app_iphone_von_t")
    haus.rauch("buero")
    await haus.wait(60)
    assert haus.calls("notify.mobile_app_iphone_von_t") == [] and haus.calls("cover.open_cover")

    async def late(call):
        haus.log.append(("notify.mobile_app_iphone_von_t", dict(call.data)))

    hass.services.async_register("notify", "mobile_app_iphone_von_t", late)
    await haus.wait(30)
    assert len(haus.calls("notify.mobile_app_iphone_von_t")) == 1
    await haus.wait(60)                                   # danach wieder im ruhigen Takt
    assert len(haus.calls("notify.mobile_app_iphone_von_t")) <= 2


async def test_retry_only_the_missing(haus):
    """Ein altes Handy ist noch gewaehlt, aber weg: Die anderen bekommen deshalb nicht mehr Meldungen."""
    haus.rule(phones=[*ALL["phones"], "mobile_app_alt"])
    haus.rauch("buero")
    await haus.wait(90)
    assert len(haus.calls("notify.mobile_app_iphone_von_t")) == 1
    await haus.wait(60)
    assert len(haus.calls("notify.mobile_app_iphone_von_t")) == 2


async def test_sirens_again_after_ack(hass, haus):
    """Gesehen, danach brennt es in einem weiteren Raum: Die Sirenen laufen wieder."""
    haus.rule(**ALL)
    haus.rauch("buero")
    await haus.wait()
    hass.data[DOMAIN]["smoke"].async_ack()
    await haus.wait()
    haus.rauch("kind")
    await haus.wait()
    assert haus.calls("siren.turn_on")[-1]["entity_id"] == "siren.keller_siren"


async def test_burning_at_start(hass, haus):
    haus.rule(**ALL)
    assert await hass.config_entries.async_unload(haus.entry.entry_id)
    haus.rauch("buero")
    await haus.wait()
    assert haus.log == []
    assert await hass.config_entries.async_setup(haus.entry.entry_id)
    await haus.wait()
    assert len(haus.calls("notify.mobile_app_iphone_von_t")) == 1


async def test_service(hass, haus):
    """Batterie und Erreichbarkeit: je Mangel eine Meldung, keine nach kurzem Ausfall."""
    haus.rule(phones=ALL["phones"])
    hass.states.async_set("binary_sensor.kind_low", "on", {"device_class": "battery"})
    haus.rauch("buero", "unavailable")
    await haus.wait(600)
    push = haus.calls("notify.mobile_app_iphone_von_t")
    assert [p["title"] for p in push] == ["Rauchmelder: Batterie schwach"] and push[0]["message"] == "kind, EG"
    await haus.wait(3300)
    push = haus.calls("notify.mobile_app_iphone_von_t")
    assert len(push) == 2 and "nicht erreichbar" in push[1]["title"]
    haus.rauch("buero", "off")
    await haus.wait(120)
    assert len(haus.calls("notify.mobile_app_iphone_von_t")) == 2


async def test_probe(hass, haus, hass_ws_client, monkeypatch):
    monkeypatch.setattr(smoke, "SIREN_TEST", 0)
    ws = await hass_ws_client(hass)

    async def ask(**msg):
        await ws.send_json_auto_id(msg)
        return await ws.receive_json()

    assert not (await ask(type="home_panel/smoke/test", what="push"))["success"]          # noch kein Handy gewaehlt
    assert (await ask(type="home_panel/config/save", config={"smoke": {"phones": ALL["phones"]}}))["success"]
    assert not (await ask(type="home_panel/config/save", config={"smoke": {"phones": ["turn_off"]}}))["success"]
    assert (await ask(type="home_panel/smoke/test", what="push"))["result"] == {"done": 1}
    assert (await ask(type="home_panel/smoke/test", what="siren"))["result"] == {"done": 3} and len(haus.calls("siren.turn_off")) == 3
    haus.rauch("buero")
    await haus.wait()
    assert not (await ask(type="home_panel/smoke/test", what="siren"))["success"]
    assert (await ask(type="home_panel/smoke/ack"))["success"] and haus.state()["ack"]


def _siren(hass, key, state="on"):
    hass.states.async_set(f"siren.{key}_siren", state, {"available_tones": ["smoke", "burglar"]})


async def _soon(hass, freezer, seconds):
    freezer.tick(timedelta(seconds=seconds))
    async_fire_time_changed(hass, dt_util.utcnow())
    await hass.async_block_till_done(wait_background_tasks=True)


async def test_sirens_without_smoke(hass, haus, freezer):
    """01.01.2027 in echt: alle Sirenen heulen, kein Melder meldet Rauch. Das muss ein Alarm sein."""
    haus.rule(**ALL)
    for key in ("buero", "kind", "keller"):
        _siren(hass, key)
    await hass.async_block_till_done()
    assert haus.state()["siren"] is None                       # erst kurz auf "Rauch" warten
    await _soon(hass, freezer, 4)
    assert haus.state()["siren"]["places"][:2] == ["buero, EG", "kind, EG"] and not haus.state()["alarms"]
    push = haus.calls("notify.mobile_app_iphone_von_t")
    assert len(push) == 1 and push[0]["title"] == "Rauchmelder heulen!" and push[0]["data"]["push"]["interruption-level"] == "critical"
    assert not haus.calls("light.turn_on") and not haus.calls("cover.open_cover") and not haus.calls("siren.turn_on")
    await haus.wait(120)
    assert len(haus.calls("notify.mobile_app_iphone_von_t")) == 2          # wiederholt, bis jemand reagiert
    mgr = hass.data[DOMAIN]["smoke"]
    mgr.async_ack()
    await haus.wait(240)
    assert len(haus.calls("notify.mobile_app_iphone_von_t")) == 2 and haus.state()["ack"]
    await mgr.async_silence()
    assert len(haus.calls("siren.turn_off")) == 3
    for key in ("buero", "kind", "keller"):
        _siren(hass, key, "off")
    await haus.wait()
    state = haus.state()
    assert state["siren"] is None and not state["ack"] and state["log"][0]["kind"] == "Sirene"
    assert haus.calls("notify.mobile_app_iphone_von_t")[-1]["title"] == "Sirenen sind aus"


async def test_smoke_beats_siren(hass, haus, freezer):
    """Kommt zur Sirene der Rauch, gilt der normale Alarm mit allen Massnahmen."""
    haus.rule(**ALL)
    _siren(hass, "buero")
    await _soon(hass, freezer, 4)
    assert haus.state()["siren"]
    haus.rauch("buero")
    await haus.wait()
    state = haus.state()
    assert state["siren"] is None and list(state["alarms"]) == ["binary_sensor.buero_smoke"]
    assert haus.calls("notify.mobile_app_iphone_von_t")[-1]["title"] == "Rauch erkannt!"
    # Rauch zuerst, Sirene kurz darauf: kein zweiter Alarm
    await hass.data[DOMAIN]["smoke"].async_silence()
    assert not haus.calls("siren.turn_off")                    # bei Rauch schaltet die Taste nichts aus


async def test_siren_still_on_after_smoke(hass, haus, freezer):
    haus.rule(phones=ALL["phones"])
    _siren(hass, "buero")
    haus.rauch("buero")
    await haus.wait()
    haus.rauch("buero", "off")
    await haus.wait(30)
    assert haus.state()["siren"]                               # Sirene laeuft weiter: wieder ein Alarm


async def test_own_sirens_are_no_alarm(hass, haus, freezer, monkeypatch):
    """Sirenenprobe: kein Alarm. Bleibt eine haengen, wird einmal nachgefasst, danach ist es einer."""
    monkeypatch.setattr(smoke, "SIREN_TEST", 0)
    haus.rule(phones=ALL["phones"])
    mgr = hass.data[DOMAIN]["smoke"]
    await mgr.async_test("siren")
    assert haus.state()["probe"]["place"] == "Sirenentest"
    _siren(hass, "buero")                                      # Rueckmeldung kommt verspaetet
    off = len(haus.calls("siren.turn_off"))
    await _soon(hass, freezer, 4)
    assert haus.state()["siren"] is None
    await _soon(hass, freezer, 14)
    assert len(haus.calls("siren.turn_off")) == off + 1 and haus.state()["siren"] is None
    await _soon(hass, freezer, 17)
    assert haus.state()["siren"] and haus.state()["probe"] is None


async def test_probe_everywhere(hass, haus, freezer):
    """Probealarm und Prueftaste: Bild auf allen Geraeten, endet von selbst, echter Alarm geht vor."""
    haus.rule(phones=ALL["phones"])
    mgr = hass.data[DOMAIN]["smoke"]
    await mgr.async_test("push")
    assert haus.state()["probe"]["place"] == "Testmeldung" and mgr.wake
    await _soon(hass, freezer, 61)
    assert haus.state()["probe"] is None and not mgr.wake
    device = er.async_get(hass).async_get("binary_sensor.buero_smoke").device_id
    knopf = er.async_get(hass).async_get_or_create("binary_sensor", "mqtt", "0x1_button_pushed_zigbee2mqtt", device_id=device).entity_id
    hass.states.async_set(knopf, "unknown")
    hass.states.async_set(knopf, "on")                         # nach einem HA-Start: keine Probe
    await haus.wait()
    assert haus.state()["probe"] is None
    hass.states.async_set(knopf, "off")
    hass.states.async_set(knopf, "on")
    await haus.wait()
    assert haus.state()["probe"]["place"] == "buero, EG" and "Prüftaste" in haus.calls("notify.mobile_app_iphone_von_t")[-1]["message"]
    mgr.async_ack()
    assert haus.state()["probe"] is None and not haus.state()["ack"]
    hass.states.async_set(knopf, "off")
    hass.states.async_set(knopf, "on")
    await haus.wait()
    haus.rauch("kind")
    await haus.wait()
    assert haus.state()["probe"] is None and haus.state()["alarms"]
