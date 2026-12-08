// Screenshots at the target viewports: node tools/shots.mjs OUTDIR
import { createRequire } from 'node:module';
import { serve } from './serve.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const out = process.argv[2] || '.';
const views = [['320x568', 320, 568, true], ['393x852', 393, 852, true], ['430x932', 430, 932, true], ['landscape-844x390', 844, 390, true], ['landscape-short-844x340', 844, 340, true], ['desktop-1440x900', 1440, 900, false]];
const server = await serve(0);
const browser = await chromium.launch();
for (const [name, w, h, mobile] of views) {
  const page = await browser.newPage({ viewport: { width: w, height: h }, isMobile: mobile, hasTouch: mobile, deviceScaleFactor: 1 });
  page.on('pageerror', e => console.error(name, 'pageerror', e.message));
  page.on('console', m => m.type() === 'error' && console.error(name, 'console', m.text()));
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  await page.waitForFunction('window.__hz && window.__hz.loaded', null, { timeout: 60000 });
  await page.screenshot({ path: `${out}/${name}.png` });
  if (process.argv.includes('--tabs')) for (const t of ['score', 'style']) { await page.click('#t-' + t); await page.waitForTimeout(150); await page.screenshot({ path: `${out}/${name}-${t}.png` }); }
  await page.close();
}
await browser.close(); server.close();
