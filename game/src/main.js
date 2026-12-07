// Starlight Striker — game flow: title, matches, cup run, shootout.
// Wires input to the active player, runs the simulation loop, turns
// match events into sound, banners and commentary, and stages the
// deterministic scenes used for the submission screenshots.

import { VIEW, WORLD, CUP_TEAMS, DIFFICULTY, COMMENTARY, SHOOTOUT, PERFECT, SKILL, pick, makeRng, wx, wy, sx, sy } from './config.js';
import { Match, clamp, dist } from './world.js';
import { Brain } from './ai.js';
import { Renderer } from './render.js';
import { Input } from './input.js';
import { MatchAudio } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const input = new Input(canvas);
const renderer = new Renderer(ctx);
const audio = new MatchAudio();

const $ = (id) => document.getElementById(id);
const els = {
  hudTop: $('hud-top'), hudBottom: $('hud-bottom'),
  sbHome: $('sb-home'), sbAway: $('sb-away'), sbScore: $('sb-score'),
  sbClock: $('sb-clock'), sbHalf: $('sb-half'),
  stamina: $('stamina-fill'), power: $('power-fill'), commentary: $('commentary'),
  momentum: $('momentum-fill'), skillState: $('skill-state'), shotmap: $('shotmap'),
  banner: $('banner'), bannerTitle: $('banner-title'), bannerSub: $('banner-sub'),
  toast: $('toast'),
  title: $('screen-title'), help: $('screen-help'), pause: $('screen-pause'), end: $('screen-end'),
  endKicker: $('end-kicker'), endTitle: $('end-title'), endStats: $('end-stats'),
  pauseScore: $('pause-score'),
  difficulty: $('opt-difficulty'), length: $('opt-length'), kit: $('opt-kit'),
};

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') || 7);
const rng = makeRng(seed);

const game = {
  mode: 'title', // title | match | shootout
  match: null,
  brain: null,
  paused: false,
  stamina: 1,
  charge: 0,
  cupRound: 0,
  cupActive: false,
  bannerT: 0,
  toastT: 0,
  commentaryT: 0,
  shootout: null,
  time: 0,
  shotMode: params.get('shot') || null,
};

function say(text) {
  els.commentary.textContent = text;
  game.commentaryT = 5;
}

function showBanner(title, sub = '', seconds = 2.4) {
  els.bannerTitle.textContent = title;
  els.bannerSub.textContent = sub;
  els.banner.classList.remove('hidden');
  game.bannerT = seconds;
}

function showToast(text, seconds = 1.6) {
  els.toast.textContent = text;
  els.toast.classList.remove('hidden');
  game.toastT = seconds;
}

function hidePanels() {
  for (const el of [els.title, els.help, els.pause, els.end]) el.classList.add('hidden');
}

function startMatch({ away, difficultyKey, lengthSec, cup = false }) {
  const difficulty = DIFFICULTY[difficultyKey];
  game.match = new Match({
    away, difficulty, lengthSec,
    homeKit: els.kit.value, rng,
  });
  game.brain = new Brain(game.match);
  game.mode = 'match';
  game.paused = false;
  game.stamina = 1;
  game.charge = 0;
  game.cupActive = cup;
  hidePanels();
  els.hudTop.classList.remove('hidden');
  els.hudBottom.classList.remove('hidden');
  els.sbHome.textContent = 'STARLIGHT';
  els.sbAway.textContent = away.short;
  $('chip-home').style.background = game.match.teams[0].kit.shirt;
  $('chip-away').style.background = game.match.teams[1].kit.shirt;
  els.sbHalf.textContent = cup ? `CUP R${game.cupRound + 1}` : difficulty.label.toUpperCase();
  say(pick(COMMENTARY.kickoff, rng));
  audio.ensure();
  audio.whistle(false);
  showToast(cup ? `Star Cup — Round ${game.cupRound + 1}: vs ${away.name}` : `Kick-off: Starlight vs ${away.name}`, 2.2);
}

function startQuick() {
  const away = CUP_TEAMS[Math.floor(rng() * CUP_TEAMS.length)];
  game.cupActive = false;
  startMatch({ away, difficultyKey: els.difficulty.value, lengthSec: Number(els.length.value) });
}

function startCup() {
  game.cupRound = 0;
  const away = CUP_TEAMS[0];
  startMatch({ away, difficultyKey: away.level, lengthSec: Number(els.length.value), cup: true });
}

function nextCupRound() {
  game.cupRound += 1;
  const away = CUP_TEAMS[game.cupRound];
  startMatch({ away, difficultyKey: away.level, lengthSec: Number(els.length.value), cup: true });
}

// ---- penalty shootout ----------------------------------------------------
function startShootout() {
  game.mode = 'shootout';
  game.cupActive = false;
  game.shootout = {
    round: 0, turn: 'shoot', // shoot | defend | flight | result
    score: [0, 0], taken: [0, 0],
    keeperX: 0, diving: false, ballX: 0, ballY: 640, ballR: 13,
    target: null, dive: 0, t: 0, message: 'Your kick — click where to place it!',
    keeperKit: '#d63b4a', history: [],
  };
  hidePanels();
  els.hudTop.classList.remove('hidden');
  els.hudBottom.classList.remove('hidden');
  els.sbHome.textContent = 'STARLIGHT';
  els.sbAway.textContent = 'COMETS';
  els.sbHalf.textContent = 'PENS';
  say('Penalty shootout! Five kicks each. Place yours, then keep goal.');
  audio.ensure();
  audio.whistle(false);
}

