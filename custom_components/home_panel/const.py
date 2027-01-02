"""Feste Werte der Integration Easy-Home-Panel."""

DOMAIN = "home_panel"

# Muss zur Version in manifest.json passen. Die Version haengt an der Adresse der
# JavaScript-Datei, damit Tablet und iPhone nach einem Update nicht die alte Datei
# aus dem Zwischenspeicher verwenden.
VERSION = "0.63.0"

URL_STATIC = "/home_panel_static"      # Adresse, unter der die Oberflaeche liegt
WEBCOMPONENT = "home-panel-start"      # Name des Elements in start.js

# Die zwei Ansichten: Adresse, Titel, Symbol, Layout
# "auto"  = Tablet-Layout, auf schmalen Bildschirmen automatisch Handy-Layout
# "mobil" = immer Handy-Layout
PANELS = (
    ("home-panel", "Easy-Home-Panel", "mdi:floor-plan", "auto"),
    ("home-panel-mobil", "Easy-Home-Panel mobil", "mdi:cellphone", "mobil"),
)

STORAGE_KEY = f"{DOMAIN}.config"      # Datei in .storage (Teil jedes HA-Backups)
STORAGE_KEY_PREVIOUS = f"{DOMAIN}.vorher"   # Stand vor dem letzten Import oder Zuruecksetzen
STORAGE_KEY_OLD = f"{DOMAIN}.config_0_11_0"  # Sicherung vor der Umstellung auf 0.11.1
STORAGE_VERSION = 1
SIGNAL_CONFIG = f"{DOMAIN}_config_updated"

# Stand der gespeicherten Auswahl-Listen. Kommt ein neuer Baustein dazu, wird er einmalig
# ergaenzt (siehe __init__.py), damit er auch bei eigener Auswahl erscheint.
LEVEL = 6                             # 1 = Kamera, 2 = Medien und eigene Werte fuer das iPhone, 3 = Angaben auf Namensschildern, 4 = Solaranlage im Raum, 5 = Einrichtungs-Assistent, 6 = Karte Rauchmelder abwaehlbar

# Das iPhone-Dashboard hat hierfuer eigene Werte (Einstellung "phone"). Was dort fehlt, steht auf
# der Vorgabe und nicht auf dem Wert von Tablet und PC. So aendert sich das eine nie mit dem anderen.
PHONE_KEYS = frozenset({
    "start", "start_floor", "floor_view", "tile_show", "detail_show", "cards", "machines", "badges",
    "energy", "media", "head_solar", "head_grid", "head_batt", "sign_text", "sign_show", "sign_icons", "sign_count", "presence", "house_order",
})

# Was die rechte Spalte einer Etage zeigen kann (Einstellung "floor_side"), Namen in frontend/settings.js
SIDE_KINDS = ["cover", "light", "climate", "switch", "media_player", "binary_sensor", "motion", "lock", "camera", "solar"]

# Diese Felder darf ein Geraet (Tablet, iPhone, PC) mit eigenen Werten ueberschreiben. Die
# Gruppen dazu stehen in frontend/geraete.js. Grundriss, Raumbilder, Reinigung,
# Abwesenheiten und die Art der Kontakte gelten immer fuer alle, weil sie das Zuhause
# beschreiben und nicht die Anzeige.
DEVICE_KEYS = frozenset({
    "title", "weather", "idle_minutes", "start", "start_floor", "theme", "accent", "tone",
    "saver_minutes", "saver_color", "saver_show", "tile_show", "detail_show", "cards",
    "columns", "columns_phone", "floor_view", "machines", "badges", "side_picture", "floor_side", "energy", "media", "head_solar", "head_grid", "head_batt", "sign_text", "sign_show", "sign_icons", "sign_count", "presence",
    "house_order", "area_order", "hidden_areas", "hidden_entities", "shown_entities",
    "hidden_kinds",
    "locked_entities", "quiet_entities", "rooms", "sensors",
    "calendars", "todo_lists", "cam_refresh", "cam_battery",
})

