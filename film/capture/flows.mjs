// Multi-step flows: «کشف ساز» guide, HezarAva assistant chats per role, registration, 3D world chapters.
import {newContext, newPage, open, prime, shot, fullShot, pool, shutdown, settle, rectsOf} from './lib/kit.mjs';
import {supabaseMock} from './lib/mock.mjs';
import {portalPage, gotoView} from './portal.mjs';
import {pathToFileURL} from 'node:url';
const D = d => d === 'desktop' ? 'd' : 'm';
const pad = n => String(n).padStart(2, '0');

// ---------------------------------------------------------------- public guide «کشف ساز»
const GUIDE_RECTS = [['dialog', '#instrument-guide'], ['title', '#guide-title'], ['reply', '.hava-reply'], ['progress', '.guide-progress'], ['option', 'all:.guide-option-row'], ['name_input', '#hava-name'], ['primary', 'all:#instrument-guide .guide-primary'], ['back', '#prev-guide'], ['answer_chip', 'all:.answer-chips > *'], ['recommendation', 'all:.recommendation'], ['advice', '.guide-advice'], ['results_lead', '.results-lead']];
const PICK = {age: 'adult', style: 'iranian', sound: 'pluck', goal: null, touch: null, space: null, experience: null, budget: null, practice: null, access: null};
export async function guideFlow(device) {
  const ctx = await newContext({device, theme: 'dark', supabase: supabaseMock('visitor')});
  const page = await newPage(ctx);
  try {
    await open(page, '/index.html', {wait: 600});
    await page.evaluate(() => document.querySelector('#discover').scrollIntoView({block: 'center'}));
    const base = `guide_${D(device)}_dark`, meta = {page: 'index.html#discover', title_fa: 'هزارآوا · کشف ساز'};
    let step = 0;
    await shot(page, `${base}_${pad(step++)}`, {...meta, step: 0, title_fa: 'ورودی کشف ساز در صفحهٔ اصلی', description_en: 'Homepage HezarAva discovery entry, before opening the guide'}, {rects: [['discover_section', '#discover'], ['trigger', 'all:#discover .discover-trigger']]});
    await page.evaluate(() => document.querySelector('#discover .discover-trigger').click());
    await page.waitForSelector('#instrument-guide[open] #begin-guide', {timeout: 15000});
    await settle(page, 500);
    await shot(page, `${base}_${pad(step++)}`, {...meta, step: 1, title_fa: 'شروع راهنما: «بیا صدای خودت را پیدا کنیم»', description_en: 'Guide intro dialog (empty name field)'}, {rects: GUIDE_RECTS});
    await page.fill('#hava-name', 'نگار');
    await shot(page, `${base}_${pad(step++)}`, {...meta, step: 2, title_fa: 'شروع راهنما با نام واردشده', description_en: 'Guide intro with the (fictional) first name typed'}, {rects: GUIDE_RECTS});
    await page.click('#begin-guide');
    for (let guard = 0; guard < 30; guard++) {
      await settle(page, 350);
      const st = await page.evaluate(() => { const q = s => document.querySelector('#instrument-guide ' + s); return q('.guide-results') ? 'results' : q('.guide-options') ? 'question' : q('#start-lab') ? 'lab' : q('#skip-pitch') ? 'pitch' : q('#skip-rhythm') ? 'rhythm' : q('#finish-lab') ? 'finish' : 'unknown'; });
      const title = await page.evaluate(() => document.querySelector('#guide-title')?.innerText.replace(/\s+/g, ' ') || '');
      if (st === 'question') {
        await page.evaluate(() => { const d = document.querySelector('#instrument-guide'); d.scrollTop = 0; document.querySelector('#guide-content')?.scrollTo?.(0, 0); });
        await shot(page, `${base}_${pad(step++)}`, {...meta, step, title_fa: 'پرسش: ' + title, description_en: 'Guide question, nothing selected yet'}, {rects: GUIDE_RECTS});
        await page.evaluate(pick => { const opts = [...document.querySelectorAll('#instrument-guide .guide-option')]; const want = opts.find(o => Object.values(pick).includes(o.dataset.value)) || opts.find(o => !/unsure|open|none/.test(o.dataset.value)) || opts[0]; want.click(); }, PICK);
        await shot(page, `${base}_${pad(step++)}`, {...meta, step, title_fa: 'پاسخ انتخاب شد: ' + title, description_en: 'Same question with an option picked (same framing as previous still)'}, {rects: GUIDE_RECTS});
        await page.click('#next-guide');
      } else if (st === 'lab') {
        await shot(page, `${base}_${pad(step++)}`, {...meta, step, title_fa: 'آزمایشگاه شنیداری: ' + title, description_en: 'Optional listening lab intro (pitch pair + rhythm tap); skipped in this capture because it needs live audio'}, {rects: [...GUIDE_RECTS, ['start_lab', '#start-lab'], ['skip_lab', '#skip-lab']]});
        await page.click('#skip-lab');
      } else if (st === 'pitch') { await shot(page, `${base}_${pad(step++)}`, {...meta, step, title_fa: title, description_en: 'Listening lab: pitch step'}, {rects: GUIDE_RECTS}); await page.click('#skip-pitch'); }
      else if (st === 'rhythm') { await shot(page, `${base}_${pad(step++)}`, {...meta, step, title_fa: title, description_en: 'Listening lab: rhythm step'}, {rects: GUIDE_RECTS}); await page.click('#skip-rhythm'); }
      else if (st === 'finish') { await page.click('#finish-lab'); }
      else if (st === 'results') {
        await shot(page, `${base}_${pad(step++)}`, {...meta, step, title_fa: 'نتیجه: پیشنهاد سازها', description_en: 'Guide results: up to three instrument suggestions with reasons and related teachers'}, {rects: GUIDE_RECTS});
        // further stills scrolled inside the dialog
        const sc = await page.evaluate(() => { const els = [document.querySelector('#instrument-guide'), ...document.querySelectorAll('#instrument-guide *')]; const el = els.find(e => e.scrollHeight > e.clientHeight + 40 && /auto|scroll/.test(getComputedStyle(e).overflowY)); if (!el) return null; el.setAttribute('data-cap-scroll', ''); return {h: el.scrollHeight, c: el.clientHeight}; });
        if (sc) for (let y = sc.c * .8, k = 0; y < sc.h - sc.c + sc.c * .8 && k < 5; y += sc.c * .8, k++) { await page.evaluate(y => document.querySelector('[data-cap-scroll]').scrollTop = y, y); await shot(page, `${base}_${pad(step++)}`, {...meta, step, title_fa: 'نتیجه: پیشنهاد سازها · ادامه', description_en: 'Guide results scrolled further inside the dialog'}, {rects: GUIDE_RECTS}); }
        break;
      } else { console.log('guide: unknown state'); break; }
    }
  } finally { await ctx.close(); }
}