function shootoutClick() {
  const s = game.shootout;
  if (!s || s.turn === 'flight' || s.turn === 'result') return;
  const mx = input.mouse.x, my = input.mouse.y;
  const gx = SHOOTOUT.goalX, gw = SHOOTOUT.goalW, gy = SHOOTOUT.goalY, gh = SHOOTOUT.goalH;
  if (s.turn === 'shoot') {
    const tx = clamp((mx - (gx + gw / 2)) / (gw / 2), -1.25, 1.25);
    const ty = clamp((my - gy) / gh, -0.25, 1.2);
    s.target = { x: tx, y: ty };
    s.dive = [-0.85, -0.4, 0, 0.4, 0.85][Math.floor(rng() * 5)];
    s.turn = 'flight';
    s.t = 0;
    audio.kick(0.7);
  } else if (s.turn === 'defend') {
    s.dive = mx < VIEW.w / 2 - 90 ? -0.85 : mx > VIEW.w / 2 + 90 ? 0.85 : 0;
    const skill = DIFFICULTY[els.difficulty.value].gk;
    const cornerBias = rng();
    const tx = (rng() < 0.5 ? -1 : 1) * (0.35 + cornerBias * 0.6);
    s.target = { x: tx, y: 0.25 + rng() * 0.6, cpuSkill: skill };
    s.turn = 'flight';
    s.t = 0;
    audio.kick(0.7);
  }
}

function updateShootout(dt) {
  const s = game.shootout;
  s.t += dt;
  if (s.turn === 'flight') {
    const t = clamp(s.t / 0.55, 0, 1);
    const ease = 1 - (1 - t) * (1 - t);
    s.ballX = s.target.x * ease;
    s.ballY = SHOOTOUT.spotY - ease * (SHOOTOUT.spotY - (SHOOTOUT.goalY + s.target.y * SHOOTOUT.goalH));
    s.ballR = 13 - ease * 4;
    s.keeperX = s.dive * clamp((s.t - 0.12) / 0.3, 0, 1);
    s.diving = s.t > 0.12;
    if (t >= 1) {
      const inGoal = Math.abs(s.target.x) <= 1 && s.target.y >= 0 && s.target.y <= 1;
      const saved = inGoal && Math.abs(s.keeperX - s.target.x) < 0.34 && rng() < 0.9;
      const scored = inGoal && !saved;
      const shooter = s.turn === 'flight' && s.taken[0] <= s.taken[1] && s.history.length % 2 === 0 ? 0 : 1;
      const who = s.history.length % 2 === 0 ? 0 : 1;
      s.taken[who] += 1;
      if (scored) s.score[who] += 1;
      s.history.push(scored);
      s.message = !inGoal ? 'Wide! It flies past the post!'
        : saved ? 'Saved! The keeper guessed right!'
        : 'Goal! Buried in the corner!';
      if (scored) { audio.goal(); renderer.burst(VIEW.w / 2 + s.ballX * 300, s.ballY, ['#2ee6c8', '#ffb340', '#ffffff'], 46, 300); }
      else if (saved) { audio.swell(0.18, 1.4); say('What a save! The crowd roars!'); }
      else audio.swell(0.12, 1.2);
      say(s.message);
      s.turn = 'result';
      s.t = 0;
      void shooter;
    }
  } else if (s.turn === 'result') {
    if (s.t > 1.7) {
      const [a, b] = s.score;
      const leftA = 5 - s.taken[0], leftB = 5 - s.taken[1];
      const decided = (a > b + leftB) || (b > a + leftA) || (s.taken[0] >= 5 && s.taken[1] >= 5 && a !== b);
      if (decided) return endShootout();
      s.ballX = 0; s.ballY = 640; s.ballR = 13; s.keeperX = 0; s.diving = false;
      s.turn = s.history.length % 2 === 0 ? 'shoot' : 'defend';
      s.message = s.turn === 'shoot' ? 'Your kick — click where to place it!' : 'Their kick — click a side to dive!';
      say(s.message);
      s.t = 0;
    }
  }
}

function endShootout() {
  const s = game.shootout;
  const won = s.score[0] > s.score[1];
  els.endKicker.textContent = 'Shootout result';
  els.endTitle.textContent = won ? `Starlight win the shootout ${s.score[0]} – ${s.score[1]}!` : `Comets take it ${s.score[1]} – ${s.score[0]}`;
  els.endStats.innerHTML = [
    stat(s.score[0], 'Your goals'), stat(s.score[1], 'Their goals'),
    stat(s.taken[0], 'Kicks taken'), stat(won ? 'ICE' : '—', won ? 'Nerves of' : 'So close'),
  ].join('');
  $('btn-next').classList.add('hidden');
  if (els.shotmap) els.shotmap.innerHTML = '<div class="shot-empty">Shootout — every kick from the spot</div>';
  els.end.classList.remove('hidden');
  if (won) { audio.goal(); renderer.burst(VIEW.w / 2, 260, ['#2ee6c8', '#ffb340', '#ff5d7a', '#ffffff'], 90, 380); }
  game.mode = 'title';
}

