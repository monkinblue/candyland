/**
 * Biome 3 ("yellow"): Giggle-Cloud Peaks
 *
 * NPC Friend: Doodle-Beam (giggly buttercup kite-star)
 * Color Gift: Yellow Tickle-Glow (`glow`) — reveals secret lemon invisible-ink cloud bridges!
 * Zones:
 *   1. Sunbeam Meadow (fluffy honey clouds + meet Doodle-Beam + first secret-ink step)
 *   2. Whisper-Chime Cloud Stairs (solid clouds + invisible-ink bridges + hidden Sticker Y1 pocket)
 *   3. Star-Kite Playground (climbable paper kites + soaring secret-ink Sticker Y2 perch)
 *   4. Buttercup Crown Peak (sunny mountain crest + Yellow Rainbow Band Shard)
 */

import type { BiomeDefinition, InteractiveDoodle, TerrainSegment } from '../types/game';
import { CRAYON_PALETTE } from '../types/game';
import { BIOME_STORIES, getStickersForBiome } from '../data/storyData';
import {
  createChimeDoodle,
  createCrayonHill,
  createCrayonPlatform,
  createFlowerDoodle,
  createNpcFromStory,
  createPortalDoodle,
  createRainbowArchTerrain,
  createRainbowShardDoodle,
  createSecretInkDoodle,
  createSparkleDoodle,
  createStickerDoodle,
  createTrampolineDoodle,
  vec,
} from './levelUtils';
import { HUB_PORTAL_POSITIONS } from './hubPage';

