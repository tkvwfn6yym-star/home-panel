/* ============================================================================
 * Home-Panel - Raumbilder, Moebel und Haus
 * Zeichnet alles als einfache 3D-Ansicht (SVG). Kennt Home Assistant nicht:
 * bekommt nur "look" (Einrichtung) und "info" (echte Zustaende) uebergeben.
 *
 * Koordinaten: x laeuft nach rechts vorn, y nach links vorn, z nach oben.
 * 1 Einheit sind ungefaehr 30 cm, ein Raum hat normal 10 x 10 Einheiten.
 * ========================================================================== */
export const UNIT = 0.3;             // Meter je Einheit
const S = 9, WALL = 5.2;             // Bildpunkte je Einheit, Wandhoehe

/* ---------- Moebel: Name, Breite, Tiefe, Farbe, Kaesten [x,y,z,b,t,h,Farbe] --
 * Farbe "*" = waehlbare Hauptfarbe. Gruppen bestimmen die Auswahl im Editor. */
export const ITEMS = {
  bed: ["Doppelbett", 6.7, 5, "soft", [[0, 0, 0, .5, 5, 2.6, "wood"], [.5, 0, 0, 6.2, 5, 1.1, "*"], [.7, .4, 1.1, 1.5, 1.9, .4, "white"], [.7, 2.7, 1.1, 1.5, 1.9, .4, "white"]]],
  single: ["Einzelbett", 6.2, 3, "blue", [[0, 0, 0, 6.2, 3, 1.1, "*"], [.2, .3, 1.1, 1.3, 2.4, .4, "white"]]],
  night: ["Nachttisch", 1.4, 1.4, "wood", [[0, 0, 0, 1.4, 1.4, 1.3, "*"]]],
  wardrobe: ["Schrank", 5, 1.8, "wood", [[0, 0, 0, 2.5, 1.8, 4.4, "*"], [2.5, 0, 0, 2.5, 1.8, 4.4, "*"]]],
  dresser: ["Kommode", 3.2, 1.5, "wood", [[0, 0, 0, 3.2, 1.5, 2.6, "*"]]],
  sofa: ["Sofa", 3, 6, "rust", [[0, 0, 0, 1, 6, 2.1, "*"], [1, 0, 0, 2, 6, 1.1, "*"]]],
  corner: ["Ecksofa", 6, 7, "rust", [[0, 0, 0, 1, 7, 2.1, "*"], [1, 0, 0, 5, 1, 2.1, "*"], [1, 1, 0, 2, 6, 1.1, "*"], [3, 1, 0, 3, 2, 1.1, "*"]]],
  armchair: ["Sessel", 2.6, 2.6, "soft", [[0, 0, 0, .7, 2.6, 2.1, "*"], [.7, 0, 0, 1.9, 2.6, 1.1, "*"]]],
  coffee: ["Couchtisch", 2, 3, "wood", [[0, 0, 0, 2, 3, .8, "*"]]],
  low: ["Lowboard", .8, 4.5, "dark", [[0, 0, 0, .8, 4.5, 1, "*"]]],
  tv: ["Fernseher", .9, 5, "wood", [[0, 0, 0, .9, 5, .9, "*"], [.35, .3, 1.1, .2, 4.4, 2.3, "dark"]]],
  desk: ["Schreibtisch", 7, 2.6, "wood", [[.1, .2, 0, .5, 2.2, 1.7, "dark"], [6.4, .2, 0, .5, 2.2, 1.7, "dark"], [0, 0, 1.7, 7, 2.6, .3, "*"], [1.6, .4, 2, 3.6, .3, 1.5, "dark"]]],
  desk2: ["Kleiner Tisch", 4, 2.2, "wood", [[.1, .2, 0, .4, 1.8, 1.7, "dark"], [3.5, .2, 0, .4, 1.8, 1.7, "dark"], [0, 0, 1.7, 4, 2.2, .3, "*"]]],
  ochair: ["Bürostuhl", 1.8, 1.9, "dark", [[0, 0, 0, 1.8, 1.8, 1.1, "*"], [0, 1.5, 1.1, 1.8, .4, 1.4, "*"]]],
  shelf: ["Regal", 1.6, 5, "wood", [[0, 0, 0, 1.6, .2, 4.4, "*"], [0, 4.8, 0, 1.6, .2, 4.4, "*"], [0, .2, .2, 1.6, 4.6, .2, "*"], [0, .2, 1.8, 1.6, 4.6, .2, "*"], [0, .2, 3.4, 1.6, 4.6, .2, "*"], [.2, .6, .4, 1.1, 1.8, 1, "rust"], [.2, 2, 2, 1.1, 2, 1, "blue"], [.2, .8, 3.6, 1.1, 1.4, .7, "soft"]]],
  heavy: ["Lagerregal", 1.8, 7.5, "dark", [[0, 0, 0, 1.8, 7.5, .3, "*"], [.2, .6, .3, 1.4, 2, 1.1, "wood"], [.2, 3.8, .3, 1.4, 2.4, .9, "rust"], [0, 0, 1.6, 1.8, 7.5, .3, "*"], [.2, 1.4, 1.9, 1.4, 2.6, 1.1, "soft"]]],
  bricks: ["Vitrine mit Modellen", 1.4, 4, "white", [[0, 0, 0, 1.4, 4, 1.2, "*"], [.2, .3, 1.2, .9, .9, .8, "rust"], [.3, 1.5, 1.2, .7, 1, 1.3, "blue"], [.2, 2.8, 1.2, .9, .9, .6, "plant"], [0, 0, 2.7, 1.4, 4, .2, "*"], [.3, .6, 2.9, .7, 1.6, .6, "dark"], [.3, 2.6, 2.9, .8, .8, .9, "wood"]]],
  dtable: ["Esstisch", 5.4, 3.4, "wood", [[2.1, 1.1, 0, 1.2, 1.2, 1.5, "wood"], [0, 0, 1.5, 5.4, 3.4, .3, "*"]]],
  chair: ["Stuhl", 1.3, 1.3, "dark", [[0, 0, 0, 1.3, 1.3, 1.1, "*"], [0, 0, 1.1, 1.3, .25, 1.2, "*"]]],
  stool: ["Hocker", 1.2, 1.2, "dark", [[0, 0, 0, 1.2, 1.2, 1.1, "*"]]],
  counter: ["Küchenzeile", 6.8, 2, "white", [[0, 0, 0, 6.8, 2, 2, "*"], [0, 0, 2, 6.8, 2, .2, "wood"]]],
  counter2: ["Unterschrank", 2.4, 2, "white", [[0, 0, 0, 2.4, 2, 2, "*"], [0, 0, 2, 2.4, 2, .2, "wood"]]],
  stove: ["Herd", 2, 2, "white", [[0, 0, 0, 2, 2, 2, "*"], [0, 0, 2, 2, 2, .2, "dark"]]],
  fridge: ["Kühlschrank", 2, 2, "white", [[0, 0, 0, 2, 2, 4.2, "*"]]],
  island: ["Kücheninsel", 4.8, 2.6, "white", [[.2, .2, 0, 4.4, 2.2, 1.9, "*"], [0, 0, 1.9, 4.8, 2.6, .2, "wood"]]],
  tub: ["Badewanne", 6.4, 3, "white", [[0, 0, 0, 6.4, 3, 1.4, "*"], [.4, .4, 1.4, 5.6, 2.2, .05, "blue"]]],
  shower: ["Dusche", 3, 3, "blue", [[0, 0, 0, 3, 3, .3, "white"], [0, 0, .3, .12, 3, 3.9, "*"], [.12, 0, .3, 2.88, .12, 3.9, "*"]]],
  vanity: ["Waschtisch", 1.8, 2.8, "wood", [[0, 0, 0, 1.8, 2.8, 1.8, "*"], [0, 0, 1.8, 1.8, 2.8, .3, "white"]]],
  basin: ["Waschbecken", 2.4, 1.6, "white", [[0, 0, 1.4, 2.4, 1.6, .6, "*"]]],
  toilet: ["Toilette", 3, 2, "white", [[0, 0, 0, .8, 2, 2.6, "*"], [.8, .2, 0, 2.2, 1.6, 1.1, "*"]]],
  washer: ["Waschmaschine", 2, 2, "white", [[0, 0, 0, 2, 2, 2.2, "*"], [.4, 2, .5, 1.2, .05, 1.2, "blue"]]],
  coat: ["Garderobe", 1, 5, "wood", [[0, 0, 0, 1, 5, 1.2, "*"], [0, 0, 3.2, .8, 5, .3, "*"]]],
  rug: ["Teppich", 3, 6, "rust", [[0, 0, 0, 3, 6, .08, "*"]]],
  rug2: ["Teppich quadratisch", 3.6, 3.6, "soft", [[0, 0, 0, 3.6, 3.6, .08, "*"]]],
  mat: ["Fußmatte", 2.6, 3.2, "dark", [[0, 0, 0, 2.6, 3.2, .1, "*"]]],
  lamp: ["Stehlampe", .9, .9, "soft", [[.1, .1, 0, .7, .7, .1, "dark"], [.4, .4, .1, .1, .1, 3.5, "dark"], [0, 0, 3.6, .9, .9, .8, "*"]]],
  plant: ["Pflanze", 1.4, 1.4, "rust", [[.1, .1, 0, 1.2, 1.2, 1, "*"], [0, 0, 1, 1.4, 1.4, 1.2, "plant"]]],
  toys: ["Spielzeugkiste", 1.6, 1.6, "rust", [[0, 0, 0, 1.6, 1.6, .9, "*"]]],
  piano: ["Klavier", 5, 1.8, "dark", [[0, 0, 0, 5, .9, 3.2, "*"], [0, .9, 1.4, 5, .9, .4, "*"], [.3, 1, 1.8, 4.4, .6, .06, "white"]]],
  xmas: ["Weihnachtsbaum", 2.4, 2.4, "plant", [[1, 1, 0, .4, .4, .6, "wood"], [0, 0, .6, 2.4, 2.4, 1.1, "*"], [.4, .4, 1.7, 1.6, 1.6, 1.1, "*"], [.8, .8, 2.8, .8, .8, 1, "*"]]],
  server: ["Netzwerkschrank", 3.05, 3, "dark", [[0, 0, 0, 3, 3, 4.2, "*"], [3, .4, .8, .05, 2.2, .3, "blue"], [3, .4, 1.8, .05, 2.2, .3, "blue"]]],
  fuse: ["Sicherungskasten", .5, 2.4, "white", [[0, 0, 1.2, .5, 2.4, 3, "*"]]],
  crate: ["Kiste", 2.8, 1.4, "wood", [[0, 0, 0, 2.8, 1.4, 2.4, "*"]]],
  leaf: ["Türblatt", .3, 3.2, "wood", [[0, 0, 0, .3, 3.2, 4, "*"]]],
  gtable: ["Gartentisch", 2.8, 2.6, "wood", [[0, 0, 0, 2.8, 2.6, 1.3, "*"]]],
  gchair: ["Gartensessel", 1.4, 1.6, "soft", [[0, 0, 0, 1.4, 1.6, 1, "*"]]],
  grill: ["Grill", 1.8, 1.2, "dark", [[.2, .2, 0, 1.4, .8, 1.2, "white"], [0, 0, 1.2, 1.8, 1.2, .8, "*"]]],
  panel: ["Solarmodul", 3.6, 3.6, "panel", [[0, 0, .2, 3.6, 3.6, .4, "*"]]],
  bike: ["Fahrrad", .5, 5.4, "blue", [[0, 0, 0, .5, 1.7, 1.7, "dark"], [0, 3.7, 0, .5, 1.7, 1.7, "dark"], [.1, 1.2, 1, .3, 3, .5, "*"], [.1, 1.8, 1.5, .3, .8, .7, "dark"]]],
  car: ["Auto", 6, 13, "blue", [[0, 0, .3, 6, 13, 1.7, "*"], [.4, 3.6, 2, 5.2, 6, 1.6, "dark"]]],
  tree: ["Baum", 2.6, 2.6, "plant", [[1, 1, 0, .6, .6, 1.8, "wood"], [0, 0, 1.8, 2.6, 2.6, 2.6, "*"]]],
};
export const ITEM_GROUPS = {
  Wohnen: ["sofa", "corner", "armchair", "coffee", "tv", "low", "shelf", "bricks", "piano", "xmas"],
  Schlafen: ["bed", "single", "night", "wardrobe", "dresser", "toys"],
  Arbeiten: ["desk", "desk2", "ochair", "server"],
  "Küche und Essen": ["counter", "counter2", "stove", "fridge", "island", "dtable", "chair", "stool"],
  Bad: ["tub", "shower", "vanity", "basin", "toilet", "washer"],
  "Flur und Lager": ["coat", "heavy", "crate", "fuse", "mat", "leaf"],
  Deko: ["rug", "rug2", "lamp", "plant"],
  Draußen: ["gtable", "gchair", "grill", "tree", "bike", "car", "panel"],
};
export const COLORS = { wood: "Holz", white: "Weiß", soft: "Leinen", rust: "Ziegel", blue: "Blau", plant: "Grün", dark: "Dunkel" };
// Boden: Name, Muster (1 = Dielen, 2 = Fliesen, 0 = glatt). Farben stehen im CSS (--fl-...).
export const FLOORS = { holz: ["Holz", 1], hell: ["Helles Holz", 1], dunkel: ["Dunkles Holz", 1], fliese: ["Helle Fliesen", 2], anthrazit: ["Dunkle Fliesen", 2], teppich: ["Teppichboden", 0], deck: ["Terrassendielen", 1], rasen: ["Rasen", 0] };
export const WALLS = { creme: "Creme", weiss: "Weiß", grau: "Grau", salbei: "Salbei", himmel: "Himmelblau", rose: "Rosé", ocker: "Ocker", keine: "Keine Wände (im Freien)" };
export const OPS = { win: "Fenster", outer: "Außentür", inner: "Zimmertür" };

