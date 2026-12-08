// Headless tuning sim for Kampung Cup (Node, no deps).
// Protocol (judge-style): static shooter centred 220px from the right goal,
// aim swept across the mouth, 42 shots per power (14 aims x 3 seeds).
// Plus: tame shot 0.25 @350px, full power 1.0 @200px, Easy/Normal/Hard
// comparison, and a simple human-bot playing full 120s Normal matches.
import { createRandom } from '../game/src/random.js';
import { createWorld } from '../game/src/world.js';
import { GOAL, PITCH, PITCH_CY } from '../game/src/config.js';

const STEP = 1 / 60;
const GOAL_X = PITCH.x + PITCH.width;
const idle = () => ({ mx: 0, my: 0, sprint: false, pass: false, through: false, shootHeld: false, shotRelease: false, switchPlayer: false, aim: null });

function staticShot({ difficulty, power, dist, aimOff, seed }) {
  const world = createWorld(createRandom(seed));
  world.resetMatch(120, difficulty);
  const st = world.state;
  st.phase = 'play';
  st.phaseT = 0;
  const shooter = st.players.find((p) => p.team === 0 && p.role === 'FW');
  const keeper = st.players.find((p) => p.team === 1 && p.role === 'GK');
  const sx = GOAL_X - dist;
  shooter.x = sx; shooter.y = PITCH_CY; shooter.vx = 0; shooter.vy = 0; shooter.kickCooldown = 0; shooter.stamina = 1;
  keeper.x = GOAL_X - 16; keeper.y = PITCH_CY; keeper.vx = 0; keeper.vy = 0; keeper.stamina = 1;
  keeper.keeperSeenShot = false; keeper.keeperReactT = 0; keeper.keeperErr = 0; keeper.diveT = 0;
  // Park everyone else far from the shot lane and pin them there.
  const parked = [];
  for (const p of st.players) {
    if (p.id === shooter.id || p.id === keeper.id) continue;
    p.x = PITCH.x + 40 + (p.id % 5) * 30;
    p.y = p.id % 2 ? PITCH.y + 24 : PITCH.y + PITCH.height - 24;
    p.vx = 0; p.vy = 0; p.kickCooldown = 99;
    parked.push({ p, x: p.x, y: p.y });
  }
  st.ball.x = sx + 15; st.ball.y = PITCH_CY; st.ball.ownerId = shooter.id; st.ball.shotByTeam = -1;
  st.activeId = shooter.id;
  const savesBefore = st.stats.saves[1];
  world.doShoot(shooter, power, { active: true, x: GOAL_X, y: PITCH_CY + aimOff });
  for (let i = 0; i < 60 * 3; i += 1) {
    for (const { p, x, y } of parked) { p.x = x; p.y = y; p.vx = 0; p.vy = 0; p.kickCooldown = 99; }
    shooter.x = sx; shooter.y = PITCH_CY; shooter.vx = 0; shooter.vy = 0;
    world.step(STEP, idle());
    if (st.score[0] > 0) return 'goal';
    if (st.stats.saves[1] > savesBefore) return 'saved';
    if (st.ball.ownerId === keeper.id) return 'saved';
    if (st.phase === 'restart') return 'out';
    if (st.ball.ownerId >= 0 && st.ball.ownerId !== shooter.id) return 'saved';
    if (Math.abs(st.ball.vx) < 5 && Math.abs(st.ball.vy) < 5 && st.ball.ownerId === -1 && i > 30) return 'dead';
  }
  return 'dead';
}

function sweep(difficulty, power, dist) {
  const aims = [];
  for (let i = 0; i < 14; i += 1) aims.push(-52 + i * 8);
  let goals = 0; let total = 0; const detail = {};
  for (const aimOff of aims) {
    for (let s = 0; s < 3; s += 1) {
      const r = staticShot({ difficulty, power, dist, aimOff, seed: 1000 + s * 7919 + Math.round(aimOff + 52) * 13 });
      total += 1;
      detail[r] = (detail[r] || 0) + 1;
      if (r === 'goal') goals += 1;
    }
  }
  return { goals, total, detail };
}

function cornerSweep(difficulty, power, dist) {
  // 64 shots: 32 aims in the outer thirds x 2 seeds
  let goals = 0; let total = 0;
  for (let i = 0; i < 32; i += 1) {
    const side = i < 16 ? -1 : 1;
    const aimOff = side * (36 + (i % 16) * 1.2);
    for (let s = 0; s < 2; s += 1) {
      const r = staticShot({ difficulty, power, dist, aimOff, seed: 555 + s * 3313 + i * 7 });
      total += 1; if (r === 'goal') goals += 1;
    }
  }
  return { goals, total };
}

