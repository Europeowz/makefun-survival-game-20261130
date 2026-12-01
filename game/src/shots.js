import { RECIPES } from './crafting.js';

export function stageShot(name, game, step) {
  const { world, player, buildings, creatures, daynight } = game;

  if (name === 'cover') {
    daynight.day = 2;
    daynight.setTime(0.78); // Dusk
    player.x = 1600;
    player.y = 1200;
    buildings.placeCampfire(1640, 1200);
    buildings.placeWall(1640, 1168);
    buildings.placeWall(1640, 1232);
    player.addItem('wood', 8);
    player.addItem('stone', 4);
    player.addItem('berry', 3);
    player.addItem('roastberry', 2);
    player.addItem('torch', 1);
    player.health = 72;
    player.hunger = 58;

    creatures.wolves.push({
      kind: 'wolf',
      x: 1640 + 225,
      y: 1200,
      vx: 0,
      vy: 0,
      hp: 30,
      maxHp: 30,
      radius: 14,
      speed: 110,
      state: 'circling',
      cooldowns: { bite: 0 },
      hitFlash: 0
    });

    step(3.0);
  } else if (name === 'gather') {
    daynight.setTime(0.5); // Midday
    const tree = world.nodes.find(n => n.kind === 'tree' && n.amount > 0) || world.nodes[0];
    if (tree) {
      player.x = tree.x - 36;
      player.y = tree.y;
      player.facing = 0;
    }
    player.addItem('wood', 6);
    player.addItem('berry', 2);

    step(2.5, (g) => {
      if (game.helpers && game.helpers.interactAt && tree) {
        game.helpers.interactAt(g, tree);
      } else {
        player.swingTimer = 0.2;
      }
    });
  } else if (name === 'craft') {
    daynight.setTime(0.4); // Morning
    player.x = 1600;
    player.y = 1200;
    buildings.placeCampfire(1630, 1200);
    buildings.placeWall(1630, 1170);
    player.addItem('wood', 9);
    player.addItem('stone', 5);
    player.addItem('berry', 2);
    game.craftOpen = true;

    step(0.5);
  } else if (name === 'night') {
    daynight.day = 3;
    daynight.setTime(0.02); // Deep night
    player.x = 1600;
    player.y = 1200;
    buildings.placeCampfire(1656, 1214);
    player.health = 46;
    player.hunger = 33;
    player.addItem('wood', 3);
    player.addItem('roastberry', 1);

    creatures.wolves.push({
      kind: 'wolf',
      x: 1600 + 350,
      y: 1200 - 100,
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
    creatures.wolves.push({
      kind: 'wolf',
      x: 1600 + 350,
      y: 1200 + 100,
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

    step(2.0);
  }
}
