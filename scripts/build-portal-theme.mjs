// Builds dist/portal-theme.css: the burgundy theme of the portal (portal.html).
//
// The portal's stylesheets were written over time for a walnut/brass/sage look and carry ~850 literal colours.
// Rather than restyle each page by hand, this script reads those stylesheets in the order portal.html loads them and,
// for every rule that sets a warm (walnut, brass, parchment) or green/teal colour, writes the same rule again with the
// colour moved onto the burgundy hue at the same lightness. So light stays light, dark stays dark and contrast is kept;
// only the hue family changes. Neutral greys and reds (errors) are left alone.
//   · light surfaces, hairlines and text become a quiet warm neutral (stone), so burgundy is never the background
//   · mid accents become a muted rose-grey; buttons and strong accents take real burgundy
// portal.html loads the result after every page stylesheet and before portal-brand.css (hand-written, wins last).
// Only the final value of each selector/property/media is converted, so a later rule that removes a colour still wins.
// Run: node scripts/build-portal-theme.mjs   (--check: fail if dist/portal-theme.css is out of date)
import { readFileSync, writeFileSync } from 'node:fs';

const ROOT = new URL('../dist/', import.meta.url), read = f => readFileSync(new URL(f, ROOT), 'utf8');
const SKIP = new Set(['fonts.css', 'portal-theme.css', 'portal-brand.css']);
const FILES = [...read('portal.html').matchAll(/<link rel="stylesheet" href="([^"?]+\.css)/g)].map(m => m[1]).filter(f => !SKIP.has(f));
// stylesheets the portal injects later (after this theme): their rules are re-emitted under :root so they still win
const LATE = ['theory/theory.css'];
FILES.push(...LATE);

// ---------------------------------------------------------------- colour maths (OKLab / OKLCH)
const lin = c => (c /= 255) <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4, gam = c => c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055;
function toLch([r, g, b]) { r = lin(r); g = lin(g); b = lin(b);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return [L, Math.hypot(A, B), Math.atan2(B, A)]; }
function rawRgb(L, C, h) { const A = C * Math.cos(h), B = C * Math.sin(h), l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3, m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3, s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3;
  return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s]; }
function fromLch(L, C, h) { L = Math.max(0, Math.min(1, L)); let lo = 0, hi = C, rgb = rawRgb(L, C, h); const ok = v => v.every(x => x >= -0.0005 && x <= 1.0005);
  if (!ok(rgb)) { for (let i = 0; i < 18; i++) { const mid = (lo + hi) / 2; if (ok(rawRgb(L, mid, h))) lo = mid; else hi = mid; } rgb = rawRgb(L, lo, h); }
  return rgb.map(v => Math.round(Math.max(0, Math.min(1, gam(Math.max(0, v)))) * 255)); }
function parse(tok) { let h = tok.slice(1); if (h.length <= 4) h = [...h].map(c => c + c).join('');
  return { rgb: [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16)), a: h.length === 8 ? parseInt(h.slice(6, 8), 16) / 255 : 1 }; }
const hex = (rgb, a = 1) => '#' + rgb.map(v => v.toString(16).padStart(2, '0')).join('') + (a < 0.999 ? Math.round(a * 255).toString(16).padStart(2, '0') : '');

const BURGUNDY = toLch(parse('#7a1f33').rgb), HUE = BURGUNDY[2], STONE = toLch(parse('#8a8178').rgb)[2];
const deg = h => ((h * 180 / Math.PI) + 360) % 360;
// walnut, brass, parchment (~35°–115° in OKLCH) and sage/teal (~130°–220°). Reds (<35° or >330°) and blues stay.
const moves = h => { const d = deg(h); return d >= 35 && d <= 220; };
export function burgundy(tok, role = 'paint') {
  const { rgb, a } = parse(tok), [L, C, h] = toLch(rgb);
  if (C < 0.006 || !moves(h)) return tok;
  // Burgundy is the accent, not the paint: surfaces, hairlines and text become a quiet warm neutral (stone) and only
  // strong colours (buttons, active states, key figures) take real burgundy chroma.
  let C2, H2 = HUE;
  if (L >= 0.8) { C2 = Math.min(C * 0.3, 0.006); H2 = STONE; }                          // page, cards, panels, hairlines
  else if (role === 'text') { C2 = Math.min(C * 0.5, 0.02); H2 = STONE; }               // body text → warm charcoal
  else if (L >= 0.6) { C2 = Math.min(Math.max(C * 0.6, 0.025), 0.045); }                // mid accents → muted rose-grey
  else C2 = Math.min(Math.max(C * 1.6, 0.1), 0.13);                                     // buttons and strong accents → burgundy
  return hex(fromLch(L, C2, H2), a);
}

// ---------------------------------------------------------------- a small CSS reader
function split(text, sep) { const out = []; let depth = 0, q = null, cur = '';
  for (let i = 0; i < text.length; i++) { const c = text[i];
    if (q) { cur += c; if (c === '\\') cur += text[++i] ?? ''; else if (c === q) q = null; continue; }
    if (c === '"' || c === "'") { q = c; cur += c; continue; }
    if (c === '(') depth++; else if (c === ')') depth--;
    if (c === sep && depth === 0) { out.push(cur); cur = ''; } else cur += c; }
  out.push(cur); return out; }
