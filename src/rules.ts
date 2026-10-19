export const BASE_SPEED = 18;
export const ACCELERATION = 0.2;
export const MAX_SPEED = 63;
export const MAX_RUN_SECONDS = 600;
export const OBSTACLE_HEIGHTS={guardrail:1.05,mine:.95,cone:1.05,firewall:1.25,redBarrier:1,whiteBarrier:1,pylon:1.05,boo:1.05,bullet:1,cheep:1,roadBump:.85,wall:1.05,ramp:1.05} as const;
export const MAP_HAZARDS={office:['guardrail','mine','firewall'],outdoor:['redBarrier','whiteBarrier','pylon'],suburban:['cheep','bullet','boo'],racing:['roadBump','wall','ramp']} as const;
export type RunMap=keyof typeof MAP_HAZARDS;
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
export interface Entity { id: number; lane: number; z: number; kind: ObstacleKind; checked: boolean; collected?: boolean }
export interface RunState {
  route:RunMap; lastSafeLane:number; waveCount:number; elapsed: number; distance: number; coins: number; lives: number; lane: number;
  visualLane: number; jump: number; slide: number; invincible: number;
  entities: Entity[]; spawnIn: number; nextId: number; ended: boolean;
}
export function speedAt(seconds: number) { return Math.min(MAX_SPEED, BASE_SPEED + Math.max(0, seconds) * ACCELERATION); }
export function distanceAt(seconds: number) {
  const t = Math.max(0, seconds), ramp = (MAX_SPEED - BASE_SPEED) / ACCELERATION;
  const r = Math.min(t, ramp);
  return BASE_SPEED * r + 0.5 * ACCELERATION * r * r + Math.max(0, t - ramp) * MAX_SPEED;
}
export function scoreFor(distance: number, coins: number) { return Math.floor(distance * 2) + coins * 50; }
export function freshRun(route:RunMap='office'): RunState {
  return { route, lastSafeLane:1, waveCount:0, elapsed: 0, distance: 0, coins: 0, lives: 3, lane: 1, visualLane: 1,
    jump: 0, slide: 0, invincible: 0, entities: [], spawnIn: 0.8, nextId: 0, ended: false };
}
export function jumpHeight(jump: number) { return jump > 0 ? Math.sin((1 - jump / 0.9) * Math.PI) : 0; }
export function avoids(kind: ObstacleKind, jump: number, slide: number) {
  if(kind!=='coin'&&kind in SLIDE_CLEARANCE)return slide>0&&jump<=0;
  return kind === 'coin' || jumpHeight(jump)*1.55 > OBSTACLE_HEIGHTS[kind]+.08;
}
export function makeWave(state: RunState, random = Math.random): Entity[] {
  const stage=difficultyAt(state.elapsed),kinds=MAP_HAZARDS[state.route],wave:Entity[]=[];
  const pick=<T>(values:readonly T[])=>values[Math.min(values.length-1,Math.floor(Math.max(0,random())*values.length))];
  const forced=stage.forcedEvery>0&&(state.waveCount+1)%stage.forcedEvery===0;
  for(let row=0;row<stage.rows;row++){
    // Later chicanes move the clear path one lane at a time. Never require
    // two swipes at once, or mix a mandatory jump and slide in the same row.
    const neighbours=state.lastSafeLane===1?[0,2]:[1];
    const safe=stage.level>=3?pick(neighbours):Math.min(2,Math.floor(Math.max(0,random())*3));
    const z=125+distanceAt(state.elapsed+row*stage.gap)-distanceAt(state.elapsed);
    const actionRow=forced&&row===Math.floor(stage.rows/2);
    if(actionRow){
      const kind=pick(kinds);
      for(let lane=0;lane<3;lane++)wave.push({id:state.nextId++,lane,z,kind,checked:false});
      // Tokens resume on the next clear row, rather than luring players into a wall.
    }else{
      const blocked=[0,1,2].filter(lane=>lane!==safe);
      if(stage.density<2&&random()>stage.density-1)blocked.splice(Math.floor(random()*blocked.length),1);
      for(const lane of blocked)wave.push({id:state.nextId++,lane,z,kind:pick(kinds),checked:false});
      for(let i=0;i<6;i++)wave.push({id:state.nextId++,lane:safe,z:z+i*3.2,kind:'coin',checked:false});
    }
    state.lastSafeLane=safe;
  }
  state.waveCount++;

  return wave;
}
export function stepRun(state: RunState, dt: number, random = Math.random): { hit: boolean; collected: boolean; missedCoin:boolean } {
  if (state.ended) return { hit: false, collected: false, missedCoin:false };
  dt = Math.min(Math.max(dt, 0), 0.05);
  const previous = state.elapsed;
  state.elapsed = Math.min(MAX_RUN_SECONDS, state.elapsed + dt);
  const delta = distanceAt(state.elapsed) - distanceAt(previous);
  state.distance += delta;
  state.visualLane += (state.lane - state.visualLane) * Math.min(1, dt * 22);
  state.jump = Math.max(0, state.jump - dt);
  state.slide = Math.max(0, state.slide - dt);
  state.invincible = Math.max(0, state.invincible - dt);
  state.spawnIn -= dt;
  if (state.spawnIn <= 0) {
    state.entities.push(...makeWave(state, random));
    state.spawnIn += waveInterval(state.elapsed);
  }
  let hit = false, collected = false, missedCoin=false;
  for (const entity of state.entities) {
    const before = entity.z;
    entity.z -= delta;
    if (!entity.checked && before > 6 && entity.z <= 6) {
      entity.checked = true;
      const contactWidth=entity.kind==='coin'?.32:(OBSTACLE_WIDTHS[entity.kind]/2+.2)/1.6;
      if (Math.abs(entity.lane - state.visualLane) < contactWidth) {
        if (entity.kind === 'coin' && jumpHeight(state.jump) * 1.55 <= 1) { state.coins++; entity.collected = true; collected = true; }
        else if (state.invincible <= 0 && !avoids(entity.kind, state.jump, state.slide)) {
          state.lives--; state.invincible = 1.5; hit = true;
        }
      }
      if(entity.kind==='coin'&&!entity.collected)missedCoin=true;
    }
  }
  state.entities = state.entities.filter(e => e.z > -8 && !e.collected);
  state.ended = state.lives <= 0 || state.elapsed >= MAX_RUN_SECONDS;
  return { hit, collected, missedCoin };
}
