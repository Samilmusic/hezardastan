// «بخوان، همراهی کنم» in headless Chromium with a fake microphone that plays a synthetic sung phrase
// (tests/fixtures/voice.mjs). Browser simulation only: a real voice and a physical iPhone are not tested here.
// node tests/e2e-sing.mjs
import { createRequire } from 'node:module';
import { writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { serve } from '../tools/serve.mjs';
import { sing, wav } from './fixtures/voice.mjs';
const pw = createRequire(import.meta.url)('playwright');
const results = [];
const check = (name, ok, detail = '') => { results.push({ ok: !!ok }); console.log((ok ? 'PASS ' : 'FAIL ') + name + (detail ? ' — ' + detail : '')); };

const dir = mkdtempSync(path.join(tmpdir(), 'hz-sing-'));
const file = path.join(dir, 'voice.wav');
const voice = sing(undefined, { lead: 0.6 });
writeFileSync(file, wav(Float32Array.from([...voice, ...new Float32Array(48000 * 3)])));
const seconds = voice.length / 48000;

const server = await serve(0);
const URL0 = `http://127.0.0.1:${server.address().port}/`;
const browser = await pw.chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required', '--use-fake-ui-for-media-stream',
  '--use-fake-device-for-media-stream', `--use-file-for-fake-audio-capture=${file}%noloop`] });
const START = JSON.stringify({ v: 3, blocks: [{ chord: 'C', bars: 1 }], tab: 'chords' });

async function open(denied = false) {
  const context = await browser.newContext({ viewport: { width: 393, height: 659 }, isMobile: true, hasTouch: true });
  await context.grantPermissions(['microphone'], { origin: URL0 });
  await context.addInitScript(([s, denied]) => {
    localStorage.setItem('hamnavaz-score-v1', s);
    const gum = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    window.__tracks = [];
    navigator.mediaDevices.getUserMedia = async c => {
      if (denied) throw new DOMException('denied', 'NotAllowedError');
      const st = await gum(c); window.__tracks.push(...st.getTracks()); return st;
    };
  }, [START, denied]);
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(URL0);
  await page.waitForFunction('window.__hz && window.__hz.loaded', null, { timeout: 90000 });
  return { page, context, errors };
}

{
  const { page, context, errors } = await open();
  await page.tap('#sing-open');
  check('sheet opens from the chords panel', await page.isVisible('#sing'));
  await page.tap('#sing-rec');
  await page.waitForFunction(() => document.getElementById('sing-rec').getAttribute('aria-pressed') === 'true', null, { timeout: 10000 });
  check('recording starts', true);
  const seen = new Set();
  const until = Date.now() + (seconds + 0.8) * 1000;
  while (Date.now() < until) { seen.add(await page.textContent('#sing-note')); await page.waitForTimeout(250); }
  check('live note follows the voice', ['A4', 'C5', 'E5'].every(n => seen.has(n)), [...seen].join(' '));
  await page.tap('#sing-rec');
  await page.waitForSelector('#sing-result:not([hidden])', { timeout: 15000 });
  const facts = await page.textContent('#sing-facts');
  check('key found: A minor', /A.*مینور/.test(facts), facts);
  check('tempo near 78', /سرعت: ۷[۶-۹]|سرعت: ۸۰/.test(facts), facts);
  check('mic released after recording', await page.evaluate(() => window.__tracks.length > 0 && window.__tracks.every(t => t.readyState === 'ended')));
  await page.tap('#sing-vars [data-v=simple]');
  const simple = await page.textContent('#sing-chords');
  check('simple harmony: Am | F | E7 | Am', simple === 'Am | F | E7 | Am', simple);
  for (const v of ['pop', 'colour']) { await page.tap(`#sing-vars [data-v=${v}]`); const c = await page.textContent('#sing-chords'); check(`${v} harmony has 4 bars`, c.split(' | ').length === 4, c); }
  await page.tap('#sing-vars [data-v=simple]');
  await page.check('#sing-melody');
  await page.tap('#sing-apply');
  await page.waitForFunction(() => document.getElementById('play').classList.contains('on'), null, { timeout: 20000 });
  const st = await page.evaluate(() => ({ blocks: window.__hz.state.blocks.map(b => b.chord), bpm: window.__hz.state.bpm, source: window.__hz.state.source, notes: window.__hz.state.score.notes.filter(n => !n.rest).length }));
  check('apply: chords replaced', st.blocks.join(' ') === 'Am F E7 Am', st.blocks.join(' '));
  check('apply: tempo set', Math.abs(st.bpm - 78) <= 2, String(st.bpm));
  check('apply: melody on the staff, playing with chords', st.notes === 15 && st.source === 'both', JSON.stringify(st));
  check('apply: playback started and sheet closed', await page.isHidden('#sing'));
  await page.tap('#undo');
  check('undo brings the old chords back', (await page.evaluate(() => window.__hz.state.blocks.map(b => b.chord).join(' '))) === 'C');
  check('no page errors', !errors.length, errors.join(' | '));
  await context.close();
}
{
  const { page, context, errors } = await open(true);
  await page.tap('#sing-open'); await page.tap('#sing-rec');
  await page.waitForFunction(() => document.getElementById('sing-msg').textContent.includes('اجازه'), null, { timeout: 5000 });
  check('mic denied: clear message, nothing changed', (await page.evaluate(() => window.__hz.state.blocks.map(b => b.chord).join(' '))) === 'C', await page.textContent('#sing-msg'));
  await page.setInputFiles('#sing-file', file);
  await page.waitForSelector('#sing-result:not([hidden])', { timeout: 20000 });
  await page.tap('#sing-vars [data-v=simple]');
  const fromFile = await page.textContent('#sing-chords');
  check('no mic: a recorded file gives the same chords', fromFile === 'Am | F | E7 | Am', fromFile);
  await page.keyboard.press('Escape');
  check('Escape closes the sheet', await page.isHidden('#sing'));
  check('no page errors (denied)', !errors.length, errors.join(' | '));
  await context.close();
}
await browser.close(); server.close();
const failed = results.filter(r => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
