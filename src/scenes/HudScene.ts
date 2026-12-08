import Phaser from 'phaser';
import { DEPTH, GAME, SCENES } from '@/config/game';
import { bus } from '@/core/EventBus';
import { PHASE_COLORS, TEX } from '@/core/textures';
import { formatTime, session } from '@/systems/LevelSession';
import type { GameScene } from '@/scenes/GameScene';
import type { Phase } from '@/types';
import { getLevel } from '@/levels/worlds';
import { gameState } from '@/systems/GameState';
import { TouchControls } from '@/ui/TouchControls';

/**
 * Heads-up display, running as a parallel scene above the game.
 *
 * It listens to the event bus rather than reaching into GameScene. That keeps
 * the HUD replaceable: delete this file and the game still runs.
 */
export class HudScene extends Phaser.Scene {
  private coinsText!: Phaser.GameObjects.Text;
  private scoreText!: Phaser.GameObjects.Text;
  private livesText!: Phaser.GameObjects.Text;
  private toast!: Phaser.GameObjects.Text;
  private timerText!: Phaser.GameObjects.Text;
  private shardsText?: Phaser.GameObjects.Text;
  private shardTotal = 0;
  private phaseChip?: Phaser.GameObjects.Rectangle;
  private phaseText?: Phaser.GameObjects.Text;
  private dashText?: Phaser.GameObjects.Text;
  private tuningOpen = false;
  private toastTimer?: Phaser.Time.TimerEvent;
  private touch?: TouchControls;
  private unsubscribers: Array<() => void> = [];
  private levelId = '';

  constructor() {
    super(SCENES.HUD);
  }

  create(data: { levelId?: string; respawn?: boolean }): void {
    this.levelId = data.levelId ?? gameState.currentLevelId;
    const level = getLevel(this.levelId);
    const game = this.scene.get(SCENES.GAME) as GameScene;
    // Scene instances are reused between levels: drop anything left over.
    this.shardsText = undefined;
    this.phaseChip = undefined;
    this.phaseText = undefined;
    this.dashText = undefined;
    this.tuningOpen = false;
    this.toastTimer = undefined;
    this.unsubscribers = [];

    this.add
      .rectangle(0, 0, GAME.WIDTH, 54, 0x0b1220, 0.5)
      .setOrigin(0)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud - 1);

    this.add.image(30, 27, TEX.coin).setScrollFactor(0).setDepth(DEPTH.hud);

    this.coinsText = this.add
      .text(48, 27, '', { fontFamily: GAME.FONT, fontSize: '18px', color: '#ffe9a8' })
      .setOrigin(0, 0.5)
      .setDepth(DEPTH.hud);

    this.scoreText = this.add
      .text(136, 27, '', { fontFamily: GAME.MONO, fontSize: '14px', color: '#dbe7ff' })
      .setOrigin(0, 0.5)
      .setDepth(DEPTH.hud);

    this.add
      .text(GAME.WIDTH / 2, 16, level?.name ?? '', {
        fontFamily: GAME.FONT,
        fontSize: '17px',
        color: '#ffffff',
      })
      .setOrigin(0.5, 0)
      .setDepth(DEPTH.hud)
      .setShadow(0, 2, '#00000088', 3);

    this.timerText = this.add
      .text(GAME.WIDTH / 2, 38, '', { fontFamily: GAME.MONO, fontSize: '12px', color: '#9fb4cc' })
      .setOrigin(0.5, 0)
      .setDepth(DEPTH.hud);

    this.shardTotal = game?.shardTotal ?? 0;
    if (this.shardTotal > 0) {
      this.shardsText = this.add
        .text(250, 27, '', { fontFamily: GAME.FONT, fontSize: '18px', color: '#7ef2d0' })
        .setOrigin(0, 0.5)
        .setDepth(DEPTH.hud);
    }

    if (game?.phaseEnabled) {
      this.phaseChip = this.add
        .rectangle(GAME.WIDTH - 236, 27, 112, 28, PHASE_COLORS.a, 0.9)
        .setStrokeStyle(2, 0xffffff, 0.6)
        .setDepth(DEPTH.hud);
      this.phaseText = this.add
        .text(GAME.WIDTH - 236, 27, '', {
          fontFamily: GAME.MONO,
          fontSize: '13px',
          fontStyle: 'bold',
          color: '#0b1220',
        })
        .setOrigin(0.5)
        .setDepth(DEPTH.hud);
      this.setPhase(game.level.phase, false);
    }

