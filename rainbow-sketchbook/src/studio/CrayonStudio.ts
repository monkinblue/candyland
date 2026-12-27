import { CrayonPalette, type StudioArtwork } from '../types/game';
import { STUDIO_AND_GALLERY_COPY } from '../data/storyData';
import {
  MAX_STUDIO_ARTWORKS,
  STUDIO_GALLERY_STORAGE_KEY,
  announceForScreenReader,
  closeDialogSmoothly,
  el,
  wireSketchModal,
} from '../ui/dialogUtils';

export type StudioToolId =
  | 'crayon'
  | 'rainbow'
  | 'smudge'
  | 'sparkle'
  | 'stamp'
  | 'eraser';

export type StudioOutlineId = 'blank' | 'wigglebean' | 'rainbow' | 'hug';

export type StudioStampId =
  | 'wigglebean'
  | 'spiral-sun'
  | 'rainbow-arc'
  | 'bouncy-berry'
  | 'leafy-loop'
  | 'grumble-smudge'
  | 'heart'
  | 'flower';

export interface CrayonStudioCallbacks {
  onClose: () => void;
  onSaveArtwork?: (artwork: StudioArtwork) => void;
  onOpenGallery?: () => void;
  onPlaySfx?: (
    kind: 'click' | 'sparkle' | 'stamp' | 'save' | 'page' | 'draw',
  ) => void;
}

interface PlacedStamp {
  id: string;
  kind: StudioStampId;
  x: number;
  y: number;
  scale: number;
  color: string;
  seed: number;
}

interface StudioUndoSnapshot {
  imageData: ImageData;
  stamps: PlacedStamp[];
}

interface CrayonSwatchDef {
  id: string;
  name: string;
  hex: string;
  starry?: boolean;
}

const LOGICAL_WIDTH = 1200;
const LOGICAL_HEIGHT = 800;
const MAX_UNDO_STEPS = 20;

const EMMA_CRAYON_SWATCHES: readonly CrayonSwatchDef[] = [
  { id: 'red', name: 'Berry Red', hex: CrayonPalette.rainbow.red },
  { id: 'orange', name: 'Terracotta Orange', hex: CrayonPalette.rainbow.orange },
  { id: 'yellow', name: 'Buttercup Yellow', hex: CrayonPalette.rainbow.yellow },
  { id: 'green', name: 'Sprout Green', hex: CrayonPalette.rainbow.green },
  { id: 'blue', name: 'Lagoon Blue', hex: CrayonPalette.rainbow.blue },
  { id: 'violet', name: 'Aurora Violet', hex: CrayonPalette.rainbow.violet },
  { id: 'pink', name: 'Wigglebean Pink', hex: CrayonPalette.creaturePink },
  { id: 'indigo', name: 'Indigo Leg-Blue', hex: CrayonPalette.creatureIndigo },
  { id: 'charcoal', name: 'Charcoal Hair', hex: CrayonPalette.creatureHair },
  {
    id: 'cocoa',
    name: 'Starry Cocoa-Plum',
    hex: CrayonPalette.smudgePlum,
    starry: true,
  },
] as const;

const RAINBOW_CYCLE_RGB: ReadonlyArray<[number, number, number]> = [
  [217, 58, 43],
  [229, 120, 46],
  [242, 201, 56],
  [45, 155, 86],
  [44, 133, 200],
  [98, 79, 176],
  [217, 122, 158],
];

const STAMP_DEFS: ReadonlyArray<{
  id: StudioStampId;
  icon: string;
  label: string;
}> = [
  { id: 'wigglebean', icon: '🐾', label: 'Wigglebean' },
  { id: 'spiral-sun', icon: '🌀', label: 'Spiral Sun' },
  { id: 'rainbow-arc', icon: '🌈', label: 'Rainbow' },
  { id: 'bouncy-berry', icon: '🐞', label: 'Bouncy Berry' },
  { id: 'leafy-loop', icon: '🐸', label: 'Leafy Loop' },
  { id: 'grumble-smudge', icon: '🤎', label: 'Grumble-Smudge' },
  { id: 'heart', icon: '💖', label: 'Heart' },
  { id: 'flower', icon: '🌺', label: 'Flower' },
];

const OUTLINE_DEFS: ReadonlyArray<{
  id: StudioOutlineId;
  icon: string;
  label: string;
}> = [
  { id: 'blank', icon: '📄', label: 'Blank Page' },
  { id: 'wigglebean', icon: '🐾', label: 'Wigglebean' },
  { id: 'rainbow', icon: '🌈', label: 'Rainbow' },
  { id: 'hug', icon: '🤗', label: 'The Hug!' },
];

