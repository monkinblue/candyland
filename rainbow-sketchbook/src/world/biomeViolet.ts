/**
 * Biome 6 ("violet"): Zigzag Aurora Arch
 *
 * NPC Friend: Zip-Zoodle (ribbon-dancing pink & violet crayon lightning-cat!)
 * Color Gift: Violet Zigzag Ribbon-Zip (`zigzag`) — magnetic pink-lightning roller-coaster rails!
 * Zones:
 *   1. Twilight Lavender Steps (x 120–860)   curved terraces + Zip-Zoodle's short demo rail
 *   2. First Pink Lightning Rail (x 860–1750) three zigzag rails over a bouncy lavender cloud bed
 *   3. Loop-de-Loop Aurora Coaster (x 1750–2630) a giant pink sky-loop echoing Emma's rainbow loops
 *   4. Starlight Crown Arch (x 2630–3260) majestic purple arch + Violet Rainbow Band Shard
 *
 * Zero-softlock guarantees:
 *  - Riding a rail is zero-fall-risk; every rail END lands on wide solid ground (exit arc ≈ 190–230px).
 *  - Under the rails is a soft bouncy lavender cloud bed (y≈1160–1182, cloud margin is y≥1415)
 *    with climbable walls on both sides PLUS a glowing side-rail straight back up.
 *  - Mesa B and the Starlight Crown both have climbable faces, so rails are joy, never gates.
 */

import type { BiomeDefinition, InteractiveDoodle, TerrainSegment, Vec2 } from '../types/game';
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
  createZigzagRailDoodle,
  vec,
} from './levelUtils';
import { HUB_PORTAL_POSITIONS } from './hubPage';

const V = CRAYON_PALETTE.rainbow.violet;
const V_DEEP = CRAYON_PALETTE.rainbowDeep.violet;
const V_SOFT = CRAYON_PALETTE.rainbowSoft.violet;
const PINK = CRAYON_PALETTE.zigzagPink;
const PERIWINKLE = CRAYON_PALETTE.auraIndigo;
const LAVENDER_CLOUD = '#EFE6FB';

/**
 * Builds the Aurora Loop-de-Loop coaster waypoints: approach → full loop (bottom → right →
 * top (upside-down!) → left → bottom) → rising exit onto the Starlight Crown.
 */
function auroraCoasterWaypoints(center: Vec2, radius: number): Vec2[] {
  const pts: Vec2[] = [
    vec(1790, 712),
    vec(1880, 700),
    vec(1960, 668),
    vec(2060, 676),
  ];
  const loopSteps = 16;
  for (let i = 0; i <= loopSteps; i++) {
    const phi = (i / loopSteps) * Math.PI * 2;
    pts.push({
      x: Math.round((center.x + Math.sin(phi) * radius) * 10) / 10,
      y: Math.round((center.y + Math.cos(phi) * radius) * 10) / 10,
    });
  }
  pts.push(vec(2300, 668), vec(2400, 606), vec(2490, 540), vec(2570, 478), vec(2660, 436));
  return pts;
}

