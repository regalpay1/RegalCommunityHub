-- Expand project tracking and allow residents to read community project updates.
alter table public.cda_projects
  add column if not exists budget numeric not null default 0,
  add column if not exists expenditure numeric not null default 0,
  add column if not exists progress integer not null default 0,
  add column if not exists start_date date,
  add column if not exists end_date date;

alter table public.cda_projects
  drop constraint if exists cda_projects_budget_nonnegative;
alter table public.cda_projects
  add constraint cda_projects_budget_nonnegative check (budget >= 0);

alter table public.cda_projects
  drop constraint if exists cda_projects_expenditure_nonnegative;
alter table public.cda_projects
  add constraint cda_projects_expenditure_nonnegative check (expenditure >= 0);

alter table public.cda_projects
  drop constraint if exists cda_projects_progress_range;
alter table public.cda_projects
  add constraint cda_projects_progress_range check (progress >= 0 and progress <= 100);

create policy resident_read_community_projects
  on public.cda_projects
  for select to authenticated
  using (
    exists (
      select 1 from public.residents r
      where r.cda_id = cda_projects.cda_id
        and r.user_id = auth.uid()
    )
  );
