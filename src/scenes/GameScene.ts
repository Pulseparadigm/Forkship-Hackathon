import Phaser from 'phaser';
import { DEPTH, GAME, SCENES } from '@/config/game';
import { TUNING } from '@/config/physics';
import { resolveTheme } from '@/config/theme';
import { createBackground } from '@/core/background';
import { bus } from '@/core/EventBus';
import { music, playSfx, toggleMute, unlockAudio } from '@/core/sfx';
import { PHASE_COLORS, TEX } from '@/core/textures';
import { createPlayer } from '@/content/player';
import type { Checkpoint } from '@/entities/Checkpoint';
import type { Coin } from '@/entities/Coin';
import type { Enemy } from '@/entities/Enemy';
import type { MovingPlatform } from '@/entities/MovingPlatform';
import type { Npc } from '@/entities/Npc';
import type { Player } from '@/entities/Player';
import type { Shard } from '@/entities/Shard';
import type { Spring } from '@/entities/Spring';
import { getLevel, nextLevel } from '@/levels/worlds';
import { gameState } from '@/systems/GameState';
import { input } from '@/systems/InputManager';
import { session } from '@/systems/LevelSession';
import { LevelManager } from '@/systems/LevelManager';
import { save } from '@/systems/SaveManager';
import { onKeys } from '@/ui/menuKeys';
import { TuningPanel } from '@/ui/TuningPanel';
import type { LevelDef, Phase, RunResult } from '@/types';

export interface WorldGroups {
  coins: Phaser.Physics.Arcade.Group;
  shards: Phaser.Physics.Arcade.Group;
  enemies: Phaser.Physics.Arcade.Group;
  npcs: Phaser.Physics.Arcade.StaticGroup;
  springs: Phaser.Physics.Arcade.StaticGroup;
  hazards: Phaser.Physics.Arcade.StaticGroup;
  checkpoints: Phaser.Physics.Arcade.StaticGroup;
  platforms: Phaser.Physics.Arcade.Group;
}

export interface GameSceneData {
  levelId?: string;
  /** True when restarting after a death: keep checkpoint, shards, timer. */
  respawn?: boolean;
  /** True for R / "Restart level": a fresh attempt that undoes this attempt's score. */
  restart?: boolean;
}

/** How long a ↓/S press keeps the player falling through one-way platforms. */
const DROP_THROUGH_MS = 180;

/**
 * The level scene: builds the world, owns the player, and resolves every
 * interaction (collect, stomp, hurt, bounce, phase shift, finish).
 *
 * Systems live in `src/systems` so this file stays about *rules*, not plumbing.
 */
export class GameScene extends Phaser.Scene {
  groups!: WorldGroups;
  level!: LevelManager;
  player!: Player;
  levelDef!: LevelDef;
  /** How many cipher shards this level hides. */
  shardTotal = 0;
  /** Phase shifting only exists in levels that use it. */
  phaseEnabled = false;

  private finished = false;
  private dying = false;
  private tuning?: TuningPanel;
  private nextPhaseAt = 0;
  /** One-way platforms let the player through until this time (↓ / S). */
  private dropUntil = 0;
  private wasGrounded = true;
  private lastFallSpeed = 0;
  /** Colliders for each phase's blocks; only the current phase's are active. */
  private phaseColliders: [Phaser.Physics.Arcade.Collider[], Phaser.Physics.Arcade.Collider[]] = [
    [],
    [],
  ];
  /** Last-seen platform positions, so we can compute their per-frame motion. */
  private platformPrev = new Map<MovingPlatform, { x: number; y: number }>();

  constructor() {
    super(SCENES.GAME);
  }

