import '../styles/ui.css';

import {
  CrayonPalette,
  type ColorGiftId,
  type GameMode,
  type GameSnapshot,
  type PageId,
  type RainbowColor,
  type StudioArtwork,
} from '../types/game';
import {
  BIOME_STORIES,
  FINALE_SPREADS,
  OPENING_SPREADS,
  type StorySpreadPage,
} from '../data/storyData';
import { CrayonStudio } from '../studio/CrayonStudio';
import { GameHud, type UiVirtualAction } from './GameHud';
import { KeepsakeGallery } from './KeepsakeGallery';
import { StorybookOverlay } from './StorybookOverlay';
import { TitleScreen } from './TitleScreen';
import { el } from './dialogUtils';

export type { UiVirtualAction } from './GameHud';

export type StorySequenceKind = 'opening' | 'finale';

export interface UiCallbacks {
  onStartPlay: () => void;
  onOpenStudio: () => void;
  onOpenGallery: () => void;
  onReturnToHub: () => void;
  onAdvanceStory: () => void;
  onToggleMute: () => void;
  onToggleNarration: () => void;
  onSelectGift: (gift: ColorGiftId) => void;
  onTriggerVirtualAction: (action: UiVirtualAction, active: boolean) => void;
  onRestartJourney: () => void;

  /** Optional richer hooks for direct GameLoop / AudioEngine / SaveManager synergy */
  onCloseOverlay?: () => void;
  onEnterPortal?: (pageId: PageId) => void;
  onReturnToTitle?: () => void;
  onOpenStoryReplay?: (kind: StorySequenceKind) => void;
  onSpeakLine?: (text: string, clipKey?: string) => void;
  onStopSpeaking?: () => void;
  onSaveStudioArtwork?: (artwork: StudioArtwork) => void;
  onLoadStudioArtworks?: () => StudioArtwork[];
  onDeleteStudioArtwork?: (artworkId: string) => void;
  onPlayUiSfx?: (
    kind:
      | 'click'
      | 'page'
      | 'sparkle'
      | 'save'
      | 'sticker'
      | 'stamp'
      | 'draw'
      | 'sneeze',
  ) => void;
  onHugSfx?: () => void;
}

/**
 * Unified UI Manager facade called by `GameLoop` with `GameSnapshot` & callbacks.
 * Orchestrates TitleScreen, StorybookOverlay, GameHud, CrayonStudio, and KeepsakeGallery.
 */
export class UiManager {
  public readonly root: HTMLElement;

  private readonly callbacks: UiCallbacks;
  private readonly titleScreen: TitleScreen;
  private readonly storybookOverlay: StorybookOverlay;
  private readonly gameHud: GameHud;
  private readonly crayonStudio: CrayonStudio;
  private readonly keepsakeGallery: KeepsakeGallery;

  private currentMode: GameMode | null = null;
  private lastSnapshot: GameSnapshot | null = null;
  private manualStoryActive = false;

