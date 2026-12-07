// Match simulation: players, ball physics, rules and restarts.
// The world knows nothing about pixels — it works in pitch units and
// hands plain state to the renderer. AI lives in ai.js and only writes
// intentions (target points, actions) that this file executes.

import { WORLD, GOAL, PLAYER_R, BALL_R, FORMATION, ROSTER_HOME, KITS, SKIN, HAIR, SKILL, MOMENTUM } from './config.js';

let nextId = 1;

export function makePlayer(team, spec, dir, rng) {
  return {
    id: nextId++,
    team, // 0 = home (player), 1 = away (CPU)
    name: spec.name,
    num: spec.num,
    role: spec.role,
    dir, // attacking direction: +1 toward x=WORLD.w, -1 toward 0
    x: 0, y: 0, vx: 0, vy: 0,
    face: dir > 0 ? 0 : Math.PI,
    speed: spec.role === 'GK' ? 240 : 212 + rng() * 18,
    skin: SKIN[Math.floor(rng() * SKIN.length)],
    hair: HAIR[Math.floor(rng() * HAIR.length)],
    runPhase: rng() * Math.PI * 2,
    kickCd: 0, tackleCd: 0, stun: 0,
    skillCd: 0, skillT: 0, skillSpin: 0,
    intent: { x: 0, y: 0, sprint: false },
    goals: 0, assists: 0,
  };
}

export class Match {
  constructor({ away, difficulty, lengthSec, homeKit, rng }) {
    this.rng = rng;
    this.awaySpec = away;
    this.difficulty = difficulty;
    this.lengthSec = lengthSec;
    this.homeKit = homeKit;
    this.teams = [
      { name: 'Starlight', short: 'STARLIGHT', kit: KITS[homeKit] || KITS.teal, score: 0 },
      { name: away.name, short: away.short, kit: KITS[away.kit], score: 0 },
    ];
    this.players = [];
    ROSTER_HOME.forEach((s) => this.players.push(makePlayer(0, s, 1, rng)));
    away.roster.forEach((s) => this.players.push(makePlayer(1, s, -1, rng)));
    this.ball = { x: WORLD.w / 2, y: WORLD.h / 2, vx: 0, vy: 0, owner: null, lastTouch: null, spin: 0, lift: 0, trail: [] };
    this.clock = 0;
    this.phase = 'kickoff'; // kickoff | play | goal | restart | fulltime
    this.phaseT = 0;
    this.kickoffTeam = 0;
    this.activeId = null;
    this.stats = [freshStats(), freshStats()];
    this.shotLog = []; // every shot: { team, x, y, xg, onTarget, goal }
    this.xg = [0, 0];
    this.momentum = 0; // -1 (away on top) .. +1 (home on top)
    this.possessionT = [0, 0];
    this.events = [];
    this.charge = 0;
    this.goldenGoal = false;
    this.netBulge = { side: 0, t: 0 };
    this.resetKickoff(0);
  }

  homePlayers() { return this.players.filter((p) => p.team === 0); }
  awayPlayers() { return this.players.filter((p) => p.team === 1); }
  byId(id) { return this.players.find((p) => p.id === id); }
  keeper(team) { return this.players.find((p) => p.team === team && p.role === 'GK'); }

  anchor(p) {
    const f = FORMATION[this.players.filter((q) => q.team === p.team).indexOf(p)];
    const shift = (this.ball.x / WORLD.w - 0.5) * 0.16 * p.dir;
    const fx = clamp(f.x + shift, 0.03, 0.97);
    const x = p.dir > 0 ? fx * WORLD.w : (1 - fx) * WORLD.w;
    return { x, y: f.y * WORLD.h };
  }

