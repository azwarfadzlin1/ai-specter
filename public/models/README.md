# Runtime models

| Folder | Used for |
| --- | --- |
| `leonard/` | Active runner: glTF, skin textures and five animations |
| `crawl-monster/` | Chasing creature: glTF, textures and crawl animation |
| `city/` | Map 2: supplied Kenney City Kit Commercial 2.1 GLBs and `Textures/colormap.png` |
| `blocker/` | Supplied firewall, fraud trap and Fiuu coin GLBs, including embedded neon textures |

Keep filenames and texture paths together. `city/Textures` is case-sensitive on the deployed site. The original nine GLBs use that relative texture path and are loaded directly, preserving their UVs and materials. Runtime assets are included in Git and Vercel builds. No source FBX belongs in this folder.

Editable FBX files live in `assets/source/leonard`, `assets/source/crawl-monster`, and `assets/source/xbot`. Leonard downloads that previously sat loose here are now in `assets/source/leonard/original-downloads`. The old `base_model` and `guard_model` folders are preserved under the matching source folders as `original-downloads`. Canonical preparation inputs stay at the top of each source folder.

Map 2 layout and instancing are in `src/city-scene.ts`; the blue track and map selection remain in `src/office-scene.ts` and `src/main.ts`.
