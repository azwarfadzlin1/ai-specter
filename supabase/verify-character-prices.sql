-- Optional regression check after uniform-character-prices.sql.
-- Each test inserts its own 250-coin credit, buys a character, then rolls
-- back the entire test block. No test scores or purchases are retained.
do $verify$
declare character_id text; test_player text; result jsonb;
begin
 foreach character_id in array array['james','ninja','swat','civic'] loop
  test_player := 'qa_' || substr(replace(gen_random_uuid()::text,'-',''),1,12);
  begin
   insert into public.fraud_runs(id,player,name,score,distance,coins,duration,created)
    values(gen_random_uuid(),test_player,'Price verification',12500,0,250,0,0);
   result := public.fraud_store(test_player,'buy',character_id);
   if result ? 'error' or (result->>'balance')::bigint <> 0 or result->>'equipped' <> character_id then
    raise exception '250-coin purchase failed for %: %',character_id,result;
   end if;
   result := public.fraud_store(test_player,'buy',character_id);
   if result ? 'error' or (result->>'balance')::bigint <> 0 then
    raise exception 'Purchase retry failed for %',character_id;
   end if;
   raise exception using errcode='ZX001',message='Rollback verification data';
  exception when sqlstate 'ZX001' then null;
  end;
 end loop;
end $verify$;
select 'All paid characters can be bought once with exactly 250 coins; verification data rolled back.' as verification;
