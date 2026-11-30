// A small seeded random generator (mulberry32). Every draw stays
// unsigned: the xor steps of a 32-bit hash can go negative, and a
// negative draw once spawned trees off the map and fed NaN into the
// painter, so each step is coerced with >>> 0.

export function createRandom(seed) {
  let state = (seed >>> 0) || 0x9e3779b9;
  return {
    next() {
      state = (state + 0x6d2b79f5) >>> 0;
      let t = state;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    },
    range(min, max) {
      return min + this.next() * (max - min);
    },
    /** True with probability p (0..1): one call for every coin flip. */
    chance(p) {
      return this.next() < p;
    },
    int(min, max) {
      return Math.floor(this.range(min, max + 1));
    },
    pick(list) {
      return list[Math.floor(this.next() * list.length)];
    },
    /** Restart this same generator at a new seed, keeping its identity. */
    reseed(seed) {
      state = (seed >>> 0) || 0x9e3779b9;
    },
  };
}
