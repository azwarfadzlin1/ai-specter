import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {GameAudio,SOUND_ASSETS,THEME_VOLUME} from '../src/game-audio.ts';

function fixture(enabled=true,read=async (_url:string)=>new ArrayBuffer(1)) {
  const sources:any[]=[],oscillators:any[]=[];
  const context={currentTime:0,resumed:0,destination:{},
    resume(){this.resumed++;return Promise.resolve();},
    createGain:()=>({gain:{value:1,cancelScheduledValues(){},setValueAtTime(){},linearRampToValueAtTime(){},exponentialRampToValueAtTime(){}},connect(){},disconnect(){}}),
    decodeAudioData:async()=>({duration:60}),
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
  assert.equal(failed.sources.length,0);assert.equal(failed.errors.length,4);
});

test('the supplied sound files are packaged at their runtime URLs',()=>{
  for(const [name,url] of Object.entries(SOUND_ASSETS)){
    const bytes=readFileSync(new URL('../public'+url,import.meta.url));
    assert.ok(bytes.length>1000);
    if(name==='music'||name==='end')assert.equal(bytes.subarray(0,4).toString('hex'),'1a45dfa3','music must be WebM audio');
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

test('ending a run plays the end file once and a new run stops the previous end sound',async()=>{
  const {audio,sources}=fixture();await audio.unlock();audio.start();audio.finish();
  assert.equal(sources[0].stopped,false,'theme continues on the results screen');assert.equal(sources[1].loop,false);
  audio.finish();assert.equal(sources.length,2);
  audio.start();assert.equal(sources[1].stopped,true);assert.equal(sources[0].loop,true);assert.equal(sources.length,2,'retry keeps the same theme source');
  audio.pause();audio.finish();assert.equal(sources.at(-2).loop,false);assert.equal(sources.at(-1).loop,true,'menu theme resumes after ending a paused run');
});


test('power-up cues respect mute, pause and run lifetime, and cancel all scheduled voices',async()=>{
 const {audio,oscillators}=fixture();await audio.unlock();audio.power('heart');assert.equal(oscillators.length,0);
 audio.start();for(const kind of ['heart','shield','magnet','double','ability','thrown','destroyed','blocked','expired'])audio.power(kind);
 assert.equal(oscillators.length,23);audio.pause();assert.ok(oscillators.every(o=>o.stopped));
 const count=oscillators.length;audio.power('heart');assert.equal(oscillators.length,count);
 audio.resume();audio.power('shield');audio.setEnabled(false);assert.ok(oscillators.every(o=>o.stopped));
 audio.power('heart');assert.equal(oscillators.length,count+3);audio.setEnabled(true);audio.power('ability');audio.end();assert.ok(oscillators.every(o=>o.stopped));
});


test('quiet theme continues across menus, runs and results without duplicate loops; hidden tabs are silent',async()=>{
 const {audio,context,sources}=fixture();audio.menu();await audio.unlock();
 assert.equal(sources.length,1);assert.equal(sources[0].loop,true);assert.ok(THEME_VOLUME<=.15);
 audio.menu();audio.start();audio.start();assert.equal(sources.length,1);
 audio.finish();assert.equal(sources[0].stopped,false);assert.equal(sources.length,2);
 audio.menu();assert.equal(sources.length,2);context.currentTime=10;audio.setVisible(false);assert.ok(sources.every(s=>s.stopped));
 audio.setVisible(true);assert.equal(sources.at(-1).loop,true);assert.deepEqual(sources.at(-1).starts,[[0,10]]);
 audio.setEnabled(false);assert.ok(sources.every(s=>s.stopped));const count=sources.length;
 audio.menu();assert.equal(sources.length,count);audio.setEnabled(true);assert.equal(sources.length,count+1);
 audio.start();audio.pause();audio.setVisible(false);audio.setVisible(true);assert.equal(sources.at(-1).stopped,true,'a paused run requires explicit resume');
});
