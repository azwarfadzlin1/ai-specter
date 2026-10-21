import {FriendPhotoPanel} from './friend-photo-panel.ts';
import {createHowToPlay} from './how-to-play.ts';
import {ACHIEVEMENTS,parseProgress,recordProgress,progressKey} from './achievements.ts';
import {openPanel,syncPanels} from './panel-navigation.ts';
import './powerups.css';
import './character-store.css';
import {CharacterStore} from './character-store.ts';
import {CHARACTERS,type CharacterId,type StoreProfile} from './character-catalog.ts';
import {MAP_HAZARDS,HAZARD_NAMES,hazardInstruction} from './rules.ts';
import './style.css';
import './neon.css';
import './responsive.css';
import './map-carousel.css';
import './arcade-menu.css';
import './menu-polish.css';
import './navigation-polish.css';
import './ui-refinement.css';
import './mobile-flow.css';
import './brand-controls.css';
import {MapCarousel,RUN_MAPS,type RunMap} from './map-carousel.ts';
import QRCode from 'qrcode';
import { RunnerGame } from './game.ts';
import { GameAudio } from './game-audio.ts';
import { CATCH_REVEAL_MS } from './chase.ts';
import { laneCount, ABILITIES, POWERUPS, freshRun, difficultyAt, scoreFor, speedAt, type RunState } from './rules.ts';
import { cleanPlayerName, playerNameKey } from './player-name.ts';

import {icon} from './ui-icons.ts';
const $ = <T extends HTMLElement = HTMLElement>(selector:string) => document.querySelector<T>(selector)!;
const format = (n:number) => Math.floor(n).toLocaleString('en-US');
const storage = { get(key:string) { try { return localStorage.getItem(key); } catch { return null; } }, set(key:string,value:string) { try { localStorage.setItem(key,value); } catch {} }, remove(key:string) { try { localStorage.removeItem(key); } catch {} } };
let nickname = storage.get('fraudrun:name') || '';
let soundOn = storage.get('fraudrun:sound') !== 'false';
let config = { joinUrl:location.origin, public:false };
let token = '', joining=false, finishing:RunState|null = null, saving=false;
const bestKey = (name:string) => `fraudrun:best:${playerNameKey(name)}`;
let best = Number(storage.get(bestKey(nickname))||0), lastScore=0;
let homeProfile:StoreProfile|null=null;
let audio:AudioContext|null=null;
const gameAudio=new GameAudio(soundOn,message=>toast(message));
const displayMode = new URLSearchParams(location.search).get('display') === 'leaderboard';
let screen: 'landing' | 'maps' | 'setup' | 'playing' = 'landing';
document.body.dataset.screen = displayMode ? 'display' : screen;
history.replaceState({fiuuScreen:screen},'');

