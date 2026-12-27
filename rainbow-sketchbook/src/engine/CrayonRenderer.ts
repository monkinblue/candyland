/**
 * Master 9-Layer 60fps Wax-Crayon Compositor for "Emma's Rainbow Sketchbook"
 *
 * Layer Stack (Back to Front):
 *   L0: Cold-press warm cream sketchbook paper base
 *   L1: AI Storybook pastel parallax backdrop (with graceful procedural fallback)
 *   L2: Gris-style warm graphite sketch -> expanding ragged oil-pastel color-bloom composite
 *   L3: 3-frame offscreen-cached crayon terrain chunks (512px wide, ~0.5ms steady-state!)
 *   L4: Rainbow Hub centerpiece (Emma's Drawing 2), Spiral Sun, Zigzags, 12 Doodle types & NPCs
 *   L5: Wigglebean wax trail, soft ground shadow, Paint/Glow rings & 18-leg procedural IK rig
 *   L6: Pooled wax dust, sparkles, bubbles, hearts & Studio Ghibli ambient life particles
 *   L7: World-locked subtle cold-press paper-tooth multiply overlay & warm sketchbook vignette
 *   L8: 4-pass cylindrical physical sketchbook page-turn curl transition
 *
 * Zero circular dependencies: WigglebeanRenderer and NpcRenderer are injected via
 * setEntityRenderers() by src/main.ts (with authentic crayon fallbacks if standalone).
 */

import type {
  BiomeDefinition,
  Bounds,
  CreatureState,
  InteractiveDoodle,
  NpcEntity,
  PageId,
  RainbowColor,
  SaveProgress,
  TerrainSegment,
  Vec2,
} from '../types/game.ts';
import { RAINBOW_COLORS } from '../types/game.ts';
import { Camera } from './Camera.ts';
import { ColorBloom } from './ColorBloom.ts';
import {
  type BoilFrame,
  EMMA_PALETTE,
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
  hashString,
  resolveDoodleColor,
} from './CrayonPrimitives.ts';
import { PageTurn } from './PageTurn.ts';
import { PaperSurface } from './PaperSurface.ts';
import { ParticleSystem } from './ParticleSystem.ts';

// ============================================================================
// Public Contracts
// ============================================================================

export type CreatureRenderLayer = 'all' | 'back' | 'front';

export interface EntityRendererHooks {
  /**
   * Optional 5th arg `layer` supports CR-8 18-leg hug sandwiching:
   * 'back' draws back legs + body + face, then hugged NPC renders between, then 'front' draws front wrap legs!
   */
  drawWigglebean?: (
    ctx: CanvasRenderingContext2D,
    creature: CreatureState,
    boilFrame: BoilFrame,
    elapsedSec: number,
    layer?: CreatureRenderLayer,
  ) => void;
  drawNpc?: (
    ctx: CanvasRenderingContext2D,
    npc: NpcEntity,
    boilFrame: BoilFrame,
    elapsedSec: number,
    playerPos: Vec2,
  ) => void;
}

export interface RenderSceneInput {
  biome: BiomeDefinition;
  creature: CreatureState;
  progress: SaveProgress;
  elapsedSec: number;
  reducedMotion?: boolean;
  nearPortalId?: string | null;
  /** Optional Hub rainbow center override (defaults smoothly to biome world center) */
  hubRainbowCenter?: Vec2;
}

interface CachedBackdrop {
  full: HTMLImageElement;
  sketch: HTMLCanvasElement;
  ready: boolean;
}

interface TerrainChunk {
  index: number;
  xStart: number;
  yStart: number;
  width: number;
  height: number;
  fullCanvases: [HTMLCanvasElement, HTMLCanvasElement, HTMLCanvasElement];
  mutedCanvases: [HTMLCanvasElement, HTMLCanvasElement, HTMLCanvasElement] | null;
}

interface HubStaticCache {
  key: string;
  originX: number;
  originY: number;
  width: number;
  height: number;
  canvases: [HTMLCanvasElement, HTMLCanvasElement, HTMLCanvasElement];
}

interface SpriteTriplet {
  key: string;
  halfW: number;
  halfH: number;
  canvases: [HTMLCanvasElement, HTMLCanvasElement, HTMLCanvasElement];
}

const CHUNK_WIDTH = 512;
const CHUNK_PAD = 36;

// ============================================================================
// Master Renderer Class
// ============================================================================

export class CrayonRenderer {
  public readonly paper: PaperSurface;
  public readonly camera: Camera;
  public readonly particles: ParticleSystem;
  public readonly colorBloom: ColorBloom;
  public readonly pageTurn: PageTurn;

  private entityRenderers: EntityRendererHooks = {};
  private readonly backdrops = new Map<string, CachedBackdrop>();

  private activeBiomeId: PageId | null = null;
  private activeTerrainRef: readonly TerrainSegment[] | null = null;
  private activeRestoredKey = '';
  private activeRestoredColors = new Set<RainbowColor>();
  private terrainChunks = new Map<number, TerrainChunk>();
  private hubStaticCache: HubStaticCache | null = null;
  private spriteCache = new Map<string, SpriteTriplet>();
  private needsMutedTerrain = false;

  // Rolling 60fps adaptive quality governor
  private renderTimeEmaMs = 6.0;
  private highLoadFrames = 0;
  private reducedTier = false;

  constructor(hooks?: EntityRendererHooks) {
    this.paper = new PaperSurface('/rainbow-sketchbook/assets/art/paper-grain.png');
    this.camera = new Camera();
    this.particles = new ParticleSystem();
    this.colorBloom = new ColorBloom();
    this.pageTurn = new PageTurn();
    if (hooks) {
      this.entityRenderers = { ...hooks };
    }
  }

  public setEntityRenderers(hooks: EntityRendererHooks): void {
    this.entityRenderers = { ...this.entityRenderers, ...hooks };
  }

  public prefetchAssets(urls: readonly string[]): void {
    for (let i = 0; i < urls.length; i++) {
      this.ensureBackdrop(urls[i]);
    }
  }

  /** Call whenever switching to a new Sketchbook Page (Hub or Biome) */
  public setBiome(biome: BiomeDefinition, progress: SaveProgress): void {
    this.activeBiomeId = biome.id;
    this.activeTerrainRef = biome.terrain;
    this.activeRestoredKey = progress.restoredColors.join(',');
    this.activeRestoredColors = new Set<RainbowColor>(progress.restoredColors);
    this.terrainChunks.clear();
    this.spriteCache.clear();

    const isRestored =
      biome.id === 'hub' ||
      (biome.color !== 'rainbow' && progress.restoredColors.includes(biome.color));

    this.needsMutedTerrain = !isRestored;
    this.colorBloom.resetForPage(isRestored, biome.doodles);
    this.ensureBackdrop(biome.backdropAsset);
  }

  /** Invalidates cached terrain chunks (e.g. if dynamic terrain changes) */
  public invalidateTerrainCache(): void {
    this.terrainChunks.clear();
  }

  public beginPageTurn(
    canvas: HTMLCanvasElement,
    fromPage: PageId,
    toPage: PageId,
    direction: 'forward' | 'back' = 'forward',
  ): void {
    this.pageTurn.start(canvas, fromPage, toPage, direction, 0.85);
  }

  // --------------------------------------------------------------------------
  // Update Tick (Camera, ColorBloom, Particles, PageTurn)
  // --------------------------------------------------------------------------

  public update(
    dt: number,
    scene: RenderSceneInput,
    viewportW: number,
    viewportH: number,
  ): void {
    const reducedMotion = scene.reducedMotion ?? false;

    const restoredKey = scene.progress.restoredColors.join(',');
    if (this.activeBiomeId !== scene.biome.id || this.activeTerrainRef !== scene.biome.terrain) {
      this.setBiome(scene.biome, scene.progress);
    } else if (restoredKey !== this.activeRestoredKey) {
      // Hub rainbow arches immediately upgrade from muted sketch to blazing wax impasto!
      this.activeRestoredKey = restoredKey;
      this.activeRestoredColors = new Set<RainbowColor>(scene.progress.restoredColors);
      this.terrainChunks.clear();
    }

    // SPEC-5: 3% dramatic camera push-in during the 0.35s Rainbow Shard Inhale beat
    const inhaleAmt = this.colorBloom.getInhaleAmount();
    this.camera.setTargetZoom(1 + inhaleAmt * 0.035);

    this.camera.update(
      dt,
      scene.creature.pos,
      scene.creature.vel,
      scene.creature.facing,
      scene.biome.worldBounds,
      viewportW,
      viewportH,
      reducedMotion,
    );

    this.colorBloom.update(
      dt,
      (origin, radius, color) => {
        this.particles.emitColorBloomRim(origin, radius, color);
      },
      // SPEC-5: Wavefront-triggered doodle reactions as the ragged oil-pastel edge passes!
      (origin, prevR, newR, color) => {
        const doodles = scene.biome.doodles;
        for (let i = 0; i < doodles.length; i++) {
          const d = doodles[i];
          const dist = Math.hypot(d.position.x - origin.x, d.position.y - origin.y);
          if (dist >= prevR && dist <= newR) {
            if (!d.painted && d.type !== 'secret-ink') {
              d.painted = true;
              d.bloomProgress = Math.max(d.bloomProgress, 0.25);
              this.particles.emitPaintSplash(d.position, color, 8);
            }
          }
        }
      },
      (origin, color) => {
        this.particles.emitInhaleMotes(origin, color);
      },
    );

    const viewBounds = this.camera.getViewBounds(viewportW, viewportH, 100);
    this.particles.updateAmbient(
      dt,
      scene.biome.ambientParticleStyle,
      viewBounds,
      scene.progress.restoredColors.length,
      reducedMotion,
    );
    this.particles.update(dt);

    this.pageTurn.update(dt, reducedMotion);
  }

  // --------------------------------------------------------------------------
  // Master 9-Layer Render Frame
  // --------------------------------------------------------------------------

