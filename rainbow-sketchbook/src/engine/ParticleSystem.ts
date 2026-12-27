/**
 * Pooled Wax-Crayon Particle & Studio Ghibli Ambient Life System
 *
 * Zero per-frame allocations (fixed reusable pool of 200 particles).
 * Renders hand-drawn wax crumbs, 4-point crayon sparkles, drifting petals,
 * iridescent crayon-rimmed bubbles, musical notes, hearts, ribbons & rainbow confetti.
 */

import type {
  AmbientParticleStyle,
  Bounds,
  Particle,
  ParticleKind,
  Vec2,
} from '../types/game.ts';
import {
  EMMA_PALETTE,
  type BoilFrame,
  getWaxStamps,
  resolveDoodleColor,
} from './CrayonPrimitives.ts';

const POOL_CAPACITY = 200;

const ALL_RAINBOW_HEX = [
  EMMA_PALETTE.rainbow.red.primary,
  EMMA_PALETTE.rainbow.orange.primary,
  EMMA_PALETTE.rainbow.yellow.primary,
  EMMA_PALETTE.rainbow.green.primary,
  EMMA_PALETTE.rainbow.blue.primary,
  EMMA_PALETTE.rainbow.violet.primary,
  EMMA_PALETTE.rainbow.violet.magenta,
] as const;

export class ParticleSystem {
  private readonly pool: Particle[] = [];
  private activeCount = 0;
  private maxParticles = 180;
  private ambientCarry = 0;

  constructor() {
    for (let i = 0; i < POOL_CAPACITY; i++) {
      this.pool.push({
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        size: 4,
        color: EMMA_PALETTE.wigglebean.pinkOutline,
        alpha: 1,
        age: 0,
        maxAge: 1,
        rotation: 0,
        vRot: 0,
        kind: 'wax-crumb',
        gravityScale: 1,
      });
    }
  }

  public setQualityCap(maxCount: number): void {
    this.maxParticles = Math.max(40, Math.min(POOL_CAPACITY, maxCount));
  }

  public clear(): void {
    this.activeCount = 0;
    this.ambientCarry = 0;
  }

  public getActiveCount(): number {
    return this.activeCount;
  }

  public spawn(opts: {
    x: number;
    y: number;
    vx: number;
    vy: number;
    size: number;
    color: string;
    maxAge: number;
    kind: ParticleKind;
    rotation?: number;
    vRot?: number;
    gravityScale?: number;
    alpha?: number;
  }): void {
    if (this.activeCount >= this.maxParticles) {
      // Recycle oldest slot smoothly
      const victim = this.pool[0];
      this.pool[0] = this.pool[this.activeCount - 1];
      this.pool[this.activeCount - 1] = victim;
      this.activeCount--;
    }

    const p = this.pool[this.activeCount++];
    p.x = opts.x;
    p.y = opts.y;
    p.vx = opts.vx;
    p.vy = opts.vy;
    p.size = opts.size;
    p.color = opts.color;
    p.alpha = opts.alpha ?? 1;
    p.age = 0;
    p.maxAge = Math.max(0.08, opts.maxAge);
    p.rotation = opts.rotation ?? Math.random() * Math.PI * 2;
    p.vRot = opts.vRot ?? (Math.random() - 0.5) * 3.5;
    p.kind = opts.kind;
    p.gravityScale = opts.gravityScale ?? 0.3;
  }

  // --------------------------------------------------------------------------
  // Expressive Gameplay Emitters
  // --------------------------------------------------------------------------

  public emitWaxFootstep(pos: Vec2, color: string = EMMA_PALETTE.wigglebean.indigoLegs): void {
    const count = 2;
    for (let i = 0; i < count; i++) {
      this.spawn({
        x: pos.x + (Math.random() - 0.5) * 6,
        y: pos.y - 1,
        vx: (Math.random() - 0.5) * 36,
        vy: -16 - Math.random() * 28,
        size: 3 + Math.random() * 2.5,
        color,
        maxAge: 0.35 + Math.random() * 0.22,
        kind: 'wax-crumb',
        gravityScale: 0.45,
        alpha: 0.72,
      });
    }
  }

