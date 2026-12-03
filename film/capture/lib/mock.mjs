// Isolated demo backend: answers every request to the Supabase host from fictional demo data. Nothing leaves the machine.
import path from 'node:path';
import fs from 'node:fs';
import {fileURLToPath, pathToFileURL} from 'node:url';
import * as D from './demo-data.mjs';
const here = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(here, '../../..');
const core = await import(pathToFileURL(path.join(REPO, 'supabase/functions/hezarava/core.mjs')).href);
const kb = JSON.parse(fs.readFileSync(path.join(REPO, 'supabase/functions/hezarava/knowledge.json'), 'utf8'));
export const requestLog = [];
const b64 = x => Buffer.from(typeof x === 'string' ? x : JSON.stringify(x)).toString('base64url');
/** localStorage payload that the real bundled Supabase client restores as a signed-in session. */
export function sessionStorageFor(role) {
  const u = D.USERS[role], exp = Math.floor(D.NOW.getTime() / 1000) + 3600 * 24 * 300;
  const access_token = [b64({alg: 'HS256', typ: 'JWT'}), b64({sub: u.id, aud: 'authenticated', role: 'authenticated', email: u.email, exp}), 'demo-signature'].join('.');
  return {'avaye-hezardastan.session.v1': JSON.stringify({access_token, refresh_token: 'demo-refresh', token_type: 'bearer', expires_in: 3600 * 24 * 300, expires_at: exp, user: {id: u.id, email: u.email, aud: 'authenticated', role: 'authenticated'}})};
}
const staffFor = role => role === 'admin' ? [{role: 'admin', teacher_id: D.ADMIN_TEACHER_ID}] : role === 'secretary' ? [{role: 'secretary', teacher_id: null}] : role === 'teacher' ? [{role: 'teacher', teacher_id: D.TEACHER_ID}] : [];
/** Row-level-security equivalent: what each role may read. */
function visible(role, table) {
  const all = D.DB[table] || [];
  if (role === 'admin') return all;
  if (table === 'teachers' || table === 'academy_months') return all;
  if (table === 'tuition_bank_account') return role === 'student' ? all : [];
  if (role === 'secretary') return ['students', 'payments', 'sessions', 'session_instructors', 'notices', 'absence_requests', 'learner_profiles'].includes(table) ? all : [];
  if (role === 'student') {
    const uid = D.USERS.student.id, mine = D.students.filter(s => s.user_id === uid && !s.archived_at), ids = new Set(mine.map(s => s.id));
    if (table === 'students') return mine;
    if (table === 'learner_profiles') return all.filter(p => p.user_id === uid);
    if (['payments', 'sessions', 'absence_requests', 'monthly_tuition', 'lesson_reviews', 'hezarava_records'].includes(table)) return all.filter(r => ids.has(r.student_id) && (table !== 'hezarava_records' || r.actor === uid));
    if (table === 'session_instructors') { const ss = new Set(D.sessions.filter(s => ids.has(s.student_id)).map(s => s.id)); return all.filter(r => ss.has(r.session_id)); }
    if (table === 'notices') return all.filter(n => !n.student_id || ids.has(n.student_id));
    if (['monthly_receipts', 'student_feedback', 'enrollment_requests', 'class_change_requests'].includes(table)) return all.filter(r => r.user_id === uid);
    return [];
  }
  if (role === 'teacher') { if (table === 'hezarava_records') return all.filter(r => r.actor === D.USERS.teacher.id); if (table === 'lesson_reviews') return all.filter(r => r.teacher_id === D.TEACHER_ID); return []; }
  return [];
}
function applyQuery(rows, q) {
  for (const [k, v] of q) {
    if (['select', 'order', 'limit', 'offset'].includes(k)) continue;
    const m = /^(eq|is|in)\.(.*)$/.exec(v); if (!m) continue;
    if (m[1] === 'eq') rows = rows.filter(r => String(r[k]) === m[2]);
    else if (m[1] === 'is' && m[2] === 'null') rows = rows.filter(r => r[k] == null);
    else if (m[1] === 'in') { const set = m[2].replace(/[()"]/g, '').split(','); rows = rows.filter(r => set.includes(String(r[k]))); }
  }
  const order = q.get('order');
  if (order) { const keys = order.split(',').map(o => o.split('.')); rows = [...rows].sort((a, b) => { for (const [f, dir] of keys) { const c = String(a[f] ?? '').localeCompare(String(b[f] ?? '')); if (c) return dir === 'desc' ? -c : c; } return 0; }); }
  const off = Number(q.get('offset') || 0), lim = q.get('limit');
  return rows.slice(off, lim ? off + Number(lim) : undefined);
}
function teacherDashboard(tid) {
  const mine = D.students.filter(s => s.teacher_id === tid);
  return {teachers: D.DB.teachers.filter(t => t.id === tid),
    students: mine.map(s => ({id: s.id, profile_id: s.profile_id, archived_at: s.archived_at, first_name: s.first_name, last_name: s.last_name, subject: s.subject, teacher_id: s.teacher_id, weekday: s.weekday, class_time: s.class_time, duration_minutes: s.duration_minutes, opening_credit: 0, opening_debt: 0})),
    sessions: D.sessions.filter(c => D.session_instructors.some(i => i.session_id === c.id && i.teacher_id === tid)).map(c => { const s = D.students.find(s => s.id === c.student_id); return {...c, teacher_id: tid, student_name: s.first_name + ' ' + s.last_name, subject: s.subject, class_archived_at: s.archived_at}; }),
    payroll: D.payroll.filter(p => p.teacher_id === tid)};
}
function practiceDashboard(role, body) {
  if (role === 'secretary') return {__error: 'ارزیابی آموزشی در دسترسی منشی نیست'};
  const tid = role === 'teacher' ? D.TEACHER_ID : role === 'admin' ? D.ADMIN_TEACHER_ID : null;
  const cls = D.students.filter(s => !s.archived_at && (role === 'admin' || (role === 'teacher' && s.teacher_id === tid) || (role === 'student' && s.user_id === D.USERS.student.id)))
    .sort((a, b) => (a.last_name + a.first_name + a.subject).localeCompare(b.last_name + b.first_name + b.subject, 'fa'));
  const classes = cls.map(s => { const rs = D.lesson_reviews.filter(r => r.student_id === s.id).sort((a, b) => b.lesson_date.localeCompare(a.lesson_date)); const r = rs[0];
    return {id: s.id, first_name: s.first_name, last_name: s.last_name, subject: s.subject, teacher_id: s.teacher_id, teacher_name: D.DB.teachers.find(t => t.id === s.teacher_id).name, weekday: s.weekday, class_time: s.class_time,
      latest_review: r ? {id: r.id, score: r.score, lesson_date: r.lesson_date, practice: r.practice, due_date: r.due_date} : null,
      unreviewed_sessions: D.sessions.filter(c => c.student_id === s.id && c.status === 'completed' && !D.lesson_reviews.some(r => r.session_id === c.id)).length, overdue_practice: rs.filter(r => r.due_date < '2026-12-05').length ? 1 : 0, pending_feedback: 0}; });
  const sid = body.student_id || classes[0]?.id;
  const reviews = D.lesson_reviews.filter(r => r.student_id === sid).sort((a, b) => b.lesson_date.localeCompare(a.lesson_date));
  const sess = D.sessions.filter(c => c.student_id === sid);
  return {classes, selected: sid, role: role === 'student' ? 'student' : role, teacher_id: tid, reviews, audio: [], annotations: [], comparison: [], sessions: sess, scores: [...reviews].reverse().map(r => ({id: r.id, score: r.score, lesson_date: r.lesson_date})), total_reviews: reviews.length};
}
function notexDashboard(role) {
  if (!['admin', 'student'].includes(role)) return {__error: 'این بخش برای هنرجو و مدیر است'};
  const m = role === 'admin', uid = D.USERS.student.id, N = D.notex;
  const cls = D.students.filter(s => !s.archived_at && (m || s.user_id === uid));
  const profiles = D.learner_profiles.filter(p => !p.archived_at && (m || p.user_id === uid));
  const pset = new Set(profiles.map(p => p.id)), cset = new Set(cls.map(c => c.id));
  return {totals: m ? {available: N.ledger.reduce((a, l) => a + l.delta, 0), reserved: N.requests.filter(r => r.status === 'pending' && ['cafe', 'studio', 'tuition'].includes(r.kind)).reduce((a, r) => a + r.points, 0), awaiting_award: N.requests.filter(r => r.status === 'pending' && ['grade', 'prepaid', 'ontime'].includes(r.kind)).reduce((a, r) => a + r.points, 0)} : null,
    policy: N.policy, role: m ? 'admin' : 'student', classes: cls.map(s => ({id: s.id, profile_id: s.profile_id, name: s.first_name + ' ' + s.last_name, subject: s.subject})),
    wallets: profiles.map(p => ({profile_id: p.id, balance: N.ledger.filter(l => l.profile_id === p.id).reduce((a, l) => a + l.delta, 0)})),
    catalog: N.catalog, months: D.monthly_tuition.filter(t => cset.has(t.student_id)).map(t => ({id: t.id, student_id: t.student_id, month_key: t.month_key, paid: t.paid, discount_percent: t.discount_percent})),
    ledger: N.ledger.filter(l => pset.has(l.profile_id)).sort((a, b) => b.created_at.localeCompare(a.created_at)), requests: N.requests.filter(r => m || r.user_id === uid).sort((a, b) => b.created_at.localeCompare(a.created_at))};
}
const busySlots = () => D.students.filter(s => !s.archived_at).map(s => ({teacher_id: s.teacher_id, weekday: s.weekday, class_time: s.class_time, duration_minutes: s.duration_minutes}));
function classChangeInfo(role) {
  if (!['admin', 'student'].includes(role)) return {__error: 'این بخش برای مدیر و هنرجو است'};
  const uid = D.USERS.student.id, cls = D.students.filter(s => !s.archived_at && (role === 'admin' || s.user_id === uid));
  return {role, classes: cls.map(s => ({id: s.id, first_name: s.first_name, last_name: s.last_name, subject: s.subject, teacher_id: s.teacher_id, weekday: s.weekday, class_time: s.class_time})), teachers: D.teachers, requests: D.class_change_requests.filter(r => role === 'admin' || r.user_id === uid)};
}
function rpc(role, name, body) {
  switch (name) {
    case 'my_teacher_dashboard': return role === 'teacher' ? teacherDashboard(D.TEACHER_ID) : {__error: 'دسترسی استاد معتبر نیست'};
    case 'practice_dashboard': return practiceDashboard(role, body);
    case 'practice_material_dashboard': return {links: [], library: []};
    case 'notex_dashboard': return notexDashboard(role);
    case 'class_change_info': return classChangeInfo(role);
    case 'class_change_slots': { const out = []; for (let n = 0; n <= 38; n++) { const m = 600 + n * 20, time = String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); out.push({time, busy: D.students.some(x => x.id !== body.student_id && !x.archived_at && x.weekday === body.weekday && x.teacher_id === body.teacher_id && Math.abs((Number(x.class_time.slice(0, 2)) * 60 + Number(x.class_time.slice(3, 5))) - m) < 20)}); } return out; }
    case 'hezarava_throttle': return null;
    default: return {completed: true};
  }
}
// ---- HezarAva edge function: a Node port of supabase/functions/hezarava/index.ts that calls the repository's core.mjs unchanged.
function withNow(fn) { const Real = Date; class Frozen extends Real { constructor(...a) { if (a.length) super(...a); else super(D.NOW.getTime()); } static now() { return D.NOW.getTime(); } } globalThis.Date = Frozen; try { return fn(); } finally { globalThis.Date = Real; } }
const pending = new Map();
function hezarava(role0, b) {
  const authed = role0 !== 'visitor', role = role0, actor = authed ? D.USERS[role].id : null, teacherId = authed ? staffFor(role)[0]?.teacher_id || null : null;
  const ctx = {role, teacherId};
  const dash = role === 'teacher' ? teacherDashboard(D.TEACHER_ID) : null;
  const pick = (rows, fields) => fields === '*' ? rows : rows.map(r => Object.fromEntries(fields.split(',').map(f => [f, r[f]])));
  const rows = (table, fields = '*', filter = r => true) => pick([...visible(role, table)].sort((a, b) => String(a.id).localeCompare(String(b.id))).filter(filter), fields);
  const classFields = 'id,user_id,profile_id,first_name,last_name,teacher_id,subject,weekday,class_time,archived_at,opening_debt';
  const classes = (extra = false, historical = false) => role === 'teacher' ? dash.students.filter(s => historical || !s.archived_at) : rows('students', classFields + (extra ? ',mobile,birth_date,address' : ''), s => (historical || !s.archived_at));
  const act = b.action || 'ask';
  if (act === 'bootstrap') { const cs = actor ? classes() : []; return {brand: core.BRAND, actor, role, teacherId, prompts: core.prompts[role], classes: cs.map(s => ({id: s.id, teacherId: s.teacher_id, label: [s.first_name, s.last_name, s.subject, core.weekday[s.weekday], s.class_time?.slice(0, 5)].join(' · ')})), modelConfigured: false, range: withNow(() => core.rangeDefault()), message: 'ابزارهای دادهٔ واقعی فعال‌اند. مدل زبانی فقط در صورت تنظیم سرویس فعال می‌شود.'}; }
  if (act === 'prepare') {
    if (!actor) return {__status: 401, message: 'ابتدا وارد شوید'};
    const d = b.data || {}, s = D.students.find(s => s.id === d.student_id), id = D.uuid('operation', pending.size + 1);
    // previews as built by db/hezarava_assistant.sql (academy_private.hezarava_action)
    let preview = b.kind === 'feedback' ? {title: 'ارسال پیام برای مدیر', subject: d.subject, message: d.message, notice: 'نام شما همراه پیام برای مدیر ثبت می‌شود.'}
      : b.kind === 'teacher_note' ? {title: 'ثبت یادداشت و تمرین استاد', notice: 'یادداشت برای همین کلاس و نویسنده ثبت می‌شود؛ تغییر حضور و غیاب نیست.', practice: d.practice}
      : b.kind === 'notice' ? {title: 'ارسال پیام در پرتال هنرجو', notice: 'فقط در پرتال؛ ارسال پیامک یا ایمیل متصل نیست.'}
      : b.kind === 'request' ? {title: 'ثبت درخواست برای مدیریت', notice: 'این فقط ثبت درخواست است؛ برنامه، حضور و غیاب یا جبرانی تأیید نمی‌شود.'}
      : {title: 'ثبت نتیجه بررسی درخواست', message: D.hezarava_records.find(r => r.id === d.id)?.message, status: d.status, notice: 'فقط وضعیت درخواست تغییر می‌کند؛ تغییر برنامه باید از تقویم انجام شود.', review_note: d.review_note};
    if (['teacher_note', 'notice', 'request'].includes(b.kind) && s) preview = {...preview, class: s.subject + ' · ' + s.first_name + ' ' + s.last_name, message: d.message};
    pending.set(id, b.kind); return {id, preview, completed: false};
  }
  if (act === 'confirm') { if (b.confirmed !== true) return {__status: 400, message: 'تأیید صریح لازم است'}; return {completed: true, record_id: D.uuid('record', 900 + pending.size), operation_id: b.operationId, kind: pending.get(b.operationId) || 'feedback'}; }
  if (act === 'record') {
    const tables = {monthly_receipts: ['admin', 'student'], payments: ['admin', 'secretary', 'student'], expenses: ['admin'], payroll: ['admin'], student_feedback: ['admin', 'student'], hezarava_records: ['admin', 'student', 'teacher']};
    if (!tables[b.table]?.includes(role)) return {__status: 403, message: 'رکورد مجاز نیست'};
    const p = visible(role, b.table).find(r => r.id === b.id); if (!p) return {__status: 404, message: 'رکورد در محدودهٔ دسترسی شما پیدا نشد'};
    return {text: 'رکورد اصلی از سیستم دریافت شد.', cards: [{title: p.subject || p.description || 'رکورد ثبت‌شده', body: [p.amount != null ? core.money(p.amount) : '', p.message, p.practice, p.reference, p.note, p.review_note, p.status ? core.status(p.status) : '', core.date(p.created_at || p.expense_date), p.id].filter(Boolean).join('\n')}], actions: [], sources: []};
  }
  if (act !== 'ask') return {__status: 400, message: 'عملیات ناشناخته'};
  let intent = core.intents.includes(b.intent) ? b.intent : core.infer(String(b.text || '').slice(0, 1500));
  if (role === 'visitor' && intent === 'practice') intent = 'choose';
  if (!core.allowed(role, intent)) return {...core.answer(intent, {}, ctx, kb), intent, role, modelConnected: false, modelUnavailable: false};
  const d = {};
  if (intent === 'practice' && actor) d.practice = practiceDashboard(role, {});
  if (['catalog', 'capacity'].includes(intent)) {
    d.teachers = D.teachers;
    if (intent === 'capacity') { const busy = busySlots(), query = core.norm(b.query || b.text || '');
      const selected = d.teachers.flatMap(t => (t.subjects || []).map(s => ({t, s}))).filter(({s, t}) => !kb.instruments.some(i => query.includes(core.norm(i.name))) || query.includes(core.norm(s)) || query.includes(core.norm(t.name)));
      d.capacity = []; const mins = v => Number(String(v.class_time).slice(0, 2)) * 60 + Number(String(v.class_time).slice(3, 5));
      for (const {t, s} of selected) { const long = t.name === 'حاجیان' && ['سلفژ', 'صداسازی'].includes(s), free = [];
        for (const day of t.subject_days?.[s] || []) { for (let m = 600; m <= 1360; m += (long ? 10 : 20)) { const tm = String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); if (!busy.some(v => v.teacher_id === t.id && v.weekday === day && mins(v) < m + (long ? 30 : 20) && m < mins(v) + Number(v.duration_minutes || 20))) { free.push(core.weekday[day] + ' ' + tm); if (free.length >= 3) break; } } if (free.length >= 3) break; }
        if (free.length) d.capacity.push({teacher: t.name, subject: s, body: free.join('، ') + '\nمدت هر جلسه ' + (long ? '۳۰' : '۲۰') + ' دقیقه؛ تأیید نهایی در ثبت‌نام.'}); if (d.capacity.length >= 12) break; } }
  }
  if (actor && !['help', 'catalog', 'rules', 'register', 'choose', 'capacity'].includes(intent)) {
    const classIntents = ['schedule', 'tuition', 'receipts', 'students', 'finance', 'payroll', 'followups'];
    if (classIntents.includes(intent)) d.students = classes(intent === 'followups', intent === 'finance');
    if (classIntents.includes(intent)) d.teachers = role === 'teacher' ? dash.teachers : rows('teachers', 'id,name,subjects');
    if (['schedule', 'payroll', 'finance', 'followups'].includes(intent)) d.sessions = role === 'teacher' ? dash.sessions : rows('sessions', 'id,student_id,starts_at,status,teacher_share');
    if (['tuition', 'receipts', 'finance'].includes(intent) && role !== 'secretary') d.monthly_tuition = rows('monthly_tuition', 'id,student_id,month_key,dates,paid,published,discount_percent', t => t.published);
    if (['receipts', 'finance'].includes(intent) && role !== 'secretary') d.monthly_receipts = rows('monthly_receipts');
    if (['tuition', 'receipts', 'finance'].includes(intent)) d.payments = rows('payments');
    if (['payroll', 'finance'].includes(intent)) d.payroll = role === 'teacher' ? dash.payroll : rows('payroll');
    if (intent === 'finance') { d.expenses = rows('expenses'); d.enrollment_requests = rows('enrollment_requests', 'id,status'); }
    if (intent === 'registrations' && role === 'admin') d.enrollment_requests = rows('enrollment_requests', 'id,details,status,created_at', r => r.status === 'pending');
    if (intent === 'feedback') d.student_feedback = rows('student_feedback', 'id,kind,subject,message,status,created_at');
    if (['notes', 'requests', 'followups'].includes(intent) && role !== 'secretary') d.hezarava_records = rows('hezarava_records', 'id,kind,subject,message,practice,status,review_note,created_at');
  }
  return withNow(() => { const range = b.range || core.rangeDefault(); if (intent === 'finance' && !core.validRange(range)) return {__status: 400, message: 'بازهٔ معتبر حداکثر یک‌ساله انتخاب کنید'};
    const result = core.answer(intent, d, ctx, kb, {page: String(b.page || '').slice(0, 40), query: String(b.query || (intent === 'catalog' ? b.text : '') || '').slice(0, 80), text: String(b.text || '').slice(0, 1500), range});
    return {...result, role, intent, modelConnected: false, modelUnavailable: false, range}; });
}
export function hezaravaAnswer(role, body) { return hezarava(role, body); }
/** Playwright route handler for the Supabase host. role: 'visitor' | 'student' | 'teacher' | 'secretary' | 'admin'. */
export function supabaseMock(role) {
  const authed = role !== 'visitor';
  return async (route, req, url) => {
    const cors = {'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'access-control-expose-headers': '*'};
    const send = (data, status = 200) => route.fulfill({status, headers: {...cors, 'content-type': 'application/json; charset=utf-8'}, body: JSON.stringify(data)});
    if (req.method() === 'OPTIONS') return route.fulfill({status: 204, headers: cors, body: ''});
    let body = {}; try { body = JSON.parse(req.postData() || '{}'); } catch {}
    const p = url.pathname; requestLog.push(`${role} ${req.method()} ${p}${url.search.slice(0, 80)}`);
    const hasToken = /^Bearer ey/.test(req.headers()['authorization'] || '');
    if (p.startsWith('/auth/v1/')) {
      if (!authed) return send({message: 'no session'}, 401);
      const u = D.USERS[role], user = {id: u.id, email: u.email, aud: 'authenticated', role: 'authenticated'};
      if (p === '/auth/v1/user') return send(user);
      if (p === '/auth/v1/logout') return send({});
      return send({access_token: JSON.parse(sessionStorageFor(role)['avaye-hezardastan.session.v1']).access_token, refresh_token: 'demo-refresh', token_type: 'bearer', expires_in: 3600 * 24 * 300, user});
    }
    if (p === '/functions/v1/hezarava') { const r = hezarava(authed && hasToken ? role : 'visitor', body); const st = r.__status || 200; delete r.__status; return send(r, st); }
    if (p === '/functions/v1/student-enrollment') { if (body.action === 'teachers') return send(D.teachers); if (body.action === 'busy_slots') return send(busySlots()); return send({message: 'در محیط نمایشی، ثبت نهایی انجام نمی‌شود.'}, 400); }
    if (p === '/functions/v1/sheet-finder') return send({message: 'not deployed in demo'}, 404); // client falls back to its bundled open catalogue
    if (p.startsWith('/rest/v1/rpc/')) { const r = rpc(role, p.split('/').pop(), body); if (r?.__error) return send({message: r.__error}, 400); return send(r); }
    if (p.startsWith('/rest/v1/')) {
      const table = p.split('/')[3];
      if (req.method() !== 'GET') return send(Array.isArray(body) ? body : [{...body, id: D.uuid('new', 1)}]);
      if (table === 'academy_staff') return send(authed ? staffFor(role) : []);
      return send(applyQuery(authed ? visible(role, table) : [], url.searchParams));
    }
    return send({message: 'not mocked'}, 404);
  };
}
