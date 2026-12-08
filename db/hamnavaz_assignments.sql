-- Hamnavaz practice assignments: a teacher (or an admin, for one class) sends an arrangement
-- (chords, tempo, style, optional melody and practice settings) to one student registration
-- or to all of the teacher's active students.
-- Row level security is on with no policies: only the student-piano-looper edge function,
-- with the service role, reads and writes this table, after checking the caller's role.
create table if not exists public.hamnavaz_assignments (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references public.teachers(id) on delete cascade,
  student_id uuid references public.students(id) on delete cascade, -- null: all active students of teacher_id
  author uuid not null,                                                -- auth user who sent it
  title text not null check (char_length(title) between 1 and 80),
  note text not null default '' check (char_length(note) <= 500),
  arrangement jsonb not null check (jsonb_typeof(arrangement) = 'object' and pg_column_size(arrangement) <= 65536),
  created_at timestamptz not null default now(),
  archived_at timestamptz
);
create index if not exists hamnavaz_assignments_teacher on public.hamnavaz_assignments (teacher_id, created_at desc);
create index if not exists hamnavaz_assignments_student on public.hamnavaz_assignments (student_id, created_at desc);
alter table public.hamnavaz_assignments enable row level security;
revoke all on table public.hamnavaz_assignments from anon, authenticated;
comment on table public.hamnavaz_assignments is 'Hamnavaz practice assignments. Accessed only through the student-piano-looper edge function (service role); no RLS policies by design.';