  public emitJumpPuff(pos: Vec2, color?: string, superBounce = false): void {
    const c = color ?? (superBounce ? EMMA_PALETTE.rainbow.red.primary : EMMA_PALETTE.wigglebean.pinkOutline);
    const count = superBounce ? 14 : 7;
    for (let i = 0; i < count; i++) {
      const a = Math.PI + (Math.random() - 0.5) * Math.PI * 0.9;
      const spd = (superBounce ? 95 : 52) + Math.random() * 68;
      this.spawn({
        x: pos.x + (Math.random() - 0.5) * 24,
        y: pos.y + 8,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd * 0.45 - (superBounce ? 35 : 10),
        size: (superBounce ? 6.5 : 4.5) + Math.random() * 3.5,
        color: i % 3 === 0 ? EMMA_PALETTE.rainbow.yellow.primary : c,
        maxAge: 0.48 + Math.random() * 0.35,
        kind: i % 2 === 0 ? 'sparkle' : 'wax-crumb',
        gravityScale: 0.28,
      });
    }
  }

  public emitPaintSplash(pos: Vec2, color: string, count = 16): void {
    const resolved = resolveDoodleColor(color);
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.4;
      const spd = 48 + Math.random() * 135;
      const kind: ParticleKind =
        i % 4 === 0 ? 'sparkle' : i % 5 === 0 ? 'ribbon' : 'wax-crumb';
      this.spawn({
        x: pos.x,
        y: pos.y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 26,
        size: 5 + Math.random() * 5.5,
        color: i % 3 === 0 ? resolved.soft : resolved.primary,
        maxAge: 0.65 + Math.random() * 0.55,
        kind,
        gravityScale: kind === 'sparkle' ? -0.08 : 0.35,
      });
    }
  }

  public emitInhaleMotes(origin: Vec2, color: string): void {
    const resolved = resolveDoodleColor(color);
    for (let i = 0; i < 3; i++) {
      const a = Math.random() * Math.PI * 2;
      const dist = 95 + Math.random() * 115;
      this.spawn({
        x: origin.x + Math.cos(a) * dist,
        y: origin.y + Math.sin(a) * dist,
        vx: -Math.cos(a) * (dist * 2.5),
        vy: -Math.sin(a) * (dist * 2.5),
        size: 4.5 + Math.random() * 3.5,
        color: i === 0 ? EMMA_PALETTE.rainbow.yellow.soft : resolved.primary,
        maxAge: 0.36,
        kind: 'glow-mote',
        gravityScale: 0,
        alpha: 0.85,
      });
    }
  }

  public emitColorBloomRim(origin: Vec2, radius: number, color: string): void {
    const resolved = resolveDoodleColor(color);
    for (let i = 0; i < 3; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = radius * (0.94 + Math.random() * 0.1);
      this.spawn({
        x: origin.x + Math.cos(a) * r,
        y: origin.y + Math.sin(a) * r,
        vx: Math.cos(a) * (28 + Math.random() * 44),
        vy: Math.sin(a) * (28 + Math.random() * 44) - 18,
        size: 5 + Math.random() * 5,
        color: i === 0 ? EMMA_PALETTE.rainbow.yellow.soft : resolved.primary,
        maxAge: 0.6 + Math.random() * 0.45,
        kind: i === 0 ? 'sparkle' : 'glow-mote',
        gravityScale: -0.05,
        alpha: 0.85,
      });
    }
  }

  public emitGiggle(pos: Vec2): void {
    const colors = [
      EMMA_PALETTE.wigglebean.pinkOutline,
      EMMA_PALETTE.rainbow.yellow.primary,
      EMMA_PALETTE.rainbow.violet.soft,
      EMMA_PALETTE.rainbow.blue.primary,
    ];
    for (let i = 0; i < 6; i++) {
      this.spawn({
        x: pos.x + (Math.random() - 0.5) * 34,
        y: pos.y - 26 + (Math.random() - 0.5) * 14,
        vx: (Math.random() - 0.5) * 44,
        vy: -42 - Math.random() * 48,
        size: 7 + Math.random() * 4,
        color: colors[i % colors.length],
        maxAge: 0.95 + Math.random() * 0.45,
        kind: i % 2 === 0 ? 'note' : 'sparkle',
        gravityScale: -0.06,
      });
    }
  }

  public emitHugHearts(pos: Vec2, count = 4): void {
    const colors = [
      EMMA_PALETTE.wigglebean.pinkOutline,
      EMMA_PALETTE.wigglebean.pinkDeep,
      EMMA_PALETTE.rainbow.violet.magenta,
      EMMA_PALETTE.smudge.happyBlush,
    ];
    for (let i = 0; i < count; i++) {
      this.spawn({
        x: pos.x + (Math.random() - 0.5) * 52,
        y: pos.y - 18 + (Math.random() - 0.5) * 24,
        vx: (Math.random() - 0.5) * 32,
        vy: -34 - Math.random() * 38,
        size: 7 + Math.random() * 5,
        color: colors[i % colors.length],
        maxAge: 1.2 + Math.random() * 0.65,
        kind: 'heart',
        gravityScale: -0.08,
      });
    }
  }

  public emitBubblePop(pos: Vec2, color: string = EMMA_PALETTE.rainbow.blue.primary): void {
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      this.spawn({
        x: pos.x + Math.cos(a) * 10,
        y: pos.y + Math.sin(a) * 10,
        vx: Math.cos(a) * (45 + Math.random() * 35),
        vy: Math.sin(a) * (45 + Math.random() * 35),
        size: 3.5 + Math.random() * 3,
        color: i % 3 === 0 ? EMMA_PALETTE.wigglebean.pinkOutline : color,
        maxAge: 0.4 + Math.random() * 0.25,
        kind: 'bubble',
        gravityScale: -0.06,
      });
    }
  }

  public emitRibbonSparks(pos: Vec2): void {
    for (let i = 0; i < 4; i++) {
      this.spawn({
        x: pos.x + (Math.random() - 0.5) * 16,
        y: pos.y + (Math.random() - 0.5) * 16,
        vx: (Math.random() - 0.5) * 75,
        vy: (Math.random() - 0.5) * 75,
        size: 5 + Math.random() * 4,
        color: i % 2 === 0 ? EMMA_PALETTE.rainbow.violet.magenta : EMMA_PALETTE.rainbow.violet.primary,
        maxAge: 0.42 + Math.random() * 0.3,
        kind: i % 2 === 0 ? 'sparkle' : 'ribbon',
        gravityScale: 0,
      });
    }
  }

  public emitCelebrationConfetti(viewBounds: Bounds, count = 36): void {
    for (let i = 0; i < count; i++) {
      this.spawn({
        x: viewBounds.minX + Math.random() * (viewBounds.maxX - viewBounds.minX),
        y: viewBounds.minY + Math.random() * ((viewBounds.maxY - viewBounds.minY) * 0.35),
        vx: (Math.random() - 0.5) * 70,
        vy: 30 + Math.random() * 55,
        size: 6 + Math.random() * 5,
        color: ALL_RAINBOW_HEX[i % ALL_RAINBOW_HEX.length],
        maxAge: 2.1 + Math.random() * 1.4,
        kind: i % 3 === 0 ? 'sparkle' : 'confetti',
        gravityScale: 0.08,
      });
    }
  }

  // --------------------------------------------------------------------------
  // Studio Ghibli Quiet Magic Ambient Life Spawner
  // --------------------------------------------------------------------------

  public updateAmbient(
    dt: number,
    style: AmbientParticleStyle,
    viewBounds: Bounds,
    restoredCount: number,
    reducedMotion = false,
  ): void {
    const rate = (reducedMotion ? 1.4 : 4.2) + (style === 'rainbow-dust' ? restoredCount * 0.7 : 0);
    this.ambientCarry += dt * rate;
    const width = viewBounds.maxX - viewBounds.minX;
    const height = viewBounds.maxY - viewBounds.minY;

    while (this.ambientCarry >= 1) {
      this.ambientCarry -= 1;
      if (this.activeCount >= this.maxParticles * 0.72) break;

      const x = viewBounds.minX + Math.random() * width;
      const y = viewBounds.minY + Math.random() * height;
      const speedScale = reducedMotion ? 0.35 : 1;

      switch (style) {
        case 'petals':
          this.spawn({
            x,
            y: viewBounds.minY + Math.random() * (height * 0.35),
            vx: (12 + Math.random() * 18) * speedScale,
            vy: (14 + Math.random() * 16) * speedScale,
            size: 5 + Math.random() * 4,
            color: Math.random() > 0.35 ? EMMA_PALETTE.rainbow.red.soft : EMMA_PALETTE.rainbow.red.primary,
            maxAge: 3.4 + Math.random() * 1.8,
            kind: 'petal',
            gravityScale: 0.01,
            alpha: 0.78,
          });
          break;
        case 'sun-motes':
          this.spawn({
            x,
            y,
            vx: (Math.random() - 0.3) * 20 * speedScale,
            vy: (-10 - Math.random() * 14) * speedScale,
            size: 4 + Math.random() * 4,
            color: Math.random() > 0.45 ? EMMA_PALETTE.rainbow.orange.soft : EMMA_PALETTE.rainbow.yellow.soft,
            maxAge: 2.8 + Math.random() * 1.8,
            kind: 'glow-mote',
            gravityScale: -0.01,
            alpha: 0.65,
          });
          break;
        case 'star-sparkles':
          this.spawn({
            x,
            y,
            vx: (Math.random() - 0.5) * 14 * speedScale,
            vy: (-8 - Math.random() * 12) * speedScale,
            size: 4.5 + Math.random() * 4,
            color: Math.random() > 0.3 ? EMMA_PALETTE.rainbow.yellow.primary : EMMA_PALETTE.rainbow.yellow.deep,
            maxAge: 2.2 + Math.random() * 1.4,
            kind: 'sparkle',
            gravityScale: 0,
            alpha: 0.8,
          });
          break;
        case 'leaf-spores':
          this.spawn({
            x,
            y: viewBounds.minY + Math.random() * (height * 0.65),
            vx: (Math.random() - 0.5) * 22 * speedScale,
            vy: (6 + Math.random() * 12) * speedScale,
            size: 4.5 + Math.random() * 3.5,
            color: Math.random() > 0.4 ? EMMA_PALETTE.rainbow.green.soft : EMMA_PALETTE.wigglebean.emeraldGlow,
            maxAge: 3.2 + Math.random() * 1.6,
            kind: Math.random() > 0.5 ? 'petal' : 'glow-mote',
            gravityScale: 0.01,
            alpha: 0.74,
          });
          break;
        case 'bubbles':
          // SPEC-6 (Rule R-B): Ambient background bubbles stay <= 9px, soft alpha <= 0.34,
          // outline-free so they NEVER compete visually with interactive bubble geysers!
          this.spawn({
            x,
            y: viewBounds.maxY - Math.random() * (height * 0.3),
            vx: (Math.random() - 0.5) * 14 * speedScale,
            vy: (-14 - Math.random() * 16) * speedScale,
            size: 4 + Math.random() * 4.8,
            color: Math.random() > 0.3 ? EMMA_PALETTE.rainbow.blue.primary : EMMA_PALETTE.rainbow.blue.soft,
            maxAge: 3.5 + Math.random() * 1.8,
            kind: 'bubble',
            gravityScale: -0.02,
            alpha: 0.32,
          });
          break;
        case 'zigzag-ribbons':
          this.spawn({
            x,
            y,
            vx: (Math.random() - 0.5) * 24 * speedScale,
            vy: (-10 - Math.random() * 14) * speedScale,
            size: 5 + Math.random() * 4,
            color: Math.random() > 0.45 ? EMMA_PALETTE.rainbow.violet.soft : EMMA_PALETTE.rainbow.violet.primary,
            maxAge: 2.4 + Math.random() * 1.5,
            kind: Math.random() > 0.4 ? 'sparkle' : 'ribbon',
            gravityScale: 0,
            alpha: 0.75,
          });
          break;
        case 'rainbow-dust': {
          const poolColors =
            restoredCount > 0
              ? ALL_RAINBOW_HEX.slice(0, Math.min(ALL_RAINBOW_HEX.length, restoredCount + 1))
              : [EMMA_PALETTE.rainbow.orange.soft, EMMA_PALETTE.rainbow.yellow.soft];
          const c = poolColors[Math.floor(Math.random() * poolColors.length)];
          this.spawn({
            x,
            y,
            vx: (Math.random() - 0.5) * 16 * speedScale,
            vy: (-8 - Math.random() * 14) * speedScale,
            size: 4 + Math.random() * 4,
            color: c,
            maxAge: 2.8 + Math.random() * 1.6,
            kind: Math.random() > 0.45 ? 'glow-mote' : 'sparkle',
            gravityScale: 0,
            alpha: 0.7,
          });
          break;
        }
      }
    }
  }

  // --------------------------------------------------------------------------
  // Update & Hand-Drawn Crayon Render
  // --------------------------------------------------------------------------

  public update(dt: number): void {
    const clampedDt = Math.min(0.05, Math.max(0, dt));
    const gravity = 280;

    let i = 0;
    while (i < this.activeCount) {
      const p = this.pool[i];
      p.age += clampedDt;
      if (p.age >= p.maxAge) {
        // O(1) swap-remove
        this.activeCount--;
        const tmp = this.pool[i];
        this.pool[i] = this.pool[this.activeCount];
        this.pool[this.activeCount] = tmp;
        continue;
      }

      p.vy += gravity * (p.gravityScale ?? 0.25) * clampedDt;

      // Gentle sinusoidal drift for petals, bubbles & confetti
      if (p.kind === 'petal' || p.kind === 'bubble' || p.kind === 'confetti') {
        p.x += Math.sin(p.age * 3.2 + p.rotation) * 14 * clampedDt;
      }

      p.x += p.vx * clampedDt;
      p.y += p.vy * clampedDt;
      p.vx *= Math.pow(0.92, clampedDt * 60);
      p.rotation += p.vRot * clampedDt;
      i++;
    }
  }

  public render(
    ctx: CanvasRenderingContext2D,
    viewBounds: Bounds,
    boilFrame: BoilFrame,
  ): void {
    if (this.activeCount === 0) return;

    ctx.save();
    for (let i = 0; i < this.activeCount; i++) {
      const p = this.pool[i];
      if (
        p.x < viewBounds.minX - 24 ||
        p.x > viewBounds.maxX + 24 ||
        p.y < viewBounds.minY - 24 ||
        p.y > viewBounds.maxY + 24
      ) {
        continue;
      }

      const life = p.age / p.maxAge;
      const fadeIn = Math.min(1, life * 6);
      const fadeOut = 1 - Math.pow(Math.max(0, (life - 0.55) / 0.45), 1.6);
      const alpha = p.alpha * fadeIn * fadeOut;
      if (alpha <= 0.01) continue;

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(p.x, p.y);

      switch (p.kind) {
        case 'wax-crumb': {
          const stamps = getWaxStamps(p.color);
          const stamp = stamps[(i + boilFrame) & 3];
          const s = p.size * (1.2 - life * 0.35);
          ctx.rotate(p.rotation);
          ctx.drawImage(stamp, -s * 0.5, -s * 0.5, s, s);
          break;
        }
        case 'sparkle': {
          const pulse = p.size * (0.78 + 0.34 * Math.sin(p.age * 11 + i));
          ctx.rotate(p.rotation * 0.4);
          ctx.strokeStyle = p.color;
          ctx.lineWidth = Math.max(1.6, pulse * 0.28);
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(-pulse, 0);
          ctx.lineTo(pulse, 0);
          ctx.moveTo(0, -pulse);
          ctx.lineTo(0, pulse);
          ctx.stroke();
          // Warm cream wax center dot
          ctx.fillStyle = EMMA_PALETTE.paper.cream;
          ctx.beginPath();
          ctx.arc(0, 0, pulse * 0.24, 0, Math.PI * 2);
          ctx.fill();
          break;
        }
        case 'petal': {
          ctx.rotate(p.rotation);
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.ellipse(0, 0, p.size * 0.9, p.size * 0.48, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = EMMA_PALETTE.paper.cream;
          ctx.globalAlpha = alpha * 0.35;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(-p.size * 0.5, 0);
          ctx.lineTo(p.size * 0.5, 0);
          ctx.stroke();
          break;
        }
        case 'bubble': {
          const r = p.size * (0.9 + 0.1 * Math.sin(p.age * 6 + i));
          // Soft outline-free ambient bubbles (p.alpha <= 0.36) vs bold interactive bubble-pop sparks
          if (p.alpha <= 0.36) {
            ctx.fillStyle = p.color;
            ctx.beginPath();
            ctx.arc(0, 0, r, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#FFFDF8';
            ctx.globalAlpha = alpha * 0.7;
            ctx.beginPath();
            ctx.arc(-r * 0.3, -r * 0.3, Math.max(1, r * 0.2), 0, Math.PI * 2);
            ctx.fill();
          } else {
            ctx.fillStyle = 'rgba(251, 246, 236, 0.28)';
            ctx.beginPath();
            ctx.arc(0, 0, r, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = p.color;
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(0, 0, r, 0, Math.PI * 2);
            ctx.stroke();
            ctx.strokeStyle = EMMA_PALETTE.wigglebean.pinkOutline;
            ctx.lineWidth = 1.4;
            ctx.beginPath();
            ctx.arc(0, 0, r * 0.78, -2.3, -1.1);
            ctx.stroke();
            ctx.fillStyle = '#FFFDF8';
            ctx.beginPath();
            ctx.arc(-r * 0.35, -r * 0.35, Math.max(1.2, r * 0.18), 0, Math.PI * 2);
            ctx.fill();
          }
          break;
        }
        case 'note': {
          // Cute hand-drawn eighth note ♪
          ctx.rotate(Math.sin(p.age * 5) * 0.2);
          ctx.fillStyle = p.color;
          ctx.strokeStyle = p.color;
          ctx.lineWidth = 2.2;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.ellipse(-2, 3, p.size * 0.42, p.size * 0.3, -0.35, 0, Math.PI * 2);
          ctx.fill();
          ctx.beginPath();
          ctx.moveTo(p.size * 0.25, 2);
          ctx.lineTo(p.size * 0.25, -p.size * 0.95);
          ctx.quadraticCurveTo(p.size * 0.9, -p.size * 0.7, p.size * 0.65, -p.size * 0.25);
          ctx.stroke();
          break;
        }
        case 'heart': {
          ctx.rotate(Math.sin(p.age * 4 + i) * 0.18);
          const s = p.size * 0.95;
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.moveTo(0, s * 0.45);
          ctx.bezierCurveTo(-s, -s * 0.15, -s * 0.65, -s * 0.9, 0, -s * 0.3);
          ctx.bezierCurveTo(s * 0.65, -s * 0.9, s, -s * 0.15, 0, s * 0.45);
          ctx.fill();
          break;
        }
        case 'ribbon':
        case 'confetti': {
          ctx.rotate(p.rotation);
          ctx.strokeStyle = p.color;
          ctx.lineWidth = Math.max(2.2, p.size * 0.38);
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(-p.size * 0.7, -p.size * 0.2);
          ctx.quadraticCurveTo(0, p.size * 0.45, p.size * 0.7, -p.size * 0.15);
          ctx.stroke();
          break;
        }
        case 'glow-mote': {
          const r = p.size * (0.85 + 0.25 * Math.sin(p.age * 4 + i));
          const grad = ctx.createRadialGradient(0, 0, 0.5, 0, 0, r * 1.4);
          grad.addColorStop(0, p.color);
          grad.addColorStop(1, 'rgba(251, 246, 236, 0)');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(0, 0, r * 1.4, 0, Math.PI * 2);
          ctx.fill();
          break;
        }
      }

      ctx.restore();
    }
    ctx.restore();
  }
}
