/* ============================================================================
 * Easy-Home-Panel - Raumbilder, Moebel und Haus
 * Zeichnet alles als einfache 3D-Ansicht (SVG). Kennt Home Assistant nicht:
 * bekommt nur "look" (Einrichtung) und "info" (echte Zustaende) uebergeben.
 *
 * Koordinaten: x laeuft nach rechts vorn, y nach links vorn, z nach oben.
 * 1 Einheit sind ungefaehr 30 cm, ein Raum hat normal 10 x 10 Einheiten.
 * ========================================================================== */
import { tr } from "./texte.js?v=0.63.0";
import { PACK, PACK_BATH, PACK_LAMPS, PACK_LONG, SECOND, guessModel, isFilament } from "./paket.js?v=0.63.0";
export const UNIT = 0.3;             // Meter je Einheit
export const MIN = 10 / 3, MAX = 200 / 3;   // Raumgroesse in Einheiten: 1 bis 20 m
// Auf 0,1 m runden (eine Drittel-Einheit)
export const dm = (n) => Math.round(Math.round(n * 3) / 3 * 1e4) / 1e4;
const S = 9, WALL = 5.2;             // Bildpunkte je Einheit, Wandhoehe

/* Buecherregal: Korpus, vier Faecher, Buecher in wechselnder Hoehe und Farbe.
 * Bewusst ohne Zufall, damit das Bild bei jedem Zeichnen gleich bleibt. */
function bookshelf(D) {
  const out = [[0, 0, 0, .2, D, 4.8, "*"], [.2, 0, 0, 1.2, .15, 4.8, "*"], [.2, D - .15, 0, 1.2, .15, 4.8, "*"]], tone = ["rust", "blue", "soft", "plant", "white", "dark"];
  for (let z = 0, n = 0; z < 5; z++) {
    out.push([.2, .15, z * 1.16, 1.2, D - .3, .15, "*"]);
    for (let y = .2, k = 0; z < 4 && y < D - .5; k++, n++) {
      const w = [.26, .34, .3, .4][(n * 3 + z) % 4], gap = (k + z * 2) % 7 === 6;            // hin und wieder eine Luecke
      if (!gap) out.push([.3, y, z * 1.16 + .15, .85, w, [.8, .68, .86, .74, .6][(n * 2 + z) % 5], tone[(n * 5 + z * 2 + (k >> 1)) % 6]]);
      y += w + (gap ? .15 : .01);
    }
  }
  return out;
}
// Lichterkette: kleine Lampen, die zwischen den Haken leicht durchhaengen
const fairy = (D) => Array.from({ length: Math.max(3, Math.round(D / .5) + 1) }, (_, i, n = Math.max(3, Math.round(D / .5) + 1)) => [0, i * (D - .18) / (n - 1), 4.45 - .4 * Math.sin((i % 4) / 4 * Math.PI), .18, .18, .24, "!"]);

/* Hochbett: unten ein Regal mit Faechern, oben Liegeflaeche mit Gelaender und Leiter */
function loftBed() {
  const W = 6.2, D = 3, out = [[0, 1.1, 0, W, .12, 2.9, "wood"]], T = ["rust", "blue", "soft", "plant", "white", "dark"];
  for (const x of [0, 2.03, 4.06, W - .15]) out.push([x, 1.22, 0, .15, D - 1.22, 2.9, "wood"]);
  for (const z of [0, 1.35]) out.push([.15, 1.22, z, W - .3, D - 1.22, .12, "wood"]);
  [[.4, 1.2, .85], [2.4, .7, .7], [3.25, .6, .95], [4.45, 1.2, .8]].forEach(([x, w, h], i) => out.push([x, 1.9, .12, w, 1, h, T[i]]));
  for (const [x0, n] of [[.3, 5], [2.35, 3], [4.4, 4]]) for (let i = 0; i < n; i++) out.push([x0 + i * .3, 1.9, 1.47, .27, 1, [.95, .8, 1.05, .7, .9][(i + n) % 5], T[(i * 2 + n) % 6]]);
  out.push([0, 0, 0, .15, .15, 2.9, "wood"], [W - .15, 0, 0, .15, .15, 2.9, "wood"], [0, 0, 2.9, W, D, .3, "wood"], [.1, .1, 3.2, W - .2, D - .2, .45, "*"], [.3, .4, 3.65, 1.2, 2.2, .3, "white"]);
  out.push([0, 0, 3.65, .1, D, .8, "wood"], [W - .1, 0, 3.65, .1, D, .8, "wood"], [1.7, D - .1, 3.65, W - 1.8, .1, .25, "wood"], [1.7, D - .1, 4.2, W - 1.8, .1, .25, "wood"], [1.7, D - .1, 3.2, .12, .1, 1.25, "wood"]);
  for (const x of [.3, 1.4]) out.push([x, D, 0, .12, .12, 4.4, "wood"]);
  for (const z of [.6, 1.3, 2, 2.7, 3.4]) out.push([.42, D, z, .98, .1, .12, "wood"]);
  return out;
}

/* Treppe. Einstellbar: l Laenge, b Breite, h Hoehe in Metern, dn = 1 fuehrt nach unten,
 * f Form (g gerade, l/r Viertelkehre nach links/rechts), m zweiter Lauf, p Gelaender (l, r, b).
 * Links und rechts gelten beim Hinaufgehen. Der erste Lauf beginnt vorn (y gross). */
const stairSize = (it) => { const b = it.b || 3, turn = it.f === "l" || it.f === "r", m = turn ? it.m || 5 : 0; return { b, turn, m, L: Math.max(it.l || 10, turn ? b + 1.8 : 1.8) }; };
function stairs(D, it = {}) {
  const { b, turn, m, L } = stairSize(it), H = (it.h ?? 2.5) * WALL / ROOM_H, L1 = turn ? L - b : L, n1 = Math.max(2, Math.round(L1 / .9)), n2 = turn ? Math.max(1, Math.round(m / .9)) : 0;
  const rise = H / (n1 + (turn ? 1 : 0) + n2), W = b + m, steps = [], out = [];
  for (let i = 0; i < n1; i++) steps.push([0, L - (i + 1) * L1 / n1, b, L1 / n1]);
  if (turn) { steps.push([0, 0, b, b]); for (let j = 0; j < n2; j++) steps.push([b + j * m / n2, 0, m / n2, b]); }
  steps.forEach(([x, y, w, d], i) => {
    const top = (i + 1) * rise;
    if (it.dn) out.push([x, y, -H - .1, w, d, Math.max(.02, H + .1 - top - .12), "white"], [x, y, -top - .12, w, d, .12, "*"]);
    else out.push([x, y, 0, w, d, top - .12, "white"], [x, y, top - .12, w, d, .12, "*"]);
  });
  return it.f === "l" ? out.map(([x, ...rest]) => [W - x - rest[2], ...rest]) : out;
}

/* Gelaender der Treppe: durchgehender Handlauf mit Pfosten, als Linien in Raumkoordinaten.
 * Nach unten steht es auf dem Boden um die Oeffnung herum. */
function stairRails(it, scale) {
  if (!it.p) return [];
  const { b, turn, m, L } = stairSize(it), H = it.dn ? 0 : (it.h ?? 2.5) * WALL / ROOM_H, L1 = turn ? L - b : L, n1 = Math.max(2, Math.round(L1 / .9)), n2 = turn ? Math.max(1, Math.round(m / .9)) : 0, r = H / (n1 + (turn ? 1 : 0) + n2), W = b + m, e = .12;
  const outer = [[e, L, r], [e, L - L1, n1 * r], ...(turn ? [[e, e, (n1 + 1) * r], [b, e, (n1 + 1) * r], [W, e, H]] : [])], inner = [[b - e, L, r], [b - e, L - L1, n1 * r], ...(turn ? [[W, b - e, H]] : [])];
  const want = it.f === "l" ? { l: "r", r: "l" }[it.p] || it.p : it.p, lines = [...(want !== "r" ? [outer] : []), ...(want !== "l" ? [inner] : [])], top = 1.75 / scale, out = [];
  const put = ([x, y, z]) => { if (it.f === "l") x = W - x; let A = W, B = L; for (let k = 0; k < it.r % 4; k++) { [x, y] = [B - y, x]; [A, B] = [B, A]; } return [x + it.x, y + it.y, z * scale]; };
  for (const q of lines) {
    out.push(q.map(([x, y, z]) => put([x, y, z + top])));
    for (let i = 0; i < q.length - 1; i++) { const [a, c] = [q[i], q[i + 1]], n = Math.max(1, Math.round(Math.hypot(c[0] - a[0], c[1] - a[1]) / 1.9)); for (let k = i ? 1 : 0; k <= n; k++) { const p = a.map((v, j) => v + (c[j] - v) * k / n); out.push([put(p), put([p[0], p[1], p[2] + top])]); } }
  }
  return out;
}

/* Pergola: vier Pfosten und der Rahmen. Lamellen und Lichtband zeichnet pergolaSvg. Die Staerke der
 * Balken bleibt bei jeder Groesse gleich, deshalb wird sie hier und nicht in itemBoxes angepasst. */
function pergola(D, it) {
  const W = it?.iw ? it.iw / UNIT : 8, L = it?.id ? it.id / UNIT : 20, p = .45, z = 4.65, h = .55;
  return [[0, 0, 0], [W - p, 0, 0], [0, L - p, 0], [W - p, L - p, 0]].map(([x, y]) => [x, y, 0, p, p, z, "*"]).concat([[0, 0, z, W, p, h, "*"], [0, p, z, p, L - 2 * p, h, "*"], [W - p, p, z, p, L - 2 * p, h, "*"], [0, L - p, z, W, p, h, "*"]]);
}

/* ---------- Moebel nach Fotos aus dem Haus ----------------------------------
 * x = 0 ist die Rueckseite an der Wand, die Vorderseite zeigt nach +x. D ist die einstellbare Laenge.
 * "mirror" (Spiegel, Bildschirm, Wasser) und "glass" gibt es nur als feste Farben von Einzelteilen. */
const parts2 = (D, w) => { const n = Math.max(1, Math.round(D / w)); return Array.from({ length: n }, (_, i) => [i * D / n, D / n, i, n]); };
// Rechts und links vertauschen, damit die Aufteilung zum Vorbild passt
const flipY = (D, l) => l.map(([x, y, z, w, d, h, c]) => [x, D - y - d, z, w, d, h, c]);
const TONES = ["rust", "blue", "soft", "plant", "white", "dark"];
// Kleines Modell im Regal: Rumpf mit Aufbau, wechselnd in Form und Farbe
const model = (x, y, z, s, i) => i % 3 === 0 ? [[x, y, z, .35, s, .3, "white"], [x + .05, y + s * .3, z + .3, .25, s * .3, .25, "rust"]] : i % 3 === 1 ? [[x, y + s * .3, z, .4, s * .4, .4, "grey"], [x + .1, y + s * .38, z + .4, .25, s * .25, .2, "blue"]] : [[x, y, z + .15, .3, s, .18, "dark"], [x + .05, y + s * .35, z + .33, .3, s * .3, .3, "white"]];
// Einbauschrank bis zur Decke: weisse Tueren, dazwischen Streifen in der Hauptfarbe
const fitted = (D) => [[0, 0, 0, 1.9, D, 5, "white"], ...parts2(D, 1.9).flatMap(([y, w]) => [[1.9, y, .12, .06, .34, 4.88, "*"], [1.9, y + .38, .12, .06, w - .42, 4.88, "white"], [1.96, y + w - .22, 2.05, .06, .08, .5, "dark"]])];
// Kleiderschrank mit Spiegeltueren: auf eine glatte Tuer folgen zwei mit Spiegel
const mirrorCase = (D) => [[0, 0, 0, 1.9, D, 4.9, "*"], ...parts2(D, 1.65).flatMap(([y, w, i]) => [[1.9, y + .04, .1, .06, w - .08, 4.72, i % 3 ? "mirror" : "*"], ...(i % 3 ? [] : [[1.96, y + w - .2, 2.1, .05, .08, .4, "grey"]])])];
/* Vitrinenwand: unten geschlossene Tueren, darueber Glasvitrinen, oben offene Faecher mit Modellen.
 * Ab 3 m Laenge mit Nische: dunkle Lamellen, Holzplatte und Rechner. */
function showcase(D) {
  const M = parts2(D, 1.75), n = M.length, niche = D >= 9.9, a = niche ? 2 : n, b = niche ? n - 1 : n, out = [[0, 0, 0, 1.4, D, .16, "wood"], [0, 0, .16, 1.4, D, 1.74, "*"], [0, 0, 1.9, .12, D, 2.95, "*"], [.12, 0, 4.05, 1.28, D, .12, "*"], [.12, 0, 4.85, 1.28, D, .12, "*"]];
  M.forEach(([y, w, i]) => {
    out.push([1.4, y + .03, .2, .05, w - .06, 1.66, "*"], [.12, y, 4.17, 1.28, .1, .68, "*"], ...model(.6, y + .35, 4.17, w - .75, i));
    if (i >= a && i < b) return;
    out.push([.12, y, 1.9, 1.28, .1, 2.15, "*"], [.12, y + .1, 2.95, 1.2, w - .1, .06, "glass"], ...model(.6, y + .4, 1.92, w - .85, i + 1), ...model(.6, y + .4, 3.02, w - .85, i + 2),
      [1.4, y + .03, 1.93, .05, .2, 2.1, "glass"], [1.4, y + w - .23, 1.93, .05, .2, 2.1, "glass"], [1.4, y + .23, 1.93, .05, w - .46, .16, "glass"], [1.4, y + .23, 3.87, .05, w - .46, .16, "glass"], [1.4, y + .23, 2.88, .05, w - .46, .2, "glass"]);
  });
  out.push([.12, D - .1, 4.17, 1.28, .1, .68, "*"], [.12, D - .1, 1.9, 1.28, .1, 2.15, "*"]);
  if (niche) { const y = M[a][0], L = M[b - 1][0] + M[b - 1][1] - y; out.push([.12, y + .1, 2.02, .08, L - .1, 2.03, "dark"], [.12, y + .1, 1.9, 1.38, L - .1, .12, "wood"], [.12, y + L, 1.9, 1.28, .1, 2.15, "*"], [.2, y + L * .4, 2.6, .55, .95, .95, "dark"], [.75, y + L * .4 + .12, 2.72, .02, .7, .7, "mirror"]);
    for (let k = 1; k < L / .4 - 1; k++) out.push([.2, y + .1 + k * .4, 2.02, .03, .05, 2.03, "grey"]); }
  return out;
}
// CD- und Buecherwand: schmale Faecher links, daneben zwei Wandboards
function mediaWall(D) {
  const out = [[0, 0, .3, .1, 1.95, 4, "*"]], R = D - 1.95;
  for (let k = 0; k < 4; k++) out.push([.1, k * .62, .3, .7, .08, 4, "*"]);
  for (let z = 0; z < 8; z++) { out.push([.1, 0, .3 + z * .5, .7, 1.94, .06, "*"]); for (let k = 0; k < 3; k++) out.push([.15, .1 + k * .62, .36 + z * .5, .5, .5, .34, TONES[(z * 2 + k * 3) % 6]]); }
  out.push([.1, 0, 4.3, .7, 1.94, .08, "*"]);
  for (const [z, h] of [[.5, .75], [1.25, .75], [3.55, .75]]) { out.push([0, 1.95, z, .8, R, .08, "*"], [0, 1.95, z + .08, .08, R, h - .08, "*"]); for (const y of [1.95, 1.95 + R / 2 - .04, D - .08]) out.push([.08, y, z + .08, .72, .08, h - .08, "*"]); }
  out.push([0, 1.95, 2, .8, R, .08, "*"], [0, 1.95, 4.3, .8, R, .08, "*"]);
  for (const z of [.58, 1.33]) for (const y0 of [2.08, 2 + R / 2]) for (let y = 0, i = 0; y < R / 2 - .5; y += .3, i++) out.push([.15, y0 + y, z, .5, .27, [.55, .45, .58, .5][(i + (z > 1 ? 1 : 0)) % 4], TONES[(i * 5 + (z > 1 ? 2 : 0)) % 6]]);
  out.push([.2, 2.5, 3.63, .4, .5, .55, "dark"], [.2, 2.4 + R / 2, 3.63, .3, .5, .5, "plant"]);
  return out;
}
/* Schreibtisch mit hoehenverstellbaren Beinen, Unterlage und Bildschirm. j = Joysticks links und rechts am Rand */
const liftDesk = (j) => {
  const legs = [.7, 4.5].flatMap((x) => [[x - .1, .15, 0, .3, 2.3, .13, "dark"], [x, 1, .13, .15, .35, 1.3, "dark"]]);
  const sticks = !j ? [] : [.25, 4.55].flatMap((x) => [[x + .1, 2.6, 1.05, .25, .8, .16, "dark"], [x, 3, 1.21, .6, .6, .3, "dark"], [x + .23, 3.2, 1.51, .14, .14, .55, "dark"], [x + .2, 3.17, 2.06, .2, .2, .16, "rust"]]);
  return [...legs, [0, 0, 1.43, 5.4, 2.6, .16, "*"], [.8, .7, 1.59, 3.8, 1.7, .03, "dark"], [2.4, .25, 1.59, .6, .4, .06, "dark"], [2.62, .4, 1.65, .16, .1, .5, "dark"], [1.3, .35, 1.98, 2.8, .16, 1.3, "dark"], [1.36, .51, 2.04, 2.68, .02, 1.18, "mirror"], [1.8, 1.3, 1.62, 1.7, .5, .05, "grey"], [3.8, 1.4, 1.62, .22, .32, .08, "grey"], ...sticks];
};
// Vorwand mit zwei Waschbecken, Ablage, Spiegeln und einem niedrigen Regal darunter
const twinBasin = (D) => [[0, 0, 0, .6, D, 2.2, "stone"], [0, 0, 2.2, .66, D, .07, "grey"], [.6, .5, .05, 1.05, D - 1.6, .85, "*"], ...parts2(D - 1.6, 1.3).map(([y, w, i]) => [1.65, .5 + y + .08, .13, .03, w - .16, .68, i % 2 ? "soft" : "dark"]),
  ...[D * .27, D * .73].flatMap((m, i) => { const w = Math.min(2.2, D * .42), y = m - w / 2; return [[0, y, 2.75, .05, w, 1.95, "mirror"], [.6, y, 1.42, 1.65, w, .36, "*"], [.95, y + .25, 1.78, 1.05, w - .5, .02, "glass"], [.68, m - .06, 1.78, .12, .12, .34, "grey"], [.68, m - .06, 2.12, .45, .12, .07, "grey"], [.1, m + w * .3, 2.27, .22, .22, .4, i ? "plant" : "rust"]]; })];
// Dasselbe ohne Spiegel, z. B. wenn der Waschtisch vorn im Bild steht (Spiegel sind die einzigen Teile mit "mirror")
const twinBasinPlain = (D) => twinBasin(D).filter((b) => b[6] !== "mirror");
/* ---------- Kinderzimmer nach Fotos ----------
 * Hochbett: unten offene Faecher mit Boxen (4 x 2) und ein Schrank am Fussende (y = 0), darueber Bett mit
 * Rahmen, an der Wand Lamellen mit senkrechtem LED-Streifen und Haengeschraenke. Kopfende bei y = D. */
const cabinBed = (D) => { const c = (D - 2.3) / 4, top = 3.75, P3 = parts2(D, 2.4), out = [
  [0, 0, 0, 3.1, D, 1.95, "*"], [3.1, .1, .3, .05, 1.7, 1.55, "*"], [3.1, 1.95, .12, .02, D - 2.15, 1.72, "grey"],
  ...[0, 1, 2, 3].flatMap((i) => [0, 1].map((k) => [3.12, 2.02 + i * c, .16 + k * .86, .06, c - .12, .76, [["soft", "white"], ["dark", "white"], ["dark", "dark"], ["white", "soft"]][i][1 - k]])),
  [0, 0, 1.95, 3.35, D, .5, "*"], [.3, .2, 2.45, 2.9, D - .4, .2, "white"], [.3, .3, 2.65, 2.95, D - 2, .2, "blue"], [.5, .6, 2.85, .8, D - 3, .02, "rust"], [1.9, .9, 2.85, .8, D - 3.4, .02, "soft"], [.6, D - 1.5, 2.65, 2.2, 1.1, .32, "soft"],
  [0, D - .14, 1.95, 3.35, .14, 1.2, "*"], [0, 0, 1.95, 3.35, .14, .85, "*"], [0, 0, 2.45, .28, D, .45, "*"],
  [0, .15, 2.9, .05, D - .3, .85, "dark"], ...Array.from({ length: Math.round((D - .4) / .3) }, (_, i) => [.05, .22 + i * .3, 2.9, .04, .17, .85, "grey"]), [.09, D - 1.45, 2.9, .06, .14, .85, "!"],
  [0, 0, top, .1, D, 1.35, "*"], [.1, 0, top, 1.05, D, .1, "*"], [.1, 0, top + .62, 1, D, .07, "*"], [.1, 0, top + 1.25, 1.05, D, .1, "*"], ...P3.map(([y]) => [.1, y, top + .1, 1.05, .1, 1.15, "*"]), [.1, D - .1, top + .1, 1.05, .1, 1.15, "*"],
  ...P3.flatMap(([y, w, i]) => [[.35, y + .3, top + .1, .5, w * .5, .34, TONES[i % 6]], [.35, y + w * .62, top + .1, .5, w * .25, .22, "grey"], [.35, y + .4, top + .69, .4, .35, .36, TONES[(i + 3) % 6]], [.35, y + 1.2, top + .69, .4, .4, .28, TONES[(i + 1) % 6]]])];
  return out; };
// Zwei Stufen aus Regalwuerfeln, die offenen Seiten mit dunklen Boxen
const cubeSteps = [[0, 0, 0, 1.4, 1.35, 1.75, "*"], [1.4, 0, 0, 1.4, 1.35, .9, "*"], [.12, 1.35, .1, 1.16, .04, .7, "dark"], [.12, 1.35, .95, 1.16, .04, .7, "dark"], [1.52, 1.35, .1, 1.16, .04, .7, "dark"]];
/* Lamellenwand mit Fernseher, zwei Borden mit neutralen Modellen und zwei senkrechten LED-Streifen.
 * Steht sie an einer vorderen Wand (r = 2 oder 3), fehlen die Lamellen, sonst saehe man den Raum nicht. */
const tvPanel = (D, it) => { const back = (it?.r || 0) % 4 > 1, tvw = Math.min(D - .3, 4), y0 = (D - tvw) / 2, n = Math.round(D / .32);
  return [...(back ? [] : [[0, 0, .2, .08, D, 4.95, "dark"], ...Array.from({ length: n }, (_, i) => [.08, i * D / n + .04, .2, .05, D / n - .1, 4.95, "grey"]), [0, 0, 0, .16, D, .22, "white"]]),
    [.13, .16, 1.3, .06, .12, 3.8, "!"], [.13, D - .28, 1.3, .06, .12, 3.8, "!"], [.2, y0, 1.95, .14, tvw, 1.35, "%"],
    [.05, 0, 1.15, .95, D, .16, "white"], [.05, 0, 3.65, .95, D, .16, "white"], [.4, D * .4, 1.31, .3, .8, .35, "dark"], [.4, D * .78, 1.31, .3, .3, .4, "blue"],
    [.35, .25, 3.81, .4, .9, .3, "blue"], [.4, .5, 4.11, .3, .4, .4, "rust"], [.35, D * .42, 3.81, .45, .7, .6, "wood"], [.4, D * .46, 4.41, .35, .4, .3, "plant"], [.35, D * .76, 3.81, .4, .6, .25, "plant"], [.4, D * .78, 4.06, .25, .4, .6, "rust"]]; };
