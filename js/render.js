/* ============================================================
   TWELVE — car art, particles, minimap
   ============================================================ */
(function () {
  'use strict';
  const TW = window.TW;

  const CARBON = '#0b0c0f';
  const CARBON2 = '#1b1d22';

  function bodyPath(ctx, L, W) {
    ctx.beginPath();
    ctx.moveTo(0, L * 0.50);
    ctx.lineTo(W * 0.13, L * 0.38);
    ctx.lineTo(W * 0.25, L * 0.26);
    ctx.lineTo(W * 0.34, L * 0.10);
    ctx.lineTo(W * 0.37, -L * 0.08);
    ctx.lineTo(W * 0.32, -L * 0.28);
    ctx.lineTo(W * 0.25, -L * 0.40);
    ctx.lineTo(W * 0.13, -L * 0.46);
    ctx.lineTo(-W * 0.13, -L * 0.46);
    ctx.lineTo(-W * 0.25, -L * 0.40);
    ctx.lineTo(-W * 0.32, -L * 0.28);
    ctx.lineTo(-W * 0.37, -L * 0.08);
    ctx.lineTo(-W * 0.34, L * 0.10);
    ctx.lineTo(-W * 0.25, L * 0.26);
    ctx.lineTo(-W * 0.13, L * 0.38);
    ctx.closePath();
  }

  function tyre(ctx, x, y, w, h, accent) {
    ctx.fillStyle = '#08090b';
    TW.roundRect(ctx, x - w / 2, y - h / 2, w, h, 2.6);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.07)';
    ctx.lineWidth = 0.8;
    ctx.stroke();
    ctx.fillStyle = accent;
    ctx.globalAlpha = 0.75;
    ctx.fillRect(x - w / 2, y - h / 2 + 1.2, 1.1, h - 2.4);
    ctx.globalAlpha = 1;
  }

  function drawCarArt(ctx, car, brakingOverride) {
    const def = car.def;
    const L = 58, W = 26;
    const accent = def.accent;
    const base = def.color;
    const darkBase = TW.shade(base, -55);
    const spin = car.spinAngle || 0;
    const angle = (car.angle || 0) - Math.PI / 2 + spin;

    ctx.save();
    ctx.translate(car.x, car.y);

    // ground shadow
    ctx.fillStyle = 'rgba(0,0,0,.38)';
    ctx.beginPath();
    ctx.ellipse(3.5, 5.5, W * 0.58, L * 0.5, angle + Math.PI / 2, 0, Math.PI * 2);
    ctx.fill();

    ctx.rotate(angle);

    // ---- rear wing ----
    ctx.fillStyle = CARBON;
    ctx.fillRect(-W * 0.61, -L * 0.47, W * 1.22, 4.2);
    ctx.fillStyle = TW.shade(base, -70);
    ctx.fillRect(-W * 0.57, -L * 0.46, W * 1.14, 1.6);
    ctx.fillStyle = accent;
    ctx.fillRect(-W * 0.61, -L * 0.49, 2, 8.5);
    ctx.fillRect(W * 0.61 - 2, -L * 0.49, 2, 8.5);
    ctx.fillStyle = 'rgba(255,255,255,.18)';
    ctx.fillRect(-W * 0.5, -L * 0.475, W, 0.7);

    // ---- rear tyres ----
    tyre(ctx, -W * 0.47, -L * 0.29, 6.6, 14.5, accent);
    tyre(ctx, W * 0.47, -L * 0.29, 6.6, 14.5, accent);

    // ---- front tyres ----
    tyre(ctx, -W * 0.47, L * 0.26, 6.2, 13.5, accent);
    tyre(ctx, W * 0.47, L * 0.26, 6.2, 13.5, accent);

    // ---- suspension ----
    ctx.strokeStyle = 'rgba(7,8,10,.85)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(-4.5, -15); ctx.lineTo(-11.6, -16.5);
    ctx.moveTo(4.5, -15); ctx.lineTo(11.6, -16.5);
    ctx.moveTo(-4.5, 14); ctx.lineTo(-11.4, 15);
    ctx.moveTo(4.5, 14); ctx.lineTo(11.4, 15);
    ctx.stroke();

    // ---- floor ----
    ctx.fillStyle = '#0e1013';
    TW.roundRect(ctx, -W * 0.44, -L * 0.36, W * 0.88, L * 0.68, 3);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.035)';
    ctx.fillRect(-W * 0.43, -L * 0.2, W * 0.86, 1);

    // ---- sidepods ----
    ctx.fillStyle = darkBase;
    TW.roundRect(ctx, -W * 0.47, -L * 0.18, W * 0.25, L * 0.32, 2.5); ctx.fill();
    TW.roundRect(ctx, W * 0.22, -L * 0.18, W * 0.25, L * 0.32, 2.5); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.09)';
    ctx.fillRect(-W * 0.45, -L * 0.15, W * 0.2, 1.4);
    ctx.fillRect(W * 0.25, -L * 0.15, W * 0.2, 1.4);

    // ---- main body ----
    bodyPath(ctx, L, W);
    const grad = ctx.createLinearGradient(0, -L * 0.5, 0, L * 0.5);
    grad.addColorStop(0, TW.shade(base, -18));
    grad.addColorStop(0.22, base);
    grad.addColorStop(0.62, TW.shade(base, 22));
    grad.addColorStop(1, accent);
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,.4)';
    ctx.lineWidth = 0.8;
    ctx.stroke();

    // ---- engine cover / fin ----
    ctx.fillStyle = TW.shade(base, -32);
    ctx.beginPath();
    ctx.moveTo(-3.2, 2); ctx.lineTo(-2.2, -L * 0.44);
    ctx.lineTo(2.2, -L * 0.44); ctx.lineTo(3.2, 2);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = accent;
    ctx.fillRect(-0.9, -L * 0.42, 1.8, L * 0.35);

    // ---- nose accent ----
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.moveTo(0, L * 0.5);
    ctx.lineTo(-2.6, L * 0.38);
    ctx.lineTo(2.6, L * 0.38);
    ctx.closePath(); ctx.fill();

    // ---- cockpit + halo ----
    ctx.fillStyle = '#08090b';
    ctx.beginPath(); ctx.ellipse(0, L * 0.045, 4.6, 7.2, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(10,11,14,.95)';
    ctx.lineWidth = 2.1;
    ctx.beginPath(); ctx.ellipse(0, L * 0.035, 6.2, 8.1, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(0, L * 0.12); ctx.lineTo(0, L * 0.30); ctx.stroke();

    // helmet
    ctx.fillStyle = accent;
    ctx.beginPath(); ctx.arc(0, L * 0.055, 3.8, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(10,12,16,.9)';
    ctx.fillRect(-3.1, L * 0.03, 6.2, 1.7);

    // ---- front wing ----
    ctx.fillStyle = CARBON;
    ctx.fillRect(-W * 0.7, L * 0.455, W * 1.4, 3.4);
    ctx.fillStyle = accent;
    ctx.fillRect(-W * 0.7, L * 0.455, 2.2, 6.2);
    ctx.fillRect(W * 0.7 - 2.2, L * 0.455, 2.2, 6.2);
    ctx.fillStyle = TW.shade(base, -40);
    ctx.fillRect(-W * 0.56, L * 0.448, W * 1.12, 1);

    // ---- number roundel ----
    ctx.fillStyle = 'rgba(255,255,255,.92)';
    ctx.beginPath(); ctx.arc(0, L * 0.31, 4.1, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#14161a';
    ctx.font = '700 6px "Barlow Condensed",Arial Narrow,sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(String(car.number), 0, L * 0.315);

    // rain light
    ctx.fillStyle = brakingOverride ? '#ff3b2f' : '#5c0a05';
    ctx.beginPath(); ctx.arc(0, -L * 0.475, 1.7, 0, Math.PI * 2); ctx.fill();
    if (brakingOverride) {
      ctx.fillStyle = 'rgba(255,45,32,.22)';
      ctx.beginPath(); ctx.arc(0, -L * 0.475, 4.5, 0, Math.PI * 2); ctx.fill();
    }

    // crash scuffs
    if (car.retired) {
      ctx.fillStyle = 'rgba(15,15,15,.4)';
      ctx.beginPath(); ctx.arc(-3, -4, 5, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,.14)';
      ctx.lineWidth = 0.8;
      ctx.beginPath(); ctx.moveTo(-7, 8); ctx.lineTo(6, -12); ctx.stroke();
    }

    ctx.restore();
  }

  // pre-rendered car sprites: one drawImage per car per frame
  const CAR_BOX = 80;       // world units
  const CAR_PX = 320;       // sprite texture size
  const CAR_SPRITES = (TW.CAR_SPRITES = {});

  TW.buildCarSprites = function () {
    TW.CARS.forEach((def, i) => {
      const c = document.createElement('canvas');
      c.width = c.height = CAR_PX;
      const x = c.getContext('2d');
      const s = CAR_PX / CAR_BOX;
      x.translate(CAR_PX / 2, CAR_PX / 2);
      x.scale(s, s);
      drawCarArt(x, { def, number: i + 1, angle: 0, spinAngle: 0, retired: false }, false);
      CAR_SPRITES[def.id] = c;
    });
  };

  TW.drawCar = function (ctx, car) {
    const sprite = CAR_SPRITES[car.def.id];
    if (!sprite) return;
    const angle = (car.angle || 0) - Math.PI / 2 + (car.spinAngle || 0);
    ctx.save();
    ctx.translate(car.x, car.y);
    ctx.rotate(angle);
    ctx.drawImage(sprite, -CAR_BOX / 2, -CAR_BOX / 2, CAR_BOX, CAR_BOX);
    if (car.braking && !car.retired) {
      ctx.fillStyle = 'rgba(255,60,45,.95)';
      ctx.beginPath(); ctx.arc(0, -58 * 0.475, 1.9, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,45,32,.2)';
      ctx.beginPath(); ctx.arc(0, -58 * 0.475, 5, 0, Math.PI * 2); ctx.fill();
    }
    if (car.retired) {
      ctx.fillStyle = 'rgba(10,10,10,.45)';
      ctx.beginPath(); ctx.arc(-3, -4, 5.5, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  };

  // ============================================================
  // particles
  // ============================================================
  TW.Particles = class {
    constructor() { this.list = []; }
    clear() { this.list.length = 0; }
    add(p) { if (this.list.length < 420) this.list.push(p); }

    spawnCrash(x, y, color) {
      for (let i = 0; i < 22; i++) {
        const a = Math.random() * Math.PI * 2, sp = TW.rand(8, 60);
        this.add({
          type: 'smoke', x: x + TW.rand(-8, 8), y: y + TW.rand(-8, 8),
          vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
          life: TW.rand(1.2, 3.2), max: 3.2, size: TW.rand(7, 16), grow: TW.rand(10, 22),
          col: i % 4 === 0 ? 'rgba(70,70,74,' : 'rgba(150,150,155,', alpha: TW.rand(.35, .7),
        });
      }
      for (let i = 0; i < 20; i++) {
        const a = Math.random() * Math.PI * 2, sp = TW.rand(60, 230);
        this.add({
          type: 'spark', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
          life: TW.rand(.25, .85), max: .85, size: TW.rand(.8, 2.1),
          col: Math.random() > 0.4 ? '#ffc061' : '#ff5a3c',
        });
      }
      for (let i = 0; i < 14; i++) {
        const a = Math.random() * Math.PI * 2, sp = TW.rand(30, 140);
        this.add({
          type: 'debris', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
          life: TW.rand(.9, 2.2), max: 2.2, size: TW.rand(1.8, 4.6),
          rot: Math.random() * 6, vr: TW.rand(-8, 8),
          col: Math.random() > 0.5 ? color : '#15171b',
        });
      }
    }

    spawnSmoke(x, y) {
      this.add({
        type: 'smoke', x: x + TW.rand(-6, 6), y: y + TW.rand(-6, 6),
        vx: TW.rand(-9, 9), vy: TW.rand(-14, -3),
        life: TW.rand(.8, 1.8), max: 1.8, size: TW.rand(6, 12), grow: TW.rand(10, 18),
        col: 'rgba(165,165,170,', alpha: TW.rand(.2, .42),
      });
    }

    spawnDust(x, y) {
      this.add({
        type: 'smoke', x, y, vx: TW.rand(-18, 18), vy: TW.rand(-18, 18),
        life: TW.rand(.5, 1.2), max: 1.2, size: TW.rand(4, 9), grow: TW.rand(8, 16),
        col: 'rgba(160,142,112,', alpha: TW.rand(.2, .38),
      });
    }

    spawnConfetti(x, y, color) {
      for (let i = 0; i < 4; i++) {
        const a = Math.random() * Math.PI * 2, sp = TW.rand(20, 90);
        this.add({
          type: 'debris', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
          life: TW.rand(1.2, 2.4), max: 2.4, size: TW.rand(1.5, 3.5),
          rot: Math.random() * 6, vr: TW.rand(-10, 10), col: color,
        });
      }
    }

    update(dt) {
      for (let i = this.list.length - 1; i >= 0; i--) {
        const p = this.list[i];
        p.life -= dt;
        if (p.life <= 0) { this.list.splice(i, 1); continue; }
        p.x += p.vx * dt; p.y += p.vy * dt;
        p.vx *= 1 - 2.1 * dt; p.vy *= 1 - 2.1 * dt;
        if (p.type === 'smoke') { p.size += p.grow * dt; p.vy -= 3 * dt; }
        if (p.type === 'spark') { p.vx *= 1 - 3.5 * dt; p.vy *= 1 - 3.5 * dt; }
        if (p.type === 'debris') p.rot += p.vr * dt;
      }
    }

    draw(ctx) {
      for (const p of this.list) {
        const t = TW.clamp(p.life / p.max, 0, 1);
        if (p.type === 'smoke') {
          ctx.fillStyle = p.col + (p.alpha * t) + ')';
          ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill();
        } else if (p.type === 'spark') {
          ctx.strokeStyle = p.col;
          ctx.globalAlpha = t;
          ctx.lineWidth = p.size;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x - p.vx * 0.035, p.y - p.vy * 0.035);
          ctx.stroke();
          ctx.globalAlpha = 1;
        } else if (p.type === 'debris') {
          ctx.save();
          ctx.translate(p.x, p.y); ctx.rotate(p.rot);
          ctx.globalAlpha = t;
          ctx.fillStyle = p.col;
          ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.7);
          ctx.restore();
        }
      }
      ctx.globalAlpha = 1;
    }
  };

  // ============================================================
  // minimap
  // ============================================================
  TW.buildMinimap = function (geo) {
    const size = 240, pad = 26;
    let minX = 1e9, minY = 1e9, maxX = -1e9, maxY = -1e9;
    for (const p of geo.pts) {
      if (p.x < minX) minX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.x > maxX) maxX = p.x;
      if (p.y > maxY) maxY = p.y;
    }
    const w = maxX - minX, h = maxY - minY;
    const scale = Math.min((size - pad * 2) / w, (size - pad * 2) / h);
    const ox = (size - w * scale) / 2 - minX * scale;
    const oy = (size - h * scale) / 2 - minY * scale;

    const c = document.createElement('canvas');
    c.width = c.height = size;
    const ctx = c.getContext('2d');
    const path = new Path2D();
    geo.pts.forEach((p, i) => {
      const x = p.x * scale + ox, y = p.y * scale + oy;
      if (i === 0) path.moveTo(x, y); else path.lineTo(x, y);
    });
    path.closePath();
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(0,0,0,.55)'; ctx.lineWidth = 13; ctx.stroke(path);
    ctx.strokeStyle = 'rgba(255,255,255,.16)'; ctx.lineWidth = 9; ctx.stroke(path);
    ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 3.2; ctx.stroke(path);

    // start tick
    const s = geo.pts[0];
    ctx.fillStyle = '#ff2d20';
    ctx.beginPath(); ctx.arc(s.x * scale + ox, s.y * scale + oy, 4, 0, Math.PI * 2); ctx.fill();

    return { canvas: c, scale, ox, oy, size };
  };

  TW.paintMinimap = function (ctx, mini, cars) {
    const size = mini.size;
    ctx.clearRect(0, 0, size, size);
    ctx.drawImage(mini.canvas, 0, 0);
    const ordered = cars.slice().sort((a, b) => (a.retired ? 1 : 0) - (b.retired ? 1 : 0));
    for (const car of ordered) {
      const x = car.x * mini.scale + mini.ox;
      const y = car.y * mini.scale + mini.oy;
      if (car.retired) {
        ctx.strokeStyle = '#ff5a4e'; ctx.lineWidth = 2.4;
        ctx.beginPath(); ctx.moveTo(x - 3, y - 3); ctx.lineTo(x + 3, y + 3);
        ctx.moveTo(x + 3, y - 3); ctx.lineTo(x - 3, y + 3); ctx.stroke();
      } else {
        ctx.fillStyle = car.def.color;
        ctx.beginPath(); ctx.arc(x, y, car.isLeader ? 4.4 : 3.2, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = 'rgba(0,0,0,.65)'; ctx.lineWidth = 1.2; ctx.stroke();
        if (car.isLeader) {
          ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.3;
          ctx.beginPath(); ctx.arc(x, y, 6.4, 0, Math.PI * 2); ctx.stroke();
        }
      }
    }
  };
})();
