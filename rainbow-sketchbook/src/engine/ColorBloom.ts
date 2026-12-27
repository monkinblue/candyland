/**
 * Gris-Style Expanding Oil-Pastel Color-Bloom Wash System
 *
 * Transforms warm nostalgic graphite-sketched biomes into vibrant living crayon color
 * via half-resolution offscreen ragged organic pastel masks (0.5x fill-rate savings!)
 * with a glowing wet-oil-pastel bleeding wavefront.
 * Automatically switches to 0.0ms direct bypass once a biome is fully restored!
 */

import type { ColorBloomWave, InteractiveDoodle, Vec2 } from '../types/game.ts';
import type { Camera } from './Camera.ts';
import {
  EMMA_PALETTE,
  hashString,
  resolveDoodleColor,
} from './CrayonPrimitives.ts';

interface InternalBloomZone {
  id: string;
  origin: Vec2;
  color: string;
  prevRadius: number;
  currentRadius: number;
  maxRadius: number;
  elapsed: number;
  durationSec: number;
  seed: number;
  isFullFlood: boolean;
}

const CONTOUR_VERTS = 96;
/** SPEC-5 3-Beat Gris Choreography durations for full-biome Rainbow Shard restoration */
const INHALE_SEC = 0.35;
const BURST_END_SEC = 1.05; // 0.70s burst to 36% radius
const FULL_BLOOM_SEC = 4.05; // ~3.0s long feathered wavefront spread

function easeOutQuart(t: number): number {
  const u = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - u, 4);
}

function easeOutCubic(t: number): number {
  const u = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - u, 3);
}

export class ColorBloom {
  private zones: InternalBloomZone[] = [];
  private fullyRestored = true;
  private maskScale = 0.5;
  private maskCanvas: HTMLCanvasElement | null = null;
  private scratchCanvas: HTMLCanvasElement | null = null;
  private nextId = 1;

  public setMaskScale(scale: number): void {
    this.maskScale = Math.max(0.25, Math.min(0.75, scale));
  }

  public isFullyRestored(): boolean {
    return this.fullyRestored;
  }

  public resetForPage(fullyRestored: boolean, initialDoodles?: readonly InteractiveDoodle[]): void {
    this.zones = [];
    this.fullyRestored = fullyRestored;

    if (!fullyRestored && initialDoodles) {
      for (let i = 0; i < initialDoodles.length; i++) {
        const d = initialDoodles[i];
        if (d.painted || d.activated) {
          this.zones.push({
            id: `init-${d.id}`,
            origin: { x: d.position.x, y: d.position.y },
            color: resolveDoodleColor(d.color).primary,
            prevRadius: Math.max(165, d.radius * 4.2),
            currentRadius: Math.max(165, d.radius * 4.2),
            maxRadius: Math.max(165, d.radius * 4.2),
            elapsed: 1,
            durationSec: 1,
            seed: hashString(d.id) * 0.0001,
            isFullFlood: false,
          });
        }
      }
    }
  }

  /** Spawns a joyful local crayon bloom when painting a doodle or collecting a sparkle */
  public triggerBloom(
    origin: Vec2,
    color: string,
    maxRadius = 210,
    durationSec = 1.25,
    id?: string,
  ): void {
    const resolved = resolveDoodleColor(color).primary;
    const zoneId = id ?? `bloom-${this.nextId++}`;
    this.zones.push({
      id: zoneId,
      origin: { x: origin.x, y: origin.y },
      color: resolved,
      prevRadius: 12,
      currentRadius: 12,
      maxRadius,
      elapsed: 0,
      durationSec: Math.max(0.25, durationSec),
      seed: hashString(zoneId) * 0.00013,
      isFullFlood: false,
    });
  }

  /**
   * SPEC-5: Unleashes a 4.05s 3-beat Gris-inspired biome restoration:
   * 1) Inhale (0.35s: motes draw inward, subtle 3% camera push-in)
   * 2) Burst (0.70s: easeOutQuart to 36% radius)
   * 3) Long feathered spread (3.0s: wavefront sweeps and wakes every doodle!)
   */
  public triggerFullBiomeBloom(origin: Vec2, color: string): void {
    const resolved = resolveDoodleColor(color).primary;
    this.fullyRestored = false;
    this.zones.push({
      id: `flood-${this.nextId++}`,
      origin: { x: origin.x, y: origin.y },
      color: resolved,
      prevRadius: 18,
      currentRadius: 18,
      maxRadius: 3200,
      elapsed: 0,
      durationSec: FULL_BLOOM_SEC,
      seed: (this.nextId * 1.618) % 100,
      isFullFlood: true,
    });
  }

