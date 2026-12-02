-- Projects (D-044): a board per project. A step is a task with a project_id; its day is null until it is sent to a day.
-- Same rules as the first migration: devices never delete, never set user_id, never set server_updated_at.

create table public.projects (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null check (char_length(id) between 1 and 64),
  name text not null default '' check (char_length(name) <= 500),
  notes text not null default '' check (char_length(notes) <= 100000),
  position text not null check (char_length(position) between 1 and 500),
  archived boolean not null default false,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted boolean not null default false,
  server_updated_at timestamptz not null default clock_timestamp(),
  primary key (user_id, id)
);

create trigger stamp_server_time before insert or update on public.projects
  for each row execute function public.stamp_server_time();
create index projects_pull on public.projects (user_id, server_updated_at);

alter table public.projects enable row level security;
create policy "read own rows" on public.projects for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "add own rows" on public.projects for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "change own rows" on public.projects for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

revoke all on public.projects from anon, authenticated;
grant select, insert, update on public.projects to authenticated;
grant all on public.projects to service_role;

-- Older app versions push only the columns they know; an upsert updates only the columns sent, so these survive.
alter table public.tasks alter column day drop not null;
alter table public.tasks add column project_id text check (char_length(project_id) between 1 and 64);
alter table public.tasks add column stage text check (stage in ('todo', 'doing'));
alter table public.tasks add column step_position text check (char_length(step_position) between 1 and 500);
