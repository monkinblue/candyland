/**
 * Interactive Sketchbook Toys — pure simulation & update helpers for every living
 * crayon doodle in "Emma's Rainbow Sketchbook".
 *
 * Zero DOM / Canvas / Audio dependencies: the game loop feeds creature state + input in,
 * and receives (a) mutated doodle + visual state for `crayon-renderer` to paint with wax
 * strokes, 3-frame line boil & color blooms, (b) dynamic terrain (vine bridges, glowing
 * secret-ink clouds) for the physics controller, and (c) a list of `ToyEvent`s for SFX,
 * particles, narration and save persistence.
 *
 * Covers:
 *  - Paint / Sparkle bloom progression (Chicory-style tap-to-paint too!)
 *  - Flowers that dance & sway when Wigglebean giggles (Wandersong)
 *  - Springy trampolines (always bouncy; painted = full boing)
 *  - Musical rainbow chimes with Major Pentatonic escalation chains (Rayman Legends)
 *  - Permanent Green Belly-Sprout vine bridges growing out of `vine-anchor`s
 *  - Blue Bubble Geysers, rising rideable bubbles & pocket Bubble Float rides
 *  - Violet magnetic Pink-Zigzag Lightning Rails (Ribbon-Zip arc-length riding)
 *  - Yellow `secret-ink` cloud reveals (Tickle-Glow ripples, permanent once touched)
 *  - Golden firefly gentle hint breadcrumbs (+ Dad's pointer co-play fireflies)
 *  - Zero-death pastel recovery clouds (safe-anchor tracking + rainbow Bezier float home)
 *
 * All tuning numbers match `docs/indie-design-bible.md` (Sections 2–3, 6).
 */

import type {
  BiomeDefinition,
  Bounds,
  ColorGiftId,
  DoodleColor,
  InteractiveDoodle,
  NpcEntity,
  PageId,
  RainbowColor,
  SaveProgress,
  TerrainSegment,
  Vec2,
} from '../types/game';
import { CRAYON_PALETTE, GIFT_FOR_COLOR, isRainbowColor } from '../types/game';
import {
  closestPointOnPolyline,
  computeCurveAverageNormal,
  resolveDoodleHex,
  sampleCatmullRom,
  sampleVineBridgePath,
} from './levelUtils';

// ============================================================================
// Tuning (docs/indie-design-bible.md)
// ============================================================================

export const TOY_TUNING = {
  /** Standard jump launch speed — trampoline `bouncePower` multiplies this. */
  jumpVy: 570,
  /** Paint / Sparkle aura reach & bloom duration */
  paintRadius: 155,
  bloomSeconds: 0.68,
  /** Chicory-style direct pointer tap reach padding (added to doodle radius) */
  tapPadding: 34,
  /** Giggle / Sing */
  giggleRadius: 240,
  danceSeconds: 2.4,
  /** Trampolines */
  trampolineCooldown: 0.22,
  unpaintedBounceScale: 0.78,
  minUnpaintedBounceVy: 560,
  /** Chimes */
  chimeRingSeconds: 1.6,
  chimeTouchCooldown: 0.6,
  musicalChainWindow: 3,
  /** Green Belly-Sprout */
  sproutRadius: 175,
  vineGrowSeconds: 0.42,
  /** Blue Bubble */
  geyserRadius: 165,
  bubbleRiseVy: -160,
  bubbleBobAmplitude: 24,
  bubbleBobHz: 2.2,
  bubbleSteerSpeed: 220,
  bubbleDuration: 4,
  bubblePopHopVy: -440,
  geyserLiftVy: -230,
  geyserBubbleInterval: 0.16,
  maxRisingBubbles: 96,
  /** Violet Ribbon-Zip */
  railAttachRadius: 155,
  railTouchRadius: 46,
  railSpeed: 610,
  railBoostSpeed: 720,
  railAccel: 1400,
  railExitVy: -480,
  railExitCarry: 0.42,
  railRideOffset: 26,
  railReattachCooldown: 0.45,
  /** Yellow Tickle-Glow */
  glowRadius: 250,
  glowSeconds: 5,
  glowContextRadius: 220,
  secretSolidSeconds: 9,
  secretHintAlpha: 0.25,
  /** Golden firefly breadcrumbs */
  fireflyIdleSeconds: 12,
  fireflyTravel: 180,
  fireflyLifetime: 2.8,
  pointerFireflyCooldown: 0.12,
  maxFireflies: 24,
  /** Hover telegraph ("pulses gently when Wigglebean approaches") */
  hoverRadius: 210,
  /** Excited tippy-tappy legs near shards/stickers */
  excitedRadius: 280,
  /** Zero-death pastel recovery clouds */
  recoveryMargin: 85,
  recoverySeconds: 0.7,
  safeAnchorSeconds: 0.25,
  safeEdgeMargin: 40,
  softBounceVy: -480,
} as const;

/** Major Pentatonic escalation (C D E G A C5) in semitones above the biome root. */
export const PENTATONIC_SEMITONES: readonly number[] = [0, 2, 4, 7, 9, 12];

/** Paintable doodle types (collectibles & portals are always "painted"). */
const PAINTABLE_TYPES: ReadonlySet<string> = new Set([
  'flower',
  'trampoline',
  'chime',
  'vine-anchor',
  'bubble-geyser',
  'zigzag-rail',
  'secret-ink',
]);

const COLLECTIBLE_TYPES: ReadonlySet<string> = new Set(['sparkle', 'sticker', 'rainbow-shard']);

// ============================================================================
// Runtime State Types
// ============================================================================

/** Per-doodle animation state consumed by the crayon renderer. All 0..1 unless noted. */
export interface DoodleToyVisual {
  id: string;
  /** Proximity telegraph pulse (Wigglebean nearby) */
  hover: number;
  /** Giggle dance intensity (flowers sway, chimes wiggle) */
  dance: number;
  /** Seconds since the dance began (for sway phase) */
  danceTime: number;
  /** Trampoline compression (spring-driven, may overshoot below 0) */
  squash: number;
  squashVel: number;
  /** Chime ring / shimmer intensity */
  ring: number;
  /** Brush wobble from bumping/rolling through */
  wobble: number;
  /** Vine growth along its path (0 = bud, 1 = fully grown bridge) */
  growth: number;
  /** Dotted emerald preview arc alpha for unsprouted vine-anchors */
  previewAlpha: number;
  /** Secret-ink reveal alpha (faint `secretHintAlpha` hint when glow is close) */
  reveal: number;
  /** Seconds remaining of solid secret-ink (Infinity once permanent) */
  solidTimer: number;
  permanent: boolean;
  /** Collected fade-out (0 = present, 1 = gone) */
  collectFade: number;
  /** Portal / shard shimmer once activated */
  shimmer: number;
  /** Remaining touch cooldowns (seconds) */
  cooldown: number;
  /** Geyser bubble emitter accumulator */
  emitTimer: number;
  /** True while Wigglebean overlaps this doodle (edge detection) */
  touching: boolean;
}

export interface RisingBubble {
  id: number;
  x: number;
  y: number;
  baseX: number;
  radius: number;
  vy: number;
  wobblePhase: number;
  age: number;
  maxAge: number;
  topY: number;
  color: string;
}

export interface GlowRipple {
  id: number;
  origin: Vec2;
  radius: number;
  maxRadius: number;
  age: number;
  maxAge: number;
  color: string;
}

export interface FireflyHint {
  id: number;
  x: number;
  y: number;
  from: Vec2;
  to: Vec2;
  age: number;
  maxAge: number;
  phase: number;
  /** Doodle the firefly is guiding toward (null for Dad's pointer fireflies) */
  targetId: string | null;
  fromPointer: boolean;
  color: string;
}

export interface PastelCloudPoof {
  id: number;
  x: number;
  y: number;
  age: number;
  maxAge: number;
  radius: number;
  color: string;
}

interface RailPath {
  points: Vec2[];
  cum: number[];
  length: number;
}

export interface DoodleToyWorld {
  pageId: PageId;
  biomeColor: RainbowColor | 'rainbow';
  /** The biome's own Color Gift is always usable here (NPC teaches it within 500px). */
  biomeGift: ColorGiftId | null;
  bounds: Bounds;
  doodles: InteractiveDoodle[];
  visuals: Record<string, DoodleToyVisual>;
  bubbles: RisingBubble[];
  glowRipples: GlowRipple[];
  fireflies: FireflyHint[];
  poofs: PastelCloudPoof[];
  time: number;
  /** Seconds without progress/approach (drives firefly breadcrumbs) */
  noProgressTimer: number;
  pointerFireflyTimer: number;
  musicalChain: { step: number; timer: number };
  shardCollected: boolean;
  /** Seconds remaining of the passive Tickle-Glow aura */
  glowAuraTimer: number;
  railPaths: Record<string, RailPath>;
  nextId: number;
}

export interface ToyFrameInput {
  creaturePos: Vec2;
  creatureVel: Vec2;
  creatureRadius: number;
  grounded: boolean;
  paintPressed: boolean;
  gigglePressed: boolean;
  giftPressed?: boolean;
  /** Gifts unlocked from restored colors (the biome's own gift is always added). */
  unlockedGifts: readonly ColorGiftId[];
  /** Chicory-style direct tap/rub on a doodle (and Dad's co-play sparkle taps) */
  pointerTapWorld?: Vec2 | null;
  /** Live pointer hover/drag (Dad's golden firefly trail) */
  pointerDragWorld?: Vec2 | null;
  ridingRail?: boolean;
  inBubble?: boolean;
}

