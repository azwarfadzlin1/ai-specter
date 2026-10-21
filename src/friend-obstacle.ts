import * as THREE from 'three';
import {SLIDE_CLEARANCE,OBSTACLE_HEIGHTS,OBSTACLE_WIDTHS,laneX,type RunMap,type ObstacleKind,type Entity} from './rules.ts';
/** A cosmetic skin: only existing jumpable blockers, with exactly the same bounds/rules. */
export function friendSlot(entity:Pick<Entity,'id'|'kind'>){return entity.kind!=='coin'&&!(entity.kind in SLIDE_CLEARANCE)&&Math.abs(entity.id)%4===0;}
export function createFriendObstacle(texture:THREE.Texture,width=1.1,height=1.05){
 const group=new THREE.Group();group.name='friend-photo-obstacle';
 // Every face uses the uploaded square photo. Keep the original blocker's
 // width/height so visible edges still match jump and lane collision rules.
 const face=new THREE.Mesh(new THREE.BoxGeometry(width,height,height),new THREE.MeshStandardMaterial({map:texture,roughness:.8,toneMapped:false}));
 face.name='friend-face';face.position.y=height/2;group.add(face);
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
 render(entities:Pick<Entity,'id'|'kind'|'lane'|'z'>[],route:RunMap='office'){
  const visible=new Set<number>();
  for(const entity of entities){
   if(!this.replaces(entity))continue;visible.add(entity.id);let object=this.objects.get(entity.id);
   if(object&&object.userData.kind!==entity.kind){this.group.remove(object);this.objects.delete(entity.id);object=undefined;}
   if(!object){let template=this.templates.get(entity.kind);if(!template){const kind=entity.kind as Exclude<ObstacleKind,'coin'>;template=createFriendObstacle(this.texture!,OBSTACLE_WIDTHS[kind],OBSTACLE_HEIGHTS[kind]);this.templates.set(kind,template);}object=template.clone(true);object.userData.kind=entity.kind;this.objects.set(entity.id,object);this.group.add(object);}
   object.position.set(laneX(route,entity.lane),0,-(entity.z-6)*.6);
  }
  for(const [id,object]of this.objects)if(!visible.has(id)){this.group.remove(object);this.objects.delete(id);}
 }
}
