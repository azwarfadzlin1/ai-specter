import fs from 'node:fs/promises';import * as T from 'three';import {FBXLoader} from 'three/addons/loaders/FBXLoader.js';import {GLTFExporter} from 'three/addons/exporters/GLTFExporter.js';
T.TextureLoader.prototype.load=function(){return new T.Texture()};globalThis.FileReader=class{readAsArrayBuffer(b){b.arrayBuffer().then(x=>{this.result=x;this.onloadend?.()})}readAsDataURL(b){b.arrayBuffer().then(x=>{this.result='data:'+b.type+';base64,'+Buffer.from(x).toString('base64');this.onloadend?.()})}};
const names=['grandStandCovered','pitsGarage','bannerTowerRed','fenceStraight','raceCarRed','barrierRed','barrierWhite','pylon','roadBump','barrierWall','ramp','flagCheckers'];
for(const name of names){let s=await fs.readFile('public/models/racing_track/'+name+'.fbx','utf8'),depth=0;
s=s.replace(/,(\s*\})/g,'$1');s=s.split(/\r?\n/).map(l=>{let t=l.trim();if(t.startsWith('}'))depth--;let out='\t'.repeat(Math.max(0,depth))+t;if(t.endsWith('{'))depth++;return out}).join('\n');let b=Buffer.from(s),model=new FBXLoader().parse(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'');
const textureSlots=[];model.traverse(n=>{if(!n.isMesh)return;const uv=n.geometry.getAttribute('uv');if(uv)for(let i=0;i<uv.count;i++)uv.setY(i,1-uv.getY(i));n.material=(Array.isArray(n.material)?n.material:[n.material]).map(m=>{let out=new T.MeshStandardMaterial({name:m.name,color:m.color,roughness:.85,transparent:m.transparent,opacity:m.opacity,side:T.DoubleSide});if(['tankco','checkers','net'].includes(m.name))textureSlots.push(m.name);return out;});for(const group of n.geometry.groups){group.materialIndex=Number(group.materialIndex);if(!Number.isInteger(group.materialIndex)||group.materialIndex>=n.material.length)throw new Error(name+': missing material '+group.materialIndex);}
});
let g=await new GLTFExporter().parseAsync(model,{binary:false});let bin=Buffer.from(g.buffers[0].uri.split(',')[1],'base64');g.buffers[0].uri=name+'.bin';
// Original racing textures are tiny PNGs; embedded per material with their UVs.
g.images=[];g.textures=[];g.samplers=[{magFilter:9729,minFilter:9987,wrapS:10497,wrapT:10497}];for(let m of g.materials||[]){if(!textureSlots.includes(m.name))continue;let image=await fs.readFile('public/models/racing_track/Textures/'+m.name+'.png');let source=g.images.push({uri:'data:image/png;base64,'+image.toString('base64')})-1;let index=g.textures.push({source,sampler:0})-1;m.pbrMetallicRoughness.baseColorTexture={index};}
await fs.writeFile('public/models/racing_track/'+name+'.bin',bin);await fs.writeFile('public/models/racing_track/'+name+'.gltf',JSON.stringify(g));console.log(name,bin.length,new T.Box3().setFromObject(model).getSize(new T.Vector3()).toArray())}