  create(data: GameSceneData): void {
    const levelId = data.levelId ?? gameState.currentLevelId;
    const def = getLevel(levelId);
    if (!def) {
      this.scene.start(SCENES.LEVEL_SELECT);
      return;
    }

    const respawning = Boolean(data.respawn) && session.isContinuing(def.id);
    if (!respawning) session.begin(def.id);

    this.levelDef = def;
    this.finished = false;
    this.dying = false;
    this.nextPhaseAt = 0;
    this.dropUntil = 0;
    this.wasGrounded = true;
    this.lastFallSpeed = 0;
    this.platformPrev.clear();
    this.phaseColliders = [[], []];
    if (respawning) {
      // Coins picked up before a death stay picked up (see Coin / LevelSession).
      gameState.levelCoins = session.coins.size;
    } else if (data.restart && gameState.currentLevelId === def.id) {
      // R / Restart: a fresh attempt must not keep what the last one earned.
      gameState.restartLevel();
    } else {
      gameState.startLevel(def.id);
    }
    input.clearTransient();

    // A hitstop may have been cut short by a restart.
    this.physics.world.resume();
    this.physics.world.gravity.y = TUNING.gravity;

    const objects = def.objects ?? [];
    this.shardTotal = objects.filter((o) => o.type === 'shard').length;

    const theme = resolveTheme(def.theme);
    createBackground(this, theme, (def.map[0]?.length ?? 0) * GAME.TILE_SIZE);

    this.groups = {
      coins: this.physics.add.group({ allowGravity: false }),
      shards: this.physics.add.group({ allowGravity: false }),
      enemies: this.physics.add.group(),
      npcs: this.physics.add.staticGroup(),
      springs: this.physics.add.staticGroup(),
      hazards: this.physics.add.staticGroup(),
      checkpoints: this.physics.add.staticGroup(),
      platforms: this.physics.add.group({ allowGravity: false }),
    };

    const startPhase: Phase =
      respawning && session.checkpoint ? session.checkpointPhase : (def.startPhase ?? 0);

    this.level = new LevelManager(this, def);
    this.level.build(startPhase);
    this.phaseEnabled = this.level.hasPhaseBlocks || objects.some((o) => o.type === 'enemy.glitch');

    const spawn =
      respawning && session.checkpoint
        ? session.checkpoint
        : this.level.tileToWorld(def.playerStart.x, def.playerStart.y);
    this.player = createPlayer(this, spawn.x, spawn.y);

    this.setupCamera();
    this.setupCollisions();
    this.applyPhaseColliders();

    // HUD is a parallel scene so it never scrolls or fades with the camera.
    this.scene.launch(SCENES.HUD, { levelId: def.id, respawn: respawning });
    this.scene.bringToTop(SCENES.HUD);

    bus.emit('level:started', {
      levelId: def.id,
      name: def.name,
      hint: respawning ? undefined : def.hint,
      lives: gameState.lives,
      coins: gameState.coins,
      score: gameState.score,
    });

    this.bindKeys();
    unlockAudio();
    music.start();
    music.duck(false);

    this.events.once('shutdown', () => {
      this.scene.stop(SCENES.HUD);
      this.tuning?.destroy();
      this.tuning = undefined;
    });
  }

  override update(time: number, delta: number): void {
    if (!this.level || !this.player) return;

    // Live-tunable gravity.
    this.physics.world.gravity.y = TUNING.gravity;

    if (this.finished || this.dying) return;

    session.tick(delta);

    if (input.consumePhase() && this.phaseEnabled) this.tryPhaseShift(time);
    this.dropThrough();

    this.player.update(time, delta);
    this.carryRiders();
    this.landingDust();

    if (this.player.y > this.level.heightPx + 120) this.killPlayer();
  }

  /* ------------------------------------------------------------- setup */

  private setupCamera(): void {
    const cam = this.cameras.main;
    cam.setBounds(0, 0, this.level.widthPx, Math.max(this.level.heightPx, GAME.HEIGHT));
    cam.startFollow(this.player, true, 0.14, 0.14);
    cam.setDeadzone(150, 90);
    cam.fadeIn(220, 0, 0, 0);
  }

  private setupCollisions(): void {
    this.physics.add.collider(this.player, this.level.solids);
    // One-way platforms stop being solid for a moment after ↓ / S (drop-through).
    this.physics.add.collider(
      this.player,
      this.level.oneways,
      undefined,
      () => this.time.now >= this.dropUntil,
    );
    this.physics.add.collider(this.player, this.groups.platforms);

    this.physics.add.collider(this.groups.enemies, this.level.solids);
    this.physics.add.collider(this.groups.enemies, this.level.oneways);
    this.physics.add.collider(this.groups.enemies, this.groups.platforms);
    this.physics.add.collider(this.groups.enemies, this.groups.enemies);

    ([0, 1] as Phase[]).forEach((p) => {
      const blocks = this.level.phaseGroups[p];
      this.phaseColliders[p].push(
        this.physics.add.collider(this.player, blocks),
        this.physics.add.collider(this.groups.enemies, blocks),
      );
    });

    this.physics.add.overlap(this.player, this.groups.coins, (_p, object) => {
      this.handleCoin(object as Coin);
    });

    this.physics.add.overlap(this.player, this.groups.shards, (_p, object) => {
      this.handleShard(object as Shard);
    });

    this.physics.add.overlap(this.player, this.groups.enemies, (_p, object) => {
      this.handleEnemy(object as Enemy);
    });

    this.physics.add.overlap(this.player, this.groups.hazards, () => {
      this.killPlayer();
    });

    this.physics.add.overlap(this.player, this.groups.springs, (_p, object) => {
      this.handleSpring(object as Spring);
    });

    this.physics.add.overlap(this.player, this.groups.checkpoints, (_p, object) => {
      this.handleCheckpoint(object as Checkpoint);
    });

    this.physics.add.overlap(this.player, this.groups.npcs, (_p, object) => {
      (object as Npc).talk(this.time.now);
    });

    if (this.level.goal) {
      this.physics.add.overlap(this.player, this.level.goal, () => {
        this.completeLevel();
      });
    }
  }

