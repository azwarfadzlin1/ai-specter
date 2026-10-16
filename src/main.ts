import './style.css';
import './neon.css';
import './responsive.css';
import QRCode from 'qrcode';
import { RunnerGame } from './game.ts';
import { GameAudio } from './game-audio.ts';
import { CATCH_REVEAL_MS } from './chase.ts';
import { freshRun, scoreFor, speedAt, type RunState } from './rules.ts';
import { cleanPlayerName, playerNameKey } from './player-name.ts';

const icons: Record<string,string> = {
  arrow: '<path d="M5 12h14m-6-6 6 6-6 6"/>', trophy:'<path d="M8 3h8v7a4 4 0 0 1-8 0V3ZM8 5H4v3a4 4 0 0 0 4 4m8-7h4v3a4 4 0 0 1-4 4m-4 2v7m-4 0h8"/>',
  bolt:'<path d="m13 2-9 12h7l-1 8 10-13h-7l0-7Z"/>', sound:'<path d="m11 4-6 5H2v6h3l6 5V4Zm5 4a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14"/>',
  mute:'<path d="m11 4-6 5H2v6h3l6 5V4Zm5 5 6 6m0-6-6 6"/>', qr:'<path d="M3 3h7v7H3V3Zm11 0h7v7h-7V3ZM3 14h7v7H3v-7Zm11 0h3v3h4v4h-7v-7Zm7 0v1"/>',
  pause:'<path d="M8 5v14M16 5v14"/>', play:'<path d="m8 4 12 8-12 8V4Z"/>', close:'<path d="m6 6 12 12M6 18 18 6"/>',
  user:'<circle cx="12" cy="8" r="4"/><path d="M4 21v-2a8 8 0 0 1 16 0v2"/>', shield:'<path d="m12 3 8 3v6c0 5-8 9-8 9s-8-4-8-9V6l8-3Z"/><path d="m8 12 3 3 5-6"/>',
  chevron:'<path d="m9 5 7 7-7 7"/>', up:'<path d="m6 14 6-6 6 6"/>', down:'<path d="m6 10 6 6 6-6"/>', left:'<path d="m14 6-6 6 6 6"/>', right:'<path d="m10 6 6 6-6 6"/>',
  spark:'<path d="m12 2 3 7 7 3-7 3-3 7-3-7-7-3 7-3 3-7ZM20 2v4m-2-2h4"/>', external:'<path d="M14 3h7v7m0-7L10 14M10 3H3v18h18v-7"/>', check:'<path d="m5 12 4 4L19 6"/>'
};
const icon = (name:string) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name]||icons.bolt}</svg>`;
const $ = <T extends HTMLElement = HTMLElement>(selector:string) => document.querySelector<T>(selector)!;
const format = (n:number) => Math.floor(n).toLocaleString('en-US');
const storage = { get(key:string) { try { return localStorage.getItem(key); } catch { return null; } }, set(key:string,value:string) { try { localStorage.setItem(key,value); } catch {} }, remove(key:string) { try { localStorage.removeItem(key); } catch {} } };
let nickname = storage.get('fraudrun:name') || '';
let runnerColor = storage.get('fraudrun:color') || '#c4ff59';
let portrait = storage.get('fraudrun:portrait');
let soundOn = storage.get('fraudrun:sound') !== 'false';
let config = { aiEnabled:false, joinUrl:location.origin, public:false };
let token = '', countdown = false, joining=false, finishing:RunState|null = null, saving=false;
const bestKey = (name:string) => `fraudrun:best:${playerNameKey(name)}`;
let best = Number(storage.get(bestKey(nickname))||0), lastScore=0;
let audio:AudioContext|null=null;
const gameAudio=new GameAudio(soundOn,message=>toast(message));
const displayMode = new URLSearchParams(location.search).get('display') === 'leaderboard';
let screen: 'landing' | 'setup' | 'playing' = 'landing';
document.body.dataset.screen = displayMode ? 'display' : screen;

document.querySelector('#app')!.innerHTML = `
  <header class="topbar">
    <a class="brand" href="/" aria-label="Fiuu Fraud Run home"><span class="wordmark">fiuu<span>•</span></span><span class="brand-divider"></span><span class="brand-event">AI SPECTRE<span>FIUU DAY / 2026</span></span></a>
    <div class="top-actions"><span class="event-pill"><i></i> THE CHASE IS ON</span><button class="icon-button" id="sound" aria-label="Enable sound"></button><button class="button subtle small" id="join-top" aria-label="Play on your phone">${icon('qr')}<span>Play on your phone</span></button></div>
  </header>
  <main class="layout ${displayMode?'display-mode':''}">
    <section class="intro">
      <div class="eyebrow"><span class="tiny-line"></span> THE AI SPECTRE ARCADE</div>
      <h1>FRAUD<br><span>RUN</span><span class="title-period">.</span></h1>
      <div class="enemy-deck" aria-label="Know your enemies">
        <div class="threat-card bug-card"><span>Bug Drone<small>DODGE</small></span><img data-model-art="bug" alt="Purple bug drone"/></div>
        <div class="threat-card firewall-card"><span>Laser Firewall<small>SLIDE OR DODGE</small></span><img data-model-art="firewall" alt="Red laser firewall"/></div>
        <div class="threat-card trap-card"><span>Fraud Trap<small>KEEP CLEAR</small></span><img data-model-art="fraud" alt="Neon fraud trap"/></div>
      </div><div class="keyboard-guide"><div><kbd>W</kbd></div><div><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd><span>↔ ARROWS</span></div><p>SWIPE TO PLAY ON MOBILE</p></div><p class="intro-description">Your office. A whole new chase.<br>Run through Fiuu HQ. Dodge the chaos.<br>Make your way to the top.</p>
      <div class="event-tag">22 OCT 2026 <span>/</span> FIUU DAY</div>
      <div class="mission-card"><div class="mission-icon">${icon('bolt')}</div><div><strong>It only gets faster.</strong><p>The longer you survive, the faster the city moves. How long can you last?</p></div></div>
      <div class="how-to"><h2>YOUR SURVIVAL GUIDE</h2><div><span class="guide-key">↔</span><p><strong>Switch lanes</strong><span>Swipe left / right · A / D</span></p></div><div><span class="guide-key">↑</span><p><strong>Jump barriers</strong><span>Swipe up · W / Space</span></p></div><div><span class="guide-key">↓</span><p><strong>Slide under firewalls</strong><span>Swipe down · S</span></p></div></div>
      <div class="best-card"><span>YOUR PERSONAL BEST</span><strong id="personal-best">${format(best)}<small>PTS</small></strong></div>
    </section>
    <section class="game-section" aria-label="Fraud Run game">
      <div class="game-topline"><button id="arcade-home" aria-label="Back to arcade">← ARCADE</button><span><i></i> <span id="route-label">FIUU HQ / OFFICE RUN</span></span><span>3D RUNNER <span class="purple">/ 01</span></span></div>
      <div class="route-picker"><label for="route">CHOOSE YOUR TRAIL</label><select id="route"><option value="office">Inside Fiuu HQ</option><option value="outdoor">City · Commercial District</option><option value="suburban">Suburban Area</option></select></div>
      <div class="scene-toolbar" aria-label="Environment previews"><button id="preview-office">Explore office</button><button id="preview-outdoor">Explore city</button><button id="preview-suburban">Explore suburban</button><button id="back-game" hidden>Back to game ${icon('arrow')}</button></div>
      <div class="game-frame">
        <div class="mobile-game-brand"><span>fiuu·</span><strong>FRAUD <em>RUN.</em></strong></div><canvas id="game" aria-label="Three-lane runner. Use arrow keys or swipe to dodge, jump and slide." tabindex="0"></canvas>
        <div class="launch-strip"><span>YOUR OFFICE. A WHOLE NEW CHASE.</span><button id="enter-game" class="button primary">LET’S RUN ${icon('arrow')}</button><small>NO DOWNLOAD. JUST RUN.</small></div><div class="hud" id="hud"><div class="hud-score"><span>SCORE</span><strong id="score">0</strong></div><div class="hud-coins"><span class="coin-symbol">ƒ</span><strong id="coins">0</strong></div><button class="icon-button" id="pause" aria-label="Pause game" hidden>${icon('pause')}</button></div>
        <div class="speed-hud"><span>${icon('bolt')}<strong id="speed">1.0×</strong> SPEED</span><div class="speed-track"><i id="speed-fill"></i></div></div>
        <div class="overlay" id="welcome"><div class="welcome-card"><div class="game-badge">${icon('shield')}</div><div class="eyebrow">READY, RUNNER?</div><h2>ENTER THE<br><em>CHASE.</em></h2><p>Collect tokens. Dodge bugs & fraud.<br>Three hits and the monster catches you.</p><form id="start-form"><label for="nickname">YOUR RUNNER NAME</label><input id="nickname" name="nickname" maxlength="18" minlength="2" required placeholder="Enter your nickname" autocomplete="nickname"/><button class="button primary" id="start" type="submit">LET’S RUN ${icon('arrow')}</button></form><button class="avatar-link" id="avatar">${icon('user')} Make it your runner ${icon('chevron')}</button><button type="button" class="avatar-link" id="setup-back">← Back to arcade</button><div class="form-error" id="start-error" role="status"></div></div></div>
        <div class="overlay" id="countdown" hidden><div class="countdown-number" id="countdown-number">3</div><p>GET READY TO RUN</p></div>
        <div class="overlay" id="pause-overlay" hidden><div class="welcome-card"><div class="eyebrow">TAKE A BREATHER</div><h2>Office on pause.</h2><p>Your run is waiting right here.</p><button class="button primary" id="resume">BACK TO THE CHASE ${icon('play')}</button><button class="button subtle" id="quit">End this run</button><button class="avatar-link" id="pause-sound">Mute sound</button></div></div>
        <div class="overlay" id="result" hidden><div class="welcome-card result-card"><div class="game-badge">${icon('trophy')}</div><div class="eyebrow" id="result-eyebrow">THE MONSTER CAUGHT YOU</div><h2 id="result-title">What a run.</h2><div class="final-score" id="final-score">0</div><span class="score-label">TOTAL POINTS</span><div class="result-stats"><div><strong id="final-distance">0m</strong><span>DISTANCE</span></div><div><strong id="final-coins">0</strong><span>TOKENS</span></div><div><strong id="final-speed">1.0×</strong><span>TOP SPEED</span></div></div><p id="save-status" role="status">Saving your run…</p><button class="button subtle small" id="retry-save" hidden>Retry saving score</button><button class="button primary" id="again">ONE MORE RUN ${icon('arrow')}</button><button class="avatar-link" id="change-runner">Change runner</button></div></div>
        <div class="game-toast" id="game-toast" aria-live="polite"></div>
        <div class="chase-hud"><span>${icon('shield')} MONSTER DISTANCE</span><div id="lives" role="img" aria-label="3 lives remaining"><i>♥</i><i>♥</i><i>♥</i></div></div>
      </div>
      <div class="game-bottomline"><span>${icon('shield')} STAY SHARP. STAY AHEAD.</span><span id="distance">0 m</span></div>
      <div class="touch-controls" aria-label="Game controls"><button data-action="left" aria-label="Move left">${icon('left')}</button><button data-action="jump" aria-label="Jump">${icon('up')}<span>JUMP</span></button><button data-action="slide" aria-label="Slide">${icon('down')}<span>SLIDE</span></button><button data-action="right" aria-label="Move right">${icon('right')}</button></div>
    </section>
    <aside class="side-panel">
      <section class="leaderboard-card"><div class="panel-heading"><div><div class="eyebrow">THE ONES TO BEAT</div><h2>${icon('trophy')} Leaderboard</h2></div><span class="live-label"><i></i> LIVE</span></div><div class="leaderboard-columns"><span>RANK / RUNNER</span><span>POINTS</span></div><ol id="leaderboard"></ol><p class="board-status" id="board-status" role="status">Connecting to the leaderboard…</p><div class="leaderboard-footer"><span id="player-count">0 runners</span><button id="refresh-board">Refresh ↻</button></div></section>
      <button class="phone-card" id="join-card"><div class="qr-mini">${icon('qr')}</div><div><strong>Your phone. Your high score.</strong><p>Scan, run, compete.<br>No download needed.</p></div>${icon('arrow')}</button>
      <section class="obstacle-card"><h2>KNOW YOUR ENEMIES</h2><div><span class="enemy purple-enemy">✳</span><p><strong>System bugs</strong><span>Switch lanes to dodge</span></p></div><div><span class="enemy pink-enemy">!</span><p><strong>Fraud traps</strong><span>Keep your distance</span></p></div><div><span class="enemy amber-enemy">≋</span><p><strong>Road barriers</strong><span>Jump or go around</span></p></div><div><span class="enemy cyan-enemy">⌁</span><p><strong>Firewalls</strong><span>Slide or switch lanes</span></p></div></section>
      <a class="display-link" href="/?display=leaderboard" target="_blank" rel="noopener">${icon('external')} Open event leaderboard</a>
    </aside>
  </main>
  <footer><span>BUILT FOR THE FIUUTURE.</span><span>FIUU DAY <i>✳</i> AI SPECTRE 2026</span><span>CREATE. PLAY. COMPETE.</span></footer>
  <dialog id="join-dialog"><button class="dialog-close icon-button" data-close aria-label="Close">${icon('close')}</button><div class="eyebrow">TAKE THE CHASE WITH YOU</div><h2>Scan. Run. Repeat.</h2><p id="join-description">Connect your phone to the same Wi-Fi as this computer, then scan.</p><canvas id="join-qr"></canvas><label for="join-url">GAME ADDRESS</label><input id="join-url" readonly/><button class="button primary" id="copy-url">COPY GAME LINK ${icon('qr')}</button><p class="dialog-note">For access over mobile data, the game needs public hosting. Office Wi-Fi may block connections between devices.</p></dialog>
  <dialog id="avatar-dialog"><button class="dialog-close icon-button" data-close aria-label="Close">${icon('close')}</button><div class="eyebrow">MAIN CHARACTER ENERGY</div><h2>Make it your runner.</h2><p>Pick your colours, or put yourself in the chase.</p><div class="avatar-preview" id="avatar-preview">${icon('user')}</div><div class="color-picker">${['#c4ff59','#b18aff','#5cdbf0','#ff9b6b'].map((color,i)=>`<button class="color-option" data-color="${color}" style="--swatch:${color}" aria-label="${['Lime','Violet','Cyan','Orange'][i]} runner"></button>`).join('')}</div><label class="button subtle upload-button" for="selfie">${icon('user')} Upload / take a selfie<input id="selfie" type="file" accept="image/jpeg,image/png,image/webp" capture="user" hidden/></label><p class="dialog-note">Your selfie stays in this browser unless you choose AI generation. Use a centred, front-facing photo.</p><div class="ai-options"><label class="consent"><input type="checkbox" id="ai-consent"/> I agree to send my selfie to OpenAI to create an avatar.</label><label for="avatar-code">EVENT AI PASSCODE</label><input id="avatar-code" type="password" placeholder="Ask your event host" autocomplete="off"/><button class="button subtle" id="generate-avatar">${icon('spark')} Generate AI avatar</button><p class="dialog-note" id="ai-note"></p></div><p id="avatar-status" class="form-error" role="status"></p><button class="button primary" id="save-avatar">SAVE MY RUNNER ${icon('check')}</button><button class="avatar-link" id="reset-avatar">Use default character</button></dialog>
