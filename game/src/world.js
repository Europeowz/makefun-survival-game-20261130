import { createRng } from './random.js';

export const RESOURCE_FOR_KIND = {
  tree: 'wood',
  rock: 'stone',
  bush: 'berry'
};

export class World {
  constructor(seed = 'emberfall-wilds-seed') {
    const rng = createRng(seed);
    this.width = 3200;
    this.height = 2400;

    this.pond = {
      x: rng.range(1200, 2000),
      y: rng.range(900, 1500),
      rx: rng.range(250, 400),
      ry: rng.range(180, 280)
    };

    this.nodes = [];
    this._generateNodes(rng);
  }

  _generateNodes(rng) {
    let idCounter = 1;

    const isValidPosition = (x, y, r) => {
      if (this.isInPond(x, y, r + 20)) return false;
      if (x < 100 || x > this.width - 100 || y < 100 || y > this.height - 100) return false;
      return true;
    };

    // Trees (~130)
    let treesCreated = 0;
    let attempts = 0;
    while (treesCreated < 130 && attempts < 2000) {
      attempts++;
      const x = rng.range(150, this.width - 150);
      const y = rng.range(150, this.height - 150);
      const radius = 24;
      if (isValidPosition(x, y, radius)) {
        this.nodes.push({
          id: idCounter++,
          kind: 'tree',
          x,
          y,
          radius,
          amount: 3,
          maxAmount: 3,
          respawnTimer: 0
        });
        treesCreated++;
      }
    }

    // Rocks (~60)
    let rocksCreated = 0;
    attempts = 0;
    while (rocksCreated < 60 && attempts < 1500) {
      attempts++;
      const x = rng.range(150, this.width - 150);
      const y = rng.range(150, this.height - 150);
      const radius = 20;
      if (isValidPosition(x, y, radius)) {
        this.nodes.push({
          id: idCounter++,
          kind: 'rock',
          x,
          y,
          radius,
          amount: 3,
          maxAmount: 3,
          respawnTimer: 0
        });
        rocksCreated++;
      }
    }

    // Berry Bushes (~45)
    let bushesCreated = 0;
    attempts = 0;
    while (bushesCreated < 45 && attempts < 1500) {
      attempts++;
      const x = rng.range(150, this.width - 150);
      const y = rng.range(150, this.height - 150);
      const radius = 16;
      if (isValidPosition(x, y, radius)) {
        this.nodes.push({
          id: idCounter++,
          kind: 'bush',
          x,
          y,
          radius,
          amount: 2,
          maxAmount: 2,
          respawnTimer: 0
        });
        bushesCreated++;
      }
    }
  }

  isInPond(x, y, padding = 0) {
    const dx = x - this.pond.x;
    const dy = y - this.pond.y;
    const rx = this.pond.rx + padding;
    const ry = this.pond.ry + padding;
    return (dx * dx) / (rx * rx) + (dy * dy) / (ry * ry) <= 1;
  }

  nodesNear(x, y, r) {
    return this.nodes.filter(node => {
      const dx = node.x - x;
      const dy = node.y - y;
      return (dx * dx + dy * dy) <= (r + node.radius) * (r + node.radius);
    });
  }

  gather(node) {
    if (!node || node.amount <= 0) return null;
    node.amount -= 1;
    if (node.amount <= 0) {
      node.respawnTimer = node.kind === 'bush' ? 30 : 50;
    }
    return RESOURCE_FOR_KIND[node.kind] || null;
  }

  update(dt) {
    for (const node of this.nodes) {
      if (node.amount <= 0 && node.respawnTimer > 0) {
        node.respawnTimer -= dt;
        if (node.respawnTimer <= 0) {
          node.amount = node.maxAmount;
          node.respawnTimer = 0;
        }
      }
    }
  }
}
