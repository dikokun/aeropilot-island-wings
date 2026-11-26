// The flight model, stepped once per frame while playing: throttle and RPM
// spool, drag bookkeeping, ground steering and rotation, airborne control
// authority with a stall model, lift-versus-sink, ground contact with full
// landing evaluation, and waypoint progression.

function updateFlightPhysics(dt) {
  if (state.screen !== 'playing') return;

  state.missionTime += dt;
  if (state.timeLimit > 0 && state.missionTime >= state.timeLimit) {
    triggerMissionEnd(false, 'Time Expired!', 'You ran out of time before completing the slalom course.');
    return;
  }

  // Throttle keys: Shift/R up, Ctrl/F down. B holds the brakes.
  if (keys['ShiftLeft'] || keys['ShiftRight'] || keys['KeyR']) {
    state.throttle = Math.min(1, state.throttle + 0.55 * dt);
  }
  if (keys['ControlLeft'] || keys['ControlRight'] || keys['KeyF']) {
    state.throttle = Math.max(0, state.throttle - 0.55 * dt);
  }
  if (keys['KeyB']) state.brakesActive = true;

  state.engineRpm += (state.throttle - state.engineRpm) * Math.min(1, dt * 2.8);

  const gearTarget = state.gearDown ? 1.0 : 0.0;
  state.gearAnim += (gearTarget - state.gearAnim) * Math.min(1, dt * 2.4);
  const swing = (1 - state.gearAnim) * (Math.PI * 0.52);
  if (landingGearParts.nose) {
    landingGearParts.nose.rotation.x = -swing;
    landingGearParts.left.rotation.z = -swing;
    landingGearParts.right.rotation.z = swing;
  }

  const propRate = 4 + state.engineRpm * 42;
  propellers.forEach((hub, i) => {
    hub.rotation.z += propRate * dt * (i === 0 ? 1 : -1);
  });

  // Pilot inputs. S / Down pulls back (pitch up), W / Up pushes forward.
  let pitchIn = 0;
  let rollIn = 0;
  let yawIn = 0;
  if (keys['KeyS'] || keys['ArrowDown']) pitchIn += 1;
  if (keys['KeyW'] || keys['ArrowUp']) pitchIn -= 1;
  if (keys['KeyA'] || keys['ArrowLeft']) rollIn += 1;
  if (keys['KeyD'] || keys['ArrowRight']) rollIn -= 1;
  if (keys['KeyQ']) yawIn += 1;
  if (keys['KeyE']) yawIn -= 1;

  if (state.mouseYokeEnabled) {
    rollIn = THREE.MathUtils.clamp(-state.mouseNormX * 1.35, -1, 1);
    pitchIn = THREE.MathUtils.clamp(state.mouseNormY * 1.35, -1, 1);
  }
  if (state.invertPitch) pitchIn = -pitchIn;

  if (controlSurfaces.elevator) {
    controlSurfaces.elevator.rotation.x = -pitchIn * 0.35;
    controlSurfaces.leftAileron.rotation.x = rollIn * 0.35;
    controlSurfaces.rightAileron.rotation.x = -rollIn * 0.35;
    controlSurfaces.rudder.rotation.y = yawIn * 0.35;
  }

  // Longitudinal bookkeeping in knots per second.
  const thrustAccel = 34.0;
  const gearDrag = state.gearAnim * 4.5;
  const brakeDrag = state.brakesActive ? (state.onGround ? 38.0 : 14.0) : 0.0;
  const parasite = 0.00135 * state.airspeed * state.airspeed;
  const slopeEffect = -Math.sin(state.euler.x) * 24.0;
  const netAccel =
    state.engineRpm * thrustAccel -
    parasite -
    gearDrag -
    brakeDrag +
    (state.onGround ? 0 : slopeEffect);
  state.airspeed = Math.max(0, Math.min(215, state.airspeed + netAccel * dt));

  if (state.onGround) {
    state.euler.z *= Math.max(0, 1 - dt * 6);
    const steerAuthority = Math.min(1, state.airspeed / 25);
    state.euler.y += (rollIn + yawIn * 0.7) * 0.75 * steerAuthority * dt;
    if (state.airspeed > 62 && pitchIn > 0) {
      state.euler.x = Math.min(0.24, state.euler.x + pitchIn * 0.45 * dt);
    } else {
      state.euler.x *= Math.max(0, 1 - dt * 4);
    }
  } else {
    const authority = THREE.MathUtils.clamp(state.airspeed / 75, 0.28, 1.15);
    state.isStalling = state.airspeed < 52 || (state.airspeed < 66 && state.euler.x > 0.48);
    if (state.isStalling) {
      state.euler.x -= 0.32 * dt;
      state.euler.z += rollIn * 0.65 * dt;
      audio.warningBeep();
    } else {
      state.euler.x += pitchIn * 0.88 * authority * dt;
      state.euler.z += rollIn * 1.45 * authority * dt;
    }
    const turnRate = Math.sin(state.euler.z) * 0.62 * authority;
    state.euler.y += (turnRate + yawIn * 0.42 * authority) * dt;
    state.euler.x = THREE.MathUtils.clamp(state.euler.x, -1.15, 1.15);
  }
  state.quat.setFromEuler(state.euler);

  const nose = new THREE.Vector3(0, 0, -1).applyQuaternion(state.quat);
  const speedMps = state.airspeed * 0.72;
  const prevY = state.pos.y;
  state.pos.addScaledVector(nose, speedMps * dt);

  if (!state.onGround) {
    const lift = THREE.MathUtils.clamp((state.airspeed - 45) / 45, 0, 1.15);
    const bankLoss = Math.abs(Math.sin(state.euler.z)) * 7.5;
    const sink = (1 - lift) * 14.5 + bankLoss + (state.isStalling ? 12.0 : 0);
    state.pos.y -= sink * dt;
  }

  const vy = (state.pos.y - prevY) / Math.max(0.001, dt);
  state.verticalSpeedFpm = vy * 3.28084 * 60;

  const surface = getSurfaceInfo(state.pos.x, state.pos.z);
  const gearOffset = state.gearDown ? 2.3 : 1.35;
  const contactY = surface.height + gearOffset;

  if (state.pos.y <= contactY) {
    if (surface.isWater) {
      spawnExplosion(state.pos);
      audio.crashBurst();
      triggerMissionEnd(false, 'Ocean Ditching!', 'Your aircraft impacted the open water.');
      return;
    }
    if (!state.onGround) {
      const sinkRate = Math.abs(state.verticalSpeedFpm);
      const bankDeg = Math.abs(THREE.MathUtils.radToDeg(state.euler.z));
      if (!state.gearDown) {
        spawnExplosion(state.pos);
        audio.crashBurst();
        triggerMissionEnd(false, 'Gear-Up Belly Crash!', 'Always deploy Landing Gear [G] before touching down.');
        return;
      }
      if (sinkRate > 920 || bankDeg > 24) {
        spawnExplosion(state.pos);
        audio.crashBurst();
        triggerMissionEnd(
          false,
          'Hard Landing Crash!',
          `Vertical descent rate (${Math.round(sinkRate)} FPM) or bank angle exceeded structural limits.`
        );
        return;
      }
      state.touchdownRateFpm = -sinkRate;
      state.onGround = true;
      state.pos.y = contactY;
      audio.touchdownThump();
      for (let i = 0; i < 8; i++) spawnTireSmoke();
    } else {
      state.pos.y = contactY;
      if (state.airspeed > 35 && state.brakesActive && Math.random() < 0.35) spawnTireSmoke();
    }
  } else if (state.onGround && state.pos.y > contactY + 0.4) {
    state.onGround = false;
    state.hasTakenOff = true;
    state.score += 250;
  }

  aircraft.position.copy(state.pos);
  aircraft.quaternion.copy(state.quat);

  if (state.airspeed > 140 && Math.random() < 0.45) {
    [-9.6, 9.6].forEach((wx) => {
      const tip = new THREE.Vector3(wx, 0.7, 0.6).applyQuaternion(state.quat).add(state.pos);
      spawnParticle(tip, new THREE.Vector3(0, 0, 0), 0xffffff, 0.22, 0.35);
    });
  }

  updateWaypointsAndObjectives(surface);
  audio.update(state.engineRpm, state.airspeed, true);
}

