import {clone as cloneRig} from 'three/addons/utils/SkeletonUtils.js';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {OBSTACLE_HEIGHTS,OBSTACLE_WIDTHS,SLIDE_CLEARANCE} from './rules.ts';

export const BLOCKER_ASSETS = {
  guardrail:'/models/blocker/guardrail-section-68c3c4.glb',
  mine:'/models/blocker/space-mine-3a1654.glb',
  cone:'/models/blocker/traffic-cone-247748.glb',
  firewall:'/models/blocker/firewall.glb',
  boo:'/models/blocker/boo.glb',bullet:'/models/blocker/bullet_bill_super_mario_bros.glb',cheep:'/models/blocker/cheep_cheep_super_mario_bros.glb',
  redBarrier:'/models/racing_track/barrierRed.gltf',whiteBarrier:'/models/racing_track/barrierWhite.gltf',pylon:'/models/racing_track/pylon.gltf',
  roadBump:'/models/racing_track/roadBump.gltf',wall:'/models/racing_track/barrierWall.gltf',ramp:'/models/racing_track/ramp.gltf',
  coin: '/models/blocker/fiuu_coin.glb'
} as const;
export type BlockerModel = keyof typeof BLOCKER_ASSETS;

// The fish and bullet exports face -X; players approach from +Z. Boo already faces +Z.
export const BLOCKER_YAWS:Partial<Record<BlockerModel,number>>={cheep:Math.PI/2,bullet:Math.PI/2};

export function prepareBlocker(model: THREE.Group, kind: BlockerModel) {
  model.rotation.y+=BLOCKER_YAWS[kind]||0;
  model.updateMatrixWorld(true);
  const bounds=new THREE.Box3().setFromObject(model,true), size=bounds.getSize(new THREE.Vector3()), centre=bounds.getCenter(new THREE.Vector3());
  if(size.x<=0||size.y<=0)throw new Error('Empty obstacle model');
  const group=new THREE.Group();group.name=kind;group.userData.asset=BLOCKER_ASSETS[kind];
  if(kind==='coin') {
    const scale=.56/Math.max(size.x,size.y);
    model.position.sub(centre);group.add(model);group.scale.setScalar(scale);
  } else {
    model.position.sub(new THREE.Vector3(centre.x,bounds.min.y,centre.z));group.add(model);
    group.scale.set(OBSTACLE_WIDTHS[kind]/size.x,OBSTACLE_HEIGHTS[kind]/size.y,Math.min(1,.95/Math.max(size.z,.01)));
  }
  group.updateMatrixWorld(true);
  // Collapse dozens of separate exported pieces into one draw per material.
  const batches=new Map<THREE.Material,THREE.BufferGeometry[]>();
  group.traverse(child=>{
    if(!(child instanceof THREE.Mesh)||Array.isArray(child.material))return;
    let geometry=child.geometry.clone().applyMatrix4(child.matrixWorld);
    if(geometry.index){const indexed=geometry;geometry=indexed.toNonIndexed();indexed.dispose();}
    for(const attribute of Object.keys(geometry.attributes))if(!['position','normal','uv','color'].includes(attribute))geometry.deleteAttribute(attribute);
    if(!geometry.getAttribute('normal'))geometry.computeVertexNormals();
    if(!geometry.getAttribute('uv'))geometry.setAttribute('uv',new THREE.BufferAttribute(new Float32Array(geometry.getAttribute('position').count*2),2));
    const list=batches.get(child.material)||[];list.push(geometry);batches.set(child.material,list);
  });
  const baked=new THREE.Group();baked.name=kind;baked.userData.asset=BLOCKER_ASSETS[kind];
  for(const [material,geometries] of batches){
    const geometry=mergeGeometries(geometries);geometries.forEach(g=>g.dispose());
    if(!geometry)throw new Error('Could not prepare obstacle geometry');
    const mesh=new THREE.Mesh(geometry,material);mesh.position.y=kind==='coin'?0:(SLIDE_CLEARANCE[kind]||0);baked.add(mesh);
  }
  return baked;
}

export function modelThumbnail(model: THREE.Object3D, renderer: THREE.WebGLRenderer) {
  const scene=new THREE.Scene();scene.add(new THREE.HemisphereLight('#d9f8ff','#282137',3));
  const key=new THREE.DirectionalLight('#ffffff',3);key.position.set(3,4,5);scene.add(key);
  const copy=cloneRig(model);scene.add(copy);copy.updateMatrixWorld(true);
  const bounds=new THREE.Box3().setFromObject(copy), centre=bounds.getCenter(new THREE.Vector3()), size=bounds.getSize(new THREE.Vector3());
  const d=Math.max(size.x,size.y,size.z)*2.1,camera=new THREE.PerspectiveCamera(35,1,.01,Math.max(100,d*8));
  camera.position.copy(centre).add(new THREE.Vector3(d*.4,d*.2,d));camera.lookAt(centre);
  renderer.render(scene,camera);return renderer.domElement.toDataURL('image/png');
}
