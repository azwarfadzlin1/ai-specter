import {openPanel} from './panel-navigation.ts';
import {icon} from './ui-icons.ts';
import {ABILITIES} from './rules.ts';
import {CHARACTERS,type CharacterId,type StoreProfile} from './character-catalog.ts';
import {characterAsset} from './character-assets.ts';
export class CharacterStore {
  private dialog:HTMLDialogElement;
  private name:HTMLInputElement;
  private profile:StoreProfile|null=null;
  private busy=false;
  private loadedName='';
  constructor(private request:(path:string,input?:unknown)=>Promise<any>,private onName:(name:string)=>void,private onEquip:(id:CharacterId)=>Promise<boolean>){
    this.dialog=document.createElement('dialog');this.dialog.id='store-dialog';
    this.dialog.innerHTML=`<div class="dialog-toolbar"><span>RUNNER STORE</span><div class="dialog-toolbar-actions"><button type="button" class="dialog-home" aria-label="Back from store">${icon('back')} Back</button><button type="button" class="dialog-close" aria-label="Close character store">${icon('close')}</button></div></div>
      <h2>RUNNER STORE</h2>
      <p>Collect coins. Unlock your next runner.</p>
      <form class="store-name-form"><label for="store-name">YOUR RUNNER NAME</label><input id="store-name" minlength="2" maxlength="18" required autocomplete="nickname" placeholder="Enter your runner name"/><button class="button subtle small" type="submit">LOAD ${icon('arrow')}</button></form>
      <div class="store-wallet"><span>YOUR COINS <strong data-balance>—</strong></span><span data-store-runner>Enter your name to load your collection.</span></div>
      <div class="store-grid">${CHARACTERS.map(c=>`<article class="store-character" data-character="${c.id}"><div class="store-model"><img src="/models/previews/${c.id}.webp" alt="${c.name} 3D character" width="192" height="192" loading="lazy"/></div><small>${c.tag}</small><h3>${c.name}</h3><p class="store-ability">${ABILITIES[c.id].name} · ${ABILITIES[c.id].description}</p><p>${c.price?c.price.toLocaleString()+' COINS':'FREE'}</p><button type="button" class="button subtle small" data-buy="${c.id}" disabled>LOAD YOUR RUNNER</button></article>`).join('')}</div>
      <div class="store-done-bar"><p class="store-status" role="status" aria-live="polite"></p><button type="button" class="button primary" data-store-done>Done ${icon('check')}</button></div><p class="dialog-note">Same name, same collection. Coins are credited after each saved run.</p>`;
    document.body.append(this.dialog);this.name=this.dialog.querySelector('input')!;
    this.dialog.querySelector<HTMLButtonElement>('.dialog-close')!.onclick=()=>this.dialog.close();
    this.dialog.querySelector<HTMLButtonElement>('.dialog-home')!.onclick=()=>{this.dialog.close();};
    this.dialog.querySelector('form')!.onsubmit=e=>{e.preventDefault();void this.load();};
    this.dialog.querySelectorAll<HTMLButtonElement>('[data-buy]').forEach(b=>{
      const prepare=()=>void characterAsset(b.dataset.buy as CharacterId).catch(()=>{});
      b.addEventListener('pointerenter',prepare,{once:true});b.addEventListener('focus',prepare,{once:true});
    });
    this.dialog.querySelector<HTMLButtonElement>('[data-store-done]')!.onclick=()=>this.dialog.close();
    this.name.oninput=()=>{this.profile=null;this.loadedName='';this.draw();};
    this.dialog.querySelectorAll<HTMLButtonElement>('[data-buy]').forEach(b=>b.onclick=()=>void this.purchase(b.dataset.buy as CharacterId));
    this.dialog.addEventListener('click',e=>{if(e.target===this.dialog){const r=this.dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)this.dialog.close();}});
  }
  open(name:string){
    this.name.value=name;this.profile=null;this.loadedName='';this.status('');this.draw();openPanel(this.dialog);this.dialog.scrollTop=0;this.dialog.querySelector<HTMLButtonElement>('.dialog-close')!.focus({preventScroll:true});
    if(name.trim().length>=2)void this.load();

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
      const locked=c.price>0&&!owned;
      card.classList.toggle('is-locked',locked);
      let badge=card.querySelector<HTMLElement>('.store-ownership');
      if(!badge){badge=document.createElement('span');badge.className='store-ownership';card.querySelector('.store-model')!.append(badge);}
      badge.innerHTML=locked?`${icon('lock')} Locked`:equipped?`${icon('check')} Equipped`:owned?`${icon('check')} Owned`:'Free starter';
      button.disabled=this.busy||!p||equipped||(!owned&&p.balance<c.price);
      button.textContent=this.busy?'PLEASE WAIT…':!p?'LOAD YOUR RUNNER':equipped?'EQUIPPED ✓':owned?'EQUIP RUNNER':p.balance<c.price?`LOCKED · ${c.price-p.balance} MORE COINS`:`BUY · ${c.price} COINS`;
      button.classList.toggle('primary',!!p&&!equipped&&(owned||p.balance>=c.price));
    }
  }
  private async load(){
    if(this.busy||!this.name.reportValidity())return;this.busy=true;this.profile=null;this.draw();this.status('Loading your coins and collection…');
    const name=this.name.value.trim();
    try{this.profile=await this.request(`/api/store?name=${encodeURIComponent(name)}`);this.loadedName=name;this.onName(name);this.status('');void characterAsset(this.profile!.equipped).catch(()=>{});}
    catch(e){this.status((e as Error).message);}finally{this.busy=false;this.draw();}
  }
  private async purchase(id:CharacterId){
    if(!this.profile||this.busy)return;
    const name=this.loadedName,action=this.profile.owned.includes(id)?'equip':'buy';this.busy=true;this.draw();this.status(action==='buy'?'Unlocking your runner…':'Equipping your runner…');
    try{
      const modelReady=characterAsset(id);void modelReady.catch(()=>{});
      this.profile=await this.request('/api/store',{name,action,character:id});
      this.status('Character saved. Preparing your runner…');await modelReady;
      this.status(await this.onEquip(this.profile!.equipped)?`${CHARACTERS.find(c=>c.id===id)!.name} equipped. Ready to run!`:'Saved. The character model could not load; try again before running.');
    }catch(e){this.status((e as Error).message);}finally{this.busy=false;this.draw();}
  }
}
