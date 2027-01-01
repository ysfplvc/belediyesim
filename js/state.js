/**
 * ============================================================
 * 3. GLOBAL STATE, COLLIDERS & 4x CITY / LANDFILL CONSTANTS
 * ============================================================
 */
function detectTouchDevice() {
    if (typeof window === 'undefined') return false;
    const ua = navigator.userAgent || '';
    const isMobileOrTabletUA = /Android|iPhone|iPad|iPod|Mobile|Tablet|Silk|Kindle|PlayBook/i.test(ua)
        || (navigator.platform === 'MacIntel' && (navigator.maxTouchPoints || 0) > 1);
    const hasCoarse = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
    const hasFine = !!(window.matchMedia && window.matchMedia('(pointer: fine)').matches);
    return !!(isMobileOrTabletUA || (hasCoarse && !hasFine));
}
const IS_MOBILE_DEVICE = detectTouchDevice();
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
let controlBoxR, beaconLight, brakePointLight;
let hydraulicTailgateL, hydraulicTailgateR;
let lifterPistons = [];
let steerPivotFL, steerPivotFR, rollingWheels = [];
let headlights = [], headlightSpots = [], headlightCones = [];
let brakeLights = [], reverseLights = [], hazardLights = [];

// World Dynamic Lists
let workers = [], bins = [], activeTrashItems = [];
let dustPuffs = [], exhaustPuffs = [], roadLitterItems = [];
let roadMatRef = null, interMatRef = null, lfRoadMatRef = null;
let roadLitterLeafIM = null, roadLitterTrashIM = null;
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

// 4x Expanded City & Large Landfill Compound (80m x 52m) at NE corner: X = 112..192, Z = -108..-56 (Gate at z = -96)
const CITY_LIMIT = 112;
const ROAD_COORDS_X = Object.freeze([-96, 0, 48, 96]);
const ROAD_COORDS_Z = Object.freeze([-96, 0, 48, 96]);
const STREAM_X = -48;
const RAIL_Z = -48;
const TUNNEL_PORTAL_W = -142;     // tren tuneli agizlari (x); js/train.js ve dag arazisi ayni degeri kullanir
const TUNNEL_PORTAL_E = 216;
const LANDFILL_BOUNDS = Object.freeze({ minX: 112, maxX: 192, minZ: -108, maxZ: -56 });

const LANDFILL_GATE_POS = new THREE.Vector3(112, 0, -96);
const DUMP_BAY_CENTER = new THREE.Vector3(148, 0, -82);
const DUMP_MOUND_CENTER = new THREE.Vector3(172, 0, -82);
const FUEL_STATION_POS = new THREE.Vector3(-24, 0, 72);
const DEPOT_POS = new THREE.Vector3(24, 0, -72);
// Belediye garaji: arac basina bir kapali goz (merkeze gore metre). Kapilar kuzeye, cadde cikisina bakar.
const DEPOT_BAY_W = 4.2;
const DEPOT_BAYS = {
    bucket:   { x: -12.85 },
    asphalt:  { x: -8.65 },
    snowplow: { x: -4.45 },
    garbage:  { x: -0.25 },
    sweeper:  { x: 3.95 },
    fire:     { x: 8.15 },
    tow:      { x: 12.35 }
};
const GARAGE = Object.freeze({ x0: -14.95, x1: 14.45, w: 29.4, front: 4.4, back: 15.0, h: 5.5, doorW: 3.7, doorH: 4.1, parkZ: 10.6, exitZ: -5.2 });
function depotBayPos(key) {                         // garajin icindeki yeri
    return new THREE.Vector3(DEPOT_POS.x + DEPOT_BAYS[key].x, 0.24, DEPOT_POS.z + GARAGE.parkZ);
}
function garageExitPos(key) {                       // garajdan cikinca durdugu yer
    return new THREE.Vector3(DEPOT_POS.x + DEPOT_BAYS[key].x, 0.24, DEPOT_POS.z + GARAGE.exitZ);
}
const WASH_BAY_POS = new THREE.Vector3(FUEL_STATION_POS.x - 12.4, 0.24, FUEL_STATION_POS.z + 10.4);   // akaryakit istasyonunun bati kenari
// Arac kantari: duz tabla + iki ucta rampa + kisa yan pah. Model, fizik ve kar ayni olculeri kullanir.
const WEIGHBRIDGE = Object.freeze({ x: 123, z: -96, hw: 5.75, hd: 2.2, h: 0.22, ramp: 2.1, side: 0.35 });
function sampleWeighbridgeHeight(wx, wz) {
    const W = WEIGHBRIDGE;
    const d = Math.max((Math.abs(wx - W.x) - W.hw) / W.ramp, (Math.abs(wz - W.z) - W.hd) / W.side, 0);
    return d >= 1 ? 0 : W.h * (1 - d);
}
let landfillMoundMesh = null;
let mountainMeshRef = null;
let parkGrassMats = [];
const snowMaterialsRegistry = [];
let snowContactLiftRefs = [];
let detailShadowMeshes = [];
let foliageShadowMeshes = [];
const lampLightDefs = [];
const lampLightPool = [];
let suspWheelNodes = [];
let snowBanksData = null;
let truckSnowMeshes = [];

// Shared GPU uniforms for Whitepass-style multi-layer dynamic weathering (ZERO swimming!)
const winterShaderUniforms = {
    uWinterAmount: { value: 0.0 },
    uRainAmount: { value: 0.0 },
    uDirtLevel: { value: 0.0 },
    uSnowAccum: { value: 0.0 },
    uSnowCoat: { value: 0.0 },   // 0..1 snowfall buildup on top ledges + clinging side snowflakes
    uSlushCoat: { value: 0.0 },  // 0..1 dirty icy-grey slush around wheel arches, cab doors & rear
    uMudCoat: { value: 0.0 },    // 0..1 dark wet brown mud (off-road / landfill dirt only)
    uWetness: { value: 0.0 },    // 0..1 rain/water gloss that rinses away snow & mud
    uMudSplatterTex: { value: null },
    uGarbageInvMat: { value: new THREE.Matrix4() },
    uSweeperInvMat: { value: new THREE.Matrix4() },
    uPlowInvMat: { value: new THREE.Matrix4() },
    uBusInvMat: { value: new THREE.Matrix4() },
    uAsphaltInvMat: { value: new THREE.Matrix4() },
    uBucketInvMat: { value: new THREE.Matrix4() },
    uFireInvMat: { value: new THREE.Matrix4() },
    uTowInvMat: { value: new THREE.Matrix4() }
};

