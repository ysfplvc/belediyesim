/**
 * ============================================================
 * 6B. BLENDER GLB VEHICLES LOADER & ROAD SWEEPER CONTROLLER
 *     Integrates assets/garbage_truck.glb & assets/sweeper/road_sweeper.glb
 *     (Karla mucadele araci: js/snow-plow.js)
 * ============================================================
 */

const blenderHazardState = {
    garbageMeshes: [],
    sweeperMeshes: [],
    snowplowMeshes: [],
    busMeshes: [],
    asphaltMeshes: [],
    bucketMeshes: [],
    garbageLight: null,
    sweeperLight: null,
    sharedLight: null,
    rearLightPos: new THREE.Vector3(0, 1.35, -4.1),
    matOff: new THREE.MeshStandardMaterial({ color: 0x5c2f06, emissive: 0x000000, emissiveIntensity: 0, roughness: 0.35 }),
    matOn: new THREE.MeshStandardMaterial({ color: 0xff8800, emissive: 0xff6a00, emissiveIntensity: 1.55, roughness: 0.25 }),
    frontGlowMat: new THREE.MeshStandardMaterial({ color: 0xfff3cc, emissive: 0xffe8a8, emissiveIntensity: 1.9, roughness: 0.2 })
};

function _attachHazardBlinkers(bodyGrp, vehicleKey) {
    const isSweeper = vehicleKey === 'sweeper', isPlow = vehicleKey === 'snowplow';
    const isBus = vehicleKey === 'bus', isAsphalt = vehicleKey === 'asphalt', isBucket = vehicleKey === 'bucket';
    const meshes = [];
    const tilt = (isSweeper || isBus || isAsphalt || isBucket) ? 0 : 0.366; // +21 deg matches garbage truck rear tailgate slope!
    const lampGeoRear = new THREE.BoxGeometry(0.18, 0.13, 0.06);
    const lampGeoRearLow = new THREE.BoxGeometry(0.22, 0.12, 0.06);
    const lampGeoFront = new THREE.BoxGeometry(0.16, 0.15, 0.07);

    // Exact Blender->Three.js exported coords (X, Z, -Y)
    const placements = isBus
        ? [
            [-1.08, 0.865, -4.632, lampGeoRearLow, 0, 0.26],         // yuvarlak kose: mercek yuzeyine paralel
            [ 1.08, 0.865, -4.632, lampGeoRearLow, 0, -0.26],
            [-1.13, 0.78,  4.530, lampGeoFront, 0, -0.74],
            [ 1.13, 0.78,  4.530, lampGeoFront, 0, 0.74]
        ]
        : isAsphalt
        ? [
            [-0.98, 0.84, -3.28, lampGeoRearLow, 0],
            [ 0.98, 0.84, -3.28, lampGeoRearLow, 0],
            [-1.04, 0.70,  3.70, lampGeoFront, 0],
            [ 1.04, 0.70,  3.70, lampGeoFront, 0]
        ]
        : isBucket
        ? [
            [-0.98, 0.80, -3.13, lampGeoRearLow, 0],
            [ 0.98, 0.80, -3.13, lampGeoRearLow, 0],
            [-1.04, 0.70,  3.70, lampGeoFront, 0],
            [ 1.04, 0.70,  3.70, lampGeoFront, 0]
        ]
        : isPlow
        ? [
            [-0.945, 0.79, -3.050, new THREE.BoxGeometry(0.09, 0.13, 0.06), 0],
            [ 0.945, 0.79, -3.050, new THREE.BoxGeometry(0.09, 0.13, 0.06), 0],
            [-1.03, 0.715, 3.705, lampGeoFront, 0],
            [ 1.03, 0.715, 3.705, lampGeoFront, 0],
            [-1.112, 1.565, 3.722, new THREE.BoxGeometry(0.052, 0.10, 0.03), 0],
            [ 1.112, 1.565, 3.722, new THREE.BoxGeometry(0.052, 0.10, 0.03), 0]
        ]
        : isSweeper
        ? [
            [-1.00, 2.54, -2.74, lampGeoRear, 0],
            [ 1.00, 2.54, -2.74, lampGeoRear, 0],
            [-1.00, 1.05, -2.74, lampGeoRearLow, 0],
            [ 1.00, 1.05, -2.74, lampGeoRearLow, 0],
            [-1.04, 0.68,  3.67, lampGeoFront, 0],
            [ 1.04, 0.68,  3.67, lampGeoFront, 0]
        ]
        : [
            [-1.02, 2.84, -2.99, lampGeoRear, tilt],
            [ 1.02, 2.84, -2.99, lampGeoRear, tilt],
            [-1.02, 1.38, -3.56, lampGeoRearLow, 0],
            [ 1.02, 1.38, -3.56, lampGeoRearLow, 0],
            [-1.05, 0.72,  3.67, lampGeoFront, 0],
            [ 1.05, 0.72,  3.67, lampGeoFront, 0]
        ];

    const targetRear = (vehicleKey === 'garbage' && bodyGrp.getObjectByName('Tailgate_Hinge')) || bodyGrp;
    const rearOffsetY = targetRear !== bodyGrp ? -targetRear.position.y : 0;
    const rearOffsetZ = targetRear !== bodyGrp ? -targetRear.position.z : 0;

    placements.forEach(([lx, ly, lz, geo, rx, ry]) => {
        const m = new THREE.Mesh(geo, blenderHazardState.matOff);
        m.rotation.set(rx, ry || 0, 0);
        m.name = 'Shared_Hazard_Blinker';
        m.userData.side = lx > 0 ? 'left' : 'right'; // +X = driver's LEFT, -X = driver's RIGHT
        if (lz < 0 && targetRear !== bodyGrp) {
            m.position.set(lx, ly + rearOffsetY, lz + rearOffsetZ);
            targetRear.add(m);
        } else {
            m.position.set(lx, ly, lz);
            bodyGrp.add(m);
        }
        meshes.push(m);
    });

    // Subtle headlight emissive overlay on Blender vehicles so FAR toggle is visually crisp
    const hlZ = isPlow ? 3.705 : 3.68;
    const hlY = isSweeper ? 0.68 : 0.72;
    const hlX = isPlow ? 0.80 : 0.84;
    const hlGeo = isBus ? new THREE.CylinderGeometry(0.066, 0.066, 0.012, 18).rotateX(Math.PI / 2) : new THREE.BoxGeometry(0.30, 0.14, 0.06);
    const hlAt = isBus ? [[0.685, 0.79, 4.690, 0.10], [0.905, 0.79, 4.654, 0.20]] : [[hlX, hlY, hlZ, 0]];   // otobus: iki yuvarlak far
    [-1, 1].forEach(s => hlAt.forEach(([hx, hy, hz, ry]) => {
        const lens = new THREE.Mesh(hlGeo, blenderHazardState.frontGlowMat);
        lens.position.set(s * hx, hy, hz);
        lens.rotation.y = s * ry;
        lens.name = 'Shared_Headlight_Glow';
        bodyGrp.add(lens);
        headlights.push(lens);
    }));
    return { meshes, light: null };
}

function syncBlenderHeadlightGlow() {
    const isSnow = (typeof state !== 'undefined' && state.weather === 2);
    blenderHazardState.frontGlowMat.emissiveIntensity = state.lightsOn ? (isSnow ? 1.25 : 2.0) : 0.0;
    blenderHazardState.frontGlowMat.color.setHex(state.lightsOn ? 0xfff3cc : 0x7c8694);
}

function updateHazardBlinkers(leftOn, rightOn) {
    const lOn = !!leftOn;
    const rOn = (rightOn === undefined) ? lOn : !!rightOn;
    const applySide = m => {
        const on = m.userData.side === 'right' ? rOn : lOn;
        m.material = on ? blenderHazardState.matOn : blenderHazardState.matOff;
    };
    blenderHazardState.garbageMeshes.forEach(applySide);
    blenderHazardState.sweeperMeshes.forEach(applySide);
    blenderHazardState.snowplowMeshes.forEach(applySide);
    blenderHazardState.busMeshes.forEach(applySide);
    blenderHazardState.asphaltMeshes.forEach(applySide);
    blenderHazardState.bucketMeshes.forEach(applySide);
    const anyOn = lOn || rOn;
    if (blenderHazardState.sharedLight) {
        blenderHazardState.sharedLight.intensity = anyOn ? 1.25 : 0.0;
    }
}

const blenderGarbage = {
    loaded: false,
    bodyGroup: null,
    wheelsGroup: null,
    steerPivotFL: null,
    steerPivotFR: null,
    rollingWheels: [],
    wheelNodes: [],
    kinematics: null,
    slideBasePos: new THREE.Vector3(),
    lifterBasePos: new THREE.Vector3(),
    beaconMats: [],
    brakeMats: [],
    reverseMats: [],
    amberMats: []
};

const blenderSweeper = {
    loaded: false,
    bodyGroup: null,
    wheelsGroup: null,
    steerPivotFL: null,
    steerPivotFR: null,
    rollingWheels: [],
    wheelNodes: [],
    kinematics: null,
    sweeperAssembly: null,
    asmBaseY: 0,
    brushArmL: null,
    brushArmR: null,
    gutterBrushL: null,
    gutterBrushR: null,
    centerRoller: null,
    hopperHinge: null,
    hopperCylinder: null,
    tailgateHinge: null,
    beaconMats: [],
    deployAmount: 0,
    dumpAmount: 0,
    lastMistMs: 0
};

// ------------------------------------------------------------------------------------------
// Ortak arac erisimi: 'garbage' | 'sweeper' | 'snowplow'. Yeni arac eklenince yalnizca burasi degisir.
// ------------------------------------------------------------------------------------------
// V tusunun gezdigi sira. Otobus gizli: modeli ve kodu duruyor, geri getirmek icin listeye 'bus' eklemek yeterli.
const VEHICLE_KEYS = ['garbage', 'sweeper', 'snowplow', 'asphalt', 'bucket'];

