import { CONFIG, LIGHT_RADII } from './config.js';
import { RECIPES, canAfford } from './crafting.js';

/**
 * Renderer class handling all canvas 2D graphics, world projection, entities, lighting, weather, and HUD.
 */
export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this._dpr = Math.min(window.devicePixelRatio || 1, 2);

    this.resize();
    window.addEventListener('resize', () => this.resize());

    // Offscreen canvas for lighting mask compositing
    this.offscreenCanvas = document.createElement('canvas');
    this.offscreenCtx = this.offscreenCanvas.getContext('2d');
  }

  resize() {
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this._dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(this.width * this._dpr);
    this.canvas.height = Math.round(this.height * this._dpr);
    this.ctx.setTransform(this._dpr, 0, 0, this._dpr, 0, 0);
  }

  draw(state) {
    const { ctx, width, height } = this;
    ctx.clearRect(0, 0, width, height);

    if (state.screen === 'title') {
      this._drawWorld(state);
      this._drawTitle(state, width, height);
      return;
    }

    if (state.screen === 'over') {
      this._drawWorld(state);
      this._drawGameOver(state, width, height);
      return;
    }

    // Main gameplay rendering
    this._drawWorld(state);
    this._drawLighting(state, width, height);
    this._drawWeatherAndSky(state, width, height);
    this._drawHud(state, width, height);

    if (state.craftOpen) {
      this._drawCraftPanel(state, width, height);
    }

    if (state.placement) {
      this._drawPlacement(state, width, height);
    }
  }

  _drawWorld(state) {
    const { ctx, width, height } = this;
    const { world, player, buildings, creatures, daynight, camera, floaters, time } = state;

    const camX = camera ? camera.x : player.x;
    const camY = camera ? camera.y : player.y;

    ctx.save();
    // Center camera on screen
    const cx = width / 2 - camX;
    const cy = height / 2 - camY;
    ctx.translate(cx, cy);

    // 1. Grass base tinted by sky / light level
    const light = daynight ? daynight.lightLevel() : 1.0;
    const sky = daynight ? daynight.skyColors() : { top: '#2b5876', bottom: '#4e4376' };

    // Draw world bounding background
    ctx.fillStyle = '#3e5c36';
    ctx.fillRect(0, 0, world.width, world.height);

    // Subtle darker grass patches deterministic from coordinates
    ctx.fillStyle = 'rgba(45, 68, 38, 0.4)';
    const patchSize = 80;
    const startX = Math.max(0, Math.floor((camX - width / 2) / patchSize) * patchSize);
    const startY = Math.max(0, Math.floor((camY - height / 2) / patchSize) * patchSize);
    const endX = Math.min(world.width, startX + width + patchSize * 2);
    const endY = Math.min(world.height, startY + height + patchSize * 2);

    for (let gx = startX; gx < endX; gx += patchSize) {
      for (let gy = startY; gy < endY; gy += patchSize) {
        const n = Math.sin(gx * 12.9898 + gy * 78.233) * 43758.5453;
        if ((n - Math.floor(n)) > 0.5) {
          ctx.beginPath();
          ctx.arc(gx + patchSize / 2, gy + patchSize / 2, patchSize * 0.35, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    // 2. The Pond
    if (world.pond) {
      const p = world.pond;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, p.rx, p.ry, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#2b6178';
      ctx.fill();
      ctx.lineWidth = 6;
      ctx.strokeStyle = '#5ca3be';
      ctx.stroke();

      // Highlight arcs
      ctx.beginPath();
      ctx.ellipse(p.x - p.rx * 0.3, p.y - p.ry * 0.3, p.rx * 0.3, p.ry * 0.2, 0.2, Math.PI, Math.PI * 2);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.3)';
      ctx.lineWidth = 3;
      ctx.stroke();
    }

    // 3. Resource Nodes (trees, rocks, bushes)
    if (world.nodes) {
      for (const node of world.nodes) {
        // Frustum culling check
        if (Math.abs(node.x - camX) > width / 2 + 100 || Math.abs(node.y - camY) > height / 2 + 100) {
          continue;
        }
        if (node.kind === 'tree') {
          drawTree(ctx, node, time);
        } else if (node.kind === 'rock') {
          drawRock(ctx, node);
        } else if (node.kind === 'bush') {
          drawBush(ctx, node);
        }
      }
    }

    // 4. Buildings (campfires, walls)
    if (buildings) {
      if (buildings.walls) {
        for (const wall of buildings.walls) {
          if (Math.abs(wall.x - camX) < width / 2 + 80 && Math.abs(wall.y - camY) < height / 2 + 80) {
            drawWall(ctx, wall);
          }
        }
      }
      if (buildings.campfires) {
        for (const cf of buildings.campfires) {
          if (Math.abs(cf.x - camX) < width / 2 + 150 && Math.abs(cf.y - camY) < height / 2 + 150) {
            drawCampfire(ctx, cf, time);
          }
        }
      }
    }

    // 5. Creatures (wolves, boars)
    const isDark = daynight ? (daynight.isNight() || daynight.isDusk()) : false;
    if (creatures) {
      if (creatures.boars) {
        for (const boar of creatures.boars) {
          if (Math.abs(boar.x - camX) < width / 2 + 100 && Math.abs(boar.y - camY) < height / 2 + 100) {
            drawBoar(ctx, boar);
          }
        }
      }
      if (creatures.wolves) {
        for (const wolf of creatures.wolves) {
          if (Math.abs(wolf.x - camX) < width / 2 + 100 && Math.abs(wolf.y - camY) < height / 2 + 100) {
            drawWolf(ctx, wolf, isDark, time);
          }
        }
      }
    }

    // 6. Player
    if (player && player.alive) {
      drawPlayer(ctx, player, time);
    }

    // 7. Floaters (floating text)
    if (floaters) {
      ctx.font = 'bold 14px sans-serif';
      ctx.textAlign = 'center';
      for (const f of floaters) {
        const alpha = Math.max(0, Math.min(1, f.life / 1.0));
        ctx.fillStyle = `rgba(243, 233, 210, ${alpha})`;
        ctx.strokeStyle = `rgba(0, 0, 0, ${alpha})`;
        ctx.lineWidth = 3;
        ctx.strokeText(f.text, f.x, f.y);
        ctx.fillText(f.text, f.x, f.y);
      }
    }

    ctx.restore();
  }

  _drawLighting(state, width, height) {
    const { ctx } = this;
    const { daynight, player, buildings } = state;
    if (!daynight) return;

    const light = daynight.lightLevel();
    const darkAlpha = Math.max(0, Math.min(0.78, 0.78 * (1 - light)));
    if (darkAlpha <= 0.01) return;

    const offCanvas = this.offscreenCanvas;
    const offCtx = this.offscreenCtx;

    if (offCanvas.width !== width * this._dpr || offCanvas.height !== height * this._dpr) {
      offCanvas.width = width * this._dpr;
      offCanvas.height = height * this._dpr;
    }

    offCtx.save();
    offCtx.setTransform(this._dpr, 0, 0, this._dpr, 0, 0);
    offCtx.clearRect(0, 0, width, height);

    // Fill darkness
    offCtx.fillStyle = `rgba(8, 10, 40, ${darkAlpha})`;
    offCtx.fillRect(0, 0, width, height);

    // Cut light holes using destination-out
    offCtx.globalCompositeOperation = 'destination-out';

    const camX = state.camera ? state.camera.x : player.x;
    const camY = state.camera ? state.camera.y : player.y;

    // Helper to translate world to screen
    const toScreen = (wx, wy) => ({
      x: wx - camX + width / 2,
      y: wy - camY + height / 2
    });

    // Player light
    if (player && player.alive) {
      const pScreen = toScreen(player.x, player.y);
      const radius = player.hasTorch ? LIGHT_RADII.torch : LIGHT_RADII.playerBase;
      const grad = offCtx.createRadialGradient(pScreen.x, pScreen.y, 10, pScreen.x, pScreen.y, radius);
      grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
      grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
      offCtx.fillStyle = grad;
      offCtx.beginPath();
      offCtx.arc(pScreen.x, pScreen.y, radius, 0, Math.PI * 2);
      offCtx.fill();
    }

    // Campfire lights
    if (buildings && buildings.campfires) {
      const cfRadius = LIGHT_RADII.campfire || 320;
      for (const cf of buildings.campfires) {
        if (!cf.lit) continue;
        const cScreen = toScreen(cf.x, cf.y);
        const grad = offCtx.createRadialGradient(cScreen.x, cScreen.y, 15, cScreen.x, cScreen.y, cfRadius);
        grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
        grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
        offCtx.fillStyle = grad;
        offCtx.beginPath();
        offCtx.arc(cScreen.x, cScreen.y, cfRadius, 0, Math.PI * 2);
        offCtx.fill();
      }
    }

    offCtx.restore();

    // Draw offscreen composite onto main canvas
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(offCanvas, 0, 0, width * this._dpr, height * this._dpr, 0, 0, width, height);
    ctx.restore();

    // Glowing wolf eyes, visible through the dark
    if (daynight && daynight.lightLevel() < 0.55 && state.creatures && state.creatures.wolves) {
      ctx.save();
      ctx.setTransform(this._dpr, 0, 0, this._dpr, 0, 0);
      for (const wolf of state.creatures.wolves) {
        let ang = Math.atan2(wolf.vy, wolf.vx);
        if (Math.hypot(wolf.vx, wolf.vy) < 1 && player) {
          ang = Math.atan2(player.y - wolf.y, player.x - wolf.x);
        }
        const hx = wolf.x + Math.cos(ang) * 20;
        const hy = wolf.y + Math.sin(ang) * 20;
        const px = -Math.sin(ang) * 5;
        const py = Math.cos(ang) * 5;
        const s1 = toScreen(hx + px, hy + py);
        const s2 = toScreen(hx - px, hy - py);
        ctx.fillStyle = '#ffcf5a';
        ctx.shadowColor = '#ffb52e';
        ctx.shadowBlur = 9;
        ctx.beginPath();
        ctx.arc(s1.x, s1.y, 2.2, 0, Math.PI * 2);
        ctx.arc(s2.x, s2.y, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  _drawWeatherAndSky(state, width, height) {
    const { ctx } = this;
    const { daynight, time } = state;
    if (!daynight) return;

    const light = daynight.lightLevel();

    // 1. Stars at night
    if (light < 0.6) {
      const starAlpha = Math.min(1, (0.6 - light) / 0.5);
      ctx.save();
      ctx.fillStyle = `rgba(255, 255, 255, ${starAlpha})`;
      for (let i = 0; i < 40; i++) {
        // Deterministic star positions based on index
        const sx = (Math.sin(i * 133.1) * 0.5 + 0.5) * width;
        const sy = (Math.cos(i * 211.7) * 0.5 + 0.5) * (height * 0.7);
        const twinkle = Math.sin(time * 3 + i) * 0.3 + 0.7;
        ctx.globalAlpha = starAlpha * twinkle;
        ctx.fillRect(sx, sy, 2, 2);
      }
      ctx.restore();
    }

    // 2. Rain streaks
    if (daynight.weather === 'rain') {
      ctx.save();
      ctx.strokeStyle = 'rgba(174, 219, 238, 0.45)';
      ctx.lineWidth = 1.5;
      const dropLen = 22;
      const speed = 700;
      for (let i = 0; i < 100; i++) {
        const rx = (Math.sin(i * 91.5 + time * 0.5) * 0.5 + 0.5) * width;
        const ry = ((i * 37.3 + time * speed) % height);
        ctx.beginPath();
        ctx.moveTo(rx, ry);
        ctx.lineTo(rx - 4, ry + dropLen);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  _drawHud(state, width, height) {
    const { ctx } = this;
    const { player, daynight, selectedSlot, prompt, daysSurvived } = state;
    if (!player) return;

    // Top-Left: Health and Hunger bars
    drawBars(ctx, player, 20, 20);

    // Top-Right: Day & Clock Dial
    const dayNum = daynight ? daynight.day : 1;
    drawClockDial(ctx, daynight, dayNum, width - 70, 45);

    // Bottom-Centre: Hotbar
    drawHotbar(ctx, player, selectedSlot, width, height);

    // Prompt line above hotbar
    if (prompt && prompt.trim() !== '') {
      ctx.save();
      ctx.font = 'bold 16px sans-serif';
      ctx.textAlign = 'center';
      ctx.shadowColor = 'rgba(0, 0, 0, 0.8)';
      ctx.shadowBlur = 6;
      ctx.fillStyle = '#f3e9d2';
      ctx.fillText(prompt, width / 2, height - 95);
      ctx.restore();
    }
  }

  _drawCraftPanel(state, width, height) {
    const { ctx } = this;
    const { player } = state;

    const panelW = 480;
    const panelH = 380;
    const panelX = (width - panelW) / 2;
    const panelY = (height - panelH) / 2;

    // Panel background
    drawRoundedRect(ctx, panelX, panelY, panelW, panelH, 12, 'rgba(20, 24, 33, 0.92)', '#3e4c59', 2);

    // Title
    ctx.save();
    ctx.font = 'bold 24px Georgia, serif';
    ctx.fillStyle = '#f3e9d2';
    ctx.textAlign = 'center';
    ctx.fillText('Crafting', panelX + panelW / 2, panelY + 35);

    // Divider
    ctx.strokeStyle = '#3e4c59';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(panelX + 25, panelY + 50);
    ctx.lineTo(panelX + panelW - 25, panelY + 50);
    ctx.stroke();

    // Recipes list
    let itemY = panelY + 75;
    const recipes = RECIPES;

    for (let i = 0; i < recipes.length; i++) {
      const recipe = recipes[i];
      const affordable = canAfford(player, recipe);

      // Row background
      drawRoundedRect(ctx, panelX + 20, itemY, panelW - 40, 64, 8, affordable ? 'rgba(35, 45, 58, 0.8)' : 'rgba(25, 30, 38, 0.5)', affordable ? '#52657a' : '#2c3540', 1);

      // Number hint (1-4)
      ctx.font = 'bold 14px sans-serif';
      ctx.fillStyle = '#95a5a6';
      ctx.textAlign = 'left';
      ctx.fillText(`[${i + 1}]`, panelX + 35, itemY + 36);

      // Recipe Name
      ctx.font = 'bold 16px sans-serif';
      ctx.fillStyle = affordable ? '#f3e9d2' : '#7f8c8d';
      ctx.fillText(recipe.name, panelX + 75, itemY + 26);

      // Blurb
      ctx.font = '12px sans-serif';
      ctx.fillStyle = '#bdc3c7';
      ctx.fillText(recipe.blurb, panelX + 75, itemY + 46);

      // Costs
      let costX = panelX + panelW - 35;
      ctx.textAlign = 'right';
      const costEntries = Object.entries(recipe.costs || {});
      // Draw cost in reverse from right
      for (let j = costEntries.length - 1; j >= 0; j--) {
        const [mat, count] = costEntries[j];
        const hasEnough = player.countItem(mat) >= count;
        ctx.font = 'bold 13px sans-serif';
        ctx.fillStyle = hasEnough ? '#2ecc71' : '#e74c3c';
        const costStr = `${count} ${mat}`;
        ctx.fillText(costStr, costX, itemY + 36);
        costX -= ctx.measureText(costStr).width + 12;
      }

      itemY += 74;
    }

    // Footer
    ctx.font = '13px sans-serif';
    ctx.fillStyle = '#bdc3c7';
    ctx.textAlign = 'center';
    ctx.fillText('Press number keys 1-4 to craft — C or Esc to close', panelX + panelW / 2, panelY + panelH - 20);

    ctx.restore();
  }

  _drawPlacement(state, width, height) {
    const { ctx } = this;
    const { placement } = state;
    if (!placement) return;

    // Hint line at bottom-centre
    ctx.save();
    ctx.font = 'bold 15px sans-serif';
    ctx.textAlign = 'center';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.8)';
    ctx.shadowBlur = 4;
    ctx.fillStyle = placement.valid ? '#2ecc71' : '#e74c3c';
    ctx.fillText('Click to build — right-click to cancel', width / 2, height - 70);
    ctx.restore();
  }

  _drawTitle(state, width, height) {
    const { ctx } = this;

    // Dark veil overlay
    ctx.fillStyle = 'rgba(10, 14, 22, 0.75)';
    ctx.fillRect(0, 0, width, height);

    ctx.save();
    ctx.textAlign = 'center';

    // Title
    ctx.font = 'bold 52px Georgia, serif';
    ctx.fillStyle = '#f3e9d2';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.9)';
    ctx.shadowBlur = 12;
    ctx.fillText('EMBERFALL WILDS', width / 2, height / 2 - 110);

    // Subtitle
    ctx.font = '18px Georgia, serif';
    ctx.fillStyle = '#d4ac0d';
    ctx.fillText('Gather by day. Huddle by the fire at night.', width / 2, height / 2 - 60);

    // Press Enter to begin
    ctx.font = 'bold 20px sans-serif';
    ctx.fillStyle = '#2ecc71';
    ctx.shadowBlur = 6;
    ctx.fillText('Press ENTER to Begin', width / 2, height / 2 - 5);

    // Controls columns
    const colY = height / 2 + 55;
    ctx.font = '14px sans-serif';
    ctx.fillStyle = '#bdc3c7';

    // Left column
    ctx.textAlign = 'right';
    ctx.fillText('Move: WASD / Arrows', width / 2 - 20, colY);
    ctx.fillText('Gather / Attack: Space / Click', width / 2 - 20, colY + 28);
    ctx.fillText('Eat Food: E', width / 2 - 20, colY + 56);

    // Right column
    ctx.textAlign = 'left';
    ctx.fillText('Craft Menu: C', width / 2 + 20, colY);
    ctx.fillText('Select Hotbar: 1-6', width / 2 + 20, colY + 28);
    ctx.fillText('Toggle Mute: M', width / 2 + 20, colY + 56);

    ctx.restore();
  }

  _drawGameOver(state, width, height) {
    const { ctx } = this;
    const { daysSurvived, daynight } = state;
    const days = daysSurvived || (daynight ? daynight.day : 1);

    // Dark veil
    ctx.fillStyle = 'rgba(15, 10, 10, 0.85)';
    ctx.fillRect(0, 0, width, height);

    ctx.save();
    ctx.textAlign = 'center';

    ctx.font = 'bold 44px Georgia, serif';
    ctx.fillStyle = '#e74c3c';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.9)';
    ctx.shadowBlur = 12;
    ctx.fillText('The wilds claim another', width / 2, height / 2 - 50);

    ctx.font = '20px sans-serif';
    ctx.fillStyle = '#f3e9d2';
    ctx.fillText(`You survived ${days} days`, width / 2, height / 2 + 5);

    ctx.font = 'bold 18px sans-serif';
    ctx.fillStyle = '#2ecc71';
    ctx.fillText('Press R to Try Again', width / 2, height / 2 + 65);

    ctx.restore();
  }
}

// ==========================================
// HELPER DRAWING FUNCTIONS
// ==========================================

function drawRoundedRect(ctx, x, y, w, h, r, fillStyle, strokeStyle, lineWidth) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  if (fillStyle) {
    ctx.fillStyle = fillStyle;
    ctx.fill();
  }
  if (strokeStyle && lineWidth) {
    ctx.strokeStyle = strokeStyle;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }
}

function drawTree(ctx, node, time) {
  const depleted = node.amount <= 0;
  const scale = node.maxAmount > 0 ? node.amount / node.maxAmount : 1;

  // Trunk
  ctx.fillStyle = '#5c4033';
  ctx.fillRect(node.x - 5, node.y - 10, 10, 20);
  ctx.strokeStyle = '#2c1e14';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(node.x - 5, node.y - 10, 10, 20);

  if (depleted) {
    // Stump
    ctx.beginPath();
    ctx.arc(node.x, node.y, 8, 0, Math.PI * 2);
    ctx.fillStyle = '#6b4f3b';
    ctx.fill();
    ctx.stroke();
    return;
  }

  // Canopy layers
  const r1 = 22 * (0.7 + scale * 0.3);
  const r2 = 18 * (0.7 + scale * 0.3);
  const r3 = 14 * (0.7 + scale * 0.3);

  // Bottom foliage
  ctx.beginPath();
  ctx.arc(node.x - 8, node.y - 14, r1, 0, Math.PI * 2);
  ctx.arc(node.x + 8, node.y - 14, r1, 0, Math.PI * 2);
  ctx.fillStyle = '#224a1f';
  ctx.fill();
  ctx.strokeStyle = '#112910';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Middle foliage
  ctx.beginPath();
  ctx.arc(node.x, node.y - 28, r2, 0, Math.PI * 2);
  ctx.fillStyle = '#2e6b29';
  ctx.fill();
  ctx.stroke();

  // Top foliage highlight
  ctx.beginPath();
  ctx.arc(node.x + 4, node.y - 38, r3, 0, Math.PI * 2);
  ctx.fillStyle = '#3c8c35';
  ctx.fill();
  ctx.stroke();
}

function drawRock(ctx, node) {
  ctx.beginPath();
  ctx.moveTo(node.x - 14, node.y + 10);
  ctx.lineTo(node.x - 18, node.y - 4);
  ctx.lineTo(node.x - 8, node.y - 16);
  ctx.lineTo(node.x + 10, node.y - 14);
  ctx.lineTo(node.x + 18, node.y + 4);
  ctx.lineTo(node.x + 10, node.y + 14);
  ctx.closePath();

  ctx.fillStyle = '#6e7b8b';
  ctx.fill();
  ctx.strokeStyle = '#34495e';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Highlight facet
  ctx.beginPath();
  ctx.moveTo(node.x - 8, node.y - 16);
  ctx.lineTo(node.x + 10, node.y - 14);
  ctx.lineTo(node.x + 2, node.y);
  ctx.closePath();
  ctx.fillStyle = '#95a5a6';
  ctx.fill();
}

function drawBush(ctx, node) {
  const scale = node.maxAmount > 0 ? node.amount / node.maxAmount : 1;

  ctx.beginPath();
  ctx.arc(node.x, node.y, 14, 0, Math.PI * 2);
  ctx.fillStyle = '#3b6e43';
  ctx.fill();
  ctx.strokeStyle = '#1b3820';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Berry dots
  if (scale > 0) {
    const berryCount = Math.ceil(scale * 4);
    const berryColors = ['#c0392b', '#e74c3c', '#d98880'];
    for (let i = 0; i < berryCount; i++) {
      const angle = (i / berryCount) * Math.PI * 2 + node.x;
      const bx = node.x + Math.cos(angle) * 7;
      const by = node.y + Math.sin(angle) * 7;
      ctx.beginPath();
      ctx.arc(bx, by, 3, 0, Math.PI * 2);
      ctx.fillStyle = berryColors[i % berryColors.length];
      ctx.fill();
    }
  }
}

function drawCampfire(ctx, cf, time) {
  // Stone ring
  const stones = 8;
  for (let i = 0; i < stones; i++) {
    const angle = (i / stones) * Math.PI * 2;
    const sx = cf.x + Math.cos(angle) * 16;
    const sy = cf.y + Math.sin(angle) * 16;
    ctx.beginPath();
    ctx.arc(sx, sy, 5, 0, Math.PI * 2);
    ctx.fillStyle = '#7f8c8d';
    ctx.fill();
    ctx.strokeStyle = '#2c3e50';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  // Soft glow disc if lit
  if (cf.lit) {
    const glowGrad = ctx.createRadialGradient(cf.x, cf.y, 4, cf.x, cf.y, 45);
    glowGrad.addColorStop(0, 'rgba(241, 196, 15, 0.4)');
    glowGrad.addColorStop(1, 'rgba(241, 196, 15, 0)');
    ctx.fillStyle = glowGrad;
    ctx.beginPath();
    ctx.arc(cf.x, cf.y, 45, 0, Math.PI * 2);
    ctx.fill();
  }

  // Crossed logs
  ctx.strokeStyle = '#5d4037';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(cf.x - 12, cf.y - 8);
  ctx.lineTo(cf.x + 12, cf.y + 8);
  ctx.moveTo(cf.x - 12, cf.y + 8);
  ctx.lineTo(cf.x + 12, cf.y - 8);
  ctx.stroke();

  // Animated flame
  if (cf.lit) {
    const flicker = Math.sin(time * 18 + cf.x) * 4;
    const flameH = 18 + flicker;

    ctx.beginPath();
    ctx.moveTo(cf.x, cf.y - flameH - 4);
    ctx.bezierCurveTo(cf.x + 10, cf.y - flameH * 0.5, cf.x + 10, cf.y, cf.x, cf.y);
    ctx.bezierCurveTo(cf.x - 10, cf.y, cf.x - 10, cf.y - flameH * 0.5, cf.x, cf.y - flameH - 4);
    ctx.fillStyle = '#f39c12';
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(cf.x, cf.y - flameH * 0.7);
    ctx.bezierCurveTo(cf.x + 5, cf.y - flameH * 0.3, cf.x + 5, cf.y, cf.x, cf.y);
    ctx.bezierCurveTo(cf.x - 5, cf.y, cf.x - 5, cf.y - flameH * 0.3, cf.x, cf.y - flameH * 0.7);
    ctx.fillStyle = '#f1c40f';
    ctx.fill();
  }
}

function drawWall(ctx, wall) {
  const integrity = wall.maxHp > 0 ? Math.max(0, wall.hp / wall.maxHp) : 1;

  ctx.save();
  ctx.translate(wall.x, wall.y);

  // Wooden plank block
  ctx.fillStyle = '#8d6e63';
  ctx.fillRect(-16, -16, 32, 32);
  ctx.strokeStyle = '#3e2723';
  ctx.lineWidth = 2;
  ctx.strokeRect(-16, -16, 32, 32);

  // Planks line
  ctx.beginPath();
  ctx.moveTo(0, -16);
  ctx.lineTo(0, 16);
  ctx.strokeStyle = '#5d4037';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Nails
  ctx.fillStyle = '#212121';
  ctx.fillRect(-10, -10, 3, 3);
  ctx.fillRect(7, -10, 3, 3);
  ctx.fillRect(-10, 7, 3, 3);
  ctx.fillRect(7, 7, 3, 3);

  // Cracks if damaged
  if (integrity < 1) {
    ctx.strokeStyle = '#111';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-8, -8);
    ctx.lineTo(4, 2);
    if (integrity < 0.5) {
      ctx.lineTo(-4, 10);
    }
    ctx.stroke();
  }

  ctx.restore();
}

function drawWolf(ctx, wolf, isDark, time) {
  ctx.save();
  ctx.translate(wolf.x, wolf.y);

  const angle = Math.atan2(wolf.vy, wolf.vx);
  ctx.rotate(angle);

  const fillColor = wolf.hitFlash > 0 ? '#e74c3c' : '#34495e';

  // Tail
  ctx.beginPath();
  ctx.moveTo(-22, -2);
  ctx.lineTo(-34, -10);
  ctx.strokeStyle = fillColor;
  ctx.lineWidth = 5;
  ctx.stroke();

  // Legs
  ctx.fillStyle = '#1a252f';
  ctx.beginPath();
  ctx.roundRect(-14, 8, 5, 9, 2);
  ctx.roundRect(-4, 10, 5, 9, 2);
  ctx.roundRect(8, 10, 5, 9, 2);
  ctx.roundRect(16, 8, 5, 9, 2);
  ctx.fill();

  // Body
  ctx.beginPath();
  ctx.ellipse(0, 0, 26, 13, 0, 0, Math.PI * 2);
  ctx.fillStyle = fillColor;
  ctx.fill();
  ctx.strokeStyle = '#1a252f';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Head
  ctx.beginPath();
  ctx.arc(20, -3, 10, 0, Math.PI * 2);
  ctx.fillStyle = fillColor;
  ctx.fill();
  ctx.stroke();

  // Snout
  ctx.beginPath();
  ctx.moveTo(26, -7);
  ctx.lineTo(36, -3);
  ctx.lineTo(26, 1);
  ctx.closePath();
  ctx.fillStyle = fillColor;
  ctx.fill();

  // Ears
  ctx.beginPath();
  ctx.moveTo(13, -10);
  ctx.lineTo(16, -18);
  ctx.lineTo(20, -11);
  ctx.closePath();
  ctx.moveTo(20, -11);
  ctx.lineTo(24, -17);
  ctx.lineTo(26, -9);
  ctx.closePath();
  ctx.fill();

  // Eyes
  ctx.fillStyle = isDark ? '#ffcf5a' : '#e67e22';
  ctx.beginPath();
  ctx.arc(24, -6, 2, 0, Math.PI * 2);
  ctx.arc(25, -1, 2, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawBoar(ctx, boar) {
  ctx.save();
  ctx.translate(boar.x, boar.y);

  const angle = Math.atan2(boar.vy, boar.vx);
  ctx.rotate(angle);

  if (boar.hitFlash > 0) {
    ctx.fillStyle = '#e74c3c';
  } else {
    ctx.fillStyle = '#795548';
  }

  // Bulky body
  ctx.beginPath();
  ctx.ellipse(0, 0, 16, 11, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#3e2723';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Lighter snout
  ctx.fillStyle = '#a1887f';
  ctx.beginPath();
  ctx.arc(12, 0, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // White tusks
  ctx.fillStyle = '#eceff1';
  ctx.fillRect(13, -6, 4, 3);
  ctx.fillRect(13, 3, 4, 3);

  // Bramble sprigs on back
  ctx.strokeStyle = '#2c3e50';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-4, -11);
  ctx.lineTo(-2, -17);
  ctx.moveTo(2, -11);
  ctx.lineTo(5, -18);
  ctx.stroke();

  ctx.restore();
}

function drawPlayer(ctx, player, time) {
  ctx.save();
  ctx.translate(player.x, player.y);

  // Shadow
  ctx.beginPath();
  ctx.ellipse(0, 13, 17, 6, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
  ctx.fill();

  ctx.save();
  ctx.rotate(player.facing);

  // Backpack
  ctx.beginPath();
  ctx.arc(-13, 0, 7, 0, Math.PI * 2);
  ctx.fillStyle = '#8d6e63';
  ctx.fill();

  // Cloak body
  const cloakColor = player.hurtTimer > 0 ? '#ffffff' : '#117a65';
  ctx.beginPath();
  ctx.arc(0, 0, 15, 0, Math.PI * 2);
  ctx.fillStyle = cloakColor;
  ctx.fill();
  ctx.strokeStyle = '#0e6251';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Cloak shading
  ctx.save();
  ctx.beginPath();
  ctx.arc(0, 0, 15, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = 'rgba(0, 0, 0, 0.15)';
  ctx.fillRect(-15, 0, 30, 15);
  ctx.restore();

  // Scarf
  ctx.strokeStyle = '#e74c3c';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(-6, -8);
  ctx.lineTo(-6, 8);
  ctx.stroke();

  // Hood
  const hoodColor = player.hurtTimer > 0 ? '#ffffff' : '#1abc9c';
  ctx.beginPath();
  ctx.arc(3, 0, 10.5, 0, Math.PI * 2);
  ctx.fillStyle = hoodColor;
  ctx.fill();
  ctx.stroke();

  // Face
  ctx.beginPath();
  ctx.arc(6, 0, 5.5, 0, Math.PI * 2);
  ctx.fillStyle = '#f0c297';
  ctx.fill();

  // Eyes
  ctx.fillStyle = '#0b5345';
  ctx.beginPath();
  ctx.arc(9, -2.2, 1.1, 0, Math.PI * 2);
  ctx.arc(9, 2.2, 1.1, 0, Math.PI * 2);
  ctx.fill();

  // Swing arc if swingTimer > 0
  if (player.swingTimer > 0) {
    ctx.beginPath();
    ctx.arc(0, 0, 34, -0.7, 0.7);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)';
    ctx.lineWidth = 5;
    ctx.stroke();
  }

  ctx.restore();
  ctx.restore();
}

function drawBars(ctx, player, x, y) {
  const barW = 160;
  const barH = 16;
  const r = 8;

  // Background panel
  drawRoundedRect(ctx, x - 10, y - 10, barW + 55, 60, 10, 'rgba(20, 24, 33, 0.8)', '#3e4c59', 1.5);

  // Health Bar
  ctx.fillStyle = '#2c3e50';
  ctx.beginPath();
  ctx.roundRect(x + 35, y, barW, barH, r);
  ctx.fill();

  const hpRatio = Math.max(0, Math.min(1, player.health / player.maxHealth));
  ctx.fillStyle = '#c0392b';
  ctx.beginPath();
  ctx.roundRect(x + 35, y, barW * hpRatio, barH, r);
  ctx.fill();

  // Heart icon
  drawHeart(ctx, x + 16, y + 8, 8);

  // Hunger Bar
  ctx.fillStyle = '#2c3e50';
  ctx.beginPath();
  ctx.roundRect(x + 35, y + 24, barW, barH, r);
  ctx.fill();

  const hungerRatio = Math.max(0, Math.min(1, player.hunger / player.maxHunger));
  ctx.fillStyle = '#d35400';
  ctx.beginPath();
  ctx.roundRect(x + 35, y + 24, barW * hungerRatio, barH, r);
  ctx.fill();

  // Drumstick / Berry glyph
  drawBerryGlyph(ctx, x + 16, y + 32, 7);
}

function drawHeart(ctx, x, y, size) {
  ctx.save();
  ctx.fillStyle = '#e74c3c';
  ctx.beginPath();
  ctx.arc(x - size * 0.4, y - size * 0.2, size * 0.6, Math.PI, 0, false);
  ctx.arc(x + size * 0.4, y - size * 0.2, size * 0.6, Math.PI, 0, false);
  ctx.lineTo(x, y + size);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawBerryGlyph(ctx, x, y, size) {
  ctx.save();
  ctx.fillStyle = '#e67e22';
  ctx.beginPath();
  ctx.arc(x, y, size, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#c0392b';
  ctx.beginPath();
  ctx.arc(x - 2, y - 2, 2, 0, Math.PI * 2);
  ctx.arc(x + 2, y + 1, 2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawClockDial(ctx, daynight, dayNum, x, y) {
  ctx.save();

  // Background disc
  ctx.beginPath();
  ctx.arc(x, y, 26, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(20, 24, 33, 0.85)';
  ctx.fill();
  ctx.strokeStyle = '#3e4c59';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Horizon line
  ctx.strokeStyle = '#7f8c8d';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x - 18, y);
  ctx.lineTo(x + 18, y);
  ctx.stroke();

  // Sun / Moon orbiting dot based on timeOfDay
  const t = daynight ? daynight.timeOfDay : 0.25;
  const angle = t * Math.PI * 2 - Math.PI / 2;
  const dotX = x + Math.cos(angle) * 16;
  const dotY = y + Math.sin(angle) * 16;

  ctx.beginPath();
  ctx.arc(dotX, dotY, 4.5, 0, Math.PI * 2);
  ctx.fillStyle = (t > 0.23 && t < 0.77) ? '#f1c40f' : '#ecf0f1';
  ctx.fill();

  // Day text above/beside
  ctx.font = 'bold 13px sans-serif';
  ctx.fillStyle = '#f3e9d2';
  ctx.textAlign = 'right';
  ctx.fillText(`Day ${dayNum}`, x - 35, y + 4);

  ctx.restore();
}

function drawHotbar(ctx, player, selectedSlot, width, height) {
  const slots = ['wood', 'stone', 'berry', 'roastberry', 'axe', 'torch'];
  const slotSize = 48;
  const gap = 8;
  const totalW = slots.length * slotSize + (slots.length - 1) * gap;
  const startX = (width - totalW) / 2;
  const startY = height - 70;

  // Panel bg
  drawRoundedRect(ctx, startX - 12, startY - 10, totalW + 24, slotSize + 20, 12, 'rgba(20, 24, 33, 0.85)', '#3e4c59', 2);

  for (let i = 0; i < slots.length; i++) {
    const item = slots[i];
    const sx = startX + i * (slotSize + gap);
    const sy = startY;
    const isSelected = (selectedSlot === i);

    // Slot box
    drawRoundedRect(ctx, sx, sy, slotSize, slotSize, 8, isSelected ? 'rgba(52, 73, 94, 0.9)' : 'rgba(30, 39, 46, 0.8)', isSelected ? '#f1c40f' : '#485460', isSelected ? 2.5 : 1.5);

    // Number index (1-6)
    ctx.font = '10px sans-serif';
    ctx.fillStyle = '#7f8c8d';
    ctx.textAlign = 'left';
    ctx.fillText(i + 1, sx + 5, sy + 12);

    // Icon & Count/Check
    const count = player.countItem(item);
    const isUpgrade = (item === 'axe' || item === 'torch');
    const owned = isUpgrade && (item === 'axe' ? player.hasAxe : player.hasTorch);

    drawItemIcon(ctx, item, sx + slotSize / 2, sy + slotSize / 2, 16);

    if (isUpgrade) {
      if (owned) {
        ctx.font = 'bold 16px sans-serif';
        ctx.fillStyle = '#2ecc71';
        ctx.textAlign = 'right';
        ctx.fillText('✓', sx + slotSize - 6, sy + slotSize - 6);
      }
    } else {
      if (count > 0) {
        ctx.font = 'bold 12px sans-serif';
        ctx.fillStyle = '#f3e9d2';
        ctx.textAlign = 'right';
        ctx.fillText(count, sx + slotSize - 6, sy + slotSize - 6);
      }
    }
  }
}

function drawItemIcon(ctx, name, x, y, size) {
  ctx.save();
  if (name === 'wood') {
    // Log icon
    ctx.fillStyle = '#8b5a2b';
    ctx.beginPath();
    ctx.roundRect(x - size * 0.7, y - size * 0.35, size * 1.4, size * 0.7, 3);
    ctx.fill();
    ctx.strokeStyle = '#3d2314';
    ctx.lineWidth = 1;
    ctx.stroke();
  } else if (name === 'stone') {
    // Stone icon
    ctx.fillStyle = '#7f8c8d';
    ctx.beginPath();
    ctx.moveTo(x - size * 0.5, y + size * 0.4);
    ctx.lineTo(x - size * 0.3, y - size * 0.5);
    ctx.lineTo(x + size * 0.4, y - size * 0.4);
    ctx.lineTo(x + size * 0.6, y + size * 0.5);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#34495e';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  } else if (name === 'berry') {
    // Berry cluster
    ctx.fillStyle = '#27ae60';
    ctx.beginPath();
    ctx.arc(x, y, size * 0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#c0392b';
    ctx.beginPath();
    ctx.arc(x - 3, y - 2, 3, 0, Math.PI * 2);
    ctx.arc(x + 3, y + 2, 3, 0, Math.PI * 2);
    ctx.arc(x + 2, y - 3, 2.5, 0, Math.PI * 2);
    ctx.fill();
  } else if (name === 'roastberry' || name === 'roast_berry') {
    // Roast berry on stick
    ctx.strokeStyle = '#8b5a2b';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x - size * 0.7, y + size * 0.7);
    ctx.lineTo(x + size * 0.7, y - size * 0.7);
    ctx.stroke();
    ctx.fillStyle = '#a04000';
    ctx.beginPath();
    ctx.arc(x, y, size * 0.45, 0, Math.PI * 2);
    ctx.fill();
  } else if (name === 'axe') {
    // Stone Axe
    ctx.strokeStyle = '#8b5a2b';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x - size * 0.6, y + size * 0.6);
    ctx.lineTo(x + size * 0.4, y - size * 0.4);
    ctx.stroke();
    ctx.fillStyle = '#7f8c8d';
    ctx.beginPath();
    ctx.arc(x + size * 0.5, y - size * 0.5, 5, 0, Math.PI * 2);
    ctx.fill();
  } else if (name === 'torch') {
    // Torch
    ctx.strokeStyle = '#5d4037';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(x - size * 0.5, y + size * 0.7);
    ctx.lineTo(x + size * 0.3, y - size * 0.3);
    ctx.stroke();
    ctx.fillStyle = '#f39c12';
    ctx.beginPath();
    ctx.arc(x + size * 0.4, y - size * 0.4, 6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}
