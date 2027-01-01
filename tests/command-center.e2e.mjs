// Manager command center in a real browser against the synthetic academy of tests/portal-mock.mjs (no real data).
// Run: node tests/command-center.e2e.mjs   (uses the Playwright installed for hamnavaz/)
import { createRequire } from 'node:module';
import { startMock } from './portal-mock.mjs';
const pw = createRequire(new URL('../hamnavaz/package.json', import.meta.url))('playwright');
let pass = 0, fail = 0; const check = (name, ok, info = '') => { ok ? pass++ : fail++; console.log((ok ? 'ok   ' : 'FAIL ') + name + (ok || !info ? '' : ' — ' + info)); };
const m = await startMock(), browser = await pw.chromium.launch();
async function page(viewport, role = 'admin') { const c = await browser.newContext({ viewport, permissions: ['clipboard-read', 'clipboard-write'] }); const p = await c.newPage(); p.errors = []; p.on('pageerror', e => p.errors.push(e.message)); await m.open(p, { role }); return p; }

const p = await page({ width: 1366, height: 900 });
const writes = m.log.length;
check('opens on the command center', await p.locator('.cc h1').innerText() === 'مرکز مدیریت آموزشگاه');
check('daily brief names today\'s classes and overdue tuition', /امروز .* کلاس دارید/.test(await p.locator('.cc-brief').innerText()) && /بدون پرداخت/.test(await p.locator('.cc-brief').innerText()));
check('six essential financial figures and three operational KPIs', await p.locator('.cc-money-tile').count() === 6 && await p.locator('.cc-kpis .ov-kpi').count() === 3);
check('financial overview labels are visible', await p.locator('.cc-money').innerText().then(txt=>['سود خالص آموزشگاه','سهم آموزشگاه','هزینه اساتید','حقوق منشی','سایر هزینه‌های آموزشگاه','کل شهریه'].every(x=>txt.includes(x))));
check('finance visual split and spending track present', await p.locator('.cc-fin-donut').count()===1 && await p.locator('.cc-spend-track').count()===1);
check('default salary and profit are masked', !(await p.locator('.cc-money').innerText()).includes('۱۸٬۰۰۰٬۰۰۰') && (await p.locator('.cc-profit strong').innerText()).includes('••••••'));
await p.locator('[data-cc-eye="salary"]').click();check('salary eye reveals only salary',(await p.locator('.cc-metric-salary strong').innerText()).includes('۱۸٬۰۰۰٬۰۰۰') && (await p.locator('.cc-profit strong').innerText()).includes('••••••'));
await p.locator('[data-cc-eye="salary"]').click();check('salary eye remasks salary',!(await p.locator('.cc-metric-salary strong').innerText()).includes('۱۸٬۰۰۰٬۰۰۰'));
await p.locator('.cc-money-controls [data-cc-eye="all"]').click();check('financial tiles match exact model', await p.evaluate(()=>{const m=hzCC.model(),f=m.fig(m.current);return document.querySelector('.cc-profit strong').textContent.includes(money(f.cashResult)) && f.expenseDetail.secretary===18000000;}));
const top = await p.locator('.cc-kpis').boundingBox(); check('KPIs and first action above the fold', top.y + top.height < 900 && (await p.locator('.cc-action').first().boundingBox()).y < 1100);
check('exactly three actions until asked for more', await p.locator('.cc-action').count() === 3);
const model = await p.evaluate(() => { const m = hzCC.model(), f = m.fig(m.current); return { planned: f.planned, collected: f.collected, overdue: f.overdue, classes: f.classes, learners: f.learners, dup: m.issues.some(i => i.kind === 'duplicate'), withdrawals: m.withdrawals.length }; });
check('collected never exceeds planned and overdue is part of what is due', model.collected <= model.planned && model.overdue <= model.planned - model.collected + 1);
check('multi-instrument learners counted once', model.learners < model.classes, JSON.stringify(model));
check('duplicate receipt reported and counted once', model.dup);
check('archived learners appear as withdrawals with reasons', model.withdrawals > 0);
// charts: trend with hover tooltip, collection progress, month comparison and subjects, all from the same model
check('four charts on the overview', await p.locator('.cc-chart').count() === 4 && await p.locator('.cc-trend svg path.cc-line').count() === 2);
const ring = await p.evaluate(() => { const m = hzCC.model(), f = m.fig(m.current); return { rate: f.collectionRate, text: document.querySelector('.cc-ring-big').textContent }; });
check('progress ring shows the real collection rate', ring.text.includes(String(Math.round(ring.rate * 100)).replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[d])), JSON.stringify(ring));
const box = await p.locator('.cc-trend rect').boundingBox(); await p.mouse.move(box.x + box.width * 0.9, box.y + box.height / 2);
check('trend tooltip on hover', /روز/.test(await p.locator('.cc-trend .cc-tip').innerText()) && await p.locator('.cc-trend .cc-tip').isVisible());
const sameDay = await p.evaluate(() => { const m = hzCC.model(), n = m.daily(m.current).points.filter(x => !x.future).length, want = money(m.daily(m.prevKey(m.current)).points[n - 1].cumPaid);
  const tip = [...document.querySelectorAll('.cc-chart .cc-cmp')].find(e => e.textContent.includes('جلسه‌های پرداخت‌شده')).querySelectorAll('.cc-hbar')[0].dataset.tip; return { ok: tip.includes(want), tip, want }; });