function getVehicleStore(key) {
    if (key === 'sweeper') return blenderSweeper;
    if (key === 'snowplow') return blenderPlow;
    if (key === 'bus') return blenderBus;
    if (key === 'asphalt') return blenderAsphalt;
    if (key === 'bucket') return blenderBucket;
    return blenderGarbage;
}
function getVehicleRoot(key) {
    if (key === 'sweeper') return sweeperWorldRoot;
    if (key === 'snowplow') return plowWorldRoot;
    if (key === 'bus') return busWorldRoot;
    if (key === 'asphalt') return asphaltWorldRoot;
    if (key === 'bucket') return bucketWorldRoot;
    return truckRoot;
}
function getVehicleSusp(key) {
    if (key === 'sweeper') return sweeperWorldSusp;
    if (key === 'snowplow') return plowWorldSusp;
    if (key === 'bus') return busWorldSusp;
    if (key === 'asphalt') return asphaltWorldSusp;
    if (key === 'bucket') return bucketWorldSusp;
    return truckSuspensionGroup;
}
function getActiveVehicleRoot() { return getVehicleRoot(state.activeVehicle) || truckRoot; }
function getActiveVehicleSusp() { return getVehicleSusp(state.activeVehicle) || truckSuspensionGroup; }

// ------------------------------------------------------------------------------------------
// Surucu (kemikli model): direksiyon acisina gore onceden hesaplanmis "Steer" klibinin tek karesi gosterilir.
// Eller simitle ayni kati donusu yapar, bu yuzden hicbir acida kopmaz. Aci degismedikce hic is yapilmaz.
// ------------------------------------------------------------------------------------------
const STEER_RIG_MAX = 125 * Math.PI / 180;            // blender/build_driver.py TH_MAX
const STEER_RIG_WHEEL = new THREE.Vector3(0, 1.813, 2.821);   // modelin kendi direksiyon merkezi (WHEEL_C)
const steerRigs = [];                                 // [dis surucu, kokpit surucusu]
let extDriver = null;

function createSteerRig(gltf) {
    const clip = gltf.animations && gltf.animations[0];
    if (!clip) return null;
    const mixer = new THREE.AnimationMixer(gltf.scene);
    const action = mixer.clipAction(clip);
    action.play();
    action.paused = true;                             // zaman yalnizca direksiyonla ilerler
    const rig = { root: gltf.scene, mixer, action, dur: clip.duration, theta: 99 };
    steerRigs.push(rig);
    return rig;
}

// theta = vehicle.steerAngle * 2.4 (sol arti). Kokpit + aktif aracin dis direksiyonu ve suruculer ayni acida.
function updateSteeringVisuals(theta) {
    if (steeringWheel) steeringWheel.rotation.z = -theta;
    const v = getVehicleStore(state.activeVehicle);
    if (v.extWheel) v.extWheel.rotation.z = -theta;
    const t = Math.max(-STEER_RIG_MAX, Math.min(STEER_RIG_MAX, theta));
    for (let i = 0; i < steerRigs.length; i++) {
        const r = steerRigs[i];
        if (Math.abs(r.theta - t) < 0.0004) continue;
        r.theta = t;
        r.action.time = (t / STEER_RIG_MAX + 1) * 0.5 * r.dur;
        r.mixer.update(0);
    }
}

// Tek surucu modeli: aktif aracin kabinine, direksiyonun yerine gore oturur
function attachExteriorDriver() {
    const v = getVehicleStore(state.activeVehicle);
    if (!extDriver || !v.extWheel || !v.extWheel.parent) return;
    if (extDriver.root.parent !== v.extWheel.parent) v.extWheel.parent.add(extDriver.root);
    extDriver.root.position.copy(v.extWheel.position).sub(STEER_RIG_WHEEL);
}

function loadExteriorDriver(loader) {
    loader.load('assets/driver/cab_driver.glb?m=1', gltf => {
        gltf.scene.traverse(o => {
            if (!o.isMesh) return;
            o.castShadow = false;
            o.receiveShadow = true;
            o.material.envMapIntensity = 0.85;
            // Kollar hareket ederken govde kirpilmasin diye biraz genis tutulan kure
            o.geometry.computeBoundingSphere();
            o.geometry.boundingSphere.radius *= 1.35;
        });
        extDriver = createSteerRig(gltf);
        attachExteriorDriver();
    }, undefined, err => console.warn('cab_driver.glb yüklenemedi:', err));
}

// ------------------------------------------------------------------------------------------
// Silecekler: her aracin kendi durumu var. Kokpit kamerasi acik olsun olmasin ayni faz ilerler,
// bu yuzden kamera degisince atlama olmaz; kapatilinca ve arac birakilinca yumusakca park eder.
// ------------------------------------------------------------------------------------------
const _wiperMotion = {
    garbage: { phase: 0, sweep: 0, on: false, half: -1 },
    sweeper: { phase: 0, sweep: 0, on: false, half: -1 },
    snowplow: { phase: 0, sweep: 0, on: false, half: -1 },
    bus: { phase: 0, sweep: 0, on: false, half: -1 },
    asphalt: { phase: 0, sweep: 0, on: false, half: -1 },
    bucket: { phase: 0, sweep: 0, on: false, half: -1 }
};
const _wiperAxis = new THREE.Vector3(0, 0, 1);
const _wiperQuat = new THREE.Quaternion();

function _bindExteriorCab(store, root) {
    store.extWheel = root.getObjectByName('Ext_Steering_Wheel') || null;
    store.wipers = [['Ext_Wiper_R', 1.42], ['Ext_Wiper_L', 1.60]].map(([n, max]) => {   // kokpit silecekleriyle ayni aci
        const node = root.getObjectByName(n);
        return node ? { node, max, base: node.quaternion.clone() } : null;
    }).filter(Boolean);
    // Ince/kapali parcalar golge haritasina cizilmez (cizim cagrisi tasarrufu)
    [store.extWheel].concat(store.wipers.map(w => w.node)).forEach(n => {
        if (n) n.traverse(o => { if (o.isMesh) o.castShadow = false; });
    });
}

function _stepWiper(key, store, dt) {
    const m = _wiperMotion[key];
    const on = state.wipersOn && state.activeVehicle === key;
    if (on) {
        const spd = state.weather === 2 ? 2.6 : 4.4;
        if (!m.on) {                                  // yarim kalan yerden devam et
            m.phase = Math.acos(1 - 2 * m.sweep);
            m.half = -1;
        }
        m.phase += dt * spd;
        if (m.phase >= Math.PI * 2) m.phase -= Math.PI * 2;
        m.sweep = 0.5 - 0.5 * Math.cos(m.phase);
        const half = m.phase < Math.PI ? 0 : 1;
        if (half !== m.half) {
            m.half = half;
            const inside = state.cameraMode === 3 && !state.isAnimating;
            if (typeof audio !== 'undefined' && typeof audio.playWiperSweep === 'function') {
                audio.playWiperSweep(half === 0, state.weather, inside, Math.PI / spd);
            }
        }
    } else if (m.sweep > 0) {
        m.sweep -= Math.min(m.sweep * Math.min(1, dt * 7), dt * 2.2);   // silme hizini asmadan yavaslayarak in
        if (m.sweep < 0.002) m.sweep = 0;
    } else if (!m.on) {
        return;                                       // park halinde: is yok
    }
    m.on = on;
    if (store.wipers) {
        for (let i = 0; i < store.wipers.length; i++) {
            const w = store.wipers[i];
            w.node.quaternion.copy(w.base).multiply(_wiperQuat.setFromAxisAngle(_wiperAxis, m.sweep * w.max));
        }
    }
}

function updateWipers(dt) {
    for (let i = 0; i < VEHICLE_KEYS.length; i++) {
        const k = VEHICLE_KEYS[i];
        _stepWiper(k, getVehicleStore(k), dt);
    }
    if (typeof cockpitWipers === 'undefined') return;
    const sweep = _wiperMotion[state.activeVehicle].sweep;
    for (let i = 0; i < cockpitWipers.length; i++) {
        const d = cockpitWipers[i].userData;
        cockpitWipers[i].rotation.z = (d.baseZ || 0.04) + sweep * (d.sweepMax || 1.52);
    }
}

let proceduralGarbageRefs = {
    bodyChildren: [],
    wheelChildren: [],
    steerPivotFL: null,
    steerPivotFR: null,
    rollingWheels: [],
    wheelNodes: []
};

