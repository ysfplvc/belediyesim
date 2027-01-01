/**
 * ============================================================
 * PHASE A2: FULL-WORLD LIVE 3D DEFORMABLE SNOW HEIGHTFIELD (`SnowField`)
 * - 2048x2048 persistent world heightmap (X: 0.15m/texel, Z: 0.11m/texel)
 *   R = live snow depth (0..0.72m)
 *   G = snow compaction / damp slush (0..1)
 *   B = static ground base height (-0.25..+0.85m)
 *   A = city road surface mask (1 = road, 0 = sidewalk/off-road; FILM_* = kar biciginin gectigi yer)
 * - Smooth anti-aliased capsule carving + isotropic diagonal shader filtering
 *   (ZERO blocky stair-stepping on tight turns & curves, ZERO FPS loss!)
 * ============================================================
 */
const SnowField = (function () {
    const TEX_W = 2048;
    const TEX_H = 2048;
    const MIN_X = -112.0;
    const MAX_X = 196.0;
    const MIN_Z = -112.0;
    const MAX_Z = 112.0;
    const WORLD_W = MAX_X - MIN_X; // 308m -> 0.1504 m/texel
    const WORLD_D = MAX_Z - MIN_Z; // 224m -> 0.1094 m/texel (2x sharper curves!)
    const INV_W = 1.0 / WORLD_W;
    const INV_D = 1.0 / WORLD_D;
    const MAX_SNOW_H = 0.72;    // taze kar ~0,16 m; kureme setleri 0,65 m'ye kadar cikar
    const BASE_Y_MIN = -0.25;
    const BASE_Y_RANGE = 1.10;

    // Tighter near high-res grid snapped to exact world cell steps (denser vertices, zero extra cost!)
    const NEAR_SIZE = 36.0;
    let nearSegs = 128;
    let nearStep = NEAR_SIZE / nearSegs;
    // Orta halka: kar setleri uzakta da setli gorunsun (dusuk/orta kalitede kapali)
    const NEAR_R = 17.0, MID_R = 37.0, MID_STEP = 0.5, MID_SEGS = 152;
    const FAR_MAX_D = 0.19;     // uzak ortunun kaba ucgenleri dar setleri levha gibi kaldirmasin
    let midOn = true;
    const PATCH_DIM = 64;
    const FILM_ROAD = 200, FILM_SIDE = 60;   // kurenmis yer (yol / yol disi): tekerlek izi burada daha soluk kalir
    const FILM_TRACK = 0.42;
    const CELL_AREA = (WORLD_W / (TEX_W - 1)) * (WORLD_D / (TEX_H - 1));

    let ready = false;
    let data = null;        // Live RGBA Uint8Array (TEX_W * TEX_H * 4)
    let initRG = null;      // Cached fresh R,G snapshot for instant reset()
    let dataTex = null;
    let patchData = null;
    let patchTex = null;
    const patchPos = new THREE.Vector2();
    const STRIP_H = 32;                              // 2048/32 = 64 şerit (kare başına <0.8 ms)
    const STRIP_COUNT = TEX_H / STRIP_H;
    let stripData = null;
    let stripTex = null;
    const stripPos = new THREE.Vector2();
    const bandAccum = new Float32Array(STRIP_COUNT);
    const bandMelt = new Float32Array(STRIP_COUNT);
    let bandCursor = 0;
    let _fallbackUploadAcc = 0;

    let nearMesh = null;
    let midMesh = null;
    let farWorldMesh = null;
    let nearMat = null;
    let farMat = null;
    let sharedUniforms = null;

    let dirty = false;
    let dirtyMinX = TEX_W, dirtyMaxX = -1;
    let dirtyMinZ = TEX_H, dirtyMaxZ = -1;

    // Per-wheel & rolling dumpster carving anchor state (ZERO per-frame allocations)
    const wheelAnchors = [
        { x: 9999, z: 9999, valid: false },
        { x: 9999, z: 9999, valid: false },
        { x: 9999, z: 9999, valid: false },
        { x: 9999, z: 9999, valid: false }
    ];
    const binAnchor = { x: 9999, z: 9999, valid: false };
    let liveExtraDragN = 0;
    let liveSidePull = 0;
    let totalRoadTexels = 0;
    let clearedRoadTexels = 0;

    function _clamp(v, lo, hi) {
        return v < lo ? lo : (v > hi ? hi : v);
    }

    function _worldToTX(wx) {
        return _clamp(Math.round((wx - MIN_X) * INV_W * (TEX_W - 1)), 0, TEX_W - 1);
    }

    function _worldToTZ(wz) {
        return _clamp(Math.round((wz - MIN_Z) * INV_D * (TEX_H - 1)), 0, TEX_H - 1);
    }

    function _markDirty(tx0, tz0, tx1, tz1) {
        if (tx0 < dirtyMinX) dirtyMinX = tx0;
        if (tx1 > dirtyMaxX) dirtyMaxX = tx1;
        if (tz0 < dirtyMinZ) dirtyMinZ = tz0;
        if (tz1 > dirtyMaxZ) dirtyMaxZ = tz1;
        dirty = true;
    }

    function _buildInitialField(roadCoords, blockCenters) {
        data = new Uint8Array(TEX_W * TEX_H * 4);
        initRG = new Uint8Array(TEX_W * TEX_H * 2);
        totalRoadTexels = 0;
        clearedRoadTexels = 0;

        const rcX = (typeof ROAD_COORDS_X !== 'undefined') ? ROAD_COORDS_X : [-96, 0, 48, 96];
        const rcZ = (typeof ROAD_COORDS_Z !== 'undefined') ? ROAD_COORDS_Z : [-96, 0, 48, 96];
        const bc = blockCenters || [-72, -24, 24, 72];

        const rdX = new Float32Array(TEX_W);
        const sRdX = new Float32Array(TEX_W);
        const blkDx = new Float32Array(TEX_W);
        const blkBi = new Int8Array(TEX_W);
        for (let ix = 0; ix < TEX_W; ix++) {
            const wx = MIN_X + (ix / (TEX_W - 1)) * WORLD_W;
            let mD = 999, sD = 999;
            for (let i = 0; i < rcX.length; i++) {
                const diff = wx - rcX[i];
                const ad = Math.abs(diff);
                if (ad < mD) { mD = ad; sD = diff; }
            }
            rdX[ix] = mD; sRdX[ix] = sD;

            let bestB = -1, bDx = 999;
            for (let bi = 0; bi < bc.length; bi++) {
                const dx = Math.abs(wx - bc[bi]);
                if (dx < bDx) { bDx = dx; bestB = bi; }
            }
            blkDx[ix] = bDx; blkBi[ix] = bestB;
        }

        const rdZ = new Float32Array(TEX_H);
        const sRdZ = new Float32Array(TEX_H);
        const blkDz = new Float32Array(TEX_H);
        const blkBj = new Int8Array(TEX_H);
        for (let iz = 0; iz < TEX_H; iz++) {
            const wz = MIN_Z + (iz / (TEX_H - 1)) * WORLD_D;
            let mD = 999, sD = 999;
            for (let i = 0; i < rcZ.length; i++) {
                const diff = wz - rcZ[i];
                const ad = Math.abs(diff);
                if (ad < mD) { mD = ad; sD = diff; }
            }
            rdZ[iz] = mD; sRdZ[iz] = sD;

            let bestB = -1, bDz = 999;
            for (let bj = 0; bj < bc.length; bj++) {
                const dz = Math.abs(wz - bc[bj]);
                if (dz < bDz) { bDz = dz; bestB = bj; }
            }
            blkDz[iz] = bDz; blkBj[iz] = bestB;
        }

        const hasOuterCurb = typeof sampleOuterCurbHeight === 'function';
        const hasRelief = typeof sampleTerrainRelief === 'function';

        for (let iz = 0; iz < TEX_H; iz++) {
            const wz = MIN_Z + (iz / (TEX_H - 1)) * WORLD_D;
            const dZ = rdZ[iz];
            const signedZ = sRdZ[iz];
            const bDz = blkDz[iz];
            const bj = blkBj[iz];
            const inCityZ = (wz >= -102.0 && wz <= 102.0);
            const onLfZ = Math.abs(wz + 96) <= 6.1;
            const onBridgeZ = (Math.abs(wz + 96) <= 6.1 || Math.abs(wz) <= 6.1 || Math.abs(wz - 48) <= 6.1 || Math.abs(wz - 96) <= 6.1);

            for (let ix = 0; ix < TEX_W; ix++) {
                const wx = MIN_X + (ix / (TEX_W - 1)) * WORLD_W;
                const dX = rdX[ix];
                const signedX = sRdX[ix];
                const bDx = blkDx[ix];
                const bi = blkBi[ix];
                const inCityX = (wx >= -102.0 && wx <= 102.0);

                const edge = bDx > bDz ? bDx : bDz;
                const inBlock = inCityX && inCityZ && edge <= 18.24;
                const onStream = Math.abs(wx + 48.0) <= 5.95;
                const onBridge = onStream && onBridgeZ;
                const onRailTrack = (!onStream && Math.abs(wz + 48.0) <= 2.65 && !(inCityX && dX <= 6.05));
                const onRailShoulder = (!onStream && !onRailTrack && Math.abs(wz + 48.0) <= 6.05 && !(inCityX && dX <= 6.05));
                const onLfRoad = (wx >= 96.0 && wx <= 112.2 && onLfZ);
                const onLandfillPad = (wx >= 112.0 && wx <= 192.0 && wz >= -108.0 && wz <= -56.0);
                const onCityRoad = (inCityX && inCityZ && ((dX <= 6.05 && !onStream) || dZ <= 6.05)) || onLfRoad;

                // Subtle multi-frequency natural snow undulation
                const n1 = Math.sin(wx * 0.23 + wz * 0.19) * Math.cos(wz * 0.27 - wx * 0.14);
                const n2 = Math.sin(wx * 0.71 - wz * 0.63) * 0.5;
                const windDrift = (n1 * 0.65 + n2 * 0.35);

                let baseY = 0.008;
                let depth = 0.175 + windDrift * 0.032;
                let compact = 0.0;
                let roadFlag = 0;

                if (onStream && !onBridge) {
                    baseY = -0.25;
                    depth = 0.0;
                    compact = 0.0;
                    roadFlag = 0;
                } else if (onRailTrack) {
                    baseY = 0.104;
                    depth = 0.022 + windDrift * 0.005;
                    compact = 0.22;
                    roadFlag = 0;
                } else if (onRailShoulder) {
                    baseY = 0.032;
                    depth = 0.115 + windDrift * 0.018;
                    compact = 0.14;
                    roadFlag = 0;
                } else if (inBlock) {
                    const isFuel = (bi === 1 && bj === 3);
                    const isDepot = (bi === 2 && bj === 0);
                    const isFuelOrDepot = isFuel || isDepot;
                    const isPark = (bi === 1 && bj === 2) || (bi === 2 && bj === 1);
                    if (edge > 16.6 && binBayAt(wx, wz, -0.20)) {       // konteyner cebi: yol hizasinda (kar, cep bordurunu orter)
                        baseY = 0.044;
                        depth = 0.092 + windDrift * 0.014;
                    } else if (edge <= 17.96) {
                        const rel = (isPark && hasRelief) ? sampleTerrainRelief(wx, wz, false) : 0;
                        baseY = isPark ? (0.285 + rel) : (isFuelOrDepot ? 0.274 : 0.244);
                        if (isFuelOrDepot) {
                            const inGarage = isDepot && wx > DEPOT_POS.x + GARAGE.x0 && wx < DEPOT_POS.x + GARAGE.x1 && wz > DEPOT_POS.z + GARAGE.front;
                            const underFuelCanopy = isFuel && Math.abs(wx + 24) < 9.0 && Math.abs(wz - 70) < 6.0;
                            if (inGarage) {
                                depth = 0.0;
                            } else if (underFuelCanopy) {
                                depth = 0.026 + Math.max(0, windDrift) * 0.012;
                                compact = 0.42;
                            } else {
                                depth = 0.072 + windDrift * 0.016;
                                compact = 0.18;
                            }
                        } else if (isPark) {
                            const distFnt = Math.hypot(wx - bc[bi], wz - bc[bj]);
                            if (distFnt < 2.88) {
                                depth = 0.0;
                            } else if (bDx <= 14.8 && bDz <= 14.8 && bDx > 1.75 && bDz > 1.75) {
                                depth = 0.145 + windDrift * 0.028;
                            } else {
                                depth = 0.088 + windDrift * 0.014;
                            }
                        } else {
                            depth = 0.088 + windDrift * 0.014;
                        }
                    } else {
                        const t = (18.24 - edge) / 0.28;
                        baseY = 0.044 + (t * t * (3 - 2 * t)) * (0.244 - 0.044);
                        depth = 0.12 + (1.0 - t) * 0.08 + windDrift * 0.018;
                    }
                } else if (onCityRoad) {
                    roadFlag = 255;
                    const minRd = onLfRoad ? Math.abs(wz + 96) : (dX < dZ ? dX : dZ);
                    const u = _clamp(minRd / 6.0, 0, 1);
                    baseY = 0.044 + (1.0 - u * u) * 0.012;

                    depth = 0.155 + windDrift * 0.022;
                    if (minRd > 4.25) {
                        const sh = (minRd - 4.25) / 1.85;
                        const interFade = onLfRoad ? 1.0 : _clamp((Math.max(dX, dZ) - 6.8) / 2.2, 0, 1);
                        depth += sh * sh * (0.115 + Math.max(0, n1) * 0.045) * interFade;
                    }

                    // Very subtle pre-existing single-car tire tracks
                    let trackPress = 0;
                    if (!onLfRoad) {
                        if (dX <= 5.5) {
                            const wander = Math.sin(wz * 0.065 + wx * 0.03) * 0.13;
                            const t1 = Math.abs((signedX - 1.92) - wander);
                            const t2 = Math.abs((signedX - 3.48) - wander);
                            const dt = t1 < t2 ? t1 : t2;
                            if (dt < 0.30) {
                                const p = 1.0 - (dt / 0.30);
                                trackPress = Math.max(trackPress, p * p);
                            }
                        }
                        if (dZ <= 5.5) {
                            const wander = Math.sin(wx * 0.065 + wz * 0.03) * 0.13;
                            const t1 = Math.abs((signedZ - 1.92) - wander);
                            const t2 = Math.abs((signedZ - 3.48) - wander);
                            const dt = t1 < t2 ? t1 : t2;
                            if (dt < 0.30) {
                                const p = 1.0 - (dt / 0.30);
                                trackPress = Math.max(trackPress, p * p);
                            }
                        }
                    } else {
                        const t1 = Math.abs((wz + 96) - 0.80);
                        const t2 = Math.abs((wz + 96) + 0.80);
                        const dt = t1 < t2 ? t1 : t2;
                        if (dt < 0.30) {
                            const p = 1.0 - (dt / 0.30);
                            trackPress = Math.max(trackPress, p * p);
                        }
                    }

                    if (trackPress > 0.01) {
                        depth = Math.max(0.085, depth - trackPress * 0.044);
                        compact = Math.max(compact, trackPress * 0.24);
                    }
                } else if (onLandfillPad) {
                    const rel = hasRelief ? sampleTerrainRelief(wx, wz, false) : 0;
                    baseY = 0.036 + rel;
                    const scaleH = sampleWeighbridgeHeight(wx, wz);
                    if (scaleH > 0) {
                        baseY = Math.max(baseY, scaleH);
                        depth = 0.025;
                        compact = 0.45;
                    } else {
                        depth = 0.135 + windDrift * 0.028;
                        compact = 0.18;
                    }
                } else {
                    const rel = hasRelief ? sampleTerrainRelief(wx, wz, false) : 0;
                    baseY = 0.010 + rel;
                    depth = 0.185 + windDrift * 0.042;
                }

                if (hasOuterCurb) {
                    const oc = sampleOuterCurbHeight(wx, wz);
                    if (oc > 0.05) {
                        if (oc > baseY) baseY = oc;
                        depth = Math.min(depth, 0.042);
                    }
                }

                const rByte = Math.round(_clamp(depth / MAX_SNOW_H, 0, 1) * 255);
                const gByte = Math.round(_clamp(compact, 0, 1) * 255);
                const bByte = Math.round(_clamp((baseY - BASE_Y_MIN) / BASE_Y_RANGE, 0, 1) * 255);

                const pIdx = (iz * TEX_W + ix);
                const dIdx = pIdx * 4;
                data[dIdx] = rByte;
                data[dIdx + 1] = gByte;
                data[dIdx + 2] = bByte;
                data[dIdx + 3] = roadFlag;
                if (roadFlag === 255) totalRoadTexels++;

                initRG[pIdx * 2] = rByte;
                initRG[pIdx * 2 + 1] = gByte;
            }
        }
    }

    // Build ONE seamless non-overlapping BufferGeometry covering the ENTIRE playable world (1 draw call!)
    function _buildFarWorldGeometry(roadCoords, blockCenters) {
        const rcX = (typeof ROAD_COORDS_X !== 'undefined') ? ROAD_COORDS_X : [-96, 0, 48, 96];
        const rcZ = (typeof ROAD_COORDS_Z !== 'undefined') ? ROAD_COORDS_Z : [-96, 0, 48, 96];
        const bc = blockCenters || [-72, -24, 24, 72];
        const parts = [];

        const pushRect = (cx, cz, w, d, segsX, segsZ) => {
            const g = new THREE.PlaneGeometry(w, d, segsX, segsZ);
            g.rotateX(-Math.PI / 2);
            const pos = g.attributes.position;
            for (let i = 0; i < pos.count; i++) {
                pos.setX(i, pos.getX(i) + cx);
                pos.setZ(i, pos.getZ(i) + cz);
            }
            parts.push(g);
        };

        // 1. 4 N-S City Avenues (x = -96, 0, 48, 96)
        for (let i = 0; i < rcX.length; i++) {
            pushRect(rcX[i], 0, 12.0, 204.0, 8, 64);
        }
        // 2. 4 E-W City Avenues (span across the 4 bridges over x=-48!)
        for (let i = 0; i < rcZ.length; i++) {
            pushRect(-48.0, rcZ[i], 84.0, 12.0, 24, 6); // x=-90..-6 (includes x=-48 bridge!)
            pushRect( 24.0, rcZ[i], 36.0, 12.0, 12, 6);
            pushRect( 72.0, rcZ[i], 36.0, 12.0, 12, 6);
        }
        // 2b. Rail corridor snow segments at z=-48 (1m Z resolution -> zero curb-to-rail height bridging!)
        pushRect(-72.0, -48.0, 36.0, 12.0, 12, 12);
        pushRect(-24.0, -48.0, 36.0, 12.0, 12, 12);
        pushRect( 24.0, -48.0, 36.0, 12.0, 12, 12);
        pushRect( 72.0, -48.0, 36.0, 12.0, 12, 12);
        // 3. All 16 City Blocks
        for (let bi = 0; bi < bc.length; bi++) {
            for (let bj = 0; bj < bc.length; bj++) {
                const isPark = (bi === 1 && bj === 2) || (bi === 2 && bj === 1);
                const segs = isPark ? 16 : 10;
                pushRect(bc[bi], bc[bj], 36.0, 36.0, segs, segs);
            }
        }
        // 4. East Landfill Access Boulevard (X = 102..112, Z = -102..-90)
        pushRect(107.0, -96.0, 10.0, 12.0, 4, 6);
        // 5. East Landfill Compound Pad (X = 112..192, Z = -108..-56 -> 80x52m)
        pushRect(152.0, -82.0, 80.0, 52.0, 32, 22);
        // 6. Non-overlapping Outer Margins (leaves x=-54..-42 open north & south for stream!)
        pushRect(-107.0,    0.0,  10.0, 224.0,  4, 48); // West
        pushRect( -78.0, -107.0,  48.0,  10.0, 12,  4); // North-West of stream
        pushRect(  30.0, -107.0, 144.0,  10.0, 32,  4); // North-East of stream
        pushRect( -78.0,  107.0,  48.0,  10.0, 12,  4); // South-West of stream
        pushRect(  30.0,  107.0, 144.0,  10.0, 32,  4); // South-East of stream
        pushRect( 107.0, -107.0,  10.0,  10.0,  4,  4); // East north of landfill gate
        pushRect( 107.0,   11.0,  10.0, 202.0,  4, 40); // East south of landfill gate
        pushRect( 154.0, -110.0,  84.0,   4.0, 24,  2); // Far-east north strip
        pushRect( 154.0,   28.0,  84.0, 168.0, 24, 34); // Far-east south of landfill
        pushRect( 194.0,  -82.0,   4.0,  52.0,  2, 14); // Far-east behind landfill

        let totalVerts = 0, totalIdx = 0;
        for (let i = 0; i < parts.length; i++) {
            totalVerts += parts[i].attributes.position.count;
            totalIdx += parts[i].index.count;
        }
        const mergedPos = new Float32Array(totalVerts * 3);
        const mergedNorm = new Float32Array(totalVerts * 3);
        const mergedUV = new Float32Array(totalVerts * 2);
        const mergedIdx = new Uint32Array(totalIdx);

        let vOff = 0, iOff = 0;
        for (let i = 0; i < parts.length; i++) {
            const g = parts[i];
            mergedPos.set(g.attributes.position.array, vOff * 3);
            mergedNorm.set(g.attributes.normal.array, vOff * 3);
            mergedUV.set(g.attributes.uv.array, vOff * 2);
            const idx = g.index.array;
            for (let k = 0; k < idx.length; k++) mergedIdx[iOff + k] = idx[k] + vOff;
            vOff += g.attributes.position.count;
            iOff += idx.length;
            g.dispose();
        }

        const out = new THREE.BufferGeometry();
        out.setAttribute('position', new THREE.BufferAttribute(mergedPos, 3));
        out.setAttribute('normal', new THREE.BufferAttribute(mergedNorm, 3));
        out.setAttribute('uv', new THREE.BufferAttribute(mergedUV, 2));
        out.setIndex(new THREE.BufferAttribute(mergedIdx, 1));
        return out;
    }

    // level: 'near' | 'mid' | 'far'
    function _createSnowFieldMaterial(level) {
        const isNear = level === 'near';
        const mat = new THREE.MeshStandardMaterial({
            color: 0xffffff,
            roughness: 0.92,
            metalness: 0.0,
            envMapIntensity: 0.58,
            transparent: false,
            depthWrite: true,
            polygonOffset: true,
            polygonOffsetFactor: isNear ? -2 : -1,
            polygonOffsetUnits: isNear ? -2 : -1
        });
        mat.customProgramCacheKey = () => 'snowfield_' + level + '_v7';
        mat.onBeforeCompile = shader => {
            shader.uniforms.uSnowMap = sharedUniforms.uSnowMap;
            shader.uniforms.uSnowBounds = sharedUniforms.uSnowBounds;
            shader.uniforms.uSnowTexel = sharedUniforms.uSnowTexel;
            shader.uniforms.uNearCenter = sharedUniforms.uNearCenter;
            shader.uniforms.uMaxSnowH = sharedUniforms.uMaxSnowH;
            shader.uniforms.uDayNightMix = sharedUniforms.uDayNightMix;
            shader.uniforms.uIsNear = { value: isNear ? 1.0 : 0.0 };
            shader.uniforms.uRing = sharedUniforms.uRing[level];
            shader.uniforms.uFastFar = sharedUniforms.uFastFar;
            if (level === 'far') shader.uniforms.uBays = sharedUniforms.uBays;

            shader.vertexShader = shader.vertexShader
                .replace(
                    '#include <common>',
                    `#include <common>
                    uniform sampler2D uSnowMap;
                    uniform vec4 uSnowBounds;
                    uniform vec3 uNearCenter;
                    uniform float uMaxSnowH;
                    uniform float uIsNear;
                    ${level !== 'far' ? '' : 'uniform vec4 uBays[' + BIN_BAYS.length + '];'}
                    varying vec2 vSfUV;
                    varying vec2 vSfWorldXZ;`
                )
                .replace(
                    '#include <begin_vertex>',
                    `#include <begin_vertex>
                    vec3 _sfW = (modelMatrix * vec4(transformed, 1.0)).xyz;
                    vec2 _sfUV = clamp((_sfW.xz - uSnowBounds.xy) * uSnowBounds.zw, vec2(0.0005), vec2(0.9995));
                    vec4 _sfD = texture2D(uSnowMap, _sfUV);
                    float _sfBaseY = ${BASE_Y_MIN.toFixed(4)} + _sfD.b * ${BASE_Y_RANGE.toFixed(4)};
                    float _sfDepth = ${level === 'far' ? `min(_sfD.r * uMaxSnowH, ${FAR_MAX_D.toFixed(3)})` : '_sfD.r * uMaxSnowH'};
                    float _sfEX = min(_sfW.x - ${MIN_X.toFixed(1)}, ${MAX_X.toFixed(1)} - _sfW.x);
                    float _sfEZ = min(_sfW.z - ${MIN_Z.toFixed(1)}, ${MAX_Z.toFixed(1)} - _sfW.z);
                    float _sfBorder = smoothstep(0.0, 4.0, min(_sfEX, _sfEZ));
                    transformed.y = _sfBaseY + _sfDepth * _sfBorder;
                    ${level !== 'far' ? '' : `// Uzak ortu kaba ucgenli: konteyner cebini duz kaldirim gibi ortmeli, yoksa taslar acikta kalir
                    for (int i = 0; i < ${BIN_BAYS.length}; i++) {
                        vec2 _bq = abs(_sfW.xz - uBays[i].xy) - uBays[i].zw;
                        if (max(_bq.x, _bq.y) < 0.0) transformed.y += 0.2;
                    }`}
                    vSfUV = _sfUV;
                    vSfWorldXZ = _sfW.xz;`
                );

            shader.fragmentShader = shader.fragmentShader
                .replace(
                    '#include <common>',
                    `#include <common>
                    uniform sampler2D uSnowMap;
                    uniform vec2 uSnowTexel;
                    uniform vec3 uNearCenter;
                    uniform float uMaxSnowH;
                    uniform float uDayNightMix;
                    uniform float uIsNear;
                    uniform float uFastFar;
                    uniform vec2 uRing;
                    varying vec2 vSfUV;
                    varying vec2 vSfWorldXZ;`
                )
                .replace(
                    '#include <color_fragment>',
                    `#include <color_fragment>
                    float _sfDist = length(vSfWorldXZ - uNearCenter.xy);
                    if (_sfDist < uRing.x || _sfDist > uRing.y) discard;
                    vec4 _sfC = texture2D(uSnowMap, vSfUV);
                    float _sfDepth = _sfC.r * uMaxSnowH;
                    float _sfCompact = _sfC.g;
                    float _sfIsRoad = _sfC.a;
                    if (_sfDepth < 0.010) discard;

                    float _sfEX = min(vSfWorldXZ.x - ${MIN_X.toFixed(1)}, ${MAX_X.toFixed(1)} - vSfWorldXZ.x);
                    float _sfEZ = min(vSfWorldXZ.y - ${MIN_Z.toFixed(1)}, ${MAX_Z.toFixed(1)} - vSfWorldXZ.y);
                    float _sfBorder = smoothstep(0.0, 4.0, min(_sfEX, _sfEZ));
                    if (_sfBorder < 0.025) discard;

                    float _sfNX = 0.0, _sfNZ = 0.0;
                    float _sfSmoothComp = _sfCompact;
                    vec3 _sfSlushCol = (_sfIsRoad > 0.5) ? vec3(0.13, 0.17, 0.22) : vec3(0.28, 0.36, 0.46);
                    float _sfThinRim = smoothstep(0.010, 0.036, _sfDepth);
                    vec3 _sfRgb;

                    if (uIsNear < 0.5 && uFastFar > 0.5) {
                        // Mobile Far Snow (>17m): 1 texture tap, zero trig, brightness-matched to Near seam
                        _sfRgb = vec3(0.730, 0.796, 0.866);
                        float _sfCompMix = clamp(_sfCompact * (0.45 + 0.55 * (1.0 - smoothstep(0.02, 0.14, _sfDepth))), 0.0, 0.88);
                        _sfRgb = mix(_sfRgb, _sfSlushCol, _sfCompMix);
                    } else {
                        // Smooth isotropic 5-tap 45-deg diagonal filter (hardware bilinear blends 16 texels -> ZERO blocky curves!)
                        vec2 _sfOff = vec2(uSnowTexel.x * 1.12, uSnowTexel.y * 1.38);
                        vec4 _sfUL = texture2D(uSnowMap, vSfUV + vec2(-_sfOff.x,  _sfOff.y));
                        vec4 _sfUR = texture2D(uSnowMap, vSfUV + vec2( _sfOff.x,  _sfOff.y));
                        vec4 _sfDL = texture2D(uSnowMap, vSfUV + vec2(-_sfOff.x, -_sfOff.y));
                        vec4 _sfDR = texture2D(uSnowMap, vSfUV + vec2( _sfOff.x, -_sfOff.y));

                        float _sfHUL = _sfUL.r * uMaxSnowH;
                        float _sfHUR = _sfUR.r * uMaxSnowH;
                        float _sfHDL = _sfDL.r * uMaxSnowH;
                        float _sfHDR = _sfDR.r * uMaxSnowH;

                        float _sfSmoothD = (_sfDepth * 2.0 + _sfHUL + _sfHUR + _sfHDL + _sfHDR) * 0.1666667;
                        _sfSmoothComp = (_sfCompact * 2.0 + _sfUL.g + _sfUR.g + _sfDL.g + _sfDR.g) * 0.1666667;
                        float _sfAvgNb = (_sfHUL + _sfHUR + _sfHDL + _sfHDR) * 0.25;
                        float _sfLap = _sfAvgNb - _sfSmoothD;

                        _sfNX = ((_sfHUL + _sfHDL) - (_sfHUR + _sfHDR)) * 0.5;
                        _sfNZ = ((_sfHDL + _sfHDR) - (_sfHUL + _sfHUR)) * 0.5;

                        float _sfNightRelief = mix(1.18, 1.0, uDayNightMix);
                        float _sfGrooveAO = clamp(_sfLap * 27.0 * _sfNightRelief, 0.0, 0.78);
                        float _sfBermLift = clamp(-_sfLap * 21.0, 0.0, 0.45);

                        float _sfG1 = sin(vSfWorldXZ.x * 3.7 + vSfWorldXZ.y * 2.9) * cos(vSfWorldXZ.y * 4.3 - vSfWorldXZ.x * 2.1);
                        float _sfG2 = sin(vSfWorldXZ.x * 19.3 - vSfWorldXZ.y * 17.1) * cos(vSfWorldXZ.x * 13.7 + vSfWorldXZ.y * 23.4);
                        float _sfGrain = 0.5 + 0.30 * _sfG1 + 0.20 * _sfG2;

                        vec3 _sfFreshCol = mix(vec3(0.55, 0.65, 0.76), vec3(0.84, 0.89, 0.94), clamp(0.52 + _sfGrain * 0.28 + _sfBermLift * 0.52, 0.0, 1.0));
                        vec3 _sfGrooveShadow = vec3(0.19, 0.28, 0.40);

                        _sfRgb = mix(_sfFreshCol, _sfGrooveShadow, _sfGrooveAO * 0.78);
                        float _sfCompMix = clamp(_sfSmoothComp * (0.46 + 0.54 * (1.0 - smoothstep(0.02, 0.14, _sfSmoothD))), 0.0, 0.88);
                        _sfRgb = mix(_sfRgb, _sfSlushCol, _sfCompMix);

                        // View-dependent crystalline snow sparkle
                        vec3 _sfVDir = normalize(vViewPosition);
                        float _sfSpA = sin(vSfWorldXZ.x * 47.0 + vSfWorldXZ.y * 31.0 + _sfVDir.x * 11.5);
                        float _sfSpB = sin(vSfWorldXZ.x * 29.0 - vSfWorldXZ.y * 53.0 + _sfVDir.z * 11.5);
                        float _sfSpark = smoothstep(0.91, 0.992, _sfSpA * _sfSpB);
                        _sfRgb += vec3(0.22, 0.25, 0.30) * _sfSpark * (1.0 - _sfSmoothComp) * (0.22 + 0.78 * uDayNightMix);
                    }

                    _sfRgb = mix(_sfSlushCol, _sfRgb, _sfThinRim);
                    diffuseColor.rgb = _sfRgb;`
                )
                .replace(
                    '#include <roughnessmap_fragment>',
                    `#include <roughnessmap_fragment>
                    roughnessFactor = mix(0.94, 0.40, clamp(_sfSmoothComp * 0.92, 0.0, 0.92));`
                )
                .replace(
                    '#include <normal_fragment_maps>',
                    `#include <normal_fragment_maps>
                    if (uIsNear > 0.5 || uFastFar < 0.5) {
                        float _sfMicroX = cos(vSfWorldXZ.x * 7.5 + vSfWorldXZ.y * 5.2) * 0.075 * (1.0 - _sfSmoothComp * 0.5);
                        float _sfMicroZ = sin(vSfWorldXZ.y * 8.1 - vSfWorldXZ.x * 4.8) * 0.075 * (1.0 - _sfSmoothComp * 0.5);
                        float _sfSlopeGain = mix(1.15, 1.0, uDayNightMix);
                        vec3 _sfWorldN = normalize(vec3(_sfNX * 6.8 * _sfSlopeGain + _sfMicroX, 1.0, _sfNZ * 6.8 * _sfSlopeGain + _sfMicroZ));
                        normal = normalize((viewMatrix * vec4(_sfWorldN, 0.0)).xyz);
                    }`
                );
        };
        mat.needsUpdate = true;
        return mat;
    }

    function init(roadCoords, blockCenters, parentGroup) {
        if (ready || typeof scene === 'undefined' || !scene) return;
        _buildInitialField(roadCoords, blockCenters);

        dataTex = new THREE.DataTexture(data, TEX_W, TEX_H, THREE.RGBAFormat, THREE.UnsignedByteType);
        dataTex.minFilter = THREE.LinearFilter;
        dataTex.magFilter = THREE.LinearFilter;
        dataTex.wrapS = THREE.ClampToEdgeWrapping;
        dataTex.wrapT = THREE.ClampToEdgeWrapping;
        dataTex.generateMipmaps = false;
        dataTex.flipY = false;
        dataTex.needsUpdate = true;

        patchData = new Uint8Array(PATCH_DIM * PATCH_DIM * 4);
        patchTex = new THREE.DataTexture(patchData, PATCH_DIM, PATCH_DIM, THREE.RGBAFormat, THREE.UnsignedByteType);
        patchTex.minFilter = THREE.LinearFilter;
        patchTex.magFilter = THREE.LinearFilter;
        patchTex.generateMipmaps = false;
        patchTex.flipY = false;

        stripData = new Uint8Array(TEX_W * STRIP_H * 4);
        stripTex = new THREE.DataTexture(stripData, TEX_W, STRIP_H, THREE.RGBAFormat, THREE.UnsignedByteType);
        stripTex.minFilter = THREE.LinearFilter;
        stripTex.magFilter = THREE.LinearFilter;
        stripTex.generateMipmaps = false;
        stripTex.flipY = false;

        sharedUniforms = {
            uSnowMap: { value: dataTex },
            uSnowBounds: { value: new THREE.Vector4(MIN_X, MIN_Z, INV_W, INV_D) },
            uSnowTexel: { value: new THREE.Vector2(1.0 / TEX_W, 1.0 / TEX_H) },
            uNearCenter: { value: new THREE.Vector3(3.1, 28.0, 0.0) },
            uMaxSnowH: { value: MAX_SNOW_H },
            uDayNightMix: { value: 1.0 },
            uFastFar: { value: 0.0 },
            uBays: { value: BIN_BAYS.map(b => new THREE.Vector4(b.bx + b.nx * 17.56 + b.tx * b.a, b.bz + b.nz * 17.56 + b.tz * b.a, b.nx ? 0.56 : 0.94, b.nx ? 0.94 : 0.56)) },
            uRing: {
                near: { value: new THREE.Vector2(-1, NEAR_R + 0.05) },
                mid: { value: new THREE.Vector2(NEAR_R - 0.05, MID_R + 0.05) },
                far: { value: new THREE.Vector2(MID_R - 0.05, 1e6) }
            }
        };

        // 1. High-resolution truck-centered deformable 3D mesh (snapped to world cell steps)
        const nearGeo = new THREE.PlaneGeometry(NEAR_SIZE, NEAR_SIZE, nearSegs, nearSegs);
        nearGeo.rotateX(-Math.PI / 2);
        nearMat = _createSnowFieldMaterial('near');
        nearMesh = new THREE.Mesh(nearGeo, nearMat);
        nearMesh.name = 'Snow_Field_Near';
        nearMesh.receiveShadow = true;
        nearMesh.castShadow = false;
        nearMesh.frustumCulled = false;
        nearMesh.renderOrder = -5;

        const midGeo = new THREE.PlaneGeometry(MID_SEGS * MID_STEP, MID_SEGS * MID_STEP, MID_SEGS, MID_SEGS);
        midGeo.rotateX(-Math.PI / 2);
        midMesh = new THREE.Mesh(midGeo, _createSnowFieldMaterial('mid'));
        midMesh.name = 'Snow_Field_Mid';
        midMesh.receiveShadow = true;
        midMesh.frustumCulled = false;
        midMesh.renderOrder = -5;

        // 2. Single merged full-world far blanket (Early-Z cuts road/sidewalk overdraw!)
        const farGeo = _buildFarWorldGeometry(roadCoords, blockCenters);
        farMat = _createSnowFieldMaterial('far');
        farWorldMesh = new THREE.Mesh(farGeo, farMat);
        farWorldMesh.name = 'Snow_Field_FarWorld';
        farWorldMesh.receiveShadow = true;
        farWorldMesh.castShadow = false;
        farWorldMesh.frustumCulled = false;
        farWorldMesh.renderOrder = -4;

        const targetParent = parentGroup || snowWorldGroup || scene;
        targetParent.add(nearMesh);
        targetParent.add(midMesh);
        targetParent.add(farWorldMesh);

        ready = true;
        clearAll();
        _syncMidRing();
        syncLighting(typeof state !== 'undefined' ? state.timeOfDay : 0);
        setVisible(typeof state !== 'undefined' && ((state.snowCover || 0) > 0.006 || state.weather === 2));
    }

    function setVisible(vis) {
        if (nearMesh) nearMesh.visible = !!vis;
        if (midMesh) midMesh.visible = !!vis && midOn;
        if (farWorldMesh) farWorldMesh.visible = !!vis;
    }

    function _syncMidRing() {
        if (!midMesh) return;
        midMesh.visible = midOn && nearMesh.visible;
        sharedUniforms.uRing.far.value.x = (midOn ? MID_R : NEAR_R) - 0.05;
    }

    function syncLighting(timeOfDay) {
        if (!sharedUniforms) return;
        sharedUniforms.uDayNightMix.value = (timeOfDay === 2) ? 0.15 : (timeOfDay === 1 ? 0.55 : 1.0);
    }

    function setQuality(level) {
        const targetSegs = level === 'low' ? 72 : (level === 'medium' ? 96 : (level === 'high' ? 120 : 140));
        midOn = level !== 'low' && level !== 'medium';
        _syncMidRing();
        if (sharedUniforms && sharedUniforms.uFastFar) {
            sharedUniforms.uFastFar.value = (level === 'low' || level === 'medium') ? 1.0 : 0.0;
        }
        if (ready && nearMesh && targetSegs !== nearSegs) {
            nearSegs = targetSegs;
            nearStep = NEAR_SIZE / nearSegs;
            const newGeo = new THREE.PlaneGeometry(NEAR_SIZE, NEAR_SIZE, nearSegs, nearSegs);
            newGeo.rotateX(-Math.PI / 2);
            if (nearMesh.geometry) nearMesh.geometry.dispose();
            nearMesh.geometry = newGeo;
        }
    }

    function resetWheelAnchors() {
        for (let i = 0; i < 4; i++) {
            wheelAnchors[i].x = 9999;
            wheelAnchors[i].z = 9999;
            wheelAnchors[i].valid = false;
        }
    }

    function resetBinAnchor() {
        binAnchor.x = 9999;
        binAnchor.z = 9999;
        binAnchor.valid = false;
    }

    function reset() {
        if (!ready || !data || !initRG) return;
        const count = TEX_W * TEX_H;
        for (let i = 0; i < count; i++) {
            data[i * 4] = initRG[i * 2];
            data[i * 4 + 1] = initRG[i * 2 + 1];
            const a = data[i * 4 + 3];
            if (a === FILM_ROAD) data[i * 4 + 3] = 255;
            else if (a === FILM_SIDE) data[i * 4 + 3] = 0;
        }
        plowCarry = 0;
        clearedRoadTexels = 0;
        dataTex.needsUpdate = true;
        dirty = false;
        dirtyMinX = TEX_W; dirtyMaxX = -1;
        dirtyMinZ = TEX_H; dirtyMaxZ = -1;
        bandAccum.fill(0);
        bandMelt.fill(0);
        bandCursor = 0;
        liveExtraDragN = 0;
        liveSidePull = 0;
        resetWheelAnchors();
        resetBinAnchor();
    }

    function clearAll() {
        if (!ready || !data) return;
        const count = TEX_W * TEX_H;
        for (let i = 0; i < count; i++) {
            data[i * 4] = 0;
            data[i * 4 + 1] = 0;
            const a = data[i * 4 + 3];
            if (a === FILM_ROAD) data[i * 4 + 3] = 255;
            else if (a === FILM_SIDE) data[i * 4 + 3] = 0;
        }
        plowCarry = 0;
        clearedRoadTexels = 0;
        bandAccum.fill(0);
        bandMelt.fill(0);
        bandCursor = 0;
        if (dataTex) dataTex.needsUpdate = true;
        dirty = false;
        dirtyMinX = TEX_W; dirtyMaxX = -1;
        dirtyMinZ = TEX_H; dirtyMaxZ = -1;
        liveExtraDragN = 0;
        liveSidePull = 0;
        resetWheelAnchors();
        resetBinAnchor();
    }

    // Zaman dilimli GPU kar birikme & erime: karede 1 (hızlı erimede 2) şerit işler -> 0 FPS düşüşü!
    function stepDynamicCover(dAccum, dMelt, fastMelt) {
        if (!ready || !data || !initRG || !dataTex) return;
        if (dAccum > 0) {
            for (let b = 0; b < STRIP_COUNT; b++) bandAccum[b] += dAccum;
        }
        if (dMelt > 0) {
            for (let b = 0; b < STRIP_COUNT; b++) bandMelt[b] += dMelt;
        }

        const r = typeof renderer !== 'undefined' ? renderer : null;
        const props = r && r.properties ? r.properties.get(dataTex) : null;
        const canSubUpload = !!(r && typeof r.copyTextureToTexture === 'function' && props && props.__webglTexture);
        const stripsThisFrame = fastMelt ? 2 : 1;
        let anyChanged = false;

        for (let s = 0; s < stripsThisFrame; s++) {
            const b = bandCursor;
            bandCursor = (bandCursor + 1) % STRIP_COUNT;
            const acc = bandAccum[b];
            const mlt = bandMelt[b];
            bandAccum[b] = 0;
            bandMelt[b] = 0;
            if (acc <= 0 && mlt <= 0) continue;

            const zStart = b * STRIP_H;
            const zEnd = zStart + STRIP_H;
            let stripChanged = false;

            for (let iz = zStart; iz < zEnd; iz++) {
                let pIdx = iz * TEX_W;
                let dIdx = pIdx * 4;
                for (let ix = 0; ix < TEX_W; ix++, pIdx++, dIdx += 4) {
                    const targetR = initRG[pIdx * 2];
                    const curR = data[dIdx];
                    if (acc > 0 && targetR > 0) {
                        // Mevcut karın (veya kürenen yolun) üstüne taze kar birikir
                        if (curR < targetR) {
                            const fAdd = targetR * acc;
                            const stepR = (fAdd | 0) + (Math.random() < (fAdd - (fAdd | 0)) ? 1 : 0);
                            if (stepR > 0) {
                                const nextR = curR + stepR > targetR ? targetR : curR + stepR;
                                data[dIdx] = nextR;
                                const targetG = initRG[pIdx * 2 + 1];
                                if (data[dIdx + 1] > targetG) {
                                    data[dIdx + 1] = Math.max(targetG, data[dIdx + 1] - Math.max(1, stepR * 2));
                                }
                                if (data[dIdx + 3] === FILM_ROAD && nextR >= 19) {
                                    data[dIdx + 3] = 255;
                                    if (clearedRoadTexels > 0) clearedRoadTexels--;
                                } else if (data[dIdx + 3] === FILM_SIDE && nextR >= 19) {
                                    data[dIdx + 3] = 0;
                                }
                                stripChanged = true;
                            }
                        }
                    } else if (mlt > 0 && curR > 0) {
                        // Erime: yol ve sıkışmış iz daha hızlı, bıçakla yığılan yüksek setler daha yavaş erir
                        const aFlag = data[dIdx + 3];
                        const isRoad = (aFlag === 255 || aFlag === FILM_ROAD);
                        const isBank = curR > targetR + 4;
                        const mult = isBank ? 0.55 : (isRoad ? 1.25 : 0.92);
                        const baseRef = targetR > 10 ? targetR : 56;
                        const fSub = baseRef * mlt * mult;
                        const stepR = (fSub | 0) + (Math.random() < (fSub - (fSub | 0)) ? 1 : 0);
                        if (stepR > 0) {
                            const nextR = curR > stepR ? curR - stepR : 0;
                            data[dIdx] = nextR;
                            if (nextR === 0) {
                                data[dIdx + 1] = 0;
                                if (aFlag === FILM_ROAD) {
                                    data[dIdx + 3] = 255;
                                    if (clearedRoadTexels > 0) clearedRoadTexels--;
                                } else if (aFlag === FILM_SIDE) {
                                    data[dIdx + 3] = 0;
                                }
                            } else if (nextR < 16 && data[dIdx + 1] < 130) {
                                data[dIdx + 1] = Math.min(130, data[dIdx + 1] + 6);
                            }
                            stripChanged = true;
                        }
                    }
                }
            }

            if (stripChanged) {
                anyChanged = true;
                if (canSubUpload && stripData && stripTex) {
                    const byteOff = zStart * TEX_W * 4;
                    stripData.set(data.subarray(byteOff, byteOff + TEX_W * STRIP_H * 4));
                    stripPos.set(0, zStart);
                    r.copyTextureToTexture(stripPos, stripTex, dataTex);
                }
            }
        }

        if (anyChanged && !canSubUpload) {
            _fallbackUploadAcc++;
            if (_fallbackUploadAcc >= 40) {
                _fallbackUploadAcc = 0;
                dataTex.needsUpdate = true;
            }
        }
    }

    // Fast bilinear sample of live snow state at world (wx, wz) — ZERO allocations!
    function sampleAt(wx, wz, out) {
        const res = out || { depth: 0, compaction: 0, baseY: 0.032, isRoad: 0 };
        if (!ready || !data) {
            res.depth = 0; res.compaction = 0; res.baseY = 0.032; res.isRoad = 0;
            return res;
        }
        const fx = _clamp((wx - MIN_X) * INV_W * (TEX_W - 1), 0, TEX_W - 1.001);
        const fz = _clamp((wz - MIN_Z) * INV_D * (TEX_H - 1), 0, TEX_H - 1.001);
        const x0 = fx | 0, z0 = fz | 0;
        const tx = fx - x0, tz = fz - z0;

        const i00 = (z0 * TEX_W + x0) * 4;
        const i10 = i00 + 4;
        const i01 = i00 + TEX_W * 4;
        const i11 = i01 + 4;

        const w00 = (1 - tx) * (1 - tz);
        const w10 = tx * (1 - tz);
        const w01 = (1 - tx) * tz;
        const w11 = tx * tz;

        const r = data[i00] * w00 + data[i10] * w10 + data[i01] * w01 + data[i11] * w11;
        const g = data[i00 + 1] * w00 + data[i10 + 1] * w10 + data[i01 + 1] * w01 + data[i11 + 1] * w11;
        const b = data[i00 + 2] * w00 + data[i10 + 2] * w10 + data[i01 + 2] * w01 + data[i11 + 2] * w11;
        const a = data[i00 + 3] * w00 + data[i10 + 3] * w10 + data[i01 + 3] * w01 + data[i11 + 3] * w11;

        res.depth = (r / 255.0) * MAX_SNOW_H;
        res.compaction = g / 255.0;
        res.baseY = BASE_Y_MIN + (b / 255.0) * BASE_Y_RANGE;
        res.isRoad = a / 255.0;
        return res;
    }

    const _visTmp = { depth: 0, compaction: 0, baseY: 0.032, isRoad: 0 };
    function getVisualHeightAt(wx, wz) {
        if (!ready) return 0.08;
        sampleAt(wx, wz, _visTmp);
        return _visTmp.baseY + _visTmp.depth;
    }

    // Smooth anti-aliased capsule carving from (x0,z0) to (x1,z1) — ZERO stair-stepping on curves!
    function carveWheelSegment(x0, z0, x1, z1, halfW, floorD, loadFrac, wheelspin) {
        if (!ready || !data) return 0;
        const rutR = halfW + 0.08;
        const bermIn = rutR * 0.72;
        const bermW = Math.min(0.46, Math.max(0.24, halfW * 1.15));
        const bermOut = rutR + bermW;
        const invBermW = 1.0 / (bermOut - bermIn);
        const pad = bermOut + 0.08;

        const minWX = (x0 < x1 ? x0 : x1) - pad;
        const maxWX = (x0 > x1 ? x0 : x1) + pad;
        const minWZ = (z0 < z1 ? z0 : z1) - pad;
        const maxWZ = (z0 > z1 ? z0 : z1) + pad;

        const tx0 = _worldToTX(minWX);
        const tx1 = _worldToTX(maxWX);
        const tz0 = _worldToTZ(minWZ);
        const tz1 = _worldToTZ(maxWZ);

        const segX = x1 - x0;
        const segZ = z1 - z0;
        const segLen2 = segX * segX + segZ * segZ;
        const invSegLen2 = segLen2 > 1e-6 ? (1.0 / segLen2) : 0.0;

        let totalRemoved = 0;
        let insideHits = 0;
        const pressGain = 0.72 + loadFrac * 0.20 + wheelspin * 0.14;
        const rutR2 = rutR * rutR;

        // Pass 1: Smooth zero-slope capsule groove compression (reaches exact 0 at d = rutR!)
        for (let tz = tz0; tz <= tz1; tz++) {
            const pz = MIN_Z + (tz / (TEX_H - 1)) * WORLD_D;
            const dz0 = pz - z0;
            for (let tx = tx0; tx <= tx1; tx++) {
                const px = MIN_X + (tx / (TEX_W - 1)) * WORLD_W;
                const dx0 = px - x0;
                const t = invSegLen2 > 0 ? _clamp((dx0 * segX + dz0 * segZ) * invSegLen2, 0, 1) : 0;
                const ex = dx0 - segX * t;
                const ez = dz0 - segZ * t;
                const d2 = ex * ex + ez * ez;
                if (d2 >= rutR2) continue;

                const s = 1.0 - (d2 / rutR2);
                const prof = s * s; // smooth C1 bell curve: 1 at center, 0 with zero slope at edge!

                const idx = (tz * TEX_W + tx) * 4;
                const curD = (data[idx] / 255.0) * MAX_SNOW_H;
                if (curD > floorD) {
                    const rem = (curD - floorD) * _clamp(pressGain * prof, 0, 0.94);
                    if (rem > 0.0004) {
                        const nextD = Math.max(floorD, curD - rem);
                        data[idx] = Math.round(_clamp(nextD / MAX_SNOW_H, 0, 1) * 255);
                        totalRemoved += rem;
                        insideHits++;
                    }
                }
                // Compaction (slush tint) ALSO fades smoothly to 0 at edge -> ZERO jagged color border!
                const compProf = Math.sqrt(prof);
                const targetG = Math.round(_clamp(compProf * (0.86 + wheelspin * 0.14), 0, 1) * 255 * _filmTrack(idx));
                if (targetG > data[idx + 1]) {
                    data[idx + 1] = targetG;
                    insideHits++;
                }
            }
        }

        // Pass 2: Smooth displaced snow side ridges along both edges of the curved capsule!
        if (totalRemoved > 0.002 && insideHits > 0) {
            const avgRem = totalRemoved / insideHits;
            const bermAmp = Math.min(0.042, avgRem * 0.52);
            const bermIn2 = bermIn * bermIn;
            const bermOut2 = bermOut * bermOut;

            for (let tz = tz0; tz <= tz1; tz++) {
                const pz = MIN_Z + (tz / (TEX_H - 1)) * WORLD_D;
                const dz0 = pz - z0;
                for (let tx = tx0; tx <= tx1; tx++) {
                    const px = MIN_X + (tx / (TEX_W - 1)) * WORLD_W;
                    const dx0 = px - x0;
                    const t = invSegLen2 > 0 ? _clamp((dx0 * segX + dz0 * segZ) * invSegLen2, 0, 1) : 0;
                    const ex = dx0 - segX * t;
                    const ez = dz0 - segZ * t;
                    const d2 = ex * ex + ez * ez;
                    if (d2 <= bermIn2 || d2 >= bermOut2) continue;

                    const d = Math.sqrt(d2);
                    const bt = (d - bermIn) * invBermW;
                    const sinB = Math.sin(bt * Math.PI);
                    const ridge = sinB * sinB;
                    const idx = (tz * TEX_W + tx) * 4;
                    const curD = (data[idx] / 255.0) * MAX_SNOW_H;
                    const headroom = _clamp(1.0 - curD / 0.37, 0, 1);
                    const addD = bermAmp * ridge * headroom;
                    if (addD > 0.0006) {
                        const nextD = Math.min(0.42, curD + addD);
                        data[idx] = Math.round((nextD / MAX_SNOW_H) * 255);
                        data[idx + 1] = Math.max(0, Math.round(data[idx + 1] * (1.0 - ridge * 0.24)));
                    }
                }
            }
            _markDirty(tx0, tz0, tx1, tz1);
            return avgRem;
        }
        if (insideHits > 0) _markDirty(tx0, tz0, tx1, tz1);
        return 0;
    }

    // Backwards-compatible single-point wrapper
    function carveWheel(wx, wz, fwdX, fwdZ, leftX, leftZ, halfW, floorD, loadFrac, wheelspin) {
        return carveWheelSegment(wx, wz, wx, wz, halfW, floorD, loadFrac, wheelspin);
    }

    // Smooth single-pass passenger-car wheel track for AI traffic (ZERO allocations, smooth curves!)
    function carveLightWheel(wx, wz, fwdX, fwdZ, leftX, leftZ, halfW, floorD) {
        if (!ready || !data) return;
        const rutR = halfW + 0.08;
        const rutR2 = rutR * rutR;
        const tx0 = _worldToTX(wx - rutR);
        const tx1 = _worldToTX(wx + rutR);
        const tz0 = _worldToTZ(wz - rutR);
        const tz1 = _worldToTZ(wz + rutR);
        let touched = false;

        for (let tz = tz0; tz <= tz1; tz++) {
            const pz = MIN_Z + (tz / (TEX_H - 1)) * WORLD_D;
            const dz = pz - wz;
            for (let tx = tx0; tx <= tx1; tx++) {
                const px = MIN_X + (tx / (TEX_W - 1)) * WORLD_W;
                const dx = px - wx;
                const d2 = dx * dx + dz * dz;
                if (d2 >= rutR2) continue;

                const s = 1.0 - (d2 / rutR2);
                const prof = s * s;
                const idx = (tz * TEX_W + tx) * 4;
                const curD = (data[idx] / 255.0) * MAX_SNOW_H;
                if (curD > floorD) {
                    const nextD = Math.max(floorD, curD - (curD - floorD) * 0.48 * prof);
                    const nextR = Math.round((nextD / MAX_SNOW_H) * 255);
                    if (nextR < data[idx]) {
                        data[idx] = nextR;
                        touched = true;
                    }
                }
                const targetG = Math.round(Math.sqrt(prof) * 0.56 * 255 * _filmTrack(idx));
                if (targetG > data[idx + 1]) {
                    data[idx + 1] = targetG;
                    touched = true;
                }
            }
        }
        if (touched) _markDirty(tx0, tz0, tx1, tz1);
    }

    // Stamp a smooth realistic worker / attendant bootprint into the snow
    function carveFootprint(wx, wz, fwdX, fwdZ) {
        if (!ready || !data) return;
        const leftX = -fwdZ, leftZ = fwdX;
        const maxR = 0.44;
        const tx0 = _worldToTX(wx - maxR), tx1 = _worldToTX(wx + maxR);
        const tz0 = _worldToTZ(wz - maxR), tz1 = _worldToTZ(wz + maxR);
        let touched = false;

        for (let tz = tz0; tz <= tz1; tz++) {
            const pz = MIN_Z + (tz / (TEX_H - 1)) * WORLD_D;
            const dz = pz - wz;
            for (let tx = tx0; tx <= tx1; tx++) {
                const px = MIN_X + (tx / (TEX_W - 1)) * WORLD_W;
                const dx = px - wx;
                const lon = Math.abs(dx * fwdX + dz * fwdZ) / 0.24;
                const lat = Math.abs(dx * leftX + dz * leftZ) / 0.17;
                const r2 = lon * lon + lat * lat;
                if (r2 >= 2.25) continue;

                const idx = (tz * TEX_W + tx) * 4;
                const curD = (data[idx] / 255.0) * MAX_SNOW_H;
                if (curD < 0.015) continue;

                if (r2 < 1.0) {
                    const s = 1.0 - r2;
                    const p = s * s;
                    const floorD = 0.022;
                    if (curD > floorD) {
                        const nextD = Math.max(floorD, curD - (curD - floorD) * 0.78 * p);
                        data[idx] = Math.round((nextD / MAX_SNOW_H) * 255);
                    }
                    const nextG = Math.round(_clamp(Math.sqrt(p) * 0.80, 0, 1) * 255);
                    if (nextG > data[idx + 1]) data[idx + 1] = nextG;
                    touched = true;
                } else {
                    const rim = Math.sin(((Math.sqrt(r2) - 1.0) / 0.5) * Math.PI);
                    if (rim > 0.05) {
                        const nextD = Math.min(0.42, curD + 0.011 * rim * rim);
                        data[idx] = Math.round((nextD / MAX_SNOW_H) * 255);
                        touched = true;
                    }
                }
            }
        }
        if (touched) _markDirty(tx0, tz0, tx1, tz1);
    }

    // Carve smooth dual narrow caster tracks as a worker rolls a 1100L dumpster across snow
    function carveBinStep(bx, bz, dirX, dirZ, isFull) {
        if (!ready || !data) return;
        if (!binAnchor.valid) {
            binAnchor.x = bx; binAnchor.z = bz; binAnchor.valid = true;
            return;
        }
        const dx = bx - binAnchor.x;
        const dz = bz - binAnchor.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 2.2) {
            binAnchor.x = bx; binAnchor.z = bz;
            return;
        }
        if (dist < 0.10) return;

        const fX = dx / dist, fZ = dz / dist;
        const lX = -fZ, lZ = fX;
        const halfTrack = 0.46;
        const floorD = isFull ? 0.026 : 0.048;
        const loadF = isFull ? 0.65 : 0.25;

        carveWheelSegment(
            binAnchor.x + lX * halfTrack, binAnchor.z + lZ * halfTrack,
            bx + lX * halfTrack, bz + lZ * halfTrack,
            0.13, floorD, loadF, 0
        );
        carveWheelSegment(
            binAnchor.x - lX * halfTrack, binAnchor.z - lZ * halfTrack,
            bx - lX * halfTrack, bz - lZ * halfTrack,
            0.13, floorD, loadF, 0
        );
        binAnchor.x = bx;
        binAnchor.z = bz;
    }

    function _filmTrack(idx) {
        const a = data[idx + 3];
        return (a === FILM_ROAD || a === FILM_SIDE) ? FILM_TRACK : 1.0;
    }

    // ------------------------------------------------------------------------------------
    // KAR BICAGI: supurulen karin hacmi olculur, bicakta birikir ve ucundan kenara set olarak yigilir.
    // ------------------------------------------------------------------------------------
    const PLOW_PACK = 0.70;         // kurenen kar sikisir: hacmi azalir
    const PLOW_LAG = 2.2;           // kar bicakta ortalama bu kadar metre tasinir
    const BANK_R = 0.60;            // set yari genisligi
    const BANK_CAP = 0.60;          // set yuksekligi siniri; fazlasi disa dogru yayilir
    let plowCarry = 0;              // bicagin onundeki kar (m3)

    // Karı (wx, wz) cevresine topaklı bir yığın olarak bırakır; yığın dolarsa (ox, oz) yönünde dışa taşar.
    function _depositBank(wx, wz, ox, oz, vol) {
        for (let ring = 0; ring < 4 && vol > 1e-4; ring++) {
            const cx = wx + ox * ring * 0.46, cz = wz + oz * ring * 0.46;
            const tx0 = _worldToTX(cx - BANK_R), tx1 = _worldToTX(cx + BANK_R);
            const tz0 = _worldToTZ(cz - BANK_R), tz1 = _worldToTZ(cz + BANK_R);
            const amp = vol / (Math.PI * BANK_R * BANK_R / 3);      // (1-d2)^2 cekirdeginin hacmi
            let placed = 0;
            for (let tz = tz0; tz <= tz1; tz++) {
                const pz = MIN_Z + (tz / (TEX_H - 1)) * WORLD_D;
                for (let tx = tx0; tx <= tx1; tx++) {
                    const px = MIN_X + (tx / (TEX_W - 1)) * WORLD_W;
                    const s = 1.0 - ((px - cx) * (px - cx) + (pz - cz) * (pz - cz)) / (BANK_R * BANK_R);
                    if (s <= 0) continue;
                    // Topaklar: birbirine karisan iki dalga boyu
                    const lump = Math.sin(px * 5.1 + Math.sin(pz * 3.3) * 1.3) * Math.sin(pz * 4.6 + Math.sin(px * 2.9) * 1.1);
                    const fine = Math.sin(px * 11.7 - pz * 7.9) * Math.sin(pz * 12.9 + px * 6.1);
                    const cap = BANK_CAP * (0.88 + 0.15 * lump + 0.10 * fine);
                    const idx = (tz * TEX_W + tx) * 4;
                    const curB = data[idx];
                    const room = cap - (curB / 255.0) * MAX_SNOW_H;
                    if (room <= 0) continue;
                    const add = Math.min(room, amp * s * s * (1.0 + 0.42 * lump + 0.30 * fine));
                    const nextB = Math.min(255, Math.floor(curB + (add / MAX_SNOW_H) * 255 + Math.random()));
                    if (nextB <= curB) continue;
                    data[idx] = nextB;
                    data[idx + 1] = Math.round(255 * _clamp(0.20 - 0.16 * lump - 0.12 * fine, 0.02, 0.48));   // topak aralari kirli-gri
                    if (data[idx + 3] === FILM_ROAD) {
                        data[idx + 3] = 255;
                        if (clearedRoadTexels > 0) clearedRoadTexels--;
                    } else if (data[idx + 3] === FILM_SIDE) {
                        data[idx + 3] = 0;
                    }
                    placed += ((nextB - curB) / 255.0) * MAX_SNOW_H * CELL_AREA;
                }
            }
            _markDirty(tx0, tz0, tx1, tz1);
            vol -= placed;
        }
    }

    // Bicagi (cx, cz) konumuna ds metre ilerlet.
    //   (fX,fZ)/(lX,lZ): bicagin baktigi ve sol yonu   (tX,tZ): aracin gidis yonu
    //   side: +1 sola, -1 saga bosaltir                Donen deger: yerden alinan kar (m3)
    function plowBlade(cx, cz, fX, fZ, lX, lZ, tX, tZ, halfWidth, side, ds) {
        if (!ready || !data) return 0;
        const DEEP = 0.24;                                        // bicak agzinin temizledigi seridin yari derinligi
        const latHalf = Math.abs(lX * tZ - lZ * tX) * halfWidth;  // acili bicagin yola dik yari genisligi
        const ex = Math.abs(lX) * halfWidth + Math.abs(fX) * DEEP + 0.1;
        const ez = Math.abs(lZ) * halfWidth + Math.abs(fZ) * DEEP + 0.1;
        const tx0 = _worldToTX(cx - ex), tx1 = _worldToTX(cx + ex);
        const tz0 = _worldToTZ(cz - ez), tz1 = _worldToTZ(cz + ez);
        let cut = 0;
        for (let tz = tz0; tz <= tz1; tz++) {
            const pz = MIN_Z + (tz / (TEX_H - 1)) * WORLD_D;
            for (let tx = tx0; tx <= tx1; tx++) {
                const px = MIN_X + (tx / (TEX_W - 1)) * WORLD_W;
                const dx = px - cx, dz = pz - cz;
                if (Math.abs(dx * fX + dz * fZ) > DEEP) continue;
                const edge = latHalf - Math.abs(dx * tZ - dz * tX);     // gidis yonune paralel kenar: tirtiksiz serit
                if (edge <= 0) continue;
                // Bicak asfalti kazimaz: gidis yonunde cizgili, yer yer asfalti gosteren ince bir kar kalir
                const q = px * tZ - pz * tX, a = px * tX + pz * tZ;
                const film = 0.0215 + 0.0060 * Math.sin(q * 8.3 + Math.sin(a * 0.31) * 0.9)
                    + 0.0045 * Math.sin(q * 19.0 + a * 0.23) + 0.0050 * Math.sin(a * 0.83 + q * 1.7) * Math.sin(a * 0.29 - q * 0.9);
                const keep = film + Math.max(0, 0.14 - edge) * 1.6;      // kenar keskin basamak olmasin
                const idx = (tz * TEX_W + tx) * 4;
                const curD = (data[idx] / 255.0) * MAX_SNOW_H;
                if (curD <= keep + 0.004) continue;
                data[idx] = Math.round((keep / MAX_SNOW_H) * 255);
                data[idx + 1] = 26;
                const prevRoadFlag = data[idx + 3];
                if (prevRoadFlag === 255) clearedRoadTexels++;
                data[idx + 3] = prevRoadFlag > 127 ? FILM_ROAD : FILM_SIDE;
                cut += curD - keep;
            }
        }
        cut *= CELL_AREA;
        if (cut > 0) _markDirty(tx0, tz0, tx1, tz1);

        plowCarry += cut * PLOW_PACK;
        const out = plowCarry * (1.0 - Math.exp(-ds / PLOW_LAG));
        if (out > 1e-4) {
            plowCarry -= out;
            // Set, bicagin ucunun hemen disinda ve arka tekerlek izinin otesinde
            const oX = tZ * side, oZ = -tX * side;
            const reach = latHalf + BANK_R * 0.95;
            const back = (fX * oX + fZ * oZ) * halfWidth;         // acili bicagin geride kalan ucu
            _depositBank(cx + oX * reach - tX * Math.max(0, back), cz + oZ * reach - tZ * Math.max(0, back), oX, oZ, out);
        }
        return cut;
    }

    // Bicak kalkinca / geri gidince onundeki kar oldugu yere dokulur
    function plowRelease(cx, cz, fX, fZ, lX, lZ, halfWidth) {
        if (!ready || !data || plowCarry < 0.01) { plowCarry = 0; return; }
        for (let k = -3; k <= 3; k++) {
            const u = (k / 3.5) * halfWidth;
            _depositBank(cx + lX * u + fX * 0.55, cz + lZ * u + fZ * 0.55, fX, fZ, plowCarry / 7);
        }
        plowCarry = 0;
        flushDirty();
    }

    function flushDirty(rendererRef) {
        if (!ready || !dirty || !dataTex) return;
        const r = rendererRef || (typeof renderer !== 'undefined' ? renderer : null);
        const props = r && r.properties ? r.properties.get(dataTex) : null;
        const canSubUpload = !!(r && typeof r.copyTextureToTexture === 'function' && props && props.__webglTexture);

        if (!canSubUpload) {
            dataTex.needsUpdate = true;
        } else {
            const startX = _clamp(dirtyMinX - 1, 0, TEX_W - PATCH_DIM);
            const startZ = _clamp(dirtyMinZ - 1, 0, TEX_H - PATCH_DIM);
            const endX = _clamp(dirtyMaxX + 1, 0, TEX_W - 1);
            const endZ = _clamp(dirtyMaxZ + 1, 0, TEX_H - 1);

            for (let tz0 = startZ; tz0 <= endZ; tz0 += PATCH_DIM) {
                const y0 = Math.min(tz0, TEX_H - PATCH_DIM);
                for (let tx0 = startX; tx0 <= endX; tx0 += PATCH_DIM) {
                    const x0 = Math.min(tx0, TEX_W - PATCH_DIM);
                    for (let row = 0; row < PATCH_DIM; row++) {
                        const srcStart = ((y0 + row) * TEX_W + x0) * 4;
                        patchData.set(data.subarray(srcStart, srcStart + PATCH_DIM * 4), row * PATCH_DIM * 4);
                    }
                    patchPos.set(x0, y0);
                    r.copyTextureToTexture(patchPos, patchTex, dataTex);
                }
            }
        }

        dirty = false;
        dirtyMinX = TEX_W; dirtyMaxX = -1;
        dirtyMinZ = TEX_H; dirtyMaxZ = -1;
    }

    const _wSample = { depth: 0, compaction: 0, baseY: 0.032, isRoad: 0 };
    function updateForVehicle(veh, dt, elapsed) {
        if (!ready || !veh || (state.snowCover || 0) <= 0.012) {
            liveExtraDragN = 0;
            liveSidePull = 0;
            return;
        }

        // 1. Snap high-res near mesh to exact world cell grid centered on truck
        const rx = veh.renderPos ? veh.renderPos.x : veh.pos.x;
        const rz = veh.renderPos ? veh.renderPos.z : veh.pos.z;
        const snapX = Math.round(rx / nearStep) * nearStep;
        const snapZ = Math.round(rz / nearStep) * nearStep;
        if (nearMesh) {
            nearMesh.position.x = snapX;
            nearMesh.position.z = snapZ;
        }
        if (midMesh) midMesh.position.set(Math.round(rx / MID_STEP) * MID_STEP, 0, Math.round(rz / MID_STEP) * MID_STEP);
        if (sharedUniforms) {
            sharedUniforms.uNearCenter.value.set(rx, rz, 0);
        }

        // 2. Carve smooth continuous capsule tracks under the 4 rolling wheels
        const fwdX = Math.sin(veh.heading), fwdZ = Math.cos(veh.heading);
        const leftX = Math.cos(veh.heading), leftZ = -Math.sin(veh.heading);
        const absSpd = Math.abs(veh.speed || 0);
        const loadFrac = typeof getCargoLoadFraction === 'function' ? getCargoLoadFraction() : 0;
        const spin = veh.wheelspin || 0;

        let dragAcc = 0;
        let leftDepthSum = 0, rightDepthSum = 0;

        for (let i = 0; i < 4; i++) {
            const ox = _CORNER_OFFSETS[i][0], oz = _CORNER_OFFSETS[i][1];
            const wx = veh.pos.x + leftX * ox + fwdX * oz;
            const wz = veh.pos.z + leftZ * ox + fwdZ * oz;

            sampleAt(wx, wz, _wSample);
            if (ox > 0) leftDepthSum += _wSample.depth;
            else rightDepthSum += _wSample.depth;

            if (_wSample.depth > 0.16 && absSpd > 0.2) {
                dragAcc += (_wSample.depth - 0.16) * (3600 + absSpd * 1100);
            }

            const anc = wheelAnchors[i];
            const isRear = i >= 2;
            const halfW = isRear ? 0.34 : 0.21;
            const floorD = isRear ? (0.020 - spin * 0.008) : 0.032;

            if (!anc.valid) {
                anc.x = wx; anc.z = wz; anc.valid = true;
                carveWheelSegment(wx, wz, wx, wz, halfW, isRear ? 0.032 : 0.044, loadFrac, 0);
                continue;
            }
            const dx = wx - anc.x;
            const dz = wz - anc.z;
            const dist = Math.hypot(dx, dz);
            if (dist > 2.6) {
                anc.x = wx; anc.z = wz;
                continue;
            }
            if (dist >= 0.10) {
                const maxDisp = carveWheelSegment(anc.x, anc.z, wx, wz, halfW, floorD, loadFrac, isRear ? spin : 0);
                anc.x = wx; anc.z = wz;

                if (maxDisp > 0.022 && absSpd > 1.4 && typeof emitSnowChunk === 'function') {
                    const sideSign = ox >= 0 ? 1 : -1;
                    const backDir = veh.speed >= -0.2 ? -1 : 1;
                    const pwr = Math.min(1.0, absSpd / 11.0);
                    const px = wx + fwdX * backDir * 0.36;
                    const pz = wz + fwdZ * backDir * 0.36;
                    const py = _wSample.baseY + 0.10;
                    const cvx = fwdX * backDir * (1.2 + pwr * 2.4) + leftX * sideSign * (0.45 + Math.random() * 0.65) + veh.velX * 0.3;
                    const cvz = fwdZ * backDir * (1.2 + pwr * 2.4) + leftZ * sideSign * (0.45 + Math.random() * 0.65) + veh.velZ * 0.3;
                    const cvy = 0.55 + pwr * 0.85 + Math.random() * 0.35;
                    emitSnowChunk(px, py, pz, cvx, cvy, cvz, 0.28 + Math.random() * 0.32, 0.24 + Math.random() * 0.16, 0xe4edf6);
                }
            }
        }

        liveExtraDragN = Math.min(6200, dragAcc);
        liveSidePull = _clamp((leftDepthSum - rightDepthSum) * 1.4, -0.65, 0.65);

        // 3. Push touched dirty sub-rect to GPU
        flushDirty();
    }

    return {
        get ready() { return ready; },
        get liveExtraDragN() { return liveExtraDragN; },
        get liveSidePull() { return liveSidePull; },
        init,
        reset,
        clearAll,
        stepDynamicCover,
        resetWheelAnchors,
        resetBinAnchor,
        setVisible,
        syncLighting,
        setQuality,
        sampleAt,
        getVisualHeightAt,
        carveWheel,
        carveWheelSegment,
        carveLightWheel,
        carveFootprint,
        carveBinStep,
        plowBlade,
        plowRelease,
        get plowCarry() { return plowCarry; },
        getRoadClearedPct() {
            return totalRoadTexels > 0 ? Math.min(100, (clearedRoadTexels / totalRoadTexels) * 100) : 0;
        },
        flushDirty,
        updateForVehicle
    };
})();
