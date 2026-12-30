"""Prueft die Rollladen-Regeln mit nachgestellter Zeit."""

from datetime import timedelta

import pytest
from homeassistant.setup import async_setup_component
from homeassistant.util import dt as dt_util
from pytest_homeassistant_custom_component.common import MockConfigEntry, async_fire_time_changed

from custom_components.home_panel import shades
from custom_components.home_panel.const import DOMAIN, SHADE_DEFAULTS

COVER, PC, MELDER, FENSTER = "cover.buro", "sensor.pc", "binary_sensor.praesenz", "binary_sensor.fenster"
RULE = {"on": True, "window": FENSTER, "presence": [MELDER], "devices": [{"e": PC, "on": 50, "off": 15}],
        "use_after": 2, "azimuth": 152, "storm": 55}


@pytest.fixture(autouse=True)
def _custom(enable_custom_integrations):
    pass


class Haus:
    """Nachgebautes Zimmer: Der Rollladen faehrt sofort an die gewuenschte Stelle."""

    def __init__(self, hass, freezer):
        self.hass, self.freezer, self.log, self.stuck = hass, freezer, [], False

    def pos(self, value, state=None):
        self.hass.states.async_set(COVER, state or ("open" if value else "closed"), {"current_position": value})

    def now(self):
        return self.hass.states.get(COVER).attributes["current_position"]

    def sun(self, azimuth=152, elevation=30):
        self.hass.states.async_set("sun.sun", "above_horizon" if elevation > 0 else "below_horizon", {"azimuth": azimuth, "elevation": elevation})

    def weather(self, state="cloudy", temp=10, wind=5):
        self.hass.states.async_set("weather.home", state, {"temperature": temp, "wind_speed": wind, "temperature_unit": "°C", "wind_speed_unit": "km/h"})

    async def wait(self, seconds):
        """Zeit in 10-Sekunden-Schritten ablaufen lassen."""
        while seconds > 0:
            self.freezer.tick(timedelta(seconds=min(seconds, 10)))
            seconds -= 10
            async_fire_time_changed(self.hass, dt_util.utcnow())
            await self.hass.async_block_till_done()

    async def set(self, entity, value):
        self.hass.states.async_set(entity, value)
        await self.hass.async_block_till_done()


@pytest.fixture
async def haus(hass, freezer, hass_storage):
    await hass.config.async_set_time_zone("Europe/Berlin")
    freezer.move_to("2026-06-15 10:00:00+00:00")          # 12 Uhr in Berlin
    h = Haus(hass, freezer)
    assert await async_setup_component(hass, "http", {})
    h.pos(100), h.sun(), h.weather()
    for e, v in ((PC, "2"), (MELDER, "off"), (FENSTER, "off")):
        hass.states.async_set(e, v)

    async def drive(call):
        h.log.append(call.data["position"])
        if not h.stuck:
            h.pos(call.data["position"])

    hass.services.async_register("cover", "set_cover_position", drive)
    entry = MockConfigEntry(domain=DOMAIN)
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    h.entry = entry

    async def rule(**values):
        hass.data[DOMAIN]["config"]["shades"] = {COVER: {**RULE, **values}}
        hass.data[DOMAIN]["shades"]._rules_changed()
        await hass.async_block_till_done()

    h.rule = rule
    h.state = lambda: hass.data[DOMAIN]["shades"].describe()[COVER]
    return h


async def test_new_rule_does_not_move(haus):
    """Einschalten bewegt nichts, auch wenn der PC schon laeuft. "Fortsetzen" wendet die Regel an."""
    await haus.set(PC, "200")
    await haus.rule()
    await haus.wait(120)
    assert haus.log == [] and haus.state()["reason"] == "nutzung"
    assert haus.hass.data[DOMAIN]["shades"].async_resume(COVER)
    await haus.hass.async_block_till_done()
    assert haus.log == [45]


async def test_device_and_presence(haus):
    """PC oder Anwesenheit senken ab. Geoeffnet wird erst, wenn beides vorbei ist."""
    await haus.rule()
    await haus.set(PC, "200")
    await haus.wait(20)
    assert haus.log == []                                  # noch keine 30 s
    await haus.wait(20)
    assert haus.log == [45]
    await haus.set(MELDER, "on")
    await haus.wait(70)
    await haus.set(PC, "1")
    await haus.wait(300)
    assert haus.log == [45]                                # jemand ist noch im Raum
    await haus.set(MELDER, "off")
    await haus.wait(100)
    assert haus.log == [45]                                # Nachlauf 2 min
    await haus.wait(40)
    assert haus.log == [45, 100]


async def test_short_visit_and_dropout(haus):
    """Kurzes Hereinkommen und eine ausgefallene Steckdose aendern nichts."""
    await haus.rule()
    await haus.set(MELDER, "on")
    await haus.wait(30)
    await haus.set(MELDER, "off")
    await haus.wait(200)
    assert haus.log == []
    await haus.set(PC, "200")
    await haus.wait(40)
    await haus.set(PC, "unavailable")
    await haus.wait(600)
    assert haus.log == [45]