function attachWinterWeatheringShader(mat, opts) {
    if (!mat || !mat.isMaterial || mat.userData._hasWinterShader) return mat;
    const o = opts || {};
    const splashMaxY = (typeof o.splashMaxY === 'number') ? o.splashMaxY : 1.45;
    const splashStrength = (typeof o.splashStrength === 'number') ? o.splashStrength : 0.88;
    const snowTopStrength = (typeof o.snowTopStrength === 'number') ? o.snowTopStrength : 0.85;
    const isTire = o.isTire ? 1.0 : 0.0;
    const tireAxleY = o.tireAxleY ? 1.0 : 0.0;
    const isRim = o.isRim ? 1.0 : 0.0;
    const isWorker = o.isWorker ? 1.0 : 0.0;
    const vehKey = o.vehicleKey || null; // 'garbage' | 'sweeper' | 'snowplow' | null
    const useVehLocal = vehKey ? 1.0 : 0.0;
    const cacheTag = (o.tag || 'gen') + `_${useVehLocal}_${isTire}_${tireAxleY}_${isRim}_${isWorker}`;

    mat.userData._hasWinterShader = true;
    mat.customProgramCacheKey = () => 'winter_weather_v7_' + cacheTag;
    const prevOBC = mat.onBeforeCompile;
    mat.onBeforeCompile = (shader, rendererRef) => {
        if (typeof prevOBC === 'function') prevOBC(shader, rendererRef);
        shader.uniforms.uWinterAmount = winterShaderUniforms.uWinterAmount;
        shader.uniforms.uRainAmount = winterShaderUniforms.uRainAmount;
        shader.uniforms.uSnowCoat = winterShaderUniforms.uSnowCoat;
        shader.uniforms.uSlushCoat = winterShaderUniforms.uSlushCoat;
        shader.uniforms.uMudCoat = winterShaderUniforms.uMudCoat;
        shader.uniforms.uWetness = winterShaderUniforms.uWetness;
        shader.uniforms.uMudSplatterTex = winterShaderUniforms.uMudSplatterTex;
        shader.uniforms.uInvBodyMat = vehKey === 'sweeper' ? winterShaderUniforms.uSweeperInvMat
            : (vehKey === 'snowplow' ? winterShaderUniforms.uPlowInvMat
            : (vehKey === 'bus' ? winterShaderUniforms.uBusInvMat
            : (vehKey === 'asphalt' ? winterShaderUniforms.uAsphaltInvMat
            : (vehKey === 'bucket' ? winterShaderUniforms.uBucketInvMat
            : (vehKey === 'fire' ? winterShaderUniforms.uFireInvMat
            : (vehKey === 'tow' ? winterShaderUniforms.uTowInvMat
                : winterShaderUniforms.uGarbageInvMat))))));
        shader.uniforms.uUseVehLocal = { value: useVehLocal };
        shader.uniforms.uSplashMaxY = { value: splashMaxY };
        shader.uniforms.uSplashStrength = { value: splashStrength };
        shader.uniforms.uSnowTopStrength = { value: snowTopStrength };
        shader.uniforms.uIsTire = { value: isTire };
        shader.uniforms.uTireAxleY = { value: tireAxleY };
        shader.uniforms.uIsRim = { value: isRim };
        shader.uniforms.uIsWorker = { value: isWorker };

        shader.vertexShader = shader.vertexShader
            .replace(
                '#include <common>',
                `#include <common>
                uniform mat4 uInvBodyMat;
                uniform float uUseVehLocal;
                uniform float uTireAxleY;
                varying vec3 vWinterWorldPos;
                varying vec3 vWinterWorldNorm;
                varying vec3 vWinterLocalPos;
                varying vec3 vWinterLocalNorm;
                varying vec3 vTireCircView;
                varying vec3 vTireAxleView;`
            )
            .replace(
                '#include <begin_vertex>',
                `#include <begin_vertex>
                vec4 _wPos4 = modelMatrix * vec4(transformed, 1.0);
                vec3 _wNorm = normalize(mat3(modelMatrix) * objectNormal);
                vWinterWorldPos = _wPos4.xyz;
                vWinterWorldNorm = _wNorm;
                if (uUseVehLocal > 0.5) {
                    vWinterLocalPos = (uInvBodyMat * _wPos4).xyz;
                    vWinterLocalNorm = normalize(mat3(uInvBodyMat) * _wNorm);
                } else {
                    vWinterLocalPos = transformed;
                    vWinterLocalNorm = normalize(objectNormal);
                }
                vec3 _axDir = (uTireAxleY > 0.5) ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
                vec3 _radVec = transformed - _axDir * dot(transformed, _axDir);
                vec3 _radDir = (dot(_radVec, _radVec) > 0.00001) ? normalize(_radVec) : vec3(0.0, 0.0, 1.0);
                vec3 _circDir = normalize(cross(_axDir, _radDir));
                vTireCircView = normalize(normalMatrix * _circDir);
                vTireAxleView = normalize(normalMatrix * _axDir);`
            );

        shader.fragmentShader = shader.fragmentShader
            .replace(
                '#include <common>',
                `#include <common>
                uniform mat4 uInvBodyMat;
                uniform float uWinterAmount;
                uniform float uRainAmount;
                uniform float uSnowCoat;
                uniform float uSlushCoat;
                uniform float uMudCoat;
                uniform float uWetness;
                uniform sampler2D uMudSplatterTex;
                uniform float uUseVehLocal;
                uniform float uSplashMaxY;
                uniform float uSplashStrength;
                uniform float uSnowTopStrength;
                uniform float uIsTire;
                uniform float uTireAxleY;
                uniform float uIsRim;
                uniform float uIsWorker;
                varying vec3 vWinterWorldPos;
                varying vec3 vWinterWorldNorm;
                varying vec3 vWinterLocalPos;
                varying vec3 vWinterLocalNorm;
                varying vec3 vTireCircView;
                varying vec3 vTireAxleView;`
            )
            .replace(
                '#include <color_fragment>',
                `#include <color_fragment>
                float _wRoughTarget = 0.88;
                float _wRoughBoost = 0.0;
                vec3 _wBodyNormPerturb = vec3(0.0);
                vec3 _wTireNormPerturb = vec3(0.0);

                // 1. UV-Independent Winter Tire (deep V-chevron tread + organic groove snow; NO white sidewall gear-teeth!)
                if (uIsTire > 0.5) {
                    vec2 _rad2 = (uTireAxleY > 0.5) ? vWinterLocalPos.xz : vWinterLocalPos.yz;
                    float _ax = (uTireAxleY > 0.5) ? vWinterLocalPos.y : vWinterLocalPos.x;
                    float _r = length(_rad2);
                    float _theta = atan(_rad2.y, _rad2.x);
                    float _sideAxis = (uTireAxleY > 0.5) ? abs(vWinterLocalNorm.y) : abs(vWinterLocalNorm.x);
                    float _isSidewall = smoothstep(0.46, 0.78, _sideAxis);
                    float _isTread = 1.0 - _isSidewall;

                    float _chWave = cos(_ax * 48.0);
                    float _longGroove = smoothstep(-0.34, -0.78, _chWave);
                    float _lugPhase = _theta * 24.0 + sin(_ax * 16.0) * 1.15;
                    float _lugWave = sin(_lugPhase);
                    float _crossGroove = smoothstep(-0.06, -0.52, _lugWave);
                    float _groove = max(_longGroove * 0.94, _crossGroove * 0.90) * _isTread;
                    float _sipe = smoothstep(0.86, 0.98, abs(sin(_lugPhase * 2.0 + 0.7))) * (1.0 - _groove) * _isTread;

                    // Subtle dark rubber shoulder rib & buttress relief (pure charcoal rubber, NEVER painted white!)
                    float _rNorm = clamp((_r - 0.27) / 0.23, 0.0, 1.0);
                    float _swZone = smoothstep(0.58, 0.84, _rNorm) * _isSidewall;
                    float _swSin = sin(_theta * 24.0);
                    float _swBlock = smoothstep(-0.10, 0.36, _swSin) * _swZone;
                    float _swRib = exp(-pow((_rNorm - 0.36) * 13.0, 2.0)) * _isSidewall;

                    vec3 _tRadC = cross(vTireCircView, vTireAxleView);
                    vec3 _tRadView = (dot(_tRadC, _tRadC) > 0.0001) ? normalize(_tRadC) : vec3(0.0, 1.0, 0.0);
                    float _dCirc = cos(_lugPhase) * (1.0 - _longGroove * 0.65) * _isTread * 0.64;
                    float _dAxle = (-sin(_ax * 48.0) * 0.52 + cos(_lugPhase) * cos(_ax * 16.0) * 0.24) * _isTread;
                    float _dSwCirc = cos(_theta * 24.0) * _swZone * 0.36;
                    float _dSwRad = -(_rNorm - 0.36) * 13.0 * _swRib * 0.36;
                    _wTireNormPerturb = vTireCircView * (_dCirc + _dSwCirc) + vTireAxleView * _dAxle + _tRadView * _dSwRad;

                    vec3 _rubDark = vec3(0.015, 0.016, 0.019);
                    vec3 _rubTop  = vec3(0.044, 0.047, 0.052);
                    vec3 _rubSide = vec3(0.027, 0.029, 0.033);
                    vec3 _tCol = mix(
                        _rubSide + vec3(0.008) * (_swBlock + _swRib * 0.65),
                        mix(_rubTop, _rubDark, clamp(_groove * 0.88 + _sipe * 0.42, 0.0, 1.0)),
                        _isTread
                    );

                    // Seamless integer circumferential UV wrap (2/PI -> 4 exact repeats around 2*PI)
                    vec2 _tUV = vec2(_theta * 0.63661977, _ax * 2.4 + _r * 1.6);
                    vec3 _tSp = texture2D(uMudSplatterTex, _tUV).rgb;
                    vec3 _tSp2 = texture2D(uMudSplatterTex, _tUV * 2.0 + vec2(0.27, 0.41)).rgb;

                    // Off-road dark wet mud on tread & outer sidewall
                    float _tMud = clamp((0.35 + 0.65 * _tSp.r) * uMudCoat * (_isTread * 0.90 + _isSidewall * _rNorm * 0.65), 0.0, 0.72);
                    _tCol = mix(_tCol, vec3(0.042, 0.031, 0.022), _tMud);

                    // Whitepass-style progressive dirty-white snow packed into rolling tread + patchy outer sidewall dust
                    float _tSnowAmt = clamp(max(uSlushCoat * 1.15, uSnowCoat * 0.40) * uWinterAmount, 0.0, 1.0);
                    float _treadPack = (_groove * 0.95 + _sipe * 0.55 + _isTread * 0.24 * _tSp2.b) * (0.42 + 0.58 * _tSp.b);
                    float _outerSwDust = _isSidewall * smoothstep(0.55, 0.95, _rNorm) * smoothstep(0.22, 0.72, _tSp.b * 0.65 + _tSp2.g * 0.55) * 0.52;
                    float _snowPack = clamp((_treadPack + _outerSwDust) * _tSnowAmt, 0.0, 0.84);
                    vec3 _tireSnowCol = mix(vec3(0.42, 0.47, 0.54), vec3(0.68, 0.74, 0.82), _tSp.b);
                    _tCol = mix(_tCol, _tireSnowCol, _snowPack);

                    // Rain wetness darkens clean rubber slightly & adds wet sheen
                    _tCol *= (1.0 - uWetness * 0.16 * (1.0 - _snowPack));
                    diffuseColor.rgb = _tCol;

                    float _wetTire = max(uWetness, uWinterAmount * 0.35) * (1.0 - _snowPack);
                    _wRoughTarget = mix(0.86, 0.44, _wetTire);
                    _wRoughTarget = mix(_wRoughTarget, 0.94, _snowPack);
                    _wRoughBoost = 0.88;

                // 2. Clean Seamless Rim Shading (ZERO polar atan, ZERO center-radius assumptions -> ZERO hub artifact!)
                } else if (uIsRim > 0.5) {
                    vec3 _rAn = abs(vWinterLocalNorm);
                    vec2 _rUV = (_rAn.x >= _rAn.z && _rAn.x >= _rAn.y)
                        ? vWinterLocalPos.yz * 2.6
                        : ((_rAn.z >= _rAn.y) ? vWinterLocalPos.xy * 2.6 : vWinterLocalPos.xz * 2.6);
                    vec3 _rSp = texture2D(uMudSplatterTex, _rUV).rgb;

                    float _rimSlush = clamp((0.22 + 0.58 * _rSp.b) * uSlushCoat * uWinterAmount * 0.52, 0.0, 0.48);
                    float _rimMud = clamp((0.20 + 0.55 * _rSp.r) * uMudCoat * 0.58, 0.0, 0.54);
                    vec3 _rimSlushCol = mix(vec3(0.32, 0.36, 0.42), vec3(0.56, 0.62, 0.69), _rSp.g);
                    diffuseColor.rgb = mix(diffuseColor.rgb, _rimSlushCol, _rimSlush);
                    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.055, 0.042, 0.032), _rimMud);

                    float _rimCoat = clamp(_rimSlush + _rimMud, 0.0, 1.0);
                    _wRoughTarget = mix(mix(0.34, 0.20, uWetness), 0.88, _rimCoat);
                    _wRoughBoost = max(_rimCoat * 0.95, uWetness * 0.65);

                // 3. Vehicle Body, Cab, Hopper, Tailgate, Decals & Workers (Whitepass Multi-Layer Accumulation!)
                } else if (uSnowCoat > 0.004 || uSlushCoat > 0.004 || uMudCoat > 0.004 || uWetness > 0.004 || (uIsWorker > 0.5 && uWinterAmount > 0.005)) {
                    vec3 _an = abs(vWinterLocalNorm);
                    vec3 _bX = normalize(vec3(uInvBodyMat[0][0], uInvBodyMat[1][0], uInvBodyMat[2][0]));
                    vec3 _bY = normalize(vec3(uInvBodyMat[0][1], uInvBodyMat[1][1], uInvBodyMat[2][1]));
                    vec3 _bZ = normalize(vec3(uInvBodyMat[0][2], uInvBodyMat[1][2], uInvBodyMat[2][2]));
                    vec2 _domUV;
                    vec3 _domU, _domV;
                    if (_an.x >= _an.z && _an.x >= _an.y) {
                        // Slightly stretched along Z so wheel spray flows naturally backward along doors & hopper!
                        _domUV = vec2(vWinterLocalPos.z * 0.46, vWinterLocalPos.y * 0.78);
                        _domU = _bZ; _domV = _bY;
                    } else if (_an.z >= _an.y) {
                        _domUV = vec2(vWinterLocalPos.x * 0.66, vWinterLocalPos.y * 0.76);
                        _domU = _bX; _domV = _bY;
                    } else {
                        _domUV = vec2(vWinterLocalPos.x * 0.56, vWinterLocalPos.z * 0.56);
                        _domU = _bX; _domV = _bZ;
                    }

                    vec2 _fineUV = _domUV * 2.25 + vec2(0.31, 0.17);
                    vec3 _sBase = texture2D(uMudSplatterTex, _domUV).rgb;
                    vec3 _sFine = texture2D(uMudSplatterTex, _fineUV).rgb;
                    vec3 _hU    = texture2D(uMudSplatterTex, _fineUV + vec2(0.008, 0.0)).rgb;
                    vec3 _hV    = texture2D(uMudSplatterTex, _fineUV + vec2(0.0, 0.008)).rgb;

                    float _patSlush = smoothstep(0.18, 0.68, _sBase.r * 0.58 + _sFine.r * 0.52);
                    float _patSpeck = smoothstep(0.40, 0.78, _sFine.g * 0.72 + _sFine.b * 0.48);
                    float _patSnow  = smoothstep(0.16, 0.72, _sBase.b * 0.62 + _sFine.b * 0.50);

                    if (uIsWorker > 0.5) {
                        float _bootMask = (1.0 - smoothstep(0.06, uSplashMaxY, vWinterLocalPos.y)) * uWinterAmount;
                        float _wMix = clamp(_bootMask * (0.28 + 0.45 * _patSpeck) * uSplashStrength * (0.35 + 0.65 * uSlushCoat), 0.0, 0.22);
                        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.38, 0.43, 0.49), _wMix);
                        float _capFrost = smoothstep(0.74, 0.92, vWinterWorldNorm.y) * _patSnow * uSnowTopStrength * uSnowCoat;
                        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.70, 0.77, 0.84), clamp(_capFrost, 0.0, 0.34));
                        _wRoughBoost = max(_wRoughBoost, max(_wMix, _capFrost));
                    } else {
                        float _hRef = (uUseVehLocal > 0.5) ? vWinterLocalPos.y : vWinterWorldPos.y;
                        float _upDot = (uUseVehLocal > 0.5) ? vWinterLocalNorm.y : vWinterWorldNorm.y;

                        // Wheel-arch spray zones covering BOTH front cab doors/steps AND rear hopper/decal/tailgate!
                        float _archBoost = 0.0;
                        float _rearBoost = 0.0;
                        float _frontFace = 0.0;
                        if (uUseVehLocal > 0.5) {
                            float _fFan = smoothstep(3.75, 2.55, vWinterLocalPos.z) * smoothstep(0.65, 2.15, vWinterLocalPos.z);
                            float _rFan = smoothstep(-0.20, -1.25, vWinterLocalPos.z) * smoothstep(-4.05, -2.05, vWinterLocalPos.z);
                            _archBoost = max(_fFan * 0.92, _rFan * 1.00);
                            _rearBoost = smoothstep(-2.40, -3.25, vWinterLocalPos.z) * (0.45 + 0.55 * max(0.0, -vWinterLocalNorm.z));
                            _frontFace = smoothstep(2.95, 3.60, vWinterLocalPos.z) * max(0.0, vWinterLocalNorm.z);
                        }

                        // A) Rain wetness gloss on bare paint (before snow/slush/mud cover it)
                        if (uWetness > 0.005) {
                            diffuseColor.rgb *= (1.0 - uWetness * 0.09);
                            _wRoughTarget = mix(0.45, 0.16, uWetness);
                            _wRoughBoost = max(_wRoughBoost, uWetness * 0.82);
                        }

                        // B) Dirty Icy-Grey Winter Slush around Wheels, White Cab Doors/Bumper, Lower Hopper & Rear Tailgate
                        float _slushMask = 0.0;
                        if (uSlushCoat > 0.004) {
                            float _frontSplash = _frontFace * (1.0 - smoothstep(0.35, 1.38, _hRef)) * 0.72;
                            float _slushMaxY = 0.56 + uSlushCoat * (uSplashMaxY + _archBoost * 0.62 + _rearBoost * 0.84);
                            float _slushBase = 1.0 - smoothstep(0.24, _slushMaxY * 0.88, _hRef + (0.48 - _sBase.r) * 0.40);
                            float _slushSpray = (1.0 - smoothstep(0.42, _slushMaxY + 0.36, _hRef)) * _patSpeck * 0.84;
                            float _slushGate = clamp(uSlushCoat * (0.76 + 0.58 * _archBoost + 0.52 * _rearBoost + _frontSplash), 0.0, 1.0);
                            _slushMask = clamp(max(_slushBase * (0.40 + 0.60 * _patSlush), _slushSpray) * uSplashStrength * _slushGate, 0.0, 0.92);

                            // Contrast-calibrated dirty winter slush: reads clearly on BOTH white cab AND green hopper!
                            vec3 _dirtyCore = vec3(0.088, 0.094, 0.106);
                            vec3 _icyCrust  = vec3(0.285, 0.335, 0.395);
                            vec3 _slushCol  = mix(_dirtyCore, _icyCrust, smoothstep(0.24, 0.80, _sBase.b * 0.56 + _sFine.g * 0.50));
                            diffuseColor.rgb = mix(diffuseColor.rgb, _slushCol, _slushMask);
                        }

                        // C) Off-Road / Landfill Dark Wet Brown Mud (only when uMudCoat > 0)
                        float _mudMask = 0.0;
                        if (uMudCoat > 0.004) {
                            float _mudMaxY = 0.46 + uMudCoat * (uSplashMaxY * 0.92 + _archBoost * 0.50 + _rearBoost * 0.65);
                            float _mudLow = 1.0 - smoothstep(0.20, _mudMaxY * 0.84, _hRef + (0.46 - _sBase.r) * 0.38);
                            float _mudGate = clamp(uMudCoat * (0.70 + 0.55 * _archBoost + 0.45 * _rearBoost), 0.0, 1.0);
                            _mudMask = clamp(_mudLow * (0.38 + 0.62 * _patSlush) * uSplashStrength * _mudGate, 0.0, 0.90);
                            vec3 _mudCol = mix(vec3(0.068, 0.050, 0.034), vec3(0.024, 0.017, 0.011), _patSlush);
                            diffuseColor.rgb = mix(diffuseColor.rgb, _mudCol, _mudMask);
                        }

                        // D) Whitepass-Style Snowfall Coat: Thick Roof/Ledge Snow + Clinging White Snowflakes on Side Panels!
                        float _topSnow = 0.0;
                        float _sideFlakes = 0.0;
                        if (uSnowCoat > 0.004) {
                            // Roof, cab top, hood brow, bumper shelf, sloped tailgate deck & fender ledges
                            float _upMask = smoothstep(0.38, 0.80, _upDot) * smoothstep(0.42, 0.82, _hRef);
                            float _snowGrowth = smoothstep(0.02, 0.95, uSnowCoat * (0.68 + 0.52 * _patSnow));
                            _topSnow = clamp(_upMask * _snowGrowth * uSnowTopStrength, 0.0, 0.93);

                            // Delicate white snowflakes & frost flecks sticking to vertical doors, hopper & front grille
                            float _flakeField = smoothstep(0.64 - uSnowCoat * 0.22, 0.86 - uSnowCoat * 0.14, _sFine.b * 0.72 + _sFine.g * 0.42);
                            float _sideZone = (1.0 - _upMask * 0.85) * smoothstep(0.30, 0.95, _hRef);
                            _sideFlakes = clamp(_flakeField * _sideZone * uSnowCoat * (0.34 + 0.38 * _frontFace + 0.25 * _rearBoost), 0.0, 0.62);

                            vec3 _freshSnowCol = mix(vec3(0.70, 0.78, 0.86), vec3(0.91, 0.94, 0.98), _patSnow * 0.72 + 0.28);
                            diffuseColor.rgb = mix(diffuseColor.rgb, _freshSnowCol, max(_topSnow, _sideFlakes));
                        }

                        // Tactile 3D normal bump on crusty slush, mud & roof snow (follows every panel seamlessly!)
                        float _coatRelief = max(max(_slushMask, _mudMask), _topSnow);
                        if (uUseVehLocal > 0.5 && _coatRelief > 0.05) {
                            float _dU = (_hU.r - _sFine.r) * (_slushMask * 2.4 + _mudMask * 2.6) + (_hU.b - _sFine.b) * (_topSnow * 2.2 + _slushMask * 1.1);
                            float _dV = (_hV.r - _sFine.r) * (_slushMask * 2.4 + _mudMask * 2.6) + (_hV.b - _sFine.b) * (_topSnow * 2.2 + _slushMask * 1.1);
                            _wBodyNormPerturb = _dU * _domU + _dV * _domV;
                        }

                        // Roughness blend: wet mud glossy (~0.40), icy slush & fresh snow matte (~0.88..0.95)
                        float _winterCoat = clamp(_slushMask + _topSnow + _sideFlakes * 0.8, 0.0, 1.0);
                        if (_mudMask > 0.02) {
                            _wRoughTarget = mix(_wRoughTarget, 0.46, _mudMask);
                            _wRoughBoost = max(_wRoughBoost, _mudMask * 0.90);
                        }
                        if (_winterCoat > 0.02) {
                            _wRoughTarget = mix(_wRoughTarget, 0.92, _winterCoat);
                            _wRoughBoost = max(_wRoughBoost, _winterCoat * 0.94);
                        }
                    }
                }`
            )
            .replace(
                '#include <roughnessmap_fragment>',
                `#include <roughnessmap_fragment>
                if (_wRoughBoost > 0.001) {
                    roughnessFactor = mix(roughnessFactor, _wRoughTarget, _wRoughBoost);
                }`
            )
            .replace(
                '#include <normal_fragment_maps>',
                `#include <normal_fragment_maps>
                if (dot(_wTireNormPerturb, _wTireNormPerturb) > 0.00001) {
                    vec3 _tpV = _wTireNormPerturb - normal * dot(_wTireNormPerturb, normal);
                    normal = normalize(normal - _tpV);
                }
                if (dot(_wBodyNormPerturb, _wBodyNormPerturb) > 0.00001) {
                    vec3 _bpV = (viewMatrix * vec4(_wBodyNormPerturb, 0.0)).xyz;
                    _bpV -= normal * dot(_bpV, normal);
                    normal = normalize(normal - _bpV);
                }`
            );
    };
    mat.needsUpdate = true;
    return mat;
}