function _applyTruckWeathering(root, vehicleKey) {
    if (typeof Tex === 'undefined' || !Tex.truckPaintRough) return;
    const matCache = new Map();
    const box = new THREE.Box3();
    root.updateMatrixWorld(true);
    root.traverse(obj => {
        if (!obj.isMesh || !obj.material) return;
        const on = (obj.name || '').toLowerCase();
        if (on.includes('glass') || on.includes('warning') || on.includes('chevron')) return;
        box.setFromObject(obj);
        const isLower = /(fender|bumper|skirt|lifter|footboard|chassis|mudflap|axle|tank)/.test(on) || (box.min.y < 1.05 && box.max.y < 1.45);
        const isWheelObj = /(wheel|rim|hub|tire)/.test(on);
        const applyMat = m => {
            if (!m) return m;
            const mn = (m.name || '').toLowerCase();
            // Cam cercevesi, ayna, silecek ve ic mekan kir/kar shader'i almaz: koyu ince parcalarda
            // beyaz kar taneleri kamera oynadikca benek benek titriyordu
            if (/(cab_trim|inner_view)/.test(mn)) return m;
            // Keep lights, emissives, decals, glass, chrome, reflective tapes crisp & untouched
            const hasEmissive = m.emissive && (m.emissive.r + m.emissive.g + m.emissive.b) > 0.05 && (m.emissiveIntensity || 0) > 0.05;
            if (hasEmissive || /(light|beacon|taillight|amber|red|glass|chrome|chevron|tape|warning|mirror)/.test(mn)) {
                return m;
            }
            const isDecal = on.includes('decal') || mn.includes('decal');
            const isTire = /(tire|rubber)/.test(mn);
            const isRim = isWheelObj && /(alu|steel|metal|rim|hub)/.test(mn);
            const isChassis = /(chassis|dark|engine|tank|axle|bumper|fender|step|mudflap|skirt|plastic)/.test(mn);
            const isPaint = /(green|body|cab|hopper|tailgate|white|paint)/.test(mn);
            if (!isDecal && !isTire && !isRim && !isChassis && !isPaint) return m;

            const zone = isDecal ? 'decal' : (isTire ? 'tire' : (isRim ? 'rim' : (isChassis ? 'chassis' : (isLower ? 'paintLow' : 'paintUp'))));
            const key = m.uuid + ':' + zone;
            if (matCache.has(key)) return matCache.get(key);

            const wm = m.clone();
            const isGreenPaint = isPaint && mn.includes('green');
            if (isDecal) {
                wm.roughnessMap = Tex.truckPaintRough;
                wm.roughness = 0.56;
                wm.envMapIntensity = 0.95;
                attachWinterWeatheringShader(wm, { vehicleKey, splashMaxY: 1.72, splashStrength: 0.88, snowTopStrength: 0.22, tag: 'truck_decal' });
            } else if (isTire) {
                // Disable UV-dependent maps on GLB tires so our UV-independent cylindrical tread shader stays razor sharp!
                wm.roughnessMap = null;
                wm.bumpMap = null;
                wm.roughness = 0.86;
                wm.metalness = 0.03;
                wm.color.setHex(0x282b30).convertSRGBToLinear();
                wm.envMapIntensity = 0.58;
                attachWinterWeatheringShader(wm, { splashMaxY: 0.95, splashStrength: 0.80, snowTopStrength: 0.16, isTire: true, tireAxleY: false, tag: 'truck_tire' });
            } else if (isRim) {
                wm.roughnessMap = null;
                wm.bumpMap = null;
                wm.roughness = 0.34;
                wm.metalness = 0.80;
                wm.color.setHex(0x9ca5b0).convertSRGBToLinear();
                wm.envMapIntensity = 0.95;
                attachWinterWeatheringShader(wm, { splashMaxY: 0.95, splashStrength: 0.72, snowTopStrength: 0.12, isRim: true, tireAxleY: false, tag: 'truck_rim' });
            } else if (isChassis) {
                wm.roughnessMap = Tex.truckLowerRough;
                wm.bumpMap = Tex.truckPaintBump;
                wm.bumpScale = 0.015;
                wm.roughness = 0.86;
                wm.metalness = 0.40;
                wm.envMapIntensity = 0.72;
                attachWinterWeatheringShader(wm, { vehicleKey, splashMaxY: 1.50, splashStrength: 0.92, snowTopStrength: 0.42, tag: 'truck_chassis' });
            } else if (isLower) {
                wm.roughnessMap = Tex.truckLowerRough;
                wm.bumpMap = Tex.truckPaintBump;
                wm.bumpScale = 0.015;
                wm.roughness = 0.82;
                wm.metalness = 0.12;
                if (isGreenPaint) wm.color.setHex(0x1f7a2e).convertSRGBToLinear();
                else wm.color.multiplyScalar(0.92);
                wm.envMapIntensity = 0.95;
                attachWinterWeatheringShader(wm, { vehicleKey, splashMaxY: 1.72, splashStrength: 0.95, snowTopStrength: 0.76, tag: 'truck_low' });
            } else {
                wm.roughnessMap = Tex.truckPaintRough;
                wm.bumpMap = Tex.truckPaintBump;
                wm.bumpScale = 0.009;
                wm.roughness = 0.56;
                wm.metalness = 0.12;
                if (isGreenPaint) wm.color.setHex(0x269238).convertSRGBToLinear();
                wm.envMapIntensity = 1.15;
                attachWinterWeatheringShader(wm, { vehicleKey, splashMaxY: 1.56, splashStrength: 0.90, snowTopStrength: 0.88, tag: 'truck_up' });
            }
            wm.needsUpdate = true;
            matCache.set(key, wm);
            return wm;
        };
        obj.material = Array.isArray(obj.material) ? obj.material.map(applyMat) : applyMat(obj.material);
    });
}

const _noShadowNameRe = /(decal|beacon|light|taillight|warning|chevron|control_box|spray|hose_reel|eye|belt|reflective|hazard)/i;
function _prepGLBMeshes(root) {
    root.traverse(obj => {
        if (obj.isMesh) {
            const on = obj.name || '';
            obj.castShadow = !_noShadowNameRe.test(on);
            obj.receiveShadow = true;
            const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
            mats.forEach(m => {
                if (!m) return;
                if (m.map) m.map.encoding = THREE.sRGBEncoding;
                const mn = (m.name || '').toLowerCase();
                if (mn.includes('tire') || mn.includes('rubber') || mn.includes('bristle') || mn.includes('hose')) {
                    m.envMapIntensity = 0.35;
                } else if (mn.includes('chrome') || mn.includes('glass') || mn.includes('alu') || mn.includes('steel')) {
                    m.envMapIntensity = 1.45;
                } else {
                    m.envMapIntensity = 1.05;
                }
                m.needsUpdate = true;
            });
        }
    });
}

// Kabin camlari (iki arac ortak): yari saydam koyu fume. Yansima & gunes parlamasi olan yerde cam opaklasir (gercek cam gibi),
// boylece dusuk alpha parlakligi soldurmaz. Ic mekan (Mat_Inner_View) gokyuzu isigini daha az alir.
function _setupCabGlass(root) {
    root.traverse(obj => {
        if (!obj.isMesh || !obj.material || Array.isArray(obj.material)) return;
        const m = obj.material;
        const mn = m.name || '';
        if (mn.indexOf('Mat_Cab_Glass') === 0) {
            obj.castShadow = false;      // gunes isigi camdan iceri girebilsin
            obj.receiveShadow = false;
            m.transparent = true;
            m.depthWrite = false;
            m.envMapIntensity = 1.7;
            m.onBeforeCompile = shader => {
                shader.fragmentShader = shader.fragmentShader.replace(
                    'gl_FragColor = vec4( outgoingLight, diffuseColor.a );',
                    `vec3 glassSpec = reflectedLight.directSpecular + reflectedLight.indirectSpecular;
                    float glassShine = clamp( max( glassSpec.r, max( glassSpec.g, glassSpec.b ) ), 0.0, 1.0 );
                    gl_FragColor = vec4( outgoingLight, mix( diffuseColor.a, 1.0, glassShine * 0.85 ) );`
                );
            };
            m.customProgramCacheKey = () => 'cab_glass_v1';
            m.needsUpdate = true;
        } else if (mn.indexOf('Mat_Inner_View') === 0) {
            obj.castShadow = false;
            m.envMapIntensity = 0.55;
        } else if (mn.indexOf('Mat_Cab_Trim') === 0) {
            m.envMapIntensity = 0.7;
        }
    });
}

