import Phaser from 'phaser';
import { seededRandom } from '@/utils/math';

/**
 * All art in the starter is **generated at runtime** with the canvas API.
 *
 * That is a deliberate choice:
 *  - no external asset downloads, no licensing questions
 *  - every pixel is replaceable — see docs/ASSETS.md
 *  - participants can read exactly how a sprite is made
 *
 * To use your own art, drop a PNG in `public/assets/` and either load it in
 * PreloadScene or replace a generator here.
 */

export const TEX = {
  hero: 'hero',
  walker: 'walker',
  npc: 'npc',
  coin: 'coin',
  goal: 'goal',
  spring: 'spring',
  spike: 'spike',
  platform: 'platform',
  particle: 'particle',
  tileGrass: 'tile-grass',
  tileDirt: 'tile-dirt',
  tileOneway: 'tile-oneway',
  tileCircuit: 'tile-circuit',
  tileCircuitTop: 'tile-circuit-top',
  phaseA: 'phase-a',
  phaseAGhost: 'phase-a-ghost',
  phaseB: 'phase-b',
  phaseBGhost: 'phase-b-ghost',
  drone: 'drone',
  glitch: 'glitch',
  shard: 'shard',
  checkpointOff: 'checkpoint-off',
  checkpointOn: 'checkpoint-on',
  laserEmitter: 'laser-emitter',
} as const;

/** Signal colours shared by tiles, HUD and effects. */
export const PHASE_COLORS = { a: 0x5ff3ff, b: 0xff5fa2 } as const;

/** The hero sheet is 8 frames of 32×32, laid out left to right. */
export const HERO_FRAME_SIZE = 32;
export const HERO_FRAME_COUNT = 8;

type Ctx = CanvasRenderingContext2D;

function makeCanvas(
  scene: Phaser.Scene,
  key: string,
  width: number,
  height: number,
  draw: (ctx: Ctx) => void,
): void {
  if (scene.textures.exists(key)) return;
  const texture = scene.textures.createCanvas(key, width, height);
  if (!texture) return;
  const ctx = texture.getContext();
  ctx.imageSmoothingEnabled = false;
  draw(ctx);
  texture.refresh();
}

function rounded(ctx: Ctx, x: number, y: number, w: number, h: number, r: number): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function circle(ctx: Ctx, x: number, y: number, r: number): void {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.closePath();
}

/* ------------------------------------------------------------------ tiles */

function drawDirt(ctx: Ctx): void {
  ctx.fillStyle = '#7a5230';
  ctx.fillRect(0, 0, 32, 32);

  // subtle banding so large ground masses do not look flat
  ctx.fillStyle = 'rgba(0, 0, 0, 0.10)';
  ctx.fillRect(0, 22, 32, 10);

  const rand = seededRandom(7);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.16)';
  for (let i = 0; i < 9; i++) {
    ctx.fillRect(Math.floor(rand() * 28), 10 + Math.floor(rand() * 20), 3, 2);
  }
  ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
  for (let i = 0; i < 5; i++) {
    ctx.fillRect(Math.floor(rand() * 28), 4 + Math.floor(rand() * 16), 2, 2);
  }

  ctx.strokeStyle = 'rgba(0, 0, 0, 0.25)';
  ctx.lineWidth = 1;
  ctx.strokeRect(0.5, 0.5, 31, 31);
}

function drawGrassTop(ctx: Ctx): void {
  drawDirt(ctx);

  ctx.fillStyle = '#4fae56';
  ctx.fillRect(0, 0, 32, 9);
  ctx.fillStyle = '#6fd272';
  ctx.fillRect(0, 0, 32, 4);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.12)';
  ctx.fillRect(0, 9, 32, 2);

  // little blades poking down into the dirt
  ctx.fillStyle = '#4fae56';
  for (let i = 0; i < 4; i++) {
    const x = 3 + i * 8;
    ctx.fillRect(x, 9, 3, 3);
    ctx.fillRect(x + 1, 12, 1, 2);
  }
}

function drawOneway(ctx: Ctx): void {
  ctx.clearRect(0, 0, 32, 32);
  ctx.fillStyle = '#c98a4b';
  ctx.fillRect(0, 6, 32, 8);
  ctx.fillStyle = '#e8ab63';
  ctx.fillRect(0, 6, 32, 3);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.18)';
  ctx.fillRect(0, 12, 32, 2);
  // a hint of support so the platform reads as solid
  ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
  ctx.fillRect(6, 14, 3, 4);
  ctx.fillRect(23, 14, 3, 4);
}

