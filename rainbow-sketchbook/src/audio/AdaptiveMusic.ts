/**
 * AdaptiveMusic.ts
 * Hybrid Studio + Procedural Web Audio soundtrack for "Emma's Rainbow Sketchbook".
 *
 * Inspired by Studio Ghibli, Gris, Wandersong, and Yoshi's Island:
 * - Seamlessly integrates ElevenLabs acoustic music loops (`music-hub`,
 *   `music-finale`, `music-playful`) from `/rainbow-sketchbook/assets/audio/audio-manifest.json`
 *   when available, with 100% self-contained procedural Web Audio synthesis
 *   powering all 6 unique biome compositions AND seamless offline fallbacks!
 * - Rainbow Hub (`hub`):
 *   - With `music-hub` loaded (C Lydian, 92 BPM): progressively opens a warm
 *     felt-paper lowpass bloom as each rainbow color (1..6) returns AND weaves
 *     key-matched C-Lydian crystalline instrument flourishes per restored color.
 *   - Offline/fallback: plays a full 6-stem beat-locked procedural Rainbow Hub
 *     orchestra where each color (`red`..`violet`) dynamically unmutes its live
 *     instrument stem (marimba, ukulele, celesta, kalimba, ocarina, aurora).
 * - All 6 Biomes feature bespoke multi-bar acoustic compositions (`red` bouncy
 *   folk-marimba, `orange` sunny 3/4 waltz, `yellow` cloud-celesta, `green`
 *   interlocking kalimba jungle, `blue` rippling 6/8 water-harp lullaby,
 *   `violet` shimmering aurora chimes).
 * - Smooth crossfades, lush procedural room reverb, stereo echo, and ducking.
 */

import type { PageId, RainbowColor } from '../types/game';

export type MusicTrackId = PageId | 'finale' | 'studio';

export interface MusicBufferInfo {
  buffer: AudioBuffer;
  volume: number;
}

export type MusicCueBufferProvider = (cueId: string) => MusicBufferInfo | null;

const RAINBOW_COLORS: readonly RainbowColor[] = [
  'red',
  'orange',
  'yellow',
  'green',
  'blue',
  'violet',
];

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

function humanize(step: number, salt: number): number {
  const x = Math.sin(step * 12.9898 + salt * 78.233) * 43758.5453;
  return x - Math.floor(x);
}

/** Cozy sunlit studio-room stereo reverb impulse response for ConvolverNode. */
function createWarmReverbImpulse(
  ctx: AudioContext,
  durationSec = 1.85,
  decay = 2.7,
): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const length = Math.max(1, Math.floor(sampleRate * durationSec));
  const buffer = ctx.createBuffer(2, length, sampleRate);
  const preDelaySamples = Math.floor(sampleRate * 0.018);

  for (let ch = 0; ch < 2; ch++) {
    const data = buffer.getChannelData(ch);
    let lp = 0;
    let seed = ch === 0 ? 1337 : 7919;
    const nextRand = (): number => {
      seed = (seed * 16807) % 2147483647;
      return (seed / 2147483647) * 2 - 1;
    };

    for (let i = 0; i < length; i++) {
      if (i < preDelaySamples) {
        data[i] = 0;
        continue;
      }
      const t = (i - preDelaySamples) / (length - preDelaySamples);
      const env =
        Math.pow(1 - t, decay) *
        Math.min(1, (i - preDelaySamples) / (sampleRate * 0.015));
      const alpha = 0.24 - t * 0.16;
      lp += alpha * (nextRand() - lp);
      data[i] = lp * env * 0.55;
    }
  }

  return buffer;
}

/** Warm pink-ish noise buffer for ocarina breath & soft brush percussion. */
function createSoftNoiseBuffer(ctx: AudioContext): AudioBuffer {
  const length = ctx.sampleRate;
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  let seed = 424242;
  const nextRand = (): number => {
    seed = (seed * 16807) % 2147483647;
    return (seed / 2147483647) * 2 - 1;
  };
  for (let i = 0; i < length; i++) {
    const white = nextRand();
    b0 = 0.997 * b0 + white * 0.029;
    b1 = 0.985 * b1 + white * 0.032;
    b2 = 0.95 * b2 + white * 0.048;
    data[i] = (b0 + b1 + b2 + white * 0.04) * 1.4;
  }
  return buffer;
}

interface TrackStepInfo {
  bpm: number;
  stepsPerBeat: number;
  totalSteps: number;
  swing: number;
}

const TRACK_CONFIGS: Record<MusicTrackId, TrackStepInfo> = {
  hub: { bpm: 92, stepsPerBeat: 2, totalSteps: 64, swing: 0.04 },
  red: { bpm: 114, stepsPerBeat: 2, totalSteps: 64, swing: 0.12 },
  orange: { bpm: 112, stepsPerBeat: 2, totalSteps: 48, swing: 0.03 }, // 3/4 swirling waltz
  yellow: { bpm: 102, stepsPerBeat: 2, totalSteps: 64, swing: 0.05 },
  green: { bpm: 106, stepsPerBeat: 2, totalSteps: 64, swing: 0.08 },
  blue: { bpm: 84, stepsPerBeat: 2, totalSteps: 48, swing: 0.02 }, // 6/8 lullaby
  violet: { bpm: 94, stepsPerBeat: 2, totalSteps: 64, swing: 0.04 },
  finale: { bpm: 104, stepsPerBeat: 2, totalSteps: 64, swing: 0.06 },
  studio: { bpm: 108, stepsPerBeat: 2, totalSteps: 64, swing: 0.08 },
};

// ============================================================================
// Musical Score Data (MIDI note numbers; null = rest)
// ============================================================================

// --- 1. RAINBOW HUB (C Lydian @ 92 BPM — harmonizes cleanly with `music-hub`!) ---
const HUB_CHORDS: readonly (readonly number[])[] = [
  [48, 55, 60, 64], // Bar 0: Cmaj7
  [50, 57, 62, 66], // Bar 1: D/C Lydian shimmer
  [52, 59, 64, 67], // Bar 2: Em7
  [55, 59, 62, 67], // Bar 3: Gmaj7
  [53, 57, 60, 64], // Bar 4: Fmaj7
  [52, 59, 64, 67], // Bar 5: Em7
  [50, 57, 60, 64], // Bar 6: Dm9
  [55, 60, 62, 67], // Bar 7: G6sus4
];

// Hub Blue Stem: Soaring lyrical Ocarina main theme ("Emma's Rainbow Song")
const HUB_OCARINA_MELODY: readonly (readonly [number, number] | null)[] = [
  [72, 3], null, null, [74, 1], [76, 2], null, [74, 2], null,
  [78, 3], null, null, [76, 1], [74, 4], null, null, null,
  [76, 2], null, [79, 2], null, [83, 2], null, [81, 2], null,
  [79, 3], null, null, [76, 1], [74, 4], null, null, null,
  [72, 3], null, null, [74, 1], [76, 2], null, [79, 2], null,
  [83, 3], null, null, [79, 1], [76, 4], null, null, null,
  [74, 2], null, [76, 2], null, [79, 2], null, [81, 2], null,
  [79, 2], null, [76, 2], null, [74, 3], null, null, null,
];

// Hub Red Stem: Cheerful bouncing wooden marimba counter-motif
const HUB_MARIMBA_RIFF: readonly (number | null)[] = [
  60, null, 64, 67, null, 64, 60, null,
  62, null, 66, 69, null, 66, 62, null,
  64, null, 67, 71, null, 67, 64, null,
  67, null, 71, 74, null, 71, 67, null,
  65, null, 69, 72, null, 69, 65, null,
  64, null, 67, 71, null, 67, 64, null,
  62, null, 65, 69, 72, null, 69, null,
  67, null, 71, 74, null, 72, 67, null,
];

// Hub Yellow Stem: Twinkling Cloud-Celesta C-Lydian stars
const HUB_CELESTA_STARS: readonly (number | null)[] = [
  null, 79, null, 83, null, 86, null, 83,
  null, 78, null, 81, null, 86, null, 81,
  null, 79, null, 83, null, 88, null, 83,
  null, 79, null, 83, null, 86, null, null,
  null, 81, null, 84, null, 88, null, 84,
  null, 79, null, 83, null, 86, null, 83,
  null, 81, null, 84, null, 86, null, 84,
  null, 79, null, 83, null, 86, null, null,
];

// Hub Green Stem: Playful Forest Kalimba plucks
const HUB_KALIMBA_PLAY: readonly (number | null)[] = [
  null, null, 72, null, 76, 74, null, 72,
  null, null, 74, null, 78, 76, null, 74,
  null, null, 76, null, 79, 76, null, 71,
  null, null, 74, null, 79, 76, null, null,
  null, null, 72, null, 77, 76, null, 72,
  null, null, 71, null, 76, 74, null, 71,
  null, null, 72, null, 76, 74, null, 72,
  null, null, 74, null, 79, 74, null, null,
];

