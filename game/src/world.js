// World building: renderer/scene setup, the ocean, two full airports
// (Emerald Bay departure, Coral Atoll destination), six scenic volcanic
// islands, drifting cloud clusters, and the twin-turboprop aircraft model
// with animated control surfaces, propellers and retractable gear.
// Aircraft convention: nose toward -Z, right wing +X, up +Y.

function initScene() {
  const canvas = document.getElementById('game-canvas');
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x6ec6ff);
  scene.fog = new THREE.FogExp2(0x8fd3ff, 0.000145);

  camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.5, 14000);

  scene.add(new THREE.HemisphereLight(0xdbeafe, 0x1e3a5f, 0.85));

  sunLight = new THREE.DirectionalLight(0xfffbeb, 1.25);
  sunLight.position.set(1200, 1800, 900);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.width = 2048;
  sunLight.shadow.mapSize.height = 2048;
  sunLight.shadow.camera.near = 100;
  sunLight.shadow.camera.far = 5500;
  const shadowSpan = 900;
  sunLight.shadow.camera.left = -shadowSpan;
  sunLight.shadow.camera.right = shadowSpan;
  sunLight.shadow.camera.top = shadowSpan;
  sunLight.shadow.camera.bottom = -shadowSpan;
  scene.add(sunLight);
  scene.add(sunLight.target);

  buildOcean();
  buildArchipelago();
  buildClouds();
  buildAircraft();
}

function buildOcean() {
  const mat = new THREE.MeshStandardMaterial({
    map: paintWaterTexture(),
    color: 0x0284c7,
    roughness: 0.28,
    metalness: 0.35
  });
  waterMesh = new THREE.Mesh(new THREE.PlaneGeometry(32000, 32000), mat);
  waterMesh.rotation.x = -Math.PI / 2;
  waterMesh.receiveShadow = true;
  scene.add(waterMesh);
}

