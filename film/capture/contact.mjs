// Low-res contact sheets (labelled JPEG grids) of everything in manifest.json → public/captures/_contact/
import {chromium, OUT, MANIFEST} from './lib/kit.mjs';
import fs from 'node:fs'; import path from 'node:path'; import {pathToFileURL} from 'node:url';
export async function contactSheets(filter = '') {
  const m = JSON.parse(fs.readFileSync(MANIFEST, 'utf8')).filter(e => e.id.includes(filter));
  const groups = {};
  for (const e of m) { const k = e.id.split('_').slice(0, 2).join('_') + (e.device === 'mobile' || e.id.endsWith('_full') ? '_tall' : ''); (groups[k] ||= []).push(e); }
  const dir = path.join(OUT, '_contact'); fs.mkdirSync(dir, {recursive: true});
  const browser = await chromium.launch(); const page = await browser.newPage({viewport: {width: 2000, height: 1000}});
  for (const [k, list] of Object.entries(groups)) {
    const tall = k.endsWith('_tall'), per = tall ? 24 : 12;
    for (let i = 0; i < list.length; i += per) {
      const chunk = list.slice(i, i + per);
      const html = `<body style="margin:0;background:#222;font:14px sans-serif;color:#fff"><div style="display:grid;grid-template-columns:repeat(${tall ? 8 : 4},1fr);gap:8px;padding:8px">${chunk.map(e => `<figure style="margin:0"><div style="height:${tall ? 520 : 270}px;overflow:hidden;background:#000"><img src="${pathToFileURL(path.join(OUT, e.file)).href}" style="width:100%;display:block"></div><figcaption style="padding:3px;word-break:break-all;font-size:12px">${e.id}</figcaption></figure>`).join('')}</div></body>`;
      const f = path.join(dir, '_tmp.html'); fs.writeFileSync(f, html);
      await page.goto(pathToFileURL(f).href); await page.waitForLoadState('load'); await page.waitForTimeout(300);
      const name = `${k}${i ? '_' + (i / per + 1) : ''}.jpg`;
      await page.screenshot({path: path.join(dir, name), type: 'jpeg', quality: 72, fullPage: true}); console.log('contact', name);
      fs.unlinkSync(f);
    }
  }
  await browser.close();
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) { await contactSheets(process.argv[2] || ''); process.exit(0); }
