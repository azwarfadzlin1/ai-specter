import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { prepareRunnerClip, RUNNER_FORWARD_YAW, updateRunnerAnimation } from '../src/runner-model.ts';

test('jump root motion is removed without mutating the source or flattening running bob', () => {
  const source = new THREE.AnimationClip('source',1,[new THREE.VectorKeyframeTrack('mixamorig9Hips.position',[0,1],[0,96,0,20,155,120])]);
  const jump = prepareRunnerClip(source,'jump');
  assert.deepEqual(Array.from(jump.tracks[0].values),[0,96,0,0,96,0]);
  const run = prepareRunnerClip(source,'run');
  assert.deepEqual(Array.from(run.tracks[0].values),[0,96,0,0,155,0]);
  assert.deepEqual(Array.from(source.tracks[0].values),[0,96,0,20,155,120]);
});

test('actual Leonard rig points down the trail with one rotation and all animation tracks bind', async () => {
  const root = fileURLToPath(new URL('../public/models/leonard/',import.meta.url));
  const data = JSON.parse(readFileSync(root+'leonard.gltf','utf8'));
  assert.deepEqual(new Set(data.animations.map(a=>a.name)),new Set(['run','jump','slide','flip','hit']));
  for (const image of data.images) {
    assert.ok(existsSync(root+image.uri));
    const bytes=readFileSync(root+image.uri);
    assert.equal(bytes.readUInt32BE(16),1024);assert.equal(bytes.readUInt32BE(20),1024);
  }
  assert.ok(data.materials.every(m=>m.pbrMetallicRoughness.baseColorTexture));
  // Parse geometry/rig on the CPU only. Image rendering is verified separately.
  for(const material of data.materials){delete material.pbrMetallicRoughness.baseColorTexture;delete material.normalTexture;}
  delete data.images;delete data.textures;delete data.samplers;
  data.buffers[0].uri='data:application/octet-stream;base64,'+readFileSync(root+'leonard.bin').toString('base64');
  if(!globalThis.ProgressEvent)globalThis.ProgressEvent=class ProgressEvent extends Event{constructor(type,init={}){super(type);Object.assign(this,init);}} as typeof ProgressEvent;
  const {scene,animations}=await new GLTFLoader().parseAsync(JSON.stringify(data),'');
  scene.updateMatrixWorld(true);
  const foot=scene.getObjectByName('mixamorig9LeftFoot')!,toe=scene.getObjectByName('mixamorig9LeftToeBase')!;
  assert.ok(foot&&toe);
  const forward=toe.getWorldPosition(new THREE.Vector3()).sub(foot.getWorldPosition(new THREE.Vector3()));
  assert.ok(forward.z>0,'Leonard is authored facing +Z');
  const actor=new THREE.Group();actor.rotation.y=RUNNER_FORWARD_YAW;actor.add(scene);actor.updateMatrixWorld(true);
  assert.ok(toe.getWorldPosition(new THREE.Vector3()).z-foot.getWorldPosition(new THREE.Vector3()).z<0,'Runner faces -Z, away from the chase camera');
  const mixer=new THREE.AnimationMixer(scene),actions={};
  for(const clip of animations){for(const track of clip.tracks){const node=THREE.PropertyBinding.parseTrackName(track.name).nodeName;assert.ok(scene.getObjectByName(node),`Missing ${node}`);}actions[clip.name]=mixer.clipAction(clip);}
  const runner={group:actor,mixer,actions,currentAction:'run' as const};actions.run.play();
  updateRunnerAnimation(runner,'run',.1,true,1);
  const time=mixer.time,pose=foot.quaternion.clone();
  updateRunnerAnimation(runner,'slide',1,false,1);
  assert.equal(mixer.time,time);assert.ok(foot.quaternion.equals(pose));assert.equal(runner.currentAction,'run');
  for(const action of ['slide','flip','hit','run'] as const){updateRunnerAnimation(runner,action,.15,true,1);assert.equal(runner.currentAction,action);assert.ok(foot.quaternion.toArray().every(Number.isFinite));}
});
