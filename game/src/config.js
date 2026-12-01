// EMBERLINE — tuning constants. Every number the game balances on lives here,
// so a balance pass touches this file and nothing else.
export const STEP = 1 / 60;
export const FIELD = { width: 1280, height: 720 };
export const BEST_KEY = 'emberline-best';
export const LIVES = 3;

/** The lighthouse at the heart of the hollow; wisps that reach it snuff a light. */
export const LIGHTHOUSE = { x: 640, y: 360, radius: 62, glowRadius: 300 };

/** The keeper walks the ring around the lighthouse, carrying the lantern. */
export const KEEPER = {
  orbit: 118,
  minOrbit: 92,
  maxOrbit: 196,
  turnSpeed: 2.9, // radians per second around the ring
  orbitSpeed: 130, // pixels per second in and out
  radius: 15,
};

/** The lantern beam. Always on while playing; overcharge widens and triples it. */
export const BEAM = {
  length: 580,
  halfAngle: 0.105, // ~6 degrees each side
  overHalfAngle: 0.32, // ~18 degrees each side, roughly 3x wide
  burnPerSecond: 1, // burn progress per second of contact (1.0 = one hit)
  overBurnPerSecond: 3,
};

/** Overcharge heat: 1.6 s of overcharge fills the gauge, then 4 s with no beam. */
export const OVERHEAT = { chargeSeconds: 1.6, coolSeconds: 4, passiveCoolPerSecond: 0.35 };

/** Combo: kills chained inside this window raise the multiplier, capped at x9. */
export const COMBO = { windowSeconds: 2, max: 9 };

/** Scoring. The overcharge x3 is applied on top of the combo multiplier. */
export const SCORE = {
  wisp: 10,
  nearMiss: 20, // burned within NEAR_MISS_PX of the light's edge
  nearMissPx: 26,
  splitterChild: 5,
  titan: 500,
  waveClear: 25, // times the wave number just cleared
};

/** Wisp kinds. burnHits is how many beam-hits (0.15 s of contact each) it takes. */
export const WISP = {
  wisp: { radius: 14, speed: 58, burnHits: 1, score: SCORE.wisp, color: '#ff7a2f', core: '#ffd9a0' },
  weaver: { radius: 13, speed: 66, burnHits: 1, score: SCORE.wisp, color: '#2fd8c8', core: '#c8fff4', sway: 46, swaySpeed: 2.4 },
  splitter: { radius: 18, speed: 50, burnHits: 1, score: SCORE.wisp, color: '#c86bff', core: '#ecd2ff' },
  child: { radius: 9, speed: 84, burnHits: 1, score: SCORE.splitterChild, color: '#ff9a4d', core: '#ffe1b8' },
  shielded: { radius: 17, speed: 46, burnHits: 2, score: SCORE.wisp, color: '#ff5d5d', core: '#ffc2c2' },
  titan: { radius: 46, speed: 22, burnHits: 8, score: SCORE.titan, color: '#ff3d00', core: '#fff3c4' },
};

/** Waves: count grows, spawn gap shrinks, new kinds join as the waves climb. */
export const WAVE = {
  baseCount: 5,
  perWave: 2,
  spawnGapStart: 0.8,
  spawnGapMin: 0.3,
  spawnGapPerWave: 0.05,
  speedPerWave: 3.5,
  clearPause: 1.6, // seconds of calm between waves
  titanEvery: 5,
};

/** One beam-hit is this many seconds of continuous contact. */
export const HIT_SECONDS = 0.15;

/** Background ember motes drifting through the dark. */
export const MOTES = 70;

/** Screen shake and hit flash, in pixels and seconds. */
export const SHAKE = { hit: 9, burn: 2, decay: 26 };
export const FLASH = { hitSeconds: 0.45, vignetteSeconds: 0.9 };
