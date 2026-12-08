import Phaser from 'phaser';
import { DEPTH } from '@/config/game';
import { TEX } from '@/core/textures';
import { playSfx } from '@/core/sfx';
import type { GameScene } from '@/scenes/GameScene';

export interface LaserOptions {
  /** Beam length in tiles, downward from the emitter. */
  length?: number;
  /** How long the beam is on, ms. */
  onMs?: number;
  /** How long the beam is off, ms. */
  offMs?: number;
  /** Shift the cycle so neighbouring lasers can form a rhythm, ms. */
  offset?: number;
}

const WARN_MS = 450;

/**
 * A pulsing vertical laser gate. It flickers a thin warning line before it
 * fires, so it is always readable, never a surprise. Lethal only while on.
 */
export class Laser extends Phaser.GameObjects.Rectangle {
  declare body: Phaser.Physics.Arcade.StaticBody;

  private readonly onMs: number;
  private readonly offMs: number;
  private readonly offset: number;
  private readonly beamHeight: number;
  private beamState: 'off' | 'warn' | 'on' = 'off';
  private readonly emitter: Phaser.GameObjects.Image;

  constructor(scene: GameScene, x: number, y: number, options: LaserOptions = {}) {
    const tile = scene.level.tileSize;
    const length = Math.max(1, options.length ?? 3);
    const top = y - tile / 2 + 12;
    const height = length * tile - 12;
    super(scene, x, top + height / 2, 8, height, 0xff4f6d, 1);
    this.beamHeight = height;
    this.onMs = options.onMs ?? 1300;
    this.offMs = options.offMs ?? 1300;
    this.offset = options.offset ?? 0;

    scene.add.existing(this);
    this.setDepth(DEPTH.hazards);
    scene.physics.add.existing(this, true);
    this.body.setSize(10, height);
    scene.groups.hazards.add(this);

    this.emitter = scene.add
      .image(x, y - tile / 2 + 6, TEX.laserEmitter)
      .setDepth(DEPTH.hazards + 1);

    const onUpdate = (time: number) => this.step(time);
    scene.events.on('update', onUpdate);
    this.once('destroy', () => {
      scene.events.off('update', onUpdate);
      this.emitter.destroy();
    });
    this.step(scene.time.now);
  }

  get isOn(): boolean {
    return this.beamState === 'on';
  }

  private step(time: number): void {
    const cycle = this.onMs + this.offMs;
    const t = (((time + this.offset) % cycle) + cycle) % cycle;
    const next = t < this.onMs ? 'on' : t > cycle - WARN_MS ? 'warn' : 'off';

    if (next === 'warn') {
      // Flicker a thin line so the player can read the timing.
      this.setDisplaySize(2, this.beamHeight);
      this.setAlpha(Math.sin(time / 30) > 0 ? 0.7 : 0.15);
    }
    if (next === this.beamState) return;
    this.beamState = next;

    this.body.enable = next === 'on';
    if (next === 'on') {
      this.setDisplaySize(8, this.beamHeight).setAlpha(1);
      const cam = this.scene.cameras.main;
      if (cam.worldView.contains(this.x, this.y)) playSfx('laser');
    } else if (next === 'off') {
      this.setAlpha(0);
    }
  }
}
