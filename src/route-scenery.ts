import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {laneCount,LANE_WIDTH} from './rules.ts';

export type OutdoorRoute='outdoor'|'suburban'|'racing';
type Vector=[number,number,number];
export const ROAD_THEMES={
  outdoor:{asphalt:'#243545',edge:'#45cae2',ground:'#b4c3bf',fog:'#bdd7e7'},
  suburban:{asphalt:'#414b46',edge:'#f6e7b0',ground:'#72945b',fog:'#c1dacc'},
  racing:{asphalt:'#202831',edge:'#faf4dc',ground:'#547456',fog:'#bdd0e1'}
} as const;

/** Deterministic, seamless asphalt. No image downloads or per-frame texture work. */
export function roadTexture(route:OutdoorRoute){
  const size=128,data=new Uint8Array(size*size*4);
  const base=new THREE.Color(ROAD_THEMES[route].asphalt);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const noise=(((x*137+y*367+(x*y*13))%31)-15)/950;
    const tyre=route==='racing'&&([20,44,84,108].some(t=>Math.abs(x-t)<3))?-.012:0;
    const i=(y*size+x)*4;
    for(const [channel,value] of [base.r,base.g,base.b].entries())data[i+channel]=Math.round(THREE.MathUtils.clamp(value+noise+tyre,0,1)*255);
    data[i+3]=255;
  }
  const texture=new THREE.DataTexture(data,size,size,THREE.RGBAFormat);
  texture.wrapS=texture.wrapT=THREE.RepeatWrapping;texture.repeat.set(3,5);
  texture.magFilter=THREE.LinearFilter;texture.minFilter=THREE.LinearMipmapLinearFilter;texture.generateMipmaps=true;texture.needsUpdate=true;
  return texture;
}

class Pieces{
  private pieces=new Map<THREE.Material,THREE.BufferGeometry[]>();
  box=new THREE.BoxGeometry(1,1,1);
  cylinder=new THREE.CylinderGeometry(1,1,1,8);
  sphere=new THREE.IcosahedronGeometry(1,0);
  add(geometry:THREE.BufferGeometry,material:THREE.Material,p:Vector,s:Vector,r:Vector=[0,0,0]){
    const matrix=new THREE.Matrix4().compose(new THREE.Vector3(...p),new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)),new THREE.Vector3(...s));
    const copy=geometry.clone().applyMatrix4(matrix),list=this.pieces.get(material)||[];list.push(copy);this.pieces.set(material,list);
  }
  bake(parent:THREE.Group,count:number,period:number,name:string){
    const result:THREE.InstancedMesh[]=[];
    for(const [material,parts] of this.pieces){
      const geometry=mergeGeometries(parts);parts.forEach(p=>p.dispose());if(!geometry)continue;
      const mesh=new THREE.InstancedMesh(geometry,material,count);mesh.name=name;mesh.userData.period=period;
      mesh.frustumCulled=false;mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);parent.add(mesh);result.push(mesh);
    }
    this.pieces.clear();this.box.dispose();this.cylinder.dispose();this.sphere.dispose();return result;
  }
}

