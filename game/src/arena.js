// Silat Duel — the arena: an Indonesian village alun-alun at dusk.
// A tiered temple (candi) behind a banyan tree, torches along the square,
// a batik band at the floor's edge and a low crowd watching. Everything is
// drawn in code; the flicker is a pure function of the frame number, so a
// screenshot scene always paints the same frame.

import { GROUND_Y, VIEW_HEIGHT, VIEW_WIDTH } from './config.js';

const TORCH_X = [90, 260, 1020, 1190];
const CROWD_X = [120, 210, 300, 390, 890, 980, 1070, 1160];

function sky(ctx) {
  const g = ctx.createLinearGradient(0, 0, 0, GROUND_Y);
  g.addColorStop(0, '#2b1a4e');
  g.addColorStop(0.42, '#7a2d5e');
  g.addColorStop(0.68, '#d95d39');
  g.addColorStop(1, '#f2a65a');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VIEW_WIDTH, GROUND_Y + 2);
  // Low sun, half-sunk behind the temple.
  const sun = ctx.createRadialGradient(640, 470, 10, 640, 470, 190);
  sun.addColorStop(0, 'rgba(255, 236, 170, 0.95)');
  sun.addColorStop(0.35, 'rgba(255, 180, 90, 0.55)');
  sun.addColorStop(1, 'rgba(255, 150, 60, 0)');
  ctx.fillStyle = sun;
  ctx.fillRect(380, 240, 520, 460);
  ctx.fillStyle = '#ffe9a8';
  ctx.beginPath();
  ctx.arc(640, 468, 46, 0, Math.PI * 2);
  ctx.fill();
  // A few early stars up high.
  ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
  for (const [x, y, r] of [[90, 60, 2], [210, 110, 1.5], [1080, 70, 2], [1180, 130, 1.5], [560, 46, 1.5], [760, 90, 1.2]]) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
}

function temple(ctx) {
  // Tiered candi silhouette, dark against the sunset.
  ctx.fillStyle = '#3a1f3d';
  ctx.fillRect(560, 330, 160, 140);
  ctx.fillRect(585, 290, 110, 44);
  ctx.fillRect(608, 252, 64, 42);
  ctx.fillRect(628, 222, 24, 34);
  // Roof tiers.
  ctx.fillStyle = '#2c1530';
  for (const [x, y, w] of [[545, 322, 190], [572, 282, 136], [598, 244, 84], [620, 214, 40]]) {
    ctx.beginPath();
    ctx.moveTo(x, y + 10);
    ctx.lineTo(x + w / 2, y);
    ctx.lineTo(x + w, y + 10);
    ctx.closePath();
    ctx.fill();
  }
  // Carved doorway glow.
  ctx.fillStyle = 'rgba(255, 190, 90, 0.85)';
  ctx.fillRect(624, 420, 32, 50);
  ctx.fillStyle = '#3a1f3d';
  ctx.beginPath();
  ctx.arc(640, 420, 16, Math.PI, 0);
  ctx.fill();
  // Flanking pavilions.
  ctx.fillStyle = '#331a38';
  ctx.fillRect(180, 400, 150, 70);
  ctx.fillRect(950, 400, 150, 70);
  ctx.fillStyle = '#241028';
  ctx.beginPath();
  ctx.moveTo(165, 402);
  ctx.lineTo(255, 372);
  ctx.lineTo(345, 402);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(935, 402);
  ctx.lineTo(1025, 372);
  ctx.lineTo(1115, 402);
  ctx.closePath();
  ctx.fill();
}

