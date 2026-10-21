import QRCode from 'qrcode';import {icon}from './ui-icons.ts';import {fetchLiveBoard,standingsPage,type LiveBoard,type LiveEntry}from './live-board.ts';import './live-display.css';
const root=document.querySelector('#live-app')!;
root.innerHTML=`<header><a class="logo" href="/" aria-label="Fiuu Run home"><img src="/Fiuu_Logo-01.png" alt="Fiuu" width="3334" height="1250"/></a><span class="brand-label">FIUU RUN <b>LIVE LEADERBOARD</b></span><nav aria-label="Display controls"><a href="/leaderboard.html">${icon('back')}<span>All scores</span></a><button id="refresh" aria-label="Refresh leaderboard">${icon('refresh')}</button><button id="fullscreen">${icon('external')}<span>Fullscreen</span></button></nav></header><main><div class="display-heading"><div><p class="eyebrow">THE CHASE IS ON</p><h1>THE ONES <em>TO BEAT.</em></h1></div><div class="connection"><strong id="connection" role="status" aria-live="polite">CONNECTING</strong><span id="updated">Waiting for scores</span></div></div><div class="display-grid"><section class="podium" aria-label="Top three runners"><h2>TOP THREE</h2><div id="podium"></div><div class="join"><img id="join-qr" alt="QR code to play Fiuu Run" width="88" height="88"/><span><strong>Join the chase.</strong><span id="play-url"></span></span></div></section><section class="standings" aria-label="Runner standings"><div class="standings-heading"><h2>THE CHALLENGERS</h2><span id="page-label"></span></div><ol id="standings"></ol><div class="page-controls"><button id="previous" aria-label="Previous standings page">${icon('left')}</button><span id="page-count"></span><button id="next" aria-label="Next standings page">${icon('right')}</button></div></section></div><footer><span id="runner-count">Loading runners…</span><span>Best score per name · Updates every 5 seconds after a saved run</span></footer></main>`;
const $=<T extends HTMLElement=HTMLElement>(selector:string)=>document.querySelector<T>(selector)!;
let board:LiveBoard={entries:[],players:0},page=0,loading=false,updated=0;
const number=(value:number)=>value.toLocaleString();
function runnerRow(entry:LiveEntry,rank:number,podium=false){
 const row=document.createElement(podium?'article':'li');row.className=podium?'podium-card place-'+rank:'runner-row';
 row.innerHTML=`<span class="rank"></span><div class="runner"><strong></strong><small></small></div><span class="score"><b></b><small>PTS</small></span>`;
 row.querySelector('.rank')!.textContent=String(rank).padStart(2,'0');const name=row.querySelector<HTMLElement>('.runner strong')!;name.textContent=entry.name;name.title=entry.name;
 row.querySelector('.runner small')!.textContent=podium?(rank===1?'LEADING THE CHASE':rank===2?'SECOND PLACE':'THIRD PLACE'):number(entry.distance)+' m';
 row.querySelector('.score b')!.textContent=number(entry.score);return row;
}
function draw(){
 const podium=$('#podium');podium.replaceChildren(...board.entries.slice(0,3).map((entry,i)=>runnerRow(entry,i+1,true)));
 if(!board.entries.length)podium.innerHTML='<p class="empty">The chase starts with you.<br>Finish a run to claim first place.</p>';
 const view=standingsPage(board.entries,page);page=view.page;
 $('#standings').replaceChildren(...view.entries.map((entry,i)=>runnerRow(entry,view.start+i+1)));
 if(!view.entries.length)$('#standings').innerHTML='<li class="empty">More challengers are on their way.</li>';
 $('#page-label').textContent=view.entries.length?`RANK ${view.start+1}–${view.start+view.entries.length}`:'READY FOR MORE';
 $('#page-count').textContent=`${page+1} / ${view.pages}`;for(const id of ['previous','next'])$<HTMLButtonElement>('#'+id).disabled=view.pages===1;
 $('.page-controls').hidden=view.pages===1;$('#runner-count').textContent=number(board.players)+' RUNNERS';
}
async function refresh(){
 if(loading)return;loading=true;$<HTMLButtonElement>('#refresh').disabled=true;
 try{const next=await fetchLiveBoard();if(JSON.stringify(next)!==JSON.stringify(board)){board=next;draw();}updated=Date.now();$('#connection').textContent='● LIVE';$('#connection').classList.remove('offline');$('#updated').textContent='Updated '+new Date(updated).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit',second:'2-digit'});}
 catch{$('#connection').textContent='RECONNECTING';$('#connection').classList.add('offline');$('#updated').textContent=updated?'Keeping last scores · retrying shortly':'Waiting for connection · retrying shortly';}
 finally{loading=false;$<HTMLButtonElement>('#refresh').disabled=false;}
}
$('#refresh').onclick=()=>void refresh();$('#previous').onclick=()=>{page--;draw();};$('#next').onclick=()=>{page++;draw();};
if(!document.fullscreenEnabled)$('#fullscreen').hidden=true;
$('#fullscreen').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();}catch{$('#fullscreen').textContent='Use F11 for fullscreen';}};
document.addEventListener('fullscreenchange',()=>{$('#fullscreen').innerHTML=icon('external')+'<span>'+(document.fullscreenElement?'Exit fullscreen':'Fullscreen')+'</span>';});
document.addEventListener('visibilitychange',()=>{if(!document.hidden)void refresh();});
$('#play-url').textContent=location.host;void QRCode.toDataURL(location.origin,{width:176,margin:1,color:{dark:'#101725',light:'#ffffff'}}).then(url=>{$<HTMLImageElement>('#join-qr').src=url;}).catch(()=>{$('#join-qr').hidden=true;});
draw();void refresh();setInterval(()=>{if(!document.hidden)void refresh();},5000);setInterval(()=>{if(!document.hidden&&standingsPage(board.entries,page).pages>1){page++;draw();}},12000);
