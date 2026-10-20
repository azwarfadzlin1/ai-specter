export const CATCH_REVEAL_MS = 2200;
export const INITIAL_CHASE_GAP = 8;
export function chaseTarget(lives: number) {
  return lives >= 3 ? INITIAL_CHASE_GAP : lives === 2 ? 4.2 : lives === 1 ? 2.1 : 0.55;
}
export function advanceChase(gap: number, lives: number, dt: number, paused = false) {
  if (paused) return gap;
  const target = chaseTarget(lives);
  return target + (gap - target) * Math.exp(-7 * Math.max(0, Math.min(dt, 0.05)));
}


/** A cartoon fall, lunge and three bites, ending before the score overlay. */
export function catchPose(seconds:number){
  const t=Math.max(0,Math.min(CATCH_REVEAL_MS/1000,seconds));
  const smooth=(v:number)=>{const x=Math.max(0,Math.min(1,v));return x*x*(3-2*x);};
  const fall=smooth(t/.65),lunge=smooth((t-.35)/.55),consume=smooth((t-1.45)/.55);
  const biting=t>=.95&&t<1.95,bite=biting?.5+.5*Math.sin((t-.95)*Math.PI*6):0;
  return {fall,lunge,consume,runnerPitch:-fall*1.45,runnerScale:1-consume*.96,runnerZ:-.35*fall+.35*consume,
    monsterLift:Math.sin(lunge*Math.PI)*.24+bite*.06,monsterPitch:-lunge*.12+bite*.08,jaw:biting?.12+bite*.4:0,visible:consume<.99};
}
