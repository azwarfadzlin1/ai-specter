import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
import {GLTFLoader,type GLTF} from 'three/addons/loaders/GLTFLoader.js';
import {CHARACTERS,type CharacterId} from './character-catalog.ts';
const cache=new Map<CharacterId,Promise<GLTF>>();
export function characterAsset(id:CharacterId){
  if(!cache.has(id)){
    const promise=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(CHARACTERS.find(c=>c.id===id)!.url).catch(error=>{cache.delete(id);throw error;});
    cache.set(id,promise);
  }
  return cache.get(id)!;
}
