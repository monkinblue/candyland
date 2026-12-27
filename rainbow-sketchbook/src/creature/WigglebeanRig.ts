/**
 * WigglebeanRig.ts — 60 FPS Procedural 18-Leg IK, Verlet Hair & Expressive Rig
 *
 * Brings Emma's original wax-crayon creature (References/PXL_20261227_175039047.jpg)
 * to life with zero sprite sheets and full Round 2/5 Art-Critic compliance:
 *  - Pear-tapered superellipse body contour (W:H = 34:50) matching Emma's proportions
 *  - CR-4: Organic Emma 18-leg topology with per-leg length (±22%), width (±15%),
 *    bow variety, gravity droop on flanks (8–14°), sparse upper-left & 4 top-right crest legs
 *  - SPEC-4: Same-side rear-to-front facing-aware 3-wave metachronal gait scheduler
 *  - CR-5: Gait-locked vertical body bob (±2.8px), 5–7° forward run lean, 15–19px foot lift
 *  - CR-6: Velocity-dragged parachute flutter when falling (rising trails down, falling floats up/out)
 *  - CR-7: True circular ball squash (~0.78 aspect) with tightly wrapped legs when curled
 *  - CR-8: Clean partner-hugging wrap legs starting from facing flank hips (zero face crossing!)
 *    with explicit `hugLayer: 'back' | 'front'` for sandwiching the hug partner
 *  - SPEC-2: Bouncy 0.97-retention Verlet charcoal hair tufts (+ center V-fork) with
 *    per-joint angular springs k=[0.32, 0.22, 0.14] & ±35° bend limit
 *  - SPEC-3: Velocity-only squash/stretch spring + 1-frame jump pre-squash (0.94)
 *    + velocity-aligned stretch above 300 px/s
 */

import type {
  CreatureLegState,
  CreatureMood,
  CreatureState,
  HairTuftState,
  InteractiveDoodle,
  NpcEntity,
  TerrainSegment,
  Vec2,
} from '../types/game';
import { CrayonPalette } from '../types/game';

// ============================================================================
// Body Geometry & Topology Constants (Emma Canon + CR-4 Organic Variety)
// ============================================================================

export const WIGGLEBEAN_BODY_RX = 34;
export const WIGGLEBEAN_BODY_RY = 50;
export const WIGGLEBEAN_COLLISION_RADIUS = 34;

export type LegRole = 'locomotion' | 'flank' | 'crest';

export interface LegTopologyDef {
  readonly id: number;
  readonly side: 'left' | 'right' | 'bottom';
  /** Anatomical side in local facing=+1 space ('right' = partner-facing side, 'left' = rear side) */
  readonly sideGroup: 'left' | 'right';
  /** Body contour attachment angle in degrees (0=right, +90=down, 180=left, -90=up) */
  readonly angleDeg: number;
  readonly angleRad: number;
  readonly role: LegRole;
  readonly l1: number;
  readonly l2: number;
  readonly gaitWave: 0 | 1 | 2;
  readonly bendDir: 1 | -1;
  /** Lateral foothold spread along terrain tangent in px */
  readonly spread: number;
  /** Varied crayon width at hip (±15% organic hand variety, CR-4) */
  readonly strokeWidth: number;
  /** Per-leg curve bow weight for organic non-uniform silhouettes (CR-4) */
  readonly bowWeight: number;
  /** Resting gravity droop in radians on flank/crest legs (8–14°, CR-4) */
  readonly gravityDroopRad: number;
}

function makeLegDef(
  id: number,
  side: 'left' | 'right' | 'bottom',
  sideGroup: 'left' | 'right',
  angleDeg: number,
  role: LegRole,
  l1: number,
  l2: number,
  gaitWave: 0 | 1 | 2,
  bendDir: 1 | -1,
  spread: number,
  strokeWidth: number,
  bowWeight: number,
  gravityDroopDeg: number
): LegTopologyDef {
  return {
    id,
    side,
    sideGroup,
    angleDeg,
    angleRad: (angleDeg * Math.PI) / 180,
    role,
    l1,
    l2,
    gaitWave,
    bendDir,
    spread,
    strokeWidth,
    bowWeight,
    gravityDroopRad: (gravityDroopDeg * Math.PI) / 180,
  };
}

/**
 * Exact 18-leg Emma topology with CR-4 organic variety:
 * - Length varies ±22% (23px short crest up to 49px sweeping flank)
 * - Thickness varies ±15% (3.3px..5.1px)
 * - Upper-left stays clean and airy beneath the tall pink cat-ear (crest is top-right only!)
 * - Flank legs droop 8–14° naturally under gravity
 */
export const WIGGLEBEAN_LEG_TOPOLOGY: readonly LegTopologyDef[] = [
  // Left-side locomotion legs (0..4) — bottom-left & sweeping lower-mid left flank
  makeLegDef(0, 'bottom', 'left', 114, 'locomotion', 16, 19, 0, -1, -9, 3.9, 0.78, 0),
  makeLegDef(1, 'bottom', 'left', 130, 'locomotion', 21, 22, 1, -1, -18, 4.6, 0.88, 0),
  makeLegDef(2, 'left', 'left', 147, 'locomotion', 25, 24, 2, -1, -27, 5.0, 0.94, 9),
  makeLegDef(3, 'left', 'left', 163, 'locomotion', 23, 22, 0, -1, -34, 4.4, 0.82, 11),
  makeLegDef(4, 'left', 'left', 178, 'locomotion', 26, 22, 1, -1, -40, 4.9, 0.96, 13),
  // Right-side locomotion legs (5..9) — bottom-right & sweeping lower-mid right flank
  makeLegDef(5, 'bottom', 'right', 66, 'locomotion', 17, 19, 2, 1, 9, 4.1, 0.8, 0),
  makeLegDef(6, 'bottom', 'right', 50, 'locomotion', 20, 23, 0, 1, 18, 4.5, 0.9, 0),
  makeLegDef(7, 'right', 'right', 33, 'locomotion', 25, 24, 1, 1, 27, 5.1, 0.95, 9),
  makeLegDef(8, 'right', 'right', 17, 'locomotion', 22, 21, 2, 1, 34, 4.3, 0.78, 11),
  makeLegDef(9, 'right', 'right', 2, 'locomotion', 25, 23, 0, 1, 40, 4.8, 0.92, 12),
  // Expressive flank legs (10..13) — upper-left kept low/sparse so left ear breathes!
  makeLegDef(10, 'left', 'left', 191, 'flank', 23, 19, 2, -1, -36, 4.5, 0.9, -12),
  makeLegDef(11, 'left', 'left', 139, 'flank', 16, 15, 0, -1, -24, 3.8, 1.05, 14), // Emma's lower-left playful curl leg
  makeLegDef(12, 'right', 'right', -12, 'flank', 24, 20, 1, 1, 36, 4.6, 0.88, 11),
  makeLegDef(13, 'right', 'right', -26, 'flank', 21, 17, 2, 1, 31, 4.1, 0.82, 13),
  // Top-right Emma crown-crest mane legs (14..17) — top-right ONLY just like Drawing 1!
  makeLegDef(14, 'right', 'right', -40, 'crest', 18, 15, 1, 1, 24, 3.9, 0.76, 10),
  makeLegDef(15, 'right', 'right', -53, 'crest', 16, 13, 0, 1, 20, 3.7, 0.72, 9),
  makeLegDef(16, 'right', 'right', -66, 'crest', 14, 12, 1, 1, 15, 3.5, 0.68, 8),
  makeLegDef(17, 'right', 'right', -78, 'crest', 12, 11, 2, 1, 10, 3.3, 0.65, 8),
] as const;

export interface HairTuftConfig {
  readonly anchorLocal: Vec2;
  readonly segLengths: readonly number[];
  readonly restAngleRad: number;
  readonly baseWidth: number;
}

export const HAIR_TUFT_CONFIGS: readonly HairTuftConfig[] = [
  {
    anchorLocal: { x: -8, y: -47 },
    segLengths: [7, 7, 6],
    restAngleRad: (-112 * Math.PI) / 180,
    baseWidth: 3.4,
  },
  {
    anchorLocal: { x: -1, y: -50 },
    segLengths: [8, 8, 7],
    restAngleRad: (-92 * Math.PI) / 180,
    baseWidth: 3.6,
  },
  {
    anchorLocal: { x: 6, y: -47 },
    segLengths: [7, 7, 6],
    restAngleRad: (-68 * Math.PI) / 180,
    baseWidth: 3.3,
  },
] as const;

const HAIR_JOINT_STIFFNESS: readonly number[] = [0.32, 0.22, 0.14];
const HAIR_VELOCITY_RETENTION = 0.97; // SPEC-2: lively 2–3 overshoot bounce after landings!
const HAIR_MAX_BEND_RAD = (35 * Math.PI) / 180; // SPEC-2: ±35° per-joint bend limit

const CENTER_VFORK_SEGS: readonly number[] = [7, 6];
const CENTER_VFORK_STIFFNESS: readonly number[] = [0.24, 0.15];
const CENTER_VFORK_ANGLE = (-70 * Math.PI) / 180;

// SPEC-4: Same-side locomotion chains in rear-to-front order (never cross sides!)
const LEFT_LOCO_REAR_TO_FRONT: readonly number[] = [4, 3, 2, 1, 0];
const RIGHT_LOCO_REAR_TO_FRONT: readonly number[] = [5, 6, 7, 8, 9];
const LEFT_FLANK_CHAIN: readonly number[] = [10, 11];
const RIGHT_FLANK_CHAIN: readonly number[] = [12, 13];

function buildNeighborTable(reverseLoco: boolean): readonly number[] {
  const table = new Array<number>(18).fill(-1);
  const left = reverseLoco ? [...LEFT_LOCO_REAR_TO_FRONT].reverse() : LEFT_LOCO_REAR_TO_FRONT;
  const right = reverseLoco ? [...RIGHT_LOCO_REAR_TO_FRONT].reverse() : RIGHT_LOCO_REAR_TO_FRONT;
  for (let c = 1; c < left.length; c++) table[left[c]] = left[c - 1];
  for (let c = 1; c < right.length; c++) table[right[c]] = right[c - 1];
  table[LEFT_FLANK_CHAIN[1]] = LEFT_FLANK_CHAIN[0];
  table[RIGHT_FLANK_CHAIN[1]] = RIGHT_FLANK_CHAIN[0];
  return table;
}

