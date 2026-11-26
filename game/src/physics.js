// The flight model, stepped once per frame while playing. The step is
// decomposed into power, controls, speed, attitude, movement and contact
// so each piece can be read on its own; together they reproduce the
// handling the missions were tuned around: spool the turboprops, steer
// with the nose wheel, rotate past 62 knots, mind the stall below 52,
// and arrive gently or not at all.

function updateFlightPhysics(dt) {
  if (state.screen !== 'playing') return;

  state.missionTime += dt;
  if (state.timeLimit > 0 && state.missionTime >= state.timeLimit) {
    triggerMissionEnd(false, 'Time Expired!', 'You ran out of time before completing the slalom course.');
    return;
  }

  stepPower(dt);
  const input = readControls();
  stepSpeed(dt);
  stepAttitude(dt, input);
  stepMove(dt);
  const surface = stepContact();
  if (surface === null) return; // the flight ended inside the contact step

  aircraft.position.copy(state.pos);
  aircraft.quaternion.copy(state.quat);
  spawnWingtipTrails();

  updateWaypointsAndObjectives(surface);
  audio.update(state.engineRpm, state.airspeed, true);
}

// Throttle keys (Shift/R up, Ctrl/F down), RPM spool, gear swing, prop spin.
function stepPower(dt) {
  const up = keys['ShiftLeft'] || keys['ShiftRight'] || keys['KeyR'];
  const down = keys['ControlLeft'] || keys['ControlRight'] || keys['KeyF'];
  if (up) state.throttle = Math.min(1, state.throttle + 0.55 * dt);
  if (down) state.throttle = Math.max(0, state.throttle - 0.55 * dt);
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
}

// Keyboard + optional mouse yoke, with the surfaces mirroring the input.
function readControls() {
  const input = { pitch: 0, roll: 0, yaw: 0 };
  if (keys['KeyS'] || keys['ArrowDown']) input.pitch += 1; // pull back
  if (keys['KeyW'] || keys['ArrowUp']) input.pitch -= 1; // push forward
  if (keys['KeyA'] || keys['ArrowLeft']) input.roll += 1;
  if (keys['KeyD'] || keys['ArrowRight']) input.roll -= 1;
  if (keys['KeyQ']) input.yaw += 1;
  if (keys['KeyE']) input.yaw -= 1;

  if (state.mouseYokeEnabled) {
    input.roll = THREE.MathUtils.clamp(-state.mouseNormX * 1.35, -1, 1);
    input.pitch = THREE.MathUtils.clamp(state.mouseNormY * 1.35, -1, 1);
  }
  if (state.invertPitch) input.pitch = -input.pitch;

  if (controlSurfaces.elevator) {
    controlSurfaces.elevator.rotation.x = -input.pitch * 0.35;
    controlSurfaces.leftAileron.rotation.x = input.roll * 0.35;
    controlSurfaces.rightAileron.rotation.x = -input.roll * 0.35;
    controlSurfaces.rudder.rotation.y = input.yaw * 0.35;
  }
  return input;
}

// Longitudinal balance in knots per second.
function stepSpeed(dt) {
  const thrust = state.engineRpm * 34.0;
  const parasite = 0.00135 * state.airspeed * state.airspeed;
  const gear = state.gearAnim * 4.5;
  const brakes = state.brakesActive ? (state.onGround ? 38.0 : 14.0) : 0.0;
  const slope = state.onGround ? 0 : -Math.sin(state.euler.x) * 24.0;
  const accel = thrust - parasite - gear - brakes + slope;
  state.airspeed = Math.max(0, Math.min(215, state.airspeed + accel * dt));
}

function stepAttitude(dt, input) {
  if (state.onGround) {
    state.euler.z *= Math.max(0, 1 - dt * 6);
    const steerAuthority = Math.min(1, state.airspeed / 25);
    state.euler.y += (input.roll + input.yaw * 0.7) * 0.75 * steerAuthority * dt;
    const canRotate = state.airspeed > 62 && input.pitch > 0;
    if (canRotate) {
      state.euler.x = Math.min(0.24, state.euler.x + input.pitch * 0.45 * dt);
    } else {
      state.euler.x *= Math.max(0, 1 - dt * 4);
    }
  } else {
    const authority = THREE.MathUtils.clamp(state.airspeed / 75, 0.28, 1.15);
    state.isStalling =
      state.airspeed < 52 || (state.airspeed < 66 && state.euler.x > 0.48);
    if (state.isStalling) {
      state.euler.x -= 0.32 * dt;
      state.euler.z += input.roll * 0.65 * dt;
      audio.warningBeep();
    } else {
      state.euler.x += input.pitch * 0.88 * authority * dt;
      state.euler.z += input.roll * 1.45 * authority * dt;
    }
    const turnRate = Math.sin(state.euler.z) * 0.62 * authority;
    state.euler.y += (turnRate + input.yaw * 0.42 * authority) * dt;
    state.euler.x = THREE.MathUtils.clamp(state.euler.x, -1.15, 1.15);
  }
  state.quat.setFromEuler(state.euler);
}

