// Team AI: formation shape, pressing, dribbling, passing and shooting.
// The AI only sets player.intent targets and calls world actions; all
// physics and rules stay in world.js. The player's own teammates use
// the same brain with gentler pressing so runs feel alive.

import { WORLD, GOAL } from './config.js';
import { clamp, dist } from './world.js';

export class Brain {
  constructor(match) {
    this.m = match;
    this.thinkT = 0;
    this.decisions = new Map();
  }

  goalX(team) { return team === 0 ? WORLD.w : 0; }
  ownGoalX(team) { return team === 0 ? 0 : WORLD.w; }

  update(dt) {
    const m = this.m;
    if (m.phase === 'fulltime') return;
    this.thinkT -= dt;
    const think = this.thinkT <= 0;
    if (think) this.thinkT = m.difficulty.react;

    for (const p of m.players) {
      if (p.role === 'GK') { this.keeper(p, dt); continue; }
      if (p.team === 0 && p.id === m.activeId) continue; // human drives this one
      this.outfield(p, dt, think);
    }
  }

  keeper(p, dt) {
    const m = this.m;
    const gx = this.ownGoalX(p.team);
    const lineX = gx + p.dir * 34;
    const ball = m.ball;
    // Track the ball's height, step out when it comes close.
    const closeness = clamp(1 - Math.abs(ball.x - gx) / 380, 0, 1);
    const ty = WORLD.h / 2 + (ball.y - WORLD.h / 2) * (0.35 + closeness * 0.5);
    const tx = lineX + p.dir * closeness * 46;
    p.intent.x = tx; p.intent.y = clamp(ty, WORLD.h / 2 - GOAL.half - 30, WORLD.h / 2 + GOAL.half + 30);
    p.intent.sprint = closeness > 0.55;
    p.face = Math.atan2(ball.y - p.y, ball.x - p.x);

    if (ball.owner === p && m.phase === 'play') {
      // Distribute after a beat: play out to a defender or the
      // midfielder so the attack builds instead of ping-ponging.
      p.holdT = (p.holdT || 0) + dt;
      if (p.holdT > 1.4) {
        p.holdT = 0;
        const mates = m.players.filter((q) => q.team === p.team && (q.role === 'DF' || q.role === 'MF'));
        const target = mates.sort((a, b) => Math.abs(b.y - WORLD.h / 2) - Math.abs(a.y - WORLD.h / 2))[0];
        m.pass(p, target);
      }
    } else p.holdT = 0;

    // Dive: lunge sideways at a fast ball heading for the mouth.
    if (!ball.owner && Math.hypot(ball.vx, ball.vy) > 300) {
      const headingHere = (p.team === 0 && ball.vx < -80) || (p.team === 1 && ball.vx > 80);
      const tHit = headingHere ? Math.abs((p.x - ball.x) / (ball.vx || 1)) : 9;
      if (headingHere && tHit < 0.62) {
        const yAt = ball.y + ball.vy * tHit;
        if (Math.abs(yAt - WORLD.h / 2) < GOAL.half + 26) {
          p.intent.y = clamp(yAt, WORLD.h / 2 - GOAL.half - 20, WORLD.h / 2 + GOAL.half + 20);
          p.intent.sprint = true;
          p.diving = 0.35;
        }
      }
    }
    p.diving = Math.max(0, (p.diving || 0) - dt);
  }

