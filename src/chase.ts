export const CATCH_REVEAL_MS = 800;
export const INITIAL_CHASE_GAP = 8;
export function chaseTarget(lives: number) {
  return lives >= 3 ? INITIAL_CHASE_GAP : lives === 2 ? 4.2 : lives === 1 ? 2.1 : 0.55;
}
export function advanceChase(gap: number, lives: number, dt: number, paused = false) {
  if (paused) return gap;
  const target = chaseTarget(lives);
  return target + (gap - target) * Math.exp(-7 * Math.max(0, Math.min(dt, 0.05)));
}
