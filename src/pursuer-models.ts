import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
import type {RunMap} from './rules.ts';
export const PURSUERS={
 infosec:{name:'Infosec',url:'/models/pursuers/infosec/infosec-mobile.glb',height:2,clip:'run'},
 monster:{name:'Monster',url:'/models/pursuers/monster/monster-mobile.glb',height:2.1,clip:'run'},
 zombie:{name:'Zombie',url:'/models/pursuers/zombie/zombie-mobile.glb',height:2.05,clip:'run'},
 crawl:{name:'Crawl Monster',url:'/models/crawl-monster/crawl-monster.gltf',height:2.1,clip:'crawl'}
} as const;
export type PursuerId=keyof typeof PURSUERS;
export const MAP_PURSUERS:Record<RunMap,PursuerId>={office:'infosec',outdoor:'monster',suburban:'zombie',racing:'crawl'};
const assets=new Map<PursuerId,ReturnType<GLTFLoader['loadAsync']>>();
export function pursuerAsset(id:PursuerId){
 if(!assets.has(id))assets.set(id,new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(PURSUERS[id].url).catch(error=>{assets.delete(id);throw error;}));
 return assets.get(id)!;
}
export function preparePursuer(model:THREE.Object3D,animations:THREE.AnimationClip[],id:PursuerId){
 model.updateMatrixWorld(true);
 const spec=PURSUERS[id],bounds=new THREE.Box3().setFromObject(model),size=bounds.getSize(new THREE.Vector3()),center=bounds.getCenter(new THREE.Vector3());
 if(!(size.y>0))throw new Error(spec.name+' has invalid bounds');
 const scale=spec.height/size.y;model.scale.multiplyScalar(scale);model.position.add(new THREE.Vector3(-center.x*scale,-bounds.min.y*scale,-center.z*scale));
 const clip=animations.find(a=>a.name===spec.clip);if(!clip)throw new Error(spec.name+' has no '+spec.clip+' animation');
 const mixer=new THREE.AnimationMixer(model),action=mixer.clipAction(clip).setLoop(THREE.LoopRepeat,Infinity).play();mixer.update(0);model.updateMatrixWorld(true);
 const jaw=model.getObjectByName('mixamorigJaw')||null;
 return {model,mixer,action,jaw,jawRest:jaw?.quaternion.clone()||new THREE.Quaternion(),id};
}