const SAME_SIDE_NEIGHBOR_FORWARD: readonly number[] = buildNeighborTable(false);
const SAME_SIDE_NEIGHBOR_BACKWARD: readonly number[] = buildNeighborTable(true);

const LEG_EVAL_ORDER_FORWARD: readonly number[] = [
  ...LEFT_LOCO_REAR_TO_FRONT,
  ...RIGHT_LOCO_REAR_TO_FRONT,
  ...LEFT_FLANK_CHAIN,
  ...RIGHT_FLANK_CHAIN,
  14,
  15,
  16,
  17,
];

const LEG_EVAL_ORDER_BACKWARD: readonly number[] = [
  ...[...LEFT_LOCO_REAR_TO_FRONT].reverse(),
  ...[...RIGHT_LOCO_REAR_TO_FRONT].reverse(),
  ...LEFT_FLANK_CHAIN,
  ...RIGHT_FLANK_CHAIN,
  14,
  15,
  16,
  17,
];

// ============================================================================
// Solved Runtime Rig Data (Zero-GC Rendering Snapshot Attached via WeakMap)
// ============================================================================

export interface SolvedLegIK {
  readonly id: number;
  readonly role: LegRole;
  readonly sideGroup: 'left' | 'right';
  readonly strokeWidth: number;
  hip: Vec2;
  knee: Vec2;
  control: Vec2;
  foot: Vec2;
  idealFoot: Vec2;
  idealNormal: Vec2;
  hasGround: boolean;
  grounded: boolean;
  stepping: boolean;
  stepDuration: number;
  surfaceColor: string;
  /** CR-8: Explicit layering during 18-legged hug so partner sits cleanly between back & front legs */
  hugLayer: 'back' | 'front';
}

export interface WigglebeanRigData {
  /** Solved 2-bone IK pose for all 18 legs */
  legs: SolvedLegIK[];
  /** Secondary 2-node V-fork branching off node 1 of the center charcoal hair tuft */
  centerHairForkPoints: Vec2[];
  centerHairForkPrev: Vec2[];

  /** Volume-preserving squash & stretch spring velocity (SPEC-3: velocity-driven impulses) */
  scaleVelY: number;
  /** SPEC-3: 1-frame visual pre-squash (0.94) on jump press for crisp anticipation */
  preSquashFrames: number;
  /** SPEC-3: Velocity-aligned stretch axis angle & blend (when speed > 300 px/s) */
  stretchAxisAngle: number;
  stretchAxisBlend: number;

  /** CR-5: Gait-locked vertical scuttle bob (±2.8px) & cycle phase */
  gaitCyclePhase: number;
  gaitBobY: number;

  /** Critically damped body angle lean velocity */
  angleVel: number;
  /** Roll spin angle (radians) when curled into a ball */
  rollSpinAngle: number;
  /** Spinning pinwheel hat angle when using Orange Spiral-Sun Glide */
  pinwheelAngle: number;
  /** Current body vertical velocity from previous tick (drives sprout bob!) */
  prevVelY: number;

  /** Hinged emerald belly sprout spring (angle in rad, angular vel) */
  sproutAngle: number;
  sproutVel: number;
  /** 0..1 shimmering emerald boost when near vine-anchors or sprouting */
  sproutShimmer: number;

  /** Smoothed normalized eye gaze direction in local face space */
  gazeX: number;
  gazeY: number;
  /** 0 = eyes wide open, 1 = fully blinked closed */
  blinkAmount: number;
  /** Seconds until next natural blink */
  nextBlinkIn: number;
  /** Progress through current 120ms blink envelope (<=0 means not blinking) */
  blinkPhase: number;
  /** Queued cute double-blink */
  pendingDoubleBlink: boolean;

  /** Idle timers for micro-life (solo leg scratch & cozy yawn-stretch) */
  idleTime: number;
  scratchLegId: number;
  scratchTimer: number;
  nextScratchIn: number;
  /** 0..1 gentle breathing/yawn stretch when idle > 6s */
  idleYawnAmount: number;

  /** True when near an uncollected shard or sticker (triggers excited tippy-tappy legs!) */
  excitedNearShard: boolean;
  /** Direction toward nearby friendly NPC for flank-leg waving (null if none) */
  nearbyNpcSide: -1 | 0 | 1;
  /** Global footstep audio throttle clock */
  footstepThrottleTimer: number;
  /** Accumulated monotonic rig clock in seconds */
  elapsedTime: number;
  /** Contact shadow probe beneath Wigglebean */
  shadowPos: Vec2;
  shadowDistance: number;
  /** Current hug radius when hugging Grumble-Smudge or an NPC */
  hugTargetRadius: number;
}

const rigStore = new WeakMap<CreatureState, WigglebeanRigData>();

// ============================================================================
// Pure Math & Geometry Utilities
// ============================================================================

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function normalizeAngle(a: number): number {
  let out = a;
  while (out > Math.PI) out -= Math.PI * 2;
  while (out < -Math.PI) out += Math.PI * 2;
  return out;
}

/**
 * Exact pear-tapered superellipse body contour matching Emma's drawing.
 * `phi = -PI/2` is crown top, `phi = +PI/2` is bottom belly.
 */
export function getWigglebeanContourLocal(
  phi: number,
  out: Vec2 = { x: 0, y: 0 }
): Vec2 {
  const taper = 1.0 + 0.11 * Math.sin(phi);
  out.x = WIGGLEBEAN_BODY_RX * taper * Math.cos(phi);
  out.y = WIGGLEBEAN_BODY_RY * Math.sin(phi);
  return out;
}

/**
 * Transforms a local body-space point through facing mirror, squash/stretch,
 * body rotation, gait bob, and world translation.
 */
export function bodyLocalToWorld(
  creature: CreatureState,
  localX: number,
  localY: number,
  out: Vec2 = { x: 0, y: 0 },
  bobY = 0
): Vec2 {
  const sx = localX * creature.facing * creature.squashX;
  const sy = localY * creature.squashY;
  const angle = creature.bodyAngle ?? 0;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  out.x = creature.pos.x + sx * cos - sy * sin;
  out.y = creature.pos.y + bobY + sx * sin + sy * cos;
  return out;
}

/**
 * O(1) Analytical 2-Bone Law-of-Cosines IK solver (visual-animation-spec.md §3.5).
 */
export function solve2BoneIK(
  hip: Vec2,
  foot: Vec2,
  l1: number,
  l2: number,
  bendDir: 1 | -1,
  outKnee: Vec2 = { x: 0, y: 0 },
  outClampedFoot: Vec2 = { x: 0, y: 0 }
): { knee: Vec2; clampedFoot: Vec2 } {
  const dx = foot.x - hip.x;
  const dy = foot.y - hip.y;
  const rawDist = Math.hypot(dx, dy) || 0.0001;
  const minD = Math.abs(l1 - l2) + 1.0;
  const maxD = (l1 + l2) * 0.985;
  const d = clamp(rawDist, minD, maxD);

  const ux = dx / rawDist;
  const uy = dy / rawDist;
  outClampedFoot.x = hip.x + ux * d;
  outClampedFoot.y = hip.y + uy * d;

  const baseAngle = Math.atan2(uy, ux);
  const cosA = clamp((d * d + l1 * l1 - l2 * l2) / (2 * d * l1), -1, 1);
  const alpha = Math.acos(cosA);
  const jointAngle = baseAngle + bendDir * alpha;

  outKnee.x = hip.x + Math.cos(jointAngle) * l1;
  outKnee.y = hip.y + Math.sin(jointAngle) * l1;

  return { knee: outKnee, clampedFoot: outClampedFoot };
}

// ============================================================================
// Terrain Segment Raycast for Procedural Foothold Placement
// ============================================================================

interface FootRayHit {
  x: number;
  y: number;
  nx: number;
  ny: number;
  dist: number;
  color: string;
}

const _rayHitScratch: FootRayHit = {
  x: 0,
  y: 0,
  nx: 0,
  ny: -1,
  dist: Infinity,
  color: CrayonPalette.terracotta,
};

function raycastTerrainForFoot(
  startX: number,
  startY: number,
  endX: number,
  endY: number,
  terrain: readonly TerrainSegment[],
  creaturePos: Vec2,
  includeClimbableOnly = false
): FootRayHit | null {
  const rdx = endX - startX;
  const rdy = endY - startY;
  const rayLen = Math.hypot(rdx, rdy);
  if (rayLen < 0.001) return null;

  const rMinX = Math.min(startX, endX) - 2;
  const rMaxX = Math.max(startX, endX) + 2;
  const rMinY = Math.min(startY, endY) - 2;
  const rMaxY = Math.max(startY, endY) + 2;

  let bestT = Infinity;
  let hitFound = false;

  for (let s = 0; s < terrain.length; s++) {
    const seg = terrain[s];
    if (includeClimbableOnly && !seg.climbable) continue;
    const pts = seg.points;
    const count = pts.length;
    if (count < 2) continue;

    const edgeCount = seg.closed ? count : count - 1;
    for (let i = 0; i < edgeCount; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % count];

      const eMinX = a.x < b.x ? a.x : b.x;
      const eMaxX = a.x > b.x ? a.x : b.x;
      if (eMaxX < rMinX || eMinX > rMaxX) continue;
      const eMinY = a.y < b.y ? a.y : b.y;
      const eMaxY = a.y > b.y ? a.y : b.y;
      if (eMaxY < rMinY || eMinY > rMaxY) continue;

      const edx = b.x - a.x;
      const edy = b.y - a.y;
      const denom = rdx * edy - rdy * edx;
      if (Math.abs(denom) < 1e-6) continue;

      const qpx = a.x - startX;
      const qpy = a.y - startY;
      const t = (qpx * edy - qpy * edx) / denom;
      if (t < 0 || t > 1 || t >= bestT) continue;

      const u = (qpx * rdy - qpy * rdx) / denom;
      if (u < 0 || u > 1) continue;

      const edgeLen = Math.hypot(edx, edy);
      if (edgeLen < 1e-4) continue;

      let nx = -edy / edgeLen;
      let ny = edx / edgeLen;

      const dotSeg = nx * seg.surfaceNormal.x + ny * seg.surfaceNormal.y;
      if (Math.abs(dotSeg) > 0.15) {
        if (dotSeg < 0) {
          nx = -nx;
          ny = -ny;
        }
      } else {
        const hx = startX + rdx * t;
        const hy = startY + rdy * t;
        const toBodyX = creaturePos.x - hx;
        const toBodyY = creaturePos.y - hy;
        if (nx * toBodyX + ny * toBodyY < 0) {
          nx = -nx;
          ny = -ny;
        }
      }

      if (rdx * nx + rdy * ny > 0.25 * rayLen) continue;

      bestT = t;
      hitFound = true;
      _rayHitScratch.x = startX + rdx * t;
      _rayHitScratch.y = startY + rdy * t;
      _rayHitScratch.nx = nx;
      _rayHitScratch.ny = ny;
      _rayHitScratch.dist = t * rayLen;
      _rayHitScratch.color = seg.color || CrayonPalette.terracotta;
    }
  }

  return hitFound ? _rayHitScratch : null;
}

