// Boot and the one loop for Kampung Cup: input is read every frame, the match advances in
// fixed 1/60 s steps, and the renderer paints what is there. Screens: title (a live demo
// match behind the panel), play, paused and full time. Sound follows the world's events.
// ?seed=N fixes the match randomness; ?shot=cover|title|goal|end stages a screenshot scene,
// paints it twice and sets window.__shotReady. window.__gameState always mirrors the match
// so headless checks can watch the clock, score and phase move.
import { MATCH_LENGTHS } from './config.js';
import { createRandom } from './random.js';
import { createWorld, PHASE_FULLTIME } from './world.js';
import {
  EDGE_CONFIRM,
  EDGE_MUTE,
  EDGE_PASS,
  EDGE_PAUSE,
  EDGE_RESTART,
  EDGE_SHOT_RELEASE,
  EDGE_SWITCH,
  EDGE_THROUGH,
  createInput,
} from './input.js';
import { SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, createRenderer, endButtons, pauseButtons, titleButtons } from './render.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

const STEP = 1 / 60;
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

const ui = {
  duration: MATCH_LENGTHS[1],
  difficulty: 'normal',
  muted: false,
  clockText: '2:00',
  possessionPct: 50,
  aim: null,
};

function publishState(screen) {
  const st = world.state;
  window.__gameState = {
    screen,
    phase: st.phase,
    score: [...st.score],
    remaining: Math.round(st.remaining * 10) / 10,
    clock: world.clockText(),
    ball: { x: Math.round(st.ball.x), y: Math.round(st.ball.y), owner: st.ball.ownerId },
    activeId: st.activeId,
    shots: [...st.stats.shots],
    passes: [...st.stats.passes],
  };
  status.textContent = `Kampung Cup: Garuda ${st.score[0]}, Laut ${st.score[1]}, clock ${world.clockText()}, ${st.phase}`;
}

function refreshUi(screen) {
  ui.clockText = world.clockText();
  ui.possessionPct = world.possessionPct();
  ui.muted = audio.isMuted();
  publishState(screen);
}

function playEvents() {
  for (const event of world.state.events) {
    if (event.kind === 'whistle') audio.whistle(event.long);
    else if (event.kind === 'kick') audio.kick(event.power || 0.4);
    else if (event.kind === 'tackle') audio.tackle();
    else if (event.kind === 'post') audio.post();
    else if (event.kind === 'save') audio.save();
    else if (event.kind === 'goal') audio.goal();
  }
  audio.setCrowd(world.state.crowd);
}

function runShot(name) {
  const scene = stageShot(name, world);
  ui.aim = name === 'cover' ? { x: 1160, y: 350, active: true, down: false } : null;
  refreshUi(scene.screen);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, ui);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function hitButton(buttons, click) {
  if (!click) return null;
  for (const button of buttons) {
    if (click.x >= button.x && click.x <= button.x + button.w && click.y >= button.y && click.y <= button.y + button.h) {
      return button.id;
    }
  }
  return null;
}