export type ToyEvent =
  | { kind: 'paint'; doodleId: string; doodleType: string; color: string; position: Vec2; note: number }
  | { kind: 'bloom-complete'; doodleId: string; position: Vec2 }
  | { kind: 'flower-dance'; doodleId: string; position: Vec2 }
  | { kind: 'flower-brush'; doodleId: string; position: Vec2 }
  | { kind: 'trampoline-bounce'; doodleId: string; position: Vec2; vy: number; painted: boolean; note: number }
  | { kind: 'chime'; doodleId: string; position: Vec2; note: number; chimeNote: number; sleepy: boolean }
  | { kind: 'vine-sprout'; doodleId: string; from: Vec2; to: Vec2 }
  | { kind: 'vine-grown'; doodleId: string; to: Vec2 }
  | { kind: 'geyser-wake'; doodleId: string; position: Vec2 }
  | { kind: 'glow-ripple'; origin: Vec2; radius: number }
  | { kind: 'secret-revealed'; doodleId: string; position: Vec2 }
  | { kind: 'secret-permanent'; doodleId: string; position: Vec2 }
  | { kind: 'collect-sparkle'; doodleId: string; position: Vec2; color: string; note: number }
  | { kind: 'collect-sticker'; doodleId: string; stickerId: string; position: Vec2; color: string }
  | { kind: 'collect-shard'; doodleId: string; position: Vec2; color: RainbowColor | null }
  | { kind: 'portal-near'; doodleId: string; targetPage: PageId; label: string; position: Vec2 }
  | { kind: 'portal-leave'; doodleId: string }
  | { kind: 'firefly-hint'; targetId: string | null; position: Vec2 }
  | { kind: 'cloud-poof'; position: Vec2 };

// ============================================================================
// Small math helpers (local, allocation-light)
// ============================================================================

function dist(a: Vec2, b: Vec2): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function approach(current: number, target: number, rate: number, dt: number): number {
  const step = rate * dt;
  if (current < target) return Math.min(target, current + step);
  return Math.max(target, current - step);
}

function easeOutBack(t: number): number {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  const x = t - 1;
  return 1 + c3 * x * x * x + c1 * x * x;
}

function cloneVec(v: Vec2): Vec2 {
  return { x: v.x, y: v.y };
}

function cubicBezier(p0: Vec2, p1: Vec2, p2: Vec2, p3: Vec2, t: number): Vec2 {
  const u = 1 - t;
  const a = u * u * u;
  const b = 3 * u * u * t;
  const c = 3 * u * t * t;
  const d = t * t * t;
  return {
    x: a * p0.x + b * p1.x + c * p2.x + d * p3.x,
    y: a * p0.y + b * p1.y + c * p2.y + d * p3.y,
  };
}

function doodleHex(color: DoodleColor): string {
  return resolveDoodleHex(color);
}

function cloneDoodle(d: InteractiveDoodle): InteractiveDoodle {
  return {
    ...d,
    position: cloneVec(d.position),
    pathPoints: d.pathPoints ? d.pathPoints.map(cloneVec) : undefined,
    targetPosition: d.targetPosition ? cloneVec(d.targetPosition) : undefined,
  };
}

function createVisual(id: string): DoodleToyVisual {
  return {
    id,
    hover: 0,
    dance: 0,
    danceTime: 0,
    squash: 0,
    squashVel: 0,
    ring: 0,
    wobble: 0,
    growth: 0,
    previewAlpha: 0,
    reveal: 0,
    solidTimer: 0,
    permanent: false,
    collectFade: 0,
    shimmer: 0,
    cooldown: 0,
    emitTimer: 0,
    touching: false,
  };
}

// ============================================================================
// Path helpers (vines & rails)
// ============================================================================

/** Resolves the full path a vine-anchor grows along (anchor → target). */
export function getVinePath(doodle: InteractiveDoodle): Vec2[] {
  if (doodle.pathPoints && doodle.pathPoints.length >= 2) return doodle.pathPoints;
  const target = doodle.targetPosition ?? { x: doodle.position.x + 240, y: doodle.position.y };
  return sampleVineBridgePath(doodle.position, target, 34, 14);
}

/** Truncates a polyline to the first `fraction` (0..1) of its arc length. */
export function truncatePolyline(points: readonly Vec2[], fraction: number): Vec2[] {
  if (points.length < 2) return points.map(cloneVec);
  const f = clamp01(fraction);
  if (f >= 1) return points.map(cloneVec);
  let total = 0;
  for (let i = 0; i < points.length - 1; i++) total += dist(points[i], points[i + 1]);
  const goal = total * f;
  const out: Vec2[] = [cloneVec(points[0])];
  let acc = 0;
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i];
    const b = points[i + 1];
    const seg = dist(a, b);
    if (acc + seg >= goal) {
      const t = seg > 1e-6 ? (goal - acc) / seg : 0;
      out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
      return out;
    }
    out.push(cloneVec(b));
    acc += seg;
  }
  return out;
}

function buildRailPath(doodle: InteractiveDoodle): RailPath {
  const raw = doodle.pathPoints && doodle.pathPoints.length >= 2
    ? doodle.pathPoints
    : [doodle.position, doodle.targetPosition ?? { x: doodle.position.x + 300, y: doodle.position.y }];
  // Gently round Emma's crisp zigzag corners for silky 60fps riding (render stays crisp!).
  const points = raw.length > 2 ? sampleCatmullRom(raw, 3, false) : raw.map(cloneVec);
  const cum: number[] = [0];
  for (let i = 1; i < points.length; i++) cum.push(cum[i - 1] + dist(points[i - 1], points[i]));
  return { points, cum, length: cum[cum.length - 1] };
}

function getRailPath(world: DoodleToyWorld, doodle: InteractiveDoodle): RailPath {
  let path = world.railPaths[doodle.id];
  if (!path) {
    path = buildRailPath(doodle);
    world.railPaths[doodle.id] = path;
  }
  return path;
}

/** Samples a rail at arc-length `s`, returning position & unit tangent. */
export function sampleRailAt(
  world: DoodleToyWorld,
  rail: InteractiveDoodle,
  s: number,
): { point: Vec2; tangent: Vec2; length: number } {
  const path = getRailPath(world, rail);
  const { points, cum, length } = path;
  if (points.length < 2 || length <= 0) {
    return { point: cloneVec(rail.position), tangent: { x: 1, y: 0 }, length: 0 };
  }
  const clamped = Math.max(0, Math.min(length, s));
  // Binary search segment
  let lo = 0;
  let hi = cum.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (cum[mid] <= clamped) lo = mid;
    else hi = mid;
  }
  const a = points[lo];
  const b = points[hi];
  const segLen = cum[hi] - cum[lo];
  const t = segLen > 1e-6 ? (clamped - cum[lo]) / segLen : 0;
  const tx = b.x - a.x;
  const ty = b.y - a.y;
  const tl = Math.hypot(tx, ty) || 1;
  return {
    point: { x: a.x + tx * t, y: a.y + ty * t },
    tangent: { x: tx / tl, y: ty / tl },
    length,
  };
}

function projectOntoRail(world: DoodleToyWorld, rail: InteractiveDoodle, pos: Vec2): { s: number; distance: number; point: Vec2 } {
  const path = getRailPath(world, rail);
  const hit = closestPointOnPolyline(pos, path.points);
  const i = hit.segmentIndex;
  const segLen = (path.cum[i + 1] ?? path.cum[i]) - path.cum[i];
  return { s: path.cum[i] + segLen * hit.t, distance: Math.sqrt(hit.distSq), point: hit.point };
}

// ============================================================================
// World Creation & Save Restore
// ============================================================================

/**
 * Builds the live toy world for a page. Doodles are deep-cloned so the biome
 * definition stays pristine; saved progress re-blooms painted doodles, re-grows
 * vines, hides collected sparkles/stickers and lights restored shards & portals.
 */
export function createDoodleToyWorld(
  biome: BiomeDefinition,
  progress?: SaveProgress | null,
): DoodleToyWorld {
  const doodles = biome.doodles.map(cloneDoodle);
  const visuals: Record<string, DoodleToyVisual> = {};
  const painted = new Set(progress?.paintedDoodles ?? []);
  const sparkles = new Set(progress?.collectedSparkles ?? []);
  const stickers = new Set(progress?.collectedStickers ?? []);
  const restored = new Set<string>(progress?.restoredColors ?? []);
  const biomeRestored = isRainbowColor(biome.color) && restored.has(biome.color);

  for (const d of doodles) {
    const v = createVisual(d.id);
    visuals[d.id] = v;

    if (painted.has(d.id) && PAINTABLE_TYPES.has(d.type)) {
      d.painted = true;
      d.bloomProgress = 1;
      if (d.type === 'vine-anchor') {
        d.activated = true;
        v.growth = 1;
      }
      if (d.type === 'secret-ink') {
        d.activated = true;
        v.reveal = 1;
        v.permanent = true;
        v.solidTimer = Number.POSITIVE_INFINITY;
      }
    }
    if (d.painted && d.type === 'vine-anchor' && d.activated) v.growth = 1;

    if (d.type === 'sparkle' && sparkles.has(d.id)) {
      d.activated = true;
      v.collectFade = 1;
    }
    if (d.type === 'sticker' && d.stickerId && stickers.has(d.stickerId)) {
      d.activated = true;
      v.collectFade = 1;
    }
    if (d.type === 'rainbow-shard' && biomeRestored) {
      d.activated = true;
      v.collectFade = 1;
    }
    if (d.type === 'portal' && biomeRestored) {
      d.activated = true;
      v.shimmer = 1;
    }
  }

  return {
    pageId: biome.id,
    biomeColor: biome.color,
    biomeGift: biome.gift ?? (isRainbowColor(biome.color) ? GIFT_FOR_COLOR[biome.color] : null),
    bounds: { ...biome.worldBounds },
    doodles,
    visuals,
    bubbles: [],
    glowRipples: [],
    fireflies: [],
    poofs: [],
    time: 0,
    noProgressTimer: 0,
    pointerFireflyTimer: 0,
    musicalChain: { step: -1, timer: 0 },
    shardCollected: biomeRestored,
    glowAuraTimer: 0,
    railPaths: {},
    nextId: 1,
  };
}

