// Upgrade the uploaded Boo material extension removed from current Three.js.
import {readFileSync,writeFileSync} from 'node:fs';
const file=new URL('../public/models/blocker/boo.glb',import.meta.url),bytes=readFileSync(file),length=bytes.readUInt32LE(12),gltf=JSON.parse(bytes.subarray(20,20+length));
for(const m of gltf.materials){
  const old=m.extensions?.KHR_materials_pbrSpecularGlossiness;if(!old)continue;
  m.pbrMetallicRoughness={baseColorFactor:old.diffuseFactor||[1,1,1,1],metallicFactor:0,roughnessFactor:.7,...(old.diffuseTexture?{baseColorTexture:old.diffuseTexture}:{})};
  delete m.extensions.KHR_materials_pbrSpecularGlossiness;
}
for(const key of ['extensionsUsed','extensionsRequired'])if(gltf[key])gltf[key]=gltf[key].filter(e=>e!=='KHR_materials_pbrSpecularGlossiness');
let json=Buffer.from(JSON.stringify(gltf));json=Buffer.concat([json,Buffer.alloc((4-json.length%4)%4,32)]);
const header=Buffer.from(bytes.subarray(0,20)),tail=bytes.subarray(20+length);header.writeUInt32LE(20+json.length+tail.length,8);header.writeUInt32LE(json.length,12);
writeFileSync(file,Buffer.concat([header,json,tail]));
