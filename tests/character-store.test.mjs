import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createScoreStore} from '../server/score-store.mjs';

test('saved runs credit coins once; purchases persist per normalized name without spending leaderboard points',()=>{
  const dir=mkdtempSync(join(tmpdir(),'fraud-shop-'));let store=createScoreStore({dataDir:dir});
  try{
    assert.deepEqual(store.shop('azwar'),{balance:0,earned:0,owned:['leonard'],equipped:'leonard'});
    assert.throws(()=>store.shop('azwar','buy','james'),/Not enough/);
    assert.throws(()=>store.shop('azwar','equip','swat'),/Unlock/);
    assert.throws(()=>store.shop('azwar','buy','hacker'),/Unknown/);
    store.start('run-one','azwar','Azwar');store.save('run-one',10000,1000,900,50);store.save('run-one',10000,1000,900,50);
    assert.equal(store.shop('azwar').balance,900);
    assert.equal(store.shop('azwar','buy','james').balance,650);
    assert.equal(store.shop('azwar','buy','james').balance,650,'retry does not charge twice');
    assert.equal(store.shop('azwar','buy','ninja').balance,150);
    assert.throws(()=>store.shop('azwar','buy','swat'),/Not enough/);
    assert.equal(store.shop('azwar').balance,150,'failed purchase rolls back');
    assert.equal(store.best('azwar').best,10000,'scores are separate from spending');
    assert.equal(store.shop('someone else').balance,0);
    store.close();store=createScoreStore({dataDir:dir});
    assert.equal(store.shop('azwar').equipped,'ninja');assert.equal(store.shop('azwar').owned.length,3);
    assert.equal(store.shop('azwar','equip','leonard').balance,150);
    store.start('run-two','azwar','AZWAR');store.save('run-two',5000,500,100,25);
    assert.equal(store.shop('azwar').balance,250);
  }finally{store.close();rmSync(dir,{recursive:true,force:true});}
});

test('Supabase shop sends only whitelisted server actions and propagates purchase failures',async()=>{
  let sent;
  const store=createScoreStore({url:'https://example.supabase.co',secret:'sb_secret_fixture',fetcher:async(url,opts)=>{
    sent={path:url.pathname,body:JSON.parse(opts.body)};return Response.json({error:'Not enough coins yet. Keep running!'});
  }});
  await assert.rejects(()=>store.shop('azwar','buy','swat'),e=>e.status===400&&/Not enough/.test(e.message));
  assert.deepEqual(sent,{path:'/rest/v1/rpc/fraud_store',body:{p_player:'azwar',p_action:'buy',p_character:'swat'}});
});

test('Honda Civic purchases cost 1000 coins once and persist with the existing name',()=>{
 const dir=mkdtempSync(join(tmpdir(),'fiuu-civic-'));let store=createScoreStore({dataDir:dir});
 try{store.start('civic-credit','driver','Driver');store.save('civic-credit',10000,5000,1200,200);const profile=store.shop('driver','buy','civic');assert.equal(profile.balance,200);assert.equal(profile.equipped,'civic');assert.ok(profile.owned.includes('civic'));assert.equal(store.shop('driver','buy','civic').balance,200);store.close();store=createScoreStore({dataDir:dir});assert.equal(store.shop('driver').equipped,'civic');assert.equal(store.best('driver').best,10000);}finally{store.close();rmSync(dir,{recursive:true,force:true});}
});
