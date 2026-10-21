import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {GameAudio,SOUND_ASSETS,THEME_VOLUME,RUN_VOLUME} from '../src/game-audio.ts';

function fixture(enabled=true,read=async (_url:string)=>new ArrayBuffer(1)) {
  const sources:any[]=[],oscillators:any[]=[];
  const context={state:'running',currentTime:0,resumed:0,destination:{},
    resume(){this.resumed++;return Promise.resolve();},
    createGain:()=>({gain:{value:1,cancelScheduledValues(){},setValueAtTime(){},linearRampToValueAtTime(){},exponentialRampToValueAtTime(){}},connect(){},disconnect(){}}),
    decodeAudioData:async(bytes:ArrayBuffer)=>({duration:60,tag:new Uint8Array(bytes)[0]}),
    createOscillator:()=>{const oscillator={type:'sine',frequency:{setValueAtTime(){}},stopped:false,onended:null as null|(()=>void),connect(){},disconnect(){},start(){},stop(at?:number){if(at===undefined){this.stopped=true;this.onended?.();}}};oscillators.push(oscillator);return oscillator;},
    createBufferSource:()=>{
      const source={buffer:null,loop:false,playbackRate:{value:1},stopped:false,starts:[] as number[][],onended:null as null|(()=>void),
        connect(){},disconnect(){},start(...args:number[]){this.starts.push(args);},stop(){this.stopped=true;this.onended?.();}};
      sources.push(source);return source;
    }
  };
  const errors:string[]=[];
  const audio=new GameAudio(enabled,message=>errors.push(message),()=>context as unknown as AudioContext,read);
  return {audio,context,sources,errors,oscillators};
}

const soundTag=(name:keyof typeof SOUND_ASSETS)=>Object.keys(SOUND_ASSETS).indexOf(name)+1;
const taggedRead=async(url:string)=>new Uint8Array([Object.values(SOUND_ASSETS).indexOf(url as typeof SOUND_ASSETS[keyof typeof SOUND_ASSETS])+1]).buffer;

test('Civic loss plays crash then ending song, with menu music held until both finish',async()=>{
 const {audio,sources}=fixture(true,taggedRead);audio.menu();await audio.unlock();const home=sources[0].buffer;
 audio.start();audio.finish(true,'civic');audio.completeCatch();const crash=sources.at(-1);
 assert.equal(crash.buffer.tag,soundTag('carEnd'));audio.menu();const count=sources.length;
 assert.ok(sources.filter(s=>s.loop).every(s=>s.stopped));
 crash.onended();assert.equal(sources.length,count+1);const song=sources.at(-1);assert.equal(song.buffer.tag,soundTag('end'));assert.equal(song.loop,false);
 audio.menu();assert.equal(sources.length,count+1);song.onended();assert.equal(sources.at(-1).buffer,home);assert.equal(sources.at(-1).loop,true);
});

test('mute, hidden tabs and new runs cancel a pending crash-to-song transition',async()=>{
 for(const cancel of ['mute','hidden','restart']){
  const {audio,sources}=fixture(true,taggedRead);await audio.unlock();audio.start();audio.finish(true,'civic');audio.completeCatch();
  const crash=sources.at(-1);
  if(cancel==='mute')audio.setEnabled(false);else if(cancel==='hidden')audio.setVisible(false);else audio.start();
  const count=sources.length;crash.onended();assert.equal(sources.length,count,'cancelled crash cannot trigger a late ending song');
  assert.equal(sources.filter(s=>s.buffer.tag===soundTag('end')).length,0);
 }
});

test('Civic uses metal hits and its own loss cue; humans use bone cracks and the regular ending',async()=>{
 const {audio,sources}=fixture(true,taggedRead);await audio.unlock();audio.start();
 for(const character of ['leonard','james','ninja','swat']){audio.crash(character);assert.equal(sources.at(-1).buffer.tag,soundTag('bone'));}
 audio.crash('civic');const hit=sources.at(-1);assert.equal(hit.buffer.tag,soundTag('metal'));
 audio.finish(true,'civic');assert.equal(hit.stopped,false,'final impact survives the transition to capture');
 const count=sources.length;audio.completeCatch();assert.equal(sources.length,count+1);assert.equal(sources.at(-1).buffer.tag,soundTag('carEnd'));
 audio.completeCatch();assert.equal(sources.length,count+1,'loss sound plays once');
 audio.setEnabled(false);assert.ok(sources.every(s=>s.stopped));audio.setEnabled(true);
 audio.start();audio.finish(true,'leonard');audio.completeCatch();assert.equal(sources.at(-1).buffer.tag,soundTag('end'));
 audio.start();audio.finish(false,'civic');assert.equal(sources.at(-1).buffer.tag,soundTag('end'),'quitting or completing a run is not a car loss');
});