async def test_manual_wins_until_night(haus):
    """Von Hand verstellt: Geraet und Sonne greifen nicht ein, die Nacht schon."""
    await haus.rule()
    haus.pos(70)
    await haus.wait(30)
    assert haus.state()["held"] == 70
    await haus.set(PC, "200")
    await haus.wait(60)
    await haus.set(PC, "1")
    await haus.wait(200)
    assert haus.log == []
    haus.freezer.move_to("2026-06-15 15:59:50+00:00")     # 18 Uhr
    await haus.wait(30)
    assert haus.log == [0] and haus.state()["held"] is None
    haus.freezer.move_to("2026-06-16 05:59:50+00:00")     # 8 Uhr
    await haus.wait(30)
    assert haus.log == [0, 100]


async def test_morning_with_running_device(haus):
    """Laeuft der PC schon vor dem Oeffnen, geht es morgens gleich auf die Arbeitsstellung."""
    haus.freezer.move_to("2026-06-16 05:00:00+00:00")
    haus.pos(0)
    await haus.set(PC, "200")
    await haus.rule()
    haus.freezer.move_to("2026-06-16 05:59:50+00:00")
    await haus.wait(30)
    assert haus.log == [45]


async def test_window(haus):
    """Fenster auf: Rollladen auf, danach zurueck. Nachts nur ein Spalt."""
    await haus.rule()
    await haus.set(PC, "200")
    await haus.wait(40)
    await haus.set(FENSTER, "on")
    await haus.wait(10)
    assert haus.log == [45, 100]
    await haus.set(FENSTER, "off")
    await haus.wait(10)
    assert haus.log == [45, 100, 45]
    haus.freezer.move_to("2026-06-15 16:00:10+00:00")
    await haus.wait(10)
    haus.log.clear()
    await haus.set(FENSTER, "on")
    await haus.wait(10)
    await haus.set(FENSTER, "off")
    await haus.wait(10)
    assert haus.log == [30, 0]
    # Abends selbst hochgefahren, dann Tuer auf und zu: danach wieder schliessen
    haus.log.clear()
    haus.pos(20, "opening")
    await haus.set(FENSTER, "on")
    await haus.wait(10)
    assert haus.log == []                                  # nicht dazwischenfunken
    haus.pos(100)
    await haus.wait(60)
    assert haus.log == []
    await haus.set(FENSTER, "off")
    await haus.wait(10)
    assert haus.log == [0]


async def test_window_open_at_closing_time(haus):
    await haus.rule()
    await haus.set(FENSTER, "on")
    await haus.wait(10)
    haus.freezer.move_to("2026-06-15 16:00:10+00:00")
    await haus.wait(10)
    assert haus.log == [30]


async def test_sun(haus):
    """Sonnenschutz: Beginn, Nachfuehren, Zusammenspiel mit dem PC, Ende."""
    await haus.rule(sun=True)
    haus.weather("sunny", 25)
    await haus.wait(10)
    assert haus.log == [44] and haus.state()["reason"] == "sonne"
    haus.sun(elevation=75)                                 # hohe Sonne: weiter offen
    await haus.wait(10)
    assert haus.log[-1] == shades.sun_position({**SHADE_DEFAULTS, **RULE}, 152, 75) > 48
    await haus.set(PC, "200")
    await haus.wait(40)
    assert haus.log[-1] == 45                              # das Geraet geht vor
    await haus.set(PC, "1")
    await haus.wait(140)
    haus.weather("sunny", 20)                              # zwischen den Grenzen: bleibt
    await haus.wait(10)
    n = len(haus.log)
    haus.weather("sunny", 18)
    await haus.wait(10)
    assert haus.log[n:] == [100]


async def test_bad_weather_needs_ten_minutes(haus):
    await haus.rule(sun=True)
    haus.weather("sunny", 25)
    await haus.wait(10)
    haus.weather("rainy", 25)
    await haus.wait(500)
    assert haus.log == [44]
    await haus.wait(200)
    assert haus.log == [44, 100]


async def test_storm(haus):
    """Sturm schliesst, aber nie bei offenem Fenster."""
    await haus.rule()
    await haus.set(FENSTER, "on")
    await haus.wait(10)
    haus.weather(wind=70)
    await haus.wait(30)
    assert haus.log == []
    await haus.set(FENSTER, "off")
    await haus.wait(10)
    assert haus.log == [0]
    haus.weather(wind=50)                                  # noch keine Entwarnung
    await haus.wait(30)
    assert haus.log == [0]
    haus.weather(wind=40)
    await haus.wait(30)
    assert haus.log == [0, 100]


async def test_night_switch_and_retry(haus):
    """Schlafmodus schliesst am Tag. Faehrt der Rollladen nicht los, wird es wiederholt."""
    await haus.set("input_boolean.schlaf", "off")
    await haus.rule(night="input_boolean.schlaf")
    haus.stuck = True
    await haus.set("input_boolean.schlaf", "on")
    await haus.wait(100)
    assert haus.log == [0, 0]
    haus.stuck = False
    await haus.wait(100)
    assert haus.log == [0, 0, 0] and haus.now() == 0


