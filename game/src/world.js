// World building: renderer/scene setup, the ocean, two full airports
// (Emerald Bay departure, Coral Atoll destination), six scenic volcanic
// islands, drifting cloud clusters, and the twin-turboprop aircraft with
// animated control surfaces, propellers and retractable gear.
// Aircraft convention: nose toward -Z, right wing +X, up +Y.
// Two tiny factories keep the part lists short: std() makes a lit
// material, put() makes, places and attaches a mesh in one call.

function std(color, opts) {
  return new THREE.MeshStandardMaterial(Object.assign({ color }, opts || {}));
}

function put(parent, geo, mat, x, y, z, flags) {
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(x || 0, y || 0, z || 0);
  if (flags && flags.cast) mesh.castShadow = true;
  if (flags && flags.receive) mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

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
  sunLight.shadow.mapSize.set(2048, 2048);
  Object.assign(sunLight.shadow.camera, { near: 100, far: 5500, left: -900, right: 900, top: 900, bottom: -900 });
  scene.add(sunLight, sunLight.target);

  buildOcean();
  buildArchipelago();
  buildClouds();
  buildAircraft();
}

function buildOcean() {
  const mat = std(0x0284c7, { map: paintWaterTexture(), roughness: 0.28, metalness: 0.35 });
  waterMesh = put(scene, new THREE.PlaneGeometry(32000, 32000), mat, 0, 0, 0, { receive: true });
  waterMesh.rotation.x = -Math.PI / 2;
}

// One airport island: beach slab, grass plateau, side hills, a 760 m
// runway with edge/approach lights and PAPI boxes, tower and hangars —
// plus, for the destination, a tall translucent beacon pillar.
// headingRad orients the strip: 0 = north (-Z), -PI/2 = east (+X).
function createAirport(cfg) {
  const group = new THREE.Group();
  group.position.set(cfg.cx, 0, cfg.cz);
  group.rotation.y = cfg.headingRad;
  scene.add(group);

  const groundY = 4.0;
  const islandW = 540;
  const islandL = 1150;
  const rwyW = 42;
  const rwyL = 760;

  const sandMat = std(0xfde68a, { roughness: 0.9 });
  put(group, new THREE.BoxGeometry(islandW + 90, 2.2, islandL + 90), sandMat, 0, 1.1, 0, { receive: true });
  const grassMat = std(0x22c55e, { roughness: 0.85 });
  put(group, new THREE.BoxGeometry(islandW, 2.0, islandL), grassMat, 0, 3.0, 0, { receive: true });

  const hillMat = std(0x16a34a, { roughness: 0.9, flatShading: true });
  const hills = [
    [-195, -260, 75, 45],
    [-210, 180, 95, 65],
    [205, -140, 68, 38]
  ];
  hills.forEach(([hx, hz, rad, h]) => {
    put(group, new THREE.ConeGeometry(rad, h, 7), hillMat, hx, groundY + h * 0.45, hz, { cast: true, receive: true });
  });

  const stripMat = std(0xffffff, { map: paintRunwayTexture(cfg.rwyStartLabel, cfg.rwyEndLabel), roughness: 0.75 });
  put(group, new THREE.BoxGeometry(rwyW, 0.35, rwyL), stripMat, 0, groundY + 0.15, 0, { receive: true });

  const bulbGeo = new THREE.SphereGeometry(0.9, 6, 6);
  const edgeMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
  for (let z = -rwyL / 2; z <= rwyL / 2; z += 45) {
    put(group, bulbGeo, edgeMat, -rwyW / 2 - 1.5, groundY + 0.6, z);
    put(group, bulbGeo, edgeMat, rwyW / 2 + 1.5, groundY + 0.6, z);
  }
  const leadMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
  const leadGeo = new THREE.SphereGeometry(1.3, 8, 8);
  for (let step = 1; step <= 5; step++) {
    put(group, leadGeo, leadMat, 0, groundY + 0.8, rwyL / 2 + step * 28);
  }
  const papiGeo = new THREE.BoxGeometry(1.8, 1.2, 1.8);
  [0xef4444, 0xef4444, 0xf8fafc, 0xf8fafc].forEach((colour, i) => {
    const mat = new THREE.MeshBasicMaterial({ color: colour });
    put(group, papiGeo, mat, -rwyW / 2 - 8 - i * 3.2, groundY + 0.8, rwyL / 2 - 130);
  });

  const towerMat = std(0xf1f5f9, { roughness: 0.5 });
  put(group, new THREE.CylinderGeometry(5, 7, 34, 8), towerMat, 62, groundY + 17, -40, { cast: true });
  const cabMat = std(0x0ea5e9, { roughness: 0.2, metalness: 0.7 });
  put(group, new THREE.CylinderGeometry(9.5, 7.5, 8, 8), cabMat, 62, groundY + 37, -40);

  const hangarMat = std(0x475569, { roughness: 0.6 });
  for (let i = 0; i < 2; i++) {
    put(group, new THREE.BoxGeometry(34, 14, 44), hangarMat, 72, groundY + 7, 45 + i * 62, { cast: true, receive: true });
  }

  if (cfg.isDestination) {
    const beaconMat = new THREE.MeshBasicMaterial({
      color: 0x34d399, transparent: true, opacity: 0.22, side: THREE.DoubleSide
    });
    put(group, new THREE.CylinderGeometry(2.5, 2.5, 420, 12, 1, true), beaconMat, 0, groundY + 210, 0);
  }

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

  const sandMat = std(0xfde68a, { roughness: 0.9 });
  const lushMat = std(0x16a34a, { roughness: 0.85, flatShading: true });
  const rockMat = std(0x64748b, { roughness: 0.9, flatShading: true });
  const treeMat = std(0x15803d, { flatShading: true });

  SCENIC_ISLANDS.forEach((isl) => {
    const g = new THREE.Group();
    g.position.set(isl.x, 0, isl.z);
    scene.add(g);

    const beachGeo = new THREE.CylinderGeometry(isl.radius * 0.92, isl.radius, 5, 14);
    put(g, beachGeo, sandMat, 0, 2.5, 0, { receive: true });
    const mountGeo = new THREE.ConeGeometry(isl.radius * 0.78, isl.height, 9);
    put(g, mountGeo, lushMat, 0, isl.height * 0.5 + 3, 0, { cast: true, receive: true });
    const peakGeo = new THREE.ConeGeometry(isl.radius * 0.42, isl.height * 0.72, 7);
    put(g, peakGeo, rockMat, isl.radius * 0.28, isl.height * 0.38, -isl.radius * 0.2, { cast: true });

    const treeGeo = new THREE.ConeGeometry(8, 22, 5);
    for (let t = 0; t < 14; t++) {
      const ang = (t / 14) * Math.PI * 2;
      const dist = isl.radius * (0.52 + (t % 3) * 0.1);
      put(g, treeGeo, treeMat, Math.cos(ang) * dist, 16, Math.sin(ang) * dist);
    }

    if (isl.hasLighthouse) {
      const postGeo = new THREE.CylinderGeometry(3.2, 4.8, 36, 10);
      put(g, postGeo, std(0xf8fafc), -isl.radius * 0.65, 22, isl.radius * 0.35);
      const lampMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
      put(g, new THREE.SphereGeometry(4, 8, 8), lampMat, -isl.radius * 0.65, 42, isl.radius * 0.35);
    }

    islandsData.push(isl);
  });
}

