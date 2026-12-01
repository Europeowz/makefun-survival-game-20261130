import { CONFIG, LIGHT_RADII } from './config.js';
import { createRng } from './random.js';
import { DayNight } from './daynight.js';
import { World } from './world.js';
import { Player } from './player.js';
import { Buildings, RECIPES, canAfford, applyRecipe } from './crafting.js';
import { Creatures } from './creatures.js';
import { Input } from './input.js';
import { SoundBank } from './audio.js';
import { Renderer } from './render.js';
import { stageShot } from './shots.js';

window.__shotReady = false;

function init() {
  const params = new URLSearchParams(window.location.search);
  const seedParam = params.get('seed');
  const seed = seedParam !== null ? (isNaN(Number(seedParam)) ? seedParam : Number(seedParam)) : 7;
  const shot = params.get('shot');

  const canvas = document.getElementById('gameCanvas');
  const rng = createRng(seed);

  const world = new World(seed);
  // Spawn player at a clearing near pond but not in it
  const spawnX = world.pond.x - world.pond.rx - 90;
  const spawnY = world.pond.y;
  const player = new Player(spawnX, spawnY);
  const buildings = new Buildings();
  const creatures = new Creatures(rng);
  const daynight = new DayNight(CONFIG.DAY_LENGTH_SECONDS);
  const input = new Input();
  input.attach(canvas);
  const sound = new SoundBank();
  const renderer = new Renderer(canvas);

  const game = {
    world,
    player,
    buildings,
    creatures,
    daynight,
    input,
    sound,
    renderer,
    camera: { x: player.x, y: player.y, shakeTimer: 0, shakeX: 0, shakeY: 0 },
    floaters: [],
    craftOpen: false,
    placement: null,
    selectedSlot: 0,
    screen: shot ? 'play' : 'title',
    daysSurvived: 0,
    prompt: '',
    time: 0,
    helpers: {}
  };

  function addFloater(text, x, y) {
    game.floaters.push({
      text,
      x,
      y,
      life: 1.2,
      vy: -22
    });
  }

  function interactAt(g, targetNode) {
    if (!targetNode || targetNode.amount <= 0) return;
    let dur = CONFIG.GATHER_TIMES[targetNode.kind] || 1.0;
    if (player.hasAxe) dur *= 0.5;
    
    // Simulate instantaneous progress for shot mode or accumulate
    const res = world.gather(targetNode);
    if (res) {
      player.addItem(res, 1);
      addFloater(`+1 ${res}`, targetNode.x, targetNode.y - 20);
      if (res === 'wood' || res === 'stone') {
        sound.chop();
      } else {
        sound.pickup();
      }
    }
  }

  game.helpers.addFloater = addFloater;
  game.helpers.interactAt = interactAt;

  let gatherProgress = 0;
  let activeGatherNode = null;
  let ambienceTimer = 0;
  let firstFrameDrawn = false;

  function stepSimulation(seconds, autopilot) {
    if (autopilot) {
      autopilot(game);
    }

    // Fixed dt step decomposition for accuracy
    const subDt = 1 / 60;
    let remaining = seconds;
    while (remaining > 0) {
      const dt = Math.min(subDt, remaining);
      remaining -= dt;

      if (!shot) {
        // Player movement
        let mx = 0, my = 0;
        if (input.held('KeyW') || input.held('ArrowUp')) my -= 1;
        if (input.held('KeyS') || input.held('ArrowDown')) my += 1;
        if (input.held('KeyA') || input.held('ArrowLeft')) mx -= 1;
        if (input.held('KeyD') || input.held('ArrowRight')) mx += 1;

        player.update(dt, mx, my, world);
        if (buildings.isBlocked(player.x, player.y, player.radius)) {
          // Revert movement collision
          player.x -= player.vx * dt;
          player.y -= player.vy * dt;
        }

        world.update(dt);
        buildings.update(dt);

        creatures.update(dt, {
          world,
          player,
          buildings,
          daynight,
          onPlayerHurt: (dmg) => {
            player.takeDamage(dmg);
            game.camera.shakeTimer = 0.3;
            sound.hurt();
          },
          onWolfDefeated: (wolf) => {
            player.addItem('berry', 1);
            addFloater('+1 berry', wolf.x, wolf.y - 20);
            sound.pickup();
          }
        });

        daynight.update(dt);
        player.updateNeeds(dt, daynight.isNight(), buildings.nearLitCampfire(player.x, player.y, LIGHT_RADII.campfire || 320));

        if (!player.alive && game.screen === 'play') {
          game.screen = 'over';
          game.daysSurvived = daynight.day - 1;
        }
      }

      // Floaters update
      for (let i = game.floaters.length - 1; i >= 0; i--) {
        const f = game.floaters[i];
        f.life -= dt;
        f.y += f.vy * dt;
        if (f.life <= 0) {
          game.floaters.splice(i, 1);
        }
      }

      game.time += dt;
    }
  }

  // If shot mode, run stageShot once at boot
  if (shot) {
    stageShot(shot, game, (secs, auto) => stepSimulation(secs, auto));
  }

  // Main game loop timer variables
  let lastTime = performance.now();
  let accumulator = 0;
  const fixedTimeStep = 1 / 60;

  function loop(now) {
    const frameDt = Math.min(0.1, (now - lastTime) / 1000);
    lastTime = now;

    // Handle screen inputs & UI toggles outside simulation step
    if (game.screen === 'title') {
      if (input.pressed('Enter')) {
        sound.unlock();
        game.screen = 'play';
      }
      if (input.pressed('KeyM')) {
        sound.toggleMute();
      }
    } else if (game.screen === 'over') {
      if (input.pressed('KeyR')) {
        // Rebuild everything with seed + 1
        const nextSeed = typeof seed === 'number' ? seed + 1 : seed + '_next';
        window.location.search = `?seed=${nextSeed}`;
      }
      if (input.pressed('KeyM')) {
        sound.toggleMute();
      }
    } else if (game.screen === 'play') {
      if (input.pressed('KeyM')) {
        sound.toggleMute();
      }

      // Crafting panel toggle (C or Esc)
      if (input.pressed('KeyC') || (input.pressed('Escape') && game.craftOpen)) {
        game.craftOpen = !game.craftOpen;
        if (game.placement) game.placement = null;
        sound.craft();
      }

      if (input.pressed('Escape') && game.placement) {
        game.placement = null;
      }

      // Crafting actions (when panel open)
      if (game.craftOpen) {
        for (let i = 1; i <= 4; i++) {
          if (input.pressed(`Digit${i}`) || input.pressed(`Numpad${i}`)) {
            const recipe = RECIPES[i - 1];
            if (recipe && canAfford(player, recipe)) {
              if (recipe.kind === 'upgrade') {
                applyRecipe(player, recipe);
                sound.craft();
                addFloater(`Crafted ${recipe.name}`, player.x, player.y - 20);
                game.craftOpen = false;
              } else if (recipe.kind === 'building') {
                game.craftOpen = false;
                game.placement = {
                  recipe,
                  worldX: player.x,
                  worldY: player.y,
                  valid: true
                };
                sound.craft();
              }
            }
          }
        }
      }

      // Placement mode handling
      if (game.placement) {
        const cx = game.camera.x;
        const cy = game.camera.y;
        const wX = input.mouse.x - renderer.width / 2 + cx;
        const wY = input.mouse.y - renderer.height / 2 + cy;
        game.placement.worldX = wX;
        game.placement.worldY = wY;
        const distToPlayer = Math.hypot(wX - player.x, wY - player.y);
        const inPond = world.isInPond(wX, wY, 20);
        const blocked = buildings.isBlocked(wX, wY, 20);
        game.placement.valid = !inPond && !blocked && distToPlayer <= 260;

        if (input.mouse.clicked) {
          if (game.placement.valid && canAfford(player, game.placement.recipe)) {
            applyRecipe(player, game.placement.recipe);
            if (game.placement.recipe.id === 'campfire') {
              buildings.placeCampfire(wX, wY);
            } else if (game.placement.recipe.id === 'wall') {
              buildings.placeWall(wX, wY);
            }
            sound.craft();
            addFloater(`Placed ${game.placement.recipe.name}`, wX, wY - 20);
            game.placement = null;
          }
        }
      }

      // Hotbar selection (1-6)
      for (let i = 1; i <= 6; i++) {
        if (input.pressed(`Digit${i}`) || input.pressed(`Numpad${i}`)) {
          game.selectedSlot = i - 1;
        }
      }

      // Eating food (Q)
      if (input.pressed('KeyQ')) {
        const eaten = player.eatBestFood();
        if (eaten) {
          sound.eat();
          addFloater(`Ate ${eaten}`, player.x, player.y - 20);
        }
      }

      // Attack (Space or Click when not placing/crafting)
      if (!game.craftOpen && !game.placement && (input.pressed('Space') || (input.mouse.clicked && !game.placement))) {
        player.swingTimer = 0.2;
        // Check creature hits in facing arc
        const attackRange = 70;
        const attackArc = Math.PI * 0.45;
        
        const checkHits = (list) => {
          for (let i = list.length - 1; i >= 0; i--) {
            const c = list[i];
            const dist = Math.hypot(c.x - player.x, c.y - player.y);
            if (dist <= attackRange + c.radius) {
              const angleToC = Math.atan2(c.y - player.y, c.x - player.x);
              let diff = Math.abs(angleToC - player.facing);
              while (diff > Math.PI) diff -= Math.PI * 2;
              diff = Math.abs(diff);
              if (diff <= attackArc) {
                creatures.hitCreature(c, 20, player.facing, (wolf) => {
                  player.addItem('berry', 1);
                  addFloater('+1 berry', wolf.x, wolf.y - 20);
                  sound.pickup();
                });
                sound.bite();
              }
            }
          }
        };
        checkHits(creatures.wolves);
        checkHits(creatures.boars);
      }

      // Gather / Cook action (E key or holding E)
      const nearNodes = world.nodesNear(player.x, player.y, 42);
      const targetNode = nearNodes.find(n => n.amount > 0);
      const nearCampfire = buildings.nearLitCampfire(player.x, player.y, player.radius + 15);
      const hasBerries = player.countItem('berry') > 0;

      if (input.held('KeyE') || input.pressed('KeyE')) {
        if (targetNode) {
          interactAt(game, targetNode);
        } else if (nearCampfire && hasBerries) {
          const cooked = buildings.cookAt(player);
          if (cooked > 0) {
            sound.cook();
            addFloater(`+${cooked} roast berry`, player.x, player.y - 20);
          }
        }
      }

      // Prompt computation
      if (game.craftOpen) {
        game.prompt = '';
      } else if (game.placement) {
        game.prompt = game.placement.valid ? 'Click to build — right-click or Esc to cancel' : 'Cannot build here';
      } else if (targetNode) {
        const actionLabel = targetNode.kind === 'tree' ? 'chop tree' : targetNode.kind === 'rock' ? 'gather stone' : 'pick berries';
        game.prompt = `E: ${actionLabel}`;
      } else if (nearCampfire && hasBerries) {
        game.prompt = 'E: cook berries';
      } else {
        // Check nearby creature for attack prompt
        const closeCreature = [...creatures.wolves, ...creatures.boars].some(c => Math.hypot(c.x - player.x, c.y - player.y) < 110);
        game.prompt = closeCreature ? 'Space: attack' : '';
      }

      // Ambience sound periodic trigger
      ambienceTimer += frameDt;
      if (ambienceTimer >= 1.5) {
        ambienceTimer = 0;
        sound.startAmbience(daynight);
      }
    }

    // Accumulator loop for simulation step (skipped in shot mode)
    if (!shot) {
      accumulator += frameDt;
      while (accumulator >= fixedTimeStep) {
        stepSimulation(fixedTimeStep);
        accumulator -= fixedTimeStep;
      }
    } else {
      // In shot mode, advance time for flame/floater animation only
      stepSimulation(frameDt);
    }

    // Camera follow with lookahead toward mouse
    if (player) {
      const targetCamX = player.x + (input.mouse.x - renderer.width / 2) * 0.15;
      const targetCamY = player.y + (input.mouse.y - renderer.height / 2) * 0.15;
      game.camera.x += (targetCamX - game.camera.x) * 0.1;
      game.camera.y += (targetCamY - game.camera.y) * 0.1;

      // Screen shake offset
      if (game.camera.shakeTimer > 0) {
        game.camera.shakeTimer -= frameDt;
        game.camera.shakeX = (Math.random() - 0.5) * 8;
        game.camera.shakeY = (Math.random() - 0.5) * 8;
      } else {
        game.camera.shakeX = 0;
        game.camera.shakeY = 0;
      }

      // Clamp camera to world bounds
      const halfW = renderer.width / 2;
      const halfH = renderer.height / 2;
      game.camera.x = Math.max(halfW, Math.min(world.width - halfW, game.camera.x + game.camera.shakeX));
      game.camera.y = Math.max(halfH, Math.min(world.height - halfH, game.camera.y + game.camera.shakeY));
    }

    // Render frame
    renderer.draw(game);

    // End frame input state clearing
    input.endFrame();

    // Set __shotReady after first rendered frame
    if (!firstFrameDrawn) {
      firstFrameDrawn = true;
      window.__shotReady = true;
    }

    requestAnimationFrame(loop);
  }

  requestAnimationFrame(loop);
}

window.addEventListener('DOMContentLoaded', init);
