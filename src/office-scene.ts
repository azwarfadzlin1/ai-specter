import {FriendObstacles} from './friend-obstacle.ts';
import {PowerupScene} from './powerup-scene.ts';
import {clone as cloneRig} from 'three/addons/utils/SkeletonUtils.js';
import {characterAsset} from './character-assets.ts';
import type {CharacterId} from './character-catalog.ts';
import {loadRacingEnvironment} from './racing-scene.ts';
import {MAP_HAZARDS} from './rules.ts';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RUNNER_FORWARD_YAW, updateRunnerAnimation, type RiggedRunner, type RunnerAction } from './runner-model.ts';
import {fitVehicle,vehiclePose} from './vehicle-model.ts';
import {MAP_PURSUERS,pursuerAsset,preparePursuer,type PursuerId} from './pursuer-models.ts';
import { loadCityEnvironment, type CityEnvironment } from './city-scene.ts';
import { loadSuburbanEnvironment } from './suburban-scene.ts';
import { createHeartModel } from './heart-model.ts';
import { BLOCKER_ASSETS, prepareBlocker, modelThumbnail, type BlockerModel } from './blocker-models.ts';
import { catchPose, advanceChase, INITIAL_CHASE_GAP, CATCH_REVEAL_MS } from './chase.ts';
import { OBSTACLE_HEIGHTS, OBSTACLE_WIDTHS, SLIDE_CLEARANCE, freshRun, jumpHeight, speedAt, type RunState, type ObstacleKind } from './rules.ts';
import type {RunMap} from './map-carousel.ts';

const SECTION_LENGTH = 8;
const SECTION_COUNT = 15;
const WORLD_SCALE = 0.6;
const LANE_WIDTH = 1.6;
type Material = THREE.Material;
type Vector = [number, number, number];

// Furniture is baked once, then instanced along the aisle.
class Batch {
  entries = new Map<Material, THREE.BufferGeometry[]>();
  add(geometry: THREE.BufferGeometry, material: Material, position: Vector, scale: Vector = [1,1,1], rotation: Vector = [0,0,0]) {
    const matrix = new THREE.Matrix4().compose(new THREE.Vector3(...position),new THREE.Quaternion().setFromEuler(new THREE.Euler(...rotation)),new THREE.Vector3(...scale));
    const copy=geometry.clone().applyMatrix4(matrix);
    const items=this.entries.get(material)||[];items.push(copy);this.entries.set(material,items);
  }
  bake() {
    const result: {geometry:THREE.BufferGeometry;material:Material}[]=[];
    for(const [material,geometries] of this.entries){const geometry=mergeGeometries(geometries);geometries.forEach(g=>g.dispose());if(geometry)result.push({geometry,material});}
    this.entries.clear();return result;
  }
}

interface Person {
  group: THREE.Group;
  body: THREE.Group;
  head: THREE.Group;
  leftArm: THREE.Group;
  leftForearm: THREE.Group;
  rightArm: THREE.Group;
  rightForearm: THREE.Group;
  leftLeg: THREE.Group;
  leftShin: THREE.Group;
  rightLeg: THREE.Group;
  rightShin: THREE.Group;
  shadow: THREE.Mesh;
  jacket: THREE.MeshLambertMaterial;
  portrait: THREE.Mesh;
}

interface Particle {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  baseScale: number;
}

export class OfficeScene {
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(59, 1, 0.1, 170);
  view: RunMap = 'office';
  preview = false;
  attract = false;
  readonly blockersReady: Promise<boolean>;
  readonly monsterReady: Promise<boolean>;
  private pursuers=new Map<PursuerId,ReturnType<typeof preparePursuer>>();
  private pursuerLoads=new Map<PursuerId,Promise<ReturnType<typeof preparePursuer>>>();
  private desiredPursuer:PursuerId|undefined;
  readonly suburbanReady: Promise<boolean>;
  readonly cityReady:Promise<void>;
  private office = new THREE.Group();
  private outdoor = new THREE.Group();
  private actors = new THREE.Group();
  private powerups=new PowerupScene();
  private friends=new FriendObstacles();
  setFriendPhoto(image:HTMLImageElement|null){this.friends.setPhoto(image);}
  readonly racingReady:Promise<boolean>;
  private racing=new THREE.Group();
  private racingChunks:THREE.InstancedMesh[]=[];
  private racingEnvironment:CityEnvironment|null=null;
  private runnerCache=new Map<CharacterId,RiggedRunner>();
  private characterRequest=0;
  characterReady:Promise<boolean>=Promise.resolve(false);
  private suburban = new THREE.Group();
  private suburbanChunks:THREE.InstancedMesh[]=[];
  private suburbanEnvironment:CityEnvironment|null=null;
  private chunks: THREE.InstancedMesh[] = [];
  private outdoorChunks: THREE.InstancedMesh[] = [];
  private city: CityEnvironment | null = null;
  private outdoorFallback = new THREE.Group();
  private ceilingSigns: THREE.InstancedMesh[] = [];
  private transform = new THREE.Object3D();
  private templates = new Map<ObstacleKind, THREE.Group>();
  private objects = new Map<number, THREE.Group>();
  private pool = new Map<ObstacleKind, THREE.Group[]>();
  private coins: THREE.InstancedMesh;
  private coinParts: THREE.InstancedMesh[] = [];
  private runner: Person;
  private monster: THREE.Group;
  private monsterFallback: THREE.Group;
  private monsterMixer: THREE.AnimationMixer | null = null;
  private monsterCrawl: THREE.AnimationAction | null = null;
  private monsterGap = INITIAL_CHASE_GAP;
  private monsterX = 0;
  private monsterCatchTime = 0;
  private monsterJaw:THREE.Object3D|null=null;
  private monsterJawRest=new THREE.Quaternion();
  private materialCache = new Map<string, THREE.MeshLambertMaterial>();
  private box = new THREE.BoxGeometry(1, 1, 1);
  private cylinder = new THREE.CylinderGeometry(1, 1, 1, 10);
  private sphere = new THREE.SphereGeometry(1, 12, 8);
  private portraitTexture: THREE.Texture | null = null;
  private lastColor = '';
  private lastStats = 0;
  private rendered = 0;
  private qualityCheck = 0;
  private width = 480;
  private height = 650;
  private curvature = 0.00092;
  private particles: Particle[] = [];
  private particleGroup = new THREE.Group();
  private prevJump = 0;
  private lastEmitTime = 0;
  private lastFrameTime = performance.now();
  private customRunner: RiggedRunner | null = null;
  private lastLives = 3;
  private hitAnimationRemaining = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.25;
    this.scene.background = new THREE.Color('#c7d0d3');
    this.scene.fog = new THREE.Fog('#bdc7c7', 28, 90);
    this.scene.add(new THREE.HemisphereLight('#f3faff', '#55554f', 2.8));
    const sun = new THREE.DirectionalLight('#fff1d9', 2.2);
    sun.position.set(-5, 9, 7);
    this.scene.add(sun);
    const fill = new THREE.DirectionalLight('#d2e8ff', 0.8);
    fill.position.set(4, 3, -15);
    this.scene.add(fill);
    this.scene.add(this.office, this.outdoor, this.actors, this.suburban,this.racing);
    this.buildOffice();
    this.buildOutdoor();
    this.buildSuburban();
    this.buildRacing();
    this.buildObstacles();
    this.initParticles();

    this.runner = this.person(false);
    this.monster = new THREE.Group();
    this.monsterFallback = this.createMonsterFallback();
    this.monster.add(this.monsterFallback);
    this.actors.add(this.runner.group, this.monster);

    const coinGeo = new THREE.CylinderGeometry(0.23, 0.23, 0.065, 14);
    coinGeo.rotateX(Math.PI / 2);
    const coinMat = this.material('#d5ff62', 0.3);
    this.coins = new THREE.InstancedMesh(coinGeo, coinMat, 256);
    this.coins.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.coins.count = 0;
    this.coins.frustumCulled = false;
    this.actors.add(this.coins);
    this.scene.add(this.powerups.group,this.friends.group);

