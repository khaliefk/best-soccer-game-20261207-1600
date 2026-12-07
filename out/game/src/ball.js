// Ball physics: ground roll with friction, lofted shots with height z (the ball is drawn
// larger and its shadow smaller and offset while it flies), bounces off the posts, and the
// goal / out-of-bounds tests the match rules in world.js build on. No drawing lives here.
import { BALL, GOAL, PITCH, PITCH_CY } from './config.js';

export function createBall() {
  return {
    x: PITCH.x + PITCH.width / 2,
    y: PITCH_CY,
    vx: 0,
    vy: 0,
    z: 0,
    vz: 0,
    spin: 0,
    ownerId: -1, // player index holding the ball, or -1 when loose
    intendedId: -1, // teammate a pass is travelling to, or -1
    lastTouchTeam: 0,
    shotByTeam: -1, // team that struck the current shot, for stats and keeper reactions
    holdT: 0, // seconds a keeper has held the ball before distributing it
  };
}

export function ballSpeed(ball) {
  return Math.hypot(ball.vx, ball.vy);
}

/** Places the ball dead at a spot (kickoff, throw-in, corner, goal kick). */
export function placeBall(ball, x, y) {
  ball.x = x;
  ball.y = y;
  ball.vx = 0;
  ball.vy = 0;
  ball.z = 0;
  ball.vz = 0;
  ball.ownerId = -1;
  ball.intendedId = -1;
  ball.shotByTeam = -1;
  ball.holdT = 0;
}

/** Kicks the loose ball: ground speed toward (dirX, dirY) plus an optional loft. */
export function kickBall(ball, dirX, dirY, speed, loft) {
  const len = Math.hypot(dirX, dirY) || 1;
  const capped = Math.min(speed, BALL.maxSpeed);
  ball.vx = (dirX / len) * capped;
  ball.vy = (dirY / len) * capped;
  ball.vz = loft || 0;
  if (ball.vz > 0) ball.z = Math.max(ball.z, 1);
  ball.ownerId = -1;
}

/**
 * Advances a loose ball one step. Returns 'post' when it strikes a post this step so the
 * caller can ping the sound and shake the screen a touch. Owned balls are positioned by
 * their carrier in world.js and never reach this function.
 */
export function stepLooseBall(ball, dt) {
  let hitPost = false;
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  ball.spin += ballSpeed(ball) * dt * 0.06;

  if (ball.z > 0 || ball.vz > 0) {
    ball.vz -= BALL.gravity * dt;
    ball.z += ball.vz * dt;
    const air = Math.pow(BALL.airFriction, dt);
    ball.vx *= air;
    ball.vy *= air;
    if (ball.z <= 0) {
      ball.z = 0;
      ball.vz = Math.abs(ball.vz) > 90 ? -ball.vz * BALL.bounce : 0;
      ball.vx *= 0.82;
      ball.vy *= 0.82;
    }
  } else {
    const keep = Math.pow(BALL.friction, dt);
    ball.vx *= keep;
    ball.vy *= keep;
    if (ballSpeed(ball) < 6) {
      ball.vx = 0;
      ball.vy = 0;
    }
  }

  // Posts: four small circles at the mouth corners. A low ball striking one bounces back.
  const posts = postPositions();
  for (let i = 0; i < posts.length; i += 1) {
    const p = posts[i];
    const dx = ball.x - p.x;
    const dy = ball.y - p.y;
    const dist = Math.hypot(dx, dy);
    const minDist = BALL.radius + GOAL.postR;
    if (dist > 0.001 && dist < minDist && ball.z < GOAL.barZ + 8) {
      const nx = dx / dist;
      const ny = dy / dist;
      ball.x = p.x + nx * minDist;
      ball.y = p.y + ny * minDist;
      const dot = ball.vx * nx + ball.vy * ny;
      if (dot < 0) {
        ball.vx -= 1.72 * dot * nx;
        ball.vy -= 1.72 * dot * ny;
        ball.vx *= 0.78;
        ball.vy *= 0.78;
        hitPost = true;
      }
    }
  }
  return hitPost ? 'post' : '';
}

export function postPositions() {
  const left = PITCH.x;
  const right = PITCH.x + PITCH.width;
  return [
    { x: left, y: PITCH_CY - GOAL.mouthHalf },
    { x: left, y: PITCH_CY + GOAL.mouthHalf },
    { x: right, y: PITCH_CY - GOAL.mouthHalf },
    { x: right, y: PITCH_CY + GOAL.mouthHalf },
  ];
}

/**
 * Where the ball is relative to the pitch this step:
 * 'goal-left' / 'goal-right' (crossed that line inside the mouth, under the bar),
 * 'out-side' (over a touchline), 'out-left' / 'out-right' (behind a goal line, wide or over),
 * or '' while it is still in play.
 */
export function ballBoundary(ball) {
  const left = PITCH.x;
  const right = PITCH.x + PITCH.width;
  const top = PITCH.y;
  const bottom = PITCH.y + PITCH.height;
  const inMouth = Math.abs(ball.y - PITCH_CY) <= GOAL.mouthHalf;
  if (ball.x < left - BALL.radius * 0.4) {
    return inMouth && ball.z < GOAL.barZ ? 'goal-left' : 'out-left';
  }
  if (ball.x > right + BALL.radius * 0.4) {
    return inMouth && ball.z < GOAL.barZ ? 'goal-right' : 'out-right';
  }
  if (ball.y < top - BALL.radius * 0.4 || ball.y > bottom + BALL.radius * 0.4) return 'out-side';
  return '';
}

/** Predicted ball position after `t` seconds of straight roll, for interceptions and dives. */
export function predictBall(ball, t) {
  return { x: ball.x + ball.vx * t, y: ball.y + ball.vy * t };
}