function drawSpike(ctx: Ctx): void {
  ctx.clearRect(0, 0, 32, 32);
  ctx.fillStyle = '#3d4450';
  ctx.fillRect(2, 26, 28, 5);
  ctx.fillStyle = '#c9d1d9';
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.35)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 4; i++) {
    const x = 2 + i * 7;
    ctx.beginPath();
    ctx.moveTo(x, 26);
    ctx.lineTo(x + 3.5, 12);
    ctx.lineTo(x + 7, 26);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
  for (let i = 0; i < 4; i++) {
    const x = 2 + i * 7;
    ctx.fillRect(x + 3, 16, 1, 8);
  }
}

function drawSpring(ctx: Ctx): void {
  ctx.clearRect(0, 0, 32, 32);
  // base
  ctx.fillStyle = '#4b5563';
  ctx.fillRect(3, 27, 26, 5);
  // coil
  ctx.strokeStyle = '#f59e0b';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(9, 26);
  ctx.lineTo(23, 23);
  ctx.lineTo(9, 20);
  ctx.lineTo(23, 17);
  ctx.stroke();
  // top plate
  ctx.fillStyle = '#ef476f';
  rounded(ctx, 4, 11, 24, 7, 3);
  ctx.fill();
  ctx.fillStyle = '#ff7a99';
  ctx.fillRect(6, 11, 20, 3);
}

function drawPlatform(ctx: Ctx): void {
  ctx.clearRect(0, 0, 96, 24);
  ctx.fillStyle = '#b07a3c';
  rounded(ctx, 0, 2, 96, 18, 5);
  ctx.fill();
  ctx.fillStyle = '#d79a55';
  ctx.fillRect(2, 3, 92, 5);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
  ctx.fillRect(2, 17, 92, 3);
  ctx.fillStyle = '#5d3d1c';
  [10, 48, 86].forEach((x) => {
    circle(ctx, x, 11, 2);
    ctx.fill();
  });
}

/* ------------------------------------------------------------------- items */

function drawCoin(ctx: Ctx): void {
  ctx.clearRect(0, 0, 24, 24);
  circle(ctx, 12, 12, 10);
  ctx.fillStyle = '#c98a12';
  ctx.fill();
  circle(ctx, 12, 12, 8);
  ctx.fillStyle = '#ffd166';
  ctx.fill();
  circle(ctx, 12, 12, 5);
  ctx.fillStyle = '#f2b632';
  ctx.fill();
  ctx.fillStyle = '#fff3c4';
  ctx.beginPath();
  ctx.arc(9, 8, 3, Math.PI * 0.9, Math.PI * 1.7);
  ctx.strokeStyle = '#fff3c4';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#b8790a';
  ctx.fillRect(11, 7, 2, 10);
}

function drawGoal(ctx: Ctx): void {
  ctx.clearRect(0, 0, 32, 96);
  // pole
  ctx.fillStyle = '#b9c2cc';
  ctx.fillRect(13, 6, 6, 90);
  ctx.fillStyle = '#e8eef4';
  ctx.fillRect(13, 6, 2, 90);
  // ball on top
  circle(ctx, 16, 6, 4);
  ctx.fillStyle = '#ffd166';
  ctx.fill();
  // flag
  ctx.fillStyle = '#ef476f';
  ctx.beginPath();
  ctx.moveTo(19, 10);
  ctx.lineTo(31, 18);
  ctx.lineTo(19, 26);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#ff8ba5';
  ctx.beginPath();
  ctx.moveTo(19, 10);
  ctx.lineTo(26, 14);
  ctx.lineTo(19, 18);
  ctx.closePath();
  ctx.fill();
}

function drawNpc(ctx: Ctx): void {
  ctx.clearRect(0, 0, 32, 32);
  // antenna
  ctx.strokeStyle = '#9fb4cc';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(16, 7);
  ctx.lineTo(16, 3);
  ctx.stroke();
  circle(ctx, 16, 3, 2);
  ctx.fillStyle = '#ffd166';
  ctx.fill();
  // body
  ctx.fillStyle = '#5aa9f2';
  rounded(ctx, 7, 7, 18, 20, 7);
  ctx.fill();
  ctx.fillStyle = '#8ac6ff';
  rounded(ctx, 9, 8, 14, 8, 5);
  ctx.fill();
  // visor
  ctx.fillStyle = '#122030';
  rounded(ctx, 9, 14, 14, 7, 3);
  ctx.fill();
  ctx.fillStyle = '#7ef2d0';
  circle(ctx, 13, 17, 1.6);
  ctx.fill();
  circle(ctx, 19, 17, 1.6);
  ctx.fill();
  // feet
  ctx.fillStyle = '#2f5f8f';
  rounded(ctx, 8, 26, 6, 4, 2);
  ctx.fill();
  rounded(ctx, 18, 26, 6, 4, 2);
  ctx.fill();
}