function parseCss(css) { css = css.replace(/\/\*[\s\S]*?\*\//g, ''); let i = 0;
  const block = () => { const nodes = []; let pre = '', q = null, par = 0;
    while (i < css.length) { const c = css[i];
      if (q) { pre += c; if (c === '\\') pre += css[++i] ?? ''; else if (c === q) q = null; i++; continue; }
      if (c === '"' || c === "'") { q = c; pre += c; i++; continue; }
      if (c === '(') par++; else if (c === ')') par--;
      if (par === 0 && c === '{') { i++; const head = pre.trim(); pre = '';
        if (/^@(media|supports|container|layer)\b/.test(head)) nodes.push({ at: head, children: block() });
        else { let depth = 1, body = '', q2 = null; while (i < css.length && depth) { const d = css[i++]; if (q2) { body += d; if (d === '\\') body += css[i++] ?? ''; else if (d === q2) q2 = null; continue; } if (d === '"' || d === "'") q2 = d; else if (d === '{') depth++; else if (d === '}') { if (!--depth) break; } body += d; }
          if (!head.startsWith('@')) nodes.push({ sel: head, decls: split(body, ';').map(d => { const k = d.indexOf(':'); return k < 0 ? null : { prop: d.slice(0, k).trim().toLowerCase(), value: d.slice(k + 1).trim() }; }).filter(Boolean) }); }
        continue; }
      if (par === 0 && c === '}') { i++; return nodes; }
      if (par === 0 && c === ';') { pre = ''; i++; continue; }
      pre += c; i++; }
    return nodes; };
  return block(); }
const COLOR = /#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})\b/g;
const RGBA = /rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*([\d.]+%?)\s*)?\)/g;
const outside = (value, fn) => { let out = '', last = 0; const re = /url\((?:"[^"]*"|'[^']*'|[^)]*)\)/g; let m;
  while ((m = re.exec(value))) { out += fn(value.slice(last, m.index)) + m[0]; last = m.index + m[0].length; } return out + fn(value.slice(last)); };
const COLORED = /^(color|background(-color|-image)?|border(-[a-z]+)*|outline(-color)?|fill|stroke|stop-color|box-shadow|text-shadow|caret-color|accent-color|text-decoration(-color)?|-webkit-text-fill-color|scrollbar-color|--[a-z0-9-]+)$/;
const family = p => p.startsWith('--') ? p : p.startsWith('background') ? 'background' : p.replace(/-(color|style|width)$/, '');
function convert(value, prop) {
  const role = /^(color|caret-color|-webkit-text-fill-color|text-decoration(-color)?)$/.test(prop) || /^--.*(ink|text|muted|fg)/.test(prop) ? 'text' : 'paint';
  return outside(value, s => s.replace(COLOR, t => burgundy(t, role)).replace(RGBA, (m, r, g, b, a) => {
    const t = burgundy(hex([r, g, b].map(Number)), role); if (t.toLowerCase() === hex([r, g, b].map(Number))) return m;
    const [R, G, B] = parse(t).rgb; return a == null ? `rgb(${R},${G},${B})` : `rgba(${R},${G},${B},${a})`; }));
}

export function build() {
  // last value of every (media, selector, property family): only that one decides the colour on screen
  const final = new Map(), order = [];
  const walk = (nodes, media, f) => { for (const n of nodes) { if (n.children) { walk(n.children, media ? media + ' ' + n.at : n.at, f); continue; }
    for (const d of n.decls) { if (!COLORED.test(d.prop)) continue; const key = media + '\u0000' + n.sel.replace(/\s+/g, ' ') + '\u0000' + family(d.prop);
      if (final.has(key)) order.splice(order.indexOf(key), 1); final.set(key, { media, sel: n.sel, prop: d.prop, value: d.value, f }); order.push(key); } } };
  // style.css opens with a stray fragment of an old @import (…display=swap');) that browsers skip
  for (const f of FILES) walk(parseCss(read(f).replace(/^[^{}]*?'\);\s*\n/, '')), '', f);
  let out = '/* آوای هزاردستان — portal burgundy theme. Generated by scripts/build-portal-theme.mjs from the portal stylesheets; do not edit by hand. */\n', file = '';
  for (const key of order) { const r = final.get(key), v = convert(r.value, r.prop); if (v === r.value) continue;
    if (r.f !== file) { out += '/* ' + r.f + ' */\n'; file = r.f; }
    const sel = LATE.includes(r.f) ? split(r.sel, ',').map(x => ':root ' + x.trim()).join(',') : r.sel;
    const rule = sel + '{' + r.prop + ':' + v + '}';
    out += (r.media ? r.media.split(/ (?=@)/).reduce((acc, at) => acc.replace('§', at + '{§}'), '§').replace('§', rule) : rule) + '\n'; }
  return out;
}
if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop())) {
  const css = build(), target = new URL('portal-theme.css', ROOT);
  if (process.argv.includes('--check')) { if (readFileSync(target, 'utf8') !== css) { console.error('dist/portal-theme.css is out of date: run node scripts/build-portal-theme.mjs'); process.exit(1); } }
  else { writeFileSync(target, css); console.log('portal-theme.css', css.length, 'bytes', FILES.length, 'stylesheets'); }
}
