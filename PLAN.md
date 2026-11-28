# Frogie: Cross the Road — Development Plan

A portrait, mobile-first 2D road-crossing game built with **Phaser + Vite + TypeScript**, using the art in `public/assets/`.

## Decisions so far

| Topic       | Decision                                                                                                     |
| ----------- | ------------------------------------------------------------------------------------------------------------ |
| Structure   | **Fixed levels**: each level is one screen of lanes. Reach the top to clear it, and later levels get harder. |
| Movement    | **Grid hops**: one input makes one tile-sized hop, using the IdleToJump → Jump → JumpToIdle animations.      |
| Tooling     | **Vite + TypeScript**, built with npm and served by Laragon or `vite dev`.                                   |
| Leaderboard | **Local only**, stored in `localStorage`. The Facebook/Google buttons are hidden for now.                    |

## What the assets give us

| Group                                             | Contents                                                                                                                                                                                                        | Notes                                                                                              |
| ------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| `Frogie/Idle`, `IdleToJump`, `Jump`, `JumpToIdle` | Back view (facing up), 20/7/1/13 frames                                                                                                                                                                         | Used for up hops. **There is no front view**, so down hops need a workaround (see open questions). |
| `Frogie/SV_*`                                     | Side view, 20/10/1/10 frames                                                                                                                                                                                    | Used for left/right hops. Flip with `flipX` to get the other direction.                            |
| `Frogie/Moving_Preview`                           | 20 frames of a whole hop                                                                                                                                                                                        | Reference, or a possible single "hop" anim.                                                        |
| `Car/Car01-03`                                    | 20 frames each, facing right                                                                                                                                                                                    | Flip with `flipX` for lanes moving left.                                                           |
| `Other Assets`                                    | `Bg` (plain grass), `Floor` (grass strip), `Street` (2-lane road), `Water`, `Wood01-03` (logs of 3 lengths), `Tree`, `Bush`, `Building01/02`, `Fence`, `Wall`, `accs01-05` (grass decals and a grass/dirt edge) | Enough for safe, road, and river lanes, plus scenery.                                              |
| `Ui`                                              | `LandingScreenBg`, `Logo`, `LogoBg`, `BoxBtn`, `BackBtn`, `LeaderboardBtn`, `MoreGameBtn`, `LeaderboardScreen`, `LeaderboardList` (row), trophies, avatars, social buttons                                      | Covers the landing, leaderboard, and HUD screens.                                                  |

**Missing from the pack:** audio, fonts, a death or splat animation, and a lives icon. We'll use tweens, particles, and a web font for these, and source audio separately.

**Size problem:** all frames are full-size canvases (514×392 for the frog, 438×380 for cars) with a lot of empty space. Loaded as-is, the ~200 PNGs take up about 100 MB+ of GPU memory, which is too much for phones. Milestone 1 fixes this by packing them into trimmed, downscaled atlases.