// Unified Ground Surface Physics Registry (Step 3 Calibrated Winter Traction & Plowing Resistance)
const SURFACES = Object.freeze({
    asphalt_dry:       Object.freeze({ id: 'asphalt_dry',       longitudinalGrip: 1.00, lateralGrip: 1.00, rollingResistance: 0.014, bumpRoughness: 0.004, sinkDepth: 0.000, brakeMultiplier: 1.00 }),
    asphalt_wet:       Object.freeze({ id: 'asphalt_wet',       longitudinalGrip: 0.86, lateralGrip: 0.84, rollingResistance: 0.017, bumpRoughness: 0.004, sinkDepth: 0.000, brakeMultiplier: 0.84 }),
    asphalt_slush:     Object.freeze({ id: 'asphalt_slush',     longitudinalGrip: 0.44, lateralGrip: 0.44, rollingResistance: 0.048, bumpRoughness: 0.009, sinkDepth: 0.010, brakeMultiplier: 0.44 }),
    curb:              Object.freeze({ id: 'curb',              longitudinalGrip: 0.90, lateralGrip: 0.88, rollingResistance: 0.022, bumpRoughness: 0.018, sinkDepth: 0.000, brakeMultiplier: 0.92 }),
    grass_dirt:        Object.freeze({ id: 'grass_dirt',        longitudinalGrip: 0.74, lateralGrip: 0.68, rollingResistance: 0.048, bumpRoughness: 0.024, sinkDepth: 0.018, brakeMultiplier: 0.72 }),
    snow_packed:       Object.freeze({ id: 'snow_packed',       longitudinalGrip: 0.38, lateralGrip: 0.36, rollingResistance: 0.064, bumpRoughness: 0.018, sinkDepth: 0.026, brakeMultiplier: 0.38 }),
    snow_deep_offroad: Object.freeze({ id: 'snow_deep_offroad', longitudinalGrip: 0.34, lateralGrip: 0.30, rollingResistance: 0.095, bumpRoughness: 0.038, sinkDepth: 0.058, brakeMultiplier: 0.35 }),
    rail_ballast:      Object.freeze({ id: 'rail_ballast',      longitudinalGrip: 0.72, lateralGrip: 0.66, rollingResistance: 0.052, bumpRoughness: 0.026, sinkDepth: 0.014, brakeMultiplier: 0.74 }),
    stream_water:      Object.freeze({ id: 'stream_water',      longitudinalGrip: 0.35, lateralGrip: 0.32, rollingResistance: 0.120, bumpRoughness: 0.020, sinkDepth: 0.080, brakeMultiplier: 0.35 }),
    stream_ice:        Object.freeze({ id: 'stream_ice',        longitudinalGrip: 0.22, lateralGrip: 0.18, rollingResistance: 0.020, bumpRoughness: 0.006, sinkDepth: 0.000, brakeMultiplier: 0.24 })
});

