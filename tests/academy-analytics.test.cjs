// Rules of the manager's command center (dist/academy-analytics.js) on small synthetic academies.
const test = require('node:test'), assert = require('node:assert/strict');
const A = require('../dist/academy-analytics.js');

const months = [{ key: '1405/09', starts_on: '2026-11-22', ends_on: '2026-12-21' }, { key: '1405/10', starts_on: '2026-12-22', ends_on: '2027-01-20' }, { key: '1405/11', starts_on: '2027-01-21', ends_on: '2027-02-19' }];
const T1 = { id: 't1', name: 'اکبری' }, T2 = { id: 't2', name: 'کرمی' };
const cls = (id, o = {}) => ({ id, first_name: 'هنرجو', last_name: id, profile_id: 'p-' + id, teacher_id: 't1', subject: 'ویولن', weekday: 1, class_time: '16:00:00', archived_at: null, session_price: 500000, ...o });
const row = (id, student_id, month_key, dates, paid, o = {}) => ({ id, student_id, month_key, dates, paid, published: true, session_price: 500000, discount_percent: 0, notex_credit: 0, credit_session_count: 0, ...o });
const DEC = ['2026-11-24', '2026-12-01', '2026-12-08', '2026-12-15'];            // 1405/09, four Mondays (weekday 1)
const DEY = ['2026-12-22', '2026-12-29', '2027-01-05', '2027-01-12', '2027-01-19']; // 1405/10, five: fifth-week session
const run = (input, today = '2027-01-06') => A.compute({ teachers: [T1, T2], months, ...input }, { today });

test('planned is real dates × price after discount; collected only counts paid; no default 4 sessions', () => {
  const m = run({ students: [cls('a')], tuition: [row('r1', 'a', '1405/10', DEY, [true, true, false, false, false], { discount_percent: 10 })] });
  const f = m.fig('1405/10');
  assert.equal(f.planned, 5 * 450000);                  // five real sessions, 10% discount
  assert.equal(f.collected, 2 * 450000);
  assert.equal(f.overdue, 450000);                       // 2027-01-05 passed unpaid; the two later ones are upcoming
  assert.equal(f.upcoming, 2 * 450000);
  assert.equal(f.discount, 5 * 50000);
  assert.equal(f.academyCash, Math.round(2 * 450000 * 0.4));
  assert.equal(f.teacherShare, 2 * 450000 - Math.round(2 * 450000 * 0.4));
});

test('incomplete billing is reported, never filled with a default price or session count', () => {
  const m = run({ students: [cls('a'), cls('b')], tuition: [row('r1', 'a', '1405/10', [], []), row('r2', 'b', '1405/10', DEY, [true, true, true, true, true], { session_price: null })] }, '2027-01-06');
  // b has a class price of 500000 on the class itself, which is the recorded fallback; a has no dates at all
  assert.equal(m.fig('1405/10').classes, 1);
  assert.ok(m.issues.some(i => i.kind === 'incomplete'));
  const m2 = run({ students: [cls('c', { session_price: null })], tuition: [row('r3', 'c', '1405/10', DEY, [true, true, true, true, true], { session_price: null })] });
  assert.equal(m2.fig('1405/10').planned, 0);
  assert.ok(m2.issues.some(i => i.kind === 'incomplete'));
});

test('approved receipts and manual marks are not double counted; duplicate receipts count each slot once; partial receipts count their real amount', () => {
  const tuition = [row('r1', 'a', '1405/10', DEY, [true, true, true, false, false])];
  const receipts = [
    { id: 'x1', tuition_id: 'r1', slots: [1, 2], amount: 1000000, status: 'approved' },
    { id: 'x2', tuition_id: 'r1', slots: [2], amount: 500000, status: 'approved' },   // duplicate of slot 2
    { id: 'x3', tuition_id: 'r1', slots: [3], amount: 300000, status: 'approved' },   // partial payment of slot 3
    { id: 'x4', tuition_id: 'r1', slots: [4], amount: 500000, status: 'pending' }];
  const m = run({ students: [cls('a')], tuition, receipts });
  assert.equal(m.fig('1405/10').collected, 1000000 + 0 + 300000); // slot 2 once, slot 3 at its real amount, no manual extra
  assert.ok(m.issues.some(i => i.kind === 'duplicate'));
  assert.equal(m.pendingReceipts.length, 1);
});

