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
| `npm run lint`    | Run ESLint                           |
| `npm run format`  | Format the code with Prettier        |

Add `?debug` to the URL to show the FPS counter in a production build. It's always on in dev.

## Project layout

```
src/
  main.ts       # Phaser game config
  config.ts     # constants: design size, tile size, scene keys
  scenes/       # Boot, Game, and later Preload, Menu, HUD, etc.
  objects/      # Frog, Vehicle, Log, Lane (planned)
  levels/       # level data (planned)
  systems/      # input, scoring, storage (planned)
public/
  assets/       # source art (not committed to git)
```

## Assets

The raw art in `public/assets/` is not committed to git. Generated texture atlases, which are much smaller, will be committed once the asset pipeline exists (Milestone 1).