// Dis on & yan cam yagmur/kar katmani: 3 aracin (cop, supurme, kar kureme) Mat_Cab_Glass dis yuzeylerinden
// birebir cikarilir -> basamakli kapi camina milimetrik oturur, +4mm one konur (sileceklerin arkasinda!)
function _buildExteriorWindowWeather(store, glbRoot) {
    if (!store || !glbRoot || typeof Tex === 'undefined' || !Tex.wsWeatherTex || !Tex.sideWeatherTex) return;
    glbRoot.updateMatrixWorld(true);
    const invRoot = new THREE.Matrix4().copy(glbRoot.matrixWorld).invert();
    const toRoot = new THREE.Matrix4();
    const vA = new THREE.Vector3(), vB = new THREE.Vector3(), vC = new THREE.Vector3();
    const e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), fn = new THREE.Vector3();

    const frontOuter = [], frontAny = [];
    const leftOuter = [], leftAny = [];
    const rightOuter = [], rightAny = [];

    glbRoot.traverse(obj => {
        if (!obj.isMesh || !obj.geometry || !obj.material) return;
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        const isGlassMat = m => !!(m && m.name && m.name.indexOf('Mat_Cab_Glass') === 0);
        if (!mats.some(isGlassMat)) return;

        const geo = obj.geometry;
        const pos = geo.attributes && geo.attributes.position;
        if (!pos) return;

        toRoot.multiplyMatrices(invRoot, obj.matrixWorld);
        const idx = geo.index;
        const groups = (Array.isArray(obj.material) && geo.groups && geo.groups.length)
            ? geo.groups.filter(g => isGlassMat(mats[g.materialIndex]))
            : [{ start: 0, count: idx ? idx.count : pos.count }];

        for (let gi = 0; gi < groups.length; gi++) {
            const start = groups[gi].start;
            const end = start + groups[gi].count;
            for (let i = start; i + 2 < end; i += 3) {
                const ia = idx ? idx.getX(i) : i;
                const ib = idx ? idx.getX(i + 1) : i + 1;
                const ic = idx ? idx.getX(i + 2) : i + 2;
                vA.fromBufferAttribute(pos, ia).applyMatrix4(toRoot);
                vB.fromBufferAttribute(pos, ib).applyMatrix4(toRoot);
                vC.fromBufferAttribute(pos, ic).applyMatrix4(toRoot);

                e1.subVectors(vB, vA);
                e2.subVectors(vC, vA);
                fn.crossVectors(e1, e2);
                const area2 = fn.length();
                if (area2 < 0.001) continue;
                fn.divideScalar(area2);

                const cx = (vA.x + vB.x + vC.x) / 3;
                const cy = (vA.y + vB.y + vC.y) / 3;
                const cz = (vA.z + vB.z + vC.z) / 3;
                if (cy < 1.15) continue;

                const tri = [
                    vA.x, vA.y, vA.z,
                    vB.x, vB.y, vB.z,
                    vC.x, vC.y, vC.z,
                    fn.x, fn.y, fn.z
                ];
                // On cam (z > 2.8 arka kabin camini dislar), sol (+X) ve sag (-X) kapi camlari
                if (cz > 2.8 && Math.abs(fn.z) > 0.65) {
                    if (fn.z > 0.65) frontOuter.push(tri);
                    frontAny.push(tri);
                } else if (cx > 0.55 && Math.abs(fn.x) > 0.65) {
                    if (fn.x > 0.65) leftOuter.push(tri);
                    leftAny.push(tri);
                } else if (cx < -0.55 && Math.abs(fn.x) > 0.65) {
                    if (fn.x < -0.65) rightOuter.push(tri);
                    rightAny.push(tri);
                }
            }
        }
    });

    const OFF = 0.004; // 4 mm disari (camin disinda, dis silecek lastiginin arkasinda)
    const buildGeo = (sets) => {
        let totalTris = 0;
        for (let s = 0; s < sets.length; s++) totalTris += sets[s].tris.length;
        if (totalTris === 0) return null;

        const positions = new Float32Array(totalTris * 9);
        const uvs = new Float32Array(totalTris * 6);
        let pOff = 0, uOff = 0;

        for (let s = 0; s < sets.length; s++) {
            const { tris, mode, outSign } = sets[s];
            if (!tris.length) continue;

            let minA = Infinity, maxA = -Infinity, minY = Infinity, maxY = -Infinity;
            for (let i = 0; i < tris.length; i++) {
                const t = tris[i];
                for (let k = 0; k < 3; k++) {
                    const vx = t[k * 3], vy = t[k * 3 + 1], vz = t[k * 3 + 2];
                    const aVal = (mode === 'front') ? vx : vz;
                    if (aVal < minA) minA = aVal;
                    if (aVal > maxA) maxA = aVal;
                    if (vy < minY) minY = vy;
                    if (vy > maxY) maxY = vy;
                }
            }
            const invA = 1.0 / Math.max(0.01, maxA - minA);
            const invY = 1.0 / Math.max(0.01, maxY - minY);

            for (let i = 0; i < tris.length; i++) {
                const t = tris[i];
                const nx = t[9], ny = t[10], nz = t[11];
                const axisDot = (mode === 'front') ? nz : nx;
                const flip = (axisDot * outSign < 0) ? -1.0 : 1.0;
                const ox = nx * flip * OFF, oy = ny * flip * OFF, oz = nz * flip * OFF;

                for (let k = 0; k < 3; k++) {
                    const vx = t[k * 3], vy = t[k * 3 + 1], vz = t[k * 3 + 2];
                    positions[pOff++] = vx + ox;
                    positions[pOff++] = vy + oy;
                    positions[pOff++] = vz + oz;
                    // On cam: +X (surucu sol) -> u=0, -X -> u=1 (cockpit windshieldWeatherMesh ile birebir)
                    // Yan cam: +Z (on) -> u=0, -Z (arka) -> u=1 (damlalar her iki yanda arkaya akar)
                    uvs[uOff++] = (maxA - ((mode === 'front') ? vx : vz)) * invA;
                    uvs[uOff++] = (vy - minY) * invY;
                }
            }
        }
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        g.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
        return g;
    };

    const fTris = frontOuter.length ? frontOuter : frontAny;
    const lTris = leftOuter.length ? leftOuter : leftAny;
    const rTris = rightOuter.length ? rightOuter : rightAny;
    const fFallback = !frontOuter.length && frontAny.length > 0;
    const sFallback = (!leftOuter.length && leftAny.length > 0) || (!rightOuter.length && rightAny.length > 0);

    const frontGeo = buildGeo([{ tris: fTris, mode: 'front', outSign: 1 }]);
    const sideGeo = buildGeo([
        { tris: lTris, mode: 'side', outSign: 1 },
        { tris: rTris, mode: 'side', outSign: -1 }
    ]);
    if (!frontGeo && !sideGeo) return;

    const grp = new THREE.Group();
    grp.name = 'Ext_Window_Weather';
    grp.visible = false;

    const makeMat = (tex, dbl) => new THREE.MeshBasicMaterial({
        map: tex,
        transparent: true,
        depthWrite: false,
        side: dbl ? THREE.DoubleSide : THREE.FrontSide,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1
    });

    if (frontGeo) {
        store.extWeatherFrontMat = makeMat(Tex.wsWeatherTex, fFallback);
        const fMesh = new THREE.Mesh(frontGeo, store.extWeatherFrontMat);
        fMesh.name = 'Ext_Windshield_Weather';
        fMesh.renderOrder = 4;
        fMesh.castShadow = false;
        fMesh.receiveShadow = false;
        fMesh.frustumCulled = false;
        grp.add(fMesh);
    }
    if (sideGeo) {
        store.extWeatherSideMat = makeMat(Tex.sideWeatherTex, sFallback);
        const sMesh = new THREE.Mesh(sideGeo, store.extWeatherSideMat);
        sMesh.name = 'Ext_SideWindows_Weather';
        sMesh.renderOrder = 4;
        sMesh.castShadow = false;
        sMesh.receiveShadow = false;
        sMesh.frustumCulled = false;
        grp.add(sMesh);
    }

    glbRoot.add(grp);
    store.extWeatherGroup = grp;
}

function _syncVehicleExtWeather(key, store, tintHex) {
    if (!store || !store.loaded || !store.extWeatherGroup) return;
    const isActive = (state.activeVehicle === key);
    const hideForCockpit = (state.cameraMode === 3 && !state.isAnimating && isActive);
    const show = (state.weather > 0) && !hideForCockpit;
    store.extWeatherGroup.visible = show;
    if (!show) return;

    if (store.extWeatherFrontMat && typeof Tex !== 'undefined') {
        // Aktif arac silecekle temizlenen canli on cami, parktaki diger 2 arac bagimsiz dokuyu kullanir
        const wantMap = isActive ? Tex.wsWeatherTex : Tex.sideWeatherTex;
        if (wantMap && store.extWeatherFrontMat.map !== wantMap) {
            store.extWeatherFrontMat.map = wantMap;
            store.extWeatherFrontMat.needsUpdate = true;
        }
        store.extWeatherFrontMat.color.setHex(tintHex);
    }
    if (store.extWeatherSideMat) {
        store.extWeatherSideMat.color.setHex(tintHex);
    }
}

function updateExteriorWindowWeather() {
    const tint = state.timeOfDay === 2
        ? (state.weather === 2 ? 0x7c96b4 : 0x88a2be)
        : (state.timeOfDay === 1 ? 0xffe0c4 : 0xffffff);
    for (let i = 0; i < VEHICLE_KEYS.length; i++) {
        const key = VEHICLE_KEYS[i];
        _syncVehicleExtWeather(key, getVehicleStore(key), tint);
    }
}

function _collectMatByName(root, matName) {
    const found = new Set();
    root.traverse(obj => {
        if (!obj.isMesh || !obj.material) return;
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        mats.forEach(m => {
            if (m && m.name && m.name.indexOf(matName) === 0) found.add(m);
        });
    });
    return Array.from(found);
}

function _reparentKeepLocal(node, newParent) {
    if (!node || !newParent) return;
    newParent.add(node);
}

// All roof/tailgate snow & wheel-arch slush is now rendered seamlessly via v7 multi-layer surface shader (zero floating caps!)
function _buildTruck3DSnowAccumulation() {}
function updateTruckSnowVisuals() {}

// Measures exact upright local axle coordinates, wheelbase, track width & per-wheel radii from GLB wheel nodes!
function _measureVehicleKinematics(wheelsGrp, spFL, spFR, wFL, wFR, wRL, wRR) {
    const def = {
        frontZ: 2.35, rearZ: -1.25, wheelbase: 3.60,
        frontTrack: 2.12, rearTrack: 1.96,
        offsets: [[1.06, 2.35], [-1.06, 2.35], [0.98, -1.25], [-0.98, -1.25]],
        wheelRadii: [0.50, 0.50, 0.50, 0.50]
    };
    if (!wheelsGrp || !spFL || !spFR || !wRL || !wRR) return def;
    wheelsGrp.updateMatrixWorld(true);

    const fZ = 0.5 * (spFL.position.z + spFR.position.z);
    const rZ = 0.5 * (wRL.position.z + wRR.position.z);
    const wb = Math.max(2.2, Math.min(5.4, fZ - rZ));
    const fTrack = Math.max(1.4, Math.min(2.6, Math.abs(spFL.position.x - spFR.position.x)));
    const rTrack = Math.max(1.4, Math.min(2.6, Math.abs(wRL.position.x - wRR.position.x)));

    const box = new THREE.Box3();
    const wheels = [wFL, wFR, wRL, wRR];
    const radii = [0.50, 0.50, 0.50, 0.50];
    for (let i = 0; i < 4; i++) {
        const w = wheels[i];
        if (!w) continue;
        box.setFromObject(w);
        if (!box.isEmpty()) {
            const r = (box.max.y - box.min.y) * 0.5;
            if (isFinite(r) && r > 0.25 && r < 0.85) {
                radii[i] = r;
                w.userData.radius = r;
            }
        }
    }
    return {
        frontZ: fZ,
        rearZ: rZ,
        wheelbase: wb,
        frontTrack: fTrack,
        rearTrack: rTrack,
        offsets: [
            [spFL.position.x, spFL.position.z],
            [spFR.position.x, spFR.position.z],
            [wRL.position.x,  wRL.position.z],
            [wRR.position.x,  wRR.position.z]
        ],
        wheelRadii: radii
    };
}

// Arka kapak pistonlari: govde kasaya, krom mil kapaga bagli; kapak acildikca birbirlerine bakarlar
function updateBlenderTailgateHydraulics() {
    const list = blenderGarbage.tailgateRams;
    if (!list || !tailgateHinge) return;
    const a = tailgateHinge.rotation.x, c = Math.cos(a), s = Math.sin(a), h = tailgateHinge.position;
    list.forEach(({ barrel, rod }) => {
        const ry = rod.position.y, rz = rod.position.z, by = barrel.position.y, bz = barrel.position.z;
        const rest = Math.atan2(h.z + rz - bz, h.y + ry - by);
        const now = Math.atan2(h.z + ry * s + rz * c - bz, h.y + ry * c - rz * s - by);
        barrel.rotation.x = now - rest;
        rod.rotation.x = now - rest - a;
    });
}

