/**
 * GameLoop — Master integration for "Emma's Rainbow Sketchbook".
 *
 * Wires together: InputManager → WigglebeanController (60Hz fixed step) →
 * DoodleToyWorld → CrayonRenderer (DPR-scaled 60fps) → AudioEngine → UiManager,
 * plus SaveManager persistence, page-turn transitions, shard color-blooms,
 * the 18-Legged Tickle-Hug Finale, Studio/Gallery switching and a QA hook.
 */

import {
  COLOR_FOR_GIFT,
  CrayonPalette,
  GIFT_FOR_COLOR,
  RAINBOW_COLORS,
  isRainbowColor,
  type ActiveSpeechBubble,
  type BiomeDefinition,
  type ColorGiftId,
  type CreatureState,
  type GameMode,
  type GameSnapshot,
  type InputState,
  type NpcEntity,
  type NpcMood,
  type PageId,
  type RainbowColor,
  type SaveProgress,
  type TerrainSegment,
  type Vec2,
} from '../types/game';
import { CrayonRenderer, type RenderSceneInput } from './CrayonRenderer';
import { InputManager } from './InputManager';
import { saveManager } from './SaveManager';
import { assetLoader, ART_ASSET_PATHS } from './AssetLoader';
import {
  WigglebeanController,
  type WigglebeanControllerEvents,
} from '../creature/WigglebeanController';
import {
  WIGGLEBEAN_COLLISION_RADIUS,
  createWigglebeanState,
  resetWigglebeanRigPose,
} from '../creature/WigglebeanRig';
import { createWigglebeanRendererHook } from '../creature/WigglebeanRenderer';
import { createNpcRendererHook } from '../creature/NpcRenderer';
import {
  HUB_GRUMBLE_SMUDGE_POS,
  HUB_RAINBOW_CENTER,
  countSparkles,
  createDoodleToyWorld,
  getBiomeDefinition,
  getToyTerrain,
  sproutVine,
  triggerTickleGlow,
  updateDoodleToys,
  type DoodleToyWorld,
  type ToyEvent,
} from '../world/index';
import {
  BIOME_STORIES,
  GRUMBLE_SMUDGE_PROFILE,
  HUB_POST_FINALE_LINE,
  STUDIO_AND_GALLERY_COPY,
  getHubReaction,
  getStickerById,
} from '../data/storyData';
import { AudioEngine } from '../audio/AudioEngine';
import { UiManager, type StorySequenceKind, type UiVirtualAction } from '../ui/UiManager';

// ============================================================================
// Constants & small helpers
// ============================================================================

const FIXED_DT = 1 / 60;
const MAX_FRAME_DT = 0.1;
const MAX_SUBSTEPS = 5;
const UI_SYNC_INTERVAL = 0.1;
const NPC_TALK_RADIUS = 175;
const NPC_TALK_COOLDOWN = 14;
const FINALE_TRIGGER_RADIUS = 160;
const SHARD_CARD_DELAY = 2.8;
const WHISPER_COOLDOWN = 11;

interface ScheduledTask {
  at: number;
  pageId?: PageId;
  fn: () => void;
}

interface LooseLine {
  text: string;
  icon: string;
  clipKey: string;
}

export interface EmmaQaApi {
  getState: () => Record<string, unknown>;
  goToPage: (pageId: PageId) => void;
  openMode: (mode: GameMode) => void;
  restoreColor: (color: RainbowColor) => void;
  restoreAll: () => void;
  triggerFinale: () => void;
  movePlayer: (x: number, y: number) => void;
  advanceStory: () => boolean;
  triggerBloom: () => void;
  resetProgress: () => void;
  getBiome: () => BiomeDefinition | null;
}

declare global {
  interface Window {
    __EMMA_GAME__?: EmmaQaApi;
  }
}

function dist(a: Vec2, b: Vec2): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function cloneNpc(n: NpcEntity): NpcEntity {
  return { ...n, position: { x: n.position.x, y: n.position.y } };
}

function hexForColor(color: RainbowColor | 'rainbow' | string): string {
  if (typeof color === 'string' && isRainbowColor(color)) return CrayonPalette.rainbow[color];
  return CrayonPalette.creaturePink;
}

function smudgeMoodFor(progress: SaveProgress): NpcMood {
  if (progress.finaleCompleted) return 'hugged';
  const n = progress.restoredColors.length;
  if (n >= 6) return 'happy';
  if (n >= 4) return 'curious';
  if (n >= 2) return 'shy';
  return 'grumpy';
}

function prefersReducedMotion(): boolean {
  return Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
}

// ============================================================================
// GameLoop
// ============================================================================

export class GameLoop {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly renderer: CrayonRenderer;
  private readonly input: InputManager;
  private readonly controller: WigglebeanController;
  private readonly audio: AudioEngine;
  private readonly ui: UiManager;

  private progress: SaveProgress;
  private mode: GameMode = 'title';
  private overlayReturnMode: GameMode = 'title';
  private journeyStarted = false;

  // Active page state
  private pageId: PageId = 'hub';
  private pageDef: BiomeDefinition;
  private liveBiome: BiomeDefinition;
  private toyWorld: DoodleToyWorld;
  private readonly creature: CreatureState;
  private pendingToyEvents: ToyEvent[] = [];
  private preferredColor: RainbowColor | null = null;
  private hubXylophoneCooldown = 0;

  // Portals, NPCs & speech
  private nearPortal: { doodleId: string; targetPage: PageId; label: string } | null = null;
  private speech: ActiveSpeechBubble | null = null;
  private readonly npcTalkCooldown = new Map<string, number>();
  private readonly npcLineIndex = new Map<string, number>();
  private readonly seenBiomeIntros = new Set<RainbowColor>();
  private seenStudioWelcome = false;
  private whisperCooldown = 0;
  private whisperIndex = 0;

  // Flow flags
  private storyOverlayOpen = false;
  private pendingShardReturn = false;
  private finaleRunning = false;
  private hugReplayCooldown = 0;

  // Timing
  private running = false;
  private rafId = 0;
  private lastTime = 0;
  private accumulator = 0;
  private elapsed = 0;
  private realTime = 0;
  private uiSyncTimer = 0;
  private footstepSfxTimer = 0;
  private fpsEma = 60;
  private readonly tasks: ScheduledTask[] = [];
  private reducedMotion = prefersReducedMotion();

  // Viewport
  private cssW = 1;
  private cssH = 1;
  private dpr = 1;

  private readonly controllerEvents: WigglebeanControllerEvents;

  constructor(canvas: HTMLCanvasElement, uiRoot: HTMLElement) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('Could not acquire 2D rendering context');
    this.ctx = ctx;