document.querySelector('#app')!.innerHTML = `
  <header class="topbar">
    <a class="brand" href="/" aria-label="Fiuu Run home"><img class="brand-logo" src="/Fiuu_Logo-01.png" alt="Fiuu" width="3334" height="1250"/><span class="brand-divider"></span><span class="brand-event">AI SPECTRE<span>FIUU DAY / 2026</span></span></a>
    <div class="top-actions"><span class="event-pill"><i></i> THE CHASE IS ON</span><button class="icon-button" id="sound" aria-label="Enable sound"></button></div>
  </header>
  <main class="layout ${displayMode?'display-mode':''}">
    <section class="intro">
      <div class="eyebrow"><span class="tiny-line"></span> THE AI SPECTRE ARCADE</div>
      <h1>FIUU<br><span>RUN</span><span class="title-period">.</span></h1>
      <nav class="arcade-nav" aria-label="Arcade menu"><button type="button" id="store-side" class="arcade-menu-card"><span class="menu-symbol">${icon('store')}</span><span><strong>RUNNER STORE</strong><small>CHARACTERS</small></span><b>↗</b></button><a href="/leaderboard.html" class="arcade-menu-card"><span class="menu-symbol">${icon('trophy')}</span><span><strong>LEADERBOARD</strong><small>TOP 30</small></span><b>↗</b></a></nav><p class="intro-description">Your office. A whole new chase.<br>Run through Fiuu HQ. Dodge the chaos.<br>Make your way to the top.</p>
      <div class="event-tag">22 OCT 2026 <span>/</span> FIUU DAY</div>
      <div class="mission-card"><div class="mission-icon">${icon('bolt')}</div><div><strong>It only gets faster.</strong><p>The longer you survive, the faster the city moves. How long can you last?</p></div></div>
      <div class="best-card"><span>YOUR PERSONAL BEST</span><strong id="personal-best">${format(best)}<small>PTS</small></strong></div>
    </section>
    <section class="game-section" aria-label="Fiuu Run game">
      <div class="game-topline"><button id="arcade-home" aria-label="Go to home">${icon('home')}<span>HOME</span></button><span><i></i> <span id="route-label">FIUU HQ / OFFICE RUN</span></span><span>3D RUNNER <span class="purple">/ 01</span></span></div>
      <div class="home-profile"><img id="home-avatar" src="/models/previews/leonard.webp" alt="Equipped runner"/><div><strong id="home-name">Welcome, runner</strong><span id="home-runner">Leonard · Second Wind</span></div><span class="home-wallet">ƒ <b id="home-balance">—</b></span><button id="edit-runner" aria-label="Change runner name">${icon('user')}</button></div><div class="game-frame">
        <div class="mobile-game-brand"><img class="game-logo" src="/Fiuu_Logo-01.png" alt="Fiuu" width="3334" height="1250"/><strong>FIUU <em>RUN.</em></strong></div><canvas id="game" aria-label="Three-lane runner. Use arrow keys or swipe to dodge, jump and slide." tabindex="0"></canvas>
        <section id="map-picker" hidden></section><div class="launch-strip"><span>YOUR OFFICE. A WHOLE NEW CHASE.</span><button id="enter-game" class="button primary">PLAY ${icon('arrow')}</button><small>NO DOWNLOAD. JUST RUN.</small></div><div class="hud" id="hud"><div class="hud-score"><span>SCORE</span><strong id="score">0</strong></div><div class="hud-coins"><span class="coin-symbol">ƒ</span><strong id="coins">0</strong></div><button class="icon-button" id="pause" aria-label="Pause game" hidden>${icon('pause')}</button></div>
        <div class="speed-hud"><span>${icon('bolt')}<strong id="speed">1.0×</strong> SPEED</span><small class="difficulty-label" id="difficulty">LV 1 · WARMUP</small><div class="speed-track"><i id="speed-fill"></i></div></div>
        <div class="overlay" id="welcome"><div class="welcome-card"><button type="button" class="selected-map-chip" id="change-map" aria-label="Change selected map"><img id="selected-map-image" alt=""/><span><small>MAP</small><strong id="selected-map-name">Fiuu HQ</strong></span><b>${icon('chevron')}</b></button><div class="game-badge">${icon('shield')}</div><div class="eyebrow">READY, RUNNER?</div><h2>READY TO<br><em>RUN?</em></h2><p>Collect coins. Dodge obstacles. Three hits ends your run.</p><p class="setup-ability" id="setup-ability">Second Wind · Restore one heart, once per run.</p><details class="run-help"><summary>How to play</summary><div class="control-guide"><div><span class="control-keys"><kbd>←</kbd><kbd>→</kbd><small>A / D</small></span><span><b>Change lanes</b><small>Swipe left / right</small></span></div><div><span class="control-keys"><kbd>↑</kbd><small>W</small></span><span><b>Jump</b><small>Swipe up</small></span></div><div><span class="control-keys"><kbd>↓</kbd><small>S</small></span><span><b>Slide</b><small>Swipe down</small></span></div><div><span class="control-keys"><kbd class="space-key">SPACE</kbd></span><span><b>Ability</b><small>Tap the ability button</small></span></div></div><div class="powerup-legend">${[['heart','Heal'],['shield','Shield'],['magnet','Magnet'],['double','2× coins']].map(([key,label])=>`<span>${icon(key)}${label}</span>`).join('')}</div></details><p class="setup-hazards" id="setup-hazards"></p><form id="start-form"><label for="nickname">YOUR RUNNER NAME</label><input id="nickname" name="nickname" maxlength="18" minlength="2" required placeholder="Enter your nickname" autocomplete="nickname"/><button class="button primary" id="start" type="submit">LET’S RUN ${icon('arrow')}</button></form><button type="button" class="button subtle setup-action store-open" id="store-setup">${icon('store')} STORE</button><button type="button" class="button subtle setup-action" id="setup-back">${icon('back')} MAPS</button><div class="form-error" id="start-error" role="status"></div></div></div>
        <div class="overlay" id="pause-overlay" hidden><div class="welcome-card"><div class="eyebrow">TAKE A BREATHER</div><h2>Paused.</h2><p>Ready when you are.</p><button class="button primary" id="resume">RESUME ${icon('play')}</button><button class="button subtle" id="quit">End this run</button><button class="avatar-link" id="pause-sound">Mute sound</button></div></div>
        <div class="overlay" id="result" hidden><div class="welcome-card result-card"><div class="game-badge">${icon('trophy')}</div><div class="eyebrow" id="result-eyebrow">THE MONSTER CAUGHT YOU</div><h2 id="result-title">What a run.</h2><div class="final-score" id="final-score">0</div><span class="score-label">TOTAL POINTS</span><div class="result-stats"><div><strong id="final-distance">0m</strong><span>DISTANCE</span></div><div><strong id="final-coins">0</strong><span>TOKENS</span></div><div><strong id="final-speed">1.0×</strong><span>TOP SPEED</span></div></div><p id="save-status" role="status">Saving your run…</p><button class="button subtle small" id="retry-save" hidden>Retry saving score</button><button class="button subtle" id="leave-unsaved" hidden>Leave without saving</button><button class="button primary" id="again">RUN AGAIN ${icon('arrow')}</button><button type="button" class="button subtle setup-action store-open" id="store-result">${icon('store')} STORE</button><button class="button subtle setup-action" id="change-runner">${icon('back')} CHANGE MAP</button><button type="button" class="result-achievements" id="result-achievements" aria-label="View unlocked achievements" hidden></button><button type="button" class="button subtle setup-action" id="result-home">${icon('home')} HOME</button></div></div>
        <div class="powerup-hud" id="powerup-hud" aria-label="Active power-ups"></div><button type="button" id="ability" class="ability-button" aria-label="Use character ability"><strong id="ability-name">Second Wind</strong><span id="ability-status">SPACE · READY</span></button><div class="game-toast" id="game-toast" aria-live="polite"></div>
        <div class="chase-hud"><span>${icon('shield')} PURSUER DISTANCE</span><div id="lives" role="img" aria-label="3 lives remaining"><i>♥</i><i>♥</i><i>♥</i></div></div>
      </div>
      <div class="game-bottomline"><span>${icon('shield')} STAY SHARP. STAY AHEAD.</span><span id="distance">0 m</span></div>
      <div class="touch-controls" aria-label="Game controls"><button data-action="left" aria-label="Move left">${icon('left')}</button><button data-action="jump" aria-label="Jump">${icon('up')}<span>JUMP</span></button><button data-action="slide" aria-label="Slide">${icon('down')}<span>SLIDE</span></button><button data-action="right" aria-label="Move right">${icon('right')}</button></div>
    </section>
    <aside class="side-panel"><nav class="mobile-arcade-nav" aria-label="Arcade shortcuts"><button type="button" id="store-mobile">${icon('store')} STORE</button><a href="/leaderboard.html">${icon('trophy')} TOP 30</a></nav>
      <section class="leaderboard-card"><div class="panel-heading"><div><div class="eyebrow">THE ONES TO BEAT</div><h2>${icon('trophy')} <span class="standings-title">Top runners</span></h2></div><span class="live-label"><i></i> LIVE</span></div><div class="leaderboard-columns"><span>RANK / RUNNER</span><span>POINTS</span></div><ol id="leaderboard"></ol><p class="board-status" id="board-status" role="status">Connecting to the leaderboard…</p><div class="leaderboard-footer"><span id="player-count">0 runners</span><button id="refresh-board">${icon('refresh')} Refresh</button></div></section>
      <button class="phone-card" id="join-card"><div class="qr-mini">${icon('qr')}</div><div><strong>Your phone. Your high score.</strong><p>Scan, run, compete.<br>No download needed.</p></div>${icon('arrow')}</button>
      <section class="obstacle-card"><h2>KNOW YOUR OBSTACLES</h2><div><span class="enemy amber-enemy">≋</span><p><strong>Guardrails</strong><span>Jump or change lanes</span></p></div><div><span class="enemy pink-enemy">✳</span><p><strong>Space mines</strong><span>Jump or go around</span></p></div><div><span class="enemy amber-enemy">▲</span><p><strong>Traffic cones</strong><span>Jump or dodge</span></p></div></section>

    </aside>
  </main>
  <footer><span>BUILT FOR THE FIUUTURE.</span><span>FIUU DAY <i>✳</i> AI SPECTRE 2026</span><span>CREATE. PLAY. COMPETE.</span></footer>
  <nav class="bottom-nav" aria-label="Main navigation"><button data-nav="home" aria-label="Home">${icon('home')}<span>Home</span></button><button data-nav="store" aria-label="Runner Store">${icon('store')}<span>Store</span></button><button data-nav="awards" aria-label="Achievements">${icon('medal')}<span>Badges</span></button><button data-nav="photo" aria-label="Photo obstacle">${icon('camera')}<span>Photo</span></button><button data-nav="ranks" aria-label="Leaderboard">${icon('trophy')}<span>Ranks</span></button></nav>
  <dialog class="flow-dialog" id="achievements-dialog"><div class="dialog-toolbar"><button class="panel-back" data-close aria-label="Back from achievements">${icon('back')} Back</button><strong>Achievements</strong><button class="panel-close" data-close aria-label="Close achievements">${icon('close')}</button></div><div class="panel-content"><h2>Your milestones.</h2><p id="achievement-player"></p><div class="achievement-list"></div><p class="privacy-note">Saved runs on this device. No coins are awarded for badges.</p></div></dialog>
  <dialog class="flow-dialog" id="ranks-dialog"><div class="dialog-toolbar"><button class="panel-back" data-close aria-label="Back from leaderboard">${icon('back')} Back</button><strong>Leaderboard</strong><button class="panel-close" data-close aria-label="Close leaderboard">${icon('close')}</button></div><div class="panel-content"><h2>The top 30.</h2><p>One name. Your best run.</p><ol id="all-runners"></ol><p id="ranks-status" role="status">Loading…</p></div></dialog>
  <div class="desktop-tools"><button id="open-achievements" class="arcade-menu-card"><span class="menu-symbol">${icon('medal')}</span><span><strong>ACHIEVEMENTS</strong><small>YOUR MILESTONES</small></span><b>↗</b></button><button id="open-photo" class="arcade-menu-card"><span class="menu-symbol">${icon('camera')}</span><span><strong>PHOTO OBSTACLE</strong><small>ADD A FAMILIAR FACE</small></span><b>↗</b></button></div>
  <dialog id="join-dialog"><div class="dialog-toolbar"><span>PLAY ON YOUR PHONE</span><button type="button" class="dialog-close" data-close aria-label="Close phone link">${icon('close')} CLOSE</button></div><h2>Play on your phone</h2><p id="join-description">Connect your phone to the same Wi-Fi as this computer, then scan.</p><canvas id="join-qr"></canvas><label for="join-url">GAME ADDRESS</label><input id="join-url" readonly/><button class="button primary" id="copy-url">COPY GAME LINK ${icon('qr')}</button></dialog>

`;

