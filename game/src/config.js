export const WORLD = {
  width: 3200,
  height: 2400
};

export const DAY_LENGTH_SECONDS = 150;

export const PLAYER = {
  radius: 16,
  speed: 130,
  maxHealth: 100,
  maxHunger: 100
};

export const HUNGER_DRAIN = {
  day: 100 / 240, // per second (~0.416 per sec)
  nightMultiplier: 1.75
};

export const SURVIVAL = {
  starveDamagePerSec: 5,
  campfireRegenPerSec: 10,
  campfireRegenMinHunger: 80
};

export const GATHER_TIMES = {
  wood: 1.0,
  stone: 1.5,
  berry: 0.5
};

export const LIGHT_RADII = {
  playerBase: 70,
  torch: 260,
  campfire: 320
};

export const CONFIG = {
  WORLD,
  DAY_LENGTH_SECONDS,
  PLAYER,
  HUNGER_DRAIN,
  SURVIVAL,
  GATHER_TIMES,
  LIGHT_RADII
};