// ============================================================
// STEP 1: SHARED 3D TERRAIN, SPEED BUMPS & SCULPTED SNOW RELIEF
// Single source of truth for BOTH world.js meshes AND physics.js 4-corner suspension!
// ============================================================
// Okul (-24, -72) ve Hastane (72, -24) cevresinde 8 adet 3B hiz kesici kasis
const SPEED_BUMPS = Object.freeze([
    // Okul dogu caddesi (x = 0) & kuzey caddesi (z = -96)
    { x:   0, z: -80, axis: 'ns' },
    { x:   0, z: -64, axis: 'ns' },
    { x: -32, z: -96, axis: 'ew' },
    { x: -16, z: -96, axis: 'ew' },
    // Hastane bati acil caddesi (x = 48) & guney poliklinik caddesi (z = 0)
    { x:  48, z: -33, axis: 'ns' },
    { x:  48, z: -15, axis: 'ns' },
    { x:  64, z:   0, axis: 'ew' },
    { x:  80, z:   0, axis: 'ew' }
]);

function sampleSpeedBumpHeight(wx, wz) {
    if (!SPEED_BUMPS.length) return 0;
    let maxH = 0;
    for (let i = 0; i < SPEED_BUMPS.length; i++) {
        const b = SPEED_BUMPS[i];
        const across = b.axis === 'ew' ? Math.abs(wz - b.z) : Math.abs(wx - b.x);
        if (across >= 5.5) continue;
        const along = b.axis === 'ew' ? Math.abs(wx - b.x) : Math.abs(wz - b.z);
        if (along >= 1.15) continue;
        const edgeFade = across > 4.95 ? Math.max(0, (5.5 - across) / 0.55) : 1.0;
        const h = 0.135 * 0.5 * (1.0 + Math.cos(Math.PI * (along / 1.15))) * edgeFade;
        if (h > maxH) maxH = h;
    }
    return maxH;
}

