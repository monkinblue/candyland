/**
 * Biome 1 ("red"): Ember Bounce Meadow
 *
 * NPC Friend: Bouncy Berry (fiery red crayon beetle-puff)
 * Color Gift: Red Ember Bounce (`bounce`)
 * Zones:
 *   1. Poppy Welcome Hill (paint poppies, meet Bouncy Berry, Sticker R1 shelf above)
 *   2. Berry-Puff Bounce Terraces (chain painted toadstool bounces + berry-chime bell)
 *   3. Crayon Toadstool Canyon (climbable cliffs, coral marshmallow cloud floor, Sticker R2 den)
 *   4. Ember Crown Overlook (blazing red hearth crest + Red Rainbow Band Shard)
 */

import type { BiomeDefinition, InteractiveDoodle, TerrainSegment } from '../types/game';
import { CRAYON_PALETTE } from '../types/game';
import { BIOME_STORIES, getStickersForBiome } from '../data/storyData';
import {
  createChimeDoodle,
  createClimbWall,
  createCrayonHill,
  createCrayonPlatform,
  createFlowerDoodle,
  createNpcFromStory,
  createPortalDoodle,
  createRainbowArchTerrain,
  createRainbowShardDoodle,
  createSparkleDoodle,
  createStickerDoodle,
  createTrampolineDoodle,
  vec,
} from './levelUtils';
import { HUB_PORTAL_POSITIONS } from './hubPage';