function drawWalker(ctx: Ctx): void {
  // two 32×32 frames side by side
  ctx.clearRect(0, 0, 64, 32);
  const frame = (ox: number, squash: number, footShift: number) => {
    const h = 18 + squash;
    const top = 30 - h;
    ctx.fillStyle = '#8f5cf7';
    rounded(ctx, ox + 6, top, 20, h, 8);
    ctx.fill();
    ctx.fillStyle = '#b58bff';
    rounded(ctx, ox + 8, top + 2, 16, 7, 5);
    ctx.fill();

    // eyes
    ctx.fillStyle = '#ffffff';
    circle(ctx, ox + 12, top + 8, 3);
    ctx.fill();
    circle(ctx, ox + 20, top + 8, 3);
    ctx.fill();
    ctx.fillStyle = '#241a12';
    circle(ctx, ox + 12.8, top + 8.4, 1.4);
    ctx.fill();
    circle(ctx, ox + 20.8, top + 8.4, 1.4);
    ctx.fill();

    // feet
    ctx.fillStyle = '#4a2f99';
    rounded(ctx, ox + 7 + footShift, 27, 7, 4, 2);
    ctx.fill();
    rounded(ctx, ox + 18 - footShift, 27, 7, 4, 2);
    ctx.fill();
  };
  frame(0, 0, 1);
  frame(32, 2, -1);
}

function drawHero(ctx: Ctx): void {
  // Pix, the decoder: a cyan courier-bot with a signal-pink band and antenna.
  const ink = '#0d1530';
  const body = '#5fd3ff';
  const bodyDark = '#2f8fd0';
  const scarf = '#ff5fa2';
  const shoe = '#24304f';

  const drawFrame = (index: number) => {
    const ox = index * HERO_FRAME_SIZE;
    ctx.save();
    ctx.clearRect(ox, 0, 32, 32);

    const isRun = index >= 1 && index <= 4;
    const phase = isRun ? index - 1 : 0;
    const bob = isRun && phase % 2 === 1 ? 1 : 0;
    const hurt = index === 7;

    let footA = 26;
    let footB = 26;
    let offA = -6;
    let offB = 2;

    if (isRun) {
      const swing = [0, 2, 0, -2][phase] ?? 0;
      const lift = [0, 1, 0, 1][phase] ?? 0;
      offA = -6 + swing;
      offB = 2 - swing;
      footA = 26 - lift;
      footB = 26 - (1 - lift);
    } else if (index === 5) {
      // jump: feet tucked
      footA = 24;
      footB = 24;
      offA = -5;
      offB = 1;
    } else if (index === 6) {
      // fall: feet spread
      offA = -8;
      offB = 4;
    } else if (hurt) {
      footA = 25;
      footB = 25;
      offA = -8;
      offB = 4;
    }

    // shoes
    ctx.fillStyle = shoe;
    rounded(ctx, ox + 16 + offA, footA, 6, 4, 2);
    ctx.fill();
    rounded(ctx, ox + 16 + offB, footB, 6, 4, 2);
    ctx.fill();

    // antenna with a signal bulb
    ctx.fillStyle = '#8ea0c8';
    ctx.fillRect(ox + 15, 2 + bob, 2, 6);
    ctx.fillStyle = hurt ? '#ff4f6d' : '#7ef2d0';
    circle(ctx, ox + 16, 2.5 + bob, 2);
    ctx.fill();

    // body
    ctx.fillStyle = body;
    rounded(ctx, ox + 8, 7 + bob, 16, 20, 7);
    ctx.fill();
    ctx.fillStyle = bodyDark;
    rounded(ctx, ox + 8, 21 + bob, 16, 6, 5);
    ctx.fill();

    // scarf
    ctx.fillStyle = scarf;
    rounded(ctx, ox + 8, 16 + bob, 16, 4, 2);
    ctx.fill();
    ctx.fillRect(ox + 21, 18 + bob, 5, 3);

    // visor behind the eyes
    ctx.fillStyle = '#0d1530';
    rounded(ctx, ox + 9, 9 + bob, 15, 7, 3);
    ctx.fill();

    // eyes
    ctx.fillStyle = '#ffffff';
    circle(ctx, ox + 13, 12.5 + bob, 2.9);
    ctx.fill();
    circle(ctx, ox + 20, 12.5 + bob, 2.9);
    ctx.fill();

    if (hurt) {
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.4;
      [13, 20].forEach((x) => {
        ctx.beginPath();
        ctx.moveTo(ox + x - 1.6, 11 + bob);
        ctx.lineTo(ox + x + 1.6, 14.2 + bob);
        ctx.moveTo(ox + x + 1.6, 11 + bob);
        ctx.lineTo(ox + x - 1.6, 14.2 + bob);
        ctx.stroke();
      });
    } else {
      ctx.fillStyle = ink;
      circle(ctx, ox + 14, 13.2 + bob, 1.3);
      ctx.fill();
      circle(ctx, ox + 21, 13.2 + bob, 1.3);
      ctx.fill();
    }

    // arms
    ctx.fillStyle = body;
    if (index === 5) {
      rounded(ctx, ox + 5, 10 + bob, 4, 8, 2);
      ctx.fill();
    } else {
      rounded(ctx, ox + 5, 15 + bob, 4, 7, 2);
      ctx.fill();
      rounded(ctx, ox + 23, 15 + bob, 4, 7, 2);
      ctx.fill();
    }

    // outline
    ctx.strokeStyle = 'rgba(36, 26, 18, 0.55)';
    ctx.lineWidth = 1;
    rounded(ctx, ox + 8, 7 + bob, 16, 20, 7);
    ctx.stroke();

    ctx.restore();
  };

  for (let i = 0; i < HERO_FRAME_COUNT; i++) drawFrame(i);
}

