// Rebuild the whole capture library:  node film/capture/capture.mjs  [public] [portal] [flows] [extras] [contact]
// Everything is served from dist/ by a local static server; the Supabase host is answered by lib/mock.mjs (fictional demo data),
// all other external hosts are blocked. Output: film/public/captures/*.jpg + manifest.json + _contact/*.jpg
import {shutdown, blocked, OUT} from './lib/kit.mjs';
import {runPublic} from './public.mjs';
import {runPortal} from './portal.mjs';
import {runFlows} from './flows.mjs';
import {runExtras} from './extras.mjs';
import {contactSheets} from './contact.mjs';
import fs from 'node:fs';
const args = process.argv.slice(2), want = k => !args.length || args.includes(k);
fs.mkdirSync(OUT, {recursive: true});
const t0 = Date.now();
if (want('public')) await runPublic();
if (want('portal')) await runPortal();
if (want('flows')) await runFlows();
if (want('extras')) await runExtras();
if (blocked.size) console.log('blocked external hosts (never contacted):', [...blocked].join(', '));
await Promise.race([shutdown(), new Promise(r => setTimeout(r, 4000))]);
if (want('contact')) await contactSheets();
console.log(`done in ${Math.round((Date.now() - t0) / 1000)}s`);
process.exit(0);