/* ---------- Vorlagen: passen sich nach Name oder Symbol des Raums an ------- */
const I = (t, x, y, r = 0, c) => ({ t, x, y, r, ...(c ? { c } : {}) });
export const TEMPLATES = {
  bed: ["Schlafzimmer", [I("bed", .4, 2.6)]],
  sofa: ["Wohnzimmer", [I("sofa", .5, 2), I("coffee", 5, 3.6), I("low", 8.6, 3)]],
  desk: ["Büro", [I("desk", 1, .5), I("ochair", 3.6, 4)]],
  kids: ["Kinderzimmer", [I("single", .5, .6, 1), I("dresser", 6, .5), I("toys", 5.5, 5)]],
  kitchen: ["Küche", [I("fridge", .4, .4), I("counter", 2.4, .4), I("island", 3.2, 4.8)]],
  table: ["Esszimmer", [I("dtable", 2.6, 3.6), I("stool", 1.2, 4.7), I("stool", 4.7, 2.2), I("stool", 8.2, 4.7), I("stool", 4.7, 7.2)]],
  bath: ["Badezimmer", [I("tub", .6, .6), I("vanity", .5, 6)]],
  wc: ["WC", [I("toilet", .5, 3.6), I("basin", 6, .5)]],
  hall: ["Flur", [I("coat", .4, 1.6), I("rug", 3.6, 2.4)]],
  shelf: ["Abstellraum", [I("heavy", .5, 1)]],
  rack: ["Technik", [I("server", 1, 1)]],
  terrace: ["Balkon oder Terrasse", [I("gtable", 3.6, 3.8), I("gchair", 1.4, 4.2), I("gchair", 7.2, 4.2), I("plant", .9, .9), I("plant", 7.7, .9)]],
  solar: ["Solaranlage", [I("panel", 1, 1), I("panel", 5.2, 1), I("panel", 1, 5.2), I("panel", 5.2, 5.2)]],
  bikes: ["Schuppen", [I("bike", 1.4, 1), I("bike", 3.6, 1, 0, "rust"), I("crate", 6.4, .5)]],
  door: ["Eingang", [I("leaf", .4, 3.2), I("mat", 2.2, 3.2), I("plant", .7, 7.3)]],
  plain: ["Leer", []],
};
const RULES = [
  [/bed|schlaf/, "bed"], [/sofa|wohn/, "sofa"], [/chair-rolling|desk|b(ü|u)ro|studio|arbeit/, "desk"],
  [/controller|kinder|teddy/, "kids"], [/fridge|stove|k(ü|u)che/, "kitchen"], [/bowl|table|ess/, "table"],
  [/shower|bath|bad/, "bath"], [/paper-roll|toilet|wc/, "wc"], [/solar|pv/, "solar"],
  [/balcony|balkon|terras|garten/, "terrace"], [/garage|schuppen|bike/, "bikes"], [/door|eingang/, "door"],
  [/hanger|flur|diele/, "hall"], [/nas|server|netzwerk|fuse|sicherung/, "rack"], [/cart|tools|abstell|technik|keller/, "shelf"],
];
export const templateLook = (kind) => {
  const out = kind === "terrace" || kind === "solar";
  return { w: 10, d: 10, floor: out ? "deck" : "holz", wall: out ? "keine" : "creme", items: TEMPLATES[kind][1] };
};
// Einrichtung eines Raums: eigene Angaben vor Vorlage
export function lookOf(room, own) {
  const test = (s) => RULES.find(([re]) => re.test((s || "").toLowerCase()))?.[1];
  const l = { ...templateLook(test(room.name) || test(room.icon) || "plain"), ...own };
  return { ...l, items: l.items.filter((i) => ITEMS[i.t]) };
}
export const sizeOf = (i) => { const [, w, d] = ITEMS[i.t]; return i.r % 2 ? [d, w] : [w, d]; };
export const clampItem = (i, l) => { const [w, d] = sizeOf(i); return { ...i, x: Math.max(0, Math.min(i.x, l.w - w)), y: Math.max(0, Math.min(i.y, l.d - d)) }; };

