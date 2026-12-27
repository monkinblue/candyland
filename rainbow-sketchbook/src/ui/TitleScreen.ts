import {
  CrayonPalette,
  RAINBOW_COLORS,
  type SaveProgress,
} from '../types/game';
import {
  HERO_PROFILE,
  STUDIO_AND_GALLERY_COPY,
  TITLE_NARRATION_LINE,
} from '../data/storyData';
import { addWashiTapeCorners, el } from './dialogUtils';

export interface TitleScreenCallbacks {
  onStartPlay: () => void;
  onOpenStudio: () => void;
  onOpenGallery: () => void;
  onToggleMute: () => void;
  onToggleNarration: () => void;
  onReplayStory?: () => void;
  onSpeakLine?: (text: string, clipKey?: string) => void;
  onUiClick?: () => void;
}

const COVER_ASSET = '/rainbow-sketchbook/assets/art/title-cover.png';

const FLOATING_MOTES: ReadonlyArray<{
  glyph: string;
  left: string;
  top: string;
  dur: string;
  delay: string;
}> = [
  { glyph: '✦', left: '7%', top: '26%', dur: '6.4s', delay: '0s' },
  { glyph: '★', left: '91%', top: '31%', dur: '7.2s', delay: '-1.5s' },
  { glyph: '❀', left: '12%', top: '64%', dur: '8.0s', delay: '-2.8s' },
  { glyph: '✦', left: '86%', top: '62%', dur: '6.8s', delay: '-0.9s' },
  { glyph: '♡', left: '21%', top: '19%', dur: '7.6s', delay: '-3.4s' },
];

/**
 * Full-bleed animated sketchbook cover featuring Emma's living crayon art,
 * taped hand-drawn title plaque, giant 4-to-7-year-old tactile buttons, and
 * friendly Sound + Read-Aloud controls.
 */
export class TitleScreen {
  public readonly element: HTMLElement;

  private readonly callbacks: TitleScreenCallbacks;
  private readonly playBtn: HTMLButtonElement;
  private readonly playLabelSpan: HTMLSpanElement;
  private readonly playEmojiSpan: HTMLSpanElement;
  private readonly replayStoryBtn: HTMLButtonElement;
  private readonly muteBtn: HTMLButtonElement;
  private readonly narrationBtn: HTMLButtonElement;
  private readonly progressRibbon: HTMLDivElement;
  private readonly progressText: HTMLSpanElement;
  private readonly progressDots: Map<string, HTMLSpanElement> = new Map();

  private hasSpokenWelcome = false;
  private latestProgress: SaveProgress | null = null;