// ============================================================
// PHASE A: OUTER PERIMETER CONCRETE CURB (±102.2) & LIVE CRUSHABLE SNOW BANK HEIGHT
// ============================================================
function sampleOuterCurbHeight(wx, wz) {
    let minD = 999;
    if (wz >= -102.6 && wz <= 102.6) {
        const dW = Math.abs(wx + 102.2);
        if (dW < minD) minD = dW;
        // East (+102.2): open at Landfill access (z=-102..-90) and Rail exit (z=-54..-42)
        if ((wz >= -90.0 && wz <= -54.0) || wz >= -42.0) {
            const dE = Math.abs(wx - 102.2);
            if (dE < minD) minD = dE;
        }
    }
    if (wx >= -102.6 && wx <= 102.6) {
        // North/South (±102.2): bridge parapets handle x in -54.2..-41.8
        if (wx <= -54.2 || wx >= -41.8) {
            const dN = Math.abs(wz + 102.2);
            if (dN < minD) minD = dN;
            const dS = Math.abs(wz - 102.2);
            if (dS < minD) minD = dS;
        }
    }
    if (minD >= 0.52) return 0;
    if (minD <= 0.23) return 0.28;
    const t = (0.52 - minD) / 0.29;
    return 0.032 + (t * t * (3 - 2 * t)) * (0.28 - 0.032);
}