  private bindKeys(): void {
    this.input.keyboard?.on('keydown', () => unlockAudio());
    onKeys(this, ['ESC', 'P'], () => this.pauseGame());
    onKeys(this, ['R'], () => {
      // Not during the death animation: that would undo a game over (or a
      // checkpoint respawn) with the life already spent.
      if (this.finished || this.dying) return;
      this.scene.restart({ levelId: this.levelDef.id, restart: true });
    });
    // Leaving the tab or window pauses the game instead of letting it run on
    // (or freeze mid-jump and resume without warning).
    const autoPause = () => this.pauseGame();
    this.game.events.on(Phaser.Core.Events.BLUR, autoPause);
    this.game.events.on(Phaser.Core.Events.HIDDEN, autoPause);
    this.events.once('shutdown', () => {
      this.game.events.off(Phaser.Core.Events.BLUR, autoPause);
      this.game.events.off(Phaser.Core.Events.HIDDEN, autoPause);
    });
    onKeys(this, ['M'], () => {
      const muted = toggleMute();
      bus.emit('toast', { text: muted ? 'Sound off  (M)' : 'Sound on  (M)' });
    });
    onKeys(this, ['BACKTICK'], () => {
      if (!this.tuning) this.tuning = new TuningPanel(this);
      this.tuning.toggle();
    });
  }

  /* -------------------------------------------------------- phase shift */

  /**
   * Swap which signal blocks are solid. Refused (with feedback) if the
   * incoming blocks would appear inside the player.
   */
  private tryPhaseShift(time: number): void {
    if (time < this.nextPhaseAt) return;
    const next: Phase = this.level.phase === 0 ? 1 : 0;
    const body = this.player.body;

    if (this.level.phaseOverlaps(next, body.left, body.top, body.right, body.bottom)) {
      playSfx('jammed');
      this.cameras.main.shake(90, 0.003);
      this.player.setTint(0xffffff);
      this.time.delayedCall(90, () => this.player.clearTint());
      this.nextPhaseAt = time + 150;
      return;
    }

    this.nextPhaseAt = time + TUNING.phaseCooldownMs;
    this.level.setPhase(next);
    this.applyPhaseColliders();
    playSfx('phase');

    const color = next === 0 ? PHASE_COLORS.a : PHASE_COLORS.b;
    const rgb = Phaser.Display.Color.IntegerToRGB(color);
    this.cameras.main.flash(110, rgb.r, rgb.g, rgb.b, true);
    this.ring(this.player.x, this.player.y, color);
    bus.emit('phase:changed', { phase: next });
  }

  /**
   * ↓ / S while standing on a one-way platform drops through it. Nothing
   * happens on solid ground, so holding ↓ is always safe.
   */
  private dropThrough(): void {
    if (!input.down) return;
    const body = this.player.body;
    if (!body.blocked.down) return;
    const feetY = body.bottom + 2;
    const onOneway =
      this.level.isOnewayAt(body.left + 1, feetY) || this.level.isOnewayAt(body.right - 1, feetY);
    const onSolid =
      this.level.isSolidAt(body.left + 1, feetY) || this.level.isSolidAt(body.right - 1, feetY);
    if (!onOneway || onSolid) return;
    this.dropUntil = this.time.now + DROP_THROUGH_MS;
  }

  private applyPhaseColliders(): void {
    ([0, 1] as Phase[]).forEach((p) => {
      for (const collider of this.phaseColliders[p]) collider.active = p === this.level.phase;
    });
  }

  /* ------------------------------------------------------- interaction */

