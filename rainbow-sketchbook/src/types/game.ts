/**
 * Master Shared TypeScript Contracts for "Emma's Rainbow Sketchbook".
 *
 * All Wave 2 modules (creature, engine, world, ui, studio, audio, integration)
 * import from this file so interfaces remain strictly typed with zero collisions.
 */

// ============================================================================
// Core Identity & Progression Unions
// ============================================================================

export type RainbowColor =
  | 'red'
  | 'orange'
  | 'yellow'
  | 'green'
  | 'blue'
  | 'violet';

export type PageId = 'hub' | RainbowColor;

export type GameMode =
  | 'title'
  | 'playing'
  | 'storybook'
  | 'studio'
  | 'gallery'
  | 'finale';

export type ColorGiftId =
  | 'bounce'
  | 'glide'
  | 'glow'
  | 'sprout'
  | 'bubble'
  | 'zigzag';

export const RAINBOW_COLORS: readonly RainbowColor[] = [
  'red',
  'orange',
  'yellow',
  'green',
  'blue',
  'violet',
] as const;

export const GIFT_FOR_COLOR: Readonly<Record<RainbowColor, ColorGiftId>> = {
  red: 'bounce',
  orange: 'glide',
  yellow: 'glow',
  green: 'sprout',
  blue: 'bubble',
  violet: 'zigzag',
} as const;

export const COLOR_FOR_GIFT: Readonly<Record<ColorGiftId, RainbowColor>> = {
  bounce: 'red',
  glide: 'orange',
  glow: 'yellow',
  sprout: 'green',
  bubble: 'blue',
  zigzag: 'violet',
} as const;

export function isRainbowColor(value: string): value is RainbowColor {
  return (RAINBOW_COLORS as readonly string[]).includes(value);
}

// ============================================================================
// Emma's Authentic Wax-Crayon & Oil-Pastel Palette
// Sampled directly from Emma's two original reference drawings
// ============================================================================

export interface CrayonPalette {
  /** Cold-press cream sketchbook paper */
  readonly paperCream: string;
  readonly paperWarm: string;
  readonly paperShadow: string;
  readonly paperLine: string;

  /** Wigglebean's exact crayon anatomy colors */
  readonly creaturePink: string;
  readonly creaturePinkSoft: string;
  readonly creatureIndigo: string;
  readonly creatureTummy: string;
  readonly creatureSprout: string;
  readonly creatureHair: string;

  /** Emma's terracotta hills, spiral sun, pink zigzag aura & Grumble-Smudge */
  readonly terracotta: string;
  readonly sunGold: string;
  readonly zigzagPink: string;
  readonly auraIndigo: string;
  readonly smudgeCocoa: string;
  readonly smudgePlum: string;
  readonly graphiteMuted: string;

  /** The 6 Rainbow Bands (saturated wax crayon) */
  readonly rainbow: Readonly<Record<RainbowColor, string>>;
  /** Soft oil-pastel sky/card wash tints for each Rainbow Band */
  readonly rainbowSoft: Readonly<Record<RainbowColor, string>>;
  /** Deeper shading crayon strokes for each Rainbow Band */
  readonly rainbowDeep: Readonly<Record<RainbowColor, string>>;
}

export const CrayonPalette: CrayonPalette = {
  paperCream: '#FAF4E6',
  paperWarm: '#F3E8D2',
  paperShadow: '#DFD0B4',
  paperLine: '#C7B493',

  creaturePink: '#D97A9E',
  creaturePinkSoft: '#F3B8CE',
  creatureIndigo: '#5856A8',
  creatureTummy: '#4A448A',
  creatureSprout: '#2C9657',
  creatureHair: '#2C2528',

  terracotta: '#CC6B3A',
  sunGold: '#F2C938',
  zigzagPink: '#DC7AA8',
  auraIndigo: '#5B61B5',
  smudgeCocoa: '#41292C',
  smudgePlum: '#5E3947',
  graphiteMuted: '#9B948D',

  rainbow: {
    red: '#D93A2B',
    orange: '#E5782E',
    yellow: '#F2C938',
    green: '#2D9B56',
    blue: '#2C85C8',
    violet: '#624FB0',
  },
  rainbowSoft: {
    red: '#FCE0DB',
    orange: '#FDE8D4',
    yellow: '#FDF5CC',
    green: '#D7F2E0',
    blue: '#D5EBFB',
    violet: '#E6DFF9',
  },
  rainbowDeep: {
    red: '#A6241B',
    orange: '#B8541A',
    yellow: '#C99B16',
    green: '#1E703D',
    blue: '#1D5E96',
    violet: '#433384',
  },
} as const;

