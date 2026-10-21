import * as THREE from 'three';
import {icon} from './ui-icons.ts';
import {openPanel} from './panel-navigation.ts';
import {createFriendObstacle} from './friend-obstacle.ts';
import {modelThumbnail} from './blocker-models.ts';
const KEY='fiuurun:friend-photo';
export class FriendPhotoPanel{
 readonly dialog:HTMLDialogElement;private data='';private enabled=false;private version=0;
 constructor(private onChange:(image:HTMLImageElement|null)=>void){
  this.dialog=document.createElement('dialog');this.dialog.id='friend-dialog';this.dialog.className='flow-dialog';
  this.dialog.innerHTML=`<div class="dialog-toolbar"><button class="panel-back" aria-label="Back from photo obstacle">${icon('back')} Back</button><strong>Photo obstacle</strong><button class="panel-close" aria-label="Close photo obstacle">${icon('close')}</button></div><div class="panel-content"><h2>A familiar face.</h2><p>Turn a photo into a mini 3D blocker. Jump over it or dodge.</p><div class="friend-preview"><img alt="Your photo obstacle preview" hidden/><span>${icon('camera')}Add a photo to preview</span></div><div class="photo-actions"><label class="button primary" role="button" tabindex="0" for="friend-camera">${icon('camera')} Take photo</label><label class="button subtle" role="button" tabindex="0" for="friend-file">${icon('image')} Choose photo</label><input id="friend-camera" type="file" accept="image/*" capture="environment" hidden/><input id="friend-file" type="file" accept="image/*" hidden/></div><label class="photo-toggle"><span>Use in my runs<small>Replaces some jumpable obstacles on every map.</small></span><input id="friend-enabled" type="checkbox" disabled/></label><button class="button subtle photo-remove" disabled>${icon('close')} Remove photo</button><p class="photo-status" role="status"></p><p class="privacy-note">Only on this device. Your photo is never uploaded.</p><button class="button primary panel-done">Done ${icon('check')}</button></div>`;
  document.body.append(this.dialog);
  for(const selector of ['.panel-back','.panel-close','.panel-done'])this.dialog.querySelector<HTMLButtonElement>(selector)!.onclick=()=>this.dialog.close();
  this.dialog.querySelectorAll<HTMLLabelElement>('.photo-actions label').forEach(label=>label.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();this.dialog.querySelector<HTMLInputElement>('#'+label.htmlFor)!.click();}});
  this.dialog.querySelectorAll<HTMLInputElement>('[type=file]').forEach(input=>input.onchange=()=>{const file=input.files?.[0];if(file)void this.choose(file);input.value='';});
  this.dialog.querySelector<HTMLInputElement>('#friend-enabled')!.onchange=e=>{this.enabled=(e.target as HTMLInputElement).checked;this.persist();void this.apply();};
  this.dialog.querySelector<HTMLButtonElement>('.photo-remove')!.onclick=()=>{this.version++;this.data='';this.enabled=false;try{localStorage.removeItem(KEY);}catch{}this.onChange(null);this.draw(null);this.status('Photo removed from this device.');};
  try{const saved=JSON.parse(localStorage.getItem(KEY)||'null');if(saved&&typeof saved.data==='string'&&/^data:image\/(webp|jpeg);base64,/.test(saved.data)&&saved.data.length<700000){this.data=saved.data;this.enabled=!!saved.enabled;void this.apply();}}catch{}
 }
 open(){openPanel(this.dialog);}
 private status(message:string){this.dialog.querySelector('.photo-status')!.textContent=message;}
 private persist(){try{localStorage.setItem(KEY,JSON.stringify({data:this.data,enabled:this.enabled}));return true;}catch{this.status('Photo works for this visit. Device storage is full, so it will not survive a reload.');return false;}}
 private async choose(file:File){
  if(!file.type.startsWith('image/')||file.type==='image/svg+xml'){this.status('Choose a JPG, PNG, WebP or a photo from your camera.');return;}
  if(file.size>12*1024*1024){this.status('Choose a photo smaller than 12 MB.');return;}
  const version=++this.version,url=URL.createObjectURL(file);this.status('Preparing photo…');
  try{
   const image=new Image();image.src=url;await image.decode();if(version!==this.version)return;
   const canvas=document.createElement('canvas');canvas.width=canvas.height=384;const c=canvas.getContext('2d')!,side=Math.min(image.naturalWidth,image.naturalHeight);
   c.drawImage(image,(image.naturalWidth-side)/2,(image.naturalHeight-side)/2,side,side,0,0,384,384);
   this.data=canvas.toDataURL('image/webp',.82);if(!this.data.startsWith('data:image/webp'))this.data=canvas.toDataURL('image/jpeg',.85);this.enabled=true;const saved=this.persist();await this.apply();if(saved)this.status('Ready. Look for your photo on purple blockers.');
  }catch{this.status('That photo could not open. Try a JPG or PNG.');}finally{URL.revokeObjectURL(url);}
 }
 private async apply(){
  const version=++this.version;
  if(!this.data){this.onChange(null);this.draw(null);return;}
  try{const image=new Image();image.src=this.data;await image.decode();if(version!==this.version)return;this.onChange(this.enabled?image:null);this.draw(image);}catch{this.onChange(null);this.status('Saved photo could not load. Please choose another.');}
 }
 private draw(image:HTMLImageElement|null){
  const preview=this.dialog.querySelector<HTMLImageElement>('.friend-preview img')!,placeholder=this.dialog.querySelector<HTMLElement>('.friend-preview span')!;
  preview.hidden=!image;placeholder.hidden=!!image;
  if(image){
   // One static render per selection. No second WebGL animation loop on a phone.
   let renderer:THREE.WebGLRenderer|null=null;
   const texture=new THREE.Texture(image);texture.colorSpace=THREE.SRGBColorSpace;texture.needsUpdate=true;const model=createFriendObstacle(texture);
   try{renderer=new THREE.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true});renderer.setSize(320,320);preview.src=modelThumbnail(model,renderer);}catch{preview.src=this.data;}
   finally{model.traverse(node=>{if(node instanceof THREE.Mesh){node.geometry.dispose();for(const m of Array.isArray(node.material)?node.material:[node.material])m.dispose();}});texture.dispose();renderer?.dispose();renderer?.forceContextLoss();}
  }else preview.removeAttribute('src');
  const toggle=this.dialog.querySelector<HTMLInputElement>('#friend-enabled')!;toggle.disabled=!image;toggle.checked=this.enabled;this.dialog.querySelector<HTMLButtonElement>('.photo-remove')!.disabled=!image;
 }
}
