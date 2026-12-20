/**
 * ============================================================
 * 3. GLOBAL STATE, COLLIDERS & LANDFILL CONSTANTS
 * ============================================================
 */
let scene, camera, renderer, sunLight;
let clouds = [];
let truckMats = {};

// Named Modular Truck Hierarchy References
let truckRoot, truckSuspensionGroup;
let chassisBody, cabBody, compactorBody, trashInsideVolume, ejectorPlate, packedTrashMesh;
let tailgateHinge, tailgateBody, compactorSlidePlate, compactorSweepBlade;
let lifterPivot, containerLifterArms, binAttachPoint;
let controlBoxR, beaconLight, beaconInnerBeam;
let hydraulicTailgateL, hydraulicTailgateR;
let lifterPistons = [];
let steerPivotFL, steerPivotFR, rollingWheels = [];
let headlights = [], brakeLights = [], reverseLights = [], hazardLights = [];

let workers = [], bins = [], activeTrashItems = [], dumpFallingItems = [], dumpPermanentItems = [];
let dustPuffs = [], exhaustPuffs = [];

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

// Large Landfill Compound (62m x 58m) at East city exit: X = 60..122, Z = -77..-19
const LANDFILL_GATE_POS = new THREE.Vector3(60, 0, -48);
const DUMP_BAY_CENTER = new THREE.Vector3(92, 0, -48);
const DUMP_MOUND_CENTER = new THREE.Vector3(109, 0, -48);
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

const CAMERA_MODES = ['Yakın', 'Orta', 'Uzak', 'Serbest'];

const state = {
    collectedCount: 0,
    totalBins: 7,
    cargoCount: 0,
    isAnimating: false,
    animType: null,
    lightsOn: true,
    hazardsOn: false,
    cameraMode: 1, // Default: Orta (~15.5m)
    shiftDone: false,
    activeVehicle: 'garbage', // 'garbage' | 'sweeper'
    usingBlenderGarbage: false,
    sweeperLoaded: false,
    sweeperActive: false,
    sweeperDumping: false,
    sweeperCargo: 0
};

const freeCam = {
    yaw: Math.PI * 0.78,
    pitch: 0.40,
    dist: 15.5,
    dragging: false,
    lastX: 0,
    lastY: 0,
    pinchDist: 0,
    toastTimer: null
};

const vehicle = {
    pos: new THREE.Vector3(0, 0, 26),
    heading: Math.PI, // Facing North (-Z)
    speed: 0,
    steerAngle: 0,
    gear: 'D',
    handbrake: false,
    roll: 0,
    pitch: 0,
    joltRoll: 0,
    joltPitch: 0,
    maxFwdSpeed: 10.6, // ~38 km/h realistic heavy municipal truck
    maxRevSpeed: 3.9   // ~14 km/h
};

const input = { left: false, right: false, gas: false, brake: false };