/** Lookup helper. */
export function getToyDoodle(world: DoodleToyWorld, id: string): InteractiveDoodle | undefined {
  return world.doodles.find((d) => d.id === id);
}

function visualOf(world: DoodleToyWorld, d: InteractiveDoodle): DoodleToyVisual {
  let v = world.visuals[d.id];
  if (!v) {
    v = createVisual(d.id);
    world.visuals[d.id] = v;
  }
  return v;
}

/** True when the gift may be used here (unlocked globally, or this biome's own gift). */
export function isGiftAvailable(
  world: DoodleToyWorld,
  gift: ColorGiftId | undefined,
  unlocked: readonly ColorGiftId[],
): boolean {
  if (!gift) return true;
  return world.biomeGift === gift || unlocked.includes(gift);
}

function nextMusicalStep(world: DoodleToyWorld): number {
  const chain = world.musicalChain;
  chain.step = chain.timer > 0 ? Math.min(chain.step + 1, PENTATONIC_SEMITONES.length - 1) : 0;
  chain.timer = TOY_TUNING.musicalChainWindow;
  return chain.step;
}

function isCollectibleVisible(d: InteractiveDoodle, v: DoodleToyVisual): boolean {
  return !d.hiddenUntilGlow || v.reveal >= 0.35 || d.painted && d.bloomProgress >= 0.35;
}

// ============================================================================
// Actions (Paint, Sprout, Glow, Giggle)
// ============================================================================

/**
 * Paints a single doodle (bloom 0 → 1 over 680ms) and triggers its toy reaction.
 * Returns true if anything new happened.
 */
export function paintDoodle(
  world: DoodleToyWorld,
  d: InteractiveDoodle,
  unlocked: readonly ColorGiftId[],
  events: ToyEvent[],
): boolean {
  if (!PAINTABLE_TYPES.has(d.type)) return false;
  const v = visualOf(world, d);

  if (d.type === 'secret-ink') {
    // Painting a glowing secret-ink cloud directly makes it permanently solid.
    if (v.reveal <= 0.05 && !isGiftAvailable(world, 'glow', unlocked)) return false;
    const wasPermanent = v.permanent;
    v.reveal = 1;
    v.permanent = true;
    v.solidTimer = Number.POSITIVE_INFINITY;
    d.activated = true;
    if (!d.painted) {
      d.painted = true;
      events.push({
        kind: 'paint',
        doodleId: d.id,
        doodleType: d.type,
        color: doodleHex(d.color),
        position: cloneVec(d.position),
        note: nextMusicalStep(world),
      });
    }
    if (!wasPermanent) events.push({ kind: 'secret-permanent', doodleId: d.id, position: cloneVec(d.position) });
    return true;
  }

  if (d.type === 'vine-anchor') {
    return sproutVine(world, d, unlocked, events);
  }

  if (d.painted) {
    // Already colorful: repaint = a joyful wiggle + chime ring (never a dead input!)
    v.wobble = 1;
    if (d.type === 'chime') ringChime(world, d, false, events);
    return false;
  }

  d.painted = true;
  v.wobble = 1;
  events.push({
    kind: 'paint',
    doodleId: d.id,
    doodleType: d.type,
    color: doodleHex(d.color),
    position: cloneVec(d.position),
    note: nextMusicalStep(world),
  });

  if (d.type === 'bubble-geyser') {
    d.activated = true;
    events.push({ kind: 'geyser-wake', doodleId: d.id, position: cloneVec(d.position) });
  } else if (d.type === 'chime') {
    ringChime(world, d, false, events);
  } else if (d.type === 'zigzag-rail') {
    d.activated = true;
    v.shimmer = 1;
  } else if (d.type === 'flower') {
    v.dance = Math.max(v.dance, 0.6);
    v.danceTime = 0;
  }
  return true;
}

/** Grows a permanent emerald vine bridge out of a vine-anchor bud (420ms). */
export function sproutVine(
  world: DoodleToyWorld,
  d: InteractiveDoodle,
  unlocked: readonly ColorGiftId[],
  events: ToyEvent[],
): boolean {
  if (d.type !== 'vine-anchor') return false;
  const v = visualOf(world, d);
  if (d.activated) {
    v.wobble = 1;
    return false;
  }
  if (!isGiftAvailable(world, d.requiredGift ?? 'sprout', unlocked)) {
    // Not unlocked yet: the bud still giggles & wiggles so the press is never "dead".
    v.wobble = 1;
    v.previewAlpha = 1;
    return false;
  }
  d.painted = true;
  d.activated = true;
  v.wobble = 1;
  const path = getVinePath(d);
  const to = path[path.length - 1] ?? d.position;
  events.push({
    kind: 'paint',
    doodleId: d.id,
    doodleType: d.type,
    color: doodleHex(d.color),
    position: cloneVec(d.position),
    note: nextMusicalStep(world),
  });
  events.push({ kind: 'vine-sprout', doodleId: d.id, from: cloneVec(d.position), to: cloneVec(to) });
  return true;
}

function ringChime(world: DoodleToyWorld, d: InteractiveDoodle, sleepy: boolean, events: ToyEvent[]): void {
  const v = visualOf(world, d);
  v.ring = 1;
  v.cooldown = TOY_TUNING.chimeTouchCooldown;
  events.push({
    kind: 'chime',
    doodleId: d.id,
    position: cloneVec(d.position),
    note: nextMusicalStep(world),
    chimeNote: d.chimeNote ?? 0,
    sleepy,
  });
}

/**
 * Emits a Yellow Tickle-Glow ripple (250px, 5s). Every `secret-ink` doodle caught
 * becomes solid lemon-gold for 9s; sleepy chimes wake; hidden stickers appear.
 */
export function triggerTickleGlow(world: DoodleToyWorld, origin: Vec2, events: ToyEvent[]): void {
  world.glowRipples.push({
    id: world.nextId++,
    origin: cloneVec(origin),
    radius: 0,
    maxRadius: TOY_TUNING.glowRadius,
    age: 0,
    maxAge: TOY_TUNING.glowSeconds,
    color: CRAYON_PALETTE.sunGold,
  });
  world.glowAuraTimer = TOY_TUNING.glowSeconds;
  events.push({ kind: 'glow-ripple', origin: cloneVec(origin), radius: TOY_TUNING.glowRadius });
  applyGlowAt(world, origin, TOY_TUNING.glowRadius, events);
}

function applyGlowAt(world: DoodleToyWorld, origin: Vec2, radius: number, events: ToyEvent[]): void {
  for (const d of world.doodles) {
    const v = visualOf(world, d);
    const reach = radius + d.radius * 0.6;
    if (dist(origin, d.position) > reach) continue;
    if (d.type === 'secret-ink') {
      const wasSolid = v.solidTimer > 0;
      v.solidTimer = v.permanent ? Number.POSITIVE_INFINITY : Math.max(v.solidTimer, TOY_TUNING.secretSolidSeconds);
      if (!wasSolid) events.push({ kind: 'secret-revealed', doodleId: d.id, position: cloneVec(d.position) });
    } else if (d.hiddenUntilGlow && !d.activated) {
      if (v.reveal < 0.35) events.push({ kind: 'secret-revealed', doodleId: d.id, position: cloneVec(d.position) });
      v.reveal = Math.max(v.reveal, 0.4);
      v.solidTimer = Math.max(v.solidTimer, TOY_TUNING.secretSolidSeconds);
      // Once found by glow, hidden collectibles stay visible for good.
      v.permanent = true;
    } else if (d.type === 'chime' && !d.painted) {
      d.painted = true;
      events.push({
        kind: 'paint',
        doodleId: d.id,
        doodleType: d.type,
        color: doodleHex(d.color),
        position: cloneVec(d.position),
        note: nextMusicalStep(world),
      });
      ringChime(world, d, true, events);
    }
  }
}

/**
 * Giggle / Sing: flowers within 240px dance, chimes ring softly, and (with Tickle-Glow)
 * a golden glow ripple blooms. Returns ids of NPCs who should giggle & hop back.
 */
export function triggerGiggle(
  world: DoodleToyWorld,
  origin: Vec2,
  unlocked: readonly ColorGiftId[],
  events: ToyEvent[],
  npcs: readonly NpcEntity[] = [],
): string[] {
  const r = TOY_TUNING.giggleRadius;
  for (const d of world.doodles) {
    const v = visualOf(world, d);
    const dd = dist(origin, d.position);
    if (dd > r + d.radius) continue;
    if (d.type === 'flower') {
      v.dance = 1;
      v.danceTime = 0;
      events.push({ kind: 'flower-dance', doodleId: d.id, position: cloneVec(d.position) });
    } else if (d.type === 'chime') {
      if (v.cooldown <= 0) ringChime(world, d, !d.painted, events);
    } else if (d.type === 'trampoline' || d.type === 'vine-anchor' || d.type === 'bubble-geyser') {
      v.wobble = Math.max(v.wobble, 0.7);
    } else if (d.type === 'zigzag-rail') {
      v.ring = Math.max(v.ring, 0.8);
    }
  }
  if (isGiftAvailable(world, 'glow', unlocked)) {
    triggerTickleGlow(world, origin, events);
  }
  return npcs.filter((n) => dist(origin, n.position) <= r + (n.radius ?? 56)).map((n) => n.id);
}

