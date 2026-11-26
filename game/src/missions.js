// Mission definitions and flow: staging each operation (spawn, rings,
// waypoints), screen transitions, the free-flight air start, and the
// debrief screen with its score grade.

function setupMission(missionId) {
  state.missionId = missionId;
  state.missionTime = 0;
  state.score = 0;
  state.brakesActive = false;
  state.isStalling = false;
  state.touchdownRateFpm = 0;
  state.hasTakenOff = false;
  state.currentWptIndex = 0;
  state.waypoints = [];
  clearCheckpoints();

  const airBtn = document.getElementById('btn-airspawn');
  const badge = document.getElementById('hud-mode-badge');

  const stageGroundStart = () => {
    // On the Emerald Bay strip, nose east (heading 090, yaw -PI/2).
    state.pos.set(-290, 6.65, 0);
    state.euler.set(0, -Math.PI / 2, 0, 'YXZ');
    state.quat.setFromEuler(state.euler);
    state.airspeed = 0;
    state.throttle = 0;
    state.engineRpm = 0;
    state.gearDown = true;
    state.gearAnim = 1.0;
    state.onGround = true;
  };

  const layRings = (coords, fallbackTarget) => {
    coords.forEach((rc, i) => {
      const ring = createCheckpointRing(rc.pos, rc.isFinal);
      const ahead = i < coords.length - 1 ? coords[i + 1].pos : fallbackTarget;
      ring.mesh.lookAt(ahead);
      checkpointRings.push(ring);
      state.waypoints.push({ pos: rc.pos.clone(), name: rc.name, type: 'ring', ringIndex: i });
    });
  };

  if (missionId === 'island_hopper') {
    state.timeLimit = 0;
    airBtn.classList.add('hidden');
    badge.textContent = 'MISSION 01 • ISLAND HOPPER';
    stageGroundStart();

    layRings([
      { pos: new THREE.Vector3(650, 125, -40), name: 'CLIMBOUT GATE 1' },
      { pos: new THREE.Vector3(1450, 210, -280), name: 'LIGHTHOUSE PASS' },
      { pos: new THREE.Vector3(2350, 240, -680), name: 'ARCHIPELAGO RIDGE' },
      { pos: new THREE.Vector3(3150, 185, -1120), name: 'DESCENT GATE 4' },
      { pos: new THREE.Vector3(3680, 110, -1450), name: 'FINAL APPROACH' },
      { pos: new THREE.Vector3(3940, 42, -1450), name: 'RWY 27 THRESHOLD', isFinal: true }
    ], new THREE.Vector3(4300, 15, -1450));

    state.waypoints.push({
      pos: new THREE.Vector3(4320, 4.5, -1450),
      name: 'CORAL ATOLL RWY 27',
      type: 'land'
    });
  } else if (missionId === 'ring_slalom') {
    state.timeLimit = 115;
    airBtn.classList.add('hidden');
    badge.textContent = 'MISSION 02 • TIMED SLALOM';

    state.pos.set(220, 165, -80);
    state.euler.set(0, -Math.PI / 2, 0, 'YXZ');
    state.quat.setFromEuler(state.euler);
    state.airspeed = 128;
    state.throttle = 0.85;
    state.engineRpm = 0.85;
    state.gearDown = false;
    state.gearAnim = 0.0;
    state.onGround = false;
    state.hasTakenOff = true;

    layRings([
      { pos: new THREE.Vector3(750, 155, -120), name: 'SLALOM GATE 01' },
      { pos: new THREE.Vector3(1220, 95, -260), name: 'SEA SKIM GATE 02' },
      { pos: new THREE.Vector3(1720, 195, -50), name: 'PEAK TURN GATE 03' },
      { pos: new THREE.Vector3(2150, 255, 290), name: 'VOLCANO CREST 04' },
      { pos: new THREE.Vector3(2520, 145, -120), name: 'STRAIT DIVE 05' },
      { pos: new THREE.Vector3(2620, 180, -680), name: 'NORTH BEND 06' },
      { pos: new THREE.Vector3(3120, 120, -560), name: 'WAVE RUNNER 07' },
      { pos: new THREE.Vector3(3460, 190, -920), name: 'ATOLL ENTRY 08' },
      { pos: new THREE.Vector3(3820, 130, -1320), name: 'HARBOR TURN 09' },
      { pos: new THREE.Vector3(4150, 75, -1450), name: 'FINISH GATE 10', isFinal: true }
    ], new THREE.Vector3(4600, 60, -1450));
  } else {
    state.timeLimit = 0;
    airBtn.classList.remove('hidden');
    badge.textContent = 'FREE FLIGHT • OPEN SKY';
    stageGroundStart();

    state.waypoints.push({
      pos: new THREE.Vector3(4300, 15, -1450),
      name: 'CORAL ATOLL (RWY 27)',
      type: 'free'
    });
  }

  aircraft.position.copy(state.pos);
  aircraft.quaternion.copy(state.quat);
  updateControlsUI();
}

