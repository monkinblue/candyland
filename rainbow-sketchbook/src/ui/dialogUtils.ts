/**
 * Modern Web Guidance helpers for native <dialog>, light-dismiss fallbacks,
 * smooth top-layer exit animations, and accessible screen-reader announcements.
 */

let supportsDisplayTransitionCache: boolean | undefined;

function canTransitionDisplay(): boolean {
  if (supportsDisplayTransitionCache !== undefined) {
    return supportsDisplayTransitionCache;
  }
  if (
    typeof window === 'undefined' ||
    !window.CSS?.supports?.('transition-behavior', 'allow-discrete') ||
    !document.body
  ) {
    return false;
  }

  const probe = document.createElement('div');
  probe.style.cssText =
    'transition: display 1s allow-discrete !important; display: block;';
  document.body.appendChild(probe);
  // Trigger style computation so the discrete transition runs
  void getComputedStyle(probe).display;
  probe.style.display = 'none';
  supportsDisplayTransitionCache = getComputedStyle(probe).display === 'block';
  probe.remove();
  return supportsDisplayTransitionCache;
}

function supportsTopLayerExit(): boolean {
  return (
    typeof window !== 'undefined' &&
    Boolean(window.CSS?.supports?.('overlay', 'auto')) &&
    canTransitionDisplay()
  );
}

/**
 * Smoothly closes a native modal <dialog>, using the `data-closing` animation
 * settle fallback on browsers lacking `overlay` or discrete `display` transitions.
 */
export async function closeDialogSmoothly(
  dialog: HTMLDialogElement,
  returnValue?: string,
): Promise<void> {
  if (!dialog.open) return;

  if (!supportsTopLayerExit()) {
    dialog.setAttribute('data-closing', '');
    const animations =
      typeof dialog.getAnimations === 'function'
        ? dialog.getAnimations({ subtree: true })
        : [];
    if (animations.length > 0) {
      await Promise.race([
        Promise.allSettled(animations.map((a) => a.finished)),
        new Promise<void>((resolve) => {
          window.setTimeout(resolve, 450);
        }),
      ]);
    }
    if (!dialog.hasAttribute('data-closing')) return;
    dialog.removeAttribute('data-closing');
  }

  if (dialog.open) {
    dialog.close(returnValue);
  }
}

/**
 * Configures a native <dialog> for light dismiss (`closedby="any"`) with a
 * progressive pointer-bounds fallback where `HTMLDialogElement.prototype.closedBy`
 * is not yet supported, plus animated cancel routing.
 */
export function wireSketchModal(
  dialog: HTMLDialogElement,
  options: { lightDismiss?: boolean; onClose?: (returnValue: string) => void } = {},
): () => void {
  const { lightDismiss = true, onClose } = options;
  const cleanups: Array<() => void> = [];

  if (lightDismiss) {
    dialog.setAttribute('closedby', 'any');
  }

  const handleCancel = (event: Event): void => {
    event.preventDefault();
    void closeDialogSmoothly(dialog, '');
  };
  dialog.addEventListener('cancel', handleCancel);
  cleanups.push(() => dialog.removeEventListener('cancel', handleCancel));

  const handleClose = (): void => {
    const val = dialog.returnValue;
    dialog.returnValue = '';
    onClose?.(val);
  };
  dialog.addEventListener('close', handleClose);
  cleanups.push(() => dialog.removeEventListener('close', handleClose));

  // Progressive fallback for browsers without native `closedby="any"`
  if (
    lightDismiss &&
    typeof HTMLDialogElement !== 'undefined' &&
    !('closedBy' in HTMLDialogElement.prototype)
  ) {
    const isOutside = (e: PointerEvent): boolean => {
      const rect = dialog.getBoundingClientRect();
      return (
        e.clientX < rect.left ||
        e.clientX > rect.right ||
        e.clientY < rect.top ||
        e.clientY > rect.bottom
      );
    };

    let pressedOutside = false;
    const onPointerDown = (e: PointerEvent): void => {
      pressedOutside = isOutside(e);
    };
    const onPointerUp = (e: PointerEvent): void => {
      if (pressedOutside && isOutside(e)) {
        void closeDialogSmoothly(dialog, '');
      }
      pressedOutside = false;
    };

    dialog.addEventListener('pointerdown', onPointerDown);
    dialog.addEventListener('pointerup', onPointerUp);
    cleanups.push(() => {
      dialog.removeEventListener('pointerdown', onPointerDown);
      dialog.removeEventListener('pointerup', onPointerUp);
    });
  }

  return () => {
    for (const fn of cleanups) fn();
  };
}

let announceTimer: number | null = null;

/**
 * Announces polite status updates to the centralized `#sr-announcer` live region.
 */
export function announceForScreenReader(message: string): void {
  if (typeof document === 'undefined') return;
  const announcer = document.getElementById('sr-announcer');
  if (!announcer) return;

  if (announceTimer !== null) {
    window.clearTimeout(announceTimer);
  }
  announcer.textContent = '';
  announceTimer = window.setTimeout(() => {
    announcer.textContent = message;
    announceTimer = null;
  }, 60);
}

/**
 * Helper to create a clean DOM element with optional classes and attributes.
 */
export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

/**
 * Adds a pair of decorative pastel washi tape corners to any card/frame.
 */
export function addWashiTapeCorners(
  parent: HTMLElement,
  variant: 'gold' | 'pink' | 'mint' | 'sky' = 'gold',
  corners: ReadonlyArray<'tl' | 'tr' | 'bl' | 'br'> = ['tl', 'tr'],
): void {
  const variantClass = variant === 'gold' ? '' : ` washi-tape--${variant}`;
  for (const corner of corners) {
    const tape = el('span', `washi-tape washi-tape--${corner}${variantClass}`);
    tape.setAttribute('aria-hidden', 'true');
    parent.appendChild(tape);
  }
}

/**
 * Storage fallback key matching `docs/engineering-plan.md` Section 6.
 */
export const STUDIO_GALLERY_STORAGE_KEY = 'emmas-rainbow-sketchbook:gallery:v1';
export const MAX_STUDIO_ARTWORKS = 12;
