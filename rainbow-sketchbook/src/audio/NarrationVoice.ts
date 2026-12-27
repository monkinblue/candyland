/**
 * NarrationVoice.ts
 * Warm storybook read-aloud narration engine for "Emma's Rainbow Sketchbook".
 *
 * - Consumes ElevenLabs studio voiceover MP3s resolved from
 *   `/rainbow-sketchbook/assets/audio/audio-manifest.json` (supporting both canonical cue IDs like
 *   `narration-opening-1` and `storyData.ts` aliases like `opening_1` or
 *   `biome_red_intro_1`!), with ZERO 404 console errors when offline.
 * - Automatically falls back to the browser's Web Speech API, selecting the
 *   warmest natural storyteller voice available at a gentle pace for ages 4-7.
 * - Strips decorative emojis/icon tags so TTS reads clean storybook prose.
 * - Cleanly stops on page flips, respects enabled/muted toggles, and stays
 *   gracefully silent if SpeechSynthesis is unavailable.
 */

export interface ResolvedNarrationClip {
  url: string;
  volume: number;
}

export interface NarrationCallbacks {
  onStart?: () => void;
  onEnd?: () => void;
  resolveClip?: (clipKey: string) => ResolvedNarrationClip | null;
}

const PREFERRED_VOICE_PATTERNS: readonly RegExp[] = [
  /ava.*natural/i,
  /aria.*natural/i,
  /jenny.*natural/i,
  /emma.*natural/i,
  /samantha/i,
  /google us english/i,
  /natural/i,
  /neural/i,
  /enhanced/i,
  /karen|moira|tessa|victoria|serena|martha|susan|zira/i,
];

function sanitizeForSpeech(rawText: string): string {
  return rawText
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0E}\u{FE0F}\u{200D}]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function isExplicitAudioUrl(key: string): boolean {
  return (
    key.startsWith('/') ||
    key.startsWith('http://') ||
    key.startsWith('https://') ||
    /\.(mp3|wav|ogg|m4a)$/i.test(key)
  );
}

export class NarrationVoice {
  private enabled = true;
  private muted = false;
  private clipMap = new Map<string, ResolvedNarrationClip>();
  private failedClipUrls = new Set<string>();
  private activeAudio: HTMLAudioElement | null = null;
  private selectedVoice: SpeechSynthesisVoice | null = null;
  private speakToken = 0;
  private speaking = false;
  private callbacks: NarrationCallbacks;
  private voicesHandler: (() => void) | null = null;

  constructor(callbacks: NarrationCallbacks = {}) {
    this.callbacks = callbacks;
    this.initVoices();
  }

  /** Registers an optional pre-recorded narration clip URL for a story clipKey. */
  public registerClip(clipKey: string, url: string, volume = 0.96): void {
    this.clipMap.set(clipKey, { url, volume });
  }