function paintAround(
  world: DoodleToyWorld,
  origin: Vec2,
  unlocked: readonly ColorGiftId[],
  events: ToyEvent[],
): boolean {
  let any = false;
  let glowContext = false;
  for (const d of world.doodles) {
    if (!PAINTABLE_TYPES.has(d.type)) continue;
    const dd = dist(origin, d.position);
    if (d.type === 'secret-ink' || (d.type === 'chime' && !d.painted)) {
      if (dd <= TOY_TUNING.glowContextRadius + d.radius * 0.5) glowContext = true;
    }
    let reach: number = TOY_TUNING.paintRadius;
    if (d.type === 'vine-anchor') reach = TOY_TUNING.sproutRadius;
    else if (d.type === 'bubble-geyser') reach = TOY_TUNING.geyserRadius;
    else if (d.type === 'zigzag-rail') {
      // Rails are long: measure to the nearest point along the ribbon.
      const proj = projectOntoRail(world, d, origin);
      if (proj.distance <= TOY_TUNING.railAttachRadius) any = paintDoodle(world, d, unlocked, events) || any;
      continue;
    }
    if (d.type === 'secret-ink') {
      const v = visualOf(world, d);
      if (v.solidTimer <= 0 && v.reveal < 0.5) continue;
    }
    if (dd <= reach + d.radius * 0.35) any = paintDoodle(world, d, unlocked, events) || any;
  }
  if (glowContext && isGiftAvailable(world, 'glow', unlocked)) {
    triggerTickleGlow(world, origin, events);
    any = true;
  }
  return any;
}

/** Finds the doodle directly under a pointer tap (Chicory-style direct painting). */
export function findDoodleAtPoint(world: DoodleToyWorld, p: Vec2): InteractiveDoodle | null {
  let best: InteractiveDoodle | null = null;
  let bestD = Number.POSITIVE_INFINITY;
  for (const d of world.doodles) {
    if (COLLECTIBLE_TYPES.has(d.type)) continue;
    let dd: number;
    if (d.type === 'zigzag-rail') dd = projectOntoRail(world, d, p).distance;
    else dd = dist(p, d.position);
    if (dd <= d.radius + TOY_TUNING.tapPadding && dd < bestD) {
      best = d;
      bestD = dd;
    }
  }
  return best;
}

// ============================================================================
// Contextual Gift Resolver (Section 3.1 "Smart Magic" Rule)
// ============================================================================

export interface ContextualGiftAction {
  gift: ColorGiftId;
  doodleId: string | null;
  target: Vec2 | null;
}

/**
 * Resolves which Rainbow Gift a Paint/Gift press should fire, by context priority:
 * zigzag-rail → vine-anchor → bubble-geyser → secret-ink/sleepy chime → trampoline/ground
 * bounce → airborne bubble float. (Glide is hold-Jump and handled by the controller.)
 */
export function resolveContextualGift(
  world: DoodleToyWorld,
  pos: Vec2,
  opts: { airborne: boolean; giftPressed: boolean; onRail?: boolean; unlocked: readonly ColorGiftId[] },
): ContextualGiftAction | null {
  const has = (g: ColorGiftId): boolean => isGiftAvailable(world, g, opts.unlocked);

  const nearest = (type: string, radius: number, filter?: (d: InteractiveDoodle) => boolean): InteractiveDoodle | null => {
    let best: InteractiveDoodle | null = null;
    let bestD = Number.POSITIVE_INFINITY;
    for (const d of world.doodles) {
      if (d.type !== type) continue;
      if (filter && !filter(d)) continue;
      const dd = type === 'zigzag-rail' ? projectOntoRail(world, d, pos).distance : dist(pos, d.position);
      if (dd <= radius && dd < bestD) {
        best = d;
        bestD = dd;
      }
    }
    return best;
  };

  if (has('zigzag') && !opts.onRail) {
    const rail = nearest('zigzag-rail', TOY_TUNING.railAttachRadius);
    if (rail) return { gift: 'zigzag', doodleId: rail.id, target: cloneVec(rail.position) };
  }
  if (has('sprout')) {
    const vine = nearest('vine-anchor', TOY_TUNING.sproutRadius, (d) => !d.activated);
    if (vine) return { gift: 'sprout', doodleId: vine.id, target: vine.targetPosition ? cloneVec(vine.targetPosition) : null };
  }
  if (has('bubble')) {
    const geyser = nearest('bubble-geyser', TOY_TUNING.geyserRadius);
    if (geyser) return { gift: 'bubble', doodleId: geyser.id, target: geyser.targetPosition ? cloneVec(geyser.targetPosition) : null };
  }
  if (has('glow')) {
    const ink = nearest('secret-ink', TOY_TUNING.glowContextRadius) ??
      nearest('chime', TOY_TUNING.glowContextRadius, (d) => !d.painted);
    if (ink) return { gift: 'glow', doodleId: ink.id, target: cloneVec(ink.position) };
  }
  if (has('bounce')) {
    const tramp = nearest('trampoline', 120);
    if (tramp) return { gift: 'bounce', doodleId: tramp.id, target: cloneVec(tramp.position) };
    if (opts.giftPressed && !opts.airborne) return { gift: 'bounce', doodleId: null, target: null };
  }
  if (has('bubble') && opts.airborne && opts.giftPressed && !opts.onRail) {
    return { gift: 'bubble', doodleId: null, target: null };
  }
  return null;
}

// ============================================================================
// Master Per-Tick Update
// ============================================================================

/**
 * Advances every toy by `dt` seconds (call once per fixed 60Hz tick) and returns
 * the events that happened this tick. Mutates `world.doodles` & `world.visuals`.
 */
export function updateDoodleToys(world: DoodleToyWorld, dt: number, input: ToyFrameInput): ToyEvent[] {
  const events: ToyEvent[] = [];
  const pos = input.creaturePos;
  const R = input.creatureRadius;
  const unlocked = input.unlockedGifts;
  world.time += dt;

  if (world.musicalChain.timer > 0) world.musicalChain.timer = Math.max(0, world.musicalChain.timer - dt);
  if (world.glowAuraTimer > 0) world.glowAuraTimer = Math.max(0, world.glowAuraTimer - dt);
  if (world.pointerFireflyTimer > 0) world.pointerFireflyTimer -= dt;

  // --- 1. Button actions -----------------------------------------------------
  if (input.paintPressed) paintAround(world, pos, unlocked, events);
  if (input.gigglePressed) triggerGiggle(world, pos, unlocked, events);

  // --- 2. Pointer co-play (tap-to-paint, Dad's golden fireflies) -------------
  if (input.pointerTapWorld) {
    const hit = findDoodleAtPoint(world, input.pointerTapWorld);
    if (hit) {
      const v = visualOf(world, hit);
      if (!paintDoodle(world, hit, unlocked, events)) {
        v.wobble = 1;
        if (hit.type === 'flower') {
          v.dance = 1;
          v.danceTime = 0;
          events.push({ kind: 'flower-dance', doodleId: hit.id, position: cloneVec(hit.position) });
        } else if (hit.type === 'chime' && v.cooldown <= 0) {
          ringChime(world, hit, !hit.painted, events);
        }
      }
    } else {
      spawnPointerFirefly(world, input.pointerTapWorld, 3);
    }
  }
  if (input.pointerDragWorld && world.pointerFireflyTimer <= 0) {
    spawnPointerFirefly(world, input.pointerDragWorld, 1);
    world.pointerFireflyTimer = TOY_TUNING.pointerFireflyCooldown;
  }

  // --- 3. Contact & proximity ------------------------------------------------
  let nearInteresting = false;
  for (const d of world.doodles) {
    const v = visualOf(world, d);
    if (v.cooldown > 0) v.cooldown = Math.max(0, v.cooldown - dt);

    const isRail = d.type === 'zigzag-rail';
    const dd = isRail ? projectOntoRail(world, d, pos).distance : dist(pos, d.position);

    // Hover telegraph
    const hoverTarget = dd < TOY_TUNING.hoverRadius + d.radius ? 1 - dd / (TOY_TUNING.hoverRadius + d.radius) : 0;
    v.hover = approach(v.hover, hoverTarget, 4, dt);

    if (!d.activated && (COLLECTIBLE_TYPES.has(d.type) || (PAINTABLE_TYPES.has(d.type) && !d.painted))) {
      if (dd < 220 && isCollectibleVisible(d, v)) nearInteresting = true;
    }

    const touching = dd <= d.radius + R;
    const wasTouching = v.touching;
    const justTouched = touching && !wasTouching;
    const justLeft = !touching && wasTouching;
    v.touching = touching;

    switch (d.type) {
      case 'sparkle':
      case 'sticker':
      case 'rainbow-shard': {
        if (!d.activated && touching && isCollectibleVisible(d, v)) collect(world, d, events);
        break;
      }
      case 'trampoline': {
        // Land on top while falling → boing (painted = full power, faded = gentle bounce)
        const above = pos.y < d.position.y + 6;
        const horiz = Math.abs(pos.x - d.position.x) <= d.radius + R * 0.4;
        const vertical = d.position.y - pos.y <= R + 22;
        if (input.creatureVel.y > 40 && above && horiz && vertical && v.cooldown <= 0 && !input.ridingRail) {
          const power = d.bouncePower ?? 1.48;
          const full = TOY_TUNING.jumpVy * power;
          const vy = d.painted ? full : Math.max(TOY_TUNING.minUnpaintedBounceVy, full * TOY_TUNING.unpaintedBounceScale);
          v.squash = 1;
          v.squashVel = 0;
          v.cooldown = TOY_TUNING.trampolineCooldown;
          d.activated = true;
          events.push({
            kind: 'trampoline-bounce',
            doodleId: d.id,
            position: cloneVec(d.position),
            vy: -vy,
            painted: d.painted,
            note: nextMusicalStep(world),
          });
        }
        break;
      }
      case 'chime': {
        if (justTouched && v.cooldown <= 0) ringChime(world, d, !d.painted, events);
        break;
      }
      case 'flower': {
        if (justTouched && (Math.abs(input.creatureVel.x) > 60 || Math.abs(input.creatureVel.y) > 120)) {
          v.wobble = 1;
          events.push({ kind: 'flower-brush', doodleId: d.id, position: cloneVec(d.position) });
        }
        break;
      }
      case 'portal': {
        if (justTouched && d.targetPage) {
          v.ring = 1;
          events.push({
            kind: 'portal-near',
            doodleId: d.id,
            targetPage: d.targetPage,
            label: d.label ?? 'Rainbow Hub',
            position: cloneVec(d.position),
          });
        } else if (justLeft) {
          v.ring = 0;
          events.push({ kind: 'portal-leave', doodleId: d.id });
        }
        break;
      }
      case 'secret-ink': {
        // Standing on a glowing secret-ink cloud makes it permanently solid.
        if (v.solidTimer > 0 && !v.permanent && input.grounded && d.pathPoints) {
          const hit = closestPointOnPolyline({ x: pos.x, y: pos.y + R }, d.pathPoints);
          if (hit.distSq < 18 * 18) {
            v.permanent = true;
            v.solidTimer = Number.POSITIVE_INFINITY;
            d.activated = true;
            d.painted = true;
            events.push({ kind: 'secret-permanent', doodleId: d.id, position: cloneVec(d.position) });
          }
        }
        break;
      }
      default:
        break;
    }
  }

  // Passive Tickle-Glow lantern (120px) keeps nearby secret-ink hinted while unlocked.
  if (isGiftAvailable(world, 'glow', unlocked)) {
    for (const d of world.doodles) {
      if (d.type !== 'secret-ink' && !d.hiddenUntilGlow) continue;
      const v = visualOf(world, d);
      if (dist(pos, d.position) < 120 + d.radius && v.reveal < TOY_TUNING.secretHintAlpha) {
        v.reveal = TOY_TUNING.secretHintAlpha;
      }
    }
  }

  // --- 4. Animate visuals ----------------------------------------------------
  animateVisuals(world, dt, pos, R, events);

  // --- 5. Geyser bubbles, glow ripples, fireflies, poofs ---------------------
  updateRisingBubbles(world, dt);
  updateGlowRipples(world, dt, events);

  const progressed = events.some((e) =>
    e.kind === 'paint' || e.kind === 'collect-sparkle' || e.kind === 'collect-sticker' ||
    e.kind === 'collect-shard' || e.kind === 'vine-sprout' || e.kind === 'secret-permanent');
  if (progressed || nearInteresting) world.noProgressTimer = 0;
  else world.noProgressTimer += dt;
  if (world.noProgressTimer >= TOY_TUNING.fireflyIdleSeconds) {
    world.noProgressTimer = 0;
    const target = spawnHintFirefly(world, pos);
    if (target) events.push({ kind: 'firefly-hint', targetId: target.id, position: cloneVec(pos) });
  }
  updateFireflies(world, dt);
  updatePoofs(world, dt);

  return events;
}

