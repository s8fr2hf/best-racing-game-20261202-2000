// The race itself: cars on the Ember Loop, their physics, the AI that chases
// the racing line, lap timing with checkpoints, collisions, and the dust and
// skid marks a race leaves behind. Everything here runs in fixed 1/60 s steps,
// so a screenshot staged from a seed is the same race every time.
import {
  AI_SKILL,
  CAR_COUNT,
  CAR_RADIUS,
  COUNTDOWN_SECONDS,
  DRIVERS,
  EVENT_BUMP,
  EVENT_FINISH,
  EVENT_LAP,
  EVENT_NONE,
  EVENT_OFFTRACK,
  PLAYER,
  TOTAL_LAPS,
  TRACK_HALF_WIDTH,
} from './config.js';
import { buildTrack, curvatureAhead, nearestOnTrack, pointAt } from './track.js';

const TWO_PI = Math.PI * 2;

/** Wrap an angle into (-PI, PI]. */
function wrapAngle(angle) {
  while (angle > Math.PI) angle -= TWO_PI;
  while (angle <= -Math.PI) angle += TWO_PI;
  return angle;
}

export function formatTime(milliseconds) {
  if (!Number.isFinite(milliseconds)) return '--:--.---';
  const total = Math.max(0, milliseconds);
  const minutes = Math.floor(total / 60000);
  const seconds = Math.floor((total % 60000) / 1000);
  const ms = Math.floor(total % 1000);
  return `${minutes}:${String(seconds).padStart(2, '0')}.${String(ms).padStart(3, '0')}`;
}

export function ordinal(place) {
  if (place === 1) return '1st';
  if (place === 2) return '2nd';
  if (place === 3) return '3rd';
  return `${place}th`;
}

/** A fresh car on the grid: position, velocity and race state. */
function createCar(driver, skill, gridSlot, track) {
  const row = Math.floor(gridSlot / 2);
  const side = gridSlot % 2 === 0 ? -1 : 1;
  const behind = 34 + row * 62;
  const s = track.length - behind;
  const spot = pointAt(track, s);
  const lateral = side * 27 + driver.offset;
  const nx = Math.cos(spot.angle + Math.PI / 2);
  const ny = Math.sin(spot.angle + Math.PI / 2);
  return {
    driver,
    skill,
    isPlayer: driver.player,
    x: spot.x + nx * lateral,
    y: spot.y + ny * lateral,
    angle: spot.angle,
    vx: 0,
    vy: 0,
    speed: 0,
    steer: 0,
    throttle: 0,
    brake: 0,
    trackIndex: spot.index,
    lateral,
    s,
    progress: -behind,
    lap: 1,
    quarters: [false, false, false, false],
    finished: false,
    finishMs: 0,
    lapTimes: [],
    lapStartMs: 0,
    bestLapMs: Infinity,
    currentLapMs: 0,
    position: gridSlot + 1,
    offTrack: false,
    drifting: false,
    wobble: 0,
    spin: 0,
  };
}

export function createWorld(random) {
  const track = buildTrack();
  const world = {
    track,
    random,
    cars: [],
    particles: [],
    skids: [],
    screen: 'title',
    countdownMs: COUNTDOWN_SECONDS * 1000,
    lastCount: COUNTDOWN_SECONDS + 1,
    raceMs: 0,
    raceOver: false,
    winner: null,
    bestMs: Infinity,
    newBest: false,
    message: '',
    messageMs: 0,
    decor: [],
    startedAtStep: 0,
  };
  // Trees and bushes beside the track, kept well clear of the ribbon.
  for (let i = 0; i < 90; i += 1) {
    const x = random.range(track.bounds.minX - 60, track.bounds.maxX + 60);
    const y = random.range(track.bounds.minY - 60, track.bounds.maxY + 60);
    const near = nearestOnTrack(track, x, y, 0);
    if (near.dist < TRACK_HALF_WIDTH + 46) continue;
    world.decor.push({ x, y, radius: random.range(14, 30), shade: random.range(0, 1) });
  }
  placeGrid(world);
  return world;
}

/** Put every car on the grid, the player at the back for a proper fight. */
export function placeGrid(world) {
  const order = world.random.shuffle([0, 1, 2, 3, 4]);
  // The player always starts last; the AI order is the seed's shuffle.
  const grid = order.filter((i) => i !== 0);
  grid.push(0);
  world.cars = grid.map((driverIndex, slot) => {
    const driver = DRIVERS[driverIndex];
    const skill = driver.player ? null : AI_SKILL[driverIndex - 1];
    return createCar(driver, skill, slot, world.track);
  });
  world.particles = [];
  world.skids = [];
  world.raceMs = 0;
  world.raceOver = false;
  world.winner = null;
  world.newBest = false;
  world.countdownMs = COUNTDOWN_SECONDS * 1000;
  world.lastCount = COUNTDOWN_SECONDS + 1;
  world.message = '';
  world.messageMs = 0;
}

