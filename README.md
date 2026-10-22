# Fiuu Run — Fiuu AI Spectre

A mobile-first endless runner for Fiuu Day, with three lanes on HQ, City and Suburban and five on Racing Track, now with a Three.js 3D office based on supplied Fiuu reference photos and an exterior video. Jump or dodge guardrails, space mines and traffic cones, collect payment tokens, and stay ahead of the crawl monster. Speed increases throughout a run, from 1× to 3.5×. Three hits end the chase. Runs have a ten-minute maximum.

## Fiuu office environment

The responsive neon arcade uses a live 3D scene and shared leaderboard. Play opens one map/name/start screen. A mobile bottom bar opens Home, Store, Badges, Photo and Ranks. Runs begin once their models and server session are ready; audio downloads do not block starting. Phone gameplay has safe-area-aware score, coins, speed, 3D heart icons and an accessible pause button. The original light office interior is preserved; City and Suburban Area are the other playable routes.

The active blocker GLBs are guardrail-section, space-mine and traffic-cone, plus the Fiuu coin. Obstacle bounds and jump clearance are tested together. Coins stay in their lanes and require physical contact. Coins spawn in lines of six. Consecutive pickups climb through six pitch levels and stay at the highest level until a missed coin, pause, hit or gap resets the streak. The soundtrack loops during play, crash audio follows hits, and endsound.weba plays once at the end of a run.

Choose Fiuu HQ, City District, Suburban Area or Racing Track using the floating map cards. Swipe on a phone, click a card or arrow, or use the keyboard arrows. Each card shows a preview rendered from its actual 3D environment. Enter your runner name and press Run on the same screen. The last map is remembered in this browser. All four routes use the same scoring and shared leaderboard.

The office uses the reference's grey carpet tile pattern, white chairs, cream bench desks, orange drawer pedestals, glass partition and suspended strip lights. The entrance uses blue signage with green trim, glass double doors and black handles, plus the video's blue upper floors, red facade fins and blue walkway railing. Geometry and signage are stylized approximations, not measured architectural models or a supplied official vector logo. The aisle is widened for three-lane gameplay; the desks and chairs are scenery outside the collision lanes.

The bench desks have separate tabletops, centre dividers, metal legs and orange drawer units offset from the seating positions. Chairs face the desks across a clear gap and have framed mesh backs. Suspended Fiuu logo boards repeat every 24 metres above the office route.

Map 2 uses the supplied Kenney City Kit Commercial 2.1 models directly: three shop buildings along both sidewalks, three taller buildings behind them, and awnings, overhangs and parasols. A blue three-lane path connects the district visually to Fiuu. All nine GLBs retain their UVs and use `public/models/city/Textures/colormap.png`. Scenery is batched into nine instanced meshes and recycled in 48-metre blocks. Buildings and props stay outside the playable lanes. A simple streetscape remains while the assets load or if loading fails. This city replaces the former procedural outdoor facades; the office and Fiuu entrance remain available.

Repeated furniture is batched and instanced along recycled eight-metre sections. The renderer caps device pixel ratio and reduces it on slower rendering. No per-frame model downloads or generated assets are needed. If WebGL cannot initialize, the previous 2D runner remains available as a fallback. A lost WebGL context pauses the run and displays a reload notice. Performance still needs testing on actual target phones.

The player uses the supplied skinned Leonard character, prepared from the five Mixamo FBX source files as a single glTF rig with run, slide, jump, flip, and hit clips. Leonard faces down the trail through one container rotation. Animations freeze when paused and reset between runs. Original diffuse, hair, and normal textures are retained at 1024px. The guard has been replaced by the supplied Warrok crawl monster with its original skin. It appears after the first obstacle hit, advances further after the second, and catches the runner after the third, with a 2.2-second fall and bite sequence before results. If a model cannot load, the fallback is a procedural creature rather than a human guard. See `public/models/README.md` for asset preparation and orientation details.

Reference photos and extracted video frames are kept in `references/`, not copied into the production build. Development serving denies access to this folder and the SQLite data folder.

## Run locally

Requires Node.js 24 or later. From this folder:

```powershell
npm.cmd install
npm.cmd run dev
```

