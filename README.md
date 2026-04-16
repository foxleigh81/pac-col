# PacCol

An infinite, procedurally-generated Pac-Man-inspired arcade game with modern neon aesthetics,
synthesised soundtrack, power-ups, achievements, and themed visuals that change every level.

## Play

```sh
docker compose up -d --build
```

Then open <http://localhost:4400>.

## Controls

### Keyboard

| Key | Action |
| --- | --- |
| `W` `A` `S` `D` or arrow keys | Move (also navigates the pause menu) |
| `P` / `Esc` | Pause / open the pause menu |
| `Enter` | Start / confirm selection |
| `R` | Restart run (from pause or game over) |
| `M` | Mute sound |
| `B` | Toggle background music |
| `C` | Toggle CRT post-processing |
| `F` | Toggle fullscreen |
| `` ` `` / `~` | Toggle debug overlay (FPS + mode) |

### Touch

- Swipe anywhere on the playfield to move.
- On-screen ⏸ and ⛶ buttons (visible on touch devices) pause and go fullscreen.

## Gameplay

- **Procedurally generated mazes** — a fresh, symmetric, connectivity-verified layout every level.
  Four layout styles (classic / sparse / tight / open) rotate at random for variety.
- **Classic four-ghost AI** — Blinky chases, Pinky ambushes 4 tiles ahead, Inky flanks using
  Blinky as a pivot, Clyde oscillates at range 8. Scatter/chase cycles tighten with level.
- **Cruise-elroy speed ramp** — ghosts accelerate within a level as pellets deplete.
- **Power pellets** trigger frightened mode with 200 → 400 → 800 → 1600 chain bonus scoring.
- **Bonus fruit** appears twice per level, with escalating point values (Cherry → Key).
- **Combo system** — chain pellets within 1.3 s to build a multiplier (1× → 1.5× → 2× → 3×).
  Screen flashes on milestone crossings; counter rises higher as the chain grows.
- **Power-ups** (rare, random spawn, all with a flash-in telegraph): Laser, Freeze,
  Speed Boost, Giant, Magnet, **Bomb** (AoE shockwave), Extra Life.
- **Special levels** every 5th level: Blackout, Fruit Rush (30 s, no ghosts), Ghost Rush.
  Every 10th is a **Boss** level with a fifth direct-chase "Phantom" ghost + milestone confetti.
  Level 256 gets a cosmetic glitch effect.
- **Daily Challenge** — a shared run seeded by today's date; "COPY RESULT" on game over.
- **Continue** mid-run auto-save so you can close the tab and come back to where you were.
- **Flawless bonus** on level clear if you didn't die.
- **Infinite progression** — ghost speeds scale, scatter windows shrink, fright duration shortens.

## Themes

Eight procedurally-ordered themes. Each carries a unique palette, animated canvas backdrop,
full-bleed stylised SVG scene behind the page, theme-matched bonus-fruit symbol, and a
synthesised pad + arpeggio background track:

- **Neon Tokyo** — cyan/magenta cityscape with neon billboards
- **Synthwave Sunset** — hot-pink sun over a perspective grid
- **Vaporwave Beach** — pastel columns, marble statues, and a leaping dolphin
- **Arctic Ice** — aurora borealis over a mountain range
- **Volcanic** — lava flows and smoking peaks
- **Emerald Forest** — parallax pine layers with fireflies
- **Deep Space** — Saturnian planet, galaxies, shooting stars
- **8-Bit Classic** — NES blue palette, chunky pixel art

A theme-reveal title card animates at the start of each level.

## Visuals

- **Responsive canvas** — fills the viewport while preserving aspect ratio, high-DPI aware.
- **Per-theme animated backgrounds** inside the game + full-bleed SVG scenes behind it.
- **Particle effects** — pellet sparkles, ghost-eaten bursts, Pac-Man death implosion, spawn pops.
- **Screen shake** on death.
- **CRT post-processing** — scanlines, RGB aperture-grille mask, vignette, slight barrel
  curvature, phosphor rim glow, and a cheap canvas-bloom pass. Toggleable with `C`.
- **Corner mini-map** showing Pac-Man + ghost positions.
- **Pac-Man trail** when Speed Boost is active.

## Audio

Everything is synthesised at runtime via the Web Audio API — no external audio assets
(save the Pac-Man waka-waka and death samples used in early development). Includes:

- Dynamic ghost **siren** whose pitch rises as pellets deplete.
- Wobble **fright pad** during power-pellet windows.
- Synthesised **pad + arpeggio music** per theme, crossfaded on level change.
- SFX for pellets, power pellets, ghost eaten, death, level clear, game over, bonus fruit,
  power-up pickups (laser, freeze, magnet, bomb, etc.), combo milestones, extra life,
  achievement unlocks.

## Achievements

21 unlockables stored locally — viewable from the title screen. Highlights: "Ghost Buster",
"Quadruple Play", "Combo King" (chain 50), "World Traveller" (see all 8 themes),
"Laser Sweep", "Bomb Squad" (hit 4 ghosts with one bomb), "Phantom Tamer" (clear a
Boss level), "PacCol Legend" (100,000 points), "Orchard King" (clear a Fruit Rush level),
"The Glitch Survived" (reach level 256).

## High scores + session stats

A **central leaderboard** (top 100 stored, top 10 displayed) is shared between
all players via a small Node API service alongside the game. On game over,
scores are submitted with 3-letter initials and the player's rank comes back;
the leaderboard is shown both on the title overlay and the game-over screen,
with the player's row highlighted. Daily-challenge runs are excluded from the
shared board.

Per-browser lifetime session stats (runs, total score, total pellets, total
ghosts, best level) are shown on the title. **Achievements stay local** to
each browser (`localStorage`).

## Stack

- Vanilla HTML5 Canvas + Web Audio API for the game (no build step).
- Tiny Node 20 HTTP server (`api/server.js`, zero deps) for the leaderboard,
  persisting JSON to a Docker named volume so scores survive container restarts.
- nginx in an Alpine container serves the static game and proxies `/api/*`
  to the API container — same-origin from the browser, no CORS dance.

## Stop

```sh
docker compose down
```
