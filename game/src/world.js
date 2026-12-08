// Match rules and state for Kampung Cup: kickoffs, the clock, goals and celebrations,
// throw-ins, corners and goal kicks, passing, through balls, charged shots that rise,
// tackles and pressing, keeper saves, stamina, stats and the full-time whistle (with a
// golden-goal finish when the scores are level). Drawing and sound live elsewhere; this
// module only reports what happened through state.events so main.js can react.
import { BALL, DIFFICULTY, GOAL, MATCH_LENGTHS, PITCH, PITCH_CX, PITCH_CY, RUNNER } from './config.js';
import { ballBoundary, ballSpeed, createBall, kickBall, placeBall, stepLooseBall } from './ball.js';
import {
  attackDir,
  attackGoalX,
  createPlayers,
  distance,
  moveByDirection,
  moveToward,
  nearestTo,
  ownGoalX,
  resetFormation,
  separatePlayers,
  teamPlayers,
  thinkKeeper,
  thinkOutfield,
} from './players.js';

export const PHASE_KICKOFF = 'kickoff';
export const PHASE_PLAY = 'play';
export const PHASE_GOAL = 'goal';
export const PHASE_RESTART = 'restart';
export const PHASE_FULLTIME = 'fulltime';

const KICKOFF_SECONDS = 1.1;
const GOAL_SECONDS = 3.0;
const RESTART_SECONDS = 1.0;
const GOLDEN_SECONDS = 30;