// One airport island: beach slab, grass plateau, side hills, a 760 m runway
// with edge/approach lights and PAPI boxes, tower, hangars, and — for the
// destination — a tall translucent beacon pillar visible for miles.
// headingRad orients the strip: 0 = north (-Z), -PI/2 = east (+X).
function createAirport(cfg) {
  const group = new THREE.Group();
  group.position.set(cfg.cx, 0, cfg.cz);
  group.rotation.y = cfg.headingRad;

  const groundY = 4.0;
  const islandW = 540;
  const islandL = 1150;
  const rwyW = 42;
  const rwyL = 760;

  const beach = new THREE.Mesh(
    new THREE.BoxGeometry(islandW + 90, 2.2, islandL + 90),
    new THREE.MeshStandardMaterial({ color: 0xfde68a, roughness: 0.9 })
  );
  beach.position.y = 1.1;
  beach.receiveShadow = true;
  group.add(beach);

  const grass = new THREE.Mesh(
    new THREE.BoxGeometry(islandW, 2.0, islandL),
    new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.85 })
  );
  grass.position.y = 3.0;
  grass.receiveShadow = true;
  group.add(grass);

  const hillMat = new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.9, flatShading: true });
  [[-195, -260, 75, 45], [-210, 180, 95, 65], [205, -140, 68, 38]].forEach(([hx, hz, rad, h]) => {
    const hill = new THREE.Mesh(new THREE.ConeGeometry(rad, h, 7), hillMat);
    hill.position.set(hx, groundY + h * 0.45, hz);
    hill.castShadow = true;
    hill.receiveShadow = true;
    group.add(hill);
  });

  const runway = new THREE.Mesh(
    new THREE.BoxGeometry(rwyW, 0.35, rwyL),
    new THREE.MeshStandardMaterial({ map: paintRunwayTexture(cfg.rwyStartLabel, cfg.rwyEndLabel), roughness: 0.75 })
  );
  runway.position.set(0, groundY + 0.15, 0);
  runway.receiveShadow = true;
  group.add(runway);

  const bulbGeo = new THREE.SphereGeometry(0.9, 6, 6);
  const edgeMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
  for (let z = -rwyL / 2; z <= rwyL / 2; z += 45) {
    const left = new THREE.Mesh(bulbGeo, edgeMat);
    left.position.set(-rwyW / 2 - 1.5, groundY + 0.6, z);
    const right = new THREE.Mesh(bulbGeo, edgeMat);
    right.position.set(rwyW / 2 + 1.5, groundY + 0.6, z);
    group.add(left, right);
  }
  const leadMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
  for (let step = 1; step <= 5; step++) {
    const lead = new THREE.Mesh(new THREE.SphereGeometry(1.3, 8, 8), leadMat);
    lead.position.set(0, groundY + 0.8, rwyL / 2 + step * 28);
    group.add(lead);
  }

  [0xef4444, 0xef4444, 0xf8fafc, 0xf8fafc].forEach((colour, i) => {
    const papi = new THREE.Mesh(
      new THREE.BoxGeometry(1.8, 1.2, 1.8),
      new THREE.MeshBasicMaterial({ color: colour })
    );
    papi.position.set(-rwyW / 2 - 8 - i * 3.2, groundY + 0.8, rwyL / 2 - 130);
    group.add(papi);
  });

  const tower = new THREE.Mesh(
    new THREE.CylinderGeometry(5, 7, 34, 8),
    new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.5 })
  );
  tower.position.set(62, groundY + 17, -40);
  tower.castShadow = true;
  group.add(tower);
  const cab = new THREE.Mesh(
    new THREE.CylinderGeometry(9.5, 7.5, 8, 8),
    new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.2, metalness: 0.7 })
  );
  cab.position.set(62, groundY + 37, -40);
  group.add(cab);

  const hangarMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.6 });
  for (let i = 0; i < 2; i++) {
    const hangar = new THREE.Mesh(new THREE.BoxGeometry(34, 14, 44), hangarMat);
    hangar.position.set(72, groundY + 7, 45 + i * 62);
    hangar.castShadow = true;
    hangar.receiveShadow = true;
    group.add(hangar);
  }

  if (cfg.isDestination) {
    const beacon = new THREE.Mesh(
      new THREE.CylinderGeometry(2.5, 2.5, 420, 12, 1, true),
      new THREE.MeshBasicMaterial({ color: 0x34d399, transparent: true, opacity: 0.22, side: THREE.DoubleSide })
    );
    beacon.position.set(0, groundY + 210, 0);
    group.add(beacon);
  }

  scene.add(group);
  airports.push({
    name: cfg.name,
    cx: cfg.cx,
    cz: cfg.cz,
    headingRad: cfg.headingRad,
    groundY: groundY + 0.35,
    islandW,
    islandL,
    rwyW,
    rwyL
  });
}

function buildArchipelago() {
  createAirport({
    name: 'Emerald Bay Intl (RWY 09)',
    cx: 0, cz: 0,
    headingRad: -Math.PI / 2,
    rwyStartLabel: '09', rwyEndLabel: '27',
    isDestination: false
  });
  createAirport({
    name: 'Coral Atoll Airport (RWY 27)',
    cx: 4300, cz: -1450,
    headingRad: -Math.PI / 2,
    rwyStartLabel: '09', rwyEndLabel: '27',
    isDestination: true
  });

  const scenic = [
    { x: 1150, z: -220, radius: 290, height: 155, hasLighthouse: true },
    { x: 2150, z: 320, radius: 360, height: 220, hasLighthouse: false },
    { x: 2450, z: -780, radius: 320, height: 195, hasLighthouse: false },
    { x: 3350, z: -480, radius: 270, height: 140, hasLighthouse: true },
    { x: 1650, z: -1350, radius: 410, height: 260, hasLighthouse: false },
    { x: 3650, z: -2350, radius: 340, height: 185, hasLighthouse: false }
  ];

  const sandMat = new THREE.MeshStandardMaterial({ color: 0xfde68a, roughness: 0.9 });
  const lushMat = new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.85, flatShading: true });
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.9, flatShading: true });
  const treeMat = new THREE.MeshStandardMaterial({ color: 0x15803d, flatShading: true });

  scenic.forEach((isl) => {
    const g = new THREE.Group();
    g.position.set(isl.x, 0, isl.z);

    const beach = new THREE.Mesh(new THREE.CylinderGeometry(isl.radius * 0.92, isl.radius, 5, 14), sandMat);
    beach.position.y = 2.5;
    beach.receiveShadow = true;
    g.add(beach);

    const mountain = new THREE.Mesh(new THREE.ConeGeometry(isl.radius * 0.78, isl.height, 9), lushMat);
    mountain.position.y = isl.height * 0.5 + 3;
    mountain.castShadow = true;
    mountain.receiveShadow = true;
    g.add(mountain);

    const peak = new THREE.Mesh(new THREE.ConeGeometry(isl.radius * 0.42, isl.height * 0.72, 7), rockMat);
    peak.position.set(isl.radius * 0.28, isl.height * 0.38, -isl.radius * 0.2);
    peak.castShadow = true;
    g.add(peak);

    for (let t = 0; t < 14; t++) {
      const ang = (t / 14) * Math.PI * 2;
      const dist = isl.radius * (0.52 + (t % 3) * 0.1);
      const tree = new THREE.Mesh(new THREE.ConeGeometry(8, 22, 5), treeMat);
      tree.position.set(Math.cos(ang) * dist, 16, Math.sin(ang) * dist);
      g.add(tree);
    }

    if (isl.hasLighthouse) {
      const post = new THREE.Mesh(
        new THREE.CylinderGeometry(3.2, 4.8, 36, 10),
        new THREE.MeshStandardMaterial({ color: 0xf8fafc })
      );
      post.position.set(-isl.radius * 0.65, 22, isl.radius * 0.35);
      const lamp = new THREE.Mesh(
        new THREE.SphereGeometry(4, 8, 8),
        new THREE.MeshBasicMaterial({ color: 0xfacc15 })
      );
      lamp.position.set(-isl.radius * 0.65, 42, isl.radius * 0.35);
      g.add(post, lamp);
    }

    scene.add(g);
    islandsData.push(isl);
  });
}