function collect(world: DoodleToyWorld, d: InteractiveDoodle, events: ToyEvent[]): void {
  d.activated = true;
  const v = visualOf(world, d);
  v.shimmer = 1;
  world.noProgressTimer = 0;
  if (d.type === 'sparkle') {
    events.push({
      kind: 'collect-sparkle',
      doodleId: d.id,
      position: cloneVec(d.position),
      color: doodleHex(d.color),
      note: nextMusicalStep(world),
    });
  } else if (d.type === 'sticker') {
    events.push({
      kind: 'collect-sticker',
      doodleId: d.id,
      stickerId: d.stickerId ?? d.id,
      position: cloneVec(d.position),
      color: doodleHex(d.color),
    });
  } else if (d.type === 'rainbow-shard') {
    world.shardCollected = true;
    const color = isRainbowColor(String(d.color)) ? (d.color as RainbowColor) : null;
    events.push({ kind: 'collect-shard', doodleId: d.id, position: cloneVec(d.position), color });
    // Light every return portal on the page (Sketchbook Page-Curl Return Portal!)
    for (const p of world.doodles) {
      if (p.type === 'portal') {
        p.activated = true;
        visualOf(world, p).shimmer = 1;
      }
    }
    // Every faded doodle blooms into color with the shard's Gris-style wave.
    for (const o of world.doodles) {
      if (o.type === 'flower' || o.type === 'chime' || o.type === 'trampoline') o.painted = true;
    }
  }
}

function animateVisuals(world: DoodleToyWorld, dt: number, pos: Vec2, R: number, events: ToyEvent[]): void {
  for (const d of world.doodles) {
    const v = visualOf(world, d);

    // Bloom progression
    if (d.painted && d.bloomProgress < 1) {
      d.bloomProgress = Math.min(1, d.bloomProgress + dt / TOY_TUNING.bloomSeconds);
      if (d.bloomProgress >= 1) events.push({ kind: 'bloom-complete', doodleId: d.id, position: cloneVec(d.position) });
    }

    // Dance & wobble & ring decay
    if (v.dance > 0) {
      v.danceTime += dt;
      v.dance = Math.max(0, v.dance - dt / TOY_TUNING.danceSeconds);
    }
    v.wobble = Math.max(0, v.wobble - dt * 2.2);
    if (d.type !== 'portal') v.ring = Math.max(0, v.ring - dt / TOY_TUNING.chimeRingSeconds);

    // Trampoline squash spring (k=230, c=14.5 — matches Wigglebean's squash spring)
    if (d.type === 'trampoline') {
      const acc = -230 * v.squash - 14.5 * v.squashVel;
      v.squashVel += acc * dt;
      v.squash += v.squashVel * dt;
      if (Math.abs(v.squash) < 1e-3 && Math.abs(v.squashVel) < 1e-2) {
        v.squash = 0;
        v.squashVel = 0;
      }
    }

    // Vine growth (420ms, ease-out-back curl) + dotted preview arc near unsprouted buds
    if (d.type === 'vine-anchor') {
      if (d.activated && v.growth < 1) {
        v.growth = Math.min(1, v.growth + dt / TOY_TUNING.vineGrowSeconds);
        if (v.growth >= 1) {
          const path = getVinePath(d);
          events.push({ kind: 'vine-grown', doodleId: d.id, to: cloneVec(path[path.length - 1] ?? d.position) });
        }
      }
      const near = !d.activated && dist(pos, d.position) < TOY_TUNING.sproutRadius + R;
      v.previewAlpha = approach(v.previewAlpha, near ? 1 : 0, 3.5, dt);
    }

    // Secret-ink solidity timers & reveal alpha
    if (d.type === 'secret-ink' || d.hiddenUntilGlow) {
      if (!v.permanent && v.solidTimer > 0) {
        v.solidTimer = Math.max(0, v.solidTimer - dt);
      }
      const solid = v.permanent || v.solidTimer > 0;
      const target = solid ? 1 : v.reveal > TOY_TUNING.secretHintAlpha * 0.5 ? TOY_TUNING.secretHintAlpha : 0;
      // Fade out softly during the final 1.5s of a temporary reveal (gentle warning shimmer)
      const fadingTarget = !v.permanent && v.solidTimer > 0 && v.solidTimer < 1.5 ? 0.55 + 0.45 * Math.abs(Math.sin(world.time * 9)) : target;
      v.reveal = approach(v.reveal, fadingTarget, solid ? 3.2 : 0.8, dt);
      if (v.permanent) v.reveal = Math.max(v.reveal, 0.4);
    }

    // Collected fade & shimmer
    if (COLLECTIBLE_TYPES.has(d.type) && d.activated) v.collectFade = Math.min(1, v.collectFade + dt / 0.55);
    if (d.type !== 'portal' && d.type !== 'zigzag-rail') v.shimmer = Math.max(0, v.shimmer - dt * 0.8);
    else if (d.activated) v.shimmer = Math.max(v.shimmer, 0.6 + 0.4 * Math.sin(world.time * 2 + (d.phase ?? 0)));

    // Painted geysers emit rising rideable pastel bubbles
    if (d.type === 'bubble-geyser' && d.painted) {
      v.emitTimer += dt;
      while (v.emitTimer >= TOY_TUNING.geyserBubbleInterval) {
        v.emitTimer -= TOY_TUNING.geyserBubbleInterval;
        spawnGeyserBubble(world, d);
      }
    }
  }
}

// ============================================================================
// Dynamic Terrain (vine bridges & glowing secret-ink clouds)
// ============================================================================

export const TOY_TERRAIN_PREFIX = 'toy:';

/** True for terrain generated by toys (vines / secret ink), e.g. to skip safe-anchor logic. */
export function isToyTerrainId(id: string): boolean {
  return id.startsWith(TOY_TERRAIN_PREFIX);
}

/**
 * Returns terrain created by toys this frame: growing/grown emerald vine bridges
 * (walkable + climbable, permanent) and solid secret-ink clouds (one-way ribbons).
 * Concatenate with `biome.terrain` for collision & rendering.
 */
