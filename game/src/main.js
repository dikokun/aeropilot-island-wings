// Frame loop and boot. Ocean shimmer and cloud drift run even on the menu
// screen so the world behind the glass panels stays alive; physics, camera,
// particles and HUD step every frame and no-op when they should.

let lastFrameTime = performance.now();

function animate() {
  requestAnimationFrame(animate);

  const now = performance.now();
  const dt = Math.min(0.05, (now - lastFrameTime) / 1000);
  lastFrameTime = now;

  if (waterMesh && waterMesh.material.map) {
    waterMesh.material.map.offset.x += dt * 0.06;
    waterMesh.material.map.offset.y += dt * 0.04;
  }
  if (cloudGroup) {
    cloudGroup.children.forEach((cluster) => {
      cluster.position.x += dt * 3.5;
      if (cluster.position.x > 6200) cluster.position.x = -1200;
    });
  }

  updateFlightPhysics(dt);
  updateCamera(dt);
  updateParticles(dt);
  updateHUD();

  renderer.render(scene, camera);
}

// Screenshot staging for the entry's stills (?shot=<name>): each pose is a
// real game state the physics would reach in play, set up directly so the
// captures show genuine HUD, lighting and geometry.
function stageShot(name) {
  if (name === 'takeoff') {
    startMission('island_hopper');
    state.pos.set(240, 58, -6);
    state.euler.set(0.13, -Math.PI / 2, 0, 'YXZ');
    state.quat.setFromEuler(state.euler);
    state.airspeed = 108;
    state.throttle = 1;
    state.engineRpm = 1;
    state.gearAnim = 0.55;
    state.onGround = false;
    state.hasTakenOff = true;
  } else if (name === 'rings') {
    startMission('ring_slalom');
    state.pos.set(520, 158, -95);
    state.euler.set(0.02, -Math.PI / 2, -0.12, 'YXZ');
    state.quat.setFromEuler(state.euler);
  } else if (name === 'approach') {
    startMission('island_hopper');
    state.pos.set(3560, 62, -1448);
    state.euler.set(-0.03, -Math.PI / 2, 0, 'YXZ');
    state.quat.setFromEuler(state.euler);
    state.airspeed = 92;
    state.throttle = 0.34;
    state.engineRpm = 0.4;
    state.onGround = false;
    state.hasTakenOff = true;
    state.currentWptIndex = 4;
  }
  if (name !== 'menu') {
    aircraft.position.copy(state.pos);
    aircraft.quaternion.copy(state.quat);
    const back = new THREE.Vector3(0, 4.4, 17.5).applyQuaternion(state.quat);
    camera.position.copy(state.pos).add(back);
    camera.lookAt(new THREE.Vector3(0, 1.2, -28).applyQuaternion(state.quat).add(state.pos));
  }
}

window.onload = function () {
  initScene();
  setupEventListeners();
  setupMission('island_hopper');
  const shot = new URLSearchParams(window.location.search).get('shot');
  if (shot) stageShot(shot);
  animate();
  window.__AP_READY__ = true;
};