  resetKickoff(team) {
    this.phase = 'kickoff';
    this.phaseT = 0;
    this.kickoffTeam = team;
    for (const p of this.players) {
      const a = this.anchor(p);
      p.x = a.x; p.y = a.y; p.vx = 0; p.vy = 0; p.stun = 0;
      p.face = p.dir > 0 ? 0 : Math.PI;
    }
    const fw = this.players.find((p) => p.team === team && p.role === 'FW');
    fw.x = WORLD.w / 2 - fw.dir * 18;
    fw.y = WORLD.h / 2;
    // Opponents must wait in their own half, and the kick-off team gets
    // a short grace window so the first pass is not mobbed instantly.
    for (const p of this.players) {
      if (p.team === team) continue;
      p.x = p.dir < 0 ? Math.max(p.x, WORLD.w / 2 + 34) : Math.min(p.x, WORLD.w / 2 - 34);
    }
    this.grace = { team, t: 1.8 };
    this.ball.x = WORLD.w / 2; this.ball.y = WORLD.h / 2;
    this.ball.vx = 0; this.ball.vy = 0; this.ball.lift = 0; this.ball.trail = [];
    this.ball.owner = fw;
    this.ball.lastTouch = fw;
    this.activeId = team === 0 ? fw.id : this.nearestHomeToBall().id;
    this.emit('kickoff', { team });
  }

  nearestHomeToBall(excludeGk = true) {
    let best = null, bd = 1e9;
    for (const p of this.homePlayers()) {
      if (excludeGk && p.role === 'GK') continue;
      const d = dist(p, this.ball);
      if (d < bd) { bd = d; best = p; }
    }
    return best;
  }

  emit(type, data = {}) { this.events.push({ type, ...data }); }

  // ---- actions -----------------------------------------------------------
  giveBall(p) {
    // An opponent's touch wipes the assist chain; a teammate's keeps it.
    if (this.ball.lastPasser && this.ball.lastPasser.team !== p.team) this.ball.lastPasser = null;
    if (this.ball.lastPasser === p) this.ball.lastPasser = null;
    this.ball.shotDist = 0;
    this.ball.owner = p;
    this.ball.lastTouch = p;
    this.ball.vx = 0; this.ball.vy = 0; this.ball.lift = 0;
    p.kickCd = Math.max(p.kickCd, 0.12);
  }

  kick(p, angle, power, lift = 0) {
    const speed = 170 + power * 470;
    this.ball.x = p.x + Math.cos(angle) * (PLAYER_R + BALL_R + 2);
    this.ball.y = p.y + Math.sin(angle) * (PLAYER_R + BALL_R + 2);
    this.ball.vx = Math.cos(angle) * speed;
    this.ball.vy = Math.sin(angle) * speed;
    this.ball.lift = lift;
    this.ball.owner = null;
    this.ball.lastTouch = p;
    p.kickCd = 0.35;
    p.face = angle;
    this.emit('kick', { power, player: p });
  }

  // Expected-goals estimate from range and angle to the goal mouth:
  // a tap-in in front of goal is near 0.8, a hopeful effort from
  // halfway with a tight angle is near 0.02. Pure geometry, no magic.
  shotXg(p) {
    const gx = p.team === 0 ? WORLD.w : 0;
    const d = Math.hypot(gx - p.x, WORLD.h / 2 - p.y);
    const a1 = Math.atan2(WORLD.h / 2 - GOAL.half - p.y, gx - p.x);
    const a2 = Math.atan2(WORLD.h / 2 + GOAL.half - p.y, gx - p.x);
    const angle = Math.abs(angleDiff(a1, a2));
    const byRange = clamp(1.15 - d / 520, 0.02, 0.9);
    const byAngle = clamp(angle / 0.9, 0.15, 1);
    return clamp(byRange * byAngle, 0.01, 0.92);
  }

  shoot(p, angle, power, perfect = false) {
    this.stats[p.team].shots += 1;
    const xg = this.shotXg(p);
    this.xg[p.team] += xg;
    const entry = { team: p.team, x: p.x, y: p.y, xg, onTarget: false, goal: false, perfect };
    this.shotLog.push(entry);
    this.ball.shotEntry = entry;
    this.swingMomentum(p.team, MOMENTUM.shot);
    this.kick(p, angle, power, power > 0.55 ? (power - 0.55) * 1.6 : 0);
    // Remember the range: keepers get more reaction time on long shots.
    this.ball.shotDist = Math.hypot((p.team === 0 ? WORLD.w : 0) - p.x, WORLD.h / 2 - p.y);
    this.emit('shot', { player: p, power, perfect, xg });
  }