/* ---------------------------------------------------------- signal world */

function drawCircuit(ctx: Ctx): void {
  ctx.fillStyle = '#1b2547';
  ctx.fillRect(0, 0, 32, 32);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
  ctx.fillRect(0, 22, 32, 10);
  // traces
  ctx.strokeStyle = 'rgba(95, 243, 255, 0.22)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(4, 32);
  ctx.lineTo(4, 20);
  ctx.lineTo(14, 20);
  ctx.lineTo(14, 8);
  ctx.moveTo(32, 14);
  ctx.lineTo(22, 14);
  ctx.lineTo(22, 28);
  ctx.stroke();
  ctx.fillStyle = 'rgba(95, 243, 255, 0.35)';
  ctx.fillRect(12, 6, 4, 4);
  ctx.fillRect(20, 26, 4, 4);
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.35)';
  ctx.lineWidth = 1;
  ctx.strokeRect(0.5, 0.5, 31, 31);
}

function drawCircuitTop(ctx: Ctx): void {
  drawCircuit(ctx);
  ctx.fillStyle = '#3a4f8f';
  ctx.fillRect(0, 0, 32, 7);
  ctx.fillStyle = '#5ff3ff';
  ctx.fillRect(0, 0, 32, 2);
  ctx.fillStyle = 'rgba(95, 243, 255, 0.5)';
  for (let x = 2; x < 32; x += 8) ctx.fillRect(x, 3, 4, 2);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
  ctx.fillRect(0, 7, 32, 2);
}

function drawPhaseBlock(ctx: Ctx, color: string, glow: string, solid: boolean): void {
  ctx.clearRect(0, 0, 32, 32);
  if (solid) {
    ctx.fillStyle = color;
    ctx.fillRect(1, 1, 30, 30);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.fillRect(1, 1, 30, 4);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
    ctx.fillRect(1, 26, 30, 5);
    // a little "data" glyph in the middle
    ctx.fillStyle = 'rgba(10, 16, 36, 0.55)';
    ctx.fillRect(9, 11, 4, 10);
    ctx.fillRect(15, 11, 8, 4);
    ctx.fillRect(15, 17, 8, 4);
    ctx.strokeStyle = glow;
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, 30, 30);
  } else {
    // ghost: dashed outline only
    ctx.strokeStyle = color;
    ctx.globalAlpha = 0.55;
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 4]);
    ctx.strokeRect(2, 2, 28, 28);
    ctx.setLineDash([]);
    ctx.globalAlpha = 0.12;
    ctx.fillStyle = color;
    ctx.fillRect(2, 2, 28, 28);
    ctx.globalAlpha = 1;
  }
}

