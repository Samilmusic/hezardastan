// Portal captures: every menu page for each role, driven through the real portal UI against the isolated demo backend.
import {newContext, newPage, open, shot, fullShot, pool, shutdown, blocked, settle} from './lib/kit.mjs';
import {supabaseMock, sessionStorageFor, requestLog} from './lib/mock.mjs';
import {pathToFileURL} from 'node:url';
const ROLE_FA = {student: 'هنرجو', teacher: 'استاد', secretary: 'منشی', admin: 'مدیر'};
const PAGE_EN = {dashboard: 'Admin dashboard: KPIs, finance chart, academy pulse', accounts: 'Access management (role assignment)', myteaching: 'Admin-as-teacher: my classes', notex: 'Notex wallet / loyalty points', journey: 'Practice & progress journal (teacher reviews, scores, practice assignments)', students: 'Learners list: files, fixed slot, tuition status, multiple classes', schedule: 'Class calendar and attendance', schedule_changes: 'Class schedule change requests', payments: 'Tuition and payments', expenses: 'Academy expenses', teachers: 'Teachers and earnings (60% revenue share, settlements)', requests: 'Absence and makeup requests', import: 'Data import protocol', rules: 'Academy rules', portal: 'Student panel: classes, credits, notices', enrollments: 'Online registrations awaiting review', monthly: 'Monthly tuition table (4 sessions per class, receipts)', feedback: 'Criticism and suggestions inbox'};
export const PORTAL_RECTS = [['sidebar', '#portal-sidebar'], ['topbar', '.portal-topbar'], ['title', '#content .title'], ['hero', '#content .hero'], ['stat', 'all:#content .stats > *'], ['card', 'all:#content .card'], ['table', 'all:#content table'], ['row', 'all:#content tbody tr'], ['primary_button', 'all:#content button.primary'], ['key_number', 'all:#content .statnum'], ['assistant_launcher', '.ha-launcher'], ['nav_item', 'all:#nav button']];
export async function portalPage(role, device) {
  const ctx = await newContext({device, theme: null, supabase: supabaseMock(role), storage: sessionStorageFor(role)});
  const page = await newPage(ctx);
  await open(page, '/portal.html', {wait: 300});
  await page.waitForFunction(r => typeof role !== 'undefined' && role === r && document.querySelectorAll('#nav button').length > 0, role, {timeout: 15000});
  await settle(page, 600);
  return {ctx, page};
}
export async function gotoView(page, id) {
  await page.evaluate(id => { if (document.querySelector('dialog[open]')) document.querySelector('dialog[open]').close(); go(id); scrollTo(0, 0); document.querySelector('#portal-main')?.scrollTo?.(0, 0); }, id);
  await page.waitForTimeout(700); await settle(page, 300);
}
async function captureRole(role, device) {
  const {ctx, page} = await portalPage(role, device);
  try {
    const d = device === 'desktop' ? 'd' : 'm';
    const nav = await page.evaluate(() => [...document.querySelectorAll('#nav button')].map(b => [b.getAttribute('onclick').match(/go\('(\w+)'\)/)[1], b.textContent.replace(/^\S\s*/, '').trim()]));
    console.log(role, device, 'menu:', nav.map(n => n[0]).join(','));
    for (const [id, label] of nav) {
      await gotoView(page, id);
      await page.evaluate(() => { const t = document.getElementById('toast'); if (t) t.style.display = 'none'; });
      const meta = {role, theme: 'portal', page: 'portal.html#' + id, title_fa: `پرتال ${ROLE_FA[role]} · ${label}`, description_en: `${role} portal — ${PAGE_EN[id] || id}`};
      const base = `portal_${role}_${id}_${d}`;
      await shot(page, base, meta, {rects: PORTAL_RECTS});
      const tall = await page.evaluate(() => document.documentElement.scrollHeight > innerHeight * 1.15);
      if (tall) await fullShot(page, base + '_full', meta);
    }
  } finally { await ctx.close(); }
}
export async function runPortal(filter = () => true) {
  const tasks = [];
  for (const role of ['admin', 'student', 'teacher', 'secretary']) for (const device of ['desktop', 'mobile']) if (filter(role, device)) tasks.push(() => captureRole(role, device));
  await pool(tasks, 2);
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const a = process.argv.slice(2);
  await runPortal(a.length ? (r, d) => a.includes(r) && (!a.some(x => ['desktop', 'mobile'].includes(x)) || a.includes(d)) : undefined);
  if (process.env.LOG) console.log([...new Set(requestLog)].join('\n'));
  if (blocked.size) console.log('blocked external hosts:', [...blocked].join(', '));
  await Promise.race([shutdown(), new Promise(r => setTimeout(r, 4000))]);
  process.exit(0);
}