// ---- match control -------------------------------------------------------
function controlActive(dt) {
  const m = game.match;
  const p = m.byId(m.activeId);
  if (!p) return;
  const mv = input.moveVector();
  const sprinting = input.sprint && game.stamina > 0.02 && (mv.x || mv.y);
  if (sprinting) game.stamina = clamp(game.stamina - dt * 0.32, 0, 1);
  else game.stamina = clamp(game.stamina + dt * 0.14, 0, 1);

  const aimAngle = Math.atan2(wy(input.mouse.y) - p.y, wx(input.mouse.x) - p.x);
  if (m.ball.owner === p) p.face = (mv.x || mv.y) ? Math.atan2(mv.y, mv.x) : aimAngle;

  p.intent.x = p.x + mv.x * 60;
  p.intent.y = p.y + mv.y * 60;
  p.intent.sprint = sprinting;
  // The human's speed respects stamina: world reads intent.sprint only,
  // so gate it here by clearing sprint when exhausted (done above).

  if (input.switchQueued) switchPlayer();
  if (m.phase !== 'play') { game.charge = 0; return; }

  if (m.ball.owner === p) {
    // Skill move: spin past the marker toward your movement (or aim
    // when standing still). Costs stamina; the ring shows it is live.
    if (input.skillQueued && game.stamina >= SKILL.staminaCost) {
      const dashAngle = (mv.x || mv.y) ? Math.atan2(mv.y, mv.x) : aimAngle;
      if (m.skillMove(p, dashAngle)) {
        game.stamina = clamp(game.stamina - SKILL.staminaCost, 0, 1);
        audio.skill();
        say(pick(COMMENTARY.skill, rng));
        renderer.burst(sx(p.x), sy(p.y), ['#2ee6c8', '#ffd166', '#ffffff'], 18, 170);
        showToast('Skill move!', 1.1);
      }
    }
    if (input.shotHeld) game.charge = clamp(game.charge + dt / 0.75, 0, 1);
    if (input.shotReleased && game.charge > 0.02) {
      const moving = Math.hypot(p.vx, p.vy) > 60;
      // Long-range and full-power efforts wander more — unless the
      // release lands in the perfect zone, where the strike is true.
      const perfect = game.charge >= PERFECT.lo && game.charge <= PERFECT.hi;
      const range = Math.hypot(WORLD.w - p.x, WORLD.h / 2 - p.y);
      let spread = game.charge * 0.055 + (moving ? 0.03 : 0) + range / 9000;
      if (perfect) spread *= PERFECT.spreadScale;
      const err = spread * (rng() - 0.5) * 2;
      const power = clamp(0.25 + game.charge * 0.75 + (perfect ? PERFECT.powerBonus : 0), 0, 1);
      m.shoot(p, aimAngle + err, power, perfect);
      if (perfect) {
        audio.perfect();
        say(pick(COMMENTARY.perfect, rng));
        renderer.burst(sx(p.x), sy(p.y), ['#2ee6c8', '#ffffff'], 22, 200);
        showToast('Perfect strike!', 1.2);
      }
      game.charge = 0;
    }
    if (input.passQueued) {
      const mates = m.homePlayers().filter((q) => q !== p && q.role !== 'GK');
      const best = mates.sort((a, b) => passScore(p, b, aimAngle) - passScore(p, a, aimAngle))[0];
      // Holding Shift threads a through pass into the runner's path.
      if (best) m.pass(p, best, input.sprint);
    }
  } else {
    game.charge = 0;
    if (input.tackleQueued) m.tackle(p);
    if (input.shotReleased) m.tackle(p); // click also lunges when defending
  }
}

function passScore(from, to, aimAngle) {
  const a = Math.atan2(to.y - from.y, to.x - from.x);
  let d = Math.abs(a - aimAngle);
  while (d > Math.PI) d = Math.abs(d - Math.PI * 2);
  return (1 - d / Math.PI) * 100 - dist(from, to) * 0.04 + (to.x - from.x) * 0.05;
}

function switchPlayer() {
  const m = game.match;
  const sorted = m.homePlayers()
    .filter((p) => p.role !== 'GK')
    .sort((a, b) => dist(a, m.ball) - dist(b, m.ball));
  const idx = sorted.findIndex((p) => p.id === m.activeId);
  m.activeId = sorted[(idx + 1) % sorted.length].id;
}

function autoSwitch() {
  const m = game.match;
  if (m.ball.owner && m.ball.owner.team === 0 && m.ball.owner.role !== 'GK') {
    m.activeId = m.ball.owner.id;
    return;
  }
  const nearest = m.nearestHomeToBall();
  const current = m.byId(m.activeId);
  if (nearest && current && dist(nearest, m.ball) < dist(current, m.ball) - 26) {
    m.activeId = nearest.id;
  }
}

