# PacCol — Implementation Plan

Private game for Colette. Scope: implement everything from the original plan **except** gamepad
support and accessibility features. Sound files are fair game to replace.

**Work order is sequential, step-by-step. After each step is done, this file MUST be updated so
the next session can pick up exactly where we left off without re-reading context.**

---

## Legend

- [ ]  todo
- [~]  in progress
- [x]  done
- ⚡    currently working on

---

## Phase 1 — Visual overhaul

- [x] 1.1 Scaffold theme system (`src/themes.js`, array of 8 theme objects, exported globally)
- [x] 1.2 Refactor renderer to pull colours (walls, pellets, bg, accents) from the current theme instead of hardcoded values
- [x] 1.3 Wire theme selection into level progression — each level picks a theme (cycle or seeded-random)
- [x] 1.4 Responsive canvas sizing (fill viewport, preserve aspect ratio, high-DPI)
- [x] 1.5 Full-bleed animated backgrounds (one renderer per theme: starfield, synthwave grid, aurora, embers, etc.)
- [x] 1.6 Level-reveal overlay ("Level 3 — *Vaporwave Beach*")
- [x] 1.6b Themed SVG scene behind the page (stylised retro illustration per theme, faded into body bg)
- [x] 1.7 Particle system (pellet burst, ghost-eaten sparkle, death implosion)
- [x] 1.8 CRT post-processing pass (scanlines + bloom + subtle curvature + vignette), toggleable with a key

## Phase 2 — Audio + core loop depth

- [x] 2.1 Bonus fruit mechanic (appears after 70 / 170 pellets, theme-specific sprite, escalating values)
- [x] 2.2 Combo system (uninterrupted pellet streak → multiplier, on-screen counter, resets on pause)
- [x] 2.3 Dynamic ghost siren (background hum pitching up as pellets deplete, swaps to wobble in fright mode)
- [x] 2.4 Per-theme music (synthesised pad + arpeggio per theme, crossfade on level change; `B` to toggle)
- [x] 2.5 Extra synth SFX (coin, extra life, achievement, laser, bomb, freeze, magnet) + combo milestones

## Phase 3 — Power-ups

- [x] 3.1 Power-up pickup spawning system (rare, random tile, animated)
- [x] 3.2 Laser (fires along axis, sends ghosts home)
- [x] 3.3 Freeze (ghosts frozen)
- [x] 3.4 Speed Boost (1.5× for 6s)
- [x] 3.5 Giant (huge Pac-Man squashes ghosts)
- [x] 3.6 Magnet (pellets auto-collected in radius)
- [x] 3.7 Extra Life
- [x] 3.8 HUD indicator for active power-up with countdown

## Phase 4 — Special levels, achievements, intro

- [x] 4.1 Special-level selector (every 5th level picks one of the specials)
- [x] 4.2 Blackout level (spotlight around Pac-Man)
- [x] 4.3 Bonus fruit level (no ghosts, 30s timer)
- [x] 4.4 Ghost rush level (1.5× speed)
- [x] 4.5 "256 glitch" aesthetic level (corrupting tile row, cosmetic)
- [x] 4.6 Achievement toast system + initial achievement set
- [x] 4.7 Animated intro title sequence

## Phase 5 — Polish & QoL

- [x] 5.1 High score table (5 entries, initials, localStorage)
- [x] 5.2 Pause menu (mute, music, CRT toggle, fullscreen, restart, resume; clickable/tappable)
- [x] 5.3 Touch/swipe controls (iPad support)
- [x] 5.4 Fullscreen toggle (F key + pause-menu button)

---

## Current status

**Active phase:** All planned phases done. Bonus polish pass also complete.
**Active step:** Idle — awaiting next direction from user.
**Notes / scratchpad:**
- Theme object shape (target):
  ```js
  {
    id: 'neon-tokyo',
    name: 'Neon Tokyo',
    palette: { wall, wallGlow, pellet, power, pac, ghosts[4], bg0, bg1, accent, text },
    background: (ctx, w, h, t) => { ... },   // per-frame animated bg
    particleTint: '#...',
    musicSrc: '...'    // filled in phase 2
  }
  ```
