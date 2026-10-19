// Offline only: one skinned character, all five clips, and optimized original textures.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve, basename } from 'node:path';
import { spawnSync } from 'node:child_process';
import * as THREE from 'three';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { prepareRunnerClip } from '../src/runner-model.ts';

export async function prepareCharacter(config) {
const root = fileURLToPath(new URL('../', import.meta.url));
const output = resolve(root, 'public/models', config.slug);
const raw = resolve(root, 'references', config.slug+'-textures');
await mkdir(output, { recursive: true }); await mkdir(raw, { recursive: true });
const pythonArg = process.argv.indexOf('--python');
const python = pythonArg >= 0 ? process.argv[pythonArg + 1] : process.env.MODEL_PYTHON || 'python';

// Capture embedded images without a browser or GPU. They are decoded by Pillow below.
function texture(url) { const t = new THREE.Texture(); t.userData.source = url; return t; }
THREE.TextureLoader.prototype.load = function (url) { return texture(url); };
const manager = new THREE.LoadingManager();
manager.addHandler(/\.tga$/i, { load: texture });
class BlobReader {
  readAsArrayBuffer(blob) { blob.arrayBuffer().then(data => { this.result = data; this.onloadend?.(); }); }
  readAsDataURL(blob) { blob.arrayBuffer().then(data => { this.result = `data:${blob.type};base64,${Buffer.from(data).toString('base64')}`; this.onloadend?.(); }); }
}
globalThis.FileReader = BlobReader;

const files = config.files;
async function parse(file) {
  const bytes = await readFile(resolve(root, config.sourceDirectory, file));
  return new FBXLoader(manager).parse(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '');
}
const base = await parse(config.baseFile || files[config.defaultClip]);
const clips = [];
for (const [name, file] of Object.entries(files)) {
  const model = name === config.defaultClip ? base : await parse(file);
  const source = model.animations.find(clip => clip.tracks.length > 0 && clip.duration > 0);
  if (!source) throw new Error(`No animation in ${file}`);
  const prepared = source.clone();
  if(config.baseFile) for(const track of prepared.tracks){
    const node=THREE.PropertyBinding.parseTrackName(track.name).nodeName;
    let target; base.traverse(n=>{if(n.isBone && n.name.replace(/^mixamorig[0-9]*:?/,'')===node.replace(/^mixamorig[0-9]*:?/,''))target=n;});
    if(!target)throw new Error('Missing target bone '+node);
    track.name=track.name.replace(node,target.name);
  }
  for (const track of prepared.tracks) {
    const node = THREE.PropertyBinding.parseTrackName(track.name).nodeName;
    if (!base.getObjectByName(node)) throw new Error(`${file}: missing target bone ${node}`);
  }
  clips.push(prepareRunnerClip(prepared, name));
  console.log(`Prepared ${name}: ${source.duration.toFixed(2)}s, ${source.tracks.length} tracks`);
}

const materials = new Map();
base.traverse(node => { if (node.isMesh) for (const mat of Array.isArray(node.material) ? node.material : [node.material]) materials.set(mat.uuid, mat); });
const textureJobs = [], materialMaps = new Map(), converted = new Map();
for (const original of materials.values()) {
  const name = original.name;
  const slots = {};
  for (const slot of ['map', 'normalMap']) {
    const source = original[slot];
    if (!source?.userData.source) continue;
    const response = await fetch(source.userData.source);
    if (!response.ok) throw new Error(`Could not extract ${name} ${slot}`);
    const input = resolve(raw, `${name}-${slot}.source`);
    await writeFile(input, Buffer.from(await response.arrayBuffer()));
    const filename = `${name}-${slot}.png`;
    textureJobs.push({ input, output: resolve(output, filename), flipY: source.flipY });
    slots[slot] = filename;
  }
  materialMaps.set(name, slots);
  converted.set(original.uuid, new THREE.MeshStandardMaterial({
    name, color: original.color, roughness: 0.9, metalness: 0,
    transparent: original.transparent, opacity: original.opacity,
    alphaTest: original.alphaTest, side: original.side
  }));
}
const jobsFile = resolve(raw, 'jobs.json');
await writeFile(jobsFile, JSON.stringify(textureJobs, null, 2));
const conversion = spawnSync(python, [resolve(root, 'scripts/resize-model-textures.py'), jobsFile], { encoding: 'utf8' });
if (conversion.stdout) process.stdout.write(conversion.stdout);
if (conversion.status !== 0) throw new Error(conversion.stderr || 'Texture conversion failed. Pass --python <Python with Pillow>.');
base.traverse(node => { if (node.isMesh) node.material = Array.isArray(node.material) ? node.material.map(m => converted.get(m.uuid)) : converted.get(node.material.uuid); });
base.name = config.character.replaceAll(' ', '')+'Source';
const gltf = await new GLTFExporter().parseAsync(base, { animations: clips, binary: false, onlyVisible: false });
const binary = Buffer.from(gltf.buffers[0].uri.split(',')[1], 'base64');
await writeFile(resolve(output, basename(config.slug)+'.bin'), binary);
gltf.buffers[0].uri = basename(config.slug)+'.bin';
gltf.images = []; gltf.textures = []; gltf.samplers = [{ magFilter: 9729, minFilter: 9987, wrapS: 10497, wrapT: 10497 }];
for (const mat of gltf.materials) {
  for (const [slot, filename] of Object.entries(materialMaps.get(mat.name) || {})) {
    const source = gltf.images.push({ uri: filename }) - 1;
    const index = gltf.textures.push({ source, sampler: 0 }) - 1;
    if (slot === 'map') { mat.pbrMetallicRoughness.baseColorTexture = { index }; }
    if (slot === 'normalMap') { mat.normalTexture = { index }; }
  }
}
gltf.asset.extras = { character: config.character, modelForward: '+Z', gameplayForward: '-Z', orientationOwner: 'actor container', sourceFiles: files };
await writeFile(resolve(output, basename(config.slug)+'.gltf'), JSON.stringify(gltf));
console.log(`Saved ${output}: ${(binary.length / 1048576).toFixed(2)} MB geometry and all clips.`);

}
