# Runtime models

| Folder | Used for |
| --- | --- |
| `leonard/` | Active runner: glTF, skin textures and five animations |
| `crawl-monster/` | Chasing creature: glTF, textures and crawl animation |
| `city/` | Map 2: supplied Kenney City Kit Commercial 2.1 GLBs and `Textures/colormap.png` |
| `suburban/` | Map 3: six house variants, fences, paths, planters and trees, with `Textures/colormap.png` |
| `blocker/` | Active guardrail, space mine, traffic cone and Fiuu coin GLBs. Previous laser/trap files are retained but are no longer loaded. |
| `sound/` | Looping music, opening monster call, coin pickup, obstacle crash and end-of-run audio |

Keep filenames and texture paths together. `city/Textures` is case-sensitive on the deployed site. The original nine GLBs use that relative texture path and are loaded directly, preserving their UVs and materials. Runtime assets are included in Git and Vercel builds. No source FBX belongs in this folder.

Editable FBX files live in `assets/source/leonard`, `assets/source/crawl-monster`, and `assets/source/xbot`. Leonard downloads that previously sat loose here are now in `assets/source/leonard/original-downloads`. The old `base_model` and `guard_model` folders are preserved under the matching source folders as `original-downloads`. Canonical preparation inputs stay at the top of each source folder.

Map 2 layout and instancing are in `src/city-scene.ts`; the blue track and map selection remain in `src/office-scene.ts` and `src/main.ts`.

Map 3 uses `src/suburban-scene.ts` and the same instancing system. Houses and props stay outside the three running lanes and recycle in 72-metre blocks. The former entrance preview is replaced by the playable Suburban Area route.