test('custom damage audio respects pause and visibility and falls back if uploads fail',async()=>{
 const {audio,sources}=fixture(true,async url=>{
  if([SOUND_ASSETS.bone,SOUND_ASSETS.metal,SOUND_ASSETS.carEnd].includes(url as any))throw new Error('offline');
  return taggedRead(url);
 });
 await audio.unlock();audio.start();
 audio.crash('civic');assert.equal(sources.at(-1).buffer.tag,soundTag('crash'));
 audio.crash('ninja');assert.equal(sources.at(-1).buffer.tag,soundTag('crash'));
 audio.pause();const count=sources.length;audio.crash('civic');assert.equal(sources.length,count);
 audio.resume();audio.setVisible(false);const hidden=sources.length;audio.crash('civic');assert.equal(sources.length,hidden);
 audio.setVisible(true);audio.finish(true,'civic');audio.completeCatch();assert.equal(sources.at(-1).buffer.tag,soundTag('end'));
 audio.start();audio.finish(true,'civic');audio.start();const restarted=sources.length;audio.completeCatch();assert.equal(sources.length,restarted,'new runs cancel an old pending loss cue');
});

test('music loops once, resumes at its paused position, and restarts from zero for another run',async()=>{
  const {audio,context,sources}=fixture();
  const loading=audio.unlock();assert.equal(context.resumed,1,'unlock must run inside the user gesture');
  await loading;assert.equal(sources.length,0);
  audio.start();audio.start();assert.equal(sources.length,1);assert.equal(sources[0].loop,true);
  context.currentTime=12;audio.pause();assert.equal(sources[0].stopped,true);
  context.currentTime=30;audio.resume();assert.deepEqual(sources[1].starts,[[0,12]]);
  audio.end();assert.equal(sources[1].stopped,true);
  audio.start();assert.deepEqual(sources[2].starts,[[0,0]]);
});

test('coin pickups overlap as separate effects; mute, pause, and end silence active effects',async()=>{
  const {audio,sources}=fixture();await audio.unlock();
  audio.coin();assert.equal(sources.length,0);
  audio.start();audio.coin();audio.coin();assert.equal(sources.length,3);
  audio.setEnabled(false);assert.ok(sources.every(s=>s.stopped));
  audio.coin();assert.equal(sources.length,3);
  audio.setEnabled(true);assert.equal(sources.length,4);
  audio.pause();audio.coin();assert.equal(sources.length,4);
  audio.resume();audio.coin();audio.end();assert.ok(sources.every(s=>s.stopped));
});

test('late downloads cannot start music after the run ends, and audio failures do not stop gameplay',async()=>{
  let finish!:()=>void;
  const pending=new Promise<void>(resolve=>{finish=resolve;});
  const {audio,sources}=fixture(true,async()=>{await pending;return new ArrayBuffer(1);});
  const loading=audio.unlock();audio.start();audio.end();finish();await loading;
  assert.equal(sources.length,0);
  const failed=fixture(true,async()=>{throw new Error('offline');});
  await failed.audio.unlock();failed.audio.start();
  assert.equal(failed.sources.length,0);assert.equal(failed.errors.length,Object.keys(SOUND_ASSETS).length);
});

test('the supplied sound files are packaged at their runtime URLs',()=>{
  for(const [name,url] of Object.entries(SOUND_ASSETS)){
    const bytes=readFileSync(new URL('../public'+url,import.meta.url));
    assert.ok(bytes.length>1000);
    if(name==='music'||name==='home'||name==='end')assert.equal(bytes.subarray(0,4).toString('hex'),'1a45dfa3','music must be WebM audio');
    else assert.ok(bytes.subarray(0,3).toString()==='ID3'||bytes[0]===255,'effect must be MP3');
  }
});

