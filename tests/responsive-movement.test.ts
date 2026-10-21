import test from 'node:test';import assert from 'node:assert/strict';
import {freshRun,requestMove,advanceMovement,movementRates,stepRun,distanceAt,JUMP_CLOCK} from '../src/rules.ts';
import {bindSwipeControls,keyboardMove} from '../src/runner-input.ts';
test('jump interrupts a slide, down immediately dives, and only near-landing jumps are buffered',()=>{
 const state=freshRun();requestMove(state,'slide');assert.ok(state.slide>0);requestMove(state,'jump');assert.equal(state.slide,0);assert.equal(state.jump,JUMP_CLOCK);
 requestMove(state,'slide');assert.equal(state.jump,0);assert.ok(state.slide>0);state.slide=.1;requestMove(state,'slide');assert.equal(state.slide,.1,'holding slide cannot extend immunity');
 state.slide=0;state.jump=.5;requestMove(state,'jump');assert.equal(state.jumpBuffer,0);
 state.jump=movementRates(450).jump*.06;state.elapsed=450;const serial=state.moveSerial;requestMove(state,'jump');advanceMovement(state,.04);assert.equal(state.moveSerial,serial);advanceMovement(state,.04);assert.equal(state.moveSerial,serial+1);assert.ok(state.jump>.8);assert.equal(state.jumpBuffer,0);
});
test('maximum-speed alternating jump/slide rows are avoidable at 30, 60 and 120 FPS',()=>{
 for(const fps of [30,60,120]){
  const state=freshRun();state.elapsed=450;state.spawnIn=999;const origin=state.elapsed;
  const rows=Array.from({length:8},(_,i)=>({at:.5+i*.47,kind:i%2?'firewall' as const:'guardrail' as const,action:i%2?'slide' as const:'jump' as const}));
  state.entities=rows.map((row,i)=>({id:i,lane:1,z:6+distanceAt(origin+row.at)-distanceAt(origin),kind:row.kind,checked:false}));
  let next=0;while(state.elapsed-origin<4.2){const t=state.elapsed-origin;if(next<rows.length&&t>=rows[next].at-(rows[next].action==='jump'?.13:.075)){requestMove(state,rows[next].action);next++;}stepRun(state,1/fps);}
  assert.equal(state.lives,3,'fair rows at '+fps+' FPS');assert.equal(next,8);
 }
 const rates=movementRates(450);assert.ok(JUMP_CLOCK/rates.jump<.47);assert.ok(.75/rates.slide<.47);
});
test('collision samples the crossing instant rather than the end-of-frame recovery pose',()=>{
 const state=freshRun();state.elapsed=450;state.spawnIn=999;state.slide=.04;state.entities=[{id:1,lane:1,z:6+63*.005,kind:'firewall',checked:false}];
 assert.equal(stepRun(state,.05).hit,false);assert.equal(state.slide,0);assert.equal(state.lives,3);
});
test('mobile swipe acts on threshold crossing, once before release; menu gestures stay native',()=>{
 const canvas=new EventTarget() as HTMLCanvasElement;let enabled=false,captured=0;canvas.setPointerCapture=()=>{captured++;};const actions:string[]=[];
 bindSwipeControls(canvas,()=>enabled,action=>actions.push(action));
 const pointer=(type:string,x:number,y:number)=>canvas.dispatchEvent(Object.assign(new Event(type),{clientX:x,clientY:y,pointerId:1}));
 pointer('pointerdown',100,100);pointer('pointermove',100,60);assert.equal(captured,0);assert.deepEqual(actions,[]);
 enabled=true;pointer('pointerdown',100,100);pointer('pointermove',100,88);assert.deepEqual(actions,[]);pointer('pointermove',100,80);assert.deepEqual(actions,['jump']);pointer('pointermove',100,20);pointer('pointerup',100,20);assert.deepEqual(actions,['jump']);
 pointer('pointerdown',100,100);pointer('pointerup',100,130);assert.deepEqual(actions,['jump','slide']);
 pointer('pointerdown',100,100);pointer('pointercancel',100,100);pointer('pointermove',30,100);assert.equal(actions.length,2);
 assert.equal(keyboardMove('ArrowUp'),'jump');assert.equal(keyboardMove('W'),'jump');assert.equal(keyboardMove('ArrowDown'),'slide');assert.equal(keyboardMove('s'),'slide');
});
import * as THREE from 'three';
import {updateRunnerAnimation} from '../src/runner-model.ts';
test('long source clips follow the physics clock and repeated jumps restart promptly',()=>{
 const group=new THREE.Group(),mixer=new THREE.AnimationMixer(group),actions={run:mixer.clipAction(new THREE.AnimationClip('run',1,[])),jump:mixer.clipAction(new THREE.AnimationClip('jump',3,[])),slide:mixer.clipAction(new THREE.AnimationClip('slide',2.5,[]))};
 actions.run.play();const runner={group,mixer,actions,currentAction:'run' as 'run'|'jump'|'slide'};
 const timing={jump:.45,slide:0,serial:1,elapsed:450};updateRunnerAnimation(runner,'jump',1/60,true,3.5,timing);
 assert.equal(runner.currentAction,'jump');assert.ok(Math.abs(actions.jump.time-1.5)<.001);assert.ok(actions.jump.getEffectiveTimeScale()>7);
 timing.serial=2;timing.jump=.9;updateRunnerAnimation(runner,'jump',1/60,true,3.5,timing);assert.equal(actions.jump.time,0);
 timing.slide=.375;timing.jump=0;timing.serial++;updateRunnerAnimation(runner,'slide',1/60,true,3.5,timing);assert.ok(Math.abs(actions.slide.time-1.25)<.001);assert.equal(runner.currentAction,'slide');
});