// ============================================================================
// Factory & Reset Helpers
// ============================================================================

function createInitialRigData(creature: CreatureState): WigglebeanRigData {
  const legs: SolvedLegIK[] = WIGGLEBEAN_LEG_TOPOLOGY.map((def, idx) => {
    const legState = creature.legs[idx];
    const hip = legState ? { ...legState.hipWorld } : { ...creature.pos };
    const foot = legState ? { ...legState.footWorld } : { ...creature.pos };
    return {
      id: def.id,
      role: def.role,
      sideGroup: def.sideGroup,
      strokeWidth: def.strokeWidth,
      hip,
      knee: { x: (hip.x + foot.x) * 0.5, y: (hip.y + foot.y) * 0.5 },
      control: { x: (hip.x + foot.x) * 0.5, y: (hip.y + foot.y) * 0.5 },
      foot,
      idealFoot: { ...foot },
      idealNormal: { x: 0, y: -1 },
      hasGround: false,
      grounded: false,
      stepping: false,
      stepDuration: 0.12,
      surfaceColor: CrayonPalette.terracotta,
      hugLayer: 'back',
    };
  });

  const centerBase =
    creature.hairTufts[1]?.points[1] ?? {
      x: creature.pos.x - 1,
      y: creature.pos.y - 58,
    };

  const forkPts: Vec2[] = [{ x: centerBase.x, y: centerBase.y }];
  let fx = centerBase.x;
  let fy = centerBase.y;
  for (let i = 0; i < CENTER_VFORK_SEGS.length; i++) {
    fx += Math.cos(CENTER_VFORK_ANGLE) * CENTER_VFORK_SEGS[i];
    fy += Math.sin(CENTER_VFORK_ANGLE) * CENTER_VFORK_SEGS[i];
    forkPts.push({ x: fx, y: fy });
  }

  return {
    legs,
    centerHairForkPoints: forkPts,
    centerHairForkPrev: forkPts.map((p) => ({ x: p.x, y: p.y })),
    scaleVelY: 0,
    preSquashFrames: 0,
    stretchAxisAngle: 0,
    stretchAxisBlend: 0,
    gaitCyclePhase: 0,
    gaitBobY: 0,
    angleVel: 0,
    rollSpinAngle: 0,
    pinwheelAngle: 0,
    prevVelY: 0,
    sproutAngle: (-42 * Math.PI) / 180,
    sproutVel: 0,
    sproutShimmer: 0,
    gazeX: 0.18,
    gazeY: 0,
    blinkAmount: 0,
    nextBlinkIn: 3.1,
    blinkPhase: 0,
    pendingDoubleBlink: false,
    idleTime: 0,
    scratchLegId: -1,
    scratchTimer: 0,
    nextScratchIn: 2.9,
    idleYawnAmount: 0,
    excitedNearShard: false,
    nearbyNpcSide: 0,
    footstepThrottleTimer: 0,
    elapsedTime: 0,
    shadowPos: { x: creature.pos.x, y: creature.pos.y + WIGGLEBEAN_BODY_RY + 18 },
    shadowDistance: 18,
    hugTargetRadius: 42,
  };
}

export function getWigglebeanRigData(creature: CreatureState): WigglebeanRigData {
  let data = rigStore.get(creature);
  if (!data) {
    data = createInitialRigData(creature);
    rigStore.set(creature, data);
  }
  return data;
}

export function createWigglebeanState(spawnPos: Vec2): CreatureState {
  const legs: CreatureLegState[] = WIGGLEBEAN_LEG_TOPOLOGY.map((def) => {
    const hipLocal = getWigglebeanContourLocal(def.angleRad);
    const hipWorld = { x: spawnPos.x + hipLocal.x, y: spawnPos.y + hipLocal.y };
    const restReach = (def.l1 + def.l2) * 0.72;
    const droop = def.angleRad + def.gravityDroopRad;
    const footWorld = {
      x: hipWorld.x + Math.cos(droop) * restReach,
      y: hipWorld.y + Math.sin(droop) * restReach,
    };
    return {
      id: def.id,
      side: def.side,
      hipOffset: hipLocal,
      hipWorld,
      footWorld,
      targetWorld: { ...footWorld },
      stepStart: { ...footWorld },
      stepProgress: 1,
      stepping: false,
      grounded: false,
      length: def.l1 + def.l2,
      phase: def.id * 0.65,
    };
  });

  const hairTufts: HairTuftState[] = HAIR_TUFT_CONFIGS.map((cfg) => {
    const startX = spawnPos.x + cfg.anchorLocal.x;
    const startY = spawnPos.y + cfg.anchorLocal.y;
    const pts: Vec2[] = [{ x: startX, y: startY }];
    let cx = startX;
    let cy = startY;
    let totalLen = 0;
    for (let k = 0; k < cfg.segLengths.length; k++) {
      const sl = cfg.segLengths[k];
      totalLen += sl;
      cx += Math.cos(cfg.restAngleRad) * sl;
      cy += Math.sin(cfg.restAngleRad) * sl;
      pts.push({ x: cx, y: cy });
    }
    return {
      anchorOffset: { ...cfg.anchorLocal },
      points: pts,
      prevPoints: pts.map((p) => ({ x: p.x, y: p.y })),
      length: totalLen,
    };
  });

  const creature: CreatureState = {
    pos: { x: spawnPos.x, y: spawnPos.y },
    vel: { x: 0, y: 0 },
    radius: WIGGLEBEAN_COLLISION_RADIUS,
    facing: 1,
    grounded: false,
    climbingNormal: null,
    squashX: 1,
    squashY: 1,
    mood: 'happy',
    activeGift: null,
    paintPulse: 0,
    giggleTimer: 0,
    bellyGlow: 0,
    legs,
    hairTufts,
    trailPoints: [],
    bodyAngle: 0,
    curled: false,
    coyoteTimer: 0,
    jumpBufferTimer: 0,
    blinkTimer: 3.1,
    eyeLookTarget: null,
    sproutGrowth: 0,
    hugTargetPos: null,
    gliding: false,
    bubbleFloating: false,
    zipTimer: 0,
    activeRailId: null,
  };

  const rigData = createInitialRigData(creature);
  rigStore.set(creature, rigData);
  return creature;
}

export function resetWigglebeanRigPose(creature: CreatureState, pos: Vec2): void {
  creature.pos.x = pos.x;
  creature.pos.y = pos.y;
  creature.vel.x = 0;
  creature.vel.y = 0;
  creature.squashX = 1;
  creature.squashY = 1;
  creature.bodyAngle = 0;
  creature.climbingNormal = null;
  creature.curled = false;
  creature.gliding = false;
  creature.bubbleFloating = false;
  creature.zipTimer = 0;
  creature.activeRailId = null;
  creature.hugTargetPos = null;
  creature.trailPoints.length = 0;

  const rig = getWigglebeanRigData(creature);
  rig.scaleVelY = 0;
  rig.preSquashFrames = 0;
  rig.stretchAxisAngle = 0;
  rig.stretchAxisBlend = 0;
  rig.gaitCyclePhase = 0;
  rig.gaitBobY = 0;
  rig.angleVel = 0;
  rig.rollSpinAngle = 0;
  rig.prevVelY = 0;
  rig.idleTime = 0;
  rig.scratchLegId = -1;
  rig.scratchTimer = 0;

  const tmpHip: Vec2 = { x: 0, y: 0 };
  for (let i = 0; i < WIGGLEBEAN_LEG_TOPOLOGY.length; i++) {
    const def = WIGGLEBEAN_LEG_TOPOLOGY[i];
    const leg = creature.legs[i];
    const solved = rig.legs[i];
    const localHip = getWigglebeanContourLocal(def.angleRad);
    bodyLocalToWorld(creature, localHip.x, localHip.y, tmpHip, 0);

    const restReach = (def.l1 + def.l2) * 0.72;
    const ang =
      creature.facing === 1
        ? def.angleRad + def.gravityDroopRad
        : Math.PI - (def.angleRad + def.gravityDroopRad);
    const fx = tmpHip.x + Math.cos(ang) * restReach;
    const fy = tmpHip.y + Math.sin(ang) * restReach;

    leg.hipWorld.x = tmpHip.x;
    leg.hipWorld.y = tmpHip.y;
    leg.footWorld.x = fx;
    leg.footWorld.y = fy;
    leg.targetWorld.x = fx;
    leg.targetWorld.y = fy;
    leg.stepStart.x = fx;
    leg.stepStart.y = fy;
    leg.stepping = false;
    leg.grounded = false;
    leg.stepProgress = 1;

    solved.hip.x = tmpHip.x;
    solved.hip.y = tmpHip.y;
    solved.foot.x = fx;
    solved.foot.y = fy;
    solved.idealFoot.x = fx;
    solved.idealFoot.y = fy;
    solved.hasGround = false;
    solved.grounded = false;
    solved.stepping = false;
    solved.hugLayer = 'back';
    solve2BoneIK(
      solved.hip,
      solved.foot,
      def.l1,
      def.l2,
      (def.bendDir * creature.facing) as 1 | -1,
      solved.knee,
      solved.foot
    );
    solved.control.x = lerp((solved.hip.x + solved.foot.x) * 0.5, solved.knee.x, def.bowWeight);
    solved.control.y = lerp((solved.hip.y + solved.foot.y) * 0.5, solved.knee.y, def.bowWeight);
  }

  // Snap 3 Verlet hair tufts + center V-fork
  for (let t = 0; t < HAIR_TUFT_CONFIGS.length; t++) {
    const cfg = HAIR_TUFT_CONFIGS[t];
    const tuft = creature.hairTufts[t];
    bodyLocalToWorld(creature, cfg.anchorLocal.x, cfg.anchorLocal.y, tmpHip, 0);
    let cx = tmpHip.x;
    let cy = tmpHip.y;
    tuft.points[0].x = cx;
    tuft.points[0].y = cy;
    tuft.prevPoints[0].x = cx;
    tuft.prevPoints[0].y = cy;
    for (let k = 0; k < cfg.segLengths.length; k++) {
      const ang = creature.facing === 1 ? cfg.restAngleRad : Math.PI - cfg.restAngleRad;
      cx += Math.cos(ang) * cfg.segLengths[k];
      cy += Math.sin(ang) * cfg.segLengths[k];
      tuft.points[k + 1].x = cx;
      tuft.points[k + 1].y = cy;
      tuft.prevPoints[k + 1].x = cx;
      tuft.prevPoints[k + 1].y = cy;
    }
  }

  const c1 = creature.hairTufts[1].points[1];
  let fx = c1.x;
  let fy = c1.y;
  rig.centerHairForkPoints[0].x = fx;
  rig.centerHairForkPoints[0].y = fy;
  rig.centerHairForkPrev[0].x = fx;
  rig.centerHairForkPrev[0].y = fy;
  const forkAng =
    creature.facing === 1 ? CENTER_VFORK_ANGLE : Math.PI - CENTER_VFORK_ANGLE;
  for (let k = 0; k < CENTER_VFORK_SEGS.length; k++) {
    fx += Math.cos(forkAng) * CENTER_VFORK_SEGS[k];
    fy += Math.sin(forkAng) * CENTER_VFORK_SEGS[k];
    rig.centerHairForkPoints[k + 1].x = fx;
    rig.centerHairForkPoints[k + 1].y = fy;
    rig.centerHairForkPrev[k + 1].x = fx;
    rig.centerHairForkPrev[k + 1].y = fy;
  }

  rig.shadowPos.x = pos.x;
  rig.shadowPos.y = pos.y + WIGGLEBEAN_BODY_RY + 16;
  rig.shadowDistance = 16;
}

