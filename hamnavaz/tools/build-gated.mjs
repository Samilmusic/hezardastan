// Builds the academy-portal copy of Hamnavaz into the student-piano-looper edge function.
// The portal gate (dist/piano-looper/student-gate.js) asks the function for 'bundle' ({html, css, js})
// and for each asset by name. bundle.json and manifest.json ship inside the function; the samples are
// packed into a few files that go in the private Storage bucket 'hamnavaz-samples' (server-bundled
// functions are limited to about 5 MB), which the function reads with its service role.
// Usage: node tools/build-gated.mjs [PACK_DIR]   (needs esbuild through npx; packs default to hamnavaz/portal-packs)
import { readFileSync, writeFileSync, mkdirSync, rmSync, existsSync, statSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const out = path.resolve(root, '../supabase/functions/student-piano-looper/assets');
const packDir = path.resolve(process.argv[2] || path.join(root, 'portal-packs'));
if (existsSync(packDir)) rmSync(packDir, { recursive: true });
mkdirSync(packDir, { recursive: true });
if (existsSync(out)) rmSync(out, { recursive: true });
mkdirSync(out, { recursive: true });

// JavaScript: one classic script, because the gate runs it through a <script> element's text.
const js = execFileSync('npx', ['-y', 'esbuild@0.28.2', path.join(root, 'app.mjs'), '--bundle', '--format=iife',
  '--minify', '--target=es2020,safari15', '--legal-comments=none'], { encoding: 'utf8', maxBuffer: 1 << 26 });
if (!js.includes('hamnavaz-score-v1')) throw new Error('storage key missing: the gate makes it per-user by replacing it');

// CSS: the site already serves the Vazir family at /fonts.css, so the bundled font files are not needed.
const css = readFileSync(path.join(root, 'app.css'), 'utf8')
  .replace(/@font-face\{[^}]*\}\s*/g, '')
  .replaceAll('Vazirmatn,', 'Vazirmatn,Vazir,');

// HTML: the body only, without the module script tag.
const page = readFileSync(path.join(root, 'index.html'), 'utf8');
const body = page.slice(page.indexOf('<body>') + 6, page.lastIndexOf('</body>'))
  .replace(/<script[^>]*><\/script>\s*/g, '');
if (/<script/i.test(body)) throw new Error('unexpected script in body');

writeFileSync(path.join(out, 'bundle.json'), JSON.stringify({ html: body, css, js }));

// SAMPLES: a sample folder made by prepare-samples.py (the portal build uses one encoded at note quality 4).
const samples = process.env.SAMPLES ? path.resolve(process.env.SAMPLES) : path.join(root, 'samples');
const manifest = JSON.parse(readFileSync(path.join(samples, 'manifest.json'), 'utf8'));
// Packs of about 2.5 MB, ordered by layer so the soft layers arrive first.
const order = [...manifest.notes.sort((x, y) => x.layer - y.layer || x.midi - y.midi).map(n => n.file),
  ...[...manifest.resonance, ...manifest.hammer, ...manifest.pedal].map(x => x.file)];
const groups = new Map();
let current = [], size = 0;
for (const f of order) {
  const n = statSync(path.join(samples, f)).size;
  if (current.length && size + n > 2_500_000) { groups.set('pack-' + groups.size + '.bin', current); current = []; size = 0; }
  current.push(f); size += n;
}
if (current.length) groups.set('pack-' + groups.size + '.bin', current);
manifest.packs = [];
let total = 0;
for (const [name, files] of groups) {
  const index = {}, parts = [];
  let off = 0;
  for (const f of files) {
    const b = readFileSync(path.join(samples, f));
    index[f] = [off, b.length]; parts.push(b); off += b.length;
  }
  const head = Buffer.from(JSON.stringify(index));
  const len = Buffer.alloc(4); len.writeUInt32LE(head.length);
  const pack = Buffer.concat([len, head, ...parts]);
  writeFileSync(path.join(packDir, name), pack);
  manifest.packs.push({ name, files });
  total += pack.length;
}
writeFileSync(path.join(out, 'manifest.json'), JSON.stringify(manifest));
console.log(`bundle.json ${(js.length / 1024).toFixed(0)} KB js; ${manifest.packs.length} packs, ${(total / 1048576).toFixed(1)} MB`);