// Weiches Sofa aus zwei Kordmodulen; die schmalen Baender deuten die Naehte an
const cordSofa = (D) => [[0, 0, 0, .95, D, 1.55, "*"], [.95, 0, 0, 2.2, D, .85, "*"], [.3, 0, 0, 2.85, .6, 1.25, "*"], [.3, D - .6, 0, 2.85, .6, 1.25, "*"], [1, D / 2 - .03, .85, 2.15, .06, .03, "dark"], ...[.35, .7].flatMap((x) => [[x, .1, 1.55, .04, D - .2, .02, "dark"]]), ...parts2(D - 1.4, .5).map(([y]) => [.95, .7 + y, .9, .03, .05, .6, "dark"]), [1.2, D * .58, .88, 1.5, D * .24, .16, "soft"], [1.1, D * .2, .88, .8, .9, .45, "rust"]];
// Vier Eckborde uebereinander mit kleinen Modellen
const cornerShelf = [1.45, 2.4, 3.35, 4.3].flatMap((z, i) => [[0, 0, z, 1, 1, .14, "*"], ...(i < 3 ? [[.25, .25, z + .14, .5, .45, [.45, .3, .25][i], ["dark", "rust", "blue"][i]], [.35, .32, z + .14 + [.45, .3, .25][i], .28, .28, .2, ["dark", "grey", "wood"][i]]] : [])]);
// Turmventilator
const towerFan = [[0, 0, 0, .9, .9, .08, "dark"], [.15, .15, .08, .6, .6, 2, "*"], [.75, .25, .35, .02, .4, 1.1, "dark"], [.75, .28, 1.6, .02, .34, .32, "dark"], [.15, .15, 2.08, .6, .6, .06, "dark"]];
// Handtuchheizkoerper mit Handtuechern
const towelRail = () => [[0, 0, .5, .14, .12, 3.9, "*"], [0, 1.9, .5, .14, .12, 3.9, "*"], ...Array.from({ length: 13 }, (_, i) => [.02, .12, .6 + i * .29, .1, 1.78, .1, "*"]), [.14, .2, 1.7, .12, .5, 2.2, "blue"], [.14, .76, 1.3, .12, .5, 2.6, "rust"], [.14, 1.32, 1.9, .12, .46, 2, "soft"]];
// Wuerfelregal: rows Reihen uebereinander, Boxen in wechselnder Farbe
const cubeRack = (rows) => (D) => { const H = .88, out = [[0, 0, 0, .1, D, rows * H + .1, "*"]]; for (let r = 0; r <= rows; r++) out.push([.1, 0, r * H, 1.2, D, .1, "*"]); for (const [y, w, i, n] of parts2(D, 1.35)) for (let r = 0; r < rows; r++) { out.push([.1, y, r * H + .1, 1.2, .1, H - .1, "*"]); if (rows === 1 || (r + i) % 2) out.push([.2, y + .13, r * H + .1, 1.08, w - (i === n - 1 ? .26 : .17), H - .2, i % 2 ? "soft" : "dark"]); } for (let r = 0; r < rows; r++) out.push([.1, D - .1, r * H + .1, 1.2, .1, H - .1, "*"]); return out; };
// Offenes Schuhregal aus Holz mit Schuhpaaren
const shoeRack = (D) => [[0, 0, 0, .08, D, 1.8, "white"], [.08, 0, 0, 1.1, .14, 1.8, "*"], [.08, D - .14, 0, 1.1, .14, 1.8, "*"], [0, 0, 1.8, 1.18, D, .16, "*"], ...[.05, .88].flatMap((z, r) => [[.08, .14, z, 1.1, D - .28, .12, "*"], ...parts2(D - .5, .85).flatMap(([y, , i]) => [0, .32].map((o) => [.3, .25 + y + o, z + .12, .8, .25, .3, ["dark", "blue", "white", "rust", "grey"][(i * 2 + r) % 5]]))]), [.3, D - .9, 1.96, .55, .55, .22, "wood"]];
// Wandpaneel mit senkrechten Lamellen und eingebautem Tablet
const wallPanel = (D) => [[0, 0, 1.95, .06, D, 3.1, "*"], ...Array.from({ length: 5 }, (_, i) => [.06, .05 + i * .16, 1.95, .1, .08, 3.1, "dark"]), [.06, .9 + (D - .9) * .15, 3, .06, .98, .66, "dark"], [.12, .97 + (D - .9) * .15, 3.06, .02, .84, .54, "mirror"]];
// Zurueckgezogener Vorhang: Stange und zwei Schals, dazwischen bleibt das Fenster sichtbar
const curtain = (D) => { const n = Math.max(3, Math.round(D * .22 / .22)), side = (y0) => Array.from({ length: n }, (_, i) => [i % 2 ? .04 : .1, y0 + i * .22, .12, i % 2 ? .12 : .16, .22, 4.6, "*"]); return [[.08, 0, 4.74, .08, D, .08, "grey"], ...side(.1), ...side(D - .1 - n * .22)]; };

/* ---------- Obergeschoss und Balkon nach Fotos ---------- */
const handle = (x, y, w, z) => [x, y, z, .07, w, .07, "grey"];
/* Kuechenzeile mit Spuele: dunkle Platte und Rueckwand, ein Drittel Schubladen, der Rest Tueren.
 * hoch hinten bleibt frei, dort sitzt das Fenster */
function sinkRow(D) {
  const M = parts2(D, 1.9), n = Math.max(1, Math.round(M.length / 3)), s = Math.min(D - 2.6, n * D / M.length + .3), out = [[0, 0, 0, 1.8, D, .25, "grey"], [0, 0, .25, 1.9, D, 1.5, "*"], [0, 0, 1.75, 2, D, .14, "brown"], [0, 0, 1.89, .08, D, .55, "brown"]];
  for (const [y, w, i] of M) if (i < n) for (const [z, h] of [[.28, .6], [.92, .4], [1.36, .35]]) out.push([1.9, y + .03, z, .05, w - .06, h, "*"], handle(1.95, y + w * .3, w * .4, z + h - .14));
    else out.push([1.9, y + .03, .28, .05, w - .06, 1.03, "*"], [1.9, y + .03, 1.36, .05, w - .06, .35, "*"], [1.95, y + w - .25, .8, .07, .07, .45, "grey"]);
  if (D > 4) out.push([.45, s, 1.89, 1.1, 2.4, .02, "grey"], [.6, s + .12, 1.91, .8, 1, .02, "mirror"], [.22, s + 1.2, 1.89, .1, .1, .75, "grey"], [.22, s + 1.2, 2.64, .7, .1, .08, "grey"], [.5, s - 1.9, 1.89, 1, 1.5, .1, "wood"]);
  return out;
}
/* Kuechenzeile mit Kochfeld: Unterschrank, Backofen, Fach fuer Flaschen, schraege Haube und Haengeschrank mit Glas */
function cookRow(D) {
  const b = D - .55 - 2, out = [[0, 0, 0, 1.8, D, .25, "grey"], [0, 0, .25, 1.9, D - .55, 1.5, "*"], [0, D - .55, .25, .1, .55, 1.5, "*"], [.1, D - .55, .25, 1.8, .06, 1.5, "*"], [.1, D - .06, .25, 1.8, .06, 1.5, "*"], [0, 0, 1.75, 2, D, .14, "brown"], [0, 0, 1.89, .08, D, .55, "brown"], [0, b, 2.44, .08, 2, .5, "brown"]];
  for (let k = 0; k < 5; k++) { out.push([.1, D - .49, .25 + k * .3, 1.8, .43, .05, "*"]); if (k % 2) out.push([1.2, D - .38, .32 + k * .3, .6, .16, .16, ["rust", "plant"][k >> 1]]); }
  if (b > .5) out.push([1.9, .03, .28, .05, b - .06, 1.03, "*"], [1.9, .03, 1.36, .05, b - .06, .35, "*"], [1.95, .15, .8, .07, .07, .45, "grey"], [0, 0, 2.95, 1, b - .1, 1.55, "*"], [1, .06, 3, .04, b - .22, 1.45, "glass"]);
  out.push([1.9, b + .06, .3, .05, 1.88, 1.05, "dark"], [1.95, b + .25, .42, .02, 1.5, .62, "mirror"], [1.9, b + .06, 1.38, .06, 1.88, .33, "grey"], ...[.25, .55, 1.3, 1.6].map((y) => [1.96, b + y, 1.46, .07, .16, .16, "dark"]), [1.97, b + .2, 1.2, .1, .45, .1, "plant"], [2.02, b + .2, .7, .05, .45, .55, "plant"],
    [.35, b + .1, 1.89, 1.4, 1.8, .03, "dark"], [0, b + .5, 4.1, .8, 1, .9, "grey"]);
  for (let k = 0; k < 5; k++) out.push([0, b + .1, 2.95 + k * .23, .45 + k * .22, 1.8, .23, "dark"]);
  return out;
}
// Hoher Schrank mit eingebautem Kuehlschrank
const tallUnit = (D) => [[0, 0, 0, 1.8, D, .2, "grey"], [0, 0, .2, 1.95, D, 4.3, "*"], ...parts2(D, 2).flatMap(([y, w]) => [[.24, 1.5], [1.78, 1.75], [3.57, .9]].flatMap(([z, h], i) => [[1.95, y + .03, z, .05, w - .06, h, "*"], [2, y + .12, i === 1 ? z + .15 : i ? z + .1 : z + h - .65, .08, .08, .5, "grey"]]))];
// Schalenstuhl: Schale mit Armlehnen auf schraegen Holzbeinen, Kissen in Grau. Lehne bei x = 0
const shell = [[.25, .3, 0, .13, .13, 1, "wood"], [.25, 1.37, 0, .13, .13, 1, "wood"], [1.3, .3, 0, .13, .13, 1, "wood"], [1.3, 1.37, 0, .13, .13, 1, "wood"], [.2, .2, 1, 1.4, 1.4, .16, "*"], [.35, .3, 1.16, 1.2, 1.2, .08, "grey"], [.05, .2, 1.16, .17, 1.4, 1, "*"], [.1, .1, 1.16, .9, .12, .45, "*"], [.1, 1.58, 1.16, .9, .12, .45, "*"]];
/* Ledersofa auf Holzgestell: Sitze zu je 2,3 Einheiten, der letzte ist eine Liege ohne Lehne */
function woodSofa(D) {
  const S = parts2(D, 2.3), out = [[.2, .1, 0, .16, .16, .5, "wood"], [2.7, .1, 0, .16, .16, .5, "wood"], [.2, D - .26, 0, .16, .16, .5, "wood"], [2.7, D - .26, 0, .16, .16, .5, "wood"], [.1, 0, .5, 2.9, D, .14, "wood"]];
  for (const [y, w, i, n] of S) { out.push([.1, y + .04, .64, 2.9, w - .08, .5, "*"]); if (n < 3 || i < n - 1) out.push([0, y + .06, 1.14, .65, w - .12, .75, "*"], [.05, y + .12, 1.89, .5, w - .24, .45, "*"]); }
  out.push([.7, .25, 1.14, .35, 1, .7, "sun"]); return out;
}
// Buecherregal halbhoch mit Holzplatte, zwei Reihen, oben etwas Dekoration
function lowBooks(D) {
  const M = parts2(D, 1.5), out = [[0, 0, 0, .08, D, 2.3, "*"], [0, 0, 2.3, 1.1, D, .12, "wood"]], H = [.72, .82, .62, .78, .7];
  for (const [y, w, i] of M) { out.push([.08, y, 0, .95, w, .1, "*"], [.08, y + .08, 1.15, .95, w - .08, .1, "*"], [.08, y, .1, .95, .08, 2.2, "*"]); for (const z of [.1, 1.25]) for (let q = y + .12, k = 0; q < y + w - .3; q += .27, k++) out.push([.3, q, z, .6, .24, H[(i + k) % 5], TONES[(i * 3 + k * 2 + (z > 1 ? 1 : 0)) % 6]]); }
  out.push([.08, D - .08, .1, .95, .08, 2.2, "*"], [.3, D * .2, 2.42, .45, .45, .5, "plant"], [.35, D * .2 + .08, 2.92, .3, .3, .35, "rust"], [.3, D * .6, 2.42, .5, 1.2, .3, "blue"]); return out;
}
// Hochschrank mit zwei Milchglastueren
const glassCase = (D) => [[0, 0, 0, 1.3, D, 4.95, "*"], ...parts2(D, 2).flatMap(([y, w]) => [[1.3, y + .03, .05, .05, w - .06, 1.15, "dark"], [1.3, y + .03, 3.75, .05, w - .06, 1.15, "dark"], ...[1.24, 2.5].flatMap((z) => [[1.3, y + .03, z, .05, w - .06, 1.2, "white"], [1.35, y + .2, z + .16, .02, w - .4, .88, "glass"]])])];
// Vorwand mit Fliesen, Wand-WC, kleinem Waschbecken und Spiegel. Das WC sitzt am hinteren Ende (y = 0)
const guestWc = (D) => [[0, 0, 0, .55, D, 2.3, "stone"], [0, 0, 2.3, .6, D, .07, "grey"], [.55, .75, 1.6, .03, .6, .4, "white"], [.58, .82, 1.7, .02, .22, .2, "grey"], [.55, .45, .5, 1.6, 1.2, .55, "*"], [.7, .55, 1.05, 1.35, 1, .06, "*"], [.95, .75, 1.11, .85, .6, .02, "glass"], [.58, .45, 1.05, .1, 1.2, 1, "*"],
  [.55, D - 2, 1.35, 1.35, 1.55, .4, "*"], [.85, D - 1.8, 1.75, .85, 1.15, .02, "glass"], [.62, D - 1.3, 1.75, .12, .12, .3, "grey"], [.62, D - 1.3, 2.05, .4, .12, .07, "grey"], [0, D - 1.9, 2.9, .05, 1.35, 1.7, "mirror"], [.12, D - 1.7, 2.37, .35, .8, .08, "rust"]];
// Deckenventilator: drei Fluegel aus kurzen Stuecken, damit sie schraeg stehen koennen
const ceilingFan = [[2, 2, 4.35, .6, .6, .75, "*"], ...[20, 140, 260].flatMap((g) => Array.from({ length: 9 }, (_, i) => { const r = .45 + i * .2, a = g * Math.PI / 180; return [2.3 + Math.cos(a) * r - .19, 2.3 + Math.sin(a) * r - .19, 4.3, .38, .38, .06, "*"]; })), [2.05, 2.05, 4.22, .5, .5, .08, "white"]];
// Gitarren an der Wand, im Wechsel elektrisch und akustisch
const guitars = (D) => parts2(D, 1.6).flatMap(([y, w, i]) => { const m = y + w / 2, c = ["*", "rust", "wood"][i % 3]; return [[0, m - .12, 3.95, .12, .24, .2, "dark"], [.06, m - .42, 1.9, .16, .84, .55, c], [.06, m - .33, 2.45, .16, .66, .4, c], ...(i % 3 ? [[.22, m - .15, 2.3, .02, .3, .3, "dark"]] : [[.22, m - .22, 2.05, .02, .44, .6, "white"]]), [.1, m - .08, 2.85, .1, .16, 1.15, "brown"], [.08, m - .13, 4, .12, .26, .35, c]]; });
// Grosse Zimmerpflanze: Stamm und Blaetter in Stufen
const bigPlant = [[.7, .7, 0, .9, .9, .8, "*"], [1.08, 1.08, .8, .14, .14, 1, "brown"], [.2, .7, 1.6, 1.1, .9, .3, "plant"], [1, .2, 1.8, .9, 1.1, .3, "plant"], [1, 1.1, 1.65, 1.2, 1, .3, "plant"], [.45, .5, 2.15, 1.4, 1.4, .35, "plant"], [.8, .8, 2.5, .8, .8, .35, "plant"]];
// Orchideen auf der Fensterbank
const orchids = (D) => [[0, 0, 2.55, .55, D, .08, "dark"], ...parts2(D, .95).flatMap(([y, w, i]) => { const m = y + w / 2; return [[.12, m - .16, 2.63, .32, .32, .32, i % 2 ? "white" : "grey"], [.02, m - .32, 2.95, .5, .64, .08, "plant"], [.25, m - .03, 3.03, .05, .05, .6, "plant"], ...(i % 2 ? [] : [[.2, m - .12, 3.45, .16, .24, .2, "rust"]])]; })];
// Sichtschutz aus waagerechten Holzlatten
const slatFence = (D) => [...parts2(D, 3).map(([y]) => [.04, y, 0, .12, .14, 3.7, "dark"]), [.04, D - .14, 0, .12, .14, 3.7, "dark"], ...Array.from({ length: 9 }, (_, i) => [.16, 0, .15 + i * .4, .08, D, .34, "*"])];
// Senkrechtmarkise: Kasten, Fuehrungen und durchscheinendes Tuch
const zipScreen = (D) => [[0, 0, 0, .25, .2, 4.7, "*"], [.1, .2, .6, .05, D - .4, 3.9, "screen"], [.05, .2, .5, .15, D - .4, .1, "*"], [0, D - .2, 0, .25, .2, 4.7, "*"], [0, 0, 4.5, .35, D, .35, "*"]];
const raisedBed = (D) => [...[[0, 0], [1.75, 0], [0, D - .25], [1.75, D - .25]].map(([x, y]) => [x, y, 0, .25, .25, 2.1, "*"]), ...[.8, 1.22, 1.64].flatMap((z) => [[.05, .25, z, .12, D - .5, .38, "*"], [1.83, .25, z, .12, D - .5, .38, "*"], [.25, .05, z, 1.5, .12, .38, "*"], [.25, D - .17, z, 1.5, .12, .38, "*"]]), [.17, .17, .8, 1.66, D - .34, 1.05, "dark"], ...parts2(D - .6, .8).map(([y, w, i]) => [.6 + i % 2 * .4, .3 + y + .15, 1.85, .45, .45, .3 + i % 3 * .1, "plant"])];
const highChair = [[.2, .1, 0, 1.4, .08, .08, "grey"], [.2, 1.42, 0, 1.4, .08, .08, "grey"], [.35, .1, .08, .1, .08, 1.3, "grey"], [1.4, .1, .08, .1, .08, 1.3, "grey"], [.35, 1.42, .08, .1, .08, 1.3, "grey"], [1.4, 1.42, .08, .1, .08, 1.3, "grey"], [.3, .2, .85, 1.35, 1.2, .1, "*"], [.18, .2, .95, .14, 1.2, .8, "*"], [.06, .2, 1.75, .14, 1.2, .9, "*"], [.3, .06, 1.38, 1.3, .16, .08, "dark"], [.3, 1.38, 1.38, 1.3, .16, .08, "dark"]];
const gasGrill = [[.2, 1.1, 0, 1.4, 2, 1.55, "*"], [1.6, 1.15, .15, .04, .92, 1.1, "grey"], [1.6, 2.12, .15, .04, .92, 1.1, "grey"], [.2, 0, 1.55, 1.4, 1.1, .12, "grey"], [.1, 1.1, 1.55, 1.6, 2, .3, "grey"], ...[1.35, 1.8, 2.25, 2.7].map((y) => [1.7, y, 1.62, .08, .16, .16, "dark"]), [.2, 3.1, 1.55, 1.4, 1.1, .12, "grey"], [.1, 1.1, 1.85, 1.5, 2, .4, "*"], [.1, 1.2, 2.25, 1, 1.8, .3, "*"], [1.6, 1.4, 2, .08, 1.4, .08, "grey"]];

/* ---------- Moebel: Name, Breite, Tiefe, Farbe, Kaesten [x,y,z,b,t,h,Farbe] --
 * Farbe "*" = waehlbare Hauptfarbe, "!" = Lampenschirm: Hauptfarbe, bei Licht in Lichtfarbe.
 * Statt der Kaesten kann eine Funktion stehen, die sie passend zur Laenge baut. Gruppen bestimmen die Auswahl im Editor. */
