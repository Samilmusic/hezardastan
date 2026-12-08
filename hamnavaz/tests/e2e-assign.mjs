// Practice assignments in headless Chromium: a teacher sends the current arrangement, a student
// opens it. The portal call is replaced by window.HamnavazPortal backed by a tiny in-test store;
// the real server rules are covered by tests/function.test.mjs. Browser simulation only.
// node tests/e2e-assign.mjs
import { createRequire } from 'node:module';
import { serve } from '../tools/serve.mjs';
const pw = createRequire(import.meta.url)('playwright');
const results = [];
const check = (name, ok, detail = '') => { results.push({ ok: !!ok }); console.log((ok ? 'PASS ' : 'FAIL ') + name + (detail ? ' — ' + detail : '')); };
const server = await serve(0);
const URL0 = `http://127.0.0.1:${server.address().port}/`;
const browser = await pw.chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });

const T1 = '11111111-1111-4111-8111-111111111111', S1 = 'aaaaaaaa-0000-4000-8000-000000000001';
const store = [];
const backend = role => body => {
  if (body.action === 'assign-ctx') return role === 'teacher'
    ? { mode: 'staff', admin: false, ownTeachers: [{ id: T1, name: 'یک' }], students: [{ id: S1, name: 'سارا الف', subject: 'ویولن', teacher_id: T1, teacher: 'یک' }] }
    : { mode: 'student' };
  if (body.action === 'assign-list') return { items: store.filter(x => !x.archived).map(x => ({ ...x, teacher: 'یک', student: x.student_id ? 'سارا الف' : null })) };
  if (body.action === 'assign-save') { store.unshift({ id: 'x' + store.length, ...body, created_at: new Date().toISOString(), teacher_id: T1 }); return { ok: true }; }
  if (body.action === 'assign-delete') { store.find(x => x.id === body.id).archived = true; return { ok: true }; }
  throw new Error('?');
};
async function open(role, seed) {
  const context = await browser.newContext({ viewport: { width: 393, height: 740 }, isMobile: true, hasTouch: true });
  await context.exposeFunction('__hzBackend', b => backend(role)(b));
  await context.addInitScript(s => {
    if (s) localStorage.setItem('hamnavaz-score-v1', s);
    window.HamnavazPortal = { call: b => window.__hzBackend(b) };
  }, seed);
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('dialog', d => d.accept());
  await page.goto(URL0);
  await page.waitForFunction('window.__hz && window.__hz.loaded', null, { timeout: 90000 });
  return { page, context, errors };
}

{ // teacher
  const seed = JSON.stringify({ v: 3, bpm: 96, pattern: 'flow', blocks: ['Dm', 'Gm', 'A7', 'Dm'].map(chord => ({ chord, bars: 1 })), tab: 'chords',
    practice: { range: false, from: 0, to: 0, ramp: true, startPct: 60, step: 4, every: 2, countIn: true } });
  const { page, context, errors } = await open('teacher', seed);
  await page.waitForSelector('#tasks-open:not([hidden])');
  check('teacher sees the assignments button', true);
  await page.tap('#tasks-open');
  await page.waitForSelector('#task-send:not([hidden])');
  check('send form shows the current chords', (await page.textContent('#task-now')).startsWith('Dm | Gm | A7 | Dm · 96 BPM'), await page.textContent('#task-now'));
  const options = await page.$$eval('#task-to option', os => os.map(o => o.textContent));
  check('recipients: all my students, then each student', options[0].startsWith('همهٔ هنرجوهای من') && options[1] === 'سارا الف — ویولن', options.join(' / '));
  await page.tap('#task-submit');
  check('empty title is refused (browser validation)', store.length === 0 && await page.evaluate(() => !document.getElementById('task-title').validity.valid));
  await page.fill('#task-title', 'تمرین هفته');
  await page.selectOption('#task-to', S1);
  await page.fill('#task-note', 'اول آهسته');
  await page.tap('#task-submit');
  await page.waitForFunction(() => document.querySelectorAll('#task-list .task').length === 1);
  check('sent and listed', store.length === 1 && store[0].student_id === S1 && store[0].title === 'تمرین هفته', JSON.stringify(store[0]?.arrangement?.blocks));
  check('practice settings travel with it', store[0].arrangement.practice?.ramp === true && store[0].arrangement.practice.startPct === 60);
  check('list says who it is for', (await page.textContent('#task-list .task small')).startsWith('برای سارا الف'));
  check('no page errors (teacher)', !errors.length, errors.join(' | '));
  await context.close();
}
{ // student: a different arrangement is open before
  const seed = JSON.stringify({ v: 3, bpm: 74, blocks: [{ chord: 'C', bars: 1 }], tab: 'score' });
  const { page, context, errors } = await open('student', seed);
  await page.waitForSelector('#tasks-open:not([hidden])');
  check('new-assignment badge shows 1', (await page.textContent('#tasks-badge')) === '۱' && await page.isVisible('#tasks-badge'));
  await page.tap('#tasks-open');
  await page.waitForSelector('#task-list .task');
  check('student does not see the send form', await page.isHidden('#task-send'));
  check('assignment shows teacher and note', /از استاد یک/.test(await page.textContent('#task-list .task small')) && (await page.textContent('#task-list .task p')) === 'اول آهسته');
  await page.tap('#task-list .task .open');
  const st = await page.evaluate(() => ({ blocks: window.__hz.state.blocks.map(b => b.chord).join(' '), bpm: window.__hz.state.bpm, pattern: window.__hz.state.pattern, practice: window.__hz.state.practice }));
  check('opening loads chords, tempo and style', st.blocks === 'Dm Gm A7 Dm' && st.bpm === 96 && st.pattern === 'flow', JSON.stringify(st));
  check('opening loads the practice settings', st.practice.ramp && st.practice.countIn && st.practice.startPct === 60);
  check('sheet closed, chords tab and practice panel open', await page.isHidden('#tasks') && await page.isVisible('#grid') && await page.evaluate(() => document.getElementById('practice').open));
  check('badge cleared', await page.isHidden('#tasks-badge'));
  await page.tap('#undo');
  check('undo restores the student\'s own chords', (await page.evaluate(() => window.__hz.state.blocks.map(b => b.chord).join(' '))) === 'C');
  await page.reload();
  await page.waitForFunction('window.__hz && window.__hz.loaded', null, { timeout: 90000 });
  await page.waitForSelector('#tasks-open:not([hidden])');
  check('badge stays cleared after reload', await page.isHidden('#tasks-badge'));
  check('no page errors (student)', !errors.length, errors.join(' | '));
  await context.close();
}
{ // outside the portal there is no assignments button
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto(URL0);
  await page.waitForFunction('window.__hz && window.__hz.loaded', null, { timeout: 90000 });
  check('standalone page: no assignments button', await page.isHidden('#tasks-open'));
  await context.close();
}
await browser.close(); server.close();
const failed = results.filter(r => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
