/**
 * ============================================================
 * PHASE A2: FULL-WORLD LIVE 3D DEFORMABLE SNOW HEIGHTFIELD (`SnowField`)
 * - 2048x2048 persistent world heightmap (X: 0.15m/texel, Z: 0.11m/texel)
 *   R = live snow depth (0..0.48m)
 *   G = snow compaction / damp slush (0..1)
 *   B = static ground base height (-0.25..+0.85m)
 *   A = city road surface mask (1 = road, 0 = sidewalk/off-road)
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
    const MAX_SNOW_H = 0.48;
    const BASE_Y_MIN = -0.25;
    const BASE_Y_RANGE = 1.10;

    // Tighter near high-res grid snapped to exact world cell steps (denser vertices, zero extra cost!)
    const NEAR_SIZE = 36.0;
    let nearSegs = 128;
    let nearStep = NEAR_SIZE / nearSegs;
    const PATCH_DIM = 64;

    let ready = false;
    let data = null;        // Live RGBA Uint8Array (TEX_W * TEX_H * 4)
    let initRG = null;      // Cached fresh R,G snapshot for instant reset()
    let dataTex = null;
    let patchData = null;
    let patchTex = null;
    const patchPos = new THREE.Vector2();

    let nearMesh = null;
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

        const rc = roadCoords || [-96, -48, 0, 48, 96];
        const bc = blockCenters || [-72, -24, 24, 72];

        const rdX = new Float32Array(TEX_W);
        const sRdX = new Float32Array(TEX_W);
        const blkDx = new Float32Array(TEX_W);
        const blkBi = new Int8Array(TEX_W);
        for (let ix = 0; ix < TEX_W; ix++) {
            const wx = MIN_X + (ix / (TEX_W - 1)) * WORLD_W;
            let mD = 999, sD = 999;
            for (let i = 0; i < rc.length; i++) {
                const diff = wx - rc[i];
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
            for (let i = 0; i < rc.length; i++) {
                const diff = wz - rc[i];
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
            const onLfZ = Math.abs(wz + 48) <= 6.1;

            for (let ix = 0; ix < TEX_W; ix++) {
                const wx = MIN_X + (ix / (TEX_W - 1)) * WORLD_W;
                const dX = rdX[ix];
                const signedX = sRdX[ix];
                const bDx = blkDx[ix];
                const bi = blkBi[ix];
                const inCityX = (wx >= -102.0 && wx <= 102.0);

                const edge = bDx > bDz ? bDx : bDz;
                const inBlock = inCityX && inCityZ && edge <= 18.24;
                const onLfRoad = (wx >= 96.0 && wx <= 112.2 && onLfZ);
                const onLandfillPad = (wx >= 112.0 && wx <= 192.0 && wz >= -84.0 && wz <= -12.0);
                const onCityRoad = (inCityX && inCityZ && (dX <= 6.05 || dZ <= 6.05)) || onLfRoad;

                // Subtle multi-frequency natural snow undulation
                const n1 = Math.sin(wx * 0.23 + wz * 0.19) * Math.cos(wz * 0.27 - wx * 0.14);
                const n2 = Math.sin(wx * 0.71 - wz * 0.63) * 0.5;
                const windDrift = (n1 * 0.65 + n2 * 0.35);

                let baseY = 0.008;
                let depth = 0.175 + windDrift * 0.032;
                let compact = 0.0;
                let roadFlag = 0;

                if (inBlock) {
                    const isFuel = (bi === 1 && bj === 3);
                    const isDepot = (bi === 2 && bj === 0);
                    const isFuelOrDepot = isFuel || isDepot;
                    const isPark = (bi === 1 && bj === 2) || (bi === 2 && bj === 1);
                    if (edge <= 17.96) {
                        const rel = (isPark && hasRelief) ? sampleTerrainRelief(wx, wz, false) : 0;
                        baseY = isPark ? (0.285 + rel) : (isFuelOrDepot ? 0.274 : 0.244);
                        if (isFuelOrDepot) {
                            const underFuelCanopy = isFuel && Math.abs(wx + 24) < 9.0 && Math.abs(wz - 70) < 6.0;
                            const underDepotShed = isDepot && Math.abs(wx - 24) < 11.4 && Math.abs(wz + 74) < 5.2;
                            if (underFuelCanopy || underDepotShed) {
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
                    const minRd = onLfRoad ? Math.abs(wz + 48) : (dX < dZ ? dX : dZ);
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
                        const t1 = Math.abs((wz + 48) - 0.80);
                        const t2 = Math.abs((wz + 48) + 0.80);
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
                    const onScale = (wx >= 117.2 && wx <= 128.8 && wz >= -50.2 && wz <= -45.8);
                    if (onScale) {
                        baseY = 0.22;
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

                initRG[pIdx * 2] = rByte;
                initRG[pIdx * 2 + 1] = gByte;
            }
        }
    }

    // Build ONE seamless non-overlapping BufferGeometry covering the ENTIRE playable world (1 draw call!)
    function _buildFarWorldGeometry(roadCoords, blockCenters) {
        const rc = roadCoords || [-96, -48, 0, 48, 96];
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

        for (let i = 0; i < rc.length; i++) {
            pushRect(rc[i], 0, 12.0, 204.0, 8, 64);
        }
        for (let i = 0; i < rc.length; i++) {
            for (let j = 0; j < bc.length; j++) {
                pushRect(bc[j], rc[i], 36.0, 12.0, 12, 6);
            }
        }
        for (let bi = 0; bi < bc.length; bi++) {
            for (let bj = 0; bj < bc.length; bj++) {
                const isPark = (bi === 1 && bj === 2) || (bi === 2 && bj === 1);
                const segs = isPark ? 16 : 10;
                pushRect(bc[bi], bc[bj], 36.0, 36.0, segs, segs);
            }
        }
        pushRect(107.0, -48.0, 10.0, 12.0, 4, 6);
        pushRect(152.0, -48.0, 80.0, 72.0, 32, 28);
        pushRect(-107.0,   0.0,  10.0, 224.0,  4, 48);
        pushRect(   0.0, -107.0, 204.0,  10.0, 44,  4);
        pushRect(   0.0,  107.0, 204.0,  10.0, 44,  4);
        pushRect( 107.0,  -83.0,  10.0,  58.0,  4, 16);
        pushRect( 107.0,   35.0,  10.0, 154.0,  4, 36);
        pushRect( 154.0,  -98.0,  84.0,  28.0, 24,  8);
        pushRect( 154.0,   50.0,  84.0, 124.0, 24, 28);
        pushRect( 194.0,  -48.0,   4.0,  72.0,  2, 18);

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

    function _createSnowFieldMaterial(isNear) {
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
        mat.customProgramCacheKey = () => isNear ? 'snowfield_near_v5' : 'snowfield_far_v5';
        mat.onBeforeCompile = shader => {
            shader.uniforms.uSnowMap = sharedUniforms.uSnowMap;
            shader.uniforms.uSnowBounds = sharedUniforms.uSnowBounds;
            shader.uniforms.uSnowTexel = sharedUniforms.uSnowTexel;
            shader.uniforms.uNearCenter = sharedUniforms.uNearCenter;
            shader.uniforms.uMaxSnowH = sharedUniforms.uMaxSnowH;
            shader.uniforms.uDayNightMix = sharedUniforms.uDayNightMix;
            shader.uniforms.uIsNear = { value: isNear ? 1.0 : 0.0 };
            shader.uniforms.uFastFar = sharedUniforms.uFastFar;

            shader.vertexShader = shader.vertexShader
                .replace(
                    '#include <common>',
                    `#include <common>
                    uniform sampler2D uSnowMap;
                    uniform vec4 uSnowBounds;
                    uniform vec3 uNearCenter;
                    uniform float uMaxSnowH;
                    uniform float uIsNear;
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
                    float _sfDepth = _sfD.r * uMaxSnowH;
                    float _sfEX = min(_sfW.x - ${MIN_X.toFixed(1)}, ${MAX_X.toFixed(1)} - _sfW.x);
                    float _sfEZ = min(_sfW.z - ${MIN_Z.toFixed(1)}, ${MAX_Z.toFixed(1)} - _sfW.z);
                    float _sfBorder = smoothstep(0.0, 4.0, min(_sfEX, _sfEZ));
                    transformed.y = _sfBaseY + _sfDepth * _sfBorder;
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
                    varying vec2 vSfUV;
                    varying vec2 vSfWorldXZ;`
                )
                .replace(
                    '#include <color_fragment>',
                    `#include <color_fragment>
                    float _sfDist = length(vSfWorldXZ - uNearCenter.xy);
                    if (uIsNear > 0.5) {
                        if (_sfDist > 17.05) discard;
                    } else {
                        if (_sfDist < 16.95) discard;
                    }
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

        sharedUniforms = {
            uSnowMap: { value: dataTex },
            uSnowBounds: { value: new THREE.Vector4(MIN_X, MIN_Z, INV_W, INV_D) },
            uSnowTexel: { value: new THREE.Vector2(1.0 / TEX_W, 1.0 / TEX_H) },
            uNearCenter: { value: new THREE.Vector3(3.1, 28.0, 0.0) },
            uMaxSnowH: { value: MAX_SNOW_H },
            uDayNightMix: { value: 1.0 },
            uFastFar: { value: 0.0 }
        };

        // 1. High-resolution truck-centered deformable 3D mesh (snapped to world cell steps)
        const nearGeo = new THREE.PlaneGeometry(NEAR_SIZE, NEAR_SIZE, nearSegs, nearSegs);
        nearGeo.rotateX(-Math.PI / 2);
        nearMat = _createSnowFieldMaterial(true);
        nearMesh = new THREE.Mesh(nearGeo, nearMat);
        nearMesh.name = 'Snow_Field_Near';
        nearMesh.receiveShadow = true;
        nearMesh.castShadow = false;
        nearMesh.frustumCulled = false;
        nearMesh.renderOrder = -5;

        // 2. Single merged full-world far blanket (Early-Z cuts road/sidewalk overdraw!)
        const farGeo = _buildFarWorldGeometry(roadCoords, blockCenters);
        farMat = _createSnowFieldMaterial(false);
        farWorldMesh = new THREE.Mesh(farGeo, farMat);
        farWorldMesh.name = 'Snow_Field_FarWorld';
        farWorldMesh.receiveShadow = true;
        farWorldMesh.castShadow = false;
        farWorldMesh.frustumCulled = false;
        farWorldMesh.renderOrder = -4;

        const targetParent = parentGroup || snowWorldGroup || scene;
        targetParent.add(nearMesh);
        targetParent.add(farWorldMesh);

        ready = true;
        syncLighting(typeof state !== 'undefined' ? state.timeOfDay : 0);
        setVisible(typeof state !== 'undefined' && state.weather === 2);
    }

    function setVisible(vis) {
        if (nearMesh) nearMesh.visible = !!vis;
        if (farWorldMesh) farWorldMesh.visible = !!vis;
    }

    function syncLighting(timeOfDay) {
        if (!sharedUniforms) return;
        sharedUniforms.uDayNightMix.value = (timeOfDay === 2) ? 0.15 : (timeOfDay === 1 ? 0.55 : 1.0);
    }

    function setQuality(level) {
        const targetSegs = level === 'low' ? 72 : (level === 'medium' ? 96 : (level === 'high' ? 120 : 140));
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
        }
        dataTex.needsUpdate = true;
        dirty = false;
        dirtyMinX = TEX_W; dirtyMaxX = -1;
        dirtyMinZ = TEX_H; dirtyMaxZ = -1;
        liveExtraDragN = 0;
        liveSidePull = 0;
        resetWheelAnchors();
        resetBinAnchor();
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
                const targetG = Math.round(_clamp(compProf * (0.86 + wheelspin * 0.14), 0, 1) * 255);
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
                const targetG = Math.round(Math.sqrt(prof) * 0.56 * 255);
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

    // Plow-Ready Mass-Conserving Snowplow Blade API (clears road to wet bare asphalt & builds 3D side windrow!)
    function plowBlade(cx, cz, fwdX, fwdZ, leftX, leftZ, halfWidth, dischargeSide) {
        if (!ready || !data) return { cleared: 0, dragN: 0, outX: cx, outZ: cz };
        const steps = 16;
        let totalVol = 0;
        let minTX = TEX_W, maxTX = -1, minTZ = TEX_H, maxTZ = -1;

        for (let s = 0; s <= steps; s++) {
            const u = (s / steps) * 2.0 - 1.0;
            const bx = cx + leftX * (u * halfWidth);
            const bz = cz + leftZ * (u * halfWidth);
            const tx0 = _worldToTX(bx - 0.30), tx1 = _worldToTX(bx + 0.30);
            const tz0 = _worldToTZ(bz - 0.30), tz1 = _worldToTZ(bz + 0.30);
            for (let tz = tz0; tz <= tz1; tz++) {
                for (let tx = tx0; tx <= tx1; tx++) {
                    const idx = (tz * TEX_W + tx) * 4;
                    const curD = (data[idx] / 255.0) * MAX_SNOW_H;
                    if (curD > 0.004) {
                        totalVol += curD;
                        data[idx] = 0;
                        data[idx + 1] = 255;
                        if (tx < minTX) minTX = tx;
                        if (tx > maxTX) maxTX = tx;
                        if (tz < minTZ) minTZ = tz;
                        if (tz > maxTZ) maxTZ = tz;
                    }
                }
            }
        }

        const outSign = dischargeSide >= 0 ? 1 : -1;
        const outX = cx + leftX * (outSign * (halfWidth + 0.58)) - fwdX * 0.25;
        const outZ = cz + leftZ * (outSign * (halfWidth + 0.58)) - fwdZ * 0.25;

        if (totalVol > 0.01) {
            const rPile = 0.82;
            const px0 = _worldToTX(outX - rPile), px1 = _worldToTX(outX + rPile);
            const pz0 = _worldToTZ(outZ - rPile), pz1 = _worldToTZ(outZ + rPile);
            const pileAdd = Math.min(0.14, totalVol * 0.016);
            for (let tz = pz0; tz <= pz1; tz++) {
                const pz = MIN_Z + (tz / (TEX_H - 1)) * WORLD_D;
                for (let tx = px0; tx <= px1; tx++) {
                    const px = MIN_X + (tx / (TEX_W - 1)) * WORLD_W;
                    const d = Math.hypot(px - outX, pz - outZ);
                    if (d >= rPile) continue;
                    const w = 1.0 - (d / rPile);
                    const idx = (tz * TEX_W + tx) * 4;
                    const curD = (data[idx] / 255.0) * MAX_SNOW_H;
                    const nextD = Math.min(MAX_SNOW_H, curD + pileAdd * w * w);
                    data[idx] = Math.round((nextD / MAX_SNOW_H) * 255);
                    data[idx + 1] = Math.max(0, Math.round(data[idx + 1] * (1.0 - w * 0.35)));
                    if (tx < minTX) minTX = tx;
                    if (tx > maxTX) maxTX = tx;
                    if (tz < minTZ) minTZ = tz;
                    if (tz > maxTZ) maxTZ = tz;
                }
            }
        }

        if (maxTX >= minTX && maxTZ >= minTZ) _markDirty(minTX, minTZ, maxTX, maxTZ);
        return {
            cleared: totalVol,
            dragN: Math.min(11000, totalVol * 240),
            outX,
            outZ
        };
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
        if (!ready || !veh || state.weather !== 2) {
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
        flushDirty,
        updateForVehicle
    };
})();