export const ITEMS = {
  bed: [tr("Doppelbett"), 6.7, 5, "soft", [[0, 0, 0, .5, 5, 2.6, "wood"], [.5, 0, 0, 6.2, 5, 1.1, "*"], [.7, .4, 1.1, 1.5, 1.9, .4, "white"], [.7, 2.7, 1.1, 1.5, 1.9, .4, "white"]]],
  boxspring: [tr("Boxspringbett"), 7, 6, "grey", [[0, 0, .1, .45, 2.96, 1.35, "*"], [0, 3.04, .1, .45, 2.96, 1.35, "*"], [0, 0, 1.49, .45, 2.96, 1.35, "*"], [0, 3.04, 1.49, .45, 2.96, 1.35, "*"], [6.6, .4, 0, .12, .12, .3, "dark"], [6.6, 5.4, 0, .12, .12, .3, "dark"],
    [.45, .1, .3, 6.5, 5.8, .55, "*"], [.45, .1, .87, 6.5, 5.8, .32, "soft"], [.45, .1, 1.19, 6.5, 5.8, .2, "dark"], [.7, .5, 1.39, 1.4, 2, .32, "soft"], [.7, 3.5, 1.39, 1.4, 2, .32, "white"], [3.2, .1, 1.39, 2.9, 5.8, .18, "soft"]]],
  relax: [tr("Schwingsessel mit Hocker"), 4.3, 2.2, "dark", [[.3, 0, 0, 2.1, .16, .12, "dark"], [.3, 2.04, 0, 2.1, .16, .12, "dark"], [2.1, 0, .12, .14, .16, 1.2, "dark"], [2.1, 2.04, .12, .14, .16, 1.2, "dark"], [.5, 0, 1.32, 1.8, .16, .1, "dark"], [.5, 2.04, 1.32, 1.8, .16, .1, "dark"],
    [.55, .22, .7, 1.8, 1.76, .32, "*"], [.35, .22, 1.02, .35, 1.76, .6, "*"], [.18, .22, 1.62, .35, 1.76, .6, "*"], [0, .22, 2.22, .35, 1.76, .5, "*"], [3, .25, 0, .12, .12, .6, "dark"], [3, 1.83, 0, .12, .12, .6, "dark"], [4.1, .25, 0, .12, .12, .6, "dark"], [4.1, 1.83, 0, .12, .12, .6, "dark"], [2.9, .22, .6, 1.4, 1.76, .3, "*"]]],
  fitted: [tr("Einbauschrank mit Holzstreifen"), 2.02, 11.4, "wood", fitted],
  mirrorcase: [tr("Kleiderschrank mit Spiegeln"), 2.01, 8.4, "white", mirrorCase],
  media: [tr("CD- und Bücherwand"), .8, 5.6, "white", (D) => flipY(D, mediaWall(D))],
  fan: [tr("Standventilator"), 1.1, 1.1, "white", [[.1, .1, 0, .9, .9, .1, "*"], [.5, .5, .1, .1, .1, 1.75, "*"], [.42, .12, 1.7, .26, .86, .82, "*"], [.68, .22, 1.8, .03, .66, .62, "grey"], [.71, .46, 2.03, .04, .18, .16, "*"]]],
  curtain: [tr("Vorhang"), .26, 6, "white", curtain],
  single: [tr("Einzelbett"), 6.2, 3, "blue", [[0, 0, 0, 6.2, 3, 1.1, "*"], [.2, .3, 1.1, 1.3, 2.4, .4, "white"]]],
  night: [tr("Nachttisch"), 1.4, 1.4, "wood", [[0, 0, 0, 1.4, 1.4, 1.3, "*"]]],
  wardrobe: [tr("Schrank"), 5, 1.8, "wood", [[0, 0, 0, 2.5, 1.8, 4.4, "*"], [2.5, 0, 0, 2.5, 1.8, 4.4, "*"]]],
  dresser: [tr("Kommode"), 3.2, 1.5, "wood", [[0, 0, 0, 3.2, 1.5, 2.6, "*"]]],
  sofa: [tr("Sofa"), 3, 6, "rust", [[0, 0, 0, 1, 6, 2.1, "*"], [1, 0, 0, 2, 6, 1.1, "*"]]],
  corner: [tr("Ecksofa"), 6, 7, "rust", [[0, 0, 0, 1, 7, 2.1, "*"], [1, 0, 0, 5, 1, 2.1, "*"], [1, 1, 0, 2, 6, 1.1, "*"], [3, 1, 0, 3, 2, 1.1, "*"]]],
  armchair: [tr("Sessel"), 2.6, 2.6, "soft", [[0, 0, 0, .7, 2.6, 2.1, "*"], [.7, 0, 0, 1.9, 2.6, 1.1, "*"]]],
  coffee: [tr("Couchtisch"), 2, 3, "wood", [[0, 0, 0, 2, 3, .8, "*"]]],
  low: [tr("Lowboard"), .8, 4.5, "dark", [[0, 0, 0, .8, 4.5, 1, "*"]]],
  tv: [tr("Fernseher"), .9, 5, "wood", [[0, 0, 0, .9, 5, .9, "*"], [.35, .3, 1.1, .2, 4.4, 2.3, "%"]]],
  tva: [tr("Fernseher mit Ambilight"), .9, 5, "wood", [[0, 0, 0, .9, 5, .9, "*"], [.35, .3, 1.1, .2, 4.4, 2.3, "%"]]],
  tvw: [tr("Fernseher an der Wand"), .2, 4.4, "dark", [[0, 0, 2, .2, 4.4, 2.1, "%"]]],
  tvwa: [tr("Fernseher an der Wand mit Ambilight"), .2, 4.4, "dark", [[0, 0, 2, .2, 4.4, 2.1, "%"]]],
  wshelf: [tr("Wandregal"), .8, 4, "wood", [[0, 0, 2.9, .8, 4, .22, "*"]]],
  desk: [tr("Schreibtisch"), 7, 2.6, "wood", [[.1, .2, 0, .5, 2.2, 1.36, "dark"], [6.4, .2, 0, .5, 2.2, 1.36, "dark"], [0, 0, 1.36, 7, 2.6, .2, "*"], [1.6, .4, 1.56, 3.6, .3, 1.3, "dark"]]],
  desk2: [tr("Kleiner Tisch"), 4, 2.2, "wood", [[.1, .2, 0, .4, 1.8, 1.36, "dark"], [3.5, .2, 0, .4, 1.8, 1.36, "dark"], [0, 0, 1.36, 4, 2.2, .2, "*"]]],
  lift: [tr("Höhenverstellbarer Schreibtisch"), 5.4, 2.6, "wood", liftDesk(false)],
  liftj: [tr("Schreibtisch mit Joysticks"), 5.4, 3.7, "wood", liftDesk(true)],
  gamer: [tr("Gaming-Stuhl"), 2, 2.1, "dark", [[0, .85, .08, 2, .2, .14, "dark"], [.9, 0, .08, .2, 2, .14, "dark"], [.88, .88, .22, .24, .24, .75, "grey"], [.3, .2, .97, 1.4, 1.45, .3, "*"], [.1, .4, 1.55, .2, 1, .1, "dark"], [1.7, .4, 1.55, .2, 1, .1, "dark"], [.14, .8, 1.1, .1, .2, .45, "dark"], [1.76, .8, 1.1, .1, .2, .45, "dark"], [.35, 1.6, 1.2, 1.3, .3, 1.6, "*"], [.5, 1.62, 2.8, 1, .28, .5, "*"], [.6, 1.52, 2.55, .8, .1, .35, "grey"]]],
  showcase: [tr("Vitrinenwand"), 1.45, 14, "white", (D) => flipY(D, showcase(D))],
  cubes: [tr("Würfelregal niedrig"), 1.3, 4.2, "white", cubeRack(1)],
  cubes2: [tr("Würfelregal"), 1.3, 1.4, "white", cubeRack(2)],
  stickvac: [tr("Akkusauger an der Wand"), .75, .8, "white", [[0, .25, 3, .14, .3, .6, "*"], [.14, .12, 3.15, .5, .5, .3, "*"], [.2, .2, 2.75, .36, .36, .4, "rust"], [.28, .32, .75, .12, .12, 2, "grey"], [.15, 0, .55, .3, .8, .2, "*"]]],
  ochair: [tr("Bürostuhl"), 1.8, 1.9, "dark", [[0, 0, 0, 1.8, 1.8, 1.1, "*"], [0, 1.5, 1.1, 1.8, .4, 1.4, "*"]]],
  shelf: [tr("Regal"), 1.6, 5, "wood", [[0, 0, 0, 1.6, .2, 4.4, "*"], [0, 4.8, 0, 1.6, .2, 4.4, "*"], [0, .2, .2, 1.6, 4.6, .2, "*"], [0, .2, 1.8, 1.6, 4.6, .2, "*"], [0, .2, 3.4, 1.6, 4.6, .2, "*"], [.2, .6, .4, 1.1, 1.8, 1, "rust"], [.2, 2, 2, 1.1, 2, 1, "blue"], [.2, .8, 3.6, 1.1, 1.4, .7, "soft"]]],
  heavy: [tr("Lagerregal"), 1.8, 7.5, "dark", [[0, 0, 0, 1.8, 7.5, .3, "*"], [.2, .6, .3, 1.4, 2, 1.1, "wood"], [.2, 3.8, .3, 1.4, 2.4, .9, "rust"], [0, 0, 1.6, 1.8, 7.5, .3, "*"], [.2, 1.4, 1.9, 1.4, 2.6, 1.1, "soft"]]],
  bricks: [tr("Vitrine mit Modellen"), 1.4, 4, "white", [[0, 0, 0, 1.4, 4, 1.2, "*"], [.2, .3, 1.2, .9, .9, .8, "rust"], [.3, 1.5, 1.2, .7, 1, 1.3, "blue"], [.2, 2.8, 1.2, .9, .9, .6, "plant"], [0, 0, 2.7, 1.4, 4, .2, "*"], [.3, .6, 2.9, .7, 1.6, .6, "dark"], [.3, 2.6, 2.9, .8, .8, .9, "wood"]]],
  dtable: [tr("Esstisch"), 5.4, 3.4, "wood", [[2.1, 1.1, 0, 1.2, 1.2, 1.36, "wood"], [0, 0, 1.36, 5.4, 3.4, .2, "*"]]],
  chair: [tr("Stuhl"), 1.3, 1.3, "dark", [[0, 0, 0, 1.3, 1.3, .96, "*"], [0, 0, .96, 1.3, .25, .9, "*"]]],
  stool: [tr("Hocker"), 1.2, 1.2, "dark", [[0, 0, 0, 1.2, 1.2, .96, "*"]]],
  counter: [tr("Küchenzeile"), 6.8, 2, "white", [[0, 0, 0, 6.8, 2, 1.72, "*"], [0, 0, 1.72, 6.8, 2, .16, "wood"]]],
  counter2: [tr("Unterschrank"), 2.4, 2, "white", [[0, 0, 0, 2.4, 2, 1.72, "*"], [0, 0, 1.72, 2.4, 2, .16, "wood"]]],
  stove: [tr("Herd"), 2, 2, "white", [[0, 0, 0, 2, 2, 1.72, "*"], [0, 0, 1.72, 2, 2, .16, "dark"]]],
  fridge: [tr("Kühlschrank"), 2, 2, "white", [[0, 0, 0, 2, 2, 3.8, "*"]]],
  island: [tr("Kücheninsel"), 4.8, 2.6, "white", [[.2, .2, 0, 4.4, 2.2, 1.72, "*"], [0, 0, 1.72, 4.8, 2.6, .16, "wood"]]],
  sinkrow: [tr("Küchenzeile mit Spüle"), 2.02, 9.6, "white", (D) => flipY(D, sinkRow(D))],
  cookrow: [tr("Küchenzeile mit Kochfeld"), 2.1, 4.4, "white", (D) => flipY(D, cookRow(D))],
  tallunit: [tr("Hochschrank mit Kühlschrank"), 2.08, 2, "white", tallUnit],
  ttable: [tr("Massivholztisch"), 7, 3.4, "wood", [[.05, .05, 0, .5, .5, 1.35, "*"], [6.45, .05, 0, .5, .5, 1.35, "*"], [.05, 2.85, 0, .5, .5, 1.35, "*"], [6.45, 2.85, 0, .5, .5, 1.35, "*"], [.3, .2, 1.1, 6.4, .15, .25, "*"], [.3, 3.05, 1.1, 6.4, .15, .25, "*"], [0, 0, 1.35, 7, 3.4, .2, "*"], [3, 1.3, 1.55, .8, .8, .15, "white"], [3.15, 1.45, 1.7, .5, .5, .1, "rust"]]],
  shell: [tr("Schalenstuhl"), 1.62, 1.8, "white", shell],
  bench: [tr("Holzbank"), 1.3, 5.4, "wood", (D) => [[.1, .1, 0, 1.1, .3, .95, "*"], [.1, D - .4, 0, 1.1, .3, .95, "*"], [.2, .4, .7, .15, D - .8, .25, "*"], [0, 0, .95, 1.3, D, .17, "*"]]],
  woodsofa: [tr("Ledersofa mit Holzgestell"), 3, 6.9, "brown", woodSofa],
  lowbooks: [tr("Bücherregal halbhoch"), 1.1, 9, "white", lowBooks],
  glasscase: [tr("Hochschrank mit Glastüren"), 1.37, 2, "white", glassCase],
  cfan: [tr("Deckenventilator"), 4.6, 4.6, "dark", ceilingFan],
  guitars: [tr("Gitarren an der Wand"), .24, 4.8, "blue", guitars],
  picture: [tr("Bild"), .08, 2.2, "dark", (D) => [[0, 0, 2.6, .06, D, 1.5, "*"], [.06, D * .18, 2.6 + .25, .02, D * .3, 1, "soft"], [.06, D * .6, 2.6 + .25, .02, D * .2, .6, "grey"]]],
  bigplant: [tr("Große Zimmerpflanze"), 2.2, 2.2, "grey", bigPlant],
  orchids: [tr("Orchideen auf der Fensterbank"), .55, 5.6, "white", orchids],
  guestwc: [tr("Vorwand mit WC und Waschbecken"), 2.16, 4.6, "white", guestWc],
  wallwc: [tr("Wand-WC"), 1.62, 1.24, "white", [[0, 0, 1.6, .03, .6, .4, "white"], [0, 0, .5, 1.6, 1.2, .55, "*"], [.15, .1, 1.05, 1.35, 1, .06, "*"], [.4, .3, 1.11, .85, .6, .02, "glass"], [.02, 0, 1.05, .1, 1.2, 1, "*"]]],
  tub: [tr("Badewanne"), 6.4, 3, "white", [[0, 0, 0, 6.4, 3, 1.2, "*"], [.4, .4, 1.2, 5.6, 2.2, .05, "blue"]]],
  tubt: [tr("Badewanne gefliest"), 6, 2.7, "stone", [[0, 0, 0, 6, 2.7, 1.15, "*"], [.12, .12, 1.15, 5.76, .3, .1, "white"], [.12, .42, 1.15, .4, 1.86, .1, "white"], [.52, .42, 1.15, 4.96, 1.86, .03, "glass"], [5.48, .42, 1.15, .4, 1.86, .1, "white"], [.12, 2.28, 1.15, 5.76, .3, .1, "white"], [2.8, 0, 1.8, .3, .1, .3, "grey"], [3.1, .3, 1.25, .8, 2.1, .1, "wood"]]],
  walkin: [tr("Begehbare Dusche"), 4.4, 4, "stone", [[0, 0, 0, 4.4, 4, .06, "*"], [0, 0, .06, 4.4, .4, 4.3, "*"], [1.8, 2, .06, .5, .5, .02, "grey"], [0, 2.1, 1.8, .1, .3, .3, "grey"], [0, 2.2, 2.2, .06, .08, 1.9, "grey"], [0, 2.2, 4.1, 1.2, .08, .06, "grey"], [.9, 1.95, 4.02, .6, .6, .08, "grey"]]],
  bath2: [tr("Doppelwaschtisch mit Spiegeln"), 2.25, 7, "white", twinBasin],
  bath2n: [tr("Doppelwaschtisch ohne Spiegel"), 2.25, 7, "white", twinBasinPlain],
  towel: [tr("Handtuchheizkörper"), .26, 2.02, "white", towelRail()],
  tallbath: [tr("Badhochschrank"), 1.14, 1.4, "white", [[.1, .1, 0, .1, .1, .35, "grey"], [.9, .1, 0, .1, .1, .35, "grey"], [.1, 1.2, 0, .1, .1, .35, "grey"], [.9, 1.2, 0, .1, .1, .35, "grey"], [0, 0, .35, 1.1, 1.4, 3.6, "*"], [1.1, .35, 1.2, .04, .7, .6, "mirror"], [1.1, .35, 2.7, .04, .7, .6, "mirror"]]],
  shower: [tr("Dusche"), 3, 3, "blue", [[0, 0, 0, 3, 3, .3, "white"], [0, 0, .3, .12, 3, 3.9, "*"], [.12, 0, .3, 2.88, .12, 3.9, "*"]]],
  vanity: [tr("Waschtisch"), 1.8, 2.8, "wood", [[0, 0, 0, 1.8, 2.8, 1.6, "*"], [0, 0, 1.6, 1.8, 2.8, .2, "white"]]],
  basin: [tr("Waschbecken"), 2.4, 1.6, "white", [[0, 0, 1.4, 2.4, 1.6, .6, "*"]]],
  toilet: [tr("Toilette"), 3, 2, "white", [[0, 0, 0, .8, 2, 2.6, "*"], [.8, .2, 0, 2.2, 1.6, 1.1, "*"]]],
  stairs: [tr("Treppe"), 3, 10, "wood", stairs],
  cabinbed: [tr("Hochbett mit Schränken"), 3.35, 7.2, "white", cabinBed],
  cubesteps: [tr("Stufen aus Regalwürfeln"), 2.8, 1.4, "white", cubeSteps],
  tvpanel: [tr("Lamellenwand mit Fernseher"), 1, 4.4, "white", tvPanel],
  cordsofa: [tr("Kordsofa"), 3.15, 6.6, "grey", cordSofa],
  cornershelf: [tr("Eckborde mit Modellen"), 1, 1, "white", cornerShelf],
  soundbar: [tr("Soundbar"), .4, 3.8, "dark", [[0, 0, 0, .4, 3.8, .29, "*"], [.4, .1, .05, .01, 3.6, .19, "grey"]]],
  speaker: [tr("Regallautsprecher"), .5, .36, "white", [[0, 0, 0, .5, .36, 1.03, "*"], [.5, .03, .05, .01, .3, .84, "soft"]]],
  ballspk: [tr("Kleiner Lautsprecher"), .34, .34, "white", [[.04, .04, 0, .26, .26, .05, "soft"], [0, 0, .05, .34, .34, .2, "*"], [.04, .04, .25, .26, .26, .04, "dark"]]],
  framespk: [tr("Bild mit Lautsprecher"), .2, 1.36, "white", [[0, 0, 2.3, .2, 1.36, 1.9, "*"], [.2, .1, 2.4, .01, 1.16, 1.7, "soft"], [.21, .3, 2.7, .01, .76, .76, "blue"], [.21, .5, 3.2, .01, .5, .7, "rust"]]],
  floorspk: [tr("Standlautsprecher"), .9, .8, "dark", [[0, 0, 0, .9, .8, .1, "dark"], [.06, .06, .1, .78, .68, 3.2, "*"], [.84, .14, .3, .01, .52, 2.8, "grey"]]],
  subwoofer: [tr("Subwoofer"), .52, 1.3, "dark", [[0, 0, 0, .52, 1.3, 1.3, "*"], [.52, .3, .3, .01, .7, .7, "grey"]]],
  towerfan: [tr("Turmventilator"), .9, .9, "white", towerFan],
  loft: [tr("Hochbett mit Regal"), 6.2, 3.12, "blue", loftBed],
  dish: [tr("Geschirrspüler"), 2, 2, "white", [[0, 0, 0, 2, 2, 1.8, "*"], [.15, 2, 1.4, 1.7, .05, .28, "dark"]]],
  washer: [tr("Waschmaschine"), 2, 2, "white", [[0, 0, 0, 2, 2, 1.8, "*"], [.4, 2, .4, 1.2, .05, 1, "blue"]]],
  shoes: [tr("Schuhregal"), 1.18, 3.4, "wood", shoeRack],
  wpanel: [tr("Wandpaneel mit Tablet"), .16, 3.2, "grey", (D) => flipY(D, wallPanel(D))],
  coat: [tr("Garderobe"), 1, 5, "wood", [[0, 0, 0, 1, 5, 1.2, "*"], [0, 0, 3.2, .8, 5, .3, "*"]]],
  rug: [tr("Teppich"), 3, 6, "rust", [[0, 0, 0, 3, 6, .08, "*"]]],
  rug2: [tr("Teppich quadratisch"), 3.6, 3.6, "soft", [[0, 0, 0, 3.6, 3.6, .08, "*"]]],
  mat: [tr("Fußmatte"), 2.6, 3.2, "dark", [[0, 0, 0, 2.6, 3.2, .1, "*"]]],
  lamp: [tr("Stehlampe"), .9, .9, "soft", [[.1, .1, 0, .7, .7, .1, "dark"], [.4, .4, .1, .1, .1, 3.5, "dark"], [0, 0, 3.6, .9, .9, .8, "!"]]],
  tlamp: [tr("Tischlampe"), .9, .9, "soft", [[.25, .25, 0, .4, .4, .12, "dark"], [.38, .38, .12, .14, .14, .5, "dark"], [0, 0, .6, .9, .9, .65, "!"]]],
  pend: [tr("Hängeleuchte"), 1.4, 1.4, "dark", [[.67, .67, 4.2, .06, .06, 1, "dark"], [0, 0, 3.6, 1.4, 1.4, .6, "!"]]],
  wlamp: [tr("Wandleuchte"), .6, .8, "white", [[0, .2, 3, .12, .4, .6, "dark"], [.12, 0, 2.95, .48, .8, .7, "!"]]],
  fairy: [tr("Lichterkette"), .18, 5, "soft", fairy],
  strip: [tr("LED-Streifen"), .16, 5, "white", (D) => [[0, 0, 4.75, .16, D, .16, "!"]]],
  cube: [tr("Leuchtwürfel"), 1.3, 1.3, "white", [[0, 0, 0, 1.3, 1.3, 1.3, "!"]]],
  candle: [tr("Kerzen"), 1, .8, "white", [[0, .3, 0, .3, .3, .75, "*"], [.1, .4, .75, .1, .1, .2, "!"], [.6, 0, 0, .3, .3, .5, "*"], [.7, .1, .5, .1, .1, .2, "!"], [.6, .5, 0, .3, .3, .3, "*"], [.7, .6, .3, .1, .1, .2, "!"]]],
  lantern: [tr("Laterne"), .9, .9, "white", [[0, 0, 0, .9, .9, .14, "dark"], [.1, .1, .14, .7, .7, .95, "!"], [0, 0, 1.09, .9, .9, .14, "dark"], [.3, .3, 1.23, .3, .3, .14, "dark"]]],
  ceil: [tr("Deckenleuchte flach"), 2, 2, "white", [[0, 0, 4.75, 2, 2, .2, "!"]]],
  spot: [tr("Deckenstrahler"), 3, .5, "dark", [[0, .15, 4.85, 3, .2, .1, "dark"], [.1, 0, 4.4, .5, .5, .45, "!"], [1.25, 0, 4.4, .5, .5, .45, "!"], [2.4, 0, 4.4, .5, .5, .45, "!"]]],
  spot2: [tr("Deckenstrahler zweiflammig"), 1.7, .5, "white", [[0, .15, 4.85, 1.7, .2, .1, "white"], [.15, 0, 4.4, .45, .45, .45, "!"], [1.1, 0, 4.4, .45, .45, .45, "!"]]],
  lpanel: [tr("Deckenpanel länglich"), 4, 1.1, "white", [[0, 0, 4.85, 4, 1.1, .12, "dark"], [.14, .14, 4.97, 3.72, .82, .03, "!"]]],
  qpanel: [tr("Deckenpanel quadratisch"), 1.4, 1.4, "white", [[0, 0, 4.85, 1.4, 1.4, .12, "grey"], [.1, .1, 4.97, 1.2, 1.2, .03, "!"]]],
  pendbar: [tr("Pendelleuchte länglich"), 4, .35, "white", [[1.4, .02, 5, 1.2, .3, .18, "dark"], [1.55, .15, 3.8, .03, .03, 1.2, "dark"], [2.42, .15, 3.8, .03, .03, 1.2, "dark"], [.05, .05, 3.42, 3.9, .25, .1, "!"], [0, 0, 3.52, 4, .35, .28, "dark"]]],
  dlamp: [tr("Schreibtischlampe"), 1.4, .7, "soft", [[0, .1, 0, .5, .5, .1, "dark"], [.2, .3, .1, .1, .1, 1.1, "dark"], [.2, .3, 1.2, .8, .1, .1, "dark"], [.85, .1, .9, .5, .5, .3, "!"]]],
  tube: [tr("Lichtsäule"), .7, .7, "white", [[0, 0, 0, .7, .7, .15, "dark"], [.1, .1, .15, .5, .5, 3.9, "!"]]],
  books: [tr("Bücherregal"), 1.4, 4, "wood", bookshelf],
  plant: [tr("Pflanze"), 1.4, 1.4, "rust", [[.1, .1, 0, 1.2, 1.2, 1, "*"], [0, 0, 1, 1.4, 1.4, 1.2, "plant"]]],
  toys: [tr("Spielzeugkiste"), 1.6, 1.6, "rust", [[0, 0, 0, 1.6, 1.6, .9, "*"]]],
  piano: [tr("Klavier"), 5, 1.8, "dark", [[0, 0, 0, 5, .9, 3.2, "*"], [0, .9, 1.4, 5, .9, .4, "*"], [.3, 1, 1.8, 4.4, .6, .06, "white"]]],
  xmas: [tr("Weihnachtsbaum"), 2.4, 2.4, "plant", [[1, 1, 0, .4, .4, .6, "wood"], [0, 0, .6, 2.4, 2.4, 1.1, "*"], [.4, .4, 1.7, 1.6, 1.6, 1.1, "*"], [.8, .8, 2.8, .8, .8, 1, "*"],
    [2.4, .3, .8, .1, .16, .16, "!"], [2.4, 1.5, 1.2, .1, .16, .16, "!"], [.4, 2.4, 1.2, .16, .1, .16, "!"], [1.6, 2.4, .8, .16, .1, .16, "!"], [2, .8, 1.9, .1, .16, .16, "!"], [2, 1.6, 2.3, .1, .16, .16, "!"], [.8, 2, 2.3, .16, .1, .16, "!"], [1.5, 2, 1.9, .16, .1, .16, "!"], [1.05, 1.05, 3.8, .3, .3, .3, "!"]]],
  server: [tr("Netzwerkschrank"), 3.05, 3, "dark", [[0, 0, 0, 3, 3, 4.2, "*"], [3, .4, .8, .05, 2.2, .3, "blue"], [3, .4, 1.8, .05, 2.2, .3, "blue"]]],
  fuse: [tr("Sicherungskasten"), .5, 2.4, "white", [[0, 0, 1.2, .5, 2.4, 3, "*"]]],
  crate: [tr("Kiste"), 2.8, 1.4, "wood", [[0, 0, 0, 2.8, 1.4, 2.4, "*"]]],
  part: [tr("Trennwand"), .35, 4, "white", [[0, 0, 0, .35, 4, 5.2, "*"]]],          // Laenge einstellbar (l)
  half: [tr("Halbhohe Wand"), .35, 4, "white", [[0, 0, 0, .35, 4, 1.6, "*"]]],
  pillar: [tr("Säule"), 1, 1, "white", [[0, 0, 0, 1, 1, 5.2, "*"]]],
  leaf: [tr("Türblatt"), .3, 3.2, "wood", [[0, 0, 0, .3, 3.2, 4, "*"]]],
  gtable: [tr("Gartentisch"), 2.8, 2.6, "wood", [[0, 0, 0, 2.8, 2.6, 1.3, "*"]]],
  gchair: [tr("Gartensessel"), 1.4, 1.6, "soft", [[0, 0, 0, 1.4, 1.6, 1, "*"]]],
  grill: [tr("Grill"), 1.8, 1.2, "dark", [[.2, .2, 0, 1.4, .8, 1.2, "white"], [0, 0, 1.2, 1.8, 1.2, .8, "*"]]],
  glasstable: [tr("Gartentisch mit Glasplatte"), 5, 3, "grey", [[0, 0, 0, .28, .28, 1.35, "*"], [4.72, 0, 0, .28, .28, 1.35, "*"], [0, 2.72, 0, .28, .28, 1.35, "*"], [4.72, 2.72, 0, .28, .28, 1.35, "*"], [0, 0, 1.35, 5, 3, .16, "*"], [.18, .18, 1.51, 2.26, 2.64, .02, "dark"], [2.56, .18, 1.51, 2.26, 2.64, .02, "dark"]]],
  highchair: [tr("Hochlehner"), 1.7, 1.6, "dark", highChair],
  gasgrill: [tr("Gasgrill"), 1.78, 4.2, "dark", gasGrill],
  raisedbed: [tr("Hochbeet"), 2, 4, "brown", raisedBed],
  battery: [tr("Batteriespeicher"), 1, 1.6, "grey", [[0, 0, 0, .95, 1.6, .55, "*"], [0, 0, .58, .95, 1.6, .55, "*"], [0, 0, 1.16, .95, 1.6, .55, "*"], [0, 0, 1.74, .95, 1.6, .75, "*"], [.95, .55, 2.15, .02, .5, .1, "plant"]]],
  slatfence: [tr("Sichtschutz aus Holz"), .24, 8, "brown", slatFence],
  zipscreen: [tr("Senkrechtmarkise"), .35, 10, "dark", zipScreen],
  pergola: [tr("Pergola mit Lamellen"), 8, 20, "dark", pergola],      // 2,4 x 6 m
  panel: [tr("Solarmodul"), 3.6, 3.6, "panel", [[0, 0, .2, 3.6, 3.6, .4, "*"]]],
  /* Flachdach: PV-Reihe aus liegenden Modulen (gezeichnet von pvRow), Ablauf im Kiesbett, Luefterrohr */
  pvrow: [tr("PV-Reihe, geneigt"), 3.8, 11.74, "dark", (D) => [[0, 0, .3, 3.8, D, 1.1, "*"]]],
  gully: [tr("Dachablauf im Kies"), 3, 3, "white", [[0, 0, 0, 3, 3, .06, "stone"], [1, 1, .06, 1, 1, .1, "*"], [1.3, 1.3, .16, .4, .4, .02, "grey"]]],
  vent: [tr("Lüfterrohr"), .7, .7, "dark", [[.1, .1, 0, .5, .5, .75, "*"], [0, 0, .75, .7, .7, .14, "*"]]],
  bike: [tr("Fahrrad"), .5, 5.4, "blue", [[0, 0, 0, .5, 1.7, 1.7, "dark"], [0, 3.7, 0, .5, 1.7, 1.7, "dark"], [.1, 1.2, 1, .3, 3, .5, "*"], [.1, 1.8, 1.5, .3, .8, .7, "dark"]]],
  car: [tr("Auto"), 6, 13, "blue", [[0, 0, .3, 6, 13, 1.7, "*"], [.4, 3.6, 2, 5.2, 6, 1.6, "dark"]]],
  tree: [tr("Baum"), 2.6, 2.6, "plant", [[1, 1, 0, .6, .6, 1.8, "wood"], [0, 0, 1.8, 2.6, 2.6, 2.6, "*"]]],
  ...PACK, ...PACK_BATH, ...PACK_LAMPS,             // Moebelpaket und weitere Leuchten, siehe paket.js
};
export const LONG = ["part", "half", "books", "fairy", "strip", "stairs", "fitted", "mirrorcase", "media", "curtain", "showcase", "cubes", "cubes2", "cabinbed", "tvpanel", "cordsofa", "bath2", "bath2n", "shoes", "wpanel", "sinkrow", "cookrow", "tallunit", "bench", "woodsofa", "lowbooks", "glasscase", "guitars", "picture", "orchids", "guestwc", "raisedbed", "slatfence", "zipscreen", "pvrow", ...PACK_LONG];      // Moebel mit einstellbarer Laenge
/* Fernseher: "%" ist der Bildschirm. it.v = woran man erkennt, dass er laeuft. Mit Ambilight ist die Lampe (it.e)
 * Teil des Moebels: Das Licht erscheint hinter dem Bildschirm in ihrer Farbe. */
export const TVS = ["tv", "tva", "tvw", "tvwa"], AMBI = ["tva", "tvwa"];
/* Moebel mit eingebauter Lampe (it.e). Bei der Pergola steht in it.v der Antrieb der Lamellen: 0 % = zu, 100 % = offen */
export const LAMPED = [...AMBI, "pergola", "cabinbed", "tvpanel"];
const LEDS = ["cabinbed", "tvpanel"], SCREENS = [...TVS, "tvpanel"];      // Moebel mit senkrechten LED-Streifen; alles mit Bildschirm
/* Lautsprecher: it.v = Mediengeraet. Laeuft dort etwas, steht ein Notenzeichen darueber; Antippen oeffnet die Steuerung */
export const SPEAKERS = ["soundbar", "speaker", "ballspk", "framespk", "floorspk", "subwoofer"];
// Passendes Moebel zu einem echten Geraet, nach Modell und Name
const SPK = [[/\b(arc|beam|ray|playbar|playbase)\b|soundbar/, "soundbar"], [/frame|bild/, "framespk"], [/\bsub\b|subwoofer/, "subwoofer"], [/homepod|nest|echo|\bdot\b|roam|mini/, "ballspk"], [/stand|floor|tower/, "floorspk"]];
export const guessSpeaker = (name) => (SPK.find(([re]) => re.test(String(name).toLowerCase())) || [0, "speaker"])[1];
export const WALLISH = ["part", "half", "pillar"];                    // werden in der Hausansicht niedriger
export const LIGHTS = ["lamp", "tube", "tlamp", "dlamp", "pend", "pendbar", "ceil", "lpanel", "qpanel", "spot", "spot2", "wlamp", "fairy", "strip", "cube", "candle", "lantern", "xmas", ...Object.keys(PACK_LAMPS)];
export const CEILING = ["pend", "pendbar", "ceil", "lpanel", "qpanel", "spot", "spot2", "cfan", "filament", "pend3", "spot1", "downl", "track"];                      // haengen von der Decke
export const ALOFT = ["ceil", "lpanel", "qpanel", "spot", "spot2", "cfan", "spot1", "downl", "track"];                                // direkt unter der Decke, im Bild ueber allem
// Feste Lichtfarben; ohne Angabe leuchtet die Leuchte wie die Lampe in Home Assistant
export const GLOWS = { warm: [tr("Warmweiß"), [255, 180, 90]], neutral: [tr("Neutralweiß"), [255, 226, 180]], kalt: [tr("Kaltweiß"), [205, 226, 255]], rot: [tr("Rot"), [255, 70, 60]], orange: [tr("Orange"), [255, 130, 30]], gruen: [tr("Grün"), [80, 220, 110]], tuerkis: [tr("Türkis"), [60, 215, 215]], blau: [tr("Blau"), [70, 120, 255]], violett: [tr("Violett"), [165, 85, 255]], pink: [tr("Pink"), [255, 90, 180]] };
/* Zu einer echten Lampe die passende Leuchte vorschlagen, nach Name und Symbol */
const GUESS = [[/ambi/, "tva"], [/baum|tree/, "xmas"], [/kette|string[ -]light/, "fairy"], [/strip|led|leiste|stripe|fernseh|tv|regal|shelf/, "strip"], [/schreib|desk[ -]lamp/, "dlamp"], [/steh|floor[ -]lamp|standing/, "lamp"], [/strahler|spot/, "spot"], [/h(ä|ae)nge|pendel|pendant|chandelier/, "pend"],
  [/decke|ceiling|haupt/, "ceil"], [/wand|spiegel|wall|vanity/, "wlamp"], [/tisch|nacht|table|bedside|lamps?$/, "tlamp"], [/kerze|candle/, "candle"], [/laterne|lantern/, "lantern"]];
