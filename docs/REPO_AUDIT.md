# Repository audit — 27 September 2026

Scope: gameplay logic, save/preferences handling, graphics resource ownership, pause timing,
dependencies and unused code, build output, and Vercel's public delivery behavior.

## Bugs corrected

| Finding | Impact | Correction and regression coverage |
| --- | --- | --- |
| Portrait render/readback errors left GPU state changed and failed requests cached | The main view could render into the portrait target; the same portrait would never retry | Always restore the target, clear colour/alpha and tone mapping before awaiting readback; always release the model and pending request. Render-failure and rejected-readback tests cover restoration and retry. |
| Portrait PNGs accumulated for every newly generated enemy | Memory grew through long sessions and random encounters | Retain the 256 most recently used completed portraits; regenerate evicted entries when needed. An eviction test checks that recently used images survive. |
| Replaced status badges and collected crystals were detached without releasing their resources | Old textures, materials and geometry could remain allocated | Release their owned resources; retain Three.js's shared sprite quad. Lifecycle tests verify disposal and shared-geometry preservation. |
| Unit tweens ignored Menu pause; travel could jump after a pause without animation frames | Jump/knockback movement could advance while paused or skip ahead on resume | Use the pause-aware gameplay clock for unit tweens and world travel. Tests cover nested pauses and a paused interval with no frame samples. |
| Saved options accepted arbitrary JSON values | Zero/negative speeds could stall playback; malformed preferences reached rendering/UI code | Normalize known fields, enums, booleans and finite numeric ranges while preserving valid settings and blocked-storage support. |
| AI valued Invite against protected targets | Orators wasted turns on bosses, wards and named characters that always refuse | Share the engine's recruitment eligibility check with AI scoring. The regression first reproduced the wasted Invite, then verified ordinary and protected targets. |

## Easy optimizations and cleanup

- Portrait colour conversion now uses a 256-entry lookup table instead of repeating the
  curve calculation for all 129,024 RGB channels of every portrait.
- Removed `@fontsource/im-fell-english`, which had no CSS or source references.
- Removed obsolete `tools/winshot.sh` and `tools/winplay.sh`. They depended on untracked
  external Windows scripts and hardcoded workstation paths. The portable screenshot,
  Playwright and Docker compatibility tools remain.
- Removed unreferenced helper functions and re-exports after checking source, tests, dev
  pages, CLI entrypoints and content glob registration.
- End-to-end npm scripts rely on Playwright's existing production-build step, avoiding a
  duplicate Vite build.
- Deleted 756 MiB of obsolete failed-run artifacts from the previous transition work;
  retained final reports and original audio masters. These artifacts were already ignored
  by Git and Vercel, so this is local disk cleanup, not a deployment-size claim.
