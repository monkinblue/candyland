import {
  CrayonPalette,
  type ArtManifest,
  type PageId,
} from '../types/game';

/** Canonical relative asset paths under `public/rainbow-sketchbook/assets/art/` */
export const ART_ASSET_PATHS = {
  'paper-grain': '/rainbow-sketchbook/assets/art/paper-grain.png',
  'title-cover': '/rainbow-sketchbook/assets/art/title-cover.png',
  'story-opening': '/rainbow-sketchbook/assets/art/story-opening.png',
  'story-finale-hug': '/rainbow-sketchbook/assets/art/story-finale-hug.png',
  'bg-hub': '/rainbow-sketchbook/assets/art/bg-hub.png',
  'bg-red': '/rainbow-sketchbook/assets/art/bg-red.png',
  'bg-orange': '/rainbow-sketchbook/assets/art/bg-orange.png',
  'bg-yellow': '/rainbow-sketchbook/assets/art/bg-yellow.png',
  'bg-green': '/rainbow-sketchbook/assets/art/bg-green.png',
  'bg-blue': '/rainbow-sketchbook/assets/art/bg-blue.png',
  'bg-violet': '/rainbow-sketchbook/assets/art/bg-violet.png',
  'emma-original-creature': '/rainbow-sketchbook/assets/art/emma-original-creature.jpg',
  'emma-original-rainbow': '/rainbow-sketchbook/assets/art/emma-original-rainbow.jpg',
} as const;

export type ArtAssetKey = keyof typeof ART_ASSET_PATHS;

const TIER1_CRITICAL_KEYS: readonly ArtAssetKey[] = [
  'paper-grain',
  'title-cover',
  'bg-hub',
];

const TIER2_BACKGROUND_KEYS: readonly ArtAssetKey[] = [
  'story-opening',
  'bg-red',
  'bg-orange',
  'bg-yellow',
  'bg-green',
  'bg-blue',
  'bg-violet',
  'story-finale-hug',
  'emma-original-creature',
  'emma-original-rainbow',
];

export interface AssetLoadProgress {
  loaded: number;
  failed: number;
  total: number;
  criticalReady: boolean;
}

/**
 * Tiered, non-blocking art & texture loader for Emma's Rainbow Sketchbook.
 * - Tier 1 (boot-critical): paper-grain, title-cover, bg-hub (with instant procedural fallbacks).
 * - Tier 2 (idle prefetch): story plates, 6 biome backdrops, and Emma's original drawings.
 * - Never throws or rejects on missing/offline files so gameplay starts cleanly in any environment.
 */
export class AssetLoader {
  private readonly images = new Map<string, HTMLImageElement>();
  private readonly inflight = new Map<string, Promise<HTMLImageElement | null>>();
  private readonly failedKeys = new Set<string>();
  private readonly patternCache = new WeakMap<
    CanvasRenderingContext2D,
    CanvasPattern | null
  >();
  private fallbackPaperCanvas: HTMLCanvasElement | null = null;
  private manifest: ArtManifest | null = null;
  private criticalReady = false;
  private backgroundPrefetchStarted = false;

  /** Load art-manifest.json if available (gracefully returns null when absent). */
  async loadManifest(): Promise<ArtManifest | null> {
    if (this.manifest) return this.manifest;
    try {
      const res = await fetch('/rainbow-sketchbook/assets/art/art-manifest.json');
      if (!res.ok) return null;
      const data: unknown = await res.json();
      if (data && typeof data === 'object' && Array.isArray((data as ArtManifest).assets)) {
        this.manifest = data as ArtManifest;
        return this.manifest;
      }
      return null;
    } catch {
      return null;
    }
  }

  getManifest(): ArtManifest | null {
    return this.manifest;
  }

  /**
   * Preload Tier 1 boot-critical textures (`paper-grain`, `title-cover`, `bg-hub`).
   * Safe to await with a short timeout or fire-and-forget; always resolves cleanly.
   */
  async preloadCritical(): Promise<void> {
    await Promise.all([
      this.loadManifest(),
      ...TIER1_CRITICAL_KEYS.map((key) => this.loadImage(key)),
    ]);
    this.criticalReady = true;
  }

  /** Kick off low-priority idle prefetch for all biome backdrops & storybook plates. */
  preloadBackground(): void {
    if (this.backgroundPrefetchStarted) return;
    this.backgroundPrefetchStarted = true;

    const queue: string[] = [...TIER2_BACKGROUND_KEYS];
    if (this.manifest) {
      for (const entry of this.manifest.assets) {
        if (entry.path && !this.images.has(entry.path)) {
          queue.push(entry.path);
        }
      }
    }

    const stepNext = (): void => {
      const next = queue.shift();
      if (!next) return;
      void this.loadImage(next).finally(() => {
        scheduleIdle(stepNext);
      });
    };

    scheduleIdle(stepNext);
  }

  /** Resolve a canonical key (e.g. `'bg-red'`) or path (`'/rainbow-sketchbook/assets/art/bg-red.png'`). */
  resolvePath(keyOrPath: string): string {
    if (keyOrPath in ART_ASSET_PATHS) {
      return ART_ASSET_PATHS[keyOrPath as ArtAssetKey];
    }
    return keyOrPath;
  }

