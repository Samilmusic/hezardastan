// Preview helper: node scripts/frames.mjs <Composition> <scale> <cols> <frame,frame,...>  → out/stills/<Composition>-sheet.jpg
import {bundle} from '@remotion/bundler';
import {renderStill, selectComposition, openBrowser} from '@remotion/renderer';
import {execFileSync} from 'node:child_process';
import fs from 'node:fs'; import path from 'node:path';
const [comp, scale = '0.5', cols = '3', list] = process.argv.slice(2);
const root = path.resolve(import.meta.dirname, '..'), out = path.join(root, 'out/stills'); fs.mkdirSync(out, {recursive: true});
export const HS = '/opt/pw-browsers/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell';
const chromiumOptions = {gl: 'swangle'};
const serveUrl = await bundle({entryPoint: path.join(root, 'src/index.ts'), publicDir: path.join(root, 'public'), symlinkPublicDir: true});
const browser = await openBrowser('chrome', {browserExecutable: HS, chromiumOptions});
const composition = await selectComposition({serveUrl, id: comp, puppeteerInstance: browser, browserExecutable: HS, chromiumOptions, logLevel: 'error'});
const frames = list.split(',').map(Number), files = [];
const run = async fr => { const o = path.join(out, `${comp}-${String(fr).padStart(5, '0')}.jpg`); await renderStill({composition, serveUrl, output: o, frame: fr, scale: +scale, imageFormat: 'jpeg', jpegQuality: 88, puppeteerInstance: browser, chromiumOptions, logLevel: 'error'}); return o; };
for (let i = 0; i < frames.length; i += 3) files.push(...await Promise.all(frames.slice(i, i + 3).map(run)));
await browser.close({silent: true});
if (files.length > 1) {
  const c = +cols, rows = Math.ceil(files.length / c);
  const args = ['-y', '-loglevel', 'error', ...files.flatMap(f => ['-i', f]), '-filter_complex', `${files.map((_, i) => `[${i}]`).join('')}xstack=inputs=${files.length}:layout=${files.map((_, i) => `${i % c ? Array.from({length: i % c}, (_, k) => 'w' + k).join('+') : 0}_${Math.floor(i / c) ? Array.from({length: Math.floor(i / c)}, (_, k) => 'h' + k * c).join('+') : 0}`).join('|')}:fill=black`, '-q:v', '4', path.join(out, `${comp}-sheet.jpg`)];
  execFileSync('ffmpeg', args);
}
console.log('done', files.length);
