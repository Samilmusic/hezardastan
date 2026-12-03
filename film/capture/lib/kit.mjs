// Shared capture kit: browser contexts, network isolation, stills, manifest.
import {createRequire} from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {startServer} from './server.mjs';
const require = createRequire(import.meta.url);
export const {chromium} = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
export const OUT = path.resolve(here, '../../public/captures');
export const MANIFEST = path.join(OUT, 'manifest.json');
export const SUPABASE_HOST = 'azastzjxnzjaloxmnbfd.supabase.co';
// Frozen "now": Saturday 14 Azar 1405, 17:20 Tehran.
export const NOW = new Date('2026-12-05T13:50:00Z');
export const DEVICES = {
  desktop: {viewport: {width: 1600, height: 900}, deviceScaleFactor: 2.4},
  mobile: {viewport: {width: 390, height: 844}, deviceScaleFactor: 3, isMobile: true, hasTouch: true,
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1'},
};
const STILL_CSS = `*,*::before,*::after{animation-duration:.001s!important;animation-delay:0s!important;transition-duration:.001s!important;transition-delay:0s!important;scroll-behavior:auto!important;caret-color:transparent!important}
::-webkit-scrollbar{width:0!important;height:0!important;display:none!important}html{scrollbar-width:none!important}`;
let server, browser;
export async function boot() {
  if (!server) server = await startServer(0);
  if (!browser) browser = await chromium.launch({args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required']});
  return {origin: server.origin};
}
export async function shutdown() { await browser?.close(); await server?.close(); browser = server = null; }
export const blocked = new Set();
/** New isolated context. `supabase` is an async handler (route, request, url) for the Supabase host; everything else external is blocked. */
export async function newContext({device = 'desktop', theme = 'dark', supabase = null, storage = {}, freezeMotion = true} = {}) {
  const {origin} = await boot();
  const ctx = await browser.newContext({...DEVICES[device], locale: 'fa-IR', timezoneId: 'Asia/Tehran', serviceWorkers: 'block', colorScheme: theme === 'dark' ? 'dark' : 'light'});
  await ctx.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url());
    if (url.origin === origin || url.protocol === 'data:' || url.protocol === 'blob:') return route.continue();
    if (url.host === SUPABASE_HOST && supabase) {
      try { return await supabase(route, req, url); } catch (e) { console.error('mock error', url.pathname, e); return route.fulfill({status: 500, contentType: 'application/json', body: JSON.stringify({message: 'mock error'})}); }
    }
    blocked.add(url.host);
    // Map tiles are external and stay blocked; a transparent pixel avoids broken-image glyphs in the (now empty) map panel.
    if (req.resourceType() === 'image' && /openstreetmap/.test(url.host)) return route.fulfill({status: 200, contentType: 'image/png', body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64')});
    return route.abort();
  });
  const ls = {...(theme ? {'hz:theme': theme} : {}), ...storage};
  await ctx.addInitScript(([ls]) => { try { for (const [k, v] of Object.entries(ls)) localStorage.setItem(k, v); } catch {} }, [ls]);
  ctx._meta = {device, theme, origin, freezeMotion};
  return ctx;
}
export async function newPage(ctx) {
  const page = await ctx.newPage();
  await page.clock.setFixedTime(NOW);
  page.on('pageerror', e => console.error('  [pageerror]', String(e).slice(0, 300)));
  page.on('console', m => { if (m.type() === 'error' && !/ERR_FAILED|ERR_BLOCKED|Failed to load resource/.test(m.text())) console.error('  [console]', m.text().slice(0, 300)); });
  page._meta = ctx._meta;
  return page;
}
export async function settle(page, ms = 350) {
  if (page._meta.freezeMotion && !page._still) { await page.addStyleTag({content: STILL_CSS}).catch(() => {}); page._still = true; }
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all([...document.images].filter(i => !i.complete && i.loading !== 'lazy').map(i => new Promise(r => { i.onload = i.onerror = r; setTimeout(r, 4000); })));
  }).catch(() => {});
  await page.waitForTimeout(ms);
}
export async function open(page, urlPath, {wait = 500} = {}) {
  page._still = false;
  await page.goto(page._meta.origin + urlPath, {waitUntil: 'load'});
  await settle(page, wait);
}
/** Scroll through the document so lazy images / reveal-on-scroll content are present, then return to top. */
export async function prime(page) {
  await page.evaluate(async () => {
    const h = document.documentElement.scrollHeight, step = innerHeight * .8;
    for (let y = 0; y < h; y += step) { scrollTo(0, y); await new Promise(r => setTimeout(r, 60)); }
    document.querySelectorAll('img[loading=lazy]').forEach(i => i.loading = 'eager');
    scrollTo(0, 0);
  });
  await settle(page, 300);
}
// ---------- manifest ----------
let manifest = null;
function load() { try { manifest = JSON.parse(fs.readFileSync(MANIFEST, 'utf8')); } catch { manifest = manifest || []; } return manifest; } // re-read every time: several capture processes may share the file
export function record(entry) {
  const m = load(), i = m.findIndex(e => e.id === entry.id);
  if (i >= 0) m[i] = entry; else m.push(entry);
  fs.writeFileSync(MANIFEST + '.tmp', JSON.stringify(m, null, 1)); fs.renameSync(MANIFEST + '.tmp', MANIFEST);
}
export function manifestEntries() { return load(); }
/** Bounding boxes (device px of the still) for a {name: selector} map or [[name, selector]] list; `all:` prefix = every match numbered. */
export async function rectsOf(page, spec) {
  if (!spec) return [];
  const list = Array.isArray(spec) ? spec : Object.entries(spec);
  const dsf = DEVICES[page._meta.device].deviceScaleFactor;
  const out = await page.evaluate(([list]) => {
    const res = [], vw = innerWidth, vh = innerHeight;
    const vis = el => { const r = el.getBoundingClientRect(), s = getComputedStyle(el); if (!r.width || !r.height || s.visibility === 'hidden' || s.display === 'none') return null; if (r.bottom <= 0 || r.top >= vh || r.right <= 0 || r.left >= vw) return null; return r; };
    for (const [name, selRaw] of list) {
      const all = selRaw.startsWith('all:'), sel = all ? selRaw.slice(4) : selRaw;
      let els; try { els = [...document.querySelectorAll(sel)]; } catch { els = []; }
      let n = 0;
      for (const el of els) { const r = vis(el); if (!r) continue; n++; res.push({name: all ? name + '_' + n : name, text: (el.innerText || el.getAttribute('aria-label') || '').trim().replace(/\s+/g, ' ').slice(0, 60), x: r.left, y: r.top, w: r.width, h: r.height}); if (!all) break; if (n >= 40) break; }
    }
    return res;
  }, [list]);
  return out.map(r => ({name: r.name, text: r.text || undefined, x: Math.round(Math.max(0, r.x) * dsf), y: Math.round(Math.max(0, r.y) * dsf), w: Math.round(r.w * dsf), h: Math.round(r.h * dsf)}));
}
export const GENERIC_RECTS = [['heading', 'all:main h1, main h2, #content h1, #content h2, body > section h1, body > section h2'], ['card', 'all:.card, article, .stat, .tile'], ['table', 'all:table'], ['canvas', 'all:canvas'], ['primary_button', 'all:button.primary, a.button, .cta, a.primary'], ['key_number', 'all:.statnum']];
/** Viewport still → <id>.jpg + manifest entry. */
export async function shot(page, id, meta = {}, {rects = GENERIC_RECTS, full = false, png = false, clip = null} = {}) {
  await settle(page, meta.settle ?? 250);
  const {device, theme} = page._meta, dsf = DEVICES[device].deviceScaleFactor, vp = DEVICES[device].viewport;
  const file = id + (png ? '.png' : '.jpg');
  await page.screenshot({path: path.join(OUT, file), ...(png ? {type: 'png'} : {type: 'jpeg', quality: 93}), ...(clip ? {clip} : {}), animations: 'disabled', caret: 'hide'}).catch(async () => page.screenshot({path: path.join(OUT, file), type: 'jpeg', quality: 93}));
  const entry = {id, file, w: Math.round((clip?.width ?? vp.width) * dsf), h: Math.round((clip?.height ?? vp.height) * dsf), device, theme: meta.theme ?? theme, role: meta.role ?? 'public', page: meta.page ?? '', step: meta.step ?? 0,
    title_fa: meta.title_fa ?? '', description_en: meta.description_en ?? '', rects: await rectsOf(page, rects), notes: meta.notes ?? ''};
  record(entry);
  console.log('  ✓', file);
  if (full) await fullShot(page, id + '_full', meta);
  return entry;
}
/** Tall capture from the top of the document, capped at ~12000 device px. */
export async function fullShot(page, id, meta = {}) {
  const {device, theme} = page._meta, dsf = DEVICES[device].deviceScaleFactor, vp = DEVICES[device].viewport;
  const y0 = await page.evaluate(() => scrollY);
  await page.evaluate(() => scrollTo(0, 0)); await page.waitForTimeout(150);
  const docH = await page.evaluate(() => Math.max(document.documentElement.scrollHeight, document.body.scrollHeight));
  const h = Math.min(docH, Math.floor(12000 / dsf));
  const file = id + '.jpg';
  await page.screenshot({path: path.join(OUT, file), type: 'jpeg', quality: 90, fullPage: true, clip: {x: 0, y: 0, width: vp.width, height: h}, animations: 'disabled'});
  record({id, file, w: Math.round(vp.width * dsf), h: Math.round(h * dsf), device, theme: meta.theme ?? theme, role: meta.role ?? 'public', page: meta.page ?? '', step: meta.step ?? 0, title_fa: (meta.title_fa ?? '') + ' (تمام‌صفحه)', description_en: 'Full-page tall capture for scroll animation. ' + (meta.description_en ?? ''), rects: [], notes: docH > h ? `page is ${Math.round(docH * dsf)} device px tall; capture cropped to ${Math.round(h * dsf)}` : ''});
  console.log('  ✓', file);
  await page.evaluate(y => scrollTo(0, y), y0);
}
/** Run tasks with at most `n` in parallel. */
export async function pool(tasks, n = 2) {
  const q = [...tasks]; const errs = [];
  await Promise.all(Array.from({length: n}, async () => { while (q.length) { const t = q.shift(); try { await t(); } catch (e) { errs.push(e); console.error('TASK FAILED:', e.message.split('\n')[0]); } } }));
  return errs;
}