function loadBlenderVehicles() {
    if (typeof loadBlenderCockpit === 'function') loadBlenderCockpit();
    if (typeof THREE === 'undefined' || typeof THREE.GLTFLoader === 'undefined') {
        console.warn('THREE.GLTFLoader bulunamadı; prosedürel kamyon kullanılıyor.');
        return;
    }

    // Save procedural garbage truck references so we can hide them once GLB loads
    proceduralGarbageRefs.bodyChildren = truckSuspensionGroup.children.slice();
    proceduralGarbageRefs.wheelChildren = truckRoot.children.filter(c => c !== truckSuspensionGroup);
    proceduralGarbageRefs.steerPivotFL = steerPivotFL;
    proceduralGarbageRefs.steerPivotFR = steerPivotFR;
    proceduralGarbageRefs.rollingWheels = rollingWheels.slice();
    proceduralGarbageRefs.wheelNodes = (typeof suspWheelNodes !== 'undefined') ? suspWheelNodes.slice() : [];

    const loader = new THREE.GLTFLoader();

    loadExteriorDriver(loader);

    // 1. Load Blender Garbage Truck (assets/garbage_truck.glb)
    loader.load(
        'assets/garbage_truck.glb?m=6', // model degisince artir: tarayici onbellegi eski kamyonu gostermesin
        gltf => {
            const root = gltf.scene;
            _prepGLBMeshes(root);
            _applyTruckWeathering(root, 'garbage');
            _setupCabGlass(root);
            _bindExteriorCab(blenderGarbage, root);

            const glbTruckRoot = root.getObjectByName('Truck_Root') || root;

            const bodyGrp = new THREE.Group();
            bodyGrp.name = 'GLB_Garbage_Body';
            const wheelsGrp = new THREE.Group();
            wheelsGrp.name = 'GLB_Garbage_Wheels';

            // Separate wheel nodes (fixed to truckRoot) from sprung body nodes (fixed to truckSuspensionGroup)
            const spFL = glbTruckRoot.getObjectByName('SteerPivot_FL');
            const spFR = glbTruckRoot.getObjectByName('SteerPivot_FR');
            const wFL = glbTruckRoot.getObjectByName('Wheel_FL');
            const wFR = glbTruckRoot.getObjectByName('Wheel_FR');
            const wRL = glbTruckRoot.getObjectByName('Wheel_RL');
            const wRR = glbTruckRoot.getObjectByName('Wheel_RR');

            if (spFL) _reparentKeepLocal(spFL, wheelsGrp);
            if (spFR) _reparentKeepLocal(spFR, wheelsGrp);
            if (wRL) _reparentKeepLocal(wRL, wheelsGrp);
            if (wRR) _reparentKeepLocal(wRR, wheelsGrp);

            bodyGrp.add(glbTruckRoot);
            _buildExteriorWindowWeather(blenderGarbage, glbTruckRoot);

            // Hide Trash_Inside_Volume helper box
            const trashVol = glbTruckRoot.getObjectByName('Trash_Inside_Volume');
            if (trashVol) trashVol.visible = false;

            // Attach packedTrashMesh & ejectorPlate inside Blender Compactor_Body
            if (packedTrashMesh) {
                packedTrashMesh.position.set(0, 0, 0);
                bodyGrp.add(packedTrashMesh);
            }
            if (ejectorPlate) {
                ejectorPlate.position.set(0, 1.95, 1.18);
                bodyGrp.add(ejectorPlate);
            }

            // Rebind all gameplay animation handles to Blender GLB pivots!
            const glbTailgateHinge = glbTruckRoot.getObjectByName('Tailgate_Hinge');
            const glbLifterPivot = glbTruckRoot.getObjectByName('Lifter_Pivot');
            const glbSlidePlate = glbTruckRoot.getObjectByName('Compactor_SlidePlate');
            const glbSweepBlade = glbTruckRoot.getObjectByName('Compactor_SweepBlade');
            const glbControlBox = glbTruckRoot.getObjectByName('Control_Box_R');
            const glbBeacon = glbTruckRoot.getObjectByName('Beacon_Light');

            if (glbTailgateHinge) {
                tailgateHinge = glbTailgateHinge;
                // CRITICAL: Rebind tailgateBody so workers & hopper trash attach to Blender's visible Tailgate_Hinge!
                tailgateBody = glbTailgateHinge;
                // Position workers cleanly on the outer center of Footboard_L/R (zero tailgate clipping!)
                workers.forEach(w => {
                    w.mountLocal.set(w.side * 1.46, -2.34, -1.16);
                    w.railGrip = new THREE.Vector3(w.side * 1.33, -1.31, -0.85); // GrabRail uzerinde elin tuttugu nokta
                    if (!state.isAnimating) {
                        tailgateBody.add(w.group);
                        w.group.position.copy(w.mountLocal);
                        w.group.rotation.set(0, 0, 0);
                    }
                });
            }
            if (glbLifterPivot) {
                lifterPivot = glbLifterPivot;
                blenderGarbage.lifterBasePos = glbLifterPivot.position.clone();
                // Attach binAttachPoint squarely onto the OUTER comb edge (zero clipping into rear tailgate wall!)
                if (!binAttachPoint) binAttachPoint = new THREE.Group();
                binAttachPoint.position.set(0, -0.96, -0.76);
                binAttachPoint.rotation.set(0, 0, 0);
                lifterPivot.add(binAttachPoint);
            }
            if (glbSlidePlate) {
                compactorSlidePlate = glbSlidePlate;
                blenderGarbage.slideBasePos.copy(glbSlidePlate.position);
            }
            if (glbSweepBlade) compactorSweepBlade = glbSweepBlade;
            blenderGarbage.tailgateRams = ['L', 'R'].map(k => ({
                barrel: glbTruckRoot.getObjectByName('Hydraulic_Barrel_' + k),
                rod: glbTruckRoot.getObjectByName('Hydraulic_Tailgate_' + k)
            })).filter(r => r.barrel && r.rod);
            if (glbControlBox) controlBoxR = glbControlBox;
            if (glbBeacon) beaconLight = glbBeacon;

            // Mark Blender wheels with forward rollSign = +1 and save baseY for 4-corner suspension travel!
            const gWheels = [wFL, wFR, wRL, wRR].filter(Boolean);
            gWheels.forEach(w => { w.userData.rollSign = 1; });
            const gWheelNodes = [spFL, spFR, wRL, wRR];
            gWheelNodes.forEach(n => { if (n) n.userData.baseY = n.position.y; });

            blenderGarbage.bodyGroup = bodyGrp;
            addFuelFillers('garbage', bodyGrp);
            if (typeof CityExtras !== 'undefined') CityExtras.attachVehicleBadges('garbage', bodyGrp);
            blenderGarbage.wheelsGroup = wheelsGrp;
            blenderGarbage.steerPivotFL = spFL;
            blenderGarbage.steerPivotFR = spFR;
            blenderGarbage.rollingWheels = gWheels;
            blenderGarbage.wheelNodes = gWheelNodes;
            blenderGarbage.beaconMats = _collectMatByName(bodyGrp, 'Mat_Light_Amber');
            blenderGarbage.brakeMats = _collectMatByName(bodyGrp, 'Mat_Light_Red');
            blenderGarbage.reverseMats = _collectMatByName(bodyGrp, 'Mat_Light_White');
            blenderGarbage.loaded = true;

            _buildTruck3DSnowAccumulation(bodyGrp, glbTruckRoot, false);
            truckSuspensionGroup.add(bodyGrp);
            blenderGarbage.kinematics = _measureVehicleKinematics(wheelsGrp, spFL, spFR, wFL, wFR, wRL, wRR);
            truckRoot.add(wheelsGrp);

            // Keep procedural headlight SpotLights, cones, and beacon PointLight active on Blender vehicles!
            const keepLightsGrp = new THREE.Group();
            keepLightsGrp.name = 'Shared_Vehicle_Lights';
            headlightSpots.forEach(s => {
                keepLightsGrp.add(s);
                if (s.target) keepLightsGrp.add(s.target);
            });
            if (beaconPointLight) {
                beaconPointLight.position.set(0, 3.35, -2.55);
                keepLightsGrp.add(beaconPointLight);
            }
            if (brakePointLight) {
                brakePointLight.position.set(0, 1.35, -4.1);
                keepLightsGrp.add(brakePointLight);
            }
            if (!blenderHazardState.sharedLight) {
                blenderHazardState.sharedLight = new THREE.PointLight(0xff8c00, 0.0, 15, 2);
                blenderHazardState.sharedLight.position.set(0, 1.9, -4.0);
                keepLightsGrp.add(blenderHazardState.sharedLight);
            }
            truckSuspensionGroup.add(keepLightsGrp);

            // Attach dedicated visible hazard blinkers & rear amber PointLight onto Blender garbage body!
            const hzG = _attachHazardBlinkers(bodyGrp, 'garbage');
            blenderHazardState.garbageMeshes = hzG.meshes;
            blenderHazardState.garbageLight = hzG.light;
            syncBlenderHeadlightGlow();

            // Hide procedural garbage truck meshes (but keep cockpitInteriorGroup & Shared_Vehicle_Lights!)
            proceduralGarbageRefs.bodyChildren.forEach(c => {
                if (c !== cockpitInteriorGroup && c !== keepLightsGrp) c.visible = false;
            });
            proceduralGarbageRefs.wheelChildren.forEach(c => { c.visible = false; });
            state.usingBlenderGarbage = true;

            // Apply active vehicle visibility & bindings
            applyActiveVehicleVisuals();
            console.log('Blender Çöp Kamyonu (assets/garbage_truck.glb) başarıyla yüklendi.');
            if (typeof window.markAssetLoaded === 'function') window.markAssetLoaded('truck');
        },
        undefined,
        err => {
            console.warn('garbage_truck.glb yüklenemedi, prosedürel model kullanılıyor:', err);
            if (typeof window.markAssetLoaded === 'function') window.markAssetLoaded('truck');
        }
    );

    // 2. Load Blender Vacuum Road Sweeper (assets/sweeper/road_sweeper.glb)
    loader.load(
        'assets/sweeper/road_sweeper.glb?m=3',
        gltf => {
            const root = gltf.scene;
            _prepGLBMeshes(root);
            _applyTruckWeathering(root, 'sweeper');
            _setupCabGlass(root);
            _bindExteriorCab(blenderSweeper, root);

            const glbSweeperRoot = root.getObjectByName('Sweeper_Root') || root;

            const bodyGrp = new THREE.Group();
            bodyGrp.name = 'GLB_Sweeper_Body';
            const wheelsGrp = new THREE.Group();
            wheelsGrp.name = 'GLB_Sweeper_Wheels';

            const spFL = glbSweeperRoot.getObjectByName('SteerPivot_FL');
            const spFR = glbSweeperRoot.getObjectByName('SteerPivot_FR');
            const wFL = glbSweeperRoot.getObjectByName('Wheel_FL');
            const wFR = glbSweeperRoot.getObjectByName('Wheel_FR');
            const wRL = glbSweeperRoot.getObjectByName('Wheel_RL');
            const wRR = glbSweeperRoot.getObjectByName('Wheel_RR');

            if (spFL) _reparentKeepLocal(spFL, wheelsGrp);
            if (spFR) _reparentKeepLocal(spFR, wheelsGrp);
            if (wRL) _reparentKeepLocal(wRL, wheelsGrp);
            if (wRR) _reparentKeepLocal(wRR, wheelsGrp);

            bodyGrp.add(glbSweeperRoot);
            _buildExteriorWindowWeather(blenderSweeper, glbSweeperRoot);

            const sWheels = [wFL, wFR, wRL, wRR].filter(Boolean);
            sWheels.forEach(w => { w.userData.rollSign = 1; });
            const sWheelNodes = [spFL, spFR, wRL, wRR];
            sWheelNodes.forEach(n => { if (n) n.userData.baseY = n.position.y; });

            blenderSweeper.bodyGroup = bodyGrp;
            addFuelFillers('sweeper', bodyGrp);
            if (typeof CityExtras !== 'undefined') CityExtras.attachVehicleBadges('sweeper', bodyGrp);
            blenderSweeper.wheelsGroup = wheelsGrp;
            blenderSweeper.steerPivotFL = spFL;
            blenderSweeper.steerPivotFR = spFR;
            blenderSweeper.rollingWheels = sWheels;
            blenderSweeper.wheelNodes = sWheelNodes;

            blenderSweeper.sweeperAssembly = glbSweeperRoot.getObjectByName('Sweeper_Assembly');
            if (blenderSweeper.sweeperAssembly) {
                blenderSweeper.asmBaseY = blenderSweeper.sweeperAssembly.position.y;
            }
            blenderSweeper.brushArmL = glbSweeperRoot.getObjectByName('Brush_Arm_L');
            blenderSweeper.brushArmR = glbSweeperRoot.getObjectByName('Brush_Arm_R');
            blenderSweeper.gutterBrushL = glbSweeperRoot.getObjectByName('Gutter_Brush_L');
            blenderSweeper.gutterBrushR = glbSweeperRoot.getObjectByName('Gutter_Brush_R');
            blenderSweeper.centerRoller = glbSweeperRoot.getObjectByName('Center_Roller_Brush');
            blenderSweeper.hopperHinge = glbSweeperRoot.getObjectByName('Hopper_Hinge_Pivot');
            blenderSweeper.hopperCylinder = glbSweeperRoot.getObjectByName('Hopper_Hydraulic_Cylinder');
            blenderSweeper.tailgateHinge = glbSweeperRoot.getObjectByName('Tailgate_Hinge');
            blenderSweeper.beaconMats = _collectMatByName(bodyGrp, 'Mat_Amber_Beacon');
            blenderSweeper.loaded = true;
            state.sweeperLoaded = true;

            // Give the Road Sweeper its OWN persistent world root so BOTH vehicles exist simultaneously!
            sweeperWorldRoot = new THREE.Group();
            sweeperWorldRoot.name = 'Sweeper_World_Root';
            sweeperWorldSusp = new THREE.Group();
            sweeperWorldSusp.name = 'Sweeper_World_Susp';
            sweeperWorldRoot.add(sweeperWorldSusp);
            _buildTruck3DSnowAccumulation(bodyGrp, glbSweeperRoot, true);
            sweeperWorldSusp.add(bodyGrp);
            blenderSweeper.kinematics = _measureVehicleKinematics(wheelsGrp, spFL, spFR, wFL, wFR, wRL, wRR);
            sweeperWorldRoot.add(wheelsGrp);
            if (typeof vehiclesState !== 'undefined') {
                sweeperWorldRoot.position.copy(vehiclesState.sweeper.pos);
                sweeperWorldRoot.rotation.y = vehiclesState.sweeper.heading;
            }
            scene.add(sweeperWorldRoot);

            const hzS = _attachHazardBlinkers(bodyGrp, 'sweeper');
            blenderHazardState.sweeperMeshes = hzS.meshes;
            blenderHazardState.sweeperLight = hzS.light;

            applyActiveVehicleVisuals();
            console.log('Blender Yol Süpürme Aracı (assets/sweeper/road_sweeper.glb) başarıyla yüklendi.');
            if (typeof window.markAssetLoaded === 'function') window.markAssetLoaded('sweeper');
        },
        undefined,
        err => {
            console.warn('road_sweeper.glb yüklenemedi:', err);
            if (typeof window.markAssetLoaded === 'function') window.markAssetLoaded('sweeper');
        }
    );

    // 2b. Karla mucadele araci (js/snow-plow.js)
    loadSnowPlow(loader);
    if (typeof ExtraVehicles !== 'undefined') ExtraVehicles.init(loader);
    if (typeof loadBinModel === 'function') loadBinModel(loader);

    // 3. Load Blender Articulated Sanitation Worker (assets/worker/sanitation_worker.glb)
    loader.load(
        'assets/worker/sanitation_worker.glb?m=2', // model degisince artir (tarayici onbellegi)
        gltf => {
            const templateRoot = gltf.scene;
            _prepGLBMeshes(templateRoot);

            const sharedWMatCache = new Map();
            // 2. gorevli: ayni model, farkli yuz + sari sapka (yalnizca renk dokusu degisir)
            const workerBTex = new THREE.TextureLoader().load('assets/worker/worker_b_color.jpg?m=2');
            workerBTex.encoding = THREE.sRGBEncoding;
            workerBTex.flipY = false;
            workers.forEach((w, idx) => {
                const clone = templateRoot.clone(true);
                const workerRoot = clone.getObjectByName('Worker_Root') || clone;

                // Iskeletli tek parca govde: her kopya kendi kemiklerine baglanir
                workerRoot.traverse(obj => {
                    if (!obj.isSkinnedMesh) return;
                    const bones = obj.skeleton.bones.map(b => workerRoot.getObjectByName(b.name));
                    obj.bind(new THREE.Skeleton(bones, obj.skeleton.boneInverses), obj.bindMatrix);
                    obj.frustumCulled = false; // kemikler hareket edince eski sinir kutusu gecersiz kalir
                });

                workerRoot.traverse(obj => {
                    if (!obj.isMesh || !obj.material) return;
                    const patchW = m => {
                        if (!m) return m;
                        const mn = (m.name || '').toLowerCase();
                        const isSecond = (idx === 1 && mn.indexOf('mat_worker_body') === 0);
                        const cacheK = m.uuid + (isSecond ? ':b' : ':a');
                        if (sharedWMatCache.has(cacheK)) return sharedWMatCache.get(cacheK);
                        const wm = m.clone();
                        if (isSecond) wm.map = workerBTex;
                        wm.envMapIntensity = 0.85;
                        attachWinterWeatheringShader(wm, {
                            splashMaxY: 0.42, splashStrength: 0.28, snowTopStrength: 0.06, isWorker: true, tag: 'worker_win'
                        });
                        sharedWMatCache.set(cacheK, wm);
                        return wm;
                    };
                    obj.material = Array.isArray(obj.material)
                        ? obj.material.map(patchW)
                        : patchW(obj.material);
                });

                // Clear procedural cylinders from w.group and insert Blender articulated worker
                while (w.group.children.length > 0) {
                    w.group.remove(w.group.children[0]);
                }
                w.group.add(workerRoot);

                // Rebind animation joints to Blender GLB pivots
                const pelvis = workerRoot.getObjectByName('Pelvis');
                const torso = workerRoot.getObjectByName('Torso');
                const head = workerRoot.getObjectByName('Head');
                const shR = workerRoot.getObjectByName('Shoulder_R'); // at -X
                const elR = workerRoot.getObjectByName('Elbow_R');
                const shL = workerRoot.getObjectByName('Shoulder_L'); // at +X
                const elL = workerRoot.getObjectByName('Elbow_L');
                const hipR = workerRoot.getObjectByName('Hip_R');     // at -X
                const knR = workerRoot.getObjectByName('Knee_R');
                const hipL = workerRoot.getObjectByName('Hip_L');     // at +X
                const knL = workerRoot.getObjectByName('Knee_L');

                if (pelvis) w.pelvis = pelvis;
                if (torso) w.torsoGroup = torso;
                if (head) w.headGroup = head;
                if (shR && elR) w.leftArm = { shoulder: shR, elbow: elR };   // -X side
                if (shL && elL) w.rightArm = { shoulder: shL, elbow: elL };  // +X side
                if (hipR && knR) w.leftLeg = { hip: hipR, knee: knR };       // -X side
                if (hipL && knL) w.rightLeg = { hip: hipL, knee: knL };      // +X side
                w.pelvisBaseY = pelvis ? pelvis.position.y : 0.90;
                w.usingBlenderModel = true;
            });

            if (typeof ExtraVehicles !== 'undefined') ExtraVehicles.setTechnicianModel(workers[0].group.children[0]);   // sepetteki teknisyen
            applyActiveVehicleVisuals();
            console.log('Blender Temizlik Görevlileri (assets/worker/sanitation_worker.glb) başarıyla yüklendi.');
            if (typeof window.markAssetLoaded === 'function') window.markAssetLoaded('worker');
        },
        undefined,
        err => {
            console.warn('sanitation_worker.glb yüklenemedi:', err);
            if (typeof window.markAssetLoaded === 'function') window.markAssetLoaded('worker');
        }
    );
}

