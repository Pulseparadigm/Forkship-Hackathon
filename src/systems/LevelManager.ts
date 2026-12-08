import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import { resolveTheme } from '@/config/theme';
import { createEntity } from '@/core/Registry';
import { TEX } from '@/core/textures';
import { levelHeight, levelWidth, kindForChar } from '@/data/legend';
import { Spring } from '@/entities/Spring';
import { Spikes } from '@/entities/Spikes';
import { rectOverlapsGrid, tileCenter } from '@/utils/math';
import type { GameScene } from '@/scenes/GameScene';
import type { Goal } from '@/entities/Goal';
import type { LevelDef, Phase, TileKind } from '@/types';

/** The tile kind that is solid in each phase. */
const PHASE_KIND: Record<Phase, TileKind> = { 0: 'phaseA', 1: 'phaseB' };

/**
 * Turns a level definition into a playable world.
 *
 * Responsibilities:
 *  - draw tiles
 *  - build *merged* static bodies for solid and one-way runs
 *  - place objects through the entity registry
 *  - answer `isSolidAt()` for enemies and other systems
 *
 * It knows nothing about the player, HUD, or scoring.
 */
export class LevelManager {
  readonly tileSize: number;
  readonly widthTiles: number;
  readonly heightTiles: number;
  readonly widthPx: number;
  readonly heightPx: number;

  readonly solids: Phaser.Physics.Arcade.StaticGroup;
  readonly oneways: Phaser.Physics.Arcade.StaticGroup;
  /** Signal blocks: index 0 is solid in phase 0 (A), index 1 in phase 1 (B). */
  readonly phaseGroups: [Phaser.Physics.Arcade.StaticGroup, Phaser.Physics.Arcade.StaticGroup];

  goal?: Goal;
  /** The current signal phase. Change it with `setPhase`. */
  phase: Phase = 0;

  private solidGrid = new Set<string>();
  private phaseGrids: [Set<string>, Set<string>] = [new Set(), new Set()];
  private phaseImages: [Phaser.GameObjects.Image[], Phaser.GameObjects.Image[]] = [[], []];
  private spawned: Phaser.GameObjects.GameObject[] = [];

  constructor(
    private scene: GameScene,
    private def: LevelDef,
  ) {
    this.tileSize = def.tileSize ?? GAME.TILE_SIZE;
    this.widthTiles = levelWidth(def);
    this.heightTiles = levelHeight(def);
    this.widthPx = this.widthTiles * this.tileSize;
    this.heightPx = this.heightTiles * this.tileSize;

    this.solids = scene.physics.add.staticGroup();
    this.oneways = scene.physics.add.staticGroup();
    this.phaseGroups = [scene.physics.add.staticGroup(), scene.physics.add.staticGroup()];
  }

  /** True when the level contains any phase blocks at all. */
  get hasPhaseBlocks(): boolean {
    return this.phaseGrids[0].size + this.phaseGrids[1].size > 0;
  }

  build(startPhase: Phase = 0): void {
    this.phase = startPhase;
    this.buildTiles();
    this.buildBodies();
    this.spawnObjects();

    this.scene.physics.world.setBounds(0, 0, this.widthPx, this.heightPx);
    this.setPhase(startPhase, false);
  }

  /** Swap the visuals of the phase blocks. Colliders are toggled by GameScene. */
  setPhase(phase: Phase, animate = true): void {
    this.phase = phase;
    ([0, 1] as Phase[]).forEach((p) => {
      const solid = p === phase;
      const key =
        p === 0 ? (solid ? TEX.phaseA : TEX.phaseAGhost) : solid ? TEX.phaseB : TEX.phaseBGhost;
      for (const image of this.phaseImages[p]) {
        image.setTexture(key);
        if (animate && solid) {
          image.setScale(0.7);
          this.scene.tweens.add({ targets: image, scale: 1, duration: 140, ease: 'Back.easeOut' });
        }
      }
    });
  }

  /**
   * Would the given pixel rectangle overlap a block of `phase` if it became
   * solid? Used to refuse a phase shift that would crush the player.
   */
  phaseOverlaps(phase: Phase, left: number, top: number, right: number, bottom: number): boolean {
    return rectOverlapsGrid(this.phaseGrids[phase], this.tileSize, left, top, right, bottom);
  }

  /** Tile coordinates -> centre of that tile, in pixels. */
  tileToWorld(tx: number, ty: number): { x: number; y: number } {
    return { x: tileCenter(tx, this.tileSize), y: tileCenter(ty, this.tileSize) };
  }

  /** Is the tile under this world position solid? Used for ledge detection. */
  isSolidAt(px: number, py: number): boolean {
    const col = Math.floor(px / this.tileSize);
    const row = Math.floor(py / this.tileSize);
    const key = `${col},${row}`;
    return this.solidGrid.has(key) || this.phaseGrids[this.phase].has(key);
  }

