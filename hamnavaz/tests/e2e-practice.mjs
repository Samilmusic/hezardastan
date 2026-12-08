// The «تمرین با ساز» panel in headless Chromium (browser simulation, not a physical phone).
// node tests/e2e-practice.mjs
import { createRequire } from 'node:module';
import { serve } from '../tools/serve.mjs';
const pw = createRequire(import.meta.url)('playwright');
const results = [];
const check = (name, ok, detail = '') => { results.push({ ok: !!ok }); console.log((ok ? 'PASS ' : 'FAIL ') + name + (detail ? ' — ' + detail : '')); };
const server = await serve(0);
const URL0 = `http://127.0.0.1:${server.address().port}/`;
const browser = await pw.chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const START = JSON.stringify({ v: 3, bpm: 200, blocks: ['Am', 'F', 'E7', 'Dm'].map(chord => ({ chord, bars: 1 })), tab: 'chords' });
const context = await browser.newContext({ viewport: { width: 393, height: 659 }, isMobile: true, hasTouch: true });
// seed once, so the reload below shows what the app itself saved
await context.addInitScript(s => { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('hamnavaz-score-v1', s); sessionStorage.setItem('seeded', '1'); } }, START);
const page = await context.newPage();
const errors = [];
page.on('pageerror', e => errors.push(e.message));
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
await page.goto(URL0);
await page.waitForFunction('window.__hz && window.__hz.loaded', null, { timeout: 90000 });

await page.click('#practice summary');
await page.check('#pr-range');
await page.selectOption('#pr-from', '1'); await page.selectOption('#pr-to', '2');
check('range marks blocks 2–3', (await page.$$eval('.block.in-range', els => els.map(e => e.dataset.i).join(','))) === '1,2');
await page.check('#pr-ramp');
await page.selectOption('#pr-start', '50'); await page.selectOption('#pr-step', '10'); await page.selectOption('#pr-every', '1');
await page.check('#pr-count');
check('summary lists the three tools', (await page.textContent('#practice-sum')) === 'تکرار بخش · سرعت پله‌ای · شمارش', await page.textContent('#practice-sum'));
await page.click('#play');
await page.waitForFunction(() => window.__hz.playing, null, { timeout: 20000 });
check('ramp starts at 50% of 200', (await page.evaluate(() => window.__hz.ramp.bpm)) === 100);
const seen = new Set(), tempos = new Set();
const until = Date.now() + 16000; // count-in 2.4 s, then passes of 4.8 s, 4.4 s, 4.0 s…
while (Date.now() < until) {
  const s = await page.evaluate(() => ({ playing: [...document.querySelectorAll('.block.playing')].map(e => e.dataset.i).join(','), bpm: window.__hz.ramp.bpm }));
  if (s.playing) seen.add(s.playing);
  tempos.add(s.bpm);
  await page.waitForTimeout(100);
}
check('only blocks 2–3 play', [...seen].every(x => x === '1' || x === '2') && seen.size === 2, [...seen].join(' '));
const ts = [...tempos].sort((a, b) => a - b);
check('tempo climbs by 10 each pass', ts.length >= 3 && ts.every((t, i) => i === 0 || t - ts[i - 1] === 10), ts.join(' '));
check('status shows the live tempo', /سرعت الان|سرعت هدف/.test(await page.textContent('#practice-status')), await page.textContent('#practice-status'));
check('dock tempo (the target) is unchanged', (await page.evaluate(() => window.__hz.state.bpm)) === 200);
await page.click('#play');
await page.reload();
await page.waitForFunction('window.__hz && window.__hz.loaded', null, { timeout: 90000 });
const kept = await page.evaluate(() => window.__hz.state.practice);
check('practice settings survive a reload', kept.range && kept.ramp && kept.countIn && kept.from === 1 && kept.to === 2 && kept.step === 10, JSON.stringify(kept));
await page.click('#practice summary');
await page.uncheck('#pr-range');
check('range off clears the marks', (await page.$$('.block.in-range')).length === 0);
check('no page errors', !errors.length, errors.join(' | '));
await browser.close(); server.close();
const failed = results.filter(r => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