  outfield(p, dt, think) {
    const m = this.m;
    const ball = m.ball;
    const owner = ball.owner;
    const myBall = owner && owner.team === p.team;
    const theirBall = owner && owner.team !== p.team;
    const anchor = m.anchor(p);
    p.intent.sprint = false;

    if (owner === p) return this.carrier(p, dt, think);

    if (myBall) {
      // Support: spread into lanes ahead of the carrier. The forward
      // makes a curved run in behind when the midfielder has it.
      const lane = p.role === 'FW' ? 0.30 : p.role === 'MF' ? 0.16 : 0.05;
      let tx = anchor.x + p.dir * lane * WORLD.w * 0.4;
      let ty = anchor.y + (p.id % 2 === 0 ? -46 : 46);
      if (p.role === 'FW' && owner.role === 'MF') {
        tx = owner.x + p.dir * 190;
        ty = WORLD.h / 2 + (owner.y < WORLD.h / 2 ? 95 : -95);
      }
      p.intent.x = clamp(tx, 30, WORLD.w - 30);
      p.intent.y = clamp(ty, 30, WORLD.h - 30);
      p.intent.sprint = dist(p, p.intent) > 130;
      return;
    }

    if (theirBall) {
      // Pressing: the closest press-count players hunt the carrier,
      // the rest drop goal-side of their anchor.
      const pressers = m.players
        .filter((q) => q.team === p.team && q.role !== 'GK')
        .sort((a, b) => dist(a, owner) - dist(b, owner));
      // Deep in the defensive third, an extra defender steps up.
      const deep = Math.abs(owner.x - this.ownGoalX(p.team)) < WORLD.w * 0.38;
      const pressCount = (p.team === 1 ? m.difficulty.press : 2) + (deep ? 1 : 0);
      const rank = pressers.indexOf(p);
      if (rank < pressCount) {
        // First presser intercepts the carrier's path; the second
        // cuts the lane to goal instead of chasing from behind.
        if (rank === 1) {
          const gx = this.ownGoalX(p.team);
          p.intent.x = owner.x + (gx - owner.x) * 0.22;
          p.intent.y = owner.y + (WORLD.h / 2 - owner.y) * 0.22;
        } else {
          const lead = 0.3;
          p.intent.x = owner.x + owner.vx * lead;
          p.intent.y = owner.y + owner.vy * lead;
        }
        p.intent.sprint = dist(p, owner) > 70;
        // Tackle on entering range, not on the think tick: a carrier
        // sprinting head-on crosses the tackle window in ~0.15 s.
        // Jockey instead of lunging while the carrier is mid
        // skill-move — the lunge only leaves the defender on the turf.
        const dOwner = dist(p, owner);
        if (owner.skillT > 0) {
          p.intent.x = owner.x + (this.ownGoalX(p.team) - owner.x) * 0.16;
          p.intent.y = owner.y + (WORLD.h / 2 - owner.y) * 0.16;
          p.intent.sprint = true;
          return;
        }
        if (dOwner > 62) p.contact = false;
        if (dOwner < 38 && !p.contact && p.tackleCd <= 0) {
          p.contact = true;
          const aggression = p.team === 1 ? m.difficulty.tackle : 0.35;
          if (m.rng() < Math.min(0.88, aggression * 1.5)) m.tackle(p);
        } else if (dOwner < 30 && p.tackleCd <= 0 && think) {
          const aggression = p.team === 1 ? m.difficulty.tackle : 0.35;
          if (m.rng() < aggression) m.tackle(p);
        }
      } else if (deep) {
        // Hold the line and shuffle toward the ball's side.
        p.intent.x = anchor.x;
        p.intent.y = anchor.y + (ball.y - anchor.y) * 0.35;
        p.intent.sprint = dist(p, p.intent) > 120;
      } else {
        p.intent.x = (anchor.x + this.ownGoalX(p.team)) / 2 + anchor.x * 0.35;
        p.intent.y = anchor.y + (ball.y - anchor.y) * 0.25;
        p.intent.sprint = dist(p, p.intent) > 150;
      }
      return;
    }

    // Loose ball: nearest chases, everyone else reshapes.
    const chasers = m.players
      .filter((q) => q.team === p.team && q.role !== 'GK')
      .sort((a, b) => dist(a, ball) - dist(b, ball));
    if (chasers[0] === p || (chasers[1] === p && dist(p, ball) < 190)) {
      const lead = clamp(Math.hypot(ball.vx, ball.vy) / 700, 0, 0.35);
      p.intent.x = ball.x + ball.vx * lead;
      p.intent.y = ball.y + ball.vy * lead;
      p.intent.sprint = true;
    } else {
      p.intent.x = anchor.x; p.intent.y = anchor.y;
    }
  }

