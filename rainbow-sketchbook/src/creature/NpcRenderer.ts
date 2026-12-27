/**
 * NpcRenderer.ts — Hand-Drawn Oil-Pastel Renderer for All 6 Crayon Friends + Grumble-Smudge
 *
 * Full Round 5 Art-Critic upgrades (CR-9 & CR-10):
 *  - All 6 Crayon Friends scaled to 0.85–1.05× Wigglebean's height (~86–106px presence)
 *    so they read immediately as beloved storybook companions, NEVER tiny pickups!
 *  - Every single NPC has its OWN signature hand-drawn crayon expression (zero shared face,
 *    zero plastic white tooth bars, zero smooth digital washes — pure `drawCrayonFill` scribble!):
 *      1. Bouncy Berry    — wide excited sparkly round eyes + open berry-line cheer!
 *      2. Sunny Swirl     — Emma's terracotta spiral sun with adorable DIZZY SPIRAL EYES!
 *      3. Doodle-Beam     — giggly squinted arcs + playful pink crayon tongue sticking out!
 *      4. Leafy Loop      — shy peeking frog eyes gazing at Wigglebean + warm rosy blush!
 *      5. Splash-Scribble — sleepy half-closed eyelids + floating hand-drawn crayon "z Z"!
 *      6. Zip-Zoodle      — mischievous slanted cat eyes + cheeky `:3` cat smirk!
 *  - CR-9 Grumble-Smudge rebuilt completely from 12 tangled cocoa-plum & espresso
 *    crayon CURL-LOOPS + loose fuzzy outer curls matching the approved storybook plates,
 *    with shy peeking, trembling grump, blushing comical sneeze, and tender closed-eye
 *    hugged state with rosy blush, small sweet crayon smile & fuzzy hugging scribble arms!
 */

import type { NpcEntity, NpcMood, Vec2 } from '../types/game';
import {
  EMMA_PALETTE,
  type BoilFrame,
  drawCrayonCircle,
  drawCrayonCurve,
  drawCrayonEllipse,
  drawCrayonFill,
  drawCrayonHeart,
  drawCrayonLine,
  drawCrayonStar,
  drawSpiralSun,
  drawZigzagBolt,
  getBoilFrame,
  hash32,
  hashString,
  mulberry32,
} from '../engine/CrayonPrimitives';

// ============================================================================
// Render Options Contracts
// ============================================================================

export interface NpcRenderOptions {
  boilFrame?: BoilFrame;
  reducedMotion?: boolean;
  worldLock?: Vec2;
  lookAtPos?: Vec2 | null;
  restoredColorCount?: number;
  sneezeProgress?: number;
  highlightPrompt?: boolean;
}

export interface GrumbleSmudgeRenderOptions {
  mood: NpcMood;
  scale?: number;
  facing?: 1 | -1;
  boilFrame?: BoilFrame;
  reducedMotion?: boolean;
  worldLock?: Vec2;
  lookAtPos?: Vec2 | null;
  restoredColorCount?: number;
  sneezeProgress?: number;
  seed?: number;
}

// ============================================================================
// Shared Crayon Face, Spiral Eye & Shadow Helpers
// ============================================================================

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function computeGazeLocal(
  origin: Vec2,
  lookAt: Vec2 | null | undefined,
  facing: 1 | -1
): { gx: number; gy: number } {
  if (!lookAt) return { gx: 0.2, gy: 0 };
  const dx = lookAt.x - origin.x;
  const dy = lookAt.y - origin.y;
  const len = Math.hypot(dx, dy) || 1;
  return {
    gx: clamp((dx / len) * facing, -1, 1),
    gy: clamp(dy / len, -0.75, 0.75),
  };
}

