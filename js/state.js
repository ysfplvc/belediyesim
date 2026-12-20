/**
 * ============================================================
 * 3. GLOBAL STATE, COLLIDERS & 4x CITY / LANDFILL CONSTANTS
 * ============================================================
 */
let scene, camera, renderer, sunLight;
let clouds = [];
let truckMats = {};

// Named Modular Truck Hierarchy References
let truckRoot, truckSuspensionGroup;
let chassisBody, cabBody, compactorBody, trashInsideVolume, ejectorPlate, packedTrashMesh;
let steeringWheel = null;
let tailgateHinge, tailgateBody, compactorSlidePlate, compactorSweepBlade;
let lifterPivot, containerLifterArms, binAttachPoint;
let controlBoxR, beaconLight, beaconInnerBeam, beaconPointLight, brakePointLight;
let hydraulicTailgateL, hydraulicTailgateR;
let lifterPistons = [];
let steerPivotFL, steerPivotFR, rollingWheels = [];
let headlights = [], headlightSpots = [], headlightCones = [];
let brakeLights = [], reverseLights = [], hazardLights = [];

// World Dynamic Lists
let workers = [], bins = [], activeTrashItems = [], dumpFallingItems = [], dumpPermanentItems = [];
let dustPuffs = [], exhaustPuffs = [];
let trafficVehicles = [], pedestrians = [];
let streetLampLights = [], streetLampBulbMats = [], nightWindowMats = [];

// Unified World Colliders for SAT OBB Physics & Camera Ray-Clipping
const worldColliders = [];

function addAABBCollider(cx, cz, w, d, h = 4, tall = false, active = true) {
    const col = { type: 'aabb', cx, cz, hx: w / 2, hz: d / 2, h, tall, active };
    worldColliders.push(col);
    return col;
}

function addCircleCollider(cx, cz, r, h = 4, tall = false, active = true) {
    const col = { type: 'circle', cx, cz, r, h, tall, active };
    worldColliders.push(col);
    return col;
}

// 4x Expanded City & Large Landfill Compound (80m x 72m) at East exit: X = 112..192, Z = -84..-12
const CITY_LIMIT = 112;
const LANDFILL_GATE_POS = new THREE.Vector3(112, 0, -48);
const DUMP_BAY_CENTER = new THREE.Vector3(148, 0, -48);
const DUMP_MOUND_CENTER = new THREE.Vector3(172, 0, -48);
let landfillMoundMesh = null;

const gateObj = {
    leftPivot: null,
    rightPivot: null,
    barrierPivot: null,
    statusLightMat: null,
    beaconMesh: null,
    openAmount: 0,
    isOpen: false,
    collider: null
};

// Strictly 2 driving cameras: 0 = Dış (Uzak), 1 = İç (Kokpit)
const CAMERA_MODES = ['Dış', 'İç'];

const state = {
    collectedCount: 0,
    totalBins: 15,
    cargoCount: 0,
    isAnimating: false,
    animType: null,
    lightsOn: true,
    hazardsOn: false,
    cameraMode: 0,     // Default: Dış (Uzak)
    prevCameraMode: 0, // Restored after action camera ends
    timeOfDay: 0,      // 0: Gündüz, 1: Akşamüstü, 2: Gece
    trafficEnabled: true,
    shiftDone: false,
    activeVehicle: 'garbage', // 'garbage' | 'sweeper'
    usingBlenderGarbage: false,
    sweeperLoaded: false,
    sweeperActive: false,
    sweeperDumping: false,
    sweeperCargo: 0
};

const vehicle = {
    pos: new THREE.Vector3(0, 0, 28),
    heading: Math.PI, // Facing North (-Z)
    speed: 0,
    steerAngle: 0,
    gear: 'D',        // STRICTLY 'D' or 'R' (NO N, NO Park!)
    roll: 0,
    pitch: 0,
    joltRoll: 0,
    joltPitch: 0,
    maxFwdSpeed: 12.2, // ~44 km/h realistic heavy municipal truck
    maxRevSpeed: 4.2   // ~15 km/h
};

const input = { left: false, right: false, gas: false, brake: false };
