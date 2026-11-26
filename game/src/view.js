// Presentation: the three cameras, particle ageing, the glass-cockpit HUD
// (instruments, compass tape, artificial horizon, waypoint projection,
// warning banners), the mini radar, and the control-state labels.
// A one-letter DOM helper keeps the instrument writes short.

const el = (id) => document.getElementById(id);

function updateCamera(dt) {
  if (!aircraft) return;

  if (state.screen === 'menu') {
    // Slow scenic orbit around the parked aircraft.
    const t = performance.now() * 0.00025;
    camera.position.set(
      state.pos.x + Math.cos(t) * 28,
      state.pos.y + 9,
      state.pos.z + Math.sin(t) * 28
    );
    camera.lookAt(state.pos.x, state.pos.y + 1.5, state.pos.z);
    return;
  }

  if (state.cameraMode === 0) {
    chaseCamera(dt);
  } else if (state.cameraMode === 1) {
    cockpitCamera();
  } else {
    orbitCamera();
  }

  // The shadow frustum follows the aircraft so shadows stay crisp.
  sunLight.position.set(state.pos.x + 800, 1400, state.pos.z + 600);
  sunLight.target.position.copy(state.pos);
  sunLight.target.updateMatrixWorld();
}

function chaseCamera(dt) {
  const offset = new THREE.Vector3(0, 4.4, 17.5).applyQuaternion(state.quat);
  const desired = state.pos.clone().add(offset);
  const floor = getSurfaceInfo(desired.x, desired.z).height + 1.5;
  desired.y = Math.max(floor, desired.y);
  camera.position.lerp(desired, Math.min(1, dt * 9.5));
  const look = new THREE.Vector3(0, 1.2, -28).applyQuaternion(state.quat).add(state.pos);
  camera.lookAt(look);
  // FOV widens with speed for a sense of pace.
  const fovTarget = 60 + (state.airspeed / 200) * 14;
  camera.fov += (fovTarget - camera.fov) * Math.min(1, dt * 4);
  camera.updateProjectionMatrix();
}

function cockpitCamera() {
  const eye = new THREE.Vector3(0, 1.15, -5.2).applyQuaternion(state.quat);
  camera.position.copy(state.pos).add(eye);
  const ahead = new THREE.Vector3(0, 0.7, -50).applyQuaternion(state.quat).add(state.pos);
  camera.up.set(0, 1, 0).applyQuaternion(state.quat);
  camera.lookAt(ahead);
  camera.up.set(0, 1, 0);
}

function orbitCamera() {
  const radius = 24;
  const cosP = Math.cos(state.orbitPitch);
  camera.position.set(
    state.pos.x + Math.sin(state.orbitYaw) * cosP * radius,
    Math.max(2, state.pos.y + Math.sin(state.orbitPitch) * radius),
    state.pos.z + Math.cos(state.orbitYaw) * cosP * radius
  );
  camera.lookAt(state.pos);
}

function updateParticles(dt) {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.life -= dt;
    if (p.life <= 0) {
      scene.remove(p.mesh);
      particles.splice(i, 1);
      continue;
    }
    p.mesh.position.addScaledVector(p.vel, dt);
    const frac = p.life / p.maxLife;
    p.mesh.material.opacity = frac * 0.85;
    p.mesh.scale.setScalar(1 + (1 - frac) * 1.4);
  }
}

function headingDegrees() {
  let hdg = Math.round((-THREE.MathUtils.radToDeg(state.euler.y)) % 360);
  if (hdg < 0) hdg += 360;
  return hdg;
}

function pad2(n) {
  return n.toString().padStart(2, '0');
}

function updateHUD() {
  if (state.screen !== 'playing') return;
  writeClockAndScore();
  const aglFeet = writeInstruments();
  const hdg = writeCompass();
  writeWaypointHud(hdg);
  writeWarnings(aglFeet);
  drawMiniRadar(hdg);
}

function writeClockAndScore() {
  const shown = state.timeLimit > 0
    ? Math.max(0, state.timeLimit - state.missionTime)
    : state.missionTime;
  el('hud-timer').textContent = `${pad2(Math.floor(shown / 60))}:${pad2(Math.floor(shown % 60))}`;
  el('hud-score').textContent = Math.round(state.score);
}

function writeInstruments() {
  const surface = getSurfaceInfo(state.pos.x, state.pos.z);
  const clearance = state.gearDown ? 2.3 : 1.35;
  const aglFeet = Math.max(0, Math.round((state.pos.y - surface.height - clearance) * 3.28084));
  el('hud-speed-val').textContent = Math.round(state.airspeed);
  el('hud-alt-val').textContent = aglFeet.toLocaleString();
  el('hud-vs-val').textContent = `${Math.round(state.verticalSpeedFpm)} FPM`;
  const pct = Math.round(state.throttle * 100);
  el('hud-throttle-val').textContent = `${pct}%`;
  el('throttle-fill').style.height = `${pct}%`;
  return aglFeet;
}

function writeCompass() {
  const hdg = headingDegrees();
  const text = hdg.toString().padStart(3, '0') + '°';
  el('hud-hdg-val').textContent = text;
  el('hud-hdg-mobile').textContent = text;
  el('hud-hdg-left').textContent = ((hdg + 350) % 360).toString().padStart(3, '0');
  el('hud-hdg-right').textContent = ((hdg + 10) % 360).toString().padStart(3, '0');
  const bankDeg = THREE.MathUtils.radToDeg(state.euler.z);
  const pitchPx = THREE.MathUtils.clamp(THREE.MathUtils.radToDeg(state.euler.x) * 2.2, -55, 55);
  el('artificial-horizon').style.transform = `rotate(${bankDeg}deg)`;
  el('horizon-bar').style.transform = `translateY(${pitchPx}px)`;
  return hdg;
}