  carrier(p, dt, think) {
    const m = this.m;
    const gx = this.goalX(p.team);
    const gy = WORLD.h / 2;
    const distGoal = Math.hypot(gx - p.x, gy - p.y);
    const pressure = this.nearestOpponent(p);
    const pressD = pressure ? dist(p, pressure) : 999;

    // Dribble toward goal, veering away from the nearest defender.
    let tx = gx - p.dir * 40;
    let ty = gy + Math.sin(p.runPhase * 0.35) * 60;
    if (pressure && pressD < 120) {
      ty += (p.y < pressure.y ? -1 : 1) * 90;
      tx = p.x + p.dir * 130;
    }
    p.intent.x = clamp(tx, 20, WORLD.w - 20);
    p.intent.y = clamp(ty, 24, WORLD.h - 24);
    p.intent.sprint = pressD > 90 && distGoal > 220;

    if (!think || m.phase !== 'play' || p.kickCd > 0) return;

    const skill = p.team === 1 ? m.difficulty : { shotErr: 0.10, pass: 0.7 };
    // Skill move: a pressed carrier with a marker tight on him spins
    // past instead of running into the tackle. Better sides try it
    // more, and never twice in quick succession (world cooldown).
    if (pressure && pressD < 58 && p.skillCd <= 0 && m.rng() < 0.35 + skill.pass * 0.3) {
      const away = Math.atan2(p.y - pressure.y, p.x - pressure.x);
      const dashAngle = away + (m.rng() < 0.5 ? 0.7 : -0.7) + p.dir * 0.25;
      if (m.skillMove(p, dashAngle)) return;
    }
    // Cutback: a carrier who has reached the byline pulls the ball
    // back to the penalty spot instead of shooting from no angle.
    const byline = (gx - p.x) * p.dir < 90;
    const wideAngle = Math.abs(p.y - gy) > 150;
    if (byline && wideAngle) {
      const spot = { x: gx - p.dir * 150, y: gy + (p.y < gy ? 30 : -30) };
      const mates = m.players.filter((q) => q.team === p.team && q !== p && q.role !== 'GK');
      const runner = mates.sort((a, b) => dist(a, spot) - dist(b, spot))[0];
      if (runner && dist(runner, spot) < 210) {
        m.pass(p, runner, true);
        m.emit('cutback', { player: p, target: runner });
        return;
      }
    }
    // Shoot when in range with a sight of goal. A carrier who has
    // beaten the keeper's line may also chip from closer in.
    const angleToGoal = Math.atan2(gy - p.y, gx - p.x);
    const clearLane = !pressure || pressD > 46 || Math.abs(angleDiff(angleToGoal, Math.atan2(pressure.y - p.y, pressure.x - p.x))) > 0.5;
    if (distGoal < 300 && clearLane) {
      const aimY = gy + (m.rng() - 0.5) * 2 * GOAL.half * (0.25 + skill.shotErr * 3);
      const aim = Math.atan2(aimY - p.y, gx - p.x) + (m.rng() - 0.5) * skill.shotErr;
      const power = clamp(0.45 + (300 - distGoal) / 500, 0.45, 0.95);
      m.shoot(p, aim, power);
      return;
    }
    // Pass under pressure or to a better-placed teammate.
    if (pressD < 78 || (distGoal > 300 && m.rng() < skill.pass * 0.5)) {
      const mates = m.players.filter((q) => q.team === p.team && q !== p && q.role !== 'GK');
      const scored = mates.map((q) => {
        const advance = (q.x - p.x) * p.dir;
        const open = this.nearestOpponent(q) ? dist(q, this.nearestOpponent(q)) : 200;
        return { q, s: advance * 0.8 + open * 0.5 - Math.abs(q.y - p.y) * 0.15 };
      }).sort((a, b) => b.s - a.s);
      if (scored[0] && scored[0].s > -40) {
        // Thread it through when the receiver is running beyond the
        // ball, play it to feet when he is coming short.
        const through = (scored[0].q.x - p.x) * p.dir > 90 && Math.hypot(scored[0].q.vx, scored[0].q.vy) > 60;
        m.pass(p, scored[0].q, through);
      }
    }
  }

  nearestOpponent(p) {
    let best = null, bd = 1e9;
    for (const q of this.m.players) {
      if (q.team === p.team) continue;
      const d = dist(p, q);
      if (d < bd) { bd = d; best = q; }
    }
    return best;
  }
}

function angleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}