/* ---------- Zeichnen ------------------------------------------------------- */
const projector = (ox = 0, oy = 0) => (x, y, z = 0) => [(x + ox - y - oy) * .866 * S, (x + ox + y + oy) * .5 * S - z * S];
// Bildschirm -> Boden: aus einer Bewegung in SVG-Punkten wird eine Bewegung im Raum
export const unproject = (dx, dy) => { const a = dx / (.866 * S), b = dy / (.5 * S); return [(a + b) / 2, (b - a) / 2]; };
export const alongWall = (side, dx) => (side === "l" ? -1 : 1) * dx / (.866 * S);
const pts = (l) => l.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
const poly = (l, fill, extra = "") => `<polygon points="${pts(l)}" style="fill:${fill}"${extra}/>`;
const boxSvg = (P, [x, y, z, w, d, h, c]) =>
  poly([P(x, y + d, z), P(x + w, y + d, z), P(x + w, y + d, z + h), P(x, y + d, z + h)], `var(--f-${c}-2)`) +
  poly([P(x + w, y, z), P(x + w, y + d, z), P(x + w, y + d, z + h), P(x + w, y, z + h)], `var(--f-${c}-3)`) +
  poly([P(x, y, z + h), P(x + w, y, z + h), P(x + w, y + d, z + h), P(x, y + d, z + h)], `var(--f-${c}-1)`);

