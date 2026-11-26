// Presentation: the three cameras, particle ageing, the glass-cockpit HUD
// (instruments, compass tape, artificial horizon, waypoint projection,
// warning banners), the mini radar, and the control-state labels.

function updateCamera(dt) {
  if (!aircraft) return;

  if (state.screen === 'menu') {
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
    const offset = new THREE.Vector3(0, 4.4, 17.5).applyQuaternion(state.quat);
    const desired = state.pos.clone().add(offset);
    desired.y = Math.max(getSurfaceInfo(desired.x, desired.z).height + 1.5, desired.y);
    camera.position.lerp(desired, Math.min(1, dt * 9.5));
    const look = new THREE.Vector3(0, 1.2, -28).applyQuaternion(state.quat).add(state.pos);
    camera.lookAt(look);
    const fovTarget = 60 + (state.airspeed / 200) * 14;
    camera.fov += (fovTarget - camera.fov) * Math.min(1, dt * 4);
    camera.updateProjectionMatrix();
  } else if (state.cameraMode === 1) {
    const eye = new THREE.Vector3(0, 1.15, -5.2).applyQuaternion(state.quat);
    camera.position.copy(state.pos).add(eye);
    const ahead = new THREE.Vector3(0, 0.7, -50).applyQuaternion(state.quat).add(state.pos);
    camera.up.set(0, 1, 0).applyQuaternion(state.quat);
    camera.lookAt(ahead);
    camera.up.set(0, 1, 0);
  } else {
    const radius = 24;
    const ox = Math.sin(state.orbitYaw) * Math.cos(state.orbitPitch) * radius;
    const oy = Math.sin(state.orbitPitch) * radius;
    const oz = Math.cos(state.orbitYaw) * Math.cos(state.orbitPitch) * radius;
    camera.position.set(state.pos.x + ox, Math.max(2, state.pos.y + oy), state.pos.z + oz);
    camera.lookAt(state.pos);
  }

  sunLight.position.set(state.pos.x + 800, 1400, state.pos.z + 600);
  sunLight.target.position.copy(state.pos);
  sunLight.target.updateMatrixWorld();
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

function updateHUD() {
  if (state.screen !== 'playing') return;

  const shown = state.timeLimit > 0 ? Math.max(0, state.timeLimit - state.missionTime) : state.missionTime;
  const mm = Math.floor(shown / 60).toString().padStart(2, '0');
  const ss = Math.floor(shown % 60).toString().padStart(2, '0');
  document.getElementById('hud-timer').textContent = `${mm}:${ss}`;
  document.getElementById('hud-score').textContent = Math.round(state.score);

  const surface = getSurfaceInfo(state.pos.x, state.pos.z);
  const gearClearance = state.gearDown ? 2.3 : 1.35;
  const aglFeet = Math.max(0, Math.round((state.pos.y - surface.height - gearClearance) * 3.28084));
  document.getElementById('hud-speed-val').textContent = Math.round(state.airspeed);
  document.getElementById('hud-alt-val').textContent = aglFeet.toLocaleString();
  document.getElementById('hud-vs-val').textContent = `${Math.round(state.verticalSpeedFpm)} FPM`;

  const pct = Math.round(state.throttle * 100);
  document.getElementById('hud-throttle-val').textContent = `${pct}%`;
  document.getElementById('throttle-fill').style.height = `${pct}%`;

  const hdg = headingDegrees();
  const hdgText = hdg.toString().padStart(3, '0') + '°';
  document.getElementById('hud-hdg-val').textContent = hdgText;
  document.getElementById('hud-hdg-mobile').textContent = hdgText;
  document.getElementById('hud-hdg-left').textContent = ((hdg + 350) % 360).toString().padStart(3, '0');
  document.getElementById('hud-hdg-right').textContent = ((hdg + 10) % 360).toString().padStart(3, '0');

  const bankDeg = THREE.MathUtils.radToDeg(state.euler.z);
  const pitchPx = THREE.MathUtils.clamp(THREE.MathUtils.radToDeg(state.euler.x) * 2.2, -55, 55);
  document.getElementById('artificial-horizon').style.transform = `rotate(${bankDeg}deg)`;
  document.getElementById('horizon-bar').style.transform = `translateY(${pitchPx}px)`;

  const wpt = state.waypoints[state.currentWptIndex];
  const marker = document.getElementById('wpt-screen-marker');
  if (wpt) {
    const distM = state.pos.distanceTo(wpt.pos);
    document.getElementById('hud-wpt-name').textContent = wpt.name;
    document.getElementById('hud-wpt-dist').textContent =
      distM < 1000 ? `${Math.round(distM)} m` : `${(distM / 1852).toFixed(1)} NM`;

    const dx = wpt.pos.x - state.pos.x;
    const dz = wpt.pos.z - state.pos.z;
    let target = Math.round(THREE.MathUtils.radToDeg(Math.atan2(dx, -dz)));
    if (target < 0) target += 360;
    let rel = target - hdg;
    if (rel > 180) rel -= 360;
    if (rel < -180) rel += 360;
    const bugPct = THREE.MathUtils.clamp(50 + (rel / 90) * 50, 4, 96);
    document.getElementById('hud-wpt-bearing-dot').style.left = `${bugPct}%`;

    const proj = wpt.pos.clone().project(camera);
    let sx = (proj.x * 0.5 + 0.5) * window.innerWidth;
    let sy = (-proj.y * 0.5 + 0.5) * window.innerHeight;
    if (proj.z > 1) {
      sx = window.innerWidth - sx;
      sy = window.innerHeight - 90;
    }
    marker.style.left = `${THREE.MathUtils.clamp(sx, 48, window.innerWidth - 48)}px`;
    marker.style.top = `${THREE.MathUtils.clamp(sy, 72, window.innerHeight - 95)}px`;
    document.getElementById('wpt-marker-label').textContent = `${wpt.name} • ${Math.round(distM)}m`;
  }

  const warn = document.getElementById('hud-warning-banner');
  if (state.isStalling) {
    warn.textContent = '⚠️ STALL WARNING — PUSH NOSE DOWN & ADD THROTTLE';
    warn.classList.remove('hidden');
  } else if (!state.onGround && aglFeet < 130 && state.verticalSpeedFpm < -650) {
    warn.textContent = '⚠️ SINK RATE — PULL UP [S / ↓]';
    warn.classList.remove('hidden');
    audio.warningBeep();
  } else if (!state.onGround && aglFeet < 180 && !state.gearDown && state.hasTakenOff) {
    warn.textContent = '⚠️ LOW ALTITUDE — DEPLOY LANDING GEAR [G]';
    warn.classList.remove('hidden');
  } else {
    warn.classList.add('hidden');
  }

  drawMiniRadar(hdg);
}

function drawMiniRadar(hdgDeg) {
  const rc = document.getElementById('radar-canvas');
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
    ctx.arc((isl.x - state.pos.x) * scale, (isl.z - state.pos.z) * scale, Math.max(3, isl.radius * scale), 0, Math.PI * 2);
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
  document.getElementById('label-cam').textContent = camNames[state.cameraMode];
  document.getElementById('label-mouse').textContent = state.mouseYokeEnabled ? 'YOKE: ON' : 'YOKE: OFF';
  document.getElementById('btn-mouse-yoke').classList.toggle('border-sky-400', state.mouseYokeEnabled);
  document.getElementById('mouse-yoke-cursor').classList.toggle('hidden', !state.mouseYokeEnabled);
  document.getElementById('label-invert').textContent = state.invertPitch ? 'INV' : 'STD';

  const gearEl = document.getElementById('hud-gear-status');
  gearEl.textContent = state.gearDown ? 'DOWN' : 'UP';
  gearEl.className = state.gearDown
    ? 'text-xs sm:text-sm font-mono font-bold text-emerald-400 mt-0.5'
    : 'text-xs sm:text-sm font-mono font-bold text-slate-400 mt-0.5';

  const brakeEl = document.getElementById('hud-brake-status');
  brakeEl.textContent = state.brakesActive ? 'ON' : 'OFF';
  brakeEl.className = state.brakesActive
    ? 'text-xs sm:text-sm font-mono font-bold text-amber-400 mt-0.5'
    : 'text-xs sm:text-sm font-mono font-bold text-slate-400 mt-0.5';
}
