# Build & Verification

## Overview

Emberfall Wilds is a top-down 2D survival game built with vanilla JavaScript (ES modules) and HTML5 Canvas. Players manage hunger, stamina, and health while gathering wood, stone, and berries, crafting gear, building fires and protective walls, and surviving hostile creatures across dynamic day-night cycles.

## Structure

- `game/index.html` — Main HTML markup and canvas container.
- `game/src/config.js` — Game balancing parameters and configuration constants.
- `game/src/random.js` — Seeded RNG for reproducible world generation.
- `game/src/daynight.js` — Lighting, time progression, and day/night transitions.
- `game/src/world.js` — Procedural tile and resource generation.
- `game/src/player.js` — Player state, inventory, and action mechanics.
- `game/src/input.js` — Unified input listener for keyboard and mouse.
- `game/src/crafting.js` — Crafting system logic and recipes.
- `game/src/creatures.js` — Wildlife and hostile monster AI.
- `game/src/audio.js` — Procedural audio synthesis via Web Audio API.
- `game/src/render.js` — Canvas rendering pipeline and HUD overlay.
- `game/src/shots.js` — Headless screenshot capture utilities.
- `game/src/main.js` - Core loop coordinating subsystems.
- `main.ts` — Distribution builder script producing canonical dossier.json.
- `serve.ts` — Lightweight HTTP server for local testing.
- `vendor/makefun-game.ts` — Core Makefun packaging and validation library.

## Verification

Play-tested in a browser via `serve.ts`; the hand-in program `main.ts` was run successfully to produce the dossier.
