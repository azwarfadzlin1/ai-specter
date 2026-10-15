import { AnimationClip, Group, type AnimationAction, type AnimationMixer } from 'three';
import { ACTIVE_RUNNER } from './model-config.ts';

// All runners face +Z in model space. The gameplay container alone turns to -Z.
export const RUNNER_FORWARD_YAW = Math.PI;
export const LEONARD_URL = ACTIVE_RUNNER.url;
export type RunnerAction = 'run' | 'jump' | 'flip' | 'slide' | 'hit';
export interface RiggedRunner {
  group: Group;
  mixer: AnimationMixer;
  actions: Partial<Record<RunnerAction, AnimationAction>>;
  currentAction: RunnerAction;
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

export function updateRunnerAnimation(runner: RiggedRunner, desired: RunnerAction, dt: number, moving: boolean, pace: number) {
  if (!moving) return;
  const run = runner.actions.run;
  if (run) run.setEffectiveTimeScale(0.82 + (pace - 1) * 0.18);
  const to = runner.actions[desired];
  if (desired !== runner.currentAction && to) {
    const from = runner.actions[runner.currentAction];
    to.reset().setEffectiveWeight(1).play();
    if (from) from.crossFadeTo(to, 0.1, false);
    runner.currentAction = desired;
  }
  runner.mixer.update(dt);
}
