/* =========================================================
 * PacCol — Neon Infinite
 * Procedurally generated Pac-Man clone with modern neon FX.
 * ========================================================= */
(() => {
  'use strict';

  // ----- Grid / tile constants -----
  const COLS = 28;
  const ROWS = 31;
  const TILE = 24;           // px per tile

  // Tile codes
  const T = {
    WALL: 0,
    EMPTY: 1,
    PELLET: 2,
    POWER: 3,
    GHOST_HOUSE: 4,
    GHOST_DOOR: 5,
    TUNNEL: 6,
  };

  // Directions
  const DIR = {
    NONE:  { x: 0,  y: 0  },
    LEFT:  { x: -1, y: 0  },
    RIGHT: { x: 1,  y: 0  },
    UP:    { x: 0,  y: -1 },
    DOWN:  { x: 0,  y: 1  },
  };
  const opposite = (d) => ({ x: -d.x, y: -d.y });
  // Pre-allocated direction list for hot-path iteration (Ghost.pickDirectionAt)
  const DIR_LIST = [DIR.UP, DIR.LEFT, DIR.DOWN, DIR.RIGHT];

  // ----- Utilities -----
  const rand = (n) => Math.floor(Math.random() * n);
  const choice = (arr) => arr[rand(arr.length)];
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const manhattan = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

  // =========================================================
  //  AUDIO — loaded samples + Web Audio synthesis
  // =========================================================
  class AudioFX {
    constructor() {
      this.ctx = null;
      this.master = null;
      this.buffers = {};
      this.enabled = true;
      this.wakaLast = 0;
    }
    async init() {
      if (this.ctx) return;
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      const savedVol = parseFloat(localStorage.getItem('paccol_volume'));
      this.master.gain.value = (!isNaN(savedVol) && savedVol >= 0 && savedVol <= 1) ? savedVol : 0.55;
      // Light limiter to tame peaks when many sounds stack
      this.limiter = this.ctx.createDynamicsCompressor();
      this.limiter.threshold.value = -8;   // dB
      this.limiter.knee.value = 4;
      this.limiter.ratio.value = 6;
      this.limiter.attack.value = 0.003;
      this.limiter.release.value = 0.12;
      this.master.connect(this.limiter).connect(this.ctx.destination);
      await Promise.all([
        this.load('waka',  'sfx/pac-man-waka-waka.mp3'),
        this.load('death', 'sfx/8d82b5_pacman_dies_sound_effect.mp3'),
      ]);
    }
    async load(name, url) {
      try {
        const res = await fetch(url);
        if (!res.ok) throw new Error(res.statusText);
        const arr = await res.arrayBuffer();
        this.buffers[name] = await this.ctx.decodeAudioData(arr);
      } catch (e) {
        console.warn('[audio] failed to load', url, e);
      }
    }
    resume() { if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume(); }
    setEnabled(b) { this.enabled = b; if (this.master) this.master.gain.value = b ? 0.55 : 0; }
    toggle() { this.setEnabled(!this.enabled); return this.enabled; }

    _playBuffer(name, vol = 1, rate = 1) {
      if (!this.ctx || !this.enabled || !this.buffers[name]) return null;
      const src = this.ctx.createBufferSource();
      src.buffer = this.buffers[name];
      src.playbackRate.value = rate;
      const g = this.ctx.createGain();
      g.gain.value = vol;
      src.connect(g).connect(this.master);
      src.start();
      return src;
    }

    // --- Sampled ---
    // Looping "waka waka" driven by whether Pac-Man is moving. Call startWaka()
    // every frame he's moving and stopWaka() otherwise — idempotent.
    startWaka() {
      if (!this.ctx || !this.enabled || !this.buffers.waka) return;
      if (this.wakaSource) return;
      const src = this.ctx.createBufferSource();
      src.buffer = this.buffers.waka;
      src.loop = true;
      const g = this.ctx.createGain();
      g.gain.value = 0.45;
      src.connect(g).connect(this.master);
      src.start();
      this.wakaSource = src;
      this.wakaGain = g;
    }
    stopWaka() {
      if (!this.wakaSource) return;
      try { this.wakaSource.stop(); } catch (_) {}
      this.wakaSource = null;
      this.wakaGain = null;
    }
    death() {
      this.stopWaka();
      this._playBuffer('death', 0.8);
    }

    // --- Synthesized ---
    _blip(freq, dur = 0.1, type = 'square', vol = 0.22) {
      if (!this.ctx || !this.enabled) return;
      const t = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(g).connect(this.master);
      osc.start(t);
      osc.stop(t + dur + 0.02);
    }
    _sweep(f0, f1, dur = 0.25, type = 'square', vol = 0.22) {
      if (!this.ctx || !this.enabled) return;
      const t = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(f0, t);
      osc.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(g).connect(this.master);
      osc.start(t);
      osc.stop(t + dur + 0.02);
    }
    powerPellet() {
      // Rising arpeggio — "you got the power"
      this._blip(523, 0.08, 'square', 0.22);
      setTimeout(() => this._blip(784,  0.08, 'square', 0.22), 70);
      setTimeout(() => this._blip(1047, 0.16, 'square', 0.24), 140);
    }
    ghostEaten() {
      // Descending zap
      this._sweep(1400, 180, 0.28, 'square', 0.28);
    }
    levelClear() {
      const notes = [523, 659, 784, 1047, 1319];
      notes.forEach((f, i) => setTimeout(() => this._blip(f, 0.13, 'triangle', 0.26), i * 95));
    }
    gameStart() {
      this._blip(523, 0.09, 'square', 0.2);
      setTimeout(() => this._blip(659, 0.09, 'square', 0.2), 110);
      setTimeout(() => this._blip(988, 0.18, 'square', 0.22), 220);
    }
    gameOver() {
      // Defeated slow descent
      [659, 523, 415, 330, 262, 196].forEach((f, i) =>
        setTimeout(() => this._blip(f, 0.22, 'sawtooth', 0.22), i * 160));
    }
    fruit() {
      this._blip(880, 0.08, 'triangle', 0.22);
      setTimeout(() => this._blip(1319, 0.10, 'triangle', 0.24), 60);
    }
    // One-shot "pickup/coin" used for combo milestones
    coin() {
      this._blip(988, 0.05, 'square', 0.2);
      setTimeout(() => this._blip(1319, 0.07, 'square', 0.2), 55);
    }
    extraLife() {
      const notes = [523, 659, 784, 1047, 1319];
      notes.forEach((f, i) => setTimeout(() => this._blip(f, 0.12, 'triangle', 0.24), i * 80));
    }
    achievement() {
      this._blip(880, 0.08, 'sine', 0.22);
      setTimeout(() => this._blip(1319, 0.12, 'sine', 0.24), 80);
      setTimeout(() => this._blip(1760, 0.14, 'triangle', 0.22), 180);
    }
    laserShoot() {
      this._sweep(2200, 220, 0.22, 'sawtooth', 0.25);
    }
    bombBlast() {
      if (!this.ctx || !this.enabled) return;
      const ctx = this.ctx;
      const t = ctx.currentTime;
      // White-noise burst through a band-pass
      const buf = ctx.createBuffer(1, ctx.sampleRate * 0.35, ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const bp = ctx.createBiquadFilter();
      bp.type = 'lowpass';
      bp.frequency.setValueAtTime(1800, t);
      bp.frequency.exponentialRampToValueAtTime(240, t + 0.35);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.5, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
      src.connect(bp).connect(g).connect(this.master);
      src.start(t);
    }
    freeze() {
      // Descending glassy chime
      this._blip(1568, 0.10, 'triangle', 0.2);
      setTimeout(() => this._blip(1175, 0.10, 'triangle', 0.2), 50);
      setTimeout(() => this._blip(880,  0.14, 'sine', 0.2), 100);
    }
    magnet() {
      // Upward sweep plus high blip
      this._sweep(400, 1400, 0.2, 'sine', 0.18);
      setTimeout(() => this._blip(1760, 0.08, 'triangle', 0.18), 180);
    }

    // ---- Siren: a looping sawtooth drone whose pitch rises as pellets deplete ----
    ensureSiren() {
      if (this.siren || !this.ctx || !this.enabled) return;
      const ctx = this.ctx;
      const t = ctx.currentTime;
      const o1 = ctx.createOscillator();
      const o2 = ctx.createOscillator();
      o1.type = 'sawtooth';
      o2.type = 'sawtooth';
      o1.frequency.setValueAtTime(160, t);
      o2.frequency.setValueAtTime(163, t); // slight detune for motion
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(900, t);
      lp.Q.value = 0.8;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.06, t + 0.3);
      o1.connect(lp); o2.connect(lp);
      lp.connect(g).connect(this.master);
      o1.start(t); o2.start(t);
      this.siren = { o1, o2, g, lp };
    }
    setSirenIntensity(x) {
      // x in [0,1]: 0 = calm (low pitch), 1 = critical (high pitch + brighter filter)
      if (!this.siren || !this.ctx) return;
      const ctx = this.ctx;
      const t = ctx.currentTime + 0.05;
      const f = 150 + x * 260;                   // 150Hz → 410Hz
      this.siren.o1.frequency.linearRampToValueAtTime(f,     t);
      this.siren.o2.frequency.linearRampToValueAtTime(f + 3, t);
      this.siren.lp.frequency.linearRampToValueAtTime(700 + x * 1200, t);
    }
    muteSiren(m) {
      if (!this.siren || !this.ctx) return;
      const t = this.ctx.currentTime + 0.05;
      this.siren.g.gain.cancelScheduledValues(t);
      this.siren.g.gain.linearRampToValueAtTime(m ? 0.0001 : 0.06, t + 0.25);
    }
    stopSiren() {
      if (!this.siren) return;
      try {
        const t = this.ctx.currentTime;
        this.siren.g.gain.cancelScheduledValues(t);
        this.siren.g.gain.linearRampToValueAtTime(0.0001, t + 0.2);
        this.siren.o1.stop(t + 0.3);
        this.siren.o2.stop(t + 0.3);
      } catch (_) {}
      this.siren = null;
    }

    // ---- Fright pad (during power-pellet window): slow wobble pad ----
    ensureFright() {
      if (this.fright || !this.ctx || !this.enabled) return;
      const ctx = this.ctx;
      const t = ctx.currentTime;
      const o = ctx.createOscillator();
      o.type = 'square';
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      lfo.frequency.value = 6; // wobble speed
      lfoGain.gain.value = 35;
      lfo.connect(lfoGain).connect(o.frequency);
      o.frequency.setValueAtTime(220, t);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 800;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.05, t + 0.3);
      o.connect(lp).connect(g).connect(this.master);
      o.start(t); lfo.start(t);
      this.fright = { o, lfo, g, lp };
    }
    stopFright() {
      if (!this.fright) return;
      try {
        const t = this.ctx.currentTime;
        this.fright.g.gain.cancelScheduledValues(t);
        this.fright.g.gain.linearRampToValueAtTime(0.0001, t + 0.25);
        this.fright.o.stop(t + 0.3);
        this.fright.lfo.stop(t + 0.3);
      } catch (_) {}
      this.fright = null;
    }

    // =========================================================
    // Per-theme music bed — synthesised pad + arpeggio
    // =========================================================
    setMusicEnabled(b) {
      this.musicEnabled = b;
      if (!b) this.stopMusic();
    }

    startMusic(spec) {
      if (!this.ctx || !this.enabled || !spec) return;
      if (this.musicEnabled === false) return;
      this.stopMusic();
      const ctx = this.ctx;

      // Shared output with its own gain so we can fade in/out and duck on events
      const out = ctx.createGain();
      out.gain.setValueAtTime(0.0001, ctx.currentTime);
      out.gain.exponentialRampToValueAtTime(0.8, ctx.currentTime + 2.0);
      out.connect(this.master);

      // Pad: sustained chord voices through a lowpass
      const padLP = ctx.createBiquadFilter();
      padLP.type = 'lowpass';
      padLP.frequency.value = 1100;
      padLP.Q.value = 0.7;
      const padG = ctx.createGain();
      padG.gain.value = spec.padGain || 0.06;
      padLP.connect(padG).connect(out);

      const padVoices = spec.chord.map((freq) => {
        const o = ctx.createOscillator();
        o.type = spec.wavePad || 'triangle';
        o.frequency.value = freq;
        const det = ctx.createOscillator();
        det.type = spec.wavePad || 'triangle';
        det.frequency.value = freq * 1.005; // subtle detune
        o.connect(padLP);
        det.connect(padLP);
        o.start(); det.start();
        return { o, det };
      });

      this.music = {
        spec,
        out,
        padLP, padG,
        padVoices,
        beatIndex: 0,
        nextBeatTime: ctx.currentTime + 0.1,
        schedulerTimer: null,
      };

      // Scheduler: look ahead 250ms, run every 100ms
      const LOOKAHEAD = 0.25;
      const spb = 60 / spec.bpm / 2; // 8th-note
      const baseArp = spec.arp;
      // Auto-generate pattern variations so long runs don't feel monotonous.
      // We rotate a different arp every 32 beats (4 bars of 8ths).
      const variations = [
        baseArp,
        [...baseArp].reverse(),
        baseArp.map((n, i) => i % 2 === 0 ? n * 2 : n / 2),   // octave-jump
        [baseArp[0], baseArp[2], baseArp[4], baseArp[6], baseArp[1], baseArp[3], baseArp[5], baseArp[7]],
      ];
      const music = this.music;
      const bassHz = spec.chord[0] / 2;   // one octave below chord root

      const scheduleAtBeat = (beatTime, idx) => {
        const arp = variations[Math.floor(idx / 32) % variations.length];
        const note = arp[idx % arp.length];
        // Lead voice — short plucky envelope
        const o = ctx.createOscillator();
        o.type = spec.waveLead || 'square';
        o.frequency.value = note;
        const lfoDet = 1 + (Math.random() - 0.5) * 0.004;
        o.detune.value = lfoDet * 0;
        const g = ctx.createGain();
        const peak = spec.leadGain || 0.06;
        g.gain.setValueAtTime(0.0001, beatTime);
        g.gain.exponentialRampToValueAtTime(peak, beatTime + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0001, beatTime + spb * 0.9);
        // Small filtered lowpass for lead to tame harshness
        const leadLP = ctx.createBiquadFilter();
        leadLP.type = 'lowpass';
        leadLP.frequency.value = 2600;
        o.connect(leadLP).connect(g).connect(out);
        o.start(beatTime);
        o.stop(beatTime + spb * 0.95);

        // Bass pulse on quarter notes (idx % 2 === 0)
        if (idx % 2 === 0) {
          const bo = ctx.createOscillator();
          bo.type = 'sawtooth';
          bo.frequency.value = bassHz;
          const bg = ctx.createGain();
          const bpeak = (spec.padGain || 0.06) * 0.9;
          bg.gain.setValueAtTime(0.0001, beatTime);
          bg.gain.exponentialRampToValueAtTime(bpeak, beatTime + 0.01);
          bg.gain.exponentialRampToValueAtTime(0.0001, beatTime + spb * 1.8);
          const bLP = ctx.createBiquadFilter();
          bLP.type = 'lowpass';
          bLP.frequency.value = 320;
          bo.connect(bLP).connect(bg).connect(out);
          bo.start(beatTime);
          bo.stop(beatTime + spb * 1.85);
        }
      };

      const tick = () => {
        if (!this.music || this.music !== music) return;
        if (music.paused) return;  // tab backgrounded — no scheduling
        const now = ctx.currentTime;
        // Guard against catch-up storms: if we're wildly behind (> 2s), skip
        // the backlog and resume from "now". This handles throttled tabs.
        if (music.nextBeatTime < now - 2) {
          music.nextBeatTime = now + spb;
        }
        while (music.nextBeatTime < now + LOOKAHEAD) {
          scheduleAtBeat(music.nextBeatTime, music.beatIndex);
          music.beatIndex++;
          music.nextBeatTime += spb;
        }
      };
      music.schedulerTimer = setInterval(tick, 100);
      tick();
    }

    stopMusic() {
      if (!this.music) return;
      const m = this.music;
      this.music = null;
      try {
        if (m.schedulerTimer) clearInterval(m.schedulerTimer);
        if (!this.ctx) return;
        const t = this.ctx.currentTime;
        m.out.gain.cancelScheduledValues(t);
        m.out.gain.setValueAtTime(m.out.gain.value, t);
        m.out.gain.exponentialRampToValueAtTime(0.0001, t + 0.8);
        m.padVoices.forEach((v) => { try { v.o.stop(t + 0.9); v.det.stop(t + 0.9); } catch(_){} });
      } catch (_) {}
    }
  }

  // =========================================================
  //  MAZE GENERATION (symmetric, connected, pac-man style)
  // =========================================================
  function generateMaze(level) {
    const grid = new Array(ROWS);
    for (let r = 0; r < ROWS; r++) {
      grid[r] = new Array(COLS).fill(T.WALL);
    }

    // Pick a layout style per level. Tuned forgiving: "tight" is retired
    // entirely, levels 1–3 are always "open" so the player has a gentle
    // on-ramp, and later levels rotate between friendly styles.
    const styleNames = ['open', 'sparse', 'classic'];
    const mazeStyle = level <= 3
      ? 'open'
      : styleNames[Math.floor(Math.random() * styleNames.length)];

    const halfCols = Math.floor(COLS / 2); // 14
    // We'll carve the left half then mirror to the right.

    // Reserve ghost house region (center): rows 13-15, cols 11-16
    const ghostHouse = { r0: 13, r1: 15, c0: 11, c1: 16 };
    // Tunnel row
    const tunnelRow = 14;

    // Carver: randomized walk on a lattice of "rooms"
    // Use cells at odd coordinates (r odd, c odd) as room cells.
    // Start from a safe seed away from ghost house.
    const inBounds = (r, c) => r >= 1 && r < ROWS - 1 && c >= 1 && c < halfCols;

    const isInGhostHouseZone = (r, c) =>
      r >= ghostHouse.r0 - 1 && r <= ghostHouse.r1 + 1 &&
      c >= ghostHouse.c0 - 1 && c <= ghostHouse.c1 + 1;

    // Cell grid for DFS
    const visited = {};
    const key = (r, c) => r + ',' + c;

    // Valid lattice cells: odd rows, odd cols, avoid ghost house area
    const cells = [];
    for (let r = 1; r < ROWS - 1; r += 2) {
      for (let c = 1; c < halfCols; c += 2) {
        if (!isInGhostHouseZone(r, c)) cells.push({ r, c });
      }
    }

    // Seed by opening every lattice cell (they'll become corridors)
    cells.forEach(({ r, c }) => (grid[r][c] = T.EMPTY));

    // Randomized DFS connecting lattice cells
    const start = cells[0];
    const stack = [start];
    visited[key(start.r, start.c)] = true;

    const neighbors = (r, c) => {
      const n = [
        { r: r - 2, c },
        { r: r + 2, c },
        { r, c: c - 2 },
        { r, c: c + 2 },
      ];
      // shuffle
      for (let i = n.length - 1; i > 0; i--) {
        const j = rand(i + 1);
        [n[i], n[j]] = [n[j], n[i]];
      }
      return n.filter(
        (p) => inBounds(p.r, p.c) && !isInGhostHouseZone(p.r, p.c) && !visited[key(p.r, p.c)]
      );
    };

    while (stack.length) {
      const cur = stack[stack.length - 1];
      const unvisited = neighbors(cur.r, cur.c);
      if (unvisited.length === 0) {
        stack.pop();
        continue;
      }
      const nxt = choice(unvisited);
      // carve wall between cur and nxt
      const wr = (cur.r + nxt.r) / 2;
      const wc = (cur.c + nxt.c) / 2;
      grid[wr][wc] = T.EMPTY;
      grid[nxt.r][nxt.c] = T.EMPTY;
      visited[key(nxt.r, nxt.c)] = true;
      stack.push(nxt);
    }

    // Add extra random openings to create loops (so it doesn't feel like a
    // maze). Tuned forgiving: high baseline so mazes default to lots of
    // shortcuts / escape routes. "tight" style is retired so we only raise.
    let baseLoop = 0.55 + level * 0.008;
    if (mazeStyle === 'sparse') baseLoop += 0.10;
    else if (mazeStyle === 'open') baseLoop += 0.25;
    const loopChance = clamp(baseLoop, 0.5, 0.85);
    for (let r = 2; r < ROWS - 2; r++) {
      for (let c = 2; c < halfCols; c++) {
        if (grid[r][c] !== T.WALL) continue;
        if (isInGhostHouseZone(r, c)) continue;
        // Only carve single-cell walls between two empties (horizontal or vertical)
        const horiz =
          grid[r][c - 1] === T.EMPTY && grid[r][c + 1] === T.EMPTY &&
          grid[r - 1] && grid[r - 1][c] === T.WALL && grid[r + 1] && grid[r + 1][c] === T.WALL;
        const vert =
          grid[r - 1][c] === T.EMPTY && grid[r + 1][c] === T.EMPTY &&
          grid[r][c - 1] === T.WALL && grid[r][c + 1] === T.WALL;
        if ((horiz || vert) && Math.random() < loopChance) {
          grid[r][c] = T.EMPTY;
        }
      }
    }

    // Mirror left half to right half (skip center column of symmetry)
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < halfCols; c++) {
        grid[r][COLS - 1 - c] = grid[r][c];
      }
    }

    // Carve ghost house
    for (let r = ghostHouse.r0; r <= ghostHouse.r1; r++) {
      for (let c = ghostHouse.c0; c <= ghostHouse.c1; c++) {
        // Inside walls (hollow box)
        if (r === ghostHouse.r0 || r === ghostHouse.r1 ||
            c === ghostHouse.c0 || c === ghostHouse.c1) {
          grid[r][c] = T.WALL;
        } else {
          grid[r][c] = T.GHOST_HOUSE;
        }
      }
    }
    // Ghost door (top center of house)
    grid[ghostHouse.r0][13] = T.GHOST_DOOR;
    grid[ghostHouse.r0][14] = T.GHOST_DOOR;
    // Open cell above ghost door
    grid[ghostHouse.r0 - 1][13] = T.EMPTY;
    grid[ghostHouse.r0 - 1][14] = T.EMPTY;

    // Tunnels: ensure the tunnel row has corridors at edges and is walkable across
    for (let c = 0; c < COLS; c++) {
      if (c <= 5 || c >= COLS - 6) {
        grid[tunnelRow][c] = T.EMPTY;
      }
    }
    grid[tunnelRow][0] = T.TUNNEL;
    grid[tunnelRow][COLS - 1] = T.TUNNEL;
    // Seal the column edges other than tunnel
    for (let r = 0; r < ROWS; r++) {
      if (r !== tunnelRow) {
        grid[r][0] = T.WALL;
        grid[r][COLS - 1] = T.WALL;
      }
    }

    // Top/bottom outer walls
    for (let c = 0; c < COLS; c++) {
      grid[0][c] = T.WALL;
      grid[ROWS - 1][c] = T.WALL;
    }

    // Connectivity pass — BFS from a known-open tile, fill unreachable empties as walls
    const seed = findFirstEmpty(grid);
    const reachable = bfsReachable(grid, seed);
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        if ((grid[r][c] === T.EMPTY) && !reachable[r][c]) {
          grid[r][c] = T.WALL;
        }
      }
    }

    // Populate pellets on all empty tiles
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        if (grid[r][c] === T.EMPTY) grid[r][c] = T.PELLET;
      }
    }

    // Place 4 power pellets in symmetric corners (find nearest open tiles).
    // "Open" style gets an extra power pellet near the top-centre.
    const powerAnchors = [
      { r: 3, c: 1 },
      { r: 3, c: COLS - 2 },
      { r: ROWS - 4, c: 1 },
      { r: ROWS - 4, c: COLS - 2 },
    ];
    if (mazeStyle === 'open') powerAnchors.push({ r: 2, c: Math.floor(COLS / 2) });
    powerAnchors.forEach((p) => {
      const near = findNearestTile(grid, p.r, p.c, (t) => t === T.PELLET);
      if (near) grid[near.r][near.c] = T.POWER;
    });

    // Remove pellets on tunnel row edges (no pellets in tunnel)
    for (let c = 0; c < COLS; c++) {
      if (c <= 4 || c >= COLS - 5) {
        if (grid[tunnelRow][c] === T.PELLET) grid[tunnelRow][c] = T.EMPTY;
      }
    }
    // No pellets in ghost house zone / right above door
    grid[ghostHouse.r0 - 1][13] = T.EMPTY;
    grid[ghostHouse.r0 - 1][14] = T.EMPTY;

    // Find a guaranteed-walkable Pac-Man spawn near the classic location
    const walkable = (t) => t === T.PELLET || t === T.POWER || t === T.EMPTY;
    const pacSpawnNear = findNearestTile(grid, ROWS - 8, 13, walkable)
                       || findNearestTile(grid, ROWS - 8, 14, walkable)
                       || findFirstEmpty(grid);

    // Find a safe tile above the ghost door for Blinky
    const blinkySpawn = findNearestTile(grid, ghostHouse.r0 - 1, 13, walkable)
                      || { r: ghostHouse.r0 - 1, c: 13 };

    return {
      grid,
      ghostHouse,
      tunnelRow,
      pacSpawn: { c: pacSpawnNear.c, r: pacSpawnNear.r },
      ghostSpawns: [
        { c: blinkySpawn.c, r: blinkySpawn.r },                // Blinky (outside)
        { c: 13.5, r: (ghostHouse.r0 + ghostHouse.r1) / 2 },   // Pinky
        { c: 12, r: (ghostHouse.r0 + ghostHouse.r1) / 2 },     // Inky
        { c: 15, r: (ghostHouse.r0 + ghostHouse.r1) / 2 },     // Clyde
      ],
    };
  }

  function findFirstEmpty(grid) {
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        if (grid[r][c] === T.EMPTY) return { r, c };
      }
    }
    return { r: 1, c: 1 };
  }

  function bfsReachable(grid, start) {
    const reach = Array.from({ length: ROWS }, () => new Array(COLS).fill(false));
    const q = [start];
    reach[start.r][start.c] = true;
    while (q.length) {
      const { r, c } = q.shift();
      [[1,0],[-1,0],[0,1],[0,-1]].forEach(([dr, dc]) => {
        const nr = r + dr, nc = c + dc;
        if (nr < 0 || nr >= ROWS || nc < 0 || nc >= COLS) return;
        if (reach[nr][nc]) return;
        const t = grid[nr][nc];
        if (t === T.EMPTY || t === T.PELLET || t === T.POWER || t === T.TUNNEL) {
          reach[nr][nc] = true;
          q.push({ r: nr, c: nc });
        }
      });
    }
    return reach;
  }

  function findNearestTile(grid, r0, c0, pred) {
    const seen = new Set();
    const q = [{ r: r0, c: c0 }];
    seen.add(r0 + ',' + c0);
    while (q.length) {
      const { r, c } = q.shift();
      if (r >= 0 && r < ROWS && c >= 0 && c < COLS) {
        if (pred(grid[r][c])) return { r, c };
      }
      [[1,0],[-1,0],[0,1],[0,-1]].forEach(([dr, dc]) => {
        const nr = r + dr, nc = c + dc;
        const k = nr + ',' + nc;
        if (seen.has(k)) return;
        if (nr < 0 || nr >= ROWS || nc < 0 || nc >= COLS) return;
        seen.add(k);
        q.push({ r: nr, c: nc });
      });
    }
    return null;
  }

  // =========================================================
  //  GAME ENTITIES
  // =========================================================
  class Entity {
    constructor(c, r, speed) {
      this.c = c;
      this.r = r;
      this.dir = { ...DIR.LEFT };
      this.nextDir = { ...DIR.LEFT };
      this.speed = speed; // tiles per second
    }
    get tile() { return { c: Math.round(this.c), r: Math.round(this.r) }; }
    get pos() { return { x: this.c * TILE + TILE / 2, y: this.r * TILE + TILE / 2 }; }
  }

  class Pacman extends Entity {
    constructor(c, r) {
      super(c, r, 7.5);
      this.mouth = 0;
      this.mouthDir = 1;
      this.alive = true;
      this.deathAnim = 0;
    }
    update(dt, game) {
      if (!this.alive) {
        this.deathAnim = Math.min(1, this.deathAnim + dt * 0.8);
        return;
      }

      const maze = game.maze;

      // Instant reversal — buffered direction is opposite of current
      if (!sameDir(this.nextDir, DIR.NONE) && sameDir(this.nextDir, opposite(this.dir))) {
        this.dir = { ...this.nextDir };
        this.nextDir = { ...DIR.NONE };
      }

      // Sub-stepped tile-center movement. Never teleports.
      let remaining = this.speed * dt;
      let guard = 6;
      while (remaining > 1e-7 && guard-- > 0) {
        const tc = Math.round(this.c);
        const tr = Math.round(this.r);
        const atCenter =
          Math.abs(this.c - tc) < 1e-4 && Math.abs(this.r - tr) < 1e-4;

        if (atCenter) {
          this.c = tc; this.r = tr;

          // Apply buffered perpendicular turn if it opens a walkable direction
          if (!sameDir(this.nextDir, DIR.NONE) && !sameDir(this.nextDir, this.dir)) {
            if (canMove(maze, tc, tr, this.nextDir, true)) {
              this.dir = { ...this.nextDir };
              this.nextDir = { ...DIR.NONE };
            }
          }
          // Hitting a wall? Stop cleanly.
          if (!canMove(maze, tc, tr, this.dir, true)) {
            this.dir = { ...DIR.NONE };
            break;
          }
        }

        if (sameDir(this.dir, DIR.NONE)) break;

        // Advance at most to the next tile center along current axis
        let dist;
        if (this.dir.x > 0)      dist = (Math.floor(this.c) + 1) - this.c;
        else if (this.dir.x < 0) dist = this.c - (Math.ceil(this.c) - 1);
        else if (this.dir.y > 0) dist = (Math.floor(this.r) + 1) - this.r;
        else                     dist = this.r - (Math.ceil(this.r) - 1);

        // Exactly on a center gives dist=1 by construction (the whole tile)
        const move = Math.min(dist, remaining);
        this.c += this.dir.x * move;
        this.r += this.dir.y * move;
        remaining -= move;

        // Snap off float drift after a sub-step that lands on a center
        const nc = Math.round(this.c), nr = Math.round(this.r);
        if (Math.abs(this.c - nc) < 1e-4) this.c = nc;
        if (Math.abs(this.r - nr) < 1e-4) this.r = nr;

        // Tunnel wrap (only on tunnel row)
        if (Math.round(this.r) === maze.tunnelRow) {
          if (this.c < -0.5) this.c = COLS - 0.5;
          else if (this.c > COLS - 0.5) this.c = -0.5;
        }
      }

      // Eat what's under us (direct vars — no per-frame object allocation)
      const etC = Math.round(this.c), etR = Math.round(this.r);
      const g = maze.grid;
      if (etR >= 0 && etR < ROWS && etC >= 0 && etC < COLS) {
        const t = g[etR][etC];
        if (t === T.PELLET) {
          g[etR][etC] = T.EMPTY;
          game.onPelletEaten(false);
        } else if (t === T.POWER) {
          g[etR][etC] = T.EMPTY;
          game.onPelletEaten(true);
        }
      }

      // Mouth animation
      this.mouth += dt * 14 * this.mouthDir;
      if (this.mouth > 0.9) { this.mouth = 0.9; this.mouthDir = -1; }
      if (this.mouth < 0)   { this.mouth = 0;   this.mouthDir = 1; }
      if (sameDir(this.dir, DIR.NONE)) this.mouth = 0.15;
    }
  }

  class Ghost extends Entity {
    constructor(c, r, color, name, scatterTarget) {
      super(c, r, 7.0);
      this.color = color;
      this.name = name;
      this.scatterTarget = scatterTarget;
      this.state = 'scatter';  // scatter | chase | frightened | eaten
      this.inHouse = name !== 'blinky';
      this.releaseDelay = { blinky: 0, pinky: 4, inky: 10, clyde: 18 }[name];
      this.spawn = { c, r };
    }
    setState(s) {
      if (this.state === 'eaten' && s !== 'eaten') return; // keep eaten until home
      this.state = s;
      if (s !== 'eaten') this.dir = opposite(this.dir);
    }
    target(game) {
      const pac = game.pacman;
      const pt = pac.tile;
      if (this.state === 'eaten') return { c: 13, r: 14 };
      if (this.state === 'frightened') {
        return { c: rand(COLS), r: rand(ROWS) };
      }
      if (this.state === 'scatter') return this.scatterTarget;

      // Chase
      switch (this.name) {
        case 'blinky': return pt;
        case 'pinky': {
          return { c: pt.c + 4 * pac.dir.x, r: pt.r + 4 * pac.dir.y };
        }
        case 'inky': {
          const ahead = { c: pt.c + 2 * pac.dir.x, r: pt.r + 2 * pac.dir.y };
          const b = game.ghosts[0].tile;
          return { c: 2 * ahead.c - b.c, r: 2 * ahead.r - b.r };
        }
        case 'clyde': {
          const d = manhattan(this.tile, pt);
          return d > 8 ? pt : this.scatterTarget;
        }
      }
      return pt;
    }
    pickDirectionAt(tile, game) {
      const maze = game.maze;
      // No per-call arrays or closures — inline the filter + argmin loop.
      const curOppX = -this.dir.x, curOppY = -this.dir.y;
      const canReenterHouse = (this.state === 'eaten' || this.inHouse);
      const tgt = this.target(game);
      let best = null;
      let bestD = Infinity;
      // DIR_LIST must iterate UP, LEFT, DOWN, RIGHT (same as before).
      for (let i = 0; i < DIR_LIST.length; i++) {
        const d = DIR_LIST[i];
        // Skip reverse (same axis, opposite sign)
        if (d.x === curOppX && d.y === curOppY) continue;
        if (!canMove(maze, tile.c, tile.r, d, false)) continue;
        const nc = tile.c + d.x, nr = tile.r + d.y;
        if (!canReenterHouse) {
          if (nr >= 0 && nr < ROWS && nc >= 0 && nc < COLS) {
            const t = maze.grid[nr][nc];
            if (t === T.GHOST_DOOR || t === T.GHOST_HOUSE) continue;
          }
        }
        const dx = nc - tgt.c, dy = nr - tgt.r;
        const dist = dx * dx + dy * dy;
        if (dist < bestD) { bestD = dist; best = d; }
      }
      if (!best) {
        // No forward option — reverse
        this.dir = { x: curOppX, y: curOppY };
        return;
      }
      this.dir = { x: best.x, y: best.y };
    }

    update(dt, game) {
      if (this.frozen) return;   // Freeze power-up halts ghosts
      if (game.cheats && game.cheats.ghostPause) return; // Cheat: ghosts paused
      // Release from house
      if (this.inHouse) {
        this.releaseDelay -= dt;
        if (this.releaseDelay <= 0) {
          this.inHouse = false;
          this.c = 13; this.r = game.maze.ghostHouse.r0 - 1;
          this.dir = { ...DIR.LEFT };
          this.fadeIn = 0.6;  // short opacity fade-in
        } else {
          // Gentle bob while waiting to leave the house
          this.r = this.spawn.r + Math.sin(performance.now() / 400 + (this.spawn.c * 0.7)) * 0.08;
          return;
        }
      }
      if (this.fadeIn > 0) this.fadeIn -= dt;

      // Speed modifiers
      let s = this.speed;
      if (this.state === 'frightened') s *= 0.55;
      if (this.state === 'eaten') s *= 1.8;
      // "Cruise elroy"-style ramp: accelerate as pellets deplete.
      // Softened (×1.0 → ×1.10) so late-game doesn't feel relentless.
      let pelletFrac = game.initialPellets
        ? (game.initialPellets - game.pelletCount) / game.initialPellets : 0;
      if (!isFinite(pelletFrac)) pelletFrac = 0;
      if (this.state !== 'frightened' && this.state !== 'eaten') {
        s *= 1 + 0.10 * Math.max(0, Math.min(1, pelletFrac));
      }
      const maze = game.maze;

      // Sub-stepped tile-center movement (same principle as Pac-Man, but picks
      // a new direction at every tile center based on targeting). The "eaten
      // arrives home" transition is done inside the loop so a high-speed
      // eaten ghost can't blow past the home tile in a single frame.
      let remaining = s * dt;
      let guard = 6;
      while (remaining > 1e-7 && guard-- > 0) {
        const tc = Math.round(this.c);
        const tr = Math.round(this.r);
        const atCenter =
          Math.abs(this.c - tc) < 1e-4 && Math.abs(this.r - tr) < 1e-4;

        if (atCenter) {
          this.c = tc; this.r = tr;

          // Eaten ghost has reached its home tile — park it, start release timer
          if (this.state === 'eaten' && tc === 13 && tr === 14) {
            this.state = 'scatter';
            this.inHouse = true;
            this.releaseDelay = 1.2;
            this.dir = { ...DIR.NONE };
            break;
          }

          this.pickDirectionAt({ c: tc, r: tr }, game);
        }

        if (sameDir(this.dir, DIR.NONE)) break;

        let dist;
        if (this.dir.x > 0)      dist = (Math.floor(this.c) + 1) - this.c;
        else if (this.dir.x < 0) dist = this.c - (Math.ceil(this.c) - 1);
        else if (this.dir.y > 0) dist = (Math.floor(this.r) + 1) - this.r;
        else                     dist = this.r - (Math.ceil(this.r) - 1);

        const move = Math.min(dist, remaining);
        this.c += this.dir.x * move;
        this.r += this.dir.y * move;
        remaining -= move;

        const nc = Math.round(this.c), nr = Math.round(this.r);
        if (Math.abs(this.c - nc) < 1e-4) this.c = nc;
        if (Math.abs(this.r - nr) < 1e-4) this.r = nr;

        if (Math.round(this.r) === maze.tunnelRow) {
          if (this.c < -0.5) this.c = COLS - 0.5;
          else if (this.c > COLS - 0.5) this.c = -0.5;
        }
      }
    }
  }

  function sameDir(a, b) { return a.x === b.x && a.y === b.y; }

  function canMove(maze, c, r, dir, forPac) {
    const nc = c + dir.x, nr = r + dir.y;
    if (nr < 0 || nr >= ROWS) return false;
    // tunnel row horizontal wrap is always walkable via overflow
    if (nc < 0 || nc >= COLS) return nr === maze.tunnelRow;
    const t = maze.grid[nr][nc];
    if (t === T.WALL) return false;
    if (t === T.GHOST_HOUSE) return !forPac;
    if (t === T.GHOST_DOOR) return !forPac;
    return true;
  }

  // =========================================================
  //  GAME
  // =========================================================
  class Game {
    constructor(canvas) {
      this.canvas = canvas;
      // All game code draws in LOGICAL pixels (COLS*TILE × ROWS*TILE). The
      // backing store is scaled for DPR, and CSS size is computed from the
      // available stage area each resize.
      this.logicalW = COLS * TILE;
      this.logicalH = ROWS * TILE;
      this.ctx = canvas.getContext('2d');
      this.dpr = 1;
      this.resize();
      window.addEventListener('resize', () => this.resize());
      this.audio = new AudioFX();
      this.particles = (window.PacColParticles && new window.PacColParticles.Particles()) || null;
      this.achievements = (window.PacColAchievements && new window.PacColAchievements.Achievements()) || null;
      this.deathsThisLevel = 0;
      this.shake = { t: 0, mag: 0 };
      // CRT / bloom post-processing
      this.crtEnabled = JSON.parse(localStorage.getItem('paccol_crt') || 'true');
      if (this.crtEnabled) document.body.classList.add('crt');
      this.musicEnabled = JSON.parse(localStorage.getItem('paccol_music') || 'true');
      this.bloomCanvas = document.createElement('canvas');
      this.bloomCanvas.width  = this.logicalW;
      this.bloomCanvas.height = this.logicalH;
      this.bloomCtx = this.bloomCanvas.getContext('2d');
      this.theme = (window.PacColThemes && window.PacColThemes.byIndex(0)) || null;
      this.themeOrder = this.buildThemeOrder();
      this.level = 1;
      this.score = 0;
      this.high = parseInt(localStorage.getItem('paccol_high') || '0', 10);
      // Local cached top score — the *real* leaderboard lives on the server.
      this.sessionStats = this.loadSessionStats();
      this.dailyMode = false;       // true during a daily challenge run
      this._origRandom = Math.random;
      // Secret cheat state. Toggled via the in-game cheat menu (type "cheat"
      // anywhere to open). Achievements are intentionally NOT awarded while
      // any cheat is active.
      this.cheats = {
        speed2x: false,
        speed3x: false,
        ghostPause: false,
        invulnerable: false,
      };
      this._kbuf = '';   // keypress buffer for the cheat-menu trigger
      this.lives = 5;
      this.paused = false;
      this.running = false;
      this.state = 'title';     // title | ready | playing | death | levelclear | gameover
      this.stateTime = 0;
      this.frightTime = 0;
      this.frightChain = 0;
      this.modeTimer = 0;
      this.modePhase = 0;       // cycles scatter/chase
      // Cache the bound tick reference so requestAnimationFrame reuses the
      // same function each frame (avoids 60 allocations/sec from .bind()).
      this._tickBound = (now) => this.tick(now);
      this.startMaze();
      this.bindInput();
      this.renderHUD();
      this.refreshSessionStatsPanel();
      // Initial leaderboard fetch on the title screen
      this.refreshTitleLeaderboard();
    }

    // Adjust the canvas backing store for current viewport + DPR, and scale
    // the CSS size to fit the stage while preserving the 672:744 aspect.
    resize() {
      const dpr = Math.max(1, Math.min(3, window.devicePixelRatio || 1));
      const aspect = this.logicalW / this.logicalH;
      const stage = document.getElementById('stage');
      const rect = stage
        ? { w: stage.clientWidth, h: stage.clientHeight }
        : { w: window.innerWidth, h: window.innerHeight };
      // Leave a small breathing margin
      const availW = Math.max(280, rect.w - 10);
      const availH = Math.max(280, rect.h - 10);
      let cssW = availW;
      let cssH = cssW / aspect;
      if (cssH > availH) {
        cssH = availH;
        cssW = cssH * aspect;
      }

      this.canvas.style.width  = `${Math.round(cssW)}px`;
      this.canvas.style.height = `${Math.round(cssH)}px`;

      const bsW = Math.round(this.logicalW * dpr);
      const bsH = Math.round(this.logicalH * dpr);
      if (this.canvas.width !== bsW || this.canvas.height !== bsH) {
        this.canvas.width  = bsW;
        this.canvas.height = bsH;
      }
      this.dpr = dpr;
      // Reset transform then apply DPR scale once — render() draws in logical px
      const ctx = this.ctx;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.scale(dpr, dpr);
    }

    renderAchievementPanel() {
      if (!this.achievements) return '';
      const cat = this.achievements.catalogue;
      const unlocked = this.achievements.unlocked;
      const rows = cat.map((a) => {
        const isUnlocked = unlocked.has(a.id);
        return `<div class="ach-row ${isUnlocked ? 'unlocked' : 'locked'}">
          <span class="ach-icon">${isUnlocked ? a.icon : '🔒'}</span>
          <div>
            <div class="ach-name">${a.title}</div>
            <div class="ach-sub">${a.sub}</div>
          </div>
          <span class="ach-status">${isUnlocked ? 'OK' : ''}</span>
        </div>`;
      }).join('');
      return `<div class="ach-summary">${unlocked.size} / ${cat.length} UNLOCKED</div>${rows}`;
    }

    // Auto-save just enough state to resume a run after a reload.
    saveRunState() {
      if (this.dailyMode) return; // don't overwrite a regular saved run
      try {
        const state = {
          level: this.level,
          score: this.score,
          lives: this.lives,
          themeOrder: (this.themeOrder || []).map((t) => t.id),
          stats: this.stats,
        };
        localStorage.setItem('paccol_run', JSON.stringify(state));
      } catch (_) {}
    }
    clearRunState() { try { localStorage.removeItem('paccol_run'); } catch (_) {} }
    loadRunState() {
      try {
        const raw = JSON.parse(localStorage.getItem('paccol_run') || 'null');
        if (!raw) return null;
        return raw;
      } catch (_) { return null; }
    }
    // ============================================================
    // Cheat menu (secret — type "cheat" anywhere to open)
    // ============================================================
    toggleCheatMenu(force) {
      const menu = document.getElementById('cheat-menu');
      if (!menu) return;
      const open = (typeof force === 'boolean') ? force : menu.hidden;
      menu.hidden = !open;
      if (open) this._refreshCheatUI();
    }

    toggleCheat(name) {
      if (!this.cheats || !(name in this.cheats)) return;
      this.cheats[name] = !this.cheats[name];
      // 2× / 3× speed are mutually exclusive
      if (name === 'speed2x' && this.cheats.speed2x) this.cheats.speed3x = false;
      if (name === 'speed3x' && this.cheats.speed3x) this.cheats.speed2x = false;
      this._applyCheats();
      this._refreshCheatUI();
    }

    cheatInstantWin() {
      if (this.state !== 'playing' && this.state !== 'ready') return;
      // Wipe pellets, drop pellet count to zero, force the level-clear path
      const g = this.maze.grid;
      for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
          if (g[r][c] === T.PELLET || g[r][c] === T.POWER) g[r][c] = T.EMPTY;
        }
      }
      this.pelletCount = 0;
      this.state = 'levelclear';
      this.stateTime = 1.0;
      this._levelBonusAwarded = false;
      this.audio.stopWaka();
      this.audio.stopFright();
      this.audio.muteSiren(true);
      this.audio.levelClear();
      this.toggleCheatMenu(false);
    }

    cheatInstantDie() {
      if (this.state !== 'playing') return;
      // Force the death sequence even if invulnerable is on
      this.deathsThisLevel = (this.deathsThisLevel || 0) + 1;
      if (this.stats) this.stats.deaths++;
      this.pacman.alive = false;
      this.state = 'death';
      this.stateTime = 1.8;
      this.audio.death();
      this.audio.muteSiren(true);
      this.audio.stopFright();
      this.shake.t = 0.25; this.shake.mag = 5;
      if (this.particles) {
        const { x, y } = this.pacman.pos;
        this.particles.implode(x, y, {
          count: 28, color: this.theme.palette.pac, radius: 42, life: 0.9, size: 3,
        });
      }
      this.toggleCheatMenu(false);
    }

    /**
     * Apply cheat side effects to live game state. Called on every toggle.
     * - Speed multiplier reapplied via recomputePacmanSpeed()
     * - Achievement unlocks suppressed via achievements.cheatsActive flag
     * - The ghost-pause + invulnerable cheats are read each frame (no apply step).
     */
    _applyCheats() {
      this.recomputePacmanSpeed();
      const anyOn = !!(this.cheats.speed2x || this.cheats.speed3x ||
                       this.cheats.ghostPause || this.cheats.invulnerable);
      if (this.achievements) this.achievements.cheatsActive = anyOn;
      const banner = document.getElementById('cheat-banner');
      if (banner) banner.hidden = !anyOn;
    }

    _refreshCheatUI() {
      document.querySelectorAll('.cheat-toggle').forEach((btn) => {
        const k = btn.getAttribute('data-cheat');
        btn.classList.toggle('on', !!this.cheats[k]);
      });
    }

    // mulberry32 — a small, fast, deterministic PRNG
    makeSeededRandom(seed) {
      let s = seed | 0;
      return function () {
        s = (s + 0x6D2B79F5) | 0;
        let t = s;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
    }

    startDaily(seed) {
      // Swap Math.random for a seeded PRNG so every player sees the same
      // sequence of mazes and themes for today's date.
      Math.random = this.makeSeededRandom(seed);
      this.dailyMode = true;
      this.clearRunState();  // don't overwrite a real saved run
      this.start();
    }

    // Restore the real Math.random when a daily run ends
    endDaily() {
      if (!this.dailyMode) return;
      Math.random = this._origRandom;
      this.dailyMode = false;
    }

    continueSavedRun() {
      const saved = this.loadRunState();
      if (!saved) return false;
      // Rebuild theme order from saved IDs
      const allThemes = (window.PacColThemes && window.PacColThemes.all) || [];
      const orderFromIds = saved.themeOrder
        .map((id) => allThemes.find((t) => t.id === id))
        .filter(Boolean);
      if (orderFromIds.length === allThemes.length) this.themeOrder = orderFromIds;
      document.getElementById('overlay').classList.remove('visible');
      const tip = document.getElementById('tutorial-tip'); if (tip) tip.hidden = true;
      const achPanel = document.getElementById('ach-panel');
      const achBtn = document.getElementById('ach-btn');
      if (achPanel) achPanel.hidden = true;
      if (achBtn) achBtn.textContent = 'ACHIEVEMENTS';

      this.audio.init().then(() => {
        this.audio.resume();
        this.audio.setMusicEnabled(this.musicEnabled);
      });
      this.level = saved.level;
      this.score = saved.score;
      this.lives = saved.lives;
      this.stats = Object.assign(
        { pelletsEaten: 0, powerPelletsEaten: 0, ghostsEaten: 0,
          fruitsEaten: 0, powerupsPicked: 0, bestCombo: 0, deaths: 0 },
        saved.stats || {}
      );
      this.startMaze();
      this.state = 'ready';
      this.stateTime = 2.0;
      this.running = true;
      this.lastT = performance.now();
      requestAnimationFrame(this._tickBound);
      return true;
    }

    loadSessionStats() {
      try {
        const raw = JSON.parse(localStorage.getItem('paccol_session') || '{}');
        return { runs: raw.runs || 0, totalScore: raw.totalScore || 0,
                 totalPellets: raw.totalPellets || 0, totalGhosts: raw.totalGhosts || 0,
                 bestLevel: raw.bestLevel || 0 };
      } catch (_) {
        return { runs: 0, totalScore: 0, totalPellets: 0, totalGhosts: 0, bestLevel: 0 };
      }
    }
    saveSessionStats() {
      try { localStorage.setItem('paccol_session', JSON.stringify(this.sessionStats)); }
      catch (_) {}
    }
    commitRunToSession() {
      if (!this.sessionStats || !this.stats) return;
      this.sessionStats.runs++;
      this.sessionStats.totalScore    += this.score;
      this.sessionStats.totalPellets  += this.stats.pelletsEaten + this.stats.powerPelletsEaten;
      this.sessionStats.totalGhosts   += this.stats.ghostsEaten;
      if (this.level > (this.sessionStats.bestLevel || 0)) {
        this.sessionStats.bestLevel = this.level;
      }
      this.saveSessionStats();
    }

    // ---- Global leaderboard (centralised, shared between all players) ----
    async fetchLeaderboard(limit = 10) {
      try {
        const res = await fetch(`/api/scores?limit=${limit}`, { cache: 'no-store' });
        if (!res.ok) throw new Error(res.statusText);
        const data = await res.json();
        return data.scores || [];
      } catch (e) {
        console.warn('[leaderboard] fetch failed', e);
        return null; // null signals "unavailable"
      }
    }

    async submitLeaderboard(initials, score, level) {
      try {
        const res = await fetch('/api/scores', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ initials, score, level }),
        });
        if (!res.ok) throw new Error(res.statusText);
        return await res.json();   // { ok, rank, total, entry }
      } catch (e) {
        console.warn('[leaderboard] submit failed', e);
        return null;
      }
    }

    /** Build an HTML chunk for the leaderboard, with optional rank highlight. */
    renderLeaderboardHTML(scores, opts = {}) {
      if (!scores)        return `<div class="lb-empty">Leaderboard unavailable.</div>`;
      if (!scores.length) return `<div class="lb-empty">No scores yet — be the first!</div>`;
      const { highlightRank } = opts;
      const rows = scores.map((s, i) => {
        const rank = i + 1;
        const cls  = (highlightRank && rank === highlightRank) ? 'hs-row hs-highlight' : 'hs-row';
        return `<div class="${cls}"><span>${rank}.</span><span>${s.initials}</span><span>${(s.score|0).toLocaleString()}</span><span>L${s.level}</span></div>`;
      }).join('');
      return `<div class="hs-list">${rows}</div>`;
    }

    async refreshTitleLeaderboard() {
      const el = document.getElementById('lb-title');
      if (!el) return;
      el.innerHTML = `<div class="lb-empty">Loading leaderboard…</div>`;
      const scores = await this.fetchLeaderboard(10);
      el.innerHTML = `<div class="lb-title-head">LEADERBOARD</div>` + this.renderLeaderboardHTML(scores);
    }
    renderRunStats() {
      if (!this.stats) return '';
      const s = this.stats;
      const row = (label, val) =>
        `<div class="stat"><span class="stat-label">${label}</span><span class="stat-value">${val}</span></div>`;
      return `<div class="run-stats">
        ${row('Pellets',     s.pelletsEaten)}
        ${row('Power ×',     s.powerPelletsEaten)}
        ${row('Ghosts',      s.ghostsEaten)}
        ${row('Fruits',      s.fruitsEaten)}
        ${row('Power-ups',   s.powerupsPicked)}
        ${row('Best combo',  s.bestCombo)}
        ${row('Deaths',      s.deaths)}
      </div>`;
    }

    renderHighScoreList() {
      if (!this.scoresTable || !this.scoresTable.length) return '';
      const rows = this.scoresTable
        .map((s, i) => `<div class="hs-row"><span>${i + 1}.</span><span>${s.initials}</span><span>${s.score}</span><span>L${s.level}</span></div>`)
        .join('');
      return `<div class="hs-list">${rows}</div>`;
    }

    modeSchedule() {
      // Classic-ish schedule. Tuned forgiving: scatter phases are longer
      // (ghosts retreat to their corners, giving breathing room) and chase
      // phases are shorter so pressure is intermittent.
      const L = this.level;
      const scatter = Math.max(5, 10 - L * 0.1);     // 10s early → floor 5s
      const chase   = Math.min(18, 12 + L * 0.2);    // 12s early → up to 18s
      const base = [
        { mode: 'scatter', t: scatter },
        { mode: 'chase',   t: chase   },
        { mode: 'scatter', t: scatter },
        { mode: 'chase',   t: chase   },
        { mode: 'scatter', t: 7       },
        { mode: 'chase',   t: chase   },
        { mode: 'scatter', t: 7       },
        { mode: 'chase',   t: Infinity },
      ];
      return base;
    }

    // Build a per-run theme sequence: Level 1 always "Neon Tokyo", then the
    // remaining themes shuffled. After the first cycle it reshuffles (minus
    // the last theme we just used) so the player doesn't see the same theme
    // twice back-to-back.
    buildThemeOrder() {
      const all = (window.PacColThemes && window.PacColThemes.all) || [];
      if (!all.length) return [];
      const home = all.find((t) => t.id === 'neon-tokyo') || all[0];
      const rest = all.filter((t) => t !== home);
      for (let i = rest.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [rest[i], rest[j]] = [rest[j], rest[i]];
      }
      return [home, ...rest];
    }

    themeForLevel(levelNum) {
      const order = this.themeOrder;
      if (!order || !order.length) return this.theme;
      const idx = (levelNum - 1) % order.length;
      // Reshuffle at each cycle boundary so subsequent loops aren't identical
      if (levelNum > 1 && idx === 0) {
        const last = order[order.length - 1];
        const rest = order.filter((t) => t !== last);
        for (let i = rest.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [rest[i], rest[j]] = [rest[j], rest[i]];
        }
        this.themeOrder = [...rest, last];
      }
      return this.themeOrder[idx];
    }

    applyThemeCSS() {
      const p = this.theme && this.theme.palette;
      if (!p) return;
      const root = document.documentElement.style;
      root.setProperty('--theme-bg0',    p.bg0);
      root.setProperty('--theme-bg1',    p.bg1);
      root.setProperty('--theme-accent', p.accent);
      root.setProperty('--theme-wall',   p.wall);
      root.setProperty('--theme-text',   p.text);
      const scene = this.theme.scene ? `url('${this.theme.scene}')` : 'none';
      root.setProperty('--theme-scene', scene);
    }

    // Trigger the "Level N — Theme Name" title card. Duration 1.8s, with
    // fade-in/out. Cleared by `render()` when `revealTime` elapses.
    // A burst of confetti-style particles raining down the canvas,
    // used for milestone levels (every 10th).
    confettiBurst() {
      if (!this.particles) return;
      const colors = ['#ff3b6b', '#ff9ad1', '#5ee7ff', '#ffb24a', '#fff04d', '#80ffdf'];
      for (let i = 0; i < 60; i++) {
        const x = Math.random() * this.logicalW;
        this.particles.burst(x, -10, {
          count: 1,
          color: colors[Math.floor(Math.random() * colors.length)],
          speed: 80 + Math.random() * 80,
          life: 3.5,
          size: 3 + Math.random() * 2,
          spread: 0.3,
          angle: Math.PI / 2 + (Math.random() - 0.5) * 0.4,
          gravity: 260,
          drag: 0.995,
        });
      }
    }

    triggerLevelReveal() {
      const mod = this.pickLevelModifier(this.level);
      let tag = '';
      if (mod) {
        tag = {
          boss: 'BOSS LEVEL',
          blackout: 'BLACKOUT',
          fruitrush: 'FRUIT RUSH',
          ghostrush: 'GHOST RUSH',
          glitch: 'SYSTEM GLITCH',
        }[mod.type] || '';
      }
      this.reveal = {
        t: 0,
        duration: tag ? 2.4 : 1.8,
        levelNum: this.level,
        themeName: (this.theme && this.theme.name) || '',
        tag,
      };
    }

    // Pick a special-level modifier for a given level number. Returns null for
    // a regular level. Every 5th level gets a special; 256 gets the glitch.
    pickLevelModifier(levelNum) {
      if (levelNum === 256) return { type: 'glitch' };
      if (levelNum < 3 || levelNum % 5 !== 0) return null;
      // Every 10th level gets a boss-variant in addition to a regular rotation
      if (levelNum % 10 === 0) return { type: 'boss' };
      // Rotate through the 4 specials (glitch reserved for level 256)
      const list = ['blackout', 'fruitrush', 'ghostrush'];
      const pick = list[Math.floor(levelNum / 5) % list.length];
      return { type: pick };
    }

    startMaze() {
      this.theme = this.themeForLevel(this.level);
      this.applyThemeCSS();
      if (this.particles) this.particles.clear();
      this.wallPulses = [];
      // Clear transient visual FX so they don't carry between levels
      this.laserFx = null;
      this.bombFx = null;
      this.comboFlash = null;
      this.shake.t = 0;
      // Auto-save whenever the maze (level) changes
      this.saveRunState();
      this.maze = generateMaze(this.level);
      this.prerenderMaze();
      // Milestone confetti on every 10th level. Capture the level at schedule
      // time so a rapid level transition doesn't spill confetti into the next
      // level.
      if (this.level > 1 && this.level % 10 === 0) {
        const lvl = this.level;
        setTimeout(() => { if (this.level === lvl) this.confettiBurst(); }, 600);
        setTimeout(() => { if (this.level === lvl) this.confettiBurst(); }, 1100);
      }
      this.modifier = this.pickLevelModifier(this.level);
      this.fruitRushT = 0;
      this.triggerLevelReveal();
      // Crossfade theme music. Capture the theme so rapid level transitions
      // don't start an out-of-date track.
      if (this.theme && this.theme.music && this.audio) {
        this.audio.stopMusic();
        const thm = this.theme;
        setTimeout(() => {
          if (this.theme === thm) this.audio.startMusic(thm.music);
        }, 500);
      }
      this.pacman = new Pacman(this.maze.pacSpawn.c, this.maze.pacSpawn.r);
      // Tuned for Colette: gentle default speeds + gentle per-level ramp.
      // Pac-Man always a little faster than ghosts so running away works.
      const baseSpeed  = 5.3 + Math.min(this.level * 0.10, 1.8);   // ghost  5.3 → 7.1
      this.pacman.speed = 6.0 + Math.min(this.level * 0.08, 1.5);   // pacman 6.0 → 7.5
      this.pacmanBaseSpeed = this.pacman.speed;
      // Reapply cheat-driven speed multiplier (resets on every new pacman)
      this.recomputePacmanSpeed();

      const hh = this.maze.ghostHouse;
      const scatterTargets = [
        { c: COLS - 2, r: 0 },    // Blinky top-right
        { c: 1, r: 0 },           // Pinky top-left
        { c: COLS - 1, r: ROWS },// Inky bottom-right
        { c: 0, r: ROWS },       // Clyde bottom-left
      ];
      const colors = this.theme.palette.ghosts;
      const names  = ['blinky', 'pinky',   'inky',    'clyde'];
      this.ghosts = this.maze.ghostSpawns.map((s, i) => {
        const g = new Ghost(s.c, s.r, colors[i], names[i], scatterTargets[i]);
        g.speed = baseSpeed;
        return g;
      });

      this.pelletCount = this.countPellets();
      this.initialPellets = this.pelletCount;
      this.bonus = null;             // current active fruit
      this.bonusSpawnedPhase = 0;    // 0 = none yet, 1 = first appearance done, 2 = second done
      this.combo = { chain: 0, timer: 0, mult: 1 };

      // Apply the special-level modifier
      const mod = this.pickLevelModifier(this.level);
      if (mod) {
        if (mod.type === 'ghostrush') {
          // Softened from 1.5× → 1.25× so it's a challenge, not a death sentence
          this.ghosts.forEach((g) => { g.speed *= 1.25; });
        } else if (mod.type === 'boss') {
          // Spawn a 5th "Phantom" ghost — pale, direct-target, only marginally
          // faster than the others (was 1.15× → 1.05×).
          const spawn = this.maze.ghostSpawns[1];    // Pinky slot
          const phantom = new Ghost(spawn.c, spawn.r, '#e8e0ff', 'phantom',
                                    { c: Math.floor(COLS / 2), r: Math.floor(ROWS / 2) });
          phantom.speed = baseSpeed * 1.05;
          phantom.releaseDelay = 6;
          this.ghosts.push(phantom);
        } else if (mod.type === 'fruitrush') {
          // Remove all ghosts (park them in the house) and clear pellets
          this.ghosts.forEach((g) => { g.inHouse = true; g.releaseDelay = Infinity; g.frozen = true; });
          const grid = this.maze.grid;
          for (let r = 0; r < ROWS; r++) {
            for (let c = 0; c < COLS; c++) {
              if (grid[r][c] === T.PELLET || grid[r][c] === T.POWER) {
                grid[r][c] = T.EMPTY;
              }
            }
          }
          this.pelletCount = Infinity;   // prevent level-clear by pellet count
          this.initialPellets = 1;
          this.fruitRushT = 30;          // 30-second timer
          // Spawn the first fruit immediately
          this.spawnBonus();
        }
      }
      this.powerup = null;            // active on-ground powerup
      this.powerupSpawnT = 8 + Math.random() * 12;  // seconds until first roll
      this.activePowerup = null;      // currently active effect { type, t }
      this.state = 'ready';
      this.stateTime = 2.0;
      this.modeTimer = 0;
      this.modePhase = 0;
      this.frightTime = 0;
      this.frightChain = 0;
      this.renderHUD();
    }

    // Static registry of power-up definitions. `duration` is how long the
    // effect lasts; instant-use effects have duration 0.
    static POWERUPS = [
      { type: 'laser',     symbol: '🔫', color: '#ff3b6b', duration: 0,   weight: 3 },
      { type: 'freeze',    symbol: '❄️',  color: '#aef0ff', duration: 4,   weight: 3 },
      { type: 'speed',     symbol: '⚡', color: '#f0ff4d', duration: 6,   weight: 4 },
      { type: 'giant',     symbol: '💪', color: '#ff8f3a', duration: 5,   weight: 2 },
      { type: 'magnet',    symbol: '🧲', color: '#7affe5', duration: 6,   weight: 3 },
      { type: 'bomb',      symbol: '💣', color: '#ff6633', duration: 0,   weight: 3 },
      { type: 'extralife', symbol: '❤️',  color: '#ff7abc', duration: 0,   weight: 1 },
    ];

    randomPowerup() {
      const list = Game.POWERUPS;
      const total = list.reduce((a, p) => a + p.weight, 0);
      let r = Math.random() * total;
      for (const p of list) { r -= p.weight; if (r <= 0) return p; }
      return list[0];
    }

    spawnPowerup() {
      if (this.powerup) return;
      const walkable = (t) => t === T.PELLET || t === T.EMPTY || t === T.POWER;
      // Random point in the maze, biased away from ghost house
      for (let attempts = 0; attempts < 20; attempts++) {
        const r = 2 + Math.floor(Math.random() * (ROWS - 4));
        const c = 1 + Math.floor(Math.random() * (COLS - 2));
        if (r >= 12 && r <= 16) continue;   // skip ghost house row
        const tile = findNearestTile(this.maze.grid, r, c, walkable);
        if (!tile) continue;
        const def = this.randomPowerup();
        this.powerup = {
          c: tile.c,
          r: tile.r,
          ttl: 12,                  // seconds visible before despawn
          def,
        };
        // Pop to telegraph the spawn
        if (this.particles) {
          const px = tile.c * TILE + TILE / 2;
          const py = tile.r * TILE + TILE / 2;
          this.particles.burst(px, py, {
            count: 18, color: def.color, speed: 180, life: 0.55, size: 3.2, drag: 0.9,
          });
        }
        return;
      }
    }

    updatePowerupSpawner(dt) {
      // Count down the spawn timer when there's no pickup on the ground
      if (!this.powerup) {
        this.powerupSpawnT -= dt;
        if (this.powerupSpawnT <= 0) {
          this.spawnPowerup();
          this.powerupSpawnT = 18 + Math.random() * 20;  // re-roll after each
        }
      }
      // Expiry for the pickup on ground
      if (this.powerup) {
        this.powerup.ttl -= dt;
        if (this.powerup.ttl <= 0) this.powerup = null;
      }
      // Collision with Pac-Man
      if (this.powerup && this.pacman.alive) {
        const pt = this.pacman.tile;
        if (pt.c === this.powerup.c && pt.r === this.powerup.r) {
          this.activatePowerup(this.powerup.def);
          this.powerup = null;
        }
      }
      // Active-effect countdown
      if (this.activePowerup) {
        this.activePowerup.t -= dt;
        if (this.activePowerup.t <= 0) this.deactivatePowerup();
      }
    }

    activatePowerup(def) {
      if (this.stats) this.stats.powerupsPicked++;
      if (this.achievements) this.achievements.unlock('powerup_first');
      const { x, y } = this.pacman.pos;
      const pal = this.theme.palette;
      if (this.particles) {
        this.particles.burst(x, y, {
          count: 24, color: def.color, speed: 220, life: 0.7, size: 4, drag: 0.9,
        });
        this.particles.text(x, y - 16, `${def.symbol}`, {
          color: def.color, life: 1.0, rise: 30, size: 16,
        });
      }
      switch (def.type) {
        case 'laser':     this.applyLaser(); break;
        case 'freeze':    this.applyFreeze(def.duration); break;
        case 'speed':     this.applySpeed(def.duration); break;
        case 'giant':     this.applyGiant(def.duration); break;
        case 'magnet':    this.applyMagnet(def.duration); break;
        case 'bomb':      this.applyBomb(); break;
        case 'extralife': this.applyExtraLife(); break;
      }
      if (def.duration > 0) this.activePowerup = { def, t: def.duration };
      this.renderHUD();
    }

    // 3.2 — Laser: fires a beam along Pac-Man's current axis from both sides,
    // any ghost on that row/col (not eaten, not in house) is sent home.
    applyLaser() {
      this.audio.laserShoot();
      const pt = this.pacman.tile;
      const dir = this.pacman.dir;
      const axis = (dir.x !== 0 || dir.y === 0) ? 'h' : 'v'; // default horizontal if stopped
      this.laserFx = { axis, tile: pt, t: 0.35 };
      let hits = 0;
      this.ghosts.forEach((g) => {
        if (g.inHouse || g.state === 'eaten') return;
        const gt = g.tile;
        if ((axis === 'h' && gt.r === pt.r) || (axis === 'v' && gt.c === pt.c)) {
          g.state = 'eaten';
          hits++;
          this.score += 200;
          if (this.particles) {
            this.particles.burst(g.pos.x, g.pos.y, {
              count: 16, color: g.color, speed: 260, life: 0.6, size: 3.5, drag: 0.9,
            });
          }
        }
      });
      if (hits >= 4 && this.achievements) this.achievements.unlock('laser_cleared');
      this.renderHUD();
    }

    // 3.3 — Freeze
    applyFreeze(dur) {
      this.audio.freeze();
      this.ghosts.forEach((g) => { g.frozen = true; });
    }

    // 3.4 — Speed boost
    applySpeed(dur) {
      this.audio.magnet();   // celebratory upward sweep sample
      this.recomputePacmanSpeed();
    }

    // Single source of truth for Pac-Man's effective speed. Combines:
    //  - level-scaled base speed
    //  - active Speed power-up (×1.5)
    //  - cheat menu speed multipliers (×2 or ×3, mutually exclusive)
    recomputePacmanSpeed() {
      if (!this.pacman) return;
      let s = this.pacmanBaseSpeed;
      if (this.activePowerup && this.activePowerup.def.type === 'speed') s *= 1.5;
      if (this.cheats.speed3x)      s *= 3;
      else if (this.cheats.speed2x) s *= 2;
      this.pacman.speed = s;
    }

    // 3.5 — Giant
    applyGiant(dur) {
      this.audio.bombBlast();
      this.pacman.giant = true;
    }

    // 3.6 — Magnet
    applyMagnet(dur) {
      this.audio.magnet();
      this.pacman.magnet = true;
    }

    // Bomb: AoE blast centred on Pac-Man. Any ghost within `radius` tiles is
    // sent home. Leaves a quickly-expanding shockwave + big burst.
    applyBomb() {
      this.audio.bombBlast();
      const radius = 4.2;
      const pt = this.pacman.tile;
      const { x, y } = this.pacman.pos;
      const pal = this.theme.palette;
      let hits = 0;
      this.ghosts.forEach((g) => {
        if (g.inHouse || g.state === 'eaten') return;
        const d2 = (g.tile.c - pt.c) ** 2 + (g.tile.r - pt.r) ** 2;
        if (d2 <= radius * radius) {
          g.state = 'eaten';
          hits++;
          this.score += 200;
          if (this.particles) {
            this.particles.burst(g.pos.x, g.pos.y, {
              count: 14, color: g.color, speed: 280, life: 0.6, size: 3.5, drag: 0.9,
            });
          }
        }
      });
      // Shockwave visual
      this.bombFx = { x, y, t: 0.55, radius: radius * TILE };
      this.shake.t = 0.2; this.shake.mag = 4;
      if (this.particles) {
        this.particles.burst(x, y, {
          count: 40, color: '#ff8833', speed: 420, life: 0.55, size: 4, drag: 0.92,
        });
        this.particles.burst(x, y, {
          count: 18, color: '#ffe4a0', speed: 220, life: 0.8, size: 3, drag: 0.95,
        });
        this.particles.text(x, y - 16, `BOOM! +${hits * 200}`, {
          color: '#ffb47a', life: 1.1, rise: 32, size: 14,
        });
      }
      if (hits >= 4 && this.achievements) this.achievements.unlock('bomb_squad');
      this.renderHUD();
    }

    // 3.7 — Extra life
    applyExtraLife() {
      this.audio.extraLife();
      this.lives = Math.min(9, this.lives + 1);
      this.renderHUD();
    }

    // Magnet: pull nearby pellets into Pac-Man automatically
    updateFruitRush(dt) {
      if (!this.modifier || this.modifier.type !== 'fruitrush') return;
      this.fruitRushT -= dt;
      // Keep spawning fruit while timer runs
      if (!this.bonus && this.fruitRushT > 0) {
        this.spawnBonus();
      }
      if (this.fruitRushT <= 0) {
        this.state = 'levelclear';
        this.stateTime = 1.6;
        this.pelletCount = 0;
        this.audio.stopWaka();
        this.audio.stopFright();
        this.audio.muteSiren(true);
        this.audio.levelClear();
      }
    }

    // Spawn a trailing particle behind Pac-Man when Speed power-up is active
    updatePacmanTrail(dt) {
      if (!this.activePowerup || this.activePowerup.def.type !== 'speed') return;
      if (!this.pacman || !this.pacman.alive) return;
      this._trailT = (this._trailT || 0) - dt;
      if (this._trailT > 0) return;
      this._trailT = 0.03;
      const pal = this.theme.palette;
      const { x, y } = this.pacman.pos;
      if (this.particles) {
        this.particles.burst(x, y, {
          count: 2, color: pal.pac, speed: 10, life: 0.45, size: 4, drag: 0.85,
          spread: 0.6, angle: Math.atan2(-this.pacman.dir.y, -this.pacman.dir.x),
        });
      }
    }

    updateMagnet(dt) {
      if (!this.pacman || !this.pacman.magnet) return;
      const radius = 3.5; // tiles
      const pt = this.pacman.tile;
      const g = this.maze.grid;
      for (let r = Math.max(0, pt.r - 4); r <= Math.min(ROWS - 1, pt.r + 4); r++) {
        for (let c = Math.max(0, pt.c - 4); c <= Math.min(COLS - 1, pt.c + 4); c++) {
          const d2 = (c - pt.c) ** 2 + (r - pt.r) ** 2;
          if (d2 > radius * radius) continue;
          const t = g[r][c];
          if (t === T.PELLET) {
            g[r][c] = T.EMPTY;
            this.onPelletEaten(false);
          } else if (t === T.POWER) {
            g[r][c] = T.EMPTY;
            this.onPelletEaten(true);
          }
        }
      }
    }

    deactivatePowerup() {
      if (!this.activePowerup) return;
      const def = this.activePowerup.def;
      this.activePowerup = null;
      switch (def.type) {
        case 'freeze': this.ghosts.forEach((g) => { g.frozen = false; }); break;
        case 'speed':  this.recomputePacmanSpeed(); break;
        case 'giant':  this.pacman.giant = false; break;
        case 'magnet': this.pacman.magnet = false; break;
      }
      this.renderHUD();
    }

    bonusValueForLevel() {
      // Classic escalation, loops at level 8+
      const table = [100, 300, 500, 700, 1000, 2000, 3000, 5000];
      return table[Math.min(this.level - 1, table.length - 1)];
    }

    maybeSpawnBonus() {
      if (this.bonus) return;
      const eaten = this.initialPellets - this.pelletCount;
      const firstAt  = Math.floor(this.initialPellets * 0.3);  // ~70/244 ≈ 28%
      const secondAt = Math.floor(this.initialPellets * 0.65); // ~170/244 ≈ 70%
      if (this.bonusSpawnedPhase === 0 && eaten >= firstAt) {
        this.spawnBonus();
        this.bonusSpawnedPhase = 1;
      } else if (this.bonusSpawnedPhase === 1 && eaten >= secondAt) {
        this.spawnBonus();
        this.bonusSpawnedPhase = 2;
      }
    }

    spawnBonus() {
      // Place on a walkable tile near the classic centre (row 17, col 13–14)
      const walkable = (t) => t === T.PELLET || t === T.EMPTY || t === T.POWER;
      const anchors = [
        { r: 17, c: 13 }, { r: 17, c: 14 }, { r: 18, c: 13 }, { r: 18, c: 14 },
        { r: 16, c: 13 }, { r: 16, c: 14 },
      ];
      let tile = null;
      for (const a of anchors) {
        const t = findNearestTile(this.maze.grid, a.r, a.c, walkable);
        if (t) { tile = t; break; }
      }
      if (!tile) return;
      this.bonus = {
        c: tile.c,
        r: tile.r,
        ttl: 10,                    // seconds before it vanishes
        value: this.bonusValueForLevel(),
        symbol: (this.theme && this.theme.bonusSymbol) || '🍒',
      };
      // "Pop" to telegraph the spawn
      if (this.particles) {
        const px = tile.c * TILE + TILE / 2;
        const py = tile.r * TILE + TILE / 2;
        const pal = this.theme.palette;
        this.particles.burst(px, py, {
          count: 16, color: pal.accent || '#fff', speed: 160, life: 0.55, size: 3, drag: 0.9,
        });
      }
    }

    updateBonus(dt) {
      if (!this.bonus) return;
      this.bonus.ttl -= dt;
      if (this.bonus.ttl <= 0) {
        this.bonus = null;
        return;
      }
      // Collision with Pac-Man
      const pt = this.pacman.tile;
      if (pt.c === this.bonus.c && pt.r === this.bonus.r) {
        const val = this.bonus.value;
        const sym = this.bonus.symbol;
        this.score += val;
        const { x, y } = this.pacman.pos;
        const pal = this.theme.palette;
        if (this.particles) {
          this.particles.burst(x, y, {
            count: 24, color: pal.accent || '#fff', speed: 220, life: 0.7, size: 3.5, drag: 0.9,
          });
          this.particles.text(x, y - 14, `${sym} +${val}`, {
            color: pal.accent || '#fff', life: 1.2, rise: 36, size: 14,
          });
        }
        this.audio.fruit();
        this.bonus = null;
        if (this.stats) this.stats.fruitsEaten++;
        if (this.achievements) this.achievements.unlock('first_fruit');
        this.renderHUD();
      }
    }

    countPellets() {
      let n = 0;
      const g = this.maze.grid;
      for (let r = 0; r < ROWS; r++)
        for (let c = 0; c < COLS; c++)
          if (g[r][c] === T.PELLET || g[r][c] === T.POWER) n++;
      return n;
    }

    bindInput() {
      const dirKeys = new Set([
        'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown',
        'a', 'A', 'd', 'D', 'w', 'W', 's', 'S',
      ]);
      document.addEventListener('keydown', (e) => {
        // Secret cheat-menu trigger: backtick (`)
        if (e.key === '`') { this.toggleCheatMenu(); return; }
        if (dirKeys.has(e.key)) e.preventDefault();
        switch (e.key) {
          case 'ArrowLeft':
          case 'a': case 'A':
            this.pacman && (this.pacman.nextDir = { ...DIR.LEFT }); break;
          case 'ArrowRight':
          case 'd': case 'D':
            this.pacman && (this.pacman.nextDir = { ...DIR.RIGHT }); break;
          case 'ArrowUp':
          case 'w': case 'W':
            if (this.paused && this._pauseBtns && this._pauseBtns.length) {
              const n = this._pauseBtns.length;
              this._pauseMenuIdx = ((this._pauseMenuIdx || 0) - 1 + n) % n;
              this.audio._blip(880, 0.04, 'square', 0.15);
              e.preventDefault();
            } else {
              this.pacman && (this.pacman.nextDir = { ...DIR.UP });
            }
            break;
          case 'ArrowDown':
          case 's': case 'S':
            if (this.paused && this._pauseBtns && this._pauseBtns.length) {
              const n = this._pauseBtns.length;
              this._pauseMenuIdx = ((this._pauseMenuIdx || 0) + 1) % n;
              this.audio._blip(660, 0.04, 'square', 0.15);
              e.preventDefault();
            } else {
              this.pacman && (this.pacman.nextDir = { ...DIR.DOWN });
            }
            break;
          case 'p': case 'P':
            if (this.state === 'playing') {
              this.paused = !this.paused;
              this._pauseMenuIdx = 0;
            }
            break;
          case 'Enter':
            if (this.paused && this._pauseBtns && this._pauseBtns.length) {
              const btn = this._pauseBtns[this._pauseMenuIdx || 0];
              if (btn) this.invokePauseAction(btn.key);
              e.preventDefault();
            } else if (this.state === 'title' || this.state === 'gameover') {
              this.start();
            }
            break;
          case 'm': case 'M':
            this.audio.toggle();
            break;
          case 'c': case 'C':
            this.crtEnabled = !this.crtEnabled;
            this._bloomWarm = false;   // force a fresh bloom buffer on next render
            document.body.classList.toggle('crt', this.crtEnabled);
            localStorage.setItem('paccol_crt', JSON.stringify(this.crtEnabled));
            break;
          case '~':
            this.debug = !this.debug;
            break;
          case 'r': case 'R':
            if (this.state !== 'title') {
              // Confirm-ish: only restart via `R` from the pause menu or from gameover
              if (this.paused || this.state === 'gameover') this.start();
            }
            break;
          case 'Escape':
            {
              const cheatMenu = document.getElementById('cheat-menu');
              const achPanel = document.getElementById('ach-panel');
              const achBtn = document.getElementById('ach-btn');
              if (cheatMenu && !cheatMenu.hidden) {
                this.toggleCheatMenu(false);
              } else if (achPanel && !achPanel.hidden) {
                achPanel.hidden = true;
                if (achBtn) achBtn.textContent = 'ACHIEVEMENTS';
              } else if (this.state === 'playing') {
                this.paused = !this.paused;
                this._pauseMenuIdx = 0;
              }
            }
            break;
          case 'b': case 'B':
            this.musicEnabled = !this.musicEnabled;
            localStorage.setItem('paccol_music', JSON.stringify(this.musicEnabled));
            this.audio.setMusicEnabled(this.musicEnabled);
            if (this.musicEnabled && this.theme && this.theme.music) {
              this.audio.startMusic(this.theme.music);
            }
            break;
        }
      }, { passive: false });
      const btn = document.getElementById('start-btn');
      btn.addEventListener('click', () => this.start());

      // ---- Cheat menu wiring (DOM elements live in index.html) ----
      const cheatMenu = document.getElementById('cheat-menu');
      const cheatClose = document.getElementById('cheat-close');
      const cheatToggles = document.querySelectorAll('.cheat-toggle');
      const cheatWinBtn = document.getElementById('cheat-win');
      const cheatDieBtn = document.getElementById('cheat-die');

      if (cheatClose) cheatClose.addEventListener('click', () => this.toggleCheatMenu(false));
      if (cheatMenu) cheatMenu.addEventListener('click', (ev) => {
        // Click on the dim backdrop closes; clicks on the card itself don't
        if (ev.target === cheatMenu) this.toggleCheatMenu(false);
      });
      cheatToggles.forEach((btn) => {
        btn.addEventListener('click', () => this.toggleCheat(btn.getAttribute('data-cheat')));
      });
      if (cheatWinBtn) cheatWinBtn.addEventListener('click', () => this.cheatInstantWin());
      if (cheatDieBtn) cheatDieBtn.addEventListener('click', () => this.cheatInstantDie());

      // Daily challenge button — seeds Math.random from today's date
      const dailyBtn = document.getElementById('daily-btn');
      if (dailyBtn) {
        const d = new Date();
        const seed = d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
        dailyBtn.title = `Daily seed: ${seed}`;
        dailyBtn.addEventListener('click', () => this.startDaily(seed));
      }

      // Continue button — shown only if a saved run exists
      const contBtn = document.getElementById('continue-btn');
      if (contBtn) {
        const saved = this.loadRunState();
        if (saved && saved.level && saved.level > 1) {
          contBtn.hidden = false;
          contBtn.textContent = `CONTINUE L${saved.level}`;
          contBtn.addEventListener('click', () => {
            if (!this.continueSavedRun()) this.start();
          });
        }
      }

      // First-run tutorial tip
      const tip = document.getElementById('tutorial-tip');
      const tipBtn = document.getElementById('tip-dismiss');
      if (tip && !localStorage.getItem('paccol_tip_seen')) {
        tip.hidden = false;
      }
      if (tipBtn) {
        tipBtn.addEventListener('click', () => {
          if (tip) tip.hidden = true;
          localStorage.setItem('paccol_tip_seen', '1');
        });
      }

      // Achievements toggle panel on the title overlay
      const achBtn = document.getElementById('ach-btn');
      const achPanel = document.getElementById('ach-panel');
      if (achBtn && achPanel) {
        achBtn.addEventListener('click', () => {
          if (!this.achievements) return;
          if (achPanel.hidden) {
            achPanel.innerHTML = this.renderAchievementPanel();
            achPanel.hidden = false;
            achBtn.textContent = 'HIDE ACHIEVEMENTS';
          } else {
            achPanel.hidden = true;
            achBtn.textContent = 'ACHIEVEMENTS';
          }
        });
      }

      // Fullscreen hotkey
      document.addEventListener('keydown', (e) => {
        if (e.key === 'f' || e.key === 'F') this.toggleFullscreen();
      });

      // Mouse click on canvas → handle pause-menu clicks
      this.canvas.addEventListener('click', (e) => {
        if (this.paused) this.handlePauseClick(e.clientX, e.clientY);
      });

      // ---- Touch / swipe controls ----
      let tStart = null;
      const SWIPE_THRESHOLD = 20;
      this.canvas.addEventListener('touchstart', (e) => {
        if (e.touches.length !== 1) return;
        const t = e.touches[0];
        tStart = { x: t.clientX, y: t.clientY, at: performance.now() };
        // A paused game treats tap as a click on the menu
        if (this.paused) this.handlePauseClick(t.clientX, t.clientY);
      }, { passive: true });
      this.canvas.addEventListener('touchmove', (e) => {
        if (!tStart || e.touches.length !== 1) return;
        const t = e.touches[0];
        const dx = t.clientX - tStart.x;
        const dy = t.clientY - tStart.y;
        const adx = Math.abs(dx), ady = Math.abs(dy);
        if (adx < SWIPE_THRESHOLD && ady < SWIPE_THRESHOLD) return;
        if (adx > ady) {
          this.pacman && (this.pacman.nextDir = dx > 0 ? { ...DIR.RIGHT } : { ...DIR.LEFT });
        } else {
          this.pacman && (this.pacman.nextDir = dy > 0 ? { ...DIR.DOWN  } : { ...DIR.UP   });
        }
        // Reset start for repeated swipes while the finger stays down
        tStart = { x: t.clientX, y: t.clientY, at: performance.now() };
        e.preventDefault();
      }, { passive: false });
      this.canvas.addEventListener('touchend', () => { tStart = null; }, { passive: true });

      // Visibility handling: when the tab is hidden, silence audio entirely
      // and mark the scheduler so it doesn't dump a backlog of notes on refocus.
      document.addEventListener('visibilitychange', () => {
        if (!this.audio || !this.audio.ctx) return;
        if (document.hidden) {
          this.audio.muteSiren(true);
          this.audio.stopFright();
          this.audio.stopWaka();
          // Ramp master to silence — oscillators keep running but are inaudible.
          if (this.audio.master) {
            this._preHideVol = this.audio.master.gain.value;
            this.audio.master.gain.cancelScheduledValues(this.audio.ctx.currentTime);
            this.audio.master.gain.setTargetAtTime(0.0001, this.audio.ctx.currentTime, 0.05);
          }
          if (this.audio.music) this.audio.music.paused = true;
        } else {
          // Tab back in foreground. Restore volume and skip past missed beats.
          if (this.audio.master && this._preHideVol !== undefined) {
            const t = this.audio.ctx.currentTime;
            this.audio.master.gain.cancelScheduledValues(t);
            this.audio.master.gain.setTargetAtTime(this._preHideVol, t, 0.05);
          }
          if (this.audio.music) {
            const spb = 60 / this.audio.music.spec.bpm / 2;
            this.audio.music.nextBeatTime = this.audio.ctx.currentTime + spb;
            this.audio.music.paused = false;
          }
        }
      });

      // On-screen pause + fullscreen buttons (for touch devices without a keyboard)
      document.querySelectorAll('.touch-btn').forEach((el) => {
        el.addEventListener('click', () => {
          const action = el.getAttribute('data-action');
          if (action === 'pause' && this.state === 'playing') {
            this.paused = !this.paused;
          } else if (action === 'fullscreen') {
            this.toggleFullscreen();
          }
        });
      });
    }

    start() {
      document.getElementById('overlay').classList.remove('visible');
      // Collapse the achievements panel (if open) and reset its label
      const achPanel = document.getElementById('ach-panel');
      const achBtn = document.getElementById('ach-btn');
      if (achPanel) achPanel.hidden = true;
      if (achBtn) achBtn.textContent = 'ACHIEVEMENTS';
      // Hide the first-run tutorial tip permanently once the user starts
      const tip = document.getElementById('tutorial-tip');
      if (tip) tip.hidden = true;
      localStorage.setItem('paccol_tip_seen', '1');
      // Kick off audio (user gesture required by browsers)
      this.audio.init().then(() => {
        this.audio.resume();
        this.audio.setMusicEnabled(this.musicEnabled);
        this.audio.gameStart();
      });
      this.level = 1;
      this.score = 0;
      this.lives = 5;
      this.themeOrder = this.buildThemeOrder();
      this.stats = { pelletsEaten: 0, powerPelletsEaten: 0, ghostsEaten: 0,
                     fruitsEaten: 0, powerupsPicked: 0, bestCombo: 0, deaths: 0 };
      this.startMaze();
      this.state = 'ready';
      this.stateTime = 2.0;
      this.running = true;
      this.lastT = performance.now();
      requestAnimationFrame(this._tickBound);
    }

    showOverlay(titleText, subtitleHtml) {
      const overlay = document.getElementById('overlay');
      overlay.classList.add('visible');
      overlay.querySelector('.title').innerHTML = titleText;
      // Allow HTML in the subtitle for structured content (e.g. score list)
      overlay.querySelector('.subtitle').innerHTML = subtitleHtml;
      this.refreshSessionStatsPanel();
    }

    refreshSessionStatsPanel() {
      const el = document.getElementById('session-stats');
      if (!el || !this.sessionStats) return;
      const s = this.sessionStats;
      if (!s.runs) { el.hidden = true; return; }
      el.hidden = false;
      el.innerHTML = `
        <span><b>RUNS</b> ${s.runs}</span>
        <span><b>TOTAL SCORE</b> ${s.totalScore.toLocaleString()}</span>
        <span><b>PELLETS</b> ${s.totalPellets.toLocaleString()}</span>
        <span><b>GHOSTS</b> ${s.totalGhosts.toLocaleString()}</span>
        <span><b>HIGH</b> ${this.high.toLocaleString()}</span>
        <span><b>BEST LEVEL</b> ${s.bestLevel || '—'}</span>
      `;
    }

    onPelletEaten(power) {
      // Pac-Man glow pulse — small impact feedback; decays in draw
      this._pacGlowBoost = power ? 1.0 : 0.5;
      // Wall pulse: ripple outward from pellet position for a brief moment
      const pt = this.pacman.tile;
      this.wallPulses = this.wallPulses || [];
      if (this.wallPulses.length < 12) {
        this.wallPulses.push({
          x: pt.c * TILE + TILE / 2,
          y: pt.r * TILE + TILE / 2,
          t: power ? 1.2 : 0.55,
          life: power ? 1.2 : 0.55,
          power,
        });
      }
      // Combo: increment and refresh window; compute multiplier
      const COMBO_WINDOW = 1.3;
      this.combo.chain += 1;
      this.combo.timer = COMBO_WINDOW;
      const c = this.combo.chain;
      const mult = c >= 31 ? 3 : c >= 16 ? 2 : c >= 6 ? 1.5 : 1;
      this.combo.mult = mult;

      const base = power ? 50 : 10;
      const pts = Math.round(base * mult);
      this.score += pts;
      this.pelletCount--;

      if (this.stats) {
        if (power) this.stats.powerPelletsEaten++;
        else this.stats.pelletsEaten++;
        if (c > this.stats.bestCombo) this.stats.bestCombo = c;
      }

      // Combo milestone chime (plays once when crossing 6, 16, 31)
      if (c === 6 || c === 16 || c === 31) {
        this.audio.coin();
        const pal = this.theme.palette;
        const flashColor = c >= 31 ? pal.accent : c >= 16 ? pal.power : pal.pac;
        this.comboFlash = { t: 0.45, color: flashColor };
        if (this.particles) {
          const { x, y } = this.pacman.pos;
          this.particles.text(x, y - 22, `${mult}× COMBO`, {
            color: flashColor || '#fff', life: 1.2, rise: 34, size: 12,
          });
        }
      }
      const pal = this.theme.palette;
      const { x, y } = this.pacman.pos;
      if (power) {
        // Longer frightened window — more time to actually chain ghosts.
        this.frightTime = Math.max(5, 12 - this.level * 0.25);
        this.frightChain = 0;
        this.ghosts.forEach((g) => { if (g.state !== 'eaten') g.setState('frightened'); });
        this.audio.powerPellet();
        if (this.particles) {
          this.particles.burst(x, y, {
            count: 28, color: pal.power, speed: 200, life: 0.8, size: 4, drag: 0.92,
          });
          this.particles.burst(x, y, {
            count: 12, color: pal.accent || pal.power, speed: 100, life: 1.1, size: 3, drag: 0.9,
          });
        }
      } else if (this.particles) {
        // Small pellet sparkle — cheap and pleasing
        this.particles.burst(x, y, {
          count: 6, color: pal.pellet, speed: 80, life: 0.35, size: 2.2, drag: 0.9,
        });
      }
      // Regular pellet sound is handled by the waka loop driven by movement.
      this.maybeSpawnBonus();
      if (this.achievements) {
        this.achievements.unlock('first_pellet');
        if (c >= 10) this.achievements.unlock('combo_10');
        if (c >= 30) this.achievements.unlock('combo_30');
        if (c >= 50) this.achievements.unlock('combo_50');
        this.achievements.evaluate(this);
      }
      if (this.pelletCount <= 0) {
        this.state = 'levelclear';
        this.stateTime = 1.6;
        this.audio.stopWaka();
        this.audio.stopFright();
        this.audio.muteSiren(true);
        this.audio.levelClear();
      }
      this.renderHUD();
    }

    renderHUD() {
      document.getElementById('hud-level').textContent =
        (this.dailyMode ? '⚡ ' : '') + this.level;
      document.getElementById('hud-score').textContent = this.score;
      document.getElementById('hud-high').textContent = Math.max(this.high, this.score);
      document.getElementById('hud-lives').textContent = '❤'.repeat(Math.max(0, this.lives));
    }

    updateMode(dt) {
      if (this.frightTime > 0) {
        this.frightTime -= dt;
        if (this.frightTime <= 0) {
          this.ghosts.forEach((g) => { if (g.state === 'frightened') g.setState(this.currentMode()); });
        }
      } else {
        this.modeTimer += dt;
        const sched = this.modeSchedule();
        const cur = sched[Math.min(this.modePhase, sched.length - 1)];
        if (this.modeTimer >= cur.t) {
          this.modeTimer = 0;
          this.modePhase++;
          const next = sched[Math.min(this.modePhase, sched.length - 1)];
          this.ghosts.forEach((g) => { if (g.state !== 'eaten') g.setState(next.mode); });
        }
      }
    }

    currentMode() {
      const sched = this.modeSchedule();
      return sched[Math.min(this.modePhase, sched.length - 1)].mode;
    }

    handleCollisions() {
      // Short-circuit once Pac-Man dies so multiple ghosts on the same tile
      // can't double-trigger the death handler.
      if (!this.pacman.alive) return;
      const pt = this.pacman.tile;
      const pal = this.theme.palette;
      for (let gi = 0, gn = this.ghosts.length; gi < gn; gi++) {
        if (!this.pacman.alive) break; // Pac-Man died earlier in this loop
        const g = this.ghosts[gi];
        const gt = g.tile;
        if (gt.c === pt.c && gt.r === pt.r) {
          if (g.state === 'frightened') {
            this.frightChain++;
            const pts = 200 * (2 ** (this.frightChain - 1));
            this.score += pts;
            g.state = 'eaten';
            if (this.stats) this.stats.ghostsEaten++;
            this.audio.ghostEaten();
            if (this.particles) {
              const { x, y } = g.pos;
              this.particles.burst(x, y, {
                count: 24, color: g.color, speed: 240, life: 0.7, size: 4, drag: 0.9,
              });
              this.particles.burst(x, y, {
                count: 12, color: '#ffffff', speed: 140, life: 0.55, size: 2.5, drag: 0.9,
              });
              this.particles.text(x, y - 14, `+${pts}`, {
                color: pal.accent || '#fff', life: 1.0, rise: 32, size: 14,
              });
            }
            if (this.achievements) {
              this.achievements.unlock('first_ghost');
              if (this.frightChain >= 4) this.achievements.unlock('four_ghosts');
              this.achievements.evaluate(this);
            }
          } else if (g.state !== 'eaten') {
            // Giant mode: Pac-Man squashes the ghost instead of dying.
            // Continue iteration so multiple ghosts on the same tile all get
            // eaten, and the HUD gets its final update below.
            if (this.pacman.giant) {
              g.state = 'eaten';
              this.score += 400;
              if (this.stats) this.stats.ghostsEaten++;
              this.audio.ghostEaten();
              if (this.particles) {
                this.particles.burst(g.pos.x, g.pos.y, {
                  count: 22, color: g.color, speed: 260, life: 0.65, size: 4, drag: 0.9,
                });
                this.particles.text(g.pos.x, g.pos.y - 14, `+400`, {
                  color: pal.accent || '#fff', life: 1.0, rise: 30, size: 14,
                });
              }
              continue;
            }
            // Cheat: invulnerable — ghost glances off Pac-Man harmlessly
            if (this.cheats && this.cheats.invulnerable) continue;
            // Pac dies
            this.deathsThisLevel = (this.deathsThisLevel || 0) + 1;
            if (this.stats) this.stats.deaths++;
            this.pacman.alive = false;
            this.state = 'death';
            this.stateTime = 1.8;
            this.audio.death();
            this.audio.muteSiren(true);
            this.audio.stopFright();
            // Subtle screen shake + big implosion (gated off during gameover state)
            this.shake.t = 0.25;
            this.shake.mag = 5;
            if (this.particles) {
              const { x, y } = this.pacman.pos;
              this.particles.implode(x, y, {
                count: 28, color: pal.pac, radius: 42, life: 0.9, size: 3,
              });
              this.particles.burst(x, y, {
                count: 18, color: pal.accent || '#ffffff', speed: 180, life: 0.9, size: 3.2, drag: 0.94,
              });
            }
          }
        }
      }
      this.renderHUD();
    }

    tick(now) {
      if (!this.running) return;
      const dt = Math.min(0.033, (now - this.lastT) / 1000);
      this.lastT = now;
      this._lastDt = dt;
      // Cache a single time snapshot for the whole frame so render functions
      // don't each call `performance.now()` independently. They may be called
      // during render(), so we set it here.
      this._frameTSec = now / 1000;

      if (!this.paused) this.update(dt);
      this.render();

      // Drive the looping waka based on whether Pac-Man is actually moving.
      const eating =
        !this.paused &&
        this.state === 'playing' &&
        this.pacman && this.pacman.alive &&
        !sameDir(this.pacman.dir, DIR.NONE);
      if (eating) this.audio.startWaka();
      else        this.audio.stopWaka();

      // Drive ghost siren / fright pad
      const playing = this.state === 'playing' && !this.paused;
      if (playing) {
        if (this.frightTime > 0) {
          this.audio.muteSiren(true);
          this.audio.ensureFright();
        } else {
          this.audio.stopFright();
          this.audio.ensureSiren();
          this.audio.muteSiren(false);
          // Intensity scales with pellets eaten (clamped to [0,1] to survive
          // weird modifier states like fruit-rush where pelletCount is Infinity)
          const eaten = (this.initialPellets || 1) - (this.pelletCount || 0);
          const rawX = eaten / Math.max(1, this.initialPellets);
          const x = Math.max(0, Math.min(1, isFinite(rawX) ? rawX : 0));
          this.audio.setSirenIntensity(x);
        }
      } else {
        this.audio.muteSiren(true);
        this.audio.stopFright();
      }

      requestAnimationFrame(this._tickBound);
    }

    update(dt) {
      if (this.state === 'ready') {
        this.stateTime -= dt;
        if (this.stateTime <= 0) this.state = 'playing';
        return;
      }
      if (this.state === 'death') {
        this.pacman.update(dt, this);
        if (this.particles) this.particles.update(dt);
        this.stateTime -= dt;
        if (this.stateTime <= 0) {
          this.lives--;
          if (this.lives < 0) {
            this.state = 'gameover';
            this.high = Math.max(this.high, this.score);
            localStorage.setItem('paccol_high', String(this.high));
            this.audio.stopMusic();
            this.audio.muteSiren(true);
            this.audio.stopFright();
            this.audio.gameOver();
            this.commitRunToSession();
            // Brief red flash to punctuate the loss
            this.comboFlash = { t: 0.9, color: '#ff3b6b' };
            this.clearRunState();
            this.endDaily();

            // Prompt for initials (always, with last-used pre-filled). If
            // they cancel, we use the previous value or "COL".
            const lastInit = localStorage.getItem('paccol_last_initials') || 'COL';
            let initials = lastInit;
            if (this.score > 0) {
              const raw = prompt('Enter your initials (3 letters):', lastInit);
              if (raw !== null) initials = raw;
            }
            initials = (initials || '???').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 3).padEnd(3, '_');
            localStorage.setItem('paccol_last_initials', initials);

            let dailyHtml = '';
            if (this.dailyMode) {
              const d = new Date();
              const seed = d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
              const shareText =
                `PacCol Daily ${d.toISOString().slice(0, 10)}\n` +
                `Score ${this.score} · Level ${this.level}\n` +
                `Pellets ${(this.stats?.pelletsEaten||0)} · Ghosts ${(this.stats?.ghostsEaten||0)} · Combo ${(this.stats?.bestCombo||0)}`;
              dailyHtml = `<div class="daily-finish">DAILY CHALLENGE #${seed}</div>
                           <button id="copy-daily-btn" class="neon-btn small" data-copy="${encodeURIComponent(shareText)}">COPY RESULT</button>`;
            }

            // Show overlay immediately with a placeholder while we hit the API
            const placeholder = `
              ${dailyHtml}
              <div class="hs-final">Final score ${this.score.toLocaleString()} · Level ${this.level}</div>
              ${this.renderRunStats()}
              <div id="lb-overlay" class="hs-list-wrap">
                <div class="lb-empty">Submitting score…</div>
              </div>
              <div class="hs-prompt">Press Enter to restart</div>
            `;
            this.showOverlay('GAME <span class="accent">OVER</span>', placeholder);

            // Submit + refresh leaderboard async; update the placeholder
            (async () => {
              const submitRes = (this.score > 0 && !this.dailyMode)
                ? await this.submitLeaderboard(initials, this.score, this.level)
                : null;
              const scores = await this.fetchLeaderboard(10);
              const lbEl = document.getElementById('lb-overlay');
              if (!lbEl) return;
              const rank = submitRes ? submitRes.rank : null;
              let head = `<div class="hs-title">LEADERBOARD</div>`;
              if (rank === 1)            head = `<div class="hs-title">🏆 #1 — NEW HIGH SCORE!</div>`;
              else if (rank && rank <= 10) head = `<div class="hs-title">🎉 RANK #${rank} ON THE LEADERBOARD</div>`;
              else if (rank)              head = `<div class="hs-title">RANK #${rank}</div>`;
              else if (this.dailyMode)    head = `<div class="hs-title">LEADERBOARD (daily runs not submitted)</div>`;
              lbEl.innerHTML = head + this.renderLeaderboardHTML(scores, { highlightRank: rank });
            })();
            // Wire the copy button after injection
            setTimeout(() => {
              const btn = document.getElementById('copy-daily-btn');
              if (btn) {
                btn.addEventListener('click', async () => {
                  const text = decodeURIComponent(btn.dataset.copy);
                  try { await navigator.clipboard.writeText(text); btn.textContent = 'COPIED!'; }
                  catch (_) { btn.textContent = 'FAILED'; }
                });
              }
            }, 0);
          } else {
            this.respawn();
          }
        }
        return;
      }
      if (this.state === 'levelclear') {
        // Level-clear bonus: rewards perfect runs
        if (!this._levelBonusAwarded) {
          this._levelBonusAwarded = true;
          const flawless = this.deathsThisLevel === 0;
          const bonus = (flawless ? 500 : 100) + this.lives * 250 + this.level * 50;
          this.score += bonus;
          this.renderHUD();
          if (this.particles) {
            const pal = this.theme.palette;
            const cx = this.logicalW / 2, cy = this.logicalH / 2 - 40;
            this.particles.text(cx, cy, `+${bonus} ${flawless ? 'FLAWLESS' : 'BONUS'}`, {
              color: pal.accent || '#fff', life: 1.6, rise: 30, size: 14,
            });
          }
        }
        this.stateTime -= dt;
        if (this.stateTime <= 0) {
          if (this.achievements) {
            if (this.deathsThisLevel === 0) this.achievements.unlock('no_death_level');
            if (this.modifier && this.modifier.type === 'fruitrush') {
              this.achievements.unlock('fruit_rush');
            }
            if (this.modifier && this.modifier.type === 'boss') {
              this.achievements.unlock('boss_survived');
            }
            this.achievements.evaluate(this);
          }
          this.level++;
          this.deathsThisLevel = 0;
          this._levelBonusAwarded = false;
          this.startMaze();
        }
        return;
      }
      if (this.state !== 'playing') return;

      this.updateMode(dt);
      this.pacman.update(dt, this);
      this.ghosts.forEach((g) => g.update(dt, this));
      this.handleCollisions();
      this.updateBonus(dt);
      this.updatePowerupSpawner(dt);
      this.updateMagnet(dt);
      this.updatePacmanTrail(dt);
      this.updateFruitRush(dt);
      // Combo decay
      if (this.combo.timer > 0) {
        this.combo.timer -= dt;
        if (this.combo.timer <= 0) {
          this.combo.chain = 0;
          this.combo.mult = 1;
        }
      }
      if (this.particles) this.particles.update(dt);
      if (this.wallPulses) {
        for (let i = this.wallPulses.length - 1; i >= 0; i--) {
          this.wallPulses[i].t -= dt;
          if (this.wallPulses[i].t <= 0) this.wallPulses.splice(i, 1);
        }
      }
      if (this.achievements) {
        // Drain queued canvas toasts and re-render them as DOM elements in
        // the side panel; chime once per new unlock batch.
        const unlockedCount = this.achievements.unlocked.size;
        if (this._lastUnlockedCount !== undefined && unlockedCount > this._lastUnlockedCount) {
          this.audio.achievement();
        }
        this._lastUnlockedCount = unlockedCount;
        // Pull any toasts queued during this frame into the DOM stack
        if (this.achievements.toasts.length) {
          for (let i = 0; i < this.achievements.toasts.length; i++) {
            this.appendAchToast(this.achievements.toasts[i].def);
          }
          this.achievements.toasts.length = 0;
        }
      }
      if (this.shake.t > 0) this.shake.t = Math.max(0, this.shake.t - dt);
    }

    respawn() {
      if (this.particles) this.particles.clear();
      this.pacman = new Pacman(this.maze.pacSpawn.c, this.maze.pacSpawn.r);
      this.pacman.speed = 7.5 + Math.min(this.level * 0.2, 4);
      const baseSpeed = 7.0 + Math.min(this.level * 0.25, 5);
      this.ghosts.forEach((g, i) => {
        const s = this.maze.ghostSpawns[i];
        g.c = s.c; g.r = s.r; g.dir = { ...DIR.LEFT };
        g.state = 'scatter';
        g.inHouse = g.name !== 'blinky';
        g.releaseDelay = { blinky: 0, pinky: 4, inky: 10, clyde: 18 }[g.name];
        g.speed = baseSpeed;
      });
      this.state = 'ready';
      this.stateTime = 1.5;
      this.modeTimer = 0;
      this.modePhase = 0;
      this.frightTime = 0;
      this.renderHUD();
    }

    // ---------------- RENDERING ----------------
    // Pre-render walls + ghost door + grid backdrop to an offscreen canvas.
    // Done once per level (doesn't animate), so per-frame cost drops by ~95%.
    prerenderMaze() {
      const w = COLS * TILE, h = ROWS * TILE;
      if (!this.mazeCanvas) {
        this.mazeCanvas = document.createElement('canvas');
        this.mazeCanvas.width = w;
        this.mazeCanvas.height = h;
      }
      const ctx = this.mazeCanvas.getContext('2d');
      ctx.clearRect(0, 0, w, h);

      const p = this.theme.palette;

      // Grid backdrop — subtle tint from wall glow, low alpha
      ctx.strokeStyle = p.wallGlow + '18';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let c = 0; c <= COLS; c++) {
        ctx.moveTo(c * TILE + 0.5, 0);
        ctx.lineTo(c * TILE + 0.5, h);
      }
      for (let r = 0; r <= ROWS; r++) {
        ctx.moveTo(0, r * TILE + 0.5);
        ctx.lineTo(w, r * TILE + 0.5);
      }
      ctx.stroke();

      const g = this.maze.grid;

      // Wall fills
      ctx.save();
      ctx.shadowColor = p.wall;
      ctx.shadowBlur = 14;
      ctx.fillStyle = p.wallFill;
      for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
          if (g[r][c] === T.WALL) {
            ctx.fillRect(c * TILE + 2, r * TILE + 2, TILE - 4, TILE - 4);
          }
        }
      }
      ctx.restore();

      // Wall outlines — one big batched path, shadow applied once
      ctx.save();
      ctx.strokeStyle = p.wall;
      ctx.lineWidth = 2;
      ctx.shadowColor = p.wall;
      ctx.shadowBlur = 10;
      ctx.beginPath();
      for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
          if (g[r][c] !== T.WALL) continue;
          const x = c * TILE, y = r * TILE;
          if (!isWallAt(g, r - 1, c)) { ctx.moveTo(x + 3, y + 3); ctx.lineTo(x + TILE - 3, y + 3); }
          if (!isWallAt(g, r + 1, c)) { ctx.moveTo(x + 3, y + TILE - 3); ctx.lineTo(x + TILE - 3, y + TILE - 3); }
          if (!isWallAt(g, r, c - 1)) { ctx.moveTo(x + 3, y + 3); ctx.lineTo(x + 3, y + TILE - 3); }
          if (!isWallAt(g, r, c + 1)) { ctx.moveTo(x + TILE - 3, y + 3); ctx.lineTo(x + TILE - 3, y + TILE - 3); }
        }
      }
      ctx.stroke();
      ctx.restore();

      // Ghost door
      ctx.save();
      ctx.strokeStyle = p.ghostDoor;
      ctx.shadowColor = p.ghostDoor;
      ctx.shadowBlur = 12;
      ctx.lineWidth = 3;
      ctx.beginPath();
      for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
          if (g[r][c] === T.GHOST_DOOR) {
            const x = c * TILE, y = r * TILE;
            ctx.moveTo(x + 2, y + TILE / 2);
            ctx.lineTo(x + TILE - 2, y + TILE / 2);
          }
        }
      }
      ctx.stroke();
      ctx.restore();
    }

    render() {
      const ctx = this.ctx;
      const p = this.theme.palette;

      // Screen shake — translate the drawing matrix for a few frames.
      // Disabled entirely on game-over so the final overlay isn't jittery.
      let shakeX = 0, shakeY = 0;
      if (this.shake.t > 0 && this.state !== 'gameover') {
        const f = this.shake.t; // seconds remaining
        // Multiplier reduced from 2 → 0.6 so shake is visibly subtler.
        shakeX = (Math.random() - 0.5) * this.shake.mag * f * 0.6;
        shakeY = (Math.random() - 0.5) * this.shake.mag * f * 0.6;
      }
      ctx.save();
      if (shakeX || shakeY) ctx.translate(shakeX, shakeY);

      // Base fill (in case the theme bg leaves gaps)
      ctx.fillStyle = p.bg0;
      ctx.fillRect(-4, -4, this.logicalW + 8, this.logicalH + 8);

      // Animated theme background
      if (this.theme.background) {
        const tSec = performance.now() / 1000;
        this.theme.background(ctx, this.logicalW, this.logicalH, tSec);
      }

      if (this.mazeCanvas) ctx.drawImage(this.mazeCanvas, 0, 0);

      this.drawWallPulses();
      this.drawPellets();
      this.drawBonus();
      this.drawPowerup();
      this.drawLaserFx();
      this.drawBombFx();
      // Particles behind entities so they don't obscure gameplay
      if (this.particles) this.particles.render(ctx);
      this.drawPacman();
      for (let i = 0, n = this.ghosts.length; i < n; i++) this.drawGhost(this.ghosts[i]);
      this.drawModifierFx();
      this.drawComboFlash();
      this.drawCombo();
      this.drawPowerupHUD();
      this.renderMinimapPanel();
      this.drawFruitRushTimer();
      this.drawStateText();
      this.drawPauseMenu();
      this.drawLevelReveal();
      if (this.debug) this.drawDebug();
      // Achievement toasts now live in the right side panel as DOM elements;
      // the legacy in-canvas renderer is no longer called.

      ctx.restore();

      // Bloom: the gaussian-blur filter is the single most expensive per-frame
      // op. Rebuild the blurred frame every other tick (30 Hz) but composite it
      // back EVERY tick — the visual difference is imperceptible because bloom
      // is a low-frequency glow. Roughly halves the bloom cost.
      if (this.crtEnabled) {
        this._bloomFlip = !this._bloomFlip;
        if (this._bloomFlip || !this._bloomWarm) {
          this.refreshBloomBuffer();
          this._bloomWarm = true;
        }
        this.compositeBloom();
      }
    }

    refreshBloomBuffer() {
      const bctx = this.bloomCtx;
      const w = this.logicalW, h = this.logicalH;
      bctx.setTransform(1, 0, 0, 1, 0, 0);
      bctx.clearRect(0, 0, w, h);
      // Tighter bloom — less blur and less brightness boost so highlights
      // don't smear or wash out fine detail.
      bctx.filter = 'blur(4px) brightness(1.12)';
      bctx.drawImage(this.canvas, 0, 0, w, h);
      bctx.filter = 'none';
    }

    compositeBloom() {
      const ctx = this.ctx;
      const w = this.logicalW, h = this.logicalH;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      // Lower alpha — keeps a glow but doesn't amplify everything.
      ctx.globalAlpha = 0.32;
      ctx.drawImage(this.bloomCanvas, 0, 0, w, h);
      ctx.restore();
    }

    drawLevelReveal() {
      if (!this.reveal) return;
      const r = this.reveal;
      // Drive by real-time delta (independent of game-state pauses)
      const now = performance.now() / 1000;
      if (r.last === undefined) r.last = now;
      r.t += Math.min(0.05, now - r.last);
      r.last = now;
      if (r.t >= r.duration) { this.reveal = null; return; }

      // Fade curve: 0..0.25 in, 0.25..0.75 hold, 0.75..1 out
      const f = r.t / r.duration;
      let alpha;
      if (f < 0.25)      alpha = f / 0.25;
      else if (f > 0.75) alpha = (1 - f) / 0.25;
      else               alpha = 1;
      alpha = Math.max(0, Math.min(1, alpha));

      const ctx = this.ctx;
      const w = this.logicalW, h = this.logicalH;
      const pal = this.theme.palette;

      ctx.save();
      ctx.globalAlpha = alpha;

      // Dim backdrop
      ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
      ctx.fillRect(0, 0, w, h);

      // Level number — large
      ctx.font = `bold 34px 'Press Start 2P', monospace`;
      ctx.fillStyle = pal.pac;
      ctx.shadowColor = pal.pac;
      ctx.shadowBlur = 22;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`LEVEL ${r.levelNum}`, w / 2, h / 2 - 30);

      // Theme name — accent
      ctx.font = `bold 22px 'Press Start 2P', monospace`;
      ctx.fillStyle = pal.accent;
      ctx.shadowColor = pal.accent;
      ctx.shadowBlur = 18;
      ctx.fillText(r.themeName.toUpperCase(), w / 2, h / 2 + 18);

      // Modifier tag (boss/blackout/fruitrush/...)
      if (r.tag) {
        ctx.font = `bold 16px 'Press Start 2P', monospace`;
        const tagColor = (r.tag === 'BOSS LEVEL' || r.tag === 'SYSTEM GLITCH') ? pal.power : pal.pac;
        ctx.fillStyle = tagColor;
        ctx.shadowColor = tagColor;
        ctx.shadowBlur = 18;
        ctx.fillText(`» ${r.tag} «`, w / 2, h / 2 + 58);
      }

      ctx.restore();
    }

    drawWallPulses() {
      if (!this.wallPulses || !this.wallPulses.length) return;
      const ctx = this.ctx;
      const pal = this.theme.palette;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const p of this.wallPulses) {
        const frac = p.t / p.life;              // 1 → 0
        const radius = (1 - frac) * (p.power ? 90 : 55);
        const alpha = frac * (p.power ? 0.35 : 0.18);
        ctx.strokeStyle = p.power ? pal.power : pal.wall;
        ctx.lineWidth = p.power ? 2.5 : 1.5;
        ctx.globalAlpha = alpha;
        ctx.beginPath();
        ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }

    drawPellets() {
      const ctx = this.ctx;
      const g = this.maze.grid;
      const p = this.theme.palette;
      const pulse = 0.5 + 0.5 * Math.sin(performance.now() / 250);
      const glyph = this.theme.pelletGlyph; // may be undefined

      // Regular pellets
      ctx.save();
      ctx.fillStyle = p.pellet;
      ctx.strokeStyle = p.pellet;
      if (glyph) {
        // Per-glyph drawing (allows non-circular shapes). A little more
        // expensive than the batched path but still very fast for ~200 tiles.
        for (let r = 0; r < ROWS; r++) {
          for (let c = 0; c < COLS; c++) {
            if (g[r][c] === T.PELLET) {
              const x = c * TILE + TILE / 2;
              const y = r * TILE + TILE / 2;
              glyph(ctx, x, y, 2.2);
            }
          }
        }
      } else {
        ctx.beginPath();
        for (let r = 0; r < ROWS; r++) {
          for (let c = 0; c < COLS; c++) {
            if (g[r][c] === T.PELLET) {
              const x = c * TILE + TILE / 2;
              const y = r * TILE + TILE / 2;
              ctx.moveTo(x + 2.2, y);
              ctx.arc(x, y, 2.2, 0, Math.PI * 2);
            }
          }
        }
        ctx.fill();
      }
      ctx.restore();

      // Power pellets: few in number, keep the glow
      ctx.save();
      ctx.shadowColor = p.power;
      ctx.shadowBlur = 20;
      ctx.fillStyle = p.power;
      for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
          if (g[r][c] === T.POWER) {
            const x = c * TILE + TILE / 2;
            const y = r * TILE + TILE / 2;
            ctx.beginPath();
            ctx.arc(x, y, 6 + pulse * 2, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
      ctx.restore();
    }

    // Minimap renderer that paints into the off-canvas DOM <canvas id="minimap">
    // — keeps the playfield free of HUD overlays in the corners.
    // Render a single achievement-unlock toast into the right side panel and
    // schedule its fade-out + removal. Caps the visible stack so the panel
    // doesn't overflow.
    appendAchToast(def) {
      if (!def) return;
      const stack = document.getElementById('ach-stack');
      if (!stack) return;
      const node = document.createElement('div');
      node.className = 'ach-toast';
      node.innerHTML = `
        <div class="ach-icon-cell">${def.icon}</div>
        <div class="ach-name-cell">${def.title}</div>
        <div class="ach-sub-cell">${def.sub}</div>
      `;
      stack.appendChild(node);
      // Cap stack size — drop the oldest if too many
      while (stack.children.length > 5) stack.removeChild(stack.firstChild);
      // Fade out + remove after 5s
      setTimeout(() => {
        node.classList.add('fade-out');
        setTimeout(() => { if (node.parentNode === stack) stack.removeChild(node); }, 400);
      }, 5000);
    }

    renderMinimapPanel() {
      // Lazy-acquire the panel's canvas reference and its ctx
      if (this._miniCtx === undefined) {
        const el = document.getElementById('minimap');
        this._miniEl = el || null;
        this._miniCtx = el ? el.getContext('2d') : null;
      }
      const mctx = this._miniCtx;
      if (!mctx || !this.mazeCanvas) return;
      // In Blackout / Fruit Rush levels, hide the minimap to preserve the gimmick.
      const hide = this.modifier && (this.modifier.type === 'blackout' || this.modifier.type === 'fruitrush');
      if (hide) {
        if (this._miniEl) this._miniEl.style.visibility = 'hidden';
        return;
      }
      if (this._miniEl) this._miniEl.style.visibility = 'visible';

      const pal = this.theme.palette;
      const W = this._miniEl.width;
      const H = this._miniEl.height;

      mctx.clearRect(0, 0, W, H);
      // Faint panel fill
      mctx.fillStyle = 'rgba(4, 0, 20, 0.4)';
      mctx.fillRect(0, 0, W, H);

      // Maze scaled down
      mctx.drawImage(this.mazeCanvas, 0, 0, W, H);

      const sx = W / this.logicalW;
      const sy = H / this.logicalH;

      // Pac dot
      const px = this.pacman.pos.x * sx;
      const py = this.pacman.pos.y * sy;
      mctx.fillStyle = pal.pac;
      mctx.beginPath(); mctx.arc(px, py, 3, 0, Math.PI * 2); mctx.fill();

      // Ghost dots + direction ticks
      for (let i = 0, n = this.ghosts.length; i < n; i++) {
        const g = this.ghosts[i];
        mctx.fillStyle = g.state === 'eaten' ? '#888' : g.color;
        const gx = g.pos.x * sx;
        const gy = g.pos.y * sy;
        mctx.beginPath(); mctx.arc(gx, gy, 2.5, 0, Math.PI * 2); mctx.fill();
        if (g.state !== 'eaten' && !g.inHouse) {
          mctx.strokeStyle = g.color;
          mctx.lineWidth = 1;
          mctx.beginPath();
          mctx.moveTo(gx, gy);
          mctx.lineTo(gx + g.dir.x * 4, gy + g.dir.y * 4);
          mctx.stroke();
        }
      }

      // Pac-Man direction tick
      if (this.pacman && !sameDir(this.pacman.dir, DIR.NONE)) {
        mctx.strokeStyle = pal.pac;
        mctx.lineWidth = 1.4;
        mctx.beginPath();
        mctx.moveTo(px, py);
        mctx.lineTo(px + this.pacman.dir.x * 5, py + this.pacman.dir.y * 5);
        mctx.stroke();
      }
    }

    drawPowerupHUD() {
      if (!this.activePowerup) return;
      const ap = this.activePowerup;
      const ctx = this.ctx;
      const x = this.logicalW - 44;
      const y = 28;
      const dur = ap.def.duration;
      const frac = Math.max(0, ap.t / dur);

      // Background disc
      ctx.save();
      ctx.shadowColor = ap.def.color;
      ctx.shadowBlur = 14;
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.beginPath();
      ctx.arc(x, y, 18, 0, Math.PI * 2);
      ctx.fill();

      // Countdown ring
      ctx.strokeStyle = ap.def.color;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(x, y, 18, -Math.PI / 2, -Math.PI / 2 + frac * Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // Icon
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `20px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
      ctx.fillText(ap.def.symbol, x, y + 1);
      ctx.restore();
    }

    drawComboFlash() {
      if (!this.comboFlash) return;
      if (!this.paused) this.comboFlash.t -= (this._lastDt || 1/60);
      const alpha = Math.max(0, this.comboFlash.t / 0.45);
      if (alpha <= 0) { this.comboFlash = null; return; }
      const ctx = this.ctx;
      ctx.save();
      ctx.globalAlpha = alpha * 0.45;
      ctx.fillStyle = this.comboFlash.color;
      ctx.fillRect(0, 0, this.logicalW, this.logicalH);
      ctx.restore();
    }

    drawModifierFx() {
      if (!this.modifier) return;
      const ctx = this.ctx;

      if (this.modifier.type === 'blackout') {
        // Radial spotlight around Pac-Man; the rest is darkened heavily
        const { x, y } = this.pacman.pos;
        ctx.save();
        const g = ctx.createRadialGradient(x, y, 10, x, y, TILE * 4.5);
        g.addColorStop(0, 'rgba(0,0,0,0)');
        g.addColorStop(0.6, 'rgba(0,0,0,0.35)');
        g.addColorStop(1, 'rgba(0,0,0,0.92)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, this.logicalW, this.logicalH);
        ctx.restore();
      }

      if (this.modifier.type === 'glitch') {
        // Periodic corrupted tile row — cosmetic only
        const t = performance.now() / 1000;
        const row = Math.floor((Math.sin(t * 0.4) * 0.5 + 0.5) * (ROWS - 2)) + 1;
        if (Math.floor(t * 3) % 2 === 0) {
          const pal = this.theme.palette;
          ctx.save();
          for (let c = 0; c < COLS; c++) {
            const hue = (c * 13 + (t | 0) * 7) % 360;
            ctx.fillStyle = `hsla(${hue}, 95%, 60%, 0.55)`;
            const jitter = ((c * 37 + ((t * 4) | 0)) % 6) - 3;
            ctx.fillRect(c * TILE + jitter, row * TILE, TILE, TILE);
          }
          ctx.restore();
        }
      }
    }

    drawFruitRushTimer() {
      if (!this.modifier || this.modifier.type !== 'fruitrush') return;
      const t = Math.max(0, this.fruitRushT);
      const ctx = this.ctx;
      const pal = this.theme.palette;
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.font = `bold 22px 'Press Start 2P', monospace`;
      ctx.fillStyle = t < 10 ? (pal.power || '#ff6ec7') : (pal.accent || '#ffffff');
      ctx.shadowColor = ctx.fillStyle;
      ctx.shadowBlur = 14;
      ctx.fillText(t.toFixed(1) + 's', this.logicalW / 2, 14);
      ctx.restore();
    }

    drawDebug() {
      const ctx = this.ctx;
      // FPS via a fixed-size ring buffer — no per-frame allocations / shifts.
      if (!this._fpsBuf) {
        this._fpsBuf = new Float64Array(60);
        this._fpsHead = 0;
        this._fpsCount = 0;
      }
      const now = performance.now();
      this._fpsBuf[this._fpsHead] = now;
      this._fpsHead = (this._fpsHead + 1) % this._fpsBuf.length;
      if (this._fpsCount < this._fpsBuf.length) this._fpsCount++;
      const oldestIdx = (this._fpsHead - this._fpsCount + this._fpsBuf.length) % this._fpsBuf.length;
      const newestIdx = (this._fpsHead - 1 + this._fpsBuf.length) % this._fpsBuf.length;
      const span = this._fpsBuf[newestIdx] - this._fpsBuf[oldestIdx];
      const fps = span > 0 ? Math.round(1000 * (this._fpsCount - 1) / span) : 60;

      ctx.save();
      ctx.fillStyle = 'rgba(0,0,0,0.6)';
      ctx.fillRect(this.logicalW - 170, this.logicalH - 88, 160, 78);
      ctx.font = `10px 'Press Start 2P', monospace`;
      ctx.fillStyle = '#7affe5';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      const mode = this.currentMode ? this.currentMode() : '?';
      const lines = [
        `FPS  ${fps}`,
        `MODE ${String(mode).toUpperCase()}`,
        `L ${this.level} / G ${this.ghosts.length}`,
        `PEL ${this.pelletCount}/${this.initialPellets}`,
        `CMB ${this.combo ? this.combo.chain : 0}`,
      ];
      lines.forEach((l, i) => ctx.fillText(l, this.logicalW - 164, this.logicalH - 82 + i * 14));
      ctx.restore();
    }

    drawCombo() {
      if (!this.combo || this.combo.chain < 3) return;
      const ctx = this.ctx;
      const pal = this.theme.palette;
      const { x, y } = this.pacman.pos;
      const chain = this.combo.chain;
      const mult = this.combo.mult;

      // Fade as the combo window depletes
      const remaining = Math.max(0, this.combo.timer) / 1.3;
      const alpha = Math.min(1, remaining + 0.3);

      // Lift the label higher as the chain climbs — capped at 2 tiles
      const lift = Math.min(TILE * 2, TILE * 0.9 + chain * 0.8);
      // Subtle bob
      const bob = Math.sin(performance.now() / 140) * 1.2;

      ctx.save();
      ctx.globalAlpha = alpha;
      const color = mult >= 3 ? pal.accent : mult >= 2 ? pal.power : pal.pac;
      ctx.fillStyle = color;
      ctx.shadowColor = color;
      ctx.shadowBlur = 12;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `bold ${mult >= 3 ? 14 : 12}px 'Press Start 2P', monospace`;
      const label = mult > 1 ? `x${chain}  ${mult}×` : `x${chain}`;
      ctx.fillText(label, x, y - lift + bob);
      ctx.restore();
    }

    drawPowerup() {
      if (!this.powerup) return;
      const pu = this.powerup;
      const ctx = this.ctx;
      const x = pu.c * TILE + TILE / 2;
      const y = pu.r * TILE + TILE / 2;
      const t = performance.now() / 1000;
      const blink = pu.ttl < 3 && Math.floor(t * 8) % 2 === 0;
      if (blink) return;

      const age = 12 - pu.ttl;
      const fadeIn = Math.min(1, age / 0.35);
      const pulse = 0.85 + 0.15 * Math.sin(t * 4);

      ctx.save();
      // Glow halo in powerup colour
      ctx.shadowColor = pu.def.color;
      ctx.shadowBlur = 24;
      ctx.fillStyle = pu.def.color;
      ctx.globalAlpha = 0.3 * fadeIn;
      ctx.beginPath();
      ctx.arc(x, y, TILE * 0.55 * pulse, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Emoji
      ctx.save();
      ctx.globalAlpha = fadeIn;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `${Math.round(TILE * 0.9 * pulse)}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
      ctx.fillText(pu.def.symbol, x, y + 1);
      ctx.restore();
    }

    drawBombFx() {
      if (!this.bombFx) return;
      const fx = this.bombFx;
      if (!this.paused) fx.t -= (this._lastDt || 1/60);
      const life = 0.55;
      const progress = 1 - fx.t / life;
      const r = fx.radius * (0.2 + progress * 0.85);
      const alpha = fx.t / life;
      const ctx = this.ctx;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = '#ffb066';
      ctx.shadowColor = '#ff7733';
      ctx.shadowBlur = 30;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(fx.x, fx.y, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = alpha * 0.4;
      ctx.lineWidth = 10;
      ctx.strokeStyle = '#ff8833';
      ctx.beginPath();
      ctx.arc(fx.x, fx.y, r * 0.7, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      if (fx.t <= 0) this.bombFx = null;
    }

    drawLaserFx() {
      if (!this.laserFx) return;
      const fx = this.laserFx;
      if (!this.paused) fx.t -= (this._lastDt || 1/60);
      const pal = this.theme.palette;
      const ctx = this.ctx;
      const cx = fx.tile.c * TILE + TILE / 2;
      const cy = fx.tile.r * TILE + TILE / 2;
      const alpha = Math.max(0, fx.t / 0.35);
      ctx.save();
      ctx.shadowColor = pal.accent || '#ff3b6b';
      ctx.shadowBlur = 28;
      ctx.strokeStyle = pal.accent || '#ff3b6b';
      ctx.lineWidth = 6 * alpha + 2;
      ctx.globalAlpha = alpha;
      ctx.beginPath();
      if (fx.axis === 'h') {
        ctx.moveTo(0, cy);
        ctx.lineTo(this.logicalW, cy);
      } else {
        ctx.moveTo(cx, 0);
        ctx.lineTo(cx, this.logicalH);
      }
      ctx.stroke();
      ctx.restore();
      if (fx.t <= 0) this.laserFx = null;
    }

    drawBonus() {
      if (!this.bonus) return;
      const b = this.bonus;
      const ctx = this.ctx;
      const pal = this.theme.palette;
      const x = b.c * TILE + TILE / 2;
      const y = b.r * TILE + TILE / 2;
      const t = performance.now() / 1000;

      // Fade-in on first 0.3 seconds to avoid a sudden pop
      const age = 10 - b.ttl; // 0 up to 10
      const fadeIn = Math.min(1, age / 0.35);

      // Blink faster near expiry
      const blink = b.ttl < 3 && Math.floor(t * 6) % 2 === 0;
      if (blink) return;

      const pulse = 0.85 + 0.15 * Math.sin(t * 3);

      ctx.save();
      // Soft glow halo
      ctx.shadowColor = pal.accent || '#ffffff';
      ctx.shadowBlur = 22;
      ctx.fillStyle = pal.accent || '#ffffff';
      ctx.globalAlpha = 0.25 * fadeIn;
      ctx.beginPath();
      ctx.arc(x, y, TILE * 0.55 * pulse, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Emoji/symbol
      ctx.save();
      ctx.globalAlpha = fadeIn;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `${Math.round(TILE * 0.95 * pulse)}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
      ctx.fillText(b.symbol, x, y + 1);
      ctx.restore();
    }

    drawPacman() {
      const ctx = this.ctx;
      const p = this.pacman;
      const pal = this.theme.palette;
      const { x, y } = p.pos;
      const radius = TILE * (p.giant ? 0.85 : 0.45);

      // Decay the glow boost over time (~ 0.3s)
      if (this._pacGlowBoost > 0) {
        this._pacGlowBoost = Math.max(0, this._pacGlowBoost - (this._lastDt || 1/60) * 3);
      }
      const glowBoost = this._pacGlowBoost || 0;
      ctx.save();
      ctx.shadowColor = pal.pac;
      ctx.shadowBlur = 22 + glowBoost * 20;
      ctx.fillStyle = pal.pac;

      if (!p.alive) {
        // Classic Pac-Man death: mouth opens wider until the shape collapses
        const f = Math.min(1, p.deathAnim);
        const mouth = f * Math.PI;   // 0 → π (half circle = fully open)
        const rad = radius * (1 - f * 0.4);
        ctx.beginPath();
        ctx.moveTo(x, y);
        // Facing up — classic death pose
        ctx.arc(x, y, rad, -Math.PI / 2 + mouth, -Math.PI / 2 - mouth + Math.PI * 2);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
        return;
      }

      // Rotate mouth to face direction
      let ang = 0;
      if (sameDir(p.dir, DIR.RIGHT)) ang = 0;
      else if (sameDir(p.dir, DIR.DOWN)) ang = Math.PI / 2;
      else if (sameDir(p.dir, DIR.LEFT)) ang = Math.PI;
      else if (sameDir(p.dir, DIR.UP)) ang = -Math.PI / 2;

      const mouth = p.mouth; // 0..0.9
      ctx.translate(x, y);
      ctx.rotate(ang);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, radius, mouth, Math.PI * 2 - mouth);
      ctx.closePath();
      ctx.fill();

      ctx.restore();
    }

    drawGhost(g) {
      const ctx = this.ctx;
      const { x, y } = g.pos;
      const radius = TILE * 0.45;

      // Apply fade-in opacity for just-released ghosts (stored on the entity)
      const ghostAlpha = g.fadeIn > 0 ? Math.max(0.2, 1 - g.fadeIn / 0.6) : 1;
      ctx.save();
      ctx.globalAlpha = ghostAlpha;

      // Motion trail: keep the last few positions and render them faintly.
      // Sampled every few frames to avoid too much cost.
      g._trail = g._trail || [];
      g._trailTick = (g._trailTick || 0) + 1;
      if (g._trailTick % 2 === 0) {
        g._trail.push({ x, y });
        if (g._trail.length > 6) g._trail.shift();
      }
      if (!g.frozen && g.state !== 'eaten') {
        ctx.save();
        for (let i = 0; i < g._trail.length - 1; i++) {
          const p = g._trail[i];
          const a = (i + 1) / g._trail.length;
          ctx.globalAlpha = 0.15 * a;
          ctx.fillStyle = g.color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, radius * (0.5 + a * 0.3), 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      const pal = this.theme.palette;
      let color = g.color;
      let eyeColor = '#ffffff';
      let pupilColor = '#000011';
      if (g.state === 'frightened') {
        const flash = this.frightTime < 2 && Math.floor(this.frightTime * 6) % 2 === 0;
        color = flash ? '#ffffff' : (pal.scared || '#3a5bff');
        eyeColor = '#ffffff';
        pupilColor = pal.accent || '#ff3b6b';
      } else if (g.state === 'eaten') {
        color = null; // only eyes drawn
      }

      ctx.save();
      if (color) {
        ctx.shadowColor = color;
        ctx.shadowBlur = 18;
        ctx.fillStyle = color;

        const wobble = Math.sin(performance.now() / 100 + (x + y)) * 2;
        ctx.beginPath();
        // top dome
        ctx.arc(x, y - 2, radius, Math.PI, 0);
        // body
        ctx.lineTo(x + radius, y + radius - 2);
        // scalloped bottom
        const steps = 4;
        for (let i = 0; i < steps; i++) {
          const xi = x + radius - (2 * radius * (i + 1)) / steps;
          const yi = y + radius - 2 + (i % 2 === 0 ? -3 + wobble * 0.3 : 0);
          ctx.lineTo(xi, yi);
        }
        ctx.lineTo(x - radius, y + radius - 2);
        ctx.closePath();
        ctx.fill();

        // sheen
        const grad = ctx.createRadialGradient(x - 4, y - 6, 2, x, y, radius);
        grad.addColorStop(0, 'rgba(255,255,255,0.6)');
        grad.addColorStop(0.5, 'rgba(255,255,255,0.0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(x, y - 2, radius, Math.PI, 0);
        ctx.lineTo(x + radius, y + radius - 2);
        ctx.lineTo(x - radius, y + radius - 2);
        ctx.closePath();
        ctx.fill();
      }

      // Eyes — with occasional blink
      ctx.shadowBlur = 0;
      const eyeOffset = 4;
      // Seed the blink phase per-ghost so they don't all blink in sync
      if (g._blinkSeed === undefined) g._blinkSeed = Math.random() * 10;
      const now = performance.now() / 1000;
      const since = (now + g._blinkSeed) % 3.7;   // blink cycle ~3.7s
      const blinking = since > 3.55;              // ~150 ms blink
      const eyeR = blinking ? 1.2 : 4;
      ctx.fillStyle = eyeColor;
      ctx.beginPath(); ctx.arc(x - eyeOffset, y - 2, eyeR, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(x + eyeOffset, y - 2, eyeR, 0, Math.PI * 2); ctx.fill();
      if (blinking) { ctx.restore(); ctx.restore(); return; } // Skip pupils; close both saves

      // Pupils follow direction
      ctx.fillStyle = pupilColor;
      const px = g.dir.x * 1.8, py = g.dir.y * 1.8;
      ctx.beginPath(); ctx.arc(x - eyeOffset + px, y - 2 + py, 2, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(x + eyeOffset + px, y - 2 + py, 2, 0, Math.PI * 2); ctx.fill();

      ctx.restore(); // closes the body/sheen/eyes save at 3206
      ctx.restore(); // closes the outer fade-in save at 3168
    }

    // Hit-testable pause menu. Stores last-drawn button rects on `this._pauseBtns`
    // so the click handler can detect taps without duplicating layout logic.
    drawPauseMenu() {
      if (!this.paused) { this._pauseBtns = null; return; }
      const ctx = this.ctx;
      const pal = this.theme.palette;
      const w = this.logicalW, h = this.logicalH;

      // Dim backdrop
      ctx.save();
      ctx.fillStyle = 'rgba(4, 0, 20, 0.7)';
      ctx.fillRect(0, 0, w, h);

      // Title
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `bold 36px 'Press Start 2P', monospace`;
      ctx.fillStyle = pal.pac;
      ctx.shadowColor = pal.pac;
      ctx.shadowBlur = 18;
      ctx.fillText('PAUSED', w / 2, h / 2 - 140);

      // Buttons
      // Convert current master gain (base 0.55) into a 0-100 percent
      const vol = Math.round(((this.audio.master ? this.audio.master.gain.value : 0.55) / 0.55) * 100);
      const btns = [
        { key: 'mute',    label: `SOUND: ${this.audio.enabled ? 'ON' : 'OFF'}`  },
        { key: 'music',   label: `MUSIC: ${this.musicEnabled ? 'ON' : 'OFF'}`   },
        { key: 'voldn',   label: `VOLUME - (${vol}%)`                           },
        { key: 'volup',   label: `VOLUME + (${vol}%)`                           },
        { key: 'crt',     label: `CRT:   ${this.crtEnabled ? 'ON' : 'OFF'}`    },
        { key: 'fs',      label: `FULLSCREEN`                                   },
        { key: 'resume',  label: `RESUME`                                       },
        { key: 'restart', label: `RESTART RUN`                                  },
        { key: 'quit',    label: `QUIT TO MENU`                                 },
      ];

      const bw = 340, bh = 44;
      const cx = w / 2;
      let by = h / 2 - 60;
      const rects = [];
      ctx.font = `bold 14px 'Press Start 2P', monospace`;
      ctx.shadowBlur = 0;
      const selectedIdx = this._pauseMenuIdx || 0;
      btns.forEach((b, i) => {
        const x = cx - bw / 2;
        const y = by;
        const isSelected = i === selectedIdx;
        // Button chrome
        ctx.fillStyle = isSelected ? 'rgba(60, 28, 90, 0.82)' : 'rgba(20, 8, 40, 0.7)';
        ctx.strokeStyle = isSelected ? pal.pac : (pal.accent || pal.pac);
        ctx.lineWidth = isSelected ? 3 : 2;
        ctx.beginPath();
        const r = 8;
        ctx.moveTo(x + r, y);
        ctx.lineTo(x + bw - r, y); ctx.quadraticCurveTo(x + bw, y, x + bw, y + r);
        ctx.lineTo(x + bw, y + bh - r); ctx.quadraticCurveTo(x + bw, y + bh, x + bw - r, y + bh);
        ctx.lineTo(x + r, y + bh); ctx.quadraticCurveTo(x, y + bh, x, y + bh - r);
        ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y);
        ctx.fill(); ctx.stroke();

        // Label
        ctx.fillStyle = pal.text || '#fff';
        ctx.shadowColor = pal.accent || pal.pac;
        ctx.shadowBlur = 8;
        ctx.textBaseline = 'middle';
        ctx.fillText(b.label, cx, y + bh / 2 + 1);
        ctx.shadowBlur = 0;

        rects.push({ x, y, w: bw, h: bh, key: b.key });
        by += bh + 10;
      });
      this._pauseBtns = rects;
      ctx.restore();
    }

    handlePauseClick(clientX, clientY) {
      if (!this.paused || !this._pauseBtns) return false;
      // Translate client coords → logical game coords
      const rect = this.canvas.getBoundingClientRect();
      const lx = ((clientX - rect.left) / rect.width) * this.logicalW;
      const ly = ((clientY - rect.top) / rect.height) * this.logicalH;
      for (const b of this._pauseBtns) {
        if (lx >= b.x && lx <= b.x + b.w && ly >= b.y && ly <= b.y + b.h) {
          this.invokePauseAction(b.key);
          return true;
        }
      }
      return false;
    }

    invokePauseAction(key) {
      switch (key) {
        case 'mute':
          this.audio.toggle();
          break;
        case 'music':
          this.musicEnabled = !this.musicEnabled;
          localStorage.setItem('paccol_music', JSON.stringify(this.musicEnabled));
          this.audio.setMusicEnabled(this.musicEnabled);
          if (this.musicEnabled && this.theme && this.theme.music) this.audio.startMusic(this.theme.music);
          break;
        case 'crt':
          this.crtEnabled = !this.crtEnabled;
          this._bloomWarm = false;
          document.body.classList.toggle('crt', this.crtEnabled);
          localStorage.setItem('paccol_crt', JSON.stringify(this.crtEnabled));
          break;
        case 'voldn':
          if (this.audio.master) {
            this.audio.master.gain.value = Math.max(0, this.audio.master.gain.value - 0.08);
            localStorage.setItem('paccol_volume', String(this.audio.master.gain.value));
          }
          break;
        case 'volup':
          if (this.audio.master) {
            this.audio.master.gain.value = Math.min(1.0, this.audio.master.gain.value + 0.08);
            localStorage.setItem('paccol_volume', String(this.audio.master.gain.value));
          }
          break;
        case 'fs':
          this.toggleFullscreen();
          break;
        case 'resume':
          this.paused = false;
          break;
        case 'restart':
          this.paused = false;
          this.start();
          break;
        case 'quit':
          this.quitToMenu();
          break;
      }
    }

    /** Stop the active run, save its state for Continue, return to title overlay. */
    quitToMenu() {
      // Persist the run so the title's CONTINUE button works for them
      this.saveRunState();
      this.audio.stopMusic();
      this.audio.stopWaka();
      this.audio.muteSiren(true);
      this.audio.stopFright();
      this.paused = false;
      this.running = false;
      this.state = 'title';
      // Restore the title-screen overlay text in case a previous game-over
      // had replaced it with the leaderboard / stats markup.
      const titleEl = document.querySelector('.title');
      const subEl   = document.querySelector('.subtitle');
      if (titleEl) titleEl.innerHTML = 'PAC<span class="accent">COL</span>';
      if (subEl)   subEl.innerHTML   = 'For Colette x';
      // Refresh CONTINUE button + leaderboard
      this.refreshContinueButton();
      this.refreshTitleLeaderboard();
      this.refreshSessionStatsPanel();
      // Show the overlay
      const overlay = document.getElementById('overlay');
      if (overlay) overlay.classList.add('visible');
    }

    /** Make sure the CONTINUE Lxx button reflects the current saved-run state. */
    refreshContinueButton() {
      const btn = document.getElementById('continue-btn');
      if (!btn) return;
      const saved = this.loadRunState();
      if (saved && saved.level && saved.level > 1) {
        btn.hidden = false;
        btn.textContent = `CONTINUE L${saved.level}`;
      } else {
        btn.hidden = true;
      }
    }

    toggleFullscreen() {
      const el = document.documentElement;
      if (!document.fullscreenElement) {
        if (el.requestFullscreen) el.requestFullscreen();
      } else {
        if (document.exitFullscreen) document.exitFullscreen();
      }
    }

    drawStateText() {
      const ctx = this.ctx;
      const pal = this.theme.palette;
      const cx = this.logicalW / 2;
      const cy = this.logicalH / 2 + 30;
      if (this.state === 'ready') {
        drawCenterText(ctx, 'READY!', pal.pac, cx, cy, 30);
      } else if (this.state === 'levelclear') {
        drawCenterText(ctx, 'LEVEL CLEAR', pal.accent, cx, cy, 28);
      }
      // (No 'PAUSED' text here — the pause menu draws its own title)
    }
  }

  function isWallAt(g, r, c) {
    if (r < 0 || r >= ROWS || c < 0 || c >= COLS) return true;
    return g[r][c] === T.WALL;
  }

  function drawCenterText(ctx, text, color, x, y, size) {
    ctx.save();
    ctx.font = `bold ${size}px 'Press Start 2P', monospace`;
    ctx.fillStyle = color;
    ctx.shadowColor = color;
    ctx.shadowBlur = 18;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x, y);
    ctx.restore();
  }

  // =========================================================
  //  BOOT
  // =========================================================
  window.addEventListener('DOMContentLoaded', () => {
    const canvas = document.getElementById('game');
    // Initial size is set by Game.resize() in the constructor; no need to
    // hardcode the backing store here.
    window.__paccol = new Game(canvas);
  });
})();
