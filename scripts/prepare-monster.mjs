import { MODEL_ASSETS } from '../src/model-config.ts';
import { prepareCharacter } from './model-pipeline.mjs';
await prepareCharacter(MODEL_ASSETS.monster);
