/**
 * Wax-Crayon & Oil-Pastel 2D Procedural Rendering Primitives
 *
 * Implements Emma's authentic physical drawing medium on HTML5 Canvas 2D:
 * - Calibrated EMMA_PALETTE + SPEC-1 EMMA_PALETTE.hero (WCAG >= 3:1 verified contrast tier)
 * - Deterministic 8.5fps 3-frame hand-drawn line boil decoupled from 60fps physics
 * - High-contrast cold-press paper-tooth CanvasPatterns (0.72 / 0.50 / 0.28 tooth punch)
 *   with clustered 1.5-3.2px paper valleys visible crisply at 1x CSS scale
 * - Variable-width ragged crayon ribbons (+-18% hand pressure noise, 0.65-1.0px edge crumble,
 *   35% feathered dry-tail taper, INSIDE-core multiply impasto buildup — zero highlighter ghosts!)
 * - Authentic Emma serpentine scribble fills (CR-2) with visible cream row gaps & escaping wisps
 * - Primitives: drawCrayonLine, drawCrayonCurve, drawCrayonCircle, drawCrayonEllipse,
 *   drawCrayonFill, drawZigzagBolt, drawSpiralSun, drawCrayonStar, drawCrayonHeart
 */

import type { DoodleColor, RainbowColor, Vec2 } from '../types/game.ts';

// ============================================================================
// Calibrated Palette (Directly Extracted & White-Balanced from Emma's Drawings)
// ============================================================================

export const EMMA_PALETTE = {
  paper: {
    cream: '#FBF6EC',
    toothShadow: '#ECE3D2',
    deckle: '#DFD3BE',
    graphite: '#8C837A',
    graphiteWash: '#D9D2C7',
  },
  wigglebean: {
    pinkOutline: '#E59DBB',
    pinkDeep: '#D4789F',
    indigoTummy: '#6764AA',
    indigoTummyDeep: '#4B4687',
    indigoLegs: '#8683BF',
    emeraldSprout: '#52A583',
    emeraldGlow: '#7BC8A4',
    hairCharcoal: '#595148',
  },
  /**
   * SPEC-1 Hero Pressure Tier (WCAG-verified >= 3.0:1 across all 7 biome skies & midgrounds).
   * Live gameplay Wigglebean rendering uses opaque warm cream interior + crisp core stroke
   * with subtle dusty-rose feathering so Emma's hero pops effortlessly on every hill.
   */
  hero: {
    bodyPaperFill: '#FFFBF3',
    outlineCore: '#B4527F',
    outlineFeather: '#E59DBB',
    legsCore: '#5E58A0',
    legsTipFeather: '#8683BF',
    hairCharcoal: '#3F3A35',
    tummyBase: '#6764AA',
    tummyDeep: '#4B4687',
    emeraldSprout: '#52A583',
    emeraldGlow: '#7BC8A4',
    paperLiftShadow: 'rgba(90, 60, 50, 0.16)',
  },
  rainbow: {
    red:    { primary: '#ED4432', deep: '#C82B1E', soft: '#F9A89B' },
    orange: { primary: '#FDA62D', deep: '#B95B3D', soft: '#F98E6F', terracotta: '#DF825F' },
    yellow: { primary: '#FDE753', deep: '#E5B82E', soft: '#FFE979' },
    green:  { primary: '#44A47D', deep: '#2A7A59', soft: '#6DC48E' },
    blue:   { primary: '#49ADB9', deep: '#2D6F8E', soft: '#4A98C9' },
    violet: { primary: '#7583CD', deep: '#6F5CC2', soft: '#FAAFD5', magenta: '#F07FB7' },
  },
  smudge: {
    cocoaPlum: '#624C4A',
    espresso: '#453335',
    russetBleed: '#8E4A42',
    happyBlush: '#E98EA8',
  },
} as const;

// ============================================================================
// Deterministic Seeding & 3-Frame Line Boil (8.5 FPS over 60 FPS Physics)
// ============================================================================

export type BoilFrame = 0 | 1 | 2;

export function hash32(a: number, b = 0, c = 0): number {
  let h = 2166136261 >>> 0;
  h = Math.imul(h ^ (a | 0), 16777619) >>> 0;
  h = Math.imul(h ^ (b | 0), 16777619) >>> 0;
  h = Math.imul(h ^ (c | 0), 16777619) >>> 0;
  h ^= h >>> 13;
  h = Math.imul(h, 1274126177) >>> 0;
  return (h ^ (h >>> 16)) >>> 0;
}