Open **http://localhost:5173**. The terminal also prints this computer's LAN addresses. The **Play on your phone** button shows a QR code. Phones must be on the same network, and Windows Firewall / Wi-Fi policies must permit access to port 5173. A LAN address is not accessible over mobile data.

After the initial installation, you can also double-click **Start-Game.cmd**. Keep its terminal window open while playing.

## Controls

| Action | Phone | Keyboard |
| --- | --- | --- |
| Change lane | Swipe left/right or touch buttons | Left/right or A/D |
| Jump a barrier | Swipe up or Jump button | Up, W, or Space |
| Slide / fast drop | Swipe down or Slide button | Down or S |
| Pause | Pause button | P or Escape |

The game pauses when its browser tab loses focus. Jumping does not avoid bugs or fraud traps. Every obstacle wave has at least one clear lane. Points = floor(distance × 2) + tokens × 50. The best run per normalized name counts for ranking; equal scores share the same reported rank, ordered by first achieved on the board. Names identify score histories without a login: anyone entering the same name shares its scores.

## Shared leaderboard

The Node server stores runs in SQLite at `data/fraud-run.sqlite` by default. All devices using this server share the board; scores survive restarts. Do not delete `data/` if you want to keep local scores. For hosted Supabase scores, follow [supabase/README.md](supabase/README.md) and run [supabase/setup.sql](supabase/setup.sql). Set `SUPABASE_URL` and `SUPABASE_SECRET_KEY` in `.env`, then restart. The event display is **http://localhost:5173/?display=leaderboard**, updating every five seconds.

Submission uses single-use server-issued run tokens, server-calculated scores, duration/distance plausibility checks, request limits, and input validation. Retrying a successfully saved token returns the original result without creating a duplicate run. Validation is not fully authoritative: a modified browser can fabricate plausible gameplay. Scores are tied to normalized names across browsers and devices (`Azwar`, `azwar`, and ` azwar ` share one history). A different name selects another history; old scores remain. The browser remembers the last name used. No email, password or Supabase Auth setup is required. Existing SQLite runs are regrouped by name without deleting them; they are not automatically uploaded to Supabase.

## Runner characters

Choose and unlock preset runners in the Runner Store. Selfie upload, AI portrait
generation, and custom colour selection have been removed. Scores and character
purchases are preserved.

## Build, check, deploy

```powershell
npm.cmd run build
npm.cmd test
npm.cmd start
```

`build` type-checks TypeScript and builds the frontend into `dist/`. `start` serves that build and the API on the same port. This is a **Node app with persistent storage**, not a static-only website. Host it with a persistent writable disk or move the database to a hosted service before using ephemeral/serverless hosting. Set `PORT`, `DATA_DIR`, and `PUBLIC_URL` for the deployment. HTTPS public hosting lets players join over mobile data; the QR then uses `PUBLIC_URL`. Deployment and a public URL are not configured yet.

## GitHub and continuous integration

`npm run build`, `dev`, `start`, and `test` first compile the shared TypeScript rules/name helpers into `server/generated/*.mjs` using `scripts/prepare-server.mjs`. Server imports use those explicit JavaScript paths: Vercel's TypeScript packaging otherwise renames `.ts` files without updating imports in `.mjs` modules. Generated helpers stay out of Git and are rebuilt from the same frontend sources; no scoring constants are maintained twice. A deployment-package test starts the API without the original TypeScript files or frontend dependencies.

The `Game CI` GitHub Actions workflow runs on pushes, pull requests, and manual dispatch. It uses Node.js 24, installs the lockfile with `npm ci`, type-checks/builds, then runs the tests. Build runs first because HTTP integration tests check production assets in `dist/`. CI uses temporary local databases and does not need Supabase credentials or write to the event leaderboard.

Prepared runtime models, textures and animation packages are committed. Original FBX downloads, office reference media, screenshots, local databases, `.env` files, and hosting/editor state stay local. Keep original model downloads separately if you need to regenerate model packages; cloning this repository is sufficient to run, build and test the game. Copy `.env.example` to `.env` for local configuration.

