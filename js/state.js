/**
 * ============================================================
 * 3. GLOBAL STATE, COLLIDERS & 4x CITY / LANDFILL CONSTANTS
 * ============================================================
 */
let scene, camera, renderer, sunLight;
let composer = null, bloomPass = null, pmremGenerator = null, currentEnvRT = null;
let clouds = [];
let truckMats = {};

// Named Modular Truck Hierarchy References
let truckRoot, truckSuspensionGroup, contactShadowMesh;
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
let dustPuffs = [], exhaustPuffs = [], roadLitterItems = [];
let roadMatRef = null, roadLitterLeafIM = null, roadLitterTrashIM = null;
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
const FUEL_STATION_POS = new THREE.Vector3(-24, 0, 72);
const DEPOT_POS = new THREE.Vector3(24, 0, -72);
let landfillMoundMesh = null;
let depotParkedGarbage = null, depotParkedSweeper = null;
let rainSystem = null, snowSystem = null, groundMeshRef = null;
let snowWorldGroup = null, snowBanksIM = null;
let windshieldWeatherMesh = null;
let tireTracksPool = null;
let fuelAttendant = null;
let sweeperWorldRoot = null, sweeperWorldSusp = null;
let camTransition = { active: false, t: 0, dur: 0.90, fromPos: new THREE.Vector3(), fromLook: new THREE.Vector3() };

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

// 4 clean cameras: 0 = Dış (Sinematik alçak), 1 = Geniş (Uzak), 2 = Yüksek (Kuşbakışı), 3 = İç (Geniş Kokpit)
const CAMERA_MODES = ['Dış', 'Geniş', 'Yüksek', 'İç'];

const state = {
    collectedCount: 0,
    totalBins: 15,
    cargoCount: 0,
    isAnimating: false,
    animType: null,
    lightsOn: true,
    hazardsOn: false,
    beaconOn: true,
    cameraMode: 0,     // Default: Dış (Sinematik alçak)
    prevCameraMode: 0, // Restored after action camera ends
    timeOfDay: 0,      // 0: Gündüz, 1: Akşamüstü, 2: Gece
    weather: 0,        // 0: Güneşli, 1: Yağmurlu, 2: Karlı
    turnSignal: 0,     // 0: Kapalı, -1: Sol, 1: Sağ
    fuel: 100,         // 0..100 %
    isRefueling: false,
    trafficEnabled: true,
    touchControlsVisible: false, // Hidden by default on PC!
    shiftDone: false,
    shiftStarted: false,
    shiftTimer: 0,
    activeVehicle: 'garbage', // 'garbage' | 'sweeper'
    usingBlenderGarbage: false,
    sweeperLoaded: false,
    sweeperActive: false,
    sweeperDumping: false,
    sweeperCargo: 0,
    sweptCount: 0,
    // User Settings (synced with Settings Modal & localStorage)
    maxSpeedKmh: 44,
    steerSensitivity: 1.0,
    masterVolume: 1.0,
    baseFov: 62,
    cameraHeightOffset: 0.18, // Airy ETS 2 high seat default (-0.20..+0.45)
    curbBumpEnabled: true,
    graphicsQuality: 'high',  // 'low' | 'medium' | 'high' | 'ultra'
    showFps: false,
    mirrorsEnabled: false,    // Mirrors OFF by default for max FPS (toggleable in Settings -> Görüntü)
    desktopControlsVisible: false
};

const vehiclesState = {
    garbage: {
        pos: new THREE.Vector3(3.1, 0, 28),
        heading: Math.PI,
        speed: 0, steerAngle: 0, gear: 'D',
        roll: 0, pitch: 0, fuel: 100
    },
    sweeper: {
        pos: new THREE.Vector3(DEPOT_POS.x + 5.5, 0.24, DEPOT_POS.z - 2.0),
        heading: Math.PI,
        speed: 0, steerAngle: 0, gear: 'D',
        roll: 0, pitch: 0, fuel: 100
    }
};

const vehicle = {
    pos: new THREE.Vector3(3.1, 0, 28),
    heading: Math.PI, // Facing North (-Z)
    speed: 0,
    steerAngle: 0,
    gear: 'D',        // STRICTLY 'D' or 'R' (NO N, NO Park!)
    roll: 0,
    pitch: 0,
    joltRoll: 0,
    joltPitch: 0,
    lateralSlip: 0,   // Sideways snow/ice drift velocity (m/s along truck right vector)
    velX: 0,
    velZ: 0,
    lastTrackPos: new THREE.Vector3(9999, 0, 9999),
    maxFwdSpeed: 12.2, // ~44 km/h realistic heavy municipal truck
    maxRevSpeed: 4.2   // ~15 km/h
};

const input = { left: false, right: false, gas: false, brake: false };
