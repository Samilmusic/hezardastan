// Deeper states: portal modals/tabs opened through the real buttons, and interactive public tools.
import {newContext, newPage, open, prime, shot, fullShot, pool, shutdown, settle} from './lib/kit.mjs';
import {supabaseMock} from './lib/mock.mjs';
import {portalPage, gotoView, PORTAL_RECTS} from './portal.mjs';
import {pathToFileURL} from 'node:url';
const D = d => d === 'desktop' ? 'd' : 'm';
const ROLE_FA = {student: 'هنرجو', teacher: 'استاد', secretary: 'منشی', admin: 'مدیر'};
const DEEP_RECTS = [...PORTAL_RECTS, ['dialog', 'dialog[open]'], ['dialog_title', 'dialog[open] h2'], ['field', 'all:dialog[open] label'], ['dialog_button', 'all:dialog[open] button'], ['open_details', 'all:#content details[open]']];
/** Click the first visible control matching an onclick prefix or a text fragment (the same click a person would make). */
async function press(page, {on, text, scope = '#content, dialog[open]', nth = 0}) {
  return page.evaluate(({on, text, scope, nth}) => {
    const els = [...document.querySelectorAll(scope)].flatMap(r => [...r.querySelectorAll('button, summary, [role=tab], a[onclick]')]).filter(e => e.getClientRects().length);
    const hit = els.filter(e => (on ? (e.getAttribute('onclick') || '').startsWith(on) : true) && (text ? e.textContent.includes(text) : true))[nth];
    if (!hit) return false; hit.scrollIntoView({block: 'center'}); hit.click(); return true;
  }, {on, text, scope, nth});
}
// [view, suffix, steps, title_fa, description_en, {devices}]
const ACTIONS = {
  admin: [
    ['enrollments', 'review', [{on: 'reviewEnrollment'}], 'بررسی و تأیید ثبت‌نام (تک‌کلاس)', 'Enrollment review form: learner details, class, month, discount and four-session tuition setup'],
    ['enrollments', 'review_multi', [{on: 'reviewEnrollment', nth: 2}], 'بررسی ثبت‌نام چندکلاسه', 'Enrollment review for a learner who requested two classes (independent tuition per class)'],
    ['schedule', 'week', [{on: "attendanceMode='week'"}], 'تقویم کلاس‌ها · نمای هفته', 'Class calendar / attendance in week mode'],
    ['schedule', 'month', [{on: "attendanceMode='month'"}], 'تقویم کلاس‌ها · نمای ماه', 'Class calendar / attendance in month mode'],
    ['schedule', 'program', [{on: 'attendanceDay=AcademyDates.start'}], 'تقویم کلاس‌ها · برنامهٔ آذر', 'Class calendar jumped to the start of the Azar programme'],
    ['monthly', 'open', [{text: 'نگار رستمیویولن'}], 'جدول شهریه ماهانه · کلاس بازشده', 'Monthly tuition accordion opened for one class (10% discount, two sessions unpaid, pending receipt)'],
    ['payments', 'editmonth', [{on: "editMonth('"}], 'ویرایش وضعیت شهریهٔ ماه', 'Edit-month tuition form: per-session paid flags'],
    ['payments', 'bank', [{on: 'configureBank'}], 'تنظیم شماره کارت و حساب (نمونه)', 'Bank account settings form (obviously fake demo account)'],
    ['students', 'file', [{text: 'پرونده و شهریه'}], 'هنرجویان · پرونده و شهریهٔ بازشده', 'Learner card expanded: file and tuition actions, multiple classes under one learner'],
    ['students', 'archived', [{on: "setLearnerMode('archived')"}], 'هنرجویان · حذف‌شده‌ها (بایگانی)', 'Archived learners list with reason and restore'],
    ['students', 'new', [{on: 'newStudent'}], 'ثبت هنرجوی جدید', 'New learner form'],
    ['students', 'changeclass', [{text: 'پرونده و شهریه'}, {on: 'ClassScheduleChanges.open'}], 'ویرایش روز، ساعت یا استاد کلاس', 'Admin class schedule edit form with free-slot picker'],
    ['schedule_changes', 'review', [{text: 'بررسی و تأیید برنامه'}], 'بررسی درخواست تغییر برنامه', 'Review of a learner schedule-change request'],
    ['teachers', 'payroll', [{on: 'newPayroll'}], 'ثبت تسویه استاد', 'Teacher settlement (payroll) form'],
    ['expenses', 'new', [{on: 'newExpense'}], 'ثبت هزینهٔ آموزشگاه', 'New expense form with Persian date picker'],
    ['notex', 'spend', [{text: 'خرج‌کردن نوتکس'}], 'نوتکس · خرج‌کردن', 'Notex: spend tab (café / studio / tuition catalogue)'],
    ['notex', 'ledger', [{text: 'گردش و درخواست‌ها'}], 'نوتکس · گردش و درخواست‌ها', 'Notex: ledger and requests awaiting review'],
    ['journey', 'mine', [{text: 'فقط کلاس‌های تدریس من'}], 'تمرین و پیشرفت · فقط کلاس‌های تدریس من', 'Practice journal filtered to the admin-teacher’s own classes'],
    ['accounts', 'assign', [{on: 'assignStaff'}], 'اختصاص دسترسی به ایمیل', 'Assign staff role form'],
  ],
  student: [
    ['monthly', 'receipt', [{on: 'payMonth'}], 'ثبت رسید پرداخت شهریه', 'Student receipt submission form (bank details shown are a fake demo account)'],
    ['schedule_changes', 'request', [{text: 'درخواست تغییر'}], 'درخواست تغییر برنامه کلاس', 'Student schedule-change request form with free slots'],
    ['requests', 'absence', [{on: 'requestAbsence'}], 'درخواست غیبت', 'Absence request form'],
    ['notex', 'spend', [{text: 'خرج‌کردن نوتکس'}], 'نوتکس · خرج‌کردن', 'Notex wallet: spend tab'],
    ['notex', 'ledger', [{text: 'گردش و درخواست‌ها'}], 'نوتکس · گردش و درخواست‌ها', 'Notex wallet: ledger and requests'],
    ['notex', 'terms', [{text: 'بررسی شرایط من'}], 'نوتکس · بررسی شرایط من', 'Notex: eligibility check'],
    ['journey', 'violin', [{text: 'ویولننگار'}], 'تمرین و پیشرفت · کلاس ویولن', 'Practice journal switched to the second class (violin)'],
    ['journey', 'practice', [{text: 'شروع تمرین'}], 'اتاق تمرین · شروع تمرین', 'Practice room: practice session started (metronome/tuner tools; microphone not granted)'],
  ],
  teacher: [
    ['journey', 'review', [{text: 'ثبت تمرین و ارزیابی جلسه'}], 'ثبت تمرین و ارزیابی جلسه', 'Teacher lesson review form: score, strengths, challenges, practice assignment'],
    ['journey', 'second', [{text: 'پیانوهستی'}], 'تمرین و پیشرفت · هنرجوی دیگر', 'Teacher practice journal for another learner'],
    ['schedule', 'program', [{on: 'showProgram'}], 'برنامه رشته‌ها در هفته', 'Weekly subjects programme poster modal'],
    ['schedule', 'score', [{on: 'PracticeJournal.openSession'}], 'امتیاز و تمرین برای جلسهٔ برگزارشده', 'Score & practice form opened from a completed session'],
  ],
  secretary: [
    ['students', 'new', [{on: 'newStudent'}], 'ثبت هنرجوی جدید', 'Secretary: new learner form'],
    ['students', 'file', [{text: 'پرونده و شهریه'}], 'هنرجویان · پرونده', 'Secretary: learner card expanded'],
    ['schedule', 'makeup', [{on: 'makeup'}], 'تعیین جلسهٔ جبرانی', 'Secretary: assign a makeup session after a teacher cancellation'],
    ['schedule', 'term', [{on: 'generateTerm'}], 'ایجاد ۴ جلسهٔ ترم', 'Secretary: generate four weekly sessions'],
  ],
};
export async function deepRole(role, device) {
  const {ctx, page} = await portalPage(role, device);
  try {
    if (device === 'mobile') { // opened navigation drawer
      await page.evaluate(() => document.querySelector('#portal-menu-toggle').click()); await page.waitForTimeout(400);
      await shot(page, `portal_${role}_menu_m`, {role, theme: 'portal', page: 'portal.html', title_fa: `پرتال ${ROLE_FA[role]} · منوی موبایل`, description_en: `${role} portal — mobile navigation drawer opened`}, {rects: [['sidebar', '#portal-sidebar'], ['nav_item', 'all:#nav button']]});
      await page.evaluate(() => document.querySelector('#portal-menu-close').click());
    }
    for (const [view, suffix, steps, fa, en] of ACTIONS[role]) {
      await gotoView(page, view);
      let ok = true;
      for (const s of steps) { ok = await press(page, s); if (!ok) break; await page.waitForTimeout(700); }
      if (!ok) { console.log('  (skipped, control not found)', role, view, suffix); continue; }
      await page.evaluate(() => { const t = document.getElementById('toast'); if (t) t.style.display = 'none'; });
      const id = `portal_${role}_${view}_${suffix}_${D(device)}`;
      const meta = {role, theme: 'portal', page: 'portal.html#' + view, step: 1, title_fa: `پرتال ${ROLE_FA[role]} · ${fa}`, description_en: `${role} portal — ${en}. Opened through the real UI control; nothing submitted.`};
      await shot(page, id, meta, {rects: DEEP_RECTS});
      // a second still if the dialog scrolls
      const more = await page.evaluate(() => { const d = document.querySelector('dialog[open]'); if (!d) return false; const el = [d, ...d.querySelectorAll('*')].find(e => e.scrollHeight > e.clientHeight + 80 && /auto|scroll/.test(getComputedStyle(e).overflowY)); if (!el) return false; el.scrollTop = el.clientHeight * .85; return true; });
      if (more) await shot(page, id + '_2', {...meta, step: 2, title_fa: meta.title_fa + ' · ادامهٔ فرم', description_en: meta.description_en + ' (dialog scrolled)'}, {rects: DEEP_RECTS});
      await page.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
    }
  } finally { await ctx.close(); }
}
// ---------------------------------------------------------------- public interactive tools
export async function publicExtras(device) {
  const ctx = await newContext({device, theme: 'dark', supabase: supabaseMock('visitor')});
  const page = await newPage(ctx); const d = D(device);
  const safe = async (name, fn) => { try { await fn(); } catch (e) { console.log('  extras step failed:', name, e.message.split('\n')[0]); } };
  try {
    await safe('sheet', async () => {
      await open(page, '/sheet-music.html', {wait: 600});
      await page.evaluate(() => document.querySelector('#ny-form').scrollIntoView({block: 'start'})); await page.evaluate(() => scrollBy(0, -90));
      const meta = {page: 'sheet-music.html', title_fa: 'نت‌یاب'}; const R = [['form', '#ny-form'], ['query', '#ny-query'], ['composer', '#ny-composer'], ['instrument_chip', 'all:#ny-inst .ny-chip'], ['search_button', '#ny-go'], ['summary', '.ny-summary'], ['notice', '.ny-notice'], ['result', 'all:.ny-result'], ['result_action', 'all:.ny-result .st-btn']];
      await shot(page, `sheet_search_${d}_dark_01`, {...meta, step: 1, title_fa: 'نت‌یاب · فرم جست‌وجو', description_en: 'Sheet finder form, empty'}, {rects: R});
      await page.evaluate(() => { const f = document.querySelector('#ny-form'); const c = document.querySelector('#ny-composer'); c.closest('details')?.setAttribute('open', ''); for (const [el, v] of [[f.query, 'Minuet'], [c, 'Bach']]) { el.value = v; el.dispatchEvent(new Event('input', {bubbles: true})); } }); await page.evaluate(() => { const i = document.querySelector('#ny-i-piano'); i.checked = true; i.dispatchEvent(new Event('change', {bubbles: true})); });
      await shot(page, `sheet_search_${d}_dark_02`, {...meta, step: 2, title_fa: 'نت‌یاب · جست‌وجوی «Minuet» از Bach برای پیانو', description_en: 'Sheet finder form filled: Minuet / Bach / piano'}, {rects: R});
      await page.evaluate(() => document.querySelector('#ny-form').requestSubmit());
      await page.waitForSelector('.ny-summary', {timeout: 15000}); await settle(page, 400);
      await shot(page, `sheet_search_${d}_dark_03`, {...meta, step: 3, title_fa: 'نت‌یاب · نتیجه‌ها', description_en: 'Search performed. The server function is not deployed in the demo, so the page honestly falls back to its bundled open Mutopia catalogue (notice shown)'}, {rects: R});
      await page.evaluate(() => document.querySelector('.ny-summary').scrollIntoView({block: 'start'})); await page.evaluate(() => scrollBy(0, -100));
      await shot(page, `sheet_search_${d}_dark_04`, {...meta, step: 4, title_fa: 'نت‌یاب · کارت‌های نتیجه', description_en: 'Sheet finder result cards (Mutopia Project public-domain catalogue)'}, {rects: R});
      await fullShot(page, `sheet_search_${d}_dark_full`, meta);
    });
    await safe('learning-demo', async () => {
      await open(page, '/learning.html', {wait: 600}); await prime(page);
      await page.evaluate(() => document.querySelector('#practice').scrollIntoView({block: 'start'})); await page.evaluate(() => scrollBy(0, -80));
      const meta = {page: 'learning.html#practice', title_fa: 'نمونهٔ اتاق تمرین'}; const R = [['stage', '#practice-stage'], ['play', '#demo-play'], ['time', '#demo-time'], ['loop', '#demo-loop'], ['bpm', '#demo-bpm'], ['metronome', '#demo-metro'], ['status', '#demo-status']];
      await shot(page, `learning_demo_${d}_dark_01`, {...meta, step: 1, description_en: 'Practice-room demonstration on the learning page, idle'}, {rects: R});
      await page.evaluate(() => document.querySelector('#demo-play').click()); await page.waitForTimeout(1500);
      await shot(page, `learning_demo_${d}_dark_02`, {...meta, step: 2, title_fa: 'نمونهٔ اتاق تمرین · در حال پخش', description_en: 'Practice-room demonstration after pressing play (labelled sample; audio starts only on click)'}, {rects: R});
      await page.evaluate(() => document.querySelector('#demo-metro')?.click()); await page.waitForTimeout(600);
      await shot(page, `learning_demo_${d}_dark_03`, {...meta, step: 3, title_fa: 'نمونهٔ اتاق تمرین · مترونوم', description_en: 'Practice-room demonstration with the metronome control toggled'}, {rects: R});
    });
    for (const [key, path, fa] of [['metronome', '/metronome.html', 'مترونوم'], ['tuner', '/tuner.html', 'تیونر']]) await safe(key, async () => {
      await open(page, path, {wait: 800});
      const labels = await page.evaluate(() => [...document.querySelectorAll('main button')].filter(b => b.getClientRects().length).map(b => b.textContent.trim().slice(0, 24)).slice(0, 30));
      console.log(' ', key, 'buttons:', labels.join(' | '));
      const hit = await page.evaluate(() => { const b = [...document.querySelectorAll('main button')].filter(b => b.getClientRects().length).find(b => /شروع|پخش|شنیدن|بشنو/.test(b.textContent)); if (!b) return null; b.scrollIntoView({block: 'center'}); b.click(); return b.textContent.trim(); });
      await page.waitForTimeout(1300);
      if (hit) await shot(page, `${key}_active_${d}_dark`, {page: path.slice(1), step: 1, title_fa: `${fa} · پس از «${hit.slice(0, 20)}»`, description_en: `${key} tool after pressing its main control (“${hit.slice(0, 30)}”). No microphone is available in the capture browser.`}, {rects: [['tool_button', 'all:main button'], ['canvas', 'all:main canvas']]});
    });
    await safe('air', async () => {
      await open(page, '/air.html', {wait: 800});
      await page.evaluate(() => document.querySelector('#air-help')?.click()); await page.waitForTimeout(700);
      await shot(page, `air_help_${d}_dark`, {page: 'air.html', step: 1, title_fa: 'دستانِ نوا · راهنمای تصویری', description_en: 'Air instrument: visual guide opened'}, {rects: [['overlay', '#air-overlay, #air-coach'], ['button', 'all:.air-btn']]});
      await open(page, '/air.html', {wait: 800});
      await page.evaluate(() => document.querySelector('#air-start').click()); await page.waitForTimeout(3500);
      await shot(page, `air_play_${d}_dark`, {page: 'air.html', step: 2, title_fa: 'دستانِ نوا · پس از «شروع نوازندگی»', description_en: 'Air instrument after pressing start. No camera exists in the capture browser, so this is the state the page shows without hand tracking (touch mode / permission message).'}, {rects: [['canvas', '#air-canvas'], ['pads', '#air-pads'], ['overlay', '#air-overlay'], ['button', 'all:.air-btn']]});
    });
  } finally { await ctx.close(); }
}
export async function runExtras(only = []) {
  const want = k => !only.length || only.some(o => k.startsWith(o));
  const tasks = [];
  for (const role of ['admin', 'student', 'teacher', 'secretary']) if (want('deep') || want('deep_' + role)) { tasks.push(() => deepRole(role, 'desktop')); if (['student', 'teacher'].includes(role)) tasks.push(() => deepRole(role, 'mobile')); }
  if (want('tools')) tasks.push(() => publicExtras('desktop'), () => publicExtras('mobile'));
  await pool(tasks, Number(process.env.POOL || 2));
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  await runExtras(process.argv.slice(2));
  await Promise.race([shutdown(), new Promise(r => setTimeout(r, 4000))]);
  process.exit(0);
}