function drawDrone(ctx: Ctx): void {
  ctx.clearRect(0, 0, 64, 32);
  const frame = (ox: number, rotor: number) => {
    // rotors
    ctx.fillStyle = 'rgba(220, 235, 255, 0.85)';
    ctx.fillRect(ox + 4 - rotor, 4, 10 + rotor * 2, 2);
    ctx.fillRect(ox + 18 - rotor, 4, 10 + rotor * 2, 2);
    ctx.fillStyle = '#5d6b8a';
    ctx.fillRect(ox + 8, 6, 2, 5);
    ctx.fillRect(ox + 22, 6, 2, 5);
    // body
    ctx.fillStyle = '#ffb347';
    rounded(ctx, ox + 5, 10, 22, 14, 6);
    ctx.fill();
    ctx.fillStyle = '#ffd38a';
    rounded(ctx, ox + 7, 11, 18, 5, 3);
    ctx.fill();
    // eye
    ctx.fillStyle = '#1a1020';
    rounded(ctx, ox + 10, 15, 12, 6, 3);
    ctx.fill();
    ctx.fillStyle = '#ff4f6d';
    circle(ctx, ox + 16 + (rotor ? 2 : -2), 18, 2);
    ctx.fill();
    // antenna spike underneath
    ctx.fillStyle = '#c46a1c';
    ctx.beginPath();
    ctx.moveTo(ox + 13, 24);
    ctx.lineTo(ox + 16, 30);
    ctx.lineTo(ox + 19, 24);
    ctx.closePath();
    ctx.fill();
  };
  frame(0, 0);
  frame(32, 2);
}

function drawGlitch(ctx: Ctx): void {
  ctx.clearRect(0, 0, 64, 32);
  const frame = (ox: number, shift: number) => {
    // jagged block body made of offset slices
    const slices = [
      [8, 6, 18],
      [6 + shift, 10, 20],
      [7, 14, 19],
      [5 - shift, 18, 22],
      [7, 22, 19],
    ];
    ctx.fillStyle = '#f4f8ff';
    for (const [x, y, w] of slices) ctx.fillRect(ox + x, y, w, 4);
    ctx.fillStyle = '#c9d6e8';
    ctx.fillRect(ox + 7, 26, 18, 3);
    // scanline
    ctx.fillStyle = 'rgba(0, 0, 0, 0.18)';
    ctx.fillRect(ox + 5, 13 + shift, 23, 1);
    // single angry eye
    ctx.fillStyle = '#10142a';
    ctx.fillRect(ox + 12, 12, 9, 6);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(ox + 15 + shift, 14, 3, 3);
    // feet
    ctx.fillStyle = '#10142a';
    ctx.fillRect(ox + 8 + shift, 29, 5, 3);
    ctx.fillRect(ox + 19 - shift, 29, 5, 3);
  };
  frame(0, 1);
  frame(32, -1);
}

function drawShard(ctx: Ctx): void {
  ctx.clearRect(0, 0, 24, 28);
  ctx.fillStyle = '#7ef2d0';
  ctx.beginPath();
  ctx.moveTo(12, 1);
  ctx.lineTo(22, 12);
  ctx.lineTo(12, 27);
  ctx.lineTo(2, 12);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#d6fff3';
  ctx.beginPath();
  ctx.moveTo(12, 1);
  ctx.lineTo(16, 12);
  ctx.lineTo(12, 18);
  ctx.lineTo(7, 12);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#1f7f6c';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(12, 1);
  ctx.lineTo(22, 12);
  ctx.lineTo(12, 27);
  ctx.lineTo(2, 12);
  ctx.closePath();
  ctx.stroke();
}

