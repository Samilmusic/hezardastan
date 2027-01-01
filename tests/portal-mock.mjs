// A local stand-in for the portal: serves dist/ and answers the Supabase REST/auth calls with a
// made-up academy at the real academy's scale (132 active students, 13 teachers, monthly tuition).
// No real names or data. Used for screenshots and UI tests.
//   import { startMock } from './portal-mock.mjs'; const m = await startMock(); await m.open(page, 'admin')
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { join, extname, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

export const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'dist');
export const API = 'https://azastzjxnzjaloxmnbfd.supabase.co';
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.jpg': 'image/jpeg' };

// deterministic pseudo-random
let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const pick = a => a[Math.floor(rnd() * a.length)];
const id = (p, n) => `${p}-0000-4000-8000-${String(n).padStart(12, '0')}`;
const FIRST = ['سارا', 'نیما', 'آوا', 'رها', 'کیان', 'مهسا', 'آرین', 'یاسمن', 'پارسا', 'نگار', 'امید', 'ترانه', 'سینا', 'هستی', 'آرمان', 'باران', 'محمد', 'زهرا', 'علی', 'فاطمه'];
const LAST = ['نمونه', 'آزمون', 'روشن', 'پاکزاد', 'مهرآیین', 'نوایی', 'سپهری', 'کیانی', 'افشار', 'رحیمی', 'صدری', 'مقدم'];
const SUBJECTS = ['ویولن', 'گیتار', 'پیانو', 'سه‌تار', 'تار', 'سنتور', 'دف', 'کمانچه', 'آواز', 'تنبک', 'ارگ', 'نی', 'موسیقی کودک'];
const TEACHERS = ['اکبری', 'کرمی', 'هوشیانی', 'حاجیان', 'فروغی', 'رضوانی', 'صالحی', 'امینی', 'شریفی', 'نوری', 'کاظمی', 'محمدی', 'جعفری'];
export const ADMIN = { id: '0b0b0b0b-0000-4000-8000-000000000001', email: 'office@example.com' };

