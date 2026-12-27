import {
  CrayonPalette,
  RAINBOW_COLORS,
  type SaveProgress,
  type StudioArtwork,
} from '../types/game';
import {
  BIOME_STORIES,
  EMMA_DEDICATION,
  KEEPSAKE_STICKERS,
  STUDIO_AND_GALLERY_COPY,
} from '../data/storyData';
import {
  STUDIO_GALLERY_STORAGE_KEY,
  addWashiTapeCorners,
  closeDialogSmoothly,
  el,
  wireSketchModal,
} from './dialogUtils';

export interface KeepsakeGalleryCallbacks {
  onClose: () => void;
  onOpenStudio: () => void;
  onSpeakLine?: (text: string, clipKey?: string) => void;
  onLoadStudioArtworks?: () => StudioArtwork[];
  onDeleteStudioArtwork?: (artworkId: string) => void;
  onUiClick?: () => void;
  onStickerTapSfx?: () => void;
}

interface StoryPlateEntry {
  id: string;
  asset: string;
  title: string;
  caption: string;
}

const STORY_PLATES: readonly StoryPlateEntry[] = [
  {
    id: 'plate-cover',
    asset: '/rainbow-sketchbook/assets/art/title-cover.png',
    title: 'Wigglebean Under the Rainbow',
    caption: "Emma's sketchbook cover come to life in oil pastel and wax crayon!",
  },
  {
    id: 'plate-opening',
    asset: '/rainbow-sketchbook/assets/art/story-opening.png',
    title: 'The Great AAA-SMUDGE Sneeze',
    caption:
      'A tiny cocoa-plum sneeze sent all six rainbow colors tumbling across the sketchbook!',
  },
  {
    id: 'plate-finale',
    asset: '/rainbow-sketchbook/assets/art/story-finale-hug.png',
    title: 'The 18-Legged Tickle-Hug',
    caption:
      'Wigglebean wraps all eighteen wiggly legs around a blushing, giggling Grumble-Smudge!',
  },
];

function loadFallbackArtworks(): StudioArtwork[] {
  try {
    const raw = window.localStorage.getItem(STUDIO_GALLERY_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is StudioArtwork =>
        Boolean(item) &&
        typeof item === 'object' &&
        typeof (item as StudioArtwork).id === 'string' &&
        typeof (item as StudioArtwork).dataUrl === 'string',
    );
  } catch {
    return [];
  }
}

function deleteFallbackArtwork(artworkId: string): void {
  try {
    const next = loadFallbackArtworks().filter((a) => a.id !== artworkId);
    window.localStorage.setItem(
      STUDIO_GALLERY_STORAGE_KEY,
      JSON.stringify(next),
    );
  } catch {
    // ignore storage failures
  }
}

/**
 * Heartwarming museum showcase featuring Emma's two REAL original drawings in
 * golden washi-taped frames, storybook oil-pastel plates, all 12 collectible
 * Keepsake Stickers, Emma's saved Studio paintings, and Emma's dedication card.
 */
export class KeepsakeGallery {
  public readonly element: HTMLElement;

  private readonly callbacks: KeepsakeGalleryCallbacks;
  private readonly stickersBadge: HTMLSpanElement;
  private readonly stickersGrid: HTMLDivElement;
  private readonly studioWallGrid: HTMLDivElement;
  private readonly platesGrid: HTMLDivElement;

  // Museum Lightbox native <dialog>
  private readonly lightboxDialog: HTMLDialogElement;
  private readonly lightboxTitle: HTMLHeadingElement;
  private readonly lightboxImg: HTMLImageElement;
  private readonly lightboxCaption: HTMLElement;
  private readonly lightboxSpeakBtn: HTMLButtonElement;
  private readonly cleanupLightbox: () => void;
  private activeLightboxCaption = '';
  private activeLightboxClipKey: string | undefined;

