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

const expect = { 3: 34, 4: 52, 5: 49, 6: 30 };
for (const [level, n] of Object.entries(expect)) {
  const res = await play(Number(level), 'ev.key', { shotAt: level === '5' ? 6500 : 0 });
  check(`song ${level}: ${n} falling notes, all land on the right key`, res.n === n && res.perfect + res.landed === n && res.extra === 0, JSON.stringify(res));
}
const backing = await page.evaluate(async () => {
  let made = 0; const o = ctx.createOscillator.bind(ctx), b = ctx.createBufferSource.bind(ctx);
  ctx.createOscillator = () => (made++, o()); ctx.createBufferSource = () => (made++, b());
  document.querySelector('[data-level="5"]').click(); document.getElementById('start').click();
  await new Promise(r => setTimeout(r, 400));
  ctx.createOscillator = o; ctx.createBufferSource = b;
  const info = { made, lane: !document.getElementById('lane').hidden, sheet: !document.getElementById('sheet').hidden, hands: !document.getElementById('hand-guide').hidden, chips: document.querySelectorAll('#lane .chip').length };
  document.getElementById('stop').click(); return info;
});
check('song start schedules the band, guide melody and falling notes (no staff, no hand labels)', backing.made > 300 && backing.lane && !backing.sheet && !backing.hands && backing.chips === 49, JSON.stringify(backing));
const wrong = await play(3, '(ev.key+3)%11');
check('song: wrong keys score nothing', wrong.perfect + wrong.landed === 0, JSON.stringify(wrong));
const records = await page.evaluate(() => [...document.querySelectorAll('[data-level]')].map(b => b.dataset.level + ':' + b.querySelector('small').textContent).join(' / '));
check('records shown on the right buttons', /3:Hot Cross Buns · ۱۰۰٪/.test(records) && /6:Ode to Joy · ۱۰۰٪/.test(records), records);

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
