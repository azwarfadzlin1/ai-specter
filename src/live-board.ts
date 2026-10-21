export interface LiveEntry{name:string;score:number;distance:number}
export interface LiveBoard{entries:LiveEntry[];players:number}
export function parseLiveBoard(value:unknown):LiveBoard{
 const data=value as {entries?:unknown;players?:unknown};
 if(!data||!Array.isArray(data.entries)||typeof data.players!=='number'||!Number.isFinite(data.players)||data.players<0)throw new Error('Invalid leaderboard');
 const entries=data.entries.map(row=>{const entry=row as LiveEntry;if(!entry||typeof entry.name!=='string'||!entry.name.trim()||typeof entry.score!=='number'||!Number.isFinite(entry.score)||entry.score<0||typeof entry.distance!=='number'||!Number.isFinite(entry.distance)||entry.distance<0)throw new Error('Invalid runner');return {name:entry.name,score:Math.floor(entry.score),distance:Math.floor(entry.distance)};}).sort((a,b)=>b.score-a.score).slice(0,30);
 return {entries,players:Math.max(entries.length,Math.floor(data.players))};
}
export function standingsPage(entries:LiveEntry[],requested:number){
 const remaining=entries.slice(3,30),pages=Math.max(1,Math.ceil(remaining.length/9)),page=((requested%pages)+pages)%pages,start=3+page*9;
 return {entries:remaining.slice(page*9,page*9+9),pages,page,start};
}
export async function fetchLiveBoard(fetcher:typeof fetch=fetch){
 const response=await fetcher('/api/leaderboard',{cache:'no-store',signal:AbortSignal.timeout(12000)});if(!response.ok)throw new Error('Leaderboard unavailable');return parseLiveBoard(await response.json());
}
