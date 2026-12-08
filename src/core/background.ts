import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import type { Theme } from '@/types';

/**
 * Cheap parallax backdrop: three layers of shapes at different scroll factors.
 * No textures, no assets. Swap in tile sprites if you want a richer look.
 */
export function createBackground(scene: Phaser.Scene, theme: Theme, widthPx: number): void {
  scene.cameras.main.setBackgroundColor(theme.sky);

  // Sun / moon, pinned to the camera.
  const sun = scene.add
    .graphics()
    .setScrollFactor(0)
    .setDepth(DEPTH.hills - 1);
  sun.fillStyle(0xffffff, 0.18);
  sun.fillCircle(GAME.WIDTH - 150, 110, 80);
  sun.fillStyle(0xffffff, 0.3);
  sun.fillCircle(GAME.WIDTH - 150, 110, 52);

  if (theme.stars) {
    // Signal motes: a seeded scatter so every level of a theme looks the same.
    const stars = scene.add
      .graphics()
      .setScrollFactor(0.05)
      .setDepth(DEPTH.hills - 2);
    let s = 17;
    const rand = () => (s = (s * 16807) % 2147483647) / 2147483647;
    const span = widthPx * 0.05 + GAME.WIDTH;
    for (let i = 0; i < 90; i++) {
      const size = rand() < 0.15 ? 2 : 1;
      stars.fillStyle(rand() < 0.3 ? theme.accent : 0xffffff, 0.35 + rand() * 0.5);
      stars.fillRect(rand() * span, rand() * GAME.HEIGHT * 0.7, size, size);
    }
    // Faint horizontal "scanlines" sell the broadcast look.
    const scan = scene.add
      .graphics()
      .setScrollFactor(0)
      .setDepth(DEPTH.hills - 1);
    scan.fillStyle(theme.accent, 0.035);
    for (let y = 0; y < GAME.HEIGHT; y += 6) scan.fillRect(0, y, GAME.WIDTH, 2);
  }

  const farWidth = widthPx * 0.25 + GAME.WIDTH;
  const far = scene.add.graphics().setScrollFactor(0.25).setDepth(DEPTH.hills);
  far.fillStyle(theme.hillFar, 1);
  for (let x = -80; x < farWidth + 200; x += 180) {
    far.fillEllipse(x, GAME.HEIGHT - 6, 340, 220);
  }

  const nearWidth = widthPx * 0.45 + GAME.WIDTH;
  const near = scene.add
    .graphics()
    .setScrollFactor(0.45)
    .setDepth(DEPTH.hills + 1);
  near.fillStyle(theme.hillNear, 1);
  for (let x = 40; x < nearWidth + 200; x += 240) {
    near.fillEllipse(x, GAME.HEIGHT + 18, 420, 210);
  }

  const cloudWidth = widthPx * 0.1 + GAME.WIDTH;
  const clouds = scene.add.graphics().setScrollFactor(0.1).setDepth(DEPTH.clouds);
  clouds.fillStyle(theme.cloud, 0.75);
  let seed = 3;
  for (let x = 0; x < cloudWidth + 300; x += 260) {
    const y = 70 + ((seed = (seed * 7 + 5) % 11) / 11) * 110;
    clouds.fillEllipse(x, y, 150, 34);
    clouds.fillEllipse(x + 50, y - 12, 100, 30);
  }
}