# Teile einer Sicherung, einzeln exportierbar und wiederherstellbar. Jede Einstellung aus
# DEFAULT_CONFIG gehoert zu genau einem Teil (ein Test prueft das). Die Namen dazu stehen in
# frontend/sicherung.js. Dazu kommt "geraete_eigen": die eigenen Werte einzelner Geraete.
PARTS = {
    "raeume": ["looks", "plan", "house_rooms", "house_floors", "signs", "floor_all",
               "wall_color", "op_std", "wall_room", "wall_house", "wall_fit"],
    "anzeige": ["setup", "title", "theme", "accent", "tone", "weather", "idle_minutes", "start", "start_floor",
                "saver_minutes", "saver_color", "saver_show"],
    "geraete": ["area_order", "hidden_areas", "hidden_kinds", "hidden_entities", "shown_entities", "locked_entities", "quiet_entities",
                "rooms", "sensors", "guests", "openings", "inner_doors", "hidden_persons", "absences",
                "cam_refresh", "cam_battery", "players"],
    "uebersicht": ["tile_show", "detail_show", "cards", "columns", "columns_phone", "floor_view", "machines", "badges",
                   "side_picture", "floor_side", "media", "sign_text", "sign_show", "sign_icons", "sign_count", "presence", "house_order", "phone", "calendars", "todo_lists"],
    "energie": ["energy", "energy_price", "head_solar", "head_grid", "head_batt", "battery", "surplus"],
    "rauch": ["smoke"],
    "beschattung": ["shades"],
    "licht": ["light_rules", "light_times", "away"],
    "reinigung": ["clean_plans", "clean_motion", "clean_motion_min", "clean_motion_before", "quick_fan",
                  "quick_passes", "clean_scripts"],
    "wandpanel": ["tablet"],
}
OWN_PART = "geraete_eigen"

