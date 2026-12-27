/**
 * CrayonSfx.ts
 * Hybrid Studio Foley + Procedural Web Audio SFX for "Emma's Rainbow Sketchbook".
 *
 * Seamlessly blends ElevenLabs studio organic foley & expressive character voices
 * (when loaded from `/rainbow-sketchbook/assets/audio/audio-manifest.json`) with rich 100% offline
 * procedural Web Audio synthesis so every hop, giggle, crayon swipe, rainbow
 * xylophone arch, color bloom, and 18-legged hug feels warm, tactile, and alive!
 */

import type { ColorGiftId, RainbowColor } from '../types/game';

export type FootstepSurface = 'paper' | 'grass' | 'bounce' | 'water' | 'cloud';

export interface BufferPlayOptions {
  volume?: number;
  playbackRate?: number;
  pan?: number;
  offsetSec?: number;
  durationSec?: number;
  fadeInSec?: number;
  fadeOutSec?: number;
}

export interface CrayonSfxHooks {
  onBigMoment?: (duckFactor: number, holdSec: number) => void;
  getCueBuffer?: (cueId: string) => { buffer: AudioBuffer; volume: number } | null;
}

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/** Tuned pentatonic / Lydian sparkle chords per rainbow color. */
const COLOR_CHORDS: Record<RainbowColor, readonly number[]> = {
  red: [67, 71, 74, 79, 83],     // G major pentatonic flare
  orange: [74, 78, 81, 86, 88],  // D major sunlit sparkle
  yellow: [72, 76, 79, 83, 86],  // C Lydian sunbeam
  green: [76, 80, 83, 88, 92],   // E major leafy bloom
  blue: [75, 79, 82, 87, 89],    // Eb major water ripple
  violet: [69, 73, 76, 80, 83],  // A Lydian aurora shimmer
};

/** Musical xylophone scale for Emma's walkable Rainbow Hub arches (C Lydian!). */
const RAINBOW_XYLOPHONE_MIDI: Record<RainbowColor, number> = {
  red: 72,    // C5
  orange: 74, // D5
  yellow: 76, // E5
  green: 78,  // F#5 (dreamy Lydian magic!)
  blue: 79,   // G5
  violet: 84, // C6
};

const RAINBOW_ORDER: readonly RainbowColor[] = [
  'red',
  'orange',
  'yellow',
  'green',
  'blue',
  'violet',
];

const DEFAULT_RAINBOW_CHORD: readonly number[] = [72, 76, 79, 83, 86]; // Cmaj9

/** Paul Kellet warm pink noise buffer (authentic wax-crayon & cotton paper grain). */
function createPinkNoiseBuffer(ctx: AudioContext, seconds = 1.6): AudioBuffer {
  const length = Math.max(1, Math.floor(ctx.sampleRate * seconds));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const out = buffer.getChannelData(0);

  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  let b3 = 0;
  let b4 = 0;
  let b5 = 0;
  let b6 = 0;

  for (let i = 0; i < length; i++) {
    const white = Math.random() * 2 - 1;
    b0 = 0.99886 * b0 + white * 0.0555179;
    b1 = 0.99332 * b1 + white * 0.0750759;
    b2 = 0.969 * b2 + white * 0.153852;
    b3 = 0.8665 * b3 + white * 0.3104856;
    b4 = 0.55 * b4 + white * 0.5329522;
    b5 = -0.7616 * b5 - white * 0.016898;
    out[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
    b6 = white * 0.115926;
  }

  return buffer;
}

/** Cozy short room reverb tail for lush blooms & fanfares. */
function createSfxReverbBuffer(ctx: AudioContext): AudioBuffer {
  const length = Math.floor(ctx.sampleRate * 1.5);
  const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const data = buffer.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < length; i++) {
      const t = i / length;
      const env = Math.pow(1 - t, 2.5);
      lp += 0.22 * (Math.random() * 2 - 1 - lp);
      data[i] = lp * env * 0.5;
    }
  }
  return buffer;
}

export class CrayonSfx {
  private ctx: AudioContext | null = null;
  private sfxOut: GainNode | null = null;
  private reverbSend: GainNode | null = null;
  private pinkNoise: AudioBuffer | null = null;
  private hooks: CrayonSfxHooks;

  // Cooldown timers, counters & active spoken-voice handle to prevent overlap
  private lastFootstepMs = 0;
  private lastDrawTickMs = 0;
  private lastGiggleVoiceMs = 0;
  private lastNpcVoiceMs = 0;
  private giggleAlternator = 0;
  private sparkleStepCounter = 0;
  private activeVoiceSource: AudioBufferSourceNode | null = null;

  constructor(hooks: CrayonSfxHooks = {}) {
    this.hooks = hooks;
  }

  public attachContext(ctx: AudioContext, destination: AudioNode): void {
    if (this.ctx === ctx) return;
    this.ctx = ctx;

    const sfxOut = ctx.createGain();
    sfxOut.gain.value = 0.9;
    sfxOut.connect(destination);

    const convolver = ctx.createConvolver();
    convolver.buffer = createSfxReverbBuffer(ctx);
    const reverbSend = ctx.createGain();
    reverbSend.gain.value = 0.45;
    reverbSend.connect(convolver);
    convolver.connect(sfxOut);

    this.sfxOut = sfxOut;
    this.reverbSend = reverbSend;
    this.pinkNoise = createPinkNoiseBuffer(ctx, 1.6);
  }

  public setVolume(volume: number): void {
    if (!this.ctx || !this.sfxOut) return;
    const clamped = Math.max(0, Math.min(1.2, volume));
    this.sfxOut.gain.setTargetAtTime(clamped, this.ctx.currentTime, 0.03);
  }

  /** Cleanly stops any active spoken character voice line (e.g. on page flip). */
  public stopCharacterVoice(): void {
    if (!this.activeVoiceSource) return;
    try {
      this.activeVoiceSource.onended = null;
      this.activeVoiceSource.stop();
      this.activeVoiceSource.disconnect();
    } catch {
      // Already stopped
    }
    this.activeVoiceSource = null;
  }