export const CRAYON_PALETTE: CrayonPalette = CrayonPalette;

// ============================================================================
// Geometry, Camera & Terrain
// ============================================================================

export interface Vec2 {
  x: number;
  y: number;
}

export interface Bounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export interface CameraState {
  x: number;
  y: number;
  zoom: number;
  targetX: number;
  targetY: number;
  targetZoom: number;
  shakeIntensity: number;
  shakeOffsetX: number;
  shakeOffsetY: number;
}

export interface TerrainSegment {
  id: string;
  /** Ordered control points defining a curved crayon hill, ridge, or platform */
  points: Vec2[];
  /** Primary outward surface normal (unit vector, e.g. { x: 0, y: -1 } for flat ground) */
  surfaceNormal: Vec2;
  /** Hex stroke color for the wax-crayon outline */
  color: string;
  /** Optional pastel fill wash below/inside the terrain curve */
  fillColor?: string;
  /** Optional crayon line thickness in world units */
  strokeWidth?: number;
  /** Soft trampoline-like bounce surface */
  bouncy?: boolean;
  /** Wigglebean's 18 legs can cling and climb along steep slopes/arches */
  climbable?: boolean;
  /** One-way crayon ribbon / cloud platform that can be jumped up through */
  ribbon?: boolean;
  /** Whether the polygon closes back to fill a floating island or hill */
  closed?: boolean;
  /** Starts graphite-sketched and blooms into color when biome is restored */
  startsMuted?: boolean;
}

// ============================================================================
// Interactive Doodles & World Props
// ============================================================================

export type DoodleType =
  | 'flower'
  | 'trampoline'
  | 'chime'
  | 'vine-anchor'
  | 'bubble-geyser'
  | 'zigzag-rail'
  | 'secret-ink'
  | 'sparkle'
  | 'rainbow-shard'
  | 'sticker'
  | 'portal'
  | 'grumble-smudge';

export type DoodleColor = RainbowColor | 'pink' | 'smudge' | 'gold' | (string & {});

export interface InteractiveDoodle {
  id: string;
  type: DoodleType;
  position: Vec2;
  radius: number;
  color: DoodleColor;
  /** True once painted with crayon color by Wigglebean */
  painted: boolean;
  /** True once triggered, collected, or opened */
  activated: boolean;
  /** Smooth 0..1 animation progress for Gris-style color bloom / flower opening */
  bloomProgress: number;
  /** Friendly readable name or prompt badge */
  label?: string;
  /** Destination page when type === 'portal' */
  targetPage?: PageId;
  /** Optional path points for vine bridges or zigzag ribbon rails */
  pathPoints?: Vec2[];
  /** Optional anchor/end point for sprouting vines or floating geysers */
  targetPosition?: Vec2;
  /** Optional musical scale step (0..7) for chime doodles */
  chimeNote?: number;
  /** Keepsake sticker identifier when type === 'sticker' */
  stickerId?: string;
  /** Optional gift that enhances or triggers this doodle */
  requiredGift?: ColorGiftId;
  /** Optional bounce impulse multiplier for trampolines */
  bouncePower?: number;
  /** Starts invisible/faint until Yellow Tickle-Glow reveals it */
  hiddenUntilGlow?: boolean;
  /** Individual idle animation phase offset */
  phase?: number;
}

// ============================================================================
// NPCs & Storybook Friends
// ============================================================================

export type NpcVisualKind =
  | 'bouncy-berry'
  | 'sunny-swirl'
  | 'doodle-beam'
  | 'leafy-loop'
  | 'splash-scribble'
  | 'zip-zoodle'
  | 'grumble-smudge';

export type NpcMood =
  | 'shy'
  | 'curious'
  | 'happy'
  | 'excited'
  | 'grumpy'
  | 'hugged'
  | 'sleepy';

export interface NpcEntity {
  id: string;
  name: string;
  color: RainbowColor | 'smudge';
  position: Vec2;
  visualKind: NpcVisualKind;
  greetingLines: string[];
  hintLines: string[];
  celebrationLines?: string[];
  rescued: boolean;
  mood: NpcMood;
  bouncePhase: number;
  facing?: 1 | -1;
  radius?: number;
  icon?: string;
  audioKey?: string;
}

// ============================================================================
// Biomes & Sketchbook Pages
// ============================================================================