// Samples remaining uncrushed height of interactive roadside snow drifts at world (wx, wz)
function sampleSnowBankHeightAt(wx, wz) {
    if (!snowBanksData || !snowBanksData.count) return 0;
    if (wx < -103.5 || wx > 103.5 || wz < -103.5 || wz > 103.5) return 0;
    const rc = [-96, -48, 0, 48, 96];
    let minRd = 999;
    for (let i = 0; i < 5; i++) {
        const dx = Math.abs(wx - rc[i]);
        if (dx < minRd) minRd = dx;
        const dz = Math.abs(wz - rc[i]);
        if (dz < minRd) minRd = dz;
    }
    if (minRd < 4.3 || minRd > 6.9) return 0;

    const d = snowBanksData;
    let maxH = 0;
    for (let i = 0; i < d.count; i++) {
        const rem = 1.0 - d.crush[i];
        if (rem <= 0.04) continue;
        const dx = wx - (d.x[i] + d.pushX[i]);
        if (dx < -1.8 || dx > 1.8) continue;
        const dz = wz - (d.z[i] + d.pushZ[i]);
        if (dz < -1.8 || dz > 1.8) continue;

        const c = d.cosR[i], s = d.sinR[i];
        const lx = Math.abs(dx * c - dz * s);
        const lz = Math.abs(dx * s + dz * c);
        const hx = d.halfX[i] * (1.0 + d.crush[i] * 0.30);
        const hz = d.halfZ[i] * (1.0 + d.crush[i] * 0.08);
        if (lx >= hx || lz >= hz) continue;

        const fx = 1.0 - (lx / hx);
        const fz = 1.0 - (lz / hz);
        const h = d.baseSy[i] * rem * 0.45 * Math.sqrt(fx * fz);
        if (h > maxH) maxH = h;
    }
    return maxH;
}

// Sculpted 3D winter snow blanket relief on city roads (raised snowy shoulders/center ridge + subtle frozen ripples;
// smoothly tapers to 0 inside intersections so N-S and E-W snow planes NEVER z-fight!)
function sampleRoadSnowDriftY(wx, wz) {
    if (wx < -102.5 || wx > 102.5 || wz < -102.5 || wz > 102.5) return 0;
    let minDX = 999, minDZ = 999;
    for (let i = 0; i < ROAD_COORDS_X.length; i++) {
        const dx = Math.abs(wx - ROAD_COORDS_X[i]);
        if (dx < minDX) minDX = dx;
    }
    for (let i = 0; i < ROAD_COORDS_Z.length; i++) {
        const dz = Math.abs(wz - ROAD_COORDS_Z[i]);
        if (dz < minDZ) minDZ = dz;
    }
    // Fade smoothly to 0 inside crossroad intersections
    const interFade = Math.max(0, Math.min(1, (Math.max(minDX, minDZ) - 6.4) / 2.6));
    if (interFade <= 0.001) return 0;

    const minRd = minDX < minDZ ? minDX : minDZ;
    if (minRd > 6.2) return 0;

    // Subtle wheel-rut trough at |d| ~ 2.6m vs sculpted snow ridge at center (0m) and curb shoulder (>4.4m)
    const centerRidge = Math.exp(-minRd * minRd * 1.15) * 0.036;
    const shoulder = Math.max(0, (minRd - 4.1) / 2.0);
    const curbSlope = shoulder * shoulder * 0.068;
    const wave = (Math.sin(wx * 0.42 + wz * 0.37) * 0.5 + Math.cos(wz * 0.68 - wx * 0.29) * 0.5) * 0.022;
    return (centerRidge + curbSlope + wave) * interFade;
}

// True 3D sculpted relief for off-road meadows/hillsides, landfill ruts, and city park lawns.
// Strictly 0 on paved city grid, perimeter curbs, weighbridge, security booth & bulldozer pad!
function sampleTerrainRelief(wx, wz, isSnow) {
    const snowBoost = isSnow ? 1.0 : 0.0;

    // 1. Inside 4x4 City Grid: only city park lawns (-24, 24) and (24, -24) get gentle sculpted mounds
    if (Math.abs(wx) <= 103.5 && Math.abs(wz) <= 103.5) {
        const p1x = wx + 24, p1z = wz - 24;
        const p2x = wx - 24, p2z = wz + 24;
        let px = 999, pz = 999;
        if (Math.abs(p1x) < 14.8 && Math.abs(p1z) < 14.8) { px = p1x; pz = p1z; }
        else if (Math.abs(p2x) < 14.8 && Math.abs(p2z) < 14.8) { px = p2x; pz = p2z; }
        if (px < 999) {
            const ax = Math.abs(px), az = Math.abs(pz);
            const distFountain = Math.hypot(px, pz);
            // Keep central stone walkways (|x|<2.1 or |z|<2.1), fountain (r<3.8) & outer bench margin flat
            const walkFade = Math.min(Math.max(0, (ax - 2.1) / 1.8), Math.max(0, (az - 2.1) / 1.8));
            const edgeFade = Math.min(Math.max(0, (14.6 - ax) / 2.2), Math.max(0, (14.6 - az) / 2.2));
            const fntFade = Math.max(0, Math.min(1, (distFountain - 3.6) / 2.2));
            const mask = Math.min(1, walkFade) * Math.min(1, edgeFade) * fntFade;
            if (mask > 0.001) {
                const mound = 0.5 + 0.5 * Math.sin(wx * 0.24 + wz * 0.21) * Math.cos(wz * 0.19 - wx * 0.17);
                return mask * mound * (0.11 + snowBoost * 0.13);
            }
        }
        return 0;
    }

    // 2. East Landfill Compound (X=112..192, Z=-108..-56): real heavy-machinery ruts!
    if (wx >= 111.5 && wx <= 192.5 && wz >= -108.5 && wz <= -55.5) {
        const edgeDist = Math.min(wx - 112.0, 192.0 - wx, wz - (-108.0), (-56.0) - wz);
        if (edgeDist <= 0.2) return 0;
        const edgeFade = Math.min(1.0, edgeDist / 4.2);
        // Keep weighbridge & security booth flat (X < 133, Z in -103..-83)
        let flatMask = 1.0;
        if (wx < 133 && wz > -103 && wz < -83) {
            const outS = Math.min((133 - wx) / 4.0, Math.min(wz - (-103), (-83) - wz) / 3.0);
            flatMask *= Math.max(0, 1.0 - Math.min(1.0, outS));
        }
        // Keep bulldozer (154, -64) pad flat
        const dDoz = Math.hypot(wx - 154, wz + 64);
        if (dDoz < 6.0) flatMask *= Math.max(0, (dDoz - 3.2) / 2.8);
        // Sari dokum alani (18 x 16 m) duz zemindir; cevresine 3.5 m'de yumusak gecis
        const bayOut = Math.hypot(Math.max(0, Math.abs(wx - 148) - 10.8), Math.max(0, Math.abs(wz + 82) - 9.8));
        const bayScale = Math.min(1.0, bayOut / 3.5);

        const ruts = Math.sin(wx * 0.34 + Math.cos(wz * 0.22) * 1.3) * 0.11
            + Math.cos(wz * 0.46 - wx * 0.19) * 0.085
            + Math.sin(wx * 0.78 + wz * 0.65) * 0.04;
        const drift = (0.04 + snowBoost * 0.07) * (0.5 + 0.5 * Math.sin(wx * 0.15 - wz * 0.18));
        return (ruts + drift) * edgeFade * flatMask * bayScale;
    }

    // 3. Keep East Landfill access boulevard (X=96..114, Z=-103..-89) & outer Stream banks flat
    if (wx >= 96 && wx <= 114 && Math.abs(wz + 96) < 7.2) return 0;
    if (Math.abs(wx + 48) < 7.8) return 0;
    if (Math.abs(wz + 48.0) < 7.8) return 0;

    // 4. Outer Off-Road Meadows & Snow Hillsides: dramatic Whitepass-style 3D snow swells & wheel moguls!
    const distCity = Math.max(Math.abs(wx) - 103.5, Math.abs(wz) - 103.5);
    const cityFade = Math.max(0, Math.min(1.0, distCity / 5.0));
    // Smooth taper away from landfill perimeter walls too
    const dxLf = Math.max(111.5 - wx, wx - 192.5, 0);
    const dzLf = Math.max(-108.5 - wz, wz - (-55.5), 0);
    const lfFade = Math.max(0, Math.min(1.0, Math.hypot(dxLf, dzLf) / 4.5));
    const mask = cityFade * lfFade;
    if (mask <= 0.001) return 0;

    const swell = (0.5 + 0.5 * Math.sin(wx * 0.082 + Math.cos(wz * 0.068) * 1.45)) * (0.24 + snowBoost * 0.14);
    const moguls = Math.sin(wx * 0.27 + wz * 0.21) * Math.cos(wz * 0.24 - wx * 0.16) * (0.14 + snowBoost * 0.06);
    const ripples = Math.sin(wx * 0.58 - wz * 0.49) * (0.038 + snowBoost * 0.025);
    return (swell + moguls + ripples) * mask;
}

