import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {POWERUPS,type PowerupKind,type RunState} from './rules.ts';
const COLORS={heart:'#ff5384',shield:'#baff46',magnet:'#56e7ff',double:'#ffce52'};
const MODELS={heart:'/models/powerup/super_mushroom_-_super_mario.glb',shield:'/models/powerup/power_star.glb',magnet:'/models/powerup/mystery-block-mobile.glb',double:'/models/powerup/mystery-block-mobile.glb'};
function label(text:string,color:string){
  const canvas=document.createElement('canvas');canvas.width=256;canvas.height=64;
  const c=canvas.getContext('2d')!;c.fillStyle='#101927';c.fillRect(0,0,256,64);c.strokeStyle=color;c.lineWidth=5;c.strokeRect(3,3,250,58);c.fillStyle=color;c.font='bold 26px system-ui';c.textAlign='center';c.textBaseline='middle';c.fillText(text,128,32);
  const sprite=new THREE.Sprite(new THREE.SpriteMaterial({map:new THREE.CanvasTexture(canvas),depthWrite:false}));sprite.scale.set(1.45,.36,1);sprite.position.y=1;return sprite;
}
/** Small pooled effects, independent of the scenery and character rigs. */
export class PowerupScene{
  group=new THREE.Group();private templates=new Map<PowerupKind,THREE.Group>();private items=new Map<number,THREE.Group>();private shots:THREE.Mesh[]=[];
  private bubble:THREE.Mesh;private ghost=false;
  constructor(){
    this.bubble=new THREE.Mesh(new THREE.SphereGeometry(1,16,12),new THREE.ShaderMaterial({uniforms:{color:{value:new THREE.Color('#64e7ff')}},vertexShader:'varying vec3 n;varying vec3 v;void main(){vec4 p=modelViewMatrix*vec4(position,1.);n=normalize(normalMatrix*normal);v=-p.xyz;gl_Position=projectionMatrix*p;}',fragmentShader:'uniform vec3 color;varying vec3 n;varying vec3 v;void main(){float edge=pow(1.-abs(dot(normalize(n),normalize(v))),2.);gl_FragColor=vec4(color,.025+edge*.55);}',transparent:true,depthWrite:false}));this.bubble.scale.set(.62,1.1,.62);this.group.add(this.bubble);
    const loader=new GLTFLoader(),loads=new Map<string,Promise<THREE.Group>>();
    for(const kind of Object.keys(POWERUPS) as PowerupKind[]){
      const group=new THREE.Group();const fallback=new THREE.Mesh(new THREE.OctahedronGeometry(.4),new THREE.MeshStandardMaterial({color:COLORS[kind],emissive:COLORS[kind],emissiveIntensity:.35}));group.add(fallback,label(POWERUPS[kind].name,COLORS[kind]));this.templates.set(kind,group);
      const url=MODELS[kind];if(!loads.has(url))loads.set(url,loader.loadAsync(url).then(g=>g.scene));
      void loads.get(url)!.then(source=>{
        const model=new THREE.Group(),content=source.clone(true);if(kind==='shield')content.rotation.x+=Math.PI/2;model.add(content);
        const box=new THREE.Box3().setFromObject(model),size=box.getSize(new THREE.Vector3()),center=box.getCenter(new THREE.Vector3());
        model.traverse(node=>{if(node instanceof THREE.Mesh){node.material=Array.isArray(node.material)?node.material.map(m=>m.clone()):node.material.clone();for(const material of Array.isArray(node.material)?node.material:[node.material])if('color' in material&&(kind==='magnet'||kind==='double'))(material as THREE.MeshStandardMaterial).color.lerp(new THREE.Color(COLORS[kind]),.7);}});
        const scale=.78/Math.max(size.x,size.y,size.z,.001);model.scale.setScalar(scale);model.position.copy(center.multiplyScalar(-scale));
        // Keep existing clones useful if a download finishes during a run.
        for(const target of [group,...[...this.items.values()].filter(g=>g.userData.kind===kind)]){
          target.remove(target.children[0]);target.add(model.clone(true));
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
      object.position.set((item.lane-1)*1.6,.85+Math.sin(clock*3)*.1,-(item.z-6)*.6);
      const model=object.children.find(c=>!(c instanceof THREE.Sprite));if(model)model.rotation.y=clock*1.6;
    }
    for(const [id,item] of this.items)if(!visible.has(id)){this.group.remove(item);this.items.delete(id);}
    this.bubble.visible=state.ghost>0||state.shield>0||state.armour||state.effectFlash>0;
    this.bubble.position.set((state.visualLane-1)*1.6,1,0);
    (this.bubble.material as THREE.ShaderMaterial).uniforms.color.value.set(state.ghost>0?'#bd8aff':state.armour?'#79bdff':'#bcff54');
    for(let i=0;i<this.shots.length;i++){const shot=state.shots[i],mesh=this.shots[i];mesh.visible=!!shot;if(shot){mesh.position.set((shot.lane-1)*1.6,1,-(shot.z-6)*.6);mesh.rotation.z=clock*30;}}
    const ghost=active&&state.ghost>0;
    if(ghost!==this.ghost){this.ghost=ghost;runner.traverse(object=>{
      if(!(object instanceof THREE.Mesh))return;
      for(const mat of Array.isArray(object.material)?object.material:[object.material]){
        if(ghost){mat.userData.beforeGhost={opacity:mat.opacity,transparent:mat.transparent};mat.transparent=true;mat.opacity=.32;}
        else if(mat.userData.beforeGhost){Object.assign(mat,mat.userData.beforeGhost);delete mat.userData.beforeGhost;}
        mat.needsUpdate=true;
      }
    });}
  }
}

