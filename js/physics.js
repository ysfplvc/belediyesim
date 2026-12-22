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
    const ohx = 1.24, ohz = 3.60;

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
                    vehicle.joltPitch = -Math.sign(vehicle.speed) * Math.min(0.055, impactSpeedKmh * 0.002);
                    vehicle.joltRoll = (rightX * nx + rightZ * nz) * Math.min(0.055, impactSpeedKmh * 0.002);
                }
                const slideVx = vx - vn * nx;
                const slideVz = vz - vn * nz;
                vehicle.speed = (slideVx * fwdX + slideVz * fwdZ) * 0.85;
                vehicle.lateralSlip *= 0.35;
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
    const p = new THREE.Mesh(
        new THREE.SphereGeometry(0.14, 6, 5),
        new THREE.MeshBasicMaterial({ color: input.gas ? 0x4b5563 : 0x7c8794, transparent: true, opacity: input.gas ? 0.34 : 0.18 })
    );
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

// Fixed-size InstancedMesh ring buffer for continuous wet-asphalt tire ruts in snow!
function buildTireTrackPool() {
    if (typeof scene === 'undefined' || !scene) return;
    const maxTracks = 520;
    const geo = new THREE.PlaneGeometry(0.46, 1.15);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
        map: (typeof Tex !== 'undefined' && Tex.tireTrack) ? Tex.tireTrack : null,
        color: 0xffffff,
        transparent: true,
        opacity: 0.90,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -6,
        polygonOffsetUnits: -6
    });
    const mesh = new THREE.InstancedMesh(geo, mat, maxTracks);
    mesh.name = 'Snow_Tire_Tracks';
    mesh.frustumCulled = false;
    mesh.visible = (state.weather === 2);
    const dummy = new THREE.Object3D();
    dummy.scale.set(0, 0, 0);
    dummy.updateMatrix();
    for (let i = 0; i < maxTracks; i++) mesh.setMatrixAt(i, dummy.matrix);
    mesh.instanceMatrix.needsUpdate = true;
    scene.add(mesh);
    tireTracksPool = { mesh, max: maxTracks, nextIdx: 0, dummy };
}

function spawnTireTrack(x, z, y, yaw, isRearDual) {
    if (!tireTracksPool || !tireTracksPool.mesh) return;
    const p = tireTracksPool;
    p.dummy.position.set(x, y, z);
    p.dummy.rotation.set(0, yaw, 0);
    p.dummy.scale.set(isRearDual ? 1.48 : 0.92, 1, 1.0);
    p.dummy.updateMatrix();
    p.mesh.setMatrixAt(p.nextIdx, p.dummy.matrix);
    p.nextIdx = (p.nextIdx + 1) % p.max;
    p.mesh.instanceMatrix.needsUpdate = true;
}

function clearTireTracks() {
    if (!tireTracksPool || !tireTracksPool.mesh) return;
    const p = tireTracksPool;
    p.dummy.scale.set(0, 0, 0);
    p.dummy.position.set(0, -10, 0);
    p.dummy.updateMatrix();
    for (let i = 0; i < p.max; i++) p.mesh.setMatrixAt(i, p.dummy.matrix);
    p.mesh.instanceMatrix.needsUpdate = true;
    p.nextIdx = 0;
    p.mesh.visible = (state.weather === 2);
    if (typeof vehicle !== 'undefined' && vehicle.lastTrackPos) vehicle.lastTrackPos.set(9999, 0, 9999);
}

