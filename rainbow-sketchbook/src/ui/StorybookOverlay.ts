import { CrayonPalette } from '../types/game';
import {
  EMMA_DEDICATION,
  GRUMBLE_SMUDGE_PROFILE,
  type StorySpreadPage,
} from '../data/storyData';
import {
  addWashiTapeCorners,
  announceForScreenReader,
  el,
} from './dialogUtils';

export interface StorybookOverlayCallbacks {
  onAdvanceStory: () => void;
  onSpeakLine?: (text: string, clipKey?: string) => void;
  onStopSpeaking?: () => void;
  onPageTurnSfx?: () => void;
  onSneezeSfx?: () => void;
  onHugSfx?: () => void;
  onClose?: () => void;
}

/**
 * Splits prose into warm reading chunks (sentences/clauses) so we can softly
 * highlight phrases while read-aloud narration plays.
 */
function splitIntoPhrases(text: string): string[] {
  const parts = text.match(/[^.!?—]+[.!?—]*\s*/g);
  if (!parts || parts.length === 0) return [text];
  return parts.map((p) => p.trim()).filter(Boolean);
}

/**
 * Interactive physical picture-book spread viewer with high-res oil-pastel
 * plates, warm large Fredoka/Patrick Hand prose, Read-Aloud speaker control,
 * and giant crayon page-turn navigation (Space / Enter / Arrows / Click / Tap).
 */
export class StorybookOverlay {
  public readonly element: HTMLElement;

  private readonly callbacks: StorybookOverlayCallbacks;
  private readonly bookCard: HTMLElement;
  private readonly plateImg: HTMLImageElement;
  private readonly plateFallback: HTMLDivElement;
  private readonly chapterPill: HTMLSpanElement;
  private readonly titleEl: HTMLHeadingElement;
  private readonly proseEl: HTMLParagraphElement;
  private readonly dedicationBox: HTMLDivElement;
  private readonly tipEl: HTMLDivElement;
  private readonly readBtn: HTMLButtonElement;
  private readonly sneezeBtn: HTMLButtonElement;
  private readonly prevBtn: HTMLButtonElement;
  private readonly nextBtn: HTMLButtonElement;
  private readonly nextBtnLabel: HTMLSpanElement;
  private readonly dotsContainer: HTMLDivElement;
  private readonly closeBtn: HTMLButtonElement;

  private pages: readonly StorySpreadPage[] = [];
  private currentIndex = 0;
  private narrationEnabled = true;
  private musicMuted = false;
  private onCompleteHandler: (() => void) | null = null;
  private phraseTimers: number[] = [];

