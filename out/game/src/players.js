// Players: who they are, where their formation anchors sit, how they run (stamina, sprint,
// separation), and how the computer thinks — pressing the carrier, holding shape, making
// support runs, dribbling, passing and shooting, plus the goalkeeper's positioning and dives.
// The match rules that act on those decisions live in world.js.
import { FORMATION, GOAL, PITCH, PITCH_CX, PITCH_CY, RUNNER, TEAMS } from './config.js';
import { ballSpeed, predictBall } from './ball.js';

/** Pitch x of a team's own goal line; team 0 defends left and attacks right, team 1 the reverse. */
export function ownGoalX(team) {
  return team === 0 ? PITCH.x : PITCH.x + PITCH.width;
}

/** Pitch x of the goal a team attacks. */
export function attackGoalX(team) {
  return team === 0 ? PITCH.x + PITCH.width : PITCH.x;
}

/** +1 when a team attacks right, -1 when it attacks left. */
export function attackDir(team) {
  return team === 0 ? 1 : -1;
}

export function createPlayers(random) {
  const players = [];
  for (let team = 0; team < 2; team += 1) {
    for (let i = 0; i < FORMATION.length; i += 1) {
      const slot = FORMATION[i];
      const anchor = formationAnchor(team, slot);
      players.push({
        id: players.length,
        team,
        role: slot.role,
        num: slot.num,
        x: anchor.x,
        y: anchor.y,
        vx: 0,
        vy: 0,
        homeX: anchor.x,
        homeY: anchor.y,
        facing: team === 0 ? 0 : Math.PI,
        runPhase: random() * Math.PI * 2,
        stamina: 1,
        kickCooldown: 0,
        tackleCooldown: 0,
        lungeT: 0,
        diveT: 0,
        diveDir: 0,
        keeperReactT: 0,
        keeperErr: 0,
        keeperSeenShot: false,
        thinkT: random() * 0.25,
        intent: { mx: 0, my: 0, sprint: false, pass: false, through: false, shoot: 0, tackle: false },
        skin: TEAMS[team].skin[i % TEAMS[team].skin.length],
        hair: TEAMS[team].hair[i % TEAMS[team].hair.length],
      });
    }
  }
  return players;
}

export function formationAnchor(team, slot) {
  const fx = team === 0 ? slot.x : 1 - slot.x;
  return { x: PITCH.x + fx * PITCH.width, y: PITCH.y + slot.y * PITCH.height };
}

/** Sends every player back to formation, the kicking-off team's forward on the centre spot. */
export function resetFormation(players, kickoffTeam) {
  for (const p of players) {
    p.x = p.homeX;
    p.y = p.homeY;
    p.vx = 0;
    p.vy = 0;
    p.stamina = Math.min(1, p.stamina + 0.35);
    p.kickCooldown = 0;
    p.tackleCooldown = 0;
    p.lungeT = 0;
    p.diveT = 0;
    p.keeperReactT = 0;
    p.keeperErr = 0;
    p.keeperSeenShot = false;
    p.intent.pass = false;
    p.intent.through = false;
    p.intent.shoot = 0;
    p.intent.tackle = false;
  }
  const taker = players.find((p) => p.team === kickoffTeam && p.role === 'FW');
  if (taker) {
    taker.x = PITCH_CX - attackDir(kickoffTeam) * 14;
    taker.y = PITCH_CY;
  }
  const support = players.find((p) => p.team === kickoffTeam && p.role === 'MF' && p.num === 10);
  if (support) {
    support.x = PITCH_CX - attackDir(kickoffTeam) * 44;
    support.y = PITCH_CY + 30;
  }
}

export function teamPlayers(players, team) {
  return players.filter((p) => p.team === team);
}

export function nearestTo(players, team, x, y, skipRole) {
  let best = null;
  let bestDist = Infinity;
  for (const p of players) {
    if (p.team !== team) continue;
    if (skipRole && p.role === skipRole) continue;
    const d = Math.hypot(p.x - x, p.y - y);
    if (d < bestDist) {
      bestDist = d;
      best = p;
    }
  }
  return best;
}

