import type { Phase, TilePoint } from '@/types';

/**
 * State for one attempt at one level that must survive a *respawn* (the
 * GameScene restarts on death) but not a fresh start of the level:
 *
 *   - the last checkpoint reached
 *   - which cipher shards are already found (so they do not respawn)
 *   - deaths and elapsed time for the result screen
 *   - the phase the world was in at the checkpoint
 *
 * Pure TypeScript, no Phaser, so it is unit-tested in tests/unit.
 */
export class LevelSession {
  levelId = '';
  checkpoint: TilePoint | null = null;
  checkpointPhase: Phase = 0;
  readonly shards = new Set<string>();
  /** Coins already picked up this attempt: they do not respawn (no farming). */
  readonly coins = new Set<string>();
  deaths = 0;
  elapsedMs = 0;

  /** Start a brand-new attempt (level select, retry, next level, R). */
  begin(levelId: string): void {
    this.levelId = levelId;
    this.checkpoint = null;
    this.checkpointPhase = 0;
    this.shards.clear();
    this.coins.clear();
    this.deaths = 0;
    this.elapsedMs = 0;
  }

  /** True when `levelId` continues the current attempt rather than starting one. */
  isContinuing(levelId: string): boolean {
    return this.levelId === levelId;
  }

  reachCheckpoint(point: TilePoint, phase: Phase): boolean {
    if (this.checkpoint && this.checkpoint.x === point.x && this.checkpoint.y === point.y) {
      return false;
    }
    this.checkpoint = { x: point.x, y: point.y };
    this.checkpointPhase = phase;
    return true;
  }

  static shardKey(x: number, y: number): string {
    return `${x},${y}`;
  }

  hasShard(key: string): boolean {
    return this.shards.has(key);
  }

  collectShard(key: string): boolean {
    if (this.shards.has(key)) return false;
    this.shards.add(key);
    return true;
  }

  hasCoin(key: string): boolean {
    return this.coins.has(key);
  }

  collectCoin(key: string): boolean {
    if (this.coins.has(key)) return false;
    this.coins.add(key);
    return true;
  }

  recordDeath(): void {
    this.deaths += 1;
  }

  tick(deltaMs: number): void {
    if (deltaMs > 0 && Number.isFinite(deltaMs)) this.elapsedMs += Math.min(deltaMs, 250);
  }
}

/** `83456` -> `1:23.45` */
export function formatTime(ms: number): string {
  const safe = Math.max(0, Math.floor(ms));
  const minutes = Math.floor(safe / 60000);
  const seconds = Math.floor((safe % 60000) / 1000);
  const hundredths = Math.floor((safe % 1000) / 10);
  return `${minutes}:${String(seconds).padStart(2, '0')}.${String(hundredths).padStart(2, '0')}`;
}

export const session = new LevelSession();