export function createBiomeRed(): BiomeDefinition {
  const story = BIOME_STORIES.red;
  const [sticker1, sticker2] = getStickersForBiome('red');

  const terrain: TerrainSegment[] = [
    // Zone 1: Poppy Welcome Hill (smooth rolling berry-terracotta meadow)
    createCrayonHill({
      id: 'red-welcome-hill',
      controlPoints: [
        vec(-40, 1065),
        vec(180, 1075),
        vec(420, 1062),
        vec(640, 1085),
        vec(860, 1060),
      ],
      color: CRAYON_PALETTE.terracotta,
      fillColor: CRAYON_PALETTE.rainbowSoft.red,
      strokeWidth: 14,
    }),

    // Secret upper cloud shelf above Welcome Hill for Sticker R1 (reachable via Bouncy Berry's toadstool!)
    createCrayonPlatform({
      id: 'red-secret-poppy-shelf',
      x: 360,
      y: 745,
      width: 240,
      crownHeight: 16,
      color: CRAYON_PALETTE.rainbow.red,
      fillColor: CRAYON_PALETTE.rainbowSoft.red,
    }),

    // Continuous cozy lower valley path under Zone 2 & Zone 3 (zero traps, Sticker R2 den!)
    createCrayonHill({
      id: 'red-lower-meadow',
      controlPoints: [
        vec(840, 1060),
        vec(1080, 1135),
        vec(1380, 1148),
        vec(1680, 1130),
        vec(1880, 1110),
        vec(2120, 1155),
        vec(2380, 1135),
        vec(2560, 1070),
      ],
      color: CRAYON_PALETTE.rainbowDeep.red,
      fillColor: CRAYON_PALETTE.rainbowSoft.red,
      strokeWidth: 13,
      startsMuted: true,
    }),

    // Zone 2: Berry-Puff Bounce Terraces (3 forgiving ascending crayon plateaus)
    createCrayonPlatform({
      id: 'red-terrace-1',
      x: 1015,
      y: 935,
      width: 270,
      crownHeight: 16,
      color: CRAYON_PALETTE.rainbow.red,
      fillColor: CRAYON_PALETTE.rainbowSoft.red,
      startsMuted: true,
    }),
    createCrayonPlatform({
      id: 'red-terrace-2',
      x: 1355,
      y: 805,
      width: 280,
      crownHeight: 18,
      color: CRAYON_PALETTE.rainbow.red,
      fillColor: CRAYON_PALETTE.rainbowSoft.red,
      startsMuted: true,
    }),
    createCrayonPlatform({
      id: 'red-terrace-3',
      x: 1685,
      y: 675,
      width: 260,
      crownHeight: 16,
      color: CRAYON_PALETTE.terracotta,
      fillColor: CRAYON_PALETTE.rainbowSoft.red,
      startsMuted: true,
    }),

    // Zone 3: Crayon Toadstool Canyon (climbable rosy cliff + buoyant mid-canyon caps)
    createClimbWall({
      id: 'red-canyon-left-cliff',
      controlPoints: [
        vec(1785, 1115),
        vec(1795, 970),
        vec(1775, 825),
        vec(1765, 685),
      ],
      color: CRAYON_PALETTE.creaturePink,
      strokeWidth: 13,
      surfaceNormal: vec(1, 0),
    }),
    createCrayonPlatform({
      id: 'red-canyon-cap-1',
      x: 2025,
      y: 825,
      width: 225,
      crownHeight: 20,
      color: CRAYON_PALETTE.rainbow.red,
      fillColor: CRAYON_PALETTE.rainbowSoft.red,
      bouncy: true,
      startsMuted: true,
    }),
    createCrayonPlatform({
      id: 'red-canyon-cap-2',
      x: 2320,
      y: 660,
      width: 235,
      crownHeight: 20,
      color: CRAYON_PALETTE.rainbow.red,
      fillColor: CRAYON_PALETTE.rainbowSoft.red,
      bouncy: true,
      startsMuted: true,
    }),

    // Soft coral marshmallow bounce-cloud safety blanket across the canyon floor
    createCrayonPlatform({
      id: 'red-safety-cloud-floor',
      x: 2150,
      y: 1210,
      width: 560,
      crownHeight: 18,
      color: CRAYON_PALETTE.creaturePinkSoft,
      fillColor: CRAYON_PALETTE.rainbowSoft.red,
      bouncy: true,
    }),

    // Climbable right canyon ramp leading straight onto Ember Crown Overlook
    createClimbWall({
      id: 'red-crown-cliff',
      controlPoints: [
        vec(2525, 1075),
        vec(2505, 895),
        vec(2520, 710),
        vec(2565, 555),
      ],
      color: CRAYON_PALETTE.terracotta,
      strokeWidth: 14,
      surfaceNormal: vec(-1, 0),
    }),

    // Zone 4: Ember Crown Overlook (summit dome honoring Emma's glowing red rainbow core)
    createCrayonHill({
      id: 'red-ember-crown',
      controlPoints: [
        vec(2535, 555),
        vec(2720, 520),
        vec(2880, 505),
        vec(3040, 525),
        vec(3240, 540),
      ],
      color: CRAYON_PALETTE.rainbow.red,
      fillColor: CRAYON_PALETTE.rainbowSoft.red,
      strokeWidth: 16,
      startsMuted: true,
    }),

    // Celebratory red hearth arch framing the Rainbow Band Shard
    createRainbowArchTerrain({
      id: 'red-summit-hearth-arch',
      center: vec(2860, 540),
      radiusX: 185,
      radiusY: 135,
      color: CRAYON_PALETTE.rainbow.red,
      strokeWidth: 18,
      startsMuted: true,
    }),
  ];

  const doodles: InteractiveDoodle[] = [
    // Return portals (at meadow start & summit so Emma can hop home easily)
    createPortalDoodle('red-portal-start', 120, 1025, 'hub', 'red', 'Rainbow Hub', 60),
    createPortalDoodle('red-portal-summit', 3060, 480, 'hub', 'red', 'Back to Rainbow Hub!', 62),

    // 5 Bouncy Red Poppy Trampolines (first one pre-painted right beside Bouncy Berry!)
    createTrampolineDoodle('red-tramp-1', 645, 1068, 'red', 1.62, {
      painted: true,
      label: 'Boing-a-Loo!',
    }),
    createTrampolineDoodle('red-tramp-2', 1110, 916, 'red', 1.58, {
      label: 'Paint to Bounce!',
    }),
    createTrampolineDoodle('red-tramp-3', 1465, 785, 'red', 1.58, {
      label: 'Poppy Boing!',
    }),
    createTrampolineDoodle('red-tramp-4', 2025, 800, 'red', 1.68, {
      label: 'Super Berry Hop!',
    }),
    createTrampolineDoodle('red-tramp-lower-exit', 2285, 1135, 'red', 1.72, {
      painted: true,
      label: 'Bounce Back Up!',
    }),

    // 4 Paintable Crimson Poppies (dance & chime when Wigglebean giggles!)
    createFlowerDoodle('red-flower-1', 310, 1052, 'red'),
    createFlowerDoodle('red-flower-2', 935, 922, 'red'),
    createFlowerDoodle('red-flower-3', 1620, 662, 'red'),
    createFlowerDoodle('red-flower-4', 2690, 508, 'red'),

    // 2 Musical Berry-Chime Bells
    createChimeDoodle('red-chime-1', 1245, 715, 'red', 0, {
      label: 'Berry Bell',
    }),
    createChimeDoodle('red-chime-2', 2450, 560, 'red', 2, {
      label: 'Ember Bell',
    }),

    // 4 Rainbow Sparkles guiding the playful bounce flow
    createSparkleDoodle('sparkle-red-1', 655, 870, 'red', 'Ember Sparkle 1'),
    createSparkleDoodle('sparkle-red-2', 1245, 650, 'red', 'Ember Sparkle 2'),
    createSparkleDoodle('sparkle-red-3', 2025, 635, 'red', 'Ember Sparkle 3'),
    createSparkleDoodle('sparkle-red-4', 2600, 485, 'red', 'Ember Sparkle 4'),

    // Main Red Rainbow Band Shard at Ember Crown Overlook
    createRainbowShardDoodle(
      'shard-red',
      2860,
      440,
      'red',
      'Red Rainbow Band',
    ),

    // 2 Secret Keepsake Stickers for Dad & Emma to hunt together!
    createStickerDoodle(
      'doodle-sticker-red-1',
      sticker1?.id ?? 'sticker-red-1',
      360,
      685,
      'red',
      sticker1?.title ?? 'Boing-a-Loo Poppy',
    ),
    createStickerDoodle(
      'doodle-sticker-red-2',
      sticker2?.id ?? 'sticker-red-2',
      1880,
      1050,
      'red',
      sticker2?.title ?? 'Cozy Hearth-Heart',
    ),
  ];

  const npcs = [
    createNpcFromStory(story.npc, vec(520, 1022), {
      mood: 'excited',
      facing: -1,
    }),
  ];

  return {
    id: 'red',
    title: story.biomeName,
    subtitle: story.subtitle,
    color: 'red',
    gift: 'bounce',
    backdropAsset: story.backdropAsset,
    skyTint: 'rgba(252, 224, 219, 0.14)',
    palette: {
      primary: CRAYON_PALETTE.rainbow.red,
      secondary: CRAYON_PALETTE.terracotta,
      accent: CRAYON_PALETTE.creaturePink,
      groundStroke: CRAYON_PALETTE.terracotta,
      groundFill: CRAYON_PALETTE.rainbowSoft.red,
      shadow: CRAYON_PALETTE.rainbowDeep.red,
      glow: '#FF7E6B',
    },
    spawnPoint: vec(215, 1020),
    worldBounds: { minX: 0, minY: 0, maxX: 3200, maxY: 1400 },
    terrain,
    doodles,
    npcs,
    portalReturnPos: HUB_PORTAL_POSITIONS.red,
    ambientParticleStyle: 'petals',
  };
}

export const BIOME_RED: BiomeDefinition = createBiomeRed();
