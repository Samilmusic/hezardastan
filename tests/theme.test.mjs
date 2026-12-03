// Light / dark theme of the public pages.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import { build, dark, lightness } from '../scripts/build-theme.mjs';
const read = f => readFileSync(new URL('../dist/' + f, import.meta.url), 'utf8');
const PUBLIC = ['index', 'courses', 'teachers', 'schedule', 'contact', 'learning', 'sheet-music', 'metronome', 'tuner', 'world', 'air', 'photo-credits', 'academy-map'];
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(c => c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const lum = h => { const [r, g, b] = rgb(h); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };

test('theme.css is what the generator produces from the current stylesheets', () => {
  assert.equal(read('theme.css'), build(), 'run: node scripts/build-theme.mjs');
});

test('every public page loads the theme before it paints; the portal is left alone', () => {
  for (const p of PUBLIC) { const html = read(p + '.html'), js = html.indexOf('<script src="theme.js'), css = html.search(/<link rel="stylesheet"|<style/);
    assert.ok(js > 0 && js < css, p + ': theme.js runs before any stylesheet, so there is no flash of the other theme');
    if (!['photo-credits', 'academy-map'].includes(p)) assert.match(html, /<link rel="stylesheet" href="theme\.css\?v=/, p + ' links theme.css'); else assert.match(html, /html\[data-theme=dark\]/, p + ' carries its own dark rules'); }
  const portal = read('portal.html'); assert.ok(!/theme\.js|theme\.css/.test(portal), 'the portal keeps its tested light appearance');
});

test('the theme script: light by default, remembered on the device only, no network', () => {
  const js = read('theme.js');
  assert.match(js, /localStorage\.getItem\(KEY\) === 'dark' \? 'dark' : 'light'/, 'anything but a saved "dark" means light');
  assert.ok(!/fetch\(|XMLHttpRequest|sendBeacon|WebSocket|document\.cookie|prefers-color-scheme/.test(js), 'no network, no cookies, no silent switch from the system setting');
  assert.match(js, /aria-pressed/); assert.match(js, /aria-label/); assert.match(js, /addEventListener\('storage'/, 'the embedded map and other tabs follow');
  assert.match(js, /meta\[name="theme-color"\]/, 'the browser chrome follows the theme');
});

test('dark colours: light surfaces go dark, dark text goes light, accents stay, and text stays readable', () => {
  const page = dark('surface', '#faf7ef'), card = dark('surface', '#fffdf8'), band = dark('surface', '#efe6d4');
  assert.ok(lightness(page) < 0.25 && lightness(card) > lightness(page) && lightness(band) > lightness(page), 'the page is the darkest; cards and bands sit above it');
  assert.equal(dark('surface', '#205952'), '#205952', 'the teal button keeps its colour'); assert.equal(dark('text', '#ffffff'), '#ffffff', 'white text on it stays white');
  for (const [name, c, min] of [['ink', '#302c25', 9], ['body', '#5c594e', 7], ['muted', '#777365', 5.5], ['teal', '#205952', 7], ['brass', '#9a7a48', 5.5], ['red', '#a8432f', 5]]) {
    const t = dark('text', c); for (const bg of [page, card, band]) assert.ok(contrast(t, bg) >= min, `${name} ${t} on ${bg}: ${contrast(t, bg).toFixed(1)} (needs ${min})`); }
  assert.ok(contrast('#ffffff', '#205952') >= 7, 'white on the teal button');
  assert.ok(contrast(dark('border', '#ded7c7'), page) > 1.25 && contrast(dark('border', '#ded7c7'), page) < 2.2, 'hairlines are visible but quiet');
  assert.match(dark('shadow', '#4a321d88'), /^#000000/, 'shadows are black on a dark page');
  assert.equal(dark('surface', '#faf7ef00'), '#faf7ef00', 'fully transparent stops are left alone');
});

test('the generated sheet is scoped to the dark theme and covers the public stylesheets', () => {
  const css = read('theme.css'), gen = css.slice(css.indexOf('/* site.css */'));
  for (const f of ['site.css', 'home.css', 'courses.css', 'learning.css', 'world.css', 'refined.css', 'practice-room.css', 'public-tools.css', 'hezarava-guide.css', 'air/air.css']) assert.ok(css.includes('/* ' + f + ' */'), f + ' has dark rules');
  const rules = gen.split('\n').filter(l => /\{/.test(l) && !/^@|^\/\*/.test(l) && l.trim() !== '}');
  assert.ok(rules.length > 500, rules.length + ' dark rules');
  for (const l of rules) assert.ok(/^html\[data-theme=dark\]/.test(l.trim()), 'every generated rule applies only in the dark theme: ' + l.slice(0, 80));
  assert.ok(!/url\(\s*["']?(https?:)?\/\//.test(css), 'no remote resources');
  assert.match(css, /prefers-reduced-motion:reduce\)\{html\.hz-theme-anim/, 'the cross-fade between themes respects reduced motion');
  assert.ok(css.length < 90_000, 'theme.css stays under 90 KB (' + css.length + ')');
});