function handleEvents() {
  const m = game.match;
  for (const ev of m.events.splice(0)) {
    if (ev.type === 'kick') audio.kick(ev.power);
    if (ev.type === 'shot' && ev.power > 0.68) {
      renderer.burst(sx(m.ball.x), sy(m.ball.y), ['#ffffff', '#ffd166'], 12, 130);
    }
    if (ev.type === 'wide') { audio.nearMiss(); say(pick(COMMENTARY.nearMiss, rng)); }
    if (ev.type === 'post') { audio.post(); audio.nearMiss(); say(pick(COMMENTARY.post, rng)); renderer.shake = 3; }
    if (ev.type === 'tackle') { audio.tackle(); say(pick(COMMENTARY.tackle, rng)); }
    if (ev.type === 'skill') {
      audio.skill();
      renderer.dust(sx(ev.player.x), sy(ev.player.y), 8);
      if (ev.player.team === 1) say('The ' + ev.player.name.split(' ')[1] + ' spins away from trouble!');
    }
    if (ev.type === 'skillBeat') { say(pick(COMMENTARY.skill, rng)); renderer.burst(sx(ev.player.x), sy(ev.player.y), ['#2ee6c8', '#ffffff'], 12, 140); }
    if (ev.type === 'cutback') say(pick(COMMENTARY.cutback, rng));
    if (ev.type === 'save') {
      audio.swell(0.2, 1.6);
      say(pick(COMMENTARY.save, rng));
      renderer.dust(sx(ev.player.x), sy(ev.player.y), 10);
    }
    if (ev.type === 'foul') { audio.whistle(false); say(pick(COMMENTARY.foul, rng)); showToast('Free kick', 1.4); }
    if (ev.type === 'corner') { say(pick(COMMENTARY.corner, rng)); showToast('Corner kick', 1.4); }
    if (ev.type === 'throwin') showToast('Throw-in', 1.2);
    if (ev.type === 'goalkick') showToast('Goal kick', 1.2);
    if (ev.type === 'goldenGoal') { showBanner('GOLDEN GOAL', 'Next goal wins it!', 2.2); audio.whistle(false); }
    if (ev.type === 'goal') {
      const scorer = ev.scorer;
      let sub = scorer ? `#${scorer.num} ${scorer.name} scores for ${m.teams[ev.team].name}!` : '';
      if (ev.assist) sub += ` Assist: ${ev.assist.name}.`;
      showBanner(ev.team === 0 ? 'GOAL!' : 'GOAL', sub, 2.6);
      say(pick(COMMENTARY.goal, rng));
      audio.goal();
      renderer.shake = 6;
      const gx = ev.team === 0 ? sx(WORLD.w) : sx(0);
      renderer.burst(gx, sy(WORLD.h / 2), ['#2ee6c8', '#ffb340', '#ff5d7a', '#ffffff'], 80, 360);
      m.netBulge.t = 1;
    }
    if (ev.type === 'fulltime') endMatch();
  }
  if (m.netBulge.t > 0) m.netBulge.t = Math.max(0, m.netBulge.t - 0.02);
}

function endMatch() {
  const m = game.match;
  const [a, b] = [m.teams[0].score, m.teams[1].score];
  const won = a > b;
  audio.whistle(true);
  els.endKicker.textContent = game.cupActive ? `Star Cup — Round ${game.cupRound + 1}` : 'Full time';
  els.endTitle.textContent = won ? `Starlight win ${a} – ${b}!`
    : a === b ? `Honours even, ${a} – ${b}` : `${m.teams[1].name} win ${b} – ${a}`;
  const scorers = m.players.filter((p) => p.goals > 0)
    .map((p) => `${p.name} ×${p.goals}`).join(' · ');
  const potm = m.playerOfMatch();
  els.endStats.innerHTML = [
    stat(`${a} – ${b}`, 'Score'),
    stat(`${m.stats[0].shots} / ${m.stats[1].shots}`, 'Shots'),
    stat(`${m.stats[0].onTarget} / ${m.stats[1].onTarget}`, 'On target'),
    stat(`${m.xg[0].toFixed(2)} / ${m.xg[1].toFixed(2)}`, 'Expected goals'),
    stat(`${m.possessionPct()}%`, 'Possession'),
    stat(m.stats[0].saves + m.stats[1].saves, 'Saves'),
    stat(m.stats[0].tackles, 'Your tackles'),
    stat(scorers || '—', 'Scorers'),
    stat(potm ? potm.name : '—', 'Player of the match'),
  ].join('');
  renderShotMap(m);
  const next = $('btn-next');
  if (game.cupActive && won && game.cupRound < 2) {
    next.textContent = `Next: ${CUP_TEAMS[game.cupRound + 1].name}`;
    next.classList.remove('hidden');
  } else next.classList.add('hidden');
  if (won && game.cupActive && game.cupRound === 2) {
    els.endKicker.textContent = 'Star Cup Final';
    els.endTitle.textContent = 'Starlight lift the Neon Night Cup!';
    renderer.burst(VIEW.w / 2, 240, ['#ffd166', '#2ee6c8', '#ffffff', '#ff5d7a'], 130, 420);
  }
  els.end.classList.remove('hidden');
  if (won) audio.goal();
}

function stat(value, label) {
  return `<div class="stat"><b>${value}</b><span>${label}</span></div>`;
}

