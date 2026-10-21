import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {RouteScenery,roadTexture,type OutdoorRoute} from '../src/route-scenery.ts';

test('outdoor roads and roadside details recycle with bounded draw calls and no solid scenery in lanes',()=>{
 const matrix=new THREE.Matrix4();
 for(const route of ['outdoor','suburban','racing'] as OutdoorRoute[]){
  const scene=new RouteScenery(route),meshes=scene.group.children as THREE.InstancedMesh[];
  assert.ok(meshes.length<35,'bounded material batches on phones');
  for(const mesh of meshes){
   const position=mesh.geometry.getAttribute('position');
   for(let i=0;i<position.count;i++)if(position.getY(i)>.15)assert.ok(Math.abs(position.getX(i))>(route==='racing'?4.05:2.6),'scenery stays outside collision lanes');
  }
  const strip=meshes.find(m=>m.name==='road-strip')!,landmark=meshes.find(m=>m.name==='roadside-landmarks')!;
  scene.update(0,0,1,false,false);landmark.getMatrixAt(0,matrix);const start=matrix.clone();
  scene.update(64,1,2,true,false);landmark.getMatrixAt(0,matrix);assert.deepEqual(matrix.elements,start.elements);
  const effects=meshes.find(m=>m.name==='peripheral-speed-streaks')!;assert.equal(effects.visible,true);
  scene.update(64,1,2,true,true);assert.equal(effects.visible,false,'reduced motion suppresses speed effects');
  scene.update(67,2,2,false,false);assert.equal(effects.visible,false,'menus and paused runs suppress speed effects');
  scene.update(8,2,1,false,false);strip.getMatrixAt(0,matrix);assert.ok(matrix.elements.every(Number.isFinite));
 }
});

test('asphalt textures are deterministic and do not require browser canvases or network assets',()=>{
 for(const route of ['outdoor','suburban','racing'] as OutdoorRoute[]){
  const a=roadTexture(route),b=roadTexture(route);assert.deepEqual(a.image.data,b.image.data);
  assert.equal(a.wrapS,THREE.RepeatWrapping);assert.equal(a.wrapT,THREE.RepeatWrapping);
  assert.ok(new Set(Array.from(a.image.data).filter((_,i)=>i%4===0)).size>4,'grain varies within each color channel');a.dispose();b.dispose();
 }
});