$('.arcade-nav').append(...$('.desktop-tools').children);$('.desktop-tools').remove();
$('#nickname').setAttribute('value',nickname);
let toastTimer:ReturnType<typeof setTimeout>;
function toast(message:string) { $('#game-toast').textContent=message;$('#game-toast').classList.add('visible');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('#game-toast').classList.remove('visible'),1600); }
function tone(frequency:number,duration=.06) {
  if(!soundOn)return;
  try { audio ||= new AudioContext(); void audio.resume();const osc=audio.createOscillator(),gain=audio.createGain();osc.connect(gain);gain.connect(audio.destination);osc.frequency.value=frequency;osc.type='sine';gain.gain.setValueAtTime(.06,audio.currentTime);gain.gain.exponentialRampToValueAtTime(.001,audio.currentTime+duration);osc.start();osc.stop(audio.currentTime+duration); } catch {}
}
const game = new RunnerGame($('#game'), {
  update(state) {
    $('#score').textContent=format(scoreFor(state.distance,state.coins));$('#coins').textContent=format(state.coins);
    const ability=ABILITIES[state.character],button=$<HTMLButtonElement>('#ability');button.hidden=!game.active||game.paused||state.ended;$('#powerup-hud').hidden=button.hidden;
    $('#ability-name').textContent=ability.name;
    button.disabled=game.paused||state.ended||state.character==='swat'||state.cooldown>0||((state.character==='leonard'||state.character==='civic')&&(state.abilityUsed||state.lives>=3));
    $('#ability-status').textContent=state.character==='swat'?(state.armour?'ARMOUR READY':`RECHARGE ${Math.ceil(state.cooldown)}s`):state.cooldown>0?`${Math.ceil(state.cooldown)}s COOLDOWN`:(state.character==='leonard'||state.character==='civic')?(state.abilityUsed?'USED THIS RUN':state.lives>=3?'HEALTH FULL':'SPACE · HEAL'):'SPACE · READY';
    const badges=(['shield','magnet','double'] as const).filter(kind=>state[kind]>0).map(kind=>`<span class="effect-chip effect-${kind}" aria-label="${POWERUPS[kind].name}, ${Math.ceil(state[kind])} seconds">${icon(kind)}<b>${kind==='double'?'2×':kind==='magnet'?'Magnet':'Shield'}</b><span>${Math.ceil(state[kind])}s</span></span>`);
    if(state.ghost>0)badges.push(`<span class="effect-chip">${icon('spark')} Ghost ${Math.ceil(state.ghost)}s</span>`);
    const hud=$('#powerup-hud'),markup=badges.join('');if(hud.innerHTML!==markup)hud.innerHTML=markup;
    const multiplier=speedAt(state.elapsed)/18;
    $('#difficulty').textContent=`LV ${difficultyAt(state.elapsed).level} · ${difficultyAt(state.elapsed).name}`;$('#speed').textContent=`${multiplier.toFixed(1)}×`;$('#speed-fill').style.width=`${(multiplier-1)/2.5*100}%`;
    $('#distance').textContent=`${format(state.distance)} m`;
    [...$('#lives').children].forEach((life,i)=>life.classList.toggle('lost',i>=state.lives));$('#lives').setAttribute('aria-label',`${state.lives} lives remaining`);
  },
  event(kind) { if(['heart','shield','magnet','double','blocked','destroyed','thrown','expired','ability'].includes(kind)){gameAudio.power(kind,game.state.character);if(kind in POWERUPS)toast(`${POWERUPS[kind as keyof typeof POWERUPS].name} COLLECTED`);if(kind==='blocked')toast('PROTECTION ABSORBED THE HIT');if(kind==='ability')toast(`${ABILITIES[game.state.character].name.toUpperCase()} ACTIVATED`);}  if(kind==='coinMiss')gameAudio.missCoin();if(kind==='coin')gameAudio.coin();if(kind==='hit'){gameAudio.crash(game.state.character);toast(game.route==='racing'?'WATCH OUT — THE POLICE ARE CLOSER':'WATCH OUT — THE PURSUER IS CLOSER');navigator.vibrate?.(70);}if(kind==='speed'){tone(620,.15);toast(`LEVEL ${difficultyAt(game.state.elapsed).level} · ${difficultyAt(game.state.elapsed).name}!`);} },
  end: state=>void finishRun(state), pause:()=>togglePause()
});
$('#ability').onclick=()=>game.useAbility();
game.color='#c4ff59';game.setPortrait(null);
function syncHome(){
 const name=cleanPlayerName($<HTMLInputElement>('#nickname').value),id=homeProfile?.equipped||game.character;
 $('#home-name').textContent=name||'Welcome, runner';$('#home-runner').textContent=CHARACTERS.find(c=>c.id===id)!.name+' · '+ABILITIES[id].name;
 $('#home-balance').textContent=homeProfile?format(homeProfile.balance):'—';
 for(const selector of ['#home-avatar','#map-avatar']){const image=document.querySelector<HTMLImageElement>(selector);if(image)image.src=`/models/previews/${id}.webp`;}
 const label=document.querySelector('#map-runner-label');if(label)label.textContent=CHARACTERS.find(c=>c.id===id)!.name;
}
function setScreen(next: 'landing' | 'maps' | 'setup' | 'playing',fromHistory=false) {
  if(next==='setup')next='maps';
  if(!fromHistory&&screen!==next)history.pushState({fiuuScreen:next},'');
  if(document.activeElement instanceof HTMLElement)document.activeElement.blur();
  screen=next;document.body.dataset.screen=displayMode?'display':next;
  if(next!=='playing')gameAudio.menu(!displayMode);
  $('.side-panel').setAttribute('aria-label','Top runners');
  syncHome();
  window.scrollTo({top:0,left:0,behavior:'instant'});
  if(next!=='playing'&&!game.active){
    game.state=freshRun();game.paused=false;game.office?.resetRunnerAnimation();
    $('#difficulty').textContent='LV 1 · WARMUP';$('#score').textContent='0';$('#coins').textContent='0';$('#speed').textContent='1.0×';$('#distance').textContent='0 m';
    [...$('#lives').children].forEach(life=>life.classList.remove('lost'));$('#lives').setAttribute('aria-label','3 lives remaining');
  }
  if(game.office)game.office.attract=next==='landing'&&!matchMedia('(prefers-reduced-motion: reduce)').matches;
  if(game.office&&next!=='playing'){game.office.preview=next==='maps';game.office.view=game.route;}
  $('#map-picker').hidden=next!=='maps';
  $('#arcade-home').innerHTML=`${icon('back')} Back`;
  $('#arcade-home').setAttribute('aria-label','Back to home');
  if(next==='maps'){
    $('#welcome').hidden=true;$('#result').hidden=true;mapCarousel.show(game.route);
    void loadMapPreview('office');void loadMapPreview('outdoor',game.office?.cityReady);void loadMapPreview('suburban',game.office?.suburbanReady);void loadMapPreview('racing',game.office?.racingReady);
  }
  requestAnimationFrame(()=>{game.resize();if(next==='maps'&&window.innerWidth>700)$<HTMLInputElement>('#nickname').focus({preventScroll:true});});
  void refreshLeaderboard();if(next==='landing')void loadPersonalBest();
}
if(game.office)game.office.attract=!displayMode&&!matchMedia('(prefers-reduced-motion: reduce)').matches;
$('#enter-game').onclick=()=>setScreen('maps');$('#edit-runner').onclick=()=>setScreen('maps');
function backToArcade(){if(joining||game.active||saving)return;if(finishing){toast('Save your run before returning to the arcade.');return;}$('#result').hidden=true;setScreen('landing');}
function openMapSelection(){if(joining||game.active||saving)return;if(finishing){toast('Save your run before changing maps.');return;}setScreen('maps');}
$('#result-home').onclick=backToArcade;
$('#setup-back').onclick=openMapSelection;$('#change-map').onclick=openMapSelection;
$('#arcade-home').onclick=backToArcade;
$('.brand').onclick=e=>{e.preventDefault();backToArcade();};
const hazardArtwork=new Map<string,string>();
function updateHazardGuide(route:RunMap){
  document.querySelectorAll<HTMLImageElement>('[data-model-art]').forEach(img=>{if(img.src)hazardArtwork.set(img.dataset.modelArt!,img.src);});
  const hazards=MAP_HAZARDS[route];
  $('#setup-hazards').textContent='AVOID: '+hazards.map(kind=>HAZARD_NAMES[kind]+' ('+(hazardInstruction(kind).startsWith('SLIDE')?'slide':'jump')+')').join(' · ');
  /* Guide lives beside the game and in the mobile setup. */
  $('.obstacle-card').innerHTML='<h2>AVOID ON THIS MAP</h2>'+hazards.map(kind=>`<div><span class="enemy amber-enemy">↑</span><p><strong>${HAZARD_NAMES[kind]}</strong><span>${hazardInstruction(kind).toLowerCase()}</span></p></div>`).join('');
  document.querySelectorAll<HTMLImageElement>('[data-model-art]').forEach(img=>{const art=hazardArtwork.get(img.dataset.modelArt!);if(art)img.src=art;});
}
document.addEventListener('blocker-art',event=>{
  const {kind,url}=(event as CustomEvent<{kind:string;url:string}>).detail;hazardArtwork.set(kind,url);
  document.querySelectorAll<HTMLImageElement>(`[data-model-art="${kind}"]`).forEach(img=>img.src=url);
});
function selectRoute(route:RunMap){
  game.canvas.setAttribute('aria-label',`${laneCount(route)}-lane runner. Use arrow keys or swipe to dodge, jump and slide.`);
  game.route=route;if(game.office)game.office.view=route;
  const map=RUN_MAPS.find(map=>map.id===route)!;
  $('#route-label').textContent=map.label;$('#selected-map-name').textContent=map.name;
  const preview=mapPreviews.get(route),image=$<HTMLImageElement>('#selected-map-image');
  if(preview)image.src=preview;else image.removeAttribute('src');
  updateHazardGuide(route);
  storage.set('fraudrun:map',route);
}
const mapPreviews=new Map<RunMap,string>();
const loadingPreviews=new Set<RunMap>();
const savedMap=storage.get('fraudrun:map');
const mapCarousel=new MapCarousel($('#map-picker'),selectRoute,route=>{selectRoute(route);void startRun();});
// One map/name/start screen. Reuse the existing validated form and handlers.
const runPanel=document.createElement('div');runPanel.className='map-run-panel';
runPanel.innerHTML='<div class="map-runner"><img id="map-avatar" src="/models/previews/leonard.webp" alt="Equipped runner"/><span id="map-runner-label">Leonard</span><button id="map-store" type="button" aria-label="Open Runner Store">'+icon('store')+' Runner Store</button></div>';
$('#map-picker').append(runPanel);runPanel.append($('#start-form'));
const guide=$('.run-help');guide.append($('#setup-ability'),$('#setup-hazards'));runPanel.append(createHowToPlay(guide));$('#start-form').append($('#start-error'));
$('#nickname').setAttribute('aria-describedby','start-error');$('#start').innerHTML=`RUN ${icon('arrow')}`;
const initialMap=RUN_MAPS.find(map=>map.id===savedMap)?.id||'office';
mapCarousel.show(initialMap);
async function loadMapPreview(route:RunMap,ready?:Promise<unknown>){
  if(mapPreviews.has(route)||loadingPreviews.has(route))return;
  if(!game.office){mapCarousel.previewUnavailable(route);return;}
  loadingPreviews.add(route);
  try{
    if(await ready===false)throw new Error('Map not loaded');
    // Capturing swaps the scene briefly; never run it during an active game.
    if(game.active)return;
    const image=game.office.captureMapPreview(route);mapPreviews.set(route,image);mapCarousel.setPreview(route,image);
    if(game.route===route)$<HTMLImageElement>('#selected-map-image').src=image;
  }catch{mapCarousel.previewUnavailable(route);}
  finally{loadingPreviews.delete(route);}
}
void loadMapPreview('office');void loadMapPreview('outdoor',game.office?.cityReady);void loadMapPreview('suburban',game.office?.suburbanReady);void loadMapPreview('racing',game.office?.racingReady);
function updateSound() {
  const pending=soundOn&&gameAudio.needsGesture,button=$('#sound');
  button.innerHTML=icon(pending?'play':soundOn?'sound':'mute');
  const label=pending?'Play background music':soundOn?'Mute sound':'Enable sound';
  button.setAttribute('aria-label',label);button.setAttribute('title',label);button.setAttribute('aria-pressed',String(soundOn&&!pending));button.classList.toggle('sound-pending',pending);
  $('#pause-sound').textContent=pending?'Play sound':soundOn?'Mute sound':'Enable sound';
}
gameAudio.onStateChange=updateSound;
updateSound();$('#sound').onclick=()=>{
  if(soundOn&&gameAudio.needsGesture){void gameAudio.unlock();return;}
  soundOn=!soundOn;storage.set('fraudrun:sound',String(soundOn));gameAudio.setEnabled(soundOn);updateSound();if(soundOn)tone(520);
};
$('#pause-sound').onclick=()=>$('#sound').click();
document.addEventListener('visibilitychange',()=>{gameAudio.setVisible(!document.hidden);if(!document.hidden&&soundOn)void gameAudio.unlock();});
// Preload immediately and attempt autoplay. Mobile browsers may require a completed tap.
gameAudio.menu(!displayMode);gameAudio.setVisible(!document.hidden);
if(soundOn&&!displayMode)void gameAudio.unlock();
const unlockTheme=(event:Event)=>{
  if((event.target as Element)?.closest?.('#sound,#pause-sound'))return;
  if(soundOn&&gameAudio.needsGesture)void gameAudio.unlock();
};
for(const event of ['pointerdown','pointerup','touchend','keydown'])document.addEventListener(event,unlockTheme,{capture:true,passive:true});
async function api(path:string,input?:unknown) {
  const response=await fetch(path,{method:input?'POST':'GET',headers:input?{'Content-Type':'application/json'}:undefined,body:input?JSON.stringify(input):undefined,signal:AbortSignal.timeout(12000)});
  const result=await response.json();if(!response.ok)throw new Error(result.error||'Could not connect. Please try again.');return result;
}
async function applyCharacter(id:CharacterId){
  const ready=game.office?await game.office.setCharacter(id):true;
  if(ready){game.character=id;const ability=ABILITIES[id];$('#setup-ability').textContent=`${ability.name} · ${ability.description}`;syncHome();}
  return ready;
}
const characterStore=new CharacterStore(api,name=>{
  nickname=cleanPlayerName(name);$<HTMLInputElement>('#nickname').value=nickname;storage.set('fraudrun:name',nickname);void loadPersonalBest();
},applyCharacter);
$('#store-dialog').addEventListener('close',()=>void loadPersonalBest());
function openStore(){
  if(game.active||joining||saving)return;
  if(finishing){toast('Save this run before spending your coins.');return;}
  characterStore.open(cleanPlayerName($<HTMLInputElement>('#nickname').value)||nickname);
}
$('#map-store').onclick=openStore;$('#store-mobile').onclick=openStore;$('#store-side').onclick=openStore;$('#store-setup').onclick=openStore;$('#store-result').onclick=openStore;
const wait=(ms:number)=>new Promise(resolve=>setTimeout(resolve,ms));
let bestLookup=0;
async function loadPersonalBest() {
  const name=cleanPlayerName($<HTMLInputElement>('#nickname').value), lookup=++bestLookup;
  if(game.active||saving)return;
  homeProfile=null;syncHome();best=Number(storage.get(bestKey(name))||0);$('#personal-best').innerHTML=`${format(best)}<small>PTS</small>`;
  if(name.length<2||name.length>18)return;
  try {
    const [result,profile]=await Promise.all([api(`/api/player?name=${encodeURIComponent(name)}`),api(`/api/store?name=${encodeURIComponent(name)}`)]);
    if(lookup!==bestLookup||game.active||saving||playerNameKey($<HTMLInputElement>('#nickname').value)!==playerNameKey(name))return;
    homeProfile=profile;syncHome();void applyCharacter(profile.equipped);best=result.best;storage.set(bestKey(name),String(best));$('#personal-best').innerHTML=`${format(best)}<small>PTS</small>`;
  } catch {} // Cached best remains visible while offline; starting a run fetches it again.
}
let bestTimer:ReturnType<typeof setTimeout>;
$('#nickname').addEventListener('input',()=>{syncHome();bestLookup++;clearTimeout(bestTimer);bestTimer=setTimeout(()=>void loadPersonalBest(),350);});
void loadPersonalBest();
$('#start-form').addEventListener('submit',event=>{event.preventDefault();void startRun();});
async function startRun() {
  if(joining||game.active||saving)return;
  bestLookup++;
  const input=$<HTMLInputElement>('#nickname');nickname=cleanPlayerName(input.value);
  if(nickname.length<2||nickname.length>18){$('#start-error').textContent='Choose a nickname with 2–18 characters.';return;}
  joining=true;$('#map-picker').inert=true;void gameAudio.unlock();
  storage.set('fraudrun:name',nickname);$('#start-error').textContent='';
  const button=$<HTMLButtonElement>('#start');button.disabled=true;button.textContent='JOINING THE CHASE…';
  try {
    if(game.office&&!await game.office.ensurePursuer(game.route))throw new Error('The pursuer could not load. Check your connection and try again.');
    if(game.office && !await game.office.blockersReady)throw new Error('The game models could not load. Check your connection and reload to try again.');
    if(game.route==='suburban'&&game.office&&!await game.office.suburbanReady)throw new Error('The suburban map could not load. Check your connection and try reloading.');
    if(game.route==='racing'&&game.office&&!await game.office.racingReady)throw new Error('The racing map could not load. Please reload and try again.');
    const collection:StoreProfile=await api(`/api/store?name=${encodeURIComponent(nickname)}`);
    homeProfile=collection;syncHome();
    if(!await applyCharacter(collection.equipped))throw new Error('Your character could not load. Please check your connection and try again.');
    const run=await api('/api/runs/start',{name:nickname});token=run.token;finishing=null;
    best=run.best;storage.set(bestKey(nickname),String(best));$('#personal-best').innerHTML=`${format(best)}<small>PTS</small>`;
    setScreen('playing');$('#welcome').hidden=true;$('#result').hidden=true;
    $('#pause-overlay').hidden=true;$('#pause').hidden=false;$('#pause').innerHTML=icon('pause');$('#pause').setAttribute('aria-label','Pause game');
    $('#difficulty').textContent='LV 1 · WARMUP';$('#score').textContent='0';$('#coins').textContent='0';$('#speed').textContent='1.0×';$('#distance').textContent='0 m';
    [...$('#lives').children].forEach(life=>life.classList.remove('lost'));$('#lives').setAttribute('aria-label','3 lives remaining');
    game.canvas.focus({preventScroll:true});game.start();gameAudio.start();
    if(document.hidden)togglePause();
  } catch(error) {const message=error instanceof Error?error.message:'Could not start the game.';$('#start-error').textContent=message;if(screen==='playing')$('#save-status').textContent=message;}
  finally{joining=false;$('#map-picker').inert=false;button.disabled=false;$<HTMLButtonElement>('#again').disabled=false;button.innerHTML=`RUN ${icon('arrow')}`;}

}
function togglePause() {if(!game.active)return;game.paused=!game.paused;$('#ability').hidden=game.paused;$('#powerup-hud').hidden=game.paused;if(game.paused)gameAudio.pause();else gameAudio.resume();$('#pause-overlay').hidden=!game.paused;$('#pause').innerHTML=icon(game.paused?'play':'pause');$('#pause').setAttribute('aria-label',game.paused?'Resume game':'Pause game');}
$('#pause').onclick=togglePause;$('#resume').onclick=togglePause;
$('#quit').onclick=()=>{game.stop();$('#pause-overlay').hidden=true;void finishRun({...game.state});};
async function finishRun(state:RunState) {
  gameAudio.finish(state.lives<=0,state.character);$('#ability').hidden=true;$('#powerup-hud').hidden=true;
  $('#pause').hidden=true;$('#pause-overlay').hidden=true;game.paused=false;finishing=state;
  lastScore=scoreFor(state.distance,state.coins);
  $('#result-achievements').textContent='';$('#result-achievements').hidden=true;$('#final-score').textContent=format(lastScore);$('#final-distance').textContent=`${format(state.distance)}m`;$('#final-coins').textContent=format(state.coins);$('#final-speed').textContent=`${(speedAt(state.elapsed)/18).toFixed(1)}×`;
  $('#result-eyebrow').textContent=state.lives<=0?(state.route==='racing'?'THE POLICE CAUGHT YOU':'THE PURSUER CAUGHT YOU'):state.elapsed>=600?'DISTRICT LEGEND':'RUN COMPLETE';
  $('#result-title').textContent=lastScore>best?'A new personal best.':'What a run.';
  if(state.lives<=0){
    toast(state.route==='racing'?'CAUGHT BY THE POLICE':'CAUGHT BY THE PURSUER');
    await wait(CATCH_REVEAL_MS);gameAudio.completeCatch();
  }
  $('#result').hidden=false;if(state.lives>0)tone(260,.2);await saveRun();gameAudio.menu();
}
async function saveRun() {
  if(!finishing||saving)return;saving=true;$('#leave-unsaved').hidden=true;$('#save-status').textContent='Saving your run…';$('#retry-save').hidden=true;$<HTMLButtonElement>('#again').disabled=true;$<HTMLButtonElement>('#result-home').disabled=true;
  try {
    const saved=await api('/api/runs/finish',{token,duration:finishing.elapsed,distance:finishing.distance,coins:finishing.coins});
    best=saved.best;storage.set(bestKey(nickname),String(best));$('#personal-best').innerHTML=`${format(best)}<small>PTS</small>`;
    const progress=recordProgress(parseProgress(storage.get(progressKey(nickname))),{token,coins:finishing.coins,distance:finishing.distance,score:lastScore,seconds:finishing.elapsed,route:finishing.route});
    storage.set(progressKey(nickname),JSON.stringify(progress.progress));
    $('#result-achievements').hidden=progress.unlocked.length===0;
    $('#result-achievements').textContent=progress.unlocked.length?'New badge: '+progress.unlocked.map(id=>ACHIEVEMENTS.find(a=>a.id===id)!.name).join(' · '):'';
    $('#save-status').textContent=`Saved · Personal best #${saved.rank}`;finishing=null;void refreshLeaderboard();
  }catch(error){$('#save-status').textContent=`Score not saved: ${error instanceof Error?error.message:'connection failed'}`;$('#retry-save').hidden=false;$('#leave-unsaved').hidden=false;}
  finally{saving=false;$<HTMLButtonElement>('#again').disabled=false;$<HTMLButtonElement>('#result-home').disabled=false;}
}
$('#retry-save').onclick=()=>void saveRun();
$('#leave-unsaved').onclick=()=>{if(saving)return;if(confirm('Leave without saving this run? Its score and coins will not be added.')){finishing=null;$('#result').hidden=true;setScreen('landing');}};
$('#again').onclick=()=>{if(finishing){$('#save-status').textContent='Retry saving first, or choose Change runner to discard this unsaved run.';return;}void startRun();};
$('#change-runner').onclick=()=>{if(finishing){$('#save-status').textContent='Save your run first, then change maps.';return;}setScreen('maps');};
document.querySelectorAll<HTMLButtonElement>('[data-action]').forEach(button=>button.addEventListener('pointerdown',e=>{e.preventDefault();game.input(button.dataset.action as 'left');}));
let refreshing=false;
async function refreshLeaderboard() {
  if(refreshing)return;refreshing=true;
  try {
    const data=await api('/api/leaderboard');if($<HTMLDialogElement>('#ranks-dialog').open)drawRankings(data);const list=$('#leaderboard');list.replaceChildren();
    data.entries.slice(0,displayMode?30:10).forEach((entry:{name:string;score:number},i:number)=>{
      const li=document.createElement('li');li.className=`leaderboard-row rank-${i+1}`;
      const rank=document.createElement('span');rank.className='rank-number';rank.textContent=String(i+1).padStart(2,'0');
      const avatar=document.createElement('span');avatar.className='board-avatar';avatar.textContent=entry.name.slice(0,2).toUpperCase();
      const name=document.createElement('strong');name.className='board-name';name.textContent=entry.name;
      const score=document.createElement('span');score.className='board-score';score.textContent=format(entry.score);
      li.append(rank,avatar,name,score);list.append(li);
    });
    $('#board-status').textContent=data.entries.length?'':'No scores yet.';
    $('#player-count').textContent=`${format(data.players)} runner${data.players===1?'':'s'}`;$('.live-label').classList.remove('disconnected');
  }catch{ $('#board-status').textContent='Leaderboard offline. Reconnecting shortly…';$('.live-label').classList.add('disconnected'); }
  finally{refreshing=false;}
}
$('#refresh-board').onclick=()=>void refreshLeaderboard();void refreshLeaderboard();setInterval(()=>{if(!document.hidden)void refreshLeaderboard();},5000);
async function loadConfig() {try{config=await api('/api/config');}catch{}}
void loadConfig();
document.querySelectorAll<HTMLElement>('[data-close]').forEach(button=>button.onclick=()=>button.closest('dialog')?.close());
document.querySelectorAll('dialog').forEach(dialog=>dialog.addEventListener('click',e=>{if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();}}));
async function openJoin() {
  const url=config.public?config.joinUrl:['localhost','127.0.0.1'].includes(location.hostname)?config.joinUrl:location.origin;
  $<HTMLInputElement>('#join-url').value=url;
  $('#join-description').textContent=config.public?'Open your camera and scan to join the chase.':'Connect your phone to the same Wi-Fi as this computer, then scan.';
  openPanel($<HTMLDialogElement>('#join-dialog'));$('#join-dialog').scrollTop=0;await QRCode.toCanvas($<HTMLCanvasElement>('#join-qr'),url,{width:220,margin:2,color:{dark:'#121622',light:'#ffffff'}});
}
$('#join-card').onclick=()=>void openJoin();
$('#copy-url').onclick=async()=>{const input=$<HTMLInputElement>('#join-url');try{await navigator.clipboard.writeText(input.value);$('#copy-url').textContent='LINK COPIED';}catch{input.focus();input.select();$('#copy-url').textContent='SELECTED — COPY THE LINK';}setTimeout(()=>$('#copy-url').innerHTML=`COPY GAME LINK ${icon('qr')}`,2500);};