export function createWorld(random) {
  const players = createPlayers(random);
  const ball = createBall();
  const state = {
    players,
    ball,
    phase: PHASE_KICKOFF,
    phaseT: 0,
    time: 0,
    duration: MATCH_LENGTHS[1],
    remaining: MATCH_LENGTHS[1],
    difficulty: 'normal',
    score: [0, 0],
    activeId: -1,
    power: 0,
    charging: false,
    chargeJostle: 0,
    demo: false,
    goldenGoal: false,
    goldenRemaining: 0,
    message: '',
    messageT: 0,
    restartLabel: '',
    crowd: 0.25,
    shake: 0,
    goalTeam: -1,
    goalSeed: 1,
    scorerId: -1,
    events: [],
    stats: freshStats(),
    chaser: [null, null],
    presser: [null, null],
    container: [null, null],
  };

  function freshStats() {
    return {
      shots: [0, 0],
      onTarget: [0, 0],
      passes: [0, 0],
      tackles: [0, 0],
      possession: [0, 0],
      saves: [0, 0],
    };
  }

  function diff() {
    return DIFFICULTY[state.difficulty];
  }

  function emit(kind, data) {
    state.events.push({ kind, ...(data || {}) });
  }

  function say(text, seconds) {
    state.message = text;
    state.messageT = seconds || 1.6;
  }

  function activePlayer() {
    return state.activeId >= 0 ? players[state.activeId] : null;
  }

  function ballOwner() {
    return ball.ownerId >= 0 ? players[ball.ownerId] : null;
  }

  /** Starts a fresh match: 0-0, full clock, kickoff to the home side. */
  function resetMatch(duration, difficulty) {
    state.duration = duration || MATCH_LENGTHS[1];
    state.difficulty = difficulty || 'normal';
    state.remaining = state.duration;
    state.score = [0, 0];
    state.stats = freshStats();
    state.goldenGoal = false;
    state.goldenRemaining = 0;
    state.crowd = 0.3;
    state.goalTeam = -1;
    state.scorerId = -1;
    startKickoff(0);
    emit('whistle', { long: false });
    say('KICK OFF', 1.2);
  }

  function startKickoff(team) {
    resetFormation(players, team);
    placeBall(ball, PITCH_CX, PITCH_CY);
    const taker = players.find((p) => p.team === team && p.role === 'FW');
    ball.ownerId = taker ? taker.id : -1;
    ball.lastTouchTeam = team;
    state.phase = PHASE_KICKOFF;
    state.phaseT = 0;
    state.power = 0;
    state.charging = false;
    pickActive(true);
  }

  /** Chooses the human's controlled player: the carrier, else the outfielder nearest the ball. */
  function pickActive(force) {
    if (state.demo) {
      state.activeId = -1;
      return;
    }
    const owner = ballOwner();
    if (owner && owner.team === 0 && owner.role !== 'GK') {
      state.activeId = owner.id;
      return;
    }
    if (!force && state.activeId >= 0) {
      const current = players[state.activeId];
      const nearest = nearestTo(players, 0, ball.x, ball.y, 'GK');
      if (nearest && current && distance(current, ball) - distance(nearest, ball) < 90) return;
    }
    const nearest = nearestTo(players, 0, ball.x, ball.y, 'GK');
    state.activeId = nearest ? nearest.id : -1;
  }

  function cycleActive() {
    if (state.demo) return;
    const mates = teamPlayers(players, 0).filter((p) => p.role !== 'GK');
    mates.sort((a, b) => distance(a, ball) - distance(b, ball));
    const idx = mates.findIndex((p) => p.id === state.activeId);
    const next = mates[(idx + 1) % mates.length];
    if (next) state.activeId = next.id;
  }

  /** Picks the best pass target: aim direction first, then openness and forward progress. */
  function choosePassTarget(from, aim, through) {
    const mates = teamPlayers(players, from.team).filter((p) => p.id !== from.id && p.role !== 'GK');
    const dir = attackDir(from.team);
    let best = null;
    let bestScore = -Infinity;
    for (const mate of mates) {
      const dx = mate.x - from.x;
      const dy = mate.y - from.y;
      const dist = Math.hypot(dx, dy) || 1;
      let score = 0;
      if (aim && aim.active) {
        const ax = aim.x - from.x;
        const ay = aim.y - from.y;
        const alen = Math.hypot(ax, ay) || 1;
        score += ((dx * ax + dy * ay) / (dist * alen)) * 260;
        score -= Math.abs(dist - alen) * 0.12;
      } else {
        score += Math.cos(Math.atan2(dy, dx) - from.facing) * 130;
      }
      score += dx * dir * (through ? 0.55 : 0.3);
      const marker = nearestTo(players, 1 - from.team, mate.x, mate.y, 'GK');
      if (marker) score += Math.min(120, distance(mate, marker)) * 0.7;
      score -= dist * 0.08;
      if (through && mate.role === 'FW') score += 60;
      if (score > bestScore) {
        bestScore = score;
        best = mate;
      }
    }
    return best;
  }

  /** Ground pass with a lead: the ball is played ahead of the receiver so the move flows. */
  function doPass(from, aim, through) {
    const target = choosePassTarget(from, aim, through);
    if (!target) return false;
    const dir = attackDir(from.team);
    let tx = target.x;
    let ty = target.y;
    const dist = Math.hypot(tx - from.x, ty - from.y);
    const travel = dist / 430;
    tx += target.vx * travel * 0.85;
    ty += target.vy * travel * 0.85;
    if (through) {
      tx += dir * 95;
      ty += (PITCH_CY - ty) * 0.12;
    }
    tx = Math.min(PITCH.x + PITCH.width - 12, Math.max(PITCH.x + 12, tx));
    ty = Math.min(PITCH.y + PITCH.height - 12, Math.max(PITCH.y + 12, ty));
    const speed = Math.min(560, 250 + Math.hypot(tx - from.x, ty - from.y) * 1.15);
    kickBall(ball, tx - from.x, ty - from.y, speed, 0);
    ball.intendedId = target.id;
    ball.lastTouchTeam = from.team;
    ball.shotByTeam = -1;
    from.kickCooldown = RUNNER.kickCooldown;
    state.stats.passes[from.team] += 1;
    emit('kick', { power: 0.35 });
    return true;
  }

  /** Charged shot: power sets speed and loft, so a full-power strike rises over the keeper. */
  function doShoot(from, power, aim) {
    const goalX = attackGoalX(from.team);
    const keeper = players.find((p) => p.team === 1 - from.team && p.role === 'GK');
    let ty = PITCH_CY + (keeper && keeper.y < PITCH_CY ? GOAL.mouthHalf - 12 : -(GOAL.mouthHalf - 12));
    let tx = goalX;
    if (aim && aim.active) {
      tx = aim.x;
      ty = Math.min(PITCH_CY + GOAL.mouthHalf + 30, Math.max(PITCH_CY - GOAL.mouthHalf - 30, aim.y));
    }
    if (from.team === 1 || state.demo) {
      ty += (random() - 0.5) * 2 * diff().shotErr;
    }
    // A tackle that lands during the human's wind-up knocks the shot off line
    // instead of always taking the ball: the strike still leaves the boot,
    // just hurried and crooked.
    if (from.team === 0 && !state.demo && state.chargeJostle > 0) {
      ty += (random() - 0.5) * 2 * 16 * state.chargeJostle;
      state.chargeJostle = 0;
    }
    const speed = 390 + power * 540;
    const loft = power > 0.5 ? (power - 0.5) * 430 : power * 40;
    kickBall(ball, tx - from.x, ty - from.y, speed, loft);
    ball.lastTouchTeam = from.team;
    ball.shotByTeam = from.team;
    ball.intendedId = -1;
    from.kickCooldown = RUNNER.kickCooldown;
    state.stats.shots[from.team] += 1;
    const onTarget = Math.abs(ty - PITCH_CY) <= GOAL.mouthHalf + 6 && Math.sign(tx - from.x) === attackDir(from.team);
    if (onTarget) state.stats.onTarget[from.team] += 1;
    state.scorerId = from.id;
    emit('kick', { power });
    return true;
  }

  /** Tackle: a lunge at the carrier. Timing and facing decide the steal; a miss costs a stride. */
  function doTackle(from) {
    const owner = ballOwner();
    from.tackleCooldown = RUNNER.tackleCooldown;
    from.lungeT = 0.28;
    if (!owner || owner.team === from.team) return false;
    const dist = distance(from, owner);
    if (dist > RUNNER.tackleRange + 10) return false;
    const facingDot = Math.cos(Math.atan2(owner.y - from.y, owner.x - from.x) - from.facing);
    const chance = 0.55 + facingDot * 0.25 + (from.stamina - owner.stamina) * 0.2;
    // Tackling a human who is mid-charge mostly spoils the shot rather than
    // stealing it outright: the wind-up loses power and the aim wobbles, but
    // the boot still gets its chance. A clean steal stays possible, just rare.
    const chargingOwner = state.charging && owner.team === 0 && !state.demo && owner.id === state.activeId;
    if (chargingOwner) {
      const roll = random();
      if (roll >= chance * 0.28) {
        if (roll < chance * 0.28 + 0.55) {
          state.power *= 0.55;
          state.chargeJostle = 1;
          owner.stamina = Math.max(0, owner.stamina - 0.03);
          emit('tackle', {});
        } else {
          from.stamina = Math.max(0, from.stamina - 0.06);
        }
        return false;
      }
    }
    if (random() < chance) {
      state.stats.tackles[from.team] += 1;
      if (random() < 0.35) {
        ball.ownerId = -1;
        kickBall(ball, from.x - owner.x + attackDir(from.team) * 30, from.y - owner.y, 130, 0);
        ball.lastTouchTeam = from.team;
      } else {
        ball.ownerId = from.id;
        ball.lastTouchTeam = from.team;
        ball.shotByTeam = -1;
      }
      owner.kickCooldown = Math.max(owner.kickCooldown, 0.3);
      emit('tackle', {});
      pickActive(true);
      return true;
    }
    from.stamina = Math.max(0, from.stamina - 0.06);
    return false;
  }

  /** Keeper contact with a shot: catch a tame one, parry a fierce one away from goal. */
  function keeperTouch(keeper) {
    const speed = ballSpeed(ball);
    const skill = keeper.team === 1 ? diff().keeperSkill : 0.8;
    const reach = keeper.diveT > 0 ? 30 : 21;
    const dist = distance(keeper, ball);
    if (dist > reach || ball.z > GOAL.barZ - 2) return false;
    const catchChance = skill * (speed < 430 ? 0.92 : speed < 640 ? 0.55 : 0.3);
    if (random() < catchChance) {
      ball.ownerId = keeper.id;
      ball.vx = 0;
      ball.vy = 0;
      ball.z = 0;
      ball.vz = 0;
      ball.holdT = 0;
      ball.lastTouchTeam = keeper.team;
      ball.shotByTeam = -1;
      state.stats.saves[keeper.team] += 1;
      emit('save', { caught: true });
      say('SAVED!', 1.1);
      return true;
    }
    const awayX = attackDir(keeper.team) * 240;
    const awayY = (ball.y < PITCH_CY ? -1 : 1) * (140 + random() * 120);
    kickBall(ball, awayX, awayY, 320 + random() * 140, 60);
    ball.lastTouchTeam = keeper.team;
    ball.shotByTeam = -1;
    state.stats.saves[keeper.team] += 1;
    emit('save', { caught: false });
    say('PARRIED!', 1.1);
    return true;
  }

  /** Loose-ball pickup: a slow ball is trapped, a fast one can spill off the first touch. */
  function tryPickup() {
    if (ball.ownerId >= 0 || ball.z > 16) return;
    const speed = ballSpeed(ball);
    let best = null;
    let bestDist = Infinity;
    for (const p of players) {
      if (p.kickCooldown > 0.12) continue;
      const d = distance(p, ball);
      const reach = p.role === 'GK' ? 24 : 17;
      if (d < reach && d < bestDist) {
        bestDist = d;
        best = p;
      }
    }
    if (!best) return;
    if (best.role === 'GK' && ball.shotByTeam === 1 - best.team && speed > 150) {
      keeperTouch(best);
      return;
    }
    if (speed > BALL.trapSpeed && ball.intendedId !== best.id && random() < 0.45) {
      kickBall(ball, ball.vx * 0.4 + (random() - 0.5) * 160, ball.vy * 0.4 + (random() - 0.5) * 160, speed * 0.42, 0);
      ball.lastTouchTeam = best.team;
      return;
    }
    ball.ownerId = best.id;
    ball.vx = 0;
    ball.vy = 0;
    ball.z = 0;
    ball.vz = 0;
    ball.holdT = 0;
    ball.lastTouchTeam = best.team;
    ball.shotByTeam = -1;
    ball.intendedId = -1;
    best.facing = Math.atan2(ball.y - best.y, ball.x - best.x);
    if (best.team === 0) pickActive(true);
  }

  function computeTactics() {
    for (let team = 0; team < 2; team += 1) {
      state.chaser[team] = nearestTo(players, team, ball.x, ball.y, 'GK');
      const mates = teamPlayers(players, team).filter((p) => p.role !== 'GK');
      mates.sort((a, b) => distance(a, ball) - distance(b, ball));
      state.presser[team] = mates[0] || null;
      state.container[team] = mates[1] || null;
    }
  }

  function ctxFor(dt) {
    return {
      ball,
      players,
      diff: diff(),
      random,
      chaser: state.chaser,
      presser: state.presser,
      container: state.container,
      dt: dt || 1 / 60,
      charging: state.charging,
      demo: state.demo,
      activeId: state.activeId,
    };
  }

  function runAiPlayer(p, dt) {
    const ctx = ctxFor(dt);
    if (p.role === 'GK') thinkKeeper(p, ctx);
    else thinkOutfield(p, ctx);
    const speedMul = (p.team === 1 ? diff().aiSpeed : 1) * (p.intent.speedMul || 1);
    moveToward(p, p.intent.mx, p.intent.my, dt, p.intent.sprint, speedMul);
    if (ball.ownerId === p.id) {
      if (p.intent.shoot > 0 && p.kickCooldown <= 0) doShoot(p, p.intent.shoot, null);
      else if (p.intent.pass && p.kickCooldown <= 0) doPass(p, null, false);
      else if (p.intent.through && p.kickCooldown <= 0) doPass(p, null, true);
    } else if (p.intent.tackle && p.tackleCooldown <= 0) {
      doTackle(p);
    }
  }

  function runUserPlayer(p, dt, control) {
    const hasBall = ball.ownerId === p.id;
    moveByDirection(p, control.mx, control.my, dt, control.sprint, hasBall);
    if (hasBall) {
      if (control.pass && p.kickCooldown <= 0) doPass(p, control.aim, false);
      else if (control.through && p.kickCooldown <= 0) doPass(p, control.aim, true);
      if (control.shootHeld && p.kickCooldown <= 0) {
        // Half a second to full power: long enough to feel the wind-up and pick
        // a corner, short enough to loose the shot before the press arrives.
        state.charging = true;
        state.power = Math.min(1, state.power + dt / 0.5);
      }
      if (control.shotRelease && state.charging) {
        doShoot(p, Math.max(0.18, state.power), control.aim);
        state.charging = false;
        state.power = 0;
      }
    } else {
      state.charging = false;
      state.power = 0;
      if (control.pass && p.tackleCooldown <= 0) doTackle(p);
      if (control.switchPlayer) cycleActive();
    }
    if (control.switchPlayer && hasBall) cycleActive();
  }

  function glueBallToCarrier(dt) {
    const owner = ballOwner();
    if (!owner) return;
    if (owner.role === 'GK') {
      ball.x = owner.x + attackDir(owner.team) * 14;
      ball.y = owner.y;
      ball.holdT += dt;
      return;
    }
    const lead = 15;
    const tx = owner.x + Math.cos(owner.facing) * lead;
    const ty = owner.y + Math.sin(owner.facing) * lead;
    const blend = Math.min(1, dt * 18);
    ball.x += (tx - ball.x) * blend;
    ball.y += (ty - ball.y) * blend;
    ball.z = 0;
    ball.vx = owner.vx;
    ball.vy = owner.vy;
    ball.spin += Math.hypot(owner.vx, owner.vy) * dt * 0.05;
  }

  function onGoal(scoringTeam) {
    state.score[scoringTeam] += 1;
    state.goalTeam = scoringTeam;
    state.goalSeed = Math.floor(random() * 100000) + 1;
    state.phase = PHASE_GOAL;
    state.phaseT = 0;
    state.crowd = 1;
    state.shake = 7;
    ball.ownerId = -1;
    ball.vx *= 0.25;
    ball.vy *= 0.25;
    const scorer = state.scorerId >= 0 ? players[state.scorerId] : null;
    say(scorer && scorer.team === scoringTeam ? `GOAL! ${scorer.num} scores` : 'GOAL!', 2.6);
    emit('goal', { team: scoringTeam });
    emit('whistle', { long: false });
  }

  function setupRestart(kind) {
    state.phase = PHASE_RESTART;
    state.phaseT = 0;
    state.power = 0;
    state.charging = false;
    const sideY = ball.y < PITCH_CY ? PITCH.y + 8 : PITCH.y + PITCH.height - 8;
    if (kind === 'out-side') {
      const team = 1 - ball.lastTouchTeam;
      const x = Math.min(PITCH.x + PITCH.width - 20, Math.max(PITCH.x + 20, ball.x));
      placeBall(ball, x, sideY);
      const taker = nearestTo(players, team, x, sideY, 'GK');
      if (taker) {
        taker.x = x;
        taker.y = sideY;
        ball.ownerId = taker.id;
      }
      ball.lastTouchTeam = team;
      state.restartLabel = 'THROW-IN';
      say('THROW-IN', 1.2);
    } else {
      const goalTeam = kind === 'out-left' ? 0 : 1; // team defending that line
      const attacker = 1 - goalTeam;
      if (ball.lastTouchTeam === goalTeam) {
        const cx = goalTeam === 0 ? PITCH.x + 10 : PITCH.x + PITCH.width - 10;
        placeBall(ball, cx, sideY);
        const taker = nearestTo(players, attacker, cx, sideY, 'GK');
        if (taker) {
          taker.x = cx;
          taker.y = sideY;
          ball.ownerId = taker.id;
        }
        ball.lastTouchTeam = attacker;
        state.restartLabel = 'CORNER';
        say('CORNER!', 1.2);
      } else {
        const gx = ownGoalX(goalTeam) + attackDir(goalTeam) * 46;
        placeBall(ball, gx, PITCH_CY);
        const keeper = players.find((p) => p.team === goalTeam && p.role === 'GK');
        if (keeper) {
          keeper.x = gx;
          keeper.y = PITCH_CY;
          ball.ownerId = keeper.id;
          ball.holdT = 0.4;
        }
        ball.lastTouchTeam = goalTeam;
        state.restartLabel = 'GOAL KICK';
        say('GOAL KICK', 1.2);
      }
    }
    emit('whistle', { long: false });
    pickActive(true);
  }

  function onFullTime() {
    if (state.score[0] === state.score[1] && !state.goldenGoal) {
      state.goldenGoal = true;
      state.goldenRemaining = GOLDEN_SECONDS;
      say('GOLDEN GOAL — next goal wins!', 2.4);
      emit('whistle', { long: false });
      startKickoff(random() < 0.5 ? 0 : 1);
      return;
    }
    state.phase = PHASE_FULLTIME;
    state.phaseT = 0;
    say('FULL TIME', 3);
    emit('whistle', { long: true });
    emit('fulltime', {});
  }

  function tickClock(dt) {
    if (state.goldenGoal) {
      state.goldenRemaining -= dt;
      if (state.goldenRemaining <= 0) onFullTime();
      return;
    }
    state.remaining -= dt;
    if (state.remaining <= 0) {
      state.remaining = 0;
      onFullTime();
    }
  }

  function decayTimers(dt) {
    for (const p of players) {
      p.kickCooldown = Math.max(0, p.kickCooldown - dt);
      p.tackleCooldown = Math.max(0, p.tackleCooldown - dt);
      p.lungeT = Math.max(0, p.lungeT - dt);
      p.diveT = Math.max(0, p.diveT - dt);
    }
    state.messageT = Math.max(0, state.messageT - dt);
    state.shake = Math.max(0, state.shake - dt * 16);
    state.chargeJostle = Math.max(0, state.chargeJostle - dt * 1.8);
    const owner = ballOwner();
    if (owner) state.stats.possession[owner.team] += dt;
    const excitement = state.phase === PHASE_GOAL ? 1 : owner && Math.abs(ball.x - attackGoalX(owner.team)) < 300 ? 0.62 : 0.3;
    state.crowd += (excitement - state.crowd) * Math.min(1, dt * 1.6);
  }

  /**
   * Advances the match one fixed step. `control` is the human's intent for this step:
   * { mx, my, sprint, pass, through, shootHeld, shotRelease, switchPlayer, aim }.
   */
  function step(dt, control) {
    state.events.length = 0;
    state.time += dt;
    decayTimers(dt);

    if (state.phase === PHASE_FULLTIME) {
      state.phaseT += dt;
      return;
    }

    if (state.phase === PHASE_GOAL) {
      state.phaseT += dt;
      stepLooseBall(ball, dt);
      // The net catches the ball: it settles inside the goal instead of rolling away.
      ball.vx *= 0.88;
      ball.vy *= 0.88;
      ball.x = Math.min(PITCH.x + PITCH.width + GOAL.depth - 6, Math.max(PITCH.x - GOAL.depth + 6, ball.x));
      ball.y = Math.min(PITCH_CY + GOAL.mouthHalf + 26, Math.max(PITCH_CY - GOAL.mouthHalf - 26, ball.y));
      for (const p of players) {
        if (p.id === state.scorerId) {
          moveToward(p, p.x + attackDir(p.team) * 40, p.y, dt, false, 0.6);
        } else {
          moveToward(p, p.homeX, p.homeY, dt, false, 0.55);
        }
      }
      separatePlayers(players);
      if (state.goldenGoal) {
        onFullTime();
        return;
      }
      if (state.phaseT >= GOAL_SECONDS) startKickoff(1 - state.goalTeam);
      return;
    }

    if (state.phase === PHASE_KICKOFF || state.phase === PHASE_RESTART) {
      state.phaseT += dt;
      computeTactics();
      for (const p of players) {
        if (ball.ownerId === p.id) continue;
        const ctx = ctxFor(dt);
        if (p.role === 'GK') thinkKeeper(p, ctx);
        else thinkOutfield(p, ctx);
        moveToward(p, p.intent.mx, p.intent.my, dt, false, 0.7);
      }
      glueBallToCarrier(dt);
      separatePlayers(players);
      const wait = state.phase === PHASE_KICKOFF ? KICKOFF_SECONDS : RESTART_SECONDS;
      if (state.phaseT >= wait) {
        state.phase = PHASE_PLAY;
        state.phaseT = 0;
        const owner = ballOwner();
        if (owner && (state.demo || owner.team === 1 || state.restartLabel === 'CORNER')) {
          if (state.restartLabel === 'CORNER') {
            const goalX = attackGoalX(owner.team);
            kickBall(ball, goalX - owner.x, PITCH_CY - owner.y, 430, 190);
            ball.lastTouchTeam = owner.team;
            ball.shotByTeam = owner.team;
            emit('kick', { power: 0.6 });
          } else {
            doPass(owner, null, false);
          }
        } else if (owner && owner.team === 0 && !state.demo) {
          doPass(owner, null, false);
        }
        state.restartLabel = '';
      }
      return;
    }

    // PHASE_PLAY
    tickClock(dt);
    if (state.phase !== PHASE_PLAY) return; // golden-goal kickoff or full time took over
    computeTactics();
    pickActive(false);

    const active = activePlayer();
    for (const p of players) {
      if (active && p.id === active.id && !state.demo) runUserPlayer(p, dt, control);
      else runAiPlayer(p, dt);
    }
    separatePlayers(players);

    if (ball.ownerId >= 0) {
      glueBallToCarrier(dt);
      const owner = ballOwner();
      if (owner && owner.role === 'GK' && ball.holdT > 0.9 && owner.kickCooldown <= 0) {
        doPass(owner, null, false);
      }
      // A carrier can dribble the ball over a line: that is still a goal or a restart.
      const carried = ballBoundary(ball);
      if (carried === 'goal-left') onGoal(1);
      else if (carried === 'goal-right') onGoal(0);
      else if (carried !== '' && owner && owner.role !== 'GK') setupRestart(carried);
    } else {
      const hit = stepLooseBall(ball, dt);
      if (hit === 'post') {
        state.shake = Math.max(state.shake, 3);
        emit('post', {});
        say('OFF THE POST!', 1.2);
      }
      tryPickup();
      const boundary = ballBoundary(ball);
      if (boundary === 'goal-left') onGoal(1);
      else if (boundary === 'goal-right') onGoal(0);
      else if (boundary !== '') setupRestart(boundary);
    }
  }

  /** Display clock text: time remaining as M:SS, or the golden-goal countdown. */
  function clockText() {
    const t = state.goldenGoal ? Math.max(0, state.goldenRemaining) : Math.max(0, state.remaining);
    const m = Math.floor(t / 60);
    const s = Math.floor(t % 60);
    return `${m}:${String(s).padStart(2, '0')}`;
  }

  /** Possession share for team 0 as a whole percent. */
  function possessionPct() {
    const total = state.stats.possession[0] + state.stats.possession[1];
    if (total <= 0) return 50;
    return Math.round((state.stats.possession[0] / total) * 100);
  }

  return { state, step, resetMatch, startKickoff, clockText, possessionPct, cycleActive, doPass, doShoot };
}
