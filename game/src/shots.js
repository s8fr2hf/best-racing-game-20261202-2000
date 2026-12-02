// The screenshot scenes behind ?shot=title|race|finish|gameover. Each one plays
// the real race forward from a fresh grid for a fixed stretch, the player's car
// steered by an autopilot that drives the same racing line the AI uses, so the
// frame is what a real race looks like and the same seed always gives the same
// frame. The careful pilot wins from the back of the grid; the sleepy one
// cruises home last, which is how the last-place finish is earned.
import { STEP, TOTAL_LAPS } from './config.js';
import { aiDrive, playerCar, startRun, stepWorld } from './world.js';

const RACE_SECONDS = 75;
const FINISH_LIMIT_SECONDS = 420;
const GAMEOVER_LIMIT_SECONDS = 420;

/** Drive the player's car with the AI's own steering, at a chosen pace. */
function autopilot(world, dt, pace) {
  const player = playerCar(world);
  const saved = player.skill;
  player.skill = { topSpeed: 432 * pace, accel: pace, nerve: pace };
  aiDrive(world, player, dt);
  player.skill = saved;
  return { throttle: player.throttle, brake: player.brake, steer: player.steer };
}

/** Step the race until `done` says the scene is ready, or the limit runs out. */
function playUntil(world, limitSeconds, done, pace) {
  const steps = Math.floor(limitSeconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    stepWorld(world, STEP, autopilot(world, STEP, pace), null);
    if (done(world)) break;
  }
}

/**
 * Set `world` to the named scene and return the screen to draw over it.
 * Unknown names stage the title.
 */
export function stageShot(name, world) {
  if (name === 'title') {
    world.screen = 'title';
    return { screen: 'title' };
  }
  startRun(world);
  // The countdown ticks down inside stepWorld; drive through it.
  playUntil(world, 6, (w) => w.screen === 'race', 1);
  if (name === 'race') {
    // Mid-race, lap 2, the field still close together.
    playUntil(
      world,
      RACE_SECONDS,
      (w) => {
        const player = playerCar(w);
        return player.lap >= 2 && player.s > w.track.length * 0.35;
      },
      1,
    );
    return { screen: world.screen === 'finish' ? 'finish' : 'race' };
  }
  if (name === 'finish') {
    playUntil(world, FINISH_LIMIT_SECONDS, (w) => w.screen === 'finish', 1);
    return { screen: 'finish' };
  }
  if (name === 'gameover') {
    // A sleepy pilot: half throttle, early braking, last place at the flag.
    playUntil(world, GAMEOVER_LIMIT_SECONDS, (w) => w.screen === 'finish', 0.62);
    return { screen: 'finish' };
  }
  return { screen: 'title' };
}