  /** Returns 0..1 inhale tension during Beat 1 of a Rainbow Shard restoration (drives 3% camera push-in) */
  public getInhaleAmount(): number {
    for (let i = 0; i < this.zones.length; i++) {
      const z = this.zones[i];
      if (z.isFullFlood && z.elapsed < INHALE_SEC) {
        return Math.sin((z.elapsed / INHALE_SEC) * Math.PI);
      }
    }
    return 0;
  }

  public update(
    dt: number,
    onRimSpark?: (origin: Vec2, radius: number, color: string) => void,
    onWavefrontSweep?: (origin: Vec2, prevRadius: number, newRadius: number, color: string) => void,
    onInhaleTick?: (origin: Vec2, color: string) => void,
  ): void {
    const clampedDt = Math.min(0.05, Math.max(0, dt));
    for (let i = 0; i < this.zones.length; i++) {
      const z = this.zones[i];
      if (z.elapsed >= z.durationSec) continue;

      z.prevRadius = z.currentRadius;
      z.elapsed = Math.min(z.durationSec, z.elapsed + clampedDt);

      if (z.isFullFlood) {
        if (z.elapsed < INHALE_SEC) {
          // Beat 1: Inhale contraction toward the shard
          const inhaleT = z.elapsed / INHALE_SEC;
          z.currentRadius = Math.max(8, 34 * (1 - inhaleT * 0.65));
          if (onInhaleTick && Math.random() < 0.75) {
            onInhaleTick(z.origin, z.color);
          }
          continue;
        } else if (z.elapsed < BURST_END_SEC) {
          // Beat 2: Joyous oil-pastel burst to 36% of world reach
          const burstT = (z.elapsed - INHALE_SEC) / (BURST_END_SEC - INHALE_SEC);
          z.currentRadius = 18 + (z.maxRadius * 0.36 - 18) * easeOutQuart(burstT);
        } else {
          // Beat 3: Long dreamy feathered spread across the sketchbook page
          const spreadT = (z.elapsed - BURST_END_SEC) / (z.durationSec - BURST_END_SEC);
          const burstR = z.maxRadius * 0.36;
          z.currentRadius = burstR + (z.maxRadius - burstR) * easeOutCubic(spreadT);
        }
      } else {
        const t = z.elapsed / z.durationSec;
        z.currentRadius = 12 + (z.maxRadius - 12) * easeOutQuart(t);
      }

      if (onWavefrontSweep && z.currentRadius > z.prevRadius + 0.5) {
        onWavefrontSweep(z.origin, z.prevRadius, z.currentRadius, z.color);
      }

      const normT = z.elapsed / z.durationSec;
      if (onRimSpark && normT < 0.9 && Math.random() < (z.isFullFlood ? 0.88 : 0.45)) {
        onRimSpark(z.origin, z.currentRadius, z.color);
      }

      if (z.isFullFlood && z.elapsed >= z.durationSec) {
        this.fullyRestored = true;
      }
    }
  }

  public getActiveWaves(): ColorBloomWave[] {
    const waves: ColorBloomWave[] = [];
    for (let i = 0; i < this.zones.length; i++) {
      const z = this.zones[i];
      if (z.elapsed < z.durationSec) {
        waves.push({
          id: z.id,
          origin: z.origin,
          color: z.color,
          radius: z.currentRadius,
          maxRadius: z.maxRadius,
          progress: z.elapsed / z.durationSec,
        });
      }
    }
    return waves;
  }

