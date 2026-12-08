import { describe, expect, it } from 'vitest';
import { rectOverlapsGrid } from '@/utils/math';

const T = 32;
const grid = new Set(['3,5', '4,5']);

describe('rectOverlapsGrid (phase-shift safety check)', () => {
  it('detects a body inside a phase block', () => {
    expect(rectOverlapsGrid(grid, T, 3 * T + 4, 5 * T + 2, 3 * T + 20, 5 * T + 26)).toBe(true);
  });

  it('ignores a body merely standing on top of a block', () => {
    // feet exactly on the block's top edge
    expect(rectOverlapsGrid(grid, T, 3 * T + 4, 4 * T + 8, 3 * T + 20, 5 * T)).toBe(false);
  });

  it('ignores a body touching the side of a block', () => {
    expect(rectOverlapsGrid(grid, T, 2 * T + 10, 5 * T + 2, 3 * T, 5 * T + 26)).toBe(false);
  });

  it('detects a body spanning two tiles', () => {
    expect(rectOverlapsGrid(grid, T, 4 * T + 20, 5 * T + 2, 5 * T + 4, 5 * T + 26)).toBe(true);
  });
});