export type AmbientParticleStyle =
  | 'petals'
  | 'sun-motes'
  | 'star-sparkles'
  | 'leaf-spores'
  | 'bubbles'
  | 'zigzag-ribbons'
  | 'rainbow-dust';

export interface BiomePalette {
  primary: string;
  secondary: string;
  accent: string;
  groundStroke: string;
  groundFill: string;
  shadow: string;
  glow: string;
}

export interface BiomeDefinition {
  id: PageId;
  title: string;
  subtitle: string;
  color: RainbowColor | 'rainbow';
  /** Color Gift learned/featured in this biome (undefined on Hub) */
  gift?: ColorGiftId;
  /** Path under public/, e.g. '/rainbow-sketchbook/assets/art/bg-red.png' */
  backdropAsset: string;
  /** Soft atmospheric tint blended over the cream paper sky */
  skyTint: string;
  palette: BiomePalette;
  spawnPoint: Vec2;
  worldBounds: Bounds;
  terrain: TerrainSegment[];
  doodles: InteractiveDoodle[];
  npcs: NpcEntity[];
  /** Where Wigglebean lands when returning to the Rainbow Hub from this biome */
  portalReturnPos: Vec2;
  ambientParticleStyle: AmbientParticleStyle;
}

// ============================================================================
// Wigglebean — Procedural 18-Leg Creature State
// ============================================================================

export type CreatureMood =
  | 'happy'
  | 'curious'
  | 'giggle'
  | 'glide'
  | 'hug'
  | 'awe'
  | 'bounce';

export interface CreatureLegState {
  id: number;
  side: 'left' | 'right' | 'bottom';
  /** Local attachment point relative to creature center */
  hipOffset: Vec2;
  /** World-space hip position */
  hipWorld: Vec2;
  /** Current world-space foot tip */
  footWorld: Vec2;
  /** Desired rest/step target on terrain or flutter offset */
  targetWorld: Vec2;
  /** World-space start point of the active step arc */
  stepStart: Vec2;
  /** 0..1 interpolation along the current footstep arc */
  stepProgress: number;
  /** True while lifting foot through the air to next foothold */
  stepping: boolean;
  /** True when foot is planted on terrain */
  grounded: boolean;
  /** Rest leg length in world pixels */
  length: number;
  /** Individual wiggle phase for joyful flutter/kick */
  phase: number;
}

export interface HairTuftState {
  /** Base offset on top of Wigglebean's head */
  anchorOffset: Vec2;
  /** Mid-point and tip Verlet/spring positions in world space */
  points: Vec2[];
  prevPoints: Vec2[];
  length: number;
}

export interface TrailPoint {
  x: number;
  y: number;
  color: string;
  age: number;
  maxAge: number;
  size: number;
}

export interface CreatureState {
  pos: Vec2;
  vel: Vec2;
  radius: number;
  facing: 1 | -1;
  grounded: boolean;
  /** Surface normal when walking or clinging to curved/steep crayon hills */
  climbingNormal: Vec2 | null;
  squashX: number;
  squashY: number;
  mood: CreatureMood;
  activeGift: ColorGiftId | null;
  /** 0..1 expanding crayon-paint pulse animation */
  paintPulse: number;
  /** Seconds remaining in joyful giggle/sing state */
  giggleTimer: number;
  /** 0..1 warm glow emitted by Wigglebean's belly & sprout */
  bellyGlow: number;
  /** 18 procedural IK legs radiating from Wigglebean's body */
  legs: CreatureLegState[];
  /** 3 charcoal crayon hair tufts bouncing with secondary motion */
  hairTufts: HairTuftState[];
  /** Colorful wax-crayon dust/sparkle ribbon trailing behind movement */
  trailPoints: TrailPoint[];

  /* Optional extended animation & physics helpers */
  bodyAngle?: number;
  curled?: boolean;
  coyoteTimer?: number;
  jumpBufferTimer?: number;
  blinkTimer?: number;
  eyeLookTarget?: Vec2 | null;
  sproutGrowth?: number;
  hugTargetPos?: Vec2 | null;
  gliding?: boolean;
  bubbleFloating?: boolean;
  zipTimer?: number;
  activeRailId?: string | null;
}

// ============================================================================
// Unified Input (Keyboard, Mouse/Touch, Gamepad)
// ============================================================================

