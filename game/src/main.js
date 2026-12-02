// Boot and the one loop: input is read every frame, the world advances in fixed
// 1/60 s steps (several in a slow frame, none in a fast one), and the renderer
// paints what is there. The game moves between five screens: title, countdown,
// race, paused and finish.
//
// ?seed=N fixes the grid shuffle and the AI wobble. ?shot=title|race|finish|
// gameover (with &seed=N) stages that scene instead of running the loop,
// paints it twice and sets window.__shotReady for a screenshot.
import { BEST_KEY, SCREEN_COUNTDOWN, SCREEN_FINISH, SCREEN_PAUSED, SCREEN_RACE, SCREEN_TITLE, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, formatTime, placeGrid, playerCar, startRun, stepWorld } from './world.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, ACTION_RESTART, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer } from './render.js';
import { stageShot } from './shots.js';
import { pointAt } from './track.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best time then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  const best = readBest();
  let painted = 0;
  function paint() {
    renderer.draw(world, scene.screen, best, false);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  // Screen readers (and anyone watching the page's text) hear the screen changes.
  function announce(message) {
    status.textContent = message;
  }

  function toTitle() {
    placeGrid(world);
    world.screen = SCREEN_TITLE;
    screen = SCREEN_TITLE;
    announce('Sunset Loop GP. Press Enter or click to start.');
  }

  function beginRace() {
    audio.ensure();
    audio.resetFanfare();
    startRun(world);
    screen = SCREEN_COUNTDOWN;
    announce('Countdown. Three, two, one, go.');
  }

  function endRace() {
    screen = SCREEN_FINISH;
    const player = playerCar(world);
    if (player && world.raceMs < best) {
      best = world.raceMs;
      saveBest(best);
    }
    announce(`Race complete. ${player ? player.position : ''} place. Total time ${formatTime(world.raceMs)}.`);
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      const muted = audio.toggleMute();
      announce(muted ? 'Muted.' : 'Sound on.');
    }
    if (actions & ACTION_RESTART && (screen === SCREEN_RACE || screen === SCREEN_COUNTDOWN || screen === SCREEN_PAUSED || screen === SCREEN_FINISH)) {
      beginRace();
      return;
    }
    if (actions & ACTION_CONFIRM) {
      audio.ensure();
      if (screen === SCREEN_TITLE) beginRace();
      else if (screen === SCREEN_FINISH) toTitle();
      else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_RACE;
        announce('Racing.');
      }
    } else if (actions & ACTION_PAUSE) {
      if (screen === SCREEN_RACE || screen === SCREEN_COUNTDOWN) {
        screen = SCREEN_PAUSED;
        announce('Paused.');
      } else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_RACE;
        announce('Racing.');
      }
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_COUNTDOWN || screen === SCREEN_RACE) {
      while (accumulator >= STEP && (screen === SCREEN_COUNTDOWN || screen === SCREEN_RACE)) {
        const player = playerCar(world);
        const drive = input.drive(window.innerWidth / 2, window.innerHeight / 2);
        // The mouse steers toward the pointer from the car's place on screen:
        // the renderer keeps the car centred, so the middle of the screen is right.
        stepWorld(world, STEP, drive, audio);
        if (world.screen === SCREEN_FINISH) endRace();
        else if (world.screen === SCREEN_RACE) screen = SCREEN_RACE;
        accumulator -= STEP;
      }
      // Keep the countdown screen in step with the world.
      if (world.screen === SCREEN_COUNTDOWN) screen = SCREEN_COUNTDOWN;
    } else {
      accumulator = 0;
    }
    renderer.draw(world, screen, best, audio.muted);
  }

  // Leaving the tab pauses a running race rather than letting rivals pull away unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && (screen === SCREEN_RACE || screen === SCREEN_COUNTDOWN)) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  // A read-only handle for play-testing: the car's state, nothing more.
  window.__sunsetLoop = {
    state() {
      const player = playerCar(world);
      if (!player) return { screen };
      const ahead = pointAt(world.track, player.s + 130);
      return {
        screen,
        raceMs: Math.round(world.raceMs),
        lap: player.lap,
        position: player.position,
        speed: Math.round(player.speed),
        progress: Math.round(player.progress),
        x: Math.round(player.x),
        y: Math.round(player.y),
        angle: player.angle,
        targetAngle: ahead.angle,
        trackIndex: player.trackIndex,
        lateral: Math.round(player.lateral),
        finished: world.screen === SCREEN_FINISH,
      };
    },
  };

  announce('Sunset Loop GP. Press Enter or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