function updateWaypointsAndObjectives(surface) {
  const wpt = state.waypoints[state.currentWptIndex];
  const objEl = document.getElementById('hud-objective-text');
  if (!wpt) return;

  const distMeters = state.pos.distanceTo(wpt.pos);

  if (wpt.type === 'ring') {
    const ring = checkpointRings[wpt.ringIndex];
    const pulse = 1 + Math.sin(state.missionTime * 6) * 0.05;
    ring.mesh.scale.set(pulse, pulse, pulse);

    if (distMeters < ring.radius + 14) {
      ring.passed = true;
      ring.mesh.visible = false;
      audio.ringChime();
      state.score += 300;
      state.currentWptIndex++;
      if (state.missionId === 'ring_slalom' && state.currentWptIndex >= state.waypoints.length) {
        const bonus = Math.max(0, Math.round((state.timeLimit - state.missionTime) * 15));
        state.score += bonus;
        triggerMissionEnd(
          true,
          'Slalom Course Cleared!',
          `All 10 aerial gates cleared with ${Math.max(0, Math.round(state.timeLimit - state.missionTime))}s remaining!`
        );
      }
      return;
    }
    if (!state.hasTakenOff) {
      objEl.textContent = 'Set Throttle 100%, accelerate past 65 KTS & pull back [S/↓] to climb';
    } else if (state.gearDown && state.pos.y > 45) {
      objEl.textContent = `Retract Landing Gear [G] and fly through ${wpt.name}`;
    } else {
      objEl.textContent = `Fly through ${wpt.name} (${state.currentWptIndex + 1}/${checkpointRings.length})`;
    }
  } else if (wpt.type === 'land') {
    if (!state.gearDown) {
      objEl.textContent = 'FINAL APPROACH: Press [G] to deploy Landing Gear & align with RWY 27';
    } else if (!state.onGround) {
      objEl.textContent = 'Reduce throttle, flare gently & touch down on Coral Atoll Runway 27';
    } else if (surface.onRunway && state.airspeed > 12) {
      objEl.textContent = 'Touchdown confirmed! Hold [B] Wheel Brakes to stop completely';
    } else if (surface.onRunway && state.airspeed <= 12) {
      state.score += 800;
      triggerMissionEnd(
        true,
        'Island Hopper Complete!',
        'Successful takeoff, archipelago navigation, and precision runway landing!'
      );
    }
  } else {
    objEl.textContent = 'Free Flight: Explore the archipelago or practice landings at either airport';
  }
}
