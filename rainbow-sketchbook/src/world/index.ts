/**
 * World Registry — unites the Rainbow Hub Page and all 6 Sketchbook Biomes.
 *
 * Warm worlds (`hubPage`, `biomeRed`, `biomeOrange`, `biomeYellow`) by @indie-researcher;
 * Cool worlds (`biomeGreen`, `biomeBlue`, `biomeViolet`) + `doodleToys` by @world-builder-cool.
 *
 * `getBiomeDefinition(pageId)` returns a FRESH mutable copy each call (doodles get painted,
 * collected and grown at runtime), while `ALL_BIOMES` exposes pristine read-only constants
 * for lookups (titles, sparkle totals, gallery captions, HUD).
 */

import type { BiomeDefinition, PageId } from '../types/game';
import { createHubPage, HUB_PAGE } from './hubPage';
import { createBiomeRed, BIOME_RED } from './biomeRed';
import { createBiomeOrange, BIOME_ORANGE } from './biomeOrange';
import { createBiomeYellow, BIOME_YELLOW } from './biomeYellow';
import { createBiomeGreen, BIOME_GREEN } from './biomeGreen';
import { createBiomeBlue, BIOME_BLUE } from './biomeBlue';
import { createBiomeViolet, BIOME_VIOLET } from './biomeViolet';

/** Ordered page list: Hub first, then Red → Violet (left-to-right sightline order). */
export const PAGE_ORDER: readonly PageId[] = ['hub', 'red', 'orange', 'yellow', 'green', 'blue', 'violet'] as const;

const BIOME_FACTORIES: Readonly<Record<PageId, () => BiomeDefinition>> = {
  hub: createHubPage,
  red: createBiomeRed,
  orange: createBiomeOrange,
  yellow: createBiomeYellow,
  green: createBiomeGreen,
  blue: createBiomeBlue,
  violet: createBiomeViolet,
};

/** Pristine definitions for every page, keyed by `PageId` (treat as read-only!). */
export const ALL_BIOMES: Readonly<Record<PageId, BiomeDefinition>> = {
  hub: HUB_PAGE,
  red: BIOME_RED,
  orange: BIOME_ORANGE,
  yellow: BIOME_YELLOW,
  green: BIOME_GREEN,
  blue: BIOME_BLUE,
  violet: BIOME_VIOLET,
};

/** Same pages as an ordered array (Hub, Red … Violet). */
export const ALL_BIOME_LIST: readonly BiomeDefinition[] = PAGE_ORDER.map((id) => ALL_BIOMES[id]);

/** Returns a fresh, fully mutable `BiomeDefinition` for the requested page. */
export function getBiomeDefinition(pageId: PageId): BiomeDefinition {
  const factory = BIOME_FACTORIES[pageId] ?? BIOME_FACTORIES.hub;
  return factory();
}

/** Total sparkles across all 6 biomes (24 by design). */
export function getTotalSparkleCount(): number {
  let total = 0;
  for (const biome of ALL_BIOME_LIST) {
    if (biome.id === 'hub') continue;
    total += biome.doodles.filter((d) => d.type === 'sparkle').length;
  }
  return total;
}

export {
  createHubPage,
  createBiomeRed,
  createBiomeOrange,
  createBiomeYellow,
  createBiomeGreen,
  createBiomeBlue,
  createBiomeViolet,
  HUB_PAGE,
  BIOME_RED,
  BIOME_ORANGE,
  BIOME_YELLOW,
  BIOME_GREEN,
  BIOME_BLUE,
  BIOME_VIOLET,
};
export { HUB_PORTAL_POSITIONS, HUB_RAINBOW_CENTER, HUB_GRUMBLE_SMUDGE_POS, HUB_SPIRAL_SUN_POS } from './hubPage';
export * from './doodleToys';