// ---------------------------------------------------------------- HezarAva assistant chats
const CHAT_RECTS = [['panel', '#hezarava-assistant'], ['head', '.ha-head'], ['state', '.ha-state'], ['prompt_chip', 'all:.ha-tools .ha-prompt'], ['message', 'all:.ha-feed > .ha-message'], ['card', 'all:.ha-feed .ha-card'], ['action', 'all:.ha-feed .ha-action'], ['form', '.ha-feed .ha-draft'], ['preview', '.ha-feed .ha-preview'], ['composer', '.ha-composer'], ['send', '.ha-composer button']];
const count = page => page.evaluate(() => document.querySelectorAll('.ha-feed > .ha-message').length);
async function frame(page, toLastUser = true) { // keep the latest question at the top of the feed so the answer is readable
  await page.evaluate(toLastUser => { const feed = document.querySelector('.ha-feed'); const u = [...feed.querySelectorAll(':scope > .ha-user')].pop(); feed.scrollTop = toLastUser && u ? u.offsetTop - feed.offsetTop - 10 : feed.scrollHeight; }, toLastUser);
  await page.waitForTimeout(150);
}
async function chatShot(page, id, meta) {
  const e = await shot(page, id, meta, {rects: CHAT_RECTS});
  return e;
}
async function answered(page) { await page.waitForTimeout(200); await page.waitForFunction(() => /پاسخ از/.test(document.querySelector('.ha-state').textContent) && !document.querySelector('.ha-composer button').disabled && document.querySelector('.ha-feed > .ha-message:last-child')?.classList.contains('ha-answer'), null, {timeout: 10000}); }
async function ask(page, text) { // types into the real composer and submits it
  const n = await count(page);
  await page.fill('.ha-composer textarea', text);
  await page.evaluate(() => document.querySelector('.ha-composer').requestSubmit());
  await answered(page);
  await frame(page);
}
const CHATS = {
  student: [['ask', 'کلاس بعدی من کیه؟', 'Student asks for next class; answer computed by core.mjs from demo sessions'], ['ask', 'شهریه کدوم کلاسم باقی مونده؟', 'Per-class tuition balance with discount'], ['ask', 'رسیدم تأیید شده؟', 'Receipt status (approved / pending)'], ['ask', 'تمرین و پیشرفت من', 'Practice & progress summary from teacher reviews'], ['feedback']],
  teacher: [['ask', 'برنامه هفتگی من', 'Teacher weekly programme and session statuses'], ['ask', 'هنرجویان کلاس‌های من', 'Teacher: own learners'], ['ask', 'سهم و تسویه من', 'Teacher earnings share and settlements'], ['ask', 'امتیاز و تمرین هنرجویان من', 'Teacher: scores and practice of own learners']],
  secretary: [['ask', 'زمان آزاد کلاس‌های پیانو', 'Secretary: free slots (capacity) for piano'], ['search', 'رستمی', 'Secretary: quick learner search form + results'], ['ask', 'موارد نیازمند پیگیری', 'Secretary: follow-ups (conflicts, incomplete files, past sessions without status)']],
  admin: [['range', '۱۴۰۵/۰۹/۰۱', '۱۴۰۵/۰۹/۱۴', 'Admin: financial report for a Jalali date range, computed by core.mjs report()'], ['ask', 'ثبت‌نام‌های منتظر', 'Admin: pending registrations'], ['ask', 'انتقادها و پیشنهادها', 'Admin: feedback summary'], ['ask', 'درخواست‌های هنرجویان و استادها', 'Admin: learner/teacher requests with review actions']],
  visitor: [['ask', 'چه سازهایی آموزش می‌دهید؟', 'Visitor: instrument catalogue from published content'], ['ask', 'ظرفیت قابل ثبت‌نام', 'Visitor: sample of unreserved slots'], ['ask', 'قوانین آموزشگاه', 'Visitor: academy rules']],
};
const ROLE_FA = {student: 'هنرجو', teacher: 'استاد', secretary: 'منشی', admin: 'مدیر', visitor: 'بازدیدکننده'};
export async function chatFlow(role, device) {
  let ctx, page;
  if (role === 'visitor') { ctx = await newContext({device, theme: 'dark', supabase: supabaseMock('visitor')}); page = await newPage(ctx); await open(page, '/index.html', {wait: 600}); await page.evaluate(() => document.querySelector('.discover-trigger')?.dispatchEvent(new Event('pointerenter'))); }
  else ({ctx, page} = await portalPage(role, device));
  try {
    if (role === 'visitor') { // the assistant script loads on first use of a discovery control; load it the same way the site does
      const has = await page.evaluate(() => !!window.HezaravaAssistant);
      if (!has) { await page.evaluate(() => document.querySelector('#discover .discover-trigger').click()); await page.waitForTimeout(1200); await page.evaluate(() => document.querySelector('#instrument-guide[open]')?.close()); }
      await page.waitForFunction(() => !!window.HezaravaAssistant, null, {timeout: 8000});
    }
    const base = `chat_${role}_${D(device)}`, meta = {role: role === 'visitor' ? 'public' : role, theme: role === 'visitor' ? 'dark' : 'portal', page: role === 'visitor' ? 'index.html' : 'portal.html', title_fa: `هزارآوا · دستیار ${ROLE_FA[role]}`};
    let step = 0;
    if (role !== 'visitor') await shot(page, `${base}_${pad(step++)}`, {...meta, step: 0, title_fa: `پرتال ${ROLE_FA[role]} پیش از بازکردن هزارآوا`, description_en: 'Portal view with the HezarAva launcher in the top bar (same framing as the following chat stills)'}, {rects: [['assistant_launcher', '.ha-launcher'], ['topbar', '.portal-topbar']]});
    await page.evaluate(() => (document.querySelector('.ha-launcher')).click());
    await page.waitForFunction(() => document.querySelectorAll('.ha-feed > .ha-message').length >= 1 && document.querySelectorAll('.ha-tools .ha-prompt').length > 0, null, {timeout: 10000});
    await chatShot(page, `${base}_${pad(step++)}`, {...meta, step, description_en: `Assistant panel opened for ${role}: greeting, role line, shortcut and prompt chips`});
    for (const item of CHATS[role]) {
      const kind = item[0];
      if (kind === 'ask') {
        await page.fill('.ha-composer textarea', item[1]);
        await chatShot(page, `${base}_${pad(step++)}`, {...meta, step, title_fa: `${meta.title_fa} · در حال نوشتن: «${item[1]}»`, description_en: 'Question typed in the composer (before sending)'});
        await page.fill('.ha-composer textarea', '');
        await ask(page, item[1]);
        await chatShot(page, `${base}_${pad(step++)}`, {...meta, step, title_fa: `${meta.title_fa} · «${item[1]}»`, description_en: item[2] + '. Answer text/cards produced by supabase/functions/hezarava/core.mjs on demo data.'});
        const more = await page.evaluate(() => { const f = document.querySelector('.ha-feed'); return f.scrollHeight - f.scrollTop - f.clientHeight; });
        if (more > 120) { await page.evaluate(() => { const f = document.querySelector('.ha-feed'); f.scrollTop += f.clientHeight * .8; }); await chatShot(page, `${base}_${pad(step++)}`, {...meta, step, title_fa: `${meta.title_fa} · «${item[1]}» · ادامهٔ پاسخ`, description_en: 'Same answer, feed scrolled down'}); }
      } else if (kind === 'search') {
        await page.evaluate(() => [...document.querySelectorAll('.ha-tools .ha-prompt')].filter(b => b.textContent.includes('جست‌وجوی هنرجو')).pop().click());
        await page.waitForSelector('.ha-feed .ha-draft input[name=query]'); await page.fill('.ha-feed .ha-draft input[name=query]', item[1]); await frame(page, false);
        await chatShot(page, `${base}_${pad(step++)}`, {...meta, step, title_fa: `${meta.title_fa} · فرم جست‌وجوی هنرجو`, description_en: 'Quick learner search form filled'});
        const n = await count(page); await page.evaluate(() => document.querySelector('.ha-feed .ha-draft').requestSubmit());
        await answered(page); await frame(page);
        await chatShot(page, `${base}_${pad(step++)}`, {...meta, step, title_fa: `${meta.title_fa} · نتیجهٔ جست‌وجوی «${item[1]}»`, description_en: item[2]});
      } else if (kind === 'range') {
        await page.evaluate(() => [...document.querySelectorAll('.ha-tools .ha-prompt')].find(b => b.textContent.includes('انتخاب بازهٔ مالی')).click());
        await page.waitForSelector('.ha-feed .ha-draft input[name=from]'); await page.fill('.ha-feed .ha-draft input[name=from]', item[1]); await page.fill('.ha-feed .ha-draft input[name=to]', item[2]); await frame(page, false);
        await chatShot(page, `${base}_${pad(step++)}`, {...meta, step, title_fa: `${meta.title_fa} · انتخاب بازهٔ گزارش مالی`, description_en: 'Financial range form with Jalali dates 1405/09/01–1405/09/14'});
        const n = await count(page); await page.evaluate(() => document.querySelector('.ha-feed .ha-draft').requestSubmit());
        await answered(page); await frame(page);
        await chatShot(page, `${base}_${pad(step++)}`, {...meta, step, title_fa: `${meta.title_fa} · گزارش مالی بازه`, description_en: item[3]});
        for (let k = 0; k < 2; k++) { const more = await page.evaluate(() => { const f = document.querySelector('.ha-feed'); return f.scrollHeight - f.scrollTop - f.clientHeight; }); if (more < 120) break; await page.evaluate(() => { const f = document.querySelector('.ha-feed'); f.scrollTop += f.clientHeight * .8; }); await chatShot(page, `${base}_${pad(step++)}`, {...meta, step, title_fa: `${meta.title_fa} · گزارش مالی بازه · ادامه`, description_en: 'Financial report cards, feed scrolled down'}); }
      } else if (kind === 'feedback') {
        await ask(page, 'انتقاد یا پیشنهاد دارم');
        await chatShot(page, `${base}_${pad(step++)}`, {...meta, step, title_fa: `${meta.title_fa} · «انتقاد یا پیشنهاد دارم»`, description_en: 'Student feedback intent with compose action'});
        await page.evaluate(() => [...document.querySelectorAll('.ha-feed .ha-action')].pop().click());
        await page.waitForSelector('.ha-feed .ha-draft [name=subject]');
        await page.selectOption('.ha-feed .ha-draft [name=kind]', 'suggestion'); await page.fill('.ha-feed .ha-draft [name=subject]', 'اتاق تمرین پیش از کلاس'); await page.fill('.ha-feed .ha-draft [name=message]', 'اگر نیم ساعت پیش از کلاس پیانو یک اتاق تمرین آزاد باشد، آماده‌تر سر کلاس می‌آیم.');
        await frame(page, false);
        await chatShot(page, `${base}_${pad(step++)}`, {...meta, step, title_fa: `${meta.title_fa} · پیش‌نویس پیام برای مدیریت`, description_en: 'Feedback draft form filled (two-step: preview then confirm)'});
        await page.evaluate(() => document.querySelector('.ha-feed .ha-draft').requestSubmit()); await page.waitForSelector('.ha-feed .ha-preview'); await frame(page, false);
        await chatShot(page, `${base}_${pad(step++)}`, {...meta, step, title_fa: `${meta.title_fa} · پیش‌نمایش پیش از ثبت`, description_en: 'Explicit preview before saving; preview fields as built by db/hezarava_assistant.sql'});
        await page.evaluate(() => [...document.querySelectorAll('.ha-feed .ha-preview button')].find(b => b.textContent.includes('تأیید')).click());
        await page.waitForFunction(() => /با موفقیت/.test(document.querySelector('.ha-feed').textContent)); await frame(page, false);
        await chatShot(page, `${base}_${pad(step++)}`, {...meta, step, title_fa: `${meta.title_fa} · ثبت شد`, description_en: 'Confirmation receipt after explicit confirm (demo backend; nothing is stored)'});
      }
    }
  } finally { await ctx.close(); }
}

