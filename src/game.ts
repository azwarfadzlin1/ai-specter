import {bindSwipeControls,keyboardMove} from './runner-input.ts';
import {friendSlot} from './friend-obstacle.ts';
import {catchPose,CATCH_REVEAL_MS} from './chase.ts';
import { laneCount, laneCenter, activateAbility, requestMove, freshRun, difficultyAt, jumpHeight, stepRun, MAP_HAZARDS, SLIDE_CLEARANCE, type RunState } from './rules.ts';
import { OfficeScene } from './office-scene.ts';

export interface GameHooks { update: (state: RunState) => void; end: (state: RunState) => void; event: (kind: 'hit' | 'coin' | 'coinMiss' | 'speed' | 'heart' | 'shield' | 'magnet' | 'double' | 'blocked' | 'destroyed' | 'thrown' | 'expired' | 'ability') => void; pause: () => void }
export class RunnerGame {
  canvas: HTMLCanvasElement;
  ctx!: CanvasRenderingContext2D;
  office: OfficeScene | null = null;
  character:import('./rules.ts').RunnerCharacter='leonard';
  route: import('./rules.ts').RunMap = 'office';
  state = freshRun();
  active = false;
  paused = false;
  color = '#c4ff59';
  portrait: HTMLImageElement | null = null;
  friendPhoto:HTMLImageElement|null=null;
  setFriendPhoto(image:HTMLImageElement|null){this.friendPhoto=image;this.office?.setFriendPhoto(image);}
  width = 480;
  height = 680;
  private last = 0;
  private frame = 0;
  private clock = 0;
  private catchClock=0;
  private shake = 0;
  private milestone = 0;
  private resizeObserver: ResizeObserver;
  private hooks: GameHooks;
  constructor(canvas: HTMLCanvasElement, hooks: GameHooks) {
    this.canvas = canvas; this.hooks = hooks;
    try { this.office = new OfficeScene(canvas); }
    catch (error) {
      console.warn('3D graphics unavailable; using the 2D runner.', error);
      const fallback = canvas.cloneNode(false) as HTMLCanvasElement;
      canvas.replaceWith(fallback); this.canvas = canvas = fallback;
      this.ctx = canvas.getContext('2d')!; canvas.dataset.renderMode = '2d';
    }
    canvas.addEventListener('render-context-lost', () => {
      if (this.active && !this.paused) this.hooks.pause();
      canvas.dataset.contextLost = 'true';
      const notice = document.createElement('p'); notice.className = 'graphics-notice';
      notice.textContent = 'Graphics connection lost. Reload the page to restore the game.';
      if (!canvas.parentElement?.querySelector('.graphics-notice')) canvas.parentElement?.append(notice);
    });
    this.resizeObserver = new ResizeObserver(() => this.resize()); this.resizeObserver.observe(canvas);
    bindSwipeControls(canvas,()=>this.active&&!this.paused,action=>this.input(action));
    window.addEventListener('keydown', e => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || !this.active) return;
      const key = e.key.toLowerCase();
      const action=keyboardMove(key);
      if(key===' '){e.preventDefault();if(!e.repeat)this.useAbility();}
      if (action) { e.preventDefault(); if(!e.repeat)this.input(action); }
      if ((key === 'escape' || key === 'p') && !e.repeat) this.hooks.pause();
    });
    document.addEventListener('visibilitychange', () => { if (document.hidden && this.active && !this.paused) this.hooks.pause(); });
    window.addEventListener('blur', () => { if (this.active && !this.paused) this.hooks.pause(); });
    this.resize(); this.frame = requestAnimationFrame(t => this.loop(t));
  }
  resize() {
    const bounds = this.canvas.getBoundingClientRect();
    if(bounds.width<=0||bounds.height<=0)return;
    this.width = bounds.width; this.height = bounds.height;
    if (this.office) { this.office.resize(this.width, this.height); return; }
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(this.width * dpr); this.canvas.height = Math.round(this.height * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  start() { this.catchClock=0;this.state = freshRun(this.route,this.character); this.active = true; this.paused = false; this.milestone = 1; if(this.office){this.office.view=this.route;this.office.preview=false;this.office.resetRunnerAnimation();} this.hooks.update(this.state); }
  useAbility(){if(this.active&&!this.paused&&activateAbility(this.state)){this.hooks.event('ability');this.hooks.update(this.state);}}
  stop() { this.active = false; }
  input(action: 'left' | 'right' | 'jump' | 'slide') {
    if (!this.active || this.paused) return;
    requestMove(this.state,action);
  }
  setPortrait(source: string | null) {
    if (!source) { this.portrait = null; this.office?.setPortrait(null); return; }
    const img = new Image(); img.onload = () => { this.portrait = img; this.office?.setPortrait(img); }; img.src = source;
  }
  private loop(t: number) {
    const dt = this.last ? Math.min((t - this.last) / 1000, 0.05) : 0; this.last = t;
    if (!this.paused) this.clock += dt;
    if (this.active && !this.paused) {
      const events = stepRun(this.state, dt);
      if(events.missedCoin)this.hooks.event('coinMiss');
      if (events.hit) { this.shake = 0.4; this.hooks.event('hit'); }
      if(events.pickup)this.hooks.event(events.pickup);
      for(const kind of ['blocked','destroyed','thrown','expired'] as const)if(events[kind])this.hooks.event(kind);
      if (events.collected) this.hooks.event('coin');
      const stage = difficultyAt(this.state.elapsed).level;
      if (stage > this.milestone) { this.milestone = stage; this.hooks.event('speed'); }
      this.hooks.update(this.state);
      if (this.state.ended) { this.active = false; this.hooks.end({ ...this.state }); }
    }
    if(this.state.ended&&this.state.lives<=0&&!this.paused)this.catchClock=Math.min(CATCH_REVEAL_MS/1000,this.catchClock+dt);
    this.shake = Math.max(0, this.shake - dt);
    this.draw(); this.frame = requestAnimationFrame(time => this.loop(time));
  }
  private polygon(points: number[][], fill: string, stroke?: string) {
    const c = this.ctx; c.beginPath(); points.forEach(([x,y], i) => i ? c.lineTo(x,y) : c.moveTo(x,y)); c.closePath();
    c.fillStyle = fill; c.fill(); if (stroke) { c.strokeStyle = stroke; c.stroke(); }
  }
  private round(x: number, y: number, w: number, h: number, radius: number, fill: string) {
    const c = this.ctx; c.fillStyle = fill; c.beginPath(); c.roundRect(x, y, w, h, radius); c.fill();
  }
  private project(lane: number, z: number) {
    const p = 1 / (1 + Math.max(-5, z) / 26);
    return { x: this.width / 2 + (lane - laneCenter(this.route)) * this.width * .75/laneCount(this.route) * p,
      y: this.height * 0.25 + this.height * 0.62 * p, s: p };
  }
  private draw() {
    if (this.office) { this.office.render(this.state,this.clock,this.active,this.paused,this.color,this.shake); return; }
    const c = this.ctx, w = this.width, h = this.height;
    if (!w || !h) return;
    c.save();
    if (this.shake) c.translate(Math.sin(this.clock * 100) * this.shake * 12, Math.cos(this.clock * 73) * this.shake * 7);
    const sky = c.createLinearGradient(0,0,0,h); sky.addColorStop(0, '#15152e'); sky.addColorStop(0.46, '#292147'); sky.addColorStop(1, '#080f1b');
    c.fillStyle = sky; c.fillRect(-10,-10,w+20,h+20);
    const glow = c.createRadialGradient(w*.5,h*.28,0,w*.5,h*.28,w*.5); glow.addColorStop(0, '#a862bd50'); glow.addColorStop(1, '#a862bd00');
    c.fillStyle = glow; c.fillRect(0,0,w,h*.6);
    // A deterministic skyline, drawn locally so the game has no asset downloads.
    for (let i = 0; i < 30; i++) {
      const bw = w * (.025 + (i % 3) * .008), bx = i * w / 28 - w*.02;
      const bh = h * (.06 + ((i * 7) % 11) * .011), by = h*.29-bh;
      c.fillStyle = i % 2 ? '#17192e' : '#111629'; c.fillRect(bx, by, bw, bh);
      c.fillStyle = i % 3 ? '#9575d550' : '#c4ff5955';
      for (let row=0;row<5;row++) { c.fillRect(bx+bw*.25,by+9+row*9,2,3); c.fillRect(bx+bw*.65,by+9+row*9,2,3); }
    }
    c.strokeStyle = '#c2a0ff20'; c.lineWidth = 1;
    for (let i=0;i<4;i++) { c.beginPath(); c.ellipse(w*.5,h*.2,w*(.12+i*.08),h*(.02+i*.012),0,Math.PI,Math.PI*2); c.stroke(); }
    c.fillStyle = '#b8a8dc'; c.font = `600 ${w*.023}px system-ui`; c.textAlign = 'center'; c.fillText('PAYMENT DISTRICT / 07',w*.5,h*.16);
    this.polygon([[w*.41,h*.28],[w*.59,h*.28],[w*1.06,h],[w*-.06,h]], '#151a2a');
    this.polygon([[0,h*.4],[w*.41,h*.28],[w*-.06,h],[0,h]], '#101522');
    this.polygon([[w,h*.4],[w*.59,h*.28],[w*1.06,h],[w,h]], '#101522');
    const movement = this.active ? this.state.distance : this.clock*10;
    for (let i=0;i<22;i++) {
      const z = (i*9 - movement%9 + 198)%198;
      const p = this.project(laneCenter(this.route),z), half = w*.39*p.s;
      c.strokeStyle = '#96a2dc14'; c.beginPath(); c.moveTo(w*.5-half,p.y); c.lineTo(w*.5+half,p.y); c.stroke();
    }
    const count=laneCount(this.route),center=laneCenter(this.route);
    for (const line of Array.from({length:count+1},(_,i)=>i-count/2)) {
      const a = this.project(line+center,180), b = this.project(line+center,-5);
      c.strokeStyle = Math.abs(line) === count/2 ? '#ab7aff' : '#d1e6ff28'; c.lineWidth = Math.abs(line) === count/2 ? 2 : 1;
      c.shadowColor = '#b57aff'; c.shadowBlur = Math.abs(line) === count/2 ? 12 : 0;
      c.beginPath(); c.moveTo(a.x,a.y); c.lineTo(b.x,b.y); c.stroke(); c.shadowBlur = 0;
    }
    // Roadside pylons sell the forward motion and depth.
    for (let i=0;i<10;i++) for (const side of [-1,1]) {
      const z = (i*24 - movement%24+240)%240;
      const p = this.project(center+side*(count/2+.6),z);
      this.round(p.x-5*p.s,p.y-100*p.s,10*p.s,100*p.s,2*p.s,'#2c2942');
      this.round(p.x-2*p.s,p.y-93*p.s,4*p.s,67*p.s,2*p.s,i%2 ? '#c4ff59' : '#ad82ff');
    }
    const entities = this.active || this.state.ended ? this.state.entities.filter(e=>!(this.state.ended&&this.state.lives<=0&&e.z<14)) : [
      { lane: 0,z: 38,kind:MAP_HAZARDS[this.route][0] }, {lane:count-1,z:72,kind:MAP_HAZARDS[this.route][2]}, {lane:center,z:55,kind:'coin'},
      {lane:center,z:68,kind:'coin'}, {lane:center,z:81,kind:'coin'}, {lane:0,z:112,kind:'guardrail'}
    ];
    for (const e of [...entities].sort((a,b)=>b.z-a.z)) this.drawEntity(e.lane,e.z,e.kind,'id' in e?Number(e.id):0);
    const runner = this.project(this.active||this.state.ended?this.state.visualLane:center,6);
    const actorScale=Math.min(w/480,1.3)*3/count;
    const running = this.active && !this.paused;
    const bob = running ? Math.sin(this.clock*18)*3 : Math.sin(this.clock*3)*2;
    const caught=this.state.ended&&this.state.lives<=0,capture=catchPose(this.catchClock);
    c.save();
    if(caught){c.translate(runner.x,runner.y);c.rotate(capture.runnerPitch*.75);c.scale(capture.runnerScale,capture.runnerScale);c.translate(-runner.x,-runner.y);}
    if(caught&&!capture.visible)c.globalAlpha=0;
    else if (this.state.invincible > 0 && Math.floor(this.clock*12)%2) c.globalAlpha=.4;
    if(this.state.character==='civic')this.drawCar(runner.x,runner.y,actorScale,jumpHeight(this.state.jump),this.state.slide>0);
    else this.drawPerson(runner.x,runner.y+bob,actorScale,false,jumpHeight(this.state.jump),this.state.slide>0);
    c.restore();
    if(this.state.lives<3){
      const monsterX=w*.5+(runner.x-w*.5)*.65;
      const monsterScale=actorScale*(.72+(3-this.state.lives)*.12);
      const pursuerY=caught?h*.94+(runner.y+12-h*.94)*capture.lunge:h*(.98-(3-this.state.lives)*.018)+bob*.5;
      if(this.route==='racing')this.drawCar(monsterX,pursuerY,monsterScale*.8,0,false);
      else this.drawCrawlMonster(monsterX,pursuerY,monsterScale*(this.route==='office'?1:.84));
    }
    if(this.active){for(const item of this.state.pickups){const p=this.project(item.lane,item.z);c.fillStyle=item.kind==='shield'?'#54dbff':item.kind==='heart'?'#ff79a8':'#ffda68';c.font=`bold ${Math.max(12,24*p.s)}px system-ui`;c.textAlign='center';c.fillText(({heart:'+1 ♥',shield:'✓ SHIELD',magnet:'MAGNET',double:'2× COINS'})[item.kind],p.x,p.y-24*p.s);}}
    const vignette = c.createLinearGradient(0,h*.8,0,h); vignette.addColorStop(0,'#080c1600'); vignette.addColorStop(1,'#080c16c0'); c.fillStyle=vignette;c.fillRect(0,h*.8,w,h*.2);
    if (this.shake) { c.fillStyle=`rgba(255,78,104,${this.shake*.4})`;c.fillRect(0,0,w,h); }
    c.restore();
  }
  private drawEntity(lane: number,z: number,kind: string,id=0) {
    const {x,y,s}=this.project(lane,z), c=this.ctx, k=s*Math.min(this.width/480,1.3)*3/laneCount(this.route);
    c.save();c.translate(x,y);c.scale(k,k);if(kind!=='coin')c.scale(1.4,1.4);
    c.fillStyle='#00000040';c.beginPath();c.ellipse(0,3,28,8,0,0,Math.PI*2);c.fill();
    if(this.friendPhoto&&friendSlot({id,kind:kind as import('./rules.ts').ObstacleKind})){this.polygon([[-24,-44],[-12,-54],[32,-54],[22,-44]],'#91a3bd');this.polygon([[22,-44],[32,-54],[32,-10],[22,0]],'#586a87');c.drawImage(this.friendPhoto,-24,-44,46,44);}
    else if (kind==='coin') {
      c.translate(0,-25+Math.sin(this.clock*5+z)*3);c.shadowColor='#d5ff70';c.shadowBlur=15;
      c.fillStyle='#d4ff68';c.beginPath();c.ellipse(0,0,12,16,0,0,Math.PI*2);c.fill();c.shadowBlur=0;
      c.strokeStyle='#6e922a';c.lineWidth=2;c.beginPath();c.ellipse(0,0,8,12,0,0,Math.PI*2);c.stroke();
      c.font='bold 17px system-ui';c.textAlign='center';c.fillStyle='#496b14';c.fillText('ƒ',0,6);
    } else if(kind==='guardrail') {
      this.round(-35,-35,70,18,3,'#aab5be');
      c.fillStyle='#5c6976';c.fillRect(-28,-17,5,20);c.fillRect(23,-17,5,20);
      this.round(-31,-32,62,5,2,'#e5edf2');
    } else if(kind==='cone') {
      this.round(-18,-6,36,8,2,'#eb8530');
      this.polygon([[-14,-6],[0,-42],[14,-6]],'#f89037');
      this.polygon([[-10,-16],[-7,-24],[7,-24],[10,-16]],'#fff5df');
    } else if(kind==='mine') {
      c.strokeStyle='#596879';c.lineWidth=5;
      for(let i=0;i<8;i++){const a=i*Math.PI/4;c.beginPath();c.moveTo(Math.cos(a)*16,-20+Math.sin(a)*16);c.lineTo(Math.cos(a)*25,-20+Math.sin(a)*25);c.stroke();}
      c.fillStyle='#586773';c.beginPath();c.arc(0,-20,18,0,Math.PI*2);c.fill();
      c.fillStyle='#ff7147';c.beginPath();c.arc(0,-20,5,0,Math.PI*2);c.fill();
     } else {
      const overhead=kind in SLIDE_CLEARANCE;
      this.round(-30,overhead?-82:-36,60,overhead?28:36,4,overhead?'#b87cff':'#ed8d51');
      c.fillStyle='#f6ffd8';c.font='bold 11px system-ui';c.textAlign='center';c.fillText(overhead?'SLIDE ↓':'JUMP ↑',0,overhead?-63:-14);
      if(overhead){c.fillStyle='#58677b';c.fillRect(-34,-82,4,84);c.fillRect(30,-82,4,84);}
    }
    c.restore();
  }
  private drawCar(x:number,y:number,scale:number,jump:number,slide:boolean){
    const c=this.ctx;c.save();c.translate(x,y-jump*92);c.scale(scale,scale*(slide?.45:1));
    this.round(-27,-65,54,65,10,'#eff2f6');this.round(-21,-50,42,31,5,'#263a51');
    c.fillStyle='#1357a5';c.fillRect(-27,-16,54,10);c.fillStyle='#ff4056';c.fillRect(-22,-8,12,5);c.fillRect(10,-8,12,5);
    c.fillStyle='#287dff';c.fillRect(-17,-58,16,5);c.fillStyle='#ff4056';c.fillRect(1,-58,16,5);c.restore();
  }
  private drawCrawlMonster(x:number,y:number,scale:number){
    const c=this.ctx;c.save();c.translate(x,y);c.scale(scale,scale);
    c.strokeStyle='#526b5b';c.lineWidth=10;c.lineCap='round';
    for(const side of [-1,1])for(let i=0;i<2;i++){
      const step=this.active&&!this.paused?Math.sin(this.clock*14+i*3)*6:0;
      c.beginPath();c.moveTo(side*18,-23-i*14);c.lineTo(side*42,-18-i*12+step);c.lineTo(side*51,-3-i*10);c.stroke();
    }
    c.fillStyle='#657e6a';c.beginPath();c.ellipse(0,-30,28,23,0,0,Math.PI*2);c.fill();
    c.fillStyle='#293d34';c.beginPath();c.ellipse(0,-48,22,17,0,0,Math.PI*2);c.fill();
    c.fillStyle='#ff795a';for(const side of [-1,1]){c.beginPath();c.arc(side*9,-51,4,0,Math.PI*2);c.fill();}
    c.restore();
  }
  private drawPerson(x:number,y:number,scale:number,guard:boolean,jump:number,slide:boolean) {
    const c=this.ctx;c.save();c.translate(x,y);c.scale(scale,scale);
    c.fillStyle='#00000060';c.beginPath();c.ellipse(0,4,guard?25:30,8-jump*3,0,0,Math.PI*2);c.fill();
    c.translate(0,-jump*92);if(slide){c.translate(0,8);c.scale(1.15,.58);}
    const swing=this.active&&!this.paused?Math.sin(this.clock*18)*13:3;
    c.strokeStyle=guard?'#202b45':'#272e4a';c.lineWidth=13;c.lineCap='round';
    c.beginPath();c.moveTo(-10,-35);c.lineTo(-12+swing*.45,-15);c.lineTo(-16-swing*.4,0);c.stroke();
    c.beginPath();c.moveTo(10,-35);c.lineTo(12-swing*.45,-15);c.lineTo(16+swing*.4,0);c.stroke();
    this.round(-26-swing*.4,-4,18,9,4,guard?'#101624':'#d8e0ed');this.round(8+swing*.4,-4,18,9,4,guard?'#101624':'#d8e0ed');
    c.strokeStyle=guard?'#3d5276':this.color;c.lineWidth=12;
    c.beginPath();c.moveTo(-18,-66);c.lineTo(-27,-48+swing*.6);c.lineTo(-22,-38+swing*.4);c.stroke();
    c.beginPath();c.moveTo(18,-66);c.lineTo(27,-48-swing*.6);c.lineTo(22,-38-swing*.4);c.stroke();
    this.round(-23,-79,46,48,13,guard?'#3d5276':this.color);
    this.round(-11,-69,22,26,5,guard?'#243652':'#87b534');
    if(guard){c.fillStyle='#f9d375';c.beginPath();c.arc(0,-59,6,0,Math.PI*2);c.fill();}
    else{c.fillStyle='#e1ffb0';c.fillRect(-3,-63,6,14);c.fillRect(-7,-63,14,4);}
    c.fillStyle='#dda57f';c.beginPath();c.arc(0,-93,22,0,Math.PI*2);c.fill();
    if(!guard&&this.portrait){c.save();c.beginPath();c.arc(0,-93,22,0,Math.PI*2);c.clip();c.drawImage(this.portrait,-24,-117,48,48);c.restore();}
    else {
      if(guard){this.round(-24,-115,48,15,5,'#263d63');this.round(-29,-102,58,7,3,'#13213b');}
      else {c.fillStyle='#28263b';c.beginPath();c.arc(0,-99,22,Math.PI,Math.PI*2);c.fill();this.round(-22,-105,9,19,4,'#28263b');}
      this.round(-15,-97,30,10,4,guard?'#102037':'#45415e');c.fillStyle=guard?'#76e0ff':'#d0ff75';c.fillRect(-12,-94,8,3);c.fillRect(4,-94,8,3);
      c.strokeStyle='#8d5345';c.lineWidth=2;c.beginPath();c.moveTo(-4,-81);c.lineTo(4,-81);c.stroke();
    }
    c.restore();
  }
}
