// Public site captures (generic pass): viewport stills down the page + a tall full-page capture, per device and theme.
import {newContext, newPage, open, prime, shot, fullShot, pool, shutdown, blocked} from './lib/kit.mjs';
import {supabaseMock} from './lib/mock.mjs';
import {pathToFileURL} from 'node:url';
export const PAGES = [
  {key: 'index', path: '/index.html', fa: 'صفحهٔ اصلی', en: 'Homepage: hero, HezarAva discovery entry, course families, world teaser, learning and tools previews, contact', stills: 8, light: true},
  {key: 'courses', path: '/courses.html', fa: 'دوره‌ها و کتابخانهٔ سازها', en: 'Courses page: course families and instrument library', stills: 7, light: true},
  {key: 'teachers', path: '/teachers.html', fa: 'استادان آموزشگاه', en: 'Teachers page with public teacher cards', stills: 6},
  {key: 'schedule', path: '/schedule.html', fa: 'برنامهٔ هفتگی کلاس‌ها', en: 'Public weekly teaching-days schedule (live list from mocked public endpoint)', stills: 5},
  {key: 'learning', path: '/learning.html', fa: 'یادگیری: اتاق تمرین، بازخورد، پرتال و نوتکس', en: 'Learning page: practice-room demo, feedback, portal overview and Notex', stills: 8},
  {key: 'sheet', path: '/sheet-music.html', fa: 'نت‌یاب', en: 'Sheet-music finder (نت‌یاب) landing state', stills: 4},
  {key: 'air', path: '/air.html', fa: 'دستانِ نوا', en: 'Air instrument (hand/touch instrument) page', stills: 5},
  {key: 'tuner', path: '/tuner.html', fa: 'کوک‌یار (تیونر)', en: 'Public tuner tool page', stills: 4},
  {key: 'metronome', path: '/metronome.html', fa: 'مترونوم', en: 'Public metronome tool page', stills: 4},
  {key: 'contact', path: '/contact.html', fa: 'تماس و نشانی', en: 'Contact page', stills: 4},
  ...[['piano', 'پیانو', true], ['violin', 'ویولن'], ['tar', 'تار'], ['ney', 'نی'], ['santoor', 'سنتور'], ['setar', 'سه‌تار'], ['oud', 'عود'], ['daf', 'دف']].map(([k, fa, light]) => ({key: 'inst_' + k, path: `/instruments/${k}.html`, fa: 'صفحهٔ ساز ' + fa, en: `Instrument page: ${k} (instrument pages have no dark theme in the site)`, stills: 5, lightOnly: true})),
];
export async function capturePage(spec, device, theme) {
  const ctx = await newContext({device, theme, supabase: supabaseMock('visitor')});
  const page = await newPage(ctx);
  try {
    const d = device === 'desktop' ? 'd' : 'm', base = `pub_${spec.key}_${d}_${theme}`;
    await open(page, spec.path, {wait: 700}); await prime(page); await page.waitForTimeout(400);
    const meta = {page: spec.path.slice(1), title_fa: spec.fa, description_en: spec.en};
    const {docH, vh} = await page.evaluate(() => ({docH: document.documentElement.scrollHeight, vh: innerHeight}));
    const n = Math.max(1, Math.min(spec.stills, Math.ceil((docH - vh) / (vh * .9)) + 1));
    for (let i = 0; i < n; i++) {
      const y = n === 1 ? 0 : Math.round(Math.min(docH - vh, i * vh * .9));
      await page.evaluate(y => scrollTo(0, y), y); await page.waitForTimeout(250);
      await shot(page, `${base}_${String(i + 1).padStart(2, '0')}`, {...meta, step: i + 1, title_fa: spec.fa + (i ? ` · بخش ${i + 1}` : ''), notes: `scrollY=${y}css of ${docH}css`});
    }
    await fullShot(page, base + '_full', meta);
  } finally { await ctx.close(); }
}
export async function runPublic(filter = () => true) {
  const tasks = [];
  for (const spec of PAGES.filter(filter)) {
    if (spec.lightOnly) { tasks.push(() => capturePage(spec, 'desktop', 'light')); tasks.push(() => capturePage(spec, 'mobile', 'light')); continue; }
    tasks.push(() => capturePage(spec, 'desktop', 'dark'));
    tasks.push(() => capturePage(spec, 'mobile', 'dark'));
    if (spec.light) tasks.push(() => capturePage(spec, 'desktop', 'light'));
  }
  await pool(tasks, Number(process.env.POOL || 2));
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const only = process.argv.slice(2);
  await runPublic(only.length ? s => only.some(o => s.key.includes(o)) : undefined);
  if (blocked.size) console.log('blocked external hosts:', [...blocked].join(', '));
  await Promise.race([shutdown(), new Promise(r => setTimeout(r, 4000))]);
  process.exit(0);
}
