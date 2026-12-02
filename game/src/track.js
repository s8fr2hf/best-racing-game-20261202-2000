// The Ember Loop circuit: a closed loop drawn through control points with a
// Catmull-Rom spline, sampled into a polyline the cars, the AI and the renderer
// all share. Distance along the loop is the race: laps, checkpoints and positions
// are all measured in metres of it, so a shortcut across the infield can never
// count — the nearest point on the loop is what moves a car forward.
import { TRACK_HALF_WIDTH } from './config.js';

/**
 * Control points of the loop, in world units, in driving order: down the left
 * side, a kinked top straight with a chicane, down the right side, and an
 * S-bend along the bottom back to the start straight.
 */
const CONTROL = [
  [280, 1420],
  [300, 950],
  [380, 520],
  [700, 330],
  [1150, 300],
  [1420, 430],
  [1680, 300],
  [2100, 330],
  [2380, 560],
  [2320, 900],
  [2420, 1180],
  [2140, 1480],
  [1700, 1520],
  [1480, 1280],
  [1180, 1520],
  [720, 1560],
];

/** Samples per spline segment: enough that the ribbon looks smooth at any zoom. */
const SAMPLES_PER_SEGMENT = 28;

/** Catmull-Rom point between p1 and p2, eased by p0 and p3, at t in [0, 1]. */
function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

/**
 * Build the sampled loop. The start/finish line is rotated to the middle of the
 * bottom straight, so the grid forms on a straight and the first corner is a
 * proper braking zone.
 */
export function buildTrack() {
  const count = CONTROL.length;
  const raw = [];
  for (let i = 0; i < count; i += 1) {
    const p0 = CONTROL[(i - 1 + count) % count];
    const p1 = CONTROL[i];
    const p2 = CONTROL[(i + 1) % count];
    const p3 = CONTROL[(i + 2) % count];
    for (let s = 0; s < SAMPLES_PER_SEGMENT; s += 1) {
      raw.push(catmullRom(p0, p1, p2, p3, s / SAMPLES_PER_SEGMENT));
    }
  }
  // Rotate so index 0 is the middle of the bottom straight, near (500, 1490).
  let start = 0;
  let best = Infinity;
  for (let i = 0; i < raw.length; i += 1) {
    const d = (raw[i][0] - 500) ** 2 + (raw[i][1] - 1490) ** 2;
    if (d < best) {
      best = d;
      start = i;
    }
  }
  const points = raw.slice(start).concat(raw.slice(0, start));
  const n = points.length;
  const cum = new Float64Array(n + 1);
  for (let i = 0; i < n; i += 1) {
    const a = points[i];
    const b = points[(i + 1) % n];
    cum[i + 1] = cum[i] + Math.hypot(b[0] - a[0], b[1] - a[1]);
  }
  const length = cum[n];
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const [x, y] of points) {
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  }
  return {
    points,
    cum,
    length,
    count: n,
    halfWidth: TRACK_HALF_WIDTH,
    bounds: { minX, minY, maxX, maxY, width: maxX - minX, height: maxY - minY },
  };
}

/** Wrap an index into the loop's sample range. */
function wrap(track, i) {
  return ((i % track.count) + track.count) % track.count;
}

/** Distance along the loop to sample `index`, wrapped into [0, length). */
export function distanceAt(track, index) {
  return track.cum[wrap(track, index)];
}

/** The point and driving direction at distance `s` along the loop. */
export function pointAt(track, s) {
  const length = track.length;
  let d = ((s % length) + length) % length;
  let lo = 0;
  let hi = track.count;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (track.cum[mid] <= d) lo = mid;
    else hi = mid;
  }
  const a = track.points[lo];
  const b = track.points[(lo + 1) % track.count];
  const seg = track.cum[lo + 1] - track.cum[lo];
  const t = seg > 0 ? (d - track.cum[lo]) / seg : 0;
  return {
    x: a[0] + (b[0] - a[0]) * t,
    y: a[1] + (b[1] - a[1]) * t,
    angle: Math.atan2(b[1] - a[1], b[0] - a[0]),
    index: lo,
  };
}

/**
 * The nearest place on the loop to (x, y), searching around a hint index and
 * falling back to the whole loop. Returns the sample index, the signed lateral
 * distance (positive is left of the driving direction) and the distance along
 * the loop. Projecting onto the two segments beside the nearest sample keeps
 * the distance honest inside corners.
 */
export function nearestOnTrack(track, x, y, hint) {
  const n = track.count;
  const window = 72;
  let bestIndex = hint;
  let bestDist2 = Infinity;
  const scan = (from, to) => {
    for (let k = from; k <= to; k += 1) {
      const i = wrap(track, k);
      const p = track.points[i];
      const d2 = (p[0] - x) ** 2 + (p[1] - y) ** 2;
      if (d2 < bestDist2) {
        bestDist2 = d2;
        bestIndex = i;
      }
    }
  };
  scan(hint - window, hint + window);
  if (bestDist2 > 220 * 220) scan(0, n - 1);

  // Refine against the two segments beside the nearest sample.
  let best = null;
  for (const [ia, ib] of [[bestIndex - 1, bestIndex], [bestIndex, bestIndex + 1]]) {
    const a = track.points[wrap(track, ia)];
    const b = track.points[wrap(track, ib)];
    const abx = b[0] - a[0];
    const aby = b[1] - a[1];
    const len2 = abx * abx + aby * aby;
    let t = len2 > 0 ? ((x - a[0]) * abx + (y - a[1]) * aby) / len2 : 0;
    t = Math.max(0, Math.min(1, t));
    const px = a[0] + abx * t;
    const py = a[1] + aby * t;
    const dx = x - px;
    const dy = y - py;
    const dist = Math.hypot(dx, dy);
    if (!best || dist < best.dist) {
      const segLen = Math.sqrt(len2);
      const along = track.cum[wrap(track, ia)] + t * segLen;
      // Left of the driving direction is positive: cross(dir, offset) > 0.
      const side = abx * dy - aby * dx;
      best = { index: wrap(track, ib), dist, lateral: side >= 0 ? dist : -dist, s: along % track.length };
    }
  }
  return best;
}

/** How sharply the loop turns ahead of `index`: the heading change over `ahead` metres. */
export function curvatureAhead(track, index, ahead) {
  const a = pointAt(track, track.cum[index]);
  const b = pointAt(track, track.cum[index] + ahead);
  let turn = b.angle - a.angle;
  while (turn > Math.PI) turn -= 2 * Math.PI;
  while (turn < -Math.PI) turn += 2 * Math.PI;
  return turn;
}
