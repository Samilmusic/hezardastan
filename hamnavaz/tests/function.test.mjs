// The student-piano-looper edge function (index.ts + assign.ts), run in node against an in-memory
// fake of the few supabase-js calls it makes. Checks the role gate and the assignment rules.
// node --test tests/function.test.mjs   (needs esbuild through npx)
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { writeFileSync, readFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const fnDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../supabase/functions/student-piano-looper');
const dir = mkdtempSync(path.join(tmpdir(), 'hz-fn-'));
const out = path.join(dir, 'fn.mjs');
writeFileSync(path.join(dir, 'supabase-stub.mjs'), 'export const createClient = (...a) => globalThis.__makeClient(...a);\n');
execFileSync('npx', ['-y', 'esbuild@0.28.2', path.join(fnDir, 'index.ts'), '--bundle', '--format=esm', '--platform=neutral',
  '--external:https://*', '--outfile=' + out, '--log-level=error']);
// point the remote supabase-js import at the in-memory stub
writeFileSync(out, readFileSync(out, 'utf8').replace(/https:\/\/esm\.sh\/@supabase\/supabase-js@[\d.]+/, './supabase-stub.mjs'));

// ---- fake database
const T1 = '11111111-1111-4111-8111-111111111111', T2 = '22222222-2222-4222-8222-222222222222';
const S1 = 'aaaaaaaa-0000-4000-8000-000000000001', S2 = 'aaaaaaaa-0000-4000-8000-000000000002', S3 = 'aaaaaaaa-0000-4000-8000-000000000003', S4 = 'aaaaaaaa-0000-4000-8000-000000000004';
const db = {
  teachers: [{ id: T1, name: 'استاد یک' }, { id: T2, name: 'استاد دو' }],
  academy_staff: [{ user_id: 'u-admin', role: 'admin', teacher_id: null }, { user_id: 'u-t1', role: 'teacher', teacher_id: T1 },
    { user_id: 'u-t2', role: 'teacher', teacher_id: T2 }, { user_id: 'u-sec', role: 'secretary', teacher_id: null }],
  students: [
    { id: S1, user_id: 'u-s1', first_name: 'سارا', last_name: 'الف', subject: 'ویولن', teacher_id: T1, archived_at: null },
    { id: S2, user_id: 'u-s2', first_name: 'نیما', last_name: 'ب', subject: 'گیتار', teacher_id: T1, archived_at: null },
    { id: S3, user_id: 'u-s3', first_name: 'رها', last_name: 'پ', subject: 'سه‌تار', teacher_id: T2, archived_at: null },
    { id: S4, user_id: 'u-s4', first_name: 'قدیمی', last_name: 'ت', subject: 'ویولن', teacher_id: T1, archived_at: '2026-01-01' }],
  hamnavaz_assignments: [],
};
let seq = 0;
function query(table) {
  let rows = () => db[table], filters = [], op = 'select', payload, single = false, order, limit;
  const b = {
    select() { return b; }, single() { single = true; return b; },
    eq(c, v) { filters.push(r => r[c] === v); return b; },
    is(c, v) { filters.push(r => (r[c] ?? null) === v); return b; },
    in(c, vs) { filters.push(r => vs.includes(r[c])); return b; },
    or(expr) { // only the form the function uses: student_id.in.(..),and(student_id.is.null,teacher_id.in.(..))
      const m = /^student_id\.in\.\(([^)]*)\),and\(student_id\.is\.null,teacher_id\.in\.\(([^)]*)\)\)$/.exec(expr);
      if (!m) throw new Error('unexpected or(): ' + expr);
      const a = m[1].split(','), t = m[2].split(',');
      filters.push(r => a.includes(r.student_id) || (r.student_id == null && t.includes(r.teacher_id))); return b;
    },
    order(c, o = {}) { order = [c, o.ascending !== false]; return b; }, limit(n) { limit = n; return b; },
    insert(v) { op = 'insert'; payload = v; return b; }, update(v) { op = 'update'; payload = v; return b; },
    then(ok, fail) {
      try {
        if (op === 'insert') { const row = { id: `00000000-0000-4000-8000-${String(++seq).padStart(12, '0')}`, created_at: new Date(Date.now() + seq).toISOString(), archived_at: null, ...payload }; db[table].push(row); return Promise.resolve({ data: single ? row : [row], error: null }).then(ok, fail); }
        let list = rows().filter(r => filters.every(f => f(r)));
        if (op === 'update') { list.forEach(r => Object.assign(r, payload)); return Promise.resolve({ data: null, error: null }).then(ok, fail); }
        if (order) list = [...list].sort((x, y) => (x[order[0]] < y[order[0]] ? -1 : 1) * (order[1] ? 1 : -1));
        if (limit) list = list.slice(0, limit);
        return Promise.resolve({ data: single ? list[0] : structuredClone(list), error: null }).then(ok, fail);
      } catch (e) { return Promise.reject(e).then(ok, fail); }
    },
  };
  return b;
}
globalThis.__makeClient = () => ({
  from: query,
  auth: { getUser: async t => (t.startsWith('u-') ? { data: { user: { id: t } }, error: null } : { data: null, error: { message: 'bad' } }) },
  storage: { from: () => ({ download: async () => ({ data: new Blob(['pack']), error: null }) }) },
});
let handler;
globalThis.Deno = { env: { get: k => 'x-' + k }, serve: h => { handler = h; } };
await import(out);

