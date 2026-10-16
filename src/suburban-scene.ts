import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {CityEnvironment,type Placement,type SceneryLayout} from './city-scene.ts';

export const SUBURBAN_MODELS=[
  'building-type-a','building-type-b','building-type-c','building-type-d','building-type-e','building-type-f',
  'fence-1x2','fence-low','fence','path-long','path-short','path-stones-long','path-stones-messy',
  'planter','tree-large','tree-small'
] as const;
export const SUBURBAN_BLOCK_LENGTH=72;
export function suburbanPlacements(name:string):Placement[]{
  const placements:Placement[]=[];
  for(const side of [-1,1]){
    const yaw=-side*Math.PI/2;
    if(name.startsWith('building-type-')){
      const slot=SUBURBAN_MODELS.indexOf(name as typeof SUBURBAN_MODELS[number]);
      placements.push({x:side*8.5,z:-slot*12,scale:6,yaw});
    } else if(name.startsWith('fence')){
      const slot=['fence','fence-low','fence-1x2'].indexOf(name);
      for(let i=0;i<6;i++)placements.push({x:side*4.8,z:-i*12-slot*3,scale:4,yaw});
    } else if(name.startsWith('path')){
      const slot=['path-long','path-short','path-stones-long','path-stones-messy'].indexOf(name);
      for(let i=0;i<3;i++)placements.push({x:side*5,z:-i*24-slot*5,scale:4,yaw:0});
    } else if(name==='planter'){
      for(const z of [-8,-32,-56])placements.push({x:side*4.5,z,scale:3,yaw});
    } else {
      for(const z of name==='tree-large'?[-6,-30,-54]:[-18,-42,-66])placements.push({x:side*5.5,z,scale:5,yaw:side*.3});
    }
  }
  return placements;
}
export const SUBURBAN_LAYOUT:SceneryLayout={name:'Suburban Area',models:SUBURBAN_MODELS,blockLength:SUBURBAN_BLOCK_LENGTH,placements:suburbanPlacements};
export async function loadSuburbanEnvironment(decorate:(material:THREE.Material)=>void){
  const loader=new GLTFLoader(),models=new Map<string,THREE.Group>();
  const results=await Promise.allSettled(SUBURBAN_MODELS.map(async name=>{
    const gltf=await loader.loadAsync(`/models/suburban/${name}.glb`);models.set(name,gltf.scene);
  }));
  if(results.some(result=>result.status==='rejected'))throw new Error('Suburban models or their palette could not load.');
  return new CityEnvironment(models,decorate,SUBURBAN_LAYOUT);
}