function applyActiveVehicleVisuals() {
    const activeK = state.activeVehicle;
    const isGarbage = activeK === 'garbage';
    const store = getVehicleStore(activeK);

    // Kapali garaj kurali: haritada yalnizca aktif arac gorunur, digerleri garajda gizli kalir
    for (let i = 0; i < VEHICLE_KEYS.length; i++) {
        const k = VEHICLE_KEYS[i], r = getVehicleRoot(k);
        if (r) r.visible = (state.activeVehicle === k);
    }

    // Rebind active steering, wheel roll & 4-corner suspension wheel nodes
    const activeKin = store.kinematics || {
        frontZ: 2.35, rearZ: -1.25, wheelbase: 3.60,
        frontTrack: 2.12, rearTrack: 1.96,
        offsets: [[1.06, 2.35], [-1.06, 2.35], [0.98, -1.25], [-0.98, -1.25]],
        wheelRadii: [0.50, 0.50, 0.50, 0.50]
    };
    if (typeof vehicle !== 'undefined' && vehicle.kinematics) {
        vehicle.kinematics.frontZ = activeKin.frontZ;
        vehicle.kinematics.rearZ = activeKin.rearZ;
        vehicle.kinematics.wheelbase = activeKin.wheelbase;
        vehicle.kinematics.frontTrack = activeKin.frontTrack;
        vehicle.kinematics.rearTrack = activeKin.rearTrack;
        for (let i = 0; i < 4; i++) {
            vehicle.kinematics.wheelRadii[i] = activeKin.wheelRadii[i];
            if (typeof _CORNER_OFFSETS !== 'undefined' && _CORNER_OFFSETS[i] && activeKin.offsets[i]) {
                _CORNER_OFFSETS[i][0] = activeKin.offsets[i][0];
                _CORNER_OFFSETS[i][1] = activeKin.offsets[i][1];
            }
        }
    }
    if (typeof resetWheelTrackAnchors === 'function') resetWheelTrackAnchors();
    const rigSrc = store.loaded ? store : (isGarbage ? proceduralGarbageRefs : null);
    if (rigSrc) {
        steerPivotFL = rigSrc.steerPivotFL;
        steerPivotFR = rigSrc.steerPivotFR;
        rollingWheels = rigSrc.rollingWheels;
        suspWheelNodes = rigSrc.wheelNodes;
    }

    // Surucu kullanilan aracin direksiyonunda (park halindeki kabin bos)
    attachExteriorDriver();

    // Workers remain physically mounted on the Garbage Truck at all times!
    workers.forEach(w => {
        if (w && w.group) w.group.visible = true;
    });

    // Update HUD Vehicle Switcher label & speedometer badge
    const iconEl = document.getElementById('veh-icon');
    const labelEl = document.getElementById('veh-label');
    if (iconEl && labelEl) {
        if (isGarbage) {
            iconEl.className = 'text-emerald-300 flex items-center';
            iconEl.innerHTML = '<svg class="top-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M2 16V7a2 2 0 0 1 2-2h10v11H2z"/><path d="M14 9h4l3 3.5V16h-7V9z"/><circle cx="6.5" cy="17.5" r="2"/><circle cx="17.5" cy="17.5" r="2"/></svg>';
            labelEl.textContent = 'Çöp Kamyonu';
            labelEl.className = 'hidden md:inline text-emerald-300';
        } else if (state.activeVehicle === 'snowplow') {
            iconEl.className = 'text-orange-300 flex items-center';
            iconEl.innerHTML = '<svg class="top-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M22 16V8a2 2 0 0 0-2-2h-8v10h10z"/><path d="M12 9H9l-2.5 3.5V16H12"/><circle cx="9.5" cy="17.5" r="2"/><circle cx="18" cy="17.5" r="2"/><path d="M4 11c-1.6 2-1.6 5 0 8"/><path d="M4 15h2.5"/></svg>';
            labelEl.textContent = 'Kar Küreme';
            labelEl.className = 'hidden md:inline text-orange-300';
        } else if (state.activeVehicle === 'bus') {
            iconEl.className = 'text-blue-300 flex items-center';
            iconEl.innerHTML = '<svg class="top-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="14" rx="2"/><path d="M3 10h18"/><circle cx="7" cy="18" r="2"/><circle cx="17" cy="18" r="2"/></svg>';
            labelEl.textContent = 'Belediye Otobüsü';
            labelEl.className = 'hidden md:inline text-blue-300';
        } else if (state.activeVehicle === 'asphalt') {
            iconEl.className = 'text-yellow-300 flex items-center';
            iconEl.innerHTML = '<svg class="top-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M2 16V7a2 2 0 0 1 2-2h10v11H2z"/><path d="M14 9h4l3 3.5V16h-7V9z"/><circle cx="6.5" cy="17.5" r="2"/><circle cx="17.5" cy="17.5" r="2"/></svg>';
            labelEl.textContent = 'Asfalt Bakım';
            labelEl.className = 'hidden md:inline text-yellow-300';
        } else if (state.activeVehicle === 'bucket') {
            iconEl.className = 'text-amber-300 flex items-center';
            iconEl.innerHTML = '<svg class="top-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 16h12V9H3z"/><path d="M15 11h4l2 2.5V16h-6"/><path d="M8 9l5-5 5 2"/><circle cx="7" cy="17.5" r="2"/><circle cx="17.5" cy="17.5" r="2"/></svg>';
            labelEl.textContent = 'Sepetli Bakım';
            labelEl.className = 'hidden md:inline text-amber-300';
        } else {
            iconEl.className = 'text-sky-300 flex items-center';
            iconEl.innerHTML = '<svg class="top-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 16V8a2 2 0 0 1 2-2h9v10H3z"/><path d="M14 10h4l3 3v3h-7v-6z"/><circle cx="7" cy="17.5" r="2"/><circle cx="17.5" cy="17.5" r="2"/><path d="M10 20h5"/></svg>';
            labelEl.textContent = 'Yol Süpürme';
            labelEl.className = 'hidden md:inline text-sky-300';
        }
    }
    // Keep Shared_Vehicle_Lights & cockpitInteriorGroup attached to the active vehicle root!
    const targetSusp = getActiveVehicleSusp();
    if (targetSusp) {
        if (cockpitInteriorGroup && cockpitInteriorGroup.parent !== targetSusp) {
            targetSusp.add(cockpitInteriorGroup);
        }
        const sharedL = scene.getObjectByName('Shared_Vehicle_Lights') ||
                        (truckSuspensionGroup && truckSuspensionGroup.getObjectByName('Shared_Vehicle_Lights'));
        if (sharedL && sharedL.parent !== targetSusp) targetSusp.add(sharedL);
    }

    const activeRootNow = getActiveVehicleRoot();
    if (beaconGroundGlow && activeRootNow && beaconGroundGlow.parent !== activeRootNow) {
        activeRootNow.add(beaconGroundGlow);
    }

    if (typeof updateMissionUI === 'function') updateMissionUI();
}

