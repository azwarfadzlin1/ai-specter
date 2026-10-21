import {prepareCharacter} from './model-pipeline.mjs';
import {NodeIO} from '@gltf-transform/core';import {ALL_EXTENSIONS} from '@gltf-transform/extensions';
import {dedup,weld,resample,prune,textureCompress,meshopt} from '@gltf-transform/functions';import {MeshoptEncoder} from 'meshoptimizer';import sharp from 'sharp';import {statSync} from 'node:fs';
await MeshoptEncoder.ready;const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.encoder':MeshoptEncoder});
for(const [id,file]of [['infosec','infosec.fbx'],['monster','monster.fbx'],['zombie','Zombie Running.fbx']]){
 await prepareCharacter({character:id,sourceDirectory:'public/models/crawl-monster',slug:'pursuers/'+id,defaultClip:'run',files:{run:file}});
 const base='public/models/pursuers/'+id+'/'+id,doc=await io.read(base+'.gltf');
 await doc.transform(dedup(),weld(),resample(),prune(),textureCompress({encoder:sharp,targetFormat:'webp',resize:[512,512],quality:85}),meshopt({encoder:MeshoptEncoder,level:'high'}));
 await io.write(base+'-mobile.glb',doc);console.log(id+': '+Math.round(statSync(base+'-mobile.glb').size/1024)+' KB');
}