// ============================================================================
// Spring Impulses (SPEC-3: Velocity-Driven Curves & 1-Frame Jump Pre-Squash!)
// ============================================================================

export function applyScaleVelImpulse(
  creature: CreatureState,
  velScaleY: number,
  preSquash = false
): void {
  const rig = getWigglebeanRigData(creature);
  rig.scaleVelY = clamp(rig.scaleVelY + velScaleY, -22, 22);
  if (preSquash) {
    rig.preSquashFrames = 1;
  }
}

export function applySquashImpulse(
  creature: CreatureState,
  deltaScaleY: number,
  velScaleY: number
): void {
  const rig = getWigglebeanRigData(creature);
  rig.scaleVelY = clamp(rig.scaleVelY + velScaleY + deltaScaleY * 18, -22, 22);
}

export function setSquashSnapshot(
  creature: CreatureState,
  _targetSquashX: number,
  targetSquashY: number
): void {
  const rig = getWigglebeanRigData(creature);
  const delta = targetSquashY - creature.squashY;
  rig.scaleVelY = clamp(rig.scaleVelY + delta * 24, -20, 20);
}

export function triggerSproutPop(creature: CreatureState, strength = 1.0): void {
  const rig = getWigglebeanRigData(creature);
  rig.sproutVel -= 11.5 * strength;
  rig.sproutShimmer = Math.max(rig.sproutShimmer, clamp(strength, 0.4, 1.0));
  creature.sproutGrowth = Math.max(creature.sproutGrowth ?? 0, clamp(strength, 0, 1));
}

// ============================================================================
// Master Per-Tick Procedural Rig Update (60 Hz)
// ============================================================================

export interface RigUpdateContext {
  terrain: readonly TerrainSegment[];
  doodles?: readonly InteractiveDoodle[];
  npcs?: readonly NpcEntity[];
  pointerWorldPos?: Vec2 | null;
  hugTargetRadius?: number;
  onFootstep?: (legId: number, footPos: Vec2, surfaceColor: string) => void;
}

const _hipTmp: Vec2 = { x: 0, y: 0 };
const _targetTmp: Vec2 = { x: 0, y: 0 };