export function createBiomeViolet(): BiomeDefinition {
  const story = BIOME_STORIES.violet;
  const [sticker1, sticker2] = getStickersForBiome('violet');
  const loopCenter = vec(2180, 560);
  const loopRadius = 120;

  const terrain: TerrainSegment[] = [
    // ── Zone 1: Twilight Lavender Steps ──────────────────────────────────
    createCrayonHill({
      id: 'violet-lavender-steps',
      controlPoints: [
        vec(-40, 1094),
        vec(200, 1094),
        vec(380, 1088),
        vec(520, 1064),
        vec(640, 1036),
        vec(740, 1002),
        vec(872, 984),
      ],
      color: V_DEEP,
      fillColor: V_SOFT,
      strokeWidth: 14,
    }),
    createClimbWall({
      id: 'violet-steps-cliff',
      controlPoints: [vec(872, 984), vec(866, 1080), vec(874, 1168)],
      color: V_DEEP,
      fillColor: V_SOFT,
    }),

    // ── Zone 2: Bouncy lavender trampoline-cloud bed beneath the rails ────
    createCrayonHill({
      id: 'violet-cloud-bed',
      controlPoints: [
        vec(850, 1166),
        vec(1000, 1176),
        vec(1200, 1182),
        vec(1400, 1176),
        vec(1600, 1168),
        vec(1756, 1164),
      ],
      color: PERIWINKLE,
      fillColor: LAVENDER_CLOUD,
      strokeWidth: 13,
      bouncy: true,
    }),
    // Quiet lavender moon-cradle (Sticker V1)
    createCrayonPlatform({
      id: 'violet-moon-cradle',
      x: 1280,
      y: 1064,
      width: 160,
      crownHeight: 8,
      color: CRAYON_PALETTE.sunGold,
      fillColor: '#FFF6D8',
      startsMuted: true,
    }),
    // Mesa A: floating twilight island between rails 1 & 2 (wide landing for rail 1's exit arc)
    createCrayonPlatform({
      id: 'violet-mesa-a',
      x: 1290,
      y: 830,
      width: 300,
      crownHeight: 14,
      color: V_DEEP,
      fillColor: V_SOFT,
      startsMuted: true,
    }),

    // ── Zone 3: Mesa B — twilight floor under the Aurora Coaster ──────────
    createClimbWall({
      id: 'violet-mesa-b-face',
      controlPoints: [vec(1756, 1166), vec(1750, 960), vec(1756, 764)],
      color: V_DEEP,
      fillColor: V_SOFT,
    }),
    createCrayonHill({
      id: 'violet-mesa-b',
      controlPoints: [
        vec(1750, 760),
        vec(1900, 756),
        vec(2100, 766),
        vec(2300, 760),
        vec(2500, 756),
        vec(2636, 760),
      ],
      color: V_DEEP,
      fillColor: V_SOFT,
      strokeWidth: 14,
    }),
    // Tiny pink ribbon-cloud above the loop exit (Sticker V2)
    createCrayonPlatform({
      id: 'violet-star-curl-cloud',
      x: 2420,
      y: 278,
      width: 250,
      crownHeight: 12,
      color: PINK,
      fillColor: CRAYON_PALETTE.creaturePinkSoft,
      startsMuted: true,
    }),

    // ── Zone 4: Starlight Crown Arch ──────────────────────────────────────
    createClimbWall({
      id: 'violet-crown-face',
      controlPoints: [vec(2636, 762), vec(2630, 600), vec(2636, 444)],
      color: V_DEEP,
      fillColor: V_SOFT,
    }),
    createCrayonHill({
      id: 'violet-starlight-crown',
      controlPoints: [
        vec(2628, 440),
        vec(2780, 434),
        vec(2900, 408),
        vec(3010, 384),
        vec(3120, 400),
        vec(3260, 430),
        vec(3440, 436),
      ],
      color: V_DEEP,
      fillColor: V_SOFT,
      strokeWidth: 16,
      startsMuted: true,
    }),
    // Majestic outer purple crayon arch framing the shard (walkable one-way ribbon)
    createRainbowArchTerrain({
      id: 'violet-starlight-arch',
      center: vec(3010, 440),
      radiusX: 210,
      radiusY: 160,
      color: V,
      strokeWidth: 20,
      startsMuted: true,
    }),
  ];

  const doodles: InteractiveDoodle[] = [
    // Return portals
    createPortalDoodle('violet-portal-start', 110, 1034, 'hub', 'violet', 'Rainbow Hub', 60),
    createPortalDoodle('violet-portal-summit', 3250, 372, 'hub', 'violet', 'Back to Rainbow Hub!', 62),

    // ── Pink Zigzag Lightning Rails (Ribbon-Zip!) ────────────────────────
    // Zip-Zoodle's short demo rail on the Lavender Steps (ends curling straight up so the
    // exit arc pops Wigglebean up and back down safely onto the steps — never over the cliff)
    createZigzagRailDoodle(
      'violet-rail-intro',
      [vec(560, 1010), vec(610, 962), vec(660, 990), vec(708, 936), vec(734, 902), vec(740, 850)],
      'pink',
      { label: 'Zip-Zoom!' },
    ),
    // Rail 1: across valley 1 onto Mesa A (Sparkle #1 rides along its curve)
    createZigzagRailDoodle(
      'violet-rail-1',
      [
        vec(862, 950),
        vec(925, 870),
        vec(985, 905),
        vec(1040, 800),
        vec(1095, 840),
        vec(1150, 776),
        vec(1186, 792),
      ],
      'pink',
      { label: 'Lightning Rail!' },
    ),
    // Rail 2: from Mesa A up to a twinkly apex (Sparkle #2) and down onto Mesa B
    createZigzagRailDoodle(
      'violet-rail-2',
      [
        vec(1400, 806),
        vec(1445, 852),
        vec(1495, 780),
        vec(1530, 700),
        vec(1565, 650),
        vec(1610, 690),
        vec(1660, 640),
        vec(1720, 700),
        vec(1800, 722),
      ],
      'pink',
      { label: 'Apex Rail!' },
    ),
    // Rail 3: glowing side rail from the cloud bed straight back up to Mesa B
    createZigzagRailDoodle(
      'violet-rail-side',
      [
        vec(1500, 1140),
        vec(1556, 1060),
        vec(1516, 984),
        vec(1580, 904),
        vec(1546, 840),
        vec(1620, 790),
        vec(1690, 770),
        vec(1780, 726),
      ],
      'violet',
      { label: 'Glowing Side Rail!' },
    ),
    // Aurora Loop-de-Loop Coaster (Sparkle #3 at the upside-down summit)
    createZigzagRailDoodle('violet-rail-aurora-loop', auroraCoasterWaypoints(loopCenter, loopRadius), 'pink', {
      label: 'Loop-de-Loop!',
      subdivisions: 2,
      radius: 64,
    }),
    // Secret Star-Curl rail from the Crown up-left to the pink ribbon-cloud (Sticker V2)
    createZigzagRailDoodle(
      'violet-rail-star-curl',
      [vec(2760, 412), vec(2720, 360), vec(2680, 372), vec(2640, 322), vec(2600, 300), vec(2540, 290)],
      'violet',
      { label: 'Secret Star-Curl!' },
    ),

    // ── Lavender trampoline-clouds (pre-painted safety boings) ───────────
    createTrampolineDoodle('violet-cloud-boing-1', 1120, 1160, 'violet', 1.5, {
      painted: true,
      label: 'Cloud Boing!',
    }),
    createTrampolineDoodle('violet-cloud-boing-2', 1660, 1150, 'violet', 1.5, {
      painted: true,
      label: 'Cloud Boing!',
    }),

    // ── Aurora star-chimes ───────────────────────────────────────────────
    createChimeDoodle('violet-aurora-chime-1', 1600, 1120, 'violet', 3, { label: 'Moon Chime' }),
    createChimeDoodle('violet-aurora-chime-2', 2420, 716, 'violet', 6, { label: 'Aurora Chime' }),
    createChimeDoodle('violet-aurora-chime-3', 3130, 300, 'pink', 7, { label: 'Starlight Chime' }),

    // ── Faded twilight flowers ───────────────────────────────────────────
    createFlowerDoodle('violet-flower-1', 320, 1056, 'violet', { label: 'Twilight Bloom' }),
    createFlowerDoodle('violet-flower-2', 470, 1046, 'pink', { label: 'Twilight Bloom' }),
    createFlowerDoodle('violet-flower-mesa', 1240, 798, 'violet', { label: 'Aurora Bell' }),
    createFlowerDoodle('violet-flower-coaster', 1990, 726, 'pink', { label: 'Aurora Bell' }),
    createFlowerDoodle('violet-flower-crown', 2880, 380, 'violet', { label: 'Starlight Bloom' }),

    // ── 4 Rainbow Sparkles ────────────────────────────────────────────────
    createSparkleDoodle('sparkle-violet-1', 1040, 778, 'violet', 'Aurora Sparkle 1'),
    createSparkleDoodle('sparkle-violet-2', 1565, 622, 'violet', 'Aurora Sparkle 2'),
    createSparkleDoodle('sparkle-violet-3', loopCenter.x, loopCenter.y - loopRadius + 20, 'violet', 'Aurora Sparkle 3'),
    createSparkleDoodle('sparkle-violet-4', 2780, 400, 'violet', 'Aurora Sparkle 4'),

    // ── Violet Rainbow Band Shard ────────────────────────────────────────
    createRainbowShardDoodle('shard-violet', 3010, 350, 'violet', 'Violet Rainbow Band'),

    // ── 2 Secret Keepsake Stickers ───────────────────────────────────────
    createStickerDoodle(
      'doodle-sticker-violet-1',
      sticker1?.id ?? 'sticker-violet-1',
      1280,
      1022,
      'violet',
      sticker1?.title ?? 'Pink Lightning Zigzag',
    ),
    createStickerDoodle(
      'doodle-sticker-violet-2',
      sticker2?.id ?? 'sticker-violet-2',
      2440,
      240,
      'violet',
      sticker2?.title ?? 'Three-Tuft Crown',
    ),
  ];

  const npcs = [
    createNpcFromStory(story.npc, vec(490, 1000), {
      mood: 'excited',
      facing: -1,
    }),
  ];

  return {
    id: 'violet',
    title: story.biomeName,
    subtitle: story.subtitle,
    color: 'violet',
    gift: 'zigzag',
    backdropAsset: story.backdropAsset,
    skyTint: 'rgba(230, 223, 249, 0.18)',
    palette: {
      primary: V,
      secondary: V_DEEP,
      accent: PINK,
      groundStroke: V_DEEP,
      groundFill: V_SOFT,
      shadow: '#33276A',
      glow: '#F6C6E2',
    },
    spawnPoint: vec(190, 1030),
    worldBounds: { minX: 0, minY: 0, maxX: 3400, maxY: 1500 },
    terrain,
    doodles,
    npcs,
    portalReturnPos: HUB_PORTAL_POSITIONS.violet,
    ambientParticleStyle: 'zigzag-ribbons',
  };
}

export const BIOME_VIOLET: BiomeDefinition = createBiomeViolet();
