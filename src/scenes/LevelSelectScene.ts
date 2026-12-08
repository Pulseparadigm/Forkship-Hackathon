import Phaser from 'phaser';
import { GAME, SCENES } from '@/config/game';
import { resolveTheme } from '@/config/theme';
import { createBackground } from '@/core/background';
import { WORLDS, type World } from '@/levels/worlds';
import { save } from '@/systems/SaveManager';
import { gameState } from '@/systems/GameState';
import { formatTime } from '@/systems/LevelSession';
import { playSfx, unlockAudio } from '@/core/sfx';
import type { LevelDef } from '@/types';
import { CONFIRM_KEYS, bindMuteKey, onAnyKey, onKeys, onMenuKeys } from '@/ui/menuKeys';

interface Card {
  level: LevelDef;
  container: Phaser.GameObjects.Container;
  frame: Phaser.GameObjects.Rectangle;
  locked: boolean;
}

/**
 * Level select. Shows every level in the world, greys out locked ones, and
 * starts the chosen level. Progression is read from the save file.
 */
export class LevelSelectScene extends Phaser.Scene {
  private cards: Card[] = [];
  private selected = 0;

  constructor() {
    super(SCENES.LEVEL_SELECT);
  }

  create(data?: { selected?: number }): void {
    // Scene instances are reused: without this, every visit (and the `U`
    // restart) appended five more cards and kept stale, still-locked ones.
    this.cards = [];
    this.selected = data?.selected ?? 0;
    const theme = resolveTheme('static');
    createBackground(this, theme, GAME.WIDTH);

    this.add
      .text(GAME.WIDTH / 2, 50, 'Choose a Sector', {
        fontFamily: GAME.FONT,
        fontSize: '42px',
        fontStyle: 'bold',
        color: '#ffffff',
        stroke: '#1b2430',
        strokeThickness: 8,
      })
      .setOrigin(0.5);

    this.add
      .text(
        GAME.WIDTH / 2,
        90,
        'Clear a sector to unlock the next  ·  find every ◆ to decode its message',
        {
          fontFamily: GAME.FONT,
          fontSize: '16px',
          color: '#e6f0ff',
        },
      )
      .setOrigin(0.5);

    let worldIndex = 0;
    for (const world of WORLDS) {
      const top = 128 + worldIndex * 178;
      this.add
        .text(GAME.WIDTH / 2, top, world.name, {
          fontFamily: GAME.MONO,
          fontSize: '14px',
          color: '#ffe9a8',
        })
        .setOrigin(0.5);

      world.levels.forEach((level, localIndex) => {
        this.createCard(world, level, localIndex, top + 82);
      });
      worldIndex += 1;
    }

    this.add
      .text(
        GAME.WIDTH / 2,
        GAME.HEIGHT - 34,
        '← →  select        ENTER  play        1-9  quick play        U  unlock all        ESC  back',
        { fontFamily: GAME.MONO, fontSize: '13px', color: '#dbe7ff' },
      )
      .setOrigin(0.5);

    this.input.keyboard?.on('keydown', () => unlockAudio());
    // `U` restarts this scene: keep the card the player was on.
    this.select(this.selected);

    // Holding a direction scrolls through the cards.
    onKeys(this, ['LEFT', 'A'], () => this.move(-1), { repeat: true });
    onKeys(this, ['RIGHT', 'D'], () => this.move(1), { repeat: true });
    onMenuKeys(this, CONFIRM_KEYS, () => this.startSelected());
    bindMuteKey(this);
    onKeys(this, ['U'], () => {
      save.unlockAll(WORLDS.flatMap((w) => w.levels.map((l) => l.id)));
      this.scene.restart({ selected: this.selected });
    });
    onMenuKeys(this, ['ESC'], () => this.scene.start(SCENES.TITLE));
    onAnyKey(this, (event) => {
      const match = /^(?:Digit|Numpad)([1-9])$/.exec(event.code);
      if (!match) return;
      const index = Number(match[1]) - 1;
      if (index < this.cards.length) {
        this.select(index);
        this.startSelected();
      }
    });
  }

  private createCard(world: World, level: LevelDef, localIndex: number, y: number): void {
    const unlocked = save.isUnlocked(level.id);
    const width = 230;
    const height = 132;
    const gap = 28;
    const total = world.levels.length * width + (world.levels.length - 1) * gap;
    const x = GAME.WIDTH / 2 - total / 2 + width / 2 + localIndex * (width + gap);

    const frame = this.add.rectangle(0, 0, width, height, 0x16202e, 0.92).setOrigin(0.5);
    frame.setStrokeStyle(2, 0xffffff, 0.2);

    const number = this.add
      .text(0, -height / 2 + 8, level.id, {
        fontFamily: GAME.MONO,
        fontSize: '13px',
        color: '#9fb4cc',
      })
      .setOrigin(0.5, 0);

    const name = this.add
      .text(0, -18, level.name, {
        fontFamily: GAME.FONT,
        fontSize: '22px',
        color: unlocked ? '#ffffff' : '#7d8ea6',
        align: 'center',
        wordWrap: { width: width - 30 },
      })
      .setOrigin(0.5);

    const best = save.bestFor(level.id);
    const shardTotal = (level.objects ?? []).filter((o) => o.type === 'shard').length;
    const shardLine =
      shardTotal > 0
        ? `
${'◆'.repeat(best?.shards ?? 0)}${'◇'.repeat(Math.max(0, shardTotal - (best?.shards ?? 0)))}` +
          (best?.timeMs ? `  ·  ${formatTime(best.timeMs)}` : '')
        : '';
    const stats = this.add
      .text(
        0,
        20,
        (best ? `best  ${best.coins} coins  ·  ${best.score} pts` : 'not played yet') + shardLine,
        {
          fontFamily: GAME.MONO,
          fontSize: '12px',
          color: '#b9c9dd',
          align: 'center',
        },
      )
      .setOrigin(0.5);

    const badge = this.add
      .text(0, height / 2 - 16, unlocked ? 'PLAY' : 'LOCKED', {
        fontFamily: GAME.FONT,
        fontSize: '14px',
        fontStyle: 'bold',
        color: unlocked ? '#7ef2d0' : '#c98a8a',
      })
      .setOrigin(0.5);

    const container = this.add.container(x, y, [frame, number, name, stats, badge]);
    container.setSize(width, height);
    container.setInteractive({ useHandCursor: true });

    const cardIndex = this.cards.length;
    container.on('pointerover', () => this.select(cardIndex));
    container.on('pointerdown', () => {
      this.select(cardIndex);
      this.startSelected();
    });

    this.cards.push({ level, container, frame, locked: !unlocked });
  }

  private select(index: number): void {
    if (this.cards.length === 0) return;
    const next = (index + this.cards.length) % this.cards.length;
    if (next !== this.selected) playSfx('select');
    this.selected = next;
    this.cards.forEach((card, i) => {
      const active = i === this.selected;
      card.frame.setStrokeStyle(active ? 3 : 2, active ? 0xffd166 : 0xffffff, active ? 0.95 : 0.2);
      card.frame.setFillStyle(active ? 0x1f2d40 : 0x16202e, 0.94);
    });
  }

  private move(delta: number): void {
    this.select(this.selected + delta);
  }

  private startSelected(): void {
    const card = this.cards[this.selected];
    if (!card) return;

    if (card.locked) {
      this.cameras.main.shake(120, 0.004);
      return;
    }

    gameState.startRun(card.level.id);
    this.scene.start(SCENES.GAME, { levelId: card.level.id });
  }
}
