/**
 * AudioEngine.ts
 * Unified audio facade for "Emma's Rainbow Sketchbook".
 *
 * Coordinates:
 * - Lazy, zero-warning Web Audio API unlock on first click/key/touch gesture
 * - Runtime loading of `/rainbow-sketchbook/assets/audio/audio-manifest.json` (ElevenLabs studio
 *   narration, character voices, organic foley SFX, and acoustic music loops)
 *   with automatic offline fallback to Web Audio synthesis + Web Speech API!
 * - Master gain staging with DynamicsCompressor limiting (never clips!)
 * - AdaptiveMusic (6 biome motifs + 6-stem adaptive Rainbow Hub + Studio + Finale)
 * - CrayonSfx (tactile wax-crayon foley, creature giggles, blooms, gifts, chimes)
 * - NarrationVoice (ElevenLabs MP3 narration + warm Web Speech API fallback)
 */

import type {
  AudioCueCategory,
  AudioCueEntry,
  AudioManifest,
  ColorGiftId,
  PageId,
  RainbowColor,
} from '../types/game';
import { AdaptiveMusic } from './AdaptiveMusic';
import { CrayonSfx } from './CrayonSfx';
import type { BufferPlayOptions, FootstepSurface } from './CrayonSfx';
import { NarrationVoice } from './NarrationVoice';

export type {
  AudioCueCategory,
  AudioCueEntry,
  AudioManifest,
  BufferPlayOptions,
  ColorGiftId,
  FootstepSurface,
  PageId,
  RainbowColor,
};
export { AdaptiveMusic, CrayonSfx, NarrationVoice };

export interface ExtendedAudioManifest extends AudioManifest {
  aliases?: Record<string, string>;
}

/**
 * Built-in alias bridge matching `src/data/storyData.ts` clipKeys to canonical
 * ElevenLabs manifest cue IDs, in case the manifest omits optional `aliases`.
 */
const DEFAULT_CUE_ALIASES: Readonly<Record<string, string>> = {
  hub_welcome: 'narration-title',
  opening_1: 'narration-opening-1',
  opening_2: 'narration-opening-2',
  opening_3: 'narration-opening-3',
  biome_red_intro: 'narration-biome-red',
  biome_red_intro_1: 'narration-biome-red',
  biome_orange_intro: 'narration-biome-orange',
  biome_orange_intro_1: 'narration-biome-orange',
  biome_yellow_intro: 'narration-biome-yellow',
  biome_yellow_intro_1: 'narration-biome-yellow',
  biome_green_intro: 'narration-biome-green',
  biome_green_intro_1: 'narration-biome-green',
  biome_blue_intro: 'narration-biome-blue',
  biome_blue_intro_1: 'narration-biome-blue',
  biome_violet_intro: 'narration-biome-violet',
  biome_violet_intro_1: 'narration-biome-violet',
  biome_red_restored: 'narration-restore-red',
  biome_orange_restored: 'narration-restore-orange',
  biome_yellow_restored: 'narration-restore-yellow',
  biome_green_restored: 'narration-restore-green',
  biome_blue_restored: 'narration-restore-blue',
  biome_violet_restored: 'narration-restore-violet',
  finale_1: 'narration-finale-1',
  finale_2: 'narration-finale-2',
  finale_3: 'narration-finale-3',
  emma_dedication: 'narration-dedication',
  npc_red_greet_1: 'npc-red',
  npc_orange_greet_1: 'npc-orange',
  npc_yellow_greet_1: 'npc-yellow',
  npc_green_greet_1: 'npc-green',
  npc_blue_greet_1: 'npc-blue',
  npc_violet_greet_1: 'npc-violet',
  smudge_shy_1: 'smudge-grumble',
  smudge_happy_1: 'smudge-happy-hug',
  hub_progress_0: 'narration-hub-0',
  hub_progress_1: 'narration-hub-1',
  hub_progress_2: 'narration-hub-2',
  hub_progress_3: 'narration-hub-3',
  hub_progress_4: 'narration-hub-4',
  hub_progress_5: 'narration-hub-5',
  hub_progress_6: 'narration-hub-6',
  hub_post_finale: 'narration-hub-post-finale',
  studio_welcome: 'narration-studio-welcome',
  npc_red_rescued: 'npc-red-rescued',
  npc_orange_rescued: 'npc-orange-rescued',
  npc_yellow_rescued: 'npc-yellow-rescued',
  npc_green_rescued: 'npc-green-rescued',
  npc_blue_rescued: 'npc-blue-rescued',
  npc_violet_rescued: 'npc-violet-rescued',
};

