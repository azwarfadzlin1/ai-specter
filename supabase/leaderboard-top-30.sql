-- Update the existing leaderboard without changing saved runs.
begin;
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
revoke all on function public.fraud_leaderboard() from public, anon, authenticated;
grant execute on function public.fraud_leaderboard() to service_role;
commit;
