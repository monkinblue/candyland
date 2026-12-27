/**
 * Biome 4 ("green"): Belly-Sprout Jungle
 *
 * NPC Friend: Leafy Loop (shy emerald crayon frog born from Wigglebean's own belly sprout!)
 * Color Gift: Green Belly-Sprout Vine Bridges (`sprout`) — permanent curly emerald vine bridges!
 * Zones:
 *   1. Dewdrop Fern Hollow  (x 120–820)  mossy hills, 2 faded ferns, meet Leafy Loop
 *   2. First Sprout Ravine  (x 820–1660) vine bridge over a cozy lily-pad grotto (zero-stress lower path)
 *   3. Twining Canopy Treehouse (x 1660–2520) vertical leaf-ladder trellis up to the canopy bough
 *   4. Emerald Bloom Sanctuary (x 2520–3160) leafy dome cradling the Green Rainbow Band Shard
 *
 * Zero-softlock guarantees (verified by hand against 4–7yo physics in the design bible):
 *  - Every cliff face is a climbable crayon wall (18 legs, unlimited stamina).
 *  - The ravine floor is a cozy grotto at y≈1176 (well above the cloud margin at y≥1365) with
 *    THREE ways back up: climb either wall, the painted lily-pad trampoline, or the vine elevator.
 *  - The Canopy trellis is optional: the Sanctuary's left face is a climbable wall too.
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
  createRainbowShardDoodle,
  createSparkleDoodle,
  createStickerDoodle,
  createTrampolineDoodle,
  createVineAnchorDoodle,
  vec,
} from './levelUtils';
import { HUB_PORTAL_POSITIONS } from './hubPage';

const G = CRAYON_PALETTE.rainbow.green;
const G_DEEP = CRAYON_PALETTE.rainbowDeep.green;
const G_SOFT = CRAYON_PALETTE.rainbowSoft.green;
const BARK = '#7A5A3A';
const BARK_SOFT = '#E9DCC6';

/** Gentle S-curl vertical trellis path (leaf ladder) from bottom → top. */
function trellisPath(x: number, bottomY: number, topY: number, sway = 14, steps = 12): Vec2[] {
  const pts: Vec2[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    pts.push({
      x: Math.round((x + Math.sin(t * Math.PI * 2) * sway * (1 - t * 0.4)) * 10) / 10,
      y: Math.round((bottomY + (topY - bottomY) * t) * 10) / 10,
    });
  }
  return pts;
}

