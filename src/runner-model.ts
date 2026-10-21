import {movementRates,JUMP_CLOCK,SLIDE_CLOCK} from './rules.ts';
import { AnimationClip, Group, type AnimationAction, type AnimationMixer } from 'three';
import { ACTIVE_RUNNER } from './model-config.ts';

// All runners face +Z in model space. The gameplay container alone turns to -Z.
export const RUNNER_FORWARD_YAW = Math.PI;
export const LEONARD_URL = ACTIVE_RUNNER.url;
export type RunnerAction = 'run' | 'jump' | 'flip' | 'slide' | 'hit';
export interface RiggedRunner {
  vehicle?:boolean;
  group: Group;
  mixer: AnimationMixer;
  actions: Partial<Record<RunnerAction, AnimationAction>>;
  currentAction: RunnerAction;
  actionSerial?:number;
}

export function prepareRunnerClip(source: AnimationClip, name: RunnerAction | 'crawl'): AnimationClip {
  const clip = source.clone();
  clip.name = name;
  for (const track of clip.tracks) {
    if (!/hips\.position$/i.test(track.name)) continue;
    const values = track.values;
    const [x, y, z] = values;
    for (let i = 0; i < values.length; i += 3) {
      values[i] = x;
      values[i + 2] = z;
      // Gameplay supplies the jump arc. Keep the pose without adding a second arc.
      if (name === 'jump' || name === 'flip') values[i + 1] = y;
    }
  }
  return clip;
}

export function updateRunnerAnimation(runner:RiggedRunner,desired:RunnerAction,dt:number,moving:boolean,pace:number,timing?:{jump:number;slide:number;serial:number;elapsed:number}){
 if(!moving)return;
 const run=runner.actions.run;if(run)run.setEffectiveTimeScale(Math.min(1.8,.95+(pace-1)*.28));
 const to=runner.actions[desired],movement=desired==='jump'||desired==='flip'||desired==='slide';
 const retrigger=movement&&timing&&runner.actionSerial!==timing.serial;
 if(to&&(desired!==runner.currentAction||retrigger)){
  const from=runner.actions[runner.currentAction];to.reset().setEffectiveWeight(1).play();
  if(from&&from!==to)from.crossFadeTo(to,Math.max(.025,.055/Math.max(1,pace)),false);
  runner.currentAction=desired;runner.actionSerial=timing?.serial;
 }
 if(to&&movement){const rates=movementRates(timing?.elapsed??Math.max(0,(pace-1)*90)),clock=desired==='slide'?SLIDE_CLOCK:JUMP_CLOCK,rate=desired==='slide'?rates.slide:rates.jump;to.setEffectiveTimeScale(to.getClip().duration/(clock/rate));}
 runner.mixer.update(dt);
 // Bind the pose to the same normalized action clock used by collision checks.
 if(to&&movement&&timing){const clock=desired==='slide'?SLIDE_CLOCK:JUMP_CLOCK,remaining=desired==='slide'?timing.slide:timing.jump;to.time=Math.max(0,Math.min(to.getClip().duration-.001,(1-remaining/clock)*to.getClip().duration));runner.mixer.update(0);}
}