export function getToyTerrain(world: DoodleToyWorld): TerrainSegment[] {
  const out: TerrainSegment[] = [];
  for (const d of world.doodles) {
    const v = world.visuals[d.id];
    if (!v) continue;
    if (d.type === 'vine-anchor' && v.growth > 0.02) {
      const full = getVinePath(d);
      const grown = truncatePolyline(full, clamp01(easeOutBack(clamp01(v.growth))));
      if (grown.length < 2) continue;
      const first = full[0];
      const last = full[full.length - 1];
      const vertical = Math.abs(last.y - first.y) > Math.abs(last.x - first.x) * 1.2;
      out.push({
        id: `${TOY_TERRAIN_PREFIX}vine:${d.id}`,
        points: grown,
        surfaceNormal: vertical ? { x: last.x >= first.x ? -1 : 1, y: 0 } : computeCurveAverageNormal(grown),
        color: CRAYON_PALETTE.rainbowDeep.green,
        fillColor: undefined,
        strokeWidth: 16,
        bouncy: false,
        climbable: true,
        // Horizontal bridges are one-way ribbons (hop up through from below, land on top);
        // vertical trellises are solid climbable leaf-ladders for the 18 legs.
        ribbon: !vertical,
        closed: false,
        startsMuted: false,
      });
    } else if (d.type === 'secret-ink' && d.pathPoints && (v.permanent || v.solidTimer > 0)) {
      out.push({
        id: `${TOY_TERRAIN_PREFIX}ink:${d.id}`,
        points: d.pathPoints.map(cloneVec),
        surfaceNormal: { x: 0, y: -1 },
        color: CRAYON_PALETTE.sunGold,
        fillColor: CRAYON_PALETTE.rainbowSoft.yellow,
        strokeWidth: 12,
        bouncy: true,
        climbable: true,
        ribbon: true,
        closed: false,
        startsMuted: false,
      });
    }
  }
  return out;
}

// ============================================================================
// Blue Bubble Geysers & Bubble Float Rides
// ============================================================================

function spawnGeyserBubble(world: DoodleToyWorld, d: InteractiveDoodle): void {
  if (world.bubbles.length >= TOY_TUNING.maxRisingBubbles) world.bubbles.shift();
  const top = d.targetPosition ?? { x: d.position.x, y: d.position.y - 320 };
  const seed = (world.nextId * 9301 + 49297) % 233280;
  const rnd = seed / 233280;
  const radius = 9 + rnd * 16;
  const height = Math.max(60, d.position.y - top.y);
  const vy = -(150 + rnd * 90);
  world.bubbles.push({
    id: world.nextId++,
    x: d.position.x + (rnd - 0.5) * d.radius * 0.9,
    y: d.position.y - 8,
    baseX: d.position.x + (rnd - 0.5) * d.radius * 0.9,
    radius,
    vy,
    wobblePhase: rnd * Math.PI * 2,
    age: 0,
    maxAge: height / -vy + 0.35,
    topY: top.y,
    color: rnd > 0.66 ? CRAYON_PALETTE.rainbowSoft.violet : rnd > 0.33 ? CRAYON_PALETTE.rainbowSoft.blue : '#E2F6F4',
  });
}

function updateRisingBubbles(world: DoodleToyWorld, dt: number): void {
  const list = world.bubbles;
  for (let i = list.length - 1; i >= 0; i--) {
    const b = list[i];
    b.age += dt;
    b.y += b.vy * dt;
    b.x = b.baseX + Math.sin(b.age * 3.1 + b.wobblePhase) * 7;
    if (b.age >= b.maxAge || b.y < b.topY - 30) list.splice(i, 1);
  }
}

export interface GeyserColumn {
  doodleId: string;
  centerX: number;
  baseY: number;
  topY: number;
  halfWidth: number;
  liftVy: number;
}

/** Returns the painted geyser column containing `pos` (infinite bubble float while inside!). */
export function getGeyserColumnAt(world: DoodleToyWorld, pos: Vec2): GeyserColumn | null {
  for (const d of world.doodles) {
    if (d.type !== 'bubble-geyser' || !d.painted) continue;
    const top = d.targetPosition ?? { x: d.position.x, y: d.position.y - 320 };
    const halfWidth = Math.max(48, d.radius * 1.15);
    if (Math.abs(pos.x - d.position.x) > halfWidth) continue;
    if (pos.y > d.position.y + 30 || pos.y < top.y - 40) continue;
    return {
      doodleId: d.id,
      centerX: d.position.x,
      baseY: d.position.y,
      topY: top.y,
      halfWidth,
      liftVy: TOY_TUNING.geyserLiftVy,
    };
  }
  return null;
}

export interface BubbleRide {
  active: boolean;
  timeLeft: number;
  bobPhase: number;
  geyserId: string | null;
  /** 0..1 wobble for the iridescent soap-crayon bubble outline */
  wobble: number;
  radius: number;
}

export function createBubbleRide(geyserId: string | null = null, creatureRadius = 34): BubbleRide {
  return {
    active: true,
    timeLeft: TOY_TUNING.bubbleDuration,
    bobPhase: 0,
    geyserId,
    wobble: 1,
    radius: creatureRadius * 1.55,
  };
}

export interface BubbleRideStep {
  velocity: Vec2;
  popped: boolean;
  /** Set when popped by Jump: crisp playful hop velocity */
  hopVy: number | null;
}

/**
 * Advances a Bubble Float: buoyant rise (-160px/s), ±24px bob @2.2Hz, 220px/s steering,
 * 4s duration (infinite inside a painted geyser column, which lifts faster and
 * centers gently), and Jump pops it with a mid-air hop (-440px/s).
 */
export function updateBubbleRide(
  world: DoodleToyWorld,
  ride: BubbleRide,
  pos: Vec2,
  dt: number,
  moveX: number,
  jumpPressed: boolean,
): BubbleRideStep {
  if (!ride.active) return { velocity: { x: 0, y: 0 }, popped: true, hopVy: null };
  if (jumpPressed) {
    ride.active = false;
    return { velocity: { x: moveX * TOY_TUNING.bubbleSteerSpeed, y: TOY_TUNING.bubblePopHopVy }, popped: true, hopVy: TOY_TUNING.bubblePopHopVy };
  }
  ride.bobPhase += dt * Math.PI * 2 * TOY_TUNING.bubbleBobHz;
  ride.wobble = Math.max(0, ride.wobble - dt * 1.5);
  const column = getGeyserColumnAt(world, pos);
  const bobVy = Math.cos(ride.bobPhase) * TOY_TUNING.bubbleBobAmplitude * Math.PI * 2 * TOY_TUNING.bubbleBobHz * 0.5;
  let vy = TOY_TUNING.bubbleRiseVy + bobVy;
  let vx = moveX * TOY_TUNING.bubbleSteerSpeed;
  if (column) {
    ride.geyserId = column.doodleId;
    ride.timeLeft = TOY_TUNING.bubbleDuration;
    // Lift faster, then hover softly near the column top so Emma can steer off calmly.
    const nearTop = pos.y - column.topY;
    vy = nearTop > 20 ? column.liftVy + bobVy * 0.5 : bobVy * 0.6;
    if (Math.abs(moveX) < 0.1) vx += (column.centerX - pos.x) * 1.6;
  } else {
    ride.timeLeft -= dt;
  }
  if (pos.y < world.bounds.minY + 60) vy = Math.max(vy, 0);
  if (ride.timeLeft <= 0) {
    ride.active = false;
    return { velocity: { x: vx, y: -120 }, popped: true, hopVy: null };
  }
  return { velocity: { x: vx, y: vy }, popped: false, hopVy: null };
}

// ============================================================================
// Violet Zigzag Ribbon-Zip Rails
// ============================================================================

export interface RailRide {
  railId: string;
  /** Arc-length position along the rail polyline */
  s: number;
  /** +1 toward the rail's end, -1 toward its start */
  dir: 1 | -1;
  speed: number;
  /** Rider center (offset off the ribbon along its normal so the 18 legs skate on it) */
  pos: Vec2;
  tangent: Vec2;
  /** 0..1 harp-string vibration intensity for the renderer */
  vibration: number;
  elapsed: number;
}

export interface RailAttachCandidate {
  rail: InteractiveDoodle;
  s: number;
  distance: number;
  point: Vec2;
}

/**
 * Finds a rail Wigglebean can snap onto: within 155px when pressing Paint/Gift,
 * or within ~46px for touch-attach while airborne (only on painted/lit rails).
 */
export function findAttachableRail(
  world: DoodleToyWorld,
  pos: Vec2,
  opts: { pressed: boolean; unlocked: readonly ColorGiftId[]; excludeRailId?: string | null },
): RailAttachCandidate | null {
  let best: RailAttachCandidate | null = null;
  for (const d of world.doodles) {
    if (d.type !== 'zigzag-rail') continue;
    if (opts.excludeRailId && d.id === opts.excludeRailId) continue;
    if (!isGiftAvailable(world, d.requiredGift ?? 'zigzag', opts.unlocked)) continue;
    const radius = opts.pressed ? TOY_TUNING.railAttachRadius : d.painted ? TOY_TUNING.railTouchRadius : -1;
    if (radius < 0) continue;
    const proj = projectOntoRail(world, d, pos);
    if (proj.distance <= radius && (!best || proj.distance < best.distance)) {
      best = { rail: d, s: proj.s, distance: proj.distance, point: proj.point };
    }
  }
  return best;
}

function railRiderPos(point: Vec2, tangent: Vec2, dir: 1 | -1): Vec2 {
  // Left-hand normal in travel direction (matches computeSegmentNormal: up for rightward travel)
  const tx = tangent.x * dir;
  const ty = tangent.y * dir;
  let nx = ty;
  let ny = -tx;
  // Riding "backwards" along a rail should still keep the rider on top of mostly-flat ribbons.
  if (Math.abs(tangent.x) > 0.5 && ny > 0) {
    nx = -nx;
    ny = -ny;
  }
  return { x: point.x + nx * TOY_TUNING.railRideOffset, y: point.y + ny * TOY_TUNING.railRideOffset };
}

/**
 * Starts a Ribbon-Zip ride (also paints/lights the rail). Direction follows
 * Wigglebean's velocity/facing, defaulting toward the rail's far end.
 */