export interface InputState {
  /** Horizontal movement intent in [-1, 1] */
  moveX: number;
  /** Vertical movement intent in [-1, 1] (-1 = up, +1 = down/curl) */
  moveY: number;
  /** Edge-triggered jump press this tick */
  jumpPressed: boolean;
  /** Sustained jump hold (variable jump height / glide) */
  jumpHeld: boolean;
  /** Edge-triggered Paint / Sparkle burst press */
  paintPressed: boolean;
  /** Edge-triggered Giggle / Sing press */
  gigglePressed: boolean;
  /** Edge-triggered Color Gift activation press */
  giftPressed: boolean;
  /** Optional sustained gift hold */
  giftHeld?: boolean;
  /** Pointer position converted into world coordinates, if active */
  pointerWorldPos: Vec2 | null;
  /** Raw pointer screen position in CSS pixels, if active */
  pointerScreenPos?: Vec2 | null;
  /** True while mouse button or touch finger is pressed on canvas */
  pointerDown: boolean;
  /** True when pointer/touch input is currently driving movement or painting */
  pointerActive: boolean;
}

export function createEmptyInputState(): InputState {
  return {
    moveX: 0,
    moveY: 0,
    jumpPressed: false,
    jumpHeld: false,
    paintPressed: false,
    gigglePressed: false,
    giftPressed: false,
    giftHeld: false,
    pointerWorldPos: null,
    pointerScreenPos: null,
    pointerDown: false,
    pointerActive: false,
  };
}

// ============================================================================
// Visual FX, Color Blooms & Page Transitions
// ============================================================================

export type ParticleKind =
  | 'wax-crumb'
  | 'sparkle'
  | 'petal'
  | 'bubble'
  | 'note'
  | 'heart'
  | 'ribbon'
  | 'confetti'
  | 'glow-mote';

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  alpha: number;
  age: number;
  maxAge: number;
  rotation: number;
  vRot: number;
  kind: ParticleKind;
  gravityScale?: number;
}

export interface ColorBloomWave {
  id: string;
  origin: Vec2;
  color: string;
  radius: number;
  maxRadius: number;
  progress: number;
}

export interface PageTurnTransition {
  active: boolean;
  fromPage: PageId;
  toPage: PageId;
  /** 0..1 progress across the physical paper page curl */
  progress: number;
  direction: 'forward' | 'back';
}

// ============================================================================
// Persistence, Studio & UI Snapshots
// ============================================================================

export interface SaveProgress {
  restoredColors: RainbowColor[];
  collectedSparkles: string[];
  collectedStickers: string[];
  paintedDoodles: string[];
  finaleCompleted: boolean;
  narrationEnabled: boolean;
  musicMuted: boolean;
  studioArtCount: number;
  seenOpeningStory?: boolean;
}

export function createDefaultSaveProgress(): SaveProgress {
  return {
    restoredColors: [],
    collectedSparkles: [],
    collectedStickers: [],
    paintedDoodles: [],
    finaleCompleted: false,
    narrationEnabled: true,
    musicMuted: false,
    studioArtCount: 0,
    seenOpeningStory: false,
  };
}

export interface StudioArtwork {
  id: string;
  title: string;
  createdAt: number;
  dataUrl: string;
  /** Optional thumbnail data URL for fast gallery grid display */
  thumbnailUrl?: string;
}

export interface ActiveSpeechBubble {
  speakerName: string;
  text: string;
  icon?: string;
  color: string;
  /** Optional audio manifest cue ID / storyData clipKey for studio replay */
  clipKey?: string;
  worldPos?: Vec2;
  remainingSeconds: number;
}

export interface GameSnapshot {
  mode: GameMode;
  currentPage: PageId;
  progress: SaveProgress;
  activeGift: ColorGiftId | null;
  biomeTitle: string;
  biomeSubtitle: string;
  biomeSparklesFound: number;
  biomeSparklesTotal: number;
  nearPortal: { targetPage: PageId; label: string } | null;
  speechBubble: ActiveSpeechBubble | null;
}

// ============================================================================
// Audio & Art Asset Manifests (ElevenLabs + Illustrated Art Pipeline)
// ============================================================================

export type AudioCueCategory = 'narration' | 'voice' | 'sfx' | 'music';

export interface AudioCueEntry {
  file: string;
  category: AudioCueCategory;
  durationSec: number;
  volume: number;
  loop: boolean;
  transcript?: string;
}

export interface AudioManifest {
  version: number;
  basePath: string;
  cues: Record<string, AudioCueEntry>;
  aliases?: Record<string, string>;
}

export interface ArtManifestEntry {
  id: string;
  path: string;
  width: number;
  height: number;
  purpose: string;
  paletteNotes?: string;
}

export interface ArtManifest {
  version?: number;
  assets: ArtManifestEntry[];
}

