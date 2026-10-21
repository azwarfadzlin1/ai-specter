import * as THREE from 'three';
/** Rounded defensive badge, visually distinct from the spiked mine obstacle. */
export function createShieldPickup(){
 const group=new THREE.Group();group.name='collectible-shield';group.userData.powerup='shield';
 const shape=new THREE.Shape();shape.moveTo(0,.48);shape.lineTo(.35,.32);shape.lineTo(.31,-.12);shape.quadraticCurveTo(.23,-.4,0,-.52);shape.quadraticCurveTo(-.23,-.4,-.31,-.12);shape.lineTo(-.35,.32);shape.closePath();
 const geometry=new THREE.ExtrudeGeometry(shape,{depth:.08,bevelEnabled:true,bevelSize:.035,bevelThickness:.025,bevelSegments:2,steps:1,curveSegments:10});
 const face=new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({color:'#36c8ef',emissive:'#087bba',emissiveIntensity:.5,metalness:.25,roughness:.35}));group.add(face);
 const white=new THREE.MeshBasicMaterial({color:'#f1ffff'});
 for(const [x,y,length,angle]of [[-.09,-.02,.2,.75],[.08,.04,.36,-.65]]){
  const tick=new THREE.Mesh(new THREE.BoxGeometry(.065,length,.025),white);tick.position.set(x,y,.13);tick.rotation.z=angle;group.add(tick);
 }
 return group;
}

export function createPickupHalo(color:string){
 const halo=new THREE.Group();halo.name='collectible-halo';
 const material=new THREE.MeshBasicMaterial({color,transparent:true,opacity:.72,depthWrite:false,side:THREE.DoubleSide});
 const ring=new THREE.Mesh(new THREE.TorusGeometry(.57,.025,6,40),material);ring.rotation.x=Math.PI/2;ring.position.y=-.65;halo.add(ring);
 const disc=new THREE.Mesh(new THREE.RingGeometry(.24,.52,32),new THREE.MeshBasicMaterial({color,transparent:true,opacity:.12,depthWrite:false,side:THREE.DoubleSide}));disc.rotation.x=-Math.PI/2;disc.position.y=-.66;halo.add(disc);
 return halo;
}
/** A recognisable horseshoe magnet that needs no model download. */
export function createCoinMagnet(){
 const group=new THREE.Group();group.name='coin-magnet';
 const red=new THREE.MeshStandardMaterial({color:'#ff4266',metalness:.55,roughness:.25,emissive:'#9b1235',emissiveIntensity:.25});
 const silver=new THREE.MeshStandardMaterial({color:'#edfaff',metalness:.7,roughness:.2,emissive:'#49dfff',emissiveIntensity:.35});
 const arc=new THREE.Mesh(new THREE.TorusGeometry(.3,.105,10,32,Math.PI),red);arc.rotation.z=Math.PI;group.add(arc);
 for(const side of [-1,1]){
  const leg=new THREE.Mesh(new THREE.CylinderGeometry(.105,.105,.28,10),red);leg.position.set(side*.3,.14,0);group.add(leg);
  const tip=new THREE.Mesh(new THREE.CylinderGeometry(.11,.11,.14,10),silver);tip.position.set(side*.3,.35,0);group.add(tip);
 }
 const ring=new THREE.Mesh(new THREE.TorusGeometry(.55,.018,6,40),new THREE.MeshBasicMaterial({color:'#56e7ff',transparent:true,opacity:.8}));ring.rotation.x=Math.PI/2;ring.position.y=-.5;group.add(ring);
 group.userData.powerup='magnet';return group;
}
