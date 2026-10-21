/** Dialogs integrate with the phone's Back gesture and restore focus to their opener. */
let applyingHistory=false;
export function openPanel(dialog:HTMLDialogElement){
 if(dialog.open)return;
 dialog.showModal();dialog.scrollTop=0;
 history.pushState({...history.state,fiuuPanel:dialog.id},'');
 if(!dialog.dataset.historyBound){
  dialog.dataset.historyBound='true';
  dialog.addEventListener('close',()=>{if(!applyingHistory&&history.state?.fiuuPanel===dialog.id)history.back();});
 }
}
export function syncPanels(panelId?:string){
 applyingHistory=true;
 for(const dialog of document.querySelectorAll<HTMLDialogElement>('dialog[open]'))if(dialog.id!==panelId)dialog.close();
 const dialog=panelId?document.getElementById(panelId) as HTMLDialogElement:null;
 if(dialog&&!dialog.open)dialog.showModal();
 applyingHistory=false;
}