    this.progress = saveManager.loadProgress();

    // --- Audio --------------------------------------------------------------
    this.audio = new AudioEngine();
    this.audio.setMuted(this.progress.musicMuted);
    this.audio.setNarrationEnabled(this.progress.narrationEnabled);

    // --- Renderer + entity hooks -------------------------------------------
    this.renderer = new CrayonRenderer();
    this.renderer.setEntityRenderers({
      drawWigglebean: createWigglebeanRendererHook({}),
      drawNpc: createNpcRendererHook((npc) => ({
        reducedMotion: this.reducedMotion,
        restoredColorCount: this.progress.restoredColors.length,
        highlightPrompt: dist(npc.position, this.creature.pos) < NPC_TALK_RADIUS,
      })),
    });

    // --- Initial page -------------------------------------------------------
    this.pageDef = getBiomeDefinition('hub');
    this.toyWorld = createDoodleToyWorld(this.pageDef, this.progress);
    this.liveBiome = this.buildLiveBiome(this.pageDef, this.toyWorld);
    this.creature = createWigglebeanState({ ...this.pageDef.spawnPoint });
    this.controller = new WigglebeanController({ ...this.pageDef.spawnPoint });
    this.controller.resetForPage(this.pageDef.spawnPoint);

    this.controllerEvents = this.createControllerEvents();

    // --- Input ----------------------------------------------------------------
    this.input = new InputManager(canvas, {
      onMenuToggle: () => this.handleMenuToggle(),
      onSelectColorSlot: (index) => this.selectColorSlot(index),
      onFirstUserGesture: () => {
        void this.audio.unlock();
      },
    });
    this.input.setEnabled(false);

    // --- UI -------------------------------------------------------------------
    this.ui = new UiManager(uiRoot, {
      onStartPlay: () => this.startPlay(),
      onOpenStudio: () => this.openOverlay('studio'),
      onOpenGallery: () => this.openOverlay('gallery'),
      onReturnToHub: () => this.returnToHub(),
      onAdvanceStory: () => this.handleStoryAdvanceFallback(),
      onToggleMute: () => this.toggleMute(),
      onToggleNarration: () => this.toggleNarration(),
      onSelectGift: (gift) => this.selectGift(gift),
      onTriggerVirtualAction: (action, active) => this.handleVirtualAction(action, active),
      onRestartJourney: () => this.restartJourney(),
      onCloseOverlay: () => this.closeOverlay(),
      onEnterPortal: (pageId) => this.goToPage(pageId),
      onReturnToTitle: () => this.setMode('title'),
      onOpenStoryReplay: (kind) => this.replayStory(kind),
      onSpeakLine: (text, clipKey) => this.audio.speak(text, clipKey),
      onStopSpeaking: () => this.audio.stopSpeaking(),
      onSaveStudioArtwork: (artwork) => {
        const result = saveManager.saveArtwork(artwork);
        this.progress = { ...this.progress, studioArtCount: result.artworks.length };
        saveManager.saveProgress(this.progress);
        this.audio.sfx.playYay();
      },
      onLoadStudioArtworks: () => saveManager.loadArtworks(),
      onDeleteStudioArtwork: (id) => {
        const remaining = saveManager.deleteArtwork(id);
        this.progress = { ...this.progress, studioArtCount: remaining.length };
        saveManager.saveProgress(this.progress);
      },
      onPlayUiSfx: (kind) => this.playUiSfx(kind),
    });

    // --- Viewport, lifecycle & preloading ---------------------------------
    this.handleResize();
    window.addEventListener('resize', this.handleResize, { passive: true });
    document.addEventListener('visibilitychange', this.handleVisibility);
    window.addEventListener('pagehide', () => saveManager.flush());
    window.matchMedia?.('(prefers-reduced-motion: reduce)').addEventListener?.('change', (e) => {
      this.reducedMotion = e.matches;
    });

    void assetLoader.preloadCritical().then(() => assetLoader.preloadBackground());
    this.renderer.prefetchAssets([
      ART_ASSET_PATHS['bg-hub'],
      ART_ASSET_PATHS['bg-red'],
      ART_ASSET_PATHS['bg-orange'],
      ART_ASSET_PATHS['bg-yellow'],
      ART_ASSET_PATHS['bg-green'],
      ART_ASSET_PATHS['bg-blue'],
      ART_ASSET_PATHS['bg-violet'],
    ]);

    this.renderer.setBiome(this.liveBiome, this.progress);
    this.renderer.camera.snapTo(this.creature.pos, this.liveBiome.worldBounds, this.cssW, this.cssH);
    this.audio.setPage('hub', this.progress.restoredColors);

