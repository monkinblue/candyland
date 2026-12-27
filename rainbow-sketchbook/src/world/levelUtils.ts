/**
 * Shared Geometry, Spline, Terrain & Interactive Doodle Builders
 * for "Emma's Rainbow Sketchbook".
 *
 * Used by BOTH Warm Worlds (`hubPage`, `biomeRed`, `biomeOrange`, `biomeYellow`)
 * and Cool Worlds (`biomeGreen`, `biomeBlue`, `biomeViolet`, `doodleToys`)
 * so every sketchbook page shares one fluid, cohesive crayon geometry language.
 */

import type {
  ColorGiftId,
  DoodleColor,
  InteractiveDoodle,
  NpcEntity,
  NpcMood,
  NpcVisualKind,
  PageId,
  RainbowColor,
  TerrainSegment,
  Vec2,
} from '../types/game';
import { CRAYON_PALETTE, isRainbowColor } from '../types/game';

// ============================================================================
// Vector & Geometry Math Utilities
// ============================================================================

export function vec(x: number, y: number): Vec2 {
  return { x, y };
}

export function addVec(a: Vec2, b: Vec2): Vec2 {
  return { x: a.x + b.x, y: a.y + b.y };
}

export function subVec(a: Vec2, b: Vec2): Vec2 {
  return { x: a.x - b.x, y: a.y - b.y };
}

export function scaleVec(v: Vec2, s: number): Vec2 {
  return { x: v.x * s, y: v.y * s };
}

export function lenVec(v: Vec2): number {
  return Math.hypot(v.x, v.y);
}

export function distVec(a: Vec2, b: Vec2): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

export function normalizeVec(v: Vec2): Vec2 {
  const l = Math.hypot(v.x, v.y);
  if (l < 1e-6) return { x: 0, y: -1 };
  return { x: v.x / l, y: v.y / l };
}

export function lerpVec(a: Vec2, b: Vec2, t: number): Vec2 {
  return {
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
  };
}

/**
 * Computes the left-hand outward unit normal for segment a -> b in Y-down canvas space.
 * For left-to-right ground points (b.x > a.x, b.y === a.y), returns { x: 0, y: -1 } (UP).
 */
export function computeSegmentNormal(a: Vec2, b: Vec2): Vec2 {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy);
  if (len < 1e-6) return { x: 0, y: -1 };
  return { x: dy / len, y: -dx / len };
}

/**
 * Computes the length-weighted average outward normal across a polyline.
 */
export function computeCurveAverageNormal(points: readonly Vec2[]): Vec2 {
  if (points.length < 2) return { x: 0, y: -1 };
  let nx = 0;
  let ny = 0;
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i];
    const b = points[i + 1];
    // Weight by segment length directly: (dy, -dx)
    nx += b.y - a.y;
    ny += -(b.x - a.x);
  }
  return normalizeVec({ x: nx, y: ny });
}

// ============================================================================
// Smooth Crayon Spline & Curve Samplers
// ============================================================================

/**
 * Evaluates a smooth Catmull-Rom spline through ordered control points.
 * Produces organic, hand-drawn rolling hills and gentle crayon arches.
 */
