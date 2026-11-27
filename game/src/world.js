// The valley, the course and the courier's flight: a seeded heightmap the renderer samples,
// eight rings down the valley and a runway at its end, and the fixed-step flight model.
//
// The world is a valley that winds along +z. Its centreline curves gently, the walls rise on
// both sides, and a river meanders beside the course. The heightmap is cached once per world
// (a grid of cells, bilinearly sampled), so the renderer can ask for the ground height thousands
// of times a frame without re-evaluating the noise.

import { COURSE, FUEL_PER_RING, FUEL_START, LIVES, PLANE, STEP, TERRAIN, VALLEY } from './config.js';
import { createRandom, hash2, smooth } from './random.js';

export const EVENT_RING = 1;
export const EVENT_HIT = 2;
export const EVENT_OVER = 4;
export const EVENT_LAND = 8;

/** The valley's centreline at distance z along the course. */
export function centreline(z) {
  return VALLEY.centreAmp1 * Math.sin(z * VALLEY.centreFreq1) + VALLEY.centreAmp2 * Math.sin(z * VALLEY.centreFreq2 + 1.7);
}

/** The river's centreline: it meanders beside the course, never under the runway. */
export function riverline(z) {
  return centreline(z) + 64 * Math.sin(z * 0.0021 + 0.6) + 18;
}

/** Smooth value noise in [0, 1) from the integer hash, bilinearly interpolated. */
function valueNoise(x, z, cell) {
  const gx = x / cell;
  const gz = z / cell;
  const x0 = Math.floor(gx);
  const z0 = Math.floor(gz);
  const fx = smooth(gx - x0);
  const fz = smooth(gz - z0);
  const a = hash2(x0, z0);
  const b = hash2(x0 + 1, z0);
  const c = hash2(x0, z0 + 1);
  const d = hash2(x0 + 1, z0 + 1);
  return a + (b - a) * fx + (c - a) * fz + (a - b - c + d) * fx * fz;
}

function wallProfile(d) {
  if (d <= VALLEY.wallStart) return 0;
  const t = Math.min(1, (d - VALLEY.wallStart) / (VALLEY.wallFull - VALLEY.wallStart));
  return smooth(t);
}

/** The raw ground height at (x, z), before the heightmap cache. */
function rawHeight(x, z, rng) {
  const c = centreline(z);
  const d = Math.abs(x - c);
  const hills = VALLEY.hillAmp * (valueNoise(x, z, 90) * 0.7 + valueNoise(x, z, 34) * 0.3);
  const wall = wallProfile(d) * VALLEY.wallHeight * (0.65 + 0.7 * valueNoise(x * 0.4, z * 0.4, 160));
  let h = hills * (0.35 + 0.65 * wallProfile(d)) + wall;
  // The river cuts a channel beside the course.
  const rd = Math.abs(x - riverline(z));
  if (rd < VALLEY.riverHalfWidth + 10) {
    const t = smooth(Math.min(1, Math.max(0, (rd - VALLEY.riverHalfWidth) / 10)));
    h = VALLEY.riverDepth + (h - VALLEY.riverDepth) * t;
  }
  // The runway is flat ground, blended at its edges.
  if (z >= COURSE.runwayZ0 - 24 && z <= COURSE.runwayZ1 + 24) {
    const edge = Math.min(1, Math.min(z - (COURSE.runwayZ0 - 24), COURSE.runwayZ1 + 24 - z) / 24);
    const lateral = Math.abs(x - centreline(z));
    const lt = smooth(Math.min(1, Math.max(0, (lateral - (COURSE.runwayHalfWidth + 4)) / 14)));
    h *= 1 - edge * (1 - lt);
  }
  return h;
}

/** Where ring i waits: a fixed point above the valley floor, alternating sides. */
export function ringAt(i) {
  const z = COURSE.firstRingZ + i * COURSE.ringSpacing;
  const x = centreline(z) + 30 * Math.sin(i * 2.1);
  const y = 27 + 17 * Math.sin(i * 1.35);
  return { x, y, z, r: COURSE.ringRadius };
}