async def test_unavailable_catches_up(haus):
    """Nicht erreichbar zur Schliesszeit: wird nachgeholt."""
    await haus.rule()
    haus.hass.states.async_set(COVER, "unavailable")
    haus.freezer.move_to("2026-06-15 16:00:10+00:00")
    await haus.wait(60)
    assert haus.log == []
    haus.pos(100)
    await haus.wait(30)
    assert haus.log == [0]


async def test_only_when_sun_shines(haus):
    await haus.rule(use_sun=True)
    haus.sun(azimuth=300)
    await haus.set(PC, "200")
    await haus.wait(60)
    assert haus.log == []
    haus.sun()
    haus.weather("sunny", 5)                               # auch bei Kaelte, es geht um Blendung
    await haus.wait(10)
    assert haus.log == [45]


async def test_scene_and_light_restore(haus):
    """Geraet an: Szene. Geraet aus: Licht wie vorher, ausser es ist inzwischen alles aus."""
    from homeassistant.helpers import area_registry as ar, entity_registry as er
    hass, calls = haus.hass, []
    hass.states.async_remove(COVER)                        # sonst bekaeme der Eintrag einen anderen Namen
    room = ar.async_get(hass).async_create("Buero").id
    reg = er.async_get(hass)
    for domain, name in (("cover", "buro"), ("light", "tisch")):
        e = reg.async_get_or_create(domain, "test", name, suggested_object_id=name)
        reg.async_update_entity(e.entity_id, area_id=room)
    haus.pos(100)

    async def create(call):
        calls.append(("create", tuple(call.data["snapshot_entities"])))
        hass.states.async_set(f"scene.{call.data['scene_id']}", "scening")

    async def turn_on(call):
        calls.append(("on", call.data["entity_id"]))

    hass.services.async_register("scene", "create", create)
    hass.services.async_register("scene", "turn_on", turn_on)
    await haus.set("light.tisch", "on")
    await haus.rule(scene="scene.amber")
    await haus.set(PC, "200")
    await haus.wait(40)
    assert calls == [("create", ("light.tisch",)), ("on", "scene.amber")]
    await haus.set(PC, "1")
    await haus.wait(140)
    assert calls[2:] == [("on", "scene.home_panel_buro")]
    calls.clear()
    await haus.set(PC, "200")
    await haus.wait(40)
    await haus.set("light.tisch", "off")
    await haus.set(PC, "1")
    await haus.wait(140)
    assert len(calls) == 2


async def test_reload_keeps_state_and_websocket(haus, hass_ws_client):
    """Nach dem Neuladen gilt der alte Stand. Speichern und Fortsetzen ueber die Oberflaeche."""
    hass = haus.hass
    await haus.rule()
    await haus.set(PC, "200")
    await haus.wait(60)
    assert await hass.config_entries.async_reload(haus.entry.entry_id)
    await haus.wait(60)
    assert haus.log == [45] and haus.state()["reason"] == "nutzung"
    ws = await hass_ws_client(hass)
    await ws.send_json({"id": 1, "type": "home_panel/shade/resume", "cover": COVER})
    assert (await ws.receive_json())["success"]
    await ws.send_json({"id": 2, "type": "home_panel/shade/resume", "cover": "cover.fremd"})
    assert not (await ws.receive_json())["success"]
    for nr, (rule, ok) in enumerate((({"on": True, "open": "08:00"}, True), ({"open": "8 Uhr"}, False), ({"use_pos": 101}, False), ({**SHADE_DEFAULTS}, True)), 3):
        await ws.send_json({"id": nr, "type": "home_panel/config/save", "config": {"shades": {COVER: rule}}})
        assert (await ws.receive_json())["success"] is ok, rule


def test_night_times():
    """Zeiten ohne Angabe, ueber Mitternacht und mit umgekehrter Reihenfolge."""
    t = shades.parse_time
    rule = lambda o, c: {"open": o, "close": c}  # noqa: E731
    assert shades.is_night(rule("08:00", "18:00"), t("07:59")) and not shades.is_night(rule("08:00", "18:00"), t("08:00"))
    assert shades.is_night(rule("08:00", "00:30"), t("01:00")) and not shades.is_night(rule("08:00", "00:30"), t("23:00"))
    assert not shades.is_night(rule("", "18:00"), t("20:00"))


async def test_enabled_while_moving(haus):
    """Regel eingeschaltet, waehrend der Rollladen noch faehrt: zaehlt nicht als Handbedienung."""
    haus.pos(80, "opening")
    await haus.rule()
    await haus.wait(5)
    haus.pos(100)
    await haus.wait(30)
    assert haus.state()["held"] is None
    await haus.set(PC, "200")
    await haus.wait(50)
    assert haus.now() == 45
