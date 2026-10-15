import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import handler from '../api/config.mjs';

test('Vercel handler requires shared storage, uses public URLs, and accepts parsed score requests', async () => {
  const names=['SUPABASE_URL','SUPABASE_SECRET_KEY','PUBLIC_URL'];
  const previous=Object.fromEntries(names.map(name=>[name,process.env[name]]));
  const originalFetch=globalThis.fetch;
  const sessions=new Map(), runs=new Map();
  const board=()=>({players:runs.size?1:0,entries:[...runs.values()]});
  const server=createServer(async(req,res)=>{
    // Model Vercel's body helper: the platform has consumed the stream already.
    if(req.method==='POST'){
      const chunks=[];for await(const chunk of req)chunks.push(chunk);
      try { req.body=JSON.parse(Buffer.concat(chunks).toString()); }
      catch { Object.defineProperty(req,'body',{get(){throw new Error('Malformed body');}}); }
    }
    await handler(req,res);
  });
  let fetchMock;
  try {
    for(const name of names)delete process.env[name];
    await new Promise(r=>server.listen(0,'127.0.0.1',r));
    const base=`http://127.0.0.1:${server.address().port}`;
    const call=async(path,input,raw)=>{
      const response=await originalFetch(base+path,{method:input!==undefined||raw!==undefined?'POST':'GET',
        headers:{'Content-Type':'application/json','x-forwarded-host':'spectre.example.com',Origin:'https://spectre.example.com'},
        body:raw??(input!==undefined?JSON.stringify(input):undefined)});
      return {status:response.status,data:await response.json()};
    };
    assert.equal((await call('/api/config')).status,503);
    process.env.SUPABASE_URL='https://example.supabase.co';
    process.env.SUPABASE_SECRET_KEY='sb_secret_test_only';
    fetchMock=mock.method(globalThis,'fetch',async(url,options)=>{
      const path=new URL(url).pathname, input=options.body?JSON.parse(options.body):null;
      if(path.endsWith('/fraud_start_run')){
        sessions.set(input.p_token,{player:input.p_player,name:input.p_name,started:Date.now(),consumed:0});
        return Response.json(null);
      }
      if(path.endsWith('/fraud_personal_best'))return Response.json({best:runs.size?50:0,rank:1});
      if(path.endsWith('/fraud_leaderboard'))return Response.json(board());
      if(path.endsWith('/fraud_finish_run')){
        const session=sessions.get(input.p_token);session.consumed=1;
        runs.set(input.p_token,{name:session.name,score:input.p_score});return Response.json({score:input.p_score});
      }
      if(path.endsWith('/fraud_sessions'))return Response.json([sessions.get(new URL(url).searchParams.get('token').slice(3))]);
      if(path.endsWith('/fraud_runs'))return Response.json([runs.get(new URL(url).searchParams.get('id').slice(3))]);
      throw new Error('Unexpected provider request');
    });
    const config=await call('/api/config');assert.equal(config.data.joinUrl,'https://spectre.example.com');assert.equal(config.data.public,true);
    assert.equal((await call('/api/runs/start',{},'{broken')).status,400);
    assert.equal((await call('/api/runs/start',{name:'x'.repeat(5000)})).status,413);
    const started=await call('/api/runs/start',{name:' Azwar '});assert.equal(started.status,201);assert.equal(started.data.name,'Azwar');
    const payload={token:started.data.token,duration:0,distance:0,coins:1};
    const finished=await call('/api/runs/finish',payload);assert.equal(finished.status,201);assert.equal(finished.data.score,50);
    assert.equal((await call('/api/runs/finish',payload)).status,200);assert.equal(runs.size,1);
    assert.equal((await call('/api/leaderboard')).data.players,1);
  } finally {
    fetchMock?.mock.restore();
    await new Promise(r=>server.close(r));
    for(const name of names)if(previous[name]===undefined)delete process.env[name];else process.env[name]=previous[name];
  }
});
