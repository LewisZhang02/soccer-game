// Canvas rendering: floodlit stadium, striped pitch, animated players,
// particle effects and the penalty-shootout scene. Pure drawing — the
// renderer reads match state and never changes it.

import { VIEW, PITCH, WORLD, GOAL, BALL_R, SHOOTOUT, sx, sy } from './config.js';

export class Renderer {
  constructor(ctx) {
    this.ctx = ctx;
    this.particles = [];
    this.crowd = [];
    this.time = 0;
    this.shake = 0;
    this.buildCrowd();
  }

  buildCrowd() {
    // Deterministic crowd in tiered rows around the pitch: three
    // raked tiers per stand with aisles, so the stands read as a
    // stadium bowl instead of confetti. A few fans wave flags.
    let s = 1234567;
    const rand = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
    const cols = ['#e8d8b8', '#9fc4e8', '#e8b8c4', '#b8e0c8', '#e8e4d8', '#8fb7ff', '#e8cc8a', '#c4b8e8'];
    const flagCols = ['#2ee6c8', '#ffb340', '#ff5d7a', '#2f7fe0', '#e8c33a'];
    this.flags = [];
    const addStand = (x0, y0, w, h, vertical) => {
      const tiers = 3;
      for (let t = 0; t < tiers; t++) {
        const rows = 3;
        for (let r = 0; r < rows; r++) {
          const n = Math.floor((vertical ? h : w) / 13);
          for (let i = 0; i < n; i++) {
            if (i % 17 === 8) continue; // aisle gap
            const along = 8 + i * 13 + rand() * 4;
            const depth = 6 + t * (vertical ? w / tiers : h / tiers) + r * 7 + rand() * 3;
            const x = vertical ? x0 + depth : x0 + along;
            const y = vertical ? y0 + along : y0 + depth;
            this.crowd.push({ x, y, c: cols[Math.floor(rand() * cols.length)], ph: rand() * Math.PI * 2, r: 2 + rand() * 1.6, tier: t });
            if (rand() < 0.012) this.flags.push({ x, y, c: flagCols[Math.floor(rand() * flagCols.length)], ph: rand() * Math.PI * 2 });
          }
        }
      }
    };
    addStand(14, 8, VIEW.w - 28, 66, false);
    addStand(14, VIEW.h - 74, VIEW.w - 28, 66, false);
    addStand(8, 88, 56, VIEW.h - 176, true);
    addStand(VIEW.w - 64, 88, 56, VIEW.h - 176, true);
  }