function banyan(ctx, frame) {
  // A big banyan at the left, its canopy swaying almost imperceptibly.
  const sway = Math.sin(frame * 0.008) * 3;
  ctx.strokeStyle = '#241028';
  ctx.lineWidth = 16;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(150, GROUND_Y);
  ctx.quadraticCurveTo(140, 380, 170 + sway, 300);
  ctx.stroke();
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.moveTo(160, 380);
  ctx.quadraticCurveTo(110, 330, 70, 300);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(165, 360);
  ctx.quadraticCurveTo(220, 320, 260, 290);
  ctx.stroke();
  ctx.fillStyle = '#1d331f';
  for (const [x, y, r] of [[150, 260, 90], [70, 300, 55], [250, 280, 60], [200, 220, 55], [110, 230, 50]]) {
    ctx.beginPath();
    ctx.arc(x + sway, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  // Hanging lanterns in the canopy.
  for (const [x, y] of [[120, 300], [210, 290], [170, 330]]) {
    const glow = 0.55 + 0.25 * Math.sin(frame * 0.05 + x);
    ctx.fillStyle = `rgba(255, 190, 90, ${glow.toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(x + sway, y, 7, 0, Math.PI * 2);
    ctx.fill();
  }
}

function crowd(ctx, frame) {
  // Villagers watching from the back of the square, bobbing gently.
  ctx.fillStyle = '#1e1024';
  for (let i = 0; i < CROWD_X.length; i += 1) {
    const x = CROWD_X[i];
    const bob = Math.sin(frame * 0.03 + i * 1.7) * 2;
    ctx.beginPath();
    ctx.arc(x, 508 + bob, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(x - 16, 540);
    ctx.quadraticCurveTo(x, 522 + bob, x + 16, 540);
    ctx.closePath();
    ctx.fill();
  }
}

function torches(ctx, frame) {
  for (const x of TORCH_X) {
    // Pole.
    ctx.strokeStyle = '#2a1608';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(x, GROUND_Y);
    ctx.lineTo(x, 470);
    ctx.stroke();
    // Flame: two layered teardrops, flickering with the frame.
    const flick = Math.sin(frame * 0.22 + x) * 3 + Math.sin(frame * 0.11 + x * 2) * 2;
    const glow = ctx.createRadialGradient(x, 452, 4, x, 452, 60);
    glow.addColorStop(0, 'rgba(255, 190, 80, 0.5)');
    glow.addColorStop(1, 'rgba(255, 150, 40, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(x - 60, 392, 120, 120);
    ctx.fillStyle = '#ff9a2a';
    ctx.beginPath();
    ctx.moveTo(x, 428);
    ctx.quadraticCurveTo(x - 12 + flick, 452, x, 470);
    ctx.quadraticCurveTo(x + 12 + flick, 452, x, 428);
    ctx.fill();
    ctx.fillStyle = '#ffe9a8';
    ctx.beginPath();
    ctx.moveTo(x, 442);
    ctx.quadraticCurveTo(x - 6 + flick * 0.5, 456, x, 468);
    ctx.quadraticCurveTo(x + 6 + flick * 0.5, 456, x, 442);
    ctx.fill();
  }
}

function floor(ctx) {
  // Stone floor of the square, catching the sunset.
  const g = ctx.createLinearGradient(0, GROUND_Y, 0, VIEW_HEIGHT);
  g.addColorStop(0, '#6b4a3a');
  g.addColorStop(0.25, '#4a3226');
  g.addColorStop(1, '#241a16');
  ctx.fillStyle = g;
  ctx.fillRect(0, GROUND_Y, VIEW_WIDTH, VIEW_HEIGHT - GROUND_Y);
  // Flagstones.
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.25)';
  ctx.lineWidth = 2;
  for (let x = 40; x < VIEW_WIDTH; x += 130) {
    ctx.beginPath();
    ctx.moveTo(x, GROUND_Y);
    ctx.lineTo(x - 60, VIEW_HEIGHT);
    ctx.stroke();
  }
  for (let y = GROUND_Y + 26; y < VIEW_HEIGHT; y += 30) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(VIEW_WIDTH, y);
    ctx.stroke();
  }
  // A batik band along the front edge: parang-like diagonal motif.
  ctx.fillStyle = '#8c2f26';
  ctx.fillRect(0, VIEW_HEIGHT - 34, VIEW_WIDTH, 34);
  ctx.fillStyle = '#f5c542';
  for (let x = -20; x < VIEW_WIDTH + 20; x += 44) {
    ctx.beginPath();
    ctx.moveTo(x, VIEW_HEIGHT - 30);
    ctx.lineTo(x + 22, VIEW_HEIGHT - 30);
    ctx.lineTo(x + 12, VIEW_HEIGHT - 6);
    ctx.lineTo(x - 10, VIEW_HEIGHT - 6);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.fillRect(0, VIEW_HEIGHT - 34, VIEW_WIDTH, 2);
}

/** Paint the whole arena behind the fighters. `frame` drives the flicker. */
export function drawArena(ctx, frame) {
  sky(ctx);
  temple(ctx);
  banyan(ctx, frame);
  crowd(ctx, frame);
  floor(ctx);
  torches(ctx, frame);
  // Warm haze over the floor so the fighters read against it.
  const haze = ctx.createLinearGradient(0, GROUND_Y - 120, 0, GROUND_Y + 10);
  haze.addColorStop(0, 'rgba(242, 166, 90, 0)');
  haze.addColorStop(1, 'rgba(242, 166, 90, 0.10)');
  ctx.fillStyle = haze;
  ctx.fillRect(0, GROUND_Y - 120, VIEW_WIDTH, 130);
}