// Key-safe ambient C-Lydian shimmer notes that layer delicately over `music-hub`
const HUB_STUDIO_SHIMMER: Record<RainbowColor, readonly number[]> = {
  red: [72, 79],       // Warm open C5-G5 marimba sparkle
  orange: [74, 81],    // Sunlit D5-A5 harp overtone
  yellow: [83, 86],    // Twinkling B5-D6 celesta star
  green: [76, 79],     // Leafy E5-G5 kalimba dewdrop
  blue: [79, 84],      // Airy G5-C6 breathy ocarina shimmer
  violet: [86, 90],    // Crystalline D6-F#6 Lydian aurora halo
};

// Key-safe ambient shimmer notes that layer delicately over each ElevenLabs studio biome loop!
const BIOME_STUDIO_SHIMMER: Record<RainbowColor, readonly number[]> = {
  red: [79, 83, 86],       // G major pentatonic warm marimba/bell sparkles (G5, B5, D6)
  orange: [74, 78, 81, 86], // D Lydian sunlit harp overtones (D5, F#5, A5, D6)
  yellow: [84, 88, 91, 95], // C Lydian twinkling celesta stars (C6, E6, G6, B6)
  green: [76, 80, 83, 88],  // E major pentatonic forest kalimba dewdrops (E5, G#5, B5, E6)
  blue: [75, 79, 82, 87],   // Eb major liquid water-drop celesta (Eb5, G5, Bb5, Eb6)
  violet: [81, 85, 88, 92], // A Lydian shimmering aurora glass chimes (A5, C#6, E6, G#6)
};
const RED_CHORDS: readonly (readonly number[])[] = [
  [55, 59, 62, 67],
  [48, 55, 60, 64],
  [50, 57, 62, 66],
  [55, 59, 62, 67],
  [52, 59, 64, 67],
  [48, 55, 60, 64],
  [57, 60, 64, 67],
  [50, 57, 62, 64],
];

const RED_MARIMBA_MELODY: readonly (number | null)[] = [
  74, null, 76, 79, null, 76, 74, 71,
  72, null, 74, 76, null, 72, 67, null,
  69, null, 71, 74, null, 76, 74, 71,
  67, null, 71, 74, null, 79, null, null,
  76, null, 79, 81, null, 79, 76, 74,
  72, null, 76, 79, null, 76, 72, null,
  74, null, 72, 69, null, 71, 72, 74,
  76, null, 74, 71, null, 69, 67, null,
];

// --- 3. ORANGE BIOME: Spiral-Sun Canyon (D Major / Lydian, 3/4 Swirling Waltz) ---
const ORANGE_CHORDS: readonly (readonly number[])[] = [
  [50, 57, 62, 66],
  [49, 57, 61, 64],
  [47, 54, 59, 62],
  [55, 59, 62, 66],
  [52, 59, 62, 67],
  [57, 62, 64, 69],
  [55, 59, 62, 66],
  [57, 61, 64, 69],
];

const ORANGE_OCARINA_WALTZ: readonly (readonly [number, number] | null)[] = [
  [74, 2], null, [78, 2], null, [81, 2], null,
  [76, 4], null, null, null, [73, 2], null,
  [74, 2], null, [76, 2], null, [78, 2], null,
  [81, 4], null, null, null, [79, 2], null,
  [76, 2], null, [78, 2], null, [79, 2], null,
  [81, 2], null, [79, 2], null, [76, 2], null,
  [78, 2], null, [74, 2], null, [71, 2], null,
  [73, 4], null, null, null, null, null,
];

// --- 4. YELLOW BIOME: Giggle-Cloud Peaks (C Lydian, 102 BPM) ---
const YELLOW_CHORDS: readonly (readonly number[])[] = [
  [48, 55, 60, 64, 71],
  [48, 54, 57, 62, 66],
  [52, 59, 62, 67, 71],
  [55, 59, 62, 66, 71],
  [53, 57, 60, 64, 71],
  [52, 59, 62, 64, 67],
  [50, 57, 60, 64, 69],
  [55, 60, 62, 64, 67],
];

const YELLOW_CELESTA_MELODY: readonly (number | null)[] = [
  79, null, 83, null, 86, 84, 83, null,
  81, null, 78, null, 79, null, 83, null,
  84, null, 83, 79, null, 76, 79, null,
  83, null, 86, null, 88, null, 86, null,
  83, null, 81, null, 79, 81, 83, null,
  79, null, 76, null, 74, null, 76, null,
  77, null, 79, 81, null, 83, 84, null,
  83, null, 79, null, 76, null, null, null,
];

// --- 5. GREEN BIOME: Belly-Sprout Jungle (E Major Pentatonic, 106 BPM) ---
const GREEN_CHORDS: readonly (readonly number[])[] = [
  [52, 59, 64, 68],
  [51, 59, 63, 66],
  [49, 56, 61, 64],
  [57, 61, 64, 66],
  [54, 57, 61, 64],
  [56, 59, 63, 68],
  [57, 61, 64, 68],
  [59, 63, 66, 68],
];

const GREEN_KALIMBA_LEAD: readonly (number | null)[] = [
  76, 80, null, 76, 73, null, 76, null,
  78, 80, null, 76, 71, null, 76, null,
  73, 76, null, 80, 83, null, 80, 76,
  73, null, 76, 78, null, 76, 73, null,
  76, 73, null, 78, 80, null, 76, null,
  80, 83, null, 80, 78, null, 76, null,
  73, 76, 80, null, 83, 85, null, 83,
  80, null, 78, 76, null, 71, null, null,
];

const GREEN_KALIMBA_COUNTER: readonly (number | null)[] = [
  null, null, 68, null, null, 64, null, 68,
  null, null, 66, null, null, 63, null, 66,
  null, null, 64, null, null, 68, null, 64,
  null, null, 69, null, null, 64, null, 69,
  null, null, 66, null, null, 69, null, 66,
  null, null, 68, null, null, 71, null, 68,
  null, null, 69, null, null, 73, null, 69,
  null, null, 71, null, null, 66, null, null,
];

// --- 6. BLUE BIOME: Puddle-Ripple Lagoon (Eb Major, 6/8 Lullaby) ---
const BLUE_CHORDS: readonly (readonly number[])[] = [
  [51, 58, 63, 67, 70],
  [56, 60, 63, 67, 72],
  [53, 56, 60, 63, 67],
  [58, 62, 65, 67, 70],
  [48, 55, 58, 63, 67],
  [56, 60, 63, 67, 70],
  [58, 63, 65, 67, 70],
  [51, 58, 63, 67, 70],
];

const BLUE_LULLABY_OCARINA: readonly (readonly [number, number] | null)[] = [
  [75, 3], null, null, [77, 2], null, [79, 1],
  [80, 3], null, null, [79, 2], null, [75, 1],
  [72, 3], null, null, [74, 2], null, [75, 1],
  [74, 5], null, null, null, null, null,
  [79, 3], null, null, [77, 2], null, [75, 1],
  [72, 3], null, null, [75, 2], null, [77, 1],
  [75, 2], null, [74, 2], null, [70, 2], null,
  [75, 5], null, null, null, null, null,
];

// --- 7. VIOLET BIOME: Zigzag Aurora Arch (A Lydian, 94 BPM) ---
const VIOLET_CHORDS: readonly (readonly number[])[] = [
  [57, 61, 64, 68, 73],
  [57, 63, 66, 71, 75],
  [49, 56, 61, 64, 68],
  [56, 59, 64, 68, 71],
  [54, 61, 64, 68, 73],
  [50, 57, 61, 66, 68],
  [47, 54, 57, 62, 66],
  [52, 59, 61, 64, 68],
];

const VIOLET_AURORA_MELODY: readonly (number | null)[] = [
  85, null, 83, null, 80, null, 76, 80,
  83, null, 87, null, 85, null, 83, null,
  80, null, 76, null, 80, 83, 85, null,
  88, null, 85, null, 83, null, null, null,
  81, null, 80, null, 76, null, 73, 76,
  80, null, 81, null, 85, null, 83, null,
  78, null, 80, null, 83, null, 80, null,
  76, null, 80, null, 83, null, null, null,
];

// --- 8. FINALE: Grumble-Smudge 18-Legged Hug Celebration (Soaring C Lydian / Major) ---
const FINALE_OCARINA_SOAR: readonly (readonly [number, number] | null)[] = [
  [72, 2], null, [76, 2], null, [79, 2], null, [81, 2], null,
  [83, 3], null, null, [81, 1], [79, 4], null, null, null,
  [76, 2], null, [79, 2], null, [83, 2], null, [81, 2], null,
  [79, 3], null, null, [76, 1], [74, 4], null, null, null,
  [72, 2], null, [74, 2], null, [76, 2], null, [79, 2], null,
  [81, 2], null, [79, 2], null, [76, 2], null, [74, 2], null,
  [76, 2], null, [79, 2], null, [81, 2], null, [84, 2], null,
  [83, 2], null, [81, 2], null, [79, 4], null, null, null,
];

interface ActiveLoopHandle {
  cueId: string;
  source: AudioBufferSourceNode;
  gain: GainNode;
  filter: BiquadFilterNode;
}

