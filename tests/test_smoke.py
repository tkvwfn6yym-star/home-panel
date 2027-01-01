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

    assert (await ask(type="home_panel/smoke/test", what="push"))["result"] == {"done": 0}          # noch kein Handy gewaehlt: nur das Bild
    assert not (await ask(type="home_panel/smoke/test", what="voice"))["success"]                   # kein Lautsprecher gewaehlt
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


SPK = ["media_player.bad", "media_player.flur"]


@pytest.fixture
def ton(hass, haus, monkeypatch):
    """Zwei Lautsprecher: einer ueber Music Assistant, einer ohne eigene Durchsage."""
    from homeassistant.components.media_player import MediaPlayerEntityFeature as Can
    area = ar.async_get(hass).async_get_or_create("bad").id
    for key, platform, where in (("bad", "music_assistant", area), ("bad_original", "sonos", area), ("flur", "fully_kiosk", None)):
        e = er.async_get(hass).async_get_or_create("media_player", platform, key, suggested_object_id=key)
        er.async_get(hass).async_update_entity(e.entity_id, area_id=where)
        hass.states.async_set(f"media_player.{key}", "idle", {"volume_level": 0.2, "supported_features": int(Can.PLAY_MEDIA | Can.VOLUME_SET)})
    made = []

    async def make(self, text, wanted):
        made.append(text)
        return None if "kaputt" in wanted else f"media-source://tts/{text}"

    monkeypatch.setattr("custom_components.home_panel.voice.Announcer._make", make)

    async def record(call):
        haus.log.append((f"media_player.{call.service}", dict(call.data)))

    for srv in ("play_media", "volume_set"):
        hass.services.async_register("media_player", srv, record)
    return made


VOICE = {"voice": True, "speakers": SPK, "volume": 60}


async def test_voice_alarm(hass, haus, ton, freezer):
    """Ansage mit Raum, Wiederholung bis "Gesehen", danach Entwarnung."""
    haus.rule(**VOICE)
    haus.rauch("buero")
    await haus.wait()
    played = haus.calls("media_player.play_media")
    assert [p["entity_id"] for p in played] == SPK and all(p["announce"] for p in played)
    assert "Rauch erkannt. buero, Erdgeschoss." in played[0]["media_content_id"]
    assert played[0]["extra"] == {"announce_volume": 60, "use_pre_announce": True} and "extra" not in played[1]
    assert haus.calls("media_player.volume_set")[0] == {"entity_id": "media_player.flur", "volume_level": 0.6}
    for _ in range(5):                                       # auch ueber die Wiederholung der Handymeldung (120 s) hinweg
        await _soon(hass, freezer, 31)
    assert len(haus.calls("media_player.play_media")) == 12
    hass.data[DOMAIN]["smoke"].async_ack()
    await haus.wait(120)
    assert len(haus.calls("media_player.play_media")) == 12
    haus.rauch("buero", "off")
    await haus.wait()
    assert "Entwarnung" in haus.calls("media_player.play_media")[-1]["media_content_id"]


async def test_voice_fallbacks(hass, haus, ton):
    """Music Assistant weg: Original im selben Raum. Keine Sprachausgabe: Alarmton. Aus: nichts."""
    haus.rule(**VOICE, engine="tts.kaputt")
    hass.states.async_set("media_player.bad", "unavailable")
    haus.rauch("buero")
    await haus.wait()
    played = haus.calls("media_player.play_media")
    assert [p["entity_id"] for p in played] == ["media_player.bad_original", "media_player.flur"] and played[0]["extra"] == {"volume": 60}
    assert all("/home_panel_static/alarm.wav" in p["media_content_id"] for p in played)
    haus.rauch("buero", "off")
    await haus.wait()
    haus.log.clear()
    haus.rule(speakers=SPK)
    haus.rauch("buero")
    await haus.wait(60)
    assert not haus.calls("media_player.play_media")


async def test_voice_for_sirens(hass, haus, ton, freezer):
    haus.rule(**VOICE)
    _siren(hass, "kind")
    await _soon(hass, freezer, 4)
    assert "heulen. kind, Erdgeschoss." in haus.calls("media_player.play_media")[0]["media_content_id"]