export const guessLight = (name, icon, model) => guessModel(model) || (GUESS.find(([re]) => re.test(name.toLowerCase())) || GUESS.find(([re]) => re.test(icon || "")) || [0, isFilament(model) ? "filament" : "lamp"])[1];
export const HUNG = ["wlamp", "fairy", "strip", "curtain", "towel", "wpanel", "stickvac", "guitars", "picture", "orchids", "framespk", "mirlamp", "outwall", "mirror", "handbasin", "handtowel"];                      // haengen an der Wand
export const ONTOP = ["tlamp", "dlamp", "candle", "pend", "pendbar", "soundbar", "speaker", "ballspk", "filament", "pend3", "tstick", "lbar", "lbarh", "globe", "portable"];                     // stehen auf Moebeln oder haengen darueber
const boxesOf = (t, D = ITEMS[t][2], it) => typeof ITEMS[t][4] === "function" ? ITEMS[t][4](D, it) : ITEMS[t][4];
export const ITEM_GROUPS = {
  "Wände und Treppen": ["part", "half", "pillar", "stairs"],
  Wohnen: ["sofa", "woodsofa", "cordsofa", "corner", "armchair", "relax", "coffee", "tv", "tva", "tvw", "tvwa", "tvpanel", "low", "books", "lowbooks", "glasscase", "shelf", "wshelf", "media", "cubes", "cubes2", "showcase", "cornershelf", "bricks", "piano", "xmas"],
  "Skandinavische Möbel": Object.keys(PACK),
  Schlafen: ["bed", "boxspring", "single", "loft", "cabinbed", "cubesteps", "night", "wardrobe", "fitted", "mirrorcase", "dresser", "toys"],
  Arbeiten: ["desk", "desk2", "lift", "liftj", "ochair", "gamer", "showcase", "server"],
  "Küche und Essen": ["sinkrow", "cookrow", "tallunit", "counter", "counter2", "worktop", "wallcab", "dish", "stove", "fridge", "island", "dtable", "ttable", "chair", "shell", "bench", "stool"],
  Bad: ["tub", "tubt", "shower", "walkin", "vanity", "bath2", "bath2n", "basin", "toilet", "wallwc", "guestwc", "towel", "tallbath", "washer", ...Object.keys(PACK_BATH)],
  "Flur und Lager": ["coat", "shoes", "wpanel", "mirrorcase", "stickvac", "heavy", "crate", "fuse", "mat", "leaf"],
  Licht: LIGHTS,
  Lautsprecher: SPEAKERS,
  Deko: ["rug", "rug2", "plant", "bigplant", "orchids", "picture", "guitars", "curtain", "fan", "towerfan", "cfan"],
  Draußen: ["gtable", "glasstable", "gchair", "highchair", "grill", "gasgrill", "raisedbed", "slatfence", "zipscreen", "battery", "lantern", "pergola", "tree", "bike", "car", "panel", "pvrow", "gully", "vent"],
};
export const COLORS = { wood: tr("Holz"), white: tr("Weiß"), soft: tr("Leinen"), rust: tr("Ziegel"), brown: tr("Dunkelbraun"), blue: tr("Blau"), plant: tr("Grün"), grey: tr("Grau"), stone: tr("Beige Fliesen"), dark: tr("Dunkel"), oak: tr("Helle Eiche"), black: tr("Schwarz"), concrete: tr("Beton"), sage: tr("Salbei"), navy: tr("Dunkelblau"), mustard: tr("Senfgelb") };
// Boden: Name, Muster (1 = Dielen, 2 = Fliesen, 3 = Dielen mit versetzten Stoessen und Maserung, 4 = Gruendach, 0 = glatt). Farben stehen im CSS (--fl-...).
export const FLOORS = { holz: [tr("Holz"), 1], hell: [tr("Helles Holz"), 1], eiche: [tr("Graue Eiche"), 3], dunkel: [tr("Dunkles Holz"), 1], fliese: [tr("Helle Fliesen"), 2], sand: [tr("Beige Fliesen"), 2], anthrazit: [tr("Dunkle Fliesen"), 2], teppich: [tr("Teppichboden"), 0], deck: [tr("Terrassendielen"), 1], rasen: [tr("Rasen"), 0], gruendach: [tr("Gründach mit Kiesrand"), 4] };
export const WALLS = { creme: tr("Creme"), weiss: tr("Weiß"), grau: tr("Grau"), salbei: tr("Salbei"), himmel: tr("Himmelblau"), rose: tr("Rosé"), ocker: tr("Ocker"), keine: tr("Keine Wände (im Freien)") };
// Oeffnungen in der Wand: Name, Breite, unten, oben, Art der Fuellung, Farbe (Tuerblatt oder Rahmen)
export const OPS = { win: [tr("Fenster"), 4, 1.9, 4.6, "glass", "white"], french: [tr("Balkontür"), 11 / 3, 0, 4.7, "glass", "white"], exit: [tr("Haustür"), 8 / 3, 0, 4.4, "wood", "wood"], door: [tr("Zimmertür"), 2, 0, 4.2, "white", "white"], gap: [tr("Durchgang"), 3, 0, 4.4, "none", "white"], rad: [tr("Heizkörper"), 8 / 3, .63, 2.3, "rad", "white"] };
// Haushaltsgeraete, die ihren Zustand im Bild zeigen koennen (it.e = Zustandssensor, "-" = nicht)
export const MACHINES = { washer: /wasch|wash|trockn|dry/i, dish: /geschirr|sp(ü|ue)l|dish/i, stove: /herd|ofen|oven|hob|kochfeld|stove|cooktop/i };
/* Standardmasse fuer das ganze Haus: { win: { w, h, u, c, n }, ... } in Metern, siehe Einstellungen.
 * Sie gelten ueberall, wo ein Fenster oder eine Tuer keine eigene Angabe hat. */
let STD = {};
export const setStd = (v) => { STD = v || {}; };
export const opWidth = (t) => (STD[t]?.w ? STD[t].w / UNIT : OPS[t][1]);
export const STD_KINDS = ["win", "french", "door", "exit"];
export function stdOf(t) { const [, w, lo, hi] = OPS[t], s = STD[t] || {}; return { w: tenth(w * UNIT), u: tenth(lo * VUNIT), h: tenth((hi - lo) * VUNIT), c: "", n: 0, ...s }; }
// Fluegel eines Fensters: eigene Angabe (op.n) oder nach der Breite
export const panesOf = (op, w = op.w || opWidth(op.t)) => OPS[op.t][4] !== "glass" ? 1 : op.n || (w < 3.4 ? 1 : w < 6.4 ? 2 : 3);
/* Oeffnungsrichtung. Anschlag links oder rechts, so wie man die Tuer im Bild sieht (op.s),
 * op.v = 1: oeffnet nach aussen. Vom Flur aus gehen Zimmertueren von allein in das Zimmer. */
export const swingOf = (op, l, q) => ({ side: op.s || (q.ax === "x" ? "l" : "r"), out: op.v != null ? !!op.v : !!l.hall && op.t === "door" });
export const SHAPES = { "": tr("Rechteck"), l: tr("L-Form"), t: tr("T-Form"), u: tr("U-Form"), z: tr("Z-Form"), f: tr("Flur-Form") };
export const HEIGHTS = { hoch: tr("Hoch"), niedrig: tr("Niedrig"), keine: tr("Offen") };

/* ---------- Vorlagen: passen sich nach Name oder Symbol des Raums an ------- */
const I = (t, x, y, r = 0, c) => ({ t, x, y, r, ...(c ? { c } : {}) });
export const TEMPLATES = {
  bed: [tr("Schlafzimmer"), [I("bed", .4, 2.6)]],
  sofa: [tr("Wohnzimmer"), [I("sofa", .5, 2), I("coffee", 5, 3.6), I("low", 8.6, 3)]],
  desk: [tr("Büro"), [I("desk", 1, .5), I("ochair", 3.6, 4)]],
  kids: [tr("Kinderzimmer"), [I("single", .5, .6, 1), I("dresser", 6, .5), I("toys", 5.5, 5)]],
  kitchen: [tr("Küche"), [I("fridge", .4, .4), I("counter", 2.4, .4), I("island", 3.2, 4.8)]],
  table: [tr("Esszimmer"), [I("dtable", 2.6, 3.6), I("stool", 1.2, 4.7), I("stool", 4.7, 2.2), I("stool", 8.2, 4.7), I("stool", 4.7, 7.2)]],
  bath: [tr("Badezimmer"), [I("tub", .6, .6), I("vanity", .5, 6)]],
  wc: ["WC", [I("toilet", .5, 3.6), I("basin", 6, .5)]],
  hall: [tr("Flur"), [I("coat", .4, 1.6), I("rug", 3.6, 2.4)]],
  shelf: [tr("Abstellraum"), [I("heavy", .5, 1)]],
  rack: [tr("Technik"), [I("server", 1, 1)]],
  terrace: [tr("Balkon oder Terrasse"), [I("gtable", 3.6, 3.8), I("gchair", 1.4, 4.2), I("gchair", 7.2, 4.2), I("plant", .9, .9), I("plant", 7.7, .9)]],
  solar: [tr("Solaranlage"), [I("panel", 1, 1), I("panel", 5.2, 1), I("panel", 1, 5.2), I("panel", 5.2, 5.2)]],
  bikes: [tr("Schuppen"), [I("bike", 1.4, 1), I("bike", 3.6, 1, 0, "rust"), I("crate", 6.4, .5)]],
  door: [tr("Eingang"), [I("leaf", .4, 3.2), I("mat", 2.2, 3.2), I("plant", .7, 7.3)]],
  plain: [tr("Leer"), []],
  /* Raeume nach Fotos. Dritter Wert: Groesse, fuer die sie gedacht sind (in anderen Raeumen ruecken die Moebel mit), Boden und Wandfarbe */
  bed2: [tr("Schlafzimmer mit Einbauschrank"), [{ ...I("fitted", 0, 1.4), l: 11.4 }, { ...I("curtain", 3.4, 0, 1), l: 5.4 }, I("fan", 2.7, .5), I("boxspring", 5, 2.2, 2), I("relax", 6.2, 9, 2), { ...I("media", 6.4, 12.4, 3), l: 5.6 }], { w: 12, d: 13.2, floor: "eiche", wall: "weiss" }],
  desk2: [tr("Büro mit Vitrinenwand"), [{ ...I("showcase", 0, .2), l: 12 }, { ...I("showcase", 0, 12.55, 3), l: 1.8 }, { ...I("curtain", 2.2, 0, 1), l: 9 }, I("liftj", 1.7, 4.6, 2), I("gamer", 3.4, 2.4, 2), { ...I("cubes2", 10.7, 7.6, 2), l: 1.4 }, I("stickvac", 11.25, 5.4, 2)], { w: 12, d: 14, floor: "eiche", wall: "weiss" }],
  bath2: [tr("Bad mit Dusche und Wanne"), [I("washer", 0, .2, 3, "dark"), { ...I("bath2", 0, 2.7), l: 7 }, I("tubt", 6.8, 0, 1), { ...I("part", 5.1, 6.05, 1, "stone"), l: 4.4, ih: 2.1 }, I("walkin", 5.1, 6.4, 2), I("towel", 6, 10.45, 1), I("tallbath", 7.9, 13.3, 3)], { w: 9.5, d: 14.5, floor: "sand", wall: "weiss" }],
  hall2: [tr("Flur mit Spiegelschrank"), [{ ...I("shoes", 0, .4), l: 3.4 }, { ...I("wpanel", 0, .5), l: 3.2 }, { ...I("mirrorcase", 0, 7.4), l: 8.4 }, I("mat", 3.4, .4, 1)], { w: 7, d: 16, floor: "eiche", wall: "weiss" }],
  kitchen2: [tr("Küche in L-Form"), [{ ...I("sinkrow", 0, 0, 1), l: 9.6 }, { ...I("orchids", 2.6, 0, 1), l: 5.6 }, { ...I("cookrow", 9.9, 2.1, 2), l: 4.4 }, I("tallunit", 9.92, 6.6, 2), I("lpanel", 3.6, 4.4), { ...I("picture", 0, 2.3), l: 1.5 }], { w: 12, d: 10, floor: "eiche", wall: "weiss" }],
  dining2: [tr("Esszimmer mit Holztisch"), [{ ...I("guitars", 0, 3), l: 4.8 }, { ...I("bench", .1, 2.6), l: 5.4 }, I("ttable", 4, 4.4), I("shell", 4.5, 2.7, 1), I("shell", 6.9, 2.7, 1), I("shell", 4.5, 7.9, 3), I("shell", 6.9, 7.9, 3), I("shell", 2.6, 5.2), I("shell", 10.9, 5.2, 2), I("pendbar", 5.5, 5.9)], { w: 13.5, d: 11.5, floor: "eiche", wall: "weiss" }],
  sofa2: [tr("Wohnzimmer mit Ledersofas"), [{ ...I("woodsofa", .3, .4, 1), l: 5 }, { ...I("woodsofa", 6.4, 1.6, 2), l: 6.9 }, I("coffee", 2.6, 4.6), I("bigplant", .4, 7), I("lamp", 5.6, .3), { ...I("picture", 1.6, 0, 1), l: 2.4 }, { ...I("picture", 0, 3), l: 2.4 }, { ...I("lowbooks", 4.2, 12.8, 3), l: 9 }, I("cfan", 4.4, 5.4), I("spot", 1.6, 3.4), I("spot", 9.6, 8.6), I("tv", 13, 4.4, 2)], { w: 14, d: 14, floor: "eiche", wall: "weiss" }],
  wc2: [tr("Gäste-WC mit Vorwand"), [{ ...I("guestwc", 0, 0), l: 4.6 }, I("qpanel", 2, 1.8)], { w: 5.4, d: 5, floor: "sand", wall: "weiss" }],
  /* Die lange Reihe liegt an der vorderen Kante, das Paar an der linken Stirnseite; beide fallen nach aussen ab */
  roof2: [tr("Flachdach mit PV"), [{ ...I("pvrow", 2.4, 2.2, 2), l: 11.74 }, { ...I("pvrow", 6.6, 22.7, 1), l: 35.22 }, I("gully", 9.4, 13.4), I("gully", 32, 8.6), I("vent", 9, .9), I("vent", 24, .9)], { w: 45, d: 30, floor: "gruendach", wall: "keine", rail: 3 }],
};
const RULES = [
  [/bed|schlaf/, "bed"], [/sofa|wohn|living|lounge/, "sofa"], [/chair-rolling|desk|b(ü|u)ro|studio|arbeit|office|study/, "desk"],
  [/controller|kinder|teddy|kids|child|nursery|playroom/, "kids"], [/fridge|stove|k(ü|u)che|kitchen/, "kitchen"], [/bowl|table|\bess|ess(zimmer|platz|ecke|tisch|bereich)|dining/, "table"],
  [/shower|bath|bad/, "bath"], [/paper-roll|toilet|wc|restroom/, "wc"], [/solar|pv/, "solar"],
  [/balcony|balkon|terras|garten|terrace|patio|garden/, "terrace"], [/garage|schuppen|bike|shed/, "bikes"], [/door|eingang|entrance|entry/, "door"],
  [/hanger|flur|diele|hallway|corridor/, "hall"], [/\bnas\b|server|netzwerk|network|fuse|sicherung/, "rack"], [/cart|tools|abstell|technik|keller|storage|utility|basement|laundry/, "shelf"],
];
export const templateLook = (kind) => {
  const out = kind === "terrace" || kind === "solar";
  return { w: 10, d: 10, floor: out ? "deck" : "holz", wall: out ? "keine" : "creme", ...TEMPLATES[kind][2], ...(kind === "terrace" ? { rail: 1 } : {}), items: TEMPLATES[kind][1] };
};
// Einrichtung eines Raums: eigene Angaben vor Vorlage
// Wandfarbe fuer alle Raeume ohne eigene Farbe (Einstellungen > Waende)
let WALLSTD = "", FLOORSTD = "";
export const setWall = (c) => { WALLSTD = WALLS[c] && c !== "keine" ? c : ""; };
export const setFloor = (c) => { FLOORSTD = FLOORS[c] ? c : ""; };      // ebenso der Boden (Einstellungen > Boeden)
/* Raumnamen auf Franzoesisch, Niederlaendisch, Spanisch und Italienisch, ohne Akzente. Sie gelten nur, wenn
 * RULES nichts findet. Die Reihenfolge zaehlt: "chambre d'enfant" vor "chambre", "bijkeuken" vor "keuken". */
