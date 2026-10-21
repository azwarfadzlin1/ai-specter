-- Set all paid characters to 250 coins. Run once in Supabase SQL Editor.
-- Existing purchase prices and ownership are preserved; only future purchases use the new price.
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

alter table public.fraud_profiles drop constraint if exists fraud_profiles_equipped_check;
alter table public.fraud_profiles add constraint fraud_profiles_equipped_check check (equipped in ('leonard','james','ninja','swat','civic'));
alter table public.fraud_purchases drop constraint if exists fraud_purchases_character_check;
alter table public.fraud_purchases add constraint fraud_purchases_character_check check (character in ('james','ninja','swat','civic'));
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
