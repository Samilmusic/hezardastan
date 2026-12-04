-- Online trial requests only. No changes to in-person accounts, tuition or lessons.
create table public.diyar_nava_intros (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  contact_email text not null default lower(auth.jwt()->>'email') check (char_length(contact_email) between 3 and 254),
  display_name text not null check (char_length(btrim(display_name)) between 2 and 90),
  audience text not null check (audience in ('child','adult')),
  instrument text not null check (instrument in ('unsure','setar','tar','santur','ney','kamancheh','daf','tombak','piano','guitar','violin')),
  skill text not null check (skill in ('first','continuing','piece')),
  preferred_tz text not null check (preferred_tz ~ '^[A-Za-z0-9_/+.-]{1,80}$'),
  preferred_at timestamptz not null,
  created_at timestamptz not null default now(),
  status text not null default 'pending' check (status in ('pending','confirmed','completed','closed')),
  meeting_at timestamptz,
  office_note text check (char_length(office_note) <= 600),
  meeting_url text check (char_length(meeting_url) <= 500 and meeting_url ~ '^https://((([A-Za-z0-9-]+\.)?zoom\.us)|meet\.google\.com)/[A-Za-z0-9_./?=&%+-]+$'),
  teacher_name text check (char_length(teacher_name) <= 90),
  followup text check (char_length(followup) <= 600),
  check (status <> 'confirmed' or (meeting_at is not null and meeting_url is not null and char_length(btrim(teacher_name)) >= 2 and teacher_name is not null)),
  check (status = 'confirmed' or meeting_url is null)
);
alter table public.diyar_nava_intros enable row level security;
revoke all on public.diyar_nava_intros from public, anon, authenticated;
grant select on public.diyar_nava_intros to authenticated;
grant insert(display_name,audience,instrument,skill,preferred_tz,preferred_at) on public.diyar_nava_intros to authenticated;
grant update(status,meeting_at,meeting_url,teacher_name,followup,office_note) on public.diyar_nava_intros to authenticated;
create policy diyar_learner_read on public.diyar_nava_intros for select to authenticated
  using (user_id = (select auth.uid()));
create policy diyar_learner_apply on public.diyar_nava_intros for insert to authenticated
  with check (user_id = (select auth.uid()) and contact_email = lower((select auth.jwt())->>'email')
    and status = 'pending' and preferred_at > now() and preferred_at <= now() + interval '90 days');
create policy diyar_office_read on public.diyar_nava_intros for select to authenticated
  using ((select academy_private.is_office()));
create policy diyar_office_schedule on public.diyar_nava_intros for update to authenticated
  using ((select academy_private.is_office())) with check ((select academy_private.is_office()));