// Shot map: every effort plotted where it was struck. Away shots are
// mirrored so both teams attack the same way in the picture.
function renderShotMap(m) {
  if (!els.shotmap) return;
  if (!m.shotLog || m.shotLog.length === 0) {
    els.shotmap.innerHTML = '<div class="shot-empty">No shots — a cagey night</div>';
    return;
  }
  els.shotmap.innerHTML = m.shotLog.map((s) => {
    const x = s.team === 0 ? (s.x / WORLD.w) * 100 : 100 - (s.x / WORLD.w) * 100;
    const y = (s.y / WORLD.h) * 100;
    const size = 9 + s.xg * 22;
    const cls = s.goal ? 'shot-dot goal' : s.team === 0 ? 'shot-dot home' : 'shot-dot away';
    const label = `${s.team === 0 ? 'Starlight' : m.teams[1].name} shot, xG ${s.xg.toFixed(2)}${s.goal ? ', goal' : s.onTarget ? ', on target' : ''}`;
    return `<span class="${cls}" title="${label}" style="left:${x.toFixed(1)}%;top:${y.toFixed(1)}%;width:${size.toFixed(0)}px;height:${size.toFixed(0)}px"></span>`;
  }).join('');
}

function updateHud() {
  if (game.mode === 'shootout' && game.shootout) {
    const s = game.shootout;
    els.sbScore.textContent = `${s.score[0]} – ${s.score[1]}`;
    els.sbClock.textContent = `KICK ${Math.min(s.taken[0] + s.taken[1] + 1, 10)}/10`;
    els.stamina.style.width = '100%';
    els.power.style.width = '0%';
    return;
  }
  const m = game.match;
  if (!m) return;
  els.sbScore.textContent = `${m.teams[0].score} – ${m.teams[1].score}`;
  els.sbClock.textContent = m.goldenGoal ? 'GOLDEN' : m.clockText();
  els.stamina.style.width = `${Math.round(game.stamina * 100)}%`;
  els.power.style.width = `${Math.round(game.charge * 100)}%`;
  if (els.momentum) els.momentum.style.width = `${Math.round(((m.momentum + 1) / 2) * 100)}%`;
  if (els.skillState) {
    const active = m.byId(m.activeId);
    const ready = active && active.skillCd <= 0 && game.stamina >= SKILL.staminaCost;
    els.skillState.textContent = ready ? 'ready' : 'recharging';
    els.skillState.classList.toggle('cooling', !ready);
  }
}