const SCENIC_ISLANDS = [
  { x: 1150, z: -220, radius: 290, height: 155, hasLighthouse: true },
  { x: 2150, z: 320, radius: 360, height: 220, hasLighthouse: false },
  { x: 2450, z: -780, radius: 320, height: 195, hasLighthouse: false },
  { x: 3350, z: -480, radius: 270, height: 140, hasLighthouse: true },
  { x: 1650, z: -1350, radius: 410, height: 260, hasLighthouse: false },
  { x: 3650, z: -2350, radius: 340, height: 185, hasLighthouse: false }
];

function buildClouds() {
  cloudGroup = new THREE.Group();
  scene.add(cloudGroup);
  const mat = std(0xffffff, { roughness: 0.95, flatShading: true, transparent: true, opacity: 0.92 });
  for (let i = 0; i < 42; i++) {
    const cluster = new THREE.Group();
    cloudGroup.add(cluster);
    const puffs = 3 + Math.floor(Math.random() * 4);
    for (let p = 0; p < puffs; p++) {
      const size = 26 + Math.random() * 34;
      const puff = put(cluster, new THREE.DodecahedronGeometry(size, 1), mat,
        (p - puffs / 2) * 26, (Math.random() - 0.5) * 12, (Math.random() - 0.5) * 22);
      puff.scale.y = 0.58;
    }
    cluster.position.set(
      -1000 + Math.random() * 6800,
      210 + Math.random() * 340,
      -3400 + Math.random() * 5200
    );
  }
}

