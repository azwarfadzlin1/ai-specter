export const SOUND_ASSETS = {
  music:'/models/sound/videoplayback.weba',
  coin:'/models/sound/subway-surfers-coin-collect.mp3',
  crash:'/models/sound/subway-surfers-crash.mp3',
  intro:'/models/sound/subway-surfers-huy.mp3',
  end:'/models/sound/endsound.weba'
} as const;
type Sound = keyof typeof SOUND_ASSETS;

/** A gesture-unlocked context also lets effects overlap without creating media elements. */
export class GameAudio {
  private context:AudioContext|null=null;
  private master:GainNode|null=null;
  private buffers=new Map<Sound,AudioBuffer>();
  private loading:Promise<void>|null=null;
  private music:AudioBufferSourceNode|null=null;
  private voices=new Set<AudioBufferSourceNode>();
  private crashVoices=new Set<AudioBufferSourceNode>();
  private offset=0;
  private startedAt=0;
  private coinStreak=0;
  private lastCoin=-Infinity;
  private phase:'idle'|'intro'|'running'|'paused'='idle';
  private enabled:boolean;
  private report:(message:string)=>void;
  private createContext:()=>AudioContext;
  private read:(url:string)=>Promise<ArrayBuffer>;
  constructor(enabled:boolean, report:(message:string)=>void=()=>{},
    createContext:()=>AudioContext=()=>new AudioContext(),
    read: (url:string)=>Promise<ArrayBuffer>=async url=>{
      const response=await fetch(url,{signal:AbortSignal.timeout(15000)});
      if(!response.ok)throw new Error('Audio download failed');
      return response.arrayBuffer();
    }){this.enabled=enabled;this.report=report;this.createContext=createContext;this.read=read;}

  // Call synchronously from the start/resume/sound button, before any network await.
  unlock() {
    try {
      if(!this.context){this.context=this.createContext();this.master=this.context.createGain();this.master.connect(this.context.destination);this.master.gain.value=this.enabled?1:0;}
      void this.context.resume().catch(()=>{});
      this.loading??=this.load();
      return this.loading;
    } catch { return Promise.resolve(); }
  }
  private async load() {
    await Promise.all((Object.keys(SOUND_ASSETS) as Sound[]).map(async name=>{
      try {
        const bytes=await this.read(SOUND_ASSETS[name]);
        this.buffers.set(name,await this.context!.decodeAudioData(bytes));
        if(name==='music')this.playMusic();
      } catch {this.report(`${name==='music'?'Background music':'A sound effect'} could not load. The game is still playable.`);}
    }));
  }
  setEnabled(enabled:boolean) {
    this.enabled=enabled;
    if(this.master)this.master.gain.value=enabled?1:0;
    if(!enabled){this.pauseMusic();this.stopEffects();}
    else {void this.unlock();this.playMusic();}
  }
  beginIntro(){this.end();this.phase='intro';this.effect('intro',.85);}
  start(){this.stopEffects();this.resetCoinStreak();this.phase='running';this.playMusic();}
  coin(){
    if(!this.enabled||this.phase!=='running'||!this.context)return;
    const now=this.context.currentTime;
    this.coinStreak=now-this.lastCoin<=.9?Math.min(this.coinStreak+1,10):0;
    this.lastCoin=now;this.effect('coin',.7,2**(this.coinStreak/12));
  }
  crash(){this.resetCoinStreak();if(this.phase==='running')this.effect('crash',.8);}
  pause(){this.stopEffects();this.resetCoinStreak();if(this.phase!=='running')return;this.phase='paused';this.pauseMusic();}
  resume(){if(this.phase!=='paused')return;void this.unlock();this.phase='running';this.playMusic();}
  end(allowCrashTail=false){this.phase='idle';this.pauseMusic();this.offset=0;this.resetCoinStreak();this.stopEffects(allowCrashTail);}
  finish(){if(this.phase!=='running'&&this.phase!=='paused')return;this.end(true);this.effect('end',.65);}
  private resetCoinStreak(){this.coinStreak=0;this.lastCoin=-Infinity;}
  private playMusic(){
    const buffer=this.buffers.get('music');
    if(!this.enabled||this.phase!=='running'||this.music||!buffer||!this.context)return;
    const source=this.context.createBufferSource(),gain=this.context.createGain();
    source.buffer=buffer;source.loop=true;gain.gain.value=.32;
    source.connect(gain);gain.connect(this.master!);
    source.onended=()=>{source.disconnect();gain.disconnect();};
    this.startedAt=this.context.currentTime;this.music=source;
    source.start(0,this.offset%buffer.duration);
  }
  private pauseMusic(){
    if(!this.music||!this.context)return;
    this.offset+=this.context.currentTime-this.startedAt;
    this.music.stop();this.music=null;
  }
  private effect(name:Sound,volume:number,rate=1){
    const buffer=this.buffers.get(name);
    if(!this.enabled||!buffer||!this.context)return;
    const source=this.context.createBufferSource(),gain=this.context.createGain();
    source.buffer=buffer;source.playbackRate.value=rate;gain.gain.value=volume;source.connect(gain);gain.connect(this.master!);
    this.voices.add(source);
    if(name==='crash')this.crashVoices.add(source);
    source.onended=()=>{this.voices.delete(source);this.crashVoices.delete(source);source.disconnect();gain.disconnect();};
    source.start();
  }
  private stopEffects(allowCrashTail=false){for(const voice of this.voices){if(allowCrashTail&&this.crashVoices.has(voice))continue;voice.stop();this.voices.delete(voice);}}
}