function writeWaypointHud(hdg) {
  const wpt = state.waypoints[state.currentWptIndex];
  if (!wpt) return;
  const marker = el('wpt-screen-marker');
  const distM = state.pos.distanceTo(wpt.pos);
  el('hud-wpt-name').textContent = wpt.name;
  el('hud-wpt-dist').textContent = distM < 1000
    ? `${Math.round(distM)} m`
    : `${(distM / 1852).toFixed(1)} NM`;

  // Bearing bug on the compass tape.
  let target = Math.round(THREE.MathUtils.radToDeg(Math.atan2(
    wpt.pos.x - state.pos.x,
    -(wpt.pos.z - state.pos.z)
  )));
  if (target < 0) target += 360;
  let rel = target - hdg;
  if (rel > 180) rel -= 360;
  if (rel < -180) rel += 360;
  el('hud-wpt-bearing-dot').style.left = `${THREE.MathUtils.clamp(50 + (rel / 90) * 50, 4, 96)}%`;

  // Project the 3D waypoint into screen space for the diamond marker.
  const proj = wpt.pos.clone().project(camera);
  let sx = (proj.x * 0.5 + 0.5) * window.innerWidth;
  let sy = (-proj.y * 0.5 + 0.5) * window.innerHeight;
  if (proj.z > 1) {
    sx = window.innerWidth - sx;
    sy = window.innerHeight - 90;
  }
  marker.style.left = `${THREE.MathUtils.clamp(sx, 48, window.innerWidth - 48)}px`;
  marker.style.top = `${THREE.MathUtils.clamp(sy, 72, window.innerHeight - 95)}px`;
  el('wpt-marker-label').textContent = `${wpt.name} • ${Math.round(distM)}m`;
}

function writeWarnings(aglFeet) {
  const warn = el('hud-warning-banner');
  let message = null;
  if (state.isStalling) {
    message = '⚠️ STALL WARNING — PUSH NOSE DOWN & ADD THROTTLE';
  } else if (!state.onGround && aglFeet < 130 && state.verticalSpeedFpm < -650) {
    message = '⚠️ SINK RATE — PULL UP [S / ↓]';
    audio.warningBeep();
  } else if (!state.onGround && aglFeet < 180 && !state.gearDown && state.hasTakenOff) {
    message = '⚠️ LOW ALTITUDE — DEPLOY LANDING GEAR [G]';
  }
  if (message) {
    warn.textContent = message;
    warn.classList.remove('hidden');
  } else {
    warn.classList.add('hidden');
  }
}

function drawMiniRadar(hdgDeg) {
  const rc = el('radar-canvas');
  if (!rc) return;
  const ctx = rc.getContext('2d');
  const cx = rc.width / 2;
  const cy = rc.height / 2;
  const scale = 0.011; // about 4,500 m across the scope

  ctx.clearRect(0, 0, rc.width, rc.height);
  ctx.fillStyle = '#061324';
  ctx.fillRect(0, 0, rc.width, rc.height);

  ctx.strokeStyle = 'rgba(56, 189, 248, 0.22)';
  ctx.lineWidth = 1;
  [22, 44].forEach((r) => {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  });

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-THREE.MathUtils.degToRad(hdgDeg));

  ctx.fillStyle = 'rgba(34, 197, 94, 0.55)';
  islandsData.forEach((isl) => {
    ctx.beginPath();
    ctx.arc(
      (isl.x - state.pos.x) * scale,
      (isl.z - state.pos.z) * scale,
      Math.max(3, isl.radius * scale),
      0,
      Math.PI * 2
    );
    ctx.fill();
  });

  ctx.fillStyle = '#38bdf8';
  airports.forEach((ap) => {
    ctx.fillRect((ap.cx - state.pos.x) * scale - 5, (ap.cz - state.pos.z) * scale - 2, 10, 4);
  });

  const wpt = state.waypoints[state.currentWptIndex];
  if (wpt) {
    ctx.fillStyle = '#fbbf24';
    ctx.beginPath();
    ctx.arc((wpt.pos.x - state.pos.x) * scale, (wpt.pos.z - state.pos.z) * scale, 3.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Own-ship triangle, always nose-up.
  ctx.fillStyle = '#34d399';
  ctx.beginPath();
  ctx.moveTo(cx, cy - 6);
  ctx.lineTo(cx - 4.5, cy + 5);
  ctx.lineTo(cx + 4.5, cy + 5);
  ctx.closePath();
  ctx.fill();
}

function updateControlsUI() {
  const camNames = ['CHASE', 'COCKPIT', 'ORBIT'];
  el('label-cam').textContent = camNames[state.cameraMode];
  el('label-mouse').textContent = state.mouseYokeEnabled ? 'YOKE: ON' : 'YOKE: OFF';
  el('btn-mouse-yoke').classList.toggle('yoke-active', state.mouseYokeEnabled);
  el('mouse-yoke-cursor').classList.toggle('hidden', !state.mouseYokeEnabled);
  el('label-invert').textContent = state.invertPitch ? 'INV' : 'STD';

  const gearEl = el('hud-gear-status');
  gearEl.textContent = state.gearDown ? 'DOWN' : 'UP';
  gearEl.className = state.gearDown ? 'status-value on-green' : 'status-value';

  const brakeEl = el('hud-brake-status');
  brakeEl.textContent = state.brakesActive ? 'ON' : 'OFF';
  brakeEl.className = state.brakesActive ? 'status-value on-amber' : 'status-value';
}
