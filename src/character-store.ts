import * as THREE from 'three';
import {clone} from 'three/addons/utils/SkeletonUtils.js';
import {CHARACTERS,type CharacterId,type StoreProfile} from './character-catalog.ts';
import {characterAsset} from './character-assets.ts';
import {modelThumbnail} from './blocker-models.ts';

export class CharacterStore {
  private dialog:HTMLDialogElement;
  private name:HTMLInputElement;
  private profile:StoreProfile|null=null;
  private busy=false;
  private previews=new Map<CharacterId,string>();
  private loadingPreviews=false;
  private loadedName='';
  constructor(private request:(path:string,input?:unknown)=>Promise<any>,private onName:(name:string)=>void,private onEquip:(id:CharacterId)=>Promise<boolean>){
    this.dialog=document.createElement('dialog');this.dialog.id='store-dialog';
    this.dialog.innerHTML=`<button type="button" class="dialog-close icon-button" aria-label="Close character store">×</button>
      <div class="eyebrow">RUN. COLLECT. UNLOCK.</div><h2>THE RUNNER STORE</h2>
      <p>Spend the coins from your saved runs. New look. Same skills.</p>
      <form class="store-name-form"><label for="store-name">YOUR RUNNER NAME</label><input id="store-name" minlength="2" maxlength="18" required autocomplete="nickname" placeholder="Enter your runner name"/><button class="button subtle small" type="submit">LOAD RUNNER →</button></form>
      <div class="store-wallet"><span>YOUR COINS <strong data-balance>—</strong></span><span data-store-runner>Enter your name to load your collection.</span></div>
      <div class="store-grid">${CHARACTERS.map(c=>`<article class="store-character" data-character="${c.id}"><div class="store-model"><img alt="${c.name} 3D character" hidden/><span>${c.name.slice(0,1)}</span></div><small>${c.tag}</small><h3>${c.name}</h3><p>${c.price?c.price.toLocaleString()+' COINS':'FREE · YOUR FIRST RUNNER'}</p><button type="button" class="button subtle small" data-buy="${c.id}" disabled>LOAD YOUR RUNNER</button></article>`).join('')}</div>
      <p class="store-status" role="status" aria-live="polite"></p><p class="dialog-note">Use the same name on your phone or laptop to keep your coins and characters. Coins are added after a run saves successfully.</p>`;
    document.body.append(this.dialog);this.name=this.dialog.querySelector('input')!;
    this.dialog.querySelector<HTMLButtonElement>('.dialog-close')!.onclick=()=>this.dialog.close();
    this.dialog.querySelector('form')!.onsubmit=e=>{e.preventDefault();void this.load();};
    this.name.oninput=()=>{this.profile=null;this.loadedName='';this.draw();};
    this.dialog.querySelectorAll<HTMLButtonElement>('[data-buy]').forEach(b=>b.onclick=()=>void this.purchase(b.dataset.buy as CharacterId));
    this.dialog.addEventListener('click',e=>{if(e.target===this.dialog){const r=this.dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)this.dialog.close();}});
  }
  open(name:string){
    this.name.value=name;this.profile=null;this.loadedName='';this.status('');this.draw();this.dialog.showModal();
    if(name.trim().length>=2)void this.load();
    void this.loadPreviews();
  }
  private status(message:string){this.dialog.querySelector('.store-status')!.textContent=message;}
  private draw(){
    const p=this.profile;
    this.name.disabled=this.busy;this.dialog.querySelector<HTMLButtonElement>('[type=submit]')!.disabled=this.busy;
    this.dialog.querySelector('[data-balance]')!.textContent=p?p.balance.toLocaleString():'—';
    this.dialog.querySelector('[data-store-runner]')!.textContent=p?`${this.loadedName} · ${p.owned.length} / ${CHARACTERS.length} runners owned`:'Enter your name to load your collection.';
    for(const c of CHARACTERS){
      const card=this.dialog.querySelector<HTMLElement>(`[data-character="${c.id}"]`)!,button=card.querySelector<HTMLButtonElement>('button')!;
      const equipped=p?.equipped===c.id,owned=p?.owned.includes(c.id);
      card.classList.toggle('is-equipped',equipped);
      button.disabled=this.busy||!p||equipped||(!owned&&p.balance<c.price);
      button.textContent=this.busy?'PLEASE WAIT…':!p?'LOAD YOUR RUNNER':equipped?'EQUIPPED ✓':owned?'EQUIP RUNNER':p.balance<c.price?`${c.price-p.balance} MORE COINS`:`UNLOCK · ${c.price} COINS`;
      button.classList.toggle('primary',!!p&&!equipped&&(owned||p.balance>=c.price));
    }
  }
  private async load(){
    if(this.busy||!this.name.reportValidity())return;this.busy=true;this.profile=null;this.draw();this.status('Loading your coins and collection…');
    const name=this.name.value.trim();
    try{this.profile=await this.request(`/api/store?name=${encodeURIComponent(name)}`);this.loadedName=name;this.onName(name);this.status('Select a runner below to unlock or equip.');}
    catch(e){this.status((e as Error).message);}finally{this.busy=false;this.draw();}
  }
  private async purchase(id:CharacterId){
    if(!this.profile||this.busy)return;
    const name=this.loadedName,action=this.profile.owned.includes(id)?'equip':'buy';this.busy=true;this.draw();this.status(action==='buy'?'Unlocking your runner…':'Equipping your runner…');
    try{
      this.profile=await this.request('/api/store',{name,action,character:id});
      this.status(await this.onEquip(this.profile!.equipped)?`${CHARACTERS.find(c=>c.id===id)!.name} equipped. Ready to run!`:'Saved. The character model could not load; try again before running.');
    }catch(e){this.status((e as Error).message);}finally{this.busy=false;this.draw();}
  }
  private async loadPreviews(){
    if(this.loadingPreviews||this.previews.size===CHARACTERS.length)return;this.loadingPreviews=true;
    let renderer:THREE.WebGLRenderer|undefined;
    try{
      renderer=new THREE.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true});renderer.setSize(192,192);renderer.outputColorSpace=THREE.SRGBColorSpace;
      for(const c of CHARACTERS){
        if(this.previews.has(c.id))continue;
        try{
          const asset=await characterAsset(c.id),model=clone(asset.scene);
          const mixer=new THREE.AnimationMixer(model),clip=asset.animations.find(a=>a.name==='run');
          if(clip){mixer.clipAction(clip).play();mixer.update(.15);}
          const url=modelThumbnail(model,renderer);this.previews.set(c.id,url);mixer.stopAllAction();mixer.uncacheRoot(model);
          const container=this.dialog.querySelector(`[data-character="${c.id}"] .store-model`)!,img=container.querySelector<HTMLImageElement>('img')!;
          img.src=url;img.hidden=false;container.querySelector('span')!.setAttribute('hidden','');
        }catch{this.status('A character preview could not load. You can reopen the store to retry.');}
      }
    }finally{renderer?.dispose();renderer?.forceContextLoss();this.loadingPreviews=false;}
  }
}