  private handleCoin(coin: Coin): void {
    if (!coin.collect()) return;
    session.collectCoin(coin.key);
    gameState.addCoin();
    playSfx('coin');
    this.burst(coin.x, coin.y, 0xffd166, 6);
  }

  private handleShard(shard: Shard): void {
    if (!shard.collect()) return;
    session.collectShard(shard.key);
    gameState.addScore(250);
    playSfx('shard');
    this.burst(shard.x, shard.y, 0x7ef2d0, 16);
    this.cameras.main.flash(120, 126, 242, 208, true);
    const found = session.shards.size;
    bus.emit('shards:changed', { found, total: this.shardTotal });
    bus.emit('toast', {
      text:
        found >= this.shardTotal
          ? `Cipher complete! ${found}/${this.shardTotal}: this sector's message is decoded.`
          : `Cipher shard ${found}/${this.shardTotal}`,
    });
  }

  private handleCheckpoint(checkpoint: Checkpoint): void {
    if (!checkpoint.activate()) return;
    playSfx('checkpoint');
    this.burst(checkpoint.x, checkpoint.y - 56, 0x7ef2d0, 10);
    bus.emit('checkpoint:reached', { x: checkpoint.spawnX, y: checkpoint.spawnY });
    bus.emit('toast', { text: 'Relay beacon online: you will respawn here.' });
  }

  private handleEnemy(enemy: Enemy): void {
    if (!enemy.alive || !enemy.isTangible()) return;

    const player = this.player;
    const stomping = player.body.velocity.y > 40 && player.body.bottom <= enemy.body.top + 18;

    if (stomping) {
      enemy.kill();
      player.bounce();
      gameState.addScore(enemy.points);
      playSfx('stomp');
      this.burst(enemy.x, enemy.y, 0x9a6cff, 8);
      this.cameras.main.shake(70, 0.0035);
      this.hitstop(55);
      return;
    }

    if (!player.hurt(enemy.x, this.time.now)) return;
    this.burst(player.x, player.y, 0xff6b6b, 5);
    this.hitstop(70);
    if (!gameState.loseLife()) {
      // The last life went to a hit, not a fall: it is a death like any other,
      // so the player stops (no finishing the level or pausing with 0 lives).
      this.dying = true;
      this.player.kill();
      session.recordDeath();
      playSfx('die');
      this.time.delayedCall(780, () => this.gameOver());
    }
  }

  private handleSpring(spring: Spring): void {
    const player = this.player;
    // Only launch when not already travelling upward: avoids re-triggering.
    if (player.body.velocity.y < -50 || !spring.canTrigger()) return;
    spring.trigger();
    player.springBounce();
    playSfx('spring');
    this.burst(spring.x, spring.y - 8, 0xff8ba5, 6);
  }

  /* ------------------------------------------------------------- state */

  private killPlayer(): void {
    if (this.dying || this.finished) return;
    this.dying = true;

    this.player.kill();
    session.recordDeath();
    playSfx('die');
    const alive = gameState.loseLife();
    this.cameras.main.shake(140, 0.009);

    this.time.delayedCall(780, () => {
      if (alive) this.scene.restart({ levelId: this.levelDef.id, respawn: true });
      else this.gameOver();
    });
  }

  private gameOver(): void {
    if (this.finished) return;
    this.time.delayedCall(120, () => this.finishRun('gameover'));
  }

  private completeLevel(): void {
    if (this.finished || this.dying) return;
    this.finished = true;

    this.player.body.setVelocity(0, 0);
    this.player.body.enable = false;

    save.recordBest(this.levelDef.id, {
      coins: gameState.levelCoins,
      // This level's own score, so a best does not depend on the route taken
      // (level select vs. arriving with a run's score via "Next").
      score: gameState.levelScore,
      shards: session.shards.size,
      timeMs: Math.round(session.elapsedMs),
    });

    const next = nextLevel(this.levelDef.id);
    if (next) save.unlock(next.id);

    bus.emit('level:complete', {
      levelId: this.levelDef.id,
      coins: gameState.levelCoins,
      score: gameState.score,
      lives: gameState.lives,
    });

    playSfx('win');
    this.burst(this.player.x, this.player.y - 24, 0x7ef2d0, 18);
    this.cameras.main.flash(180, 255, 255, 255);

    this.time.delayedCall(550, () => this.finishRun('complete'));
  }

