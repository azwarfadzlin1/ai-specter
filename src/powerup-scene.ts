import {createCoinMagnet,createShieldPickup,createPickupHalo} from './powerup-models.ts';
import {createHeartModel} from './heart-model.ts';
import {RunnerAura} from './runner-aura.ts';
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {POWERUPS,laneX,type PowerupKind,type RunState} from './rules.ts';
const COLORS={heart:'#ff79a8',shield:'#54dbff',magnet:'#56e7ff',double:'#ffce52'};
const MODELS={double:'/models/powerup/mystery-block-mobile.glb'};
function label(text:string,color:string){
  const canvas=document.createElement('canvas');canvas.width=256;canvas.height=64;
  const c=canvas.getContext('2d')!;c.fillStyle='#101927';c.fillRect(0,0,256,64);c.strokeStyle=color;c.lineWidth=5;c.strokeRect(3,3,250,58);c.fillStyle=color;c.font='bold 23px system-ui';c.textAlign='center';c.textBaseline='middle';c.fillText('COLLECT '+text,128,32,238);
  const sprite=new THREE.Sprite(new THREE.SpriteMaterial({map:new THREE.CanvasTexture(canvas),depthWrite:false}));sprite.scale.set(1.45,.36,1);sprite.position.y=1;return sprite;
}
/** Small pooled effects, independent of the scenery and character rigs. */
export class PowerupScene{
  group=new THREE.Group();private templates=new Map<PowerupKind,THREE.Group>();private items=new Map<number,THREE.Group>();private shots:THREE.Mesh[]=[];
  private aura=new RunnerAura();private ghost=false;
  private reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
  constructor(){
    this.group.add(this.aura.group);
    const loader=new GLTFLoader(),loads=new Map<string,Promise<THREE.Group>>();
    for(const kind of Object.keys(POWERUPS) as PowerupKind[]){
      const group=new THREE.Group(),body=new THREE.Group();body.name='pickup-body';
      const fallback=new THREE.Mesh(new THREE.BoxGeometry(.55,.55,.55),new THREE.MeshStandardMaterial({color:COLORS[kind],emissive:COLORS[kind],emissiveIntensity:.35}));
      const content=kind==='shield'?createShieldPickup():kind==='heart'?createHeartModel():kind==='magnet'?createCoinMagnet():fallback;
      if(kind==='heart')content.scale.setScalar(.75);
      body.add(content);group.add(body,createPickupHalo(COLORS[kind]),label(kind==='heart'?'+1 HEART':POWERUPS[kind].name,COLORS[kind]));this.templates.set(kind,group);
      if(kind!=='double')continue;
      const url=MODELS[kind];if(!loads.has(url))loads.set(url,loader.loadAsync(url).then(g=>g.scene));
      void loads.get(url)!.then(source=>{
        const model=new THREE.Group(),content=source.clone(true);model.add(content);
        const box=new THREE.Box3().setFromObject(model),size=box.getSize(new THREE.Vector3()),center=box.getCenter(new THREE.Vector3());
        model.traverse(node=>{if(node instanceof THREE.Mesh){node.material=Array.isArray(node.material)?node.material.map(m=>m.clone()):node.material.clone();for(const material of Array.isArray(node.material)?node.material:[node.material])if('color' in material&&kind==='double')(material as THREE.MeshStandardMaterial).color.lerp(new THREE.Color(COLORS[kind]),.7);}});
        const scale=.78/Math.max(size.x,size.y,size.z,.001);model.scale.setScalar(scale);model.position.copy(center.multiplyScalar(-scale));
        // Keep existing clones useful if a download finishes during a run.
        for(const target of [group,...[...this.items.values()].filter(g=>g.userData.kind===kind)]){
          const body=target.getObjectByName('pickup-body')!;body.clear();body.add(model.clone(true));
        }
      }).catch(()=>{/* The coloured fallback stays playable on a slow connection. */});
    }
    for(let i=0;i<8;i++){
      const shape=new THREE.Shape();for(let n=0;n<8;n++){const a=n*Math.PI/4,r=n%2?.09:.32;const x=Math.cos(a)*r,y=Math.sin(a)*r;n?shape.lineTo(x,y):shape.moveTo(x,y);}shape.closePath();
      const mesh=new THREE.Mesh(new THREE.ExtrudeGeometry(shape,{depth:.04,bevelEnabled:false}),new THREE.MeshBasicMaterial({color:'#e4cdff',side:THREE.DoubleSide}));mesh.visible=false;this.shots.push(mesh);this.group.add(mesh);
    }
  }
  render(state:RunState,clock:number,active:boolean,runner:THREE.Group){
    this.group.visible=active;
    const visible=new Set<number>();
    if(active)for(const item of state.pickups){
      visible.add(item.id);let object=this.items.get(item.id);
      if(object&&object.userData.kind!==item.kind){this.group.remove(object);this.items.delete(item.id);object=undefined;}
      if(!object){object=this.templates.get(item.kind)!.clone(true);object.userData.kind=item.kind;this.items.set(item.id,object);this.group.add(object);}
      object.position.set(laneX(state.route,item.lane),.85+(this.reducedMotion.matches?0:Math.sin(clock*3)*.08),-(item.z-6)*.6);
      const model=object.getObjectByName('pickup-body');if(model)model.rotation.y=this.reducedMotion.matches?0:item.kind==='double'?clock*1.2:Math.sin(clock*1.8)*.25;
    }
    for(const [id,item] of this.items)if(!visible.has(id)){this.group.remove(item);this.items.delete(id);}
    this.aura.render(state,clock,runner);
    for(let i=0;i<this.shots.length;i++){const shot=state.shots[i],mesh=this.shots[i];mesh.visible=!!shot;if(shot){mesh.position.set(laneX(state.route,shot.lane),shot.height??1,-(shot.z-6)*.6);mesh.rotation.z=clock*30;}}
    const ghost=active&&state.ghost>0;
    if(ghost!==this.ghost){this.ghost=ghost;runner.traverse(object=>{
      if(!(object instanceof THREE.Mesh))return;
      for(const mat of Array.isArray(object.material)?object.material:[object.material]){
        if(ghost){mat.userData.beforeGhost={opacity:mat.opacity,transparent:mat.transparent};mat.transparent=true;mat.opacity=.42;}
        else if(mat.userData.beforeGhost){Object.assign(mat,mat.userData.beforeGhost);delete mat.userData.beforeGhost;}
        mat.needsUpdate=true;
      }
    });}
  }
}