export function startRailRide(
  world: DoodleToyWorld,
  candidate: RailAttachCandidate,
  creatureVel: Vec2,
  facing: 1 | -1,
  events?: ToyEvent[],
): RailRide {
  const rail = candidate.rail;
  const v = visualOf(world, rail);
  if (!rail.painted) {
    rail.painted = true;
    if (events) {
      events.push({
        kind: 'paint',
        doodleId: rail.id,
        doodleType: rail.type,
        color: doodleHex(rail.color),
        position: cloneVec(rail.position),
        note: nextMusicalStep(world),
      });
    }
  }
  rail.activated = true;
  v.ring = 1;
  v.shimmer = 1;
  const sample = sampleRailAt(world, rail, candidate.s);
  const along = creatureVel.x * sample.tangent.x + creatureVel.y * sample.tangent.y;
  let dir: 1 | -1;
  if (Math.abs(along) > 60) dir = along >= 0 ? 1 : -1;
  else if (Math.abs(sample.tangent.x) > 0.3) dir = (facing * sample.tangent.x >= 0 ? 1 : -1);
  else dir = candidate.s < sample.length * 0.5 ? 1 : -1;
  // Starting right at an end? Always zoom inward.
  if (candidate.s <= 4) dir = 1;
  if (candidate.s >= sample.length - 4) dir = -1;
  return {
    railId: rail.id,
    s: candidate.s,
    dir,
    speed: Math.max(TOY_TUNING.railSpeed * 0.6, Math.abs(along)),
    pos: railRiderPos(sample.point, sample.tangent, dir),
    tangent: sample.tangent,
    vibration: 1,
    elapsed: 0,
  };
}

export interface RailRideStep {
  pos: Vec2;
  /** Current travel velocity (useful for squash/stretch smear & hair tuft lag) */
  velocity: Vec2;
  tangent: Vec2;
  finished: boolean;
  /** Launch velocity when leaving the rail (end reached or Jump pressed) */
  exitVelocity: Vec2 | null;
  jumpedOff: boolean;
}

/**
 * Advances a Ribbon-Zip ride: 610px/s cruise (720px/s holding toward travel), steering
 * the opposite way smoothly reverses, zero fall risk, and a graceful arc launch
 * (vy = -480) off the end or whenever Jump is pressed.
 */
export function updateRailRide(
  world: DoodleToyWorld,
  ride: RailRide,
  dt: number,
  moveX: number,
  jumpPressed: boolean,
): RailRideStep {
  const rail = world.doodles.find((d) => d.id === ride.railId);
  if (!rail) {
    return { pos: ride.pos, velocity: { x: 0, y: 0 }, tangent: ride.tangent, finished: true, exitVelocity: { x: 0, y: TOY_TUNING.railExitVy }, jumpedOff: false };
  }
  ride.elapsed += dt;
  const v = visualOf(world, rail);
  v.ring = Math.max(v.ring, 0.85);

  const sample0 = sampleRailAt(world, rail, ride.s);
  const travelX = sample0.tangent.x * ride.dir;
  let target: number = TOY_TUNING.railSpeed;
  if (Math.abs(moveX) > 0.2 && Math.abs(sample0.tangent.x) > 0.25) {
    if (Math.sign(moveX) === Math.sign(travelX)) target = TOY_TUNING.railBoostSpeed;
    else {
      // Steering against travel: brake smoothly, then reverse.
      ride.speed -= TOY_TUNING.railAccel * 1.6 * dt;
      if (ride.speed <= 40) {
        ride.dir = ride.dir === 1 ? -1 : 1;
        ride.speed = 120;
      }
      target = ride.speed;
    }
  }
  ride.speed = approach(ride.speed, target, TOY_TUNING.railAccel, dt);
  ride.s += ride.dir * ride.speed * dt;
  ride.vibration = Math.max(0.35, ride.vibration - dt);

  const length = sample0.length;
  const reachedEnd = ride.s >= length || ride.s <= 0;
  const sample = sampleRailAt(world, rail, ride.s);
  const tx = sample.tangent.x * ride.dir;
  const ty = sample.tangent.y * ride.dir;
  ride.tangent = sample.tangent;
  ride.pos = railRiderPos(sample.point, sample.tangent, ride.dir);
  const velocity = { x: tx * ride.speed, y: ty * ride.speed };

  if (reachedEnd || jumpPressed) {
    const carry = ride.speed * TOY_TUNING.railExitCarry;
    const exitVelocity = {
      x: tx * carry,
      y: Math.min(ty * carry, 0) + TOY_TUNING.railExitVy,
    };
    return { pos: ride.pos, velocity, tangent: ride.tangent, finished: true, exitVelocity, jumpedOff: jumpPressed && !reachedEnd };
  }
  return { pos: ride.pos, velocity, tangent: ride.tangent, finished: false, exitVelocity: null, jumpedOff: false };
}

// ============================================================================
// Golden Firefly Hint Breadcrumbs (+ Dad's pointer fireflies)
// ============================================================================

function spawnHintFirefly(world: DoodleToyWorld, from: Vec2): InteractiveDoodle | null {
  let best: InteractiveDoodle | null = null;
  let bestD = Number.POSITIVE_INFINITY;
  for (const d of world.doodles) {
    if (d.activated) continue;
    if (d.type !== 'sparkle' && d.type !== 'rainbow-shard') continue;
    const dd = dist(from, d.position);
    if (dd < bestD) {
      best = d;
      bestD = dd;
    }
  }
  if (!best) return null;
  const dx = best.position.x - from.x;
  const dy = best.position.y - from.y;
  const len = Math.hypot(dx, dy) || 1;
  const travel = Math.min(TOY_TUNING.fireflyTravel, len);
  pushFirefly(world, {
    from: { x: from.x, y: from.y - 10 },
    to: { x: from.x + (dx / len) * travel, y: from.y - 10 + (dy / len) * travel },
    targetId: best.id,
    fromPointer: false,
    maxAge: TOY_TUNING.fireflyLifetime,
  });
  return best;
}

/** Dad's co-play: golden firefly sparkles that follow the pointer without steering Wigglebean. */
export function spawnPointerFirefly(world: DoodleToyWorld, at: Vec2, count = 1): void {
  for (let i = 0; i < count; i++) {
    const a = (world.nextId * 2.399) % (Math.PI * 2);
    const r = 14 + (i * 11) % 26;
    pushFirefly(world, {
      from: { x: at.x, y: at.y },
      to: { x: at.x + Math.cos(a) * r, y: at.y + Math.sin(a) * r - 18 },
      targetId: null,
      fromPointer: true,
      maxAge: 1.1 + (i % 3) * 0.25,
    });
  }
}

function pushFirefly(
  world: DoodleToyWorld,
  f: { from: Vec2; to: Vec2; targetId: string | null; fromPointer: boolean; maxAge: number },
): void {
  if (world.fireflies.length >= TOY_TUNING.maxFireflies) world.fireflies.shift();
  const id = world.nextId++;
  world.fireflies.push({
    id,
    x: f.from.x,
    y: f.from.y,
    from: f.from,
    to: f.to,
    age: 0,
    maxAge: f.maxAge,
    phase: (id * 1.618) % (Math.PI * 2),
    targetId: f.targetId,
    fromPointer: f.fromPointer,
    color: CRAYON_PALETTE.sunGold,
  });
}

function updateFireflies(world: DoodleToyWorld, dt: number): void {
  const list = world.fireflies;
  for (let i = list.length - 1; i >= 0; i--) {
    const f = list[i];
    f.age += dt;
    const t = clamp01(f.age / (f.maxAge * 0.75));
    const e = 1 - (1 - t) * (1 - t);
    const loop = Math.sin(f.age * 5 + f.phase) * 16 * (1 - t * 0.5);
    f.x = f.from.x + (f.to.x - f.from.x) * e + Math.cos(f.age * 3.3 + f.phase) * 6;
    f.y = f.from.y + (f.to.y - f.from.y) * e + loop;
    if (f.age >= f.maxAge) list.splice(i, 1);
  }
}

/** 0..1 twinkle alpha for a firefly (fade in, twinkle, fade out). */
export function getFireflyAlpha(f: FireflyHint): number {
  const t = f.age / f.maxAge;
  const env = t < 0.15 ? t / 0.15 : t > 0.75 ? Math.max(0, (1 - t) / 0.25) : 1;
  return env * (0.65 + 0.35 * Math.sin(f.age * 14 + f.phase));
}

// ============================================================================
// Glow ripples & cloud poofs
// ============================================================================

function updateGlowRipples(world: DoodleToyWorld, dt: number, events: ToyEvent[]): void {
  const list = world.glowRipples;
  for (let i = list.length - 1; i >= 0; i--) {
    const g = list[i];
    g.age += dt;
    const grow = clamp01(g.age / 0.45);
    g.radius = g.maxRadius * (1 - (1 - grow) * (1 - grow));
    if (g.age >= g.maxAge) list.splice(i, 1);
  }
  // Lingering glow keeps re-solidifying ink that drifts into the ripple (cheap: every ~0.25s)
  if (list.length > 0 && Math.floor(world.time * 4) !== Math.floor((world.time - dt) * 4)) {
    for (const g of list) applyGlowAt(world, g.origin, g.radius, events);
  }
}

function updatePoofs(world: DoodleToyWorld, dt: number): void {
  const list = world.poofs;
  for (let i = list.length - 1; i >= 0; i--) {
    const p = list[i];
    p.age += dt;
    if (p.age >= p.maxAge) list.splice(i, 1);
  }
}

/** Blooms a soft pastel crayon cloud poof (used by recovery & bubble pops). */
export function addCloudPoof(world: DoodleToyWorld, at: Vec2, color?: string, radius = 70): void {
  world.poofs.push({
    id: world.nextId++,
    x: at.x,
    y: at.y,
    age: 0,
    maxAge: 0.9,
    radius,
    color: color ?? CRAYON_PALETTE.creaturePinkSoft,
  });
}

// ============================================================================
// Zero-Death Pastel Recovery Clouds (Section 2.5)
// ============================================================================