function runGame() {
  const input = createInput(canvas, renderer.toLogical);
  let screen = SCREEN_TITLE;
  world.resetMatch(ui.duration, ui.difficulty);
  world.state.demo = true;
  let accumulator = 0;
  let last = performance.now();
  let mouseDownAt = 0;
  let mouseWasDown = false;

  function startMatch() {
    audio.unlock();
    audio.click();
    world.state.demo = false;
    world.resetMatch(ui.duration, ui.difficulty);
    screen = SCREEN_PLAY;
  }

  function backToTitle() {
    world.resetMatch(ui.duration, ui.difficulty);
    world.state.demo = true;
    screen = SCREEN_TITLE;
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const frameSeconds = Math.min(MAX_FRAME, (now - last) / 1000);
    last = now;
    const edges = input.takeEdges();
    const digit = input.takeDigit();
    const click = input.takeClick();
    ui.aim = input.aim();
    if (edges || click) audio.unlock();
    if (edges & EDGE_MUTE) audio.setMuted(!audio.isMuted());

    if (screen === SCREEN_TITLE) {
      if (digit === 'Digit1') ui.duration = MATCH_LENGTHS[0];
      if (digit === 'Digit2') ui.duration = MATCH_LENGTHS[1];
      if (digit === 'Digit3') ui.duration = MATCH_LENGTHS[2];
      const hit = hitButton(titleButtons(ui), click);
      if (hit && hit.startsWith('dur-')) { ui.duration = Number(hit.slice(4)); audio.click(); }
      if (hit && hit.startsWith('diff-')) { ui.difficulty = hit.slice(5); audio.click(); }
      if (hit === 'start' || (edges & EDGE_CONFIRM && !digit)) startMatch();
      accumulator += frameSeconds;
      while (accumulator >= STEP) {
        world.step(STEP, idleControl());
        accumulator -= STEP;
      }
      playEvents();
    } else if (screen === SCREEN_PLAY) {
      if (edges & EDGE_PAUSE) screen = SCREEN_PAUSED;
      else if (edges & EDGE_RESTART) startMatch();
      else {
        const control = buildControl(input, edges, click);
        accumulator += frameSeconds;
        let first = true;
        while (accumulator >= STEP) {
          world.step(STEP, first ? control : heldControl(input));
          first = false;
          accumulator -= STEP;
        }
        playEvents();
        if (world.state.phase === PHASE_FULLTIME) screen = SCREEN_OVER;
      }
    } else if (screen === SCREEN_PAUSED) {
      const hit = hitButton(pauseButtons(), click);
      if (hit === 'resume' || (edges & EDGE_PAUSE)) screen = SCREEN_PLAY;
      else if (hit === 'restart' || (edges & EDGE_RESTART)) startMatch();
      else if (hit === 'menu') backToTitle();
    } else if (screen === SCREEN_OVER) {
      const hit = hitButton(endButtons(), click);
      if (hit === 'again' || (edges & EDGE_RESTART) || (edges & EDGE_CONFIRM)) startMatch();
      else if (hit === 'menu' || (edges & EDGE_PAUSE)) backToTitle();
      accumulator += frameSeconds;
      while (accumulator >= STEP) {
        world.step(STEP, idleControl());
        accumulator -= STEP;
      }
    }

    refreshUi(screen);
    renderer.draw(world.state, screen, ui);
  }

  function idleControl() {
    return { mx: 0, my: 0, sprint: false, pass: false, through: false, shootHeld: false, shotRelease: false, switchPlayer: false, aim: null };
  }

  function heldControl(inp) {
    const move = inp.move();
    return {
      mx: move.x,
      my: move.y,
      sprint: inp.sprinting(),
      pass: false,
      through: false,
      shootHeld: inp.shootHeld(),
      shotRelease: false,
      switchPlayer: false,
      aim: inp.aim(),
    };
  }

  function buildControl(inp, edges, click) {
    const control = heldControl(inp);
    control.pass = (edges & EDGE_PASS) !== 0;
    control.through = (edges & EDGE_THROUGH) !== 0;
    control.switchPlayer = (edges & EDGE_SWITCH) !== 0;
    control.shotRelease = (edges & EDGE_SHOT_RELEASE) !== 0;
    // Mouse: a quick click passes toward the aim point; press-and-hold charges a shot.
    const aim = inp.aim();
    if (aim.down && !mouseWasDown) mouseDownAt = performance.now();
    if (!aim.down && mouseWasDown && control.shotRelease) {
      const heldMs = performance.now() - mouseDownAt;
      if (heldMs < 200) {
        control.shotRelease = false;
        control.pass = true;
        world.state.charging = false;
        world.state.power = 0;
      }
    }
    mouseWasDown = aim.down;
    void click;
    return control;
  }

  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