type WebkitWindow = Window & {
  webkitAudioContext?: typeof AudioContext;
};

function joinAudioPath(basePath: string, file: string): string {
  if (file.startsWith('/') || file.startsWith('http://') || file.startsWith('https://')) {
    return file;
  }
  const normalizedBase = basePath.endsWith('/') ? basePath : `${basePath}/`;
  return `${normalizedBase}${file.replace(/^\/+/, '')}`;
}

export class AudioEngine {
  public readonly sfx: CrayonSfx;

  private readonly music: AdaptiveMusic;
  private readonly narration: NarrationVoice;

  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;

  // Manifest & decoded Web Audio buffer pool
  private manifest: ExtendedAudioManifest | null = null;
  private manifestLoadPromise: Promise<boolean> | null = null;
  private decodedBuffers = new Map<string, AudioBuffer>();
  private loadingBuffers = new Set<string>();
  private failedBuffers = new Set<string>();

  private muted = false;
  private unlocked = false;
  private unlockListenersAttached = false;
  private boundGestureUnlock: (() => void) | null = null;

  constructor(options: { autoAttachUnlock?: boolean; manifestUrl?: string | null } = {}) {
    this.music = new AdaptiveMusic();
    this.music.setBufferProvider((cueId) => this.getDecodedCue(cueId));

    this.sfx = new CrayonSfx({
      onBigMoment: (duckFactor, holdSec) => {
        this.music.duckTemporarily(duckFactor, holdSec);
      },
      getCueBuffer: (cueId) => this.getDecodedCue(cueId),
    });

    this.narration = new NarrationVoice({
      onStart: () => {
        this.music.setDucking(0.5, 0.35);
      },
      onEnd: () => {
        this.music.setDucking(1.0, 0.55);
      },
      resolveClip: (clipKey) => this.resolveNarrationUrl(clipKey),
    });

    if (options.autoAttachUnlock !== false) {
      this.attachAutoUnlockListeners();
    }

    if (options.manifestUrl !== null && typeof fetch !== 'undefined') {
      void this.loadManifest(options.manifestUrl ?? '/rainbow-sketchbook/assets/audio/audio-manifest.json');
    }
  }

  /**
   * Loads `/rainbow-sketchbook/assets/audio/audio-manifest.json` cleanly (gracefully silent if
   * offline or not yet built; never throws or blocks startup).
   */
  public loadManifest(url = '/rainbow-sketchbook/assets/audio/audio-manifest.json'): Promise<boolean> {
    if (this.manifestLoadPromise) return this.manifestLoadPromise;

    this.manifestLoadPromise = (async () => {
      if (typeof fetch === 'undefined') return false;
      try {
        const res = await fetch(url, { cache: 'no-cache' });
        if (!res.ok) return false;
        const data = (await res.json()) as Partial<ExtendedAudioManifest> | null;
        if (!data || typeof data !== 'object' || !data.cues || typeof data.cues !== 'object') {
          return false;
        }
        this.manifest = {
          version: typeof data.version === 'number' ? data.version : 1,
          basePath: typeof data.basePath === 'string' ? data.basePath : '/rainbow-sketchbook/assets/audio/',
          cues: data.cues,
          aliases: data.aliases,
        };
        if (this.ctx) {
          this.prewarmManifestBuffers();
        }
        return true;
      } catch {
        return false;
      }
    })();

    return this.manifestLoadPromise;
  }

  /**
   * Safely unlocks and initializes the Web Audio graph inside a user gesture.
   * Idempotent with zero console warnings.
   */
  public async unlock(): Promise<boolean> {
    if (typeof window === 'undefined') return false;

    if (!this.ctx) {
      const AudioCtxCtor =
        window.AudioContext || (window as WebkitWindow).webkitAudioContext;
      if (!AudioCtxCtor) return false;

      try {
        const ctx = new AudioCtxCtor();

        const compressor = ctx.createDynamicsCompressor();
        compressor.threshold.setValueAtTime(-14, ctx.currentTime);
        compressor.knee.setValueAtTime(18, ctx.currentTime);
        compressor.ratio.setValueAtTime(6, ctx.currentTime);
        compressor.attack.setValueAtTime(0.006, ctx.currentTime);
        compressor.release.setValueAtTime(0.24, ctx.currentTime);

        const masterGain = ctx.createGain();
        masterGain.gain.setValueAtTime(this.muted ? 0.0001 : 0.92, ctx.currentTime);

        compressor.connect(masterGain);
        masterGain.connect(ctx.destination);

        this.ctx = ctx;
        this.compressor = compressor;
        this.masterGain = masterGain;

        this.music.attachContext(ctx, compressor);
        this.sfx.attachContext(ctx, compressor);

        if (this.manifest) {
          this.prewarmManifestBuffers();
        }
      } catch {
        return false;
      }
    }

    if (this.ctx.state === 'suspended') {
      try {
        await this.ctx.resume();
      } catch {
        return false;
      }
    }

    const isRunning = this.ctx.state === 'running';
    if (isRunning) {
      this.unlocked = true;
      this.detachAutoUnlockListeners();
    }
    return isRunning;
  }