@pytest.fixture
def geraete(hass, haus):
    """Zwei Lampen und ein Rollladen, die wirklich reagieren."""
    area = ar.async_get(hass).async_get_or_create("bad").id
    for key, state in (("an", "on"), ("aus", "off")):
        e = er.async_get(hass).async_get_or_create("light", "demo", key, suggested_object_id=key)
        er.async_get(hass).async_update_entity(e.entity_id, area_id=area)
        hass.states.async_set(f"light.{key}", state, {"supported_color_modes": ["brightness"], **({"brightness": 50, "color_mode": "brightness"} if state == "on" else {})})
    hass.states.async_set("cover.bad", "open", {"current_position": 30, "supported_features": 15})
    ids = lambda c: [c.data["entity_id"]] if isinstance(c.data["entity_id"], str) else c.data["entity_id"]  # noqa: E731

    async def licht(call):
        for i in ids(call):
            on = call.service == "turn_on"
            bri = call.data.get("brightness") or round(call.data.get("brightness_pct", 100) * 2.55)
            hass.states.async_set(i, "on" if on else "off", {"supported_color_modes": ["brightness"], **({"brightness": bri, "color_mode": "brightness"} if on else {})})

    async def fahren(call):
        pos = call.data.get("position", 100)
        haus.log.append(("fahrt", pos))
        for i in ids(call):
            hass.states.async_set(i, "open" if pos else "closed", {"current_position": pos, "supported_features": 15})

    for dom, srv, run in (("light", "turn_on", licht), ("light", "turn_off", licht), ("cover", "open_cover", fahren), ("cover", "set_cover_position", fahren)):
        hass.services.async_register(dom, srv, run)
    return lambda: (hass.states.get("light.an").attributes.get("brightness"), hass.states.get("light.aus").state, hass.states.get("cover.bad").attributes["current_position"])


REAL = {"lights": True, "covers": ["cover.bad"], "phones": []}


async def test_probe_scope(hass, haus, ton, geraete, freezer):
    """Licht und Rolllaeden nur, wenn gewaehlt, danach alles wie vorher. Die Regel wertet es nicht als Handbedienung."""
    data = hass.data[DOMAIN]
    data["shades"]._run["cover.bad"] = run = {"reason": "tag", "goal": 30, "target": 30, "held": None, "night": None, "storm": False, "sun": False, "lights": False, "src": {}, "cmd": None, "from": None, "tries": 0}
    mgr = data["smoke"]
    haus.rule(**REAL, **VOICE, scope=["voice"])
    await mgr.async_test("push")
    await haus.wait()
    assert geraete() == (50, "off", 30) and "Probe, kein echter Alarm" in haus.calls("media_player.play_media")[0]["media_content_id"]
    await _soon(hass, freezer, 61)
    data["config"]["shades"] = {"cover.bad": {"on": True}}
    haus.rule(**REAL, scope=["lights", "covers"])
    await mgr.async_test("push")
    await haus.wait()
    assert geraete() == (255, "on", 100) and mgr.holds("cover.bad") and mgr.holds("light.irgendeine")
    data["shades"]._evaluate("cover.bad", {})                  # haelt still, sonst gaebe es hier einen Fehler
    await _soon(hass, freezer, 61)
    assert geraete() == (50, "off", 30) and mgr.holds("cover.bad") and run["held"] is None
    await _soon(hass, freezer, 11)
    assert not mgr.holds("cover.bad") and not mgr.holds("light.an")


async def test_probe_keeps_escape_route(hass, haus, geraete, freezer):
    """Wurde waehrend der Probe die Balkontuer geoeffnet, faehrt der Rollladen nicht herunter."""
    hass.data[DOMAIN]["config"]["shades"] = {"cover.bad": {"on": True, "window": "binary_sensor.tuer"}}
    hass.states.async_set("binary_sensor.tuer", "off")
    haus.rule(**REAL, scope=["lights", "covers"])
    await hass.data[DOMAIN]["smoke"].async_test("push")
    await haus.wait()
    hass.states.async_set("binary_sensor.tuer", "on")
    await _soon(hass, freezer, 61)
    assert geraete() == (50, "off", 100) and not hass.data[DOMAIN]["smoke"].holds("cover.bad")


async def test_alarm_during_probe(hass, haus, geraete, freezer):
    """Brennt es waehrend der Probe wirklich, bleibt alles an und offen."""
    haus.rule(**REAL, scope=["lights", "covers"])
    await hass.data[DOMAIN]["smoke"].async_test("push")
    haus.rauch("kind")
    await haus.wait(90)
    assert geraete() == (255, "on", 100) and haus.state()["alarms"] and not hass.data[DOMAIN]["smoke"].holds("cover.bad")


