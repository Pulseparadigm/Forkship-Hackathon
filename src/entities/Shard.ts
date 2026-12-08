import Phaser from 'phaser';
import { DEPTH } from '@/config/game';
import { TEX } from '@/core/textures';
import { LevelSession, session } from '@/systems/LevelSession';
import type { GameScene } from '@/scenes/GameScene';

/**
 * A cipher shard: the level's real collectible. Each level hides three; find
 * them all and the result screen decodes that level's line of the story.
 *
 * Shards already found in this attempt stay found after a respawn: they come
 * back as a faint outline instead of a pickup.
 */
export class Shard extends Phaser.Physics.Arcade.Image {
  declare body: Phaser.Physics.Arcade.Body;

  readonly key: string;
  collected = false;

  constructor(scene: GameScene, x: number, y: number) {
    super(scene, x, y, TEX.shard);
    this.key = LevelSession.shardKey(x, y);
    scene.add.existing(this);
    this.setDepth(DEPTH.items);

    if (session.hasShard(this.key)) {
      this.collected = true;
      this.setAlpha(0.22);
      return;
    }

    scene.physics.add.existing(this);
    scene.groups.shards.add(this);
    this.body.setAllowGravity(false);
    this.body.setSize(18, 22);

    scene.tweens.add({
      targets: this,
      y: y - 6,
      angle: { from: -8, to: 8 },
      duration: 900,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });

    // A soft glow ring so shards read as "special" from a distance.
    const glow = scene.add.circle(x, y, 16, 0x7ef2d0, 0.18).setDepth(DEPTH.items - 1);
    scene.tweens.add({
      targets: glow,
      scale: 1.5,
      alpha: 0,
      duration: 1200,
      repeat: -1,
    });
    this.once('destroy', () => glow.destroy());
  }

  collect(): boolean {
    if (this.collected) return false;
    this.collected = true;
    this.body.enable = false;
    this.scene.tweens.killTweensOf(this);
    this.scene.tweens.add({
      targets: this,
      y: this.y - 30,
      scale: 2.2,
      alpha: 0,
      angle: 180,
      duration: 380,
      ease: 'Cubic.easeOut',
      onComplete: () => this.destroy(),
    });
    return true;
  }
}