  swingMomentum(team, amount) {
    this.momentum = clamp(this.momentum + (team === 0 ? amount : -amount), -1, 1);
  }

  // Skill move: a spin-dash past the nearest marker. For a short
  // window tackles slide off; the dash itself carries the carrier
  // a body-length forward so the move beats a man, not just decorates.
  skillMove(p, angle) {
    if (p.skillCd > 0 || this.ball.owner !== p || this.phase !== 'play') return false;
    p.skillCd = SKILL.cooldown;
    p.skillT = SKILL.window;
    p.skillSpin = 0;
    p.x = clamp(p.x + Math.cos(angle) * SKILL.dash * 0.55, PLAYER_R, WORLD.w - PLAYER_R);
    p.y = clamp(p.y + Math.sin(angle) * SKILL.dash * 0.55, PLAYER_R, WORLD.h - PLAYER_R);
    p.face = angle;
    p.vx = Math.cos(angle) * 320;
    p.vy = Math.sin(angle) * 320;
    this.placeDribble(p);
    this.emit('skill', { player: p });
    return true;
  }

  pass(p, target, through = false) {
    // A through pass is weighted into the space ahead of the runner.
    const lead = through ? 0.6 : 0.32;
    const tx = target.x + target.vx * lead + (through ? target.dir * 46 : 0);
    const ty = target.y + target.vy * lead;
    const angle = Math.atan2(ty - p.y, tx - p.x);
    const d = Math.hypot(tx - p.x, ty - p.y);
    this.kick(p, angle, clamp(d / 620, 0.18, 0.78));
    this.ball.intended = target;
    this.ball.lastPasser = p;
    this.emit('pass', { player: p, target, through });
  }

  tackle(p) {
    if (p.tackleCd > 0 || p.stun > 0) return;
    if (this.grace && this.grace.t > 0 && p.team !== this.grace.team) {
      p.tackleCd = 0.3;
      return;
    }
    p.tackleCd = 0.85;
    const owner = this.ball.owner;
    this.emit('tackleTry', { player: p });
    if (!owner || owner.team === p.team) return;
    // A carrier mid skill-move shrugs the tackle off: the lunging
    // defender stumbles past and needs a beat to recover.
    if (owner.skillT > 0) {
      p.stun = 0.42;
      this.emit('skillBeat', { player: owner, defender: p });
      return;
    }
    const d = dist(p, owner);
    if (d > PLAYER_R * 2.6) { p.stun = 0.28; return; } // lunged at air
    const facing = Math.abs(angleDiff(p.face, Math.atan2(owner.y - p.y, owner.x - p.x)));
    const clean = d < PLAYER_R * 1.9 && facing < 1.15;
    if (clean && this.rng() < 0.76) {
      this.stats[p.team].tackles += 1;
      owner.stun = 0.3;
      this.giveBall(p);
      this.emit('tackle', { player: p });
    } else if (this.rng() < 0.55) {
      this.foul(p, owner);
    } else {
      p.stun = 0.35;
      this.ball.vx += (this.rng() - 0.5) * 120;
      this.ball.owner = null;
      this.emit('tackleMiss', { player: p });
    }
  }

  foul(offender, victim) {
    this.stats[offender.team].fouls += 1;
    offender.stun = 0.6;
    this.emit('foul', { player: offender, victim });
    this.setupRestart('freekick', victim.team, victim.x, victim.y);
  }

  setupRestart(kind, team, x, y) {
    this.phase = 'restart';
    this.phaseT = 0;
    this.restart = { kind, team, x: clamp(x, 24, WORLD.w - 24), y: clamp(y, 24, WORLD.h - 24) };
    // Goal kicks belong to the keeper; everything else goes to the
    // nearest outfield player, who jogs to the spot during the pause.
    const taker = kind === 'goalkick'
      ? this.keeper(team)
      : this.players
        .filter((p) => p.team === team && p.role !== 'GK')
        .sort((a, b) => dist(a, this.restart) - dist(b, this.restart))[0]
        || this.keeper(team);
    this.restart.taker = taker;
    taker.x = this.restart.x; taker.y = this.restart.y;
    this.ball.x = this.restart.x; this.ball.y = this.restart.y;
    this.ball.vx = 0; this.ball.vy = 0;
    this.ball.owner = taker;
    this.ball.lastTouch = taker;
    if (team === 0) this.activeId = taker.id;
    this.grace = { team, t: 0.9 };
    this.emit(kind, { team, x: this.restart.x, y: this.restart.y });
  }