  public isUnlocked(): boolean {
    return this.unlocked && this.ctx?.state === 'running';
  }

  /**
   * Transitions the adaptive soundtrack to the specified sketchbook page.
   * On `'hub'`, each restored rainbow color smoothly weaves in its live instrument stem!
   */
  public setPage(pageId: PageId, restoredColors?: readonly RainbowColor[]): void {
    this.sfx.stopCharacterVoice();
    this.music.setPage(pageId, restoredColors);
  }

  /** Smoothly updates active Rainbow Hub stems when a new color is restored. */
  public updateRestoredColors(restoredColors: readonly RainbowColor[]): void {
    this.music.updateRestoredColors(restoredColors);
  }

  /** Launches the soaring full-orchestra Grumble-Smudge Hug Finale music. */
  public playFinaleMusic(): void {
    this.music.playFinale();
  }

  /** Launches the cheerful playful soundtrack for Emma's Free-Paint Crayon Studio. */
  public playStudioMusic(): void {
    this.music.playStudio();
  }

  /** Smoothly mutes or unmutes all game audio (music, SFX, and narration). */
  public setMuted(muted: boolean): void {
    this.muted = muted;
    this.narration.setMuted(muted);
    if (muted) {
      this.sfx.stopCharacterVoice();
    }

    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(muted ? 0.0001 : 0.92, now, 0.025);
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  /** Enables or disables storybook read-aloud narration. */
  public setNarrationEnabled(enabled: boolean): void {
    this.narration.setEnabled(enabled);
  }

  public isNarrationEnabled(): boolean {
    return this.narration.isEnabled();
  }

  /** Reads a storybook line aloud (uses ElevenLabs MP3 via manifest if present, else Web Speech API). */
  public speak(text: string, clipKey?: string): void {
    if (this.muted) return;
    this.sfx.stopCharacterVoice();
    this.narration.speak(text, clipKey);
  }

  /** Cleanly stops active narration and any spoken character voice line. */
  public stopSpeaking(): void {
    this.narration.stop();
    this.sfx.stopCharacterVoice();
  }

  /** Directly plays any decoded SFX or character voice cue ID from `audio-manifest.json`. */
  public playCue(cueId: string, opts?: BufferPlayOptions): boolean {
    if (this.muted) return false;
    const resolvedId = this.resolveCanonicalCueId(cueId);
    if (!resolvedId) return false;
    return this.sfx.playStudioCue(resolvedId, opts);
  }

  /** Registers optional pre-recorded narration audio files by clipKey. */
  public registerNarrationClips(clips: Record<string, string>): void {
    this.narration.registerClips(clips);
  }

  public setMusicVolume(volume: number): void {
    this.music.setVolume(volume);
  }

  public setSfxVolume(volume: number): void {
    this.sfx.setVolume(volume);
  }

  public dispose(): void {
    this.detachAutoUnlockListeners();
    this.narration.dispose();
    this.music.dispose();
    this.decodedBuffers.clear();
    this.loadingBuffers.clear();
    if (this.compressor) {
      try {
        this.compressor.disconnect();
      } catch {
        // Already disconnected
      }
    }
    if (this.masterGain) {
      try {
        this.masterGain.disconnect();
      } catch {
        // Already disconnected
      }
    }
    if (this.ctx) {
      this.ctx.close().catch(() => {
        // Ignore close errors during teardown
      });
      this.ctx = null;
    }
    this.masterGain = null;
    this.compressor = null;
    this.unlocked = false;
  }

  // ============================================================================
  // Manifest Resolution & Lazy AudioBuffer Pre-warming
  // ============================================================================

  private resolveCanonicalCueId(key: string): string | null {
    if (!this.manifest) return null;
    if (this.manifest.cues[key]) return key;
    const mapped = this.manifest.aliases?.[key] ?? DEFAULT_CUE_ALIASES[key];
    if (mapped && this.manifest.cues[mapped]) return mapped;
    return null;
  }

  private resolveNarrationUrl(clipKey: string): { url: string; volume: number } | null {
    if (!this.manifest) return null;
    const id = this.resolveCanonicalCueId(clipKey);
    if (!id) return null;
    const entry = this.manifest.cues[id];
    if (!entry) return null;
    return {
      url: joinAudioPath(this.manifest.basePath, entry.file),
      volume: entry.volume ?? 0.96,
    };
  }

  private getDecodedCue(cueId: string): { buffer: AudioBuffer; volume: number } | null {
    const canonical = this.resolveCanonicalCueId(cueId);
    if (!canonical || !this.manifest) return null;
    const entry = this.manifest.cues[canonical];
    if (!entry) return null;

    const cached = this.decodedBuffers.get(canonical);
    if (cached) {
      return { buffer: cached, volume: entry.volume ?? 0.9 };
    }

    // Trigger lazy decode for next time without blocking current frame
    this.queueBufferDecode(canonical, entry);
    return null;
  }

  private prewarmManifestBuffers(): void {
    if (!this.manifest || !this.ctx) return;
    // Immediately pre-warm compact SFX, short character voices, and Hub music
    const deferredMusic: Array<[string, AudioCueEntry]> = [];
    for (const [cueId, entry] of Object.entries(this.manifest.cues)) {
      if (entry.category === 'sfx' || entry.category === 'voice' || cueId === 'music-hub') {
        this.queueBufferDecode(cueId, entry);
      } else if (entry.category === 'music') {
        deferredMusic.push([cueId, entry]);
      }
    }
    // Gently prefetch remaining biome/finale/studio music loops in the background
    if (deferredMusic.length > 0) {
      setTimeout(() => {
        for (const [cueId, entry] of deferredMusic) {
          this.queueBufferDecode(cueId, entry);
        }
      }, 1500);
    }
  }

  private queueBufferDecode(cueId: string, entry: AudioCueEntry): void {
    if (!this.ctx || !this.manifest) return;
    if (
      this.decodedBuffers.has(cueId) ||
      this.loadingBuffers.has(cueId) ||
      this.failedBuffers.has(cueId)
    ) {
      return;
    }

    this.loadingBuffers.add(cueId);
    const url = joinAudioPath(this.manifest.basePath, entry.file);
    const ctx = this.ctx;

    void (async () => {
      try {
        const res = await fetch(url);
        if (!res.ok) {
          this.failedBuffers.add(cueId);
          return;
        }
        const arrayBuf = await res.arrayBuffer();
        const decoded = await ctx.decodeAudioData(arrayBuf.slice(0));
        this.decodedBuffers.set(cueId, decoded);
        if (entry.category === 'music') {
          this.music.notifyStudioCueReady(cueId);
        }
      } catch {
        this.failedBuffers.add(cueId);
      } finally {
        this.loadingBuffers.delete(cueId);
      }
    })();
  }

  // ============================================================================
  // Automatic First-Gesture Unlock Listeners
  // ============================================================================

  private attachAutoUnlockListeners(): void {
    if (typeof window === 'undefined' || this.unlockListenersAttached) return;

    this.boundGestureUnlock = () => {
      void this.unlock();
    };

    const events: readonly (keyof WindowEventMap)[] = [
      'pointerdown',
      'touchstart',
      'keydown',
      'mousedown',
    ];
    for (const evt of events) {
      window.addEventListener(evt, this.boundGestureUnlock, { passive: true });
    }
    this.unlockListenersAttached = true;
  }

  private detachAutoUnlockListeners(): void {
    if (typeof window === 'undefined' || !this.unlockListenersAttached || !this.boundGestureUnlock) {
      return;
    }
    const events: readonly (keyof WindowEventMap)[] = [
      'pointerdown',
      'touchstart',
      'keydown',
      'mousedown',
    ];
    for (const evt of events) {
      window.removeEventListener(evt, this.boundGestureUnlock);
    }
    this.unlockListenersAttached = false;
    this.boundGestureUnlock = null;
  }
}

export function createAudioEngine(): AudioEngine {
  return new AudioEngine();
}
