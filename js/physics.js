/**
 * ============================================================
 * 8. EXACT 2D SAT COLLISION ENGINE (OBB vs AABB & OBB vs CIRCLE)
 *    WITH SUB-STEPPING & CAMERA OBSTACLE RAY-CLIPPING
 * ============================================================
 */
function satOBBvsAABB(ox, oz, ohx, ohz, fwdX, fwdZ, rightX, rightZ, ax, az, ahx, ahz) {
    const dx = ox - ax;
    const dz = oz - az;
    const axes = [
        { x: 1, z: 0 },
        { x: 0, z: 1 },
        { x: rightX, z: rightZ },
        { x: fwdX, z: fwdZ }
    ];
    let minOverlap = Infinity;
    let bestNx = 0, bestNz = 0;

    for (let i = 0; i < 4; i++) {
        const ux = axes[i].x, uz = axes[i].z;
        const projO = Math.abs(rightX * ux + rightZ * uz) * ohx + Math.abs(fwdX * ux + fwdZ * uz) * ohz;
        const projA = Math.abs(ux) * ahx + Math.abs(uz) * ahz;
        const dist = Math.abs(dx * ux + dz * uz);
        const overlap = projO + projA - dist;
        if (overlap <= 0) return null;
        if (overlap < minOverlap) {
            minOverlap = overlap;
            const sign = (dx * ux + dz * uz) < 0 ? -1 : 1;
            bestNx = ux * sign;
            bestNz = uz * sign;
        }
    }
    return { nx: bestNx, nz: bestNz, pen: minOverlap };
}

function satOBBvsCircle(ox, oz, ohx, ohz, fwdX, fwdZ, rightX, rightZ, cx, cz, cr) {
    const dx = cx - ox;
    const dz = cz - oz;
    const lx = dx * rightX + dz * rightZ;
    const lz = dx * fwdX + dz * fwdZ;
    const clampedX = Math.max(-ohx, Math.min(ohx, lx));
    const clampedZ = Math.max(-ohz, Math.min(ohz, lz));
    const diffX = lx - clampedX;
    const diffZ = lz - clampedZ;
    const distSq = diffX * diffX + diffZ * diffZ;
    if (distSq >= cr * cr) return null;

    const dist = Math.sqrt(distSq);
    let nLx, nLz, pen;
    if (dist > 0.0001) {
        nLx = -diffX / dist;
        nLz = -diffZ / dist;
        pen = cr - dist;
    } else {
        const dR = ohx - Math.abs(lx);
        const dF = ohz - Math.abs(lz);
        if (dR < dF) { nLx = lx > 0 ? -1 : 1; nLz = 0; pen = dR + cr; }
        else { nLx = 0; nLz = lz > 0 ? -1 : 1; pen = dF + cr; }
    }
    return {
        nx: nLx * rightX + nLz * fwdX,
        nz: nLx * rightZ + nLz * fwdZ,
        pen
    };
}

function resolveTruckCollisionsSAT() {
    const fwdX = Math.sin(vehicle.heading);
    const fwdZ = Math.cos(vehicle.heading);
    const rightX = Math.cos(vehicle.heading);
    const rightZ = -Math.sin(vehicle.heading);
    const isPlow = state.activeVehicle === 'snowplow';
    const ohx = 1.24, ohz = state.activeVehicle === 'bus' ? 4.65 : (isPlow ? 3.75 : 3.60);

    // Karla mucadele aracinda ikinci kutu: on bicak (kendi acisiyla doner)
    let bOff = 0, bFx = 0, bFz = 0, bRx = 0, bRz = 0;
    if (isPlow && blenderPlow.rig) {
        const w = PLOW.yawRad * blenderPlow.yaw, c = Math.cos(w), s = Math.sin(w);
        bOff = blenderPlow.rig.pivot.z;
        bFx = fwdX * c + rightX * s; bFz = fwdZ * c + rightZ * s;
        bRx = rightX * c - fwdX * s; bRz = rightZ * c - fwdZ * s;
    }

    let hitNx = 0, hitNz = 0, collided = false;

    for (let i = 0; i < worldColliders.length; i++) {
        const c = worldColliders[i];
        if (!c.active) continue;
        let res = null;
        if (c.type === 'aabb') {
            res = satOBBvsAABB(vehicle.pos.x, vehicle.pos.z, ohx, ohz, fwdX, fwdZ, rightX, rightZ, c.cx, c.cz, c.hx, c.hz);
        } else {
            res = satOBBvsCircle(vehicle.pos.x, vehicle.pos.z, ohx, ohz, fwdX, fwdZ, rightX, rightZ, c.cx, c.cz, c.r);
        }
        if (!res && bOff > 0) {
            // Bicak, mafsal noktasinin 0,51 m onune kadar uzanir
            const bx = vehicle.pos.x + fwdX * bOff + bFx * 0.16, bz = vehicle.pos.z + fwdZ * bOff + bFz * 0.16;
            res = c.type === 'aabb'
                ? satOBBvsAABB(bx, bz, PLOW.halfWidth, 0.36, bFx, bFz, bRx, bRz, c.cx, c.cz, c.hx, c.hz)
                : satOBBvsCircle(bx, bz, PLOW.halfWidth, 0.36, bFx, bFz, bRx, bRz, c.cx, c.cz, c.r);
        }
        if (res) {
            vehicle.pos.x += res.nx * res.pen;
            vehicle.pos.z += res.nz * res.pen;
            hitNx += res.nx;
            hitNz += res.nz;
            collided = true;
        }
    }

    // Outer world perimeter (Full 4x City [-108..+108] + East Landfill up to X=+188)
    if (vehicle.pos.x < -108) { vehicle.pos.x = -108; hitNx += 1; collided = true; }
    if (vehicle.pos.x > 188)  { vehicle.pos.x = 188;  hitNx -= 1; collided = true; }
    if (vehicle.pos.z < -108) { vehicle.pos.z = -108; hitNz += 1; collided = true; }
    if (vehicle.pos.z > 108)  { vehicle.pos.z = 108;  hitNz -= 1; collided = true; }

    if (collided) {
        const nLen = Math.hypot(hitNx, hitNz);
        if (nLen > 0.0001) {
            const nx = hitNx / nLen, nz = hitNz / nLen;
            const vx = fwdX * vehicle.speed, vz = fwdZ * vehicle.speed;
            const vn = vx * nx + vz * nz;
            if (vn < 0) {
                const impactSpeedKmh = Math.abs(vn) * 3.6;
                if (impactSpeedKmh > 3.0) {
                    audio.playImpact(impactSpeedKmh / 24);
                    PadControl.rumble(0.25 + impactSpeedKmh / 40, 120 + Math.min(200, impactSpeedKmh * 6));
                    vehicle.joltPitch = -Math.sign(vehicle.speed) * Math.min(0.055, impactSpeedKmh * 0.002);
                    vehicle.joltRoll = (rightX * nx + rightZ * nz) * Math.min(0.055, impactSpeedKmh * 0.002);
                }
                const slideVx = vx - vn * nx;
                const slideVz = vz - vn * nz;
                vehicle.speed = (slideVx * fwdX + slideVz * fwdZ) * 0.85;
                vehicle.lateralSlip *= 0.35;
                vehicle.wheelspin *= 0.2;
            }
        }
    }
    // 4. Outer World Bounds (4x City + 80m x 72m Landfill)
    vehicle.pos.x = Math.max(-108, Math.min(188, vehicle.pos.x));
    vehicle.pos.z = Math.max(-108, Math.min(108, vehicle.pos.z));
}

// Segment vs 3D AABB slab test for camera anti-clipping
function raySegmentHitsAABB(p0, p1, col) {
    const dx = p1.x - p0.x, dy = p1.y - p0.y, dz = p1.z - p0.z;
    let tmin = 0.0, tmax = 1.0;
    const bounds = [
        [p0.x, dx, col.cx - col.hx - 0.35, col.cx + col.hx + 0.35],
        [p0.y, dy, 0, col.h + 0.35],
        [p0.z, dz, col.cz - col.hz - 0.35, col.cz + col.hz + 0.35]
    ];
    for (let i = 0; i < 3; i++) {
        const o = bounds[i][0], d = bounds[i][1], mn = bounds[i][2], mx = bounds[i][3];
        if (Math.abs(d) < 1e-6) {
            if (o < mn || o > mx) return null;
        } else {
            let t1 = (mn - o) / d;
            let t2 = (mx - o) / d;
            if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
            tmin = Math.max(tmin, t1);
            tmax = Math.min(tmax, t2);
            if (tmin > tmax) return null;
        }
    }
    return tmin > 0.02 ? tmin : null;
}

// Segment vs Vertical Cylinder test for camera anti-clipping against street lamps & tree trunks/canopies
function raySegmentHitsCylinder(p0, p1, cx, cz, r, minY, maxY) {
    const dx = p1.x - p0.x, dy = p1.y - p0.y, dz = p1.z - p0.z;
    const fx = p0.x - cx, fz = p0.z - cz;
    const a = dx * dx + dz * dz;
    const r2 = r * r;

    if (a < 1e-6) {
        if (fx * fx + fz * fz > r2) return null;
        if (p0.y >= minY && p0.y <= maxY) return 0.05;
        if (Math.abs(dy) < 1e-6) return null;
        const tY = p0.y < minY ? (minY - p0.y) / dy : (maxY - p0.y) / dy;
        return (tY > 0.02 && tY <= 1.0) ? tY : null;
    }

    const b = 2.0 * (fx * dx + fz * dz);
    const c = fx * fx + fz * fz - r2;
    const disc = b * b - 4.0 * a * c;
    if (disc < 0) return null;

    const sq = Math.sqrt(disc);
    const inv2a = 0.5 / a;
    const t0 = (-b - sq) * inv2a;
    const t1 = (-b + sq) * inv2a;
    if (t1 < 0.02 || t0 > 1.0) return null;

    const tEnter = Math.max(0.02, t0);
    const tExit = Math.min(1.0, t1);
    const y0 = p0.y + dy * tEnter;
    const y1 = p0.y + dy * tExit;
    if (Math.max(y0, y1) < minY || Math.min(y0, y1) > maxY) return null;

    if (y0 >= minY && y0 <= maxY) return tEnter;
    if (Math.abs(dy) < 1e-6) return null;
    const tCap = y0 < minY ? (minY - p0.y) / dy : (maxY - p0.y) / dy;
    if (tCap >= tEnter && tCap <= tExit) return tCap;
    return null;
}

function updateLandfillGate(dt, elapsed) {
    const dist = vehicle.pos.distanceTo(LANDFILL_GATE_POS);
    if (!gateObj.isOpen && dist < 22) {
        gateObj.isOpen = true;
        audio.playGateMotor(1.6);
    } else if (gateObj.isOpen && dist > 26) {
        gateObj.isOpen = false;
        audio.playGateMotor(1.5);
    }

    const target = gateObj.isOpen ? 1 : 0;
    gateObj.openAmount += (target - gateObj.openAmount) * Math.min(1, dt * 2.8);

    if (gateObj.leftPivot) gateObj.leftPivot.rotation.y = gateObj.openAmount * 1.82;
    if (gateObj.rightPivot) gateObj.rightPivot.rotation.y = -gateObj.openAmount * 1.82;
    if (gateObj.barrierPivot) gateObj.barrierPivot.rotation.x = gateObj.openAmount * 1.48;
    if (gateObj.statusLightMat) {
        gateObj.statusLightMat.color.setHex(gateObj.openAmount > 0.7 ? 0x22c55e : 0xef4444);
    }
    if (gateObj.beaconMesh) {
        const moving = Math.abs(target - gateObj.openAmount) > 0.04;
        gateObj.beaconMesh.visible = !moving || Math.floor(elapsed * 8) % 2 === 0;
    }
    if (gateObj.collider) {
        gateObj.collider.active = gateObj.openAmount < 0.70;
    }
}

function spawnExhaustPuff() {
    const p = makePuffSprite(input.gasAmount > 0.4 ? 0x4b5563 : 0x7c8794, input.gasAmount > 0.4 ? 0.34 : 0.18);
    p.scale.setScalar(0.42);
    const exPos = new THREE.Vector3(-1.05, 0.52, 0.75).applyAxisAngle(new THREE.Vector3(0, 1, 0), vehicle.heading).add(vehicle.pos);
    p.position.copy(exPos);
    scene.add(p);
    exhaustPuffs.push({ mesh: p, life: 0 });
}

function spawnWheelDust() {
    if (typeof spawnDustPuff !== 'function') return;
    const fwd = new THREE.Vector3(Math.sin(vehicle.heading), 0, Math.cos(vehicle.heading));
    const right = new THREE.Vector3(Math.cos(vehicle.heading), 0, -Math.sin(vehicle.heading));
    const isSnow = (state.weather === 2);
    [-1.0, 1.0].forEach(side => {
        const wPos = vehicle.pos.clone()
            .addScaledVector(fwd, -1.65)
            .addScaledVector(right, side)
            .add(new THREE.Vector3(0, 0.12, 0));
        spawnDustPuff(wPos, isSnow ? 0.68 : 0.52, isSnow ? 0.24 : 0.16);
    });
}

// Pre-allocated scratch vectors/matrices for independent tire-track decal stamping (ZERO per-frame alloc!)
const _ttUp = new THREE.Vector3();
const _ttFwd = new THREE.Vector3();
const _ttRight = new THREE.Vector3();
const _ttBasis = new THREE.Matrix4();
const _ttQuat = new THREE.Quaternion();
const _ttPos = new THREE.Vector3();
const _ttScale = new THREE.Vector3();

// Exact visual snow top surface height at world (wx, wz) synced 1:1 with 3D terrain, speed bumps & snow drifts!
function sampleVisualSnowSurfaceY(wx, wz) {
    if (typeof SnowField !== 'undefined' && SnowField.ready) {
        return SnowField.getVisualHeightAt(wx, wz);
    }
    const outerCurbH = typeof sampleOuterCurbHeight === 'function' ? sampleOuterCurbHeight(wx, wz) : 0;
    const bankH = typeof sampleSnowBankHeightAt === 'function' ? sampleSnowBankHeightAt(wx, wz) : 0;
    const relH = typeof sampleTerrainRelief === 'function' ? sampleTerrainRelief(wx, wz, true) : 0;
    const roadDrift = typeof sampleRoadSnowDriftY === 'function' ? sampleRoadSnowDriftY(wx, wz) : 0;

    let bestEdge = 999, nearBi = -1, nearBj = -1;
    for (let bi = 0; bi < 4; bi++) {
        const dx = Math.abs(wx - _SUSP_BLOCKS[bi]);
        if (dx > 18.40) continue;
        for (let bj = 0; bj < 4; bj++) {
            const dz = Math.abs(wz - _SUSP_BLOCKS[bj]);
            if (dz > 18.40) continue;
            const e = dx > dz ? dx : dz;
            if (e < bestEdge) {
                bestEdge = e;
                nearBi = bi;
                nearBj = bj;
            }
        }
    }
    if (bestEdge > 16.6 && bestEdge <= 18.40 && binBayAt(wx, wz)) return 0.15;
    if (bestEdge <= 18.40) {
        const isFuelOrDepot = (nearBi === 1 && nearBj === 3) || (nearBi === 2 && nearBj === 0);
        const topY = isFuelOrDepot ? 0.272 : (0.306 + relH);
        if (bestEdge <= 17.95) return topY;
        const t = (18.40 - bestEdge) / 0.45;
        return 0.079 + (t * t * (3 - 2 * t)) * (topY - 0.079);
    }
    let minRd = 999;
    if (wx >= -102.5 && wx <= 102.5 && wz >= -102.5 && wz <= 102.5) {
        for (let i = 0; i < _ROAD_COORDS_X.length; i++) {
            const dX = Math.abs(wx - _ROAD_COORDS_X[i]);
            if (dX < minRd) minRd = dX;
        }
        for (let i = 0; i < _ROAD_COORDS_Z.length; i++) {
            const dZ = Math.abs(wz - _ROAD_COORDS_Z[i]);
            if (dZ < minRd) minRd = dZ;
        }
    }
    if (wx >= 96 && wx <= 114 && Math.abs(wz + 96) <= 6.2) {
        const dLf = Math.abs(wz + 96);
        if (dLf < minRd) minRd = dLf;
    }
    const bumpH = typeof sampleSpeedBumpHeight === 'function' ? sampleSpeedBumpHeight(wx, wz) : 0;
    if (minRd <= 6.2) return Math.max(0.079 + roadDrift + bumpH + bankH * 0.16, outerCurbH + 0.014);
    if (outerCurbH > 0.01) return outerCurbH + 0.014;
    if (wx >= 112 && wx <= 192 && wz >= -108 && wz <= -56) return 0.036 + relH;
    return 0.008 + relH;
}