  constructor(callbacks: StorybookOverlayCallbacks) {
    this.callbacks = callbacks;

    this.element = el('section', 'ui-screen storybook-overlay');
    this.element.setAttribute('aria-label', 'Interactive Storybook');
    this.element.hidden = true;

    this.bookCard = el('article', 'storybook-book animate-pop-in');

    // Left physical page: high-res oil-pastel plate framed in washi tape
    const leftPage = el('div', 'storybook-page-left');
    const plateFrame = el('div', 'storybook-plate-frame');
    addWashiTapeCorners(plateFrame, 'gold', ['tl', 'br']);

    this.plateFallback = el('div', 'storybook-plate-fallback', '🌈');
    this.plateFallback.setAttribute('aria-hidden', 'true');

    this.plateImg = document.createElement('img');
    this.plateImg.className = 'storybook-plate-img';
    this.plateImg.decoding = 'async';
    this.plateImg.addEventListener('load', () => {
      this.plateImg.style.opacity = '1';
      this.plateFallback.hidden = true;
    });
    this.plateImg.addEventListener('error', () => {
      this.plateImg.style.opacity = '0';
      this.plateFallback.hidden = false;
    });
    this.plateImg.addEventListener('click', () => {
      const page = this.pages[this.currentIndex];
      if (page?.id === 'opening-2') {
        this.triggerSneezeClip();
      }
    });

    const plateClip = el('div', 'storybook-plate-clip');
    plateClip.append(this.plateFallback, this.plateImg);
    plateFrame.appendChild(plateClip);
    leftPage.appendChild(plateFrame);

    // Right physical page: storybook heading, warm hand-lettered text & giant controls
    const rightPage = el('div', 'storybook-page-right');

    const header = el('div', 'storybook-header');
    const titleStack = el('div');
    this.chapterPill = el('span', 'storybook-chapter-pill', '📖 Page 1');
    this.titleEl = el('h2', 'storybook-title', 'Once Upon a Crayon Page...');
    titleStack.append(this.chapterPill, this.titleEl);

    this.closeBtn = el('button', 'crayon-btn crayon-btn--icon');
    this.closeBtn.type = 'button';
    this.closeBtn.textContent = '✕';
    this.closeBtn.setAttribute('aria-label', 'Close storybook and play');
    this.closeBtn.addEventListener('click', () => {
      this.finishSequence();
    });

    header.append(titleStack, this.closeBtn);

    const body = el('div', 'storybook-body');
    this.proseEl = el('p', 'storybook-prose');

    // Heartfelt Emma Dedication box surfaced right on Finale Page 3 (`finale-3`)
    this.dedicationBox = el('div', 'storybook-dedication-box');
    this.dedicationBox.hidden = true;
    const dedQuote = el('p', '', `💖 “${EMMA_DEDICATION.text}”`);
    const dedReadBtn = el('button', 'crayon-btn storybook-extra-btn');
    dedReadBtn.type = 'button';
    dedReadBtn.innerHTML =
      '<span aria-hidden="true">🔊</span><span>Hear Emma’s Dedication</span>';
    dedReadBtn.addEventListener('click', () => {
      this.callbacks.onSpeakLine?.(
        EMMA_DEDICATION.text,
        'narration-dedication',
      );
    });
    this.dedicationBox.append(dedQuote, dedReadBtn);

    this.tipEl = el('div', 'storybook-tip');
    body.append(this.proseEl, this.dedicationBox, this.tipEl);

    const footer = el('div', 'storybook-footer');
    this.dotsContainer = el('div', 'storybook-dots');
    this.dotsContainer.setAttribute('aria-label', 'Storybook pages');

    const controls = el('div', 'storybook-controls');

    this.readBtn = el('button', 'crayon-btn storybook-read-btn');
    this.readBtn.type = 'button';
    this.readBtn.innerHTML =
      '<span class="crayon-btn__emoji" aria-hidden="true">🔊</span><span>Read Aloud</span>';
    this.readBtn.addEventListener('click', () => {
      this.speakCurrentPage(true);
    });

    this.sneezeBtn = el('button', 'crayon-btn storybook-extra-btn');
    this.sneezeBtn.type = 'button';
    this.sneezeBtn.hidden = true;
    this.sneezeBtn.innerHTML =
      '<span class="crayon-btn__emoji" aria-hidden="true">💨</span><span>Hear the Sneeze!</span>';
    this.sneezeBtn.addEventListener('click', () => {
      this.triggerSneezeClip();
    });

    const navGroup = el('div', 'storybook-nav-group');

    this.prevBtn = el('button', 'crayon-btn crayon-btn--icon');
    this.prevBtn.type = 'button';
    this.prevBtn.textContent = '⬅️';
    this.prevBtn.setAttribute('aria-label', 'Previous storybook page');
    this.prevBtn.addEventListener('click', () => {
      this.goPrevious();
    });

    this.nextBtn = el('button', 'crayon-btn storybook-next-btn');
    this.nextBtn.type = 'button';
    this.nextBtnLabel = el('span', '', 'Turn Page');
    const arrowSpan = el('span', 'crayon-btn__emoji', '🖍️➡️');
    arrowSpan.setAttribute('aria-hidden', 'true');
    this.nextBtn.append(this.nextBtnLabel, arrowSpan);
    this.nextBtn.addEventListener('click', () => {
      this.goNext();
    });

    navGroup.append(this.prevBtn, this.nextBtn);
    controls.append(this.readBtn, this.sneezeBtn, navGroup);

    footer.append(this.dotsContainer, controls);
    rightPage.append(header, body, footer);

    this.bookCard.append(leftPage, rightPage);
    this.element.appendChild(this.bookCard);

    window.addEventListener('keydown', this.handleKeyDown);
  }

  public setAudioPreferences(narrationEnabled: boolean, musicMuted: boolean): void {
    this.narrationEnabled = narrationEnabled;
    this.musicMuted = musicMuted;
  }

  public isOpen(): boolean {
    return !this.element.hidden;
  }