// ---- screenshot staging --------------------------------------------------
function stageShot(name) {
  startMatch({ away: CUP_TEAMS[1], difficultyKey: 'pro', lengthSec: 150 });
  const m = game.match;
  game.shotFreeze = true;
  game.toastT = 0;
  els.toast.classList.add('hidden');
  if (name === 'cover') {
    // Title panel docked left, narrower, so a crowded penalty-box
    // attack fills the right two-thirds: striker mid skill-move,
    // two markers closing, support arriving, keeper set.
    els.title.style.left = '22px';
    els.title.style.transform = 'translateY(-50%)';
    els.title.style.width = '500px';
    m.phase = 'play';
    m.clock = 34;
    m.teams[0].score = 1; m.teams[1].score = 0;
    m.momentum = 0.45;
    const fw = m.players.find((p) => p.team === 0 && p.role === 'FW');
    const mf = m.players.find((p) => p.team === 0 && p.role === 'MF');
    const dfHome = m.players.filter((p) => p.team === 0 && p.role === 'DF');
    fw.x = WORLD.w * 0.74; fw.y = WORLD.h * 0.44; fw.face = 0.12;
    fw.skillT = 0.4; fw.skillSpin = 2.1; fw.intent.sprint = true;
    fw.vx = 190; fw.vy = 24;
    mf.x = WORLD.w * 0.63; mf.y = WORLD.h * 0.66; mf.vx = 150; mf.vy = -40;
    dfHome[0].x = WORLD.w * 0.55; dfHome[0].y = WORLD.h * 0.34;
    dfHome[1].x = WORLD.w * 0.52; dfHome[1].y = WORLD.h * 0.74;
    m.giveBall(fw);
    m.activeId = fw.id;
    m.placeDribble(fw);
    game.shotAim = { angle: 0.1, power: 0.8 };
    game.charge = 0.8;
    const df = m.players.filter((p) => p.team === 1 && p.role === 'DF');
    df[0].x = WORLD.w * 0.805; df[0].y = WORLD.h * 0.40; df[0].vx = -120; df[0].vy = 30;
    df[1].x = WORLD.w * 0.79; df[1].y = WORLD.h * 0.60; df[1].vx = -90; df[1].vy = -50;
    const mfAway = m.players.find((p) => p.team === 1 && p.role === 'MF');
    mfAway.x = WORLD.w * 0.68; mfAway.y = WORLD.h * 0.28; mfAway.vx = 80; mfAway.vy = 60;
    const fwAway = m.players.find((p) => p.team === 1 && p.role === 'FW');
    fwAway.x = WORLD.w * 0.58; fwAway.y = WORLD.h * 0.52;
    const gk = m.keeper(1);
    gk.x = WORLD.w - 44; gk.y = WORLD.h * 0.47;
    const gkHome = m.keeper(0);
    gkHome.x = 44; gkHome.y = WORLD.h * 0.5;
    els.title.classList.remove('hidden');
    els.hudTop.classList.remove('hidden');
    els.hudBottom.classList.remove('hidden');
    say('Reyes spins past his marker — the perfect zone is lit!');
    return;
  }
  if (name === 'play') {
    // The strike itself: ball arrowing toward the top corner with a
    // glowing trail, keeper at full stretch, striker in follow-through.
    m.phase = 'play';
    m.clock = 62;
    m.teams[0].score = 1; m.teams[1].score = 1;
    m.momentum = 0.55;
    const fw = m.players.find((p) => p.team === 0 && p.role === 'FW');
    const mf = m.players.find((p) => p.team === 0 && p.role === 'MF');
    const dfHome = m.players.filter((p) => p.team === 0 && p.role === 'DF');
    fw.x = WORLD.w * 0.78; fw.y = WORLD.h * 0.46; fw.face = 0.08;
    fw.vx = 60; fw.vy = 6;
    mf.x = WORLD.w * 0.66; mf.y = WORLD.h * 0.64; mf.vx = 170; mf.vy = -30; mf.intent.sprint = true;
    dfHome[0].x = WORLD.w * 0.56; dfHome[0].y = WORLD.h * 0.32;
    dfHome[1].x = WORLD.w * 0.54; dfHome[1].y = WORLD.h * 0.76;
    m.activeId = fw.id;
    game.charge = 0;
    // Ball mid-flight, trail seeded along its path.
    m.ball.owner = null;
    m.ball.x = WORLD.w * 0.905; m.ball.y = WORLD.h * 0.435;
    m.ball.vx = 560; m.ball.vy = -26; m.ball.lift = 0.5; m.ball.spin = 2.2;
    m.ball.trail = [];
    for (let i = 0; i < 16; i++) {
      const t = i / 16;
      m.ball.trail.push({
        x: WORLD.w * 0.795 + (WORLD.w * 0.905 - WORLD.w * 0.795) * t,
        y: WORLD.h * 0.46 + (WORLD.h * 0.435 - WORLD.h * 0.46) * t,
        lift: 0.5 * Math.sin(t * Math.PI * 0.7),
      });
    }
    m.ball.lastTouch = fw;
    m.shotLog.push({ team: 0, x: fw.x, y: fw.y, xg: 0.34, onTarget: true, goal: false, perfect: true });
    m.xg = [0.86, 0.41];
    const df = m.players.filter((p) => p.team === 1 && p.role === 'DF');
    df[0].x = WORLD.w * 0.845; df[0].y = WORLD.h * 0.40; df[0].stun = 0.3;
    df[1].x = WORLD.w * 0.83; df[1].y = WORLD.h * 0.60; df[1].vx = -140; df[1].vy = -60;
    const mfAway = m.players.find((p) => p.team === 1 && p.role === 'MF');
    mfAway.x = WORLD.w * 0.70; mfAway.y = WORLD.h * 0.26;
    const fwAway = m.players.find((p) => p.team === 1 && p.role === 'FW');
    fwAway.x = WORLD.w * 0.60; fwAway.y = WORLD.h * 0.50;
    const gk = m.keeper(1);
    gk.x = WORLD.w - 52; gk.y = WORLD.h * 0.415; gk.diving = 0.3;
    const gkHome = m.keeper(0);
    gkHome.x = 46; gkHome.y = WORLD.h * 0.52;
    renderer.burst(sx(fw.x), sy(fw.y), ['#2ee6c8', '#ffffff', '#ffd166'], 20, 190);
    say('Perfect strike! Reyes lets fly — the keeper is at full stretch!');
    return;
  }
  if (name === 'goal') {
    // Knee-slide celebration by the corner of the box: scorer front
    // and centre, teammates sprinting in, ball nestling in the net.
    m.phase = 'goal';
    m.phaseT = 0.6;
    m.clock = 104;
    m.teams[0].score = 2; m.teams[1].score = 1;
    m.momentum = 0.9;
    const fw = m.players.find((p) => p.team === 0 && p.role === 'FW');
    const mf = m.players.find((p) => p.team === 0 && p.role === 'MF');
    const dfHome = m.players.filter((p) => p.team === 0 && p.role === 'DF');
    fw.x = WORLD.w * 0.84; fw.y = WORLD.h * 0.55; fw.goals = 2; fw.face = 0.4;
    mf.x = WORLD.w * 0.76; mf.y = WORLD.h * 0.66; mf.vx = 190; mf.vy = -50; mf.intent.sprint = true;
    dfHome[0].x = WORLD.w * 0.66; dfHome[0].y = WORLD.h * 0.38; dfHome[0].vx = 160; dfHome[0].vy = 40;
    dfHome[1].x = WORLD.w * 0.70; dfHome[1].y = WORLD.h * 0.74; dfHome[1].vx = 150; dfHome[1].vy = -30;
    const df = m.players.filter((p) => p.team === 1 && p.role === 'DF');
    df[0].x = WORLD.w * 0.88; df[0].y = WORLD.h * 0.38;
    df[1].x = WORLD.w * 0.86; df[1].y = WORLD.h * 0.68;
    const gk = m.keeper(1);
    gk.x = WORLD.w - 38; gk.y = WORLD.h * 0.44; gk.diving = 0.2;
    const gkHome = m.keeper(0);
    gkHome.x = 48; gkHome.y = WORLD.h * 0.5;
    m.ball.x = WORLD.w + 10; m.ball.y = WORLD.h * 0.455; m.ball.owner = null;
    m.ball.trail = [];
    for (let i = 0; i < 10; i++) {
      const t = i / 10;
      m.ball.trail.push({ x: WORLD.w * 0.93 + (WORLD.w + 10 - WORLD.w * 0.93) * t, y: WORLD.h * 0.47 - t * 10, lift: 0.25 * (1 - t) });
    }
    m.ball.lastTouch = fw;
    m.lastScorerTeam = 0; m.lastScorer = fw;
    m.netBulge = { side: 1, t: 1 };
    showBanner('GOAL!', '#9 Nova Reyes scores for Starlight! Assist: Juno Park.', 99);
    say('It is in! Reyes buries it and the net bulges!');
    renderer.burst(sx(WORLD.w), sy(WORLD.h / 2), ['#2ee6c8', '#ffb340', '#ff5d7a', '#ffffff'], 150, 440);
    renderer.burst(sx(fw.x), sy(fw.y) - 30, ['#ffd166', '#2ee6c8', '#ffffff'], 80, 340);
    renderer.burst(VIEW.w / 2, 300, ['#2ee6c8', '#ffb340', '#ffffff'], 60, 300);
    return;
  }
  if (name === 'pens') {
    // Shootout close-up: ball already past the keeper's fingertips
    // in the top corner, keeper stretched below it, shooter visible
    // in follow-through at the spot. Ball and keeper never overlap.
    game.mode = 'shootout';
    game.match = null;
    game.shootout = {
      round: 3, turn: 'flight', score: [2, 2], taken: [3, 3],
      keeperX: 0.55, diving: true, ballX: 0.88, ballY: 208, ballR: 10,
      target: { x: 0.88, y: 0.1 }, dive: 0.85, t: 0.4, showShooter: true,
      message: 'Top corner — the keeper is beaten!',
      keeperKit: '#2f7fe0', history: [true, true, false, true, true, false],
    };
    game.shotFreeze = true;
    els.sbHome.textContent = 'STARLIGHT';
    els.sbAway.textContent = 'ROVERS';
    els.sbHalf.textContent = 'PENS';
    els.sbScore.textContent = '2 – 2';
    els.sbClock.textContent = 'KICK 7/10';
    say('Top corner! The keeper guessed right but cannot reach it!');
    renderer.burst(VIEW.w / 2 + 230, 240, ['#2ee6c8', '#ffb340', '#ffffff'], 60, 300);
    return;
  }
  if (name === 'end') {
    m.phase = 'fulltime';
    m.clock = 150;
    m.teams[0].score = 3; m.teams[1].score = 1;
    m.stats[0] = { shots: 9, onTarget: 6, saves: 3, tackles: 7, fouls: 1 };
    m.stats[1] = { shots: 5, onTarget: 3, saves: 3, tackles: 4, fouls: 2 };
    m.possessionT = [86, 64];
    const fw = m.players.find((p) => p.team === 0 && p.role === 'FW');
    fw.goals = 2;
    const mf = m.players.find((p) => p.team === 0 && p.role === 'MF');
    mf.goals = 1;
    // Winners celebrate where the result panel does not cover them.
    fw.x = WORLD.w * 0.86; fw.y = WORLD.h * 0.34;
    mf.x = WORLD.w * 0.82; mf.y = WORLD.h * 0.62;
    const dfHome = m.players.filter((p) => p.team === 0 && p.role === 'DF');
    dfHome[0].x = WORLD.w * 0.14; dfHome[0].y = WORLD.h * 0.30;
    dfHome[1].x = WORLD.w * 0.12; dfHome[1].y = WORLD.h * 0.68;
    m.lastScorerTeam = 0;
    m.ball.x = WORLD.w * 0.5; m.ball.y = WORLD.h * 0.5; m.ball.owner = null;
    game.cupActive = true; game.cupRound = 2;
    say('Full time! Starlight lift the Neon Night Cup!');
    endMatch();
    renderer.burst(VIEW.w / 2, 230, ['#ffd166', '#2ee6c8', '#ffffff'], 70, 360);
  }
}

