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
    [-1.0, 1.0].forEach(side => {
        const wPos = vehicle.pos.clone()
            .addScaledVector(fwd, -1.65)
            .addScaledVector(right, side)
            .add(new THREE.Vector3(0, 0.12, 0));
        spawnDustPuff(wPos, 0.52, 0.16);
    });
}

let lastExhaustMs = 0;
function updateVehiclePhysics(dt, elapsed) {
    if (state.isAnimating) {
        vehicle.speed *= 0.78;
        if (Math.abs(vehicle.speed) < 0.2) vehicle.speed = 0;
        const animKmh = Math.round(Math.abs(vehicle.speed) * 3.6);
        audio.updateEngine(animKmh, false, false);
        if (typeof updateSpeedometer === 'function') updateSpeedometer(animKmh, 0.08);
        return;
    }

    const targetSteer = (input.left ? 1 : 0) - (input.right ? 1 : 0);
    const maxSteer = 0.54 * (state.steerSensitivity || 1.0);
    const speedFactor = 1 / (1 + Math.abs(vehicle.speed) * 0.045);
    vehicle.steerAngle += (targetSteer * maxSteer * speedFactor - vehicle.steerAngle) * Math.min(1, dt * 8.5);

    // SIMPLE AUTOMATIC D / R DRIVING:
    // W/↑ drives forward (auto-D); S/↓ brakes when moving forward and auto-reverses (R) once stopped.
    let accel = 0;
    if (input.gas && !input.brake) {
        if (vehicle.speed < -0.35) {
            accel = 14.5;
        } else {
            if (vehicle.gear !== 'D') {
                vehicle.gear = 'D';
                if (Math.abs(vehicle.speed) < 0.25) audio.playGearShift();
            }
            accel = 6.2;
        }
    } else if (input.brake && !input.gas) {
        if (vehicle.speed > 0.35) {
            accel = -14.5;
        } else {
            if (vehicle.gear !== 'R') {
                vehicle.gear = 'R';
                if (Math.abs(vehicle.speed) < 0.25) audio.playGearShift();
            }
            accel = -4.2;
        }
    } else if (input.gas && input.brake) {
        if (Math.abs(vehicle.speed) > 0.25) accel = -Math.sign(vehicle.speed) * 14.5;
        else vehicle.speed = 0;
    }
    vehicle.speed += accel * dt;

    if (!input.gas && !input.brake) {
        vehicle.speed *= Math.max(0, 1 - dt * 1.35);
        if (Math.abs(vehicle.speed) < 0.04) vehicle.speed = 0;
    }
    vehicle.speed = Math.max(-vehicle.maxRevSpeed, Math.min(vehicle.maxFwdSpeed, vehicle.speed));

    // Fuel consumption & smooth refueling at AKARYAKIT station
    if (state.isRefueling) {
        vehicle.speed = 0;
        if (typeof FUEL_STATION_POS !== 'undefined' && vehicle.pos.distanceTo(FUEL_STATION_POS) < 14.5) {
            state.fuel = Math.min(100, state.fuel + dt * 38);
            if (Math.random() < dt * 2.5 && typeof audio.playFuelPump === 'function') audio.playFuelPump();
            if (state.fuel >= 100) {
                state.fuel = 100;
                state.isRefueling = false;
                audio.playAirBrake();
                const st = document.getElementById('status-msg');
                if (st) st.textContent = '✅ Yakıt deposu tamamen dolduruldu (%100)!';
            }
        } else {
            state.isRefueling = false;
        }
    } else if (typeof state.fuel === 'number') {
        const burn = Math.abs(vehicle.speed) > 0.3 ? (0.14 + Math.abs(vehicle.speed) * 0.022) : 0.008;
        state.fuel = Math.max(0, state.fuel - burn * dt);
        if (state.fuel <= 0.1 && vehicle.speed > 3.2) {
            vehicle.speed = 3.2; // Gentle limp mode so player can always reach station!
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
    const totalMove = Math.abs(vehicle.speed * dt);
    const subSteps = Math.max(1, Math.ceil(totalMove / 0.15));
    const subDt = dt / subSteps;
    const wheelbase = 3.6;

    for (let s = 0; s < subSteps; s++) {
        if (Math.abs(vehicle.speed) > 0.04) {
            vehicle.heading += ((vehicle.speed / wheelbase) * Math.tan(vehicle.steerAngle)) * subDt;
        }
        vehicle.pos.x += Math.sin(vehicle.heading) * vehicle.speed * subDt;
        vehicle.pos.z += Math.cos(vehicle.heading) * vehicle.speed * subDt;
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

    truckRoot.position.copy(vehicle.pos);
    truckRoot.rotation.y = vehicle.heading;
    truckSuspensionGroup.rotation.z = vehicle.roll + vehicle.joltRoll;
    truckSuspensionGroup.rotation.x = vehicle.pitch + vehicle.joltPitch;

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
    // Subtle rear-tire dust/spray plumes at higher speed
    if (Math.abs(vehicle.speed) > 5.0 && nowMs - (updateVehiclePhysics._lastDust || 0) > 260) {
        updateVehiclePhysics._lastDust = nowMs;
        spawnWheelDust();
    }

    const braking = (input.brake && vehicle.speed > 0.25) || (input.gas && vehicle.speed < -0.25) || (input.gas && input.brake);
    brakeLights.forEach(l => l.material.color.setHex(braking ? 0xff2b2b : 0x7f1d1d));
    if (brakePointLight) brakePointLight.intensity = braking ? 1.8 : 0.0;
    const reversing = vehicle.gear === 'R' && vehicle.speed < -0.05;
    reverseLights.forEach(l => l.material.color.setHex(reversing ? 0xf8fafc : 0x475569));
    if (reversing) audio.playReverseBeep(nowMs);

    const kmh = Math.round(Math.abs(vehicle.speed) * 3.6);
    const rpmNorm = Math.min(1, (kmh % 14) / 14 * 0.72 + (input.gas ? 0.28 : 0.08));
    audio.updateEngine(kmh, input.gas, braking);
    updateDashboardTexture(kmh, rpmNorm, vehicle.gear, state.lightsOn);
    if (typeof updateSpeedometer === 'function') updateSpeedometer(kmh, rpmNorm);
    else {
        const sd = document.getElementById('speed-display');
        if (sd) sd.textContent = kmh;
    }
}
