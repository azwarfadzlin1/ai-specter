import test from 'node:test';import assert from 'node:assert/strict';import * as THREE from 'three';
import {createCoinMagnet,createShieldPickup,createPickupHalo} from '../src/powerup-models.ts';
test('coin magnet is visible without downloading an asset and fits within a single lane',()=>{
 const model=createCoinMagnet(),bounds=new THREE.Box3().setFromObject(model),size=bounds.getSize(new THREE.Vector3());
 assert.equal(model.userData.powerup,'magnet');assert.ok(size.x>.7&&size.x<1.3);assert.ok(size.y>.7&&size.y<1.3);assert.ok(Math.abs(bounds.getCenter(new THREE.Vector3()).x)<1e-5);
 let pieces=0;model.traverse(node=>{if(node instanceof THREE.Mesh){pieces++;assert.ok(node.geometry.getAttribute('position').count>0);assert.equal(node.visible,true);const material=node.material as THREE.MeshStandardMaterial;assert.ok(!material.map,'no texture dependency can hide the magnet');}});assert.ok(pieces>=5);
});

test('shield reward has a broad defensive badge and checkmark instead of an obstacle-like star',()=>{
 const model=createShieldPickup(),bounds=new THREE.Box3().setFromObject(model),size=bounds.getSize(new THREE.Vector3());
 assert.equal(model.userData.powerup,'shield');assert.ok(size.x>.65&&size.x<1);assert.ok(size.y>.9&&size.y<1.2);assert.ok(size.z<.3);
 assert.equal(model.children.length,3,'solid shield face plus two checkmark strokes');
 model.traverse(node=>{if(node instanceof THREE.Mesh){const material=node.material as THREE.MeshStandardMaterial;assert.ok(!material.map);assert.equal(material.opacity,1);}});
 const halo=createPickupHalo('#54dbff');assert.equal(halo.name,'collectible-halo');assert.ok(new THREE.Box3().setFromObject(halo).getSize(new THREE.Vector3()).x<1.25);
});