function buildClouds() {
  cloudGroup = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.95,
    flatShading: true,
    transparent: true,
    opacity: 0.92
  });
  for (let i = 0; i < 42; i++) {
    const cluster = new THREE.Group();
    const puffs = 3 + Math.floor(Math.random() * 4);
    for (let p = 0; p < puffs; p++) {
      const puff = new THREE.Mesh(new THREE.DodecahedronGeometry(26 + Math.random() * 34, 1), mat);
      puff.position.set((p - puffs / 2) * 26, (Math.random() - 0.5) * 12, (Math.random() - 0.5) * 22);
      puff.scale.y = 0.58;
      cluster.add(puff);
    }
    cluster.position.set(
      -1000 + Math.random() * 6800,
      210 + Math.random() * 340,
      -3400 + Math.random() * 5200
    );
    cloudGroup.add(cluster);
  }
  scene.add(cloudGroup);
}

function buildAircraft() {
  aircraft = new THREE.Group();
  propellers = [];

  const paint = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.32, metalness: 0.15 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.4 });
  const accent = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.35 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.1, metalness: 0.85 });
  const metal = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.3, metalness: 0.75 });

  const bodyGeo = new THREE.CylinderGeometry(1.35, 1.35, 11.5, 16);
  bodyGeo.rotateX(Math.PI / 2);
  const body = new THREE.Mesh(bodyGeo, paint);
  body.castShadow = true;
  aircraft.add(body);

  const stripeGeo = new THREE.CylinderGeometry(1.37, 1.37, 11.4, 16);
  stripeGeo.rotateX(Math.PI / 2);
  stripeGeo.scale(1, 0.22, 1);
  aircraft.add(new THREE.Mesh(stripeGeo, accent));

  const noseGeo = new THREE.ConeGeometry(1.35, 3.2, 16);
  noseGeo.rotateX(-Math.PI / 2);
  const nose = new THREE.Mesh(noseGeo, paint);
  nose.position.z = -7.35;
  nose.castShadow = true;
  aircraft.add(nose);

  const radome = new THREE.Mesh(new THREE.SphereGeometry(0.45, 12, 12), dark);
  radome.position.z = -8.7;
  aircraft.add(radome);

  const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.82, 1.9), glass);
  windshield.position.set(0, 0.72, -5.8);
  windshield.rotation.x = 0.28;
  aircraft.add(windshield);

  const windowGeo = new THREE.BoxGeometry(2.74, 0.24, 0.32);
  for (let z = -3.8; z <= 3.6; z += 0.85) {
    const win = new THREE.Mesh(windowGeo, dark);
    win.position.set(0, 0.36, z);
    aircraft.add(win);
  }

  const tailGeo = new THREE.CylinderGeometry(0.48, 1.35, 4.4, 16);
  tailGeo.rotateX(Math.PI / 2);
  const tailCone = new THREE.Mesh(tailGeo, paint);
  tailCone.position.set(0, 0.22, 7.95);
  tailCone.castShadow = true;
  aircraft.add(tailCone);

  const wing = new THREE.Mesh(new THREE.BoxGeometry(19.5, 0.26, 2.5), paint);
  wing.position.set(0, 0.65, -0.4);
  wing.castShadow = true;
  aircraft.add(wing);

  const portLamp = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), new THREE.MeshBasicMaterial({ color: 0xef4444 }));
  portLamp.position.set(-9.8, 0.7, -0.4);
  const stbdLamp = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), new THREE.MeshBasicMaterial({ color: 0x22c55e }));
  stbdLamp.position.set(9.8, 0.7, -0.4);
  aircraft.add(portLamp, stbdLamp);

  const aileronGeo = new THREE.BoxGeometry(3.4, 0.12, 0.55);
  const ailL = new THREE.Mesh(aileronGeo, accent);
  ailL.position.set(-7.2, 0.65, 1.0);
  const ailR = new THREE.Mesh(aileronGeo, accent);
  ailR.position.set(7.2, 0.65, 1.0);
  aircraft.add(ailL, ailR);
  controlSurfaces.leftAileron = ailL;
  controlSurfaces.rightAileron = ailR;

  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.24, 3.6, 2.4), accent);
  fin.position.set(0, 2.2, 8.6);
  fin.rotation.x = -0.25;
  fin.castShadow = true;
  aircraft.add(fin);

  const rudder = new THREE.Mesh(new THREE.BoxGeometry(0.18, 3.2, 0.7), paint);
  rudder.position.set(0, 2.2, 9.9);
  aircraft.add(rudder);
  controlSurfaces.rudder = rudder;

  const stab = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.2, 1.4), paint);
  stab.position.set(0, 3.7, 9.1); // T-tail
  stab.castShadow = true;
  aircraft.add(stab);

  const elevator = new THREE.Mesh(new THREE.BoxGeometry(6.6, 0.12, 0.45), accent);
  elevator.position.set(0, 3.7, 9.95);
  aircraft.add(elevator);
  controlSurfaces.elevator = elevator;

  [-3.9, 3.9].forEach((xPos) => {
    const nacGeo = new THREE.CylinderGeometry(0.58, 0.48, 3.4, 12);
    nacGeo.rotateX(Math.PI / 2);
    const nacelle = new THREE.Mesh(nacGeo, metal);
    nacelle.position.set(xPos, 0.42, -1.2);
    nacelle.castShadow = true;
    aircraft.add(nacelle);

    const spinner = new THREE.Mesh(new THREE.ConeGeometry(0.36, 0.75, 12), accent);
    spinner.rotation.x = -Math.PI / 2;
    spinner.position.set(xPos, 0.42, -3.15);
    aircraft.add(spinner);

    const hub = new THREE.Group();
    hub.position.set(xPos, 0.42, -2.95);
    for (let b = 0; b < 4; b++) {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.5, 0.04), dark);
      blade.rotation.z = (b * Math.PI) / 2;
      hub.add(blade);
    }
    aircraft.add(hub);
    propellers.push(hub);
  });

  const gearGroup = new THREE.Group();
  const tyreMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.9 });
  const makeLeg = (x, y, z) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, y, z);
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 1.35, 8), metal);
    strut.position.y = -0.65;
    const wheelGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.28, 12);
    wheelGeo.rotateZ(Math.PI / 2);
    const wheel = new THREE.Mesh(wheelGeo, tyreMat);
    wheel.position.y = -1.3;
    pivot.add(strut, wheel);
    gearGroup.add(pivot);
    return pivot;
  };
  landingGearParts.nose = makeLeg(0, -1.0, -5.6);
  landingGearParts.left = makeLeg(-2.1, -1.0, 0.4);
  landingGearParts.right = makeLeg(2.1, -1.0, 0.4);
  aircraft.add(gearGroup);

  scene.add(aircraft);
}
