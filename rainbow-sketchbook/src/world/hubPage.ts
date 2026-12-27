/**
 * Central Rainbow Hub Page ("hub") for "Emma's Rainbow Sketchbook".
 *
 * Faithfully mirrors Emma's original rainbow crayon drawing (PXL_20261227_175055800.jpg):
 * - Blazing red hearth core at center-bottom
 * - 6 concentric walkable, musical xylophone rainbow arches (Red -> Violet)
 * - Sweeping periwinkle-indigo outer sky-dome aura
 * - Left-side magenta-pink zigzag lightning sky-ribbon
 * - Far-right terracotta spiral sun perched over yellow ray-loops
 * - Rolling terracotta meadow hills with 6 color-coded Biome Portals
 * - Shy Grumble-Smudge perched on the upper-right rainbow shoulder for the
 *   3-beat 18-Legged Tickle-Hug Finale!
 */

import type {
  BiomeDefinition,
  InteractiveDoodle,
  NpcEntity,
  RainbowColor,
  TerrainSegment,
  Vec2,
} from '../types/game';
import { CRAYON_PALETTE, RAINBOW_COLORS } from '../types/game';
import { BIOME_STORIES, GRUMBLE_SMUDGE_PROFILE } from '../data/storyData';
import {
  createChimeDoodle,
  createCrayonHill,
  createCrayonPlatform,
  createFlowerDoodle,
  createGrumbleSmudgeDoodle,
  createNpcFromStory,
  createPortalDoodle,
  createRainbowArchTerrain,
  createTrampolineDoodle,
  createZigzagRailDoodle,
  vec,
} from './levelUtils';

/** Canonical landing spot beside each biome's portal on the Rainbow Hub Page. */
export const HUB_PORTAL_POSITIONS: Readonly<Record<RainbowColor, Vec2>> = {
  red: vec(420, 1015),
  orange: vec(700, 1030),
  yellow: vec(980, 1045),
  green: vec(1620, 1045),
  blue: vec(1900, 1030),
  violet: vec(2180, 1015),
} as const;

/** Center of Emma's concentric rainbow arches on the Hub canvas. */
export const HUB_RAINBOW_CENTER: Vec2 = vec(1300, 1085);

/** Perch of the Grumble-Smudge on the upper-right rainbow shoulder (Emma's dark scribble!). */
export const HUB_GRUMBLE_SMUDGE_POS: Vec2 = vec(1585, 585);

/** Position of Emma's terracotta spiral sun landmark on the right meadow. */
export const HUB_SPIRAL_SUN_POS: Vec2 = vec(2285, 790);

/**
 * Creates a fresh mutable `BiomeDefinition` for the Central Rainbow Hub Page.
 */
