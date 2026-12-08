// Builds the academy-portal copy of Hamnavaz into the student-piano-looper edge function.
// The portal gate (dist/piano-looper/student-gate.js) asks the function for 'bundle' ({html, css, js})
// and for each asset by name. The samples are packed into six files, so a page load makes a handful of
// requests instead of 191.
// Usage: node tools/build-gated.mjs   (needs esbuild through npx)
import { readFileSync, writeFileSync, mkdirSync, rmSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const out = path.resolve(root, '../supabase/functions/student-piano-looper/assets');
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

// Samples: one pack per velocity layer, plus one for resonance, key release and pedal.
const manifest = JSON.parse(readFileSync(path.join(root, 'samples/manifest.json'), 'utf8'));
const groups = new Map();
for (const n of manifest.notes) {
  const k = 'pack-v' + n.layer + '.bin';
  if (!groups.has(k)) groups.set(k, []);
  groups.get(k).push(n.file);
}
groups.set('pack-extra.bin', [...manifest.resonance, ...manifest.hammer, ...manifest.pedal].map(x => x.file));
manifest.packs = [];
let total = 0;
for (const [name, files] of groups) {
  const index = {}, parts = [];
  let off = 0;
  for (const f of files) {
    const b = readFileSync(path.join(root, 'samples', f));
    index[f] = [off, b.length]; parts.push(b); off += b.length;
  }
  const head = Buffer.from(JSON.stringify(index));
  const len = Buffer.alloc(4); len.writeUInt32LE(head.length);
  const pack = Buffer.concat([len, head, ...parts]);
  writeFileSync(path.join(out, name), pack);
  manifest.packs.push({ name, files });
  total += pack.length;
}
writeFileSync(path.join(out, 'manifest.json'), JSON.stringify(manifest));
console.log(`bundle.json ${(js.length / 1024).toFixed(0)} KB js; ${manifest.packs.length} packs, ${(total / 1048576).toFixed(1)} MB`);