/** Route-only road, roadside landmarks and peripheral motion. Never modifies HQ. */
export class RouteScenery{
  group=new THREE.Group();
  private chunks:THREE.InstancedMesh[]=[];
  private transform=new THREE.Object3D();
  private streaks:THREE.InstancedMesh;
  private streakMaterial:THREE.MeshBasicMaterial;
  private beaconMaterial:THREE.MeshBasicMaterial;
  readonly route:OutdoorRoute;
  constructor(route:OutdoorRoute,decorate:(material:THREE.Material)=>void=()=>{}){
    this.route=route;
    this.group.name=`${route}-road-and-scenery`;
    const cache=new Map<string,THREE.Material>();
    const mat=(color:string,glow=false)=>{
      const key=color+glow;let material=cache.get(key);
      if(!material){material=glow?new THREE.MeshBasicMaterial({color}):new THREE.MeshLambertMaterial({color});decorate(material);cache.set(key,material);}return material;
    };
    const theme=ROAD_THEMES[route],road=new Pieces(),landmarks=new Pieces();
    const add=(color:string,p:Vector,s:Vector)=>road.add(road.box,mat(color),p,s);
    const asphalt=new THREE.MeshLambertMaterial({map:roadTexture(route)});decorate(asphalt);
    const surface=new THREE.PlaneGeometry(route==='racing'?9.2:5.6,8);surface.rotateX(-Math.PI/2);
    road.add(surface,asphalt,[0,.009,0],[1,1,1]);surface.dispose();
    add(theme.ground,[0,-.12,0],[48,.2,8]);
    for(const side of [-1,1]){
      const edge=route==='racing'?4.45:2.65;
      add(theme.edge,[side*edge,.024,0],[.065,.012,8]);
      if(route==='outdoor'){
        add('#8c9da3',[side*3.5,.04,0],[1.4,.12,8]);
        add('#d4dcda',[side*2.9,.075,0],[.18,.19,8]);
        for(const z of [-3,-1,1,3])add('#647782',[side*3.55,.105,z],[1.25,.012,.035]);
        add('#172a35',[side*2.87,.18,-2],[.2,.04,.65]);
      }else if(route==='suburban'){
        add('#cdc7ae',[side*3.1,.04,0],[.5,.1,8]);
        add('#496d41',[side*3.8,.025,0],[.7,.08,8]);
        for(const z of [-2,2])add('#a9b68b',[side*3.7,.075,z],[.15,.08,.15]);
      }else{
        add('#317b91',[side*5.45,-.005,0],[1.1,.04,8]);
        add('#e8f0ed',[side*4.95,.022,0],[.08,.02,8]);
        for(let i=0;i<8;i++)add(i%2?'#f5ede0':'#e64336',[side*4.7,.027,i-3.5],[.42,.07,1]);
      }
      for(const z of [-2,2])road.add(road.box,mat(theme.edge,true),[side*(edge-.03),.035,z],[.09,.018,.18]);
    }
    const dividers=Array.from({length:laneCount(route)-1},(_,i)=>(i+1-laneCount(route)/2)*LANE_WIDTH);
    for(const x of dividers)for(const z of [-2,2])add(route==='racing'?'#d7dfdb':'#cad3cf',[x,.026,z],[.05,.012,1.65]);

    const box=(color:string,p:Vector,s:Vector,r:Vector=[0,0,0])=>landmarks.add(landmarks.box,mat(color),p,s,r);
    const light=(color:string,p:Vector,s:Vector)=>landmarks.add(landmarks.box,mat(color,true),p,s);
    for(const side of [-1,1]){
      for(const z of [0,-16,-32,-48]){
        const x=side*(route==='racing'?6:3.75),height=route==='racing'?5.5:3.7;
        box('#344751',[x,height/2,z],[.09,height,.09]);
        box('#344751',[x-side*.3,height,z],[.7,.08,.12]);
        light(route==='suburban'?'#ffe7a2':'#e3f5ff',[x-side*.55,height-.05,z],[.28,.045,.3]);
        if(route==='outdoor'){
          box('#324f53',[side*3.6,.3,z-6],[.7,.6,1.7]);
          for(const dz of [-.5,0,.5])landmarks.add(landmarks.sphere,mat('#4b8765'),[side*3.6,.78,z-6+dz],[.4,.42,.43]);
          box('#976c47',[side*3.65,.5,z-11],[.72,.09,1.25]);
          for(const dz of [-.45,.45])box('#344751',[side*3.65,.25,z-11+dz],[.08,.5,.08]);
        }else if(route==='suburban'){
          box('#e9cfab',[side*3.7,.4,z-5],[.11,.8,.11]);
          box(side<0?'#ba5144':'#427e9b',[side*3.7,.88,z-5],[.4,.28,.38]);
          box('#efe5cc',[side*3.7,.88,z-4.8],[.26,.15,.03]);
          for(let i=0;i<5;i++){
            const px=side*(3.65+(i%2)*.28),pz=z-10-i*.28;
            landmarks.add(landmarks.cylinder,mat('#427343'),[px,.22,pz],[.025,.4,.025]);
            landmarks.add(landmarks.sphere,mat(i%2?'#f6d27a':'#e7a1b9'),[px,.43,pz],[.11,.1,.11]);
          }
          box('#608348',[side*4,.27,z-13],[.6,.55,2]);
        }else{
          // Trackside chevrons face the runner. They sit beyond the runoff lane.
          box('#142c3b',[side*5.8,1.05,z-7],[.12,1.25,2]);
          for(const dz of [-.5,.3])for(const arm of [-1,1])box('#f1b954',[side*5.71,1.05+arm*.16,z-7+dz],[.04,.08,.5],[arm*Math.PI/4,0,0]);
          box('#e8e4d8',[side*5.7,.2,z-12],[.5,.4,2.4]);
          box('#d84735',[side*5.7,.22,z-11.5],[.51,.42,.8]);
        }
      }
      if(route==='racing'){
        // Crowd blocks use four shared materials; no extra animated characters.
        const colors=['#e8b756','#d55746','#568ab2','#d9e5dc'];
        for(let row=0;row<3;row++)for(let seat=0;seat<14;seat++){
          const x=side*(9+row*.48),y=1.1+row*.5,z=-5-seat*.55;
          landmarks.add(landmarks.cylinder,mat(colors[(row+seat)%4]),[x,y,z],[.16,.35,.16]);
          landmarks.add(landmarks.sphere,mat('#c89c78'),[x,y+.28,z],[.13,.13,.13]);
        }
        // Large illuminated team panels and timing boards, outside the track.
        box('#1a3041',[side*6.4,2.5,-27],[.25,1.6,4.6]);
        for(let row=0;row<3;row++)light(row===0?'#ffbc57':'#68c8d7',[side*6.25,2.95-row*.43,-27],[.025,.15,3-row*.55]);
        for(let i=0;i<6;i++)box(i%2?'#18232c':'#f0ead7',[side*6.4,3.4,-29+i*.8],[.28,.2,.8]);
        for(const z of [-38,-43,-48])box('#e9e7db',[side*2.7,.028,z],[.05,.014,2]);
      }
    }
    if(route==='racing'){
      // A painted start/finish stripe once per 64m, never a raised obstacle.
      for(let i=0;i<15;i++)for(let row=0;row<2;row++)box((i+row)%2?'#18232c':'#f5eee0',[-4.2+i*.6,.027,-55+row*.45],[.6,.012,.45]);
    }
    this.chunks.push(...road.bake(this.group,15,8,'road-strip'),...landmarks.bake(this.group,3,64,'roadside-landmarks'));
    this.beaconMaterial=new THREE.MeshBasicMaterial({color:theme.edge});decorate(this.beaconMaterial);
    const beacons=new Pieces();
    for(const side of [-1,1])for(const z of [-8,-40])beacons.add(beacons.box,this.beaconMaterial,[side*(route==='racing'?5.6:3.3),.35,z],[.08,.6,.12]);
    this.chunks.push(...beacons.bake(this.group,3,64,'roadside-beacons'));
    this.streakMaterial=new THREE.MeshBasicMaterial({color:theme.edge,transparent:true,opacity:0,depthWrite:false});decorate(this.streakMaterial);
    this.streaks=new THREE.InstancedMesh(new THREE.BoxGeometry(.025,.025,1),this.streakMaterial,20);
    this.streaks.name='peripheral-speed-streaks';this.streaks.frustumCulled=false;this.streaks.instanceMatrix.setUsage(THREE.DynamicDrawUsage);this.group.add(this.streaks);
    this.update(0,0,1,false,false);
  }
  update(distance:number,clock:number,pace:number,active:boolean,reducedMotion:boolean){
    for(const mesh of this.chunks){
      const period=mesh.userData.period as number,offset=((distance%period)+period)%period;
      for(let i=0;i<mesh.count;i++){
        this.transform.position.set(0,0,8-i*period+offset);this.transform.rotation.set(0,0,0);this.transform.scale.setScalar(1);this.transform.updateMatrix();mesh.setMatrixAt(i,this.transform.matrix);
      }
      mesh.instanceMatrix.needsUpdate=true;
    }
    this.streaks.visible=active&&!reducedMotion;
    this.streakMaterial.opacity=Math.min(.38,.1+(pace-1)*.12);
    this.beaconMaterial.color.set(ROAD_THEMES[this.route].edge).multiplyScalar(reducedMotion?1:.85+Math.sin(clock*2)*.15);
    if(this.streaks.visible)for(let i=0;i<20;i++){
      const side=i%2?1:-1,z=8-((i*7.3+distance*1.15)%100);
      this.transform.position.set(side*(this.route==='racing'?5.15:3.15),.14+(i%3)*.11,z);
      this.transform.rotation.set(0,0,0);this.transform.scale.set(1,1,1.8+pace*.7);this.transform.updateMatrix();this.streaks.setMatrixAt(i,this.transform.matrix);
    }
    this.streaks.instanceMatrix.needsUpdate=true;
  }
}
