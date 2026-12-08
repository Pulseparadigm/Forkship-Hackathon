import { registerEntity } from '@/core/Registry';
import { Coin } from '@/entities/Coin';
import { Goal } from '@/entities/Goal';
import { MovingPlatform } from '@/entities/MovingPlatform';
import { Npc } from '@/entities/Npc';
import { Walker } from '@/entities/enemies/Walker';
import { Drone } from '@/entities/enemies/Drone';
import { Glitch } from '@/entities/enemies/Glitch';
import { Shard } from '@/entities/Shard';
import { Checkpoint } from '@/entities/Checkpoint';
import { Laser } from '@/entities/Laser';
import { requestOracleLines } from '@/ai/oracle';
import { session } from '@/systems/LevelSession';

/**
 * ┌──────────────────────────────────────────────────────────────────┐
 * │  YOUR GAME LIVES HERE                                            │
 * └──────────────────────────────────────────────────────────────────┘
 *
 * Every object in a level JSON is created by a factory registered below.
 * `"type": "coin"` in JSON -> the coin factory -> `new Coin(...)`.
 *
 * The built-ins are registered first. Add your own in the PARTICIPANT ZONE.
 *
 * The factory receives pixel coordinates (the level loader has already
 * converted the tile position for you).
 */

/* ------------------------------------------------------------ built-ins */

registerEntity('coin', (scene, spec) => new Coin(scene, spec.x, spec.y));

registerEntity('enemy.walker', (scene, spec) => new Walker(scene, spec.x, spec.y));

registerEntity('goal', (scene, spec) => new Goal(scene, spec.x, spec.y));

registerEntity('platform.moving', (scene, spec) => {
  return new MovingPlatform(scene, spec.x, spec.y, {
    dx: Number(spec.dx ?? 0),
    dy: Number(spec.dy ?? 0),
    speed: Number(spec.speed ?? 80),
  });
});

registerEntity('npc.keeper', (scene, spec) => {
  return new Npc(scene, spec.x, spec.y, {
    name: String(spec.name ?? 'Keeper'),
    lines: Array.isArray(spec.lines) ? spec.lines.map(String) : [],
    // Optional: `"texture": "npc-smith"` in level JSON after preloading
    // `assets/npc-smith.png`. See docs/CHARACTERS.md.
    texture: typeof spec.texture === 'string' ? spec.texture : undefined,
  });
});

/* ------------------------------------------------------- Decodify: The Static */

/** Hovering patrol drone. `range` (tiles each side), `speed`, `bob` (px). */
registerEntity('enemy.drone', (scene, spec) => {
  return new Drone(scene, spec.x, spec.y, {
    range: spec.range === undefined ? undefined : Number(spec.range),
    speed: spec.speed === undefined ? undefined : Number(spec.speed),
    bob: spec.bob === undefined ? undefined : Number(spec.bob),
  });
});

/** Phase-bound enemy. `"phase": "a"` (cyan) or `"b"` (pink). */
registerEntity('enemy.glitch', (scene, spec) => {
  return new Glitch(scene, spec.x, spec.y, spec.phase === 'b' ? 1 : 0);
});

registerEntity('shard', (scene, spec) => new Shard(scene, spec.x, spec.y));

registerEntity('checkpoint', (scene, spec) => new Checkpoint(scene, spec.x, spec.y));

/** Pulsing laser gate. `length` (tiles down), `onMs`, `offMs`, `offset`. */
registerEntity('hazard.laser', (scene, spec) => {
  return new Laser(scene, spec.x, spec.y, {
    length: spec.length === undefined ? undefined : Number(spec.length),
    onMs: spec.onMs === undefined ? undefined : Number(spec.onMs),
    offMs: spec.offMs === undefined ? undefined : Number(spec.offMs),
    offset: spec.offset === undefined ? undefined : Number(spec.offset),
  });
});

/* ---- the cast --------------------------------------------------------- */

/**
 * The Oracle. Speaks its authored `lines` immediately, then (if an AI gateway
 * is reachable) swaps in lines generated for this exact situation. Offline it
 * simply keeps the authored lines. See src/ai/oracle.ts.
 */
registerEntity('npc.oracle', (scene, spec) => {
  const npc = new Npc(scene, spec.x, spec.y, {
    name: 'Oracle',
    lines: Array.isArray(spec.lines)
      ? spec.lines.map(String)
      : [
          '...kzzt... can you hear me?',
          'Press X. Shift the signal.',
          'Find the shards. Decode us.',
        ],
  });
  npc.setTint(0xc8b6ff);
  scene.tweens.add({ targets: npc, alpha: 0.75, duration: 900, yoyo: true, repeat: -1 });

  requestOracleLines(
    {
      levelId: scene.levelDef.id,
      levelName: scene.levelDef.name,
      deaths: session.deaths,
      shards: session.shards.size,
      shardTotal: scene.shardTotal,
    },
    (lines) => {
      if (!npc.active) return;
      npc.setLines(lines);
      npc.setLabel('Oracle ◉ live', '#7ef2d0');
    },
  );
  return npc;
});

/** Tally, the archivist who keeps the shards' story. */
registerEntity('npc.tally', (scene, spec) => {
  return new Npc(scene, spec.x, spec.y, {
    name: 'Tally',
    lines: Array.isArray(spec.lines)
      ? spec.lines.map(String)
      : ['I catalogue lost frequencies.', 'Three shards per sector. I counted.'],
  }).setTint(0xffd166);
});

/** Relay, a nervous repeater tower who only half finishes sentences. */
registerEntity('npc.relay', (scene, spec) => {
  return new Npc(scene, spec.x, spec.y, {
    name: 'Relay',
    lines: Array.isArray(spec.lines)
      ? spec.lines.map(String)
      : ['Repeat: do not trust the—', 'Repeat: the lasers keep a—', 'Repeat: rhythm. Rhythm!'],
  }).setTint(0x7ef2d0);
});

// Nothing else needed: importing this file runs the registrations.