function resetWheelTrackAnchors() {
    if (typeof vehicle === 'undefined') return;
    if (vehicle.lastTrackPos) vehicle.lastTrackPos.set(9999, 0, 9999);
    if (vehicle.lastWheelTrackPos) {
        for (let i = 0; i < vehicle.lastWheelTrackPos.length; i++) {
            vehicle.lastWheelTrackPos[i].x = 9999;
            vehicle.lastWheelTrackPos[i].z = 9999;
            vehicle.lastWheelTrackPos[i].valid = false;
        }
    }
    if (typeof SnowField !== 'undefined' && SnowField.ready) SnowField.resetWheelAnchors();
    if (vehicle.prevWheelWorld) {
        for (let i = 0; i < vehicle.prevWheelWorld.length; i++) vehicle.prevWheelWorld[i].valid = false;
    }
}

// Independent pooled InstancedMesh of short disconnected tire-tread decal quads (ZERO ribbon stretching!)
function buildTireTrackPool() {
    if (typeof scene === 'undefined' || !scene) return;
    const maxTracks = 320;
    const geo = new THREE.PlaneGeometry(0.44, 0.72);
    geo.rotateX(-Math.PI / 2);

    const alphaArr = new Float32Array(maxTracks);
    const alphaAttr = new THREE.InstancedBufferAttribute(alphaArr, 1);
    geo.setAttribute('aTrackAlpha', alphaAttr);

    const mat = new THREE.MeshStandardMaterial({
        map: (typeof Tex !== 'undefined' && Tex.tireTrack) ? Tex.tireTrack : null,
        bumpMap: (typeof Tex !== 'undefined' && Tex.tireTrackBump) ? Tex.tireTrackBump : null,
        bumpScale: 0.14,
        color: 0xffffff,
        transparent: true,
        opacity: 0.72,
        roughness: 0.62,
        metalness: 0.04,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2
    });
    mat.customProgramCacheKey = () => 'tire_track_alpha_v1';
    mat.onBeforeCompile = shader => {
        shader.vertexShader = shader.vertexShader
            .replace('#include <common>', '#include <common>\nattribute float aTrackAlpha;\nvarying float vTrackAlpha;')
            .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTrackAlpha = aTrackAlpha;');
        shader.fragmentShader = shader.fragmentShader
            .replace('#include <common>', '#include <common>\nvarying float vTrackAlpha;')
            .replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.a *= vTrackAlpha;');
    };

    const mesh = new THREE.InstancedMesh(geo, mat, maxTracks);
    mesh.name = 'Snow_Tire_Tracks';
    mesh.renderOrder = 12; // Always render AFTER transparent road/intersection snow planes!
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    mesh.visible = (state.weather === 2);

    const dummy = new THREE.Object3D();
    dummy.position.set(0, -10, 0);
    dummy.scale.set(0, 0, 0);
    dummy.updateMatrix();
    for (let i = 0; i < maxTracks; i++) mesh.setMatrixAt(i, dummy.matrix);
    mesh.instanceMatrix.needsUpdate = true;
    scene.add(mesh);

    tireTracksPool = {
        mesh,
        max: maxTracks,
        nextIdx: 0,
        seq: 0,
        activeCount: 0,
        lastFadeTime: -1,
        dummy,
        alphaArr,
        alphaAttr,
        active: new Uint8Array(maxTracks),
        birthSeq: new Uint32Array(maxTracks),
        birthTime: new Float32Array(maxTracks),
        baseAlpha: new Float32Array(maxTracks)
    };
    if (typeof buildSnowSprayPool === 'function') buildSnowSprayPool();
}

function spawnTireTrack(mx, mz, fwdX, fwdZ, stepDist, isRearDual, elapsed) {
    if (!tireTracksPool || !tireTracksPool.mesh) return;
    const p = tireTracksPool;

    // Sample exact local snow height & terrain slope under this individual wheel decal
    const cy = sampleVisualSnowSurfaceY(mx, mz);
    const hXp = sampleVisualSnowSurfaceY(mx + 0.24, mz);
    const hXm = sampleVisualSnowSurfaceY(mx - 0.24, mz);
    const hZp = sampleVisualSnowSurfaceY(mx, mz + 0.24);
    const hZm = sampleVisualSnowSurfaceY(mx, mz - 0.24);
    const dhdx = Math.max(-0.42, Math.min(0.42, (hXp - hXm) / 0.48));
    const dhdz = Math.max(-0.42, Math.min(0.42, (hZp - hZm) / 0.48));

    // Align decal cleanly to wheel travel yaw AND local ground slope (zero allocations!)
    _ttUp.set(-dhdx, 1.0, -dhdz).normalize();
    _ttFwd.set(fwdX, 0.0, fwdZ);
    // Project travel vector onto ground tangent plane
    const dotUF = _ttFwd.dot(_ttUp);
    _ttFwd.addScaledVector(_ttUp, -dotUF);
    if (_ttFwd.lengthSq() < 1e-6) _ttFwd.set(0, 0, 1);
    else _ttFwd.normalize();
    _ttRight.crossVectors(_ttUp, _ttFwd).normalize();
    _ttFwd.crossVectors(_ttRight, _ttUp).normalize();

    _ttBasis.makeBasis(_ttRight, _ttUp, _ttFwd);
    _ttQuat.setFromRotationMatrix(_ttBasis);
    _ttPos.set(mx, cy + 0.015, mz);

    const widthScale = isRearDual ? 1.42 : 0.86;
    const lengthScale = Math.min(1.18, Math.max(0.84, (stepDist * 1.12) / 0.72));
    _ttScale.set(widthScale, 1.0, lengthScale);

    p.dummy.matrix.compose(_ttPos, _ttQuat, _ttScale);
    const idx = p.nextIdx;
    p.mesh.setMatrixAt(idx, p.dummy.matrix);
    p.mesh.instanceMatrix.needsUpdate = true;

    p.seq++;
    if (!p.active[idx]) {
        p.active[idx] = 1;
        p.activeCount++;
    }
    p.birthSeq[idx] = p.seq;
    p.birthTime[idx] = elapsed || 0;
    p.baseAlpha[idx] = isRearDual ? 1.0 : 0.62;
    p.alphaArr[idx] = p.baseAlpha[idx];
    p.alphaAttr.needsUpdate = true;

    p.nextIdx = (idx + 1) % p.max;
}

function updateTireTrackFades(elapsed, forceUpdate) {
    if (!tireTracksPool || tireTracksPool.activeCount === 0) return;
    const p = tireTracksPool;
    if (!forceUpdate && elapsed - p.lastFadeTime < 0.16) return;
    p.lastFadeTime = elapsed;

    const maxInv = 1.0 / p.max;
    let changed = false;
    for (let i = 0; i < p.max; i++) {
        if (!p.active[i]) continue;
        const slotFrac = (p.seq - p.birthSeq[i]) * maxInv;
        const poolFade = slotFrac < 0.58 ? 1.0 : Math.max(0.0, 1.0 - (slotFrac - 0.58) / 0.42);
        const ageSec = elapsed - p.birthTime[i];
        const timeFade = ageSec < 24.0 ? 1.0 : Math.max(0.0, 1.0 - (ageSec - 24.0) / 18.0);
        const nextA = p.baseAlpha[i] * poolFade * timeFade;
        if (Math.abs(nextA - p.alphaArr[i]) > 0.008) {
            p.alphaArr[i] = nextA;
            changed = true;
        }
        if (nextA <= 0.004 && ageSec >= 42.0) {
            p.active[i] = 0;
            p.activeCount = Math.max(0, p.activeCount - 1);
            p.alphaArr[i] = 0;
            changed = true;
        }
    }
    if (changed) p.alphaAttr.needsUpdate = true;
}

const _physCenterSurfOut = { height: 0.032, surface: SURFACES.asphalt_dry };
function _lerpSurfInto(out, a, b, t) {
    const k = t < 0 ? 0 : (t > 1 ? 1 : t);
    if (!out._blend) out._blend = { id: 'asphalt_dry', longitudinalGrip: 1, lateralGrip: 1, rollingResistance: 0.014, bumpRoughness: 0.004, sinkDepth: 0, brakeMultiplier: 1 };
    const m = out._blend;
    m.id = k > 0.45 ? b.id : a.id;
    m.longitudinalGrip = a.longitudinalGrip + (b.longitudinalGrip - a.longitudinalGrip) * k;
    m.lateralGrip = a.lateralGrip + (b.lateralGrip - a.lateralGrip) * k;
    m.rollingResistance = a.rollingResistance + (b.rollingResistance - a.rollingResistance) * k;
    m.bumpRoughness = a.bumpRoughness + (b.bumpRoughness - a.bumpRoughness) * k;
    m.sinkDepth = a.sinkDepth + (b.sinkDepth - a.sinkDepth) * k;
    m.brakeMultiplier = a.brakeMultiplier + (b.brakeMultiplier - a.brakeMultiplier) * k;
    return m;
}

function clearTireTracks() {
    if (!tireTracksPool || !tireTracksPool.mesh) return;
    const p = tireTracksPool;
    p.dummy.scale.set(0, 0, 0);
    p.dummy.position.set(0, -10, 0);
    p.dummy.rotation.set(0, 0, 0);
    p.dummy.updateMatrix();
    for (let i = 0; i < p.max; i++) {
        p.mesh.setMatrixAt(i, p.dummy.matrix);
        p.alphaArr[i] = 0;
        p.active[i] = 0;
        p.birthSeq[i] = 0;
        p.birthTime[i] = 0;
        p.baseAlpha[i] = 0;
    }
    p.mesh.instanceMatrix.needsUpdate = true;
    p.alphaAttr.needsUpdate = true;
    p.nextIdx = 0;
    p.seq = 0;
    p.activeCount = 0;
    p.lastFadeTime = -1;
    p.mesh.visible = (state.weather === 2);
    resetWheelTrackAnchors();
    if (typeof resetSnowBanks === 'function') resetSnowBanks();
    if (typeof vehicle !== 'undefined' && (state.weather !== 2 || (state.shiftTimer || 0) < 0.25)) {
        vehicle.snowCoat = 0.0;
        vehicle.snowAccum = 0.0;
        if ((state.shiftTimer || 0) < 0.25) {
            vehicle.slushCoat = 0.0;
            vehicle.mudCoat = 0.0;
            vehicle.dirtLevel = 0.0;
        }
    }
}

// ============================================================
// STEP 2: 2-LAYER SNOW & SLUSH SPRAY (ZERO PER-FRAME ALLOC!)
//   Layer 1: Soft billowing snow-mist billboard sprites (THREE.Points, 180 sprites)
//   Layer 2: Ballistic packed-snow & dark slush clods (InstancedMesh, 120 chunks)
// ============================================================
const _spPos = new THREE.Vector3();
const _spScale = new THREE.Vector3();
const _spQuat = new THREE.Quaternion();
const _spEuler = new THREE.Euler();
const _spMat4 = new THREE.Matrix4();
const _spCol = new THREE.Color();
const _wheelSurfOut = { height: 0.032, surface: SURFACES.asphalt_dry };

function buildSnowSprayPool() {
    if (typeof scene === 'undefined' || !scene || snowSprayPool) return;

    // --- LAYER 1: Billowing Soft Snow/Mist Cloud Plumes (1 draw call) ---
    const maxMist = 180;
    const mGeo = new THREE.BufferGeometry();
    const mPos = new Float32Array(maxMist * 3);
    const mSize = new Float32Array(maxMist);
    const mAlpha = new Float32Array(maxMist);
    const mRot = new Float32Array(maxMist);
    const mTint = new Float32Array(maxMist * 3);
    for (let i = 0; i < maxMist; i++) {
        mPos[i * 3 + 1] = -30;
        mTint[i * 3] = 0.88; mTint[i * 3 + 1] = 0.92; mTint[i * 3 + 2] = 0.97;
    }
    const mPosAttr = new THREE.BufferAttribute(mPos, 3);
    const mSizeAttr = new THREE.BufferAttribute(mSize, 1);
    const mAlphaAttr = new THREE.BufferAttribute(mAlpha, 1);
    const mRotAttr = new THREE.BufferAttribute(mRot, 1);
    const mTintAttr = new THREE.BufferAttribute(mTint, 3);
    mGeo.setAttribute('position', mPosAttr);
    mGeo.setAttribute('aSize', mSizeAttr);
    mGeo.setAttribute('aAlpha', mAlphaAttr);
    mGeo.setAttribute('aRot', mRotAttr);
    mGeo.setAttribute('aTint', mTintAttr);

    const mMat = new THREE.ShaderMaterial({
        uniforms: {
            uMap: { value: (typeof Tex !== 'undefined' && Tex.snowSprayPuff) ? Tex.snowSprayPuff : null },
            uLightTint: { value: new THREE.Color(0xf4f8fc) },
            uPixelRatio: { value: (typeof renderer !== 'undefined' && renderer) ? renderer.getPixelRatio() : 1.0 }
        },
        vertexShader: `
            attribute float aSize;
            attribute float aAlpha;
            attribute float aRot;
            attribute vec3 aTint;
            uniform float uPixelRatio;
            varying float vAlpha;
            varying float vRot;
            varying vec3 vTint;
            void main() {
                vAlpha = aAlpha;
                vRot = aRot;
                vTint = aTint;
                vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
                gl_Position = projectionMatrix * mvPos;
                gl_PointSize = clamp(aSize * (225.0 / max(1.6, -mvPos.z)) * uPixelRatio, 0.0, 82.0);
            }
        `,
        fragmentShader: `
            uniform sampler2D uMap;
            uniform vec3 uLightTint;
            varying float vAlpha;
            varying float vRot;
            varying vec3 vTint;
            void main() {
                if (vAlpha <= 0.004) discard;
                vec2 uv = gl_PointCoord - 0.5;
                float c = cos(vRot), s = sin(vRot);
                uv = vec2(uv.x * c - uv.y * s, uv.x * s + uv.y * c) + 0.5;
                vec4 tex = texture2D(uMap, uv);
                float a = tex.a * vAlpha * 0.72;
                if (a <= 0.004) discard;
                gl_FragColor = vec4(tex.rgb * vTint * uLightTint, a);
            }
        `,
        transparent: true,
        depthWrite: false
    });

    const mistPoints = new THREE.Points(mGeo, mMat);
    mistPoints.name = 'Snow_Spray_Mist';
    mistPoints.frustumCulled = false;
    mistPoints.renderOrder = 11;
    mistPoints.visible = false;
    scene.add(mistPoints);

    // --- LAYER 2: Ballistic Packed-Snow & Dark Slush Clumps (1 draw call) ---
    const maxChunks = 120;
    const cGeo = new THREE.DodecahedronGeometry(0.062, 0);
    const cp = cGeo.attributes.position;
    for (let i = 0; i < cp.count; i++) {
        const vx = cp.getX(i), vy = cp.getY(i), vz = cp.getZ(i);
        const w = 0.78 + 0.34 * Math.sin(vx * 18.0 + vy * 14.0 - vz * 21.0);
        cp.setXYZ(i, vx * w, vy * w * 0.82, vz * w);
    }
    cGeo.computeVertexNormals();

    const cMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.92,
        metalness: 0.0
    });
    const chunkMesh = new THREE.InstancedMesh(cGeo, cMat, maxChunks);
    chunkMesh.name = 'Snow_Spray_Chunks';
    chunkMesh.frustumCulled = false;
    chunkMesh.castShadow = false;
    chunkMesh.receiveShadow = true;
    chunkMesh.visible = false;

    _spPos.set(0, -30, 0);
    _spScale.set(0, 0, 0);
    _spMat4.compose(_spPos, _spQuat, _spScale);
    _spCol.setHex(0xdce7f2);
    for (let i = 0; i < maxChunks; i++) {
        chunkMesh.setMatrixAt(i, _spMat4);
        chunkMesh.setColorAt(i, _spCol);
    }
    chunkMesh.instanceMatrix.needsUpdate = true;
    if (chunkMesh.instanceColor) chunkMesh.instanceColor.needsUpdate = true;
    scene.add(chunkMesh);

    snowSprayPool = {
        mesh: mistPoints, // compatibility alias
        mistPoints, mMat, maxMist,
        mCursor: 0, mActiveCount: 0, mEmitAccum: 0,
        mPos, mPosAttr, mSize, mSizeAttr, mAlpha, mAlphaAttr, mRot, mRotAttr, mTint, mTintAttr,
        mvx: new Float32Array(maxMist), mvy: new Float32Array(maxMist), mvz: new Float32Array(maxMist),
        mAge: new Float32Array(maxMist), mMaxAge: new Float32Array(maxMist),
        mBaseSize: new Float32Array(maxMist), mMaxAlpha: new Float32Array(maxMist),
        mSpin: new Float32Array(maxMist), mAlive: new Uint8Array(maxMist),

        chunkMesh, maxChunks,
        cCursor: 0, cActiveCount: 0, cEmitAccum: 0,
        cpx: new Float32Array(maxChunks), cpy: new Float32Array(maxChunks), cpz: new Float32Array(maxChunks),
        cvx: new Float32Array(maxChunks), cvy: new Float32Array(maxChunks), cvz: new Float32Array(maxChunks),
        crx: new Float32Array(maxChunks), cry: new Float32Array(maxChunks),
        cAge: new Float32Array(maxChunks), cMaxAge: new Float32Array(maxChunks),
        cScale: new Float32Array(maxChunks), cAlive: new Uint8Array(maxChunks)
    };
}