const RULES_MORE = [
  [/enfant|bebe|salle de jeu|infantil|\bnin[oa]s?\b|cameretta|bambin|speelkamer/, "kids"], [/bijkeuken|cellier|buanderie|debarras|\bcave\b|grenier|berging|zolder|kelder|wasruimte|trastero|lavadero|despensa|sotano|desvan|ripostiglio|lavanderia|cantina|soffitta|dispensa/, "shelf"],
  [/chambre|slaap|dormitorio|habitacion|alcoba|letto|matrimoniale/, "bed"], [/salle a manger|eetkamer|comedor|pranzo/, "table"], [/salon|sejour|woon|zitkamer|sala de estar|soggiorno|salotto/, "sofa"],
  [/bureau|kantoor|werkkamer|despacho|oficina|ufficio/, "desk"], [/cuisine|keuken|cocina|cucina/, "kitchen"], [/salle de bain|salle d.eau|\bbano\b|bagno|doccia|ducha/, "bath"], [/\baseo\b|inodoro|servizi/, "wc"],
  [/balcon|terraz|jardin|tuin|giardino|veranda/, "terrace"], [/garaje|schuur|cabanon|cobertizo|capanno/, "bikes"], [/couloir|\bgang\b|\bhal\b|overloop|pasillo|corridoio|disimpegno|palier/, "hall"], [/entree|entrada|recibidor|ingresso|inkom|vestibule/, "door"],
];
const plainText = (s) => (s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
const test = (s) => RULES.find(([re]) => re.test((s || "").toLowerCase()))?.[1] || RULES_MORE.find(([re]) => re.test(plainText(s)))?.[1];
export const roomKind = (room) => test(room.name) || test(room.icon) || null;      // erkannte Raumart, sonst null
export function lookOf(room, own) {
  const t = templateLook(test(room.name) || test(room.icon) || "plain"), inside = (own?.wall || t.wall) !== "keine",      // Balkon und Terrasse behalten ihren Boden
    l = { ...t, ...(WALLSTD && t.wall !== "keine" ? { wall: WALLSTD } : {}), ...(FLOORSTD && inside ? { floor: FLOORSTD } : {}), ...own };
  return { ...l, hall: test(room.name) === "hall" || (!test(room.name) && test(room.icon) === "hall"), items: l.items.filter((i) => ITEMS[i.t]) };
}
const scaleOf = (i) => (LIGHTS.includes(i.t) && !LONG.includes(i.t) ? i.s || 1 : 1);                 // Groesse einer Leuchte
/* Moebel ausser Leuchten und Treppen haben auf Wunsch eigene Masse in Metern:
 * iw Breite, id Tiefe, ih Hoehe, iz Abstand zum Boden. Ohne Angabe gelten die der Art. */
export const canSize = (t) => !LIGHTS.includes(t) && t !== "stairs";
export function itemMeters(i) {
  const B = boxesOf(i.t, i.l), z0 = Math.min(...B.map((b) => b[2])), z1 = Math.max(...B.map((b) => b[2] + b[5]));
  return { iw: i.iw ?? tenth(ITEMS[i.t][1] * UNIT), id: i.id ?? tenth(ITEMS[i.t][2] * UNIT), ih: i.ih ?? Math.max(.05, Math.round((z1 - z0) * VUNIT * 20) / 20), iz: i.iz ?? tenth(z0 * VUNIT) };
}
const dimsOf = (i) => canSize(i.t) && (i.iw || i.id) ? [i.iw ? i.iw / UNIT : ITEMS[i.t][1], LONG.includes(i.t) ? i.l || ITEMS[i.t][2] : i.id ? i.id / UNIT : ITEMS[i.t][2]] : i.t === "stairs" ? (({ b, m, L }) => [b + m, L])(stairSize(i)) : [ITEMS[i.t][1] * scaleOf(i), LONG.includes(i.t) && i.l ? i.l : ITEMS[i.t][2] * scaleOf(i)];
// Leuchten an Wand und Decke: Unterkante in Metern (it.h) oder die Vorgabe der Art
export const secondOf = (t) => SECOND[t] && { name: SECOND[t][1], std: SECOND[t][2] || SECOND[t][0] };      // zweite einstellbare Farbe: Bezeichnung und Vorgabe
export const hangs = (t) => HUNG.includes(t) || CEILING.includes(t);
const baseZ = (t) => Math.min(...boxesOf(t).map((b) => b[2]));
export const hangHeight = (i) => i.h ?? Math.round(baseZ(i.t) * ROOM_H / WALL * 10) / 10;
/* Stehende Leuchten: Ohne Angabe stehen sie auf dem Boden oder auf dem Moebel darunter. it.iz = feste Hoehe der Unterkante in Metern */
export const canLift = (t) => LIGHTS.includes(t) && !hangs(t);
export function standHeight(i, items = []) {      // aktuelle Hoehe, auch wenn sie sich von allein ergibt
  if (i.iz != null) return i.iz; if (!ONTOP.includes(i.t)) return 0;
  const [w, d] = sizeOf(i), x = i.x + w / 2, y = i.y + d / 2, on = items.filter((q) => { const [a, b] = sizeOf(q); return q !== i && !ONTOP.includes(q.t) && !hangs(q.t) && x > q.x && x < q.x + a && y > q.y && y < q.y + b; }).pop();
  return on ? Math.round(surface(on, x, y, 99, false) * VUNIT * 10) / 10 : 0;
}
// Oberkante eines Moebels an einer Stelle; schmale Teile wie ein Bildschirm zaehlen nicht
const surface = (q, x, y, cap, low) => Math.max(0, ...itemBoxes(q, cap, low).filter((b) => b.w > .5 && b.d > .5 && x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.d).map((b) => b.z + b.h));
export const sizeOf = (i) => { const [w, d] = dimsOf(i); return i.r % 2 ? [d, w] : [w, d]; };

/* ---------- Raumform --------------------------------------------------------
 * Ein Raum ist ein Rechteck w x d, aus dem Ecken oder Buchten ausgeschnitten sind.
 * shape = { k: Form, cw/cd: Groesse des Ausschnitts, r: Drehung 0 bis 3 }
 * Flur-Form: langer Gang mit je einem Stueck an beiden Enden, nach entgegengesetzten
 * Seiten. Dafuer gibt es einen zweiten, unabhaengigen Ausschnitt cw2/cd2.           */
const lim = (v, lo, hi) => Math.max(lo, Math.min(hi, dm(v)));
export function shapeOf(l) {           // Masse des Ausschnitts auf den Raum begrenzen
  const { k, r = 0 } = l.shape || {}; if (!k || !SHAPES[k]) return null;
  if (k === "f") {                     // zwischen beiden Ausschnitten bleibt ein Gang
    const { w: W, d: D } = l, cw = lim(l.shape.cw ?? W * .28, 1, Math.max(1, W - 2.5));
    return { k, r, cw, cd: lim(l.shape.cd ?? D * .7, 1, Math.max(1, D - 1.5)), cw2: lim(l.shape.cw2 ?? W * .4, 1, Math.max(1, W - 1.5 - cw)), cd2: lim(l.shape.cd2 ?? D * .7, 1, Math.max(1, D - 1.5)) };
  }
  const turned = r % 2 && (k === "t" || k === "u"), along = turned ? l.d : l.w, into = turned ? l.w : l.d;
  const maxW = k === "l" ? along - 1.5 : k === "u" ? along - 3 : (along - 1.5) / 2;
  return { k, r, cw: lim(l.shape.cw ?? along * .5, 1, Math.max(1, maxW)), cd: lim(l.shape.cd ?? into * .5, 1, Math.max(1, into - 1.5)) };
}
export function cutsOf(l) {
  const q = shapeOf(l), { w: W, d: D } = l; if (!q) return [];
  const { k, r, cw, cd } = q, corner = (i, a, b) => [[W - a, D - b, a, b], [0, D - b, a, b], [0, 0, a, b], [W - a, 0, a, b]][i % 4];
  if (k === "l") return [corner(r, cw, cd)];
  if (k === "f") return [corner(r, cw, cd), corner(r + 2, q.cw2, q.cd2)];
  if (k === "z") return [corner(r + 1, cw, cd), corner(r + 3, cw, cd)];
  // T und U: Seite 0 = vorn links (y gross), 1 = hinten links (x = 0), 2 = hinten rechts (y = 0), 3 = vorn rechts
  const side = (a) => [[a, D - cd, cw, cd], [0, a, cd, cw], [a, 0, cw, cd], [W - cd, a, cd, cw]][r], full = r % 2 ? D : W;
  return k === "u" ? [side((full - cw) / 2)] : [side(0), side(full - cw)];
}
// Zerlegung in Rechtecke, Waende und groesste Flaeche; Ergebnis wird gemerkt
const GEO = new Map();
export function geometry(l) {
  const key = JSON.stringify([l.w, l.d, shapeOf(l)]); if (GEO.has(key)) return GEO.get(key);
  const cuts = cutsOf(l), uniq = (v) => v.sort((a, b) => a - b).filter((n, i) => !i || n - v[i - 1] > .01), near = (a, b) => Math.abs(a - b) < .01;      // gerundete Masse: fast gleich ist gleich
  const xs = uniq([0, l.w, ...cuts.flatMap((c) => [c[0], c[0] + c[2]])]), ys = uniq([0, l.d, ...cuts.flatMap((c) => [c[1], c[1] + c[3]])]);
  const inside = (i, j) => { if (i < 0 || j < 0 || i >= xs.length - 1 || j >= ys.length - 1) return false; const x = (xs[i] + xs[i + 1]) / 2, y = (ys[j] + ys[j + 1]) / 2; return !cuts.some((c) => x > c[0] && x < c[0] + c[2] && y > c[1] && y < c[1] + c[3]); };
  const rects = [];                    // Streifen in y-Richtung, gleiche Nachbarn verbinden
  for (let i = 0; i < xs.length - 1; i++) for (let j = 0; j < ys.length - 1; j++) {
    if (!inside(i, j)) continue; let e = j; while (inside(i, e + 1)) e++;
    const same = rects.find((r) => near(r.x + r.w, xs[i]) && near(r.y, ys[j]) && near(r.y + r.d, ys[e + 1]));
    if (same) same.w = xs[i + 1] - same.x; else rects.push({ x: xs[i], y: ys[j], w: xs[i + 1] - xs[i], d: ys[e + 1] - ys[j] });
    j = e;
  }
  const walls = [];                    // ax "x": Wand bei x = c entlang y, "y": bei y = c entlang x; back = Innenseite zum Betrachter
  const scan = (ax, L, M, at) => { for (let i = 0; i < L.length; i++) { let cur = null; for (let j = 0; j < M.length - 1; j++) {
    const p = at(i - 1, j), n = at(i, j), t = p === n ? null : n;
    if (t !== null && cur && cur.back === t) cur.b = M[j + 1]; else cur = t === null ? null : (walls.push({ ax, c: L[i], a: M[j], b: M[j + 1], back: t }), walls[walls.length - 1]); } } };
  scan("x", xs, ys, (i, j) => inside(i, j)); scan("y", ys, xs, (i, j) => inside(j, i));
  // Innere Waende, hinter denen noch Raum liegt, sind von allein niedrig
  for (const q of walls) q.std = !q.back ? "keine" : rects.some((r) => q.ax === "x" ? r.x < q.c - .1 && r.y < q.b - .1 : r.y < q.c - .1 && r.x < q.b - .1) ? "niedrig" : "hoch";
  const big = [...rects].sort((a, b) => b.w * b.d - a.w * a.d)[0], out = { cuts, rects, walls, big };
  if (GEO.size > 300) GEO.clear(); GEO.set(key, out); return out;
}
export const wallPoint = (q, t = (q.a + q.b) / 2) => q.ax === "x" ? { x: q.c, y: t } : { x: t, y: q.c };
const wallDist = (q, p) => { const t = q.ax === "x" ? p.y : p.x, u = q.ax === "x" ? p.x : p.y; return Math.hypot(u - q.c, t < q.a ? q.a - t : t > q.b ? t - q.b : 0); };
// Eigene Angaben zu einer Wand haengen an einem Punkt auf ihr
export function wallStyle(l, q) {
  const own = (l.walls || []).find((w) => wallDist(q, w) < .3 && (q.ax === "x" ? w.y > q.a && w.y < q.b : w.x > q.a && w.x < q.b));
  return { h: HEIGHTS[own?.h] ? own.h : q.std, c: WALLS[own?.c] && own.c !== "keine" ? own.c : l.wall, own };
}
export const clampItem = (i, l) => {   // im Raum halten und aus Ausschnitten herausschieben
  const [w, d] = sizeOf(i), put = (x, y) => ({ x: Math.max(0, Math.min(x, l.w - w)), y: Math.max(0, Math.min(y, l.d - d)) });
  let p = put(i.x, i.y); if (i.t === "stairs") return { ...i, ...p };        // eine Treppe darf auch im Ausschnitt neben dem Raum liegen
  for (let n = 0; n < 3; n++) for (const [cx, cy, cw, cd] of geometry(l).cuts) {
    if (p.x + w <= cx || p.x >= cx + cw || p.y + d <= cy || p.y >= cy + cd) continue;
    const ways = [[cx - w, p.y], [cx + cw, p.y], [p.x, cy - d], [p.x, cy + cd]].filter(([x, y]) => x >= 0 && y >= 0 && x + w <= l.w && y + d <= l.d).sort((a, b) => Math.hypot(a[0] - p.x, a[1] - p.y) - Math.hypot(b[0] - p.x, b[1] - p.y));
    if (ways.length) p = { x: ways[0][0], y: ways[0][1] };
  }
  return { ...i, ...p };
};

/* ---------- Zeichnen ------------------------------------------------------- */
const projector = (ox = 0, oy = 0, oz = 0) => (x, y, z = 0) => [(x + ox - y - oy) * .866 * S, (x + ox + y + oy) * .5 * S - (z + oz) * S];
// Bildschirm -> Boden: aus einer Bewegung in SVG-Punkten wird eine Bewegung im Raum
export const unproject = (dx, dy) => { const a = dx / (.866 * S), b = dy / (.5 * S); return [(a + b) / 2, (b - a) / 2]; };
const pts = (l) => l.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
const poly = (l, fill, extra = "") => `<polygon points="${pts(l)}" style="fill:${fill}"${extra}/>`;
/* Flaeche n (1 oben, 2 links, 3 rechts) in Farbe c: Name aus COLORS (Farbwerte im CSS) oder frei gewaehlt als "#rrggbb".
 * Freie Farben werden je Flaeche abgestuft und in der dunklen Ansicht gedaempft, wie die festen Farben im CSS. */
const HEX = /^#[0-9a-f]{6}$/i; let DIM = 1;
export const setDark = (v) => { DIM = v ? .78 : 1; };
export const isColor = (c) => !!COLORS[c] || HEX.test(c || "");
const face = (c, n) => (c[0] !== "#" ? `var(--f-${c}-${n})` : `rgb(${[1, 3, 5].map((i) => Math.round(parseInt(c.slice(i, i + 2), 16) * [0, 1, .84, .71][n] * DIM)).join(",")})`);
const boxSvg = (P, [x, y, z, w, d, h, c]) =>
  poly([P(x, y + d, z), P(x + w, y + d, z), P(x + w, y + d, z + h), P(x, y + d, z + h)], face(c, 2)) +
  poly([P(x + w, y, z), P(x + w, y + d, z), P(x + w, y + d, z + h), P(x + w, y, z + h)], face(c, 3)) +
  poly([P(x, y, z + h), P(x + w, y, z + h), P(x + w, y + d, z + h), P(x, y + d, z + h)], face(c, 1));

// Von hinten nach vorn ordnen. r = {x,y,w,d}. Liegt A ganz hinter B, wird A zuerst gezeichnet.
// lv = Hoehe angehobener Raeume: Was uebereinander liegt, kommt von unten nach oben.
export function backToFront(list) {
  const rest = [...list].sort((a, b) => (a.x + a.w / 2 + a.y + a.d / 2) - (b.x + b.w / 2 + b.y + b.d / 2)), out = [], e = .01;
  const behind = (a, b) => (a.x + a.w <= b.x + e && a.y < b.y + b.d - e) || (a.y + a.d <= b.y + e && a.x < b.x + b.w - e) ||
    ((a.lv || 0) < (b.lv || 0) && a.x < b.x + b.w - e && b.x < a.x + a.w - e && a.y < b.y + b.d - e && b.y < a.y + a.d - e);
  while (rest.length) {
    let i = rest.findIndex((b) => !rest.some((a) => a !== b && behind(a, b) && !behind(b, a)));
    out.push(...rest.splice(Math.max(i, 0), 1));
  }
  return out;
}
/* Gruendach: roetliches Substrat mit Bewuchs, am Rand und entlang der Waende (walls) ein Kiesstreifen.
 * Die Tupfen haengen nur von der Lage ab (kein Zufall), damit das Bild beim Neuzeichnen gleich bleibt. */
const GRAVEL = 1.8;                     // Breite des Kiesstreifens, rund 50 cm. Vorn breiter, weil die Blechkante einen Teil verdeckt
const MODULE = 5.87;                    // Laenge eines PV-Moduls, 1,76 m
function greenRoof(P, rects, walls, low) {
  const hash = (i, k) => { const n = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return n - Math.floor(n); }, one = Math.hypot(P(1, 0)[0] - P(0, 0)[0], P(1, 0)[1] - P(0, 0)[1]), step = low ? 1.5 : 1;
  const strip = (q, e = 0) => { const G = GRAVEL + (q.back ? 0 : 1.1), c0 = q.back ? q.c : q.c - G, a = q.a + e, b = q.b - e; return q.ax === "x" ? { x: c0, y: a, w: G, d: b - a } : { x: a, y: c0, w: b - a, d: G }; };
  const dots = (r, tones, s) => { const out = tones.map(() => ""); for (let i = 0; i * s < r.w; i++) for (let k = 0; k * s < r.d; k++) { const u = hash(i + r.x, k + r.y), v = hash(k + 31, i + 17), x = r.x + Math.min(r.w - .1, (i + u) * s), y = r.y + Math.min(r.d - .1, (k + v) * s); out[Math.floor(hash(i * 3 + 5, k * 7 + 2) * tones.length)] += `M${pts([P(x, y)])}h.01`; }
    return out.map((d, n) => (d ? `<path d="${d}" class="speck" style="stroke:${tones[n][0]};stroke-width:${(tones[n][1] * one).toFixed(2)}"/>` : "")).join(""); };
  return rects.map((r) => dots(r, [["#b0735680", 1], ["#7a523c80", .85], ["#b97f62a0", .55], ["#6d4a3699", .45], ["#87904f99", .4]], step * .85)).join("") +
    walls.map((q) => { const r = strip(q); return poly([P(r.x, r.y), P(r.x + r.w, r.y), P(r.x + r.w, r.y + r.d), P(r.x, r.y + r.d)], "var(--fl-kies)") + dots(r, [["#efe9da", .42], ["#a59d8b", .36], ["#8b8577", .28]], step * .6); }).join("");
}
/* PV-Reihe: liegende Module nebeneinander, leicht geneigt. r = 0 faellt nach vorn rechts, 1 nach vorn links,
 * 2 nach hinten links, 3 nach hinten rechts. Die Zahl der Module folgt aus der Laenge. */
export const pvCount = (it) => Math.max(1, Math.round((it.l || ITEMS.pvrow[2]) / MODULE));
export const pvLength = (n) => Math.round(n * MODULE * 100) / 100;
function pvRow(P, it, low) {
  const [w, d] = sizeOf(it), r = it.r % 4, along = r % 2 ? "x" : "y", n = pvCount(it), L = r % 2 ? w : d, W = r % 2 ? d : w, hi = low ? 1.15 : 1.35, lo = .4;
  // t = entlang der Reihe, u = quer (0 = hinten, 1 = vorn), Hoehe nach der Neigung
  const z = (u) => (r < 2 ? hi + (lo - hi) * u : lo + (hi - lo) * u), at = (t, u, k = null) => (along === "x" ? P(it.x + t, it.y + u * W, k ?? z(u)) : P(it.x + u * W, it.y + t, k ?? z(u))), line = (a, b, c, s = .5) => `<polyline points="${pts([a, b])}" style="fill:none;stroke:${c};stroke-width:${s}"/>`;
  let g = poly([at(-.1, 0, 0), at(L + .1, 0, 0), at(L + .1, 1.06, 0), at(-.1, 1.06, 0)], "#0000004d");
  for (let i = 0; i <= n; i++) { const t = L * i / n; g += line(at(t, .08, 0), at(t, .08), "#15171b", 1) + line(at(t, .94, 0), at(t, .94), "#15171b", 1); }
  g += poly([at(0, 1, r < 2 ? 0 : .15), at(L, 1, r < 2 ? 0 : .15), at(L, 1), at(0, 1)], r < 2 ? "#0b0d1266" : "#0b0d12a6");      // Luft oder Rueckseite unter der vorderen Kante
  g += poly([at(L, 0, .15), at(L, 1, .15), at(L, 1), at(L, 0)], "#0b0d1259");
  for (let i = 0; i < n; i++) {
    const a = L * i / n + .05, b = L * (i + 1) / n - .05, m = (a + b) / 2;
    g += poly([at(a, 0), at(b, 0), at(b, 1), at(a, 1)], "var(--f-pv-1)", ' stroke="#0a0c11" stroke-width="1"') + poly([at(a, 0), at(m, 0), at(a, 1)], "#ffffff12");
    for (const u of low ? [.5] : [1 / 6, 1 / 3, .5, 2 / 3, 5 / 6]) g += line(at(a, u), at(b, u), "#ffffff1f", .4);
    if (!low) g += line(at(m, 0), at(m, 1), "#ffffff30", .6);
  }
  return g;
}
/* Dielenboden mit versetzten Stoessen. Jede Diele ist etwas heller oder dunkler, ein Teil hat Maserung.
 * Die Werte haengen nur von der Lage ab, nicht vom Zufall: Das Bild bleibt bei jedem Zeichnen gleich. */
function boards(P, r, low) {
  const bw = low ? 1.5 : .75, len = low ? 6 : 4.2, hash = (i, k) => { const n = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return n - Math.floor(n); }; let fill = "", seams = "";
  for (let i = 0; i * bw < r.w - .01; i++) {
    const x0 = r.x + i * bw, x1 = Math.min(r.x + r.w, x0 + bw); if (i) seams += `M${pts([P(x0, r.y)])}L${pts([P(x0, r.y + r.d)])}`;
    for (let k = 0, y = r.y - hash(i, 99) * len; y < r.y + r.d - .01; k++, y += len) {
      const y0 = Math.max(r.y, y), y1 = Math.min(r.y + r.d, y + len), t = hash(i, k); if (y1 - y0 < .05) continue;
      if (y > r.y) seams += `M${pts([P(x0, y0)])}L${pts([P(x1, y0)])}`;
      if (t < .38 || t > .64) fill += poly([P(x0, y0), P(x1, y0), P(x1, y1), P(x0, y1)], t < .2 ? "#2a1d1040" : t < .38 ? "#2a1d1022" : t > .84 ? "#fff3" : "#ffffff1c");
      if (!low && y1 - y0 > 1.4 && hash(k, i + 7) > .35) { const g = x0 + (x1 - x0) * (.25 + .5 * hash(i + 3, k)), a = y0 + (y1 - y0) * .15, c = y0 + (y1 - y0) * (.5 + .4 * t); fill += `<polyline points="${pts([P(g, a), P(g + .06, (a + c) / 2), P(g, c)])}" class="grain"/>`; }
    }
  }
  return fill + `<path d="${seams}" class="plank"/>`;
}
/* Moebel aus vielen Teilen brauchen die genaue Reihenfolge beim Zeichnen. Sie zu bestimmen dauert laenger, daher wird sie gemerkt */
const SOLID = [...SPEAKERS, "cabinbed", "cubesteps", "tvpanel", "cordsofa", "cornershelf", "towerfan", "books", "loft", "stairs", "boxspring", "relax", "fitted", "mirrorcase", "media", "fan", "curtain", "lift", "liftj", "gamer", "showcase", "cubes", "cubes2", "stickvac", "tubt", "walkin", "bath2", "bath2n", "towel", "tallbath", "shoes", "wpanel", "sinkrow", "cookrow", "tallunit", "ttable", "shell", "bench", "woodsofa", "lowbooks", "glasscase", "cfan", "guitars", "picture", "bigplant", "orchids", "guestwc", "wallwc", "pendbar", "glasstable", "highchair", "gasgrill", "raisedbed", "battery", "slatfence", "zipscreen", ...Object.keys(PACK), ...Object.keys(PACK_BATH), ...Object.keys(PACK_LAMPS)], BOXES = new Map();
function itemBoxes(it, cap = 99, low = false) {        // cap = Wandhoehe im Bild, low = Hausansicht
  const key = SOLID.includes(it.t) && JSON.stringify([it, cap, low]); if (key && BOXES.has(key)) return BOXES.get(key);
  const std = ITEMS[it.t][3], [W, D] = dimsOf(it), main = isColor(it.c) ? it.c : std, [from, , own2] = SECOND[it.t] || [], second = isColor(it.c2) ? it.c2 : own2 || from, wall = WALLISH.includes(it.t), rise = cap > 20 ? 1 : cap / WALL, k = scaleOf(it), hung = hangs(it.t), bz = hung ? baseZ(it.t) : 0;
  // Moebel werden mit der Wandhoehe im Bild gestaucht, genau wie die Fenster. Sonst wuerde eine Kuechenzeile das Fenster darueber verdecken.
  const own = canSize(it.t), high = ["curtain", "towel", "wpanel", "stickvac", "guitars", "picture", "orchids", ...Object.keys(PACK_BATH)].includes(it.t), flat = cap <= 20 && high ? Math.min(1, cap / WALL) : cap > 20 || hung || wall || it.t === "stairs" ? 1 : Math.min(1, Math.max(cap / WALL, low ? .62 : .72));
  const base = own && (it.iw || it.id || it.ih || it.iz != null) ? boxesOf(it.t, D, it) : null, z0 = base ? Math.min(...base.map((b) => b[2])) : 0, sx = own && it.iw && it.t !== "pergola" ? W / ITEMS[it.t][1] : 1, sy = own && it.id && !LONG.includes(it.t) && it.t !== "pergola" ? D / ITEMS[it.t][2] : 1;
  const sz = base && it.ih ? it.ih / VUNIT / (Math.max(...base.map((b) => b[2] + b[5])) - z0) : 1, up = base && it.iz != null ? it.iz / VUNIT : z0, lift = canLift(it.t) && it.iz ? it.iz / VUNIT * flat : 0;
  const list = boxesOf(it.t, D, it).map(([x, y, z, w, d, h, c]) => {
    if (base) { x *= sx; w *= sx; y *= sy; d *= sy; z = up + (z - z0) * sz; h *= sz; }
    if (flat !== 1) { if (!high || !hung) z *= flat; h *= flat; }       // high: die Hoehe ueber dem Boden folgt unten mit "rise"
    if (wall && LONG.includes(it.t)) d = D;
    if (wall) h = Math.min(h, cap);
    if (k !== 1) { x *= k; y *= k; w *= k; d *= k; h *= k; z = hung ? bz + (z - bz) * k : z * k; }
    if (hung) z = (z + (it.h == null ? 0 : it.h * WALL / ROOM_H - bz)) * rise;      // haengt immer im selben Verhaeltnis zur Wand
    if (it.t === "stairs") { z *= rise; h *= rise; }          // endet immer an der Oberkante der Wand
    let b = [x, y, w, d], A = W, B = D;
    for (let k = 0; k < it.r % 4; k++) { b = [B - b[1] - b[3], b[0], b[3], b[2]]; [A, B] = [B, A]; }
    return { x: b[0] + it.x, y: b[1] + it.y, z: z + lift + (it.z || 0), w: b[2], d: b[3], h, c: c === "*" || c === "!" || (c === "%" && it.t.startsWith("tvw")) ? main : c === "%" ? "dark" : c === from ? second : c, glow: c === "!", tv: c === "%" };
  });
  if (key) { const l = solidOrder(list); if (BOXES.size > 300) BOXES.clear(); BOXES.set(key, l); return l; }
  return list.sort((a, b) => (a.x + a.w / 2 + a.y + a.d / 2 + a.z * 1.2) - (b.x + b.w / 2 + b.y + b.d / 2 + b.z * 1.2));
}
/* Dach der Pergola: hintere Balken, Lamellen in ihrer echten Stellung, Lichtband an der Innenseite des Rahmens,
 * vordere Balken. Die Lamellen sind durchscheinend, damit man sieht, was darunter steht. pos = 0 (zu) bis 100.
 * Gezeichnet wird hoechstens 40 Grad geneigt: So blickt man bei offenen Lamellen durch die Spalten. Ganz
 * senkrecht wuerden sie sich aus diesem Blickwinkel wieder verdecken und geschlossen aussehen. */
function pergolaRoof(P, it, B, light, pos, low, edit) {
  const [w, d] = sizeOf(it), x0 = it.x, y0 = it.y, p = .45, T = B.filter((b) => b.z > .5), z = Math.min(...T.map((b) => b.z)), h = T[0].h, back = T.filter((b) => (b.w > b.d ? b.y < y0 + .1 : b.x < x0 + .1)), front = T.filter((b) => !back.includes(b)), box = (l) => l.map((b) => boxSvg(P, [b.x, b.y, b.z, b.w, b.d, b.h, b.c])).join("");
  const alongY = d >= w, len = (alongY ? d : w) - 2 * p, n = Math.max(3, Math.round(len / (low ? 1.3 : .8))), step = len / n, a = Math.max(0, Math.min(100, pos)) / 100 * Math.PI * 40 / 180, u = Math.cos(a) * step / 2, v = Math.sin(a) * step / 2, zc = z + h * .55, c = isColor(it.c) ? it.c : ITEMS.pergola[3];
  const at = (m, s, zz) => (alongY ? P(x0 + p + s * (w - 2 * p), y0 + p + m, zz) : P(x0 + p + m, y0 + p + s * (d - 2 * p), zz));
  let slats = "";
  for (let i = 0; i < n; i++) { const m = (i + .5) * step, q = [at(m - u, 0, zc - v), at(m - u, 1, zc - v), at(m + u, 1, zc + v), at(m + u, 0, zc + v)]; slats += poly(q, face(c === "dark" ? "white" : c, pos > 55 ? 2 : 1), ' class="lam"'); }
  let glow = "";
  if (light) { const lv = light.level ?? 1, e = .02, R = [P(x0 + p + e, y0 + p + e, zc), P(x0 + w - p - e, y0 + p + e, zc), P(x0 + w - p - e, y0 + d - p - e, zc), P(x0 + p + e, y0 + d - p - e, zc)];
    glow = [[low ? 9 : 16, .16], [low ? 6 : 10, .26], [low ? 3 : 5, .6], [low ? 1.2 : 2, 1]].map(([bw, o], i) => `<polygon points="${pts(R)}" class="beam" style="stroke:${tint(light, i === 3 ? .7 : .15)};stroke-width:${bw};stroke-linejoin:round;opacity:${(o * (.45 + .55 * lv)).toFixed(2)}"/>`).join(""); }
  return `${box(back)}<g opacity="${edit ? .45 : .78}" pointer-events="none">${slats}</g><g pointer-events="none">${glow}</g>${box(front)}`;
}
// Kaesten eines Moebels genau von hinten nach vorn: hinter, links davon oder darunter kommt zuerst
function solidOrder(list) {
  const rest = [...list], out = [], e = .001, before = (a, b) => a.x + a.w <= b.x + e || a.y + a.d <= b.y + e || a.z + a.h <= b.z + e;
  while (rest.length) out.push(...rest.splice(Math.max(0, rest.findIndex((b) => !rest.some((a) => a !== b && before(a, b) && !before(b, a)))), 1));
  return out;
}
// light = Farbe [r,g,b], wenn die Leuchte brennt. Der Schirm wird hell und bekommt einen Schein.
const tint = (rgb, k) => `rgb(${rgb.map((v) => Math.round(v + (255 - v) * k)).join(",")})`;
function itemSvg(P, it, cap, light, low, on) {
  if (it.t === "pvrow") return pvRow(P, it, low);
  const list = itemBoxes(it, cap, low), mid = (b) => P(b.x + b.w / 2, b.y + b.d / 2, b.z + b.h / 2).map((n) => n.toFixed(1)), lv = light?.level ?? 1, hid = light && "halo" + light.join("_") + "_" + Math.round(lv * 10); let g = "", halo = "";
  if (it.t === "fairy") { const p = list.map((b) => mid(b).join(" ")).join(" "); g += `<polyline points="${p}" class="wire"/><polyline points="${p}" class="hit"/>`; }
  for (const b of list) {
    if (!b.glow || !light) { g += boxSvg(P, [b.x, b.y, b.z, b.w, b.d, b.h, b.c]); continue; }
    const f = P, { x, y, z, w, d, h } = b, [cx, cy] = mid(b);
    g += poly([f(x, y + d, z), f(x + w, y + d, z), f(x + w, y + d, z + h), f(x, y + d, z + h)], tint(light, .55)) + poly([f(x + w, y, z), f(x + w, y + d, z), f(x + w, y + d, z + h), f(x + w, y, z + h)], tint(light, .35)) +
      poly([f(x, y, z + h), f(x + w, y, z + h), f(x + w, y + d, z + h), f(x, y + d, z + h)], tint(light, .75));
    if (it.t === "strip") for (const [bw, bo] of [28, 25, 22, 19.5, 17, 14.5, 12, 9.5, 7].map((n, i) => [n, .028 + i * .009])) halo += `<polyline points="${pts(w > d ? [f(x, y, z), f(x + w, y, z)] : [f(x, y, z), f(x, y + d, z)])}" class="beam" style="stroke:${tint(light, .2)};stroke-width:${bw};opacity:${(bo * (.5 + .5 * lv)).toFixed(2)}"/>`;
    else if (LEDS.includes(it.t)) for (const [bw, bo] of [22, 17, 12, 8, 5].map((n, i) => [n, .05 + i * .03])) halo += `<polyline points="${pts([f(x + w / 2, y + d / 2, z), f(x + w / 2, y + d / 2, z + h)])}" class="beam" style="stroke:${tint(light, .2)};stroke-width:${bw};opacity:${(bo * (.5 + .5 * lv)).toFixed(2)}"/>`;
    else halo += `<circle cx="${cx}" cy="${cy}" r="${(it.t === "fairy" || it.t === "xmas" ? 7 : Math.max(12, Math.max(w, h) * S * 2.3)).toFixed(1)}" class="halo" fill="url(#${hid})"/>`;
  }
  const tv = list.find((b) => b.tv);
  if (tv) {                            // Ambilight an der Rueckseite, Bild auf der Vorderseite, soweit sie zu sehen ist
    const { x, y, z, w, d, h } = tv, r = it.r % 4, side = r % 2 === 0, face = (t, m) => (side ? [P(t, y + m, z + m), P(t, y + d - m, z + m), P(t, y + d - m, z + h - m), P(t, y + m, z + h - m)] : [P(x + m, t, z + m), P(x + w - m, t, z + m), P(x + w - m, t, z + h - m), P(x + m, t, z + h - m)]);
    if (light && AMBI.includes(it.t)) for (const [bw, bo] of [30, 25.5, 21, 17, 13, 9, 5].map((n, i) => [n, .05 + i * .035])) halo += `<polygon points="${pts(face(side ? (r ? x + w : x) : (r === 3 ? y + d : y), 0))}" class="beam" style="stroke:${tint(light, .12)};stroke-width:${bw};stroke-linejoin:round;opacity:${(bo * (.5 + .5 * lv)).toFixed(2)}"/>`;
    if (on && r < 2) g += poly(face(side ? x + w : y + d, .14), "url(#tvpic)") + `<linearGradient id="tvpic" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#bfe3f7"/><stop offset=".55" stop-color="#5ea6d6"/><stop offset="1" stop-color="#3c6ea8"/></linearGradient>`;
  }
  if (halo && it.t !== "strip" && !tv && !LEDS.includes(it.t)) halo = `<radialGradient id="${hid}"><stop offset=".1" stop-color="${tint(light, .25)}" stop-opacity="${(.35 + .45 * lv).toFixed(2)}"/><stop offset=".5" stop-color="${tint(light, .1)}" stop-opacity="${(.12 + .18 * lv).toFixed(2)}"/><stop offset="1" stop-color="${tint(light, .2)}" stop-opacity="0"/></radialGradient>${halo}`;
  return LEDS.includes(it.t) ? g + halo.replaceAll('class="beam"', 'class="beam" pointer-events="none"') : halo + g;      // LED-Streifen strahlen auf das Moebel davor
}

// Ganze Pergola ohne Inhalt, fuer die Auswahlliste
function pergolaSvg(P, it, cap, light, pos) { const B = itemBoxes(it, cap); return B.filter((b) => b.z < .5).map((b) => boxSvg(P, [b.x, b.y, b.z, b.w, b.d, b.h, b.c])).join("") + pergolaRoof(P, it, B, light, pos); }
export function itemPreview(t) {       // kleines Bild fuer die Auswahlliste
  if (t === "pergola") return `<svg viewBox="-200 -62 290 212" aria-hidden="true">${pergolaSvg(projector(), I(t, 0, 0), 99, [120, 150, 255], 45)}</svg>`;
  const [, w, d] = ITEMS[t], B = boxesOf(t), h = Math.max(...B.map((b) => b[2] + b[5])), low = Math.min(...B.map((b) => b[2]));
  return `<svg viewBox="${(-d * .866 * S - 2).toFixed(1)} ${(-h * S - 2).toFixed(1)} ${((w + d) * .866 * S + 4).toFixed(1)} ${((w + d) * .5 * S + (h - low) * S + 4).toFixed(1)}" aria-hidden="true">${itemSvg(projector(), I(t, 0, 0), 99, LIGHTS.includes(t) ? [255, 196, 110] : AMBI.includes(t) ? [120, 150, 255] : null, false, AMBI.includes(t))}</svg>`;
}

/* ---------- Fenster und Tueren ----------------------------------------------
 * op = { t: Art, x, y: Punkt auf der Wand, w: Breite, e: Kontakt, b: Rollladen }
 * Der Punkt wird immer auf die naechste Wand gezogen, auch wenn sich die Form aendert. */
/* Hoehen in Metern: die Wandhoehe im Bild (5.2) entspricht 2,50 m.
 * op.u = Unterkante, op.h = Hoehe, beide in Metern; ohne Angabe gilt die Vorgabe der Art */
export const ROOM_H = 2.5;
const VUNIT = ROOM_H / WALL, tenth = (n) => Math.round(n * 10) / 10;
export function opHeight(op) {
  const s = stdOf(op.t), u = Math.min(op.u ?? s.u, ROOM_H - .3), h = Math.min(op.h ?? s.h, tenth(ROOM_H - u));
  return { u, h, lo: u / VUNIT, hi: Math.min(WALL - .05, (u + h) / VUNIT) };
}
export function placeOp(op, l) {
  const G = geometry(l), want = op.w || opWidth(op.t), fit = G.walls.filter((q) => q.b - q.a >= Math.min(want, 1.2)), q = [...(fit.length ? fit : G.walls)].sort((a, b) => wallDist(a, op) - wallDist(b, op))[0];
  const w = Math.min(want, q.b - q.a - .2), t = Math.max(q.a + .1 + w / 2, Math.min(q.b - .1 - w / 2, q.ax === "x" ? op.y : op.x));
  return { q, w, t, a: t - w / 2, b: t + w / 2 };
}
/* Ohne eigene Anordnung: ein Platz je Kontakt an den hinteren Waenden.
 * info.contacts = [{ id, kind: fenster|aussentuer|zimmertuer, glass }] */
export function autoOps(l, info) {
  const C = info.contacts || [], of = (k) => C.filter((c) => c.kind === k), out = [], G = geometry(l), back = G.walls.filter((q) => q.back && q.std === "hoch");
  if (l.wall === "keine") return out;
  const wins = of("fenster"), outer = of("aussentuer");
  const add = (t, e, side, at, w = opWidth(t)) => {
    const legacy = l[{ win: "win", french: "outer", exit: "outer", door: "inner" }[t]];         // Angaben aus 0.6 bis 0.8
    if (legacy && !out.some((o) => o.old === t)) { if (legacy[0] === "-") return; [side, at] = legacy; }
    const free = (q, m) => m - w / 2 >= q.a && m + w / 2 <= q.b && !out.some((o) => o.q === q && Math.abs(o.m - m) < (o.w + w) / 2 + .2);
    const pick = (q, m) => { const p = wallPoint(q, m); out.push({ t, ...p, w, e, q, m, old: legacy ? t : 0 }); };
    const first = back.find((q) => q.ax === (side === "l" ? "x" : "y")); if (first && (legacy || free(first, at + w / 2))) return pick(first, at + w / 2);
    for (const q of [...back].sort((a, b) => (b.ax === "y") - (a.ax === "y"))) for (let m = q.a + w / 2 + .3; m <= q.b - w / 2; m += .5) if (free(q, m)) return pick(q, m);
    if (back[0]) pick(back[0], (back[0].a + back[0].b) / 2);
  };
  of("zimmertuer").forEach((c) => add("door", c.id, "r", .9));
  wins.forEach((c) => add("win", c.id, "r", 3.5));
  if (!wins.length && !outer.some((c) => c.glass) && (info.cover != null || l.win)) add("win", "", "r", 3.5);
  outer.forEach((c) => add(c.glass ? "french" : "exit", c.id, wins.length ? "l" : "r", wins.length ? 3.2 : 3.5, c.glass && wins.length && !STD.french?.w ? 2.6 : undefined));
  if (l.inner && !of("zimmertuer").length) add("door", "", "r", .9);
  return out.map(({ t, x, y, w, e }) => ({ t, x, y, w, ...(e ? { e } : {}) }));
}
/* Heizkoerper: erscheint von allein, wenn der Raum ein Thermostat hat. Sobald er verschoben
 * oder entfernt wurde, steht er in ops (l.rad = 1) und die Automatik haelt sich heraus. */
function autoRad(l, ops) {
  const q = geometry(l).walls.filter((x) => x.back && x.ax === "x" && wallStyle(l, x).h === "hoch").sort((a, b) => (b.b - b.a) - (a.b - a.a))[0]; if (!q) return [];
  const w = Math.min(OPS.rad[1], q.b - q.a - .4), P = ops.filter((o) => o.t !== "win").map((o) => placeOp(o, l)).filter((p) => p.q === q); let m = q.b - .4 - w / 2;
  for (let n = m; n - w / 2 >= q.a + .1; n -= .5) if (!P.some((p) => n - w / 2 < p.b + .1 && n + w / 2 > p.a - .1)) { m = n; break; }
  return [{ t: "rad", ...wallPoint(q, m), w }];
}
export function opsOf(l, info) {
  // Farbe und Fluegel aus den Standardwerten, wenn nichts Eigenes angegeben ist
  const plain = (o) => { const s = STD[o.t]; return s && ((s.c && !o.c) || (s.n && !o.n)) ? { ...(s.c ? { c: s.c } : {}), ...(s.n ? { n: s.n } : {}), ...o } : o; };
  const list = (l.ops ? l.ops.filter((o) => OPS[o.t]) : autoOps(l, info)).map(plain);
  return info.heat == null || l.rad || l.wall === "keine" ? list : [...list, ...autoRad(l, list)];
}

/* ---------- Ein Raum als Liste von Teilen -----------------------------------
 * Boeden zuerst, danach Waende, Moebel, Personen und Roboter gemeinsam von hinten
 * nach vorn. So stimmt die Reihenfolge auch bei Ecken und verschachtelten Raeumen.
 * o: { ox, oy, low = Hausansicht, edit, sel }                                      */
/* Wandhoehe in Einheiten. Einstellbar in Metern, getrennt fuer Raumbilder und Haus. Kleine
 * Raeume werden auf den Kacheln staerker vergroessert; damit ihre Waende dort nicht riesig
 * wirken, sind sie im Bild auf Wunsch etwas niedriger (info.fit). */
const ZOOM = 15;                       // kleinere Raeume (w + d) werden im Bild nicht weiter vergroessert
function wallUnits(l, info, low) {
  if (low) return (info.wallHouse ?? 1.4) / VUNIT;
  return (info.wallRoom ?? 2) / VUNIT * (info.fit === false ? 1 : Math.max(.62, Math.min(1, Math.max(ZOOM, l.w + l.d) / 20)));
}
/* Platz fuer die Person: eigene Stelle (l.man) oder der beste freie Fleck. Gut ist frei von
 * Moebeln, nicht von hohen Moebeln oder Waenden verdeckt und nahe der Raummitte. */
const SPOTS = new Map(), MAN = .65;    // halbe Breite der Standflaeche
export function manSpot(l, H = WALL, low = false) {
  if (l.man) { const c = clampItem({ t: "cube", r: 0, x: l.man[0] - MAN, y: l.man[1] - MAN }, l); return [c.x + MAN, c.y + MAN]; }
  const key = JSON.stringify([l.w, l.d, shapeOf(l), l.items, l.wall, H, low]); if (SPOTS.has(key)) return SPOTS.get(key);
  const G = geometry(l), B = G.big, cx = B.x + B.w / 2, cy = B.y + B.d / 2, tall = (i) => Math.max(...boxesOf(i.t, undefined, i).map((b) => b[2] + b[5]));
  const T = l.items.map((i) => clampItem(i, l)).filter((i) => !HUNG.includes(i.t) && !ONTOP.includes(i.t) && !ALOFT.includes(i.t) && i.t !== "pergola" && tall(i) > .1).map((i) => { const [w, d] = sizeOf(i); return { x: i.x, y: i.y, w, d, h: tall(i) }; });
  let best = [cx, cy], low0 = 1e9;
  for (const r of G.rects) for (let x = r.x + .9; x <= r.x + r.w - .9 + .01; x += .5) for (let y = r.y + .9; y <= r.y + r.d - .9 + .01; y += .5) {
    let s = Math.hypot(x - cx, y - cy) * .35 + (r === B ? 0 : 1);
    for (const i of T) {
      const ox = Math.min(x + MAN, i.x + i.w) - Math.max(x - MAN, i.x), oy = Math.min(y + MAN, i.y + i.d) - Math.max(y - MAN, i.y);
      if (ox > 0 && oy > 0) s += 30 + ox * oy * 20;                                  // steht im Moebel
      // Moebel davor verdeckt die Person: gleiche Bildspalte, naeher am Betrachter
      const left = i.x - i.y - i.d, right = i.x + i.w - i.y, near = Math.min(i.x + i.w - x, i.y + i.d - y);
      const gap = (x + y - i.x - i.w / 2 - i.y - i.d / 2) / 2;                          // Moebel dahinter moeglichst nicht verdecken
      if (near <= 0 && gap < 4 && x - y + 1 > left && x - y - 1 < right) s += (4 - Math.max(0, gap)) * .5;
      if (near > 0 && i.x + i.y + i.w + i.d > x + y + 1 && x - y + 1 > left && x - y - 1 < right) s += Math.max(0, i.h - Math.max(0, (i.x + i.w / 2 + i.y + i.d / 2 - x - y) / 2)) * 2.5;
    }
    if (low) {                         // im Haus: neben dem Namen stehen und nicht hinter der Wand des Nachbarraums
      if (Math.abs(x - y - cx + cy) < 4 && x + y - cx - cy > -1.5 && x + y - cx - cy < 8) s += 5;
      s += Math.max(0, H + .5 - (l.w - x)) + Math.max(0, H + .5 - (l.d - y));
    }
    if (s < low0) { low0 = s; best = [x, y]; }
  }
  if (SPOTS.size > 200) SPOTS.clear(); SPOTS.set(key, best); return best;
}
// Radius des Lichtflecks auf dem Boden je Leuchte (Einheiten zu 0,3 m)
const POOL = { cabinbed: 2.4, tvpanel: 2.8, pergola: 2.6, tva: 2.4, tvwa: 2.4, lamp: 3.6, tube: 3, tlamp: 2.4, dlamp: 2.2, pend: 3.8, ceil: 4.2, spot: 3.6, spot2: 3.2, pendbar: 4, lpanel: 5, qpanel: 3.4, wlamp: 2.6, fairy: 1.7, strip: 1.9, cube: 3, candle: 1.5, lantern: 2.2, xmas: 3, stick: 3.2, tstick: 2.2, lbar: 1.8, lbarh: 1.8, globe: 2.2, portable: 1.9, filament: 2.8, pend3: 4, spot1: 2.8, downl: 2.4, track: 2.6, mirlamp: 2.2, outwall: 2.4, bollard: 2, gspot: 1.8 };
const SHADE = "#5a4a2818";
function roomParts(l, info, o) {
  const P = projector(o.ox, o.oy, o.oz), G = geometry(l), { w, d } = l, out = l.wall === "keine", floor = FLOORS[l.floor] ? l.floor : "holz", pat = FLOORS[floor][1], low = o.low;
  const seg = (n) => Math.max(2, Math.round(n / 1.7)), H = wallUnits(l, info, low), ox = o.ox || 0, oy = o.oy || 0;
  const line = (q, t, z, dep = 0) => q.ax === "x" ? P(q.c + dep, t, z) : P(t, q.c + dep, z);       // Punkt an der Wand; dep = in den Raum hinein
  let edge = "", ground = "";
  for (const q of G.walls) if (!q.back) {        // Kante in der Farbe des Bodens, abgedunkelt
    const f = [line(q, q.a, 0), line(q, q.b, 0), line(q, q.b, -.7), line(q, q.a, -.7)];
    edge += poly(f, out && l.rail === 3 ? "var(--f-zinc-2)" : `var(--fl-${floor})`) + poly(f, q.ax === "x" ? "#1c140c70" : "#1c140c48");
  }
  for (const r of G.rects) {
    ground += poly([P(r.x, r.y), P(r.x + r.w, r.y), P(r.x + r.w, r.y + r.d), P(r.x, r.y + r.d)], `var(--fl-${floor})`, ` stroke="var(--fl-${floor})" stroke-width=".5"`);
    if (pat === 3) { ground += boards(P, r, low); continue; }
    if (pat === 4) continue;
    if (pat) for (let i = 1; i < seg(w); i++) { const x = i * w / seg(w); if (x > r.x && x < r.x + r.w) ground += `<polyline points="${pts([P(x, r.y), P(x, r.y + r.d)])}" class="plank"/>`; }
    if (pat === 2) for (let i = 1; i < seg(d); i++) { const y = i * d / seg(d); if (y > r.y && y < r.y + r.d) ground += `<polyline points="${pts([P(r.x, y), P(r.x + r.w, y)])}" class="plank"/>`; }
  }
  if (pat === 4) ground += greenRoof(P, G.rects, G.walls, low);
  if (o.bare) edge = ground = "";      // steht auf dem Dach: das Dach zeichnet floorPicture
  const parts = [], part = (x, y, pw, pd, svg) => parts.push({ x: x + ox, y: y + oy, w: pw, d: pd, svg });

  /* Waende mit ihren Fenstern und Tueren */
  const ops = out ? [] : opsOf(l, info).map((op, n) => ({ op, n, ...placeOp(op, l) }));
  // Heizkoerper: flacher Kasten mit Rippen; orange, solange die Heizung laeuft
  const radiator = ({ op, n, q, a, b }) => {
    if (low) return "";
    const size = opHeight(op), k = Math.min(1, H / 3.2), lo = size.lo * k, hi = size.hi * k, inn = q.back ? 1 : -1, at = (t, z, dep = .34) => line(q, t, z, dep * inn), own = COLORS[op.c] ? op.c : "white", col = (k) => info.heat ? "var(--heat)" : `var(--f-${own}-${k})`;
    const front = [at(a, lo), at(b, lo), at(b, hi), at(a, hi)], ribs = Math.max(3, Math.round((b - a) / .42)); let g = "";
    g += poly([at(b, lo, 0), at(b, lo), at(b, hi), at(b, hi, 0)], col(3), ' class="radl"') + (info.heat ? poly([at(b, lo, 0), at(b, lo), at(b, hi), at(b, hi, 0)], "#0003") : "");
    g += poly(front, col(2), ' class="radl"') + poly([at(a, hi, 0), at(b, hi, 0), at(b, hi), at(a, hi)], col(1), ' class="radl"') + (info.heat ? poly([at(a, hi, 0), at(b, hi, 0), at(b, hi), at(a, hi)], "#fff5") : "");
    for (let i = 1; i < ribs; i++) { const t = a + (b - a) * i / ribs; g += `<polyline points="${pts([at(t, lo + .15), at(t, hi - .15)])}" class="rib"/>`; }
    if (o.edit) g = `<g class="mv" data-drag="op" data-id="${n}">${g}${poly(front, "transparent", o.sel === "op" + n ? ' class="picked"' : "")}</g>`;
    return q.back ? g : `<g opacity=".5">${g}</g>`;
  };
  const badges = [];                   // kleine Schilder: Restzeit der Haushaltsgeraete
  const labels = [];                   // Namen der Raeume hinter den Tueren, nur beim Einrichten
  const opening = ({ op, n, q, a, b }) => {
    if (op.t === "rad") return radiator({ op, n, q, a, b });
    if (o.edit && op.to && info.nameOf?.(op.to)) labels.push([info.nameOf(op.to), line(q, (a + b) / 2, opHeight(op).hi * H / WALL + .35)]);
    const fill = OPS[op.t][4], size = opHeight(op), open = !!(op.e && info.isOpen?.(op.e)), inn = q.back ? 1 : -1, W = b - a;
    const lo = size.lo * H / WALL, hi = size.hi * H / WALL, at = (t, z, dep = 0) => line(q, t, z, dep * inn);
    const quad = (t1, t2, z1, z2, c, x = ' class="frame"') => poly([at(t1, z1), at(t2, z1), at(t2, z2), at(t1, z2)], c, x);
    const own = COLORS[op.c] ? op.c : OPS[op.t][5], leaf = fill !== "glass" && fill !== "none", glass = fill === "glass", st = wallStyle(l, q), picked = o.sel === "op" + n;
    const col = leaf ? `var(--f-${own}-${own === "white" ? 2 : 1})` : (glass ? "var(--glass)" : "var(--gap)") + (COLORS[op.c] ? `;stroke:var(--f-${own}-1);stroke-width:2.4` : "");
    const N = panesOf(op, W), L = W / N, { side, out: away } = swingOf(op, l, q), hinge = (side === "l") === (q.ax === "x") ? b : a, dir = hinge === b ? -1 : 1;      // hinge = Ende mit den Baendern
    const show = open || (o.edit && picked && (leaf || op.t === "french"));       // beim Einstellen offen zeigen
    let g = "";
    // Fenster vor einer offenen Seite: Bruestung andeuten, damit es nicht in der Luft haengt
    if (!q.back && st.h === "keine" && lo > .3) g += `<g opacity=".6">${quad(a - .25, b + .25, 0, lo, `var(--wl-${st.c})`, "")}</g>`;
    g += quad(a, b, lo, hi, show && N === 1 ? "var(--gap)" : col, ' class="frame"');
    if (!low) for (let i = 1; i < N; i++) g += `<polyline points="${pts([at(a + i * L, lo), at(a + i * L, hi)])}" class="frame"${COLORS[op.c] ? ` style="stroke:var(--f-${own}-1);stroke-width:2.4"` : ""}/>`;
    if (show) {                        // Fluegel steht offen, die Oeffnung dahinter ist hell
      // nach aussen hinter eine Wand: so weit geoeffnet, dass das Blatt in der Oeffnung sichtbar bleibt
      const slim = away && q.back && hinge === b, far = hinge + dir * L * (slim ? .8 : .15), dep = L * (slim ? .5 : .85) * (away ? -1 : 1);
      if (N > 1) g += quad(hinge, hinge + dir * L, lo, hi, "var(--gap)");
      const wing = poly([at(hinge, lo), at(far, lo, dep), at(far, hi, dep), at(hinge, hi)], col, leaf ? ' class="leafl"' : ' class="frame"');
      if (away && q.back) {            // geht hinter die Wand: nur durch die Oeffnung zu sehen
        const hole = pts([at(a, lo), at(b, lo), at(b, hi), at(a, hi)]), cid = "cp" + hole.replace(/[^0-9]/g, "_");
        g += `<clipPath id="${cid}"><polygon points="${hole}"/></clipPath><g clip-path="url(#${cid})">${wing}</g>`;
      } else g += wing;
    } else if (leaf) {                 // Klinke auf der Seite gegenueber den Baendern
      const k = hinge + dir * (W - .32); g += quad(k - .13, k + .13, hi * .47, hi * .47 + .16, own === "dark" ? "var(--f-soft-1)" : "var(--f-dark-1)", "");
    }
    const cover = op.b === "-" || !glass ? null : op.b ? info.coverOf?.(op.b) : info.cover;
    if (cover != null) {               // Rollladen in seiner echten Stellung, bewusst ohne Text
      const z = hi - (hi - lo) * (1 - cover / 100), step = Math.max(.3, (hi - lo) / 7);
      if (cover < 100) {
        g += quad(a, b, z, hi, "var(--blind)", "");
        if (!low) for (let y = hi - step; y > z + .12; y -= step) g += `<polyline points="${pts([at(a, y), at(b, y)])}" class="slat"/>`;
      }
      if (!low) {                      // Endstab, Rahmen darueber und Kasten
        if (cover < 100) g += quad(a, b, z, Math.min(hi, z + .16), "var(--f-dark-2)", "");
        g += quad(a, b, lo, hi, "none") + quad(a - .1, b + .1, hi, hi + .42, "var(--f-white-1)", ' class="radl"');
      }
    }
    if (o.edit) g += quad(a, b, lo, hi, "transparent", picked ? ' class="picked"' : "");
    const see = q.back ? "" : ` opacity="${cover != null ? .92 : glass ? .75 : .6}"`;             // vordere Waende bleiben durchsichtig
    return o.edit ? `<g class="mv" data-drag="op" data-id="${n}"${see}>${g}</g>` : see ? `<g${see}>${g}</g>` : g;
  };
  G.walls.forEach((q, n) => {
    if (out) return;
    const st = wallStyle(l, q), h = st.h === "hoch" ? H : st.h === "niedrig" ? Math.min(1.3, H * .55) : 0, face = [line(q, q.a, 0), line(q, q.b, 0), line(q, q.b, h), line(q, q.a, h)];
    let g = "";
    if (h) {
      const see = !q.back && st.h === "hoch" ? ' opacity=".35"' : "", lip = -.35;
      g = poly(face, `var(--wl-${st.c})`, see) + (q.ax === "y" ? poly(face, SHADE, see) : "") +
        poly([line(q, q.a + (q.back ? lip : 0), h, lip), line(q, q.b, h, lip), line(q, q.b, h), line(q, q.a, h)], "var(--wall-top)", see);
    }
    const mine = ops.filter((x) => x.q === q).map(opening).join("");
    if (o.edit) {
      const base = `<polyline points="${pts([line(q, q.a, 0), line(q, q.b, 0)])}" class="edge${h ? " has" : ""}${o.sel === "wall" + n ? " pick2" : ""}"/><polyline points="${pts([line(q, q.a, 0), line(q, q.b, 0)])}" class="hit"/>`;
      g = `<g class="tap" data-drag="wall" data-id="${n}">${g}${h && o.sel === "wall" + n ? poly(face, "transparent", ' class="picked"') : ""}${base}</g>`;
    }
    if (low && !q.back && !h) return;
    if (g || mine) q.ax === "x" ? part(q.c, q.a, 0, q.b - q.a, g + mine) : part(q.a, q.c, q.b - q.a, 0, g + mine);
  });

  /* Gelaender um Balkon oder Terrasse, 1 m hoch. Es fehlt, wo das Haus anschliesst: im Haus an den
   * Nachbarraeumen (o.near), im einzelnen Bild am Ausschnitt der Form. */
  if (out && l.rail === 3) for (const q of G.walls) {      // Attika: flache Blechkante rundum, auch am Nachbarn
    const t = .8, c0 = q.back ? q.c : q.c - t, h = low ? .7 : .9, g = boxSvg(P, q.ax === "x" ? [c0, q.a, 0, t, q.b - q.a, h, "zinc"] : [q.a, c0, 0, q.b - q.a, t, h, "zinc"]);
    q.ax === "x" ? part(q.c, q.a, 0, q.b - q.a, g) : part(q.a, q.c, q.b - q.a, 0, g);
  }
  else if (out && l.rail) {
    const top = (1 / VUNIT) * (low ? Math.max(.62, H / WALL) : .8), next = o.near || G.cuts.map(([x, y, w2, d2]) => ({ x, y, w: w2, d: d2 }));
    for (const q of G.walls) {
      let free = [[q.a, q.b]];
      for (const r of next) {          // Abschnitte entfernen, an denen ein Raum liegt
        const [c0, c1, t0, t1] = q.ax === "x" ? [r.x, r.x + r.w, r.y, r.y + r.d] : [r.y, r.y + r.d, r.x, r.x + r.w];
        if (q.c < c0 - .35 || q.c > c1 + .35) continue;
        free = free.flatMap(([a, b]) => [[a, Math.min(b, t0)], [Math.max(a, t1), b]].filter(([x, y]) => y - x > .3));
      }
      for (const [a, b] of free) {
        const n = Math.max(1, Math.round((b - a) / 3.2)), rail = (z) => `<polyline points="${pts([line(q, a, z), line(q, b, z)])}" class="rail"/>`;
        if (l.rail === 2) {          // gemauerte Bruestung mit Blechabdeckung und Handlauf. Vorn durchscheinend, damit man den Boden sieht
          const inn = (q.back ? .45 : -.45), box = (z, h, c, e = 0) => { const k = [q.c, q.c + inn + (q.back ? e : -e)], c0 = Math.min(...k), dep = Math.abs(k[1] - k[0]); return boxSvg(P, q.ax === "x" ? [c0, a, z, dep, b - a, h, c] : [a, c0, z, b - a, dep, h, c]); };
          const wallTop = top * .86, g2 = `<g${q.back ? "" : ' opacity=".55"'}>${box(0, wallTop, "white")}${box(wallTop, .1, "grey", .06)}</g>${[...Array(n + 1)].map((_, i) => a + (b - a) * i / n).map((t) => `<polyline points="${pts([line(q, t, wallTop), line(q, t, top)])}" class="rail"/>`).join("")}${rail(top)}`;
          q.ax === "x" ? part(q.c, a, 0, b - a, g2) : part(a, q.c, b - a, 0, g2); continue;
        }
        const g = poly([line(q, a, 0), line(q, b, 0), line(q, b, top), line(q, a, top)], "var(--glass)", ' opacity=".22"') + rail(top) + rail(top * .12) + Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n).map((t) => `<polyline points="${pts([line(q, t, 0), line(q, t, top)])}" class="rail"/>`).join("");
        q.ax === "x" ? part(q.c, a, 0, b - a, g) : part(a, q.c, b - a, 0, g);
      }
    }
  }

  /* Moebel: flache Teppiche gehoeren zum Boden, Wandleuchten zur Wand,
   * Tischlampen und Haengeleuchten zu dem Moebel, auf oder ueber dem sie sind */
  const placed = l.items.map((it) => clampItem(it, l)), hosts = [];
  const lightOf = (it) => {            // brennt die Leuchte, und in welcher Farbe?
    const c = LAMPED.includes(it.t) ? (it.e && info.lightOf?.(it.e)) || null : !LIGHTS.includes(it.t) ? null : it.e ? info.lightOf?.(it.e) || null : info.lit ? Object.assign([...info.color], { level: info.level }) : null;
    return c && GLOWS[it.g] ? Object.assign([...GLOWS[it.g][1]], { level: c.level }) : c;
  };
  let over = "";                       // Leuchten unter der Decke zuletzt zeichnen
  // Haushaltsgeraete: fest zugeordnet oder das erste passende Moebel
  const M = info.machines || [], used = new Set(l.items.map((it) => it.e)), machine = new Map();
  if (info.badges && !low && !o.edit) placed.forEach((c, n) => {
    if (!MACHINES[c.t] || c.e === "-") return;
    const m = c.e ? info.machineOf?.(c.e) : M.find((x) => !used.has(x.id) && MACHINES[c.t].test(x.name)); if (!m) return;
    used.add(m.id); if (m.short) machine.set(n, m);
  });
  const draw = (n, c) => {
    if (machine.has(n)) { const m = machine.get(n), [iw, id] = sizeOf(c); badges.push([m.short, P(c.x + iw / 2, c.y + id / 2, 3.4), m.run ? "run" : m.bad ? "bad" : "done"]); }
    const [iw, id] = sizeOf(c), z = c.z || (hangs(c.t) || (canLift(c.t) && c.iz) ? itemBoxes(c, H, low)[0].z : 0), lt = lightOf(c), g = itemSvg(P, c, H, lt, low, SCREENS.includes(c.t) && (c.v ? !!info.tvOn?.(c.v) : !!lt));
    // Im geoeffneten Raum schaltet Antippen die zugeordnete Lampe
    if (o.tap && (LIGHTS.includes(c.t) || LAMPED.includes(c.t)) && c.e && info.canTap?.(c.e)) return `<g class="hr tapl" data-act="toggle" data-e="${c.e.replace(/[^a-z0-9_.]/g, "")}" role="button" tabindex="0" aria-label="${info.canTap(c.e)}">${g}</g>`;
    // Lautsprecher: Notenzeichen, solange dort etwas laeuft
    if (SPEAKERS.includes(c.t) && c.v && !o.edit) {
      const on = info.soundOn?.(c.v), top = P(c.x + iw / 2, c.y + id / 2, (c.z || 0) + Math.max(...itemBoxes({ ...c, z: 0 }, H, low).map((b) => b.z + b.h)) + .5), o0 = P(0, 0, 0), o1 = P(1, 0, 0), k = Math.hypot(o1[0] - o0[0], o1[1] - o0[1]) * (low ? .09 : .06);      // Groesse nach dem Massstab des Bildes
      const n2 = on ? `<g class="note" transform="translate(${top[0].toFixed(2)} ${top[1].toFixed(2)}) scale(${k})"><path d="M21,3V15.5A3.5,3.5 0 0,1 17.5,19A3.5,3.5 0 0,1 14,15.5A3.5,3.5 0 0,1 17.5,12C18.04,12 18.55,12.12 19,12.34V6.47L9,8.6V17.5A3.5,3.5 0 0,1 5.5,21A3.5,3.5 0 0,1 2,17.5A3.5,3.5 0 0,1 5.5,14C6.04,14 6.55,14.12 7,14.34V6L21,3Z" transform="translate(-12 -24)"/></g>` : "";
      return o.tap && info.soundName?.(c.v) ? `<g class="hr tapl" data-act="mopen" data-e="${c.v.replace(/[^a-z0-9_.]/g, "")}" role="button" tabindex="0" aria-label="${tr("{0} bedienen", info.soundName(c.v))}">${g}${n2}</g>` : g + n2;
    }
    return !o.edit ? g : `<g class="mv" data-drag="item" data-id="${n}">${g}${poly([P(c.x, c.y, z), P(c.x + iw, c.y, z), P(c.x + iw, c.y + id, z), P(c.x, c.y + id, z)], "transparent", o.sel === n ? ' class="picked"' : "")}</g>`;
  };
  placed.forEach((c, n) => {
    if (ONTOP.includes(c.t) || c.t === "pergola") return;      // die Pergola kommt zuletzt und nimmt auf, was unter ihr steht
    const [iw, id] = sizeOf(c), g = draw(n, c);
    if (ALOFT.includes(c.t)) { over += g; return; }
    if (HUNG.includes(c.t)) {          // an der hinteren Wand: gleich mit der Wand zeichnen
      const wall = parts.find((p) => c.r % 2 ? !p.d && Math.abs(p.y - oy - c.y) < .1 && c.x < p.x - ox + p.w && c.x + iw > p.x - ox : !p.w && Math.abs(p.x - ox - c.x) < .1 && c.y < p.y - oy + p.d && c.y + id > p.y - oy);
      if (wall) { wall.svg += g; return; }
    }
    if (c.t === "stairs") {            // Boden darunter; nach unten: Oeffnung im Boden, durch die man die Stufen sieht
      const area = [P(c.x, c.y), P(c.x + iw, c.y), P(c.x + iw, c.y + id), P(c.x, c.y + id)], grab = (x) => o.edit ? `<g class="mv" data-drag="item" data-id="${n}">${x}${poly(area, "transparent", o.sel === n ? ' class="picked"' : "")}</g>` : x;
      const box = itemBoxes(c, H, low), rails = stairRails(c, H / WALL).map((q) => `<polyline points="${pts(q.map((p) => P(...p)))}" class="rail"/>`).join(""), draws = (list) => list.map((b) => boxSvg(P, [b.x, b.y, b.z, b.w, b.d, b.h, b.c])).join("");
      if (!c.dn) { ground += poly(area, `var(--fl-${floor})`); part(c.x, c.y, iw, id, grab(draws(box) + rails)); return; }
      const deep = Math.min(...box.map((b) => b.z)), cid = "st" + pts(area).replace(/[^0-9]/g, "_");
      ground += grab(`<clipPath id="${cid}"><polygon points="${pts(area)}"/></clipPath><g clip-path="url(#${cid})">${poly(area, "var(--f-dark-3)")}${poly([P(c.x, c.y), P(c.x, c.y + id), P(c.x, c.y + id, deep), P(c.x, c.y, deep)], "var(--f-soft-2)")}${poly([P(c.x, c.y), P(c.x + iw, c.y), P(c.x + iw, c.y, deep), P(c.x, c.y, deep)], "var(--f-soft-3)")}${draws(box)}</g>${poly(area, "none", ' class="well"')}`);
      if (rails) part(c.x, c.y, iw, id, rails); return;
    }
    if (boxesOf(c.t).every((b) => b[2] + b[5] <= .1)) { ground += g; return; }
    part(c.x, c.y, iw, id, g); hosts.push({ c, p: parts[parts.length - 1] });
  });
  placed.forEach((c, n) => {
    if (!ONTOP.includes(c.t)) return;
    const [iw, id] = sizeOf(c), mx = c.x + iw / 2, my = c.y + id / 2;
    const under = hosts.filter(({ c: q }) => { const [w2, d2] = sizeOf(q); return mx > q.x && mx < q.x + w2 && my > q.y && my < q.y + d2; }).pop();
    if (!under) { part(c.x, c.y, iw, id, draw(n, c)); return; }
    const top = c.t === "pend" || (canLift(c.t) && c.iz != null) ? 0 : surface(under.c, mx, my, H, low);      // eigene Hoehe geht vor
    under.p.svg += draw(n, { ...c, z: top });
  });
  /* Lichtschein: nur dort, wo eine Leuchte brennt. Auf dem Boden ein weicher Fleck in ihrer Farbe,
   * am Schirm der Schein aus itemSvg. Brennt nur Licht, das nicht im Raum eingezeichnet ist,
   * gibt es einen dezenten Fleck in der Raummitte. */
  const B = G.big, pools = [], pool = (x, y, R, c, k) => pools.push(low ? { x, y, R: R * 1.75, c, k: Math.min(.95, k * 1.6 + .1) } : { x, y, R: R * 1.35, c, k });      // im Haus kraeftiger, damit Licht auf einen Blick auffaellt
  placed.forEach((c) => {
    const light = lightOf(c); if (!light) return;
    const [iw, id] = sizeOf(c), cx = c.x + iw / 2, cy = c.y + id / 2, lv = light.level ?? 1, R = (POOL[c.t] || 3) * scaleOf(c);
    if (c.t === "pergola") {           // Lichtband rundum im Rahmen
      const side = (x, y, dx, dy, len) => { const k = Math.max(2, Math.round(len / 2.6)); for (let i = 0; i < k; i++) pool(x + dx * (i + .5) / k, y + dy * (i + .5) / k, R, light, low ? .02 + .08 * lv : .14 + .2 * lv); };
      side(c.x + .9, c.y, 0, id, id); side(c.x + iw - .9, c.y, 0, id, id); side(c.x, c.y + .9, iw, 0, iw); side(c.x, c.y + id - .9, iw, 0, iw); return;
    }
    if (!["fairy", "strip", "downl", "track"].includes(c.t)) return pool(cx, cy, R, light, .3 + .45 * lv);
    const long = Math.max(iw, id), n = Math.max(1, Math.round(long / 2.6));                         // Lichterkette und LED-Streifen leuchten auf ganzer Laenge
    for (let i = 0; i < n; i++) { const t = (i + .5) / n * long; pool(iw > id ? c.x + t : cx, iw > id ? cy : c.y + t, R, light, .16 + .2 * lv); }
  });
  if (info.lit && !pools.length) {     // am ehesten haengt die Lampe ueber dem Esstisch, sonst in der Raummitte
    const t = placed.find((c) => c.t === "dtable"), [tw, td] = t ? sizeOf(t) : [];
    pool(t ? t.x + tw / 2 : B.x + B.w / 2, t ? t.y + td / 2 : B.y + B.d / 2, Math.max(2.6, Math.min(6, Math.min(B.w, B.d) * .5)), info.color, .2 + .25 * info.level);
  }
  let shine = "";
  if (pools.length) {
    const cid = "fl" + G.rects.map((q) => P(q.x, q.y).map((n) => Math.round(n)).join("_") + "_" + Math.round(q.w * 9) + "_" + Math.round(q.d * 9)).join("_").replace(/-/g, "m"), grads = new Map();
    const spots = pools.map((q) => {
      const rgb = q.c.slice(0, 3).join(","), gid = "po" + rgb.replace(/,/g, "_"), [x, y] = P(q.x, q.y); grads.set(gid, rgb);
      return `<ellipse cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" rx="${(q.R * 1.2247 * S).toFixed(1)}" ry="${(q.R * .7071 * S).toFixed(1)}" fill="url(#${gid})" opacity="${q.k.toFixed(2)}"/>`;
    }).join("");
    // Im Haus darf das Licht in offen angrenzende Raeume scheinen (o.open), sonst endet es am eigenen Boden
    const own = `${G.rects.map((q) => ({ ...q })).concat(o.open || []).map((q) => `<polygon points="${pts([P(q.x, q.y), P(q.x + q.w, q.y), P(q.x + q.w, q.y + q.d), P(q.x, q.y + q.d)])}"/>`).join("")}`;
    shine = `<defs><clipPath id="${cid}">${own}</clipPath>${[...grads].map(([k, c]) => `<radialGradient id="${k}"><stop offset="0" stop-color="rgb(${c})"/><stop offset=".5" stop-color="rgb(${c})" stop-opacity=".6"/><stop offset="1" stop-color="rgb(${c})" stop-opacity="0"/></radialGradient>`).join("")}</defs><g clip-path="url(#${cid})" class="pool" pointer-events="none">${spots}</g>`;
    if (!low) ground += shine;          // im Haus zeichnet floorPicture den Schein ueber alle Boeden
  }
  // Person, wenn Bewegung oder Praesenz erkannt ist; beim Einrichten immer, damit man sie verschieben kann
  if (!o.noman && (!out || info.motion)) if (info.motion || (o.edit && info.motion != null)) {
    const [mx, my] = manSpot(l, H, low), [px, py] = P(mx, my).map((n) => +n.toFixed(1));
    const man = `<ellipse cx="${px}" cy="${py}" rx="9" ry="4.5" style="fill:#0003"/><path d="M${px - 7} ${py}v-17a7 7 0 0 1 14 0v17a7 3.4 0 0 1 -14 0z" style="fill:var(--acc)"/><circle cx="${px}" cy="${py - 30}" r="6.5" style="fill:var(--acc)"/>`;
    part(mx - .6, my - .6, 1.2, 1.2, o.edit ? `<g class="mv" data-drag="man" data-id="0">${man}<ellipse cx="${px}" cy="${py}" rx="11" ry="6" fill="transparent"${o.sel === "man0" ? ' class="picked"' : ""}/></g>` : `<g class="man">${man}</g>`);
  }
  if (info.robot && !o.edit) {         // Saugroboter: der Weg bleibt im Raum, im Haus auch frei von den Waenden davor
    const rim = low ? 3.2 : 1.7, x0 = B.x + Math.max(1.4, B.w - (low ? 3.4 : 2.6)), y1 = Math.max(1.4, B.d - rim), way = Math.max(0, Math.min(3.4, y1 - 1.4)), y0 = B.y + y1 - way;
    const [rx, ry] = P(x0, y0, .1).map((n) => +n.toFixed(1));
    part(x0 - .8, y0 - .8, 1.6, way + 1.6, `<g class="bot" style="--bx:${(-way * .866 * S).toFixed(1)}px;--by:${(way * .5 * S).toFixed(1)}px"><ellipse cx="${rx}" cy="${ry + 3}" rx="15" ry="8" style="fill:var(--f-dark-2)"/><ellipse cx="${rx}" cy="${ry}" rx="15" ry="8" style="fill:var(--f-white-1)"/><ellipse cx="${rx}" cy="${ry - 1}" rx="5" ry="2.6" style="fill:var(--acc)"/></g>`);
  }
  if (over && low) part(l.w * .4, l.d * .4, .1, .1, over);
  /* Pergola: Was mit der Mitte darunter steht, wird mit ihr zu einem Teil, sonst stimmt die Reihenfolge nicht:
   * erst Pfosten, Moebel und Personen von hinten nach vorn, dann das Dach. */
  placed.forEach((c, n) => {
    if (c.t !== "pergola") return;
    const [iw, id] = sizeOf(c), X = c.x + ox, Y = c.y + oy, B = itemBoxes(c, H, low), lt = lightOf(c), hold = (g) => !o.edit ? g : `<g class="mv" data-drag="item" data-id="${n}">${g}</g>`;
    const tap = o.tap && c.e && info.canTap?.(c.e), wrap = (g) => tap ? `<g class="hr tapl" data-act="toggle" data-e="${c.e.replace(/[^a-z0-9_.]/g, "")}" role="button" tabindex="0" aria-label="${tap}">${g}</g>` : hold(g);
    const under = parts.filter((p) => { const mx = p.x + p.w / 2, my = p.y + p.d / 2; return p.w && p.d && mx > X && mx < X + iw && my > Y && my < Y + id; }), posts = B.filter((b) => b.z < .5).map((b) => ({ x: b.x + ox, y: b.y + oy, w: b.w, d: b.d, svg: hold(boxSvg(P, [b.x, b.y, b.z, b.w, b.d, b.h, b.c])) }));
    for (const p of under) parts.splice(parts.indexOf(p), 1);
    const mark = o.edit && o.sel === n ? poly([P(c.x, c.y), P(c.x + iw, c.y), P(c.x + iw, c.y + id), P(c.x, c.y + id)], "transparent", ' class="picked" pointer-events="none"') : "";
    part(c.x, c.y, iw, id, backToFront([...under, ...posts]).map((p) => p.svg).join("") + wrap(pergolaRoof(P, c, B, lt, (c.v && info.coverOf?.(c.v)) ?? 0, low, o.edit)) + mark);
  });
  return { edge, ground, shine: low ? shine : "", parts, labels, badges, over: low ? "" : over };
}