  /** Is the tile under this world position a one-way platform? Used for drop-through. */
  isOnewayAt(px: number, py: number): boolean {
    const col = Math.floor(px / this.tileSize);
    const row = Math.floor(py / this.tileSize);
    return this.kindAt(col, row) === 'oneway';
  }

  private kindAt(x: number, y: number): TileKind | null {
    const row = this.def.map[y];
    if (!row) return null;
    const char = row[x] ?? '.';
    return kindForChar(this.def, char);
  }

  private buildTiles(): void {
    const circuit = resolveTheme(this.def.theme).tiles === 'circuit';
    const topTex = circuit ? TEX.tileCircuitTop : TEX.tileGrass;
    const fillTex = circuit ? TEX.tileCircuit : TEX.tileDirt;

    for (let y = 0; y < this.heightTiles; y++) {
      for (let x = 0; x < this.widthTiles; x++) {
        const kind = this.kindAt(x, y);
        if (!kind) continue;

        const px = tileCenter(x, this.tileSize);
        const py = tileCenter(y, this.tileSize);

        switch (kind) {
          case 'solid': {
            this.solidGrid.add(`${x},${y}`);
            const exposedTop = this.kindAt(x, y - 1) !== 'solid';
            this.scene.add.image(px, py, exposedTop ? topTex : fillTex).setDepth(DEPTH.tiles);
            break;
          }
          case 'oneway':
            this.scene.add.image(px, py, TEX.tileOneway).setDepth(DEPTH.oneway);
            break;
          case 'spike':
            this.spawned.push(new Spikes(this.scene, px, py));
            break;
          case 'spring':
            this.spawned.push(new Spring(this.scene, px, py));
            break;
          case 'phaseA':
          case 'phaseB': {
            const p: Phase = kind === 'phaseA' ? 0 : 1;
            this.phaseGrids[p].add(`${x},${y}`);
            this.phaseImages[p].push(
              this.scene.add.image(px, py, p === 0 ? TEX.phaseA : TEX.phaseB).setDepth(DEPTH.tiles),
            );
            break;
          }
        }
      }
    }
  }

  /**
   * One body per contiguous run of tiles, not one per tile. Fewer bodies means
   * fewer collision checks and no "catching" on seams between tiles.
   */
  private buildBodies(): void {
    for (let y = 0; y < this.heightTiles; y++) {
      this.buildRunsInRow(y, 'solid', false);
      this.buildRunsInRow(y, 'oneway', true);
      this.buildRunsInRow(y, PHASE_KIND[0], false, this.phaseGroups[0]);
      this.buildRunsInRow(y, PHASE_KIND[1], false, this.phaseGroups[1]);
    }
  }

  private buildRunsInRow(
    y: number,
    kind: TileKind,
    oneWay: boolean,
    target?: Phaser.Physics.Arcade.StaticGroup,
  ): void {
    let runStart = -1;

    const close = (endExclusive: number) => {
      if (runStart < 0) return;
      const count = endExclusive - runStart;
      const width = count * this.tileSize;
      const cx = runStart * this.tileSize + width / 2;
      const cy = y * this.tileSize + this.tileSize / 2;

      const rect = this.scene.add.rectangle(cx, cy, width, this.tileSize, 0x000000, 0);
      this.scene.physics.add.existing(rect, true);
      const body = rect.body as Phaser.Physics.Arcade.StaticBody;
      if (oneWay) {
        // Only the top face collides: jump up through it, stand on top.
        body.checkCollision.down = false;
        body.checkCollision.left = false;
        body.checkCollision.right = false;
        this.oneways.add(rect);
      } else {
        // Bodies are one per row, so a wall is a stack of bodies. A face that
        // is buried against more always-there blocks must not collide:
        // otherwise jumping while pressed into a wall hits the seam between
        // two rows as if it were a ceiling (the jump died after ~8 px).
        const covered = (cx: number, cy: number) => {
          const k = this.kindAt(cx, cy);
          return k === 'solid' || k === kind;
        };
        let below = y + 1 < this.heightTiles;
        let above = y > 0;
        for (let x = runStart; x < endExclusive; x++) {
          if (below && !covered(x, y + 1)) below = false;
          if (above && !covered(x, y - 1)) above = false;
        }
        if (below) body.checkCollision.down = false;
        if (above) body.checkCollision.up = false;
        (target ?? this.solids).add(rect);
      }
      runStart = -1;
    };

    for (let x = 0; x <= this.widthTiles; x++) {
      const matches = x < this.widthTiles && this.kindAt(x, y) === kind;
      if (matches && runStart < 0) runStart = x;
      if (!matches) close(x);
    }
  }

  private spawnObjects(): void {
    for (const spec of this.def.objects ?? []) {
      const world = {
        ...spec,
        x: tileCenter(spec.x, this.tileSize),
        y: tileCenter(spec.y, this.tileSize),
      };

      const object = createEntity(this.scene, world);
      if (!object) continue;
      this.spawned.push(object);

      if (spec.type === 'goal') this.goal = object as Goal;
    }
  }
}
