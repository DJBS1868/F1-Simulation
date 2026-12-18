/* ============================================================
   TWELVE — circuit geometry, static scenery, track painting
   ============================================================ */
(function () {
  'use strict';
  const TW = window.TW;
  const WORLD = (TW.WORLD = 2700);
  const SCALE = 2.36; // normalised 0..1000 -> world units
  const OFFSET = (WORLD - 1000 * SCALE) / 2; // keeps room around the circuit for scenery
  const LAP_TARGET = 68; // seconds of simulation for a clean lap

  function catmull(p0, p1, p2, p3, t) {
    const t2 = t * t, t3 = t2 * t;
    return {
      x: 0.5 * ((2 * p1.x) + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
      y: 0.5 * ((2 * p1.y) + (-p0.y + p2.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3),
    };
  }

  function makePath(points, close = true) {
    const p = new Path2D();
    if (!points.length) return p;
    p.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length; i++) p.lineTo(points[i].x, points[i].y);
    if (close) p.closePath();
    return p;
  }

  function offsetPoints(pts, normals, amount) {
    return pts.map((p, i) => ({ x: p.x + normals[i].x * amount, y: p.y + normals[i].y * amount }));
  }

  TW.buildGeometry = function (track) {
    const pal = TW.PALETTES[track.id] || TW.PALETTES.silverstone;
    const width = track.width;
    const ctrl = track.points.map(([x, y]) => ({ x: x * SCALE + OFFSET, y: y * SCALE + OFFSET }));
    const n = ctrl.length;

    // dense spline
    const dense = [];
    const sub = 5;
    for (let i = 0; i < n; i++) {
      const p0 = ctrl[(i - 1 + n) % n], p1 = ctrl[i], p2 = ctrl[(i + 1) % n], p3 = ctrl[(i + 2) % n];
      for (let j = 0; j < sub; j++) dense.push(catmull(p0, p1, p2, p3, j / sub));
    }

    // arc length resample
    const cum = [0];
    for (let i = 1; i < dense.length; i++) cum.push(cum[i - 1] + TW.dist(dense[i - 1].x, dense[i - 1].y, dense[i].x, dense[i].y));
    const total = cum[cum.length - 1];
    const step = 5.5;
    const N = Math.max(120, Math.round(total / step));
    const realStep = total / N;
    const pts = [];
    let seg = 0;
    for (let k = 0; k < N; k++) {
      const d = k * realStep;
      while (seg < dense.length - 2 && cum[seg + 1] < d) seg++;
      const den = cum[seg + 1] - cum[seg] || 1;
      const t = (d - cum[seg]) / den;
      pts.push({
        x: TW.lerp(dense[seg].x, dense[seg + 1].x, t),
        y: TW.lerp(dense[seg].y, dense[seg + 1].y, t),
      });
    }

    // tangents / normals
    const tangents = [], normals = [], angles = [];
    for (let i = 0; i < N; i++) {
      const a = pts[(i - 1 + N) % N], b = pts[(i + 1) % N];
      let tx = b.x - a.x, ty = b.y - a.y;
      const l = Math.hypot(tx, ty) || 1;
      tx /= l; ty /= l;
      tangents.push({ x: tx, y: ty });
      normals.push({ x: -ty, y: tx });
      angles.push(Math.atan2(ty, tx));
    }

    // curvature
    const raw = new Array(N).fill(0);
    const w = 6;
    for (let i = 0; i < N; i++) {
      const a = angles[(i - w + N) % N], b = angles[(i + w) % N];
      let d = b - a;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      raw[i] = d / (w * 2 * realStep);
    }
    const kappa = new Array(N).fill(0);
    for (let i = 0; i < N; i++) {
      let s = 0;
      for (let j = -4; j <= 4; j++) s += raw[(i + j + N) % N];
      kappa[i] = s / 9;
    }

    // speed factor: v = sqrt(aLat * R), normalised against a top speed
    const cornerFactor = new Array(N);
    for (let i = 0; i < N; i++) {
      const R = 1 / Math.max(Math.abs(kappa[i]), 0.00001);
      const v = Math.sqrt(32 * R);
      cornerFactor[i] = TW.clamp(v / 96, 0.33, 1);
    }
    // brake a little before the apex
    const look = new Array(N);
    for (let i = 0; i < N; i++) {
      let m = 1;
      for (let j = 0; j < 13; j++) m = Math.min(m, cornerFactor[(i + j) % N]);
      look[i] = m;
    }
    const speedFactor = new Array(N);
    for (let i = 0; i < N; i++) {
      let s = 0;
      for (let j = -3; j <= 3; j++) s += look[(i + j + N) % N];
      speedFactor[i] = s / 7;
    }
    const avgFactor = speedFactor.reduce((a, b) => a + b, 0) / N;
    const baseSpeed = total / LAP_TARGET / Math.max(avgFactor, 0.3);

    // racing line offset (slight inside line)
    const racing = new Array(N);
    for (let i = 0; i < N; i++) {
      racing[i] = Math.sign(kappa[i]) * Math.min(1, Math.abs(kappa[i]) * 210) * width * 0.17;
    }
    const racingPts = pts.map((p, i) => ({ x: p.x + normals[i].x * racing[i], y: p.y + normals[i].y * racing[i] }));
    const racingPath = makePath(racingPts);

    // edges + curbs
    const leftPts = offsetPoints(pts, normals, width / 2 + 1.4);
    const rightPts = offsetPoints(pts, normals, -width / 2 - 1.4);
    const leftEdge = makePath(leftPts);
    const rightEdge = makePath(rightPts);

    const curbPaths = [];
    for (const side of [1, -1]) {
      const edge = offsetPoints(pts, normals, side * (width / 2 + 3.2));
      let chunk = [];
      let gap = 99;
      for (let i = 0; i < N; i++) {
        const corner = Math.abs(kappa[i]) > 0.0019;
        if (corner) {
          if (!chunk.length) {
            for (let k = 5; k >= 1; k--) chunk.push(edge[(i - k + N) % N]);
          }
          chunk.push(edge[i]);
          gap = 0;
        } else if (chunk.length) {
          gap++;
          if (gap > 5) {
            chunk.push(edge[i]);
            curbPaths.push(makePath(chunk, false));
            chunk = [];
            gap = 99;
          }
        }
      }
      if (chunk.length > 2) curbPaths.push(makePath(chunk, false));
    }

    // corners
    const cornerApex = (track.cornerFracs || []).map((frac, idx) => {
      let best = Math.round(frac * N), bestK = -1;
      const center = best;
      for (let d = -70; d <= 70; d++) {
        const i = (center + d + N) % N;
        if (Math.abs(kappa[i]) > bestK) { bestK = Math.abs(kappa[i]); best = i; }
      }
      return { name: (track.cornerNames || [])[idx] || `T${idx + 1}`, frac, index: best, kappa: kappa[best] };
    });

    const centroid = pts.reduce((a, p) => ({ x: a.x + p.x / N, y: a.y + p.y / N }), { x: 0, y: 0 });

    const geo = {
      track, pal, N, width, pts, tangents, normals, angles, kappa, speedFactor,
      baseSpeed, avgFactor, total, step: realStep, racing, racingPath,
      leftEdge, rightEdge, curbPaths, cornerApex, centroid,
      path: makePath(pts),
      start: pts[0], startTangent: tangents[0], startNormal: normals[0],
    };
    return geo;
  };

  // sample a point at lap fraction u (wrap allowed)
  TW.sampleAt = function (geo, u) {
    const N = geo.N;
    const f = TW.mod(u, 1) * N;
    const i = Math.floor(f) % N;
    const j = (i + 1) % N;
    const t = f - Math.floor(f);
    const a = geo.pts[i], b = geo.pts[j];
    const an = geo.normals[i], bn = geo.normals[j];
    const tx = TW.lerp(geo.tangents[i].x, geo.tangents[j].x, t);
    const ty = TW.lerp(geo.tangents[i].y, geo.tangents[j].y, t);
    const tl = Math.hypot(tx, ty) || 1;
    return {
      x: TW.lerp(a.x, b.x, t),
      y: TW.lerp(a.y, b.y, t),
      tx: tx / tl, ty: ty / tl,
      nx: TW.lerp(an.x, bn.x, t), ny: TW.lerp(an.y, bn.y, t),
      angle: Math.atan2(ty / tl, tx / tl),
      index: i,
      racing: TW.lerp(geo.racing[i], geo.racing[j], t),
    };
  };

  TW.distToTrack = function (geo, x, y, stride = 4) {
    let best = 1e12;
    for (let i = 0; i < geo.N; i += stride) {
      const a = geo.pts[i], b = geo.pts[(i + stride) % geo.N];
      const d = TW.pointSegDist(x, y, a.x, a.y, b.x, b.y);
      if (d < best) best = d;
    }
    return best;
  };

  // ============================================================
  // static scenery
  // ============================================================
  function drawTree(ctx, x, y, r, rng, cols) {
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,.24)';
    ctx.beginPath(); ctx.ellipse(x + r * 0.35, y + r * 0.42, r * 1.02, r * 0.9, 0, 0, Math.PI * 2); ctx.fill();
    const col = cols[Math.floor(rng() * cols.length)];
    ctx.fillStyle = col;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = TW.shade(col, 18);
    ctx.beginPath(); ctx.arc(x - r * 0.25, y - r * 0.3, r * 0.62, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = TW.shade(col, -16);
    ctx.beginPath(); ctx.arc(x + r * 0.32, y + r * 0.25, r * 0.5, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  function drawGrandstand(ctx, x, y, angle, len, depth, roof) {
    ctx.save();
    ctx.translate(x, y); ctx.rotate(angle);
    ctx.fillStyle = 'rgba(0,0,0,.38)';
    TW.roundRect(ctx, -len / 2 + 7, -depth / 2 + 8, len, depth, 4); ctx.fill();
    ctx.fillStyle = '#181a1e';
    TW.roundRect(ctx, -len / 2, -depth / 2, len, depth, 3); ctx.fill();
    const bands = 5;
    for (let i = 0; i < bands; i++) {
      ctx.fillStyle = i % 2 ? 'rgba(255,255,255,.34)' : TW.rgba(roof, 0.75);
      ctx.fillRect(-len / 2 + 2, -depth / 2 + 2 + i * (depth - 4) / bands, len - 4, (depth - 4) / bands - 1);
    }
    ctx.strokeStyle = 'rgba(255,255,255,.4)'; ctx.lineWidth = 1.3;
    ctx.strokeRect(-len / 2, -depth / 2, len, depth);
    // crowd specks
    for (let i = 0; i < 46; i++) {
      ctx.fillStyle = i % 3 ? 'rgba(255,255,255,.55)' : 'rgba(255,210,120,.7)';
      ctx.fillRect(-len / 2 + 5 + (i * 37 % (len - 10)), -depth / 2 + 3 + (i * 13 % (depth - 6)), 1.4, 1.4);
    }
    ctx.restore();
  }

  function drawBoard(ctx, x, y, angle, text, color) {
    ctx.save();
    ctx.translate(x, y); ctx.rotate(angle);
    ctx.fillStyle = 'rgba(0,0,0,.35)';
    ctx.fillRect(-24, -6, 50, 14);
    ctx.fillStyle = color;
    ctx.fillRect(-25, -7, 50, 14);
    ctx.fillStyle = 'rgba(255,255,255,.92)';
    ctx.font = '700 7px "Barlow Condensed",Arial Narrow,sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(text, 0, 0);
    ctx.restore();
  }

  function buildGround(track, geo) {
    const pal = geo.pal;
    const c = document.createElement('canvas');
    c.width = c.height = WORLD;
    const ctx = c.getContext('2d');
    const rng = TW.mulberry32(TW.hashStr(track.id + 'ground'));
    const width = geo.width;

    // base
    const grad = ctx.createRadialGradient(WORLD * 0.48, WORLD * 0.42, 80, WORLD * 0.5, WORLD * 0.5, WORLD * 0.78);
    grad.addColorStop(0, pal.ground2);
    grad.addColorStop(1, pal.ground);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, WORLD, WORLD);

    // mowing stripes
    ctx.save();
    ctx.translate(WORLD / 2, WORLD / 2);
    ctx.rotate(-0.38);
    ctx.globalAlpha = pal.stripeAlpha;
    for (let i = -WORLD; i < WORLD; i += 86) {
      ctx.fillStyle = i % 172 === 0 ? pal.stripe : pal.ground2;
      ctx.fillRect(i, -WORLD, 43, WORLD * 2);
    }
    ctx.restore();

    // speckle
    ctx.globalAlpha = 0.22;
    for (let i = 0; i < 1900; i++) {
      const x = rng() * WORLD, y = rng() * WORLD;
      ctx.fillStyle = rng() > 0.5 ? 'rgba(255,255,255,.12)' : 'rgba(0,0,0,.2)';
      ctx.fillRect(x, y, 1.6, 1.6);
    }
    ctx.globalAlpha = 1;

    // water for Monaco: pick the emptiest corner
    let water = null;
    if (pal.water) {
      const corners = [
        { x: 0, y: 0, sx: 1, sy: 1 }, { x: WORLD, y: 0, sx: -1, sy: 1 },
        { x: 0, y: WORLD, sx: 1, sy: -1 }, { x: WORLD, y: WORLD, sx: -1, sy: -1 },
      ];
      let best = null, bestD = -1;
      for (const c0 of corners) {
        const d = TW.distToTrack(geo, c0.x + c0.sx * 220, c0.y + c0.sy * 220, 3);
        if (d > bestD) { bestD = d; best = c0; }
      }
      if (bestD > 120) {
        const w = 640, h = 520;
        const x = best.sx > 0 ? 0 : WORLD - w;
        const y = best.sy > 0 ? 0 : WORLD - h;
        const wg = ctx.createLinearGradient(x, y, x + w * 0.7, y + h);
        wg.addColorStop(0, '#28637a'); wg.addColorStop(0.55, '#1d536a'); wg.addColorStop(1, '#164455');
        ctx.fillStyle = wg;
        TW.roundRect(ctx, x, y, w, h, 60); ctx.fill();
        ctx.strokeStyle = 'rgba(190,235,245,.14)'; ctx.lineWidth = 2;
        for (let i = 0; i < 14; i++) {
          ctx.beginPath();
          const yy = y + 30 + rng() * (h - 60);
          ctx.moveTo(x + 30 + rng() * 120, yy);
          ctx.quadraticCurveTo(x + w * 0.45, yy + 8, x + w - 40 - rng() * 100, yy);
          ctx.stroke();
        }
        // yachts
        for (let i = 0; i < 3; i++) {
          const bx = x + 90 + rng() * (w - 200), by = y + 80 + rng() * (h - 160);
          ctx.save(); ctx.translate(bx, by); ctx.rotate((rng() - 0.5) * 0.6);
          ctx.fillStyle = '#f4f6f8'; TW.roundRect(ctx, -26, -6, 52, 12, 5); ctx.fill();
          ctx.fillStyle = '#d8dde3'; ctx.fillRect(-14, -10, 24, 5);
          ctx.restore();
        }
        water = { x, y, w, h };
      }
    }

    // gravel traps on the outside of corners
    // (+n * sign(kappa) points toward the inside of a corner, so outside is -n * sign(kappa))
    for (const apex of geo.cornerApex) {
      const p = geo.pts[apex.index];
      const n = geo.normals[apex.index];
      const t = geo.tangents[apex.index];
      const side = Math.sign(apex.kappa) || 1;
      const ox = -n.x * side, oy = -n.y * side;
      const rad = 36 + rng() * 20;
      const cx = p.x + ox * (width * 0.86 + rad * 1.15);
      const cy = p.y + oy * (width * 0.86 + rad * 1.15);
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(Math.atan2(n.y, n.x) + (rng() - 0.5) * 0.4);
      ctx.fillStyle = pal.gravel;
      ctx.globalAlpha = 0.92;
      ctx.beginPath();
      for (let i = 0; i < 11; i++) {
        const a = (i / 11) * Math.PI * 2;
        const rr = rad * (0.78 + rng() * 0.34);
        const px = Math.cos(a) * rr * 1.5, py = Math.sin(a) * rr * 0.8;
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath(); ctx.fill();
      ctx.globalAlpha = 1;
      ctx.strokeStyle = 'rgba(255,255,255,.18)'; ctx.lineWidth = 2; ctx.stroke();
      ctx.restore();

      // tyre wall blocks along the outer edge of the trap
      for (let i = -3; i <= 3; i++) {
        const bx = cx + ox * (rad * 1.55) + t.x * i * 13;
        const by = cy + oy * (rad * 1.55) + t.y * i * 13;
        if (TW.distToTrack(geo, bx, by, 4) < width * 0.56) continue;
        ctx.save();
        ctx.translate(bx, by); ctx.rotate(Math.atan2(t.y, t.x));
        ctx.fillStyle = i % 2 ? '#e8e9eb' : '#c8231a';
        ctx.fillRect(-6.5, -4, 13, 8);
        ctx.fillStyle = 'rgba(0,0,0,.25)';
        ctx.fillRect(-6.5, 2.5, 13, 1.5);
        ctx.restore();
      }
    }

    // trees / buildings
    const isCity = pal.city;
    const placed = [];
    const inWater = (x, y) => water && x > water.x - 20 && x < water.x + water.w + 20 && y > water.y - 20 && y < water.y + water.h + 20;
    let attempts = 0;
    const target = isCity ? 170 : pal.trees;
    while (placed.length < target && attempts < 2600) {
      attempts++;
      const x = 40 + rng() * (WORLD - 80);
      const y = 40 + rng() * (WORLD - 80);
      if (inWater(x, y)) continue;
      const d = TW.distToTrack(geo, x, y, 5);
      if (d < width * 1.55 + 28) continue;
      if (isCity) {
        const bw = 34 + rng() * 84, bh = 28 + rng() * 72;
        const ang = Math.round(rng() * 4) * (Math.PI / 2) + (rng() - 0.5) * 0.14;
        if (d < width * 1.7 + Math.max(bw, bh) * 0.55) continue;
        const col = ['#6d6a63', '#7d7a72', '#5f5c56', '#88847a'][Math.floor(rng() * 4)];
        ctx.save();
        ctx.translate(x, y); ctx.rotate(ang);
        ctx.fillStyle = 'rgba(0,0,0,.36)';
        TW.roundRect(ctx, -bw / 2 + 7, -bh / 2 + 9, bw, bh, 2); ctx.fill();
        ctx.fillStyle = col;
        TW.roundRect(ctx, -bw / 2, -bh / 2, bw, bh, 2); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,.14)';
        ctx.fillRect(-bw / 2 + 3, -bh / 2 + 3, bw - 6, 3);
        ctx.fillStyle = 'rgba(20,25,30,.55)';
        const cols = Math.max(2, Math.floor(bw / 13)), rows = Math.max(2, Math.floor(bh / 13));
        for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
          if (rng() > 0.25) ctx.fillRect(-bw / 2 + 6 + i * (bw - 12) / cols, -bh / 2 + 7 + j * (bh - 12) / rows, 4, 4);
        }
        ctx.restore();
        placed.push([x, y]);
      } else {
        const r = 10 + rng() * 15;
        drawTree(ctx, x, y, r, rng, pal.treeCol);
        placed.push([x, y]);
      }
    }

    // helpers to keep scenery off the racing surface
    const clearOfTrack = (x, y, len, ang, minDist) => {
      for (const off of [-len / 2, 0, len / 2]) {
        const px = x + Math.cos(ang) * off, py = y + Math.sin(ang) * off;
        if (TW.distToTrack(geo, px, py, 4) < minDist) return false;
      }
      return true;
    };

    // grandstands — always on the outside of the circuit
    const start = geo.pts[0], st = geo.tangents[0], sn = geo.normals[0];
    const outSign = (sn.x * (start.x - geo.centroid.x) + sn.y * (start.y - geo.centroid.y)) >= 0 ? 1 : -1;
    const standAngle = Math.atan2(st.y, st.x);
    const mainX = start.x + sn.x * outSign * width * 2.45 + st.x * 24;
    const mainY = start.y + sn.y * outSign * width * 2.45 + st.y * 24;
    if (clearOfTrack(mainX, mainY, 230, standAngle, width * 1.9)) {
      drawGrandstand(ctx, mainX, mainY, standAngle, 230, 48, pal.stand);
    }
    for (const frac of [0.155, 0.435, 0.685]) {
      const idx = Math.round(frac * geo.N);
      const apex = geo.cornerApex.reduce((best, a) => Math.abs(a.frac - frac) < Math.abs(best.frac - frac) ? a : best, geo.cornerApex[0] || { frac: 0, index: idx, kappa: 0 });
      const p = geo.pts[apex.index], n = geo.normals[apex.index], t = geo.tangents[apex.index];
      const side = Math.sign(apex.kappa) || 1;
      const gx = p.x - n.x * side * width * 2.45, gy = p.y - n.y * side * width * 2.45;
      const ang = Math.atan2(t.y, t.x);
      if (clearOfTrack(gx, gy, 130, ang, width * 1.95)) drawGrandstand(ctx, gx, gy, ang, 130, 38, pal.stand);
    }

    // advertising boards on the outside of alternate corners
    const boards = ['P1', 'TWELVE', 'GRID', 'OMG', 'LIGHTS OUT', 'SECTOR 1'];
    for (let i = 0; i < geo.cornerApex.length; i += 2) {
      const apex = geo.cornerApex[i];
      const p = geo.pts[apex.index], n = geo.normals[apex.index], t = geo.tangents[apex.index];
      const side = Math.sign(apex.kappa) || 1;
      const bx = p.x - n.x * side * width * 1.62 - t.x * 26;
      const by = p.y - n.y * side * width * 1.62 - t.y * 26;
      if (TW.distToTrack(geo, bx, by, 5) < width * 1.2) continue;
      drawBoard(ctx, bx, by, Math.atan2(t.y, t.x), boards[i % boards.length], i % 2 ? '#1f6fa8' : pal.board);
    }

    // marshal posts on the outside of corners
    for (let i = 0; i < geo.cornerApex.length; i += 3) {
      const apex = geo.cornerApex[i];
      const p = geo.pts[apex.index], n = geo.normals[apex.index];
      const side = Math.sign(apex.kappa) || 1;
      const x = p.x - n.x * side * (width * 1.38), y = p.y - n.y * side * (width * 1.38);
      if (TW.distToTrack(geo, x, y, 4) < width * 1.05) continue;
      ctx.save();
      ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.beginPath(); ctx.arc(x + 3, y + 3, 5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#f0f2f4'; ctx.beginPath(); ctx.arc(x, y, 4.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#e10600'; ctx.fillRect(x - 4.5, y - 1.2, 9, 2.4);
      ctx.restore();
    }

    return c;
  }
  TW.buildGround = buildGround;

  // ============================================================
  // track painting (vector, redrawn each frame for crispness)
  // ============================================================
  TW.drawTrack = function (ctx, geo) {
    const pal = geo.pal;
    const width = geo.width;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    // drop shadow
    ctx.save();
    ctx.translate(8, 11);
    ctx.strokeStyle = 'rgba(0,0,0,.42)';
    ctx.lineWidth = width + 22;
    ctx.stroke(geo.path);
    ctx.restore();

    // runoff ring
    ctx.strokeStyle = pal.runoff;
    ctx.lineWidth = width + 68;
    ctx.stroke(geo.path);
    ctx.strokeStyle = pal.runoff2;
    ctx.lineWidth = width + 46;
    ctx.stroke(geo.path);

    // outer white boundary
    ctx.strokeStyle = 'rgba(255,255,255,.16)';
    ctx.lineWidth = width + 7;
    ctx.stroke(geo.path);

    // asphalt
    ctx.strokeStyle = pal.asphalt;
    ctx.lineWidth = width;
    ctx.stroke(geo.path);
    ctx.strokeStyle = 'rgba(255,255,255,.045)';
    ctx.lineWidth = width * 0.64;
    ctx.stroke(geo.path);

    // rubbered-in racing line
    ctx.strokeStyle = 'rgba(0,0,0,.17)';
    ctx.lineWidth = width * 0.09;
    ctx.stroke(geo.racingPath);

    // curbs
    for (const p of geo.curbPaths) {
      ctx.strokeStyle = 'rgba(245,246,248,.95)';
      ctx.lineWidth = 9;
      ctx.stroke(p);
      ctx.save();
      ctx.setLineDash([13, 13]);
      ctx.strokeStyle = pal.curb;
      ctx.lineWidth = 9;
      ctx.stroke(p);
      ctx.restore();
    }

    // white edge lines
    ctx.strokeStyle = 'rgba(248,249,251,.88)';
    ctx.lineWidth = 3.4;
    ctx.stroke(geo.leftEdge);
    ctx.stroke(geo.rightEdge);

    // sector lines
    for (const frac of [1 / 3, 2 / 3]) {
      const s = TW.sampleAt(geo, frac);
      ctx.save();
      ctx.translate(s.x, s.y); ctx.rotate(s.angle);
      ctx.fillStyle = 'rgba(255,211,77,.55)';
      ctx.fillRect(-1.2, -width / 2, 2.4, width);
      ctx.restore();
    }

    TW.drawStartGrid(ctx, geo);
    TW.drawPitLane(ctx, geo);
  };

  TW.drawStartGrid = function (ctx, geo) {
    const width = geo.width;
    const p = geo.pts[0], t = geo.tangents[0];
    const ang = Math.atan2(t.y, t.x);
    const cols = 12, sq = width / cols;

    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(ang);
    for (let r = 0; r < 2; r++) {
      for (let c = 0; c < cols; c++) {
        ctx.fillStyle = (r + c) % 2 ? '#f4f5f7' : '#17191d';
        ctx.fillRect(-sq + r * sq, -width / 2 + c * sq, sq, sq);
      }
    }
    ctx.fillStyle = 'rgba(255,255,255,.75)';
    ctx.fillRect(-sq - 2.2, -width / 2, 1.6, width);
    ctx.restore();

    // grid boxes
    const carW = width * 0.22;
    for (let i = 0; i < 12; i++) {
      const row = Math.floor(i / 2), col = i % 2;
      const u = -(0.004 + row * 0.0125 + col * 0.0062);
      const s = TW.sampleAt(geo, u);
      const side = col ? 1 : -1;
      const gx = s.x + s.nx * side * carW;
      const gy = s.y + s.ny * side * carW;
      ctx.save();
      ctx.translate(gx, gy);
      ctx.rotate(s.angle);
      ctx.strokeStyle = 'rgba(255,255,255,.6)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(-11, -9); ctx.lineTo(13, -9);
      ctx.moveTo(13, -9); ctx.lineTo(13, 9);
      ctx.moveTo(13, 9); ctx.lineTo(-2, 9);
      ctx.stroke();
      ctx.restore();
    }
  };

  TW.drawPitLane = function (ctx, geo) {
    const width = geo.width;
    const p = geo.pts[0], t = geo.tangents[0], n = geo.normals[0];
    const outSign = (n.x * (p.x - geo.centroid.x) + n.y * (p.y - geo.centroid.y)) >= 0 ? 1 : -1;
    const off = outSign * width * 1.62;
    const laneW = width * 0.52;
    const ax = p.x + n.x * off, ay = p.y + n.y * off;

    // only run the pit lane along the part of the lap that is actually straight
    const straightReach = (dir, maxD) => {
      let reach = 0;
      for (let d = 12; d <= maxD; d += 12) {
        const s = TW.sampleAt(geo, dir * d / geo.total);
        const dx = s.x - p.x, dy = s.y - p.y;
        const along = (dx * t.x + dy * t.y) * dir;
        const lateral = Math.abs(dx * -t.y + dy * t.x);
        if (along < d * 0.88 || lateral > Math.max(13, width * 0.2)) break;
        reach = d;
      }
      return reach;
    };
    const back = straightReach(-1, 320), fwd = straightReach(1, 330);
    if (back + fwd < 110) return;

    ctx.save();
    ctx.lineCap = 'round';
    // pit lane surface
    ctx.strokeStyle = 'rgba(0,0,0,.32)';
    ctx.lineWidth = laneW + 8;
    ctx.beginPath(); ctx.moveTo(ax - t.x * back, ay - t.y * back); ctx.lineTo(ax + t.x * fwd, ay + t.y * fwd); ctx.stroke();
    ctx.strokeStyle = '#33363c';
    ctx.lineWidth = laneW;
    ctx.beginPath(); ctx.moveTo(ax - t.x * back, ay - t.y * back); ctx.lineTo(ax + t.x * fwd, ay + t.y * fwd); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,.22)';
    ctx.lineWidth = 1.6;
    for (const s of [-1, 1]) {
      const ox = n.x * s * laneW / 2, oy = n.y * s * laneW / 2;
      ctx.beginPath();
      ctx.moveTo(ax - t.x * (back - 8) + ox, ay - t.y * (back - 8) + oy);
      ctx.lineTo(ax + t.x * (fwd - 8) + ox, ay + t.y * (fwd - 8) + oy);
      ctx.stroke();
    }
    // pit wall
    ctx.strokeStyle = 'rgba(240,242,245,.7)';
    ctx.lineWidth = 3;
    const wallOff = -outSign * (laneW / 2 + 5);
    ctx.beginPath();
    ctx.moveTo(ax - t.x * (back - 14) + n.x * wallOff, ay - t.y * (back - 14) + n.y * wallOff);
    ctx.lineTo(ax + t.x * (fwd - 14) + n.x * wallOff, ay + t.y * (fwd - 14) + n.y * wallOff);
    ctx.stroke();

    // garages, squeezed into the available straight
    const inset = 24;
    const left = -Math.max(0, back - inset), right = Math.max(0, fwd - inset);
    const count = Math.max(1, Math.min(12, Math.floor((right - left) / 47) + 1));
    const span = (count - 1) * 47;
    const d0 = (left + right) / 2 - span / 2;
    const garageOff = Math.min(38, laneW * 0.5 + 22);
    for (let i = 0; i < count; i++) {
      const d = d0 + i * 47;
      const gx = ax + t.x * d + n.x * outSign * garageOff;
      const gy = ay + t.y * d + n.y * outSign * garageOff;
      const shorter = count < 8 ? 0.72 : 1;
      ctx.save();
      ctx.translate(gx, gy); ctx.rotate(Math.atan2(t.y, t.x)); ctx.scale(shorter, shorter);
      ctx.fillStyle = 'rgba(0,0,0,.4)';
      TW.roundRect(ctx, -21, -10, 46, 22, 2); ctx.fill();
      ctx.fillStyle = i % 2 ? '#202329' : '#282c33';
      TW.roundRect(ctx, -22, -11, 44, 22, 2); ctx.fill();
      ctx.fillStyle = TW.rgba(TW.CARS[i % 12].color, 0.82);
      ctx.fillRect(-22, -11, 44, 3.2);
      ctx.fillStyle = 'rgba(255,255,255,.16)';
      ctx.fillRect(-22, -7.8, 44, 1.2);
      ctx.restore();
    }

    // label
    ctx.save();
    const labelD = count > 1 ? d0 + span / 2 : (left + right) / 2;
    ctx.translate(ax + t.x * labelD + n.x * outSign * 2, ay + t.y * labelD + n.y * outSign * 2);
    ctx.rotate(Math.atan2(t.y, t.x));
    ctx.fillStyle = 'rgba(255,255,255,.42)';
    ctx.font = '700 10px "Barlow Condensed",Arial Narrow,sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('PIT LANE', 0, 0);
    ctx.restore();
    ctx.restore();
  };
})();