- Kept the existing Unicode-range font imports: browsers already request only the subsets
  used by the page, and dropping them would reduce support for player-entered names.
  See [Fontsource's subset guidance](https://fontsource.org/docs/getting-started/subsets).

`knip.json` records dev pages, diagnostic tools and fixtures as real entrypoints. The two
remaining font dependencies are imported from CSS and are explicitly accounted for.
Unused-file/dependency checks can be repeated with an installed Knip CLI:

```bash
knip --include files,dependencies,unlisted,unresolved
```

## Vercel delivery

> **Retired on 18 November 2026.** The Vercel project no longer exists, and `vercel.json`,
> `.vercelignore` and the `?v=` audio cache rule are gone. 52in1 is the game's public home
> (`npm run package`, `tools/hub/README.md`). The notes below are kept as history.

The production baseline already served hashed JavaScript with Brotli and one-year immutable
caching. HTML correctly required revalidation. Audio supported byte ranges and CDN hits,
but browser requests still required revalidation.

Audio URLs now include the manifest's SHA-256 as `?v=...`. A conditional `vercel.json` header
gives these versioned URLs one-year immutable browser caching. Replacing an audio file
changes its cache key. Unversioned URLs keep their revalidation policy, and HTML stays fresh
across deployments. Music remains the existing 128 kbps MP3 streams; no lossy re-encoding
or additional backend service was introduced.

The static build contains application bundles, fonts and the referenced audio assets.
It does not contain source maps, TypeScript sources, dev pages or browser reports. All audio
files remain referenced by the validated manifest. The Vercel build still runs unit tests,
TypeScript checks and content/audio validation before publishing `dist/`.

Header behavior follows [Vercel's cache guidance](https://vercel.com/docs/caching/cache-control-headers)
and [conditional header configuration](https://vercel.com/docs/project-configuration/vercel-json#headers).
Live verification checks versioned and unversioned audio separately, including a 206 range
response, and confirms HTML revalidation and hashed-JavaScript compression/caching.

## Verification and scope

The audit uses the production build and unit suite, deterministic AI-vs-AI simulation of
72 battles, a dependency advisory audit, configured unused-file/dependency analysis, and
browser checks for audio, portraits/formation, complete battle turns, blocked storage,
WebGL 1 fallback and pausing. Exact final results and deployment checks are recorded in the
pull request accompanying this report.

Local checks passed: production build and 81 unit tests on Node 22.22.3; 40 browser checks
across desktop Chromium/Firefox/WebKit and Android/iPhone profiles; 72 simulated battles
with zero stalls or errors; zero dependency advisories; and no unused files/dependencies
in the configured entrypoint scan.

The campaign simulation checks execution and progression, not balance or guaranteed wins.
Browser device profiles are emulations. Physical phones and real WebGPU hardware are not
certified by these tests. Private Vercel account usage/billing settings were unavailable in
the connected session; deployment verification uses the repository configuration, GitHub
deployment checks and actual public HTTP responses.

# Audit pass 3 — 27 September 2026

Scope: battle engine and AI, story/world flow and saves, battle and menu input, graphics
lifetimes, audio, start-up loading, and repository tooling. Each fix below has a regression
test unless noted; `npm test` covers the engine, state, audio, texture and input cases.

## Bugs corrected

| Area | Finding | Correction |
| --- | --- | --- |
| AI / Reflect | Previews ignored Reflect, so AI casters bounced spells onto themselves | Previews show the bounce onto the caster, as resolution does |
| AI / Teleport | A failed Teleport still ran the planned attack from up to 7 tiles away | `doAction` rejects targets out of reach; the AI re-plans from where it stands |
| AI / performers | AI Bards and Dancers restarted their song every turn; it never resolved | Performers hold while performing and never re-cast a performance |
| AI previews | Death previewed KO on undead (it heals) and on KO-immune units; Raise previewed reviving fallen undead; talk skills previewed hits on monsters without Beast Speech | Previews follow the actual rules (0% for talk without Beast Speech) |
| AI / water | Plans used skills from deep water, where only Attack works | Positions in deep water only consider Attack |
| Engine | Hitting a fallen unit re-knocked it out and reset its KO counter; a performer knocked out mid-song kept a leftover charge; Charm ignored the charmer's side in three-sided battles; Invite could not recruit a foe charmed onto the party's side; Vampire had no effect; EXP ran past 99 at level 99 in battle | Fixed at the source; Vampire now behaves like Confuse |
| World map | Input stayed live for up to 100 ms after a location action finished (stale menus, duplicate story steps); opening the menu of the field you stand on could trigger an ambush; the node `rate` was ignored | Input stays blocked once the map has a result; ambushes roll only after travel, at the node's rate (unchanged 28%) |
| Saves | New Game silently replaced the previous tale's autosave; autosave failures were silent; every ambush victory added a permanent flag; a transient egg list was written into saves | Confirmation before New Game replaces an autosave; one toast on failure; ambush flags are no longer written and are removed from old saves |
| Errands | 30 of 57 errands (PA, MA, Speed) scored every soldier as a flat 60 | Scored from displayed stats on Brave's scale; the tavern shows the favoured stat |
| Battle scripts | Mid-battle script gains of items and gil were overwritten by the victory results (no current content uses them) | They go through the battle's own stock and purse |
| Input | A pinch during facing or deployment ended the turn / placed a unit; the second click of a double-click on a menu item landed on the map; toolbar buttons kept focus so Enter pressed them again; IME conversion keys reached the game | Shared tap detection (`src/ui/taps.ts`) ignores pinches, drags, stray releases and double-click repeats; toolbar buttons don't take focus on click; composition keys are ignored |
| Menus | M / Start / Y did nothing in battle; toasts from the Game Menu's Options were hidden behind it; story choices could sit under the last dialogue line; Esc with a menu open in Game Mode also left Game Mode | The Menu key opens the Game Menu wherever its button shows (cutscenes keep it for Skip); toasts show inside the open menu; choices stack as prompts; an open dialog keeps Escape |
| Game Mode | The edge-swipe guard ate taps on the phone camera buttons; `:modal` threw on browsers older than Chrome 105 / Firefox 103 / Safari 15.6 | Controls near the edge keep their taps; `:modal` has a fallback |
| Graphics | Water used a world-space normal where view space is required (washed-out, camera-dependent shading); weapons and shields ignored status tints; enemy portraits showed the player palette and froze their side's colour; low quality and WebGL 1 had no screen flashes | View-space water normal; held gear tinted; portraits built like the battle model, keyed by side; overlay flash fallback |
| Pause | Spell effects, damage numbers, charge sparks and thunder kept running behind the Game Menu | They run on the pause-aware game clock |
| Audio | Hiding the tab while a track was starting left music silent until the next click; a missing effect was fetched again on every play | The wanted track restarts on return; failures are retried after 10 s |
| Loading | On a busy page the loader could still be fading in (opacity 0.997) when the next screen swapped in | The loader waits until it is fully opaque (browser suite: world-map/title swaps) |

## Loading and performance

- **Start-up textures** — 16 procedural textures are painted before the title. Hashed noise
  lattices and cell points are now computed once per texture instead of per pixel:
  about 2.6× faster (≈680 ms → ≈265 ms on an idle desktop CPU; phones are several times slower),
  pixel-identical (checked by hash in `tests/textures.test.ts`).
- **Parallel downloads** — start-up imported the renderer, node materials, monster models and
  the title flow one after another. The build now adds `modulepreload` links for these chunks
  and `preload` links for the four Latin title fonts, so they download alongside the entry bundle.
  Post-processing effects for the current quality download in parallel while textures paint.
- **Paused frames** — the Game Menu no longer re-renders the full post pipeline 60 times a
  second behind its opaque backdrop; one frame is drawn, and again after a resize.
- **World map** — no longer builds an unused particle system (six pools, seven canvases) on
  every visit, and reuses its cached land geometry instead of cloning 6.7 MB each time.
- **AI** — Arithmetician plans score each attribute/divisor/spell combination once, not once
  per candidate tile: about 4× faster for a unit with every Arithmeticks skill (≈100–200 ms →
  ≈40 ms per turn on a loaded desktop CPU).
- Gamepad polling drops to 4 checks a second until a controller appears; damage numbers
  animate with transforms only; WebGL probe contexts are released after detection.

## Compatibility

- `max-height` rules that used bare `dvh` now use the `--vh` fallback variable.
- Minimum browsers implied by the code: Safari/iOS 15.4, Chrome/Edge 93, Firefox 98
  (`<dialog>`, `Object.hasOwn`, `Array.prototype.at`). Safari 15.4–16.3 cannot parse the node
  renderer's class static blocks and uses the WebGL 1 fallback (see COMPATIBILITY.md).

## Repository operations

- `.github/workflows/ci.yml`: unit tests, type check, content/audio validation, build and the
  campaign simulation on every push to `main` and every pull request, then a Chromium boot smoke test.
- `npm run sim` runs the simulation and now exits non-zero on a stall or exception.
- `tools/validate.ts` rejects duplicate content ids, unknown reward items, forced characters,
  event-watched units, story `moveTo`/`join` targets and errands posted where there is no tavern.
- `.nvmrc` pins Node 22 (the `engines` version); `.gitattributes` keeps text files LF.
- `vite.config.ts` is typed for Vitest instead of `as any`.

## Verification

- `npm run build` (type check, content/audio validation, bundle) and 99 unit tests on
  Node 24; the new engine, state, audio, input and texture tests fail on the previous code.
- `npm run sim`: 72 battles, 0 stalls, 0 exceptions (30 bot victories, 42 defeats; previously
  31/41 — enemy AI no longer wastes turns on reflected, impossible or self-cancelling actions).
- Browser suite, `E2E_QUALITY=low`: host Chromium 42/42; Docker Firefox and WebKit desktop
  84/84; Docker Android, iPhone, small-phone, landscape-phone and tablet profiles 185 passed with
  25 expected skips; WebGL 1 and WebGL 2 probes pass in all three engines.
- The startup test's loader screenshot is now evidence only: host headless Chromium could not
  capture it during full parallel runs on `main` as well, while its assertions still pass.
- Water shading was compared in before/after screenshots of the training-ground pond and the
  title's sea (software WebGL 2).

## Known, not changed

- Transient spell meshes and status badges are disposed after each use, so their GPU
  pipelines are rebuilt the next time (a few ms per effect). Pooling them is the next
  performance step, together with merging each unit's ~25 meshes into one skinned mesh.
- Portraits encode PNGs synchronously (`toDataURL`) and rebuild their pipelines per unit.
- Point stars render at 1 px on the node renderer (WebGPU/WebGL 2 ignore point size).
- Automatic quality stepping changes only pixel ratio until the next map.
- M / Start still skip a cutscene; keyboard hints assume QWERTY; menus are not yet exposed
  to screen readers.
- The repository is public and ships third-party Final Fantasy Tactics audio placeholders
  marked for internal testing only.

# Pass 4 — 52in1 (November 2026)

The work list is `docs/PLAN-52IN1.md`. Each entry below says what changed and how it is checked.

## Vercel retired

`vercel.json`, `.vercelignore` and the versioned audio cache rule are gone; the Vercel project no
longer existed. 52in1 is the game's public home, and `npm run package` builds what it imports.
`git grep -i vercel` now finds only this dated history, the dated plan (`docs/PLAN-52IN1.md`), and
52in1's own tools in `tools/hub/`, kept unmodified (a `.vercel` folder in the checker's list of secret
folders, and the harness's `serverCell`).

## Original music and sound

| Change | Checked by |
| --- | --- |
| All 61 third-party placeholder files (Final Fantasy Tactics music and The Ivalice Chronicles effects), their manifest, catalogue and checks are removed. The build shrinks from 65 MB to under 5 MB. | `e2e/audio.spec.ts` asserts no audio file is requested. |
| A synthesizer replaces file playback: oscillator voices for sustained instruments, procedurally rendered samples for plucked, struck and percussion ones, a look-ahead sequencer, rooms (convolution reverb), a limiter. The engine's API is unchanged. | `tests/audio.test.ts`: scheduling, crossfades, once-songs, 52in1 volumes, ducking, voice limits, low quality. |
| An original score: 24 cues on five leitmotifs, written in a small notation. Loops are seamless intro-plus-body forms instead of fade tails. | Each note's timing, range and velocity; every cue the code names; slicing time never drops or doubles a note; the body repeats exactly. |
| 58 original sound effects, each its own design (the placeholders shared one sound across up to five cues). No voices: the dialogue blip is gone and creature calls are non-vocal. | Every effect renders finite, normalized and deterministic; plucked strings are in tune within 5 cents. |
| Inside 52in1 the music and effects volumes multiply by `AIHubSettings.music` and `.effects`, and follow its `change` event; the engine never applies a master volume of its own over 52in1's, and resumes only on a gesture or a returning page. | `tests/audio.test.ts`. |
| Phones and the lowest graphics preset use lighter synthesis (one voice per note, no vibrato, no reverb). Fast notes never get unison or vibrato, and fixed filters are shared per part. | `npm run audio:verify`: a 45 s battle cue renders in ~3 s (high) and ~1 s (low) in headless Chromium. |
| Scene scripts' sound words (`sword`, `scream`, `thunder`…) map to effects in one table the validator also uses; the validator rejects unknown music and effects. | `npm run validate`. |
| The credits roll names the original score instead of the placeholders. | — |

`npm run audio:verify` renders every cue through the real engine and checks clipping, loudness,
DC offset, loop seams and render cost; the audition page measures any single cue.

## Languages (AI Hub Languages v1)

| Change | Checked by |
| --- | --- |
| `t()` with blanks, plurals and `{key:action}` tags; the three test languages; right-to-left isolates; a typewriter that reveals whole letters (whole words in Arabic script); language-aware numbers, dates, lists and sorting. | `tests/i18n.test.ts` |
| Every UI line lives in a catalog under `src/i18n/ui/` (with notes and length limits): the battle HUD, camera, title, world map, results, reference, Options, Chronicle, Menu, Game Mode, How to Play, the field manual, towns, formation, Controller, sessions and versus. | `tests/i18n.test.ts`: every id used exists, no id has two texts. |
| The battle engine's own words (pop-ups, guard words, HP-change reasons, why an action is unusable, preview effects) go through `t()`. Code compares a stable `guardKind` instead of the shown word. | `tests/engine-lines.test.ts`: the same blows land the same in English and in a stubbed translation. `npm run sim` is unchanged (30 wins, 42 losses). |
| Content (jobs, abilities, items, characters, maps, battles, scenes, story, the Chronicle, status names and descriptions) is swapped in place at start-up from the lines block; zodiac signs come from one helper. | `tests/i18n.test.ts`, `tests/engine-lines.test.ts` |
| The build writes all 8,000-odd lines into the page's `game-lines` block. A Language menu on the title appears once there are two languages and the address chose none. | `npm run build` fails on an id with two texts. |
| Menus in right-to-left languages mirror the glove and the values. | `e2e/languages.spec.ts` |
| Sweeps in the three test languages over the title, a new game, Options and Controller, a cutscene, a battle turn with the Game Menu, and the Chronicle: in en-XA no text outside the lines' brackets (names and key labels aside), in zh-XC no row, panel or page overflowing, in ar-XB menus and dialogue right to left. | `e2e/languages.spec.ts` |
| The formation's rename used `prompt()`; it is an in-game field now, which takes IME, touch and gamepad. | — |

## Controllers and the DualSense

| Change | Checked by |
| --- | --- |
| The PS button (16) and Create + Options together belong to 52in1: the game leaves them alone. Options alone opens the Menu; Create alone shows the turn order when let go; a touchpad press shows it too. | `tests/dualsense.test.ts` |
| Button prompts follow the controller in hand (✕ ○ □ △ for PlayStation) or one chosen kind. | `tests/dualsense.test.ts` |
| Haptic patterns for hits, heavy blows, critical hits, knockouts, spells, level-ups and landings, scaled by a Vibration setting. | — |
| A DualSense's light bar (side colour, reddening and pulsing as the unit weakens; moods for the world map, towns, victory and defeat), adaptive zoom triggers, gyro camera and touchpad gestures: through `window.AIHubSettings.dualsense` inside 52in1, or over WebHID on a page of its own. The 52in1 package compiles WebHID out. | `tests/dualsense.test.ts` (report bytes from 52in1's own vectors; the facade only uses what the player allows). |
| **Options → Controller** holds all of it. Inside 52in1 there is no Game Mode prompt or option: 52in1 owns the window. | — |
| The facade follows 52in1's `change` event: Options hears it, and the light bar is sent again after the player changes a setting. | `tests/dualsense.test.ts` |
| Every screen on a controller alone, with a simulated DualSense and an Xbox pad: title, Options, Controller, How to Play, the Language menu, deployment, a battle turn (menus, tile picking, facing, the Game Menu, turn order), results, game over, formation, equipment and renaming, shop, tavern, world map and its menu, the Chronicle, a cutscene with a choice, and the versus hand-over. | `e2e/controller.spec.ts` |

## 52in1 catalogue, sessions and versus

| Change | Checked by |
| --- | --- |
| The `hub:*` head tags, woff2-only fonts, and `npm run package` (≤100 files, ≤95 MiB, no source maps, no WebHID). `npm run hub:check` builds a draft package and runs 52in1's checker: every check passes but the credit (`hub:model`, written only into the packaged page) and the covers, which come at hand-off. | CI |
| `tools/covers.mjs`: the three 640×480 cover frames (title, a battle's move range, a story scene). | Looked at by eye. |
| The session client 1.4.0 is the page's first script, unmodified. In a session the game opens straight into the dealt round, readies with no key press, counts down on the hub's clock, reports, and freezes on `end`; no Return to Title; `AIHub.fail()` when no renderer starts. | `tests/hub.test.ts`; `npm run hub:harness` (parallel and moments at 1 and 2 players, host leaving, outside a session). |
| Trials: five fixed battles for parallel rounds. | `npm run sim:trials`: the company wins 70–100% AI against AI, in a median 21–42 turns. |
| Moments: five one-turn puzzles. | `tests/moments.test.ts`: each has 1–2 plays (of 37–438) that clear it on every seed, and none clears by standing still. |
| Hot-seat versus on the title, with a hand-over screen between players. | `e2e/versus.spec.ts` |
| The hand-off package (with its credit) passes all 128 checks against the wall with no warning; it is recognised as build 2 of `github-fft-2`. The draft CI builds is missing only the credit (`hub:model`, `hub:effort`, `hub:harness`), which `npm run hub:check` allows. | `npm run package`, `npm run hub:check` |
| Console output: on the title, in a battle and in a scene the game itself logs no warning or error; the only lines are the browser's (a software GL driver's notes and, in headless Chrome, no WebGPU adapter). Every e2e spec fails on a console error, a page error or a request to another site. | `e2e/helpers.ts` (`watchErrors`) |
| Start-up: in a session the game says hello at once and is ready about 4.4 s later at low quality in software rendering (a moment's fresh load: about 4 s), well inside the hub's 20 s; the hub's harness shows it. Outside a session the title is up in about 3 s on the same software renderer (`e2e/boot.spec.ts`). Nothing needed lazy-loading. | `npm run hub:harness` |

## Hand-off

| Change | Checked by |
| --- | --- |
| The import into 52in1 rehearsed on a copy of its working tree (2026-11-18), with the real clone left untouched: the old build out, the catalogue check (128 checks, no warning), `ingest` of the unzipped package (the zip itself would land as `games/package/`), the old date, the `overrides.json` entry removed (it overrode the new description, controls and tags), the package's covers over the old strip, then `check-pages`, `hub-check --draws-only`, `fill.mjs --play` (fills wide, ultra-wide and square) and 52in1's 726 tests. The import's session gate played 11 rounds and passed them all: parallel 1 and 2 players and a host leaving, moments 1 and 2 players and a host leaving, shared-world versus with 2 players, a host leaving and a server copy, the game alone, and the static checks. Translation is the owner's step. Before the merge, the whole Chromium suite passed in one run on the final tree (75 of 75, two workers). CI's Chromium job passed on its one re-run: on the first, three scene-heavy tests timed out on a slow runner, and the same tests took the same time on `main` and on the branch locally. | the plan's import steps (`docs/PLAN-52IN1.md`, Phase 9) |
| CI's Firefox and WebKit job runs in Playwright's own image (`mcr.microsoft.com/playwright:v1.63.0-noble`), which carries the browsers, their system libraries and Xvfb. Installing them with `--with-deps` went through the runner's Ubuntu mirror, which crawled (a few kB/s through WebKit's GStreamer packages) until the job hit its 30 minutes, twice on 18 and 19 November. The tag follows the installed `@playwright/test`. | CI on this change |

## Online versus (Phase 8)

| Change | Checked by |
| --- | --- |
| `shared-world versus 2`: two players command the blue and red companies of one battle, each on their own device, in lockstep (`src/game/online.ts`). Each copy, the host's and a server's included, builds the same battle from the hub's seed; on each turn only the owning copy acts, recording its move, action and facing at the engine's three doors, and the others play it back as the battle controller plays an AI's turn. Each side follows its player's colour in 52in1. Each turn carries a hash of the field it began on, and the host's turns that field too: a copy compares before it plays the turn back (both copies at the same point, before anything moves) and takes the host's field if it drifted. The relay drops what a tab misses while its connection is down, so each copy's beat (once a second) names a turn it is still waiting for, and the copy that played it sends it again from a short log; a turn that arrives twice is played once. The host finishes with the standings when the battle ends, a player leaves or time is up; a server copy runs the battle with no player of its own. | `tests/online.test.ts` (two copies stay identical to the end; a drifted copy mends from the host's field and keeps in step; standings when a player leaves); `npm run hub:harness` (2 players, host leaving, server copy); a long round on the harness's poor network (150 ms, jitter, 5 % loss) with both sides on auto-battle: 21 turns between two copies, and 28 among three with a server copy, the fields equal at the start of every turn, nothing mended. |
| Online versus, found in review before it shipped: the first version compared the field hashes at different points (the sender's after its turn, the receiver's after the clock had moved on to the next), so the host would have sent its field after nearly every guest turn, and a guest that had already moved would have lost the move; and a player leaving handed the win to the player who left. Both fixed before release, with the tests above. | `tests/online.test.ts` |

## Fixes and small improvements

| Change | Checked by |
| --- | --- |
| The title screen's small print still said "internal test build · placeholder FFT audio" after every cue had become original; found while checking the 52in1 import's translations, where all nine languages repeated it. It now reads "original music and sound". | `tests/i18n.test.ts` (no line calls the audio a placeholder or the game a test build) |
| Gentle mode reaches the battle through `setupBattle({ gentle })` instead of a write past the battle's read-only field (and an unused `(state as any).__gentle` read). | `tests/gentle.test.ts` |
| `game.ts`: the dead `r === heroU ? false : false`, the `void THREE; void rinfo; …` line and its unused imports are gone; `runBattle`'s comment no longer promises `'retreat'`. | `npx tsc` |
| The action preview could overlap the target's unit card when the card ran taller than the fixed offset (seen at 960×720). It now moves up above the card. | Cover frame at 960×720. |
| Screen readers: menus are list boxes with `aria-selected` rows, and a polite live region speaks the row in focus and each line of dialogue and narration. | `e2e/a11y.spec.ts` |
| Spell impacts rumble by element (fire swells, ice snaps, lightning crackles, earth rumbles low…), on any pad that rumbles. | `tests/dualsense.test.ts` |
| Choosing *Connect a DualSense…* with a controller's button no longer tries to open the browser's device list (browsers allow it only for a click, tap or key): a note says to choose it by hand. | — |
| Letter-key hints (M, Q, E, R, F) show the keyboard's own layout where the browser gives it (`navigator.keyboard.getLayoutMap`). | — |
| Items can carry `noInvite`: a wearer refuses Invite and Tame from either side (`BattleUnit.recruitable`), so the AI skips them and the preview shows "Refused". The Nightshade Armlet (sold from tier 6) and the Barrette carry it, their descriptions say so, and the shop's item panel lists it under *Immune to* (docs/TODO.md). | `tests/recruit-defect-deploy.test.ts` › invite-proof gear |
| New battle-script command `['defect', id, team]` (`Battle.scriptDefect`): moves a unit to another side for good, lifts Charm and emits `teamChange`; a foe who joins fights as an AI guest. It works in the game's battle hooks, the cutscene runner and the simulators (docs/TODO.md). | `tests/recruit-defect-deploy.test.ts` › the defect script command |
| `BattleDef.heroAt` fixes the hero's starting cell: `deployCells()` puts it first, the deploy screen keeps the hero on it and others off it, and the simulators follow it. The validator (`tools/battle-checks.ts`) rejects a hero cell that isn't a standable deploy cell, and a `defect` naming an unknown unit or team (docs/TODO.md). | `tests/recruit-defect-deploy.test.ts` › a fixed hero cell |
| Preview stat changes read "PA +2" (not "pa +2"), weapon requirements "Needs Sword or Knight Sword" (not "Needs sword/knightSword"). | `tests/engine-lines.test.ts` |

## Correctness review (Phase 7, item 8)

`npm run sim:fuzz` (`tools/fuzzbattles.ts`) plays every story and side battle AI against AI over two
seeds, and again with half the turns taking a random usable action (`CHAOS=1`), checking the engine's
invariants after every move, action and turn: HP and MP in range, KO units at 0 HP with no stray
statuses, Critical following HP, charges and performances paired, one unit per tile on standable
ground, teams changed only by Charm, pickups only of crystals and chests. It found four faults, now
fixed, and CI runs it both ways.

| Change | Checked by |
| --- | --- |
| Silence cancelled a song's or dance's charge but left the performer "Performing": it never sang again and, as the AI saw nothing to do, stood idle for the rest of the battle. Songs and dances are not spells: Silence now leaves a performance going (Stop, Sleep and the rest still end it). In the campaign sim one battle changes (`b_barrowvale`, where a silenced enemy performer used to stand idle; now 29 wins, 43 losses). | `tests/engine-regressions.test.ts` › performances and Silence |
| A level-up mid-battle raised max HP without re-checking Critical, so the status (the kneel, Critical-only reactions, the AI's healing order) could stay on a unit no longer in danger. | `tests/engine-regressions.test.ts` › level-ups mid-battle |
| A unit knocked out by a counter during its own action still levelled up from it, and the level-up's HP growth left it KO'd with HP. It now stays at 0 HP until revived. | `tests/engine-regressions.test.ts` › retreats and levels while down |
| A unit that retreated by script mid-charge kept its Charging status with no charge behind it. | `tests/engine-regressions.test.ts` › retreats and levels while down |

Reviewed and left as they are: a performer's next repeat is held as a charge without the Charging
status by design (Performing already makes it unable to dodge). Saves are validated field by field
and migrated on load (`tests/state-regressions.test.ts`); input and the screens are covered by the
controller, language and menu e2e above.

## Late-game winnability

`VETERAN=1 npm run sim` plays every story and side battle with a careful player's party (8 levels
up, a shop tier up) over three seeds: 86 wins and 130 losses of 216, with no stalls or errors,
against 30 of 72 for the default party. Foes' levels are relative to the party's, so levels alone
change little; the 29 battles the veterans never win are mostly Chapter IV bosses and the Midnight
Deep, where the bot party (no healing priorities, the hero in the front line) is worn down. The
quickest loss, `b_deep10` (9 turns), is the optional last floor of the Deep: Ophion at +8 levels
with four times the HP, two Tiamats and a Dark Behemoth, by design. The spot checks found no
scripting fault or impossible objective, so nothing was rebalanced (Pass 4 tunes only clear
outliers). A better bot for the player's side would make this a sharper tool.

## Known, not changed (Pass 4)

- Terrain-changing script commands, decor offsets, held props and riding animations (docs/TODO.md's
  optional list) stay open: no content needs them.
- The third-party audio placeholders noted above are gone (Pass 4, *Original music and sound*).
- Spell meshes and status badges are still rebuilt per use; portraits still encode synchronously.
  Neither shows in a session round (a few ms per effect), so they wait for a performance pass.
- Point stars stay 1 px on the node renderer, and automatic quality stepping still changes only the
  pixel ratio until the next map.
- M / Options still skip a cutscene: the Menu button doubles as Skip while a scene plays, as the Skip
  button in the corner shows.
- The game reads keys by their place (`KeyboardEvent.code`), so the keys sit in the same places on
  every layout. Hints for the letter keys now use the keyboard's own names where the browser gives
  its layout (Chrome and Edge: Q shows as A on AZERTY); elsewhere, and for the movement keys in
  the manual's prose (WASD, Z, X), they keep QWERTY's names.

# Pass 5 — Art styles (November 2026)

The plan and its decision log: `docs/PLAN-ART-STYLES.md`. Options → Art Style draws the 3D view in
a style per layer (Environment; Characters & objects) or one for both, each layer with a Strength,
plus shade bands, outlines, light sources and lamps.

## How it works

- Every scene builder tags its root with a style layer (`src/gfx/styles/layers.ts`); a per-object
  uniform carries the tag into a tagged scene pass (`scenePass.ts`) that writes the colour without
  overlays, the overlays, additive glows and a data buffer (albedo luminance, layer and object id),
  all blending as the drawing material does. Interface marks and effects are overlays, laid over
  the styled frame.
- A pure resolver (`resolve.ts`, `presets.ts`) turns the settings into a plan; `graph.ts` adds its
  steps to the post graph: banded light (`nodes/band.ts`), colour, outlines (`nodes/edges.ts`).
  A plan with the same steps changes uniforms only; another rebuilds the pipeline (`restylePost`).
- With no style the frame is today's: no extra outputs or nodes (`stage.post.styleKey === 'off'`).
- `src/gfx/lights.ts`: Light sources 1–3 dim or add a rim and a camera-side front fill, never
  removing a light (that would rebuild every shader).

## Performance

`node tools/style-bench.mjs`: `b_galwyn`'s deployment with the camera orbiting, each configuration's
median over rotated rounds (`--repeat`), 19 November 2026. The GPU is an RTX 3060 Ti reached from
headless Chromium through WSL (`--gpu`: ANGLE over GL on Mesa's D3D12 driver, vsync off); software
is Chromium's SwiftShader, the stand-in for a weak GPU.

| ms a frame | None | Bold Cel | Bright Toon | Pixel Art | Ink Wash | Flat Paint |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| GPU, High, 3840×2160 (3 rounds) | 16.8 | 14.5 | 15.9 | 15.7 | 13.9 | 14.3 |
| Software, Medium, 1280×720 (2 rounds) | 136 | 268 (+97%) | 206 (+51%) | 197 (+45%) | 317 (+132%) | 338 (+148%) |
| Software, Low, 1280×720 (2 rounds) | 84 | 164 (+96%) | 155 (+86%) | 134 (+60%) | 255 (+205%) | 262 (+214%) |

On the GPU every style is within the frame's noise even at 4K: the frame is bound by the CPU, and the
style's passes cost less than the drift between rounds (single passes at 1080p, High, Medium and Low,
ranged from −18% to +39% around None, both ways). In software, where every sample of every full-screen
pass costs CPU time, the tagged pass and banding alone cost about half again (Bright Toon), outlines
about as much again, and Ink Wash's hatching and Flat Paint's brush the most. What keeps a slow device
playable: styles are off unless chosen; with Auto quality, slow frames first make the style lighter
(one ring of outline samples, a smaller brush), then lower the preset; Flat Paint's brush runs at half
resolution on Medium and Low; outlines take one sample ring on Low. Real phones are under *Needs a
person* in the plan.

## Readability review

Every style was shot with `tools/style-shots.mjs` (both layers, the Environment only, Characters &
objects only, and mixed with the styles before it) on the town by day, a night map, an interior, a
storm, the void, the world map and a cutscene, plus a six-frame orbit for the styles that could crawl
or swim (Pixel Art, Ink Wash, Flat Paint), and each image was looked at against the plan's gates. Units
stand out in every style and mix; tile highlights, the cursor, team rings and charge markers stay clear
(they are overlays, never styled; Pixel Art on the Environment only puts them on its cells); hatching
and the brush stay on the surfaces as the camera turns. Fixed on the way: Pixel Art's first cells (too
big) and dither (a checkered sky, speckled darks); Ink Wash's hatching (no normal from depth, an
undefined falling `smoothstep`, too few tones hatched); Flat Paint's half-resolution brush (twice the
radius). At night Bold Cel's and Ink Wash's dark lines sink into the dark ground, and units read by
their rings, as without a style.