  constructor(callbacks: TitleScreenCallbacks) {
    this.callbacks = callbacks;

    this.element = el('section', 'ui-screen title-screen');
    this.element.setAttribute('aria-label', "Emma's Rainbow Sketchbook cover");

    // 1. Full-bleed oil-pastel cover plate with graceful fallback
    const backdrop = el('div', 'title-screen__backdrop');
    const coverImg = document.createElement('img');
    coverImg.className = 'title-screen__cover-img';
    coverImg.src = COVER_ASSET;
    coverImg.alt =
      'Wigglebean standing happily on a terracotta crayon hill beneath Emma’s glowing oil-pastel rainbow and spiral sun';
    coverImg.decoding = 'async';
    coverImg.setAttribute('fetchpriority', 'high');
    coverImg.addEventListener('load', () => {
      coverImg.classList.add('is-loaded');
    });
    coverImg.addEventListener('error', () => {
      // Fallback cream paper + procedural rainbow backdrop stays warm & intact
      coverImg.style.display = 'none';
    });
    if (coverImg.complete && coverImg.naturalWidth > 0) {
      coverImg.classList.add('is-loaded');
    }
    backdrop.appendChild(coverImg);
    this.element.appendChild(backdrop);

    const vignette = el('div', 'title-screen__vignette');
    vignette.setAttribute('aria-hidden', 'true');
    this.element.appendChild(vignette);

    // Subtle floating crayon sparkles (opted-in under prefers-reduced-motion: no-preference)
    const sparklesLayer = el('div', 'title-screen__sparkles');
    sparklesLayer.setAttribute('aria-hidden', 'true');
    for (const mote of FLOATING_MOTES) {
      const span = el('span', 'title-mote', mote.glyph);
      span.style.left = mote.left;
      span.style.top = mote.top;
      span.style.setProperty('--mote-dur', mote.dur);
      span.style.setProperty('--mote-delay', mote.delay);
      span.style.color =
        mote.glyph === '♡'
          ? CrayonPalette.creaturePink
          : mote.glyph === '❀'
            ? CrayonPalette.terracotta
            : CrayonPalette.sunGold;
      sparklesLayer.appendChild(span);
    }
    this.element.appendChild(sparklesLayer);

    // 2. Topbar with top-left All Games back link + progress ribbon & top-right audio toggles
    const topbar = el('header', 'title-screen__topbar');

    const topLeft = el('div', 'title-screen__left');
    const allGamesLink = document.createElement('a');
    allGamesLink.href = '/';
    allGamesLink.className = 'crayon-btn crayon-btn--cream title-all-games-btn';
    allGamesLink.setAttribute('aria-label', "Back to Emma's Game World");
    allGamesLink.innerHTML = '<span aria-hidden="true">🏠</span><span>All Games</span>';

    this.progressRibbon = el('div', 'title-progress-ribbon');
    this.progressRibbon.hidden = true;
    const dotsWrap = el('span', 'title-progress-dots');
    dotsWrap.setAttribute('aria-hidden', 'true');
    for (const color of RAINBOW_COLORS) {
      const dot = el('span', 'title-progress-dot');
      dot.style.setProperty('--dot-color', CrayonPalette.rainbow[color]);
      this.progressDots.set(color, dot);
      dotsWrap.appendChild(dot);
    }
    this.progressText = el('span', '', '0 / 6 Colors');
    this.progressRibbon.append(dotsWrap, this.progressText);
    topLeft.append(allGamesLink, this.progressRibbon);

    const toggles = el('div', 'title-screen__toggles');

    this.narrationBtn = el('button', 'crayon-btn crayon-btn--icon');
    this.narrationBtn.type = 'button';
    this.narrationBtn.setAttribute('aria-label', 'Toggle Read-Aloud narration');
    this.narrationBtn.setAttribute('aria-pressed', 'true');
    this.narrationBtn.textContent = '📖';
    this.narrationBtn.addEventListener('click', () => {
      this.callbacks.onUiClick?.();
      this.callbacks.onToggleNarration();
    });

    this.muteBtn = el('button', 'crayon-btn crayon-btn--icon');
    this.muteBtn.type = 'button';
    this.muteBtn.setAttribute('aria-label', 'Toggle Sound and Music');
    this.muteBtn.setAttribute('aria-pressed', 'false');
    this.muteBtn.textContent = '🔊';
    this.muteBtn.addEventListener('click', () => {
      this.callbacks.onUiClick?.();
      this.callbacks.onToggleMute();
    });

    toggles.append(this.narrationBtn, this.muteBtn);
    topbar.append(topLeft, toggles);
    this.element.appendChild(topbar);

    // 3. Compact taped crayon title plaque positioned cleanly in upper sky
    const plaqueWrap = el('div', 'title-screen__plaque-wrap');
    const plaque = el('div', 'title-plaque animate-pop-in');
    addWashiTapeCorners(plaque, 'pink', ['tl', 'tr']);

    const eyebrow = el(
      'div',
      'title-plaque__eyebrow',
      `${HERO_PROFILE.icon} Starring ${HERO_PROFILE.name}!`,
    );

    const heading = el('h2', 'title-plaque__heading');
    heading.append(
      el('span', 'title-word-emma', "Emma's "),
      el('span', 'title-word-rainbow', 'Rainbow '),
      el('span', 'title-word-sketchbook', 'Sketchbook'),
    );

    const underline = document.createElementNS(
      'http://www.w3.org/2000/svg',
      'svg',
    );
    underline.setAttribute('class', 'title-plaque__underline');
    underline.setAttribute('viewBox', '0 0 280 18');
    underline.setAttribute('aria-hidden', 'true');
    underline.innerHTML = `
      <path d="M8 11 Q 72 3, 140 10 T 272 9" fill="none" stroke="${CrayonPalette.creaturePink}" stroke-width="5" stroke-linecap="round" opacity="0.88" />
      <path d="M18 14 Q 90 8, 165 13 T 264 12" fill="none" stroke="${CrayonPalette.sunGold}" stroke-width="3" stroke-linecap="round" opacity="0.78" />
    `;

    const speakTitleBtn = el('button', 'crayon-btn title-plaque__speak-btn', '🔊');
    speakTitleBtn.type = 'button';
    speakTitleBtn.setAttribute('aria-label', 'Hear welcome greeting aloud');
    speakTitleBtn.addEventListener('click', () => {
      this.hasSpokenWelcome = true;
      this.callbacks.onSpeakLine?.(
        TITLE_NARRATION_LINE.text,
        TITLE_NARRATION_LINE.clipKey,
      );
    });

    plaque.append(eyebrow, heading, underline, speakTitleBtn);
    plaqueWrap.appendChild(plaque);

    this.element.appendChild(plaqueWrap);

    // 4. Giant tactile bottom action dock
    const dock = el('nav', 'title-screen__dock');
    dock.setAttribute('aria-label', 'Sketchbook main actions');

    const primaryRow = el('div', 'title-actions-primary');

    this.playBtn = el('button', 'crayon-btn title-btn-play animate-wiggle');
    this.playBtn.type = 'button';
    this.playEmojiSpan = el(
      'span',
      'crayon-btn__emoji',
      STUDIO_AND_GALLERY_COPY.buttons.play.icon,
    );
    this.playEmojiSpan.setAttribute('aria-hidden', 'true');
    this.playLabelSpan = el(
      'span',
      '',
      STUDIO_AND_GALLERY_COPY.buttons.play.label,
    );
    this.playBtn.append(this.playEmojiSpan, this.playLabelSpan);
    this.playBtn.addEventListener('click', () => {
      this.callbacks.onUiClick?.();
      this.callbacks.onStartPlay();
    });

    const studioBtn = el('button', 'crayon-btn title-btn-studio');
    studioBtn.type = 'button';
    const studioEmoji = el(
      'span',
      'crayon-btn__emoji',
      STUDIO_AND_GALLERY_COPY.buttons.studio.icon,
    );
    studioEmoji.setAttribute('aria-hidden', 'true');
    studioBtn.append(
      studioEmoji,
      el('span', '', "Emma's Crayon Studio"),
    );
    studioBtn.addEventListener('click', () => {
      this.callbacks.onUiClick?.();
      this.callbacks.onOpenStudio();
    });

    const galleryBtn = el('button', 'crayon-btn title-btn-gallery');
    galleryBtn.type = 'button';
    const galleryEmoji = el(
      'span',
      'crayon-btn__emoji',
      STUDIO_AND_GALLERY_COPY.buttons.gallery.icon,
    );
    galleryEmoji.setAttribute('aria-hidden', 'true');
    galleryBtn.append(
      galleryEmoji,
      el('span', '', STUDIO_AND_GALLERY_COPY.buttons.gallery.label),
    );
    galleryBtn.addEventListener('click', () => {
      this.callbacks.onUiClick?.();
      this.callbacks.onOpenGallery();
    });

    this.replayStoryBtn = el('button', 'crayon-btn title-btn-story');
    this.replayStoryBtn.type = 'button';
    this.replayStoryBtn.hidden = true;
    const storyEmoji = el(
      'span',
      'crayon-btn__emoji',
      STUDIO_AND_GALLERY_COPY.buttons.storyReplay.icon,
    );
    storyEmoji.setAttribute('aria-hidden', 'true');
    this.replayStoryBtn.append(
      storyEmoji,
      el('span', '', STUDIO_AND_GALLERY_COPY.buttons.storyReplay.label),
    );
    this.replayStoryBtn.addEventListener('click', () => {
      this.callbacks.onUiClick?.();
      this.callbacks.onReplayStory?.();
    });

    primaryRow.append(this.playBtn, studioBtn, galleryBtn, this.replayStoryBtn);
    dock.appendChild(primaryRow);
    this.element.appendChild(dock);
  }