  private ensureBuffers(viewportW: number, viewportH: number): {
    mask: HTMLCanvasElement;
    scratch: HTMLCanvasElement;
  } {
    const mw = Math.max(2, Math.round(viewportW * this.maskScale));
    const mh = Math.max(2, Math.round(viewportH * this.maskScale));
    if (!this.maskCanvas || this.maskCanvas.width !== mw || this.maskCanvas.height !== mh) {
      this.maskCanvas = document.createElement('canvas');
      this.maskCanvas.width = mw;
      this.maskCanvas.height = mh;
    }

    const sw = Math.max(2, Math.round(viewportW));
    const sh = Math.max(2, Math.round(viewportH));
    if (!this.scratchCanvas || this.scratchCanvas.width !== sw || this.scratchCanvas.height !== sh) {
      this.scratchCanvas = document.createElement('canvas');
      this.scratchCanvas.width = sw;
      this.scratchCanvas.height = sh;
    }

    return { mask: this.maskCanvas, scratch: this.scratchCanvas };
  }

  /**
   * ENG-3: Traces a smooth, painterly 96-vertex closed quadratic midpoint spline
   * (zero straight polygon corners even at full-screen 3000px bloom radius!).
   */
  private traceRaggedBlob(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    radius: number,
    seed: number,
  ): void {
    const ptsX = new Float32Array(CONTOUR_VERTS);
    const ptsY = new Float32Array(CONTOUR_VERTS);
    for (let k = 0; k < CONTOUR_VERTS; k++) {
      const angle = (k / CONTOUR_VERTS) * Math.PI * 2;
      const harmonic =
        1 +
        0.11 * Math.sin(3 * angle + seed * 1.1) +
        0.07 * Math.sin(7 * angle + seed * 2.3) +
        0.038 * Math.sin(13 * angle + seed * 3.7) +
        0.018 * Math.sin(21 * angle + seed * 5.1);
      const r = radius * harmonic;
      ptsX[k] = cx + Math.cos(angle) * r;
      ptsY[k] = cy + Math.sin(angle) * r;
    }

    ctx.beginPath();
    const startX = (ptsX[CONTOUR_VERTS - 1] + ptsX[0]) * 0.5;
    const startY = (ptsY[CONTOUR_VERTS - 1] + ptsY[0]) * 0.5;
    ctx.moveTo(startX, startY);
    for (let k = 0; k < CONTOUR_VERTS; k++) {
      const next = (k + 1) % CONTOUR_VERTS;
      const midX = (ptsX[k] + ptsX[next]) * 0.5;
      const midY = (ptsY[k] + ptsY[next]) * 0.5;
      ctx.quadraticCurveTo(ptsX[k], ptsY[k], midX, midY);
    }
    ctx.closePath();
  }

  /**
   * Composites saturated artwork over desaturated warm-graphite sketch layers
   * using half-res ragged oil-pastel masks, plus luminous wet-pastel expansion rims!
   */
  public renderMaskedColor(
    ctx: CanvasRenderingContext2D,
    viewportW: number,
    viewportH: number,
    camera: Camera,
    drawFullColorLayer: (targetCtx: CanvasRenderingContext2D) => void,
  ): void {
    // 0.0ms fast-path once biome is fully restored
    if (this.fullyRestored) {
      drawFullColorLayer(ctx);
      return;
    }

    if (this.zones.length === 0) return;

    const { mask, scratch } = this.ensureBuffers(viewportW, viewportH);
    const mctx = mask.getContext('2d');
    const sctx = scratch.getContext('2d');
    if (!mctx || !sctx) {
      drawFullColorLayer(ctx);
      return;
    }

    // 1. Build organic ragged oil-pastel alpha mask at 0.5x resolution
    // PERF-1: Two-step concentric feathering instead of expensive Skia Gaussian shadowBlur!
    mctx.clearRect(0, 0, mask.width, mask.height);
    mctx.save();
    mctx.fillStyle = '#000';

    for (let i = 0; i < this.zones.length; i++) {
      const z = this.zones[i];
      const sp = camera.worldToScreen(z.origin, viewportW, viewportH);
      const r = z.currentRadius * camera.state.zoom * this.maskScale;
      if (
        sp.x * this.maskScale + r * 1.3 < 0 ||
        sp.x * this.maskScale - r * 1.3 > mask.width ||
        sp.y * this.maskScale + r * 1.3 < 0 ||
        sp.y * this.maskScale - r * 1.3 > mask.height
      ) {
        continue;
      }
      const mx = sp.x * this.maskScale;
      const my = sp.y * this.maskScale;
      mctx.globalAlpha = 0.42;
      this.traceRaggedBlob(mctx, mx, my, r + 9 * this.maskScale, z.seed);
      mctx.fill();
      mctx.globalAlpha = 1;
      this.traceRaggedBlob(mctx, mx, my, r, z.seed);
      mctx.fill();
    }
    mctx.restore();

    // 2. Render full saturated color into scratch buffer, then clip via mask
    sctx.clearRect(0, 0, scratch.width, scratch.height);
    sctx.save();
    drawFullColorLayer(sctx);
    sctx.globalCompositeOperation = 'destination-in';
    sctx.drawImage(mask, 0, 0, scratch.width, scratch.height);
    sctx.restore();

    // 3. Blit revealed color wash onto main canvas
    ctx.drawImage(scratch, 0, 0, viewportW, viewportH);

    // 4. Paint glowing wet-oil-pastel bleeding edge on actively expanding waves
    this.renderActiveWavefrontRims(ctx, viewportW, viewportH, camera);
  }

