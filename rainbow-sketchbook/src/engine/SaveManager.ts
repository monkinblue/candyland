import {
  createDefaultSaveProgress,
  isRainbowColor,
  type RainbowColor,
  type SaveProgress,
  type StudioArtwork,
} from '../types/game';

const SAVE_STORAGE_KEY = 'emmas-rainbow-sketchbook:save:v1';
const GALLERY_STORAGE_KEY = 'emmas-rainbow-sketchbook:gallery:v1';
const MAX_STUDIO_ARTWORKS = 12;

export interface SaveArtworkResult {
  ok: boolean;
  artworks: StudioArtwork[];
  reason?: 'quota' | 'storage-unavailable';
}

function getStorage(): Storage | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    return window.localStorage;
  } catch {
    return null;
  }
}

function uniqueStrings(input: unknown): string[] {
  if (!Array.isArray(input)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of input) {
    if (typeof item === 'string' && item.length > 0 && !seen.has(item)) {
      seen.add(item);
      out.push(item);
    }
  }
  return out;
}

function sanitizeSaveProgress(raw: unknown): SaveProgress {
  const defaults = createDefaultSaveProgress();
  if (!raw || typeof raw !== 'object') return defaults;
  const obj = raw as Record<string, unknown>;

  const restoredSet = new Set<RainbowColor>();
  if (Array.isArray(obj.restoredColors)) {
    for (const c of obj.restoredColors) {
      if (typeof c === 'string' && isRainbowColor(c)) {
        restoredSet.add(c);
      }
    }
  }

  return {
    restoredColors: Array.from(restoredSet),
    collectedSparkles: uniqueStrings(obj.collectedSparkles),
    collectedStickers: uniqueStrings(obj.collectedStickers),
    paintedDoodles: uniqueStrings(obj.paintedDoodles),
    finaleCompleted: Boolean(obj.finaleCompleted),
    narrationEnabled:
      typeof obj.narrationEnabled === 'boolean'
        ? obj.narrationEnabled
        : defaults.narrationEnabled,
    musicMuted:
      typeof obj.musicMuted === 'boolean'
        ? obj.musicMuted
        : defaults.musicMuted,
    studioArtCount:
      typeof obj.studioArtCount === 'number' &&
      Number.isFinite(obj.studioArtCount) &&
      obj.studioArtCount >= 0
        ? Math.floor(obj.studioArtCount)
        : 0,
    seenOpeningStory: Boolean(obj.seenOpeningStory),
  };
}

function sanitizeArtworks(raw: unknown): StudioArtwork[] {
  if (!Array.isArray(raw)) return [];
  const valid: StudioArtwork[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    if (
      typeof obj.id === 'string' &&
      typeof obj.title === 'string' &&
      typeof obj.createdAt === 'number' &&
      typeof obj.dataUrl === 'string' &&
      obj.dataUrl.startsWith('data:image/')
    ) {
      valid.push({
        id: obj.id,
        title: obj.title,
        createdAt: obj.createdAt,
        dataUrl: obj.dataUrl,
        thumbnailUrl:
          typeof obj.thumbnailUrl === 'string' &&
          obj.thumbnailUrl.startsWith('data:image/')
            ? obj.thumbnailUrl
            : undefined,
      });
    }
  }
  return valid
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, MAX_STUDIO_ARTWORKS);
}

/**
 * Defensive localStorage persistence manager for Emma's progress and saved
 * Crayon Studio keepsake paintings. Never throws in private/sandboxed browsers.
 */
export class SaveManager {
  private saveTimer: number | null = null;
  private pendingProgress: SaveProgress | null = null;

  /** Load and validate saved game progress (falls back cleanly to defaults). */
  loadProgress(): SaveProgress {
    const storage = getStorage();
    if (!storage) return createDefaultSaveProgress();

    try {
      const raw = storage.getItem(SAVE_STORAGE_KEY);
      if (!raw) return createDefaultSaveProgress();
      const parsed: unknown = JSON.parse(raw);
      const progress = sanitizeSaveProgress(parsed);

      // Keep studioArtCount synced with actual saved artworks if out of sync
      const artworks = this.loadArtworks();
      if (artworks.length > progress.studioArtCount) {
        progress.studioArtCount = artworks.length;
      }
      return progress;
    } catch {
      return createDefaultSaveProgress();
    }
  }

  /** Immediately write progress to localStorage. */
  saveProgress(progress: SaveProgress): boolean {
    this.clearPendingTimer();
    this.pendingProgress = null;

    const storage = getStorage();
    if (!storage) return false;

    try {
      const clean = sanitizeSaveProgress(progress);
      storage.setItem(SAVE_STORAGE_KEY, JSON.stringify(clean));
      return true;
    } catch {
      return false;
    }
  }

  /** Debounced auto-save for frequent micro-updates like painting doodles. */
  scheduleSave(progress: SaveProgress, delayMs = 350): void {
    this.pendingProgress = sanitizeSaveProgress(progress);
    this.clearPendingTimer();
    if (typeof window === 'undefined') {
      this.saveProgress(this.pendingProgress);
      return;
    }
    this.saveTimer = window.setTimeout(() => {
      if (this.pendingProgress) {
        this.saveProgress(this.pendingProgress);
      }
    }, delayMs);
  }