# Startwerte. Es werden nur Abweichungen von Home Assistant gespeichert:
# Raeume, Etagen und Geraete selbst kommen immer live aus HA.
DEFAULT_CONFIG = {
    "setup": False,                   # Einrichtungs-Assistent erledigt; False = startet beim Oeffnen von selbst
    "title": "Zuhause",
    "theme": "auto",                  # auto (Sonnenstand) | hell | dunkel
    "accent": "#0f7a5e",              # Akzentfarbe des Panels, siehe frontend/farben.js
    "tone": "leinen",                 # Hintergrund: leinen | nebel | neutral | getoent
    "weather": "",                    # leer = erste Wetter-Entitaet
    "idle_minutes": 2,                # Tablet: Rueckkehr zur Uebersicht, 0 = aus
    "area_order": [],                 # Reihenfolge der Raeume (area_id)
    "hidden_areas": [],               # ausgeblendete Raeume (area_id)
    "hidden_kinds": [],               # ausgeblendete Geraetearten, z. B. "scene"
    "shown_entities": [],             # Geraete, die das Panel sonst von allein ausblendet (entity_id)
    "hidden_entities": [],            # ausgeblendete Geraete (entity_id)
    "locked_entities": [],            # nur Anzeige, nicht schaltbar (entity_id)
    "calendars": [],                  # Kalender fuer Termine (calendar.*)
    "todo_lists": [],                 # Listen, z. B. Einkaufsliste (todo.*)
    "saver_minutes": 5,               # Bildschirmschoner nach x Minuten, 0 = aus
    "saver_color": "#16302b",         # Hintergrundfarbe, Schriftfarbe passt sich an
    "saver_show": ["clock", "date", "weather", "events", "todo"],
    # Was auf Kacheln, in der Raumansicht und als Statuskarte erscheint. Bei detail_show
    # und cards zaehlt auch die Reihenfolge. Die Namen stehen in frontend/settings.js.
    "tile_show": ["picture", "temp", "motion", "lights", "covers", "openings", "climate",
                  "media", "sensors", "b_light", "b_clean"],
    "detail_show": ["picture", "solar", "camera", "light", "clean", "cover", "climate", "motion",
                    "binary_sensor", "sensor", "scene", "media_player", "lock", "vacuum",
                    "switch"],
    "cards": ["light", "cover", "climate", "motion", "binary_sensor", "media_player", "camera",
              "vacuum", "events",
              "todo", "smoke"],
    "rooms": {},                      # eigene Auswahl je Raum: {area_id: {"tile": [...]}}
    "sensors": {},                    # zusaetzliche Werte: {entity_id: "raum" | "kachel"}
    "quiet_entities": [],             # nur in der Raumansicht (z. B. Zimmertueren)
    "openings": {},                   # Art eines Kontakts, falls falsch erkannt:
                                      # {entity_id: "fenster" | "aussentuer" | "zimmertuer"}
    "inner_doors": False,             # Zimmertueren auch als "offen" melden
    "hidden_persons": [],             # im Panel ausgeblendete Personen
    "absences": [],                   # geplante Abwesenheiten (nur Anzeige)
    "looks": {},                      # Einrichtung je Raum: Groesse, Form, Boden, Waende,
                                      # Fenster, Tueren und Moebel
    "plan": {},                       # Lage der Raeume im Grundriss: {area_id: [x, y]}
    "columns": 0,                     # Raeume pro Zeile (Tablet), 0 = automatisch
    "columns_phone": 2,               # Raeume pro Zeile (iPhone)
    "floor_view": "plan",             # Etage auf Tablet und PC: plan = Grundriss, kacheln = Raumkacheln
    "start": "raeume",                # Startbildschirm: raeume | haus
    "start_floor": "",                # Etage beim Start, leer = erste
    "house_rooms": {},                # Raum -> Etage in der Hausansicht, "__dach" oder "-"
    "signs": {},                      # Namensschilder im Haus, von Hand gesetzt: {area_id: [x, y]}
    "sign_text": "wert",              # Namensschilder: wert (Name und Angaben) | name | keine (Haus ganz ohne Beschriftung)
    # Angaben unter dem Namen, die oberste zutreffende zuerst. Rauchalarm steht immer dort.
    "sign_show": ["robot", "openings", "temp", "value"],
    "sign_icons": ["light", "motion"],  # Symbole im Schild: light | motion | media
    "sign_count": 1,                  # so viele Angaben stehen hoechstens zugleich (1 bis 3)
    "presence": "schild",             # Anwesenheit im Haus: schild (Symbol im Namensschild) | figur (steht im Raum)
    "guests": {},                     # Geraete zusaetzlich in anderen Raeumen: {area_id: [entity_id]}
    "floor_all": "",                  # Boden fuer alle Raeume ohne eigenen, leer = je nach Raumart
    "wall_color": "",                 # Wandfarbe fuer alle Raeume ohne eigene, leer = je nach Raumart
    "op_std": {},                     # Standardmasse je Art von Fenster und Tuer (Meter)
    "shades": {},                     # Automationen: Regel je Rollladen, siehe SHADE_DEFAULTS
    "light_rules": {},                # Automationen: Licht bei Bewegung je Raum, siehe LIGHT_DEFAULTS
    "light_times": {},                # Helligkeit und Lichtfarbe je Tageszeit, siehe LIGHT_TIMES
    "away": {},                       # Automationen: Anwesenheit im Urlaub simulieren, siehe AWAY_DEFAULTS
    "clean_plans": {},                # Automationen: Reinigungsplaene, siehe PLAN_DEFAULTS
    "machines": True,                 # Haushaltsgeraete mit Restzeit anzeigen
    "badges": True,                   # Restzeit als Schild im Raumbild
    "media": True,                    # Ansicht "Medien" neben den Etagen
    "players": {},                    # Lautsprecher und Fernseher: {entity_id: "an" | "aktiv" | "aus"}, sonst automatisch
    "phone": {},                      # eigene Werte des iPhone-Dashboards, siehe PHONE_KEYS
    "house_order": [],                # Etagen in der Haus-Ansicht, von oben nach unten, "__dach" = Dach, leer = alle
    "energy": True,                   # Ansicht "Energie" (Quellen aus dem Energie-Dashboard)
    "energy_price": 0,                # eigener Fixpreis in Euro je kWh, 0 = aus dem Energie-Dashboard
    "smoke": {},                      # Rauchmelder, siehe SMOKE_DEFAULTS
    "battery": {},                    # Akku nach Prognose, siehe BATTERY_DEFAULTS
    "surplus": {},                    # Hinweis bei PV-Ueberschuss, siehe SURPLUS_DEFAULTS
    "tablet": {},                     # Wandpanel mit Bewegungsmelder, siehe TABLET_DEFAULTS
    "head_solar": True,               # aktuelle Solarleistung im Kopf neben dem Wetter
    "head_grid": False,               # dazu die Leistung am Netzanschluss
    "head_batt": False,               # dazu Leistung und Ladestand des Speichers
    "side_picture": False,            # Raumbild in der Bedienung neben den Kacheln (Tablet, PC)
    # Rechte Spalte je Etage: {floor_id: ["cover", "light"]} = nur Geraete dieser Etage, [] = Statuskarten
    # des Hauses. Ohne Eintrag: im Freien (Ebene 0 oder tiefer) Beschattung und Licht, sonst Statuskarten.
    "floor_side": {},
    "wall_room": 2.0,                 # Wandhoehe in Metern: Raumbilder
    "wall_house": 1.4,                # Wandhoehe in Metern: Haus und Grundriss
    "wall_fit": True,                 # Waende kleiner Raeume im Bild etwas niedriger
    "house_floors": [],               # Etagen im Haus, leer = alle ausser Aussenbereich
    "cam_refresh": 10,                # Kameras: neues Bild alle x Sekunden, 0 = auf Antippen
    "cam_battery": False,             # auch Akku-Kameras automatisch laden
    "clean_motion": "raum",           # Bewegung bei Reinigung ignorieren: aus | raum | etage
    "clean_motion_min": 2,            # Nachlauf in Minuten
    "clean_motion_before": True,      # wer vor dem Roboter da war, zaehlt weiter
    "quick_fan": "max_plus",          # Saugstufe fuer "Schnellreinigung", leer = unveraendert
    "quick_passes": 1,                # Durchgaenge fuer "Schnellreinigung"
    "clean_scripts": {},              # je Roboter ein eigenes Skript: laeuft es, startet
                                      # das Panel nichts ({"vacuum.x": "script.y"})
}

