// Active roles and preparation inputs. Change source FBX files, then regenerate.
export const MODEL_ASSETS = {
  leonard: {
    character: 'Leonard', sourceDirectory: 'assets/source/leonard', slug: 'leonard',
    url: '/models/leonard/leonard.gltf', defaultClip: 'run',
    files: {
      run: 'Running (leonard).fbx', slide: 'Running Slide (leonard).fbx',
      jump: 'Running Jump (leonard).fbx', flip: 'Running Forward Flip (leonard).fbx',
      hit: 'Hit To Side Of Body(leonard).fbx'
    }
  },
  monster: {
    character: 'Crawl Monster', sourceDirectory: 'assets/source/crawl-monster', slug: 'crawl-monster',
    url: '/models/crawl-monster/crawl-monster.gltf', defaultClip: 'crawl',
    files: { crawl: 'Running Crawl.fbx' }
  }
} as const;
export const ACTIVE_RUNNER = MODEL_ASSETS.leonard;
export const ACTIVE_CHASER = MODEL_ASSETS.monster;
// Xbot's original animation downloads are reference assets, not the active skin.
export const XBOT_SOURCE_DIRECTORY = 'assets/source/xbot';
