import * as THREE from 'three';

export function createHeartModel(){
  const shape=new THREE.Shape();shape.moveTo(0,-.45);
  shape.bezierCurveTo(-.15,-.2,-.65,.1,-.5,.4);
  shape.bezierCurveTo(-.35,.7,-.08,.65,0,.45);
  shape.bezierCurveTo(.08,.65,.35,.7,.5,.4);
  shape.bezierCurveTo(.65,.1,.15,-.2,0,-.45);
  const geometry=new THREE.ExtrudeGeometry(shape,{depth:.18,bevelEnabled:true,bevelSegments:3,steps:1,bevelSize:.045,bevelThickness:.06,curveSegments:16});
  geometry.center();
  const material=new THREE.MeshStandardMaterial({color:'#ff2768',metalness:.25,roughness:.24,emissive:'#8f0735',emissiveIntensity:.22});
  const group=new THREE.Group();group.add(new THREE.Mesh(geometry,material));group.rotation.y=-.25;
  return group;
}
