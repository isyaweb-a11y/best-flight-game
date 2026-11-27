// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s steps
// (several in a slow frame, none in a fast one), and the renderer paints what is there. The game
// moves between five screens: title, play, paused, game over and delivery complete.
//
// ?seed=N fixes the valley and the course. ?shot=start|play|ring|end (with &seed=N) stages that
// scene instead of running the loop, paints it twice and sets window.__shotReady for a screenshot.

import { BEST_KEY, COURSE, STEP } from './config.js';
import { createRandom } from './random.js';
import { createAudio } from './audio.js';
import { createWorld, EVENT_HIT, EVENT_LAND, EVENT_OVER, EVENT_RING } from './world.js';
import { ACTION_CONFIRM, ACTION_PAUSE, createInput } from './input.js';
import { createRenderer, SCREEN_LANDED, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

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
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  const view = { screen: scene.screen, best: scene.best, msg: '', msgUntil: 0, time: world.state.time };
  let painted = 0;
  function paint() {
    renderer.draw(world, view);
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
  let msg = '';
  let msgUntil = 0;
  let msgTone = '';

  // Screen readers (and anyone watching the page's text) hear the screen changes and each ring.
  function announce(message) {
    status.textContent = message;
  }

  function flash(text, tone, seconds) {
    msg = text;
    msgTone = tone;
    msgUntil = world.state.time + seconds;
  }

  function startGame() {
    audio.unlock();
    world.reset();
    accumulator = 0;
    screen = SCREEN_PLAY;
    flash('FLY THE RINGS — THEN LAND', '', 2.2);
    announce(`Playing. ${world.state.lives} lives. Fly the rings, then land on the runway.`);
  }

  function endGame() {
    screen = SCREEN_OVER;
    if (world.state.score > best) {
      best = world.state.score;
      saveBest(best);
    }
    announce(`Out of lives. Score ${world.state.score}. Best ${best}.`);
  }

  function landGame() {
    screen = SCREEN_LANDED;
    if (world.state.score > best) {
      best = world.state.score;
      saveBest(best);
    }
    announce(`Delivery complete. Score ${world.state.score}. Best ${best}.`);
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_CONFIRM) {
      audio.unlock();
      if (screen === SCREEN_TITLE || screen === SCREEN_OVER || screen === SCREEN_LANDED) startGame();
      else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_PLAY;
        announce('Playing.');
      }
    } else if (actions & ACTION_PAUSE) {
      if (screen === SCREEN_PLAY) {
        screen = SCREEN_PAUSED;
        announce('Paused.');
      } else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_PLAY;
        announce('Playing.');
      }
    }
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      world.step(STEP, { steer: 0, climb: 0, throttle: 0 }, true);
      return;
    }
    const events = world.step(STEP, input.stick(), false);
    if (events & EVENT_RING) {
      const s = world.state;
      flash(`RING ${s.ringIndex}/${COURSE.ringCount} — +500`, '', 1.6);
      audio.ring();
      announce(`Ring ${s.ringIndex} of ${COURSE.ringCount}. Score ${s.score}.`);
    }
    if (events & EVENT_LAND) {
      audio.land();
      landGame();
      return;
    }
    if (events & EVENT_HIT) {
      audio.crash();
      if (world.state.lives > 0) {
        flash(`CRASH — ${world.state.lives} ${world.state.lives === 1 ? 'LIFE' : 'LIVES'} LEFT`, 'warn', 1.8);
        announce(`Crash. ${world.state.lives} lives left.`);
      }
    }
    if (events & EVENT_OVER) endGame();
    if (world.state.fuel <= 0 && world.state.fuel + STEP > 0) {
      flash('FUEL EMPTY — GLIDING', 'warn', 2);
      announce('Fuel empty. Gliding.');
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    audio.setFlight(world.state.throttle, world.state.speed, screen === SCREEN_PLAY);
    renderer.draw(world, { screen, best, msg, msgTone, msgUntil, time: world.state.time });
  }

  // Leaving the tab pauses a running game rather than letting the valley fly by unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Skyline Courier. Press Space or click to fly.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
