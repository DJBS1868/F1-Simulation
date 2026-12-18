/* ============================================================
   TWELVE — race engine, camera, render loop
   ============================================================ */
(function () {
  'use strict';
  const TW = window.TW;
  const WORLD = TW.WORLD;

  const G = (TW.Game = {
    state: 'menu', paused: false, speed: 1, menuTime: 0,
    track: null, geo: null, ground: null, mini: null,
    cars: [], particles: null,
    cam: { x: 1350, y: 1350, viewH: 1800, scale: 0.45, shake: 0 },
    race: null, script: TW.makeScript('opener'), seq: 0,
    W: 390, H: 694, dpr: 1, canvas: null, ctx: null,
  });

  const canvas = (G.canvas = document.getElementById('scene'));
  const ctx = (G.ctx = canvas.getContext('2d'));
  const app = document.getElementById('app');
  const particles = (G.particles = new TW.Particles());

  // ------------------------------------------------------------
  // setup
  // ------------------------------------------------------------
  function resize() {
    const r = app.getBoundingClientRect();
    G.W = Math.max(1, r.width);
    G.H = Math.max(1, r.height);
    G.dpr = Math.min(2, window.devicePixelRatio || 1);
    app.classList.toggle('compact', G.H < 760);
    canvas.width = Math.round(G.W * G.dpr);
    canvas.height = Math.round(G.H * G.dpr);
    if (G.geo) {
      G.cam.scale = G.H / G.cam.viewH;
    }
  }

  function setupTrack(id) {
    G.track = window.TRACKS.find(t => t.id === id) || window.TRACKS[0];
    G.geo = TW.buildGeometry(G.track);
    G.ground = TW.buildGround(G.track, G.geo);
    // bake scenery + circuit into one static bitmap; only cars/particles are redrawn live
    const sc = document.createElement('canvas');
    sc.width = sc.height = WORLD;
    const sctx = sc.getContext('2d');
    sctx.drawImage(G.ground, 0, 0);
    TW.drawTrack(sctx, G.geo);
    G.scene = sc;
    G.mini = TW.buildMinimap(G.geo);
    setupRace();
    if (G.state === 'menu') resetMenuCamera();
  }

  function setupRace() {
    const geo = G.geo, width = geo.width;
    G.cars = TW.CARS.map((def, index) => {
      const row = Math.floor(def.grid / 2), col = def.grid % 2;
      const side = col ? 1 : -1;
      return {
        def, index, number: index + 1,
        progress: -(0.004 + row * 0.0125 + col * 0.0062),
        speed: 0,
        lat: side * width * 0.22,
        startLat: side * width * 0.22,
        x: 0, y: 0, angle: 0,
        spinAngle: 0, spinSpeed: 0, spinT: 0,
        crashT: 0, crashLat: 0, crashSide: 1, retiredTime: 0,
        retired: false, finished: false, finishTime: null,
        reaction: 0.1 + Math.random() * 0.45,
        overtakeT: 0, overtakeSide: 1,
        boost: 0, cut: 0, braking: false, sortCool: 0,
        isLeader: false,
      };
    });

    G.race = {
      time: 0, leaderProgress: 0, events: [], eventIndex: 0,
      yellow: 0, winner: null, winnerTime: 0, over: false,
      overtakes: 0, retirements: 0, lastAuto: 0, finishCount: 0,
    };

    const evs = (G.script.events || [])
      .filter(e => e && typeof e.at === 'number')
      .map(e => ({ ...e, at: TW.clamp(e.at, 0, 0.995) }))
      .sort((a, b) => a.at - b.at);
    G.race.events = evs;

    particles.clear();
    G.paused = false;
    updateVisuals(0);
    resetCameraToGrid();
    if (TW.UI && TW.UI.onRaceReady) TW.UI.onRaceReady();
  }

  function resetCameraToGrid() {
    if (!G.cars.length) return;
    let x = 0, y = 0;
    for (const c of G.cars) { x += c.x; y += c.y; }
    x /= G.cars.length; y /= G.cars.length;
    G.cam.x = x; G.cam.y = y;
    G.cam.viewH = 1220;
    G.cam.scale = G.H / G.cam.viewH;
    G.cam.shake = 0;
  }

  function resetMenuCamera() {
    const c = G.geo.centroid;
    G.cam.x = c.x; G.cam.y = c.y;
    G.cam.viewH = 2480;
    G.cam.scale = G.H / G.cam.viewH;
    G.cam.shake = 0;
  }

  // ------------------------------------------------------------
  // race start
  // ------------------------------------------------------------
  function wait(ms) { return new Promise(res => setTimeout(res, ms)); }

  async function beginRace() {
    const token = ++G.seq;
    setupRace();
    G.state = 'lights';
    G.paused = false;
    G.speed = 1;
    if (TW.UI) {
      TW.UI.hideMenu();
      TW.UI.hideResults();
      TW.UI.showRace();
      TW.UI.showLights(true);
      TW.UI.resetLights();
      TW.UI.setLightsCaption('GET READY', 'TWELVE MONTHS ON THE GRID');
      TW.UI.clearFeed();
      TW.UI.setPaused(false);
      TW.UI.setSpeed(1);
      TW.UI.updateTower(G.cars, G.race);
      TW.UI.updateLeader(G.cars);
    }
    TW.Sound.init();
    TW.Sound.engine(false);
    resetCameraToGrid();

    await wait(560);
    if (token !== G.seq) return;
    if (TW.UI) TW.UI.setLightsCaption('START SEQUENCE', 'FIVE LIGHTS');
    const pods = document.querySelectorAll('.pod');
    for (let i = 0; i < 5; i++) {
      await wait(660);
      if (token !== G.seq) return;
      if (pods[i]) pods[i].classList.add('lit');
      TW.Sound.beep(470 + i * 8, 0.09, 'square', 0.05);
    }
    await wait(850 + Math.random() * 650);
    if (token !== G.seq) return;
    pods.forEach(p => p.classList.remove('lit'));
    if (TW.UI) TW.UI.setLightsCaption('LIGHTS OUT', 'AND AWAY WE GO', true);

    G.race.time = 0;
    G.state = 'racing';
    G.cars.forEach(c => { c.reaction = 0.06 + Math.random() * 0.52; });
    TW.Sound.beep(880, 0.38, 'square', 0.07);
    TW.Sound.cheer();
    if (TW.UI) {
      TW.UI.banner('LIGHTS OUT', 'chequered', 1700);
      TW.UI.addFeed('THE SEASON IS GO — TWELVE MONTHS AWAY', '#ffffff', 'flag');
    }
    await wait(850);
    if (token !== G.seq) return;
    if (TW.UI) TW.UI.showLights(false);
  }

  function backToMenu() {
    G.seq++;
    G.state = 'menu';
    G.paused = false;
    G.race && (G.race.over = true);
    if (TW.UI) {
      TW.UI.hideRace();
      TW.UI.hideResults();
      TW.UI.showLights(false);
      TW.UI.showMenu();
    }
    TW.Sound.engine(false);
    setupRace();
    resetMenuCamera();
  }

  function togglePause() {
    if (G.state !== 'racing') return;
    G.paused = !G.paused;
    if (TW.UI) TW.UI.setPaused(G.paused);
  }

  function cycleSpeed() {
    const opts = [1, 2, 3];
    G.speed = opts[(opts.indexOf(G.speed) + 1) % opts.length];
    if (TW.UI) TW.UI.setSpeed(G.speed);
  }

  // ------------------------------------------------------------
  // simulation
  // ------------------------------------------------------------
  function update(dt) {
    if (G.state === 'menu') {
      G.menuTime += dt;
      updateCamera(dt);
      return;
    }
    if (G.state === 'racing' && !G.paused) {
      const sdt = dt * G.speed;
      // fixed-ish substeps keep the race on real time even at low frame rates
      const steps = Math.max(1, Math.ceil(sdt / 0.025));
      const h = sdt / steps;
      for (let i = 0; i < steps; i++) {
        if (G.state === 'racing') updateRace(h);
        particles.update(h);
      }
      updateVisuals(sdt);
      if (G.race) TW.Sound.engine(true, G.race.leaderSpeed || 0.5);
    } else {
      updateVisuals(dt);
      if (G.state === 'results') TW.Sound.engine(false);
    }
    updateCamera(dt);
    if (TW.UI) TW.UI.tick(dt);
  }

  function sortedRunning() {
    return G.cars.filter(c => !c.retired).sort((a, b) => b.progress - a.progress);
  }

  function updateRace(dt) {
    const race = G.race, geo = G.geo;
    race.time += dt;
    if (race.yellow > 0) race.yellow = Math.max(0, race.yellow - dt);

    const running = G.cars.filter(c => !c.retired);
    const leader = running.reduce((best, c) => (!best || c.progress > best.progress) ? c : best, null);
    race.leaderProgress = leader ? leader.progress : 0;
    race.leaderSpeed = leader ? leader.speed / Math.max(40, geo.baseSpeed) : 0;

    // scripted beats
    while (race.eventIndex < race.events.length && race.leaderProgress >= race.events[race.eventIndex].at) {
      const ev = race.events[race.eventIndex++];
      fireEvent(ev);
    }

    // final classification controller
    const active = G.cars.filter(c => !c.retired && !c.finished);
    const desiredIds = G.script.finishOrder.filter(id => active.some(c => c.def.id === id));
    const maxP = active.reduce((m, c) => Math.max(m, c.progress), -1);
    const ctrlT = TW.smoothstep(0.76, 0.9, race.leaderProgress);
    const mults = {};
    if (ctrlT > 0) {
      for (const c of G.cars) if (c.sortCool > 0) c.sortCool -= dt;
      for (const c of active) {
        const rank = desiredIds.indexOf(c.def.id);
        if (rank < 0) continue;
        const targetP = maxP - rank * 0.0035;
        mults[c.def.id] = 1 + TW.clamp((targetP - c.progress) * 14, -0.34, 0.34) * ctrlT;
      }
      // pairwise guarantee: whatever the traffic does, the scripted order holds
      const byId = {};
      for (const c of active) byId[c.def.id] = c;
      for (let k = 0; k < desiredIds.length - 1; k++) {
        const a = byId[desiredIds[k]], b = byId[desiredIds[k + 1]];
        if (!a || !b) continue;
        const inv = b.progress - a.progress; // > 0 = wrong way round
        if (inv <= -0.0009) continue;
        if (inv > 0 && inv < 0.0024 && ctrlT > 0.3 && a.sortCool <= 0 && b.sortCool <= 0) {
          // staged on-track pass
          a.progress = b.progress + 0.0013;
          a.overtakeT = 2.0; b.overtakeT = 1.7;
          const side = b.lat >= 0 ? -1 : 1;
          a.overtakeSide = side; b.overtakeSide = -side;
          a.boost = Math.max(a.boost, 0.12);
          b.cut = Math.max(b.cut, 0.1);
          a.sortCool = 1.6; b.sortCool = 1.6;
          race.overtakes++;
        } else {
          const push = (inv > 0.012 ? 0.2 : 0.12) * ctrlT;
          a.boost = Math.max(a.boost, push);
          b.cut = Math.max(b.cut, push * 0.9);
          a.sortCool = Math.max(a.sortCool, 0.25);
          b.sortCool = Math.max(b.sortCool, 0.25);
        }
      }
    }

    for (const car of G.cars) {
      if (car.retired) { updateCrashed(car, dt); continue; }
      if (car.finished) continue;

      if (car.spinT > 0) {
        car.spinT -= dt;
        car.spinAngle += car.spinSpeed * dt * Math.max(0, car.spinT / 1.5);
      } else {
        car.spinAngle *= Math.max(0, 1 - 6 * dt);
      }

      const u = TW.mod(car.progress, 1);
      const idx = Math.floor(u * geo.N) % geo.N;
      let target = geo.baseSpeed * geo.speedFactor[idx] * car.def.pace;

      if (race.time < car.reaction) target = 0;
      if (race.yellow > 0) target *= 0.88;
      target *= 1 + car.boost - car.cut;
      car.boost *= Math.max(0, 1 - 1.5 * dt);
      car.cut *= Math.max(0, 1 - 1.5 * dt);
      if (car.overtakeT > 0) car.overtakeT -= dt;

      // traffic — only blocks when directly in the wake
      let ahead = null, bestGap = 1e9;
      for (const other of G.cars) {
        if (other === car || other.retired || other.finished) continue;
        const gap = other.progress - car.progress;
        if (gap > 0 && gap * geo.total < 44 && gap < bestGap) {
          bestGap = gap; ahead = other;
        }
      }
      if (ahead) {
        const latDiff = Math.abs(ahead.lat - car.lat);
        if (latDiff < geo.width * 0.26) {
          target = Math.min(target, ahead.speed * 1.012 + 1.5);
        }
      }

      if (mults[car.def.id] != null) target *= mults[car.def.id];
      if (car.spinT > 0) target *= 0.55;

      car.braking = target < car.speed - 8;
      const accel = target > car.speed ? 62 : 260;
      car.speed += TW.clamp(target - car.speed, -accel * dt, accel * dt);
      car.progress += car.speed * dt / geo.total;
    }

    // The script owns the classification: only the next scripted finisher may
    // cross the line, and cars behind the queue wait just short of it.
    const finishQueue = G.script.finishOrder
      .map(id => G.cars.find(c => c.def.id === id))
      .filter(c => c && !c.retired && !c.finished);
    for (const c of finishQueue) {
      if (c.progress >= 1) finishCar(c);
      else break;
    }
    // Hold cars behind the next scripted finisher just short of the line.
    for (let i = 1; i < finishQueue.length; i++) {
      const c = finishQueue[i];
      if (!c.finished && c.progress > 0.9982) {
        c.progress = 0.9982;
        c.speed = Math.min(c.speed, 160);
      }
    }

    // radio chatter
    if (race.time > 6 && race.time - race.lastAuto > 8.5) {
      const sorted = sortedRunning();
      if (sorted.length > 1) {
        const a = sorted[0], b = sorted[1];
        const gap = (a.progress - b.progress) * geo.total / Math.max(45, a.speed);
        if (gap > 0.05) {
          TW.UI.addFeed(`${a.def.name} leads ${b.def.name} by ${gap.toFixed(2)}s`, a.def.color, 'gap');
        } else {
          TW.UI.addFeed(`SIDE BY SIDE — ${a.def.name} AND ${b.def.name}`, a.def.color, 'gap');
        }
      }
      race.lastAuto = race.time;
    }

    // end condition
    if (!race.over && race.winner) {
      const left = G.cars.filter(c => !c.retired && !c.finished).length;
      if (race.time > race.winnerTime + (left > 0 ? 6.5 : 2.0)) endRace();
    }
    if (!race.over && race.time > 115) endRace();
  }

  function updateCrashed(car, dt) {
    car.crashT += dt;
    car.speed *= Math.max(0, 1 - 2.3 * dt);
    car.progress += car.speed * dt / G.geo.total * 0.3;
    car.lat += (car.crashLat - car.lat) * Math.min(1, dt * 3.2);
    car.spinAngle += car.spinSpeed * dt * Math.max(0, 1 - car.crashT / 3.2);
    if (car.crashT < 2.6 && Math.random() < dt * 16) particles.spawnSmoke(car.x, car.y);
  }

  function finishCar(car) {
    if (car.finished || car.retired) return;
    const race = G.race;
    car.finished = true;
    car.finishTime = race.time;
    race.finishCount++;
    car.progress = 1.0015 + race.finishCount * 0.00045;
    car.lat = (race.finishCount % 2 ? 1 : -1) * G.geo.width * 0.17;
    car.speed = 0;
    car.braking = false;
    if (!race.winner) {
      race.winner = car;
      race.winnerTime = race.time;
      TW.Sound.cheer();
      if (TW.UI) {
        TW.UI.banner('CHEQUERED FLAG', 'chequered', 4200);
        TW.UI.addFeed(`🏁 ${car.def.name.toUpperCase()} WINS AT ${G.track.name.toUpperCase()}`, car.def.color, 'flag');
      }
      particles.spawnConfetti(car.x, car.y, car.def.color);
    }
  }

  function endRace() {
    if (G.race.over) return;
    G.race.over = true;
    G.state = 'results';
    TW.Sound.engine(false);
    if (TW.UI) TW.UI.showResults();
  }

  // ------------------------------------------------------------
  // scripted events
  // ------------------------------------------------------------
  function cornerNameAt(frac) {
    const apexes = G.geo.cornerApex;
    if (!apexes.length) return 'THE CIRCUIT';
    let best = apexes[0], bd = 9;
    for (const a of apexes) {
      const d = Math.abs(a.frac - frac);
      if (d < bd) { bd = d; best = a; }
    }
    return best.name.toUpperCase();
  }

  function fireEvent(ev) {
    const car = G.cars.find(c => c.def.id === ev.car);
    if (!car || car.retired || car.finished) return;
    const target = ev.target ? G.cars.find(c => c.def.id === ev.target) : null;
    const corner = cornerNameAt(ev.at);

    if (ev.type === 'crash') {
      crashCar(car, corner, ev);
    } else if (ev.type === 'spin') {
      spinCar(car, corner, ev);
    } else if (ev.type === 'overtake' && target && !target.retired && !target.finished) {
      forceOvertake(car, target, corner, ev);
    }
  }

  function crashCar(car, corner, ev) {
    const geo = G.geo;
    const s = TW.sampleAt(geo, car.progress);
    const k = geo.kappa[s.index] || 0;
    car.retired = true;
    car.retiredTime = G.race.time;
    car.crashT = 0;
    car.crashSide = Math.sign(k) || (Math.random() > 0.5 ? 1 : -1);
    car.crashLat = car.crashSide * geo.width * TW.rand(1.08, 1.36);
    car.spinSpeed = (Math.random() > 0.5 ? 1 : -1) * TW.rand(5.5, 9);
    car.speed *= 0.62;
    car.boost = 0; car.cut = 0;
    G.race.yellow = 4.8;
    G.race.retirements++;
    particles.spawnCrash(car.x, car.y, car.def.color);
    TW.Sound.crash();
    G.cam.shake = 11;
    if (TW.UI) {
      TW.UI.banner('YELLOW FLAG', 'danger', 3800);
      const txt = ev.note ? ev.note : `${car.def.name} is out at ${corner}`;
      TW.UI.addFeed(txt, car.def.color, 'danger');
    }
  }

  function spinCar(car, corner, ev) {
    const sorted = sortedRunning();
    const idx = sorted.indexOf(car);
    const ahead = sorted[Math.max(0, idx - 3)] || sorted[0];
    if (ahead && ahead !== car) car.progress = Math.min(car.progress, ahead.progress - 0.0016);
    else car.progress = Math.max(0, car.progress - 0.004);
    car.spinT = 1.55;
    car.spinSpeed = (Math.random() > 0.5 ? 1 : -1) * TW.rand(7, 11);
    car.speed *= 0.5;
    car.boost = 0;
    car.cut = 0.05;
    G.race.yellow = Math.max(G.race.yellow, 2.0);
    particles.spawnDust(car.x, car.y);
    if (TW.UI) {
      const txt = ev.note ? ev.note : `${car.def.name} spins at ${corner}`;
      TW.UI.addFeed(txt, car.def.color, 'danger');
    }
  }

  function forceOvertake(by, on, corner, ev) {
    by.progress = Math.max(by.progress, on.progress + 0.0014);
    by.boost = 0.09;
    by.cut = 0;
    by.overtakeT = 2.3;
    by.overtakeSide = on.lat >= by.lat ? -1 : 1;
    on.cut = 0.055;
    on.boost = 0;
    on.overtakeT = 1.8;
    on.overtakeSide = -by.overtakeSide;
    G.race.overtakes++;
    if (TW.UI) {
      const txt = ev.note ? ev.note : `${by.def.name} passes ${on.def.name} at ${corner}`;
      TW.UI.addFeed(txt, by.def.color, 'pass');
    }
  }

  // ------------------------------------------------------------
  // visuals / camera
  // ------------------------------------------------------------
  function updateVisuals(dt) {
    const geo = G.geo;
    const racing = G.state === 'racing' || G.state === 'results';
    const laneOrder = G.cars.filter(c => !c.retired).sort((a, b) => b.progress - a.progress);
    laneOrder.forEach((c, i) => { c.posIndex = i; });
    for (const car of G.cars) {
      const s = TW.sampleAt(geo, car.progress);
      let latTarget;
      if (car.retired) {
        latTarget = car.crashLat;
      } else if (G.state === 'lights' || G.state === 'menu') {
        latTarget = car.startLat;
      } else if (car.overtakeT > 0) {
        latTarget = car.overtakeSide * geo.width * 0.245;
      } else {
        const lane = ((car.posIndex != null ? car.posIndex : car.number) % 2 ? 1 : -1) * geo.width * 0.14;
        latTarget = s.racing + lane + Math.sin(G.race.time * 1.2 + car.number) * 1.3;
      }
      if (car.finished) latTarget = car.lat;
      const k = dt > 0 ? Math.min(1, dt * 5.2) : 1;
      car.lat = TW.lerp(car.lat, latTarget, k);
      car.x = s.x + s.nx * car.lat;
      car.y = s.y + s.ny * car.lat;
      car.angle = s.angle;
    }
    if (racing) {
      laneOrder.forEach((c, i) => { c.isLeader = i === 0; });
    }
  }

  function updateCamera(dt) {
    const geo = G.geo;
    if (!geo) return;
    let tx, ty, viewH;

    if (G.state === 'menu') {
      const c = geo.centroid;
      tx = c.x + Math.sin(G.menuTime * 0.07) * 70;
      ty = c.y + Math.cos(G.menuTime * 0.055) * 55;
      viewH = 2450;
    } else if (G.state === 'results' && G.race && G.race.winner) {
      tx = G.race.winner.x;
      ty = G.race.winner.y;
      viewH = 840;
    } else {
      const running = G.cars.filter(c => !c.retired).sort((a, b) => b.progress - a.progress);
      if (!running.length) {
        tx = geo.centroid.x; ty = geo.centroid.y; viewH = 1200;
      } else {
        const leader = running[0];
        const group = running.filter(c => leader.progress - c.progress < 0.052);
        let minX = 1e9, minY = 1e9, maxX = -1e9, maxY = -1e9;
        for (const c of group) {
          minX = Math.min(minX, c.x); maxX = Math.max(maxX, c.x);
          minY = Math.min(minY, c.y); maxY = Math.max(maxY, c.y);
        }
        const spreadX = maxX - minX, spreadY = maxY - minY;
        viewH = TW.clamp(Math.max(690, spreadY * 2.15 + 310, spreadX * (16 / 9) * 1.16 + 260), 680, 1540);
        tx = (minX + maxX) / 2;
        ty = (minY + maxY) / 2;
        // leave room for the timing tower
        tx += (viewH * 9 / 16) * 0.13;
        const look = TW.sampleAt(geo, leader.progress + 0.004);
        tx = TW.lerp(tx, look.x, 0.06);
        ty = TW.lerp(ty, look.y, 0.06);
      }
    }

    const viewW = viewH * 9 / 16;
    tx = TW.clamp(tx, viewW * 0.42, WORLD - viewW * 0.42);
    ty = TW.clamp(ty, viewH * 0.42, WORLD - viewH * 0.42);

    const k = 1 - Math.exp(-dt * 3.0);
    const kz = 1 - Math.exp(-dt * 2.4);
    G.cam.x = TW.lerp(G.cam.x, tx, k);
    G.cam.y = TW.lerp(G.cam.y, ty, k);
    G.cam.viewH = TW.lerp(G.cam.viewH, viewH, kz);
    G.cam.scale = G.H / G.cam.viewH;
    G.cam.shake *= Math.exp(-dt * 5.2);
  }

  // ------------------------------------------------------------
  // drawing
  // ------------------------------------------------------------
  function render() {
    const W = G.W, H = G.H;
    ctx.setTransform(G.dpr, 0, 0, G.dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = G.geo ? G.geo.pal.ground : '#101512';
    ctx.fillRect(0, 0, W, H);
    if (!G.geo) return;

    const shake = G.cam.shake;
    const sx = shake ? (Math.random() - 0.5) * shake : 0;
    const sy = shake ? (Math.random() - 0.5) * shake : 0;

    ctx.save();
    ctx.translate(W / 2 + sx, H / 2 + sy);
    ctx.scale(G.cam.scale, G.cam.scale);
    ctx.translate(-G.cam.x, -G.cam.y);

    // draw only the visible crop of the baked circuit
    if (G.scene) {
      const halfW = W / (2 * G.cam.scale), halfH = H / (2 * G.cam.scale);
      const x0 = TW.clamp(G.cam.x - halfW, 0, WORLD);
      const y0 = TW.clamp(G.cam.y - halfH, 0, WORLD);
      const x1 = TW.clamp(G.cam.x + halfW, 0, WORLD);
      const y1 = TW.clamp(G.cam.y + halfH, 0, WORLD);
      if (x1 > x0 && y1 > y0) {
        ctx.drawImage(G.scene, x0, y0, x1 - x0, y1 - y0, x0, y0, x1 - x0, y1 - y0);
      }
    }

    if (G.state !== 'menu') {
      for (const car of G.cars) TW.drawCar(ctx, car);
      particles.draw(ctx);
    }
    ctx.restore();

    if (G.state === 'racing' || G.state === 'lights' || G.state === 'results') drawLabels();
    if (TW.UI && TW.UI.drawMinimap) TW.UI.drawMinimap();
  }

  function drawLabels() {
    const W = G.W, H = G.H, scale = G.cam.scale;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const car of G.cars) {
      if (car.retired && G.state === 'racing') continue;
      const x = (car.x - G.cam.x) * scale + W / 2;
      const y = (car.y - G.cam.y) * scale + H / 2;
      if (x < -30 || x > W + 30 || y < -30 || y > H + 30) continue;
      const text = car.def.code;
      ctx.font = '700 7px "Titillium Web",Arial,sans-serif';
      const w = ctx.measureText(text).width + 7;
      const yy = y - 20;
      ctx.fillStyle = car.isLeader ? 'rgba(216,184,106,.92)' : 'rgba(6,7,9,.72)';
      TW.roundRect(ctx, x - w / 2, yy - 5.5, w, 11, 3);
      ctx.fill();
      ctx.fillStyle = car.isLeader ? '#171204' : car.def.color;
      ctx.fillText(text, x, yy + 0.5);
      if (car.isLeader) {
        ctx.fillStyle = 'rgba(6,7,9,.8)';
        ctx.font = '800 5px "Titillium Web",Arial,sans-serif';
        ctx.fillText('P1', x, yy - 8.5);
      }
    }
    ctx.restore();
  }

  // ------------------------------------------------------------
  // results
  // ------------------------------------------------------------
  function buildResults() {
    const cars = G.cars;
    const runningIds = G.script.finishOrder.filter(id => {
      const c = cars.find(x => x.def.id === id);
      return c && !c.retired;
    });
    for (const c of cars.filter(x => !x.retired).sort((a, b) => b.progress - a.progress)) {
      if (!runningIds.includes(c.def.id)) runningIds.push(c.def.id);
    }
    const running = runningIds.map(id => cars.find(c => c.def.id === id)).filter(Boolean);
    const retired = cars.filter(c => c.retired).sort((a, b) => a.retiredTime - b.retiredTime);
    const winner = running[0] || null;
    const winnerTime = winner ? (winner.finishTime != null ? winner.finishTime : G.race.winnerTime || G.race.time) : G.race.time;

    let prevGap = 0;
    const rows = running.map((car, i) => {
      let gap = 0;
      if (i > 0) {
        const t = car.finishTime != null ? car.finishTime : winnerTime + i * 0.45;
        gap = Math.max(prevGap + 0.18, t - winnerTime);
        prevGap = gap;
      }
      return { car, pos: i + 1, gap, dnf: false };
    });
    retired.forEach((car, i) => rows.push({ car, pos: rows.length + 1, gap: 0, dnf: true }));

    return {
      rows,
      winner,
      stats: {
        margin: rows[1] ? rows[1].gap : 0,
        overtakes: G.race.overtakes,
        retirements: retired.length,
      },
    };
  }

  // ------------------------------------------------------------
  // init / loop
  // ------------------------------------------------------------
  function frame(now) {
    const dt = Math.min(0.12, Math.max(0, (now - frame.last) / 1000));
    frame.last = now;
    update(dt);
    render();
    requestAnimationFrame(frame);
  }
  frame.last = performance.now();

  G.init = function () {
    resize();
    TW.buildCarSprites();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    window.addEventListener('resize', resize);
    if (window.ResizeObserver) new ResizeObserver(resize).observe(app);
    setupTrack('silverstone');
    requestAnimationFrame(frame);
  };

  G.setTrack = function (id) {
    setupTrack(id);
  };
  G.setScript = function (script) {
    G.script = TW.cloneScript(script);
    if (G.state === 'menu') {
      setupRace();
      resetMenuCamera();
    }
  };
  G.beginRace = beginRace;
  G.backToMenu = backToMenu;
  G.togglePause = togglePause;
  G.cycleSpeed = cycleSpeed;
  G.buildResults = buildResults;
  G.resetMenuCamera = resetMenuCamera;
  G.cornerNameAt = cornerNameAt;
})();