/** Reset for a new race: fresh grid, countdown, engines off. */
export function startRun(world) {
  placeGrid(world);
  world.screen = 'countdown';
}

/** Rank cars: finished cars by finish time, the rest by distance travelled. */
export function computePositions(world) {
  const ranked = [...world.cars].sort((a, b) => {
    if (a.finished && b.finished) return a.finishMs - b.finishMs;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.progress - a.progress;
  });
  ranked.forEach((car, i) => {
    car.position = i + 1;
  });
  return ranked;
}

export function playerCar(world) {
  return world.cars.find((car) => car.isPlayer);
}

/** Where a car is on the loop, and how far along it has travelled in total. */
function updateTrackPosition(world, car) {
  const near = nearestOnTrack(world.track, car.x, car.y, car.trackIndex);
  car.trackIndex = near.index;
  car.lateral = near.lateral;
  const raw = near.s;
  let delta = raw - car.s;
  const half = world.track.length / 2;
  if (delta > half) delta -= world.track.length;
  else if (delta < -half) delta += world.track.length;
  // A jump bigger than a corner's width is a teleport across the infield, not
  // driving: ignore it, so cutting the loop can never bank progress.
  if (Math.abs(delta) > 240) delta = 0;
  car.s = raw;
  car.progress += delta;
  const quarter = Math.floor(((raw / world.track.length) * 4) % 4);
  car.quarters[quarter] = true;
}

/** One car's physics for a step: engine, steering, grip, drift and the wall. */
function stepCarPhysics(world, car, dt) {
  const skill = car.skill;
  const topSpeed = skill ? skill.topSpeed : PLAYER.topSpeed;
  const accel = (skill ? PLAYER.accel * skill.accel : PLAYER.accel) * car.throttle;
  const forwardX = Math.cos(car.angle);
  const forwardY = Math.sin(car.angle);
  const rightX = -forwardY;
  const rightY = forwardX;

  // Split velocity into forward and sideways; sideways is what the tyres eat.
  let forwardSpeed = car.vx * forwardX + car.vy * forwardY;
  let lateralSpeed = car.vx * rightX + car.vy * rightY;
  const offTrack = Math.abs(car.lateral) > world.track.halfWidth - 4;
  car.offTrack = offTrack;
  const grip = offTrack ? 3.2 : car.drifting ? PLAYER.driftGrip : PLAYER.grip;

  if (car.brake > 0) {
    if (forwardSpeed > 8) forwardSpeed -= PLAYER.brake * car.brake * dt;
    else forwardSpeed = Math.max(-PLAYER.reverseTop, forwardSpeed - PLAYER.accel * 0.55 * car.brake * dt);
  } else {
    forwardSpeed += accel * dt;
  }
  // Drag and the off-track bog: grass and gravel will not let a car fly.
  const drag = 0.32 * forwardSpeed + 0.00042 * forwardSpeed * Math.abs(forwardSpeed);
  forwardSpeed -= drag * dt;
  const cap = offTrack ? 175 : topSpeed;
  if (forwardSpeed > cap) forwardSpeed = Math.max(cap, forwardSpeed - 260 * dt);
  if (forwardSpeed < -PLAYER.reverseTop) forwardSpeed = -PLAYER.reverseTop;

  // Steering bites harder slow, gentler fast, and barely at all in reverse.
  const speedFactor = Math.min(1, Math.abs(forwardSpeed) / 130);
  const steerAuthority = (1 - Math.min(0.62, Math.abs(forwardSpeed) / topSpeed) * 0.62) * speedFactor;
  car.angle += car.steer * PLAYER.steerRate * steerAuthority * dt * (forwardSpeed < 0 ? -1 : 1);
  car.angle = wrapAngle(car.angle);

  // Tyres scrub the sideways slide away; a hard slide at speed is a drift.
  car.drifting = Math.abs(lateralSpeed) > 62 && Math.abs(forwardSpeed) > 150 && Math.abs(car.steer) > 0.55;
  lateralSpeed *= Math.exp(-grip * dt);
  if (car.drifting) lateralSpeed *= Math.exp(-0.9 * dt);

  const newForwardX = Math.cos(car.angle);
  const newForwardY = Math.sin(car.angle);
  const newRightX = -newForwardY;
  const newRightY = newForwardX;
  car.vx = newForwardX * forwardSpeed + newRightX * lateralSpeed;
  car.vy = newForwardY * forwardSpeed + newRightY * lateralSpeed;
  car.speed = Math.hypot(car.vx, car.vy);
  car.x += car.vx * dt;
  car.y += car.vy * dt;
  car.spin = car.steer;

  // The wall: the ribbon's edge pushes the car back and takes its speed.
  if (Math.abs(car.lateral) > world.track.halfWidth + 12) {
    const near = nearestOnTrack(world.track, car.x, car.y, car.trackIndex);
    // Pull the car back to the edge, measured from the closest point on the loop.
    const spot = pointAt(world.track, near.s);
    const toCarX = car.x - spot.x;
    const toCarY = car.y - spot.y;
    const dist = Math.hypot(toCarX, toCarY) || 1;
    const edge = world.track.halfWidth + 12;
    car.x = spot.x + (toCarX / dist) * edge;
    car.y = spot.y + (toCarY / dist) * edge;
    const outward = (car.vx * toCarX + car.vy * toCarY) / dist;
    if (outward > 0) {
      car.vx -= (toCarX / dist) * outward * 1.4;
      car.vy -= (toCarY / dist) * outward * 1.4;
    }
    car.speed *= 0.62;
    if (car.speed > 60) {
      spawnSparks(world, car.x, car.y, 10);
      return EVENT_BUMP;
    }
  }
  return EVENT_NONE;
}

