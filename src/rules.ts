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
export interface Entity { id: number; lane: number; z: number; kind: ObstacleKind; checked: boolean; collected?: boolean }
export interface RunState {
  route:RunMap; elapsed: number; distance: number; coins: number; lives: number; lane: number;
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
  return { route, elapsed: 0, distance: 0, coins: 0, lives: 3, lane: 1, visualLane: 1,
    jump: 0, slide: 0, invincible: 0, entities: [], spawnIn: 0.8, nextId: 0, ended: false };
}
export function jumpHeight(jump: number) { return jump > 0 ? Math.sin((1 - jump / 0.9) * Math.PI) : 0; }
export function avoids(kind: ObstacleKind, jump: number, slide: number) {
  if(kind!=='coin'&&kind in SLIDE_CLEARANCE)return slide>0&&jump<=0;
  return kind === 'coin' || jumpHeight(jump)*1.55 > OBSTACLE_HEIGHTS[kind]+.08;
}
export function makeWave(state: RunState, random = Math.random): Entity[] {
  const safe = Math.floor(random() * 3);
  const kinds = MAP_HAZARDS[state.route];
  const wave: Entity[] = [];
  for (let lane = 0; lane < 3; lane++) {
    if (lane !== safe && random() > 0.28) {
      wave.push({ id: state.nextId++, lane, z: 125, kind: kinds[Math.floor(random() * kinds.length)], checked: false });
    }
  }
  for (let i = 0; i < 6; i++) wave.push({ id: state.nextId++, lane: safe, z: 125 + i * 4, kind: 'coin', checked: false });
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
    state.spawnIn = Math.max(0.95, 1.7 - state.elapsed * 0.006);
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