// ---- main loop -----------------------------------------------------------
let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  let dt = Math.min((now - last) / 1000, 0.05);
  last = now;
  game.time += dt;
  renderer.update(dt);

  if (game.bannerT > 0) {
    game.bannerT -= dt;
    if (game.bannerT <= 0) els.banner.classList.add('hidden');
  }
  if (game.toastT > 0) {
    game.toastT -= dt;
    if (game.toastT <= 0) els.toast.classList.add('hidden');
  }

  if (input.consumePress('p') || input.consumePress('escape')) {
    if (game.mode === 'match' && game.match && game.match.phase !== 'fulltime') {
      game.paused = !game.paused;
      els.pauseScore.textContent = `Starlight ${game.match.teams[0].score} – ${game.match.teams[1].score} ${game.match.teams[1].name}`;
      els.pause.classList.toggle('hidden', !game.paused);
    }
  }
  if (input.consumePress('m')) toggleSound();
  if (input.consumePress('h')) els.help.classList.toggle('hidden');
  if (game.mode === 'title' && input.consumePress('enter')) { audio.ensure(); startQuick(); }

  if (game.mode === 'match' && game.match && !game.paused && !game.shotFreeze) {
    controlActive(dt);
    game.brain.update(dt);
    game.match.update(dt);
    autoSwitch();
    handleEvents();
  } else if (game.mode === 'match' && game.match && game.shotFreeze) {
    // Keep players breathing in staged scenes without simulating,
    // and keep a carried ball glued to its owner's boots.
    for (const p of game.match.players) p.runPhase += dt * 2;
    if (game.match.ball.owner) game.match.placeDribble(game.match.ball.owner);
  }

  if (game.mode === 'shootout') {
    if (input.shotReleased) shootoutClick();
    if (!game.shotFreeze) updateShootout(dt);
  }

  // Draw
  if (game.mode === 'shootout' && game.shootout) {
    const s = game.shootout;
    const aim = game.shotFreeze
      ? { x: SHOOTOUT.goalX + SHOOTOUT.goalW * 0.9, y: SHOOTOUT.goalY + 34 }
      : s.turn === 'shoot' ? { x: input.mouse.x, y: input.mouse.y } : null;
    renderer.drawShootout({ ...s, aim }, game.time);
  } else if (game.match) {
    const aim = game.shotAim || (game.match.ball.owner && game.match.ball.owner.id === game.match.activeId
      ? { angle: Math.atan2(wy(input.mouse.y) - game.match.byId(game.match.activeId).y, wx(input.mouse.x) - game.match.byId(game.match.activeId).x), power: game.charge }
      : null);
    renderer.draw(game.match, { aim });
  } else {
    // Idle title backdrop: an empty floodlit pitch.
    renderer.drawStadium(null);
    renderer.drawPitch(null);
    renderer.drawGoals(null);
  }
  updateHud();
  input.endFrame();
}