  /** Flush any debounced save immediately (call on pagehide/visibilitychange). */
  flush(): void {
    if (this.pendingProgress) {
      this.saveProgress(this.pendingProgress);
    }
  }

  /** True if Emma has already started exploring (used for Title "Continue" button). */
  hasExistingJourney(progress: SaveProgress): boolean {
    return Boolean(
      progress.seenOpeningStory ||
        progress.restoredColors.length > 0 ||
        progress.collectedSparkles.length > 0 ||
        progress.collectedStickers.length > 0 ||
        progress.paintedDoodles.length > 0 ||
        progress.finaleCompleted,
    );
  }

  /** Reset storybook journey while keeping Emma's Crayon Studio paintings safe by default. */
  resetProgress(clearGallery = false): SaveProgress {
    const fresh = createDefaultSaveProgress();
    if (clearGallery) {
      const storage = getStorage();
      try {
        storage?.removeItem(GALLERY_STORAGE_KEY);
      } catch {
        // ignore
      }
    } else {
      fresh.studioArtCount = this.loadArtworks().length;
    }
    this.saveProgress(fresh);
    return fresh;
  }

  // --------------------------------------------------------------------------
  // Convenience Milestone Helpers (pure return + auto-save)
  // --------------------------------------------------------------------------

  markColorRestored(progress: SaveProgress, color: RainbowColor): SaveProgress {
    if (progress.restoredColors.includes(color)) return progress;
    const next: SaveProgress = {
      ...progress,
      restoredColors: [...progress.restoredColors, color],
    };
    this.saveProgress(next);
    return next;
  }

  markSparkleCollected(progress: SaveProgress, sparkleId: string): SaveProgress {
    if (progress.collectedSparkles.includes(sparkleId)) return progress;
    const next: SaveProgress = {
      ...progress,
      collectedSparkles: [...progress.collectedSparkles, sparkleId],
    };
    this.scheduleSave(next);
    return next;
  }

  markStickerCollected(progress: SaveProgress, stickerId: string): SaveProgress {
    if (progress.collectedStickers.includes(stickerId)) return progress;
    const next: SaveProgress = {
      ...progress,
      collectedStickers: [...progress.collectedStickers, stickerId],
    };
    this.saveProgress(next);
    return next;
  }

  markDoodlePainted(progress: SaveProgress, doodleId: string): SaveProgress {
    if (progress.paintedDoodles.includes(doodleId)) return progress;
    const next: SaveProgress = {
      ...progress,
      paintedDoodles: [...progress.paintedDoodles, doodleId],
    };
    this.scheduleSave(next);
    return next;
  }

  markFinaleCompleted(progress: SaveProgress): SaveProgress {
    if (progress.finaleCompleted) return progress;
    const next: SaveProgress = {
      ...progress,
      finaleCompleted: true,
    };
    this.saveProgress(next);
    return next;
  }

  // --------------------------------------------------------------------------
  // Emma's Free-Paint Crayon Studio Gallery Persistence
  // --------------------------------------------------------------------------

  loadArtworks(): StudioArtwork[] {
    const storage = getStorage();
    if (!storage) return [];

    try {
      const raw = storage.getItem(GALLERY_STORAGE_KEY);
      if (!raw) return [];
      return sanitizeArtworks(JSON.parse(raw));
    } catch {
      return [];
    }
  }

  saveArtwork(artwork: StudioArtwork): SaveArtworkResult {
    const storage = getStorage();
    const existing = this.loadArtworks().filter((a) => a.id !== artwork.id);
    const candidateList = [artwork, ...existing].slice(0, MAX_STUDIO_ARTWORKS);

    if (!storage) {
      return {
        ok: false,
        artworks: existing,
        reason: 'storage-unavailable',
      };
    }

    // Try saving; if localStorage quota is full, trim oldest artworks gracefully
    let list = [...candidateList];
    while (list.length > 0) {
      try {
        storage.setItem(GALLERY_STORAGE_KEY, JSON.stringify(list));
        return { ok: true, artworks: list };
      } catch {
        if (list.length === 1) {
          return { ok: false, artworks: existing, reason: 'quota' };
        }
        list = list.slice(0, -1);
      }
    }

    return { ok: false, artworks: existing, reason: 'quota' };
  }

  deleteArtwork(artworkId: string): StudioArtwork[] {
    const remaining = this.loadArtworks().filter((a) => a.id !== artworkId);
    const storage = getStorage();
    if (storage) {
      try {
        storage.setItem(GALLERY_STORAGE_KEY, JSON.stringify(remaining));
      } catch {
        // ignore
      }
    }
    return remaining;
  }

  private clearPendingTimer(): void {
    if (this.saveTimer !== null && typeof window !== 'undefined') {
      window.clearTimeout(this.saveTimer);
      this.saveTimer = null;
    }
  }
}

export const saveManager = new SaveManager();