  public render(
    ctx: CanvasRenderingContext2D,
    cssW: number,
    cssH: number,
    scene: RenderSceneInput,
  ): void {
    const t0 = typeof performance !== 'undefined' ? performance.now() : 0;
    const reducedMotion = scene.reducedMotion ?? false;
    const { biome, creature, progress, elapsedSec } = scene;

    if (this.activeBiomeId !== biome.id || this.activeTerrainRef !== biome.terrain) {
      this.setBiome(biome, progress);
    }

    const terrainBoil = getBoilFrame(elapsedSec, 6.0, reducedMotion);
    const entityBoil = getBoilFrame(
      elapsedSec,
      creature.giggleTimer > 0 ? 10.5 : 8.5,
      reducedMotion,
    );
    const zigzagBoil = getBoilFrame(elapsedSec, 12.0, reducedMotion);

    const viewBounds = this.camera.getViewBounds(cssW, cssH, 130);
    const camTopLeft = this.camera.getTopLeft(cssW, cssH);

    // ------------------------------------------------------------------------
    // Layer 0: Cold-Press Cream Paper Base
    // ------------------------------------------------------------------------
    this.paper.drawBase(ctx, cssW, cssH, biome.skyTint);

    // ------------------------------------------------------------------------
    // Layers 1, 2 & 3: Backdrop + Gris Color-Bloom + 3-Frame Cached Terrain
    // ------------------------------------------------------------------------
    if (this.colorBloom.isFullyRestored()) {
      // Fast 0.0ms mask bypass once restored or on Hub
      this.drawParallaxBackdrop(ctx, cssW, cssH, biome, false);

      ctx.save();
      this.camera.applyTransform(ctx, cssW, cssH);
      this.drawCachedTerrain(ctx, biome, viewBounds, terrainBoil, false);
      ctx.restore();

      // Any active celebratory paint ripples still shimmer brightly
      this.colorBloom.renderActiveWavefrontRims(ctx, cssW, cssH, this.camera);
    } else {
      // Base pass: Warm nostalgic graphite-cream sketch backdrop + muted terrain
      this.drawParallaxBackdrop(ctx, cssW, cssH, biome, true);
      ctx.save();
      this.camera.applyTransform(ctx, cssW, cssH);
      this.drawCachedTerrain(ctx, biome, viewBounds, terrainBoil, true);
      ctx.restore();

      // Masked reveal pass: Vibrant saturated crayon artwork punched through ragged oil-pastel zones!
      this.colorBloom.renderMaskedColor(ctx, cssW, cssH, this.camera, (colorCtx) => {
        this.drawParallaxBackdrop(colorCtx, cssW, cssH, biome, false);
        colorCtx.save();
        this.camera.applyTransform(colorCtx, cssW, cssH);
        this.drawCachedTerrain(colorCtx, biome, viewBounds, terrainBoil, false);
        colorCtx.restore();
      });
    }

    // ------------------------------------------------------------------------
    // Layers 4, 5 & 6 (World Camera Space)
    // ------------------------------------------------------------------------
    ctx.save();
    this.camera.applyTransform(ctx, cssW, cssH);

    // Layer 4a: Living Rainbow Hub Centerpiece (Emma's Drawing 2 brought to life!)
    if (biome.id === 'hub') {
      this.drawHubRainbowCenterpiece(
        ctx,
        biome,
        progress,
        elapsedSec,
        entityBoil,
        zigzagBoil,
        camTopLeft,
        scene.hubRainbowCenter,
      );
    }

    // Layer 4b: Interactive Crayon Doodles (frustum-culled)
    const hasSmudgeNpc = biome.npcs.some((n) => n.visualKind === 'grumble-smudge');
    const doodles = biome.doodles;
    for (let i = 0; i < doodles.length; i++) {
      const d = doodles[i];
      // ENG-5: Skip duplicate grumble-smudge trigger ellipse whenever the 12-loop curl NPC is present!
      if (d.type === 'grumble-smudge' && hasSmudgeNpc) continue;
      if (!this.isDoodleVisible(d, viewBounds)) continue;
      this.drawDoodle(
        ctx,
        d,
        creature,
        elapsedSec,
        entityBoil,
        zigzagBoil,
        camTopLeft,
        scene.nearPortalId === d.id,
      );
    }

    // Layer 4c & Layer 5: Storybook NPCs + Wigglebean (CR-8: sandwich hugged NPC between back & front legs!)
    const npcs = biome.npcs;
    let huggedNpc: NpcEntity | null = null;
    if (creature.mood === 'hug') {
      let bestDist = 175;
      for (let i = 0; i < npcs.length; i++) {
        const npc = npcs[i];
        const d = Math.hypot(npc.position.x - creature.pos.x, npc.position.y - creature.pos.y);
        if (d < bestDist) {
          bestDist = d;
          huggedNpc = npc;
        }
      }
    }

    const renderSingleNpc = (npc: NpcEntity) => {
      if (
        npc.position.x < viewBounds.minX - 110 ||
        npc.position.x > viewBounds.maxX + 110 ||
        npc.position.y < viewBounds.minY - 110 ||
        npc.position.y > viewBounds.maxY + 110
      ) {
        return;
      }
      this.drawSoftShadow(
        ctx,
        npc.position.x,
        npc.position.y + (npc.radius ?? 32) * 0.85,
        (npc.radius ?? 32) * 0.95,
        0.22,
      );
      if (this.entityRenderers.drawNpc) {
        this.entityRenderers.drawNpc(ctx, npc, entityBoil, elapsedSec, creature.pos);
      } else {
        this.drawFallbackNpc(ctx, npc, entityBoil, elapsedSec, camTopLeft);
      }
    };

    for (let i = 0; i < npcs.length; i++) {
      if (npcs[i] === huggedNpc) continue;
      renderSingleNpc(npcs[i]);
    }

    // Layer 5: Wigglebean Wax Trail, Ground Shadow, Glow/Paint Pulse & 18-Leg IK Hero
    this.drawCreatureTrail(ctx, creature);
    this.drawCreatureAuras(ctx, creature, entityBoil, elapsedSec);
    if (creature.grounded || creature.climbingNormal) {
      this.drawSoftShadow(
        ctx,
        creature.pos.x,
        creature.pos.y + creature.radius * 0.92,
        creature.radius * 0.9,
        0.24,
      );
    }

    const invokeWigglebean = (layer: CreatureRenderLayer) => {
      if (this.entityRenderers.drawWigglebean) {
        this.entityRenderers.drawWigglebean(ctx, creature, entityBoil, elapsedSec, layer);
      } else {
        this.drawFallbackWigglebean(ctx, creature, entityBoil, elapsedSec, layer);
      }
    };

    if (huggedNpc) {
      // CR-8 Sandwich: Back legs + Body -> Hugged Friend -> Front wrap legs!
      invokeWigglebean('back');
      renderSingleNpc(huggedNpc);
      invokeWigglebean('front');
    } else {
      invokeWigglebean('all');
    }

    // Layer 6: Pooled Wax-Crayon & Studio Ghibli Ambient Life Particles
    this.particles.render(ctx, viewBounds, entityBoil);

    ctx.restore();

    // ------------------------------------------------------------------------
    // Layer 7: World-Locked Paper-Tooth Multiply Overlay + Warm Vignette
    // ------------------------------------------------------------------------
    this.paper.drawOverlay(ctx, cssW, cssH, camTopLeft.x, camTopLeft.y, 0.19);

    // ------------------------------------------------------------------------
    // Layer 8: Physical Sketchbook Page-Turn Curl Transition
    // ------------------------------------------------------------------------
    if (this.pageTurn.isActive()) {
      this.pageTurn.render(ctx, cssW, cssH, reducedMotion);
    }

    // Adaptive 60fps Quality Governor
    if (t0 > 0) {
      const elapsedMs = performance.now() - t0;
      this.renderTimeEmaMs = this.renderTimeEmaMs * 0.9 + elapsedMs * 0.1;
      if (this.renderTimeEmaMs > 14.5) {
        this.highLoadFrames++;
        if (this.highLoadFrames > 25 && !this.reducedTier) {
          this.reducedTier = true;
          this.colorBloom.setMaskScale(0.35);
          this.particles.setQualityCap(96);
        }
      } else {
        this.highLoadFrames = Math.max(0, this.highLoadFrames - 1);
      }
    }
  }

  // ==========================================================================
  // Layer 1: Parallax Storybook Backdrop + Graceful Procedural Fallback
  // ==========================================================================

  private ensureBackdrop(assetUrl: string): CachedBackdrop | null {
    if (!assetUrl) return null;
    const existing = this.backdrops.get(assetUrl);
    if (existing) return existing;

    const img = new Image();
    img.decoding = 'async';
    const entry: CachedBackdrop = {
      full: img,
      sketch: document.createElement('canvas'),
      ready: false,
    };
    this.backdrops.set(assetUrl, entry);

    img.onload = () => {
      const finalize = () => {
        const w = Math.min(1280, img.naturalWidth || 1280);
        const h = Math.min(720, img.naturalHeight || 720);
        entry.sketch = ColorBloom.buildWarmSketchCanvas(img, w, h);
        entry.ready = true;
      };
      if (typeof img.decode === 'function') {
        img.decode().then(finalize).catch(finalize);
      } else {
        finalize();
      }
    };
    img.onerror = () => {
      entry.ready = false;
    };
    img.src = assetUrl;
    return entry;
  }

