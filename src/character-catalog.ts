export const CHARACTERS=[
  {id:'leonard',name:'Leonard',price:0,url:'/models/leonard/leonard-mobile.glb',tag:'THE ORIGINAL'},
  {id:'james',name:'James',price:250,url:'/models/paid_character/james/james-mobile.glb',tag:'STREET RUNNER'},
  {id:'ninja',name:'Ninja',price:500,url:'/models/paid_character/ninja/ninja-mobile.glb',tag:'SILENT & SWIFT'},
  {id:'swat',name:'SWAT',price:750,url:'/models/paid_character/swat/swat-mobile.glb',tag:'TACTICAL RUNNER'},
  {id:'civic',name:'Honda Civic',price:1000,url:'/models/honda_civic_character/civic-mobile.glb',tag:'MALAYSIAN CRUISER'}
] as const;
export type CharacterId=typeof CHARACTERS[number]['id'];
export interface StoreProfile {balance:number;earned:number;owned:CharacterId[];equipped:CharacterId}