# Vorgaben einer Rollladen-Regel (shades.py). Gespeichert werden nur Abweichungen.
SHADE_DEFAULTS = {
    "on": False,                      # Regel eingeschaltet
    "open": "08:00",                  # morgens oeffnen, leer = nie
    "close": "18:00",                 # abends schliessen, leer = nie
    "night": "",                      # Schalter, der ebenfalls "Nacht" bedeutet (z. B. Schlafmodus)
    "window": "",                     # Fensterkontakt
    "vent": 30,                       # Stellung bei offenem Fenster in der Nacht (%)
    "back": True,                     # nach dem Schliessen des Fensters zurueckfahren
    "sun": False,                     # Sonnenschutz
    "azimuth": 180,                   # Fensterrichtung in Grad (Sued = 180)
    "angle": 60,                      # so weit seitlich darf die Sonne stehen (Grad)
    "elevation": 15,                  # Mindesthoehe der Sonne (Grad)
    "temp_on": 21,                    # ab dieser Aussentemperatur (Grad Celsius)
    "temp_off": 19,                   # Ende bei dieser Temperatur
    "sun_pos": 44,                    # tiefste Stellung beim Sonnenschutz (%)
    "storm": 0,                       # Sturm ab km/h, 0 = aus
    "presence": [],                   # Melder: jemand ist im Raum
    "devices": [],                    # Geraete: [{"e": Leistungssensor, "on": W, "off": W}]
    "use_pos": 45,                    # Stellung, solange der Raum genutzt wird (%)
    "use_after": 5,                   # Nachlauf in Minuten
    "use_day": True,                  # nur bei Tag
    "use_sun": False,                 # nur wenn die Sonne auf das Fenster scheint
    "scene": "",                      # Lichtszene, solange ein Geraet laeuft
}

# Vorgaben einer Lichtregel (lights.py). Gespeichert werden nur Abweichungen.
LIGHT_DEFAULTS = {
    "on": False,                      # Regel eingeschaltet
    "motion": [],                     # Melder, auch aus anderen Raeumen
    "doors": [],                      # Tuerkontakte, die ebenfalls einschalten
    "lights": [],                     # Lampen
    "buttons": [],                    # Taster aus anderen Raeumen, die die Regel uebersteuern
    "no_buttons": [],                 # Taster des Raums, die sie nicht uebersteuern
    "night_lights": [],               # nachts nur diese Lampen, leer = dieselben wie sonst
    "cond": "sun",                    # wann: always | sun (Sonnenstand) | lux (Helligkeitssensor)
    "sun": 5,                         # Sonne tiefer als x Grad
    "lux_e": "",                      # Helligkeitssensor
    "lux": 20,                        # dunkler als x Lux
    "after": 60,                      # Sekunden ohne Bewegung bis zum Ausschalten
    "adapt": True,                    # Helligkeit und Lichtfarbe nach Tageszeit, sonst wie zuletzt
    "devices": [],                    # nicht einschalten, solange ein Geraet laeuft: [{"e", "on": W}]
    "block": "",                      # nicht einschalten, solange dieser Schalter an ist
}

# Licht je Tageszeit, gilt fuer alle Lichtregeln: Beginn, Helligkeit in %, Lichtfarbe in Kelvin
LIGHT_TIMES = {
    "day": "07:00", "day_bri": 90, "day_ct": 5500,
    "eve": "19:00", "eve_bri": 60, "eve_ct": 4000,
    "night": "23:00", "night_bri": 30, "night_ct": 2000,
}

# Vorgaben der Anwesenheits-Simulation (away.py). Gespeichert werden nur Abweichungen.
AWAY_DEFAULTS = {
    "on": False,                      # eingeschaltet
    "lights": [],                     # Lampen, die abwechselnd brennen
    "start": "",                      # Beginn, leer = Sonnenuntergang
    "end": "23:00",                   # Ende, auch nach Mitternacht
    "count": 2,                       # so viele Lampen brennen hoechstens gleichzeitig
    "min": 20,                        # kuerzeste Brenndauer (Minuten)
    "max": 75,                        # laengste Brenndauer
    "home": True,                     # ruht, solange jemand zu Hause ist
    "until": "",                      # letzter Tag (JJJJ-MM-TT), leer = unbegrenzt
}

