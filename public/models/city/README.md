# City Kit Commercial 2.1

Supplied Kenney city assets: six buildings and three street details. Keep `Textures/colormap.png` at its current path; every GLB references it. The game loads all nine models, preserves their texture UVs, and instances shops, towers, awnings, overhangs and parasols beside the running track.

Layout, scale and repetition are configured in `src/city-scene.ts`. Buildings are scenery; obstacle collision logic stays shared with the office map. Loading failures keep a simple fallback streetscape playable.