  private drawParallaxBackdrop(
    ctx: CanvasRenderingContext2D,
    cssW: number,
    cssH: number,
    biome: BiomeDefinition,
    desaturated: boolean,
  ): void {
    const entry = this.ensureBackdrop(biome.backdropAsset);
    const bounds = biome.worldBounds;
    const worldW = Math.max(cssW, bounds.maxX - bounds.minX);
    const worldH = Math.max(cssH, bounds.maxY - bounds.minY);
    const camFracX = Math.max(0, Math.min(1, (this.camera.state.x - bounds.minX) / Math.max(1, bounds.maxX - bounds.minX)));
    const camFracY = Math.max(0, Math.min(1, (this.camera.state.y - bounds.minY) / Math.max(1, bounds.maxY - bounds.minY)));

    if (entry && entry.ready) {
      const src = desaturated ? entry.sketch : entry.full;
      const srcW = src instanceof HTMLImageElement ? src.naturalWidth : src.width;
      const srcH = src instanceof HTMLImageElement ? src.naturalHeight : src.height;
      if (srcW > 0 && srcH > 0) {
        // SPEC-6 exact scale-to-cover including parallax travel (0.22x X, 0.12x Y) — zero exposed edges!
        const coverScale = Math.max(
          (cssW + 0.22 * Math.max(0, worldW - cssW)) / srcW,
          (cssH + 0.12 * Math.max(0, worldH - cssH)) / srcH,
        );
        const drawW = srcW * coverScale;
        const drawH = srcH * coverScale;
        const slackX = Math.max(0, drawW - cssW);
        const slackY = Math.max(0, drawH - cssH);
        const dx = -slackX * camFracX;
        const dy = -slackY * camFracY;

        ctx.save();
        ctx.globalAlpha = desaturated ? 0.92 : 0.9;
        ctx.drawImage(src, dx, dy, drawW, drawH);

        // SPEC-6 Per-Biome Atmospheric Cream Haze Gradient (keeps L1 in 35-55% contrast band
        // so hero #B4527F outline & foreground doodles maintain >= 3.0:1 contrast everywhere!)
        const hazeProfile =
          biome.id === 'violet'
            ? { top: 0.3, mid: 0.38, bot: 0.24 }
            : biome.id === 'red'
              ? { top: 0.22, mid: 0.36, bot: 0.25 }
              : biome.id === 'green'
                ? { top: 0.2, mid: 0.34, bot: 0.24 }
                : { top: 0.18, mid: 0.3, bot: 0.22 };

        const hazeGrad = ctx.createLinearGradient(0, 0, 0, cssH);
        hazeGrad.addColorStop(0, `rgba(251, 246, 236, ${hazeProfile.top})`);
        hazeGrad.addColorStop(0.58, `rgba(251, 246, 236, ${hazeProfile.mid})`);
        hazeGrad.addColorStop(1, `rgba(251, 246, 236, ${hazeProfile.bot})`);
        ctx.fillStyle = hazeGrad;
        ctx.globalAlpha = 1;
        ctx.fillRect(0, 0, cssW, cssH);
        ctx.restore();
        return;
      }
    }

    // Graceful instant procedural oil-pastel horizon fallback while image decodes or offline
    ctx.save();
    const hillColor = desaturated ? EMMA_PALETTE.paper.graphiteWash : biome.palette.secondary;
    const farColor = desaturated ? EMMA_PALETTE.paper.toothShadow : biome.skyTint;
    const parallaxX = -this.camera.state.x * 0.18;

    ctx.globalAlpha = 0.36;
    ctx.fillStyle = farColor;
    ctx.beginPath();
    ctx.moveTo(0, cssH);
    for (let x = -40; x <= cssW + 40; x += 48) {
      const y = cssH * 0.68 + Math.sin((x - parallaxX) * 0.0045) * 42;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(cssW, cssH);
    ctx.closePath();
    ctx.fill();

    ctx.globalAlpha = 0.24;
    ctx.fillStyle = hillColor;
    ctx.beginPath();
    ctx.moveTo(0, cssH);
    for (let x = -40; x <= cssW + 40; x += 48) {
      const y = cssH * 0.78 + Math.cos((x - parallaxX * 1.5) * 0.0055) * 34;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(cssW, cssH);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // ==========================================================================
  // Layer 3: 3-Frame Offscreen Terrain Chunk Cache (60fps Secret Sauce!)
  // ==========================================================================

  private drawCachedTerrain(
    ctx: CanvasRenderingContext2D,
    biome: BiomeDefinition,
    viewBounds: Bounds,
    boilFrame: BoilFrame,
    muted: boolean,
  ): void {
    const startIdx = Math.floor(viewBounds.minX / CHUNK_WIDTH);
    const endIdx = Math.floor(viewBounds.maxX / CHUNK_WIDTH);

    for (let idx = startIdx; idx <= endIdx; idx++) {
      let chunk = this.terrainChunks.get(idx);
      if (!chunk) {
        chunk = this.bakeTerrainChunk(biome, idx);
        this.terrainChunks.set(idx, chunk);
      }
      const canvas =
        muted && chunk.mutedCanvases
          ? chunk.mutedCanvases[boilFrame]
          : chunk.fullCanvases[boilFrame];
      // ENG-1: Blit ONLY the exact non-overlapping [CHUNK_PAD, CHUNK_PAD + CHUNK_WIDTH] slice
      // so adjacent 512px terrain chunks NEVER double-composite or show vertical seam stripes!
      ctx.drawImage(
        canvas,
        CHUNK_PAD,
        0,
        CHUNK_WIDTH,
        canvas.height,
        chunk.xStart,
        chunk.yStart - CHUNK_PAD,
        CHUNK_WIDTH,
        canvas.height,
      );
    }
  }

  private bakeTerrainChunk(biome: BiomeDefinition, chunkIndex: number): TerrainChunk {
    const xStart = chunkIndex * CHUNK_WIDTH;
    const xEnd = xStart + CHUNK_WIDTH;
    const yStart = biome.worldBounds.minY;
    const height = Math.max(256, Math.ceil(biome.worldBounds.maxY - biome.worldBounds.minY));
    const cw = CHUNK_WIDTH + CHUNK_PAD * 2;
    const ch = height + CHUNK_PAD * 2;

    // Filter segments intersecting this chunk
    const intersecting: TerrainSegment[] = [];
    for (let i = 0; i < biome.terrain.length; i++) {
      const seg = biome.terrain[i];
      let minX = Infinity;
      let maxX = -Infinity;
      for (let p = 0; p < seg.points.length; p++) {
        const px = seg.points[p].x;
        if (px < minX) minX = px;
        if (px > maxX) maxX = px;
      }
      if (maxX >= xStart - CHUNK_PAD && minX <= xEnd + CHUNK_PAD) {
        intersecting.push(seg);
      }
    }

    const bakeTriplet = (muted: boolean): [HTMLCanvasElement, HTMLCanvasElement, HTMLCanvasElement] => {
      const triplet: HTMLCanvasElement[] = [];
      for (let f = 0; f < 3; f++) {
        const c = document.createElement('canvas');
        c.width = cw;
        c.height = ch;
        const cctx = c.getContext('2d');
        if (cctx && intersecting.length > 0) {
          cctx.save();
          cctx.translate(-(xStart - CHUNK_PAD), -(yStart - CHUNK_PAD));
          for (let i = 0; i < intersecting.length; i++) {
            this.renderTerrainSegment(cctx, intersecting[i], f as BoilFrame, muted, biome);
          }
          cctx.restore();
        }
        triplet.push(c);
      }
      return triplet as [HTMLCanvasElement, HTMLCanvasElement, HTMLCanvasElement];
    };

    return {
      index: chunkIndex,
      xStart,
      yStart,
      width: CHUNK_WIDTH,
      height,
      fullCanvases: bakeTriplet(false),
      mutedCanvases: this.needsMutedTerrain ? bakeTriplet(true) : null,
    };
  }

  private renderTerrainSegment(
    ctx: CanvasRenderingContext2D,
    seg: TerrainSegment,
    boilFrame: BoilFrame,
    muted: boolean,
    biome: BiomeDefinition,
  ): void {
    if (seg.points.length < 2) return;
    const seed = hashString(seg.id);

    // On the Rainbow Hub, each walkable arch ('hub-arch-<color>' & 'hub-red-hearth-dome')
    // illuminates dynamically into vibrant wax impasto as Emma restores that color!
    let hubArchMuted = false;
    if (biome.id === 'hub' && seg.startsMuted) {
      if (seg.id === 'hub-red-hearth-dome') {
        hubArchMuted = !this.activeRestoredColors.has('red');
      } else if (seg.id.startsWith('hub-arch-')) {
        const c = seg.id.slice('hub-arch-'.length) as RainbowColor;
        hubArchMuted = !this.activeRestoredColors.has(c);
      }
    }

    const useMuted = hubArchMuted || (muted && (seg.startsMuted ?? true));
    const strokeHex = useMuted ? EMMA_PALETTE.paper.graphite : seg.color;
    const fillHex = useMuted
      ? EMMA_PALETTE.paper.graphiteWash
      : seg.fillColor ?? biome.palette.groundFill;
    const strokeW = hubArchMuted ? 6 : (seg.strokeWidth ?? (seg.ribbon ? 9 : 11));

    // 1. ENG-1: Organic tapered pastel hill wash (ZERO hard rectangular boxy curtains!)
    if (seg.closed && seg.points.length >= 3) {
      drawCrayonFill(ctx, seg.points, {
        color: fillHex,
        strokeWidth: 7.5,
        spacing: 8.5,
        pressure: useMuted ? 0.42 : 0.62,
        escapingWisps: 0,
        boilFrame,
        seed: seed + 19,
        alpha: useMuted ? 0.48 : 0.68,
      });
    } else if (!seg.ribbon && seg.fillColor && seg.points.length >= 2 && !hubArchMuted) {
      // Soft tapered pastel skirt (max 74px deep) pinching smoothly to 0px at both ends
      // so terraces and rolling hills melt cleanly into the backdrop with zero 90° edges!
      const pts = seg.points;
      let topY = Infinity;
      let botY = -Infinity;
      for (let i = 0; i < pts.length; i++) {
        if (pts[i].y < topY) topY = pts[i].y;
        if (pts[i].y > botY) botY = pts[i].y;
      }
      const skirtDepth = 72;
      ctx.save();
      const grad = ctx.createLinearGradient(0, topY, 0, botY + skirtDepth);
      grad.addColorStop(0, fillHex);
      grad.addColorStop(0.52, fillHex);
      grad.addColorStop(1, 'rgba(251, 246, 236, 0)');
      ctx.globalAlpha = useMuted ? 0.16 : 0.3;
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) {
        ctx.lineTo(pts[i].x, pts[i].y);
      }
      for (let i = pts.length - 1; i >= 0; i--) {
        const frac = pts.length > 1 ? i / (pts.length - 1) : 0.5;
        const endTaper = Math.pow(Math.sin(Math.PI * frac), 0.42);
        ctx.lineTo(pts[i].x, pts[i].y + skirtDepth * endTaper);
      }
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // 2. Primary multi-pass wax crayon terrain contour
    // ENG-2: Unrestored Hub arches & muted hills render as warm hand-sketched dashed graphite arcs
    // (ZERO mechanical railroad-track tick spikes!)
    if (hubArchMuted || useMuted) {
      const dashStride = Math.max(2, Math.floor(seg.points.length / 10));
      for (let i = 0; i < seg.points.length - 1; i += dashStride) {
        const end = Math.min(seg.points.length, i + Math.max(2, Math.ceil(dashStride * 0.65)));
        const sub = seg.points.slice(i, end);
        if (sub.length >= 2) {
          drawCrayonCurve(ctx, sub, {
            color: EMMA_PALETTE.paper.graphite,
            width: hubArchMuted ? 5.5 : Math.min(7.5, strokeW * 0.72),
            pressure: 0.44,
            roughness: 0.9,
            passes: 1,
            taperEnd: 0.55,
            alpha: hubArchMuted ? 0.36 : 0.58,
            boilFrame,
            seed: seed + i * 13,
          });
        }
      }
    } else {
      drawCrayonCurve(ctx, seg.points, {
        color: strokeHex,
        width: strokeW,
        pressure: 0.84,
        roughness: 1.05,
        passes: 3,
        taperEnd: 0.92,
        waxSheen: Boolean(seg.bouncy) || seg.id.startsWith('hub-arch-'),
        alpha: 1,
        closed: seg.closed,
        boilFrame,
        seed,
      });
    }

    // 3. Tactile visual affordances for ages 4-7!
    if (seg.bouncy && !useMuted) {
      // Cheerful springy golden highlight accent just below bouncy surfaces
      const accentPts = seg.points.map((p) => ({ x: p.x, y: p.y + 8 }));
      drawCrayonCurve(ctx, accentPts, {
        color: EMMA_PALETTE.rainbow.yellow.primary,
        width: 4.5,
        pressure: 0.78,
        roughness: 1.0,
        passes: 1,
        taperEnd: 0.85,
        boilFrame,
        seed: seed + 41,
      });
    } else if (seg.ribbon && !useMuted) {
      // Airy cream underline showing Wigglebean can jump UP through one-way ribbons!
      const underPts = seg.points.map((p) => ({ x: p.x, y: p.y + 6 }));
      drawCrayonCurve(ctx, underPts, {
        color: EMMA_PALETTE.paper.cream,
        width: 4,
        pressure: 0.55,
        passes: 1,
        taperEnd: 0.85,
        alpha: 0.7,
        boilFrame,
        seed: seed + 53,
      });
    }
  }

  // ==========================================================================
  // Layer 4a: Living Rainbow Hub Centerpiece (Directly from Emma's Drawing 2!)
  // ==========================================================================

  private drawHubRainbowCenterpiece(
    ctx: CanvasRenderingContext2D,
    biome: BiomeDefinition,
    progress: SaveProgress,
    elapsedSec: number,
    boilFrame: BoilFrame,
    zigzagBoil: BoilFrame,
    worldLock: Vec2,
    centerOverride?: Vec2,
  ): void {
    // Pixel-perfect alignment with src/world/hubPage.ts walkable arches:
    // HUB_RAINBOW_CENTER = (1300, 1085), HUB_SPIRAL_SUN_POS = (2285, 790)
    const hasHubArches = biome.terrain.some((t) => t.id === 'hub-arch-red');
    const cx = centerOverride?.x ?? (hasHubArches ? 1300 : (biome.worldBounds.minX + biome.worldBounds.maxX) * 0.5);
    const cy = centerOverride?.y ?? (hasHubArches ? 1085 : biome.worldBounds.maxY - 190);
    const sunX = hasHubArches ? 2285 : cx + 395;
    const sunY = hasHubArches ? 790 : cy - 175;

    const restored = new Set<RainbowColor>(progress.restoredColors);
    const restoredCount = restored.size;

    // PERF-1: Pre-bake the heavy static Hub artwork (pink sky zigzags, scribbled red hearth dome,
    // charcoal wiggle, emerald right-flank bush) into a 3-frame offscreen cache (~0.3ms blit/frame!)
    const cacheKey = `${cx},${cy},${hasHubArches ? 1 : 0},${progress.restoredColors.join(',')}`;
    if (!this.hubStaticCache || this.hubStaticCache.key !== cacheKey) {
      const originX = cx - 840;
      const originY = cy - 700;
      const w = 1680;
      const h = 760;
      const canvases: HTMLCanvasElement[] = [];

      for (let f = 0; f < 3; f++) {
        const bf = f as BoilFrame;
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        const hctx = c.getContext('2d');
        if (hctx) {
          hctx.save();
          hctx.translate(-originX, -originY);

          // 1. Swirling Orchid-Pink Sky Ribbons arching behind Emma's Rainbow Dome
          const zigzagAlpha = restored.has('violet') ? 0.88 : 0.24 + restoredCount * 0.09;
          const leftZig: Vec2[] = [
            { x: cx - 720, y: cy - 60 },
            { x: cx - 640, y: cy - 290 },
            { x: cx - 470, y: cy - 495 },
            { x: cx - 220, y: cy - 610 },
          ];
          drawZigzagBolt(hctx, leftZig, {
            color: restored.has('violet') ? EMMA_PALETTE.rainbow.violet.soft : EMMA_PALETTE.paper.graphite,
            accentColor: EMMA_PALETTE.rainbow.violet.magenta,
            width: 7,
            amplitude: 24,
            wavelength: 48,
            overshootLoops: true,
            alpha: zigzagAlpha,
            boilFrame: bf,
            seed: 901,
          });

          const rightZig: Vec2[] = [
            { x: cx + 220, y: cy - 605 },
            { x: cx + 485, y: cy - 490 },
            { x: cx + 655, y: cy - 275 },
            { x: cx + 725, y: cy - 60 },
          ];
          drawZigzagBolt(hctx, rightZig, {
            color: restored.has('violet') ? EMMA_PALETTE.rainbow.violet.soft : EMMA_PALETTE.paper.graphite,
            accentColor: EMMA_PALETTE.rainbow.violet.magenta,
            width: 6.5,
            amplitude: 20,
            wavelength: 50,
            overshootLoops: true,
            alpha: zigzagAlpha,
            boilFrame: bf,
            seed: 907,
          });

          // 2. Innermost Fiery Red Impasto Core Dome Fill
          const redLit = restored.has('red');
          const domeRx = hasHubArches ? 168 : 98;
          const domeRy = hasHubArches ? 106 : 82;
          const domePts: Vec2[] = [];
          for (let i = 0; i <= 14; i++) {
            const a = Math.PI + (i / 14) * Math.PI;
            domePts.push({ x: cx + Math.cos(a) * domeRx, y: cy + Math.sin(a) * domeRy });
          }
          if (redLit) {
            drawCrayonFill(hctx, domePts, {
              color: EMMA_PALETTE.rainbow.red.primary,
              deepColor: EMMA_PALETTE.rainbow.red.deep,
              strokeWidth: 12,
              spacing: 9,
              pressure: 0.92,
              boilFrame: bf,
              seed: 960,
            });
            drawCrayonCurve(
              hctx,
              [
                { x: cx - 44, y: cy - 34 },
                { x: cx - 14, y: cy - 52 },
                { x: cx + 16, y: cy - 32 },
                { x: cx + 42, y: cy - 44 },
              ],
              {
                color: EMMA_PALETTE.hero.hairCharcoal,
                width: 5,
                pressure: 0.82,
                passes: 2,
                boilFrame: bf,
                seed: 963,
              },
            );
          }

          // 3. Emma's lush vertical emerald meadow bush flourish on the right rainbow flank!
          if (restored.has('green')) {
            const bushPts: Vec2[] = [
              { x: cx + 430, y: cy - 18 },
              { x: cx + 455, y: cy - 138 },
              { x: cx + 505, y: cy - 120 },
              { x: cx + 492, y: cy - 14 },
            ];
            drawCrayonFill(hctx, bushPts, {
              color: EMMA_PALETTE.rainbow.green.primary,
              deepColor: EMMA_PALETTE.rainbow.green.deep,
              strokeWidth: 10,
              spacing: 8,
              angleDeg: -82,
              pressure: 0.86,
              boilFrame: bf,
              seed: 974,
            });
          }

          hctx.restore();
        }
        canvases.push(c);
      }

      this.hubStaticCache = {
        key: cacheKey,
        originX,
        originY,
        width: w,
        height: h,
        canvases: canvases as [HTMLCanvasElement, HTMLCanvasElement, HTMLCanvasElement],
      };
    }

    // Single fast blit for the entire static Hub rainbow artwork!
    ctx.drawImage(
      this.hubStaticCache.canvases[zigzagBoil],
      this.hubStaticCache.originX,
      this.hubStaticCache.originY,
    );

    // 4. Emma's Iconic Terracotta Spiral Sun on the Right Meadow (3-frame cached sprite + live spin!)
    const sunLit = restored.has('orange') || restoredCount >= 1;
    const sunKey = `hub-sun|${sunLit ? 1 : 0}`;
    const sunSprite = this.getOrBakeSprite(sunKey, 128, 165, (sctx, bf) => {
      drawSpiralSun(sctx, 0, -24, 62, {
        color: sunLit ? EMMA_PALETTE.rainbow.orange.soft : EMMA_PALETTE.paper.graphite,
        deepColor: sunLit ? EMMA_PALETTE.rainbow.orange.deep : EMMA_PALETTE.paper.graphite,
        loopColor: sunLit ? EMMA_PALETTE.rainbow.yellow.soft : EMMA_PALETTE.paper.graphiteWash,
        turns: 2.5,
        strokeWidth: 8.5,
        rotation: 0,
        includeHangingLoops: true,
        glowIntensity: sunLit ? 0.8 : 0.14,
        timeSec: bf * 0.5,
        boilFrame: bf,
        seed: 991,
      });
    });
    ctx.save();
    ctx.translate(sunX, sunY + 24);
    ctx.rotate(Math.sin(elapsedSec * (sunLit ? 0.65 : 0.2)) * 0.12);
    ctx.drawImage(sunSprite.canvases[boilFrame], -sunSprite.halfW, -sunSprite.halfH);
    ctx.restore();

    // 5. Post-Finale Celebration: 6 Radiant Rainbow Stars crowning the outer aura!
    if (progress.finaleCompleted) {
      for (let i = 0; i < RAINBOW_COLORS.length; i++) {
        const a = Math.PI * 1.14 + (i / (RAINBOW_COLORS.length - 1)) * Math.PI * 0.72;
        const sx = cx + Math.cos(a) * (hasHubArches ? 710 : 295);
        const sy = cy + Math.sin(a) * (hasHubArches ? 555 : 285) + Math.sin(elapsedSec * 3 + i) * 6;
        drawCrayonStar(ctx, sx, sy, 13, {
          color: EMMA_PALETTE.rainbow[RAINBOW_COLORS[i]].primary,
          width: 3.5,
          filled: true,
          boilFrame,
          seed: 1010 + i,
          worldLock,
        });
      }
    }
  }

  // ==========================================================================
  // Layer 4b: All 12 Interactive Crayon Doodles
  // ==========================================================================

  private isDoodleVisible(d: InteractiveDoodle, viewBounds: Bounds): boolean {
    const pad = Math.max(120, d.radius * 3);
    if (d.pathPoints && d.pathPoints.length > 0) {
      for (let i = 0; i < d.pathPoints.length; i++) {
        const p = d.pathPoints[i];
        if (
          p.x >= viewBounds.minX - pad &&
          p.x <= viewBounds.maxX + pad &&
          p.y >= viewBounds.minY - pad &&
          p.y <= viewBounds.maxY + pad
        ) {
          return true;
        }
      }
    }
    return (
      d.position.x >= viewBounds.minX - pad &&
      d.position.x <= viewBounds.maxX + pad &&
      d.position.y >= viewBounds.minY - pad &&
      d.position.y <= viewBounds.maxY + pad
    );
  }

  private drawDoodle(
    ctx: CanvasRenderingContext2D,
    d: InteractiveDoodle,
    creature: CreatureState,
    elapsedSec: number,
    boilFrame: BoilFrame,
    zigzagBoil: BoilFrame,
    worldLock: Vec2,
    isNearPortal: boolean,
  ): void {
    const seed = hashString(d.id);
    const phase = d.phase ?? (seed % 100) * 0.1;
    const resolved = resolveDoodleColor(d.color);
    const activeHex = d.painted || d.activated ? resolved.primary : EMMA_PALETTE.paper.graphite;
    const softHex = d.painted || d.activated ? resolved.soft : EMMA_PALETTE.paper.graphiteWash;
    const bloom = Math.max(0, Math.min(1, d.bloomProgress));
    const { x, y } = d.position;

    switch (d.type) {
      case 'flower': {
        const sway = Math.sin(elapsedSec * 2.1 + phase) * (4 + bloom * 5);
        const giggleDance = creature.giggleTimer > 0 ? Math.sin(elapsedSec * 16 + phase) * 8 : 0;
        const headX = x + sway + giggleDance;
        const headY = y - d.radius * (0.88 + bloom * 0.46);
        const stemColor = d.painted ? EMMA_PALETTE.rainbow.green.primary : EMMA_PALETTE.paper.graphite;

        // Graceful curving crayon stem
        drawCrayonCurve(
          ctx,
          [
            { x, y: y + d.radius * 0.35 },
            { x: x + (sway + giggleDance) * 0.45, y: (y + headY) * 0.5 },
            { x: headX, y: headY },
          ],
          {
            color: stemColor,
            width: 4.8,
            pressure: d.painted ? 0.78 : 0.58,
            taperEnd: 0.65,
            boilFrame,
            seed,
            worldLock,
          },
        );

        // ENG-2: Two cute curving crayon leaves flanking the stem
        const leafY = y - d.radius * 0.15;
        drawCrayonCurve(
          ctx,
          [
            { x: x - 1, y: leafY },
            { x: x - 12, y: leafY - 7 },
            { x: x - 18, y: leafY - 2 },
          ],
          {
            color: stemColor,
            width: 4.5,
            pressure: d.painted ? 0.74 : 0.54,
            taperEnd: 0.32,
            boilFrame,
            seed: seed + 3,
            worldLock,
          },
        );
        drawCrayonCurve(
          ctx,
          [
            { x: x + 1, y: leafY + 4 },
            { x: x + 12, y: leafY - 3 },
            { x: x + 18, y: leafY + 2 },
          ],
          {
            color: stemColor,
            width: 4.5,
            pressure: d.painted ? 0.74 : 0.54,
            taperEnd: 0.32,
            boilFrame,
            seed: seed + 4,
            worldLock,
          },
        );

        if (!d.painted && bloom < 0.25) {
          // ENG-2: Sleepy closed teardrop flower bud (warm sketch + subtle hint of color!)
          const budPts: Vec2[] = [
            { x: headX, y: headY + 6 },
            { x: headX - 9, y: headY - 2 },
            { x: headX - 6, y: headY - 14 },
            { x: headX + 1, y: headY - 19 },
            { x: headX + 8, y: headY - 13 },
            { x: headX + 9, y: headY - 1 },
          ];
          drawCrayonFill(ctx, budPts, {
            color: resolved.soft,
            strokeWidth: 3.8,
            spacing: 4.8,
            escapingWisps: 0,
            alpha: 0.55,
            boilFrame,
            seed: seed + 15,
            worldLock,
          });
          drawCrayonCurve(ctx, budPts, {
            color: EMMA_PALETTE.paper.graphite,
            width: 3.6,
            pressure: 0.62,
            closed: true,
            boilFrame,
            seed: seed + 16,
            worldLock,
          });
        } else {
          // Joyful unfurling 5-petal crayon blossom!
          const petalCount = 5;
          const petalDist = 4 + bloom * d.radius * 0.52;
          const petalR = 5 + bloom * (d.radius * 0.36);
          for (let p = 0; p < petalCount; p++) {
            const a = (p / petalCount) * Math.PI * 2 + elapsedSec * 0.25 * bloom + phase;
            drawCrayonCircle(ctx, headX + Math.cos(a) * petalDist, headY + Math.sin(a) * petalDist, petalR, {
              color: activeHex,
              fillColor: d.painted ? softHex : undefined,
              width: 3.5,
              pressure: d.painted ? 0.8 : 0.52,
              segments: 18,
              boilFrame,
              seed: seed + p * 7,
              worldLock,
            });
          }
          drawCrayonCircle(ctx, headX, headY, 5 + bloom * 3, {
            color: d.painted ? EMMA_PALETTE.rainbow.yellow.primary : EMMA_PALETTE.paper.graphite,
            fillColor: d.painted ? EMMA_PALETTE.rainbow.yellow.soft : undefined,
            width: 3.5,
            segments: 16,
            boilFrame,
            seed: seed + 99,
            worldLock,
          });
        }
        break;
      }

      case 'trampoline': {
        // ENG-2 + PERF-1: 3-frame cached scalloped poppy/mushroom bounce cushion with live squish!
        const pulse = d.activated ? Math.sin(elapsedSec * 14) * 0.12 : Math.sin(elapsedSec * 2.5 + phase) * 0.04;
        const rx = d.radius * 1.12;
        const ry = Math.max(13, d.radius * 0.5);
        const spriteKey = `tramp|${d.id}|${d.painted ? 1 : 0}`;
        const sprite = this.getOrBakeSprite(spriteKey, Math.ceil(rx + 26), Math.ceil(ry * 2.2 + 24), (sctx, bf) => {
          drawCrayonCurve(
            sctx,
            [
              { x: -3, y: ry * 0.35 },
              { x: -11, y: ry * 0.85 },
              { x: 10, y: ry * 1.18 },
              { x: -8, y: ry * 1.48 },
              { x: 4, y: ry * 1.65 },
            ],
            {
              color: d.painted ? EMMA_PALETTE.rainbow.green.primary : EMMA_PALETTE.paper.graphite,
              width: 5.5,
              pressure: 0.78,
              taperEnd: 0.65,
              boilFrame: bf,
              seed: seed + 1,
            },
          );
          const capPts: Vec2[] = [];
          const steps = 22;
          for (let i = 0; i <= steps; i++) {
            const frac = i / steps;
            const a = Math.PI + frac * Math.PI;
            const scallop = 1 + 0.08 * Math.sin(frac * Math.PI * 5);
            capPts.push({
              x: Math.cos(a) * rx * scallop,
              y: 4 + Math.sin(a) * ry * 1.25 * scallop,
            });
          }
          capPts.push({ x: rx * 0.85, y: 9 }, { x: 0, y: 12 }, { x: -rx * 0.85, y: 9 });
          drawCrayonFill(sctx, capPts, {
            color: d.painted ? resolved.primary : EMMA_PALETTE.paper.graphiteWash,
            deepColor: d.painted ? resolved.deep : undefined,
            strokeWidth: 6.5,
            spacing: 6.2,
            escapingWisps: 0,
            baseWashAlpha: 0.25,
            boilFrame: bf,
            seed: seed + 2,
          });
          drawCrayonCurve(sctx, capPts, {
            color: activeHex,
            width: 6,
            closed: true,
            waxSheen: true,
            boilFrame: bf,
            seed,
          });
          if (d.painted) {
            sctx.fillStyle = EMMA_PALETTE.paper.cream;
            sctx.globalAlpha = 0.88;
            sctx.beginPath();
            sctx.ellipse(-rx * 0.38, -ry * 0.28, 5.5, 4, -0.2, 0, Math.PI * 2);
            sctx.ellipse(rx * 0.06, -ry * 0.56, 6.2, 4.4, 0.1, 0, Math.PI * 2);
            sctx.ellipse(rx * 0.42, -ry * 0.22, 4.8, 3.6, 0.25, 0, Math.PI * 2);
            sctx.fill();
          }
        });
        ctx.save();
        ctx.translate(x, y);
        ctx.scale(1 - pulse * 0.6, 1 + pulse);
        ctx.drawImage(sprite.canvases[boilFrame], -sprite.halfW, -sprite.halfH);
        ctx.restore();
        break;
      }

      case 'chime': {
        // ENG-2: Whimsical swaying hanging crayon wind-chime bells / glowing teardrop charms!
        const swing = Math.sin(elapsedSec * (d.activated ? 7.5 : 1.7) + phase) * (d.activated ? 0.26 : 0.08);
        const topY = y - 24;
        // Delicate curved golden-terracotta crayon branch hook
        drawCrayonCurve(
          ctx,
          [
            { x: x - 22, y: topY + 4 },
            { x: x - 6, y: topY - 4 },
            { x: x + 10, y: topY - 3 },
            { x: x + 22, y: topY + 3 },
          ],
          {
            color: EMMA_PALETTE.rainbow.orange.terracotta,
            width: 4.5,
            taperEnd: 0.45,
            boilFrame,
            seed,
            worldLock,
          },
        );

        const bells = [
          { ox: -13, len: 18, r: 7.5, tint: resolved.primary },
          { ox: 0, len: 25, r: 9.0, tint: d.painted ? EMMA_PALETTE.rainbow.yellow.primary : resolved.primary },
          { ox: 13, len: 20, r: 7.5, tint: resolved.soft },
        ];
        for (let b = 0; b < bells.length; b++) {
          const bell = bells[b];
          const ang = swing * (0.8 + b * 0.18);
          const bx = x + bell.ox + Math.sin(ang) * bell.len;
          const by = topY + Math.cos(ang) * bell.len;
          // Dainty thread
          drawCrayonLine(ctx, x + bell.ox, topY, bx, by - bell.r * 0.6, {
            color: EMMA_PALETTE.paper.graphite,
            width: 1.8,
            pressure: 0.5,
            passes: 1,
            taperEnd: 0.7,
            boilFrame,
            seed: seed + b * 11,
            worldLock,
          });
          // Hanging teardrop crayon bell charm!
          const bellPts: Vec2[] = [
            { x: bx, y: by - bell.r },
            { x: bx + bell.r * 0.85, y: by + bell.r * 0.35 },
            { x: bx + bell.r * 0.45, y: by + bell.r * 0.95 },
            { x: bx - bell.r * 0.45, y: by + bell.r * 0.95 },
            { x: bx - bell.r * 0.85, y: by + bell.r * 0.35 },
          ];
          drawCrayonFill(ctx, bellPts, {
            color: d.painted ? bell.tint : EMMA_PALETTE.paper.graphiteWash,
            strokeWidth: 3.4,
            spacing: 4.2,
            escapingWisps: 0,
            baseWashAlpha: 0.32,
            boilFrame,
            seed: seed + 20 + b * 7,
            worldLock,
          });
          drawCrayonCurve(ctx, bellPts, {
            color: d.painted ? resolved.deep : EMMA_PALETTE.paper.graphite,
            width: 3,
            closed: true,
            boilFrame,
            seed: seed + 30 + b * 7,
            worldLock,
          });
        }
        // Soft chime ring shimmer when freshly rung
        if (d.activated) {
          const ringR = 26 + ((elapsedSec * 28 + phase * 10) % 24);
          const ringAlpha = Math.max(0, 1 - (ringR - 26) / 24) * 0.5;
          drawCrayonCircle(ctx, x, y + 2, ringR, {
            color: resolved.primary,
            width: 2.6,
            passes: 1,
            alpha: ringAlpha,
            boilFrame,
            seed: seed + 88,
            worldLock,
          });
        }
        break;
      }

      case 'vine-anchor': {
        // Sprout pod base
        drawCrayonCircle(ctx, x, y, 13, {
          color: EMMA_PALETTE.wigglebean.emeraldSprout,
          fillColor: EMMA_PALETTE.wigglebean.emeraldGlow,
          width: 4.5,
          segments: 14,
          boilFrame,
          seed,
          worldLock,
        });
        // Unfurling vine bridge along pathPoints or position -> targetPosition
        const pts: Vec2[] =
          d.pathPoints && d.pathPoints.length >= 2
            ? d.pathPoints
            : d.targetPosition
              ? [d.position, { x: (x + d.targetPosition.x) * 0.5, y: Math.min(y, d.targetPosition.y) - 18 }, d.targetPosition]
              : [];

        if (pts.length >= 2) {
          const growth = d.activated ? Math.max(0.2, bloom) : 0.15;
          const visibleCount = Math.max(2, Math.ceil(pts.length * growth));
          const grownPts = pts.slice(0, visibleCount);
          drawCrayonCurve(ctx, grownPts, {
            color: d.activated ? EMMA_PALETTE.rainbow.green.primary : EMMA_PALETTE.paper.graphite,
            width: d.activated ? 9.5 : 4.5,
            pressure: d.activated ? 0.88 : 0.4,
            passes: d.activated ? 3 : 1,
            alpha: d.activated ? 1 : 0.45,
            boilFrame,
            seed: seed + 13,
            worldLock,
          });
          // Cute leaves along active vine bridge
          if (d.activated) {
            for (let i = 1; i < grownPts.length; i++) {
              const p = grownPts[i];
              const side = i % 2 === 0 ? 1 : -1;
              drawCrayonEllipse(ctx, p.x, p.y + side * 9, 8, 4.5, {
                color: EMMA_PALETTE.rainbow.green.soft,
                width: 3,
                segments: 10,
                boilFrame,
                seed: seed + i * 23,
                worldLock,
              });
            }
          }
        }
        break;
      }

      case 'bubble-geyser': {
        // Swirly cerulean water puddle base
        drawCrayonEllipse(ctx, x, y + 6, d.radius * 1.1, 12, {
          color: EMMA_PALETTE.rainbow.blue.primary,
          fillColor: EMMA_PALETTE.rainbow.blue.soft,
          width: 5.5,
          boilFrame,
          seed,
          worldLock,
        });
        // Rising crayon bubbles column
        const height = d.targetPosition ? Math.abs(y - d.targetPosition.y) : 180;
        for (let b = 0; b < 5; b++) {
          const frac = ((elapsedSec * 0.45 + b * 0.2 + phase) % 1);
          const bx = x + Math.sin(elapsedSec * 2.5 + b * 1.4) * 14;
          const by = y - frac * height;
          const br = 8 + (b % 3) * 5;
          drawCrayonCircle(ctx, bx, by, br, {
            color: EMMA_PALETTE.rainbow.blue.primary,
            width: 3.2,
            pressure: 0.65,
            alpha: (1 - frac * 0.45) * 0.85,
            segments: 14,
            boilFrame,
            seed: seed + b * 17,
            worldLock,
          });
        }
        break;
      }

      case 'zigzag-rail': {
        const railPts =
          d.pathPoints && d.pathPoints.length >= 2
            ? d.pathPoints
            : d.targetPosition
              ? [d.position, d.targetPosition]
              : [
                  { x: x - d.radius, y },
                  { x: x + d.radius, y: y - 40 },
                ];
        drawZigzagBolt(ctx, railPts, {
          color: d.painted || d.activated ? EMMA_PALETTE.rainbow.violet.soft : EMMA_PALETTE.paper.graphite,
          accentColor: EMMA_PALETTE.rainbow.violet.magenta,
          width: 6.5,
          amplitude: 14,
          wavelength: 34,
          overshootLoops: true,
          energyPhase: elapsedSec * 1.1 + phase,
          boilFrame: zigzagBoil,
          seed,
          worldLock,
        });
        break;
      }

      case 'secret-ink': {
        // Hidden golden doodle revealed magically by Yellow Tickle-Glow!
        const dist = Math.hypot(creature.pos.x - x, creature.pos.y - y);
        const glowReveal = creature.bellyGlow > 0.05 && dist < 260 ? (1 - dist / 260) * creature.bellyGlow : 0;
        const vis = d.activated || d.painted ? 1 : Math.max(0.08, Math.min(1, glowReveal * 1.2 + bloom));
        drawCrayonStar(ctx, x, y, d.radius * 0.85, {
          color: vis > 0.3 ? EMMA_PALETTE.rainbow.yellow.primary : EMMA_PALETTE.paper.graphite,
          width: 4.5,
          filled: vis > 0.6,
          alpha: vis,
          boilFrame,
          seed,
          worldLock,
        });
        break;
      }

      case 'sparkle': {
        if (d.activated) break;
        const bob = Math.sin(elapsedSec * 3.4 + phase) * 7;
        const spin = Math.sin(elapsedSec * 2 + phase) * 0.22;
        const half = Math.ceil(d.radius * 2 + 12);
        const sp = this.getOrBakeSprite(`sparkle|${d.id}`, half, half, (sctx, bf) => {
          const grad = sctx.createRadialGradient(0, 0, 2, 0, 0, d.radius * 1.8);
          grad.addColorStop(0, 'rgba(255, 233, 121, 0.45)');
          grad.addColorStop(1, 'rgba(255, 233, 121, 0)');
          sctx.fillStyle = grad;
          sctx.beginPath();
          sctx.arc(0, 0, d.radius * 1.8, 0, Math.PI * 2);
          sctx.fill();
          drawCrayonStar(sctx, 0, 0, d.radius * 0.85, {
            color: resolved.primary,
            width: 4,
            filled: true,
            waxSheen: true,
            boilFrame: bf,
            seed,
          });
        });
        ctx.save();
        ctx.translate(x, y + bob);
        ctx.rotate(spin);
        ctx.drawImage(sp.canvases[boilFrame], -sp.halfW, -sp.halfH);
        ctx.restore();
        break;
      }

      case 'rainbow-shard': {
        if (d.activated) break;
        const bob = Math.sin(elapsedSec * 2.6 + phase) * 9;
        const r = Math.max(24, d.radius);
        const half = Math.ceil(r * 2.6);
        const sp = this.getOrBakeSprite(`shard|${d.id}`, half, half, (sctx, bf) => {
          const grad = sctx.createRadialGradient(0, 0, 4, 0, 0, r * 2.4);
          grad.addColorStop(0, resolved.soft);
          grad.addColorStop(0.45, 'rgba(255, 233, 121, 0.28)');
          grad.addColorStop(1, 'rgba(251, 246, 236, 0)');
          sctx.globalAlpha = 0.78;
          sctx.fillStyle = grad;
          sctx.beginPath();
          sctx.arc(0, 0, r * 2.4, 0, Math.PI * 2);
          sctx.fill();
          sctx.globalAlpha = 1;
          const arcPts: Vec2[] = [];
          for (let i = 0; i <= 10; i++) {
            const a = Math.PI * 1.15 + (i / 10) * Math.PI * 0.7;
            arcPts.push({ x: Math.cos(a) * r, y: r * 0.35 + Math.sin(a) * r });
          }
          drawCrayonCurve(sctx, arcPts, {
            color: resolved.primary,
            width: 14,
            pressure: 0.94,
            passes: 3,
            taperEnd: 0.8,
            waxSheen: true,
            boilFrame: bf,
            seed,
          });
        });
        ctx.drawImage(sp.canvases[boilFrame], x - sp.halfW, y + bob - sp.halfH);
        const ox = x + Math.cos(elapsedSec * 3.1) * (r * 1.25);
        const oy = y + bob + Math.sin(elapsedSec * 3.1) * (r * 0.65);
        ctx.fillStyle = EMMA_PALETTE.rainbow.yellow.primary;
        ctx.beginPath();
        ctx.arc(ox, oy, 5, 0, Math.PI * 2);
        ctx.fill();
        break;
      }

      case 'sticker': {
        if (d.activated) break;
        // ENG-2 + PERF-1: 3-frame cached cream keepsake peel-edge sticker badge + orbiting sparkle!
        const bob = Math.sin(elapsedSec * 2.8 + phase) * 5;
        const sr = Math.max(18, d.radius * 0.96);
        const half = Math.ceil(sr + 22);
        const sp = this.getOrBakeSprite(`sticker|${d.id}`, half, half, (sctx, bf) => {
          sctx.fillStyle = 'rgba(90, 66, 46, 0.16)';
          sctx.beginPath();
          sctx.arc(1, 4, sr + 4, 0, Math.PI * 2);
          sctx.fill();
          sctx.fillStyle = '#FFFDF7';
          sctx.beginPath();
          sctx.arc(0, 0, sr + 3, 0, Math.PI * 2);
          sctx.fill();
          drawCrayonCircle(sctx, 0, 0, sr, {
            color: resolved.primary,
            fillColor: resolved.soft,
            fillPressure: 0.45,
            width: 4.2,
            boilFrame: bf,
            seed,
          });
          drawCrayonHeart(sctx, 0, 1, sr * 0.46, {
            color: resolved.deep,
            width: 2.8,
            filled: true,
            boilFrame: bf,
            seed: seed + 7,
          });
          sctx.fillStyle = '#E8DBC6';
          sctx.beginPath();
          sctx.moveTo(sr * 0.38, sr * 0.84);
          sctx.lineTo(sr * 0.88, sr * 0.36);
          sctx.lineTo(sr * 0.42, sr * 0.4);
          sctx.closePath();
          sctx.fill();
          drawCrayonStar(sctx, sr * 0.86, -sr * 0.76, 6.5, {
            color: EMMA_PALETTE.rainbow.yellow.primary,
            width: 2.2,
            filled: true,
            boilFrame: bf,
            seed: seed + 19,
          });
        });
        ctx.drawImage(sp.canvases[boilFrame], x - sp.halfW, y + bob - sp.halfH);
        break;
      }

      case 'portal': {
        // ENG-2 + PERF-1: 3-frame cached glowing storybook archway + biome mini-emblem!
        const r = Math.max(40, d.radius);
        const pulse = isNearPortal
          ? 1.07 + Math.sin(elapsedSec * 6) * 0.035
          : 1 + Math.sin(elapsedSec * 2.2 + phase) * 0.02;
        const archW = r * 0.86;
        const archH = r * 0.92;
        const halfW = Math.ceil(archW + 24);
        const halfH = Math.ceil(archH + r * 0.55 + 24);

        const sp = this.getOrBakeSprite(`portal|${d.id}|${isNearPortal ? 1 : 0}`, halfW, halfH, (sctx, bf) => {
          const archCenterY = -r * 0.24;
          const archPts: Vec2[] = [];
          archPts.push({ x: -archW, y: r * 0.36 });
          for (let i = 0; i <= 14; i++) {
            const a = Math.PI + (i / 14) * Math.PI;
            archPts.push({
              x: Math.cos(a) * archW,
              y: archCenterY + Math.sin(a) * archH,
            });
          }
          archPts.push({ x: archW, y: r * 0.36 });

          sctx.save();
          sctx.beginPath();
          sctx.moveTo(archPts[0].x, archPts[0].y);
          for (let i = 1; i < archPts.length; i++) sctx.lineTo(archPts[i].x, archPts[i].y);
          sctx.closePath();
          const doorGrad = sctx.createRadialGradient(0, archCenterY, 4, 0, archCenterY, archH * 1.25);
          doorGrad.addColorStop(0, '#FFFDF7');
          doorGrad.addColorStop(0.55, resolved.soft);
          doorGrad.addColorStop(1, resolved.primary);
          sctx.globalAlpha = isNearPortal ? 0.56 : 0.36;
          sctx.fillStyle = doorGrad;
          sctx.fill();
          sctx.restore();

          drawCrayonCurve(sctx, archPts, {
            color: resolved.primary,
            width: isNearPortal ? 10 : 7.8,
            pressure: 0.88,
            passes: 3,
            taperEnd: 0.88,
            waxSheen: isNearPortal,
            boilFrame: bf,
            seed,
          });

          this.drawPortalBiomeEmblem(sctx, d.targetPage, 0, archCenterY, r * 0.34, bf * 0.6, bf, seed);
        });

        ctx.save();
        ctx.translate(x, y);
        ctx.scale(pulse, pulse);
        ctx.drawImage(sp.canvases[boilFrame], -sp.halfW, -sp.halfH);

        // Lightweight rising golden sparkle dots inside doorway
        for (let s = 0; s < 2; s++) {
          const frac = (elapsedSec * 0.5 + s * 0.5 + phase) % 1;
          const sx = Math.sin(elapsedSec * 2.5 + s * 3) * (archW * 0.42);
          const sy = r * 0.18 - frac * (archH * 1.1);
          ctx.globalAlpha = Math.sin(frac * Math.PI) * 0.85;
          ctx.fillStyle = EMMA_PALETTE.rainbow.yellow.primary;
          ctx.beginPath();
          ctx.arc(sx, sy, 3.2, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
        break;
      }

      case 'grumble-smudge': {
        const wobble = Math.sin(elapsedSec * 5 + phase) * 3;
        drawCrayonEllipse(ctx, x + wobble, y, d.radius * 1.15, d.radius * 0.85, {
          color: EMMA_PALETTE.smudge.cocoaPlum,
          fillColor: EMMA_PALETTE.smudge.cocoaPlum,
          fillDeepColor: EMMA_PALETTE.smudge.espresso,
          width: 7,
          boilFrame,
          seed,
          worldLock,
        });
        break;
      }
    }
  }

  /** PERF-1: Lazily bakes a 3-frame boiling-crayon offscreen sprite triplet centered at (halfW, halfH) */
  private getOrBakeSprite(
    key: string,
    halfW: number,
    halfH: number,
    drawFn: (ctx: CanvasRenderingContext2D, boilFrame: BoilFrame) => void,
  ): SpriteTriplet {
    const existing = this.spriteCache.get(key);
    if (existing) return existing;

    if (this.spriteCache.size > 96) {
      this.spriteCache.clear();
    }
    const w = Math.max(8, halfW * 2);
    const h = Math.max(8, halfH * 2);
    const canvases: HTMLCanvasElement[] = [];
    for (let f = 0; f < 3; f++) {
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const sctx = c.getContext('2d');
      if (sctx) {
        sctx.save();
        sctx.translate(halfW, halfH);
        drawFn(sctx, f as BoilFrame);
        sctx.restore();
      }
      canvases.push(c);
    }
    const entry: SpriteTriplet = {
      key,
      halfW,
      halfH,
      canvases: canvases as [HTMLCanvasElement, HTMLCanvasElement, HTMLCanvasElement],
    };
    this.spriteCache.set(key, entry);
    return entry;
  }

  /** ENG-2: Kid-friendly hand-drawn storybook mini-emblem inside every Biome Portal doorway */
  private drawPortalBiomeEmblem(
    ctx: CanvasRenderingContext2D,
    targetPage: PageId | undefined,
    cx: number,
    cy: number,
    r: number,
    elapsedSec: number,
    boilFrame: BoilFrame,
    seed: number,
    worldLock?: Vec2,
  ): void {
    switch (targetPage) {
      case 'red': {
        // Mini crayon poppy blossom
        for (let p = 0; p < 5; p++) {
          const a = (p / 5) * Math.PI * 2 + elapsedSec * 0.35;
          drawCrayonCircle(ctx, cx + Math.cos(a) * r * 0.52, cy + Math.sin(a) * r * 0.52, r * 0.42, {
            color: EMMA_PALETTE.rainbow.red.primary,
            fillColor: EMMA_PALETTE.rainbow.red.soft,
            width: 2.6,
            segments: 14,
            boilFrame,
            seed: seed + 200 + p,
            worldLock,
          });
        }
        drawCrayonCircle(ctx, cx, cy, r * 0.28, {
          color: EMMA_PALETTE.rainbow.yellow.primary,
          fillColor: EMMA_PALETTE.rainbow.yellow.soft,
          width: 2.5,
          segments: 12,
          boilFrame,
          seed: seed + 206,
          worldLock,
        });
        break;
      }
      case 'orange': {
        // Mini terracotta Spiral Sun
        drawSpiralSun(ctx, cx, cy, r * 0.92, {
          color: EMMA_PALETTE.rainbow.orange.soft,
          deepColor: EMMA_PALETTE.rainbow.orange.deep,
          turns: 2.0,
          strokeWidth: 3.6,
          rotation: elapsedSec * 0.7,
          includeHangingLoops: false,
          glowIntensity: 0.4,
          timeSec: elapsedSec,
          boilFrame,
          seed: seed + 210,
          worldLock,
        });
        break;
      }
      case 'yellow': {
        // Glowing golden cloud-star
        drawCrayonStar(ctx, cx, cy, r * 0.92, {
          color: EMMA_PALETTE.rainbow.yellow.primary,
          width: 3.4,
          filled: true,
          boilFrame,
          seed: seed + 220,
          worldLock,
        });
        break;
      }
      case 'green': {
        // Curling emerald belly-sprout leaf
        drawCrayonCurve(
          ctx,
          [
            { x: cx - r * 0.45, y: cy + r * 0.65 },
            { x: cx - r * 0.1, y: cy },
            { x: cx + r * 0.48, y: cy - r * 0.58 },
          ],
          {
            color: EMMA_PALETTE.rainbow.green.deep,
            width: 4,
            taperEnd: 0.4,
            boilFrame,
            seed: seed + 230,
            worldLock,
          },
        );
        drawCrayonEllipse(ctx, cx + r * 0.18, cy - r * 0.18, r * 0.56, r * 0.34, {
          color: EMMA_PALETTE.rainbow.green.primary,
          fillColor: EMMA_PALETTE.rainbow.green.soft,
          width: 3.2,
          segments: 16,
          boilFrame,
          seed: seed + 231,
          worldLock,
        });
        break;
      }
      case 'blue': {
        // Cerulean lagoon wave + cheerful soap bubble
        drawCrayonCurve(
          ctx,
          [
            { x: cx - r * 0.85, y: cy + r * 0.38 },
            { x: cx - r * 0.25, y: cy + r * 0.08 },
            { x: cx + r * 0.3, y: cy + r * 0.44 },
            { x: cx + r * 0.85, y: cy + r * 0.18 },
          ],
          {
            color: EMMA_PALETTE.rainbow.blue.primary,
            width: 4.2,
            taperEnd: 0.6,
            boilFrame,
            seed: seed + 240,
            worldLock,
          },
        );
        drawCrayonCircle(ctx, cx, cy - r * 0.28, r * 0.44, {
          color: EMMA_PALETTE.rainbow.blue.deep,
          width: 3,
          segments: 16,
          boilFrame,
          seed: seed + 241,
          worldLock,
        });
        break;
      }
      case 'violet': {
        // Crackling orchid-pink zigzag aurora bolt
        drawZigzagBolt(
          ctx,
          [
            { x: cx - r * 0.72, y: cy + r * 0.45 },
            { x: cx + r * 0.72, y: cy - r * 0.45 },
          ],
          {
            color: EMMA_PALETTE.rainbow.violet.magenta,
            accentColor: EMMA_PALETTE.rainbow.violet.primary,
            width: 4.2,
            amplitude: r * 0.36,
            wavelength: r * 0.9,
            overshootLoops: false,
            energyPhase: elapsedSec,
            boilFrame,
            seed: seed + 250,
            worldLock,
          },
        );
        break;
      }
      default: {
        // Mini 3-arc Rainbow Home emblem for Hub return portals!
        const bands = [
          EMMA_PALETTE.rainbow.violet.primary,
          EMMA_PALETTE.rainbow.yellow.primary,
          EMMA_PALETTE.rainbow.red.primary,
        ];
        for (let b = 0; b < bands.length; b++) {
          const br = r * (0.95 - b * 0.26);
          const pts: Vec2[] = [];
          for (let i = 0; i <= 8; i++) {
            const a = Math.PI + (i / 8) * Math.PI;
            pts.push({ x: cx + Math.cos(a) * br, y: cy + r * 0.35 + Math.sin(a) * br });
          }
          drawCrayonCurve(ctx, pts, {
            color: bands[b],
            width: 3.8,
            taperEnd: 0.75,
            boilFrame,
            seed: seed + 260 + b,
            worldLock,
          });
        }
        break;
      }
    }
  }

  // ==========================================================================
  // Layer 5 Helpers: Trail, Soft Ground Shadow, Paint Pulse & Fallbacks
  // ==========================================================================

  private drawSoftShadow(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    rx: number,
    alpha: number,
  ): void {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = EMMA_PALETTE.paper.toothShadow;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, Math.max(5, rx * 0.24), 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawCreatureTrail(ctx: CanvasRenderingContext2D, creature: CreatureState): void {
    const trail = creature.trailPoints;
    if (trail.length === 0) return;

    ctx.save();
    for (let i = 0; i < trail.length; i++) {
      const tp = trail[i];
      const frac = 1 - tp.age / Math.max(0.01, tp.maxAge);
      if (frac <= 0.02) continue;
      ctx.globalAlpha = frac * 0.55;
      ctx.fillStyle = tp.color;
      ctx.beginPath();
      ctx.arc(tp.x, tp.y, tp.size * (0.4 + frac * 0.6), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawCreatureAuras(
    ctx: CanvasRenderingContext2D,
    creature: CreatureState,
    boilFrame: BoilFrame,
    elapsedSec: number,
  ): void {
    // Yellow Tickle-Glow warm lantern radiance around Wigglebean's belly
    if (creature.bellyGlow > 0.02) {
      const r = 135 + Math.sin(elapsedSec * 5) * 12;
      const grad = ctx.createRadialGradient(
        creature.pos.x,
        creature.pos.y,
        10,
        creature.pos.x,
        creature.pos.y,
        r,
      );
      grad.addColorStop(0, `rgba(255, 233, 121, ${(0.42 * creature.bellyGlow).toFixed(3)})`);
      grad.addColorStop(0.55, `rgba(253, 231, 83, ${(0.16 * creature.bellyGlow).toFixed(3)})`);
      grad.addColorStop(1, 'rgba(251, 246, 236, 0)');
      ctx.save();
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(creature.pos.x, creature.pos.y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Expanding joyful crayon Paint Pulse ring
    if (creature.paintPulse > 0.01 && creature.paintPulse < 0.99) {
      const pulseR = 24 + creature.paintPulse * 140;
      const alpha = (1 - creature.paintPulse) * 0.78;
      drawCrayonCircle(ctx, creature.pos.x, creature.pos.y, pulseR, {
        color: EMMA_PALETTE.wigglebean.pinkOutline,
        width: 7 * (1 - creature.paintPulse * 0.5),
        alpha,
        passes: 2,
        boilFrame,
        seed: 777,
      });
    }
  }

  /** SPEC-1 + CR-8 Hero-contrast authentic crayon fallback if WigglebeanRenderer isn't injected yet */
  private drawFallbackWigglebean(
    ctx: CanvasRenderingContext2D,
    creature: CreatureState,
    boilFrame: BoilFrame,
    elapsedSec: number,
    layer: CreatureRenderLayer = 'all',
  ): void {
    if (layer === 'front') return;
    ctx.save();
    ctx.translate(creature.pos.x, creature.pos.y);
    ctx.rotate(creature.bodyAngle ?? 0);
    ctx.scale(creature.squashX, creature.squashY);

    // 18 radiating indigo crayon legs (SPEC-1 contrast core #5E58A0!)
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2;
      const flutter = Math.sin(elapsedSec * 9 + i) * 4;
      drawCrayonLine(
        ctx,
        Math.cos(a) * 28,
        Math.sin(a) * 40,
        Math.cos(a) * 48 + flutter,
        Math.sin(a) * 58,
        {
          color: EMMA_PALETTE.hero.legsCore,
          width: 4.2,
          boilFrame,
          seed: 300 + i,
        },
      );
    }

    // SPEC-1 + PERF-1: Opaque warm cream-paper body interior (#FFFBF3) + zero-blur lift shadow
    ctx.save();
    ctx.fillStyle = EMMA_PALETTE.hero.paperLiftShadow;
    ctx.beginPath();
    ctx.ellipse(0, 4, 33, 47, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = EMMA_PALETTE.hero.bodyPaperFill;
    ctx.beginPath();
    ctx.ellipse(0, 0, 32, 46, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // SPEC-1: High-contrast rose core (#B4527F) + feathered dusty-rose pass (#E59DBB)
    drawCrayonEllipse(ctx, 0, 0, 32, 46, {
      color: EMMA_PALETTE.hero.outlineCore,
      width: 6.5,
      passes: 2,
      boilFrame,
      seed: 350,
    });
    drawCrayonEllipse(ctx, 0, 0, 32, 46, {
      color: EMMA_PALETTE.hero.outlineFeather,
      width: 4.5,
      passes: 1,
      alpha: 0.65,
      boilFrame,
      seed: 355,
    });
    // Scribbled indigo tummy
    drawCrayonEllipse(ctx, 2, 8, 17, 13, {
      color: EMMA_PALETTE.hero.tummyBase,
      fillColor: EMMA_PALETTE.hero.tummyBase,
      fillDeepColor: EMMA_PALETTE.hero.tummyDeep,
      width: 4,
      boilFrame,
      seed: 351,
    });
    // Emerald belly sprout
    drawCrayonCircle(ctx, 5, 29, 8.5, {
      color: EMMA_PALETTE.hero.emeraldSprout,
      fillColor: EMMA_PALETTE.hero.emeraldSprout,
      width: 3.5,
      boilFrame,
      seed: 352,
    });
    ctx.restore();
  }

  /** Clean authentic crayon fallback if NpcRenderer isn't injected yet */
  private drawFallbackNpc(
    ctx: CanvasRenderingContext2D,
    npc: NpcEntity,
    boilFrame: BoilFrame,
    elapsedSec: number,
    worldLock: Vec2,
  ): void {
    const bob = Math.sin(elapsedSec * 3.2 + npc.bouncePhase) * 5;
    const r = npc.radius ?? 28;
    const resolved = resolveDoodleColor(npc.color);
    drawCrayonCircle(ctx, npc.position.x, npc.position.y + bob, r, {
      color: resolved.primary,
      fillColor: npc.color === 'smudge' ? EMMA_PALETTE.smudge.cocoaPlum : resolved.soft,
      width: 6,
      boilFrame,
      seed: hashString(npc.id),
      worldLock,
    });
  }
}
