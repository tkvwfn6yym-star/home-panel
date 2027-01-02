/* ============================================================================
 * Easy-Home-Panel - Moebelpaket: Systemmoebel im skandinavischen Stil und Leuchten
 * Eigene, neutrale Zeichnungen in gaengigen Massen, kein Nachbau bestimmter Produkte.
 * Aufbau wie in raum.js: Name, Breite, Tiefe, Farbe, Kaesten [x,y,z,b,t,h,Farbe].
 * x = von der Wand in den Raum, y = entlang der Wand (1 = 0,30 m), z = Hoehe (1 = 0,48 m).
 * Farbe "*" = Hauptfarbe, "+" = zweite Farbe (Fronten, Kissen ...), "!" = leuchtet.
 * D = Laenge: Schraenke und Sofas bekommen mehr Module, statt verzerrt zu werden.
 * ========================================================================== */
import { tr } from "./texte.js?v=0.63.0";
// Laenge D in gleiche Module von etwa w Einheiten teilen: [Anfang, Breite, Nummer, Anzahl]
const parts = (D, w) => { const n = Math.max(1, Math.round(D / w)); return Array.from({ length: n }, (_, i) => [i * D / n, D / n, i, n]); };
const FILL = ["soft", "dark", "rust", "blue", "white", "grey"];

