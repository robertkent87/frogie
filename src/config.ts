/**
 * Global constants. Design resolution is half the size of the source art
 * (art is authored for 1440×2560 portrait).
 */
export const GAME_WIDTH = 720;
export const GAME_HEIGHT = 1280;

/** Colour shown outside the game area when the screen aspect doesn't match. */
export const LETTERBOX_COLOR = '#1d3b1a';
/** Canvas clear colour, seen only before a scene draws its own background. */
export const BACKGROUND_COLOR = '#4caf50';

/**
 * Tile size in design pixels, calibrated against the art at 50% scale:
 * Floor strip 77 px, logs 74 px, idle frog 82×75, Water 235 px (≈3 rows),
 * Street 300 px for 2 lanes. 80 px divides the screen exactly: 9 × 16.
 */
export const TILE_SIZE = 80;
export const GRID_COLS = GAME_WIDTH / TILE_SIZE; // 9
export const GRID_ROWS = GAME_HEIGHT / TILE_SIZE; // 16

// --- Frog movement (ms) ---
/** Time in the air for one hop: the tween and take-off anim both last this long. */
export const HOP_MS = 150;
/** Landing anim after a hop. A new input cuts it short, so it never adds lag. */
export const LAND_MS = 220;
/** Nudge-and-return when a hop is blocked by an edge or a tree. */
export const BUMP_MS = 120;
/** How long an input made mid-hop is remembered and replayed on landing. */
export const INPUT_BUFFER_MS = 250;
/** Minimum drag distance (design px) for a swipe; shorter touches are taps. */
export const SWIPE_MIN_DISTANCE = 36;
/** Display scale for the frog sprite (1 = packed size, about one tile). */
export const FROG_SCALE = 1;

/** Show FPS and debug overlays. Enabled in dev builds or with `?debug` in the URL. */
export const DEBUG =
  import.meta.env.DEV || new URLSearchParams(window.location.search).has('debug');

export const SceneKeys = {
  Boot: 'Boot',
  Preload: 'Preload',
  Menu: 'Menu',
  Game: 'Game',
  UI: 'UI',
  LevelComplete: 'LevelComplete',
  GameOver: 'GameOver',
  Leaderboard: 'Leaderboard',
  AnimViewer: 'AnimViewer',
} as const;
