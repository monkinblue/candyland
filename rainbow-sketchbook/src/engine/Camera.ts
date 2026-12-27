/**
 * Smooth Spring Look-Ahead Camera for "Emma's Rainbow Sketchbook"
 *
 * Gentle, cozy framing tailored for ages 4-7:
 * - Critically damped spring follow (zero harsh snapping or motion nausea)
 * - Soft directional look-ahead & elevated sky headroom so rainbow arcs shine
 * - Gentle impulse wobble (bounce / Grumble-Smudge sneeze), disabled under reduced motion
 * - Exact screen <-> world coordinate conversion & viewport frustum bounds
 */

import type { Bounds, CameraState, Vec2 } from '../types/game.ts';

export class Camera {
  public readonly state: CameraState;
  private vx = 0;
  private vy = 0;
  private shakeTime = 0;

  constructor(initialX = 0, initialY = 0) {
    this.state = {
      x: initialX,
      y: initialY,
      zoom: 1,
      targetX: initialX,
      targetY: initialY,
      targetZoom: 1,
      shakeIntensity: 0,
      shakeOffsetX: 0,
      shakeOffsetY: 0,
    };
  }

  public snapTo(
    focus: Vec2,
    worldBounds: Bounds,
    viewportW: number,
    viewportH: number,
  ): void {
    const clamped = this.clampCenter(focus.x, focus.y - 36, worldBounds, viewportW, viewportH);
    this.state.x = clamped.x;
    this.state.y = clamped.y;
    this.state.targetX = clamped.x;
    this.state.targetY = clamped.y;
    this.state.zoom = this.state.targetZoom;
    this.state.shakeIntensity = 0;
    this.state.shakeOffsetX = 0;
    this.state.shakeOffsetY = 0;
    this.vx = 0;
    this.vy = 0;
  }

  public addImpulse(intensity: number): void {
    this.state.shakeIntensity = Math.min(14, Math.max(this.state.shakeIntensity, intensity));
  }

  public setTargetZoom(zoom: number): void {
    this.state.targetZoom = Math.max(0.75, Math.min(1.45, zoom));
  }

  public update(
    dt: number,
    focusPos: Vec2,
    focusVel: Vec2,
    facing: 1 | -1,
    worldBounds: Bounds,
    viewportW: number,
    viewportH: number,
    reducedMotion = false,
  ): void {
    const clampedDt = Math.min(0.05, Math.max(0, dt));

    // Gentle directional look-ahead so Emma sees upcoming hills & crayon friends early
    const lookX = facing * 64 + Math.max(-88, Math.min(88, focusVel.x * 0.22));
    const lookY = -42 + Math.max(-36, Math.min(36, focusVel.y * 0.08));

    const target = this.clampCenter(
      focusPos.x + lookX,
      focusPos.y + lookY,
      worldBounds,
      viewportW,
      viewportH,
    );
    this.state.targetX = target.x;
    this.state.targetY = target.y;

    // Critically damped spring integration (omega = 6.2 rad/s -> silky, zero overshoot)
    const omega = 6.2;
    const stiffness = omega * omega;
    const damping = 2 * omega;

    const ax = stiffness * (this.state.targetX - this.state.x) - damping * this.vx;
    const ay = stiffness * (this.state.targetY - this.state.y) - damping * this.vy;
    this.vx += ax * clampedDt;
    this.vy += ay * clampedDt;
    this.state.x += this.vx * clampedDt;
    this.state.y += this.vy * clampedDt;

    // Smooth zoom settle
    this.state.zoom += (this.state.targetZoom - this.state.zoom) * Math.min(1, clampedDt * 5);

    // Gentle decaying wobble (disabled when user prefers reduced motion)
    if (reducedMotion || this.state.shakeIntensity < 0.08) {
      this.state.shakeIntensity = 0;
      this.state.shakeOffsetX = 0;
      this.state.shakeOffsetY = 0;
    } else {
      this.shakeTime += clampedDt;
      const mag = this.state.shakeIntensity;
      this.state.shakeOffsetX = Math.sin(this.shakeTime * 41) * mag;
      this.state.shakeOffsetY = Math.cos(this.shakeTime * 37) * mag * 0.78;
      this.state.shakeIntensity *= Math.exp(-9.5 * clampedDt);
    }
  }

  private clampCenter(
    cx: number,
    cy: number,
    bounds: Bounds,
    viewportW: number,
    viewportH: number,
  ): Vec2 {
    const halfW = (viewportW * 0.5) / this.state.zoom;
    const halfH = (viewportH * 0.5) / this.state.zoom;
    const worldW = bounds.maxX - bounds.minX;
    const worldH = bounds.maxY - bounds.minY;

    const x =
      worldW <= halfW * 2
        ? (bounds.minX + bounds.maxX) * 0.5
        : Math.max(bounds.minX + halfW, Math.min(bounds.maxX - halfW, cx));

    const y =
      worldH <= halfH * 2
        ? (bounds.minY + bounds.maxY) * 0.5
        : Math.max(bounds.minY + halfH, Math.min(bounds.maxY - halfH, cy));

    return { x, y };
  }

  /** Top-left world coordinate currently visible at canvas (0, 0) */
  public getTopLeft(viewportW: number, viewportH: number): Vec2 {
    return {
      x: this.state.x - (viewportW * 0.5) / this.state.zoom + this.state.shakeOffsetX,
      y: this.state.y - (viewportH * 0.5) / this.state.zoom + this.state.shakeOffsetY,
    };
  }

  public applyTransform(
    ctx: CanvasRenderingContext2D,
    viewportW: number,
    viewportH: number,
  ): void {
    ctx.translate(
      viewportW * 0.5 - this.state.shakeOffsetX * this.state.zoom,
      viewportH * 0.5 - this.state.shakeOffsetY * this.state.zoom,
    );
    ctx.scale(this.state.zoom, this.state.zoom);
    ctx.translate(-this.state.x, -this.state.y);
  }

  public screenToWorld(screenPos: Vec2, viewportW: number, viewportH: number): Vec2 {
    return {
      x: (screenPos.x - viewportW * 0.5) / this.state.zoom + this.state.x + this.state.shakeOffsetX,
      y: (screenPos.y - viewportH * 0.5) / this.state.zoom + this.state.y + this.state.shakeOffsetY,
    };
  }

  public worldToScreen(worldPos: Vec2, viewportW: number, viewportH: number): Vec2 {
    return {
      x: (worldPos.x - this.state.x - this.state.shakeOffsetX) * this.state.zoom + viewportW * 0.5,
      y: (worldPos.y - this.state.y - this.state.shakeOffsetY) * this.state.zoom + viewportH * 0.5,
    };
  }

  public getViewBounds(viewportW: number, viewportH: number, margin = 120): Bounds {
    const halfW = (viewportW * 0.5) / this.state.zoom + margin;
    const halfH = (viewportH * 0.5) / this.state.zoom + margin;
    return {
      minX: this.state.x - halfW,
      minY: this.state.y - halfH,
      maxX: this.state.x + halfW,
      maxY: this.state.y + halfH,
    };
  }
}
