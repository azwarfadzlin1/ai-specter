import {createCoinMagnet} from './powerup-models.ts';
import * as THREE from 'three';
import {jumpHeight,type RunState} from './rules.ts';

/** Match the rig's jump lift and slide posture, rather than the road surface. */
export function auraPose(state:Pick<RunState,'jump'|'slide'|'lane'|'visualLane'>){
  return {height:jumpHeight(state.jump)*1.55+(state.slide>0?.58:1.02),scaleY:state.slide>0?.57:1,tilt:-(state.lane-state.visualLane)*.35};
}
export class RunnerAura{
  readonly group=new THREE.Group();
  private shell:THREE.Mesh<THREE.SphereGeometry,THREE.ShaderMaterial>;
  private armour:THREE.Mesh<THREE.IcosahedronGeometry,THREE.MeshBasicMaterial>;
  private rings:THREE.Mesh<THREE.TorusGeometry,THREE.MeshBasicMaterial>[]=[];
  private sparks:THREE.InstancedMesh<THREE.SphereGeometry,THREE.MeshBasicMaterial>;
  readonly magnetEffect=new THREE.Group();
  private magnetWaves:THREE.Mesh<THREE.TorusGeometry,THREE.MeshBasicMaterial>[]=[];
  private magnetBadge=createCoinMagnet();
  private transform=new THREE.Object3D();
  constructor(){
    this.magnetEffect.name='active-coin-magnet';this.group.add(this.magnetEffect);
    this.magnetBadge.scale.setScalar(.65);this.magnetBadge.position.set(.85,.35,0);this.magnetEffect.add(this.magnetBadge);
    for(let i=0;i<3;i++){
      const wave=new THREE.Mesh(new THREE.TorusGeometry(1,.025,6,48),new THREE.MeshBasicMaterial({color:'#39ddff',transparent:true,opacity:.7,depthWrite:false,blending:THREE.AdditiveBlending}));
      wave.rotation.x=Math.PI/2;this.magnetWaves.push(wave);this.magnetEffect.add(wave);
    }
    this.shell=new THREE.Mesh(new THREE.SphereGeometry(1,20,14),new THREE.ShaderMaterial({
      uniforms:{color:{value:new THREE.Color()},time:{value:0},strength:{value:1}},
      vertexShader:'varying vec3 n;varying vec3 v;varying vec3 local;void main(){local=position;vec4 p=modelViewMatrix*vec4(position,1.);n=normalize(normalMatrix*normal);v=-p.xyz;gl_Position=projectionMatrix*p;}',
      fragmentShader:'uniform vec3 color;uniform float time;uniform float strength;varying vec3 n;varying vec3 v;varying vec3 local;void main(){float edge=pow(1.-abs(dot(normalize(n),normalize(v))),2.5);float scan=pow(.5+.5*sin(local.y*18.-time*4.),12.);gl_FragColor=vec4(color,(.012+edge*.48+scan*edge*.25)*strength);}',
      transparent:true,depthWrite:false,blending:THREE.AdditiveBlending
    }));this.shell.scale.set(.67,1.08,.67);this.group.add(this.shell);
    this.armour=new THREE.Mesh(new THREE.IcosahedronGeometry(1,1),new THREE.MeshBasicMaterial({color:'#65baff',wireframe:true,transparent:true,opacity:.16,depthWrite:false,blending:THREE.AdditiveBlending}));this.armour.scale.set(.69,1.1,.69);this.group.add(this.armour);
    const ringGeometry=new THREE.TorusGeometry(.64,.014,6,48);
    for(let i=0;i<2;i++){
      const ring=new THREE.Mesh(ringGeometry,new THREE.MeshBasicMaterial({color:'#96baff',transparent:true,opacity:.4,depthWrite:false,blending:THREE.AdditiveBlending}));this.rings.push(ring);this.group.add(ring);
    }
    this.sparks=new THREE.InstancedMesh(new THREE.SphereGeometry(.023,4,3),new THREE.MeshBasicMaterial({color:'#b4ecff',transparent:true,opacity:.75,depthWrite:false,blending:THREE.AdditiveBlending}),20);this.sparks.frustumCulled=false;this.group.add(this.sparks);
  }
  render(state:RunState,clock:number,runner:THREE.Group){
    const ninja=state.character==='ninja'&&(state.throwsLeft>0||state.shots.length>0);
    const ghost=state.ghost>0,armour=state.armour;
    const magnet=state.magnet>0,protection=ghost||armour||ninja||state.shield>0||state.effectFlash>0;
    this.group.visible=protection||magnet;this.shell.visible=protection;
    this.magnetEffect.visible=magnet;
    if(magnet){
      this.magnetBadge.rotation.y=-runner.rotation.y;this.magnetBadge.position.y=.35+Math.sin(clock*4)*.09;
      for(let i=0;i<this.magnetWaves.length;i++){
        const wave=this.magnetWaves[i],phase=(clock*1.2+i/3)%1;
        wave.scale.setScalar(1.55-phase*.9);wave.position.y=-.55+i*.22;
        wave.material.opacity=Math.sin(phase*Math.PI)*.8*(state.magnet<2?.55+.45*Math.sin(clock*12):1);
      }
    }
    const pose=auraPose(state);this.group.position.copy(runner.position);this.group.position.y+=pose.height;
    this.group.quaternion.copy(runner.quaternion);this.group.rotateZ(pose.tilt);this.group.scale.set(1,pose.scaleY,1);
    const color=ghost?'#78e8ff':ninja?'#c299ff':armour?'#5aaeff':'#c4ff59';
    this.shell.material.uniforms.color.value.set(color);this.shell.material.uniforms.time.value=clock;
    this.shell.material.uniforms.strength.value=ninja?.65:1;
    this.armour.visible=armour&&!ghost;
    for(let i=0;i<this.rings.length;i++){
      const ring=this.rings[i];ring.material.color.set(color);ring.visible=ghost||ninja||armour;
      ring.rotation.set(Math.PI/2+(ninja?.35:ghost?.22:0)*Math.sin(clock*2+i),0,clock*(ninja?3:1)+i*Math.PI);
      ring.position.y=Math.sin(clock*(ninja?4:1.6)+i*Math.PI)*.72;
      ring.material.opacity=armour?.3:.5;
    }
    this.sparks.visible=ghost||ninja;
    if(this.sparks.visible){
      this.sparks.material.color.set(color);
      for(let i=0;i<20;i++){
        const angle=clock*(ninja?5:1.5)+i*2.4,progress=(i/20+clock*(ninja?.5:.18))%1;
        this.transform.position.set(Math.cos(angle)*.65,progress*1.8-.9,Math.sin(angle)*.65);
        this.transform.scale.setScalar(ninja?1.3:.8);this.transform.updateMatrix();this.sparks.setMatrixAt(i,this.transform.matrix);
      }
      this.sparks.instanceMatrix.needsUpdate=true;
    }
  }
}