export function distance(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/**
 * Moves one player toward a target point. Returns nothing; writes velocity and position.
 * Sprinting drains stamina and a tired runner is slower, which is the game's stamina bargain:
 * burn the tank to win a duel now, or keep something for the counter.
 */
export function moveToward(p, tx, ty, dt, wantSprint, speedMul) {
  const dx = tx - p.x;
  const dy = ty - p.y;
  const dist = Math.hypot(dx, dy);
  const tired = 0.72 + 0.28 * p.stamina;
  let speed = RUNNER.speed * (speedMul || 1) * tired;
  const sprinting = wantSprint && p.stamina > 0.04 && dist > 6;
  if (sprinting) {
    speed *= RUNNER.sprintMul;
    p.stamina = Math.max(0, p.stamina - RUNNER.staminaDrain * dt);
  } else {
    p.stamina = Math.min(1, p.stamina + RUNNER.staminaRegen * dt * (dist > 30 ? 0.7 : 1));
  }
  let wantX = 0;
  let wantY = 0;
  if (dist > 3) {
    const arrive = Math.min(1, dist / 26);
    wantX = (dx / dist) * speed * arrive;
    wantY = (dy / dist) * speed * arrive;
  }
  const blend = Math.min(1, (RUNNER.accel / Math.max(speed, 1)) * dt * 2.2);
  p.vx += (wantX - p.vx) * blend;
  p.vy += (wantY - p.vy) * blend;
  p.x += p.vx * dt;
  p.y += p.vy * dt;
  clampToPitch(p, p.role === 'GK' ? 6 : 2);
  const sp = Math.hypot(p.vx, p.vy);
  if (sp > 14) {
    p.facing = Math.atan2(p.vy, p.vx);
    p.runPhase += sp * dt * 0.085;
  }
  return sprinting;
}

/** Direct velocity control for the human's active player (keyboard direction, not a target). */
export function moveByDirection(p, mx, my, dt, wantSprint, hasBall) {
  const len = Math.hypot(mx, my);
  const tired = 0.72 + 0.28 * p.stamina;
  let speed = RUNNER.speed * tired;
  if (hasBall) speed *= RUNNER.dribbleMul;
  const sprinting = wantSprint && len > 0 && p.stamina > 0.04;
  if (sprinting) {
    speed *= RUNNER.sprintMul;
    p.stamina = Math.max(0, p.stamina - RUNNER.staminaDrain * dt);
  } else {
    p.stamina = Math.min(1, p.stamina + RUNNER.staminaRegen * dt);
  }
  let wantX = 0;
  let wantY = 0;
  if (len > 0) {
    wantX = (mx / len) * speed;
    wantY = (my / len) * speed;
  }
  const blend = Math.min(1, dt * 11);
  p.vx += (wantX - p.vx) * blend;
  p.vy += (wantY - p.vy) * blend;
  p.x += p.vx * dt;
  p.y += p.vy * dt;
  clampToPitch(p, 2);
  const sp = Math.hypot(p.vx, p.vy);
  if (sp > 14) {
    p.facing = Math.atan2(p.vy, p.vx);
    p.runPhase += sp * dt * 0.085;
  }
  return sprinting;
}

export function clampToPitch(p, margin) {
  const m = margin || 0;
  p.x = Math.min(PITCH.x + PITCH.width + 10 - m, Math.max(PITCH.x - 10 + m, p.x));
  p.y = Math.min(PITCH.y + PITCH.height - 4, Math.max(PITCH.y + 4, p.y));
}

/** Soft separation so players jostle instead of stacking on one spot. */
export function separatePlayers(players) {
  for (let i = 0; i < players.length; i += 1) {
    for (let j = i + 1; j < players.length; j += 1) {
      const a = players[i];
      const b = players[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      const minDist = RUNNER.radius * 1.7;
      if (dist > 0.01 && dist < minDist) {
        const push = ((minDist - dist) / dist) * 0.5;
        a.x -= dx * push * 0.6;
        a.y -= dy * push * 0.6;
        b.x += dx * push * 0.6;
        b.y += dy * push * 0.6;
      }
    }
  }
}

/**
 * The computer's brain for one outfield player. Writes p.intent: a move target plus kick
 * wishes that world.js executes. `ctx` carries the ball, both teams, difficulty and the
 * team's tactical picture (who presses, who supports), computed once per step in world.js.
 */
export function thinkOutfield(p, ctx) {
  const { ball, players, diff, random } = ctx;
  const dir = attackDir(p.team);
  const goalX = attackGoalX(p.team);
  const ownX = ownGoalX(p.team);
  const owner = ball.ownerId >= 0 ? players[ball.ownerId] : null;
  const myTeamHasBall = owner !== null && owner.team === p.team;
  const iHaveBall = owner !== null && owner.id === p.id;
  const ballLoose = owner === null;
  const intent = p.intent;
  intent.pass = false;
  intent.through = false;
  intent.shoot = 0;
  intent.tackle = false;
  intent.sprint = false;

  if (iHaveBall) {
    // Dribble at goal, veering away from the nearest presser; pass under pressure, shoot in range.
    const presser = nearestTo(players, 1 - p.team, p.x, p.y, 'GK');
    const pressDist = presser ? distance(p, presser) : 999;
    const distGoal = Math.hypot(goalX - p.x, PITCH_CY - p.y);
    const shootRange = p.role === 'FW' ? 300 : 240;
    if (distGoal < shootRange && Math.abs(p.y - PITCH_CY) < 240) {
      intent.shoot = Math.min(1, 0.45 + (shootRange - distGoal) / 420 + random() * 0.15);
      intent.mx = goalX;
      intent.my = PITCH_CY;
      return;
    }
    if (pressDist < 64) {
      intent.pass = random() < 0.82;
      intent.through = !intent.pass;
    }
    let tx = p.x + dir * 150;
    let ty = p.y + (PITCH_CY - p.y) * 0.22;
    if (presser && pressDist < 120) {
      const away = Math.atan2(p.y - presser.y, p.x - presser.x);
      tx = p.x + Math.cos(away) * 90 + dir * 70;
      ty = p.y + Math.sin(away) * 90;
    }
    ty = Math.min(PITCH.y + PITCH.height - 26, Math.max(PITCH.y + 26, ty));
    intent.mx = tx;
    intent.my = ty;
    intent.sprint = pressDist > 90 && distGoal < 520;
    return;
  }

  if (myTeamHasBall) {
    // Support: push up ahead of the ball, offer a lane, forwards stretch toward goal.
    const advance = p.role === 'FW' ? 190 : p.role === 'MF' ? 120 : 40;
    const lane = p.homeY < PITCH_CY ? -120 : 120;
    let tx = ball.x + dir * advance;
    let ty = PITCH_CY + lane + (p.homeY - PITCH_CY) * 0.35;
    if (ball.intendedId === p.id) {
      const meet = predictBall(ball, 0.35);
      tx = meet.x;
      ty = meet.y;
      intent.sprint = true;
    }
    intent.mx = Math.min(PITCH.x + PITCH.width - 30, Math.max(PITCH.x + 30, tx));
    intent.my = Math.min(PITCH.y + PITCH.height - 24, Math.max(PITCH.y + 24, ty));
    intent.sprint = distance(p, { x: intent.mx, y: intent.my }) > 170;
    return;
  }

  if (ballLoose) {
    const chaser = ctx.chaser[p.team];
    if (chaser && chaser.id === p.id) {
      const meet = predictBall(ball, Math.min(0.6, distance(p, ball) / 300));
      intent.mx = meet.x;
      intent.my = meet.y;
      intent.sprint = true;
      return;
    }
    if (ball.intendedId === p.id) {
      const meet = predictBall(ball, 0.3);
      intent.mx = meet.x;
      intent.my = meet.y;
      intent.sprint = true;
      return;
    }
  }

  // Defending: the nearest presses the carrier, the next contains, the rest hold a shape
  // that slides toward the ball and drops toward their own goal.
  const presser = ctx.presser[p.team];
  const container = ctx.container[p.team];
  if (owner && presser && presser.id === p.id) {
    const distOwner = distance(p, owner);
    // While the human winds up a shot the presser closes to a stride and holds there
    // instead of lunging in: the charge stays risky (a tackle can still jostle the
    // shot loose), but the carrier gets the half-second the wind-up needs.
    const shielding = ctx.charging && owner.team === 0 && !ctx.demo;
    if (shielding) {
      intent.mx = distOwner < 46 ? p.x : owner.x;
      intent.my = distOwner < 46 ? p.y : owner.y;
      intent.sprint = distOwner > 84;
      intent.tackle = distOwner < RUNNER.tackleRange + 6 && random() < 0.35 * diff.pressMul;
      return;
    }
    intent.mx = owner.x;
    intent.my = owner.y;
    intent.sprint = distOwner > 44;
    intent.tackle = distOwner < RUNNER.tackleRange + 6 && random() < 0.8 * diff.pressMul;
    return;
  }
  if (owner && container && container.id === p.id) {
    intent.mx = (owner.x + ownX) / 2;
    intent.my = owner.y * 0.55 + PITCH_CY * 0.45;
    return;
  }
  const slide = (ball.x - PITCH_CX) * 0.34;
  const drop = owner ? -dir * 46 : 0;
  intent.mx = Math.min(PITCH.x + PITCH.width - 24, Math.max(PITCH.x + 24, p.homeX + slide + drop));
  intent.my = p.homeY + (ball.y - PITCH_CY) * 0.3;
}

/**
 * Goalkeeper brain: guard the line tracking the ball's height, step out when the ball is
 * close and loose, and dive at shots. Returns a target; world.js resolves catches and parries.
 */
export function thinkKeeper(p, ctx) {
  const { ball, diff } = ctx;
  const dir = attackDir(p.team);
  const lineX = ownGoalX(p.team) + dir * 16;
  const intent = p.intent;
  intent.pass = false;
  intent.shoot = 0;
  intent.tackle = false;
  intent.sprint = false;
  intent.speedMul = 1;

  if (ball.ownerId === p.id) {
    intent.mx = lineX + dir * 26;
    intent.my = PITCH_CY;
    intent.pass = ball.holdT > 0.85;
    return;
  }

  const incoming = ball.ownerId === -1 && ball.shotByTeam === 1 - p.team && ballSpeed(ball) > 150;
  if (incoming) {
    // A keeper is not a radar: he reads the shot late and reads it imperfectly. On the
    // first sight of a shot he picks a reaction delay and a prediction error, both
    // scaled by his skill and by how hard the ball was struck, and keeps them for the
    // whole flight — so a well-placed medium shot can beat him, a tame one cannot,
    // and Easy's keeper is visibly slower to read the game than Hard's.
    const skill = p.team === 1 ? diff.keeperSkill : 0.86;
    intent.speedMul = 0.58 + skill * 0.38;
    if (!p.keeperSeenShot) {
      p.keeperSeenShot = true;
      const speedFactor = Math.min(1.35, Math.max(0.5, ballSpeed(ball) / 700));
      const errMax = (5 + (1 - skill) * 120) * speedFactor;
      p.keeperErr = (ctx.random() * 2 - 1) * errMax;
      p.keeperReactT = 0.04 + (1 - skill) * 0.68 + ctx.random() * 0.04;
    }
    const t = Math.abs((lineX - ball.x) / (ball.vx || 1));
    const crossY = ball.y + ball.vy * Math.min(t, 1.2);
    const targetY = Math.min(PITCH_CY + GOAL.mouthHalf + 34, Math.max(PITCH_CY - GOAL.mouthHalf - 34, crossY + p.keeperErr));
    if (p.keeperReactT > 0) {
      // Flat-footed for the first beat: he holds his tracking spot while the shot
      // is already on its way.
      p.keeperReactT = Math.max(0, p.keeperReactT - (ctx.dt || 1 / 60));
      intent.mx = lineX + dir * 6;
      intent.my = p.y;
      intent.sprint = false;
      return;
    }
    intent.mx = lineX + dir * 6;
    intent.my = targetY;
    intent.sprint = true;
    if (Math.abs(ball.x - lineX) < 110 && p.diveT <= 0) {
      p.diveT = 0.5;
      p.diveDir = Math.sign(targetY - p.y) || 1;
    }
    return;
  }
  p.keeperSeenShot = false;
  p.keeperReactT = 0;
  p.keeperErr = 0;

  const ballClose = Math.abs(ball.x - ownGoalX(p.team)) < 170 && ball.ownerId !== p.id;
  const out = ballClose && ball.ownerId === -1 ? 44 : 16;
  const trackY = PITCH_CY + (ball.y - PITCH_CY) * 0.62;
  intent.mx = ownGoalX(p.team) + dir * out;
  intent.my = Math.min(PITCH_CY + GOAL.mouthHalf + 40, Math.max(PITCH_CY - GOAL.mouthHalf - 40, trackY));
  intent.sprint = Math.abs(intent.my - p.y) > 70;
}