export function createWorld(random) {
  const rng = random ?? createRandom(1);
  // The heightmap cache: one value per cell over the whole course.
  const nx = Math.ceil((TERRAIN.spanX * 2) / TERRAIN.cell) + 1;
  const nz = Math.ceil(TERRAIN.spanZ / TERRAIN.cell) + 1;
  const heights = new Float32Array(nx * nz);
  for (let iz = 0; iz < nz; iz += 1) {
    for (let ix = 0; ix < nx; ix += 1) {
      heights[iz * nx + ix] = rawHeight(-TERRAIN.spanX + ix * TERRAIN.cell, iz * TERRAIN.cell, rng);
    }
  }
  // Clouds drift nowhere: fixed puffs above the valley, placed once per seed.
  const clouds = [];
  for (let i = 0; i < 30; i += 1) {
    const z = 200 + rng() * 4400;
    clouds.push({
      x: centreline(z) + (rng() - 0.5) * 700,
      y: 130 + rng() * 90,
      z,
      rx: 55 + rng() * 90,
      ry: 14 + rng() * 12,
    });
  }

  const state = freshState();

  function freshState() {
    return {
      x: centreline(0),
      z: 0,
      alt: 30,
      heading: 0,
      pitch: 0,
      bank: 0,
      throttle: 0.55,
      speed: 60,
      fuel: FUEL_START,
      lives: LIVES,
      score: 0,
      ringIndex: 0,
      flash: 0,
      time: 0,
      crashed: false,
      landed: false,
      rings: Array.from({ length: COURSE.ringCount }, (_, i) => ringAt(i)),
    };
  }

  /** Bilinear sample of the cached heightmap; beyond its edges the valley keeps rising. */
  function groundHeight(x, z) {
    const gx = (x + TERRAIN.spanX) / TERRAIN.cell;
    const gz = z / TERRAIN.cell;
    const x0 = Math.max(0, Math.min(nx - 2, Math.floor(gx)));
    const z0 = Math.max(0, Math.min(nz - 2, Math.floor(gz)));
    const fx = Math.max(0, Math.min(1, gx - x0));
    const fz = Math.max(0, Math.min(1, gz - z0));
    const a = heights[z0 * nx + x0];
    const b = heights[z0 * nx + x0 + 1];
    const c = heights[(z0 + 1) * nx + x0];
    const d = heights[(z0 + 1) * nx + x0 + 1];
    return a + (b - a) * fx + (c - a) * fz + (a - b - c + d) * fx * fz;
  }

  function reset() {
    Object.assign(state, freshState());
  }

  /** Put the courier back at the last ring it cleared, wings level, engine running. */
  function respawn() {
    const last = state.ringIndex === 0 ? { x: centreline(0), y: 30, z: 0 } : state.rings[state.ringIndex - 1];
    state.x = last.x;
    state.z = last.z + 60;
    state.alt = Math.max(last.y, groundHeight(last.x, last.z + 60) + 22);
    state.heading = 0;
    state.pitch = 0;
    state.bank = 0;
    state.speed = PLANE.minSpeed + 26;
    state.throttle = 0.6;
    state.fuel = Math.max(state.fuel, 45);
    state.crashed = false;
    state.flash = 0;
  }

  /**
   * Advance one fixed step. `stick` is { steer: -1..1, climb: -1..1, throttle: -1..1 } and
   * `attract` keeps the world alive behind the title screen. Returns an EVENT_* bitmask.
   */
  function step(dt, stick, attract) {
    if (state.landed || state.crashed) return 0;
    const s = state;
    s.time += dt;
    if (s.flash > 0) s.flash -= dt;

    if (attract) {
      // The title screen's slow flyover: the valley drifts past on its own.
      s.z += 42 * dt;
      s.heading = Math.sin(s.z * 0.0011) * 0.12;
      s.alt = 34 + Math.sin(s.z * 0.002) * 4;
      s.bank = Math.sin(s.z * 0.0011 + 0.4) * 0.2;
      if (s.z > 900) s.z = 0;
      return 0;
    }

    s.throttle = Math.max(0, Math.min(1, s.throttle + stick.throttle * dt * 0.9));
    const engineOut = s.fuel <= 0;
    if (engineOut) s.throttle = 0;
    s.fuel = Math.max(0, s.fuel - dt);

    const targetBank = stick.steer * PLANE.maxBank;
    s.bank += (targetBank - s.bank) * Math.min(1, PLANE.bankEase * dt);
    const targetPitch = stick.climb * PLANE.maxPitch;
    s.pitch += (targetPitch - s.pitch) * Math.min(1, PLANE.pitchEase * dt);

    s.heading += s.bank * PLANE.turnRate * dt;
    s.speed = PLANE.minSpeed + s.throttle * (PLANE.maxSpeed - PLANE.minSpeed);
    const vertical = s.speed * Math.sin(s.pitch) - (s.throttle < 0.15 ? PLANE.sinkRate : 0);
    s.alt += vertical * dt;
    const prevZ = s.z;
    s.x += s.speed * Math.sin(s.heading) * dt;
    s.z += s.speed * Math.cos(s.heading) * dt;

    // Flying through the next ring: crossing its plane close to its centre.
    const ring = s.rings[s.ringIndex];
    if (ring && prevZ < ring.z && s.z >= ring.z) {
      const dx = s.x - ring.x;
      const dy = s.alt - ring.y;
      if (Math.hypot(dx, dy) < ring.r) {
        s.score += COURSE.ringPoints;
        s.fuel = Math.min(FUEL_START, s.fuel + FUEL_PER_RING);
        s.flash = 0.9;
        s.ringIndex += 1;
        return EVENT_RING;
      }
    }

    const ground = groundHeight(s.x, s.z);
    const onRunway =
      s.z >= COURSE.runwayZ0 && s.z <= COURSE.runwayZ1 && Math.abs(s.x - centreline(s.z)) < COURSE.runwayHalfWidth + 6;
    if (s.alt <= ground + 1.5) {
      if (onRunway && s.ringIndex >= COURSE.ringCount && s.speed <= COURSE.landMaxSpeed && Math.abs(s.x - centreline(s.z)) <= COURSE.landMaxOffset && s.pitch < 0.12) {
        s.landed = true;
        s.alt = ground + 1.5;
        s.score += 1000 + Math.max(0, Math.round((FUEL_START - s.time) * 5));
        return EVENT_LAND;
      }
      return crash();
    }
    // Past the runway with the course unfinished is the end of the valley: turn back is not an
    // option, so a miss costs a life and the courier returns to the last ring.
    if (s.z > COURSE.runwayZ1 + 120) return crash();
    return 0;
  }

  function crash() {
    const s = state;
    s.lives -= 1;
    if (s.lives <= 0) {
      s.crashed = true;
      return EVENT_HIT | EVENT_OVER;
    }
    respawn();
    return EVENT_HIT;
  }

  /** The autopilot's stick for the next ring (or the runway): used by the screenshot scenes. */
  function autopilot() {
    const s = state;
    if (s.ringIndex >= COURSE.ringCount) {
      // Final approach: stay well clear of the valley floor, then flare onto the strip.
      const g = groundHeight(s.x, s.z);
      const thresholdZ = COURSE.runwayZ0 + 150;
      const dist = Math.max(0, thresholdZ - s.z);
      const wantAlt = dist > 250 ? g + 8 : g + 1.2;
      const dx = centreline(thresholdZ) - s.x;
      const wantHeading = Math.atan2(dx, Math.max(40, dist));
      let dh = wantHeading - s.heading;
      while (dh > Math.PI) dh -= Math.PI * 2;
      while (dh < -Math.PI) dh += Math.PI * 2;
      const steer = Math.max(-1, Math.min(1, dh * 3.2));
      const climb = Math.max(-0.35, Math.min(1, (wantAlt - s.alt) * 0.06));
      const throttle = s.speed > 68 ? -1 : s.speed < 52 ? 1 : 0;
      return { steer, climb, throttle };
    }
    const target = s.rings[s.ringIndex];
    const dx = target.x - s.x;
    const dz = Math.max(40, target.z - s.z);
    const wantHeading = Math.atan2(dx, dz);
    let dh = wantHeading - s.heading;
    while (dh > Math.PI) dh -= Math.PI * 2;
    while (dh < -Math.PI) dh += Math.PI * 2;
    const steer = Math.max(-1, Math.min(1, dh * 3.2));
    const dy = target.y - s.alt;
    const climb = Math.max(-1, Math.min(1, dy * 0.05));
    return { steer, climb, throttle: s.throttle < 0.72 ? 1 : 0 };
  }

  return {
    state,
    clouds,
    groundHeight,
    reset,
    step,
    autopilot,
    centreline,
    riverline,
  };
}
