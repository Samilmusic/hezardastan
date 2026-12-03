// Builds dist/theme.css: the dark theme of the public pages.
//
// The public stylesheets are written for a light, ivory page and carry several hundred literal colours. Rather than
// maintain a second copy by hand, this script reads those stylesheets and, for every rule that sets a colour, writes
// the same rule again under html[data-theme=dark] with the colour moved to its dark counterpart. What a colour turns
// into depends on what it is used for (text, surface, border, shadow), not only on its value:
//   · surfaces: light surfaces become dark ones (cards a little lighter than the page); dark and brand-coloured
//     surfaces (teal buttons, the dark hero bands) stay as they are
//   · text: dark text becomes light; text that was already light (it sits on a dark or brand surface) stays
//   · borders: light hairlines become faint light lines on dark; dark outlines become light
//   · shadows: darker, since a soft brown shadow is invisible on a dark page
// Hue is kept, so the dark theme stays warm and the teal and brass accents remain recognisable.
// scripts/theme-extra.css (hand-written) is appended last: the toggle button, shared polish, and the dark rules that
// need a human decision. Run: node scripts/build-theme.mjs   (--check: fail if dist/theme.css is out of date)
import { readFileSync, writeFileSync } from 'node:fs';

const ROOT = new URL('../dist/', import.meta.url), read = f => readFileSync(new URL(f, ROOT), 'utf8');
// load order matters: later files win in the light theme, so they must come later here too
const FAMILIES = [
  { root: /^\.st$/, files: ['site.css', 'home.css', 'courses.css', 'teachers-page.css', 'schedule.css', 'contact.css', 'learning.css', 'sheet-music.css', 'practice-room.css', 'public-tools.css', 'world.css', 'refined.css', 'hezarava-guide.css', 'hezarava-assistant.css'] },
  { root: /^\.air$/, files: ['air/air.css'] },
];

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
const NAMED = { white: '#ffffff', black: '#000000' };
function parse(tok) { let h = (NAMED[tok.toLowerCase()] || tok).slice(1); if (h.length <= 4) h = [...h].map(c => c + c).join('');
  return { rgb: [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16)), a: h.length === 8 ? parseInt(h.slice(6, 8), 16) / 255 : 1 }; }
const hex = (rgb, a = 1) => '#' + rgb.map(v => v.toString(16).padStart(2, '0')).join('') + (a < 0.999 ? Math.round(Math.max(0, Math.min(1, a)) * 255).toString(16).padStart(2, '0') : '');
export const lightness = tok => toLch(parse(tok).rgb)[0];

// ---------------------------------------------------------------- what a colour becomes, by use
// light surface → dark surface. The page (ivory) is the darkest; cards (white, paper) sit above it and are lighter;
// tinted bands (parchment, sand) are a little lighter than the page; mid-tones end as raised panels.
const CURVE = [[0.6, 0.35], [0.7, 0.33], [0.8, 0.3], [0.87, 0.265], [0.92, 0.24], [0.95, 0.222], [0.966, 0.212], [0.978, 0.212], [0.99, 0.255], [1, 0.265]];
const SURF = L => { for (let i = 1; i < CURVE.length; i++) if (L <= CURVE[i][0]) { const [x0, y0] = CURVE[i - 1], [x1, y1] = CURVE[i]; return y0 + (y1 - y0) * (L - x0) / (x1 - x0); } return 0.265; };
export function dark(role, tok) {
  const { rgb, a } = parse(tok), [L, C, h] = toLch(rgb);
  if (a === 0) return tok;
  if (role === 'shadow') return L > 0.72 ? hex(rgb, a * 0.12) : hex([0, 0, 0], Math.min(0.72, a * 2.1 + 0.04));
  if (role === 'text') { if (L >= 0.72) return tok; const L2 = 0.985 - 0.4 * L; return hex(fromLch(L2, Math.min(C, 0.085) * (C > 0.045 ? 1 : 0.8), h), a); }
  if (role === 'border') { if (L >= 0.6) return hex(fromLch(Math.min(0.42, 0.285 + (1 - L) * 0.3), C * 0.55, h), a); if (C < 0.03) return hex(fromLch(0.74, C, h), a); return hex(fromLch(Math.min(0.72, L + 0.2), C, h), a); }
  // surface
  if (L >= 0.6) return hex(fromLch(SURF(L), Math.min(C * 0.5, 0.03) + (C > 0.05 ? 0.012 : 0), h), a);
  return tok;
}
const ROLE = prop => /^(color|caret-color|text-decoration(-color)?|-webkit-text-fill-color|-webkit-text-stroke(-color)?|fill|stroke|stop-color|flood-color|scrollbar-color)$/.test(prop) ? 'text'
  : /shadow$/.test(prop) || prop === 'filter' ? 'shadow' : /^(border|outline|column-rule)/.test(prop) ? 'border' : /^(background|accent-color|-webkit-tap-highlight-color)/.test(prop) || prop === 'background' ? 'surface' : null;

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
        else { let depth = 1, body = '', q2 = null; while (i < css.length && depth) { const d = css[i++]; if (q2) { body += d; if (d === '\\') body += css[i++] ?? ''; else if (d === q2) q2 = null; continue; } if (d === '"' || d === "'") q2 = d; else if (d === '{') depth++; else if (d === '}') { depth--; if (!depth) break; } body += d; }
          if (!head.startsWith('@')) nodes.push({ sel: head, decls: split(body, ';').map(d => { const k = d.indexOf(':'); return k < 0 ? null : { prop: d.slice(0, k).trim().toLowerCase(), value: d.slice(k + 1).trim() }; }).filter(Boolean) }); }
        continue; }
      if (par === 0 && c === '}') { i++; return nodes; }
      if (par === 0 && c === ';') { pre = ''; i++; continue; }                                   // @import, @charset …
      pre += c; i++; }
    return nodes; };
  return block(); }