test('a final collision keeps its crash sound while ending music; mute still stops it',async()=>{
  const {audio,sources}=fixture();await audio.unlock();audio.start();audio.crash();
  audio.end(true);assert.equal(sources[0].stopped,true);assert.equal(sources[1].stopped,false);
  audio.crash();assert.equal(sources.length,2,'results screen cannot trigger another crash');
  audio.setEnabled(false);assert.equal(sources[1].stopped,true);
});

test('consecutive pickups keep their pitch streak beyond six coins; misses and gaps reset it',async()=>{
  const {audio,context,sources}=fixture();await audio.unlock();audio.start();
  const rates:number[]=[];
  for(let i=0;i<6;i++){context.currentTime=i*.2;audio.coin();rates.push(sources.at(-1).playbackRate.value);}
  assert.equal(rates[0],1);assert.equal(new Set(rates).size,6);
  assert.ok(rates.every((rate,i)=>i===0||rate>rates[i-1]));assert.ok(rates[5]<1.8);
  context.currentTime+=.2;audio.coin();assert.equal(sources.at(-1).playbackRate.value,rates[5]);
  audio.missCoin();context.currentTime+=.2;audio.coin();assert.equal(sources.at(-1).playbackRate.value,1);
  context.currentTime+=.2;audio.coin();assert.ok(sources.at(-1).playbackRate.value>1);
  context.currentTime+=1.1;audio.coin();assert.equal(sources.at(-1).playbackRate.value,1);
  context.currentTime+=.2;audio.coin();audio.crash();audio.coin();assert.equal(sources.at(-1).playbackRate.value,1);
});

test('ending a run stops its soundtrack, plays the end file once and retries start a fresh run loop',async()=>{
 const {audio,sources}=fixture();await audio.unlock();audio.start();audio.finish();
 assert.equal(sources[0].stopped,true);assert.equal(sources[1].loop,false);
 audio.finish();assert.equal(sources.length,2);audio.start();assert.equal(sources[1].stopped,true);assert.equal(sources[2].loop,true);
 audio.pause();audio.finish();assert.equal(sources.at(-1).loop,false);
});

test('power-up cues respect mute, pause and run lifetime, and cancel all scheduled voices',async()=>{
 const {audio,oscillators}=fixture();await audio.unlock();audio.power('heart');assert.equal(oscillators.length,0);
 audio.start();for(const kind of ['heart','shield','magnet','double','ability','thrown','destroyed','blocked','expired'])audio.power(kind);
 assert.equal(oscillators.length,6);audio.pause();assert.ok(oscillators.every(o=>o.stopped));
 const count=oscillators.length;audio.power('heart');assert.equal(oscillators.length,count);
 audio.resume();audio.power('shield');audio.setEnabled(false);assert.ok(oscillators.every(o=>o.stopped));
 audio.power('heart');assert.equal(oscillators.length,count);audio.setEnabled(true);audio.power('ability');audio.end();assert.ok(oscillators.every(o=>o.stopped));
});


test('home music is quiet and switches to the original run soundtrack without overlap',async()=>{
 const {audio,context,sources}=fixture();audio.menu();await audio.unlock();
 assert.equal(SOUND_ASSETS.music,'/models/sound/videoplayback.weba');assert.match(SOUND_ASSETS.home,/theme_background_sound/);
 assert.equal(sources.length,1);const homeBuffer=sources[0].buffer;assert.equal(sources[0].loop,true);assert.ok(THEME_VOLUME<=.15);assert.equal(RUN_VOLUME,.32);
 audio.menu();context.currentTime=3;audio.menu();context.currentTime=6;audio.menu();assert.equal(sources.length,1,'home, maps and modal menus reuse one uninterrupted theme loop');context.currentTime=10;audio.menu(false);assert.equal(sources[0].stopped,true,'maps/setup stop the home track');
 audio.setEnabled(false);audio.setEnabled(true);assert.equal(sources.length,1,'sound toggle cannot play home music away from home');
 audio.start();assert.equal(sources.length,2);const runBuffer=sources[1].buffer;assert.notEqual(runBuffer,homeBuffer);assert.deepEqual(sources[1].starts,[[0,0]]);
 audio.start();assert.equal(sources.length,2);context.currentTime=22;audio.pause();assert.equal(sources[1].stopped,true);
 audio.setVisible(false);audio.setVisible(true);assert.equal(sources.length,2,'a paused run waits for resume');
 audio.resume();assert.equal(sources[2].buffer,runBuffer);assert.deepEqual(sources[2].starts,[[0,12]]);
 audio.finish();assert.equal(sources[2].stopped,true);assert.equal(sources.at(-1).loop,false,'only the end cue plays on results');
 audio.menu();assert.equal(sources.at(-1).buffer,homeBuffer);assert.equal(sources.at(-1).loop,true);assert.deepEqual(sources.at(-1).starts,[[0,0]]);
 context.currentTime=25;audio.setVisible(false);assert.ok(sources.every(s=>s.stopped));audio.setVisible(true);assert.equal(sources.at(-1).buffer,homeBuffer);assert.deepEqual(sources.at(-1).starts,[[0,3]]);
 audio.setEnabled(false);assert.ok(sources.every(s=>s.stopped));const count=sources.length;audio.menu();assert.equal(sources.length,count);audio.setEnabled(true);assert.equal(sources.length,count+1);
});

