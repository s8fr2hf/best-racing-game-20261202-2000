// Sunset Loop GP — the numbers that tune the race. One place for every constant the
// world, the renderer and the screenshots agree on, so a tweak here moves the whole game.
export const STEP = 1 / 60;
export const TOTAL_LAPS = 3;
export const CAR_COUNT = 5;
export const BEST_KEY = 'sunset-loop-gp-best-ms';

/** Screen names the renderer and the main loop pass around. */
export const SCREEN_TITLE = 'title';
export const SCREEN_COUNTDOWN = 'countdown';
export const SCREEN_RACE = 'race';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_FINISH = 'finish';

/** Events stepWorld returns as a bitmask. */
export const EVENT_NONE = 0;
export const EVENT_LAP = 1;
export const EVENT_FINISH = 2;
export const EVENT_BUMP = 4;
export const EVENT_OFFTRACK = 8;

/** The circuit: a ribbon this wide, cars this big, speeds in world units a second. */
export const TRACK_HALF_WIDTH = 58;
export const CAR_LENGTH = 36;
export const CAR_WIDTH = 19;
export const CAR_RADIUS = 17;

/** Player car tuning: quick off the line, a little loose at the limit. */
export const PLAYER = {
  topSpeed: 432,
  accel: 540,
  brake: 980,
  reverseTop: 140,
  grip: 9.5,
  driftGrip: 4.2,
  steerRate: 2.9,
};

/** The five cars on the grid: name, number, body colour and racing-line offset. */
export const DRIVERS = [
  { name: 'Comet', number: 7, color: '#ff5a2a', dark: '#b23412', light: '#ff9a6a', offset: 0, player: true },
  { name: 'Vex', number: 12, color: '#2a7fff', dark: '#144a9e', light: '#7db4ff', offset: -18, player: false },
  { name: 'Mira', number: 23, color: '#2fd06a', dark: '#157a38', light: '#8cf0ae', offset: 16, player: false },
  { name: 'Juno', number: 44, color: '#a55cff', dark: '#5f2a9e', light: '#cda6ff', offset: -8, player: false },
  { name: 'Pip', number: 9, color: '#ffc62a', dark: '#9e7412', light: '#ffe18a', offset: 10, player: false },
];

/** AI skill per driver (not the player): top speed, acceleration and corner nerve. */
export const AI_SKILL = [
  { topSpeed: 418, accel: 1.0, nerve: 0.98 },
  { topSpeed: 408, accel: 0.97, nerve: 0.94 },
  { topSpeed: 398, accel: 0.94, nerve: 0.9 },
  { topSpeed: 388, accel: 0.9, nerve: 0.86 },
];

/** Countdown length in seconds, and the beep each count makes. */
export const COUNTDOWN_SECONDS = 3;