export function updateWigglebeanRig(
  creature: CreatureState,
  dt: number,
  ctx: RigUpdateContext
): WigglebeanRigData {
  const safeDt = Math.min(Math.max(dt, 1 / 240), 1 / 24);
  const rig = getWigglebeanRigData(creature);
  rig.elapsedTime += safeDt;
  const time = rig.elapsedTime;

  if (ctx.hugTargetRadius !== undefined) {
    rig.hugTargetRadius = ctx.hugTargetRadius;
  }
  if (rig.footstepThrottleTimer > 0) {
    rig.footstepThrottleTimer = Math.max(0, rig.footstepThrottleTimer - safeDt);
  }

  const speed = Math.hypot(creature.vel.x, creature.vel.y);
  const absVx = Math.abs(creature.vel.x);
  const isCurled = Boolean(creature.curled);
  const isGliding = Boolean(creature.gliding || creature.mood === 'glide');
  const isBubble = Boolean(creature.bubbleFloating);
  const isZipping = Boolean((creature.zipTimer ?? 0) > 0 || creature.activeRailId);
  const isHugging = creature.mood === 'hug' && Boolean(creature.hugTargetPos);

  // --------------------------------------------------------------------------
  // 1. Scan Nearby World POIs
  // --------------------------------------------------------------------------
  let nearShardDistSq = 280 * 280;
  let nearShardPos: Vec2 | null = null;
  let nearVineAnchor = false;
  let nearestGazeTarget: Vec2 | null = null;
  let gazePriority = 0;

  if (ctx.doodles) {
    for (let i = 0; i < ctx.doodles.length; i++) {
      const d = ctx.doodles[i];
      if (d.hiddenUntilGlow && !d.painted && !d.activated) continue;
      const dx = d.position.x - creature.pos.x;
      const dy = d.position.y - creature.pos.y;
      const dSq = dx * dx + dy * dy;

      if (
        (d.type === 'rainbow-shard' || d.type === 'sticker') &&
        !d.activated &&
        dSq < nearShardDistSq
      ) {
        nearShardDistSq = dSq;
        nearShardPos = d.position;
      }

      if (d.type === 'vine-anchor' && !d.activated && dSq < 210 * 210) {
        nearVineAnchor = true;
      }
    }
  }

  rig.excitedNearShard = nearShardPos !== null;
  if (nearShardPos) {
    nearestGazeTarget = nearShardPos;
    gazePriority = 3;
  }

  let nearestNpcDistSq = 210 * 210;
  let nearestNpc: NpcEntity | null = null;
  if (ctx.npcs) {
    for (let i = 0; i < ctx.npcs.length; i++) {
      const npc = ctx.npcs[i];
      const dx = npc.position.x - creature.pos.x;
      const dy = npc.position.y - creature.pos.y;
      const dSq = dx * dx + dy * dy;
      if (dSq < nearestNpcDistSq) {
        nearestNpcDistSq = dSq;
        nearestNpc = npc;
      }
    }
  }

  if (nearestNpc && nearestNpcDistSq < 135 * 135) {
    rig.nearbyNpcSide = nearestNpc.position.x >= creature.pos.x ? 1 : -1;
  } else {
    rig.nearbyNpcSide = 0;
  }

  if (gazePriority < 2 && nearestNpc) {
    nearestGazeTarget = nearestNpc.position;
    gazePriority = 2;
  }

  if (isHugging && creature.hugTargetPos) {
    nearestGazeTarget = creature.hugTargetPos;
    gazePriority = 4;
  } else if (gazePriority < 1 && ctx.pointerWorldPos) {
    nearestGazeTarget = ctx.pointerWorldPos;
    gazePriority = 1;
  }

  creature.eyeLookTarget = nearestGazeTarget;

  // --------------------------------------------------------------------------
  // 2. Idle Micro-Life & CR-5 Gait-Locked Scuttle Bob
  // --------------------------------------------------------------------------
  const runFactor = creature.grounded && !isCurled && !isHugging
    ? clamp(absVx / 260, 0, 1)
    : 0;
  if (runFactor > 0.05) {
    // Advance gait phase smoothly with horizontal speed so walk frames clearly scuttle!
    rig.gaitCyclePhase = (rig.gaitCyclePhase + absVx * safeDt * 0.072) % (Math.PI * 2);
    const targetBob = -Math.abs(Math.sin(rig.gaitCyclePhase)) * 3.0 * runFactor;
    rig.gaitBobY = lerp(rig.gaitBobY, targetBob, Math.min(1, safeDt * 22));
  } else {
    rig.gaitBobY = lerp(rig.gaitBobY, 0, Math.min(1, safeDt * 12));
  }
  const gaitScalePulse =
    runFactor > 0.05 ? Math.cos(rig.gaitCyclePhase * 2) * 0.026 * runFactor : 0;

  if (creature.grounded && speed < 14 && !isCurled && !isHugging && creature.giggleTimer <= 0) {
    rig.idleTime += safeDt;
    if (rig.scratchTimer > 0) {
      rig.scratchTimer = Math.max(0, rig.scratchTimer - safeDt);
      if (rig.scratchTimer <= 0) rig.scratchLegId = -1;
    } else if (rig.idleTime > 2.2) {
      rig.nextScratchIn -= safeDt;
      if (rig.nextScratchIn <= 0) {
        const pick = 10 + (Math.floor(time * 37.3) % 8);
        rig.scratchLegId = pick;
        rig.scratchTimer = 0.45;
        rig.nextScratchIn = 2.6 + (Math.sin(time * 13.7) * 0.5 + 0.5) * 1.6;
      }
    }
    if (rig.idleTime > 6.0) {
      const cycle = (rig.idleTime - 6.0) % 7.5;
      rig.idleYawnAmount = cycle < 1.4 ? Math.sin((cycle / 1.4) * Math.PI) : 0;
    } else {
      rig.idleYawnAmount = lerp(rig.idleYawnAmount, 0, Math.min(1, safeDt * 6));
    }
  } else {
    rig.idleTime = 0;
    rig.scratchLegId = -1;
    rig.scratchTimer = 0;
    rig.idleYawnAmount = lerp(rig.idleYawnAmount, 0, Math.min(1, safeDt * 8));
  }

  // --------------------------------------------------------------------------
  // 3. Volume-Preserving Squash & Stretch Spring (CR-7 Circular Curl + SPEC-3)
  // --------------------------------------------------------------------------
  const breath = Math.sin(time * 3.45) * 0.022 + rig.idleYawnAmount * 0.06;
  // CR-7: Curl squashes toward a true ~39x39 circle (0.775 scaleY -> 1.15 scaleX)
  let targetScaleY = isCurled
    ? 0.775 + Math.sin(time * 18) * 0.022
    : isHugging
      ? 0.96 + Math.sin(time * 6.5) * 0.04
      : 1.0 + breath + gaitScalePulse;

  if (creature.giggleTimer > 0) {
    targetScaleY += Math.sin(creature.giggleTimer * 26) * 0.085;
  }
  if (creature.paintPulse > 0.02) {
    targetScaleY += Math.sin(creature.paintPulse * Math.PI) * 0.07;
  }

  const kSquash = 324.0;
  const cSquash = 15.12;
  const accelY = kSquash * (targetScaleY - creature.squashY) - cSquash * rig.scaleVelY;
  rig.scaleVelY += accelY * safeDt;
  creature.squashY = clamp(creature.squashY + rig.scaleVelY * safeDt, 0.72, 1.38);
  if (rig.preSquashFrames > 0) {
    rig.preSquashFrames--;
    creature.squashY = 0.94;
  }

  if (isCurled) {
    // True circular wheel silhouette (rx*1.14 ≈ 38.8, ry*0.775 ≈ 38.8!)
    creature.squashX = clamp(0.89 / creature.squashY, 1.08, 1.24);
  } else if (creature.paintPulse > 0.55) {
    const puff = (creature.paintPulse - 0.55) / 0.45;
    creature.squashX = clamp(1.0 / creature.squashY + puff * 0.18, 0.7, 1.42);
  } else {
    creature.squashX = 1.0 / creature.squashY;
  }

  // SPEC-3: Align stretch axis with flight velocity vector above 300 px/s
  const wantsVelAlign = !creature.grounded && !isCurled && !isHugging && speed > 300;
  const targetBlend = wantsVelAlign ? clamp((speed - 300) / 220, 0, 1) : 0;
  rig.stretchAxisBlend = lerp(rig.stretchAxisBlend, targetBlend, Math.min(1, safeDt * 12));
  if (speed > 220) {
    const rawVelAngle = Math.atan2(creature.vel.y, creature.vel.x) - Math.PI * 0.5;
    const curRel = normalizeAngle(rawVelAngle - (creature.bodyAngle ?? 0));
    const folded =
      curRel > Math.PI * 0.5
        ? curRel - Math.PI
        : curRel < -Math.PI * 0.5
          ? curRel + Math.PI
          : curRel;
    const targetAxis = normalizeAngle((creature.bodyAngle ?? 0) + folded);
    rig.stretchAxisAngle = normalizeAngle(
      rig.stretchAxisAngle +
        normalizeAngle(targetAxis - rig.stretchAxisAngle) * Math.min(1, safeDt * 14)
    );
  }

  // --------------------------------------------------------------------------
  // 4. Body Lean (CR-5: 5–7° forward run lean!), Slope Alignment & Curl Spin
  // --------------------------------------------------------------------------
  const surfNormal = creature.climbingNormal ?? { x: 0, y: -1 };
  const terrainSlopeAngle = Math.atan2(surfNormal.x, -surfNormal.y);
  const absSlope = Math.abs(terrainSlopeAngle);

  if (isCurled) {
    const rollSpeed =
      absVx > 12 ? creature.vel.x / 36 : creature.facing * 2.6;
    rig.rollSpinAngle = normalizeAngle(rig.rollSpinAngle + rollSpeed * safeDt);
    creature.bodyAngle = rig.rollSpinAngle;
    rig.angleVel = 0;
  } else if (isZipping) {
    const zipAngle = Math.atan2(creature.vel.y, absVx + 1) * 0.55;
    const targetA = clamp(zipAngle * creature.facing, -0.55, 0.55);
    const curA = creature.bodyAngle ?? 0;
    const diff = normalizeAngle(targetA - curA);
    creature.bodyAngle = curA + diff * Math.min(1, safeDt * 18);
    rig.rollSpinAngle = creature.bodyAngle;
  } else if (isHugging && creature.hugTargetPos) {
    const leanToTarget =
      clamp((creature.hugTargetPos.x - creature.pos.x) * 0.0022, -0.14, 0.14) +
      Math.sin(time * 5.2) * 0.04;
    const curA = creature.bodyAngle ?? 0;
    creature.bodyAngle = curA + normalizeAngle(leanToTarget - curA) * Math.min(1, safeDt * 10);
    rig.rollSpinAngle = creature.bodyAngle;
  } else {
    const slopeBlend = creature.grounded
      ? absSlope > 0.66
        ? 0.85
        : 0.55
      : 0.08;
    // CR-5: Crisp 5.5–7° (~0.11 rad) forward lean when running!
    const velLean = clamp((creature.vel.x / 295) * 0.115, -0.22, 0.22);
    const targetAngle = velLean + terrainSlopeAngle * slopeBlend;
    const curA = creature.bodyAngle ?? 0;
    const err = normalizeAngle(targetAngle - curA);
    const angAccel = 196 * err - 23.8 * rig.angleVel;
    rig.angleVel += angAccel * safeDt;
    creature.bodyAngle = normalizeAngle(curA + rig.angleVel * safeDt);
    rig.rollSpinAngle = creature.bodyAngle;
  }

  if (isGliding) {
    rig.pinwheelAngle = (rig.pinwheelAngle + 6.4 * safeDt) % (Math.PI * 2);
  } else {
    rig.pinwheelAngle = (rig.pinwheelAngle + 1.2 * safeDt) % (Math.PI * 2);
  }

  // --------------------------------------------------------------------------
  // 5. Hinged Emerald Belly Sprout Spring
  // --------------------------------------------------------------------------
  const accelBodyY = (creature.vel.y - rig.prevVelY) / safeDt;
  rig.prevVelY = creature.vel.y;
  const restSproutAngle =
    (-42 * Math.PI) / 180 +
    (nearVineAnchor ? Math.sin(time * 9.5) * 0.28 : Math.sin(time * 3.1) * 0.06);
  const sproutAccel =
    256 * (restSproutAngle - rig.sproutAngle) -
    11.2 * rig.sproutVel +
    clamp(accelBodyY * 0.0009, -4.5, 4.5);
  rig.sproutVel += sproutAccel * safeDt;
  rig.sproutAngle = clamp(rig.sproutAngle + rig.sproutVel * safeDt, -1.65, 0.35);

  const targetShimmer = nearVineAnchor
    ? 0.85
    : creature.activeGift === 'sprout'
      ? 0.7
      : 0;
  rig.sproutShimmer = lerp(rig.sproutShimmer, targetShimmer, Math.min(1, safeDt * 6));
  if ((creature.sproutGrowth ?? 0) > 0) {
    creature.sproutGrowth = Math.max(0, (creature.sproutGrowth ?? 0) - safeDt * 0.9);
  }

  // --------------------------------------------------------------------------
  // 6. Soft Ground Contact Shadow Probe
  // --------------------------------------------------------------------------
  const shadowHit = raycastTerrainForFoot(
    creature.pos.x,
    creature.pos.y,
    creature.pos.x,
    creature.pos.y + 220,
    ctx.terrain,
    creature.pos,
    false
  );
  if (shadowHit) {
    rig.shadowPos.x = shadowHit.x;
    rig.shadowPos.y = shadowHit.y;
    rig.shadowDistance = Math.max(0, shadowHit.dist - WIGGLEBEAN_BODY_RY);
  } else {
    rig.shadowPos.x = creature.pos.x;
    rig.shadowPos.y = creature.pos.y + 220;
    rig.shadowDistance = 220;
  }

  // --------------------------------------------------------------------------
  // 7. Solve All 18 Procedural IK Legs (SPEC-4 + CR-4..CR-8!)
  // --------------------------------------------------------------------------
  const tangentX = -surfNormal.y;
  const tangentY = surfNormal.x;
  const velTangent = creature.vel.x * tangentX + creature.vel.y * tangentY;
  const steepClimb = absSlope > 0.61;

  let leftStepping = 0;
  let rightStepping = 0;
  for (let i = 0; i < 14; i++) {
    if (rig.legs[i].stepping) {
      if (WIGGLEBEAN_LEG_TOPOLOGY[i].sideGroup === 'left') leftStepping++;
      else rightStepping++;
    }
  }

  const movingBackward = creature.vel.x * creature.facing < -25;
  const sameSideRearNeighbor = movingBackward
    ? SAME_SIDE_NEIGHBOR_BACKWARD
    : SAME_SIDE_NEIGHBOR_FORWARD;
  const legEvalOrder = movingBackward
    ? LEG_EVAL_ORDER_BACKWARD
    : LEG_EVAL_ORDER_FORWARD;

  // CR-8: Compute safe hug partner center at least bodyRx + 0.65 * partnerR in front!
  let hugPartnerX = creature.pos.x;
  let hugPartnerY = creature.pos.y;
  if (isHugging && creature.hugTargetPos) {
    const hugDir: 1 | -1 =
      Math.abs(creature.hugTargetPos.x - creature.pos.x) > 4
        ? creature.hugTargetPos.x >= creature.pos.x
          ? 1
          : -1
        : creature.facing;
    const minSep = WIGGLEBEAN_BODY_RX + 0.68 * rig.hugTargetRadius;
    const actualDist = Math.abs(creature.hugTargetPos.x - creature.pos.x);
    hugPartnerX =
      actualDist < minSep
        ? creature.pos.x + hugDir * minSep
        : creature.hugTargetPos.x;
    hugPartnerY = creature.hugTargetPos.y;
  }

  for (let idx = 0; idx < legEvalOrder.length; idx++) {
    const i = legEvalOrder[idx];
    const def = WIGGLEBEAN_LEG_TOPOLOGY[i];
    const legState = creature.legs[i];
    const solved = rig.legs[i];
    const maxReach = def.l1 + def.l2;

    bodyLocalToWorld(creature, legState.hipOffset.x, legState.hipOffset.y, _hipTmp, rig.gaitBobY);
    legState.hipWorld.x = _hipTmp.x;
    legState.hipWorld.y = _hipTmp.y;
    solved.hip.x = _hipTmp.x;
    solved.hip.y = _hipTmp.y;

    // ------------------------------------------------------------------------
    // Special Override A (CR-8): Clean 18-Legged Tickle-Hug!
    // Facing-side legs (`sideGroup === 'right'`) wrap gracefully around the
    // partner's FAR contour (split into 'back' & 'front' layers so partner sits
    // right between them — ZERO legs ever cross Wigglebean's face or chest!).
    // Rear-side legs (`sideGroup === 'left'`) plant warmly or wave behind back.
    // ------------------------------------------------------------------------
    if (isHugging && creature.hugTargetPos) {
      const isFacingSide = def.sideGroup === 'right';
      if (isFacingSide && def.role !== 'crest') {
        // 7 facing-side embracing legs (5..9, 12..13) wrap smoothly around partner's far contour!
        const wrapSlots: Record<number, number> = {
          13: -0.78,
          12: -0.45,
          9: -0.14,
          8: 0.14,
          7: 0.42,
          6: 0.68,
          5: 0.92,
        };
        const slotAngle = wrapSlots[def.id] ?? 0;
        const wrapDir = creature.facing;
        const farCenterAngle = wrapDir === 1 ? slotAngle : Math.PI - slotAngle;
        const squeeze = Math.sin(time * 6.5 + i * 1.1) * 3.5;
        const wrapR = rig.hugTargetRadius * 0.94 + squeeze;

        // Alternate front & back layers so partner is hugged lovingly from both sides!
        const isFrontWrap = def.id === 12 || def.id === 8 || def.id === 6;
        solved.hugLayer = isFrontWrap ? 'front' : 'back';

        _targetTmp.x = hugPartnerX + Math.cos(farCenterAngle) * wrapR;
        _targetTmp.y = hugPartnerY + Math.sin(farCenterAngle) * wrapR;

        // Extend hug reach slightly so flank legs comfortably embrace the partner's far side
        const dxH = _targetTmp.x - _hipTmp.x;
        const dyH = _targetTmp.y - _hipTmp.y;
        const distH = Math.hypot(dxH, dyH) || 1;
        const hugMax = maxReach * 1.48;
        if (distH > hugMax) {
          _targetTmp.x = _hipTmp.x + (dxH / distH) * hugMax;
          _targetTmp.y = _hipTmp.y + (dyH / distH) * hugMax;
        }

        const blend = Math.min(1, safeDt * 12);
        solved.foot.x = lerp(solved.foot.x, _targetTmp.x, blend);
        solved.foot.y = lerp(solved.foot.y, _targetTmp.y, blend);
        solved.stepping = false;
        solved.grounded = false;
        solved.hasGround = false;

        // Direct arched embrace curve (bows softly outward around partner, NEVER crosses face!)
        const midX = (_hipTmp.x + solved.foot.x) * 0.5;
        const midY = (_hipTmp.y + solved.foot.y) * 0.5;
        const outSign = slotAngle <= 0 ? -1 : 1;
        solved.knee.x = midX + wrapDir * 4;
        solved.knee.y = midY + outSign * 11;
        solved.control.x = midX + wrapDir * 5;
        solved.control.y = midY + outSign * (isFrontWrap ? 13 : 9);
        syncLegState(legState, solved);
        continue;
      }

      // Rear-side balance legs & top crest tufts: stay behind/above cleanly, NEVER cross face!
      solved.hugLayer = 'back';
      const worldPhi =
        (creature.facing === 1 ? def.angleRad : Math.PI - def.angleRad) +
        (creature.bodyAngle ?? 0);
      const cozyWiggle = Math.sin(time * 6.0 + i * 0.8) * 0.14;
      const reach = maxReach * (def.role === 'crest' ? 0.72 : 0.78);
      _targetTmp.x = _hipTmp.x + Math.cos(worldPhi + cozyWiggle) * reach;
      _targetTmp.y = _hipTmp.y + Math.sin(worldPhi + cozyWiggle) * reach;
      const blend = Math.min(1, safeDt * 10);
      solved.foot.x = lerp(solved.foot.x, _targetTmp.x, blend);
      solved.foot.y = lerp(solved.foot.y, _targetTmp.y, blend);
      solved.stepping = false;
      solved.grounded = false;
      solved.hasGround = false;
      finalizeLegIK(def, legState, solved, creature.facing, false);
      continue;
    }

    solved.hugLayer = 'back';

    // ------------------------------------------------------------------------
    // Special Override B (CR-7): Tight Circular Curl-Roll Ball!
    // ------------------------------------------------------------------------
    if (isCurled) {
      const worldPhi =
        (creature.facing === 1 ? def.angleRad : Math.PI - def.angleRad) +
        (creature.bodyAngle ?? 0);
      const spinSign = creature.vel.x < -10 ? -1 : creature.vel.x > 10 ? 1 : creature.facing;
      // Wrap legs tightly along the circular circumference hugging the rolling ball!
      const wrapArc = worldPhi - spinSign * 0.72;
      const ballRadius = 41.5 + Math.sin(time * 20 + i * 0.5) * 1.4;
      _targetTmp.x = creature.pos.x + Math.cos(wrapArc) * ballRadius;
      _targetTmp.y = creature.pos.y + Math.sin(wrapArc) * ballRadius;

      const blend = Math.min(1, safeDt * 20);
      solved.foot.x = lerp(solved.foot.x, _targetTmp.x, blend);
      solved.foot.y = lerp(solved.foot.y, _targetTmp.y, blend);
      solved.stepping = false;
      solved.grounded = false;
      solved.hasGround = false;

      // Smooth arc hugging outside the ball contour
      const midAngle = worldPhi - spinSign * 0.36;
      solved.knee.x = creature.pos.x + Math.cos(midAngle) * (ballRadius + 4.5);
      solved.knee.y = creature.pos.y + Math.sin(midAngle) * (ballRadius + 4.5);
      solved.control.x = solved.knee.x;
      solved.control.y = solved.knee.y;
      syncLegState(legState, solved);
      continue;
    }

    // ------------------------------------------------------------------------
    // Special Override C: Orange Spiral-Sun Pinwheel Glide!
    // ------------------------------------------------------------------------
    if (isGliding) {
      const worldPhi =
        (creature.facing === 1 ? def.angleRad : Math.PI - def.angleRad) +
        (creature.bodyAngle ?? 0);
      const wave = Math.sin(time * 13 + i * 0.35) * 0.22;
      const splayDist = maxReach * 0.9;
      _targetTmp.x =
        _hipTmp.x + Math.cos(worldPhi + wave) * splayDist - creature.vel.x * 0.02;
      _targetTmp.y = _hipTmp.y + Math.sin(worldPhi + wave) * splayDist - 6;

      const blend = Math.min(1, safeDt * 14);
      solved.foot.x = lerp(solved.foot.x, _targetTmp.x, blend);
      solved.foot.y = lerp(solved.foot.y, _targetTmp.y, blend);
      solved.stepping = false;
      solved.grounded = false;
      solved.hasGround = false;
      finalizeLegIK(def, legState, solved, creature.facing, false);
      continue;
    }

    // ------------------------------------------------------------------------
    // Special Override D: Violet Zigzag Ribbon-Zip Stream!
    // ------------------------------------------------------------------------
    if (isZipping) {
      const velAngle = Math.atan2(-creature.vel.y, -creature.vel.x);
      const fanSpread = ((i - 8.5) / 9) * 0.85;
      const flick = Math.sin(time * 26 + i * 0.7) * 0.14;
      const reach = maxReach * 0.82;
      _targetTmp.x = _hipTmp.x + Math.cos(velAngle + fanSpread + flick) * reach;
      _targetTmp.y = _hipTmp.y + Math.sin(velAngle + fanSpread + flick) * reach;

      const blend = Math.min(1, safeDt * 20);
      solved.foot.x = lerp(solved.foot.x, _targetTmp.x, blend);
      solved.foot.y = lerp(solved.foot.y, _targetTmp.y, blend);
      solved.stepping = false;
      solved.grounded = false;
      solved.hasGround = false;
      finalizeLegIK(def, legState, solved, creature.facing, false);
      continue;
    }

    // ------------------------------------------------------------------------
    // Special Override E: Blue Bubble-Float Swimming!
    // ------------------------------------------------------------------------
    if (isBubble) {
      const worldPhi =
        (creature.facing === 1 ? def.angleRad : Math.PI - def.angleRad) +
        (creature.bodyAngle ?? 0);
      const swim = Math.sin(time * 11 + i * 0.75) * 0.34;
      const reach = maxReach * (0.74 + Math.cos(time * 8 + i) * 0.08);
      _targetTmp.x = _hipTmp.x + Math.cos(worldPhi + swim) * reach;
      _targetTmp.y = _hipTmp.y + Math.sin(worldPhi + swim) * reach;

      const blend = Math.min(1, safeDt * 11);
      solved.foot.x = lerp(solved.foot.x, _targetTmp.x, blend);
      solved.foot.y = lerp(solved.foot.y, _targetTmp.y, blend);
      solved.stepping = false;
      solved.grounded = false;
      solved.hasGround = false;
      finalizeLegIK(def, legState, solved, creature.facing, false);
      continue;
    }

    // ------------------------------------------------------------------------
    // Standard Terrain Probe for Locomotion Legs (0..9) + Steep-Climb Flanks
    // ------------------------------------------------------------------------
    const canProbeGround =
      def.role === 'locomotion' || (def.role === 'flank' && steepClimb && creature.grounded);

    if (canProbeGround && creature.grounded) {
      const lookahead = clamp(velTangent * 0.18, -32, 32);
      const spreadAlongTangent = def.spread * creature.facing;
      const probeX = _hipTmp.x + tangentX * (lookahead + spreadAlongTangent);
      const probeY = _hipTmp.y + tangentY * (lookahead + spreadAlongTangent);

      let hit = raycastTerrainForFoot(
        probeX + surfNormal.x * 18,
        probeY + surfNormal.y * 18,
        probeX - surfNormal.x * (maxReach + 16),
        probeY - surfNormal.y * (maxReach + 16),
        ctx.terrain,
        creature.pos,
        false
      );

      if (!hit && def.role === 'locomotion' && (def.id === 3 || def.id === 4 || def.id === 8 || def.id === 9)) {
        const radAngle =
          (creature.facing === 1 ? def.angleRad : Math.PI - def.angleRad) +
          (creature.bodyAngle ?? 0);
        const rx = Math.cos(radAngle);
        const ry = Math.sin(radAngle);
        hit = raycastTerrainForFoot(
          _hipTmp.x - rx * 6,
          _hipTmp.y - ry * 6,
          _hipTmp.x + rx * (maxReach + 8),
          _hipTmp.y + ry * (maxReach + 8),
          ctx.terrain,
          creature.pos,
          true
        );
      }

      if (hit) {
        const hitDistFromHip = Math.hypot(hit.x - _hipTmp.x, hit.y - _hipTmp.y);
        if (hitDistFromHip <= maxReach * 0.98) {
          solved.hasGround = true;
          solved.idealFoot.x = hit.x;
          solved.idealFoot.y = hit.y;
          solved.idealNormal.x = hit.nx;
          solved.idealNormal.y = hit.ny;
          solved.surfaceColor = hit.color;
        } else {
          solved.hasGround = false;
        }
      } else {
        solved.hasGround = false;
      }
    } else {
      solved.hasGround = false;
    }

    // ------------------------------------------------------------------------
    // Execute CR-5 Lively Metachronal Gait OR CR-6 Parachute Flutter / CR-4 Droop
    // ------------------------------------------------------------------------
    if (solved.hasGround) {
      const excitedMul = rig.excitedNearShard || creature.giggleTimer > 0 ? 1.45 : 1.0;

      if (solved.stepping) {
        legState.stepProgress += (safeDt / solved.stepDuration) * excitedMul;
        const t = clamp(legState.stepProgress, 0, 1);
        const u = t * t * (3 - 2 * t);
        // CR-5: Crisp 14–19px vertical foot lift (extra punchy on front locomotion legs!)
        const isFrontLeg = def.sideGroup === 'right';
        const baseLift =
          (isFrontLeg ? 15.5 : 12.5) +
          Math.min(speed * 0.018, 4.5) +
          (rig.excitedNearShard ? 4.5 : 0);
        const lift = Math.sin(Math.PI * t) * baseLift;

        solved.foot.x =
          lerp(legState.stepStart.x, solved.idealFoot.x, u) + solved.idealNormal.x * lift;
        solved.foot.y =
          lerp(legState.stepStart.y, solved.idealFoot.y, u) + solved.idealNormal.y * lift;

        if (t >= 1) {
          solved.stepping = false;
          solved.grounded = true;
          legState.stepProgress = 1;
          solved.foot.x = solved.idealFoot.x;
          solved.foot.y = solved.idealFoot.y;
          if (def.sideGroup === 'left') leftStepping = Math.max(0, leftStepping - 1);
          else rightStepping = Math.max(0, rightStepping - 1);

          if (ctx.onFootstep && rig.footstepThrottleTimer <= 0) {
            rig.footstepThrottleTimer = 0.075;
            ctx.onFootstep(def.id, { x: solved.foot.x, y: solved.foot.y }, solved.surfaceColor);
          }
        }
      } else {
        const footErr = Math.hypot(
          solved.foot.x - solved.idealFoot.x,
          solved.foot.y - solved.idealFoot.y
        );
        const hipDist = Math.hypot(
          solved.foot.x - _hipTmp.x,
          solved.foot.y - _hipTmp.y
        );
        const baseThresh = absVx < 25 ? 11 : 15;
        const stepThreshold = rig.excitedNearShard ? baseThresh * 0.72 : baseThresh;
        const overstretched = hipDist > maxReach * 0.93;

        const tippyTappyTrigger =
          rig.excitedNearShard &&
          Math.sin(time * 16 + def.gaitWave * 2.09 + def.id * 0.5) > 0.86;

        const sideCount = def.sideGroup === 'left' ? leftStepping : rightStepping;
        const neighborIdx = sameSideRearNeighbor[def.id];
        const neighborOk =
          neighborIdx < 0 ||
          !rig.legs[neighborIdx].stepping ||
          creature.legs[neighborIdx].stepProgress > 0.38;

        if (
          overstretched ||
          ((footErr > stepThreshold || tippyTappyTrigger) && sideCount < 3 && neighborOk)
        ) {
          solved.stepping = true;
          solved.grounded = false;
          legState.stepStart.x = solved.foot.x;
          legState.stepStart.y = solved.foot.y;
          legState.stepProgress = 0;
          solved.stepDuration = clamp(0.135 - absVx * 0.00017, 0.068, 0.145);
          if (def.sideGroup === 'left') leftStepping++;
          else rightStepping++;
        } else {
          solved.grounded = true;
          solved.foot.x = lerp(solved.foot.x, solved.idealFoot.x, Math.min(1, safeDt * 1.4));
          solved.foot.y = lerp(solved.foot.y, solved.idealFoot.y, Math.min(1, safeDt * 1.4));
        }
      }
    } else {
      // Unplanted: CR-6 Parachute Flutter on Fall / Trailing on Rise / CR-4 Gravity Droop on Flanks!
      solved.stepping = false;
      solved.grounded = false;

      const baseLocalAngle = def.angleRad + def.gravityDroopRad;
      const worldPhi =
        (creature.facing === 1 ? baseLocalAngle : Math.PI - baseLocalAngle) +
        (creature.bodyAngle ?? 0);

      let finalAngle = worldPhi;
      let reachFrac = def.role === 'crest' ? 0.76 : 0.78;
      let dragX = 0;
      let dragY = 0;

      if (!creature.grounded) {
        const kickFreq = rig.excitedNearShard || creature.giggleTimer > 0 ? 26 : 17;
        const flutter = Math.sin(time * kickFreq + i * 0.82) * 0.3;

        if (creature.vel.y > 35) {
          // CR-6: Velocity-dragged buoyant PARACHUTE FLUTTER while falling!
          // Legs float UP & OUT rather than forming a symmetric starburst!
          const fallFactor = clamp((creature.vel.y - 35) / 360, 0, 1);
          const worldIsRight =
            (def.sideGroup === 'right' && creature.facing === 1) ||
            (def.sideGroup === 'left' && creature.facing === -1);
          // Target upward-and-outward parachute sweep angles (-38° right, -142° left)
          const chuteBase = worldIsRight
            ? -0.45 - (def.role === 'crest' ? 0.45 : def.role === 'flank' ? 0.25 : 0.08)
            : -Math.PI + 0.45 + (def.role === 'crest' ? 0.45 : def.role === 'flank' ? 0.25 : 0.08);
          const angleDiff = normalizeAngle(chuteBase - worldPhi);
          finalAngle = worldPhi + angleDiff * fallFactor * 0.76 + flutter * 0.95;
          reachFrac = 0.84;
          dragX = clamp(-creature.vel.x * 0.045, -20, 20);
          dragY = -clamp(creature.vel.y * 0.055, 4, 24);
        } else {
          // Rising jump: legs trail gracefully downward behind ascent!
          const riseFactor = clamp((-creature.vel.y) / 480, 0, 1);
          const downAngle = Math.PI * 0.5 + (def.sideGroup === 'left' ? 0.35 : -0.35) * creature.facing;
          const angleDiff = normalizeAngle(downAngle - worldPhi);
          finalAngle =
            worldPhi +
            angleDiff * riseFactor * (def.role === 'crest' ? 0.18 : 0.52) +
            flutter * 0.75;
          reachFrac = def.role === 'locomotion' ? 0.86 : 0.78;
          dragX = clamp(-creature.vel.x * 0.04, -18, 18);
          dragY = clamp(-creature.vel.y * 0.035, 0, 18);
        }
      } else {
        // Grounded flank & crest sway with CR-4 gravity droop + CR-5 run wave!
        const aeroLag = clamp(-creature.vel.x * 0.0018, -0.44, 0.44);
        const runWave =
          runFactor > 0.1
            ? Math.sin(rig.gaitCyclePhase + i * 0.75) * 0.22 * runFactor
            : Math.sin(time * 3.6 + i * 0.7) * 0.08;
        let swayAngle = aeroLag + runWave;

        // Friendly wave toward nearby NPC
        if (
          def.role === 'flank' &&
          rig.nearbyNpcSide !== 0 &&
          ((rig.nearbyNpcSide === 1 && def.sideGroup === 'right') ||
            (rig.nearbyNpcSide === -1 && def.sideGroup === 'left'))
        ) {
          swayAngle += Math.sin(time * 14 + i * 0.7) * 0.42 - rig.nearbyNpcSide * 0.26;
          reachFrac = 0.88;
        }

        // Cute solo idle scratch
        if (rig.scratchLegId === def.id && rig.scratchTimer > 0) {
          swayAngle += Math.sin(time * 32) * 0.38;
          reachFrac = 0.86;
        }

        if (creature.mood === 'awe' && def.role === 'crest') {
          reachFrac = 0.92;
          swayAngle += Math.sin(time * 10 + i) * 0.14;
        } else if (creature.giggleTimer > 0) {
          swayAngle += Math.sin(time * 24 + i * 0.9) * 0.28;
        }
        finalAngle = worldPhi + swayAngle;
      }

      const reach = maxReach * reachFrac;
      _targetTmp.x = _hipTmp.x + Math.cos(finalAngle) * reach + dragX;
      _targetTmp.y = _hipTmp.y + Math.sin(finalAngle) * reach + dragY;

      const followRate = !creature.grounded ? 15 : 12;
      const blend = Math.min(1, safeDt * followRate);
      solved.foot.x = lerp(solved.foot.x, _targetTmp.x, blend);
      solved.foot.y = lerp(solved.foot.y, _targetTmp.y, blend);
    }

    finalizeLegIK(def, legState, solved, creature.facing, false);
  }

  // --------------------------------------------------------------------------
  // 8. Three Charcoal Hair-Tuft Verlet Chains (+ Center V-Fork!)
  // --------------------------------------------------------------------------
  updateHairTufts(creature, rig, safeDt, time, isZipping, isHugging);

  // --------------------------------------------------------------------------
  // 9. Eye Gaze Smoothing & Natural Blink / Double-Blink Cycle
  // --------------------------------------------------------------------------
  let desiredGazeX = clamp(creature.vel.x / 260, -1, 1) * creature.facing;
  let desiredGazeY = clamp(creature.vel.y / 380, -0.7, 0.7);
  if (nearestGazeTarget) {
    const dx = nearestGazeTarget.x - creature.pos.x;
    const dy = nearestGazeTarget.y - (creature.pos.y - 19);
    const len = Math.hypot(dx, dy) || 1;
    desiredGazeX = (dx / len) * creature.facing;
    desiredGazeY = dy / len;
  } else if (creature.mood === 'glide') {
    desiredGazeY = 0.55;
  } else if (absVx < 12 && creature.grounded) {
    // Warm forward viewer-friendly idle gaze
    desiredGazeX = 0.12;
    desiredGazeY = -0.04;
  }

  const gazeLerp = 1 - Math.exp(-12 * safeDt);
  rig.gazeX = lerp(rig.gazeX, clamp(desiredGazeX, -1, 1), gazeLerp);
  rig.gazeY = lerp(rig.gazeY, clamp(desiredGazeY, -1, 1), gazeLerp);

  if (rig.blinkPhase > 0) {
    rig.blinkPhase += safeDt / 0.12;
    if (rig.blinkPhase >= 1) {
      rig.blinkPhase = 0;
      rig.blinkAmount = 0;
      if (rig.pendingDoubleBlink) {
        rig.pendingDoubleBlink = false;
        rig.nextBlinkIn = 0.08;
      } else {
        const r = Math.sin(time * 17.31 + creature.pos.x * 0.01) * 0.5 + 0.5;
        rig.nextBlinkIn = 2.6 + r * 2.6;
      }
    } else {
      const s = Math.sin(rig.blinkPhase * Math.PI);
      rig.blinkAmount = s * s;
    }
  } else {
    rig.nextBlinkIn -= safeDt;
    if (rig.nextBlinkIn <= 0) {
      rig.blinkPhase = 0.001;
      const doubleRoll = Math.sin(time * 41.7 + creature.pos.y * 0.03) * 0.5 + 0.5;
      rig.pendingDoubleBlink = doubleRoll < 0.18;
    }
    rig.blinkAmount = 0;
  }
  creature.blinkTimer = rig.nextBlinkIn;

  // --------------------------------------------------------------------------
  // 10. Decay Cosmetic Timers & Trail Points
  // --------------------------------------------------------------------------
  if (creature.paintPulse > 0) {
    creature.paintPulse = Math.max(0, creature.paintPulse - safeDt / 0.45);
  }
  if (creature.giggleTimer > 0) {
    creature.giggleTimer = Math.max(0, creature.giggleTimer - safeDt);
  }
  const targetGlow =
    creature.paintPulse > 0.05
      ? Math.max(creature.paintPulse, 0.5)
      : creature.activeGift === 'glow'
        ? 0.55
        : creature.mood === 'hug'
          ? 0.72
          : 0;
  creature.bellyGlow = lerp(creature.bellyGlow, targetGlow, Math.min(1, safeDt * 7));

  for (let i = creature.trailPoints.length - 1; i >= 0; i--) {
    const tp = creature.trailPoints[i];
    tp.age += safeDt;
    if (tp.age >= tp.maxAge) {
      creature.trailPoints.splice(i, 1);
    }
  }

  return rig;
}

