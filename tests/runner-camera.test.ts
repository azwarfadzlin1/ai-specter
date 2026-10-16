import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {frameMonsterIntro} from '../src/runner-camera.ts';

test('reverse monster intro keeps world-up above world-down on portrait and landscape screens',()=>{
  for(const aspect of [320/568,390/844,932/430,1440/900]){
    const camera=new THREE.PerspectiveCamera(59,aspect,.1,170);
    camera.rotation.set(.8,2,.6);frameMonsterIntro(camera);
    const head=new THREE.Vector3(0,1.8,2.5).project(camera),feet=new THREE.Vector3(0,0,2.5).project(camera);
    assert.ok(head.y>feet.y,'the opening view must not be upside down');
    assert.ok(Math.abs(head.x)<1&&Math.abs(feet.x)<1);
    const up=new THREE.Vector3(0,1,0).applyQuaternion(camera.quaternion);
    assert.ok(up.y>.9,'camera roll must remain upright');
  }
});