  /**
   * Plays a decoded studio AudioBuffer cue through the SFX bus if loaded.
   * Returns true if the studio cue played, false so callers can fall back seamlessly.
   */
  public playStudioCue(
    cueId: string,
    opts: BufferPlayOptions & { exclusiveVoice?: boolean; duckMusic?: boolean } = {},
  ): boolean {
    if (!this.isReady() || !this.ctx || !this.sfxOut || !this.hooks.getCueBuffer) {
      return false;
    }
    const entry = this.hooks.getCueBuffer(cueId);
    if (!entry) return false;

    if (opts.exclusiveVoice) {
      this.stopCharacterVoice();
    }

    const ctx = this.ctx;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = entry.buffer;
    src.playbackRate.value = Math.max(0.5, Math.min(2.0, opts.playbackRate ?? 1.0));

    const gain = ctx.createGain();
    const targetVol = Math.max(0.01, Math.min(1.2, (opts.volume ?? 1.0) * entry.volume));
    const offset = Math.max(0, Math.min(entry.buffer.duration - 0.05, opts.offsetSec ?? 0));
    const maxPlayable = Math.max(0.04, (entry.buffer.duration - offset) / src.playbackRate.value);
    const playDur = opts.durationSec ? Math.min(opts.durationSec, maxPlayable) : maxPlayable;

    if (opts.fadeInSec || opts.fadeOutSec) {
      const fIn = Math.min(opts.fadeInSec ?? 0.01, playDur * 0.4);
      const fOut = Math.min(opts.fadeOutSec ?? 0.04, playDur * 0.5);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(targetVol, now + fIn);
      gain.gain.setValueAtTime(targetVol, now + Math.max(fIn, playDur - fOut));
      gain.gain.exponentialRampToValueAtTime(0.0001, now + playDur);
    } else {
      gain.gain.setValueAtTime(targetVol, now);
    }

    src.connect(gain);
    this.connectWithPan(gain, opts.pan ?? 0, 0.12);

    if (opts.exclusiveVoice) {
      this.activeVoiceSource = src;
      src.onended = () => {
        if (this.activeVoiceSource === src) {
          this.activeVoiceSource = null;
        }
      };
    }

    if (opts.duckMusic) {
      this.hooks.onBigMoment?.(0.58, Math.min(6.5, playDur));
    }

    try {
      if (opts.durationSec) {
        src.start(now, offset, opts.durationSec * src.playbackRate.value);
      } else {
        src.start(now, offset);
      }
      return true;
    } catch {
      if (this.activeVoiceSource === src) {
        this.activeVoiceSource = null;
      }
      return false;
    }
  }

  private isReady(): boolean {
    return Boolean(this.ctx && this.sfxOut && this.ctx.state === 'running');
  }

  private connectWithPan(node: AudioNode, pan: number, reverbAmt = 0): void {
    if (!this.ctx || !this.sfxOut) return;
    let target: AudioNode = node;
    if (typeof this.ctx.createStereoPanner === 'function' && Math.abs(pan) > 0.01) {
      const panner = this.ctx.createStereoPanner();
      panner.pan.value = Math.max(-1, Math.min(1, pan));
      node.connect(panner);
      target = panner;
    }
    target.connect(this.sfxOut);
    if (reverbAmt > 0 && this.reverbSend) {
      const send = this.ctx.createGain();
      send.gain.value = reverbAmt;
      target.connect(send);
      send.connect(this.reverbSend);
    }
  }

  // ============================================================================
  // 1. playFootstep() — Ultra-soft wax-crayon scratch-patter for 18 tiny legs!
  // ============================================================================
  public playFootstep(surface: FootstepSurface = 'paper'): void {
    if (!this.isReady() || !this.ctx || !this.pinkNoise) return;
    const nowMs = performance.now();
    if (nowMs - this.lastFootstepMs < 46) return;
    this.lastFootstepMs = nowMs;

    const ctx = this.ctx;
    const now = ctx.currentTime;
    const pitchRand = 0.85 + Math.random() * 0.34;
    const pan = (Math.random() - 0.5) * 0.36;

    const noise = ctx.createBufferSource();
    noise.buffer = this.pinkNoise;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    const centerFreq =
      surface === 'cloud'
        ? 950
        : surface === 'grass'
          ? 1550
          : surface === 'water'
            ? 2200
            : 1950;
    bp.frequency.setValueAtTime(centerFreq * pitchRand, now);
    bp.Q.value = surface === 'cloud' ? 0.9 : 2.1;

    const nEnv = ctx.createGain();
    nEnv.gain.setValueAtTime(0.0001, now);
    nEnv.gain.linearRampToValueAtTime(surface === 'cloud' ? 0.055 : 0.075, now + 0.005);
    nEnv.gain.exponentialRampToValueAtTime(0.0001, now + 0.032);

    noise.connect(bp);
    bp.connect(nEnv);
    this.connectWithPan(nEnv, pan, 0.05);
    noise.start(now, Math.random() * 1.1, 0.045);

    const tap = ctx.createOscillator();
    tap.type = 'sine';
    const baseTap = surface === 'water' ? 460 : surface === 'bounce' ? 310 : 245;
    tap.frequency.setValueAtTime(baseTap * pitchRand, now);
    tap.frequency.exponentialRampToValueAtTime(
      (surface === 'water' ? 760 : baseTap * 0.62) * pitchRand,
      now + 0.028,
    );

    const tEnv = ctx.createGain();
    tEnv.gain.setValueAtTime(0.0001, now);
    tEnv.gain.linearRampToValueAtTime(0.055, now + 0.003);
    tEnv.gain.exponentialRampToValueAtTime(0.0001, now + 0.032);

    tap.connect(tEnv);
    this.connectWithPan(tEnv, pan, 0.08);
    tap.start(now);
    tap.stop(now + 0.04);
  }

  // ============================================================================
  // 2. playJump(superBounce?) — Warm rubbery boing + playful upward marimba slide
  // ============================================================================
  public playJump(superBounce = false): void {
    if (!this.isReady() || !this.ctx) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    const studioPlayed = this.playStudioCue('sfx-bounce', {
      volume: superBounce ? 0.92 : 0.62,
      playbackRate: superBounce ? 1.14 : 0.95 + Math.random() * 0.12,
    });

    if (!studioPlayed) {
      const boing = ctx.createOscillator();
      boing.type = 'sine';
      const startHz = superBounce ? 175 : 235;
      const peakHz = superBounce ? 690 : 510;
      const boingDur = superBounce ? 0.34 : 0.2;

      boing.frequency.setValueAtTime(startHz, now);
      boing.frequency.exponentialRampToValueAtTime(peakHz, now + boingDur * 0.65);
      boing.frequency.exponentialRampToValueAtTime(peakHz * 0.88, now + boingDur);

      if (superBounce) {
        const wobble = ctx.createOscillator();
        wobble.type = 'sine';
        wobble.frequency.value = 18;
        const wobbleGain = ctx.createGain();
        wobbleGain.gain.setValueAtTime(42, now);
        wobbleGain.gain.exponentialRampToValueAtTime(2, now + boingDur);
        wobble.connect(wobbleGain);
        wobbleGain.connect(boing.frequency);
        wobble.start(now);
        wobble.stop(now + boingDur + 0.04);
      }

      const bEnv = ctx.createGain();
      bEnv.gain.setValueAtTime(0.0001, now);
      bEnv.gain.linearRampToValueAtTime(superBounce ? 0.28 : 0.2, now + 0.012);
      bEnv.gain.exponentialRampToValueAtTime(0.0001, now + boingDur);

      boing.connect(bEnv);
      this.connectWithPan(bEnv, 0, 0.18);
      boing.start(now);
      boing.stop(now + boingDur + 0.04);
    }

    // Playful upward marimba slide notes (adds melodic joy on both studio & procedural!)
    const notes = superBounce ? [72, 76, 79, 84] : [72, 79];
    const vel = studioPlayed ? 0.095 : 0.14;
    notes.forEach((midi, i) => {
      const t = now + i * (superBounce ? 0.042 : 0.05);
      this.playMarimbaPing(t, midiToFreq(midi), superBounce ? 0.28 : 0.18, vel, (i - 1) * 0.18);
    });
  }