function startMission(missionId) {
  audio.boot();
  setupMission(missionId);
  state.screen = 'playing';
  document.getElementById('menu-overlay').classList.add('hidden');
  document.getElementById('result-overlay').classList.add('hidden');
  document.getElementById('hud-overlay').classList.remove('hidden');
}

function restartCurrentMission() {
  startMission(state.missionId);
}

function returnToMenu() {
  state.screen = 'menu';
  document.getElementById('hud-overlay').classList.add('hidden');
  document.getElementById('result-overlay').classList.add('hidden');
  document.getElementById('menu-overlay').classList.remove('hidden');
}

function airSpawnFreeFlight() {
  if (state.missionId !== 'free_flight') return;
  state.pos.set(400, 360, -120);
  state.euler.set(0, -Math.PI / 2, 0, 'YXZ');
  state.quat.setFromEuler(state.euler);
  state.airspeed = 125;
  state.throttle = 0.8;
  state.engineRpm = 0.8;
  state.gearDown = false;
  state.onGround = false;
  updateControlsUI();
}

function triggerMissionEnd(success, title, subtitle) {
  state.screen = 'result';

  const iconEl = document.getElementById('result-icon');
  const badgeEl = document.getElementById('result-badge');
  iconEl.textContent = success ? '🏆' : '💥';
  badgeEl.textContent = success ? 'MISSION ACCOMPLISHED' : 'FLIGHT TERMINATED';
  badgeEl.className = success
    ? 'inline-block text-xs font-mono font-bold uppercase tracking-widest px-3 py-1 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-400/30 mb-2'
    : 'inline-block text-xs font-mono font-bold uppercase tracking-widest px-3 py-1 rounded-full bg-rose-500/20 text-rose-300 border border-rose-400/30 mb-2';
  document.getElementById('result-title').textContent = title;
  document.getElementById('result-subtitle').textContent = subtitle;

  const mm = Math.floor(state.missionTime / 60).toString().padStart(2, '0');
  const ss = Math.floor(state.missionTime % 60).toString().padStart(2, '0');
  document.getElementById('stat-time').textContent = `${mm}:${ss}`;

  const rate = Math.round(state.touchdownRateFpm);
  document.getElementById('stat-landing').textContent = rate !== 0 ? `${rate} FPM` : 'N/A';

  // A gentle arrival earns a smoothness bonus before the grade is read.
  if (success && Math.abs(rate) > 0 && Math.abs(rate) < 260) state.score += 600;
  document.getElementById('stat-score').textContent = Math.round(state.score).toLocaleString();

  let grade = 'C RANK';
  if (!success) grade = 'FAILED';
  else if (state.score >= 2200) grade = 'S RANK';
  else if (state.score >= 1600) grade = 'A RANK';
  else if (state.score >= 1000) grade = 'B RANK';
  document.getElementById('stat-grade').textContent = grade;

  document.getElementById('hud-overlay').classList.add('hidden');
  document.getElementById('result-overlay').classList.remove('hidden');
}
