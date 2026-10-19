import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { createApp } from '../server/index.mjs';
import { distanceAt, scoreFor } from '../src/rules.ts';

test('shared leaderboard validates runs, makes retries idempotent, keeps personal bests, and persists', async()=>{
  const dir=mkdtempSync(join(tmpdir(),'fraud-run-test-'));
  let app=await createApp({production:true,dataDir:dir});
  async function listen(){await new Promise(r=>app.server.listen(0,'127.0.0.1',r));return `http://127.0.0.1:${app.server.address().port}`;}
  let url=await listen();
  const call=async(path,data,headers={})=>{const response=await fetch(url+path,{method:data?'POST':'GET',headers:{...(data?{'Content-Type':'application/json'}:{}),...headers},body:data?JSON.stringify(data):undefined});return {status:response.status,body:await response.json()};};
  const start=async(playerId,name='Runner')=>{const result=await call('/api/runs/start',{playerId,name});assert.equal(result.status,201);return result.body.token;};
  try{
    assert.equal((await call('/api/leaderboard')).body.players,0);
    assert.equal((await call('/api/runs/start',{playerId:randomUUID(),name:'A'})).status,400);
    assert.equal((await call('/api/runs/start',{playerId:randomUUID(),name:'Runner'},{Origin:'https://untrusted.example'})).status,403);
    const player=randomUUID(),token=await start(player,'A real runner');
    const distance=distanceAt(10);
    assert.equal((await call('/api/runs/finish',{token,duration:10,distance,coins:2})).status,400);
    app.db.prepare('UPDATE sessions SET started=? WHERE token=?').run(Date.now()-11000,token);
    assert.equal((await call('/api/runs/finish',{token,duration:10,distance:999999,coins:2})).status,400);
    const saved=await call('/api/runs/finish',{token,duration:10,distance,coins:2});
    assert.equal(saved.status,201);assert.equal(saved.body.score,scoreFor(distance,2));assert.equal(saved.body.rank,1);
    const retry=await call('/api/runs/finish',{token,duration:10,distance,coins:2});
    assert.equal(retry.status,200);assert.equal(retry.body.score,saved.body.score);
    assert.equal(app.db.prepare('SELECT COUNT(*) AS count FROM runs').get().count,1);
    const second=await start(randomUUID(),' a REAL runner ');
    assert.equal((await call('/api/runs/finish',{token:second,duration:0,distance:0,coins:0})).status,201);
    const board=await call('/api/leaderboard');assert.equal(board.body.players,1);assert.equal(board.body.entries.length,1);assert.equal(board.body.entries[0].name,'A real runner');
    assert.equal((await call('/api/player?name=A%20REAL%20RUNNER')).body.best,saved.body.score);
    assert.equal((await call('/api/player?name=New%20runner')).body.best,0);
    const other=await start(randomUUID(),'Another phone');
    await call('/api/runs/finish',{token:other,duration:0,distance:0,coins:0});
    assert.equal((await call('/api/leaderboard')).body.players,2);
    const page=await fetch(url+'/');assert.equal(page.status,200);assert.match(await page.text(),/Fraud Run/);
    const model=await fetch(url+'/models/leonard/leonard.gltf');assert.equal(model.status,200);assert.match(model.headers.get('content-type'),/model\/gltf\+json/);
    const manifest=await model.json();assert.equal(manifest.asset.extras.character,'Leonard');
    const chaser=await fetch(url+'/models/crawl-monster/crawl-monster.gltf');assert.equal(chaser.status,200);
    assert.equal((await chaser.json()).asset.extras.character,'Crawl Monster');
    const texture=await fetch(url+'/models/leonard/Ch31_body-map.png');assert.equal(texture.status,200);assert.match(texture.headers.get('content-type'),/image\/png/);
    assert.ok((await texture.arrayBuffer()).byteLength>0);
    const city=await fetch(url+'/models/city/building-a.glb');assert.equal(city.status,200);assert.match(city.headers.get('content-type'),/model\/gltf-binary/);
    const cityTexture=await fetch(url+'/models/city/Textures/colormap.png');assert.equal(cityTexture.status,200);assert.match(cityTexture.headers.get('content-type'),/image\/png/);
    await app.close();app=await createApp({production:true,dataDir:dir});url=await listen();
    assert.equal((await call('/api/leaderboard')).body.players,2);
  }finally{await app.close();rmSync(dir,{recursive:true,force:true});}
});


test('verified doubled coin earnings save once and become spendable without a schema change',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'fraud-powerup-test-'));const app=await createApp({production:true,dataDir:dir});
 await new Promise(r=>app.server.listen(0,'127.0.0.1',r));const url=`http://127.0.0.1:${app.server.address().port}`;
 const call=async(path,data)=>{const r=await fetch(url+path,{method:data?'POST':'GET',headers:data?{'Content-Type':'application/json'}:undefined,body:data?JSON.stringify(data):undefined});return {status:r.status,body:await r.json()};};
 try{
  const {body:{token}}=await call('/api/runs/start',{name:'Powerup Tester'});
  app.db.prepare('UPDATE sessions SET started=? WHERE token=?').run(Date.now()-11000,token);
  const input={token,duration:10,distance:distanceAt(10),coins:80};
  const saved=await call('/api/runs/finish',input);assert.equal(saved.status,201);assert.equal(saved.body.score,scoreFor(input.distance,80));
  assert.equal((await call('/api/runs/finish',input)).status,200);
  const profile=await call('/api/store?name=Powerup%20Tester');assert.equal(profile.body.balance,80);assert.equal(profile.body.earned,80);
  const extra=await call('/api/runs/start',{name:'Bound Tester'});app.db.prepare('UPDATE sessions SET started=? WHERE token=?').run(Date.now()-11000,extra.body.token);
  assert.equal((await call('/api/runs/finish',{...input,token:extra.body.token,coins:10000})).status,400);
 }finally{await app.close();rmSync(dir,{recursive:true,force:true});}
});
