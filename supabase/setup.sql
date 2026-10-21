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
      ) best order by score desc, created, name limit 30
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

-- Run once in Supabase SQL Editor. Preserves all existing runs and scores.
begin;
create table if not exists public.fraud_profiles (
  player text primary key,
  equipped text not null default 'leonard' check (equipped in ('leonard','james','ninja','swat','civic'))
);
create table if not exists public.fraud_purchases (
  player text not null references public.fraud_profiles(player),
  character text not null check (character in ('james','ninja','swat','civic')),
  price integer not null check (price > 0),
  created timestamptz not null default now(),
  primary key (player, character)
);
alter table public.fraud_profiles enable row level security;
alter table public.fraud_purchases enable row level security;
revoke all on public.fraud_profiles, public.fraud_purchases from anon, authenticated;
grant select, insert, update, delete on public.fraud_profiles, public.fraud_purchases to service_role;

-- Serialize purchases for each name. Credit comes only from saved runs.
create or replace function public.fraud_store(p_player text, p_action text default 'profile', p_character text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_earned bigint; v_spent bigint; v_price integer; v_equipped text; v_owned jsonb;
begin
  if p_player is null or length(p_player) < 2 or length(p_player) > 18 then
    return jsonb_build_object('error','Use a nickname between 2 and 18 characters.');
  end if;
  if p_action is null or p_action not in ('profile','buy','equip') then return jsonb_build_object('error','Invalid store action.'); end if;
  insert into fraud_profiles(player) values(p_player) on conflict do nothing;
  select equipped into v_equipped from fraud_profiles where player=p_player for update;
  select coalesce(sum(coins),0) into v_earned from fraud_runs where player=p_player;
  select coalesce(sum(price),0) into v_spent from fraud_purchases where player=p_player;
  if p_action <> 'profile' then
    v_price := case p_character when 'leonard' then 0 when 'james' then 250 when 'ninja' then 250 when 'swat' then 250 when 'civic' then 250 else null end;
    if v_price is null then return jsonb_build_object('error','Unknown character.'); end if;
    if p_character <> 'leonard' and not exists(select 1 from fraud_purchases where player=p_player and character=p_character) then
      if p_action='equip' then return jsonb_build_object('error','Unlock this character first.'); end if;
      if v_earned-v_spent < v_price then return jsonb_build_object('error','Not enough coins yet. Keep running!'); end if;
      insert into fraud_purchases(player,character,price) values(p_player,p_character,v_price);
      v_spent := v_spent + v_price;
    end if;
    update fraud_profiles set equipped=p_character where player=p_player;
    v_equipped := p_character;
  end if;
  select jsonb_build_array('leonard') || coalesce(jsonb_agg(character order by created), '[]'::jsonb)
    into v_owned from fraud_purchases where player=p_player;
  return jsonb_build_object('balance',greatest(0,v_earned-v_spent),'earned',v_earned,'owned',v_owned,'equipped',v_equipped);
end $$;
revoke all on function public.fraud_store(text,text,text) from public, anon, authenticated;
grant execute on function public.fraud_store(text,text,text) to service_role;
create index if not exists fraud_runs_player_coins on public.fraud_runs(player) include (coins);
commit;