// Reihenfolge merken: sie haengt nur von der Lage ab, nicht von Licht oder Bewegung
const ORDER = new Map();
function sorted(parts) {
  const key = parts.map((p) => `${p.x},${p.y},${p.w},${p.d}`).join("|"); let o = ORDER.get(key);
  if (!o) { o = backToFront(parts.map((p, i) => ({ x: p.x, y: p.y, w: p.w, d: p.d, i }))).map((p) => p.i); if (ORDER.size > 80) ORDER.clear(); ORDER.set(key, o); }
  return o.map((i) => parts[i]);
}

export function roomPicture(areaId, l, info, o = {}) {
  const out = l.wall === "keine", { w, d } = l, H = wallUnits(l, info, false), P = projector(), B = geometry(l).big, id = "g" + String(areaId).replace(/\W/g, "_");
  const { edge, ground, parts, labels, badges, over } = roomParts(l, info, o);
  // Oberkante des Bildes: Wand und hohe Moebel muessen hineinpassen
  const high = l.items.map((it) => { const c = clampItem(it, l), [iw, id] = sizeOf(c); return Math.max(...boxesOf(it.t, undefined, it).map((b) => b[2] + b[5])) * (it.t === "stairs" ? H / WALL : it.t === "pergola" ? Math.min(1, Math.max(H / WALL, .72)) : 1) * S - (c.x + c.y + (iw + id) * .15) * .5 * S; });
  const top = Math.ceil(Math.max(out ? (o.edit ? 40 : 20) : H * S + 8, ...high.map((n) => n + 6)));
  const body = sorted(parts).map((p) => p.svg).join("");
  // Schrift beim Einrichten immer etwa gleich gross, egal wie gross der Raum ist
  const fs = Math.max(6, Math.min(18, 13.5 * Math.max(((w + d) * .866 * S + 16) / (o.fit?.[0] || 700), ((w + d) * .5 * S + top + 10) / (o.fit?.[1] || 400))));
  const names = labels.map(([t, [x, y]]) => `<text class="lbl" style="--ls:${fs.toFixed(1)}px" x="${x.toFixed(1)}" y="${y.toFixed(1)}">${t.replace(/[&<>]/g, "")}</text>`).join("");
  let grip = "";
  if (o.edit && shapeOf(l)) for (const i of shapeOf(l).k === "f" ? [0, 1] : [0]) { const [gx, gy] = P(...gripOf(l, i)); grip += `<g class="mv" data-drag="cut" data-id="${i}"><circle cx="${gx.toFixed(1)}" cy="${gy.toFixed(1)}" r="11" fill="transparent"/><circle cx="${gx.toFixed(1)}" cy="${gy.toFixed(1)}" r="4.5" class="grip"/></g>`; }
  // Schilder: Schrift im Verhaeltnis zum Bild, damit sie auf Kacheln lesbar bleibt
  const bs = Math.max(((w + d) * .866 * S + 16) * .047, ((w + d) * .5 * S + top + 10) * .055, ZOOM * .866 * S * .047);
  const signs = badges.map(([t, [x, y], c]) => { const bw = bs * (t.length * .56 + 1), bh = bs * 1.5; return `<g class="bdg ${c}"><rect x="${(x - bw / 2).toFixed(1)}" y="${(y - bh / 2).toFixed(1)}" width="${bw.toFixed(1)}" height="${bh.toFixed(1)}" rx="${(bh / 2).toFixed(1)}"/><text x="${x.toFixed(1)}" y="${(y + bs * .35).toFixed(1)}" style="font-size:${bs.toFixed(1)}px">${t.replace(/[&<>]/g, "")}</text></g>`; }).join("");
  const more = o.edit ? 0 : Math.max(0, ZOOM - w - d), px = more * .433 * S, py = more * .25 * S;      // gleichmaessiger Rand um kleine Raeume
  return `<svg viewBox="${(-d * .866 * S - 8 - px).toFixed(1)} ${(-top - py).toFixed(1)} ${((w + d) * .866 * S + 16 + px * 2).toFixed(1)} ${((w + d) * .5 * S + top + 10 + py * 2).toFixed(1)}"${o.edit || o.tap ? "" : ' aria-hidden="true"'}>${edge}${ground}${body}${over}${signs}${names}${grip}</svg>`;
}
// Anfasser an der inneren Ecke des Ausschnitts; dragCut rechnet eine neue Lage zurueck
export function gripOf(l, n = 0) { const [x, y, w, d] = cutsOf(l)[n]; return [x > 0 ? x : x + w, y > 0 ? y : y + d]; }
export function dragCut(l, gx, gy, n = 0) {     // n = welcher Ausschnitt (nur Flur-Form hat zwei)
  const q = shapeOf(l), { w: W, d: D } = l, turned = q.r % 2 && (q.k === "t" || q.k === "u"), [x0, y0] = cutsOf(l)[n];
  const ex = x0 > 0 ? W - gx : gx, ey = y0 > 0 ? D - gy : gy;                      // Abstand von der aeusseren Ecke
  if (q.k === "f") return n ? { ...q, cw2: ex, cd2: ey } : { ...q, cw: ex, cd: ey };
  if (q.k === "u") return turned ? { ...q, cd: ex, cw: 2 * Math.abs(gy - D / 2) } : { ...q, cw: 2 * Math.abs(gx - W / 2), cd: ey };
  return turned ? { ...q, cd: ex, cw: ey } : { ...q, cw: ex, cd: ey };
}
/* Eine Wand verschieben: aussen aendert sich die Raumgroesse, innen der Ausschnitt.
 * Rueckgabe: geaenderte Einrichtung und Versatz des Raums im Grundriss (hintere Waende) */
