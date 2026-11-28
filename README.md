# Frogie: Cross the Road

A portrait, mobile-first 2D road-crossing game built with [Phaser 4](https://phaser.io/), [Vite](https://vite.dev/) and TypeScript.

Guide Frogie, one hop at a time, across busy roads and log-filled rivers to reach the top of each level. Later levels add more lanes, faster traffic, and trickier rivers.

> **Status:** early development. The project scaffold is in place, and gameplay is being built milestone by milestone. See [PLAN.md](PLAN.md) for the full roadmap.

## Planned features

- Fixed, single-screen levels, 8–10 of them, with a rising difficulty curve
- Grid-based hopping with keyboard (arrows/WASD), tap and swipe controls
- Roads with cars, and rivers crossed by riding logs
- Three lives per run, with scoring for forward progress and level clears
- A local leaderboard saved in the browser
- Menus, a HUD, and Level Complete and Game Over screens

## Getting started

You need Node.js 20.19+ or 22.12+.

```sh
npm install
npm run dev
```

Then open the URL that Vite prints. The game is designed for portrait screens at 720×1280 and scales to fit any window.

| Script            | What it does                         |
| ----------------- | ------------------------------------ |
| `npm run dev`     | Start the dev server with hot reload |
| `npm run build`   | Type-check and build to `dist/`      |
| `npm run preview` | Serve the production build locally   |
| `npm run pack`    | Rebuild texture atlases from the art |
| `npm run lint`    | Run ESLint                           |
| `npm run format`  | Format the code with Prettier        |

**Controls:** arrow keys or WASD, swipe in any direction, or tap beside Frogie to hop that way.

Add `?debug` to the URL to show the debug readout in a production build. It's always on in dev. In the game, press **G** (or add `?grid`) to show the grid, lane types, and blocked cells, and **V** to open the Anim Viewer.

Add `?anims` to open the **Anim Viewer**, a debug screen for playing and stepping through every animation and tuning frame rates and sprite origins. `?anims=frog-hop-side` opens a specific animation.

## Project layout

```
src/
  main.ts       # Phaser game config
  config.ts     # constants: design size, 80 px grid (9×16), hop timings
  anims.ts      # every animation, registered in one place
  generated/    # asset manifest written by `npm run pack`
  scenes/       # Boot, Preload, Game, AnimViewer, and later Menu, HUD, etc.
  objects/      # Frog, Level (lane rendering), props; later Vehicle, Log
  levels/       # level data: one lane per row, top to bottom
  systems/      # grid helpers, input (keys, swipe, tap); later scoring, storage
  fx/           # visual effects (idle breathe)
scripts/
  pack-atlases.mjs  # asset pipeline
public/
  assets/       # source art (not committed to git)
  packed/       # generated atlases and images (committed)
```

## Assets

The raw art in `public/assets/` is not committed to git. `npm run pack` trims it, scales it down to 50%, and packs it into texture atlases in `public/packed/`, along with a typed manifest in `src/generated/assets.ts`. Those generated files are committed, so you only need the raw art if you change it.

The packer reads the PNGs from `public/assets/Png/`. The art has no front-facing frog, so it also generates the down-facing frames from the back view: it removes each frame's shadow, turns the frog 180°, and draws the shadow back underneath. The exact shadow shape and hop height for each frame come from the Spine rig in `public/assets/Spine/Frogie/` (see [scripts/lib/frog-down.mjs](scripts/lib/frog-down.mjs)).
