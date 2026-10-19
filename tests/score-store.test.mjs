import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createScoreStore } from '../server/score-store.mjs';
import { playerNameKey } from '../src/player-name.ts';

test('existing browser-based runs merge by normalized name without deleting history', () => {
  const dataDir=mkdtempSync(join(tmpdir(),'fraud-name-migration-'));
  let store;
  try {
    const legacy=new DatabaseSync(join(dataDir,'fraud-run.sqlite'));
    legacy.exec(`CREATE TABLE runs (id TEXT PRIMARY KEY, player TEXT NOT NULL, name TEXT NOT NULL,
      score INTEGER NOT NULL, distance INTEGER NOT NULL, coins INTEGER NOT NULL, duration REAL NOT NULL, created INTEGER NOT NULL)`);
    const insert=legacy.prepare('INSERT INTO runs VALUES(?, ?, ?, ?, ?, ?, ?, ?)');
    insert.run('old1','browser1','Azwar',100,50,0,1,1);
    insert.run('old2','browser2',' AZWAR ',200,100,0,2,2);
    legacy.close();
    store=createScoreStore({dataDir});
    assert.equal(store.board().players,1);
    assert.equal(store.board().entries[0].score,200);
    assert.equal(store.db.prepare('SELECT COUNT(*) AS count FROM runs').get().count,2);
    assert.equal(playerNameKey(' Ａzwar\t  Intern '),'azwar intern');
    store.close();store=createScoreStore({dataDir});
    assert.equal(store.best('azwar').best,200);
  } finally { store?.close();rmSync(dataDir,{recursive:true,force:true}); }
});

test('Supabase adapter uses server credentials, stable RPCs and fails without a local fallback', async () => {
  const calls=[];
  const store=createScoreStore({url:'https://project.supabase.co',secret:'sb_secret_example',fetcher:async(url,options)=>{
    calls.push({url,options});
    const path=url.pathname;
    if(path.endsWith('/fraud_leaderboard'))return Response.json({players:1,entries:[{name:'Azwar',score:200}]});
    if(path.endsWith('/fraud_personal_best'))return Response.json({best:200,rank:1});
    if(path.endsWith('/fraud_finish_run'))return Response.json({score:200});
    if(path.endsWith('/fraud_sessions'))return Response.json([{player:'azwar',started:1,consumed:0}]);
    if(path.endsWith('/fraud_runs'))return Response.json([{score:200}]);
    return Response.json(null);
  }});
  assert.equal(store.db,null);
  await store.start('token','azwar','Azwar');
  assert.equal((await store.session('token')).player,'azwar');
  assert.equal((await store.save('token',200,100,0,2)).score,200);
  assert.equal((await store.result('token')).score,200);
  assert.equal((await store.best('azwar')).best,200);
  assert.equal((await store.board()).players,1);
  assert.equal(calls[0].options.headers.apikey,'sb_secret_example');
  assert.equal(JSON.parse(calls[0].options.body).p_player,'azwar');
  assert.ok(calls.every(call=>!call.url.href.includes('sb_secret')));
  const offline=createScoreStore({url:'https://project.supabase.co',secret:'sb_secret_example',fetcher:async()=>new Response('provider details',{status:500})});
  await assert.rejects(()=>offline.board(),error=>error.status===503&&!error.message.includes('provider details'));
  assert.throws(()=>createScoreStore({url:'https://project.supabase.co'}),/both/);
});


test('leaderboard returns up to 30 distinct players and only their highest score',()=>{
 const dataDir=mkdtempSync(join(tmpdir(),'fraud-top30-')),store=createScoreStore({dataDir});
 try{
  for(let i=0;i<35;i++)for(let run=0;run<2;run++){
   const token=`rank-${i}-${run}`;store.start(token,`player ${i}`,`Player ${i}`);store.save(token,i*100+run*10,10,0,1);
  }
  const board=store.board();assert.equal(board.entries.length,30);assert.equal(board.players,35);
  assert.equal(new Set(board.entries.map(e=>e.name)).size,30);assert.equal(board.entries[0].score,3410);assert.equal(board.entries[29].score,510);
 }finally{store.close();rmSync(dataDir,{recursive:true,force:true});}
});
