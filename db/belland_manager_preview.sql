-- Manager-only catalogue for the signed-in portal. The demo has no student data.
create table if not exists public.academy_manager_previews (
  slug text primary key,
  html text not null,
  updated_at timestamptz not null default now()
);
alter table public.academy_manager_previews enable row level security;
revoke all on table public.academy_manager_previews from public, anon, authenticated;
grant select on table public.academy_manager_previews to authenticated;
drop policy if exists manager_preview_read on public.academy_manager_previews;
create policy manager_preview_read
  on public.academy_manager_previews for select to authenticated
  using ((select academy_private.is_admin()));
