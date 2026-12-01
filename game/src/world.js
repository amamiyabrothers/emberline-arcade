// World state: the keeper, the lighthouse, the wisps, the waves, the scoring.
// One job: advance the hollow one fixed step at a time and report what happened.
// Nothing here touches the canvas, the keyboard, or the network.
import {
  BEAM, COMBO, FIELD, HIT_SECONDS, KEEPER, LIGHTHOUSE, LIVES, MOTES,
  OVERHEAT, SCORE, SHAKE, FLASH, STEP, WAVE, WISP,
} from './config.js';

export const EVENT_BURN = 1;
export const EVENT_HIT = 2;
export const EVENT_OVER = 4;
export const EVENT_WAVE_CLEAR = 8;
export const EVENT_OVERCHARGE = 16;
export const EVENT_OVERHEAT = 32;
export const EVENT_TITAN = 64;

export const KIND_WISP = 'wisp';
export const KIND_WEAVER = 'weaver';
export const KIND_SPLITTER = 'splitter';
export const KIND_CHILD = 'child';
export const KIND_SHIELDED = 'shielded';
export const KIND_TITAN = 'titan';

/** The wave's roster: more wisps every wave, new kinds as the waves climb. */
function buildWaveRoster(wave, rng) {
  const count = Math.min(WAVE.baseCount + WAVE.perWave * wave, 34);
  const roster = [];
  if (wave % WAVE.titanEvery === 0) roster.push(KIND_TITAN);
  while (roster.length < count) {
    const roll = rng.next();
    if (wave >= 4 && roll < 0.14) roster.push(KIND_SHIELDED);
    else if (wave >= 3 && roll < 0.30) roster.push(KIND_SPLITTER);
    else if (wave >= 2 && roll < 0.56) roster.push(KIND_WEAVER);
    else roster.push(KIND_WISP);
  }
  return roster;
}

function makeWisp(kind, rng, wave) {
  const def = WISP[kind];
  // Spawn on the field's edge, just inside the frame: every threat is visible
  // from the moment it arrives, and the keeper can answer it at once.
  const edge = rng.int(0, 3);
  const m = 30;
  let x;
  let y;
  if (edge === 0) { x = rng.range(m, FIELD.width - m); y = m; }
  else if (edge === 1) { x = rng.range(m, FIELD.width - m); y = FIELD.height - m; }
  else if (edge === 2) { x = m; y = rng.range(m, FIELD.height - m); }
  else { x = FIELD.width - m; y = rng.range(m, FIELD.height - m); }
  return {
    kind,
    x,
    y,
    radius: def.radius,
    speed: def.speed + WAVE.speedPerWave * wave + rng.range(-4, 4),
    hitsLeft: def.burnHits,
    burn: 0, // seconds of beam contact banked toward the next hit
    swayPhase: rng.range(0, Math.PI * 2),
    kickX: 0,
    kickY: 0,
    trail: [],
    ambient: false,
    born: 0,
  };
}

function makeMotes(rng) {
  const motes = [];
  for (let i = 0; i < MOTES; i += 1) {
    motes.push({
      x: rng.range(0, FIELD.width),
      y: rng.range(0, FIELD.height),
      radius: rng.range(0.8, 2.6),
      drift: rng.range(4, 14),
      phase: rng.range(0, Math.PI * 2),
      warm: rng.next() < 0.6,
    });
  }
  return motes;
}

function burst(state, x, y, color, count, speed) {
  for (let i = 0; i < count; i += 1) {
    const angle = (i / count) * Math.PI * 2 + state.time;
    const v = speed * (0.4 + ((i * 37) % 10) / 14);
    state.particles.push({
      kind: 'ember', x, y,
      vx: Math.cos(angle) * v, vy: Math.sin(angle) * v,
      life: 0.55, maxLife: 0.55, size: 2 + ((i * 13) % 4), color,
    });
  }
  if (state.particles.length > 420) state.particles.splice(0, state.particles.length - 420);
}

