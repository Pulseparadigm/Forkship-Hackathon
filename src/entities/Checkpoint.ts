import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import { TEX } from '@/core/textures';
import { session } from '@/systems/LevelSession';
import type { GameScene } from '@/scenes/GameScene';

/**
 * A relay beacon. Touch it and a death respawns you here, with the world in
 * the phase it was in when you saved. Origin is at the bottom so it stands on
 * the floor of its tile.
 */
export class Checkpoint extends Phaser.Physics.Arcade.Image {
  declare body: Phaser.Physics.Arcade.StaticBody;

  /** Respawn point, px (the centre of the tile it was placed in). */
  readonly spawnX: number;
  readonly spawnY: number;

  constructor(scene: GameScene, x: number, y: number) {
    super(scene, x, y + GAME.TILE_SIZE / 2, TEX.checkpointOff);
    this.spawnX = x;
    this.spawnY = y;
    this.setOrigin(0.5, 1);
    this.setDepth(DEPTH.items);
    scene.add.existing(this);
    scene.physics.add.existing(this, true);
    this.body.setSize(24, 60);
    scene.groups.checkpoints.add(this);
    if (this.isActive) this.setTexture(TEX.checkpointOn);
  }

  get isActive(): boolean {
    const cp = session.checkpoint;
    return cp !== null && cp.x === this.spawnX && cp.y === this.spawnY;
  }

  /** Light the beacon. Returns false if it was already the active one. */
  activate(): boolean {
    const level = (this.scene as GameScene).level;
    if (!session.reachCheckpoint({ x: this.spawnX, y: this.spawnY }, level.phase)) return false;

    // Only one beacon is lit at a time.
    for (const other of (this.scene as GameScene).groups.checkpoints.getChildren()) {
      (other as Checkpoint).setTexture(TEX.checkpointOff);
    }
    this.setTexture(TEX.checkpointOn);
    this.scene.tweens.add({ targets: this, scaleY: 1.15, duration: 90, yoyo: true });
    return true;
  }
}
