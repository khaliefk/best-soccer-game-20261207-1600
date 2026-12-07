// Screenshot scenes behind ?shot=cover|title|goal|end&seed=N. Each scene stages a real
// match state and lets the genuine simulation run for a few seconds under computer control,
// so every frame is the game's own code rendering its own play — the cover an attack at
// full stretch, the title over a live demo match, the goal with confetti falling, and the
// full-time panel over a finished game. The same seed always stages the same frame.
import { PITCH, PITCH_CX, PITCH_CY } from './config.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { PHASE_FULLTIME, PHASE_GOAL } from './world.js';

const STEP = 1 / 60;
const IDLE = { mx: 0, my: 0, sprint: false, pass: false, through: false, shootHeld: false, shotRelease: false, switchPlayer: false, aim: null };

function runSeconds(world, seconds) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) world.step(STEP, IDLE);
}

function place(world, team, role, num, x, y, facing) {
  const p = world.state.players.find((pl) => pl.team === team && pl.role === role && (num === undefined || pl.num === num));
  if (!p) return null;
  p.x = x;
  p.y = y;
  p.vx = 0;
  p.vy = 0;
  if (facing !== undefined) p.facing = facing;
  return p;
}

/** Cover: Garuda's number 9 driving at the Laut box, support arriving, defence closing. */
function stageCover(world) {
  world.resetMatch(120, 'normal');
  world.state.demo = true;
  runSeconds(world, 6);
  world.state.demo = false;
  const st = world.state;
  st.score = [2, 1];
  st.remaining = 72;
  st.stats.shots = [7, 5];
  st.stats.onTarget = [4, 3];
  st.stats.passes = [31, 24];
  st.stats.tackles = [6, 5];
  st.stats.possession = [52, 38];
  st.crowd = 0.72;
  const fw = place(world, 0, 'FW', 9, 986, 356, 0.12);
  place(world, 0, 'MF', 10, 880, 292, 0.3);
  place(world, 0, 'MF', 8, 858, 462, -0.2);
  place(world, 0, 'DF', 4, 612, 268, 0.1);
  place(world, 0, 'DF', 5, 628, 492, -0.1);
  place(world, 0, 'GK', 1, 92, 384, 0);
  const dfA = place(world, 1, 'DF', 4, 1052, 318, Math.PI);
  const dfB = place(world, 1, 'DF', 5, 1062, 438, Math.PI);
  if (dfA) dfA.tackleCooldown = 3;
  if (dfB) dfB.tackleCooldown = 3;
  place(world, 1, 'MF', 8, 968, 512, Math.PI + 0.4);
  place(world, 1, 'MF', 10, 892, 216, Math.PI - 0.3);
  place(world, 1, 'FW', 9, 700, 392, Math.PI);
  place(world, 1, 'GK', 1, 1196, 376, Math.PI);
  if (fw) {
    fw.vx = 120;
    fw.vy = 18;
    st.ball.ownerId = fw.id;
    st.ball.x = fw.x + 16;
    st.ball.y = fw.y + 2;
    st.ball.lastTouchTeam = 0;
    st.activeId = fw.id;
  }
  st.charging = true;
  st.power = 0.46;
  st.phase = 'play';
  st.message = '';
  st.messageT = 0;
  runSeconds(world, 0.3);
  // Re-assert the composed moment after the warm-up steps: the striker still has the ball.
  if (fw) {
    st.ball.ownerId = fw.id;
    st.ball.x = fw.x + 16;
    st.ball.y = fw.y + 2;
    st.ball.z = 0;
    st.ball.lastTouchTeam = 0;
    st.activeId = fw.id;
    fw.vx = 130;
    fw.vy = 16;
  }
  st.charging = true;
  st.power = 0.46;
  st.crowd = 0.72;
  return { screen: SCREEN_PLAY };
}

/** Title: the panel over a demo match already in full flow. */
function stageTitle(world) {
  world.resetMatch(120, 'normal');
  world.state.demo = true;
  runSeconds(world, 9);
  // Keep playing until open play resumes, so the title never sits over a goal banner.
  for (let i = 0; i < 12 && world.state.phase !== 'play'; i += 1) runSeconds(world, 0.5);
  world.state.crowd = 0.55;
  return { screen: SCREEN_TITLE };
}

/** Goal: the ball in the net, the scorer wheeling away, confetti over the stands. */
function stageGoal(world) {
  world.resetMatch(120, 'normal');
  world.state.demo = true;
  runSeconds(world, 5);
  world.state.demo = false;
  const st = world.state;
  st.score = [3, 1];
  st.remaining = 41;
  st.stats.shots = [9, 6];
  st.stats.onTarget = [6, 4];
  st.stats.passes = [44, 33];
  st.stats.tackles = [8, 7];
  st.stats.possession = [71, 49];
  const scorer = place(world, 0, 'FW', 9, 1092, 402, 0.5);
  place(world, 0, 'MF', 10, 1006, 318, 0.2);
  place(world, 0, 'MF', 8, 972, 478, -0.2);
  place(world, 0, 'DF', 4, 640, 280, 0);
  place(world, 0, 'DF', 5, 660, 486, 0);
  place(world, 0, 'GK', 1, 92, 384, 0);
  place(world, 1, 'DF', 4, 1088, 330, Math.PI);
  place(world, 1, 'DF', 5, 1104, 446, Math.PI);
  place(world, 1, 'MF', 8, 946, 250, Math.PI);
  place(world, 1, 'MF', 10, 930, 522, Math.PI);
  place(world, 1, 'FW', 9, 688, 386, Math.PI);
  place(world, 1, 'GK', 1, 1188, 428, Math.PI);
  st.ball.x = PITCH.x + PITCH.width + 14;
  st.ball.y = PITCH_CY - 16;
  st.ball.vx = 26;
  st.ball.vy = 6;
  st.ball.z = 4;
  st.ball.ownerId = -1;
  st.ball.lastTouchTeam = 0;
  st.scorerId = scorer ? scorer.id : -1;
  st.goalTeam = 0;
  st.goalSeed = 777;
  st.phase = PHASE_GOAL;
  st.phaseT = 1.15;
  st.crowd = 1;
  st.message = '';
  st.messageT = 0;
  st.activeId = scorer ? scorer.id : -1;
  return { screen: SCREEN_PLAY };
}

/** End: full time, Garuda champions 3-2, the stats of a proper match behind the panel. */
function stageEnd(world) {
  world.resetMatch(120, 'normal');
  world.state.demo = true;
  runSeconds(world, 7);
  world.state.demo = false;
  const st = world.state;
  st.score = [3, 2];
  st.remaining = 0;
  st.stats.shots = [11, 9];
  st.stats.onTarget = [7, 5];
  st.stats.passes = [58, 47];
  st.stats.tackles = [10, 9];
  st.stats.saves = [3, 4];
  st.stats.possession = [66, 54];
  st.phase = PHASE_FULLTIME;
  st.phaseT = 1;
  st.crowd = 0.85;
  st.ball.x = PITCH_CX + 40;
  st.ball.y = PITCH_CY + 30;
  st.ball.ownerId = -1;
  st.message = '';
  st.messageT = 0;
  return { screen: SCREEN_OVER };
}

export function stageShot(name, world) {
  if (name === 'title') return stageTitle(world);
  if (name === 'goal') return stageGoal(world);
  if (name === 'end') return stageEnd(world);
  return stageCover(world);
}