// ---------------------------------------------------------------- 3D world
export async function worldFlow(device, theme, flat = false) {
  const ctx = await newContext({device, theme, supabase: supabaseMock('visitor'), storage: flat ? {} : {'world:view': 'cinema'}, freezeMotion: false});
  const page = await newPage(ctx);
  try {
    const base = `world_${flat ? 'flat_' : ''}${D(device)}_${theme}`, meta = {page: 'world.html' + (flat ? '?gl=off' : ''), title_fa: 'جهانِ هزارآوا'};
    await page.goto(ctx._meta.origin + '/world.html' + (flat ? '?gl=off' : ''), {waitUntil: 'load'});
    await page.waitForTimeout(4500);
    const info = await page.evaluate(() => ({cinema: document.querySelector('#main').classList.contains('wd--cinema'), rt: !!window.__world?.rt, msg: document.querySelector('#wd-msg')?.textContent, chapters: document.querySelectorAll('.wd-ch').length}));
    console.log('world', device, theme, flat ? 'flat' : '3d', JSON.stringify(info));
    const n = info.chapters || 6;
    for (let i = 0; i < n; i++) {
      if (info.rt) await page.evaluate(i => window.__world.rt?.goTo(i, true), i); else await page.evaluate(i => document.querySelectorAll('.wd-ch')[i].scrollIntoView({block: 'start'}), i);
      await page.waitForTimeout(info.rt ? 3200 : 600);
      const still = await page.evaluate(() => !!window.__world?.rt);
      const t = await page.evaluate(i => document.querySelectorAll('.wd-card h2, .wd-ch h2')[i]?.innerText || '', i);
      await shot(page, `${base}_ch${i + 1}`, {...meta, step: i + 1, title_fa: `جهانِ هزارآوا · فصل ${i + 1}: ${t}`, description_en: `World scroll story chapter ${i + 1} — ${info.rt && still ? (flat ? 'flat canvas drawing (?gl=off)' : 'live 3D (three.js via SwiftShader)') : 'static chapter view'}`, settle: 100, notes: info.rt && !still ? 'runtime fell back to simple view' : ''}, {rects: [['caption_card', 'all:.wd-card'], ['canvas', '#wd-canvas'], ['chapter_dots', '.wd-dots'], ['bar', '.wd-bar'], ['label', 'all:.wd-label']]});
      if (info.rt && i < n - 1) { // an in-between frame while travelling to the next chapter
        const y = await page.evaluate(() => scrollY); await page.evaluate(i => window.__world.rt?.goTo(i + 1, true), i); const y2 = await page.evaluate(() => scrollY);
        if (y2 > y) { await page.evaluate(y => scrollTo(0, y), (y + y2) / 2); await page.waitForTimeout(2600); await shot(page, `${base}_ch${i + 1}b`, {...meta, step: i + 1.5, title_fa: `جهانِ هزارآوا · میان فصل ${i + 1} و ${i + 2}`, description_en: 'World: camera in flight between two chapters', settle: 100}, {rects: [['caption_card', 'all:.wd-card'], ['canvas', '#wd-canvas']]}); }
      }
    }
  } finally { await ctx.close(); }
}