const call = async (user, body) => {
  const r = await handler(new Request('https://f/', { method: 'POST', headers: { Authorization: 'Bearer ' + user, 'Content-Type': 'application/json', Origin: 'https://avayehezardastan.com' }, body: JSON.stringify(body) }));
  const text = await r.text();
  let json; try { json = JSON.parse(text); } catch { json = null; }
  return { status: r.status, json, text };
};
const ARR = { blocks: [{ chord: 'Am', bars: 2 }, { chord: 'F', bars: 1 }, { chord: 'E7', bars: 1 }], bpm: 72, meter: '4/4', pattern: 'ballad', source: 'chords', practice: { ramp: true, startPct: 60, step: 4, every: 2 } };

test('asset gate unchanged: roles, bundle, packs', async () => {
  assert.equal((await call('bad', { asset: 'bundle' })).status, 401);
  assert.equal((await call('u-sec', { asset: 'bundle' })).status, 403);
  assert.equal((await call('u-s1', { asset: '../x' })).status, 404);
  const b = await call('u-s1', { asset: 'bundle' });
  assert.equal(b.status, 200); assert.equal(typeof b.json.js, 'string');
  assert.equal((await call('u-t1', { asset: 'manifest.json' })).status, 200);
  assert.equal((await call('u-admin', { asset: 'pack-0.bin' })).text, 'pack');
  assert.equal((await call('u-s4x', { asset: 'permit' })).status, 403, 'no active registration');
});

test('teacher context lists only their active students', async () => {
  const r = await call('u-t1', { action: 'assign-ctx' });
  assert.equal(r.json.mode, 'staff');
  assert.deepEqual(r.json.students.map(s => s.name).sort(), ['سارا الف', 'نیما ب']);
  assert.equal(r.json.ownTeachers[0].name, 'استاد یک');
  assert.equal((await call('u-s1', { action: 'assign-ctx' })).json.mode, 'student');
  assert.equal((await call('u-admin', { action: 'assign-ctx' })).json.students.length, 3);
  assert.equal((await call('u-sec', { action: 'assign-ctx' })).status, 403);
});

test('sending: own students only, sanitised, and students see what is theirs', async () => {
  const one = await call('u-t1', { action: 'assign-save', title: '  تمرین سارا ', note: 'آهسته', student_id: S1, arrangement: { ...ARR, extra: '<script>' } });
  assert.equal(one.status, 200, one.text);
  const all = await call('u-t1', { action: 'assign-save', title: 'همه', student_id: null, arrangement: ARR });
  assert.equal(all.status, 200, all.text);
  assert.equal((await call('u-t1', { action: 'assign-save', title: 'x', student_id: S3, arrangement: ARR })).status, 403, 'other teacher\'s student');
  assert.equal((await call('u-t1', { action: 'assign-save', title: 'x', student_id: S4, arrangement: ARR })).status, 404, 'archived');
  assert.equal((await call('u-t1', { action: 'assign-save', title: '', arrangement: ARR })).status, 400);
  assert.equal((await call('u-t1', { action: 'assign-save', title: 'x', arrangement: { blocks: [{ chord: '<b>', bars: 1 }] } })).status, 400);
  assert.equal((await call('u-s1', { action: 'assign-save', title: 'x', arrangement: ARR })).status, 403, 'students cannot send');
  const stored = db.hamnavaz_assignments.find(a => a.title === 'تمرین سارا');
  assert.equal(stored.extra, undefined); assert.equal(stored.arrangement.extra, undefined);
  assert.equal(stored.teacher_id, T1); assert.equal(stored.author, 'u-t1');
  assert.deepEqual(stored.arrangement.practice, { range: false, from: 0, to: 0, ramp: true, startPct: 60, step: 4, every: 2, countIn: false });

  const sara = (await call('u-s1', { action: 'assign-list' })).json.items.map(i => i.title).sort();
  assert.deepEqual(sara, ['تمرین سارا', 'همه']);
  const nima = (await call('u-s2', { action: 'assign-list' })).json.items.map(i => i.title);
  assert.deepEqual(nima, ['همه']);
  assert.deepEqual((await call('u-s3', { action: 'assign-list' })).json.items, []);
  const t2 = (await call('u-t2', { action: 'assign-list' })).json.items;
  assert.deepEqual(t2, [], 'teacher 2 does not see teacher 1');
  const t1 = (await call('u-t1', { action: 'assign-list' })).json.items;
  assert.equal(t1.length, 2); assert.equal(t1.find(i => i.student_id).student, 'سارا الف');
  assert.equal((await call('u-admin', { action: 'assign-list' })).json.items.length, 2);
  assert.equal((await call('u-admin', { action: 'assign-save', title: 'از مدیر', student_id: S3, arrangement: ARR })).status, 200);
  assert.equal((await call('u-s3', { action: 'assign-list' })).json.items[0].teacher, 'استاد دو');
});

test('deleting: own or admin; archived ones disappear', async () => {
  const id = db.hamnavaz_assignments.find(a => a.title === 'همه').id;
  assert.equal((await call('u-t2', { action: 'assign-delete', id })).status, 403);
  assert.equal((await call('u-s2', { action: 'assign-delete', id })).status, 403);
  assert.equal((await call('u-t1', { action: 'assign-delete', id })).status, 200);
  assert.deepEqual((await call('u-s2', { action: 'assign-list' })).json.items, []);
  assert.equal((await call('u-t1', { action: 'assign-delete', id })).status, 404);
});

test('request size: assets stay small, unknown actions refused', async () => {
  assert.equal((await call('u-t1', { action: 'assign-nope' })).status, 404);
  assert.equal((await call('u-t1', { asset: 'bundle', pad: 'x'.repeat(300) })).status, 404);
  assert.equal((await call('u-t1', { action: 'assign-save', title: 'x', arrangement: ARR, pad: 'x'.repeat(70000) })).status, 413);
});