let lastExhaustMs = 0;
function updateVehiclePhysics(dt, elapsed) {
    if (state.isAnimating) {
        vehicle.speed *= 0.78;
        vehicle.lateralSlip *= 0.75;
        if (Math.abs(vehicle.speed) < 0.2) vehicle.speed = 0;
        const animKmh = Math.abs(vehicle.speed) * 3.6;
        audio.updateEngine(animKmh, false, false);
        if (typeof updateSpeedometer === 'function') updateSpeedometer(Math.round(animKmh), 0.08 + (audio.smoothPtoLoad || 0) * 0.45);
        return;
    }

    const isRain = (state.weather === 1);
    const isSnow = (state.weather === 2);
    const fwdAccel = isSnow ? 4.1 : (isRain ? 5.6 : 6.2);
    const revAccel = isSnow ? 3.0 : (isRain ? 3.9 : 4.2);
    const brakeDecel = isSnow ? 7.8 : (isRain ? 12.5 : 14.5);
    const coastDrag = isSnow ? 0.78 : (isRain ? 1.20 : 1.35);

    const targetSteer = (input.left ? 1 : 0) - (input.right ? 1 : 0);
    const maxSteer = 0.54 * (state.steerSensitivity || 1.0);
    const speedFactor = 1 / (1 + Math.abs(vehicle.speed) * 0.045);
    const steerRate = isSnow ? 6.2 : 8.5;
    vehicle.steerAngle += (targetSteer * maxSteer * speedFactor - vehicle.steerAngle) * Math.min(1, dt * steerRate);

    // SIMPLE AUTOMATIC D / R DRIVING:
    // W/↑ drives forward (auto-D); S/↓ brakes when moving forward and auto-reverses (R) once stopped.
    let accel = 0;
    if (input.gas && !input.brake) {
        if (vehicle.speed < -0.35) {
            accel = brakeDecel;
        } else {
            if (vehicle.gear !== 'D') {
                vehicle.gear = 'D';
                if (Math.abs(vehicle.speed) < 0.25) audio.playGearShift();
            }
            accel = fwdAccel;
        }
    } else if (input.brake && !input.gas) {
        if (vehicle.speed > 0.35) {
            accel = -brakeDecel;
        } else {
            if (vehicle.gear !== 'R') {
                vehicle.gear = 'R';
                if (Math.abs(vehicle.speed) < 0.25) audio.playGearShift();
            }
            accel = -revAccel;
        }
    } else if (input.gas && input.brake) {
        if (Math.abs(vehicle.speed) > 0.25) accel = -Math.sign(vehicle.speed) * brakeDecel;
        else vehicle.speed = 0;
    }
    vehicle.speed += accel * dt;

    if (!input.gas && !input.brake) {
        vehicle.speed *= Math.max(0, 1 - dt * coastDrag);
        if (Math.abs(vehicle.speed) < 0.04) vehicle.speed = 0;
    }
    vehicle.speed = Math.max(-vehicle.maxRevSpeed, Math.min(vehicle.maxFwdSpeed, vehicle.speed));

    // Fuel consumption & attendant-driven smooth refueling at AKARYAKIT station
    if (state.isRefueling) {
        vehicle.speed = 0;
        const attReady = (typeof fuelAttendant === 'undefined' || !fuelAttendant || fuelAttendant.phase === 'fueling');
        if (typeof FUEL_STATION_POS !== 'undefined' && vehicle.pos.distanceTo(FUEL_STATION_POS) < 15.0) {
            if (attReady) {
                state.fuel = Math.min(100, state.fuel + dt * 28);
                if (Math.random() < dt * 2.5 && typeof audio.playFuelPump === 'function') audio.playFuelPump();
                const st = document.getElementById('status-msg');
                if (st) st.textContent = '⛽ Görevli yakıt dolduruyor... %' + Math.round(state.fuel);
                if (state.fuel >= 100) {
                    state.fuel = 100;
                    state.isRefueling = false;
                    if (typeof fuelAttendant !== 'undefined' && fuelAttendant) {
                        fuelAttendant.phase = 'walkHome';
                        fuelAttendant.timer = 0;
                    }
                    audio.playAirBrake();
                    if (st) st.textContent = '✅ Yakıt deposu tamamen dolduruldu (%100)! İyi yolculuklar.';
                }
            }
        } else {
            state.isRefueling = false;
            if (typeof fuelAttendant !== 'undefined' && fuelAttendant && fuelAttendant.phase !== 'idle') {
                fuelAttendant.phase = 'walkHome';
            }
        }
    } else if (typeof state.fuel === 'number') {
        const burn = Math.abs(vehicle.speed) > 0.3 ? (0.14 + Math.abs(vehicle.speed) * 0.022) : 0.008;
        state.fuel = Math.max(0, state.fuel - burn * dt);
        if (state.fuel <= 0.1) {
            // Gentle limp mode in both forward & reverse so player can always pull into AKARYAKIT station!
            if (vehicle.speed > 3.2) vehicle.speed = 3.2;
            if (vehicle.speed < -2.4) vehicle.speed = -2.4;
        }
    }

    // Automatic turn-signal cancel after completing a turn & straightening wheel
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

    // Sub-stepping (max 0.15m per step) so the truck NEVER tunnels through any collider!
    const wheelbase = 3.6;
    const yawRate = (Math.abs(vehicle.speed) > 0.04) ? (vehicle.speed / wheelbase) * Math.tan(vehicle.steerAngle) : 0;

    // Snow drift / low-friction lateral slip (rear swings outward realistically when cornering fast on snow!)
    if (isSnow && Math.abs(vehicle.speed) > 1.8) {
        vehicle.lateralSlip -= yawRate * vehicle.speed * 0.42 * dt;
        vehicle.lateralSlip = Math.max(-4.8, Math.min(4.8, vehicle.lateralSlip));
        vehicle.lateralSlip *= Math.max(0, 1 - dt * 1.85);
        if (Math.abs(vehicle.lateralSlip) > 0.65 && Math.abs(vehicle.speed) > 3.0) {
            vehicle.heading += vehicle.lateralSlip * 0.025 * Math.sign(vehicle.speed) * dt;
        }
    } else {
        vehicle.lateralSlip *= Math.max(0, 1 - dt * (isRain ? 7.5 : 12.0));
        if (Math.abs(vehicle.lateralSlip) < 0.01) vehicle.lateralSlip = 0;
    }

    const totalSpeed = Math.hypot(vehicle.speed, vehicle.lateralSlip);
    const totalMove = totalSpeed * dt;
    const subSteps = Math.max(1, Math.ceil(totalMove / 0.15));
    const subDt = dt / subSteps;

    for (let s = 0; s < subSteps; s++) {
        if (Math.abs(vehicle.speed) > 0.04) {
            vehicle.heading += ((vehicle.speed / wheelbase) * Math.tan(vehicle.steerAngle)) * subDt;
        }
        const fwdX = Math.sin(vehicle.heading), fwdZ = Math.cos(vehicle.heading);
        const leftX = Math.cos(vehicle.heading), leftZ = -Math.sin(vehicle.heading);
        vehicle.velX = fwdX * vehicle.speed + leftX * vehicle.lateralSlip;
        vehicle.velZ = fwdZ * vehicle.speed + leftZ * vehicle.lateralSlip;
        vehicle.pos.x += vehicle.velX * subDt;
        vehicle.pos.z += vehicle.velZ * subDt;
        resolveTruckCollisionsSAT();
    }

    vehicle.joltRoll *= Math.max(0, 1 - dt * 8);
    vehicle.joltPitch *= Math.max(0, 1 - dt * 8);

    // Smooth climbable sidewalk curbs (road y=0.03 -> sidewalk slab y=0.24)
    const blockCenters = [-72, -24, 24, 72];
    let targetGroundY = 0.032;
    for (let bi = 0; bi < 4; bi++) {
        if (Math.abs(vehicle.pos.x - blockCenters[bi]) <= 18.1) {
            for (let bj = 0; bj < 4; bj++) {
                if (Math.abs(vehicle.pos.z - blockCenters[bj]) <= 18.1) {
                    targetGroundY = 0.24;
                    break;
                }
            }
        }
    }
    const prevGroundY = updateVehiclePhysics._lastGroundY !== undefined ? updateVehiclePhysics._lastGroundY : targetGroundY;
    if (Math.abs(targetGroundY - prevGroundY) > 0.12 && state.curbBumpEnabled !== false && Math.abs(vehicle.speed) > 0.5) {
        vehicle.joltPitch += (targetGroundY > prevGroundY ? -0.022 : 0.018) * Math.min(1.2, Math.abs(vehicle.speed) / 4.5);
        if (typeof audio.playImpact === 'function') audio.playImpact(0.28);
    }
    updateVehiclePhysics._lastGroundY = targetGroundY;
    vehicle.pos.y += (targetGroundY - vehicle.pos.y) * Math.min(1, dt * 14);

    const targetRoll = -vehicle.steerAngle * Math.min(1, Math.abs(vehicle.speed) / 9) * 0.06;
    const targetPitch = -accel * 0.0035;
    vehicle.roll += (targetRoll - vehicle.roll) * Math.min(1, dt * 7);
    vehicle.pitch += (targetPitch - vehicle.pitch) * Math.min(1, dt * 7);

    // Apply physics ONLY to the active vehicle root; inactive vehicle stays parked where left!
    const activeRoot = (state.activeVehicle === 'sweeper' && typeof sweeperWorldRoot !== 'undefined' && sweeperWorldRoot)
        ? sweeperWorldRoot : truckRoot;
    const activeSusp = (state.activeVehicle === 'sweeper' && typeof sweeperWorldSusp !== 'undefined' && sweeperWorldSusp)
        ? sweeperWorldSusp : truckSuspensionGroup;
    if (activeRoot) {
        activeRoot.position.copy(vehicle.pos);
        activeRoot.rotation.y = vehicle.heading;
    }
    if (activeSusp) {
        activeSusp.rotation.z = vehicle.roll + vehicle.joltRoll;
        activeSusp.rotation.x = vehicle.pitch + vehicle.joltPitch;
    }
    if (typeof vehiclesState !== 'undefined') {
        const vs = vehiclesState[state.activeVehicle];
        if (vs) {
            vs.pos.copy(vehicle.pos);
            vs.heading = vehicle.heading;
            vs.fuel = state.fuel;
        }
    }

    if (steerPivotFL) steerPivotFL.rotation.y = vehicle.steerAngle;
    if (steerPivotFR) steerPivotFR.rotation.y = vehicle.steerAngle;
    if (steeringWheel) steeringWheel.rotation.z = -vehicle.steerAngle * 2.4;

    const wheelRot = (vehicle.speed * dt) / 0.50;
    rollingWheels.forEach((w, idx) => {
        const sign = (w.userData && w.userData.rollSign !== undefined) ? w.userData.rollSign : ((idx === 1 || idx === 3) ? -1 : 1);
        w.rotation.x += wheelRot * sign;
    });

    workers.forEach(w => setWorkerRidePose(w, elapsed));

    const nowMs = performance.now();
    if (input.gas && nowMs - lastExhaustMs > 220) {
        lastExhaustMs = nowMs;
        spawnExhaustPuff();
    }
    // Continuous snow tire ruts (4 tires every 0.38m -> silky smooth unbroken tracks!)
    if (isSnow && tireTracksPool && tireTracksPool.mesh) {
        if (!tireTracksPool.mesh.visible) tireTracksPool.mesh.visible = true;
        if (vehicle.pos.distanceTo(vehicle.lastTrackPos) > 0.38) {
            const trackY = targetGroundY > 0.15 ? 0.292 : 0.058;
            const fwdX = Math.sin(vehicle.heading), fwdZ = Math.cos(vehicle.heading);
            const leftX = Math.cos(vehicle.heading), leftZ = -Math.sin(vehicle.heading);
            const slipAngle = Math.abs(vehicle.speed) > 0.3 ? Math.atan2(vehicle.lateralSlip, Math.abs(vehicle.speed)) : 0;
            const trackYaw = vehicle.heading + slipAngle * 0.35;
            const fx = vehicle.pos.x + fwdX * 2.35, fz = vehicle.pos.z + fwdZ * 2.35;
            spawnTireTrack(fx + leftX * 1.06, fz + leftZ * 1.06, trackY, trackYaw, false);
            spawnTireTrack(fx - leftX * 1.06, fz - leftZ * 1.06, trackY, trackYaw, false);
            const rx = vehicle.pos.x - fwdX * 1.25, rz = vehicle.pos.z - fwdZ * 1.25;
            spawnTireTrack(rx + leftX * 0.98, rz + leftZ * 0.98, trackY, trackYaw, true);
            spawnTireTrack(rx - leftX * 0.98, rz - leftZ * 0.98, trackY, trackYaw, true);
            vehicle.lastTrackPos.copy(vehicle.pos);
        }
    }

    // Subtle rear-tire dust/snow-spray plumes at higher speed or while drifting
    if ((Math.abs(vehicle.speed) > 5.0 || (isSnow && Math.abs(vehicle.lateralSlip) > 0.75)) && nowMs - (updateVehiclePhysics._lastDust || 0) > (isSnow ? 190 : 260)) {
        updateVehiclePhysics._lastDust = nowMs;
        spawnWheelDust();
    }

    const braking = (input.brake && vehicle.speed > 0.25) || (input.gas && vehicle.speed < -0.25) || (input.gas && input.brake);
    brakeLights.forEach(l => l.material.color.setHex(braking ? 0xff2b2b : 0x7f1d1d));
    if (brakePointLight) brakePointLight.intensity = braking ? 1.8 : 0.0;
    const reversing = vehicle.gear === 'R' && vehicle.speed < -0.05;
    reverseLights.forEach(l => l.material.color.setHex(reversing ? 0xf8fafc : 0x475569));
    if (reversing) audio.playReverseBeep(nowMs);

    const rawKmh = Math.abs(vehicle.speed) * 3.6;
    const kmh = Math.round(rawKmh);
    const rpmNorm = Math.min(1, (rawKmh % 14) / 14 * 0.72 + (input.gas ? 0.28 : 0.08));
    audio.updateEngine(rawKmh, input.gas, braking, 0);
    updateDashboardTexture(kmh, rpmNorm, vehicle.gear, state.lightsOn);
    if (typeof updateSpeedometer === 'function') updateSpeedometer(kmh, rpmNorm);
    else {
        const sd = document.getElementById('speed-display');
        if (sd) sd.textContent = kmh;
    }
}