  private finishRun(outcome: RunResult['outcome']): void {
    if (this.finished && outcome === 'gameover') return;
    this.finished = true;

    const result: RunResult = {
      outcome,
      levelId: this.levelDef.id,
      // This level's coins (what its best saves), not the whole run's.
      coins: gameState.levelCoins,
      score: gameState.score,
      lives: outcome === 'gameover' ? 0 : gameState.lives,
      timeMs: session.elapsedMs,
      deaths: session.deaths,
      shards: session.shards.size,
      shardTotal: this.shardTotal,
      levelScore: gameState.levelScore,
    };

    this.scene.stop(SCENES.HUD);
    this.scene.start(SCENES.RESULT, result);
  }

  /** Pause unless a death or the level-complete sequence is playing. */
  requestPause(): void {
    this.pauseGame();
  }

  private pauseGame(): void {
    if (this.finished || this.dying || !this.scene.isActive()) return;
    this.scene.pause();
    this.scene.launch(SCENES.PAUSE, { levelId: this.levelDef.id });
  }

  /* -------------------------------------------------------- platform ride */

  /**
   * Carry whoever stands on a moving platform by its per-frame motion.
   *
   * We cannot use `platform.body.deltaX()` here: Arcade resets its delta after
   * the physics step, so by the time the scene's `update` runs it is always 0.
   * Instead we remember where each platform was last frame and move the rider
   * by the difference.
   */
  private carryRiders(): void {
    const body = this.player.body;
    const seen = new Set<MovingPlatform>();

    for (const child of this.groups.platforms.getChildren()) {
      const platform = child as MovingPlatform;
      const platformBody = platform.body;
      if (!platformBody || !platformBody.enable) continue;

      seen.add(platform);
      const prev = this.platformPrev.get(platform);
      const dx = prev ? platform.x - prev.x : 0;
      const dy = prev ? platform.y - prev.y : 0;
      this.platformPrev.set(platform, { x: platform.x, y: platform.y });
      if (dx === 0 && dy === 0) continue;

      if (!body.blocked.down) continue;
      if (Math.abs(body.bottom - platformBody.top) > 8) continue;
      if (body.right <= platformBody.left || body.left >= platformBody.right) continue;

      this.player.x += dx;
      this.player.y += dy;
    }

    for (const platform of this.platformPrev.keys()) {
      if (!seen.has(platform)) this.platformPrev.delete(platform);
    }
  }

  /* ------------------------------------------------------------ effects */

  /** A puff of dust when landing from a real fall. */
  private landingDust(): void {
    const body = this.player.body;
    const grounded = body.blocked.down;
    if (grounded && !this.wasGrounded && this.lastFallSpeed > 420) {
      const emitter = this.add.particles(this.player.x, body.bottom, TEX.particle, {
        speed: { min: 30, max: 90 },
        angle: { min: 180, max: 360 },
        lifespan: 260,
        gravityY: 200,
        scale: { start: 0.6, end: 0 },
        alpha: { start: 0.7, end: 0 },
        tint: 0xc9d6e8,
        emitting: false,
      });
      emitter.setDepth(DEPTH.effects);
      emitter.explode(6);
      this.time.delayedCall(400, () => emitter.destroy());
    }
    this.wasGrounded = grounded;
    this.lastFallSpeed = grounded ? 0 : Math.max(0, body.velocity.y);
  }

  /** Freeze physics for a few ms so hits land with weight. */
  private hitstop(ms: number): void {
    this.physics.world.pause();
    this.time.delayedCall(ms, () => this.physics.world.resume());
  }

  private ring(x: number, y: number, color: number): void {
    const ring = this.add.circle(x, y, 10).setStrokeStyle(3, color, 0.9).setDepth(DEPTH.effects);
    this.tweens.add({
      targets: ring,
      scale: 9,
      alpha: 0,
      duration: 360,
      ease: 'Cubic.easeOut',
      onComplete: () => ring.destroy(),
    });
  }

  private burst(x: number, y: number, tint: number, quantity: number): void {
    const emitter = this.add.particles(x, y, TEX.particle, {
      speed: { min: 60, max: 190 },
      angle: { min: 200, max: 340 },
      lifespan: 420,
      gravityY: 520,
      scale: { start: 0.9, end: 0 },
      alpha: { start: 1, end: 0 },
      tint,
      emitting: false,
    });
    emitter.setDepth(DEPTH.effects);
    emitter.explode(quantity);
    this.time.delayedCall(700, () => emitter.destroy());
  }
}
