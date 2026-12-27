import {
  createEmptyInputState,
  type CameraState,
  type InputState,
  type Vec2,
} from '../types/game';

export type VirtualAction = 'jump' | 'paint' | 'giggle' | 'gift';
export type VirtualHoldKey = 'left' | 'right' | 'up' | 'down' | 'jump' | 'gift';

export interface InputCallbacks {
  /** Fired when Escape or M is pressed (e.g. return/menu toggle) */
  onMenuToggle?: () => void;
  /** Fired when number keys 1..6 are pressed for direct Rainbow Color selection */
  onSelectColorSlot?: (index: number) => void;
  /** Fired on first user gesture so Web Audio can unlock cleanly */
  onFirstUserGesture?: () => void;
}

const PREVENT_SCROLL_CODES = new Set([
  'Space',
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
]);

const GAMEPAD_DEADZONE = 0.24;

function isInteractiveUiElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.id === 'game-canvas') return false;
  return Boolean(
    target.closest(
      'button, a, input, select, textarea, dialog, [role="button"], [contenteditable="true"]',
    ),
  );
}

/**
 * Unified Keyboard + Gamepad + Mouse/Touch input manager with simultaneous
 * Dad + Emma co-play support (keyboard/gamepad can drive Wigglebean while
 * pointer taps/swirls remain live for co-play sparkles and direct doodle clicks).
 */
export class InputManager {
  private readonly canvas: HTMLCanvasElement;
  private readonly callbacks: InputCallbacks;

  private readonly keysDown = new Set<string>();
  private readonly virtualHolds = new Set<VirtualHoldKey>();

  // Buffered edge-triggered actions (cleared only when fixed-step calls consumeStep)
  private bufferedJump = false;
  private bufferedPaint = false;
  private bufferedGiggle = false;
  private bufferedGift = false;

  // Pointer & touch tracking
  private pointerScreenPos: Vec2 | null = null;
  private pointerDown = false;
  private pointerDownStartPos: Vec2 | null = null;
  private pointerDownTime = 0;
  private pointerPointerType: string = 'mouse';
  private activePointerId: number | null = null;
  private bufferedPointerTapScreen: Vec2 | null = null;
  private pointerWorldTap: Vec2 | null = null;

  // Gamepad previous button snapshot for clean edge detection
  private prevGamepadButtons: boolean[] = [];

  private firstGestureFired = false;
  private touchDetected = false;
  private enabled = true;

  private currentState: InputState = createEmptyInputState();

  constructor(canvas: HTMLCanvasElement, callbacks: InputCallbacks = {}) {
    this.canvas = canvas;
    this.callbacks = callbacks;

    this.touchDetected =
      typeof window !== 'undefined' &&
      (window.matchMedia?.('(pointer: coarse)').matches ||
        'ontouchstart' in window);

    window.addEventListener('keydown', this.handleKeyDown, { passive: false });
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
    this.canvas.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    window.addEventListener('pointercancel', this.handlePointerUp);
  }

