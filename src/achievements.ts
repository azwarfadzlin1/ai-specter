import {playerNameKey} from './player-name.ts';
export interface Progress{runs:number;coins:number;distance:number;score:number;seconds:number;maps:string[];tokens:string[]}
export const emptyProgress=():Progress=>({runs:0,coins:0,distance:0,score:0,seconds:0,maps:[],tokens:[]});
export const ACHIEVEMENTS=[
 {id:'first',name:'First steps',description:'Finish a run',goal:1,value:(p:Progress)=>p.runs},
 {id:'distance',name:'Going places',description:'Run 500 m in one go',goal:500,value:(p:Progress)=>p.distance},
 {id:'coins',name:'Coin collector',description:'Collect 100 coins in total',goal:100,value:(p:Progress)=>p.coins},
 {id:'minute',name:'Still running',description:'Survive for 60 seconds',goal:60,value:(p:Progress)=>p.seconds},
 {id:'score',name:'High flyer',description:'Score 5,000 points',goal:5000,value:(p:Progress)=>p.score},
 {id:'explorer',name:'World tour',description:'Complete a run on all 4 maps',goal:4,value:(p:Progress)=>p.maps.length}
];
export function progressKey(name:string){return 'fiuurun:progress:'+playerNameKey(name);}
export function parseProgress(raw:string|null):Progress{
 try{const p=JSON.parse(raw||'{}'),base=emptyProgress();for(const key of ['runs','coins','distance','score','seconds'] as const)base[key]=Number.isFinite(p[key])?Math.max(0,p[key]):0;base.maps=Array.isArray(p.maps)?[...new Set<string>(p.maps.filter((m:unknown)=>['office','outdoor','suburban','racing'].includes(String(m))))]:[];base.tokens=Array.isArray(p.tokens)?p.tokens.filter((t:unknown)=>typeof t==='string').slice(-100):[];return base;}catch{return emptyProgress();}
}
export function recordProgress(previous:Progress,run:{token:string;coins:number;distance:number;score:number;seconds:number;route:string}){
 if(previous.tokens.includes(run.token))return {progress:previous,unlocked:[]};
 const progress:Progress={runs:previous.runs+1,coins:previous.coins+run.coins,distance:Math.max(previous.distance,run.distance),score:Math.max(previous.score,run.score),seconds:Math.max(previous.seconds,run.seconds),maps:[...new Set([...previous.maps,run.route])],tokens:[...previous.tokens,run.token].slice(-100)};
 return {progress,unlocked:ACHIEVEMENTS.filter(a=>a.value(previous)<a.goal&&a.value(progress)>=a.goal).map(a=>a.id)};
}