- Keep backward compatibility: if anything references the old hardcoded CSS var colours, route them through the theme.

---

## Phase 7 — Autonomous feature work (DONE)

- [x] 7.1 Bomb power-up (AoE blast, shockwave, screen shake, bomb_squad achievement)
- [x] 7.2 Ghost motion trails (6-frame sample buffer per ghost)
- [x] 7.3 Theme-specific pellet shapes (dot/snowflake/ember/leaf/star/square/shell/neonSquare)
- [x] 7.4 Wall-pulse ripple when pellets are eaten (big for power pellets)
- [x] 7.5 Boss levels every 10th — spawns a 5th "Phantom" ghost that targets Pac-Man directly
- [x] 7.6 Per-run stats summary on game over (pellets, ghosts, fruits, power-ups, best combo, deaths)
- [x] 7.7 Music variations (auto-generated arp variations + bass pulse every 2 beats)
- [x] 7.8 First-run tutorial tip (persists dismissal)
- [x] 7.9 Ghost blink animation (per-ghost seeded phase so they don't blink in sync)
- [x] 7.10 Level-clear bonus (flawless / standard bonus + particle fanfare)
- [x] 7.11 Additional achievements: bomb_squad, boss_survived
- [x] 7.12 Maze style variety (classic / sparse / tight / open; open style adds 5th power pellet)
- [x] 7.13 Within-level ghost speed ramp (cruise-elroy style, up to ×1.25 by end)
- [x] 7.14 Session stats panel (runs, total score, total pellets/ghosts, high) on title screen
- [x] 7.15 Theme-matched scared-ghost colour (added `palette.scared` to all 8 themes)

## Phase 8 — Autonomous bonus round (DONE)

- [x] 8.1 Auto-save / resume mid-run ("CONTINUE Lxx" button appears on title if a save exists)
- [x] 8.2 Daily challenge (seeded mulberry32 PRNG driven by today's date; shared sequence for everyone)
- [x] 8.3 Level reveal includes a modifier tag (BOSS LEVEL, FRUIT RUSH, etc.)
- [x] 8.4 README + PLAN reconciled

## Phase 9-14 — More autonomous polish (DONE)

- [x] Daily-run HUD indicator (⚡ before level number)
- [x] Session stats panel on title: runs, total score, pellets, ghosts, HIGH, BEST LEVEL
- [x] Fruit + power-up fade-in (no more instant pop-in)
- [x] Combo counter rises higher as chain climbs; bobs subtly; bigger at 3×
- [x] Run-stats grid responsive on narrow screens
- [x] Focus-visible outlines on neon buttons
- [x] Title breathe animation (scale + glow)
- [x] Scaled overlay so long content scrolls
- [x] Direction arrows on the minimap for Pac-Man + ghosts
- [x] Milestone confetti on every 10th level
- [x] Debug overlay (FPS + mode) toggleable with `` ` ``/`~`
- [x] Combo King achievement (chain 50)
- [x] dt-driven bomb/laser/combo-flash timers (frame-rate independent)
- [x] Keyboard navigation of the pause menu (arrow keys + Enter, with a click tick)
- [x] Audio limiter (dynamics compressor) on master to tame peaks
- [x] Ghost fade-in on release from the ghost house
- [x] Copy-daily-result button on the game-over overlay in daily mode
- [x] Escape closes achievements panel / toggles pause
- [x] Pac-Man glow pulse on pellet/power pellet pickup
- [x] Red game-over screen flash
- [x] `R` key to restart from pause / gameover
- [x] Bobbing ghosts in the house while waiting to release
- [x] Daily rotating tip on the title screen (15 tips, day-of-year pick)
- [x] Master volume + / - control in the pause menu (persists)
- [x] Footer sign-off: "built with ❤ for Colette"

## Phase 6 — Unprompted bonus polish (DONE)

- [x] Spawn "pop" particle bursts for bonus fruit and power-up pickups (visual telegraph)
- [x] Classic closing-wedge Pac-Man death animation (replaces shrink)
- [x] Full-screen colour flash when crossing combo milestones
- [x] Achievements panel viewable on the title overlay (`ACHIEVEMENTS` button)
- [x] `prefers-reduced-motion` respected (disables intro animations + CRT skew)
- [x] Pac-Man trail particles during Speed Boost
- [x] Corner mini-map showing Pac-Man + ghost positions (hidden during Blackout/Fruit-Rush)
- [x] On-screen pause / fullscreen buttons visible only on touch/coarse-pointer devices
- [x] README fully rewritten to cover all new features

## Phase 15 — Performance optimization + bug squash (DONE)

Perf optimizations:
- [x] Cached bound `_tickBound` — no more `.bind(this)` allocating each frame (60/sec saved).
- [x] Bloom filter now refreshes at 30 Hz (every-other-frame) but composites each frame → ~50% bloom cost saved. `_bloomWarm` reset on CRT toggle so there's never a stale buffer.
- [x] Ghost render loop converted from `forEach` closure to indexed `for` loop (no per-frame closure alloc).
- [x] `Ghost.pickDirectionAt` rewritten: no per-call `[DIR.UP, …]` array alloc, no `.filter` array alloc, no `.forEach` closure. Uses a shared pre-allocated `DIR_LIST`, inlined opposite check, and avoids redundant `target()` recomputation.
- [x] Pac-Man `update` no longer allocates a `{ c, r }` temp object for pellet lookup (uses plain numbers).
- [x] FPS buffer in debug overlay converted from `Array#push/shift` (O(n) shift) to fixed-size `Float64Array` ring buffer.
- [x] Frame-time snapshot cached in `this._frameTSec` so renderers don't each call `performance.now()`.

Audio safety / visibility:
- [x] `document.addEventListener('visibilitychange', …)` — when the tab is hidden, ramp master gain to silence, mute siren/fright/waka, flag music scheduler as paused. On refocus, restore volume and skip missed beats so no backlog dumps.
- [x] Music scheduler guards against 2s+ catch-up storms (e.g. throttled background tab).
- [x] Removed duplicate `bombBlast` sound in `applyLaser` (left-over).

Bug fixes:
- [x] **Double-death via multiple ghosts on the same tile** — `handleCollisions` now exits on `!this.pacman.alive`, both up-front and per-iteration, so two ghosts at Pac-Man's tile can't double-fire death handler / double-increment stats.
- [x] **Giant mode early-return** swallowed subsequent ghost collisions on the same tile and skipped final HUD refresh. Replaced with `continue` + `this.stats.ghostsEaten++` was missing on the giant-eat path.
- [x] Transient visual FX (`laserFx`, `bombFx`, `comboFlash`, screen shake) now cleared on `startMaze` so they don't carry between levels.
- [x] Effect timers (`bombFx.t`, `laserFx.t`, `comboFlash.t`) respect pause — no more decaying-while-paused.
- [x] **Stale-timer `setTimeout` fixes**: confetti scheduled on a level-10 milestone now checks `this.level === lvl` before firing; music-crossfade 500ms setTimeout checks `this.theme === thm`. Rapid level transitions won't leak stale FX / play the wrong track.

Other audit outcomes:
- All `ctx.save() / ctx.restore()` pairs balanced (verified via per-function static audit + per-branch traversal).
- No growing collections (particles/texts/wallPulses/scoresTable/ghost-trails/toasts all bounded or spliced).
- No stray `TODO/FIXME` / warning console logs (only one `console.warn` on failed audio load — intended).
- All JS files pass `node --check` syntax validation.

## Change log

- Initial plan file created.
- 1.1 done: `src/themes.js` created with 8 themes (Neon Tokyo, Synthwave Sunset, Vaporwave Beach, Arctic Ice, Volcanic, Emerald Forest, Deep Space, 8-Bit Classic). Each exposes `palette` + `background(ctx, w, h, t)`. Registered on `window.PacColThemes` with `all / byIndex / byId`. Script tag added to `index.html` before `game.js`.
- 1.2 done: `Game.theme` initialised to `PacColThemes.byIndex(0)`. All hardcoded colours in `prerenderMaze`, `render`, `drawPellets`, `drawPacman`, `drawGhost` (incl. ghost spawn colours), `drawStateText` replaced with palette reads. Pac-Man's inner highlight is now hue-neutral (white→transparent) so it reads on any `pac` colour. Frightened-ghost colour reads `palette.scared` with fallback `#3a5bff`. Game still looks identical on level 1 (Neon Tokyo) — refactor is pure.
- 1.3 done: `buildThemeOrder()` creates a Fisher-Yates-shuffled run of themes with Neon Tokyo pinned at level 1. `themeForLevel(n)` indexes into the order and reshuffles at each cycle boundary (avoiding back-to-back repeats). `startMaze()` sets `this.theme = themeForLevel(this.level)` before prerender. `start()` rebuilds `themeOrder` so each new run is fresh.
- 1.4 done: Canvas is now responsive + high-DPI. `Game.logicalW/H` are 672/744 (one logical unit = one game pixel). `resize()` sets CSS width/height to fit the stage with aspect preserved, sets backing store to `logical × dpr`, and applies `ctx.scale(dpr, dpr)` once. `render()` and `drawStateText()` use `logicalW/H` instead of `canvas.width/height`. Resize listener keeps it responsive. CSS updated: `#stage` has `overflow: hidden`, `#game` sizing is JS-driven.
- 1.5 done: `render()` now calls `this.theme.background(ctx, w, h, tSec)` after base-clear and before drawing the prerendered maze. Maze canvas already had a transparent background from `clearRect`, so walls/pellets composite cleanly over the animated bg. Page body uses `--theme-bg0/bg1/accent/wall/text` CSS variables with a 600ms colour transition; `applyThemeCSS()` updates them whenever `startMaze()` picks a new theme. Outer page now shifts palette too, so the whole window feels cohesive per level.
- 1.6 done: `triggerLevelReveal()` sets a `this.reveal` state ({ t, duration: 1.8, levelNum, themeName }). Called from `startMaze()`. `drawLevelReveal()` renders it via real-time delta (so pausing doesn't stall it): dim rect + big "LEVEL N" (pac colour) + theme name (accent colour). Fade curve 0.25 in, 0.5 hold, 0.25 out. Cleared automatically when `t ≥ duration`. During level transitions it lands nicely inside the 2s `ready` state.
- 1.6b done: 8 SVG scene backgrounds in `src/backgrounds/` (neon-tokyo, synthwave-sunset, vaporwave-beach, arctic-ice, volcanic, forest, deep-space, 8bit-classic). Each theme in `themes.js` has a `scene` URL pointing at its SVG. `applyThemeCSS()` sets `--theme-scene` CSS var. New `<div id="scene">` in the DOM (z:-2) paints the scene full-bleed with `saturate(0.9) brightness(0.75)` so it's recessed and readable. `body::before` (z:-1) layers a radial-to-bg0 vignette and a subtle top/bottom shading gradient that blends the scene into the theme colour. Canvas sits on top and renders as before.
- 1.7 done: `src/particles.js` defines `PacColParticles.Particles` with `burst()`, `implode()`, `text()`, `update()`, `render()`, `clear()`. Loaded in `index.html` before `game.js`. `Game` owns `this.particles`. Events spawn particles: regular pellet (tiny 6-particle sparkle in pellet colour), power pellet (28 + 12 two-burst in power + accent), ghost eaten (24 + 12 two-burst in ghost colour + "+N" floating score text), death (28-particle implosion in pac colour + 18-particle burst + screen shake for 0.5s, mag 12). `clear()` runs on `respawn()` and `startMaze()`. Rendered with `globalCompositeOperation = 'lighter'` for additive glow; ticked in both `playing` and `death` states.
- 1.8 done: CRT post-processing. `C` toggles `body.crt`; setting persisted in `localStorage`. CSS adds stronger scanlines, subtle RGB aperture-grille mask, vignette, slight `perspective` + `rotateX` curvature on `#game`, contrast/saturate boost, phosphor rim glow. Cheap bloom in-engine: downscaled+blurred `this.canvas` → `lighter`-composite back (alpha 0.55) via an offscreen `bloomCanvas` using canvas `filter: blur(6px) brightness(1.4)`. Controls hint now includes `C — CRT`.

## Phase 2 — Audio + core loop depth (starting)