// Registers an outdoor material ONCE, snapshots its exact original PBR properties (including map & vertexColors)
// in userData, so leaving Snow mode restores every property with zero blind 0xffffff resets!
function registerSnowMaterial(mat, opts) {
    if (!mat) return mat;
    if (!mat.userData) mat.userData = {};
    if (!mat.userData._origSnowState) {
        mat.userData._origSnowState = {
            map: mat.map || null,
            bumpMap: mat.bumpMap || null,
            bumpScale: (typeof mat.bumpScale === 'number') ? mat.bumpScale : null,
            roughnessMap: mat.roughnessMap || null,
            vertexColors: !!mat.vertexColors,
            color: mat.color ? mat.color.clone() : null,
            roughness: (typeof mat.roughness === 'number') ? mat.roughness : null,
            envMapIntensity: (typeof mat.envMapIntensity === 'number') ? mat.envMapIntensity : null,
            emissive: mat.emissive ? mat.emissive.clone() : null,
            emissiveIntensity: (typeof mat.emissiveIntensity === 'number') ? mat.emissiveIntensity : null
        };
    }
    snowMaterialsRegistry.push({
        mat,
        label: (opts && opts.label) || 'material',
        snowMap: (opts && opts.snowMap) ? opts.snowMap : null,
        snowBumpMap: (opts && opts.snowBumpMap) ? opts.snowBumpMap : null,
        snowBumpScale: (opts && typeof opts.snowBumpScale === 'number') ? opts.snowBumpScale : null,
        snowRoughnessMap: (opts && opts.snowRoughnessMap) ? opts.snowRoughnessMap : null,
        snowVertexColors: (opts && typeof opts.snowVertexColors === 'boolean') ? opts.snowVertexColors : null,
        snowColor: (opts && opts.snowColor !== undefined) ? new THREE.Color(opts.snowColor) : null,
        snowBlend: (opts && typeof opts.snowBlend === 'number') ? opts.snowBlend : 0.65,
        snowRoughness: (opts && typeof opts.snowRoughness === 'number') ? opts.snowRoughness : null,
        snowEnvMapIntensity: (opts && typeof opts.snowEnvMapIntensity === 'number') ? opts.snowEnvMapIntensity : null,
        snowEmissive: (opts && opts.snowEmissive !== undefined) ? new THREE.Color(opts.snowEmissive) : null,
        snowEmissiveIntensity: (opts && typeof opts.snowEmissiveIntensity === 'number') ? opts.snowEmissiveIntensity : null
    });
    return mat;
}
let rainSystem = null, snowSystem = null, groundMeshRef = null;
let snowWorldGroup = null, snowBanksIM = null;
let windshieldWeatherMesh = null;
let sideWindowWeatherMeshes = [];
let tireTracksPool = null;
let snowSprayPool = null;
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

// 7 clean cameras: 0..3 existing preserved (3 = Kokpit), 4 = Yan, 5 = Arka Çapraz, 6 = Serbest
const CAMERA_MODES = ['Dış', 'Geniş', 'Yüksek', 'İç', 'Yan', 'Arka Çapraz', 'Serbest'];
const CAMERA_TOAST_LABELS = [
    'Dış Kamera',
    'Geniş Kamera',
    'Yüksek Kamera',
    'Kokpit',
    'Yan Kamera',
    'Arka Çapraz',
    'Serbest Kamera'
];

// Free Orbit Camera State (zero per-frame allocations)
const freeCam = {
    targetYaw: 0,
    currentYaw: 0,
    targetPitch: 0.36,       // ~20.6 deg
    currentPitch: 0.36,
    minPitch: 8 * Math.PI / 180,
    maxPitch: 78 * Math.PI / 180,
    targetDistance: 12.5,
    currentDistance: 12.5,
    minDistance: 5.5,
    maxDistance: 30.0,
    zoomHoldDir: 0           // -1 = zoom in, +1 = zoom out, 0 = idle
};

const state = {
    collectedCount: 0,
    totalBins: 15,
    cargoCount: 0,
    isAnimating: false,
    animType: null,
    lightsOn: false,
    hazardsOn: false,
    blinkOn: false,        // sinyal/dortlu rolesi: su an yanik mi (js/main.js)
    beaconOn: false,
    wipersOn: false,
    cameraMode: 0,     // Default: Dış (Sinematik alçak)
    prevCameraMode: 0, // Restored after action camera ends
    timeOfDay: 0,      // 0: Gündüz, 1: Akşamüstü, 2: Gece
    weather: 0,        // 0: Güneşli, 1: Yağmurlu, 2: Karlı (DinamikWeather ile uyumlu bayrak)
    season: 'summer',             // 'summer' | 'winter'
    dynamicWeatherEnabled: true,
    cloudCover: 0.14,             // 0..1 bulutlanma
    rainIntensity: 0.0,           // 0..1 aktif yağmur şiddeti
    snowIntensity: 0.0,           // 0..1 aktif kar yağışı şiddeti
    groundWetness: 0.0,           // 0..1 asfalt ıslaklığı (yağmur veya kar erimesi)
    snowCover: 0.0,               // 0..1 yerdeki/çatıdaki genel kar örtüsü
    seasonMeltingToSummer: false,
    turnSignal: 0,     // 0: Kapalı, -1: Sol, 1: Sağ
    fuel: 100,         // 0..100 %
    isRefueling: false,
    trafficEnabled: true,
    pedestriansEnabled: true,
    touchControlsVisible: false, // Hidden by default on PC!
    shiftDone: false,
    shiftStarted: false,
    shiftTimer: 0,
    activeVehicle: 'garbage', // 'garbage' | 'sweeper' | 'snowplow'
    usingBlenderGarbage: false,
    sweeperLoaded: false,
    sweeperActive: false,
    sweeperDumping: false,
    sweeperCargo: 0,
    sweptCount: 0,
    plowDown: false,          // kar bicagi yerde mi
    plowSide: -1,             // kar yonu: -1 saga (kaldirima), 0 iki yana, 1 sola
    plowedMeters: 0,
    // User Settings (synced with Settings Modal & localStorage)
    maxSpeedKmh: 44,
    steerSensitivity: 1.0,
    masterVolume: 1.0,
    baseFov: 62,
    cameraHeightOffset: 0.18, // Airy ETS 2 high seat default (-0.20..+0.45)
    curbBumpEnabled: true,
    padRumble: true,
    graphicsQuality: IS_MOBILE_DEVICE ? 'medium' : 'high',  // 'low' | 'medium' | 'high' | 'ultra'
    fpsLimit: IS_MOBILE_DEVICE ? 40 : 60,                   // 30 | 40 | 45 | 60
    bloomEnabled: !IS_MOBILE_DEVICE,
    showFps: false,
    mirrorsEnabled: false,    // Mirrors OFF by default for max FPS (toggleable in Settings -> Görüntü)
    desktopControlsVisible: false,
    domeLightOn: false,
    windowOpen: false,
    windowOpenAmt: 0,
    radioOn: false,
    radioVoiceEnabled: false,
    cabDrawerOpen: false,
    childMode: false,
    sweeperWater: 100,        // 0..100 % yol supurgesi su tanki
    plowedRoadPct: 0,         // 0..100 % gercek kurenen cadde yuzdesi
    isWashing: false,         // yikama kemerinde aktif yikama
    dynamicTimeEnabled: false,// Ayarlar'dan acilip kapanan 12 dk gun-gece dongusu
    dayCyclePhase: 0.22,      // 0..1 (0.22 = gunduz, 0.50 = aksamustu, 0.80 = gece)
    customPlate: '',
    busNextStop: 0,
    busStopsDone: 0,
    busPassengersServed: 0,
    busDoorsOpen: false,
    potholesFixed: 0,
    lampsFixed: 0,
    firesOut: 0,
    carsTowed: 0
};

