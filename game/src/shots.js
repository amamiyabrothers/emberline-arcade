// The screenshot scenes behind ?shot=play|titan|overcharge|end. Each one plays the
// real rules forward from a fresh world with a fixed seed, steered by a simple
// autopilot (stand between the light and the nearest threat, keep the beam on it),
// so the frame is what a short game really looks like and the same seed always
// gives the same frame. No Math.random anywhere: staging is deterministic.
import { FIELD, LIGHTHOUSE, STEP } from './config.js';
import { EVENT_BURN, EVENT_OVER, KIND_TITAN } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY } from './render.js';

const PLAY_LIMIT_SECONDS = 90;
const TITAN_LIMIT_SECONDS = 240;
const OVERCHARGE_LIMIT_SECONDS = 120;
const END_LIMIT_SECONDS = 600;

/** The wisp to burn next: the titan when one is out, else the closest to the light.
 *  Only wisps inside `engageDist` count: the pilot waits for threats to come
 *  close before burning them, so the field stays busy instead of empty. */
function pickTarget(state, preferTitan, engageDist) {
  let target = null;
  let targetDist = Infinity;
  for (const wisp of state.wisps) {
    if (wisp.ambient) continue;
    const dist = Math.hypot(wisp.x - LIGHTHOUSE.x, wisp.y - LIGHTHOUSE.y);
    if (dist > engageDist) continue;
    if (preferTitan && wisp.kind === KIND_TITAN) return wisp;
    if (dist < targetDist) {
      targetDist = dist;
      target = wisp;
    }
  }
  return target;
}

function liveWisps(state) {
  return state.wisps.filter((wisp) => !wisp.ambient).length;
}

/** Stand between the light and the target, aim a touch ahead of it. With no
 *  target in range, park the beam up-field and wait — the wisps come to us. */
function autopilot(state, { preferTitan = false, overcharge = false, engageDist = Infinity } = {}) {
  const target = pickTarget(state, preferTitan, engageDist);
  const keeper = state.keeper;
  if (!target) {
    const kx = LIGHTHOUSE.x + Math.cos(keeper.angle) * keeper.orbit;
    const ky = LIGHTHOUSE.y + Math.sin(keeper.angle) * keeper.orbit;
    return { ring: 0, orbit: 0, dragAngle: null, aimX: kx, aimY: ky - 500, overcharge: false };
  }
  const toTarget = Math.atan2(target.y - LIGHTHOUSE.y, target.x - LIGHTHOUSE.x);
  let diff = toTarget - keeper.angle;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  const ring = diff > 0.06 ? 1 : diff < -0.06 ? -1 : 0;
  // Lead the wisp slightly along its run at the light.
  const dist = Math.hypot(LIGHTHOUSE.x - target.x, LIGHTHOUSE.y - target.y) || 1;
  const lead = 0.12 * target.speed;
  const aimX = target.x + ((LIGHTHOUSE.x - target.x) / dist) * lead;
  const aimY = target.y + ((LIGHTHOUSE.y - target.y) / dist) * lead;
  return { ring, orbit: 0, dragAngle: null, aimX, aimY, overcharge: Boolean(overcharge) };
}

/** Idle pilot: beam parked straight up, keeper still — the light is left open. */
function idlePilot(state) {
  const kx = LIGHTHOUSE.x + Math.cos(state.keeper.angle) * state.keeper.orbit;
  const ky = LIGHTHOUSE.y + Math.sin(state.keeper.angle) * state.keeper.orbit;
  return { ring: 0, orbit: 0, dragAngle: null, aimX: kx, aimY: ky - 500, overcharge: false };
}

function stagePlay(world) {
  for (let i = 0; i < PLAY_LIMIT_SECONDS / STEP; i += 1) {
    const events = world.step(STEP, autopilot(world.state, { engageDist: 430 }), false);
    if (events & EVENT_OVER) break;
    const state = world.state;
    // Mid-wave-3, mid-fight: a real combo chaining, several wisps on screen.
    if (state.wave === 3 && state.combo >= 6 && liveWisps(state) >= 3) {
      return { screen: SCREEN_PLAY, best: state.score };
    }
  }
  return { screen: SCREEN_PLAY, best: world.state.score };
}

function stageTitan(world) {
  for (let i = 0; i < TITAN_LIMIT_SECONDS / STEP; i += 1) {
    const events = world.step(STEP, autopilot(world.state, { preferTitan: true, engageDist: 420 }), false);
    if (events & EVENT_OVER) break;
    const state = world.state;
    const titan = state.wisps.find((wisp) => wisp.kind === KIND_TITAN);
    if (state.wave >= 5 && titan && titan.hitsLeft < 8 && liveWisps(state) >= 2) {
      return { screen: SCREEN_PLAY, best: state.score };
    }
  }
  return { screen: SCREEN_PLAY, best: world.state.score };
}

function stageOvercharge(world) {
  for (let i = 0; i < OVERCHARGE_LIMIT_SECONDS / STEP; i += 1) {
    const state = world.state;
    const inRange = state.wisps.filter((wisp) => !wisp.ambient
      && Math.hypot(wisp.x - LIGHTHOUSE.x, wisp.y - LIGHTHOUSE.y) < 380).length;
    const armed = state.wave >= 3 && state.combo >= 4 && liveWisps(state) >= 3 && inRange >= 2;
    if (armed) {
      // Hold the overcharge open until it burns something mid-chain: the wide,
      // white-hot beam and the big combo are the shot. If the heat runs out
      // first, let it cool and re-arm later instead of taking an empty frame.
      let spent = false;
      for (let j = 0; j < 120 && !spent; j += 1) {
        const events = world.step(STEP, autopilot(world.state, { overcharge: true, engageDist: 380 }), false);
        const held = world.state;
        if ((events & EVENT_BURN) && held.beam.overcharging && held.combo >= 4) {
          return { screen: SCREEN_PLAY, best: held.score };
        }
        if (held.beam.overheated) spent = true;
      }
    }
    const events = world.step(STEP, autopilot(state, { engageDist: 380 }), false);
    if (events & EVENT_OVER) break;
  }
  return { screen: SCREEN_PLAY, best: world.state.score };
}

function stageEnd(world) {
  // Play well enough to earn a real score, then leave the light undefended.
  let defending = true;
  for (let i = 0; i < END_LIMIT_SECONDS / STEP; i += 1) {
    if (defending && world.state.score >= 150) defending = false;
    const pilot = defending ? autopilot(world.state, {}) : idlePilot(world.state);
    const events = world.step(STEP, pilot, false);
    if (events & EVENT_OVER) break;
  }
  return { screen: SCREEN_OVER, best: world.state.score };
}

/**
 * Set `world` to the named scene (play, titan, overcharge or end; any other name
 * is play) and return the screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  world.reset('game');
  if (name === 'titan') return stageTitan(world);
  if (name === 'overcharge') return stageOvercharge(world);
  if (name === 'end') return stageEnd(world);
  return stagePlay(world);
}