  // Parent-safe delete confirm <dialog>
  private readonly deleteDialog: HTMLDialogElement;
  private readonly cleanupDeleteModal: () => void;
  private pendingDeleteId: string | null = null;

  private lastProgress: SaveProgress | null = null;
  private artworksCache: StudioArtwork[] = [];

  constructor(callbacks: KeepsakeGalleryCallbacks) {
    this.callbacks = callbacks;

    this.element = el('section', 'ui-screen keepsake-gallery');
    this.element.setAttribute('aria-label', STUDIO_AND_GALLERY_COPY.galleryTitle);
    this.element.hidden = true;

    const grain = el('div', 'paper-grain-overlay');
    grain.setAttribute('aria-hidden', 'true');
    this.element.appendChild(grain);

    // Header
    const header = el('header', 'gallery-header');
    const titles = el('div', 'gallery-header__titles');
    titles.append(
      el(
        'h2',
        'gallery-header__heading',
        `🖼️ ${STUDIO_AND_GALLERY_COPY.galleryTitle}`,
      ),
      el(
        'p',
        'gallery-header__sub',
        STUDIO_AND_GALLERY_COPY.gallerySubtitle,
      ),
    );

    const headerActions = el('div', 'studio-topbar__right');
    const openStudioBtn = el('button', 'crayon-btn title-btn-studio');
    openStudioBtn.type = 'button';
    openStudioBtn.innerHTML =
      '<span aria-hidden="true">🎨</span><span>Crayon Studio</span>';
    openStudioBtn.addEventListener('click', () => {
      this.callbacks.onUiClick?.();
      this.callbacks.onOpenStudio();
    });

    const backBtn = el('button', 'crayon-btn crayon-btn--primary');
    backBtn.type = 'button';
    backBtn.innerHTML = '<span aria-hidden="true">⬅️</span><span>Back</span>';
    backBtn.addEventListener('click', () => {
      this.callbacks.onUiClick?.();
      this.callbacks.onClose();
    });

    headerActions.append(openStudioBtn, backBtn);
    header.append(titles, headerActions);

    // Main scrollable museum wall
    const scrollArea = el('div', 'gallery-scroll');
    const inner = el('div', 'gallery-inner');

    // SECTION 1: Emma's Two REAL Original Drawings
    const originalsSection = el('section', 'gallery-section');
    const originalsHead = el('div', 'gallery-section__head');
    originalsHead.append(
      el('h3', 'gallery-section__title', '🌟 Original Masterpieces — Drawn by Emma'),
      el('span', 'gallery-section__badge', 'Museum Centerpiece'),
    );

    const originalsGrid = el('div', 'originals-grid');
    originalsGrid.append(
      this.createOriginalFrame(
        STUDIO_AND_GALLERY_COPY.originalArtPlaques.creature.asset,
        STUDIO_AND_GALLERY_COPY.originalArtPlaques.creature.title,
        STUDIO_AND_GALLERY_COPY.originalArtPlaques.creature.caption,
        'gold',
      ),
      this.createOriginalFrame(
        STUDIO_AND_GALLERY_COPY.originalArtPlaques.rainbow.asset,
        STUDIO_AND_GALLERY_COPY.originalArtPlaques.rainbow.title,
        STUDIO_AND_GALLERY_COPY.originalArtPlaques.rainbow.caption,
        'pink',
      ),
    );
    originalsSection.append(originalsHead, originalsGrid);

    // SECTION 2: Storybook Oil-Pastel Plates
    const platesSection = el('section', 'gallery-section');
    const platesHead = el('div', 'gallery-section__head');
    platesHead.append(
      el('h3', 'gallery-section__title', '📖 Storybook Oil-Pastel Plates'),
      el('span', 'gallery-section__badge', 'Tap any picture to look closer'),
    );
    this.platesGrid = el('div', 'plates-grid');
    platesSection.append(platesHead, this.platesGrid);

    // SECTION 3: 12 Collectible Keepsake Stickers Scrapbook
    const stickersSection = el('section', 'gallery-section');
    const stickersHead = el('div', 'gallery-section__head');
    this.stickersBadge = el('span', 'gallery-section__badge', '⭐ 0 / 12 Found');
    stickersHead.append(
      el('h3', 'gallery-section__title', "⭐ Emma's Keepsake Stickers Scrapbook"),
      this.stickersBadge,
    );
    this.stickersGrid = el('div', 'stickers-grid');
    stickersSection.append(stickersHead, this.stickersGrid);

    // SECTION 4: Emma's Saved Studio Drawings Wall
    const studioSection = el('section', 'gallery-section');
    const studioHead = el('div', 'gallery-section__head');
    studioHead.append(
      el('h3', 'gallery-section__title', "🎨 Emma's Crayon Studio Art Wall"),
      el('span', 'gallery-section__badge', 'Saved Drawings'),
    );
    this.studioWallGrid = el('div', 'studio-wall-grid');
    studioSection.append(studioHead, this.studioWallGrid);

    // SECTION 5: Heartwarming Credits & Dedication Card
    const dedicationCard = el('footer', 'dedication-card');
    addWashiTapeCorners(dedicationCard, 'sky', ['tl', 'tr']);
    dedicationCard.append(
      el(
        'h3',
        'dedication-card__title',
        "💖 Made with Love from Emma's Imagination",
      ),
      el('p', 'dedication-card__quote', `“${EMMA_DEDICATION.text}”`),
    );

    const rainbowBar = el('div', 'dedication-card__rainbow-bar');
    rainbowBar.setAttribute('aria-hidden', 'true');
    for (const color of RAINBOW_COLORS) {
      const dot = el('span', 'dedication-dot');
      dot.style.backgroundColor = CrayonPalette.rainbow[color];
      rainbowBar.appendChild(dot);
    }
    const readDedicationBtn = el('button', 'crayon-btn');
    readDedicationBtn.type = 'button';
    readDedicationBtn.innerHTML =
      '<span aria-hidden="true">🔊</span><span>Read Dedication Aloud</span>';
    readDedicationBtn.addEventListener('click', () => {
      this.callbacks.onSpeakLine?.(
        EMMA_DEDICATION.text,
        'narration-dedication',
      );
    });
    dedicationCard.append(rainbowBar, readDedicationBtn);

    inner.append(
      originalsSection,
      platesSection,
      stickersSection,
      studioSection,
      dedicationCard,
    );
    scrollArea.appendChild(inner);

    // ------------------------------------------------------------------
    // LIGHTBOX NATIVE <dialog>
    // ------------------------------------------------------------------
    this.lightboxDialog = document.createElement('dialog');
    this.lightboxDialog.className = 'sketch-modal';
    this.lightboxDialog.setAttribute('aria-labelledby', 'gallery-lightbox-title');

    const lbHeader = el('div', 'sketch-modal__header');
    this.lightboxTitle = el('h1', 'sketch-modal__title', 'Artwork');
    this.lightboxTitle.id = 'gallery-lightbox-title';
    const lbCloseBtn = el('button', 'crayon-btn crayon-btn--icon', '✕');
    lbCloseBtn.type = 'button';
    lbCloseBtn.setAttribute('aria-label', 'Close artwork view');
    lbCloseBtn.autofocus = true;
    lbCloseBtn.addEventListener('click', () => {
      void closeDialogSmoothly(this.lightboxDialog, 'close');
    });
    lbHeader.append(this.lightboxTitle, lbCloseBtn);

    const figure = el('figure', 'lightbox-figure');
    this.lightboxImg = document.createElement('img');
    this.lightboxImg.className = 'lightbox-img';
    this.lightboxImg.alt = '';
    this.lightboxCaption = el('figcaption', 'lightbox-caption');
    this.lightboxSpeakBtn = el('button', 'crayon-btn');
    this.lightboxSpeakBtn.type = 'button';
    this.lightboxSpeakBtn.innerHTML =
      '<span aria-hidden="true">🔊</span><span>Read Caption</span>';
    this.lightboxSpeakBtn.addEventListener('click', () => {
      if (this.activeLightboxCaption) {
        this.callbacks.onSpeakLine?.(
          this.activeLightboxCaption,
          this.activeLightboxClipKey,
        );
      }
    });
    figure.append(this.lightboxImg, this.lightboxCaption, this.lightboxSpeakBtn);
    this.lightboxDialog.append(lbHeader, figure);
    this.cleanupLightbox = wireSketchModal(this.lightboxDialog, {
      lightDismiss: true,
    });

    // ------------------------------------------------------------------
    // SAFE DELETE CONFIRMATION <dialog>
    // ------------------------------------------------------------------
    this.deleteDialog = document.createElement('dialog');
    this.deleteDialog.className = 'sketch-modal';
    this.deleteDialog.setAttribute('aria-labelledby', 'gallery-delete-title');
    const delTitle = el(
      'h1',
      'sketch-modal__title',
      'Remove this Studio painting?',
    );
    delTitle.id = 'gallery-delete-title';
    const delText = el(
      'p',
      'storybook-text',
      'You can always paint a brand-new masterpiece in Emma’s Crayon Studio!',
    );
    const delActions = el('div', 'sketch-modal__actions');
    const delConfirmBtn = el(
      'button',
      'crayon-btn crayon-btn--primary',
      'Yes, Remove',
    );
    delConfirmBtn.type = 'button';
    delConfirmBtn.addEventListener('click', () => {
      const targetId = this.pendingDeleteId;
      this.pendingDeleteId = null;
      void closeDialogSmoothly(this.deleteDialog, 'delete');
      if (targetId) {
        if (this.callbacks.onDeleteStudioArtwork) {
          this.callbacks.onDeleteStudioArtwork(targetId);
        } else {
          deleteFallbackArtwork(targetId);
        }
        this.refreshStudioWall();
      }
    });
    const delCancelBtn = el('button', 'crayon-btn', 'Keep Drawing');
    delCancelBtn.type = 'button';
    delCancelBtn.autofocus = true;
    delCancelBtn.addEventListener('click', () => {
      this.pendingDeleteId = null;
      void closeDialogSmoothly(this.deleteDialog, 'cancel');
    });
    delActions.append(delConfirmBtn, delCancelBtn);
    this.deleteDialog.append(delTitle, delText, delActions);
    this.cleanupDeleteModal = wireSketchModal(this.deleteDialog, {
      lightDismiss: true,
    });

    this.element.append(
      header,
      scrollArea,
      this.lightboxDialog,
      this.deleteDialog,
    );
  }

