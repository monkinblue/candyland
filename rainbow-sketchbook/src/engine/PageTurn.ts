/**
 * Physical Sketchbook Page-Turn Curl Transition
 *
 * 4-pass geometric cylindrical page-curl inspired by Hakim El Hattab's fold-line algorithm,
 * tailored for thick toothy cold-press sketchbook paper:
 * - Warm paper drop shadow cast onto incoming page
 * - Clipped static remainder of outgoing page snapshot
 * - Reflected curled underside in warm paperDeckleEdge (#EFE7D8) with 13% ghosted crayon bleed-through
 * - Cylindrical specular highlight + spine crease shading
 * - Automatic gentle cream cross-fade when prefers-reduced-motion is enabled
 */

import type { PageId, PageTurnTransition } from '../types/game.ts';
import { EMMA_PALETTE } from './CrayonPrimitives.ts';

function easeInOutCubic(t: number): number {
  const u = Math.max(0, Math.min(1, t));
  return u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
}

export class PageTurn {
  private state: PageTurnTransition = {
    active: false,
    fromPage: 'hub',
    toPage: 'hub',
    progress: 0,
    direction: 'forward',
  };

  private snapshot: HTMLCanvasElement | null = null;
  private durationSec = 0.85;
  private elapsedSec = 0;

  public isActive(): boolean {
    return this.state.active;
  }

  public getState(): PageTurnTransition {
    return { ...this.state };
  }

  /** Snapshots the outgoing rendered canvas and begins a physical page turn */
  public start(
    sourceCanvas: HTMLCanvasElement,
    fromPage: PageId,
    toPage: PageId,
    direction: 'forward' | 'back' = 'forward',
    durationSec = 0.85,
  ): void {
    if (!this.snapshot) {
      this.snapshot = document.createElement('canvas');
    }
    this.snapshot.width = Math.max(1, sourceCanvas.width);
    this.snapshot.height = Math.max(1, sourceCanvas.height);
    const sctx = this.snapshot.getContext('2d');
    if (sctx) {
      sctx.clearRect(0, 0, this.snapshot.width, this.snapshot.height);
      sctx.drawImage(sourceCanvas, 0, 0);
    }

    this.durationSec = Math.max(0.25, durationSec);
    this.elapsedSec = 0;
    this.state = {
      active: true,
      fromPage,
      toPage,
      progress: 0,
      direction,
    };
  }

  /** Returns true on the frame the transition completes */
  public update(dt: number, reducedMotion = false): boolean {
    if (!this.state.active) return false;
    const effectiveDur = reducedMotion ? Math.min(this.durationSec, 0.36) : this.durationSec;
    this.elapsedSec += Math.min(0.05, Math.max(0, dt));
    this.state.progress = Math.min(1, this.elapsedSec / effectiveDur);

    if (this.state.progress >= 1) {
      this.state.active = false;
      return true;
    }
    return false;
  }