export function sampleCatmullRom(
  controlPoints: readonly Vec2[],
  subdivisionsPerSpan = 8,
  closed = false,
): Vec2[] {
  const n = controlPoints.length;
  if (n <= 2) return controlPoints.map((p) => ({ x: p.x, y: p.y }));

  const steps = Math.max(2, Math.floor(subdivisionsPerSpan));
  const out: Vec2[] = [];
  const spanCount = closed ? n : n - 1;

  const getPt = (idx: number): Vec2 => {
    if (closed) {
      return controlPoints[((idx % n) + n) % n];
    }
    if (idx < 0) return controlPoints[0];
    if (idx >= n) return controlPoints[n - 1];
    return controlPoints[idx];
  };

  for (let i = 0; i < spanCount; i++) {
    const p0 = getPt(i - 1);
    const p1 = getPt(i);
    const p2 = getPt(i + 1);
    const p3 = getPt(i + 2);

    const limit = i === spanCount - 1 && !closed ? steps : steps - 1;
    for (let s = 0; s <= limit; s++) {
      const t = s / steps;
      const t2 = t * t;
      const t3 = t2 * t;

      const x =
        0.5 *
        (2 * p1.x +
          (-p0.x + p2.x) * t +
          (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 +
          (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3);
      const y =
        0.5 *
        (2 * p1.y +
          (-p0.y + p2.y) * t +
          (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 +
          (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3);

      out.push({ x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10 });
    }
  }

  return out;
}

/**
 * Samples an elliptical arch in Y-down canvas space.
 * Default angles (Math.PI -> 2 * Math.PI) sweep left-to-right across the top dome
 * so computeSegmentNormal points cleanly outward/upward!
 */
export function sampleArch(
  center: Vec2,
  radiusX: number,
  radiusY: number,
  startAngleRad = Math.PI,
  endAngleRad = Math.PI * 2,
  segments = 24,
): Vec2[] {
  const count = Math.max(4, Math.floor(segments));
  const pts: Vec2[] = [];
  for (let i = 0; i <= count; i++) {
    const t = i / count;
    const angle = startAngleRad + (endAngleRad - startAngleRad) * t;
    pts.push({
      x: Math.round((center.x + Math.cos(angle) * radiusX) * 10) / 10,
      y: Math.round((center.y + Math.sin(angle) * radiusY) * 10) / 10,
    });
  }
  return pts;
}

/**
 * Samples a playful undulating sine-wave crayon meadow hill.
 */
export function sampleSineHill(
  startX: number,
  endX: number,
  baseY: number,
  amplitude: number,
  cycles: number,
  phase = 0,
  segments = 24,
): Vec2[] {
  const count = Math.max(4, Math.floor(segments));
  const pts: Vec2[] = [];
  for (let i = 0; i <= count; i++) {
    const t = i / count;
    const x = startX + (endX - startX) * t;
    const y = baseY + Math.sin(t * Math.PI * 2 * cycles + phase) * amplitude;
    pts.push({ x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10 });
  }
  return pts;
}

/**
 * Samples evenly spaced positions along a parabolic hop/glide arc between two points.
 * Positive `arcHeight` arches UPWARD in Y-down canvas coordinates.
 */
export function sampleSparkleArc(
  from: Vec2,
  to: Vec2,
  arcHeight: number,
  count: number,
): Vec2[] {
  if (count <= 0) return [];
  if (count === 1) {
    return [
      {
        x: (from.x + to.x) * 0.5,
        y: (from.y + to.y) * 0.5 - arcHeight,
      },
    ];
  }
  const pts: Vec2[] = [];
  for (let i = 0; i < count; i++) {
    const t = (i + 0.5) / count;
    const parabola = 4 * t * (1 - t);
    pts.push({
      x: Math.round((from.x + (to.x - from.x) * t) * 10) / 10,
      y: Math.round((from.y + (to.y - from.y) * t - parabola * arcHeight) * 10) / 10,
    });
  }
  return pts;
}

/**
 * Generates a softly arched bridge curve between two vine-anchor endpoints.
 */
export function sampleVineBridgePath(
  start: Vec2,
  end: Vec2,
  archLift = 34,
  segments = 14,
): Vec2[] {
  const pts: Vec2[] = [];
  const count = Math.max(4, segments);
  for (let i = 0; i <= count; i++) {
    const t = i / count;
    const arch = Math.sin(t * Math.PI) * archLift;
    const curl = Math.sin(t * Math.PI * 3) * 5;
    pts.push({
      x: Math.round((start.x + (end.x - start.x) * t) * 10) / 10,
      y: Math.round((start.y + (end.y - start.y) * t - arch + curl) * 10) / 10,
    });
  }
  return pts;
}

/**
 * Subdivides sharp zigzag waypoints slightly while preserving Emma's crisp lightning corners.
 */
export function sampleZigzagPath(
  waypoints: readonly Vec2[],
  subdivisionsPerSpan = 3,
): Vec2[] {
  if (waypoints.length <= 1) return waypoints.map((p) => ({ x: p.x, y: p.y }));
  const steps = Math.max(1, subdivisionsPerSpan);
  const pts: Vec2[] = [];
  for (let i = 0; i < waypoints.length - 1; i++) {
    const a = waypoints[i];
    const b = waypoints[i + 1];
    const limit = i === waypoints.length - 2 ? steps : steps - 1;
    for (let s = 0; s <= limit; s++) {
      const p = lerpVec(a, b, s / steps);
      pts.push({ x: Math.round(p.x * 10) / 10, y: Math.round(p.y * 10) / 10 });
    }
  }
  return pts;
}

// ============================================================================
// Spatial Terrain Queries (Shared by Physics, Creature IK & Doodle Toys)
// ============================================================================

export interface PolylineHit {
  point: Vec2;
  normal: Vec2;
  distSq: number;
  segmentIndex: number;
  t: number;
}

/**
 * Finds the closest point and outward normal along a polyline to a query point.
 */
export function closestPointOnPolyline(
  point: Vec2,
  polyline: readonly Vec2[],
): PolylineHit {
  let bestPoint: Vec2 = polyline[0] ?? { x: point.x, y: point.y };
  let bestNormal: Vec2 = { x: 0, y: -1 };
  let bestDistSq = Number.POSITIVE_INFINITY;
  let bestIdx = 0;
  let bestT = 0;

  for (let i = 0; i < polyline.length - 1; i++) {
    const a = polyline[i];
    const b = polyline[i + 1];
    const abx = b.x - a.x;
    const aby = b.y - a.y;
    const lenSq = abx * abx + aby * aby;
    if (lenSq < 1e-6) continue;

    const rawT = ((point.x - a.x) * abx + (point.y - a.y) * aby) / lenSq;
    const t = Math.max(0, Math.min(1, rawT));
    const px = a.x + abx * t;
    const py = a.y + aby * t;
    const dx = point.x - px;
    const dy = point.y - py;
    const dSq = dx * dx + dy * dy;

    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      bestPoint = { x: px, y: py };
      bestNormal = computeSegmentNormal(a, b);
      bestIdx = i;
      bestT = t;
    }
  }

  return {
    point: bestPoint,
    normal: bestNormal,
    distSq: bestDistSq,
    segmentIndex: bestIdx,
    t: bestT,
  };
}

/**
 * Returns the highest walkable surface Y at world X across terrain segments,
 * or `fallbackY` if no segment spans X.
 */
export function getTerrainSurfaceY(
  terrain: readonly TerrainSegment[],
  x: number,
  fallbackY: number,
): number {
  let bestY = Number.POSITIVE_INFINITY;
  for (const seg of terrain) {
    const pts = seg.points;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const minX = Math.min(a.x, b.x);
      const maxX = Math.max(a.x, b.x);
      if (x < minX || x > maxX || Math.abs(b.x - a.x) < 1e-4) continue;
      const t = (x - a.x) / (b.x - a.x);
      const y = a.y + (b.y - a.y) * t;
      if (y < bestY) bestY = y;
    }
  }
  return Number.isFinite(bestY) ? bestY : fallbackY;
}

// ============================================================================
// Terrain Segment Factories
// ============================================================================

export interface CrayonHillOptions {
  id: string;
  controlPoints: readonly Vec2[];
  color: string;
  fillColor?: string;
  strokeWidth?: number;
  subdivisions?: number;
  bouncy?: boolean;
  climbable?: boolean;
  ribbon?: boolean;
  closed?: boolean;
  startsMuted?: boolean;
}

/**
 * Builds a smooth Catmull-Rom crayon hill or valley ground contour.
 */
export function createCrayonHill(opts: CrayonHillOptions): TerrainSegment {
  const points = sampleCatmullRom(
    opts.controlPoints,
    opts.subdivisions ?? 8,
    opts.closed ?? false,
  );
  return {
    id: opts.id,
    points,
    surfaceNormal: computeCurveAverageNormal(points),
    color: opts.color,
    fillColor: opts.fillColor,
    strokeWidth: opts.strokeWidth ?? 12,
    bouncy: opts.bouncy ?? false,
    climbable: opts.climbable ?? true,
    ribbon: opts.ribbon ?? false,
    closed: opts.closed ?? false,
    startsMuted: opts.startsMuted ?? false,
  };
}

export interface CrayonPlatformOptions {
  id: string;
  x: number;
  y: number;
  width: number;
  /** Gentle upward dome crown in px (default 14) so platforms feel hand-drawn */
  crownHeight?: number;
  color: string;
  fillColor?: string;
  strokeWidth?: number;
  bouncy?: boolean;
  climbable?: boolean;
  ribbon?: boolean;
  startsMuted?: boolean;
}

/**
 * Builds a gently domed hand-drawn floating crayon ledge, cloud, or lily-pad.
 * Defaults to one-way `ribbon: true` so Emma can always jump effortlessly up through it!
 */
export function createCrayonPlatform(opts: CrayonPlatformOptions): TerrainSegment {
  const halfW = opts.width * 0.5;
  const crown = opts.crownHeight ?? 14;
  const controlPoints: Vec2[] = [
    { x: opts.x - halfW, y: opts.y + crown * 0.45 },
    { x: opts.x - halfW * 0.5, y: opts.y - crown * 0.75 },
    { x: opts.x, y: opts.y - crown },
    { x: opts.x + halfW * 0.5, y: opts.y - crown * 0.75 },
    { x: opts.x + halfW, y: opts.y + crown * 0.45 },
  ];
  const points = sampleCatmullRom(controlPoints, 6, false);
  return {
    id: opts.id,
    points,
    surfaceNormal: { x: 0, y: -1 },
    color: opts.color,
    fillColor: opts.fillColor,
    strokeWidth: opts.strokeWidth ?? 11,
    bouncy: opts.bouncy ?? false,
    climbable: opts.climbable ?? true,
    ribbon: opts.ribbon ?? true,
    closed: false,
    startsMuted: opts.startsMuted ?? false,
  };
}

export interface ClimbWallOptions {
  id: string;
  controlPoints: readonly Vec2[];
  color: string;
  fillColor?: string;
  strokeWidth?: number;
  /** Explicit outward normal hint if needed (otherwise auto-computed) */
  surfaceNormal?: Vec2;
  startsMuted?: boolean;
}

/**
 * Builds an organic, climbable crayon cliff or tree-trunk contour for Wigglebean's 18 legs.
 */
export function createClimbWall(opts: ClimbWallOptions): TerrainSegment {
  const points = sampleCatmullRom(opts.controlPoints, 6, false);
  return {
    id: opts.id,
    points,
    surfaceNormal: opts.surfaceNormal ?? computeCurveAverageNormal(points),
    color: opts.color,
    fillColor: opts.fillColor,
    strokeWidth: opts.strokeWidth ?? 12,
    bouncy: false,
    climbable: true,
    ribbon: false,
    closed: false,
    startsMuted: opts.startsMuted ?? false,
  };
}

export interface RainbowArchTerrainOptions {
  id: string;
  center: Vec2;
  radiusX: number;
  radiusY: number;
  color: string;
  strokeWidth?: number;
  startAngleRad?: number;
  endAngleRad?: number;
  segments?: number;
  bouncy?: boolean;
  startsMuted?: boolean;
}

/**
 * Builds a walkable, climbable elliptical crayon rainbow arch (one-way ribbon so
 * Wigglebean can hop smoothly upward from band to band like a musical xylophone!).
 */
export function createRainbowArchTerrain(
  opts: RainbowArchTerrainOptions,
): TerrainSegment {
  const points = sampleArch(
    opts.center,
    opts.radiusX,
    opts.radiusY,
    opts.startAngleRad ?? Math.PI * 1.04,
    opts.endAngleRad ?? Math.PI * 1.96,
    opts.segments ?? 28,
  );
  return {
    id: opts.id,
    points,
    surfaceNormal: { x: 0, y: -1 },
    color: opts.color,
    strokeWidth: opts.strokeWidth ?? 22,
    bouncy: opts.bouncy ?? false,
    climbable: true,
    ribbon: true,
    closed: false,
    startsMuted: opts.startsMuted ?? true,
  };
}

// ============================================================================
// Interactive Doodle Factories
// ============================================================================

export interface BaseDoodleOpts {
  radius?: number;
  painted?: boolean;
  activated?: boolean;
  label?: string;
  requiredGift?: ColorGiftId;
  hiddenUntilGlow?: boolean;
  phase?: number;
}

export function createFlowerDoodle(
  id: string,
  x: number,
  y: number,
  color: DoodleColor,
  opts: BaseDoodleOpts = {},
): InteractiveDoodle {
  return {
    id,
    type: 'flower',
    position: { x, y },
    radius: opts.radius ?? 44,
    color,
    painted: opts.painted ?? false,
    activated: opts.activated ?? false,
    bloomProgress: opts.painted ? 1 : 0,
    label: opts.label,
    requiredGift: opts.requiredGift,
    hiddenUntilGlow: opts.hiddenUntilGlow ?? false,
    phase: opts.phase ?? hashPhase(id),
  };
}

export function createTrampolineDoodle(
  id: string,
  x: number,
  y: number,
  color: DoodleColor,
  bouncePower = 1.48,
  opts: BaseDoodleOpts = {},
): InteractiveDoodle {
  return {
    id,
    type: 'trampoline',
    position: { x, y },
    radius: opts.radius ?? 56,
    color,
    painted: opts.painted ?? false,
    activated: opts.activated ?? false,
    bloomProgress: opts.painted ? 1 : 0,
    label: opts.label ?? 'Boing!',
    bouncePower,
    requiredGift: opts.requiredGift,
    hiddenUntilGlow: opts.hiddenUntilGlow ?? false,
    phase: opts.phase ?? hashPhase(id),
  };
}

export function createChimeDoodle(
  id: string,
  x: number,
  y: number,
  color: DoodleColor,
  chimeNote: number,
  opts: BaseDoodleOpts & { targetPosition?: Vec2 } = {},
): InteractiveDoodle {
  return {
    id,
    type: 'chime',
    position: { x, y },
    radius: opts.radius ?? 46,
    color,
    painted: opts.painted ?? false,
    activated: opts.activated ?? false,
    bloomProgress: opts.painted ? 1 : 0,
    label: opts.label,
    chimeNote: Math.max(0, Math.min(7, Math.floor(chimeNote))),
    targetPosition: opts.targetPosition,
    requiredGift: opts.requiredGift,
    hiddenUntilGlow: opts.hiddenUntilGlow ?? false,
    phase: opts.phase ?? hashPhase(id),
  };
}

export function createVineAnchorDoodle(
  id: string,
  start: Vec2,
  target: Vec2,
  opts: BaseDoodleOpts & { archLift?: number } = {},
): InteractiveDoodle {
  return {
    id,
    type: 'vine-anchor',
    position: { x: start.x, y: start.y },
    targetPosition: { x: target.x, y: target.y },
    pathPoints: sampleVineBridgePath(start, target, opts.archLift ?? 34, 14),
    radius: opts.radius ?? 50,
    color: 'green',
    painted: opts.painted ?? false,
    activated: opts.activated ?? false,
    bloomProgress: opts.painted ? 1 : 0,
    label: opts.label ?? 'Sprout Vine!',
    requiredGift: opts.requiredGift ?? 'sprout',
    phase: opts.phase ?? hashPhase(id),
  };
}

export function createBubbleGeyserDoodle(
  id: string,
  base: Vec2,
  topTarget: Vec2,
  opts: BaseDoodleOpts & { color?: DoodleColor } = {},
): InteractiveDoodle {
  return {
    id,
    type: 'bubble-geyser',
    position: { x: base.x, y: base.y },
    targetPosition: { x: topTarget.x, y: topTarget.y },
    radius: opts.radius ?? 56,
    color: opts.color ?? 'blue',
    painted: opts.painted ?? false,
    activated: opts.activated ?? false,
    bloomProgress: opts.painted ? 1 : 0,
    label: opts.label ?? 'Float Up!',
    requiredGift: opts.requiredGift ?? 'bubble',
    phase: opts.phase ?? hashPhase(id),
  };
}

export function createZigzagRailDoodle(
  id: string,
  waypoints: readonly Vec2[],
  color: DoodleColor = 'pink',
  opts: BaseDoodleOpts & { subdivisions?: number } = {},
): InteractiveDoodle {
  const pathPoints = sampleZigzagPath(waypoints, opts.subdivisions ?? 3);
  const first = pathPoints[0] ?? { x: 0, y: 0 };
  const last = pathPoints[pathPoints.length - 1] ?? first;
  return {
    id,
    type: 'zigzag-rail',
    position: { x: first.x, y: first.y },
    targetPosition: { x: last.x, y: last.y },
    pathPoints,
    radius: opts.radius ?? 58,
    color,
    painted: opts.painted ?? false,
    activated: opts.activated ?? false,
    bloomProgress: opts.painted ? 1 : 0,
    label: opts.label ?? 'Zip-Zoom!',
    requiredGift: opts.requiredGift ?? 'zigzag',
    phase: opts.phase ?? hashPhase(id),
  };
}

export function createSecretInkDoodle(
  id: string,
  x: number,
  y: number,
  width = 170,
  opts: BaseDoodleOpts & { color?: DoodleColor; crownHeight?: number } = {},
): InteractiveDoodle {
  const halfW = width * 0.5;
  const crown = opts.crownHeight ?? 14;
  const pathPoints = sampleCatmullRom(
    [
      { x: x - halfW, y: y + 4 },
      { x: x - halfW * 0.45, y: y - crown * 0.8 },
      { x, y: y - crown },
      { x: x + halfW * 0.45, y: y - crown * 0.8 },
      { x: x + halfW, y: y + 4 },
    ],
    4,
    false,
  );
  return {
    id,
    type: 'secret-ink',
    position: { x, y },
    pathPoints,
    radius: opts.radius ?? Math.max(54, halfW * 0.65),
    color: opts.color ?? 'yellow',
    painted: opts.painted ?? false,
    activated: opts.activated ?? false,
    bloomProgress: opts.painted ? 1 : 0,
    label: opts.label ?? 'Tickle-Glow!',
    requiredGift: opts.requiredGift ?? 'glow',
    hiddenUntilGlow: opts.hiddenUntilGlow ?? true,
    phase: opts.phase ?? hashPhase(id),
  };
}

export function createSparkleDoodle(
  id: string,
  x: number,
  y: number,
  color: DoodleColor,
  label = 'Rainbow Sparkle',
): InteractiveDoodle {
  return {
    id,
    type: 'sparkle',
    position: { x, y },
    radius: 34,
    color,
    painted: true,
    activated: false,
    bloomProgress: 1,
    label,
    phase: hashPhase(id),
  };
}

export function createRainbowShardDoodle(
  id: string,
  x: number,
  y: number,
  color: RainbowColor,
  label?: string,
): InteractiveDoodle {
  return {
    id,
    type: 'rainbow-shard',
    position: { x, y },
    radius: 52,
    color,
    painted: true,
    activated: false,
    bloomProgress: 1,
    label: label ?? `${color[0].toUpperCase()}${color.slice(1)} Rainbow Band`,
    phase: hashPhase(id),
  };
}

export function createStickerDoodle(
  id: string,
  stickerId: string,
  x: number,
  y: number,
  color: DoodleColor,
  label: string,
  opts: { hiddenUntilGlow?: boolean; radius?: number } = {},
): InteractiveDoodle {
  return {
    id,
    type: 'sticker',
    stickerId,
    position: { x, y },
    radius: opts.radius ?? 40,
    color,
    painted: true,
    activated: false,
    bloomProgress: opts.hiddenUntilGlow ? 0 : 1,
    label,
    hiddenUntilGlow: opts.hiddenUntilGlow ?? false,
    phase: hashPhase(id),
  };
}

export function createPortalDoodle(
  id: string,
  x: number,
  y: number,
  targetPage: PageId,
  color: DoodleColor,
  label: string,
  radius = 64,
): InteractiveDoodle {
  return {
    id,
    type: 'portal',
    position: { x, y },
    radius,
    color,
    painted: true,
    activated: false,
    bloomProgress: 1,
    label,
    targetPage,
    phase: hashPhase(id),
  };
}

export function createGrumbleSmudgeDoodle(
  id: string,
  x: number,
  y: number,
): InteractiveDoodle {
  return {
    id,
    type: 'grumble-smudge',
    position: { x, y },
    radius: 82,
    color: 'smudge',
    painted: false,
    activated: false,
    bloomProgress: 0,
    label: 'Give a 18-Legged Hug!',
    phase: 0.4,
  };
}

// ============================================================================
// NPC Factory & Color Utility
// ============================================================================

export interface StoryNpcSource {
  readonly id: string;
  readonly name: string;
  readonly visualKind: NpcVisualKind;
  readonly color: RainbowColor | 'smudge';
  readonly icon?: string;
  readonly voiceClipKey?: string;
  readonly greetings: readonly { readonly text: string }[];
  readonly hints: readonly { readonly text: string }[];
  readonly rescued?: { readonly text: string };
}

/**
 * Converts a `storyData.ts` NPC dialogue definition into a live world `NpcEntity`.
 */
export function createNpcFromStory(
  source: StoryNpcSource,
  position: Vec2,
  opts: {
    mood?: NpcMood;
    facing?: 1 | -1;
    radius?: number;
    rescued?: boolean;
    celebrationLines?: string[];
  } = {},
): NpcEntity {
  return {
    id: source.id,
    name: source.name,
    color: source.color,
    position: { x: position.x, y: position.y },
    visualKind: source.visualKind,
    greetingLines: source.greetings.map((line) => line.text),
    hintLines: source.hints.map((line) => line.text),
    celebrationLines:
      opts.celebrationLines ?? (source.rescued ? [source.rescued.text] : undefined),
    rescued: opts.rescued ?? false,
    mood: opts.mood ?? 'curious',
    bouncePhase: hashPhase(source.id),
    facing: opts.facing ?? -1,
    radius: opts.radius ?? 56,
    icon: source.icon,
    audioKey: source.voiceClipKey,
  };
}

/**
 * Resolves a semantic `DoodleColor` token into Emma's calibrated hex color.
 */
export function resolveDoodleHex(color: DoodleColor): string {
  if (isRainbowColor(color)) {
    return CRAYON_PALETTE.rainbow[color];
  }
  switch (color) {
    case 'pink':
      return CRAYON_PALETTE.zigzagPink;
    case 'smudge':
      return CRAYON_PALETTE.smudgePlum;
    case 'gold':
      return CRAYON_PALETTE.sunGold;
    default:
      return color;
  }
}

/**
 * Deterministic 0..2π phase offset derived from an entity id (keeps animations lively
 * and varied while remaining 100% deterministic across loads).
 */
export function hashPhase(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 6283) / 1000;
}