function syncLegState(legState: CreatureLegState, solved: SolvedLegIK): void {
  legState.footWorld.x = solved.foot.x;
  legState.footWorld.y = solved.foot.y;
  legState.targetWorld.x = solved.idealFoot.x;
  legState.targetWorld.y = solved.idealFoot.y;
  legState.stepping = solved.stepping;
  legState.grounded = solved.grounded;
}

function finalizeLegIK(
  def: LegTopologyDef,
  legState: CreatureLegState,
  solved: SolvedLegIK,
  facing: 1 | -1,
  bowOutForHug: boolean
): void {
  const bendDir = (def.bendDir * facing) as 1 | -1;
  solve2BoneIK(
    solved.hip,
    solved.foot,
    def.l1,
    def.l2,
    bendDir,
    solved.knee,
    solved.foot
  );

  const midX = (solved.hip.x + solved.foot.x) * 0.5;
  const midY = (solved.hip.y + solved.foot.y) * 0.5;
  let ctrlX = lerp(midX, solved.knee.x, def.bowWeight);
  let ctrlY = lerp(midY, solved.knee.y, def.bowWeight);

  if (bowOutForHug) {
    const dx = solved.foot.x - solved.hip.x;
    const dy = solved.foot.y - solved.hip.y;
    const len = Math.hypot(dx, dy) || 1;
    const nx = (-dy / len) * bendDir;
    const ny = (dx / len) * bendDir;
    ctrlX += nx * 6.0;
    ctrlY += ny * 6.0;
  }

  solved.control.x = ctrlX;
  solved.control.y = ctrlY;
  syncLegState(legState, solved);
}

