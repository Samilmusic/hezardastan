// Renders the deliverables. usage: node scripts/render.mjs <main|reel|story|thumb|preview> [--from=N --to=N]
// Long renders are split into chunks so a failure never costs more than one chunk, then joined losslessly.
import {bundle} from '@remotion/bundler';
import {renderMedia, renderStill, selectComposition} from '@remotion/renderer';
import {execFileSync} from 'node:child_process';
import fs from 'node:fs'; import path from 'node:path';
const root = path.resolve(import.meta.dirname, '..'), out = path.join(root, 'out'); fs.mkdirSync(path.join(out, 'chunks'), {recursive: true});
const HS = process.env.CHROME_HEADLESS_SHELL || '/opt/pw-browsers/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell';
const browserExecutable = fs.existsSync(HS) ? HS : undefined;
const chromiumOptions = {gl: process.env.REMOTION_GL || 'swangle'};
const what = process.argv[2] || 'preview';
const arg = k => (process.argv.find(a => a.startsWith(`--${k}=`)) || '').split('=')[1];
const JOBS = {
  main: {id: 'Main', file: 'avaye-hezardastan-film-4k60.mp4', scale: 1, crf: 17, chunk: 300, audio: 'score_main.wav'},
  preview: {id: 'Main', file: 'preview-main-960x540.mp4', scale: 0.25, crf: 23, chunk: 600, audio: 'score_main.wav'},
  reel: {id: 'Reel', file: 'avaye-hezardastan-reel-1080x1920.mp4', scale: 1, crf: 16, chunk: 600, audio: 'score_reel30.wav'},
  story: {id: 'Story', file: 'avaye-hezardastan-story-1080x1920.mp4', scale: 1, crf: 16, chunk: 900, audio: 'score_story15.wav'},
};
const serveUrl = await bundle({entryPoint: path.join(root, 'src/index.ts'), publicDir: path.join(root, 'public'), symlinkPublicDir: true});
if (what === 'thumb') {
  const composition = await selectComposition({serveUrl, id: 'Thumb', browserExecutable, chromiumOptions, logLevel: 'error'});
  await renderStill({composition, serveUrl, output: path.join(out, 'avaye-hezardastan-thumbnail.png'), frame: 436, imageFormat: 'png', browserExecutable, chromiumOptions, logLevel: 'error'});
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', path.join(out, 'avaye-hezardastan-thumbnail.png'), '-q:v', '2', path.join(out, 'avaye-hezardastan-thumbnail.jpg')]);
  console.log('thumbnail done'); process.exit(0);
}
const J = JOBS[what]; if (!J) throw new Error('unknown job ' + what);
const composition = await selectComposition({serveUrl, id: J.id, inputProps: {audio: false}, browserExecutable, chromiumOptions, logLevel: 'error'});
const from = +(arg('from') ?? 0), to = +(arg('to') ?? composition.durationInFrames - 1);
const parts = [];
for (let a = from; a <= to; a += J.chunk) {
  const b = Math.min(to, a + J.chunk - 1), f = path.join(out, 'chunks', `${what}-${String(a).padStart(5, '0')}-${String(b).padStart(5, '0')}.mp4`); parts.push(f);
  if (fs.existsSync(f) && !process.argv.includes('--force')) { console.log('skip', path.basename(f)); continue; }
  const t0 = Date.now();
  await renderMedia({composition, serveUrl, codec: 'h264', outputLocation: f + '.tmp.mp4', frameRange: [a, b], scale: J.scale, crf: J.crf, pixelFormat: 'yuv420p', x264Preset: 'slow', imageFormat: 'jpeg', jpegQuality: 96, muted: true, inputProps: {audio: false}, concurrency: +(process.env.CONCURRENCY || 4), browserExecutable, chromiumOptions, logLevel: 'error', timeoutInMilliseconds: 240000, colorSpace: 'bt709'});
  fs.renameSync(f + '.tmp.mp4', f);
  console.log(`${path.basename(f)} ${(Date.now() - t0) / 1000 | 0}s`);
}
if (from === 0 && to === composition.durationInFrames - 1) {
  const list = path.join(out, 'chunks', `${what}.txt`); fs.writeFileSync(list, parts.map(p => `file '${p}'`).join('\n'));
  const audio = path.join(root, 'public/audio', J.audio), hasAudio = fs.existsSync(audio);
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', list, ...(hasAudio ? ['-i', audio] : []), '-c:v', 'copy', ...(hasAudio ? ['-c:a', 'aac', '-b:a', '320k', '-shortest'] : []), '-movflags', '+faststart', path.join(out, J.file)]);
  console.log('wrote', J.file, hasAudio ? '(with audio)' : '(NO AUDIO FILE FOUND)');
}
process.exit(0);
