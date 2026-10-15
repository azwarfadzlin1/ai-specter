# Editable model sources

These are the canonical source copies used by the preparation scripts. Original downloads under `public/models` have been retained as legacy archives because automated file-move cleanup was blocked. The legacy files are not loaded by the game or included in production builds.

| Folder | Role | Change this when... |
| --- | --- | --- |
| `leonard/` | Active player skin and five motions | Replacing Leonard's look or run/jump/slide/flip/hit animations |
| `crawl-monster/` | Active pursuing Warrok creature | Replacing the monster's skin or crawl animation |
| `xbot/` | Original Xbot animation references | Working on an alternate rig; not the active player |

Active roles, source filenames and output URLs are defined in `src/model-config.ts`. Xbot and Leonard are separate characters: editing Xbot does not change Leonard's skin.

After editing FBX source files, regenerate the relevant runtime package with `npm run prepare:leonard` or `npm run prepare:monster`. Both accept `-- --python "C:/path/to/python.exe"` and need Pillow for texture preparation. Do not manually edit generated geometry buffers or rename texture files independently of the glTF.
