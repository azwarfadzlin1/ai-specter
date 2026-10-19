export const RUN_MAPS=[
  {id:'office',name:'Fiuu HQ',tag:'THE OFFICE RUN',description:'Your familiar office. A whole new chase.',label:'FIUU HQ / OFFICE RUN',color:'#c4ff49'},
  {id:'outdoor',name:'City District',tag:'THE CITY RUN',description:'Blue streets. Big buildings. Keep moving.',label:'FIUU CITY / COMMERCIAL DISTRICT',color:'#62d9ff'},
  {id:'suburban',name:'Suburban Area',tag:'THE NEIGHBOURHOOD RUN',description:'Houses, gardens, and an open road ahead.',label:'SUBURBAN AREA / NEIGHBOURHOOD RUN',color:'#c49aff'},
  {id:'racing',name:'Racing Track',tag:'THE CIRCUIT RUN',description:'Grandstands, pit garages, and a race to the finish.',label:'RACING TRACK / THE CIRCUIT RUN',color:'#ffad64'}
] as const;
export type RunMap=typeof RUN_MAPS[number]['id'];

export class MapCarousel {
  private root:HTMLElement;
  private viewport:HTMLElement;
  private cards:HTMLButtonElement[];
  private index=0;
  private scrollTimer:ReturnType<typeof setTimeout>|undefined;
  private resizeObserver:ResizeObserver;
  private reducedMotion=matchMedia('(prefers-reduced-motion: reduce)').matches;
  private onSelect:(route:RunMap)=>void;
  constructor(root:HTMLElement,onSelect:(route:RunMap)=>void,onContinue:(route:RunMap)=>void){
    this.root=root;this.onSelect=onSelect;
    root.classList.add('map-picker');root.setAttribute('aria-label','Choose your map');
    root.setAttribute('aria-roledescription','carousel');
    root.innerHTML=`
      <header class="map-picker-heading"><span>CHOOSE YOUR WORLD</span><h2>WHERE WILL YOU RUN?</h2><p>Swipe through the maps, or use the arrows.</p></header>
      <div class="map-carousel-shell">
        <button type="button" class="map-arrow map-prev" aria-label="Previous map">←</button>
        <div class="map-carousel-viewport" tabindex="0" aria-label="Map previews. Use left and right arrow keys.">
          ${RUN_MAPS.map((map,i)=>`<button type="button" class="map-card" data-map="${map.id}" style="--map-accent:${map.color}" aria-label="Select ${map.name}" aria-pressed="${i===0}">
            <div class="map-card-visual"><img alt="3D preview of ${map.name}"/><span class="map-preview-placeholder">LOADING 3D PREVIEW…</span><span class="map-number">0${i+1} / 0${RUN_MAPS.length}</span><span class="map-selected-badge">SELECTED ✓</span></div>
            <div class="map-card-copy"><small>${map.tag}</small><h3>${map.name}</h3><p>${map.description}</p></div>
          </button>`).join('')}
        </div>
        <button type="button" class="map-arrow map-next" aria-label="Next map">→</button>
      </div>
      <footer class="map-picker-footer"><div class="map-dots" aria-label="Select a map">${RUN_MAPS.map(map=>`<button type="button" data-map-dot="${map.id}" aria-label="Choose ${map.name}"></button>`).join('')}</div><p class="map-selection-status" role="status" aria-live="polite"></p><button type="button" class="button primary map-continue">CONTINUE WITH FIUU HQ →</button><small>FOUR WORLDS · NO DOWNLOAD NEEDED</small></footer>`;
    this.viewport=root.querySelector('.map-carousel-viewport')!;
    this.cards=[...root.querySelectorAll<HTMLButtonElement>('.map-card')];
    this.cards.forEach((card,i)=>card.onclick=()=>this.select(i));
    root.querySelector<HTMLButtonElement>('.map-prev')!.onclick=()=>this.select(this.index-1);
    root.querySelector<HTMLButtonElement>('.map-next')!.onclick=()=>this.select(this.index+1);
    root.querySelectorAll<HTMLButtonElement>('[data-map-dot]').forEach((dot,i)=>dot.onclick=()=>this.select(i));
    root.querySelector<HTMLButtonElement>('.map-continue')!.onclick=()=>{
      clearTimeout(this.scrollTimer);onContinue(this.route);
    };
    this.viewport.addEventListener('keydown',event=>{
      const keys:Record<string,number>={ArrowLeft:this.index-1,ArrowRight:this.index+1,Home:0,End:RUN_MAPS.length-1};
      if(event.key in keys){event.preventDefault();this.select(keys[event.key]);this.cards[this.index].focus({preventScroll:true});}
    });
    this.viewport.addEventListener('scroll',()=>{
      clearTimeout(this.scrollTimer);
      this.scrollTimer=setTimeout(()=>{
        if(this.root.hidden||this.viewport.clientWidth===0)return;
        const centre=this.viewport.scrollLeft+this.viewport.clientWidth/2;
        const closest=this.cards.reduce((best,card,i)=>Math.abs(card.offsetLeft+card.offsetWidth/2-centre)<Math.abs(this.cards[best].offsetLeft+this.cards[best].offsetWidth/2-centre)?i:best,0);
        if(closest!==this.index)this.select(closest,false);
      },120);
    },{passive:true});
    this.resizeObserver=new ResizeObserver(()=>{if(!root.hidden)this.align(false);});
    this.resizeObserver.observe(this.viewport);
    this.select(0,false);
  }
  get route(){return RUN_MAPS[this.index].id;}
  show(route:RunMap){this.select(RUN_MAPS.findIndex(map=>map.id===route),false);requestAnimationFrame(()=>this.align(false));}
  private select(index:number,scroll=true){
    this.index=(index+RUN_MAPS.length)%RUN_MAPS.length;
    const map=RUN_MAPS[this.index];
    this.cards.forEach((card,i)=>{
      card.classList.toggle('is-selected',i===this.index);card.classList.toggle('is-before',i<this.index);
      card.classList.toggle('is-after',i>this.index);card.setAttribute('aria-pressed',String(i===this.index));
      card.tabIndex=i===this.index?0:-1;
    });
    this.root.querySelectorAll('[data-map-dot]').forEach((dot,i)=>{dot.setAttribute('aria-pressed',String(i===this.index));});
    this.root.querySelector('.map-selection-status')!.textContent=`${this.index+1} / ${RUN_MAPS.length} · ${map.name}`;
    this.root.querySelector('.map-continue')!.textContent=`CONTINUE WITH ${map.name.toUpperCase()} →`;
    this.onSelect(map.id);
    if(scroll)this.align(!this.reducedMotion);
  }
  private align(smooth:boolean){
    if(this.root.hidden)return;
    const card=this.cards[this.index];
    this.viewport.scrollTo({left:card.offsetLeft+card.offsetWidth/2-this.viewport.clientWidth/2,behavior:smooth?'smooth':'instant'});
  }
  setPreview(route:RunMap,url:string){
    const card=this.cards.find(card=>card.dataset.map===route)!;
    card.querySelector<HTMLImageElement>('img')!.src=url;
    card.classList.add('has-preview');
  }
  previewUnavailable(route:RunMap){
    this.cards.find(card=>card.dataset.map===route)!.querySelector('.map-preview-placeholder')!.textContent='PREVIEW UNAVAILABLE';
  }
}