const BRUSH_SIZES: ReadonlyArray<{ id: string; label: string; size: number; dotPx: number }> = [
  { id: 'sm', label: 'Small crayon', size: 11, dotPx: 10 },
  { id: 'md', label: 'Medium crayon', size: 22, dotPx: 18 },
  { id: 'lg', label: 'Giant crayon', size: 40, dotPx: 26 },
];

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const n = Number.parseInt(clean, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function seededRand(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

function saveFallbackArtwork(artwork: StudioArtwork): void {
  try {
    const raw = window.localStorage.getItem(STUDIO_GALLERY_STORAGE_KEY);
    const existing: StudioArtwork[] = raw ? (JSON.parse(raw) as StudioArtwork[]) : [];
    const next = [
      artwork,
      ...existing.filter((a) => a && a.id !== artwork.id),
    ].slice(0, MAX_STUDIO_ARTWORKS);
    window.localStorage.setItem(STUDIO_GALLERY_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Graceful no-op on private/full storage
  }
}

/**
 * Emma's Free-Paint Crayon Studio:
 * - Fullscreen tactile wax-crayon drawing studio on toothy cream sketchbook paper
 * - Wax Crayon, Rainbow Magic Crayon, Fluffy Smudge Blender, Sparkle Star Wand,
 *   Soft Paper Eraser, and 8 Playful 3-Frame Boil-Animated Stamps
 * - 10 Emma Crayon Swatches (including Starry Cocoa-Plum!) & 4 Coloring-Book Outlines
 * - Undo, animated Page-Flip Clear, Save to Keepsake Gallery, and Download PNG
 */
export class CrayonStudio {
  public readonly element: HTMLElement;

  private readonly callbacks: CrayonStudioCallbacks;
  private readonly boardEl: HTMLDivElement;
  private readonly paintCanvas: HTMLCanvasElement;
  private readonly paintCtx: CanvasRenderingContext2D;
  private readonly boilCanvas: HTMLCanvasElement;
  private readonly boilCtx: CanvasRenderingContext2D;
  private readonly outlineCanvas: HTMLCanvasElement;
  private readonly outlineCtx: CanvasRenderingContext2D;
  private readonly grainCanvas: HTMLCanvasElement;
  private readonly grainCtx: CanvasRenderingContext2D;

  private readonly stampDrawer: HTMLDivElement;
  private readonly toastEl: HTMLDivElement;
  private readonly undoBtn: HTMLButtonElement;
  private readonly toolButtons = new Map<StudioToolId, HTMLButtonElement>();
  private readonly sizeButtons = new Map<number, HTMLButtonElement>();
  private readonly swatchButtons = new Map<string, HTMLButtonElement>();
  private readonly stampButtons = new Map<StudioStampId, HTMLButtonElement>();
  private readonly outlineButtons = new Map<StudioOutlineId, HTMLButtonElement>();

  // Safe Clear Confirmation <dialog>
  private readonly clearDialog: HTMLDialogElement;
  private readonly cleanupClearModal: () => void;

  // Deterministic tileable paper-tooth density field (128x128) for authentic wax skips
  private readonly toothGrid = new Float32Array(128 * 128);
  private paperGrainImage: HTMLImageElement | null = null;

  // Drawing state
  private activeTool: StudioToolId = 'crayon';
  private activeColor = CrayonPalette.rainbow.red;
  private activeColorIsStarry = false;
  private activeSize = 22;
  private activeStamp: StudioStampId = 'wigglebean';
  private activeOutline: StudioOutlineId = 'blank';

  private isDrawing = false;
  private activePointerId: number | null = null;
  private lastPoint: { x: number; y: number } | null = null;
  private rainbowDistance = 0;
  private sparkleCarry = 0;
  private placedStamps: PlacedStamp[] = [];
  private undoStack: StudioUndoSnapshot[] = [];
  private toastTimer: number | null = null;
  private cheerIndex = 0;
  private lastDrawSfxMs = 0;

  // Boil animation loop (~8.5fps stamp boil)
  private rafId: number | null = null;
  private lastBoilFrame = -1;
  private reducedMotion = false;

  constructor(callbacks: CrayonStudioCallbacks) {
    this.callbacks = callbacks;

    this.reducedMotion =
      typeof window !== 'undefined' &&
      Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

    this.buildToothGrid();

    this.element = el('section', 'ui-screen crayon-studio');
    this.element.setAttribute('aria-label', "Emma's Free-Paint Crayon Studio");
    this.element.hidden = true;

    // ------------------------------------------------------------------
    // 1. TOPBAR (Back | Coloring Book Outlines | Undo, Clear, Save, PNG)
    // ------------------------------------------------------------------
    const topbar = el('header', 'studio-topbar');

    const topLeft = el('div', 'studio-topbar__left');
    const backBtn = el('button', 'crayon-btn crayon-btn--primary');
    backBtn.type = 'button';
    backBtn.innerHTML = '<span aria-hidden="true">⬅️</span><span>Back</span>';
    backBtn.addEventListener('click', () => {
      this.callbacks.onPlaySfx?.('click');
      this.callbacks.onClose();
    });
    const studioTitle = el('h2', 'studio-title', "🎨 Emma's Crayon Studio");
    topLeft.append(backBtn, studioTitle);

    const topCenter = el('div', 'studio-topbar__center');
    const outlineBar = el('div', 'studio-outline-bar');
    outlineBar.setAttribute('role', 'group');
    outlineBar.setAttribute('aria-label', 'Coloring book pages');
    for (const def of OUTLINE_DEFS) {
      const btn = el('button', 'studio-outline-btn');
      btn.type = 'button';
      btn.setAttribute('aria-pressed', String(def.id === this.activeOutline));
      btn.textContent = `${def.icon} ${def.label}`;
      btn.addEventListener('click', () => {
        this.callbacks.onPlaySfx?.('click');
        this.setOutline(def.id);
      });
      this.outlineButtons.set(def.id, btn);
      outlineBar.appendChild(btn);
    }
    topCenter.appendChild(outlineBar);

    const topRight = el('div', 'studio-topbar__right');
    this.undoBtn = el('button', 'crayon-btn', '↩️ Undo');
    this.undoBtn.type = 'button';
    this.undoBtn.addEventListener('click', () => this.undo());

    const clearBtn = el('button', 'crayon-btn', '📄 New Page');
    clearBtn.type = 'button';
    clearBtn.addEventListener('click', () => {
      this.callbacks.onPlaySfx?.('click');
      if (!this.clearDialog.open) {
        this.clearDialog.showModal();
      }
    });

    const saveBtn = el('button', 'crayon-btn title-btn-studio', '💖 Save');
    saveBtn.type = 'button';
    saveBtn.setAttribute('aria-label', 'Save drawing to Keepsake Gallery');
    saveBtn.addEventListener('click', () => this.saveToGallery());

    const downloadBtn = el('button', 'crayon-btn title-btn-gallery', '💾 PNG');
    downloadBtn.type = 'button';
    downloadBtn.setAttribute('aria-label', 'Download drawing as PNG image');
    downloadBtn.addEventListener('click', () => this.downloadPng());

    topRight.append(this.undoBtn, clearBtn, saveBtn, downloadBtn);
    topbar.append(topLeft, topCenter, topRight);

    // ------------------------------------------------------------------
    // 2. LEFT TOOLS RAIL (6 Chunky Tools + 3 Brush Sizes)
    // ------------------------------------------------------------------
    const toolsRail = el('aside', 'studio-tools-rail');
    toolsRail.setAttribute('aria-label', 'Drawing tools');

    const toolDefs: ReadonlyArray<{
      id: StudioToolId;
      icon: string;
      label: string;
    }> = [
      { id: 'crayon', icon: '🖍️', label: 'Crayon' },
      { id: 'rainbow', icon: '🌈', label: 'Rainbow' },
      { id: 'smudge', icon: '☁️', label: 'Smudge' },
      { id: 'sparkle', icon: '✨', label: 'Sparkle' },
      { id: 'stamp', icon: '🐾', label: 'Stamps' },
      { id: 'eraser', icon: '🧽', label: 'Eraser' },
    ];

    for (const tool of toolDefs) {
      const btn = el('button', 'studio-tool-btn');
      btn.type = 'button';
      btn.setAttribute('aria-pressed', String(tool.id === this.activeTool));
      btn.setAttribute('aria-label', tool.label);
      btn.innerHTML = `<div aria-hidden="true">${tool.icon}</div><span>${tool.label}</span>`;
      btn.addEventListener('click', () => {
        this.callbacks.onPlaySfx?.('click');
        this.setTool(tool.id);
      });
      this.toolButtons.set(tool.id, btn);
      toolsRail.appendChild(btn);
    }

    toolsRail.appendChild(el('div', 'studio-size-divider'));

    const sizeGroup = el('div', 'studio-size-group');
    sizeGroup.setAttribute('role', 'group');
    sizeGroup.setAttribute('aria-label', 'Crayon size');
    for (const s of BRUSH_SIZES) {
      const btn = el('button', 'studio-size-btn');
      btn.type = 'button';
      btn.setAttribute('aria-label', s.label);
      btn.setAttribute('aria-pressed', String(s.size === this.activeSize));
      const dot = el('span', 'studio-size-dot');
      dot.style.width = `${s.dotPx}px`;
      dot.style.height = `${s.dotPx}px`;
      btn.appendChild(dot);
      btn.addEventListener('click', () => {
        this.callbacks.onPlaySfx?.('click');
        this.setBrushSize(s.size);
      });
      this.sizeButtons.set(s.size, btn);
      sizeGroup.appendChild(btn);
    }
    toolsRail.appendChild(sizeGroup);

    // ------------------------------------------------------------------
    // 3. CENTER PAPER CANVAS STACK (Paint + Boil Stamps + Outline + Grain)
    // ------------------------------------------------------------------
    const stageWrap = el('div', 'studio-stage-wrap');
    this.boardEl = el('div', 'studio-paper-board');

    this.paintCanvas = this.makeLayerCanvas('studio-canvas');
    this.paintCanvas.setAttribute('role', 'img');
    this.paintCanvas.setAttribute(
      'aria-label',
      'Crayon drawing canvas — drag to paint or tap to stamp',
    );
    this.boilCanvas = this.makeLayerCanvas('studio-canvas studio-canvas--boil');
    this.outlineCanvas = this.makeLayerCanvas(
      'studio-canvas studio-canvas--outline',
    );
    this.grainCanvas = this.makeLayerCanvas(
      'studio-canvas studio-canvas--grain',
    );

    const pCtx = this.paintCanvas.getContext('2d', { willReadFrequently: true });
    const bCtx = this.boilCanvas.getContext('2d');
    const oCtx = this.outlineCanvas.getContext('2d');
    const gCtx = this.grainCanvas.getContext('2d');

    if (!pCtx || !bCtx || !oCtx || !gCtx) {
      throw new Error('CrayonStudio could not initialize 2D canvas contexts');
    }
    this.paintCtx = pCtx;
    this.boilCtx = bCtx;
    this.outlineCtx = oCtx;
    this.grainCtx = gCtx;

    // Stamp tray floating neatly at top of paper when Stamp tool is active
    this.stampDrawer = el('div', 'studio-stamp-drawer');
    this.stampDrawer.setAttribute('role', 'group');
    this.stampDrawer.setAttribute('aria-label', 'Choose a living crayon stamp');
    this.stampDrawer.hidden = true;
    for (const st of STAMP_DEFS) {
      const chip = el('button', 'studio-stamp-chip');
      chip.type = 'button';
      chip.setAttribute('aria-pressed', String(st.id === this.activeStamp));
      chip.textContent = `${st.icon} ${st.label}`;
      chip.addEventListener('click', () => {
        this.callbacks.onPlaySfx?.('click');
        this.setStamp(st.id);
      });
      this.stampButtons.set(st.id, chip);
      this.stampDrawer.appendChild(chip);
    }

    this.toastEl = el('div', 'studio-toast animate-pop-in');
    this.toastEl.hidden = true;
    this.toastEl.setAttribute('role', 'status');

    this.boardEl.append(
      this.paintCanvas,
      this.boilCanvas,
      this.outlineCanvas,
      this.grainCanvas,
      this.stampDrawer,
      this.toastEl,
    );
    stageWrap.appendChild(this.boardEl);

    // ------------------------------------------------------------------
    // 4. BOTTOM CRAYON BOX (10 Authentic Emma Crayon Swatches)
    // ------------------------------------------------------------------
    const crayonBox = el('div', 'studio-crayon-box');
    crayonBox.setAttribute('role', 'group');
    crayonBox.setAttribute('aria-label', "Emma's crayon color box");

    for (const swatch of EMMA_CRAYON_SWATCHES) {
      const btn = el(
        'button',
        `crayon-swatch${swatch.starry ? ' crayon-swatch--starry' : ''}`,
      );
      btn.type = 'button';
      btn.style.setProperty('--swatch-color', swatch.hex);
      btn.setAttribute('aria-label', swatch.name);
      btn.setAttribute('aria-pressed', String(swatch.hex === this.activeColor));

      const tip = el('span', 'crayon-swatch__tip');
      const body = el('span', 'crayon-swatch__body');
      const wrap = el('span', 'crayon-swatch__wrapper');
      body.appendChild(wrap);
      btn.append(tip, body);

      btn.addEventListener('click', () => {
        this.callbacks.onPlaySfx?.('click');
        this.setColor(swatch.hex, Boolean(swatch.starry));
      });
      this.swatchButtons.set(swatch.hex, btn);
      crayonBox.appendChild(btn);
    }

    // ------------------------------------------------------------------
    // 5. SAFE CLEAR PAGE CONFIRMATION <dialog>
    // ------------------------------------------------------------------
    this.clearDialog = document.createElement('dialog');
    this.clearDialog.className = 'sketch-modal';
    this.clearDialog.setAttribute('aria-labelledby', 'studio-clear-title');
    const clearTitle = el(
      'h1',
      'sketch-modal__title',
      '📄 Flip to a fresh blank sheet?',
    );
    clearTitle.id = 'studio-clear-title';
    const clearCopy = el(
      'p',
      'storybook-text',
      'Tip: You can tap Save first if you want to hang this picture in Emma’s Keepsake Gallery!',
    );
    const clearActions = el('div', 'sketch-modal__actions');
    const confirmClearBtn = el(
      'button',
      'crayon-btn crayon-btn--primary',
      '✨ Fresh Paper!',
    );
    confirmClearBtn.type = 'button';
    confirmClearBtn.addEventListener('click', () => {
      void closeDialogSmoothly(this.clearDialog, 'clear');
      this.clearWithPageFlip();
    });
    const cancelClearBtn = el('button', 'crayon-btn', 'Keep Drawing');
    cancelClearBtn.type = 'button';
    cancelClearBtn.autofocus = true;
    cancelClearBtn.addEventListener('click', () => {
      void closeDialogSmoothly(this.clearDialog, 'cancel');
    });
    clearActions.append(confirmClearBtn, cancelClearBtn);
    this.clearDialog.append(clearTitle, clearCopy, clearActions);
    this.cleanupClearModal = wireSketchModal(this.clearDialog, {
      lightDismiss: true,
    });

    this.element.append(
      topbar,
      toolsRail,
      stageWrap,
      crayonBox,
      this.clearDialog,
    );

    // Initialize clean cream sketchbook paper & load paper grain texture
    this.fillCreamPaper();
    this.loadPaperGrain();
    this.updateUndoButtonState();

    // Wire pointer drawing events on paintCanvas
    this.paintCanvas.addEventListener('pointerdown', this.handlePointerDown);
    this.paintCanvas.addEventListener('pointermove', this.handlePointerMove);
    this.paintCanvas.addEventListener('pointerup', this.handlePointerUp);
    this.paintCanvas.addEventListener('pointercancel', this.handlePointerUp);
    window.addEventListener('keydown', this.handleKeyDown);
  }

  public show(): void {
    this.element.hidden = false;
    this.startBoilLoop();
    this.renderBoilStamps(0);
    announceForScreenReader(STUDIO_AND_GALLERY_COPY.studioWelcome.text);
  }

  public hide(): void {
    this.element.hidden = true;
    this.stopBoilLoop();
    if (this.clearDialog.open) {
      this.clearDialog.close();
    }
  }

  // ==========================================================================
  // Tool, Color, Size, Stamp & Coloring-Book Controls
  // ==========================================================================

  private setTool(tool: StudioToolId): void {
    this.activeTool = tool;
    for (const [id, btn] of this.toolButtons) {
      btn.setAttribute('aria-pressed', String(id === tool));
    }
    this.stampDrawer.hidden = tool !== 'stamp';
    this.paintCanvas.style.cursor = tool === 'stamp' ? 'copy' : 'crosshair';
  }

  private setColor(hex: string, starry: boolean): void {
    this.activeColor = hex;
    this.activeColorIsStarry = starry;
    for (const [key, btn] of this.swatchButtons) {
      btn.setAttribute('aria-pressed', String(key === hex));
    }
    if (this.activeTool === 'eraser' || this.activeTool === 'smudge') {
      this.setTool('crayon');
    }
  }

  private setBrushSize(size: number): void {
    this.activeSize = size;
    for (const [s, btn] of this.sizeButtons) {
      btn.setAttribute('aria-pressed', String(s === size));
    }
  }

  private setStamp(stamp: StudioStampId): void {
    this.activeStamp = stamp;
    for (const [id, btn] of this.stampButtons) {
      btn.setAttribute('aria-pressed', String(id === stamp));
    }
  }

  private setOutline(outline: StudioOutlineId): void {
    this.activeOutline = outline;
    for (const [id, btn] of this.outlineButtons) {
      btn.setAttribute('aria-pressed', String(id === outline));
    }
    this.renderColoringOutline(outline);
  }

  // ==========================================================================
  // Pointer Input & Real-Time Tactile Wax-Crayon Brush Engine
  // ==========================================================================

  private toCanvasPoint(event: PointerEvent): { x: number; y: number } {
    const rect = this.paintCanvas.getBoundingClientRect();
    const scaleX = LOGICAL_WIDTH / Math.max(1, rect.width);
    const scaleY = LOGICAL_HEIGHT / Math.max(1, rect.height);
    return {
      x: (event.clientX - rect.left) * scaleX,
      y: (event.clientY - rect.top) * scaleY,
    };
  }

  private readonly handlePointerDown = (event: PointerEvent): void => {
    if (event.button !== 0 && event.pointerType === 'mouse') return;
    event.preventDefault();

    try {
      this.paintCanvas.setPointerCapture(event.pointerId);
    } catch {
      // ignore if capture unavailable
    }

    this.pushUndoSnapshot();
    const pt = this.toCanvasPoint(event);

    if (this.activeTool === 'stamp') {
      this.placeStampAt(pt.x, pt.y);
      this.callbacks.onPlaySfx?.('stamp');
      return;
    }

    this.isDrawing = true;
    this.activePointerId = event.pointerId;
    this.lastPoint = pt;

    this.dabToolAt(pt.x, pt.y, pt.x, pt.y, event.pressure || 0.7);
  };

  private readonly handlePointerMove = (event: PointerEvent): void => {
    if (!this.isDrawing || event.pointerId !== this.activePointerId) return;
    event.preventDefault();

    const pt = this.toCanvasPoint(event);
    const prev = this.lastPoint ?? pt;
    const dx = pt.x - prev.x;
    const dy = pt.y - prev.y;
    const dist = Math.hypot(dx, dy);

    const step = Math.max(2.5, this.activeSize * 0.22);
    const steps = Math.max(1, Math.ceil(dist / step));

    for (let i = 1; i <= steps; i += 1) {
      const t = i / steps;
      const x = prev.x + dx * t;
      const y = prev.y + dy * t;
      this.dabToolAt(x, y, prev.x, prev.y, event.pressure || 0.72);
    }

    if (
      dist >= 4 &&
      (this.activeTool === 'crayon' ||
        this.activeTool === 'rainbow' ||
        this.activeTool === 'smudge' ||
        this.activeTool === 'eraser')
    ) {
      const nowMs = performance.now();
      if (nowMs - this.lastDrawSfxMs >= 95) {
        this.lastDrawSfxMs = nowMs;
        this.callbacks.onPlaySfx?.('draw');
      }
    }

    this.lastPoint = pt;
  };

  private readonly handlePointerUp = (event: PointerEvent): void => {
    if (event.pointerId !== this.activePointerId) return;
    this.isDrawing = false;
    this.activePointerId = null;
    this.lastPoint = null;
  };

  private dabToolAt(
    x: number,
    y: number,
    prevX: number,
    prevY: number,
    pressure: number,
  ): void {
    const p = Math.max(0.35, Math.min(1, pressure));

    if (this.activeTool === 'crayon') {
      this.drawWaxCrayonDab(x, y, this.activeSize, this.activeColor, p);
      if (this.activeColorIsStarry && Math.random() < 0.14) {
        this.drawMiniStar(
          this.paintCtx,
          x + (Math.random() - 0.5) * this.activeSize * 1.1,
          y + (Math.random() - 0.5) * this.activeSize * 1.1,
          3.5 + Math.random() * 4,
          CrayonPalette.sunGold,
        );
      }
      return;
    }

    if (this.activeTool === 'rainbow') {
      this.rainbowDistance += Math.max(2, Math.hypot(x - prevX, y - prevY) * 0.18);
      const color = this.sampleRainbowColor(this.rainbowDistance * 0.015);
      this.drawWaxCrayonDab(x, y, this.activeSize * 1.08, color, Math.max(0.75, p));
      return;
    }

    if (this.activeTool === 'smudge') {
      this.drawSmudgeDab(x, y, prevX, prevY, this.activeSize * 1.35);
      return;
    }

    if (this.activeTool === 'sparkle') {
      this.sparkleCarry += Math.max(3, Math.hypot(x - prevX, y - prevY));
      if (this.sparkleCarry >= this.activeSize * 0.85) {
        this.sparkleCarry = 0;
        this.drawSparkleBurst(x, y, this.activeSize);
        this.callbacks.onPlaySfx?.('sparkle');
      }
      return;
    }

    if (this.activeTool === 'eraser') {
      this.drawEraserDab(x, y, this.activeSize * 1.35);
    }
  }

  /**
   * Authentic toothy wax-crayon dab: scatters fine pigment wax flecks gated by
   * the persistent cold-press paper-tooth heightmap so strokes build up organically!
   */
  private drawWaxCrayonDab(
    cx: number,
    cy: number,
    diameter: number,
    color: string,
    pressure: number,
  ): void {
    const ctx = this.paintCtx;
    const radius = diameter * 0.5;
    const [r, g, b] = hexToRgb(color);

    // Subtle soft waxy base tint so overlapping passes glaze naturally
    ctx.save();
    ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${0.075 * pressure})`;
    ctx.beginPath();
    ctx.arc(cx, cy, radius * 0.82, 0, Math.PI * 2);
    ctx.fill();

    // Stippled wax-grain flecks modulated by paper tooth peaks
    const grainCount = Math.floor(Math.max(18, diameter * 2.1 * pressure));
    for (let i = 0; i < grainCount; i += 1) {
      const angle = Math.random() * Math.PI * 2;
      const dist = Math.sqrt(Math.random()) * radius;
      const gx = cx + Math.cos(angle) * dist;
      const gy = cy + Math.sin(angle) * dist;

      const tooth = this.sampleTooth(gx, gy);
      // Higher tooth catches more wax; paper valleys skip pigment cleanly!
      if (tooth + pressure * 0.35 < 0.62) continue;

      const edgeFalloff = 1 - (dist / (radius + 0.01)) * 0.55;
      const alpha = Math.min(0.92, (0.28 + tooth * 0.55) * edgeFalloff * pressure);
      const fleckSize = 1.4 + Math.random() * Math.max(1.8, radius * 0.14);

      ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(3)})`;
      ctx.fillRect(gx - fleckSize * 0.5, gy - fleckSize * 0.5, fleckSize, fleckSize);
    }
    ctx.restore();
  }

  /**
   * Fluffy Smudge Blender: samples existing pastel pigment right behind the
   * fingertip and gently blends it forward with soft circular dabs.
   */
  private drawSmudgeDab(
    x: number,
    y: number,
    prevX: number,
    prevY: number,
    diameter: number,
  ): void {
    const ctx = this.paintCtx;
    const rad = Math.max(8, Math.round(diameter * 0.5));
    const sx = Math.max(0, Math.min(LOGICAL_WIDTH - 1, Math.round(prevX)));
    const sy = Math.max(0, Math.min(LOGICAL_HEIGHT - 1, Math.round(prevY)));

    try {
      const px = ctx.getImageData(sx, sy, 1, 1).data;
      const r = px[0];
      const g = px[1];
      const b = px[2];
      const grad = ctx.createRadialGradient(x, y, rad * 0.1, x, y, rad);
      grad.addColorStop(0, `rgba(${r}, ${g}, ${b}, 0.28)`);
      grad.addColorStop(0.7, `rgba(${r}, ${g}, ${b}, 0.11)`);
      grad.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);

      ctx.save();
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(x, y, rad, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } catch {
      // ignore bounds errors
    }
  }

  private drawSparkleBurst(x: number, y: number, size: number): void {
    const ctx = this.paintCtx;
    const palette = [
      CrayonPalette.sunGold,
      CrayonPalette.creaturePink,
      CrayonPalette.rainbow.blue,
      CrayonPalette.rainbow.violet,
      CrayonPalette.rainbow.orange,
      CrayonPalette.rainbow.green,
    ];
    const spread = size * 1.45;
    const count = 3 + Math.floor(Math.random() * 3);

    for (let i = 0; i < count; i += 1) {
      const px = x + (Math.random() - 0.5) * spread * 2;
      const py = y + (Math.random() - 0.5) * spread * 2;
      const color = palette[Math.floor(Math.random() * palette.length)];
      const starSize = 5 + Math.random() * (size * 0.45);
      if (Math.random() < 0.25) {
        this.drawMiniHeart(ctx, px, py, starSize * 0.85, color);
      } else {
        this.drawMiniStar(ctx, px, py, starSize, color);
      }
    }
  }

  private drawEraserDab(x: number, y: number, diameter: number): void {
    const ctx = this.paintCtx;
    const radius = diameter * 0.5;
    const [r, g, b] = hexToRgb(CrayonPalette.paperCream);

    ctx.save();
    ctx.fillStyle = `rgba(${r}, ${g}, ${b}, 0.88)`;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Also allow gently erasing placed living stamps touched by the eraser
    const beforeLen = this.placedStamps.length;
    this.placedStamps = this.placedStamps.filter(
      (st) => Math.hypot(st.x - x, st.y - y) > radius + 24,
    );
    if (this.placedStamps.length !== beforeLen) {
      this.renderBoilStamps(Math.max(0, this.lastBoilFrame));
    }
  }

  private placeStampAt(x: number, y: number): void {
    const scale =
      this.activeSize <= 12 ? 0.78 : this.activeSize >= 36 ? 1.32 : 1.04;
    this.placedStamps.push({
      id: `st-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      kind: this.activeStamp,
      x,
      y,
      scale,
      color: this.activeColor,
      seed: Math.floor(Math.random() * 10000),
    });
    this.renderBoilStamps(Math.max(0, this.lastBoilFrame));
  }

  // ==========================================================================
  // Living 3-Frame Boil-Animated Crayon Stamps (~8.5fps hand-drawn charm!)
  // ==========================================================================

  private startBoilLoop(): void {
    if (this.rafId !== null) return;
    const tick = (nowMs: number): void => {
      if (this.element.hidden) {
        this.rafId = null;
        return;
      }
      const boilFrame = this.reducedMotion
        ? 0
        : Math.floor((nowMs / 1000) * 8.5) % 3;
      if (boilFrame !== this.lastBoilFrame) {
        this.lastBoilFrame = boilFrame;
        this.renderBoilStamps(boilFrame);
      }
      this.rafId = window.requestAnimationFrame(tick);
    };
    this.rafId = window.requestAnimationFrame(tick);
  }

  private stopBoilLoop(): void {
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  private renderBoilStamps(boilFrame: number, targetCtx = this.boilCtx): void {
    if (targetCtx === this.boilCtx) {
      targetCtx.clearRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);
    }
    for (const stamp of this.placedStamps) {
      this.drawStamp(targetCtx, stamp, boilFrame);
    }
  }

  private drawStamp(
    ctx: CanvasRenderingContext2D,
    stamp: PlacedStamp,
    boilFrame: number,
  ): void {
    const jx = (seededRand(stamp.seed + boilFrame * 13) - 0.5) * 2.2;
    const jy = (seededRand(stamp.seed + boilFrame * 29 + 7) - 0.5) * 2.2;
    const rot = (seededRand(stamp.seed + boilFrame * 41) - 0.5) * 0.045;

    ctx.save();
    ctx.translate(stamp.x + jx, stamp.y + jy);
    ctx.rotate(rot);
    ctx.scale(stamp.scale, stamp.scale);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    switch (stamp.kind) {
      case 'wigglebean':
        this.drawStampWigglebean(ctx, boilFrame);
        break;
      case 'spiral-sun':
        this.drawStampSpiralSun(ctx);
        break;
      case 'rainbow-arc':
        this.drawStampRainbowArc(ctx);
        break;
      case 'bouncy-berry':
        this.drawStampBouncyBerry(ctx);
        break;
      case 'leafy-loop':
        this.drawStampLeafyLoop(ctx);
        break;
      case 'grumble-smudge':
        this.drawStampGrumbleSmudge(ctx);
        break;
      case 'heart':
        this.drawMiniHeart(ctx, 0, 0, 34, stamp.color);
        break;
      case 'flower':
        this.drawStampFlower(ctx, stamp.color);
        break;
    }

    ctx.restore();
  }

  private drawStampWigglebean(
    ctx: CanvasRenderingContext2D,
    boilFrame: number,
  ): void {
    // 18 wiggly tapered indigo crayon legs radiating outward (SPEC-1 contrast #5E58A0)
    ctx.strokeStyle = '#5E58A0';
    ctx.lineWidth = 3.8;
    for (let i = 0; i < 18; i += 1) {
      const a = (i / 18) * Math.PI * 1.72 + Math.PI * 0.14;
      const sx = Math.cos(a) * 27;
      const sy = Math.sin(a) * 38;
      const wiggle = Math.sin(boilFrame * 2.1 + i) * 3.2;
      const ex = sx + Math.cos(a) * 20;
      const ey = sy + Math.sin(a) * 18 + wiggle;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.quadraticCurveTo((sx + ex) * 0.5, (sy + ey) * 0.5 - 3, ex, ey);
      ctx.stroke();
    }

    // Opaque warm cream-paper oval (#FFFBF3) with SPEC-1 dusty-rose core (#B4527F) + soft feathered pink (#E59DBB)
    ctx.fillStyle = '#FFFBF3';
    ctx.beginPath();
    ctx.ellipse(0, 0, 28, 40, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#E59DBB';
    ctx.lineWidth = 7.2;
    ctx.stroke();
    ctx.strokeStyle = '#B4527F';
    ctx.lineWidth = 4.2;
    ctx.stroke();

    // Pointed cat ears + signature charcoal crossbar on left ear
    ctx.strokeStyle = '#B4527F';
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.moveTo(-22, -26);
    ctx.lineTo(-27, -49);
    ctx.lineTo(-9, -37);
    ctx.moveTo(8, -37);
    ctx.lineTo(19, -48);
    ctx.lineTo(22, -27);
    ctx.stroke();

    ctx.strokeStyle = '#3F3A35';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-25, -36);
    ctx.lineTo(-11, -36);
    ctx.stroke();

    // 3 charcoal spiky hair tufts
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(-8, -39);
    ctx.quadraticCurveTo(-13, -53, -9, -58);
    ctx.moveTo(0, -40);
    ctx.quadraticCurveTo(2, -55, 0, -61);
    ctx.moveTo(7, -39);
    ctx.quadraticCurveTo(11, -52, 14, -56);
    ctx.stroke();

    // Wide rose-pink eyes & wavy smile
    ctx.strokeStyle = '#B4527F';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(-9, -15, 6.5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(9, -16, 7.5, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = '#B4527F';
    ctx.beginPath();
    ctx.arc(-9, -15, 2.2, 0, Math.PI * 2);
    ctx.arc(9, -16, 2.3, 0, Math.PI * 2);
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(-14, -3);
    ctx.quadraticCurveTo(-5, 3, 2, -2);
    ctx.quadraticCurveTo(9, -6, 15, -2);
    ctx.stroke();

    // Dense scribbled royal-indigo tummy
    ctx.strokeStyle = CrayonPalette.creatureTummy;
    ctx.lineWidth = 5;
    ctx.beginPath();
    for (let y = 4; y <= 21; y += 4.2) {
      ctx.moveTo(-14 + (y % 3), y);
      ctx.lineTo(14 - ((y + 1) % 3), y + 2);
    }
    ctx.stroke();

    // Emerald green belly sprout
    ctx.fillStyle = CrayonPalette.creatureSprout;
    ctx.beginPath();
    ctx.arc(4, 29, 7.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = CrayonPalette.creatureSprout;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(8, 25);
    ctx.lineTo(15, 19);
    ctx.stroke();
  }

  private drawStampSpiralSun(ctx: CanvasRenderingContext2D): void {
    // Two hanging yellow ray loops
    ctx.strokeStyle = CrayonPalette.sunGold;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.ellipse(-9, 26, 9, 20, 0.14, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(11, 28, 8, 19, -0.15, 0, Math.PI * 2);
    ctx.stroke();

    // Terracotta 2.5-turn inward spiral
    ctx.strokeStyle = CrayonPalette.terracotta;
    ctx.lineWidth = 6;
    ctx.beginPath();
    for (let t = 0; t <= 1; t += 0.02) {
      const a = t * Math.PI * 5.2;
      const r = 4 + t * 28;
      const x = Math.cos(a) * r;
      const y = -8 + Math.sin(a) * r;
      if (t === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  private drawStampRainbowArc(ctx: CanvasRenderingContext2D): void {
    // Exactly 6 Emma rainbow bands: 5 outer arches wrapping the filled red hearth core!
    const outerFive = [
      CrayonPalette.rainbow.violet,
      CrayonPalette.rainbow.blue,
      CrayonPalette.rainbow.green,
      CrayonPalette.rainbow.yellow,
      CrayonPalette.rainbow.orange,
    ];
    outerFive.forEach((col, i) => {
      const r = 48 - i * 6.8;
      ctx.strokeStyle = col;
      ctx.lineWidth = 6.2;
      ctx.beginPath();
      ctx.arc(0, 22, r, Math.PI, 0, false);
      ctx.stroke();
    });
    // 6th band: Emma's blazing red hearth dome core
    ctx.fillStyle = CrayonPalette.rainbow.red;
    ctx.beginPath();
    ctx.arc(0, 22, 16, Math.PI, 0, false);
    ctx.closePath();
    ctx.fill();
  }

  private drawStampBouncyBerry(ctx: CanvasRenderingContext2D): void {
    ctx.fillStyle = CrayonPalette.rainbow.red;
    ctx.strokeStyle = CrayonPalette.creatureHair;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 4, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Antennae
    ctx.beginPath();
    ctx.moveTo(-8, -18);
    ctx.quadraticCurveTo(-18, -34, -22, -30);
    ctx.moveTo(8, -18);
    ctx.quadraticCurveTo(18, -34, 22, -30);
    ctx.stroke();

    // Happy eyes & smile
    ctx.fillStyle = '#fffef9';
    ctx.beginPath();
    ctx.arc(-8, 0, 5, 0, Math.PI * 2);
    ctx.arc(8, 0, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = CrayonPalette.creatureHair;
    ctx.beginPath();
    ctx.arc(-7, 0, 2.2, 0, Math.PI * 2);
    ctx.arc(9, 0, 2.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(0, 8, 7, 0.1 * Math.PI, 0.9 * Math.PI);
    ctx.stroke();
  }

  private drawStampLeafyLoop(ctx: CanvasRenderingContext2D): void {
    ctx.fillStyle = CrayonPalette.rainbow.green;
    ctx.strokeStyle = CrayonPalette.rainbowDeep.green;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.ellipse(0, 6, 26, 20, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Cute frog eyes + head sprout
    ctx.fillStyle = '#fffef9';
    ctx.beginPath();
    ctx.arc(-11, -12, 8, 0, Math.PI * 2);
    ctx.arc(11, -12, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = CrayonPalette.creatureHair;
    ctx.beginPath();
    ctx.arc(-10, -12, 3, 0, Math.PI * 2);
    ctx.arc(10, -12, 3, 0, Math.PI * 2);
    ctx.fill();

    // Sprout leaf on top
    ctx.strokeStyle = CrayonPalette.creatureSprout;
    ctx.beginPath();
    ctx.moveTo(0, -14);
    ctx.quadraticCurveTo(4, -28, 12, -26);
    ctx.stroke();
  }

  private drawStampGrumbleSmudge(ctx: CanvasRenderingContext2D): void {
    // Fluffy cocoa-plum cloud puffs
    ctx.fillStyle = CrayonPalette.smudgePlum;
    ctx.strokeStyle = CrayonPalette.smudgeCocoa;
    ctx.lineWidth = 4.5;
    const puffs: ReadonlyArray<[number, number, number]> = [
      [-18, 4, 17],
      [18, 4, 17],
      [-9, -12, 18],
      [11, -11, 17],
      [0, 6, 20],
    ];
    ctx.beginPath();
    for (const [px, py, r] of puffs) {
      ctx.moveTo(px + r, py);
      ctx.arc(px, py, r, 0, Math.PI * 2);
    }
    ctx.fill();
    ctx.stroke();

    // Rosy happy cheeks & joyful ^ ^ smile!
    ctx.fillStyle = CrayonPalette.creaturePinkSoft;
    ctx.beginPath();
    ctx.arc(-14, 6, 5.5, 0, Math.PI * 2);
    ctx.arc(14, 6, 5.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#fffef9';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(-9, -2, 4.5, Math.PI * 1.1, Math.PI * 1.9);
    ctx.moveTo(5, -2);
    ctx.arc(9, -2, 4.5, Math.PI * 1.1, Math.PI * 1.9);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 7, 7, 0.1 * Math.PI, 0.9 * Math.PI);
    ctx.stroke();
  }

  private drawStampFlower(ctx: CanvasRenderingContext2D, color: string): void {
    // Stem
    ctx.strokeStyle = CrayonPalette.rainbow.green;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(0, 8);
    ctx.quadraticCurveTo(4, 26, -2, 42);
    ctx.stroke();

    // 6 joyful petals
    ctx.fillStyle = color;
    ctx.strokeStyle = CrayonPalette.creatureHair;
    ctx.lineWidth = 3;
    for (let i = 0; i < 6; i += 1) {
      const a = (i / 6) * Math.PI * 2;
      ctx.beginPath();
      ctx.ellipse(
        Math.cos(a) * 16,
        Math.sin(a) * 16 - 4,
        11,
        8,
        a,
        0,
        Math.PI * 2,
      );
      ctx.fill();
      ctx.stroke();
    }
    ctx.fillStyle = CrayonPalette.sunGold;
    ctx.beginPath();
    ctx.arc(0, -4, 9.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  private drawMiniStar(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    radius: number,
    color: string,
  ): void {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = color;
    ctx.beginPath();
    for (let i = 0; i < 10; i += 1) {
      const a = (i * Math.PI) / 5 - Math.PI / 2;
      const r = i % 2 === 0 ? radius : radius * 0.44;
      if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  private drawMiniHeart(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    size: number,
    color: string,
  ): void {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = color;
    ctx.strokeStyle = CrayonPalette.creatureHair;
    ctx.lineWidth = Math.max(2, size * 0.08);
    ctx.beginPath();
    ctx.moveTo(0, size * 0.38);
    ctx.bezierCurveTo(-size, -size * 0.15, -size * 0.6, -size * 0.9, 0, -size * 0.35);
    ctx.bezierCurveTo(size * 0.6, -size * 0.9, size, -size * 0.15, 0, size * 0.38);
    ctx.closePath();
    ctx.fill();
    if (size > 16) ctx.stroke();
    ctx.restore();
  }

  // ==========================================================================
  // 4 Hand-Drawn Coloring-Book Outlines (Multiply Overlay — Never Erased!)
  // ==========================================================================

  private renderColoringOutline(outline: StudioOutlineId): void {
    const ctx = this.outlineCtx;
    ctx.clearRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);
    if (outline === 'blank') return;

    ctx.save();
    ctx.strokeStyle = '#6D635B';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 6;
    ctx.setLineDash([12, 8]);

    if (outline === 'wigglebean') {
      // Giant friendly coloring-book Wigglebean centered on page
      ctx.translate(LOGICAL_WIDTH * 0.5, LOGICAL_HEIGHT * 0.53);
      ctx.scale(4.1, 4.1);
      ctx.beginPath();
      ctx.ellipse(0, 0, 32, 44, 0, 0, Math.PI * 2);
      ctx.stroke();

      // Ears + left crossbar
      ctx.beginPath();
      ctx.moveTo(-24, -29);
      ctx.lineTo(-30, -56);
      ctx.lineTo(-10, -41);
      ctx.moveTo(9, -41);
      ctx.lineTo(22, -55);
      ctx.lineTo(25, -30);
      ctx.moveTo(-27, -40);
      ctx.lineTo(-13, -40);
      ctx.stroke();

      // 3 Hair tufts
      ctx.beginPath();
      ctx.moveTo(-8, -44);
      ctx.quadraticCurveTo(-14, -62, -9, -68);
      ctx.moveTo(0, -45);
      ctx.quadraticCurveTo(3, -64, 0, -71);
      ctx.moveTo(8, -44);
      ctx.quadraticCurveTo(13, -60, 17, -65);
      ctx.stroke();

      // Eyes, wavy smile, tummy circle & belly sprout
      ctx.setLineDash([]);
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.arc(-11, -17, 7, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(11, -18, 8.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-16, -2);
      ctx.quadraticCurveTo(-5, 5, 3, -1);
      ctx.quadraticCurveTo(11, -6, 17, -1);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(0, 14, 17, 11, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(5, 33, 8, 0, Math.PI * 2);
      ctx.moveTo(10, 28);
      ctx.lineTo(18, 20);
      ctx.stroke();

      // 18 wiggly legs
      for (let i = 0; i < 18; i += 1) {
        const a = (i / 18) * Math.PI * 1.7 + Math.PI * 0.15;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * 32, Math.sin(a) * 43);
        ctx.lineTo(Math.cos(a) * 56, Math.sin(a) * 62);
        ctx.stroke();
      }
    } else if (outline === 'rainbow') {
      // Emma's 6-Band Rainbow + Spiral Sun + Zigzags + Hills
      ctx.setLineDash([14, 9]);
      ctx.lineWidth = 6;
      const cx = LOGICAL_WIDTH * 0.46;
      const cy = LOGICAL_HEIGHT * 0.78;
      for (let i = 0; i < 6; i += 1) {
        ctx.beginPath();
        ctx.arc(cx, cy, 380 - i * 48, Math.PI, 0, false);
        ctx.stroke();
      }
      // Meadow ground line
      ctx.beginPath();
      ctx.moveTo(40, cy);
      ctx.quadraticCurveTo(LOGICAL_WIDTH * 0.5, cy - 35, LOGICAL_WIDTH - 40, cy);
      ctx.stroke();

      // Spiral Sun on right
      ctx.setLineDash([]);
      ctx.beginPath();
      for (let t = 0; t <= 1; t += 0.02) {
        const a = t * Math.PI * 5;
        const r = 10 + t * 82;
        const x = LOGICAL_WIDTH * 0.84 + Math.cos(a) * r;
        const y = LOGICAL_HEIGHT * 0.28 + Math.sin(a) * r;
        if (t === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();

      // Left pink-style zigzag guide
      ctx.beginPath();
      ctx.moveTo(85, 290);
      ctx.lineTo(175, 235);
      ctx.lineTo(105, 195);
      ctx.lineTo(205, 130);
      ctx.stroke();
    } else if (outline === 'hug') {
      // Color the Hug! Wigglebean + blushing Grumble-Smudge + floating hearts
      ctx.setLineDash([12, 8]);
      ctx.lineWidth = 6;
      // Rainbow backdrop guide
      ctx.beginPath();
      ctx.arc(LOGICAL_WIDTH * 0.5, LOGICAL_HEIGHT * 0.88, 430, Math.PI, 0, false);
      ctx.stroke();

      // Wigglebean on left-center
      ctx.beginPath();
      ctx.ellipse(470, 460, 120, 175, 0, 0, Math.PI * 2);
      ctx.stroke();
      // Cat ears
      ctx.beginPath();
      ctx.moveTo(380, 345);
      ctx.lineTo(355, 250);
      ctx.lineTo(435, 300);
      ctx.moveTo(500, 300);
      ctx.lineTo(555, 250);
      ctx.lineTo(565, 345);
      ctx.stroke();

      // Grumble-Smudge cloud snug inside Wigglebean's hug
      ctx.setLineDash([]);
      const puffs: ReadonlyArray<[number, number, number]> = [
        [630, 445, 72],
        [720, 455, 68],
        [670, 385, 72],
        [675, 495, 66],
      ];
      ctx.beginPath();
      for (const [px, py, r] of puffs) {
        ctx.moveTo(px + r, py);
        ctx.arc(px, py, r, 0, Math.PI * 2);
      }
      ctx.stroke();

      // Wrapping hugging legs reaching across Grumble-Smudge
      for (let i = 0; i < 6; i += 1) {
        const y = 395 + i * 34;
        ctx.beginPath();
        ctx.moveTo(575, y);
        ctx.quadraticCurveTo(645, y - 14, 710, y + 8);
        ctx.stroke();
      }

      // Floating hearts overhead
      this.drawOutlineHeart(ctx, 645, 240, 44);
      this.drawOutlineHeart(ctx, 745, 290, 34);
      this.drawOutlineHeart(ctx, 560, 200, 30);
    }

    ctx.restore();
  }

  private drawOutlineHeart(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    size: number,
  ): void {
    ctx.save();
    ctx.translate(x, y);
    ctx.beginPath();
    ctx.moveTo(0, size * 0.4);
    ctx.bezierCurveTo(-size, -size * 0.1, -size * 0.6, -size * 0.85, 0, -size * 0.35);
    ctx.bezierCurveTo(size * 0.6, -size * 0.85, size, -size * 0.1, 0, size * 0.4);
    ctx.closePath();
    ctx.stroke();
    ctx.restore();
  }

  // ==========================================================================
  // Undo, Page-Flip Clear, Save to Gallery & Download PNG
  // ==========================================================================

  private pushUndoSnapshot(): void {
    try {
      const imageData = this.paintCtx.getImageData(
        0,
        0,
        LOGICAL_WIDTH,
        LOGICAL_HEIGHT,
      );
      this.undoStack.push({
        imageData,
        stamps: this.placedStamps.map((s) => ({ ...s })),
      });
      if (this.undoStack.length > MAX_UNDO_STEPS) {
        this.undoStack.shift();
      }
      this.updateUndoButtonState();
    } catch {
      // ignore
    }
  }

  private undo(): void {
    const prev = this.undoStack.pop();
    if (!prev) {
      this.showToast('Nothing left to undo yet!');
      return;
    }
    this.callbacks.onPlaySfx?.('click');
    this.paintCtx.putImageData(prev.imageData, 0, 0);
    this.placedStamps = prev.stamps;
    this.renderBoilStamps(Math.max(0, this.lastBoilFrame));
    this.updateUndoButtonState();
  }

  private clearWithPageFlip(): void {
    this.pushUndoSnapshot();
    this.callbacks.onPlaySfx?.('page');

    // Playful animated paper-sheet page-flip wipe!
    const wipe = el('div', 'studio-wipe-sheet');
    wipe.setAttribute('aria-hidden', 'true');
    this.boardEl.appendChild(wipe);
    window.setTimeout(() => wipe.remove(), 600);

    this.fillCreamPaper();
    this.placedStamps = [];
    this.renderBoilStamps(0);
    this.showToast('✨ Fresh warm sketchbook paper ready!');
  }

  private composeMergedCanvas(): HTMLCanvasElement {
    const merged = document.createElement('canvas');
    merged.width = LOGICAL_WIDTH;
    merged.height = LOGICAL_HEIGHT;
    const ctx = merged.getContext('2d');
    if (!ctx) return this.paintCanvas;

    ctx.drawImage(this.paintCanvas, 0, 0);
    this.renderBoilStamps(0, ctx);

    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    ctx.globalAlpha = 0.84;
    ctx.drawImage(this.outlineCanvas, 0, 0);
    ctx.globalAlpha = 0.22;
    ctx.drawImage(this.grainCanvas, 0, 0);
    ctx.restore();

    return merged;
  }

  private saveToGallery(): void {
    const merged = this.composeMergedCanvas();

    // Create a crisp compact WebP/PNG data URL + smaller thumbnail for Keepsake Gallery
    let dataUrl = '';
    try {
      dataUrl = merged.toDataURL('image/webp', 0.86);
      if (!dataUrl.startsWith('data:image/webp')) {
        dataUrl = merged.toDataURL('image/png');
      }
    } catch {
      dataUrl = merged.toDataURL('image/png');
    }

    const thumbCanvas = document.createElement('canvas');
    thumbCanvas.width = 480;
    thumbCanvas.height = 320;
    const tCtx = thumbCanvas.getContext('2d');
    tCtx?.drawImage(merged, 0, 0, 480, 320);
    const thumbnailUrl = thumbCanvas.toDataURL('image/jpeg', 0.84);

    const now = Date.now();
    const outlineTitles: Record<StudioOutlineId, string> = {
      blank: "Emma's Sketchbook Masterpiece",
      wigglebean: "Emma's Painted Wigglebean",
      rainbow: "Emma's Magic Rainbow",
      hug: "Emma's Giant Tickle-Hug",
    };

    const artwork: StudioArtwork = {
      id: `emma-art-${now}`,
      title: outlineTitles[this.activeOutline],
      createdAt: now,
      dataUrl,
      thumbnailUrl,
    };

    if (this.callbacks.onSaveArtwork) {
      this.callbacks.onSaveArtwork(artwork);
    } else {
      saveFallbackArtwork(artwork);
    }

    this.callbacks.onPlaySfx?.('save');
    const cheers = STUDIO_AND_GALLERY_COPY.studioCheerToasts;
    const toastMsg = cheers[this.cheerIndex % cheers.length];
    this.cheerIndex += 1;
    this.showToast(toastMsg);
  }

  private downloadPng(): void {
    this.callbacks.onPlaySfx?.('save');
    const merged = this.composeMergedCanvas();
    const pngUrl = merged.toDataURL('image/png');
    const stamp = new Date().toISOString().slice(0, 10);
    const a = document.createElement('a');
    a.href = pngUrl;
    a.download = `emmas-crayon-drawing-${stamp}.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    this.showToast('💾 Downloaded Emma’s drawing PNG!');
  }

  private showToast(message: string): void {
    if (this.toastTimer !== null) {
      window.clearTimeout(this.toastTimer);
    }
    this.toastEl.textContent = message;
    this.toastEl.hidden = false;
    announceForScreenReader(message);
    this.toastTimer = window.setTimeout(() => {
      this.toastEl.hidden = true;
      this.toastTimer = null;
    }, 3400);
  }

  // ==========================================================================
  // Paper Grain, Tooth Map & Helpers
  // ==========================================================================

  private makeLayerCanvas(className: string): HTMLCanvasElement {
    const canvas = document.createElement('canvas');
    canvas.className = className;
    canvas.width = LOGICAL_WIDTH;
    canvas.height = LOGICAL_HEIGHT;
    return canvas;
  }

  private fillCreamPaper(): void {
    this.paintCtx.fillStyle = CrayonPalette.paperCream;
    this.paintCtx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);
  }

  private buildToothGrid(): void {
    for (let y = 0; y < 128; y += 1) {
      for (let x = 0; x < 128; x += 1) {
        const n1 = seededRand(x * 13.7 + y * 57.3);
        const n2 =
          Math.sin(x * 0.42 + Math.cos(y * 0.25)) * 0.25 +
          Math.cos(y * 0.37) * 0.2;
        this.toothGrid[y * 128 + x] = Math.max(0, Math.min(1, n1 * 0.72 + n2 * 0.28 + 0.14));
      }
    }
  }

  private sampleTooth(x: number, y: number): number {
    const ix = ((Math.floor(x) % 128) + 128) % 128;
    const iy = ((Math.floor(y) % 128) + 128) % 128;
    return this.toothGrid[iy * 128 + ix];
  }

  private sampleRainbowColor(t: number): string {
    const len = RAINBOW_CYCLE_RGB.length;
    const wrapped = ((t % len) + len) % len;
    const i0 = Math.floor(wrapped);
    const i1 = (i0 + 1) % len;
    const frac = wrapped - i0;
    const c0 = RAINBOW_CYCLE_RGB[i0];
    const c1 = RAINBOW_CYCLE_RGB[i1];
    const r = Math.round(c0[0] + (c1[0] - c0[0]) * frac);
    const g = Math.round(c0[1] + (c1[1] - c0[1]) * frac);
    const b = Math.round(c0[2] + (c1[2] - c0[2]) * frac);
    return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
  }

  private loadPaperGrain(): void {
    // Immediate procedural warm grain fallback
    this.drawProceduralGrain();

    const img = new Image();
    img.src = '/rainbow-sketchbook/assets/art/paper-grain.png';
    img.addEventListener('load', () => {
      this.paperGrainImage = img;
      const pattern = this.grainCtx.createPattern(img, 'repeat');
      if (pattern) {
        this.grainCtx.clearRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);
        this.grainCtx.fillStyle = pattern;
        this.grainCtx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);
      }
    });
  }

  private drawProceduralGrain(): void {
    const ctx = this.grainCtx;
    ctx.fillStyle = '#F7F3EC';
    ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);
    ctx.fillStyle = 'rgba(180, 164, 138, 0.14)';
    for (let i = 0; i < 2400; i += 1) {
      const x = seededRand(i * 3.1) * LOGICAL_WIDTH;
      const y = seededRand(i * 7.7 + 19) * LOGICAL_HEIGHT;
      ctx.fillRect(x, y, 2.5, 2.5);
    }
  }

  private updateUndoButtonState(): void {
    const empty = this.undoStack.length === 0;
    this.undoBtn.setAttribute('aria-disabled', String(empty));
    this.undoBtn.style.opacity = empty ? '0.6' : '1';
  }

  private readonly handleKeyDown = (event: KeyboardEvent): void => {
    if (this.element.hidden) return;
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') {
      event.preventDefault();
      this.undo();
    } else if (event.code === 'Escape' && !this.clearDialog.open) {
      event.preventDefault();
      this.callbacks.onClose();
    }
  };

  public hasPaperGrainLoaded(): boolean {
    return this.paperGrainImage !== null;
  }

  public destroy(): void {
    this.stopBoilLoop();
    if (this.toastTimer !== null) {
      window.clearTimeout(this.toastTimer);
    }
    this.paintCanvas.removeEventListener('pointerdown', this.handlePointerDown);
    this.paintCanvas.removeEventListener('pointermove', this.handlePointerMove);
    this.paintCanvas.removeEventListener('pointerup', this.handlePointerUp);
    this.paintCanvas.removeEventListener('pointercancel', this.handlePointerUp);
    window.removeEventListener('keydown', this.handleKeyDown);
    this.cleanupClearModal();
    this.element.remove();
  }
}