function stepMove(dt) {
  const nose = new THREE.Vector3(0, 0, -1).applyQuaternion(state.quat);
  const prevY = state.pos.y;
  state.pos.addScaledVector(nose, state.airspeed * 0.72 * dt);

  if (!state.onGround) {
    const lift = THREE.MathUtils.clamp((state.airspeed - 45) / 45, 0, 1.15);
    const bankLoss = Math.abs(Math.sin(state.euler.z)) * 7.5;
    const stallSink = state.isStalling ? 12.0 : 0;
    state.pos.y -= ((1 - lift) * 14.5 + bankLoss + stallSink) * dt;
  }

  const vy = (state.pos.y - prevY) / Math.max(0.001, dt);
  state.verticalSpeedFpm = vy * 3.28084 * 60;
}

// Ground, runway and water contact with landing evaluation. Returns the
// surface the aircraft is over, or null when the flight just ended.
function stepContact() {
  const surface = getSurfaceInfo(state.pos.x, state.pos.z);
  const gearOffset = state.gearDown ? 2.3 : 1.35;
  const contactY = surface.height + gearOffset;

  if (state.pos.y > contactY) {
    if (state.onGround && state.pos.y > contactY + 0.4) {
      state.onGround = false;
      state.hasTakenOff = true;
      state.score += 250;
    }
    return surface;
  }

  if (surface.isWater) {
    endInCrash('Ocean Ditching!', 'Your aircraft impacted the open water.');
    return null;
  }

  if (state.onGround) {
    state.pos.y = contactY;
    if (state.airspeed > 35 && state.brakesActive && Math.random() < 0.35) {
      spawnTireSmoke();
    }
    return surface;
  }

  // First touch after a flight: judge the arrival.
  const sinkRate = Math.abs(state.verticalSpeedFpm);
  const bankDeg = Math.abs(THREE.MathUtils.radToDeg(state.euler.z));
  if (!state.gearDown) {
    endInCrash('Gear-Up Belly Crash!', 'Always deploy Landing Gear [G] before touching down.');
    return null;
  }
  if (sinkRate > 920 || bankDeg > 24) {
    endInCrash(
      'Hard Landing Crash!',
      `Vertical descent rate (${Math.round(sinkRate)} FPM) or bank angle exceeded structural limits.`
    );
    return null;
  }

  state.touchdownRateFpm = -sinkRate;
  state.onGround = true;
  state.pos.y = contactY;
  audio.touchdownThump();
  for (let i = 0; i < 8; i++) spawnTireSmoke();
  return surface;
}

function endInCrash(title, subtitle) {
  spawnExplosion(state.pos);
  audio.crashBurst();
  triggerMissionEnd(false, title, subtitle);
}

function spawnWingtipTrails() {
  if (state.airspeed <= 140 || Math.random() >= 0.45) return;
  [-9.6, 9.6].forEach((wx) => {
    const tip = new THREE.Vector3(wx, 0.7, 0.6).applyQuaternion(state.quat).add(state.pos);
    spawnParticle(tip, new THREE.Vector3(0, 0, 0), 0xffffff, 0.22, 0.35);
  });
}

function updateWaypointsAndObjectives(surface) {
  const wpt = state.waypoints[state.currentWptIndex];
  const objEl = document.getElementById('hud-objective-text');
  if (!wpt) return;

  if (wpt.type === 'ring') {
    objEl.textContent = ringObjective(wpt);
    chaseRing(wpt);
  } else if (wpt.type === 'land') {
    objEl.textContent = landingObjective(surface);
    if (surface.onRunway && state.onGround && state.airspeed <= 12) {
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

function ringObjective(wpt) {
  if (!state.hasTakenOff) {
    return 'Set Throttle 100%, accelerate past 65 KTS & pull back [S/↓] to climb';
  }
  if (state.gearDown && state.pos.y > 45) {
    return `Retract Landing Gear [G] and fly through ${wpt.name}`;
  }
  return `Fly through ${wpt.name} (${state.currentWptIndex + 1}/${checkpointRings.length})`;
}

function chaseRing(wpt) {
  const ring = checkpointRings[wpt.ringIndex];
  const pulse = 1 + Math.sin(state.missionTime * 6) * 0.05;
  ring.mesh.scale.set(pulse, pulse, pulse);
  if (state.pos.distanceTo(wpt.pos) >= ring.radius + 14) return;

  ring.passed = true;
  ring.mesh.visible = false;
  audio.ringChime();
  state.score += 300;
  state.currentWptIndex++;

  const finishedSlalom =
    state.missionId === 'ring_slalom' && state.currentWptIndex >= state.waypoints.length;
  if (finishedSlalom) {
    const secondsLeft = Math.max(0, Math.round(state.timeLimit - state.missionTime));
    state.score += Math.max(0, Math.round((state.timeLimit - state.missionTime) * 15));
    triggerMissionEnd(
      true,
      'Slalom Course Cleared!',
      `All 10 aerial gates cleared with ${secondsLeft}s remaining!`
    );
  }
}

function landingObjective(surface) {
  if (!state.gearDown) {
    return 'FINAL APPROACH: Press [G] to deploy Landing Gear & align with RWY 27';
  }
  if (!state.onGround) {
    return 'Reduce throttle, flare gently & touch down on Coral Atoll Runway 27';
  }
  if (surface.onRunway && state.airspeed > 12) {
    return 'Touchdown confirmed! Hold [B] Wheel Brakes to stop completely';
  }
  return 'Fly through the final gate to begin your approach';
}