function emitSnowMistPuff(wx, wy, wz, vx, vy, vz, size, life, maxAlpha, r, g, b) {
    if (!snowSprayPool) buildSnowSprayPool();
    if (!snowSprayPool) return;
    const p = snowSprayPool;
    const idx = p.mCursor;
    p.mCursor = (idx + 1) % p.maxMist;
    if (!p.mAlive[idx]) { p.mAlive[idx] = 1; p.mActiveCount++; }
    p.mPos[idx * 3] = wx;
    p.mPos[idx * 3 + 1] = wy;
    p.mPos[idx * 3 + 2] = wz;
    p.mvx[idx] = vx; p.mvy[idx] = vy; p.mvz[idx] = vz;
    p.mAge[idx] = 0; p.mMaxAge[idx] = life;
    p.mBaseSize[idx] = size; p.mMaxAlpha[idx] = maxAlpha;
    p.mRot[idx] = Math.random() * Math.PI * 2;
    p.mSpin[idx] = (Math.random() - 0.5) * 2.4;
    p.mTint[idx * 3] = r; p.mTint[idx * 3 + 1] = g; p.mTint[idx * 3 + 2] = b;
    p.mSize[idx] = size;
    p.mAlpha[idx] = 0.05;
    if (!p.mistPoints.visible) p.mistPoints.visible = true;
}

function emitSnowChunk(wx, wy, wz, vx, vy, vz, sc, life, hexCol) {
    if (!snowSprayPool) buildSnowSprayPool();
    if (!snowSprayPool) return;
    const p = snowSprayPool;
    const idx = p.cCursor;
    p.cCursor = (idx + 1) % p.maxChunks;
    if (!p.cAlive[idx]) { p.cAlive[idx] = 1; p.cActiveCount++; }
    p.cpx[idx] = wx; p.cpy[idx] = wy; p.cpz[idx] = wz;
    p.cvx[idx] = vx; p.cvy[idx] = vy; p.cvz[idx] = vz;
    p.crx[idx] = Math.random() * 6.28; p.cry[idx] = Math.random() * 6.28;
    p.cAge[idx] = 0; p.cMaxAge[idx] = life;
    p.cScale[idx] = sc;
    _spCol.setHex(hexCol);
    p.chunkMesh.setColorAt(idx, _spCol);
    if (p.chunkMesh.instanceColor) p.chunkMesh.instanceColor.needsUpdate = true;
    if (!p.chunkMesh.visible) p.chunkMesh.visible = true;
}

function updateSnowSprayPool(dt) {
    if (!snowSprayPool) return;
    const p = snowSprayPool;

    // Sync Day/Dusk/Night ambient lighting tint on billowing mist sprites
    if (p.mMat && p.mMat.uniforms) {
        const tod = state.timeOfDay || 0;
        if (tod === 2) p.mMat.uniforms.uLightTint.value.setRGB(0.28, 0.36, 0.48);
        else if (tod === 1) p.mMat.uniforms.uLightTint.value.setRGB(0.95, 0.78, 0.68);
        else p.mMat.uniforms.uLightTint.value.setRGB(0.94, 0.97, 1.00);
        if (typeof renderer !== 'undefined' && renderer) {
            p.mMat.uniforms.uPixelRatio.value = renderer.getPixelRatio();
        }
    }

    // 1. Update billowing mist sprites
    if (p.mActiveCount > 0) {
        let mDirty = false;
        const drag = Math.max(0, 1 - dt * 2.8);
        for (let i = 0; i < p.maxMist; i++) {
            if (!p.mAlive[i]) continue;
            p.mAge[i] += dt;
            const lf = p.mAge[i] / p.mMaxAge[i];
            if (lf >= 1.0) {
                p.mAlive[i] = 0;
                p.mActiveCount = Math.max(0, p.mActiveCount - 1);
                p.mPos[i * 3 + 1] = -30;
                p.mAlpha[i] = 0;
                p.mSize[i] = 0;
                mDirty = true;
                continue;
            }
            p.mvx[i] *= drag;
            p.mvz[i] *= drag;
            p.mvy[i] -= 1.05 * dt;
            p.mPos[i * 3] += p.mvx[i] * dt;
            p.mPos[i * 3 + 1] = Math.max(0.14, p.mPos[i * 3 + 1] + p.mvy[i] * dt);
            p.mPos[i * 3 + 2] += p.mvz[i] * dt;
            p.mRot[i] += p.mSpin[i] * dt;
            p.mSize[i] = p.mBaseSize[i] * (0.65 + lf * 2.35);
            const fadeIn = Math.min(1.0, lf * 6.0);
            const fadeOut = 1.0 - lf;
            p.mAlpha[i] = p.mMaxAlpha[i] * fadeIn * fadeOut * fadeOut;
            mDirty = true;
        }
        if (mDirty) {
            p.mPosAttr.needsUpdate = true;
            p.mSizeAttr.needsUpdate = true;
            p.mAlphaAttr.needsUpdate = true;
            p.mRotAttr.needsUpdate = true;
            p.mTintAttr.needsUpdate = true;
        }
    } else if (p.mistPoints.visible) {
        p.mistPoints.visible = false;
    }

    // 2. Update ballistic snow/slush clumps
    if (p.cActiveCount > 0) {
        let cDirty = false;
        for (let i = 0; i < p.maxChunks; i++) {
            if (!p.cAlive[i]) continue;
            p.cAge[i] += dt;
            const lf = p.cAge[i] / p.cMaxAge[i];
            p.cvy[i] -= 13.8 * dt;
            p.cpx[i] += p.cvx[i] * dt;
            p.cpy[i] += p.cvy[i] * dt;
            p.cpz[i] += p.cvz[i] * dt;
            p.crx[i] += 7.5 * dt;
            p.cry[i] += 5.2 * dt;

            if (lf >= 1.0 || p.cpy[i] < 0.04) {
                p.cAlive[i] = 0;
                p.cActiveCount = Math.max(0, p.cActiveCount - 1);
                _spPos.set(0, -30, 0);
                _spScale.set(0, 0, 0);
                _spMat4.compose(_spPos, _spQuat, _spScale);
                p.chunkMesh.setMatrixAt(i, _spMat4);
                cDirty = true;
                continue;
            }
            const sc = p.cScale[i] * (1.0 - lf * 0.45);
            _spPos.set(p.cpx[i], p.cpy[i], p.cpz[i]);
            _spEuler.set(p.crx[i], p.cry[i], 0);
            _spQuat.setFromEuler(_spEuler);
            _spScale.set(sc, sc * 0.85, sc * 1.1);
            _spMat4.compose(_spPos, _spQuat, _spScale);
            p.chunkMesh.setMatrixAt(i, _spMat4);
            cDirty = true;
        }
        if (cDirty) p.chunkMesh.instanceMatrix.needsUpdate = true;
    } else if (p.chunkMesh.visible) {
        p.chunkMesh.visible = false;
    }
}

function clearSnowSprayPool() {
    if (!snowSprayPool) return;
    const p = snowSprayPool;
    for (let i = 0; i < p.maxMist; i++) {
        p.mAlive[i] = 0;
        p.mPos[i * 3 + 1] = -30;
        p.mAlpha[i] = 0;
        p.mSize[i] = 0;
    }
    p.mActiveCount = 0;
    p.mEmitAccum = 0;
    p.mPosAttr.needsUpdate = true;
    p.mSizeAttr.needsUpdate = true;
    p.mAlphaAttr.needsUpdate = true;
    p.mistPoints.visible = false;

    _spPos.set(0, -30, 0);
    _spScale.set(0, 0, 0);
    _spMat4.compose(_spPos, _spQuat, _spScale);
    for (let i = 0; i < p.maxChunks; i++) {
        p.cAlive[i] = 0;
        p.chunkMesh.setMatrixAt(i, _spMat4);
    }
    p.cActiveCount = 0;
    p.cEmitAccum = 0;
    p.chunkMesh.instanceMatrix.needsUpdate = true;
    p.chunkMesh.visible = false;
}

function updateInteractiveSnowBanks(dt, elapsed) {
    const absSpd = Math.abs(vehicle.speed || 0);
    const isPlow = state.activeVehicle === 'snowplow' && typeof blenderPlow !== 'undefined';
    const bladeDrag = isPlow ? (blenderPlow.dragN || 0) : 0;
    const bladePull = isPlow ? (blenderPlow.sidePull || 0) : 0;

    if ((state.snowCover || 0) <= 0.012 || typeof SnowField === 'undefined' || !SnowField.ready) {
        return bladeDrag;
    }
    const totalPull = (SnowField.liveSidePull || 0) + bladePull;
    if (Math.abs(totalPull) > 0.02 && absSpd > 0.5) {
        vehicle.lateralSlip -= totalPull * Math.min(1.0, absSpd / 8.0) * 0.42 * dt;
    }
    return (SnowField.liveExtraDragN || 0) + bladeDrag;
}

// Pure-math Unified Ground Surface & Micro-Undulation Sampler (Phase 1 — zero per-frame allocations!)
const _SUSP_BLOCKS = [-72, -24, 24, 72];
const _ROAD_COORDS_X = [-96, 0, 48, 96];
const _ROAD_COORDS_Z = [-96, 0, 48, 96];
const _CORNER_OFFSETS = [
    [ 1.06,  2.35], // FL (+X left, +Z forward)
    [-1.06,  2.35], // FR (-X right, +Z forward)
    [ 0.98, -1.25], // RL
    [-0.98, -1.25]  // RR
];
const _tmpSurfOut = { height: 0.032, surface: SURFACES.asphalt_dry };

// Returns the exact surface physics descriptor at world (wx, wz) for weatherMode (0=Dry, 1=Rain, 2=Snow)
function getSurfaceAt(wx, wz, weatherMode) {
    const w = (weatherMode !== undefined) ? weatherMode : (state.weather || 0);
    const isSnow = (w === 2);
    const isRain = (w === 1);

    if (typeof sampleOuterCurbHeight === 'function' && sampleOuterCurbHeight(wx, wz) > 0.06) {
        return isSnow ? SURFACES.snow_packed : SURFACES.curb;
    }

    // 1. Check 4x4 city blocks (curbs, sidewalks, parks, fuel/depot concrete aprons)
    let nearBi = -1, nearBj = -1, nearDx = 999, nearDz = 999, bestEdge = 999;
    for (let bi = 0; bi < 4; bi++) {
        const dx = Math.abs(wx - _SUSP_BLOCKS[bi]);
        if (dx > 18.28) continue;
        for (let bj = 0; bj < 4; bj++) {
            const dz = Math.abs(wz - _SUSP_BLOCKS[bj]);
            if (dz > 18.28) continue;
            const e = dx > dz ? dx : dz;
            if (e < bestEdge) {
                bestEdge = e;
                nearBi = bi; nearBj = bj;
                nearDx = dx; nearDz = dz;
            }
        }
    }

    if (bestEdge <= 18.28 && bestEdge > 16.6 && binBayAt(wx, wz)) {          // konteyner cebi: yol hizasi
        return isSnow ? SURFACES.snow_packed : (isRain ? SURFACES.asphalt_wet : SURFACES.asphalt_dry);
    }
    if (bestEdge <= 18.28) {
        // Curb lip band (17.80 .. 18.28)
        if (bestEdge >= 17.80) {
            return isSnow ? SURFACES.snow_packed : SURFACES.curb;
        }
        // Fuel station (-24, 72) & Municipal Depot (24, -72) concrete aprons stay semi-cleared
        const isFuelOrDepot = (nearBi === 1 && nearBj === 3) || (nearBi === 2 && nearBj === 0);
        if (isFuelOrDepot) {
            return isSnow ? SURFACES.asphalt_slush : (isRain ? SURFACES.asphalt_wet : SURFACES.asphalt_dry);
        }
        // Park grass pads (-24, 24) & (24, -24) excluding central stone walkways (3.2m wide)
        const isPark = (nearBi === 1 && nearBj === 2) || (nearBi === 2 && nearBj === 1);
        if (isPark && nearDx <= 15.0 && nearDz <= 15.0 && nearDx > 1.75 && nearDz > 1.75) {
            return isSnow ? SURFACES.snow_deep_offroad : SURFACES.grass_dirt;
        }
        // Regular paved sidewalk
        return isSnow ? SURFACES.snow_packed : SURFACES.curb;
    }

    // 2. Check main asphalt road grid (4 N-S + 4 E-W incl. 4 stream bridges) + East Landfill access (z=-96)
    let minRoadDist = 999;
    const onStreamX = Math.abs(wx + 48.0) <= 6.0;
    if (wx >= -102 && wx <= 102 && wz >= -102 && wz <= 102) {
        for (let i = 0; i < _ROAD_COORDS_X.length; i++) {
            const dX = Math.abs(wx - _ROAD_COORDS_X[i]);
            if (dX < minRoadDist) minRoadDist = dX;
        }
        for (let i = 0; i < _ROAD_COORDS_Z.length; i++) {
            const dZ = Math.abs(wz - _ROAD_COORDS_Z[i]);
            if (dZ < minRoadDist) minRoadDist = dZ;
        }
    }
    const onLandfillAccess = (wx >= 96 && wx <= 114 && Math.abs(wz + 96) <= 6.0);
    if (onLandfillAccess) {
        const dLf = Math.abs(wz + 96);
        if (dLf < minRoadDist) minRoadDist = dLf;
    }
    if (minRoadDist <= 6.0) {
        if (isSnow) {
            return minRoadDist > 4.2 ? SURFACES.snow_packed : SURFACES.asphalt_slush;
        }
        return isRain ? SURFACES.asphalt_wet : SURFACES.asphalt_dry;
    }
    if (onStreamX) {
        return isSnow ? SURFACES.stream_ice : SURFACES.stream_water;
    }
    if (wx >= -102 && wx <= 102 && Math.abs(wz + 48.0) <= 6.0) {
        return isSnow ? SURFACES.snow_packed : SURFACES.rail_ballast;
    }

    // 3. East Landfill dirt/gravel compound (X = 112..192, Z = -108..-56)
    if (wx >= 112 && wx <= 192 && wz >= -108 && wz <= -56) {
        if (sampleWeighbridgeHeight(wx, wz) > 0) return isSnow ? SURFACES.asphalt_slush : (isRain ? SURFACES.asphalt_wet : SURFACES.asphalt_dry);
        return isSnow ? SURFACES.snow_packed : SURFACES.grass_dirt;
    }

    // 4. Outer off-road meadow / hillside grass & deep snow
    return isSnow ? SURFACES.snow_deep_offroad : SURFACES.grass_dirt;
}