`;

$('#nickname').setAttribute('value',nickname);
let toastTimer:ReturnType<typeof setTimeout>;
function toast(message:string) { $('#game-toast').textContent=message;$('#game-toast').classList.add('visible');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('#game-toast').classList.remove('visible'),1600); }
function tone(frequency:number,duration=.06) {
  if(!soundOn)return;
  try { audio ||= new AudioContext(); void audio.resume();const osc=audio.createOscillator(),gain=audio.createGain();osc.connect(gain);gain.connect(audio.destination);osc.frequency.value=frequency;osc.type='sine';gain.gain.setValueAtTime(.06,audio.currentTime);gain.gain.exponentialRampToValueAtTime(.001,audio.currentTime+duration);osc.start();osc.stop(audio.currentTime+duration); } catch {}
}
const game = new RunnerGame($('#game'), {
  update(state) {
    $<HTMLButtonElement>('#preview-office').disabled=game.active;
    $<HTMLButtonElement>('#preview-outdoor').disabled=game.active;
    $<HTMLButtonElement>('#preview-suburban').disabled=game.active;
    $<HTMLSelectElement>('#route').disabled=game.active;
    $('#score').textContent=format(scoreFor(state.distance,state.coins));$('#coins').textContent=format(state.coins);
    const multiplier=speedAt(state.elapsed)/18;
    $('#speed').textContent=`${multiplier.toFixed(1)}×`;$('#speed-fill').style.width=`${(multiplier-1)/2.5*100}%`;
    $('#distance').textContent=`${format(state.distance)} m`;
    [...$('#lives').children].forEach((life,i)=>life.classList.toggle('lost',i>=state.lives));$('#lives').setAttribute('aria-label',`${state.lives} lives remaining`);
  },
  event(kind) { if(kind==='coin')gameAudio.coin();if(kind==='hit'){gameAudio.crash();toast('WATCH OUT — THE MONSTER IS CLOSER');navigator.vibrate?.(70);}if(kind==='speed'){tone(620,.15);toast(`SPEED UP! ${(speedAt(game.state.elapsed)/18).toFixed(1)}×`);} },
  end: state=>void finishRun(state), pause:()=>togglePause()
});
game.color=runnerColor;game.setPortrait(portrait);
function setScreen(next: 'landing' | 'setup' | 'playing') {
  if(document.activeElement instanceof HTMLElement)document.activeElement.blur();
  screen=next;document.body.dataset.screen=displayMode?'display':next;
  window.scrollTo({top:0,left:0,behavior:'instant'});
  if(next!=='playing'&&!game.active){
    game.state=freshRun();game.paused=false;game.office?.resetRunnerAnimation();
    $('#score').textContent='0';$('#coins').textContent='0';$('#speed').textContent='1.0×';$('#distance').textContent='0 m';
    [...$('#lives').children].forEach(life=>life.classList.remove('lost'));$('#lives').setAttribute('aria-label','3 lives remaining');
  }
  if(game.office)game.office.attract=next==='landing'&&!matchMedia('(prefers-reduced-motion: reduce)').matches;
  if(game.office&&next!=='playing'){game.office.preview=false;game.office.view=game.route;$('#back-game').hidden=true;for(const id of ['#preview-office','#preview-outdoor','#preview-suburban'])$(id).classList.remove('selected');}
  if(next==='setup') { $('#welcome').hidden=false;$('#result').hidden=true; }
  requestAnimationFrame(()=>{game.resize();if(next==='setup'&&window.innerWidth>700)$<HTMLInputElement>('#nickname').focus({preventScroll:true});});
  void refreshLeaderboard();
}
if(game.office)game.office.attract=!displayMode&&!matchMedia('(prefers-reduced-motion: reduce)').matches;
$('#enter-game').onclick=()=>setScreen('setup');
function backToArcade(){if(joining||countdown||game.active||saving)return;if(finishing){toast('Save your run before returning to the arcade.');return;}$('#result').hidden=true;setScreen('landing');}
$('#setup-back').onclick=backToArcade;$('#arcade-home').onclick=backToArcade;
let previewReturn:'welcome'|'result'='welcome';
function selectRoute(route:'office'|'outdoor'|'suburban'){
  game.route=route;if(game.office)game.office.view=route;
  $<HTMLSelectElement>('#route').value=route;
  $('#route-label').textContent=route==='office'?'FIUU HQ / OFFICE RUN':route==='outdoor'?'FIUU CITY / COMMERCIAL DISTRICT':'SUBURBAN AREA / NEIGHBOURHOOD RUN';
  if(game.office?.preview){$('#preview-office').classList.toggle('selected',route==='office');$('#preview-outdoor').classList.toggle('selected',route==='outdoor');$('#preview-suburban').classList.toggle('selected',route==='suburban');}
}
$<HTMLSelectElement>('#route').onchange=()=>{if(!joining&&!game.active&&!countdown)selectRoute($<HTMLSelectElement>('#route').value as 'office'|'outdoor'|'suburban');else $<HTMLSelectElement>('#route').value=game.route;};
function previewEnvironment(view:'office'|'outdoor'|'suburban'){
  if(joining||game.active||countdown)return;
  if(!game.office){toast('3D needs WebGL. This browser is using the 2D fallback.');return;}
  if(!game.office.preview)previewReturn=$('#result').hidden?'welcome':'result';
  selectRoute(view);
  game.office.view=view;game.office.preview=true;
  $('#welcome').hidden=true;$('#result').hidden=true;$('#hud').hidden=true;
  $('.speed-hud').hidden=true;$('.chase-hud').hidden=true;$('#back-game').hidden=false;
  $('#preview-office').classList.toggle('selected',view==='office');$('#preview-outdoor').classList.toggle('selected',view==='outdoor');$('#preview-suburban').classList.toggle('selected',view==='suburban');
}
$('#preview-office').onclick=()=>previewEnvironment('office');$('#preview-outdoor').onclick=()=>previewEnvironment('outdoor');$('#preview-suburban').onclick=()=>previewEnvironment('suburban');
$('#back-game').onclick=()=>{if(game.office){game.office.preview=false;game.office.view=game.route;}$('#'+previewReturn).hidden=false;$('#hud').hidden=false;$('.speed-hud').hidden=false;$('.chase-hud').hidden=false;$('#back-game').hidden=true;$('#preview-office').classList.remove('selected');$('#preview-outdoor').classList.remove('selected');$('#preview-suburban').classList.remove('selected');};
function updateSound() { $('#sound').innerHTML=icon(soundOn?'sound':'mute');$('#sound').setAttribute('aria-label',soundOn?'Mute sound':'Enable sound');$('#sound').setAttribute('aria-pressed',String(soundOn));$('#pause-sound').textContent=soundOn?'Mute sound':'Enable sound'; }
updateSound();$('#sound').onclick=()=>{soundOn=!soundOn;storage.set('fraudrun:sound',String(soundOn));gameAudio.setEnabled(soundOn);updateSound();if(soundOn)tone(520);};
$('#pause-sound').onclick=()=>$('#sound').click();
document.addEventListener('visibilitychange',()=>{if(document.hidden)gameAudio.pause();});
async function api(path:string,input?:unknown) {
  const response=await fetch(path,{method:input?'POST':'GET',headers:input?{'Content-Type':'application/json'}:undefined,body:input?JSON.stringify(input):undefined,signal:AbortSignal.timeout(path==='/api/avatar'?190000:12000)});
  const result=await response.json();if(!response.ok)throw new Error(result.error||'Could not connect. Please try again.');return result;
}
const wait=(ms:number)=>new Promise(resolve=>setTimeout(resolve,ms));
let bestLookup=0;
async function loadPersonalBest() {
  const name=cleanPlayerName($<HTMLInputElement>('#nickname').value), lookup=++bestLookup;
  if(countdown||game.active||saving)return;
  best=Number(storage.get(bestKey(name))||0);$('#personal-best').innerHTML=`${format(best)}<small>PTS</small>`;
  if(name.length<2||name.length>18)return;
  try {
    const result=await api(`/api/player?name=${encodeURIComponent(name)}`);
    if(lookup!==bestLookup||countdown||game.active||saving||playerNameKey($<HTMLInputElement>('#nickname').value)!==playerNameKey(name))return;
    best=result.best;storage.set(bestKey(name),String(best));$('#personal-best').innerHTML=`${format(best)}<small>PTS</small>`;
  } catch {} // Cached best remains visible while offline; starting a run fetches it again.
}
let bestTimer:ReturnType<typeof setTimeout>;
$('#nickname').addEventListener('input',()=>{bestLookup++;clearTimeout(bestTimer);bestTimer=setTimeout(()=>void loadPersonalBest(),350);});
void loadPersonalBest();
$('#start-form').addEventListener('submit',event=>{event.preventDefault();void startRun();});
async function startRun() {
  if(joining||countdown||game.active||saving)return;
  bestLookup++;
  const input=$<HTMLInputElement>('#nickname');nickname=cleanPlayerName(input.value);
  if(nickname.length<2||nickname.length>18){$('#start-error').textContent='Choose a nickname with 2–18 characters.';return;}
  joining=true;const audioReady=gameAudio.unlock();
  storage.set('fraudrun:name',nickname);$('#start-error').textContent='';
  const button=$<HTMLButtonElement>('#start');button.disabled=true;button.textContent='JOINING THE CHASE…';
  try {
    if(game.office && !await game.office.blockersReady)throw new Error('The game models could not load. Check your connection and reload to try again.');
    if(game.route==='suburban'&&game.office&&!await game.office.suburbanReady)throw new Error('The suburban map could not load. Check your connection and try reloading.');
    await Promise.all([audioReady,game.office?.monsterReady]);
    const run=await api('/api/runs/start',{name:nickname});token=run.token;finishing=null;
    best=run.best;storage.set(bestKey(nickname),String(best));$('#personal-best').innerHTML=`${format(best)}<small>PTS</small>`;
    setScreen('playing');countdown=true;$('#welcome').hidden=true;$('#result').hidden=true;$('#countdown').hidden=false;
    $('#pause-overlay').hidden=true;$('#pause').hidden=true;$('#pause').innerHTML=icon('pause');$('#pause').setAttribute('aria-label','Pause game');
    $('#score').textContent='0';$('#coins').textContent='0';$('#speed').textContent='1.0×';$('#distance').textContent='0 m';
    [...$('#lives').children].forEach(life=>life.classList.remove('lost'));$('#lives').setAttribute('aria-label','3 lives remaining');
    $<HTMLButtonElement>('#preview-office').disabled=true;$<HTMLButtonElement>('#preview-suburban').disabled=true;
    $<HTMLButtonElement>('#preview-outdoor').disabled=true;$<HTMLSelectElement>('#route').disabled=true;
    game.state={...game.state,elapsed:0,distance:0,coins:0,lives:3,lane:1,visualLane:1,jump:0,slide:0,entities:[],ended:false};
  } catch(error) {$('#start-error').textContent=error instanceof Error?error.message:'Could not start the game.';}
  finally{joining=false;button.disabled=false;button.innerHTML=`LET’S RUN ${icon('arrow')}`;}
  if(!countdown)return;
  game.office?.setMonsterIntro(true);gameAudio.beginIntro();
  $('#countdown').classList.add('monster-intro');$('#countdown p').textContent='THE MONSTER IS ON YOUR TAIL';
  for(const value of ['3','2','1','GO']) {$('#countdown-number').textContent=value;await wait(value==='GO'?350:750);}
  game.office?.setMonsterIntro(false);$('#countdown').classList.remove('monster-intro');
  $('#countdown').hidden=true;countdown=false;$('#pause').hidden=false;game.canvas.focus({preventScroll:true});game.start();
  gameAudio.start();
  if(document.hidden)togglePause();
}
function togglePause() {if(!game.active)return;game.paused=!game.paused;if(game.paused)gameAudio.pause();else gameAudio.resume();$('#pause-overlay').hidden=!game.paused;$('#pause').innerHTML=icon(game.paused?'play':'pause');$('#pause').setAttribute('aria-label',game.paused?'Resume game':'Pause game');}
$('#pause').onclick=togglePause;$('#resume').onclick=togglePause;
$('#quit').onclick=()=>{game.stop();$('#pause-overlay').hidden=true;void finishRun({...game.state});};
async function finishRun(state:RunState) {
  gameAudio.end(true);
  $<HTMLButtonElement>('#preview-office').disabled=false;$<HTMLButtonElement>('#preview-suburban').disabled=false;
  $<HTMLButtonElement>('#preview-outdoor').disabled=false;$<HTMLSelectElement>('#route').disabled=false;
  $('#pause').hidden=true;$('#pause-overlay').hidden=true;game.paused=false;finishing=state;
  lastScore=scoreFor(state.distance,state.coins);
  $('#final-score').textContent=format(lastScore);$('#final-distance').textContent=`${format(state.distance)}m`;$('#final-coins').textContent=format(state.coins);$('#final-speed').textContent=`${(speedAt(state.elapsed)/18).toFixed(1)}×`;
  $('#result-eyebrow').textContent=state.lives<=0?'THE MONSTER CAUGHT YOU':state.elapsed>=600?'DISTRICT LEGEND':'RUN COMPLETE';
  $('#result-title').textContent=lastScore>best?'A new personal best.':'What a run.';
  if(state.lives<=0){
    $<HTMLSelectElement>('#route').disabled=true;
    for(const id of ['#preview-office','#preview-outdoor','#preview-suburban'])$<HTMLButtonElement>(id).disabled=true;
    toast('CAUGHT BY THE CRAWL MONSTER');
    await wait(CATCH_REVEAL_MS);
    $<HTMLSelectElement>('#route').disabled=false;
    for(const id of ['#preview-office','#preview-outdoor','#preview-suburban'])$<HTMLButtonElement>(id).disabled=false;
  }
  $('#result').hidden=false;tone(260,.2);await saveRun();
}
async function saveRun() {
  if(!finishing||saving)return;saving=true;$('#save-status').textContent='Saving your run…';$('#retry-save').hidden=true;$<HTMLButtonElement>('#again').disabled=true;
  try {
    const saved=await api('/api/runs/finish',{token,duration:finishing.elapsed,distance:finishing.distance,coins:finishing.coins});
    best=saved.best;storage.set(bestKey(nickname),String(best));$('#personal-best').innerHTML=`${format(best)}<small>PTS</small>`;
    $('#save-status').textContent=`Saved! Your personal best ranks #${saved.rank}.`;finishing=null;void refreshLeaderboard();
  }catch(error){$('#save-status').textContent=`Score not saved: ${error instanceof Error?error.message:'connection failed'}`;$('#retry-save').hidden=false;}
  finally{saving=false;$<HTMLButtonElement>('#again').disabled=false;}
}
$('#retry-save').onclick=()=>void saveRun();
$('#again').onclick=()=>{if(finishing){$('#save-status').textContent='Retry saving first, or choose Change runner to discard this unsaved run.';return;}$('#result').hidden=true;$('#welcome').hidden=false;void startRun();};
$('#change-runner').onclick=()=>{finishing=null;nickname='';$<HTMLInputElement>('#nickname').value='';storage.remove('fraudrun:name');setScreen('setup');void loadPersonalBest();};
document.querySelectorAll<HTMLButtonElement>('[data-action]').forEach(button=>button.addEventListener('pointerdown',e=>{e.preventDefault();game.input(button.dataset.action as 'left');}));
let refreshing=false;
async function refreshLeaderboard() {
  if(refreshing)return;refreshing=true;
  try {
    const data=await api('/api/leaderboard');const list=$('#leaderboard');list.replaceChildren();
    data.entries.slice(0,displayMode?15:screen==='landing'?3:7).forEach((entry:{name:string;score:number},i:number)=>{
      const li=document.createElement('li');li.className=`leaderboard-row rank-${i+1}`;
      const rank=document.createElement('span');rank.className='rank-number';rank.textContent=String(i+1).padStart(2,'0');
      const avatar=document.createElement('span');avatar.className='board-avatar';avatar.textContent=entry.name.slice(0,2).toUpperCase();
      const name=document.createElement('strong');name.className='board-name';name.textContent=entry.name;
      const score=document.createElement('span');score.className='board-score';score.textContent=format(entry.score);
      li.append(rank,avatar,name,score);list.append(li);
    });
    $('#board-status').textContent=data.entries.length?'Your best run counts. Keep chasing.':'The board is wide open. Be the first to set a score.';
    $('#player-count').textContent=`${format(data.players)} runner${data.players===1?'':'s'}`;$('.live-label').classList.remove('disconnected');
  }catch{ $('#board-status').textContent='Leaderboard offline. Reconnecting shortly…';$('.live-label').classList.add('disconnected'); }
  finally{refreshing=false;}
}
$('#refresh-board').onclick=()=>void refreshLeaderboard();void refreshLeaderboard();setInterval(()=>{if(!document.hidden)void refreshLeaderboard();},5000);
async function loadConfig() {try{config=await api('/api/config');}catch{}updateAI();}
void loadConfig();
document.querySelectorAll<HTMLElement>('[data-close]').forEach(button=>button.onclick=()=>button.closest('dialog')?.close());
document.querySelectorAll('dialog').forEach(dialog=>dialog.addEventListener('click',e=>{if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();}}));
async function openJoin() {
  const url=config.public?config.joinUrl:['localhost','127.0.0.1'].includes(location.hostname)?config.joinUrl:location.origin;
  $<HTMLInputElement>('#join-url').value=url;
  $('#join-description').textContent=config.public?'Open your camera and scan to join the chase.':'Connect your phone to the same Wi-Fi as this computer, then scan.';
  $<HTMLDialogElement>('#join-dialog').showModal();await QRCode.toCanvas($<HTMLCanvasElement>('#join-qr'),url,{width:220,margin:2,color:{dark:'#121622',light:'#ffffff'}});
}
$('#join-top').onclick=()=>void openJoin();$('#join-card').onclick=()=>void openJoin();
$('#copy-url').onclick=async()=>{const input=$<HTMLInputElement>('#join-url');try{await navigator.clipboard.writeText(input.value);$('#copy-url').textContent='LINK COPIED';}catch{input.focus();input.select();$('#copy-url').textContent='SELECTED — COPY THE LINK';}setTimeout(()=>$('#copy-url').innerHTML=`COPY GAME LINK ${icon('qr')}`,2500);};

