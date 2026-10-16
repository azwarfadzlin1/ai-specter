import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {GameAudio,SOUND_ASSETS} from '../src/game-audio.ts';

function fixture(enabled=true,read=async (_url:string)=>new ArrayBuffer(1)) {
  const sources:any[]=[];
  const context={currentTime:0,resumed:0,destination:{},
    resume(){this.resumed++;return Promise.resolve();},
    createGain:()=>({gain:{value:1},connect(){},disconnect(){}}),
    decodeAudioData:async()=>({duration:60}),
    createBufferSource:()=>{
      const source={buffer:null,loop:false,playbackRate:{value:1},stopped:false,starts:[] as number[][],onended:null as null|(()=>void),
        connect(){},disconnect(){},start(...args:number[]){this.starts.push(args);},stop(){this.stopped=true;this.onended?.();}};
      sources.push(source);return source;
    }
  };
  const errors:string[]=[];
  const audio=new GameAudio(enabled,message=>errors.push(message),()=>context as unknown as AudioContext,read);
  return {audio,context,sources,errors};
}

test('music loops once, resumes at its paused position, and restarts from zero for another run',async()=>{
  const {audio,context,sources}=fixture();
  const loading=audio.unlock();assert.equal(context.resumed,1,'unlock must run inside the user gesture');
  await loading;assert.equal(sources.length,0);
  audio.beginIntro();assert.equal(sources.length,1);assert.equal(sources[0].loop,false);
  audio.start();audio.start();assert.equal(sources.length,2);assert.equal(sources[0].stopped,true);assert.equal(sources[1].loop,true);
  context.currentTime=12;audio.pause();assert.equal(sources[1].stopped,true);
  context.currentTime=30;audio.resume();assert.deepEqual(sources[2].starts,[[0,12]]);
  audio.end();assert.equal(sources[2].stopped,true);
  audio.start();assert.deepEqual(sources[3].starts,[[0,0]]);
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
  await failed.audio.unlock();failed.audio.beginIntro();failed.audio.start();
  assert.equal(failed.sources.length,0);assert.equal(failed.errors.length,5);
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

test('coin streak pitch rises with consecutive pickups, caps, and resets after gaps or hits',async()=>{
  const {audio,context,sources}=fixture();await audio.unlock();audio.start();
  audio.coin();const first=sources.at(-1).playbackRate.value;assert.equal(first,1);
  context.currentTime=.2;audio.coin();assert.ok(sources.at(-1).playbackRate.value>first);
  const second=sources.at(-1).playbackRate.value;
  context.currentTime=.4;audio.coin();assert.ok(sources.at(-1).playbackRate.value>second);
  for(let i=0;i<30;i++){context.currentTime+=.2;audio.coin();}
  assert.ok(sources.at(-1).playbackRate.value<1.8,'pitch must not climb indefinitely');
  context.currentTime+=1.1;audio.coin();assert.equal(sources.at(-1).playbackRate.value,1);
  context.currentTime+=.2;audio.coin();audio.crash();audio.coin();assert.equal(sources.at(-1).playbackRate.value,1);
});

test('ending a run plays the end file once and a new run stops the previous end sound',async()=>{
  const {audio,sources}=fixture();await audio.unlock();audio.start();audio.finish();
  assert.equal(sources[0].stopped,true);assert.equal(sources[1].loop,false);
  audio.finish();assert.equal(sources.length,2);
  audio.start();assert.equal(sources[1].stopped,true);assert.equal(sources[2].loop,true);
  audio.pause();audio.finish();assert.equal(sources.at(-1).loop,false);
});