export function createWorld(rng) {
  const state = {
    time: 0,
    score: 0,
    lives: LIVES,
    wave: 1,
    combo: 1,
    comboTimer: 0,
    bestCombo: 1,
    keeper: { angle: -Math.PI / 2, orbit: KEEPER.orbit },
    aim: { x: FIELD.width / 2, y: 120 },
    beam: { angle: -Math.PI / 2, halfAngle: BEAM.halfAngle, length: BEAM.length, active: true, overcharging: false, overheated: false, heat: 0, overTimer: 0 },
    wisps: [],
    particles: [],
    motes: makeMotes(rng),
    spawnQueue: [],
    spawnTimer: 0,
    betweenWaves: 0,
    waveBanner: 0,
    waveBannerText: '',
    shake: 0,
    flash: 0,
    vignette: 0,
    over: false,
    stats: { kills: 0, wavesCleared: 0, nearMisses: 0, titansBurned: 0 },
  };

  function keeperPosition() {
    return {
      x: LIGHTHOUSE.x + Math.cos(state.keeper.angle) * state.keeper.orbit,
      y: LIGHTHOUSE.y + Math.sin(state.keeper.angle) * state.keeper.orbit,
    };
  }

  function startWave() {
    state.spawnQueue = buildWaveRoster(state.wave, rng);
    state.spawnTimer = 0.9;
  }

  function reset(mode) {
    state.time = 0;
    state.score = 0;
    state.lives = LIVES;
    state.wave = 1;
    state.combo = 1;
    state.comboTimer = 0;
    state.bestCombo = 1;
    state.keeper = { angle: -Math.PI / 2, orbit: KEEPER.orbit };
    state.aim = { x: FIELD.width / 2, y: 120 };
    state.beam = { angle: -Math.PI / 2, halfAngle: BEAM.halfAngle, length: BEAM.length, active: true, overcharging: false, overheated: false, heat: 0, overTimer: 0 };
    state.wisps = [];
    state.particles = [];
    state.motes = makeMotes(rng);
    state.spawnQueue = [];
    state.spawnTimer = 0;
    state.betweenWaves = 0;
    state.waveBanner = 0;
    state.waveBannerText = '';
    state.shake = 0;
    state.flash = 0;
    state.vignette = 0;
    state.over = false;
    state.stats = { kills: 0, wavesCleared: 0, nearMisses: 0, titansBurned: 0 };
    if (mode === 'title') {
      // A few wisps circle the dark behind the title, never threatening it.
      for (let i = 0; i < 5; i += 1) {
        const wisp = makeWisp(KIND_WISP, rng, 1);
        wisp.ambient = true;
        wisp.orbitRadius = 300 + i * 26;
        wisp.orbitAngle = rng.angle();
        wisp.x = LIGHTHOUSE.x + Math.cos(wisp.orbitAngle) * wisp.orbitRadius;
        wisp.y = LIGHTHOUSE.y + Math.sin(wisp.orbitAngle) * wisp.orbitRadius;
        state.wisps.push(wisp);
      }
    } else {
      startWave();
    }
  }

  function burnWisp(index, events) {
    const wisp = state.wisps[index];
    const def = WISP[wisp.kind];
    const distToLight = Math.hypot(wisp.x - LIGHTHOUSE.x, wisp.y - LIGHTHOUSE.y) - LIGHTHOUSE.radius;
    const nearMiss = distToLight < SCORE.nearMissPx;
    // Chain the combo: a kill inside the window raises it, otherwise it restarts.
    state.combo = state.comboTimer > 0 ? Math.min(state.combo + 1, COMBO.max) : 1;
    state.comboTimer = COMBO.windowSeconds;
    state.bestCombo = Math.max(state.bestCombo, state.combo);
    const over = state.beam.overcharging;
    const base = wisp.kind === KIND_TITAN ? SCORE.titan
      : wisp.kind === KIND_CHILD ? SCORE.splitterChild
      : nearMiss ? SCORE.nearMiss : SCORE.wisp;
    const gained = base * state.combo * (over ? 3 : 1);
    state.score += gained;
    state.stats.kills += 1;
    if (nearMiss) state.stats.nearMisses += 1;
    burst(state, wisp.x, wisp.y, def.core, wisp.kind === KIND_TITAN ? 42 : 16, wisp.kind === KIND_TITAN ? 260 : 170);
    state.particles.push({
      kind: 'text', x: Math.max(70, Math.min(FIELD.width - 70, wisp.x)), y: wisp.y - 18,
      vx: 0, vy: -34, life: 0.9, maxLife: 0.9, size: 15,
      color: over ? '#fff6c9' : '#ffd9a0',
      text: `+${gained}${over ? ' x3!' : ''}${state.combo >= 2 ? `  x${state.combo}` : ''}`,
    });
    if (wisp.kind === KIND_SPLITTER) {
      for (let side = -1; side <= 1; side += 2) {
        const child = makeWisp(KIND_CHILD, rng, state.wave);
        child.x = wisp.x + side * 22;
        child.y = wisp.y;
        child.kickX = side * 90;
        child.kickY = -40;
        state.wisps.push(child);
      }
    }
    if (wisp.kind === KIND_TITAN) {
      state.stats.titansBurned += 1;
      state.shake = Math.max(state.shake, SHAKE.hit);
      events |= EVENT_TITAN;
    } else {
      state.shake = Math.max(state.shake, SHAKE.burn);
    }
    state.wisps.splice(index, 1);
    return events | EVENT_BURN;
  }

  function stepBeam(dt) {
    const keeper = keeperPosition();
    const beam = state.beam;
    beam.angle = Math.atan2(state.aim.y - keeper.y, state.aim.x - keeper.x);
    beam.halfAngle = beam.overcharging ? BEAM.overHalfAngle : BEAM.halfAngle;
    if (!beam.active) return;
    for (let i = state.wisps.length - 1; i >= 0; i -= 1) {
      const wisp = state.wisps[i];
      if (wisp.ambient) continue;
      const dx = wisp.x - keeper.x;
      const dy = wisp.y - keeper.y;
      const dist = Math.hypot(dx, dy);
      if (dist > BEAM.length + wisp.radius) continue;
      let diff = Math.atan2(dy, dx) - beam.angle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      const reach = beam.halfAngle + Math.atan2(wisp.radius, Math.max(dist, 1));
      if (Math.abs(diff) > reach) continue;
      // The beam is on it: bank contact toward the next hit.
      const rate = beam.overcharging ? BEAM.overBurnPerSecond : BEAM.burnPerSecond;
      const before = Math.floor(wisp.burn / HIT_SECONDS);
      wisp.burn += dt * rate;
      const after = Math.floor(wisp.burn / HIT_SECONDS);
      if (after > before) {
        wisp.hitsLeft -= (after - before);
        if (wisp.kind === KIND_SHIELDED && wisp.hitsLeft === 1) {
          burst(state, wisp.x, wisp.y, '#ff8a8a', 8, 120);
        }
      }
      // A lick of flame while the beam holds: a trailing ember now and then.
      if (state.time * 60 % 3 < 1) {
        state.particles.push({
          kind: 'ember', x: wisp.x, y: wisp.y, vx: 0, vy: -22,
          life: 0.4, maxLife: 0.4, size: 2, color: '#ffcf7d',
        });
      }
    }
  }

  function stepWisps(dt) {
    for (let i = state.wisps.length - 1; i >= 0; i -= 1) {
      const wisp = state.wisps[i];
      if (wisp.ambient) continue;
      const dx = LIGHTHOUSE.x - wisp.x;
      const dy = LIGHTHOUSE.y - wisp.y;
      const dist = Math.hypot(dx, dy) || 1;
      const def = WISP[wisp.kind];
      let vx = (dx / dist) * wisp.speed;
      let vy = (dy / dist) * wisp.speed;
      if (wisp.kind === KIND_WEAVER) {
        const sway = Math.cos(state.time * def.swaySpeed + wisp.swayPhase) * def.sway;
        vx += (-dy / dist) * sway;
        vy += (dx / dist) * sway;
      }
      vx += wisp.kickX;
      vy += wisp.kickY;
      wisp.kickX *= 0.92;
      wisp.kickY *= 0.92;
      wisp.x += vx * dt;
      wisp.y += vy * dt;
      wisp.trail.push({ x: wisp.x, y: wisp.y });
      if (wisp.trail.length > 7) wisp.trail.shift();
      // A wisp that reaches the light snuffs one charge. The reason is obvious:
      // flash, shake, red vignette, and the combo dies with it.
      if (dist <= LIGHTHOUSE.radius + wisp.radius * 0.4) {
        state.wisps.splice(i, 1);
        state.lives -= 1;
        state.combo = 1;
        state.comboTimer = 0;
        state.flash = 1;
        state.vignette = 1;
        state.shake = SHAKE.hit;
        burst(state, wisp.x, wisp.y, '#ff5d5d', 18, 200);
        return EVENT_HIT;
      }
    }
    return 0;
  }

  function stepOvercharge(dt, holding) {
    const beam = state.beam;
    if (beam.overheated) {
      beam.overTimer -= dt;
      beam.heat = Math.max(0, beam.overTimer / OVERHEAT.coolSeconds);
      beam.active = false;
      beam.overcharging = false;
      if (beam.overTimer <= 0) {
        beam.overheated = false;
        beam.heat = 0;
        beam.active = true;
      }
      return 0;
    }
    beam.active = true;
    if (holding) {
      const was = beam.overcharging;
      beam.overcharging = true;
      beam.heat += dt / OVERHEAT.chargeSeconds;
      if (!was) return EVENT_OVERCHARGE;
      if (beam.heat >= 1) {
        beam.heat = 1;
        beam.overheated = true;
        beam.overTimer = OVERHEAT.coolSeconds;
        beam.overcharging = false;
        beam.active = false;
        return EVENT_OVERHEAT;
      }
    } else {
      beam.overcharging = false;
      beam.heat = Math.max(0, beam.heat - OVERHEAT.passiveCoolPerSecond * dt);
    }
    return 0;
  }

  function stepParticles(dt) {
    for (let i = state.particles.length - 1; i >= 0; i -= 1) {
      const p = state.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        state.particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.kind === 'ember') {
        p.vx *= 0.96;
        p.vy *= 0.96;
      }
    }
  }

  function stepMotes(dt) {
    for (const mote of state.motes) {
      mote.y -= mote.drift * dt;
      mote.x += Math.sin(state.time * 0.7 + mote.phase) * 6 * dt;
      if (mote.y < -4) {
        mote.y = FIELD.height + 4;
        mote.x = rng.range(0, FIELD.width);
      }
    }
  }

  /** Advance the hollow one fixed step. `controls` is null in attract (title) mode. */
  function step(dt, controls, attract) {
    state.time += dt;
    state.shake = Math.max(0, state.shake - SHAKE.decay * dt);
    state.flash = Math.max(0, state.flash - dt / FLASH.hitSeconds);
    state.vignette = Math.max(0, state.vignette - dt / FLASH.vignetteSeconds);
    state.waveBanner = Math.max(0, state.waveBanner - dt);
    stepMotes(dt);
    stepParticles(dt);
    if (attract) {
      for (const wisp of state.wisps) {
        if (!wisp.ambient) continue;
        wisp.orbitAngle += 0.12 * dt;
        wisp.x = LIGHTHOUSE.x + Math.cos(wisp.orbitAngle) * wisp.orbitRadius;
        wisp.y = LIGHTHOUSE.y + Math.sin(wisp.orbitAngle) * wisp.orbitRadius;
      }
      return 0;
    }

    let events = 0;
    // The keeper walks the ring; a drag steers straight for the pointer's angle.
    if (controls) {
      const drag = controls.dragAngle;
      if (drag !== null && drag !== undefined) {
        let diff = drag - state.keeper.angle;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        const turn = KEEPER.turnSpeed * 1.7 * dt;
        state.keeper.angle += Math.max(-turn, Math.min(turn, diff));
      } else if (controls.ring) {
        state.keeper.angle += controls.ring * KEEPER.turnSpeed * dt;
      }
      if (controls.orbit) {
        state.keeper.orbit = Math.max(KEEPER.minOrbit, Math.min(KEEPER.maxOrbit, state.keeper.orbit + controls.orbit * KEEPER.orbitSpeed * dt));
      }
      state.aim.x = controls.aimX;
      state.aim.y = controls.aimY;
    }

    // Combo window: let it lapse and the multiplier falls back to x1.
    if (state.comboTimer > 0) {
      state.comboTimer -= dt;
      if (state.comboTimer <= 0) {
        state.comboTimer = 0;
        state.combo = 1;
      }
    }

    events |= stepOvercharge(dt, Boolean(controls && controls.overcharge));
    stepBeam(dt);

    // Burn what the beam has held long enough, from the front of the line.
    for (let i = state.wisps.length - 1; i >= 0; i -= 1) {
      const wisp = state.wisps[i];
      if (!wisp.ambient && wisp.hitsLeft <= 0) events = burnWisp(i, events);
    }

    events |= stepWisps(dt);
    if (events & EVENT_HIT) {
      if (state.lives <= 0) {
        state.lives = 0;
        state.over = true;
        return events | EVENT_OVER;
      }
    }

    // Waves: feed the queue, then rest, then the next wave.
    if (state.betweenWaves > 0) {
      state.betweenWaves -= dt;
      if (state.betweenWaves <= 0) {
        state.wave += 1;
        startWave();
      }
    } else {
      if (state.spawnQueue.length > 0) {
        state.spawnTimer -= dt;
        if (state.spawnTimer <= 0) {
          const kind = state.spawnQueue.shift();
          state.wisps.push(makeWisp(kind, rng, state.wave));
          const gap = Math.max(WAVE.spawnGapMin, WAVE.spawnGapStart - WAVE.spawnGapPerWave * state.wave);
          state.spawnTimer = gap * rng.range(0.8, 1.25);
        }
      } else if (state.wisps.filter((w) => !w.ambient).length === 0) {
        const bonus = SCORE.waveClear * state.wave;
        state.score += bonus;
        state.stats.wavesCleared += 1;
        state.waveBannerText = `WAVE ${state.wave} CLEARED  +${bonus}`;
        state.waveBanner = 2.2;
        state.betweenWaves = WAVE.clearPause;
        events |= EVENT_WAVE_CLEAR;
      }
    }
    return events;
  }

  reset('title');
  return { state, reset, step, keeperPosition, startWave };
}
