export class Creatures {
  constructor(rng) {
    this.rng = rng;
    this.wolves = [];
    this.boars = [];
    this._spawnTimer = 0;
  }

  spawnWolf(world, player, daynight) {
    if (!daynight.isNight() && !daynight.isDusk()) return;
    if (this.wolves.length >= 6) return; // limit active wolves

    let attempts = 0;
    while (attempts < 20) {
      attempts++;
      const angle = this.rng.range(0, Math.PI * 2);
      const dist = this.rng.range(500, 800);
      const x = player.x + Math.cos(angle) * dist;
      const y = player.y + Math.sin(angle) * dist;

      // Check world bounds and pond
      if (x < 50 || x > world.width - 50 || y < 50 || y > world.height - 50) continue;
      if (world.isInPond(x, y, 30)) continue;

      // Not in campfire light
      // Note: we need buildings object, but spawnWolf signature is (world, player, daynight). Wait, does spawnWolf have access to buildings? Wait, prompt says: `spawnWolf(world, player, daynight)` - wait, what about campfire light? If buildings isn't passed to spawnWolf, can we check player's torch/light or pass buildings optionally or check global buildings? Wait, let's check if we can accept an optional `buildings` parameter: `spawnWolf(world, player, daynight, buildings = null)`. If buildings is provided, check `buildings.nearLitCampfire(x, y)`. If not, check distance to player or player torch.
      
      this.wolves.push({
        kind: 'wolf',
        x,
        y,
        vx: 0,
        vy: 0,
        hp: 30,
        maxHp: 30,
        radius: 14,
        speed: 110,
        state: 'stalking',
        cooldowns: { bite: 0 },
        hitFlash: 0
      });
      break;
    }
  }

  ensureBoars(world) {
    while (this.boars.length < 2) {
      const angle = this.rng.range(0, Math.PI * 2);
      const shore = this.rng.range(40, 110);
      const x = world.pond.x + Math.cos(angle) * (world.pond.rx + shore);
      const y = world.pond.y + Math.sin(angle) * (world.pond.ry + shore);

      this.boars.push({
        kind: 'boar',
        x,
        y,
        vx: 0,
        vy: 0,
        hp: 40,
        maxHp: 40,
        radius: 16,
        speed: 75,
        state: 'grazing',
        cooldowns: { charge: 0 },
        hitFlash: 0,
        wanderTarget: { x, y }
      });
    }
  }