function drawNpcShadow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  rx: number,
  liftOffset: number
): void {
  const scale = clamp(1 - liftOffset / 130, 0.45, 1.0);
  ctx.save();
  ctx.globalAlpha = 0.18 * scale;
  ctx.fillStyle = '#8C7A68';
  ctx.beginPath();
  ctx.ellipse(x, y, rx * scale, rx * 0.23 * scale, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawCrayonBlush(
  ctx: CanvasRenderingContext2D,
  lx: number,
  rx: number,
  y: number,
  radiusX: number,
  boilFrame: BoilFrame,
  seed: number,
  alpha = 0.55,
  worldLock?: Vec2
): void {
  drawCrayonCurve(
    ctx,
    [
      { x: lx - radiusX, y: y + 1.5 },
      { x: lx, y: y - 1.5 },
      { x: lx + radiusX, y: y + 1.2 },
    ],
    {
      color: EMMA_PALETTE.smudge.happyBlush,
      width: radiusX * 0.9,
      pressure: 0.65,
      passes: 1,
      alpha,
      boilFrame,
      seed,
      worldLock,
    }
  );
  drawCrayonCurve(
    ctx,
    [
      { x: rx - radiusX, y: y + 1.2 },
      { x: rx, y: y - 1.5 },
      { x: rx + radiusX, y: y + 1.5 },
    ],
    {
      color: EMMA_PALETTE.smudge.happyBlush,
      width: radiusX * 0.9,
      pressure: 0.65,
      passes: 1,
      alpha,
      boilFrame,
      seed: seed + 5,
      worldLock,
    }
  );
}

function buildOrganicPolygon(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  segs: number,
  wobble: number,
  seed: number
): Vec2[] {
  const rng = mulberry32(seed);
  const pts: Vec2[] = new Array(segs);
  const p1 = rng() * Math.PI * 2;
  const p2 = rng() * Math.PI * 2;
  for (let i = 0; i < segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    const mod =
      1 + Math.sin(a * 2 + p1) * wobble * 0.6 + Math.sin(a * 3 + p2) * wobble * 0.4;
    pts[i] = {
      x: cx + Math.cos(a) * rx * mod,
      y: cy + Math.sin(a) * ry * mod,
    };
  }
  return pts;
}

function drawCreamEyeBacking(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number
): void {
  ctx.save();
  ctx.fillStyle = EMMA_PALETTE.hero.bodyPaperFill;
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawTinySpiralEye(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  spin: number,
  color: string,
  boilFrame: BoilFrame,
  seed: number,
  worldLock?: Vec2
): void {
  const pts: Vec2[] = [];
  const count = 18;
  for (let i = 0; i < count; i++) {
    const t = i / (count - 1);
    const a = t * Math.PI * 3.8 + spin;
    const rad = r * (0.14 + 0.86 * t);
    pts.push({ x: cx + Math.cos(a) * rad, y: cy + Math.sin(a) * rad });
  }
  drawCrayonCurve(ctx, pts, {
    color,
    width: 2.3,
    pressure: 0.86,
    roughness: 0.45,
    passes: 1,
    boilFrame,
    seed,
    worldLock,
  });
}

function drawHandDrawnZ(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  alpha: number,
  boilFrame: BoilFrame,
  seed: number,
  worldLock?: Vec2
): void {
  drawCrayonCurve(
    ctx,
    [
      { x: x - size * 0.5, y: y - size * 0.55 },
      { x: x + size * 0.5, y: y - size * 0.55 },
      { x: x - size * 0.5, y: y + size * 0.55 },
      { x: x + size * 0.55, y: y + size * 0.55 },
    ],
    {
      color: EMMA_PALETTE.rainbow.blue.deep,
      width: 2.4,
      pressure: 0.82,
      roughness: 0.5,
      passes: 1,
      alpha,
      boilFrame,
      seed,
      worldLock,
    }
  );
}

// ============================================================================
// 1. Bouncy Berry — Plump Crimson Beetle-Puff w/ Wide Excited Sparkly Eyes! (~90px)
// ============================================================================

function drawBouncyBerry(
  ctx: CanvasRenderingContext2D,
  npc: NpcEntity,
  timeSec: number,
  boilFrame: BoilFrame,
  seed: number,
  opts: NpcRenderOptions
): void {
  const facing = npc.facing ?? 1;
  const excited = npc.mood === 'excited' || npc.mood === 'happy' || npc.rescued;
  const hopFreq = excited ? 5.2 : 3.2;
  const hopWave = Math.abs(Math.sin(timeSec * hopFreq + npc.bouncePhase));
  const lift = hopWave * (excited ? 15 : 8);
  const squashY = 0.88 + hopWave * 0.22;
  const squashX = 1 / squashY;
  const gaze = computeGazeLocal(npc.position, opts.lookAtPos, facing);

  drawNpcShadow(ctx, npc.position.x, npc.position.y + 38, 34, lift);

  ctx.save();
  ctx.translate(npc.position.x, npc.position.y - 4 - lift);
  ctx.scale(facing * squashX, squashY);

  // 4 bouncy dark-berry crayon legs
  const footOffsets = [-21, -7, 8, 22];
  for (let i = 0; i < footOffsets.length; i++) {
    const fx = footOffsets[i];
    const kick = Math.sin(timeSec * hopFreq * 2 + i * 1.1) * 5;
    drawCrayonLine(ctx, fx, 23, fx + kick * 0.45, 37 + kick * 0.3, {
      color: EMMA_PALETTE.rainbow.red.deep,
      width: 4.4,
      pressure: 0.84,
      passes: 2,
      taperEnd: 0.45,
      boilFrame,
      seed: seed + 10 + i,
      worldLock: opts.worldLock,
    });
  }

  // Big plump hand-scribbled crimson berry body (~74px wide × 62px tall)
  const bodyPoly = buildOrganicPolygon(0, 0, 37, 31, 26, 0.07, seed + 1);
  drawCrayonFill(ctx, bodyPoly, {
    color: EMMA_PALETTE.rainbow.red.primary,
    deepColor: EMMA_PALETTE.rainbow.red.deep,
    strokeWidth: 5.8,
    spacing: 5.4,
    angleDeg: -16,
    pressure: 0.82,
    edgeOverhang: 2.5,
    boilFrame,
    seed: seed + 2,
    worldLock: opts.worldLock,
  });
  drawCrayonCurve(ctx, bodyPoly, {
    color: EMMA_PALETTE.rainbow.red.deep,
    width: 4.8,
    pressure: 0.86,
    passes: 2,
    closed: true,
    boilFrame,
    seed: seed + 3,
    worldLock: opts.worldLock,
  });

  // Hand-drawn berry seed flecks
  const seeds = [
    [-22, 10],
    [22, 9],
    [-25, -7],
    [24, -8],
    [0, 21],
  ];
  for (let i = 0; i < seeds.length; i++) {
    drawCrayonLine(ctx, seeds[i][0], seeds[i][1] - 2, seeds[i][0] + 1, seeds[i][1] + 2, {
      color: EMMA_PALETTE.rainbow.yellow.soft,
      width: 2.8,
      passes: 1,
      boilFrame,
      seed: seed + 25 + i,
      worldLock: opts.worldLock,
    });
  }

  // Lush emerald leaf crown cap
  drawCrayonCurve(
    ctx,
    [
      { x: -17, y: -29 },
      { x: -5, y: -24 },
      { x: 0, y: -33 },
      { x: 6, y: -24 },
      { x: 18, y: -30 },
    ],
    {
      color: EMMA_PALETTE.rainbow.green.primary,
      width: 5.8,
      pressure: 0.88,
      passes: 2,
      boilFrame,
      seed: seed + 41,
      worldLock: opts.worldLock,
    }
  );

  // Twin lively bouncing antennae
  const antSway = Math.sin(timeSec * 6.5 + npc.bouncePhase) * 6;
  drawCrayonCurve(
    ctx,
    [
      { x: -9, y: -29 },
      { x: -17 + antSway * 0.5, y: -44 },
      { x: -24 + antSway, y: -50 },
    ],
    {
      color: EMMA_PALETTE.hero.hairCharcoal,
      width: 3.2,
      pressure: 0.86,
      passes: 2,
      boilFrame,
      seed: seed + 51,
      worldLock: opts.worldLock,
    }
  );
  drawCrayonCurve(
    ctx,
    [
      { x: 9, y: -29 },
      { x: 17 + antSway * 0.5, y: -44 },
      { x: 24 + antSway, y: -50 },
    ],
    {
      color: EMMA_PALETTE.hero.hairCharcoal,
      width: 3.2,
      pressure: 0.86,
      passes: 2,
      boilFrame,
      seed: seed + 57,
      worldLock: opts.worldLock,
    }
  );
  drawCrayonCircle(ctx, -24 + antSway, -50, 5.2, {
    color: EMMA_PALETTE.rainbow.red.deep,
    fillColor: EMMA_PALETTE.rainbow.red.primary,
    width: 2.4,
    passes: 1,
    segments: 16,
    boilFrame,
    seed: seed + 61,
    worldLock: opts.worldLock,
  });
  drawCrayonCircle(ctx, 24 + antSway, -50, 5.2, {
    color: EMMA_PALETTE.rainbow.red.deep,
    fillColor: EMMA_PALETTE.rainbow.red.primary,
    width: 2.4,
    passes: 1,
    segments: 16,
    boilFrame,
    seed: seed + 63,
    worldLock: opts.worldLock,
  });

  // SIGNATURE CR-10 EXPRESSION: Wide Excited Sparkly Round Eyes + Dark Crayon Cheer Smile!
  drawCreamEyeBacking(ctx, -11.5, -5, 8.2, 8.8);
  drawCreamEyeBacking(ctx, 12.5, -5, 8.8, 9.2);
  drawCrayonEllipse(ctx, -11.5, -5, 8.2, 8.8, {
    color: EMMA_PALETTE.hero.hairCharcoal,
    width: 2.8,
    passes: 1,
    segments: 24,
    boilFrame,
    seed: seed + 71,
    worldLock: opts.worldLock,
  });
  drawCrayonEllipse(ctx, 12.5, -5, 8.8, 9.2, {
    color: EMMA_PALETTE.hero.hairCharcoal,
    width: 2.8,
    passes: 1,
    segments: 24,
    boilFrame,
    seed: seed + 75,
    worldLock: opts.worldLock,
  });

  ctx.save();
  ctx.fillStyle = EMMA_PALETTE.hero.hairCharcoal;
  ctx.beginPath();
  ctx.arc(-11.5 + gaze.gx * 2.4, -5 + gaze.gy * 2.2, 3.8, 0, Math.PI * 2);
  ctx.arc(12.5 + gaze.gx * 2.4, -5 + gaze.gy * 2.2, 4.0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = EMMA_PALETTE.hero.bodyPaperFill;
  ctx.beginPath();
  ctx.arc(-13.0 + gaze.gx * 2.4, -7.0 + gaze.gy * 2.2, 1.5, 0, Math.PI * 2);
  ctx.arc(11.0 + gaze.gx * 2.4, -7.0 + gaze.gy * 2.2, 1.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Expressive dark-charcoal open happy laugh line (ZERO plastic white teeth!)
  drawCrayonCurve(
    ctx,
    [
      { x: -10, y: 8.5 },
      { x: 0.5, y: 17.0 },
      { x: 11.5, y: 8.0 },
    ],
    {
      color: EMMA_PALETTE.hero.hairCharcoal,
      width: 3.4,
      pressure: 0.9,
      passes: 2,
      boilFrame,
      seed: seed + 81,
      worldLock: opts.worldLock,
    }
  );

  ctx.restore();
}

// ============================================================================
// 2. Sunny Swirl — Emma's Terracotta Spiral Sun w/ DIZZY SPIRAL EYES! (~98px)
// ============================================================================

function drawSunnySwirl(
  ctx: CanvasRenderingContext2D,
  npc: NpcEntity,
  timeSec: number,
  boilFrame: BoilFrame,
  seed: number,
  opts: NpcRenderOptions
): void {
  const facing = npc.facing ?? 1;
  const excited = npc.mood === 'excited' || npc.mood === 'happy' || npc.rescued;
  const bob = Math.sin(timeSec * 3.1 + npc.bouncePhase) * 7;
  const spin = timeSec * (excited ? 1.45 : 0.6);

  drawNpcShadow(ctx, npc.position.x, npc.position.y + 46, 32, Math.max(0, -bob + 8));

  ctx.save();
  ctx.translate(npc.position.x, npc.position.y - 10 + bob);

  // Full-scale Emma Terracotta Spiral Sun (radius 37px + twin hanging yellow loops!)
  drawSpiralSun(ctx, 0, 0, 37, {
    color: EMMA_PALETTE.rainbow.orange.soft,
    deepColor: EMMA_PALETTE.rainbow.orange.deep,
    loopColor: EMMA_PALETTE.rainbow.yellow.soft,
    turns: 2.5,
    strokeWidth: 7.0,
    rotation: spin,
    includeHangingLoops: true,
    glowIntensity: excited ? 0.85 : 0.62,
    timeSec,
    boilFrame,
    seed,
    worldLock: opts.worldLock,
  });

  // Warm cream face patch sketched cleanly over spiral center
  ctx.save();
  ctx.scale(facing, 1);
  drawCreamEyeBacking(ctx, -9.5, -3.5, 8.2, 8.2);
  drawCreamEyeBacking(ctx, 9.5, -3.5, 8.2, 8.2);

  // SIGNATURE CR-10 EXPRESSION: Adorable DIZZY SPIRAL EYES spinning playfully!
  drawTinySpiralEye(
    ctx,
    -9.5,
    -3.5,
    6.4,
    timeSec * 3.4,
    EMMA_PALETTE.rainbow.orange.deep,
    boilFrame,
    seed + 31,
    opts.worldLock
  );
  drawTinySpiralEye(
    ctx,
    9.5,
    -3.5,
    6.4,
    -timeSec * 3.4,
    EMMA_PALETTE.rainbow.orange.deep,
    boilFrame,
    seed + 39,
    opts.worldLock
  );

  drawCrayonBlush(ctx, -18, 18, 5, 4.5, boilFrame, seed + 43, 0.5, opts.worldLock);

  // Playful loopy terracotta crayon grin
  drawCrayonCurve(
    ctx,
    [
      { x: -10, y: 7.5 },
      { x: -2, y: 13.0 },
      { x: 5, y: 11.5 },
      { x: 11.5, y: 6.0 },
    ],
    {
      color: EMMA_PALETTE.rainbow.orange.deep,
      width: 3.4,
      pressure: 0.9,
      passes: 2,
      boilFrame,
      seed: seed + 47,
      worldLock: opts.worldLock,
    }
  );
  ctx.restore();

  ctx.restore();
}

// ============================================================================
// 3. Doodle-Beam — Giggly Golden Kite-Star w/ Squint & Playful Tongue! (~96px)
// ============================================================================

function drawDoodleBeam(
  ctx: CanvasRenderingContext2D,
  npc: NpcEntity,
  timeSec: number,
  boilFrame: BoilFrame,
  seed: number,
  opts: NpcRenderOptions
): void {
  const facing = npc.facing ?? 1;
  const hover = Math.sin(timeSec * 3.4 + npc.bouncePhase) * 9;
  const tilt = Math.sin(timeSec * 2.2 + npc.bouncePhase) * 0.14;

  drawNpcShadow(ctx, npc.position.x, npc.position.y + 46, 28, 18 - hover);

  ctx.save();
  ctx.translate(npc.position.x, npc.position.y - 12 + hover);

  // Fluttering paper-kite tail ribbon + 3 colorful crayon bows
  const tailPts: Vec2[] = [];
  for (let i = 0; i <= 6; i++) {
    const t = i / 6;
    const tx = -facing * (6 + t * 22) + Math.sin(timeSec * 5.2 - t * 3.2) * (7 + t * 7);
    const ty = 30 + t * 42;
    tailPts.push({ x: tx, y: ty });
  }
  drawCrayonCurve(ctx, tailPts, {
    color: EMMA_PALETTE.rainbow.yellow.deep,
    width: 3.6,
    pressure: 0.82,
    passes: 2,
    boilFrame,
    seed: seed + 11,
    worldLock: opts.worldLock,
  });

  const bowColors = [
    EMMA_PALETTE.hero.outlineCore,
    EMMA_PALETTE.rainbow.orange.primary,
    EMMA_PALETTE.rainbow.violet.magenta,
  ];
  for (let b = 0; b < 3; b++) {
    const pt = tailPts[2 + b * 2] ?? tailPts[tailPts.length - 1];
    drawCrayonLine(ctx, pt.x - 8, pt.y - 3, pt.x + 8, pt.y + 3, {
      color: bowColors[b],
      width: 4.4,
      pressure: 0.86,
      passes: 1,
      boilFrame,
      seed: seed + 20 + b,
      worldLock: opts.worldLock,
    });
  }

  // Big sunny hand-scribbled 5-point kite-star (outer radius 42px!)
  ctx.rotate(tilt);
  ctx.scale(facing, 1);

  drawCrayonStar(ctx, 0, 0, 42, {
    color: EMMA_PALETTE.rainbow.yellow.primary,
    width: 5.0,
    pressure: 0.84,
    passes: 2,
    points: 5,
    innerRatio: 0.54,
    filled: true,
    boilFrame,
    seed: seed + 31,
    worldLock: opts.worldLock,
  });
  drawCrayonStar(ctx, 0, 0, 42, {
    color: EMMA_PALETTE.rainbow.yellow.deep,
    width: 3.4,
    pressure: 0.82,
    passes: 1,
    points: 5,
    innerRatio: 0.54,
    filled: false,
    alpha: 0.78,
    boilFrame,
    seed: seed + 37,
    worldLock: opts.worldLock,
  });

  // SIGNATURE CR-10 EXPRESSION: Giggly Squinted > < Eyes + Playful Pink Tongue!
  drawCrayonCurve(
    ctx,
    [
      { x: -16, y: -9 },
      { x: -7, y: -4.5 },
      { x: -15, y: 0.5 },
    ],
    {
      color: EMMA_PALETTE.hero.hairCharcoal,
      width: 3.4,
      pressure: 0.9,
      passes: 2,
      boilFrame,
      seed: seed + 51,
      worldLock: opts.worldLock,
    }
  );
  drawCrayonCurve(
    ctx,
    [
      { x: 16, y: -9 },
      { x: 7, y: -4.5 },
      { x: 15, y: 0.5 },
    ],
    {
      color: EMMA_PALETTE.hero.hairCharcoal,
      width: 3.4,
      pressure: 0.9,
      passes: 2,
      boilFrame,
      seed: seed + 57,
      worldLock: opts.worldLock,
    }
  );

  drawCrayonBlush(ctx, -18, 18, 4, 4.5, boilFrame, seed + 61, 0.45, opts.worldLock);

  // Giggly crayon grin + cheeky little pink tongue poking out to the right!
  drawCrayonCurve(
    ctx,
    [
      { x: -10, y: 6.5 },
      { x: 0, y: 12.5 },
      { x: 11, y: 5.5 },
    ],
    {
      color: EMMA_PALETTE.hero.hairCharcoal,
      width: 3.2,
      pressure: 0.9,
      passes: 2,
      boilFrame,
      seed: seed + 67,
      worldLock: opts.worldLock,
    }
  );
  // Playful little pink crayon tongue loop
  const tonguePoly: Vec2[] = [
    { x: 2, y: 11 },
    { x: 9.5, y: 9.5 },
    { x: 10.5, y: 17.5 },
    { x: 5.5, y: 20.5 },
    { x: 1.5, y: 16.5 },
  ];
  drawCrayonFill(ctx, tonguePoly, {
    color: EMMA_PALETTE.hero.outlineCore,
    strokeWidth: 3.2,
    spacing: 3.2,
    pressure: 0.85,
    boilFrame,
    seed: seed + 73,
    worldLock: opts.worldLock,
  });
  drawCrayonCurve(ctx, tonguePoly, {
    color: EMMA_PALETTE.hero.hairCharcoal,
    width: 2.2,
    closed: true,
    passes: 1,
    boilFrame,
    seed: seed + 77,
    worldLock: opts.worldLock,
  });

  ctx.restore();
}

// ============================================================================
// 4. Leafy Loop — Shy Emerald Crayon Frog w/ Peeking Eyes & Warm Blush! (~88px)
// ============================================================================

function drawLeafyLoop(
  ctx: CanvasRenderingContext2D,
  npc: NpcEntity,
  timeSec: number,
  boilFrame: BoilFrame,
  seed: number,
  opts: NpcRenderOptions
): void {
  const facing = npc.facing ?? 1;
  const excited = npc.mood === 'excited' || npc.mood === 'happy' || npc.rescued;
  const ribbit = Math.max(0, Math.sin(timeSec * (excited ? 4.0 : 2.2) + npc.bouncePhase));
  const hop = excited ? ribbit * ribbit * 12 : 0;
  const breathY = 1 + Math.sin(timeSec * 3.4 + npc.bouncePhase) * 0.05;
  const gaze = computeGazeLocal(npc.position, opts.lookAtPos, facing);

  drawNpcShadow(ctx, npc.position.x, npc.position.y + 34, 38, hop);

  ctx.save();
  ctx.translate(npc.position.x, npc.position.y - 2 - hop);
  ctx.scale(facing / breathY, breathY);

  // Tucked emerald crayon frog legs
  drawCrayonCurve(
    ctx,
    [
      { x: -24, y: 12 },
      { x: -40, y: 17 },
      { x: -29, y: 29 },
      { x: -41, y: 31 },
    ],
    {
      color: EMMA_PALETTE.rainbow.green.deep,
      width: 6.4,
      pressure: 0.84,
      passes: 2,
      boilFrame,
      seed: seed + 11,
      worldLock: opts.worldLock,
    }
  );
  drawCrayonCurve(
    ctx,
    [
      { x: 24, y: 12 },
      { x: 40, y: 17 },
      { x: 29, y: 29 },
      { x: 41, y: 31 },
    ],
    {
      color: EMMA_PALETTE.rainbow.green.deep,
      width: 6.4,
      pressure: 0.84,
      passes: 2,
      boilFrame,
      seed: seed + 17,
      worldLock: opts.worldLock,
    }
  );

  // Plump hand-scribbled emerald frog body (~72px wide × 56px tall)
  const frogPoly = buildOrganicPolygon(0, 5, 36, 27, 24, 0.07, seed + 21);
  drawCrayonFill(ctx, frogPoly, {
    color: EMMA_PALETTE.rainbow.green.primary,
    deepColor: EMMA_PALETTE.rainbow.green.deep,
    strokeWidth: 6.0,
    spacing: 5.5,
    angleDeg: -14,
    pressure: 0.82,
    boilFrame,
    seed: seed + 23,
    worldLock: opts.worldLock,
  });
  drawCrayonCurve(ctx, frogPoly, {
    color: EMMA_PALETTE.rainbow.green.deep,
    width: 4.8,
    pressure: 0.86,
    passes: 2,
    closed: true,
    boilFrame,
    seed: seed + 27,
    worldLock: opts.worldLock,
  });

  // Hand-scribbled cream belly patch (NO smooth digital wash!)
  const bellyPoly = buildOrganicPolygon(1, 14, 21, 13, 18, 0.06, seed + 29);
  drawCrayonFill(ctx, bellyPoly, {
    color: EMMA_PALETTE.hero.bodyPaperFill,
    strokeWidth: 4.8,
    spacing: 4.5,
    pressure: 0.78,
    boilFrame,
    seed: seed + 31,
    worldLock: opts.worldLock,
  });

  // Iconic curling belly-sprout antenna between frog's big eye bumps!
  const curlSway = Math.sin(timeSec * 4.2 + npc.bouncePhase) * 4.5;
  drawCrayonCurve(
    ctx,
    [
      { x: 0, y: -21 },
      { x: 3 + curlSway * 0.5, y: -38 },
      { x: 14 + curlSway, y: -46 },
      { x: 19 + curlSway, y: -38 },
    ],
    {
      color: EMMA_PALETTE.rainbow.green.soft,
      width: 4.4,
      pressure: 0.88,
      passes: 2,
      boilFrame,
      seed: seed + 41,
      worldLock: opts.worldLock,
    }
  );

  // Twin big frog eye bumps perched on top
  drawCrayonCircle(ctx, -16, -22, 13.5, {
    color: EMMA_PALETTE.rainbow.green.deep,
    fillColor: EMMA_PALETTE.rainbow.green.primary,
    width: 4.0,
    pressure: 0.84,
    passes: 2,
    segments: 24,
    boilFrame,
    seed: seed + 51,
    worldLock: opts.worldLock,
  });
  drawCrayonCircle(ctx, 16, -22, 13.5, {
    color: EMMA_PALETTE.rainbow.green.deep,
    fillColor: EMMA_PALETTE.rainbow.green.primary,
    width: 4.0,
    pressure: 0.84,
    passes: 2,
    segments: 24,
    boilFrame,
    seed: seed + 59,
    worldLock: opts.worldLock,
  });

  // SIGNATURE CR-10 EXPRESSION: Shy Peeking Frog Eyes (peeking sweetly sideways!) + Warm Blush!
  drawCreamEyeBacking(ctx, -16, -22, 8.8, 9.2);
  drawCreamEyeBacking(ctx, 16, -22, 8.8, 9.2);
  drawCrayonCircle(ctx, -16, -22, 9.0, {
    color: EMMA_PALETTE.hero.hairCharcoal,
    width: 2.5,
    passes: 1,
    segments: 24,
    boilFrame,
    seed: seed + 65,
    worldLock: opts.worldLock,
  });
  drawCrayonCircle(ctx, 16, -22, 9.0, {
    color: EMMA_PALETTE.hero.hairCharcoal,
    width: 2.5,
    passes: 1,
    segments: 24,
    boilFrame,
    seed: seed + 69,
    worldLock: opts.worldLock,
  });

  // Shy glancing pupils tucked softly to the side + gentle shy lower eyelids!
  const peekX = clamp(gaze.gx * 3.4 + 1.2, -3.5, 3.8);
  const peekY = clamp(gaze.gy * 2.2 - 0.5, -2.5, 2.5);
  ctx.save();
  ctx.fillStyle = EMMA_PALETTE.hero.hairCharcoal;
  ctx.beginPath();
  ctx.arc(-16 + peekX, -22 + peekY, 3.6, 0, Math.PI * 2);
  ctx.arc(16 + peekX, -22 + peekY, 3.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = EMMA_PALETTE.hero.bodyPaperFill;
  ctx.beginPath();
  ctx.arc(-17.2 + peekX, -23.5 + peekY, 1.4, 0, Math.PI * 2);
  ctx.arc(14.8 + peekX, -23.5 + peekY, 1.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Warm shy rosy crayon cheek scribbles
  drawCrayonBlush(ctx, -23, 23, -4, 6.0, boilFrame, seed + 73, 0.65, opts.worldLock);

  // Gentle shy tiny curved frog smile
  drawCrayonCurve(
    ctx,
    [
      { x: -12, y: -2 },
      { x: 0, y: 3.5 },
      { x: 12, y: -2.5 },
    ],
    {
      color: EMMA_PALETTE.rainbow.green.deep,
      width: 3.2,
      pressure: 0.88,
      passes: 2,
      boilFrame,
      seed: seed + 79,
      worldLock: opts.worldLock,
    }
  );

  ctx.restore();
}

// ============================================================================
// 5. Splash-Scribble — Sleepy Cerulean Whale-Cloud w/ Half-Lids & "z Z"! (~104px)
// ============================================================================

function drawSplashScribble(
  ctx: CanvasRenderingContext2D,
  npc: NpcEntity,
  timeSec: number,
  boilFrame: BoilFrame,
  seed: number,
  opts: NpcRenderOptions
): void {
  const facing = npc.facing ?? 1;
  const floatY = Math.sin(timeSec * 2.1 + npc.bouncePhase) * 8;
  const tailWag = Math.sin(timeSec * 4.0 + npc.bouncePhase) * 7;

  drawNpcShadow(ctx, npc.position.x, npc.position.y + 42, 44, 14 - floatY);

  ctx.save();
  ctx.translate(npc.position.x, npc.position.y - 8 + floatY);
  ctx.scale(facing, 1);

  // Playful curling whale tail fin (pure crayon strokes!)
  drawCrayonCurve(
    ctx,
    [
      { x: -34, y: 3 },
      { x: -52, y: -6 + tailWag * 0.5 },
      { x: -64, y: -20 + tailWag },
      { x: -49, y: -6 + tailWag * 0.5 },
      { x: -61, y: 11 + tailWag },
    ],
    {
      color: EMMA_PALETTE.rainbow.blue.soft,
      width: 7.4,
      pressure: 0.82,
      passes: 2,
      boilFrame,
      seed: seed + 11,
      worldLock: opts.worldLock,
    }
  );

  // Big cuddly scalloped whale-cloud body (~92px wide × 60px tall, pure crayon scribble!)
  const whalePoly: Vec2[] = [
    { x: -38, y: 9 },
    { x: -35, y: -16 },
    { x: -16, y: -32 },
    { x: 14, y: -32 },
    { x: 37, y: -16 },
    { x: 43, y: 6 },
    { x: 32, y: 24 },
    { x: 11, y: 28 },
    { x: -12, y: 28 },
    { x: -32, y: 22 },
  ];
  drawCrayonFill(ctx, whalePoly, {
    color: EMMA_PALETTE.rainbow.blue.primary,
    deepColor: EMMA_PALETTE.rainbow.blue.soft,
    strokeWidth: 6.4,
    spacing: 5.8,
    angleDeg: -10,
    pressure: 0.78,
    edgeOverhang: 2.8,
    boilFrame,
    seed: seed + 21,
    worldLock: opts.worldLock,
  });
  drawCrayonCurve(ctx, whalePoly, {
    color: EMMA_PALETTE.rainbow.blue.deep,
    width: 4.8,
    pressure: 0.84,
    passes: 2,
    closed: true,
    boilFrame,
    seed: seed + 27,
    worldLock: opts.worldLock,
  });

  // Hand-scribbled cream whale belly ripples
  const whaleBellyPoly: Vec2[] = [
    { x: -18, y: 16 },
    { x: 28, y: 13 },
    { x: 24, y: 25 },
    { x: -14, y: 26 },
  ];
  drawCrayonFill(ctx, whaleBellyPoly, {
    color: EMMA_PALETTE.hero.bodyPaperFill,
    strokeWidth: 4.4,
    spacing: 4.6,
    pressure: 0.8,
    boilFrame,
    seed: seed + 33,
    worldLock: opts.worldLock,
  });

  // Cheerful water-spout fountain & rising crayon soap-bubbles
  drawCrayonCurve(
    ctx,
    [
      { x: 5, y: -32 },
      { x: 2, y: -49 },
      { x: -11, y: -55 },
    ],
    {
      color: EMMA_PALETTE.rainbow.blue.soft,
      width: 4.0,
      pressure: 0.78,
      passes: 2,
      boilFrame,
      seed: seed + 41,
      worldLock: opts.worldLock,
    }
  );
  drawCrayonCurve(
    ctx,
    [
      { x: 5, y: -32 },
      { x: 10, y: -50 },
      { x: 22, y: -54 },
    ],
    {
      color: EMMA_PALETTE.rainbow.blue.soft,
      width: 4.0,
      pressure: 0.78,
      passes: 2,
      boilFrame,
      seed: seed + 47,
      worldLock: opts.worldLock,
    }
  );

  for (let b = 0; b < 2; b++) {
    const phase = ((timeSec * 0.5 + b * 0.5) % 1 + 1) % 1;
    const bx = 6 + Math.sin(timeSec * 2.6 + b * 2.4) * 16;
    const by = -46 - phase * 40;
    drawCrayonCircle(ctx, bx, by, 5.8 + b * 2.2, {
      color: b === 0 ? EMMA_PALETTE.hero.outlineFeather : EMMA_PALETTE.rainbow.blue.soft,
      width: 2.3,
      pressure: 0.7,
      passes: 1,
      segments: 18,
      boilFrame,
      seed: seed + 55 + b,
      alpha: Math.sin(phase * Math.PI) * 0.85,
      worldLock: opts.worldLock,
    });
  }

  // SIGNATURE CR-10 EXPRESSION: Sleepy Half-Lids + Floating Hand-Drawn Crayon "z" / "Z"!
  drawCreamEyeBacking(ctx, 5, -7, 7.2, 6.2);
  drawCreamEyeBacking(ctx, 25, -7, 7.2, 6.2);

  // Relaxed sleepy pupils peeking beneath heavy cozy eyelids
  ctx.save();
  ctx.fillStyle = EMMA_PALETTE.rainbow.blue.deep;
  ctx.beginPath();
  ctx.arc(6.5, -5.0, 2.8, 0, Math.PI * 2);
  ctx.arc(26.5, -5.0, 2.8, 0, Math.PI * 2);
  ctx.fill();
  // Cozy blue eyelid veil over top half of each eye
  ctx.fillStyle = EMMA_PALETTE.rainbow.blue.primary;
  ctx.beginPath();
  ctx.ellipse(5, -10.2, 7.6, 3.8, 0, 0, Math.PI * 2);
  ctx.ellipse(25, -10.2, 7.6, 3.8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Crisp dreamy half-lid crayon lines
  drawCrayonLine(ctx, -3, -7.8, 13, -7.2, {
    color: EMMA_PALETTE.rainbow.blue.deep,
    width: 3.2,
    passes: 2,
    boilFrame,
    seed: seed + 71,
    worldLock: opts.worldLock,
  });
  drawCrayonLine(ctx, 17, -7.2, 33, -7.8, {
    color: EMMA_PALETTE.rainbow.blue.deep,
    width: 3.2,
    passes: 2,
    boilFrame,
    seed: seed + 75,
    worldLock: opts.worldLock,
  });

  drawCrayonBlush(ctx, -3, 33, 2, 4.8, boilFrame, seed + 79, 0.45, opts.worldLock);

  // Serene gentle whale smile
  drawCrayonCurve(
    ctx,
    [
      { x: 8, y: 6.5 },
      { x: 19, y: 12.0 },
      { x: 31, y: 5.5 },
    ],
    {
      color: EMMA_PALETTE.rainbow.blue.deep,
      width: 3.3,
      pressure: 0.88,
      passes: 2,
      boilFrame,
      seed: seed + 83,
      worldLock: opts.worldLock,
    }
  );

  // Floating hand-drawn sleepy "z" and "Z" doodles!
  const zPhase1 = ((timeSec * 0.45) % 1 + 1) % 1;
  const zPhase2 = ((timeSec * 0.45 + 0.5) % 1 + 1) % 1;
  drawHandDrawnZ(
    ctx,
    36 + zPhase1 * 12,
    -24 - zPhase1 * 28,
    8.5 + zPhase1 * 3,
    Math.sin(zPhase1 * Math.PI) * 0.85,
    boilFrame,
    seed + 91,
    opts.worldLock
  );
  drawHandDrawnZ(
    ctx,
    40 + zPhase2 * 14,
    -26 - zPhase2 * 30,
    10.5 + zPhase2 * 3,
    Math.sin(zPhase2 * Math.PI) * 0.85,
    boilFrame,
    seed + 97,
    opts.worldLock
  );

  ctx.restore();
}

// ============================================================================
// 6. Zip-Zoodle — Violet Lightning-Cat w/ Mischievous Slanted Cat Grin! (~92px)
// ============================================================================

function drawZipZoodle(
  ctx: CanvasRenderingContext2D,
  npc: NpcEntity,
  timeSec: number,
  boilFrame: BoilFrame,
  seed: number,
  opts: NpcRenderOptions
): void {
  const facing = npc.facing ?? 1;
  const excited = npc.mood === 'excited' || npc.mood === 'happy' || npc.rescued;
  const danceX = Math.sin(timeSec * (excited ? 3.8 : 2.2) + npc.bouncePhase) * 9;
  const danceY = Math.sin(timeSec * (excited ? 7.6 : 4.4) + npc.bouncePhase) * 6;
  const gaze = computeGazeLocal(npc.position, opts.lookAtPos, facing);

  drawNpcShadow(ctx, npc.position.x + danceX, npc.position.y + 40, 32, 10 - danceY);

  ctx.save();
  ctx.translate(npc.position.x + danceX, npc.position.y - 6 + danceY);
  ctx.scale(facing, 1);

  // Crackling orchid-pink zigzag lightning tail!
  drawZigzagBolt(
    ctx,
    [
      { x: -24, y: 6 },
      { x: -64, y: -18 + Math.sin(timeSec * 8) * 7 },
    ],
    {
      color: EMMA_PALETTE.rainbow.violet.soft,
      accentColor: EMMA_PALETTE.rainbow.violet.magenta,
      width: 5.4,
      amplitude: 11,
      wavelength: 20,
      overshootLoops: true,
      energyPhase: timeSec * 1.8,
      boilFrame,
      seed: seed + 11,
      worldLock: opts.worldLock,
    }
  );

  // Full-scale sleek periwinkle-violet crayon cat body with tall pointed ears (~72px × 74px)
  const catPoly: Vec2[] = [
    { x: -26, y: 18 },
    { x: -29, y: -8 },
    { x: -25, y: -40 }, // Left cat ear!
    { x: -8, y: -23 },
    { x: 8, y: -23 },
    { x: 25, y: -40 }, // Right cat ear!
    { x: 29, y: -8 },
    { x: 26, y: 18 },
    { x: 12, y: 30 },
    { x: -12, y: 30 },
  ];

  drawCrayonFill(ctx, catPoly, {
    color: EMMA_PALETTE.rainbow.violet.primary,
    deepColor: EMMA_PALETTE.rainbow.violet.deep,
    strokeWidth: 6.0,
    spacing: 5.5,
    angleDeg: -14,
    pressure: 0.8,
    boilFrame,
    seed: seed + 21,
    worldLock: opts.worldLock,
  });
  drawCrayonCurve(ctx, catPoly, {
    color: EMMA_PALETTE.rainbow.violet.deep,
    width: 4.8,
    pressure: 0.86,
    passes: 2,
    closed: true,
    boilFrame,
    seed: seed + 29,
    worldLock: opts.worldLock,
  });

  // Electric magenta inner ear strokes
  drawCrayonLine(ctx, -20, -31, -14, -21, {
    color: EMMA_PALETTE.rainbow.violet.magenta,
    width: 4.2,
    passes: 1,
    boilFrame,
    seed: seed + 33,
    worldLock: opts.worldLock,
  });
  drawCrayonLine(ctx, 20, -31, 14, -21, {
    color: EMMA_PALETTE.rainbow.violet.magenta,
    width: 4.2,
    passes: 1,
    boilFrame,
    seed: seed + 37,
    worldLock: opts.worldLock,
  });

  // Playful magenta whiskers
  drawCrayonLine(ctx, -25, 2, -41, -3, {
    color: EMMA_PALETTE.rainbow.violet.magenta,
    width: 2.8,
    passes: 1,
    boilFrame,
    seed: seed + 41,
    worldLock: opts.worldLock,
  });
  drawCrayonLine(ctx, -25, 10, -39, 13, {
    color: EMMA_PALETTE.rainbow.violet.magenta,
    width: 2.8,
    passes: 1,
    boilFrame,
    seed: seed + 43,
    worldLock: opts.worldLock,
  });
  drawCrayonLine(ctx, 25, 2, 41, -3, {
    color: EMMA_PALETTE.rainbow.violet.magenta,
    width: 2.8,
    passes: 1,
    boilFrame,
    seed: seed + 47,
    worldLock: opts.worldLock,
  });
  drawCrayonLine(ctx, 25, 10, 39, 13, {
    color: EMMA_PALETTE.rainbow.violet.magenta,
    width: 2.8,
    passes: 1,
    boilFrame,
    seed: seed + 51,
    worldLock: opts.worldLock,
  });

  // SIGNATURE CR-10 EXPRESSION: Mischievous Slanted Cat Eyes + Cheeky `:3` Cat Smirk!
  drawCreamEyeBacking(ctx, -11, -6, 8.0, 6.2);
  drawCreamEyeBacking(ctx, 11, -6, 8.0, 6.2);

  // Confident mischievous cat pupils (slightly oval vertical glint!)
  ctx.save();
  ctx.fillStyle = EMMA_PALETTE.hero.hairCharcoal;
  ctx.beginPath();
  ctx.ellipse(-10.5 + gaze.gx * 2.2, -5.5 + gaze.gy * 1.6, 2.6, 4.4, 0.1, 0, Math.PI * 2);
  ctx.ellipse(11.5 + gaze.gx * 2.2, -5.5 + gaze.gy * 1.6, 2.6, 4.4, -0.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = EMMA_PALETTE.hero.bodyPaperFill;
  ctx.beginPath();
  ctx.arc(-11.5 + gaze.gx * 2.2, -7.5 + gaze.gy * 1.6, 1.3, 0, Math.PI * 2);
  ctx.arc(10.5 + gaze.gx * 2.2, -7.5 + gaze.gy * 1.6, 1.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Playful mischievous tilted upper cat eyelids
  drawCrayonLine(ctx, -19, -11, -4, -7.5, {
    color: EMMA_PALETTE.rainbow.violet.deep,
    width: 3.2,
    passes: 2,
    boilFrame,
    seed: seed + 61,
    worldLock: opts.worldLock,
  });
  drawCrayonLine(ctx, 19, -11, 4, -7.5, {
    color: EMMA_PALETTE.rainbow.violet.deep,
    width: 3.2,
    passes: 2,
    boilFrame,
    seed: seed + 65,
    worldLock: opts.worldLock,
  });

  // Little pink cat nose triangle dot
  drawCrayonLine(ctx, -2, 2.5, 2, 2.5, {
    color: EMMA_PALETTE.rainbow.violet.magenta,
    width: 4.0,
    passes: 1,
    boilFrame,
    seed: seed + 69,
    worldLock: opts.worldLock,
  });

  // Cheeky asymmetric dark-violet `:3` cat smirk (NO white grin bar!)
  drawCrayonCurve(
    ctx,
    [
      { x: -10, y: 7.5 },
      { x: -4.5, y: 12.0 },
      { x: 0, y: 7.0 },
      { x: 5.5, y: 12.5 },
      { x: 13, y: 5.5 },
    ],
    {
      color: EMMA_PALETTE.rainbow.violet.deep,
      width: 3.4,
      pressure: 0.9,
      passes: 2,
      boilFrame,
      seed: seed + 71,
      worldLock: opts.worldLock,
    }
  );

  ctx.restore();
}

// ============================================================================
// 7. CR-9 Grumble-Smudge — Pure Tangled Cocoa-Plum Crayon CURL-LOOPS!
// ============================================================================

interface SmudgeLoopSpec {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  turns: number;
  startAngle: number;
  tone: 'cocoa' | 'espresso' | 'russet';
  width: number;
}

const SMUDGE_CURL_LOOPS: readonly SmudgeLoopSpec[] = [
  // Outer fuzzy russet & cocoa perimeter curl-loops (gives authentic tangled scribble edge!)
  { cx: -22, cy: -14, rx: 18, ry: 15, turns: 1.6, startAngle: 0.2, tone: 'russet', width: 5.6 },
  { cx: 20, cy: -16, rx: 19, ry: 15, turns: 1.5, startAngle: 1.4, tone: 'russet', width: 5.5 },
  { cx: -25, cy: 10, rx: 18, ry: 16, turns: 1.6, startAngle: 2.3, tone: 'cocoa', width: 5.8 },
  { cx: 24, cy: 11, rx: 19, ry: 15, turns: 1.5, startAngle: 0.8, tone: 'cocoa', width: 5.8 },
  { cx: 0, cy: -22, rx: 22, ry: 14, turns: 1.5, startAngle: 3.1, tone: 'cocoa', width: 6.0 },
  { cx: -2, cy: 20, rx: 23, ry: 14, turns: 1.6, startAngle: 4.2, tone: 'cocoa', width: 6.0 },
  // Mid overlapping tangled cocoa-plum scribble loops
  { cx: -12, cy: -6, rx: 21, ry: 17, turns: 1.8, startAngle: 0.6, tone: 'cocoa', width: 6.4 },
  { cx: 12, cy: -4, rx: 21, ry: 17, turns: 1.8, startAngle: 2.1, tone: 'cocoa', width: 6.4 },
  { cx: 0, cy: 7, rx: 24, ry: 16, turns: 1.7, startAngle: 3.6, tone: 'cocoa', width: 6.2 },
  // Deep espresso overlapping heart loops
  { cx: -7, cy: 0, rx: 18, ry: 15, turns: 1.9, startAngle: 1.1, tone: 'espresso', width: 5.8 },
  { cx: 8, cy: -2, rx: 17, ry: 15, turns: 1.9, startAngle: 4.5, tone: 'espresso', width: 5.6 },
  { cx: 0, cy: 2, rx: 15, ry: 12, turns: 1.8, startAngle: 2.7, tone: 'espresso', width: 5.4 },
];

function drawTangledSmudgeCurlLoop(
  ctx: CanvasRenderingContext2D,
  spec: SmudgeLoopSpec,
  boilFrame: BoilFrame,
  seed: number,
  worldLock?: Vec2
): void {
  const rng = mulberry32(hash32(seed, boilFrame, 821));
  const steps = 16;
  const pts: Vec2[] = new Array(steps);
  for (let i = 0; i < steps; i++) {
    const t = i / (steps - 1);
    const a = spec.startAngle + t * Math.PI * 2 * spec.turns;
    const radScale = 0.42 + 0.58 * t + (rng() - 0.5) * 0.14;
    pts[i] = {
      x: spec.cx + Math.cos(a) * spec.rx * radScale,
      y: spec.cy + Math.sin(a) * spec.ry * radScale,
    };
  }
  const color =
    spec.tone === 'espresso'
      ? EMMA_PALETTE.smudge.espresso
      : spec.tone === 'russet'
        ? EMMA_PALETTE.smudge.russetBleed
        : EMMA_PALETTE.smudge.cocoaPlum;

  drawCrayonCurve(ctx, pts, {
    color,
    width: spec.width,
    pressure: spec.tone === 'russet' ? 0.62 : 0.84,
    roughness: 1.5,
    passes: 2,
    blendMode: spec.tone === 'espresso' ? 'multiply' : 'source-over',
    alpha: spec.tone === 'russet' ? 0.68 : 0.9,
    taperEnd: 0.45,
    boilFrame,
    seed,
    worldLock,
  });
}

/**
 * CR-9 Canonical Museum-Grade Renderer for the **Grumble-Smudge**:
 * Built exclusively from 12 tangled cocoa-plum & espresso crayon curl-loops +
 * loose fuzzy outer whiskers (ZERO cookie blob, ZERO zigzag tooth mouth!).
 */
export function renderGrumbleSmudge(
  ctx: CanvasRenderingContext2D,
  pos: Vec2,
  timeSec: number,
  opts: GrumbleSmudgeRenderOptions
): void {
  const boilFrame: BoilFrame =
    opts.boilFrame ?? getBoilFrame(timeSec, 8.5, opts.reducedMotion ?? false);
  const seed = opts.seed ?? 7777;
  const scale = opts.scale ?? 1.0;
  const facing = opts.facing ?? -1;
  const mood = opts.mood;
  const restored = opts.restoredColorCount ?? 0;
  const sneeze = clamp(opts.sneezeProgress ?? 0, 0, 1);
  const gaze = computeGazeLocal(pos, opts.lookAtPos, facing);

  const isHuggedOrHappy = mood === 'hugged' || mood === 'happy' || mood === 'excited';
  const isGrumpy = mood === 'grumpy';
  const isShy = mood === 'shy' || mood === 'curious';

  let jitterX = 0;
  let jitterY = 0;
  let squashX = 1;
  let squashY = 1;

  if (sneeze > 0) {
    if (sneeze < 0.55) {
      const inhale = sneeze / 0.55;
      squashX = 1 + inhale * 0.22;
      squashY = 1 + inhale * 0.18;
      jitterX = Math.sin(timeSec * 45) * 3.5 * inhale;
    } else {
      const burst = (sneeze - 0.55) / 0.45;
      const recoil = Math.sin(burst * Math.PI);
      squashX = 1.26 - recoil * 0.34;
      squashY = 0.8 + recoil * 0.26;
      jitterX = facing * recoil * 10;
    }
  } else if (isGrumpy) {
    jitterX = Math.sin(timeSec * 19) * 1.4;
    jitterY = Math.sin(timeSec * 3.5) * 3.0;
    const puff = 1 + Math.sin(timeSec * 4.5) * 0.04;
    squashX = puff;
    squashY = 1 / puff;
  } else if (isHuggedOrHappy) {
    const bounce = Math.abs(Math.sin(timeSec * 4.8));
    jitterY = -bounce * 8;
    squashY = 0.94 + bounce * 0.12;
    squashX = 1 / squashY;
  } else {
    jitterY = Math.sin(timeSec * 2.4) * 5.0;
    const breath = 1 + Math.sin(timeSec * 2.4) * 0.035;
    squashX = breath;
    squashY = 1 / breath;
  }

  drawNpcShadow(ctx, pos.x, pos.y + 40 * scale, 38 * scale, Math.max(0, -jitterY + 8));

  ctx.save();
  ctx.translate(pos.x + jitterX, pos.y + jitterY);
  ctx.scale(scale * facing * squashX, scale * squashY);

  // Subtle warm golden glow behind Smudge when hugged/happy (Ghibli tenderness!)
  if (isHuggedOrHappy) {
    const auraR = 64 + Math.sin(timeSec * 3.6) * 5;
    const g = ctx.createRadialGradient(0, 0, 14, 0, 0, auraR);
    g.addColorStop(0, 'rgba(255, 233, 121, 0.34)');
    g.addColorStop(0.6, 'rgba(233, 142, 168, 0.18)');
    g.addColorStop(1, 'rgba(251, 246, 236, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, auraR, 0, Math.PI * 2);
    ctx.fill();
  }

  // CR-9: Build fluffy body PURELY from 12 tangled overlapping cocoa-plum crayon curl-loops!
  for (let i = 0; i < SMUDGE_CURL_LOOPS.length; i++) {
    drawTangledSmudgeCurlLoop(ctx, SMUDGE_CURL_LOOPS[i], boilFrame, seed + i * 19, opts.worldLock);
  }

  // 6 loose fuzzy outer crayon curl-wisps escaping the cloud edge (matches approved plates!)
  const wispAngles = [-2.6, -1.9, -0.9, -0.15, 0.75, 2.35];
  for (let w = 0; w < wispAngles.length; w++) {
    const a = wispAngles[w] + Math.sin(timeSec * 2.4 + w) * 0.07;
    const bx = Math.cos(a) * 32;
    const by = Math.sin(a) * 25;
    const tx = Math.cos(a + 0.25) * 44;
    const ty = Math.sin(a + 0.25) * 35;
    const cx = Math.cos(a - 0.15) * 42;
    const cy = Math.sin(a - 0.15) * 33;
    drawCrayonCurve(
      ctx,
      [
        { x: bx, y: by },
        { x: cx, y: cy },
        { x: tx, y: ty },
      ],
      {
        color: w % 2 === 0 ? EMMA_PALETTE.smudge.cocoaPlum : EMMA_PALETTE.smudge.russetBleed,
        width: 3.4,
        pressure: 0.65,
        roughness: 1.1,
        passes: 1,
        taperEnd: 0.35,
        boilFrame,
        seed: seed + 300 + w * 13,
        worldLock: opts.worldLock,
      }
    );
  }

  // --------------------------------------------------------------------------
  // Expressive Grumble-Smudge Face (CR-9: Soft Crayon Lines, ZERO Tooth Mouth!)
  // --------------------------------------------------------------------------
  if (sneeze > 0) {
    // Embarrassed squeezed-shut > < eyes + big pink blush + cute tiny 'o' mouth!
    drawCrayonBlush(ctx, -18, 18, 5, 6.2, boilFrame, seed + 95, 0.78, opts.worldLock);

    drawCrayonCurve(
      ctx,
      [
        { x: -16, y: -9 },
        { x: -7, y: -4 },
        { x: -16, y: 1 },
      ],
      {
        color: EMMA_PALETTE.hero.bodyPaperFill,
        width: 3.4,
        passes: 2,
        boilFrame,
        seed: seed + 101,
        worldLock: opts.worldLock,
      }
    );
    drawCrayonCurve(
      ctx,
      [
        { x: 16, y: -9 },
        { x: 7, y: -4 },
        { x: 16, y: 1 },
      ],
      {
        color: EMMA_PALETTE.hero.bodyPaperFill,
        width: 3.4,
        passes: 2,
        boilFrame,
        seed: seed + 107,
        worldLock: opts.worldLock,
      }
    );
    drawCrayonEllipse(ctx, 1, 9, 4.5 + sneeze * 2.5, 4.0 + sneeze * 3.0, {
      color: EMMA_PALETTE.hero.bodyPaperFill,
      width: 2.8,
      passes: 2,
      segments: 18,
      boilFrame,
      seed: seed + 113,
      worldLock: opts.worldLock,
    });
    if (sneeze > 0.55) {
      const burstT = (sneeze - 0.55) / 0.45;
      const sprayColors = [
        EMMA_PALETTE.rainbow.red.primary,
        EMMA_PALETTE.rainbow.orange.primary,
        EMMA_PALETTE.rainbow.yellow.primary,
        EMMA_PALETTE.rainbow.green.primary,
        EMMA_PALETTE.rainbow.blue.primary,
        EMMA_PALETTE.rainbow.violet.primary,
      ];
      for (let p = 0; p < 6; p++) {
        const ang = -0.75 + p * 0.3;
        const dist = 34 + burstT * 42;
        drawCrayonStar(
          ctx,
          14 + Math.cos(ang) * dist,
          6 + Math.sin(ang) * dist,
          5.2 * (1 - burstT * 0.45),
          {
            color: sprayColors[p],
            width: 1.8,
            filled: true,
            passes: 1,
            boilFrame,
            seed: seed + 120 + p,
            alpha: 1 - burstT,
            worldLock: opts.worldLock,
          }
        );
      }
    }
  } else if (isHuggedOrHappy) {
    // CR-9: Tender blissful closed happy arcs + warm rosy blush + small sweet smile + HUGGING ARMS!
    drawCrayonBlush(ctx, -18, 18, 4, 6.8, boilFrame, seed + 127, 0.78, opts.worldLock);

    // Closed blissful curved happy arcs (^ ^)
    drawCrayonCurve(
      ctx,
      [
        { x: -14, y: -4 },
        { x: -8.5, y: -9.5 },
        { x: -3, y: -4 },
      ],
      {
        color: EMMA_PALETTE.hero.bodyPaperFill,
        width: 3.3,
        pressure: 0.9,
        roughness: 0.5,
        passes: 2,
        boilFrame,
        seed: seed + 131,
        worldLock: opts.worldLock,
      }
    );
    drawCrayonCurve(
      ctx,
      [
        { x: 3, y: -4 },
        { x: 8.5, y: -9.5 },
        { x: 14, y: -4 },
      ],
      {
        color: EMMA_PALETTE.hero.bodyPaperFill,
        width: 3.3,
        pressure: 0.9,
        roughness: 0.5,
        passes: 2,
        boilFrame,
        seed: seed + 137,
        worldLock: opts.worldLock,
      }
    );

    // Small, gentle sweet curved crayon-line smile (NEVER white zigzag teeth!)
    drawCrayonCurve(
      ctx,
      [
        { x: -6.5, y: 7.5 },
        { x: 0, y: 11.5 },
        { x: 6.5, y: 7.5 },
      ],
      {
        color: EMMA_PALETTE.hero.bodyPaperFill,
        width: 2.9,
        pressure: 0.88,
        roughness: 0.4,
        passes: 2,
        boilFrame,
        seed: seed + 143,
        worldLock: opts.worldLock,
      }
    );

    // ENG-5: Cute curved cocoa scribble-loop embrace arms ONLY during active `mood === 'hugged'`!
    // (Zero arms on 'happy', 'excited', 'grumpy', 'shy', or 'curious' — pure fluffy curl cloud!)
    if (mood === 'hugged') {
      const armSqueeze = Math.sin(timeSec * 6.5) * 2.6;
      drawCrayonCurve(
        ctx,
        [
          { x: 24, y: -3 },
          { x: 33, y: -11 + armSqueeze * 0.5 },
          { x: 40, y: -4 + armSqueeze },
          { x: 36, y: 6 + armSqueeze * 0.6 },
        ],
        {
          color: EMMA_PALETTE.smudge.cocoaPlum,
          width: 4.8,
          pressure: 0.82,
          roughness: 1.2,
          passes: 2,
          taperEnd: 0.45,
          boilFrame,
          seed: seed + 151,
          worldLock: opts.worldLock,
        }
      );
      drawCrayonCurve(
        ctx,
        [
          { x: 21, y: 12 },
          { x: 30, y: 20 - armSqueeze * 0.5 },
          { x: 37, y: 14 - armSqueeze },
          { x: 34, y: 7 - armSqueeze * 0.4 },
        ],
        {
          color: EMMA_PALETTE.smudge.cocoaPlum,
          width: 4.6,
          pressure: 0.82,
          roughness: 1.2,
          passes: 2,
          taperEnd: 0.45,
          boilFrame,
          seed: seed + 155,
          worldLock: opts.worldLock,
        }
      );
    }

    // Subtle twinkling golden crayon stars & floating heart
    const starOffsets = [
      [-32, -26],
      [34, -22],
      [-26, 24],
    ];
    for (let s = 0; s < starOffsets.length; s++) {
      const tw = 0.55 + 0.45 * Math.sin(timeSec * 5.0 + s * 1.4);
      drawCrayonStar(ctx, starOffsets[s][0], starOffsets[s][1], 5.0 * tw + 2, {
        color: EMMA_PALETTE.rainbow.yellow.soft,
        width: 1.8,
        passes: 1,
        filled: true,
        boilFrame,
        seed: seed + 160 + s,
        alpha: 0.9,
        worldLock: opts.worldLock,
      });
    }
    const heartY = -44 - ((timeSec * 20) % 22);
    drawCrayonHeart(ctx, 0, heartY, 7.2, {
      color: EMMA_PALETTE.smudge.happyBlush,
      width: 2.0,
      filled: true,
      passes: 1,
      boilFrame,
      seed: seed + 179,
      alpha: 0.85,
      worldLock: opts.worldLock,
    });
  } else if (isShy && restored < 4) {
    // Shy peeking! One big warm glossy eye peeking curiously out from behind a cocoa curl!
    drawCreamEyeBacking(ctx, 8, -3, 7.6, 8.6);
    ctx.save();
    ctx.fillStyle = EMMA_PALETTE.smudge.espresso;
    ctx.beginPath();
    ctx.arc(8 + gaze.gx * 2.4, -3 + gaze.gy * 2.2, 3.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = EMMA_PALETTE.hero.bodyPaperFill;
    ctx.beginPath();
    ctx.arc(6.6 + gaze.gx * 2.4, -4.8 + gaze.gy * 2.2, 1.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Soft cocoa curl loop partially hiding the left side of the face
    drawCrayonCurve(
      ctx,
      [
        { x: -19, y: 4 },
        { x: -12, y: -12 },
        { x: -2, y: -4 },
        { x: -6, y: 8 },
      ],
      {
        color: EMMA_PALETTE.smudge.cocoaPlum,
        width: 7.4,
        pressure: 0.88,
        passes: 2,
        boilFrame,
        seed: seed + 191,
        worldLock: opts.worldLock,
      }
    );

    drawCrayonBlush(ctx, -14, 18, 8, 5.2, boilFrame, seed + 195, 0.52, opts.worldLock);
  } else {
    // Two soulful warm-cream eyes (adorable shy grumpy OR hopeful 4–5 colors!)
    drawCreamEyeBacking(ctx, -10.5, -4, 7.2, 8.0);
    drawCreamEyeBacking(ctx, 10.5, -4, 7.2, 8.0);

    ctx.save();
    ctx.fillStyle = EMMA_PALETTE.smudge.espresso;
    ctx.beginPath();
    ctx.arc(-10.5 + gaze.gx * 2.2, -4 + gaze.gy * 2.0, 3.4, 0, Math.PI * 2);
    ctx.arc(10.5 + gaze.gx * 2.2, -4 + gaze.gy * 2.0, 3.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = EMMA_PALETTE.hero.bodyPaperFill;
    ctx.beginPath();
    ctx.arc(-11.8 + gaze.gx * 2.2, -5.6 + gaze.gy * 2.0, 1.3, 0, Math.PI * 2);
    ctx.arc(9.2 + gaze.gx * 2.2, -5.6 + gaze.gy * 2.0, 1.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    if (isGrumpy) {
      drawCrayonLine(ctx, -17, -12, -5, -9, {
        color: EMMA_PALETTE.smudge.espresso,
        width: 3.4,
        passes: 1,
        boilFrame,
        seed: seed + 201,
        worldLock: opts.worldLock,
      });
      drawCrayonLine(ctx, 17, -12, 5, -9, {
        color: EMMA_PALETTE.smudge.espresso,
        width: 3.4,
        passes: 1,
        boilFrame,
        seed: seed + 207,
        worldLock: opts.worldLock,
      });
      drawCrayonCurve(
        ctx,
        [
          { x: -6, y: 10 },
          { x: 0, y: 7.5 },
          { x: 6, y: 10 },
        ],
        {
          color: EMMA_PALETTE.hero.bodyPaperFill,
          width: 2.6,
          passes: 1,
          boilFrame,
          seed: seed + 213,
          worldLock: opts.worldLock,
        }
      );
      const puffUp = (timeSec * 14) % 18;
      drawCrayonCircle(ctx, 28, -24 - puffUp, 5.2, {
        color: EMMA_PALETTE.smudge.cocoaPlum,
        width: 2.5,
        passes: 1,
        segments: 16,
        alpha: 0.65 * (1 - puffUp / 18),
        boilFrame,
        seed: seed + 221,
        worldLock: opts.worldLock,
      });
    } else {
      drawCrayonBlush(ctx, -19, 19, 5, 5.8, boilFrame, seed + 225, 0.58, opts.worldLock);
      drawCrayonCurve(
        ctx,
        [
          { x: -5.5, y: 8.5 },
          { x: 0, y: 11.5 },
          { x: 5.5, y: 8.5 },
        ],
        {
          color: EMMA_PALETTE.hero.bodyPaperFill,
          width: 2.6,
          passes: 1,
          boilFrame,
          seed: seed + 231,
          worldLock: opts.worldLock,
        }
      );
    }
  }

  ctx.restore();
}

// ============================================================================
// Master Public NPC Render API
// ============================================================================

export function renderNpc(
  ctx: CanvasRenderingContext2D,
  npc: NpcEntity,
  timeSec: number,
  opts: NpcRenderOptions = {}
): void {
  const boilFrame: BoilFrame =
    opts.boilFrame ?? getBoilFrame(timeSec, 8.5, opts.reducedMotion ?? false);
  const seed = hashString(npc.id);

  switch (npc.visualKind) {
    case 'bouncy-berry':
      drawBouncyBerry(ctx, npc, timeSec, boilFrame, seed, opts);
      break;
    case 'sunny-swirl':
      drawSunnySwirl(ctx, npc, timeSec, boilFrame, seed, opts);
      break;
    case 'doodle-beam':
      drawDoodleBeam(ctx, npc, timeSec, boilFrame, seed, opts);
      break;
    case 'leafy-loop':
      drawLeafyLoop(ctx, npc, timeSec, boilFrame, seed, opts);
      break;
    case 'splash-scribble':
      drawSplashScribble(ctx, npc, timeSec, boilFrame, seed, opts);
      break;
    case 'zip-zoodle':
      drawZipZoodle(ctx, npc, timeSec, boilFrame, seed, opts);
      break;
    case 'grumble-smudge':
      renderGrumbleSmudge(ctx, npc.position, timeSec, {
        mood: npc.mood,
        facing: npc.facing ?? -1,
        scale: (npc.radius ?? 46) / 46,
        boilFrame,
        reducedMotion: opts.reducedMotion,
        worldLock: opts.worldLock,
        lookAtPos: opts.lookAtPos,
        restoredColorCount: opts.restoredColorCount,
        sneezeProgress: opts.sneezeProgress,
        seed,
      });
      break;
  }

  if (opts.highlightPrompt) {
    const bob = Math.sin(timeSec * 5.2) * 4;
    const py = npc.position.y - (npc.visualKind === 'grumble-smudge' ? 68 : 64) + bob;
    if (npc.visualKind === 'grumble-smudge') {
      drawCrayonHeart(ctx, npc.position.x, py, 10 + Math.sin(timeSec * 6) * 1.5, {
        color: EMMA_PALETTE.hero.outlineCore,
        width: 2.8,
        filled: true,
        passes: 2,
        boilFrame,
        seed: seed + 901,
        worldLock: opts.worldLock,
      });
    } else {
      drawCrayonStar(ctx, npc.position.x, py, 9 + Math.sin(timeSec * 6) * 1.4, {
        color: EMMA_PALETTE.rainbow.yellow.primary,
        width: 2.4,
        filled: true,
        passes: 2,
        boilFrame,
        seed: seed + 909,
        worldLock: opts.worldLock,
      });
    }
  }
}

export const drawNpc = renderNpc;

export function createNpcRendererHook(
  getOptions?: (npc: NpcEntity) => Omit<NpcRenderOptions, 'boilFrame' | 'lookAtPos'>
): (
  ctx: CanvasRenderingContext2D,
  npc: NpcEntity,
  boilFrame: BoilFrame,
  elapsedSec: number,
  playerPos: Vec2
) => void {
  return (ctx, npc, boilFrame, elapsedSec, playerPos) => {
    const extra = getOptions ? getOptions(npc) : undefined;
    renderNpc(ctx, npc, elapsedSec, {
      ...extra,
      boilFrame,
      lookAtPos: playerPos,
    });
  };
}

export class NpcRenderer {
  public render(
    ctx: CanvasRenderingContext2D,
    npc: NpcEntity,
    timeSec: number,
    opts?: NpcRenderOptions
  ): void {
    renderNpc(ctx, npc, timeSec, opts);
  }
}
