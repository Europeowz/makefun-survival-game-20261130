import { PLAYER, HUNGER_DRAIN, SURVIVAL } from './config.js';

export class Player {
  constructor(x, y) {
    this.x = x;
    this.y = y;
    this.vx = 0;
    this.vy = 0;
    this.radius = PLAYER.radius;
    this.speed = PLAYER.speed;
    this.maxHealth = PLAYER.maxHealth;
    this.health = this.maxHealth;
    this.maxHunger = PLAYER.maxHunger;
    this.hunger = this.maxHunger;
    this.facing = 0;
    this.alive = true;
    this.swingTimer = 0;
    this.hurtTimer = 0;

    this.inventory = new Map();
  }

  addItem(name, n = 1) {
    const current = this.inventory.get(name) || 0;
    this.inventory.set(name, current + n);
  }

  removeItem(name, n = 1) {
    const current = this.inventory.get(name) || 0;
    if (current < n) return false;
    const updated = current - n;
    if (updated <= 0) {
      this.inventory.delete(name);
    } else {
      this.inventory.set(name, updated);
    }
    return true;
  }

  countItem(name) {
    return this.inventory.get(name) || 0;
  }

  get hasAxe() {
    return this.countItem('axe') > 0 || this.countItem('stone_axe') > 0;
  }

  get hasTorch() {
    return this.countItem('torch') > 0;
  }

  update(dt, moveX, moveY, world) {
    if (!this.alive) return;

    if (this.swingTimer > 0) {
      this.swingTimer -= dt;
    }
    if (this.hurtTimer > 0) {
      this.hurtTimer -= dt;
    }

    let len = Math.hypot(moveX, moveY);
    if (len > 0) {
      moveX /= len;
      moveY /= len;
      this.facing = Math.atan2(moveY, moveX);
    }

    let currentSpeed = this.speed;

    if (world && world.isInPond(this.x, this.y)) {
      currentSpeed *= 0.55;
    }

    this.vx = moveX * currentSpeed;
    this.vy = moveY * currentSpeed;

    this.x += this.vx * dt;
    this.y += this.vy * dt;

    if (world) {
      const margin = this.radius;
      this.x = Math.max(margin, Math.min(world.width - margin, this.x));
      this.y = Math.max(margin, Math.min(world.height - margin, this.y));
    }
  }

  eatBestFood() {
    if (this.countItem('roastberry') > 0) {
      if (this.removeItem('roastberry', 1)) {
        this.hunger = Math.min(this.maxHunger, this.hunger + 45);
        return 'roastberry';
      }
    }
    if (this.countItem('berry') > 0) {
      if (this.removeItem('berry', 1)) {
        this.hunger = Math.min(this.maxHunger, this.hunger + 18);
        return 'berry';
      }
    }
    return null;
  }

  takeDamage(n) {
    if (!this.alive) return;
    this.health = Math.max(0, this.health - n);
    this.hurtTimer = 0.3;
    if (this.health <= 0) {
      this.alive = false;
    }
  }

  updateNeeds(dt, isNight = false, nearLitCampfire = false) {
    if (!this.alive) return;

    let drainRate = HUNGER_DRAIN.day;
    if (isNight) {
      drainRate *= HUNGER_DRAIN.nightMultiplier;
    }
    this.hunger = Math.max(0, this.hunger - drainRate * dt);

    if (this.hunger <= 0) {
      this.takeDamage(SURVIVAL.starveDamagePerSec * dt);
    }

    if (nearLitCampfire && this.hunger >= SURVIVAL.campfireRegenMinHunger && this.health < this.maxHealth) {
      this.health = Math.min(this.maxHealth, this.health + SURVIVAL.campfireRegenPerSec * dt);
    }
  }
}
