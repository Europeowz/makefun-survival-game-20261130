/**
 * Mulberry32 seeded RNG factory and string hash helper.
 */
export function hashSeed(str) {
  let hash = 0;
  if (typeof str !== 'string' || str.length === 0) return 12345;
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = (hash << 5) - hash + char;
    hash |= 0; // Convert to 32bit integer
  }
  return Math.abs(hash) || 12345;
}

export function createRng(seedInput) {
  let seed = typeof seedInput === 'string' ? hashSeed(seedInput) : (seedInput ?? Math.floor(Math.random() * 2147483647));
  
  function next() {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  return {
    next,
    range(min, max) {
      return min + next() * (max - min);
    },
    int(min, max) {
      return Math.floor(min + next() * (max - min + 1));
    },
    pick(array) {
      if (!array || array.length === 0) return undefined;
      return array[Math.floor(next() * array.length)];
    },
    chance(p) {
      return next() < p;
    }
  };
}