// Animated Fuel Station Attendant (zero-slide walk + always-visible thick 3D rubber fuel hose!)
const _hoseUp = new THREE.Vector3(0, 1, 0);
const _hoseA = new THREE.Vector3();
const _hoseB = new THREE.Vector3();
const _hoseDir = new THREE.Vector3();
const _hoseMid = new THREE.Vector3();
const _hoseTip = new THREE.Vector3();

function _updateFuelHose3D(fa, pEnd) {
    if (!fa.hoseSegments || fa.hoseSegments.length === 0) return;
    const p0 = fa.pumpAnchor;
    const n = fa.hoseSegments.length;
    const dist = p0.distanceTo(pEnd);
    const sagAmt = Math.min(0.82, Math.max(0.28, dist * 0.22));
    for (let i = 0; i < n; i++) {
        const t0 = i / n;
        const t1 = (i + 1) / n;
        _hoseA.set(
            p0.x + (pEnd.x - p0.x) * t0,
            Math.max(0.30, p0.y + (pEnd.y - p0.y) * t0 - Math.sin(t0 * Math.PI) * sagAmt),
            p0.z + (pEnd.z - p0.z) * t0
        );
        _hoseB.set(
            p0.x + (pEnd.x - p0.x) * t1,
            Math.max(0.30, p0.y + (pEnd.y - p0.y) * t1 - Math.sin(t1 * Math.PI) * sagAmt),
            p0.z + (pEnd.z - p0.z) * t1
        );
        _hoseDir.subVectors(_hoseB, _hoseA);
        const len = Math.max(0.01, _hoseDir.length());
        _hoseMid.addVectors(_hoseA, _hoseB).multiplyScalar(0.5);
        const seg = fa.hoseSegments[i];
        seg.position.copy(_hoseMid);
        seg.scale.set(1, len + 0.018, 1); // slight overlap seals joints smoothly
        seg.quaternion.setFromUnitVectors(_hoseUp, _hoseDir.divideScalar(len));
    }
}

