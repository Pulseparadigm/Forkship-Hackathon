import Phaser from 'phaser';
import { DEPTH, GAME, SCENES } from '@/config/game';
import { bus } from '@/core/EventBus';
import { getLevel, nextLevel } from '@/levels/worlds';
import { gameState } from '@/systems/GameState';
import { formatTime } from '@/systems/LevelSession';
import { save } from '@/systems/SaveManager';
import { Button } from '@/ui/Button';
import { bindMuteKey, onMenuKeys } from '@/ui/menuKeys';
import type { RunResult } from '@/types';

/** End-of-level / game-over screen. */
export class ResultScene extends Phaser.Scene {
  private result!: RunResult;

  constructor() {
    super(SCENES.RESULT);
  }

  create(data: RunResult): void {
    this.result = data;
    const complete = data.outcome === 'complete';
    const level = getLevel(data.levelId);
    const next = nextLevel(data.levelId);
    const best = save.bestFor(data.levelId);

    this.add
      .rectangle(0, 0, GAME.WIDTH, GAME.HEIGHT, complete ? 0x10251c : 0x26141a, 0.92)
      .setOrigin(0)
      .setDepth(DEPTH.background);

    this.add
      .text(GAME.WIDTH / 2, 96, complete ? 'SIGNAL RESTORED' : 'SIGNAL LOST', {
        fontFamily: GAME.FONT,
        fontSize: '54px',
        fontStyle: 'bold',
        color: complete ? '#b7f0c8' : '#ffb4b4',
        stroke: '#0b1220',
        strokeThickness: 8,
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    this.add
      .text(GAME.WIDTH / 2, 150, level?.name ?? data.levelId, {
        fontFamily: GAME.FONT,
        fontSize: '20px',
        color: '#eaf3ff',
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    const shardTotal = data.shardTotal ?? 0;
    const shards = data.shards ?? 0;
    const lines = [
      `Time              ${formatTime(data.timeMs ?? 0)}`,
      ...(shardTotal > 0
        ? [`Cipher shards     ${'◆'.repeat(shards)}${'◇'.repeat(Math.max(0, shardTotal - shards))}`]
        : []),
      `Coins collected   ${data.coins}`,
      data.levelScore !== undefined && data.levelScore !== data.score
        ? `Score             ${data.levelScore}   (run total ${data.score})`
        : `Score             ${data.score}`,
      complete ? `Lives remaining   ${data.lives}` : `Deaths            ${data.deaths ?? 0}`,
    ];

    // The story: each level's cipher line is decoded only with every shard.
    if (complete && level?.cipher && shardTotal > 0) {
      const decoded = shards >= shardTotal;
      const text = decoded
        ? `DECODED  ·  "${level.cipher}"`
        : `ENCRYPTED  ·  ${scramble(level.cipher)}   (find all ${shardTotal} shards)`;
      const message = this.add
        .text(GAME.WIDTH / 2, 196, text, {
          fontFamily: GAME.MONO,
          fontSize: decoded ? '15px' : '13px',
          color: decoded ? '#7ef2d0' : '#7d8ea6',
          align: 'center',
          wordWrap: { width: GAME.WIDTH - 120 },
        })
        .setOrigin(0.5, 0.5)
        .setDepth(DEPTH.overlay);
      if (decoded) {
        message.setAlpha(0);
        this.tweens.add({ targets: message, alpha: 1, duration: 900, delay: 300 });
      }
    }

    this.add
      .text(GAME.WIDTH / 2, 226, lines.join('\n'), {
        fontFamily: GAME.MONO,
        fontSize: '15px',
        color: '#dbe7ff',
        align: 'left',
        lineSpacing: 5,
      })
      .setOrigin(0.5, 0)
      .setDepth(DEPTH.overlay);

    if (complete && best) {
      const bestTime = best.timeMs ? `  ·  ${formatTime(best.timeMs)}` : '';
      this.add
        .text(
          GAME.WIDTH / 2,
          358,
          `best on this level   ${best.coins} coins  ·  ${best.score} pts${bestTime}`,
          {
            fontFamily: GAME.MONO,
            fontSize: '13px',
            color: '#9fb4cc',
          },
        )
        .setOrigin(0.5)
        .setDepth(DEPTH.overlay);
    }

    if (complete && next) {
      new Button(this, GAME.WIDTH / 2, 414, `Next: ${next.name}`, {
        primary: true,
        onClick: () => this.startNext(next.id),
      });
      new Button(this, GAME.WIDTH / 2, 468, 'Retry this level', { onClick: () => this.retry() });
    } else {
      new Button(this, GAME.WIDTH / 2, 414, complete ? 'Back to level select' : 'Try again', {
        primary: !complete,
        onClick: () => (complete ? this.toSelect() : this.retry()),
      });
      new Button(this, GAME.WIDTH / 2, 468, 'Level select', { onClick: () => this.toSelect() });
    }

    this.add
      .text(
        GAME.WIDTH / 2,
        GAME.HEIGHT - 26,
        complete && next
          ? 'ENTER  next      R  retry      ESC  level select'
          : 'ENTER / ESC  level select      R  retry',
        { fontFamily: GAME.MONO, fontSize: '12px', color: '#c9d6e8' },
      )
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    // Auto-repeat is ignored: a key still held as the level ended must not
    // skip straight past the results.
    onMenuKeys(this, ['ENTER'], () =>
      complete && next ? this.startNext(next.id) : this.toSelect(),
    );
    onMenuKeys(this, ['ESC'], () => this.toSelect());
    onMenuKeys(this, ['R'], () => this.retry());
    bindMuteKey(this);
  }

  private startNext(levelId: string): void {
    gameState.startLevel(levelId);
    this.scene.start(SCENES.GAME, { levelId });
  }

  private retry(): void {
    gameState.startRun(this.result.levelId);
    this.scene.start(SCENES.GAME, { levelId: this.result.levelId });
  }

  private toSelect(): void {
    bus.emit('toast', { text: '' });
    gameState.reset();
    this.scene.start(SCENES.LEVEL_SELECT);
  }
}

/** Deterministic "static" version of a message: letters become glyph noise. */
function scramble(text: string): string {
  const glyphs = '▓▒░█▚▞▙▟';
  let out = '';
  for (let i = 0; i < text.length; i++) {
    const c = text[i] ?? ' ';
    out += c === ' ' ? ' ' : (glyphs[(c.charCodeAt(0) + i * 7) % glyphs.length] ?? '░');
  }
  return out;
}
