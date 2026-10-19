import {prepareCharacter} from './model-pipeline.mjs';
for(const slug of ['james','ninja','swat']) await prepareCharacter({
  character:slug.toUpperCase(),sourceDirectory:'.',slug:'paid_character/'+slug,
  baseFile:'public/models/paid_character/'+slug+'.fbx',defaultClip:'run',
  files:{run:'public/models/paid_character/'+slug+'.fbx',
    jump:'assets/source/leonard/Running Jump (leonard).fbx',slide:'assets/source/leonard/Running Slide (leonard).fbx',
    flip:'assets/source/leonard/Running Forward Flip (leonard).fbx',hit:'assets/source/leonard/Hit To Side Of Body(leonard).fbx'}
});
