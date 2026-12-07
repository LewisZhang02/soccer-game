// Starlight Striker — shared constants, teams and tuning.
// Everything the simulation and the renderer agree on lives here so a
// balance change is a one-line edit instead of a treasure hunt.

export const VIEW = { w: 1280, h: 800 };
// The pitch rectangle inside the stadium drawing, in canvas pixels.
export const PITCH = { x: 96, y: 118, w: 1088, h: 564 };
// World units: a 105 x 68 metre pitch scaled by ten.
export const WORLD = { w: 1050, h: 680 };
export const GOAL = { half: 74, depth: 26, postR: 5 };
export const PLAYER_R = 12;
export const BALL_R = 7.5;

export const sx = (x) => PITCH.x + (x / WORLD.w) * PITCH.w;
export const sy = (y) => PITCH.y + (y / WORLD.h) * PITCH.h;
export const wx = (px) => ((px - PITCH.x) / PITCH.w) * WORLD.w;
export const wy = (py) => ((py - PITCH.y) / PITCH.h) * WORLD.h;

export const KITS = {
  teal:    { shirt: '#17c3a5', trim: '#eafffa', shorts: '#0b3b4d', stripe: '#0e7d68', socks: '#17c3a5', name: 'Teal glow' },
  magenta: { shirt: '#e04fa0', trim: '#ffeef7', shorts: '#3d1030', stripe: '#8f2a66', socks: '#e04fa0', name: 'Magenta' },
  amber:   { shirt: '#f2a81d', trim: '#fff6e0', shorts: '#4d2c05', stripe: '#9a6308', socks: '#f2a81d', name: 'Amber' },
  violet:  { shirt: '#7c5cff', trim: '#f1edff', shorts: '#24104d', stripe: '#4a2fb8', socks: '#7c5cff', name: 'Violet' },
  crimson: { shirt: '#d63b4a', trim: '#ffe9ea', shorts: '#3d0d14', stripe: '#7d1622', socks: '#d63b4a', name: 'Crimson' },
  azure:   { shirt: '#2f7fe0', trim: '#eaf4ff', shorts: '#0c2c52', stripe: '#174a8f', socks: '#2f7fe0', name: 'Azure' },
  gold:    { shirt: '#e8c33a', trim: '#26221a', shorts: '#26221a', stripe: '#8a6d14', socks: '#e8c33a', name: 'Gold' },
  keeper:  { shirt: '#f5f0e1', trim: '#222', shorts: '#222', stripe: '#b8a86a', socks: '#222', name: 'Keeper' },
};

// Skill-move and perfect-strike tuning, shared by input, world and HUD.
// A skill move is a short spin-dash that shrugs off one tackle; the
// perfect zone is the slice of the power meter where a released shot
// flies true and hard instead of wandering.
export const SKILL = { cooldown: 2.6, window: 0.55, dash: 118, staminaCost: 0.22 };
export const PERFECT = { lo: 0.72, hi: 0.9, spreadScale: 0.3, powerBonus: 0.08 };

// Momentum: recent shots, saves and final-third entries push a swing
// meter that decays back to even, so a team on top looks on top.
export const MOMENTUM = { shot: 0.32, onTarget: 0.22, goal: 1.0, save: 0.18, decay: 0.05 };

export const SKIN = ['#f2c79b', '#e0a878', '#c68642', '#8d5524', '#6b3f22', '#f7d7b5'];
export const HAIR = ['#20160f', '#3a2412', '#6b4423', '#b58a4a', '#d9d9d9', '#151515'];

// Five-a-side rosters. Roles: GK, DF, DF, MF, FW.
export const ROSTER_HOME = [
  { name: 'Iker Sol', num: 1, role: 'GK' },
  { name: 'Mara Voss', num: 4, role: 'DF' },
  { name: 'Theo Lind', num: 5, role: 'DF' },
  { name: 'Juno Park', num: 8, role: 'MF' },
  { name: 'Nova Reyes', num: 9, role: 'FW' },
];