  // ---- simulation --------------------------------------------------------
  update(dt) {
    this.phaseT += dt;
    if (this.phase === 'play') {
      this.clock += dt;
      if (this.grace) this.grace.t = Math.max(0, this.grace.t - dt);
      if (this.ball.owner) this.possessionT[this.ball.owner.team] += dt;
      if (this.clock >= this.lengthSec) {
        if (this.teams[0].score === this.teams[1].score && !this.goldenGoal) {
          this.goldenGoal = true;
          this.emit('goldenGoal');
        } else if (!this.goldenGoal) {
          this.phase = 'fulltime';
          this.emit('fulltime');
          return;
        }
      }
    }
    if (this.phase === 'kickoff' && this.phaseT > 0.9) { this.phase = 'play'; this.phaseT = 0; }
    if (this.phase === 'restart' && this.phaseT > 1.0) { this.phase = 'play'; this.phaseT = 0; this.emit('restartGo', this.restart); }
    if (this.phase === 'goal' && this.phaseT > 2.6) {
      if (this.goldenGoal || this.clock >= this.lengthSec) {
        this.phase = 'fulltime'; this.emit('fulltime');
      } else {
        this.resetKickoff(1 - this.lastScorerTeam);
      }
    }
    if (this.phase === 'fulltime') return;

    // Momentum always drifts back toward even.
    this.momentum -= this.momentum * MOMENTUM.decay * dt * 4;
    const frozen = this.phase !== 'play';
    for (const p of this.players) {
      p.kickCd = Math.max(0, p.kickCd - dt);
      p.tackleCd = Math.max(0, p.tackleCd - dt);
      p.stun = Math.max(0, p.stun - dt);
      p.skillCd = Math.max(0, (p.skillCd || 0) - dt);
      if (p.skillT > 0) { p.skillT = Math.max(0, p.skillT - dt); p.skillSpin += dt * 14; }
      if (frozen || p.stun > 0) { p.vx *= 0.8; p.vy *= 0.8; continue; }
      const dx = p.intent.x - p.x;
      const dy = p.intent.y - p.y;
      const d = Math.hypot(dx, dy);
      const carrying = this.ball.owner === p;
      let speed = p.speed * (p.team === 1 ? this.difficulty.speed : 1);
      if (p.intent.sprint) speed *= 1.42;
      // Sprinting with the ball means knocking it ahead: a touch slower.
      if (carrying) speed *= p.intent.sprint ? 0.86 : 0.93;
      if (d > 4) {
        const step = Math.min(d, speed * dt);
        p.vx = (dx / d) * speed; p.vy = (dy / d) * speed;
        p.x += (dx / d) * step; p.y += (dy / d) * step;
        if (!carrying || p.id === this.activeId) p.face = Math.atan2(dy, dx);
        p.runPhase += dt * (p.intent.sprint ? 15 : 10.5);
      } else { p.vx = 0; p.vy = 0; }
      p.x = clamp(p.x, PLAYER_R, WORLD.w - PLAYER_R);
      p.y = clamp(p.y, PLAYER_R, WORLD.h - PLAYER_R);
    }
    this.separatePlayers();
    this.updateBall(dt, frozen);
  }

  separatePlayers() {
    for (let i = 0; i < this.players.length; i++) {
      for (let j = i + 1; j < this.players.length; j++) {
        const a = this.players[i], b = this.players[j];
        const dx = b.x - a.x, dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        const min = PLAYER_R * 1.7;
        if (d > 0.01 && d < min) {
          const push = ((min - d) / 2) * 0.7;
          a.x -= (dx / d) * push; a.y -= (dy / d) * push;
          b.x += (dx / d) * push; b.y += (dy / d) * push;
        }
      }
    }
  }

