import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {BLOCKER_ASSETS,prepareBlocker,type BlockerModel} from '../src/blocker-models.ts';
import {OBSTACLE_HEIGHTS,OBSTACLE_WIDTHS,avoids,SLIDE_CLEARANCE} from '../src/rules.ts';

test('uploaded blocker models preserve geometry and fit one lane; coin is centred for instancing',async()=>{
  if(!globalThis.ProgressEvent)globalThis.ProgressEvent=class extends Event{constructor(type:string,init={}){super(type);Object.assign(this,init);}} as typeof ProgressEvent;
  for(const kind of Object.keys(BLOCKER_ASSETS) as BlockerModel[]){
    const bytes=readFileSync(new URL('../public'+BLOCKER_ASSETS[kind],import.meta.url));
    const isGLB=BLOCKER_ASSETS[kind].endsWith('.glb');
    const length=isGLB?bytes.readUInt32LE(12):0;
    const gltf=JSON.parse(isGLB?bytes.subarray(20,20+length).toString():bytes.toString());
    for(const material of gltf.materials){
      delete material.pbrMetallicRoughness?.baseColorTexture;delete material.pbrMetallicRoughness?.metallicRoughnessTexture;
      for(const key of ['emissiveTexture','normalTexture','occlusionTexture'])delete material[key];
    }
    delete gltf.images;delete gltf.textures;delete gltf.samplers;
    let binary:Buffer;
    if(isGLB){const header=20+length,binLength=bytes.readUInt32LE(header);binary=bytes.subarray(header+8,header+8+binLength);}
    else binary=readFileSync(new URL('../public/models/racing_track/'+gltf.buffers[0].uri,import.meta.url));
    gltf.buffers[0].uri='data:application/octet-stream;base64,'+binary.toString('base64');
    const {scene}=await new GLTFLoader().parseAsync(JSON.stringify(gltf),'');
    const model=prepareBlocker(scene,kind), box=new THREE.Box3().setFromObject(model), size=box.getSize(new THREE.Vector3());
    assert.ok(size.x<=1.451);assert.equal(model.userData.asset,BLOCKER_ASSETS[kind]);
    if(kind==='coin')assert.ok(box.getCenter(new THREE.Vector3()).length()<.001);
    else {
      assert.ok(Math.abs(box.min.y-(SLIDE_CLEARANCE[kind]||0))<.001,kind+' minY '+box.min.y);assert.ok(size.y<=OBSTACLE_HEIGHTS[kind]+.001);
      assert.ok(size.y>.8);assert.ok(size.x<=OBSTACLE_WIDTHS[kind]+.001);assert.ok(size.z<=.951);
      assert.equal(avoids(kind,.45,0),!(kind in SLIDE_CLEARANCE));
      if(kind in SLIDE_CLEARANCE)assert.equal(avoids(kind,0,.5),true,'the model must leave space to slide');
      model.traverse(child=>{if(child instanceof THREE.Mesh&&(child.material as THREE.MeshStandardMaterial).vertexColors)assert.ok(child.geometry.getAttribute('color'),'preserve supplied vertex colours');});
    }
  }
});
