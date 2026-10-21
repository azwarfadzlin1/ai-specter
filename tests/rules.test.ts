import test from 'node:test';
import assert from 'node:assert/strict';
import { speedAt, distanceAt, freshRun, makeWave, stepRun, avoids, scoreFor, MAX_SPEED, SLIDE_CLEARANCE, DIFFICULTY_STAGES, difficultyAt, waveInterval, laneCount, laneX, requestMove } from '../src/rules.ts';

test('speed increases, caps, and distance integrates both ramp and capped speed', () => {
  assert.equal(speedAt(0),18);
  assert.ok(speedAt(60)>speedAt(20));
  assert.equal(speedAt(10000),MAX_SPEED);
  assert.equal(distanceAt(10),190);
  assert.ok(Math.abs(distanceAt(226)-distanceAt(225)-MAX_SPEED)<0.001);
});

test('Racing has five centered lanes, reachable outer lanes, and physical contacts on both edges',()=>{
 for(const route of ['office','outdoor','suburban','racing'] as const){
  const state=freshRun(route),count=laneCount(route);assert.equal(count,route==='racing'?5:3);
  assert.equal(laneX(route,state.lane),0);assert.equal(state.visualLane,state.lane);
  for(let i=0;i<8;i++)requestMove(state,'right');assert.equal(state.lane,count-1);
  for(let i=0;i<8;i++)requestMove(state,'left');assert.equal(state.lane,0);
 }
 for(const lane of [0,4]){
  const state=freshRun('racing');state.spawnIn=999;state.lane=state.visualLane=lane;
  assert.equal(Math.abs(laneX('racing',lane)),3.2);
  state.entities=[{id:1,lane,z:6.1,kind:'coin',checked:false},{id:2,lane:4-lane,z:6.1,kind:'wall',checked:false}];
  assert.equal(stepRun(state,.05).collected,true);assert.equal(state.coins,1);assert.equal(state.lives,3);
  state.pickups=[{id:3,lane,z:6.1,kind:'heart'}];state.lives=2;assert.equal(stepRun(state,.05).pickup,'heart');assert.equal(state.lives,3);
  state.entities=[{id:4,lane,z:6.1,kind:'wall',checked:false}];assert.equal(stepRun(state,.05).hit,true);assert.equal(state.lives,2);
 }
});
test('every difficulty produces readable clear paths or one uniform jump/slide action',()=>{
 let seed=42;const random=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};
 for(const route of ['office','outdoor','suburban','racing'] as const)for(const stage of DIFFICULTY_STAGES){
  const state=freshRun(route);state.elapsed=stage.at;
  const lanes=Array.from({length:laneCount(route)},(_,i)=>i);
  let reachable=new Set(lanes);let lastForced=-Infinity;let offset=0;
  for(let waveIndex=0;waveIndex<120;waveIndex++){
   const wave=makeWave(state,random);
   const obstacles=wave.filter(e=>e.kind!=='coin'),rowZ=[...new Set(obstacles.map(e=>e.z))].sort((a,b)=>a-b);
   assert.equal(rowZ.length,stage.rows);
   for(const z of rowZ){
    const row=obstacles.filter(e=>e.z===z),blocked=new Set(row.map(e=>e.lane));
    const candidates=lanes.filter(lane=>[...reachable].some(previous=>Math.abs(lane-previous)<=(stage.level<3?lanes.length-1:1)));
    if(blocked.size===lanes.length){
     assert.equal(new Set(row.map(e=>e.kind)).size,1,'mandatory rows cannot mix jump and slide requirements');
     assert.ok(avoids(row[0].kind,.45,0)||avoids(row[0].kind,0,.5));
     const approximateTime=offset+(z-125)/speedAt(state.elapsed);
     assert.ok(approximateTime-lastForced>1,'mandatory actions have time to recover');lastForced=approximateTime;
     reachable=new Set(candidates);
    }else{
     reachable=new Set(candidates.filter(lane=>!blocked.has(lane)));assert.ok(reachable.size,'a path must remain reachable with one lane change');
     const coins=wave.filter(e=>e.kind==='coin'&&e.z>=z&&e.z<z+20);
     assert.equal(coins.length,6);assert.ok(coins.every(e=>!blocked.has(e.lane)));
    }
   }
   offset+=waveInterval(state.elapsed);
  }
 }
});

