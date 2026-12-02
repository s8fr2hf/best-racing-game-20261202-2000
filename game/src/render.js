// Everything the eye sees: the grass and trees, the ribbon of the Ember Loop
// with its curbs and chequered start line, the cars, the dust and skid marks,
// and the HUD that never leaves the road. Screens are drawn over the world:
// title over the whole circuit, countdown numbers over the grid, the finish
// panel over the last frame of the race.
import { CAR_LENGTH, CAR_WIDTH, PLAYER, SCREEN_COUNTDOWN, SCREEN_FINISH, SCREEN_PAUSED, SCREEN_RACE, SCREEN_TITLE, TOTAL_LAPS } from './config.js';
import { formatTime, ordinal, playerCar } from './world.js';

const GRASS = '#2e6b34';
const GRASS_DARK = '#27592c';
const ASPHALT = '#3c4148';
const ASPHALT_INNER = '#454b54';

/** A soft rounded rectangle path, for car bodies and panels. */
function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  let cssW = 0;
  let cssH = 0;
  let dpr = 1;
  let grassPattern = null;

  function resize() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    cssW = window.innerWidth;
    cssH = window.innerHeight;
    canvas.width = Math.floor(cssW * dpr);
    canvas.height = Math.floor(cssH * dpr);
    canvas.style.width = `${cssW}px`;
    canvas.style.height = `${cssH}px`;
  }

  function makeGrassPattern(world) {
    const tile = document.createElement('canvas');
    tile.width = 256;
    tile.height = 256;
    const tctx = tile.getContext('2d');
    tctx.fillStyle = GRASS;
    tctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 900; i += 1) {
      const shade = world.random.next();
      tctx.fillStyle = shade < 0.5 ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,220,0.05)';
      const r = 1 + world.random.next() * 3;
      tctx.beginPath();
      tctx.arc(world.random.next() * 256, world.random.next() * 256, r, 0, Math.PI * 2);
      tctx.fill();
    }
    grassPattern = ctx.createPattern(tile, 'repeat');
  }

  window.addEventListener('resize', resize);
  resize();

  /** The camera: follow the player in the race, the whole circuit on the title. */
  function cameraFor(world, screen) {
    const player = playerCar(world);
    if (screen === SCREEN_TITLE || !player) {
      const b = world.track.bounds;
      const zoom = Math.min(cssW / (b.width + 260), cssH / (b.height + 260));
      return { x: b.minX + b.width / 2, y: b.minY + b.height / 2, zoom };
    }
    return { x: player.x, y: player.y, zoom: 1 };
  }

  function traceLoop(ctx, track) {
    ctx.beginPath();
    const pts = track.points;
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i += 1) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.closePath();
  }

  function drawTrack(world, cam) {
    const track = world.track;
    // Grass, then the trees that ring the circuit.
    ctx.fillStyle = grassPattern || GRASS;
    ctx.fillRect(cam.x - cssW / 2 / cam.zoom - 40, cam.y - cssH / 2 / cam.zoom - 40, cssW / cam.zoom + 80, cssH / cam.zoom + 80);
    for (const tree of world.decor) {
      ctx.fillStyle = tree.shade < 0.5 ? '#1f4d24' : '#2a6330';
      ctx.beginPath();
      ctx.arc(tree.x, tree.y, tree.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,200,0.10)';
      ctx.beginPath();
      ctx.arc(tree.x - tree.radius * 0.25, tree.y - tree.radius * 0.25, tree.radius * 0.55, 0, Math.PI * 2);
      ctx.fill();
    }

    // The ribbon: a white edge, red dashes over it, asphalt inside, a pale centre line.
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    traceLoop(ctx, track);
    ctx.strokeStyle = '#e8e8e8';
    ctx.lineWidth = track.halfWidth * 2 + 8;
    ctx.stroke();
    traceLoop(ctx, track);
    ctx.strokeStyle = '#d23c2a';
    ctx.lineWidth = track.halfWidth * 2 + 8;
    ctx.setLineDash([30, 30]);
    ctx.stroke();
    ctx.setLineDash([]);
    traceLoop(ctx, track);
    ctx.strokeStyle = ASPHALT;
    ctx.lineWidth = track.halfWidth * 2;
    ctx.stroke();
    traceLoop(ctx, track);
    ctx.strokeStyle = ASPHALT_INNER;
    ctx.lineWidth = track.halfWidth * 2 - 14;
    ctx.stroke();
    traceLoop(ctx, track);
    ctx.strokeStyle = 'rgba(255,214,110,0.55)';
    ctx.lineWidth = 3;
    ctx.setLineDash([20, 26]);
    ctx.stroke();
    ctx.setLineDash([]);

    drawStartLine(world);
  }

  /** The chequered line across the ribbon at distance 0. */
  function drawStartLine(world) {
    const track = world.track;
    const spot = track.points[0];
    const next = track.points[1];
    const angle = Math.atan2(next[1] - spot[1], next[0] - spot[0]);
    const cols = 8;
    const rows = 2;
    const cellW = (track.halfWidth * 2) / cols;
    const cellH = 9;
    ctx.save();
    ctx.translate(spot[0], spot[1]);
    ctx.rotate(angle);
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        ctx.fillStyle = (r + c) % 2 === 0 ? '#f5f5f5' : '#151515';
        ctx.fillRect(-track.halfWidth + c * cellW, -cellH + r * cellH, cellW, cellH);
      }
    }
    ctx.restore();
  }

  function drawSkids(world) {
    ctx.strokeStyle = 'rgba(12,12,12,0.5)';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    for (const skid of world.skids) {
      ctx.globalAlpha = Math.min(0.55, (skid.life / skid.maxLife) * 0.55);
      ctx.beginPath();
      ctx.arc(skid.x, skid.y, 2.5, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(12,12,12,0.5)';
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawParticles(world) {
    for (const p of world.particles) {
      const alpha = Math.max(0, p.life / p.maxLife);
      ctx.globalAlpha = p.kind === 'spark' ? alpha : alpha * 0.55;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawCar(car, isPlayer) {
    ctx.save();
    ctx.translate(car.x, car.y);
    // Soft shadow, offset down-right.
    ctx.fillStyle = 'rgba(0,0,0,0.30)';
    ctx.beginPath();
    ctx.ellipse(3, 5, CAR_LENGTH / 2, CAR_WIDTH / 2, car.angle, 0, Math.PI * 2);
    ctx.fill();
    ctx.rotate(car.angle);
    const d = car.driver;
    // Wheels: the front pair turns with the wheel.
    ctx.fillStyle = '#141414';
    const wheel = (wx, wy, steer) => {
      ctx.save();
      ctx.translate(wx, wy);
      ctx.rotate(steer);
      ctx.fillRect(-6, -3.5, 12, 7);
      ctx.restore();
    };
    wheel(11, -CAR_WIDTH / 2 + 1, car.steer * 0.42);
    wheel(11, CAR_WIDTH / 2 - 1, car.steer * 0.42);
    wheel(-11, -CAR_WIDTH / 2 + 1, 0);
    wheel(-11, CAR_WIDTH / 2 - 1, 0);
    // Body, spoiler, cockpit, windshield, headlights.
    ctx.fillStyle = d.dark;
    roundRect(ctx, -CAR_LENGTH / 2 - 2, -CAR_WIDTH / 2 - 1, CAR_LENGTH + 4, CAR_WIDTH + 2, 7);
    ctx.fill();
    ctx.fillStyle = d.color;
    roundRect(ctx, -CAR_LENGTH / 2, -CAR_WIDTH / 2, CAR_LENGTH, CAR_WIDTH, 6);
    ctx.fill();
    ctx.fillStyle = d.dark;
    ctx.fillRect(-CAR_LENGTH / 2 - 1, -CAR_WIDTH / 2 - 1, 5, CAR_WIDTH + 2);
    ctx.fillStyle = '#1c2733';
    roundRect(ctx, -5, -6.5, 13, 13, 4);
    ctx.fill();
    ctx.fillStyle = '#9fc6e8';
    ctx.fillRect(5, -6, 3.5, 12);
    ctx.fillStyle = '#fff8c0';
    ctx.fillRect(CAR_LENGTH / 2 - 2, -7, 2.5, 3.5);
    ctx.fillRect(CAR_LENGTH / 2 - 2, 3.5, 2.5, 3.5);
    // Number on the roof.
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 11px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(d.number), 1.5, 0.5);
    ctx.restore();

    // Name and position above the car, and a marker over the player's.
    ctx.font = 'bold 11px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillText(`${ordinal(car.position)} ${d.name}`, car.x + 1, car.y - CAR_WIDTH / 2 - 7);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(`${ordinal(car.position)} ${d.name}`, car.x, car.y - CAR_WIDTH / 2 - 8);
    if (isPlayer) {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(car.x, car.y - CAR_WIDTH / 2 - 22);
      ctx.lineTo(car.x - 6, car.y - CAR_WIDTH / 2 - 32);
      ctx.lineTo(car.x + 6, car.y - CAR_WIDTH / 2 - 32);
      ctx.closePath();
      ctx.fill();
    }
  }

  /** Speed streaks at the frame's edge when the car is flat out. */
  function drawSpeedLines(player) {
    if (!player || player.speed < 330) return;
    const strength = Math.min(1, (player.speed - 330) / 100);
    ctx.strokeStyle = `rgba(255,255,255,${0.28 * strength})`;
    ctx.lineWidth = 2;
    const cx = cssW / 2;
    const cy = cssH / 2;
    for (let i = 0; i < 14; i += 1) {
      const angle = (i / 14) * Math.PI * 2 + player.angle * 0.15;
      const r1 = Math.min(cssW, cssH) * 0.42;
      const r2 = r1 + 26 + strength * 30;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(angle) * r1, cy + Math.sin(angle) * r1);
      ctx.lineTo(cx + Math.cos(angle) * r2, cy + Math.sin(angle) * r2);
      ctx.stroke();
    }
  }

  function drawMinimap(world) {
    const b = world.track.bounds;
    const w = 208;
    const h = 138;
    const x0 = cssW - w - 16;
    const y0 = cssH - h - 16;
    const scale = Math.min((w - 16) / b.width, (h - 16) / b.height);
    const ox = x0 + (w - b.width * scale) / 2;
    const oy = y0 + (h - b.height * scale) / 2;
    ctx.fillStyle = 'rgba(10,14,10,0.72)';
    roundRect(ctx, x0, y0, w, h, 8);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.beginPath();
    world.track.points.forEach(([px, py], i) => {
      const sx = ox + (px - b.minX) * scale;
      const sy = oy + (py - b.minY) * scale;
      if (i === 0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    });
    ctx.closePath();
    ctx.strokeStyle = '#c9c9c9';
    ctx.lineWidth = 5;
    ctx.stroke();
    for (const car of world.cars) {
      const sx = ox + (car.x - b.minX) * scale;
      const sy = oy + (car.y - b.minY) * scale;
      ctx.fillStyle = car.driver.color;
      ctx.beginPath();
      ctx.arc(sx, sy, car.isPlayer ? 5 : 3.5, 0, Math.PI * 2);
      ctx.fill();
      if (car.isPlayer) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    }
  }

  function drawHud(world) {
    const player = playerCar(world);
    if (!player) return;
    // Top strip: position, lap, times.
    ctx.fillStyle = 'rgba(8,12,10,0.72)';
    ctx.fillRect(0, 0, cssW, 64);
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.font = '900 30px Arial, sans-serif';
    const posText = ordinal(player.position);
    ctx.fillText(posText, 18, 42);
    const posWidth = ctx.measureText(posText).width;
    ctx.font = 'bold 15px Arial, sans-serif';
    ctx.fillStyle = '#ffb84d';
    ctx.fillText(`/ ${world.cars.length}`, 18 + posWidth + 8, 42);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 26px Arial, sans-serif';
    ctx.fillText(`LAP ${Math.min(player.lap, TOTAL_LAPS)}/${TOTAL_LAPS}`, cssW / 2, 40);
    ctx.font = 'bold 13px Arial, sans-serif';
    ctx.fillStyle = '#c8d2c8';
    ctx.fillText(player.finished ? 'FINISHED' : `${player.driver.name}  ·  EMBER LOOP`, cssW / 2, 58);
    ctx.textAlign = 'right';
    ctx.font = 'bold 15px Arial, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(`TIME  ${formatTime(world.raceMs)}`, cssW - 18, 24);
    ctx.fillStyle = '#c8d2c8';
    ctx.fillText(`LAP  ${formatTime(player.currentLapMs)}`, cssW - 18, 44);
    ctx.fillText(`BEST  ${formatTime(player.bestLapMs)}`, cssW - 18, 60);

    // Speed, bottom left.
    const kmh = Math.round(player.speed * 0.62);
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(8,12,10,0.72)';
    roundRect(ctx, 14, cssH - 86, 190, 70, 10);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 40px Arial, sans-serif';
    const speedText = String(kmh);
    ctx.fillText(speedText, 26, cssH - 34);
    const speedWidth = ctx.measureText(speedText).width;
    ctx.font = 'bold 14px Arial, sans-serif';
    ctx.fillStyle = '#ffb84d';
    ctx.fillText('km/h', 26 + speedWidth + 8, cssH - 36);
    const barW = 166;
    const frac = Math.min(1, player.speed / PLAYER.topSpeed);
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.fillRect(26, cssH - 26, barW, 6);
    ctx.fillStyle = frac > 0.92 ? '#ff5a2a' : '#2fd06a';
    ctx.fillRect(26, cssH - 26, barW * frac, 6);

    if (player.offTrack && !player.finished) {
      ctx.textAlign = 'center';
      ctx.font = '900 20px Arial, sans-serif';
      ctx.fillStyle = '#ffb84d';
      ctx.fillText('OFF TRACK — SLOWING DOWN', cssW / 2, cssH - 24);
    }
    if (world.messageMs > 0) {
      ctx.textAlign = 'center';
      ctx.font = '900 44px Arial, sans-serif';
      ctx.fillStyle = '#ffffff';
      ctx.globalAlpha = Math.min(1, world.messageMs / 500);
      ctx.fillText(world.message, cssW / 2, 150);
      ctx.globalAlpha = 1;
    }
    drawMinimap(world);
  }

  function drawCountdown(world) {
    const seconds = Math.ceil(world.countdownMs / 1000);
    const label = world.countdownMs > 0 ? String(Math.max(1, seconds)) : 'GO!';
    const frac = (world.countdownMs % 1000) / 1000;
    const size = 110 + (1 - frac) * 26;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `900 ${Math.round(size)}px Arial, sans-serif`;
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillText(label, cssW / 2 + 4, cssH / 2 + 5);
    ctx.fillStyle = label === 'GO!' ? '#2fd06a' : '#ffffff';
    ctx.fillText(label, cssW / 2, cssH / 2);
    ctx.font = 'bold 18px Arial, sans-serif';
    ctx.fillStyle = '#e8e8e8';
    ctx.fillText('Hold W / ↑ or the mouse button to launch', cssW / 2, cssH / 2 + 90);
  }

  function drawTitle(world, bestMs) {
    ctx.fillStyle = 'rgba(6,10,8,0.45)';
    ctx.fillRect(0, 0, cssW, cssH);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const gradient = ctx.createLinearGradient(0, 90, 0, 210);
    gradient.addColorStop(0, '#ffd76a');
    gradient.addColorStop(0.55, '#ff7a2a');
    gradient.addColorStop(1, '#ff3d5a');
    ctx.fillStyle = gradient;
    ctx.font = '900 64px Arial, sans-serif';
    ctx.fillText('SUNSET LOOP GP', cssW / 2, 130);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 20px Arial, sans-serif';
    ctx.fillText('Ember Loop Circuit  ·  3 laps  ·  5 cars  ·  one sunset to beat', cssW / 2, 178);
    if (Number.isFinite(bestMs) && bestMs > 0) {
      ctx.fillStyle = '#ffd76a';
      ctx.font = 'bold 17px Arial, sans-serif';
      ctx.fillText(`Best race so far: ${formatTime(bestMs)}`, cssW / 2, 210);
    }
    // Controls card.
    const cardW = 560;
    const cardH = 168;
    const cardX = cssW / 2 - cardW / 2;
    const cardY = cssH - cardH - 84;
    ctx.fillStyle = 'rgba(8,12,10,0.78)';
    roundRect(ctx, cardX, cardY, cardW, cardH, 12);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 16px Arial, sans-serif';
    ctx.textAlign = 'left';
    const lines = [
      ['W / ↑  or mouse button', 'throttle'],
      ['S / ↓', 'brake · reverse'],
      ['A D / ← →  or mouse', 'steer'],
      ['R', 'restart race'],
      ['P  ·  M', 'pause  ·  mute'],
    ];
    lines.forEach(([keys, what], i) => {
      const y = cardY + 30 + i * 26;
      ctx.fillStyle = '#ffb84d';
      ctx.fillText(keys, cardX + 24, y);
      ctx.fillStyle = '#e8e8e8';
      ctx.fillText(what, cardX + 250, y);
    });
    ctx.textAlign = 'center';
    ctx.font = '900 24px Arial, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText('PRESS ENTER OR CLICK TO START', cssW / 2, cardY - 34);
    ctx.font = 'bold 15px Arial, sans-serif';
    ctx.fillStyle = '#c8d2c8';
    ctx.fillText('Brake early for the hairpin. Cut the chicane and the grass will eat your speed.', cssW / 2, cssH - 40);
  }

  function drawFinish(world) {
    const player = playerCar(world);
    ctx.fillStyle = 'rgba(6,10,8,0.62)';
    ctx.fillRect(0, 0, cssW, cssH);
    const panelW = 620;
    const panelH = 430;
    const x0 = cssW / 2 - panelW / 2;
    const y0 = cssH / 2 - panelH / 2;
    ctx.fillStyle = 'rgba(10,14,12,0.92)';
    roundRect(ctx, x0, y0, panelW, panelH, 14);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffd76a';
    ctx.font = '900 26px Arial, sans-serif';
    ctx.fillText('RACE COMPLETE', cssW / 2, y0 + 44);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 64px Arial, sans-serif';
    ctx.fillText(ordinal(player.position), cssW / 2, y0 + 108);
    ctx.font = 'bold 18px Arial, sans-serif';
    ctx.fillStyle = '#c8d2c8';
    ctx.fillText(player.position === 1 ? 'Comet takes the sunset. A clean sweep from the back of the grid.' : `${player.driver.name} finishes ${ordinal(player.position)} of ${world.cars.length} on the Ember Loop.`, cssW / 2, y0 + 150);
    if (world.newBest) {
      ctx.fillStyle = '#2fd06a';
      ctx.font = '900 20px Arial, sans-serif';
      ctx.fillText('★ NEW BEST RACE TIME ★', cssW / 2, y0 + 182);
    }
    // Results table.
    ctx.textAlign = 'left';
    ctx.font = 'bold 17px Arial, sans-serif';
    const rows = [
      ['Total time', formatTime(world.raceMs)],
      ['Best lap', formatTime(player.bestLapMs)],
      ...player.lapTimes.map((lap, i) => [`Lap ${i + 1}`, formatTime(lap)]),
    ];
    rows.forEach(([label, value], i) => {
      const y = y0 + 216 + i * 30;
      ctx.fillStyle = '#c8d2c8';
      ctx.fillText(label, x0 + 60, y);
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'right';
      ctx.fillText(value, x0 + panelW - 60, y);
      ctx.textAlign = 'left';
    });
    ctx.textAlign = 'center';
    ctx.font = '900 20px Arial, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText('Press R to race again  ·  Enter for the title', cssW / 2, y0 + panelH - 34);
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(6,10,8,0.55)';
    ctx.fillRect(0, 0, cssW, cssH);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 54px Arial, sans-serif';
    ctx.fillText('PAUSED', cssW / 2, cssH / 2 - 20);
    ctx.font = 'bold 18px Arial, sans-serif';
    ctx.fillStyle = '#c8d2c8';
    ctx.fillText('P or Esc to resume  ·  R to restart', cssW / 2, cssH / 2 + 30);
  }

  return {
    /** Paint one frame: the world, then the HUD, then the screen over it. */
    draw(world, screen, bestMs, muted) {
      if (!grassPattern) makeGrassPattern(world);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const cam = cameraFor(world, screen);
      ctx.save();
      ctx.translate(cssW / 2, cssH / 2);
      ctx.scale(cam.zoom, cam.zoom);
      ctx.translate(-cam.x, -cam.y);
      drawTrack(world, cam);
      drawSkids(world);
      drawParticles(world);
      for (const car of world.cars) drawCar(car, car.isPlayer);
      ctx.restore();
      if (screen === SCREEN_RACE || screen === SCREEN_COUNTDOWN || screen === SCREEN_PAUSED) {
        const player = playerCar(world);
        drawSpeedLines(player);
        drawHud(world);
      }
      if (screen === SCREEN_TITLE) drawTitle(world, bestMs);
      else if (screen === SCREEN_COUNTDOWN) drawCountdown(world);
      else if (screen === SCREEN_FINISH) drawFinish(world);
      else if (screen === SCREEN_PAUSED) drawPaused();
      if (muted) {
        ctx.textAlign = 'right';
        ctx.font = 'bold 13px Arial, sans-serif';
        ctx.fillStyle = 'rgba(255,255,255,0.6)';
        ctx.fillText('MUTED (M)', cssW - 14, cssH - 170);
      }
    },
  };
}
