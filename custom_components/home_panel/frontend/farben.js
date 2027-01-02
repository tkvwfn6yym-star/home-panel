/* ============================================================================
 * Easy-Home-Panel - Farbschema
 * Aus einer Akzentfarbe und einem Hintergrund-Ton entstehen alle Farben der
 * Oberflaeche, jeweils fuer hell und dunkel. Die Akzentfarbe wird so weit
 * abgedunkelt oder aufgehellt, bis Schrift darauf gut lesbar ist.
 * Vorgabe (Tanne + Leinen) laesst die Farben aus home-panel.js unveraendert.
 * ========================================================================== */
import { tr } from "./texte.js?v=0.62.0";
export const ACCENTS = { "#0f7a5e": tr("Tanne"), "#0b7285": tr("Petrol"), "#1f66b0": tr("Ozean"), "#6a55c0": tr("Lavendel"), "#a63a6f": tr("Beere"),
  "#b4472b": tr("Ziegel"), "#9a6700": tr("Honig"), "#5c7a1f": tr("Moos"), "#4b5b68": tr("Schiefer") };
export const TONES = { leinen: tr("Leinen"), nebel: tr("Nebel"), neutral: tr("Neutral"), getoent: tr("Passend zur Akzentfarbe") };

const KEYS = ["bg", "bg2", "card", "ink", "mut", "line"];
const BASE = {                       // [hell, dunkel] in der Reihenfolge von KEYS
  leinen: [["#f1efe7", "#e6e3d7", "#fffefb", "#16211d", "#5b6761", "#dcd8ca"], ["#1d2522", "#121816", "#27312d", "#eef3ef", "#a5b3ac", "#3b4742"]],
  nebel: [["#edf1f4", "#dce4ea", "#fcfdfe", "#151d24", "#54626e", "#d2dbe2"], ["#1c232b", "#10161c", "#27313b", "#edf2f6", "#a3b1bd", "#3a4753"]],
  neutral: [["#f3f3f2", "#e5e5e3", "#ffffff", "#1a1a1a", "#5f5f5f", "#dadad8"], ["#202020", "#131313", "#2b2b2b", "#f1f1f1", "#adadad", "#424242"]],
};
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const hex = (c) => "#" + c.map((n) => Math.round(Math.max(0, Math.min(255, n))).toString(16).padStart(2, "0")).join("");
export const mix = (a, b, t) => { const x = rgb(a), y = rgb(b); return hex(x.map((n, i) => n + (y[i] - n) * t)); };   // t = Anteil von b
const lum = (h) => { const [r, g, b] = rgb(h).map((n) => { n /= 255; return n <= .03928 ? n / 12.92 : ((n + .055) / 1.055) ** 2.4; }); return .2126 * r + .7152 * g + .0722 * b; };
export const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
const until = (c, to, against, min) => { let out = c; for (let t = 0; t <= 1 && contrast(out, against) < min; t += .04) out = mix(c, to, t); return out; };

export function palette(accent, tone, dark) {
  const a = /^#[0-9a-f]{6}$/i.test(accent) ? accent.toLowerCase() : "#0f7a5e", n = dark ? 1 : 0;
  let base = (BASE[tone] || BASE.leinen)[n];
  if (tone === "getoent") base = BASE.neutral[n].map((c, i) => mix(c, a, dark ? [.1, .08, .12, .03, .12, .16][i] : [.07, .14, .015, .14, .16, .16][i]));
  const p = Object.fromEntries(KEYS.map((k, i) => [k, base[i]]));
  p.mut = until(p.mut, dark ? "#ffffff" : "#000000", p.bg2, 4.6);
  p.acc = until(a, dark ? "#ffffff" : "#000000", p.card, dark ? 6 : 4.8);
  p.on = dark ? mix(p.card, p.acc, .22) : mix(p.card, p.acc, .2);
  p["on-ink"] = until(p.acc, dark ? "#ffffff" : "#000000", p.on, 5.5);
  return p;
}
export function schemeStyle(accent, tone, dark) {
  if ((accent || "#0f7a5e").toLowerCase() === "#0f7a5e" && (!tone || tone === "leinen")) return "";
  return Object.entries(palette(accent, tone, dark)).map(([k, v]) => `--${k}:${v}`).join(";");
}
