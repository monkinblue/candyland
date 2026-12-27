import {
  COLOR_FOR_GIFT,
  CrayonPalette,
  GIFT_FOR_COLOR,
  RAINBOW_COLORS,
  isRainbowColor,
  type ColorGiftId,
  type GameSnapshot,
  type PageId,
  type RainbowColor,
} from '../types/game';
import {
  ALL_NARRATION_CLIPS,
  BIOME_STORIES,
  KEEPSAKE_STICKERS,
} from '../data/storyData';
import {
  announceForScreenReader,
  closeDialogSmoothly,
  el,
  wireSketchModal,
} from './dialogUtils';

export type UiVirtualAction =
  | 'left'
  | 'right'
  | 'up'
  | 'down'
  | 'jump'
  | 'paint'
  | 'giggle'
  | 'gift';

export interface GameHudCallbacks {
  onReturnToHub: () => void;
  onOpenStudio: () => void;
  onOpenGallery: () => void;
  onToggleMute: () => void;
  onToggleNarration: () => void;
  onSelectGift: (gift: ColorGiftId) => void;
  onTriggerVirtualAction: (action: UiVirtualAction, active: boolean) => void;
  onRestartJourney: () => void;
  onEnterPortal?: (pageId: PageId) => void;
  onReplayStory?: () => void;
  onReturnToTitle?: () => void;
  onSpeakLine?: (text: string, clipKey?: string) => void;
  onUiClick?: () => void;
}

const ALL_GIFTS: readonly ColorGiftId[] = [
  'bounce',
  'glide',
  'glow',
  'sprout',
  'bubble',
  'zigzag',
] as const;

/**
 * Diegetic, ultra-clean kid-friendly HUD:
 * - Hand-drawn SVG Rainbow Arc progress meter (top-left)
 * - Compact Biome badge + "Back to Rainbow Hub" paper tab (top-center)
 * - Sound / Read-Aloud / Touch-Pad / Studio / Gallery / Parent Settings (top-right)
 * - Friendly NPC Speech Bubble + Portal Prompt + Celebration Toast
 * - Tactile Color-Gift Crayon pills (bottom-center)
 * - Optional large on-screen Touch / Co-Play controls (bottom corners)
 */
export class GameHud {
  public readonly element: HTMLElement;

  private readonly callbacks: GameHudCallbacks;

  // Top-left Rainbow Progress Arc
  private readonly rainbowBandPaths = new Map<RainbowColor, SVGPathElement>();
  private readonly rainbowCountText: HTMLSpanElement;
  private readonly secondaryStatsText: HTMLSpanElement;

  // Top-center Biome badge + Hub return
  private readonly biomeBadge: HTMLDivElement;
  private readonly biomeDot: HTMLSpanElement;
  private readonly biomeEmoji: HTMLSpanElement;
  private readonly biomeNameText: HTMLSpanElement;
  private readonly backToHubBtn: HTMLButtonElement;

  // Top-right quick controls
  private readonly muteBtn: HTMLButtonElement;
  private readonly narrationBtn: HTMLButtonElement;
  private readonly touchToggleBtn: HTMLButtonElement;

  // Middle floating prompts & speech
  private readonly toastEl: HTMLDivElement;
  private readonly portalBtn: HTMLButtonElement;
  private readonly speechBubbleEl: HTMLDivElement;
  private readonly speechIconEl: HTMLDivElement;
  private readonly speechSpeakerEl: HTMLSpanElement;
  private readonly speechTextEl: HTMLParagraphElement;

  // Bottom gift crayon pills
  private readonly giftTray: HTMLDivElement;
  private readonly giftButtons = new Map<ColorGiftId, HTMLButtonElement>();

  // Parent Settings native <dialog>
  private readonly settingsDialog: HTMLDialogElement;
  private readonly settingsMuteBtn: HTMLButtonElement;
  private readonly settingsNarrationBtn: HTMLButtonElement;
  private readonly settingsTouchBtn: HTMLButtonElement;
  private readonly resetStep1Btn: HTMLButtonElement;
  private readonly resetConfirmBox: HTMLDivElement;
  private readonly cleanupSettingsModal: () => void;

  private currentPortalTarget: PageId | null = null;
  private lastSpeechText = '';
  private lastSpeechClipKey: string | undefined;
  private toastTimer: number | null = null;
  private touchControlsForced = false;
  private lastRestoredCount = 0;