if(displayMode)game.stop();

const friendPhotos=new FriendPhotoPanel(image=>game.setFriendPhoto(image));
function openAchievements(){
 if(game.active||joining||saving)return;
 const name=cleanPlayerName($<HTMLInputElement>('#nickname').value),progress=parseProgress(storage.get(progressKey(name)));
 $('#achievement-player').textContent=name||'Enter your name on the map screen to track progress.';
 $('.achievement-list').innerHTML=ACHIEVEMENTS.map(a=>{const value=Math.min(a.goal,Math.floor(a.value(progress))),done=value>=a.goal;return `<article class="achievement ${done?'unlocked':''}"><span class="achievement-icon">${icon(done?'check':'medal')}</span><div><h3>${a.name}</h3><p>${a.description}</p><progress value="${value}" max="${a.goal}" aria-label="${a.name}"></progress><small>${done?'Unlocked':value.toLocaleString()+' / '+a.goal.toLocaleString()}</small></div></article>`;}).join('');
 openPanel($<HTMLDialogElement>('#achievements-dialog'));
}
function drawRankings(data:{entries:{name:string;score:number}[];players:number}){
 const list=$('#all-runners');list.replaceChildren();data.entries.slice(0,30).forEach((entry,i)=>{const li=document.createElement('li');li.className='full-rank';const rank=document.createElement('span');rank.textContent=String(i+1).padStart(2,'0');const name=document.createElement('strong');name.textContent=entry.name;const points=document.createElement('b');points.textContent=format(entry.score);li.append(rank,name,points);list.append(li);});$('#ranks-status').textContent=data.entries.length?'Live · Best score per runner · '+format(data.players)+' runners':'No runs yet.';
}
async function openRankings(){
 if(game.active||joining||saving)return;openPanel($<HTMLDialogElement>('#ranks-dialog'));
 try{drawRankings(await api('/api/leaderboard'));}catch{$('#ranks-status').textContent='Could not load scores. Close and reopen to retry.';}
}
const openPhoto=()=>{if(!game.active&&!joining&&!saving)friendPhotos.open();};
$('#result-achievements').onclick=openAchievements;$('#open-achievements').onclick=openAchievements;$('#open-photo').onclick=openPhoto;
document.querySelectorAll<HTMLAnchorElement>('a[href="/leaderboard.html"]').forEach(link=>link.onclick=e=>{e.preventDefault();void openRankings();});
document.querySelectorAll<HTMLButtonElement>('[data-nav]').forEach(button=>button.onclick=()=>{({home:backToArcade,store:openStore,awards:openAchievements,photo:openPhoto,ranks:()=>void openRankings()} as Record<string,()=>void>)[button.dataset.nav!]();});
window.addEventListener('popstate',event=>{
 if(game.active){if(!game.paused)togglePause();else if(confirm('End this run and view your results?'))$('#quit').click();history.pushState({fiuuScreen:'playing'},'');return;}
 if(joining||saving||finishing){history.pushState({fiuuScreen:screen},'');toast('Save your run before leaving.');return;}
 syncPanels(event.state?.fiuuPanel);
 let next=event.state?.fiuuScreen||'landing';if(next==='playing'&&screen!=='playing')next='maps';if(next!==screen)setScreen(next,true);
});
syncHome();
function updateMenuViewport(){
 const viewport=window.visualViewport,height=viewport?.height||innerHeight;
 document.documentElement.style.setProperty('--menu-height',height+'px');
 const typing=document.activeElement instanceof HTMLInputElement&&document.activeElement.type!=='file';
 document.body.classList.toggle('keyboard-open',typing&&height<innerHeight*.78);
}
window.visualViewport?.addEventListener('resize',updateMenuViewport);window.addEventListener('resize',updateMenuViewport);
document.addEventListener('focusin',updateMenuViewport);document.addEventListener('focusout',()=>requestAnimationFrame(updateMenuViewport));updateMenuViewport();