// Von hinten nach vorn ordnen. r = {x,y,w,d}. Liegt A ganz hinter B, wird A zuerst gezeichnet.
export function backToFront(list) {
  const rest = [...list].sort((a, b) => (a.x + a.w / 2 + a.y + a.d / 2) - (b.x + b.w / 2 + b.y + b.d / 2)), out = [], e = .01;
  const behind = (a, b) => (a.x + a.w <= b.x + e && a.y < b.y + b.d - e) || (a.y + a.d <= b.y + e && a.x < b.x + b.w - e);
  while (rest.length) {
    let i = rest.findIndex((b) => !rest.some((a) => a !== b && behind(a, b) && !behind(b, a)));
    out.push(...rest.splice(Math.max(i, 0), 1));
  }
  return out;
}
function itemBoxes(it) {
  const [, W, D, std, boxes] = ITEMS[it.t], main = COLORS[it.c] ? it.c : std;
  return boxes.map(([x, y, z, w, d, h, c]) => {
    let b = [x, y, w, d], A = W, B = D;
    for (let k = 0; k < it.r % 4; k++) { b = [B - b[1] - b[3], b[0], b[3], b[2]]; [A, B] = [B, A]; }
    return { x: b[0] + it.x, y: b[1] + it.y, z, w: b[2], d: b[3], h, c: c === "*" ? main : c };
  }).sort((a, b) => (a.x + a.w / 2 + a.y + a.d / 2 + a.z * 1.2) - (b.x + b.w / 2 + b.y + b.d / 2 + b.z * 1.2));
}
const itemSvg = (P, it) => itemBoxes(it).map((b) => boxSvg(P, [b.x, b.y, b.z, b.w, b.d, b.h, b.c])).join("");

