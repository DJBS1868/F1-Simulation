/* ============================================================
   TWELVE — interface, timing tower, script director, results
   ============================================================ */
(function () {
  'use strict';
  const TW = window.TW;
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => Array.from(document.querySelectorAll(s));

  const menu = $('#menu');
  const raceUI = $('#race-ui');
  const results = $('#results');
  const lights = $('#lights');
  const modal = $('#script-modal');
  const toastEl = $('#toast');

  let selectedTrack = 'silverstone';
  let committed = TW.makeScript('opener');
  let draft = null;
  let activeTab = 'builder';
  let towerRows = {};
  let lastPositions = {};
  let hudAcc = 0;
  let bannerTimer = 0;
  let toastTimer = 0;
  let resultsData = null;
  const miniCtx = $('#minimap').getContext('2d');

  const UI = (TW.UI = {});

  // ------------------------------------------------------------
  // menu
  // ------------------------------------------------------------
  function trackSvg(track, sel) {
    const pts = track.points.map(p => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
    return `<svg class="track-map" viewBox="-24 -24 1048 1048" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
      <polyline points="${pts}" fill="none" stroke="${sel ? '#e10600' : '#5c626c'}" stroke-width="42" stroke-linejoin="round" stroke-linecap="round" opacity="${sel ? 0.28 : 0.18}"/>
      <polyline points="${pts}" fill="none" stroke="${sel ? '#ff7168' : '#a9afb9'}" stroke-width="11" stroke-linejoin="round" stroke-linecap="round"/>
      <circle cx="${track.points[0][0]}" cy="${track.points[0][1]}" r="26" fill="${sel ? '#ff2d20' : '#d9dce2'}"/>
    </svg>`;
  }

  function renderTracks() {
    const list = $('#track-list');
    list.innerHTML = window.TRACKS.map(t => `
      <button class="track-card ${t.id === selectedTrack ? 'selected' : ''}" data-track="${t.id}">
        ${trackSvg(t, t.id === selectedTrack)}
        <span class="track-copy">
          <span class="track-name">${t.name}<span class="track-cc">${t.cc}</span></span>
          <span class="track-meta"><span><b>${t.lengthKm.toFixed(3)}</b> KM</span><span><b>${t.corners}</b> TURNS</span><span>${t.city.toUpperCase()}</span></span>
        </span>
        <span class="track-pick">✓</span>
      </button>`).join('');
    $$('.track-card').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.track;
        if (id === selectedTrack) return;
        selectedTrack = id;
        renderTracks();
        TW.Game.setTrack(id);
        renderScriptSummary();
        const t = window.TRACKS.find(x => x.id === id);
        toast(`${t.name.toUpperCase()} LOADED`);
      });
    });
  }

  function crashedIds(script) {
    return new Set((script.events || []).filter(e => e.type === 'crash').map(e => e.car));
  }

  function renderScriptSummary() {
    const crashed = crashedIds(committed);
    const order = committed.finishOrder.filter(id => !crashed.has(id));
    const podium = order.slice(0, 3).map((id, i) => {
      const c = TW.CAR_BY_ID[id];
      return `<span class="podium-chip ${i === 0 ? 'first' : ''}"><i style="background:${c.color}"></i>${c.code}</span>`;
    }).join('');
    const crashes = (committed.events || []).filter(e => e.type === 'crash').length;
    const spins = (committed.events || []).filter(e => e.type === 'spin').length;
    const passes = (committed.events || []).filter(e => e.type === 'overtake').length;
    $('#script-summary').innerHTML = `
      <div class="script-top">
        <span class="script-name">${TW.esc(committed.name)}</span>
        <span class="script-badge">${committed.events.length} SCRIPTED BEATS</span>
      </div>
      <div class="podium-preview">
        <span class="mini-tag" style="border:0;padding:0 2px 0 0;color:#7e838d">P1–P3</span>
        ${podium}
      </div>
      <div class="script-events">
        ${crashes ? `<span class="mini-tag crash">${crashes} CRASH${crashes > 1 ? 'ES' : ''}</span>` : ''}
        ${spins ? `<span class="mini-tag">${spins} SPIN${spins > 1 ? 'S' : ''}</span>` : ''}
        ${passes ? `<span class="mini-tag">${passes} OVERTAKE${passes > 1 ? 'S' : ''}</span>` : ''}
        ${!committed.events.length ? '<span class="mini-tag">CLEAN RACE</span>' : ''}
      </div>`;
  }

  UI.hideMenu = () => menu.classList.add('hidden');
  UI.showMenu = () => {
    menu.classList.remove('hidden');
    renderTracks();
    renderScriptSummary();
    const sc = menu.querySelector('.menu-scroll');
    if (sc) sc.scrollTop = 0;
  };
  UI.showRace = () => raceUI.classList.remove('hidden');
  UI.hideRace = () => raceUI.classList.add('hidden');
  UI.showResults = showResults;
  UI.hideResults = () => results.classList.add('hidden');

  // ------------------------------------------------------------
  // tower / HUD
  // ------------------------------------------------------------
  function buildTower() {
    const tower = $('#tower');
    const cars = TW.Game.cars;
    tower.innerHTML = cars.map(c => `
      <div class="tower-row" data-id="${c.def.id}">
        <span class="pos">-</span>
        <span class="bar" style="--c:${c.def.color};background:${c.def.color}"></span>
        <span class="code">${c.def.code}</span>
        <span class="gap">+0.000</span>
      </div>`).join('');
    towerRows = {};
    cars.forEach(c => { towerRows[c.def.id] = tower.querySelector(`[data-id="${c.def.id}"]`); });
    lastPositions = {};
  }

  function orderCars(cars) {
    return cars.slice().sort((a, b) => {
      if (a.retired && !b.retired) return 1;
      if (!a.retired && b.retired) return -1;
      if (a.retired && b.retired) return a.retiredTime - b.retiredTime;
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.progress - a.progress;
    });
  }

  function updateTower(cars, race) {
    if (!cars || !race) return;
    const sorted = orderCars(cars);
    const leader = sorted.find(c => !c.retired);
    const geo = TW.Game.geo;
    const leaderSpeed = Math.max(82, (geo ? geo.baseSpeed : 110) * 0.78);
    const total = geo ? geo.total : 6000;
    sorted.forEach((car, i) => {
      const row = towerRows[car.def.id];
      if (!row) return;
      const pos = i + 1;
      row.style.order = i;
      const prev = lastPositions[car.def.id];
      row.classList.remove('up', 'down');
      if (prev && prev !== pos && race.time > 0.8) {
        row.classList.add(pos < prev ? 'up' : 'down');
        setTimeout(() => row.classList.remove('up', 'down'), 720);
      }
      lastPositions[car.def.id] = pos;
      row.querySelector('.pos').textContent = pos;
      row.classList.toggle('leader', !car.retired && car === leader);
      row.classList.toggle('dnf', !!car.retired);
      const gapEl = row.querySelector('.gap');
      if (car.retired) {
        gapEl.textContent = 'OUT';
      } else if (car === leader) {
        gapEl.textContent = 'LEAD';
      } else if (leader) {
        if (car.finished && leader.finished) {
          gapEl.textContent = TW.fmtGap(Math.max(0, car.finishTime - leader.finishTime));
        } else {
          const sec = (leader.progress - car.progress) * total / leaderSpeed;
          gapEl.textContent = TW.fmtGap(Math.max(0, sec));
        }
      } else {
        gapEl.textContent = '';
      }
    });
    const lapEl = $('#tower-lap');
    if (lapEl) lapEl.textContent = race.over ? 'FIN' : 'L1';
  }

  function updateLeader(cars) {
    if (!cars) return;
    const sorted = orderCars(cars);
    const leader = sorted.find(c => !c.retired);
    if (!leader) return;
    $('#leader-name').textContent = leader.def.name.toUpperCase();
    $('#leader-dot').style.setProperty('--c', leader.def.color);
    $('#leader-dot').style.background = leader.def.color;
    $('#leader-dot').style.boxShadow = `0 0 8px ${leader.def.color}`;
  }

  UI.updateTower = updateTower;
  UI.updateLeader = updateLeader;
  UI.onRaceReady = function () {
    buildTower();
    const G = TW.Game;
    if (G.race) {
      updateTower(G.cars, G.race);
      updateLeader(G.cars);
    }
    $('#race-clock').textContent = '00:00.000';
    $('#progress-fill').style.width = '0%';
    $('#hud-track').textContent = G.track.name.toUpperCase();
    $('#map-label').textContent = `${G.track.cc} · ${G.track.name.toUpperCase()}`;
    $('#gantry-track').textContent = G.track.name.toUpperCase();
  };

  UI.tick = function (dt) {
    const G = TW.Game;
    if (!G.race) return;
    if (G.state !== 'racing' && G.state !== 'results') return;
    $('#race-clock').textContent = TW.fmtClock(G.race.time);
    const sorted = orderCars(G.cars);
    const leader = sorted.find(c => !c.retired);
    if (leader) {
      $('#leader-name').textContent = leader.def.name.toUpperCase();
      const pct = TW.clamp(leader.progress, 0, 1) * 100;
      $('#progress-fill').style.width = pct.toFixed(2) + '%';
    }
    hudAcc += dt;
    if (hudAcc > 0.12) {
      hudAcc = 0;
      updateTower(G.cars, G.race);
      updateLeader(G.cars);
    }
  };

  let miniLast = 0;
  UI.drawMinimap = function () {
    const G = TW.Game;
    if (!G.mini || !G.cars.length) return;
    const now = performance.now();
    if (now - miniLast < 90) return;
    miniLast = now;
    TW.paintMinimap(miniCtx, G.mini, G.cars);
  };

  // ------------------------------------------------------------
  // banner / feed / toast
  // ------------------------------------------------------------
  UI.banner = function (text, type, duration) {
    const el = $('#flag-banner');
    el.className = 'flag-banner ' + (type || 'danger');
    $('#flag-text').textContent = text;
    clearTimeout(bannerTimer);
    bannerTimer = setTimeout(() => el.classList.add('hidden'), duration || 3000);
  };

  function monthBold(text) {
    let safe = TW.esc(text);
    for (const c of TW.CARS) {
      safe = safe.replace(new RegExp(c.name, 'gi'), m => `<b>${m.toUpperCase()}</b>`);
    }
    return safe;
  }

  UI.clearFeed = function () {
    $('#feed').innerHTML = '';
  };

  UI.addFeed = function (text, color, type) {
    const feed = $('#feed');
    const item = document.createElement('div');
    item.className = 'feed-item' + (type === 'danger' ? ' danger' : '');
    item.style.setProperty('--c', color || '#888');
    item.innerHTML = `<span class="f-lap">L1</span><span>${monthBold(text)}</span>`;
    feed.appendChild(item);
    while (feed.children.length > 4) feed.removeChild(feed.firstChild);
  };

  function toast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('show'), 1900);
  }

  // ------------------------------------------------------------
  // start lights
  // ------------------------------------------------------------
  UI.showLights = function (show) {
    lights.classList.toggle('hidden', !show);
  };
  UI.resetLights = function () {
    $$('.pod').forEach(p => p.classList.remove('lit'));
    $('#lights-caption').classList.remove('go');
  };
  UI.setLightsCaption = function (caption, sub, go) {
    $('#lights-caption').textContent = caption;
    $('#lights-sub').textContent = sub;
    $('#lights-caption').classList.toggle('go', !!go);
  };

  // ------------------------------------------------------------
  // results
  // ------------------------------------------------------------
  function showResults() {
    resultsData = TW.Game.buildResults();
    const { rows, winner, stats } = resultsData;
    const track = TW.Game.track;
    if (winner) {
      $('#winner-name').textContent = winner.def.name.toUpperCase();
      $('#winner-sub').textContent = `${track.name.toUpperCase()} · ${track.cc} · 1 LAP`;
    }
    $('#result-stats').innerHTML = `
      <div class="stat"><b>${stats.margin > 0 ? stats.margin.toFixed(3) : '0.000'}</b><span>MARGIN (S)</span></div>
      <div class="stat"><b>${stats.overtakes}</b><span>OVERTAKES</span></div>
      <div class="stat"><b>${stats.retirements}</b><span>RETIREMENTS</span></div>`;
    $('#result-list').innerHTML = rows.map(r => {
      const c = r.car;
      return `<li class="result-row ${r.pos === 1 ? 'p1' : ''} ${r.dnf ? 'dnf' : ''}">
        <span class="rpos">${r.dnf ? '—' : r.pos}</span>
        <span class="rname"><i style="--c:${c.def.color};background:${c.def.color}"></i>${c.def.name.toUpperCase()}</span>
        <span class="rtime">${r.dnf ? 'DNF' : (r.pos === 1 ? 'WINNER' : TW.fmtGap(r.gap))}</span>
      </li>`;
    }).join('');
    raceUI.classList.add('hidden');
    results.classList.remove('hidden');
    const list = $('#result-list');
    if (list) list.scrollTop = 0;
  }

  // ------------------------------------------------------------
  // script director
  // ------------------------------------------------------------
  function ensureIds(script) {
    script.events.forEach(e => { if (!e.id) e.id = TW.uid(); });
    return script;
  }

  function openEditor() {
    draft = ensureIds(TW.cloneScript(committed));
    activeTab = 'builder';
    setTab('builder');
    renderOrderList();
    renderIncidentList();
    $('#script-error').textContent = '';
    modal.classList.remove('hidden');
  }

  function closeEditor() {
    modal.classList.add('hidden');
  }

  function setTab(tab) {
    activeTab = tab;
    $$('.tab').forEach(t => t.classList.toggle('active', t.dataset.tab === tab));
    $('#builder-pane').classList.toggle('hidden', tab !== 'builder');
    $('#json-pane').classList.toggle('hidden', tab !== 'json');
    if (tab === 'json') $('#json-input').value = JSON.stringify(draft, null, 2);
  }

  function renderOrderList() {
    const crashed = crashedIds(draft);
    const list = $('#order-list');
    list.innerHTML = draft.finishOrder.map((id, i) => {
      const c = TW.CAR_BY_ID[id];
      return `<div class="order-row" data-id="${id}">
        <span class="opos">${i + 1}</span>
        <span class="obar" style="--c:${c.color};background:${c.color}"></span>
        <span class="oname">${c.name.toUpperCase()}${crashed.has(id) ? '<small>DNF</small>' : ''}</span>
        <span class="order-btns">
          <button data-dir="-1" aria-label="Move up" ${i === 0 ? 'disabled' : ''}>↑</button>
          <button data-dir="1" aria-label="Move down" ${i === draft.finishOrder.length - 1 ? 'disabled' : ''}>↓</button>
        </span>
      </div>`;
    }).join('');
  }

  function renderIncidentList() {
    const list = $('#incident-list');
    if (!draft.events.length) {
      list.innerHTML = `<div style="font-size:7px;color:#656b74;letter-spacing:.06em;padding:8px 2px">No incidents. A clean, scripted race.</div>`;
      return;
    }
    list.innerHTML = draft.events.map((e, i) => {
      const carOpts = TW.CARS.map(c => `<option value="${c.id}" ${e.car === c.id ? 'selected' : ''}>${c.name}</option>`).join('');
      const targetOpts = TW.CARS.filter(c => c.id !== e.car).map(c => `<option value="${c.id}" ${e.target === c.id ? 'selected' : ''}>${c.name}</option>`).join('');
      const pct = Math.round((e.at || 0) * 100);
      return `<div class="incident-card" data-id="${e.id}">
        <div class="inc-top">
          <select class="inc-type" data-field="type">
            <option value="crash" ${e.type === 'crash' ? 'selected' : ''}>CRASH · DNF</option>
            <option value="spin" ${e.type === 'spin' ? 'selected' : ''}>SPIN</option>
            <option value="overtake" ${e.type === 'overtake' ? 'selected' : ''}>OVERTAKE</option>
          </select>
          <select class="inc-car" data-field="car">${carOpts}</select>
          <button class="inc-del" data-del="1" aria-label="Delete incident">×</button>
        </div>
        <div class="inc-bottom">
          <div class="inc-at">
            <input type="range" min="1" max="99" value="${pct}" data-field="at">
            <b class="inc-pct">${pct}%</b>
          </div>
          <select class="inc-target ${e.type !== 'overtake' ? 'off' : ''}" data-field="target" ${e.type !== 'overtake' ? 'disabled' : ''}>${targetOpts}</select>
          <input type="text" class="inc-note" data-field="note" value="${TW.esc(e.note || '')}" placeholder="radio note">
        </div>
      </div>`;
    }).join('');
  }

  function normalizeScript(raw) {
    if (!raw || typeof raw !== 'object') throw new Error('Script must be a JSON object.');
    let order = Array.isArray(raw.finishOrder) ? raw.finishOrder.filter(id => TW.CAR_BY_ID[id]) : [];
    order = [...new Set(order)];
    if (order.length !== TW.MONTH_IDS.length) throw new Error('Finish order must list all twelve months exactly once.');
    if (!Array.isArray(raw.finishOrder) || raw.finishOrder.length !== TW.MONTH_IDS.length) throw new Error('Finish order must list all twelve months exactly once.');

    const events = [];
    const rawEvents = Array.isArray(raw.events) ? raw.events : [];
    for (const e of rawEvents) {
      if (!e || !TW.CAR_BY_ID[e.car]) continue;
      let type = String(e.type || '').toLowerCase();
      if (!['crash', 'spin', 'overtake'].includes(type)) continue;
      let at = Number(e.at);
      if (!isFinite(at)) at = 0.5;
      if (at > 1 && at <= 100) at /= 100;
      at = TW.clamp(at, 0.01, 0.995);
      let target = TW.CAR_BY_ID[e.target] ? e.target : '';
      if (type === 'overtake' && !target) continue;
      if (target === e.car) target = '';
      events.push({
        id: e.id || TW.uid(),
        type, at, car: e.car, target,
        note: typeof e.note === 'string' ? e.note.slice(0, 90) : '',
      });
    }
    events.sort((a, b) => a.at - b.at);
    const crashes = events.filter(e => e.type === 'crash').length;
    if (crashes > 8) throw new Error('Maximum 8 crashes — leave at least four cars running.');
    return {
      name: String(raw.name || 'CUSTOM SCRIPT').slice(0, 30).toUpperCase(),
      finishOrder: order,
      events,
    };
  }

  function applyScript() {
    try {
      if (activeTab === 'json') {
        const parsed = JSON.parse($('#json-input').value);
        draft = normalizeScript(parsed);
        renderOrderList();
        renderIncidentList();
      }
      const normalized = normalizeScript(draft);
      committed = TW.cloneScript(normalized);
      TW.Game.setScript(committed);
      renderScriptSummary();
      closeEditor();
      toast('SCRIPT APPLIED');
    } catch (err) {
      $('#script-error').textContent = err.message || 'Invalid script.';
    }
  }

  // ------------------------------------------------------------
  // wiring
  // ------------------------------------------------------------
  function wire() {
    $('#start-btn').addEventListener('click', () => TW.Game.beginRace());
    $('#edit-script').addEventListener('click', openEditor);
    $('#close-script').addEventListener('click', closeEditor);
    $('#apply-script').addEventListener('click', applyScript);
    $('#add-incident').addEventListener('click', () => {
      const crashed = crashedIds(draft);
      const available = TW.CARS.filter(c => !crashed.has(c.id));
      const car = (available[Math.floor(Math.random() * available.length)] || TW.CARS[0]).id;
      draft.events.push({ id: TW.uid(), type: 'crash', at: 0.5, car, target: '', note: '' });
      draft.events.sort((a, b) => a.at - b.at);
      renderIncidentList();
    });

    $$('.preset').forEach(btn => {
      btn.addEventListener('click', () => {
        draft = ensureIds(TW.makeScript(btn.dataset.preset));
        renderOrderList();
        renderIncidentList();
        if (activeTab === 'json') $('#json-input').value = JSON.stringify(draft, null, 2);
        $('#script-error').textContent = '';
      });
    });

    $$('.tab').forEach(tab => {
      tab.addEventListener('click', () => {
        if (tab.dataset.tab === activeTab) return;
        if (activeTab === 'json' && tab.dataset.tab === 'builder') {
          try {
            const parsed = JSON.parse($('#json-input').value);
            draft = normalizeScript(parsed);
            renderOrderList();
            renderIncidentList();
            $('#script-error').textContent = '';
          } catch (err) {
            $('#script-error').textContent = err.message || 'Invalid JSON.';
            return;
          }
        }
        setTab(tab.dataset.tab);
      });
    });

    $('#order-list').addEventListener('click', (ev) => {
      const btn = ev.target.closest('button[data-dir]');
      if (!btn) return;
      const row = btn.closest('.order-row');
      const id = row.dataset.id;
      const idx = draft.finishOrder.indexOf(id);
      const next = idx + Number(btn.dataset.dir);
      if (idx < 0 || next < 0 || next >= draft.finishOrder.length) return;
      [draft.finishOrder[idx], draft.finishOrder[next]] = [draft.finishOrder[next], draft.finishOrder[idx]];
      renderOrderList();
    });

    $('#incident-list').addEventListener('input', (ev) => {
      const el = ev.target;
      const card = el.closest('.incident-card');
      if (!card) return;
      const evt = draft.events.find(x => x.id === card.dataset.id);
      if (!evt) return;
      const field = el.dataset.field;
      if (field === 'at') {
        evt.at = Number(el.value) / 100;
        card.querySelector('.inc-pct').textContent = el.value + '%';
      } else if (field === 'note') {
        evt.note = el.value;
      }
    });

    $('#incident-list').addEventListener('change', (ev) => {
      const el = ev.target;
      const card = el.closest('.incident-card');
      if (!card) return;
      const evt = draft.events.find(x => x.id === card.dataset.id);
      if (!evt) return;
      const field = el.dataset.field;
      if (field === 'type') {
        evt.type = el.value;
        if (evt.type !== 'overtake') evt.target = '';
        renderIncidentList();
      } else if (field === 'car') {
        evt.car = el.value;
        if (evt.target === evt.car) evt.target = '';
        renderIncidentList();
      } else if (field === 'target') {
        evt.target = el.value;
      } else if (field === 'at') {
        evt.at = Number(el.value) / 100;
      }
    });

    $('#incident-list').addEventListener('click', (ev) => {
      const del = ev.target.closest('[data-del]');
      if (!del) return;
      const card = del.closest('.incident-card');
      draft.events = draft.events.filter(x => x.id !== card.dataset.id);
      renderIncidentList();
    });

    $('#again-btn').addEventListener('click', () => {
      TW.Game.beginRace();
    });
    $('#menu-btn').addEventListener('click', () => {
      TW.Game.backToMenu();
      renderTracks();
      renderScriptSummary();
    });

    $('#pause-btn').addEventListener('click', () => TW.Game.togglePause());
    $('#speed-btn').addEventListener('click', () => TW.Game.cycleSpeed());

    function toggleSound() {
      TW.Sound.setEnabled(!TW.Sound.enabled);
      $$('#sound-menu, #sound-race').forEach(b => b.classList.toggle('muted', !TW.Sound.enabled));
      toast(TW.Sound.enabled ? 'SOUND ON' : 'SOUND OFF');
    }
    $('#sound-menu').addEventListener('click', toggleSound);
    $('#sound-race').addEventListener('click', toggleSound);

    // click the race shade to pause? keep controls explicit.
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (!modal.classList.contains('hidden')) closeEditor();
      }
      if (e.code === 'Space' && TW.Game.state === 'racing') {
        e.preventDefault();
        TW.Game.togglePause();
      }
    });
  }

  UI.setPaused = function (on) {
    const btn = $('#pause-btn');
    btn.classList.toggle('paused', on);
    btn.setAttribute('aria-label', on ? 'Resume race' : 'Pause race');
  };
  UI.setSpeed = function (n) {
    $('#speed-btn').textContent = n + '×';
  };

  // ------------------------------------------------------------
  // boot
  // ------------------------------------------------------------
  wire();
  renderTracks();
  renderScriptSummary();
  TW.Game.init();
  TW.Game.setScript(committed);
})();