// Samples ground height (3D sculpted off-road/landfill relief, speed bumps, snow road drifts, road crown & 0.21m curb ramp)
function sampleSurfaceAndHeight(wx, wz, weatherMode, outObj) {
    const out = outObj || _tmpSurfOut;
    const w = (weatherMode !== undefined) ? weatherMode : (state.weather || 0);
    const isSnow = (w === 2);
    const surf = getSurfaceAt(wx, wz, w);
    out.surface = surf;

    const relH = typeof sampleTerrainRelief === 'function' ? sampleTerrainRelief(wx, wz, isSnow) : 0;
    const roadDrift = isSnow && typeof sampleRoadSnowDriftY === 'function' ? sampleRoadSnowDriftY(wx, wz) : 0;
    const outerCurbH = typeof sampleOuterCurbHeight === 'function' ? sampleOuterCurbHeight(wx, wz) : 0;

    // 1. Check 4x4 city block curb, sidewalk & park mound elevation
    let bestEdge = 999, nearBi = -1, nearBj = -1;
    for (let bi = 0; bi < 4; bi++) {
        const dx = Math.abs(wx - _SUSP_BLOCKS[bi]);
        if (dx > 18.24) continue;
        for (let bj = 0; bj < 4; bj++) {
            const dz = Math.abs(wz - _SUSP_BLOCKS[bj]);
            if (dz > 18.24) continue;
            const e = dx > dz ? dx : dz;
            if (e < bestEdge) {
                bestEdge = e;
                nearBi = bi;
                nearBj = bj;
            }
        }
    }

    let baseH = 0.005 + relH;
    if (bestEdge > 16.6 && bestEdge < 18.24 && binBayAt(wx, wz)) {
        baseH = BIN_BAY.floorY;
    } else if (bestEdge <= 17.92) {
        const isPark = (nearBi === 1 && nearBj === 2) || (nearBi === 2 && nearBj === 1);
        baseH = isPark ? (0.28 + relH) : 0.24;
    } else if (bestEdge < 18.24) {
        const t = (18.24 - bestEdge) / 0.32;
        baseH = 0.032 + (t * t * (3 - 2 * t)) * (0.24 - 0.032);
    } else if (wx >= 112 && wx <= 192 && wz >= -108 && wz <= -56) {
        // 3D sculpted rutted landfill ground
        baseH = Math.max(0.032 + relH, sampleWeighbridgeHeight(wx, wz));
    } else {
        // City road grid (crown + speed bumps + snow road drifts) vs outer sculpted off-road terrain
        let minRd = 999;
        if (wx >= -102 && wx <= 102 && wz >= -102 && wz <= 102) {
            for (let i = 0; i < _ROAD_COORDS_X.length; i++) {
                const dX = Math.abs(wx - _ROAD_COORDS_X[i]);
                if (dX < minRd) minRd = dX;
            }
            for (let i = 0; i < _ROAD_COORDS_Z.length; i++) {
                const dZ = Math.abs(wz - _ROAD_COORDS_Z[i]);
                if (dZ < minRd) minRd = dZ;
            }
        }
        if (wx >= 96 && wx <= 114 && Math.abs(wz + 96) <= 6.0) {
            const dLf = Math.abs(wz + 96);
            if (dLf < minRd) minRd = dLf;
        }
        if (minRd < 6.0) {
            const u = minRd / 6.0;
            const bumpH = typeof sampleSpeedBumpHeight === 'function' ? sampleSpeedBumpHeight(wx, wz) : 0;
            baseH = 0.032 + (1.0 - u * u) * 0.014 + roadDrift + bumpH;
        } else {
            baseH = 0.005 + relH;
        }
    }

    if (outerCurbH > baseH) baseH = outerCurbH;
    const gWet = state.groundWetness || 0;
    const hasLiveSnow = (state.snowCover || 0) > 0.012 && typeof SnowField !== 'undefined' && SnowField.ready;
    if (hasLiveSnow) {
        if (!sampleSurfaceAndHeight._sf) sampleSurfaceAndHeight._sf = { depth: 0, compaction: 0, baseY: 0.032, isRoad: 0 };
        const sf = SnowField.sampleAt(wx, wz, sampleSurfaceAndHeight._sf);
        if (outerCurbH <= 0.05) {
            // Wheels sink naturally into soft fresh snow & ride firmer on compacted ruts (ZERO bounce!)
            baseH += sf.depth * (0.30 + sf.compaction * 0.45);
        }
        // Kuru -> ıslak -> sulu kar -> kalın kar arasında yumuşak fiziksel tutuş geçişi
        if (sf.depth < 0.018) {
            const dryBase = getSurfaceAt(wx, wz, 0);
            const wetT = Math.max(gWet, sf.depth / 0.018);
            out.surface = dryBase.id === 'asphalt_dry' ? _lerpSurfInto(out, SURFACES.asphalt_dry, SURFACES.asphalt_wet, wetT) : dryBase;
        } else if (sf.isRoad > 0.5 && (sf.depth < 0.028 || (sf.depth < 0.045 && sf.compaction < 0.60))) {
            out.surface = SURFACES.asphalt_wet;
        } else if (sf.depth < 0.075) {
            const slT = (sf.depth - 0.018) / 0.057;
            out.surface = _lerpSurfInto(out, SURFACES.asphalt_wet, SURFACES.asphalt_slush, slT);
        } else if (sf.depth > 0.22) {
            out.surface = SURFACES.snow_deep_offroad;
        } else if (sf.depth > 0.105 && sf.compaction < 0.45) {
            out.surface = SURFACES.snow_packed;
        } else {
            out.surface = SURFACES.asphalt_slush;
        }
    } else if (gWet > 0.04 && surf && surf.id === 'asphalt_dry') {
        out.surface = _lerpSurfInto(out, SURFACES.asphalt_dry, SURFACES.asphalt_wet, gWet);
    }

    // Fine micro-undulation scaled by surface bumpRoughness
    const microWave = Math.sin(wx * 0.31 + wz * 0.19) * Math.cos(wz * 0.27 - wx * 0.13);
    const fineWave = Math.sin(wx * 1.15 - wz * 0.92) * 0.35;
    out.height = baseH + (microWave + fineWave) * surf.bumpRoughness;
    return out;
}

function sampleGroundHeightAt(wx, wz) {
    return sampleSurfaceAndHeight(wx, wz, state.weather || 0, _tmpSurfOut).height;
}

// ============================================================
// PHASE 2: HEAVY-DUTY TRUCK DYNAMICS, 6-SPEED GEARBOX & AIR BRAKE
// Calibrated dry-asphalt empty targets:
//   0->30 km/h: ~3.8s | 0->50 km/h: ~9.0s | 0->70 km/h: ~16.6s
//   60->0 km/h air-brake: ~3.55s | 100% load: +24% accel, +18% brake, +22% roll
// ============================================================
const FIXED_PHYSICS_DT = 1 / 60;
const MASS_EMPTY_KG = 10500;
const MASS_FULL_KG = 17500;
const WHEEL_RADIUS_M = 0.50;
const DRIVELINE_K = (3.95 * 0.88) / WHEEL_RADIUS_M; // finalDrive * eff / wheelRadius

// 6-Speed Automatic Diesel Gearbox (D1..D6 + R)
const GEAR_RATIOS = [0, 5.00, 3.40, 2.42, 1.82, 1.44, 1.26];
const GEAR_UP_KMH = [0, 11.5, 21.5, 33.5, 46.5, 59.5, 999.0];
const GEAR_DN_KMH = [0, 0.0,   8.0, 16.5, 27.0, 39.0, 51.0];
const GEAR_RPM_BANDS = [
    null,
    { minK:  0.0, maxK: 11.5, rMin:  700, rMax: 1900 }, // D1
    { minK: 11.5, maxK: 21.5, rMin: 1140, rMax: 1920 }, // D2
    { minK: 21.5, maxK: 33.5, rMin: 1180, rMax: 1930 }, // D3
    { minK: 33.5, maxK: 46.5, rMin: 1200, rMax: 1940 }, // D4
    { minK: 46.5, maxK: 59.5, rMin: 1240, rMax: 1960 }, // D5
    { minK: 59.5, maxK: 76.0, rMin: 1280, rMax: 1980 }  // D6
];

function getCargoLoadFraction() {
    if (state.childMode) return 0;
    if (state.activeVehicle === 'sweeper') {
        return Math.max(0, Math.min(1, (state.sweeperCargo || 0) / 100));
    }
    if (state.activeVehicle === 'snowplow') return 0.35;    // dolu tuz kasasi + bicak: sabit agirlik
    const maxBins = Math.max(1, state.totalBins || 15);
    return Math.max(0, Math.min(1, (state.cargoCount || 0) / maxBins));
}

function getDieselTorqueNm(rpm) {
    if (rpm <= 700) return 760;
    if (rpm < 1150) return 760 + ((rpm - 700) / 450) * 400;     // 760 -> 1160 N·m
    if (rpm <= 1700) return 1160;                               // Flat heavy diesel peak
    if (rpm <= 2050) return 1160 - ((rpm - 1700) / 350) * 240;  // 1160 -> 920 N·m
    return 860;
}

// Exact Ackermann Front Steering Geometry (+angle = LEFT turn; FL is +X inner on left, FR is -X inner on right)
const _ackOut = { fl: 0, fr: 0 };
function computeAckermannAngles(centerAngle, wheelbase, trackW, out) {
    const res = out || _ackOut;
    const absA = Math.abs(centerAngle);
    if (absA < 0.001) {
        res.fl = 0;
        res.fr = 0;
        return res;
    }
    const L = Math.max(2.0, wheelbase || 3.60);
    const halfW = Math.max(0.6, (trackW || 2.12) * 0.5);
    const turnR = L / Math.tan(absA);
    const rIn = Math.max(0.55, turnR - halfW);
    const rOut = turnR + halfW;
    const angIn = Math.min(0.68, Math.atan(L / rIn));
    const angOut = Math.atan(L / rOut);
    if (centerAngle > 0) {
        res.fl = angIn;
        res.fr = angOut;
    } else {
        res.fl = -angOut;
        res.fr = -angIn;
    }
    return res;
}