  /** Batch-registers optional pre-recorded narration clips. */
  public registerClips(clips: Record<string, string>): void {
    for (const [key, url] of Object.entries(clips)) {
      this.clipMap.set(key, { url, volume: 0.96 });
    }
  }

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled) {
      this.stop();
    }
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted) {
      this.stop();
    }
  }

  public isSpeaking(): boolean {
    return this.speaking;
  }

  /**
   * Reads a storybook line aloud.
   * Uses a manifest or registered ElevenLabs MP3 clip when available,
   * seamlessly falling back to warm Web Speech API if absent or offline.
   */
  public speak(text: string, clipKey?: string): void {
    this.stop();
    if (!this.enabled || this.muted) return;

    const cleanText = sanitizeForSpeech(text);
    const token = ++this.speakToken;

    const resolved = this.resolveClip(clipKey);
    if (resolved && !this.failedClipUrls.has(resolved.url)) {
      this.playAudioClip(resolved, cleanText, token);
      return;
    }

    if (cleanText.length > 0) {
      this.speakWithWebSpeech(cleanText, token);
    }
  }

  /** Immediately cancels any active studio audio clip or Web Speech utterance. */
  public stop(): void {
    this.speakToken++;

    if (this.activeAudio) {
      try {
        this.activeAudio.onended = null;
        this.activeAudio.onerror = null;
        this.activeAudio.pause();
        this.activeAudio.currentTime = 0;
      } catch {
        // Ignore cleanup errors on detached audio elements
      }
      this.activeAudio = null;
    }

    if (this.hasSpeechSynthesis()) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Gracefully ignore browser-specific cancel quirks
      }
    }

    if (this.speaking) {
      this.speaking = false;
      this.callbacks.onEnd?.();
    }
  }

  public dispose(): void {
    this.stop();
    if (this.hasSpeechSynthesis() && this.voicesHandler) {
      try {
        window.speechSynthesis.removeEventListener('voiceschanged', this.voicesHandler);
      } catch {
        // Older browsers may not implement removeEventListener on speechSynthesis
      }
    }
    this.voicesHandler = null;
  }

  // ============================================================================
  // Internal Clip Resolution & Web Speech Handling
  // ============================================================================

  private resolveClip(clipKey?: string): ResolvedNarrationClip | null {
    if (!clipKey) return null;

    const manual = this.clipMap.get(clipKey);
    if (manual) return manual;

    if (this.callbacks.resolveClip) {
      const fromManifest = this.callbacks.resolveClip(clipKey);
      if (fromManifest) return fromManifest;
    }

    if (isExplicitAudioUrl(clipKey)) {
      return { url: clipKey, volume: 0.96 };
    }

    return null;
  }

  private playAudioClip(
    clip: ResolvedNarrationClip,
    fallbackText: string,
    token: number,
  ): void {
    if (typeof Audio === 'undefined') {
      if (fallbackText) this.speakWithWebSpeech(fallbackText, token);
      return;
    }

    const audio = new Audio(clip.url);
    audio.volume = Math.max(0, Math.min(1, clip.volume));
    this.activeAudio = audio;
    this.markSpeaking(true);

    const handleAudioError = (): void => {
      if (token !== this.speakToken) return;
      this.failedClipUrls.add(clip.url);
      this.activeAudio = null;
      this.markSpeaking(false);
      if (fallbackText.length > 0) {
        this.speakWithWebSpeech(fallbackText, token);
      }
    };

    const handlePlayReject = (err: unknown): void => {
      if (token !== this.speakToken) return;
      const errName =
        err && typeof err === 'object' && 'name' in err
          ? String((err as { name?: unknown }).name)
          : '';

      // Browser autoplay gate before first user gesture: do NOT blacklist the
      // valid MP3 URL and do NOT fall back to Web Speech.
      if (errName === 'NotAllowedError' || errName === 'AbortError') {
        this.activeAudio = null;
        this.markSpeaking(false);
        return;
      }

      handleAudioError();
    };

    audio.onended = () => {
      if (token !== this.speakToken) return;
      this.activeAudio = null;
      this.markSpeaking(false);
    };

    audio.onerror = handleAudioError;

    try {
      const playPromise = audio.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(handlePlayReject);
      }
    } catch (err) {
      handlePlayReject(err);
    }
  }

  private speakWithWebSpeech(text: string, token: number): void {
    if (!this.hasSpeechSynthesis() || typeof SpeechSynthesisUtterance === 'undefined') {
      return;
    }

    if (!this.selectedVoice) {
      this.refreshPreferredVoice();
    }

    try {
      const utterance = new SpeechSynthesisUtterance(text);
      if (this.selectedVoice) {
        utterance.voice = this.selectedVoice;
        utterance.lang = this.selectedVoice.lang || 'en-US';
      } else {
        utterance.lang = 'en-US';
      }

      // Gentle storybook read-aloud cadence tailored for ages 4-7
      utterance.rate = 0.92;
      utterance.pitch = 1.08;
      utterance.volume = 0.92;

      utterance.onstart = () => {
        if (token !== this.speakToken) return;
        this.markSpeaking(true);
      };

      const finish = (): void => {
        if (token !== this.speakToken) return;
        this.markSpeaking(false);
      };

      utterance.onend = finish;
      utterance.onerror = finish;

      window.speechSynthesis.speak(utterance);
    } catch {
      this.markSpeaking(false);
    }
  }

  private markSpeaking(active: boolean): void {
    if (this.speaking === active) return;
    this.speaking = active;
    if (active) {
      this.callbacks.onStart?.();
    } else {
      this.callbacks.onEnd?.();
    }
  }

  private hasSpeechSynthesis(): boolean {
    return typeof window !== 'undefined' && typeof window.speechSynthesis !== 'undefined';
  }

  private initVoices(): void {
    if (!this.hasSpeechSynthesis()) return;
    this.refreshPreferredVoice();
    this.voicesHandler = () => this.refreshPreferredVoice();
    try {
      window.speechSynthesis.addEventListener('voiceschanged', this.voicesHandler);
    } catch {
      window.speechSynthesis.onvoiceschanged = this.voicesHandler;
    }
  }

  private refreshPreferredVoice(): void {
    if (!this.hasSpeechSynthesis()) return;
    let voices: SpeechSynthesisVoice[] = [];
    try {
      voices = window.speechSynthesis.getVoices();
    } catch {
      return;
    }
    if (!voices.length) return;

    const englishVoices = voices.filter((v) => /^en(-|_|$)/i.test(v.lang));
    const pool = englishVoices.length > 0 ? englishVoices : voices;

    let bestVoice: SpeechSynthesisVoice = pool[0];
    let bestScore = -1;

    for (const voice of pool) {
      let score = 0;
      if (/^en-US/i.test(voice.lang)) score += 10;
      else if (/^en-GB|^en-AU/i.test(voice.lang)) score += 8;

      if (voice.localService) score += 2;

      for (let i = 0; i < PREFERRED_VOICE_PATTERNS.length; i++) {
        if (PREFERRED_VOICE_PATTERNS[i].test(voice.name)) {
          score += 50 - i * 3;
          break;
        }
      }

      if (/espeak|whisper|zarvox|trinoids|albert|bad news|bells|boing/i.test(voice.name)) {
        score -= 40;
      }

      if (score > bestScore) {
        bestScore = score;
        bestVoice = voice;
      }
    }

    this.selectedVoice = bestVoice;
  }
}