const vehiclesState = {};
['garbage', 'sweeper', 'snowplow', 'bus', 'asphalt', 'bucket', 'fire', 'tow'].forEach(k => {
    vehiclesState[k] = { pos: depotBayPos(DEPOT_BAYS[k] ? k : 'garbage'), heading: Math.PI, steerAngle: 0, fuel: 100 };
});

const vehicle = {
    pos: depotBayPos('garbage'),
    heading: Math.PI, // Facing North (-Z)
    speed: 0,
    steerAngle: 0,
    steerFL: 0,
    steerFR: 0,
    kinematics: {
        frontZ: 2.35,
        rearZ: -1.25,
        wheelbase: 3.60,
        frontTrack: 2.12,
        rearTrack: 1.96,
        wheelRadii: [0.50, 0.50, 0.50, 0.50]
    },
    prevWheelWorld: [
        { x: 0, z: 0, valid: false },
        { x: 0, z: 0, valid: false },
        { x: 0, z: 0, valid: false },
        { x: 0, z: 0, valid: false }
    ],
    gear: 'D',        // STRICTLY 'D' or 'R' (NO N, NO Park!)
    gearIndex: 1,       // 1..6 (D1..D6), -1 (R)
    gearLabel: 'D1',    // HUD & kokpit LCD etiketi ('D1'..'D6', 'R')
    rpm: 700,           // Canlı dizel motor devri (700..2080 RPM)
    rpmNorm: 0,         // 0..1 normalize devir
    throttle: 0,        // 0..1 yumuşatılmış gaz
    brakePressure: 0,   // 0..1 kademeli havalı fren basıncı
    shiftDipTimer: 0,   // Vites geçişi kısa tork kesintisi (0.14 s)
    shiftCooldown: 0,   // Vites avlanmasını önleyen bekleme
    reverseHoldTimer: 0,// Durduktan sonra R'ye yumuşak geçiş gecikmesi
    mass: 10500,        // Canlı kütle (10.500 kg boş -> 17.500 kg dolu)
    lastAccel: 0,       // Fren/gaz süspansiyon yatması için ivme
    physicsAccum: 0,    // Sabit 1/60s akümülatör
    prevPos: depotBayPos('garbage'),
    prevHeading: Math.PI,
    renderPos: depotBayPos('garbage'),
    renderHeading: Math.PI,
    prevHeave: 0,
    prevRoll: 0,
    prevPitch: 0,
    wheelspin: 0,          // 0..1 karda arka lastik patinaj şiddeti
    dirtLevel: 0.0,        // 0..1 sürdükçe biriken dinamik çamur/sulu kar kirliliği
    snowAccum: 0.0,        // 0..1 kar yağdıkça araç üstünde zamanla biriken kar kalınlığı
    snowCoat: 0.0,         // 0..1 yağışla biriken kar & yapışan kar taneleri
    slushCoat: 0.0,        // 0..1 karda sürdükçe tekerlek çevresinde biriken kirli kar
    mudCoat: 0.0,          // 0..1 toprak/döküm sahasında biriken çamur
    wetness: 0.0,          // 0..1 yağmurda ıslanma ve yıkanma
    absPhase: 0,           // ABS fren darbe fazı
    absActive: false,      // Karda/sulu zeminde ABS aktif mi
    cabShakeY: 0,          // 60Hz hedef kabin dikey mikro-sarsıntı (±0.012 m)
    cabShakeRoll: 0,       // 60Hz hedef kabin yanal mikro-sarsıntı (±0.004 rad)
    prevCabShakeY: 0,
    prevCabShakeRoll: 0,
    renderCabShakeY: 0,    // 144Hz interpolasyonlu kabin sarsıntısı (sıfır titreme)
    renderCabShakeRoll: 0,
    wheelOff: [0, 0, 0, 0],
    prevWheelOff: [0, 0, 0, 0],
    roll: 0,
    pitch: 0,
    joltRoll: 0,
    joltPitch: 0,
    susp: {
        comp: [0, 0, 0, 0],
        vel: [0, 0, 0, 0],
        groundY: [0.032, 0.032, 0.032, 0.032],
        prevGroundY: [0.032, 0.032, 0.032, 0.032],
        heave: 0,
        lastBumpMs: 0
    },
    lateralSlip: 0,   // Sideways snow/ice drift velocity (m/s along truck right vector)
    velX: 0,
    velZ: 0,
    lastTrackPos: new THREE.Vector3(9999, 0, 9999),
    lastWheelTrackPos: [
        { x: 9999, z: 9999, valid: false },
        { x: 9999, z: 9999, valid: false },
        { x: 9999, z: 9999, valid: false },
        { x: 9999, z: 9999, valid: false }
    ],
    maxFwdSpeed: 12.2, // ~44 km/h realistic heavy municipal truck
    maxRevSpeed: 4.2,  // ~15 km/h
    rearSensorDist: 99,
    seatBounceY: 0,
    seatBounceVel: 0,
    charmRoll: 0,
    charmRollVel: 0,
    charmPitch: 0,
    charmPitchVel: 0,
    prevAxleFrontZ: 28,
    prevAxleRearZ: 28,
    lastBumpThumpMs: 0,
    lastRailClackMs: 0
};

// Is dugmesinin ekranda yazan adi: Xbox kolu kullanilirken A, klavyede BOSLUK
const actionKey = () => document.body.classList.contains('pad-mode') ? 'A' : 'BOŞLUK';

// Klavye/dokunmatik (ac-kapa) ile Xbox kolu (kademeli) ayni yerde birlesir; surus kodu asagidaki uc degeri okur
const input = {
    left: false, right: false, gas: false, brake: false,
    padSteer: 0, padGas: 0, padBrake: 0,
    get steerAmount() { return (this.left || this.right) ? (this.left ? 1 : 0) - (this.right ? 1 : 0) : this.padSteer; },   // +1 sol, -1 sag
    get gasAmount() { return this.gas ? 1 : this.padGas; },
    get brakeAmount() { return this.brake ? 1 : this.padBrake; },
    clear() {
        this.left = this.right = this.gas = this.brake = false;
        this.padSteer = this.padGas = this.padBrake = 0;
    }
};
