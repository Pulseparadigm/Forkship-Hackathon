import Phaser from 'phaser';
import { DEPTH } from '@/config/game';
import { TUNING } from '@/config/physics';
import { bus } from '@/core/EventBus';
import { playSfx } from '@/core/sfx';
import { PLAYER_ANIM, Player } from '@/entities/Player';
import { input } from '@/systems/InputManager';
import type { GameScene } from '@/scenes/GameScene';

/**
 * ┌──────────────────────────────────────────────────────────────────┐
 * │  PIX, THE DECODER                                                │
 * └──────────────────────────────────────────────────────────────────┘
 *
 * The hero sheet is 8 frames of 32×32 in this order (drawn in
 * src/core/textures.ts → drawHero):
 *
 *   0 idle | 1 2 3 4 run | 5 jump | 6 fall | 7 hurt
 *
 * Pix's signature move is the **signal dash** (C / Shift): a short burst that
 * ignores gravity. One dash per airtime; landing or stomping recharges it.
 */
export interface PlayerSpec {
  texture: string;
  body: { width: number; height: number; offsetX: number; offsetY: number };
  anims: {
    idle: number[];
    run: number[];
    jump: number[];
    fall: number[];
    hurt: number[];
  };
  runFrameRate: number;
}

export const PLAYER_SPEC: PlayerSpec = {
  texture: 'hero',
  body: { width: 16, height: 24, offsetX: 8, offsetY: 5 },
  anims: {
    idle: [0],
    run: [1, 2, 3, 4],
    jump: [5],
    fall: [6],
    hurt: [7],
  },
  runFrameRate: 12,
};

/** Minimum gap between two dashes, even on the ground. */
const DASH_COOLDOWN_MS = 260;

export class Decoder extends Player {
  private dashReady = true;
  private dashLeft = 0;
  private dashDir = 1;
  private nextDashAt = 0;
  private nextTrailAt = 0;

  get dashing(): boolean {
    return this.dashLeft > 0;
  }

  override update(time: number, delta: number): void {
    if (this.dead) return;

    if (this.dashing) {
      // During a hitstop the world is frozen: freeze the dash with it, or a
      // stomp-then-dash would lose half its distance.
      if (this.scene.physics.world.isPaused) return;
      this.dashLeft -= delta;
      if (this.dashLeft <= 0 || this.body.blocked.left || this.body.blocked.right) {
        this.endDash();
      } else {
        this.body.setVelocity(this.dashDir * TUNING.dashSpeed, 0);
        this.leaveTrail(time);
        return;
      }
    }

    if (this.body.blocked.down) this.setDashReady(true);

    if (input.consumeDash() && this.dashReady && time >= this.nextDashAt) {
      this.startDash(time);
      return;
    }

    super.update(time, delta);
  }

  /** Stomping refills the dash, so chains of stomp → dash → stomp feel great. */
  override bounce(strength?: number): void {
    super.bounce(strength);
    this.setDashReady(true);
  }

  override hurt(fromX: number, time: number): boolean {
    if (this.dashing) this.endDash();
    return super.hurt(fromX, time);
  }

  override kill(): void {
    this.dashLeft = 0;
    super.kill();
  }

  private startDash(time: number): void {
    const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    this.dashDir = dir !== 0 ? dir : this.direction;
    this.setFlipX(this.dashDir < 0);
    this.dashLeft = TUNING.dashMs;
    this.nextDashAt = time + DASH_COOLDOWN_MS;
    this.body.setAllowGravity(false);
    // The run cap (maxRun × 2.2) would otherwise clip the dash: lift it for
    // the dash. Player.update restores it once the dash ends.
    this.body.setMaxVelocityX(Math.max(TUNING.dashSpeed, TUNING.maxRun * 2.2));
    this.body.setVelocity(this.dashDir * TUNING.dashSpeed, 0);
    this.play(PLAYER_ANIM.jump, true);
    if (!this.body.blocked.down) this.setDashReady(false);
    playSfx('dash');
    this.nextTrailAt = 0;
    this.leaveTrail(time);
  }

  private endDash(): void {
    this.dashLeft = 0;
    this.body.setAllowGravity(true);
    // Keep some momentum so the dash flows into a run.
    this.body.setVelocityX(this.dashDir * TUNING.maxRun);
  }

  private setDashReady(ready: boolean): void {
    if (this.dashReady === ready) return;
    this.dashReady = ready;
    bus.emit('dash:changed', { ready });
  }

  /** Fading after-images in signal pink. */
  private leaveTrail(time: number): void {
    if (time < this.nextTrailAt) return;
    this.nextTrailAt = time + 28;
    const ghost = this.scene.add
      .image(this.x, this.y, this.texture.key, this.frame.name)
      .setFlipX(this.flipX)
      .setTint(0xff5fa2)
      .setAlpha(0.55)
      .setDepth(DEPTH.player - 1)
      .setBlendMode(Phaser.BlendModes.ADD);
    this.scene.tweens.add({
      targets: ghost,
      alpha: 0,
      duration: 220,
      onComplete: () => ghost.destroy(),
    });
  }
}

/** Swap this for your own subclass to change how the hero moves. */
export function createPlayer(scene: GameScene, x: number, y: number): Player {
  return new Decoder(scene, x, y, PLAYER_SPEC);
}