  constructor(callbacks: GameHudCallbacks) {
    this.callbacks = callbacks;

    this.element = el('div', 'game-hud');
    this.element.hidden = true;

    // ------------------------------------------------------------------
    // TOP ROW
    // ------------------------------------------------------------------
    const topRow = el('div', 'hud-row-top');

    // Top-left: Hand-drawn SVG Rainbow Arc progress meter
    const rainbowCard = el('div', 'hud-rainbow-card');
    rainbowCard.setAttribute('aria-label', 'Rainbow restoration progress');
    const rainbowSvg = this.buildRainbowArcSvg();
    const statsStack = el('div', 'hud-stats-stack');
    this.rainbowCountText = el('span', 'hud-stat-primary', '🌈 0 / 6');
    this.secondaryStatsText = el('span', 'hud-stat-secondary', '⭐ 0 / 12');
    statsStack.append(this.rainbowCountText, this.secondaryStatsText);
    rainbowCard.append(rainbowSvg, statsStack);

    // Top-center: Biome Badge + Back to Hub tab
    const centerCluster = el('div', 'hud-center-cluster');
    this.biomeBadge = el('div', 'hud-biome-badge');
    this.biomeDot = el('span', 'hud-biome-dot');
    this.biomeDot.setAttribute('aria-hidden', 'true');
    this.biomeEmoji = el('span', '', '🌈');
    this.biomeEmoji.setAttribute('aria-hidden', 'true');
    this.biomeNameText = el(
      'span',
      'hud-biome-badge__text',
      'Rainbow Hub Page',
    );
    this.biomeBadge.append(this.biomeDot, this.biomeEmoji, this.biomeNameText);

    this.backToHubBtn = el('button', 'crayon-btn hud-hub-tab');
    this.backToHubBtn.type = 'button';
    this.backToHubBtn.hidden = true;
    this.backToHubBtn.innerHTML =
      '<span aria-hidden="true">🏠</span><span>Rainbow Hub</span>';
    this.backToHubBtn.addEventListener('click', () => {
      this.callbacks.onUiClick?.();
      this.callbacks.onReturnToHub();
    });

    centerCluster.append(this.biomeBadge, this.backToHubBtn);

    // Top-right: Friendly quick icons
    const quickActions = el('div', 'hud-quick-actions');

    const studioBtn = this.makeQuickIconBtn(
      '🎨',
      "Open Emma's Crayon Studio",
      () => this.callbacks.onOpenStudio(),
    );
    const galleryBtn = this.makeQuickIconBtn(
      '🖼️',
      'Open Keepsake Gallery',
      () => this.callbacks.onOpenGallery(),
    );

    this.touchToggleBtn = this.makeQuickIconBtn(
      '🎮',
      'Show or hide on-screen helper buttons',
      () => this.toggleTouchControls(),
    );
    this.touchToggleBtn.setAttribute('aria-pressed', 'false');

    this.narrationBtn = this.makeQuickIconBtn(
      '🗣️',
      'Toggle Read-Aloud narration',
      () => this.callbacks.onToggleNarration(),
    );
    this.narrationBtn.setAttribute('aria-pressed', 'true');

    this.muteBtn = this.makeQuickIconBtn(
      '🔊',
      'Mute or unmute sound and music',
      () => this.callbacks.onToggleMute(),
    );
    this.muteBtn.setAttribute('aria-pressed', 'false');

    const settingsBtn = this.makeQuickIconBtn(
      '⚙️',
      'Open Sketchbook Settings',
      () => this.openSettingsModal(),
    );

    quickActions.append(
      studioBtn,
      galleryBtn,
      this.touchToggleBtn,
      this.narrationBtn,
      this.muteBtn,
      settingsBtn,
    );

    topRow.append(rainbowCard, centerCluster, quickActions);

    // ------------------------------------------------------------------
    // MIDDLE FLOATING STACK (Toast, Portal Pill, NPC Speech Bubble)
    // ------------------------------------------------------------------
    const middleStack = el('div', 'hud-middle-stack');

    this.toastEl = el('div', 'hud-toast animate-pop-in');
    this.toastEl.hidden = true;
    this.toastEl.setAttribute('role', 'status');

    this.portalBtn = el('button', 'crayon-btn hud-portal-pill animate-pop-in');
    this.portalBtn.type = 'button';
    this.portalBtn.hidden = true;
    this.portalBtn.addEventListener('click', () => {
      this.callbacks.onUiClick?.();
      if (this.currentPortalTarget) {
        this.callbacks.onEnterPortal?.(this.currentPortalTarget);
        this.callbacks.onTriggerVirtualAction('paint', true);
        window.setTimeout(() => {
          this.callbacks.onTriggerVirtualAction('paint', false);
        }, 90);
      }
    });

    this.speechBubbleEl = el('div', 'hud-speech-bubble animate-pop-in');
    this.speechBubbleEl.hidden = true;
    this.speechIconEl = el('div', 'hud-speech-icon', '🐾');
    this.speechIconEl.setAttribute('aria-hidden', 'true');
    const speechContent = el('div', 'hud-speech-content');
    this.speechSpeakerEl = el('span', 'hud-speech-speaker', 'Wigglebean');
    this.speechTextEl = el('p', 'hud-speech-text', '');
    speechContent.append(this.speechSpeakerEl, this.speechTextEl);

    const speechReplayBtn = el('button', 'crayon-btn crayon-btn--icon');
    speechReplayBtn.type = 'button';
    speechReplayBtn.textContent = '🔊';
    speechReplayBtn.setAttribute('aria-label', 'Hear this line read aloud');
    speechReplayBtn.addEventListener('click', () => {
      if (this.lastSpeechText) {
        this.callbacks.onSpeakLine?.(this.lastSpeechText, this.lastSpeechClipKey);
      }
    });

    this.speechBubbleEl.append(this.speechIconEl, speechContent, speechReplayBtn);
    middleStack.append(this.toastEl, this.portalBtn, this.speechBubbleEl);

    // ------------------------------------------------------------------
    // BOTTOM ROW: Touch Move Pad | Color-Gift Crayon Pills | Touch Action Pad
    // ------------------------------------------------------------------
    const bottomRow = el('div', 'hud-row-bottom');

    const leftPad = el('div', 'hud-touch-pad');
    leftPad.append(
      this.makeTouchButton('⬅️', 'Left', 'left'),
      this.makeTouchButton('⬇️', 'Roll', 'down'),
      this.makeTouchButton('➡️', 'Right', 'right'),
    );

    this.giftTray = el('div', 'hud-gift-tray');
    this.giftTray.setAttribute('aria-label', 'Unlocked Rainbow Color Gifts');
    this.giftTray.hidden = true;

    for (const giftId of ALL_GIFTS) {
      const color = COLOR_FOR_GIFT[giftId];
      const info = BIOME_STORIES[color].gift;
      const pill = el('button', 'hud-gift-pill');
      pill.type = 'button';
      pill.hidden = true;
      pill.style.setProperty('--gift-color', CrayonPalette.rainbow[color]);
      pill.style.setProperty('--gift-soft', CrayonPalette.rainbowSoft[color]);
      pill.setAttribute('aria-pressed', 'false');
      pill.setAttribute('aria-label', `${info.name} (${info.soundWord})`);

      const iconSpan = el('span', '', info.icon);
      iconSpan.setAttribute('aria-hidden', 'true');
      const labelSpan = el('span', 'hud-gift-pill__label', info.name);
      pill.append(iconSpan, labelSpan);

      pill.addEventListener('click', () => {
        this.callbacks.onUiClick?.();
        this.callbacks.onSelectGift(giftId);
      });

      this.giftButtons.set(giftId, pill);
      this.giftTray.appendChild(pill);
    }

    const rightPad = el('div', 'hud-touch-pad');
    rightPad.append(
      this.makeTouchButton('😄', 'Giggle', 'giggle', 'touch-action-btn--giggle'),
      this.makeTouchButton('🎨', 'Paint', 'paint', 'touch-action-btn--paint'),
      this.makeTouchButton('⬆️', 'Jump', 'jump', 'touch-action-btn--jump'),
    );

    bottomRow.append(leftPad, this.giftTray, rightPad);

    // ------------------------------------------------------------------
    // PARENT / SKETCHBOOK SETTINGS NATIVE <dialog>
    // ------------------------------------------------------------------
    this.settingsDialog = document.createElement('dialog');
    this.settingsDialog.className = 'sketch-modal';
    this.settingsDialog.setAttribute('aria-labelledby', 'sketch-settings-title');

    const modalHeader = el('div', 'sketch-modal__header');
    const modalTitle = el('h1', 'sketch-modal__title', '🖍️ Sketchbook Corner');
    modalTitle.id = 'sketch-settings-title';
    const closeModalBtn = el('button', 'crayon-btn crayon-btn--icon', '✕');
    closeModalBtn.type = 'button';
    closeModalBtn.setAttribute('aria-label', 'Close settings');
    closeModalBtn.autofocus = true;
    closeModalBtn.addEventListener('click', () => {
      void closeDialogSmoothly(this.settingsDialog, 'close');
    });
    modalHeader.append(modalTitle, closeModalBtn);

    const settingsList = el('div', 'settings-list');

    this.settingsMuteBtn = el('button', 'crayon-btn', '🔊 Sound On');
    this.settingsMuteBtn.type = 'button';
    this.settingsMuteBtn.addEventListener('click', () => {
      this.callbacks.onToggleMute();
    });

    this.settingsNarrationBtn = el('button', 'crayon-btn', '🗣️ Read Aloud On');
    this.settingsNarrationBtn.type = 'button';
    this.settingsNarrationBtn.addEventListener('click', () => {
      this.callbacks.onToggleNarration();
    });

    this.settingsTouchBtn = el('button', 'crayon-btn', '🎮 Off');
    this.settingsTouchBtn.type = 'button';
    this.settingsTouchBtn.addEventListener('click', () => {
      this.toggleTouchControls();
    });

    const replayStoryRowBtn = el('button', 'crayon-btn', '📖 Read Story');
    replayStoryRowBtn.type = 'button';
    replayStoryRowBtn.addEventListener('click', () => {
      void closeDialogSmoothly(this.settingsDialog, 'story');
      this.callbacks.onReplayStory?.();
    });

    const titleRowBtn = el('button', 'crayon-btn', '🏡 Cover Page');
    titleRowBtn.type = 'button';
    titleRowBtn.addEventListener('click', () => {
      void closeDialogSmoothly(this.settingsDialog, 'title');
      this.callbacks.onReturnToTitle?.();
    });

    settingsList.append(
      this.makeSettingsRow(
        'Music & Crayon Sounds',
        'Cozy acoustic melodies & playful crayon foley',
        this.settingsMuteBtn,
      ),
      this.makeSettingsRow(
        'Storybook Read-Aloud',
        'Warm voiceover reads story pages & friendly bubbles aloud',
        this.settingsNarrationBtn,
      ),
      this.makeSettingsRow(
        'Big On-Screen Helper Buttons',
        'Show large Jump, Paint, Giggle & arrow buttons for touch or co-play',
        this.settingsTouchBtn,
      ),
    );

    if (this.callbacks.onReplayStory) {
      settingsList.append(
        this.makeSettingsRow(
          'Opening Picture Book',
          'Re-read the Grumble-Smudge sneeze story together anytime',
          replayStoryRowBtn,
        ),
      );
    }

    if (this.callbacks.onReturnToTitle) {
      settingsList.append(
        this.makeSettingsRow(
          'Sketchbook Title Cover',
          'Visit the cover page (your progress stays safely saved)',
          titleRowBtn,
        ),
      );
    }

    // Safe 2-step Parent Reset (keeps Emma's Studio paintings safe!)
    const dangerZone = el('div', 'settings-danger-zone');
    const dangerTop = el('div', 'settings-row');
    dangerTop.style.background = 'transparent';
    dangerTop.style.border = 'none';
    dangerTop.style.padding = '0';

    const dangerLabel = el('div', 'settings-row__label');
    dangerLabel.append(
      el('span', 'settings-row__title', 'Start a Fresh Rainbow Adventure'),
      el(
        'span',
        'settings-row__hint',
        "Resets restored colors & stickers for a brand-new playthrough (keeps Emma's Studio drawings!).",
      ),
    );

    this.resetStep1Btn = el('button', 'crayon-btn', '🔄 Reset Journey');
    this.resetStep1Btn.type = 'button';
    this.resetStep1Btn.addEventListener('click', () => {
      this.resetConfirmBox.hidden = false;
      this.resetStep1Btn.hidden = true;
    });
    dangerTop.append(dangerLabel, this.resetStep1Btn);

    this.resetConfirmBox = el('div', 'sketch-modal__actions');
    this.resetConfirmBox.hidden = true;
    const cancelResetBtn = el('button', 'crayon-btn', 'Keep Our Rainbow');
    cancelResetBtn.type = 'button';
    cancelResetBtn.addEventListener('click', () => {
      this.resetConfirmBox.hidden = true;
      this.resetStep1Btn.hidden = false;
    });
    const confirmResetBtn = el(
      'button',
      'crayon-btn crayon-btn--primary',
      'Yes, Start Fresh!',
    );
    confirmResetBtn.type = 'button';
    confirmResetBtn.addEventListener('click', () => {
      this.resetConfirmBox.hidden = true;
      this.resetStep1Btn.hidden = false;
      void closeDialogSmoothly(this.settingsDialog, 'reset');
      this.callbacks.onRestartJourney();
    });
    this.resetConfirmBox.append(confirmResetBtn, cancelResetBtn);

    dangerZone.append(dangerTop, this.resetConfirmBox);
    settingsList.appendChild(dangerZone);

    this.settingsDialog.append(modalHeader, settingsList);
    this.cleanupSettingsModal = wireSketchModal(this.settingsDialog, {
      lightDismiss: true,
      onClose: () => {
        this.resetConfirmBox.hidden = true;
        this.resetStep1Btn.hidden = false;
      },
    });

    this.element.append(topRow, middleStack, bottomRow, this.settingsDialog);
  }

