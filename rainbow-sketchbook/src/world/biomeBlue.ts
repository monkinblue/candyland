/**
 * Biome 5 ("blue"): Puddle-Ripple Lagoon
 *
 * NPC Friend: Splash-Scribble (sleepy sky-blue whale-cloud blowing shimmering bubbles!)
 * Color Gift: Blue Bubble Float (`bubble`) — buoyant soap-crayon bubble rides & geyser lifts!
 * Zones:
 *   1. Mirror-Puddle Shore (x 120–820)   splashy puddles, meet Splash-Scribble, intro bubble lift
 *   2. Soap-Bubble Geyser Falls (x 820–1700) three terraced aqua waterfalls with geysers at their bases
 *   3. Floating Cloud-Lily Cascade (x 1700–2560) bouncy lilies over a friendly shallow lagoon
 *   4. Whale-Song Sky Lagoon (x 2560–3120) dreamy cloud-pool with water-harp chimes + Blue Shard
 *
 * Zero-softlock guarantees:
 *  - Every terrace face and the Sky Lagoon cliff are climbable crayon walls.
 *  - The lagoon floor (y≈1132–1168) is solid shallow water, never a pit (cloud margin is y≥1415).
 *  - Two lagoon geysers lift Emma back up to the lilies & Sky Lagoon; all lily gaps ≤ 75px.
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
  createRainbowShardDoodle,
  createSparkleDoodle,
  createStickerDoodle,
  createTrampolineDoodle,
  vec,
} from './levelUtils';
import { HUB_PORTAL_POSITIONS } from './hubPage';

const B = CRAYON_PALETTE.rainbow.blue;
const B_DEEP = CRAYON_PALETTE.rainbowDeep.blue;
const B_SOFT = CRAYON_PALETTE.rainbowSoft.blue;
const AQUA = '#49ADB9';
const AQUA_SOFT = '#D3F1F0';
const SAND = '#E7D8B8';

export function createBiomeBlue(): BiomeDefinition {
  const story = BIOME_STORIES.blue;
  const [sticker1, sticker2] = getStickersForBiome('blue');

  const terrain: TerrainSegment[] = [
    // ── Zone 1: Mirror-Puddle Shore ──────────────────────────────────────
    createCrayonHill({
      id: 'blue-mirror-shore',
      controlPoints: [
        vec(-40, 1094),
        vec(200, 1096),
        vec(420, 1088),
        vec(600, 1094),
        vec(760, 1090),
        vec(866, 1092),
      ],
      color: B_DEEP,
      fillColor: SAND,
      strokeWidth: 14,
    }),

    // ── Zone 2: Soap-Bubble Geyser Falls (3 terraces) ─────────────────────
    // Terrace 1 face (faces left toward the shore; waterfall A pours down it)
    createClimbWall({
      id: 'blue-terrace-1-face',
      controlPoints: [vec(862, 1094), vec(856, 980), vec(862, 862)],
      color: B_DEEP,
      fillColor: AQUA_SOFT,
    }),
    createCrayonHill({
      id: 'blue-terrace-1',
      controlPoints: [vec(858, 860), vec(980, 856), vec(1100, 858), vec(1192, 856)],
      color: B_DEEP,
      fillColor: AQUA_SOFT,
      strokeWidth: 13,
    }),
    // Terrace 2 face (waterfall B)
    createClimbWall({
      id: 'blue-terrace-2-face',
      controlPoints: [vec(1188, 858), vec(1182, 780), vec(1188, 702)],
      color: B_DEEP,
      fillColor: AQUA_SOFT,
    }),
    createCrayonHill({
      id: 'blue-terrace-2',
      controlPoints: [vec(1184, 700), vec(1340, 696), vec(1500, 702), vec(1704, 700)],
      color: B_DEEP,
      fillColor: AQUA_SOFT,
      strokeWidth: 13,
      startsMuted: true,
    }),
    // Terrace 2 right face (waterfall C curtains the sea-cave mouth below it)
    createClimbWall({
      id: 'blue-terrace-2-right-face',
      controlPoints: [vec(1704, 702), vec(1708, 860), vec(1704, 1004)],
      color: B_DEEP,
      fillColor: AQUA_SOFT,
    }),
    // Dry sea-cave pocket behind waterfall C (Sticker B1): ceiling + back wall
    createCrayonHill({
      id: 'blue-sea-cave-ceiling',
      controlPoints: [vec(1704, 1006), vec(1600, 1014), vec(1500, 1010)],
      color: B_DEEP,
      strokeWidth: 11,
      climbable: true,
    }),
    createClimbWall({
      id: 'blue-sea-cave-back',
      controlPoints: [vec(1500, 1010), vec(1494, 1072), vec(1500, 1136)],
      color: B_DEEP,
      fillColor: AQUA_SOFT,
    }),

    // ── Zone 3: Friendly shallow lagoon floor ─────────────────────────────
    createCrayonHill({
      id: 'blue-lagoon-floor',
      controlPoints: [
        vec(1496, 1132),
        vec(1700, 1134),
        vec(1850, 1152),
        vec(2100, 1168),
        vec(2350, 1160),
        vec(2566, 1142),
      ],
      color: AQUA,
      fillColor: B_SOFT,
      strokeWidth: 13,
    }),
    // Floating cloud-lilies (bouncy one-way ribbons, every gap ≤ 75px)
    createCrayonPlatform({
      id: 'blue-cloud-lily-1',
      x: 1850,
      y: 670,
      width: 150,
      crownHeight: 12,
      color: B,
      fillColor: B_SOFT,
      bouncy: true,
      startsMuted: true,
    }),
    createCrayonPlatform({
      id: 'blue-cloud-lily-2',
      x: 2060,
      y: 620,
      width: 150,
      crownHeight: 12,
      color: B,
      fillColor: B_SOFT,
      bouncy: true,
      startsMuted: true,
    }),
    createCrayonPlatform({
      id: 'blue-cloud-lily-3',
      x: 2260,
      y: 570,
      width: 150,
      crownHeight: 12,
      color: B,
      fillColor: B_SOFT,
      bouncy: true,
      startsMuted: true,
    }),
    createCrayonPlatform({
      id: 'blue-cloud-lily-4',
      x: 2460,
      y: 520,
      width: 150,
      crownHeight: 12,
      color: B,
      fillColor: B_SOFT,
      bouncy: true,
      startsMuted: true,
    }),
    // Sparkly cloud-crown high above the top lily (Sticker B2)
    createCrayonPlatform({
      id: 'blue-cloud-crown',
      x: 2360,
      y: 296,
      width: 170,
      crownHeight: 14,
      color: CRAYON_PALETTE.rainbow.violet,
      fillColor: CRAYON_PALETTE.rainbowSoft.violet,
      startsMuted: true,
    }),

    // ── Zone 4: Whale-Song Sky Lagoon ─────────────────────────────────────
    createClimbWall({
      id: 'blue-sky-lagoon-cliff',
      controlPoints: [vec(2566, 1144), vec(2558, 800), vec(2564, 452)],
      color: B_DEEP,
      fillColor: B_SOFT,
    }),
    createCrayonHill({
      id: 'blue-sky-lagoon',
      controlPoints: [
        vec(2556, 450),
        vec(2680, 444),
        vec(2800, 420),
        vec(2890, 396),
        vec(3000, 410),
        vec(3120, 440),
        vec(3290, 446),
      ],
      color: B_DEEP,
      fillColor: B_SOFT,
      strokeWidth: 16,
      startsMuted: true,
    }),
  ];

  const doodles: InteractiveDoodle[] = [
    // Return portals
    createPortalDoodle('blue-portal-start', 110, 1034, 'hub', 'blue', 'Rainbow Hub', 60),
    createPortalDoodle('blue-portal-summit', 3170, 384, 'hub', 'blue', 'Back to Rainbow Hub!', 62),

    // ── Bubble geysers (paint to erupt rideable pastel bubble columns!) ──
    createBubbleGeyserDoodle('blue-geyser-shore', vec(770, 1086), vec(770, 790), {
      label: 'Float Up!',
    }),
    createBubbleGeyserDoodle('blue-geyser-falls', vec(1108, 852), vec(1108, 640), {
      label: 'Waterfall Lift!',
    }),
    createBubbleGeyserDoodle('blue-geyser-cave', vec(1800, 1140), vec(1800, 610), {
      label: 'Lagoon Bubbles!',
    }),
    // Splash-Scribble's friendly blowhole geyser (lifts to the Sky Lagoon & Sticker B2!)
    createBubbleGeyserDoodle('blue-geyser-blowhole', vec(2400, 1154), vec(2400, 236), {
      label: 'Whale Blowhole!',
      radius: 62,
    }),

    // ── Water-harp chimes & waterfall curtain ────────────────────────────
    createChimeDoodle('blue-waterfall-curtain', 1690, 1070, 'blue', 1, {
      label: 'Waterfall Curtain',
      radius: 52,
    }),
    createChimeDoodle('blue-water-harp-1', 2760, 372, 'blue', 3, { label: 'Water-Harp' }),
    createChimeDoodle('blue-water-harp-2', 2890, 300, 'blue', 5, { label: 'Water-Harp' }),
    createChimeDoodle('blue-water-harp-3', 3020, 360, 'blue', 7, { label: 'Water-Harp' }),

    // ── Faded lagoon flowers ─────────────────────────────────────────────
    createFlowerDoodle('blue-puddle-flower-1', 330, 1058, 'blue', { label: 'Puddle Bloom' }),
    createFlowerDoodle('blue-puddle-flower-2', 620, 1058, 'violet', { label: 'Puddle Bloom' }),
    createFlowerDoodle('blue-mist-flower', 1460, 664, 'blue', { label: 'Mist Lily' }),
    createFlowerDoodle('blue-sky-flower', 3100, 404, 'blue', { label: 'Sky Lagoon Lily' }),

    // Lagoon splash-pad trampoline (pre-painted: boing back toward the lilies!)
    createTrampolineDoodle('blue-splash-pad', 2140, 1150, 'blue', 1.5, {
      painted: true,
      label: 'Splash Boing!',
    }),

    // ── 4 Rainbow Sparkles ────────────────────────────────────────────────
    createSparkleDoodle('sparkle-blue-1', 750, 830, 'blue', 'Bubble Sparkle 1'),
    createSparkleDoodle('sparkle-blue-2', 1340, 662, 'blue', 'Bubble Sparkle 2'),
    createSparkleDoodle('sparkle-blue-3', 2120, 500, 'blue', 'Bubble Sparkle 3'),
    createSparkleDoodle('sparkle-blue-4', 2680, 410, 'blue', 'Bubble Sparkle 4'),

    // ── Blue Rainbow Band Shard ──────────────────────────────────────────
    createRainbowShardDoodle('shard-blue', 2890, 360, 'blue', 'Blue Rainbow Band'),

    // ── 2 Secret Keepsake Stickers ───────────────────────────────────────
    createStickerDoodle(
      'doodle-sticker-blue-1',
      sticker1?.id ?? 'sticker-blue-1',
      1580,
      1098,
      'blue',
      sticker1?.title ?? 'Daydream Soap Bubble',
    ),
    createStickerDoodle(
      'doodle-sticker-blue-2',
      sticker2?.id ?? 'sticker-blue-2',
      2360,
      258,
      'blue',
      sticker2?.title ?? 'Whale-Cloud Spout',
    ),
  ];

  const npcs = [
    createNpcFromStory(story.npc, vec(510, 1010), {
      mood: 'sleepy',
      facing: -1,
      radius: 64,
    }),
  ];

  return {
    id: 'blue',
    title: story.biomeName,
    subtitle: story.subtitle,
    color: 'blue',
    gift: 'bubble',
    backdropAsset: story.backdropAsset,
    skyTint: 'rgba(213, 235, 251, 0.16)',
    palette: {
      primary: B,
      secondary: B_DEEP,
      accent: AQUA,
      groundStroke: B_DEEP,
      groundFill: B_SOFT,
      shadow: '#174B78',
      glow: '#BFE8FF',
    },
    spawnPoint: vec(190, 1030),
    worldBounds: { minX: 0, minY: 0, maxX: 3250, maxY: 1500 },
    terrain,
    doodles,
    npcs,
    portalReturnPos: HUB_PORTAL_POSITIONS.blue,
    ambientParticleStyle: 'bubbles',
  };
}

export const BIOME_BLUE: BiomeDefinition = createBiomeBlue();
