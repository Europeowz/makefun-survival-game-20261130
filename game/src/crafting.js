import { LIGHT_RADII } from './config.js';

export const RECIPES = [
  {
    id: 'campfire',
    name: 'Campfire',
    costs: { wood: 5, stone: 3 },
    kind: 'building',
    blurb: 'Provides warmth, light, and cooking.'
  },
  {
    id: 'wall',
    name: 'Wooden Wall',
    costs: { wood: 2 },
    kind: 'building',
    blurb: 'Blocks movement of enemies and player.'
  },
  {
    id: 'axe',
    name: 'Stone Axe',
    costs: { wood: 3, stone: 2 },
    kind: 'upgrade',
    blurb: 'Faster gathering for wood and stone.'
  },
  {
    id: 'torch',
    name: 'Torch',
    costs: { wood: 3 },
    kind: 'upgrade',
    blurb: 'Lights the dark and scares wolves.'
  }
];

export function canAfford(player, recipe) {
  if (!player || !recipe || !recipe.costs) return false;
  for (const [item, count] of Object.entries(recipe.costs)) {
    if (player.countItem(item) < count) {
      return false;
    }
  }
  return true;
}

export function applyRecipe(player, recipe) {
  if (!canAfford(player, recipe)) return false;
  for (const [item, count] of Object.entries(recipe.costs)) {
    player.removeItem(item, count);
  }
  if (recipe.kind === 'upgrade') {
    player.addItem(recipe.id, 1);
  }
  return true;
}

export class Buildings {
  constructor() {
    this.campfires = []; // [{ x, y, lit: true }]
    this.walls = [];     // [{ x, y, hp, maxHp }]
  }

  placeCampfire(x, y) {
    this.campfires.push({ x, y, lit: true });
  }

  placeWall(x, y) {
    this.walls.push({ x, y, hp: 50, maxHp: 50 });
  }

  isBlocked(x, y, r) {
    // Walls block movement for player and creatures; campfires do not.
    const wallRadius = 18;
    for (const wall of this.walls) {
      if (wall.hp <= 0) continue;
      const dx = wall.x - x;
      const dy = wall.y - y;
      const minDist = r + wallRadius;
      if ((dx * dx + dy * dy) < minDist * minDist) {
        return true;
      }
    }
    return false;
  }

  nearLitCampfire(x, y, r = 0) {
    const campfireRadius = LIGHT_RADII.campfire || 320;
    for (const cf of this.campfires) {
      if (!cf.lit) continue;
      const dx = cf.x - x;
      const dy = cf.y - y;
      const dist = Math.hypot(dx, dy);
      if (dist <= campfireRadius + r) {
        return true;
      }
    }
    return false;
  }

  cookAt(player) {
    // If the player is near a lit campfire and has 'berry', convert up to 3 berries into 'roastberry' items, return count cooked.
    if (!this.nearLitCampfire(player.x, player.y, player.radius)) return 0;
    const berryCount = player.countItem('berry');
    if (berryCount <= 0) return 0;
    const toCook = Math.min(3, berryCount);
    if (toCook > 0) {
      if (player.removeItem('berry', toCook)) {
        player.addItem('roastberry', toCook);
        return toCook;
      }
    }
    return 0;
  }

  update(dt) {
    // Optional periodic updates for buildings
  }
}