  updateBall(dt, frozen) {
    const b = this.ball;
    b.trail.push({ x: b.x, y: b.y, lift: b.lift });
    if (b.trail.length > 22) b.trail.shift();
    if (frozen) {
      if (b.owner) this.placeDribble(b.owner);
      return;
    }
    if (b.owner) { this.placeDribble(b.owner); return; }

    b.x += b.vx * dt; b.y += b.vy * dt;
    const fr = Math.pow(0.32, dt); // rolling friction
    b.vx *= fr; b.vy *= fr;
    b.spin += Math.hypot(b.vx, b.vy) * dt * 0.05;
    b.lift = Math.max(0, b.lift - dt * 0.9);
    if (Math.hypot(b.vx, b.vy) < 9) { b.vx = 0; b.vy = 0; }

    // Posts bounce.
    for (const gx of [0, WORLD.w]) {
      for (const gy of [WORLD.h / 2 - GOAL.half, WORLD.h / 2 + GOAL.half]) {
        const d = Math.hypot(b.x - gx, b.y - gy);
        if (d < GOAL.postR + BALL_R && d > 0.01) {
          const nx = (b.x - gx) / d, ny = (b.y - gy) / d;
          const dot = b.vx * nx + b.vy * ny;
          b.vx = (b.vx - 2 * dot * nx) * 0.72;
          b.vy = (b.vy - 2 * dot * ny) * 0.72;
          b.x = gx + nx * (GOAL.postR + BALL_R + 1);
          b.y = gy + ny * (GOAL.postR + BALL_R + 1);
          this.emit('post', { x: gx, y: gy });
        }
      }
    }

    // Goal?
    const inMouth = Math.abs(b.y - WORLD.h / 2) < GOAL.half;
    if (inMouth && b.x < -BALL_R * 0.4) return this.goal(1);
    if (inMouth && b.x > WORLD.w + BALL_R * 0.4) return this.goal(0);

    // Out of bounds.
    if (b.y < -BALL_R || b.y > WORLD.h + BALL_R) {
      const team = b.lastTouch ? 1 - b.lastTouch.team : 0;
      return this.setupRestart('throwin', team, b.x, b.y < 0 ? 14 : WORLD.h - 14);
    }
    if (b.x < -BALL_R || b.x > WORLD.w + BALL_R) {
      const left = b.x < 0;
      const defending = left ? 0 : 1; // team defending that goal
      const attacking = 1 - defending;
      if (b.shotDist > 0 && b.lastTouch && b.lastTouch.team === attacking) {
        this.emit('wide', { player: b.lastTouch });
        b.shotDist = 0;
      }
      if (b.lastTouch && b.lastTouch.team === attacking) {
        const gk = this.keeper(defending);
        return this.setupRestart('goalkick', defending, gk.x + gk.dir * 40, WORLD.h / 2);
      }
      return this.setupRestart('corner', attacking, left ? 16 : WORLD.w - 16, b.y < WORLD.h / 2 ? 16 : WORLD.h - 16);
    }

    // Pickups and interceptions.
    const speed = Math.hypot(b.vx, b.vy);
    for (const p of this.players) {
      if (p.kickCd > 0.18 || p.stun > 0) continue;
      const d = dist(p, b);
      // The intended receiver of a pass stretches a little further;
      // a diving keeper covers far more of the goal.
      const reach = PLAYER_R + BALL_R + (p.role === 'GK' ? (p.diving > 0 ? 20 : 9) : 2) + (b.intended === p ? 9 : 0);
      if (d < reach) {
        if (p.role === 'GK' && speed > 260) {
          if (this.rng() < this.gkSaveChance(p, speed)) {
            this.stats[1 - p.team].onTarget += 1;
            this.stats[p.team].saves += 1;
            if (this.ball.shotEntry) this.ball.shotEntry.onTarget = true;
            this.swingMomentum(p.team, MOMENTUM.save);
            this.swingMomentum(1 - p.team, MOMENTUM.onTarget * 0.5);
            if (speed > 520 && this.rng() < 0.6) {
              // Punch it away.
              const away = Math.atan2(b.y - p.y, b.x - p.x) + (this.rng() - 0.5) * 1.2;
              b.vx = Math.cos(away) * 300; b.vy = Math.sin(away) * 300;
              b.lastTouch = p;
              this.emit('save', { player: p, punch: true });
            } else {
              this.giveBall(p);
              this.emit('save', { player: p, punch: false });
            }
          } else {
            // Beaten: ball squeezes past, may still miss the goal.
            p.stun = 0.4;
            b.vx *= 0.82; b.vy *= 0.82;
            b.x += b.vx * dt * 2;
            this.emit('gkBeaten', { player: p });
          }
          return;
        }
        if (speed < 330 || this.rng() < 0.55) {
          this.giveBall(p);
          if (p.team === 0 && p.role !== 'GK') this.activeId = p.id;
          this.emit('control', { player: p });
          return;
        }
        // Heavy touch: deflect.
        const a = Math.atan2(b.y - p.y, b.x - p.x);
        b.vx = Math.cos(a) * speed * 0.45; b.vy = Math.sin(a) * speed * 0.45;
        b.lastTouch = p;
        return;
      }
    }
  }