export function itemPreview(t) {       // kleines Bild fuer die Auswahlliste
  const [, w, d, , boxes] = ITEMS[t], h = Math.max(...boxes.map((b) => b[2] + b[5]));
  return `<svg viewBox="${(-d * .866 * S - 2).toFixed(1)} ${(-h * S - 2).toFixed(1)} ${((w + d) * .866 * S + 4).toFixed(1)} ${((w + d) * .5 * S + h * S + 4).toFixed(1)}" aria-hidden="true">${itemSvg(projector(), I(t, 0, 0))}</svg>`;
}

// Wo Fenster und Tueren sitzen: [Wand, Anfang, Breite, unten, oben] oder null
export function openingPlaces(look, info) {
  const french = info.outer?.glass && info.win == null && !look.win, hasWin = info.win != null || info.cover != null || look.win;
  const std = { win: ["r", 3.5], inner: ["r", .9], outer: french ? ["r", 3.5] : hasWin ? ["l", 3.2] : ["r", 3.5] };
  const shape = { win: [4, 2.5, 4.7], inner: [2.1, 0, 4.2], outer: french ? [3.6, 0, 4.7] : [2.5, 0, 4.4] };
  const there = { win: hasWin && !(french && info.win == null), inner: info.inner != null || look.inner, outer: info.outer || look.outer }, out = {};
  if (look.wall === "keine") return out;
  for (const k of Object.keys(OPS)) {
    const [side, at] = look[k] || std[k], [w, lo, hi] = shape[k];
    if (there[k] && side !== "-") out[k] = { side, at: Math.max(.2, Math.min(at, (side === "l" ? look.d : look.w) - w - .2)), w, lo, hi, french: k === "outer" && french };
  }
  return out;
}