/** The AI: chase a point ahead on the racing line, brake for the corner after it. */
export function aiDrive(world, car, dt) {
  const lookahead = 46 + car.speed * 0.42;
  const target = pointAt(world.track, car.s + lookahead);
  // Aim a little inside the racing line: the driver's own offset, eased by wobble.
  car.wobble += dt;
  const wobble = Math.sin(car.wobble * 0.7 + car.driver.number) * 6;
  const nx = Math.cos(target.angle + Math.PI / 2);
  const ny = Math.sin(target.angle + Math.PI / 2);
  const tx = target.x + nx * (car.driver.offset + wobble);
  const ty = target.y + ny * (car.driver.offset + wobble);
  const want = Math.atan2(ty - car.y, tx - car.x);
  const diff = wrapAngle(want - car.angle);
  car.steer = Math.max(-1, Math.min(1, diff * 2.4));

  // How fast the corner ahead allows: read the turn over the next stretch.
  const turn = Math.abs(curvatureAhead(world.track, car.trackIndex, 170));
  const cornerSpeed = 430 - Math.min(1, turn / 1.9) * 265;
  const skill = car.skill;
  let top = skill.topSpeed;
  // Rubber band: a car a long way behind gets a nudge, one far ahead eases off,
  // so the field stays close for the whole race.
  const player = playerCar(world);
  if (player && !car.isPlayer) {
    const gap = player.progress - car.progress;
    if (gap > 320) top *= 1.05;
    else if (gap < -320) top *= 0.965;
  }
  const nervous = skill ? skill.nerve : 1;
  if (car.speed > cornerSpeed * nervous && turn > 0.25) {
    car.throttle = 0;
    car.brake = 1;
  } else if (car.speed > top) {
    car.throttle = 0.25;
    car.brake = 0;
  } else {
    car.throttle = 1;
    car.brake = 0;
  }
  return { throttle: car.throttle, brake: car.brake, steer: car.steer };
}

function spawnSparks(world, x, y, count) {
  for (let i = 0; i < count; i += 1) {
    const angle = world.random.next() * TWO_PI;
    const speed = world.random.range(60, 260);
    world.particles.push({
      x, y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      life: world.random.range(0.15, 0.45),
      maxLife: 0.45,
      size: world.random.range(1.5, 3.5),
      color: '#ffd76a',
      kind: 'spark',
    });
  }
}

function spawnDust(world, x, y, count, color) {
  for (let i = 0; i < count; i += 1) {
    world.particles.push({
      x: x + world.random.range(-8, 8),
      y: y + world.random.range(-8, 8),
      vx: world.random.range(-30, 30),
      vy: world.random.range(-30, 30),
      life: world.random.range(0.3, 0.8),
      maxLife: 0.8,
      size: world.random.range(4, 9),
      color,
      kind: 'dust',
    });
  }
}

/** Leave skid marks at the rear wheels while the car slides. */
function leaveSkids(world, car) {
  const backX = car.x - Math.cos(car.angle) * 13;
  const backY = car.y - Math.sin(car.angle) * 13;
  const sideX = Math.cos(car.angle + Math.PI / 2);
  const sideY = Math.sin(car.angle + Math.PI / 2);
  for (const side of [-7, 7]) {
    const wx = backX + sideX * side;
    const wy = backY + sideY * side;
    world.skids.push({ x: wx, y: wy, life: 4, maxLife: 4 });
  }
  if (world.skids.length > 420) world.skids.splice(0, world.skids.length - 420);
}