test('all three supplied hazards can be jumped but cannot be cleared by sliding',()=>{
  for(const kind of ['guardrail','mine','cone'] as const){
    assert.equal(avoids(kind,.45,0),true);
    assert.equal(avoids(kind,0,.5),false);
    const jumped=freshRun();jumped.spawnIn=999;jumped.jump=.5;
    jumped.entities=[{id:1,lane:1,z:6.1,kind,checked:false}];
    assert.equal(stepRun(jumped,.05).hit,false);assert.equal(jumped.lives,3);
  }
});

test('only the selected map hazards spawn from the first wave onwards',()=>{
  const seen=new Set();
  for(const elapsed of [0,15,100])for(const choice of [.3,.5,.9]){
    let calls=0;const state=freshRun();state.elapsed=elapsed;
    const wave=makeWave(state,()=>calls++===0?0:choice);
    for(const entity of wave)if(entity.kind!=='coin')seen.add(entity.kind);
    assert.ok(wave.filter(e=>e.kind!=='coin').every(e=>['guardrail','mine','firewall'].includes(e.kind)));
    assert.ok(wave.filter(e=>e.kind==='coin').every(e=>e.lane>=0&&e.lane<=2));
  }
  assert.deepEqual([...seen].sort(),['firewall','guardrail','mine']);
});

test('collision crossing cannot be skipped; invulnerability avoids double punishment', () => {
  const state=freshRun();state.spawnIn=999;
  state.entities=[{id:1,lane:1,z:6.2,kind:'mine',checked:false},{id:2,lane:1,z:6.3,kind:'cone',checked:false}];
  const events=stepRun(state,.05);
  assert.equal(events.hit,true);assert.equal(state.lives,2);assert.equal(state.entities.filter(e=>e.checked).length,2);
  stepRun(state,.05);assert.equal(state.lives,2);
});
test('coins count once and frame rate does not change distance', () => {
  const state=freshRun();state.spawnIn=999;
  state.entities=[{id:1,lane:1,z:6.1,kind:'coin',checked:false}];
  stepRun(state,.05);stepRun(state,.05);assert.equal(state.coins,1);
  const a=freshRun(),b=freshRun();a.spawnIn=b.spawnIn=999;
  for(let i=0;i<600;i++)stepRun(a,1/60);
  for(let i=0;i<300;i++)stepRun(b,1/30);
  assert.ok(Math.abs(a.distance-b.distance)<.001);
  assert.equal(scoreFor(100.4,2),300);
});

test('a missed coin resets the pickup streak once when it passes the runner',()=>{
  const state=freshRun();state.spawnIn=999;
  state.entities=[{id:1,lane:2,z:6.1,kind:'coin',checked:false}];
  assert.deepEqual((({hit,collected,missedCoin})=>({hit,collected,missedCoin}))(stepRun(state,.05)),{hit:false,collected:false,missedCoin:true});
  assert.deepEqual((({hit,collected,missedCoin})=>({hit,collected,missedCoin}))(stepRun(state,.05)),{hit:false,collected:false,missedCoin:false});
  state.entities=[{id:2,lane:1,z:6.1,kind:'coin',checked:false}];
  assert.deepEqual((({hit,collected,missedCoin})=>({hit,collected,missedCoin}))(stepRun(state,.05)),{hit:false,collected:true,missedCoin:false});
  state.entities=[{id:3,lane:1,z:6.1,kind:'coin',checked:false}];state.jump=.5;
  assert.deepEqual((({hit,collected,missedCoin})=>({hit,collected,missedCoin}))(stepRun(state,.05)),{hit:false,collected:false,missedCoin:true});
});

