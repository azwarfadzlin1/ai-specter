import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {BLOCKER_ASSETS,prepareBlocker,lowFirewall,type BlockerModel} from '../src/blocker-models.ts';

test('uploaded blocker models preserve geometry and fit one lane; coin is centred for instancing',async()=>{
  if(!globalThis.ProgressEvent)globalThis.ProgressEvent=class extends Event{constructor(type:string,init={}){super(type);Object.assign(this,init);}} as typeof ProgressEvent;
  for(const kind of Object.keys(BLOCKER_ASSETS) as BlockerModel[]){
    const bytes=readFileSync(new URL('../public'+BLOCKER_ASSETS[kind],import.meta.url));
    const length=bytes.readUInt32LE(12), gltf=JSON.parse(bytes.subarray(20,20+length).toString());
    assert.ok(gltf.images.every((image:{bufferView:number})=>typeof image.bufferView==='number'));
    assert.ok(gltf.materials.some((m:{emissiveFactor?:number[]})=>m.emissiveFactor?.some(c=>c>0)));
    for(const material of gltf.materials){
      delete material.pbrMetallicRoughness?.baseColorTexture;delete material.pbrMetallicRoughness?.metallicRoughnessTexture;
      for(const key of ['emissiveTexture','normalTexture','occlusionTexture'])delete material[key];
    }
    delete gltf.images;delete gltf.textures;delete gltf.samplers;
    const header=20+length, binLength=bytes.readUInt32LE(header);
    gltf.buffers[0].uri='data:application/octet-stream;base64,'+bytes.subarray(header+8,header+8+binLength).toString('base64');
    const {scene}=await new GLTFLoader().parseAsync(JSON.stringify(gltf),'');
    const model=prepareBlocker(scene,kind), box=new THREE.Box3().setFromObject(model), size=box.getSize(new THREE.Vector3());
    assert.ok(size.x<=1.351);assert.equal(model.userData.asset,BLOCKER_ASSETS[kind]);
    if(kind==='firewall'){
      const hurdle=lowFirewall(model), hurdleBounds=new THREE.Box3().setFromObject(hurdle);
      assert.equal(hurdle.userData.asset,BLOCKER_ASSETS.firewall);
      assert.ok(Math.abs(hurdleBounds.getSize(new THREE.Vector3()).y-.75)<.001);
      assert.ok(Math.abs(hurdleBounds.min.y)<.001);
      assert.ok(Math.abs(new THREE.Box3().setFromObject(model).getSize(new THREE.Vector3()).y-2.2)<.001,'hurdle must not shrink the slide obstacle');
    }
    if(kind==='coin')assert.ok(box.getCenter(new THREE.Vector3()).length()<.001);
    else {assert.ok(Math.abs(box.min.y)<.001);assert.ok(Math.abs(size.y-(kind==='firewall'?2.2:1.5))<.001);}
  }
});
