// Fictional demo database for the portal captures. Every learner, payment, receipt, phone and e-mail here is invented.
// Teacher family names are the ones the public site and app.js already publish.
export const NOW = new Date('2026-12-05T13:50:00Z'); // Saturday 14 Azar 1405, 17:20 Tehran
const hex = s => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7).toString(16).padStart(8, '0');
export const uuid = (kind, n) => `${hex(kind)}-0000-4000-8000-${String(n).padStart(12, '0')}`;
export const USERS = {
  admin: {id: uuid('user', 1), email: 'modir@example.com'},
  secretary: {id: uuid('user', 2), email: 'daftar@example.com'},
  teacher: {id: uuid('user', 3), email: 'ostad@example.com'},
  student: {id: uuid('user', 100), email: '0000000019@students.avayehezardastan.com'},
};
const teacherData = [['اکبری', 'ویولن، ترومپت، آهنگسازی و تنظیم', {'ویولن': [6, 1, 2, 3, 4], 'ترومپت': [1, 3], 'آهنگسازی و تنظیم': [1]}], ['کرمی', 'دف، کاخن، موسیقی کودک', {'دف': [0, 4], 'کاخن': [0], 'موسیقی کودک': [0, 4]}], ['هوشیانی', 'دف، کاخن، جیمبی، هنگ درام', {'دف': [6], 'کاخن': [6], 'جیمبی': [6], 'هنگ درام': [6]}], ['حاجیان', 'گیتار، سلفژ، صداسازی، تئوری موسیقی', {'گیتار': [2], 'سلفژ': [2], 'صداسازی': [2], 'تئوری موسیقی': [2]}], ['علیرضایی', 'تنبک', {'تنبک': [3, 4]}], ['فروقی', 'پیانو، درام، کیبورد', {'پیانو': [3], 'درام': [3], 'کیبورد': [3]}], ['رضایی', 'سنتور', {'سنتور': [4]}], ['جعفری', 'تار، سه تار، عود', {'تار': [4], 'سه تار': [4], 'عود': [4]}], ['محسن اکبری', 'نی، آواز، کلارینت، ترومپت', {'نی': [2], 'آواز': [2], 'کلارینت': [2], 'ترومپت': [2]}], ['سلیمانی', 'گیتار فلامنکو', {'گیتار فلامنکو': [1]}], ['ریاحی', 'فیلم برداری و عکاسی، فوتوشاپ، آب رنگ', {'فیلم برداری و عکاسی': [6], 'فوتوشاپ': [6], 'آب رنگ': [6]}], ['سمیه سلیمانی', 'سیاه قلم، نقاشی کودک', {'سیاه قلم': [1, 3], 'نقاشی کودک': [1, 3]}], ['پوربختگان', 'دی جی', {'دی جی': [1]}]];
export const teachers = teacherData.map((a, i) => ({id: uuid('teacher', i + 1), name: a[0], subjects: a[1].split('، '), subject_days: a[2]}));
const T = name => teachers.find(t => t.name === name).id;
export const TEACHER_ID = T('فروقی'), ADMIN_TEACHER_ID = T('اکبری');
// [first, last, father, subject, teacher, weekday(0=Sun..6=Sat), time, profile#, discount%, paid flags, session statuses override]
const classRows = [
  ['نگار', 'رستمی', 'بهرام', 'پیانو', 'فروقی', 3, '17:00', 1, 0, [1, 1, 1, 1]],
  ['نگار', 'رستمی', 'بهرام', 'ویولن', 'اکبری', 6, '18:20', 1, 10, [1, 1, 0, 0]],
  ['آرش', 'مرادی', 'کامران', 'سنتور', 'رضایی', 4, '16:00', 2, 0, [1, 1, 1, 1]],
  ['سارا', 'کیانی', 'منصور', 'تار', 'جعفری', 4, '17:20', 3, 0, [1, 1, 0, 0]],
  ['کیان', 'شریفی', 'داریوش', 'گیتار', 'حاجیان', 2, '16:40', 4, 0, [1, 1, 1, 1]],
  ['ترانه', 'نیک‌پور', 'سیاوش', 'ویولن', 'اکبری', 1, '17:00', 5, 0, [1, 1, 1, 0]],
  ['بردیا', 'صالحی', 'فرهاد', 'تنبک', 'علیرضایی', 3, '18:00', 6, 0, [1, 0, 0, 0], {1: 'scheduled'}],
  ['هستی', 'فرهمند', 'بیژن', 'پیانو', 'فروقی', 3, '17:40', 7, 15, [1, 1, 1, 1]],
  ['مهسا', 'توکلی', 'ناصر', 'نی', 'محسن اکبری', 2, '18:00', 8, 0, [1, 1, 0, 0], {1: 'teacher_cancelled'}],
  ['پارسا', 'یگانه', 'خسرو', 'دف', 'کرمی', 0, '16:20', 9, 0, [1, 1, 1, 1]],
  ['الناز', 'بهرامی', 'هوشنگ', 'گیتار فلامنکو', 'سلیمانی', 1, '18:20', 10, 0, [1, 1, 1, 1], {1: 'absent'}],
  ['رادین', 'کاظمی', 'جمشید', 'پیانو', 'فروقی', 3, '16:20', 11, 0, [1, 1, 0, 0]],
  ['آوا', 'صدری', 'پرویز', 'سه تار', 'جعفری', 4, '18:00', 12, 0, [1, 1, 1, 1]],
  ['سپهر', 'نادری', 'اردشیر', 'ویولن', 'اکبری', 6, '17:00', 13, 0, [1, 1, 1, 1]],
  ['آرش', 'مرادی', 'کامران', 'دف', 'هوشیانی', 6, '16:00', 2, 0, [1, 1, 1, 1]],
  ['یاسمن', 'قربانی', 'تورج', 'کیبورد', 'فروقی', 3, '18:20', 14, 0, [1, 1, 1, 1], {0: 'excused'}],
  ['مانی', 'افشار', 'رحیم', 'کیبورد', 'فروقی', 3, '19:00', 15, 0, [0, 0, 0, 0]],
];
const MONTH = {key: '1405/09', starts_on: '2026-11-22', ends_on: '2026-12-21'};
export const academy_months = [MONTH, {key: '1405/10', starts_on: '2026-12-22', ends_on: '2027-01-20'}];
const addDays = (iso, n) => { const d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const datesFor = wd => Array.from({length: 4}, (_, i) => addDays(MONTH.starts_on, wd + 7 * i)); // 2026-11-22 is a Sunday (weekday 0)
export const learner_profiles = [], students = [], monthly_tuition = [], sessions = [], session_instructors = [], monthly_receipts = [];
const profileUser = n => n === 1 ? USERS.student.id : uuid('user', 100 + n);
classRows.forEach((r, i) => {
  const [first_name, last_name, father_name, subject, tname, weekday, time, pn, discount, paid, overrides = {}] = r;
  const id = uuid('class', i + 1), profile_id = uuid('profile', pn), archived = first_name === 'مانی';
  if (!learner_profiles.some(p => p.id === profile_id)) learner_profiles.push({id: profile_id, national_id: '00000000' + String(10 + pn * 9).padStart(2, '0'), user_id: profileUser(pn), archived_at: archived ? '2026-11-28T10:00:00Z' : null, archived_by: archived ? USERS.admin.id : null, archive_reason: archived ? 'توقف کلاس به درخواست هنرجو' : null, created_at: '2026-11-20T08:00:00Z'});
  const s = {id, user_id: profileUser(pn), profile_id, first_name, last_name, father_name, national_id: '00000000' + String(10 + pn * 9).padStart(2, '0'), mobile: '091200000' + String(10 + pn).padStart(2, '0'), email: `honarjoo${pn}@example.com`, birth_date: `${2001 + pn}-0${1 + pn % 9}-1${pn % 9}`, home_phone: '03100000000', address: 'نشانی نمونه، خیابان هنر، پلاک ' + (10 + pn),
    teacher_id: T(tname), subject, weekday, class_time: time + ':00', duration_minutes: 20, session_price: 500000, opening_credit: 0, opening_debt: pn === 4 ? 1000000 : 0, opening_paid: 0, balance_date: '2026-11-22', opening_note: '', rules_accepted_at: '2026-11-21T09:00:00Z', created_at: '2026-11-20T08:00:00Z', archived_at: archived ? '2026-11-28T10:00:00Z' : null};
  students.push(s);
  if (archived) return;
  const dates = datesFor(weekday), unit = Math.round(500000 * (100 - discount) / 100);
  const tid = uuid('tuition', i + 1);
  monthly_tuition.push({id: tid, student_id: id, month_key: MONTH.key, dates, paid: paid.map(Boolean), published: true, note: '', discount_percent: discount, session_price: 500000, credit_session_count: 4, notex_credit: 0, created_at: '2026-11-21T09:00:00Z'});
  dates.forEach((d, k) => {
    const starts_at = `${d}T${time}:00+03:30`, past = new Date(starts_at) < NOW;
    const status = overrides[k] || (past ? (paid[k] ? 'completed' : 'scheduled') : 'scheduled');
    const sid = uuid('session', i * 10 + k + 1);
    sessions.push({id: sid, student_id: id, starts_at, status, makeup_for: null, teacher_share: ['completed', 'absent'].includes(status) ? Math.round(unit * .6) : 0, duration_minutes: 20});
    session_instructors.push({session_id: sid, teacher_id: T(tname)});
  });
  // receipts: paid slots are covered by approved bank receipts (two classes are office-settled without a receipt)
  const paidSlots = paid.map((p, k) => p ? k + 1 : 0).filter(Boolean);
  if (paidSlots.length && ![5, 12].includes(i)) monthly_receipts.push({id: uuid('receipt', i + 1), tuition_id: tid, user_id: profileUser(pn), slots: paidSlots, amount: unit * paidSlots.length, method: i % 3 ? 'card' : 'transfer', reference: 'DEMO-' + (48210 + i * 137), status: 'approved', note: '', created_at: `2026-11-${21 + i % 6}T1${i % 9}:15:00+03:30`, reviewed_at: `2026-11-${23 + i % 6}T10:${10 + i}:00+03:30`, reviewed_by: USERS.admin.id});
});
const C = n => students[n - 1];
// pending receipts awaiting office review
monthly_receipts.push(
  {id: uuid('receipt', 101), tuition_id: uuid('tuition', 2), user_id: USERS.student.id, slots: [3, 4], amount: 900000, method: 'card', reference: 'DEMO-77120', status: 'pending', note: '', created_at: '2026-12-04T19:42:00+03:30', reviewed_at: null, reviewed_by: null},
  {id: uuid('receipt', 102), tuition_id: uuid('tuition', 4), user_id: profileUser(3), slots: [3, 4], amount: 1000000, method: 'transfer', reference: 'DEMO-77342', status: 'pending', note: '', created_at: '2026-12-05T11:05:00+03:30', reviewed_at: null, reviewed_by: null},
  {id: uuid('receipt', 103), tuition_id: uuid('tuition', 12), user_id: profileUser(11), slots: [3], amount: 500000, method: 'card', reference: 'DEMO-77401', status: 'pending', note: '', created_at: '2026-12-05T13:30:00+03:30', reviewed_at: null, reviewed_by: null},
  {id: uuid('receipt', 104), tuition_id: uuid('tuition', 7), user_id: profileUser(6), slots: [2], amount: 500000, method: 'card', reference: 'DEMO-76011', status: 'rejected', note: 'شماره پیگیری با واریز بانکی مطابقت نداشت.', created_at: '2026-11-30T12:00:00+03:30', reviewed_at: '2026-12-01T10:00:00+03:30', reviewed_by: USERS.admin.id});
export const payments = [
  {id: uuid('payment', 1), student_id: C(5).id, terms: 0, amount: 500000, reference: 'DEMO-OLD-1021', status: 'approved', purpose: 'opening_debt', paid_on: '2026-11-25', created_at: '2026-11-25T11:00:00+03:30', reviewed_at: '2026-11-25T12:00:00+03:30', review_note: 'بازپرداخت بخشی از بدهی انتقالی'},
  {id: uuid('payment', 2), student_id: C(3).id, terms: 1, amount: 2000000, reference: 'DEMO-OLD-1034', status: 'approved', purpose: 'tuition', paid_on: '2026-11-23', created_at: '2026-11-23T16:00:00+03:30', reviewed_at: '2026-11-23T17:00:00+03:30', review_note: ''},
  {id: uuid('payment', 3), student_id: C(5).id, terms: 0, amount: 500000, reference: 'DEMO-OLD-1077', status: 'pending', purpose: 'opening_debt', paid_on: '2026-12-04', created_at: '2026-12-04T18:00:00+03:30', reviewed_at: null, review_note: ''},
];
export const expenses = [
  {id: uuid('expense', 1), category: 'اجاره', description: 'اجاره ماهانه ساختمان آموزشگاه · آذر', amount: 4500000, expense_date: '2026-11-22'},
  {id: uuid('expense', 2), category: 'حقوق منشی', description: 'حقوق منشی · آذر', amount: 2500000, expense_date: '2026-11-30'},
  {id: uuid('expense', 3), category: 'برق', description: 'قبض برق دوره', amount: 1350000, expense_date: '2026-11-26'},
  {id: uuid('expense', 4), category: 'گاز', description: 'قبض گاز', amount: 780000, expense_date: '2026-11-29'},
  {id: uuid('expense', 5), category: 'خرید متفرقه', description: 'سیم ویولن، مضراب سنتور و پایه نت', amount: 900000, expense_date: '2026-12-02'},
  {id: uuid('expense', 6), category: 'آب', description: 'قبض آب', amount: 240000, expense_date: '2026-12-03'},
];
export const payroll = [
  {id: uuid('payroll', 1), teacher_id: T('فروقی'), amount: 1500000, reference: 'DEMO-PAY-301', created_at: '2026-12-01T12:00:00+03:30'},
  {id: uuid('payroll', 2), teacher_id: T('اکبری'), amount: 1200000, reference: 'DEMO-PAY-302', created_at: '2026-12-01T12:10:00+03:30'},
  {id: uuid('payroll', 3), teacher_id: T('جعفری'), amount: 900000, reference: 'DEMO-PAY-303', created_at: '2026-12-02T12:00:00+03:30'},
];
export const class_payment_instructors = [];
export const notices = [
  {id: uuid('notice', 1), student_id: null, message: 'کنسرت پایان پاییز هنرجویان، پنجشنبه ۲۶ آذر در سالن آموزشگاه برگزار می‌شود.', created_at: '2026-12-01T09:00:00+03:30'},
  {id: uuid('notice', 2), student_id: C(1).id, message: 'نگار عزیز، دفترچه نت «مقدماتی پیانو» را جلسه بعد همراه داشته باش.', created_at: '2026-12-03T09:00:00+03:30'},
  {id: uuid('notice', 3), student_id: C(9).id, message: 'استاد عدم حضور خود را اعلام کرد. زمان جبرانی توسط دفتر اعلام می‌شود.', created_at: '2026-12-01T15:00:00+03:30'},
];
export const absence_requests = [
  {id: uuid('absence', 1), session_id: uuid('session', 13), student_id: C(2).id, created_at: '2026-12-04T10:00:00+03:30', status: 'pending'},
  {id: uuid('absence', 2), session_id: uuid('session', 151), student_id: C(16).id, created_at: '2026-11-20T10:00:00+03:30', status: 'approved'},
  {id: uuid('absence', 3), session_id: uuid('session', 54), student_id: C(6).id, created_at: '2026-12-05T09:00:00+03:30', status: 'pending'},
];
const enr = (n, first, last, father, subject, tname, weekday, time, status, extra = {}) => ({id: uuid('enroll', n), user_id: uuid('user', 200 + n), national_id: '00000001' + String(10 + n), status, student_id: null, review_note: '', created_at: `2026-12-0${2 + n % 4}T1${n}:20:00+03:30`, reviewed_at: null,
  details: {first_name: first, last_name: last, father_name: father, mobile: '09120000' + String(100 + n), email: `sabtenam${n}@example.com`, birth_date: `${2004 + n}-03-1${n}`, teacher_id: T(tname), subject, weekday, class_time: time, address: 'نشانی نمونه، خیابان موسیقی، کوچه ' + n, home_phone: '03100000000', courses: [{teacher_id: T(tname), subject, weekday, class_time: time}, ...(extra.second ? [extra.second] : [])]}});
export const enrollment_requests = [
  enr(1, 'دریا', 'محمدی', 'سعید', 'پیانو', 'فروقی', 3, '19:00', 'pending'),
  enr(2, 'امیرعلی', 'زمانی', 'حمید', 'گیتار', 'حاجیان', 2, '17:20', 'pending', {second: {teacher_id: T('حاجیان'), subject: 'سلفژ', weekday: 2, class_time: '18:00'}}),
  enr(3, 'رها', 'جلالی', 'مهدی', 'سنتور', 'رضایی', 4, '17:00', 'pending'),
  enr(4, 'نیما', 'عطایی', 'کاوه', 'تنبک', 'علیرضایی', 4, '16:20', 'pending'),
];
export const academy_activity = [
  ['receipt_approved', 'تأیید رسید شهریه'], ['enrollment_approved', 'تأیید ثبت‌نام'], ['session_completed', 'ثبت حضور']].map(([action], i) => ({id: i + 1, actor: USERS.admin.id, action, entity_id: uuid('receipt', i + 1), details: {}, created_at: `2026-12-0${4 - i}T11:00:00+03:30`}));
export const student_feedback = [
  {id: uuid('feedback', 1), user_id: USERS.student.id, student_id: C(1).id, kind: 'appreciation', subject: 'قدردانی از کلاس پیانو', message: 'از صبوری استاد فروغی و برنامه تمرین هفتگی خیلی ممنونم؛ پیشرفتم را حس می‌کنم.', status: 'new', created_at: '2026-12-04T20:10:00+03:30'},
  {id: uuid('feedback', 2), user_id: profileUser(3), student_id: C(4).id, kind: 'suggestion', subject: 'پیشنهاد اتاق تمرین', message: 'اگر عصرهای پنجشنبه یک اتاق برای تمرین قبل از کلاس در دسترس باشد عالی می‌شود.', status: 'new', created_at: '2026-12-03T18:30:00+03:30'},
  {id: uuid('feedback', 3), user_id: profileUser(8), student_id: C(9).id, kind: 'criticism', subject: 'اطلاع‌رسانی لغو کلاس', message: 'لغو جلسه سه‌شنبه دیر اطلاع داده شد؛ لطفاً زودتر در پرتال اعلام شود.', status: 'read', created_at: '2026-12-01T21:00:00+03:30'},
];
export const tuition_bank_account = [{id: true, holder: 'حساب نمونه آموزشگاه (نمایشی)', card: '6037000000000000', iban: 'IR000000000000000000000000', bank_name: 'بانک نمونه', instructions: 'پس از واریز، شماره پیگیری را در همین صفحه ثبت کنید تا دفتر بررسی کند.', updated_at: '2026-11-21T09:00:00Z'}];
export const hezarava_records = [
  {id: uuid('record', 1), actor: USERS.teacher.id, student_id: C(1).id, teacher_id: T('فروقی'), kind: 'teacher_note', subject: 'یادداشت کلاس نگار رستمی · پیانو', message: 'دست چپ در گام دو ماژور روان‌تر شده؛ ریتم نقطه‌دار هنوز نیاز به شمارش بلند دارد.', practice: 'هانون شماره ۱ با مترونوم ۷۲، روزی ۱۰ دقیقه', status: 'approved', review_note: '', created_at: '2026-12-02T18:00:00+03:30'},
  {id: uuid('record', 2), actor: USERS.teacher.id, student_id: C(8).id, teacher_id: T('فروقی'), kind: 'request', subject: 'درخواست جلسه جبرانی · هستی فرهمند', message: 'به‌دلیل اجرای مدرسه، پیشنهاد جبرانی چهارشنبه ۲۵ آذر ساعت ۱۹:۰۰.', practice: '', status: 'pending', review_note: '', created_at: '2026-12-04T12:00:00+03:30'},
  {id: uuid('record', 3), actor: USERS.student.id, student_id: C(2).id, teacher_id: T('اکبری'), kind: 'request', subject: 'درخواست جلسه جبرانی · ویولن', message: 'شنبه ۲۱ آذر امتحان دارم؛ امکان جبرانی در همان هفته هست؟', practice: '', status: 'pending', review_note: '', created_at: '2026-11-26T19:00:00+03:30'},
  {id: uuid('record', 4), actor: USERS.student.id, student_id: C(1).id, teacher_id: T('فروقی'), kind: 'request', subject: 'درخواست غیبت · پیانو', message: 'چهارشنبه ۱۱ آذر سفر بودم و از قبل اطلاع دادم.', practice: '', status: 'reviewed', review_note: 'با استاد هماهنگ شد.', created_at: '2026-11-27T10:00:00+03:30'},
];
export const class_change_requests = [
  {id: uuid('change', 1), user_id: profileUser(5), student_id: C(6).id, previous_schedule: {teacher_id: T('اکبری'), subject: 'ویولن', weekday: 1, class_time: '17:00'}, requested_schedule: {teacher_id: T('اکبری'), subject: 'ویولن', weekday: 2, class_time: '17:40'}, reason: 'ساعت مدرسه در روز دوشنبه تغییر کرده است.', status: 'pending', approved_schedule: null, review_note: '', reviewed_by: null, created_at: '2026-12-04T17:00:00+03:30', reviewed_at: null},
  {id: uuid('change', 2), user_id: USERS.student.id, student_id: C(2).id, previous_schedule: {teacher_id: T('اکبری'), subject: 'ویولن', weekday: 6, class_time: '17:40'}, requested_schedule: {teacher_id: T('اکبری'), subject: 'ویولن', weekday: 6, class_time: '18:20'}, reason: 'بعد از کلاس زبان به آموزشگاه می‌رسم.', status: 'approved', approved_schedule: {teacher_id: T('اکبری'), subject: 'ویولن', weekday: 6, class_time: '18:20'}, review_note: 'از ۷ آذر اعمال شد.', reviewed_by: USERS.admin.id, created_at: '2026-11-23T17:00:00+03:30', reviewed_at: '2026-11-24T10:00:00+03:30'},
];
// practice journal: teacher reviews for the persona learner's piano class (class 1) and others of the same teacher
const rev = (n, classN, date, time, score, strengths, challenges, practice, minutes, due) => ({id: uuid('review', n), student_id: C(classN).id, teacher_id: C(classN).teacher_id, author: USERS.teacher.id, session_id: null, lesson_date: date, lesson_time: time + ':00', score, strengths, challenges, practice, practice_minutes: minutes, due_date: due, version: 1, created_at: date + 'T18:30:00+03:30', updated_at: date + 'T18:30:00+03:30'});
export const lesson_reviews = [
  rev(1, 1, '2026-11-25', '17:00', 7, 'نشستن و فرم دست درست است.', 'انگشت‌گذاری گام دو ماژور هنوز مکث دارد.', 'گام دو ماژور دو اکتاو، هر دست جدا؛ سپس با هم با مترونوم ۶۰', 15, '2026-12-02'),
  rev(2, 1, '2026-12-02', '17:00', 9, 'ریتم یکنواخت و صدای شفاف؛ تمرین هفته قبل کامل انجام شده بود.', 'در میزان‌های ۵ تا ۸ دست چپ عقب می‌ماند.', 'قطعه «والس کوچک» میزان ۱ تا ۱۶ با مترونوم ۷۲؛ میزان‌های ۵ تا ۸ جداگانه', 20, '2026-12-09'),
  rev(3, 8, '2026-12-02', '17:40', 8, 'نت‌خوانی سریع‌تر شده است.', 'پدال را دیر عوض می‌کند.', 'تمرین پدال در آکوردهای دو، فا، سل', 15, '2026-12-09'),
  rev(4, 12, '2026-11-25', '16:20', 6, 'علاقه و تمرکز خوب در کلاس.', 'شمارش ضرب‌ها بلند انجام نمی‌شود.', 'دست‌زدن ریتم درس ۳ همراه مترونوم ۶۰', 10, '2026-12-02'),
  rev(5, 2, '2026-11-28', '18:20', 8, 'آرشه صاف و صدای تمیز روی سیم لا.', 'انگشت سوم کمی بم است.', 'گام لا ماژور یک اکتاو با تیونر', 15, '2026-12-05'),
];
lesson_reviews.forEach(r => { const s = sessions.find(c => c.student_id === r.student_id && c.starts_at.startsWith(r.lesson_date)); r.session_id = s?.id || null; });
export const notex = {
  policy: {id: true, prepaid2: .05, prepaid3: .08, prepaid4: .10, tuition_cap: .15, studio_cap: .40, cafe_monthly: 200, enabled: true},
  catalog: [['cafe', 'چای سیاه تک‌نفره', 50000], ['cafe', 'چای ترش', 65000], ['cafe', 'دمنوش به‌لیمو', 65000], ['cafe', 'دمنوش آویشن', 65000], ['cafe', 'دمنوش گل گاوزبان', 65000], ['cafe', 'دمنوش بهارنارنج', 65000], ['cafe', 'دمنوش نعنا فلفلی', 65000], ['studio', 'ضبط · یک ساعت', 1500000], ['studio', 'آهنگسازی و ساخت ملودی', 7000000], ['studio', 'تنظیم', 20000000], ['studio', 'میکس و مستر', 8000000], ['studio', 'تنظیم، ضبط و میکس پست اینستاگرام', 5000000]].map(([kind, name, price], i) => ({id: uuid('catalog', i + 1), kind, name, price, active: true})),
  ledger: [
    {id: uuid('ledger', 1), profile_id: uuid('profile', 1), delta: 40, label: 'پاداش میانگین ارزیابی ماه · پیانو', source_key: 'grade:demo1', created_at: '2026-11-26T10:00:00+03:30'},
    {id: uuid('ledger', 2), profile_id: uuid('profile', 1), delta: 100, label: 'پاداش پیش‌پرداخت دو ماه', source_key: 'prepaid:demo1', created_at: '2026-11-23T10:00:00+03:30'},
    {id: uuid('ledger', 3), profile_id: uuid('profile', 1), delta: -50, label: 'کافه · چای سیاه تک‌نفره', source_key: 'cafe:demo1', created_at: '2026-11-28T18:00:00+03:30'},
    {id: uuid('ledger', 4), profile_id: uuid('profile', 2), delta: 60, label: 'پاداش پرداخت به‌موقع', source_key: 'ontime:demo2', created_at: '2026-11-24T10:00:00+03:30'},
    {id: uuid('ledger', 5), profile_id: uuid('profile', 7), delta: 20, label: 'پاداش میانگین ارزیابی ماه · پیانو', source_key: 'grade:demo7', created_at: '2026-12-03T10:00:00+03:30'},
  ],
  requests: [
    {id: uuid('nreq', 1), user_id: USERS.student.id, profile_id: uuid('profile', 1), student_id: C(1).id, kind: 'cafe', data: {student_id: C(1).id, profile_id: uuid('profile', 1), kind: 'cafe', points: 65, value_toman: 65000, source_keys: [], data: {student_id: C(1).id, catalog_id: uuid('catalog', 3), tuition_ids: []}, catalog_name: 'دمنوش به‌لیمو', price: 65000, remaining_cash: 0}, points: 65, value_toman: 65000, status: 'pending', note: '', request_key: uuid('nkey', 1), created_at: '2026-12-05T16:40:00+03:30', reviewed_at: null, reviewed_by: null},
    {id: uuid('nreq', 2), user_id: USERS.student.id, profile_id: uuid('profile', 1), student_id: C(1).id, kind: 'cafe', data: {student_id: C(1).id, profile_id: uuid('profile', 1), kind: 'cafe', points: 50, value_toman: 50000, source_keys: [], data: {student_id: C(1).id, catalog_id: uuid('catalog', 1), tuition_ids: []}, catalog_name: 'چای سیاه تک‌نفره', price: 50000, remaining_cash: 0}, points: 50, value_toman: 50000, status: 'approved', note: '', request_key: uuid('nkey', 2), created_at: '2026-11-28T17:50:00+03:30', reviewed_at: '2026-11-28T18:00:00+03:30', reviewed_by: USERS.admin.id},
    {id: uuid('nreq', 3), user_id: profileUser(7), profile_id: uuid('profile', 7), student_id: C(8).id, kind: 'grade', data: {student_id: C(8).id, profile_id: uuid('profile', 7), kind: 'grade', points: 20, value_toman: 20000, source_keys: ['grade:demo8'], data: {student_id: C(8).id, tuition_ids: [uuid('tuition', 8)]}, catalog_name: null, price: null, remaining_cash: null}, points: 20, value_toman: 20000, status: 'pending', note: '', request_key: uuid('nkey', 3), created_at: '2026-12-03T09:00:00+03:30', reviewed_at: null, reviewed_by: null},
  ],
};
export const DB = {teachers: teachers.map(({subject_days, ...t}) => t), students, payments, sessions, session_instructors, notices, absence_requests, expenses, payroll, class_payment_instructors, academy_months, enrollment_requests, monthly_tuition, monthly_receipts, academy_activity, learner_profiles, student_feedback, tuition_bank_account, hezarava_records, class_change_requests, lesson_reviews};
