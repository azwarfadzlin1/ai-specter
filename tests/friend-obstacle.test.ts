import test from 'node:test';import assert from 'node:assert/strict';import * as THREE from 'three';
import {createFriendObstacle,friendSlot,FriendObstacles} from '../src/friend-obstacle.ts';import {MAP_HAZARDS,OBSTACLE_HEIGHTS,OBSTACLE_WIDTHS,SLIDE_CLEARANCE,type ObstacleKind} from '../src/rules.ts';
test('photo skins retain jumpable collision bounds on every map and never replace slide blockers or coins',()=>{
 const texture=new THREE.Texture();let variants=0;
 for(const kind of new Set(Object.values(MAP_HAZARDS).flat())){
  if(kind in SLIDE_CLEARANCE){assert.equal(friendSlot({id:4,kind}),false);continue;}
  const model=createFriendObstacle(texture,OBSTACLE_WIDTHS[kind],OBSTACLE_HEIGHTS[kind]);const box=new THREE.Box3().setFromObject(model),size=box.getSize(new THREE.Vector3());
  assert.ok(Math.abs(size.x-OBSTACLE_WIDTHS[kind])<1e-5);assert.ok(Math.abs(size.y-OBSTACLE_HEIGHTS[kind])<1e-5);assert.ok(Math.abs(box.min.y)<1e-5);assert.ok(size.x<1.6);const cube=model.getObjectByName('friend-face') as THREE.Mesh;assert.equal(model.children.length,1);assert.ok(cube.geometry instanceof THREE.BoxGeometry);assert.equal((cube.material as THREE.MeshStandardMaterial).map,texture);assert.ok(Math.abs(size.z-size.y)<1e-5);variants++;
 }
 assert.ok(variants>=8);assert.equal(friendSlot({id:4,kind:'coin'}),false);assert.equal(friendSlot({id:5,kind:'guardrail'}),false);
});
test('disabling or removing a photo restores original obstacles without changing the entity or rules',()=>{
 const friends=new FriendObstacles(),entity={id:4,kind:'guardrail' as ObstacleKind,lane:1,z:30};assert.equal(friends.replaces(entity),false);
 friends.setPhoto({} as HTMLImageElement);assert.equal(friends.replaces(entity),true);friends.render([entity]);assert.equal(friends.group.children.length,1);assert.ok(Math.abs(friends.group.children[0].position.z+14.4)<1e-6);assert.equal(entity.z,30);
 friends.setPhoto(null);friends.render([entity]);assert.equal(friends.replaces(entity),false);assert.equal(friends.group.children.length,0);
});

test('photo obstacles follow both outer Racing lanes',()=>{
 const friends=new FriendObstacles();friends.setPhoto({} as HTMLImageElement);
 friends.render([{id:4,kind:'wall',lane:0,z:30},{id:8,kind:'wall',lane:4,z:30}],'racing');
 assert.deepEqual(friends.group.children.map(node=>node.position.x),[-3.2,3.2]);
});