  burst(x, y, colors, n = 40, speed = 260) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = speed * (0.3 + Math.random() * 0.9);
      this.particles.push({
        x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 120,
        life: 1.3 + Math.random() * 1.1, t: 0,
        c: colors[i % colors.length], size: 2.5 + Math.random() * 4, grav: 260,
      });
    }
  }

  dust(x, y, n = 8) {
    for (let i = 0; i < n; i++) {
      this.particles.push({
        x: x + (Math.random() - 0.5) * 14, y: y + (Math.random() - 0.5) * 8,
        vx: (Math.random() - 0.5) * 60, vy: -20 - Math.random() * 40,
        life: 0.5, t: 0, c: 'rgba(220,240,210,0.5)', size: 3 + Math.random() * 4, grav: -30,
      });
    }
  }

  update(dt) {
    this.time += dt;
    this.shake = Math.max(0, this.shake - dt * 26);
    for (const pt of this.particles) {
      pt.t += dt;
      pt.vy += pt.grav * dt;
      pt.x += pt.vx * dt; pt.y += pt.vy * dt;
    }
    this.particles = this.particles.filter((pt) => pt.t < pt.life);
  }

  draw(match, opts = {}) {
    const { ctx } = this;
    ctx.save();
    if (this.shake > 0) {
      ctx.translate((Math.random() - 0.5) * this.shake, (Math.random() - 0.5) * this.shake);
    }
    this.drawStadium(match);
    this.drawPitch(match);
    this.drawGoals(match);
    if (match && match.phase === 'restart' && match.restart) {
      // A pulsing ring marks where play will restart.
      const rx = sx(match.restart.x), ry = sy(match.restart.y);
      ctx.strokeStyle = 'rgba(255,209,102,0.9)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(rx, ry, 20 + Math.sin(this.time * 6) * 3, 0, Math.PI * 2);
      ctx.stroke();
    }
    this.drawBallTrail(match);
    const sorted = [...match.players].sort((a, b) => a.y - b.y);
    for (const p of sorted) this.drawPlayer(match, p, opts);
    this.drawBall(match);
    if (opts.aim) this.drawAim(match, opts.aim);
    this.drawParticles();
    ctx.restore();
  }

  drawStadium(match) {
    const { ctx } = this;
    const g = ctx.createLinearGradient(0, 0, 0, VIEW.h);
    g.addColorStop(0, '#071633');
    g.addColorStop(0.5, '#0a2148');
    g.addColorStop(1, '#050f26');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, VIEW.w, VIEW.h);
    // Stands: tiered bowl with darker upper tiers for depth.
    ctx.fillStyle = '#10294f';
    ctx.fillRect(0, 0, VIEW.w, 84);
    ctx.fillRect(0, VIEW.h - 84, VIEW.w, 84);
    ctx.fillRect(0, 0, 72, VIEW.h);
    ctx.fillRect(VIEW.w - 72, 0, 72, VIEW.h);
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.fillRect(0, 0, VIEW.w, 24);
    ctx.fillRect(0, VIEW.h - 24, VIEW.w, 24);
    ctx.fillRect(0, 0, 20, VIEW.h);
    ctx.fillRect(VIEW.w - 20, 0, 20, VIEW.h);
    ctx.strokeStyle = 'rgba(140,220,255,0.16)';
    ctx.lineWidth = 1;
    for (const yy of [30, 52, VIEW.h - 52, VIEW.h - 30]) {
      ctx.beginPath(); ctx.moveTo(0, yy); ctx.lineTo(VIEW.w, yy); ctx.stroke();
    }
    const celebrating = match && match.phase === 'goal';
    for (const c of this.crowd) {
      const wave = Math.sin(this.time * (celebrating ? 9 : 1.6) + c.ph + c.x * 0.012);
      const lift = celebrating ? Math.abs(wave) * 5 : Math.max(0, wave) * 1.2;
      ctx.fillStyle = c.c;
      ctx.globalAlpha = c.tier === 2 ? 0.72 : 0.95;
      ctx.beginPath();
      ctx.arc(c.x, c.y - lift, c.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    // Waving flags in the stands.
    for (const f of this.flags || []) {
      const wv = Math.sin(this.time * (celebrating ? 10 : 3.4) + f.ph) * 3;
      ctx.strokeStyle = 'rgba(255,255,255,0.65)';
      ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(f.x, f.y); ctx.lineTo(f.x, f.y - 11); ctx.stroke();
      ctx.fillStyle = f.c;
      ctx.beginPath();
      ctx.moveTo(f.x, f.y - 11);
      ctx.lineTo(f.x + 9, f.y - 9 + wv * 0.4);
      ctx.lineTo(f.x, f.y - 6);
      ctx.closePath(); ctx.fill();
    }
    // Floodlight glow with visible beams raking across the pitch.
    for (const [fx, fy] of [[60, 46], [VIEW.w - 60, 46], [60, VIEW.h - 46], [VIEW.w - 60, VIEW.h - 46]]) {
      const rg = ctx.createRadialGradient(fx, fy, 4, fx, fy, 190);
      rg.addColorStop(0, 'rgba(255,246,200,0.5)');
      rg.addColorStop(1, 'rgba(255,246,200,0)');
      ctx.fillStyle = rg;
      ctx.fillRect(fx - 190, fy - 190, 380, 380);
      ctx.fillStyle = '#fff8d6';
      ctx.beginPath(); ctx.arc(fx, fy, 7, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#dfe9f5';
      ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.moveTo(fx, fy + 6); ctx.lineTo(fx, fy + (fy < VIEW.h / 2 ? 22 : -22)); ctx.stroke();
    }
    ctx.save();
    ctx.globalAlpha = 0.055;
    ctx.fillStyle = '#fff6c8';
    for (const [fx, fy, tx, ty] of [[60, 46, 420, 400], [VIEW.w - 60, 46, VIEW.w - 420, 400], [60, VIEW.h - 46, 420, 400], [VIEW.w - 60, VIEW.h - 46, VIEW.w - 420, 400]]) {
      ctx.beginPath();
      ctx.moveTo(fx, fy);
      ctx.lineTo(tx - 130, ty);
      ctx.lineTo(tx + 130, ty);
      ctx.closePath(); ctx.fill();
    }
    ctx.restore();
    // Ad boards top and bottom, alternating neon colours.
    ctx.font = '800 16px Trebuchet MS, sans-serif';
    ctx.textAlign = 'center';
    const boards = ['STARLIGHT STRIKER', 'NEON NIGHT CUP', 'SKILL MOVES ★ R', 'FIVE-A-SIDE FEVER'];
    const boardCols = ['#123f2e', '#0d3b5e', '#3d1a4d', '#4d2c05'];
    boards.forEach((text, i) => {
      const bx = 190 + i * 250;
      for (const by of [86, VIEW.h - 112]) {
        ctx.fillStyle = boardCols[i];
        ctx.fillRect(bx - 118, by, 236, 26);
        ctx.strokeStyle = 'rgba(255,255,255,0.25)';
        ctx.lineWidth = 1;
        ctx.strokeRect(bx - 118, by, 236, 26);
        ctx.fillStyle = '#eafcff';
        ctx.fillText(text, bx, by + 19);
      }
    });
  }

  drawPitch(match) {
    const { ctx } = this;
    // Mowing stripes
    const stripes = 14;
    for (let i = 0; i < stripes; i++) {
      ctx.fillStyle = i % 2 ? '#1d7a3f' : '#228a48';
      ctx.fillRect(PITCH.x + (PITCH.w / stripes) * i, PITCH.y, PITCH.w / stripes + 1, PITCH.h);
    }
    // Subtle vignette toward the corners
    const vg = ctx.createRadialGradient(VIEW.w / 2, VIEW.h / 2, 260, VIEW.w / 2, VIEW.h / 2, 780);
    vg.addColorStop(0, 'rgba(255,255,230,0.05)');
    vg.addColorStop(1, 'rgba(0,0,0,0.22)');
    ctx.fillStyle = vg;
    ctx.fillRect(PITCH.x, PITCH.y, PITCH.w, PITCH.h);

    ctx.strokeStyle = 'rgba(255,255,255,0.92)';
    ctx.lineWidth = 3;
    ctx.strokeRect(PITCH.x, PITCH.y, PITCH.w, PITCH.h);
    // Halfway line and centre circle
    ctx.beginPath();
    ctx.moveTo(sx(WORLD.w / 2), PITCH.y);
    ctx.lineTo(sx(WORLD.w / 2), PITCH.y + PITCH.h);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(sx(WORLD.w / 2), sy(WORLD.h / 2), 74, 0, Math.PI * 2);
    ctx.stroke();
    // The Starlight star at the centre spot.
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
      const r = i % 2 === 0 ? 13 : 5.5;
      const px = sx(WORLD.w / 2) + Math.cos(a) * r;
      const py = sy(WORLD.h / 2) + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    // Grass speckle so the surface reads as turf, not flat colour.
    ctx.fillStyle = 'rgba(255,255,255,0.05)';
    for (let i = 0; i < 260; i++) {
      const gx = PITCH.x + ((i * 173) % PITCH.w);
      const gy = PITCH.y + ((i * 291) % PITCH.h);
      ctx.fillRect(gx, gy, 5, 1.6);
    }
    // Boxes
    for (const side of [0, 1]) {
      const gx = side === 0 ? PITCH.x : PITCH.x + PITCH.w;
      const dir = side === 0 ? 1 : -1;
      ctx.strokeRect(Math.min(gx, gx + dir * 150), sy(WORLD.h / 2) - 150, 150, 300);
      ctx.strokeRect(Math.min(gx, gx + dir * 62), sy(WORLD.h / 2) - 74, 62, 148);
      ctx.beginPath();
      ctx.arc(gx + dir * 104, sy(WORLD.h / 2), 4, 0, Math.PI * 2);
      ctx.fill();
      // Penalty arc (the D) outside the box.
      ctx.beginPath();
      const arcC = gx + dir * 104;
      const a0 = dir > 0 ? -0.93 : Math.PI - 0.93;
      ctx.arc(arcC, sy(WORLD.h / 2), 62, a0, a0 + 1.86);
      ctx.stroke();
      // Corner arcs, quartered into the pitch
      for (const cy of [PITCH.y, PITCH.y + PITCH.h]) {
        const startA = cy === PITCH.y ? (side === 0 ? 0 : Math.PI / 2) : (side === 0 ? -Math.PI / 2 : Math.PI);
        ctx.beginPath();
        ctx.arc(gx, cy, 12, startA, startA + Math.PI / 2);
        ctx.stroke();
        // Corner flag, fluttering.
        const fl = Math.sin(this.time * 5 + gx + cy) * 2.2;
        ctx.strokeStyle = '#ffd166';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(gx, cy); ctx.lineTo(gx, cy - 16); ctx.stroke();
        ctx.fillStyle = side === 0 ? '#2ee6c8' : '#ff5d7a';
        ctx.beginPath();
        ctx.moveTo(gx, cy - 16);
        ctx.lineTo(gx + dir * (10 + fl), cy - 12.5);
        ctx.lineTo(gx, cy - 9);
        ctx.closePath(); ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.92)';
        ctx.lineWidth = 3;
      }
    }
    // Centre sheen: a soft pool of light at halfway.
    const cg = ctx.createRadialGradient(sx(WORLD.w / 2), sy(WORLD.h / 2), 20, sx(WORLD.w / 2), sy(WORLD.h / 2), 240);
    cg.addColorStop(0, 'rgba(255,255,230,0.10)');
    cg.addColorStop(1, 'rgba(255,255,230,0)');
    ctx.fillStyle = cg;
    ctx.fillRect(sx(WORLD.w / 2) - 240, sy(WORLD.h / 2) - 240, 480, 480);
  }

  drawGoals(match) {
    const { ctx } = this;
    for (const side of [0, 1]) {
      const gx = side === 0 ? PITCH.x : PITCH.x + PITCH.w;
      const dir = side === 0 ? -1 : 1; // net extends outward
      const top = sy(WORLD.h / 2 - GOAL.half);
      const bottom = sy(WORLD.h / 2 + GOAL.half);
      const depthPx = 30;
      const bulge = match && match.netBulge.t > 0 && ((side === 1 && match.netBulge.side === 1) || (side === 0 && match.netBulge.side === -1))
        ? match.netBulge.t * 12 : 0;
      // Net
      ctx.fillStyle = 'rgba(240,248,255,0.16)';
      ctx.beginPath();
      ctx.moveTo(gx, top);
      ctx.lineTo(gx + dir * (depthPx + bulge), top + 8);
      ctx.lineTo(gx + dir * (depthPx + bulge), bottom - 8);
      ctx.lineTo(gx, bottom);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.4)';
      ctx.lineWidth = 1;
      for (let i = 1; i < 5; i++) {
        const t = i / 5;
        ctx.beginPath();
        ctx.moveTo(gx, top + (bottom - top) * t);
        ctx.lineTo(gx + dir * (depthPx + bulge), top + 8 + (bottom - top - 16) * t);
        ctx.stroke();
      }
      for (let i = 1; i < 4; i++) {
        const t = i / 4;
        ctx.beginPath();
        ctx.moveTo(gx + dir * depthPx * t, top + 8 * t);
        ctx.lineTo(gx + dir * depthPx * t, bottom - 8 * t);
        ctx.stroke();
      }
      // Posts and bar
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(gx, top); ctx.lineTo(gx, bottom);
      ctx.stroke();
      ctx.fillStyle = '#fff';
      for (const py of [top, bottom]) {
        ctx.beginPath(); ctx.arc(gx, py, 5, 0, Math.PI * 2); ctx.fill();
      }
    }
  }

  drawBallTrail(match) {
    const { ctx } = this;
    const trail = match.ball.trail;
    const flying = Math.hypot(match.ball.vx, match.ball.vy) > 240;
    for (let i = 0; i < trail.length; i++) {
      const t = trail[i];
      const a = (i / trail.length) * (flying ? 0.5 : 0.3);
      ctx.fillStyle = flying && t.lift > 0.05
        ? `rgba(46,230,200,${a.toFixed(3)})`
        : `rgba(255,255,255,${a.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(sx(t.x), sy(t.y) - t.lift * 14, BALL_R * (0.4 + (i / trail.length) * 0.6), 0, Math.PI * 2);
      ctx.fill();
    }
    // Glow halo on a lifted shot so flight reads at a glance.
    if (flying && match.ball.lift > 0.08) {
      const bx = sx(match.ball.x), by = sy(match.ball.y) - match.ball.lift * 16;
      const g = ctx.createRadialGradient(bx, by, 2, bx, by, 30);
      g.addColorStop(0, 'rgba(255,255,255,0.5)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(bx - 30, by - 30, 60, 60);
    }
  }

  drawPlayer(match, p, opts) {
    const { ctx } = this;
    const x = sx(p.x), y = sy(p.y);
    const kit = p.role === 'GK' ? { shirt: '#f7e8b0', trim: '#333', shorts: '#222' } : match.teams[p.team].kit;
    const moving = Math.hypot(p.vx, p.vy) > 12;
    const sprinting = moving && p.intent && p.intent.sprint;
    const celebrate = match.phase === 'goal' && match.lastScorerTeam === p.team;
    const swing = moving ? Math.sin(p.runPhase) * 7 : Math.sin(this.time * 2 + p.id) * 1.2;
    const scale = 1.32 + Math.sin(p.runPhase * 2) * (moving ? 0.04 : 0);

    // Speed lines behind a sprinting player.
    if (sprinting) {
      ctx.strokeStyle = 'rgba(255,255,255,0.4)';
      ctx.lineWidth = 2;
      const bx = -Math.cos(p.face), by = -Math.sin(p.face);
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath();
        ctx.moveTo(x + bx * 14 - by * i * 7, y + 6 + by * 10 + bx * i * 7);
        ctx.lineTo(x + bx * 30 - by * i * 7, y + 6 + by * 20 + bx * i * 7);
        ctx.stroke();
      }
    }
    // Skill-move ring: a spinning teal halo while the move is live.
    if (p.skillT > 0) {
      ctx.strokeStyle = 'rgba(46,230,200,0.9)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(x, y + 2, 24, p.skillSpin || 0, (p.skillSpin || 0) + 4.2);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,209,102,0.7)';
      ctx.beginPath();
      ctx.arc(x, y + 2, 29, -(p.skillSpin || 0), -(p.skillSpin || 0) + 3.2);
      ctx.stroke();
    }

    // Shadow
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(x, y + 17, 16, 6, 0, 0, Math.PI * 2);
    ctx.fill();

    // Active ring
    if (p.team === 0 && p.id === match.activeId && match.phase !== 'fulltime') {
      const pulse = 1 + Math.sin(this.time * 6) * 0.08;
      ctx.strokeStyle = '#2ee6c8';
      ctx.lineWidth = 3.4;
      ctx.beginPath();
      ctx.ellipse(x, y + 17, 22 * pulse, 9 * pulse, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#2ee6c8';
      ctx.beginPath();
      ctx.moveTo(x, y - 42);
      ctx.lineTo(x - 7, y - 53);
      ctx.lineTo(x + 7, y - 53);
      ctx.closePath();
      ctx.fill();
    }

    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    if (p.diving > 0) ctx.rotate((p.team === 0 ? -1 : 1) * 0.7);
    if (p.stun > 0.15) ctx.rotate(Math.sin(this.time * 30) * 0.08);

    // Legs
    ctx.strokeStyle = p.skin;
    ctx.lineWidth = 4.5;
    ctx.lineCap = 'round';
    const legY = 8;
    ctx.beginPath(); ctx.moveTo(-4, legY); ctx.lineTo(-4 + swing * 0.7, legY + 9); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(4, legY); ctx.lineTo(4 - swing * 0.7, legY + 9); ctx.stroke();
    // Boots
    ctx.fillStyle = '#181818';
    ctx.fillRect(-7 + swing * 0.7, legY + 8, 6, 3.4);
    ctx.fillRect(1 - swing * 0.7, legY + 8, 6, 3.4);
    // Socks in kit colour below the shorts.
    ctx.strokeStyle = kit.socks || kit.shirt;
    ctx.lineWidth = 4.6;
    ctx.beginPath(); ctx.moveTo(-4 + swing * 0.35, legY + 4); ctx.lineTo(-4 + swing * 0.7, legY + 9); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(4 - swing * 0.35, legY + 4); ctx.lineTo(4 - swing * 0.7, legY + 9); ctx.stroke();
    // Shorts
    ctx.fillStyle = kit.shorts;
    ctx.fillRect(-7, 2, 14, 8);
    // Torso (jersey) leaning into facing, with a sash stripe.
    const lean = Math.cos(p.face) * 2.2;
    ctx.fillStyle = kit.shirt;
    roundRect(ctx, -8 + lean * 0.4, -12, 16, 15, 5);
    ctx.fill();
    ctx.save();
    roundRect(ctx, -8 + lean * 0.4, -12, 16, 15, 5);
    ctx.clip();
    ctx.fillStyle = kit.stripe || kit.trim;
    ctx.beginPath();
    ctx.moveTo(-8 + lean * 0.4, -4);
    ctx.lineTo(8 + lean * 0.4, -12);
    ctx.lineTo(8 + lean * 0.4, -7);
    ctx.lineTo(-8 + lean * 0.4, 1);
    ctx.closePath(); ctx.fill();
    ctx.restore();
    ctx.fillStyle = kit.trim;
    ctx.fillRect(-8 + lean * 0.4, -12, 16, 3.4);
    // Captain's armband on the home striker.
    if (p.team === 0 && p.role === 'FW') {
      ctx.fillStyle = '#ffd166';
      ctx.fillRect(-9.5, -10, 3, 4);
    }
    // Number
    ctx.fillStyle = kit.trim;
    ctx.font = '900 9px Trebuchet MS, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(String(p.num), lean * 0.4, -1);
    // Arms
    ctx.strokeStyle = p.skin;
    ctx.lineWidth = 3.6;
    if (celebrate) {
      ctx.beginPath(); ctx.moveTo(-8, -9); ctx.lineTo(-13, -19); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(8, -9); ctx.lineTo(13, -19); ctx.stroke();
    } else if (p.diving > 0) {
      ctx.beginPath(); ctx.moveTo(-8, -9); ctx.lineTo(-16, -13); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(8, -9); ctx.lineTo(16, -13); ctx.stroke();
    } else {
      ctx.beginPath(); ctx.moveTo(-8, -9); ctx.lineTo(-11, -2 + swing * 0.5); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(8, -9); ctx.lineTo(11, -2 - swing * 0.5); ctx.stroke();
    }
    // Head and hair
    ctx.fillStyle = p.skin;
    ctx.beginPath(); ctx.arc(lean * 0.5, -18, 6.2, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = p.hair;
    ctx.beginPath(); ctx.arc(lean * 0.5, -20.5, 6, Math.PI, Math.PI * 2); ctx.fill();
    // Keeper gloves
    if (p.role === 'GK') {
      ctx.fillStyle = '#ffd166';
      ctx.beginPath(); ctx.arc(-11, -2 + swing * 0.5, 3.4, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(11, -2 - swing * 0.5, 3.4, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();

    // Facing wedge: a small nose of light in the run direction.
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.beginPath();
    ctx.arc(x + Math.cos(p.face) * 15, y + 6 + Math.sin(p.face) * 7, 2.2, 0, Math.PI * 2);
    ctx.fill();

    // Name tag for the ball carrier
    if (match.ball.owner === p && opts.showNames !== false) {
      ctx.font = '700 12px Trebuchet MS, sans-serif';
      ctx.textAlign = 'center';
      const label = `#${p.num} ${p.name.split(' ')[1] || p.name}`;
      const w = ctx.measureText(label).width + 14;
      ctx.fillStyle = 'rgba(5,15,35,0.78)';
      roundRect(ctx, x - w / 2, y - 72, w, 18, 9);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.fillText(label, x, y - 58);
    }
  }

  drawBall(match) {
    const { ctx } = this;
    const b = match.ball;
    const x = sx(b.x);
    const y = sy(b.y) - b.lift * 16;
    const r = BALL_R * (1 + b.lift * 0.25);
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(x, sy(b.y) + 6, r * 0.95, r * 0.4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(20,30,50,0.35)';
    ctx.lineWidth = 1;
    ctx.stroke();
    // Pentagon spots rotating with spin
    ctx.fillStyle = '#1c2733';
    for (let i = 0; i < 5; i++) {
      const a = b.spin + (i / 5) * Math.PI * 2;
      const px = x + Math.cos(a) * r * 0.55;
      const py = y + Math.sin(a) * r * 0.55;
      ctx.beginPath(); ctx.arc(px, py, r * 0.22, 0, Math.PI * 2); ctx.fill();
    }
    ctx.beginPath(); ctx.arc(x, y, r * 0.26, 0, Math.PI * 2); ctx.fill();
  }

  drawAim(match, aim) {
    const { ctx } = this;
    const p = match.byId(match.activeId);
    if (!p) return;
    const x = sx(p.x), y = sy(p.y);
    const inPerfect = aim.power >= 0.72 && aim.power <= 0.9;
    const len = 52 + aim.power * 110;
    const ex = x + Math.cos(aim.angle) * len;
    const ey = y + Math.sin(aim.angle) * len;
    // Dotted flight preview: dots shrink as the shot would rise.
    for (let i = 1; i <= 7; i++) {
      const t = i / 7;
      const px = x + Math.cos(aim.angle) * len * t;
      const py = y + Math.sin(aim.angle) * len * t - Math.sin(t * Math.PI) * aim.power * 16;
      ctx.fillStyle = inPerfect ? 'rgba(46,230,200,0.95)' : 'rgba(255,179,64,0.85)';
      ctx.beginPath();
      ctx.arc(px, py, 4.2 - t * 1.6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = inPerfect ? '#2ee6c8' : aim.power > 0.02 ? '#ffb340' : 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 3;
    ctx.setLineDash([7, 6]);
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(ex, ey); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = inPerfect ? '#2ee6c8' : '#ffb340';
    ctx.beginPath();
    ctx.moveTo(ex + Math.cos(aim.angle) * 11, ey + Math.sin(aim.angle) * 11);
    ctx.lineTo(ex + Math.cos(aim.angle + 2.5) * 9, ey + Math.sin(aim.angle + 2.5) * 9);
    ctx.lineTo(ex + Math.cos(aim.angle - 2.5) * 9, ey + Math.sin(aim.angle - 2.5) * 9);
    ctx.closePath();
    ctx.fill();
    if (inPerfect) {
      ctx.font = '900 13px Trebuchet MS, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#2ee6c8';
      ctx.fillText('PERFECT ZONE', ex, ey - 18);
    }
  }

  drawParticles() {
    const { ctx } = this;
    for (const pt of this.particles) {
      const a = 1 - pt.t / pt.life;
      ctx.globalAlpha = Math.max(0, a);
      ctx.fillStyle = pt.c;
      ctx.fillRect(pt.x - pt.size / 2, pt.y - pt.size / 2, pt.size, pt.size * 0.7);
    }
    ctx.globalAlpha = 1;
  }

  // Penalty shootout scene: close-up goal view.
  drawShootout(state, time) {
    const { ctx } = this;
    this.drawStadium(null);
    // Pitch apron
    ctx.fillStyle = '#1e7d40';
    ctx.fillRect(120, 300, VIEW.w - 240, 420);
    ctx.fillStyle = '#228a48';
    for (let i = 0; i < 8; i++) if (i % 2 === 0) ctx.fillRect(120 + i * 130, 300, 130, 420);
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 3;
    ctx.strokeRect(120, 300, VIEW.w - 240, 420);
    ctx.beginPath(); ctx.arc(VIEW.w / 2, 640, 90, Math.PI, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(VIEW.w / 2, 640, 4, 0, Math.PI * 2); ctx.fill();

    const gx = SHOOTOUT.goalX, gw = SHOOTOUT.goalW, gy = SHOOTOUT.goalY, gh = SHOOTOUT.goalH;
    // Goal depth: side netting triangles so the frame reads as 3D.
    ctx.fillStyle = 'rgba(240,248,255,0.10)';
    for (const sgn of [-1, 1]) {
      const px = sgn < 0 ? gx : gx + gw;
      ctx.beginPath();
      ctx.moveTo(px, gy);
      ctx.lineTo(px + sgn * 34, gy + 22);
      ctx.lineTo(px + sgn * 34, gy + gh - 10);
      ctx.lineTo(px, gy + gh);
      ctx.closePath(); ctx.fill();
    }
    // Net
    ctx.fillStyle = 'rgba(240,248,255,0.14)';
    ctx.fillRect(gx, gy, gw, gh);
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 12; i++) { ctx.beginPath(); ctx.moveTo(gx + (gw / 12) * i, gy); ctx.lineTo(gx + (gw / 12) * i, gy + gh); ctx.stroke(); }
    for (let i = 1; i < 5; i++) { ctx.beginPath(); ctx.moveTo(gx, gy + (gh / 5) * i); ctx.lineTo(gx + gw, gy + (gh / 5) * i); ctx.stroke(); }
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 7;
    ctx.strokeRect(gx, gy, gw, gh);

    // Keeper
    const kx = VIEW.w / 2 + state.keeperX * 230;
    const ky = gy + gh - 52 - Math.abs(state.keeperX) * 26;
    ctx.save();
    ctx.translate(kx, ky);
    ctx.rotate(state.keeperX * 0.85);
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath(); ctx.ellipse(0, 52, 30, 8, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = state.keeperKit;
    roundRect(ctx, -17, -22, 34, 34, 9); ctx.fill();
    ctx.strokeStyle = '#e8b88a';
    ctx.lineWidth = 7; ctx.lineCap = 'round';
    const reach = state.diving ? 44 : 24;
    ctx.beginPath(); ctx.moveTo(-15, -14); ctx.lineTo(-reach, -26); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(15, -14); ctx.lineTo(reach, -26); ctx.stroke();
    ctx.fillStyle = '#222';
    ctx.fillRect(-13, 10, 26, 16);
    ctx.fillStyle = '#f2c79b';
    ctx.beginPath(); ctx.arc(0, -32, 11, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#20160f';
    ctx.beginPath(); ctx.arc(0, -36, 11, Math.PI, Math.PI * 2); ctx.fill();
    ctx.restore();

    // Shooter silhouette at the spot, follow-through leg raised.
    if (state.turn === 'flight' || state.turn === 'result' || state.showShooter) {
      const shx = VIEW.w / 2 - 46, shy = 660;
      ctx.fillStyle = 'rgba(0,0,0,0.3)';
      ctx.beginPath(); ctx.ellipse(shx, shy + 30, 22, 6, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#c68642';
      ctx.lineWidth = 6; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(shx - 4, shy + 8); ctx.lineTo(shx - 8, shy + 28); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(shx + 4, shy + 8); ctx.lineTo(shx + 22, shy - 6); ctx.stroke();
      ctx.fillStyle = '#0b3b4d';
      ctx.fillRect(shx - 9, shy - 2, 18, 12);
      ctx.fillStyle = '#17c3a5';
      roundRect(ctx, shx - 11, shy - 26, 22, 26, 7); ctx.fill();
      ctx.fillStyle = '#eafffa';
      ctx.font = '900 12px Trebuchet MS, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('9', shx, shy - 8);
      ctx.strokeStyle = '#c68642';
      ctx.beginPath(); ctx.moveTo(shx - 10, shy - 20); ctx.lineTo(shx - 20, shy - 8); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(shx + 10, shy - 20); ctx.lineTo(shx + 18, shy - 28); ctx.stroke();
      ctx.fillStyle = '#c68642';
      ctx.beginPath(); ctx.arc(shx, shy - 34, 8, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#20160f';
      ctx.beginPath(); ctx.arc(shx, shy - 37, 8, Math.PI, Math.PI * 2); ctx.fill();
    }

    // Ball flight / placement, with a short motion trail.
    const bx = VIEW.w / 2 + state.ballX * 300;
    const by = state.ballY !== undefined ? state.ballY : 640;
    if (state.turn === 'flight') {
      ctx.strokeStyle = 'rgba(255,255,255,0.45)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(VIEW.w / 2, 640);
      ctx.quadraticCurveTo((VIEW.w / 2 + bx) / 2, (640 + by) / 2 - 26, bx, by);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath(); ctx.ellipse(bx, by + 16, 14, 5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(bx, by, state.ballR || 13, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#1c2733';
    for (let i = 0; i < 5; i++) {
      const a = time * 3 + (i / 5) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(bx + Math.cos(a) * 7, by + Math.sin(a) * 7, 3, 0, Math.PI * 2);
      ctx.fill();
    }
    if (state.aim) {
      ctx.strokeStyle = 'rgba(46,230,200,0.9)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(state.aim.x, state.aim.y, 17 + Math.sin(time * 7) * 3, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(state.aim.x - 24, state.aim.y); ctx.lineTo(state.aim.x + 24, state.aim.y);
      ctx.moveTo(state.aim.x, state.aim.y - 24); ctx.lineTo(state.aim.x, state.aim.y + 24);
      ctx.stroke();
    }
    this.drawParticles();
  }
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