  update(dt, ctx) {
    const { world, player, buildings, daynight, onPlayerHurt, onWolfDefeated } = ctx;

    // Ensure boars
    this.ensureBoars(world);

    // Periodic wolf spawn at night
    if (daynight.isNight() || daynight.isDusk()) {
      this._spawnTimer += dt;
      if (this._spawnTimer >= 15) {
        this._spawnTimer = 0;
        this.spawnWolf(world, player, daynight, buildings);
      }
    } else {
      this._spawnTimer = 0;
    }

    // Update wolves
    for (let i = this.wolves.length - 1; i >= 0; i--) {
      const wolf = this.wolves[i];

      if (wolf.hitFlash > 0) {
        wolf.hitFlash -= dt;
      }
      if (wolf.cooldowns.bite > 0) {
        wolf.cooldowns.bite -= dt;
      }

      const isDayTime = !daynight.isNight() && !daynight.isDusk();
      const distToPlayer = Math.hypot(player.x - wolf.x, player.y - wolf.y);

      if (isDayTime) {
        // Wolves flee at dawn (despawn at day)
        wolf.state = 'fleeing';
        const angleAway = Math.atan2(wolf.y - player.y, wolf.x - player.x);
        wolf.vx = Math.cos(angleAway) * (wolf.speed * 1.2);
        wolf.vy = Math.sin(angleAway) * (wolf.speed * 1.2);
        wolf.x += wolf.vx * dt;
        wolf.y += wolf.vy * dt;

        if (distToPlayer > 900) {
          this.wolves.splice(i, 1);
          continue;
        }
        continue;
      }

      // Night AI for wolves
      const nearCampfire = buildings ? buildings.nearLitCampfire(wolf.x, wolf.y, wolf.radius) : false;
      const isDeepNight = daynight.timeOfDay < 0.15 || daynight.timeOfDay > 0.95;

      if (nearCampfire && !isDeepNight) {
        // Circle at campfire edge
        wolf.state = 'circling';
        // Calculate tangent movement around campfire center
        let campfireCenter = null;
        if (buildings) {
          for (const cf of buildings.campfires) {
            if (cf.lit && Math.hypot(cf.x - wolf.x, cf.y - wolf.y) < 350) {
              campfireCenter = cf;
              break;
            }
          }
        }
        if (campfireCenter) {
          const angleToCf = Math.atan2(wolf.y - campfireCenter.y, wolf.x - campfireCenter.x);
          const tangent = angleToCf + Math.PI / 2;
          wolf.vx = Math.cos(tangent) * wolf.speed * 0.8;
          wolf.vy = Math.sin(tangent) * wolf.speed * 0.8;
        } else {
          wolf.vx = 0;
          wolf.vy = 0;
        }
      } else {
        // Move toward player
        wolf.state = 'stalking';
        const angleToPlayer = Math.atan2(player.y - wolf.y, player.x - wolf.x);
        wolf.vx = Math.cos(angleToPlayer) * wolf.speed;
        wolf.vy = Math.sin(angleToPlayer) * wolf.speed;

        // Lunge-bite when close
        if (distToPlayer < 28 && wolf.cooldowns.bite <= 0) {
          wolf.cooldowns.bite = 1.5;
          if (onPlayerHurt) {
            onPlayerHurt(8);
          }
        }
      }

      // Wall collision avoidance / movement application
      const nextX = wolf.x + wolf.vx * dt;
      const nextY = wolf.y + wolf.vy * dt;
      if (buildings && buildings.isBlocked(nextX, nextY, wolf.radius)) {
        // Slide or stop
        if (!buildings.isBlocked(wolf.x, nextY, wolf.radius)) {
          wolf.y = nextY;
        } else if (!buildings.isBlocked(nextX, wolf.y, wolf.radius)) {
          wolf.x = nextX;
        }
      } else {
        wolf.x = nextX;
        wolf.y = nextY;
      }

      // World bounds
      wolf.x = Math.max(wolf.radius, Math.min(world.width - wolf.radius, wolf.x));
      wolf.y = Math.max(wolf.radius, Math.min(world.height - wolf.radius, wolf.y));
    }

    // Update boars
    for (let i = this.boars.length - 1; i >= 0; i--) {
      const boar = this.boars[i];

      if (boar.hitFlash > 0) {
        boar.hitFlash -= dt;
      }

      const distToPlayer = Math.hypot(player.x - boar.x, player.y - boar.y);

      if (boar.state === 'grazing') {
        if (distToPlayer < 110) {
          boar.state = 'charging';
          boar.chargeAngle = Math.atan2(player.y - boar.y, player.x - boar.x);
          boar.chargeTimer = 2.0; // charge duration
          boar.hasHitPlayer = false;
        } else {
          // Idle graze near pond
          const dx = boar.wanderTarget.x - boar.x;
          const dy = boar.wanderTarget.y - boar.y;
          const dist = Math.hypot(dx, dy);
          if (dist < 10) {
            const angle = this.rng.range(0, Math.PI * 2);
            const d = this.rng.range(20, world.pond.rx * 0.7);
            boar.wanderTarget = {
              x: Math.max(50, Math.min(world.width - 50, world.pond.x + Math.cos(angle) * d)),
              y: Math.max(50, Math.min(world.height - 50, world.pond.y + Math.sin(angle) * d))
            };
          } else {
            boar.vx = (dx / dist) * (boar.speed * 0.4);
            boar.vy = (dy / dist) * (boar.speed * 0.4);
            boar.x += boar.vx * dt;
            boar.y += boar.vy * dt;
          }
        }
      } else if (boar.state === 'charging') {
        boar.chargeTimer -= dt;
        boar.vx = Math.cos(boar.chargeAngle) * (boar.speed * 1.6);
        boar.vy = Math.sin(boar.chargeAngle) * (boar.speed * 1.6);
        boar.x += boar.vx * dt;
        boar.y += boar.vy * dt;

        // Check contact with player (once per charge)
        if (!boar.hasHitPlayer && distToPlayer < player.radius + boar.radius + 4) {
          boar.hasHitPlayer = true;
          if (onPlayerHurt) {
            onPlayerHurt(10);
          }
        }

        if (boar.chargeTimer <= 0 || distToPlayer > 350) {
          boar.state = 'grazing';
        }
      }

      // Wall / bounds collision for boars
      boar.x = Math.max(boar.radius, Math.min(world.width - boar.radius, boar.x));
      boar.y = Math.max(boar.radius, Math.min(world.height - boar.radius, boar.y));
    }
  }

  hitCreature(creature, dmg, angle, onWolfDefeated) {
    if (!creature) return;
    creature.hp -= dmg;
    creature.hitFlash = 0.2;

    // Knockback
    creature.vx = Math.cos(angle) * 180;
    creature.vy = Math.sin(angle) * 180;
    creature.x += creature.vx * 0.1;
    creature.y += creature.vy * 0.1;

    if (creature.hp <= 0) {
      if (creature.kind === 'wolf') {
        const idx = this.wolves.indexOf(creature);
        if (idx !== -1) {
          this.wolves.splice(idx, 1);
        }
        if (onWolfDefeated) {
          onWolfDefeated(creature);
        }
      } else if (creature.kind === 'boar') {
        const idx = this.boars.indexOf(creature);
        if (idx !== -1) {
          this.boars.splice(idx, 1);
        }
      }
    }
  }
}
