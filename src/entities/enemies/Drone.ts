import { TEX } from '@/core/textures';
import { Enemy } from '@/entities/Enemy';
import type { GameScene } from '@/scenes/GameScene';

export interface DroneOptions {
  /** How far either side of its spawn the drone patrols, in tiles. */
  range?: number;
  /** Patrol speed, px/s. */
  speed?: number;
  /** Vertical bob amplitude, px. */
  bob?: number;
}

/**
 * A hovering surveillance drone. Ignores gravity, patrols a horizontal lane
 * and bobs on a sine wave, so the stomp window moves. Its spike points down:
 * only the top is safe.
 */
export class Drone extends Enemy {
  private dir = -1;
  private readonly homeX: number;
  private readonly homeY: number;
  private readonly range: number;
  private readonly bob: number;
  private readonly phaseOffset = Math.random() * Math.PI * 2;

  constructor(scene: GameScene, x: number, y: number, options: DroneOptions = {}) {
    super(scene, x, y, TEX.drone, 0);
    this.homeX = x;
    this.homeY = y;
    this.range = Math.max(0, options.range ?? 3) * scene.level.tileSize;
    this.bob = options.bob ?? 10;
    this.speed = options.speed ?? 70;
    this.points = 150;

    // Group defaults would re-enable gravity, so join first, configure after.
    scene.groups.enemies.add(this);
    this.body.setAllowGravity(false);
    this.body.setSize(22, 16);
    this.body.setOffset(5, 9);
    this.play('drone-fly');
  }

  protected tick(time: number): void {
    if (this.body.blocked.left || this.x < this.homeX - this.range) this.dir = 1;
    if (this.body.blocked.right || this.x > this.homeX + this.range) this.dir = -1;
    this.setVelocityX(this.dir * this.speed);
    const targetY = this.homeY + Math.sin(time / 380 + this.phaseOffset) * this.bob;
    this.setVelocityY((targetY - this.y) * 8);
    this.setFlipX(this.dir > 0);
  }
}