/**
 * SPEC-2 + CR-5: Bouncy Verlet Hair Solver with 0.97 velocity retention, per-joint angular
 * springs (stiffness [0.32, 0.22, 0.14]) & ±35° bend limit + trailing drag when running!
 */
function solveBouncyHairChain(
  pts: Vec2[],
  prev: Vec2[],
  segLengths: readonly number[],
  stiffness: readonly number[],
  anchor: Vec2,
  rootRestAngle: number,
  dt: number,
  time: number,
  tuftIndex: number,
  vel: Vec2,
  isZipping: boolean
): void {
  const frameScale = dt * 60;
  const retention = Math.pow(HAIR_VELOCITY_RETENTION, frameScale);
  const dtSq = dt * dt;

  for (let k = 1; k < pts.length; k++) {
    const p = pts[k];
    const o = prev[k];
    const vx = (p.x - o.x) * retention;
    const vy = (p.y - o.y) * retention;
    o.x = p.x;
    o.y = p.y;

    const windX = Math.sin(time * 4.2 + tuftIndex * 1.4 + k * 0.9) * 24;
    const windY = Math.cos(time * 3.1 + tuftIndex + k) * 10;
    // CR-5: Noticeable breezy trail behind Wigglebean while scuttling!
    const aeroDragX = isZipping ? -vel.x * 0.45 : -vel.x * 0.22;
    const aeroDragY = isZipping ? -vel.y * 0.32 : -vel.y * 0.05;

    p.x += vx + (windX + aeroDragX) * dtSq;
    p.y += vy + (windY + aeroDragY) * dtSq;
  }

  pts[0].x = anchor.x;
  pts[0].y = anchor.y;
  prev[0].x = anchor.x;
  prev[0].y = anchor.y;

  let parentAngle = rootRestAngle;
  for (let k = 1; k < pts.length; k++) {
    const a = pts[k - 1];
    const b = pts[k];
    const prevB = prev[k];
    const segLen = segLengths[k - 1];
    const kJoint = stiffness[Math.min(k - 1, stiffness.length - 1)];

    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const curAngle = Math.hypot(dx, dy) > 0.001 ? Math.atan2(dy, dx) : parentAngle;

    const targetRest = parentAngle + (tuftIndex === 0 ? -0.08 : tuftIndex === 2 ? 0.08 : -0.03);
    const angErr = normalizeAngle(targetRest - curAngle);

    let nextAngle = curAngle + angErr * kJoint * frameScale * 0.55;

    const relToRest = normalizeAngle(nextAngle - targetRest);
    let hitLimit = false;
    if (relToRest > HAIR_MAX_BEND_RAD) {
      nextAngle = targetRest + HAIR_MAX_BEND_RAD;
      hitLimit = true;
    } else if (relToRest < -HAIR_MAX_BEND_RAD) {
      nextAngle = targetRest - HAIR_MAX_BEND_RAD;
      hitLimit = true;
    }

    b.x = a.x + Math.cos(nextAngle) * segLen;
    b.y = a.y + Math.sin(nextAngle) * segLen;

    if (hitLimit) {
      prevB.x = lerp(prevB.x, b.x, 0.28);
      prevB.y = lerp(prevB.y, b.y, 0.28);
    }

    parentAngle = nextAngle;
  }
}

