export const SOUND_ASSETS = {
  music:'/models/sound/videoplayback.weba',
  home:'/theme_background_sound/videoplayback%20(1).weba',
  coin:'/models/sound/subway-surfers-coin-collect.mp3',
  crash:'/models/sound/subway-surfers-crash.mp3',
  metal:'/models/sound/metal-pipe-clang.mp3',
  bone:'/models/sound/bone-crack.mp3',
  carEnd:'/models/honda_civic_character/car-crash_OwBDipR.mp3',
  end:'/models/sound/endsound.weba',
  powerup:'/models/sound/power-up.mp3',
  life:'/models/sound/extra-life.mp3',
  shuriken:'/models/sound/katana-schwing.mp3'
} as const;
type Sound = keyof typeof SOUND_ASSETS;
export const THEME_VOLUME=.13;
export const RUN_VOLUME=.32;
const COIN_PITCH_STEPS=[0,2,4,5,7,9];

/** A gesture-unlocked context also lets effects overlap without creating media elements. */
export class GameAudio {
  private context:AudioContext|null=null;
  private master:GainNode|null=null;
  private buffers=new Map<Sound,AudioBuffer>();
  private loading:Promise<void>|null=null;
  private music:AudioBufferSourceNode|null=null;
  private musicGain:GainNode|null=null;
  private musicKind:'music'|'home'|null=null;
  private synthVoices=new Set<OscillatorNode>();
  private voices=new Set<AudioBufferSourceNode>();
  private crashVoices=new Set<AudioBufferSourceNode>();
  private endPending=false;
  private endSound:Sound='end';
  private ending=false;
  private endingSerial=0;
  private offset=0;
  private startedAt=0;
  private coinStreak=0;
  private lastCoin=-Infinity;
  private phase:'idle'|'menu'|'running'|'paused'='idle';
  private visible=true;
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

