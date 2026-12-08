import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { validateLevel } from '@/utils/validateLevel';
import type { LevelDef } from '@/types';

const ROOT = join(process.cwd(), 'src/levels');
const files = readdirSync(ROOT, { recursive: true })
  .map(String)
  .filter((f) => f.endsWith('.json') && !f.split(/[\\/]/).pop()?.startsWith('_'));

function load(file: string): LevelDef {
  return JSON.parse(readFileSync(join(ROOT, file), 'utf8')) as LevelDef;
}

describe('shipped levels', () => {
  it('ships at least five levels', () => {
    expect(files.length).toBeGreaterThanOrEqual(5);
  });

  it.each(files)('%s is valid', (file) => {
    const { errors } = validateLevel(load(file), file);
    expect(errors).toEqual([]);
  });

  it.each(files)('%s hides exactly three cipher shards and has a cipher line', (file) => {
    const level = load(file);
    const shards = (level.objects ?? []).filter((o) => o.type === 'shard');
    expect(shards).toHaveLength(3);
    expect(level.cipher?.length).toBeGreaterThan(10);
  });

  it.each(files)('%s keeps shards and spawn out of solid tiles', (file) => {
    const level = load(file);
    const solidAt = (x: number, y: number) =>
      level.legend[level.map[Math.floor(y)]?.[Math.floor(x)] ?? '.'] === 'solid';
    for (const o of level.objects ?? []) {
      if (o.type === 'shard' || o.type === 'coin')
        expect(solidAt(o.x, o.y), `${o.type} @${o.x},${o.y}`).toBe(false);
    }
  });
});
