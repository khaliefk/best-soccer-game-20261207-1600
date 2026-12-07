// Drawing only: match state in, pixels out. The pitch with its mowing stripes and marked
// areas, two netted goals, stands full of kampung crowd that bounces when a goal goes in,
// players drawn as little running characters in readable kits with numbers, a ball that
// grows as a shot rises while its shadow shrinks beneath it, the scoreboard and clock, the
// stamina and power meters, confetti, and the title, pause and full-time panels. Confetti
// and crowd motion are pure functions of match time and the goal seed, so a staged
// screenshot scene renders identically every time.
import { CROWD_COLOURS, FONT, GOAL, PALETTE, PITCH, PITCH_CX, PITCH_CY, TEAMS, VIEW } from './config.js';
import { createRandom } from './random.js';
import { PHASE_GOAL } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const TITLE_PANEL = { x: 290, y: 92, w: 700, h: 536 };
const END_PANEL = { x: 340, y: 110, w: 600, h: 500 };

/** Clickable buttons on the title screen, in logical coordinates. */
export function titleButtons(ui) {
  const buttons = [];
  const durations = [60, 120, 180];
  durations.forEach((d, i) => {
    buttons.push({ id: `dur-${d}`, label: `${d / 60} MIN`, x: 430 + i * 148, y: 408, w: 132, h: 42, active: ui.duration === d });
  });
  ['easy', 'normal', 'hard'].forEach((key, i) => {
    buttons.push({ id: `diff-${key}`, label: key.toUpperCase(), x: 430 + i * 148, y: 468, w: 132, h: 42, active: ui.difficulty === key });
  });
  buttons.push({ id: 'start', label: 'START MATCH', x: 490, y: 532, w: 300, h: 56, active: true, big: true });
  return buttons;
}

/** Clickable buttons on the full-time screen. */
export function endButtons() {
  return [
    { id: 'again', label: 'PLAY AGAIN', x: 420, y: 520, w: 200, h: 50, active: true, big: true },
    { id: 'menu', label: 'TITLE', x: 660, y: 520, w: 200, h: 50, active: false, big: true },
  ];
}

