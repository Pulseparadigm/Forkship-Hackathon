import Phaser from 'phaser';
import { GAME, SCENES } from '@/config/game';
import { loadTuningOverrides } from '@/config/physics';
import { resolveTheme } from '@/config/theme';
import { registerAnimations } from '@/core/animations';
import { createBackground } from '@/core/background';
import { createGameTextures } from '@/core/textures';
import { PLAYER_SPEC } from '@/content/player';
import { save } from '@/systems/SaveManager';
import { unlockAudio } from '@/core/sfx';
import { CONFIRM_KEYS, bindMuteKey, onKeys, onMenuKeys } from '@/ui/menuKeys';

/**
 * Boot: build the generated art and restore tuning, then move on.
 * Nothing is drawn here — this scene exists so the rest of the game can assume
 * textures already exist. Animations are registered at the end of preload, so
 * custom spritesheets have loaded by then.
 */
export class BootScene extends Phaser.Scene {
  constructor() {
    super(SCENES.BOOT);
  }

  create(): void {
    // Stop arrows/Space from scrolling the page. Phaser applies captures after
    // it has dispatched the key, so scenes still receive these keys.
    this.input.keyboard?.addCapture('UP,DOWN,LEFT,RIGHT,SPACE');
    loadTuningOverrides();
    createGameTextures(this);
    this.scene.start(SCENES.PRELOAD);
  }
}

/**
 * Preload: the place to load external files.
 *
 * The starter has none, so this scene is instant. It is still here because
 * every workshop participant eventually adds a sprite, and this is where it
 * goes. See docs/CHARACTERS.md for the full draw → export → load walkthrough.
 */
export class PreloadScene extends Phaser.Scene {
  constructor() {
    super(SCENES.PRELOAD);
  }

  preload(): void {
    // Ready-made examples live in public/assets/demo-*.png. Uncomment to try
    // them before drawing your own (see docs/CHARACTERS.md).
    // this.load.spritesheet('demo-hero', 'assets/demo-hero.png', {
    //   frameWidth: 32,
    //   frameHeight: 32,
    // });
    // this.load.image('demo-npc', 'assets/demo-npc.png');
    // this.load.spritesheet('demo-enemy', 'assets/demo-enemy.png', {
    //   frameWidth: 32,
    //   frameHeight: 32,
    // });
    //
    // Your hero: an 8-frame strip, 32×32 per frame (256×32 total).
    // this.load.spritesheet('my-hero', 'assets/hero.png', {
    //   frameWidth: 32,
    //   frameHeight: 32,
    // });
    //
    // NPC or single sprite: a 32×32 PNG with a transparent background.
    // this.load.image('npc-smith', 'assets/npc-smith.png');
    //
    // Then point `PLAYER_SPEC.texture` (src/content/player.ts) or the level
    // object's `"texture"` at the new key.
  }

  create(): void {
    // Animations are registered *after* preload, so a custom hero sheet is
    // guaranteed to exist when the animation frames are resolved.
    registerAnimations(this, PLAYER_SPEC);
    this.scene.start(SCENES.TITLE);
  }
}

export class TitleScene extends Phaser.Scene {
  private resetArmed = false;
  private footer!: Phaser.GameObjects.Text;

  constructor() {
    super(SCENES.TITLE);
  }

  create(): void {
    // Reused scene instance: a half-armed reset from a previous visit must not
    // survive, or a single R would erase progress without confirmation.
    this.resetArmed = false;
    const theme = resolveTheme('static');
    createBackground(this, theme, GAME.WIDTH);

    const centerX = GAME.WIDTH / 2;
    this.input.keyboard?.on('keydown', () => unlockAudio());
    this.input.on('pointerdown', () => unlockAudio());

    // Chromatic-aberration title: two offset ghost copies in the phase colours
    // jitter now and then, like a signal that is not quite locked.
    const titleStyle = {
      fontFamily: GAME.FONT,
      fontSize: '72px',
      fontStyle: 'bold',
      color: '#ffffff',
      stroke: '#1b2430',
      strokeThickness: 10,
    };
    this.add
      .text(centerX, 150, 'DECODIFY', titleStyle)
      .setOrigin(0.5)
      .setShadow(0, 6, '#00000055', 12);
    const ghost = (color: string) =>
      this.add
        .text(centerX, 150, 'DECODIFY', { ...titleStyle, color, strokeThickness: 0 })
        .setOrigin(0.5)
        .setAlpha(0.55)
        .setBlendMode(Phaser.BlendModes.ADD);
    const ghostA = ghost('#5ff3ff');
    const ghostB = ghost('#ff5fa2');
    this.time.addEvent({
      delay: 90,
      loop: true,
      callback: () => {
        const glitch = Math.random() < 0.12 ? 12 : 4;
        ghostA.setX(centerX - glitch + Math.random() * 2);
        ghostB.setX(centerX + glitch - Math.random() * 2);
      },
    });

    this.add
      .text(centerX, 214, 'decode the static', {
        fontFamily: GAME.MONO,
        fontSize: '20px',
        color: '#7ef2d0',
      })
      .setOrigin(0.5);

    const hero = this.add.sprite(centerX, 300, PLAYER_SPEC.texture, 0).setScale(3);
    hero.play('player-run');
    this.tweens.add({
      targets: hero,
      y: 284,
      duration: 420,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });

    this.add
      .text(centerX, 392, 'Press ENTER or tap to play', {
        fontFamily: GAME.FONT,
        fontSize: '24px',
        color: '#ffd166',
      })
      .setOrigin(0.5)
      .setShadow(0, 3, '#00000066', 6);

    this.add
      .text(
        centerX,
        444,
        'A/D ← →  move    SPACE  jump    C/SHIFT  dash    X  phase shift    ESC  pause    M  mute',
        {
          fontFamily: GAME.MONO,
          fontSize: '13px',
          color: '#dbe7ff',
        },
      )
      .setOrigin(0.5);

    this.footer = this.add
      .text(centerX, GAME.HEIGHT - 28, 'Pix the decoder · v1.0   ·   R resets saved progress', {
        fontFamily: GAME.MONO,
        fontSize: '12px',
        color: '#c9d6e8',
      })
      .setOrigin(0.5);

    onMenuKeys(this, CONFIRM_KEYS, () => this.play());
    bindMuteKey(this);
    this.input.once('pointerdown', () => this.play());
    onKeys(this, ['R'], () => this.resetProgress());
  }

  private play(): void {
    this.scene.start(SCENES.LEVEL_SELECT);
  }

  private resetProgress(): void {
    if (!this.resetArmed) {
      this.resetArmed = true;
      this.footer.setText('Press R again to erase saved progress').setColor('#ffb4b4');
      this.time.delayedCall(2500, () => {
        this.resetArmed = false;
        this.footer
          .setText('Pix the decoder · v1.0   ·   R resets saved progress')
          .setColor('#c9d6e8');
      });
      return;
    }

    save.reset();
    this.resetArmed = false;
    this.footer.setText('Progress erased.').setColor('#b7f0c8');
  }
}