function isNearDepot() {
    return typeof DEPOT_POS !== 'undefined' && vehicle.pos.distanceTo(DEPOT_POS) < 22.0;
}

function teleportToDepot() {
    if (state.isAnimating || typeof DEPOT_POS === 'undefined') return;
    vehicle.pos.set(DEPOT_POS.x - 4.5, 0.24, DEPOT_POS.z - 9.0);
    vehicle.heading = Math.PI; // Kuzeye (z = -96 caddesine) bakar
    vehicle.speed = 0;
    vehicle.steerAngle = 0;
    if (typeof resetWheelTrackAnchors === 'function') resetWheelTrackAnchors();
    if (typeof vehiclesState !== 'undefined') {
        const vs = vehiclesState[state.activeVehicle];
        vs.pos.copy(vehicle.pos);
        vs.heading = vehicle.heading;
    }
    const status = document.getElementById('status-msg');
    if (status) status.textContent = 'Belediye Park Alanı\'na geldiniz. V tuşuyla araçlar arası kamera geçişi yapabilirsiniz!';
}

function switchVehicle() {
    if (state.isAnimating) return;
    audio.unlock();

    // Arac degisimi yalnizca Belediye Park Alani'nda ve arac dururken yapilir
    if (!isNearDepot()) {
        if (typeof showRadioToast === 'function') {
            showRadioToast('🅿️ Araç değiştirmek için Belediye Park Alanı\'na dönün!');
        }
        const st = document.getElementById('status-msg');
        if (st) st.textContent = '🅿️ Araç değiştirmek için Belediye Park Alanı\'na (P) gidin!';
        return;
    }
    if (Math.abs(vehicle.speed) > 1.5) {
        if (typeof showRadioToast === 'function') {
            showRadioToast('🛑 Araç değiştirmeden önce tamamen durun.');
        }
        return;
    }

    const from = VEHICLE_KEYS.indexOf(state.activeVehicle);
    let newKey = state.activeVehicle;
    for (let i = 1; i < VEHICLE_KEYS.length; i++) {
        const k = VEHICLE_KEYS[(from + i) % VEHICLE_KEYS.length];
        if (k === 'garbage' || getVehicleStore(k).loaded) { newKey = k; break; }
    }
    if (newKey === state.activeVehicle) return;

    const oldKey = state.activeVehicle;
    if (typeof vehiclesState !== 'undefined') {
        const oldS = vehiclesState[oldKey];
        oldS.fuel = state.fuel;
        oldS.speed = 0;
    }

    state.activeVehicle = newKey;
    state.isRefueling = false;
    state.handbrakeOn = false;
    if (oldKey === 'sweeper') {
        state.sweeperActive = false;
        state.sweeperDumping = false;
    }

    // Yeni arac kapali garajdan otopark cikis alanina cikar
    vehicle.pos.set(DEPOT_POS.x, 0.24, DEPOT_POS.z - 2.2);
    vehicle.heading = Math.PI;
    vehicle.speed = 0;
    vehicle.steerAngle = 0;
    vehicle.gear = 'D';
    vehicle.gearIndex = 1;
    vehicle.gearLabel = 'D1';
    vehicle.roll = 0;
    vehicle.pitch = 0;
    vehicle.lateralSlip = 0;
    vehicle.velX = 0;
    vehicle.velZ = 0;
    if (vehicle.susp) {
        vehicle.susp.comp.fill(0);
        vehicle.susp.vel.fill(0);
        vehicle.susp.heave = 0;
    }
    if (typeof resetWheelTrackAnchors === 'function') resetWheelTrackAnchors();

    if (typeof vehiclesState !== 'undefined') {
        const newS = vehiclesState[newKey];
        newS.pos.copy(vehicle.pos);
        newS.heading = vehicle.heading;
        state.fuel = (typeof newS.fuel === 'number') ? newS.fuel : 100;
    }

    const newRoot = getVehicleRoot(newKey);
    if (newRoot) {
        newRoot.position.copy(vehicle.pos);
        newRoot.rotation.y = vehicle.heading;
    }

    audio.playAirBrake();
    applyActiveVehicleVisuals();
    if (typeof updateDockUI === 'function') updateDockUI();

    const names = {
        garbage: 'Çöp Kamyonu',
        sweeper: 'Yol Süpürme Aracı',
        snowplow: 'Kar Küreme Aracı',
        bus: 'Belediye Otobüsü',
        asphalt: 'Asfalt Bakım',
        bucket: 'Sepetli Bakım'
    };
    const msg = `🅿️ Garajdan ${names[newKey] || newKey} çıkarıldı.`;
    if (typeof showRadioToast === 'function') showRadioToast(msg, true);
    const status = document.getElementById('status-msg');
    if (status) status.textContent = msg;
}

