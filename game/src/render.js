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
    // Deterministic crowd dots in the stands around the pitch.
    let s = 1234567;
    const rand = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
    const cols = ['#ffd9a0', '#a8d8ff', '#ffb3c2', '#c9f2d8', '#f4f0e6', '#8fb7ff', '#ffd166'];
    for (let i = 0; i < 1500; i++) {
      const side = i % 4;
      let x, y;
      if (side === 0) { x = 20 + rand() * (VIEW.w - 40); y = 14 + rand() * 58; }
      else if (side === 1) { x = 20 + rand() * (VIEW.w - 40); y = VIEW.h - 72 + rand() * 58; }
      else if (side === 2) { x = 10 + rand() * 52; y = 90 + rand() * (VIEW.h - 180); }
      else { x = VIEW.w - 62 + rand() * 52; y = 90 + rand() * (VIEW.h - 180); }
      this.crowd.push({ x, y, c: cols[i % cols.length], ph: rand() * Math.PI * 2, r: 2.4 + rand() * 2.2 });
    }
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
    // Stands
    ctx.fillStyle = '#10294f';
    ctx.fillRect(0, 0, VIEW.w, 84);
    ctx.fillRect(0, VIEW.h - 84, VIEW.w, 84);
    ctx.fillRect(0, 0, 72, VIEW.h);
    ctx.fillRect(VIEW.w - 72, 0, 72, VIEW.h);
    const celebrating = match && match.phase === 'goal';
    for (const c of this.crowd) {
      const wave = Math.sin(this.time * (celebrating ? 9 : 1.6) + c.ph + c.x * 0.012);
      const lift = celebrating ? Math.abs(wave) * 5 : Math.max(0, wave) * 1.2;
      ctx.fillStyle = c.c;
      ctx.beginPath();
      ctx.arc(c.x, c.y - lift, c.r, 0, Math.PI * 2);
      ctx.fill();
    }
    // Floodlight glow
    for (const [fx, fy] of [[60, 46], [VIEW.w - 60, 46], [60, VIEW.h - 46], [VIEW.w - 60, VIEW.h - 46]]) {
      const rg = ctx.createRadialGradient(fx, fy, 4, fx, fy, 190);
      rg.addColorStop(0, 'rgba(255,246,200,0.5)');
      rg.addColorStop(1, 'rgba(255,246,200,0)');
      ctx.fillStyle = rg;
      ctx.fillRect(fx - 190, fy - 190, 380, 380);
      ctx.fillStyle = '#fff8d6';
      ctx.beginPath(); ctx.arc(fx, fy, 7, 0, Math.PI * 2); ctx.fill();
    }
    // Ad boards
    ctx.font = '800 17px Trebuchet MS, sans-serif';
    ctx.textAlign = 'center';
    const boards = ['STARLIGHT STRIKER', 'NEON NIGHT CUP', 'PLAY BRIGHT', 'FIVE-A-SIDE FEVER'];
    boards.forEach((text, i) => {
      const bx = 190 + i * 250;
      ctx.fillStyle = i % 2 ? '#0d3b5e' : '#123f2e';
      ctx.fillRect(bx - 118, 86, 236, 26);
      ctx.fillStyle = '#d9f6ff';
      ctx.fillText(text, bx, 105);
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
      // Corner arcs, quartered into the pitch
      for (const cy of [PITCH.y, PITCH.y + PITCH.h]) {
        const startA = cy === PITCH.y ? (side === 0 ? 0 : Math.PI / 2) : (side === 0 ? -Math.PI / 2 : Math.PI);
        ctx.beginPath();
        ctx.arc(gx, cy, 12, startA, startA + Math.PI / 2);
        ctx.stroke();
      }
    }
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
    for (let i = 0; i < trail.length; i++) {
      const t = trail[i];
      const a = (i / trail.length) * 0.3;
      ctx.fillStyle = `rgba(255,255,255,${a.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(sx(t.x), sy(t.y) - t.lift * 14, BALL_R * (0.4 + (i / trail.length) * 0.6), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  drawPlayer(match, p, opts) {
    const { ctx } = this;
    const x = sx(p.x), y = sy(p.y);
    const kit = p.role === 'GK' ? { shirt: '#f7e8b0', trim: '#333', shorts: '#222' } : match.teams[p.team].kit;
    const moving = Math.hypot(p.vx, p.vy) > 12;
    const celebrate = match.phase === 'goal' && match.lastScorerTeam === p.team;
    const swing = moving ? Math.sin(p.runPhase) * 7 : Math.sin(this.time * 2 + p.id) * 1.2;
    const scale = 1 + Math.sin(p.runPhase * 2) * (moving ? 0.03 : 0);

    // Shadow
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(x, y + 14, 13, 5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Active ring
    if (p.team === 0 && p.id === match.activeId && match.phase !== 'fulltime') {
      const pulse = 1 + Math.sin(this.time * 6) * 0.08;
      ctx.strokeStyle = '#2ee6c8';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(x, y + 13, 17 * pulse, 7 * pulse, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#2ee6c8';
      ctx.beginPath();
      ctx.moveTo(x, y - 34);
      ctx.lineTo(x - 6, y - 43);
      ctx.lineTo(x + 6, y - 43);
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
    // Shorts
    ctx.fillStyle = kit.shorts;
    ctx.fillRect(-7, 2, 14, 8);
    // Torso (jersey) leaning into facing
    const lean = Math.cos(p.face) * 2.2;
    ctx.fillStyle = kit.shirt;
    roundRect(ctx, -8 + lean * 0.4, -12, 16, 15, 5);
    ctx.fill();
    ctx.fillStyle = kit.trim;
    ctx.fillRect(-8 + lean * 0.4, -12, 16, 3.4);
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
      ctx.font = '700 11px Trebuchet MS, sans-serif';
      ctx.textAlign = 'center';
      const label = `#${p.num} ${p.name.split(' ')[1] || p.name}`;
      const w = ctx.measureText(label).width + 12;
      ctx.fillStyle = 'rgba(5,15,35,0.72)';
      roundRect(ctx, x - w / 2, y - 58, w, 16, 8);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.fillText(label, x, y - 46);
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
    const len = 46 + aim.power * 90;
    const ex = x + Math.cos(aim.angle) * len;
    const ey = y + Math.sin(aim.angle) * len;
    ctx.strokeStyle = aim.power > 0.02 ? '#ffb340' : 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 3;
    ctx.setLineDash([7, 6]);
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(ex, ey); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#ffb340';
    ctx.beginPath();
    ctx.moveTo(ex + Math.cos(aim.angle) * 10, ey + Math.sin(aim.angle) * 10);
    ctx.lineTo(ex + Math.cos(aim.angle + 2.5) * 8, ey + Math.sin(aim.angle + 2.5) * 8);
    ctx.lineTo(ex + Math.cos(aim.angle - 2.5) * 8, ey + Math.sin(aim.angle - 2.5) * 8);
    ctx.closePath();
    ctx.fill();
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

    // Ball flight / placement
    const bx = VIEW.w / 2 + state.ballX * 300;
    const by = state.ballY !== undefined ? state.ballY : 640;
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