async def test_voice_settings(hass, haus, hass_ws_client):
    ws = await hass_ws_client(hass)

    async def save(**values):
        await ws.send_json_auto_id({"type": "home_panel/config/save", "config": {"smoke": values}})
        return (await ws.receive_json())["success"]

    assert await save(voice=True, speakers=SPK, volume=50, engine="tts.piper", scope=["voice", "covers"])
    for bad in ({"volume": 5}, {"speakers": ["light.x"]}, {"scope": ["sirens"]}, {"engine": "x"}):
        assert not await save(**bad)


@pytest.fixture
def stumm(hass, haus):
    """Melder mit "stummgeschaltet" wie der Bosch BSD-2."""
    def add(key):
        device = er.async_get(hass).async_get(f"binary_sensor.{key}_smoke").device_id
        e = er.async_get(hass).async_get_or_create("binary_sensor", "mqtt", f"0x{key}_smoke_alarm_silenced_zigbee2mqtt", device_id=device, suggested_object_id=f"{key}_silenced")
        hass.states.async_set(e.entity_id, "off")
        return lambda state: hass.states.async_set(e.entity_id, state)
    return add


TEL = "notify.mobile_app_iphone_von_t"


async def test_silenced_is_no_all_clear(hass, haus, ton, stumm, freezer):
    """01.01.2027 mit Pruefspray: erst "kein Rauch", 16 ms spaeter "stummgeschaltet". Keine Entwarnung!"""
    haus.rule(**ALL, **VOICE)
    still = stumm("buero")
    haus.rauch("buero")
    await haus.wait()
    haus.rauch("buero", "off")
    still("on")
    await _soon(hass, freezer, 4)
    state = haus.state()
    assert state["alarms"] and state["muted"] == ["binary_sensor.buero_smoke"] and state["ack"]
    assert haus.calls(TEL)[-1]["title"] == "Melder stummgeschaltet" and "keine Entwarnung" in haus.calls("media_player.play_media")[-1]["media_content_id"]
    n = len(haus.calls(TEL)), len(haus.calls("media_player.play_media"))
    await haus.wait(300)                                       # leise, aber nicht vorbei
    assert (len(haus.calls(TEL)), len(haus.calls("media_player.play_media"))) == n and haus.state()["alarms"]
    still("unavailable")
    await _soon(hass, freezer, 4)
    assert haus.state()["alarms"]                              # nicht erreichbar ist auch keine Entwarnung
    still("off")
    await _soon(hass, freezer, 4)
    assert not haus.state()["alarms"] and not haus.state()["muted"] and haus.calls(TEL)[-1]["title"] == "Entwarnung"


async def test_smoke_again_after_silence(hass, haus, stumm, freezer):
    """Nach der Stummschaltung immer noch Rauch: voller Alarm, auch Licht und Rolllaeden."""
    haus.rule(**ALL)
    still = stumm("buero")
    haus.rauch("buero")
    await haus.wait()
    haus.rauch("buero", "off")
    still("on")
    await _soon(hass, freezer, 4)
    covers = len(haus.calls("cover.open_cover"))
    still("off")
    haus.rauch("buero")
    await _soon(hass, freezer, 4)
    state = haus.state()
    assert state["alarms"] and not state["muted"] and not state["ack"]
    assert haus.calls(TEL)[-1]["title"] == "Rauch erkannt!" and len(haus.calls("cover.open_cover")) == covers + 1


async def test_silence_one_of_two(hass, haus, stumm, freezer):
    """Schlaegt ein zweiter Melder weiter an, bleibt der Alarm laut."""
    haus.rule(phones=ALL["phones"])
    still = stumm("buero")
    haus.rauch("buero")
    haus.rauch("kind")
    await haus.wait()
    haus.rauch("buero", "off")
    still("on")
    await _soon(hass, freezer, 4)
    assert not haus.state()["ack"] and haus.state()["muted"] and not [c for c in haus.calls(TEL) if "stumm" in c["title"]]
    n = len(haus.calls(TEL))
    await haus.wait(150)
    assert len(haus.calls(TEL)) > n


async def test_normal_all_clear_with_silence_sensor(hass, haus, stumm, freezer):
    haus.rule(phones=ALL["phones"])
    stumm("buero")
    haus.rauch("buero")
    await haus.wait()
    haus.rauch("buero", "off")
    await _soon(hass, freezer, 4)
    assert not haus.state()["alarms"] and haus.calls(TEL)[-1]["title"] == "Entwarnung"