  public openPages(
    pages: readonly StorySpreadPage[],
    options: {
      startIndex?: number;
      accentColor?: string;
      accentSoft?: string;
      onComplete?: () => void;
    } = {},
  ): void {
    if (pages.length === 0) return;

    this.pages = pages;
    this.currentIndex = Math.max(
      0,
      Math.min(pages.length - 1, options.startIndex ?? 0),
    );
    this.onCompleteHandler = options.onComplete ?? null;

    this.bookCard.style.setProperty(
      '--story-accent',
      options.accentColor ?? CrayonPalette.creaturePink,
    );
    this.bookCard.style.setProperty(
      '--story-accent-soft',
      options.accentSoft ?? CrayonPalette.rainbowSoft.yellow,
    );

    this.element.hidden = false;
    this.renderCurrentPage(false);

    window.requestAnimationFrame(() => {
      this.nextBtn.focus({ preventScroll: true });
    });
  }

  public hide(): void {
    this.clearPhraseTimers();
    this.callbacks.onStopSpeaking?.();
    this.element.hidden = true;
  }

  /**
   * Advances to the next page, or completes the sequence if on the last page.
   * Returns `true` if turned to another page, `false` if sequence finished.
   */
  public goNext(): boolean {
    if (this.element.hidden || this.pages.length === 0) return false;

    const currentPage = this.pages[this.currentIndex];
    if (currentPage?.id === 'finale-1') {
      this.callbacks.onHugSfx?.();
    }
    this.callbacks.onPageTurnSfx?.();
    if (this.currentIndex < this.pages.length - 1) {
      this.currentIndex += 1;
      this.renderCurrentPage(true);
      return true;
    }

    this.finishSequence();
    return false;
  }

  public goPrevious(): boolean {
    if (this.element.hidden || this.currentIndex <= 0) return false;
    this.callbacks.onPageTurnSfx?.();
    this.currentIndex -= 1;
    this.renderCurrentPage(true);
    return true;
  }

  private finishSequence(): void {
    this.clearPhraseTimers();
    this.callbacks.onStopSpeaking?.();
    const completeCb = this.onCompleteHandler;
    this.onCompleteHandler = null;
    this.element.hidden = true;
    completeCb?.();
    this.callbacks.onAdvanceStory();
    this.callbacks.onClose?.();
  }

  private renderCurrentPage(animateTurn: boolean): void {
    const page = this.pages[this.currentIndex];
    if (!page) return;

    this.clearPhraseTimers();

    if (animateTurn) {
      this.bookCard.classList.remove('is-turning');
      void this.bookCard.offsetWidth;
      this.bookCard.classList.add('is-turning');
    }

    // Illustration with portrait handling for Emma's creature drawing
    this.plateFallback.textContent = page.icon;
    this.plateFallback.hidden = false;
    this.plateImg.style.opacity = '0';
    this.plateImg.classList.toggle(
      'is-portrait',
      page.illustrationAsset.includes('emma-original-creature'),
    );
    this.plateImg.alt = `${page.title} storybook illustration`;
    this.plateImg.src = page.illustrationAsset;
    if (this.plateImg.complete && this.plateImg.naturalWidth > 0) {
      this.plateImg.style.opacity = '1';
      this.plateFallback.hidden = true;
    }

    // Heading & page number badge
    const total = this.pages.length;
    this.chapterPill.textContent =
      total > 1
        ? `${page.icon} Page ${this.currentIndex + 1} of ${total}`
        : `${page.icon} Storybook Page`;
    this.titleEl.textContent = page.title;

    // Warm sentence/phrase rendering
    this.proseEl.innerHTML = '';
    const phrases = splitIntoPhrases(page.text);
    const spans: HTMLSpanElement[] = [];
    for (let i = 0; i < phrases.length; i += 1) {
      const span = el('span', 'storybook-phrase', phrases[i]);
      spans.push(span);
      this.proseEl.appendChild(span);
      if (i < phrases.length - 1) {
        this.proseEl.appendChild(document.createTextNode(' '));
      }
    }

    // Special interactive story moments: Opening Sneeze & Finale Dedication
    this.sneezeBtn.hidden = page.id !== 'opening-2';
    this.plateImg.style.cursor = page.id === 'opening-2' ? 'pointer' : 'default';
    this.dedicationBox.hidden = page.id !== 'finale-3';

    // Read-aloud tip
    if (page.readAloudTip) {
      this.tipEl.hidden = false;
      this.tipEl.textContent = `💛 Storytime Tip: ${page.readAloudTip}`;
    } else {
      this.tipEl.hidden = true;
    }

    // Prev / Next controls
    const isFirst = this.currentIndex === 0;
    const isLast = this.currentIndex === this.pages.length - 1;
    this.prevBtn.hidden = isFirst;

    const isHugPrompt = page.id === 'finale-1';
    this.nextBtn.classList.toggle('storybook-next-btn--hug', isHugPrompt);

    if (page.interactivePrompt) {
      this.nextBtnLabel.textContent = page.interactivePrompt;
    } else if (isLast) {
      this.nextBtnLabel.textContent = 'Let’s Play!';
    } else {
      this.nextBtnLabel.textContent = 'Turn Page';
    }

    // Page indicator beads
    this.dotsContainer.innerHTML = '';
    this.dotsContainer.hidden = total <= 1;
    for (let i = 0; i < total; i += 1) {
      const dot = el(
        'button',
        `storybook-dot${i === this.currentIndex ? ' is-active' : ''}`,
      );
      dot.type = 'button';
      dot.setAttribute('aria-label', `Go to page ${i + 1} of ${total}`);
      dot.setAttribute('aria-current', i === this.currentIndex ? 'step' : 'false');
      dot.addEventListener('click', () => {
        if (i !== this.currentIndex) {
          this.callbacks.onPageTurnSfx?.();
          this.currentIndex = i;
          this.renderCurrentPage(true);
        }
      });
      this.dotsContainer.appendChild(dot);
    }

    announceForScreenReader(`${page.title}. ${page.text}`);
    this.startPhraseWarmth(spans);

    if (this.narrationEnabled && !this.musicMuted) {
      this.speakCurrentPage(false);
    }
  }