export function dragWall(l, q, delta) {
  const x = q.ax === "x", key = x ? "w" : "d", ax = x ? "x" : "y", full = l[key];
  const move = (list, by, far) => list?.map((o) => ({ ...o, [ax]: far && Math.abs(o[ax] - full) < .3 ? o[ax] + by : far ? o[ax] : Math.abs(o[ax]) < .01 ? 0 : o[ax] + by }));
  if (Math.abs(q.c - full) < .02 || Math.abs(q.c) < .02) {
    const size = Math.max(MIN, Math.min(MAX, dm(full + (q.c > .02 ? delta : -delta)))), by = size - full, n = { ...l, [key]: size };
    n.ops = move(l.ops, by, !!q.c); n.walls = move(l.walls, by, !!q.c);
    n.items = (q.c ? l.items : l.items.map((i) => ({ ...i, [ax]: i[ax] + by }))).map((i) => clampItem(i, n));
    if (l.man && q.c < .02) n.man = x ? [l.man[0] + by, l.man[1]] : [l.man[0], l.man[1] + by];
    return { look: n, shift: q.c ? [0, 0] : x ? [-by, 0] : [0, -by] };
  }
  // Flur-Form: zu welchem der beiden Ausschnitte gehoert die Wand?
  const mid = (q.a + q.b) / 2, m = shapeOf(l).k === "f" ? Math.max(0, cutsOf(l).findIndex((c, i) => Math.abs(gripOf(l, i)[x ? 0 : 1] - q.c) < .1 && mid > c[x ? 1 : 0] && mid < c[x ? 1 : 0] + c[x ? 3 : 2])) : 0;
  const [gx, gy] = gripOf(l, m), g = x ? gx : gy, to = Math.abs(q.c - g) < .1 ? g + delta : g - delta;       // gespiegelte Wand bei T, U und Z
  return { look: { ...l, shape: dragCut(l, x ? to : gx, x ? gy : to, m) }, shift: [0, 0] };
}
export function shapeIcon(k, r = 0) {  // kleine Draufsicht fuer die Auswahl
  const l = { w: 10, d: 10, shape: k === "f" ? { k, r, cw: 3, cd: 7, cw2: 4, cd2: 7 } : k ? { k, r, cw: k === "u" ? 4 : k === "l" ? 6 : 3, cd: 5 } : null };
  return `<svg viewBox="-96 -8 192 112" aria-hidden="true">${geometry(l).rects.map((q) => poly([[q.x, q.y], [q.x + q.w, q.y], [q.x + q.w, q.y + q.d], [q.x, q.y + q.d]].map(([x, y]) => projector()(x, y)), "currentColor", ' stroke="currentColor" stroke-width="1"')).join("")}</svg>`;
}

