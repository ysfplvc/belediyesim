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

function pointInPoly2D(px, pz, poly) {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
        const xi = poly[i][0], zi = poly[i][1];
        const xj = poly[j][0], zj = poly[j][1];
        if (((zi > pz) !== (zj > pz)) && (px < ((xj - xi) * (pz - zi)) / (zj - zi + 1e-12) + xi)) {
            inside = !inside;
        }
    }
    return inside;
}

function circleVsPoly2D(cx, cz, r, poly) {
    let minD2 = Infinity;
    let bestQx = cx, bestQz = cz;
    const n = poly.length;
    for (let i = 0; i < n; i++) {
        const a = poly[i];
        const b = poly[(i + 1) % n];
        const dx = b[0] - a[0], dz = b[1] - a[1];
        const l2 = dx * dx + dz * dz;
        let t = 0;
        if (l2 > 1e-10) {
            t = Math.max(0, Math.min(1, ((cx - a[0]) * dx + (cz - a[1]) * dz) / l2));
        }
        const qx = a[0] + t * dx;
        const qz = a[1] + t * dz;
        const ex = cx - qx, ez = cz - qz;
        const d2 = ex * ex + ez * ez;
        if (d2 < minD2) {
            minD2 = d2;
            bestQx = qx;
            bestQz = qz;
        }
    }
    const inside = pointInPoly2D(cx, cz, poly);
    if (!inside && minD2 >= r * r) return null;
    const dist = Math.sqrt(minD2);
    if (inside) {
        if (dist > 1e-5) {
            return { nx: (bestQx - cx) / dist, nz: (bestQz - cz) / dist, pen: dist + r };
        }
        return { nx: 1, nz: 0, pen: r };
    } else {
        if (dist > 1e-5) {
            return { nx: (cx - bestQx) / dist, nz: (cz - bestQz) / dist, pen: r - dist };
        }
        return { nx: 1, nz: 0, pen: r };
    }
}

const _nearbyStaticColliders = [];

function resolveTruckCollisionsSAT() {
    const fwdX = Math.sin(vehicle.heading);
    const fwdZ = Math.cos(vehicle.heading);
    const rightX = Math.cos(vehicle.heading);
    const rightZ = -Math.sin(vehicle.heading);
    const ohx = 1.24, ohz = 3.60;
    const hullOffsets = [-2.35, 0.0, 2.35];
    const hullR = 1.18;

    let hitNx = 0, hitNz = 0, collided = false;

    // 1. Query 64m Spatial Hash Grid (exact building polygons, riverbanks, trees)
    const pad = 6.0;
    querySpatialGrid(
        vehicle.pos.x - pad,
        vehicle.pos.x + pad,
        vehicle.pos.z - pad,
        vehicle.pos.z + pad,
        _nearbyStaticColliders
    );

    for (let i = 0; i < _nearbyStaticColliders.length; i++) {
        const c = _nearbyStaticColliders[i];
        if (!c.active) continue;
        if (c.type === 'poly' && c.poly) {
            // Fast broad-phase AABB reject
            if (Math.abs(vehicle.pos.x - c.cx) > c.hx + 4.2 || Math.abs(vehicle.pos.z - c.cz) > c.hz + 4.2) continue;
            // Exact 3-circle truck hull vs building footprint polygon
            for (let k = 0; k < 3; k++) {
                const hx = vehicle.pos.x + fwdX * hullOffsets[k];
                const hz = vehicle.pos.z + fwdZ * hullOffsets[k];
                const res = circleVsPoly2D(hx, hz, hullR, c.poly);
                if (res) {
                    vehicle.pos.x += res.nx * res.pen;
                    vehicle.pos.z += res.nz * res.pen;
                    hitNx += res.nx;
                    hitNz += res.nz;
                    collided = true;
                }
            }
            continue;
        }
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

    // 2. Dynamic colliders (bins, dump zone gate/props)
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

    // 3. Amasya map bounds (from colliders.json with 12m inner buffer)
    if (vehicle.pos.x < mapBounds.minX) { vehicle.pos.x = mapBounds.minX; hitNx += 1; collided = true; }
    if (vehicle.pos.x > mapBounds.maxX) { vehicle.pos.x = mapBounds.maxX; hitNx -= 1; collided = true; }
    if (vehicle.pos.z < mapBounds.minZ) { vehicle.pos.z = mapBounds.minZ; hitNz += 1; collided = true; }
    if (vehicle.pos.z > mapBounds.maxZ) { vehicle.pos.z = mapBounds.maxZ; hitNz -= 1; collided = true; }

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
        new THREE.MeshBasicMaterial({ color: 0x64748b, transparent: true, opacity: 0.30 })
    );
    const exPos = new THREE.Vector3(-1.05, 0.52, 0.75).applyAxisAngle(new THREE.Vector3(0, 1, 0), vehicle.heading).add(vehicle.pos);
    p.position.copy(exPos);
    scene.add(p);
    exhaustPuffs.push({ mesh: p, life: 0 });
}

