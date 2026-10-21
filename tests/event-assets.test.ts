import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {CHARACTERS} from '../src/character-catalog.ts';
import {RACING_MODELS,racingPlacements} from '../src/racing-scene.ts';
if(!globalThis.ProgressEvent)globalThis.ProgressEvent=class extends Event{constructor(type:string,init={}){super(type);Object.assign(this,init);}} as typeof ProgressEvent;
async function asset(url:string){
  const file=new URL('../public'+url,import.meta.url),bytes=readFileSync(file),isGLB=url.endsWith('.glb'),length=isGLB?bytes.readUInt32LE(12):0,g=JSON.parse(isGLB?bytes.subarray(20,20+length).toString():bytes.toString());
  for(const image of g.images||[])if(image.uri&&!image.uri.startsWith('data:'))assert.ok(existsSync(new URL(image.uri,file)));
  for(const m of g.materials||[]){delete m.pbrMetallicRoughness?.baseColorTexture;delete m.normalTexture;}
  delete g.images;delete g.textures;delete g.samplers;
  const binary=isGLB?bytes.subarray(28+length):readFileSync(new URL(g.buffers[0].uri,file));
  g.buffers[0].uri='data:application/octet-stream;base64,'+binary.toString('base64');
  return new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(JSON.stringify(g),'');
}
test('all humanoid store runners include bound run, jump, slide, flip and hit clips with the same forward direction',async()=>{
  for(const character of CHARACTERS.filter(c=>c.id!=='civic')){
    const {scene,animations}=await asset(character.url);
    assert.deepEqual(new Set(animations.map(a=>a.name)),new Set(['run','jump','slide','flip','hit']));
    let foot:THREE.Object3D|undefined,toe:THREE.Object3D|undefined;
    scene.traverse(n=>{if(/LeftFoot$/.test(n.name))foot=n;if(/LeftToeBase$/.test(n.name))toe=n;});
    assert.ok(foot&&toe);scene.updateMatrixWorld(true);
    assert.ok(toe.getWorldPosition(new THREE.Vector3()).z-foot.getWorldPosition(new THREE.Vector3()).z>0);
    const mixer=new THREE.AnimationMixer(scene);
    for(const clip of animations){
      for(const track of clip.tracks){assert.ok(scene.getObjectByName(THREE.PropertyBinding.parseTrackName(track.name).nodeName),'every track must bind');}
      const action=mixer.clipAction(clip);action.reset().play();mixer.update(.2);assert.ok(foot.quaternion.toArray().every(Number.isFinite));mixer.stopAllAction();
    }
    const action=mixer.clipAction(animations.find(a=>a.name==='run')!);action.reset().play();mixer.update(.1);const pose=foot.quaternion.clone();mixer.update(.2);assert.ok(!foot.quaternion.equals(pose),'running must move the legs');
  }
});
test('converted racing scenery uses supplied geometry and leaves the three running lanes clear',async()=>{
  for(const name of RACING_MODELS){
    const {scene}=await asset('/models/racing_track/'+name+'.gltf');
    scene.updateMatrixWorld(true);const box=new THREE.Box3().setFromObject(scene,true),size=box.getSize(new THREE.Vector3());
    assert.ok(size.length()>0);
    for(const p of racingPlacements(name)){
      if(name==='fenceStraight')assert.ok(size.y*p.scale*(p.heightScale??1)<1.5,'track fencing must not hide the circuit');
      const halfWidth=(Math.abs(Math.cos(p.yaw))*size.x+Math.abs(Math.sin(p.yaw))*size.z)*p.scale/2;
      assert.ok(Math.abs(p.x)-halfWidth>4.05,name+' must remain outside the play corridor');
    }
  }
});