// ---------------------------------------------------------------- registration (guest, portal.html#register)
export async function registrationFlow(device) {
  const ctx = await newContext({device, theme: null, supabase: supabaseMock('visitor')});
  const page = await newPage(ctx);
  try {
    const base = `register_${D(device)}`, meta = {role: 'public', theme: 'portal', page: 'portal.html#register', title_fa: 'ثبت‌نام آنلاین'};
    const R = [['modal', '#modal'], ['steps', '.enroll-steps'], ['step_chip', 'all:.enroll-steps b'], ['course_box', 'all:#registration-course-list fieldset'], ['select', 'all:#modal select'], ['input', 'all:#modal input:not([type=hidden])'], ['summary', '#registration-class-summary'], ['next', '.enroll-next'], ['submit', '#form button[type=submit]'], ['error', '#error']];
    await open(page, '/portal.html', {wait: 800});
    await shot(page, `portal_guest_login_${D(device)}`, {...meta, page: 'portal.html', step: 0, title_fa: 'صفحهٔ ورود پرتال', description_en: 'Portal sign-in landing (guest)'}, {rects: [['card', '#content .card'], ['login_button', '#content button.primary'], ['notice', '#notice']]});
    await page.evaluate(() => { location.hash = '#register'; });
    await page.waitForSelector('#modal[open] .enroll-flow', {timeout: 15000}); await settle(page, 500);
    let step = 1;
    await shot(page, `${base}_${pad(step++)}`, {...meta, step: 1, title_fa: 'ثبت‌نام · گام ۱: انتخاب کلاس (حالت اولیه)', description_en: 'Registration step 1 as it opens: teacher, subject, day and free-time picker with the form defaults'}, {rects: R});
    // choose teacher → subject → weekday → time through the real selects
    const names = await page.evaluate(() => [...document.querySelectorAll('#registration-course-list fieldset:first-of-type select')].map(s => s.name));
    console.log('registration selects:', names.join(','), '| inputs:', (await page.evaluate(() => [...document.querySelectorAll('.enroll-personal-step input, .enroll-personal-step select, .enroll-personal-step textarea')].map(i => i.name + ':' + i.type))).join(','));
    for (const name of names) {
      await page.evaluate(name => { const s = document.querySelector(`#registration-course-list fieldset select[name="${name}"]`); const opts = [...s.options].filter(o => o.value !== '' && !o.disabled); let o = opts[0];
        if (name === 'teacher_id') o = opts.find(o => /فروغی|فروقی/.test(o.textContent)) || o; if (name === 'subject') o = opts.find(o => o.textContent.includes('پیانو')) || o; if (name === 'class_time') o = opts.find(o => o.value.startsWith('19')) || opts[Math.min(3, opts.length - 1)];
        if (o) { s.value = o.value; s.dispatchEvent(new Event('change', {bubbles: true})); s.dispatchEvent(new Event('input', {bubbles: true})); } }, name);
      await page.waitForTimeout(500);
    }
    await shot(page, `${base}_${pad(step++)}`, {...meta, step: 2, title_fa: 'ثبت‌نام · گام ۱: کلاس، استاد، روز و ساعت انتخاب شد', description_en: 'Registration step 1 filled: teacher, subject, weekday and a free time slot (busy slots come from the mocked public endpoint)'}, {rects: R});
    const scrolled = await page.evaluate(() => { const els = [document.querySelector('#modal'), ...document.querySelectorAll('#modal *')]; const el = els.find(e => e.scrollHeight > e.clientHeight + 60 && /auto|scroll/.test(getComputedStyle(e).overflowY)); if (!el) return false; el.scrollTop = el.scrollHeight; return true; });
    if (scrolled) await shot(page, `${base}_02b`, {...meta, step: 2.5, title_fa: 'ثبت‌نام · گام ۱: جدول ساعت‌های آزاد و خلاصهٔ کلاس', description_en: 'Registration step 1 scrolled down: free/busy time-slot grid, class summary and continue button'}, {rects: [...R, ['slot', 'all:#modal .slot, #modal [data-time], #modal .time-slot']]});
    await page.click('.enroll-next'); await settle(page, 400);
    await shot(page, `${base}_${pad(step++)}`, {...meta, step: 3, title_fa: 'ثبت‌نام · گام ۲: مشخصات هنرجو (خالی)', description_en: 'Registration step 2: learner details form (empty)'}, {rects: R});
    const demo = {first_name: 'دریا', last_name: 'محمدی', father_name: 'سعید', national_id: '0000000119', mobile: '09120000101', email: 'darya@example.com', birth_date: '۱۳۸۴/۰۳/۱۱', home_phone: '03100000000', address: 'نشانی نمونه، خیابان موسیقی، کوچه ۱', password: 'demo-pass-1405', password2: 'demo-pass-1405', password_confirm: 'demo-pass-1405'};
    await page.evaluate(demo => { for (const el of document.querySelectorAll('.enroll-personal-step input, .enroll-personal-step textarea')) { if (el.type === 'hidden' || el.type === 'file') continue; if (el.type === 'checkbox') { el.checked = true; el.dispatchEvent(new Event('change', {bubbles: true})); continue; } const v = demo[el.name] ?? (el.type === 'password' ? demo.password : el.type === 'email' ? demo.email : el.type === 'tel' ? demo.mobile : ''); if (v) { el.value = v; el.dispatchEvent(new Event('input', {bubbles: true})); el.dispatchEvent(new Event('change', {bubbles: true})); } } }, demo);
    await page.evaluate(() => { const sel = [...document.querySelectorAll('.enroll-personal-step select')].filter(x => !x.name); for (const x of sel) { const o = [...x.options].filter(o => o.value !== ''); const pick = o.find(o => o.value === '1384') || o[Math.min(10, o.length - 1)]; if (pick) { x.value = pick.value; x.dispatchEvent(new Event('change', {bubbles: true})); } } });
    await shot(page, `${base}_${pad(step++)}`, {...meta, step: 4, title_fa: 'ثبت‌نام · گام ۲: مشخصات نمونه واردشده', description_en: 'Registration step 2 filled with fictional data (not submitted)'}, {rects: R});
    const sc = await page.evaluate(() => { const els = [document.querySelector('#modal'), ...document.querySelectorAll('#modal *')]; const el = els.find(e => e.scrollHeight > e.clientHeight + 60 && /auto|scroll/.test(getComputedStyle(e).overflowY)); if (!el) return 0; el.scrollTop = el.scrollHeight; return 1; });
    if (sc) await shot(page, `${base}_${pad(step++)}`, {...meta, step: 5, title_fa: 'ثبت‌نام · گام ۲: پایین فرم و دکمهٔ ارسال', description_en: 'Registration step 2, scrolled to the bottom with the submit button (not submitted)'}, {rects: R});
  } finally { await ctx.close(); }
}

export async function runFlows(only = []) {
  const want = k => !only.length || only.some(o => k.startsWith(o));
  const tasks = [];
  if (want('guide')) tasks.push(() => guideFlow('desktop'), () => guideFlow('mobile'));
  for (const role of ['student', 'teacher', 'secretary', 'admin', 'visitor']) if (want('chat') || want('chat_' + role)) { tasks.push(() => chatFlow(role, 'desktop')); if (['student', 'teacher', 'visitor'].includes(role)) tasks.push(() => chatFlow(role, 'mobile')); }
  if (want('register')) tasks.push(() => registrationFlow('desktop'), () => registrationFlow('mobile'));
  await pool(tasks, 2);
  if (want('world')) await pool([() => worldFlow('desktop', 'dark'), () => worldFlow('mobile', 'dark'), () => worldFlow('desktop', 'light'), () => worldFlow('desktop', 'dark', true)], 1);
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  await runFlows(process.argv.slice(2));
  await Promise.race([shutdown(), new Promise(r => setTimeout(r, 4000))]);
  process.exit(0);
}