  onStateChange:()=>void=()=>{};
  get needsGesture(){return this.enabled&&this.context?.state!=='running';}
  // Call synchronously from the start/resume/sound button, before any network await.
  unlock() {
    try {
      if(!this.context){this.context=this.createContext();this.master=this.context.createGain();this.master.connect(this.context.destination);this.master.gain.value=this.enabled?1:0;}
      void this.context.resume().then(()=>{this.onStateChange();this.playMusic();}).catch(()=>this.onStateChange());
      this.onStateChange();
      this.loading??=this.load();
      return this.loading;
    } catch { return Promise.resolve(); }
  }
  private async load() {
    await Promise.all((Object.keys(SOUND_ASSETS) as Sound[]).map(async name=>{
      try {
        const bytes=await this.read(SOUND_ASSETS[name]);
        this.buffers.set(name,await this.context!.decodeAudioData(bytes));
        if(name==='music'||name==='home')this.playMusic();
      } catch {this.report(`${name==='music'||name==='home'?'Background music':'A sound effect'} could not load. The game is still playable.`);}
    }));
  }
  setEnabled(enabled:boolean) {
    this.enabled=enabled;
    if(this.master)this.master.gain.value=enabled?1:0;
    if(!enabled){this.pauseMusic();this.stopEffects();}
    else {void this.unlock();this.playMusic();}
  }
  menu(home=true){if(this.phase==='running'||this.phase==='paused')return;this.phase=home?'menu':'idle';this.playMusic();}
  setVisible(visible:boolean){this.visible=visible;if(!visible){this.pauseMusic();this.stopEffects();}else this.playMusic();}
  start(){this.endPending=false;this.stopEffects();this.resetCoinStreak();this.phase='running';this.playMusic();}
  coin(){
    if(!this.enabled||this.phase!=='running'||!this.context)return;
    const now=this.context.currentTime;
    this.coinStreak=now-this.lastCoin<=.9?Math.min(this.coinStreak+1,COIN_PITCH_STEPS.length-1):0;
    this.lastCoin=now;this.effect('coin',.7,2**(COIN_PITCH_STEPS[this.coinStreak]/12));
  }
  missCoin(){this.resetCoinStreak();}
  crash(character?:string){
    this.resetCoinStreak();
    if(this.phase!=='running')return;
    const sound:Sound=character==='civic'?'metal':character?'bone':'crash';
    this.effect(this.buffers.has(sound)?sound:'crash',sound==='metal'?.5:.65);
  }
  pause(){this.stopEffects();this.resetCoinStreak();if(this.phase!=='running')return;this.phase='paused';this.pauseMusic();}
  resume(){if(this.phase!=='paused')return;void this.unlock();this.phase='running';this.playMusic();}
  end(allowCrashTail=false){this.endPending=false;this.phase='idle';this.pauseMusic();this.offset=0;this.resetCoinStreak();this.stopEffects(allowCrashTail);}
  finish(deferEnd=false,character?:string){if(this.phase!=='running'&&this.phase!=='paused')return;this.end(true);this.endSound=deferEnd&&character==='civic'&&this.buffers.has('carEnd')?'carEnd':'end';this.endPending=deferEnd;if(!deferEnd)this.playEnding();}
  completeCatch(){if(!this.endPending)return;this.endPending=false;this.playEnding();}
  private playEnding(){
    if(this.endSound!=='carEnd'){this.effect('end',.65);return;}
    this.ending=true;const serial=++this.endingSerial;
    const done=()=>{if(serial!==this.endingSerial)return;this.ending=false;this.playMusic();};
    const song=()=>{if(serial!==this.endingSerial)return;if(!this.effect('end',.65,1,done))done();};
    if(!this.effect('carEnd',.65,1,song))song();
  }
  /** Uploaded character cues with short synthesised fallbacks and feedback. */
  power(kind:string,character?:string){
    if(!this.enabled||!this.visible||this.phase!=='running'||!this.context||!this.master)return;
    const notes:Record<string,number[]>={heart:[523,659,784],shield:[392,587,784],magnet:[330,440,660],double:[660,880,1100],ability:[440,660,880],thrown:[1100,220],destroyed:[180,80],blocked:[300,100],expired:[440,330]};
    const frequencies=notes[kind];if(!frequencies)return;
    const now=this.context.currentTime;
    this.musicGain?.gain.cancelScheduledValues(now);this.musicGain?.gain.setValueAtTime(.14,now);this.musicGain?.gain.linearRampToValueAtTime(RUN_VOLUME,now+.55);
    const supplied:Sound|null=kind==='thrown'?'shuriken':kind==='heart'||(kind==='ability'&&(character==='leonard'||character==='civic'))?'life':['shield','magnet','double'].includes(kind)||(kind==='ability'&&character!=='ninja')?'powerup':null;
    if(kind==='ability'&&character==='ninja')return; // Each actual throw has its own swish.
    if(supplied&&this.buffers.has(supplied)){this.effect(supplied,supplied==='shuriken'?.32:supplied==='life'?.48:.42);return;}
    frequencies.forEach((frequency,index)=>{
      const oscillator=this.context!.createOscillator(),gain=this.context!.createGain(),start=now+index*.07;
      oscillator.type=kind==='thrown'?'sawtooth':kind==='destroyed'||kind==='blocked'?'triangle':'sine';
      oscillator.frequency.setValueAtTime(frequency,start);
      gain.gain.setValueAtTime(.001,start);gain.gain.linearRampToValueAtTime(.09,start+.008);gain.gain.exponentialRampToValueAtTime(.001,start+.15);
      oscillator.connect(gain);gain.connect(this.master!);this.synthVoices.add(oscillator);
      oscillator.onended=()=>{this.synthVoices.delete(oscillator);oscillator.disconnect();gain.disconnect();};oscillator.start(start);oscillator.stop(start+.16);
    });
  }
  private resetCoinStreak(){this.coinStreak=0;this.lastCoin=-Infinity;}
  private playMusic(){
    if(this.ending)return; // Let the crash, then ending song finish before menu music.
    const kind=this.phase==='running'?'music':this.phase==='menu'?'home':null;
    if(!kind){this.pauseMusic();return;}
    if(kind!==this.musicKind){this.pauseMusic();this.offset=0;this.musicKind=kind;}
    const buffer=this.buffers.get(kind);
    if(!this.enabled||!this.visible||this.music||!buffer||!this.context)return;
    const source=this.context.createBufferSource(),gain=this.context.createGain();
    source.buffer=buffer;source.loop=true;gain.gain.value=kind==='home'?THEME_VOLUME:RUN_VOLUME;
    source.connect(gain);gain.connect(this.master!);this.musicGain=gain;
    source.onended=()=>{source.disconnect();gain.disconnect();};
    this.startedAt=this.context.currentTime;this.music=source;
    source.start(0,this.offset%buffer.duration);
  }
  private pauseMusic(){
    if(!this.music||!this.context)return;
    this.offset+=this.context.currentTime-this.startedAt;
    this.music.stop();this.music=null;
  }
  private effect(name:Sound,volume:number,rate=1,onFinished?:()=>void){
    const buffer=this.buffers.get(name);
    if(!this.enabled||!this.visible||!buffer||!this.context)return;
    const source=this.context.createBufferSource(),gain=this.context.createGain();
    source.buffer=buffer;source.playbackRate.value=rate;gain.gain.value=volume;source.connect(gain);gain.connect(this.master!);
    this.voices.add(source);
    if(name==='crash'||name==='metal'||name==='bone')this.crashVoices.add(source);
    source.onended=()=>{this.voices.delete(source);this.crashVoices.delete(source);source.disconnect();gain.disconnect();onFinished?.();};
    if(name==='shuriken')source.start(0,0,Math.min(.8,buffer.duration));else source.start();
    return source;
  }
  private stopEffects(allowCrashTail=false){this.ending=false;this.endingSerial++;for(const voice of this.synthVoices){try{voice.stop();}catch{}}this.synthVoices.clear();for(const voice of this.voices){if(allowCrashTail&&this.crashVoices.has(voice))continue;voice.stop();this.voices.delete(voice);}}
}