/* ---------- Schraenke ---------- */
// Schiebetueren laufen versetzt in zwei Spuren
const slideRobe = (D) => [[0, 0, 0, 2, D, 4.9, "*"], ...parts(D, 3.3).flatMap(([y, w, i, n]) => { const x = i % 2 ? 2.1 : 2; return [[x, y + .03, .1, .1, w - .06, 4.7, "+"], [x + .1, i < n / 2 ? y + .12 : y + w - .2, 1.6, .03, .08, 1.3, "grey"]]; })];
const hingeRobe = (D) => [[0, 0, 0, 1.9, D, 4.9, "*"], ...parts(D, 1.66).flatMap(([y, w, i]) => [[1.9, y + .03, .14, .07, w - .06, 4.7, "+"], [1.97, i % 2 ? y + .14 : y + w - .22, 2, .05, .08, .7, "grey"]])];
// Offen: im Wechsel Kleiderstange ueber Schubladen und Faecher
function openRobe(D) {
  const out = [[0, 0, 0, .08, D, 4.9, "*"], [.08, 0, 4.78, 1.8, D, .12, "*"], [.08, 0, 0, 1.8, D, .14, "*"]];
  for (const [y, w, i] of parts(D, 3.3)) {
    out.push([.08, y, .14, 1.8, .1, 4.64, "*"]);
    if (i % 2) for (let r = 0; r < 5; r++) { const z = .14 + r * .93; if (r) out.push([.08, y + .1, z, 1.75, w - .1, .08, "*"]); out.push([.3, y + .3, z + .08, 1.3, w * .38, .5, FILL[(r + i) % 6]], [.3, y + .4 + w * .45, z + .08, 1.3, w * .32, .36, FILL[(r + i + 3) % 6]]); }
    else {
      for (let r = 0; r < 2; r++) out.push([.08, y + .1, .16 + r * .55, 1.8, w - .1, .5, "+"]);
      out.push([.9, y + .1, 4.2, .1, w - .1, .08, "grey"]); for (let q = y + .3, k = 0; q < y + w - .35; q += .3, k++) out.push([.35, q, 4.2 - [2, 2.4, 1.8][k % 3], 1.15, .2, [2, 2.4, 1.8][k % 3], FILL[(k * 2 + i) % 6]]);
    }
  }
  out.push([.08, D - .1, .14, 1.8, .1, 4.64, "*"]); return out;
}
/* ---------- Regale und Wohnwand ---------- */
// Wuerfelregal: Faecher etwa 37 cm. door(Reihe, Spalte) = "t" Tuer, "s" zwei Schubladen, "k" Korb, sonst offen
function cubes(D, rows, door) {
  const H = .74, out = [[0, 0, 0, .06, D, rows * H + .1, "*"]];
  for (let r = 0; r <= rows; r++) out.push([.06, 0, r * H, 1.24, D, .1, "*"]);
  for (const [y, w, i] of parts(D, 1.22)) for (let r = 0; r < rows; r++) {
    const z = r * H + .1, h = H - .1, k = door(r, i); out.push([.06, y, z, 1.24, .08, h, "*"]);
    if (k === "t") out.push([1.1, y + .1, z + .02, .14, w - .14, h - .04, "+"], [1.24, y + w - .3, z + h * .45, .04, .1, .08, "grey"]);
    else if (k === "s") for (const q of [0, .5]) out.push([1.1, y + .1, z + .02 + q * h, .14, w - .14, h / 2 - .04, "+"], [1.24, y + w / 2, z + h * (q + .22), .04, .1, .06, "grey"]);
    else if (k === "k") out.push([.2, y + .14, z, 1, w - .22, h * .85, "+"]);
    else if (k === "b") for (let q = y + .16, n = 0; q < y + w - .3; q += .2, n++) out.push([.3, q, z, .75, .17, h * [.8, .7, .88, .6][(n + r) % 4], FILL[(n + r * 2 + i) % 6]]);
    else if (k === "v") out.push([.5, y + w * .38, z, .35, .35, h * .6, FILL[(r + i) % 6]]);
  }
  for (let r = 0; r < rows; r++) out.push([.06, D - .08, r * H + .1, 1.24, .08, H - .1, "*"]);
  return out;
}
const mixed = (r, i) => ["k", "b", "v", "b", "k", "", "b", "v"][(r * 3 + i * 5) % 8];
const fronted = (r, i) => ["t", "b", "s", "v"][(r + i * 3) % 4];
const fronts = (D, x, z, h, w0 = 2) => parts(D, w0).map(([y, w]) => [x, y + .03, z + .03, .06, w - .06, h - .06, "+"]);
const tvBench = (D) => [[.1, .15, 0, 1.1, D - .3, .14, "dark"], [0, 0, .14, 1.34, D, .72, "*"], ...fronts(D, 1.34, .14, .72)];
const wallCab = (D) => [[0, 0, 3.05, 1.1, D, 1.35, "*"], ...fronts(D, 1.1, 3.05, 1.35)];
// Wohnwand: Unterschraenke, links ein Hochschrank mit Glas, daneben Haengeschraenke, dazwischen Platz fuer den Fernseher
function wallUnit(D) {
  const t = Math.min(2, D / 3), y1 = D - t;
  return [[0, 0, 0, 1.34, D, .8, "*"], ...fronts(D, 1.34, 0, .8), [0, y1, .8, 1.1, t, 4.05, "*"], [1.1, y1 + .06, .88, .05, t - .12, 3.89, "glass"], ...[1.75, 2.7, 3.7].map((z) => [1.15, y1 + .1, z, .02, t - .2, .06, "*"]),
    [0, 0, 4.1, .8, y1 - .1, .75, "*"], ...parts(y1 - .1, 2).map(([y, w]) => [.8, y + .03, 4.13, .05, w - .06, .69, "+"])];
}
const chest = (D) => [[0, 0, 0, 1.55, D, 1.65, "*"], ...parts(D, 2.67).flatMap(([y, w]) => [0, 1, 2].map((r) => [1.55, y + .04, .08 + r * .52, .06, w - .08, .47, "+"]))];
/* ---------- Modulsofa: niedrig, tief, schlanke Fuesse, lose Kissen ---------- */
const feet = (x, y, w, d) => [[x + .1, y + .1], [x + w - .2, y + .1], [x + .1, y + d - .2], [x + w - .2, y + d - .2]].map(([a, b]) => [a, b, 0, .1, .1, .28, "grey"]);
const seat = (y, w, len = 3.3, back = true) => [...feet(0, y, len, w), [0, y + .02, .28, len, w - .04, .3, "*"], ...(back ? [[0, y + .02, .58, .4, w - .04, .75, "*"], [.4, y + .1, .88, .5, w - .2, .72, "+"]] : []), [back ? .4 : 0, y + .04, .58, back ? len - .4 : len, w - .08, .3, "*"]];
const modSofa = (D) => parts(D, 3.1).flatMap(([y, w]) => seat(y, w));
const modChaise = (D) => parts(D, 3.1).flatMap(([y, w, i, n]) => seat(y, w, i === n - 1 ? 5 : 3.3));
const modCorner = [...seat(0, 3.3).filter((b) => b[6] !== "+"), [.4, .02, .58, 2.9, .4, .75, "*"], [.4, .5, .88, .5, 2.7, .72, "+"], [.95, .42, .88, 2.25, .5, .72, "+"]];

