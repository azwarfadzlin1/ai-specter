import test from 'node:test';import assert from 'node:assert/strict';import * as THREE from 'three';
import {createCoinMagnet} from '../src/powerup-models.ts';
test('coin magnet is visible without downloading an asset and fits within a single lane',()=>{
 const model=createCoinMagnet(),bounds=new THREE.Box3().setFromObject(model),size=bounds.getSize(new THREE.Vector3());
 assert.equal(model.userData.powerup,'magnet');assert.ok(size.x>.7&&size.x<1.3);assert.ok(size.y>.7&&size.y<1.3);assert.ok(Math.abs(bounds.getCenter(new THREE.Vector3()).x)<1e-5);
 let pieces=0;model.traverse(node=>{if(node instanceof THREE.Mesh){pieces++;assert.ok(node.geometry.getAttribute('position').count>0);assert.equal(node.visible,true);const material=node.material as THREE.MeshStandardMaterial;assert.ok(!material.map,'no texture dependency can hide the magnet');}});assert.ok(pieces>=5);
});

