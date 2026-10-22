export const BASE_SPEED = 18;
export const ACCELERATION = 0.2;
export const MAX_SPEED = 63;
export const MAX_RUN_SECONDS = 600;
export const OBSTACLE_HEIGHTS={guardrail:1.05,mine:.95,cone:1.05,firewall:1.25,redBarrier:1,whiteBarrier:1,pylon:1.05,boo:1.05,bullet:1,cheep:1,roadBump:.85,wall:1.05,ramp:1.05} as const;
export const MAP_HAZARDS={office:['guardrail','mine','firewall'],outdoor:['redBarrier','whiteBarrier','pylon'],suburban:['cheep','bullet','boo'],racing:['roadBump','wall','ramp']} as const;
export type RunMap=keyof typeof MAP_HAZARDS;
export const LANE_WIDTH=1.6;
export function laneCount(route:RunMap){return route==='racing'?5:3;}
export function laneCenter(route:RunMap){return (laneCount(route)-1)/2;}
export function laneX(route:RunMap,lane:number){return (lane-laneCenter(route))*LANE_WIDTH;}
export const HAZARD_NAMES={guardrail:'Guardrail',mine:'Space Mine',cone:'Traffic Cone',firewall:'Laser Firewall',redBarrier:'Red Barrier',whiteBarrier:'Overhead Barrier',pylon:'Racing Pylon',boo:'Boo',bullet:'Bullet Bill',cheep:'Cheep Cheep',roadBump:'Speed Bump',wall:'Track Wall',ramp:'Low Track Gate'} as const;
export const OBSTACLE_WIDTHS={guardrail:1.45,mine:.95,cone:.75,firewall:1.45,redBarrier:1.4,whiteBarrier:1.4,pylon:.8,boo:1.1,bullet:1.3,cheep:1.1,roadBump:1.4,wall:1.45,ramp:1.4} as const;
export const SLIDE_CLEARANCE:Partial<Record<keyof typeof OBSTACLE_HEIGHTS,number>>={firewall:.9,whiteBarrier:.95,bullet:1,ramp:.95};
export function hazardInstruction(kind:keyof typeof OBSTACLE_HEIGHTS){return kind in SLIDE_CLEARANCE?'SLIDE OR DODGE':'JUMP OR DODGE';}
export type ObstacleKind = keyof typeof OBSTACLE_HEIGHTS | 'coin';
export const DIFFICULTY_STAGES=[
  {at:0,level:1,name:'WARMUP',rows:1,gap:2.4,density:1,forcedEvery:0},
  {at:20,level:2,name:'BUILDUP',rows:1,gap:1.65,density:1.65,forcedEvery:0},
  {at:45,level:3,name:'RUSH',rows:2,gap:.85,density:2,forcedEvery:0},
  {at:90,level:4,name:'EXPERT',rows:3,gap:.74,density:2,forcedEvery:3},
  {at:150,level:5,name:'EXTREME',rows:3,gap:.64,density:2,forcedEvery:2},
  {at:225,level:6,name:'RELENTLESS',rows:4,gap:.56,density:2,forcedEvery:1},
  {at:330,level:7,name:'OVERDRIVE',rows:5,gap:.51,density:2,forcedEvery:1},
  {at:450,level:8,name:'FINAL FORM',rows:5,gap:.47,density:2,forcedEvery:1}
] as const;
export function difficultyAt(seconds:number){
  for(let i=DIFFICULTY_STAGES.length-1;i>=0;i--)if(seconds>=DIFFICULTY_STAGES[i].at)return DIFFICULTY_STAGES[i];
  return DIFFICULTY_STAGES[0];
}
export function waveInterval(seconds:number){const stage=difficultyAt(seconds);return stage.rows*stage.gap;}
export type RunnerCharacter='leonard'|'ninja'|'james'|'swat'|'civic';
export const ABILITIES={
  leonard:{name:'Second Wind',description:'Restore one heart · once per run',cooldown:0},
  ninja:{name:'Shuriken',description:'Throw three shuriken down your lane · 30s cooldown',cooldown:30},
  james:{name:'Ghost Mode',description:'Pass through obstacles for 4s · 35s cooldown',cooldown:35},
  swat:{name:'Armour',description:'Absorb one hit · automatically recharges in 40s',cooldown:40},
  civic:{name:'Pit Stop',description:'Repair one heart · once per run',cooldown:0}
} as const;
export type PowerupKind='heart'|'shield'|'magnet'|'double';
export const POWERUPS={heart:{name:'+1 HEART',duration:0},shield:{name:'SHIELD',duration:12},magnet:{name:'COIN MAGNET',duration:8},double:{name:'DOUBLE COINS',duration:8}} as const;
/** A modest recovery boost: 28% instead of 20%, at the existing pickup cadence. */
export function pickupKind(lives:number,roll:number,healingSkips=0):PowerupKind{
  const r=Math.max(0,Math.min(.999,roll));
  if(lives<3&&(lives===1||healingSkips>=1||r<.28))return 'heart';
  if(r<.4)return 'shield';
  return r<.7?'magnet':'double';
}
export interface Pickup {id:number;lane:number;z:number;kind:PowerupKind}
export interface Shot {id:number;lane:number;z:number;height?:number}
export interface Entity { id: number; lane: number; z: number; kind: ObstacleKind; checked: boolean; collected?: boolean }
export interface RunState {
  route:RunMap; lastSafeLane:number; waveCount:number; elapsed: number; distance: number; coins: number; lives: number; lane: number;
  visualLane: number; jump: number; slide: number; jumpBuffer:number; moveSerial:number; invincible: number;
  character:RunnerCharacter; cooldown:number; abilityUsed:boolean; ghost:number; armour:boolean;
  shield:number; magnet:number; double:number; pickups:Pickup[]; pickupIn:number; healingSkips:number;
  shots:Shot[]; throwsLeft:number; throwIn:number; effectFlash:number;
  entities: Entity[]; spawnIn: number; nextId: number; ended: boolean;
}
export function speedAt(seconds: number) { return Math.min(MAX_SPEED, BASE_SPEED + Math.max(0, seconds) * ACCELERATION); }
export function distanceAt(seconds: number) {
  const t = Math.max(0, seconds), ramp = (MAX_SPEED - BASE_SPEED) / ACCELERATION;
  const r = Math.min(t, ramp);
  return BASE_SPEED * r + 0.5 * ACCELERATION * r * r + Math.max(0, t - ramp) * MAX_SPEED;
}
export function scoreFor(distance: number, coins: number) { return Math.floor(distance * 2) + coins * 50; }
export function freshRun(route:RunMap='office',character:RunnerCharacter='leonard'): RunState {
  const center=laneCenter(route);
  return { route, lastSafeLane:center, waveCount:0, elapsed: 0, distance: 0, coins: 0, lives: 3, lane: center, visualLane: center,
    character,cooldown:0,abilityUsed:false,ghost:0,armour:character==='swat',shield:0,magnet:0,double:0,pickups:[],pickupIn:18,healingSkips:0,shots:[],throwsLeft:0,throwIn:0,effectFlash:0,
    jump: 0, slide: 0, jumpBuffer:0, moveSerial:0, invincible: 0, entities: [], spawnIn: 0.8, nextId: 0, ended: false };
}
export const JUMP_CLOCK=.9,SLIDE_CLOCK=.75;
export function movementRates(seconds:number){const jump=Math.min(2.25,1.25+(speedAt(seconds)/BASE_SPEED-1)*.4);return {jump,slide:jump*1.15};}
export function jumpHeight(jump:number){return jump>0?Math.pow(Math.max(0,Math.sin((1-Math.min(JUMP_CLOCK,jump)/JUMP_CLOCK)*Math.PI)),.65):0;}
type Movement=Pick<RunState,'jump'|'slide'|'jumpBuffer'|'moveSerial'|'elapsed'>;
export function advanceMovement(state:Movement,dt:number,at=state.elapsed){
 const rates=movementRates(at),before=state.jump;
 state.jump=Math.max(0,state.jump-dt*rates.jump);state.slide=Math.max(0,state.slide-dt*rates.slide);
 if(before>0&&state.jump===0&&state.jumpBuffer>0){const remaining=Math.max(0,dt-before/rates.jump);state.jump=Math.max(0,JUMP_CLOCK-remaining*rates.jump);state.jumpBuffer=0;state.moveSerial++;}
 else state.jumpBuffer=Math.max(0,state.jumpBuffer-dt);
 return state;
}
export type MoveAction='left'|'right'|'jump'|'slide';
export function requestMove(state:RunState,action:MoveAction){
 if(state.ended)return;
 if(action==='left')state.lane=Math.max(0,state.lane-1);
 if(action==='right')state.lane=Math.min(laneCount(state.route)-1,state.lane+1);
 if(action==='jump'){
  if(state.jump<=0){state.slide=0;state.jump=JUMP_CLOCK;state.jumpBuffer=0;state.moveSerial++;}
  else if(state.jump/movementRates(state.elapsed).jump<=.09)state.jumpBuffer=.12;
 }
 if(action==='slide'&&state.slide<=0){state.jump=0;state.jumpBuffer=0;state.slide=SLIDE_CLOCK;state.moveSerial++;}
}
export function avoids(kind: ObstacleKind, jump: number, slide: number) {
  if(kind!=='coin'&&kind in SLIDE_CLEARANCE)return slide>0&&jump<=0;
  return kind === 'coin' || jumpHeight(jump)*1.55 > OBSTACLE_HEIGHTS[kind]+.08;
}
export function makeWave(state: RunState, random = Math.random): Entity[] {
  const stage=difficultyAt(state.elapsed),kinds=MAP_HAZARDS[state.route],wave:Entity[]=[],count=laneCount(state.route);
  const lanes=Array.from({length:count},(_,i)=>i);
  const pick=<T>(values:readonly T[])=>values[Math.min(values.length-1,Math.floor(Math.max(0,random())*values.length))];
  const forced=stage.forcedEvery>0&&(state.waveCount+1)%stage.forcedEvery===0;
  for(let row=0;row<stage.rows;row++){
    // Later chicanes move the clear path one lane at a time. Never require
    // two swipes at once, or mix a mandatory jump and slide in the same row.
    const neighbours=lanes.filter(lane=>Math.abs(lane-state.lastSafeLane)===1);
    const safe=stage.level>=3?pick(neighbours):Math.min(count-1,Math.floor(Math.max(0,random())*count));
    const z=125+distanceAt(state.elapsed+row*stage.gap)-distanceAt(state.elapsed);
    const actionRow=forced&&row===Math.floor(stage.rows/2);
    if(actionRow){
      const kind=pick(kinds);
      for(const lane of lanes)wave.push({id:state.nextId++,lane,z,kind,checked:false});
      // Tokens resume on the next clear row, rather than luring players into a wall.
    }else{
      const blocked=lanes.filter(lane=>lane!==safe);
      const target=stage.density<2?(random()>stage.density-1?1:2):count-1;
      while(blocked.length>target)blocked.splice(Math.min(blocked.length-1,Math.max(0,Math.floor(random()*blocked.length))),1);
      for(const lane of blocked)wave.push({id:state.nextId++,lane,z,kind:pick(kinds),checked:false});
      for(let i=0;i<6;i++)wave.push({id:state.nextId++,lane:safe,z:z+i*3.2,kind:'coin',checked:false});
    }
    state.lastSafeLane=safe;
  }
  state.waveCount++;

  return wave;
}
/** Coins can be doubled; keep the same conservative physical density bound. */
export function maxCoinsForDistance(distance:number){return (Math.floor(distance/3)+3)*2;}
export function activateAbility(state:RunState){
  if(state.ended||state.cooldown>0)return false;
  if(state.character==='swat')return false; // Passive protection, no wasted activation.
  if(state.character==='leonard'||state.character==='civic'){
    if(state.abilityUsed||state.lives>=3)return false;
    state.lives=Math.min(3,state.lives+1);state.abilityUsed=true;
  }else if(state.character==='james')state.ghost=4;
  else {state.throwsLeft=3;state.throwIn=0;}
  state.cooldown=ABILITIES[state.character].cooldown;state.effectFlash=.4;return true;
}
export function applyPowerup(state:RunState,kind:PowerupKind){
  if(kind==='heart')state.lives=Math.min(3,state.lives+1);
  else state[kind]=POWERUPS[kind].duration; // Refresh, never stack durations.
  state.effectFlash=.4;
}
export interface RunEvents {hit:boolean;collected:boolean;missedCoin:boolean;pickup:PowerupKind|null;blocked:boolean;destroyed:boolean;thrown:boolean;expired:boolean}
export function stepRun(state: RunState, dt: number, random = Math.random):RunEvents {
  const events:RunEvents={hit:false,collected:false,missedCoin:false,pickup:null,blocked:false,destroyed:false,thrown:false,expired:false};
  if (state.ended) return events;
  dt = Math.min(Math.max(dt, 0), 0.05);
  const previous = state.elapsed;
  const movementBefore={jump:state.jump,slide:state.slide,jumpBuffer:state.jumpBuffer,moveSerial:state.moveSerial,elapsed:previous};
  const poseAt=(oldZ:number)=>advanceMovement({...movementBefore},Math.min(dt,Math.max(0,(oldZ-6)/Math.max(.00001,delta)*dt)),previous);
  state.elapsed = Math.min(MAX_RUN_SECONDS, state.elapsed + dt);
  const delta = distanceAt(state.elapsed) - distanceAt(previous);
  state.distance += delta;
  state.visualLane += (state.lane - state.visualLane) * Math.min(1, dt * 22);
  advanceMovement(state,dt,previous);
  for(const key of ['invincible','cooldown','ghost','shield','magnet','double','effectFlash'] as const){
    const before=state[key];state[key]=Math.max(0,before-dt);
    if(before>0&&state[key]===0&&['ghost','shield','magnet','double'].includes(key))events.expired=true;
  }
  if(state.character==='swat'&&!state.armour&&state.cooldown===0)state.armour=true;
  if(state.lives>=3)state.healingSkips=0;
  state.spawnIn -= dt;state.pickupIn-=dt;
  if (state.spawnIn <= 0) {
    const wave=makeWave(state, random);state.entities.push(...wave);
    state.spawnIn += waveInterval(state.elapsed);
    if(state.pickupIn<=0){
      // Place a pickup on a known clear lane, a little before a real row.
      const coin=wave.find(e=>e.kind==='coin');
      if(coin){
        const r=Math.max(0,Math.min(.999,random()));
        // Prioritize critical health, or offer healing after one injured non-healing slot.
        // Existing warmup, spacing and clear-lane placement stay unchanged.
        const kind=pickupKind(state.lives,r,state.healingSkips);
        state.healingSkips=state.lives<3&&kind!=='heart'?state.healingSkips+1:0;
        state.pickups.push({id:state.nextId++,lane:coin.lane,z:coin.z-10,kind});
        state.pickupIn=24+random()*10;
      }
    }
  }
  for(const item of state.pickups){
    const before=item.z;item.z-=delta;
    if(before>6&&item.z<=6&&Math.abs(item.lane-state.visualLane)<.38&&jumpHeight(poseAt(before).jump)*1.55<=1){
      applyPowerup(state,item.kind);events.pickup=item.kind;item.z=-99;
    }
  }
  state.pickups=state.pickups.filter(item=>item.z>0);
  if(state.throwsLeft>0){
    state.throwIn-=dt;
    if(state.throwIn<=0){state.shots.push({id:state.nextId++,lane:state.lane,z:6,height:jumpHeight(state.jump)*1.55+(state.slide>0?.55:1)});state.throwsLeft--;state.throwIn=.6;events.thrown=true;}
  }
  for(const entity of state.entities)entity.z-=delta;
  for(const shot of state.shots){
    const before=shot.z;shot.z+=120*dt;
    const target=state.entities.filter(e=>e.kind!=='coin'&&!e.checked&&!e.collected&&e.lane===shot.lane&&e.z>=before-delta&&e.z<=shot.z+1).sort((a,b)=>a.z-b.z)[0];
    if(target){target.collected=true;shot.z=999;events.destroyed=true;state.effectFlash=.3;}
  }
  state.shots=state.shots.filter(shot=>shot.z<125);
  for (const entity of state.entities) {
    if(entity.collected)continue;
    // Magnet collects only coins in a local radius; every other pickup needs contact.
    if(entity.kind==='coin'&&!entity.checked&&state.magnet>0&&entity.z>5&&entity.z<22&&Math.abs(entity.lane-state.visualLane)<=1.15){
      state.coins+=state.double>0?2:1;entity.collected=true;events.collected=true;continue;
    }
    if (!entity.checked && entity.z+delta > 6 && entity.z <= 6) {
      const contactPose=poseAt(entity.z+delta);
      entity.checked = true;
      const contactWidth=entity.kind==='coin'?.32:(OBSTACLE_WIDTHS[entity.kind]/2+.2)/1.6;
      if (Math.abs(entity.lane - state.visualLane) < contactWidth) {
        if(entity.kind==='coin'){
          if(jumpHeight(contactPose.jump)*1.55<=1){state.coins+=state.double>0?2:1;entity.collected=true;events.collected=true;}
        }else if(state.invincible<=0&&state.ghost<=0&&!avoids(entity.kind,contactPose.jump,contactPose.slide)){
          if(state.shield>0){state.shield=0;events.blocked=true;}
          else if(state.armour){state.armour=false;state.cooldown=40;events.blocked=true;}
          else {state.lives--;events.hit=true;}
          state.invincible=1.5;state.effectFlash=.4;
        }
      }
      if(entity.kind==='coin'&&!entity.collected)events.missedCoin=true;
    }
  }
  state.entities = state.entities.filter(e => e.z > -8 && !e.collected);
  state.ended = state.lives <= 0 || state.elapsed >= MAX_RUN_SECONDS;
  return events;
}