function stepVehicleDynamicsFixed(dt, elapsed) {
    // Save previous resolved pose for silky 144Hz visual & camera interpolation
    if (!vehicle.prevPos) vehicle.prevPos = vehicle.pos.clone();
    vehicle.prevPos.copy(vehicle.pos);
    vehicle.prevHeading = vehicle.heading;
    vehicle.prevHeave = (vehicle.susp && vehicle.susp.heave) || 0;
    vehicle.prevRoll = vehicle.roll || 0;
    vehicle.prevPitch = vehicle.pitch || 0;
    vehicle.prevCabShakeY = vehicle.cabShakeY || 0;
    vehicle.prevCabShakeRoll = vehicle.cabShakeRoll || 0;
    if (!vehicle.wheelOff) vehicle.wheelOff = [0, 0, 0, 0];
    if (!vehicle.prevWheelOff) vehicle.prevWheelOff = [0, 0, 0, 0];
    for (let i = 0; i < 4; i++) vehicle.prevWheelOff[i] = vehicle.wheelOff[i];

    const isRain = (state.rainIntensity || 0) > 0.05 || (state.groundWetness || 0) > 0.15;
    const isSnow = (state.snowCover || 0) > 0.05 || (state.snowIntensity || 0) > 0.08;
    const surf = sampleSurfaceAndHeight(vehicle.pos.x, vehicle.pos.z, state.weather || 0, _physCenterSurfOut).surface;
    const longGrip = surf ? surf.longitudinalGrip : 1.0;
    const latGrip = surf ? surf.lateralGrip : 1.0;

    // 1. Dynamic Empty/Loaded Mass (ALB load-sensing brake & rear-axle traction weight)
    const loadFrac = getCargoLoadFraction();
    vehicle.mass = MASS_EMPTY_KG + loadFrac * (MASS_FULL_KG - MASS_EMPTY_KG);
    const effAccelMass = MASS_EMPTY_KG * (1.0 + loadFrac * 0.24);
    const effBrakeMass = MASS_EMPTY_KG * (1.0 + loadFrac * 0.18);
    const effRollMass = MASS_EMPTY_KG * (1.0 + loadFrac * 0.28);
    const loadRollMult = 1.0 + loadFrac * 0.22;

    // 2. Heavy Truck Hydraulic Steering with Speed-Sensitive Caster Self-Centering
    const absSpd = Math.abs(vehicle.speed);
    const targetSteer = input.steerAmount;
    const maxSteer = 0.54 * (state.steerSensitivity || 1.0);
    const speedSteerFactor = 1.0 / (1.0 + Math.pow(absSpd / 11.8, 1.55));
    const turningIn = targetSteer !== 0;
    const rollingAssist = Math.min(1.0, absSpd / 2.2);
    const baseRate = turningIn
        ? (2.9 + rollingAssist * (isSnow ? 1.5 : 2.3) - Math.min(1.4, absSpd * 0.09))
        : (1.45 + Math.min(4.6, absSpd * 0.42));
    vehicle.steerAngle += (targetSteer * maxSteer * speedSteerFactor - vehicle.steerAngle) * Math.min(1, dt * Math.max(1.2, baseRate));

    // 3. Automatic D / R Intent, Progressive Air-Brake & Reverse Guard
    let wantThrottle = 0;
    let wantBrake = 0;
    const gasIn = input.gasAmount, brakeIn = input.brakeAmount;      // 0..1 (klavyede 0 ya da 1)

    if (gasIn > 0 && brakeIn === 0) {
        vehicle.reverseHoldTimer = 0;
        if (vehicle.speed < -0.25) {
            wantBrake = gasIn;
        } else {
            if (vehicle.gear !== 'D') {
                vehicle.gear = 'D';
                vehicle.gearIndex = 1;
                vehicle.gearLabel = 'D1';
                if (absSpd < 0.35) audio.playGearShift();
            }
            wantThrottle = gasIn;
        }
    } else if (brakeIn > 0 && gasIn === 0) {
        if (vehicle.speed > 0.25) {
            wantBrake = brakeIn;
            vehicle.reverseHoldTimer = 0;
        } else {
            if (vehicle.gear === 'R' || absSpd < 0.05) {
                vehicle.reverseHoldTimer = (vehicle.reverseHoldTimer || 0) + dt;
                if (vehicle.gear === 'R' || vehicle.reverseHoldTimer >= 0.22) {
                    if (vehicle.gear !== 'R') {
                        vehicle.gear = 'R';
                        vehicle.gearIndex = -1;
                        vehicle.gearLabel = 'R';
                        audio.playGearShift();
                    }
                    wantThrottle = brakeIn;
                } else {
                    wantBrake = brakeIn;
                }
            } else {
                wantBrake = brakeIn;
            }
        }
    } else if (gasIn > 0 && brakeIn > 0) {
        vehicle.reverseHoldTimer = 0;
        if (absSpd > 0.08) wantBrake = brakeIn;
        else vehicle.speed = 0;
    } else {
        vehicle.reverseHoldTimer = 0;
    }

    const thRate = wantThrottle > (vehicle.throttle || 0) ? 5.2 : 7.5;
    vehicle.throttle = (vehicle.throttle || 0) + (wantThrottle - (vehicle.throttle || 0)) * Math.min(1, dt * thRate);
    const brRate = wantBrake > (vehicle.brakePressure || 0) ? 4.4 : 8.5;
    vehicle.brakePressure = (vehicle.brakePressure || 0) + (wantBrake - (vehicle.brakePressure || 0)) * Math.min(1, dt * brRate);

    // 4. 6-Speed Automatic Gearbox Shift Logic (with Hysteresis & 0.14s Torque Dip)
    if (vehicle.shiftDipTimer > 0) vehicle.shiftDipTimer = Math.max(0, vehicle.shiftDipTimer - dt);
    if (vehicle.shiftCooldown > 0) vehicle.shiftCooldown = Math.max(0, vehicle.shiftCooldown - dt);

    const kmhNow = absSpd * 3.6;
    if (vehicle.gear === 'D') {
        if (vehicle.gearIndex < 1 || vehicle.gearIndex > 6) vehicle.gearIndex = 1;
        if (vehicle.shiftCooldown <= 0) {
            const g = vehicle.gearIndex;
            if (g < 6 && kmhNow >= GEAR_UP_KMH[g] && wantThrottle > 0.15) {
                vehicle.gearIndex = g + 1;
                vehicle.shiftDipTimer = 0.14;
                vehicle.shiftCooldown = 0.48;
                if (typeof audio.playAutoShiftTick === 'function') audio.playAutoShiftTick(true);
            } else if (g > 1 && kmhNow <= GEAR_DN_KMH[g]) {
                vehicle.gearIndex = g - 1;
                vehicle.shiftDipTimer = 0.09;
                vehicle.shiftCooldown = 0.38;
                if (typeof audio.playAutoShiftTick === 'function') audio.playAutoShiftTick(false);
            }
        }
        vehicle.gearLabel = 'D' + vehicle.gearIndex;
    } else {
        vehicle.gearIndex = -1;
        vehicle.gearLabel = 'R';
    }

    // 5. Step 3 Demand-Driven Wheelspin (D1-D3 Torque vs Snow Traction + Slippery Launch)
    const shiftCutNow = vehicle.shiftDipTimer > 0 ? 0.08 : 1.0;
    const torquePreview = getDieselTorqueNm(vehicle.rpm || 700);
    const gearRatioNow = vehicle.gear === 'R' ? 4.40 : (GEAR_RATIOS[vehicle.gearIndex] || 5.0);
    let govScale = 1.0;
    if (vehicle.gear === 'D' && vehicle.speed > vehicle.maxFwdSpeed - 1.2) {
        govScale = Math.max(0, (vehicle.maxFwdSpeed - vehicle.speed) / 1.2);
    } else if (vehicle.gear === 'R' && -vehicle.speed > vehicle.maxRevSpeed - 0.8) {
        govScale = Math.max(0, (vehicle.maxRevSpeed + vehicle.speed) / 0.8);
    }
    const rawWheelForce = (!state.isRefueling && vehicle.throttle > 0.01)
        ? (torquePreview * gearRatioNow * DRIVELINE_K * vehicle.throttle * shiftCutNow * govScale)
        : 0;
    // Rear-axle cargo weight aids traction so loaded truck NEVER gets stuck in deep snow!
    const maxTractionForce = (MASS_EMPTY_KG * (1.0 + loadFrac * 0.40)) * 9.81 * 0.52 * longGrip;

    let targetSpin = 0;
    if (isSnow && longGrip < 0.70 && vehicle.throttle > 0.20 && !state.isRefueling) {
        // Real traction oversaturation across D1, D2, D3 + slippery low-speed throttle breakaway
        const excessRatio = maxTractionForce > 1 ? Math.max(0, (rawWheelForce - maxTractionForce * 0.78) / maxTractionForce) : 0;
        const lowSpdSlip = kmhNow < 36.0 ? (1.0 - kmhNow / 36.0) * Math.max(0, (0.68 - longGrip) / 0.36) * 0.65 : 0;
        targetSpin = Math.min(1.0, (excessRatio * 0.92 + lowSpdSlip) * vehicle.throttle);
    }
    const spinRate = targetSpin > (vehicle.wheelspin || 0) ? 5.2 : 5.6;
    vehicle.wheelspin = (vehicle.wheelspin || 0) + (targetSpin - (vehicle.wheelspin || 0)) * Math.min(1, dt * spinRate);
    if (vehicle.wheelspin < 0.005) vehicle.wheelspin = 0;

    // 6. Realistic Diesel Engine RPM Calculation (Synced with Physics, Wheelspin Flare & Calm 2050 RPM Cap)
    let targetRpm = 700;
    if (vehicle.gear === 'D') {
        const band = GEAR_RPM_BANDS[vehicle.gearIndex] || GEAR_RPM_BANDS[1];
        const span = Math.max(1.0, band.maxK - band.minK);
        const frac = Math.max(-0.25, Math.min(1.08, (kmhNow - band.minK) / span));
        targetRpm = band.rMin + frac * (band.rMax - band.rMin);
        if (vehicle.gearIndex === 1 && kmhNow < 5.0) {
            targetRpm += (1.0 - kmhNow / 5.0) * 280 * vehicle.throttle;
        }
    } else {
        const revFrac = Math.min(1.0, kmhNow / 15.0);
        targetRpm = 700 + revFrac * 1050 + (1.0 - revFrac) * 240 * vehicle.throttle;
    }
    if (vehicle.wheelspin > 0.04) {
        targetRpm += vehicle.wheelspin * 285;
    }
    if (vehicle.shiftDipTimer > 0) {
        targetRpm = Math.max(780, targetRpm - 140);
    }
    targetRpm = Math.max(680, Math.min(2050, targetRpm));
    const rpmFollow = vehicle.shiftDipTimer > 0 ? 13.0 : (targetRpm > (vehicle.rpm || 700) ? 7.5 : 5.5);
    vehicle.rpm = (vehicle.rpm || 700) + (targetRpm - (vehicle.rpm || 700)) * Math.min(1, dt * rpmFollow);
    vehicle.rpmNorm = Math.max(0, Math.min(1, (vehicle.rpm - 680) / (2050 - 680)));

    // 7. Longitudinal Forces: Step 3 Calibrated Snow Plowing Drag, Wheelspin Loss & ABS Air Brake
    // Dry asphalt stays 100% unchanged; snowy road tops ~48-50 km/h (0-30 ~7s); deep snow off-road ~33-35 km/h!
    const prevSpeed = vehicle.speed;
    let netAccel = 0;

    let driveForce = 0;
    if (rawWheelForce > 0.01) {
        const spinLoss = 1.0 - vehicle.wheelspin * 0.38;
        driveForce = Math.min(rawWheelForce, maxTractionForce) * spinLoss * (vehicle.gear === 'R' ? -1 : 1);
        if (state.activeVehicle === 'bus' && vehicle.throttle > 0.01) driveForce *= 0.80;
    }

    const rollCoeff = surf ? surf.rollingResistance : 0.014;
    const rollForce = rollCoeff * effRollMass * 9.81;
    const aeroForce = 3.98 * vehicle.speed * vehicle.speed;
    const isSlushRoad = isSnow && surf && surf.id === 'asphalt_slush';
    const isPackedSnow = isSnow && surf && surf.id === 'snow_packed';
    const isDeepOffroadSnow = isSnow && surf && surf.id === 'snow_deep_offroad';

    let snowPlowDrag = 0;
    if (isDeepOffroadSnow) {
        snowPlowDrag = 46.0 * vehicle.speed * vehicle.speed;
        const offRoadCapMs = (35.0 - loadFrac * 5.0) / 3.6;
        if (absSpd > offRoadCapMs - 1.2) {
            snowPlowDrag += Math.max(0, absSpd - (offRoadCapMs - 1.2)) * 5800;
        }
    } else if (isPackedSnow) {
        snowPlowDrag = 32.0 * vehicle.speed * vehicle.speed;
    } else if (isSlushRoad) {
        // Noticeable slush displacement resistance on snowy city avenues (~48-50 km/h empty, ~43-45 km/h loaded)
        snowPlowDrag = 22.0 * vehicle.speed * vehicle.speed;
    }
    const engineBrakeForce = (wantThrottle < 0.05 && wantBrake < 0.05 && absSpd > 0.25) ? 2450 : 0;
    const snowBankDrag = updateInteractiveSnowBanks(dt, elapsed);
    const resistForce = rollForce + aeroForce + snowPlowDrag + snowBankDrag + engineBrakeForce;

    // Extended Snow Air-Brake + Pneumatic ABS Pulse Modulation (~2.0x-2.4x dry stopping distance in snow!)
    const brakeMult = surf ? surf.brakeMultiplier : 1.0;
    const winterBrakeTrim = isSnow ? 0.86 : 1.0;
    let absMod = 1.0;
    if (isSnow && wantBrake > 0.35 && absSpd > 2.2) {
        vehicle.absActive = true;
        vehicle.absPhase = ((vehicle.absPhase || 0) + dt * 36.0) % (Math.PI * 2);
        absMod = 0.85 + 0.19 * Math.sin(vehicle.absPhase);
    } else {
        vehicle.absActive = false;
    }
    const hFrontPrev = 0.5 * (vehicle.susp.groundY[0] + vehicle.susp.groundY[1]);
    const hRearPrev  = 0.5 * (vehicle.susp.groundY[2] + vehicle.susp.groundY[3]);
    const slopeSin = Math.max(-0.18, Math.min(0.18, (hFrontPrev - hRearPrev) / Math.max(2.4, (vehicle.kinematics && vehicle.kinematics.wheelbase) || 3.6)));
    const slopeForce = (state.childMode || Math.abs(slopeSin) < 0.015) ? 0 : (-effRollMass * 9.81 * slopeSin * 1.15);

    const maxAirBrakeForce = 50900 * brakeMult * winterBrakeTrim * absMod * vehicle.brakePressure;

    if (wantBrake > 0.01 && absSpd > 0.02) {
        const effResistBrake = isSnow ? Math.min(resistForce, 6400) : resistForce;
        const decelMag = (maxAirBrakeForce + effResistBrake) / effBrakeMass;
        const dv = Math.min(absSpd, decelMag * dt);
        vehicle.speed -= Math.sign(vehicle.speed) * dv;
        netAccel = -Math.sign(prevSpeed || 1) * (dv / Math.max(0.001, dt));
    } else {
        let totalForce = driveForce + slopeForce;
        if (absSpd > 0.02) {
            totalForce -= Math.sign(vehicle.speed) * resistForce;
        } else if (Math.abs(totalForce) <= rollForce * 0.55) {
            totalForce = 0;
            vehicle.speed = 0;
        }
        netAccel = totalForce / effAccelMass;
        const nextSpeed = vehicle.speed + netAccel * dt;
        if (wantThrottle < 0.05 && Math.sign(nextSpeed) !== Math.sign(vehicle.speed) && prevSpeed !== 0) {
            vehicle.speed = 0;
            netAccel = 0;
        } else {
            vehicle.speed = nextSpeed;
        }
    }

    if (wantBrake > 0.3 && Math.abs(prevSpeed) > 1.7 && Math.abs(vehicle.speed) < 0.08) {
        vehicle.speed = 0;
        vehicle.joltPitch += Math.sign(prevSpeed) * 0.018;
        if (typeof audio.playAirBrake === 'function') audio.playAirBrake();
    }

    if (Math.abs(vehicle.speed) < 0.02 && wantThrottle < 0.05) vehicle.speed = 0;
    vehicle.speed = Math.max(-vehicle.maxRevSpeed, Math.min(vehicle.maxFwdSpeed, vehicle.speed));
    vehicle.lastAccel = netAccel;

    // 8. Fuel Consumption & Attendant-Driven Refueling at AKARYAKIT Station
    if (state.isRefueling) {
        vehicle.speed = 0;
        vehicle.rpm = 700;
        vehicle.rpmNorm = 0;
        vehicle.wheelspin = 0;
        vehicle.absActive = false;
        const attReady = (typeof fuelAttendant === 'undefined' || !fuelAttendant || fuelAttendant.phase === 'fueling');
        if (typeof FUEL_STATION_POS !== 'undefined' && vehicle.pos.distanceTo(FUEL_STATION_POS) < 16.0) {
            if (attReady) {
                state.fuel = Math.min(100, state.fuel + dt * 9.2);
                if (Math.random() < dt * 2.2 && typeof audio.playFuelPump === 'function') audio.playFuelPump();
                const st = document.getElementById('status-msg');
                if (st) st.textContent = '⛽ Görevli yakıt dolduruyor... %' + Math.round(state.fuel);
                if (state.fuel >= 100) stopRefuel();   // tabanca cikinca isRefueling biter (js/fuel-station.js)
            }
        } else {
            state.isRefueling = false;
        }
    } else if (state.childMode) {
        state.fuel = 100;
    } else if (typeof state.fuel === 'number') {
        const burn = Math.abs(vehicle.speed) > 0.3
            ? (0.14 + Math.abs(vehicle.speed) * 0.022 * (1.0 + loadFrac * 0.15))
            : 0.008;
        state.fuel = Math.max(0, state.fuel - burn * dt);
        if (state.fuel <= 0.1) {
            if (vehicle.speed > 3.2) vehicle.speed = 3.2;
            if (vehicle.speed < -2.4) vehicle.speed = -2.4;
        }
    }

    if (state.turnSignal !== 0) {
        const absS = Math.abs(vehicle.steerAngle);
        if (absS > 0.24) updateVehiclePhysics._sigTurned = true;
        else if (updateVehiclePhysics._sigTurned && absS < 0.06) {
            state.turnSignal = 0;
            updateVehiclePhysics._sigTurned = false;
            if (typeof updateDockUI === 'function') updateDockUI();
        }
    } else {
        updateVehiclePhysics._sigTurned = false;
    }

    // 9. Phase C: True Rear-Axle Pivot Kinematics, Lateral Grip & Counter-Steerable Winter Drift + 2D SAT OBB
    const kin = vehicle.kinematics || { frontZ: 2.35, rearZ: -1.25, wheelbase: 3.60, frontTrack: 2.12, rearTrack: 1.96 };
    const wheelbase = kin.wheelbase || 3.60;
    const rearZ = (typeof kin.rearZ === 'number') ? kin.rearZ : -1.25;

    const slipDeficit = Math.max(0, 1.0 - latGrip); // dry: 0, wet: 0.16, slush: 0.44, snow_packed: 0.58, deep: 0.66
    const understeer = (isSnow && absSpd > 6.5)
        ? Math.min(0.28, slipDeficit * Math.abs(vehicle.steerAngle) * ((absSpd - 6.5) / 10.0))
        : 0;
    const effSteer = vehicle.steerAngle * (1.0 - understeer);
    const yawRate = (Math.abs(vehicle.speed) > 0.04) ? (vehicle.speed / wheelbase) * Math.tan(effSteer) : 0;

    let driftYawRate = 0;
    if (isSnow && (absSpd > 1.2 || vehicle.wheelspin > 0.20)) {
        const speedDriftGain = Math.min(1.45, Math.max(0.15, (absSpd - 3.0) / 7.5));
        const slipPush = yawRate * vehicle.speed * (0.42 + slipDeficit * 0.85) * speedDriftGain;
        vehicle.lateralSlip -= slipPush * dt;

        if (vehicle.wheelspin > 0.15 && absSpd > 0.35) {
            const wiggle = Math.sin(elapsed * 7.6) * vehicle.wheelspin * (0.62 + slipDeficit * 0.68);
            vehicle.lateralSlip += wiggle * dt;
        }

        const counterSteering = (Math.abs(vehicle.lateralSlip) > 0.35) && (Math.sign(vehicle.steerAngle) === Math.sign(vehicle.lateralSlip));
        const slipDecay = (1.15 + latGrip * 2.15) * (counterSteering ? 1.65 : 1.0);
        vehicle.lateralSlip *= Math.max(0, 1 - dt * slipDecay);
        vehicle.lateralSlip = Math.max(-5.2, Math.min(5.2, vehicle.lateralSlip));

        if (Math.abs(vehicle.lateralSlip) > 0.45 && absSpd > 2.2) {
            driftYawRate = Math.max(-0.55, Math.min(0.55, vehicle.lateralSlip * (0.042 + slipDeficit * 0.035))) * Math.sign(vehicle.speed);
        }
    } else {
        const dryDecay = isRain ? 8.0 : 12.5;
        vehicle.lateralSlip *= Math.max(0, 1 - dt * dryDecay);
        if (Math.abs(vehicle.lateralSlip) < 0.01) vehicle.lateralSlip = 0;
    }

    const totalYawRate = yawRate + driftYawRate;
    const totalSpeed = Math.hypot(vehicle.speed, vehicle.lateralSlip) + Math.abs(totalYawRate) * Math.abs(rearZ);
    const totalMove = totalSpeed * dt;
    const subSteps = Math.max(1, Math.ceil(totalMove / 0.15));
    const subDt = dt / subSteps;

    for (let s = 0; s < subSteps; s++) {
        const h0 = vehicle.heading;
        const dH = totalYawRate * subDt;
        const hMid = h0 + 0.5 * dH;
        const h1 = h0 + dH;

        // Pivot strictly around the Rear Axle center (rearZ < 0):
        // Rear tires track cleanly forward with ZERO opposite-side scrubbing; front tires pull along their exact heading!
        const rx0 = vehicle.pos.x + Math.sin(h0) * rearZ;
        const rz0 = vehicle.pos.z + Math.cos(h0) * rearZ;

        const midFwdX = Math.sin(hMid), midFwdZ = Math.cos(hMid);
        const midLeftX = Math.cos(hMid), midLeftZ = -Math.sin(hMid);
        const rx1 = rx0 + (midFwdX * vehicle.speed + midLeftX * vehicle.lateralSlip) * subDt;
        const rz1 = rz0 + (midFwdZ * vehicle.speed + midLeftZ * vehicle.lateralSlip) * subDt;

        const nextPx = rx1 - Math.sin(h1) * rearZ;
        const nextPz = rz1 - Math.cos(h1) * rearZ;

        vehicle.velX = (nextPx - vehicle.pos.x) / subDt;
        vehicle.velZ = (nextPz - vehicle.pos.z) / subDt;
        vehicle.heading = h1;
        vehicle.pos.x = nextPx;
        vehicle.pos.z = nextPz;
        resolveTruckCollisionsSAT();
    }

    vehicle.joltRoll *= Math.max(0, 1 - dt * 7.5);
    vehicle.joltPitch *= Math.max(0, 1 - dt * 7.5);

    // 10. Phase 3: 4-Corner Independent Spring-Damper Suspension, Load Rear Sag & Cab Micro-Shake
    const susp = vehicle.susp;
    const sFwdX = Math.sin(vehicle.heading), sFwdZ = Math.cos(vehicle.heading);
    const sLeftX = Math.cos(vehicle.heading), sLeftZ = -Math.sin(vehicle.heading);
    let gSum = 0;
    let roughSum = 0;
    const nowSuspMs = performance.now();
    const wMode = state.weather || 0;

    for (let i = 0; i < 4; i++) {
        const ox = _CORNER_OFFSETS[i][0], oz = _CORNER_OFFSETS[i][1];
        const wx = vehicle.pos.x + sLeftX * ox + sFwdX * oz;
        const wz = vehicle.pos.z + sLeftZ * ox + sFwdZ * oz;
        sampleSurfaceAndHeight(wx, wz, wMode, _wheelSurfOut);
        const wSurf = _wheelSurfOut.surface || SURFACES.asphalt_dry;
        // Wheels settle naturally into soft snow/dirt by sinkDepth (deeper when loaded!)
        const effGy = _wheelSurfOut.height - (wSurf.sinkDepth || 0) * (0.55 + loadFrac * 0.45);
        susp.groundY[i] = effGy;
        gSum += effGy;
        roughSum += (wSurf.bumpRoughness || 0.004);
    }
    const avgG = gSum * 0.25;
    const avgRough = roughSum * 0.25;

    // Axle-differentiated stiffness/damping: Front (48 / 10.8), Heavy Load-Bearing Rear (56 / 12.2)
    const spdFracSusp = Math.min(1, absSpd / 9.0);
    const absBrakePulse = vehicle.absActive ? Math.sin(vehicle.absPhase) * 0.006 : 0;
    const longShift = -Math.max(-6.5, Math.min(4.5, netAccel)) * 0.0068 * (1.0 + loadFrac * 0.15) + absBrakePulse;
    const latShift = (-(vehicle.steerAngle * spdFracSusp * 0.055) + (vehicle.lateralSlip || 0) * 0.011) * loadRollMult;
    const rearLoadSag = -0.045 * loadFrac; // Full hopper visibly settles rear axle up to 4.5 cm!
    const rippleAmp = (0.0028 + avgRough * 0.38) * Math.min(1, absSpd / 7.5);

    // Per-wheel curb step impulse (smooth weighty front-then-rear axle climb, zero snagging!)
    let bumpedThisFrame = false;
    for (let i = 0; i < 4; i++) {
        const dg = susp.groundY[i] - susp.prevGroundY[i];
        if (Math.abs(dg) > 0.055 && state.curbBumpEnabled !== false && absSpd > 0.35) {
            susp.vel[i] += Math.max(-0.92, Math.min(0.92, dg * 2.75));
            bumpedThisFrame = true;
        }
        if (!bumpedThisFrame && absSpd > 6.2 && Math.abs(susp.vel[i]) > 0.52) {
            bumpedThisFrame = true;
        }
        susp.prevGroundY[i] = susp.groundY[i];
    }
    if (bumpedThisFrame && nowSuspMs - susp.lastBumpMs > 180) {
        susp.lastBumpMs = nowSuspMs;
        if (typeof audio.playImpact === 'function') audio.playImpact(0.24);
        PadControl.rumble(0.22, 90);
    }

    const sDt = dt * 0.5;
    for (let step = 0; step < 2; step++) {
        for (let i = 0; i < 4; i++) {
            const isRear = i >= 2;
            const kSpr = isRear ? 56.0 : 48.0;
            const cDmp = isRear ? 12.2 : 10.8;
            const ripple = Math.sin(elapsed * (11.5 + i * 1.1) + i * 1.7) * rippleAmp;
            const tComp = (susp.groundY[i] - avgG) * 0.72
                + (isRear ? rearLoadSag : 0.0)
                + (isRear ? longShift : -longShift)
                + (i % 2 === 0 ? -latShift : latShift)
                + ripple;
            const acc = kSpr * (tComp - susp.comp[i]) - cDmp * susp.vel[i];
            susp.vel[i] += acc * sDt;
            susp.comp[i] += susp.vel[i] * sDt;
            if (susp.comp[i] < -0.19) { susp.comp[i] = -0.19; susp.vel[i] = 0; }
            else if (susp.comp[i] > 0.21) { susp.comp[i] = 0.21; susp.vel[i] = 0; }
        }
    }

    vehicle.pos.y += (avgG - vehicle.pos.y) * Math.min(1, dt * 15.0);

    // Individual visual wheel vertical offsets (interpolated at 144Hz in updateVehiclePhysics!)
    for (let i = 0; i < 4; i++) {
        vehicle.wheelOff[i] = Math.max(-0.20, Math.min(0.22, (susp.groundY[i] - vehicle.pos.y) + susp.comp[i] * 0.24));
    }

    const hFL = susp.groundY[0] + susp.comp[0];
    const hFR = susp.groundY[1] + susp.comp[1];
    const hRL = susp.groundY[2] + susp.comp[2];
    const hRR = susp.groundY[3] + susp.comp[3];
    susp.heave = Math.max(-0.11, Math.min(0.13, 0.25 * (susp.comp[0] + susp.comp[1] + susp.comp[2] + susp.comp[3])));

    const hL = 0.5 * (hFL + hRL), hR = 0.5 * (hFR + hRR);
    const hFront = 0.5 * (hFL + hFR), hRear = 0.5 * (hRL + hRR);
    vehicle.roll = Math.max(-0.17, Math.min(0.17, ((hL - hR) / 2.04) * 0.92));
    vehicle.pitch = Math.max(-0.12, Math.min(0.12, ((hRear - hFront) / 3.60) * 0.92));

    // Mobile-safe tactile cab/camera micro-shake (strictly clamped <= +-0.012m Y, +-0.004 rad roll!)
    const velEnergy = 0.25 * (Math.abs(susp.vel[0]) + Math.abs(susp.vel[1]) + Math.abs(susp.vel[2]) + Math.abs(susp.vel[3]));
    const speedRoughDrive = Math.min(1.0, absSpd / 10.0) * (avgRough / 0.024);
    const absJitter = vehicle.absActive ? Math.sin(vehicle.absPhase) * 0.0032 : 0;
    const rawShakeY = Math.sin(elapsed * 19.0) * (0.0022 * speedRoughDrive + Math.min(0.006, velEnergy * 0.014)) + absJitter;
    const rawShakeR = Math.cos(elapsed * 15.2) * (0.0010 * speedRoughDrive + Math.min(0.0024, velEnergy * 0.005));
    const targetShakeY = Math.max(-0.012, Math.min(0.012, rawShakeY));
    const targetShakeR = Math.max(-0.004, Math.min(0.004, rawShakeR));
    vehicle.cabShakeY += (targetShakeY - vehicle.cabShakeY) * Math.min(1, dt * 16.0);
    vehicle.cabShakeRoll += (targetShakeR - vehicle.cabShakeRoll) * Math.min(1, dt * 16.0);

    // 11. Kasis gecisi, demiryolu (z=-48) cift aks "tak-tuk" ve koltuk yaylanmasi
    const frontAxZ = vehicle.pos.z + sFwdZ * ((kin && kin.frontZ) || 2.35);
    const rearAxZ  = vehicle.pos.z + sFwdZ * ((kin && kin.rearZ) || -1.25);
    if (Math.abs(vehicle.pos.x) <= 104 && absSpd > 0.8) {
        const crossedFront = (vehicle.prevAxleFrontZ - RAIL_Z) * (frontAxZ - RAIL_Z) <= 0 && Math.abs(vehicle.prevAxleFrontZ - frontAxZ) < 3.0;
        const crossedRear  = (vehicle.prevAxleRearZ - RAIL_Z) * (rearAxZ - RAIL_Z) <= 0 && Math.abs(vehicle.prevAxleRearZ - rearAxZ) < 3.0;
        if (crossedFront || crossedRear) {
            if (typeof audio.playRailClack === 'function') audio.playRailClack(kmhNow);
            vehicle.seatBounceVel += Math.min(0.45, 0.14 + absSpd * 0.025);
        }
    }
    vehicle.prevAxleFrontZ = frontAxZ;
    vehicle.prevAxleRearZ = rearAxZ;

    // Kasis darbesi -> kokpit yaylanmasi + kasis sesi
    const fBump = Math.max(
        sampleSpeedBumpHeight(vehicle.pos.x + sLeftX * 1.0 + sFwdX * 2.35, vehicle.pos.z + sLeftZ * 1.0 + sFwdZ * 2.35),
        sampleSpeedBumpHeight(vehicle.pos.x - sLeftX * 1.0 + sFwdX * 2.35, vehicle.pos.z - sLeftZ * 1.0 + sFwdZ * 2.35)
    );
    if (fBump > 0.075 && absSpd > 1.2 && nowSuspMs - (vehicle.lastBumpThumpMs || 0) > 380) {
        vehicle.lastBumpThumpMs = nowSuspMs;
        if (typeof audio.playSpeedBumpThump === 'function') audio.playSpeedBumpThump(kmhNow);
        vehicle.seatBounceVel += Math.min(0.85, 0.22 + absSpd * 0.055);
    }

    // Dikey koltuk/kabin yaylanma (spring-damper)
    const sbAcc = -72.0 * vehicle.seatBounceY - 9.2 * vehicle.seatBounceVel;
    vehicle.seatBounceVel += sbAcc * dt;
    vehicle.seatBounceY = Math.max(-0.08, Math.min(0.10, vehicle.seatBounceY + vehicle.seatBounceVel * dt));

    // Kabin susu (Nazar Boncugu) 2D sarkac fizigi
    const latG = Math.max(-6, Math.min(6, yawRate * vehicle.speed));
    const longG = Math.max(-6, Math.min(6, netAccel));
    const tRoll = -latG * 0.095 - vehicle.roll * 0.6;
    const tPitch = longG * 0.075 + vehicle.seatBounceVel * 0.28;
    vehicle.charmRollVel += (26.0 * (tRoll - vehicle.charmRoll) - 3.6 * vehicle.charmRollVel) * dt;
    vehicle.charmPitchVel += (26.0 * (tPitch - vehicle.charmPitch) - 3.6 * vehicle.charmPitchVel) * dt;
    vehicle.charmRoll = Math.max(-0.55, Math.min(0.55, vehicle.charmRoll + vehicle.charmRollVel * dt));
    vehicle.charmPitch = Math.max(-0.48, Math.min(0.48, vehicle.charmPitch + vehicle.charmPitchVel * dt));
}