test('history stays when a learner is archived later; archived classes are withdrawals, not renewal risks', () => {
  const students = [cls('a', { archived_at: '2026-12-26T10:00:00Z' }), cls('b'), cls('c')];
  const tuition = [row('a9', 'a', '1405/09', DEC, [true, true, true, true]), row('b9', 'b', '1405/09', DEC, [true, true, true, true]), row('c9', 'c', '1405/09', DEC, [true, true, true, true]),
    row('b10', 'b', '1405/10', DEY, [true, true, true, true, true])];
  const activity = [{ action: 'archive_student', entity_id: 'a', created_at: '2026-12-26T10:00:00Z', details: { reason: 'جابجایی شهر', student_name: 'هنرجو a', class_count: 1 } }];
  const m = run({ students, tuition, activity });
  assert.equal(m.fig('1405/09').planned, 3 * 4 * 500000);           // archived a still counts in Azar
  assert.equal(m.fig('1405/09').collected, 3 * 4 * 500000);
  assert.deepEqual(m.follow.filter(f => f.kind === 'renewal').map(f => f.student.id), ['c']);   // b renewed, a withdrew
  assert.equal(m.withdrawals[0].reason, 'جابجایی شهر');
});

test('no renewal alarm while the new month is not prepared yet', () => {
  const students = ['a', 'b', 'c', 'd'].map(id => cls(id));
  const tuition = students.map(s => row(s.id + '9', s.id, '1405/09', DEC, [true, true, true, true])).concat([row('a10', 'a', '1405/10', DEY, [true, true, true, true, true])]);
  const m = run({ students, tuition });
  assert.equal(m.follow.filter(f => f.kind === 'renewal').length, 0);
  assert.ok(m.issues.some(i => i.kind === 'not-ready'));
});

test('unique learners vs class enrolments: one learner with two instruments', () => {
  const students = [cls('a', { profile_id: 'P1' }), cls('a2', { profile_id: 'P1', subject: 'پیانو', teacher_id: 't2' }), cls('b')];
  const tuition = students.map(s => row('r' + s.id, s.id, '1405/10', DEY, [true, true, true, true, true]));
  const f = run({ students, tuition }).fig('1405/10');
  assert.equal(f.classes, 3); assert.equal(f.learners, 2);
});

test('historical teacher attribution follows payment instructor, then the month\'s sessions, not today\'s teacher', () => {
  const students = [cls('a', { teacher_id: 't2' }), cls('b', { teacher_id: 't2' })];
  const tuition = [row('ra', 'a', '1405/09', DEC, [true, true, true, true]), row('rb', 'b', '1405/09', DEC, [true, true, true, true])];
  const sessions = DEC.map((d, i) => ({ id: 's' + i, student_id: 'b', starts_at: d + 'T12:30:00Z', status: 'completed', teacher_share: 300000 }));
  const m = run({ students, tuition, sessions, sessionInstructors: sessions.map(s => ({ session_id: s.id, teacher_id: 't1' })), paymentInstructors: [{ record_key: 'monthly-manual:ra', student_id: 'a', teacher_id: 't1' }] });
  const perf = m.performance('teacher', '1405/09');
  assert.equal(perf.length, 1); assert.equal(perf[0].key, 't1'); assert.equal(perf[0].classes, 2);
});

test('Persian month boundaries and Tehran time: a session at 00:30 Tehran on the first day belongs to the new month', () => {
  // 2026-12-21T21:00Z is 2026-12-22 00:30 in Tehran, the first day of 1405/10
  const students = [cls('a')];
  const sessions = [{ id: 's1', student_id: 'a', starts_at: '2026-12-21T21:00:00Z', status: 'completed' }];
  const m = run({ students, tuition: [row('r', 'a', '1405/10', ['2026-12-22'], [true])], sessions });
  assert.equal(m.rows[0].slots[0].session.id, 's1');
  assert.equal(A.tehranDay('2026-12-21T21:00:00Z'), '2026-12-22');
});

test('actual cash result vs forecast: forecast is separate and conservative', () => {
  const students = ['a', 'b', 'c', 'd'].map(id => cls(id));
  const tuition = students.map(s => row(s.id + '9', s.id, '1405/09', DEC, [true, true, true, s.id !== 'd'])).concat(['a', 'b', 'c'].map(id => row(id + '10', id, '1405/10', DEY, [true, true, false, false, false])));
  const expenses = [{ id: 'e1', amount: 1000000, expense_date: '2026-12-25' }];
  const m = run({ students, tuition, expenses });
  const f = m.fig('1405/10');
  assert.equal(f.collected, 3 * 2 * 500000);
  assert.equal(f.cashResult, Math.round(3000000 * 0.4) - 1000000);
  const fc = m.forecast('1405/10');
  assert.equal(fc.available, true);
  assert.equal(fc.renewRate, 3 / 4);
  assert.equal(fc.classes, 2);                                   // floor(3 × 0.75): no new enrolments assumed
  assert.ok(fc.cash <= fc.planned);
});

