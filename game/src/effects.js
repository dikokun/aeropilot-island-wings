// Checkpoint rings and the particle system (tyre smoke on touchdown and
// rollout, wingtip condensation trails, and the crash burst).

function clearCheckpoints() {
  checkpointRings.forEach((ring) => scene.remove(ring.mesh));
  checkpointRings = [];
}

// A ring is a torus with a faint translucent disc so the pilot can judge the
// gate plane from far off. The final runway gate is emerald and a touch
// smaller than the amber course rings.
function createCheckpointRing(pos, isFinalRunwayTarget = false) {
  const group = new THREE.Group();
  group.position.copy(pos);

  const radius = isFinalRunwayTarget ? 34 : 38;
  const colour = isFinalRunwayTarget ? 0x34d399 : 0xfbbf24;
  group.add(new THREE.Mesh(
    new THREE.TorusGeometry(radius, 2.2, 12, 32),
    new THREE.MeshBasicMaterial({ color: colour })
  ));
  const disc = new THREE.Mesh(
    new THREE.CircleGeometry(radius - 2, 24),
    new THREE.MeshBasicMaterial({ color: colour, transparent: true, opacity: 0.12, side: THREE.DoubleSide })
  );
  group.add(disc);

  scene.add(group);
  return { mesh: group, radius, isFinalRunwayTarget, passed: false };
}

function spawnParticle(pos, vel, color, size, life) {
  const mesh = new THREE.Mesh(
    new THREE.DodecahedronGeometry(size, 0),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85 })
  );
  mesh.position.copy(pos);
  scene.add(mesh);
  particles.push({ mesh, vel, life, maxLife: life });
}

function spawnTireSmoke() {
  const offset = new THREE.Vector3((Math.random() - 0.5) * 4, -2.1, 0.5).applyQuaternion(state.quat);
  const pPos = state.pos.clone().add(offset);
  const pVel = new THREE.Vector3((Math.random() - 0.5) * 4, 2 + Math.random() * 3, (Math.random() - 0.5) * 4);
  spawnParticle(pPos, pVel, 0xf1f5f9, 0.85, 0.75);
}

function spawnExplosion(center) {
  const palette = [0xef4444, 0xf97316, 0xfacc15, 0x334155];
  for (let i = 0; i < 42; i++) {
    const vel = new THREE.Vector3(
      (Math.random() - 0.5) * 55,
      8 + Math.random() * 45,
      (Math.random() - 0.5) * 55
    );
    spawnParticle(center.clone(), vel, palette[i % palette.length], 1.2 + Math.random() * 2.4, 1.4 + Math.random() * 0.8);
  }
}