  public show(): void {
    this.element.hidden = false;
  }

  public hide(): void {
    this.element.hidden = true;
    if (this.settingsDialog.open) {
      this.settingsDialog.close();
    }
  }

  public openSettingsModal(): void {
    this.callbacks.onUiClick?.();
    if (!this.settingsDialog.open) {
      this.settingsDialog.showModal();
    }
  }

  public showToast(
    message: string,
    icon = '✨',
    accentColor: string = CrayonPalette.creaturePink,
  ): void {
    if (this.toastTimer !== null) {
      window.clearTimeout(this.toastTimer);
    }
    this.toastEl.style.setProperty('--toast-accent', accentColor);
    this.toastEl.textContent = `${icon} ${message}`;
    this.toastEl.hidden = false;
    announceForScreenReader(message);

    this.toastTimer = window.setTimeout(() => {
      this.toastEl.hidden = true;
      this.toastTimer = null;
    }, 3600);
  }

  public update(snapshot: GameSnapshot): void {
    const { progress, currentPage } = snapshot;

    // 1. Rainbow Arc bands & celebration pop
    const restoredSet = new Set(progress.restoredColors);
    for (const color of RAINBOW_COLORS) {
      const band = this.rainbowBandPaths.get(color);
      if (!band) continue;
      const lit = restoredSet.has(color);
      band.classList.toggle('is-lit', lit);
      band.classList.toggle('is-asleep', !lit);
      band.setAttribute('stroke', lit ? CrayonPalette.rainbow[color] : '#CFC6B9');
      if (color === 'red') {
        band.style.fill = lit ? CrayonPalette.rainbow.red : '#E6DDD0';
      }
    }

    if (progress.restoredColors.length > this.lastRestoredCount) {
      const newest =
        progress.restoredColors[progress.restoredColors.length - 1];
      if (newest) {
        const story = BIOME_STORIES[newest];
        this.showToast(
          `${story.biomeName} Restored!`,
          story.icon,
          CrayonPalette.rainbow[newest],
        );
      }
    }
    this.lastRestoredCount = progress.restoredColors.length;

    this.rainbowCountText.textContent = `🌈 ${progress.restoredColors.length} / 6`;

    const stickersSummary = `⭐ ${progress.collectedStickers.length}/${KEEPSAKE_STICKERS.length}`;
    if (currentPage !== 'hub' && snapshot.biomeSparklesTotal > 0) {
      this.secondaryStatsText.textContent = `✨ ${snapshot.biomeSparklesFound}/${snapshot.biomeSparklesTotal} · ${stickersSummary}`;
    } else {
      this.secondaryStatsText.textContent = stickersSummary;
    }

    // 2. Biome Badge & Hub Return tab
    const isHub = currentPage === 'hub';
    this.backToHubBtn.hidden = isHub;
    this.biomeNameText.textContent = snapshot.biomeTitle || 'Rainbow Hub Page';

    if (isRainbowColor(currentPage)) {
      this.biomeDot.style.setProperty(
        '--biome-accent',
        CrayonPalette.rainbow[currentPage],
      );
      this.biomeEmoji.textContent = BIOME_STORIES[currentPage].icon;
    } else {
      this.biomeDot.style.setProperty(
        '--biome-accent',
        CrayonPalette.creaturePink,
      );
      this.biomeEmoji.textContent = '🌈';
    }

    // 3. Audio toggles sync (HUD + Settings dialog)
    this.muteBtn.setAttribute('aria-pressed', String(progress.musicMuted));
    this.muteBtn.textContent = progress.musicMuted ? '🔇' : '🔊';
    this.settingsMuteBtn.textContent = progress.musicMuted
      ? '🔇 Muted'
      : '🔊 Sound On';
    this.settingsMuteBtn.setAttribute(
      'aria-pressed',
      String(!progress.musicMuted),
    );

    this.narrationBtn.setAttribute(
      'aria-pressed',
      String(progress.narrationEnabled),
    );
    this.narrationBtn.textContent = progress.narrationEnabled ? '🗣️' : '🤫';
    this.settingsNarrationBtn.textContent = progress.narrationEnabled
      ? '🗣️ Read Aloud On'
      : '🤫 Read Aloud Off';
    this.settingsNarrationBtn.setAttribute(
      'aria-pressed',
      String(progress.narrationEnabled),
    );

    // 4. Portal context button
    if (snapshot.nearPortal) {
      this.currentPortalTarget = snapshot.nearPortal.targetPage;
      const emoji = isRainbowColor(snapshot.nearPortal.targetPage)
        ? BIOME_STORIES[snapshot.nearPortal.targetPage].icon
        : '🏠';
      this.portalBtn.textContent = `${emoji} ${snapshot.nearPortal.label}`;
      this.portalBtn.hidden = false;
    } else {
      this.currentPortalTarget = null;
      this.portalBtn.hidden = true;
    }

    // 5. Friendly NPC Speech Bubble
    if (snapshot.speechBubble && snapshot.speechBubble.remainingSeconds > 0) {
      const bubble = snapshot.speechBubble;
      this.speechBubbleEl.style.setProperty('--bubble-color', bubble.color);
      this.speechIconEl.textContent = bubble.icon ?? '🐾';
      this.speechSpeakerEl.textContent = bubble.speakerName;
      this.speechTextEl.textContent = bubble.text;
      this.speechBubbleEl.hidden = false;

      if (this.lastSpeechText !== bubble.text) {
        this.lastSpeechText = bubble.text;
        const explicitKey = (bubble as { clipKey?: string }).clipKey;
        this.lastSpeechClipKey =
          explicitKey ?? this.findClipKeyForText(bubble.text);
        announceForScreenReader(`${bubble.speakerName} says: ${bubble.text}`);
      }
    } else {
      this.speechBubbleEl.hidden = true;
    }

    // 6. Unlocked Color-Gift Crayon Pills
    // A gift is available if its color is restored, OR if it is the current biome's gift, OR if currently active!
    const unlockedGifts = new Set<ColorGiftId>();
    for (const color of progress.restoredColors) {
      unlockedGifts.add(GIFT_FOR_COLOR[color]);
    }
    if (isRainbowColor(currentPage)) {
      unlockedGifts.add(GIFT_FOR_COLOR[currentPage]);
    }
    if (snapshot.activeGift) {
      unlockedGifts.add(snapshot.activeGift);
    }

    let visibleCount = 0;
    for (const giftId of ALL_GIFTS) {
      const btn = this.giftButtons.get(giftId);
      if (!btn) continue;
      const unlocked = unlockedGifts.has(giftId);
      btn.hidden = !unlocked;
      if (unlocked) {
        visibleCount += 1;
        btn.setAttribute(
          'aria-pressed',
          String(snapshot.activeGift === giftId),
        );
      }
    }
    this.giftTray.hidden = visibleCount === 0;
  }

