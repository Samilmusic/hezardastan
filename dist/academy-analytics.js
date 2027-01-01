/* Academy analytics: a pure, read-only model of the academy built from records the portal already loads.
   No DOM, no network. Used by the manager's command center (portal-insights.js) and by tests in node.
   Rules (each one is a decision, written down so it can be checked):
   · Planned tuition = the published monthly tuition rows: each row's real session dates × that row's per-session price
     after its discount and Notex credit. Nothing is invented: a row without dates or price is reported, not filled in.
   · Collected = approved receipts (their real amount, each slot counted once) + slots marked paid by the office that no
     approved receipt covers (at the row's per-session price). Old-model payments (payments table, approved) are added
     by their date. Nothing else counts as cash: no expected enrolment, no outstanding tuition.
   · A slot is overdue once its session date is today or earlier and it is not paid (tuition is paid before the class).
   · History stays: rows of learners archived later still count in the months they were billed.
   · Teacher of a billed row: the recorded payment instructor, else the teacher on that month's sessions, else the
     class's current teacher.
   · A class "not renewed" needs evidence: last month billed, this month not, class still active, and this month's
     billing already prepared for most classes. Archived classes with a recorded reason are withdrawals, not risks. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api; else root.AcademyAnalytics = api;
})(typeof self !== 'undefined' ? self : this, function () {
'use strict';
const TEACHER_SHARE = 0.6, ACADEMY_SHARE = 0.4;
const DAY = 864e5;
const iso = d => new Date(d).toISOString().slice(0, 10);
const addDays = (day, n) => iso(new Date(day + 'T12:00:00Z').getTime() + n * DAY);
const tehranDay = ts => { if (!ts) return null; if (/^\d{4}-\d{2}-\d{2}$/.test(ts)) return ts; const d = new Date(ts); if (isNaN(d)) return null;
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tehran', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d); };
const tehranTime = ts => new Date(ts).toLocaleTimeString('en-GB', { timeZone: 'Asia/Tehran', hour: '2-digit', minute: '2-digit' });
const normKey = k => { if (!k) return null; const [y, m] = String(k).split('/'); return y && m ? String(Number(y)) + '/' + String(Number(m)).padStart(2, '0') : null; };
const keyIndex = k => { const [y, m] = k.split('/').map(Number); return y * 12 + m - 1; };
const keyOf = n => Math.floor(n / 12) + '/' + String(n % 12 + 1).padStart(2, '0');
const prevKey = k => keyOf(keyIndex(k) - 1), nextKey = k => keyOf(keyIndex(k) + 1);
const sum = (list, f) => list.reduce((a, x) => a + (typeof f === 'function' ? f(x) : x[f]) , 0);
const round = Math.round;

function compute(input, opts = {}) {
  const today = opts.today || tehranDay(new Date().toISOString());
  const minutesFor = opts.minutesFor || (() => 20);
  const students = input.students || [], teachers = input.teachers || [];
  const months = (input.months || []).map(m => ({ key: normKey(m.key), start: m.starts_on, end: m.ends_on })).filter(m => m.key).sort((a, b) => a.start < b.start ? -1 : 1);
  const monthOfDay = day => { const m = months.find(m => m.start <= day && m.end >= day); return m ? m.key : null; };
  const monthInfo = k => months.find(m => m.key === k) || null;
  const current = monthOfDay(today) || (months.length ? months[months.length - 1].key : null);
  const byId = new Map(students.map(s => [s.id, s]));
  const teacherName = id => (teachers.find(t => t.id === id)?.name || '').replace(/فروقی/g, 'فروغی') || 'بدون استاد';
  const learnerKey = s => s ? (s.profile_id || s.national_id || s.id) : null;
  const subjectOf = s => (s?.subject || 'بدون رشته').replace(/\s+/g, ' ').trim();
  const issues = [];
  const issue = (kind, text, items = []) => issues.push({ kind, text, items });

  // ---------------------------------------------------------------- sessions and their teachers
  const sessionTeacher = new Map((input.sessionInstructors || []).map(r => [r.session_id, r.teacher_id]));
  const sessions = (input.sessions || []).map(c => ({ ...c, day: tehranDay(c.starts_at), teacher: sessionTeacher.get(c.id) || c.teacher_id || byId.get(c.student_id)?.teacher_id || null }));
  const sessionsByStudent = new Map();
  for (const c of sessions) { if (!sessionsByStudent.has(c.student_id)) sessionsByStudent.set(c.student_id, []); sessionsByStudent.get(c.student_id).push(c); }

  // ---------------------------------------------------------------- billed rows (one per class and month)
  const payInstructor = new Map((input.paymentInstructors || []).map(r => [r.record_key, r.teacher_id]));
  const approved = (input.receipts || []).filter(r => r.status === 'approved');
  const receiptsByRow = new Map();
  for (const r of approved) { if (!receiptsByRow.has(r.tuition_id)) receiptsByRow.set(r.tuition_id, []); receiptsByRow.get(r.tuition_id).push(r); }
  const rows = [];
  for (const t of input.tuition || []) {
    const s = byId.get(t.student_id), month = normKey(t.month_key);
    if (!s || !month) { issue('orphan', 'ردیف شهریه بدون کلاس یا ماه معتبر', [t.id]); continue; }
    const dates = Array.isArray(t.dates) ? t.dates.filter(Boolean) : [];
    const price = t.session_price ?? s.session_price ?? null;
    const draft = t.published === false;
    if (!dates.length || price == null) { issue('incomplete', `شهریهٔ ${month} برای یک کلاس ${!dates.length ? 'تاریخ جلسه' : 'مبلغ جلسه'} ندارد؛ در جمع‌ها حساب نشد.`, [s.id]); continue; }
    const listUnit = Number(price), discount = Number(t.discount_percent || 0);
    const credit = Number(t.notex_credit || 0), creditSessions = Number(t.credit_session_count || 0) || dates.length;
    const unit = Math.max(0, round(listUnit * (100 - discount) / 100) - credit / creditSessions);
    const paid = dates.map((_, i) => !!(t.paid || [])[i]);
    // receipts: each slot once; the receipt's own amount is the cash
    const recs = receiptsByRow.get(t.id) || [], covered = new Set(); let receiptCash = 0, duplicate = false;
    for (const r of recs) { const slots = (r.slots || []).map(Number).filter(n => n >= 1 && n <= dates.length); const fresh = slots.filter(n => !covered.has(n));
      if (slots.length && fresh.length < slots.length) duplicate = true;
      receiptCash += slots.length ? round(Number(r.amount || 0) * fresh.length / slots.length) : Number(r.amount || 0); fresh.forEach(n => covered.add(n)); }
    if (duplicate) issue('duplicate', `دو رسید تأییدشده برای جلسه‌های یکسان (${month})؛ هر جلسه یک بار حساب شد.`, [s.id]);
    const manualSlots = paid.map((p, i) => p && !covered.has(i + 1)).filter(Boolean).length;
    const collected = receiptCash + manualSlots * unit;
    const planned = draft ? 0 : unit * dates.length;
    const monthSessions = (sessionsByStudent.get(s.id) || []).filter(c => dates.includes(c.day));
    const teacherCount = new Map(); for (const c of monthSessions) if (c.teacher) teacherCount.set(c.teacher, (teacherCount.get(c.teacher) || 0) + 1);
    const sessionTeacherTop = [...teacherCount].sort((a, b) => b[1] - a[1])[0]?.[0];
    const teacher = payInstructor.get('monthly-manual:' + t.id) || sessionTeacherTop || s.teacher_id || null;
    const slots = dates.map((day, i) => ({ day, paid: paid[i] || covered.has(i + 1), session: monthSessions.find(c => c.day === day) || null }));
    rows.push({ id: t.id, month, student: s, archived: !!s.archived_at, learner: learnerKey(s), subject: subjectOf(s), teacher, draft, dates, slots, unit, listUnit, discount,
      discountAmount: draft ? 0 : (listUnit - round(listUnit * (100 - discount) / 100)) * dates.length, credit: draft ? 0 : credit,
      planned, collected: draft ? 0 : collected, partial: recs.some(r => (r.slots || []).length && Number(r.amount) < unit * r.slots.length) });
  }
  // old-model approved payments (by paid date); opening-debt settlements are not tuition of a month
  const looseCash = (input.payments || []).filter(p => p.status === 'approved').map(p => ({ ...p, month: monthOfDay(tehranDay(p.paid_on || p.created_at)), student: byId.get(p.student_id) })).filter(p => p.month && p.student);
  for (const r of rows) { const due = Math.max(0, r.planned - r.collected); let left = due;
    r.overdue = 0; r.overdueDays = []; r.upcoming = 0;
    for (const sl of r.slots) { if (sl.paid || left <= 0) continue; const part = Math.min(left, r.unit); left -= part; if (sl.day <= today) { r.overdue += part; r.overdueDays.push(sl.day); } else r.upcoming += part; }
    r.due = due; }

  // ---------------------------------------------------------------- per month figures
  const expenses = (input.expenses || []).map(e => ({ ...e, month: monthOfDay(tehranDay(e.expense_date)) }));
  const payroll = input.payroll || [];
  const payrollMonth = p => monthOfDay(tehranDay(p.created_at));
  const monthKeys = [...new Set([...rows.map(r => r.month), ...looseCash.map(p => p.month), ...expenses.map(e => e.month), ...payroll.map(payrollMonth), current].filter(Boolean))].sort((a, b) => keyIndex(a) - keyIndex(b));
  const categoryName = c => String(c || 'بدون دسته‌بندی').replace(/ي/g,'ی').replace(/ك/g,'ک').replace(/[\u200c\s]+/g,' ').trim();
  function expenseBreakdown(k) {
    const entries = expenses.filter(e => e.month === k);
    const categories = new Map();
    for (const e of entries) {
      const name = categoryName(e.category), group = categories.get(name) || { category: name, amount: 0, count: 0 };
      group.amount += Number(e.amount || 0); group.count++; categories.set(name, group);
    }
    const groups = [...categories.values()].sort((a,b) => b.amount-a.amount);
    const secretary = groups.find(g => g.category === 'حقوق منشی');
    const total = sum(groups, 'amount');
    return { groups, total, count: entries.length, secretary: secretary?.amount || 0,
      secretaryCount: secretary?.count || 0, other: total - (secretary?.amount || 0) };
  }
  function monthFigures(k) {
    const list = rows.filter(r => r.month === k && !r.draft), drafts = rows.filter(r => r.month === k && r.draft);
    const loose = looseCash.filter(p => p.month === k && p.purpose !== 'opening_debt');
    const planned = sum(list, 'planned'), collected = sum(list, 'collected') + sum(loose, p => Number(p.amount || 0));
    const expenseDetail = expenseBreakdown(k), spend = expenseDetail.total;
    const teacherEarned = sum(sessions.filter(c => monthOfDay(c.day) === k && ['completed','absent'].includes(c.status)), c => Number(c.teacher_share || 0));
    const teacherSettled = sum(payroll.filter(p => payrollMonth(p) === k), p => Number(p.amount || 0));
    const academyCash = round(collected * ACADEMY_SHARE);
    const overdue = sum(list, 'overdue'), upcoming = sum(list, 'upcoming');
    return { key: k, info: monthInfo(k), classes: list.length, drafts: drafts.length, learners: new Set(list.map(r => r.learner)).size,
      planned, collected, due: Math.max(0, planned - sum(list, 'collected')), overdue, upcoming, discount: sum(list, 'discountAmount'), credit: sum(list, 'credit'),
      teacherShare: collected - academyCash, teacherEarned, teacherSettled, academyCash, expenses: spend, expenseDetail, cashResult: academyCash - spend,
      collectionRate: planned ? sum(list, 'collected') / planned : null, rows: list };
  }
  const figures = new Map(monthKeys.map(k => [k, monthFigures(k)]));
  const fig = k => figures.get(k) || monthFigures(k);

  // month-to-date against the same days of last month (sessions and planned tuition; cash has no slot dates)
  function mtd(k) {
    const m = monthInfo(k), p = monthInfo(prevKey(k)); if (!m || !p) return null;
    const offset = Math.max(0, round((new Date(today + 'T12:00:00Z') - new Date(m.start + 'T12:00:00Z')) / DAY));
    const until = (info) => addDays(info.start, offset);
    const part = (key, info) => { const end = until(info) > info.end ? info.end : until(info); const list = rows.filter(r => r.month === key && !r.draft);
      const plannedToDate = sum(list, r => r.dates.filter(d => d <= end).length * r.unit);
      const held = sessions.filter(c => c.day >= info.start && c.day <= end && c.status === 'completed').length;
      const absent = sessions.filter(c => c.day >= info.start && c.day <= end && c.status === 'absent').length;
      return { end, plannedToDate, held, absent }; };
    return { day: offset + 1, now: part(k, m), before: part(prevKey(k), p) };
  }

  // why planned tuition changed between two months
  function bridge(k) {
    const a = rows.filter(r => r.month === prevKey(k) && !r.draft), b = rows.filter(r => r.month === k && !r.draft);
    const prevBy = new Map(a.map(r => [r.student.id, r])), nowBy = new Map(b.map(r => [r.student.id, r]));
    const out = { from: sum(a, 'planned'), to: sum(b, 'planned'), newClasses: 0, ended: 0, sessions: 0, price: 0, discount: 0, newCount: 0, endedCount: 0 };
    for (const r of b) { const p = prevBy.get(r.student.id); if (!p) { out.newClasses += r.planned; out.newCount++; continue; }
      out.sessions += (r.dates.length - p.dates.length) * p.unit;
      const priceEffect = round((r.listUnit - p.listUnit) * (100 - p.discount) / 100) * r.dates.length;
      out.price += priceEffect; out.discount += (r.unit - p.unit) * r.dates.length - priceEffect; }
    for (const p of a) if (!nowBy.has(p.student.id)) { out.ended -= p.planned; out.endedCount++; }
    return out;
  }

  // ---------------------------------------------------------------- follow-up signals (each with evidence)
  const activeClasses = students.filter(s => !s.archived_at);
  const archiveLog = (input.activity || []).filter(a => a.action === 'archive_student');
  const rowFor = (sid, k) => rows.find(r => r.student.id === sid && r.month === k && !r.draft);
  const cur = fig(current), prev = current ? fig(prevKey(current)) : null;
  // renewal: only when this month's billing is prepared (most of last month's active classes already have a row)
  const prevActive = prev ? prev.rows.filter(r => !r.archived) : [];
  const renewedShare = prevActive.length ? prevActive.filter(r => rowFor(r.student.id, current)).length / prevActive.length : 1;
  const billingReady = renewedShare >= 0.5;
  if (current && !billingReady && prevActive.length) issue('not-ready', `شهریهٔ ${current} هنوز برای بیشتر کلاس‌ها ثبت نشده (${round(renewedShare * 100)}٪)؛ تمدیدنشده‌ها تا تکمیل آن گزارش نمی‌شوند.`);
  const follow = [];
  const add = (kind, s, evidence, risk, extra = {}) => follow.push({ kind, student: s, learner: learnerKey(s), subject: subjectOf(s), teacher: s.teacher_id, evidence, risk: round(risk || 0), ...extra });
  if (billingReady) for (const r of prevActive) if (!r.student.archived_at && !rowFor(r.student.id, current)) add('renewal', r.student, `${r.month} پرداخت داشت (${r.dates.length} جلسه)؛ برای ${current} شهریه ثبت نشده است`, r.planned, { confirmed: false });
  for (const s of activeClasses) {
    const recent = (sessionsByStudent.get(s.id) || []).filter(c => c.day <= today && c.day >= addDays(today, -60)).sort((a, b) => a.day < b.day ? 1 : -1);
    const absences = recent.filter(c => c.status === 'absent');
    if (absences.length >= 2) add('absence', s, `${absences.length} غیبت در ۶۰ روز اخیر (${absences.map(c => c.day).join('، ')})`, rowFor(s.id, current)?.planned || 0, { days: absences.map(c => c.day) });
    const r = rowFor(s.id, current), n = current ? rowFor(s.id, nextKey(current)) : null;
    if (r) { const paidDays = r.slots.filter(x => x.paid).map(x => x.day), lastPaid = paidDays[paidDays.length - 1];
      if (lastPaid && lastPaid >= today && lastPaid <= addDays(today, 7) && !r.slots.some(x => x.day > lastPaid && x.paid) && !(n && n.slots.some(x => x.paid)))
        add('last-paid', s, `آخرین جلسهٔ پرداخت‌شده ${lastPaid} است و پس از آن پرداختی ثبت نشده`, r.slots.some(x => x.day > lastPaid) ? sum(r.slots.filter(x => x.day > lastPaid), () => r.unit) : r.planned, { day: lastPaid }); }
    const cancelled = (sessionsByStudent.get(s.id) || []).filter(c => c.status === 'teacher_cancelled' && !sessions.some(m => m.makeup_for === c.id));
    if (cancelled.length) add('makeup', s, `${cancelled.length} جلسهٔ لغوشده توسط استاد بدون جلسهٔ جبرانی (${cancelled.map(c => c.day).join('، ')})`, 0);
  }
  for (const a of input.absenceRequests || []) if (a.status === 'pending') { const s = byId.get(a.student_id); if (s && !s.archived_at) add('absence-request', s, `درخواست غیبت از ${tehranDay(a.created_at)} منتظر بررسی`, 0); }
  const withdrawals = archiveLog.filter(a => a.created_at && tehranDay(a.created_at) >= addDays(today, -90)).map(a => ({ id: a.entity_id, name: a.details?.student_name || '', reason: a.details?.reason || '', classes: a.details?.class_count || 1, day: tehranDay(a.created_at), student: byId.get(a.entity_id) || null }));
  const pendingEnrolments = (input.enrollments || []).filter(e => e.status === 'pending').map(e => { const d = e.details || {}; const courses = d.courses || [d];
    return { id: e.id, name: [d.first_name, d.last_name].filter(Boolean).join(' '), courses: courses.map(c => ({ subject: c.subject, teacher: c.teacher_id })), day: tehranDay(e.created_at), ageDays: e.created_at ? round((new Date(today) - new Date(tehranDay(e.created_at))) / DAY) : null }; });
  const pendingReceipts = (input.receipts || []).filter(r => r.status === 'pending').map(r => { const t = (input.tuition || []).find(t => t.id === r.tuition_id); return { id: r.id, student: t ? byId.get(t.student_id) : null, amount: Number(r.amount || 0), day: tehranDay(r.created_at) }; });

  // ---------------------------------------------------------------- today
  const todayRows = rows.filter(r => !r.draft && !r.archived && r.dates.includes(today)).map(r => { const sl = r.slots.find(x => x.day === today); return { row: r, student: r.student, paid: sl.paid, session: sl.session, time: (r.student.class_time || '').slice(0, 5) }; })
    .sort((a, b) => a.time < b.time ? -1 : 1);
  // attendance not recorded: paid past sessions in the last 14 days with no attendance record
  const unmarked = [];
  for (const r of rows) if (!r.draft && !r.archived) for (const sl of r.slots) if (sl.paid && sl.day < today && sl.day >= addDays(today, -14) && (!sl.session || sl.session.status === 'scheduled')) unmarked.push({ student: r.student, day: sl.day, row: r });

  // ---------------------------------------------------------------- schedule, capacity and performance
  const weekly = activeClasses.filter(s => s.class_time && s.weekday != null).map(s => ({ student: s, weekday: Number(s.weekday), start: s.class_time.slice(0, 5), minutes: minutesFor(s.teacher_id, s.subject), teacher: s.teacher_id, subject: subjectOf(s) }));
  const toMin = t => { const [h, m] = t.split(':').map(Number); return h * 60 + m; }, toTime = n => String(Math.floor(n / 60)).padStart(2, '0') + ':' + String(n % 60).padStart(2, '0');
  const heat = new Map(); for (const w of weekly) { const h = Math.floor(toMin(w.start) / 60); const k = w.weekday + '|' + h; if (!heat.has(k)) heat.set(k, { weekday: w.weekday, hour: h, minutes: 0, classes: [] }); const c = heat.get(k); c.minutes += w.minutes; c.classes.push(w); }
  const gaps = [];
  const byTeacherDay = new Map(); for (const w of weekly) { const k = w.teacher + '|' + w.weekday; if (!byTeacherDay.has(k)) byTeacherDay.set(k, []); byTeacherDay.get(k).push(w); }
  for (const [k, list] of byTeacherDay) { list.sort((a, b) => toMin(a.start) - toMin(b.start));
    for (let i = 1; i < list.length; i++) { const end = toMin(list[i - 1].start) + list[i - 1].minutes, next = toMin(list[i].start), free = next - end;
      if (free >= 20 && free <= 180) gaps.push({ teacher: list[i].teacher, weekday: list[i].weekday, from: toTime(end), to: list[i].start, minutes: free, fits: Math.floor(free / list[i].minutes) }); } }
  gaps.sort((a, b) => b.minutes - a.minutes);

  function performance(by, k) {
    const keyFn = by === 'teacher' ? r => r.teacher || 'none' : r => r.subject;
    const months3 = [keyOf(keyIndex(k) - 2), keyOf(keyIndex(k) - 1), k];
    const groups = new Map();
    const g = key => { if (!groups.has(key)) groups.set(key, { key, name: by === 'teacher' ? teacherName(key) : key, trend: months3.map(m => ({ month: m, planned: 0 })), classes: 0, learners: new Set(), planned: 0, collected: 0, overdue: 0, newClasses: 0, renewed: 0, minutes: 0, held: 0, absent: 0, cancelled: 0 }); return groups.get(key); };
    for (const r of rows) { if (r.draft) continue; const i = months3.indexOf(r.month); if (i < 0) continue; const x = g(keyFn(r)); x.trend[i].planned += r.planned;
      if (r.month !== k) continue; x.classes++; x.learners.add(r.learner); x.planned += r.planned; x.collected += r.collected; x.overdue += r.overdue;
      if (rowFor(r.student.id, prevKey(k))) x.renewed++; else x.newClasses++; }
    for (const w of weekly) { const key = by === 'teacher' ? w.teacher || 'none' : w.subject; if (groups.has(key)) groups.get(key).minutes += w.minutes; }
    const info = monthInfo(k);
    if (info) for (const c of sessions) { if (c.day < info.start || c.day > info.end) continue; const s = byId.get(c.student_id); if (!s) continue; const key = by === 'teacher' ? c.teacher || 'none' : subjectOf(s);
      if (!groups.has(key)) continue; const x = groups.get(key); if (c.status === 'completed') x.held++; else if (c.status === 'absent') x.absent++; else if (c.status === 'teacher_cancelled') x.cancelled++; }
    const total = sum([...groups.values()], 'planned') || 1;
    return [...groups.values()].filter(x => x.classes).map(x => ({ ...x, learners: x.learners.size, academy: round(x.collected * ACADEMY_SHARE), share: x.planned / total,
      attendance: x.held + x.absent ? x.held / (x.held + x.absent) : null, small: x.classes < 3, change: x.trend[1].planned ? (x.planned - x.trend[1].planned) / x.trend[1].planned : null }))
      .sort((a, b) => b.planned - a.planned);
  }

  // teacher liabilities: earned shares on held/absent sessions minus settlements (payroll)
  const liabilities = teachers.map(t => { const earned = sum(sessions.filter(c => c.teacher === t.id && ['completed', 'absent'].includes(c.status)), c => Number(c.teacher_share || 0));
    const paid = sum(payroll.filter(p => p.teacher_id === t.id), p => Number(p.amount || 0)); return { teacher: t.id, name: teacherName(t.id), earned, paid, open: earned - paid }; }).filter(x => x.earned || x.paid);

  // conservative forecast for next month: renewals at last observed rate, collection at last observed rate, no new enrolments
  function forecast(k) {
    const now = fig(k), before = fig(prevKey(k)), nk = nextKey(k), ninfo = monthInfo(nk);
    const beforeActive = before.rows.filter(r => !r.archived);
    const renewRate = beforeActive.length ? beforeActive.filter(r => rowFor(r.student.id, k)).length / beforeActive.length : null;
    const collect = before.collectionRate;
    const avgSessionsNext = ninfo ? (() => { const counts = now.rows.filter(r => !r.archived).map(r => { let n = 0; for (let d = ninfo.start; d <= ninfo.end; d = addDays(d, 1)) if (new Date(d + 'T12:00:00Z').getUTCDay() === Number(r.student.weekday)) n++; return n; }); return counts.length ? sum(counts, x => x) / counts.length : null; })() : null;
    const base = now.rows.filter(r => !r.archived), avgUnit = base.length ? sum(base, 'unit') / base.length : null;
    const spend = now.expenses || before.expenses;
    if (renewRate == null || collect == null || avgSessionsNext == null || avgUnit == null) return { key: nk, available: false };
    const classes = Math.floor(base.length * Math.min(1, renewRate)), planned = round(classes * avgSessionsNext * avgUnit), cash = round(planned * Math.min(1, collect));
    return { key: nk, available: true, classes, renewRate, collect, avgSessionsNext, avgUnit, planned, cash, academy: round(cash * ACADEMY_SHARE), expenses: spend, result: round(cash * ACADEMY_SHARE) - spend };
  }

  // quality checks that change how far the totals can be trusted
  const noBilling = activeClasses.filter(s => !rows.some(r => r.student.id === s.id));
  if (noBilling.length) issue('no-billing', `${noBilling.length} کلاس فعال هیچ شهریه‌ای ندارد؛ درآمدشان در گزارش نیست.`, noBilling.map(s => s.id));
  const draftsNow = current ? rows.filter(r => r.month === current && r.draft) : [];
  if (draftsNow.length) issue('draft', `${draftsNow.length} شهریهٔ ${current} منتشر نشده و در جمع‌ها حساب نشد.`, draftsNow.map(r => r.student.id));
  if (!payroll.length && liabilities.length) issue('payroll', 'هیچ تسویه‌ای با اساتید ثبت نشده؛ کل سهم اساتید بدهی باز نشان داده می‌شود.');
  if (payroll.some(p => !payrollMonth(p))) issue('payroll-date', 'تاریخ برخی تسویه‌های اساتید خارج از تقویم ثبت‌شده یا نامشخص است؛ این موارد فقط در ماندهٔ کلی اساتید حساب شده‌اند.');
  if (expenses.some(e => !e.month)) issue('expense-date', 'تاریخ بعضی هزینه‌ها در تقویم ماهانه پیدا نشد؛ آن‌ها را در گزارش هزینه‌ها بررسی کنید.');
  if (!(input.receipts || []).length && !(input.payments || []).length) issue('cash-source', 'وصولی‌ها فقط از علامت «پرداخت‌شده» در جدول شهریه آمده‌اند (رسید یا پرداخت ثبت‌شده‌ای نیست)؛ تاریخ دقیق وصول معلوم نیست.');

  // Day-by-day running totals of one month, by the date of each session (not the payment date, which is not recorded):
  // planned = tuition of sessions up to that day, paid = the part of it already paid, held/absent = attendance recorded.
  function daily(k) {
    const info = monthInfo(k); if (!info) return null;
    const n = Math.round((Date.parse(info.end) - Date.parse(info.start)) / 864e5) + 1, pts = Array.from({ length: n }, (_, i) => ({ i: i + 1, day: addDays(info.start, i), planned: 0, paid: 0, held: 0, absent: 0 }));
    for (const r of rows) if (r.month === k && !r.draft) for (const sl of r.slots) { const j = Math.round((Date.parse(sl.day) - Date.parse(info.start)) / 864e5); const p = pts[j]; if (!p) continue;
      p.planned += r.unit; if (sl.paid) p.paid += r.unit; if (sl.session?.status === 'completed') p.held++; if (sl.session?.status === 'absent') p.absent++; }
    let a = 0, b = 0; for (const p of pts) { a += p.planned; b += p.paid; p.cumPlanned = a; p.cumPaid = b; p.future = p.day > today; }
    return { key: k, start: info.start, end: info.end, points: pts };
  }

  return { today, current, months: monthKeys, rows, fig, daily, mtd, bridge, forecast, performance, follow, withdrawals, pendingEnrolments, pendingReceipts, todayRows, unmarked,
    heat: [...heat.values()], weekly, gaps, liabilities, issues, teacherName, learnerKey, prevKey, nextKey, shares: { teacher: TEACHER_SHARE, academy: ACADEMY_SHARE } };
}
return { compute, tehranDay, normKey, prevKey, nextKey };
});