/* Ein Raum. o: { ox, oy, H = Wandhoehe, id, low = Hausansicht, edit, sel } */
function shapes(look, info, o) {
  const P = projector(o.ox, o.oy), { w, d } = look, out = look.wall === "keine", H = o.H ?? WALL, k = (w + d) / 20;
  const wall = WALLS[look.wall] && !out ? look.wall : "creme", floor = FLOORS[look.floor] ? look.floor : "holz", pat = FLOORS[floor][1];
  const seg = (n) => Math.max(2, Math.round(n / 1.7));
  let s = poly([P(0, d), P(w, d), P(w, d, -.7), P(0, d, -.7)], "var(--edge-1)") + poly([P(w, 0), P(w, d), P(w, d, -.7), P(w, 0, -.7)], "var(--edge-2)");
  s += poly([P(0, 0), P(w, 0), P(w, d), P(0, d)], `var(--fl-${floor})`);
  if (pat) for (let i = 1; i < seg(w); i++) s += `<polyline points="${pts([P(i * w / seg(w), 0), P(i * w / seg(w), d)])}" class="plank"/>`;
  if (pat === 2) for (let i = 1; i < seg(d); i++) s += `<polyline points="${pts([P(0, i * d / seg(d)), P(w, i * d / seg(d))])}" class="plank"/>`;
  if (o.low && info.lit) s += poly([P(0, 0), P(w, 0), P(w, d), P(0, d)], `rgb(${info.color.join(",")})`, ` opacity="${(.3 + .4 * info.level).toFixed(2)}"`);
  if (!out) {
    s += poly([P(0, 0), P(0, d), P(0, d, H), P(0, 0, H)], `var(--wl-${wall})`);
    s += poly([P(0, 0), P(w, 0), P(w, 0, H), P(0, 0, H)], `var(--wl-${wall})`) + poly([P(0, 0), P(w, 0), P(w, 0, H), P(0, 0, H)], "#5a4a2818");
    s += poly([P(-.35, -.35, H), P(w, -.35, H), P(w, 0, H), P(0, 0, H), P(0, d, H), P(-.35, d, H)], "var(--wall-top)");
  }
  if (!o.low) {
    const pl = openingPlaces(look, info);
    for (const kind of ["inner", "outer", "win"]) {
      const q = pl[kind]; if (!q) continue;
      const at = (t, z, dep = 0) => q.side === "l" ? P(dep, t, z) : P(t, dep, z), a = q.at, b = a + q.w;
      const open = kind === "outer" ? info.outer?.open : info[kind], glass = kind === "win" || q.french || (kind === "outer" && info.outer?.glass);
      const col = glass ? "var(--glass)" : kind === "inner" ? "var(--f-white-2)" : "var(--f-wood-1)", mid = glass && !(kind === "outer" && !q.french) ? (a + b) / 2 : a;
      let g = poly([at(a, q.lo), at(b, q.lo), at(b, q.hi), at(a, q.hi)], open && mid === a ? "var(--gap)" : col, ' class="frame"');
      if (open) {                      // Fluegel steht in den Raum, die Oeffnung dahinter ist hell
        const W = b - mid, h0 = b, tip = b - W * .15;
        if (mid !== a) g += poly([at(mid, q.lo), at(b, q.lo), at(b, q.hi), at(mid, q.hi)], "var(--gap)", ' class="frame"');
        g += poly([at(h0, q.lo), at(tip, q.lo, W * .85), at(tip, q.hi, W * .85), at(h0, q.hi)], col, ' class="frame ajar"');
      }
      // Behang (Rollladen) in der echten Position, am Fenster oder an der Balkontuer
      if (info.cover != null && info.cover < 100 && (kind === "win" || q.french)) { const z = q.hi - (q.hi - q.lo) * (1 - info.cover / 100); g += poly([at(a, z), at(b, z), at(b, q.hi), at(a, q.hi)], "var(--blind)"); }
      if (o.edit) g += poly([at(a, q.lo), at(b, q.lo), at(b, q.hi), at(a, q.hi)], "transparent", o.sel === kind ? ' class="picked"' : "");
      s += o.edit ? `<g class="mv" data-drag="op" data-id="${kind}">${g}</g>` : g;
    }
    // Heizkoerper nur, wenn es ein Thermostat gibt; orange = heizt gerade
    if (info.heat != null && !out) s += poly([P(0, d - 2, .6), P(0, d - .4, .6), P(0, d - .4, 2.2), P(0, d - 2, 2.2)], info.heat ? "var(--heat)" : "var(--f-white-3)");
    if (info.lit) {                    // Lichtschein in der echten Lampenfarbe
      const c = info.color.join(","), [cx, cy] = P(w / 2, d / 2);
      s = `<defs><radialGradient id="${o.id}"><stop offset="0" stop-color="rgb(${c})" stop-opacity=".95"/><stop offset=".55" stop-color="rgb(${c})" stop-opacity=".4"/><stop offset="1" stop-color="rgb(${c})" stop-opacity="0"/></radialGradient></defs>` + s +
        `<ellipse cx="${cx.toFixed(1)}" cy="${(cy - (out ? 0 : 9)).toFixed(1)}" rx="${(74 * k).toFixed(1)}" ry="${((out ? 40 : 58) * k).toFixed(1)}" fill="url(#${o.id})" opacity="${(.35 + .6 * info.level).toFixed(2)}" class="glow"/>`;
    }
  }
  // Moebel: flache Teppiche zuerst, dann von hinten nach vorn
  const all = look.items.map((it, n) => { const c = clampItem(it, look), [iw, id] = sizeOf(c); return { ...c, w: iw, d: id, n, flat: ITEMS[it.t][4].every((b) => b[2] + b[5] <= .1) }; });
  const group = (it) => {
    const g = itemSvg(P, it); if (!o.edit) return g;
    const { x, y, w: a, d: b } = it, foot = [P(x, y, 0), P(x + a, y, 0), P(x + a, y + b, 0), P(x, y + b, 0)];
    return `<g class="mv" data-drag="item" data-id="${it.n}">${g}${poly(foot, "transparent", o.sel === it.n ? ' class="picked"' : "")}</g>`;
  };
  s += all.filter((i) => i.flat).map(group).join("") + backToFront(all.filter((i) => !i.flat)).map(group).join("");
  if (info.lamp && !out && !o.low && !o.edit) {
    const [lx, ly] = P(w * .54, d * .54, 6.2);
    s += `<line x1="${lx.toFixed(1)}" y1="${(ly - 13).toFixed(1)}" x2="${lx.toFixed(1)}" y2="${ly.toFixed(1)}" class="cord"/><path d="M${(lx - 8).toFixed(1)} ${(ly + 6).toFixed(1)}q8 -15 16 0z" style="fill:${info.lit ? `rgb(${info.color.join(",")})` : "var(--f-white-2)"}" class="shade"/>`;
  }
  if (info.motion && !o.edit) {        // Person, wenn Bewegung oder Praesenz erkannt ist
    const [px, py] = (o.low ? P(Math.max(1.2, w - 3.4), d * .36) : P(w * .83, d * .56)).map((n) => +n.toFixed(1));
    s += `<g class="man"><ellipse cx="${px}" cy="${py}" rx="9" ry="4.5" style="fill:#0003"/><path d="M${px - 7} ${py}v-17a7 7 0 0 1 14 0v17a7 3.4 0 0 1 -14 0z" style="fill:var(--acc)"/><circle cx="${px}" cy="${py - 30}" r="6.5" style="fill:var(--acc)"/></g>`;
  }
  if (info.robot && !o.edit) {         // Saugroboter faehrt gerade in diesem Raum
    // Der Weg bleibt im Raum; im Haus auch frei von den Waenden der Nachbarraeume davor
    const rim = o.low ? 3.2 : 1.7, x0 = Math.max(1.4, w - (o.low ? 3.4 : 2.6)), y1 = Math.max(1.4, d - rim), way = Math.max(0, Math.min(3.4, y1 - 1.4));
    const [rx, ry] = P(x0, y1 - way, .1).map((n) => +n.toFixed(1));
    s += `<g class="bot" style="--bx:${(-way * .866 * S).toFixed(1)}px;--by:${(way * .5 * S).toFixed(1)}px"><ellipse cx="${rx}" cy="${ry + 3}" rx="15" ry="8" style="fill:var(--f-dark-2)"/><ellipse cx="${rx}" cy="${ry}" rx="15" ry="8" style="fill:var(--f-white-1)"/><ellipse cx="${rx}" cy="${ry - 1}" rx="5" ry="2.6" style="fill:var(--acc)"/></g>`;
  }
  return s;
}