  public show(progress: SaveProgress, artworks?: StudioArtwork[]): void {
    this.lastProgress = progress;
    this.artworksCache =
      artworks ??
      this.callbacks.onLoadStudioArtworks?.() ??
      loadFallbackArtworks();
    this.renderDynamicSections(progress);
    this.element.hidden = false;
  }

  public hide(): void {
    this.element.hidden = true;
    if (this.lightboxDialog.open) this.lightboxDialog.close();
    if (this.deleteDialog.open) this.deleteDialog.close();
  }

  public update(progress: SaveProgress, artworks?: StudioArtwork[]): void {
    this.lastProgress = progress;
    if (artworks) {
      this.artworksCache = artworks;
    }
    if (!this.element.hidden) {
      this.renderDynamicSections(progress);
    }
  }

  public refreshStudioWall(artworks?: StudioArtwork[]): void {
    this.artworksCache =
      artworks ??
      this.callbacks.onLoadStudioArtworks?.() ??
      loadFallbackArtworks();
    this.renderStudioWall();
  }

  private createOriginalFrame(
    asset: string,
    title: string,
    caption: string,
    tapeVariant: 'gold' | 'pink',
  ): HTMLElement {
    const card = el('article', 'museum-frame');
    addWashiTapeCorners(card, tapeVariant, ['tl', 'tr']);

    const imgBtn = el('button', 'museum-frame__btn');
    imgBtn.type = 'button';
    imgBtn.setAttribute('aria-label', `Inspect ${title} up close`);

    const img = document.createElement('img');
    img.className = 'museum-frame__img';
    img.src = asset;
    img.alt = `${title} — original crayon drawing by Emma`;
    img.loading = 'lazy';
    img.decoding = 'async';
    imgBtn.appendChild(img);

    imgBtn.addEventListener('click', () => {
      this.callbacks.onUiClick?.();
      this.openLightbox(asset, title, caption);
    });

    const plaque = el('div', 'museum-plaque');
    plaque.append(
      el('span', 'museum-plaque__stamp', '✨ Drawn by Emma'),
      el('h4', 'museum-plaque__title', title),
      el('p', 'museum-plaque__caption', caption),
    );

    card.append(imgBtn, plaque);
    return card;
  }

