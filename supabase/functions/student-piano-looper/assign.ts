// Practice assignments (public.hamnavaz_assignments), reached only through this function.
// Teachers send to their own active students (one, or all of them); admins send to any active
// student; students read what was sent to their registrations. Pure checks are exported for tests.
// deno-lint-ignore-file no-explicit-any

export class Refuse extends Error {
  constructor(public status: number, message: string) { super(message); }
}

const METERS = ['4/4', '3/4', '2/4', '6/8', '12/8'];
const DURS = ['w', 'h', 'q', 'e', 's'];
const int = (v: any, lo: number, hi: number, def: number) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : def; };
const pick = (v: any, list: string[], def: string) => (list.includes(v) ? v : def);
const word = (v: any, re: RegExp, def: string) => (typeof v === 'string' && re.test(v) ? v : def);

// Keeps only the fields the instrument knows, with bounded sizes and values.
export function sanitizeArrangement(a: any) {
  if (!a || typeof a !== 'object' || Array.isArray(a)) throw new Refuse(400, 'تمرین نامعتبر است');
  if (!Array.isArray(a.blocks) || !a.blocks.length || a.blocks.length > 64) throw new Refuse(400, 'تعداد آکوردها باید بین ۱ و ۶۴ باشد');
  const blocks = a.blocks.map((b: any) => {
    if (typeof b?.chord !== 'string' || !/^[A-G][#b]?[A-Za-z0-9#b+°ø()/-]{0,12}$/.test(b.chord)) throw new Refuse(400, 'آکورد نامعتبر');
    return { chord: b.chord, bars: int(b.bars, 1, 8, 1) };
  });
  const out: any = {
    blocks,
    bpm: int(a.bpm, 30, 240, 80),
    meter: pick(a.meter, METERS, '4/4'),
    pattern: word(a.pattern, /^[a-z0-9-]{1,20}$/, 'ballad'),
    sub: word(a.sub, /^[a-z0-9]{1,8}$/, 'auto'),
    dynamics: word(a.dynamics, /^[a-z]{1,12}$/, 'medium'),
    pedal: pick(a.pedal, ['off', 'half', 'on'], 'on'),
    source: pick(a.source, ['chords', 'both', 'melody'], 'chords'),
  };
  if (out.source !== 'chords') {
    const notes = a.score?.notes;
    if (!Array.isArray(notes) || notes.length > 400) throw new Refuse(400, 'ملودی نامعتبر است');
    out.score = { notes: notes.map((n: any, i: number) => {
      const o: any = { id: 'a' + i, dur: pick(n?.dur, DURS, 'q') };
      if (n?.dot) o.dot = true;
      if (n?.rest) o.rest = true; else { o.step = int(n?.step, 0, 70, 35); o.acc = int(n?.acc, -1, 1, 0); }
      return o;
    }) };
  }
  const p = a.practice;
  if (p && typeof p === 'object') out.practice = {
    range: !!p.range, from: int(p.from, 0, 63, 0), to: int(p.to, 0, 63, 0),
    ramp: !!p.ramp, startPct: int(p.startPct, 40, 100, 70), step: int(p.step, 1, 20, 4), every: int(p.every, 1, 8, 2),
    countIn: !!p.countIn,
  };
  return out;
}

export function cleanText(v: any, max: number, required: boolean) {
  const s = typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]/g, ' ').trim() : '';
  if (required && !s) throw new Refuse(400, 'عنوان تمرین را بنویس');
  if (s.length > max) throw new Refuse(400, 'متن خیلی بلند است');
  return s;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const nameOf = (s: any) => `${s.first_name ?? ''} ${s.last_name ?? ''}`.trim();

export interface Who { uid: string; admin: boolean; staff: boolean; teacherIds: string[] }

async function q(p: PromiseLike<{ data: any; error: any }>) {
  const { data, error } = await p;
  if (error) throw new Refuse(503, 'ارتباط برقرار نشد');
  return data;
}

export async function handleAssign(db: any, who: Who, body: any) {
  const T = () => db.from('hamnavaz_assignments');
  const teachersById = async (ids: string[]) => {
    const list = ids.length ? await q(db.from('teachers').select('id,name').in('id', [...new Set(ids)])) : [];
    return new Map(list.map((t: any) => [t.id, t.name]));
  };
  const cols = 'id,teacher_id,student_id,title,note,arrangement,created_at';

  if (body.action === 'assign-ctx') {
    if (!who.staff) return { mode: 'student' };
    let sq = db.from('students').select('id,first_name,last_name,subject,teacher_id').is('archived_at', null).order('first_name');
    if (!who.admin) sq = sq.in('teacher_id', who.teacherIds.length ? who.teacherIds : ['00000000-0000-0000-0000-000000000000']);
    const students = await q(sq);
    const names = await teachersById([...students.map((s: any) => s.teacher_id), ...who.teacherIds]);
    return {
      mode: 'staff', admin: who.admin, ownTeachers: who.teacherIds.map(id => ({ id, name: names.get(id) ?? '' })),
      students: students.map((s: any) => ({ id: s.id, name: nameOf(s), subject: s.subject, teacher_id: s.teacher_id, teacher: names.get(s.teacher_id) ?? '' })),
    };
  }

  if (body.action === 'assign-list') {
    let rows: any[];
    if (who.staff) {
      let lq = T().select(cols).is('archived_at', null).order('created_at', { ascending: false }).limit(60);
      if (!who.admin) {
        if (!who.teacherIds.length) return { items: [] };
        lq = lq.in('teacher_id', who.teacherIds);
      }
      rows = await q(lq);
    } else {
      const regs = await q(db.from('students').select('id,teacher_id').eq('user_id', who.uid).is('archived_at', null));
      if (!regs.length) return { items: [] };
      const ids = regs.map((r: any) => r.id).join(','), tids = [...new Set(regs.map((r: any) => r.teacher_id))].join(',');
      rows = await q(T().select(cols).is('archived_at', null)
        .or(`student_id.in.(${ids}),and(student_id.is.null,teacher_id.in.(${tids}))`)
        .order('created_at', { ascending: false }).limit(40));
    }
    const names = await teachersById(rows.map(r => r.teacher_id));
    const sids = rows.map(r => r.student_id).filter(Boolean);
    const studs = who.staff && sids.length ? await q(db.from('students').select('id,first_name,last_name').in('id', [...new Set(sids)])) : [];
    const sname = new Map(studs.map((s: any) => [s.id, nameOf(s)]));
    return { items: rows.map(r => ({ ...r, teacher: names.get(r.teacher_id) ?? '', student: r.student_id ? (sname.get(r.student_id) ?? '') : null })) };
  }

  if (!who.staff) throw new Refuse(403, 'فقط استاد و مدیر می‌توانند تمرین بفرستند');

  if (body.action === 'assign-save') {
    const title = cleanText(body.title, 80, true), note = cleanText(body.note, 500, false);
    const arrangement = sanitizeArrangement(body.arrangement);
    let teacher_id: string, student_id: string | null = null;
    if (body.student_id) {
      if (!UUID.test(String(body.student_id))) throw new Refuse(400, 'هنرجو نامعتبر');
      const rows = await q(db.from('students').select('id,teacher_id').eq('id', body.student_id).is('archived_at', null).limit(1));
      if (!rows.length) throw new Refuse(404, 'این هنرجو پیدا نشد');
      if (!who.admin && !who.teacherIds.includes(rows[0].teacher_id)) throw new Refuse(403, 'این هنرجو در کلاس شما نیست');
      teacher_id = rows[0].teacher_id; student_id = rows[0].id;
    } else {
      const t = String(body.teacher_id ?? (who.teacherIds.length === 1 ? who.teacherIds[0] : ''));
      if (!UUID.test(t)) throw new Refuse(400, 'استاد را مشخص کن');
      if (!who.admin && !who.teacherIds.includes(t)) throw new Refuse(403, 'فقط برای هنرجوهای خودتان');
      if (who.admin && !(await q(db.from('teachers').select('id').eq('id', t).limit(1))).length) throw new Refuse(404, 'استاد پیدا نشد');
      teacher_id = t;
    }
    const row = await q(T().insert({ teacher_id, student_id, author: who.uid, title, note, arrangement }).select('id').single());
    return { ok: true, id: row.id };
  }

  if (body.action === 'assign-delete') {
    if (!UUID.test(String(body.id))) throw new Refuse(400, 'نامعتبر');
    const rows = await q(T().select('id,teacher_id').eq('id', body.id).is('archived_at', null).limit(1));
    if (!rows.length) throw new Refuse(404, 'پیدا نشد');
    if (!who.admin && !who.teacherIds.includes(rows[0].teacher_id)) throw new Refuse(403, 'اجازه ندارید');
    await q(T().update({ archived_at: new Date().toISOString() }).eq('id', body.id));
    return { ok: true };
  }
  throw new Refuse(404, 'یافت نشد');
}
