/**
 * Shared, framework-free types.
 *
 * Everything here is data only. Nothing in this file imports Phaser, which is
 * why the level validator and the unit tests can use it in plain Node.
 */

/** The kinds of tile the level loader understands. */
export type TileKind = 'solid' | 'oneway' | 'spike' | 'spring' | 'phaseA' | 'phaseB';

/** The two signal phases. Phase-A tiles are solid in phase 0, phase-B tiles in phase 1. */
export type Phase = 0 | 1;

/** A point in **tile** units (fractional values are allowed). */
export interface TilePoint {
  x: number;
  y: number;
}

/**
 * One thing to place in a level. `type` is looked up in the entity registry,
 * so participants add new object types without touching the loader.
 */
export interface SpawnSpec {
  type: string;
  x: number;
  y: number;
  [key: string]: unknown;
}

/**
 * A level is plain JSON: a rectangular ASCII map plus a list of objects.
 * See docs/LEVEL_FORMAT.md for a guided tour.
 */
export interface LevelDef {
  id: string;
  world: number;
  name: string;
  /** Visual theme. Defaults to `meadow`. */
  theme?: ThemeName;
  /** Optional override; defaults to GAME.TILE_SIZE (32). */
  tileSize?: number;
  /** Where the player appears, in tile units. */
  playerStart: TilePoint;
  /** Maps single characters in `map` to a tile kind. Unlisted chars are empty. */
  legend: Record<string, TileKind>;
  /** Equal-length rows of characters. */
  map: string[];
  /** Enemies, coins, NPCs, the goal, platforms… */
  objects?: SpawnSpec[];
  /** Short line shown when the level starts. */
  hint?: string;
  /** Message fragment revealed on the result screen once every cipher shard is found. */
  cipher?: string;
  /** Which phase the level starts in. Defaults to 0 (phase A solid). */
  startPhase?: Phase;
}

export type ThemeName = 'meadow' | 'cave' | 'dusk' | 'static' | 'signal' | 'core';

/** Theme colours + which tile textures to draw. */
export interface Theme {
  sky: number;
  hillFar: number;
  hillNear: number;
  cloud: number;
  accent: number;
  /** Tile art set. Defaults to `grass`. */
  tiles?: 'grass' | 'circuit';
  /** Draw a starfield of tiny signal motes behind the hills. */
  stars?: boolean;
}

/** Payloads for the global event bus. Add your own events here. */
export interface GameEvents {
  'coins:changed': { coins: number };
  'lives:changed': { lives: number };
  'score:changed': { score: number };
  'level:started': {
    levelId: string;
    name: string;
    hint?: string;
    lives: number;
    coins: number;
    score: number;
  };
  'level:complete': { levelId: string; coins: number; score: number; lives: number };
  'game:over': { levelId: string; coins: number; score: number };
  toast: { text: string };
  'shards:changed': { found: number; total: number };
  'phase:changed': { phase: Phase };
  'checkpoint:reached': { x: number; y: number };
  'dash:changed': { ready: boolean };
  'tuning:changed': { key: string; value: number };
  'tuning:toggled': { open: boolean };
}

/** Result handed to the ResultScene. */
export interface RunResult {
  outcome: 'complete' | 'gameover';
  levelId: string;
  coins: number;
  score: number;
  lives: number;
  /** Time spent in the level, ms (excluding pauses). */
  timeMs?: number;
  deaths?: number;
  shards?: number;
  shardTotal?: number;
  /** Score earned in this level alone (`score` is the whole run). */
  levelScore?: number;
}
