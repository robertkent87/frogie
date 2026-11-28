/**
 * Global constants. Design resolution is half the size of the source art
 * (art is authored for 1440×2560 portrait).
 */
export const GAME_WIDTH = 720;
export const GAME_HEIGHT = 1280;

/** Colour shown outside the game area when the screen aspect doesn't match. */
export const LETTERBOX_COLOR = '#1d3b1a';
/** Placeholder background until real level art arrives (M2). */
export const BACKGROUND_COLOR = '#4caf50';

/** Tile size in design pixels. Provisional; calibrated against the art in M2. */
export const TILE_SIZE = 75;
export const GRID_COLS = Math.floor(GAME_WIDTH / TILE_SIZE);
export const GRID_ROWS = Math.floor(GAME_HEIGHT / TILE_SIZE);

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
