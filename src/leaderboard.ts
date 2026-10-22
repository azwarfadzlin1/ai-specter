import {icon} from './ui-icons.ts';
import './leaderboard.css';
const root=document.querySelector('#leaderboard-app')!;
root.innerHTML=`<header><a class="logo" href="/"><img src="/Fiuu_Logo-01.png" alt="Fiuu" width="3334" height="1250"/></a><span>AI SPECTRE / FIUU RUN</span><a class="back live-link" href="/live.html">${icon('external')} LIVE DISPLAY</a><a class="back" href="/">${icon('home')} HOME</a></header><main><div class="board-heading"><div><h1>3D ENDLESS <em>RUNNER.</em></h1><p>FIUU RUN · TOP 30 · Best score per runner.</p></div><button id="refresh">${icon('refresh')} REFRESH</button></div><p id="status" role="status" aria-live="polite">Loading the leaderboard…</p><div class="table-shell"><table><thead><tr><th>RANK</th><th>RUNNER</th><th class="distance-col">DISTANCE</th><th class="points-col">BEST SCORE</th></tr></thead><tbody id="runners"></tbody></table></div><footer><span id="count"></span><span>FIUU DAY · CREATE. PLAY. COMPETE.</span></footer></main>`;
let loading=false;
async function refresh(){
 if(loading)return;loading=true;const button=document.querySelector<HTMLButtonElement>('#refresh')!;button.disabled=true;
 try{
  const r=await fetch('/api/leaderboard',{signal:AbortSignal.timeout(12000)});if(!r.ok)throw new Error();
  const data=await r.json(),body=document.querySelector('#runners')!;body.replaceChildren();
  data.entries.slice(0,30).forEach((entry:{name:string;score:number;distance:number},i:number)=>{
   const tr=document.createElement('tr');if(i<3)tr.className='podium podium-'+(i+1);
   for(const [value,cls]of [[String(i+1).padStart(2,'0'),'rank'],[entry.name,'name'],[Number(entry.distance).toLocaleString()+' m','distance-col'],[Number(entry.score).toLocaleString()+' PTS','points-col']]){const td=document.createElement('td');td.className=cls;td.textContent=value;tr.append(td);}body.append(tr);
  });
  document.querySelector('#count')!.textContent=`${data.players.toLocaleString()} runners · showing ${Math.min(30,data.entries.length)}`;
  document.querySelector('#status')!.textContent=data.entries.length?'● LIVE · Best score per runner':'No scores yet. Run first and claim the top spot!';
 }catch{document.querySelector('#status')!.textContent='Connection lost. Displaying the last loaded scores; retrying shortly.';}
 finally{loading=false;button.disabled=false;}
}
document.querySelector<HTMLButtonElement>('#refresh')!.onclick=()=>void refresh();void refresh();setInterval(()=>{if(!document.hidden)void refresh();},5000);
