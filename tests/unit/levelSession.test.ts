import { describe, expect, it } from 'vitest';
import { LevelSession, formatTime } from '@/systems/LevelSession';

describe('LevelSession', () => {
  it('starts a clean attempt', () => {
    const s = new LevelSession();
    s.begin('2-1');
    expect(s.levelId).toBe('2-1');
    expect(s.checkpoint).toBeNull();
    expect(s.shards.size).toBe(0);
    expect(s.deaths).toBe(0);
    expect(s.elapsedMs).toBe(0);
  });

  it('keeps checkpoint, shards, deaths and time across a respawn', () => {
    const s = new LevelSession();
    s.begin('2-1');
    s.reachCheckpoint({ x: 100, y: 200 }, 1);
    s.collectShard(LevelSession.shardKey(10, 20));
    s.recordDeath();
    for (let i = 0; i < 60; i++) s.tick(1000 / 60);

    expect(s.isContinuing('2-1')).toBe(true);
    expect(s.checkpoint).toEqual({ x: 100, y: 200 });
    expect(s.checkpointPhase).toBe(1);
    expect(s.hasShard('10,20')).toBe(true);
    expect(s.deaths).toBe(1);
    expect(s.elapsedMs).toBeCloseTo(1000);
  });

  it('wipes everything when a level begins again', () => {
    const s = new LevelSession();
    s.begin('2-1');
    s.reachCheckpoint({ x: 1, y: 2 }, 0);
    s.collectShard('a');
    s.begin('2-1');
    expect(s.checkpoint).toBeNull();
    expect(s.shards.size).toBe(0);
  });

  it('does not double-count a shard or re-trigger the same checkpoint', () => {
    const s = new LevelSession();
    s.begin('2-2');
    expect(s.collectShard('k')).toBe(true);
    expect(s.collectShard('k')).toBe(false);
    expect(s.reachCheckpoint({ x: 5, y: 5 }, 0)).toBe(true);
    expect(s.reachCheckpoint({ x: 5, y: 5 }, 1)).toBe(false);
    expect(s.checkpointPhase).toBe(0);
  });

  it('keeps collected coins across a respawn and forgets them on a fresh start', () => {
    const s = new LevelSession();
    s.begin('1-1');
    expect(s.collectCoin('144,464')).toBe(true);
    expect(s.collectCoin('144,464')).toBe(false);
    expect(s.isContinuing('1-1')).toBe(true);
    expect(s.hasCoin('144,464')).toBe(true);
    s.begin('1-1');
    expect(s.hasCoin('144,464')).toBe(false);
  });

  it('clamps huge or invalid frame deltas', () => {
    const s = new LevelSession();
    s.begin('x');
    s.tick(10_000); // tab was in the background
    s.tick(-5);
    s.tick(Number.NaN);
    expect(s.elapsedMs).toBe(250);
  });
});

describe('formatTime', () => {
  it('formats minutes, seconds and hundredths', () => {
    expect(formatTime(0)).toBe('0:00.00');
    expect(formatTime(83_456)).toBe('1:23.45');
    expect(formatTime(5_070)).toBe('0:05.07');
  });

  it('never shows negative time', () => {
    expect(formatTime(-100)).toBe('0:00.00');
  });
});
