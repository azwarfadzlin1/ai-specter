export const CHARACTERS=[
  {id:'leonard',name:'Leonard',price:0,url:'/models/leonard/leonard.gltf',tag:'THE ORIGINAL'},
  {id:'james',name:'James',price:250,url:'/models/paid_character/james/james.gltf',tag:'STREET RUNNER'},
  {id:'ninja',name:'Ninja',price:500,url:'/models/paid_character/ninja/ninja.gltf',tag:'SILENT & SWIFT'},
  {id:'swat',name:'SWAT',price:750,url:'/models/paid_character/swat/swat.gltf',tag:'TACTICAL RUNNER'}
] as const;
export type CharacterId=typeof CHARACTERS[number]['id'];
export interface StoreProfile {balance:number;earned:number;owned:CharacterId[];equipped:CharacterId}
