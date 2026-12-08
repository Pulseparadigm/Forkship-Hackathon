import { PHASE_COLORS, TEX } from '@/core/textures';
import { Enemy } from '@/entities/Enemy';
import type { GameScene } from '@/scenes/GameScene';
import type { Phase } from '@/types';

/**
 * A corrupted packet that only exists in one signal phase.
 *
 * In its own phase it is solid, tinted, fast and dangerous (and stompable).
 * In the other phase it is a harmless ghost the player can walk through.
 * That turns the phase shift into a combat tool: shift to dodge it, or shift
 * to make it real and stomp it.
 */
export class Glitch extends Enemy {
  readonly phase: Phase;
  private dir = -1;
  private wasTangible = true;

  constructor(scene: GameScene, x: number, y: number, phase: Phase) {
    super(scene, x, y, TEX.glitch, 0);
    this.phase = phase;
    this.points = 200;
    this.body.setSize(22, 26);
    this.body.setOffset(5, 6);
    this.play('glitch-walk');
    scene.groups.enemies.add(this);
    this.applyLook(this.isTangible());
  }

  override isTangible(): boolean {
    const level = (this.scene as GameScene).level;
    return this.alive && (!level || level.phase === this.phase);
  }

  protected tick(time: number): void {
    const tangible = this.isTangible();
    if (tangible !== this.wasTangible) this.applyLook(tangible);

    if (this.body.blocked.left) this.dir = 1;
    if (this.body.blocked.right) this.dir = -1;

    const level = (this.scene as GameScene).level;
    if (level && this.body.blocked.down) {
      const aheadX = this.x + this.dir * (this.body.halfWidth + 4);
      if (!level.isSolidAt(aheadX, this.body.bottom + 4)) this.dir *= -1;
    }

    this.setVelocityX(this.dir * (tangible ? 78 : 36));
    this.setFlipX(this.dir > 0);

    // A little digital jitter while it is "real".
    if (tangible) this.x += Math.sin(time / 37) > 0.92 ? this.dir * 2 : 0;
  }

  private applyLook(tangible: boolean): void {
    this.wasTangible = tangible;
    const color = this.phase === 0 ? PHASE_COLORS.a : PHASE_COLORS.b;
    this.setTint(color);
    this.setAlpha(tangible ? 1 : 0.28);
  }
}