export function createBiomeYellow(): BiomeDefinition {
  const story = BIOME_STORIES.yellow;
  const [sticker1, sticker2] = getStickersForBiome('yellow');

  const terrain: TerrainSegment[] = [
    // Zone 1: Sunbeam Meadow (pillowy buttercup cloud-hills)
    createCrayonHill({
      id: 'yellow-sunbeam-meadow',
      controlPoints: [
        vec(-40, 1080),
        vec(190, 1088),
        vec(440, 1070),
        vec(670, 1085),
        vec(860, 1055),
      ],
      color: CRAYON_PALETTE.rainbowDeep.yellow,
      fillColor: CRAYON_PALETTE.rainbowSoft.yellow,
      strokeWidth: 14,
    }),

    // Zone 2: Whisper-Chime Cloud Stairs (generous fluffy stepping clouds)
    createCrayonPlatform({
      id: 'yellow-cloud-step-1',
      x: 1030,
      y: 945,
      width: 245,
      crownHeight: 18,
      color: CRAYON_PALETTE.rainbowDeep.yellow,
      fillColor: CRAYON_PALETTE.rainbowSoft.yellow,
      startsMuted: true,
    }),
    createCrayonPlatform({
      id: 'yellow-cloud-step-2',
      x: 1410,
      y: 805,
      width: 255,
      crownHeight: 18,
      color: CRAYON_PALETTE.rainbow.yellow,
      fillColor: CRAYON_PALETTE.rainbowSoft.yellow,
      startsMuted: true,
    }),

    // Cozy hidden pocket cloud directly below Whisper-Chime Stairs (holds Sticker Y1!)
    createCrayonPlatform({
      id: 'yellow-secret-pocket-cloud',
      x: 1185,
      y: 1125,
      width: 255,
      crownHeight: 14,
      color: CRAYON_PALETTE.sunGold,
      fillColor: CRAYON_PALETTE.rainbowSoft.yellow,
      bouncy: true,
    }),

    // Pillowy lower sky-blanket across the valley (soft bouncy safety clouds!)
    createCrayonHill({
      id: 'yellow-giggle-cloud-blanket',
      controlPoints: [
        vec(840, 1235),
        vec(1360, 1250),
        vec(1880, 1238),
        vec(2460, 1245),
      ],
      color: CRAYON_PALETTE.sunGold,
      fillColor: CRAYON_PALETTE.rainbowSoft.yellow,
      strokeWidth: 12,
      bouncy: true,
    }),

    // Zone 3: Star-Kite Playground (3 playful tilted/domed kite cloud islands)
    createCrayonPlatform({
      id: 'yellow-star-kite-1',
      x: 1795,
      y: 725,
      width: 240,
      crownHeight: 22,
      color: CRAYON_PALETTE.rainbowDeep.yellow,
      fillColor: CRAYON_PALETTE.rainbowSoft.yellow,
      startsMuted: true,
    }),
    createCrayonPlatform({
      id: 'yellow-star-kite-2',
      x: 2115,
      y: 590,
      width: 240,
      crownHeight: 22,
      color: CRAYON_PALETTE.rainbow.yellow,
      fillColor: CRAYON_PALETTE.rainbowSoft.yellow,
      startsMuted: true,
    }),
    createCrayonPlatform({
      id: 'yellow-star-kite-3',
      x: 2395,
      y: 485,
      width: 235,
      crownHeight: 22,
      color: CRAYON_PALETTE.rainbowDeep.yellow,
      fillColor: CRAYON_PALETTE.rainbowSoft.yellow,
      startsMuted: true,
    }),

    // Zone 4: Buttercup Crown Peak (luminous sunny mountaintop)
    createCrayonHill({
      id: 'yellow-crown-peak',
      controlPoints: [
        vec(2565, 435),
        vec(2730, 412),
        vec(2875, 404),
        vec(3035, 418),
        vec(3240, 430),
      ],
      color: CRAYON_PALETTE.rainbowDeep.yellow,
      fillColor: CRAYON_PALETTE.rainbowSoft.yellow,
      strokeWidth: 16,
      startsMuted: true,
    }),

    // Golden sunbeam arch cradling the Yellow Rainbow Band Shard
    createRainbowArchTerrain({
      id: 'yellow-sunbeam-arch',
      center: vec(2865, 435),
      radiusX: 185,
      radiusY: 135,
      color: CRAYON_PALETTE.rainbow.yellow,
      strokeWidth: 18,
      startsMuted: true,
    }),
  ];

  const doodles: InteractiveDoodle[] = [
    // Return portals (Sunbeam Meadow & Buttercup Crown Peak)
    createPortalDoodle('yellow-portal-start', 115, 1035, 'hub', 'yellow', 'Rainbow Hub', 60),
    createPortalDoodle('yellow-portal-summit', 3060, 375, 'hub', 'yellow', 'Back to Rainbow Hub!', 62),

    // 5 Secret Invisible-Ink Cloud Bridges (revealed & solidified by Yellow Tickle-Glow!)
    createSecretInkDoodle('yellow-ink-1', 805, 985, 175, {
      label: 'Tickle-Glow Step!',
    }),
    createSecretInkDoodle('yellow-ink-2', 1220, 875, 185, {
      label: 'Hidden Sun-Cloud!',
    }),
    createSecretInkDoodle('yellow-ink-3', 1605, 765, 185, {
      label: 'Star-Kite Bridge!',
    }),
    createSecretInkDoodle('yellow-ink-4', 1965, 655, 175, {
      label: 'Secret Star-Step!',
    }),
    createSecretInkDoodle('yellow-ink-5', 2265, 355, 185, {
      label: 'Sky-Kite Secret!',
    }),

    // 3 Sleepy Musical Star-Chimes (wake & sparkle on Tickle-Glow or Giggle!)
    createChimeDoodle('yellow-chime-1', 1030, 855, 'yellow', 2, {
      label: 'Whisper Star 1',
    }),
    createChimeDoodle('yellow-chime-2', 1410, 715, 'yellow', 4, {
      label: 'Whisper Star 2',
    }),
    createChimeDoodle('yellow-chime-3', 2115, 505, 'yellow', 6, {
      label: 'Kite Star-Chime',
    }),

    // 2 Bouncy Giggle-Cloud Trampolines (effortless lift from lower cloud blanket or pocket!)
    createTrampolineDoodle('yellow-tramp-pocket', 1320, 1110, 'yellow', 1.62, {
      painted: true,
      label: 'Giggle Boing!',
    }),
    createTrampolineDoodle('yellow-tramp-kite', 2395, 462, 'yellow', 1.52, {
      label: 'Kite-Cloud Hop!',
    }),

    // 4 Buttercup Crayon Flowers
    createFlowerDoodle('yellow-flower-1', 300, 1068, 'yellow'),
    createFlowerDoodle('yellow-flower-2', 1085, 930, 'yellow'),
    createFlowerDoodle('yellow-flower-3', 1795, 705, 'yellow'),
    createFlowerDoodle('yellow-flower-4', 2695, 398, 'yellow'),

    // 4 Rainbow Sparkles guiding the star-kite ascent
    createSparkleDoodle('sparkle-yellow-1', 805, 915, 'yellow', 'Sunbeam Sparkle 1'),
    createSparkleDoodle('sparkle-yellow-2', 1410, 675, 'yellow', 'Sunbeam Sparkle 2'),
    createSparkleDoodle('sparkle-yellow-3', 2115, 475, 'yellow', 'Sunbeam Sparkle 3'),
    createSparkleDoodle('sparkle-yellow-4', 2645, 370, 'yellow', 'Sunbeam Sparkle 4'),

    // Main Yellow Rainbow Band Shard at Buttercup Crown Peak
    createRainbowShardDoodle(
      'shard-yellow',
      2865,
      340,
      'yellow',
      'Yellow Rainbow Band',
    ),

    // 2 Secret Keepsake Stickers (exact `storyData.ts` IDs!)
    createStickerDoodle(
      'doodle-sticker-yellow-1',
      sticker1?.id ?? 'sticker-yellow-1',
      1185,
      1060,
      'yellow',
      sticker1?.title ?? 'Secret Lemon Star',
      { hiddenUntilGlow: true },
    ),
    createStickerDoodle(
      'doodle-sticker-yellow-2',
      sticker2?.id ?? 'sticker-yellow-2',
      2265,
      290,
      'yellow',
      sticker2?.title ?? 'Giggle-Cloud Kite',
      { hiddenUntilGlow: true },
    ),
  ];

  const npcs = [
    createNpcFromStory(story.npc, vec(495, 1020), {
      mood: 'happy',
      facing: -1,
    }),
  ];

  return {
    id: 'yellow',
    title: story.biomeName,
    subtitle: story.subtitle,
    color: 'yellow',
    gift: 'glow',
    backdropAsset: story.backdropAsset,
    skyTint: 'rgba(253, 245, 204, 0.14)',
    palette: {
      primary: CRAYON_PALETTE.rainbow.yellow,
      secondary: CRAYON_PALETTE.rainbowDeep.yellow,
      accent: CRAYON_PALETTE.sunGold,
      groundStroke: CRAYON_PALETTE.rainbowDeep.yellow,
      groundFill: CRAYON_PALETTE.rainbowSoft.yellow,
      shadow: '#B58912',
      glow: '#FFF08A',
    },
    spawnPoint: vec(200, 1025),
    worldBounds: { minX: 0, minY: 0, maxX: 3200, maxY: 1500 },
    terrain,
    doodles,
    npcs,
    portalReturnPos: HUB_PORTAL_POSITIONS.yellow,
    ambientParticleStyle: 'star-sparkles',
  };
}

export const BIOME_YELLOW: BiomeDefinition = createBiomeYellow();
