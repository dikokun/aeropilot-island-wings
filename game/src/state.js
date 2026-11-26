// Shared world handles and the single flight-state record every module
// reads and writes. Keeping one plain object for state makes the physics,
// HUD and mission code all agree on what the aircraft is doing.

let scene = null;
let camera = null;
let renderer = null;
let sunLight = null;
let waterMesh = null;
let cloudGroup = null;

let aircraft = null;
let propellers = [];
let controlSurfaces = {};
let landingGearParts = {};
let particles = [];
let checkpointRings = [];
let islandsData = [];
let airports = [];

const audio = new SoundEngine();

const state = {
  screen: 'menu', // 'menu', then 'playing', then 'result'
  missionId: 'island_hopper',
  missionTime: 0,
  timeLimit: 0, // only the slalom runs against a clock
  score: 0,

  cameraMode: 0, // 0 chase, 1 cockpit, 2 orbit
  orbitYaw: 0.45,
  orbitPitch: 0.22,
  isDraggingOrbit: false,
  lastPointerX: 0,
  lastPointerY: 0,

  mouseYokeEnabled: false,
  mouseNormX: 0,
  mouseNormY: 0,
  invertPitch: false,
  isDraggingThrottle: false,

  // Flight model
  pos: new THREE.Vector3(0, 5.8, 0),
  vel: new THREE.Vector3(0, 0, 0),
  quat: new THREE.Quaternion(),
  euler: new THREE.Euler(0, 0, 0, 'YXZ'),
  airspeed: 0, // knots
  verticalSpeedFpm: 0,
  throttle: 0,
  engineRpm: 0,
  gearDown: true,
  gearAnim: 1.0, // 1 = fully down, 0 = tucked away
  brakesActive: false,
  onGround: true,
  isStalling: false,
  touchdownRateFpm: 0,
  hasTakenOff: false,

  // Mission progress
  waypoints: [],
  currentWptIndex: 0
};

const keys = {};

// Read by the screenshot harness and by local test drivers; harmless in play.
window.__AP_STATE__ = state;