function buildAircraft() {
  aircraft = new THREE.Group();
  scene.add(aircraft);
  propellers = [];
  const add = (geo, mat, x, y, z, flags) => put(aircraft, geo, mat, x, y, z, flags);

  const paint = std(0xf8fafc, { roughness: 0.32, metalness: 0.15 });
  const dark = std(0x0f172a, { roughness: 0.4 });
  const accent = std(0xef4444, { roughness: 0.35 });
  const glassMat = std(0x0284c7, { roughness: 0.1, metalness: 0.85 });
  const metal = std(0x94a3b8, { roughness: 0.3, metalness: 0.75 });

  const bodyGeo = new THREE.CylinderGeometry(1.35, 1.35, 11.5, 16);
  bodyGeo.rotateX(Math.PI / 2);
  add(bodyGeo, paint, 0, 0, 0, { cast: true });

  const stripeGeo = new THREE.CylinderGeometry(1.37, 1.37, 11.4, 16);
  stripeGeo.rotateX(Math.PI / 2);
  stripeGeo.scale(1, 0.22, 1);
  add(stripeGeo, accent);

  const noseGeo = new THREE.ConeGeometry(1.35, 3.2, 16);
  noseGeo.rotateX(-Math.PI / 2);
  add(noseGeo, paint, 0, 0, -7.35, { cast: true });
  add(new THREE.SphereGeometry(0.45, 12, 12), dark, 0, 0, -8.7);

  const shield = add(new THREE.BoxGeometry(1.75, 0.82, 1.9), glassMat, 0, 0.72, -5.8);
  shield.rotation.x = 0.28;

  const bandGeo = new THREE.BoxGeometry(2.74, 0.24, 0.32);
  for (let z = -3.8; z <= 3.6; z += 0.85) add(bandGeo, dark, 0, 0.36, z);

  const tailGeo = new THREE.CylinderGeometry(0.48, 1.35, 4.4, 16);
  tailGeo.rotateX(Math.PI / 2);
  add(tailGeo, paint, 0, 0.22, 7.95, { cast: true });

  add(new THREE.BoxGeometry(19.5, 0.26, 2.5), paint, 0, 0.65, -0.4, { cast: true });

  const portMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
  const stbdMat = new THREE.MeshBasicMaterial({ color: 0x22c55e });
  const lampGeo = new THREE.SphereGeometry(0.18, 8, 8);
  add(lampGeo, portMat, -9.8, 0.7, -0.4);
  add(lampGeo, stbdMat, 9.8, 0.7, -0.4);

  const aileronGeo = new THREE.BoxGeometry(3.4, 0.12, 0.55);
  controlSurfaces.leftAileron = add(aileronGeo, accent, -7.2, 0.65, 1.0);
  controlSurfaces.rightAileron = add(aileronGeo, accent, 7.2, 0.65, 1.0);

  const fin = add(new THREE.BoxGeometry(0.24, 3.6, 2.4), accent, 0, 2.2, 8.6, { cast: true });
  fin.rotation.x = -0.25;
  controlSurfaces.rudder = add(new THREE.BoxGeometry(0.18, 3.2, 0.7), paint, 0, 2.2, 9.9);
  add(new THREE.BoxGeometry(6.8, 0.2, 1.4), paint, 0, 3.7, 9.1, { cast: true }); // T-tail
  controlSurfaces.elevator = add(new THREE.BoxGeometry(6.6, 0.12, 0.45), accent, 0, 3.7, 9.95);

  for (const xPos of [-3.9, 3.9]) buildEngine(xPos, { metal, accent, dark });
  buildGear(metal);
}

function buildEngine(xPos, mats) {
  const nacGeo = new THREE.CylinderGeometry(0.58, 0.48, 3.4, 12);
  nacGeo.rotateX(Math.PI / 2);
  put(aircraft, nacGeo, mats.metal, xPos, 0.42, -1.2, { cast: true });

  const spinner = put(aircraft, new THREE.ConeGeometry(0.36, 0.75, 12), mats.accent, xPos, 0.42, -3.15);
  spinner.rotation.x = -Math.PI / 2;

  const hub = new THREE.Group();
  hub.position.set(xPos, 0.42, -2.95);
  aircraft.add(hub);
  const bladeGeo = new THREE.BoxGeometry(0.16, 2.5, 0.04);
  for (let b = 0; b < 4; b++) {
    const blade = put(hub, bladeGeo, mats.dark);
    blade.rotation.z = (b * Math.PI) / 2;
  }
  propellers.push(hub);
}

function buildGear(metal) {
  const tyreMat = std(0x1e293b, { roughness: 0.9 });
  const makeLeg = (x, y, z) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, y, z);
    aircraft.add(pivot);
    put(pivot, new THREE.CylinderGeometry(0.1, 0.1, 1.35, 8), metal, 0, -0.65, 0);
    const wheelGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.28, 12);
    wheelGeo.rotateZ(Math.PI / 2);
    put(pivot, wheelGeo, tyreMat, 0, -1.3, 0);
    return pivot;
  };
  landingGearParts.nose = makeLeg(0, -1.0, -5.6);
  landingGearParts.left = makeLeg(-2.1, -1.0, 0.4);
  landingGearParts.right = makeLeg(2.1, -1.0, 0.4);
}