  constructor(container: HTMLElement, callbacks: UiCallbacks) {
    this.callbacks = callbacks;

    this.root = el('div', 'ui-layer-root');
    container.appendChild(this.root);

    this.titleScreen = new TitleScreen({
      onStartPlay: () => this.callbacks.onStartPlay(),
      onOpenStudio: () => this.callbacks.onOpenStudio(),
      onOpenGallery: () => this.callbacks.onOpenGallery(),
      onToggleMute: () => this.callbacks.onToggleMute(),
      onToggleNarration: () => this.callbacks.onToggleNarration(),
      onReplayStory: () => {
        if (this.callbacks.onOpenStoryReplay) {
          this.callbacks.onOpenStoryReplay('opening');
        } else {
          this.showOpeningStory();
        }
      },
      onSpeakLine: (text, clipKey) => this.callbacks.onSpeakLine?.(text, clipKey),
      onUiClick: () => this.callbacks.onPlayUiSfx?.('click'),
    });

    this.storybookOverlay = new StorybookOverlay({
      onAdvanceStory: () => {
        this.manualStoryActive = false;
        this.callbacks.onAdvanceStory();
      },
      onSpeakLine: (text, clipKey) => this.callbacks.onSpeakLine?.(text, clipKey),
      onStopSpeaking: () => this.callbacks.onStopSpeaking?.(),
      onPageTurnSfx: () => this.callbacks.onPlayUiSfx?.('page'),
      onSneezeSfx: this.callbacks.onPlayUiSfx
        ? () => this.callbacks.onPlayUiSfx?.('sneeze')
        : undefined,
      onHugSfx: this.callbacks.onHugSfx,
    });

    this.gameHud = new GameHud({
      onReturnToHub: () => this.callbacks.onReturnToHub(),
      onOpenStudio: () => this.callbacks.onOpenStudio(),
      onOpenGallery: () => this.callbacks.onOpenGallery(),
      onToggleMute: () => this.callbacks.onToggleMute(),
      onToggleNarration: () => this.callbacks.onToggleNarration(),
      onSelectGift: (gift) => this.callbacks.onSelectGift(gift),
      onTriggerVirtualAction: (action, active) =>
        this.callbacks.onTriggerVirtualAction(action, active),
      onRestartJourney: () => this.callbacks.onRestartJourney(),
      onEnterPortal: (pageId) => this.callbacks.onEnterPortal?.(pageId),
      onReplayStory: () => {
        if (this.callbacks.onOpenStoryReplay) {
          this.callbacks.onOpenStoryReplay('opening');
        } else {
          this.showOpeningStory();
        }
      },
      onReturnToTitle: this.callbacks.onReturnToTitle,
      onSpeakLine: (text, clipKey) => this.callbacks.onSpeakLine?.(text, clipKey),
      onUiClick: () => this.callbacks.onPlayUiSfx?.('click'),
    });

    this.crayonStudio = new CrayonStudio({
      onClose: () => {
        if (this.callbacks.onCloseOverlay) {
          this.callbacks.onCloseOverlay();
        } else {
          this.callbacks.onReturnToHub();
        }
      },
      onSaveArtwork: (artwork) => {
        this.callbacks.onSaveStudioArtwork?.(artwork);
        this.keepsakeGallery.refreshStudioWall();
      },
      onOpenGallery: () => this.callbacks.onOpenGallery(),
      onPlaySfx: (kind) => this.callbacks.onPlayUiSfx?.(kind),
    });

    this.keepsakeGallery = new KeepsakeGallery({
      onClose: () => {
        if (this.callbacks.onCloseOverlay) {
          this.callbacks.onCloseOverlay();
        } else {
          this.callbacks.onReturnToHub();
        }
      },
      onOpenStudio: () => this.callbacks.onOpenStudio(),
      onSpeakLine: (text, clipKey) => this.callbacks.onSpeakLine?.(text, clipKey),
      onLoadStudioArtworks: this.callbacks.onLoadStudioArtworks,
      onDeleteStudioArtwork: this.callbacks.onDeleteStudioArtwork,
      onUiClick: () => this.callbacks.onPlayUiSfx?.('click'),
      onStickerTapSfx: () => this.callbacks.onPlayUiSfx?.('sticker'),
    });

    this.root.append(
      this.gameHud.element,
      this.titleScreen.element,
      this.storybookOverlay.element,
      this.crayonStudio.element,
      this.keepsakeGallery.element,
    );
  }

  /**
   * Synchronizes all UI screens, overlays, and HUD state with the latest `GameSnapshot`.
   * Safe to call every frame or on state transitions.
   */
  public update(snapshot: GameSnapshot): void {
    this.lastSnapshot = snapshot;

    this.storybookOverlay.setAudioPreferences(
      snapshot.progress.narrationEnabled,
      snapshot.progress.musicMuted,
    );

    const modeChanged = snapshot.mode !== this.currentMode;
    this.currentMode = snapshot.mode;

    if (modeChanged) {
      this.applyModeVisibility(snapshot);
      this.updateDocumentTitle(snapshot);
    }

    // Continuous reactive updates for whichever surface is active
    switch (snapshot.mode) {
      case 'title':
        this.titleScreen.update(snapshot.progress);
        break;
      case 'playing':
        this.gameHud.update(snapshot);
        break;
      case 'gallery':
        this.keepsakeGallery.update(snapshot.progress);
        break;
      case 'storybook':
      case 'finale':
        // Storybook overlay manages its own internal page progression
        break;
      case 'studio':
        break;
    }
  }

  /** Opens custom storybook spread pages on top of the current view. */
  public showStoryPages(
    pages: readonly StorySpreadPage[],
    options: {
      startIndex?: number;
      accentColor?: string;
      accentSoft?: string;
      onComplete?: () => void;
    } = {},
  ): void {
    this.manualStoryActive = true;
    this.storybookOverlay.openPages(pages, options);
  }

  /** Opens the 3-page Opening Picture-Book spread ("The Smudged Rainbow"). */
  public showOpeningStory(onComplete?: () => void): void {
    this.showStoryPages(OPENING_SPREADS, {
      accentColor: CrayonPalette.creaturePink,
      accentSoft: CrayonPalette.rainbowSoft.yellow,
      onComplete,
    });
  }

  /** Opens a 1-page illustrated Biome Chapter Intro spread. */
  public showBiomeIntro(color: RainbowColor, onComplete?: () => void): void {
    const story = BIOME_STORIES[color];
    const page: StorySpreadPage = {
      id: `biome-intro-${color}`,
      pageNumber: 1,
      title: story.chapterTitle,
      icon: story.icon,
      illustrationAsset: story.backdropAsset,
      clipKey: story.introAudioClipKey,
      text: `${story.introSpread[0].text} ${story.introSpread[1].text}`,
      tone: story.introSpread[0].tone,
      readAloudTip: `Meet ${story.npc.name} to learn ${story.gift.name}!`,
      interactivePrompt: `🐾 Explore ${story.biomeName}!`,
    };

    this.showStoryPages([page], {
      accentColor: CrayonPalette.rainbow[color],
      accentSoft: CrayonPalette.rainbowSoft[color],
      onComplete,
    });
  }