function drawCheckpoint(ctx: Ctx, on: boolean): void {
  ctx.clearRect(0, 0, 32, 64);
  // base
  ctx.fillStyle = '#3a4566';
  rounded(ctx, 6, 54, 20, 10, 3);
  ctx.fill();
  // mast
  ctx.fillStyle = '#8ea0c8';
  ctx.fillRect(14, 14, 4, 42);
  ctx.fillStyle = '#c9d6ff';
  ctx.fillRect(14, 14, 1, 42);
  // dish
  ctx.fillStyle = on ? '#7ef2d0' : '#5d6b8a';
  ctx.beginPath();
  ctx.arc(16, 16, 10, Math.PI, Math.PI * 2);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = on ? '#ffffff' : '#9aa6c4';
  circle(ctx, 16, 8, 3);
  ctx.fill();
  if (on) {
    ctx.strokeStyle = 'rgba(126, 242, 208, 0.8)';
    ctx.lineWidth = 2;
    [8, 13].forEach((r) => {
      ctx.beginPath();
      ctx.arc(16, 8, r, Math.PI * 1.2, Math.PI * 1.8);
      ctx.stroke();
    });
  }
}

function drawLaserEmitter(ctx: Ctx): void {
  ctx.clearRect(0, 0, 32, 16);
  ctx.fillStyle = '#3a4566';
  rounded(ctx, 4, 0, 24, 12, 3);
  ctx.fill();
  ctx.fillStyle = '#ff4f6d';
  ctx.fillRect(12, 10, 8, 6);
  ctx.fillStyle = '#ffd0da';
  ctx.fillRect(14, 12, 4, 4);
}

/* ------------------------------------------------------------------- entry */

export function createGameTextures(scene: Phaser.Scene): void {
  makeCanvas(scene, TEX.tileDirt, 32, 32, drawDirt);
  makeCanvas(scene, TEX.tileGrass, 32, 32, drawGrassTop);
  makeCanvas(scene, TEX.tileOneway, 32, 32, drawOneway);
  makeCanvas(scene, TEX.spike, 32, 32, drawSpike);
  makeCanvas(scene, TEX.spring, 32, 32, drawSpring);
  makeCanvas(scene, TEX.platform, 96, 24, drawPlatform);
  makeCanvas(scene, TEX.coin, 24, 24, drawCoin);
  makeCanvas(scene, TEX.goal, 32, 96, drawGoal);
  makeCanvas(scene, TEX.npc, 32, 32, drawNpc);
  makeCanvas(scene, TEX.walker, 64, 32, drawWalker);
  makeCanvas(scene, TEX.tileCircuit, 32, 32, drawCircuit);
  makeCanvas(scene, TEX.tileCircuitTop, 32, 32, drawCircuitTop);
  makeCanvas(scene, TEX.phaseA, 32, 32, (c) => drawPhaseBlock(c, '#5ff3ff', '#d8fdff', true));
  makeCanvas(scene, TEX.phaseAGhost, 32, 32, (c) => drawPhaseBlock(c, '#5ff3ff', '#d8fdff', false));
  makeCanvas(scene, TEX.phaseB, 32, 32, (c) => drawPhaseBlock(c, '#ff5fa2', '#ffd6e8', true));
  makeCanvas(scene, TEX.phaseBGhost, 32, 32, (c) => drawPhaseBlock(c, '#ff5fa2', '#ffd6e8', false));
  makeCanvas(scene, TEX.drone, 64, 32, drawDrone);
  makeCanvas(scene, TEX.glitch, 64, 32, drawGlitch);
  makeCanvas(scene, TEX.shard, 24, 28, drawShard);
  makeCanvas(scene, TEX.checkpointOff, 32, 64, (c) => drawCheckpoint(c, false));
  makeCanvas(scene, TEX.checkpointOn, 32, 64, (c) => drawCheckpoint(c, true));
  makeCanvas(scene, TEX.laserEmitter, 32, 16, drawLaserEmitter);
  makeCanvas(scene, TEX.particle, 8, 8, (ctx) => {
    circle(ctx, 4, 4, 4);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
  });

  // Hero and walker are strips, so we slice them into frames manually.
  makeCanvas(scene, TEX.hero, HERO_FRAME_SIZE * HERO_FRAME_COUNT, HERO_FRAME_SIZE, (ctx) => {
    drawHero(ctx);
  });
  addStripFrames(scene, TEX.hero, HERO_FRAME_COUNT, HERO_FRAME_SIZE);

  addStripFrames(scene, TEX.walker, 2, 32);
  addStripFrames(scene, TEX.drone, 2, 32);
  addStripFrames(scene, TEX.glitch, 2, 32);
}

function addStripFrames(scene: Phaser.Scene, key: string, count: number, size: number): void {
  const texture = scene.textures.get(key);
  if (texture.frameTotal > 1) return;
  for (let i = 0; i < count; i++) {
    texture.add(i, 0, i * size, 0, size, size);
  }
}