export const CUP_TEAMS = [
  { name: 'Crimson Comets', short: 'COMETS', kit: 'crimson', level: 'rookie',
    roster: [
      { name: 'Pavel Rook', num: 1, role: 'GK' }, { name: 'Dario Fen', num: 3, role: 'DF' },
      { name: 'Owen Hale', num: 6, role: 'DF' }, { name: 'Silas Marr', num: 7, role: 'MF' },
      { name: 'Rudy Kest', num: 10, role: 'FW' } ] },
  { name: 'Azure Rovers', short: 'ROVERS', kit: 'azure', level: 'pro',
    roster: [
      { name: 'Milo Aren', num: 1, role: 'GK' }, { name: 'Cas Bren', num: 2, role: 'DF' },
      { name: 'Ivo Tarn', num: 5, role: 'DF' }, { name: 'Leo Fenn', num: 8, role: 'MF' },
      { name: 'Adam Vane', num: 9, role: 'FW' } ] },
  { name: 'Golden Titans', short: 'TITANS', kit: 'gold', level: 'legend',
    roster: [
      { name: 'Rhea Kade', num: 1, role: 'GK' }, { name: 'Orin Drax', num: 4, role: 'DF' },
      { name: 'Vera Holt', num: 5, role: 'DF' }, { name: 'Kian Miro', num: 10, role: 'MF' },
      { name: 'Zara Flint', num: 11, role: 'FW' } ] },
];

export const DIFFICULTY = {
  rookie: { label: 'Rookie', speed: 0.86, react: 0.42, press: 1, shotErr: 0.16, gk: 0.45, pass: 0.55, tackle: 0.30 },
  pro:    { label: 'Pro',    speed: 0.97, react: 0.26, press: 2, shotErr: 0.09, gk: 0.68, pass: 0.75, tackle: 0.50 },
  legend: { label: 'Legend', speed: 1.07, react: 0.15, press: 2, shotErr: 0.05, gk: 0.86, pass: 0.88, tackle: 0.65 },
};

// Formation anchors as fractions of the pitch for a team attacking +x.
// The whole shape slides toward the ball so teams stay compact, and the
// forward starts close enough to the centre spot to take kick-offs.
export const FORMATION = [
  { x: 0.045, y: 0.50 }, // GK
  { x: 0.22, y: 0.30 },  // DF
  { x: 0.22, y: 0.70 },  // DF
  { x: 0.40, y: 0.50 },  // MF
  { x: 0.52, y: 0.50 },  // FW
];

export const COMMENTARY = {
  goal: ['It is in! The net bulges and the crowd erupts!', 'Clinical! Buried beyond the keeper!',
    'What a strike — the stadium is shaking!', 'Top bins! No keeper on Earth saves that!'],
  save: ['Huge save! The keeper read it all the way!', 'Denied! Fingertips keep it out!'],
  post: ['Off the woodwork! So close!', 'It rattles the post and spins away!'],
  tackle: ['A crunching tackle wins it back!', 'Read like a book — possession changes hands!'],
  kickoff: ['We are under way under the lights!', 'The whistle blows and the night cup begins!'],
  corner: ['Corner kick — bodies pile into the box.', 'It is a corner. Danger brewing.'],
  foul: ['The referee blows — that one was late.', 'Free kick. The wall shuffles into place.'],
  nearMiss: ['Ooh! Inches wide — the crowd holds its breath!', 'So close! It whistles past the post!'],
  fulltime: ['The final whistle echoes around the stadium!', 'Full time under the lights!'],
  skill: ['A roulette spin — the marker is left grasping at air!', 'Silky! He rolls it past the challenge!',
    'Nutmeg! The crowd loves that one!', 'A drag-back and gone — pure street football!'],
  perfect: ['Struck perfectly — that one is arrowing in!', 'Sweet spot! No wander on that strike at all!'],
  cutback: ['Pulled back to the penalty spot — danger!', 'The cutback finds a runner in acres of space!'],
};

// Penalty shootout geometry, shared by the scene renderer and logic.
export const SHOOTOUT = { goalX: 340, goalW: 600, goalY: 170, goalH: 190, spotY: 640 };

export function pick(list, rand) {
  return list[Math.floor(rand() * list.length) % list.length];
}

// Small seeded RNG so screenshot scenes and tests are reproducible.
export function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