    this.installQaHook();
    this.syncUi(true);
  }

  // ==========================================================================
  // Lifecycle
  // ==========================================================================

  public start(): void {
    if (this.running) return;
    this.running = true;
    this.lastTime = performance.now();
    this.rafId = requestAnimationFrame(this.frame);
  }

  public stop(): void {
    this.running = false;
    cancelAnimationFrame(this.rafId);
  }

  private readonly frame = (now: number): void => {
    if (!this.running) return;
    this.rafId = requestAnimationFrame(this.frame);

    const rawDt = Math.max(0, (now - this.lastTime) / 1000);
    this.lastTime = now;
    const frameDt = Math.min(MAX_FRAME_DT, rawDt);
    if (rawDt > 0) this.fpsEma += (1 / Math.max(rawDt, 1e-3) - this.fpsEma) * 0.05;

    try {
      this.realTime += frameDt;
      this.runScheduledTasks();

      const simulate = this.mode === 'playing' && !this.storyOverlayOpen;
      const renderWorld = this.mode !== 'studio' && this.mode !== 'gallery';

      if (simulate) {
        this.accumulator += frameDt;
        let steps = 0;
        while (this.accumulator >= FIXED_DT && steps < MAX_SUBSTEPS) {
          this.fixedStep(FIXED_DT);
          this.accumulator -= FIXED_DT;
          steps += 1;
        }
        if (steps >= MAX_SUBSTEPS) this.accumulator = 0;
      } else {
        this.accumulator = 0;
      }

      if (renderWorld) {
        if (!simulate) this.idleCreature(frameDt);
        this.elapsed += frameDt;
        const scene = this.buildScene();
        this.renderer.update(frameDt, scene, this.cssW, this.cssH);
        this.render(scene);
      }

      this.tickSpeech(frameDt);
      this.uiSyncTimer -= frameDt;
      if (this.uiSyncTimer <= 0) {
        this.uiSyncTimer = UI_SYNC_INTERVAL;
        this.syncUi(false);
      }
    } catch (err) {
      // Never let a single bad frame kill the sketchbook — log and keep painting.
      console.warn('[EmmaGame] frame recovered from error', err);
    }
  };

  // ==========================================================================
  // Fixed-step simulation
  // ==========================================================================

  private fixedStep(dt: number): void {
    const input = this.input.poll(
      this.renderer.camera.state,
      this.cssW,
      this.cssH,
      this.creature.pos,
    );
    const tapWorld = this.input.getPointerTapWorldPos();
    if (tapWorld) {
      this.renderer.particles.emitPaintSplash(tapWorld, CrayonPalette.sunGold, 6);
    }

    const restored = this.progress.restoredColors;
    const unlockedColors: RainbowColor[] = [...restored];
    if (isRainbowColor(this.pageDef.color) && !unlockedColors.includes(this.pageDef.color)) {
      unlockedColors.push(this.pageDef.color);
    }

    // 1. Player physics, 18-leg rig, contextual gifts
    const terrain: TerrainSegment[] = this.pageDef.terrain.concat(getToyTerrain(this.toyWorld));
    this.controller.update(this.creature, input, dt, {
      terrain,
      doodles: this.toyWorld.doodles,
      npcs: this.liveBiome.npcs,
      worldBounds: this.pageDef.worldBounds,
      unlockedColors,
      preferredColor: this.preferredColor,
      events: this.controllerEvents,
    });

    // 2. Interactive doodle toys (painting, collection, portals, fireflies)
    const toyEvents = updateDoodleToys(this.toyWorld, dt, {
      creaturePos: this.creature.pos,
      creatureVel: this.creature.vel,
      creatureRadius: this.creature.radius || WIGGLEBEAN_COLLISION_RADIUS,
      grounded: this.creature.grounded,
      paintPressed: input.paintPressed,
      gigglePressed: input.gigglePressed,
      giftPressed: input.giftPressed,
      unlockedGifts: restored.map((c) => GIFT_FOR_COLOR[c]),
      pointerTapWorld: tapWorld,
      pointerDragWorld: input.pointerDown ? input.pointerWorldPos : null,
      ridingRail: Boolean(this.creature.activeRailId),
      inBubble: Boolean(this.creature.bubbleFloating),
    });
    const allEvents = this.pendingToyEvents.length > 0 ? this.pendingToyEvents.concat(toyEvents) : toyEvents;
    this.pendingToyEvents = [];
    for (const ev of allEvents) this.handleToyEvent(ev);

    // 3. Portal entry (Paint/Gift while standing in a portal)
    if (this.nearPortal && (input.paintPressed || input.giftPressed) && !this.pendingShardReturn) {
      this.goToPage(this.nearPortal.targetPage);
    }

    // 4. NPC friends & Grumble-Smudge finale proximity
    this.updateNpcs(dt);

    if (this.footstepSfxTimer > 0) this.footstepSfxTimer -= dt;
    if (this.hubXylophoneCooldown > 0) this.hubXylophoneCooldown -= dt;
    if (this.hugReplayCooldown > 0) this.hugReplayCooldown -= dt;
    if (this.whisperCooldown > 0) this.whisperCooldown -= dt;

    this.input.consumeStep();
  }

  /** Keeps Wigglebean gently breathing behind title / story overlays. */
  private idleCreature(dt: number): void {
    const idleInput = this.input.poll(this.renderer.camera.state, this.cssW, this.cssH);
    const neutral: InputState = {
      ...idleInput,
      moveX: 0,
      moveY: 0,
      jumpPressed: false,
      jumpHeld: false,
      paintPressed: false,
      gigglePressed: false,
      giftPressed: false,
      pointerDown: false,
      pointerActive: false,
    };
    this.controller.update(this.creature, neutral, Math.min(dt, 1 / 30), {
      terrain: this.pageDef.terrain.concat(getToyTerrain(this.toyWorld)),
      doodles: this.toyWorld.doodles,
      npcs: this.liveBiome.npcs,
      worldBounds: this.pageDef.worldBounds,
      unlockedColors: this.progress.restoredColors,
    });
  }

  // ==========================================================================
  // Controller events → audio / particles / toys
  // ==========================================================================

  private createControllerEvents(): WigglebeanControllerEvents {
    return {
      onJump: (pos, superBounce) => {
        this.audio.sfx.playJump(superBounce);
        this.renderer.particles.emitJumpPuff(pos, undefined, superBounce);
      },
      onLand: (pos, impactSpeed, surfaceColor) => {
        if (impactSpeed > 320) {
          this.renderer.camera.addImpulse(Math.min(5, impactSpeed / 140));
          this.renderer.particles.emitJumpPuff(pos, surfaceColor, false);
        }
        this.audio.sfx.playFootstep(this.pageId === 'blue' ? 'water' : 'paper');
      },
      onFootstep: (_leg, pos, surfaceColor) => {
        if (this.footstepSfxTimer <= 0) {
          this.footstepSfxTimer = 0.11;
          this.audio.sfx.playFootstep(this.pageId === 'green' ? 'grass' : this.pageId === 'blue' ? 'water' : 'paper');
        }
        // Restored Rainbow Hub arches sing like a wooden xylophone underfoot!
        if (this.pageId === 'hub' && this.hubXylophoneCooldown <= 0 && pos.y < 1015) {
          const matched = this.progress.restoredColors.find(
            (c) => CrayonPalette.rainbow[c].toLowerCase() === surfaceColor.toLowerCase(),
          );
          if (matched) {
            this.hubXylophoneCooldown = 0.32;
            this.audio.sfx.playRainbowChime(matched);
            this.renderer.particles.emitPaintSplash(pos, surfaceColor, 4);
          }
        }
        if (Math.random() < 0.18) this.renderer.particles.emitWaxFootstep(pos, surfaceColor);
      },
      onPaintPulse: (pos, _radius, color) => {
        this.renderer.particles.emitPaintSplash(pos, color, 14);
        this.audio.sfx.playPaintSplash(this.preferredColor ?? (isRainbowColor(this.pageDef.color) ? this.pageDef.color : undefined));
      },
      onGiggle: (pos) => {
        this.audio.sfx.playGiggle();
        this.renderer.particles.emitGiggle(pos);
      },
      onGiftActivate: (gift) => {
        this.audio.sfx.playGift(gift);
      },
      onCloudRescue: (fromPos) => {
        this.audio.sfx.playJump(true);
        this.renderer.particles.emitBubblePop(fromPos, CrayonPalette.rainbowSoft.violet);
      },
      onDoodleBounce: (doodle) => {
        this.audio.sfx.playJump(true);
        this.renderer.particles.emitJumpPuff(doodle.position, hexForColor(String(doodle.color)), true);
      },
      onGlowReveal: (pos) => {
        triggerTickleGlow(this.toyWorld, pos, this.pendingToyEvents);
      },
      onSproutBridge: (anchor) => {
        sproutVine(
          this.toyWorld,
          anchor,
          this.progress.restoredColors.map((c) => GIFT_FOR_COLOR[c]).concat(['sprout']),
          this.pendingToyEvents,
        );
      },
      onHugStart: (pos) => {
        this.audio.sfx.playHug();
        this.renderer.particles.emitHugHearts(pos, 6);
      },
      onHugComplete: (pos) => {
        this.renderer.particles.emitHugHearts(pos, 10);
        if (this.finaleRunning) this.onFinaleHugComplete();
      },
    };
  }

  private handleToyEvent(ev: ToyEvent): void {
    const particles = this.renderer.particles;
    const sfx = this.audio.sfx;

    switch (ev.kind) {
      case 'paint': {
        particles.emitPaintSplash(ev.position, ev.color, 12);
        this.renderer.colorBloom.triggerBloom(ev.position, ev.color, 190, 1.1, `paint-${ev.doodleId}`);
        sfx.playRainbowChime(ev.note);
        this.progress = saveManager.markDoodlePainted(this.progress, ev.doodleId);
        break;
      }
      case 'flower-dance': {
        if (
          this.whisperCooldown <= 0 &&
          !this.speech &&
          isRainbowColor(this.pageDef.color)
        ) {
          const notes = BIOME_STORIES[this.pageDef.color].whisperNotes;
          if (notes.length > 0) {
            const note = notes[this.whisperIndex % notes.length];
            this.whisperIndex += 1;
            this.whisperCooldown = WHISPER_COOLDOWN;
            this.showSpeech(
              this.pageDef.title,
              note.text,
              note.icon,
              CrayonPalette.rainbow[this.pageDef.color],
              ev.position,
              4.5,
              note.clipKey,
            );
          }
        }
        break;
      }
      case 'chime':
        sfx.playRainbowChime(ev.note);
        break;
      case 'trampoline-bounce':
        particles.emitJumpPuff(ev.position, CrayonPalette.rainbow.red, true);
        break;
      case 'vine-sprout':
        sfx.playGift('sprout');
        particles.emitPaintSplash(ev.from, CrayonPalette.rainbow.green, 10);
        break;
      case 'vine-grown':
        this.progress = saveManager.markDoodlePainted(this.progress, ev.doodleId);
        particles.emitPaintSplash(ev.to, CrayonPalette.rainbow.green, 10);
        break;
      case 'geyser-wake':
        sfx.playGift('bubble');
        particles.emitBubblePop(ev.position);
        break;
      case 'secret-revealed':
        sfx.playSparkleCollect(2);
        break;
      case 'secret-permanent':
        this.progress = saveManager.markDoodlePainted(this.progress, ev.doodleId);
        break;
      case 'collect-sparkle':
        particles.emitPaintSplash(ev.position, ev.color, 18);
        sfx.playSparkleCollect(ev.note);
        this.controller.boostRainbowTrail(ev.color, 2.5);
        this.progress = saveManager.markSparkleCollected(this.progress, ev.doodleId);
        break;
      case 'collect-sticker': {
        const sticker = getStickerById(ev.stickerId);
        sfx.playStickerFound();
        particles.emitHugHearts(ev.position, 5);
        this.progress = saveManager.markStickerCollected(this.progress, ev.stickerId);
        this.ui.showToast(
          sticker ? `New Keepsake Sticker: ${sticker.title}!` : 'New Keepsake Sticker!',
          sticker?.icon ?? '🌟',
          ev.color,
        );
        if (sticker) this.audio.speak(sticker.caption, sticker.clipKey);
        break;
      }
      case 'collect-shard':
        this.onShardCollected(ev.position, ev.color ?? (isRainbowColor(this.pageDef.color) ? this.pageDef.color : null));
        break;
      case 'portal-near':
        this.nearPortal = { doodleId: ev.doodleId, targetPage: ev.targetPage, label: ev.label };
        break;
      case 'portal-leave':
        if (this.nearPortal?.doodleId === ev.doodleId) this.nearPortal = null;
        break;
      default:
        break;
    }
  }

  // ==========================================================================
  // NPCs, speech & Grumble-Smudge finale
  // ==========================================================================

  private updateNpcs(dt: number): void {
    for (const [id, t] of this.npcTalkCooldown) {
      if (t > 0) this.npcTalkCooldown.set(id, t - dt);
    }

    for (const npc of this.liveBiome.npcs) {
      npc.bouncePhase += dt;
      const d = dist(npc.position, this.creature.pos);
      npc.facing = this.creature.pos.x >= npc.position.x ? 1 : -1;

      if (npc.visualKind === 'grumble-smudge') {
        this.updateGrumbleSmudge(npc, d);
        continue;
      }
      if (d > NPC_TALK_RADIUS) continue;
      if ((this.npcTalkCooldown.get(npc.id) ?? 0) > 0) continue;
      this.npcTalkCooldown.set(npc.id, NPC_TALK_COOLDOWN);

      if (isRainbowColor(npc.color)) {
        this.npcSpeak(npc, npc.color);
      }
    }
  }

  private npcSpeak(npc: NpcEntity, color: RainbowColor): void {
    const dialogue = BIOME_STORIES[color].npc;
    const index = this.npcLineIndex.get(npc.id) ?? 0;
    this.npcLineIndex.set(npc.id, index + 1);

    let line: LooseLine;
    let chosenClipKey: string;
    if (npc.rescued) {
      line = dialogue.rescued;
      chosenClipKey = line.clipKey;
    } else if (index < dialogue.greetings.length) {
      line = dialogue.greetings[index];
      chosenClipKey = index === 0 ? dialogue.voiceClipKey : line.clipKey;
    } else {
      line = dialogue.hints[(index - dialogue.greetings.length) % Math.max(1, dialogue.hints.length)];
      chosenClipKey = line.clipKey;
    }

    // Route NPC voice solely through AudioEngine.speak so ElevenLabs studio clips never echo twice.
    this.audio.speak(line.text, chosenClipKey);
    this.showSpeech(npc.name, line.text, line.icon, CrayonPalette.rainbow[color], npc.position, 6, chosenClipKey);
    npc.mood = npc.rescued ? 'happy' : 'excited';
  }

  private updateGrumbleSmudge(npc: NpcEntity, d: number): void {
    npc.mood = this.finaleRunning ? 'hugged' : smudgeMoodFor(this.progress);
    const allRestored = this.progress.restoredColors.length >= RAINBOW_COLORS.length;

    if (allRestored && d < FINALE_TRIGGER_RADIUS && !this.finaleRunning && !this.pendingShardReturn) {
      if (!this.progress.finaleCompleted) {
        this.startFinale(npc.position);
      } else if (this.hugReplayCooldown <= 0) {
        this.hugReplayCooldown = 18;
        this.controller.triggerHug(this.creature, npc.position, 2.6, 52, this.controllerEvents);
        this.audio.playCue('smudge-happy-hug');
      }
      return;
    }

    if (d < NPC_TALK_RADIUS && (this.npcTalkCooldown.get(npc.id) ?? 0) <= 0 && !allRestored) {
      this.npcTalkCooldown.set(npc.id, NPC_TALK_COOLDOWN);
      const shy = (GRUMBLE_SMUDGE_PROFILE as unknown as { shyLines?: readonly LooseLine[] }).shyLines ?? [];
      const idx = this.npcLineIndex.get(npc.id) ?? 0;
      this.npcLineIndex.set(npc.id, idx + 1);
      const line = shy.length > 0 ? shy[idx % shy.length] : null;
      if (line) {
        this.audio.speak(line.text, line.clipKey);
        this.showSpeech('Grumble-Smudge', line.text, line.icon, CrayonPalette.smudgePlum, npc.position, 5, line.clipKey);
      } else {
        this.audio.sfx.playNpcChirp('grumble-smudge');
      }
    }
  }

  private startFinale(target: Vec2): void {
    this.finaleRunning = true;
    this.speech = null;
    this.nearPortal = null;
    this.cancelTasksForPage('hub');
    this.audio.stopSpeaking();
    this.audio.playFinaleMusic();
    this.audio.playCue('smudge-happy-hug');
    this.controller.triggerHug(this.creature, target, 3.4, 54, this.controllerEvents);
    this.renderer.camera.setTargetZoom(1.14);
    // Gently center camera on the hug embrace (Wigglebean + Grumble-Smudge midpoint)
    const hugCenter: Vec2 = {
      x: (this.creature.pos.x + target.x) * 0.5,
      y: target.y - 12,
    };
    this.renderer.camera.snapTo(hugCenter, this.pageDef.worldBounds, this.cssW, this.cssH);
    this.syncUi(true);
  }

  private onFinaleHugComplete(): void {
    const view = this.renderer.camera.getViewBounds(this.cssW, this.cssH, 0);
    this.renderer.particles.emitCelebrationConfetti(view, 60);
    this.renderer.colorBloom.triggerBloom(HUB_RAINBOW_CENTER, CrayonPalette.rainbow.yellow, 1200, 2.6, 'finale-bloom');
    this.audio.sfx.playColorBloom();

    // Let smudge-happy-hug.mp3 (~6.8s) finish laughing warmly before opening the 3-page Finale spread!
    this.schedule(3.6, () => {
      this.setStoryOverlayOpen(true);
      this.ui.showFinaleStory(() => {
        this.setStoryOverlayOpen(false);
        this.finaleRunning = false;
        this.progress = saveManager.markFinaleCompleted(this.progress);
        this.setMode('playing');
        this.audio.setPage('hub', this.progress.restoredColors);
        this.audio.speak(HUB_POST_FINALE_LINE.text, HUB_POST_FINALE_LINE.clipKey);
        this.showSpeech(
          'Rainbow Hub',
          HUB_POST_FINALE_LINE.text,
          HUB_POST_FINALE_LINE.icon,
          CrayonPalette.creaturePink,
          null,
          7,
          HUB_POST_FINALE_LINE.clipKey,
        );
      });
      this.setMode('finale');
    });
  }

  private showSpeech(
    speakerName: string,
    text: string,
    icon: string,
    color: string,
    worldPos: Vec2 | null,
    seconds: number,
    clipKey?: string,
  ): void {
    this.speech = {
      speakerName,
      text,
      icon,
      color,
      clipKey,
      worldPos: worldPos ? { x: worldPos.x, y: worldPos.y } : undefined,
      remainingSeconds: seconds,
    };
  }

  private tickSpeech(dt: number): void {
    if (!this.speech) return;
    this.speech.remainingSeconds -= dt;
    if (this.speech.remainingSeconds <= 0) this.speech = null;
  }

  // ==========================================================================
  // Rainbow Shard restoration
  // ==========================================================================

  private onShardCollected(position: Vec2, color: RainbowColor | null): void {
    if (!color) return;
    const hex = CrayonPalette.rainbow[color];
    const already = this.progress.restoredColors.includes(color);

    this.progress = saveManager.markColorRestored(this.progress, color);
    this.renderer.colorBloom.triggerFullBiomeBloom(position, hex);
    this.renderer.camera.addImpulse(4);
    this.controller.triggerAwe(this.creature, 2.2);
    this.controller.boostRainbowTrail(hex, 6);
    this.audio.sfx.playColorBloom(color);
    this.audio.updateRestoredColors(this.progress.restoredColors);

    for (const npc of this.liveBiome.npcs) {
      if (npc.color === color) {
        npc.rescued = true;
        npc.mood = 'happy';
      }
    }

    this.schedule(1.5, () => {
      this.renderer.particles.emitCelebrationConfetti(this.renderer.camera.getViewBounds(this.cssW, this.cssH, 0), 40);
      if (already) {
        this.audio.sfx.playNpcRescued(color);
      }
    });

    if (already) return;
    this.pendingShardReturn = true;
    // Open Color-Restored card right as sfx-color-bloom peaks so narration-restore-{color} plays cleanly once!
    this.schedule(SHARD_CARD_DELAY, () => {
      this.setStoryOverlayOpen(true);
      this.ui.showColorRestoredCard(color, () => {
        this.setStoryOverlayOpen(false);
        this.pendingShardReturn = false;
        this.goToPage('hub');
      });
    });
  }

  // ==========================================================================
  // Page transitions
  // ==========================================================================

  private buildLiveBiome(def: BiomeDefinition, world: DoodleToyWorld): BiomeDefinition {
    const restored = this.progress.restoredColors;
    const npcs = def.npcs.map(cloneNpc);
    for (const npc of npcs) {
      if (isRainbowColor(npc.color) && restored.includes(npc.color)) {
        npc.rescued = true;
        npc.mood = 'happy';
      }
      if (npc.visualKind === 'grumble-smudge') npc.mood = smudgeMoodFor(this.progress);
    }
    return { ...def, doodles: world.doodles, npcs };
  }

  public goToPage(pageId: PageId, opts: { instant?: boolean } = {}): void {
    if (this.finaleRunning) return;
    const fromPage = this.pageId;
    const leavingDef = this.pageDef;

    if (!opts.instant && this.mode === 'playing' && fromPage !== pageId) {
      this.renderer.beginPageTurn(this.canvas, fromPage, pageId, pageId === 'hub' ? 'back' : 'forward');
      this.audio.sfx.playPageTurn();
    }

    this.pageId = pageId;
    this.cancelTasksForPage(fromPage);
    this.pageDef = getBiomeDefinition(pageId);
    this.toyWorld = createDoodleToyWorld(this.pageDef, this.progress);
    this.liveBiome = this.buildLiveBiome(this.pageDef, this.toyWorld);
    this.nearPortal = null;
    this.speech = null;
    this.pendingToyEvents = [];
    this.npcTalkCooldown.clear();

    let spawn: Vec2 = this.pageDef.spawnPoint;
    if (pageId === 'hub' && fromPage !== 'hub' && isRainbowColor(fromPage)) {
      spawn = leavingDef.portalReturnPos;
    }
    spawn = { x: spawn.x, y: spawn.y };

    resetWigglebeanRigPose(this.creature, spawn);
    this.creature.vel.x = 0;
    this.creature.vel.y = 0;
    this.controller.resetForPage(spawn);
    this.renderer.setBiome(this.liveBiome, this.progress);
    this.renderer.camera.setTargetZoom(1);
    this.renderer.camera.snapTo(spawn, this.pageDef.worldBounds, this.cssW, this.cssH);
    this.audio.stopSpeaking();
    this.audio.setPage(pageId, this.progress.restoredColors);
    this.accumulator = 0;

    if (pageId === 'hub') {
      this.onArriveHub(fromPage);
    } else if (isRainbowColor(pageId)) {
      this.onArriveBiome(pageId);
    }
    this.syncUi(true);
  }

  private onArriveHub(fromPage: PageId): void {
    const count = this.progress.restoredColors.length;
    if (isRainbowColor(fromPage) && this.progress.restoredColors.includes(fromPage)) {
      const hex = CrayonPalette.rainbow[fromPage];
      this.schedule(0.9, () => {
        this.renderer.colorBloom.triggerBloom(HUB_RAINBOW_CENTER, hex, 900, 2.4, `hub-arch-${fromPage}`);
        this.audio.sfx.playRainbowChime(fromPage);
        this.renderer.particles.emitCelebrationConfetti(this.renderer.camera.getViewBounds(this.cssW, this.cssH, 0), 30);
      });
    }
    if (this.mode !== 'playing') return;
    const reaction = this.progress.finaleCompleted ? null : getHubReaction(count);
    if (reaction) {
      this.schedule(
        1.6,
        () => {
          if (this.pageId !== 'hub' || this.finaleRunning) return;
          this.audio.speak(reaction.text, reaction.clipKey);
          this.showSpeech(
            reaction.headline,
            reaction.text,
            reaction.icon,
            CrayonPalette.creaturePink,
            null,
            7,
            reaction.clipKey,
          );
        },
        'hub',
      );
    }
  }

  private onArriveBiome(color: RainbowColor): void {
    if (this.progress.restoredColors.includes(color) || this.seenBiomeIntros.has(color)) return;
    if (this.mode !== 'playing') return;
    this.seenBiomeIntros.add(color);
    this.schedule(
      0.7,
      () => {
        if (this.pageId !== color || this.mode !== 'playing') return;
        this.setStoryOverlayOpen(true);
        this.ui.showBiomeIntro(color, () => {
          this.setStoryOverlayOpen(false);
        });
      },
      color,
    );
  }

  // ==========================================================================
  // Modes, overlays & UI callbacks
  // ==========================================================================

  private setStoryOverlayOpen(open: boolean): void {
    this.storyOverlayOpen = open;
    this.input.setEnabled(this.mode === 'playing' && !open);
  }

  private setMode(mode: GameMode): void {
    const prev = this.mode;
    this.mode = mode;
    this.input.setEnabled(mode === 'playing' && !this.storyOverlayOpen);

    if (mode !== prev) {
      if (mode === 'studio') {
        this.audio.playStudioMusic();
      } else if (mode === 'finale') {
        this.audio.playFinaleMusic();
      } else if ((prev === 'studio' || prev === 'gallery' || prev === 'title') && mode !== 'storybook') {
        this.audio.setPage(this.pageId, this.progress.restoredColors);
      }
    }
    this.syncUi(true);
  }

  private startPlay(): void {
    void this.audio.unlock();
    this.audio.sfx.playUiClick('confirm');
    const begin = (): void => {
      this.journeyStarted = true;
      const firstTime = this.pageId === 'hub' && !this.liveBiomeVisited;
      this.liveBiomeVisited = true;
      this.setMode('playing');
      if (firstTime) this.onArriveHub('hub');
    };

    if (!this.progress.seenOpeningStory) {
      this.setStoryOverlayOpen(true);
      this.ui.showOpeningStory(() => {
        this.setStoryOverlayOpen(false);
        this.progress = { ...this.progress, seenOpeningStory: true };
        saveManager.saveProgress(this.progress);
        begin();
      });
      this.setMode('storybook');
    } else {
      begin();
    }
  }

  private liveBiomeVisited = false;

  private handleStoryAdvanceFallback(): void {
    // Safety net: if a storybook mode ends without a flow callback, resume play.
    if ((this.mode === 'storybook' || this.mode === 'finale') && !this.storyOverlayOpen) {
      this.setMode(this.journeyStarted ? 'playing' : 'title');
    }
  }

  private openOverlay(mode: 'studio' | 'gallery'): void {
    if (this.mode === 'playing' || this.mode === 'title') {
      this.overlayReturnMode = this.mode;
    }
    void this.audio.unlock();
    this.audio.stopSpeaking();
    if (mode === 'gallery') this.ui.refreshGalleryArtworks(saveManager.loadArtworks());
    this.setMode(mode);
    if (mode === 'studio' && !this.seenStudioWelcome) {
      this.seenStudioWelcome = true;
      this.audio.speak(
        STUDIO_AND_GALLERY_COPY.studioWelcome.text,
        STUDIO_AND_GALLERY_COPY.studioWelcome.clipKey,
      );
    }
  }

  private closeOverlay(): void {
    if (this.mode === 'studio' || this.mode === 'gallery') {
      this.setMode(this.journeyStarted ? this.overlayReturnMode : 'title');
    }
  }

  private returnToHub(): void {
    if (this.mode === 'studio' || this.mode === 'gallery') {
      this.closeOverlay();
      return;
    }
    if (this.mode === 'playing' && this.pageId !== 'hub' && !this.pendingShardReturn) {
      this.goToPage('hub');
    }
  }

  private replayStory(kind: StorySequenceKind): void {
    const returnMode: GameMode = this.mode === 'playing' ? 'playing' : this.mode === 'title' ? 'title' : 'title';
    this.setStoryOverlayOpen(true);
    const done = (): void => {
      this.setStoryOverlayOpen(false);
      this.setMode(returnMode);
    };
    if (kind === 'finale') {
      this.ui.showFinaleStory(done);
      this.setMode('finale');
    } else {
      this.ui.showOpeningStory(done);
      this.setMode('storybook');
    }
  }

  private toggleMute(): void {
    this.progress = { ...this.progress, musicMuted: !this.progress.musicMuted };
    this.audio.setMuted(this.progress.musicMuted);
    saveManager.saveProgress(this.progress);
    this.syncUi(true);
  }

  private toggleNarration(): void {
    this.progress = { ...this.progress, narrationEnabled: !this.progress.narrationEnabled };
    this.audio.setNarrationEnabled(this.progress.narrationEnabled);
    if (!this.progress.narrationEnabled) this.audio.stopSpeaking();
    saveManager.saveProgress(this.progress);
    this.syncUi(true);
  }

  private selectGift(gift: ColorGiftId): void {
    this.preferredColor = COLOR_FOR_GIFT[gift];
    this.input.triggerVirtualAction('gift');
  }

  private selectColorSlot(index: number): void {
    const color = RAINBOW_COLORS[index];
    if (!color) return;
    const available =
      this.progress.restoredColors.includes(color) || this.pageDef.color === color;
    if (!available) return;
    this.preferredColor = color;
    this.audio.sfx.playRainbowChime(color);
    this.ui.showToast(`${BIOME_STORIES[color].gift.name} crayon ready!`, BIOME_STORIES[color].gift.icon, CrayonPalette.rainbow[color]);
  }

  private handleVirtualAction(action: UiVirtualAction, active: boolean): void {
    const a = action as string;
    switch (a) {
      case 'left':
      case 'right':
      case 'up':
      case 'down':
      case 'jump':
      case 'gift':
        this.input.setVirtualHold(a, active);
        break;
      case 'paint':
      case 'giggle':
        if (active) this.input.triggerVirtualAction(a);
        break;
      default:
        break;
    }
  }

  private handleMenuToggle(): void {
    if (this.mode === 'playing') {
      this.ui.openSettings();
    } else if (this.mode === 'studio' || this.mode === 'gallery') {
      this.closeOverlay();
    }
  }

  private restartJourney(): void {
    this.progress = saveManager.resetProgress(false);
    this.seenBiomeIntros.clear();
    this.journeyStarted = false;
    this.liveBiomeVisited = false;
    this.finaleRunning = false;
    this.pendingShardReturn = false;
    this.storyOverlayOpen = false;
    this.tasks.length = 0;
    this.preferredColor = null;
    this.goToPage('hub', { instant: true });
    this.setMode('title');
  }

  private playUiSfx(kind: string): void {
    const sfx = this.audio.sfx;
    switch (kind) {
      case 'click':
        sfx.playUiClick('soft');
        break;
      case 'page':
        sfx.playPageTurn();
        break;
      case 'sparkle':
        sfx.playSparkleCollect();
        break;
      case 'save':
        sfx.playYay();
        break;
      case 'sticker':
        sfx.playStickerFound();
        break;
      case 'stamp':
        sfx.playUiClick('confirm');
        break;
      case 'draw':
        sfx.playCrayonDraw(0.65);
        break;
      case 'sneeze':
        sfx.playSneeze();
        break;
    }
  }

  // ==========================================================================
  // Rendering
  // ==========================================================================

  private buildScene(): RenderSceneInput {
    return {
      biome: this.liveBiome,
      creature: this.creature,
      progress: this.progress,
      elapsedSec: this.elapsed,
      reducedMotion: this.reducedMotion,
      nearPortalId: this.nearPortal?.doodleId ?? null,
      hubRainbowCenter: this.pageId === 'hub' ? HUB_RAINBOW_CENTER : undefined,
    };
  }

  private render(scene: RenderSceneInput): void {
    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.renderer.render(ctx, this.cssW, this.cssH, scene);

    if (!this.renderer.pageTurn.isActive()) {
      ctx.save();
      this.renderer.camera.applyTransform(ctx, this.cssW, this.cssH);
      this.drawToyExtras(ctx);
      ctx.restore();
    }
  }

  /** Lightweight overlays for toy-world FX (rising bubbles, glow ripples, fireflies, poofs). */
  private drawToyExtras(ctx: CanvasRenderingContext2D): void {
    const w = this.toyWorld;

    for (const r of w.glowRipples) {
      const t = Math.min(1, r.age / Math.max(0.001, r.maxAge));
      ctx.globalAlpha = 0.35 * (1 - t);
      ctx.strokeStyle = r.color || CrayonPalette.rainbow.yellow;
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(r.origin.x, r.origin.y, Math.max(1, r.radius), 0, Math.PI * 2);
      ctx.stroke();
    }

    for (const b of w.bubbles) {
      const fade = 1 - Math.min(1, b.age / Math.max(0.001, b.maxAge));
      ctx.globalAlpha = 0.55 * fade;
      ctx.strokeStyle = b.color || CrayonPalette.rainbow.blue;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 0.4 * fade;
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(b.x - b.radius * 0.35, b.y - b.radius * 0.35, b.radius * 0.22, 0, Math.PI * 2);
      ctx.fill();
    }

    for (const f of w.fireflies) {
      const life = Math.min(1, f.age / Math.max(0.001, f.maxAge));
      const twinkle = 0.55 + 0.45 * Math.sin(f.phase + this.elapsed * 9);
      ctx.globalAlpha = Math.max(0, (1 - life) * twinkle);
      const g = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, 14);
      g.addColorStop(0, '#FFF6C8');
      g.addColorStop(0.4, f.color || CrayonPalette.sunGold);
      g.addColorStop(1, 'rgba(242, 201, 56, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(f.x, f.y, 14, 0, Math.PI * 2);
      ctx.fill();
    }

    for (const p of w.poofs) {
      const t = Math.min(1, p.age / Math.max(0.001, p.maxAge));
      ctx.globalAlpha = 0.5 * (1 - t);
      ctx.fillStyle = p.color || '#FFFFFF';
      const r = p.radius * (0.6 + 0.6 * t);
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + p.id;
        ctx.beginPath();
        ctx.arc(p.x + Math.cos(a) * r * 0.5, p.y + Math.sin(a) * r * 0.3, r * 0.55, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }

  private readonly handleResize = (): void => {
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.cssW = Math.max(1, window.innerWidth);
    this.cssH = Math.max(1, window.innerHeight);
    this.canvas.width = Math.max(1, Math.floor(this.cssW * this.dpr));
    this.canvas.height = Math.max(1, Math.floor(this.cssH * this.dpr));
  };

  private readonly handleVisibility = (): void => {
    if (document.hidden) {
      saveManager.flush();
      this.input.clearAll();
    } else {
      this.lastTime = performance.now();
      this.accumulator = 0;
    }
  };

  // ==========================================================================
  // Scheduling & UI sync
  // ==========================================================================

  private schedule(delaySec: number, fn: () => void, pageId?: PageId): void {
    this.tasks.push({ at: this.realTime + delaySec, pageId, fn });
  }

  private cancelTasksForPage(pageId: PageId): void {
    for (let i = this.tasks.length - 1; i >= 0; i--) {
      if (this.tasks[i].pageId === pageId) {
        this.tasks.splice(i, 1);
      }
    }
  }

  private runScheduledTasks(): void {
    if (this.tasks.length === 0) return;
    const due: ScheduledTask[] = [];
    for (let i = this.tasks.length - 1; i >= 0; i--) {
      if (this.tasks[i].at <= this.realTime) {
        due.push(this.tasks[i]);
        this.tasks.splice(i, 1);
      }
    }
    due.sort((a, b) => a.at - b.at);
    for (const t of due) {
      try {
        t.fn();
      } catch (err) {
        console.warn('[EmmaGame] scheduled task failed', err);
      }
    }
  }

  private buildSnapshot(): GameSnapshot {
    const sparkles = countSparkles(this.toyWorld);
    return {
      mode: this.mode,
      currentPage: this.pageId,
      progress: this.progress,
      activeGift: this.creature.activeGift,
      biomeTitle: this.pageDef.title,
      biomeSubtitle: this.pageDef.subtitle,
      biomeSparklesFound: sparkles.found,
      biomeSparklesTotal: sparkles.total,
      nearPortal:
        !this.finaleRunning && this.nearPortal
          ? { targetPage: this.nearPortal.targetPage, label: this.nearPortal.label }
          : null,
      speechBubble:
        !this.finaleRunning && this.speech ? { ...this.speech } : null,
    };
  }

  private syncUi(force: boolean): void {
    if (force) this.uiSyncTimer = UI_SYNC_INTERVAL;
    this.ui.update(this.buildSnapshot());
  }

  // ==========================================================================
  // QA / debug hook (read-mostly, for automated verifiers)
  // ==========================================================================

  private installQaHook(): void {
    const api: EmmaQaApi = {
      getState: () => ({
        mode: this.mode,
        page: this.pageId,
        progress: JSON.parse(JSON.stringify(this.progress)) as SaveProgress,
        player: {
          x: this.creature.pos.x,
          y: this.creature.pos.y,
          vx: this.creature.vel.x,
          vy: this.creature.vel.y,
          grounded: this.creature.grounded,
          mood: this.creature.mood,
          activeGift: this.creature.activeGift,
        },
        nearPortal: this.nearPortal,
        speech: this.speech?.text ?? null,
        storyOverlayOpen: this.storyOverlayOpen,
        finaleRunning: this.finaleRunning,
        sparkles: countSparkles(this.toyWorld),
        doodles: this.toyWorld.doodles.length,
        npcs: this.liveBiome.npcs.map((n) => ({ id: n.id, mood: n.mood, rescued: n.rescued })),
        fps: Math.round(this.fpsEma),
        particles: this.renderer.particles.getActiveCount(),
        viewport: { w: this.cssW, h: this.cssH, dpr: this.dpr },
      }),
      goToPage: (pageId) => {
        if (this.mode !== 'playing') {
          this.journeyStarted = true;
          this.storyOverlayOpen = false;
          this.setMode('playing');
        }
        this.goToPage(pageId);
      },
      openMode: (mode) => {
        if (mode === 'studio' || mode === 'gallery') this.openOverlay(mode);
        else if (mode === 'storybook') this.replayStory('opening');
        else if (mode === 'finale') this.replayStory('finale');
        else {
          if (mode === 'playing') this.journeyStarted = true;
          this.storyOverlayOpen = false;
          this.setMode(mode);
        }
      },
      restoreColor: (color) => {
        if (!isRainbowColor(color)) return;
        this.progress = saveManager.markColorRestored(this.progress, color);
        this.audio.updateRestoredColors(this.progress.restoredColors);
        for (const npc of this.liveBiome.npcs) {
          if (npc.color === color) npc.rescued = true;
        }
        this.syncUi(true);
      },
      restoreAll: () => {
        for (const c of RAINBOW_COLORS) api.restoreColor(c);
      },
      triggerFinale: () => {
        api.restoreAll();
        if (this.mode !== 'playing') {
          this.journeyStarted = true;
          this.storyOverlayOpen = false;
          this.setMode('playing');
        }
        if (this.pageId !== 'hub') this.goToPage('hub', { instant: true });
        const smudge = this.liveBiome.npcs.find((n) => n.visualKind === 'grumble-smudge');
        const target = smudge ? smudge.position : HUB_GRUMBLE_SMUDGE_POS;
        this.creature.pos.x = target.x - 70;
        this.creature.pos.y = target.y;
        this.startFinale(target);
      },
      movePlayer: (x, y) => {
        resetWigglebeanRigPose(this.creature, { x, y });
        this.creature.vel.x = 0;
        this.creature.vel.y = 0;
        this.controller.resetForPage({ x, y });
        this.renderer.camera.snapTo({ x, y }, this.pageDef.worldBounds, this.cssW, this.cssH);
      },
      advanceStory: () => this.ui.advanceStoryPage(),
      triggerBloom: () => {
        const color = isRainbowColor(this.pageDef.color) ? this.pageDef.color : 'yellow';
        this.renderer.colorBloom.triggerFullBiomeBloom(this.creature.pos, CrayonPalette.rainbow[color]);
        this.audio.sfx.playColorBloom(color);
      },
      resetProgress: () => this.restartJourney(),
      getBiome: () => this.liveBiome,
    };
    window.__EMMA_GAME__ = api;
  }
}