  /** Can also be invoked on top of fully-restored scenes so local paint splashes still shimmer */
  public renderActiveWavefrontRims(
    ctx: CanvasRenderingContext2D,
    viewportW: number,
    viewportH: number,
    camera: Camera,
  ): void {
    ctx.save();
    for (let i = 0; i < this.zones.length; i++) {
      const z = this.zones[i];
      if (z.elapsed >= z.durationSec) continue;

      const t = z.elapsed / z.durationSec;
      const sp = camera.worldToScreen(z.origin, viewportW, viewportH);
      const r = z.currentRadius * camera.state.zoom;
      const rimAlpha = 0.44 * (1 - t);
      if (rimAlpha <= 0.01) continue;

      // ENG-3 + PERF-1: Multi-pass feathery pastel leading wash via GPU-fast 'source-over'!
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.globalCompositeOperation = 'source-over';

      // Pass 1: Wide soft pastel mist bleeding outward
      ctx.globalAlpha = rimAlpha * 0.28;
      ctx.strokeStyle = z.color;
      ctx.lineWidth = (z.isFullFlood ? 52 : 30) * (1 - t * 0.45);
      this.traceRaggedBlob(ctx, sp.x, sp.y, r + 4, z.seed);
      ctx.stroke();

      // Pass 2: Rich oil-pastel pigment ridge
      ctx.globalAlpha = rimAlpha * 0.5;
      ctx.lineWidth = (z.isFullFlood ? 24 : 15) * (1 - t * 0.5);
      this.traceRaggedBlob(ctx, sp.x, sp.y, r, z.seed + 0.18);
      ctx.stroke();

      // Pass 3: Subtle warm sunlit wax glow just inside the wavefront
      ctx.globalAlpha = rimAlpha * 0.42;
      ctx.strokeStyle = EMMA_PALETTE.rainbow.yellow.soft;
      ctx.lineWidth = (z.isFullFlood ? 13 : 8) * (1 - t * 0.5);
      this.traceRaggedBlob(ctx, sp.x, sp.y, Math.max(4, r - 9), z.seed + 0.5);
      ctx.stroke();
    }
    ctx.restore();
  }

  /**
   * Pre-bakes a warm graphite-and-cream nostalgic pencil sketch version of any backdrop ONCE at load.
   * Never cold muddy gray — feels like Emma's uncolored sketchbook pencil outline!
   */
  public static buildWarmSketchCanvas(
    source: HTMLImageElement | HTMLCanvasElement | ImageBitmap,
    width: number,
    height: number,
  ): HTMLCanvasElement {
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(width));
    c.height = Math.max(1, Math.round(height));
    const ctx = c.getContext('2d');
    if (!ctx) return c;

    ctx.save();
    if ('filter' in ctx) {
      // SPEC-5: 26% gentle saturation keeps the pre-restored sketch warm, tender & inviting!
      ctx.filter = 'saturate(26%) sepia(14%) contrast(94%) brightness(104%)';
    }
    ctx.drawImage(source, 0, 0, c.width, c.height);
    ctx.restore();

    // Soft warm sketchbook cream mist so graphite sketch feels airy & inviting
    ctx.save();
    ctx.fillStyle = EMMA_PALETTE.paper.cream;
    ctx.globalAlpha = 0.22;
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.restore();

    return c;
  }
}
