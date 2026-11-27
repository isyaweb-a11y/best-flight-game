// The screenshot scenes behind ?shot=start|play|ring|end. Each one flies the real rules forward
// from a fresh world for a fixed number of steps, steered by the autopilot (aim at the next ring,
// then at the runway), so the frame is what a short game really looks like and the same seed
// always gives the same frame.

import { STEP } from './config.js';
import { EVENT_LAND, EVENT_OVER } from './world.js';
import { SCREEN_LANDED, SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 5;
const PLAY_SECONDS = 24;
const RING_SECONDS = 13;
const END_LIMIT_SECONDS = 300;

/**
 * Set `world` to the named scene (start, play, ring or end; any other name is start) and return
 * the screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'play' && name !== 'ring' && name !== 'end') {
    for (let index = 0; index < START_SECONDS / STEP; index += 1) world.step(STEP, { steer: 0, climb: 0, throttle: 0 }, true);
    return { screen: SCREEN_TITLE, best: 0 };
  }
  const limit = name === 'end' ? END_LIMIT_SECONDS : name === 'ring' ? RING_SECONDS : PLAY_SECONDS;
  let landed = false;
  let over = false;
  for (let index = 0; index < limit / STEP; index += 1) {
    const auto = world.autopilot();
    const events = world.step(STEP, auto, false);
    if (events & EVENT_LAND) {
      landed = true;
      break;
    }
    if (events & EVENT_OVER) {
      over = true;
      break;
    }
  }
  if (landed) return { screen: SCREEN_LANDED, best: world.state.score };
  if (over) return { screen: SCREEN_OVER, best: world.state.score };
  return { screen: SCREEN_PLAY, best: world.state.score };
}
