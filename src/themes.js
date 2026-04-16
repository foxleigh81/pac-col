/* =========================================================
 * PacCol — Themes
 *
 * Data-driven level themes. Each theme supplies a palette and an animated
 * `background(ctx, w, h, tSec)` function that is called every frame to
 * paint behind the maze. Keep these self-contained (no closures over
 * per-session state) so they're safe to hot-swap on level change.
 * ========================================================= */
(() => {
  'use strict';

  // --- tiny helpers (local so themes.js has no deps on game.js) ---
  const TAU = Math.PI * 2;
  const hash = (seed) => {
    let s = seed | 0;
    return () => {
      s = (s * 1664525 + 1013904223) | 0;
      return ((s >>> 0) / 4294967295);
    };
  };

  // Starfield cached per-theme (generated once so stars don't reshuffle each frame).
  const starfields = new Map();
  function stars(id, count, w, h) {
    const key = `${id}:${w}x${h}:${count}`;
    if (starfields.has(key)) return starfields.get(key);
    const rng = hash(id.length * 131 + count);
    const arr = [];
    for (let i = 0; i < count; i++) {
      arr.push({
        x: rng() * w,
        y: rng() * h,
        r: 0.5 + rng() * 1.8,
        tw: rng() * TAU,
        hue: rng(),
      });
    }
    starfields.set(key, arr);
    return arr;
  }

  // A base "flat gradient" painter used by several themes.
  function paintGradient(ctx, w, h, top, bottom) {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, top);
    g.addColorStop(1, bottom);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }

  // --- Pellet glyph helpers ---
  // Each returns a function (ctx, x, y, r) that draws a pellet glyph of
  // approximately radius `r` centred at (x, y). Shadow + fillStyle are set
  // by the renderer before this is called, so glyphs can concentrate on shape.
  const PELLETS = {
    dot: (ctx, x, y, r) => {
      ctx.beginPath();
      ctx.arc(x, y, r, 0, TAU);
      ctx.fill();
    },
    snowflake: (ctx, x, y, r) => {
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * TAU;
        ctx.moveTo(x, y);
        ctx.lineTo(x + Math.cos(a) * r * 1.25, y + Math.sin(a) * r * 1.25);
      }
      ctx.lineWidth = 1.2;
      ctx.stroke();
    },
    ember: (ctx, x, y, r) => {
      // Flame-ish diamond
      ctx.beginPath();
      ctx.moveTo(x, y - r * 1.25);
      ctx.lineTo(x + r * 0.9, y);
      ctx.lineTo(x, y + r * 0.9);
      ctx.lineTo(x - r * 0.9, y);
      ctx.closePath();
      ctx.fill();
    },
    leaf: (ctx, x, y, r) => {
      ctx.beginPath();
      ctx.ellipse(x, y, r * 1.1, r * 0.6, Math.PI / 4, 0, TAU);
      ctx.fill();
    },
    star: (ctx, x, y, r) => {
      // 4-point sparkle
      ctx.beginPath();
      ctx.moveTo(x, y - r * 1.4);
      ctx.lineTo(x + r * 0.35, y - r * 0.35);
      ctx.lineTo(x + r * 1.4, y);
      ctx.lineTo(x + r * 0.35, y + r * 0.35);
      ctx.lineTo(x, y + r * 1.4);
      ctx.lineTo(x - r * 0.35, y + r * 0.35);
      ctx.lineTo(x - r * 1.4, y);
      ctx.lineTo(x - r * 0.35, y - r * 0.35);
      ctx.closePath();
      ctx.fill();
    },
    square: (ctx, x, y, r) => {
      const s = r * 1.6;
      ctx.fillRect(Math.round(x - s / 2), Math.round(y - s / 2), Math.round(s), Math.round(s));
    },
    neonSquare: (ctx, x, y, r) => {
      const s = r * 1.4;
      ctx.fillRect(x - s / 2, y - s / 2, s, s);
    },
    shell: (ctx, x, y, r) => {
      ctx.beginPath();
      ctx.arc(x, y, r, 0, TAU);
      ctx.fill();
      // cross-hatch
      ctx.beginPath();
      ctx.moveTo(x - r, y); ctx.lineTo(x + r, y);
      ctx.moveTo(x, y - r); ctx.lineTo(x, y + r);
      ctx.lineWidth = 0.8;
      ctx.stroke();
    },
  };

  // =========================================================
  // Theme definitions
  // =========================================================
  const THEMES = [
    // 1. NEON TOKYO --------------------------------------------------
    {
      id: 'neon-tokyo',
      name: 'Neon Tokyo',
      scene: 'backgrounds/neon-tokyo.svg',
      bonusSymbol: '🍱',
      pelletGlyph: PELLETS.dot,
      music: {
        bpm: 112,
        chord: [220.00, 261.63, 329.63, 392.00],                // A minor 7
        arp: [440, 523.25, 659.25, 523.25, 440, 392, 329.63, 392],
        waveLead: 'square', wavePad: 'sawtooth', leadGain: 0.08, padGain: 0.06,
      },
      palette: {
        wall:      '#00f0ff',
        wallGlow:  '#00b7ff',
        wallFill:  '#001224',
        pellet:    '#ffe9b0',
        power:     '#ff6ec7',
        pac:       '#fff04d',
        ghosts:    ['#ff3b6b', '#ff9ad1', '#5ee7ff', '#ffb24a'],
        ghostDoor: '#ff6ec7',
        scared:    '#3a5bff',
        text:      '#e4f5ff',
        accent:    '#ff2bd6',
        bg0:       '#05010f',
        bg1:       '#0a0325',
        particle:  '#ff6ec7',
      },
      background(ctx, w, h, t) {
        paintGradient(ctx, w, h, '#05010f', '#0a0325');
        // Soft pulsing glows
        const p1 = 0.6 + 0.4 * Math.sin(t * 0.6);
        const p2 = 0.5 + 0.5 * Math.sin(t * 0.4 + 1.2);
        const g1 = ctx.createRadialGradient(w * 0.25, h * 0.35, 10, w * 0.25, h * 0.35, w * 0.45);
        g1.addColorStop(0, `rgba(255, 43, 214, ${0.18 * p1})`);
        g1.addColorStop(1, 'rgba(255, 43, 214, 0)');
        ctx.fillStyle = g1; ctx.fillRect(0, 0, w, h);
        const g2 = ctx.createRadialGradient(w * 0.75, h * 0.7, 10, w * 0.75, h * 0.7, w * 0.45);
        g2.addColorStop(0, `rgba(0, 240, 255, ${0.14 * p2})`);
        g2.addColorStop(1, 'rgba(0, 240, 255, 0)');
        ctx.fillStyle = g2; ctx.fillRect(0, 0, w, h);
      },
    },

    // 2. SYNTHWAVE SUNSET --------------------------------------------
    {
      id: 'synthwave-sunset',
      name: 'Synthwave Sunset',
      scene: 'backgrounds/synthwave-sunset.svg',
      bonusSymbol: '🌅',
      pelletGlyph: PELLETS.neonSquare,
      music: {
        bpm: 96,
        chord: [196.00, 246.94, 293.66, 369.99],                // G major 7 (soft)
        arp: [392, 493.88, 587.33, 493.88, 440, 392, 329.63, 293.66],
        waveLead: 'triangle', wavePad: 'sawtooth', leadGain: 0.07, padGain: 0.07,
      },
      palette: {
        wall:      '#ff3bd0',
        wallGlow:  '#ff6ac9',
        wallFill:  '#2a0538',
        pellet:    '#ffd8a0',
        power:     '#ffe14d',
        pac:       '#ffee66',
        ghosts:    ['#ff5577', '#ffaa55', '#55e0ff', '#ffd84a'],
        ghostDoor: '#ffe14d',
        scared:    '#5a3bff',
        text:      '#ffe2f5',
        accent:    '#ffa24d',
        bg0:       '#1a0226',
        bg1:       '#2a0320',
        particle:  '#ffbe4a',
      },
      background(ctx, w, h, t) {
        // Sky gradient
        const sky = ctx.createLinearGradient(0, 0, 0, h * 0.6);
        sky.addColorStop(0, '#120028');
        sky.addColorStop(0.5, '#6b0b6b');
        sky.addColorStop(1, '#ff4d8d');
        ctx.fillStyle = sky; ctx.fillRect(0, 0, w, h * 0.6);

        // Sun
        const cx = w / 2, cy = h * 0.56;
        const r = Math.min(w, h) * 0.18;
        const sun = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
        sun.addColorStop(0, '#fff29a');
        sun.addColorStop(0.5, '#ffb347');
        sun.addColorStop(1, 'rgba(255, 80, 120, 0.0)');
        ctx.fillStyle = sun;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, TAU);
        ctx.fill();

        // Sun slats (horizontal gaps over lower half of sun)
        ctx.fillStyle = '#1a0226';
        for (let i = 0; i < 5; i++) {
          const y = cy + (i / 5) * r * 0.95;
          ctx.fillRect(cx - r, y, r * 2, Math.max(1, r * 0.05));
        }

        // Ground (below horizon)
        paintGradient(ctx, w, h * 0.4, '#2a0320', '#0a0014');
        ctx.save();
        ctx.translate(0, h * 0.6);

        // Grid lines — perspective
        ctx.strokeStyle = 'rgba(255, 80, 200, 0.55)';
        ctx.lineWidth = 1;
        const rows = 10;
        for (let i = 0; i <= rows; i++) {
          const ty = ((i / rows) + ((t * 0.15) % (1 / rows))) * (h * 0.4);
          const a = 1 - ty / (h * 0.4);
          ctx.globalAlpha = a * 0.8;
          ctx.beginPath();
          ctx.moveTo(0, ty);
          ctx.lineTo(w, ty);
          ctx.stroke();
        }
        // Vertical lines converging to horizon
        const cols = 16;
        const horizonX = w / 2;
        for (let i = 0; i <= cols; i++) {
          const x = (i / cols) * w;
          ctx.globalAlpha = 0.4;
          ctx.beginPath();
          ctx.moveTo(x, 0);
          ctx.lineTo(horizonX, -2);
          ctx.stroke();
        }
        ctx.restore();
        ctx.globalAlpha = 1;
      },
    },

    // 3. VAPORWAVE BEACH --------------------------------------------
    {
      id: 'vaporwave-beach',
      name: 'Vaporwave Beach',
      scene: 'backgrounds/vaporwave-beach.svg',
      bonusSymbol: '🐚',
      pelletGlyph: PELLETS.shell,
      music: {
        bpm: 80,
        chord: [174.61, 220.00, 261.63, 329.63],                // F minor 7
        arp: [349.23, 415.30, 523.25, 659.25, 523.25, 440, 349.23, 329.63],
        waveLead: 'sine', wavePad: 'triangle', leadGain: 0.06, padGain: 0.07,
      },
      palette: {
        wall:      '#c9a0ff',
        wallGlow:  '#ff9adf',
        wallFill:  '#1a0a33',
        pellet:    '#e7ffef',
        power:     '#80ffdf',
        pac:       '#fff29a',
        ghosts:    ['#ff87c4', '#a3f0ff', '#d7b3ff', '#ffda6e'],
        ghostDoor: '#80ffdf',
        scared:    '#3a58d9',
        text:      '#e6ddff',
        accent:    '#80ffdf',
        bg0:       '#0c0420',
        bg1:       '#2b1250',
        particle:  '#ffa3e1',
      },
      background(ctx, w, h, t) {
        const sky = ctx.createLinearGradient(0, 0, 0, h);
        sky.addColorStop(0, '#2e0a4a');
        sky.addColorStop(0.5, '#6b2c91');
        sky.addColorStop(1, '#ff95b8');
        ctx.fillStyle = sky; ctx.fillRect(0, 0, w, h);

        // Stars (subtle)
        const s = stars('vapor', 70, w, h * 0.5);
        ctx.fillStyle = 'rgba(255,255,255,0.8)';
        s.forEach((st) => {
          const a = 0.4 + 0.6 * Math.abs(Math.sin(t * 1.2 + st.tw));
          ctx.globalAlpha = a;
          ctx.fillRect(st.x, st.y, st.r, st.r);
        });
        ctx.globalAlpha = 1;

        // Marble columns silhouettes at left and right
        const colH = h * 0.55;
        const colY = h - colH;
        ctx.fillStyle = 'rgba(255,255,255,0.08)';
        ctx.fillRect(w * 0.02, colY, 22, colH);
        ctx.fillRect(w * 0.95, colY, 22, colH);
      },
    },

    // 4. ARCTIC ICE --------------------------------------------------
    {
      id: 'arctic-ice',
      name: 'Arctic Ice',
      scene: 'backgrounds/arctic-ice.svg',
      bonusSymbol: '❄️',
      pelletGlyph: PELLETS.snowflake,
      music: {
        bpm: 104,
        chord: [261.63, 329.63, 392.00, 493.88],                // C major 7
        arp: [523.25, 659.25, 783.99, 987.77, 783.99, 659.25, 523.25, 493.88],
        waveLead: 'sine', wavePad: 'triangle', leadGain: 0.05, padGain: 0.06,
      },
      palette: {
        wall:      '#a8eaff',
        wallGlow:  '#eaffff',
        wallFill:  '#08243d',
        pellet:    '#e4f6ff',
        power:     '#90e3ff',
        pac:       '#ffe94d',
        ghosts:    ['#ff6b8a', '#ffb3d9', '#a4d8ff', '#ffd79a'],
        ghostDoor: '#baefff',
        scared:    '#2a6dff',
        text:      '#eaf7ff',
        accent:    '#7ad4ff',
        bg0:       '#01142a',
        bg1:       '#023054',
        particle:  '#baefff',
      },
      background(ctx, w, h, t) {
        paintGradient(ctx, w, h, '#01142a', '#023054');

        // Aurora: sweeping horizontal bands
        for (let i = 0; i < 3; i++) {
          const off = Math.sin(t * 0.2 + i * 1.7) * h * 0.1;
          const y = h * (0.1 + i * 0.12) + off;
          const g = ctx.createLinearGradient(0, y - 60, 0, y + 60);
          const hue = i === 0 ? '#7ad4ff' : i === 1 ? '#aaffcc' : '#a0c0ff';
          g.addColorStop(0, 'rgba(0,0,0,0)');
          g.addColorStop(0.5, hue + 'a0');
          g.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = g;
          ctx.globalAlpha = 0.35;
          ctx.fillRect(0, y - 60, w, 120);
        }
        ctx.globalAlpha = 1;

        // Snow
        const snow = stars('snow', 120, w, h);
        ctx.fillStyle = 'rgba(255,255,255,0.9)';
        snow.forEach((s) => {
          const y = (s.y + t * (20 + s.r * 15)) % h;
          const x = s.x + Math.sin(t * 0.5 + s.tw) * 4;
          ctx.beginPath();
          ctx.arc(x, y, s.r, 0, TAU);
          ctx.fill();
        });
      },
    },

    // 5. VOLCANIC ----------------------------------------------------
    {
      id: 'volcanic',
      name: 'Volcanic',
      scene: 'backgrounds/volcanic.svg',
      bonusSymbol: '🔥',
      pelletGlyph: PELLETS.ember,
      music: {
        bpm: 124,
        chord: [146.83, 174.61, 220.00, 277.18],                // D minor 7 (dark)
        arp: [293.66, 349.23, 440, 349.23, 293.66, 220, 246.94, 220],
        waveLead: 'sawtooth', wavePad: 'sawtooth', leadGain: 0.07, padGain: 0.05,
      },
      palette: {
        wall:      '#ff8833',
        wallGlow:  '#ffaa33',
        wallFill:  '#2a0a00',
        pellet:    '#ffe0a0',
        power:     '#ffea00',
        pac:       '#ffee66',
        ghosts:    ['#ff3333', '#ff9966', '#ffcc66', '#ff6600'],
        ghostDoor: '#ffea00',
        scared:    '#4b2bff',
        text:      '#fff4d6',
        accent:    '#ff4d00',
        bg0:       '#1a0200',
        bg1:       '#4d0a00',
        particle:  '#ff7733',
      },
      background(ctx, w, h, t) {
        const g = ctx.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0, '#200500');
        g.addColorStop(0.6, '#5a1100');
        g.addColorStop(1, '#ff4400');
        ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);

        // Heat haze pulsing
        const pulse = 0.5 + 0.5 * Math.sin(t * 1.4);
        const gl = ctx.createRadialGradient(w / 2, h, 20, w / 2, h, w * 0.9);
        gl.addColorStop(0, `rgba(255, 140, 40, ${0.45 + pulse * 0.2})`);
        gl.addColorStop(1, 'rgba(255, 140, 40, 0)');
        ctx.fillStyle = gl; ctx.fillRect(0, 0, w, h);

        // Rising embers
        const ems = stars('embers', 60, w, h);
        ems.forEach((e) => {
          const y = (h + e.y - (t * (40 + e.r * 40)) % (h + 40));
          const x = e.x + Math.sin(t * 0.6 + e.tw) * 10;
          const a = 0.2 + 0.8 * Math.abs(Math.sin(t * 1.3 + e.tw));
          ctx.fillStyle = `rgba(255, ${140 + Math.floor(e.hue * 80)}, 40, ${a})`;
          ctx.beginPath();
          ctx.arc(x, y, e.r, 0, TAU);
          ctx.fill();
        });
      },
    },

    // 6. FOREST ------------------------------------------------------
    {
      id: 'forest',
      name: 'Emerald Forest',
      scene: 'backgrounds/forest.svg',
      bonusSymbol: '🍃',
      pelletGlyph: PELLETS.leaf,
      music: {
        bpm: 92,
        chord: [196.00, 246.94, 293.66, 349.23],                // G major
        arp: [392, 440, 493.88, 587.33, 493.88, 440, 392, 349.23],
        waveLead: 'triangle', wavePad: 'sine', leadGain: 0.06, padGain: 0.07,
      },
      palette: {
        wall:      '#7cff8c',
        wallGlow:  '#b0ffb0',
        wallFill:  '#05260c',
        pellet:    '#e4ffa0',
        power:     '#ffe14d',
        pac:       '#ffee66',
        ghosts:    ['#ff7777', '#ffb0b0', '#7ae8ff', '#ffc266'],
        ghostDoor: '#ffe14d',
        scared:    '#2e60ff',
        text:      '#e9ffe4',
        accent:    '#4dff9a',
        bg0:       '#031a0e',
        bg1:       '#0a3a1a',
        particle:  '#a0ffb0',
      },
      background(ctx, w, h, t) {
        const g = ctx.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0, '#032615');
        g.addColorStop(1, '#0a4020');
        ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);

        // Tree silhouettes — simple triangles in parallax layers
        for (let layer = 0; layer < 3; layer++) {
          const baseY = h * (0.55 + layer * 0.15);
          const tint = `rgba(0, ${40 + layer * 25}, ${20 + layer * 20}, 0.85)`;
          ctx.fillStyle = tint;
          const offset = (t * (8 + layer * 10)) % 80;
          for (let x = -80 + offset; x < w + 80; x += 80) {
            const tw = 40 + (layer * 10);
            const th = 120 - layer * 20;
            ctx.beginPath();
            ctx.moveTo(x, baseY);
            ctx.lineTo(x + tw / 2, baseY - th);
            ctx.lineTo(x + tw, baseY);
            ctx.closePath();
            ctx.fill();
          }
        }

        // Fireflies
        const ff = stars('fireflies', 40, w, h);
        ff.forEach((f) => {
          const y = f.y + Math.sin(t * 0.8 + f.tw) * 20;
          const x = f.x + Math.cos(t * 0.7 + f.tw) * 25;
          const a = 0.4 + 0.6 * Math.abs(Math.sin(t * 2 + f.tw));
          ctx.fillStyle = `rgba(180, 255, 120, ${a})`;
          ctx.beginPath();
          ctx.arc(x, y, 1.6, 0, TAU);
          ctx.fill();
        });
      },
    },

    // 7. DEEP SPACE --------------------------------------------------
    {
      id: 'deep-space',
      name: 'Deep Space',
      scene: 'backgrounds/deep-space.svg',
      bonusSymbol: '⭐',
      pelletGlyph: PELLETS.star,
      music: {
        bpm: 72,
        chord: [130.81, 196.00, 261.63, 329.63],                // C (wide voicing)
        arp: [523.25, 659.25, 784, 1046.50, 784, 659.25, 523.25, 392],
        waveLead: 'sine', wavePad: 'sawtooth', leadGain: 0.05, padGain: 0.08,
      },
      palette: {
        wall:      '#8a7cff',
        wallGlow:  '#b0a0ff',
        wallFill:  '#08001f',
        pellet:    '#e4e0ff',
        power:     '#ff6edf',
        pac:       '#fff04d',
        ghosts:    ['#ff5566', '#ff99cc', '#66ddff', '#ffaa77'],
        ghostDoor: '#ff6edf',
        scared:    '#5a3bff',
        text:      '#e8e0ff',
        accent:    '#6b52ff',
        bg0:       '#02000f',
        bg1:       '#080022',
        particle:  '#c4b8ff',
      },
      background(ctx, w, h, t) {
        paintGradient(ctx, w, h, '#02000f', '#080022');

        // Nebulae
        const n1 = ctx.createRadialGradient(w * 0.3, h * 0.3, 20, w * 0.3, h * 0.3, w * 0.5);
        n1.addColorStop(0, 'rgba(120, 70, 255, 0.25)');
        n1.addColorStop(1, 'rgba(120, 70, 255, 0)');
        ctx.fillStyle = n1; ctx.fillRect(0, 0, w, h);
        const n2 = ctx.createRadialGradient(w * 0.75, h * 0.6, 20, w * 0.75, h * 0.6, w * 0.45);
        n2.addColorStop(0, 'rgba(255, 100, 200, 0.18)');
        n2.addColorStop(1, 'rgba(255, 100, 200, 0)');
        ctx.fillStyle = n2; ctx.fillRect(0, 0, w, h);

        // Stars
        const s = stars('space', 180, w, h);
        s.forEach((st) => {
          const a = 0.4 + 0.6 * Math.abs(Math.sin(t * (0.8 + st.hue * 1.4) + st.tw));
          ctx.fillStyle = `rgba(255,255,255,${a})`;
          ctx.beginPath();
          ctx.arc(st.x, st.y, st.r, 0, TAU);
          ctx.fill();
        });
      },
    },

    // 8. 8-BIT CLASSIC ----------------------------------------------
    {
      id: '8bit-classic',
      name: '8-Bit Classic',
      scene: 'backgrounds/8bit-classic.svg',
      bonusSymbol: '🍒',
      pelletGlyph: PELLETS.square,
      music: {
        bpm: 128,
        chord: [261.63, 329.63, 392.00, 523.25],                // C major
        arp: [523.25, 659.25, 784, 659.25, 523.25, 659.25, 784, 659.25],
        waveLead: 'square', wavePad: 'square', leadGain: 0.07, padGain: 0.03,
      },
      palette: {
        wall:      '#2121ff',
        wallGlow:  '#2121ff',
        wallFill:  '#000088',
        pellet:    '#ffb897',
        power:     '#ffb897',
        pac:       '#ffff00',
        ghosts:    ['#ff0000', '#ffb8ff', '#00ffff', '#ffb852'],
        ghostDoor: '#ffb8ff',
        scared:    '#2121ff',
        text:      '#ffffff',
        accent:    '#ffff00',
        bg0:       '#000000',
        bg1:       '#000000',
        particle:  '#ffff00',
      },
      background(ctx, w, h /*, t */) {
        ctx.fillStyle = '#000000';
        ctx.fillRect(0, 0, w, h);
      },
    },
  ];

  // Expose a tiny API on window so game.js can grab it without modules.
  window.PacColThemes = {
    all: THEMES,
    byIndex(i) { return THEMES[((i % THEMES.length) + THEMES.length) % THEMES.length]; },
    byId(id)   { return THEMES.find((t) => t.id === id) || THEMES[0]; },
  };
})();