function updateHairTufts(
  creature: CreatureState,
  rig: WigglebeanRigData,
  dt: number,
  time: number,
  isZipping: boolean,
  isHugging: boolean
): void {
  const angle = creature.bodyAngle ?? 0;

  for (let t = 0; t < HAIR_TUFT_CONFIGS.length; t++) {
    const cfg = HAIR_TUFT_CONFIGS[t];
    const tuft = creature.hairTufts[t];
    if (!tuft) continue;

    bodyLocalToWorld(creature, cfg.anchorLocal.x, cfg.anchorLocal.y, _hipTmp, rig.gaitBobY);

    const restAngleBase =
      (creature.facing === 1 ? cfg.restAngleRad : Math.PI - cfg.restAngleRad) +
      angle +
      (isHugging ? creature.facing * 0.28 : 0);

    solveBouncyHairChain(
      tuft.points,
      tuft.prevPoints,
      cfg.segLengths,
      HAIR_JOINT_STIFFNESS,
      _hipTmp,
      restAngleBase,
      dt,
      time,
      t,
      creature.vel,
      isZipping
    );
  }

  const centerAttach = creature.hairTufts[1]?.points[1];
  if (centerAttach) {
    const forkAngle =
      (creature.facing === 1 ? CENTER_VFORK_ANGLE : Math.PI - CENTER_VFORK_ANGLE) +
      angle +
      (isHugging ? creature.facing * 0.25 : 0);

    solveBouncyHairChain(
      rig.centerHairForkPoints,
      rig.centerHairForkPrev,
      CENTER_VFORK_SEGS,
      CENTER_VFORK_STIFFNESS,
      centerAttach,
      forkAngle,
      dt,
      time,
      2,
      creature.vel,
      isZipping
    );
  }
}

export function resolveDynamicMood(
  creature: CreatureState,
  pinnedMood: CreatureMood | null = null
): CreatureMood {
  if (pinnedMood) return pinnedMood;
  if (creature.hugTargetPos) return 'hug';
  if (creature.giggleTimer > 0) return 'giggle';
  if (creature.gliding) return 'glide';
  if (!creature.grounded && creature.vel.y < -180) return 'bounce';
  const rig = getWigglebeanRigData(creature);
  if (rig.excitedNearShard) return 'curious';
  return 'happy';
}