/* ---------- Leuchten ---------- */
const downlights = (D) => parts(D, 2.2).map(([y, w]) => [0, y + w / 2 - .18, 4.93, .36, .36, .07, "!"]);
const track = (D) => [[.15, 0, 4.88, .12, D, .1, "*"], ...parts(D, 1.7).flatMap(([y, w]) => [[.18, y + w / 2 - .03, 4.75, .06, .06, .13, "*"], [0, y + w / 2 - .2, 4.33, .42, .4, .42, "!"]])];
const mirrorLamp = (D) => [[0, 0, 3.95, .12, D, .12, "*"], [.12, .05, 3.92, .14, D - .1, .18, "!"]];

export const PACK = {
  slrobe: [tr("Kleiderschrank mit Schiebetüren"), 2.23, 6.7, "white", slideRobe],
  hgrobe: [tr("Kleiderschrank mit Drehtüren"), 2.02, 6.7, "white", hingeRobe],
  oprobe: [tr("Offener Kleiderschrank"), 1.88, 6.7, "white", openRobe],
  cubes4: [tr("Würfelregal hoch"), 1.3, 4.9, "white", (D) => cubes(D, 4, mixed)],
  cubesd: [tr("Würfelregal mit Türen und Schubladen"), 1.3, 4.9, "white", (D) => cubes(D, 2, fronted)],
  tvbench: [tr("TV-Bank mit Fronten"), 1.4, 6, "white", tvBench],
  wallcab: [tr("Hängeschrank"), 1.16, 4, "white", wallCab],
  wallunit: [tr("Wohnwand"), 1.4, 9, "white", wallUnit],
  chest: [tr("Kommode mit Schubladen"), 1.61, 5.3, "white", chest],
  modsofa: [tr("Modulsofa"), 3.3, 6.2, "soft", modSofa],
  modchaise: [tr("Modulsofa mit Recamiere"), 5, 9.3, "soft", modChaise],
  modcorner: [tr("Modulsofa Eckteil"), 3.3, 3.3, "soft", modCorner],
  modpouf: [tr("Modulsofa Hocker"), 3.1, 3.1, "soft", seat(0, 3.1, 3.1, false)],
  sidetable: [tr("Beistelltisch quadratisch"), 1.8, 1.8, "white", [...[[0, 0], [1.62, 0], [0, 1.62], [1.62, 1.62]].map(([x, y]) => [x, y, 0, .18, .18, .84, "*"]), [0, 0, .84, 1.8, 1.8, .11, "+"]]],
  trolley: [tr("Rollwagen"), 1.1, 1.5, "blue", [...[[0, 0], [1.02, 0], [0, 1.42], [1.02, 1.42]].map(([x, y]) => [x, y, .08, .08, .08, 1.5, "*"]), ...[.14, .78, 1.42].flatMap((z, i) => [[.04, .04, z, 1.02, 1.42, .2, "*"], [.2, .2, z + .2, .35, .4, .26, FILL[i]], [.55, .8, z + .2, .35, .4, .2, FILL[i + 3]]])]],
  worktop: [tr("Arbeitsplatte einzeln"), 2.1, 6, "wood", (D) => [[0, 0, 1.75, 2.1, D, .14, "*"]]],
};
/* Kleines WC und Bad: halbhohe Fliesen, Vorwand mit Ablage, Handwaschbecken, Spiegel. Ihre Hoehe folgt immer genau der
 * Wand (Liste "high" in raum.js), sonst ragten sie in kleinen Raeumen mit abgesenkten Waenden darueber hinaus. */