A final review shot every style's matrix again from the final build, on the GPU, and read it as
contact sheets (`tools/out/styles/final-sheets/`, one per style and layer mode, plus the mixes). It
fixed two more things: Pixel Art's palette now quantizes in YCoCg (per-channel steps turned dark
browns olive), and overlays count three times their alpha in the mask the display steps spare (Ink
Wash's wash had paled the move highlights' centres). The Art Style page was swept with `viewport-matrix` on 14 Chromium devices and a WebKit iPhone SE in
each test language. In ar-XB it found that every right-to-left menu let its list reach 24px past the
panel's right edge (`.menu`'s padding wasn't mirrored with the list's: a sideways scroll wherever a
panel spans a narrow phone), and that the shared page title ran under the Menu button; both are fixed
for every page, and the Art Style page's shade now sits behind its panel in every direction.

## Fixes and small improvements

- On WebGL 1 the Art Style page said why the styles were unavailable only in the descriptions of
  disabled rows, which focus skips: a greyed line at the top says it now (e2e check).
- CI: the Art Style spec runs in its own browser-smoke step with one worker, and its battle-loading
  tests have twice the time budget. Sharing a step with the boot and language sweeps, it pushed one
  test past three minutes on the runner's software rendering, and two battles loading at once
  coincided with the boot spec's new-game test crashing its browser session (a flake seen once
  before the spec joined CI).