  /** Load & decode an image once, caching by both logical key and URL path. */
  loadImage(keyOrPath: string): Promise<HTMLImageElement | null> {
    const url = this.resolvePath(keyOrPath);

    const cached = this.images.get(url) ?? this.images.get(keyOrPath);
    if (cached) return Promise.resolve(cached);

    const existingPromise = this.inflight.get(url);
    if (existingPromise) return existingPromise;

    if (typeof Image === 'undefined') {
      return Promise.resolve(null);
    }

    const promise = new Promise<HTMLImageElement | null>((resolve) => {
      const img = new Image();
      img.decoding = 'async';

      const finishOk = (): void => {
        this.images.set(url, img);
        this.images.set(keyOrPath, img);
        // Also index by matching canonical key when loaded via path
        for (const [k, path] of Object.entries(ART_ASSET_PATHS)) {
          if (path === url) {
            this.images.set(k, img);
          }
        }
        this.failedKeys.delete(url);
        this.inflight.delete(url);
        resolve(img);
      };

      const finishErr = (): void => {
        this.failedKeys.add(url);
        this.inflight.delete(url);
        resolve(null);
      };

      img.onload = () => {
        if (typeof img.decode === 'function') {
          img.decode().then(finishOk).catch(finishOk);
        } else {
          finishOk();
        }
      };
      img.onerror = finishErr;
      img.src = url;
    });

    this.inflight.set(url, promise);
    return promise;
  }

  /** Synchronous cache lookup for the 60fps Canvas render loop (never throws). */
  getImage(keyOrPath: string): HTMLImageElement | null {
    const direct = this.images.get(keyOrPath);
    if (direct && direct.complete && direct.naturalWidth > 0) {
      return direct;
    }
    const url = this.resolvePath(keyOrPath);
    const byUrl = this.images.get(url);
    if (byUrl && byUrl.complete && byUrl.naturalWidth > 0) {
      return byUrl;
    }
    // Kick off lazy load automatically on first miss (if not already failed)
    if (!this.inflight.has(url) && !this.failedKeys.has(url)) {
      void this.loadImage(keyOrPath);
    }
    return null;
  }

  /** Convenience helper for biome parallax backdrops (`'hub'`, `'red'`, ..., `'violet'`). */
  getBackdropForPage(pageId: PageId): HTMLImageElement | null {
    return this.getImage(`bg-${pageId}` as ArtAssetKey);
  }

  /**
   * Returns a cached seamless `CanvasPattern` for the cold-press paper tooth overlay.
   * Uses `/rainbow-sketchbook/assets/art/paper-grain.png` once decoded, with an instant procedural
   * warm paper-fiber fallback before the PNG finishes loading.
   */
  getPaperPattern(ctx: CanvasRenderingContext2D): CanvasPattern | null {
    const realImg = this.images.get(ART_ASSET_PATHS['paper-grain']);
    if (realImg && realImg.complete && realImg.naturalWidth > 0) {
      const existing = this.patternCache.get(ctx);
      if (existing) return existing;
      const pattern = ctx.createPattern(realImg, 'repeat');
      this.patternCache.set(ctx, pattern);
      return pattern;
    }

    // Procedural warm paper tooth fallback while PNG is decoding or offline
    const fallbackCanvas = this.getFallbackPaperCanvas();
    return fallbackCanvas ? ctx.createPattern(fallbackCanvas, 'repeat') : null;
  }

  getProgress(): AssetLoadProgress {
    const allPaths = Object.values(ART_ASSET_PATHS);
    let loaded = 0;
    let failed = 0;
    for (const path of allPaths) {
      if (this.images.has(path)) loaded += 1;
      else if (this.failedKeys.has(path)) failed += 1;
    }
    return {
      loaded,
      failed,
      total: allPaths.length,
      criticalReady: this.criticalReady,
    };
  }

  private getFallbackPaperCanvas(): HTMLCanvasElement | null {
    if (this.fallbackPaperCanvas) return this.fallbackPaperCanvas;
    if (typeof document === 'undefined') return null;

    const size = 128;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const fctx = canvas.getContext('2d');
    if (!fctx) return null;

    fctx.fillStyle = CrayonPalette.paperCream;
    fctx.fillRect(0, 0, size, size);

    // Subtle deterministic warm cotton paper grain specks
    let seed = 1337;
    const rand = (): number => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    for (let i = 0; i < 650; i += 1) {
      const x = rand() * size;
      const y = rand() * size;
      const r = 0.6 + rand() * 1.4;
      fctx.fillStyle =
        rand() > 0.5 ? 'rgba(182, 165, 138, 0.14)' : 'rgba(255, 252, 245, 0.22)';
      fctx.fillRect(x, y, r, r);
    }

    this.fallbackPaperCanvas = canvas;
    return canvas;
  }
}

function scheduleIdle(cb: () => void): void {
  if (typeof window === 'undefined') return;
  const win = window as Window & {
    requestIdleCallback?: (fn: () => void, opts?: { timeout: number }) => number;
  };
  if (typeof win.requestIdleCallback === 'function') {
    win.requestIdleCallback(cb, { timeout: 600 });
  } else {
    window.setTimeout(cb, 45);
  }
}

export const assetLoader = new AssetLoader();