export const PACK_BATH = {
  tiles: [tr("Fliesen halbhoch"), .12, 4, "stone", (D) => [[0, 0, 0, .1, D, 2.5, "*"], [0, 0, 2.5, .12, D, .05, "+"]]],
  prewall: [tr("Vorwand mit Ablage"), .7, 3.7, "stone", (D) => [[0, 0, 0, .67, D, 2.5, "*"], [0, 0, 2.5, .7, D, .05, "+"]]],
  handbasin: [tr("Handwaschbecken"), 1.25, 1.65, "white", [[.35, .75, 1, .14, .14, .45, "grey"], [0, .2, 1.45, 1.05, 1.25, .15, "*"], [0, 0, 1.6, 1.25, 1.65, .2, "*"], [.4, .2, 1.8, .72, 1.1, .02, "glass"], [.1, .7, 1.8, .1, .12, .3, "grey"], [.1, .7, 2.1, .45, .12, .07, "grey"], [.08, 1.3, 1.8, .2, .2, .32, "soft"]]],
  mirror: [tr("Spiegel"), .1, 2, "grey", (D) => [[0, 0, 2.75, .06, D, 1.7, "*"], [.06, .05, 2.8, .03, D - .1, 1.6, "mirror"]]],
  handtowel: [tr("Handtuch am Haken"), .2, .6, "navy", [[0, .25, 2, .18, .1, .08, "grey"], [.02, 0, .8, .12, .6, 1.2, "*"]]],
  brush: [tr("WC-Bürste"), .4, .4, "black", [[0, 0, 0, .36, .36, .42, "*"], [.14, .14, .42, .08, .08, .45, "*"]]],
};
export const PACK_LONG = ["tiles", "prewall", "mirror", "slrobe", "hgrobe", "oprobe", "cubes4", "cubesd", "tvbench", "wallcab", "wallunit", "chest", "modsofa", "modchaise", "worktop", "downl", "track", "mirlamp"];
export const PACK_LAMPS = {
  stick: [tr("Lichtstab stehend"), .8, .8, "dark", [[0, 0, 0, .8, .8, .08, "*"], [.33, .33, .08, .14, .14, 3, "!"]]],
  tstick: [tr("Lichtstab für den Tisch"), .5, .5, "dark", [[0, 0, 0, .5, .5, .07, "*"], [.19, .19, .07, .12, .12, 1.1, "!"]]],
  lbar: [tr("Lichtbalken stehend"), .4, .4, "dark", [[0, 0, 0, .4, .4, .05, "*"], [.08, .12, .05, .12, .16, .55, "*"], [.2, .12, .07, .08, .16, .51, "!"]]],
  lbarh: [tr("Lichtbalken liegend"), .22, 1.3, "dark", [[0, 0, 0, .14, 1.3, .14, "*"], [.14, .03, .02, .08, 1.24, .1, "!"]]],
  globe: [tr("Kugelleuchte"), .9, .9, "white", [[.25, .25, 0, .4, .4, .1, "*"], [.15, .15, .1, .6, .6, .1, "!"], [0, 0, .2, .9, .9, .34, "!"], [.15, .15, .54, .6, .6, .1, "!"]]],
  portable: [tr("Tragbare Tischleuchte"), .6, .6, "white", [[.05, .05, 0, .5, .5, .16, "*"], [.1, .1, .16, .4, .4, .42, "!"], [0, 0, .58, .6, .6, .08, "*"], [.1, .27, .66, .4, .06, .2, "+"]]],
  filament: [tr("Glühlampe am Kabel"), .5, .5, "dark", [[.23, .23, 3.9, .04, .04, 1.3, "dark"], [.16, .16, 3.7, .18, .18, .2, "*"], [.05, .05, 3.28, .4, .4, .42, "!"]]],
  pend3: [tr("Hängeleuchte mit drei Schirmen"), 4.6, .9, "dark", [[0, .35, 5.05, 4.6, .2, .12, "+"], ...[0, 1.85, 3.7].flatMap((x) => [[x + .43, .43, 4, .04, .04, 1.05, "+"], [x, 0, 3.5, .9, .9, .5, "!"]])]],
  spot1: [tr("Deckenstrahler einflammig"), .5, .5, "white", [[.05, .05, 4.9, .4, .4, .05, "+"], [.2, .2, 4.72, .1, .1, .18, "+"], [.03, .03, 4.25, .44, .44, .47, "!"]]],
  downl: [tr("Einbaustrahler"), .36, 6.6, "white", downlights],
  track: [tr("Schienenstrahler"), .42, 6, "dark", track],
  mirlamp: [tr("Spiegelleuchte"), .26, 2, "grey", mirrorLamp],
  outwall: [tr("Außenwandleuchte"), .5, .6, "dark", [[0, .05, 3, .1, .5, 1, "*"], [.1, .1, 3.1, .36, .4, .6, "!"], [.1, .05, 3.7, .4, .5, .08, "*"]]],
  bollard: [tr("Wegeleuchte"), .5, .5, "dark", [[.1, .1, 0, .3, .3, 1.2, "*"], [.08, .08, 1.2, .34, .34, .28, "!"], [0, 0, 1.48, .5, .5, .08, "*"]]],
  gspot: [tr("Gartenstrahler"), .5, .5, "dark", [[.2, .2, 0, .1, .1, .3, "*"], [0, .05, .3, .3, .4, .35, "*"], [.3, .05, .3, .1, .4, .35, "!"]]],
};
/* Zweite Farbe je Moebel: [Farbe im Bild, die sie ersetzt, Bezeichnung, Vorgabe]. Gilt auch fuer die Moebel aus raum.js */
const TOP = tr("Arbeitsplatte"), FRONT = tr("Fronten"), PILLOW = tr("Kissen"), FRAME = tr("Gestell"), PLATE = tr("Platte"), LINEN = tr("Bettwäsche");
export const SECOND = {
  tiles: ["+", tr("Abschlussleiste"), "grey"], prewall: ["+", PLATE, "soft"], spot1: ["+", FRAME, "white"],
  counter: ["wood", TOP], counter2: ["wood", TOP], island: ["wood", TOP], sinkrow: ["brown", TOP], cookrow: ["brown", TOP],
  slrobe: ["+", FRONT, "white"], hgrobe: ["+", FRONT, "white"], oprobe: ["+", FRONT, "white"], cubes4: ["+", tr("Körbe"), "dark"], cubesd: ["+", FRONT, "white"], tvbench: ["+", FRONT, "white"], wallcab: ["+", FRONT, "white"], wallunit: ["+", FRONT, "white"], chest: ["+", FRONT, "white"], fitted: ["white", FRONT],
  modsofa: ["+", PILLOW, "soft"], modchaise: ["+", PILLOW, "soft"], modcorner: ["+", PILLOW, "soft"], sidetable: ["+", PLATE, "white"], vanity: ["white", PLATE], lowbooks: ["wood", PLATE], glasstable: ["dark", PLATE],
  desk2: ["dark", FRAME], dtable: ["wood", FRAME], shell: ["wood", FRAME], woodsofa: ["wood", FRAME], relax: ["dark", FRAME], highchair: ["grey", FRAME], boxspring: ["soft", LINEN], bed: ["white", LINEN], single: ["white", LINEN],
  lamp: ["dark", FRAME], tlamp: ["dark", FRAME], dlamp: ["dark", FRAME], tube: ["dark", FRAME], wlamp: ["dark", FRAME], lantern: ["dark", FRAME], spot: ["dark", FRAME], spot2: ["white", FRAME], pendbar: ["dark", FRAME], lpanel: ["dark", FRAME], qpanel: ["grey", FRAME], portable: ["+", tr("Griff"), "brown"], pend3: ["+", FRAME, "dark"],
};
/* Passende Form zu einer echten Leuchte: nach dem Modell, das die Integration meldet (z. B. Philips Hue) */
const MODEL = [[/light ?strip|lightstrip/, "strip"], [/string light|festavia/, "fairy"], [/light tube/, "lbarh"], [/\bplay\b|light ?bar/, "lbar"], [/signe.*(table|tisch)|(table|tisch).*signe/, "tstick"], [/signe|gradient.*floor/, "stick"], [/\bgo\b|portable/, "portable"], [/bloom|iris|wellner|flourish.*table/, "globe"],
  [/perifo|track/, "track"], [/downlight|recessed|centura|milliskin/, "downl"], [/calla|pedestal|bollard/, "bollard"], [/\blily\b|garden ?spot|outdoor spot/, "gspot"], [/adore.*mirror|mirror/, "mirlamp"], [/ensis/, "pendbar"], [/outdoor.*wall|wall.*outdoor|econic|lucca|nyro|impress|appear/, "outwall"], [/surimu|aurelle|panel/, "qpanel"], [/ceiling/, "ceil"], [/pendant/, "pend"]];
export const guessModel = (model) => MODEL.find(([re]) => re.test(String(model || "").toLowerCase()))?.[1];
export const isFilament = (model) => /filament/i.test(model || "");
