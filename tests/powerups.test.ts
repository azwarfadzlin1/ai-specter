import test from 'node:test';
import assert from 'node:assert/strict';
import {freshRun,stepRun,activateAbility,applyPowerup,scoreFor,maxCoinsForDistance,distanceAt,pickupKind} from '../src/rules.ts';
const run=(character:Parameters<typeof freshRun>[1]='leonard')=>{const state=freshRun('office',character);state.spawnIn=999;return state;};
function barrier(state:ReturnType<typeof freshRun>,lane=1,z=6.1){state.entities.push({id:state.nextId++,lane,z,kind:'guardrail',checked:false});}
function tick(state:ReturnType<typeof freshRun>,seconds:number){for(let t=0;t<seconds-1e-7;t+=.05)stepRun(state,Math.min(.05,seconds-t),()=>.5);}

test('Second Wind restores one missing heart once per run and cannot resurrect an ended run',()=>{
 const state=run();assert.equal(activateAbility(state),false);state.lives=1;assert.equal(activateAbility(state),true);assert.equal(state.lives,2);
 state.lives=1;assert.equal(activateAbility(state),false);assert.equal(state.lives,1);
 const ended=run();ended.lives=0;ended.ended=true;assert.equal(activateAbility(ended),false);
 assert.equal(run().abilityUsed,false);
});
test('ghost mode ignores collisions for four seconds, then expires, with a 35 second cooldown',()=>{
 const state=run('james');assert.equal(activateAbility(state),true);barrier(state);assert.equal(stepRun(state,.05).hit,false);assert.equal(state.lives,3);
 assert.equal(activateAbility(state),false);tick(state,4);barrier(state);assert.equal(stepRun(state,.05).hit,true);assert.equal(state.lives,2);
 tick(state,31);assert.equal(activateAbility(state),true);assert.equal(state.ghost,4);
});
test('shield is consumed before armour, one contact consumes one protection, armour recharges in game time',()=>{
 const state=run('swat');applyPowerup(state,'shield');barrier(state);barrier(state);
 assert.equal(stepRun(state,.05).blocked,true);assert.equal(state.shield,0);assert.equal(state.armour,true);assert.equal(state.lives,3);
 tick(state,1.6);barrier(state);assert.equal(stepRun(state,.05).blocked,true);assert.equal(state.armour,false);assert.equal(state.cooldown,40);
 tick(state,1.6);barrier(state);assert.equal(stepRun(state,.05).hit,true);assert.equal(state.lives,2);
 tick(state,38.4);assert.equal(state.armour,true);assert.equal(activateAbility(state),false);
});
test('hearts clamp at three, pickups refresh durations, and expired shields do not block damage',()=>{
 const state=run();applyPowerup(state,'heart');assert.equal(state.lives,3);state.lives=1;applyPowerup(state,'heart');assert.equal(state.lives,2);
 applyPowerup(state,'shield');tick(state,2);applyPowerup(state,'shield');assert.equal(state.shield,12);
 tick(state,12.1);barrier(state);assert.equal(stepRun(state,.05).hit,true);
});
test('physical pickups need lane and height contact and apply only once',()=>{
 const state=run();state.lives=1;
 state.pickups=[{id:1,lane:2,z:6.1,kind:'heart'}];assert.equal(stepRun(state,.05).pickup,null);assert.equal(state.lives,1);
 state.pickups=[{id:2,lane:1,z:6.1,kind:'heart'}];state.jump=.5;assert.equal(stepRun(state,.05).pickup,null);assert.equal(state.lives,1);
 state.jump=0;state.pickups=[{id:3,lane:1,z:6.1,kind:'heart'}];assert.equal(stepRun(state,.05).pickup,'heart');assert.equal(state.lives,2);
 stepRun(state,.05);assert.equal(state.lives,2);assert.equal(state.pickups.length,0);
});
test('only magnet attracts nearby coins; double coins credits exactly twice and stops after expiry',()=>{
 const state=run();state.entities=[{id:1,lane:0,z:18,kind:'coin',checked:false},{id:2,lane:2,z:60,kind:'coin',checked:false}];
 stepRun(state,.05);assert.equal(state.coins,0);applyPowerup(state,'magnet');applyPowerup(state,'double');
 assert.equal(stepRun(state,.05).collected,true);assert.equal(state.coins,2);assert.equal(state.entities.length,1);
 state.entities=[];tick(state,8.1);state.entities=[{id:3,lane:1,z:6.1,kind:'coin',checked:false}];stepRun(state,.05);assert.equal(state.coins,3);
});
test('shuriken fires three shots, destroys only obstacles in the shot lane and preserves coins',()=>{
 const state=run('ninja');barrier(state,1,20);barrier(state,0,24);
 state.entities.push({id:10,lane:1,z:23,kind:'coin',checked:false});assert.equal(activateAbility(state),true);assert.equal(activateAbility(state),false);
 let thrown=0,destroyed=0;for(let i=0;i<27;i++){const e=stepRun(state,.05);thrown+=Number(e.thrown);destroyed+=Number(e.destroyed);}
 assert.equal(thrown,3);assert.equal(destroyed,1);assert.ok(state.entities.some(e=>e.kind==='guardrail'&&e.lane===0));assert.equal(state.coins,1);
 assert.ok(state.cooldown>28);assert.equal(state.throwsLeft,0);
});
test('power-up spawning leaves obstacles unchanged and places items ahead of a clear coin lane',()=>{
 const seen=new Set<string>();for(const r of [.01,.32,.5,.9]){
  const state=run();state.lives=2;state.spawnIn=0;state.pickupIn=0;stepRun(state,.01,()=>r);
  assert.equal(state.pickups.length,1);const item=state.pickups[0];seen.add(item.kind);
  assert.ok(state.entities.some(e=>e.kind==='coin'&&e.lane===item.lane&&Math.abs(e.z-item.z-10)<.001));
  assert.ok(!state.entities.some(e=>e.kind!=='coin'&&e.lane===item.lane&&Math.abs(e.z-item.z)<8));
 }
 assert.equal(seen.size,4);
});

