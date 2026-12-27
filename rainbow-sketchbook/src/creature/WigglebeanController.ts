/**
 * WigglebeanController.ts — 60 Hz 4–7yo Joyful Platformer Physics, 18-Leg Climbing & 6 Color Gifts
 *
 * Implements the exact indie-design-bible.md tuning so Wigglebean feels snappy & lively
 * to Dad while remaining magically kind and frustration-free for Emma (ages 4–7):
 *  - 185 ms coyote time, 185 ms jump buffer, 120 ms Yoshi-style apex hang (0.45x gravity)
 *  - 16 px overhead corner nudge + 22 px automatic 18-leg step-up
 *  - Effortless unlimited-stamina 18-leg slope & wall climbing + auto-mantle + wall-jump
 *  - Down curl-and-roll ball (Pikuniku × LocoRoco) with downhill boost & somersault hop
 *  - Zero-death soft crayon-cloud safety bounce & rainbow arc recovery to lastSafePos
 *  - 1-button contextual Smart Magic for all 6 Rainbow Color Gifts:
 *      Red Ember Bounce · Orange Spiral-Sun Glide · Yellow Tickle-Glow ·
 *      Green Belly-Sprout Vine Bridges · Blue Bubble Float · Violet Zigzag Ribbon-Zip
 *  - Instant Paint/Sparkle pulse & Wandersong-style Giggle/Sing button
 *  - Simultaneous Keyboard/Gamepad + Pointer/Touch co-play support
 */

import type {
  Bounds,
  ColorGiftId,
  CreatureMood,
  CreatureState,
  InputState,
  InteractiveDoodle,
  NpcEntity,
  RainbowColor,
  TerrainSegment,
  TrailPoint,
  Vec2,
} from '../types/game';
import {
  COLOR_FOR_GIFT,
  CrayonPalette,
  GIFT_FOR_COLOR,
} from '../types/game';
import {
  applyScaleVelImpulse,
  applySquashImpulse,
  resolveDynamicMood,
  setSquashSnapshot,
  triggerSproutPop,
  updateWigglebeanRig,
} from './WigglebeanRig';

// ============================================================================
// Emma-Tuned Physics Constants (docs/indie-design-bible.md §2.2 – §3.2)
// ============================================================================

export const PHYSICS_CONFIG = {
  maxRunSpeed: 295,
  groundAccel: 2150,
  groundDecel: 1850,
  airAccel: 1935, // 90% air steering forgiveness
  airDecel: 680,

  jumpVelocity: -570,
  ascentGravity: 1180,
  descentGravity: 1420,
  terminalFallSpeed: 540,
  jumpCutMultiplier: 0.6,
  jumpCutThresholdVy: -220,

  coyoteTime: 0.185, // 185 ms (11 frames)
  jumpBufferTime: 0.185, // 185 ms (11 frames)
  apexHangDuration: 0.12, // 120 ms buoyant float
  apexVyThreshold: 105,
  apexGravityScale: 0.45,
  apexAirAccelMul: 1.15,

  overheadCornerNudge: 16,
  autoStepHeight: 22,
  groundSnapDist: 14,

  // 18-leg wall climbing (unlimited stamina!)
  climbSpeed: 200,
  wallClingPauseSec: 0.6,
  wallSlideSpeed: 90,
  wallCoyoteTime: 0.16,
  wallJumpVx: 310,
  wallJumpVy: -530,
  autoMantleHeight: 24,

  // Curl & Roll (Down held)
  rollDecel: 420,
  rollDownhillBoost: 520,
  rollMaxSpeed: 430,
  rollJumpMultiplier: 1.12,

  // 6 Rainbow Color Gifts
  emberBounceVy: -790,
  emberTrampolineVy: -860,
  standardTrampolineVy: -710,
  emberSquishDuration: 0.14,

  glideMaxFallSpeed: 95,
  glideHorizontalSpeed: 315,
  glideUpdraftVy: -255,

  glowPulseRadius: 250,
  glowDurationSec: 5.0,
  glowPassiveRadius: 120,

  sproutAnchorRange: 175,

  bubbleClimbVy: -160,
  bubbleBobAmp: 24,
  bubbleBobFreq: 2.2,
  bubbleHorizontalSpeed: 220,
  bubbleDurationSec: 4.0,
  bubblePopJumpVy: -440,
  bubbleGeyserRange: 165,

  zigzagAttachRange: 155,
  zigzagSpeed: 610,
  zigzagBoostSpeed: 720,
  zigzagLaunchVy: -480,

  // Paint & Giggle
  paintRadius: 155,
  paintCooldownSec: 0.22,
  giggleRadius: 240,
  giggleDurationSec: 1.15,
  giggleMicroHopVy: -120,

  // Cloud safety net
  cloudSafetyMargin: 85,
  cloudRescueDurationSec: 0.7,
} as const;

// ============================================================================
// Event Callbacks & Controller Step Context
// ============================================================================

export interface WigglebeanControllerEvents {
  onJump?: (pos: Vec2, superBounce: boolean, wallJump: boolean) => void;
  onLand?: (pos: Vec2, impactSpeed: number, surfaceColor: string) => void;
  onFootstep?: (legIndex: number, pos: Vec2, surfaceColor: string) => void;
  onPaintPulse?: (
    pos: Vec2,
    radius: number,
    color: string,
    affectedDoodles: InteractiveDoodle[]
  ) => void;
  onGiggle?: (pos: Vec2, radius: number) => void;
  onGiftActivate?: (
    gift: ColorGiftId,
    pos: Vec2,
    targetDoodle?: InteractiveDoodle
  ) => void;
  onWallSlide?: (pos: Vec2, normal: Vec2) => void;
  onCloudRescue?: (fromPos: Vec2, toPos: Vec2) => void;
  onRollSpin?: (pos: Vec2) => void;
  onDoodleBounce?: (doodle: InteractiveDoodle, chainCount: number) => void;
  onGlowReveal?: (pos: Vec2, radius: number, revealedDoodles: InteractiveDoodle[]) => void;
  onSproutBridge?: (anchorDoodle: InteractiveDoodle) => void;
  onHugStart?: (targetPos: Vec2) => void;
  onHugComplete?: (targetPos: Vec2) => void;
}

export interface WigglebeanStepContext {
  terrain: readonly TerrainSegment[];
  doodles: readonly InteractiveDoodle[];
  npcs?: readonly NpcEntity[];
  worldBounds: Bounds;
  unlockedColors: readonly RainbowColor[];
  /** Optional user-picked favorite trail/gift color from top-left Crayon Tray */
  preferredColor?: RainbowColor | null;
  events?: WigglebeanControllerEvents;
}

// ============================================================================
// Internal Collision Helpers
// ============================================================================

interface ClosestEdgeResult {
  cx: number;
  cy: number;
  nx: number;
  ny: number;
  dist: number;
  segment: TerrainSegment;
  edgeTopY: number;
}

function closestPointOnSegment(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number
): { x: number; y: number; t: number } {
  const abx = bx - ax;
  const aby = by - ay;
  const lenSq = abx * abx + aby * aby;
  if (lenSq < 1e-6) return { x: ax, y: ay, t: 0 };
  let t = ((px - ax) * abx + (py - ay) * aby) / lenSq;
  if (t < 0) t = 0;
  else if (t > 1) t = 1;
  return { x: ax + abx * t, y: ay + aby * t, t };
}

