# Emberfall Wilds

Emberfall Wilds is a top-down survival game where players gather resources by day, build campfires and walls, cook berries, and survive against gloomhounds at night and the bramble boar by day. Stay warm, craft tools and defenses, and survive as many days as you can.

## Controls

- **WASD / Arrow Keys**: Move player
- **E**: Gather resources / cook
- **Space / Click**: Attack
- **C**: Crafting menu
- **1-6**: Select hotbar item
- **Q**: Eat food
- **M**: Toggle audio mute
- **R**: Restart game
- **Enter**: Start game

## Run

To run the development static server:

```bash
node serve.ts
```

Then open your browser at:
`http://localhost:8080/game/`

## Files

- `game/index.html` - Game entry point HTML page
- `game/src/config.js` - Game configuration and tuning constants
- `game/src/random.js` - Seeded pseudo-random number generator
- `game/src/daynight.js` - Day and night cycle management
- `game/src/world.js` - World generation, trees, rocks, and terrain
- `game/src/player.js` - Player movement, health, stamina, inventory
- `game/src/input.js` - Keyboard and mouse input handling
- `game/src/crafting.js` - Crafting recipes and crafting state
- `game/src/creatures.js` - Creatures, gloomhounds, bramble boars, AI behavior
- `game/src/audio.js` - Web Audio API sound effects and music
- `game/src/render.js` - Canvas 2D rendering engine and visual effects
- `game/src/shots.js` - Automated screenshot capture helper module
- `game/src/main.js` - Main game loop and state management
- `main.ts` - Production packaging script to bundle game assets and generate dossier.json
- `serve.ts` - Local static file development server
- `vendor/makefun-game.ts` - Makefun runner and dossier builder utility