export interface SoftRecoveryState {
  lastSafePos: Vec2;
  groundedTime: number;
  active: boolean;
  t: number;
  duration: number;
  from: Vec2;
  c1: Vec2;
  c2: Vec2;
  to: Vec2;
  /** Count of rescues this visit (for gentle extra firefly help, never punishment) */
  rescues: number;
}

export function createSoftRecoveryState(spawn: Vec2): SoftRecoveryState {
  return {
    lastSafePos: cloneVec(spawn),
    groundedTime: 0,
    active: false,
    t: 0,
    duration: TOY_TUNING.recoverySeconds,
    from: cloneVec(spawn),
    c1: cloneVec(spawn),
    c2: cloneVec(spawn),
    to: cloneVec(spawn),
    rescues: 0,
  };
}

/** Nearest walkable surface Y below `fromY` at world X (or null if none). */
export function probeGroundBelow(terrain: readonly TerrainSegment[], x: number, fromY: number, maxDrop = 400): number | null {
  let best: number | null = null;
  for (const seg of terrain) {
    const pts = seg.points;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      if (Math.abs(b.x - a.x) < 1e-4) continue;
      const minX = Math.min(a.x, b.x);
      const maxX = Math.max(a.x, b.x);
      if (x < minX || x > maxX) continue;
      const t = (x - a.x) / (b.x - a.x);
      const y = a.y + (b.y - a.y) * t;
      if (y < fromY - 4 || y > fromY + maxDrop) continue;
      if (best === null || y < best) best = y;
    }
  }
  return best;
}

/**
 * Tracks the last safe perch: grounded ≥250ms on non-toy terrain with solid ground
 * at least 40px to both sides (so Emma never respawns teetering on a ledge).
 */
export function updateSafeAnchor(
  state: SoftRecoveryState,
  dt: number,
  pos: Vec2,
  grounded: boolean,
  terrain: readonly TerrainSegment[],
  radius = 34,
  standingOnTerrainId?: string | null,
): void {
  if (state.active) return;
  if (!grounded || (standingOnTerrainId && isToyTerrainId(standingOnTerrainId) && standingOnTerrainId.includes(':ink:'))) {
    state.groundedTime = 0;
    return;
  }
  state.groundedTime += dt;
  if (state.groundedTime < TOY_TUNING.safeAnchorSeconds) return;
  const foot = pos.y + radius;
  const left = probeGroundBelow(terrain, pos.x - TOY_TUNING.safeEdgeMargin, foot - 30, 60);
  const right = probeGroundBelow(terrain, pos.x + TOY_TUNING.safeEdgeMargin, foot - 30, 60);
  if (left !== null && right !== null) {
    state.lastSafePos = { x: pos.x, y: pos.y - 4 };
  }
}

/** True when Wigglebean has drifted into the soft pastel cloud margin at the page bottom. */
export function shouldTriggerSoftRecovery(state: SoftRecoveryState, pos: Vec2, bounds: Bounds): boolean {
  return !state.active && pos.y >= bounds.maxY - TOY_TUNING.recoveryMargin;
}

/**
 * Starts the cheerful boing-poof float home: a pink cloud puff carries Wigglebean
 * along a rainbow cubic Bezier back to `lastSafePos` (700ms, zero progress lost).
 */
export function beginSoftRecovery(state: SoftRecoveryState, pos: Vec2, world?: DoodleToyWorld, events?: ToyEvent[]): void {
  state.active = true;
  state.t = 0;
  state.rescues += 1;
  state.from = cloneVec(pos);
  state.to = cloneVec(state.lastSafePos);
  const midX = (state.from.x + state.to.x) * 0.5;
  const lift = Math.max(140, Math.abs(state.to.x - state.from.x) * 0.25);
  const topY = Math.min(state.from.y, state.to.y) - lift;
  state.c1 = { x: state.from.x + (midX - state.from.x) * 0.35, y: topY };
  state.c2 = { x: state.to.x - (state.to.x - midX) * 0.35, y: topY };
  const dx = Math.abs(state.to.x - state.from.x);
  state.duration = TOY_TUNING.recoverySeconds + Math.min(0.5, dx / 2400);
  if (world) {
    addCloudPoof(world, pos, CRAYON_PALETTE.creaturePinkSoft, 90);
    // Give extra gentle firefly guidance after a tumble (never punishment!)
    world.noProgressTimer = Math.max(world.noProgressTimer, TOY_TUNING.fireflyIdleSeconds - 2.5);
  }
  if (events) events.push({ kind: 'cloud-poof', position: cloneVec(pos) });
}

export interface SoftRecoveryStep {
  pos: Vec2;
  progress: number;
  done: boolean;
}

export function updateSoftRecovery(state: SoftRecoveryState, dt: number, world?: DoodleToyWorld): SoftRecoveryStep {
  if (!state.active) return { pos: cloneVec(state.lastSafePos), progress: 1, done: true };
  state.t = Math.min(1, state.t + dt / state.duration);
  const e = state.t < 0.5 ? 2 * state.t * state.t : 1 - Math.pow(-2 * state.t + 2, 2) / 2;
  const pos = cubicBezier(state.from, state.c1, state.c2, state.to, e);
  if (state.t >= 1) {
    state.active = false;
    state.groundedTime = 0;
    if (world) addCloudPoof(world, state.to, CRAYON_PALETTE.rainbowSoft.violet, 54);
    return { pos, progress: 1, done: true };
  }
  return { pos, progress: state.t, done: false };
}

export interface RecoveryCloudPuff {
  x: number;
  y: number;
  r: number;
  color: string;
  phase: number;
}

/** Deterministic puffy pastel cloud bank along the page bottom for the renderer. */
export function buildRecoveryCloudPuffs(bounds: Bounds, biomeColor: RainbowColor | 'rainbow'): RecoveryCloudPuff[] {
  const puffs: RecoveryCloudPuff[] = [];
  const soft = isRainbowColor(biomeColor) ? CRAYON_PALETTE.rainbowSoft[biomeColor] : CRAYON_PALETTE.creaturePinkSoft;
  const colors = [soft, CRAYON_PALETTE.creaturePinkSoft, CRAYON_PALETTE.paperCream];
  const baseY = bounds.maxY - TOY_TUNING.recoveryMargin * 0.45;
  let i = 0;
  for (let x = bounds.minX - 40; x <= bounds.maxX + 40; x += 92) {
    const h = Math.sin(i * 12.9898) * 43758.5453;
    const rnd = h - Math.floor(h);
    puffs.push({
      x: x + rnd * 30,
      y: baseY + rnd * 22,
      r: 52 + rnd * 34,
      color: colors[i % colors.length],
      phase: rnd * Math.PI * 2,
    });
    i++;
  }
  return puffs;
}

// ============================================================================
// Juice helpers for the creature & renderer
// ============================================================================

/** Distance to the nearest uncollected shard/sticker (for excited tippy-tappy legs). */
export function getExcitementTarget(world: DoodleToyWorld, pos: Vec2): { doodle: InteractiveDoodle; distance: number; intensity: number } | null {
  let best: InteractiveDoodle | null = null;
  let bestD = Number.POSITIVE_INFINITY;
  for (const d of world.doodles) {
    if (d.activated) continue;
    if (d.type !== 'rainbow-shard' && d.type !== 'sticker') continue;
    const v = world.visuals[d.id];
    if (v && !isCollectibleVisible(d, v)) continue;
    const dd = dist(pos, d.position);
    if (dd < bestD) {
      best = d;
      bestD = dd;
    }
  }
  if (!best || bestD > TOY_TUNING.excitedRadius) return null;
  return { doodle: best, distance: bestD, intensity: 1 - bestD / TOY_TUNING.excitedRadius };
}

/** Nearest interesting look-at target for Wigglebean's eyes. */
export function getNearestLookTarget(world: DoodleToyWorld, pos: Vec2, maxDist = 320): Vec2 | null {
  let best: Vec2 | null = null;
  let bestD = maxDist;
  for (const d of world.doodles) {
    if (d.activated && COLLECTIBLE_TYPES.has(d.type)) continue;
    const v = world.visuals[d.id];
    if (v && !isCollectibleVisible(d, v)) continue;
    const interesting = COLLECTIBLE_TYPES.has(d.type) || (PAINTABLE_TYPES.has(d.type) && !d.painted);
    if (!interesting) continue;
    const dd = dist(pos, d.position);
    if (dd < bestD) {
      bestD = dd;
      best = d.position;
    }
  }
  return best ? cloneVec(best) : null;
}

/** True when Wigglebean stands near a sproutable bud (belly-sprout wiggle telegraph). */
export function isNearSproutBud(world: DoodleToyWorld, pos: Vec2): boolean {
  return world.doodles.some((d) => d.type === 'vine-anchor' && !d.activated && dist(pos, d.position) < TOY_TUNING.sproutRadius + 40);
}

/** Counts sparkles for the HUD (`biomeSparklesFound` / `biomeSparklesTotal`). */
export function countSparkles(world: DoodleToyWorld): { found: number; total: number } {
  let found = 0;
  let total = 0;
  for (const d of world.doodles) {
    if (d.type !== 'sparkle') continue;
    total++;
    if (d.activated) found++;
  }
  return { found, total };
}

/** Flower sway angle (radians) for the renderer: idle breeze + giggle dance + brush wobble. */
export function getFlowerSway(world: DoodleToyWorld, d: InteractiveDoodle): number {
  const v = world.visuals[d.id];
  const phase = d.phase ?? 0;
  const idle = Math.sin(world.time * 1.3 + phase) * 0.06;
  if (!v) return idle;
  const dance = Math.sin(v.danceTime * 9 + phase) * 0.38 * v.dance;
  const wobble = Math.sin(world.time * 22 + phase) * 0.22 * v.wobble;
  return idle + dance + wobble;
}