- `tools/ship.sh` asks GitHub which merge methods the repository allows: it now allows only
  squash merges, which `gh pr merge --merge` refused.
- Strength is stored in tenths, so its default is 80%.

## Known, not changed (Pass 5)

- Headless screenshots can't capture a WebGPU canvas on this host; WebGPU is checked by reading the
  data buffer back and by frame times. Local Firefox and WebKit runs open windows on this WSLg
  desktop even under `xvfb-run`, so they run in CI (the owner asked for headless runs only).
- At night Bold Cel's black outlines barely show on the dark ground; units stand out by their team
  rings, as they do without a style.


# Narration and chapter cards on black (November 2026)

Audit pass 2 (25 September) gave the overlays in `#ui` a fixed stacking order with the screen fade on
top (z-index 50), above narration and chapter cards (35). A narration or card shown after a script
fades to black, which is how the story writes them, was then drawn under the black: the player saw a
black screen, and each narration waited for a press with nothing on it. Walking every script as the
cutscene runner does found 33 narrations and 13 cards shown on black (the opening scene's narration,
the Prologue's and Chapter I's cards, the Midnight Deep's ten landing cards, "The End"), 40 more when
the scene before ends on black (127 of 181 do), and the credits and "Fin" card after the last scene.

- The fade now sits under narration, chapter cards, choices and toasts, and still covers the scene
  and its dialogue (`src/ui/style.css`). No scene plays a line of dialogue or an emote on black,
  where the fade still covers them. `tests/stacking.test.ts` keeps that order in the unit suite.
- The credits, now shown, ran past the top and bottom of screens under 1080 pixels tall. They are
  sized to fit a laptop's screen; on a phone they start at the top and scroll (drag, or up and down).
- `expectOnTop` (`e2e/helpers.ts`) checks that nothing is drawn over an element, counting layers that
  ignore the pointer, as the fade does: `toBeVisible` had passed for a card under the fade. The
  chapter-card test uses it, and a new test checks Chapter I's card and narration over the black.

# CI's software GL (November 2026)

CI's browser-smoke job failed now and then on the same three tests (run 48 on `main`, runs 51 and 53): the
boot spec's new-game test ran out of its three minutes at the Game Mode prompt's "Play in Browser" click,
and the battle-turn test in en-XA and zh-XC never reached the first turn's menu. The same tree passed on
other runs. Green runs were slow too: the new-game test took 2.3 and 2.9 of its 3 minutes.

- **What run 53's traces show.** Nothing hung; every step was slow. In the new-game test a click took
  21 s, `fill('')` 15 s, typing seven letters 27 s and a bare `evaluate` 8 s, so the "Play in Browser"
  click began at 174.5 s of the 180. The page drew a frame about every 2 s. In the battle test every
  Skip click (given 5 s) ran out while finding the button or waiting for it to hold still, so the
  opening scene's first line stayed up until the 180 s wait ended. The "session closed" error of runs 48
  and 51 came after "Test timeout of 180000ms exceeded": the teardown closed the page under a pending
  call. It was not a crash, as Pass 5 read it.
- **Why.** The job runs Chromium headed under Xvfb with `LIBGL_ALWAYS_SOFTWARE=1`, meaning Mesa's
  llvmpipe, but Chromium's GPU blocklist refuses a software GL driver. WebGL fell back to SwiftShader and
  compositing to software (`chrome://gpu`: "Compositing: Software only", GL "ANGLE (… SwiftShader …)"); the
  traces' "GPU stall due to ReadPixels" notes come from that path and are absent on llvmpipe. Software
  compositing copies every WebGL frame to the CPU: a Chromium trace of the title shows
  `GLES2::ReadPixels` → `CommandBufferHelper::Finish` in each commit, holding the page's main thread
  while the GPU process draws the frame (3.9 s of 4.5, eight frames). The game draws every frame, so the
  main thread was almost never free, and each step of an action (an `evaluate`, the two frames of a
  stability check, each input event) waited up to a frame. One such browser's GPU process used 3.5 of
  the 4 CPUs; two workers split them between two.
- **Measured** in a 4-CPU container with the same Chromium build, headed under Xvfb (the title, the
  naming screen and the Game Mode prompt; for two browsers, a battle's deployment in the second):

  | Chromium draws with | browsers | frames a second | an `evaluate` | a click |
  | --- | ---: | ---: | ---: | ---: |
  | SwiftShader (before) | 1 | 2.1 | 470 ms | 5.3 s |
  | SwiftShader (before) | 2 | 1.1 / 1.7 | 900 / 550 ms | 9.5 s |
  | llvmpipe (after) | 1 | 7.2 | 1–5 ms | 0.2 s |
  | llvmpipe (after) | 2 | 4.8 / 6.5 | 1–20 ms | 0.6 s |

- **Fix.** `playwright.config.ts` launches Chromium with `--ignore-gpu-blocklist` when
  `LIBGL_ALWAYS_SOFTWARE` is set (CI's browser-smoke steps, `tools/browser-test.sh`): it draws with
  llvmpipe and composites in its GPU process, with no copy back to the page. Headless Chromium keeps
  SwiftShader either way. The boot spec checks that a headed Chromium given the flag doesn't draw with
  SwiftShader, so a runner without Mesa fails there by name instead of slowly everywhere (tried by
  hiding Mesa's drivers). No timeout, retry or worker count changed: two workers fit with the page free.
- **A wait the slowness hid.** The language sweep waited for the Options rows to go before pressing
  Escape on the Controller page, but they go at once on the click, and the page opens only after its
  code loads. With every step taking seconds the Escape always came later; with the page answering in
  milliseconds it came 20 ms after the click, reached no menu, and the sweep then waited for Options in
  vain (en-XA and zh-XC, twice each, on the first run with the fix). It now waits for the Controller
  page's own rows.
- **Results here** (CI's command for the step: two workers, a retry, traces): before, en-XA's battle turn
  failed twice as on the runner (3.6 and 3.5 minutes, every Skip click timing out), zh-XC's passed in
  1.6 minutes and the new-game test took 2.0; the run was stopped there. After, the step's 17 tests
  passed in 1.3 minutes with no retry; three passes over it with retries off, 51 of 51 in 4.0 minutes
  (the new-game test 13–14 s, the battle turns 11–25 s); the Art Style step 8 of 8 in 51 s (4.7–5.8
  minutes on the runner before). It stays a step of its own with one worker.
- **On the runner** (runs 55 and 56, the pull request's and one started by hand): every test passed at
  its first attempt. The step took 2.1 and 1.6 minutes (10.3 to 22.4 before), the new-game test 24 and
  19 s, the battle turns 14 to 32 s, and the Art Style step 58 and 48 s. The boot spec's check passed,
  so Chromium drew with llvmpipe there.

# Scripted fades that cut (November 2026)

Timing Chapter II's transitions frame by frame found that no scripted fade animated. `fade()` appended
the fade layer to `#ui` again on every call, to keep it on top by page order, and a moved element
loses the transition under way: every fade out cut to black and then held a still black screen for
its length (1 to 3 seconds at most scenes' ends), and every fade in jumped clear (behind the loader
for a scene's first one). The layer's z-index keeps its place, so it is put in the page once now
(`src/ui/widgets.ts`): Chapter II's 1.5-second fade outs darken over their 1.5 seconds, and the next
scene follows the black in about 0.3 seconds. An e2e test samples the layer through the first
scene's fade in, which must pass through the values between (it went from 1 to 0 at once).

- The game drew the 3D view every frame under a fade's black too, so on a slow device whatever shows
  over the black waited on frames nobody saw: entering a scene from black, its opening narration
  showed 1.9 seconds after the loader lifted in software rendering (frames of 400 to 530 ms). Nothing
  is drawn while the fade covers the screen now, as nothing was drawn under the loader, and the same
  narration shows in 0.13 seconds; drawing resumes with a fade in's first frame (`fadeCovers()`).
- `s4_zeltmoor_post` walked Adria six tiles up a stair while the screen was black (1.6 seconds of
  black): she is placed there instead. Walking every script as the runner does, no other scene
  spends more than a second on black with nothing on it, except two pauses written as pauses
  (`c4b_altessa_post` and `c4b_epilogue_crown`, 1.5 seconds each).

Then every chapter was played in Chromium with software rendering, from the Prologue through the
epilogue, the credits and back to the title (story steps 0 to 84), and the 28 side steps with the
Midnight Deep: each line read, each battle won at once (`?quickwin=1`), with a monitor that records,
frame by frame, every moment the screen is the fade's black with nothing on it. No text was hidden
and no page error came up. Timed alone (the full runs shared one machine, which stretched them),
the end of Chapter II into Chapter III takes 0.22 to 0.28 seconds of black between narration pages
and 0.5 to 0.66 seconds from a fade out to the next narration, card or loader, where the first fix
alone left 1 to 3.3 seconds.

The whole Chromium suite passed but one test: the controller test of the world map's Menu and the
Chronicle failed 4 times in 8 runs, as often on `main` as on this work. It pressed the pad as soon as
the map's status was in the page, which is before the loader lifts, and the loader takes every
press; it now waits for the loader to go, as `waitForUiText` does (6 runs in 6 since).

# Black between fades (November 2026)

With the fades animating, a full run still found stretches of black with nothing on it of 1 to 2.4
seconds, from three things. They are gone:

- CSS's default `ease` reaches near-black early and lingers there for the last quarter of a fade
  out: about 0.4 seconds of an almost black screen on every 1.5-second fade out, before the next
  thing could show. Fade outs ease in now (the scene shows until the black) and fade ins ease out
  (it shows from the first moment); chapter cards and narration fade out the same way, so no faint
  tail of them stays on the black (`src/ui/widgets.ts`).
- Pauses written on an empty screen: the 1.2 seconds after the Chapter II and IV cards are gone
  (the card's own fade is the breath), and the white-out after Altessa and the dark after the
  epilogue's stab hold 0.6 seconds instead of 1.5. No script spends more than a second on a black
  screen with nothing on it.
- Every chapter, the epilogue, the credits and the 28 side steps were played again, four runs at
  once in a 480 × 270 window (the software renderer's frames stay short): no page error, and the
  longest stretch of black with nothing on it was 0.52 seconds in the Prologue and Chapter I,
  0.88 in Chapter II, 0.84 in Chapter III, 0.61 and 0.43 in Chapter IV, under 0.6 in every side
  step and 1.02 in the epilogue (its stab). Each of the longest, timed alone: Chapter II's Dorian
  scene 0.19 seconds, the end of `zirkel_after` 0.24, `c3_vessel` into the roof 0.15, and the
  epilogue's stab 0.72 (its 0.6-second pause and the edges of its fades).

# No pause on a blank screen (November 2026)

- The white-out after Altessa and the dark after the epilogue's stab held an empty screen for 0.6
  seconds; they hold none now (the stab's sound and the 2.5-second reveal carry that beat, the
  white-out's own 1.5-second fade the other). The camera's move while the Zeltmoor stair is black
  is a cut. No script spends any time on a black screen with nothing on it.
- Narration and title cards start their fade in at once, from a committed first style instead of
  after a 30 ms timer that a slow page runs late, and ease out, so they brighten from the first frame.
- Every chapter, the epilogue, the credits and the 28 side steps played again, two runs at a time in
  a 480 × 270 window: no page error, and the longest stretch of black with nothing on it was 0.45
  seconds in the Prologue and Chapter I, 0.46 in Chapter II, 0.46 in Chapter III, 0.34 and 0.28 in
  Chapter IV, under 0.6 in every side step. (0.92 at the end of the epilogue was the test driver
  pressing Enter through "The End"; it no longer presses while a card shows.) Each run's longest,
  timed again alone in a 320 × 180 window, where the software renderer's frames are as short as a
  GPU's: 0.20 seconds (Prologue to `sc_ygress_plea`), 0.17 and 0.18 (Chapter II), 0.14 (Chapter III),
  0.18 (the epilogue, the credits, back to the title) and 0.17 (the Midnight Deep's first landing).
  What is left is the moment between a fade reaching black and the next page or loader showing.
- `tools/covers.mjs` gives a click on Skip 30 seconds: at its high quality in software rendering a
  frame takes most of a second, and the click ran out its 5 seconds on every try, so the battle
  cover never got past the opening lines.