export function createBiomeGreen(): BiomeDefinition {
  const story = BIOME_STORIES.green;
  const [sticker1, sticker2] = getStickersForBiome('green');

  const terrain: TerrainSegment[] = [
    // ── Zone 1: Dewdrop Fern Hollow ────────────────────────────────────────
    createCrayonHill({
      id: 'green-fern-hollow',
      controlPoints: [
        vec(-40, 1112),
        vec(200, 1112),
        vec(380, 1098),
        vec(540, 1082),
        vec(660, 1074),
        vec(760, 1004),
        vec(872, 962),
      ],
      color: G_DEEP,
      fillColor: G_SOFT,
      strokeWidth: 14,
    }),
    // Mossy cliff down into the grotto (faces right, climbable)
    createClimbWall({
      id: 'green-fern-cliff',
      controlPoints: [vec(872, 962), vec(866, 1066), vec(874, 1178)],
      color: G_DEEP,
      fillColor: G_SOFT,
    }),

    // ── Zone 2: First Sprout Ravine — cozy lily-pad grotto below ───────────
    createCrayonHill({
      id: 'green-lily-grotto-floor',
      controlPoints: [
        vec(850, 1178),
        vec(980, 1186),
        vec(1120, 1182),
        vec(1230, 1172),
        vec(1320, 1176),
      ],
      color: G_DEEP,
      fillColor: '#CDEBD8',
      strokeWidth: 12,
    }),
    createCrayonPlatform({
      id: 'green-lily-pad-1',
      x: 990,
      y: 1112,
      width: 130,
      crownHeight: 10,
      color: G,
      fillColor: G_SOFT,
      bouncy: true,
      startsMuted: true,
    }),
    createCrayonPlatform({
      id: 'green-lily-pad-2',
      x: 1135,
      y: 1068,
      width: 120,
      crownHeight: 10,
      color: G,
      fillColor: G_SOFT,
      bouncy: true,
      startsMuted: true,
    }),
    // Glade wall (faces left toward the grotto, climbable)
    createClimbWall({
      id: 'green-glade-wall',
      controlPoints: [vec(1300, 1178), vec(1306, 1060), vec(1300, 950)],
      color: G_DEEP,
      fillColor: G_SOFT,
    }),

    // ── Zone 2→3: Sunny glade rolling into the Canopy root floor ───────────
    createCrayonHill({
      id: 'green-glade-root-floor',
      controlPoints: [
        vec(1296, 950),
        vec(1420, 944),
        vec(1540, 922),
        vec(1660, 902),
        vec(1800, 904),
        vec(1950, 896),
        vec(2100, 902),
        vec(2250, 898),
        vec(2400, 904),
        vec(2532, 902),
      ],
      color: G_DEEP,
      fillColor: G_SOFT,
      strokeWidth: 14,
    }),

    // ── Zone 3: Twining Canopy Treehouse ──────────────────────────────────
    // Left treehouse trunk (hangs from the crown branch; clears the root floor so it never
    // blocks walking — hop up and cling with 18 legs to scramble to Sticker G2!)
    createCrayonHill({
      id: 'green-left-trunk',
      controlPoints: [
        vec(1772, 790),
        vec(1766, 640),
        vec(1776, 500),
        vec(1770, 384),
        vec(1832, 380),
        vec(1826, 520),
        vec(1834, 660),
        vec(1828, 790),
      ],
      closed: true,
      color: BARK,
      fillColor: BARK_SOFT,
      strokeWidth: 13,
      subdivisions: 5,
    }),
    // High crown branch (Sticker G2 perch)
    createCrayonPlatform({
      id: 'green-crown-branch',
      x: 1870,
      y: 362,
      width: 230,
      crownHeight: 12,
      color: G_DEEP,
      fillColor: G_SOFT,
      startsMuted: true,
    }),
    // Upper canopy bough (trellis lands here, one-way ribbon)
    createCrayonPlatform({
      id: 'green-canopy-bough',
      x: 2245,
      y: 452,
      width: 430,
      crownHeight: 16,
      color: G_DEEP,
      fillColor: G_SOFT,
      startsMuted: true,
    }),

    // ── Zone 4: Emerald Bloom Sanctuary ────────────────────────────────────
    createClimbWall({
      id: 'green-sanctuary-wall',
      controlPoints: [vec(2530, 904), vec(2522, 700), vec(2528, 476)],
      color: G_DEEP,
      fillColor: G_SOFT,
    }),
    createCrayonHill({
      id: 'green-bloom-sanctuary',
      controlPoints: [
        vec(2520, 474),
        vec(2680, 476),
        vec(2800, 452),
        vec(2920, 420),
        vec(3060, 438),
        vec(3200, 464),
        vec(3340, 468),
      ],
      color: G_DEEP,
      fillColor: G_SOFT,
      strokeWidth: 16,
      startsMuted: true,
    }),
  ];

  // Vine elevator in the grotto curls straight up beside the glade wall.
  const elevator = createVineAnchorDoodle('green-vine-grotto-elevator', vec(1262, 1168), vec(1282, 944), {
    label: 'Sprout Elevator!',
  });
  elevator.pathPoints = trellisPath(1264, 1168, 940, 10, 10);
  elevator.pathPoints.push({ x: 1312, y: 944 });

  // Canopy leaf-ladder trellis (vertical) from the root floor up through the bough.
  const trellis = createVineAnchorDoodle('green-vine-canopy-trellis', vec(2120, 896), vec(2120, 436), {
    label: 'Leaf Ladder!',
  });
  trellis.pathPoints = trellisPath(2120, 896, 432, 14, 14);

  const doodles: InteractiveDoodle[] = [
    // Return portals (Fern Hollow entrance & Bloom Sanctuary summit)
    createPortalDoodle('green-portal-start', 110, 1050, 'hub', 'green', 'Rainbow Hub', 60),
    createPortalDoodle('green-portal-summit', 3170, 404, 'hub', 'green', 'Back to Rainbow Hub!', 62),

    // ── Vine-anchor puzzles (Green Belly-Sprout) ─────────────────────────
    createVineAnchorDoodle('green-vine-ravine', vec(860, 958), vec(1312, 946), {
      archLift: 40,
      label: 'Sprout a Bridge!',
    }),
    elevator,
    trellis,
    // Hidden high bud: curly diagonal vine from the bough up to the crown branch (Sticker G2)
    createVineAnchorDoodle('green-vine-crown-bud', vec(2048, 440), vec(1958, 354), {
      archLift: 22,
      label: 'Secret High Bud!',
    }),

    // ── Faded jungle flowers & ferns (paint to bloom!) ────────────────────
    createFlowerDoodle('green-fern-1', 320, 1066, 'green', { label: 'Dewdrop Fern' }),
    createFlowerDoodle('green-fern-2', 610, 1040, 'green', { label: 'Dewdrop Fern' }),
    createFlowerDoodle('green-fern-blossom', 1520, 888, 'green', { label: 'Fern Blossom', radius: 48 }),
    createFlowerDoodle('green-jungle-flower-1', 2300, 866, 'pink', { label: 'Jungle Bloom' }),
    createFlowerDoodle('green-sanctuary-flower-1', 2800, 418, 'green', { label: 'Bloom Sanctuary Lily' }),
    createFlowerDoodle('green-sanctuary-flower-2', 3050, 404, 'pink', { label: 'Bloom Sanctuary Lily' }),

    // ── Singing kalimba buds along the glade (chimes) ─────────────────────
    createChimeDoodle('green-kalimba-1', 1400, 900, 'green', 2, { label: 'Kalimba Bud' }),
    createChimeDoodle('green-kalimba-2', 1660, 858, 'green', 4, { label: 'Kalimba Bud' }),
    createChimeDoodle('green-kalimba-3', 1990, 852, 'green', 5, { label: 'Kalimba Bud' }),
    createChimeDoodle('green-kalimba-4', 2680, 330, 'green', 7, { label: 'Sanctuary Dew-Chime' }),

    // Lily-pad trampoline (pre-painted escape hatch from the grotto: boing up to the glade!)
    createTrampolineDoodle('green-lily-boing', 1060, 1164, 'green', 1.45, {
      painted: true,
      label: 'Lily Boing!',
    }),

    // ── 4 Rainbow Sparkles ────────────────────────────────────────────────
    createSparkleDoodle('sparkle-green-1', 980, 882, 'green', 'Sprout Sparkle 1'),
    createSparkleDoodle('sparkle-green-2', 1520, 838, 'green', 'Sprout Sparkle 2'),
    createSparkleDoodle('sparkle-green-3', 2120, 560, 'green', 'Sprout Sparkle 3'),
    createSparkleDoodle('sparkle-green-4', 2680, 442, 'green', 'Sprout Sparkle 4'),

    // ── Green Rainbow Band Shard at Emerald Bloom Sanctuary ───────────────
    createRainbowShardDoodle('shard-green', 2920, 378, 'green', 'Green Rainbow Band'),

    // ── 2 Secret Keepsake Stickers (exact storyData IDs) ──────────────────
    createStickerDoodle(
      'doodle-sticker-green-1',
      sticker1?.id ?? 'sticker-green-1',
      1240,
      1112,
      'green',
      sticker1?.title ?? 'Belly-Sprout Buddy',
    ),
    createStickerDoodle(
      'doodle-sticker-green-2',
      sticker2?.id ?? 'sticker-green-2',
      1880,
      322,
      'green',
      sticker2?.title ?? 'Ribbit Dewdrop',
    ),
  ];

  const npcs = [
    createNpcFromStory(story.npc, vec(500, 1030), {
      mood: 'shy',
      facing: -1,
    }),
  ];

  return {
    id: 'green',
    title: story.biomeName,
    subtitle: story.subtitle,
    color: 'green',
    gift: 'sprout',
    backdropAsset: story.backdropAsset,
    skyTint: 'rgba(215, 242, 224, 0.16)',
    palette: {
      primary: G,
      secondary: G_DEEP,
      accent: CRAYON_PALETTE.creatureSprout,
      groundStroke: G_DEEP,
      groundFill: G_SOFT,
      shadow: '#1A5C33',
      glow: '#B8F5C9',
    },
    spawnPoint: vec(190, 1040),
    worldBounds: { minX: 0, minY: 0, maxX: 3300, maxY: 1450 },
    terrain,
    doodles,
    npcs,
    portalReturnPos: HUB_PORTAL_POSITIONS.green,
    ambientParticleStyle: 'leaf-spores',
  };
}

export const BIOME_GREEN: BiomeDefinition = createBiomeGreen();
