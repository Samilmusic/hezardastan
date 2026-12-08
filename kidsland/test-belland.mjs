// Kidzland bells in headless Chromium at a landscape phone size (browser simulation only; no
// physical phone, and nobody listened to the audio). An in-page player strikes keys on the audio
// clock, so the checks are about sample loading, grading, bars and drawing, not human timing.
// node kidsland/test-belland.mjs [out-dir-for-screenshots]
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const pw = createRequire(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../hamnavaz/package.json'))('playwright');
const html = readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), 'belland.html'), 'utf8');
const shots = process.argv[2];
const results = [];
const check = (name, ok, detail = '') => { results.push(!!ok); console.log((ok ? 'PASS ' : 'FAIL ') + name + (detail ? ' — ' + detail : '')); };

const browser = await pw.chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const context = await browser.newContext({ viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true });
const page = await context.newPage();
const errors = [];
page.on('pageerror', e => errors.push(e.message));
page.on('console', m => { if (m.type() === 'error' && !m.text().startsWith('Failed to load resource')) errors.push(m.text()); }); // site photos: no internet here
// served from a stand-in origin so localStorage works (in the admin preview's sandboxed iframe it throws, and records are skipped)
await page.route('http://kids.test/**', r => r.request().url() === 'http://kids.test/' ? r.fulfill({ body: html, contentType: 'text/html; charset=utf-8' }) : r.abort());
await page.goto('http://kids.test/');
await page.click('[data-instrument=bells]');
await page.waitForTimeout(300);

// strike every note on time with a key that `pick` chooses; returns the final round summary
async function play(level, pick, { shotAt } = {}) {
  await page.click(`[data-level="${level}"]`);
  await page.evaluate(pick => {
    window.__picker = new Function('ev', 'return ' + pick);
    window.__done = null; window.__barsSeen = new Set(); window.__dots = new Set();
    const realFinish = finish;
    window.__auto = () => {
      const r = round;
      if (!r) return;
      for (const ev of r.events) if (!ev.state && !ev.auto && ctx.currentTime >= ev.t - .004) { ev.auto = true; strike(window.__picker(ev)); }
      window.__barsSeen.add(r.bar);
      window.__dots.add([...document.querySelectorAll('.beat')].filter(d => !d.hidden).length);
      r.__summary = { perfect: r.perfect, landed: r.landed, extra: r.extra, wrong: r.wrong, n: r.events.length };
      requestAnimationFrame(window.__auto);
    };
    window.__lastRound = null;
    const watch = () => { if (round) { window.__lastRound = round; } if (round || !window.__lastRound) requestAnimationFrame(watch); else window.__done = window.__lastRound.__summary; };
    requestAnimationFrame(watch);
    void realFinish;
  }, pick);
  await page.click('#start');
  await page.waitForFunction(() => round, null, { timeout: 10000 });
  await page.evaluate(() => requestAnimationFrame(window.__auto));
  if (shotAt) { await page.waitForTimeout(shotAt); if (shots) await page.screenshot({ path: path.join(shots, `level${level}.png`) }); }
  await page.waitForFunction(() => window.__done, null, { timeout: 90000, polling: 200 });
  return page.evaluate(() => ({ ...window.__done, bars: window.__barsSeen.size, dots: [...window.__dots].sort().join(','), feedback: document.getElementById('feedback').textContent, record: localStorage.getItem('belland-v1') }));
}

const glock = await page.evaluate(async () => { await audio(); await loadGlock(); return { n: bzGlock.length, pitches: bzGlock.map(x => x.m), offs: bzGlock.map(x => +x.off.toFixed(4)), dur: bzGlock.map(x => +x.buf.duration.toFixed(2)) }; });
check('four glockenspiel samples decode', glock.n === 4 && glock.pitches.join() === '84.12,91.12,96.15,103.16', JSON.stringify(glock));
check('sample onsets found within 10 ms', glock.offs.every(o => o < .01));
const sources = await page.evaluate(() => {
  let n = 0, rates = []; const orig = ctx.createBufferSource.bind(ctx);
  ctx.createBufferSource = () => { const s = orig(); n++; const set = Object.getOwnPropertyDescriptor(AudioParam.prototype, 'value'); rates.push(() => s.playbackRate.value); return s; };
  for (let i = 0; i < keys.length; i++) bell(i, ctx.currentTime + .01, .1);
  ctx.createBufferSource = orig;
  return { n, rates: rates.map(f => +f().toFixed(3)) };
});
// key i, written MIDI m, sounds m+24; the nearest sample is retuned by at most ±3.5 semitones
check('every key plays a sample, retuned by at most a minor third', sources.n === 11 && sources.rates.every(r => r > .81 && r < 1.23), sources.rates.join(' '));

const lvl3 = await play(3, 'Math.floor(Math.random()*11)', { shotAt: 9000 });
check('echo: every answer note lands with any key', lvl3.perfect + lvl3.landed === lvl3.n && lvl3.extra === 0, JSON.stringify(lvl3));
check('echo: 25 answer notes over 12 bars (listen + answer)', lvl3.n === 25 && lvl3.bars === 12, `${lvl3.n} notes, ${lvl3.bars} bars`);
check('echo: result saved', JSON.parse(lvl3.record)[3] === 100, lvl3.record);

const lvl4 = await play(4, 'ev.keys[Math.floor(Math.random()*3)]', { shotAt: 13000 });
check('train: strong beats on big bars, weak on small bars all count', lvl4.perfect + lvl4.landed === lvl4.n && lvl4.n === 36, JSON.stringify(lvl4));
check('train: beat dots follow 2, 3 and 4 beats', lvl4.dots.includes('2') && lvl4.dots.includes('3') && lvl4.dots.includes('4'), lvl4.dots);

const lvl4wrong = await play(4, 'ev.strong?9:1');
check('train: swapped groups score nothing', lvl4wrong.perfect + lvl4wrong.landed === 0 && lvl4wrong.wrong === lvl4wrong.n, JSON.stringify(lvl4wrong));

const lvl5 = await play(5, '3', { shotAt: 7000 });
check('cards: 8 cards, every note counts', lvl5.perfect + lvl5.landed === lvl5.n && lvl5.bars === 8, JSON.stringify(lvl5));

const lvl1 = await play(1, 'ev.key');
check('existing level 2 (colour notes) still scores 100%', lvl1.perfect + lvl1.landed === lvl1.n && lvl1.n === 14, JSON.stringify(lvl1));
const lvl1wrong = await play(1, '(ev.key+1)%11');
check('existing level 2: wrong keys still refused', lvl1wrong.perfect + lvl1wrong.landed === 0, JSON.stringify(lvl1wrong));

if (shots) { await page.click('[data-level="0"]'); await page.screenshot({ path: path.join(shots, 'menu.png') }); }
check('no page errors', !errors.length, errors.join(' | '));
await browser.close();
const failed = results.filter(x => !x).length;
console.log(`\n${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