const COLOR = /#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})\b|\b(?:white|black)\b/g;
const outside = (value, fn) => { let out = '', last = 0; const re = /url\((?:"[^"]*"|'[^']*'|[^)]*)\)/g; let m;      // never touch what is inside url(…)
  while ((m = re.exec(value))) { out += fn(value.slice(last, m.index)) + m[0]; last = m.index + m[0].length; } return out + fn(value.slice(last)); };
const scope = sel => split(sel, ',').map(s => { s = s.trim(); return /^(html|:root)\b/.test(s) ? s.replace(/^(html|:root)/, '$1[data-theme=dark]') : 'html[data-theme=dark] ' + s; }).join(',');

function buildFamily(fam) {
  const sheets = fam.files.map(f => ({ f, nodes: parseCss(read(f)) }));
  // 1. colour variables: their light value (the last definition on the family's root element) and how they are used
  const vars = new Map(), use = new Map();
  const walk = (nodes, fn) => { for (const n of nodes) n.children ? walk(n.children, fn) : fn(n); };
  for (const s of sheets) walk(s.nodes, n => { if (split(n.sel, ',').some(x => fam.root.test(x.trim()))) for (const d of n.decls) if (d.prop.startsWith('--') && new RegExp('^(?:' + COLOR.source + ')$').test(d.value)) vars.set(d.prop, d.value); });
  for (const s of sheets) walk(s.nodes, n => { for (const d of n.decls) { const role = ROLE(d.prop); if (!role) continue; for (const m of d.value.matchAll(/var\((--[a-z0-9-]+)/g)) if (vars.has(m[1])) { const u = use.get(m[1]) || { text: 0, surface: 0, border: 0, shadow: 0 }; u[role]++; use.set(m[1], u); } } });
  const varRole = name => { const u = use.get(name) || {}, t = u.text || 0, b = (u.surface || 0), l = (u.border || 0); const L = lightness(vars.get(name)); return t >= b && t >= l && t > 0 ? 'text' : b >= l && b > 0 ? 'surface' : l > 0 ? 'border' : L < 0.6 ? 'text' : 'surface'; };
  const darkVar = new Map([...vars].map(([k, v]) => [k, dark(varRole(k), v)]));
  // 2. every rule again, with its colours moved
  let out = '';
  const rule = n => { const decls = [];
    const surfaceKept = n.decls.some(d => ROLE(d.prop) === 'surface' && !d.prop.startsWith('--') && (() => { const lits = outside(d.value.replace(/var\((--[a-z0-9-]+)[^)]*\)/g, (m, v) => vars.get(v) || m), s => s).match(COLOR) || []; return lits.length && lits.every(t => { const L = lightness(t); return L < 0.6 && L >= 0.42 && parse(t).a > 0.6; }); })());
    for (const d of n.decls) {
      if (d.prop.startsWith('--')) { if (vars.has(d.prop) && new RegExp('^(?:' + COLOR.source + ')$').test(d.value)) { const v = dark(varRole(d.prop), d.value); if (v !== d.value) decls.push(d.prop + ':' + v); } continue; }
      const role = ROLE(d.prop); if (!role) continue;
      // dark text on a mid-tone accent that stays (a brass or sand button) stays dark
      const conv = (tok, r = role) => r === 'text' && surfaceKept && lightness(tok) < 0.5 ? tok : dark(r, tok);
      let changed = false, needLiteral = false;
      // variables: fine as they are when the variable's own dark value suits this use; otherwise spell the colour out
      let value = d.value.replace(/var\((--[a-z0-9-]+)\)/g, (m, v) => { if (!vars.has(v)) return m; const want = conv(vars.get(v)); if (want !== darkVar.get(v)) { needLiteral = true; return want; } return m; });
      // a shadow with no offset and no blur is a drawn outline (a ring), so it follows the border rule
      const layer = part => /shadow$/.test(d.prop) && /(^|\s)0(px)?\s+0(px)?\s+0(px)?\s+[\d.]+px/.test(part) ? 'border' : role;
      if (/shadow$/.test(d.prop)) value = split(value, ',').map(part => part.replace(/var\((--[a-z0-9-]+)\)/g, (m, v) => vars.has(v) && layer(part) === 'border' ? conv(vars.get(v), 'border') : m)).join(',');
      // inside a gradient, a translucent near-white stop is a highlight laid over a surface: on dark it stays a (much fainter) light
      if (role === 'surface') value = value.replace(/[a-z-]*gradient\((?:[^()]|\((?:[^()]|\([^()]*\))*\))*\)/g, seg => seg.replace(COLOR, tok => { if (/^[a-z]/i.test(tok)) return tok; const c = parse(tok); if (c.a > 0 && c.a <= 0.9 && lightness(tok.slice(0, 7).length === 7 ? tok.slice(0, 7) : tok) >= 0.88) { changed = true; return '\u0001' + hex(c.rgb, c.a * 0.1).slice(1); } return tok; }));
      value = split(value, /shadow$/.test(d.prop) ? ',' : '\u0000').map(part => outside(part, s => s.replace(COLOR, tok => { if (/^[a-z]/i.test(tok) && !/^(color|background(-color)?|border(-[a-z]+)*|outline(-color)?|fill|stroke|box-shadow|text-shadow)$/.test(d.prop)) return tok; const v = conv(tok, layer(part)); if (v !== tok) changed = true; return v; }))).join(',');
      value = value.replace(/\u0001/g, '#');
      if (changed || needLiteral) decls.push(d.prop + ':' + value);
    }
    return decls.length ? scope(n.sel) + '{' + decls.join(';') + '}\n' : ''; };
  const emit = nodes => { let s = ''; for (const n of nodes) { if (n.children) { const inner = emit(n.children); if (inner) s += n.at + '{\n' + inner + '}\n'; } else s += rule(n); } return s; };
  for (const s of sheets) { const part = emit(s.nodes); if (part) out += '/* ' + s.f + ' */\n' + part; }
  return out;
}

export function build() {
  const extra = readFileSync(new URL('./theme-extra.css', import.meta.url), 'utf8');
  const [base, darkExtra = ''] = extra.split('/* ==== DARK ==== */');
  return '/* آوای هزاردستان — theme: toggle, shared polish and the dark theme. Generated by scripts/build-theme.mjs; edit scripts/theme-extra.css or the page stylesheets, not this file. */\n'
    + base.trim() + '\n' + FAMILIES.map(buildFamily).join('') + '/* hand-written dark rules */\n' + darkExtra.trim() + '\n';
}
if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop())) {
  const css = build(), target = new URL('theme.css', ROOT);
  if (process.argv.includes('--check')) { if (readFileSync(target, 'utf8') !== css) { console.error('dist/theme.css is out of date: run node scripts/build-theme.mjs'); process.exit(1); } }
  else { writeFileSync(target, css); console.log('theme.css', css.length, 'bytes'); }
}
