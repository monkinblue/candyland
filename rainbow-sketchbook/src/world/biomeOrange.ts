/**
 * Biome 2 ("orange"): Spiral-Sun Canyon
 *
 * NPC Friend: Sunny Swirl (Emma's dizzy terracotta spiral sun)
 * Color Gift: Orange Spiral-Sun Pinwheel Glide (`glide`)
 * Zones:
 *   1. Apricot Sand Slide (downhill curl-and-roll dune + meet Sunny Swirl)
 *   2. Twin Spiral Updraft Gorge (warm terracotta updrafts + high Sticker O1 cloud-arch)
 *   3. Pinwheel Sky-Islands (floating canyon arches, wind-chimes, lower Sticker O2 nook)
 *   4. Terracotta Sun-Dial Crest (spiral-sun amphitheater + Orange Rainbow Band Shard)
 */

import type { BiomeDefinition, InteractiveDoodle, TerrainSegment } from '../types/game';
import { CRAYON_PALETTE } from '../types/game';
import { BIOME_STORIES, getStickersForBiome } from '../data/storyData';
import {
  createBubbleGeyserDoodle,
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

export function createBiomeOrange(): BiomeDefinition {
  const story = BIOME_STORIES.orange;
  const [sticker1, sticker2] = getStickersForBiome('orange');

  const terrain: TerrainSegment[] = [
    // Zone 1: Apricot Sand Slide (inviting smooth curve for holding Down to curl & roll!)
    createCrayonHill({
      id: 'orange-sand-slide',
      controlPoints: [
        vec(-40, 895),
        vec(190, 910),
        vec(410, 975),
        vec(625, 1055),
        vec(845, 1030),
      ],
      color: CRAYON_PALETTE.terracotta,
      fillColor: CRAYON_PALETTE.rainbowSoft.orange,
      strokeWidth: 14,
    }),

    // High spiral-sun cloud arch above Updraft #1 hiding Sticker O1!
    createCrayonPlatform({
      id: 'orange-secret-thermal-arch',
      x: 1020,
      y: 465,
      width: 230,
      crownHeight: 18,
      color: CRAYON_PALETTE.rainbow.orange,
      fillColor: CRAYON_PALETTE.rainbowSoft.orange,
    }),

    // Zone 2: Twin Spiral Updraft Gorge arches
    createCrayonPlatform({
      id: 'orange-gorge-mesa-1',
      x: 1185,
      y: 845,
      width: 265,
      crownHeight: 16,
      color: CRAYON_PALETTE.terracotta,
      fillColor: CRAYON_PALETTE.rainbowSoft.orange,
      startsMuted: true,
    }),
    createCrayonPlatform({
      id: 'orange-gorge-mesa-2',
      x: 1585,
      y: 725,
      width: 275,
      crownHeight: 18,
      color: CRAYON_PALETTE.rainbow.orange,
      fillColor: CRAYON_PALETTE.rainbowSoft.orange,
      startsMuted: true,
    }),

    // Soft sunny canyon floor below Zones 2-3 (zero pit fear — updrafts & bounce cushions lift right up!)
    createCrayonHill({
      id: 'orange-canyon-floor',
      controlPoints: [
        vec(830, 1185),
        vec(1220, 1215),
        vec(1680, 1205),
        vec(2140, 1215),
        vec(2620, 1175),
      ],
      color: CRAYON_PALETTE.terracotta,
      fillColor: CRAYON_PALETTE.rainbowSoft.orange,
      strokeWidth: 12,
      bouncy: true,
    }),

    // Zone 3: Pinwheel Sky-Islands (breezy gliding arch stepping stones)
    createCrayonPlatform({
      id: 'orange-sky-island-1',
      x: 1965,
      y: 645,
      width: 245,
      crownHeight: 16,
      color: CRAYON_PALETTE.rainbow.orange,
      fillColor: CRAYON_PALETTE.rainbowSoft.orange,
      startsMuted: true,
    }),
    createCrayonPlatform({
      id: 'orange-sky-island-2',
      x: 2350,
      y: 550,
      width: 255,
      crownHeight: 18,
      color: CRAYON_PALETTE.terracotta,
      fillColor: CRAYON_PALETTE.rainbowSoft.orange,
      startsMuted: true,
    }),

    // Cozy sunny under-arch nook beneath Sky-Island 2 for Sticker O2!
    createCrayonPlatform({
      id: 'orange-secret-nook',
      x: 2380,
      y: 1020,
      width: 240,
      crownHeight: 14,
      color: CRAYON_PALETTE.sunGold,
      fillColor: CRAYON_PALETTE.rainbowSoft.orange,
    }),

    // Climbable warm canyon cliff beside Sun-Dial Crest
    createClimbWall({
      id: 'orange-summit-cliff',
      controlPoints: [
        vec(2635, 1170),
        vec(2610, 945),
        vec(2625, 705),
        vec(2675, 480),
      ],
      color: CRAYON_PALETTE.terracotta,
      strokeWidth: 14,
      surfaceNormal: vec(-1, 0),
    }),

    // Zone 4: Terracotta Sun-Dial Crest
    createCrayonHill({
      id: 'orange-sundial-crest',
      controlPoints: [
        vec(2645, 480),
        vec(2830, 452),
        vec(3000, 442),
        vec(3170, 458),
        vec(3390, 470),
      ],
      color: CRAYON_PALETTE.rainbow.orange,
      fillColor: CRAYON_PALETTE.rainbowSoft.orange,
      strokeWidth: 16,
      startsMuted: true,
    }),

    // Golden sun-arch crowning the Orange Rainbow Band Shard
    createRainbowArchTerrain({
      id: 'orange-sun-crown-arch',
      center: vec(2990, 475),
      radiusX: 195,
      radiusY: 140,
      color: CRAYON_PALETTE.rainbow.orange,
      strokeWidth: 18,
      startsMuted: true,
    }),
  ];

  const doodles: InteractiveDoodle[] = [
    // Return portals (canyon entrance & Sun-Dial Crest)
    createPortalDoodle('orange-portal-start', 115, 865, 'hub', 'orange', 'Rainbow Hub', 60),
    createPortalDoodle('orange-portal-summit', 3205, 415, 'hub', 'orange', 'Back to Rainbow Hub!', 62),

    // 4 Warm Spiral Breeze Updrafts (carry Wigglebean gently skyward while gliding!)
    createBubbleGeyserDoodle(
      'orange-updraft-1',
      vec(965, 1155),
      vec(1015, 485),
      {
        color: 'orange',
        painted: true,
        requiredGift: 'glide',
        label: 'Spiral Updraft!',
        radius: 62,
      },
    ),
    createBubbleGeyserDoodle(
      'orange-updraft-2',
      vec(1385, 1165),
      vec(1415, 650),
      {
        color: 'orange',
        requiredGift: 'glide',
        label: 'Warm Sun Breeze!',
        radius: 62,
      },
    ),
    createBubbleGeyserDoodle(
      'orange-updraft-3',
      vec(1785, 1165),
      vec(1810, 560),
      {
        color: 'orange',
        requiredGift: 'glide',
        label: 'Pinwheel Wind!',
        radius: 62,
      },
    ),
    createBubbleGeyserDoodle(
      'orange-updraft-4',
      vec(2535, 1005),
      vec(2615, 455),
      {
        color: 'orange',
        painted: true,
        requiredGift: 'glide',
        label: 'Crest Lift!',
        radius: 62,
      },
    ),

    // Playful bounce sand-cushion at the foot of the slide
    createTrampolineDoodle('orange-tramp-slide', 805, 1020, 'orange', 1.52, {
      painted: true,
      label: 'Pinwheel Launch!',
    }),

    // 4 Paintable Apricot Pinwheel Flowers
    createFlowerDoodle('orange-flower-1', 330, 938, 'orange'),
    createFlowerDoodle('orange-flower-2', 1155, 825, 'orange'),
    createFlowerDoodle('orange-flower-3', 1940, 628, 'orange'),
    createFlowerDoodle('orange-flower-4', 2810, 440, 'orange'),

    // 3 Mid-air Canyon Wind-Chimes (ring joyfully as Wigglebean glides past!)
    createChimeDoodle('orange-chime-1', 1385, 695, 'orange', 1, {
      label: 'Sun Chime 1',
    }),
    createChimeDoodle('orange-chime-2', 2155, 515, 'orange', 3, {
      label: 'Sun Chime 2',
    }),
    createChimeDoodle('orange-chime-3', 2565, 465, 'orange', 5, {
      label: 'Sun Chime 3',
    }),

    // 4 Rainbow Sparkles along the roll slide & breezy canyon glides
    createSparkleDoodle('sparkle-orange-1', 645, 995, 'orange', 'Sun Sparkle 1'),
    createSparkleDoodle('sparkle-orange-2', 1385, 620, 'orange', 'Sun Sparkle 2'),
    createSparkleDoodle('sparkle-orange-3', 2155, 470, 'orange', 'Sun Sparkle 3'),
    createSparkleDoodle('sparkle-orange-4', 2745, 415, 'orange', 'Sun Sparkle 4'),

    // Main Orange Rainbow Band Shard on Terracotta Sun-Dial Crest
    createRainbowShardDoodle(
      'shard-orange',
      2990,
      380,
      'orange',
      'Orange Rainbow Band',
    ),

    // 2 Secret Keepsake Stickers (exact `storyData.ts` IDs!)
    createStickerDoodle(
      'doodle-sticker-orange-1',
      sticker1?.id ?? 'sticker-orange-1',
      1020,
      405,
      'orange',
      sticker1?.title ?? 'Dizzy Spiral Sun',
    ),
    createStickerDoodle(
      'doodle-sticker-orange-2',
      sticker2?.id ?? 'sticker-orange-2',
      2380,
      965,
      'orange',
      sticker2?.title ?? 'Terracotta Pinwheel',
    ),
  ];

  const npcs = [
    createNpcFromStory(story.npc, vec(510, 968), {
      mood: 'happy',
      facing: -1,
    }),
  ];

  return {
    id: 'orange',
    title: story.biomeName,
    subtitle: story.subtitle,
    color: 'orange',
    gift: 'glide',
    backdropAsset: story.backdropAsset,
    skyTint: 'rgba(253, 232, 212, 0.14)',
    palette: {
      primary: CRAYON_PALETTE.rainbow.orange,
      secondary: CRAYON_PALETTE.terracotta,
      accent: CRAYON_PALETTE.sunGold,
      groundStroke: CRAYON_PALETTE.terracotta,
      groundFill: CRAYON_PALETTE.rainbowSoft.orange,
      shadow: CRAYON_PALETTE.rainbowDeep.orange,
      glow: '#FFB15C',
    },
    spawnPoint: vec(195, 865),
    worldBounds: { minX: 0, minY: 0, maxX: 3350, maxY: 1450 },
    terrain,
    doodles,
    npcs,
    portalReturnPos: HUB_PORTAL_POSITIONS.orange,
    ambientParticleStyle: 'sun-motes',
  };
}

export const BIOME_ORANGE: BiomeDefinition = createBiomeOrange();
