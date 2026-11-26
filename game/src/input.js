// Input wiring: keyboard flight controls and toggles, the clickable HUD
// buttons, the draggable throttle quadrant, the mouse yoke, and the
// drag-to-orbit inspection camera.

function setupEventListeners() {
  window.addEventListener('resize', () => {
    if (!renderer || !camera) return;
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  window.addEventListener('keydown', (e) => {
    keys[e.code] = true;
    if (state.screen !== 'playing') return;
    if (e.code === 'KeyG') {
      state.gearDown = !state.gearDown;
      audio.gearServo(state.gearDown);
      updateControlsUI();
    } else if (e.code === 'KeyB') {
      state.brakesActive = true;
      updateControlsUI();
    } else if (e.code === 'KeyC') {
      state.cameraMode = (state.cameraMode + 1) % 3;
      updateControlsUI();
    } else if (e.code === 'KeyM') {
      state.mouseYokeEnabled = !state.mouseYokeEnabled;
      updateControlsUI();
    } else if (e.code === 'KeyI') {
      state.invertPitch = !state.invertPitch;
      updateControlsUI();
    }
  });

  window.addEventListener('keyup', (e) => {
    keys[e.code] = false;
    if (e.code === 'KeyB') {
      state.brakesActive = false;
      updateControlsUI();
    }
  });

  const on = (id, fn) => document.getElementById(id).addEventListener('click', fn);
  on('btn-cam', () => {
    state.cameraMode = (state.cameraMode + 1) % 3;
    updateControlsUI();
  });
  on('btn-mouse-yoke', () => {
    state.mouseYokeEnabled = !state.mouseYokeEnabled;
    updateControlsUI();
  });
  on('btn-invert-pitch', () => {
    state.invertPitch = !state.invertPitch;
    updateControlsUI();
  });
  on('btn-airspawn', airSpawnFreeFlight);
  on('btn-sound', (e) => {
    audio.boot();
    e.currentTarget.textContent = audio.toggleMute() ? '🔊' : '🔇';
  });
  on('btn-menu', returnToMenu);
  on('btn-gear', () => {
    state.gearDown = !state.gearDown;
    audio.gearServo(state.gearDown);
    updateControlsUI();
  });
  on('btn-brake', () => {
    state.brakesActive = !state.brakesActive;
    updateControlsUI();
  });

  // Throttle quadrant: drag (or tap) anywhere on the track to set power.
  const track = document.getElementById('throttle-track');
  const setFromPointer = (clientY) => {
    const rect = track.getBoundingClientRect();
    state.throttle = 1 - THREE.MathUtils.clamp((clientY - rect.top) / rect.height, 0, 1);
  };
  track.addEventListener('mousedown', (e) => {
    state.isDraggingThrottle = true;
    setFromPointer(e.clientY);
  });
  track.addEventListener('touchstart', (e) => {
    state.isDraggingThrottle = true;
    if (e.touches[0]) setFromPointer(e.touches[0].clientY);
  }, { passive: true });

  window.addEventListener('mousemove', (e) => {
    if (state.isDraggingThrottle) setFromPointer(e.clientY);
    if (state.isDraggingOrbit && state.cameraMode === 2) {
      state.orbitYaw -= (e.clientX - state.lastPointerX) * 0.008;
      state.orbitPitch = THREE.MathUtils.clamp(
        state.orbitPitch + (e.clientY - state.lastPointerY) * 0.008, -0.1, 1.2
      );
      state.lastPointerX = e.clientX;
      state.lastPointerY = e.clientY;
    }
    if (state.mouseYokeEnabled && state.screen === 'playing') {
      state.mouseNormX = (e.clientX / window.innerWidth) * 2 - 1;
      state.mouseNormY = (e.clientY / window.innerHeight) * 2 - 1;
      const cursor = document.getElementById('mouse-yoke-cursor');
      cursor.style.left = `${e.clientX}px`;
      cursor.style.top = `${e.clientY}px`;
    }
  });

  window.addEventListener('touchmove', (e) => {
    if (state.isDraggingThrottle && e.touches[0]) setFromPointer(e.touches[0].clientY);
  }, { passive: true });

  const endDrag = () => {
    state.isDraggingThrottle = false;
    state.isDraggingOrbit = false;
  };
  window.addEventListener('mouseup', endDrag);
  window.addEventListener('touchend', endDrag);

  document.getElementById('game-canvas').addEventListener('mousedown', (e) => {
    if (state.cameraMode === 2) {
      state.isDraggingOrbit = true;
      state.lastPointerX = e.clientX;
      state.lastPointerY = e.clientY;
    }
  });
}