export function makeData(today = '2026-12-31') {
  seed = 7;
  const teachers = TEACHERS.map((name, i) => ({ id: id('7a7a7a7a', i + 1), name, subjects: [SUBJECTS[i], SUBJECTS[(i + 3) % 13]] }));
  const students = [];
  for (let i = 0; i < 146; i++) {
    const t = teachers[[0,0,0,0,1,1,1,2,2,3,3,4,5,6,7,8,9,10,11,12][i % 20]];
    students.push({ id: id('5e5e5e5e', i + 1), user_id: null, first_name: pick(FIRST), last_name: pick(LAST), father_name: pick(FIRST), national_id: String(1000000000 + i), mobile: '0912000' + String(i).padStart(4, '0'), birth_date: '2012-01-01', address: '—', teacher_id: t.id, subject: t.subjects[0], weekday: i % 6, class_time: `${String(14 + (i % 7)).padStart(2, '0')}:00:00`, opening_credit: 0, opening_debt: 0, opening_paid: 0, created_at: '2026-11-01T00:00:00Z', archived_at: i >= 132 ? '2026-12-01T00:00:00Z' : null, session_price: 500000 });
  }
  // learners taking two instruments share one profile (every ninth class belongs to the previous learner)
  students.forEach((s, i) => { s.profile_id = id('9f9f9f9f', i % 9 === 1 && i ? i : i + 1); if (i % 9 === 1 && i) { const o = students[i - 1]; Object.assign(s, { first_name: o.first_name, last_name: o.last_name, national_id: o.national_id }); } });
  const academy_months = [{ key: '1405/09', starts_on: '2026-11-22', ends_on: '2026-12-21' }, { key: '1405/10', starts_on: '2026-12-22', ends_on: '2027-01-20' }, { key: '1405/11', starts_on: '2027-01-21', ends_on: '2027-02-19' }];
  const sessions = [], monthly_tuition = [], session_instructors = [];
  let n = 0;
  for (const s of students) {
    for (const m of academy_months) {
      if (m.key === '1405/11') continue;
      if (s.archived_at && m.key !== '1405/09') continue;      // archived in Dey: their Azar history stays
      if (m.key === '1405/10' && rnd() < .14) continue;
      const dates = [];
      for (let d = new Date(m.starts_on + 'T12:00:00Z'); d <= new Date(m.ends_on + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + 1)) if (d.getUTCDay() === s.weekday) dates.push(d.toISOString().slice(0, 10));
      const paid = dates.map(() => m.key === '1405/09' ? true : rnd() < .72);
      monthly_tuition.push({ id: id('3a3a3a3a', ++n), student_id: s.id, month_key: m.key, dates, paid, published: true, note: '', discount_percent: n % 8 === 3 ? 10 : 0, session_price: [500000, 500000, 600000][n % 3], notex_credit: 0, credit_session_count: 0 });
      dates.forEach((day, j) => {
        if (day > today || !paid[j]) return;
        if (day >= '2026-12-20' && day < today && rnd() < .05) return;   // attendance never recorded
        const sid = id('c0c0c0c0', ++n);
        sessions.push({ id: sid, student_id: s.id, starts_at: `${day}T${s.class_time.slice(0, 5)}:00+03:30`, status: day === today ? 'scheduled' : rnd() < .9 ? 'completed' : 'absent', teacher_share: 300000, makeup_for: null });
        session_instructors.push({ session_id: sid, teacher_id: s.teacher_id });
      });
    }
  }
  // a teacher cancellation without a makeup, a pending absence request, receipts (approved, duplicate, partial, pending)
  const cancelled = sessions.find(c => c.starts_at.startsWith('2026-12-2') && c.status === 'completed'); if (cancelled) cancelled.status = 'teacher_cancelled';
  const absence_requests = [{ id: id('abab0000', 1), session_id: sessions[5].id, student_id: sessions[5].student_id, created_at: '2026-12-29T08:00:00Z', status: 'pending' }];
  const dey = monthly_tuition.filter(t => t.month_key === '1405/10');
  const monthly_receipts = [
    { id: id('ec0ec0ec', 1), tuition_id: dey[0].id, slots: [1, 2], amount: 2 * dey[0].session_price, status: 'approved', created_at: '2026-12-23T09:00:00Z' },
    { id: id('ec0ec0ec', 2), tuition_id: dey[0].id, slots: [2], amount: dey[0].session_price, status: 'approved', created_at: '2026-12-24T09:00:00Z' },
    { id: id('ec0ec0ec', 3), tuition_id: dey[1].id, slots: [1], amount: 300000, status: 'approved', created_at: '2026-12-23T09:00:00Z' },
    { id: id('ec0ec0ec', 4), tuition_id: dey[2].id, slots: [3, 4], amount: 2 * dey[2].session_price, status: 'pending', created_at: '2026-12-30T09:00:00Z' }];
  dey[0].paid[0] = dey[0].paid[1] = true; dey[1].paid[0] = true;
  const academy_activity = students.filter(s => s.archived_at).map((s, i) => ({ id: i + 1, action: 'archive_student', entity_id: s.id, created_at: '2026-12-' + String(10 + i).padStart(2, '0') + 'T10:00:00Z', details: { student_name: s.first_name + ' ' + s.last_name, class_count: 1, reason: ['جابجایی محل زندگی', 'هزینهٔ شهریه', 'تداخل با مدرسه', 'تغییر ساز'][i % 4] } }));
  const expenses = [['اجاره', 'اجاره دی', 45000000, '2026-12-22'], ['برق', 'قبض برق', 2100000, '2026-12-24'], ['آب', 'قبض آب', 650000, '2026-12-24'], ['خرید متفرقه', 'سیم و پوست ساز', 3800000, '2026-12-26'], ['حقوق منشی', 'منشی دی', 18000000, '2026-12-28']].map(([category, description, amount, expense_date], i) => ({ id: id('e0e0e0e0', i + 1), category, description, amount, expense_date }));
  const enrollment_requests = Array.from({ length: 6 }, (_, i) => ({ id: id('ab0ab0ab', i + 1), user_id: null, national_id: String(2000000000 + i), status: i < 4 ? 'pending' : 'approved', created_at: `2026-12-${20 + i}T10:00:00Z`, details: { first_name: pick(FIRST), last_name: pick(LAST), subject: pick(SUBJECTS), classes: [{ subject: pick(SUBJECTS), teacher_id: pick(teachers).id }] } }));
  return { academy_staff: [{ user_id: ADMIN.id, role: 'admin', teacher_id: null }], teachers, students, sessions, session_instructors, monthly_tuition, academy_months, expenses, enrollment_requests, payments: [], notices: [], absence_requests, monthly_receipts, academy_activity, payroll: [], class_payment_instructors: [], tuition_bank_account: [{ id: true, holder: 'آموزشگاه آوای هزاردستان', card: '6037000000000000', iban: 'IR000000000000000000000000', bank: 'ملی', updated_at: '2026-12-01T00:00:00Z' }] };
}

