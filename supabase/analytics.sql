-- Run once in the Supabase SQL Editor alongside comments.sql.
begin;
create table if not exists public.analytics_events (
  id uuid primary key,
  session_id uuid not null,
  event_type text not null check (event_type in ('page_view','game_start','play_heartbeat','donate_view')),
  source text,
  play_seconds integer not null default 0,
  created_at timestamptz not null default now(),
  check (play_seconds = case when event_type='play_heartbeat' then 30 else 0 end),
  check (case when event_type='donate_view' then source is not null and source in ('qr_view','tip_click')
              else source is null end)
);
create unique index if not exists analytics_one_view on public.analytics_events (session_id)
  where event_type='page_view';

alter table public.analytics_events enable row level security;
revoke all on public.analytics_events from public, anon, authenticated;
grant usage on schema public to anon;
grant insert on public.analytics_events to anon;
drop policy if exists "Portal event collection" on public.analytics_events;
create policy "Portal event collection" on public.analytics_events for insert to anon with check (true);

-- Public totals only. Never expose individual visits or rely on a client-side
-- password to protect raw rows. Aggregate in Postgres to avoid REST row limits.
create or replace function public.portal_analytics()
returns jsonb language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'visitors',count(distinct session_id),
    'players',count(distinct session_id) filter (where event_type in ('game_start','play_heartbeat')),
    'seconds',coalesce(sum(play_seconds),0),
    'qr',count(*) filter (where source='qr_view'),
    'tips',count(*) filter (where source='tip_click')
  ) from public.analytics_events;
$$;
revoke all on function public.portal_analytics() from public, authenticated;
grant execute on function public.portal_analytics() to anon;
commit;
