// A tiny seeded random generator (xorshift32): the same seed gives the same match, which is
// what makes the screenshot scenes repeatable and the headless play-test deterministic.

export function createRandom(seed) {
  let state = (seed >>> 0) || 0x9e3779b9;
  return function random() {
    state ^= state << 13;
    state >>>= 0;
    state ^= state >> 17;
    state ^= state << 5;
    state >>>= 0;
    return state / 4294967296;
  };
}

/** Random float in [min, max) from the seeded generator. */
export function randRange(random, min, max) {
  return min + random() * (max - min);
}

/** Random integer in [min, max] inclusive from the seeded generator. */
export function randInt(random, min, max) {
  return min + Math.floor(random() * (max - min + 1));
}