export const session = () => ({ access_token: 'mock-access', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: 'mock-refresh', user: { ...ADMIN, aud: 'authenticated', role: 'authenticated' } });
function match(row, q) { for (const [k, v] of q) { if (['select', 'order', 'on_conflict', 'limit', 'offset'].includes(k)) continue; const m = /^eq\.(.*)$/.exec(v); if (m && String(row[k]) !== m[1]) return false; const isn = /^is\.null$/.exec(v); if (isn && row[k] != null) return false; } return true; }

export async function startMock({ data = makeData() } = {}) {
  const site = createServer(async (req, res) => {
    try {
      let p = decodeURIComponent(new URL(req.url, 'http://x').pathname); if (p === '/portal') p = '/portal.html'; if (p.endsWith('/')) p += 'index.html';
      const f = join(root, p); if (!f.startsWith(root) || (await stat(f)).isDirectory()) throw 0;
      res.writeHead(200, { 'Content-Type': types[extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-cache' }); res.end(await readFile(f));
    } catch { res.writeHead(404); res.end(''); }
  });
  await new Promise(r => site.listen(0, '127.0.0.1', r));
  const mock = { data, internet: true, log: [], origin: `http://127.0.0.1:${site.address().port}`, close: () => site.close() };
  mock.route = async route => {
    const r = route.request(), url = new URL(r.url()), method = r.method(), path = url.pathname;
    if (!mock.internet) return route.abort('internetdisconnected');
    const body = r.postData() ? JSON.parse(r.postData()) : undefined;
    const json = (status, v) => route.fulfill({ status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(v) });
    if (method === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } });
    if (path === '/auth/v1/health') return json(200, { ok: true });
    if (path === '/auth/v1/user') return json(200, session().user);
    if (path === '/auth/v1/token') return json(200, session());
    if (path === '/auth/v1/logout') return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*' } });
    if (path.startsWith('/rest/v1/rpc/')) return json(200, path.endsWith('_dashboard') ? {} : null);
    const table = path.slice('/rest/v1/'.length), q = [...url.searchParams];
    if (method !== 'GET') mock.log.push({ method, table, query: url.search, body });
    if (!data[table]) return json(200, []);
    if (method === 'GET') return json(200, data[table].filter(row => match(row, q)));
    if (method === 'POST') { const rows = (Array.isArray(body) ? body : [body]).map(b => ({ id: crypto.randomUUID(), ...b })); data[table].push(...rows); return json(201, rows); }
    if (method === 'PATCH') { const rows = data[table].filter(row => match(row, q)); rows.forEach(row => Object.assign(row, body)); return json(200, rows); }
    return json(405, {});
  };
  // signs in as the made-up admin and waits for the overview
  mock.open = async (page, { path = '/portal.html', clock = '2026-12-31T10:30:00+03:30', role = 'admin' } = {}) => {
    data.academy_staff[0].role = role;
    const context = page.context();
    await context.route(API + '/**', mock.route);
    await context.addInitScript(([key, s, t]) => {
      if (t) { const fixed = new Date(t).getTime(), Real = Date; const off = fixed - Real.now(); globalThis.Date = class extends Real { constructor(...a) { super(...(a.length ? a : [Real.now() + off])); } static now() { return Real.now() + off; } }; }
      if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(s));
    }, ['avaye-hezardastan.session.v1', session(), clock]);
    await page.goto(mock.origin + path);
    await page.waitForFunction(r => typeof role !== 'undefined' && role === r && db.students.length > 100, role, { timeout: 30000 });
    await page.waitForTimeout(800);
  };
  return mock;
}