export function roomPicture(areaId, look, info, o = {}) {
  const top = look.wall === "keine" ? (o.edit ? 40 : 20) : 54, { w, d } = look;
  const svg = shapes(look, info, { ...o, id: "g" + String(areaId).replace(/\W/g, "_") });
  return `<svg viewBox="${(-d * .866 * S - 8).toFixed(1)} ${-top} ${((w + d) * .866 * S + 16).toFixed(1)} ${((w + d) * .5 * S + top + 10).toFixed(1)}"${o.edit ? "" : ' aria-hidden="true"'}>${svg}</svg>`;
}

/* ---------- Haus: eine Etage aus allen Raeumen ----------------------------- */
// Position aller Raeume. Noch nicht angeordnete kommen der Reihe nach davor.
export function layoutFloor(rooms, looks, plan) {
  const out = {}, todo = [];
  let y = 0;
  for (const r of rooms) { const p = plan[r.area_id], l = looks[r.area_id]; if (p) { out[r.area_id] = { x: p[0], y: p[1], w: l.w, d: l.d }; y = Math.max(y, p[1] + l.d); } else todo.push(r); }
  const cols = Math.max(1, Math.ceil(Math.sqrt(todo.length * 1.3)));
  for (let i = 0; i < todo.length; i += cols) {
    let x = 0, deep = 0;
    for (const r of todo.slice(i, i + cols)) { const l = looks[r.area_id]; out[r.area_id] = { x, y, w: l.w, d: l.d }; x += l.w; deep = Math.max(deep, l.d); }
    y += deep;
  }
  return out;
}
export const overlaps = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.d && b.y < a.y + a.d;