let lastExhaustMs = 0;
function syncVehicleWeatherMatrices() {
    if (typeof winterShaderUniforms === 'undefined') return;
    if (typeof truckRoot !== 'undefined' && truckRoot && typeof truckSuspensionGroup !== 'undefined' && truckSuspensionGroup) {
        truckRoot.updateMatrixWorld(true);
        winterShaderUniforms.uGarbageInvMat.value.copy(truckSuspensionGroup.matrixWorld).invert();
    }
    if (typeof sweeperWorldRoot !== 'undefined' && sweeperWorldRoot && typeof sweeperWorldSusp !== 'undefined' && sweeperWorldSusp) {
        sweeperWorldRoot.updateMatrixWorld(true);
        winterShaderUniforms.uSweeperInvMat.value.copy(sweeperWorldSusp.matrixWorld).invert();
    }
    if (plowWorldRoot && plowWorldSusp) {
        plowWorldRoot.updateMatrixWorld(true);
        winterShaderUniforms.uPlowInvMat.value.copy(plowWorldSusp.matrixWorld).invert();
    }
    const extras = [[busWorldRoot, busWorldSusp, winterShaderUniforms.uBusInvMat], [asphaltWorldRoot, asphaltWorldSusp, winterShaderUniforms.uAsphaltInvMat], [bucketWorldRoot, bucketWorldSusp, winterShaderUniforms.uBucketInvMat],
        [fireWorldRoot, fireWorldSusp, winterShaderUniforms.uFireInvMat], [towWorldRoot, towWorldSusp, winterShaderUniforms.uTowInvMat]];
    for (let i = 0; i < extras.length; i++) {
        const [er, es, u] = extras[i];
        if (!er || !es || !er.visible) continue;
        er.updateMatrixWorld(true);
        u.value.copy(es.matrixWorld).invert();
    }
    winterShaderUniforms.uSnowCoat.value = vehicle.snowCoat || 0;
    winterShaderUniforms.uSlushCoat.value = vehicle.slushCoat || 0;
    winterShaderUniforms.uMudCoat.value = vehicle.mudCoat || 0;
    winterShaderUniforms.uWetness.value = vehicle.wetness || 0;
    winterShaderUniforms.uSnowAccum.value = vehicle.snowCoat || 0;
    winterShaderUniforms.uDirtLevel.value = Math.max(vehicle.slushCoat || 0, vehicle.mudCoat || 0);
}

