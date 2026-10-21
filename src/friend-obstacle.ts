import * as THREE from 'three';
import {SLIDE_CLEARANCE,OBSTACLE_HEIGHTS,OBSTACLE_WIDTHS,type ObstacleKind,type Entity} from './rules.ts';
/** A cosmetic skin: only existing jumpable blockers, with exactly the same bounds/rules. */
export function friendSlot(entity:Pick<Entity,'id'|'kind'>){return entity.kind!=='coin'&&!(entity.kind in SLIDE_CLEARANCE)&&Math.abs(entity.id)%4===0;}
export function createFriendObstacle(texture:THREE.Texture,width=1.1,height=1.05){
 const group=new THREE.Group();group.name='friend-photo-obstacle';
 const suit=new THREE.MeshStandardMaterial({color:'#9575e9',roughness:.5});
 const trim=new THREE.MeshStandardMaterial({color:'#c4ff59',roughness:.4});
 const skin=new THREE.MeshStandardMaterial({color:'#e9c8a9',roughness:.8});
 const part=(geometry:THREE.BufferGeometry,material:THREE.Material,x:number,y:number,z:number)=>{const mesh=new THREE.Mesh(geometry,material);mesh.position.set(x,y,z);group.add(mesh);return mesh;};
 part(new THREE.BoxGeometry(.65,.36,.32),suit,0,.27,0);
 for(const side of [-1,1]){part(new THREE.BoxGeometry(.22,.16,.38),trim,side*.2,.08,.025);const arm=part(new THREE.CapsuleGeometry(.075,.18,3,6),suit,side*.43,.34,0);arm.rotation.z=side*.5;}
 part(new THREE.SphereGeometry(.31,16,12),skin,0,.72,0);
 const face=part(new THREE.CircleGeometry(.265,32),new THREE.MeshBasicMaterial({map:texture,side:THREE.DoubleSide,toneMapped:false}),0,.73,.322);
 face.name='friend-face';
 // Grounded and fitted inside the blocker collision dimensions, including arms.
 const box=new THREE.Box3().setFromObject(group),size=box.getSize(new THREE.Vector3());group.scale.set(width/size.x,height/size.y,.9/size.z);group.position.y=-box.min.y*group.scale.y;
 return group;
}
export class FriendObstacles{
 readonly group=new THREE.Group();private texture:THREE.Texture|null=null;private templates=new Map<ObstacleKind,THREE.Group>();private objects=new Map<number,THREE.Group>();
 setPhoto(image:HTMLImageElement|null){
  this.group.clear();this.objects.clear();
  const geometries=new Set<THREE.BufferGeometry>(),materials=new Set<THREE.Material>();
  for(const model of this.templates.values())model.traverse(node=>{if(node instanceof THREE.Mesh){geometries.add(node.geometry);for(const m of Array.isArray(node.material)?node.material:[node.material])materials.add(m);}});
  geometries.forEach(g=>g.dispose());materials.forEach(m=>m.dispose());this.templates.clear();this.texture?.dispose();this.texture=null;
  if(image){this.texture=new THREE.Texture(image);this.texture.colorSpace=THREE.SRGBColorSpace;this.texture.needsUpdate=true;}
 }
 replaces(entity:Pick<Entity,'id'|'kind'>){return !!this.texture&&friendSlot(entity);}
 render(entities:Pick<Entity,'id'|'kind'|'lane'|'z'>[]){
  const visible=new Set<number>();
  for(const entity of entities){
   if(!this.replaces(entity))continue;visible.add(entity.id);let object=this.objects.get(entity.id);
   if(object&&object.userData.kind!==entity.kind){this.group.remove(object);this.objects.delete(entity.id);object=undefined;}
   if(!object){let template=this.templates.get(entity.kind);if(!template){const kind=entity.kind as Exclude<ObstacleKind,'coin'>;template=createFriendObstacle(this.texture!,OBSTACLE_WIDTHS[kind],OBSTACLE_HEIGHTS[kind]);this.templates.set(kind,template);}object=template.clone(true);object.userData.kind=entity.kind;this.objects.set(entity.id,object);this.group.add(object);}
   object.position.set((entity.lane-1)*1.6,0,-(entity.z-6)*.6);
  }
  for(const [id,object]of this.objects)if(!visible.has(id)){this.group.remove(object);this.objects.delete(id);}
 }
}
