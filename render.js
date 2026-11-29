// Silat Duel — everything the player sees: the two fighters (drawn in code,
// pose by pose), the health bars and meters, the round banners and the menus.
// The arena behind them comes from arena.js.

import { GROUND_Y, MAX_HEALTH, MAX_METER, VIEW_HEIGHT, VIEW_WIDTH } from './config.js';
import { drawArena } from './arena.js';
import { PHASE_FIGHT, PHASE_INTRO, PHASE_MATCH_END, PHASE_ROUND_END } from './match.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_HOWTO = 'howto';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

function limb(ctx, x1, y1, x2, y2, width, color) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

function text(ctx, str, x, y, size, color, align = 'center', weight = 900) {
  ctx.font = `${weight} ${size}px Arial, Helvetica, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}

function outlinedText(ctx, str, x, y, size, color, outline = '#1a0b1e', align = 'center') {
  ctx.font = `900 ${size}px Arial, Helvetica, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.lineWidth = Math.max(3, size / 9);
  ctx.strokeStyle = outline;
  ctx.lineJoin = 'round';
  ctx.strokeText(str, x, y);
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}

/** Button layout for each menu screen, in canvas coordinates. */
export function layoutButtons(screen) {
  if (screen === SCREEN_TITLE) {
    return [
      { id: 'start', label: '▶  START FIGHT', x: 440, y: 512, w: 400, h: 62 },
      { id: 'howto', label: 'HOW TO PLAY', x: 490, y: 588, w: 300, h: 48 },
    ];
  }
  if (screen === SCREEN_HOWTO) {
    return [{ id: 'back', label: '◀  BACK', x: 490, y: 616, w: 300, h: 52 }];
  }
  if (screen === SCREEN_PAUSED) {
    return [
      { id: 'resume', label: '▶  RESUME', x: 440, y: 380, w: 400, h: 58 },
      { id: 'quit', label: 'QUIT TO TITLE', x: 490, y: 456, w: 300, h: 48 },
    ];
  }
  if (screen === SCREEN_OVER) {
    return [
      { id: 'rematch', label: '↻  REMATCH', x: 440, y: 500, w: 400, h: 62 },
      { id: 'title', label: 'BACK TO TITLE', x: 490, y: 578, w: 300, h: 48 },
    ];
  }
  return [];
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const trail = [MAX_HEALTH, MAX_HEALTH]; // trailing damage bars
  let frame = 0;

  function drawButton(b, hover) {
    ctx.fillStyle = hover ? '#f5c542' : 'rgba(20, 10, 26, 0.85)';
    ctx.strokeStyle = '#f5c542';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(b.x, b.y, b.w, b.h, 10);
    ctx.fill();
    ctx.stroke();
    text(ctx, b.label, b.x + b.w / 2, b.y + b.h / 2 + 1, b.h > 55 ? 26 : 20, hover ? '#1a0b1e' : '#f5e6c8');
  }

  function drawHealthBar(x, y, w, h, value, max, color, flip) {
    // Frame.
    ctx.fillStyle = 'rgba(10, 5, 14, 0.85)';
    ctx.beginPath();
    ctx.roundRect(x - 3, y - 3, w + 6, h + 6, 6);
    ctx.fill();
    // Trailing damage (pale) then the live bar.
    const idx = flip ? 1 : 0;
    const tw = (trail[idx] / max) * w;
    const vw = (value / max) * w;
    ctx.fillStyle = '#ffe9e0';
    if (flip) ctx.fillRect(x + w - tw, y, tw, h);
    else ctx.fillRect(x, y, tw, h);
    const grad = ctx.createLinearGradient(x, y, x + w, y);
    if (flip) {
      grad.addColorStop(0, '#0e9a8b');
      grad.addColorStop(1, '#4de8c8');
    } else {
      grad.addColorStop(0, '#ff7a3c');
      grad.addColorStop(1, '#d8352a');
    }
    ctx.fillStyle = grad;
    if (flip) ctx.fillRect(x + w - vw, y, vw, h);
    else ctx.fillRect(x, y, vw, h);
    // Low-health pulse.
    if (value <= 25 && value > 0) {
      const pulse = 0.25 + 0.2 * Math.sin(frame * 0.25);
      ctx.fillStyle = `rgba(255, 255, 255, ${pulse.toFixed(3)})`;
      if (flip) ctx.fillRect(x + w - vw, y, vw, h);
      else ctx.fillRect(x, y, vw, h);
    }
  }

  function drawMeter(x, y, w, h, value, color, ready, label) {
    ctx.fillStyle = 'rgba(10, 5, 14, 0.85)';
    ctx.beginPath();
    ctx.roundRect(x - 3, y - 3, w + 6, h + 6, 6);
    ctx.fill();
    const frac = value / MAX_METER;
    const fill = ready ? '#ffd94d' : '#b98a2e';
    ctx.fillStyle = fill;
    ctx.fillRect(x, y, w * frac, h);
    if (ready) {
      const pulse = 0.4 + 0.3 * Math.sin(frame * 0.3);
      ctx.fillStyle = `rgba(255, 240, 160, ${pulse.toFixed(3)})`;
      ctx.fillRect(x, y, w * frac, h);
    }
    // Cream text with a dark outline: readable on the gold fill and on the
    // dark bar alike, wherever the fill level sits.
    outlinedText(ctx, label, x + w / 2, y + h / 2 + 0.5, 11, '#f5e6c8', 'rgba(10, 5, 14, 0.9)');
  }

  function drawFighter(f) {
    const c = f.def.colors;
    const bob = f.state === 'idle' ? Math.sin(frame * 0.07 + (f === undefined ? 0 : f.x)) * 2 : 0;
    ctx.save();
    // Shadow.
    ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
    ctx.beginPath();
    ctx.ellipse(f.x, GROUND_Y + 8, 46, 9, 0, 0, Math.PI * 2);
    ctx.fill();

    if (f.state === 'ko') {
      ctx.translate(f.x, GROUND_Y - 4);
      ctx.rotate(f.facing * 1.45);
      drawBody(f, 0);
      ctx.restore();
      // Dizzy stars circling the fallen fighter.
      for (let i = 0; i < 3; i += 1) {
        const a = frame * 0.08 + (i * Math.PI * 2) / 3;
        const sx = f.x + Math.cos(a) * 34;
        const sy = GROUND_Y - 70 + Math.sin(a) * 10;
        text(ctx, '✦', sx, sy, 18, '#ffd94d');
      }
      return;
    }

    ctx.translate(f.x, f.y + bob * 0.2);
    ctx.scale(f.facing, 1);
    if (f.specialFlash > 0) {
      const glow = ctx.createRadialGradient(0, -95, 10, 0, -95, 150);
      glow.addColorStop(0, c.glow + 'aa');
      glow.addColorStop(1, c.glow + '00');
      ctx.fillStyle = glow;
      ctx.fillRect(-160, -260, 320, 320);
    }
    drawBody(f, bob);
    ctx.restore();
  }

  /** The fighter's body in local coordinates: feet at (0,0), facing +x. */
  function drawBody(f, bob) {
    const c = f.def.colors;
    const st = f.state;
    const sf = f.stateFrame;
    // Default standing joints.
    let hip = { x: 0, y: -92 };
    let shoulder = { x: 2, y: -148 };
    let head = { x: 6, y: -166 };
    let handF = { x: 26, y: -128 };
    let handB = { x: -12, y: -118 };
    let footF = { x: 20, y: 0 };
    let footB = { x: -24, y: 0 };
    let kneeF = { x: 12, y: -48 };
    let kneeB = { x: -12, y: -48 };

    if (st === 'walk') {
      const s = Math.sin(f.walkCycle * 0.35);
      footF = { x: 20 + s * 16, y: -Math.max(0, s) * 10 };
      footB = { x: -24 - s * 16, y: -Math.max(0, -s) * 10 };
      hip.y = -94 + Math.abs(Math.cos(f.walkCycle * 0.35)) * 2;
    } else if (st === 'crouch' || (st === 'block' && f.crouchBlock)) {
      hip = { x: 0, y: -60 };
      shoulder = { x: 4, y: -104 };
      head = { x: 8, y: -120 };
      footF = { x: 30, y: 0 };
      footB = { x: -30, y: 0 };
      kneeF = { x: 20, y: -30 };
      kneeB = { x: -18, y: -30 };
      handF = { x: 30, y: -84 };
      handB = { x: -8, y: -78 };
    } else if (st === 'block' || st === 'blockstun') {
      handF = { x: 36, y: -134 };
      handB = { x: 30, y: -116 };
      shoulder.x = -4;
      head.x = 0;
      footF = { x: 26, y: 0 };
      footB = { x: -28, y: 0 };
    } else if (st === 'jump') {
      footF = { x: 16, y: -34 };
      footB = { x: -18, y: -22 };
      kneeF = { x: 14, y: -62 };
      kneeB = { x: -14, y: -58 };
      handF = { x: 24, y: -134 };
      handB = { x: -16, y: -126 };
    } else if (st === 'hit') {
      shoulder = { x: -14, y: -146 };
      head = { x: -18, y: -162 };
      handF = { x: -6, y: -168 };
      handB = { x: -22, y: -140 };
      footF = { x: 26, y: 0 };
      footB = { x: -18, y: 0 };
    } else if (st === 'win') {
      handF = { x: 18, y: -198 }; // fist raised high
      handB = { x: -4, y: -96 }; // other hand on hip
      shoulder = { x: 2, y: -150 };
      head = { x: 6, y: -168 };
    } else if (st === 'attack' && f.attack) {
      const move = f.moves[f.attack];
      const total = move.startup + move.active + move.recovery;
      const p = Math.min(1, sf / total);
      const inActive = sf >= move.startup && sf < move.startup + move.active;
      const windup = sf < move.startup ? sf / move.startup : 1;
      if (f.attack === 'light') {
        // Straight punch: arm snaps out.
        const ext = inActive ? 1 : windup * 0.4 + (p > 0.6 ? (1 - p) * 0.5 : 0);
        handF = { x: 24 + 58 * ext, y: -136 };
        handB = { x: -12, y: -120 };
        shoulder.x = 2 + 6 * ext;
      } else if (f.attack === 'heavy') {
        // Roundhouse kick: leg swings high and around.
        const ext = inActive ? 1 : windup * 0.35;
        footF = { x: 30 + 78 * ext, y: -58 - 30 * ext };
        kneeF = { x: 26 + 30 * ext, y: -78 };
        handF = { x: -8, y: -140 };
        handB = { x: -22, y: -120 };
        shoulder.x = -6 - 8 * ext;
        head.x = 0;
        hip.x = -4;
      } else if (f.attack === 'special') {
        // Lunging strike wreathed in the fighter's colour.
        const ext = inActive ? 1 : windup * 0.5;
        handF = { x: 26 + 66 * ext, y: -140 };
        handB = { x: -16, y: -128 };
        footF = { x: 34, y: 0 };
        footB = { x: -38, y: 0 };
        shoulder.x = 8 + 10 * ext;
        hip.x = 4;
        ctx.strokeStyle = c.glow;
        ctx.globalAlpha = 0.5;
        ctx.lineWidth = 10;
        ctx.beginPath();
        ctx.arc(30 + 40 * ext, -140, 26, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 1;
      } else if (f.attack === 'crouchLight') {
        // Low sweep.
        hip = { x: 0, y: -60 };
        shoulder = { x: 4, y: -104 };
        head = { x: 8, y: -120 };
        const ext = inActive ? 1 : windup * 0.4;
        footF = { x: 26 + 66 * ext, y: -10 };
        kneeF = { x: 22 + 26 * ext, y: -34 };
        footB = { x: -30, y: 0 };
        handF = { x: 26, y: -88 };
        handB = { x: -14, y: -80 };
      } else if (f.attack === 'airLight') {
        // Jump kick, leg out in front.
        footF = { x: 66, y: -70 };
        kneeF = { x: 34, y: -66 };
        footB = { x: -16, y: -26 };
        handF = { x: 26, y: -138 };
        handB = { x: -18, y: -128 };
      }
    }

    // Back leg, back arm (darker, drawn first).
    limb(ctx, hip.x, hip.y, kneeB.x, kneeB.y, 13, shade(c.dark, 0.85));
    limb(ctx, kneeB.x, kneeB.y, footB.x, footB.y, 10, shade(c.skin, 0.8));
    limb(ctx, shoulder.x, shoulder.y, handB.x, handB.y, 11, shade(c.skin, 0.85));
    // Sarong: from waist to knees.
    ctx.fillStyle = c.pants;
    ctx.beginPath();
    ctx.moveTo(hip.x - 16, hip.y - 6);
    ctx.lineTo(hip.x + 16, hip.y - 6);
    ctx.lineTo(kneeF.x + 8, kneeF.y + 6);
    ctx.lineTo(kneeF.x - 8, kneeF.y + 6);
    ctx.closePath();
    ctx.fill();
    // Torso: bare chest with a diagonal sash.
    ctx.fillStyle = c.skin;
    ctx.beginPath();
    ctx.moveTo(shoulder.x - 13, shoulder.y + 4);
    ctx.lineTo(shoulder.x + 13, shoulder.y + 4);
    ctx.lineTo(hip.x + 15, hip.y + 2);
    ctx.lineTo(hip.x - 15, hip.y + 2);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = c.sash;
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.moveTo(shoulder.x - 10, shoulder.y + 6);
    ctx.lineTo(hip.x + 12, hip.y);
    ctx.stroke();
    // Belt.
    ctx.fillStyle = c.sash;
    ctx.fillRect(hip.x - 16, hip.y - 4, 32, 8);
    // Front leg and arm.
    limb(ctx, hip.x, hip.y, kneeF.x, kneeF.y, 13, c.pants);
    limb(ctx, kneeF.x, kneeF.y, footF.x, footF.y, 10, c.skin);
    limb(ctx, shoulder.x, shoulder.y, handF.x, handF.y, 11, c.skin);
    // Fists.
    ctx.fillStyle = c.skin;
    ctx.beginPath();
    ctx.arc(handF.x, handF.y, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(handB.x, handB.y, 7, 0, Math.PI * 2);
    ctx.fill();
    // Head with headband and flowing tails.
    ctx.fillStyle = c.skin;
    ctx.beginPath();
    ctx.arc(head.x, head.y, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = c.headband;
    ctx.fillRect(head.x - 13, head.y - 12, 26, 7);
    ctx.beginPath();
    ctx.moveTo(head.x - 12, head.y - 8);
    ctx.quadraticCurveTo(head.x - 26 - Math.sin(frame * 0.1) * 3, head.y - 2, head.x - 24, head.y + 12);
    ctx.lineTo(head.x - 16, head.y + 6);
    ctx.closePath();
    ctx.fill();
    // Eyes (a single determined dot, facing forward).
    ctx.fillStyle = '#1a0b1e';
    ctx.beginPath();
    ctx.arc(head.x + 6, head.y - 2, 2, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawHud(match) {
    const [a, b] = match.fighters;
    // Trailing damage bars catch up slowly.
    for (let i = 0; i < 2; i += 1) {
      const target = match.fighters[i].health;
      if (trail[i] > target) trail[i] = Math.max(target, trail[i] - 0.35);
      else trail[i] = target;
    }
    drawHealthBar(40, 26, 500, 26, a.health, MAX_HEALTH, a.def.colors.primary, false);
    drawHealthBar(740, 26, 500, 26, b.health, MAX_HEALTH, b.def.colors.primary, true);
    text(ctx, a.def.name.toUpperCase(), 44, 66, 20, '#f5e6c8', 'left');
    text(ctx, b.def.name.toUpperCase(), 1236, 66, 20, '#f5e6c8', 'right');
    text(ctx, `${a.def.title}  ·  ${a.def.subtitle}`, 44, 88, 13, '#d8b98a', 'left', 700);
    text(ctx, `${b.def.title}  ·  ${b.def.subtitle}`, 1236, 88, 13, '#d8b98a', 'right', 700);
    // Round pips.
    for (let i = 0; i < 2; i += 1) {
      const cx = 44 + i * 26;
      ctx.fillStyle = i < a.roundsWon ? '#f5c542' : 'rgba(245, 230, 200, 0.25)';
      ctx.beginPath();
      ctx.arc(cx, 108, 8, 0, Math.PI * 2);
      ctx.fill();
    }
    for (let i = 0; i < 2; i += 1) {
      const cx = 1236 - i * 26;
      ctx.fillStyle = i < b.roundsWon ? '#f5c542' : 'rgba(245, 230, 200, 0.25)';
      ctx.beginPath();
      ctx.arc(cx, 108, 8, 0, Math.PI * 2);
      ctx.fill();
    }
    // Timer.
    ctx.fillStyle = 'rgba(10, 5, 14, 0.88)';
    ctx.beginPath();
    ctx.arc(640, 46, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#f5c542';
    ctx.lineWidth = 3;
    ctx.stroke();
    const seconds = Math.ceil(match.timerFrames / 60);
    text(ctx, String(seconds), 640, 48, 30, seconds <= 10 ? '#ff6a4d' : '#f5e6c8');
    text(ctx, `ROUND ${match.round}`, 640, 100, 15, '#f5c542');
    // Meters.
    drawMeter(40, 664, 300, 16, a.meter, a.def.colors.primary, a.meter >= 50, a.meter >= 50 ? 'SPECIAL READY — H' : 'METER');
    drawMeter(940, 664, 300, 16, b.meter, b.def.colors.primary, b.meter >= 50, b.meter >= 50 ? 'SPECIAL READY — /' : 'METER');
    text(ctx, 'P1  ·  BARA', 40, 650, 12, '#f5e6c8', 'left', 700);
    text(ctx, 'P2  ·  BAYU', 1240, 650, 12, '#f5e6c8', 'right', 700);
  }

  function drawParticles(match) {
    for (const p of match.particles) {
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
      if (p.hot) {
        // White-hot core so a hit reads even against the bright sunset.
        ctx.fillStyle = '#fff6d8';
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * 0.45, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
    for (const r of match.rings) {
      ctx.globalAlpha = Math.max(0, r.life / r.maxLife) * 0.85;
      ctx.strokeStyle = r.color;
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.r * 0.7, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  function drawBanner(match) {
    if (match.phase === PHASE_INTRO) {
      if (match.phaseFrame < 90) {
        const pop = 1 + 0.25 * Math.max(0, 1 - match.phaseFrame / 12);
        ctx.save();
        ctx.translate(640, 300);
        ctx.scale(pop, pop);
        outlinedText(ctx, `ROUND ${match.round}`, 0, 0, 84, '#f5e6c8');
        ctx.restore();
      } else {
        const pop = 1 + 0.3 * Math.max(0, 1 - (match.phaseFrame - 90) / 10);
        ctx.save();
        ctx.translate(640, 300);
        ctx.scale(pop, pop);
        outlinedText(ctx, 'FIGHT!', 0, 0, 110, '#ffd94d', '#7a1408');
        ctx.restore();
      }
      return;
    }
    if (match.phase === PHASE_ROUND_END) {
      if (match.roundWinner === 'draw') {
        outlinedText(ctx, 'DRAW', 640, 300, 96, '#f5e6c8');
      } else {
        const winner = match.fighters[match.roundWinner];
        const pop = 1 + 0.2 * Math.max(0, 1 - match.phaseFrame / 14);
        ctx.save();
        ctx.translate(640, 290);
        ctx.scale(pop, pop);
        outlinedText(ctx, 'K.O.!', 0, 0, 130, '#ff4d2e', '#4d0a00');
        ctx.restore();
        text(ctx, `${winner.def.name} takes the round`, 640, 380, 26, '#f5e6c8');
      }
      return;
    }
    if (match.phase === PHASE_MATCH_END) {
      const winner = match.fighters[match.matchWinner];
      outlinedText(ctx, `${winner.def.name.toUpperCase()} WINS!`, 640, 250, 72, '#ffd94d', '#7a1408');
      text(ctx, `${winner.def.title} — ${winner.def.specialName} seals the duel`, 640, 310, 22, '#f5e6c8');
    }
  }

  function drawTitle(match, buttons, hoverId) {
    // The stage, alive behind the menu, both fighters in guard.
    drawArena(ctx, frame);
    for (const f of match.fighters) drawFighter(f);
    ctx.fillStyle = 'rgba(20, 8, 26, 0.45)';
    ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
    outlinedText(ctx, 'SILAT DUEL', 640, 150, 96, '#ffd94d', '#4d0a00');
    text(ctx, 'A two-player pencak silat fight in the village alun-alun', 640, 215, 22, '#f5e6c8', 'center', 700);
    text(ctx, 'BARA  —  Si Jago Merah, the Red Striker', 640, 300, 24, '#ff8a6a');
    text(ctx, 'VS', 640, 336, 26, '#f5c542');
    text(ctx, 'BAYU  —  Si Angin Biru, the Wind Kicker', 640, 372, 24, '#7de8d4');
    text(ctx, 'Best of 3 rounds  ·  60 seconds  ·  First to 2 rounds takes the duel', 640, 420, 18, '#f5e6c8', 'center', 700);
    text(ctx, 'P1: A/D move · W jump · S crouch · hold ← to block · F light · G heavy · H special', 640, 452, 16, '#d8b98a');
    text(ctx, 'P2: ←/→ move · ↑ jump · ↓ crouch · hold → to block · , light · . heavy · / special', 640, 476, 16, '#d8b98a');
    for (const b of buttons) drawButton(b, hoverId === b.id);
    text(ctx, 'M mute  ·  P pause  ·  click the buttons or press Enter to start', 640, 668, 14, '#d8b98a');
  }

  function drawHowTo(buttons, hoverId) {
    ctx.fillStyle = '#1c0f22';
    ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
    drawArena(ctx, frame);
    ctx.fillStyle = 'rgba(20, 8, 26, 0.6)';
    ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
    outlinedText(ctx, 'HOW TO PLAY', 640, 90, 56, '#ffd94d', '#4d0a00');
    const rows = [
      ['Move', 'A / D', '← / →'],
      ['Jump', 'W', '↑'],
      ['Crouch', 'S', '↓'],
      ['Block', 'hold A (away)', 'hold ← (away)'],
      ['Light attack', 'F', ','],
      ['Heavy attack', 'G', '.'],
      ['Special (50 meter)', 'H', '/'],
    ];
    text(ctx, 'PLAYER 1 — BARA', 340, 170, 24, '#ff8a6a');
    text(ctx, 'PLAYER 2 — BAYU', 940, 170, 24, '#7de8d4');
    let y = 210;
    for (const [label, p1, p2] of rows) {
      text(ctx, label, 640, y, 20, '#f5e6c8', 'center', 700);
      text(ctx, p1, 340, y, 20, '#f5e6c8');
      text(ctx, p2, 940, y, 20, '#f5e6c8');
      y += 38;
    }
    y += 8;
    text(ctx, 'Land hits to build meter. At 50 meter your special is ready — a long lunging strike.', 640, y, 18, '#f5e6c8', 'center', 700);
    y += 30;
    text(ctx, 'Blocking stops the damage but not the chip. A blocked heavy still stings.', 640, y, 18, '#f5e6c8', 'center', 700);
    y += 30;
    text(ctx, 'Win the round by KO or by having more health when the 60-second clock ends.', 640, y, 18, '#f5e6c8', 'center', 700);
    for (const b of buttons) drawButton(b, hoverId === b.id);
  }

  function drawPaused(buttons, hoverId) {
    ctx.fillStyle = 'rgba(10, 5, 14, 0.72)';
    ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
    outlinedText(ctx, 'PAUSED', 640, 280, 84, '#f5e6c8');
    text(ctx, 'P — resume  ·  M — mute', 640, 340, 20, '#d8b98a');
    for (const b of buttons) drawButton(b, hoverId === b.id);
  }

  function drawOver(match, buttons, hoverId) {
    const winner = match.fighters[match.matchWinner];
    ctx.fillStyle = 'rgba(10, 5, 14, 0.55)';
    ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
    outlinedText(ctx, `${winner.def.name.toUpperCase()} WINS THE DUEL!`, 640, 200, 64, '#ffd94d', '#7a1408');
    text(ctx, `${winner.def.title} · ${winner.def.subtitle}`, 640, 262, 24, '#f5e6c8');
    text(ctx, `Rounds:  Bara ${match.fighters[0].roundsWon}  —  ${match.fighters[1].roundsWon} Bayu`, 640, 310, 22, '#f5e6c8', 'center', 700);
    text(ctx, 'Press Enter for a rematch, or click below.', 640, 360, 18, '#d8b98a');
    for (const b of buttons) drawButton(b, hoverId === b.id);
  }

  return {
    /** Paint one frame. `screen` is one of the SCREEN_* constants. */
    draw(match, screen, hoverId = null) {
      frame += 1;
      ctx.save();
      // Screen shake: a small deterministic jitter while the match shakes.
      if (match && match.shake > 0.5 && screen === SCREEN_PLAY) {
        const m = match.shake;
        ctx.translate(Math.sin(frame * 12.9898) * m * 0.6, Math.cos(frame * 7.233) * m * 0.6);
      }
      if (screen === SCREEN_TITLE) {
        drawTitle(match, layoutButtons(SCREEN_TITLE), hoverId);
      } else if (screen === SCREEN_HOWTO) {
        drawHowTo(layoutButtons(SCREEN_HOWTO), hoverId);
      } else if (screen === SCREEN_PAUSED) {
        drawArena(ctx, frame);
        for (const f of match.fighters) drawFighter(f);
        drawParticles(match);
        drawHud(match);
        drawPaused(layoutButtons(SCREEN_PAUSED), hoverId);
      } else if (screen === SCREEN_OVER) {
        drawArena(ctx, frame);
        for (const f of match.fighters) drawFighter(f);
        drawParticles(match);
        drawHud(match);
        drawBanner(match);
        drawOver(match, layoutButtons(SCREEN_OVER), hoverId);
      } else {
        drawArena(ctx, frame);
        for (const f of match.fighters) drawFighter(f);
        drawParticles(match);
        drawHud(match);
        drawBanner(match);
        if (match.phase === PHASE_FIGHT) {
          text(ctx, 'P — pause · M — mute', 640, 640, 13, 'rgba(245, 230, 200, 0.6)');
        }
      }
      ctx.restore();
    },
  };
}

/** Darken a hex colour by a factor (used for the back limbs). */
function shade(hex, factor) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, Math.floor(((n >> 16) & 255) * factor));
  const g = Math.min(255, Math.floor(((n >> 8) & 255) * factor));
  const b = Math.min(255, Math.floor((n & 255) * factor));
  return `rgb(${r}, ${g}, ${b})`;
}