  private renderDynamicSections(progress: SaveProgress): void {
    this.renderStoryPlates(progress);
    this.renderStickers(progress);
    this.renderStudioWall();
  }

  private renderStoryPlates(progress: SaveProgress): void {
    this.platesGrid.innerHTML = '';

    const entries: StoryPlateEntry[] = [...STORY_PLATES];
    for (const color of progress.restoredColors) {
      const biome = BIOME_STORIES[color];
      entries.push({
        id: `plate-biome-${color}`,
        asset: biome.backdropAsset,
        title: `${biome.icon} ${biome.biomeName}`,
        caption: biome.subtitle,
      });
    }

    for (const plate of entries) {
      const card = el('button', 'plate-card');
      card.type = 'button';

      const thumb = document.createElement('img');
      thumb.className = 'plate-card__thumb';
      thumb.src = plate.asset;
      thumb.alt = plate.title;
      thumb.loading = 'lazy';
      thumb.decoding = 'async';

      const label = el('span', 'plate-card__label', plate.title);
      card.append(thumb, label);
      card.addEventListener('click', () => {
        this.callbacks.onUiClick?.();
        this.openLightbox(plate.asset, plate.title, plate.caption);
      });

      this.platesGrid.appendChild(card);
    }
  }

  private renderStickers(progress: SaveProgress): void {
    const foundSet = new Set(progress.collectedStickers);
    this.stickersBadge.textContent = `⭐ ${foundSet.size} / ${KEEPSAKE_STICKERS.length} Found`;
    this.stickersGrid.innerHTML = '';

    for (const sticker of KEEPSAKE_STICKERS) {
      const unlocked = foundSet.has(sticker.id);
      const card = el(
        'button',
        `sticker-card${unlocked ? ' animate-wiggle' : ' is-locked'}`,
      );
      card.type = 'button';
      card.style.setProperty(
        '--sticker-bg',
        CrayonPalette.rainbowSoft[sticker.biome],
      );
      card.style.setProperty(
        '--sticker-border',
        CrayonPalette.rainbow[sticker.biome],
      );

      const badge = el('div', 'sticker-badge', unlocked ? sticker.icon : '❓');
      badge.setAttribute('aria-hidden', 'true');

      const biomeName = BIOME_STORIES[sticker.biome].biomeName;
      const title = el(
        'span',
        'sticker-card__title',
        unlocked ? sticker.title : 'Mystery Keepsake Sticker',
      );
      const caption = el(
        'span',
        'sticker-card__caption',
        unlocked ? sticker.caption : `Hiding in ${biomeName}!`,
      );

      card.append(badge, title, caption);

      if (unlocked) {
        card.addEventListener('click', () => {
          this.callbacks.onStickerTapSfx?.();
          this.callbacks.onSpeakLine?.(
            `${sticker.title}! ${sticker.caption}`,
            sticker.clipKey,
          );
        });
      } else {
        card.setAttribute('aria-disabled', 'true');
      }

      this.stickersGrid.appendChild(card);
    }
  }

