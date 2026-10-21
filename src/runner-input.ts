import type {MoveAction} from './rules.ts';
export function keyboardMove(key:string):MoveAction|undefined{return ({arrowleft:'left',a:'left',arrowright:'right',d:'right',arrowup:'jump',w:'jump',arrowdown:'slide',s:'slide'} as Record<string,MoveAction>)[key.toLowerCase()];}
/** A swipe fires as soon as it crosses the threshold, once per gesture. */
export function bindSwipeControls(canvas:HTMLCanvasElement,enabled:()=>boolean,input:(action:MoveAction)=>void){
 let touch:{x:number;y:number;fired:boolean}|null=null;
 const move=(event:PointerEvent)=>{
  if(!touch||touch.fired||!enabled())return;
  const dx=event.clientX-touch.x,dy=event.clientY-touch.y;if(Math.max(Math.abs(dx),Math.abs(dy))<16)return;
  touch.fired=true;input(Math.abs(dx)>Math.abs(dy)?dx<0?'left':'right':dy<0?'jump':'slide');
 };
 canvas.addEventListener('pointerdown',event=>{if(!enabled())return;touch={x:event.clientX,y:event.clientY,fired:false};try{canvas.setPointerCapture(event.pointerId);}catch{}});
 canvas.addEventListener('pointermove',move);
 canvas.addEventListener('pointerup',event=>{move(event);touch=null;});
 for(const name of ['pointercancel','lostpointercapture'])canvas.addEventListener(name,()=>{touch=null;});
}