# Vorgaben fuer Rauchmelder (smoke.py). Der Alarm im Panel kommt immer.
SMOKE_DEFAULTS = {
    "phones": [],                     # Dienste wie mobile_app_iphone: kritische Meldung
    "sirens": False,                  # die uebrigen Rauchmelder mitheulen lassen
    "lights": False,                  # alle Lampen mit Raum hell einschalten
    "covers": [],                     # diese Rolllaeden oeffnen
    "service": True,                  # schwache Batterie und nicht erreichbare Melder melden
    "voice": False,                   # gesprochene Durchsage (voice.py)
    "speakers": [],                   # auf diesen Lautsprechern (media_player.*)
    "volume": 70,                     # Lautstaerke der Durchsage in %
    "engine": "",                     # Sprachausgabe (tts.*), leer = automatisch
    "scope": ["voice"],               # was ein Probealarm mitprueft: voice, lights, covers
}

# Vorgaben fuer den Akku nach Prognose (battery.py). Gespeichert werden nur Abweichungen.
BATTERY_DEFAULTS = {
    "mode": "off",                    # off | watch (nur anzeigen, nichts schalten) | on
    "style": "fix",                   # bei wenig Sonne: fix (feste Leistung) | dyn (nach Speicher und Prognose)
    "min": 25,                        # dyn: Mindestladestand in %, darunter nur noch "least"
    "least": 50,                      # dyn: kleinste Abgabeleistung in Watt
    "limit": 100,                     # fix: gedrosselte Abgabeleistung in Watt
    "low": 60,                        # fix: bis zu diesem Ladestand (%) wird gedrosselt
    "high": 80,                       # fix: ab hier volle Leistung, bis low wieder erreicht ist
    "days": 30,                       # Durchschnittsverbrauch aus so vielen Tagen
    "use": 0,                         # eigener Tagesverbrauch in kWh, 0 = Durchschnitt aus der Statistik
}

# Vorgaben fuer den Hinweis bei PV-Ueberschuss (surplus.py). Gespeichert werden nur Abweichungen.
SURPLUS_DEFAULTS = {
    "on": False,                      # Hinweis eingeschaltet
    "soc": 90,                        # Speicher mindestens so voll (%)
    "power": 500,                     # Solarprognose der laufenden Stunde mindestens (W)
    "share": 50,                      # Restprognose heute mindestens so viel vom Tagesverbrauch (%)
    "devices": [],                    # Grossverbraucher: Leistungssensoren aus dem Energie-Dashboard
    "phones": [],                     # Dienste wie mobile_app_iphone: einmal am Tag melden
}

# Vorgaben fuer das Wandpanel (tablet.py, tablet.js)
TABLET_DEFAULTS = {
    "on": False,                      # Funktion eingeschaltet
    "sensors": [],                    # Bewegungsmelder des Tablets
    "screen": "",                     # Schalter "Bildschirm" von Fully Kiosk
    "client": "",                     # Kennung des Browsers auf dem Tablet, leer = am Modell erkennen
    "power": True,                    # Bildschirm ein- und ausschalten
    "wake": True,                     # Bildschirmschoner beenden
    "saver": 0,                       # Bildschirmschoner nach x Minuten, 0 = wie eingestellt
    "off": 0,                         # Bildschirm aus nach x Minuten, 0 = nie
    "night": "gleich",                # gleich | dunkel (gedimmt) | aus (nicht wecken)
    "from": "22:30",
    "to": "06:00",
    "bright": 20,                     # Helligkeit tagsueber (%), nur bei night = dunkel
    "dim": 5,                         # Helligkeit nachts (%)
    "smoke": True,                    # bei Rauchalarm immer ein
}

# Vorgaben eines Reinigungsplans (plan.py)
PLAN_DEFAULTS = {
    "on": False,                      # Plan eingeschaltet
    "vacuum": "",                     # Roboter
    "areas": [],                      # Raeume (area_id)
    "days": [0, 1, 2, 3, 4, 5, 6],    # Wochentage, 0 = Montag
    "time": "09:00",
    "mode": "vacuum",                 # vacuum | vac_and_mop | mop ...
    "fan": "",                        # Saugstufe, leer = nicht aendern
    "water": "",                      # Wisch-Intensitaet, leer = nicht aendern
    "route": "",                      # Wisch-Modus, leer = nicht aendern
    "passes": 1,
    "away": [],                       # nur starten, wenn diese Personen weg sind
}