function updateVehiclePhysics(dt, elapsed) {
    const clampedDt = Math.min(0.05, Math.max(0, dt));

    if (state.isAnimating) {
        vehicle.speed *= 0.78;
        vehicle.lateralSlip *= 0.75;
        vehicle.wheelspin = 0;
        vehicle.absActive = false;
        vehicle.cabShakeY *= 0.85;
        vehicle.cabShakeRoll *= 0.85;
        vehicle.renderCabShakeY = vehicle.cabShakeY;
        vehicle.renderCabShakeRoll = vehicle.cabShakeRoll;
        if (Math.abs(vehicle.speed) < 0.2) vehicle.speed = 0;
        if (vehicle.prevPos) vehicle.prevPos.copy(vehicle.pos);
        if (vehicle.renderPos) vehicle.renderPos.copy(vehicle.pos);
        vehicle.prevHeading = vehicle.heading;
        vehicle.renderHeading = vehicle.heading;
        vehicle.rpm = 700 + (audio.smoothPtoLoad || 0) * 520;
        vehicle.rpmNorm = Math.max(0, Math.min(1, (vehicle.rpm - 680) / (2050 - 680)));
        const animKmh = Math.abs(vehicle.speed) * 3.6;
        audio.updateEngine(animKmh, false, false, undefined, {
            gearIndex: vehicle.gearIndex || 1,
            rpmNorm: vehicle.rpmNorm,
            shiftDip: false,
            inCockpit: state.cameraMode === 3
        });
        if ((state.snowIntensity || 0) > 0.02) {
            vehicle.snowCoat = Math.min(1.0, (vehicle.snowCoat || 0) + 0.028 * state.snowIntensity * clampedDt);
            vehicle.wetness = Math.max(0.0, (vehicle.wetness || 0) - 0.12 * clampedDt);
        } else if ((state.rainIntensity || 0) > 0.02) {
            vehicle.wetness = Math.min(1.0, (vehicle.wetness || 0) + 0.14 * state.rainIntensity * clampedDt);
            vehicle.snowCoat = Math.max(0.0, (vehicle.snowCoat || 0) - 0.25 * state.rainIntensity * clampedDt);
            vehicle.slushCoat = Math.max(0.0, (vehicle.slushCoat || 0) - 0.18 * state.rainIntensity * clampedDt);
        } else if ((vehicle.snowCoat || 0) > 0) {
            vehicle.snowCoat = Math.max(0.0, vehicle.snowCoat - (state.seasonMeltingToSummer ? 0.14 : 0.008) * clampedDt);
        }
        vehicle.snowAccum = vehicle.snowCoat || 0;
        syncVehicleWeatherMatrices();
        if ((state.snowCover || 0) > 0.012 && typeof SnowField !== 'undefined' && SnowField.ready) {
            SnowField.flushDirty();
        }
        updateSnowSprayPool(clampedDt);
        if (typeof updateSpeedometer === 'function') updateSpeedometer(Math.round(animKmh), vehicle.rpmNorm);
        return;
    }

    // Teleport / vehicle-switch guard for visual & camera interpolation
    if (!vehicle.prevPos) vehicle.prevPos = vehicle.pos.clone();
    if (!vehicle.renderPos) vehicle.renderPos = vehicle.pos.clone();
    if (vehicle.prevPos.distanceToSquared(vehicle.pos) > 9.0) {
        vehicle.prevPos.copy(vehicle.pos);
        vehicle.prevHeading = vehicle.heading;
        vehicle.renderPos.copy(vehicle.pos);
        vehicle.renderHeading = vehicle.heading;
        vehicle.prevHeave = (vehicle.susp && vehicle.susp.heave) || 0;
        vehicle.prevRoll = vehicle.roll || 0;
        vehicle.prevPitch = vehicle.pitch || 0;
        vehicle.prevCabShakeY = vehicle.cabShakeY || 0;
        vehicle.prevCabShakeRoll = vehicle.cabShakeRoll || 0;
        if (vehicle.wheelOff && vehicle.prevWheelOff) {
            for (let i = 0; i < 4; i++) vehicle.prevWheelOff[i] = vehicle.wheelOff[i];
        }
        if (vehicle.prevWheelWorld) {
            for (let i = 0; i < vehicle.prevWheelWorld.length; i++) vehicle.prevWheelWorld[i].valid = false;
        }
    }

    // Fixed-Timestep Accumulator (FIXED_DT = 1/60s, maxFrameDt = 0.05s, max 4 sub-steps)
    vehicle.physicsAccum = Math.min(0.05, (vehicle.physicsAccum || 0) + clampedDt);
    let steps = 0;
    while (vehicle.physicsAccum >= FIXED_PHYSICS_DT && steps < 4) {
        stepVehicleDynamicsFixed(FIXED_PHYSICS_DT, elapsed);
        vehicle.physicsAccum -= FIXED_PHYSICS_DT;
        steps++;
    }

    // Unified 144Hz visual + camera + wheel + cab-shake interpolation (ZERO sawtooth jitter!)
    const alpha = Math.max(0, Math.min(1, vehicle.physicsAccum / FIXED_PHYSICS_DT));
    const susp = vehicle.susp;

    vehicle.renderPos.lerpVectors(vehicle.prevPos, vehicle.pos, alpha);
    let dh = vehicle.heading - vehicle.prevHeading;
    while (dh > Math.PI) dh -= Math.PI * 2;
    while (dh < -Math.PI) dh += Math.PI * 2;
    vehicle.renderHeading = vehicle.prevHeading + dh * alpha;

    const rHeave = (vehicle.prevHeave || 0) + ((susp.heave || 0) - (vehicle.prevHeave || 0)) * alpha;
    const rRoll  = (vehicle.prevRoll  || 0) + ((vehicle.roll  || 0) - (vehicle.prevRoll  || 0)) * alpha;
    const rPitch = (vehicle.prevPitch || 0) + ((vehicle.pitch || 0) - (vehicle.prevPitch || 0)) * alpha;
    vehicle.renderCabShakeY = (vehicle.prevCabShakeY || 0) + ((vehicle.cabShakeY || 0) - (vehicle.prevCabShakeY || 0)) * alpha;
    vehicle.renderCabShakeRoll = (vehicle.prevCabShakeRoll || 0) + ((vehicle.cabShakeRoll || 0) - (vehicle.prevCabShakeRoll || 0)) * alpha;

    const activeRoot = getActiveVehicleRoot();
    const activeSusp = getActiveVehicleSusp();
    if (activeRoot) {
        activeRoot.position.copy(vehicle.renderPos);
        activeRoot.rotation.y = vehicle.renderHeading;
    }
    // Sürekli dinamik yüzey birikimi: kar yağarken üstte birikir, karda sürünce çamurluk kirlenir, yağmur/erime yıkar
    const curSurf = sampleSurfaceAndHeight(vehicle.pos.x, vehicle.pos.z, state.weather || 0, _physCenterSurfOut).surface;
    const absKmhD = Math.abs(vehicle.speed) * 3.6;
    const rI = state.rainIntensity || 0;
    const sI = state.snowIntensity || 0;
    const sC = state.snowCover || 0;
    const gW = state.groundWetness || 0;

    if (sI > 0.02) {
        let sCoat = vehicle.snowCoat || 0;
        if (absKmhD < 30.0) {
            const slowBias = 1.0 - (absKmhD / 30.0) * 0.42;
            sCoat = Math.min(1.0, sCoat + 0.030 * sI * slowBias * clampedDt);
        } else if (sCoat > 0.42) {
            const windShed = Math.min(1.0, (absKmhD - 30.0) / 26.0) * 0.015;
            sCoat = Math.max(0.42, sCoat - windShed * clampedDt);
        }
        vehicle.snowCoat = sCoat;
    } else if ((vehicle.snowCoat || 0) > 0) {
        const meltRate = rI > 0.05 ? (0.26 * rI) : (state.seasonMeltingToSummer ? 0.14 : 0.008);
        vehicle.snowCoat = Math.max(0.0, vehicle.snowCoat - meltRate * clampedDt);
    }

    if (sC > 0.06 && (absKmhD > 1.0 || (vehicle.wheelspin || 0) > 0.05 || Math.abs(vehicle.lateralSlip || 0) > 0.20)) {
        const deepMult = (curSurf && curSurf.id === 'snow_deep_offroad') ? 1.55 : 1.0;
        const slushGain = (((absKmhD / 28.0) * 0.042 * deepMult)
            + (vehicle.wheelspin || 0) * 0.055
            + Math.abs(vehicle.lateralSlip || 0) * 0.018) * Math.min(1.0, sC * 1.5);
        vehicle.slushCoat = Math.min(1.0, (vehicle.slushCoat || 0) + slushGain * clampedDt);
        vehicle.mudCoat = Math.max(0.0, (vehicle.mudCoat || 0) - 0.025 * clampedDt);
    } else if (rI > 0.05 || state.seasonMeltingToSummer) {
        vehicle.slushCoat = Math.max(0.0, (vehicle.slushCoat || 0) - (rI > 0.05 ? 0.18 * rI : 0.14) * clampedDt);
    } else if (sC <= 0.01) {
        vehicle.slushCoat = Math.max(0.0, (vehicle.slushCoat || 0) - 0.05 * clampedDt);
    }

    if (rI > 0.02 || gW > 0.25) {
        const wantWet = Math.max(rI, gW * 0.65);
        vehicle.wetness = (vehicle.wetness || 0) + (wantWet - (vehicle.wetness || 0)) * Math.min(1, clampedDt * 0.35);
    } else {
        vehicle.wetness = Math.max(0.0, (vehicle.wetness || 0) - 0.09 * clampedDt);
    }

    if (curSurf && curSurf.id === 'grass_dirt' && absKmhD > 3.0 && sC < 0.15) {
        const mudRate = rI > 0.05 ? ((absKmhD / 30.0) * 0.035) : ((absKmhD / 42.0) * 0.026);
        vehicle.mudCoat = Math.min(rI > 0.05 ? 0.95 : 0.75, (vehicle.mudCoat || 0) + mudRate * clampedDt);
    } else if (rI > 0.05) {
        vehicle.mudCoat = Math.max(0.0, (vehicle.mudCoat || 0) - (0.045 + absKmhD * 0.0025) * rI * clampedDt);
    }
    vehicle.snowAccum = vehicle.snowCoat || 0;
    vehicle.dirtLevel = Math.max(vehicle.slushCoat || 0, vehicle.mudCoat || 0);
    if (activeSusp) {
        activeSusp.position.y = rHeave;
        activeSusp.rotation.z = rRoll + vehicle.joltRoll;
        activeSusp.rotation.x = rPitch + vehicle.joltPitch;
    }
    syncVehicleWeatherMatrices();
    if (typeof suspWheelNodes !== 'undefined' && suspWheelNodes.length === 4) {
        for (let i = 0; i < 4; i++) {
            const wn = suspWheelNodes[i];
            if (wn && wn.userData && wn.userData.baseY !== undefined) {
                const wPrev = vehicle.prevWheelOff ? vehicle.prevWheelOff[i] : 0;
                const wCurr = vehicle.wheelOff ? vehicle.wheelOff[i] : 0;
                wn.position.y = wn.userData.baseY + wPrev + (wCurr - wPrev) * alpha;
            }
        }
    }
    if (typeof vehiclesState !== 'undefined') {
        const vs = vehiclesState[state.activeVehicle];
        if (vs) {
            vs.pos.copy(vehicle.pos);
            vs.heading = vehicle.heading;
            vs.fuel = state.fuel;
        }
    }

    // Phase C: True Ackermann front steering angles (inner wheel turns sharper than outer wheel!)
    const kinVis = vehicle.kinematics || { wheelbase: 3.60, frontTrack: 2.12, wheelRadii: [0.50, 0.50, 0.50, 0.50] };
    computeAckermannAngles(vehicle.steerAngle, kinVis.wheelbase, kinVis.frontTrack, _ackOut);
    vehicle.steerFL = _ackOut.fl;
    vehicle.steerFR = _ackOut.fr;

    if (steerPivotFL) steerPivotFL.rotation.y = vehicle.steerFL;
    if (steerPivotFR) steerPivotFR.rotation.y = vehicle.steerFR;
    updateSteeringVisuals(vehicle.steerAngle * 2.4);   // kokpit + dis direksiyon + surucu kollari (blender-vehicles.js)

    // True 1:1 Per-Wheel Ground-Distance Rolling Synchronization (real differential speed + zero road gliding!)
    const rFwdX = Math.sin(vehicle.renderHeading), rFwdZ = Math.cos(vehicle.renderHeading);
    const rLeftX = Math.cos(vehicle.renderHeading), rLeftZ = -Math.sin(vehicle.renderHeading);
    const rearSpinBoost = (vehicle.wheelspin > 0.05) ? (vehicle.gear === 'R' ? -1 : 1) * vehicle.wheelspin * 7.2 * clampedDt : 0;
    const absWheelMod = vehicle.absActive ? (0.70 + 0.30 * Math.sin(vehicle.absPhase || 0)) : 1.0;

    rollingWheels.forEach((w, idx) => {
        if (!w) return;
        const sign = (w.userData && w.userData.rollSign !== undefined) ? w.userData.rollSign : ((idx === 1 || idx === 3) ? -1 : 1);
        const radius = (w.userData && w.userData.radius)
            || (kinVis.wheelRadii && kinVis.wheelRadii[idx])
            || WHEEL_RADIUS_M;

        let rotStep = 0;
        if (idx < 4 && vehicle.prevWheelWorld && vehicle.prevWheelWorld[idx] && _CORNER_OFFSETS[idx]) {
            const ox = _CORNER_OFFSETS[idx][0], oz = _CORNER_OFFSETS[idx][1];
            const wx = vehicle.renderPos.x + rLeftX * ox + rFwdX * oz;
            const wz = vehicle.renderPos.z + rLeftZ * ox + rFwdZ * oz;
            const pw = vehicle.prevWheelWorld[idx];
            if (!pw.valid) {
                pw.x = wx; pw.z = wz; pw.valid = true;
            } else {
                const dx = wx - pw.x;
                const dz = wz - pw.z;
                pw.x = wx; pw.z = wz;
                if (dx * dx + dz * dz < 9.0) {
                    const wYaw = vehicle.renderHeading + (idx === 0 ? vehicle.steerFL : (idx === 1 ? vehicle.steerFR : 0));
                    const ds = dx * Math.sin(wYaw) + dz * Math.cos(wYaw);
                    rotStep = (ds / Math.max(0.28, radius)) * absWheelMod;
                }
            }
        } else {
            rotStep = ((vehicle.speed * clampedDt) / radius) * absWheelMod;
        }
        if (idx >= 2) rotStep += rearSpinBoost;
        w.rotation.x += rotStep * sign;
    });

    workers.forEach(w => setWorkerRidePose(w, elapsed, clampedDt));

    const isSnow = (state.snowCover || 0) > 0.035;
    const sFwdX = Math.sin(vehicle.heading), sFwdZ = Math.cos(vehicle.heading);
    const sLeftX = Math.cos(vehicle.heading), sLeftZ = -Math.sin(vehicle.heading);
    const nowMs = performance.now();

    if (input.gasAmount > 0 && nowMs - lastExhaustMs > 220) {
        lastExhaustMs = nowMs;
        spawnExhaustPuff();
    }

    // Kar bicagi: tekerleklerden ve ekran karti yuklemesinden once kari kurer (js/snow-plow.js)
    updateSnowPlowBlade(clampedDt);

    // Live 3D Deformable Snow Heightfield (strictly 4 wheels carve 3D ruts & side berms!)
    if ((state.snowCover || 0) > 0.012 && typeof SnowField !== 'undefined' && SnowField.ready) {
        if (tireTracksPool && tireTracksPool.mesh && tireTracksPool.mesh.visible) {
            tireTracksPool.mesh.visible = false;
        }
        SnowField.updateForVehicle(vehicle, clampedDt, elapsed);
    }

    // Step 2 Fix: Tight, Grounded 2-Layer Rear Dual-Tire Snow/Slush Rooster-Tail (ZERO mid-chassis or front-cab floating rocks!)
    const rawKmh = Math.abs(vehicle.speed) * 3.6;
    const isOffroadDirt = !isSnow && curSurf && curSurf.id === 'grass_dirt';
    if (isSnow || isOffroadDirt) {
        const minKmh = isSnow ? 6.0 : 12.0;
        const sprayDrive = Math.max(
            rawKmh > minKmh ? Math.min(1.0, (rawKmh - minKmh + 2.0) / 30.0) : 0.0,
            (vehicle.wheelspin || 0) * 1.25,
            Math.abs(vehicle.lateralSlip || 0) > 0.40 ? Math.min(1.0, Math.abs(vehicle.lateralSlip) / 2.4) : 0.0
        );
        if (sprayDrive > 0.06) {
            if (!snowSprayPool) buildSnowSprayPool();
            if (snowSprayPool) {
                const isDeep = isSnow && curSurf && curSurf.id === 'snow_deep_offroad';
                const dirSign = vehicle.speed >= -0.2 ? 1 : -1;
                // Exact trailing contact patch of rear dual tires (axle at z=-1.25, R=0.50)! Kar aracinin son dingili z=-2.19
                const rearZ = (dirSign > 0 ? -1.74 : -0.78) - (state.activeVehicle === 'snowplow' ? 0.94 : 0);

                // Layer 1: Low billowing snow-mist wake hugging directly behind rear dual tires & mudflaps
                snowSprayPool.mEmitAccum += clampedDt * (18.0 + sprayDrive * 44.0) * (isDeep ? 1.35 : 1.0);
                while (snowSprayPool.mEmitAccum >= 1.0) {
                    snowSprayPool.mEmitAccum -= 1.0;
                    const side = (snowSprayPool.mCursor % 2 === 0) ? 1.04 : -1.04;
                    const wheelY = (susp && susp.groundY) ? susp.groundY[side > 0 ? 2 : 3] : vehicle.renderPos.y;
                    const rWx = vehicle.renderPos.x + sLeftX * (side + (Math.random() - 0.5) * 0.22) + sFwdX * (rearZ - dirSign * Math.random() * 0.22);
                    const rWz = vehicle.renderPos.z + sLeftZ * (side + (Math.random() - 0.5) * 0.22) + sFwdZ * (rearZ - dirSign * Math.random() * 0.22);
                    const rWy = wheelY + 0.14 + Math.random() * 0.14;
                    const kickBack = -(1.4 + sprayDrive * 3.6 + (vehicle.wheelspin || 0) * 2.2) * dirSign;
                    const kickOut = side * (0.16 + sprayDrive * 0.36) + (Math.random() - 0.5) * 0.32;
                    const vx = sFwdX * kickBack + sLeftX * kickOut + vehicle.velX * 0.36;
                    const vz = sFwdZ * kickBack + sLeftZ * kickOut + vehicle.velZ * 0.36;
                    const vy = 0.28 + sprayDrive * 0.62 + (vehicle.wheelspin || 0) * 0.42 + Math.random() * 0.25;
                    if (isSnow) {
                        const slushy = !isDeep && Math.random() < 0.30;
                        emitSnowMistPuff(
                            rWx, rWy, rWz, vx, vy, vz,
                            0.36 + sprayDrive * 0.36,
                            0.52 + Math.random() * 0.34,
                            (slushy ? 0.16 : 0.22) + sprayDrive * 0.12,
                            slushy ? 0.66 : 0.90, slushy ? 0.68 : 0.94, slushy ? 0.72 : 0.98
                        );
                    } else {
                        emitSnowMistPuff(
                            rWx, rWy, rWz, vx, vy * 0.75, vz,
                            0.52 + sprayDrive * 0.50,
                            0.50 + Math.random() * 0.28,
                            0.24 + sprayDrive * 0.12,
                            0.60, 0.52, 0.42
                        );
                    }
                }

                // Layer 2: Tight low-arc ballistic snow & wet-slush clods kicked straight off rear tire treads
                const chunkRate = (isSnow ? (10.0 + sprayDrive * 30.0) : (4.0 + sprayDrive * 12.0))
                    * (1.0 + (vehicle.wheelspin || 0) * 1.5 + (isDeep ? 0.45 : 0.0));
                snowSprayPool.cEmitAccum += clampedDt * chunkRate;
                while (snowSprayPool.cEmitAccum >= 1.0) {
                    snowSprayPool.cEmitAccum -= 1.0;
                    const side = (snowSprayPool.cCursor % 2 === 0) ? 1.04 : -1.04;
                    const wheelY = (susp && susp.groundY) ? susp.groundY[side > 0 ? 2 : 3] : vehicle.renderPos.y;
                    const cWx = vehicle.renderPos.x + sLeftX * (side + (Math.random() - 0.5) * 0.24) + sFwdX * (rearZ - dirSign * Math.random() * 0.14);
                    const cWz = vehicle.renderPos.z + sLeftZ * (side + (Math.random() - 0.5) * 0.24) + sFwdZ * (rearZ - dirSign * Math.random() * 0.14);
                    const cWy = wheelY + 0.12 + Math.random() * 0.14;
                    const throwBack = -(2.2 + sprayDrive * 4.4 + (vehicle.wheelspin || 0) * 3.4) * dirSign;
                    const throwOut = side * (0.14 + sprayDrive * 0.42) + (Math.random() - 0.5) * 0.36;
                    const cvx = sFwdX * throwBack + sLeftX * throwOut + vehicle.velX * 0.20;
                    const cvz = sFwdZ * throwBack + sLeftZ * throwOut + vehicle.velZ * 0.20;
                    const cvy = 0.85 + sprayDrive * 1.25 + (vehicle.wheelspin || 0) * 1.15 + Math.random() * 0.55;
                    let hexCol;
                    if (isSnow) {
                        const rPick = Math.random();
                        hexCol = rPick < 0.62 ? 0xdce7f2 : (rPick < 0.86 ? 0x626b75 : 0x3b342d);
                    } else {
                        hexCol = Math.random() < 0.6 ? 0x544536 : 0x3a2f25;
                    }
                    emitSnowChunk(cWx, cWy, cWz, cvx, cvy, cvz, 0.48 + Math.random() * 0.62, 0.34 + Math.random() * 0.26, hexCol);
                }
            }
        }
    }
    updateSnowSprayPool(clampedDt);

    const gasOn = input.gasAmount > 0, brakeOn = input.brakeAmount > 0;
    const braking = (brakeOn && vehicle.speed > 0.25) || (gasOn && vehicle.speed < -0.25) || (gasOn && brakeOn);
    brakeLights.forEach(l => l.material.color.setHex(braking ? 0xff2b2b : 0x7f1d1d));
    if (brakePointLight) brakePointLight.intensity = braking ? 1.8 : 0.0;
    const reversing = vehicle.gear === 'R' && vehicle.speed < -0.05;
    reverseLights.forEach(l => l.material.color.setHex(reversing ? 0xf8fafc : 0x475569));
    if (reversing) audio.playReverseBeep(nowMs);

    const kmh = Math.round(rawKmh);
    const rpmNorm = vehicle.rpmNorm || 0;
    const displayGear = vehicle.gearLabel || vehicle.gear;

    audio.updateEngine(rawKmh, vehicle.throttle > 0.1, braking, 0, {
        gearIndex: vehicle.gearIndex,
        rpmNorm: rpmNorm,
        shiftDip: vehicle.shiftDipTimer > 0,
        inCockpit: state.cameraMode === 3
    });

    // Yan cam acilma interpolasyonu + kabin ses yalitimi & hangar/kopru/tunel yankisi
    const wTarget = state.windowOpen ? 1.0 : 0.0;
    state.windowOpenAmt += (wTarget - (state.windowOpenAmt || 0)) * Math.min(1, clampedDt * 5.2);

    let reverbAmt = 0;
    if (typeof DEPOT_POS !== 'undefined' && vehicle.pos.distanceTo(DEPOT_POS) < 16) reverbAmt = Math.max(reverbAmt, 0.72);
    if (typeof FUEL_STATION_POS !== 'undefined' && vehicle.pos.distanceTo(FUEL_STATION_POS) < 14) reverbAmt = Math.max(reverbAmt, 0.65);
    if (Math.abs(vehicle.pos.x + 48) < 9.5) reverbAmt = Math.max(reverbAmt, 0.50);
    if (Math.abs(vehicle.pos.z + 48) < 12 && (vehicle.pos.x < -118 || vehicle.pos.x > 192)) reverbAmt = Math.max(reverbAmt, 0.92);

    if (typeof audio.updateCabinAcoustics === 'function') {
        audio.updateCabinAcoustics(state.cameraMode === 3 && !state.isAnimating, state.windowOpenAmt || 0, reverbAmt);
    }
    if (typeof audio.updateSurfaceAudio === 'function') {
        audio.updateSurfaceAudio(rawKmh, curSurf ? curSurf.id : 'asphalt_dry', state.weather || 0);
    }

    // Geri gorus park sensoru (yalnizca R vitesinde calisir -> 0 bosa islem)
    if (vehicle.gear === 'R') {
        vehicle.rearSensorDist = computeRearSensorDistance();
        if (typeof audio.playParkSensorBeep === 'function') {
            audio.playParkSensorBeep(vehicle.rearSensorDist, nowMs);
        }
    } else {
        vehicle.rearSensorDist = 99;
    }

    // Gosterge paneli yalniz kokpitte cizilir: gorunmezken biriken cizimler tarayicida 5 sn'de bir takilma yapiyordu
    if (state.cameraMode === 3 && !state.isAnimating) updateDashboardTexture(kmh, rpmNorm, displayGear, state.lightsOn);
    if (typeof updateSpeedometer === 'function') updateSpeedometer(kmh, rpmNorm);
    else {
        const sd = document.getElementById('speed-display');
        if (sd) sd.textContent = kmh;
    }
}