test('follow-up signals carry evidence: repeated absences, last paid session, missing makeup, unmarked attendance', () => {
  const students = [cls('a'), cls('b')];
  const tuition = [row('ra', 'a', '1405/10', DEY, [true, true, true, true, false]), row('rb', 'b', '1405/10', DEY, [true, true, true, false, false])];
  const sessions = [
    { id: 'a1', student_id: 'a', starts_at: '2026-12-22T12:30:00Z', status: 'absent' }, { id: 'a2', student_id: 'a', starts_at: '2026-12-29T12:30:00Z', status: 'absent' },
    { id: 'b1', student_id: 'b', starts_at: '2026-12-22T12:30:00Z', status: 'teacher_cancelled' }, { id: 'b2', student_id: 'b', starts_at: '2026-12-29T12:30:00Z', status: 'completed' }];
  const m = run({ students, tuition, sessions }, '2027-01-06');
  const kinds = k => m.follow.filter(f => f.kind === k).map(f => f.student.id);
  assert.deepEqual(kinds('absence'), ['a']);
  assert.deepEqual(kinds('makeup'), ['b']);
  assert.deepEqual(kinds('last-paid'), ['a']);                    // a's last paid session 2027-01-12 is within 7 days
  assert.deepEqual(m.unmarked.map(u => u.student.id + '@' + u.day).sort(), ['a@2027-01-05', 'b@2027-01-05']);
});

test('schedule: booked minutes per weekday/hour and gaps only between recorded classes', () => {
  const students = [cls('a', { class_time: '16:00:00' }), cls('b', { class_time: '17:00:00' }), cls('c', { class_time: '16:20:00' })];
  const m = run({ students }, '2027-01-06');
  const cell = m.heat.find(c => c.weekday === 1 && c.hour === 16);
  assert.equal(cell.minutes, 40);
  assert.deepEqual(m.gaps.map(g => [g.from, g.to, g.minutes]), [['16:40', '17:00', 20]]);
});

test('daily running totals follow session dates; drafts excluded; future days flagged', () => {
  const m = run({ students: [cls('a'), cls('b')], tuition: [row('ra', 'a', '1405/10', DEY, [true, true, false, true, false]), row('rb', 'b', '1405/10', DEY, [true, true, true, true, true], { published: false })] }, '2027-01-06');
  const d = m.daily('1405/10'), at = day => d.points.find(p => p.day === day);
  assert.equal(d.points.length, 30);
  assert.equal(at('2026-12-29').cumPlanned, 2 * 500000); assert.equal(at('2026-12-29').cumPaid, 2 * 500000);
  assert.equal(at('2027-01-05').cumPaid, 2 * 500000);          // third session unpaid
  assert.equal(at('2027-01-20').cumPlanned, 5 * 500000);        // the draft row adds nothing
  assert.equal(at('2027-01-06').future, false); assert.equal(at('2027-01-07').future, true);
});

test('finance summary separates 60/40 allocations, secretary, other expenses and actual settlements', () => {
 const m = run({students:[cls('a')], tuition:[row('r1','a','1405/10',DEY,[true,true,true,true,true],{session_price:1000000})],
 expenses:[{category:'حقوق منشی',amount:400000,expense_date:'2026-12-25'},{category:'حقوق منشي',amount:100000,expense_date:'2026-12-26'},{category:'اجاره',amount:300000,expense_date:'2026-12-25'},{category:'برق',amount:50000,expense_date:'2026-12-01'}],
 sessions:[{id:'ss',student_id:'a',starts_at:'2026-12-22T14:00:00Z',status:'completed',teacher_share:600000}],
 payroll:[{teacher_id:'t1',amount:200000,created_at:'2026-12-24T09:30:00Z'},{teacher_id:'t1',amount:150000,created_at:'2026-12-01T09:30:00Z'}]});
 const f=m.fig('1405/10');
 assert.equal(f.collected,5000000);assert.equal(f.teacherShare,3000000);assert.equal(f.academyCash,2000000);
 assert.equal(f.expenseDetail.secretary,500000);assert.equal(f.expenseDetail.secretaryCount,2);assert.equal(f.expenseDetail.other,300000);
 assert.equal(f.expenses,800000);assert.equal(f.cashResult,1200000);
 assert.equal(f.teacherEarned,600000);assert.equal(f.teacherSettled,200000);
 assert.equal(m.fig('1405/09').expenseDetail.secretaryCount,0);assert.equal(m.fig('1405/09').teacherSettled,150000);
 assert.ok(m.months.includes('1405/09'));
});
test('loss and missing salary remain distinct, payroll is not deducted twice', () => {
 const m=run({students:[cls('a')],tuition:[row('r','a','1405/10',DEY,[true,false,false,false,false])],
 expenses:[{category:'اجاره',expense_date:'2026-12-25',amount:400000}],payroll:[{teacher_id:'t1',amount:300000,created_at:'2026-12-26T09:30:00Z'}]});
 const f=m.fig('1405/10');assert.equal(f.expenseDetail.secretaryCount,0);assert.equal(f.expenseDetail.other,400000);assert.equal(f.cashResult,-200000);assert.equal(f.teacherSettled,300000);
});
