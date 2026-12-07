// Kampung Cup: Golden Boot — every tuning number, colour and formation anchor in one place.
// The whole match is drawn on a fixed 1280x720 logical canvas; the renderer scales it to the
// window, so no rule in the game depends on the screen size. The pitch sits inside the canvas
// with crowd stands above and below it, and the scoreboard floats over the top stand.

export const VIEW = { width: 1280, height: 720 };

/** The pitch rectangle in logical pixels. Goals sit on its left and right edges. */
export const PITCH = { x: 64, y: 108, width: 1152, height: 548 };
export const PITCH_CX = PITCH.x + PITCH.width / 2;
export const PITCH_CY = PITCH.y + PITCH.height / 2;

/** Goal mouth half-height and net depth. A shot with ball height z above BAR flies over. */
export const GOAL = { mouthHalf: 54, depth: 30, barZ: 30, postR: 4 };

export const BALL = {
  radius: 7,
  friction: 0.62, // velocity kept per second on the grass (exponential decay base)
  airFriction: 0.9,
  gravity: 980,
  bounce: 0.45,
  maxSpeed: 980,
  trapSpeed: 330, // faster than this and a first touch may spill loose
};

export const RUNNER = {
  radius: 11,
  speed: 196,
  sprintMul: 1.42,
  dribbleMul: 0.86,
  keeperSpeed: 215,
  accel: 1400,
  staminaDrain: 0.34, // per second of sprinting
  staminaRegen: 0.16, // per second of walking or standing
  tackleRange: 30,
  tackleCooldown: 0.65,
  kickCooldown: 0.28,
};

/** Formation anchors in pitch-normalised coords for a team attacking right; mirrored for left. */
export const FORMATION = [
  { role: 'GK', num: 1, x: 0.035, y: 0.5 },
  { role: 'DF', num: 4, x: 0.2, y: 0.3 },
  { role: 'DF', num: 5, x: 0.2, y: 0.7 },
  { role: 'MF', num: 8, x: 0.38, y: 0.38 },
  { role: 'MF', num: 10, x: 0.38, y: 0.62 },
  { role: 'FW', num: 9, x: 0.47, y: 0.5 },
];

export const TEAMS = [
  {
    id: 0,
    name: 'Garuda Merah',
    short: 'GARUDA',
    shirt: '#d7263d',
    shirtDark: '#a31628',
    trim: '#ffffff',
    shorts: '#ffffff',
    socks: '#d7263d',
    skin: ['#8d5524', '#c68642', '#e0ac69', '#f1c27d'],
    hair: ['#1c1c1c', '#2b2118', '#111111', '#3a2a1a'],
  },
  {
    id: 1,
    name: 'Laut Biru',
    short: 'LAUT',
    shirt: '#1450b4',
    shirtDark: '#0d3a86',
    trim: '#ffd23f',
    shorts: '#ffd23f',
    socks: '#1450b4',
    skin: ['#e0ac69', '#8d5524', '#f1c27d', '#c68642'],
    hair: ['#241a12', '#0f0f0f', '#4a3220', '#1c1c1c'],
  },
];

export const DIFFICULTY = {
  easy: { label: 'Easy', aiSpeed: 0.88, aiReact: 0.32, keeperSkill: 0.62, shotErr: 46, pressMul: 0.8 },
  normal: { label: 'Normal', aiSpeed: 1.0, aiReact: 0.2, keeperSkill: 0.78, shotErr: 30, pressMul: 1.0 },
  hard: { label: 'Hard', aiSpeed: 1.1, aiReact: 0.12, keeperSkill: 0.9, shotErr: 18, pressMul: 1.18 },
};

export const MATCH_LENGTHS = [60, 120, 180];

export const PALETTE = {
  backdrop: '#0b2013',
  grassA: '#2e9e4f',
  grassB: '#279447',
  grassEdge: '#1d7a38',
  line: '#f4fff6',
  stand: '#17301f',
  standBand: '#1e4029',
  panel: 'rgba(8, 24, 14, 0.88)',
  panelEdge: '#ffd23f',
  text: '#f5fff7',
  muted: '#b9d6c0',
  accent: '#ffd23f',
  danger: '#ff5d5d',
  shadow: 'rgba(0, 0, 0, 0.28)',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Crowd dot colours for the stands: a kampung crowd in bright everyday clothes. */
export const CROWD_COLOURS = ['#ffd23f', '#ff6b6b', '#4ecdc4', '#f7f7f7', '#ff9f43', '#54a0ff', '#5f27cd', '#1dd1a1', '#f368e0', '#ff9ff3'];