function toggleSweeperMode() {
    if (state.activeVehicle !== 'sweeper' || state.isAnimating) return;
    audio.unlock();
    if (!state.sweeperActive) {
        if (state.weather === 2) {
            if (typeof showRadioToast === 'function') showRadioToast('❄️ Karlı havada yol süpürme yapılamaz!');
            const st = document.getElementById('status-msg');
            if (st) st.textContent = '❄️ Karlı havada yol süpürme kapalıdır (Güneşli/Yağmurlu modda çalışır).';
            return;
        }
        if (!state.childMode && (state.sweeperWater || 0) <= 0.5) {
            if (typeof showRadioToast === 'function') showRadioToast('💧 Su tankı boş! Park Alanı\'ndaki Yıkama İstasyonu\'ndan su alın.', true);
            const st = document.getElementById('status-msg');
            if (st) st.textContent = '💧 Su tankı boş! Belediye Park Alanı\'ndaki yıkama kemerinden su doldurun.';
            return;
        }
        if (!state.childMode && (state.sweeperCargo || 0) >= 99.5) {
            if (typeof showRadioToast === 'function') showRadioToast('🚛 Süpürge haznesi dolu! Döküm Sahası\'na boşaltın.', true);
            const st = document.getElementById('status-msg');
            if (st) st.textContent = '🚛 Hazne dolu! Doğu kapısından Döküm Sahası\'na gidip boşaltın.';
            return;
        }
    }
    state.sweeperActive = !state.sweeperActive;
    if (state.sweeperActive) state.sweeperDumping = false;
    audio.playHydraulic(0.5, 130, 195);
    updateMissionUI();
    if (typeof updateDockUI === 'function') updateDockUI();
}

function toggleSweeperDump() {
    if (state.activeVehicle !== 'sweeper' || state.isAnimating) return;
    audio.unlock();
    state.sweeperDumping = !state.sweeperDumping;
    if (state.sweeperDumping) {
        state.sweeperActive = false;
        if (typeof audio.playLoudTrashDump === 'function') audio.playLoudTrashDump(1.9);
        if (state.sweeperCargo > 0 && vehicle.pos.distanceTo(DUMP_BAY_CENTER) < 18) {
            state.sweeperCargo = 0;
        }
    }
    audio.playHydraulic(0.9, 105, 165);
    updateMissionUI();
    if (typeof updateDockUI === 'function') updateDockUI();
}

const _sweeperMistPos = new THREE.Vector3();
const _sweeperUpAxis = new THREE.Vector3(0, 1, 0);

function updateBlenderVehicles(dt, elapsed) {
    updateWipers(dt);
    updateExteriorWindowWeather();
    // Asenkron yuklenen modellerin garajda gizli kalmasini garantile
    for (let i = 0; i < VEHICLE_KEYS.length; i++) {
        const k = VEHICLE_KEYS[i], r = getVehicleRoot(k);
        if (r) r.visible = (state.activeVehicle === k);
    }

    // 1. Yuksek emissive (Bloom) + 0 PointLight doner asfalt glow decali
    const sinW = Math.max(0, Math.sin(elapsed * 9.5));
    const pulse = state.beaconOn ? (1.1 + 1.9 * sinW) : 0.0;
    if (beaconPointLight) beaconPointLight.intensity = 0.0;
    if (blenderHazardState.sharedLight) blenderHazardState.sharedLight.intensity = 0.0;
    if (beaconGroundGlow) {
        beaconGroundGlow.visible = !!state.beaconOn;
        if (state.beaconOn) {
            beaconGroundGlow.rotation.y = elapsed * 6.5;
            const todBoost = state.timeOfDay === 2 ? 0.58 : (state.timeOfDay === 1 ? 0.36 : 0.16);
            beaconGroundGlow.material.opacity = todBoost * (0.55 + 0.45 * sinW);
        }
    }
    updateSnowPlowLights(pulse);
    if (blenderGarbage.loaded && state.activeVehicle === 'garbage') {
        blenderGarbage.beaconMats.forEach(m => {
            if (m.emissiveIntensity !== undefined) m.emissiveIntensity = pulse;
        });
    } else if (state.activeVehicle === 'bus' || state.activeVehicle === 'asphalt' || state.activeVehicle === 'bucket') {
        const st = getVehicleStore(state.activeVehicle);
        if (st && st.beaconMats) {
            st.beaconMats.forEach(m => {
                if (m.emissiveIntensity !== undefined) m.emissiveIntensity = pulse;
            });
        }
    }

    // 2. Road Sweeper mechanism animations
    if (!blenderSweeper.loaded || state.activeVehicle !== 'sweeper') return;

    if (state.weather === 2 && state.sweeperActive) {
        state.sweeperActive = false;
        updateMissionUI();
        if (typeof updateDockUI === 'function') updateDockUI();
    }

    blenderSweeper.beaconMats.forEach(m => {
        if (m.emissiveIntensity !== undefined) m.emissiveIntensity = pulse;
    });

    // Smoothly lower/deploy sweeper assembly & swing gutter brush arms out
    const targetDeploy = state.sweeperActive ? 1.0 : 0.0;
    blenderSweeper.deployAmount += (targetDeploy - blenderSweeper.deployAmount) * Math.min(1, dt * 5.0);
    const d = blenderSweeper.deployAmount;

    if (blenderSweeper.sweeperAssembly) {
        blenderSweeper.sweeperAssembly.position.y = blenderSweeper.asmBaseY - d * 0.05;
    }
    if (blenderSweeper.brushArmL) {
        blenderSweeper.brushArmL.rotation.y = -d * 0.38;
    }
    if (blenderSweeper.brushArmR) {
        blenderSweeper.brushArmR.rotation.y = d * 0.38;
    }

    // Spin rotary gutter brushes & center horizontal roller brush when active!
    if (d > 0.15) {
        const spin = dt * 9.5 * d;
        if (blenderSweeper.gutterBrushL) blenderSweeper.gutterBrushL.rotation.y += spin;
        if (blenderSweeper.gutterBrushR) blenderSweeper.gutterBrushR.rotation.y -= spin;
        if (blenderSweeper.centerRoller) blenderSweeper.centerRoller.rotation.x += spin * 1.1;

        // While driving & sweeping, fill sweeper cargo and emit subtle road water/dust mist
        const absSpd = Math.abs(vehicle.speed);
        if (state.childMode) {
            state.sweeperWater = 100;
        } else if (state.sweeperActive) {
            const prevW = state.sweeperWater;
            state.sweeperWater = Math.max(0, state.sweeperWater - dt * (0.35 + absSpd * 0.24));
            if (prevW > 20 && state.sweeperWater <= 20 && typeof showRadioToast === 'function') {
                showRadioToast('💧 Su tankı azaldı (%20). Park Alanı\'ndan su takviyesi yapın.', true);
            }
            if (state.sweeperWater <= 0.05) {
                state.sweeperWater = 0;
                state.sweeperActive = false;
                if (typeof showRadioToast === 'function') showRadioToast('💧 Su tankı bitti! Süpürme durduruldu.', true);
                updateMissionUI();
                if (typeof updateDockUI === 'function') updateDockUI();
            }
        }

        if (absSpd > 0.4 && state.sweeperActive) {
            if (!state.childMode) {
                state.sweeperCargo = Math.min(100, state.sweeperCargo + absSpd * dt * 0.55);
                if (state.sweeperCargo >= 99.8) {
                    state.sweeperCargo = 100;
                    state.sweeperActive = false;
                    if (typeof showRadioToast === 'function') showRadioToast('🚛 Süpürge haznesi doldu! Döküm Sahası\'na boşaltın.', true);
                    updateMissionUI();
                    if (typeof updateDockUI === 'function') updateDockUI();
                }
            }
            const nowMs = performance.now();
            if (nowMs - blenderSweeper.lastMistMs > 220) {
                blenderSweeper.lastMistMs = nowMs;
                _sweeperMistPos.set(0, 0.22, -0.75)
                    .applyAxisAngle(_sweeperUpAxis, vehicle.heading)
                    .add(vehicle.pos);
                spawnDustPuff(_sweeperMistPos);
            }
            const pct = Math.round(state.sweeperCargo);
            const cb = document.getElementById('cargo-bar');
            const cpill = document.getElementById('cargo-pill');
            if (cb) cb.style.width = pct + '%';
            if (cpill) cpill.title = 'Hazne Doluluğu: ' + pct + '%';
        }
        const wb = document.getElementById('water-bar');
        const wpill = document.getElementById('water-pill');
        if (wb) wb.style.width = Math.round(state.sweeperWater || 0) + '%';
        if (wpill) wpill.title = 'Su Tankı: ' + Math.round(state.sweeperWater || 0) + '%';
    }

    // Smoothly tip hopper & open rear tailgate when dumping
    const targetDump = state.sweeperDumping ? 1.0 : 0.0;
    blenderSweeper.dumpAmount += (targetDump - blenderSweeper.dumpAmount) * Math.min(1, dt * 2.6);
    const du = blenderSweeper.dumpAmount;

    if (blenderSweeper.hopperHinge) {
        blenderSweeper.hopperHinge.rotation.x = -du * 0.62; // -35.5 deg tips front of hopper UP!
    }
    if (blenderSweeper.tailgateHinge) {
        blenderSweeper.tailgateHinge.rotation.x = du * 0.55; // +31.5 deg opens tailgate!
    }
    if (blenderSweeper.hopperCylinder) {
        blenderSweeper.hopperCylinder.scale.y = 1.0 + du * 1.15;
    }
}