  // ============================================================================
  // 3. playPaintSplash(color) — Wax-swoosh + tuned pentatonic harp sparkle chord!
  // ============================================================================
  public playPaintSplash(color?: RainbowColor): void {
    if (!this.isReady() || !this.ctx || !this.pinkNoise) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    const noise = ctx.createBufferSource();
    noise.buffer = this.pinkNoise;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(620, now);
    filter.frequency.exponentialRampToValueAtTime(2650, now + 0.095);
    filter.frequency.exponentialRampToValueAtTime(1150, now + 0.22);
    filter.Q.value = 1.4;

    const nEnv = ctx.createGain();
    nEnv.gain.setValueAtTime(0.0001, now);
    nEnv.gain.linearRampToValueAtTime(0.18, now + 0.03);
    nEnv.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);

    noise.connect(filter);
    filter.connect(nEnv);
    this.connectWithPan(nEnv, 0, 0.22);
    noise.start(now, Math.random() * 0.8, 0.28);

    // Subtle studio sparkle shimmer if loaded
    this.playStudioCue('sfx-sparkle', { volume: 0.35, playbackRate: 1.05 });

    // Tuned pentatonic harp sparkle chord unique to each rainbow color!
    const chord = color ? COLOR_CHORDS[color] : DEFAULT_RAINBOW_CHORD;
    chord.forEach((midi, idx) => {
      const t = now + 0.015 + idx * 0.036;
      const pan = -0.45 + (idx / Math.max(1, chord.length - 1)) * 0.9;
      this.playHarpSparkle(t, midiToFreq(midi), 0.55 + idx * 0.06, 0.12 - idx * 0.01, pan);
    });
  }

  // ============================================================================
  // 4. playGiggle(pitchShift?) — Adorable Wigglebean giggles (Studio + Procedural!)
  // ============================================================================
  public playGiggle(pitchShift?: number): void {
    if (!this.isReady() || !this.ctx) return;

    const nowMs = performance.now();
    const rate =
      typeof pitchShift === 'number'
        ? Math.max(0.78, Math.min(1.35, pitchShift))
        : 0.96 + Math.random() * 0.09;

    // Play expressive ElevenLabs Wigglebean giggle (~3.3s) if ready & not overlapping
    if (nowMs - this.lastGiggleVoiceMs > 3400) {
      const cueId =
        this.giggleAlternator++ % 2 === 0 ? 'wigglebean-giggle-1' : 'wigglebean-giggle-2';
      if (this.playStudioCue(cueId, { volume: 0.9, playbackRate: rate, exclusiveVoice: true })) {
        this.lastGiggleVoiceMs = nowMs;
        return;
      }
    }

    const now = this.ctx.currentTime;
    const shift =
      typeof pitchShift === 'number'
        ? Math.max(0.68, Math.min(1.55, pitchShift))
        : 0.94 + Math.random() * 0.16;

    const syllables: readonly [number, number, number][] = [
      [540, 740, 0.065],
      [620, 860, 0.062],
      [580, 790, 0.058],
      [690, 990, 0.095],
    ];

    let offset = 0;
    syllables.forEach(([startHz, endHz, dur], i) => {
      const t = now + offset;
      this.playVoiceBubble(
        t,
        startHz * shift,
        endHz * shift,
        dur,
        0.155,
        i % 2 === 0 ? -0.15 : 0.15,
        'triangle',
        1650 * shift,
      );
      offset += dur + 0.022;
    });
  }

  /** Joyful Wigglebean celebration cheer ("Boing-a-loo! Yaaay!"). */
  public playYay(): void {
    if (!this.isReady() || !this.ctx) return;
    if (this.playStudioCue('wigglebean-yay', { volume: 0.92, exclusiveVoice: true })) {
      return;
    }
    this.playGiggle(1.12);
    this.playStickerFound();
  }

  /** Grumble-Smudge's hilarious "AAA-SMUDGE!" opening sneeze! */
  public playSneeze(): void {
    if (!this.isReady() || !this.ctx) return;
    if (this.playStudioCue('smudge-sneeze', { volume: 0.95, exclusiveVoice: true, duckMusic: true })) {
      return;
    }
    // Playful synthesized cartoon sneeze fallback
    const ctx = this.ctx;
    const now = ctx.currentTime;
    this.playVoiceBubble(now, 190, 320, 0.12, 0.16, 0, 'triangle', 700);
    this.playVoiceBubble(now + 0.16, 220, 410, 0.14, 0.18, 0, 'triangle', 900);
    if (this.pinkNoise) {
      const whoosh = ctx.createBufferSource();
      whoosh.buffer = this.pinkNoise;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1900, now + 0.34);
      bp.frequency.exponentialRampToValueAtTime(520, now + 0.65);
      bp.Q.value = 1.1;
      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, now + 0.33);
      env.gain.linearRampToValueAtTime(0.28, now + 0.37);
      env.gain.exponentialRampToValueAtTime(0.0001, now + 0.68);
      whoosh.connect(bp);
      bp.connect(env);
      this.connectWithPan(env, 0, 0.28);
      whoosh.start(now + 0.33, 0, 0.38);
    }
  }

  // ============================================================================
  // 5. playNpcChirp(npcKind, happy?, chimeOnly?) — Distinct musical & studio character voices!
  // ============================================================================
  public playNpcChirp(npcKind: string, happy = false, chimeOnly = false): void {
    if (!this.isReady() || !this.ctx) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const kind = npcKind.toLowerCase();

    // Try ElevenLabs character voice greeting unless caller requested cute 0.25s chime motif only
    if (!chimeOnly) {
      const nowMs = performance.now();
      const studioCue = this.resolveNpcVoiceCue(kind, happy);
      if (studioCue && nowMs - this.lastNpcVoiceMs > 3600) {
        if (this.playStudioCue(studioCue, { volume: 0.92, exclusiveVoice: true, duckMusic: true })) {
          this.lastNpcVoiceMs = nowMs;
          // Soft musical chime kiss underneath for storybook sparkle
          this.playBellSparkle(now, midiToFreq(84), 0.35, 0.06, 0);
          return;
        }
      }
    }

    // Grumble-Smudge
    if (kind.includes('smudge') || kind.includes('grumble')) {
      const isHappy = happy || kind.includes('happy') || kind.includes('hug');
      if (isHappy) {
        this.playVoiceBubble(now, 195, 360, 0.11, 0.22, -0.1, 'triangle', 920);
        this.playVoiceBubble(now + 0.1, 390, 560, 0.09, 0.18, 0.1, 'sine', 1400);
        [65, 69, 72, 77].forEach((m, i) => {
          this.playHarpSparkle(now + 0.14 + i * 0.04, midiToFreq(m), 0.5, 0.1, -0.25 + i * 0.16);
        });
      } else {
        const osc = ctx.createOscillator();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(148, now);
        osc.frequency.exponentialRampToValueAtTime(106, now + 0.12);
        osc.frequency.exponentialRampToValueAtTime(126, now + 0.22);

        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 420;

        const env = ctx.createGain();
        env.gain.setValueAtTime(0.0001, now);
        env.gain.linearRampToValueAtTime(0.24, now + 0.025);
        env.gain.exponentialRampToValueAtTime(0.0001, now + 0.26);

        osc.connect(lp);
        lp.connect(env);
        this.connectWithPan(env, 0, 0.18);
        osc.start(now);
        osc.stop(now + 0.28);

        this.playVoiceBubble(now + 0.21, 290, 410, 0.065, 0.11, 0.08, 'sine', 1100);
      }
      return;
    }

    // 1. Red — Bouncy Berry
    if (kind.includes('red') || kind.includes('berry') || kind.includes('beetle')) {
      [74, 79, 83].forEach((m, i) => {
        const t = now + i * 0.055;
        this.playMarimbaPing(t, midiToFreq(m), 0.18, 0.18, -0.15 + i * 0.15);
        this.playVoiceBubble(t, midiToFreq(m) * 0.9, midiToFreq(m) * 1.15, 0.055, 0.1, 0, 'sine', 1800);
      });
      return;
    }

    // 2. Orange — Sunny Swirl
    if (kind.includes('orange') || kind.includes('sun') || kind.includes('swirl')) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(440, now);
      osc.frequency.exponentialRampToValueAtTime(660, now + 0.14);
      osc.frequency.exponentialRampToValueAtTime(587, now + 0.26);

      const lfo = ctx.createOscillator();
      lfo.frequency.value = 14;
      const lfoG = ctx.createGain();
      lfoG.gain.value = 38;
      lfo.connect(lfoG);
      lfoG.connect(osc.frequency);

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(0.18, now + 0.02);
      env.gain.exponentialRampToValueAtTime(0.0001, now + 0.3);

      osc.connect(env);
      this.connectWithPan(env, 0.12, 0.3);
      osc.start(now);
      lfo.start(now);
      osc.stop(now + 0.32);
      lfo.stop(now + 0.32);
      this.playHarpSparkle(now + 0.1, midiToFreq(81), 0.35, 0.11, -0.2);
      return;
    }

    // 3. Yellow — Doodle-Beam
    if (kind.includes('yellow') || kind.includes('star') || kind.includes('kite') || kind.includes('beam')) {
      [84, 88, 91, 95].forEach((m, i) => {
        const t = now + i * 0.048;
        this.playBellSparkle(t, midiToFreq(m), 0.36, 0.115, -0.3 + i * 0.2);
      });
      return;
    }

    // 4. Green — Leafy Loop
    if (kind.includes('green') || kind.includes('frog') || kind.includes('leaf') || kind.includes('sprout')) {
      this.playVoiceBubble(now, 250, 480, 0.085, 0.18, -0.1, 'triangle', 1050);
      this.playVoiceBubble(now + 0.105, 310, 560, 0.095, 0.17, 0.1, 'triangle', 1200);
      this.playMarimbaPing(now + 0.16, midiToFreq(80), 0.24, 0.12, 0.18);
      return;
    }

    // 5. Blue — Splash-Scribble
    if (kind.includes('blue') || kind.includes('whale') || kind.includes('splash') || kind.includes('cloud')) {
      const whale = ctx.createOscillator();
      whale.type = 'sine';
      whale.frequency.setValueAtTime(245, now);
      whale.frequency.exponentialRampToValueAtTime(365, now + 0.18);
      whale.frequency.exponentialRampToValueAtTime(310, now + 0.36);

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(0.18, now + 0.06);
      env.gain.exponentialRampToValueAtTime(0.0001, now + 0.42);

      whale.connect(env);
      this.connectWithPan(env, -0.1, 0.45);
      whale.start(now);
      whale.stop(now + 0.45);

      this.playVoiceBubble(now + 0.16, 520, 820, 0.075, 0.11, 0.25, 'sine', 1600);
      this.playVoiceBubble(now + 0.25, 660, 980, 0.065, 0.09, -0.22, 'sine', 1900);
      return;
    }

    // 6. Violet — Zip-Zoodle
    if (kind.includes('violet') || kind.includes('cat') || kind.includes('zip') || kind.includes('ribbon')) {
      this.playVoiceBubble(now, 520, 820, 0.1, 0.15, -0.18, 'triangle', 2200);
      this.playVoiceBubble(now + 0.09, 820, 620, 0.11, 0.13, 0.18, 'sine', 1900);
      [81, 85, 88, 92].forEach((m, i) => {
        this.playHarpSparkle(now + 0.06 + i * 0.032, midiToFreq(m), 0.38, 0.095, -0.35 + i * 0.24);
      });
      return;
    }

    this.playVoiceBubble(now, 480, 720, 0.08, 0.15, -0.1, 'triangle', 1600);
    this.playVoiceBubble(now + 0.085, 620, 880, 0.09, 0.14, 0.1, 'sine', 1900);
  }

  /** Joyful rescued celebration voice line for one of the 6 crayon friends! */
  public playNpcRescued(color: RainbowColor): void {
    if (!this.isReady() || !this.ctx) return;
    if (
      this.playStudioCue(`npc-${color}-rescued`, {
        volume: 0.95,
        exclusiveVoice: true,
        duckMusic: true,
      })
    ) {
      this.playRainbowChime(color);
      return;
    }
    this.playNpcChirp(color, true);
    this.playRainbowChime(color);
  }

  private resolveNpcVoiceCue(kind: string, happy: boolean): string | null {
    if (kind.includes('smudge') || kind.includes('grumble')) {
      return happy || kind.includes('happy') || kind.includes('hug')
        ? 'smudge-happy-hug'
        : 'smudge-grumble';
    }
    if (kind.includes('red') || kind.includes('berry') || kind.includes('beetle')) return 'npc-red';
    if (kind.includes('orange') || kind.includes('sun') || kind.includes('swirl')) return 'npc-orange';
    if (kind.includes('yellow') || kind.includes('star') || kind.includes('kite') || kind.includes('beam')) return 'npc-yellow';
    if (kind.includes('green') || kind.includes('frog') || kind.includes('leaf') || kind.includes('sprout')) return 'npc-green';
    if (kind.includes('blue') || kind.includes('whale') || kind.includes('splash') || kind.includes('cloud')) return 'npc-blue';
    if (kind.includes('violet') || kind.includes('cat') || kind.includes('zip') || kind.includes('ribbon')) return 'npc-violet';
    return null;
  }

  // ============================================================================
  // 6. playColorBloom() — Lush Gris-inspired harmonic wash + Studio harp swell!
  // ============================================================================
  public playColorBloom(color?: RainbowColor): void {
    if (!this.isReady() || !this.ctx) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    this.hooks.onBigMoment?.(0.45, 2.2);

    const studioPlayed = this.playStudioCue('sfx-color-bloom', { volume: 0.92 });
    const chord = color ? COLOR_CHORDS[color] : DEFAULT_RAINBOW_CHORD;
    const rootMidi = chord[0] - 12;

    // Warm swelling cello harmonic wash (softly blended if studio harp bloom is active)
    const padFilter = ctx.createBiquadFilter();
    padFilter.type = 'lowpass';
    padFilter.frequency.setValueAtTime(320, now);
    padFilter.frequency.exponentialRampToValueAtTime(studioPlayed ? 1800 : 3200, now + 1.15);
    padFilter.frequency.exponentialRampToValueAtTime(900, now + 2.7);
    padFilter.Q.value = 0.7;

    const padEnv = ctx.createGain();
    padEnv.gain.setValueAtTime(0.0001, now);
    padEnv.gain.linearRampToValueAtTime(studioPlayed ? 0.13 : 0.24, now + 0.65);
    padEnv.gain.setValueAtTime(studioPlayed ? 0.11 : 0.22, now + 1.35);
    padEnv.gain.exponentialRampToValueAtTime(0.0001, now + 2.85);

    padFilter.connect(padEnv);
    this.connectWithPan(padEnv, 0, 0.65);

    const padNotes = [rootMidi, chord[0], chord[1], chord[2], chord[3]];
    padNotes.forEach((midi, idx) => {
      const osc = ctx.createOscillator();
      osc.type = idx === 0 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(midiToFreq(midi), now);
      osc.detune.value = idx % 2 === 0 ? -4 : 4;
      const g = ctx.createGain();
      g.gain.value = idx === 0 ? 0.42 : 0.24;
      osc.connect(g);
      g.connect(padFilter);
      osc.start(now);
      osc.stop(now + 2.95);
    });

    if (!studioPlayed) {
      if (this.pinkNoise) {
        const air = ctx.createBufferSource();
        air.buffer = this.pinkNoise;
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(420, now);
        bp.frequency.exponentialRampToValueAtTime(2400, now + 0.9);
        bp.Q.value = 1.0;

        const aEnv = ctx.createGain();
        aEnv.gain.setValueAtTime(0.0001, now);
        aEnv.gain.linearRampToValueAtTime(0.11, now + 0.72);
        aEnv.gain.exponentialRampToValueAtTime(0.0001, now + 1.4);

        air.connect(bp);
        bp.connect(aEnv);
        this.connectWithPan(aEnv, 0, 0.45);
        air.start(now, 0, 1.45);
      }

      const cascade = [
        chord[0],
        chord[1],
        chord[2],
        chord[3],
        chord[4],
        chord[1] + 12,
        chord[2] + 12,
        chord[3] + 12,
        chord[4] + 12,
      ];
      cascade.forEach((midi, i) => {
        const t = now + 0.16 + i * 0.088;
        const pan = -0.7 + (i / (cascade.length - 1)) * 1.4;
        this.playBellSparkle(t, midiToFreq(midi), 1.35, 0.125 - i * 0.004, pan);
        if (i % 2 === 0) {
          this.playHarpSparkle(t + 0.02, midiToFreq(midi - 12), 1.1, 0.085, -pan * 0.5);
        }
      });
    }
  }

  // ============================================================================
  // 7. playPageTurn() — Crisp, warm physical sketchbook cotton paper turn!
  // ============================================================================
  public playPageTurn(): void {
    if (!this.isReady() || !this.ctx) return;

    if (this.playStudioCue('sfx-page-turn', { volume: 0.9, playbackRate: 0.97 + Math.random() * 0.06 })) {
      return;
    }

    if (!this.pinkNoise) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    const lift = ctx.createBufferSource();
    lift.buffer = this.pinkNoise;
    const hp = ctx.createBiquadFilter();
    hp.type = 'bandpass';
    hp.frequency.setValueAtTime(2800, now);
    hp.Q.value = 1.6;
    const lEnv = ctx.createGain();
    lEnv.gain.setValueAtTime(0.0001, now);
    lEnv.gain.linearRampToValueAtTime(0.12, now + 0.012);
    lEnv.gain.exponentialRampToValueAtTime(0.0001, now + 0.055);
    lift.connect(hp);
    hp.connect(lEnv);
    this.connectWithPan(lEnv, -0.45, 0.08);
    lift.start(now, 0.1, 0.07);

    const sweep = ctx.createBufferSource();
    sweep.buffer = this.pinkNoise;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(920, now + 0.03);
    bp.frequency.exponentialRampToValueAtTime(2550, now + 0.14);
    bp.frequency.exponentialRampToValueAtTime(780, now + 0.28);
    bp.Q.value = 1.1;

    const sEnv = ctx.createGain();
    sEnv.gain.setValueAtTime(0.0001, now + 0.02);
    sEnv.gain.linearRampToValueAtTime(0.24, now + 0.12);
    sEnv.gain.exponentialRampToValueAtTime(0.0001, now + 0.3);

    sweep.connect(bp);
    bp.connect(sEnv);

    if (typeof ctx.createStereoPanner === 'function') {
      const panner = ctx.createStereoPanner();
      panner.pan.setValueAtTime(-0.55, now + 0.02);
      panner.pan.linearRampToValueAtTime(0.55, now + 0.29);
      sEnv.connect(panner);
      panner.connect(this.sfxOut!);
    } else {
      sEnv.connect(this.sfxOut!);
    }
    sweep.start(now + 0.02, 0.35, 0.32);

    const settle = ctx.createOscillator();
    settle.type = 'sine';
    settle.frequency.setValueAtTime(145, now + 0.25);
    settle.frequency.exponentialRampToValueAtTime(72, now + 0.32);
    const pEnv = ctx.createGain();
    pEnv.gain.setValueAtTime(0.0001, now + 0.25);
    pEnv.gain.linearRampToValueAtTime(0.11, now + 0.26);
    pEnv.gain.exponentialRampToValueAtTime(0.0001, now + 0.33);
    settle.connect(pEnv);
    this.connectWithPan(pEnv, 0.35, 0.1);
    settle.start(now + 0.25);
    settle.stop(now + 0.35);
  }

  // ============================================================================
  // 8. playStickerFound() — Celebratory tiny glockenspiel fanfare!
  // ============================================================================
  public playStickerFound(): void {
    if (!this.isReady() || !this.ctx) return;
    const now = this.ctx.currentTime;

    this.playStudioCue('sfx-sparkle', { volume: 0.55, playbackRate: 1.08 });

    const melody: readonly [number, number, number][] = [
      [84, 0.0, 0.35],
      [88, 0.08, 0.35],
      [91, 0.16, 0.38],
      [93, 0.24, 0.42],
      [96, 0.34, 1.05],
    ];

    melody.forEach(([midi, offset, dur], i) => {
      const pan = -0.35 + i * 0.175;
      this.playBellSparkle(now + offset, midiToFreq(midi), dur, 0.15, pan);
    });

    this.playMarimbaPing(now, midiToFreq(72), 0.32, 0.14, -0.2);
    this.playMarimbaPing(now + 0.16, midiToFreq(79), 0.35, 0.14, 0.2);
    this.playMarimbaPing(now + 0.34, midiToFreq(84), 0.65, 0.15, 0);
  }

  // ============================================================================
  // 9. playGift(giftId) — Signature playful sound for each of the 6 Color Gifts!
  // ============================================================================
  public playGift(giftId: ColorGiftId): void {
    if (!this.isReady() || !this.ctx) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    switch (giftId) {
      case 'bounce': {
        this.playJump(true);
        if (this.pinkNoise) {
          for (let i = 0; i < 3; i++) {
            const t = now + 0.03 + i * 0.045;
            const src = ctx.createBufferSource();
            src.buffer = this.pinkNoise;
            const bp = ctx.createBiquadFilter();
            bp.type = 'bandpass';
            bp.frequency.value = 2400 + i * 650;
            bp.Q.value = 3;
            const g = ctx.createGain();
            g.gain.setValueAtTime(0.0001, t);
            g.gain.linearRampToValueAtTime(0.11, t + 0.004);
            g.gain.exponentialRampToValueAtTime(0.0001, t + 0.032);
            src.connect(bp);
            bp.connect(g);
            this.connectWithPan(g, (i - 1) * 0.3, 0.15);
            src.start(t, i * 0.2, 0.04);
          }
        }
        break;
      }

      case 'glide': {
        if (this.pinkNoise) {
          const breeze = ctx.createBufferSource();
          breeze.buffer = this.pinkNoise;
          const bp = ctx.createBiquadFilter();
          bp.type = 'bandpass';
          bp.frequency.setValueAtTime(520, now);
          bp.frequency.exponentialRampToValueAtTime(1650, now + 0.24);
          bp.frequency.exponentialRampToValueAtTime(760, now + 0.56);
          bp.Q.value = 2.2;

          const lfo = ctx.createOscillator();
          lfo.frequency.value = 9.5;
          const lfoG = ctx.createGain();
          lfoG.gain.value = 260;
          lfo.connect(lfoG);
          lfoG.connect(bp.frequency);

          const env = ctx.createGain();
          env.gain.setValueAtTime(0.0001, now);
          env.gain.linearRampToValueAtTime(0.19, now + 0.12);
          env.gain.exponentialRampToValueAtTime(0.0001, now + 0.58);

          breeze.connect(bp);
          bp.connect(env);
          this.connectWithPan(env, 0, 0.3);
          breeze.start(now, 0.2, 0.62);
          lfo.start(now);
          lfo.stop(now + 0.62);
        }
        [74, 78, 81, 86].forEach((m, i) => {
          this.playHarpSparkle(now + 0.05 + i * 0.055, midiToFreq(m), 0.45, 0.1, -0.4 + i * 0.26);
        });
        break;
      }

      case 'glow': {
        this.playStudioCue('sfx-sparkle', { volume: 0.72, playbackRate: 0.96 });
        const glowOsc = ctx.createOscillator();
        glowOsc.type = 'sine';
        glowOsc.frequency.setValueAtTime(523.25, now);
        glowOsc.frequency.exponentialRampToValueAtTime(1046.5, now + 0.35);
        const gEnv = ctx.createGain();
        gEnv.gain.setValueAtTime(0.0001, now);
        gEnv.gain.linearRampToValueAtTime(0.12, now + 0.08);
        gEnv.gain.exponentialRampToValueAtTime(0.0001, now + 0.55);
        glowOsc.connect(gEnv);
        this.connectWithPan(gEnv, 0, 0.5);
        glowOsc.start(now);
        glowOsc.stop(now + 0.58);

        [84, 88, 91, 95, 98].forEach((m, i) => {
          this.playBellSparkle(now + i * 0.048, midiToFreq(m), 0.65, 0.1, -0.5 + i * 0.25);
        });
        break;
      }

      case 'sprout': {
        this.playVoiceBubble(now, 190, 560, 0.075, 0.22, 0, 'sine', 1600);
        [64, 68, 71, 76, 80, 83].forEach((m, i) => {
          const t = now + 0.06 + i * 0.042;
          this.playMarimbaPing(t, midiToFreq(m), 0.25, 0.13, -0.3 + i * 0.12);
        });

        if (this.pinkNoise) {
          const leaf = ctx.createBufferSource();
          leaf.buffer = this.pinkNoise;
          const bp = ctx.createBiquadFilter();
          bp.type = 'bandpass';
          bp.frequency.setValueAtTime(1400, now + 0.08);
          bp.frequency.exponentialRampToValueAtTime(3100, now + 0.32);
          bp.Q.value = 1.4;
          const env = ctx.createGain();
          env.gain.setValueAtTime(0.0001, now + 0.08);
          env.gain.linearRampToValueAtTime(0.11, now + 0.16);
          env.gain.exponentialRampToValueAtTime(0.0001, now + 0.36);
          leaf.connect(bp);
          bp.connect(env);
          this.connectWithPan(env, 0.1, 0.25);
          leaf.start(now + 0.08, 0.4, 0.32);
        }
        break;
      }

      case 'bubble': {
        const studioPlayed = this.playStudioCue('sfx-bubble', {
          volume: 0.9,
          playbackRate: 0.96 + Math.random() * 0.1,
        });
        if (!studioPlayed) {
          const bloops: readonly [number, number, number][] = [
            [280, 590, 0.0],
            [380, 760, 0.075],
            [510, 990, 0.15],
          ];
          bloops.forEach(([s, e, off], i) => {
            this.playVoiceBubble(now + off, s, e, 0.095, 0.18, (i - 1) * 0.25, 'sine', 2400);
          });
        }
        [75, 79, 82, 87].forEach((m, i) => {
          this.playBellSparkle(now + 0.12 + i * 0.045, midiToFreq(m), 0.55, 0.075, -0.3 + i * 0.2);
        });
        break;
      }

      case 'zigzag': {
        const studioPlayed = this.playStudioCue('sfx-ribbon-zip', {
          volume: 0.9,
          playbackRate: 0.98 + Math.random() * 0.08,
        });
        const zipNotes = [69, 76, 73, 80, 76, 83, 80, 88, 92];
        zipNotes.forEach((m, i) => {
          const t = now + i * 0.028;
          const pan = i % 2 === 0 ? -0.55 : 0.55;
          this.playHarpSparkle(t, midiToFreq(m), 0.38, studioPlayed ? 0.065 : 0.115, pan);
        });

        if (!studioPlayed) {
          const zip = ctx.createOscillator();
          zip.type = 'triangle';
          zip.frequency.setValueAtTime(340, now);
          zip.frequency.exponentialRampToValueAtTime(1320, now + 0.16);
          zip.frequency.exponentialRampToValueAtTime(880, now + 0.28);

          const hp = ctx.createBiquadFilter();
          hp.type = 'bandpass';
          hp.frequency.setValueAtTime(1200, now);
          hp.frequency.exponentialRampToValueAtTime(3400, now + 0.24);
          hp.Q.value = 1.8;

          const zEnv = ctx.createGain();
          zEnv.gain.setValueAtTime(0.0001, now);
          zEnv.gain.linearRampToValueAtTime(0.16, now + 0.025);
          zEnv.gain.exponentialRampToValueAtTime(0.0001, now + 0.3);

          zip.connect(hp);
          hp.connect(zEnv);
          this.connectWithPan(zEnv, 0, 0.38);
          zip.start(now);
          zip.stop(now + 0.33);
        }
        break;
      }
    }
  }

  // ============================================================================
  // 10. playHug() — Heartwarming tender chord embrace for the Finale Hug!
  // ============================================================================
  public playHug(): void {
    if (!this.isReady() || !this.ctx) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    this.hooks.onBigMoment?.(0.38, 2.7);

    const studioPlayed = this.playStudioCue('sfx-hug-chime', { volume: 0.94 });

    // Affectionate warm double-heartbeat thump ("ba-bump")
    [0, 0.19].forEach((offset, i) => {
      const hb = ctx.createOscillator();
      hb.type = 'sine';
      hb.frequency.setValueAtTime(i === 0 ? 115 : 132, now + offset);
      hb.frequency.exponentialRampToValueAtTime(58, now + offset + 0.13);
      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, now + offset);
      env.gain.linearRampToValueAtTime(i === 0 ? 0.2 : 0.15, now + offset + 0.015);
      env.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.18);
      hb.connect(env);
      this.connectWithPan(env, 0, 0.2);
      hb.start(now + offset);
      hb.stop(now + offset + 0.2);
    });

    if (!studioPlayed) {
      this.playVoiceBubble(now + 0.12, 490, 720, 0.075, 0.11, -0.2, 'sine', 1600);
      this.playVoiceBubble(now + 0.21, 580, 860, 0.085, 0.11, 0.2, 'sine', 1800);
    }

    // Radiant Cmaj9 warm orchestral chord embrace
    const embraceNotes = [48, 55, 60, 64, 67, 71, 74];
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(420, now + 0.15);
    filter.frequency.exponentialRampToValueAtTime(studioPlayed ? 1600 : 2800, now + 1.35);
    filter.frequency.exponentialRampToValueAtTime(1000, now + 3.4);

    const padEnv = ctx.createGain();
    padEnv.gain.setValueAtTime(0.0001, now + 0.12);
    padEnv.gain.linearRampToValueAtTime(studioPlayed ? 0.13 : 0.25, now + 0.95);
    padEnv.gain.setValueAtTime(studioPlayed ? 0.12 : 0.23, now + 1.85);
    padEnv.gain.exponentialRampToValueAtTime(0.0001, now + 3.55);

    filter.connect(padEnv);
    this.connectWithPan(padEnv, 0, 0.68);

    embraceNotes.forEach((midi, idx) => {
      const osc = ctx.createOscillator();
      osc.type = idx < 2 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(midiToFreq(midi), now + 0.12);
      osc.detune.value = idx % 2 === 0 ? -4.5 : 4.5;
      const g = ctx.createGain();
      g.gain.value = idx < 2 ? 0.34 : 0.17;
      osc.connect(g);
      g.connect(filter);
      osc.start(now + 0.12);
      osc.stop(now + 3.65);
    });

    if (!studioPlayed) {
      const stars = [72, 74, 76, 79, 83, 84, 86, 88];
      stars.forEach((midi, i) => {
        const t = now + 0.38 + i * 0.095;
        const pan = -0.6 + (i / (stars.length - 1)) * 1.2;
        this.playHarpSparkle(t, midiToFreq(midi), 1.4, 0.1, pan);
        if (i >= 3) {
          this.playBellSparkle(t + 0.05, midiToFreq(midi + 12), 1.5, 0.085, -pan * 0.6);
        }
      });
    }
  }

  // ============================================================================
  // Bonus Joyful Polish Helpers (Sparkles, Rainbow Xylophone Arches, UI, Studio)
  // ============================================================================

  /** Delicate rising pentatonic sparkle chime (climbs scale on combos!). */
  public playSparkleCollect(comboIndex?: number): void {
    if (!this.isReady() || !this.ctx) return;
    const now = this.ctx.currentTime;
    const scale = [72, 74, 76, 79, 81, 84, 86, 88];
    const idx =
      typeof comboIndex === 'number'
        ? Math.abs(comboIndex) % scale.length
        : this.sparkleStepCounter++ % scale.length;
    const midi = scale[idx];
    const rate = Math.pow(2, (midi - 76) / 12);

    const studioPlayed = this.playStudioCue('sfx-sparkle', {
      volume: 0.78,
      playbackRate: Math.max(0.8, Math.min(1.45, rate)),
      pan: idx % 2 === 0 ? -0.18 : 0.18,
    });
    this.playBellSparkle(now, midiToFreq(midi), 0.55, studioPlayed ? 0.08 : 0.15, idx % 2 === 0 ? -0.2 : 0.2);
    if (!studioPlayed) {
      this.playHarpSparkle(now + 0.035, midiToFreq(midi + 7), 0.45, 0.09, 0);
    }
  }

  /**
   * Plays a resonant xylophone/celesta note when Wigglebean hops across
   * Emma's restored Rainbow Hub arches or triggers a musical chime doodle!
   */
  public playRainbowChime(bandOrStep: RainbowColor | number): void {
    if (!this.isReady() || !this.ctx) return;
    const now = this.ctx.currentTime;
    let midi: number;
    let pan = 0;

    if (typeof bandOrStep === 'number') {
      const idx = ((Math.floor(bandOrStep) % 6) + 6) % 6;
      const color = RAINBOW_ORDER[idx];
      midi = RAINBOW_XYLOPHONE_MIDI[color];
      pan = -0.45 + (idx / 5) * 0.9;
    } else {
      midi = RAINBOW_XYLOPHONE_MIDI[bandOrStep] ?? 76;
      const idx = RAINBOW_ORDER.indexOf(bandOrStep);
      pan = idx >= 0 ? -0.45 + (idx / 5) * 0.9 : 0;
    }

    this.playMarimbaPing(now, midiToFreq(midi), 0.48, 0.17, pan);
    this.playBellSparkle(now + 0.008, midiToFreq(midi + 12), 0.65, 0.085, pan);
  }

  /** Cozy wooden crayon-tap UI button sound. */
  public playUiClick(style: 'soft' | 'confirm' | 'back' = 'soft'): void {
    if (!this.isReady() || !this.ctx) return;
    const now = this.ctx.currentTime;
    if (style === 'confirm') {
      this.playMarimbaPing(now, midiToFreq(76), 0.18, 0.15, -0.1);
      this.playMarimbaPing(now + 0.055, midiToFreq(84), 0.24, 0.16, 0.1);
    } else if (style === 'back') {
      this.playMarimbaPing(now, midiToFreq(79), 0.16, 0.13, 0.1);
      this.playMarimbaPing(now + 0.05, midiToFreq(72), 0.2, 0.12, -0.1);
    } else {
      this.playMarimbaPing(now, midiToFreq(81), 0.13, 0.12, 0);
    }
  }

  /** Tactile wax-on-cotton-paper scratch stroke for Emma's Free-Paint Crayon Studio. */
  public playCrayonDraw(intensity = 0.5): void {
    if (!this.isReady() || !this.ctx) return;
    const nowMs = performance.now();
    if (nowMs - this.lastDrawTickMs < 75) return;
    this.lastDrawTickMs = nowMs;

    const clamped = Math.max(0.15, Math.min(1, intensity));
    if (
      this.playStudioCue('sfx-crayon-draw', {
        volume: 0.35 + clamped * 0.4,
        playbackRate: 0.92 + clamped * 0.2 + Math.random() * 0.08,
        pan: (Math.random() - 0.5) * 0.3,
        offsetSec: Math.random() * 1.1,
        durationSec: 0.14,
        fadeInSec: 0.02,
        fadeOutSec: 0.05,
      })
    ) {
      return;
    }

    if (!this.pinkNoise) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    const src = ctx.createBufferSource();
    src.buffer = this.pinkNoise;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1250 + clamped * 1150 + Math.random() * 350;
    bp.Q.value = 1.6;

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.045 + clamped * 0.045, now + 0.01);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.055);

    src.connect(bp);
    bp.connect(env);
    this.connectWithPan(env, (Math.random() - 0.5) * 0.3, 0.05);
    src.start(now, Math.random() * 1.1, 0.065);
  }

  // ============================================================================
  // Shared Internal Synthesis Primitives
  // ============================================================================

  private playMarimbaPing(
    time: number,
    freq: number,
    dur: number,
    vel: number,
    pan: number,
  ): void {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const osc1 = ctx.createOscillator();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(freq, time);

    const osc2 = ctx.createOscillator();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(freq * 3.98, time);

    const g1 = ctx.createGain();
    g1.gain.setValueAtTime(0.0001, time);
    g1.gain.linearRampToValueAtTime(vel, time + 0.005);
    g1.gain.exponentialRampToValueAtTime(0.0001, time + dur);

    const g2 = ctx.createGain();
    g2.gain.setValueAtTime(0.0001, time);
    g2.gain.linearRampToValueAtTime(vel * 0.22, time + 0.003);
    g2.gain.exponentialRampToValueAtTime(0.0001, time + 0.05);

    osc1.connect(g1);
    osc2.connect(g2);
    this.connectWithPan(g1, pan, 0.22);
    this.connectWithPan(g2, pan, 0.15);

    osc1.start(time);
    osc2.start(time);
    osc1.stop(time + dur + 0.03);
    osc2.stop(time + 0.07);
  }

  private playHarpSparkle(
    time: number,
    freq: number,
    dur: number,
    vel: number,
    pan: number,
  ): void {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, time);

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(Math.min(7000, freq * 5), time);
    lp.frequency.exponentialRampToValueAtTime(Math.max(400, freq * 1.4), time + dur * 0.7);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(vel, time + 0.006);
    env.gain.exponentialRampToValueAtTime(0.0001, time + dur);

    osc.connect(lp);
    lp.connect(env);
    this.connectWithPan(env, pan, 0.42);
    osc.start(time);
    osc.stop(time + dur + 0.04);
  }

  private playBellSparkle(
    time: number,
    freq: number,
    dur: number,
    vel: number,
    pan: number,
  ): void {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const out = ctx.createGain();

    const osc1 = ctx.createOscillator();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(freq, time);

    const osc2 = ctx.createOscillator();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(freq * 2.003, time);

    const g1 = ctx.createGain();
    g1.gain.setValueAtTime(0.0001, time);
    g1.gain.linearRampToValueAtTime(vel, time + 0.005);
    g1.gain.exponentialRampToValueAtTime(0.0001, time + dur);

    const g2 = ctx.createGain();
    g2.gain.setValueAtTime(0.0001, time);
    g2.gain.linearRampToValueAtTime(vel * 0.28, time + 0.004);
    g2.gain.exponentialRampToValueAtTime(0.0001, time + dur * 0.45);

    osc1.connect(g1);
    osc2.connect(g2);
    g1.connect(out);
    g2.connect(out);
    this.connectWithPan(out, pan, 0.52);

    osc1.start(time);
    osc2.start(time);
    osc1.stop(time + dur + 0.04);
    osc2.stop(time + dur * 0.5 + 0.04);
  }

  private playVoiceBubble(
    time: number,
    startHz: number,
    endHz: number,
    dur: number,
    vel: number,
    pan: number,
    wave: OscillatorType,
    formantHz: number,
  ): void {
    if (!this.ctx) return;
    const ctx = this.ctx;

    const osc = ctx.createOscillator();
    osc.type = wave;
    osc.frequency.setValueAtTime(startHz, time);
    osc.frequency.exponentialRampToValueAtTime(endHz, time + dur * 0.85);

    const formant = ctx.createBiquadFilter();
    formant.type = 'bandpass';
    formant.frequency.setValueAtTime(formantHz, time);
    formant.Q.value = 1.6;

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(vel, time + 0.012);
    env.gain.exponentialRampToValueAtTime(0.0001, time + dur);

    osc.connect(formant);
    formant.connect(env);
    this.connectWithPan(env, pan, 0.25);

    osc.start(time);
    osc.stop(time + dur + 0.03);
  }
}
