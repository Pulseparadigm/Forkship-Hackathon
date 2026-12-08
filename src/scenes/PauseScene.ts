import Phaser from 'phaser';
import { DEPTH, GAME, SCENES } from '@/config/game';
import { Button } from '@/ui/Button';
import { onKeys } from '@/ui/menuKeys';
import { input } from '@/systems/InputManager';
import { isMuted, music, toggleMute } from '@/core/sfx';

/** Pause overlay. Runs above the frozen game scene. */
export class PauseScene extends Phaser.Scene {
  private levelId = '1-1';
  private muteLabel?: Phaser.GameObjects.Text;

  constructor() {
    super(SCENES.PAUSE);
  }

  create(data: { levelId?: string }): void {
    this.levelId = data.levelId ?? '1-1';
    input.clearTransient();
    music.duck(true);
    this.events.once('shutdown', () => music.duck(false));

    this.add
      .rectangle(0, 0, GAME.WIDTH, GAME.HEIGHT, 0x05080d, 0.72)
      .setOrigin(0)
      .setScrollFactor(0)
      .setDepth(DEPTH.overlay - 1);

    this.add
      .text(GAME.WIDTH / 2, 132, 'PAUSED', {
        fontFamily: GAME.FONT,
        fontSize: '52px',
        fontStyle: 'bold',
        color: '#ffffff',
        stroke: '#0b1220',
        strokeThickness: 8,
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    new Button(this, GAME.WIDTH / 2, 232, 'Resume', {
      primary: true,
      onClick: () => this.resume(),
    });
    new Button(this, GAME.WIDTH / 2, 292, 'Restart level', { onClick: () => this.restart() });
    new Button(this, GAME.WIDTH / 2, 352, 'Quit to level select', { onClick: () => this.quit() });

    this.add
      .text(GAME.WIDTH / 2, 424, 'ESC / P  resume      R  restart      Q  quit      M  mute', {
        fontFamily: GAME.MONO,
        fontSize: '13px',
        color: '#c9d6e8',
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    this.muteLabel = this.add
      .text(GAME.WIDTH / 2, 452, isMuted() ? 'Sound: OFF' : 'Sound: ON', {
        fontFamily: GAME.MONO,
        fontSize: '12px',
        color: '#7ef2d0',
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    // Filtered: the Esc that opened this menu must not close it again.
    onKeys(this, ['ESC', 'P'], () => this.resume());
    onKeys(this, ['R'], () => this.restart());
    onKeys(this, ['Q'], () => this.quit());
    onKeys(this, ['M'], () => this.mute());
  }

  private mute(): void {
    const muted = toggleMute();
    this.muteLabel?.setText(muted ? 'Sound: OFF' : 'Sound: ON');
  }

  private resume(): void {
    // Anything pressed while paused (jump, dash, phase) must not fire now.
    input.clearTransient();
    this.scene.resume(SCENES.GAME);
    this.scene.stop();
  }

  private restart(): void {
    const manager = this.scene.manager;
    manager.stop(SCENES.PAUSE);
    manager.stop(SCENES.HUD);
    manager.stop(SCENES.GAME);
    manager.start(SCENES.GAME, { levelId: this.levelId, restart: true });
  }

  private quit(): void {
    const manager = this.scene.manager;
    manager.stop(SCENES.PAUSE);
    manager.stop(SCENES.HUD);
    manager.stop(SCENES.GAME);
    manager.start(SCENES.LEVEL_SELECT);
  }
}