let lastExhaustMs = 0;
function updateVehiclePhysics(dt, elapsed) {
    if (state.isAnimating) {
        vehicle.speed *= 0.85;
        audio.updateEngine(0, false);
        return;
    }

    const targetSteer = (input.left ? 1 : 0) - (input.right ? 1 : 0);
    const maxSteer = 0.54;
    const speedFactor = 1 / (1 + Math.abs(vehicle.speed) * 0.05);
    vehicle.steerAngle += (targetSteer * maxSteer * speedFactor - vehicle.steerAngle) * Math.min(1, dt * 8);

    let accel = 0;
    if (vehicle.handbrake) {
        vehicle.speed *= Math.max(0, 1 - dt * 9);
        if (Math.abs(vehicle.speed) < 0.05) vehicle.speed = 0;
    } else {
        if (input.gas) {
            if (vehicle.gear === 'D') accel = 5.6;
            else if (vehicle.gear === 'R') accel = -3.8;
        }
        if (input.brake) {
            if (Math.abs(vehicle.speed) > 0.3) accel = -Math.sign(vehicle.speed) * 13.5;
            else vehicle.speed = 0;
        }
        vehicle.speed += accel * dt;
        if (!input.gas) {
            vehicle.speed *= Math.max(0, 1 - dt * 1.45);
            if (Math.abs(vehicle.speed) < 0.04) vehicle.speed = 0;
        }
        vehicle.speed = Math.max(-vehicle.maxRevSpeed, Math.min(vehicle.maxFwdSpeed, vehicle.speed));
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
    const wheelRot = (vehicle.speed * dt) / 0.50;
    rollingWheels.forEach((w, idx) => {
        const sign = (w.userData && w.userData.rollSign !== undefined) ? w.userData.rollSign : ((idx === 1 || idx === 3) ? -1 : 1);
        w.rotation.x += wheelRot * sign;
    });

    workers.forEach(w => setWorkerRidePose(w, elapsed));

    const nowMs = performance.now();
    if (input.gas && vehicle.gear !== 'N' && !vehicle.handbrake && nowMs - lastExhaustMs > 260) {
        lastExhaustMs = nowMs;
        spawnExhaustPuff();
    }

    const braking = input.brake || vehicle.handbrake;
    brakeLights.forEach(l => l.material.color.setHex(braking ? 0xef4444 : 0x7f1d1d));
    const reversing = vehicle.gear === 'R' && vehicle.speed < -0.05;
    reverseLights.forEach(l => l.material.color.setHex(reversing ? 0xf8fafc : 0x475569));
    if (reversing) audio.playReverseBeep(nowMs);

    const kmh = Math.round(Math.abs(vehicle.speed) * 3.6);
    audio.updateEngine(kmh, input.gas && !vehicle.handbrake && vehicle.gear !== 'N');
    document.getElementById('speed-display').textContent = kmh;
}