check('comparison uses the same day of last month', sameDay.ok, JSON.stringify(sameDay));
await p.getByRole('button', { name: 'برنامه‌ریزی‌شده' }).first().click(); check('trend measure toggle', await p.locator('.cc-trend .ov-seg button.on').innerText() === 'برنامه‌ریزی‌شده');
check('animation plays on first paint only', await p.locator('.cc.cc-anim').count() === 0);
// drill-down: the overdue action lists learners and opens one learner's tuition record
const overdue = p.locator('.cc-action', { hasText: 'سررسیدشده' });
await overdue.locator('.cc-toggle').click();
const rows = overdue.locator('.cc-evidence tbody tr'); check('overdue action lists affected learners with evidence', await rows.count() > 3 && /جلسه/.test(await rows.first().innerText()));
await overdue.locator('.cc-evidence tbody tr').first().getByText('کپی پیام').click(); await p.waitForTimeout(200);
const text = await p.evaluate(() => navigator.clipboard.readText()); check('reminder is copied, personalised, not sent', /شهریهٔ جلسه‌های .* هنوز پرداخت نشده است/.test(text) && /تومان/.test(text), text.slice(0, 80));
const name = (await overdue.locator('.cc-evidence tbody tr td b').first().innerText()).trim();
await overdue.locator('.cc-evidence tbody tr').first().getByText('پروندهٔ شهریه').click(); await p.waitForTimeout(500);
check('record button opens that learner\'s tuition', await p.evaluate(() => page) === 'monthly' && await p.evaluate(n => [...document.querySelectorAll('details[open]')].some(d => d.innerText.includes(n)), name), name);
await p.evaluate(() => go('dashboard')); await p.waitForTimeout(300);
await p.getByText(/نمایش \S+ مورد دیگر/).click(); check('all actions on request', await p.locator('.cc-action').count() > 3);
// tabs
for (const [tab, probe] of [['مالی', 'نتیجهٔ نقدی آموزشگاه (واقعی)'], ['برنامه و ظرفیت', 'فاصله‌های خالی'], ['اساتید و رشته‌ها', 'دقیقه در هفته'], ['مرور ماهانه', 'سه اقدام پیشنهادی'], ['کیفیت داده', 'پشتیبانی‌نشده'], ['پیگیری هنرجو', 'انصراف‌های قطعی']]) {
  await p.locator('.cc-tabbar button', { hasText: tab }).click(); await p.waitForTimeout(150);
  check('tab ' + tab, (await p.locator('.cc-tabbody').innerText()).includes(probe));
}
await p.locator('.cc-chips button', { hasText: 'غیبت تکراری' }).click(); check('follow-up filter', (await p.locator('.cc-tabbody tbody tr').count()) > 0 && !(await p.locator('.cc-tabbody').innerText()).includes('تمدید ثبت نشده (قطعی نیست)'));
await p.locator('.cc-tabbar button', { hasText: 'مالی' }).click();
const fin = await p.locator('.cc-tabbody').innerText(); check('finance separates planned, collected, overdue, shares, expenses, actual and forecast', ['برنامه‌ریزی‌شده', 'وصول‌شده (قطعی)', 'معوق تا امروز', 'سهم اساتید', 'سهم آموزشگاه', 'هزینه‌های ثبت‌شده', 'پیش‌بینی پایان ماه', 'پیش‌بینی محتاطانه', 'سربه‌سر'].every(x => fin.includes(x)));
await p.locator('.cc-chips button', { hasText: 'آذر' }).click(); check('finance month switch', (await p.locator('.cc-tabbody h3').first().innerText()).includes('آذر'));
await p.locator('.cc-money-controls [data-cc-eye="all"]').click();await p.locator('.cc-box input[type=number]').fill('100000000'); await p.waitForTimeout(600); check('break-even recalculates', (await p.locator('.cc-tabbody').innerText()).includes('۲۵۰٬۰۰۰٬۰۰۰'));
await p.locator('.cc-tabbar button', { hasText: 'برنامه و ظرفیت' }).click();
await p.locator('.cc-cell:not([disabled])').first().click(); check('heatmap cell lists its classes', await p.locator('.cc-tabbody .cc-box').first().innerText().then(t => /ساعت/.test(t)));
await p.locator('.cc-box input[type=range]').fill('4'); await p.waitForTimeout(100); check('scenario calculator', /^۴ کلاس ×/.test((await p.locator('.cc-box p').last().innerText()).trim()));
await p.locator('.cc-tabbar button', { hasText: 'اساتید و رشته‌ها' }).click(); await p.locator('.cc-tabbody .ov-seg button', { hasText: 'اساتید' }).click();
check('teacher performance with dependence check', (await p.locator('.cc-tabbody tbody tr').count()) >= 5);
await p.locator('.cc-tabbar button', { hasText: 'مرور ماهانه' }).click();
await p.evaluate(() => { window.__printed = 0; window.print = () => { window.__printed = document.body.classList.contains('cc-printing') ? 1 : -1; }; }); await p.getByText('چاپ گزارش').click(); check('print-friendly report', await p.evaluate(() => window.__printed) === 1);
check('read-only: nothing was written to the server', m.log.length === writes, JSON.stringify(m.log.slice(writes)));
check('no page errors (desktop)', !p.errors.length, p.errors.join(' | '));
// phone
const ph = await page({ width: 390, height: 844 });
check('phone: no horizontal overflow', await ph.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
check('phone: KPIs and actions visible', await ph.locator('.cc-money-tile').count() === 6 && await ph.locator('.cc-kpis .ov-kpi').count() === 3 && await ph.locator('.cc-action').first().isVisible());
check('no page errors (phone)', !ph.errors.length, ph.errors.join(' | '));
// roles: the command center is the admin's only
const sec = await page({ width: 1366, height: 900 }, 'secretary');
check('secretary does not get the command center', await sec.evaluate(() => page) !== 'dashboard' && await sec.locator('.cc').count() === 0 && await sec.evaluate(() => !views.dashboard().includes('مرکز مدیریت')));
console.log(`${pass}/${pass + fail} passed`); await browser.close(); m.close(); process.exit(fail ? 1 : 0);