GitHub CI validates changes. To deploy with Vercel, import this repository with preset **Vite** and root directory **./**. `vercel.json` sets install command `npm ci`, build command `npm run build`, output directory `dist`, and the Singapore function region. Use Node.js **24.x**. Add server-only environment variables `SUPABASE_URL` and `SUPABASE_SECRET_KEY` from local `.env` before deploying. Do not add `VITE_` or `NEXT_PUBLIC_` prefixes to the secret.

The files under `api/` expose the existing game API as Vercel Functions; Vercel serves the built game/models separately. Cloud functions require Supabase and never fall back to a writable local database. The phone QR automatically uses the public request hostname; optionally set `PUBLIC_URL` once the custom domain is attached. No root-domain or DNS changes are needed until the Vercel URL works. After deployment verify `/api/config`, `/api/leaderboard`, and saving/retrying a run, then test from mobile data. Future pushes to the connected production branch trigger Vercel deployments; GitHub CI and Vercel builds run separately, so deployment is not gated on the GitHub check by this configuration.

## Project map

- `src/rules.ts` — acceleration, fair obstacle waves, collisions, scoring. Shared with server validation.
- `src/game.ts` — game loop, touch/keyboard input, 2D fallback.
- `src/office-scene.ts` — Three.js office/exterior geometry, instanced furniture, Leonard loader, characters and obstacles.
- `src/city-scene.ts` — supplied city GLB loading, streetscape placement and recycled instances for map 2.
- `src/runner-model.ts` — shared facing convention, root-motion cleanup, and animation playback.
- `src/model-config.ts` — active character roles, canonical source folders and runtime URLs.
- `src/chase.ts` — monster gap, smoothing and catch reveal timing.
- `assets/source/` — organized source copies for Xbot, Leonard and the crawl monster.
- `scripts/prepare-leonard.mjs`, `scripts/prepare-monster.mjs` — preparation commands using the shared model pipeline.
- `src/main.ts` — menus, HUD, leaderboard, character store, QR joining.
- `src/style.css` — responsive desktop/mobile layout.
- `server/index.mjs` — HTTP server, run validation, character store endpoints.
- `server/score-store.mjs` — local SQLite or hosted Supabase scores and run sessions.
- `api/`, `server/vercel-handler.mjs`, `vercel.json` — Vercel API entry points and deployment settings.
- `supabase/` — shared database setup SQL and connection instructions.
- `tests/` — gameplay invariants and HTTP/database integration tests.

The frontend uses TypeScript, Vite, Three.js, and a Canvas 2D fallback. Google Fonts improves typography when online; system fonts are the fallback. The environment is created locally in code; Leonard uses the supplied model and skin textures. Production builds include the prepared model and exclude the large FBX source downloads.


## Maps and runner store

Each route has three exclusive hazards:

| Map | Obstacles |
| --- | --- |
| Fiuu HQ | Guardrail, Space Mine, Laser Firewall |
| City District | Red Barrier, Overhead Barrier, Racing Pylon |
| Suburban Area | Cheep Cheep, Bullet Bill, Boo |
| Racing Track | Speed Bump, Track Wall, Low Track Gate |

The Store button loads a collection by runner name. All saved runs contribute coins,
including earlier runs. Spending coins does not reduce leaderboard scores. James, Ninja, SWAT, and Honda Civic each cost
250 coins; Leonard remains the free starter. Unlocking equips the character; owned characters
can be equipped freely, including Leonard. Use the same normalized name on any device.
Names are shared identities without login, as designed for this event.

For an existing Supabase project run `supabase/character-store.sql` once. A fresh
project can run `supabase/setup.sql`, which includes the store migration. Purchases
lock the profile row, use server-side prices, and are idempotent per character.
Only saved run coins are spendable, so retry an unsuccessful score save first.
Local SQLite creates the store tables automatically.

Prepared character models live under `public/models/paid_character/<name>/`.
Original FBX files stay local and are not deployed. Regenerate with
`npm run prepare:paid -- --python <Python with Pillow>`. Running clips come from
the supplied skins; the remaining Leonard clips are matched to each Mixamo rig.
`npm run prepare:racing` converts the selected racing-kit FBX files to glTF,
repairing the ASCII indentation and array terminators before conversion.
Power-up assets are reserved for the next update.


### Top 30 and faster character switching

Open `/leaderboard.html` for the live top 30, with one best run per normalized
name. The game shows the top 10 beside the canvas on desktop and top 3 on the phone home screen. Ranks opens the top 30 in a live in-app panel without interrupting menu music. The standalone standings page remains available.
Existing Supabase projects run `supabase/leaderboard-top-30.sql` once.

Store previews are static ~8–10 KB WebP renders, generated offline with
`npm run prepare:previews`. They do not download 3D models. Runtime characters
use `*-mobile.glb`, preserving all five clips with Meshopt geometry compression
and 512px WebP textures. Regenerate with `npm run optimize:characters` after
preparing the original models. Models cache for the session, preload when an
unlock/equip button is hovered or focused, and compile before becoming visible.
A first selection still depends on network and device speed.

Office Laser Firewall, City Overhead Barrier, Suburban Bullet Bill, and Racing
Low Track Gate require sliding or a lane change. Other barriers remain jumpable.


### Progressive challenge

Every new run resets to Warmup. Difficulty grows at 20, 45, 90, 150, 225, 330,
and 450 seconds: sparse single obstacles become two-lane blocks, then alternating
chicanes and occasional full rows requiring a jump or slide. Later stages reduce
row spacing to 0.47 seconds. Adjacent clear lanes, uniform full-row actions, and
spacing between mandatory actions keep the patterns achievable. The HUD shows
the level, and a toast announces each progression. Speed and scoring formulas
are unchanged, so server run verification and existing scores still work.


### Character abilities and collectible power-ups

Jump with W / Up; Space activates the equipped character's ability. Phones have a large ability button; swipe gestures still control movement. Leonard heals one heart once per run (only when hurt), Ninja throws three lane-targeted shuriken with a 30s cooldown, James passes through obstacles for 4s with a 35s cooldown, and SWAT starts with passive armour that absorbs one hit and recharges in 40s. Timers advance only during active gameplay.

Collect a labelled pink heart to restore one heart (maximum three), a blue shield badge for one-hit protection lasting up to 12s, a glowing horseshoe magnet for an 8s coin magnet, or a gold mystery block for 8s of doubled coin earnings. Repeat pickups refresh their timer. Shields are consumed before armour; one collision never consumes both. Ghost Mode and normal post-hit invulnerability preserve protection. Power-ups begin after an 18-second warmup, then spawn roughly every 24–34s on the next clear wave. Healing is more likely when a heart is missing. Coins require physical contact unless Magnet is active.

Doubled coins count toward both score and the existing name-based store balance after a successful save. No Supabase migration is needed. The API keeps duration/distance checks and uses a doubled upper bound for valid coin totals. Uploaded MP3 cues cover pickups, healing and character abilities; synthesised cues cover destruction, protection breaking and expiry, and provide fallbacks. Mute/pause/end cancel active effects. Important effects briefly lower music volume.

The supplied power-up GLBs live in `public/models/powerup`. `npm run prepare:powerups` makes the mystery block's mobile texture variant; runtime fallback shapes remain available if model downloads fail.


The results screen includes a full-width **Go to Home** button after score saving. Returning home keeps the current name and purchased characters. The uploaded theme in `public/theme_background_sound` loops quietly across Home, map selection, Store, achievements, photo settings and Ranks. Autoplay is attempted on load; browsers that require a gesture start on the first tap/key. Runs retain the original `/models/sound/videoplayback.weba` soundtrack. Results play the end cue and restore menu music. Returning Home restores the home theme; tracks never overlap. Mute and hidden-tab handling apply to both tracks. Pausing a run pauses the track, and resuming continues from its previous position.

Character auras follow the same jump lift as the character rig, track lane changes, and compress into the slide posture. SWAT uses a faceted blue shield, James has cyan ghost rings and motes, and Ninja has a violet spiral while shuriken are active. Aura rendering does not alter collision protection or cooldowns.


Uploaded cues: `power-up.mp3` (supplied `smw_power-up.mp3`) plays on shield/magnet/double pickups and James activation; `extra-life.mp3` (supplied Zapsplat extra-life file) plays on heart pickups and Leonard healing; `katana-schwing.mp3` plays on each actual Ninja throw. The swish is limited to 0.8s per throw to keep three consecutive throws clear. Existing synthesised cues remain as fallbacks if a supplied file cannot load.

Losing the final heart triggers a 2.2s cartoon capture: the runner falls, the monster lunges and moves its existing jaw, then the runner shrinks out of view beneath it. The camera eases toward the capture and the end sound plays when results appear. Quitting or completing the time limit skips capture. The sequence never advances the run clock or score.


Suburban Cheep Cheep and Bullet Bill models are rotated before their lane bounds are normalised so their faces point toward the approaching runner (+Z). Boo already faces +Z. Home buttons use explicit labels and high-contrast outlines. Store and phone-link dialogs have sticky toolbars with 48px Close controls; the store toolbar also has a Home button, so navigation remains reachable after scrolling through runners.

Active magnet feedback uses cyan attraction waves and a floating magnet that follow the runner through jumps/slides, independently of shields/character abilities. Power-ups begin spawning after an 18-second warmup, then every 24–34 seconds (next clear wave); there is no guaranteed early magnet. Setup instructions are expandable, active effects use icon/timer badges, and menus share SVG navigation icons.


## Mobile navigation, achievements and photo obstacles

The phone uses full-screen panels with sticky Back/Close controls, large touch targets and browser Back support. Map/name entry uses the visual viewport so the Run action can stay above the keyboard. Store returns to its opener and has a sticky Done action. Failed score saves offer retry or an explicit leave-without-saving confirmation.

Badges track six milestones from successfully saved runs, keyed by normalized name in this browser. Token retries do not count twice. Achievement progress is device-local and is not a Supabase reward/currency system.

Photo opens a device-only photo picker/camera capture option. A centre-cropped 384px WebP is saved in browser storage, with an enable toggle and Remove control. It never leaves the device; no photo API, AI service, or database migration is used. Formats depend on the browser decoder (JPG/PNG/WebP recommended), with a 12 MB input limit. The 3D photo cube skin replaces selected existing jumpable obstacles on all maps, preserving each blocker's collision bounds. Coins and slide obstacles are never replaced. Removing/disabling the photo immediately restores original visuals. A 2D fallback also renders the photo skin.

## Branding, pursuers and responsive actions

The header and gameplay HUD use the supplied `public/Fiuu_Logo-01.png`, recoloured white with CSS while retaining its alpha and proportions. Runner Store, Leaderboard, Achievements and Photo obstacle share desktop navigation cards; the phone retains its bottom navigation. The existing post-Play How to play guide contains compact key/swipe instructions.

Map pursuers are Fiuu HQ → Infosec, City District → Monster, Suburban Area → Zombie, Racing Track → Police Car. The three supplied FBXs are converted with `node scripts/prepare-pursuers.mjs` into animated, textured mobile GLBs (335–436 KB) and loaded/cached by map. Keep source FBXs locally in `public/models/crawl-monster`; Git ignores them and intermediate conversion files. Each new source supplies a run cycle; the existing procedural capture sequence remains, without a new authored attack animation. FBX shininess-exponent maps are unsupported by Three's importer; diffuse appearance is retained.

Jump and slide durations shorten with speed and imported clips follow the same action clock as collision checks. Jump interrupts slide; down immediately dives into slide; near-landing jump input is briefly buffered. Swipes trigger at 16 pixels of travel, before finger release. Collision uses the pose at obstacle crossing rather than the end of the frame. Difficulty, maximum speed and obstacle density are unchanged. Regression tests cover alternating max-speed rows at 30/60/120 FPS, swipe threshold/cancellation, animation clock synchronization and imported pursuer rigs.


The City Monster and Suburban Zombie now use a height of 1.75m each, while Infosec remains 2m. Racing uses the supplied police car, grounded at 0.8m tall. Honda Civic is a 250-coin Runner Store character with a once-per-run Pit Stop heal. Run supabase/honda-civic.sql for existing Supabase projects; purchases and scores are retained. Both car sources lack animation clips, so Civic uses procedural jump, banking and low drift/slide poses. Full vehicle source GLBs stay local; node scripts/prepare-vehicles.mjs builds mobile GLBs (police 1.28 MiB, Civic 669 KiB), and node scripts/prepare-vehicle-previews.mjs rebuilds the Civic store image. Photo obstacles now use a single box with the cropped photo on every face, retaining blocker width/height and device-only storage.

## Instructions and event leaderboard display

How to play opens the existing guide content in a separate dialog instead of expanding the sticky map/run form. A fixed Back/Close toolbar and Got it — back to maps action stay visible, with only the guide body scrolling. Closing with the action, Escape or browser Back preserves the selected map, runner name and form position.

Open `/live.html` on the presentation screen, or choose Live Display on `/leaderboard.html`. It uses the existing shared leaderboard API: the top three remain visible while ranks 4–30 rotate in groups of nine every 12 seconds. Saved best scores refresh every five seconds; ongoing unsaved runs do not appear. A connection indicator, update time, manual refresh, full-screen control and game QR are included. On a failed fetch, the last valid scores remain visible and polling retries; returning to the tab refreshes immediately. No Supabase migration is required.


### Event audio and uniform character prices

Civic obstacle damage plays `metal-pipe-clang.mp3`. Losing the final heart as Civic plays `car-crash_OwBDipR.mp3` after the capture animation instead of the regular end cue. Human runner hits use `bone-crack.mp3`. Mute, hidden-tab handling, and pause cancel these effects; missing custom hit audio falls back to the original crash sound. Quitting and reaching the time limit retain the regular end cue.

All four paid characters cost 250 coins. Unowned characters display a lock badge and muted preview until bought; the free Leonard starter remains available. Existing purchases keep their original recorded cost and ownership. **Existing hosted Supabase projects must run `supabase/uniform-character-prices.sql` once** to apply the new prices on the server. Local SQLite reads the shared catalog automatically.


### Outdoor route readability update

City uses dark textured asphalt, cyan edge markers, streetlamps, planters and benches. The overhead barrier now has an opaque amber body, dark warning bands and a downward slide arrow within its original collision bounds. Suburban adds mailboxes, flowerbeds and warm roadside lighting. Racing adds textured asphalt and tyre lines, correct alternating red/white curbs, runoff lanes, painted grid/finish markings, crowd detail, timing boards and low transparent-cutout fencing so the circuit stays visible. The racing-kit stands and garages face inward. New scenery is instanced and recycled; roadside speed effects stay outside the lanes and respect reduced motion. HQ environment geometry is unchanged.

Shield pickups use a rounded cyan badge/checkmark instead of the star, and health pickups use a pink heart. Collectibles have a ground halo and a COLLECT label. Healing has a 28% share of pickup spawns while hurt (previously 20%); full-health players never receive a heart. The existing 18-second warmup, 24–34-second pickup cadence, three-heart cap, and scoring are unchanged.


### Five-lane Racing Track and Civic ending audio

Racing Track now has five playable lanes; HQ, City and Suburban retain three. Every run starts in the middle lane. Track markings, obstacle waves, coins, power-ups, Ninja shots, photo obstacles, and the 2D fallback use the selected route’s lane count. Later patterns move the clear path by one lane at a time; mandatory action rows span all five racing lanes with one uniform jump/slide action. Racing has a wider road and camera framing to keep the outer lanes readable. Score and coin-verification formulas are unchanged.

After a Civic loss, the capture sequence plays the car-crash clip, then the regular ending song. Menu music waits for both to finish. Starting another run, muting, or hiding the tab cancels the pending ending sequence; it cannot restart over a new run.


Healing pickups use the same 18-second opening warmup and 24–34 second pickup cadence on every map. With one heart remaining, the next eligible clear-lane pickup is healing; with two hearts, at most one non-healing pickup is offered before a healing pickup. The normal injured roll keeps its 28% share. Full health and new runs reset the guarantee. The pink 3D heart is labelled COLLECT +1 HEART, must be physically collected, and restores one heart up to three. It does not spawn extra pickups or consume the once-per-run Leonard/Civic healing ability.
