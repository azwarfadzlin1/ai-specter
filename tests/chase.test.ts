import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { catchPose, advanceChase, chaseTarget, INITIAL_CHASE_GAP, CATCH_REVEAL_MS } from '../src/chase.ts';
import { freshRun, stepRun } from '../src/rules.ts';
import { ACTIVE_CHASER, MODEL_ASSETS } from '../src/model-config.ts';

test('the model registry points to prepared runtime packages and names its optional source files',()=>{
  const project=fileURLToPath(new URL('../',import.meta.url));
  for(const model of Object.values(MODEL_ASSETS)){
    assert.ok(model.sourceDirectory.startsWith('assets/source/'));
    for(const file of Object.values(model.files))assert.ok(file.endsWith('.fbx'));
    assert.ok(existsSync(project+'public'+model.url));
  }
});

test('each actual obstacle hit brings the monster closer; a cleared barrier does not',()=>{
  const state=freshRun();state.spawnIn=999;
  for(let hit=1;hit<=3;hit++){
    state.invincible=0;state.entities=[{id:hit,lane:1,z:6.1,kind:'mine',checked:false}];
    assert.equal(stepRun(state,.05).hit,true);
    assert.equal(state.lives,3-hit);
    assert.ok(chaseTarget(state.lives)<chaseTarget(state.lives+1));
  }
  assert.equal(state.ended,true);
  const safe=freshRun();safe.jump=.45;safe.spawnIn=999;safe.entities=[{id:1,lane:1,z:6.1,kind:'guardrail',checked:false}];
  assert.equal(stepRun(safe,.05).hit,false);assert.equal(chaseTarget(safe.lives),INITIAL_CHASE_GAP);
});
test('the creature closes smoothly, freezes on pause, and reaches the runner during catch reveal',()=>{
  const first=advanceChase(INITIAL_CHASE_GAP,2,.05);
  assert.ok(first<INITIAL_CHASE_GAP&&first>chaseTarget(2));
  assert.equal(advanceChase(first,1,.05,true),first);
  let gap=INITIAL_CHASE_GAP;
  for(let t=0;t<CATCH_REVEAL_MS;t+=1000/60)gap=advanceChase(gap,0,1/60);
  assert.ok(gap<.6&&gap>=chaseTarget(0));
});
test('prepared monster includes the supplied skin and a bound, in-place crawl clip',async()=>{
  const root=fileURLToPath(new URL('../public/models/crawl-monster/',import.meta.url));
  const gltf=JSON.parse(readFileSync(root+'crawl-monster.gltf','utf8'));
  assert.equal(gltf.asset.extras.character,'Crawl Monster');
  assert.equal(ACTIVE_CHASER.url,'/models/crawl-monster/crawl-monster.gltf');
  assert.equal(gltf.animations[0].name,'crawl');
  assert.ok(gltf.materials.every(m=>m.pbrMetallicRoughness.baseColorTexture));
  for(const image of gltf.images){const bytes=readFileSync(root+image.uri);assert.equal(bytes.readUInt32BE(16),1024);}
  for(const material of gltf.materials){delete material.pbrMetallicRoughness.baseColorTexture;delete material.normalTexture;}
  delete gltf.images;delete gltf.textures;delete gltf.samplers;
  gltf.buffers[0].uri='data:application/octet-stream;base64,'+readFileSync(root+'crawl-monster.bin').toString('base64');
  if(!globalThis.ProgressEvent)globalThis.ProgressEvent=class ProgressEvent extends Event{constructor(type,init={}){super(type);Object.assign(this,init);}} as typeof ProgressEvent;
  const {scene,animations}=await new GLTFLoader().parseAsync(JSON.stringify(gltf),'');
  for(const track of animations[0].tracks){assert.ok(scene.getObjectByName(THREE.PropertyBinding.parseTrackName(track.name).nodeName));}
  const hips=scene.getObjectByName('mixamorigHips')!;
  const mixer=new THREE.AnimationMixer(scene);mixer.clipAction(animations[0]).play();mixer.update(0);
  const x=hips.position.x,z=hips.position.z;
  for(let frame=0;frame<120;frame++){mixer.update(1/60);assert.ok(Math.abs(hips.position.x-x)<.0001);assert.ok(Math.abs(hips.position.z-z)<.0001);}
});


test('capture stages fall first, lunge and bite, then consume before results; poses reset cleanly',()=>{
 const start=catchPose(0),fall=catchPose(.3),lunge=catchPose(.9),bite=catchPose(1.2),end=catchPose(CATCH_REVEAL_MS/1000);
 assert.equal(start.fall,0);assert.equal(start.runnerScale,1);assert.ok(Math.abs(start.runnerPitch)<1e-8);
 assert.ok(fall.runnerPitch<0&&fall.runnerPitch>-1.45);assert.equal(fall.lunge,0);assert.equal(fall.consume,0);
 assert.equal(lunge.fall,1);assert.equal(lunge.lunge,1);assert.equal(lunge.consume,0);assert.ok(bite.jaw>0);
 assert.equal(end.consume,1);assert.equal(end.visible,false);assert.equal(end.jaw,0);assert.ok(end.runnerScale>0);
 for(let t=0;t<3;t+=.016){const pose=catchPose(t);assert.ok(Object.values(pose).every(v=>typeof v==='boolean'||Number.isFinite(v)));assert.ok(pose.runnerScale>0&&pose.runnerScale<=1);}
 assert.deepEqual(catchPose(-1),start);assert.deepEqual(catchPose(50),end);assert.deepEqual(catchPose(0),start);
});