function toggleSound() {
  audio.ensure();
  const on = audio.toggle();
  $('btn-sound').textContent = on ? 'Sound: On' : 'Sound: Off';
}

// ---- wiring --------------------------------------------------------------
$('btn-quick').addEventListener('click', () => { audio.ensure(); audio.click(); startQuick(); });
$('btn-cup').addEventListener('click', () => { audio.ensure(); audio.click(); startCup(); });
$('btn-pens').addEventListener('click', () => { audio.ensure(); audio.click(); startShootout(); });
$('btn-help').addEventListener('click', () => els.help.classList.toggle('hidden'));
$('btn-help-close').addEventListener('click', () => els.help.classList.add('hidden'));
$('btn-pause').addEventListener('click', () => {
  if (game.mode !== 'match') return;
  game.paused = !game.paused;
  els.pause.classList.toggle('hidden', !game.paused);
});
$('btn-sound').addEventListener('click', toggleSound);
$('btn-resume').addEventListener('click', () => { game.paused = false; els.pause.classList.add('hidden'); });
$('btn-restart').addEventListener('click', () => {
  game.paused = false;
  if (game.cupActive) startMatch({ away: CUP_TEAMS[game.cupRound], difficultyKey: CUP_TEAMS[game.cupRound].level, lengthSec: Number(els.length.value), cup: true });
  else startQuick();
});
$('btn-quit').addEventListener('click', () => {
  game.paused = false;
  game.mode = 'title';
  hidePanels();
  els.title.classList.remove('hidden');
  els.hudTop.classList.add('hidden');
  els.hudBottom.classList.add('hidden');
});
$('btn-again').addEventListener('click', () => {
  if (game.shootout && game.mode === 'title' && els.sbHalf.textContent === 'PENS') startShootout();
  else if (game.cupActive) startMatch({ away: CUP_TEAMS[game.cupRound], difficultyKey: CUP_TEAMS[game.cupRound].level, lengthSec: Number(els.length.value), cup: true });
  else startQuick();
});
$('btn-next').addEventListener('click', nextCupRound);
$('btn-title').addEventListener('click', () => {
  game.mode = 'title';
  hidePanels();
  els.title.classList.remove('hidden');
  els.hudTop.classList.add('hidden');
  els.hudBottom.classList.add('hidden');
});
canvas.addEventListener('mousedown', () => audio.ensure());

// State hook for automated play-tests.
window.starlightStriker = () => ({
  mode: game.mode,
  match: game.match ? {
    phase: game.match.phase,
    score: [game.match.teams[0].score, game.match.teams[1].score],
    clock: game.match.clock,
    ball: { x: game.match.ball.x, y: game.match.ball.y, ownerTeam: game.match.ball.owner ? game.match.ball.owner.team : null },
    stats: game.match.stats,
    activeId: game.match.activeId,
    players: game.match.players.map((p) => ({ id: p.id, team: p.team, role: p.role, x: p.x, y: p.y })),
  } : null,
  shootout: game.shootout ? { score: game.shootout.score, turn: game.shootout.turn } : null,
  game, // full access for test setup only
});

if (game.shotMode) stageShot(game.shotMode);
requestAnimationFrame(frame);