function getEdgeNormal(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  segNormal: Vec2,
  px: number,
  py: number,
  cx: number,
  cy: number
): { nx: number; ny: number } {
  const dx = bx - ax;
  const dy = by - ay;
  const len = Math.hypot(dx, dy) || 1;
  let nx = -dy / len;
  let ny = dx / len;

  const dotSeg = nx * segNormal.x + ny * segNormal.y;
  if (Math.abs(dotSeg) > 0.15) {
    if (dotSeg < 0) {
      nx = -nx;
      ny = -ny;
    }
  } else {
    const toPx = px - cx;
    const toPy = py - cy;
    if (nx * toPx + ny * toPy < 0) {
      nx = -nx;
      ny = -ny;
    }
  }
  return { nx, ny };
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function moveTowards(current: number, target: number, maxDelta: number): number {
  if (Math.abs(target - current) <= maxDelta) return target;
  return current + Math.sign(target - current) * maxDelta;
}

// ============================================================================
// WigglebeanController Class
// ============================================================================

interface ActiveRailState {
  doodle: InteractiveDoodle;
  points: Vec2[];
  cumLengths: number[];
  totalLength: number;
  distanceAlong: number;
  direction: 1 | -1;
}

interface CloudRescueState {
  active: boolean;
  elapsed: number;
  from: Vec2;
  ctrl1: Vec2;
  ctrl2: Vec2;
  to: Vec2;
}

export class WigglebeanController {
  private coyoteTimer = 0;
  private jumpBufferTimer = 0;
  private apexHangTimer = 0;
  private apexUsed = false;

  // 18-leg wall climbing state
  private wallSticking = false;
  private wallNormal: Vec2 = { x: 0, y: 0 };
  private wallClingIdleTimer = 0;
  private wallCoyoteTimer = 0;
  private lastWallNormalX = 0;
  private wallSlideSoundTimer = 0;
  private wallTopY = 0;

  // Curl-roll spin tracking
  private rollSpinAccum = 0;

  // Cooldowns & active gift timers
  private paintCooldown = 0;
  private emberChargeTimer = 0;
  private glowActiveTimer = 0;
  private bubbleTimer = 0;
  private bubblePhase = 0;
  private activeRail: ActiveRailState | null = null;
  private railDetachCooldown = 0;

  // Trampoline bounce chain (musical pentatonic escalation!)
  private bounceChainCount = 0;
  private bounceChainResetTimer = 0;
  private trampolineCooldown = 0;

  // Cosmetic rainbow trail boost after painting/collecting
  private rainbowTrailTimer = 0;
  private rainbowTrailColor: string = CrayonPalette.creaturePink;
  private trailSpawnAccum = 0;

  // Safe ground anchor & zero-death cloud rescue
  private lastSafePos: Vec2 = { x: 200, y: 900 };
  private safeGroundTimer = 0;
  private cloudRescue: CloudRescueState = {
    active: false,
    elapsed: 0,
    from: { x: 0, y: 0 },
    ctrl1: { x: 0, y: 0 },
    ctrl2: { x: 0, y: 0 },
    to: { x: 0, y: 0 },
  };

  // Cinematic mood / 18-leg hug override
  private hugTimer = 0;
  private hugTargetPos: Vec2 | null = null;
  private hugTargetRadius = 46;
  private aweTimer = 0;

  // Track previous Y to make one-way ribbon platforms clean & forgiving
  private prevPosY = 0;
  private wasGrounded = false;
  private lastGroundColor: string = CrayonPalette.terracotta;

  constructor(initialSafePos?: Vec2) {
    if (initialSafePos) {
      this.lastSafePos = { x: initialSafePos.x, y: initialSafePos.y };
      this.prevPosY = initialSafePos.y;
    }
  }

  /** Resets transient movement/gift states when entering a new sketchbook page. */
  public resetForPage(spawnPos: Vec2): void {
    this.coyoteTimer = 0;
    this.jumpBufferTimer = 0;
    this.apexHangTimer = 0;
    this.apexUsed = false;
    this.wallSticking = false;
    this.wallClingIdleTimer = 0;
    this.wallCoyoteTimer = 0;
    this.rollSpinAccum = 0;
    this.paintCooldown = 0;
    this.emberChargeTimer = 0;
    this.glowActiveTimer = 0;
    this.bubbleTimer = 0;
    this.activeRail = null;
    this.railDetachCooldown = 0;
    this.bounceChainCount = 0;
    this.trampolineCooldown = 0;
    this.rainbowTrailTimer = 0;
    this.safeGroundTimer = 0;
    this.lastSafePos = { x: spawnPos.x, y: spawnPos.y };
    this.prevPosY = spawnPos.y;
    this.wasGrounded = false;
    this.cloudRescue.active = false;
    this.hugTimer = 0;
    this.hugTargetPos = null;
    this.aweTimer = 0;
  }

  /** Initiates Wigglebean's heartwarming 18-legged wrap-around tickle-hug! (CR-8 spaced cleanly) */
  public triggerHug(
    creature: CreatureState,
    targetPos: Vec2,
    durationSec = 2.8,
    targetRadius = 42,
    events?: WigglebeanControllerEvents
  ): void {
    this.hugTimer = durationSec;
    this.hugTargetPos = { x: targetPos.x, y: targetPos.y };
    this.hugTargetRadius = targetRadius;
    this.activeRail = null;
    this.bubbleTimer = 0;
    creature.mood = 'hug';
    creature.hugTargetPos = { x: targetPos.x, y: targetPos.y };
    creature.vel.x *= 0.15;
    creature.vel.y = 0;
    creature.curled = false;
    creature.gliding = false;
    creature.bubbleFloating = false;
    creature.facing = targetPos.x >= creature.pos.x ? 1 : -1;
    setSquashSnapshot(creature, 1.12, 0.9);
    events?.onHugStart?.({ x: targetPos.x, y: targetPos.y });
  }

  /** Triggers Wigglebean's wide-eyed starry 'awe' expression (e.g. Rainbow Shard bloom!). */
  public triggerAwe(creature: CreatureState, durationSec = 1.8): void {
    this.aweTimer = Math.max(this.aweTimer, durationSec);
    creature.mood = 'awe';
    applySquashImpulse(creature, 0.14, 2.2);
  }

  /** Grants temporary glowing rainbow wax footprints after painting/collecting. */
  public boostRainbowTrail(color: string, durationSec = 2.5): void {
    this.rainbowTrailTimer = Math.max(this.rainbowTrailTimer, durationSec);
    this.rainbowTrailColor = color;
  }

  /** True while Yellow Tickle-Glow wave is actively illuminating hidden doodles. */
  public isGlowActive(): boolean {
    return this.glowActiveTimer > 0;
  }

  /**
   * Advances Wigglebean physics, collisions, 1-button contextual Color Gifts,
   * and 18-leg procedural IK rig for one fixed-timestep tick (`dt = 1/60`).
   */
  public update(
    creature: CreatureState,
    input: InputState,
    dt: number,
    ctx: WigglebeanStepContext
  ): void {
    const safeDt = Math.min(Math.max(dt, 1 / 240), 1 / 24);
    const unlocked = new Set<RainbowColor>(ctx.unlockedColors);
    const events = ctx.events;

    this.prevPosY = creature.pos.y;
    this.wasGrounded = creature.grounded;

    // Tick timers
    if (this.paintCooldown > 0) this.paintCooldown = Math.max(0, this.paintCooldown - safeDt);
    if (this.railDetachCooldown > 0)
      this.railDetachCooldown = Math.max(0, this.railDetachCooldown - safeDt);
    if (this.trampolineCooldown > 0)
      this.trampolineCooldown = Math.max(0, this.trampolineCooldown - safeDt);
    if (this.glowActiveTimer > 0)
      this.glowActiveTimer = Math.max(0, this.glowActiveTimer - safeDt);
    if (this.rainbowTrailTimer > 0)
      this.rainbowTrailTimer = Math.max(0, this.rainbowTrailTimer - safeDt);
    if (this.aweTimer > 0) this.aweTimer = Math.max(0, this.aweTimer - safeDt);
    if (this.bounceChainResetTimer > 0) {
      this.bounceChainResetTimer -= safeDt;
      if (this.bounceChainResetTimer <= 0) this.bounceChainCount = 0;
    }

    // ------------------------------------------------------------------------
    // Mode 0: Soft Cloud Rainbow Arc Recovery (Zero-Death Fail-Safe!)
    // ------------------------------------------------------------------------
    if (this.cloudRescue.active) {
      this.stepCloudRescue(creature, safeDt, ctx);
      return;
    }

    // ------------------------------------------------------------------------
    // Mode 1: Active 18-Legged Tickle-Hug (CR-8: Partner sits cleanly in front!)
    // ------------------------------------------------------------------------
    if (this.hugTimer > 0 && this.hugTargetPos) {
      this.hugTimer -= safeDt;
      // CR-8: Position partner center at least bodyRx + 0.68 * partnerR in front of Wigglebean
      const hugSep = creature.radius + this.hugTargetRadius * 0.68;
      const desiredX = this.hugTargetPos.x - creature.facing * hugSep;
      const desiredY = this.hugTargetPos.y + 4;
      creature.pos.x += (desiredX - creature.pos.x) * Math.min(1, safeDt * 6);
      creature.pos.y += (desiredY - creature.pos.y) * Math.min(1, safeDt * 6);
      creature.vel.x = 0;
      creature.vel.y = 0;
      creature.mood = 'hug';
      creature.hugTargetPos = this.hugTargetPos;
      if (this.hugTimer <= 0) {
        const finishedPos = { ...this.hugTargetPos };
        this.hugTargetPos = null;
        creature.hugTargetPos = null;
        creature.mood = 'happy';
        events?.onHugComplete?.(finishedPos);
      }
      updateWigglebeanRig(creature, safeDt, {
        terrain: ctx.terrain,
        doodles: ctx.doodles,
        npcs: ctx.npcs,
        pointerWorldPos: input.pointerWorldPos,
        hugTargetRadius: this.hugTargetRadius,
        onFootstep: events?.onFootstep,
      });
      return;
    }

    // ------------------------------------------------------------------------
    // Resolve Combined Movement Intent (Keyboard/Gamepad + Co-Play Pointer)
    // ------------------------------------------------------------------------
    let moveX = clamp(input.moveX, -1, 1);
    let moveY = clamp(input.moveY, -1, 1);
    let jumpPressed = input.jumpPressed;
    let jumpHeld = input.jumpHeld;

    if (
      Math.abs(moveX) < 0.05 &&
      Math.abs(moveY) < 0.05 &&
      input.pointerActive &&
      input.pointerDown &&
      input.pointerWorldPos
    ) {
      const pdx = input.pointerWorldPos.x - creature.pos.x;
      const pdy = input.pointerWorldPos.y - creature.pos.y;
      if (Math.abs(pdx) > 28) {
        moveX = clamp(pdx / 120, -1, 1);
      }
      if (pdy < -75 && Math.abs(pdx) < 120 && creature.grounded) {
        // Holding high above Wigglebean triggers climb or gentle jump
        moveY = -1;
      } else if (pdy > 75 && Math.abs(pdx) < 70 && creature.grounded) {
        moveY = 1; // Curl & roll!
      }
    }

    if (Math.abs(moveX) > 0.12) {
      const nextFacing: 1 | -1 = moveX > 0 ? 1 : -1;
      if (nextFacing !== creature.facing && creature.grounded) {
        // Tiny snappy turn squish
        applySquashImpulse(creature, -0.05, -0.8);
      }
      creature.facing = nextFacing;
    }

    // Jump buffer tracking (185 ms!)
    if (jumpPressed) {
      this.jumpBufferTimer = PHYSICS_CONFIG.jumpBufferTime;
    } else if (this.jumpBufferTimer > 0) {
      this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - safeDt);
    }

    // ------------------------------------------------------------------------
    // Handle Giggle / Sing Button (Always Joyful — Never Dead!)
    // ------------------------------------------------------------------------
    if (input.gigglePressed) {
      creature.giggleTimer = PHYSICS_CONFIG.giggleDurationSec;
      creature.mood = 'giggle';
      setSquashSnapshot(creature, 0.86, 1.16);
      if (creature.grounded && !this.activeRail) {
        creature.vel.y = Math.min(creature.vel.y, PHYSICS_CONFIG.giggleMicroHopVy);
      }
      events?.onGiggle?.({ x: creature.pos.x, y: creature.pos.y }, PHYSICS_CONFIG.giggleRadius);

      // Yellow Tickle-Glow also fires seamlessly when giggling if Yellow is unlocked!
      if (unlocked.has('yellow')) {
        this.activateTickleGlow(creature, ctx, false);
      }
    }

    // ------------------------------------------------------------------------
    // Handle Paint / Sparkle Pulse & 1-Button Contextual Rainbow Color Gifts
    // ------------------------------------------------------------------------
    if (input.paintPressed && this.paintCooldown <= 0) {
      this.triggerPaintPulse(creature, ctx, unlocked);
    }
    if (input.giftPressed) {
      this.triggerContextualGift(creature, ctx, unlocked, true);
    }

    // Passive Yellow Tickle-Glow aura illuminates hidden doodles nearby
    if (unlocked.has('yellow')) {
      const glowR =
        this.glowActiveTimer > 0
          ? PHYSICS_CONFIG.glowPulseRadius
          : PHYSICS_CONFIG.glowPassiveRadius;
      this.checkSecretInkReveal(creature, ctx, glowR);
    }

    // ------------------------------------------------------------------------
    // Mode 2: Active Violet Zigzag Ribbon-Zip Rail!
    // ------------------------------------------------------------------------
    if (this.activeRail) {
      this.stepZigzagRail(creature, moveX, jumpPressed, safeDt, ctx);
      this.finalizeFrame(creature, input, safeDt, ctx);
      return;
    }

    // Auto-attach to a painted zigzag-rail if Violet is unlocked and touching it
    if (unlocked.has('violet') && this.railDetachCooldown <= 0) {
      const touchedRail = this.findNearbyDoodle(
        creature.pos,
        ctx.doodles,
        'zigzag-rail',
        66,
        true
      );
      if (touchedRail && touchedRail.pathPoints && touchedRail.pathPoints.length >= 2) {
        this.attachToZigzagRail(creature, touchedRail, ctx);
        this.finalizeFrame(creature, input, safeDt, ctx);
        return;
      }
    }

    // ------------------------------------------------------------------------
    // Mode 3: Red Ember Bounce Squish Anticipation (140 ms juicy spring!)
    // ------------------------------------------------------------------------
    if (this.emberChargeTimer > 0) {
      this.emberChargeTimer -= safeDt;
      creature.vel.x *= 0.85;
      creature.vel.y = 0;
      creature.activeGift = 'bounce';
      creature.bellyGlow = 1;
      setSquashSnapshot(creature, 1.32, 0.74);
      if (this.emberChargeTimer <= 0) {
        creature.vel.y = PHYSICS_CONFIG.emberBounceVy;
        creature.grounded = false;
        this.coyoteTimer = 0;
        this.jumpBufferTimer = 0;
        this.apexUsed = false;
        applyScaleVelImpulse(creature, 12.0, true);
        events?.onJump?.({ x: creature.pos.x, y: creature.pos.y }, true, false);
        events?.onGiftActivate?.('bounce', { x: creature.pos.x, y: creature.pos.y });
      }
      this.finalizeFrame(creature, input, safeDt, ctx);
      return;
    }

    // ------------------------------------------------------------------------
    // Mode 4: Blue Bubble Float!
    // ------------------------------------------------------------------------
    const inBubbleGeyser = this.isInsideBubbleGeyser(creature.pos, ctx.doodles);
    if (inBubbleGeyser && unlocked.has('blue') && this.bubbleTimer <= 0) {
      this.startBubbleFloat(creature, ctx, inBubbleGeyser);
    }

    if (this.bubbleTimer > 0) {
      this.stepBubbleFloat(
        creature,
        moveX,
        jumpPressed,
        Boolean(inBubbleGeyser),
        safeDt,
        ctx
      );
      this.resolveTerrainCollisions(creature, ctx.terrain, moveX, moveY, safeDt, events);
      this.clampToWorldBounds(creature, ctx);
      this.finalizeFrame(creature, input, safeDt, ctx);
      return;
    }

    // ------------------------------------------------------------------------
    // Mode 5: Standard Locomotion, Curl-Roll, 18-Leg Climbing & Spiral-Sun Glide
    // ------------------------------------------------------------------------
    const wantsCurl =
      moveY > 0.55 && !this.wallSticking && (creature.grounded || Boolean(creature.curled));
    creature.curled = wantsCurl;

    // Coyote & Wall-Coyote Timers
    if (creature.grounded) {
      this.coyoteTimer = PHYSICS_CONFIG.coyoteTime;
      this.apexUsed = false;
      this.apexHangTimer = 0;
    } else if (this.coyoteTimer > 0) {
      this.coyoteTimer = Math.max(0, this.coyoteTimer - safeDt);
    }

    if (this.wallSticking) {
      this.wallCoyoteTimer = PHYSICS_CONFIG.wallCoyoteTime;
      this.lastWallNormalX = this.wallNormal.x;
    } else if (this.wallCoyoteTimer > 0) {
      this.wallCoyoteTimer = Math.max(0, this.wallCoyoteTimer - safeDt);
    }

    creature.coyoteTimer = this.coyoteTimer;
    creature.jumpBufferTimer = this.jumpBufferTimer;

    // Check Jump Execution (Standard, Curl Somersault, or Forgiving Wall-Jump!)
    if (this.jumpBufferTimer > 0) {
      if (this.coyoteTimer > 0) {
        const isRollHop = Boolean(creature.curled);
        // Holding Down + Jump with Red unlocked triggers Ember Super-Bounce!
        if (moveY > 0.55 && unlocked.has('red') && Math.abs(creature.vel.x) < 90) {
          this.emberChargeTimer = PHYSICS_CONFIG.emberSquishDuration;
          this.jumpBufferTimer = 0;
          this.coyoteTimer = 0;
        } else {
          creature.vel.y =
            PHYSICS_CONFIG.jumpVelocity *
            (isRollHop ? PHYSICS_CONFIG.rollJumpMultiplier : 1.0);
          creature.grounded = false;
          creature.curled = false;
          this.wallSticking = false;
          this.coyoteTimer = 0;
          this.jumpBufferTimer = 0;
          this.apexUsed = false;
          // SPEC-3: Pure scaleVelY impulse (+9.5) with 1-frame pre-squash (0.94)!
          applyScaleVelImpulse(creature, isRollHop ? 10.8 : 9.5, true);
          events?.onJump?.({ x: creature.pos.x, y: creature.pos.y }, isRollHop, false);
        }
      } else if (this.wallCoyoteTimer > 0) {
        // Forgiving 18-leg wall-jump!
        const pushX = this.lastWallNormalX !== 0 ? Math.sign(this.lastWallNormalX) : -creature.facing;
        creature.vel.x = pushX * PHYSICS_CONFIG.wallJumpVx;
        creature.vel.y = PHYSICS_CONFIG.wallJumpVy;
        creature.facing = pushX >= 0 ? 1 : -1;
        creature.grounded = false;
        this.wallSticking = false;
        this.wallCoyoteTimer = 0;
        this.jumpBufferTimer = 0;
        this.apexUsed = false;
        applyScaleVelImpulse(creature, 9.8, true);
        events?.onJump?.({ x: creature.pos.x, y: creature.pos.y }, false, true);
      }
    }

    // Gentle Variable Jump Release (tiny quick taps still reach ~75% height!)
    if (!jumpHeld && !creature.grounded && creature.vel.y < PHYSICS_CONFIG.jumpCutThresholdVy) {
      creature.vel.y *= PHYSICS_CONFIG.jumpCutMultiplier;
    }

    // Orange Spiral-Sun Pinwheel Glide (Auto-engages when holding Jump while falling!)
    const canGlide =
      unlocked.has('orange') &&
      !creature.grounded &&
      !this.wallSticking &&
      jumpHeld &&
      creature.vel.y > 30;
    if (canGlide && !creature.gliding) {
      creature.activeGift = 'glide';
      events?.onGiftActivate?.('glide', { x: creature.pos.x, y: creature.pos.y });
    }
    creature.gliding = canGlide;

    // Horizontal & Vertical Acceleration
    if (this.wallSticking) {
      this.stepWallClimbing(creature, moveX, moveY, safeDt, events);
    } else if (creature.grounded && creature.curled) {
      // Curl-and-Roll Ball Physics (Pikuniku × LocoRoco!)
      const n = creature.climbingNormal ?? { x: 0, y: -1 };
      const ty = n.x;
      // Downhill slope boost!
      const slopeSin = ty; // positive when tangent slopes downward
      const downhillAccel = slopeSin * PHYSICS_CONFIG.rollDownhillBoost;
      const inputAccel = moveX * 680;
      const totalAccel = downhillAccel + inputAccel;

      if (Math.abs(totalAccel) > 10) {
        creature.vel.x = clamp(
          creature.vel.x + totalAccel * safeDt,
          -PHYSICS_CONFIG.rollMaxSpeed,
          PHYSICS_CONFIG.rollMaxSpeed
        );
      } else {
        creature.vel.x = moveTowards(
          creature.vel.x,
          0,
          PHYSICS_CONFIG.rollDecel * safeDt
        );
      }

      // Track full joyful rotations for tiny roll-giggles!
      if (Math.abs(creature.vel.x) > 140) {
        this.rollSpinAccum += (Math.abs(creature.vel.x) / 36) * safeDt;
        if (this.rollSpinAccum >= Math.PI * 2) {
          this.rollSpinAccum -= Math.PI * 2;
          events?.onRollSpin?.({ x: creature.pos.x, y: creature.pos.y });
        }
      }
      creature.vel.y += PHYSICS_CONFIG.descentGravity * 0.4 * safeDt;
    } else if (creature.grounded) {
      // Snappy Ground Running
      const targetVx = moveX * PHYSICS_CONFIG.maxRunSpeed;
      const rate =
        Math.abs(moveX) > 0.05
          ? PHYSICS_CONFIG.groundAccel
          : PHYSICS_CONFIG.groundDecel;
      creature.vel.x = moveTowards(creature.vel.x, targetVx, rate * safeDt);

      // Gentle downward stick along gentle slopes
      creature.vel.y = Math.min(creature.vel.y + 240 * safeDt, 120);
    } else {
      // Airborne (with Yoshi-style Apex Hang Time & Spiral-Sun Glide!)
      let grav =
        creature.vel.y < 0
          ? PHYSICS_CONFIG.ascentGravity
          : PHYSICS_CONFIG.descentGravity;
      let airAccel = PHYSICS_CONFIG.airAccel;

      if (
        !this.apexUsed &&
        !canGlide &&
        Math.abs(creature.vel.y) < PHYSICS_CONFIG.apexVyThreshold
      ) {
        this.apexHangTimer += safeDt;
        if (this.apexHangTimer <= PHYSICS_CONFIG.apexHangDuration) {
          grav *= PHYSICS_CONFIG.apexGravityScale;
          airAccel *= PHYSICS_CONFIG.apexAirAccelMul;
        } else {
          this.apexUsed = true;
        }
      }

      const maxAirSpeed = canGlide
        ? PHYSICS_CONFIG.glideHorizontalSpeed
        : PHYSICS_CONFIG.maxRunSpeed;
      const targetVx = moveX * maxAirSpeed;
      const rate = Math.abs(moveX) > 0.05 ? airAccel : PHYSICS_CONFIG.airDecel;
      creature.vel.x = moveTowards(creature.vel.x, targetVx, rate * safeDt);

      if (canGlide) {
        // Check golden canyon spiral updrafts (painted flower/chime updraft zones in Orange Canyon)
        const inUpdraft = this.isInGlideUpdraft(creature.pos, ctx.doodles);
        if (inUpdraft) {
          creature.vel.y = moveTowards(
            creature.vel.y,
            PHYSICS_CONFIG.glideUpdraftVy,
            980 * safeDt
          );
        } else {
          creature.vel.y = moveTowards(
            creature.vel.y,
            PHYSICS_CONFIG.glideMaxFallSpeed,
            640 * safeDt
          );
        }
      } else {
        creature.vel.y = Math.min(
          creature.vel.y + grav * safeDt,
          PHYSICS_CONFIG.terminalFallSpeed
        );
      }
    }

    // Integrate Position
    creature.pos.x += creature.vel.x * safeDt;
    creature.pos.y += creature.vel.y * safeDt;

    // Resolve Curved Terrain Collisions, 22px Auto-Step, 16px Corner Nudge & 18-Leg Wall Cling
    this.resolveTerrainCollisions(creature, ctx.terrain, moveX, moveY, safeDt, events);

    // Check Interactive Trampoline Doodles!
    this.checkTrampolines(creature, ctx, unlocked, jumpHeld);

    // Track Safe Anchor & Trigger Zero-Death Soft Cloud Bounce at Bottom Margin
    this.updateSafeAnchorAndCloudSafety(creature, ctx, safeDt);

    // Clamp to Biome Bounds
    this.clampToWorldBounds(creature, ctx);

    // Emit Crayon Dust / Rainbow Footprints + Update 18-Leg IK Rig
    this.finalizeFrame(creature, input, safeDt, ctx);
  }

  // ==========================================================================
  // 18-Leg Wall Climbing & Auto-Mantle
  // ==========================================================================

  private stepWallClimbing(
    creature: CreatureState,
    moveX: number,
    moveY: number,
    dt: number,
    events?: WigglebeanControllerEvents
  ): void {
    const pushingAway =
      Math.abs(moveX) > 0.35 && Math.sign(moveX) === Math.sign(this.wallNormal.x);
    if (pushingAway) {
      this.wallSticking = false;
      creature.climbingNormal = null;
      return;
    }

    // Auto-mantle over top crest within 24px!
    if (
      (moveY < -0.25 || Math.sign(moveX) === -Math.sign(this.wallNormal.x)) &&
      creature.pos.y - creature.radius <= this.wallTopY + PHYSICS_CONFIG.autoMantleHeight
    ) {
      this.wallSticking = false;
      creature.vel.y = -210;
      creature.vel.x = -this.wallNormal.x * 165;
      creature.grounded = false;
      applySquashImpulse(creature, 0.16, 2.4);
      return;
    }

    // Tangent pointing UP along the wall
    const climbInput =
      Math.abs(moveY) > 0.15
        ? -moveY
        : Math.sign(moveX) === -Math.sign(this.wallNormal.x)
          ? 0.85
          : 0;

    if (Math.abs(climbInput) > 0.1) {
      this.wallClingIdleTimer = 0;
      creature.vel.y = -climbInput * PHYSICS_CONFIG.climbSpeed;
      creature.vel.x = -this.wallNormal.x * 24; // gentle stick into wall
    } else {
      // Unlimited stamina! Clings happily for 0.6s, then slides cozily at 90 px/s
      this.wallClingIdleTimer += dt;
      creature.vel.x = -this.wallNormal.x * 14;
      if (this.wallClingIdleTimer < PHYSICS_CONFIG.wallClingPauseSec) {
        creature.vel.y = moveTowards(creature.vel.y, 0, 900 * dt);
      } else {
        creature.vel.y = moveTowards(
          creature.vel.y,
          PHYSICS_CONFIG.wallSlideSpeed,
          420 * dt
        );
        this.wallSlideSoundTimer -= dt;
        if (this.wallSlideSoundTimer <= 0) {
          this.wallSlideSoundTimer = 0.22;
          events?.onWallSlide?.(
            { x: creature.pos.x, y: creature.pos.y },
            { x: this.wallNormal.x, y: this.wallNormal.y }
          );
        }
      }
    }
  }

  // ==========================================================================
  // Curved Terrain Collision + 22px Auto-Step + 16px Overhead Corner Nudge
  // ==========================================================================

  private resolveTerrainCollisions(
    creature: CreatureState,
    terrain: readonly TerrainSegment[],
    moveX: number,
    moveY: number,
    dt: number,
    events?: WigglebeanControllerEvents
  ): void {
    const r = creature.radius;
    let foundGround = false;
    let groundNx = 0;
    let groundNy = -1;
    let groundColor = this.lastGroundColor;
    let foundWall = false;
    let wallNx = 0;
    let wallNy = 0;
    let wallTopY = Infinity;
    let bouncyHit = false;

    const preImpactVy = creature.vel.y;

    for (let iter = 0; iter < 3; iter++) {
      let bestHit: ClosestEdgeResult | null = null;
      let deepestPen = 0;

      for (let s = 0; s < terrain.length; s++) {
        const seg = terrain[s];
        const pts = seg.points;
        const count = pts.length;
        if (count < 2) continue;

        const edgeCount = seg.closed ? count : count - 1;
        for (let i = 0; i < edgeCount; i++) {
          const a = pts[i];
          const b = pts[(i + 1) % count];

          // Fast AABB cull
          const minX = (a.x < b.x ? a.x : b.x) - r - 2;
          const maxX = (a.x > b.x ? a.x : b.x) + r + 2;
          if (creature.pos.x < minX || creature.pos.x > maxX) continue;
          const minY = (a.y < b.y ? a.y : b.y) - r - 2;
          const maxY = (a.y > b.y ? a.y : b.y) + r + 2;
          if (creature.pos.y < minY || creature.pos.y > maxY) continue;

          const cp = closestPointOnSegment(creature.pos.x, creature.pos.y, a.x, a.y, b.x, b.y);
          const dx = creature.pos.x - cp.x;
          const dy = creature.pos.y - cp.y;
          const dist = Math.hypot(dx, dy);
          if (dist >= r) continue;

          const { nx, ny } = getEdgeNormal(
            a.x,
            a.y,
            b.x,
            b.y,
            seg.surfaceNormal,
            creature.pos.x,
            creature.pos.y,
            cp.x,
            cp.y
          );

          // One-way ribbon / cloud platforms: jump smoothly up through from below!
          if (seg.ribbon) {
            const velInto = creature.vel.x * nx + creature.vel.y * ny;
            const prevBottom = this.prevPosY + r;
            const edgeYAtX = cp.y;
            if (velInto > 25 || prevBottom > edgeYAtX + 14) {
              continue;
            }
          }

          // Compute signed penetration along outward normal
          const pen = r - dist;
          if (pen > deepestPen) {
            deepestPen = pen;
            bestHit = {
              cx: cp.x,
              cy: cp.y,
              nx,
              ny,
              dist,
              segment: seg,
              edgeTopY: Math.min(a.y, b.y),
            };
          }
        }
      }

      if (!bestHit) break;

      const { nx, ny, cx, cy, segment } = bestHit;
      const slopeCos = -ny; // 1 = flat floor, 0 = vertical wall, -1 = ceiling

      // 16px Overhead Corner Nudge: brush smoothly around ceiling corners when jumping up!
      if (slopeCos < -0.55 && creature.vel.y < 0) {
        const edgeOffsetX = creature.pos.x - cx;
        if (Math.abs(edgeOffsetX) > r - PHYSICS_CONFIG.overheadCornerNudge) {
          creature.pos.x += Math.sign(edgeOffsetX || creature.facing) * 6;
          continue;
        }
      }

      // 22px Automatic 18-Leg Step-Up over small bumps/lips while walking!
      if (
        slopeCos >= -0.25 &&
        slopeCos < 0.42 &&
        this.wasGrounded &&
        Math.abs(moveX) > 0.1
      ) {
        const stepHeight = creature.pos.y + r - bestHit.edgeTopY;
        if (stepHeight > 0 && stepHeight <= PHYSICS_CONFIG.autoStepHeight) {
          creature.pos.y -= stepHeight + 1.5;
          foundGround = true;
          groundNx = 0;
          groundNy = -1;
          groundColor = segment.color;
          continue;
        }
      }

      // Push creature cleanly out of surface
      const pushDirX = bestHit.dist > 0.001 ? (creature.pos.x - cx) / bestHit.dist : nx;
      const pushDirY = bestHit.dist > 0.001 ? (creature.pos.y - cy) / bestHit.dist : ny;
      const dotPush = pushDirX * nx + pushDirY * ny;
      const outX = dotPush >= 0 ? pushDirX : nx;
      const outY = dotPush >= 0 ? pushDirY : ny;

      creature.pos.x += outX * deepestPen;
      creature.pos.y += outY * deepestPen;

      // Remove inward velocity component
      const vn = creature.vel.x * nx + creature.vel.y * ny;
      if (vn < 0) {
        creature.vel.x -= vn * nx;
        creature.vel.y -= vn * ny;
      }

      if (slopeCos >= 0.42) {
        // Walkable hill / ground (0° – 65° slope!)
        foundGround = true;
        groundNx = nx;
        groundNy = ny;
        groundColor = segment.color;
        if (segment.bouncy) bouncyHit = true;
      } else if (slopeCos > -0.28 && segment.climbable) {
        // Steep climbable crayon wall (65° – 105°)!
        const wantsClimb =
          (Math.abs(moveX) > 0.12 && Math.sign(moveX) === -Math.sign(nx)) ||
          moveY < -0.2 ||
          this.wallSticking;
        if (wantsClimb) {
          foundWall = true;
          wallNx = nx;
          wallNy = ny;
          wallTopY = Math.min(wallTopY, bestHit.edgeTopY);
          groundColor = segment.color;
        }
      }
    }

    // Magnetic Ground Snap (14 px) so running over convex crayon hill crests stays silky!
    if (!foundGround && this.wasGrounded && creature.vel.y >= -10 && !this.wallSticking) {
      const snapHit = this.probeGroundSnap(creature, terrain);
      if (snapHit) {
        creature.pos.y = snapHit.cy - r;
        foundGround = true;
        groundNx = snapHit.nx;
        groundNy = snapHit.ny;
        groundColor = snapHit.segment.color;
        if (creature.vel.y > 0) creature.vel.y = 0;
      }
    }

    // Landing Event & Elastic Velocity-Driven Squash Feedback (SPEC-3)
    if (foundGround && !this.wasGrounded && preImpactVy > 85) {
      const s = clamp(Math.abs(preImpactVy) / 880, 0.14, 0.34);
      applyScaleVelImpulse(creature, -s * 26.0, false);
      events?.onLand?.(
        { x: creature.pos.x, y: creature.pos.y + r },
        preImpactVy,
        groundColor
      );
    }

    // Bouncy Terrain Segment Surface
    if (bouncyHit && preImpactVy > 60) {
      creature.vel.y = PHYSICS_CONFIG.standardTrampolineVy;
      creature.grounded = false;
      applyScaleVelImpulse(creature, 11.2, true);
      events?.onJump?.({ x: creature.pos.x, y: creature.pos.y }, true, false);
      return;
    }

    creature.grounded = foundGround || foundWall;
    this.wallSticking = !foundGround && foundWall;
    if (foundWall) {
      this.wallNormal.x = wallNx;
      this.wallNormal.y = wallNy;
      this.wallTopY = wallTopY;
    }

    // Smoothly slerp climbingNormal toward active surface normal
    if (foundGround || foundWall) {
      this.lastGroundColor = groundColor;
      const targetNx = foundGround ? groundNx : wallNx;
      const targetNy = foundGround ? groundNy : wallNy;
      if (!creature.climbingNormal) {
        creature.climbingNormal = { x: targetNx, y: targetNy };
      } else {
        const blend = Math.min(1, dt * 14);
        const nx = creature.climbingNormal.x + (targetNx - creature.climbingNormal.x) * blend;
        const ny = creature.climbingNormal.y + (targetNy - creature.climbingNormal.y) * blend;
        const len = Math.hypot(nx, ny) || 1;
        creature.climbingNormal.x = nx / len;
        creature.climbingNormal.y = ny / len;
      }
    } else {
      creature.climbingNormal = null;
    }
  }

  private probeGroundSnap(
    creature: CreatureState,
    terrain: readonly TerrainSegment[]
  ): ClosestEdgeResult | null {
    const r = creature.radius;
    const probeY = creature.pos.y + PHYSICS_CONFIG.groundSnapDist;
    let best: ClosestEdgeResult | null = null;
    let bestDist = PHYSICS_CONFIG.groundSnapDist + r;

    for (let s = 0; s < terrain.length; s++) {
      const seg = terrain[s];
      const pts = seg.points;
      const count = pts.length;
      if (count < 2) continue;
      const edgeCount = seg.closed ? count : count - 1;
      for (let i = 0; i < edgeCount; i++) {
        const a = pts[i];
        const b = pts[(i + 1) % count];
        const minX = (a.x < b.x ? a.x : b.x) - 6;
        const maxX = (a.x > b.x ? a.x : b.x) + 6;
        if (creature.pos.x < minX || creature.pos.x > maxX) continue;

        const cp = closestPointOnSegment(creature.pos.x, probeY, a.x, a.y, b.x, b.y);
        const dy = cp.y - (creature.pos.y + r);
        if (dy < -4 || dy > PHYSICS_CONFIG.groundSnapDist) continue;
        const dx = Math.abs(cp.x - creature.pos.x);
        if (dx > r * 0.75) continue;

        const { nx, ny } = getEdgeNormal(
          a.x,
          a.y,
          b.x,
          b.y,
          seg.surfaceNormal,
          creature.pos.x,
          creature.pos.y,
          cp.x,
          cp.y
        );
        if (-ny < 0.45) continue;

        const totalD = Math.hypot(cp.x - creature.pos.x, cp.y - creature.pos.y);
        if (totalD < bestDist) {
          bestDist = totalD;
          best = {
            cx: cp.x,
            cy: cp.y,
            nx,
            ny,
            dist: totalD,
            segment: seg,
            edgeTopY: Math.min(a.y, b.y),
          };
        }
      }
    }
    return best;
  }

  // ==========================================================================
  // Paint / Sparkle Pulse & 1-Button Contextual Rainbow Color Gifts
  // ==========================================================================

  private triggerPaintPulse(
    creature: CreatureState,
    ctx: WigglebeanStepContext,
    unlocked: Set<RainbowColor>
  ): void {
    this.paintCooldown = PHYSICS_CONFIG.paintCooldownSec;
    creature.paintPulse = 1.0;
    creature.bellyGlow = 1.0;
    setSquashSnapshot(creature, 1.24, 1.24);

    const pulseColor = this.resolveActivePaintColor(ctx, unlocked);
    this.boostRainbowTrail(pulseColor, 2.5);

    const affected: InteractiveDoodle[] = [];
    const rSq = PHYSICS_CONFIG.paintRadius * PHYSICS_CONFIG.paintRadius;
    for (let i = 0; i < ctx.doodles.length; i++) {
      const d = ctx.doodles[i];
      if (d.hiddenUntilGlow && !unlocked.has('yellow')) continue;
      const dx = d.position.x - creature.pos.x;
      const dy = d.position.y - creature.pos.y;
      if (dx * dx + dy * dy <= (PHYSICS_CONFIG.paintRadius + d.radius) ** 2 || dx * dx + dy * dy <= rSq) {
        affected.push(d);
      }
    }

    ctx.events?.onPaintPulse?.(
      { x: creature.pos.x, y: creature.pos.y },
      PHYSICS_CONFIG.paintRadius,
      pulseColor,
      affected
    );

    // Smart Contextual Magic: also fire the matching nearby Rainbow Gift!
    this.triggerContextualGift(creature, ctx, unlocked, false);
  }

  private triggerContextualGift(
    creature: CreatureState,
    ctx: WigglebeanStepContext,
    unlocked: Set<RainbowColor>,
    explicitGiftPress: boolean
  ): void {
    // 1. Violet Zigzag Ribbon-Zip (within 155px of a zigzag-rail)
    if (unlocked.has('violet')) {
      const rail = this.findNearbyDoodle(
        creature.pos,
        ctx.doodles,
        'zigzag-rail',
        PHYSICS_CONFIG.zigzagAttachRange,
        false
      );
      if (rail && rail.pathPoints && rail.pathPoints.length >= 2) {
        this.attachToZigzagRail(creature, rail, ctx);
        return;
      }
    }

    // 2. Green Belly-Sprout Vine Bridge (within 175px of a vine-anchor)
    if (unlocked.has('green')) {
      const anchor = this.findNearbyDoodle(
        creature.pos,
        ctx.doodles,
        'vine-anchor',
        PHYSICS_CONFIG.sproutAnchorRange,
        false
      );
      if (anchor) {
        creature.activeGift = 'sprout';
        triggerSproutPop(creature, 1.0);
        setSquashSnapshot(creature, 0.88, 1.2);
        this.boostRainbowTrail(CrayonPalette.rainbow.green, 2.5);
        ctx.events?.onSproutBridge?.(anchor);
        ctx.events?.onGiftActivate?.(
          'sprout',
          { x: creature.pos.x, y: creature.pos.y },
          anchor
        );
        return;
      }
    }

    // 3. Blue Bubble Float (near a bubble-geyser)
    if (unlocked.has('blue')) {
      const geyser = this.findNearbyDoodle(
        creature.pos,
        ctx.doodles,
        'bubble-geyser',
        PHYSICS_CONFIG.bubbleGeyserRange,
        false
      );
      if (geyser) {
        this.startBubbleFloat(creature, ctx, geyser);
        return;
      }
    }

    // 4. Yellow Tickle-Glow (near secret-ink or sleepy chime)
    if (unlocked.has('yellow')) {
      const secret =
        this.findNearbyDoodle(creature.pos, ctx.doodles, 'secret-ink', 220, false) ??
        this.findNearbyDoodle(creature.pos, ctx.doodles, 'chime', 220, false);
      if (secret) {
        this.activateTickleGlow(creature, ctx, true, secret);
        return;
      }
    }

    // 5. Red Ember Bounce (near trampoline OR explicit gift press on ground!)
    if (unlocked.has('red')) {
      const tramp = this.findNearbyDoodle(creature.pos, ctx.doodles, 'trampoline', 110, false);
      if (tramp || (explicitGiftPress && creature.grounded)) {
        this.emberChargeTimer = PHYSICS_CONFIG.emberSquishDuration;
        creature.activeGift = 'bounce';
        this.boostRainbowTrail(CrayonPalette.rainbow.red, 2.5);
        return;
      }
    }

    // 6. Airborne Explicit Gift Press -> Blue Pocket Bubble Float!
    if (explicitGiftPress && !creature.grounded && unlocked.has('blue')) {
      this.startBubbleFloat(creature, ctx);
      return;
    }

    // 7. Fallback explicit gift press -> User-selected tray favorite OR Yellow Glow if unlocked
    if (explicitGiftPress && ctx.preferredColor && unlocked.has(ctx.preferredColor)) {
      const gift = GIFT_FOR_COLOR[ctx.preferredColor];
      if (gift === 'glow') {
        this.activateTickleGlow(creature, ctx, true);
      } else if (gift === 'bubble') {
        this.startBubbleFloat(creature, ctx);
      } else if (gift === 'bounce' && creature.grounded) {
        this.emberChargeTimer = PHYSICS_CONFIG.emberSquishDuration;
      } else if (gift === 'sprout') {
        creature.activeGift = 'sprout';
        triggerSproutPop(creature, 0.9);
        ctx.events?.onGiftActivate?.('sprout', { x: creature.pos.x, y: creature.pos.y });
      }
    } else if (unlocked.has('yellow')) {
      this.activateTickleGlow(creature, ctx, false);
    }
  }

  private activateTickleGlow(
    creature: CreatureState,
    ctx: WigglebeanStepContext,
    emitGiftEvent: boolean,
    target?: InteractiveDoodle
  ): void {
    this.glowActiveTimer = PHYSICS_CONFIG.glowDurationSec;
    creature.activeGift = 'glow';
    creature.bellyGlow = 1.0;
    this.boostRainbowTrail(CrayonPalette.rainbow.yellow, 2.8);
    this.checkSecretInkReveal(creature, ctx, PHYSICS_CONFIG.glowPulseRadius);
    if (emitGiftEvent) {
      ctx.events?.onGiftActivate?.('glow', { x: creature.pos.x, y: creature.pos.y }, target);
    }
  }

  private checkSecretInkReveal(
    creature: CreatureState,
    ctx: WigglebeanStepContext,
    radius: number
  ): void {
    const revealed: InteractiveDoodle[] = [];
    for (let i = 0; i < ctx.doodles.length; i++) {
      const d = ctx.doodles[i];
      if (d.type !== 'secret-ink' && !d.hiddenUntilGlow) continue;
      if (d.activated && d.painted) continue;
      const dist = Math.hypot(
        d.position.x - creature.pos.x,
        d.position.y - creature.pos.y
      );
      if (dist <= radius + d.radius) {
        revealed.push(d);
      }
    }
    if (revealed.length > 0) {
      ctx.events?.onGlowReveal?.({ x: creature.pos.x, y: creature.pos.y }, radius, revealed);
    }
  }

  private startBubbleFloat(
    creature: CreatureState,
    ctx: WigglebeanStepContext,
    sourceGeyser?: InteractiveDoodle
  ): void {
    this.bubbleTimer = PHYSICS_CONFIG.bubbleDurationSec;
    this.bubblePhase = 0;
    creature.bubbleFloating = true;
    creature.grounded = false;
    creature.curled = false;
    creature.gliding = false;
    creature.activeGift = 'bubble';
    this.wallSticking = false;
    creature.vel.y = Math.min(creature.vel.y, -110);
    setSquashSnapshot(creature, 1.14, 0.9);
    this.boostRainbowTrail(CrayonPalette.rainbow.blue, 2.5);
    ctx.events?.onGiftActivate?.(
      'bubble',
      { x: creature.pos.x, y: creature.pos.y },
      sourceGeyser
    );
  }

  private stepBubbleFloat(
    creature: CreatureState,
    moveX: number,
    jumpPressed: boolean,
    inGeyser: boolean,
    dt: number,
    ctx: WigglebeanStepContext
  ): void {
    this.bubblePhase += dt * PHYSICS_CONFIG.bubbleBobFreq * Math.PI * 2;
    if (!inGeyser) {
      this.bubbleTimer = Math.max(0, this.bubbleTimer - dt);
    } else {
      this.bubbleTimer = Math.max(this.bubbleTimer, 1.2);
    }

    if (jumpPressed) {
      // Pop bubble playfully with a crisp mid-air hop!
      this.bubbleTimer = 0;
      creature.bubbleFloating = false;
      creature.vel.y = PHYSICS_CONFIG.bubblePopJumpVy;
      setSquashSnapshot(creature, 0.78, 1.3);
      ctx.events?.onJump?.({ x: creature.pos.x, y: creature.pos.y }, false, false);
      return;
    }

    const targetVx = moveX * PHYSICS_CONFIG.bubbleHorizontalSpeed;
    creature.vel.x = moveTowards(creature.vel.x, targetVx, 900 * dt);
    const bob = Math.sin(this.bubblePhase) * PHYSICS_CONFIG.bubbleBobAmp;
    creature.vel.y = moveTowards(
      creature.vel.y,
      PHYSICS_CONFIG.bubbleClimbVy + bob,
      620 * dt
    );

    creature.pos.x += creature.vel.x * dt;
    creature.pos.y += creature.vel.y * dt;

    if (this.bubbleTimer <= 0) {
      creature.bubbleFloating = false;
    }
  }

  private attachToZigzagRail(
    creature: CreatureState,
    rail: InteractiveDoodle,
    ctx: WigglebeanStepContext
  ): void {
    const pts = rail.pathPoints;
    if (!pts || pts.length < 2) return;

    const cumLengths: number[] = [0];
    let total = 0;
    for (let i = 1; i < pts.length; i++) {
      total += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
      cumLengths.push(total);
    }
    if (total < 1) return;

    // Find closest point along the polyline
    let bestDistSq = Infinity;
    let bestAlong = 0;
    let bestSegIdx = 0;
    for (let i = 0; i < pts.length - 1; i++) {
      const cp = closestPointOnSegment(
        creature.pos.x,
        creature.pos.y,
        pts[i].x,
        pts[i].y,
        pts[i + 1].x,
        pts[i + 1].y
      );
      const dSq = (creature.pos.x - cp.x) ** 2 + (creature.pos.y - cp.y) ** 2;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        bestSegIdx = i;
        bestAlong = cumLengths[i] + cp.t * (cumLengths[i + 1] - cumLengths[i]);
      }
    }

    const segDx = pts[bestSegIdx + 1].x - pts[bestSegIdx].x;
    const dir: 1 | -1 =
      Math.abs(creature.vel.x) > 20
        ? Math.sign(creature.vel.x * (segDx || 1)) >= 0
          ? 1
          : -1
        : creature.facing * (segDx >= 0 ? 1 : -1) >= 0
          ? 1
          : -1;

    this.activeRail = {
      doodle: rail,
      points: pts,
      cumLengths,
      totalLength: total,
      distanceAlong: bestAlong,
      direction: dir,
    };

    creature.activeRailId = rail.id;
    creature.activeGift = 'zigzag';
    creature.zipTimer = 0.25;
    creature.grounded = false;
    creature.curled = false;
    creature.gliding = false;
    creature.bubbleFloating = false;
    this.wallSticking = false;
    setSquashSnapshot(creature, 1.3, 0.78);
    this.boostRainbowTrail(CrayonPalette.zigzagPink, 2.8);
    ctx.events?.onGiftActivate?.('zigzag', { x: creature.pos.x, y: creature.pos.y }, rail);
  }

  private stepZigzagRail(
    creature: CreatureState,
    moveX: number,
    jumpPressed: boolean,
    dt: number,
    ctx: WigglebeanStepContext
  ): void {
    const rail = this.activeRail;
    if (!rail) return;

    // Sample current tangent to allow intuitive steering reversal & boost
    const sampleA = this.samplePolyline(rail.points, rail.cumLengths, rail.distanceAlong);
    const sampleB = this.samplePolyline(
      rail.points,
      rail.cumLengths,
      clamp(rail.distanceAlong + rail.direction * 8, 0, rail.totalLength)
    );
    let tx = sampleB.x - sampleA.x;
    let ty = sampleB.y - sampleA.y;
    const tLen = Math.hypot(tx, ty) || 1;
    tx /= tLen;
    ty /= tLen;

    let zipSpeed: number = PHYSICS_CONFIG.zigzagSpeed;
    if (Math.abs(moveX) > 0.35) {
      const aligned = moveX * tx;
      if (aligned < -0.35) {
        rail.direction = rail.direction === 1 ? -1 : 1;
        tx = -tx;
        ty = -ty;
      } else if (aligned > 0.35) {
        zipSpeed = PHYSICS_CONFIG.zigzagBoostSpeed;
      }
    }

    rail.distanceAlong += rail.direction * zipSpeed * dt;
    creature.zipTimer = 0.22;

    const hitEnd =
      rail.distanceAlong <= 0 || rail.distanceAlong >= rail.totalLength;
    const clampedAlong = clamp(rail.distanceAlong, 0, rail.totalLength);
    const pos = this.samplePolyline(rail.points, rail.cumLengths, clampedAlong);

    creature.pos.x = pos.x;
    creature.pos.y = pos.y;
    creature.vel.x = tx * zipSpeed;
    creature.vel.y = ty * zipSpeed;
    if (Math.abs(tx) > 0.15) {
      creature.facing = tx >= 0 ? 1 : -1;
    }

    if (jumpPressed || hitEnd) {
      // Graceful joyful launch off the ribbon!
      creature.vel.x = clamp(tx * zipSpeed * 0.72, -390, 390);
      creature.vel.y = Math.min(ty * zipSpeed * 0.65, PHYSICS_CONFIG.zigzagLaunchVy);
      this.activeRail = null;
      creature.activeRailId = null;
      creature.zipTimer = 0;
      this.railDetachCooldown = 0.28;
      this.apexUsed = false;
      setSquashSnapshot(creature, 0.74, 1.36);
      ctx.events?.onJump?.({ x: creature.pos.x, y: creature.pos.y }, true, false);
    }
  }

  private samplePolyline(
    pts: readonly Vec2[],
    cumLengths: readonly number[],
    dist: number
  ): Vec2 {
    if (dist <= 0) return { x: pts[0].x, y: pts[0].y };
    const lastIdx = pts.length - 1;
    if (dist >= cumLengths[lastIdx]) return { x: pts[lastIdx].x, y: pts[lastIdx].y };
    for (let i = 0; i < lastIdx; i++) {
      if (dist >= cumLengths[i] && dist <= cumLengths[i + 1]) {
        const segLen = cumLengths[i + 1] - cumLengths[i] || 1;
        const t = (dist - cumLengths[i]) / segLen;
        return {
          x: pts[i].x + (pts[i + 1].x - pts[i].x) * t,
          y: pts[i].y + (pts[i + 1].y - pts[i].y) * t,
        };
      }
    }
    return { x: pts[lastIdx].x, y: pts[lastIdx].y };
  }

  // ==========================================================================
  // Trampolines, Updrafts & Bubble Geysers
  // ==========================================================================

  private checkTrampolines(
    creature: CreatureState,
    ctx: WigglebeanStepContext,
    unlocked: Set<RainbowColor>,
    jumpHeld: boolean
  ): void {
    if (this.trampolineCooldown > 0 || creature.vel.y < -60) return;

    for (let i = 0; i < ctx.doodles.length; i++) {
      const d = ctx.doodles[i];
      if (d.type !== 'trampoline') continue;
      const dx = creature.pos.x - d.position.x;
      const dy = creature.pos.y + creature.radius * 0.55 - d.position.y;
      const hitR = d.radius + creature.radius * 0.55;
      if (dx * dx + dy * dy <= hitR * hitR) {
        const powerMul = d.bouncePower ?? 1.0;
        const baseVy =
          unlocked.has('red') || jumpHeld
            ? PHYSICS_CONFIG.emberTrampolineVy
            : PHYSICS_CONFIG.standardTrampolineVy;
        creature.vel.y = baseVy * powerMul;
        creature.grounded = false;
        creature.curled = false;
        this.coyoteTimer = 0;
        this.apexUsed = false;
        this.trampolineCooldown = 0.16;
        this.bounceChainCount = Math.min(this.bounceChainCount + 1, 6);
        this.bounceChainResetTimer = 3.2;

        applyScaleVelImpulse(creature, 12.0, true);
        this.boostRainbowTrail(CrayonPalette.rainbow.red, 2.2);
        ctx.events?.onDoodleBounce?.(d, this.bounceChainCount);
        ctx.events?.onJump?.({ x: creature.pos.x, y: creature.pos.y }, true, false);
        break;
      }
    }
  }

  private isInGlideUpdraft(
    pos: Vec2,
    doodles: readonly InteractiveDoodle[]
  ): boolean {
    for (let i = 0; i < doodles.length; i++) {
      const d = doodles[i];
      if (
        (d.type === 'flower' || d.type === 'chime') &&
        d.color === 'orange' &&
        (d.painted || d.activated)
      ) {
        const dx = Math.abs(pos.x - d.position.x);
        const dy = d.position.y - pos.y;
        if (dx <= Math.max(d.radius * 2.1, 88) && dy >= -20 && dy <= 420) {
          return true;
        }
      }
    }
    return false;
  }

  private isInsideBubbleGeyser(
    pos: Vec2,
    doodles: readonly InteractiveDoodle[]
  ): InteractiveDoodle | null {
    for (let i = 0; i < doodles.length; i++) {
      const d = doodles[i];
      if (d.type !== 'bubble-geyser') continue;
      const dx = Math.abs(pos.x - d.position.x);
      const dy = d.position.y - pos.y;
      if (dx <= Math.max(d.radius * 1.4, 62) && dy >= -35 && dy <= 380) {
        return d;
      }
    }
    return null;
  }

  private findNearbyDoodle(
    pos: Vec2,
    doodles: readonly InteractiveDoodle[],
    type: InteractiveDoodle['type'],
    range: number,
    requirePainted: boolean
  ): InteractiveDoodle | null {
    let best: InteractiveDoodle | null = null;
    let bestDist = range;
    for (let i = 0; i < doodles.length; i++) {
      const d = doodles[i];
      if (d.type !== type) continue;
      if (requirePainted && !d.painted && !d.activated) continue;
      let dist = Math.hypot(d.position.x - pos.x, d.position.y - pos.y) - d.radius;
      if (d.pathPoints && d.pathPoints.length >= 2) {
        for (let k = 0; k < d.pathPoints.length - 1; k++) {
          const cp = closestPointOnSegment(
            pos.x,
            pos.y,
            d.pathPoints[k].x,
            d.pathPoints[k].y,
            d.pathPoints[k + 1].x,
            d.pathPoints[k + 1].y
          );
          const segD = Math.hypot(cp.x - pos.x, cp.y - pos.y);
          if (segD < dist) dist = segD;
        }
      }
      if (dist <= bestDist) {
        bestDist = dist;
        best = d;
      }
    }
    return best;
  }

  // ==========================================================================
  // Zero-Death Soft Cloud Safety Net & World Bounds
  // ==========================================================================

  private updateSafeAnchorAndCloudSafety(
    creature: CreatureState,
    ctx: WigglebeanStepContext,
    dt: number
  ): void {
    const safeMarginY = ctx.worldBounds.maxY - PHYSICS_CONFIG.cloudSafetyMargin;

    if (
      creature.grounded &&
      !this.wallSticking &&
      creature.pos.y < safeMarginY - 40
    ) {
      this.safeGroundTimer += dt;
      if (this.safeGroundTimer >= 0.25) {
        this.lastSafePos.x = creature.pos.x;
        this.lastSafePos.y = creature.pos.y;
      }
    } else {
      this.safeGroundTimer = 0;
    }

    if (creature.pos.y >= safeMarginY) {
      const distToSafe = Math.hypot(
        this.lastSafePos.x - creature.pos.x,
        this.lastSafePos.y - creature.pos.y
      );

      if (distToSafe < 260 && this.lastSafePos.y < safeMarginY - 30) {
        // Cheerful marshmallow cloud bounce right back into play!
        creature.pos.y = safeMarginY - 2;
        creature.vel.y = -520;
        creature.vel.x = clamp((this.lastSafePos.x - creature.pos.x) * 1.4, -220, 220);
        creature.grounded = false;
        setSquashSnapshot(creature, 0.72, 1.38);
        ctx.events?.onJump?.({ x: creature.pos.x, y: creature.pos.y }, true, false);
      } else {
        // Gentle cubic Bezier rainbow-cloud float back to lastSafePos (700 ms, zero stress!)
        const from = { x: creature.pos.x, y: safeMarginY - 4 };
        const to = { x: this.lastSafePos.x, y: this.lastSafePos.y - 14 };
        const midY = Math.min(from.y, to.y) - 180;
        this.cloudRescue = {
          active: true,
          elapsed: 0,
          from,
          ctrl1: { x: from.x + (to.x - from.x) * 0.25, y: midY },
          ctrl2: { x: from.x + (to.x - from.x) * 0.75, y: midY },
          to,
        };
        creature.vel.x = 0;
        creature.vel.y = 0;
        creature.curled = false;
        creature.gliding = false;
        creature.bubbleFloating = false;
        ctx.events?.onCloudRescue?.(from, to);
      }
    }
  }

  private stepCloudRescue(
    creature: CreatureState,
    dt: number,
    ctx: WigglebeanStepContext
  ): void {
    this.cloudRescue.elapsed += dt;
    const rawT = clamp(
      this.cloudRescue.elapsed / PHYSICS_CONFIG.cloudRescueDurationSec,
      0,
      1
    );
    const t = rawT * rawT * (3 - 2 * rawT); // smooth ease in-out
    const inv = 1 - t;

    const { from, ctrl1, ctrl2, to } = this.cloudRescue;
    creature.pos.x =
      inv * inv * inv * from.x +
      3 * inv * inv * t * ctrl1.x +
      3 * inv * t * t * ctrl2.x +
      t * t * t * to.x;
    creature.pos.y =
      inv * inv * inv * from.y +
      3 * inv * inv * t * ctrl1.y +
      3 * inv * t * t * ctrl2.y +
      t * t * t * to.y;

    creature.mood = 'giggle';
    creature.giggleTimer = Math.max(creature.giggleTimer, 0.35);

    if (rawT >= 1) {
      this.cloudRescue.active = false;
      creature.vel.x = 0;
      creature.vel.y = -40;
      setSquashSnapshot(creature, 1.24, 0.82);
    }

    updateWigglebeanRig(creature, dt, {
      terrain: ctx.terrain,
      doodles: ctx.doodles,
      npcs: ctx.npcs,
      onFootstep: ctx.events?.onFootstep,
    });
  }

  private clampToWorldBounds(creature: CreatureState, ctx: WigglebeanStepContext): void {
    const r = creature.radius;
    const b = ctx.worldBounds;
    if (creature.pos.x < b.minX + r) {
      creature.pos.x = b.minX + r;
      if (creature.vel.x < 0) creature.vel.x = 0;
    } else if (creature.pos.x > b.maxX - r) {
      creature.pos.x = b.maxX - r;
      if (creature.vel.x > 0) creature.vel.x = 0;
    }
    if (creature.pos.y < b.minY + r) {
      creature.pos.y = b.minY + r;
      if (creature.vel.y < 0) creature.vel.y = 0;
    }
  }

  // ==========================================================================
  // Trail Emission & Rig Finalization
  // ==========================================================================

  private resolveActivePaintColor(
    ctx: WigglebeanStepContext,
    unlocked: Set<RainbowColor>
  ): string {
    if (ctx.preferredColor && unlocked.has(ctx.preferredColor)) {
      return CrayonPalette.rainbow[ctx.preferredColor];
    }
    if (ctx.unlockedColors.length > 0) {
      const latest = ctx.unlockedColors[ctx.unlockedColors.length - 1];
      return CrayonPalette.rainbow[latest];
    }
    return CrayonPalette.creaturePink;
  }

  private finalizeFrame(
    creature: CreatureState,
    input: InputState,
    dt: number,
    ctx: WigglebeanStepContext
  ): void {
    const pinnedMood: CreatureMood | null =
      this.hugTimer > 0 ? 'hug' : this.aweTimer > 0 ? 'awe' : null;
    creature.mood = resolveDynamicMood(creature, pinnedMood);

    // Emit colorful crayon dust / ribbon trail behind swift motion or active gifts
    const speed = Math.hypot(creature.vel.x, creature.vel.y);
    const shouldTrail =
      speed > 130 ||
      this.rainbowTrailTimer > 0 ||
      Boolean(creature.gliding) ||
      Boolean(creature.activeRailId) ||
      Boolean(creature.bubbleFloating);

    if (shouldTrail) {
      this.trailSpawnAccum += dt;
      const interval = creature.activeRailId ? 0.025 : 0.055;
      if (this.trailSpawnAccum >= interval) {
        this.trailSpawnAccum = 0;
        const activeColor = creature.activeRailId
          ? CrayonPalette.zigzagPink
          : creature.gliding
            ? CrayonPalette.rainbow.orange
            : creature.bubbleFloating
              ? CrayonPalette.rainbow.blue
              : this.rainbowTrailTimer > 0
                ? this.rainbowTrailColor
                : creature.activeGift
                  ? CrayonPalette.rainbow[COLOR_FOR_GIFT[creature.activeGift]]
                  : CrayonPalette.creaturePinkSoft;

        const tp: TrailPoint = {
          x: creature.pos.x - creature.vel.x * 0.025,
          y: creature.pos.y + (creature.grounded ? creature.radius * 0.65 : 0),
          color: activeColor,
          age: 0,
          maxAge: creature.activeRailId ? 0.65 : 0.9,
          size: creature.activeRailId ? 9 : 6.5,
        };
        creature.trailPoints.push(tp);
        if (creature.trailPoints.length > 36) {
          creature.trailPoints.shift();
        }
      }
    }

    // Update 18-leg procedural IK rig!
    const rig = updateWigglebeanRig(creature, dt, {
      terrain: ctx.terrain,
      doodles: ctx.doodles,
      npcs: ctx.npcs,
      pointerWorldPos: input.pointerWorldPos,
      hugTargetRadius: this.hugTargetRadius,
      onFootstep: ctx.events?.onFootstep,
    });

    // Clear idle activeGift badge gently once landed & calm
    if (
      creature.grounded &&
      !creature.gliding &&
      !creature.bubbleFloating &&
      !creature.activeRailId &&
      this.emberChargeTimer <= 0 &&
      this.glowActiveTimer <= 0 &&
      rig.sproutShimmer < 0.2
    ) {
      creature.activeGift = null;
    }
  }
}
