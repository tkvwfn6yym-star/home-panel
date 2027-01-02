// Prueft alle Moebel und Raumvorlagen: Teile vollstaendig, Farben vorhanden, in jeder Ansicht zeichenbar
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as R from "../custom_components/home_panel/frontend/raum.js";
const css = readFileSync(new URL("../custom_components/home_panel/frontend/home-panel.js", import.meta.url), "utf8");

test("Moebel haben gueltige Teile und Farben", () => {
  const items = Object.keys(R.ITEMS); assert.ok(items.length > 50);
  for (const t of items) {
    const svg = R.itemPreview(t); assert.ok(svg.includes("<svg") && !/NaN|undefined/.test(svg), t);
    for (const [, c] of svg.matchAll(/--f-([a-z]+)-1/g)) assert.equal(css.split(`--f-${c}-1:`).length > 1, true, t + " " + c);
  }
  for (const t of Object.values(R.ITEM_GROUPS).flat()) assert.ok(R.ITEMS[t], t);
});
test("Boeden gibt es hell und dunkel", () => { for (const f of Object.keys(R.FLOORS)) assert.ok(css.split(`--fl-${f}:`).length > (["eiche", "sand"].includes(f) ? 2 : 1), f); });
test("Vorlagen nutzen bekannte Moebel und passen in ihren Raum", () => {
  for (const [k, [name, items, size]] of Object.entries(R.TEMPLATES)) for (const i of items) {
    assert.ok(name && R.ITEMS[i.t], k); const l = size || { w: 10, d: 10 }, [w, d] = R.sizeOf(i);
    assert.ok(i.x + w <= l.w + .6 && i.y + d <= l.d + .6, `${k} ${i.t}`);
  }
});
// In 0.31.0 hat das Solardiagramm mit ".sub{...}" die Textzeile der Raumkacheln veraendert (Linie und Leerraum)
test("Andere Dateien aendern keine Klassen der Raumkachel", () => {
  for (const f of ["solar", "tablet", "rauch", "akku", "detail", "verbrauch", "energie", "wetter", "kamera", "person", "regeln", "automationen", "editor", "settings", "geraete"]) {
    const text = readFileSync(new URL(`../custom_components/home_panel/frontend/${f}.js`, import.meta.url), "utf8");
    assert.ok(!/(^|[}`\n,])\s*\.(tile|sub|cap|open|temp|btns|lamp|vals)\s*[{,]/.test(text), f);
  }
});

test("Lamellenwand an einer vorderen Wand laesst den Blick frei", () => {
  // Vorn (r = 2) fehlen die Lamellen, hinten (r = 0) sind sie da; Fernseher und beide LED-Streifen bleiben
  const make = R.ITEMS.tvpanel[4], back = make(4.4, { r: 2 }), front = make(4.4, { r: 0 }), of = (l, c) => l.filter((b) => b[6] === c).length;
  assert.ok(front.length > back.length + 5);
  for (const l of [front, back]) { assert.equal(of(l, "!"), 2); assert.equal(of(l, "%"), 1); }
  assert.ok(R.LAMPED.includes("tvpanel") && R.LAMPED.includes("cabinbed"));
});

test("Flachdach: acht Module, alles liegt auf dem Dach, Zahl der Module folgt der Laenge", async () => {
  const { TEMPLATES, pvCount, pvLength, sizeOf, templateLook, FLOORS } = await import("../custom_components/home_panel/frontend/raum.js");
  const [, items, big] = TEMPLATES.roof2, pv = items.filter((i) => i.t === "pvrow");
  assert.deepEqual(pv.map(pvCount), [2, 6]); for (let n = 1; n < 9; n++) assert.equal(pvCount({ l: pvLength(n) }), n);
  for (const i of items) { const [w, h] = sizeOf(i); assert.ok(i.x >= 0 && i.y >= 0 && i.x + w <= big.w && i.y + h <= big.d, i.t); }
  assert.equal(templateLook("roof2").rail, 3); assert.ok(FLOORS[big.floor]);
});

test("Angehobener Raum: liegt ueber dem Nachbarn, Hauswand und Ueberlappung stimmen", () => {
  const info = { contacts: [], wallHouse: 1.4 }, look = (x) => ({ w: 10, d: 10, floor: "gruendach", wall: "keine", items: [], ...x }), esc = String;
  const pic = (x) => R.floorPicture([{ id: "b", name: "Balkon", look: look({ rail: 2, floor: "deck" }), info }, { id: "d", name: "Dach", look: look({ rail: 3, ...x }), info }], { b: { x: 0, y: 5, w: 10, d: 10 }, d: { x: 0, y: 0, w: 10, d: 10 } }, { edit: true }, esc).svg;
  const flat = pic({}), high = pic({ lift: 3 }); assert.ok(!/NaN|undefined/.test(flat + high));
  assert.ok(flat.includes("picked bad") && !high.includes("picked bad"));                 // auf gleicher Hoehe ueberlappen sie, sonst nicht
  assert.ok(Number(high.match(/viewBox="\S+ (\S+)/)[1]) < Number(flat.match(/viewBox="\S+ (\S+)/)[1]));      // oben ist Platz fuer das Dach
  assert.equal(R.baseOf(look({ lift: 3, rail: 3 })), true); assert.equal(R.baseOf(look({ lift: 3, rail: 2 })), false); assert.equal(R.baseOf(look({ lift: 3, rail: 3, base: 0 })), false); assert.equal(R.baseOf(look({})), false);
});

test("Raumart wird in allen Sprachen am Namen erkannt", () => {
  const want = { bed: ["Schlafzimmer", "Bedroom", "Chambre parents", "Slaapkamer", "Dormitorio", "Camera da letto"], kids: ["Kinderzimmer", "Chambre d’enfant", "Kinderkamer", "Habitación infantil", "Cameretta"],
    sofa: ["Wohnzimmer", "Salon", "Woonkamer", "Salón", "Soggiorno"], kitchen: ["Küche", "Cuisine", "Keuken", "Cocina", "Cucina"], table: ["Esszimmer", "Essplatz", "Salle à manger", "Eetkamer", "Comedor", "Sala da pranzo"],
    bath: ["Badezimmer", "Salle de bains", "Badkamer", "Cuarto de baño", "Bagno"], hall: ["Flur", "Couloir", "Gang", "Hal", "Pasillo", "Corridoio"], door: ["Eingang", "Entrée", "Entrada", "Ingresso"],
    desk: ["Büro", "Bureau", "Kantoor", "Despacho", "Ufficio"], terrace: ["Balkon", "Balcon", "Terraza", "Giardino", "Tuin"], shelf: ["Abstellraum", "Buanderie", "Bijkeuken", "Trastero", "Ripostiglio"], wc: ["Gäste WC", "Toilettes", "Aseo"], rack: ["Netzwerkschrank", "NAS"] };
  for (const [kind, names] of Object.entries(want)) for (const name of names) assert.equal(R.roomKind({ name }), kind, name);
  assert.equal(R.roomKind({ name: "Gimnasio" }), null); assert.equal(R.roomKind({ name: "Xyz", icon: "mdi:nas" }), "rack");
});

test("Zweite Farbe und freie Farben wirken auf das Bild", async () => {
  const { SECOND, PACK, PACK_LAMPS } = await import("../custom_components/home_panel/frontend/paket.js");
  const room = (it) => R.roomPicture("x" + JSON.stringify(it), { ...R.lookOf({ name: "Probe" }, {}), w: 20, d: 20, items: [{ x: 2, y: 2, r: 0, ...it }], ops: [], rad: 1 }, {}, {});
  for (const t of Object.keys(SECOND)) {
    assert.ok(R.ITEMS[t] && R.secondOf(t).name && R.COLORS[R.secondOf(t).std], t);
    const [a, b] = [room({ t }), room({ t, c2: "#12ab34" })];
    assert.ok(!a.includes("rgb(18,171,52)") && b.includes("rgb(18,171,52)"), t);      // jede Angabe muss zu sehen sein
  }
  for (const t of [...Object.keys(PACK), ...Object.keys(PACK_LAMPS)]) for (const more of [{ r: 1 }, { l: 12 }, { iw: 1, ih: 1.5 }, { c: "navy" }]) assert.ok(!/NaN|undefined/.test(room({ t, ...more })), t);
  assert.ok(room({ t: "counter", c: "#12ab34" }).includes("rgb(18,171,52)") && !room({ t: "counter", c: "rot;}" }).includes("rot;"));
  R.setDark(true); assert.ok(!room({ t: "counter", c: "#12ab35" }).includes("rgb(18,171,53)")); R.setDark(false);
});
test("Modell der Leuchte bestimmt ihre Form", () => {
  for (const [n, m, t] of [["Ecke", "Hue play", "lbar"], ["Regal", "Hue lightstrip plus", "strip"], ["Leselampe", "Hue Signe floor", "stick"], ["Stehlampe", "Hue filament bulb", "lamp"], ["Nische", "Hue filament bulb", "filament"], ["Decke", "", "ceil"], ["X", undefined, "lamp"]]) assert.equal(R.guessLight(n, "", m), t, n);
});
test("Stehende Leuchten: eigene Hoehe geht vor, sonst zaehlt das Moebel darunter", () => {
  const bench = { t: "tvbench", x: 0, y: 2, r: 0 }, bar = { t: "lbar", x: .4, y: 3, r: 0 }, room = (...items) => R.roomPicture("h" + JSON.stringify(items), { ...R.lookOf({ name: "Probe" }, {}), w: 20, d: 20, items, ops: [], rad: 1 }, {}, {});
  assert.equal(R.standHeight(bar, [bench, bar]), .4); assert.equal(R.standHeight({ ...bar, y: 15 }, [bench]), 0); assert.equal(R.standHeight({ ...bar, iz: 1.2 }, [bench]), 1.2);
  const all = [room(bench, bar), ...[0, .8, 1.5].map((iz) => room(bench, { ...bar, iz }))]; assert.equal(new Set(all).size, 4);      // jede Hoehe ergibt ein anderes Bild
  for (const t of R.LIGHTS) { assert.ok(R.canLift(t) !== R.hangs(t), t); if (R.canLift(t)) assert.notEqual(room({ t, x: 5, y: 5, r: 0 }), room({ t, x: 5, y: 5, r: 0, iz: 1 }), t); }
});
test("WC-Moebel bleiben auch bei abgesenkten Waenden unter der Wandkrone", () => {
  // Kleiner Raum: Waende werden abgesenkt. Oberster Punkt des Bildes darf durch das Moebel nicht hoeher werden
  const top = (items) => { const s = R.roomPicture("t" + JSON.stringify(items), { ...R.lookOf({ name: "Probe" }, {}), w: 8.6667, d: 3.6667, items, ops: [], rad: 1 }, {}, {}); return Math.min(...[...s.matchAll(/points="([^"]+)"/g)].flatMap((m) => m[1].split(" ").map((p) => Number(p.split(",")[1])))); };
  const empty = top([]); for (const [t, r] of [["tiles", 0], ["tiles", 1], ["prewall", 0], ["handbasin", 1], ["mirror", 0], ["mirror", 1], ["handtowel", 1]]) assert.ok(top([{ t, x: 0, y: 0, r }]) >= empty - .1, t + r);
});