export class AdaptiveMusic {
  private ctx: AudioContext | null = null;
  private musicOut: GainNode | null = null;
  private warmthFilter: BiquadFilterNode | null = null;
  private reverbNode: ConvolverNode | null = null;
  private reverbSend: GainNode | null = null;
  private delayLeft: DelayNode | null = null;
  private delayRight: DelayNode | null = null;
  private delaySend: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  // Optional ElevenLabs studio music buffer provider
  private getCueBuffer: MusicCueBufferProvider | null = null;
  private activeLoop: ActiveLoopHandle | null = null;
  private trackUsingStudioLoop = false;

  // Current active procedural track bus + hub stem gain nodes
  private activeTrackBus: GainNode | null = null;
  private hubStemGains: Record<RainbowColor, GainNode> | null = null;

  private currentTrack: MusicTrackId = 'hub';
  private restoredColors = new Set<RainbowColor>();
  private hasRequestedTrack = false;
  private isPlaying = false;

  // Lookahead scheduler state
  private schedulerId: ReturnType<typeof setInterval> | null = null;
  private nextStepTime = 0;
  private currentStep = 0;

  // Volume & ducking
  private baseVolume = 0.72;
  private duckFactor = 1.0;

  public setBufferProvider(provider: MusicCueBufferProvider): void {
    this.getCueBuffer = provider;
  }

  /**
   * Called by AudioEngine when a studio music loop finishes decoding asynchronously
   * so the currently playing Hub / Finale / Studio seamlessly crossfades to it!
   */
  public notifyStudioCueReady(cueId: string): void {
    if (!this.ctx || !this.isPlaying) return;
    const desired = this.getDesiredStudioCueId(this.currentTrack);
    if (desired === cueId && this.activeLoop?.cueId !== cueId) {
      this.startTrack(this.currentTrack, 1.35);
    }
  }

  public attachContext(ctx: AudioContext, destination: AudioNode): void {
    if (this.ctx === ctx) return;
    this.ctx = ctx;

    const musicOut = ctx.createGain();
    musicOut.gain.value = this.baseVolume * this.duckFactor;

    const warmthFilter = ctx.createBiquadFilter();
    warmthFilter.type = 'lowpass';
    warmthFilter.frequency.value = 8800;
    warmthFilter.Q.value = 0.5;

    warmthFilter.connect(musicOut);
    musicOut.connect(destination);

    // Sunlit-room stereo reverb
    const reverbNode = ctx.createConvolver();
    reverbNode.buffer = createWarmReverbImpulse(ctx, 1.9, 2.65);

    const reverbSend = ctx.createGain();
    reverbSend.gain.value = 0.28;

    const reverbReturn = ctx.createGain();
    reverbReturn.gain.value = 0.85;

    reverbSend.connect(reverbNode);
    reverbNode.connect(reverbReturn);
    reverbReturn.connect(warmthFilter);

    // Gentle stereo ping-pong echo for celesta, harp & aurora chimes
    const delaySend = ctx.createGain();
    delaySend.gain.value = 0.16;

    const delayLeft = ctx.createDelay(1.0);
    delayLeft.delayTime.value = 0.31;

    const delayRight = ctx.createDelay(1.0);
    delayRight.delayTime.value = 0.46;

    const delayFilter = ctx.createBiquadFilter();
    delayFilter.type = 'lowpass';
    delayFilter.frequency.value = 2800;

    const feedback = ctx.createGain();
    feedback.gain.value = 0.22;

    const panL = this.createPanner(ctx, -0.55);
    const panR = this.createPanner(ctx, 0.55);

    delaySend.connect(delayFilter);
    delayFilter.connect(delayLeft);
    delayLeft.connect(panL);
    panL.connect(warmthFilter);
    delayLeft.connect(delayRight);
    delayRight.connect(panR);
    panR.connect(warmthFilter);
    delayRight.connect(feedback);
    feedback.connect(delayFilter);

    this.musicOut = musicOut;
    this.warmthFilter = warmthFilter;
    this.reverbNode = reverbNode;
    this.reverbSend = reverbSend;
    this.delayLeft = delayLeft;
    this.delayRight = delayRight;
    this.delaySend = delaySend;
    this.noiseBuffer = createSoftNoiseBuffer(ctx);

    if (this.hasRequestedTrack) {
      this.startTrack(this.currentTrack, 1.0);
    }
  }

  /**
   * Switches smoothly to a biome or the Rainbow Hub.
   * On the Hub, updating `restoredColors` smoothly blooms each color's
   * live instrument stem without restarting the musical phrase!
   */
  public setPage(pageId: PageId, restoredColors?: readonly RainbowColor[]): void {
    this.hasRequestedTrack = true;
    if (restoredColors) {
      this.restoredColors = new Set(restoredColors);
    }

    if (!this.ctx) {
      this.currentTrack = pageId;
      return;
    }

    if (this.isPlaying && this.currentTrack === pageId) {
      if (pageId === 'hub') {
        this.applyHubStemMix(1.2);
      }
      return;
    }

    this.currentTrack = pageId;
    this.startTrack(pageId, 1.05);
  }

  /** Smoothly updates active Rainbow Hub stems / bloom warmth without restarting music. */
  public updateRestoredColors(restoredColors: readonly RainbowColor[]): void {
    this.restoredColors = new Set(restoredColors);
    if (this.ctx && this.isPlaying && this.currentTrack === 'hub') {
      this.applyHubStemMix(1.3);
    }
  }

  /** Launches the soaring Grumble-Smudge 18-Legged Hug Celebration soundtrack. */
  public playFinale(): void {
    this.hasRequestedTrack = true;
    if (!this.ctx) {
      this.currentTrack = 'finale';
      return;
    }
    if (this.isPlaying && this.currentTrack === 'finale') {
      return;
    }
    this.currentTrack = 'finale';
    this.startTrack('finale', 1.25);
  }

  /** Launches the cozy playful soundtrack for Emma's Free-Paint Crayon Studio. */
  public playStudio(): void {
    this.hasRequestedTrack = true;
    if (!this.ctx) {
      this.currentTrack = 'studio';
      return;
    }
    if (this.isPlaying && this.currentTrack === 'studio') {
      return;
    }
    this.currentTrack = 'studio';
    this.startTrack('studio', 1.0);
  }

  /** Smoothly ducks or restores music volume (e.g. during storybook narration). */
  public setDucking(factor: number, rampSec = 0.35): void {
    this.duckFactor = Math.max(0.15, Math.min(1, factor));
    if (!this.ctx || !this.musicOut) return;
    const now = this.ctx.currentTime;
    this.musicOut.gain.cancelScheduledValues(now);
    this.musicOut.gain.setTargetAtTime(
      this.baseVolume * this.duckFactor,
      now,
      Math.max(0.03, rampSec * 0.35),
    );
  }

  /** Temporarily dips music for big emotional SFX moments (Color Bloom / Hug). */
  public duckTemporarily(factor: number, holdSec: number, releaseSec = 0.9): void {
    if (!this.ctx || !this.musicOut) return;
    const now = this.ctx.currentTime;
    const target = this.baseVolume * Math.max(0.2, Math.min(1, factor));
    const restore = this.baseVolume * this.duckFactor;
    this.musicOut.gain.cancelScheduledValues(now);
    this.musicOut.gain.setValueAtTime(this.musicOut.gain.value, now);
    this.musicOut.gain.linearRampToValueAtTime(target, now + 0.12);
    this.musicOut.gain.setValueAtTime(target, now + 0.12 + holdSec);
    this.musicOut.gain.linearRampToValueAtTime(restore, now + 0.12 + holdSec + releaseSec);
  }

  public setVolume(volume: number): void {
    this.baseVolume = Math.max(0, Math.min(1, volume));
    if (!this.ctx || !this.musicOut) return;
    const now = this.ctx.currentTime;
    this.musicOut.gain.cancelScheduledValues(now);
    this.musicOut.gain.setTargetAtTime(this.baseVolume * this.duckFactor, now, 0.05);
  }

  public stop(fadeSec = 0.6): void {
    if (this.schedulerId !== null) {
      clearInterval(this.schedulerId);
      this.schedulerId = null;
    }
    this.isPlaying = false;
    this.fadeOutActiveBus(fadeSec);
    this.fadeOutActiveLoop(fadeSec);
  }

  public dispose(): void {
    this.stop(0.1);
    const nodes: (AudioNode | null)[] = [
      this.musicOut,
      this.warmthFilter,
      this.reverbNode,
      this.reverbSend,
      this.delayLeft,
      this.delayRight,
      this.delaySend,
    ];
    for (const node of nodes) {
      if (node) {
        try {
          node.disconnect();
        } catch {
          // Already disconnected
        }
      }
    }
    this.ctx = null;
    this.musicOut = null;
    this.warmthFilter = null;
    this.reverbNode = null;
    this.reverbSend = null;
    this.delayLeft = null;
    this.delayRight = null;
    this.delaySend = null;
    this.noiseBuffer = null;
    this.activeTrackBus = null;
    this.hubStemGains = null;
    this.activeLoop = null;
  }

  // ============================================================================
  // Track Crossfading, Studio Loop Integration & Lookahead Scheduler
  // ============================================================================

