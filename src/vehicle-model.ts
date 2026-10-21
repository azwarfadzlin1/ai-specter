import * as THREE from 'three';
/** Both supplied cars face +Z, like the runner rigs. Fit one lane and ground them. */
export function fitVehicle(model:THREE.Object3D,width=1.1,length=2.5){
 model.updateMatrixWorld(true);
 const box=new THREE.Box3().setFromObject(model),size=box.getSize(new THREE.Vector3()),center=box.getCenter(new THREE.Vector3());
 if(!(size.x>0&&size.y>0&&size.z>0))throw new Error('Vehicle has invalid bounds');
 const scale=Math.min(width/size.x,length/size.z);model.scale.multiplyScalar(scale);
 model.position.add(new THREE.Vector3(-center.x*scale,-box.min.y*scale,-center.z*scale));model.updateMatrixWorld(true);
}
export function vehiclePose(group:THREE.Group,jump:number,slide:boolean,laneDelta:number){
 group.rotation.x=-jump*.12;group.rotation.z=-laneDelta*.12;
 // A low arcade drift pose uses the same slide clearance window as every runner.
 group.scale.y=slide?.45:1;
}
