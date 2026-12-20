/**
 * ============================================================
 * 3. GLOBAL STATE, SPATIAL HASH COLLIDERS & AMASYA CONSTANTS
 * ============================================================
 */
let scene, camera, renderer, sunLight, hemiLight;
let skyDomeMesh = null;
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

// Amasya GLB World References
let amasyaWaterMat = null;
let lampHeadMat = null;
let trafficSignals = [];
let levelCrossings = [];
let minimapRiverPts = [];

// Dynamic colliders (bins, dump zone props, gate)
const worldColliders = [];

// 64m 2D Spatial Hash Grid for static buildings, riverbanks & trees
const spatialGrid = {
    cellSize: 64,
    cells: new Map(),
    items: []
};

function clearSpatialGrid() {
    spatialGrid.cells.clear();
    spatialGrid.items.length = 0;
}

function addSpatialCollider(col) {
    const idx = spatialGrid.items.length;
    spatialGrid.items.push(col);
    const cs = spatialGrid.cellSize;
    const rx = (col.type === 'aabb' || col.type === 'poly') ? col.hx : col.r;
    const rz = (col.type === 'aabb' || col.type === 'poly') ? col.hz : col.r;
    const x0 = Math.floor((col.cx - rx) / cs);
    const x1 = Math.floor((col.cx + rx) / cs);
    const z0 = Math.floor((col.cz - rz) / cs);
    const z1 = Math.floor((col.cz + rz) / cs);
    for (let ix = x0; ix <= x1; ix++) {
        for (let iz = z0; iz <= z1; iz++) {
            const key = ix + ',' + iz;
            let bucket = spatialGrid.cells.get(key);
            if (!bucket) {
                bucket = [];
                spatialGrid.cells.set(key, bucket);
            }
            bucket.push(idx);
        }
    }
    return col;
}

function querySpatialGrid(minX, maxX, minZ, maxZ, outList) {
    outList.length = 0;
    const cs = spatialGrid.cellSize;
    const x0 = Math.floor(minX / cs);
    const x1 = Math.floor(maxX / cs);
    const z0 = Math.floor(minZ / cs);
    const z1 = Math.floor(maxZ / cs);
    const seen = new Set();
    for (let ix = x0; ix <= x1; ix++) {
        for (let iz = z0; iz <= z1; iz++) {
            const bucket = spatialGrid.cells.get(ix + ',' + iz);
            if (!bucket) continue;
            for (let k = 0; k < bucket.length; k++) {
                const idx = bucket[k];
                if (!seen.has(idx)) {
                    seen.add(idx);
                    outList.push(spatialGrid.items[idx]);
                }
            }
        }
    }
    return outList;
}

function addAABBCollider(cx, cz, w, d, h = 4, tall = false, active = true, isStatic = false) {
    const col = { type: 'aabb', cx, cz, hx: w / 2, hz: d / 2, h, tall, active };
    if (isStatic) return addSpatialCollider(col);
    worldColliders.push(col);
    return col;
}

function addCircleCollider(cx, cz, r, h = 4, tall = false, active = true, isStatic = false) {
    const col = { type: 'circle', cx, cz, r, h, tall, active };
    if (isStatic) return addSpatialCollider(col);
    worldColliders.push(col);
    return col;
}

// Map Bounds (populated from maps/colliders.json with 12m inner buffer)
const mapBounds = {
    minX: -1060,
    maxX: 1060,
    minZ: -900,
    maxZ: 900
};

// Safe Truck Spawn (updated dynamically after loading colliders.json + Bin_ Empties)
const truckSpawn = {
    x: 0,
    z: 0,
    heading: 0
};

// Dumping / Transfer Station Positions (placed cleanly on an open road/yard edge)
const LANDFILL_GATE_POS = new THREE.Vector3(260, 0, -480);
const DUMP_BAY_CENTER = new THREE.Vector3(260, 0, -480);
const DUMP_MOUND_CENTER = new THREE.Vector3(275, 0, -480);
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
const TIME_MODES = ['Gündüz', 'Gün Batımı', 'Gece'];

const state = {
    collectedCount: 0,
    totalBins: 90,
    cargoCount: 0,
    isAnimating: false,
    animType: null,
    lightsOn: false,
    hazardsOn: false,
    cameraMode: 1, // Default: Orta (~15.5m)
    timeMode: 0,   // 0: Gündüz, 1: Gün Batımı, 2: Gece
    shiftDone: false,
    mapReady: false,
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
    pos: new THREE.Vector3(0, 0, 0),
    heading: 0,
    speed: 0,
    steerAngle: 0,
    gear: 'D',
    handbrake: false,
    roll: 0,
    pitch: 0,
    joltRoll: 0,
    joltPitch: 0,
    maxFwdSpeed: 12.5, // ~45 km/h for full Amasya city
    maxRevSpeed: 4.2   // ~15 km/h
};

const input = { left: false, right: false, gas: false, brake: false };
