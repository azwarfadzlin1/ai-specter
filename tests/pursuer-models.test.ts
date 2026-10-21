import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {resolve} from 'node:path';
import * as THREE from 'three';import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {NodeIO} from '@gltf-transform/core';import {ALL_EXTENSIONS} from '@gltf-transform/extensions';import {MeshoptDecoder} from 'meshoptimizer';
import {MAP_PURSUERS,PURSUERS,preparePursuer} from '../src/pursuer-models.ts';
test('four maps resolve to four distinct pursuers and supplied Infosec owns the office role',()=>{assert.equal(MAP_PURSUERS.office,'infosec');assert.equal(MAP_PURSUERS.racing,'police');assert.equal(PURSUERS.infosec.height,2);assert.ok(PURSUERS.monster.height>=1.6&&PURSUERS.monster.height<2&&PURSUERS.zombie.height>=1.6&&PURSUERS.zombie.height<2);assert.equal(new Set(Object.values(MAP_PURSUERS)).size,4);});
test('optimized FBX pursuers keep animated textured rigs and finite forward poses',async()=>{
 await MeshoptDecoder.ready;const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.decoder':MeshoptDecoder});
 if(!globalThis.ProgressEvent)globalThis.ProgressEvent=class extends Event{constructor(type:string,init={}){super(type);Object.assign(this,init);}} as typeof ProgressEvent;
 for(const id of ['infosec','monster','zombie'] as const){
  const path=resolve('public'+PURSUERS[id].url);assert.ok(readFileSync(path).length<600000);
  const doc=await io.read(path);assert.ok(doc.getRoot().listTextures().length>0);for(const texture of doc.getRoot().listTextures())texture.dispose();for(const ext of doc.getRoot().listExtensionsUsed())if(ext.extensionName==='EXT_meshopt_compression'||ext.extensionName==='EXT_texture_webp')ext.dispose();
  const {json,resources}=await io.writeJSON(doc);for(const buffer of json.buffers||[]){buffer.uri='data:application/octet-stream;base64,'+Buffer.from(resources[buffer.uri!]).toString('base64');}
  const {scene,animations}=await new GLTFLoader().parseAsync(JSON.stringify(json),'');const rig=preparePursuer(scene,animations,id);const before=rig.mixer.time;rig.mixer.update(.2);assert.ok(rig.mixer.time>before);
  let meshes=0;scene.traverse(n=>{if(n instanceof THREE.SkinnedMesh){meshes++;for(const bone of n.skeleton.bones)assert.ok(bone.quaternion.toArray().every(Number.isFinite));}});assert.ok(meshes>0);assert.ok(animations[0].tracks.length>20);
  scene.updateMatrixWorld(true);scene.traverse(n=>{if(n instanceof THREE.SkinnedMesh)n.skeleton.update();});
  const bounds=new THREE.Box3().setFromObject(scene,true);assert.ok(bounds.getSize(new THREE.Vector3()).y>PURSUERS[id].height*.75);assert.ok(bounds.min.y>-.35&&bounds.min.y<.35,id+' is grounded');
  let foot:THREE.Object3D|undefined,toe:THREE.Object3D|undefined;scene.traverse(n=>{if(n.name.endsWith('LeftFoot'))foot=n;if(n.name.endsWith('LeftToeBase'))toe=n;});
  if(foot&&toe)assert.ok(toe.getWorldPosition(new THREE.Vector3()).z>foot.getWorldPosition(new THREE.Vector3()).z,id+' authored forward +Z');
 }
});
