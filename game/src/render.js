// All canvas drawing: the dark hollow, the lighthouse and its glow, the keeper,
// the beam, the wisps, the particles, the HUD, and the four screens. One job:
// paint the world state. It never changes the state.
import { COMBO, FIELD, KEEPER, LIGHTHOUSE, OVERHEAT, WISP } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const FONT = (weight, size) => `${weight} ${size}px system-ui, "Segoe UI", sans-serif`;

function text(ctx, str, x, y, font, color, align = 'center', alpha = 1) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
  ctx.restore();
}

/** A little lantern: a glowing body with a cap and a flame dot. Lit or dimmed. */
function drawLantern(ctx, x, y, size, lit) {
  const w = size * 0.62;
  const h = size;
  ctx.save();
  ctx.translate(x, y);
  if (lit) {
    const glow = ctx.createRadialGradient(0, 0, 1, 0, 0, size);
    glow.addColorStop(0, 'rgba(255, 179, 71, 0.85)');
    glow.addColorStop(1, 'rgba(255, 179, 71, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(-size, -size, size * 2, size * 2);
  }
  ctx.fillStyle = lit ? '#3a2c14' : '#1c1f2b';
  ctx.strokeStyle = lit ? '#ffb347' : '#3a4152';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.roundRect(-w / 2, -h / 2, w, h, 3);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = lit ? '#ffd98a' : '#2a2f3d';
  ctx.beginPath();
  ctx.arc(0, 1, size * 0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = lit ? '#ffb347' : '#3a4152';
  ctx.beginPath();
  ctx.moveTo(-w / 2 - 1, -h / 2);
  ctx.lineTo(w / 2 + 1, -h / 2);
  ctx.stroke();
  ctx.restore();
}

function drawWisp(ctx, wisp, time) {
  const def = WISP[wisp.kind];
  const flicker = 1 + Math.sin(time * 9 + wisp.swayPhase * 7) * 0.08;
  const r = wisp.radius * flicker;
  // Trailing embers: the path it just flew.
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < wisp.trail.length; i += 1) {
    const p = wisp.trail[i];
    const a = (i / wisp.trail.length) * 0.28;
    ctx.globalAlpha = a;
    ctx.fillStyle = def.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r * 0.45 * (i / wisp.trail.length), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Glow, body, bright core, two burning eyes.
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const glow = ctx.createRadialGradient(wisp.x, wisp.y, 1, wisp.x, wisp.y, r * 2.6);
  glow.addColorStop(0, def.color);
  glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.globalAlpha = wisp.ambient ? 0.35 : 0.6;
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(wisp.x, wisp.y, r * 2.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.save();
  const body = ctx.createRadialGradient(-r * 0.3, -r * 0.3, 1, 0, 0, r);
  body.addColorStop(0, def.core);
  body.addColorStop(0.45, def.color);
  body.addColorStop(1, 'rgba(10, 8, 20, 0.9)');
  ctx.fillStyle = body;
  ctx.globalAlpha = wisp.ambient ? 0.55 : 0.95;
  // A flame teardrop, tip pointing at the light it hunts.
  const toLight = Math.atan2(LIGHTHOUSE.y - wisp.y, LIGHTHOUSE.x - wisp.x);
  ctx.translate(wisp.x, wisp.y);
  ctx.rotate(toLight);
  ctx.beginPath();
  ctx.moveTo(r * 1.25, 0);
  ctx.quadraticCurveTo(r * 0.4, -r * 0.95, -r * 0.7, -r * 0.55);
  ctx.quadraticCurveTo(-r * 1.05, 0, -r * 0.7, r * 0.55);
  ctx.quadraticCurveTo(r * 0.4, r * 0.95, r * 1.25, 0);
  ctx.fill();
  ctx.rotate(-toLight);
  // Eyes: two bright dots on the dark side, watching the light.
  ctx.fillStyle = '#fff6e0';
  ctx.beginPath();
  ctx.arc(r * 0.28, -r * 0.3, r * 0.13, 0, Math.PI * 2);
  ctx.arc(r * 0.28, r * 0.3, r * 0.13, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // The titan wears a crown of spikes; the shielded wear a cracked ring.
  ctx.save();
  if (wisp.kind === 'titan') {
    ctx.strokeStyle = '#ff6a2a';
    ctx.lineWidth = 3;
    ctx.translate(wisp.x, wisp.y);
    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * Math.PI * 2 + time * 0.4;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * r * 1.05, Math.sin(a) * r * 1.05);
      ctx.lineTo(Math.cos(a) * r * 1.45, Math.sin(a) * r * 1.45);
      ctx.stroke();
    }
  } else if (wisp.kind === 'shielded' && wisp.hitsLeft >= 2) {
    ctx.strokeStyle = 'rgba(255, 93, 93, 0.9)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(wisp.x, wisp.y, r + 6, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

function drawBeam(ctx, state, keeper) {
  const beam = state.beam;
  if (!beam.active) return;
  const kx = keeper.x;
  const ky = keeper.y;
  const ex = kx + Math.cos(beam.angle) * beam.length;
  const ey = ky + Math.sin(beam.angle) * beam.length;
  const spread = Math.tan(beam.halfAngle) * beam.length;
  const px = -Math.sin(beam.angle);
  const py = Math.cos(beam.angle);

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  // Outer cone: warm gold, fading down its length.
  const grad = ctx.createLinearGradient(kx, ky, ex, ey);
  if (beam.overcharging) {
    grad.addColorStop(0, 'rgba(255, 250, 225, 0.95)');
    grad.addColorStop(0.5, 'rgba(255, 214, 120, 0.55)');
    grad.addColorStop(1, 'rgba(255, 170, 60, 0)');
  } else {
    grad.addColorStop(0, 'rgba(255, 226, 150, 0.8)');
    grad.addColorStop(0.55, 'rgba(255, 190, 90, 0.38)');
    grad.addColorStop(1, 'rgba(255, 160, 50, 0)');
  }
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(kx, ky);
  ctx.lineTo(ex + px * spread, ey + py * spread);
  ctx.lineTo(ex - px * spread, ey - py * spread);
  ctx.closePath();
  ctx.fill();
  // White-hot core down the middle.
  const coreSpread = spread * (beam.overcharging ? 0.45 : 0.3);
  const core = ctx.createLinearGradient(kx, ky, ex, ey);
  core.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
  core.addColorStop(1, 'rgba(255, 240, 200, 0)');
  ctx.fillStyle = core;
  ctx.beginPath();
  ctx.moveTo(kx, ky);
  ctx.lineTo(ex + px * coreSpread, ey + py * coreSpread);
  ctx.lineTo(ex - px * coreSpread, ey - py * coreSpread);
  ctx.closePath();
  ctx.fill();
  // The lantern mouth itself glows.
  const mouth = ctx.createRadialGradient(kx, ky, 1, kx, ky, 26);
  mouth.addColorStop(0, 'rgba(255, 244, 200, 0.95)');
  mouth.addColorStop(1, 'rgba(255, 200, 90, 0)');
  ctx.fillStyle = mouth;
  ctx.beginPath();
  ctx.arc(kx, ky, 26, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawLighthouse(ctx, time) {
  const { x, y } = LIGHTHOUSE;
  // Warm glow over the whole hollow, pulsing gently with the lamp.
  const pulse = 0.72 + Math.sin(time * 1.4) * 0.06;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const glow = ctx.createRadialGradient(x, y - 40, 10, x, y - 40, LIGHTHOUSE.glowRadius);
  glow.addColorStop(0, `rgba(255, 179, 71, ${0.34 * pulse})`);
  glow.addColorStop(0.5, 'rgba(255, 150, 60, 0.12)');
  glow.addColorStop(1, 'rgba(255, 150, 60, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(x - LIGHTHOUSE.glowRadius, y - 40 - LIGHTHOUSE.glowRadius, LIGHTHOUSE.glowRadius * 2, LIGHTHOUSE.glowRadius * 2);
  ctx.restore();

  // The danger line: the ring a wisp must not cross.
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 179, 71, 0.22)';
  ctx.lineWidth = 1.5;
  ctx.setLineDash([6, 8]);
  ctx.beginPath();
  ctx.arc(x, y, LIGHTHOUSE.radius, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // Stone tower, lamp room, and the lamp itself.
  ctx.save();
  ctx.fillStyle = '#232838';
  ctx.strokeStyle = '#3a415c';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x - 34, y + 78);
  ctx.lineTo(x - 26, y - 38);
  ctx.lineTo(x + 26, y - 38);
  ctx.lineTo(x + 34, y + 78);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = 'rgba(120, 130, 170, 0.35)';
  ctx.lineWidth = 1;
  for (let i = 1; i <= 3; i += 1) {
    const yy = y + 78 - i * 30;
    ctx.beginPath();
    ctx.moveTo(x - 32 + i * 2, yy);
    ctx.lineTo(x + 32 - i * 2, yy);
    ctx.stroke();
  }
  // Lamp room.
  ctx.fillStyle = '#151a28';
  ctx.beginPath();
  ctx.roundRect(x - 22, y - 66, 44, 30, 4);
  ctx.fill();
  ctx.strokeStyle = '#4a5478';
  ctx.stroke();
  const lamp = ctx.createRadialGradient(x, y - 51, 1, x, y - 51, 26);
  lamp.addColorStop(0, '#fff7d6');
  lamp.addColorStop(0.5, '#ffc85e');
  lamp.addColorStop(1, 'rgba(255, 170, 60, 0)');
  ctx.fillStyle = lamp;
  ctx.beginPath();
  ctx.arc(x, y - 51, 26, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffd98a';
  ctx.beginPath();
  ctx.arc(x, y - 51, 7, 0, Math.PI * 2);
  ctx.fill();
  // Roof.
  ctx.fillStyle = '#2e3550';
  ctx.beginPath();
  ctx.moveTo(x - 26, y - 66);
  ctx.lineTo(x, y - 84);
  ctx.lineTo(x + 26, y - 66);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawKeeper(ctx, state, keeper) {
  const bob = Math.sin(state.time * 2.2) * 2;
  const kx = keeper.x;
  const ky = keeper.y + bob;
  // The ring the keeper walks, faint so the path reads.
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 200, 120, 0.14)';
  ctx.lineWidth = 2;
  ctx.setLineDash([2, 10]);
  ctx.beginPath();
  ctx.arc(LIGHTHOUSE.x, LIGHTHOUSE.y, state.keeper.orbit, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // Hooded keeper: dark cloak, warm hood, the lantern at their side.
  ctx.save();
  ctx.translate(kx, ky);
  const aimAngle = state.beam.angle;
  ctx.rotate(aimAngle);
  ctx.fillStyle = '#1d2334';
  ctx.strokeStyle = '#4a5478';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(12, 0);
  ctx.quadraticCurveTo(2, -13, -10, -8);
  ctx.lineTo(-13, 10);
  ctx.quadraticCurveTo(-4, 13, 12, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#2e3550';
  ctx.beginPath();
  ctx.arc(-2, 0, 7.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffd98a';
  ctx.beginPath();
  ctx.arc(2, -1.5, 2.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  drawLantern(ctx, kx + Math.cos(aimAngle) * 14, ky + Math.sin(aimAngle) * 14, 13, true);
}

function drawHud(ctx, state, best) {
  const w = FIELD.width;
  // Score, top-centre, large; best small beneath it.
  text(ctx, 'SCORE', w / 2, 24, FONT(700, 15), 'rgba(255, 214, 140, 0.85)');
  text(ctx, String(state.score), w / 2, 58, FONT(800, 46), '#fff3d6');
  text(ctx, `BEST ${Math.max(best, state.score)}`, w / 2, 92, FONT(600, 16), 'rgba(255, 220, 160, 0.7)');

  // Combo meter under the score.
  if (state.combo >= 2) {
    const label = `COMBO x${state.combo}`;
    text(ctx, label, w / 2, 122, FONT(800, 24), '#ffb347');
    const barW = 150;
    const frac = state.comboTimer / COMBO.windowSeconds;
    ctx.save();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.fillRect(w / 2 - barW / 2, 136, barW, 6);
    ctx.fillStyle = '#ffb347';
    ctx.fillRect(w / 2 - barW / 2, 136, barW * Math.max(0, frac), 6);
    ctx.restore();
  }

  // Light charges, top-left: three lanterns, lost ones dimmed.
  text(ctx, 'LIGHT', 28, 24, FONT(700, 15), 'rgba(255, 214, 140, 0.85)', 'left');
  for (let i = 0; i < 3; i += 1) {
    drawLantern(ctx, 44 + i * 34, 56, 24, i < state.lives);
  }

  // Wave, top-right, with the wisps still out there.
  const remaining = state.spawnQueue.length + state.wisps.filter((ws) => !ws.ambient).length;
  text(ctx, `WAVE ${state.wave}`, w - 28, 40, FONT(800, 30), '#fff3d6', 'right');
  text(ctx, remaining > 0 ? `${remaining} WISPS` : 'CLEAR!', w - 28, 72, FONT(600, 16), 'rgba(255, 220, 160, 0.75)', 'right');

  // Overcharge gauge, bottom-centre.
  const gw = 280;
  const gx = w / 2 - gw / 2;
  const gy = FIELD.height - 34;
  const beam = state.beam;
  text(ctx, 'OVERCHARGE — HOLD SPACE / MOUSE', w / 2, gy - 14, FONT(700, 13), 'rgba(255, 214, 140, 0.75)');
  ctx.save();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.fillRect(gx, gy, gw, 12);
  if (beam.overheated) {
    ctx.fillStyle = '#ff4d4d';
    ctx.fillRect(gx, gy, gw * (1 - beam.heat), 12);
  } else if (beam.heat > 0) {
    const grad = ctx.createLinearGradient(gx, 0, gx + gw, 0);
    grad.addColorStop(0, '#ffb347');
    grad.addColorStop(1, '#ff5d3d');
    ctx.fillStyle = grad;
    ctx.fillRect(gx, gy, gw * beam.heat, 12);
  }
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
  ctx.lineWidth = 1;
  ctx.strokeRect(gx, gy, gw, 12);
  ctx.restore();
  if (beam.overheated) {
    text(ctx, `OVERHEATED — ${beam.overTimer.toFixed(1)}s`, w / 2, gy + 30, FONT(800, 17), '#ff6b6b');
  } else if (beam.overcharging) {
    text(ctx, 'OVERCHARGE x3!', w / 2, gy + 30, FONT(800, 17), '#fff6c9');
  }

  // Wave banner, centre, fading.
  if (state.waveBanner > 0) {
    const a = Math.min(1, state.waveBanner / 0.6);
    text(ctx, state.waveBannerText, w / 2, 200, FONT(800, 34), '#ffd98a', 'center', a);
  }

  text(ctx, 'M — SOUND', w - 16, FIELD.height - 14, FONT(600, 12), 'rgba(255, 255, 255, 0.35)', 'right');
}

function drawTitle(ctx, state, best) {
  ctx.save();
  ctx.fillStyle = 'rgba(4, 6, 16, 0.62)';
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  ctx.restore();
  const cx = FIELD.width / 2;
  ctx.save();
  try { ctx.letterSpacing = '14px'; } catch { /* older canvas: no letter-spacing */ }
  text(ctx, 'EMBERLINE', cx + 7, 218, FONT(800, 88), '#fff3d6');
  try { ctx.letterSpacing = '0px'; } catch { /* ignore */ }
  ctx.restore();
  text(ctx, 'LAST LIGHT OF THE HOLLOW', cx, 282, FONT(700, 26), '#ffb347');
  text(ctx, 'Burn the shadow wisps before they snuff the light.', cx, 330, FONT(400, 20), 'rgba(255, 240, 210, 0.85)');
  if (best > 0) text(ctx, `BEST  ${best}`, cx, 368, FONT(700, 20), '#ffd98a');
  const pulse = 0.65 + Math.sin(state.time * 3) * 0.35;
  text(ctx, 'CLICK OR PRESS ENTER TO PLAY', cx, 440, FONT(800, 24), '#ffffff', 'center', pulse);
  text(ctx, 'WASD / ARROWS — walk the ring    ·    MOUSE — aim the beam', cx, 500, FONT(600, 17), 'rgba(255, 240, 210, 0.75)');
  text(ctx, 'HOLD SPACE / MOUSE — OVERCHARGE x3, then 4s with no beam', cx, 528, FONT(600, 17), 'rgba(255, 240, 210, 0.75)');
  text(ctx, 'A wisp at the light costs 1 charge. Three charges. No second lamp.', cx, 556, FONT(400, 16), 'rgba(255, 220, 160, 0.6)');
}

function drawPaused(ctx) {
  ctx.save();
  ctx.fillStyle = 'rgba(4, 6, 16, 0.66)';
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  ctx.restore();
  const cx = FIELD.width / 2;
  text(ctx, 'PAUSED', cx, 300, FONT(800, 64), '#fff3d6');
  text(ctx, 'P / ESC to resume  ·  R to restart', cx, 372, FONT(600, 20), 'rgba(255, 240, 210, 0.8)');
}

function drawOver(ctx, state, best) {
  ctx.save();
  ctx.fillStyle = 'rgba(10, 4, 8, 0.72)';
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  ctx.restore();
  const cx = FIELD.width / 2;
  text(ctx, 'THE LIGHT GOES OUT', cx, 168, FONT(800, 58), '#ff8a7a');
  text(ctx, 'FINAL SCORE', cx, 238, FONT(700, 18), 'rgba(255, 214, 140, 0.85)');
  text(ctx, String(state.score), cx, 296, FONT(800, 72), '#fff3d6');
  const rows = [
    [`WAVES CLEARED`, String(state.stats.wavesCleared)],
    [`BEST COMBO`, `x${state.bestCombo}`],
    [`WISPS BURNED`, String(state.stats.kills)],
    [`BEST SCORE`, String(Math.max(best, state.score))],
  ];
  rows.forEach(([label, value], i) => {
    const y = 372 + i * 34;
    text(ctx, label, cx - 130, y, FONT(600, 18), 'rgba(255, 230, 190, 0.75)', 'right');
    text(ctx, value, cx + 130, y, FONT(800, 20), '#ffd98a', 'left');
  });
  const pulse = 0.65 + Math.sin(state.time * 3) * 0.35;
  text(ctx, 'PRESS R / CLICK TO LIGHT THE LAMP AGAIN', cx, 552, FONT(800, 22), '#ffffff', 'center', pulse);
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  canvas.width = FIELD.width;
  canvas.height = FIELD.height;

  function draw(state, screen, best) {
    ctx.save();
    // Screen shake: deterministic, driven by the world clock, never Math.random.
    if (state.shake > 0.2) {
      const sx = Math.sin(state.time * 127.1) * state.shake;
      const sy = Math.cos(state.time * 149.7) * state.shake;
      ctx.translate(sx, sy);
    }
    // The dark hollow.
    const bg = ctx.createRadialGradient(
      LIGHTHOUSE.x, LIGHTHOUSE.y - 40, 60,
      LIGHTHOUSE.x, LIGHTHOUSE.y - 40, 760,
    );
    bg.addColorStop(0, '#141831');
    bg.addColorStop(0.55, '#0a0c1c');
    bg.addColorStop(1, '#05060f');
    ctx.fillStyle = bg;
    ctx.fillRect(-20, -20, FIELD.width + 40, FIELD.height + 40);

    // Drifting ember motes.
    ctx.save();
    for (const mote of state.motes) {
      const twinkle = 0.35 + Math.abs(Math.sin(state.time * 1.1 + mote.phase)) * 0.5;
      ctx.globalAlpha = twinkle;
      ctx.fillStyle = mote.warm ? '#ffb347' : '#7fd8ff';
      ctx.beginPath();
      ctx.arc(mote.x, mote.y, mote.radius, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // The beam under the wisps it is burning: light first, then what it catches.
    const keeper = {
      x: LIGHTHOUSE.x + Math.cos(state.keeper.angle) * state.keeper.orbit,
      y: LIGHTHOUSE.y + Math.sin(state.keeper.angle) * state.keeper.orbit,
    };
    if (screen === SCREEN_PLAY || screen === SCREEN_PAUSED) drawBeam(ctx, state, keeper);
    for (const wisp of state.wisps) drawWisp(ctx, wisp, state.time);
    drawLighthouse(ctx, state.time);
    if (screen === SCREEN_PLAY || screen === SCREEN_PAUSED) {
      drawKeeper(ctx, state, keeper);
      // Aim reticle where the cursor is.
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 240, 200, 0.55)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(state.aim.x, state.aim.y, 9, 0, Math.PI * 2);
      ctx.moveTo(state.aim.x - 14, state.aim.y);
      ctx.lineTo(state.aim.x - 5, state.aim.y);
      ctx.moveTo(state.aim.x + 5, state.aim.y);
      ctx.lineTo(state.aim.x + 14, state.aim.y);
      ctx.moveTo(state.aim.x, state.aim.y - 14);
      ctx.lineTo(state.aim.x, state.aim.y - 5);
      ctx.moveTo(state.aim.x, state.aim.y + 5);
      ctx.lineTo(state.aim.x, state.aim.y + 14);
      ctx.stroke();
      ctx.restore();
    }

    // Ember bursts and floating score popups.
    ctx.save();
    for (const p of state.particles) {
      const frac = Math.max(0, p.life / p.maxLife);
      if (p.kind === 'text') {
        text(ctx, p.text, p.x, p.y, FONT(800, p.size), p.color, 'center', Math.min(1, frac * 1.4));
      } else {
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = frac;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * frac + 0.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();

    if (screen === SCREEN_PLAY || screen === SCREEN_PAUSED) drawHud(ctx, state, best);
    if (screen === SCREEN_TITLE) drawTitle(ctx, state, best);
    if (screen === SCREEN_PAUSED) drawPaused(ctx);
    if (screen === SCREEN_OVER) drawOver(ctx, state, best);

    // Hit flash, then the red vignette that says why the light dimmed.
    if (state.flash > 0) {
      ctx.save();
      ctx.globalAlpha = state.flash * 0.22;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, FIELD.width, FIELD.height);
      ctx.restore();
    }
    if (state.vignette > 0) {
      ctx.save();
      const vg = ctx.createRadialGradient(
        FIELD.width / 2, FIELD.height / 2, FIELD.height * 0.35,
        FIELD.width / 2, FIELD.height / 2, FIELD.height * 0.85,
      );
      vg.addColorStop(0, 'rgba(255, 40, 40, 0)');
      vg.addColorStop(1, `rgba(255, 40, 40, ${0.5 * state.vignette})`);
      ctx.fillStyle = vg;
      ctx.fillRect(0, 0, FIELD.width, FIELD.height);
      ctx.restore();
    }
    ctx.restore();
  }

  return { draw };
}