  /** Opens a celebratory Color-Restored storybook card for a biome. */
  public showColorRestoredCard(
    color: RainbowColor,
    onComplete?: () => void,
  ): void {
    const story = BIOME_STORIES[color];
    const page: StorySpreadPage = {
      id: `biome-restored-${color}`,
      pageNumber: 1,
      title: `${story.biomeName} Shines Again!`,
      icon: story.colorRestoredLine.icon,
      illustrationAsset: story.backdropAsset,
      clipKey: story.colorRestoredLine.clipKey,
      text: story.colorRestoredLine.text,
      tone: 'celebration',
      readAloudTip: `Hooray! Let's hop back to see the glowing rainbow band!`,
      interactivePrompt: '🌈 Back to Rainbow Hub!',
    };

    this.showStoryPages([page], {
      accentColor: CrayonPalette.rainbow[color],
      accentSoft: CrayonPalette.rainbowSoft[color],
      onComplete,
    });
  }

  /** Opens the 3-page Grand Finale Hug & Emma's Original Rainbow reveal spread. */
  public showFinaleStory(onComplete?: () => void): void {
    this.showStoryPages(FINALE_SPREADS, {
      accentColor: CrayonPalette.smudgePlum,
      accentSoft: CrayonPalette.rainbowSoft.violet,
      onComplete,
    });
  }

  /** Programmatically advances the storybook spread (returns false when completed). */
  public advanceStoryPage(): boolean {
    return this.storybookOverlay.goNext();
  }

  /** Shows a cheerful floating HUD toast (e.g. New Keepsake Sticker!). */
  public showToast(
    message: string,
    icon = '✨',
    accentColor: string = CrayonPalette.creaturePink,
  ): void {
    this.gameHud.showToast(message, icon, accentColor);
  }

  /** Refreshes Emma's saved Studio paintings shown inside Keepsake Gallery. */
  public refreshGalleryArtworks(artworks?: StudioArtwork[]): void {
    this.keepsakeGallery.refreshStudioWall(artworks);
  }

  /** Opens the Parent / Sketchbook Settings dialog (e.g. when Esc/M pressed during play). */
  public openSettings(): void {
    if (this.currentMode === 'playing') {
      this.gameHud.openSettingsModal();
    }
  }

  private applyModeVisibility(snapshot: GameSnapshot): void {
    const mode = snapshot.mode;

    if (mode === 'title') {
      this.titleScreen.show(snapshot.progress);
    } else {
      this.titleScreen.hide();
    }

    if (mode === 'playing') {
      this.gameHud.show();
      this.gameHud.update(snapshot);
    } else {
      this.gameHud.hide();
    }

    if (mode === 'studio') {
      this.crayonStudio.show();
    } else {
      this.crayonStudio.hide();
    }

    if (mode === 'gallery') {
      this.keepsakeGallery.show(snapshot.progress);
    } else {
      this.keepsakeGallery.hide();
    }

    if (mode === 'storybook') {
      if (!this.storybookOverlay.isOpen()) {
        this.showOpeningStory();
      }
    } else if (mode === 'finale') {
      if (!this.storybookOverlay.isOpen()) {
        this.showFinaleStory();
      }
    } else if (!this.manualStoryActive) {
      this.storybookOverlay.hide();
    }
  }

  private updateDocumentTitle(snapshot: GameSnapshot): void {
    if (typeof document === 'undefined') return;
    const base = "Emma's Rainbow Sketchbook";
    switch (snapshot.mode) {
      case 'title':
        document.title = base;
        break;
      case 'storybook':
        document.title = `Storybook | ${base}`;
        break;
      case 'finale':
        document.title = `The 18-Legged Tickle-Hug | ${base}`;
        break;
      case 'studio':
        document.title = `Emma's Crayon Studio | ${base}`;
        break;
      case 'gallery':
        document.title = `Keepsake Gallery | ${base}`;
        break;
      case 'playing':
        document.title = snapshot.biomeTitle
          ? `${snapshot.biomeTitle} | ${base}`
          : base;
        break;
    }
  }

  public getLastSnapshot(): GameSnapshot | null {
    return this.lastSnapshot;
  }

  public destroy(): void {
    this.titleScreen.destroy();
    this.storybookOverlay.destroy();
    this.gameHud.destroy();
    this.crayonStudio.destroy();
    this.keepsakeGallery.destroy();
    this.root.remove();
  }
}