  gkSaveChance(gk, speed) {
    // Reaction time is everything: long shots are read and saved,
    // point-blank efforts beat even a set keeper. Raw pace shaves
    // a little off, and a keeper caught far from the ball's line
    // (distFactor) cannot reach it at all.
    const skill = gk.team === 1 ? this.difficulty.gk : 0.72;
    const base = 0.35 + skill * 0.66;
    const range = this.ball.shotDist || dist(gk, this.ball);
    const rangeFactor = clamp(range / 300, 0.42, 1);
    const paceFactor = speed > 580 ? 0.85 : 1;
    const distFactor = clamp(dist(gk, this.ball) / 55, 0.85, 1);
    return clamp(base * rangeFactor * paceFactor * distFactor + 0.08, 0.1, 0.95);
  }

  placeDribble(p) {
    const b = this.ball;
    const bob = Math.sin(p.runPhase * 0.9) * 2.2;
    b.x = p.x + Math.cos(p.face) * (PLAYER_R + BALL_R + 3 + bob);
    b.y = p.y + Math.sin(p.face) * (PLAYER_R + BALL_R + 3 + bob);
    b.spin += Math.hypot(p.vx, p.vy) * 0.004;
  }

  goal(team) {
    this.teams[team].score += 1;
    this.stats[team].onTarget += 1;
    if (this.ball.shotEntry && this.ball.shotEntry.team === team) {
      this.ball.shotEntry.onTarget = true;
      this.ball.shotEntry.goal = true;
    }
    this.swingMomentum(team, MOMENTUM.goal);
    const scorer = this.ball.lastTouch;
    if (scorer && scorer.team === team) scorer.goals += 1;
    const assist = this.ball.lastPasser && this.ball.lastPasser.team === team && this.ball.lastPasser !== scorer
      ? this.ball.lastPasser : null;
    if (assist) assist.assists = (assist.assists || 0) + 1;
    this.lastScorerTeam = team;
    this.lastScorer = scorer;
    this.lastAssist = assist;
    this.phase = 'goal';
    this.phaseT = 0;
    this.netBulge = { side: team === 0 ? 1 : -1, t: 1 };
    this.ball.owner = null;
    this.ball.shotDist = 0;
    this.ball.vx *= 0.2; this.ball.vy *= 0.2;
    this.emit('goal', { team, scorer, assist });
  }

  playerOfMatch() {
    // Goals weigh most, then assists, then defensive work.
    let best = null, bestScore = -1;
    for (const p of this.players) {
      const s = p.goals * 3 + (p.assists || 0) * 2 + (p.role === 'GK' ? this.stats[p.team].saves * 0.4 : 0);
      if (s > bestScore) { bestScore = s; best = p; }
    }
    return best;
  }

  clockText() {
    const total = Math.min(this.clock / this.lengthSec, 1) * 90;
    const m = Math.floor(total);
    const s = Math.floor((total - m) * 60);
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  possessionPct() {
    const t = this.possessionT[0] + this.possessionT[1] || 1;
    return Math.round((this.possessionT[0] / t) * 100);
  }
}

function freshStats() {
  return { shots: 0, onTarget: 0, saves: 0, tackles: 0, fouls: 0 };
}
export function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
export function dist(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }
export function angleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}