  /**
   * Renders the turning outgoing page directly over the already-drawn incoming page.
   * Coordinates are in CSS viewport pixels (assuming DPR transform is active on ctx).
   */
  public render(
    ctx: CanvasRenderingContext2D,
    cssW: number,
    cssH: number,
    reducedMotion = false,
  ): void {
    if (!this.state.active || !this.snapshot) return;

    const u = easeInOutCubic(this.state.progress);
    if (u >= 0.999) return;

    // Accessible reduced-motion fallback: warm cream sketchbook cross-dissolve
    if (reducedMotion) {
      ctx.save();
      ctx.globalAlpha = 1 - u;
      ctx.drawImage(this.snapshot, 0, 0, cssW, cssH);
      ctx.globalAlpha = Math.sin(Math.PI * u) * 0.25;
      ctx.fillStyle = EMMA_PALETTE.paper.cream;
      ctx.fillRect(0, 0, cssW, cssH);
      ctx.restore();
      return;
    }

    const forward = this.state.direction === 'forward';
    const cornerX = forward ? cssW : 0;
    const cornerY = cssH;

    // Parabolic lifted corner trajectory M(u)
    const liftY = Math.sin(Math.PI * u) * (cssH * 0.24);
    const mx = forward ? cssW - u * (cssW * 1.46) : u * (cssW * 1.46);
    const my = cssH - liftY;

    const dx = mx - cornerX;
    const dy = my - cornerY;
    if (Math.hypot(dx, dy) < 2) {
      ctx.drawImage(this.snapshot, 0, 0, cssW, cssH);
      return;
    }

    // Fold crease passes through midpoint P perpendicular to (M - C)
    const px = (cornerX + mx) * 0.5;
    const py = (cornerY + my) * 0.5;
    // Angle of vector pointing from corner C toward lifted tip M (into the static/remaining side)
    const theta = Math.atan2(dy, dx);
    const diag = Math.hypot(cssW, cssH) * 2.2;
    const shadowAlpha = Math.sin(Math.PI * u);

    // ------------------------------------------------------------------------
    // Pass B: Soft paper drop shadow cast onto revealed incoming page
    // ------------------------------------------------------------------------
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(theta);
    const castW = Math.min(72, 24 + shadowAlpha * 56);
    const castGrad = ctx.createLinearGradient(0, 0, -castW, 0);
    castGrad.addColorStop(0, `rgba(68, 52, 40, ${(0.32 * shadowAlpha).toFixed(3)})`);
    castGrad.addColorStop(0.55, `rgba(68, 52, 40, ${(0.1 * shadowAlpha).toFixed(3)})`);
    castGrad.addColorStop(1, 'rgba(68, 52, 40, 0)');
    ctx.fillStyle = castGrad;
    ctx.fillRect(-castW, -diag, castW, diag * 2);
    ctx.restore();

    // ------------------------------------------------------------------------
    // Pass C: Remaining static half of outgoing page (on +X side of fold axis)
    // ------------------------------------------------------------------------
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(theta);
    ctx.beginPath();
    ctx.rect(0, -diag, diag, diag * 2);
    ctx.clip();
    ctx.rotate(-theta);
    ctx.translate(-px, -py);
    ctx.drawImage(this.snapshot, 0, 0, cssW, cssH);

    // Subtle shadow crease on the front face right next to the lifting fold
    ctx.translate(px, py);
    ctx.rotate(theta);
    const frontCrease = ctx.createLinearGradient(0, 0, 26, 0);
    frontCrease.addColorStop(0, `rgba(82, 62, 46, ${(0.16 * shadowAlpha).toFixed(3)})`);
    frontCrease.addColorStop(1, 'rgba(82, 62, 46, 0)');
    ctx.fillStyle = frontCrease;
    ctx.fillRect(0, -diag, 26, diag * 2);
    ctx.restore();

    // ------------------------------------------------------------------------
    // Pass D: Curled back-face flap (reflected outgoing corner + cylindrical lighting)
    // ------------------------------------------------------------------------
    ctx.save();
    // Clip to the folded-over flap lying on the +X side of the fold line
    ctx.translate(px, py);
    ctx.rotate(theta);
    ctx.beginPath();
    ctx.rect(0, -diag, diag, diag * 2);
    ctx.clip();

    // Reflect across the fold line (x = 0 in rotated frame)
    ctx.scale(-1, 1);
    ctx.rotate(-theta);
    ctx.translate(-px, -py);

    // Restrict drawing to the original page rectangle so only the actual turned paper shows!
    ctx.beginPath();
    ctx.rect(0, 0, cssW, cssH);
    ctx.clip();

    // Warm thick cold-press sketchbook underside
    ctx.fillStyle = '#EFE7D8';
    ctx.fillRect(0, 0, cssW, cssH);

    // Authentic 13% ghosted crayon pigment bleed-through from front of page
    ctx.globalAlpha = 0.13;
    ctx.drawImage(this.snapshot, 0, 0, cssW, cssH);
    ctx.globalAlpha = 1;

    // Cylindrical specular highlight & deckle edge shadow along fold roll
    ctx.translate(px, py);
    ctx.rotate(theta);
    const rollW = Math.min(115, 42 + shadowAlpha * 75);
    const rollGrad = ctx.createLinearGradient(0, 0, -rollW, 0);
    rollGrad.addColorStop(0, `rgba(74, 56, 42, ${(0.22 * shadowAlpha).toFixed(3)})`);
    rollGrad.addColorStop(0.24, `rgba(255, 253, 246, ${(0.44 * shadowAlpha).toFixed(3)})`);
    rollGrad.addColorStop(0.65, `rgba(235, 224, 204, ${(0.08 * shadowAlpha).toFixed(3)})`);
    rollGrad.addColorStop(1, `rgba(110, 88, 66, ${(0.14 * shadowAlpha).toFixed(3)})`);
    ctx.fillStyle = rollGrad;
    ctx.fillRect(-rollW, -diag, rollW, diag * 2);
    ctx.restore();
  }
}
