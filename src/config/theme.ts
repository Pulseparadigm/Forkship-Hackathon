import type { Theme, ThemeName } from '@/types';

/**
 * Visual themes. A level picks one with `"theme": "cave"`.
 *
 * Colours are plain numbers so you can pass them straight to Phaser.
 * Add a theme here and it is instantly usable in any level JSON.
 */
export const THEMES: Record<ThemeName, Theme> = {
  meadow: {
    sky: 0x7dc4e8,
    hillFar: 0x9fd39a,
    hillNear: 0x6fb56a,
    cloud: 0xf6fbff,
    accent: 0x3f8f4a,
  },
  cave: {
    sky: 0x191a2b,
    hillFar: 0x2b2d46,
    hillNear: 0x3a3d5c,
    cloud: 0x4b4e73,
    accent: 0x8f7bd8,
  },
  dusk: {
    sky: 0x3b2b57,
    hillFar: 0x5b3f74,
    hillNear: 0x7c4f7e,
    cloud: 0xf0b8a8,
    accent: 0xe38f5c,
  },
  /** World 2: a scrambled night broadcast. */
  static: {
    sky: 0x0c1024,
    hillFar: 0x17203f,
    hillNear: 0x222e57,
    cloud: 0x3a4a86,
    accent: 0x5ff3ff,
    tiles: 'circuit',
    stars: true,
  },
  /** Deep teal relay towers. */
  signal: {
    sky: 0x062328,
    hillFar: 0x0c3a3f,
    hillNear: 0x125056,
    cloud: 0x2b8088,
    accent: 0x7ef2d0,
    tiles: 'circuit',
    stars: true,
  },
  /** The overheating core of the transmitter. */
  core: {
    sky: 0x1e0b16,
    hillFar: 0x3a1424,
    hillNear: 0x521b30,
    cloud: 0x8a2f4c,
    accent: 0xff5fa2,
    tiles: 'circuit',
    stars: true,
  },
};

export function resolveTheme(name?: string): Theme {
  if (name && name in THEMES) return THEMES[name as ThemeName];
  return THEMES.meadow;
}
