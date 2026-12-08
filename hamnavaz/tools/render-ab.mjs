// Renders the A/B comparison files in headless Chromium and level-matches them.
// node tools/render-ab.mjs  ->  ab/*.mp3 + ab/levels.json
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
import { writeFile, readFile, mkdir, rm } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve } from './serve.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'ab'), tmp = join(out, '.wav');
await mkdir(tmp, { recursive: true });
const TARGET_LUFS = -20;
const blocks = [{ chord: 'Am', bars: 1 }, { chord: 'Am', bars: 1 }, { chord: 'F', bars: 1 }, { chord: 'E7', bars: 1 }];
const base = { blocks, meter: '4/4', bpm: 74, sub: 'auto', pattern: 'ballad', dynamics: 'medium', source: 'chords', loop: false };

const jobs = [
  ['A-old-engine', 'old', { ...base, pedal: 'on' }],
  ['B-new-grand', 'new', { ...base, pedal: 'on' }],
  ['pedal-off', 'new', { ...base, pedal: 'off' }],
  ['pedal-half', 'new', { ...base, pedal: 'half' }],
  ['pedal-on', 'new', { ...base, pedal: 'on' }],
  ['style-6-8-pop', 'new', { ...base, pattern: 'sixeight', meter: '6/8', bpm: 104, pedal: 'half' }],
  ['style-vocal-response', 'new', { ...base, pattern: 'response', pedal: 'on' }],
  ['style-sad-pop', 'new', { ...base, pattern: 'sadpop', bpm: 80, pedal: 'on' }],
];
// ONLY=name1,name2 renders just those and merges them into the existing levels.json.
const only = process.env.ONLY ? process.env.ONLY.split(',') : null;

const server = await serve(0);
const url = `http://127.0.0.1:${server.address().port}/tools/ab.html`;
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage();
page.on('console', m => m.type() === 'error' && console.error('page:', m.text()));
await page.goto(url);
await page.waitForFunction('window.ready === true', null, { timeout: 60000 });

function loudness(file) {
  const log = execFileSync('ffmpeg', ['-hide_banner', '-nostats', '-i', file, '-af', 'ebur128=peak=true', '-f', 'null', '-'], { stdio: ['ignore', 'pipe', 'pipe'] }).toString()
    + '';
  return log;
}
function measure(file) {
  const r = execFileSync('sh', ['-c', `ffmpeg -hide_banner -nostats -i "${file}" -af ebur128=peak=true -f null - 2>&1 | tail -12`]).toString();
  const I = Number(/I:\s+(-?[\d.]+) LUFS/.exec(r)[1]);
  const peak = Number(/Peak:\s+(-?[\d.]+) dBFS/.exec(r)[1]);
  return { I, peak };
}
void loudness;
const levels = only ? JSON.parse(await readFile(join(out, 'levels.json'), 'utf8')).renders : {};
for (const [name, engine, state] of jobs.filter(j => !only || only.includes(j[0]))) {
  const b64 = await page.evaluate(([e, s]) => (e === 'old' ? window.renderOldSide(s, 6) : window.renderNew(s, 6)), [engine, state]);
  const wav = join(tmp, name + '.wav');
  await writeFile(wav, Buffer.from(b64, 'base64'));
  const before = measure(wav);
  const gain = TARGET_LUFS - before.I;
  const mp3 = join(out, name + '.mp3');
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', wav, '-af', `volume=${gain.toFixed(2)}dB`, '-c:a', 'libmp3lame', '-b:a', '256k', mp3]);
  const after = measure(mp3);
  levels[name] = { engine, pattern: state.pattern, pedal: state.pedal, rawLUFS: before.I, rawPeakDbfs: before.peak, gainDb: +gain.toFixed(2), finalLUFS: after.I, finalPeakDbfs: after.peak };
  console.log(name, JSON.stringify(levels[name]));
}
if (!only) {
// A then B in one file: old, 1.5 s silence, new. Same notes, same timing, same loudness.
execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', join(out, 'A-old-engine.mp3'), '-f', 'lavfi', '-t', '1.5', '-i', 'anullsrc=r=44100:cl=stereo', '-i', join(out, 'B-new-grand.mp3'),
  '-filter_complex', '[0:a][1:a][2:a]concat=n=3:v=0:a=1', '-c:a', 'libmp3lame', '-b:a', '256k', join(out, 'AB-old-then-new.mp3')]);
execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', join(out, 'pedal-off.mp3'), '-f', 'lavfi', '-t', '1.5', '-i', 'anullsrc=r=44100:cl=stereo', '-i', join(out, 'pedal-on.mp3'),
  '-filter_complex', '[0:a][1:a][2:a]concat=n=3:v=0:a=1', '-c:a', 'libmp3lame', '-b:a', '256k', join(out, 'pedal-off-then-on.mp3')]);
}
await writeFile(join(out, 'levels.json'), JSON.stringify({ targetLUFS: TARGET_LUFS, progression: 'Am | Am | F | E7', bpm: 74, renders: levels }, null, 1));
await rm(tmp, { recursive: true });
await browser.close();
server.close();