test('coins require physical lane contact, remain visible when missed, and cannot be collected above their height', () => {
  const missed=freshRun();missed.spawnIn=999;
  missed.entities=[{id:1,lane:2,z:6.1,kind:'coin',checked:false}];
  assert.equal(stepRun(missed,.05).collected,false);assert.equal(missed.coins,0);
  assert.equal(missed.entities.length,1);assert.ok(missed.entities[0].z<6);
  missed.lane=2;for(let i=0;i<3;i++)stepRun(missed,.05);assert.equal(missed.coins,0);
  const jumping=freshRun();jumping.spawnIn=999;jumping.jump=.5;
  jumping.entities=[{id:2,lane:1,z:6.1,kind:'coin',checked:false}];
  assert.equal(stepRun(jumping,.05).collected,false);assert.equal(jumping.lives,3);assert.equal(jumping.entities.length,1);
  const direct=freshRun();direct.spawnIn=999;direct.slide=.4;
  direct.entities=[{id:3,lane:1,z:6.1,kind:'coin',checked:false}];
  assert.equal(stepRun(direct,.05).collected,true);assert.equal(direct.coins,1);assert.equal(direct.entities.length,0);
});


test('each map spawns its own three hazards and keeps a clear coin lane',async()=>{
  const {MAP_HAZARDS,makeWave,freshRun,avoids}=await import('../src/rules.ts');
  const seen=new Set<string>();
  for(const route of Object.keys(MAP_HAZARDS) as (keyof typeof MAP_HAZARDS)[]){
    const kinds=new Set<string>();const state=freshRun(route);
    for(let i=0;i<400;i++)for(const e of makeWave(state))if(e.kind!=='coin'){assert.ok(MAP_HAZARDS[route].some(k=>k===e.kind));kinds.add(e.kind);assert.equal(avoids(e.kind,.45,0),!(e.kind in SLIDE_CLEARANCE));}
    assert.equal(kinds.size,3);
    for(const kind of kinds){assert.equal(seen.has(kind),false,'different maps have exclusive obstacles');seen.add(kind);}
  }
});

test('overhead obstacles require sliding and collide with standing or jumping runners',()=>{
 for(const kind of Object.keys(SLIDE_CLEARANCE) as (keyof typeof SLIDE_CLEARANCE)[]){
  for(const [jump,slide,hit]of [[0,0,true],[.5,0,true],[0,.5,false]]){
   const state=freshRun();state.spawnIn=999;state.jump=Number(jump);state.slide=Number(slide);
   state.entities=[{id:1,lane:1,z:6.1,kind,checked:false}];
   assert.equal(stepRun(state,.05).hit,hit);assert.equal(state.lives,hit?2:3);
  }
 }
});


test('difficulty starts gently and continues advancing after the speed cap',()=>{
 const snapshot=(seconds:number)=>{
  const state=freshRun();state.elapsed=seconds;
  let obstacles=0,actionRows=0;
  for(let i=0;i<100;i++){
   const wave=makeWave(state,()=>.6);const hazard=wave.filter(e=>e.kind!=='coin');obstacles+=hazard.length;
   for(const z of new Set(hazard.map(e=>e.z)))if(hazard.filter(e=>e.z===z).length===3)actionRows++;
  }
  return {perSecond:obstacles/(100*waveInterval(seconds)),actionRows};
 };
 assert.equal(difficultyAt(0).level,1);assert.equal(difficultyAt(19.99).level,1);
 assert.equal(difficultyAt(20).level,2);assert.equal(difficultyAt(600).level,8);
 const snapshots=DIFFICULTY_STAGES.map(stage=>snapshot(stage.at));
 assert.equal(snapshots[0].actionRows,0);
 for(let i=1;i<snapshots.length;i++)assert.ok(snapshots[i].perSecond>snapshots[i-1].perSecond,'obstacle decisions increase every stage');
 assert.ok(snapshots[7].actionRows>0);assert.equal(speedAt(450),MAX_SPEED);
 const first=freshRun();assert.equal(makeWave(first,()=>.6).filter(e=>e.kind!=='coin').length,1);
 const late=freshRun();late.elapsed=500;makeWave(late);const reset=freshRun();assert.equal(reset.waveCount,0);assert.equal(difficultyAt(reset.elapsed).level,1);
});
