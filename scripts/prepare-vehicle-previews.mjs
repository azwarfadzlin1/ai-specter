import {NodeIO}from '@gltf-transform/core';import {ALL_EXTENSIONS}from '@gltf-transform/extensions';import {MeshoptDecoder}from 'meshoptimizer';
// Offline software previews from the supplied rigs: no browser or WebGL download.
import fs from 'node:fs/promises';import * as T from 'three';import sharp from 'sharp';import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
globalThis.ProgressEvent=class extends Event{};
await fs.mkdir('public/models/previews',{recursive:true});
for(const id of ['civic']){
 const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.decoder':MeshoptDecoder});await MeshoptDecoder.ready;const doc=await io.read('public/models/honda_civic_character/civic-mobile.glb');
 for(const ext of doc.getRoot().listExtensionsUsed())if(ext.extensionName==='EXT_meshopt_compression')ext.dispose();
 const {json:g,resources}=await io.writeJSON(doc),textures=new Map();
 for(const m of g.materials){const idx=m.pbrMetallicRoughness?.baseColorTexture?.index;if(idx!==undefined){const texture=g.textures[idx],image=g.images[texture.source??texture.extensions?.EXT_texture_webp?.source];const {data,info}=await sharp(Buffer.from(resources[image.uri])).ensureAlpha().raw().toBuffer({resolveWithObject:true});textures.set(m.name,{data,info});}delete m.pbrMetallicRoughness?.baseColorTexture;delete m.normalTexture;}
 const strip=o=>{if(!o||typeof o!=='object')return;for(const k of Object.keys(o)){if(k.endsWith('Texture'))delete o[k];else strip(o[k]);}};for(const m of g.materials)strip(m);delete g.images;delete g.textures;delete g.samplers;for(const b of g.buffers)b.uri='data:application/octet-stream;base64,'+Buffer.from(resources[b.uri]).toString('base64');
 const {scene}=await new GLTFLoader().parseAsync(JSON.stringify(g),'');scene.updateMatrixWorld(true);
 const box=new T.Box3().setFromObject(scene,true),centre=box.getCenter(new T.Vector3()),size=box.getSize(new T.Vector3()),d=Math.max(...size.toArray())*1.8;
 const camera=new T.PerspectiveCamera(35,1,.1,5000);camera.position.copy(centre).add(new T.Vector3(d*.24,d*.07,d));camera.lookAt(centre);camera.updateMatrixWorld(true);const light=new T.Vector3(1,2,3).normalize(),tris=[];
 scene.traverse(n=>{if(!n.isMesh)return;const geom=n.geometry,indices=geom.index,uv=geom.getAttribute('uv'),mat=n.material;if(Array.isArray(mat))throw new Error('Expected GLTF primitives');const tex=textures.get(mat.name),count=indices?indices.count:geom.getAttribute('position').count;
 for(let i=0;i<count;i+=3){const ids=[0,1,2].map(j=>indices?indices.getX(i+j):i+j),v=ids.map(j=>n.getVertexPosition(j,new T.Vector3()).applyMatrix4(n.matrixWorld));const norm=new T.Vector3().subVectors(v[1],v[0]).cross(new T.Vector3().subVectors(v[2],v[0])).normalize();let color=mat.color.clone().convertLinearToSRGB().toArray().map(c=>c*255),alpha=mat.opacity;
 if(tex&&uv){let u=ids.reduce((s,j)=>s+uv.getX(j),0)/3,t=ids.reduce((s,j)=>s+uv.getY(j),0)/3;let x=Math.max(0,Math.min(tex.info.width-1,Math.round(u*(tex.info.width-1)))),y=Math.max(0,Math.min(tex.info.height-1,Math.round(t*(tex.info.height-1))));let k=(y*tex.info.width+x)*4;color=color.map((c,j)=>c*tex.data[k+j]/255);alpha*=tex.data[k+3]/255;}
 if(alpha<.5)continue;let shade=.55+.45*Math.max(0,norm.dot(light));let points=v.map(p=>p.project(camera));tris.push({z:points.reduce((s,p)=>s+p.z,0)/3,svg:'<polygon points="'+points.map(p=>((p.x+1)*128).toFixed(2)+','+((1-p.y)*128).toFixed(2)).join(' ')+'" fill="rgb('+color.map(c=>Math.round(c*shade)).join(',')+')"/>'});
 }});tris.sort((a,b)=>b.z-a.z);const svg='<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 256 256">'+tris.map(t=>t.svg).join('')+'</svg>';await sharp(Buffer.from(svg)).webp({quality:90}).toFile('public/models/previews/'+id+'.webp');console.log(id,tris.length+' faces rendered');
}