let draftPortrait=portrait,draftColor=runnerColor,rawSelfie:string|null=null,generating=false;
function previewAvatar(){const preview=$('#avatar-preview');preview.style.setProperty('--runner-color',draftColor);preview.replaceChildren();if(draftPortrait){const image=new Image();image.src=draftPortrait;image.alt='Your runner avatar';preview.append(image);}else preview.innerHTML=icon('user');document.querySelectorAll<HTMLElement>('[data-color]').forEach(button=>{const selected=button.dataset.color===draftColor;button.classList.toggle('selected',selected);button.setAttribute('aria-pressed',String(selected));});}
function updateAI(){const enabled=config.aiEnabled;const button=$<HTMLButtonElement>('#generate-avatar');button.disabled=!enabled||generating||!rawSelfie;$('#ai-note').textContent=enabled?'AI generation can take a minute and uses the event host’s API credits. Your photo is sent only when you press Generate.':'AI generation is not configured yet. Upload a selfie to use it directly, or pick a default runner.';}
$('#avatar').onclick=()=>{draftPortrait=portrait;draftColor=runnerColor;rawSelfie=null;$('#avatar-status').textContent='';$<HTMLInputElement>('#ai-consent').checked=false;previewAvatar();updateAI();$<HTMLDialogElement>('#avatar-dialog').showModal();};
document.querySelectorAll<HTMLElement>('[data-color]').forEach(button=>button.onclick=()=>{draftColor=button.dataset.color!;previewAvatar();});
async function resizeImage(source:string,size:number):Promise<string>{return new Promise((resolve,reject)=>{const image=new Image();image.onload=()=>{const canvas=document.createElement('canvas');canvas.width=size;canvas.height=size;const ctx=canvas.getContext('2d')!;const side=Math.min(image.naturalWidth,image.naturalHeight);ctx.drawImage(image,(image.naturalWidth-side)/2,(image.naturalHeight-side)/2,side,side,0,0,size,size);resolve(canvas.toDataURL('image/jpeg',.88));};image.onerror=()=>reject(new Error('Could not read that image. Try a JPG or PNG.'));image.src=source;});}
$('#selfie').addEventListener('change',async()=>{const input=$<HTMLInputElement>('#selfie'),file=input.files?.[0];if(!file)return;if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>12_000_000){$('#avatar-status').textContent='Choose a JPG, PNG or WebP under 12 MB.';return;}const url=URL.createObjectURL(file);try{rawSelfie=await resizeImage(url,768);draftPortrait=await resizeImage(url,256);$('#avatar-status').textContent='Selfie ready. Save it directly or generate an AI avatar.';previewAvatar();updateAI();}catch(error){$('#avatar-status').textContent=(error as Error).message;}finally{URL.revokeObjectURL(url);input.value='';}});
$('#generate-avatar').onclick=async()=>{if(!rawSelfie||generating)return;if(!$<HTMLInputElement>('#ai-consent').checked){$('#avatar-status').textContent='Please agree to send your selfie before generating.';return;}generating=true;updateAI();$<HTMLButtonElement>('#save-avatar').disabled=true;$('#avatar-status').textContent='Creating your AI runner… this can take a minute.';try{const result=await api('/api/avatar',{image:rawSelfie,code:$<HTMLInputElement>('#avatar-code').value,consent:true});draftPortrait=await resizeImage(result.image,256);previewAvatar();$('#avatar-status').textContent='Your AI avatar is ready. Save your runner to use it.';}catch(error){$('#avatar-status').textContent=(error as Error).message;}finally{generating=false;updateAI();$<HTMLButtonElement>('#save-avatar').disabled=false;}};
$('#save-avatar').onclick=()=>{portrait=draftPortrait;runnerColor=draftColor;storage.set('fraudrun:color',runnerColor);if(portrait)storage.set('fraudrun:portrait',portrait);else storage.remove('fraudrun:portrait');game.color=runnerColor;game.setPortrait(portrait);$<HTMLDialogElement>('#avatar-dialog').close();};
$('#reset-avatar').onclick=()=>{draftPortrait=null;rawSelfie=null;previewAvatar();updateAI();};
if(displayMode)game.stop();