  private getDesiredStudioCueId(track: MusicTrackId): string | null {
    if (track === 'studio') return 'music-playful';
    return `music-${track}`;
  }

  private getHubStudioFilterHz(): number {
    // Smoothly opens from cozy warm pencil-sketch lullaby (0 colors) to sunlit full spectrum (6 colors)!
    const count = this.restoredColors.size;
    const table = [1350, 2300, 3600, 5600, 8800, 13000, 18500];
    return table[Math.min(count, table.length - 1)];
  }

  private startTrack(track: MusicTrackId, fadeSec: number): void {
    if (!this.ctx || !this.warmthFilter) return;

    this.fadeOutActiveBus(fadeSec);
    this.fadeOutActiveLoop(fadeSec);

    const now = this.ctx.currentTime;
    const studioCueId = this.getDesiredStudioCueId(track);
    const studioLoop = studioCueId && this.getCueBuffer ? this.getCueBuffer(studioCueId) : null;

    this.trackUsingStudioLoop = false;

    if (studioLoop && studioCueId) {
      // Launch seamlessly looping ElevenLabs studio acoustic track
      const src = this.ctx.createBufferSource();
      src.buffer = studioLoop.buffer;
      src.loop = true;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.Q.value = 0.5;
      filter.frequency.setValueAtTime(
        track === 'hub' ? this.getHubStudioFilterHz() : 18500,
        now,
      );

      const gain = this.ctx.createGain();
      const targetVol = Math.max(0.25, Math.min(1.0, studioLoop.volume * 1.45));
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(targetVol, now + fadeSec);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.musicOut!);
      src.start(now);

      this.activeLoop = { cueId: studioCueId, source: src, gain, filter };
      this.trackUsingStudioLoop = true;

      if (track === 'finale' || track === 'studio') {
        // Finale & Studio shine purely on their lush ElevenLabs studio loop
        this.isPlaying = true;
        return;
      }
      // On Hub & all 6 Biomes, also layer delicate key-matched procedural sparkle chimes!
    }

    // Create procedural bus (powers all 6 biomes, offline Hub/Finale/Studio, and Hub color shimmers)
    const newBus = this.ctx.createGain();
    newBus.gain.setValueAtTime(0.0001, now);
    newBus.gain.linearRampToValueAtTime(1.0, now + fadeSec);
    newBus.connect(this.warmthFilter);
    this.activeTrackBus = newBus;

    if (track === 'hub') {
      const stems = {} as Record<RainbowColor, GainNode>;
      for (const color of RAINBOW_COLORS) {
        const stemGain = this.ctx.createGain();
        stemGain.gain.setValueAtTime(this.restoredColors.has(color) ? 1.0 : 0.0001, now);
        stemGain.connect(newBus);
        stems[color] = stemGain;
      }
      this.hubStemGains = stems;
    } else {
      this.hubStemGains = null;
    }

    this.currentStep = 0;
    this.nextStepTime = now + 0.08;
    this.isPlaying = true;