export function hashString(str: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function getBoilFrame(
  elapsedSec: number,
  fps = 8.5,
  reducedMotion = false,
): BoilFrame {
  if (reducedMotion || fps <= 0) return 0;
  return (Math.floor(elapsedSec * fps) % 3) as BoilFrame;
}

// ============================================================================
// Color Resolution & Yellow-on-Cream Contrast Helper
// ============================================================================

export interface ResolvedCrayonColor {
  primary: string;
  deep: string;
  soft: string;
  needsContrastBack: boolean;
}

function darkenHex(hex: string, factor = 0.78): string {
  const m = /^#([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  const r = Math.max(0, Math.min(255, Math.round(((n >> 16) & 255) * factor)));
  const g = Math.max(0, Math.min(255, Math.round(((n >> 8) & 255) * factor)));
  const b = Math.max(0, Math.min(255, Math.round((n & 255) * factor)));
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1).toUpperCase()}`;
}

export function resolveDoodleColor(color: DoodleColor | string): ResolvedCrayonColor {
  switch (color) {
    case 'red':
      return { ...EMMA_PALETTE.rainbow.red, needsContrastBack: false };
    case 'orange':
      return {
        primary: EMMA_PALETTE.rainbow.orange.primary,
        deep: EMMA_PALETTE.rainbow.orange.deep,
        soft: EMMA_PALETTE.rainbow.orange.soft,
        needsContrastBack: false,
      };
    case 'yellow':
    case 'gold':
      return { ...EMMA_PALETTE.rainbow.yellow, needsContrastBack: true };
    case 'green':
      return { ...EMMA_PALETTE.rainbow.green, needsContrastBack: false };
    case 'blue':
      return { ...EMMA_PALETTE.rainbow.blue, needsContrastBack: false };
    case 'violet':
      return {
        primary: EMMA_PALETTE.rainbow.violet.primary,
        deep: EMMA_PALETTE.rainbow.violet.deep,
        soft: EMMA_PALETTE.rainbow.violet.soft,
        needsContrastBack: false,
      };
    case 'pink':
      return {
        primary: EMMA_PALETTE.hero.outlineCore,
        deep: darkenHex(EMMA_PALETTE.hero.outlineCore, 0.78),
        soft: EMMA_PALETTE.hero.outlineFeather,
        needsContrastBack: false,
      };
    case 'smudge':
      return {
        primary: EMMA_PALETTE.smudge.cocoaPlum,
        deep: EMMA_PALETTE.smudge.espresso,
        soft: EMMA_PALETTE.smudge.russetBleed,
        needsContrastBack: false,
      };
    default: {
      const upper = color.toUpperCase();
      const isBrightYellow =
        upper === '#FDE753' ||
        upper === '#FFE979' ||
        upper === '#F2C938' ||
        upper === '#FDF5CC';
      return {
        primary: color,
        deep: isBrightYellow ? EMMA_PALETTE.rainbow.yellow.deep : darkenHex(color, 0.78),
        soft: color,
        needsContrastBack: isBrightYellow,
      };
    }
  }
}

export function getRainbowHex(color: RainbowColor): string {
  return EMMA_PALETTE.rainbow[color].primary;
}

// ============================================================================
// Paper-Tooth Texture & Pattern/Stamp Bank (CR-1 High-Contrast Cold-Press Grain)
// ============================================================================

type DensityBucket = 'light' | 'mid' | 'heavy';

const TOOTH_SIZE = 128;
const PATTERN_CACHE_MAX = 160;
const STAMP_CACHE_MAX = 64;

let paperToothCanvas: HTMLCanvasElement | null = null;
let toothHoleMaskCanvas: HTMLCanvasElement | null = null;
const patternCache = new Map<string, CanvasPattern>();
const patternTransformState = new WeakMap<CanvasPattern, string>();
const stampCache = new Map<string, HTMLCanvasElement[]>();

// Reusable scratch buffers for traceRaggedRibbon (zero per-stroke TypedArray GC!)
let scratchCap = 128;
let scratchLeftX = new Float32Array(scratchCap);
let scratchLeftY = new Float32Array(scratchCap);
let scratchRightX = new Float32Array(scratchCap);
let scratchRightY = new Float32Array(scratchCap);

function ensureRibbonScratch(len: number): void {
  if (len <= scratchCap) return;
  scratchCap = Math.max(len, scratchCap * 2);
  scratchLeftX = new Float32Array(scratchCap);
  scratchLeftY = new Float32Array(scratchCap);
  scratchRightX = new Float32Array(scratchCap);
  scratchRightY = new Float32Array(scratchCap);
}

function createOffscreenCanvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

/** Smoothly tileable 2-octave value noise + clustered cold-press cotton valleys */
function buildProceduralPaperTooth(): HTMLCanvasElement {
  const size = TOOTH_SIZE;
  const c = createOffscreenCanvas(size, size);
  const ctx = c.getContext('2d');
  if (!ctx) return c;

  const img = ctx.createImageData(size, size);
  const d = img.data;

  const coarseN = 20;
  const fineN = 48;
  const coarse = new Float32Array(coarseN * coarseN);
  const fine = new Float32Array(fineN * fineN);
  const rng = mulberry32(0x454d4d41); // 'EMMA'
  for (let i = 0; i < coarse.length; i++) coarse[i] = rng();
  for (let i = 0; i < fine.length; i++) fine[i] = rng();

  const sampleGrid = (grid: Float32Array, n: number, u: number, v: number): number => {
    const gx = u * n;
    const gy = v * n;
    const x0 = Math.floor(gx) % n;
    const y0 = Math.floor(gy) % n;
    const x1 = (x0 + 1) % n;
    const y1 = (y0 + 1) % n;
    const fx = gx - Math.floor(gx);
    const fy = gy - Math.floor(gy);
    const sx = fx * fx * (3 - 2 * fx);
    const sy = fy * fy * (3 - 2 * fy);
    const a = grid[y0 * n + x0];
    const b = grid[y0 * n + x1];
    const cc = grid[y1 * n + x0];
    const dd = grid[y1 * n + x1];
    return a + (b - a) * sx + (cc - a) * sy + (a - b - cc + dd) * sx * sy;
  };

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const n1 = sampleGrid(coarse, coarseN, u, v);
      const n2 = sampleGrid(fine, fineN, u, v);
      const fiber = 0.5 + 0.5 * Math.sin((u * 10 + v * 3) * Math.PI * 2) * 0.35;
      const speck = rng();
      const val = n1 * 0.36 + n2 * 0.44 + fiber * 0.08 + speck * 0.12;
      const lum = Math.round(186 + val * 69);
      const idx = (y * size + x) * 4;
      d[idx] = Math.min(255, lum + 3);
      d[idx + 1] = Math.min(255, lum + 1);
      d[idx + 2] = Math.max(175, lum - 5);
      d[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

/**
 * CR-1: Builds a crisp, contrast-stretched alpha pore-punch mask from cold-press paper.
 * Uses local luminance percentiles so real bright paper-grain.png produces unmistakable
 * 1.5-3.2px recessed paper valleys that skip wax cleanly at 1x CSS resolution!
 */
function buildToothHoleMask(source: HTMLCanvasElement): HTMLCanvasElement {
  const size = TOOTH_SIZE;
  const mask = createOffscreenCanvas(size, size);
  const ctx = mask.getContext('2d');
  if (!ctx) return mask;

  ctx.drawImage(source, 0, 0, size, size);
  const img = ctx.getImageData(0, 0, size, size);
  const d = img.data;
  const pixelCount = size * size;
  const lums = new Float32Array(pixelCount);

  let mean = 0;
  for (let i = 0; i < pixelCount; i++) {
    const o = i * 4;
    const l = (d[o] * 0.3 + d[o + 1] * 0.59 + d[o + 2] * 0.11) / 255;
    lums[i] = l;
    mean += l;
  }
  mean /= pixelCount;

  let variance = 0;
  for (let i = 0; i < pixelCount; i++) {
    const diff = lums[i] - mean;
    variance += diff * diff;
  }
  const std = Math.max(0.012, Math.sqrt(variance / pixelCount));

  for (let i = 0; i < pixelCount; i++) {
    // Z-score below mean = paper valley! Sigmoid-like steep threshold creates crisp wax-skip pores.
    const z = (mean - lums[i]) / std;
    let pore = 0;
    if (z > 0.12) {
      pore = Math.min(1, (z - 0.12) / 1.35);
      // Sharpen valleys slightly so cream paper reads crisply at 1x instead of muddy gray wash
      pore = pore * pore * (3 - 2 * pore);
    }
    const o = i * 4;
    d[o] = 0;
    d[o + 1] = 0;
    d[o + 2] = 0;
    d[o + 3] = Math.round(pore * 255);
  }
  ctx.putImageData(img, 0, 0);

  // Add subtle 1.5-2.8px clustered organic cotton-tooth pits so grain reads cleanly at 1x
  const rng = mulberry32(0xC8A409);
  ctx.fillStyle = '#000';
  for (let i = 0; i < 165; i++) {
    const px = rng() * size;
    const py = rng() * size;
    const rx = 0.9 + rng() * 1.65;
    const ry = 0.7 + rng() * 1.25;
    ctx.globalAlpha = 0.55 + rng() * 0.45;
    ctx.beginPath();
    ctx.ellipse(px, py, rx, ry, rng() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  return mask;
}

export function getPaperToothCanvas(): HTMLCanvasElement {
  if (!paperToothCanvas) {
    paperToothCanvas = buildProceduralPaperTooth();
    toothHoleMaskCanvas = buildToothHoleMask(paperToothCanvas);
  }
  return paperToothCanvas;
}

function getToothHoleMask(): HTMLCanvasElement {
  if (!toothHoleMaskCanvas) {
    getPaperToothCanvas();
  }
  return toothHoleMaskCanvas!;
}

/**
 * Called by PaperSurface once /rainbow-sketchbook/assets/art/paper-grain.png finishes decoding.
 * Upgrades all crayon stroke patterns to use Emma's real cold-press grain seamlessly.
 */
export function setPaperToothSource(
  img: HTMLImageElement | HTMLCanvasElement | ImageBitmap,
): void {
  const c = createOffscreenCanvas(TOOTH_SIZE, TOOTH_SIZE);
  const ctx = c.getContext('2d');
  if (!ctx) return;
  ctx.drawImage(img, 0, 0, 256, 256, 0, 0, TOOTH_SIZE, TOOTH_SIZE);
  paperToothCanvas = c;
  toothHoleMaskCanvas = buildToothHoleMask(c);
  patternCache.clear();
  stampCache.clear();
}

function getDensityBucket(pressure: number): DensityBucket {
  if (pressure < 0.48) return 'light';
  if (pressure < 0.8) return 'mid';
  return 'heavy';
}

/**
 * CR-1: Strong, unmistakably tactile wax-on-tooth pattern cache.
 * Tooth punch levels: light 0.72 / mid 0.50 / heavy 0.28 + crisp dry-wax skip flecks.
 */
function getCrayonPattern(
  ctx: CanvasRenderingContext2D,
  color: string,
  bucket: DensityBucket,
  worldLock?: Vec2,
): CanvasPattern | string {
  const key = `${color}|${bucket}`;
  let pat = patternCache.get(key);

  if (!pat) {
    if (patternCache.size >= PATTERN_CACHE_MAX) {
      patternCache.clear();
    }
    const tile = createOffscreenCanvas(TOOTH_SIZE, TOOTH_SIZE);
    const tctx = tile.getContext('2d');
    if (!tctx) return color;

    tctx.fillStyle = color;
    tctx.fillRect(0, 0, TOOTH_SIZE, TOOTH_SIZE);

    // Subtract crisp recessed paper tooth valleys so warm cream peeks visibly at 1x!
    tctx.globalCompositeOperation = 'destination-out';
    tctx.globalAlpha = bucket === 'light' ? 0.72 : bucket === 'mid' ? 0.5 : 0.28;
    tctx.drawImage(getToothHoleMask(), 0, 0);

    // Punch crisp 1.4-2.6px clustered dry-skip pores so 1x strokes read unmistakably waxy
    const rng = mulberry32(hashString(key));
    const poreCount = bucket === 'light' ? 190 : bucket === 'mid' ? 115 : 54;
    tctx.fillStyle = '#000';
    for (let i = 0; i < poreCount; i++) {
      tctx.globalAlpha = bucket === 'light' ? 0.72 + rng() * 0.28 : 0.52 + rng() * 0.44;
      const px = rng() * TOOTH_SIZE;
      const py = rng() * TOOTH_SIZE;
      const rx = 0.9 + rng() * 1.5;
      const ry = 0.65 + rng() * 1.15;
      tctx.beginPath();
      tctx.ellipse(px, py, rx, ry, rng() * Math.PI, 0, Math.PI * 2);
      tctx.fill();
    }
    tctx.globalCompositeOperation = 'source-over';
    tctx.globalAlpha = 1;

    const created = ctx.createPattern(tile, 'repeat');
    if (!created) return color;
    pat = created;
    patternCache.set(key, pat);
  }

  // PERF-1: Only call pat.setTransform when integer camera lock actually changes
  // (avoids 100+ DOMMatrix allocations & Skia shader invalidation flushes per frame!)
  if (typeof pat.setTransform === 'function' && typeof DOMMatrix !== 'undefined') {
    const tx = worldLock ? Math.round(-worldLock.x) & 127 : 0;
    const ty = worldLock ? Math.round(-worldLock.y) & 127 : 0;
    const tKey = `${tx},${ty}`;
    if (patternTransformState.get(pat) !== tKey) {
      pat.setTransform(tx === 0 && ty === 0 ? new DOMMatrix() : new DOMMatrix().translate(tx, ty));
      patternTransformState.set(pat, tKey);
    }
  }

  return pat;
}

/** Pre-baked irregular organic wax dab stamps (4 variants per color) */
export function getWaxStamps(color: string): HTMLCanvasElement[] {
  let variants = stampCache.get(color);
  if (variants) return variants;

  if (stampCache.size >= STAMP_CACHE_MAX) {
    stampCache.clear();
  }

  variants = [];
  const size = 28;
  const half = size / 2;
  const mask = getToothHoleMask();

  for (let v = 0; v < 4; v++) {
    const c = createOffscreenCanvas(size, size);
    const sctx = c.getContext('2d');
    if (!sctx) {
      variants.push(c);
      continue;
    }
    const rng = mulberry32(hashString(color) ^ (v * 97813));
    sctx.fillStyle = color;
    sctx.beginPath();
    const verts = 14;
    for (let i = 0; i < verts; i++) {
      const a = (i / verts) * Math.PI * 2;
      const r = (half - 2.5) * (0.72 + rng() * 0.28);
      const x = half + Math.cos(a) * r;
      const y = half + Math.sin(a) * r;
      if (i === 0) sctx.moveTo(x, y);
      else sctx.lineTo(x, y);
    }
    sctx.closePath();
    sctx.fill();

    sctx.globalCompositeOperation = 'destination-out';
    sctx.globalAlpha = 0.58;
    sctx.drawImage(mask, (v * 31) % 90, (v * 19) % 90, size, size, 0, 0, size, size);
    sctx.globalCompositeOperation = 'source-over';
    sctx.globalAlpha = 1;
    variants.push(c);
  }

  stampCache.set(color, variants);
  return variants;
}

// ============================================================================
// Primitive Options Contracts
// ============================================================================

export interface CrayonStrokeOptions {
  color: string;
  width: number;
  /** 0.2 (dry whisper) .. 1.0 (heavy oil pastel impasto). Default: 0.72 */
  pressure?: number;
  /** Perpendicular jitter / ragged wax edge roughness in px. Default: 1.0 */
  roughness?: number;
  /** Number of layered wax passes (2 default = core + inner multiply impasto; 3 adds sheen/edge grain). */
  passes?: 1 | 2 | 3;
  /** Entry shoulder width multiplier. Default: 1.04 */
  taperStart?: number;
  /** CR-1: Dry-tail width multiplier at stroke end. Default: 0.35 (tapers cleanly to 35% width!) */
  taperEnd?: number;
  /** Deterministic 3-frame boil index (0 | 1 | 2). Default: 0 */
  boilFrame?: BoilFrame;
  /** Stable deterministic seed per object/stroke. Default: 1 */
  seed?: number;
  /** Overlap blend mode for inner impasto pass. Default: 'multiply' */
  blendMode?: 'source-over' | 'multiply';
  /** Adds subtle warm room-light specular wax highlight ridge. Default: false */
  waxSheen?: boolean;
  /** Camera world offset to anchor paper tooth to physical sketchbook coordinates. */
  worldLock?: Vec2;
  /** Close curve back to first point. Default: false */
  closed?: boolean;
  /** Overall opacity multiplier (0..1). Default: 1 */
  alpha?: number;
  /** Auto warm-honey backing when bright yellow is drawn over cream paper. Default: true */
  autoContrastBack?: boolean;
}

export interface CrayonCircleOptions extends CrayonStrokeOptions {
  /** Optional scribbled crayon interior fill color (omit for unfilled outline!) */
  fillColor?: string;
  fillDeepColor?: string;
  fillPressure?: number;
  /** Number of contour vertices around the ellipse. Default: 28 (smooth, never faceted!) */
  segments?: number;
}

export interface CrayonFillOptions {
  color: string;
  deepColor?: string;
  /** Scribble crayon stroke width; CR-2 default 4.5 for clear cream gaps */
  strokeWidth?: number;
  /** Spacing between back-and-forth scribble rows; CR-2 default 5.2 */
  spacing?: number;
  /** Primary hand-scribble slant in degrees. Default: -14 (natural right-hand wrist stroke) */
  angleDeg?: number;
  pressure?: number;
  /** Joyful slight scribble bleed past boundary in px. Default: 2.4 */
  edgeOverhang?: number;
  /** CR-2: Number of playful dry-tail wisps escaping past the trailing edge. Default: 3 */
  escapingWisps?: number;
  /** Optional faint pastel under-wash (default 0 so crisp cream paper gaps breathe between rows!) */
  baseWashAlpha?: number;
  boilFrame?: BoilFrame;
  seed?: number;
  alpha?: number;
  worldLock?: Vec2;
}

export interface ZigzagBoltOptions {
  color?: string;
  accentColor?: string;
  width?: number;
  amplitude?: number;
  wavelength?: number;
  /** Adds Emma's signature exuberant looping overshoots on every 3rd peak. Default: true */
  overshootLoops?: boolean;
  /** Animated phase (seconds) for crackling traveling shimmer ribbon */
  energyPhase?: number;
  boilFrame?: BoilFrame;
  seed?: number;
  alpha?: number;
  worldLock?: Vec2;
}

export interface SpiralSunOptions {
  color?: string;
  deepColor?: string;
  loopColor?: string;
  /** Default: 2.5 turns (matches Emma's Drawing 2 spiral!) */
  turns?: number;
  strokeWidth?: number;
  /** Gentle rotation angle in radians */
  rotation?: number;
  /** Includes Emma's twin asymmetrical hanging yellow sun-loop rays. Default: true */
  includeHangingLoops?: boolean;
  /** 0..1 pulsing warm ochre paper glow behind spiral. Default: 0.65 */
  glowIntensity?: number;
  /** Continuous elapsed seconds for hanging loop sway */
  timeSec?: number;
  boilFrame?: BoilFrame;
  seed?: number;
  worldLock?: Vec2;
}

// ============================================================================
// Internal Variable-Width Ragged Crayon Ribbon Builder (CR-1 Core Engine!)
// ============================================================================

interface SampledRibbonPoint {
  x: number;
  y: number;
  nx: number;
  ny: number;
  t: number;
  dist: number;
}

/**
 * Smoothly resamples a polyline along midpoint quadratic splines at ~spacing px intervals
 * so variable-width crayon ribbons are curved, never faceted, and carry crisp ragged tooth edges.
 */
function densifyCurve(
  pts: readonly Vec2[],
  closed: boolean,
  spacing = 6.5,
  maxSamples = 56,
): SampledRibbonPoint[] {
  const n = pts.length;
  if (n < 2) return [];

  // PERF-1: Cap worst-case polygon subdivision density on huge serpentine fills / splines
  // while preserving crisp detail on compact character curves!
  let approxTotalLen = 0;
  for (let i = 1; i < n; i++) {
    approxTotalLen += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
  }
  const effectiveSpacing = Math.max(spacing, approxTotalLen / Math.max(12, maxSamples));

  const dense: Vec2[] = [];

  const pushQuad = (ax: number, ay: number, cx: number, cy: number, bx: number, by: number) => {
    const approxLen = Math.hypot(cx - ax, cy - ay) + Math.hypot(bx - cx, by - cy);
    const steps = Math.max(1, Math.min(6, Math.ceil(approxLen / effectiveSpacing)));
    for (let s = 1; s <= steps; s++) {
      const u = s / steps;
      const inv = 1 - u;
      dense.push({
        x: inv * inv * ax + 2 * inv * u * cx + u * u * bx,
        y: inv * inv * ay + 2 * inv * u * cy + u * u * by,
      });
    }
  };

  if (closed && n >= 3) {
    const startX = (pts[n - 1].x + pts[0].x) * 0.5;
    const startY = (pts[n - 1].y + pts[0].y) * 0.5;
    dense.push({ x: startX, y: startY });
    let prevX = startX;
    let prevY = startY;
    for (let i = 0; i < n; i++) {
      const next = pts[(i + 1) % n];
      const midX = (pts[i].x + next.x) * 0.5;
      const midY = (pts[i].y + next.y) * 0.5;
      pushQuad(prevX, prevY, pts[i].x, pts[i].y, midX, midY);
      prevX = midX;
      prevY = midY;
    }
  } else {
    dense.push(pts[0]);
    if (n === 2) {
      const len = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const steps = Math.max(2, Math.min(14, Math.ceil(len / effectiveSpacing)));
      for (let s = 1; s <= steps; s++) {
        const u = s / steps;
        dense.push({
          x: pts[0].x + (pts[1].x - pts[0].x) * u,
          y: pts[0].y + (pts[1].y - pts[0].y) * u,
        });
      }
    } else {
      let prevX = pts[0].x;
      let prevY = pts[0].y;
      for (let i = 1; i < n - 1; i++) {
        const midX = (pts[i].x + pts[i + 1].x) * 0.5;
        const midY = (pts[i].y + pts[i + 1].y) * 0.5;
        pushQuad(prevX, prevY, pts[i].x, pts[i].y, midX, midY);
        prevX = midX;
        prevY = midY;
      }
      const last = pts[n - 1];
      const tailLen = Math.hypot(last.x - prevX, last.y - prevY);
      const tailSteps = Math.max(1, Math.min(6, Math.ceil(tailLen / effectiveSpacing)));
      for (let s = 1; s <= tailSteps; s++) {
        const u = s / tailSteps;
        dense.push({ x: prevX + (last.x - prevX) * u, y: prevY + (last.y - prevY) * u });
      }
    }
  }

  // Compute cumulative arc length & smooth unit normals
  const count = dense.length;
  const dists = new Float32Array(count);
  let totalLen = 0;
  for (let i = 1; i < count; i++) {
    totalLen += Math.hypot(dense[i].x - dense[i - 1].x, dense[i].y - dense[i - 1].y);
    dists[i] = totalLen;
  }
  if (totalLen < 0.01) return [];

  const out: SampledRibbonPoint[] = new Array(count);
  for (let i = 0; i < count; i++) {
    const prev = i === 0 ? (closed ? dense[count - 2] : dense[0]) : dense[i - 1];
    const next = i === count - 1 ? (closed ? dense[1] : dense[count - 1]) : dense[i + 1];
    const tx = next.x - prev.x;
    const ty = next.y - prev.y;
    const tlen = Math.hypot(tx, ty) || 1;
    out[i] = {
      x: dense[i].x,
      y: dense[i].y,
      nx: -ty / tlen,
      ny: tx / tlen,
      t: dists[i] / totalLen,
      dist: dists[i],
    };
  }
  return out;
}

/**
 * Traces a ragged, variable-width crayon ribbon polygon between [startIdx, endIdx]
 * with +-18% pressure modulation, 0.65-1.0px perpendicular edge crumble, and dry-tail taper!
 */
function traceRaggedRibbon(
  ctx: CanvasRenderingContext2D,
  samples: readonly SampledRibbonPoint[],
  baseHalfWidth: number,
  closed: boolean,
  taperStart: number,
  taperEnd: number,
  edgeJitter: number,
  rng: () => number,
  phase1: number,
  phase2: number,
  startIdx = 0,
  endIdx = samples.length - 1,
): void {
  const len = endIdx - startIdx + 1;
  if (len < 2) return;

  ensureRibbonScratch(len);
  const leftX = scratchLeftX;
  const leftY = scratchLeftY;
  const rightX = scratchRightX;
  const rightY = scratchRightY;

  for (let k = 0; k < len; k++) {
    const s = samples[startIdx + k];
    const t = s.t;

    // CR-1: +-18% low-frequency pressure-width variation (periodic if closed!)
    const pressureWave = closed
      ? 1 + 0.13 * Math.sin(t * Math.PI * 4 + phase1) + 0.06 * Math.sin(t * Math.PI * 6 + phase2)
      : 1 + 0.13 * Math.sin(s.dist * 0.11 + phase1) + 0.06 * Math.sin(s.dist * 0.27 + phase2);

    // Taper profile: blunt organic entry -> expressive body -> 35% feathered dry tail!
    let taper = 1;
    if (!closed) {
      if (t < 0.09) {
        const u = t / 0.09;
        taper = 0.82 + (taperStart - 0.82) * Math.sin(u * Math.PI * 0.5);
      } else if (t > 0.58) {
        const u = (t - 0.58) / 0.42;
        const ease = u * u * (3 - 2 * u);
        taper = 1 + (taperEnd - 1) * ease;
      }
    }

    const hw = Math.max(0.55, baseHalfWidth * pressureWave * taper);

    // CR-1: High-frequency independent left/right perpendicular wax edge crumble (0.65-1.0px)
    const jScale = Math.min(edgeJitter, hw * 0.65);
    const lNoise = (rng() - 0.5) * 2 * jScale;
    const rNoise = (rng() - 0.5) * 2 * jScale;
    // Occasional tiny dry-edge bite along rough wax boundary
    const lBite = rng() > 0.84 ? -jScale * 0.65 : 0;
    const rBite = rng() > 0.84 ? -jScale * 0.65 : 0;

    const lOff = Math.max(0.25, hw + lNoise + lBite);
    const rOff = Math.max(0.25, hw + rNoise + rBite);

    leftX[k] = s.x + s.nx * lOff;
    leftY[k] = s.y + s.ny * lOff;
    rightX[k] = s.x - s.nx * rOff;
    rightY[k] = s.y - s.ny * rOff;
  }

  ctx.beginPath();
  ctx.moveTo(leftX[0], leftY[0]);
  for (let k = 1; k < len; k++) {
    ctx.lineTo(leftX[k], leftY[k]);
  }
  // Slightly tapered chisel/feathered tip cap (never a fat semicircular marker blob!)
  if (!closed) {
    const tip = samples[endIdx];
    const prev = samples[Math.max(startIdx, endIdx - 1)];
    const tdx = tip.x - prev.x;
    const tdy = tip.y - prev.y;
    const tlen = Math.hypot(tdx, tdy) || 1;
    const tipExt = Math.max(0.8, baseHalfWidth * taperEnd * 0.85);
    ctx.lineTo(tip.x + (tdx / tlen) * tipExt, tip.y + (tdy / tlen) * tipExt);
  }
  for (let k = len - 1; k >= 0; k--) {
    ctx.lineTo(rightX[k], rightY[k]);
  }
  if (!closed) {
    const start = samples[startIdx];
    const next = samples[Math.min(endIdx, startIdx + 1)];
    const sdx = start.x - next.x;
    const sdy = start.y - next.y;
    const slen = Math.hypot(sdx, sdy) || 1;
    const startExt = Math.max(0.8, baseHalfWidth * 0.55);
    ctx.lineTo(start.x + (sdx / slen) * startExt, start.y + (sdy / slen) * startExt);
  }
  ctx.closePath();
}

// ============================================================================
// Primitive 1: drawCrayonLine
// ============================================================================

export function drawCrayonLine(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  opts: CrayonStrokeOptions,
): void {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  if (len < 0.25) return;

  const roughness = opts.roughness ?? 1.0;
  const seed = hash32(opts.seed ?? 17, opts.boilFrame ?? 0, 101);
  const rng = mulberry32(seed);

  const steps = Math.max(3, Math.min(20, Math.ceil(len / 18)));
  const nx = -dy / len;
  const ny = dx / len;
  const bow = (rng() - 0.5) * roughness * 1.45;

  const pts: Vec2[] = new Array(steps + 1);
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const envelope = Math.sin(Math.PI * t);
    const offset = bow * envelope + (rng() - 0.5) * roughness * 0.7 * (0.25 + 0.75 * envelope);
    pts[i] = {
      x: x1 + dx * t + nx * offset,
      y: y1 + dy * t + ny * offset,
    };
  }

  drawCrayonCurve(ctx, pts, { ...opts, roughness: Math.max(0.65, roughness * 0.8) });
}

// ============================================================================
// Primitive 2: drawCrayonCurve (CR-1 Variable-Width Toothy Wax Crayon Engine!)
// ============================================================================

export function drawCrayonCurve(
  ctx: CanvasRenderingContext2D,
  points: readonly Vec2[],
  opts: CrayonStrokeOptions,
): void {
  if (points.length < 2) return;

  const pressure = Math.max(0.18, Math.min(1, opts.pressure ?? 0.72));
  const roughness = opts.roughness ?? 1.0;
  const passes = opts.passes ?? 2;
  const boilFrame = opts.boilFrame ?? 0;
  const seed = opts.seed ?? 1;
  const closed = opts.closed ?? false;
  const baseAlpha = opts.alpha ?? 1;
  const width = Math.max(1.2, opts.width);
  const taperStart = opts.taperStart ?? 1.04;
  const taperEnd = opts.taperEnd ?? 0.35;

  if (baseAlpha <= 0.005) return;

  const resolved = resolveDoodleColor(opts.color);
  const rng = mulberry32(hash32(seed, boilFrame, 211));
  const phase1 = rng() * Math.PI * 2;
  const phase2 = rng() * Math.PI * 2;

  // Gentle deterministic hand-boil vertex displacement
  const boilAmp = Math.min(1.6, roughness * 0.65);
  const jittered: Vec2[] = new Array(points.length);
  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    const edgeFactor = !closed && (i === 0 || i === points.length - 1) ? 0.35 : 1.0;
    jittered[i] = {
      x: p.x + (rng() - 0.5) * boilAmp * 2 * edgeFactor,
      y: p.y + (rng() - 0.5) * boilAmp * 2 * edgeFactor,
    };
  }

  // Adaptive resampling density: crisp on small character curves, lean on terrain & wide arches
  const sampleSpacing = width <= 6 ? 6.0 : width <= 12 ? 9.0 : 13.0;
  const samples = densifyCurve(jittered, closed, sampleSpacing);
  if (samples.length < 2) return;

  const baseHalfW = width * 0.5 * (0.94 + 0.1 * pressure);
  // CR-1: 0.65-1.0px ragged wax edge jitter
  const edgeJitter = Math.max(0.65, Math.min(1.35, roughness * 0.85));

  ctx.save();

  // Automatic warm-honey contrast backing for luminous yellow over cream paper
  if ((opts.autoContrastBack ?? true) && resolved.needsContrastBack) {
    ctx.save();
    ctx.translate(1.1, 1.5);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = baseAlpha * 0.44;
    ctx.fillStyle = getCrayonPattern(ctx, EMMA_PALETTE.rainbow.yellow.deep, 'mid', opts.worldLock);
    traceRaggedRibbon(ctx, samples, baseHalfW * 1.02, closed, taperStart, taperEnd, edgeJitter * 0.7, rng, phase1, phase2);
    ctx.fill();
    ctx.restore();
  }

  const primaryBucket = getDensityBucket(pressure);
  const primaryPat = getCrayonPattern(ctx, resolved.primary, primaryBucket, opts.worldLock);

  // --------------------------------------------------------------------------
  // Pass 0 — Main Wax Ribbon Body (with crisp paper-tooth skips & dry-tail feather!)
  // --------------------------------------------------------------------------
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = baseAlpha * (0.82 + 0.16 * pressure);

  if (!closed && samples.length >= 6 && taperEnd < 0.75) {
    // Split open stroke into main body (0..76%) + dry feathered tail (74..100%)
    // using the 'light' 0.72-tooth-punch pattern on the tail for authentic dry-drag lift-off!
    const splitIdx = Math.max(2, Math.floor(samples.length * 0.75));
    ctx.fillStyle = primaryPat;
    traceRaggedRibbon(ctx, samples, baseHalfW, false, taperStart, taperEnd, edgeJitter, rng, phase1, phase2, 0, splitIdx);
    ctx.fill();

    ctx.fillStyle = getCrayonPattern(ctx, resolved.primary, 'light', opts.worldLock);
    ctx.globalAlpha = baseAlpha * (0.68 + 0.16 * pressure);
    traceRaggedRibbon(ctx, samples, baseHalfW, false, taperStart, taperEnd, edgeJitter * 1.15, rng, phase1, phase2, Math.max(0, splitIdx - 1), samples.length - 1);
    ctx.fill();
  } else {
    ctx.fillStyle = primaryPat;
    traceRaggedRibbon(ctx, samples, baseHalfW, closed, taperStart, taperEnd, edgeJitter, rng, phase1, phase2);
    ctx.fill();
  }

  // --------------------------------------------------------------------------
  // Pass 1 — CR-1 INNER-CORE Deep Impasto Buildup (NEVER a lighter offset ghost!)
  // PERF-1: Uses GPU-fast 'source-over' with darkened deep pigment by default (zero Skia
  // multiply framebuffer readback barriers!), preserving identical dark core impasto & open tooth!
  // --------------------------------------------------------------------------
  if (passes >= 2) {
    const coreEnd = !closed && samples.length >= 5 ? Math.max(2, Math.floor(samples.length * 0.86)) : samples.length - 1;
    const useMultiply = opts.blendMode === 'multiply';
    ctx.globalCompositeOperation = useMultiply ? 'multiply' : 'source-over';
    ctx.globalAlpha = baseAlpha * (useMultiply ? 0.24 + 0.2 * pressure : 0.28 + 0.18 * pressure);
    const coreHex = useMultiply ? resolved.deep : darkenHex(resolved.deep, 0.9);
    ctx.fillStyle = getCrayonPattern(ctx, coreHex, primaryBucket, opts.worldLock);
    traceRaggedRibbon(
      ctx,
      samples,
      baseHalfW * 0.56,
      closed,
      taperStart * 0.94,
      Math.max(0.22, taperEnd * 0.75),
      edgeJitter * 0.55,
      rng,
      phase1 + 0.4,
      phase2 + 0.7,
      0,
      coreEnd,
    );
    ctx.fill();
  }

  // --------------------------------------------------------------------------
  // Pass 2 — Dry Edge Wax Flecks (passes >= 3) & Optional Specular Wax Sheen
  // --------------------------------------------------------------------------
  if (passes >= 3 && samples.length >= 4) {
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = resolved.primary;
    const stride = Math.max(2, Math.floor(samples.length / 14));
    for (let i = 1; i < samples.length - 1; i += stride) {
      if (rng() > 0.62) continue;
      const s = samples[i];
      const side = rng() > 0.5 ? 1 : -1;
      const dist = baseHalfW * (0.85 + rng() * 0.42);
      const fx = s.x + s.nx * side * dist;
      const fy = s.y + s.ny * side * dist;
      const fr = 0.75 + rng() * 1.1;
      ctx.globalAlpha = baseAlpha * (0.32 + rng() * 0.32);
      ctx.beginPath();
      ctx.ellipse(fx, fy, fr * 1.25, fr * 0.8, rng() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  if (opts.waxSheen && width >= 4.5) {
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = baseAlpha * 0.14;
    ctx.fillStyle = '#FFFDF7';
    ctx.save();
    ctx.translate(-width * 0.1, -width * 0.1);
    traceRaggedRibbon(ctx, samples, baseHalfW * 0.24, closed, 0.9, taperEnd * 0.6, 0.35, rng, phase1, phase2);
    ctx.fill();
    ctx.restore();
  }

  ctx.restore();
}

// ============================================================================
// Primitive 3: drawCrayonEllipse & drawCrayonCircle
// ============================================================================

export function drawCrayonEllipse(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  opts: CrayonCircleOptions,
): void {
  // CR-3: Default 28 segments so even zoomed ovals/eyes are silky curved, never polygons!
  const segs = Math.max(16, opts.segments ?? 28);
  const seed = opts.seed ?? 31;
  const boilFrame = opts.boilFrame ?? 0;
  const rng = mulberry32(hash32(seed, boilFrame, 409));

  const pts: Vec2[] = new Array(segs);
  const w1 = rng() * Math.PI * 2;
  const w2 = rng() * Math.PI * 2;
  const wobbleScale = Math.min(0.065, (opts.roughness ?? 1.0) / Math.max(14, Math.min(rx, ry)));

  for (let i = 0; i < segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    const organic =
      1 +
      Math.sin(a * 2 + w1) * wobbleScale * 0.6 +
      Math.sin(a * 3 + w2) * wobbleScale * 0.4;
    pts[i] = {
      x: cx + Math.cos(a) * rx * organic,
      y: cy + Math.sin(a) * ry * organic,
    };
  }

  if (opts.fillColor) {
    drawCrayonFill(ctx, pts, {
      color: opts.fillColor,
      deepColor: opts.fillDeepColor,
      pressure: opts.fillPressure ?? (opts.pressure ?? 0.72),
      strokeWidth: Math.max(3.6, Math.min(6.5, Math.min(rx, ry) * 0.28)),
      spacing: Math.max(4.2, Math.min(6.8, Math.min(rx, ry) * 0.31)),
      boilFrame,
      seed: seed + 17,
      alpha: opts.alpha,
      worldLock: opts.worldLock,
    });
  }

  drawCrayonCurve(ctx, pts, { ...opts, closed: true });
}

export function drawCrayonCircle(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  opts: CrayonCircleOptions,
): void {
  drawCrayonEllipse(ctx, cx, cy, radius, radius, opts);
}

// ============================================================================
// Primitive 4: drawCrayonFill (CR-2 Authentic Emma Back-and-Forth Scribble!)
// ============================================================================

/** Finds horizontal scanline X intersections with a closed polygon in rotated space */
function intersectPolygonY(poly: readonly Vec2[], y: number): number[] {
  const xs: number[] = [];
  const n = poly.length;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const a = poly[j];
    const b = poly[i];
    if ((a.y <= y && b.y > y) || (b.y <= y && a.y > y)) {
      const t = (y - a.y) / (b.y - a.y);
      xs.push(a.x + t * (b.x - a.x));
    }
  }
  xs.sort((u, v) => u - v);
  return xs;
}

export function drawCrayonFill(
  ctx: CanvasRenderingContext2D,
  polygon: readonly Vec2[],
  opts: CrayonFillOptions,
): void {
  if (polygon.length < 3) return;

  const boilFrame = opts.boilFrame ?? 0;
  const seed = opts.seed ?? 53;
  const pressure = Math.max(0.25, Math.min(1, opts.pressure ?? 0.74));
  // CR-2: Crisp crayon strokes with visible cream paper gaps between rows!
  const strokeWidth = opts.strokeWidth ?? 4.6;
  const spacing = Math.max(strokeWidth * 0.92, opts.spacing ?? 5.2);
  const angleRad = ((opts.angleDeg ?? -14) * Math.PI) / 180;
  const overhang = opts.edgeOverhang ?? 2.4;
  const escapingWisps = opts.escapingWisps ?? 3;
  const baseWashAlpha = opts.baseWashAlpha ?? 0;
  const alpha = opts.alpha ?? 1;

  if (alpha <= 0.005) return;

  // Compute centroid for rotation
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < polygon.length; i++) {
    cx += polygon[i].x;
    cy += polygon[i].y;
  }
  cx /= polygon.length;
  cy /= polygon.length;

  const cosA = Math.cos(-angleRad);
  const sinA = Math.sin(-angleRad);
  const cosB = Math.cos(angleRad);
  const sinB = Math.sin(angleRad);

  let minY = Infinity;
  let maxY = -Infinity;
  const rotPoly: Vec2[] = new Array(polygon.length);
  for (let i = 0; i < polygon.length; i++) {
    const dx = polygon[i].x - cx;
    const dy = polygon[i].y - cy;
    const rx = dx * cosA - dy * sinA;
    const ry = dx * sinA + dy * cosA;
    rotPoly[i] = { x: rx, y: ry };
    if (ry < minY) minY = ry;
    if (ry > maxY) maxY = ry;
  }

  const toWorld = (rx: number, ry: number): Vec2 => ({
    x: cx + rx * cosB - ry * sinB,
    y: cy + rx * sinB + ry * cosB,
  });

  // Optional faint pastel wash only when explicitly requested (default 0 -> crisp cream row gaps!)
  if (baseWashAlpha > 0.01) {
    ctx.save();
    const resolved = resolveDoodleColor(opts.color);
    ctx.globalAlpha = alpha * baseWashAlpha;
    ctx.fillStyle = getCrayonPattern(ctx, resolved.primary, 'light', opts.worldLock);
    ctx.beginPath();
    ctx.moveTo(polygon[0].x, polygon[0].y);
    for (let i = 1; i < polygon.length; i++) ctx.lineTo(polygon[i].x, polygon[i].y);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  const rng = mulberry32(hash32(seed, boilFrame, 503));
  const serpentine: Vec2[] = [];
  const wispAnchors: Array<{ start: Vec2; end: Vec2 }> = [];
  let rowIndex = 0;

  // Build authentic back-and-forth directional child crayon scribble rows
  const startY = minY + spacing * 0.42;
  for (let y = startY; y <= maxY - spacing * 0.25; y += spacing) {
    const xs = intersectPolygonY(rotPoly, y);
    if (xs.length < 2) continue;

    const leftPad = overhang * (0.25 + rng() * 0.8);
    const rightPad = overhang * (0.35 + rng() * 1.1);
    const xLeft = xs[0] - leftPad;
    const xRight = xs[xs.length - 1] + rightPad;
    const midX = (xLeft + xRight) * 0.5;
    const yJitter = (rng() - 0.5) * spacing * 0.34;

    if (rowIndex % 2 === 0) {
      serpentine.push(toWorld(xLeft, y + yJitter));
      serpentine.push(toWorld(midX, y - yJitter * 0.45));
      serpentine.push(toWorld(xRight, y + (rng() - 0.5) * spacing * 0.3));
    } else {
      serpentine.push(toWorld(xRight, y + yJitter));
      serpentine.push(toWorld(midX, y + yJitter * 0.4));
      serpentine.push(toWorld(xLeft, y + (rng() - 0.5) * spacing * 0.3));
    }

    // Record candidate right-edge wisps (Emma's joyful flicked scribble tails!)
    if (escapingWisps > 0 && rowIndex > 0) {
      wispAnchors.push({
        start: toWorld(xs[xs.length - 1] - 3, y),
        end: toWorld(xs[xs.length - 1] + overhang + 3.5 + rng() * 4.5, y + (rng() - 0.5) * 3.5),
      });
    }
    rowIndex++;
  }

  if (serpentine.length >= 2) {
    drawCrayonCurve(ctx, serpentine, {
      color: opts.color,
      width: strokeWidth,
      pressure,
      roughness: 0.95,
      passes: 2,
      taperStart: 0.95,
      taperEnd: 0.42,
      boilFrame,
      seed: seed + 3,
      alpha: alpha * 0.94,
      worldLock: opts.worldLock,
    });
  }

  // CR-2: Joyful feathered crayon wisps escaping past the right edge (just like Emma's tummy!)
  if (escapingWisps > 0 && wispAnchors.length > 0) {
    const count = Math.min(escapingWisps, wispAnchors.length);
    for (let w = 0; w < count; w++) {
      const idx = Math.floor(((w + 0.5) / count) * wispAnchors.length);
      const wa = wispAnchors[idx];
      drawCrayonLine(ctx, wa.start.x, wa.start.y, wa.end.x, wa.end.y, {
        color: opts.color,
        width: strokeWidth * 0.82,
        pressure: Math.max(0.32, pressure - 0.25),
        roughness: 0.9,
        passes: 1,
        taperEnd: 0.24,
        boilFrame,
        seed: seed + 141 + w * 13,
        alpha: alpha * 0.82,
        worldLock: opts.worldLock,
      });
    }
  }

  // Inner darker cross-scribble core (builds deep wax impasto with zero multiply readback stall!)
  if (opts.deepColor && serpentine.length >= 6) {
    const innerPoly: Vec2[] = new Array(polygon.length);
    for (let i = 0; i < polygon.length; i++) {
      innerPoly[i] = {
        x: cx + (polygon[i].x - cx) * 0.64,
        y: cy + (polygon[i].y - cy) * 0.64,
      };
    }
    drawCrayonFill(ctx, innerPoly, {
      color: darkenHex(opts.deepColor, 0.9),
      strokeWidth: strokeWidth * 0.86,
      spacing: spacing * 1.12,
      angleDeg: (opts.angleDeg ?? -14) + 22,
      pressure: Math.min(0.95, pressure + 0.08),
      edgeOverhang: overhang * 0.35,
      escapingWisps: 0,
      baseWashAlpha: 0,
      boilFrame,
      seed: seed + 97,
      alpha: alpha * 0.48,
      worldLock: opts.worldLock,
    });
  }
}

// ============================================================================
// Primitive 5: drawZigzagBolt (Emma's Swirling Orchid-Pink & Violet Sky Bolts)
// ============================================================================

export function drawZigzagBolt(
  ctx: CanvasRenderingContext2D,
  guidePoints: readonly Vec2[],
  opts: ZigzagBoltOptions = {},
): void {
  if (guidePoints.length < 2) return;

  const color = opts.color ?? EMMA_PALETTE.rainbow.violet.soft;
  const accentColor = opts.accentColor ?? EMMA_PALETTE.rainbow.violet.magenta;
  const width = opts.width ?? 6.5;
  const amplitude = opts.amplitude ?? 18;
  const wavelength = Math.max(12, opts.wavelength ?? 36);
  const overshootLoops = opts.overshootLoops ?? true;
  const boilFrame = opts.boilFrame ?? 0;
  const seed = opts.seed ?? 71;
  const alpha = opts.alpha ?? 1;

  const rng = mulberry32(hash32(seed, boilFrame, 607));
  const halfWave = wavelength * 0.5;
  const boltPts: Vec2[] = [guidePoints[0]];
  let stepCount = 0;
  let carry = 0;

  for (let s = 0; s < guidePoints.length - 1; s++) {
    const a = guidePoints[s];
    const b = guidePoints[s + 1];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const segLen = Math.hypot(dx, dy);
    if (segLen < 1) continue;

    const ux = dx / segLen;
    const uy = dy / segLen;
    const nx = -uy;
    const ny = ux;

    let dist = halfWave - carry;
    while (dist < segLen) {
      stepCount++;
      const sign = stepCount % 2 === 0 ? 1 : -1;
      const amp = amplitude * (0.76 + rng() * 0.46);
      const px = a.x + ux * dist + nx * sign * amp;
      const py = a.y + uy * dist + ny * sign * amp;

      if (overshootLoops && stepCount % 3 === 0) {
        boltPts.push({ x: px + ux * 5 + nx * sign * 4, y: py + uy * 5 + ny * sign * 4 });
        boltPts.push({ x: px - ux * 3 + nx * sign * 6, y: py - uy * 3 + ny * sign * 6 });
      }
      boltPts.push({ x: px, y: py });
      dist += halfWave;
    }
    carry = segLen - (dist - halfWave);
  }
  boltPts.push(guidePoints[guidePoints.length - 1]);

  drawCrayonCurve(ctx, boltPts, {
    color,
    width,
    pressure: 0.65,
    roughness: 1.25,
    passes: 2,
    taperEnd: 0.45,
    boilFrame,
    seed,
    alpha,
    worldLock: opts.worldLock,
  });

  if (opts.energyPhase !== undefined && boltPts.length >= 4) {
    const span = Math.max(3, Math.floor(boltPts.length * 0.36));
    const travel = ((opts.energyPhase * 0.9) % 1 + 1) % 1;
    const startIdx = Math.floor(travel * Math.max(1, boltPts.length - span));
    const windowPts = boltPts.slice(startIdx, Math.min(boltPts.length, startIdx + span));

    if (windowPts.length >= 2) {
      drawCrayonCurve(ctx, windowPts, {
        color: accentColor,
        width: width * 0.72,
        pressure: 0.86,
        roughness: 1.0,
        passes: 2,
        taperEnd: 0.35,
        waxSheen: true,
        boilFrame,
        seed: seed + 13,
        alpha: alpha * 0.85,
        worldLock: opts.worldLock,
      });
    }
  }
}

// ============================================================================
// Primitive 6: drawSpiralSun (Emma's Terracotta Spiral Sun + Twin Yellow Loops)
// ============================================================================

export function drawSpiralSun(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  opts: SpiralSunOptions = {},
): void {
  const color = opts.color ?? EMMA_PALETTE.rainbow.orange.soft;
  const deepColor = opts.deepColor ?? EMMA_PALETTE.rainbow.orange.deep;
  const loopColor = opts.loopColor ?? EMMA_PALETTE.rainbow.yellow.soft;
  const turns = opts.turns ?? 2.5;
  const strokeWidth = opts.strokeWidth ?? Math.max(4.5, radius * 0.14);
  const rotation = opts.rotation ?? 0;
  const includeLoops = opts.includeHangingLoops ?? true;
  const glowIntensity = opts.glowIntensity ?? 0.65;
  const timeSec = opts.timeSec ?? 0;
  const boilFrame = opts.boilFrame ?? 0;
  const seed = opts.seed ?? 89;

  ctx.save();

  // 1. Warm pulsing paper-sun aura
  if (glowIntensity > 0.02) {
    const pulse = 1 + Math.sin(timeSec * 2.2) * 0.06;
    const grad = ctx.createRadialGradient(cx, cy, radius * 0.12, cx, cy, radius * 1.55 * pulse);
    grad.addColorStop(0, `rgba(255, 233, 121, ${(0.28 * glowIntensity).toFixed(3)})`);
    grad.addColorStop(0.55, `rgba(249, 142, 111, ${(0.12 * glowIntensity).toFixed(3)})`);
    grad.addColorStop(1, 'rgba(251, 246, 236, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, radius * 1.55 * pulse, 0, Math.PI * 2);
    ctx.fill();
  }

  // 2. Twin asymmetrical hanging golden-yellow sun-loops (exact Drawing 2 silhouette!)
  if (includeLoops) {
    const drawHangingLoop = (
      anchorX: number,
      anchorY: number,
      loopW: number,
      loopH: number,
      sway: number,
      loopSeed: number,
    ) => {
      const loopPts: Vec2[] = [];
      const steps = 16;
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const a = t * Math.PI;
        const lx = Math.sin(a * 2) * loopW * 0.45 + Math.sin(a) * sway;
        const ly = Math.sin(a) * loopH;
        loopPts.push({ x: anchorX + lx, y: anchorY + ly });
      }
      drawCrayonCurve(ctx, loopPts, {
        color: loopColor,
        width: strokeWidth * 0.72,
        pressure: 0.74,
        roughness: 0.95,
        passes: 2,
        taperEnd: 0.45,
        boilFrame,
        seed: loopSeed,
        worldLock: opts.worldLock,
      });
    };

    const swayL = Math.sin(timeSec * 1.85) * radius * 0.08;
    const swayR = Math.sin(timeSec * 1.85 + 0.9) * radius * 0.11;
    drawHangingLoop(
      cx - radius * 0.2,
      cy + radius * 0.62,
      radius * 0.44,
      radius * 0.78,
      swayL,
      seed + 201,
    );
    drawHangingLoop(
      cx + radius * 0.18,
      cy + radius * 0.56,
      radius * 0.52,
      radius * 1.24,
      swayR,
      seed + 211,
    );
  }

  // 3. Iconic 2.5-turn inward-to-outward terracotta Archimedean spiral
  const rng = mulberry32(hash32(seed, boilFrame, 709));
  const totalAngle = turns * Math.PI * 2;
  const ptCount = 34;
  const spiralPts: Vec2[] = new Array(ptCount);
  const innerPts: Vec2[] = [];

  for (let i = 0; i < ptCount; i++) {
    const frac = i / (ptCount - 1);
    const theta = frac * totalAngle;
    const organic =
      1 +
      0.065 * Math.sin(3 * theta + seed * 0.37) +
      (rng() - 0.5) * 0.055;
    const r = radius * (0.14 + 0.86 * frac) * organic;
    const p: Vec2 = {
      x: cx + Math.cos(theta + rotation) * r,
      y: cy + Math.sin(theta + rotation) * r,
    };
    spiralPts[i] = p;
    if (frac <= 0.36) innerPts.push(p);
  }

  drawCrayonCurve(ctx, spiralPts, {
    color,
    width: strokeWidth,
    pressure: 0.82,
    roughness: 1.05,
    passes: 3,
    taperEnd: 0.4,
    waxSheen: true,
    boilFrame,
    seed,
    worldLock: opts.worldLock,
  });

  if (innerPts.length >= 2) {
    drawCrayonCurve(ctx, innerPts, {
      color: deepColor,
      width: strokeWidth * 0.65,
      pressure: 0.72,
      roughness: 0.85,
      passes: 1,
      blendMode: 'multiply',
      alpha: 0.42,
      boilFrame,
      seed: seed + 7,
      worldLock: opts.worldLock,
    });
  }

  ctx.restore();
}

// ============================================================================
// Bonus Storybook Motif Primitives: Hand-Drawn Crayon Star & Heart
// ============================================================================

export function drawCrayonStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outerRadius: number,
  opts: CrayonStrokeOptions & { points?: number; innerRatio?: number; filled?: boolean },
): void {
  const numPts = opts.points ?? 5;
  const innerR = outerRadius * (opts.innerRatio ?? 0.46);
  const poly: Vec2[] = [];

  for (let i = 0; i < numPts * 2; i++) {
    const a = (i / (numPts * 2)) * Math.PI * 2 - Math.PI / 2;
    const r = i % 2 === 0 ? outerRadius : innerR;
    poly.push({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r });
  }

  if (opts.filled) {
    drawCrayonFill(ctx, poly, {
      color: opts.color,
      pressure: opts.pressure ?? 0.74,
      strokeWidth: Math.max(3, outerRadius * 0.28),
      spacing: Math.max(3.2, outerRadius * 0.3),
      escapingWisps: 0,
      boilFrame: opts.boilFrame,
      seed: (opts.seed ?? 1) + 5,
      alpha: opts.alpha,
      worldLock: opts.worldLock,
    });
  }
  drawCrayonCurve(ctx, poly, { ...opts, closed: true });
}

export function drawCrayonHeart(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  opts: CrayonStrokeOptions & { filled?: boolean },
): void {
  const poly: Vec2[] = [];
  const steps = 24;
  for (let i = 0; i < steps; i++) {
    const t = (i / steps) * Math.PI * 2;
    const hx = 16 * Math.pow(Math.sin(t), 3);
    const hy = -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t));
    poly.push({
      x: cx + (hx / 16) * size,
      y: cy + (hy / 16) * size,
    });
  }

  if (opts.filled) {
    drawCrayonFill(ctx, poly, {
      color: opts.color,
      pressure: opts.pressure ?? 0.76,
      strokeWidth: Math.max(3, size * 0.28),
      spacing: Math.max(3.2, size * 0.3),
      escapingWisps: 0,
      boilFrame: opts.boilFrame,
      seed: (opts.seed ?? 1) + 9,
      alpha: opts.alpha,
      worldLock: opts.worldLock,
    });
  }
  drawCrayonCurve(ctx, poly, { ...opts, closed: true });
}