  private triggerSneezeClip(): void {
    if (this.callbacks.onSneezeSfx) {
      this.callbacks.onSneezeSfx();
      return;
    }
    this.callbacks.onSpeakLine?.(
      'Uh-oh... sniff... AAA-SMUDGE!',
      GRUMBLE_SMUDGE_PROFILE.voiceClipKeys.sneeze,
    );
  }

  private speakCurrentPage(forceHighlightRestart: boolean): void {
    const page = this.pages[this.currentIndex];
    if (!page) return;
    this.callbacks.onSpeakLine?.(page.text, page.clipKey);

    if (forceHighlightRestart) {
      const spans = Array.from(
        this.proseEl.querySelectorAll<HTMLSpanElement>('.storybook-phrase'),
      );
      this.startPhraseWarmth(spans);
    }
  }

  private startPhraseWarmth(spans: HTMLSpanElement[]): void {
    this.clearPhraseTimers();
    if (spans.length === 0) return;

    let elapsedMs = 200;
    for (let i = 0; i < spans.length; i += 1) {
      const span = spans[i];
      const wordCount = (span.textContent ?? '').split(/\s+/).filter(Boolean).length;
      const durationMs = Math.max(1500, Math.min(4800, wordCount * 320));

      const startTimer = window.setTimeout(() => {
        for (const s of spans) s.classList.remove('is-warm');
        span.classList.add('is-warm');
      }, elapsedMs);
      this.phraseTimers.push(startTimer);

      elapsedMs += durationMs;
    }

    const endTimer = window.setTimeout(() => {
      for (const s of spans) s.classList.remove('is-warm');
    }, elapsedMs + 400);
    this.phraseTimers.push(endTimer);
  }

  private clearPhraseTimers(): void {
    for (const id of this.phraseTimers) {
      window.clearTimeout(id);
    }
    this.phraseTimers = [];
  }

  private readonly handleKeyDown = (event: KeyboardEvent): void => {
    if (this.element.hidden) return;

    if (event.code === 'Escape') {
      event.preventDefault();
      this.finishSequence();
      return;
    }
    if (
      event.code === 'ArrowRight' ||
      event.code === 'Space' ||
      event.code === 'Enter'
    ) {
      // Allow native <button> clicks without double-advancing
      const target = event.target as HTMLElement | null;
      if (
        (event.code === 'Space' || event.code === 'Enter') &&
        target?.tagName === 'BUTTON'
      ) {
        return;
      }
      event.preventDefault();
      this.goNext();
      return;
    }
    if (event.code === 'ArrowLeft') {
      event.preventDefault();
      this.goPrevious();
    }
  };

  public destroy(): void {
    this.clearPhraseTimers();
    window.removeEventListener('keydown', this.handleKeyDown);
    this.element.remove();
  }
}
