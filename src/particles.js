/* =========================================================
 * PacCol — Particles + floating score text
 * Lightweight, additive-blended particle bucket. No deps.
 * ========================================================= */
(() => {
  'use strict';
  const TAU = Math.PI * 2;

  class Particles {
    constructor() {
      this.items = [];
      this.texts = [];
    }

    /**
     * Spawn a radial burst.
     * @param {number} x pixel x
     * @param {number} y pixel y
     * @param {object} opts { count, color, speed, life, size, spread, gravity, drag }
     */
    burst(x, y, opts = {}) {
      const {
        count   = 12,
        color   = '#ffffff',
        speed   = 120,
        life    = 0.6,
        size    = 3,
        spread  = TAU,
        angle   = 0,
        gravity = 0,
        drag    = 1.0,
      } = opts;
      for (let i = 0; i < count; i++) {
        const a = angle + (Math.random() - 0.5) * spread;
        const s = speed * (0.5 + Math.random() * 0.8);
        this.items.push({
          x, y,
          vx: Math.cos(a) * s,
          vy: Math.sin(a) * s,
          life, maxLife: life,
          size: size * (0.6 + Math.random() * 0.8),
          color, gravity, drag,
        });
      }
    }

    /** Inward implosion (used for Pac-Man death) */
    implode(cx, cy, opts = {}) {
      const {
        count = 24,
        color = '#fff04d',
        radius = 40,
        life = 0.9,
        size = 3,
      } = opts;
      for (let i = 0; i < count; i++) {
        const a = (i / count) * TAU + Math.random() * 0.4;
        const r = radius * (0.7 + Math.random() * 0.4);
        const sx = cx + Math.cos(a) * r;
        const sy = cy + Math.sin(a) * r;
        // velocity heading back toward center
        const sp = r / life;
        this.items.push({
          x: sx, y: sy,
          vx: (cx - sx) / life,
          vy: (cy - sy) / life,
          life, maxLife: life,
          size: size * (0.7 + Math.random() * 0.6),
          color, gravity: 0, drag: 0.98,
        });
      }
    }

    /** Floating score text like "+200" */
    text(x, y, str, opts = {}) {
      const {
        color = '#ffffff',
        life = 0.9,
        rise = 30,
        size = 18,
      } = opts;
      this.texts.push({
        x, y, str, color,
        life, maxLife: life, rise, size,
        vy: -rise / life,
      });
    }

    update(dt) {
      // Particles
      for (let i = this.items.length - 1; i >= 0; i--) {
        const p = this.items[i];
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (p.gravity) p.vy += p.gravity * dt;
        if (p.drag && p.drag !== 1) {
          p.vx *= Math.pow(p.drag, dt * 60);
          p.vy *= Math.pow(p.drag, dt * 60);
        }
        p.life -= dt;
        if (p.life <= 0) this.items.splice(i, 1);
      }
      // Floating texts
      for (let i = this.texts.length - 1; i >= 0; i--) {
        const t = this.texts[i];
        t.y += t.vy * dt;
        t.life -= dt;
        if (t.life <= 0) this.texts.splice(i, 1);
      }
    }

    render(ctx) {
      if (!this.items.length && !this.texts.length) return;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const p of this.items) {
        const a = Math.max(0, p.life / p.maxLife);
        ctx.globalAlpha = a;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (0.4 + 0.6 * a), 0, TAU);
        ctx.fill();
      }
      ctx.restore();

      // Text uses normal compositing + shadow glow
      for (const t of this.texts) {
        const a = Math.max(0, t.life / t.maxLife);
        ctx.save();
        ctx.globalAlpha = a;
        ctx.fillStyle = t.color;
        ctx.shadowColor = t.color;
        ctx.shadowBlur = 10;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = `bold ${t.size}px 'Press Start 2P', monospace`;
        ctx.fillText(t.str, t.x, t.y);
        ctx.restore();
      }
    }

    clear() { this.items.length = 0; this.texts.length = 0; }
  }

  window.PacColParticles = { Particles };
})();
