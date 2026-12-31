-- Run once in the Supabase SQL Editor for the portal's public Driver Log.
-- Existing rows in public.comments will be visible to site visitors.
begin;
create table if not exists public.comments (
  id uuid primary key default gen_random_uuid(),
  driver_name text not null default 'Anonymous driver',
  note text not null,
  created_at timestamptz not null default now()
);
alter table public.comments add column if not exists admin_reply text,
  add column if not exists replied_at timestamptz;
create index if not exists comments_recent on public.comments (created_at desc);
alter table public.comments enable row level security;
grant usage on schema public to anon;
grant select (id, driver_name, note, created_at, admin_reply, replied_at), insert (driver_name, note)
  on public.comments to anon;

drop policy if exists "Driver log public feed" on public.comments;
create policy "Driver log public feed" on public.comments for select to anon using (true);
drop policy if exists "Driver log new notes" on public.comments;
create policy "Driver log new notes" on public.comments for insert to anon
  with check (admin_reply is null and replied_at is null
    and char_length(btrim(driver_name)) between 1 and 48
    and char_length(note) <= 500 and note ~ '[^[:space:]]');

do $$
declare
  seq text := pg_get_serial_sequence('public.comments','id');
begin
  if seq is not null then
    execute format('grant usage on sequence %s to anon',seq);
  end if;
  if not exists (select from pg_publication_tables where pubname='supabase_realtime'
      and schemaname='public' and tablename='comments') then
    alter publication supabase_realtime add table public.comments;
  end if;
end $$;
commit;