    if (this.schedulerId === null) {
      this.schedulerId = setInterval(() => this.schedulerTick(), 45);
    }
  }

  private fadeOutActiveLoop(fadeSec: number): void {
    if (!this.ctx || !this.activeLoop) return;
    const outgoing = this.activeLoop;
    this.activeLoop = null;
    const now = this.ctx.currentTime;
    const safeFade = Math.max(0.08, fadeSec);

    try {
      outgoing.gain.gain.cancelScheduledValues(now);
      outgoing.gain.gain.setValueAtTime(Math.max(0.0001, outgoing.gain.gain.value), now);
      outgoing.gain.gain.exponentialRampToValueAtTime(0.0001, now + safeFade);
      outgoing.source.stop(now + safeFade + 0.06);
    } catch {
      try {
        outgoing.source.stop();
      } catch {
        // Already stopped
      }
    }

    setTimeout(() => {
      try {
        outgoing.source.disconnect();
        outgoing.filter.disconnect();
        outgoing.gain.disconnect();
      } catch {
        // Already disconnected
      }
    }, Math.ceil((safeFade + 0.25) * 1000));
  }

  private fadeOutActiveBus(fadeSec: number): void {
    if (!this.ctx || !this.activeTrackBus) return;
    const outgoing = this.activeTrackBus;
    const now = this.ctx.currentTime;
    const safeFade = Math.max(0.08, fadeSec);
    try {
      outgoing.gain.cancelScheduledValues(now);
      outgoing.gain.setValueAtTime(Math.max(0.0001, outgoing.gain.value), now);
      outgoing.gain.exponentialRampToValueAtTime(0.0001, now + safeFade);
    } catch {
      outgoing.gain.linearRampToValueAtTime(0, now + safeFade);
    }
    this.activeTrackBus = null;
    this.hubStemGains = null;

    setTimeout(() => {
      try {
        outgoing.disconnect();
      } catch {
        // Already disconnected
      }
    }, Math.ceil((safeFade + 0.25) * 1000));
  }

  private applyHubStemMix(rampSec: number): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const timeConstant = Math.max(0.08, rampSec * 0.35);

    if (this.activeLoop && this.activeLoop.cueId === 'music-hub') {
      this.activeLoop.filter.frequency.cancelScheduledValues(now);
      this.activeLoop.filter.frequency.setTargetAtTime(
        this.getHubStudioFilterHz(),
        now,
        timeConstant,
      );
    }

    if (this.hubStemGains) {
      for (const color of RAINBOW_COLORS) {
        const gainNode = this.hubStemGains[color];
        const target = this.restoredColors.has(color) ? 1.0 : 0.0001;
        gainNode.gain.cancelScheduledValues(now);
        gainNode.gain.setTargetAtTime(target, now, timeConstant);
      }
    }
  }

  private schedulerTick(): void {
    if (!this.ctx || !this.isPlaying || !this.activeTrackBus) return;
    if (this.ctx.state !== 'running') return;

    const now = this.ctx.currentTime;
    if (this.nextStepTime < now - 0.35) {
      this.nextStepTime = now + 0.05;
    }

    const lookaheadSec = 0.14;
    const cfg = TRACK_CONFIGS[this.currentTrack];
    const baseStepDur = 60 / cfg.bpm / cfg.stepsPerBeat;

    while (this.nextStepTime < now + lookaheadSec) {
      const step = this.currentStep;
      const isOffbeat = step % 2 === 1;
      const swingOffset = isOffbeat ? baseStepDur * cfg.swing : 0;
      const playTime = this.nextStepTime + swingOffset;

      this.scheduleTrackStep(this.currentTrack, step, playTime, baseStepDur);

      this.nextStepTime += baseStepDur;
      this.currentStep = (step + 1) % cfg.totalSteps;
    }
  }

  // ============================================================================
  // Per-Biome Musical Arrangements
  // ============================================================================

  private scheduleTrackStep(
    track: MusicTrackId,
    step: number,
    time: number,
    stepDur: number,
  ): void {
    const bus = this.activeTrackBus;
    if (!bus) return;

    switch (track) {
      case 'hub':
        if (this.trackUsingStudioLoop) {
          this.scheduleHubStudioShimmerStep(step, time, stepDur);
        } else {
          this.scheduleHubStep(step, time, stepDur, bus);
        }
        break;
      case 'red':
      case 'orange':
      case 'yellow':
      case 'green':
      case 'blue':
      case 'violet':
        if (this.trackUsingStudioLoop) {
          this.scheduleBiomeStudioShimmerStep(track, step, time, stepDur, bus);
        } else if (track === 'red') {
          this.scheduleRedStep(step, time, stepDur, bus);
        } else if (track === 'orange') {
          this.scheduleOrangeStep(step, time, stepDur, bus);
        } else if (track === 'yellow') {
          this.scheduleYellowStep(step, time, stepDur, bus);
        } else if (track === 'green') {
          this.scheduleGreenStep(step, time, stepDur, bus);
        } else if (track === 'blue') {
          this.scheduleBlueStep(step, time, stepDur, bus);
        } else {
          this.scheduleVioletStep(step, time, stepDur, bus);
        }
        break;
      case 'finale':
        this.scheduleFinaleStep(step, time, stepDur, bus);
        break;
      case 'studio':
        this.scheduleStudioStep(step, time, stepDur, bus);
        break;
    }
  }

  /**
   * Subtle key-matched ambient procedural chimes twinkling delicately over
   * each ElevenLabs studio biome loop so studio warmth & live synth magic blend!
   */
  private scheduleBiomeStudioShimmerStep(
    color: RainbowColor,
    step: number,
    time: number,
    stepDur: number,
    bus: GainNode,
  ): void {
    const notes = BIOME_STUDIO_SHIMMER[color];
    const barSize = color === 'orange' || color === 'blue' ? 6 : 8;
    const beatInBar = step % barSize;
    const bar = Math.floor(step / barSize);

    if (beatInBar !== 0 && beatInBar !== Math.floor(barSize / 2)) return;
    if ((bar + beatInBar) % 3 !== 0) return;

    const note = notes[(bar + step) % notes.length];
    const pan = -0.45 + humanize(step, 17) * 0.9;

    switch (color) {
      case 'red':
        this.playMarimba(time, midiToFreq(note), stepDur * 2.4, 0.048, bus, pan);
        break;
      case 'orange':
        this.playHarpUkulele(time, midiToFreq(note), stepDur * 3.2, 0.045, bus, pan, true);
        break;
      case 'yellow':
        this.playCelesta(time, midiToFreq(note), stepDur * 3.8, 0.048, bus, pan, true);
        break;
      case 'green':
        this.playKalimba(time, midiToFreq(note), stepDur * 2.8, 0.05, bus, pan);
        break;
      case 'blue':
        this.playCelesta(time, midiToFreq(note), stepDur * 4.2, 0.042, bus, pan, true);
        break;
      case 'violet':
        this.playAuroraChime(time, midiToFreq(note), stepDur * 5.2, 0.046, bus, pan);
        break;
    }
  }

  /**
   * Subtle, airy C-Lydian crystalline shimmer layers floating delicately
   * over the ElevenLabs `music-hub` acoustic bed as each rainbow color returns.
   */
  private scheduleHubStudioShimmerStep(step: number, time: number, stepDur: number): void {
    const stems = this.hubStemGains;
    if (!stems) return;

    const beatInBar = step % 8;
    const bar = Math.floor(step / 8);

    if (beatInBar === 0 && bar % 2 === 0) {
      const [n1, n2] = HUB_STUDIO_SHIMMER.red;
      this.playMarimba(time, midiToFreq(n1), stepDur * 2.4, 0.055, stems.red, -0.4);
      this.playMarimba(time + stepDur * 2, midiToFreq(n2), stepDur * 2.4, 0.045, stems.red, 0.35);
    }
    if (beatInBar === 2 && bar % 2 === 1) {
      const [n1, n2] = HUB_STUDIO_SHIMMER.orange;
      this.playHarpUkulele(time, midiToFreq(n1), stepDur * 3.5, 0.05, stems.orange, 0.42, true);
      this.playHarpUkulele(time + 0.05, midiToFreq(n2), stepDur * 3.5, 0.04, stems.orange, -0.35, true);
    }
    if (beatInBar === 4) {
      const [n1, n2] = HUB_STUDIO_SHIMMER.yellow;
      const note = bar % 2 === 0 ? n1 : n2;
      this.playCelesta(time, midiToFreq(note), stepDur * 4.0, 0.055, stems.yellow, bar % 2 === 0 ? -0.5 : 0.5, true);
    }
    if (beatInBar === 6 && bar % 2 === 0) {
      const [n1, n2] = HUB_STUDIO_SHIMMER.green;
      this.playKalimba(time, midiToFreq(n1), stepDur * 2.6, 0.055, stems.green, 0.38);
      this.playKalimba(time + stepDur, midiToFreq(n2), stepDur * 2.6, 0.045, stems.green, -0.32);
    }
    if (beatInBar === 0 && bar % 4 === 2) {
      const [n1] = HUB_STUDIO_SHIMMER.blue;
      this.playOcarina(time, midiToFreq(n1), stepDur * 4.5, 0.045, stems.blue, 0.08);
    }
    if (beatInBar === 0 && bar % 2 === 1) {
      const [n1, n2] = HUB_STUDIO_SHIMMER.violet;
      this.playAuroraChime(time, midiToFreq(n1), stepDur * 6.5, 0.048, stems.violet, -0.55);
      this.playAuroraChime(time + 0.09, midiToFreq(n2), stepDur * 6.5, 0.04, stems.violet, 0.55);
    }
  }

  /** Rainbow Hub (Full 6-Stem Procedural Orchestra when offline / fallback). */
  private scheduleHubStep(step: number, time: number, stepDur: number, baseBus: GainNode): void {
    const bar = Math.floor(step / 8);
    const beatInBar = step % 8;
    const chord = HUB_CHORDS[bar % HUB_CHORDS.length];
    const stems = this.hubStemGains;

    // Base layer: warm breathing Cello Pad + sparse Harp pulse
    if (beatInBar === 0) {
      this.playCelloPad(time, midiToFreq(chord[0] - 12), stepDur * 8.2, 0.14, baseBus, -0.15);
      this.playCelloPad(time, midiToFreq(chord[1]), stepDur * 8.2, 0.085, baseBus, 0.2);
      this.playCelloPad(time, midiToFreq(chord[2]), stepDur * 8.2, 0.065, baseBus, -0.25);
      this.playHarpUkulele(time, midiToFreq(chord[0] + 12), stepDur * 4, 0.11, baseBus, -0.3, true);
    }
    if (beatInBar === 4) {
      this.playHarpUkulele(time, midiToFreq(chord[2] + 12), stepDur * 3.5, 0.09, baseBus, 0.28, true);
    }
    if (beatInBar === 6) {
      this.playHarpUkulele(time, midiToFreq(chord[3] + 12), stepDur * 2.5, 0.075, baseBus, 0.15, true);
    }

    if (!stems) return;

    // RED STEM: Bouncy warm Rosewood Marimba
    const marimbaNote = HUB_MARIMBA_RIFF[step];
    if (marimbaNote !== null) {
      const vel = 0.15 + humanize(step, 1) * 0.04;
      this.playMarimba(time, midiToFreq(marimbaNote), stepDur * 2.2, vel, stems.red, -0.35);
    }

    // ORANGE STEM: Sunlit plucked Ukulele sway
    if (beatInBar === 0 || beatInBar === 3 || beatInBar === 5) {
      const strumNotes = [chord[1], chord[2], chord[3]];
      strumNotes.forEach((midi, idx) => {
        this.playHarpUkulele(
          time + idx * 0.022,
          midiToFreq(midi),
          stepDur * 2.4,
          0.075 + (beatInBar === 0 ? 0.025 : 0),
          stems.orange,
          0.35,
          false,
        );
      });
    }

    // YELLOW STEM: Twinkling Cloud-Celesta stars
    const celestaNote = HUB_CELESTA_STARS[step];
    if (celestaNote !== null) {
      const pan = -0.5 + (step % 4) * 0.33;
      this.playCelesta(time, midiToFreq(celestaNote), stepDur * 3.2, 0.095, stems.yellow, pan, true);
    }

    // GREEN STEM: Forest Kalimba + soft brushed groove
    const kalimbaNote = HUB_KALIMBA_PLAY[step];
    if (kalimbaNote !== null) {
      this.playKalimba(time, midiToFreq(kalimbaNote), stepDur * 2.6, 0.115, stems.green, 0.25);
    }
    if (beatInBar === 0 || beatInBar === 4) {
      this.playSoftBrush(time, 'heartbeat', 0.14, stems.green, 0);
    }
    if (beatInBar === 2 || beatInBar === 6) {
      this.playSoftBrush(time, 'shaker', 0.065, stems.green, -0.2);
    }

    // BLUE STEM: Soaring Breathy Ocarina storybook theme
    const ocarinaEntry = HUB_OCARINA_MELODY[step];
    if (ocarinaEntry !== null) {
      const [midi, durSteps] = ocarinaEntry;
      this.playOcarina(time, midiToFreq(midi), stepDur * durSteps * 0.96, 0.135, stems.blue, 0.05);
    }

    // VIOLET STEM: Shimmering Aurora Chime halo
    if (beatInBar === 0) {
      this.playAuroraChime(time, midiToFreq(chord[3] + 12), stepDur * 7, 0.07, stems.violet, -0.45);
      this.playAuroraChime(time + stepDur * 0.5, midiToFreq(chord[2] + 12), stepDur * 6, 0.055, stems.violet, 0.45);
    }
    if (beatInBar === 5) {
      this.playAuroraChime(time, midiToFreq(chord[3] + 19), stepDur * 4.5, 0.05, stems.violet, 0.3);
    }
  }

  /** Red Biome: Ember Bounce Meadow — joyful folk-marimba hop! */
  private scheduleRedStep(step: number, time: number, stepDur: number, bus: GainNode): void {
    const bar = Math.floor(step / 8);
    const beatInBar = step % 8;
    const chord = RED_CHORDS[bar % RED_CHORDS.length];

    if (beatInBar === 0) {
      this.playMarimba(time, midiToFreq(chord[0] - 12), stepDur * 2.5, 0.24, bus, -0.1);
      this.playSoftBrush(time, 'heartbeat', 0.18, bus, 0);
    } else if (beatInBar === 4) {
      this.playMarimba(time, midiToFreq(chord[1] - 12), stepDur * 2.2, 0.2, bus, -0.1);
      this.playSoftBrush(time, 'heartbeat', 0.13, bus, 0);
    } else if (beatInBar === 2 || beatInBar === 6) {
      chord.slice(1).forEach((m, i) => {
        this.playHarpUkulele(time + i * 0.015, midiToFreq(m), stepDur * 1.4, 0.095, bus, 0.32, false);
      });
      this.playSoftBrush(time, 'wood', 0.11, bus, 0.25);
    }

    if (beatInBar % 2 === 1) {
      this.playSoftBrush(time, 'shaker', 0.05, bus, -0.3);
    }

    const lead = RED_MARIMBA_MELODY[step];
    if (lead !== null) {
      const vel = 0.2 + humanize(step, 2) * 0.05;
      this.playMarimba(time, midiToFreq(lead), stepDur * 2.0, vel, bus, -0.18);
      if (beatInBar === 0 || beatInBar === 3) {
        this.playKalimba(time, midiToFreq(lead + 12), stepDur * 1.6, 0.055, bus, 0.4);
      }
    }

    if (beatInBar === 0 && bar % 2 === 0) {
      this.playCelloPad(time, midiToFreq(chord[0]), stepDur * 15, 0.085, bus, 0);
    }
  }

  /** Orange Biome: Spiral-Sun Canyon — sunny swirling 3/4 waltz! */
  private scheduleOrangeStep(step: number, time: number, stepDur: number, bus: GainNode): void {
    const bar = Math.floor(step / 6);
    const beatInBar = step % 6;
    const chord = ORANGE_CHORDS[bar % ORANGE_CHORDS.length];

    if (beatInBar === 0) {
      this.playHarpUkulele(time, midiToFreq(chord[0]), stepDur * 3.2, 0.18, bus, -0.25, true);
      this.playCelloPad(time, midiToFreq(chord[0] - 12), stepDur * 6.2, 0.12, bus, -0.1);
      this.playSoftBrush(time, 'heartbeat', 0.12, bus, 0);
    } else if (beatInBar === 2 || beatInBar === 4) {
      const vel = beatInBar === 2 ? 0.105 : 0.085;
      chord.slice(1).forEach((m, i) => {
        this.playHarpUkulele(time + i * 0.018, midiToFreq(m), stepDur * 1.8, vel, bus, 0.3, false);
      });
      this.playSoftBrush(time, 'brush', 0.055, bus, 0.2);
    }

    if (beatInBar === 1 || beatInBar === 3 || beatInBar === 5) {
      const spiralIdx = (beatInBar + bar) % chord.length;
      this.playMarimba(
        time,
        midiToFreq(chord[spiralIdx] + 12),
        stepDur * 1.8,
        0.095,
        bus,
        -0.4 + spiralIdx * 0.25,
      );
    }

    const mel = ORANGE_OCARINA_WALTZ[step];
    if (mel !== null) {
      const [midi, durSteps] = mel;
      this.playOcarina(time, midiToFreq(midi), stepDur * durSteps * 0.95, 0.145, bus, 0.08);
    }
  }

  /** Yellow Biome: Giggle-Cloud Peaks — twinkly floating cloud-celesta! */
  private scheduleYellowStep(step: number, time: number, stepDur: number, bus: GainNode): void {
    const bar = Math.floor(step / 8);
    const beatInBar = step % 8;
    const chord = YELLOW_CHORDS[bar % YELLOW_CHORDS.length];

    if (beatInBar === 0) {
      this.playCelloPad(time, midiToFreq(chord[0]), stepDur * 8.5, 0.115, bus, -0.2);
      this.playCelloPad(time, midiToFreq(chord[3]), stepDur * 8.5, 0.075, bus, 0.25);
    }

    if (beatInBar === 0 || beatInBar === 2 || beatInBar === 4 || beatInBar === 6) {
      const idx = (beatInBar / 2) % chord.length;
      this.playHarpUkulele(
        time,
        midiToFreq(chord[idx] + 12),
        stepDur * 3.4,
        0.085,
        bus,
        -0.35 + idx * 0.22,
        true,
      );
    }

    const cel = YELLOW_CELESTA_MELODY[step];
    if (cel !== null) {
      const pan = -0.3 + humanize(step, 5) * 0.6;
      this.playCelesta(time, midiToFreq(cel), stepDur * 3.5, 0.14, bus, pan, true);
    }

    if (bar % 2 === 1 && beatInBar === 0) {
      this.playOcarina(time, midiToFreq(chord[4]), stepDur * 4.5, 0.085, bus, -0.25);
    }
  }

  /** Green Biome: Belly-Sprout Jungle — interlocking kalimba forest! */
  private scheduleGreenStep(step: number, time: number, stepDur: number, bus: GainNode): void {
    const bar = Math.floor(step / 8);
    const beatInBar = step % 8;
    const chord = GREEN_CHORDS[bar % GREEN_CHORDS.length];

    if (beatInBar === 0) {
      this.playMarimba(time, midiToFreq(chord[0] - 12), stepDur * 3.0, 0.21, bus, 0);
      this.playCelloPad(time, midiToFreq(chord[0]), stepDur * 8.2, 0.085, bus, 0);
      this.playSoftBrush(time, 'heartbeat', 0.15, bus, 0);
    } else if (beatInBar === 3) {
      this.playMarimba(time, midiToFreq(chord[1] - 12), stepDur * 2.0, 0.16, bus, -0.1);
    } else if (beatInBar === 5) {
      this.playMarimba(time, midiToFreq(chord[2] - 12), stepDur * 2.2, 0.15, bus, 0.1);
    }

    if (beatInBar % 2 === 0) {
      this.playSoftBrush(time, 'shaker', 0.06, bus, beatInBar % 4 === 0 ? -0.35 : 0.35);
    }
    if (beatInBar === 2 || beatInBar === 6) {
      this.playSoftBrush(time, 'wood', 0.085, bus, 0.22);
    }

    const lead = GREEN_KALIMBA_LEAD[step];
    if (lead !== null) {
      this.playKalimba(time, midiToFreq(lead), stepDur * 2.5, 0.165, bus, -0.32);
    }
    const counter = GREEN_KALIMBA_COUNTER[step];
    if (counter !== null) {
      this.playKalimba(time, midiToFreq(counter), stepDur * 2.4, 0.125, bus, 0.38);
    }
  }

  /** Blue Biome: Puddle-Ripple Lagoon — flowing 6/8 water-harp lullaby! */
  private scheduleBlueStep(step: number, time: number, stepDur: number, bus: GainNode): void {
    const bar = Math.floor(step / 6);
    const beatInBar = step % 6;
    const chord = BLUE_CHORDS[bar % BLUE_CHORDS.length];

    if (beatInBar === 0) {
      this.playCelloPad(time, midiToFreq(chord[0] - 12), stepDur * 6.5, 0.145, bus, -0.15);
      this.playCelloPad(time, midiToFreq(chord[2]), stepDur * 6.5, 0.08, bus, 0.2);
    }

    const wavePattern = [0, 1, 2, 4, 3, 2];
    const harpMidi = chord[wavePattern[beatInBar]];
    const harpPan = -0.45 + (beatInBar / 5) * 0.9;
    this.playHarpUkulele(time, midiToFreq(harpMidi), stepDur * 3.8, 0.115, bus, harpPan, true);

    if (beatInBar === 3 && bar % 2 === 0) {
      this.playCelesta(time, midiToFreq(chord[4] + 12), stepDur * 4.2, 0.08, bus, 0.45, true);
    } else if (beatInBar === 5 && bar % 2 === 1) {
      this.playCelesta(time, midiToFreq(chord[3] + 12), stepDur * 4.2, 0.07, bus, -0.42, true);
    }

    const lullaby = BLUE_LULLABY_OCARINA[step];
    if (lullaby !== null) {
      const [midi, durSteps] = lullaby;
      this.playOcarina(time, midiToFreq(midi), stepDur * durSteps * 0.96, 0.135, bus, 0);
    }
  }

  /** Violet Biome: Zigzag Aurora Arch — shimmering aurora chimes & celesta ribbons! */
  private scheduleVioletStep(step: number, time: number, stepDur: number, bus: GainNode): void {
    const bar = Math.floor(step / 8);
    const beatInBar = step % 8;
    const chord = VIOLET_CHORDS[bar % VIOLET_CHORDS.length];

    if (beatInBar === 0) {
      this.playCelloPad(time, midiToFreq(chord[0] - 12), stepDur * 8.6, 0.135, bus, -0.25);
      this.playCelloPad(time, midiToFreq(chord[1]), stepDur * 8.6, 0.085, bus, 0.25);
      this.playCelloPad(time, midiToFreq(chord[3]), stepDur * 8.6, 0.065, bus, 0);

      chord.slice(1).forEach((m, i) => {
        this.playHarpUkulele(
          time + i * 0.055,
          midiToFreq(m + 12),
          stepDur * 4.5,
          0.065,
          bus,
          -0.5 + i * 0.33,
          true,
        );
      });
    }

    const aurora = VIOLET_AURORA_MELODY[step];
    if (aurora !== null) {
      const pan = Math.sin(step * 0.7) * 0.55;
      this.playAuroraChime(time, midiToFreq(aurora), stepDur * 5.2, 0.115, bus, pan);
      this.playCelesta(time, midiToFreq(aurora), stepDur * 3.0, 0.065, bus, -pan * 0.7, true);
    }

    if ((bar === 2 || bar === 6) && beatInBar === 0) {
      this.playOcarina(time, midiToFreq(chord[4]), stepDur * 5.0, 0.095, bus, 0.1);
    }
  }

  /** Free-Paint Studio procedural fallback (cozy playful drawing breeze). */
  private scheduleStudioStep(step: number, time: number, stepDur: number, bus: GainNode): void {
    const bar = Math.floor(step / 8);
    const beatInBar = step % 8;
    const chord = HUB_CHORDS[bar % HUB_CHORDS.length];

    if (beatInBar === 0) {
      this.playHarpUkulele(time, midiToFreq(chord[0]), stepDur * 3.5, 0.14, bus, -0.25, true);
      this.playSoftBrush(time, 'heartbeat', 0.11, bus, 0);
    } else if (beatInBar === 2 || beatInBar === 6) {
      this.playHarpUkulele(time, midiToFreq(chord[2]), stepDur * 2.0, 0.09, bus, 0.28, false);
      this.playSoftBrush(time, 'shaker', 0.045, bus, -0.25);
    }

    const marimbaNote = HUB_MARIMBA_RIFF[step];
    if (marimbaNote !== null) {
      this.playMarimba(time, midiToFreq(marimbaNote), stepDur * 2.0, 0.135, bus, -0.25);
    }
    const celestaNote = HUB_CELESTA_STARS[step];
    if (celestaNote !== null) {
      this.playCelesta(time, midiToFreq(celestaNote), stepDur * 3.0, 0.085, bus, 0.35, true);
    }
  }

  /** Finale: Full-Orchestra Grumble-Smudge Hug Celebration (fallback when offline). */
  private scheduleFinaleStep(step: number, time: number, stepDur: number, bus: GainNode): void {
    const bar = Math.floor(step / 8);
    const beatInBar = step % 8;
    const chord = HUB_CHORDS[bar % HUB_CHORDS.length];

    if (beatInBar === 0) {
      this.playCelloPad(time, midiToFreq(chord[0] - 12), stepDur * 8.4, 0.16, bus, -0.2);
      this.playCelloPad(time, midiToFreq(chord[1]), stepDur * 8.4, 0.1, bus, 0.2);
      this.playCelloPad(time, midiToFreq(chord[2]), stepDur * 8.4, 0.085, bus, -0.3);
      this.playCelloPad(time, midiToFreq(chord[3]), stepDur * 8.4, 0.07, bus, 0.3);

      chord.forEach((m, i) => {
        this.playHarpUkulele(
          time + i * 0.032,
          midiToFreq(m + 12),
          stepDur * 4.5,
          0.085,
          bus,
          -0.45 + i * 0.3,
          true,
        );
      });
    }

    if (beatInBar === 0 || beatInBar === 4) {
      this.playSoftBrush(time, 'heartbeat', 0.17, bus, 0);
    }
    if (beatInBar === 2 || beatInBar === 6) {
      this.playSoftBrush(time, 'shaker', 0.075, bus, -0.25);
      this.playSoftBrush(time, 'wood', 0.075, bus, 0.25);
    }

    const marimbaNote = HUB_MARIMBA_RIFF[step];
    if (marimbaNote !== null) {
      this.playMarimba(time, midiToFreq(marimbaNote), stepDur * 2.0, 0.15, bus, -0.35);
    }
    const kalimbaNote = HUB_KALIMBA_PLAY[step];
    if (kalimbaNote !== null) {
      this.playKalimba(time, midiToFreq(kalimbaNote), stepDur * 2.4, 0.11, bus, 0.38);
    }

    const starNote = HUB_CELESTA_STARS[step];
    if (starNote !== null) {
      const pan = -0.5 + (step % 4) * 0.33;
      this.playCelesta(time, midiToFreq(starNote), stepDur * 3.4, 0.1, bus, pan, true);
    }
    if (beatInBar === 0 || beatInBar === 4) {
      this.playAuroraChime(
        time,
        midiToFreq(chord[3] + 12),
        stepDur * 5.0,
        0.075,
        bus,
        beatInBar === 0 ? -0.4 : 0.4,
      );
    }

    const soar = FINALE_OCARINA_SOAR[step];
    if (soar !== null) {
      const [midi, durSteps] = soar;
      this.playOcarina(time, midiToFreq(midi), stepDur * durSteps * 0.96, 0.155, bus, 0);
    }
  }

  // ============================================================================
  // Custom Acoustic-Style Web Audio Instruments
  // ============================================================================

  private createPanner(ctx: AudioContext, pan: number): AudioNode {
    if (typeof ctx.createStereoPanner === 'function') {
      const p = ctx.createStereoPanner();
      p.pan.value = Math.max(-1, Math.min(1, pan));
      return p;
    }
    return ctx.createGain();
  }

  private routeInstrument(
    source: AudioNode,
    bus: AudioNode,
    pan: number,
    reverbAmt: number,
    delayAmt = 0,
  ): void {
    if (!this.ctx) return;
    const panner = this.createPanner(this.ctx, pan);
    source.connect(panner);
    panner.connect(bus);

    if (reverbAmt > 0 && this.reverbSend) {
      const send = this.ctx.createGain();
      send.gain.value = reverbAmt;
      panner.connect(send);
      send.connect(this.reverbSend);
    }
    if (delayAmt > 0 && this.delaySend) {
      const send = this.ctx.createGain();
      send.gain.value = delayAmt;
      panner.connect(send);
      send.connect(this.delaySend);
    }
  }

  private playMarimba(
    time: number,
    freq: number,
    duration: number,
    velocity: number,
    bus: GainNode,
    pan: number,
  ): void {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const out = ctx.createGain();

    const osc1 = ctx.createOscillator();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(freq, time);

    const g1 = ctx.createGain();
    g1.gain.setValueAtTime(0.0001, time);
    g1.gain.linearRampToValueAtTime(velocity, time + 0.006);
    g1.gain.exponentialRampToValueAtTime(0.0001, time + Math.max(0.18, duration));

    const osc2 = ctx.createOscillator();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(freq * 3.98, time);

    const g2 = ctx.createGain();
    g2.gain.setValueAtTime(0.0001, time);
    g2.gain.linearRampToValueAtTime(velocity * 0.24, time + 0.003);
    g2.gain.exponentialRampToValueAtTime(0.0001, time + 0.065);

    osc1.connect(g1);
    osc2.connect(g2);
    g1.connect(out);
    g2.connect(out);
    this.routeInstrument(out, bus, pan, 0.26, 0.04);

    const stopAt = time + Math.max(0.22, duration) + 0.04;
    osc1.start(time);
    osc2.start(time);
    osc1.stop(stopAt);
    osc2.stop(time + 0.09);
  }

  private playKalimba(
    time: number,
    freq: number,
    duration: number,
    velocity: number,
    bus: GainNode,
    pan: number,
  ): void {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const out = ctx.createGain();

    const osc1 = ctx.createOscillator();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(freq, time);

    const g1 = ctx.createGain();
    g1.gain.setValueAtTime(0.0001, time);
    g1.gain.linearRampToValueAtTime(velocity, time + 0.004);
    g1.gain.exponentialRampToValueAtTime(0.0001, time + Math.max(0.24, duration));

    const osc2 = ctx.createOscillator();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(freq * 2.756, time);

    const g2 = ctx.createGain();
    g2.gain.setValueAtTime(0.0001, time);
    g2.gain.linearRampToValueAtTime(velocity * 0.14, time + 0.003);
    g2.gain.exponentialRampToValueAtTime(0.0001, time + 0.13);

    const osc3 = ctx.createOscillator();
    osc3.type = 'triangle';
    osc3.frequency.setValueAtTime(freq * 2, time);
    osc3.frequency.exponentialRampToValueAtTime(freq, time + 0.014);

    const g3 = ctx.createGain();
    g3.gain.setValueAtTime(velocity * 0.12, time);
    g3.gain.exponentialRampToValueAtTime(0.0001, time + 0.025);

    osc1.connect(g1);
    osc2.connect(g2);
    osc3.connect(g3);
    g1.connect(out);
    g2.connect(out);
    g3.connect(out);
    this.routeInstrument(out, bus, pan, 0.34, 0.12);

    const stopAt = time + Math.max(0.28, duration) + 0.04;
    osc1.start(time);
    osc2.start(time);
    osc3.start(time);
    osc1.stop(stopAt);
    osc2.stop(time + 0.16);
    osc3.stop(time + 0.035);
  }

  private playCelesta(
    time: number,
    freq: number,
    duration: number,
    velocity: number,
    bus: GainNode,
    pan: number,
    withEcho = false,
  ): void {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const out = ctx.createGain();
    const tail = Math.max(0.45, duration);

    const osc1 = ctx.createOscillator();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(freq, time);

    const osc2 = ctx.createOscillator();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(freq * 2.002, time);

    const osc3 = ctx.createOscillator();
    osc3.type = 'sine';
    osc3.frequency.setValueAtTime(freq * 3, time);

    const g1 = ctx.createGain();
    g1.gain.setValueAtTime(0.0001, time);
    g1.gain.linearRampToValueAtTime(velocity, time + 0.007);
    g1.gain.exponentialRampToValueAtTime(0.0001, time + tail);

    const g2 = ctx.createGain();
    g2.gain.setValueAtTime(0.0001, time);
    g2.gain.linearRampToValueAtTime(velocity * 0.24, time + 0.006);
    g2.gain.exponentialRampToValueAtTime(0.0001, time + tail * 0.6);

    const g3 = ctx.createGain();
    g3.gain.setValueAtTime(0.0001, time);
    g3.gain.linearRampToValueAtTime(velocity * 0.08, time + 0.004);
    g3.gain.exponentialRampToValueAtTime(0.0001, time + 0.18);

    osc1.connect(g1);
    osc2.connect(g2);
    osc3.connect(g3);
    g1.connect(out);
    g2.connect(out);
    g3.connect(out);
    this.routeInstrument(out, bus, pan, 0.45, withEcho ? 0.22 : 0.06);

    osc1.start(time);
    osc2.start(time);
    osc3.start(time);
    osc1.stop(time + tail + 0.05);
    osc2.stop(time + tail * 0.65 + 0.05);
    osc3.stop(time + 0.22);
  }

  private playOcarina(
    time: number,
    freq: number,
    duration: number,
    velocity: number,
    bus: GainNode,
    pan: number,
  ): void {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const dur = Math.max(0.22, duration);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(Math.min(5000, freq * 2.8), time);
    filter.Q.value = 0.7;

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(velocity, time + 0.055);
    env.gain.setValueAtTime(velocity * 0.92, time + Math.max(0.08, dur - 0.12));
    env.gain.exponentialRampToValueAtTime(0.0001, time + dur + 0.14);

    const osc1 = ctx.createOscillator();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(freq * 0.992, time);
    osc1.frequency.exponentialRampToValueAtTime(freq, time + 0.045);

    const osc2 = ctx.createOscillator();
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(freq * 2, time);
    const g2 = ctx.createGain();
    g2.gain.value = 0.08;

    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = 4.9;
    const lfoDepth = ctx.createGain();
    lfoDepth.gain.setValueAtTime(0, time);
    lfoDepth.gain.linearRampToValueAtTime(freq * 0.0055, time + Math.min(0.26, dur * 0.6));
    lfo.connect(lfoDepth);
    lfoDepth.connect(osc1.frequency);

    osc1.connect(filter);
    osc2.connect(g2);
    g2.connect(filter);

    if (this.noiseBuffer) {
      const breath = ctx.createBufferSource();
      breath.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = Math.min(4000, freq * 1.9);
      bp.Q.value = 2.5;
      const bg = ctx.createGain();
      bg.gain.setValueAtTime(0.0001, time);
      bg.gain.linearRampToValueAtTime(velocity * 0.12, time + 0.035);
      bg.gain.exponentialRampToValueAtTime(0.0001, time + Math.min(0.22, dur * 0.7));
      breath.connect(bp);
      bp.connect(bg);
      bg.connect(filter);
      breath.start(time, humanize(Math.floor(freq), 9) * 0.4, 0.28);
    }

    filter.connect(env);
    this.routeInstrument(env, bus, pan, 0.42, 0.1);

    const stopAt = time + dur + 0.18;
    osc1.start(time);
    osc2.start(time);
    lfo.start(time);
    osc1.stop(stopAt);
    osc2.stop(stopAt);
    lfo.stop(stopAt);
  }

  private playHarpUkulele(
    time: number,
    freq: number,
    duration: number,
    velocity: number,
    bus: GainNode,
    pan: number,
    harpShimmer: boolean,
  ): void {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const dur = Math.max(0.25, duration);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(Math.min(6200, freq * 5.2), time);
    filter.frequency.exponentialRampToValueAtTime(
      Math.max(320, freq * 1.35),
      time + Math.min(0.5, dur),
    );
    filter.Q.value = 0.8;

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(velocity, time + 0.006);
    env.gain.exponentialRampToValueAtTime(0.0001, time + dur);

    const osc1 = ctx.createOscillator();
    osc1.type = 'triangle';
    osc1.frequency.setValueAtTime(freq, time);

    const osc2 = ctx.createOscillator();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(freq * (harpShimmer ? 2 : 1), time);
    const g2 = ctx.createGain();
    g2.gain.value = harpShimmer ? 0.22 : 0.45;

    osc1.connect(filter);
    osc2.connect(g2);
    g2.connect(filter);
    filter.connect(env);
    this.routeInstrument(env, bus, pan, harpShimmer ? 0.44 : 0.28, harpShimmer ? 0.16 : 0.04);

    const stopAt = time + dur + 0.05;
    osc1.start(time);
    osc2.start(time);
    osc1.stop(stopAt);
    osc2.stop(stopAt);
  }

  private playCelloPad(
    time: number,
    freq: number,
    duration: number,
    velocity: number,
    bus: GainNode,
    pan: number,
  ): void {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const dur = Math.max(0.8, duration);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(Math.min(1400, freq * 3.1), time);
    filter.Q.value = 0.6;

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(velocity, time + Math.min(0.45, dur * 0.25));
    env.gain.setValueAtTime(velocity * 0.9, time + dur * 0.72);
    env.gain.exponentialRampToValueAtTime(0.0001, time + dur + 0.55);

    const oscA = ctx.createOscillator();
    oscA.type = 'triangle';
    oscA.frequency.setValueAtTime(freq, time);
    oscA.detune.value = -5;

    const oscB = ctx.createOscillator();
    oscB.type = 'triangle';
    oscB.frequency.setValueAtTime(freq, time);
    oscB.detune.value = 5;

    const oscSub = ctx.createOscillator();
    oscSub.type = 'sine';
    oscSub.frequency.setValueAtTime(freq, time);
    const subGain = ctx.createGain();
    subGain.gain.value = 0.6;

    oscA.connect(filter);
    oscB.connect(filter);
    oscSub.connect(subGain);
    subGain.connect(filter);
    filter.connect(env);
    this.routeInstrument(env, bus, pan, 0.42, 0);

    const stopAt = time + dur + 0.6;
    oscA.start(time);
    oscB.start(time);
    oscSub.start(time);
    oscA.stop(stopAt);
    oscB.stop(stopAt);
    oscSub.stop(stopAt);
  }

  private playAuroraChime(
    time: number,
    freq: number,
    duration: number,
    velocity: number,
    bus: GainNode,
    pan: number,
  ): void {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const dur = Math.max(0.7, duration);

    const carrier = ctx.createOscillator();
    carrier.type = 'sine';
    carrier.frequency.setValueAtTime(freq, time);

    const shimmer = ctx.createOscillator();
    shimmer.type = 'sine';
    shimmer.frequency.setValueAtTime(freq * 1.003, time);

    const mod = ctx.createOscillator();
    mod.type = 'sine';
    mod.frequency.setValueAtTime(freq * 2.0, time);
    const modGain = ctx.createGain();
    modGain.gain.setValueAtTime(freq * 0.22, time);
    modGain.gain.exponentialRampToValueAtTime(0.01, time + 0.35);
    mod.connect(modGain);
    modGain.connect(carrier.frequency);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(velocity, time + 0.025);
    env.gain.exponentialRampToValueAtTime(0.0001, time + dur);

    const shimmerGain = ctx.createGain();
    shimmerGain.gain.value = 0.55;

    carrier.connect(env);
    shimmer.connect(shimmerGain);
    shimmerGain.connect(env);
    this.routeInstrument(env, bus, pan, 0.58, 0.28);

    const stopAt = time + dur + 0.05;
    carrier.start(time);
    shimmer.start(time);
    mod.start(time);
    carrier.stop(stopAt);
    shimmer.stop(stopAt);
    mod.stop(time + 0.4);
  }

  private playSoftBrush(
    time: number,
    kind: 'brush' | 'shaker' | 'wood' | 'heartbeat',
    velocity: number,
    bus: GainNode,
    pan: number,
  ): void {
    if (!this.ctx) return;
    const ctx = this.ctx;

    if (kind === 'heartbeat') {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(112, time);
      osc.frequency.exponentialRampToValueAtTime(52, time + 0.09);

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, time);
      env.gain.linearRampToValueAtTime(velocity, time + 0.008);
      env.gain.exponentialRampToValueAtTime(0.0001, time + 0.14);

      osc.connect(env);
      this.routeInstrument(env, bus, pan, 0.12, 0);
      osc.start(time);
      osc.stop(time + 0.16);
      return;
    }

    if (kind === 'wood') {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(760, time);
      osc.frequency.exponentialRampToValueAtTime(540, time + 0.032);

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, time);
      env.gain.linearRampToValueAtTime(velocity, time + 0.003);
      env.gain.exponentialRampToValueAtTime(0.0001, time + 0.048);

      osc.connect(env);
      this.routeInstrument(env, bus, pan, 0.22, 0);
      osc.start(time);
      osc.stop(time + 0.06);
      return;
    }

    if (!this.noiseBuffer) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = kind === 'shaker' ? 4600 : 2100;
    filter.Q.value = kind === 'shaker' ? 1.8 : 0.9;

    const dur = kind === 'shaker' ? 0.055 : 0.13;
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(velocity, time + 0.01);
    env.gain.exponentialRampToValueAtTime(0.0001, time + dur);

    src.connect(filter);
    filter.connect(env);
    this.routeInstrument(env, bus, pan, 0.18, 0);
    src.start(time, (time * 3.7) % 0.6, dur + 0.03);
  }
}