export function createHubPage(): BiomeDefinition {
  const terrain: TerrainSegment[] = [
    // 1. Sweeping terracotta meadow floor inspired by Emma's rolling hills
    createCrayonHill({
      id: 'hub-meadow-floor',
      controlPoints: [
        vec(-40, 1040),
        vec(180, 1045),
        vec(420, 1052),
        vec(700, 1068),
        vec(980, 1082),
        vec(1300, 1074),
        vec(1620, 1082),
        vec(1900, 1068),
        vec(2180, 1052),
        vec(2440, 1042),
        vec(2640, 1038),
      ],
      color: CRAYON_PALETTE.terracotta,
      fillColor: CRAYON_PALETTE.paperWarm,
      strokeWidth: 14,
      climbable: true,
    }),

    // 2. Emma's soft pink crayon lower baseline (cozy safety rim along page bottom)
    createCrayonHill({
      id: 'hub-pink-baseline',
      controlPoints: [
        vec(0, 1185),
        vec(650, 1192),
        vec(1300, 1184),
        vec(1950, 1192),
        vec(2600, 1185),
      ],
      color: CRAYON_PALETTE.creaturePink,
      fillColor: CRAYON_PALETTE.paperCream,
      strokeWidth: 10,
      bouncy: true,
      ribbon: true,
    }),

    // 3. Blazing Red Hearth Mound at the inner core of Emma's rainbow
    createRainbowArchTerrain({
      id: 'hub-red-hearth-dome',
      center: vec(1300, 1085),
      radiusX: 175,
      radiusY: 112,
      color: CRAYON_PALETTE.rainbow.red,
      strokeWidth: 26,
      bouncy: true,
      startsMuted: true,
    }),

    // 4. The 6 Walkable Musical Xylophone Rainbow Arches (Red -> Violet)
    ...RAINBOW_COLORS.map((color, idx) =>
      createRainbowArchTerrain({
        id: `hub-arch-${color}`,
        center: HUB_RAINBOW_CENTER,
        radiusX: 245 + idx * 74,
        radiusY: 172 + idx * 58,
        color: CRAYON_PALETTE.rainbow[color],
        strokeWidth: 24,
        startsMuted: true,
      }),
    ),

    // 5. Sweeping periwinkle-indigo outer sanctuary dome from Emma's drawing
    createRainbowArchTerrain({
      id: 'hub-purple-outer-aura',
      center: vec(1300, 1105),
      radiusX: 765,
      radiusY: 605,
      color: CRAYON_PALETTE.auraIndigo,
      strokeWidth: 15,
      startsMuted: false,
    }),

    // 6. Gentle cloud steps climbing up the right rainbow shoulder for the Finale Hug
    createCrayonPlatform({
      id: 'hub-finale-step-1',
      x: 1965,
      y: 910,
      width: 195,
      color: CRAYON_PALETTE.zigzagPink,
      fillColor: CRAYON_PALETTE.rainbowSoft.violet,
    }),
    createCrayonPlatform({
      id: 'hub-finale-step-2',
      x: 1815,
      y: 785,
      width: 195,
      color: CRAYON_PALETTE.auraIndigo,
      fillColor: CRAYON_PALETTE.rainbowSoft.blue,
    }),
    createCrayonPlatform({
      id: 'hub-finale-step-3',
      x: 1695,
      y: 685,
      width: 185,
      color: CRAYON_PALETTE.creaturePink,
      fillColor: CRAYON_PALETTE.rainbowSoft.red,
    }),

    // 7. Cozy cocoa-plum cloud perch where Grumble-Smudge hides & receives the 18-Legged Hug
    createCrayonPlatform({
      id: 'hub-smudge-perch',
      x: HUB_GRUMBLE_SMUDGE_POS.x,
      y: HUB_GRUMBLE_SMUDGE_POS.y + 42,
      width: 240,
      crownHeight: 16,
      color: CRAYON_PALETTE.smudgePlum,
      fillColor: '#EFE4E6',
      strokeWidth: 12,
    }),

    // 8. Far-right sunny terrace beneath Emma's Terracotta Spiral Sun
    createCrayonPlatform({
      id: 'hub-sun-terrace',
      x: 2290,
      y: 915,
      width: 260,
      crownHeight: 18,
      color: CRAYON_PALETTE.terracotta,
      fillColor: CRAYON_PALETTE.rainbowSoft.orange,
    }),

    // 9. Far-left cozy meadow ledge for the pink zigzag sky-slide landing
    createCrayonPlatform({
      id: 'hub-left-zigzag-ledge',
      x: 330,
      y: 915,
      width: 220,
      crownHeight: 14,
      color: CRAYON_PALETTE.zigzagPink,
      fillColor: CRAYON_PALETTE.rainbowSoft.violet,
    }),
  ];

  // Interactive Doodles: 6 Portals, Grumble-Smudge Finale target, Spiral Sun,
  // Pink Zigzag ribbon, 6 Xylophone Rainbow Chimes, meadow flowers & bounce pads!
  const doodles: InteractiveDoodle[] = [
    // 6 Sketchbook Biome Portals
    ...RAINBOW_COLORS.map((color) => {
      const pos = HUB_PORTAL_POSITIONS[color];
      const story = BIOME_STORIES[color];
      return createPortalDoodle(
        `portal-${color}`,
        pos.x,
        pos.y - 12,
        color,
        color,
        story.biomeName,
        66,
      );
    }),

    // Shy Grumble-Smudge on the upper-right rainbow shoulder (Finale Hug centerpiece!)
    createGrumbleSmudgeDoodle(
      'hub-grumble-smudge',
      HUB_GRUMBLE_SMUDGE_POS.x,
      HUB_GRUMBLE_SMUDGE_POS.y,
    ),

    // Emma's Terracotta Spiral Sun on the far right (spins & chimes when painted/giggled!)
    createChimeDoodle(
      'hub-spiral-sun',
      HUB_SPIRAL_SUN_POS.x,
      HUB_SPIRAL_SUN_POS.y,
      'orange',
      4,
      {
        radius: 74,
        painted: true,
        label: 'Sunny Spiral',
      },
    ),

    // Emma's Magenta-Pink Zigzag Sky-Ribbon curving along the left rainbow aura!
    createZigzagRailDoodle(
      'hub-pink-zigzag-rail',
      [
        vec(330, 865),
        vec(495, 790),
        vec(385, 700),
        vec(580, 625),
        vec(485, 535),
        vec(735, 485),
        vec(985, 520),
      ],
      'pink',
      {
        label: 'Pink Zigzag Sky-Slide!',
        radius: 62,
      },
    ),

    // 6 Musical Rainbow Xylophone Chimes perched across the concentric rainbow arches
    ...RAINBOW_COLORS.map((color, idx) => {
      const angle = Math.PI * (1.28 + idx * 0.085);
      const rx = 245 + idx * 74;
      const ry = 172 + idx * 58;
      return createChimeDoodle(
        `hub-arch-chime-${color}`,
        Math.round(HUB_RAINBOW_CENTER.x + Math.cos(angle) * rx),
        Math.round(HUB_RAINBOW_CENTER.y + Math.sin(angle) * ry - 26),
        color,
        idx,
        {
          radius: 40,
          label: `${color[0].toUpperCase()}${color.slice(1)} Note`,
        },
      );
    }),

    // 2 Playful Hub bounce pads so Emma can leap straight onto the Rainbow Arches or Finale Steps!
    createTrampolineDoodle('hub-tramp-left', 560, 1044, 'red', 1.5, {
      painted: true,
      label: 'Boing Up!',
    }),
    createTrampolineDoodle('hub-tramp-right', 2045, 1044, 'orange', 1.5, {
      painted: true,
      label: 'Cloud Hop!',
    }),

    // 6 Cozy Meadow Greeting Flowers (1 per Rainbow Color) framing the Hub floor
    createFlowerDoodle('hub-flower-red', 280, 1034, 'red', { painted: true }),
    createFlowerDoodle('hub-flower-orange', 845, 1060, 'orange'),
    createFlowerDoodle('hub-flower-yellow', 1145, 1068, 'yellow'),
    createFlowerDoodle('hub-flower-green', 1455, 1068, 'green'),
    createFlowerDoodle('hub-flower-blue', 1755, 1060, 'blue'),
    createFlowerDoodle('hub-flower-violet', 2350, 1030, 'violet'),
  ];

  // Shy Grumble-Smudge NPC waiting on the upper-right rainbow slope
  const npcs: NpcEntity[] = [
    createNpcFromStory(
      {
        id: GRUMBLE_SMUDGE_PROFILE.id,
        name: GRUMBLE_SMUDGE_PROFILE.name,
        visualKind: GRUMBLE_SMUDGE_PROFILE.visualKind,
        color: 'smudge',
        icon: GRUMBLE_SMUDGE_PROFILE.iconBefore,
        voiceClipKey: GRUMBLE_SMUDGE_PROFILE.voiceClipKeys.grumble,
        greetings: GRUMBLE_SMUDGE_PROFILE.shyLines,
        hints: GRUMBLE_SMUDGE_PROFILE.shyLines,
        rescued: GRUMBLE_SMUDGE_PROFILE.happyLines[0],
      },
      vec(HUB_GRUMBLE_SMUDGE_POS.x, HUB_GRUMBLE_SMUDGE_POS.y - 6),
      {
        mood: 'shy',
        facing: -1,
        radius: 74,
        celebrationLines: GRUMBLE_SMUDGE_PROFILE.happyLines.map((l) => l.text),
      },
    ),
  ];

  return {
    id: 'hub',
    title: "Emma's Rainbow Hub",
    subtitle: 'Hop into any glowing arch to paint a sketchbook page awake!',
    color: 'rainbow',
    backdropAsset: '/rainbow-sketchbook/assets/art/bg-hub.png',
    skyTint: 'rgba(250, 244, 230, 0.16)',
    palette: {
      primary: CRAYON_PALETTE.creaturePink,
      secondary: CRAYON_PALETTE.auraIndigo,
      accent: CRAYON_PALETTE.terracotta,
      groundStroke: CRAYON_PALETTE.terracotta,
      groundFill: CRAYON_PALETTE.paperWarm,
      shadow: CRAYON_PALETTE.paperShadow,
      glow: CRAYON_PALETTE.sunGold,
    },
    spawnPoint: vec(1300, 1010),
    worldBounds: { minX: 0, minY: 0, maxX: 2600, maxY: 1350 },
    terrain,
    doodles,
    npcs,
    portalReturnPos: vec(1300, 1010),
    ambientParticleStyle: 'rainbow-dust',
  };
}

export const HUB_PAGE: BiomeDefinition = createHubPage();