> `public/assets*` is gitignored, so the original art stays out of git. Decide whether the generated atlases are committed (recommended, because they're small) or rebuilt locally.

---

## Milestone 0: Project scaffold

**Goal:** an empty Phaser game runs in the browser in portrait.

- `npm create vite@latest`, choosing the vanilla-ts template, then `npm i phaser`. Use the latest stable Phaser release; check at setup whether that's v3.9x or v4.
- Folder layout:
  ```
  src/
    main.ts            # Phaser.Game config
    config.ts          # constants: design size, tile size, speeds
    scenes/            # Boot, Preload, Menu, Game, UI(HUD), LevelComplete, GameOver, Leaderboard
    objects/           # Frog, Vehicle, Log, Lane
    levels/            # level data
    systems/           # input, scoring, storage
  ```
- Design resolution is **720×1280**, half the size of the art. Use `Scale.FIT` with `autoCenter` and pick a letterbox colour.
- Add ESLint and Prettier, plus npm scripts `dev`, `build`, and `preview`.
- **Done when:** `npm run dev` shows a green canvas that scales correctly on desktop and in mobile emulation.

## Milestone 1: Asset pipeline and animation check

**Goal:** all art loads efficiently and every animation plays correctly.

- Write a script (`scripts/pack-atlases`) that trims, downscales to 50%, and packs the frames into atlases: `frog`, `cars`, `env`, and `ui`. Free TexturePacker or `free-tex-packer-core` both work. Large one-off images such as backgrounds can stay as single images.
- Add a `Preload` scene with a progress bar that loads the atlases.
- Register animations in one place (`anims.ts`): `frog-idle-up`, `frog-hop-up` (IdleToJump → Jump → JumpToIdle), `frog-idle-side`, `frog-hop-side`, and `car1-3-drive`.
- Add a debug **Anim Viewer** scene that lists every animation and can play or step through it, so we can tune frame rates and anchor points.
- **Done when:** every animation plays smoothly at the right size, and total texture memory is much lower than before.

## Milestone 2: Grid, level rendering, and hop movement

**Goal:** Frogie hops around a static level made of lanes.

- **Calibrate the grid.** The art suggests a tile of about 150 px at full size (75 px at the design size), giving about 9 or 10 columns. Logs and grass strips are about one row tall. `Street.png` holds 2 lanes in about 4 rows of height, so each road lane is likely **1 row** with cars scaled to fit. Confirm this visually and lock it into `config.ts`.
- Define a lane model with types `grass | road | water | goal`. Render lanes from `Floor`, `Street`, `Water`, and `Bg`, and scatter decals (`accs01-04`, `Bush`, `Tree`) on grass lanes.
- Write a `Frog` class with a state machine (`idle → hopping → landing → idle`). Each hop tweens one tile in sync with its animation, and input is buffered so quick taps feel responsive.
- Input: arrow keys and WASD, tap (relative to the frog), and swipe.
- Keep Frogie inside the left, right, and bottom edges. Trees and bushes act as blocking tiles, which is optional and adds variety to levels.
- **Done when:** Frogie hops in all four directions on a drawn level and faces the right way.

## Milestone 3: Roads and cars

**Goal:** a road lane can kill the frog.

- `Vehicle` objects get lane speed and direction, wrap around or recycle off-screen, and keep randomised but fair gaps between them.
- Lane configuration: car type, speed, direction, and spacing or density.
- Collisions use Arcade physics or manual AABB checks, with hitboxes **smaller than the sprite** (the sprites include shadows). Add a debug toggle that draws the hitboxes.
- Death sequence: squash tween, flash, and screen shake, then lose a life and respawn at the start row.
- **Done when:** you can cross a multi-lane road, getting hit costs a life, and losing every life ends the run.

## Milestone 4: Water and logs

**Goal:** a river lane that can only be crossed on logs.

- `Log` objects use `Wood01`, `Wood02`, or `Wood03` (short, long, medium) and move at lane speed.
- Frogie rides a log: their x-position follows the log each frame. Landing on water drowns them, which plays a sink-and-fade tween and splash particles. Being carried off the edge of the screen also kills them.
- After riding a log, hops snap back to the grid columns on solid ground.
- **Done when:** a level with a river is challenging but always possible to cross.

## Milestone 5: Levels and progression

**Goal:** a full run across several handcrafted levels.

- Store levels as typed TS data: a list of lane definitions (type, speed, direction, density, scenery) plus an optional time limit.
- The **goal** is the top row. Mark it with buildings, fence, and wall (for example, "reach the house"). Reaching it plays a celebration and shows the Level Complete screen.
- Plan **8–10 levels** with a difficulty curve: more lanes, faster traffic, more rivers, shorter logs, and mixed directions. Later levels can repeat the set at higher speed.
- Scoring:
  - +10 for each new furthest row reached in a level, so hopping back and forth earns nothing.
  - A level-clear bonus.
  - A time bonus for the seconds left.
- A run is all levels played on one set of lives (3), and its total score goes to the leaderboard.
- **Done when:** you can play from level 1 to the end or to game over, and the score is tracked.

## Milestone 6: UI, scenes, and leaderboard

**Goal:** a complete game loop with menus.

- **Menu:** `LandingScreenBg`, `Logo`/`LogoBg`, a Play button (`BoxBtn` with a label), and `LeaderboardBtn`. `MoreGameBtn` is hidden or links elsewhere.
- **HUD** runs as a scene in parallel with the game: score, level number, lives, and a timer bar. Also a pause button, with pause on window blur.
- **Level Complete** and **Game Over** overlays with score breakdowns and buttons to retry, return to the menu, or open the leaderboard.
- **Leaderboard:** the `LeaderboardScreen` background with up to 10 `LeaderboardList` rows. The top 3 get gold, silver, and bronze trophies, and `Avtr1`/`Avtr2` serve as row avatars. `BackBtn` returns to the menu.
- Name entry for a new high score, saved to `localStorage` behind a small `ScoreStore` interface so an online backend can replace it later.
- Load a web font that matches the logo style, such as a chunky rounded font from Google Fonts.
- **Done when:** the full flow works: menu → play → game over → enter name → leaderboard → menu.

## Milestone 7: Polish, audio, and release

**Goal:** the game feels good and ships.

- Audio, sourced separately: hop, splash, car horn or hit, level clear, button click, and background music. Include a mute toggle that is remembered between sessions.
- Game feel: hop squash-and-stretch, dust particles on landing, a camera punch on death, and button press tweens.
- Mobile: check touch input, handle safe areas, try fullscreen on first tap, and show a "rotate device" overlay in landscape.
- Performance: test on a real mid-range phone and aim for 60 fps with no stutters from garbage collection. Pool vehicles and logs.
- Optional: a PWA manifest so the game can be installed to the home screen.
- Run `npm run build` and serve `dist/` from Laragon, with the Vite `base` path set to match.
- **Done when:** the game plays smoothly on desktop and phone with sound, and the production build is deployed.

---

## Open questions (they can wait until the milestone that needs them)

1. **Down hops (M2):** there's no front-facing frog art. Options are to (a) keep the back view and just move down, (b) rotate the back-view sprite 180°, or (c) use the side view. I'd start with (a). 2. Go with B, rotate the back view sprite 180°, and we'll see how that looks. **Update:** rotating the whole sprite put the shadow above the frog, so the packer now generates dedicated `Down_*` frames: the back view turned 180° with its shadow redrawn underneath.
2. **Time limit (M5):** should levels be timed, or only give a bonus for speed? 3. No time limit.
3. **Level count and length (M5):** does 8–10 single-screen levels sound right, or do you want taller levels where the camera scrolls within each one? 4. That sounds right for now.
4. **Audio (M7):** do you have sound assets, or should we use free CC0 sources (for example Kenney or freesound)?
5. Some will be added in later.
6. **Atlases in git (M1):** OK to commit the generated atlases even though the raw assets are gitignored? 6. Yes, just don't commit the raw asset files.