/** Clickable buttons on the pause panel. */
export function pauseButtons() {
  return [
    { id: 'resume', label: 'RESUME', x: 430, y: 360, w: 190, h: 48, active: true },
    { id: 'restart', label: 'RESTART', x: 640, y: 360, w: 190, h: 48, active: false },
    { id: 'menu', label: 'TITLE', x: 540, y: 426, w: 200, h: 44, active: false },
  ];
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const fonts = new Map();

  // The crowd is laid out once: rows of heads in the top and bottom stands.
  const crowdRng = createRandom(20261207);
  const crowd = [];
  for (let row = 0; row < 4; row += 1) {
    for (let x = 18; x < VIEW.width - 10; x += 17) {
      crowd.push({
        x: x + crowdRng() * 7,
        y: 16 + row * 15 + crowdRng() * 4,
        colour: CROWD_COLOURS[Math.floor(crowdRng() * CROWD_COLOURS.length)],
        phase: crowdRng() * Math.PI * 2,
        speed: 2.2 + crowdRng() * 2.4,
      });
    }
  }
  for (let row = 0; row < 2; row += 1) {
    for (let x = 18; x < VIEW.width - 10; x += 17) {
      crowd.push({
        x: x + crowdRng() * 7,
        y: VIEW.height - 26 + row * 14 + crowdRng() * 4,
        colour: CROWD_COLOURS[Math.floor(crowdRng() * CROWD_COLOURS.length)],
        phase: crowdRng() * Math.PI * 2,
        speed: 2.2 + crowdRng() * 2.4,
      });
    }
  }

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    canvas.width = Math.round(window.innerWidth * ratio);
    canvas.height = Math.round(window.innerHeight * ratio);
    view.scale = Math.min(canvas.width / VIEW.width, canvas.height / VIEW.height);
    view.x = (canvas.width - VIEW.width * view.scale) / 2;
    view.y = (canvas.height - VIEW.height * view.scale) / 2;
  }
  window.addEventListener('resize', resize);
  resize();

  function toLogical(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const ratio = window.devicePixelRatio || 1;
    const px = (clientX - rect.left) * ratio;
    const py = (clientY - rect.top) * ratio;
    return { x: (px - view.x) / view.scale, y: (py - view.y) / view.scale };
  }

  function font(size, weight) {
    const key = `${weight || 400}-${size}`;
    if (!fonts.has(key)) fonts.set(key, `${weight || 400} ${size}px ${FONT}`);
    return fonts.get(key);
  }

  function text(value, x, y, size, colour, align, weight) {
    ctx.font = font(size, weight);
    ctx.fillStyle = colour;
    ctx.textAlign = align || 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(value, x, y);
  }

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  function drawStands(state) {
    ctx.fillStyle = PALETTE.stand;
    ctx.fillRect(0, 0, VIEW.width, 84);
    ctx.fillRect(0, VIEW.height - 44, VIEW.width, 44);
    ctx.fillStyle = PALETTE.standBand;
    ctx.fillRect(0, 80, VIEW.width, 6);
    ctx.fillRect(0, VIEW.height - 48, VIEW.width, 6);
    const excitement = state.crowd;
    for (const fan of crowd) {
      const jump = Math.abs(Math.sin(state.time * fan.speed + fan.phase)) * (1.5 + excitement * 6);
      const y = fan.y - jump;
      ctx.fillStyle = fan.colour;
      ctx.beginPath();
      ctx.arc(fan.x, y, 4.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(fan.x - 4.6, y + 3.4, 9.2, 6);
      if (excitement > 0.75) {
        ctx.strokeStyle = fan.colour;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(fan.x - 4, y + 4);
        ctx.lineTo(fan.x - 7, y - 3 - jump * 0.4);
        ctx.moveTo(fan.x + 4, y + 4);
        ctx.lineTo(fan.x + 7, y - 3 - jump * 0.4);
        ctx.stroke();
      }
    }
  }

  function drawPitch() {
    ctx.fillStyle = PALETTE.grassEdge;
    ctx.fillRect(PITCH.x - 26, PITCH.y - 20, PITCH.width + 52, PITCH.height + 40);
    const bands = 12;
    const bandW = PITCH.width / bands;
    for (let i = 0; i < bands; i += 1) {
      ctx.fillStyle = i % 2 === 0 ? PALETTE.grassA : PALETTE.grassB;
      ctx.fillRect(PITCH.x + i * bandW, PITCH.y, bandW + 1, PITCH.height);
    }
    ctx.strokeStyle = PALETTE.line;
    ctx.lineWidth = 3;
    ctx.strokeRect(PITCH.x, PITCH.y, PITCH.width, PITCH.height);
    ctx.beginPath();
    ctx.moveTo(PITCH_CX, PITCH.y);
    ctx.lineTo(PITCH_CX, PITCH.y + PITCH.height);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(PITCH_CX, PITCH_CY, 80, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = PALETTE.line;
    ctx.beginPath();
    ctx.arc(PITCH_CX, PITCH_CY, 4, 0, Math.PI * 2);
    ctx.fill();
    drawPenaltyArea(PITCH.x, 1);
    drawPenaltyArea(PITCH.x + PITCH.width, -1);
    const corners = [
      [PITCH.x, PITCH.y, 0],
      [PITCH.x + PITCH.width, PITCH.y, Math.PI / 2],
      [PITCH.x + PITCH.width, PITCH.y + PITCH.height, Math.PI],
      [PITCH.x, PITCH.y + PITCH.height, -Math.PI / 2],
    ];
    ctx.lineWidth = 2.5;
    for (const [cx, cy, start] of corners) {
      ctx.beginPath();
      ctx.arc(cx, cy, 15, start, start + Math.PI / 2);
      ctx.stroke();
    }
  }

  function drawPenaltyArea(lineX, dir) {
    const boxW = 152;
    const boxH = 308;
    const sixW = 62;
    const sixH = 168;
    ctx.strokeStyle = PALETTE.line;
    ctx.lineWidth = 3;
    ctx.strokeRect(dir > 0 ? lineX : lineX - boxW, PITCH_CY - boxH / 2, boxW, boxH);
    ctx.strokeRect(dir > 0 ? lineX : lineX - sixW, PITCH_CY - sixH / 2, sixW, sixH);
    ctx.fillStyle = PALETTE.line;
    ctx.beginPath();
    ctx.arc(lineX + dir * 108, PITCH_CY, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    const arcX = lineX + dir * boxW;
    ctx.arc(arcX, PITCH_CY, 62, dir > 0 ? -0.93 : Math.PI - 0.93, dir > 0 ? 0.93 : Math.PI + 0.93, dir < 0);
    ctx.stroke();
  }

  function drawGoal(lineX, dir) {
    const top = PITCH_CY - GOAL.mouthHalf;
    const height = GOAL.mouthHalf * 2;
    const netX = dir > 0 ? lineX : lineX - GOAL.depth;
    ctx.fillStyle = 'rgba(240, 255, 246, 0.16)';
    ctx.fillRect(netX, top, GOAL.depth, height);
    ctx.strokeStyle = 'rgba(240, 255, 246, 0.4)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 4; i += 1) {
      ctx.beginPath();
      ctx.moveTo(netX + (GOAL.depth / 4) * i, top);
      ctx.lineTo(netX + (GOAL.depth / 4) * i, top + height);
      ctx.stroke();
    }
    for (let i = 1; i < 7; i += 1) {
      ctx.beginPath();
      ctx.moveTo(netX, top + (height / 7) * i);
      ctx.lineTo(netX + GOAL.depth, top + (height / 7) * i);
      ctx.stroke();
    }
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.strokeRect(netX, top, GOAL.depth, height);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(lineX, top, GOAL.postR + 1, 0, Math.PI * 2);
    ctx.arc(lineX, top + height, GOAL.postR + 1, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawBall(ball) {
    const lift = Math.min(1, ball.z / 90);
    const shadowR = 8 - lift * 3.5;
    ctx.fillStyle = `rgba(0, 0, 0, ${0.3 - lift * 0.16})`;
    ctx.beginPath();
    ctx.ellipse(ball.x + lift * 10, ball.y + 6 + lift * 4, shadowR, shadowR * 0.45, 0, 0, Math.PI * 2);
    ctx.fill();
    const r = 7 + ball.z * 0.16;
    const bx = ball.x;
    const by = ball.y - ball.z * 0.55;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(bx, by, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#22303a';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.fillStyle = '#22303a';
    for (let i = 0; i < 5; i += 1) {
      const a = ball.spin + (i * Math.PI * 2) / 5;
      ctx.beginPath();
      ctx.arc(bx + Math.cos(a) * r * 0.55, by + Math.sin(a) * r * 0.55, r * 0.22, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.beginPath();
    ctx.arc(bx, by, r * 0.24, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    ctx.beginPath();
    ctx.arc(bx - r * 0.32, by - r * 0.36, r * 0.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Players are drawn about a third larger than life so kits, numbers and run
  // cycles stay readable at contact-sheet size; the ball and aim line keep
  // their own scale, so a bigger figure never hides either.
  const PLAYER_SCALE = 1.32;

  function drawPlayer(p, state) {
    const team = TEAMS[p.team];
    const speed = Math.hypot(p.vx, p.vy);
    const running = speed > 18;
    const stride = running ? Math.sin(p.runPhase) * 6.5 : 0;
    const bob = running ? Math.abs(Math.sin(p.runPhase)) * 1.6 : Math.sin(state.time * 2 + p.id) * 0.5;
    const celebrating = state.phase === PHASE_GOAL && p.id === state.scorerId;
    const diving = p.diveT > 0;
    const lean = Math.cos(p.facing) * 2.2;

    // Everything below is drawn in player-local coordinates (origin at the
    // feet) under one scale, so shadow, legs, body and head grow together.
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.scale(PLAYER_SCALE, PLAYER_SCALE);

    ctx.fillStyle = PALETTE.shadow;
    ctx.beginPath();
    ctx.ellipse(0, 3, 11, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();

    if (state.activeId === p.id && !state.demo) {
      const pulse = 1 + Math.sin(state.time * 6) * 0.08;
      ctx.strokeStyle = '#ffd23f';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.ellipse(0, 3, 15 * pulse, 6.4 * pulse, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#ffd23f';
      ctx.beginPath();
      ctx.moveTo(-6, -36);
      ctx.lineTo(6, -36);
      ctx.lineTo(0, -28);
      ctx.closePath();
      ctx.fill();
    }

    const baseY = -bob;
    if (diving) {
      ctx.save();
      ctx.translate(0, baseY - 8);
      ctx.rotate(p.diveDir * 1.25);
      drawBody(p, team, 0, true, false);
      ctx.restore();
      ctx.restore();
      return;
    }
    // Legs with socks and boots, swinging against each other.
    ctx.strokeStyle = p.skin;
    ctx.lineWidth = 3.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-3.4, baseY - 9);
    ctx.lineTo(-3.4 + stride, baseY - 1);
    ctx.moveTo(3.4, baseY - 9);
    ctx.lineTo(3.4 - stride, baseY - 1);
    ctx.stroke();
    ctx.fillStyle = '#14181d';
    ctx.fillRect(-5.6 + stride, baseY - 2.4, 5, 2.6);
    ctx.fillRect(1.2 - stride, baseY - 2.4, 5, 2.6);
    drawBody(p, team, lean, false, celebrating);
    ctx.restore();
    void running;
  }

  function drawBody(p, team, lean, diving, celebrating) {
    const shirt = p.role === 'GK' ? '#f5b301' : team.shirt;
    const shirtDark = p.role === 'GK' ? '#c78d00' : team.shirtDark;
    const shorts = p.role === 'GK' ? '#1c2430' : team.shorts;
    const x = diving ? 0 : lean;
    const top = diving ? -16 : -24;
    // Shorts.
    ctx.fillStyle = shorts;
    ctx.fillRect(x - 6.4, top + 13, 12.8, 6.4);
    // Torso with a darker side shade and the shirt number.
    ctx.fillStyle = shirt;
    roundRect(x - 7.4, top, 14.8, 14.5, 3.4);
    ctx.fill();
    ctx.fillStyle = shirtDark;
    ctx.fillRect(x + 3.4, top + 1.5, 3.4, 11.5);
    ctx.fillStyle = team.trim;
    ctx.fillRect(x - 7.4, top + 11.6, 14.8, 2);
    text(String(p.num), x - 0.6, top + 6.6, 9.5, p.role === 'GK' ? '#1c2430' : team.trim, 'center', 800);
    // Arms: swinging while running, thrown up in celebration, stretched in a dive.
    ctx.strokeStyle = shirt;
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    if (celebrating) {
      ctx.moveTo(x - 6.6, top + 3);
      ctx.lineTo(x - 10.6, top - 7);
      ctx.moveTo(x + 6.6, top + 3);
      ctx.lineTo(x + 10.6, top - 7);
    } else if (diving) {
      ctx.moveTo(x - 6.6, top + 3);
      ctx.lineTo(x - 13, top - 2);
      ctx.moveTo(x + 6.6, top + 3);
      ctx.lineTo(x + 13, top - 2);
    } else {
      const swing = Math.sin(p.runPhase) * 3.4;
      ctx.moveTo(x - 6.6, top + 3);
      ctx.lineTo(x - 8.6, top + 9.6 + swing);
      ctx.moveTo(x + 6.6, top + 3);
      ctx.lineTo(x + 8.6, top + 9.6 - swing);
    }
    ctx.stroke();
    // Head with hair.
    ctx.fillStyle = p.skin;
    ctx.beginPath();
    ctx.arc(x, top - 5.4, 5.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = p.hair;
    ctx.beginPath();
    ctx.arc(x, top - 6.6, 5.2, Math.PI * 1.02, Math.PI * 1.98);
    ctx.fill();
    ctx.fillRect(x - 5.2, top - 8.4, 10.4, 2.6);
  }

  function drawAim(state, ui) {
    if (!ui.aim || !ui.aim.active || state.demo) return;
    const active = state.activeId >= 0 ? state.players[state.activeId] : null;
    if (!active || state.ball.ownerId !== active.id) return;
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 210, 63, 0.85)';
    ctx.lineWidth = 2.4;
    ctx.setLineDash([7, 6]);
    ctx.beginPath();
    ctx.moveTo(active.x, active.y - 6);
    ctx.lineTo(ui.aim.x, ui.aim.y);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.arc(ui.aim.x, ui.aim.y, 8, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  function drawScoreboard(state, ui) {
    const w = 470;
    const x = VIEW.width / 2 - w / 2;
    const y = 10;
    ctx.fillStyle = PALETTE.panel;
    roundRect(x, y, w, 52, 12);
    ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 2;
    ctx.stroke();
    const home = TEAMS[0];
    const away = TEAMS[1];
    ctx.fillStyle = home.shirt;
    ctx.fillRect(x + 18, y + 17, 20, 18);
    ctx.fillStyle = away.shirt;
    ctx.fillRect(x + w - 38, y + 17, 20, 18);
    text(home.short, x + 48, y + 27, 19, PALETTE.text, 'left', 800);
    text(away.short, x + w - 48, y + 27, 19, PALETTE.text, 'right', 800);
    text(`${state.score[0]} - ${state.score[1]}`, VIEW.width / 2, y + 27, 27, '#ffffff', 'center', 900);
    const clockW = 118;
    ctx.fillStyle = state.goldenGoal ? '#8a5a00' : '#0e2c18';
    roundRect(VIEW.width / 2 - clockW / 2, y + 56, clockW, 30, 8);
    ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 1.6;
    ctx.stroke();
    text(ui.clockText, VIEW.width / 2, y + 72, 20, '#ffffff', 'center', 800);
    ctx.fillStyle = 'rgba(8, 24, 14, 0.85)';
    roundRect(VIEW.width / 2 - 52, y + 88, 104, 16, 6);
    ctx.fill();
    text(state.goldenGoal ? 'GOLDEN GOAL' : 'MATCH CLOCK', VIEW.width / 2, y + 96, 10, PALETTE.accent, 'center', 700);
    ctx.fillStyle = 'rgba(8, 24, 14, 0.82)';
    roundRect(10, 8, 168, 48, 9);
    ctx.fill();
    roundRect(VIEW.width - 178, 8, 168, 48, 9);
    ctx.fill();
    text('KAMPUNG CUP', 22, 26, 17, PALETTE.accent, 'left', 900);
    text('Golden Boot', 22, 46, 12.5, PALETTE.muted, 'left', 600);
    text(ui.muted ? 'M: sound off' : 'M: sound on', VIEW.width - 22, 26, 12, PALETTE.muted, 'right', 600);
    text('P: pause', VIEW.width - 22, 46, 12, PALETTE.muted, 'right', 600);
  }

  function drawMeters(state) {
    const active = state.activeId >= 0 ? state.players[state.activeId] : null;
    const x = 22;
    const y = VIEW.height - 38;
    ctx.fillStyle = PALETTE.panel;
    roundRect(x - 8, y - 6, 352, 40, 10);
    ctx.fill();
    text('STAMINA', x, y + 4, 10.5, PALETTE.muted, 'left', 700);
    ctx.fillStyle = '#233527';
    ctx.fillRect(x + 62, y - 1, 96, 9);
    if (active) {
      const st = active.stamina;
      ctx.fillStyle = st > 0.45 ? '#39d353' : st > 0.2 ? '#ffd23f' : '#ff5d5d';
      ctx.fillRect(x + 62, y - 1, 96 * st, 9);
    }
    text('POWER', x + 172, y + 4, 10.5, PALETTE.muted, 'left', 700);
    ctx.fillStyle = '#233527';
    ctx.fillRect(x + 222, y - 1, 96, 9);
    const power = state.charging ? state.power : 0;
    const grad = ctx.createLinearGradient(x + 222, 0, x + 318, 0);
    grad.addColorStop(0, '#39d353');
    grad.addColorStop(0.6, '#ffd23f');
    grad.addColorStop(1, '#ff5d5d');
    ctx.fillStyle = grad;
    ctx.fillRect(x + 222, y - 1, 96 * power, 9);
    ctx.fillStyle = 'rgba(8, 24, 14, 0.82)';
    roundRect(VIEW.width - 618, VIEW.height - 30, 606, 24, 8);
    ctx.fill();
    text('WASD move · Shift sprint · J pass/tackle · hold K shoot · C through · L switch · mouse aim', VIEW.width - 22, VIEW.height - 17, 11.5, 'rgba(245,255,247,0.9)', 'right', 600);
  }

  function drawMessage(state) {
    if (state.phase === PHASE_GOAL) {
      const t = Math.min(1, state.phaseT / 0.35);
      const scale = 0.7 + 0.3 * t;
      ctx.save();
      ctx.translate(VIEW.width / 2, 250);
      ctx.scale(scale, scale);
      ctx.fillStyle = 'rgba(8, 24, 14, 0.72)';
      roundRect(-260, -52, 520, 104, 16);
      ctx.fill();
      ctx.strokeStyle = PALETTE.accent;
      ctx.lineWidth = 3;
      ctx.stroke();
      const team = TEAMS[state.goalTeam];
      text('GOAL!', 0, -14, 56, '#ffd23f', 'center', 900);
      text(`${team.name}  ${state.score[0]} - ${state.score[1]}`, 0, 30, 21, '#ffffff', 'center', 800);
      ctx.restore();
      return;
    }
    if (state.messageT <= 0 || !state.message) return;
    ctx.fillStyle = 'rgba(8, 24, 14, 0.78)';
    roundRect(VIEW.width / 2 - 210, 196, 420, 46, 12);
    ctx.fill();
    text(state.message, VIEW.width / 2, 220, 21, '#ffffff', 'center', 800);
  }

  function drawConfetti(state) {
    if (state.phase !== PHASE_GOAL) return;
    const rng = createRandom(state.goalSeed);
    const colours = ['#ffd23f', '#ff6b6b', '#4ecdc4', '#54a0ff', '#f368e0', '#1dd1a1'];
    for (let i = 0; i < 130; i += 1) {
      const startX = VIEW.width / 2 + (rng() - 0.5) * 760;
      const speed = 70 + rng() * 150;
      const sway = rng() * Math.PI * 2;
      const colour = colours[Math.floor(rng() * colours.length)];
      const size = 4 + rng() * 5;
      const fall = state.phaseT * speed;
      const x = startX + Math.sin(state.phaseT * 3 + sway) * 22;
      const y = 120 + fall;
      if (y > VIEW.height - 30) continue;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(sway + state.phaseT * (2 + (i % 5)));
      ctx.fillStyle = colour;
      ctx.fillRect(-size / 2, -size / 4, size, size / 2);
      ctx.restore();
    }
  }

  function drawButton(button) {
    ctx.fillStyle = button.active ? PALETTE.accent : 'rgba(20, 48, 30, 0.92)';
    roundRect(button.x, button.y, button.w, button.h, 10);
    ctx.fill();
    ctx.strokeStyle = button.active ? '#ffffff' : PALETTE.panelEdge;
    ctx.lineWidth = button.active ? 2.4 : 1.6;
    ctx.stroke();
    text(button.label, button.x + button.w / 2, button.y + button.h / 2 + 1, button.big ? 21 : 17, button.active ? '#14250f' : PALETTE.text, 'center', 800);
  }

  function drawTitle(state, ui) {
    ctx.fillStyle = 'rgba(4, 16, 8, 0.45)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.fillStyle = PALETTE.panel;
    roundRect(TITLE_PANEL.x, TITLE_PANEL.y, TITLE_PANEL.w, TITLE_PANEL.h, 20);
    ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 2.6;
    ctx.stroke();
    const cx = VIEW.width / 2;
    text('KAMPUNG CUP', cx, 152, 54, '#ffd23f', 'center', 900);
    text('Golden Boot', cx, 192, 25, '#ffffff', 'center', 700);
    text('Six-a-side village football. Shape the move, beat the press, lift the cup.', cx, 224, 17.5, PALETTE.muted, 'center', 500);
    const lines = [
      ['Move', 'WASD / arrows', 'Sprint', 'Shift (stamina)'],
      ['Pass', 'J / Z or click', 'Through ball', 'C'],
      ['Shoot', 'hold K / X, release', 'Switch player', 'L / Space'],
      ['Tackle', 'J when defending', 'Aim', 'mouse'],
    ];
    lines.forEach((row, i) => {
      const y = 258 + i * 34;
      text(row[0], cx - 305, y, 17.5, PALETTE.accent, 'left', 800);
      text(row[1], cx - 195, y, 17, PALETTE.text, 'left', 500);
      text(row[2], cx + 35, y, 17.5, PALETTE.accent, 'left', 800);
      text(row[3], cx + 175, y, 17, PALETTE.text, 'left', 500);
    });
    text('Passing, pressing, shooting and stamina reward shaping a move, not chasing the ball.', cx, 396, 16, PALETTE.muted, 'center', 500);
    for (const button of titleButtons(ui)) drawButton(button);
    text('Enter starts · 1/2/3 pick length · P pauses · R restarts · M mutes', cx, 612, 14.5, PALETTE.muted, 'center', 500);
    void state;
  }

  function drawPause(ui) {
    ctx.fillStyle = 'rgba(4, 16, 8, 0.55)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.fillStyle = PALETTE.panel;
    roundRect(400, 230, 480, 260, 18);
    ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 2.4;
    ctx.stroke();
    text('PAUSED', VIEW.width / 2, 292, 38, '#ffd23f', 'center', 900);
    text('Take a breath. The kampung waits.', VIEW.width / 2, 330, 15, PALETTE.muted, 'center', 500);
    for (const button of pauseButtons()) drawButton(button);
    void ui;
  }

  function drawOver(state, ui) {
    ctx.fillStyle = 'rgba(4, 16, 8, 0.5)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.fillStyle = PALETTE.panel;
    roundRect(END_PANEL.x, END_PANEL.y, END_PANEL.w, END_PANEL.h, 20);
    ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 2.6;
    ctx.stroke();
    const cx = VIEW.width / 2;
    text('FULL TIME', cx, 158, 46, '#ffd23f', 'center', 900);
    const [a, b] = state.score;
    const verdict = a > b ? `${TEAMS[0].name} win the cup!` : b > a ? `${TEAMS[1].name} take it` : 'Honours even — a draw';
    text(verdict, cx, 202, 24, '#ffffff', 'center', 800);
    text(`${TEAMS[0].short}  ${a} - ${b}  ${TEAMS[1].short}`, cx, 242, 38, '#ffffff', 'center', 900);
    const rows = [
      ['Shots', state.stats.shots[0], state.stats.shots[1]],
      ['On target', state.stats.onTarget[0], state.stats.onTarget[1]],
      ['Passes', state.stats.passes[0], state.stats.passes[1]],
      ['Tackles won', state.stats.tackles[0], state.stats.tackles[1]],
      ['Saves', state.stats.saves[0], state.stats.saves[1]],
      ['Possession', `${ui.possessionPct}%`, `${100 - ui.possessionPct}%`],
    ];
    rows.forEach((row, i) => {
      const y = 288 + i * 37;
      text(String(row[1]), cx - 155, y, 24, '#ffffff', 'right', 800);
      text(row[0], cx, y, 19, PALETTE.muted, 'center', 600);
      text(String(row[2]), cx + 155, y, 24, '#ffffff', 'left', 800);
    });
    for (const button of endButtons()) drawButton(button);
    text('R plays again · Esc returns to the title', cx, 592, 14.5, PALETTE.muted, 'center', 500);
  }

  function draw(state, screen, ui) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = PALETTE.backdrop;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    if (state.shake > 0) {
      const s = state.shake;
      ctx.translate(Math.sin(state.time * 61) * s * 0.5, Math.cos(state.time * 53) * s * 0.4);
    }
    drawStands(state);
    drawPitch();
    drawGoal(PITCH.x, -1);
    drawGoal(PITCH.x + PITCH.width, 1);
    drawAim(state, ui);
    const drawables = [...state.players];
    drawables.sort((a, b) => a.y - b.y);
    let ballDrawn = false;
    for (const p of drawables) {
      if (!ballDrawn && state.ball.y < p.y) {
        drawBall(state.ball);
        ballDrawn = true;
      }
      drawPlayer(p, state);
    }
    if (!ballDrawn) drawBall(state.ball);
    drawConfetti(state);
    drawScoreboard(state, ui);
    if (screen === SCREEN_PLAY || screen === SCREEN_PAUSED) {
      drawMeters(state);
      drawMessage(state);
    }
    if (screen === SCREEN_TITLE) drawTitle(state, ui);
    else if (screen === SCREEN_PAUSED) drawPause(ui);
    else if (screen === SCREEN_OVER) drawOver(state, ui);
  }

  return { draw, toLogical };
}
