import {NodeIO} from '@gltf-transform/core';import {ALL_EXTENSIONS} from '@gltf-transform/extensions';import {dedup,weld,resample,prune,textureCompress,meshopt} from '@gltf-transform/functions';import {MeshoptEncoder} from 'meshoptimizer';import sharp from 'sharp';import {statSync} from 'node:fs';
await MeshoptEncoder.ready;
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.encoder':MeshoptEncoder});
for(const [id,dir] of [['leonard','leonard'],['james','paid_character/james'],['ninja','paid_character/ninja'],['swat','paid_character/swat']]){
 const base='public/models/'+dir+'/',doc=await io.read(base+id+'.gltf');
 const before=statSync(base+id+'.bin').size+doc.getRoot().listTextures().reduce((n,t)=>n+(t.getImage()?.byteLength||0),0);
 await doc.transform(dedup(),weld(),resample(),prune(),textureCompress({encoder:sharp,targetFormat:'webp',resize:[512,512],quality:85}),meshopt({encoder:MeshoptEncoder,level:'high'}));
 await io.write(base+id+'-mobile.glb',doc);console.log(id,Math.round(before/1024)+' KB -> '+Math.round(statSync(base+id+'-mobile.glb').size/1024)+' KB');
}
