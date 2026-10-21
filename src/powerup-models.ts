import * as THREE from 'three';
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