test('late music downloads respect the current screen rather than starting both tracks',async()=>{
 let release!:()=>void;const pending=new Promise<void>(r=>release=r);
 const {audio,sources}=fixture(true,async()=>{await pending;return new ArrayBuffer(1);});
 audio.menu();const loading=audio.unlock();audio.menu(false);audio.start();release();await loading;
 assert.equal(sources.filter(s=>s.loop).length,1);audio.finish();audio.menu(false);assert.equal(sources.filter(s=>s.loop&&!s.stopped).length,0);
});


test('uploaded healing, power-up and katana cues replace synthetic cues and respect run lifetime',async()=>{
 const {audio,sources,oscillators}=fixture();await audio.unlock();audio.start();
 audio.power('heart');const life=sources.at(-1).buffer;audio.power('ability','leonard');assert.equal(sources.at(-1).buffer,life);
 audio.power('shield');const power=sources.at(-1).buffer;assert.notEqual(power,life);
 for(const kind of ['magnet','double','ability']){audio.power(kind,'james');assert.equal(sources.at(-1).buffer,power);}
 const count=sources.length;audio.power('ability','ninja');assert.equal(sources.length,count,'activation must not duplicate a throw sound');
 for(let i=0;i<3;i++){audio.power('thrown','ninja');assert.deepEqual(sources.at(-1).starts,[[0,0,.8]]);}
 assert.equal(sources.length,count+3);assert.notEqual(sources.at(-1).buffer,power);assert.equal(oscillators.length,0);
 audio.pause();assert.ok(sources.every(s=>s.stopped));const paused=sources.length;audio.power('thrown','ninja');assert.equal(sources.length,paused);
});
test('final-hit ending waits for the capture animation and plays the end cue exactly once',async()=>{
 const {audio,sources}=fixture();await audio.unlock();audio.start();audio.crash();audio.finish(true);
 assert.equal(sources[0].stopped,true);assert.equal(sources[1].stopped,false);assert.equal(sources.length,2);
 audio.completeCatch();assert.equal(sources.length,3);assert.equal(sources.at(-1).loop,false);audio.completeCatch();assert.equal(sources.length,3);
 audio.start();assert.ok(sources.slice(0,3).every(s=>s.stopped));
});

test('blocked autoplay preloads once and a later gesture resumes the same home loop without muting',async()=>{
 let reads=0;const {audio,context,sources}=fixture(true,async()=>{reads++;return new ArrayBuffer(1);});
 context.state='suspended';context.resume=()=>{context.resumed++;return Promise.reject(new Error('gesture required'));};
 let notifications=0;audio.onStateChange=()=>notifications++;audio.menu();await audio.unlock();
 assert.equal(audio.needsGesture,true);assert.equal(sources.filter(s=>s.loop).length,1);const downloaded=reads;
 context.resume=()=>{context.resumed++;context.state='running';return Promise.resolve();};
 await audio.unlock();assert.equal(audio.needsGesture,false);assert.equal(reads,downloaded);assert.equal(sources.filter(s=>s.loop).length,1);assert.ok(notifications>0);
 audio.setEnabled(false);await audio.unlock();assert.equal(audio.needsGesture,false);assert.equal(sources[0].stopped,true,'saved mute remains respected');
});
