/* =========================================================
 * PacCol — Achievements
 * A small catalogue of milestones + a queue-based toast renderer.
 * Persists which achievements have been unlocked in localStorage.
 * ========================================================= */
(() => {
  'use strict';

  const STORAGE_KEY = 'paccol_achievements';

  const CATALOGUE = [
    { id: 'first_pellet',   title: 'First Bite',            sub: 'Eat your first pellet',        icon: '🟡' },
    { id: 'first_ghost',    title: 'Ghost Buster',          sub: 'Eat your first ghost',         icon: '👻' },
    { id: 'four_ghosts',    title: 'Quadruple Play',        sub: 'Eat 4 ghosts on one power',    icon: '🏆' },
    { id: 'first_fruit',    title: 'Fruit Picker',          sub: 'Collect your first bonus',     icon: '🍱' },
    { id: 'combo_10',       title: 'Combo x10',             sub: 'Chain 10 pellets',             icon: '🔥' },
    { id: 'combo_30',       title: 'Combo x30',             sub: 'Chain 30 pellets',             icon: '⚡' },
    { id: 'combo_50',       title: 'Combo King',            sub: 'Chain 50 pellets',             icon: '🔥' },
    { id: 'level_5',        title: 'Getting Warmer',        sub: 'Reach level 5',                icon: '🌟' },
    { id: 'level_10',       title: 'Double Digits',         sub: 'Reach level 10',               icon: '💫' },
    { id: 'level_20',       title: 'Dedicated Diner',       sub: 'Reach level 20',               icon: '🥇' },
    { id: 'powerup_first',  title: 'Power Player',          sub: 'Grab your first power-up',     icon: '✨' },
    { id: 'laser_cleared',  title: 'Laser Sweep',           sub: 'Clear all 4 ghosts with one laser', icon: '🎯' },
    { id: 'score_10k',      title: '10,000 Club',           sub: 'Score 10,000 points',          icon: '💎' },
    { id: 'score_50k',      title: 'Arcade Ace',            sub: 'Score 50,000 points',          icon: '👑' },
    { id: 'score_100k',     title: 'PacCol Legend',         sub: 'Score 100,000 points',         icon: '🦄' },
    { id: 'no_death_level', title: 'Flawless',              sub: 'Clear a level without dying',  icon: '🏅' },
    { id: 'theme_all',      title: 'World Traveller',       sub: 'See all 8 themes',             icon: '🌍' },
    { id: 'fruit_rush',     title: 'Orchard King',          sub: 'Clear a Fruit Rush level',     icon: '🧺' },
    { id: 'bomb_squad',     title: 'Bomb Squad',            sub: 'Hit 4 ghosts with one bomb',   icon: '💣' },
    { id: 'boss_survived',  title: 'Phantom Tamer',         sub: 'Clear a Boss level',           icon: '👑' },
    { id: 'survived_256',   title: 'The Glitch Survived',   sub: 'Reach level 256',              icon: '🧬' },
  ];

  class Achievements {
    constructor() {
      this.catalogue = CATALOGUE;
      this.byId = Object.fromEntries(CATALOGUE.map((a) => [a.id, a]));
      this.unlocked = new Set();
      this.toasts = [];
      this._themesSeen = new Set();
      try {
        const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
        saved.forEach((id) => this.unlocked.add(id));
      } catch (_) {}
    }

    unlock(id) {
      // Refuse to unlock anything while cheats are active. Set externally.
      if (this.cheatsActive) return false;
      if (this.unlocked.has(id)) return false;
      const def = this.byId[id];
      if (!def) return false;
      this.unlocked.add(id);
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify([...this.unlocked]));
      } catch (_) {}
      this.toasts.push({ def, t: 0, life: 4.0 });
      return true;
    }

    /** Called after any game event to evaluate score-based unlocks. */
    evaluate(game) {
      if (game.score >= 10000)  this.unlock('score_10k');
      if (game.score >= 50000)  this.unlock('score_50k');
      if (game.score >= 100000) this.unlock('score_100k');
      if (game.level >= 5)   this.unlock('level_5');
      if (game.level >= 10)  this.unlock('level_10');
      if (game.level >= 20)  this.unlock('level_20');
      if (game.level >= 256) this.unlock('survived_256');
      if (game.theme && game.theme.id) {
        this._themesSeen.add(game.theme.id);
        if (this._themesSeen.size >= 8) this.unlock('theme_all');
      }
    }

    update(dt) {
      for (let i = this.toasts.length - 1; i >= 0; i--) {
        const t = this.toasts[i];
        t.t += dt;
        if (t.t >= t.life) this.toasts.splice(i, 1);
      }
    }

    render(ctx, logicalW, logicalH) {
      if (!this.toasts.length) return;
      ctx.save();
      const W = 270, H = 56;
      const baseX = logicalW - W - 10;
      let y = logicalH - H - 10;
      for (let i = this.toasts.length - 1; i >= 0; i--) {
        const t = this.toasts[i];
        const f = t.t / t.life;
        // slide in, hold, slide out
        let slide;
        if (f < 0.15) slide = 1 - f / 0.15;
        else if (f > 0.85) slide = (f - 0.85) / 0.15;
        else slide = 0;
        const x = baseX + slide * (W + 20);
        const alpha = 1 - slide;

        ctx.globalAlpha = alpha;

        // Panel
        ctx.fillStyle = 'rgba(8,6,18,0.86)';
        ctx.strokeStyle = '#ffa24d';
        ctx.lineWidth = 2;
        ctx.shadowColor = '#ffa24d';
        ctx.shadowBlur = 16;
        ctx.beginPath();
        const r = 10;
        ctx.moveTo(x + r, y);
        ctx.lineTo(x + W - r, y);
        ctx.quadraticCurveTo(x + W, y, x + W, y + r);
        ctx.lineTo(x + W, y + H - r);
        ctx.quadraticCurveTo(x + W, y + H, x + W - r, y + H);
        ctx.lineTo(x + r, y + H);
        ctx.quadraticCurveTo(x, y + H, x, y + H - r);
        ctx.lineTo(x, y + r);
        ctx.quadraticCurveTo(x, y, x + r, y);
        ctx.fill();
        ctx.stroke();
        ctx.shadowBlur = 0;

        // Icon
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.font = `22px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
        ctx.fillStyle = '#fff';
        ctx.fillText(t.def.icon, x + 12, y + H / 2);

        // Title
        ctx.font = `bold 12px 'Press Start 2P', monospace`;
        ctx.fillStyle = '#ffa24d';
        ctx.fillText(t.def.title, x + 44, y + 16);

        // Subtitle
        ctx.font = `12px 'VT323', monospace`;
        ctx.fillStyle = '#ffe7c2';
        ctx.fillText(t.def.sub, x + 44, y + 38);

        y -= H + 8;
      }
      ctx.globalAlpha = 1;
      ctx.restore();
    }
  }

  window.PacColAchievements = { Achievements };
})();
