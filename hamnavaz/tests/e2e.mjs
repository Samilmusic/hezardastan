// Browser checks in headless Chromium (browser simulation, not a physical iPhone).
// node tests/e2e.mjs [--engine chromium|webkit]  ->  prints a report; exit code 1 on failure.
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import { serve } from '../tools/serve.mjs';
import { readMidi } from '../engine/midi.mjs';
const pw = createRequire(import.meta.url)('playwright');
const engineName = process.argv.includes('--engine') ? process.argv[process.argv.indexOf('--engine') + 1] : 'chromium';
const results = [];
const check = (name, ok, detail = '') => { results.push({ name, ok: !!ok, detail }); console.log((ok ? 'PASS ' : 'FAIL ') + name + (detail ? ' — ' + detail : '')); };

const server = await serve(0);
const URL0 = `http://127.0.0.1:${server.address().port}/`;
const browser = await pw[engineName].launch({ args: engineName === 'chromium' ? ['--autoplay-policy=no-user-gesture-required'] : [] });

async function open(w, h, mobile = true, storage) {
  const context = await browser.newContext({ viewport: { width: w, height: h }, isMobile: engineName === 'chromium' ? mobile : undefined, hasTouch: mobile, acceptDownloads: true });
  if (storage) await context.addInitScript(s => localStorage.setItem('hamnavaz-score-v1', s), storage);
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(URL0);
  await page.waitForFunction('window.__hz && window.__hz.loaded', null, { timeout: 90000 });
  return { page, context, errors };
}
const blocks = page => page.evaluate(() => window.__hz.state.blocks.map(b => b.chord + (b.bars > 1 ? ':' + b.bars : '')));
const center = async (page, sel) => { const b = await page.locator(sel).boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };

async function mouseDrag(page, from, to) {
  const a = await center(page, `.block[data-i="${from}"]`), b = await center(page, `.block[data-i="${to}"]`);
  await page.mouse.move(a.x, a.y); await page.mouse.down();
  for (let i = 1; i <= 12; i++) await page.mouse.move(a.x + (b.x - a.x) * i / 12, a.y + (b.y - a.y) * i / 12);
  await page.mouse.up();
  await page.waitForTimeout(350); // let the 180 ms slide animation settle, as a person would
}
async function touchDrag(page, from, to) {
  const cdp = await page.context().newCDPSession(page);
  const a = await center(page, `.block[data-i="${from}"]`), b = await center(page, `.block[data-i="${to}"]`);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: a.x, y: a.y }] });
  for (let i = 1; i <= 14; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: a.x + (b.x - a.x) * i / 14, y: a.y + (b.y - a.y) * i / 14 }] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForTimeout(350);
}

// ---------------------------------------------------------------- layouts
const SIX = JSON.stringify({ v: 3, blocks: ['Am', 'Am', 'F', 'E7', 'Dm', 'G'].map(chord => ({ chord, bars: 1 })), tab: 'chords' });
for (const [name, w, h, mobile] of [['iPhone SE 1st gen 320x568', 320, 568, true], ['iPhone 15 393x852 (Safari visible ~393x659)', 393, 659, true], ['iPhone Pro Max 430x932 (visible ~430x739)', 430, 739, true], ['landscape short 844x340', 844, 340, true], ['desktop 1440x900', 1440, 900, false]]) {
  const { page, context, errors } = await open(w, h, mobile, SIX);
  const m = await page.evaluate(() => {
    const vw = innerWidth, vh = innerHeight;
    const inView = el => { const r = el.getBoundingClientRect(); return r.left >= -0.5 && r.right <= vw + 0.5 && r.top >= -0.5 && r.bottom <= vh + 0.5; };
    const bl = [...document.querySelectorAll('.block[data-id]')];
    const play = document.getElementById('play'), pr = play.getBoundingClientRect();
    const hit = document.elementFromPoint(pr.left + pr.width / 2, pr.top + pr.height / 2);
    const rows = new Set(bl.map(b => Math.round(b.getBoundingClientRect().top)));
    const minBlock = Math.min(...bl.map(b => b.getBoundingClientRect().width));
    const small = [...document.querySelectorAll('button:not([disabled]),select,input')].filter(e => e.offsetParent && e.closest('.dock,.editor,.grid')).filter(e => { const r = e.getBoundingClientRect(); return r.height < 36 || r.width < 36; }).map(e => e.id || e.textContent.trim()).slice(0, 5);
    return { overflowX: document.documentElement.scrollWidth > vw + 1 || document.querySelector('.grid').scrollWidth > document.querySelector('.grid').clientWidth + 1,
      sixVisible: bl.length === 6 && bl.every(inView), rows: rows.size, minBlock: Math.round(minBlock), playReachable: inView(play) && (hit === play || play.contains(hit)),
      tempoVisible: inView(document.getElementById('bpm')), pedalVisible: inView(document.getElementById('pedal')), meterVisible: inView(document.getElementById('meter')), small };
  });
  check(`${name}: no horizontal scroll`, !m.overflowX);
  check(`${name}: six chord blocks fully in view, two rows`, m.sixVisible && m.rows === 2, `rows=${m.rows}, narrowest block ${m.minBlock}px`);
  check(`${name}: Play/Stop reachable and on top`, m.playReachable);
  check(`${name}: tempo, meter and pedal in reach`, m.tempoVisible && m.meterVisible && m.pedalVisible);
  check(`${name}: no tiny touch targets in grid/editor/transport`, !m.small.length, m.small.join(', '));
  check(`${name}: no page errors`, !errors.length, errors.join(' | '));
  await context.close();
}