/* Aus einem L wird die Flur-Form: der Gang bleibt, wie er ist, am vorderen Ende kommt
 * hinten herum ein Stueck dazu (3,3 x 1,8 m). Moebel, Fenster und Tueren wandern mit.
 * Rueckgabe: geaenderte Einrichtung und Versatz im Grundriss, null = passt nicht */
export function hallFromL(l) {
  const q = shapeOf(l), aw = Math.min(11, MAX - l.w), ad = Math.min(6, MAX - l.d); if (q?.k !== "l" || q.r || aw < 3 || ad < 3) return null;
  const move = (list) => list?.map((o) => ({ ...o, x: o.x + aw }));
  return { look: { w: l.w + aw, d: l.d + ad, shape: { k: "f", r: 0, cw: q.cw, cd: q.cd + ad, cw2: aw, cd2: l.d }, items: move(l.items), ...(l.ops ? { ops: move(l.ops) } : {}), ...(l.walls ? { walls: move(l.walls) } : {}), ...(l.man ? { man: [l.man[0] + aw, l.man[1]] } : {}) }, shift: [-aw, 0] };
}

/* ---------- Haus: eine Etage aus allen Raeumen ----------------------------- */
// Position aller Raeume. Noch nicht angeordnete kommen der Reihe nach davor.
export function layoutFloor(rooms, looks, plan) {
  const out = {}, todo = [], box = (l, x, y) => ({ x, y, w: l.w, d: l.d, rects: geometry(l).rects });
  let y = 0;
  for (const r of rooms) { const p = plan[r.area_id], l = looks[r.area_id]; if (p) { out[r.area_id] = box(l, p[0], p[1]); y = Math.max(y, p[1] + l.d); } else todo.push(r); }
  const cols = Math.max(1, Math.ceil(Math.sqrt(todo.length * 1.3)));
  for (let i = 0; i < todo.length; i += cols) {
    let x = 0, deep = 0;
    for (const r of todo.slice(i, i + cols)) { const l = looks[r.area_id]; out[r.area_id] = box(l, x, y); x += l.w; deep = Math.max(deep, l.d); }
    y += deep;
  }
  return out;
}
const hits = (a, b, e = .02) => a.x < b.x + b.w - e && b.x < a.x + a.w - e && a.y < b.y + b.d - e && b.y < a.y + a.d - e;       // nur beruehren zaehlt nicht
export const overlaps = (a, b) => {     // beruecksichtigt Ausschnitte: Raeume duerfen ineinander greifen
  const parts = (r) => r.rects ? r.rects.map((q) => ({ x: r.x + q.x, y: r.y + q.y, w: q.w, d: q.d })) : [r];
  return hits(a, b) && parts(a).some((p) => parts(b).some((q) => hits(p, q)));
};

/* rooms: [{ id, name, note, warn, look, info }], pos aus layoutFloor
 * o.roof = Flaechen [{x,y,w,d}] des Flachdachs unter diesen Raeumen
 * o: { edit, sel, box, fit } - fit = Platz in Bildpunkten [b, h] fuer lesbare Namen; box haelt den Bildausschnitt waehrend des Ziehens fest */
/* Angehobene Raeume (look.lift in Metern): Hoehe im Bild, in Einheiten. Darunter steht die Hauswand (look.base, Vorgabe:
 * ja, ausser unter einem Balkon). Sie gilt fuer Nachbarn als Wand, dort entfaellt das Gelaender. */
export const LIFT_MAX = 9;
export const liftOf = (l) => Math.max(0, Math.min(LIFT_MAX, l?.lift || 0)) / VUNIT;
export const baseOf = (l) => liftOf(l) > 0 && (l.base ?? (l.wall !== "keine" || l.rail === 3 || !l.rail ? 1 : 0)) === 1;
/* Namensschilder im Haus. Jedes Schild sucht sich einen Platz im eigenen Raum: auf freiem Boden,
 * nahe der Mitte, nicht ueber Moebeln, nicht vor der Wand eines Nachbarraums, nicht uebereinander.
 * Brennt Licht, ist das Schild warm hinterlegt und traegt eine Lampe. Ist jemand im Raum, traegt es eine Person
 * (o.man = stattdessen die Figur im Raum). Ohne Beschriftung (o.plain) bleibt davon nur ein kleiner runder Knopf. */
const WHO = "M12 4a4 4 0 1 1 0 8 4 4 0 0 1 0-8m0 10c4.42 0 8 1.79 8 4v2H4v-2c0-2.21 3.58-4 8-4z";
const BULB = "M12 2a7 7 0 0 0-7 7c0 2.38 1.19 4.47 3 5.74V17a1 1 0 0 0 1 1h6a1 1 0 0 0 1-1v-2.26c1.81-1.27 3-3.36 3-5.74a7 7 0 0 0-7-7M9 21a1 1 0 0 0 1 1h4a1 1 0 0 0 1-1v-1H9z";
const TUNE = "M21 3v12.5a3.5 3.5 0 1 1-2-3.16V6.47L9 8.6v8.9a3.5 3.5 0 1 1-2-3.16V6L21 3z";
const SIGNS = new Map(); let pen;
function textWidth(t, px, weight) {
  pen ??= globalThis.document?.createElement("canvas").getContext("2d") || {};
  if (!pen.measureText) return t.length * px * .56;
  pen.font = `${weight} 100px Roboto, system-ui, sans-serif`; return pen.measureText(t).width * px / 100 * 1.03;
}
function signs(at, px, o, P, esc) {
  const L = at.map((r) => {
    const note = String(r.note || ""), K = r.icons || { light: true, motion: true, media: null }, lit = !!r.info.lit && !o.edit && K.light, who = !!r.info.motion && !o.edit && !o.man && K.motion, tune = !!K.media && !o.edit, icon = (lit ? px * 1.25 : 0) + (who ? px * 1.3 : 0) + (tune ? px * 1.3 : 0), most = o.edit ? 0 : (K.light && (r.info.lamp || lit) ? px * 1.25 : 0) + (K.motion && r.info.motion != null && !o.man ? px * 1.3 : 0) + (tune ? px * 1.3 : 0), wn = textWidth(r.name, px, 700), wt = note ? textWidth(note, px * .92, 600) : 0;
    // Der Wert steht hinter dem Namen oder darunter. In schmalen Raeumen gewinnt die schmalere Form
    const shape = (below, pic = icon) => { const top = pic + wn + (note && !below ? px * .4 + wt : 0); return { below, top, w: Math.max(top, below ? wt : 0) + px * 1.1, h: px * (below ? 2.65 : 1.65) }; };
    const kinds = !note ? [false] : note.length > 6 ? [true] : [false, true];
    return { r, note, lit, who, tune, icon, wn, wt, forms: kinds.map((k) => shape(k)), room: kinds.map((k) => shape(k, most)) };      // room: Platzbedarf mit allen Symbolen
  });
  // Lage merken: sie haengt von Einrichtung, Grundriss und Schildgroesse ab, nicht von Licht oder Bewegung
  const key = JSON.stringify([px, !!o.edit, !!o.man, at.map((r) => [r.id, r.x, r.y, r.look, r.info.wallHouse, r.sign]), L.map((q) => q.forms.map((f) => [f.below, Math.round(q.room[0].w / px * 2)]))]);
  let spots = SIGNS.get(key); if (!spots) { spots = o.edit ? new Map(L.map((q) => { const B = geometry(q.r.look).big; return [q.r.id, { at: P(q.r.x + B.x + B.w / 2, q.r.y + B.y + B.d / 2, liftOf(q.r.look)), n: 0 }]; })) : placeSigns(L.map((q) => ({ ...q, forms: q.room })), px, P, o.man); if (SIGNS.size > 60) SIGNS.clear(); SIGNS.set(key, spots); }
  // Geoeffneter Raum: Rahmen um sein Schild (o.sel). Er liegt zuoberst und erscheint auch ohne Beschriftung
  const act = (q) => !o.edit && !o.names && o.sel === q.r.id;
  const dots = o.plain ? L.filter((q) => !act(q) && (q.who || q.r.hot)).map((q) => { const [cx, cy] = spots.get(q.r.id).at, f = (n) => n.toFixed(1), d = px * 1.05;
    return `<g class="sgn${q.lit ? " lit" : ""}${q.r.hot ? " hot" : ""}"><circle cx="${f(cx)}" cy="${f(cy)}" r="${f(d)}"/><path class="who" transform="translate(${f(cx - px * .68)} ${f(cy - px * .7)}) scale(${(px * 1.36 / 24).toFixed(3)})" d="${WHO}"/></g>`; }).join("") : "";
  return dots + L.filter((q) => !o.plain || act(q)).sort((a, b) => act(a) - act(b)).map((q0) => {
    const spot = spots.get(q0.r.id), q = { ...q0, ...(q0.forms[spot.n] || q0.forms[0]) }, [cx, cy] = spot.at, [fx, fy] = unproject(cx, cy + liftOf(q0.r.look) * S), x0 = cx - q.top / 2, y1 = cy + (q.below ? -px * .18 : px * .35), f = (n) => n.toFixed(1);
    return `<g class="sgn${q.lit ? " lit" : ""}${q.r.hot ? " hot" : ""}${act(q) ? " act" : ""}${o.names ? ` mv${o.sel === "sign:" + q.r.id ? " pickd" : ""}" data-drag="sign" data-id="${esc(q.r.id)}" data-x="${(fx - q.r.x).toFixed(3)}" data-y="${(fy - q.r.y).toFixed(3)}` : ""}"><rect x="${f(cx - q.w / 2)}" y="${f(cy - q.h / 2)}" width="${f(q.w)}" height="${f(q.h)}" rx="${f(Math.min(q.h / 2, px * .95))}"/>${q.lit ? `<path transform="translate(${f(x0 - px * .12)} ${f(y1 - px * .92)}) scale(${(px * 1.12 / 24).toFixed(3)})" d="${BULB}"/>` : ""}${q.who ? `<path class="who" transform="translate(${f(x0 + (q.lit ? px * 1.13 : -px * .12))} ${f(y1 - px * .97)}) scale(${(px * 1.22 / 24).toFixed(3)})" d="${WHO}"/>` : ""}${q.tune ? `<path class="who" transform="translate(${f(x0 + q.icon - px * 1.3)} ${f(y1 - px * .95)}) scale(${(px * 1.14 / 24).toFixed(3)})" d="${TUNE}"/>` : ""}<text x="${f(x0 + q.icon)}" y="${f(y1)}">${esc(q.r.name)}${q.note && !q.below ? `<tspan class="nt${q.r.warn ? " wn" : ""}" dx="${f(px * .4)}">${esc(q.note)}</tspan>` : ""}</text>${q.below ? `<text class="nt${q.r.warn ? " wn" : ""}" x="${f(cx - q.wt / 2)}" y="${f(y1 + px * 1.12)}">${esc(q.note)}</text>` : ""}</g>`;
  }).join("");
}
function placeSigns(L, px, P, figure) {
  const rooms = L.map(({ r }) => ({ r, G: geometry(r.look), H: wallUnits(r.look, r.info, true) })), done = [], spots = new Map();
  // Bildflaechen aller Moebel; flache Teppiche stoeren nicht
  const things = rooms.flatMap(({ r, H }) => r.look.items.flatMap((it) => itemBoxes(clampItem(it, r.look), H, true)).filter((b) => b.z + b.h > .15).map((b) => {
    const x = r.x + b.x, y = r.y + b.y, up = liftOf(r.look), l = P(x, y + b.d)[0], m = P(x + b.w, y)[0]; return [l, P(x, y, b.z + b.h + up)[1], m, P(x + b.w, y + b.d, b.z + up)[1]]; }));
  // Angehobene Raeume verdecken, was tiefer und hinter ihnen liegt: Blick vom Punkt (x, y) schraeg nach vorn oben
  const blocks = rooms.filter(({ r }) => liftOf(r.look) > 0).flatMap(({ r, G }) => G.rects.map((k) => ({ x: r.x + k.x, y: r.y + k.y, w: k.w, d: k.d, z: liftOf(r.look) })));
  const under = (x, y, z) => blocks.some((b) => { const t0 = Math.max(0, b.x - x, b.y - y), t1 = Math.min(b.x + b.w - x, b.y + b.d - y); return b.z > z + .1 && t1 > t0 + .05 && t0 < b.z - z; });
  // Hintere Waende verdecken den Boden des Raums dahinter
  const walls = rooms.flatMap(({ r, G, H }) => (r.look.wall === "keine" ? [] : G.walls.filter((q) => q.back && wallStyle(r.look, q).h !== "keine").map((q) => ({ id: r.id, ax: q.ax, c: q.c + (q.ax === "x" ? r.x : r.y), a: q.a + (q.ax === "x" ? r.y : r.x), b: q.b + (q.ax === "x" ? r.y : r.x), h: wallStyle(r.look, q).h === "hoch" ? H : Math.min(1.3, H * .55) }))));
  const hidden = (x, y) => walls.some((q) => { const [u, v] = q.ax === "x" ? [x, y] : [y, x], t = q.c - u; return t > .05 && t < q.h && v + t > q.a - .8 && v + t < q.b + .8; });
  const area = (a, b) => Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
  const order = L.map((q, i) => ({ q, G: rooms[i].G, H: rooms[i].H })).sort((a, b) => a.q.r.w * a.q.r.d - b.q.r.w * b.q.r.d);      // kleine Raeume haben weniger Auswahl
  const put = (q, at, n) => { const f = q.forms[n]; spots.set(q.r.id, { at, n }); done.push([at[0] - f.w / 2, at[1] - f.h / 2, at[0] + f.w / 2, at[1] + f.h / 2]); };
  for (const q of L) if (q.r.sign) put(q, P(q.r.x + q.r.sign[0], q.r.y + q.r.sign[1], liftOf(q.r.look)), 0);      // von Hand gesetzt: hat Vorrang
  for (const { q, G, H } of order) {
    if (q.r.sign) continue;
    const { r } = q, B = G.big, up = liftOf(r.look), mid = P(r.x + B.x + B.w / 2, r.y + B.y + B.d / 2, up), inside = (x, y) => G.rects.some((k) => x >= r.x + k.x && x <= r.x + k.x + k.w && y >= r.y + k.y && y <= r.y + k.y + k.d);
    const [px0, py0] = manSpot(r.look, H, true), foot = P(r.x + px0, r.y + py0, up), man = [foot[0] - 8, foot[1] - 38, foot[0] + 8, foot[1] + 5], step = Math.max(.4, Math.sqrt(r.w * r.d) / 26);
    let best = [mid, 0], low = 1e9;
    q.forms.forEach((f, n) => { const full = f.w * f.h;
      for (const k of G.rects) for (let x = k.x + step / 2; x < k.x + k.w; x += step) for (let y = k.y + step / 2; y < k.y + k.d; y += step) {
        const [cx, cy] = P(r.x + x, r.y + y, up), box = [cx - f.w / 2, cy - f.h / 2, cx + f.w / 2, cy + f.h / 2];
        let s = Math.hypot(cx - mid[0], (cy - mid[1]) * 1.3) / S * .95 + n * 1.5;
        for (const fx of [-.5, -.25, 0, .25, .5]) for (const fy of [-.5, .5]) {      // liegt das ganze Schild auf sichtbarem Boden dieses Raums?
          const sx = (cx + fx * f.w) / (.866 * S), sy = (cy + up * S + fy * f.h) / (.5 * S), gx = (sx + sy) / 2, gy = (sy - sx) / 2;
          if (!inside(gx, gy)) s += 3; else if (hidden(gx, gy) || under(gx, gy, up)) s += 2.4;
        }
        if (hidden(r.x + x, r.y + y) || under(r.x + x, r.y + y, up)) s += 9;
        if (s >= low) continue;
        const pad = px * .15, wide = [box[0] - pad, box[1] - pad, box[2] + pad, box[3] + pad];
        for (const t of things) s += area(box, t) / full * 10;
        if (figure) s += area(box, man) / full * 26;
        for (const t of done) s += area(wide, t) / full * 120;
        if (s < low) { low = s; best = [[cx, cy], n]; }
      } });
    put(q, ...best);
  }
  return spots;
}

export function floorPicture(rooms, pos, o, esc) {
  const at = rooms.map((r) => ({ ...r, ...pos[r.id] })), m = o.edit ? 4 : 0;
  const roof = o.roof || [], b = o.box || [...at, ...roof].reduce((q, r) => [Math.min(q[0], r.x), Math.min(q[1], r.y), Math.max(q[2], r.x + r.w), Math.max(q[3], r.y + r.d)], [1e9, 1e9, -1e9, -1e9]).map((n, i) => n + (i < 2 ? -m : m));
  const left = (b[0] - b[3]) * .866 * S, right = (b[2] - b[1]) * .866 * S, tall = Math.max(0, ...at.map((r) => liftOf(r.look))), top = o.edit ? (b[0] + b[1]) * .5 * S - tall * S : Math.min((b[0] + b[1]) * .5 * S, ...at.map((r) => (r.x + r.y) * .5 * S - liftOf(r.look) * S)), low = (b[2] + b[3]) * .5 * S, P = projector();
  const hit = new Set(o.edit ? at.filter((r) => at.some((q) => q !== r && liftOf(q.look) === liftOf(r.look) && overlaps(q, r))).map((r) => r.id) : []);
  const hook = (r, first) => o.names ? 'class="hr"' : o.edit ? `class="mv" data-drag="room" data-id="${esc(r.id)}"` : `class="hr" data-act="room" data-id="${esc(r.id)}"${first ? ` role="button" tabindex="0" aria-label="${esc([r.name, r.note, r.info.lit ? tr("Licht an") : "", r.info.motion ? tr("Belegt") : ""].filter(Boolean).join(", "))}"` : ' aria-hidden="true"'}`;
  const near = (r) => at.filter((q) => q !== r && (q.look.wall !== "keine" && liftOf(q.look) === liftOf(r.look) || baseOf(q.look) && liftOf(q.look) > liftOf(r.look))).flatMap((q) => geometry(q.look).rects.map((k) => ({ x: q.x + k.x - r.x, y: q.y + k.y - r.y, w: k.w, d: k.d })));
  // Raeume, die ohne Wand ineinander uebergehen: dort endet ein Lichtschein nicht an der Raumgrenze
  const outside = (r) => r.look.wall === "keine", gate = (p, q) => geometry(p.look).walls.some((w) => w.back && wallStyle(p.look, w).h === "keine" && geometry(q.look).rects.some((k) => {
    const [c, a, b, e, lo, hi] = w.ax === "x" ? [p.x + w.c, p.y + w.a, p.y + w.b, q.x + k.x + k.w, q.y + k.y, q.y + k.y + k.d] : [p.y + w.c, p.x + w.a, p.x + w.b, q.y + k.y + k.d, q.x + k.x, q.x + k.x + k.w];
    return Math.abs(c - e) < .1 && Math.min(b, hi) - Math.max(a, lo) > 1; }));
  const spill = (r) => { const seen = new Set([r]), todo = [r]; while (todo.length) { const p = todo.pop(); for (const q of at) if (!seen.has(q) && !outside(p) && !outside(q) && (gate(p, q) || gate(q, p))) { seen.add(q); todo.push(q); } }
    seen.delete(r); return [...seen].flatMap((q) => geometry(q.look).rects.map((k) => ({ x: q.x + k.x - r.x, y: q.y + k.y - r.y, w: k.w, d: k.d }))); };
  const built = at.map((r) => ({ r, ...roomParts(r.look, r.info, { ox: r.x, oy: r.y, oz: liftOf(r.look), low: true, noman: !o.man, near: near(r), open: spill(r), bare: !!o.roof }) }));
  // Flachdach: Platte mit umlaufender Kante; innen liegende Kanten verschwinden unter den Nachbarflaechen
  const slab = [...roof].sort((p, q) => p.x + p.y - q.x - q.y), face = (r, z) => [P(r.x, r.y, z), P(r.x + r.w, r.y, z), P(r.x + r.w, r.y + r.d, z), P(r.x, r.y + r.d, z)];
  const cover = slab.map((r) => poly([P(r.x, r.y + r.d), P(r.x + r.w, r.y + r.d), P(r.x + r.w, r.y + r.d, -1.2), P(r.x, r.y + r.d, -1.2)], "var(--wl-grau)") + poly([P(r.x + r.w, r.y), P(r.x + r.w, r.y + r.d), P(r.x + r.w, r.y + r.d, -1.2), P(r.x + r.w, r.y, -1.2)], "var(--wl-grau)") + poly([P(r.x + r.w, r.y), P(r.x + r.w, r.y + r.d), P(r.x + r.w, r.y + r.d, -1.2), P(r.x + r.w, r.y, -1.2)], SHADE)).join("") +
    slab.map((r) => poly(face(r, 0), "var(--roof)", ' stroke="var(--roof)" stroke-width=".8"')).join("");
  const marks = at.filter((r) => o.edit && o.sel === r.id || hit.has(r.id)).map((r) => geometry(r.look).walls.map((q) => { const p = wallPoint(q, q.a), n = wallPoint(q, q.b); return `<polyline points="${pts([P(r.x + p.x, r.y + p.y, liftOf(r.look)), P(r.x + n.x, r.y + n.y, liftOf(r.look))])}" class="picked${hit.has(r.id) ? " bad" : ""}"/>`; }).join("")).join("");
  /* Angehobene Raeume: Hauswand oder Schatten darunter. Ein rechteckiger Raum wird als ein Stueck eingeordnet, damit sein Boden
   * verdeckt, was hinter ihm steht. Andere Formen liegen mit dem Boden unter allem, sonst stimmt die Reihenfolge im Ausschnitt nicht. */
  const stand = (r) => { const z = liftOf(r.look), G = geometry(r.look); if (!z) return "";
    if (!baseOf(r.look)) return G.rects.map((k) => poly(face({ x: r.x + k.x, y: r.y + k.y, w: k.w, d: k.d }, 0), "#00000026")).join("");
    return G.walls.filter((q) => !q.back).map((q) => { const p = wallPoint(q, q.a), n = wallPoint(q, q.b), f = [P(r.x + p.x, r.y + p.y), P(r.x + n.x, r.y + n.y), P(r.x + n.x, r.y + n.y, z), P(r.x + p.x, r.y + p.y, z)]; return poly(f, "var(--wl-weiss)", ' stroke="#00000026" stroke-width=".6"') + (q.ax === "x" ? poly(f, SHADE) : ""); }).join(""); };
  const block = (x) => liftOf(x.r.look) > 0 && geometry(x.r.look).rects.length === 1, flatRooms = built.filter((x) => !block(x)).sort((p, q) => liftOf(p.r.look) - liftOf(q.r.look)), lv = (x) => liftOf(x.r.look);
  const whole = (x) => ({ x: x.r.x, y: x.r.y, w: x.r.w, d: x.r.d, lv: lv(x), svg: `<g ${hook(x.r, true)}>${stand(x.r)}${x.edge}${x.ground}</g>${x.shine || ""}<g ${hook(x.r)}>${sorted(x.parts).map((p) => p.svg).join("")}</g>` });
  const svg = cover + flatRooms.map((x) => `<g ${hook(x.r)}>${stand(x.r)}${x.edge}</g>`).join("") + flatRooms.map((x) => `<g ${hook(x.r, true)}>${x.ground}</g>`).join("") + flatRooms.map((x) => x.shine || "").join("") +
    sorted([...flatRooms.flatMap((x) => x.parts.map((p) => ({ ...p, lv: lv(x), svg: `<g ${hook(x.r)}>${p.svg}</g>` }))), ...built.filter(block).map(whole)]).map((p) => p.svg).join("") + marks;
  const vw = right - left + 12, up = Math.max(40, Math.ceil(((rooms[0]?.info.wallHouse ?? 1.4) / VUNIT) * S) + 8), vh = low - top + up + 10, z = o.fit ? Math.min(o.fit[0] / vw, o.fit[1] / vh) : 1;
  const size = Math.max(6, Math.min(19, (o.px || 13) / z)).toFixed(1);      // Schrift unabhaengig von der Hausgroesse
  const names = signs(at, Number(size), o, P, esc);
  return { box: b, svg: `<svg style="--ls:${size}px" viewBox="${(left - 6).toFixed(1)} ${(top - up).toFixed(1)} ${vw.toFixed(1)} ${vh.toFixed(1)}">${svg}${names}</svg>` };
}
