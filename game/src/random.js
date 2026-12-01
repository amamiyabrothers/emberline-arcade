// Seeded RNG (mulberry32). The whole game runs off this one stream, so a seed
// always replays the same hollow: same spawn points, same drift, same waves.
// Math.random is used nowhere in the game except to pick the default seed.
export function createRandom(seed) {
  // Normalise the seed to a 32-bit unsigned integer first: a fractional or
  // negative seed still gives a stable, repeatable stream.
  let a = Math.floor(Number(seed) || 0) >>> 0;
  return {
    seed,
    next() {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    },
    range(min, max) {
      return min + this.next() * (max - min);
    },
    int(min, max) {
      return Math.floor(this.range(min, max + 1));
    },
    pick(list) {
      return list[Math.floor(this.next() * list.length)];
    },
    angle() {
      return this.next() * Math.PI * 2;
    },
  };
}
