/** Small maths helpers used by movement code. */

/** Move `value` toward `target` by at most `maxDelta`. */
export function approach(value: number, target: number, maxDelta: number): number {
  if (value < target) return Math.min(value + maxDelta, target);
  if (value > target) return Math.max(value - maxDelta, target);
  return target;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function signOrZero(value: number): number {
  if (value > 0) return 1;
  if (value < 0) return -1;
  return 0;
}

/** Centre of a tile, in pixels. */
export function tileCenter(tile: number, tileSize: number): number {
  return tile * tileSize + tileSize / 2;
}

/** Deterministic pseudo-random generator, so generated art is stable. */
export function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 0xffffffff;
  };
}

/**
 * Does a pixel rectangle overlap any tile in `grid` (keys are `"col,row"`)?
 * Edges are shrunk by 1px so merely touching a tile does not count.
 * Used to refuse a phase shift that would materialise blocks inside the player.
 */
export function rectOverlapsGrid(
  grid: ReadonlySet<string>,
  tileSize: number,
  left: number,
  top: number,
  right: number,
  bottom: number,
): boolean {
  const x0 = Math.floor((left + 1) / tileSize);
  const x1 = Math.floor((right - 1) / tileSize);
  const y0 = Math.floor((top + 1) / tileSize);
  const y1 = Math.floor((bottom - 1) / tileSize);
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      if (grid.has(`${x},${y}`)) return true;
    }
  }
  return false;
}