  private toggleTouchControls(): void {
    this.touchControlsForced = !this.touchControlsForced;
    this.element.classList.toggle('is-touch-visible', this.touchControlsForced);
    this.touchToggleBtn.setAttribute(
      'aria-pressed',
      String(this.touchControlsForced),
    );
    this.settingsTouchBtn.textContent = this.touchControlsForced
      ? '🎮 Visible'
      : '🎮 Auto (Touch)';
    this.settingsTouchBtn.setAttribute(
      'aria-pressed',
      String(this.touchControlsForced),
    );
  }

  private buildRainbowArcSvg(): SVGSVGElement {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'hud-rainbow-svg');
    svg.setAttribute('viewBox', '0 0 84 48');
    svg.setAttribute('aria-hidden', 'true');

    // Exactly 6 bands: 5 outer arches wrapping Emma's fiery red inner dome core!
    const orderedOuterToInner: readonly RainbowColor[] = [
      'violet',
      'blue',
      'green',
      'yellow',
      'orange',
      'red',
    ];

    orderedOuterToInner.forEach((color, idx) => {
      const radius = 36 - idx * 5.4;
      const path = document.createElementNS(
        'http://www.w3.org/2000/svg',
        'path',
      );
      const cx = 42;
      const cy = 43;
      const d =
        color === 'red'
          ? `M ${cx - radius} ${cy} A ${radius} ${radius} 0 0 1 ${cx + radius} ${cy} Z`
          : `M ${cx - radius} ${cy} A ${radius} ${radius} 0 0 1 ${cx + radius} ${cy}`;
      path.setAttribute('d', d);
      path.setAttribute('stroke-width', color === 'red' ? '2.5' : '4.3');
      path.setAttribute('class', 'hud-rainbow-band is-asleep');
      path.setAttribute('stroke', '#CFC6B9');
      if (color === 'red') {
        path.setAttribute('fill', '#E6DDD0');
      }
      this.rainbowBandPaths.set(color, path);
      svg.appendChild(path);
    });

