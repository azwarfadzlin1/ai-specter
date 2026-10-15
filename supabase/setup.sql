-- Run in Supabase SQL Editor. Rerunning does not erase scores.
-- No Auth or Storage bucket required: tables and functions are server-only.
begin;
create table if not exists public.fraud_sessions (
  token uuid primary key, player text not null,
  name text not null check (char_length(name) between 2 and 18),
  started bigint not null, consumed integer not null default 0 check (consumed in (0,1))
);
create index if not exists fraud_sessions_started on public.fraud_sessions(started);
create table if not exists public.fraud_runs (
  id uuid primary key, player text not null, name text not null,
  score integer not null check (score >= 0), distance integer not null check (distance >= 0),
  coins integer not null check (coins >= 0),
  duration double precision not null check (duration >= 0 and duration <= 600.1), created bigint not null
);
create index if not exists fraud_runs_player_score on public.fraud_runs(player, score desc, created);
alter table public.fraud_sessions enable row level security;
alter table public.fraud_runs enable row level security;
revoke all on public.fraud_sessions, public.fraud_runs from anon, authenticated;
grant select, insert, update, delete on public.fraud_sessions, public.fraud_runs to service_role;

create or replace function public.fraud_leaderboard() returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'players', (select count(distinct player) from public.fraud_runs),
    'entries', coalesce((select jsonb_agg(to_jsonb(b) - 'player' order by b.score desc, b.created, b.name) from (
      select * from (
        select distinct on (player) player, name, score, distance, coins, created
        from public.fraud_runs order by player, score desc, created, id
      ) best order by score desc, created, name limit 20
    ) b), '[]'::jsonb)
  );
$$;
create or replace function public.fraud_personal_best(p_player text) returns jsonb
language sql stable set search_path = '' as $$
  with personal as (select coalesce(max(score), 0) as best from public.fraud_runs where player = p_player)
  select jsonb_build_object('best', best, 'rank',
    (select count(*) + 1 from (select max(score) as score from public.fraud_runs group by player) ranks where ranks.score > personal.best)
  ) from personal;
$$;
create or replace function public.fraud_start_run(p_token uuid, p_player text, p_name text) returns void
language plpgsql set search_path = '' as $$
declare now_ms bigint := floor(extract(epoch from clock_timestamp()) * 1000)::bigint;
begin
  delete from public.fraud_sessions where started < now_ms - 86400000;
  insert into public.fraud_sessions(token, player, name, started) values (p_token, p_player, p_name, now_ms);
end;
$$;
-- Row lock ensures simultaneous finish requests save exactly once.
-- Gameplay validation runs in server/index.mjs before this privileged RPC.
create or replace function public.fraud_finish_run(p_token uuid, p_score integer, p_distance integer, p_coins integer, p_duration double precision)
returns jsonb language plpgsql set search_path = '' as $$
declare
  run_session public.fraud_sessions%rowtype;
  saved_score integer;
begin
  select * into run_session from public.fraud_sessions where token = p_token for update;
  if not found then raise exception 'Run expired'; end if;
  if run_session.consumed = 0 then
    insert into public.fraud_runs(id, player, name, score, distance, coins, duration, created)
      values (p_token, run_session.player, run_session.name, p_score, p_distance, p_coins, p_duration,
        floor(extract(epoch from clock_timestamp()) * 1000)::bigint);
    update public.fraud_sessions set consumed = 1 where token = p_token;
  end if;
  select score into saved_score from public.fraud_runs where id = p_token;
  return jsonb_build_object('score', saved_score);
end;
$$;
revoke all on function public.fraud_leaderboard(), public.fraud_personal_best(text),
  public.fraud_start_run(uuid,text,text), public.fraud_finish_run(uuid,integer,integer,integer,double precision)
  from public, anon, authenticated;
grant execute on function public.fraud_leaderboard(), public.fraud_personal_best(text),
  public.fraud_start_run(uuid,text,text), public.fraud_finish_run(uuid,integer,integer,integer,double precision)
  to service_role;
commit;