test('health pickups get a modest 28 percent share only while hurt, without changing cadence',()=>{
 const counts={heart:0,shield:0,magnet:0,double:0};
 for(let i=0;i<1000;i++){
  counts[pickupKind(2,(i+.5)/1000)]++;
  assert.notEqual(pickupKind(3,(i+.5)/1000),'heart');
 }
 assert.deepEqual(counts,{heart:280,shield:120,magnet:300,double:300});
 assert.equal(freshRun().pickupIn,18);
});
test('all character abilities and item state reset for a new run',()=>{
 const a=run('ninja');activateAbility(a);applyPowerup(a,'double');applyPowerup(a,'shield');tick(a,.1);
 const b=run('ninja');assert.equal(b.cooldown,0);assert.equal(b.shots.length,0);assert.equal(b.shield,0);assert.equal(b.double,0);assert.equal(b.magnet,0);assert.equal(b.ghost,0);assert.equal(b.lives,3);
});
test('doubled collection stays within the score verification limit throughout every difficulty',()=>{
 // Move onto every coin for an intentionally impossible, conservative upper bound.
 const state=run();state.spawnIn=.8;applyPowerup(state,'double');
 for(let i=0;i<12000;i++){
  state.double=8;state.lives=3;state.invincible=2;stepRun(state,.05,()=>.5);
  for(const e of state.entities)if(e.kind==='coin'&&!e.checked){state.coins+=2;e.checked=true;e.collected=true;}
  assert.ok(state.coins<=maxCoinsForDistance(distanceAt(state.elapsed)),`coin bound at ${state.elapsed}`);
 }
 assert.ok(scoreFor(state.distance,state.coins)>scoreFor(state.distance,0));
});


test('shuriken launch from the runner height when jumping or sliding',()=>{
 const jumping=run('ninja');jumping.jump=.5;activateAbility(jumping);stepRun(jumping,.05);
 assert.ok((jumping.shots[0].height??0)>2.5);
 const sliding=run('ninja');sliding.slide=.6;activateAbility(sliding);stepRun(sliding,.05);assert.equal(sliding.shots[0].height,.55);
});


test('power-ups give an opening warmup and stay spaced apart throughout a long run',()=>{
 const state=freshRun();state.invincible=999;const times:number[]=[];let lastId=-1;
 for(let i=0;i<6000;i++){stepRun(state,.05,()=>.5);const newest=state.pickups.at(-1);if(newest&&newest.id!==lastId){times.push(state.elapsed);lastId=newest.id;}}
 assert.ok(times.length>=7&&times.length<=12);assert.ok(times[0]>=18&&times[0]<22);
 for(let i=1;i<times.length;i++)assert.ok(times[i]-times[i-1]>=24&&times[i]-times[i-1]<37);
 assert.equal(freshRun().pickupIn,18);
});

test('healing pickups only enter the rotation when health is missing',()=>{
 const state=run();state.spawnIn=0;state.pickupIn=0;stepRun(state,.01,()=>.01);assert.notEqual(state.pickups[0].kind,'heart');
 state.pickups=[];state.lives=2;state.spawnIn=0;state.pickupIn=0;stepRun(state,.01,()=>.01);assert.equal(state.pickups[0].kind,'heart');
});

test('every map and character offers healing by the second injured pickup opportunity without increasing pickup frequency',()=>{
 for(const route of ['office','outdoor','suburban','racing'] as const)for(const character of ['leonard','james','ninja','swat','civic'] as const){
  const state=freshRun(route,character);state.lives=2;state.invincible=999;let lastId=-1;const offered:{kind:string;at:number}[]=[];
  for(let i=0;i<1500;i++){stepRun(state,.05,()=>.9);const item=state.pickups.at(-1);if(item&&item.id!==lastId){offered.push({kind:item.kind,at:state.elapsed});lastId=item.id;}if(offered.length===2)break;}
  assert.equal(offered.length,2,route+' '+character);assert.equal(offered[0].kind,'double');assert.equal(offered[1].kind,'heart');assert.ok(offered[0].at>=18);assert.ok(offered[1].at-offered[0].at>=24);assert.ok(offered[1].at<60);const heart=state.pickups.find(p=>p.kind==='heart')!;state.entities=[];state.spawnIn=999;state.pickups=[{...heart,lane:state.lane,z:6.1}];state.visualLane=state.lane;state.jump=state.slide=0;assert.equal(stepRun(state,.05).pickup,'heart');assert.equal(state.lives,3);stepRun(state,.05);assert.equal(state.lives,3);
 }
});
test('critical health prioritizes the next normal pickup; full health resets the healing guarantee',()=>{
 const state=freshRun();state.lives=1;state.spawnIn=0;state.pickupIn=0;stepRun(state,.01,()=>.9);assert.equal(state.pickups[0].kind,'heart');assert.equal(state.healingSkips,0);
 state.pickups=[];state.lives=2;state.healingSkips=1;state.lives=3;state.spawnIn=0;state.pickupIn=0;stepRun(state,.01,()=>.9);assert.equal(state.pickups[0].kind,'double');assert.equal(state.healingSkips,0);
 state.pickups=[];state.lives=2;state.spawnIn=0;state.pickupIn=0;stepRun(state,.01,()=>.9);assert.equal(state.pickups[0].kind,'double');assert.equal(state.healingSkips,1);assert.equal(freshRun().healingSkips,0);
});