  public show(progress: SaveProgress): void {
    this.latestProgress = progress;
    this.update(progress);
    const wasHidden = this.element.hidden;
    this.element.hidden = false;

    if (wasHidden) {
      window.requestAnimationFrame(() => {
        this.playBtn.focus({ preventScroll: true });
      });

      // Only auto-speak welcome once the browser has received a user gesture
      // so autoplay policy never rejects or poisons `narration-title.mp3`!
      const userActivated = Boolean(
        (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } })
          .userActivation?.hasBeenActive,
      );
      if (
        userActivated &&
        !this.hasSpokenWelcome &&
        progress.narrationEnabled &&
        !progress.musicMuted
      ) {
        this.hasSpokenWelcome = true;
        this.callbacks.onSpeakLine?.(
          TITLE_NARRATION_LINE.text,
          TITLE_NARRATION_LINE.clipKey,
        );
      }
    }
  }

  public hide(): void {
    this.element.hidden = true;
  }

  public update(progress: SaveProgress): void {
    this.latestProgress = progress;
    const hasProgress = Boolean(
      progress.seenOpeningStory ||
        progress.restoredColors.length > 0 ||
        progress.collectedSparkles.length > 0 ||
        progress.collectedStickers.length > 0 ||
        progress.finaleCompleted,
    );

    this.playEmojiSpan.textContent = hasProgress
      ? STUDIO_AND_GALLERY_COPY.buttons.continue.icon
      : STUDIO_AND_GALLERY_COPY.buttons.play.icon;
    this.playLabelSpan.textContent = hasProgress
      ? 'Continue Adventure'
      : STUDIO_AND_GALLERY_COPY.buttons.play.label;

    this.replayStoryBtn.hidden = !hasProgress || !this.callbacks.onReplayStory;

    // Update rainbow progress dots
    const restoredCount = progress.restoredColors.length;
    this.progressRibbon.hidden = !hasProgress;
    for (const color of RAINBOW_COLORS) {
      const dot = this.progressDots.get(color);
      if (dot) {
        dot.classList.toggle('is-restored', progress.restoredColors.includes(color));
      }
    }
    const stickerNote =
      progress.collectedStickers.length > 0
        ? ` · ⭐ ${progress.collectedStickers.length}/12`
        : '';
    this.progressText.textContent = progress.finaleCompleted
      ? `🌈 Rainbow Complete!${stickerNote}`
      : `🌈 ${restoredCount}/6 Colors${stickerNote}`;

    // Sync audio toggles
    this.muteBtn.setAttribute('aria-pressed', String(progress.musicMuted));
    this.muteBtn.textContent = progress.musicMuted ? '🔇' : '🔊';
    this.muteBtn.setAttribute(
      'aria-label',
      progress.musicMuted ? 'Unmute Sound and Music' : 'Mute Sound and Music',
    );

    this.narrationBtn.setAttribute(
      'aria-pressed',
      String(progress.narrationEnabled),
    );
    this.narrationBtn.textContent = progress.narrationEnabled ? '🗣️' : '🤫';
    this.narrationBtn.setAttribute(
      'aria-label',
      progress.narrationEnabled
        ? 'Read-Aloud Narration On (tap to pause)'
        : 'Read-Aloud Narration Off (tap to turn on)',
    );
  }

  public speakWelcomeIfReady(): void {
    const progress = this.latestProgress;
    if (
      this.element.hidden ||
      this.hasSpokenWelcome ||
      !progress ||
      !progress.narrationEnabled ||
      progress.musicMuted
    ) {
      return;
    }
    this.hasSpokenWelcome = true;
    this.callbacks.onSpeakLine?.(
      TITLE_NARRATION_LINE.text,
      TITLE_NARRATION_LINE.clipKey,
    );
  }

  public destroy(): void {
    this.element.remove();
  }
}