// ---------------------------------------------------------------- main flow at 393 x 659
{
  const { page, context, errors } = await open(393, 659, true);
  // playback
  await page.click('#play');
  await page.waitForFunction('window.__hz.playing', null, { timeout: 20000 });
  await page.waitForTimeout(1500);
  let st = await page.evaluate(() => ({ ctx: window.__hz.ctx.state, voices: window.__hz.piano.voices.length, now: document.getElementById('now').textContent, playingBlock: document.querySelector('.block.playing')?.dataset.i, beatOn: !!document.querySelector('#beats i.on') }));
  check('Play starts audio and schedules piano voices', st.ctx === 'running' && st.voices > 0, JSON.stringify(st));
  check('Current chord, playing block and beat are shown', st.now === 'Am' && st.playingBlock === '0' && st.beatOn, JSON.stringify(st));
  // wait into bar 2 to see the phrase label
  await page.waitForTimeout(2300);
  const phrase = await page.textContent('#phrase');
  check('Second Am bar is labelled as the answer', phrase === 'پاسخ', phrase);
  // pedal states while playing
  const pedals = [];
  for (let i = 0; i < 3; i++) { await page.click('#pedal'); pedals.push(await page.evaluate(() => window.__hz.state.pedal)); }
  check('Pedal button cycles on → half → off → on', pedals.join(',') === 'half,off,on', pedals.join(','));
  await page.click('#pedal'); // half
  await page.waitForTimeout(3600);
  const halfLine = await page.evaluate(() => window.__hz.piano.pedalLine.map(p => p.value));
  check('Half pedal reaches the sampler', halfLine.includes(0.5), halfLine.join(','));
  await page.click('#pedal'); await page.click('#pedal'); // on
  // stop
  await page.click('#play');
  await page.waitForTimeout(600);
  st = await page.evaluate(() => { const p = window.__hz.piano, t = window.__hz.ctx.currentTime; return { playing: window.__hz.playing, audible: p.voices.filter(v => !v.damped && v.start <= t).length, future: p.voices.filter(v => v.start > t && !v.stopped).length }; });
  check('Stop: dampers fall, nothing left scheduled', !st.playing && st.audible === 0 && st.future === 0, JSON.stringify(st));
  // restart twice
  for (let k = 0; k < 2; k++) { await page.click('#play'); await page.waitForFunction('window.__hz.playing'); await page.waitForTimeout(700); await page.click('#play'); await page.waitForTimeout(250); }
  await page.click('#play'); await page.waitForFunction('window.__hz.playing'); await page.waitForTimeout(900);
  st = await page.evaluate(() => ({ voices: window.__hz.piano.voices.filter(v => !v.damped).length, now: document.getElementById('now').textContent }));
  check('Restart after stop plays from slot 1 without stacking voices', st.now === 'Am' && st.voices < 12, JSON.stringify(st));
  await page.click('#play');

  // build six chords from empty using the grid and quick-add row
  for (let i = 0; i < 4; i++) await page.click('#del');
  check('Delete removes chords', (await blocks(page)).length === 0);
  await page.click('.block.empty[data-empty]');
  for (const ch of ['Dm', 'E7', 'F', 'G', 'C']) await page.click(`#quick button[data-v="${ch}"]`);
  let b = await blocks(page);
  check('Six chords added consecutively without reopening a form', b.length === 6, b.join(' '));
  // edit chord type and bar length of block 2
  await page.click('.block[data-i="1"]');
  await page.click('#quals button[data-v="m7"]');
  await page.click('#bars-plus');
  b = await blocks(page);
  check('Edit chord type and bar length in place', b[1] === 'Dm7:2', b.join(' '));
  await page.click('#undo');
  b = await blocks(page);
  check('Undo reverts the last edit', b[1] === 'Dm7', b.join(' '));
  await page.click('#undo');
  // reorder: drag 1 -> 6 and 6 -> 1 (mouse), then touch, then tap-tap
  const base = await blocks(page);
  await mouseDrag(page, 0, 5);
  b = await blocks(page);
  check('Drag whole block slot 1 → 6 (mouse)', b[5] === base[0] && b.slice(0, 5).join() === base.slice(1).join(), b.join(' '));
  await mouseDrag(page, 5, 0);
  b = await blocks(page);
  check('Drag whole block slot 6 → 1 (mouse)', b.join() === base.join(), b.join(' '));
  await touchDrag(page, 0, 5);
  b = await blocks(page);
  check('Drag with touch events slot 1 → 6 (across both rows)', b[5] === base[0], b.join(' '));
  await touchDrag(page, 5, 0);
  b = await blocks(page);
  check('Drag with touch events slot 6 → 1', b.join() === base.join(), b.join(' '));
  await page.click('.block[data-i="0"]'); await page.click('#move'); await page.click('.block[data-i="5"]'); await page.waitForTimeout(350);
  b = await blocks(page);
  check('Tap source, tap destination: slot 1 → 6', b[5] === base[0], b.join(' '));
  await page.click('.block[data-i="5"]'); await page.click('#move'); await page.click('.block[data-i="0"]'); await page.waitForTimeout(350);
  b = await blocks(page);
  check('Tap source, tap destination: slot 6 → 1', b.join() === base.join(), b.join(' '));
  await mouseDrag(page, 2, 4);
  await page.click('#undo');
  b = await blocks(page);
  check('Undo reverts a move', b.join() === base.join(), b.join(' '));
  // a tap that does not move must not reorder
  await page.click('.block[data-i="3"]');
  check('A plain tap selects without reordering', (await blocks(page)).join() === base.join());

  // persistence: tab switch, rotation, reload
  await page.click('#t-score'); await page.click('#t-style'); await page.click('#t-chords');
  check('Edits survive tab switches', (await blocks(page)).join() === base.join());
  await page.setViewportSize({ width: 659, height: 393 });
  await page.waitForTimeout(200);
  const rot = await blocks(page);
  const sel = await page.evaluate(() => window.__hz.state.sel);
  await page.setViewportSize({ width: 393, height: 659 });
  check('Edits and selection survive rotation', rot.join() === base.join() && sel === 3, rot.join(' '));
  await page.waitForTimeout(400);
  await page.reload();
  await page.waitForFunction('window.__hz && window.__hz.loaded', null, { timeout: 90000 });
  check('Edits survive a reload / returning to the tab', (await blocks(page)).join() === base.join(), (await blocks(page)).join(' '));

  // staff entry
  await page.click('#t-score');
  await page.evaluate(() => { document.querySelector('#p-score details').open = true; });
  await page.fill('#score-text', '');
  await page.click('#score-apply');
  await page.evaluate(() => { document.querySelector('#p-score details').open = false; });
  await page.locator('#staff-wrap').scrollIntoViewIfNeeded();
  const staff = await page.locator('#staff').boundingBox();
  const wrap = await page.locator('#staff-wrap').boundingBox();
  const yFor = step => staff.y + 46 + (38 - step) * 6;
  await page.click('#durs button[data-v="q"]');
  const tapStaff = async (x, step) => { await page.mouse.click(x, yFor(step)); await page.waitForTimeout(60); };
  await tapStaff(wrap.x + 140, 4 * 7 + 4); // G4
  let sc = await page.evaluate(() => window.__hz.state.score.notes.map(n => n.rest ? 'R' : n.step + ':' + n.dur + ':' + (n.acc || 0)));
  check('Tap the staff enters a note at the tapped pitch', sc.join() === '32:q:0', sc.join());
  await page.click('#durs button[data-v="e"]');
  await page.click('#accs button[data-v="1"]');
  sc = await page.evaluate(() => window.__hz.state.score.notes.map(n => n.step + ':' + n.dur + ':' + (n.acc || 0)));
  check('Duration and accidental change the selected note', sc.join() === '32:e:1', sc.join());
  const nx = await page.evaluate(() => document.querySelector('#staff g[data-k="0"] ellipse').getBoundingClientRect().right + 40);
  await page.mouse.click(nx, yFor(4 * 7 + 6)); // B4 after it
  await page.click('#rest');
  sc = await page.evaluate(() => window.__hz.state.score.notes.map(n => n.rest ? 'R:' + n.dur : n.step + ':' + n.dur));
  check('Second note entered after the first; rest toggles', sc.length === 2 && sc[1] === 'R:e', sc.join());
  await page.click('#n-undo');
  sc = await page.evaluate(() => window.__hz.state.score.notes.map(n => n.rest ? 'R' : n.step));
  check('Note undo', sc.join() === '32,34', sc.join());
  await page.click('#n-del');
  sc = await page.evaluate(() => window.__hz.state.score.notes.length);
  check('Note delete', sc === 1);
  await page.evaluate(() => { document.querySelector('#p-score details').open = true; });
  await page.fill('#score-text', 'E4:q F4:e G4:e A4:q B4:q C5:h R:h');
  await page.click('#score-apply');
  await page.click('#source button[data-v="both"]');
  await page.click('#play');
  await page.waitForFunction('window.__hz.playing');
  const seen = new Set();
  for (let i = 0; i < 20; i++) { await page.waitForTimeout(150); const k = await page.evaluate(() => document.querySelector('#staff g.play')?.dataset.k); if (k) seen.add(k); }
  await page.click('#play');
  check('Highlighted note follows playback on the staff', seen.size >= 3, [...seen].join(','));
  await page.click('#source button[data-v="chords"]');

  // MIDI export (plain site: browser download of a .mid)
  await page.click('#t-style');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#midi')]);
  const mid = readMidi(new Uint8Array(await readFile(await dl.path())));
  const tempo = mid.tracks[0].find(e => e.meta === 0x51).data;
  const bpm = Math.round(60e6 / ((tempo[0] << 16) | (tempo[1] << 8) | tempo[2]));
  const st2 = await page.evaluate(() => window.__hz.state.bpm);
  check('MIDI export downloads a valid file with the current tempo', dl.suggestedFilename() === 'hamnavaz.mid' && bpm === st2, `${dl.suggestedFilename()} ${bpm} BPM`);

  // style selection keeps tempo / meter / subdivision editable independently
  await page.click('#patterns button[data-v="sixeight"]');
  let cfg = await page.evaluate(() => ({ m: window.__hz.state.meter, b: window.__hz.state.bpm }));
  await page.selectOption('#meter', '4/4');
  await page.click('#bpm-plus');
  await page.click('#sub button[data-v="16"]');
  const cfg2 = await page.evaluate(() => ({ m: window.__hz.state.meter, b: window.__hz.state.bpm, s: window.__hz.state.sub, p: window.__hz.state.pattern }));
  check('Style suggests 6/8; meter, tempo and subdivision then change independently', cfg.m === '6/8' && cfg2.m === '4/4' && cfg2.b === cfg.b + 1 && cfg2.s === '16' && cfg2.p === 'sixeight', JSON.stringify([cfg, cfg2]));
  // A/B sheet
  await page.click('#ab-open');
  const ab = await page.evaluate(async () => { const a = [...document.querySelectorAll('#ab-list audio')]; const ok = await Promise.all(a.map(x => fetch(x.src, { method: 'HEAD' }).then(r => r.ok))); return { n: a.length, ok: ok.every(Boolean) }; });
  check('A/B comparison files are all present', ab.n === 10 && ab.ok, JSON.stringify(ab));
  check('Main flow: no page errors', !errors.length, errors.join(' | '));
  await context.close();
}

await browser.close();
server.close();
const failed = results.filter(r => !r.ok);
console.log(`\n${engineName}: ${results.length - failed.length}/${results.length} passed`);
process.exit(failed.length ? 1 : 0);