    return svg;
  }

  private makeQuickIconBtn(
    glyph: string,
    label: string,
    onClick: () => void,
  ): HTMLButtonElement {
    const btn = el('button', 'crayon-btn hud-icon-btn', glyph);
    btn.type = 'button';
    btn.setAttribute('aria-label', label);
    btn.addEventListener('click', () => {
      this.callbacks.onUiClick?.();
      onClick();
    });
    return btn;
  }

  private makeTouchButton(
    glyph: string,
    caption: string,
    action: UiVirtualAction,
    extraClass = '',
  ): HTMLButtonElement {
    const btn = el(
      'button',
      `touch-action-btn${extraClass ? ` ${extraClass}` : ''}`,
    );
    btn.type = 'button';
    btn.setAttribute('aria-label', caption);
    btn.innerHTML = `<div aria-hidden="true">${glyph}</div><span>${caption}</span>`;

    const press = (event: PointerEvent): void => {
      event.preventDefault();
      if (btn.setPointerCapture) {
        try {
          btn.setPointerCapture(event.pointerId);
        } catch {
          // ignore
        }
      }
      btn.classList.add('is-pressed');
      this.callbacks.onTriggerVirtualAction(action, true);
    };

    const release = (event: PointerEvent): void => {
      event.preventDefault();
      btn.classList.remove('is-pressed');
      this.callbacks.onTriggerVirtualAction(action, false);
    };

    btn.addEventListener('pointerdown', press);
    btn.addEventListener('pointerup', release);
    btn.addEventListener('pointercancel', release);
    btn.addEventListener('lostpointercapture', () => {
      btn.classList.remove('is-pressed');
      this.callbacks.onTriggerVirtualAction(action, false);
    });

    return btn;
  }

  private makeSettingsRow(
    title: string,
    hint: string,
    control: HTMLElement,
  ): HTMLDivElement {
    const row = el('div', 'settings-row');
    const labelCol = el('div', 'settings-row__label');
    labelCol.append(
      el('span', 'settings-row__title', title),
      el('span', 'settings-row__hint', hint),
    );
    row.append(labelCol, control);
    return row;
  }

  private findClipKeyForText(text: string): string | undefined {
    const trimmed = text.trim();
    for (const entry of Object.values(ALL_NARRATION_CLIPS)) {
      if (entry.text === trimmed) {
        return entry.clipKey;
      }
    }
    return undefined;
  }

  public destroy(): void {
    if (this.toastTimer !== null) {
      window.clearTimeout(this.toastTimer);
    }
    this.cleanupSettingsModal();
    this.element.remove();
  }
}