    this.dashText = this.add
      .text(GAME.WIDTH - 158, 27, 'DASH', {
        fontFamily: GAME.MONO,
        fontSize: '12px',
        fontStyle: 'bold',
        color: '#ff5fa2',
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.hud);

    this.livesText = this.add
      .text(GAME.WIDTH - 62, 27, '', { fontFamily: GAME.FONT, fontSize: '20px', color: '#ff8ba5' })
      .setOrigin(1, 0.5)
      .setDepth(DEPTH.hud);

    this.add
      .text(GAME.WIDTH - 24, 27, '❚❚', {
        fontFamily: GAME.MONO,
        fontSize: '16px',
        color: '#ffffff',
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.hud)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => this.pauseGame());

    this.toast = this.add
      .text(GAME.WIDTH / 2, 92, '', {
        fontFamily: GAME.FONT,
        fontSize: '16px',
        color: '#ffffff',
        backgroundColor: '#0b1220cc',
        padding: { x: 14, y: 8 },
        align: 'center',
        wordWrap: { width: 620 },
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.hud)
      .setAlpha(0);

    this.refreshStats();

    this.unsubscribers.push(
      bus.on('coins:changed', () => this.refreshStats()),
      bus.on('score:changed', () => this.refreshStats()),
      bus.on('lives:changed', () => this.refreshStats()),
      bus.on('toast', ({ text }) => this.showToast(text)),
      bus.on('tuning:toggled', ({ open }) => {
        // The toast sits where the tuning panel opens: keep it out of the way.
        this.tuningOpen = open;
        if (open) {
          this.tweens.killTweensOf(this.toast);
          this.toast.setAlpha(0);
        }
      }),
      bus.on('shards:changed', () => this.refreshStats(true)),
      bus.on('phase:changed', ({ phase }) => this.setPhase(phase, true)),
      bus.on('dash:changed', ({ ready }) => this.dashText?.setAlpha(ready ? 1 : 0.25)),
    );

    if (data.respawn) {
      const deaths = session.deaths;
      this.time.delayedCall(250, () =>
        this.showToast(
          session.checkpoint
            ? `Signal restored at the relay beacon.  (deaths: ${deaths})`
            : `Signal restored.  (deaths: ${deaths})`,
        ),
      );
    } else if (level?.hint) {
      this.time.delayedCall(400, () => this.showToast(level.hint ?? ''));
    }

    if (typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches) {
      this.touch = new TouchControls(this);
    }

    this.events.once('shutdown', () => {
      this.unsubscribers.forEach((off) => off());
      this.unsubscribers = [];
      this.touch?.destroy();
      this.touch = undefined;
    });
  }

  override update(): void {
    this.timerText?.setText(formatTime(session.elapsedMs));
  }

  private setPhase(phase: Phase, animate: boolean): void {
    if (!this.phaseChip || !this.phaseText) return;
    this.phaseChip.setFillStyle(phase === 0 ? PHASE_COLORS.a : PHASE_COLORS.b, 0.92);
    this.phaseText.setText(phase === 0 ? 'PHASE A · X' : 'PHASE B · X');
    if (animate) {
      this.tweens.add({
        targets: [this.phaseChip, this.phaseText],
        scale: 1.15,
        duration: 80,
        yoyo: true,
      });
    }
  }

  private refreshStats(pulseShards = false): void {
    if (this.shardsText) {
      const found = session.shards.size;
      this.shardsText.setText('◆'.repeat(found) + '◇'.repeat(Math.max(0, this.shardTotal - found)));
      if (pulseShards) {
        this.tweens.add({ targets: this.shardsText, scale: 1.35, duration: 120, yoyo: true });
      }
    }
    this.coinsText.setText(`${gameState.coins}`);
    this.scoreText.setText(`SCORE ${gameState.score}`);
    const filled = '♥'.repeat(gameState.lives);
    const empty = '♡'.repeat(Math.max(0, 3 - gameState.lives));
    this.livesText.setText(filled + empty);
  }

  private showToast(text: string): void {
    if (this.tuningOpen) return;
    this.tweens.killTweensOf(this.toast);
    // A newer toast cancels the older one's fade-out, or it would vanish early.
    this.toastTimer?.remove(false);
    this.toastTimer = undefined;
    this.toast.setText(text).setAlpha(0);

    this.tweens.add({
      targets: this.toast,
      alpha: 1,
      duration: 180,
      onComplete: () => {
        this.toastTimer = this.time.delayedCall(4200, () => {
          this.tweens.add({ targets: this.toast, alpha: 0, duration: 400 });
        });
      },
    });
  }

  private pauseGame(): void {
    if (this.scene.isPaused(SCENES.GAME)) return;
    (this.scene.get(SCENES.GAME) as GameScene).requestPause();
  }
}