/** Car-to-car contact: push apart, trade speed along the line between them. */
function collideCars(world) {
  let events = EVENT_NONE;
  for (let i = 0; i < world.cars.length; i += 1) {
    for (let j = i + 1; j < world.cars.length; j += 1) {
      const a = world.cars[i];
      const b = world.cars[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      const min = CAR_RADIUS * 2 - 2;
      if (dist >= min || dist === 0) continue;
      const nx = dx / dist;
      const ny = dy / dist;
      const overlap = (min - dist) / 2;
      a.x -= nx * overlap;
      a.y -= ny * overlap;
      b.x += nx * overlap;
      b.y += ny * overlap;
      const closing = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
      if (closing < 0) {
        const impulse = -closing * 0.55;
        a.vx -= nx * impulse;
        a.vy -= ny * impulse;
        b.vx += nx * impulse;
        b.vy += ny * impulse;
        if (-closing > 90) {
          spawnSparks(world, (a.x + b.x) / 2, (a.y + b.y) / 2, 6);
          events |= EVENT_BUMP;
        }
      }
    }
  }
  return events;
}

/** A lap is banked only after all four quarters were visited in order. */
function checkLap(world, car, audio) {
  const lapLength = world.track.length;
  const lapDone = car.progress >= car.lap * lapLength;
  if (!lapDone) return EVENT_NONE;
  const allQuarters = car.quarters.every(Boolean);
  if (!allQuarters) {
    // Crossed the line without the quarters: the lap does not count.
    car.progress = car.lap * lapLength - 1;
    return EVENT_NONE;
  }
  const lapMs = world.raceMs - car.lapStartMs;
  car.lapTimes.push(lapMs);
  if (lapMs < car.bestLapMs) car.bestLapMs = lapMs;
  car.lapStartMs = world.raceMs;
  car.quarters = [false, false, false, false];
  car.lap += 1;
  if (car.lap > TOTAL_LAPS) {
    car.finished = true;
    car.finishMs = world.raceMs;
    car.lap = TOTAL_LAPS;
    if (!world.winner) world.winner = car;
    if (car.isPlayer) {
      world.raceOver = true;
      world.screen = 'finish';
      if (world.bestMs === Infinity || world.raceMs < world.bestMs) {
        world.newBest = world.bestMs !== Infinity;
        world.bestMs = world.raceMs;
      }
      if (audio) audio.finishFanfare();
    }
    return EVENT_FINISH;
  }
  if (car.isPlayer) {
    world.message = car.lap === TOTAL_LAPS ? 'FINAL LAP' : `LAP ${car.lap}`;
    world.messageMs = 1600;
    if (audio) audio.lapBeep();
  }
  return EVENT_LAP;
}

/**
 * Advance the world one fixed step. `drive` is the player's input for this
 * step (ignored while the countdown runs). Returns an event bitmask.
 */
export function stepWorld(world, dt, drive, audio) {
  let events = EVENT_NONE;
  if (world.screen === 'countdown') {
    const before = Math.ceil(world.countdownMs / 1000);
    world.countdownMs -= dt * 1000;
    const after = Math.ceil(world.countdownMs / 1000);
    if (after !== before && after >= 1 && audio) audio.countBeep(false);
    if (world.countdownMs <= 0) {
      world.screen = 'race';
      world.raceMs = 0;
      for (const car of world.cars) car.lapStartMs = 0;
      if (audio) audio.countBeep(true);
    }
    return events;
  }
  if (world.screen !== 'race') return events;

  world.raceMs += dt * 1000;
  if (world.messageMs > 0) world.messageMs -= dt * 1000;
  const player = playerCar(world);

  for (const car of world.cars) {
    if (car.finished) continue;
    if (car.isPlayer) {
      car.throttle = drive.throttle;
      car.brake = drive.brake;
      car.steer = drive.steer;
    } else {
      aiDrive(world, car, dt);
    }
    updateTrackPosition(world, car);
    events |= stepCarPhysics(world, car, dt);
    car.currentLapMs = world.raceMs - car.lapStartMs;
    if (car.drifting) leaveSkids(world, car);
    if (car.offTrack && car.speed > 80) {
      spawnDust(world, car.x, car.y, 1, '#8a7a52');
      events |= EVENT_OFFTRACK;
    }
    events |= checkLap(world, car, audio);
  }
  events |= collideCars(world);
  computePositions(world);

  // Particles and skid marks fade.
  for (let i = world.particles.length - 1; i >= 0; i -= 1) {
    const p = world.particles[i];
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= 0.92;
    p.vy *= 0.92;
    if (p.life <= 0) world.particles.splice(i, 1);
  }
  for (let i = world.skids.length - 1; i >= 0; i -= 1) {
    world.skids[i].life -= dt;
    if (world.skids[i].life <= 0) world.skids.splice(i, 1);
  }

  if (player && audio) {
    audio.setEngine(Math.min(1, player.speed / PLAYER.topSpeed), player.throttle);
    audio.setSkid(player.drifting ? 1 : 0, player.offTrack);
  }
  return events;
}