  /** Enable or pause gameplay capture (e.g. while inside Crayon Studio or Title). */
  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled) {
      this.clearAll();
    }
  }

  /** Returns true if a touch/coarse pointer device is detected. */
  isTouchDevice(): boolean {
    return this.touchDetected;
  }

  /** Programmatically fire a one-shot action from HUD touch buttons. */
  triggerVirtualAction(action: VirtualAction): void {
    this.notifyFirstGesture();
    if (action === 'jump') this.bufferedJump = true;
    else if (action === 'paint') this.bufferedPaint = true;
    else if (action === 'giggle') this.bufferedGiggle = true;
    else if (action === 'gift') this.bufferedGift = true;
  }

  /** Hold/release a virtual button (e.g. on-screen Jump glide or D-pad). */
  setVirtualHold(key: VirtualHoldKey, held: boolean): void {
    this.notifyFirstGesture();
    if (held) {
      const wasHeld = this.virtualHolds.has(key);
      this.virtualHolds.add(key);
      if (!wasHeld) {
        if (key === 'jump') this.bufferedJump = true;
        if (key === 'gift') this.bufferedGift = true;
      }
    } else {
      this.virtualHolds.delete(key);
    }
  }

  /**
   * Returns world coordinates of the latest direct canvas tap/click (ideal for
   * Dad co-play flower-tapping or Emma tapping a doodle directly to paint it).
   * Cleared on `consumeStep()`.
   */
  getPointerTapWorldPos(): Vec2 | null {
    return this.pointerWorldTap;
  }

  /**
   * Poll all active input devices and synthesize a normalized `InputState`.
   * Pass `creatureWorldPos` to enable gentle tap/drag pointer steering when
   * keyboard & gamepad are idle.
   */
  poll(
    camera: CameraState,
    viewportWidth: number,
    viewportHeight: number,
    creatureWorldPos?: Vec2,
  ): InputState {
    if (!this.enabled) {
      this.currentState = createEmptyInputState();
      this.pointerWorldTap = null;
      return this.currentState;
    }

    // 1. Keyboard axes & holds
    let kbX = 0;
    let kbY = 0;
    if (this.isKey('ArrowLeft', 'KeyA') || this.virtualHolds.has('left')) {
      kbX -= 1;
    }
    if (this.isKey('ArrowRight', 'KeyD') || this.virtualHolds.has('right')) {
      kbX += 1;
    }
    if (this.isKey('ArrowUp', 'KeyW') || this.virtualHolds.has('up')) {
      kbY -= 1;
    }
    if (this.isKey('ArrowDown', 'KeyS') || this.virtualHolds.has('down')) {
      kbY += 1;
    }

    const kbJumpHeld =
      this.isKey('Space', 'ArrowUp', 'KeyW') || this.virtualHolds.has('jump');
    const kbGiftHeld =
      this.isKey('KeyF', 'KeyQ', 'KeyX') || this.virtualHolds.has('gift');

    // 2. Gamepad polling (standard layout)
    const gp = this.pollGamepad();

    let moveX = Math.max(-1, Math.min(1, kbX + gp.moveX));
    let moveY = Math.max(-1, Math.min(1, kbY + gp.moveY));
    const hasDirectController =
      Math.abs(moveX) > 0.05 || Math.abs(moveY) > 0.05;

    // 3. Screen -> World conversion for pointer & simultaneous co-play
    const pointerWorldPos = this.pointerScreenPos
      ? this.screenToWorld(
          this.pointerScreenPos,
          camera,
          viewportWidth,
          viewportHeight,
        )
      : null;

    this.pointerWorldTap = this.bufferedPointerTapScreen
      ? this.screenToWorld(
          this.bufferedPointerTapScreen,
          camera,
          viewportWidth,
          viewportHeight,
        )
      : null;

    let pointerDrivingMove = false;
    let pointerJumpHeld = false;

    // Only steer Wigglebean via canvas drag/hold when keyboard/gamepad are idle
    // so Dad's mouse clicks/swirls never wrestle Emma off keyboard/gamepad!
    if (
      !hasDirectController &&
      this.pointerDown &&
      pointerWorldPos &&
      creatureWorldPos
    ) {
      const dx = pointerWorldPos.x - creatureWorldPos.x;
      const dy = pointerWorldPos.y - creatureWorldPos.y;
      const dist = Math.hypot(dx, dy);

      if (dist > 30) {
        pointerDrivingMove = true;
        moveX = Math.max(-1, Math.min(1, dx / 110));
        if (Math.abs(dx) < 22) moveX = 0;

        if (dy < -72) {
          moveY = -1;
          pointerJumpHeld = true;
        } else if (dy > 72 && Math.abs(dx) < 85) {
          moveY = 1;
        }
      }
    }

    // Tap directly on Wigglebean -> giggle; tap above -> jump; tap elsewhere -> paint!
    if (!hasDirectController && this.pointerWorldTap && creatureWorldPos) {
      const dx = this.pointerWorldTap.x - creatureWorldPos.x;
      const dy = this.pointerWorldTap.y - creatureWorldPos.y;
      const dist = Math.hypot(dx, dy);

      if (dist <= 54) {
        this.bufferedGiggle = true;
      } else if (dy < -80 && Math.abs(dx) < 170) {
        this.bufferedJump = true;
      } else if (dist <= 210) {
        this.bufferedPaint = true;
      }
    }

    this.currentState = {
      moveX,
      moveY,
      jumpPressed: this.bufferedJump || gp.jumpPressed,
      jumpHeld: kbJumpHeld || gp.jumpHeld || pointerJumpHeld,
      paintPressed: this.bufferedPaint || gp.paintPressed,
      gigglePressed: this.bufferedGiggle || gp.gigglePressed,
      giftPressed: this.bufferedGift || gp.giftPressed,
      giftHeld: kbGiftHeld || gp.giftHeld,
      pointerWorldPos,
      pointerScreenPos: this.pointerScreenPos
        ? { ...this.pointerScreenPos }
        : null,
      pointerDown: this.pointerDown,
      pointerActive:
        pointerDrivingMove ||
        this.pointerDown ||
        this.pointerPointerType === 'touch',
    };

    return this.currentState;
  }

  /** Clear buffered one-shot presses right after the fixed-timestep tick consumes them. */
  consumeStep(): void {
    this.bufferedJump = false;
    this.bufferedPaint = false;
    this.bufferedGiggle = false;
    this.bufferedGift = false;
    this.bufferedPointerTapScreen = null;
    this.pointerWorldTap = null;
  }

  /** Clear all held keys and pointer states (e.g. on blur or modal switch). */
  clearAll(): void {
    this.keysDown.clear();
    this.virtualHolds.clear();
    this.pointerDown = false;
    this.activePointerId = null;
    this.consumeStep();
  }

  destroy(): void {
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
    this.canvas.removeEventListener('pointerdown', this.handlePointerDown);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    window.removeEventListener('pointercancel', this.handlePointerUp);
  }

  // --------------------------------------------------------------------------
  // Internal Event Handlers
  // --------------------------------------------------------------------------

  private notifyFirstGesture(): void {
    if (!this.firstGestureFired) {
      this.firstGestureFired = true;
      this.callbacks.onFirstUserGesture?.();
    }
  }

  private isKey(...codes: string[]): boolean {
    for (const code of codes) {
      if (this.keysDown.has(code)) return true;
    }
    return false;
  }

  private screenToWorld(
    screen: Vec2,
    camera: CameraState,
    viewportWidth: number,
    viewportHeight: number,
  ): Vec2 {
    const zoom = camera.zoom > 0.05 ? camera.zoom : 1;
    return {
      x: (screen.x - viewportWidth * 0.5) / zoom + camera.x,
      y: (screen.y - viewportHeight * 0.5) / zoom + camera.y,
    };
  }

  private readonly handleKeyDown = (event: KeyboardEvent): void => {
    this.notifyFirstGesture();

    if (event.code === 'Escape' || event.code === 'KeyM') {
      if (!event.repeat) {
        this.callbacks.onMenuToggle?.();
      }
      return;
    }

    if (!this.enabled) return;
    if (isInteractiveUiElement(event.target)) return;

    if (PREVENT_SCROLL_CODES.has(event.code)) {
      event.preventDefault();
    }

    const wasDown = this.keysDown.has(event.code);
    this.keysDown.add(event.code);

    if (wasDown || event.repeat) return;

    // Number keys 1..6 choose a rainbow crayon color slot
    if (event.code.startsWith('Digit')) {
      const slot = Number(event.code.slice(5)) - 1;
      if (slot >= 0 && slot <= 5) {
        this.callbacks.onSelectColorSlot?.(slot);
      }
    }

    if (
      event.code === 'Space' ||
      event.code === 'ArrowUp' ||
      event.code === 'KeyW'
    ) {
      this.bufferedJump = true;
    }
    if (
      event.code === 'KeyE' ||
      event.code === 'Enter' ||
      event.code === 'ShiftLeft' ||
      event.code === 'ShiftRight' ||
      event.code === 'KeyZ'
    ) {
      this.bufferedPaint = true;
    }
    if (
      event.code === 'KeyG' ||
      event.code === 'KeyH' ||
      event.code === 'KeyC'
    ) {
      this.bufferedGiggle = true;
    }
    if (
      event.code === 'KeyF' ||
      event.code === 'KeyQ' ||
      event.code === 'KeyX'
    ) {
      this.bufferedGift = true;
    }
  };

  private readonly handleKeyUp = (event: KeyboardEvent): void => {
    this.keysDown.delete(event.code);
  };

  private readonly handleBlur = (): void => {
    this.clearAll();
  };

  private getCanvasLocalPos(event: PointerEvent): Vec2 {
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: event.clientX - rect.left,
      y: event.clientY - rect.top,
    };
  }

  private readonly handlePointerDown = (event: PointerEvent): void => {
    this.notifyFirstGesture();
    if (event.pointerType === 'touch') {
      this.touchDetected = true;
    }
    if (!this.enabled) return;
    if (event.button !== 0 && event.pointerType === 'mouse') return;

    this.activePointerId = event.pointerId;
    this.pointerPointerType = event.pointerType;
    this.pointerDown = true;

    const pos = this.getCanvasLocalPos(event);
    this.pointerScreenPos = pos;
    this.pointerDownStartPos = pos;
    this.pointerDownTime = performance.now();
  };

  private readonly handlePointerMove = (event: PointerEvent): void => {
    if (!this.enabled) return;
    if (
      this.activePointerId !== null &&
      event.pointerId !== this.activePointerId
    ) {
      return;
    }
    this.pointerPointerType = event.pointerType;
    this.pointerScreenPos = this.getCanvasLocalPos(event);
  };

  private readonly handlePointerUp = (event: PointerEvent): void => {
    if (
      this.activePointerId !== null &&
      event.pointerId !== this.activePointerId
    ) {
      return;
    }

    if (this.pointerDown && this.pointerDownStartPos && this.enabled) {
      const endPos = this.getCanvasLocalPos(event);
      const moved = Math.hypot(
        endPos.x - this.pointerDownStartPos.x,
        endPos.y - this.pointerDownStartPos.y,
      );
      const heldMs = performance.now() - this.pointerDownTime;
      if (moved < 24 && heldMs < 360) {
        this.bufferedPointerTapScreen = endPos;
      }
    }

    this.pointerDown = false;
    this.activePointerId = null;
    this.pointerDownStartPos = null;
  };

  private pollGamepad(): {
    moveX: number;
    moveY: number;
    jumpPressed: boolean;
    jumpHeld: boolean;
    paintPressed: boolean;
    gigglePressed: boolean;
    giftPressed: boolean;
    giftHeld: boolean;
  } {
    const empty = {
      moveX: 0,
      moveY: 0,
      jumpPressed: false,
      jumpHeld: false,
      paintPressed: false,
      gigglePressed: false,
      giftPressed: false,
      giftHeld: false,
    };

    if (typeof navigator === 'undefined' || !navigator.getGamepads) {
      return empty;
    }

    const pads = navigator.getGamepads();
    let pad: Gamepad | null = null;
    for (let i = 0; i < pads.length; i += 1) {
      if (pads[i]?.connected) {
        pad = pads[i];
        break;
      }
    }
    if (!pad) {
      this.prevGamepadButtons = [];
      return empty;
    }

    const rawX = pad.axes[0] ?? 0;
    const rawY = pad.axes[1] ?? 0;
    let moveX = Math.abs(rawX) > GAMEPAD_DEADZONE ? rawX : 0;
    let moveY = Math.abs(rawY) > GAMEPAD_DEADZONE ? rawY : 0;

    const btn = (idx: number): boolean => Boolean(pad.buttons[idx]?.pressed);
    const justPressed = (idx: number): boolean =>
      btn(idx) && !Boolean(this.prevGamepadButtons[idx]);

    // D-pad overrides/combines gently with stick
    if (btn(14)) moveX = -1;
    if (btn(15)) moveX = 1;
    if (btn(12)) moveY = -1;
    if (btn(13)) moveY = 1;

    const jumpHeld = btn(0);
    const jumpPressed = justPressed(0);
    const paintPressed = justPressed(2) || justPressed(1);
    const gigglePressed = justPressed(3);
    const giftHeld = btn(4) || btn(5) || btn(7);
    const giftPressed = justPressed(4) || justPressed(5) || justPressed(7);

    if (justPressed(9)) {
      this.callbacks.onMenuToggle?.();
    }

    this.prevGamepadButtons = pad.buttons.map((b) => Boolean(b.pressed));

    return {
      moveX: Math.max(-1, Math.min(1, moveX)),
      moveY: Math.max(-1, Math.min(1, moveY)),
      jumpPressed,
      jumpHeld,
      paintPressed,
      gigglePressed,
      giftPressed,
      giftHeld,
    };
  }
}