/* rooms: [{ id, name, note, warn, look, info }], pos aus layoutFloor
 * o: { edit, sel, box, fit } - fit = Platz in Bildpunkten [b, h] fuer lesbare Namen; box haelt den Bildausschnitt waehrend des Ziehens fest */
export function floorPicture(rooms, pos, o, esc) {
  const at = rooms.map((r) => ({ ...r, ...pos[r.id] })), m = o.edit ? 4 : 0;
  const b = o.box || at.reduce((q, r) => [Math.min(q[0], r.x), Math.min(q[1], r.y), Math.max(q[2], r.x + r.w), Math.max(q[3], r.y + r.d)], [1e9, 1e9, -1e9, -1e9]).map((n, i) => n + (i < 2 ? -m : m));
  const left = (b[0] - b[3]) * .866 * S, right = (b[2] - b[1]) * .866 * S, top = (b[0] + b[1]) * .5 * S, low = (b[2] + b[3]) * .5 * S;
  const hit = new Set(o.edit ? at.filter((r) => at.some((q) => q !== r && overlaps(q, r))).map((r) => r.id) : []);
  const P = projector();
  const svg = backToFront(at).map((r) => `<g class="${o.edit ? "mv" : "hr"}" ${o.edit ? `data-drag="room" data-id="${esc(r.id)}"` : `data-act="room" data-id="${esc(r.id)}" role="button" tabindex="0" aria-label="${esc([r.name, r.note].filter(Boolean).join(", "))}"`}>${shapes(r.look, r.info, { ox: r.x, oy: r.y, H: 2.2, low: true })}${o.sel === r.id || hit.has(r.id) ? poly([P(r.x, r.y), P(r.x + r.w, r.y), P(r.x + r.w, r.y + r.d), P(r.x, r.y + r.d)], "transparent", ` class="picked${hit.has(r.id) ? " bad" : ""}"`) : ""}</g>`).join("");
  const names = at.map((r) => { const [x, y] = P(r.x + r.w / 2, r.y + r.d / 2); return `<text class="lbl" x="${x.toFixed(1)}" y="${y.toFixed(1)}"><tspan>${esc(r.name)}</tspan>${r.note ? `<tspan class="nt${r.warn ? " wn" : ""}" x="${x.toFixed(1)}" dy="1.15em">${esc(r.note)}</tspan>` : ""}</text>`; }).join("");
  const vw = right - left + 12, vh = low - top + 36, z = o.fit ? Math.min(o.fit[0] / vw, o.fit[1] / vh) : 1;
  const size = Math.max(9, Math.min(19, 13.5 / z)).toFixed(1);      // Schrift unabhaengig von der Hausgroesse
  return { box: b, svg: `<svg style="--ls:${size}px" viewBox="${(left - 6).toFixed(1)} ${(top - 26).toFixed(1)} ${vw.toFixed(1)} ${vh.toFixed(1)}">${svg}${names}</svg>` };
}
