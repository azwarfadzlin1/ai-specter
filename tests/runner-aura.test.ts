import test from 'node:test';import assert from 'node:assert/strict';import * as THREE from 'three';
import {auraPose,RunnerAura} from '../src/runner-aura.ts';import {freshRun,jumpHeight} from '../src/rules.ts';
test('every character aura follows the runner through jump, lane change and slide without changing gameplay',()=>{
 for(const character of ['swat','james','ninja'] as const){
  const state=freshRun('office',character);state.ghost=character==='james'?4:0;state.throwsLeft=character==='ninja'?3:0;
  const runner=new THREE.Group(),aura=new RunnerAura();runner.position.set(1.6,0,2);runner.rotation.y=Math.PI;
  for(const jump of [0,.9,.7,.45,.2,0]){
   state.jump=jump;aura.render(state,2,runner);assert.equal(aura.group.visible,true);
   assert.equal(aura.group.position.x,runner.position.x);assert.equal(aura.group.position.z,runner.position.z);
   assert.ok(Math.abs(aura.group.position.y-(jumpHeight(jump)*1.55+1.02))<1e-6,'aura centre rises by the exact animated jump lift');
  }
  state.slide=.5;aura.render(state,2,runner);assert.equal(aura.group.position.y,.58);assert.equal(aura.group.scale.y,.57);
  assert.equal(state.lives,3);assert.equal(state.coins,0);
 }
});
test('aura hides after protection or shuriken expires and remains visible for a collected shield',()=>{
 const state=freshRun(),aura=new RunnerAura(),runner=new THREE.Group();aura.render(state,0,runner);assert.equal(aura.group.visible,false);
 state.shield=12;aura.render(state,0,runner);assert.equal(aura.group.visible,true);
 state.shield=0;state.character='ninja';state.shots=[{id:1,lane:1,z:20}];aura.render(state,0,runner);assert.equal(aura.group.visible,true);
 state.shots=[];aura.render(state,0,runner);assert.equal(aura.group.visible,false);assert.equal(auraPose(state).height,1.02);
});

test('magnet effect follows jumping and sliding, survives overlapping protection and hides on expiry',()=>{
 const state=freshRun(),aura=new RunnerAura(),runner=new THREE.Group();runner.position.set(1.6,0,2);
 state.magnet=8;
 for(const jump of [0,.7,.45,0]){state.jump=jump;aura.render(state,1,runner);assert.equal(aura.group.visible,true);assert.equal(aura.magnetEffect.visible,true);assert.equal(aura.group.position.y,auraPose(state).height);}
 state.slide=.5;state.shield=12;aura.render(state,2,runner);assert.equal(aura.magnetEffect.visible,true);assert.equal(aura.group.scale.y,.57);
 state.magnet=0;aura.render(state,3,runner);assert.equal(aura.magnetEffect.visible,false);assert.equal(aura.group.visible,true);
 state.shield=0;aura.render(state,4,runner);assert.equal(aura.group.visible,false);
});
