import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { CityEnvironment } from '../src/city-scene.ts';
import { SUBURBAN_MODELS as CITY_MODELS, SUBURBAN_BLOCK_LENGTH as CITY_BLOCK_LENGTH, SUBURBAN_LAYOUT } from '../src/suburban-scene.ts';
type CityModel=typeof CITY_MODELS[number];

test('supplied suburban GLBs reference the packaged texture and leave all three lanes clear when recycled', async () => {
  const root=new URL('../public/models/suburban/',import.meta.url);
  const models=new Map<CityModel,THREE.Group>();
  if(!globalThis.ProgressEvent)globalThis.ProgressEvent=class extends Event{constructor(type:string,init={}){super(type);Object.assign(this,init);}} as typeof ProgressEvent;
  for(const name of CITY_MODELS){
    const bytes=readFileSync(new URL(name+'.glb',root));
    assert.equal(bytes.readUInt32LE(0),0x46546c67);
    const jsonLength=bytes.readUInt32LE(12);
    const gltf=JSON.parse(bytes.subarray(20,20+jsonLength).toString());
    assert.ok(gltf.images.length>0);
    for(const image of gltf.images){assert.equal(image.uri,'Textures/colormap.png');assert.ok(existsSync(new URL(image.uri,root)));}
    assert.ok(gltf.materials.every((m:{pbrMetallicRoughness:{baseColorTexture:unknown}})=>m.pbrMetallicRoughness.baseColorTexture));
    for(const material of gltf.materials)delete material.pbrMetallicRoughness.baseColorTexture;
    delete gltf.images;delete gltf.textures;delete gltf.samplers;
    const binHeader=20+jsonLength, binLength=bytes.readUInt32LE(binHeader);
    gltf.buffers[0].uri='data:application/octet-stream;base64,'+bytes.subarray(binHeader+8,binHeader+8+binLength).toString('base64');
    const parsed=await new GLTFLoader().parseAsync(JSON.stringify(gltf),'');models.set(name,parsed.scene);
  }
  const city=new CityEnvironment(models,()=>{},SUBURBAN_LAYOUT);
  const meshes=city.group.children as THREE.InstancedMesh[];
  assert.ok(meshes.length>=CITY_MODELS.length);
  const matrix=new THREE.Matrix4(), bounds=new THREE.Box3();
  for(const distance of [0,71.99,72,721.3]){
    city.update(distance);
    for(const mesh of meshes){
      assert.ok(mesh.geometry.getAttribute('uv'));
      mesh.geometry.computeBoundingBox();
      for(let i=0;i<mesh.count;i++){
        mesh.getMatrixAt(i,matrix);bounds.copy(mesh.geometry.boundingBox!).applyMatrix4(matrix);
        assert.ok(bounds.min.x>2.6||bounds.max.x< -2.6,mesh.name+' intersects the track: '+bounds.min.x+' to '+bounds.max.x);
        assert.ok(bounds.min.y>-.001,mesh.name+' has ground height '+bounds.min.y);
      }
    }
  }
  city.update(0);const start=new THREE.Matrix4();meshes[0].getMatrixAt(0,start);
  city.update(CITY_BLOCK_LENGTH);meshes[0].getMatrixAt(0,matrix);assert.deepEqual(matrix.elements,start.elements);
});
