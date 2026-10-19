import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {CityEnvironment,type Placement,type SceneryLayout} from './city-scene.ts';
export const RACING_MODELS=['grandStandCovered','pitsGarage','bannerTowerRed','fenceStraight','raceCarRed','flagCheckers'] as const;
export function racingPlacements(name:string):Placement[]{
  const out:Placement[]=[];
  for(const side of [-1,1]){
    const yaw=-side*Math.PI/2;
    if(name==='grandStandCovered')for(const z of [-8,-40])out.push({x:side*12,z,scale:.7,yaw});
    if(name==='pitsGarage')for(const z of [-24,-56])out.push({x:side*12,z,scale:.7,yaw});
    if(name==='fenceStraight')for(let z=0;z>-64;z-=8)out.push({x:side*4.6,z,scale:.8,yaw:Math.PI/2});
    if(name==='bannerTowerRed')for(const z of [0,-32])out.push({x:side*5.5,z,scale:.45,yaw:0});
    if(name==='raceCarRed')out.push({x:side*7,z:-18,scale:.32,yaw:side*Math.PI});
    if(name==='flagCheckers')for(const z of [-12,-44])out.push({x:side*5.5,z,scale:.5,yaw:0});
  }
  return out;
}
export const RACING_LAYOUT:SceneryLayout={name:'Racing Track',models:RACING_MODELS,blockLength:64,placements:racingPlacements};
export async function loadRacingEnvironment(decorate:(m:THREE.Material)=>void){
  const loader=new GLTFLoader(),models=new Map<string,THREE.Group>();
  await Promise.all(RACING_MODELS.map(async name=>{const gltf=await loader.loadAsync(`/models/racing_track/${name}.gltf`);models.set(name,gltf.scene);}));
  return new CityEnvironment(models,decorate,RACING_LAYOUT);
}