  private renderStudioWall(): void {
    this.studioWallGrid.innerHTML = '';

    for (const art of this.artworksCache) {
      const card = el('article', 'polaroid-card');
      addWashiTapeCorners(card, 'mint', ['tl']);

      const previewBtn = el('button', 'polaroid-card__preview-btn');
      previewBtn.type = 'button';
      previewBtn.setAttribute('aria-label', `Inspect ${art.title}`);
      const img = document.createElement('img');
      img.className = 'polaroid-card__img';
      img.src = art.thumbnailUrl ?? art.dataUrl;
      img.alt = art.title;
      img.loading = 'lazy';
      previewBtn.appendChild(img);
      previewBtn.addEventListener('click', () => {
        this.callbacks.onUiClick?.();
        const dateStr = new Date(art.createdAt).toLocaleDateString();
        this.openLightbox(
          art.dataUrl,
          art.title,
          `Created in Emma's Crayon Studio (${dateStr})`,
        );
      });

      const meta = el('div', 'polaroid-card__meta');
      meta.appendChild(el('span', 'polaroid-card__title', art.title));

      const actions = el('div', 'polaroid-card__actions');
      const dlBtn = el('button', 'crayon-btn polaroid-card__mini-btn', '💾');
      dlBtn.type = 'button';
      dlBtn.setAttribute('aria-label', `Download ${art.title} PNG`);
      dlBtn.addEventListener('click', () => {
        this.downloadDataUrl(art.dataUrl, `${art.id}.png`);
      });

      const delBtn = el('button', 'crayon-btn polaroid-card__mini-btn', '🗑️');
      delBtn.type = 'button';
      delBtn.setAttribute('aria-label', `Delete ${art.title}`);
      delBtn.addEventListener('click', () => {
        this.pendingDeleteId = art.id;
        if (!this.deleteDialog.open) {
          this.deleteDialog.showModal();
        }
      });

      actions.append(dlBtn, delBtn);
      meta.appendChild(actions);

      card.append(previewBtn, meta);
      this.studioWallGrid.appendChild(card);
    }

    // Always offer a cheerful CTA card to paint a new picture!
    const cta = el('button', 'studio-cta-card');
    cta.type = 'button';
    const emoji = el('span', 'studio-cta-card__emoji', '🖍️✨');
    emoji.setAttribute('aria-hidden', 'true');
    const title = el('span', 'sticker-card__title', 'Paint a New Drawing!');
    const hint = el(
      'span',
      'sticker-card__caption',
      this.artworksCache.length === 0
        ? "Visit Emma's Crayon Studio to hang your very first drawing on this wall!"
        : 'Open Emma’s Crayon Studio to create another masterpiece!',
    );
    cta.append(emoji, title, hint);
    cta.addEventListener('click', () => {
      this.callbacks.onUiClick?.();
      this.callbacks.onOpenStudio();
    });
    this.studioWallGrid.appendChild(cta);
  }

  private openLightbox(
    src: string,
    title: string,
    caption: string,
    clipKey?: string,
  ): void {
    this.lightboxTitle.textContent = title;
    this.lightboxImg.src = src;
    this.lightboxImg.alt = title;
    this.lightboxCaption.textContent = caption;
    this.activeLightboxCaption = `${title}. ${caption}`;
    this.activeLightboxClipKey = clipKey;

    if (!this.lightboxDialog.open) {
      this.lightboxDialog.showModal();
    }
  }

  private downloadDataUrl(dataUrl: string, filename: string): void {
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  public getLastProgress(): SaveProgress | null {
    return this.lastProgress;
  }

  public destroy(): void {
    this.cleanupLightbox();
    this.cleanupDeleteModal();
    this.element.remove();
  }
}
