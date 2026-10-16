import * as THREE from 'three';

export function frameMonsterIntro(camera:THREE.PerspectiveCamera){
  camera.up.set(0,1,0);
  camera.position.set(3.2,2.1,-2.5);
  camera.lookAt(0,1,2.5);
  // lookAt may express this reverse view with a pi Euler roll. Clearing only
  // rotation.z flips the image; retain the complete upright quaternion.
  camera.updateMatrixWorld(true);
}