function updateFuelAttendant(dt, elapsed) {
    if (typeof fuelAttendant === 'undefined' || !fuelAttendant) return;
    const fa = fuelAttendant;
    const setWalk = (speed) => {
        fa.walkPhase += speed * dt * 4.4;
        const s = Math.sin(fa.walkPhase);
        fa.legL.hip.rotation.x = s * 0.52;
        fa.legR.hip.rotation.x = -s * 0.52;
        fa.legL.knee.rotation.x = Math.max(0, -s * 0.55);
        fa.legR.knee.rotation.x = Math.max(0, s * 0.55);
        fa.armL.sh.rotation.x = -s * 0.42;
        fa.armR.sh.rotation.x = -0.35 + s * 0.14; // steady forward grip carrying nozzle
        fa.armL.el.rotation.x = -0.25;
        fa.armR.el.rotation.x = -0.45;
        fa.pelvis.position.y = 0.92 + Math.abs(Math.cos(fa.walkPhase)) * 0.04;
    };
    const setIdle = () => {
        fa.legL.hip.rotation.x *= 0.85; fa.legR.hip.rotation.x *= 0.85;
        fa.legL.knee.rotation.x *= 0.85; fa.legR.knee.rotation.x *= 0.85;
        fa.armL.sh.rotation.x *= 0.85; fa.armR.sh.rotation.x *= 0.85;
        fa.armL.sh.rotation.z = 0.06; fa.armR.sh.rotation.z = -0.06;
        fa.armL.el.rotation.x = -0.10; fa.armR.el.rotation.x = -0.10;
        fa.pelvis.position.y = 0.92 + Math.sin(elapsed * 2.2) * 0.01;
    };

    const moveToward = (target, spd) => {
        const dx = target.x - fa.group.position.x;
        const dz = target.z - fa.group.position.z;
        const d = Math.hypot(dx, dz);
        if (d < 0.18) return true;
        const step = Math.min(d, spd * dt);
        fa.group.position.x += (dx / d) * step;
        fa.group.position.z += (dz / d) * step;
        fa.group.rotation.y = lerpAngle(fa.group.rotation.y, Math.atan2(dx, dz), dt * 9);
        setWalk(spd);
        return false;
    };

    // Hose stays 100% visible in EVERY phase (holstered when idle/waving, attached to nozzle/tank while fueling!)
    if (fa.hoseGroup) fa.hoseGroup.visible = true;

    if (fa.phase === 'idle') {
        fa.nozzleGrp.visible = false;
        if (fa.parkedNozzle) fa.parkedNozzle.visible = true;
        setIdle();
        _updateFuelHose3D(fa, fa.holsterPos);
        return;
    }

    if (fa.phase === 'walkToTruck') {
        // Compute nearest side fuel tank cap on the truck
        const sideL = truckLocalToWorldXZ(1.92, 0.72);
        const sideR = truckLocalToWorldXZ(-1.92, 0.72);
        const useLeft = sideL.distanceTo(fa.homePos) <= sideR.distanceTo(fa.homePos);
        fa.targetPos.copy(useLeft ? sideL : sideR);
        const tankSide = truckLocalToWorldXZ(useLeft ? 1.24 : -1.24, 0.72);
        fa.tankPos.set(tankSide.x, 1.12, tankSide.z);

        fa.nozzleGrp.visible = true;
        if (fa.parkedNozzle) fa.parkedNozzle.visible = false;
        if (moveToward(fa.targetPos, 2.35)) {
            fa.phase = 'fueling';
            fa.timer = 0;
        }
        fa.group.updateMatrixWorld(true);
        fa.nozzleGrp.getWorldPosition(_hoseTip);
        _updateFuelHose3D(fa, _hoseTip);
    } else if (fa.phase === 'fueling') {
        fa.timer += dt;
        const dx = fa.tankPos.x - fa.group.position.x;
        const dz = fa.tankPos.z - fa.group.position.z;
        fa.group.rotation.y = lerpAngle(fa.group.rotation.y, Math.atan2(dx, dz), dt * 10);
        setIdle();
        // Right arm reaches firmly to truck tank filler cap holding the diesel nozzle
        fa.armR.sh.rotation.x = -1.22 + Math.sin(fa.timer * 2.4) * 0.018;
        fa.armR.el.rotation.x = -0.32;
        fa.nozzleGrp.visible = true;
        if (fa.parkedNozzle) fa.parkedNozzle.visible = false;
        fa.group.updateMatrixWorld(true);
        fa.nozzleGrp.getWorldPosition(_hoseTip);
        // Blend nozzle tip cleanly to tank filler so hose visibly anchors into truck tank!
        _hoseTip.lerp(fa.tankPos, 0.35);
        _updateFuelHose3D(fa, _hoseTip);
    } else if (fa.phase === 'walkHome') {
        // Attendant carries nozzle & hose smoothly back to pump holster (NEVER vanishes mid-air!)
        fa.nozzleGrp.visible = true;
        if (fa.parkedNozzle) fa.parkedNozzle.visible = false;
        fa.armR.sh.rotation.z = -0.06;
        if (moveToward(fa.homePos, 2.15)) {
            fa.phase = 'wave';
            fa.timer = 0;
        }
        fa.group.updateMatrixWorld(true);
        fa.nozzleGrp.getWorldPosition(_hoseTip);
        _updateFuelHose3D(fa, _hoseTip);
    } else if (fa.phase === 'wave') {
        // Nozzle safely returned to pump holster; attendant gives friendly wave!
        fa.timer += dt;
        fa.nozzleGrp.visible = false;
        if (fa.parkedNozzle) fa.parkedNozzle.visible = true;
        setIdle();
        fa.armR.sh.rotation.x = -0.2;
        fa.armR.sh.rotation.z = -2.45 + Math.sin(fa.timer * 10.5) * 0.35;
        fa.armR.el.rotation.x = -0.5;
        _updateFuelHose3D(fa, fa.holsterPos);
        if (fa.timer > 0.85) {
            fa.phase = 'idle';
        }
    }
}