    this.characterReady=this.setCharacter('leonard');
    this.monsterReady=this.ensurePursuer('office');
    this.cityReady=this.loadCity();
    this.suburbanReady=this.loadSuburban();
    this.racingReady=this.loadRacing();
    this.blockersReady=this.loadBlockers();

    canvas.dataset.renderMode = '3d';
    canvas.addEventListener('webglcontextlost', event => {
      event.preventDefault();
      canvas.dispatchEvent(new CustomEvent('render-context-lost'));
    });
  }

  // Subway Surfers signature world curvature vertex shader
  private async loadBlockers() {
    const canvas=this.renderer.domElement;
    canvas.dataset.blockerModels='loading';
    let thumbnails:THREE.WebGLRenderer|null=null;
    try {
      thumbnails=new THREE.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true});
      thumbnails.setSize(192,192);thumbnails.outputColorSpace=THREE.SRGBColorSpace;
      const heart=createHeartModel(), lives=document.querySelector<HTMLElement>('#lives');
      if(lives){lives.style.setProperty('--heart-art',`url("${modelThumbnail(heart,thumbnails)}")`);lives.dataset.heartModel='loaded';}
      heart.traverse(child=>{if(child instanceof THREE.Mesh){child.geometry.dispose();(child.material as THREE.Material).dispose();}});
    } catch { /* Model loading works even when a second context is unavailable. */ }
    const results=await Promise.allSettled((Object.keys(BLOCKER_ASSETS) as BlockerModel[]).map(async kind=>{
      const gltf=await new GLTFLoader().loadAsync(BLOCKER_ASSETS[kind]);
      const model=prepareBlocker(gltf.scene,kind);
      if(thumbnails){
        try { const image=document.querySelector<HTMLImageElement>(`[data-model-art="${kind}"]`);const url=modelThumbnail(model,thumbnails);if(image)image.src=url;document.dispatchEvent(new CustomEvent('blocker-art',{detail:{kind,url}})); } catch { /* optional thumbnail */ }
      }
      model.traverse(child=>{if(child instanceof THREE.Mesh)for(const material of Array.isArray(child.material)?child.material:[child.material])this.applyCurvature(material);});
      if(kind==='coin') {
        model.updateMatrixWorld(true);
        model.traverse(child=>{
          if(!(child instanceof THREE.Mesh))return;
          const geometry=child.geometry.clone().applyMatrix4(child.matrixWorld);
          const mesh=new THREE.InstancedMesh(geometry,child.material,256);
          mesh.frustumCulled=false;mesh.count=0;mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
          this.coinParts.push(mesh);this.actors.add(mesh);
        });
        this.coins.visible=false;
      } else {
        this.templates.set(kind,model);this.pool.set(kind,[]);
        for(const [id,object] of this.objects)if(object.userData.kind===kind){this.actors.remove(object);this.objects.delete(id);}
      }
    }));
    thumbnails?.dispose();thumbnails?.forceContextLoss();
    canvas.dataset.blockerModels=results.every(r=>r.status==='fulfilled')?'loaded':'partial';
    results.forEach(r=>{if(r.status==='rejected')console.error('An obstacle model could not load; retaining its fallback.',r.reason);});
    return results.every(r=>r.status==='fulfilled');
  }

  private applyCurvature(material: THREE.Material) {
    const curvature = this.curvature;
    material.onBeforeCompile = (shader) => {
      shader.uniforms.uCurvature = { value: curvature };
      shader.vertexShader = `
        uniform float uCurvature;
        ${shader.vertexShader}
      `.replace(
        '#include <project_vertex>',
        `
        #ifdef USE_INSTANCING
          vec4 worldPos = modelMatrix * (instanceMatrix * vec4(transformed, 1.0));
        #else
          vec4 worldPos = modelMatrix * vec4(transformed, 1.0);
        #endif
        float distZ = max(0.0, -worldPos.z);
        worldPos.y -= distZ * distZ * uCurvature;
        vec4 mvPosition = viewMatrix * worldPos;
        gl_Position = projectionMatrix * mvPosition;
        `
      );
    };
  }

  async setCharacter(id:CharacterId):Promise<boolean> {
    const request=++this.characterRequest;
    if(this.runnerCache.has(id)){this.activateRunner(id,this.runnerCache.get(id)!);return true;}
    const canvas = this.renderer.domElement;
    canvas.dataset.runnerModel = 'loading';
    try {
      const asset=await characterAsset(id),model=cloneRig(asset.scene) as THREE.Group, animations=asset.animations;
      if(request!==this.characterRequest)return false;
      if(id==='civic')fitVehicle(model);
      else {
      const bounds = new THREE.Box3().setFromObject(model);
      const height = bounds.getSize(new THREE.Vector3()).y;
      if (!(height > 0)) throw new Error('Leonard has invalid bounds.');
      model.scale.setScalar(1.85 / height);
      model.updateMatrixWorld(true);
      const normalized = new THREE.Box3().setFromObject(model);
      model.position.y -= normalized.min.y;
      }

      // Keep imported rig transforms intact. Only runner.group owns the 180-degree yaw.
      const group = new THREE.Group();
      group.name = id;
      group.add(model);
      let texturedMeshes = 0;
      model.traverse(child => {
        if (!(child as THREE.Mesh).isMesh) return;
        const mesh = child as THREE.Mesh;
        mesh.frustumCulled = false;
        for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
          if ((material as THREE.MeshStandardMaterial).map) texturedMeshes++;
          // Materials belong to this runner instance, not the cached store preview.
        }
        mesh.material=Array.isArray(mesh.material)?mesh.material.map(m=>m.clone()):mesh.material.clone();
        for(const mat of Array.isArray(mesh.material)?mesh.material:[mesh.material])this.applyCurvature(mat);
      });
      const mixer = new THREE.AnimationMixer(model);
      const actions: RiggedRunner['actions'] = {};
      for (const clip of animations) {
        const name = clip.name as RunnerAction;
        if (!['run', 'jump', 'slide', 'flip', 'hit'].includes(name)) continue;
        const action = mixer.clipAction(clip);
        if (name !== 'run') {
          action.setLoop(THREE.LoopOnce, 1);
          action.clampWhenFinished = true;
          action.setDuration(name === 'slide' ? 0.75 : name === 'hit' ? 0.45 : 0.9);
        }
        actions[name] = action;
      }
      if (!actions.run&&id!=='civic') throw new Error('Runner is missing the running animation.');
      const runner={group,mixer,actions,vehicle:id==='civic',currentAction:'run' as const};
      // Compile the selected skin without blocking a draw on the visible game.
      const preparation=new THREE.Scene();preparation.add(group);
      await this.renderer.compileAsync(preparation,this.camera,this.scene);
      preparation.remove(group);
      if(request!==this.characterRequest)return false;
      this.runnerCache.set(id,runner);this.activateRunner(id,runner);
      canvas.dataset.runnerClips=Object.keys(actions).join(',');canvas.dataset.runnerTextured=String(texturedMeshes>0);
      return true;
    } catch(error){canvas.dataset.runnerModel='failed';console.error('Character could not load.',error);return false;}
  }
  private activateRunner(id:CharacterId,runner:RiggedRunner){
    this.runner.portrait.removeFromParent();
    if(this.customRunner)this.runner.group.remove(this.customRunner.group);
    this.customRunner=runner;this.runner.group.add(runner.group);this.runner.body.visible=false;
    let spine:THREE.Object3D|undefined;runner.group.traverse(n=>{if(!spine&&/Spine2$/.test(n.name))spine=n;});
    if(spine){this.runner.portrait.position.set(0,15,-14);this.runner.portrait.scale.set(38,38,1);this.runner.portrait.rotation.set(0,Math.PI,0);spine.add(this.runner.portrait);}
    this.resetRunnerAnimation();this.renderer.domElement.dataset.runnerModel=id;
  }

  captureMapPreview(route:RunMap){
    const saved={view:this.view,preview:this.preview,attract:this.attract,aspect:this.camera.aspect,fov:this.camera.fov,
      position:this.camera.position.clone(),quaternion:this.camera.quaternion.clone(),pixelRatio:this.renderer.getPixelRatio(),size:this.renderer.getSize(new THREE.Vector2())};
    try{
      this.view=route;this.preview=true;this.attract=false;
      this.renderer.setPixelRatio(1);this.renderer.setSize(640,400,false);
      this.render(freshRun(),0,false,true,'#c4ff59',0);
      this.camera.aspect=1.6;this.camera.fov=48;
      this.camera.position.set(...(route==='office'?[1.8,2.7,6]:route==='outdoor'?[0,7,14]:[0,5,12]) as [number,number,number]);
      this.camera.up.set(0,1,0);this.camera.lookAt(0,route==='office'?1.5:1,-18);this.camera.updateProjectionMatrix();
      this.renderer.render(this.scene,this.camera);
      return this.renderer.domElement.toDataURL('image/webp',.86);
    }finally{
      this.view=saved.view;this.preview=saved.preview;this.attract=saved.attract;
      this.renderer.setPixelRatio(saved.pixelRatio);this.renderer.setSize(saved.size.x,saved.size.y,false);
      this.camera.aspect=saved.aspect;this.camera.fov=saved.fov;this.camera.position.copy(saved.position);this.camera.quaternion.copy(saved.quaternion);this.camera.updateProjectionMatrix();
      this.render(freshRun(),0,false,true,'#c4ff59',0);
    }
  }

  resetRunnerAnimation() {
    this.lastLives = 3;
    this.hitAnimationRemaining = 0;
    this.prevJump = 0;
    this.monsterGap = INITIAL_CHASE_GAP;
    this.monsterX = 0;
    this.monsterCatchTime = 0;
    this.monsterMixer?.stopAllAction();
    this.monsterCrawl?.reset().play();
    this.monsterMixer?.update(0);
    if (!this.customRunner) return;
    this.customRunner.mixer.stopAllAction();
    this.customRunner.actions.run?.reset().play();
    this.customRunner.currentAction = 'run';
    this.customRunner.mixer.update(0);
    this.customRunner.group.position.y = 0;
    this.customRunner.group.rotation.set(0, 0, 0);
    this.customRunner.group.scale.setScalar(1);
  }

  private createMonsterFallback() {
    const group = new THREE.Group();
    const skin = this.material('#657b67'), dark = this.material('#293b34');
    this.mesh(group, this.sphere, skin, [0,.5,0], [.43,.32,.67]);
    this.mesh(group, this.sphere, dark, [0,.42,.65], [.32,.25,.34]);
    for (const side of [-1,1]) {
      this.mesh(group, this.sphere, this.material('#ee6f54',.6), [side*.13,.49,.94], [.055,.05,.025]);
      for (const z of [-.48,.42]) {
        const leg = new THREE.Group(); leg.position.set(side*.4,.27,z);
        this.mesh(leg, this.box, skin, [side*.18,0,0], [.55,.15,.18], [0,0,side*.3]);
        this.mesh(leg, this.box, dark, [side*.4,-.16,.12], [.18,.2,.45]);
        leg.userData.crawlLeg = true; group.add(leg);
      }
    }
    return group;
  }

  async ensurePursuer(route:RunMap){
    const id=MAP_PURSUERS[route],canvas=this.renderer.domElement;this.desiredPursuer=id;
    if(!this.pursuerLoads.has(id))this.pursuerLoads.set(id,(async()=>{
      const source=await pursuerAsset(id),model=cloneRig(source.scene);
      model.traverse(child=>{if(!(child instanceof THREE.Mesh))return;child.frustumCulled=false;child.material=Array.isArray(child.material)?child.material.map(m=>m.clone()):child.material.clone();for(const material of Array.isArray(child.material)?child.material:[child.material])this.applyCurvature(material);});
      const rig=preparePursuer(model,source.animations,id);this.pursuers.set(id,rig);this.monster.add(model);model.visible=false;return rig;
    })().catch(error=>{this.pursuerLoads.delete(id);throw error;}));
    try{
      canvas.dataset.chaserModel='loading';const rig=await this.pursuerLoads.get(id)!;
      if(this.desiredPursuer!==id)return false;
      for(const loaded of this.pursuers.values())loaded.model.visible=loaded===rig;
      this.monsterMixer=rig.mixer;this.monsterCrawl=rig.action;this.monsterJaw=rig.jaw;this.monsterJawRest.copy(rig.jawRest);this.monsterFallback.visible=false;
      canvas.dataset.chaserModel=id;canvas.dataset.chaserMap=route;return true;
    }catch(error){if(this.desiredPursuer===id){for(const loaded of this.pursuers.values())loaded.model.visible=false;this.monsterFallback.visible=true;canvas.dataset.chaserModel='fallback';}console.error('Pursuer could not load.',error);return false;}
  }

  private initParticles() {
    const geo = new THREE.SphereGeometry(0.08, 6, 6);
    const mat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.65 });
    for (let i = 0; i < 40; i++) {
      const mesh = new THREE.Mesh(geo, mat.clone());
      mesh.visible = false;
      this.particleGroup.add(mesh);
      this.particles.push({ mesh, vx: 0, vy: 0, vz: 0, life: 1, maxLife: 1, baseScale: 1 });
    }
    this.actors.add(this.particleGroup);
  }

  private emitDust(x: number, y: number, z: number, count = 6, color = '#e0e8f0', speed = 1.2) {
    let spawned = 0;
    for (const p of this.particles) {
      if (p.life >= p.maxLife) {
        p.mesh.visible = true;
        p.mesh.position.set(x, y + 0.05, z);
        const angle = Math.random() * Math.PI * 2;
        const spd = (0.4 + Math.random() * 0.6) * speed;
        p.vx = Math.cos(angle) * spd;
        p.vy = 0.2 + Math.random() * 0.35;
        p.vz = Math.sin(angle) * spd + 0.4;
        p.life = 0;
        p.maxLife = 0.22 + Math.random() * 0.18;
        p.baseScale = 0.6 + Math.random() * 0.5;
        (p.mesh.material as THREE.MeshBasicMaterial).color.set(color);
        (p.mesh.material as THREE.MeshBasicMaterial).opacity = 0.65;
        spawned++;
        if (spawned >= count) break;
      }
    }
  }

  private updateParticles(dt: number) {
    for (const p of this.particles) {
      if (p.life < p.maxLife) {
        p.life += dt;
        const progress = p.life / p.maxLife;
        p.mesh.position.x += p.vx * dt;
        p.mesh.position.y += p.vy * dt;
        p.mesh.position.z += p.vz * dt;
        p.vy -= 1.8 * dt;
        const currentScale = p.baseScale * (1 - progress);
        p.mesh.scale.setScalar(Math.max(0.01, currentScale));
        (p.mesh.material as THREE.MeshBasicMaterial).opacity = 0.65 * (1 - progress);
        if (p.life >= p.maxLife) {
          p.mesh.visible = false;
        }
      }
    }
  }

  private material(color: string, glow = 0) {
    const key = `${color}:${glow}`;
    let mat = this.materialCache.get(key);
    if (!mat) {
      mat = new THREE.MeshLambertMaterial({ color, emissive: color, emissiveIntensity: glow });
      this.applyCurvature(mat);
      this.materialCache.set(key, mat);
    }
    return mat;
  }

  private mesh(parent: THREE.Object3D, geometry: THREE.BufferGeometry, material: Material, position: Vector, scale: Vector = [1, 1, 1], rotation: Vector = [0, 0, 0]) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(...position);
    mesh.scale.set(...scale);
    mesh.rotation.set(...rotation);
    parent.add(mesh);
    return mesh;
  }

  private label(text: string, width = 512, height = 128, background = '#124c9a', foreground = '#ffffff') {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const c = canvas.getContext('2d')!;
    c.fillStyle = background;
    c.fillRect(0, 0, width, height);
    c.fillStyle = foreground;
    c.textBaseline = 'middle';
    c.textAlign = 'center';
    c.font = `italic 800 ${height * 0.63}px Arial, sans-serif`;
    c.fillText(text, width * 0.5, height * 0.53, width * 0.9);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  }

  private carpet() {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const c = canvas.getContext('2d')!;
    c.fillStyle = '#676867';
    c.fillRect(0, 0, 256, 256);
    for (let row = 0; row < 2; row++) {
      for (let col = 0; col < 2; col++) {
        c.save();
        c.translate(col * 128 + 64, row * 128 + 64);
        if ((row + col) % 2) c.rotate(Math.PI / 2);
        for (let i = -64; i < 64; i++) {
          const shade = 85 + ((i * 17 + 137) % 35);
          c.strokeStyle = `rgb(${shade},${shade + 1},${shade})`;
          c.beginPath();
          c.moveTo(i, -64);
          c.lineTo(i, 64);
          c.stroke();
        }
        c.strokeStyle = '#454847';
        c.strokeRect(-63.5, -63.5, 127, 127);
        c.restore();
      }
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(6.5, 4);
    texture.anisotropy = Math.min(4, this.renderer.capabilities.getMaxAnisotropy());
    const mat = new THREE.MeshLambertMaterial({ map: texture, color: '#b3b6b4' });
    this.applyCurvature(mat);
    return mat;
  }

  private fiuuLogo() {
    const canvas = document.createElement('canvas');
    canvas.width = 768;
    canvas.height = 224;
    const c = canvas.getContext('2d')!;
    c.fillStyle = '#114f9d';
    c.fillRect(0, 0, 768, 224);
    c.fillStyle = '#23bd46';
    c.fillRect(0, 210, 768, 14);
    c.strokeStyle = '#ffffff';
    c.lineWidth = 20;
    c.lineCap = 'round';
    c.lineJoin = 'round';
    c.beginPath();
    c.moveTo(65, 65);
    c.lineTo(153, 65);
    c.lineTo(139, 146);
    c.stroke();
    c.fillStyle = '#26d842';
    c.beginPath();
    c.arc(80, 120, 14, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#ffffff';
    c.font = 'italic 800 156px Arial, sans-serif';
    c.textBaseline = 'middle';
    c.fillText('Fiuu', 213, 119, 510);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  }

  private buildOffice() {
    const b = new Batch(),
      white = this.material('#dddeda'),
      cream = this.material('#efeee3'),
      orange = this.material('#ba6d32'),
      wood = this.material('#b6a17b'),
      metal = this.material('#62686a'),
      dark = this.material('#33383c'),
      gray = this.material('#bbbdb6');
    const add = (mat: Material, p: Vector, s: Vector, r: Vector = [0, 0, 0]) => b.add(this.box, mat, p, s, r);
    const glass = new THREE.MeshLambertMaterial({ color: '#91abb0', transparent: true, opacity: 0.2, depthWrite: false });
    this.applyCurvature(glass);
    const lamp = this.material('#fffce6', 1.6);
    const floorGeometry = new THREE.PlaneGeometry(15, 8);
    floorGeometry.rotateX(-Math.PI / 2);
    b.add(floorGeometry, this.carpet(), [0, 0, 0]);
    floorGeometry.dispose();
    const ceilingMat = new THREE.MeshBasicMaterial({ color: '#bcbeb8' });
    this.applyCurvature(ceilingMat);
    add(ceilingMat, [0, 4.65, 0], [15, 0.18, 8]);
    add(white, [7.5, 2.3, 0], [0.2, 4.6, 8]);
    add(gray, [-7.5, 2.3, 0], [0.2, 4.6, 8]);
    add(white, [0, 4.35, -3.85], [15, 0.55, 0.3]);

    add(glass, [-3.7, 2, -1.8], [0.035, 3.8, 3.8]);
    add(glass, [-3.7, 2, 2], [0.035, 3.8, 3.7]);
    for (const z of [-3.8, 0, 3.8]) {
      add(dark, [-3.7, 2, z], [0.055, 4, 0.055]);
      add(white, [-6.3, 2.3, z], [0.35, 4.6, 0.3]);
    }

    add(wood, [5.1, 0.87, 0], [2.4, 0.045, 8]);
    add(cream, [5.1, 0.93, 0], [2.4, 0.08, 8]);
    add(wood, [5.1, 1.2, 0], [0.09, 0.49, 8]);
    for (const z of [-3.83, 3.83]) for (const x of [4.05, 6.15]) add(metal, [x, 0.44, z], [0.055, 0.86, 0.055]);
    for (const z of [-2, 2]) {
      for (const x of [4.45, 5.75]) {
        add(orange, [x, 0.41, z + 1.1], [0.62, 0.78, 0.78]);
        for (const y of [0.24, 0.49, 0.68]) add(dark, [x - 0.32, y, z + 1.1], [0.02, 0.018, 0.19]);
      }
      add(dark, [5, 0.97, z], [0.45, 0.035, 0.3]);
      add(metal, [5, 1.2, z], [0.06, 0.45, 0.06]);
      add(dark, [5, 1.48, z], [0.07, 0.55, 0.87]);
      add(this.material('#315879', 0.1), [4.956, 1.48, z], [0.005, 0.46, 0.76]);
      this.chair(b, 3.15, z, -Math.PI / 2);
      this.chair(b, 7.0, z, Math.PI / 2);
      this.chair(b, -4.35, z, Math.PI / 2);
      add(cream, [-5.6, 0.93, z], [1.2, 0.08, 3.8]);
      add(orange, [-5.6, 0.41, z + 1.1], [0.62, 0.78, 0.78]);
      add(metal, [-6.1, 0.44, z - 1.7], [0.06, 0.86, 0.06]);
    }
    for (const x of [-1.4, 1.4]) {
      add(dark, [x, 3.97, 0], [0.14, 0.12, 2.6]);
      add(lamp, [x, 3.9, 0], [0.11, 0.025, 2.5]);
      for (const z of [-0.9, 0.9]) b.add(this.cylinder, metal, [x, 4.28, z], [0.008, 0.6, 0.008]);
    }
    add(gray, [0, 4.52, -2.6], [1.1, 0.11, 1.1]);
    add(dark, [0, 4.45, -2.6], [0.83, 0.015, 0.83]);
    for (let i = -3; i <= 3; i++) add(gray, [0, 4.435, -2.6 + i * 0.11], [0.8, 0.025, 0.035]);

    for (const x of [-2.45, 2.45]) add(this.material('#8abf4e', 0.15), [x, 0.008, 0], [0.035, 0.012, 8]);
    const planter = this.material('#e3e3d7'),
      green = this.material('#487d50');
    b.add(this.cylinder, planter, [-3.1, 0.23, -3.45], [0.22, 0.46, 0.22]);
    for (let i = 0; i < 5; i++)
      b.add(this.sphere, green, [-3.1 + Math.sin(i * 2) * 0.1, 0.65 + i * 0.05, -3.45 + Math.cos(i * 2) * 0.1], [0.11, 0.36, 0.08], [0, i, Math.sin(i) * 0.3]);

    for (const { geometry, material } of b.bake()) {
      const mesh = new THREE.InstancedMesh(geometry, material, SECTION_COUNT);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.frustumCulled = false;
      this.chunks.push(mesh);
      this.office.add(mesh);
    }

    const signs = new Batch();
    const logoMat = new THREE.MeshBasicMaterial({ map: this.fiuuLogo() });
    this.applyCurvature(logoMat);
    signs.add(this.box, this.material('#1451a1'), [0, 3.75, 0], [2.35, 0.7, 0.14]);
    signs.add(new THREE.PlaneGeometry(2.25, 0.66), logoMat, [0, 3.75, 0.078]);
    for (const x of [-0.93, 0.93]) signs.add(this.cylinder, metal, [x, 4.3, 0], [0.012, 0.64, 0.012]);
    for (const { geometry, material } of signs.bake()) {
      const mesh = new THREE.InstancedMesh(geometry, material, 5);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.frustumCulled = false;
      this.ceilingSigns.push(mesh);
      this.office.add(mesh);
    }
  }

  private chair(b: Batch, x: number, z: number, rotation: number) {
    const frame = this.material('#dfdfd8'),
      mesh = this.material('#a8adaa'),
      black = this.material('#30373c');
    const matrix = new THREE.Matrix4().makeRotationY(rotation),
      point = new THREE.Vector3();
    const add = (geometry: THREE.BufferGeometry, material: Material, p: Vector, s: Vector, r: Vector = [0, 0, 0]) => {
      point.set(...p).applyMatrix4(matrix);
      b.add(geometry, material, [point.x + x, point.y, point.z + z], s, [r[0], r[1] + rotation, r[2]]);
    };
    add(this.cylinder, black, [0, 0.3, 0], [0.045, 0.45, 0.045]);
    add(this.box, frame, [0, 0.6, 0], [0.68, 0.11, 0.7]);
    add(this.box, frame, [-0.33, 0.8, 0], [0.065, 0.1, 0.62]);
    add(this.box, frame, [0.33, 0.8, 0], [0.065, 0.1, 0.62]);
    add(this.box, frame, [-0.3, 0.73, 0.19], [0.05, 0.3, 0.05]);
    add(this.box, frame, [0.3, 0.73, 0.19], [0.05, 0.3, 0.05]);
    for (const side of [-1, 1]) add(this.box, frame, [side * 0.315, 1.04, 0.3], [0.055, 0.7, 0.08]);
    for (const y of [0.7, 1.38]) add(this.box, frame, [0, y, 0.3], [0.64, 0.055, 0.08]);
    add(this.box, mesh, [0, 1.04, 0.3], [0.58, 0.62, 0.035]);
    for (let row = 0; row < 7; row++) add(this.box, frame, [0, 0.78 + row * 0.085, 0.275], [0.57, 0.009, 0.008]);
    add(this.box, frame, [0, 0.9, 0.4], [0.07, 0.6, 0.08]);
    add(this.sphere, frame, [0, 1.51, 0.3], [0.21, 0.13, 0.09]);
    for (let i = 0; i < 5; i++) {
      const a = (i * Math.PI * 2) / 5;
      add(this.box, black, [Math.sin(a) * 0.2, 0.12, Math.cos(a) * 0.2], [0.055, 0.04, 0.43], [0, a, 0]);
      add(this.sphere, black, [Math.sin(a) * 0.38, 0.08, Math.cos(a) * 0.38], [0.07, 0.07, 0.05]);
    }
  }

  private async loadCity() {
    const canvas = this.renderer.domElement;
    canvas.dataset.cityModel = 'loading';
    try {
      this.city = await loadCityEnvironment(material => this.applyCurvature(material));
      this.outdoor.add(this.city.group);
      this.outdoorFallback.visible = false;
      canvas.dataset.cityModel = 'loaded';
    } catch (error) {
      canvas.dataset.cityModel = 'fallback';
      console.error('City assets could not load; keeping the fallback streetscape.', error);
    }
  }

  private async loadSuburban(){
    const canvas=this.renderer.domElement;canvas.dataset.suburbanModel='loading';
    try{
      this.suburbanEnvironment=await loadSuburbanEnvironment(material=>this.applyCurvature(material));
      this.suburban.add(this.suburbanEnvironment.group);canvas.dataset.suburbanModel='loaded';return true;
    }catch(error){canvas.dataset.suburbanModel='failed';console.error('Suburban assets could not load.',error);return false;}
  }

  private async loadRacing(){
    const canvas=this.renderer.domElement;canvas.dataset.racingModel='loading';
    try{this.racingEnvironment=await loadRacingEnvironment(m=>this.applyCurvature(m));this.racing.add(this.racingEnvironment.group);canvas.dataset.racingModel='loaded';return true;}
    catch(error){canvas.dataset.racingModel='failed';console.error('Racing map could not load.',error);return false;}
  }
  private buildRacing(){
    const batch=new Batch();
    batch.add(this.box,this.material('#559261'),[0,-.13,0],[48,.2,8]);
    batch.add(this.box,this.material('#42484f'),[0,-.015,0],[8,.03,8]);
    for(const side of [-1,1])for(let z=-3.5;z<4;z+=1){
      batch.add(this.box,this.material(z%2===-.5?'#efebe5':'#f0524b'),[side*4,.015,z],[.35,.05,1]);
    }
    for(const x of [-.8,.8])for(const z of [-2,2])batch.add(this.box,this.material('#e8edf3'),[x,.015,z],[.045,.012,1.4]);
    for(const {geometry,material}of batch.bake()){
      const mesh=new THREE.InstancedMesh(geometry,material,SECTION_COUNT);mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);mesh.frustumCulled=false;
      this.racingChunks.push(mesh);this.racing.add(mesh);
    }
  }
  private buildSuburban(){
    const batch=new Batch();
    const add=(color:string,p:Vector,s:Vector)=>batch.add(this.box,this.material(color),p,s);
    add('#83ae68',[0,-.11,0],[44,.18,8]);
    add('#606a70',[0,.005,0],[5.6,.025,8]);
    for(const side of [-1,1]){
      add('#d9d4c3',[side*3.05,.03,0],[.3,.08,8]);
      add('#efead9',[side*2.7,.025,0],[.06,.018,8]);
    }
    for(const x of [-.8,.8])for(const z of [-2,2])add('#f2ebc9',[x,.025,z],[.045,.012,1.6]);
    for(const {geometry,material}of batch.bake()){
      const mesh=new THREE.InstancedMesh(geometry,material,SECTION_COUNT);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);mesh.frustumCulled=false;
      this.suburbanChunks.push(mesh);this.suburban.add(mesh);
    }
  }

  private buildOutdoor() {
    const road = new Batch();
    const add = (mat: Material, p: Vector, s: Vector) => road.add(this.box, mat, p, s);
    add(this.material('#c7c8be'), [0, -0.10, 0], [42, 0.18, 8]);
    add(this.material('#278dcc'), [0, 0.006, 0], [5.6, 0.025, 8]);
    for (const side of [-1, 1]) {
      add(this.material('#e5e8df'), [side * 3.5, .06, 0], [1.4, .12, 8]);
      add(this.material('#b8e8fa', .1), [side * 2.65, .025, 0], [.05, .009, 8]);
      for (const z of [-3, -1, 1, 3]) add(this.material('#a6b3b3'), [side * 3.5, .125, z], [1.4, .008, .025]);
    }
    for (const x of [-.8, .8]) for (const z of [-2, 2]) {
      add(this.material('#68b3dd'), [x, .024, z], [.025, .006, 1.5]);
    }
    for (const { geometry, material } of road.bake()) {
      const mesh = new THREE.InstancedMesh(geometry, material, SECTION_COUNT);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.frustumCulled = false;
      this.outdoorChunks.push(mesh);
      this.outdoor.add(mesh);
    }
    // The track stays playable while GLBs load, or if a download fails.
    const fallback = new Batch();
    for (const side of [-1, 1]) {
      fallback.add(this.box, this.material('#408ba7'), [side * 7.2, 3.5, 0], [5, 7, 7.5]);
      fallback.add(this.box, this.material('#98bfc7'), [side * 4.68, 3.6, 0], [.05, 4.2, 5.8]);
    }
    for (const { geometry, material } of fallback.bake()) {
      const mesh = new THREE.InstancedMesh(geometry, material, SECTION_COUNT);
      mesh.frustumCulled = false;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.outdoorChunks.push(mesh);
      this.outdoorFallback.add(mesh);
    }
    this.outdoor.add(this.outdoorFallback);
  }

  private buildObstacles() {
    // New-model placeholders only; starting a run waits for the actual GLBs.
    for(const kind of Object.keys(OBSTACLE_HEIGHTS) as (keyof typeof OBSTACLE_HEIGHTS)[]){
      const group=new THREE.Group();
      const geometry=kind==='cone'?new THREE.ConeGeometry(OBSTACLE_WIDTHS[kind]/2,OBSTACLE_HEIGHTS[kind],12):kind==='mine'?new THREE.IcosahedronGeometry(OBSTACLE_HEIGHTS[kind]/2,1):new THREE.BoxGeometry(OBSTACLE_WIDTHS[kind],OBSTACLE_HEIGHTS[kind],.2);
      const mesh=new THREE.Mesh(geometry,this.material(kind==='cone'?'#ef8d35':'#74818b'));
      mesh.position.y=OBSTACLE_HEIGHTS[kind]/2+(SLIDE_CLEARANCE[kind]||0);group.add(mesh);this.templates.set(kind,group);
    }
  }

  // Articulated runner with knees, elbows, skate cap, running shoes, and floor contact shadow
  private person(guard: boolean): Person {
    const group = new THREE.Group(),
      body = new THREE.Group();
    group.add(body);
    const jacket = new THREE.MeshLambertMaterial({ color: guard ? '#384f6f' : '#b4ee5b' });
    this.applyCurvature(jacket);
    const skin = this.material('#cc946b');
    const pants = this.material(guard ? '#202b38' : '#2d3748');
    const shoeMat = this.material(guard ? '#131b24' : '#f0efe7');
    const shoeSole = this.material(guard ? '#0d131a' : '#d5ff62');

    // Torso / Jacket
    this.mesh(body, this.box, jacket, [0, 1.05, 0], [0.58, 0.65, 0.34]);
    this.mesh(body, this.box, this.material(guard ? '#1e2b3c' : '#ffffff'), [0, 1.34, 0.05], [0.26, 0.08, 0.22]);

    // Head group
    const head = new THREE.Group();
    head.position.set(0, 1.48, 0);
    this.mesh(head, this.sphere, skin, [0, 0.16, 0], [0.25, 0.27, 0.24]);

    if (guard) {
      // Guard visor cap with security badge
      this.mesh(head, this.box, this.material('#20344d'), [0, 0.31, 0.02], [0.54, 0.12, 0.52]);
      this.mesh(head, this.box, this.material('#101c2c'), [0, 0.27, 0.26], [0.46, 0.04, 0.24]);
      this.mesh(head, this.box, this.material('#f3c644', 0.4), [0, 0.33, 0.26], [0.09, 0.09, 0.04]);
    } else {
      // Subway Surfers style backwards skate cap
      const capMat = this.material('#ff5e62');
      this.mesh(head, this.sphere, capMat, [0, 0.28, -0.02], [0.27, 0.16, 0.26]);
      this.mesh(head, this.box, capMat, [0, 0.25, -0.22], [0.32, 0.04, 0.22], [0.15, 0, 0]);
      this.mesh(head, this.cylinder, this.material('#ffffff'), [0, 0.02, 0], [0.24, 0.04, 0.22]);
    }
    body.add(head);

    // Articulated limbs with knee and elbow joints
    const createLimb = (x: number, y: number, isLeg: boolean) => {
      const upper = new THREE.Group();
      upper.position.set(x, y, 0);
      const upperMat = isLeg ? pants : jacket;
      if (isLeg) {
        this.mesh(upper, this.box, upperMat, [0, -0.2, 0], [0.2, 0.4, 0.22]);
      } else {
        this.mesh(upper, this.box, upperMat, [0, -0.18, 0], [0.16, 0.36, 0.17]);
      }

      const lower = new THREE.Group();
      lower.position.set(0, isLeg ? -0.4 : -0.36, 0);

      if (isLeg) {
        this.mesh(lower, this.box, upperMat, [0, -0.18, 0], [0.18, 0.36, 0.2]);
        const foot = this.mesh(lower, this.box, shoeMat, [0, -0.37, 0.07], [0.22, 0.14, 0.4]);
        this.mesh(foot, this.box, shoeSole, [0, -0.05, 0], [0.23, 0.04, 0.42]);
      } else {
        this.mesh(lower, this.box, skin, [0, -0.15, 0], [0.14, 0.3, 0.14]);
        this.mesh(lower, this.sphere, skin, [0, -0.32, 0], [0.08, 0.09, 0.08]);
      }

      upper.add(lower);
      body.add(upper);
      return { upper, lower };
    };

    const leftLegData = createLimb(-0.18, 0.72, true);
    const rightLegData = createLimb(0.18, 0.72, true);
    const leftArmData = createLimb(-0.39, 1.32, false);
    const rightArmData = createLimb(0.39, 1.32, false);

    // Portrait patch on jacket back
    const portrait = this.mesh(
      body,
      new THREE.PlaneGeometry(0.37, 0.37),
      new THREE.MeshBasicMaterial({ map: this.label(guard ? 'SEC' : 'ƒ', 128, 128, guard ? '#21324c' : '#5b842f') }),
      [0, 1.1, -0.186],
      [1, 1, 1],
      [0, Math.PI, 0]
    );

    // Dynamic ground blob shadow pinned to floor
    const shadowTexture = (() => {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 64;
      const c = canvas.getContext('2d')!;
      const gradient = c.createRadialGradient(32, 32, 0, 32, 32, 32);
      gradient.addColorStop(0, '#00000080');
      gradient.addColorStop(0.5, '#00000045');
      gradient.addColorStop(1, '#00000000');
      c.fillStyle = gradient;
      c.fillRect(0, 0, 64, 64);
      return new THREE.CanvasTexture(canvas);
    })();
    const shadowMat = new THREE.MeshBasicMaterial({ map: shadowTexture, transparent: true, opacity: 0.65, depthWrite: false });
    const shadow = this.mesh(group, new THREE.PlaneGeometry(1.5, 1.5), shadowMat, [0, 0.015, 0], [1, 1, 1], [-Math.PI / 2, 0, 0]);

    return {
      group,
      body,
      head,
      leftArm: leftArmData.upper,
      leftForearm: leftArmData.lower,
      rightArm: rightArmData.upper,
      rightForearm: rightArmData.lower,
      leftLeg: leftLegData.upper,
      leftShin: leftLegData.lower,
      rightLeg: rightLegData.upper,
      rightShin: rightLegData.lower,
      shadow,
      jacket,
      portrait
    };
  }

  resize(width: number, height: number) {
    this.width = width;
    this.height = height;
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  setPortrait(image: HTMLImageElement | null) {
    this.runner.portrait.visible = image !== null;
    const material = this.runner.portrait.material as THREE.MeshBasicMaterial;
    material.map?.dispose();
    this.portraitTexture = null;
    if (image) {
      const texture = new THREE.Texture(image);
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.needsUpdate = true;
      this.portraitTexture = texture;
      material.map = texture;
    } else material.map = this.label('ƒ', 128, 128, '#5b842f');
    material.needsUpdate = true;
  }

  render(state: RunState, clock: number, active: boolean, paused: boolean, color: string, shake: number) {
    if(this.desiredPursuer!==MAP_PURSUERS[this.view])void this.ensurePursuer(this.view);
    const now = performance.now();
    const dt = Math.min((now - this.lastFrameTime) / 1000, 0.05);
    this.lastFrameTime = now;

    this.office.visible = this.view === 'office';
    this.outdoor.visible = this.view === 'outdoor';
    this.suburban.visible = this.view === 'suburban';
    this.racing.visible=this.view==='racing';
    this.actors.visible = !this.preview;
    const moving = (active && !paused) || this.attract,
      pace = speedAt(state.elapsed) / 18;

    {
      const distance = active || state.ended ? state.distance * WORLD_SCALE : clock * 1.2;
      const offset = distance % SECTION_LENGTH;
      if (this.outdoor.visible) this.city?.update(distance);
      if(this.suburban.visible)this.suburbanEnvironment?.update(distance);
      if(this.racing.visible)this.racingEnvironment?.update(distance);
      for (const chunk of this.office.visible ? this.chunks : this.suburban.visible?this.suburbanChunks:this.racing.visible?this.racingChunks:this.outdoorChunks) {
        for (let i = 0; i < SECTION_COUNT; i++) {
          this.transform.position.set(0, 0, 8 - i * SECTION_LENGTH + offset);
          this.transform.rotation.set(0, 0, 0);
          this.transform.scale.setScalar(1);
          this.transform.updateMatrix();
          chunk.setMatrixAt(i, this.transform.matrix);
        }
        chunk.instanceMatrix.needsUpdate = true;
      }
      if (this.office.visible)
        for (const signs of this.ceilingSigns) {
          for (let i = 0; i < 5; i++) {
            this.transform.position.set(0, 0, 8 - i * 24 + (distance % 24));
            this.transform.rotation.set(0, 0, 0);
            this.transform.scale.setScalar(1);
            this.transform.updateMatrix();
            signs.setMatrixAt(i, this.transform.matrix);
          }
          signs.instanceMatrix.needsUpdate = true;
        }

      const actual = this.preview
        ? []
        : active || state.ended
        ? state.entities.filter(e=>!(state.ended&&state.lives<=0&&e.z<14))
        : [
            { id: -4, lane: 0, z: 30, kind: MAP_HAZARDS[this.view][0], checked: false },
            { id: -2, lane: 2, z: 54, kind: MAP_HAZARDS[this.view][1], checked: false },
            { id: -3, lane: 0, z: 72, kind: MAP_HAZARDS[this.view][2], checked: false },
            ...Array.from({ length: 6 }, (_, i) => ({ id: -10 - i, lane: 1, z: 25 + i * 7, kind: 'coin' as const, checked: false }))
          ];

      this.friends.group.visible=!this.preview;this.friends.render(actual);
      const visible = new Set<number>();
      let coinCount = 0;
      const runnerWorldX = (state.visualLane - 1) * LANE_WIDTH;

      for (const entity of actual) {
        if (entity.kind === 'coin') {
          if (coinCount >= 256) continue;
          const coinZ = -(entity.z - 6) * WORLD_SCALE;
          const pull=state.magnet>0&&!entity.checked&&Math.abs(entity.lane-state.visualLane)<=1.15?Math.max(0,1-Math.max(0,entity.z-22)/12):0;
          const coinX = ((entity.lane+(state.visualLane-entity.lane)*pull)-1)*LANE_WIDTH;
          const posY = 0.75 + Math.sin(clock * 5 + entity.id) * 0.04;

          this.transform.position.set(coinX, posY, coinZ);
          this.transform.rotation.set(0, clock * 2.1, 0);
          this.transform.scale.setScalar(1);
          this.transform.updateMatrix();
          this.coins.setMatrixAt(coinCount++, this.transform.matrix);
          continue;
        }

        if(this.friends.replaces(entity))continue;
        visible.add(entity.id);
        let object = this.objects.get(entity.id);
        if(object&&object.userData.kind!==entity.kind){this.actors.remove(object);this.objects.delete(entity.id);object=undefined;}
        if (!object) {
          const pool = this.pool.get(entity.kind) || [];
          object = pool.pop() || this.templates.get(entity.kind)!.clone();
          object.userData.kind = entity.kind;
          this.pool.set(entity.kind, pool);
          this.objects.set(entity.id, object);
          this.actors.add(object);
        }
        object.position.set((entity.lane - 1) * LANE_WIDTH, 0, -(entity.z - 6) * WORLD_SCALE);
      }

      for (const [id, object] of this.objects)
        if (!visible.has(id)) {
          if(active&&object.position.z<-.5)this.emitDust(object.position.x,.7,object.position.z,12,'#c4ff59',2);
          this.actors.remove(object);
          const pool = this.pool.get(object.userData.kind) || [];
          pool.push(object);
          this.pool.set(object.userData.kind, pool);
          this.objects.delete(id);
        }

      this.coins.count = coinCount;
      this.coins.instanceMatrix.needsUpdate = true;
      for(const part of this.coinParts){part.count=coinCount;part.instanceMatrix.array.set(this.coins.instanceMatrix.array);part.instanceMatrix.needsUpdate=true;}

      if (color !== this.lastColor) {
        this.runner.jacket.color.set(color);
        this.lastColor = color;
      }

      const caught = state.ended && state.lives <= 0;
      const capture=catchPose(caught?this.monsterCatchTime:0);
      const jumpVal = jumpHeight(state.jump)*(caught?1-capture.fall:1);
      const isSlide = state.slide > 0;
      const laneDelta = state.lane - state.visualLane;

      // Match the animation to gameplay without adding another world-facing rotation.
      if (moving && state.lives < this.lastLives) this.hitAnimationRemaining = 0.45;
      this.lastLives = state.lives;
      if (moving) this.hitAnimationRemaining = Math.max(0, this.hitAnimationRemaining - dt);
      if (this.customRunner) {
        const actions = this.customRunner.actions;
        let desired: RunnerAction = 'run';
        if(caught&&actions.hit)desired='hit';
        else if (isSlide && actions.slide) desired = 'slide';
        else if (state.jump > 0) desired = actions.jump ? 'jump' : 'flip';
        else if (this.hitAnimationRemaining > 0 && actions.hit) desired = 'hit';
        updateRunnerAnimation(this.customRunner, desired, dt, moving||(caught&&this.monsterCatchTime<.65), pace,{jump:state.jump,slide:state.slide,serial:state.moveSerial,elapsed:state.elapsed});
        this.customRunner.group.position.y = jumpVal * 1.55;
        this.customRunner.group.rotation.z = -laneDelta * 0.35;
        if(this.customRunner.vehicle)vehiclePose(this.customRunner.group,jumpVal,isSlide,laneDelta);
        this.renderer.domElement.dataset.runnerAction = this.customRunner.currentAction;
      }

      // Articulated runner animations
      this.animatePerson(this.runner, clock, pace, moving, jumpVal, isSlide, false, 0);
      this.runner.group.position.set(runnerWorldX,caught?.08*capture.fall:0,caught?capture.runnerZ:0);
      this.runner.group.rotation.x=caught?capture.runnerPitch:0;
      this.runner.group.scale.setScalar(caught?capture.runnerScale:1);

      // Subway Surfers signature body banking into lane changes
      this.runner.body.rotation.z = -laneDelta * 0.38;
      this.runner.group.rotation.y = RUNNER_FORWARD_YAW + laneDelta * 0.28;
      this.runner.group.visible = !this.preview && (caught?capture.visible:!(state.invincible > 0 && Math.floor(clock * 12) % 2 === 0));

      this.powerups.render(state,clock,active&&!this.preview,this.runner.group);

      // Particles: Jump landing puff
      if (this.prevJump > 0.05 && jumpVal <= 0.05) {
        this.emitDust(runnerWorldX, 0, 0, 8, '#ffffff', 1.8);
      }
      this.prevJump = jumpVal;

      // Particles: Slide friction smoke/sparks
      if (isSlide && moving && clock - this.lastEmitTime > 0.05) {
        this.emitDust(runnerWorldX + (Math.random() - 0.5) * 0.3, 0.05, 0.2, 2, '#ffa040', 0.8);
        this.lastEmitTime = clock;
      }

      // Particles: Lane change skid dust
      if (Math.abs(laneDelta) > 0.35 && moving && clock - this.lastEmitTime > 0.08) {
        this.emitDust(runnerWorldX, 0.02, 0.1, 2, '#d0e0e8', 0.6);
        this.lastEmitTime = clock;
      }
      this.updateParticles(dt);

      // Obstacle hits permanently shorten the gap for this run. The final hit
      // gets a short animated catch before the results overlay is shown.
      const catchAnimating = caught && this.monsterCatchTime < CATCH_REVEAL_MS / 1000;
      const chaseMoving = !paused && (moving || catchAnimating);
      this.monster.visible = !this.preview && state.lives < 3;
      if (state.lives >= 3) {
        this.monsterGap = INITIAL_CHASE_GAP;
        this.monsterCatchTime = 0;
      } else if (chaseMoving) {
        this.monsterGap = caught?THREE.MathUtils.lerp(this.monsterGap,.55,(1-Math.exp(-12*dt))*capture.lunge):advanceChase(this.monsterGap, state.lives, dt);
        this.monsterX = THREE.MathUtils.lerp(this.monsterX, runnerWorldX, 1 - Math.exp(-10 * dt));
        if (caught) this.monsterCatchTime += dt;
      }
      this.monster.position.set(this.monsterX,caught&&this.desiredPursuer!=='police'?capture.monsterLift:0,this.monsterGap-(caught?.45*capture.lunge:0));
      this.monster.rotation.x=caught&&this.desiredPursuer!=='police'?capture.monsterPitch:0;
      this.monster.rotation.y = RUNNER_FORWARD_YAW;
      if(this.monsterJaw)this.monsterJaw.quaternion.copy(this.monsterJawRest);
      if (chaseMoving && this.monster.visible) {
        this.monsterCrawl?.setEffectiveTimeScale(1 + (pace - 1) * .24 + (3 - state.lives) * .12);
        this.monsterMixer?.update(dt);
        this.monsterFallback.children.forEach((leg, index) => {
          if (leg.userData.crawlLeg) leg.rotation.x = Math.sin(clock * 14 + index * 2) * .25;
        });
      }
      if(this.monsterJaw&&caught)this.monsterJaw.rotateX(capture.jaw);
      this.renderer.domElement.dataset.catchPhase=caught?(capture.consume>0?'bite':capture.lunge>.1?'lunge':'fall'):'none';
      this.renderer.domElement.dataset.chaserGap = this.monsterGap.toFixed(2);
      this.renderer.domElement.dataset.chaserVisible = String(this.monster.visible);

      // Subway Surfers Dynamic Follow Camera with Speed FOV
      const bob = moving ? Math.sin(clock * 9) * 0.015 : 0;
      const targetCamX = (state.visualLane - 1) * (LANE_WIDTH * 0.72) + (caught?1.25*capture.lunge:0) + (shake ? Math.sin(clock * 90) * shake * 0.15 : 0);
      this.camera.position.x = THREE.MathUtils.lerp(this.camera.position.x, targetCamX, 0.16);

      const targetCamY = caught?3.12-.45*capture.lunge:isSlide ? 2.5 + bob : 3.12 + jumpVal * 0.35 + bob;
      this.camera.position.y = THREE.MathUtils.lerp(this.camera.position.y, targetCamY, 0.18);

      const baseDistance = Math.max(7.2, 2.35 / (Math.tan((this.camera.fov * Math.PI) / 360) * this.camera.aspect));
      this.camera.position.z = THREE.MathUtils.lerp(this.camera.position.z, baseDistance-(caught?.8*capture.lunge:0), 0.1);

      // Speed FOV scaling (gives peripheral rush as game accelerates)
      const targetFov = 59 + Math.min(pace - 1, 2.5) * 6.2;
      this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, 0.05);
      this.camera.updateProjectionMatrix();

      // Camera banking roll on lane change
      const targetRoll = -laneDelta * 0.026;
      this.camera.rotation.z = THREE.MathUtils.lerp(this.camera.rotation.z, targetRoll, 0.14);

      // LookAt target follows player's path
      const lookAtX = (state.visualLane - 1) * (LANE_WIDTH * 0.8);
      const lookAtY = caught?1.35-.65*capture.lunge:1.35 + jumpVal * 0.15;
      this.camera.lookAt(lookAtX, lookAtY, caught?-14+13*capture.lunge:-14);

      if (this.preview) {
        this.camera.position.set(0.2, 2.4, 6);
        this.camera.lookAt(0, 1.9, -25);
        this.camera.rotation.z = 0;
      }

      const fog = this.scene.fog as THREE.Fog;
      fog.color.set(this.office.visible ? '#bdc7c7' : '#c2dfed');
      fog.near = this.office.visible ? 28 : 42;
      fog.far = this.office.visible ? 90 : 125;
      (this.scene.background as THREE.Color).copy(fog.color);
    }

    this.renderer.render(this.scene, this.camera);
    this.rendered++;

    if (now - this.lastStats > 1000) {
      this.renderer.domElement.dataset.drawCalls = String(this.renderer.info.render.calls);
      this.renderer.domElement.dataset.scene = this.view;
      this.lastStats = now;
    }
    if (this.qualityCheck === 0) this.qualityCheck = now;
    if (now - this.qualityCheck > 5000) {
      const fps = (this.rendered * 1000) / (now - this.qualityCheck);
      if (fps < 35 && this.renderer.getPixelRatio() > 1) {
        this.renderer.setPixelRatio(1);
        this.resize(this.width, this.height);
      }
      this.rendered = 0;
      this.qualityCheck = now;
    }
  }

  // Full articulated skeletal animation for running, parkour jump, baseball slide, and guard lunges
  private animatePerson(
    person: Person,
    time: number,
    pace: number,
    running: boolean,
    jump: number,
    slide: boolean,
    isGuard: boolean,
    danger = 0
  ) {
    if (slide) {
      // Baseball street slide pose
      person.body.position.y = 0.22;
      person.body.scale.set(1, 0.85, 1);
      person.body.rotation.x = -0.65;
      person.head.rotation.x = 0.45;

      // Front leg extended straight out
      person.leftLeg.rotation.set(1.4, 0, 0);
      person.leftShin.rotation.set(0, 0, 0);

      // Back leg tucked underneath
      person.rightLeg.rotation.set(0.3, 0.2, 0);
      person.rightShin.rotation.set(-1.4, 0, 0);

      // Arms skimming the ground to balance
      person.leftArm.rotation.set(-0.5, 0, -0.4);
      person.leftForearm.rotation.set(0.4, 0, 0);
      person.rightArm.rotation.set(0.4, 0, 0.4);
      person.rightForearm.rotation.set(0.3, 0, 0);

      // Elongated slide contact shadow
      person.shadow.scale.set(1.15, 1.55, 1);
      (person.shadow.material as THREE.MeshBasicMaterial).opacity = 0.7;
      return;
    }

    if (jump > 0) {
      // Parkour vault jump pose
      person.body.position.y = jump * 1.55;
      person.body.scale.set(1, 1, 1);
      person.body.rotation.x = -0.22;
      person.head.rotation.x = 0.15;

      // Knees pulled up tight to clear barriers
      person.leftLeg.rotation.set(1.1, 0, 0.1);
      person.leftShin.rotation.set(-1.35, 0, 0);

      person.rightLeg.rotation.set(0.85, 0, -0.1);
      person.rightShin.rotation.set(-1.15, 0, 0);

      // Arms flared back for balance
      person.leftArm.rotation.set(-0.7, 0, -0.4);
      person.leftForearm.rotation.set(0.75, 0, 0);
      person.rightArm.rotation.set(-0.7, 0, 0.4);
      person.rightForearm.rotation.set(0.75, 0, 0);

      // Shadow scales down and fades as character jumps high
      const shadowScale = Math.max(0.32, 1.0 - jump * 0.48);
      person.shadow.scale.set(shadowScale, shadowScale, 1);
      (person.shadow.material as THREE.MeshBasicMaterial).opacity = Math.max(0.18, 0.65 - jump * 0.52);
      return;
    }

    // Athletic running cycle
    person.body.scale.set(1, 1, 1);
    const speedRatio = Math.min(pace, 2.2);
    const cycle = running ? time * 14.5 * speedRatio : 0;
    const bounce = running ? Math.abs(Math.sin(cycle)) * 0.065 : 0;
    person.body.position.y = bounce;

    person.body.rotation.x = running ? -0.16 - (speedRatio - 1) * 0.05 : 0;
    person.body.rotation.y = running ? Math.sin(cycle) * 0.08 : 0;
    person.head.rotation.x = running ? 0.12 : 0;

    const thighSwing = running ? Math.sin(cycle) * 0.88 : 0;
    person.leftLeg.rotation.set(thighSwing, 0, 0);
    person.rightLeg.rotation.set(-thighSwing, 0, 0);

    // Knee bends backwards when foot kicks up behind
    person.leftShin.rotation.set(thighSwing < 0 ? -Math.abs(thighSwing) * 1.35 : 0, 0, 0);
    person.rightShin.rotation.set(-thighSwing < 0 ? -Math.abs(-thighSwing) * 1.35 : 0, 0, 0);

    if (isGuard && danger >= 2) {
      // Guard lunges with an aggressive grab on last life!
      person.leftArm.rotation.set(-thighSwing * 0.8, 0, 0);
      person.leftForearm.rotation.set(0.6, 0, 0);
      person.rightArm.rotation.set(1.55 + Math.sin(time * 8) * 0.25, 0, -0.15);
      person.rightForearm.rotation.set(0.3, 0, 0);
      person.body.rotation.x = -0.32;
    } else {
      person.leftArm.rotation.set(-thighSwing * 0.82, 0, 0);
      person.leftForearm.rotation.set(0.55 + Math.abs(thighSwing) * 0.35, 0, 0);
      person.rightArm.rotation.set(thighSwing * 0.82, 0, 0);
      person.rightForearm.rotation.set(0.55 + Math.abs(thighSwing) * 0.35, 0, 0);
    }

    // Floor shadow
    person.shadow.scale.set(1, 1, 1);
    (person.shadow.material as THREE.MeshBasicMaterial).opacity = 0.65;
  }
}
