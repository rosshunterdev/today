-- Fields (D-049): user-titled lists as tiles on the board. Today and This week have rows too, for their place.
-- Same rules as the first migration: devices never delete, never set user_id, never set server_updated_at.

create table public.fields (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null check (char_length(id) between 1 and 64),
  title text not null default '' check (char_length(title) <= 500),
  -- No list of kinds here, so a newer app can add a kind without a migration.
  kind text not null check (char_length(kind) between 1 and 32),
  layout jsonb not null check (jsonb_typeof(layout) = 'object'),
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted boolean not null default false,
  server_updated_at timestamptz not null default clock_timestamp(),
  primary key (user_id, id)
);

create trigger stamp_server_time before insert or update on public.fields
  for each row execute function public.stamp_server_time();
create index fields_pull on public.fields (user_id, server_updated_at);

alter table public.fields enable row level security;
create policy "read own rows" on public.fields for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "add own rows" on public.fields for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "change own rows" on public.fields for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

revoke all on public.fields from anon, authenticated;
grant select, insert, update on public.fields to authenticated;
grant all on public.fields to service_role;

-- Older app versions push only the columns they know; an upsert updates only the columns sent, so this survives.
alter table public.tasks add column field_id text check (char_length(field_id) between 1 and 64);