function botMatch(seed) {
  const world = createWorld(createRandom(seed));
  world.resetMatch(120, 'normal');
  const st = world.state;
  let chargeT = 0; let charging = false; let aimY = PITCH_CY;
  for (let i = 0; i < 60 * 140; i += 1) {
    if (st.phase === 'fulltime') break;
    const active = st.activeId >= 0 ? st.players[st.activeId] : null;
    const ball = st.ball;
    const ctl = idle();
    if (active && st.phase === 'play') {
      const keeper = st.players.find((p) => p.team === 1 && p.role === 'GK');
      const hasBall = ball.ownerId === active.id;
      if (hasBall) {
        const distGoal = Math.hypot(GOAL_X - active.x, PITCH_CY - active.y);
        const presser = st.players.filter((p) => p.team === 1 && p.role !== 'GK')
          .sort((a, b) => Math.hypot(a.x - active.x, a.y - active.y) - Math.hypot(b.x - active.x, b.y - active.y))[0];
        const pressDist = presser ? Math.hypot(presser.x - active.x, presser.y - active.y) : 999;
        if (!charging && Math.abs(active.y - PITCH_CY) < 190 && (distGoal < 250 || (distGoal < 320 && pressDist < 70))) {
          charging = true; chargeT = 0;
          aimY = PITCH_CY + (keeper.y < PITCH_CY ? GOAL.mouthHalf - 6 : -(GOAL.mouthHalf - 6));
        }
        if (charging) {
          chargeT += STEP;
          ctl.shootHeld = true;
          ctl.aim = { active: true, x: GOAL_X, y: aimY, down: true };
          const wantCharge = st.stats.shots[0] % 2 === 0 ? 0.3 : 0.4;
          if (chargeT >= wantCharge) { ctl.shootHeld = false; ctl.shotRelease = true; charging = false; }
        } else if (pressDist < 58 && distGoal > 300) {
          // Lay it off to a mate ahead instead of running into the press.
          ctl.pass = true; ctl.aim = { active: true, x: active.x + 200, y: active.y + (active.y < PITCH_CY ? 60 : -60), down: false };
          ctl.mx = 1; ctl.my = 0;
        } else {
          // Dribble at goal, veering away from the nearest presser.
          let tx = GOAL_X - 40; let ty = PITCH_CY + (active.y < PITCH_CY ? 26 : -26);
          if (presser && pressDist < 130) {
            const away = Math.atan2(active.y - presser.y, active.x - presser.x);
            tx = active.x + Math.cos(away) * 80 + 90;
            ty = active.y + Math.sin(away) * 80;
          }
          const dx = tx - active.x; const dy = ty - active.y; const len = Math.hypot(dx, dy) || 1;
          ctl.mx = dx / len; ctl.my = dy / len; ctl.sprint = pressDist > 80;
        }
      } else {
        charging = false;
        const dx = ball.x - active.x; const dy = ball.y - active.y; const len = Math.hypot(dx, dy) || 1;
        ctl.mx = dx / len; ctl.my = dy / len; ctl.sprint = len > 90;
        if (ball.ownerId >= 0 && st.players[ball.ownerId].team === 1 && len < 34) ctl.pass = true; // tackle
      }
    }
    world.step(STEP, ctl);
  }
  return { score: [...st.score], shots: [...st.stats.shots], onTarget: [...st.stats.onTarget], saves: [...st.stats.saves] };
}

const out = {};
for (const diff of ['easy', 'normal', 'hard']) {
  out[diff] = {};
  for (const power of [0.5, 0.625, 0.75, 1.0]) {
    const r = sweep(diff, power, 220);
    out[diff][power] = r;
    console.log(`${diff} power=${power} @220px: ${r.goals}/${r.total} goals`, JSON.stringify(r.detail));
  }
}
const tame = sweep('normal', 0.25, 350);
console.log(`normal power=0.25 @350px: ${tame.goals}/${tame.total} goals`, JSON.stringify(tame.detail));
const full200 = sweep('normal', 1.0, 200);
console.log(`normal power=1.0 @200px: ${full200.goals}/${full200.total} goals`, JSON.stringify(full200.detail));
const corners = cornerSweep('normal', 0.625, 220);
console.log(`normal corner sweep power=0.625 @220px: ${corners.goals}/${corners.total} goals`);
for (const seed of [11, 22, 33]) {
  const r = botMatch(seed);
  console.log(`bot seed${seed}: score ${r.score[0]}-${r.score[1]} shots ${r.shots[0]}-${r.shots[1]} onTarget ${r.onTarget[0]}-${r.onTarget[1]} saves ${r.saves[0]}-${r.saves[1]}`);
}
