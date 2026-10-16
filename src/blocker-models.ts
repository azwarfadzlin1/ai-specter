import * as THREE from 'three';

export const BLOCKER_ASSETS = {
  firewall: '/models/blocker/firewall.glb',
  fraud: '/models/blocker/fraud_trap.glb',
  coin: '/models/blocker/fiuu_coin.glb'
} as const;
export type BlockerModel = keyof typeof BLOCKER_ASSETS;

export function prepareBlocker(model: THREE.Group, kind: BlockerModel) {
  model.updateMatrixWorld(true);
  const bounds=new THREE.Box3().setFromObject(model), size=bounds.getSize(new THREE.Vector3()), centre=bounds.getCenter(new THREE.Vector3());
  if(size.x<=0||size.y<=0)throw new Error('Empty obstacle model');
  const group=new THREE.Group();group.name=kind;group.userData.asset=BLOCKER_ASSETS[kind];
  if(kind==='coin') {
    const scale=.56/Math.max(size.x,size.y);
    model.position.sub(centre);group.add(model);group.scale.setScalar(scale);
  } else {
    model.position.sub(new THREE.Vector3(centre.x,bounds.min.y,centre.z));group.add(model);
    group.scale.set(1.35/size.x,(kind==='firewall'?2.2:1.5)/size.y,Math.min(1,.7/Math.max(size.z,.01)));
  }
  group.updateMatrixWorld(true);return group;
}

export function modelThumbnail(model: THREE.Object3D, renderer: THREE.WebGLRenderer) {
  const scene=new THREE.Scene();scene.add(new THREE.HemisphereLight('#d9f8ff','#282137',3));
  const key=new THREE.DirectionalLight('#ffffff',3);key.position.set(3,4,5);scene.add(key);
  const copy=model.clone();scene.add(copy);copy.updateMatrixWorld(true);
  const bounds=new THREE.Box3().setFromObject(copy), centre=bounds.getCenter(new THREE.Vector3()), size=bounds.getSize(new THREE.Vector3());
  const camera=new THREE.PerspectiveCamera(35,1,.01,100), d=Math.max(size.x,size.y,size.z)*2.1;
  camera.position.copy(centre).add(new THREE.Vector3(d*.4,d*.2,d));camera.lookAt(centre);
  renderer.render(scene,camera);return renderer.domElement.toDataURL('image/png');
}
