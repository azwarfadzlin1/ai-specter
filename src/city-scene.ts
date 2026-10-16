import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export const CITY_MODELS = [
  'building-a', 'building-b', 'building-c',
  'building-skyscraper-a', 'building-skyscraper-b', 'building-skyscraper-c',
  'detail-awning', 'detail-overhang', 'detail-parasol-a'
] as const;
export type CityModel = typeof CITY_MODELS[number];
export const CITY_TEXTURE_URL = '/models/city/Textures/colormap.png';
export const CITY_BLOCK_LENGTH = 48;
const BLOCK_COUNT = 4;
type Placement = { x: number; z: number; scale: number; yaw: number };

export function cityPlacements(name: CityModel): Placement[] {
  const placements: Placement[] = [];
  for (const side of [-1, 1]) {
    const yaw = -side * Math.PI / 2; // Kenney storefronts face +Z; turn them toward the track.
    if (name === 'building-a' || name === 'building-b' || name === 'building-c') {
      const pattern = ['building-a', 'building-b', 'building-c', 'building-b', 'building-a', 'building-c'];
      pattern.forEach((model, slot) => {
        if (model === name) placements.push({ x: side * 7.2, z: -slot * 8, scale: 6, yaw });
      });
    } else if (name.startsWith('building-skyscraper')) {
      const slot = ['building-skyscraper-a', 'building-skyscraper-b', 'building-skyscraper-c'].indexOf(name);
      placements.push({ x: side * 15.5, z: -slot * 16 - 4, scale: 5.2, yaw });
    } else if (name === 'detail-awning') {
      for (const z of [0, -32]) placements.push({ x: side * 4.4, z, scale: 6, yaw });
    } else if (name === 'detail-overhang') {
      for (const z of [-8, -24]) placements.push({ x: side * 4.4, z, scale: 6, yaw });
    } else {
      for (const z of [-13, -43]) placements.push({ x: side * 4.25, z, scale: 5, yaw: side * .3 });
    }
  }
  return placements;
}

/** Instanced scenery, recycled by whole blocks with no per-frame asset loading. */
export class CityEnvironment {
  group = new THREE.Group();
  private batches: { mesh: THREE.InstancedMesh; placements: Placement[] }[] = [];
  private transform = new THREE.Object3D();

  constructor(models: Map<CityModel, THREE.Group>, decorate: (material: THREE.Material) => void) {
    this.group.name = 'Kenney Commercial District';
    const decorated = new Set<THREE.Material>();
    for (const name of CITY_MODELS) {
      const model = models.get(name)!;
      model.updateMatrixWorld(true);
      const bounds = new THREE.Box3().setFromObject(model);
      const centre = bounds.getCenter(new THREE.Vector3());
      const origin = new THREE.Matrix4().makeTranslation(-centre.x, -bounds.min.y, -centre.z);
      const placements = cityPlacements(name);
      model.traverse(child => {
        if (!(child instanceof THREE.Mesh)) return;
        const geometry = child.geometry.clone().applyMatrix4(child.matrixWorld).applyMatrix4(origin);
        const materials: THREE.Material[] = Array.isArray(child.material) ? child.material : [child.material];
        for (const material of materials) if (!decorated.has(material)) { decorate(material); decorated.add(material); }
        const mesh = new THREE.InstancedMesh(geometry, child.material, placements.length * BLOCK_COUNT);
        mesh.name = name;
        mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        mesh.frustumCulled = false; // CPU bounds cannot represent the curved vertex shader.
        this.batches.push({ mesh, placements });
        this.group.add(mesh);
      });
      // Instance geometries now own their transformed copies; materials/textures are shared.
      model.traverse(child => { if (child instanceof THREE.Mesh) child.geometry.dispose(); });
    }
    this.update(0);
  }

  update(distance: number) {
    const offset = ((distance % CITY_BLOCK_LENGTH) + CITY_BLOCK_LENGTH) % CITY_BLOCK_LENGTH;
    for (const { mesh, placements } of this.batches) {
      let index = 0;
      for (let block = 0; block < BLOCK_COUNT; block++) for (const placement of placements) {
        this.transform.position.set(placement.x, 0, 16 - block * CITY_BLOCK_LENGTH + offset + placement.z);
        this.transform.rotation.set(0, placement.yaw, 0);
        this.transform.scale.setScalar(placement.scale);
        this.transform.updateMatrix();
        mesh.setMatrixAt(index++, this.transform.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
    }
  }
}

export async function loadCityEnvironment(decorate: (material: THREE.Material) => void) {
  const loader = new GLTFLoader();
  const models = new Map<CityModel, THREE.Group>();
  const results = await Promise.allSettled(CITY_MODELS.map(async name => {
    const gltf = await loader.loadAsync(`/models/city/${name}.glb`);
    models.set(name, gltf.scene);
  }));
  if (results.some(result => result.status === 'rejected')) {
    for (const model of models.values()) model.traverse(child => {
      if (!(child instanceof THREE.Mesh)) return;
      child.geometry.dispose();
      for (const material of Array.isArray(child.material) ? child.material : [child.material]) {
        (material as THREE.MeshStandardMaterial).map?.dispose(); material.dispose();
      }
    });
    throw new Error('City models or their colormap could not be loaded.');
  }
  return new CityEnvironment(models, decorate);
}
