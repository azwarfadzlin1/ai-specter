import {openPanel} from './panel-navigation.ts';
import {icon} from './ui-icons.ts';
/** Reuse the existing guide content without expanding the sticky run form. */
export function createHowToPlay(guide:HTMLElement){
 const dialog=document.createElement('dialog');dialog.id='how-to-play-dialog';dialog.className='flow-dialog';dialog.setAttribute('aria-labelledby','guide-title');
 dialog.innerHTML=`<div class="dialog-toolbar"><button class="panel-back" aria-label="Back to map selection">${icon('back')} Back</button><strong id="guide-title">How to play</strong><button class="panel-close" aria-label="Close how to play">${icon('close')}</button></div><div class="guide-content"></div><div class="guide-footer"><button class="button primary">Got it — back to maps ${icon('check')}</button></div>`;
 const content=dialog.querySelector('.guide-content')!;
 for(const child of [...guide.children])if(child.tagName!=='SUMMARY')content.append(child);
 guide.remove();document.body.append(dialog);
 for(const button of dialog.querySelectorAll<HTMLButtonElement>('button'))button.onclick=()=>dialog.close();
 const trigger=document.createElement('button');trigger.type='button';trigger.className='how-to-open';trigger.setAttribute('aria-haspopup','dialog');trigger.setAttribute('aria-controls',dialog.id);
 trigger.innerHTML=`<span>${icon('help')} How to play</span>${icon('chevron')}`;trigger.onclick=()=>openPanel(dialog);
 return trigger;
}