// 0 GPU render maliyetli geri gorus park sensoru: arka tampondan 3 isinla en yakin engele mesafe olcer
function computeRearSensorDistance() {
    const fwdX = Math.sin(vehicle.heading), fwdZ = Math.cos(vehicle.heading);
    const leftX = Math.cos(vehicle.heading), leftZ = -Math.sin(vehicle.heading);
    const rearLen = state.activeVehicle === 'snowplow' ? 3.55 : 3.65;
    const bx = vehicle.pos.x - fwdX * rearLen;
    const bz = vehicle.pos.z - fwdZ * rearLen;
    let minD = 6.5;

    // 3 sensor noktasi: sol, orta, sag arka tampon
    for (let s = -1; s <= 1; s++) {
        const ox = bx + leftX * (s * 0.92);
        const oz = bz + leftZ * (s * 0.92);
        // 0.35m..6.0m boyunca 16 adimda hizli AABB/Circle kontrolu
        for (let step = 1; step <= 16; step++) {
            const d = step * 0.36;
            if (d >= minD) break;
            const px = ox - fwdX * d;
            const pz = oz - fwdZ * d;
            if (px < -107.8 || px > 187.8 || pz < -107.8 || pz > 107.8) { minD = d; break; }
            let hit = false;
            for (let i = 0; i < worldColliders.length; i++) {
                const c = worldColliders[i];
                if (!c.active) continue;
                if (c.type === 'aabb') {
                    if (Math.abs(px - c.cx) <= c.hx + 0.15 && Math.abs(pz - c.cz) <= c.hz + 0.15) { hit = true; break; }
                } else {
                    const ddx = px - c.cx, ddz = pz - c.cz, rr = c.r + 0.15;
                    if (ddx * ddx + ddz * ddz <= rr * rr) { hit = true; break; }
                }
            }
            if (hit) { minD = d; break; }
        }
    }
    return minD;
}

let _lastWashPuffMs = 0;
let _washDoneNotified = false;
function updateWashStation(dt) {
    if (typeof WASH_BAY_POS === 'undefined' || state.isAnimating) {
        state.isWashing = false;
        if (typeof audio.updateWashAudio === 'function') audio.updateWashAudio(false);
        return;
    }
    const dx = Math.abs(vehicle.pos.x - WASH_BAY_POS.x);
    const dz = Math.abs(vehicle.pos.z - WASH_BAY_POS.z);
    const inside = dx < 2.25 && dz < 3.85 && Math.abs(vehicle.speed) < 3.8;

    const needsClean = (vehicle.mudCoat || 0) > 0.02 || (vehicle.slushCoat || 0) > 0.02 || (vehicle.snowCoat || 0) > 0.02;
    const needsWater = (state.activeVehicle === 'sweeper') && (state.sweeperWater || 0) < 99.5;
    const active = inside && (needsClean || needsWater);

    state.isWashing = active;
    if (typeof audio.updateWashAudio === 'function') audio.updateWashAudio(active);

    if (!inside) {
        _washDoneNotified = false;
        return;
    }

    if (active) {
        _washDoneNotified = false;
        // Basinc suyla camur, sulu kar ve kar katmanini temizle + parlak islaklik ekle
        vehicle.mudCoat   = Math.max(0, (vehicle.mudCoat || 0)   - dt * 0.42);
        vehicle.slushCoat = Math.max(0, (vehicle.slushCoat || 0) - dt * 0.42);
        vehicle.snowCoat  = Math.max(0, (vehicle.snowCoat || 0)  - dt * 0.45);
        vehicle.snowAccum = vehicle.snowCoat;
        vehicle.dirtLevel = Math.max(vehicle.slushCoat, vehicle.mudCoat);
        vehicle.wetness   = Math.min(0.95, (vehicle.wetness || 0) + dt * 0.55);

        if (state.activeVehicle === 'sweeper') {
            state.sweeperWater = Math.min(100, (state.sweeperWater || 0) + dt * 32.0);
            const wb = document.getElementById('water-bar');
            if (wb) wb.style.width = Math.round(state.sweeperWater) + '%';
        }

        // Su buhari spreyi (mevcut puff havuzunu kullanir, ekstra sistem yok)
        const nowMs = performance.now();
        if (nowMs - _lastWashPuffMs > 110 && typeof makePuffSprite === 'function') {
            _lastWashPuffMs = nowMs;
            [-1.9, 1.9].forEach(side => {
                const p = makePuffSprite(0xd8f3ff, 0.28);
                p.position.set(WASH_BAY_POS.x + side * 0.7, 1.3 + Math.random() * 1.9, WASH_BAY_POS.z + (Math.random() - 0.5) * 1.6);
                p.scale.setScalar(0.95);
                scene.add(p);
                dustPuffs.push({ mesh: p, life: 0, baseSize: 0.95, baseOpacity: 0.28 });
            });
        }
        const st = document.getElementById('status-msg');
        if (st) {
            st.textContent = state.activeVehicle === 'sweeper'
                ? '🚿 Yıkanıyor ve su tankı doluyor... (%' + Math.round(state.sweeperWater) + ')'
                : '🚿 Basınçlı su kemeri aracı yıkıyor...';
        }
    } else if (!_washDoneNotified) {
        _washDoneNotified = true;
        const msg = state.activeVehicle === 'sweeper'
            ? '✨ Araç tertemiz yıkandı ve su tankı %100 doldu!'
            : '✨ Araç basınçlı suyla tertemiz yıkandı!';
        if (typeof showRadioToast === 'function') showRadioToast(msg);
        const st = document.getElementById('status-msg');
        if (st) st.textContent = msg;
    }
}
