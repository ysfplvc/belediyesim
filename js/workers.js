/**
 * ============================================================
 * 7. ANATOMICALLY NATURAL WORKERS & ZERO-CLIPPING WAYPOINTS
 * ============================================================
 */
function buildArticulatedWorkers() {
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xd9a27c, roughness: 0.68 });
    const beardMat = new THREE.MeshStandardMaterial({ color: 0x2b211a, roughness: 0.9 });
    const scleraMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
    const irisMat = new THREE.MeshBasicMaterial({ color: 0x1e293b });
    const jacketMat = new THREE.MeshStandardMaterial({ color: 0x24303d, roughness: 0.82 });
    const trousersMat = new THREE.MeshStandardMaterial({ color: 0x1e2630, roughness: 0.88 });
    const gloveMat = new THREE.MeshStandardMaterial({ color: 0x1f2428, roughness: 0.9 });
    const bootMat = new THREE.MeshStandardMaterial({ color: 0x18191b, roughness: 0.92 });
    const reflectMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.75, roughness: 0.22 });
    const beltMat = new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.8 });

    const configs = [
        { sideX: 1.34,  vestHex: 0xcbe022, hasBeard: true,  hasHelmet: false, capHex: 0x1e3a5f },
        { sideX: -1.34, vestHex: 0xd4e620, hasBeard: false, hasHelmet: true,  capHex: 0xeab308 }
    ];

    configs.forEach((cfg, idx) => {
        const root = new THREE.Group();
        const vestMat = new THREE.MeshStandardMaterial({ color: cfg.vestHex, roughness: 0.52 });

        const pelvis = new THREE.Group();
        pelvis.position.y = 0.90;
        root.add(pelvis);

        pelvis.add(new THREE.Mesh(new THREE.CylinderGeometry(0.155, 0.165, 0.17, 12), trousersMat));
        const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.165, 0.165, 0.05, 12), beltMat);
        belt.position.y = 0.07;
        pelvis.add(belt);

        const torsoGroup = new THREE.Group();
        torsoGroup.position.y = 0.085;
        pelvis.add(torsoGroup);

        const chest = new THREE.Mesh(new THREE.CylinderGeometry(0.195, 0.16, 0.48, 12), vestMat);
        chest.position.y = 0.24;
        chest.scale.set(1.04, 1, 0.72);
        chest.castShadow = true;
        torsoGroup.add(chest);

        [0.14, 0.28].forEach(sy => {
            const hStripe = new THREE.Mesh(new THREE.CylinderGeometry(0.192, 0.182, 0.04, 12), reflectMat);
            hStripe.position.y = sy;
            hStripe.scale.set(1.05, 1, 0.74);
            torsoGroup.add(hStripe);
        });
        [-0.09, 0.09].forEach(sx => {
            const vStripe = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.44, 0.29), reflectMat);
            vStripe.position.set(sx, 0.25, 0);
            torsoGroup.add(vStripe);
        });

        const headGroup = new THREE.Group();
        headGroup.position.y = 0.50;
        torsoGroup.add(headGroup);

        const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.066, 0.10, 10), skinMat);
        neck.position.y = 0.04;
        headGroup.add(neck);

        const head = new THREE.Mesh(new THREE.SphereGeometry(0.112, 12, 10), skinMat);
        head.position.y = 0.17;
        head.scale.set(0.92, 1.12, 0.96);
        head.castShadow = true;
        headGroup.add(head);

        [-0.102, 0.102].forEach(ex => {
            const ear = new THREE.Mesh(new THREE.SphereGeometry(0.022, 6, 6), skinMat);
            ear.position.set(ex, 0.17, 0);
            headGroup.add(ear);
        });
        [-0.038, 0.038].forEach(ex => {
            const eye = new THREE.Mesh(new THREE.SphereGeometry(0.014, 6, 6), scleraMat);
            eye.position.set(ex, 0.19, 0.094);
            headGroup.add(eye);
            const iris = new THREE.Mesh(new THREE.SphereGeometry(0.008, 6, 6), irisMat);
            iris.position.set(ex, 0.19, 0.106);
            headGroup.add(iris);
        });

        if (cfg.hasBeard) {
            const beard = new THREE.Mesh(new THREE.SphereGeometry(0.094, 10, 8), beardMat);
            beard.position.set(0, 0.115, 0.034);
            beard.scale.set(0.92, 0.65, 0.85);
            headGroup.add(beard);
        }

        const capMat = new THREE.MeshStandardMaterial({ color: cfg.capHex, roughness: 0.45 });
        if (cfg.hasHelmet) {
            const dome = new THREE.Mesh(new THREE.SphereGeometry(0.125, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), capMat);
            dome.position.y = 0.20;
            headGroup.add(dome);
            const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.138, 0.142, 0.018, 12), capMat);
            brim.position.set(0, 0.21, 0.024);
            headGroup.add(brim);
        } else {
            const capTop = new THREE.Mesh(new THREE.SphereGeometry(0.118, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), capMat);
            capTop.position.y = 0.205;
            headGroup.add(capTop);
            const visor = new THREE.Mesh(new THREE.BoxGeometry(0.145, 0.018, 0.105), capMat);
            visor.position.set(0, 0.215, 0.108);
            headGroup.add(visor);
        }

        function makeArm(side) {
            const shoulder = new THREE.Group();
            shoulder.position.set(side * 0.225, 0.43, 0);
            torsoGroup.add(shoulder);
            shoulder.add(new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), jacketMat));
            const upperArm = new THREE.Mesh(new THREE.CylinderGeometry(0.054, 0.046, 0.27, 8), jacketMat);
            upperArm.position.y = -0.135;
            upperArm.castShadow = true;
            shoulder.add(upperArm);

            const elbow = new THREE.Group();
            elbow.position.y = -0.27;
            shoulder.add(elbow);
            elbow.add(new THREE.Mesh(new THREE.SphereGeometry(0.046, 8, 8), jacketMat));
            const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.036, 0.24, 8), jacketMat);
            forearm.position.y = -0.12;
            elbow.add(forearm);
            const hand = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.092, 0.046), gloveMat);
            hand.position.y = -0.265;
            elbow.add(hand);
            return { shoulder, elbow };
        }
        const leftArm = makeArm(-1);
        const rightArm = makeArm(1);

        function makeLeg(side) {
            const hip = new THREE.Group();
            hip.position.set(side * 0.092, -0.05, 0);
            pelvis.add(hip);
            hip.add(new THREE.Mesh(new THREE.SphereGeometry(0.072, 8, 8), trousersMat));
            const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.06, 0.41, 8), trousersMat);
            thigh.position.y = -0.205;
            thigh.castShadow = true;
            hip.add(thigh);

            const knee = new THREE.Group();
            knee.position.y = -0.41;
            hip.add(knee);
            knee.add(new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), trousersMat));
            const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.046, 0.38, 8), trousersMat);
            shin.position.y = -0.19;
            shin.castShadow = true;
            knee.add(shin);
            const boot = new THREE.Mesh(new THREE.BoxGeometry(0.094, 0.095, 0.21), bootMat);
            boot.position.set(0, -0.40, 0.045);
            knee.add(boot);
            return { hip, knee };
        }
        const leftLeg = makeLeg(-1);
        const rightLeg = makeLeg(1);

        const mountLocal = new THREE.Vector3(cfg.sideX, -2.23, -0.96);
        tailgateBody.add(root);
        root.position.copy(mountLocal);
        root.rotation.y = 0;

        workers.push({
            id: idx,
            side: cfg.sideX > 0 ? 1 : -1,
            group: root,
            pelvis, torsoGroup, headGroup,
            leftArm, rightArm, leftLeg, rightLeg,
            mountLocal,
            walkPhase: 0
        });
    });
}

// Convert truck-local (x, z) to world Vector3 at Y = 0.05
function truckLocalToWorldXZ(lx, lz) {
    const cos = Math.cos(vehicle.heading);
    const sin = Math.sin(vehicle.heading);
    return new THREE.Vector3(
        vehicle.pos.x + lx * cos + lz * sin,
        0.05,
        vehicle.pos.z - lx * sin + lz * cos
    );
}

function worldToTruckLocalXZ(wp) {
    const dx = wp.x - vehicle.pos.x;
    const dz = wp.z - vehicle.pos.z;
    const cos = Math.cos(vehicle.heading);
    const sin = Math.sin(vehicle.heading);
    return {
        x: dx * cos - dz * sin,
        z: dx * sin + dz * cos
    };
}

// Hard per-frame truck-OBB exclusion constraint so workers NEVER clip inside the truck!
function enforceWorkerTruckExclusion(pos) {
    const loc = worldToTruckLocalXZ(pos);
    const minX = -1.56, maxX = 1.56, minZ = -4.25, maxZ = 3.95;
    if (loc.x > minX && loc.x < maxX && loc.z > minZ && loc.z < maxZ) {
        const dL = Math.abs(loc.x - minX);
        const dR = Math.abs(maxX - loc.x);
        const dB = Math.abs(loc.z - minZ);
        const dF = Math.abs(maxZ - loc.z);
        const m = Math.min(dL, dR, dB, dF);
        if (m === dL) loc.x = minX;
        else if (m === dR) loc.x = maxX;
        else if (m === dB) loc.z = minZ;
        else loc.z = maxZ;
        const pushed = truckLocalToWorldXZ(loc.x, loc.z);
        pos.x = pushed.x;
        pos.z = pushed.z;
    }
}

// Multi-waypoint exterior path builder around truck perimeter
function buildExteriorPath(startW, endW) {
    const s = worldToTruckLocalXZ(startW);
    const e = worldToTruckLocalXZ(endW);
    const pts = [];

    const sameSide = (s.x * e.x > 0) && Math.abs(s.x) > 1.5 && Math.abs(e.x) > 1.5;
    const bothBehind = s.z <= -4.3 && e.z <= -4.3;

    if (!sameSide && !bothBehind) {
        if (s.z > -4.3) {
            const sSide = s.x >= 0 ? 1.95 : -1.95;
            pts.push(truckLocalToWorldXZ(sSide, Math.min(s.z, -3.15)));
            pts.push(truckLocalToWorldXZ(sSide, -4.65));
        }
        if (e.z > -4.3) {
            const eSide = e.x >= 0 ? 1.95 : -1.95;
            pts.push(truckLocalToWorldXZ(eSide, -4.65));
            pts.push(truckLocalToWorldXZ(eSide, e.z));
        }
    }
    pts.push(endW.clone());
    return pts;
}

// Smooth per-joint rotation & scalar interpolation helpers for lifelike animation blending
function _lerpVal(cur, tgt, alpha) {
    return cur + (tgt - cur) * Math.min(1, alpha);
}
function _lerpRot(obj, tx, ty, tz, alpha) {
    if (!obj) return;
    const a = Math.min(1, alpha);
    obj.rotation.x += (tx - obj.rotation.x) * a;
    obj.rotation.y += (ty - obj.rotation.y) * a;
    obj.rotation.z += (tz - obj.rotation.z) * a;
}

// Pure distance-driven walk & push pose updater (ALWAYS animates legs & arms proportionally to stepDist!)
function applyWorkerWalkPose(w, stepDist, dt, isPushing) {
    w.walkPhase += stepDist * 3.6;
    const s = Math.sin(w.walkPhase);
    const c = Math.cos(w.walkPhase);
    const baseY = w.pelvisBaseY || 0.90;
    const k = Math.min(1, dt * 15);

    const targetPelvisY = baseY + Math.abs(c) * 0.042 - (isPushing ? 0.04 : 0);
    w.pelvis.position.y = _lerpVal(w.pelvis.position.y, targetPelvisY, k);
    _lerpRot(w.pelvis, isPushing ? 0.08 : 0.0, s * 0.065, s * 0.05, k);
    _lerpRot(w.torsoGroup, isPushing ? 0.30 : 0.07, -s * 0.12, -s * 0.038, k);
    _lerpRot(w.headGroup, isPushing ? -0.20 : -0.02, s * 0.04, 0, k);

    const strideAmp = isPushing ? 0.64 : 0.60;
    _lerpRot(w.leftLeg.hip, s * strideAmp, 0, 0, k);
    _lerpRot(w.leftLeg.knee, 0.06 + Math.max(0, -c) * 0.90, 0, 0, k);
    _lerpRot(w.rightLeg.hip, -s * strideAmp, 0, 0, k);
    _lerpRot(w.rightLeg.knee, 0.06 + Math.max(0, c) * 0.90, 0, 0, k);

    if (isPushing) {
        const pushBob = Math.sin(w.walkPhase * 2) * 0.055;
        _lerpRot(w.leftArm.shoulder, -1.18 + pushBob, 0.06, 0.06, k);
        _lerpRot(w.leftArm.elbow, -0.38 - pushBob, 0, 0, k);
        _lerpRot(w.rightArm.shoulder, -1.18 + pushBob, -0.06, -0.06, k);
        _lerpRot(w.rightArm.elbow, -0.38 - pushBob, 0, 0, k);
    } else {
        _lerpRot(w.leftArm.shoulder, -s * 0.54, 0, 0.05, k);
        _lerpRot(w.leftArm.elbow, -0.22 - Math.max(0, -s) * 0.46, 0, 0, k);
        _lerpRot(w.rightArm.shoulder, s * 0.54, 0, -0.05, k);
        _lerpRot(w.rightArm.elbow, -0.22 - Math.max(0, s) * 0.46, 0, 0, k);
    }
}

// Distance-driven fluid procedural walk & push cycle (smooth joint blending, zero foot sliding!)
function stepWorkerAlongPath(w, path, speed, dt, isPushing) {
    if (!path || path.length === 0) return true;
    const target = path[0];
    const dx = target.x - w.group.position.x;
    const dz = target.z - w.group.position.z;
    const dist = Math.hypot(dx, dz);

    if (dist < 0.08) {
        path.shift();
        return path.length === 0;
    }

    const step = Math.min(dist, speed * dt);
    w.group.position.x += (dx / dist) * step;
    w.group.position.z += (dz / dist) * step;
    w.group.position.y = _lerpVal(w.group.position.y, 0.05, dt * 8);
    enforceWorkerTruckExclusion(w.group.position);

    const targetHeading = Math.atan2(dx, dz);
    w.group.rotation.y = lerpAngle(w.group.rotation.y, targetHeading, dt * 11);

    applyWorkerWalkPose(w, step, dt, isPushing);
    return false;
}

function setWorkerRidePose(w, elapsed) {
    const baseY = w.pelvisBaseY || 0.90;
    const spdRatio = Math.min(1, Math.abs(vehicle.speed) / 9.0);
    const roadBump = Math.sin(elapsed * 9.5 + w.id * 1.9) * 0.012 * spdRatio;
    const breath = Math.sin(elapsed * 2.4 + w.id * 1.4) * 0.012;
    const sway = Math.sin(elapsed * 3.8 + w.id) * 0.022 + vehicle.roll * 0.85;
    const k = 0.16;

    // Slightly crouched athletic stance absorbing road bumps on the rear footboard
    w.pelvis.position.y = _lerpVal(w.pelvis.position.y, baseY - 0.018 + roadBump, k);
    _lerpRot(w.pelvis, 0.04, 0, -sway * 0.35, k);
    _lerpRot(w.torsoGroup, 0.05 + breath - vehicle.pitch * 0.65, w.side * 0.14, sway, k);
    _lerpRot(w.headGroup, -0.04, Math.sin(elapsed * 0.85 + w.id * 2.2) * 0.24, -sway * 0.4, k);

    // Slight knee bend for dynamic balance
    _lerpRot(w.leftLeg.hip, -0.10, 0, -0.03, k);
    _lerpRot(w.leftLeg.knee, 0.20, 0, 0, k);
    _lerpRot(w.rightLeg.hip, -0.10, 0, 0.03, k);
    _lerpRot(w.rightLeg.knee, 0.20, 0, 0, k);

    // Inner arm (toward truck center X=0) reaches forward & inward to grip GrabRail_L / GrabRail_R
    const innerArm = w.side > 0 ? w.leftArm : w.rightArm;
    const outerArm = w.side > 0 ? w.rightArm : w.leftArm;
    _lerpRot(innerArm.shoulder, -1.36, -w.side * 0.22, w.side * 0.16, k);
    _lerpRot(innerArm.elbow, -0.62, 0, 0, k);
    // Outer arm relaxed with subtle dynamic balance swing
    _lerpRot(outerArm.shoulder, -0.16 + Math.sin(elapsed * 3.2 + w.id) * 0.05, 0, -w.side * (0.14 + Math.abs(vehicle.roll) * 0.6), k);
    _lerpRot(outerArm.elbow, -0.30, 0, 0, k);
}

function setWorkerOperateControlPose(w, elapsed) {
    const baseY = w.pelvisBaseY || 0.90;
    const k = 0.16;
    const leverPull = Math.sin(elapsed * 4.8) * 0.14;
    const glance = Math.sin(elapsed * 1.8) * 0.22;

    w.pelvis.position.y = _lerpVal(w.pelvis.position.y, baseY - 0.01, k);
    _lerpRot(w.pelvis, 0.02, 0.08, 0.03, k);
    _lerpRot(w.torsoGroup, 0.10, -0.12, 0, k);
    _lerpRot(w.headGroup, -0.14, -0.28 + glance, 0, k);
    _lerpRot(w.leftLeg.hip, -0.05, 0, -0.04, k);
    _lerpRot(w.leftLeg.knee, 0.10, 0, 0, k);
    _lerpRot(w.rightLeg.hip, 0.04, 0, 0.04, k);
    _lerpRot(w.rightLeg.knee, 0.06, 0, 0, k);

    // Active hydraulic lever actuation with right hand, left hand braced
    _lerpRot(w.rightArm.shoulder, -1.12 + leverPull, -0.08, 0.12, k);
    _lerpRot(w.rightArm.elbow, -0.52 - leverPull * 0.6, 0, 0, k);
    _lerpRot(w.leftArm.shoulder, -0.28, 0, -0.10, k);
    _lerpRot(w.leftArm.elbow, -0.35, 0, 0, k);
}

function setWorkerWatchPose(w, elapsed, wave) {
    const baseY = w.pelvisBaseY || 0.90;
    const k = 0.14;
    const shift = Math.sin(elapsed * 1.6 + w.id) * 0.035;
    const breath = Math.sin(elapsed * 2.6 + w.id) * 0.015;

    w.pelvis.position.y = _lerpVal(w.pelvis.position.y, baseY + Math.sin(elapsed * 2.6) * 0.008, k);
    _lerpRot(w.pelvis, 0, 0, shift, k);
    _lerpRot(w.torsoGroup, breath, Math.sin(elapsed * 1.1) * 0.06, -shift * 0.5, k);
    _lerpRot(w.headGroup, -0.20, Math.sin(elapsed * 1.4 + w.id) * 0.14, 0, k);
    _lerpRot(w.leftLeg.hip, -0.03, 0, -0.04, k);
    _lerpRot(w.leftLeg.knee, 0.08, 0, 0, k);
    _lerpRot(w.rightLeg.hip, -0.03, 0, 0.04, k);
    _lerpRot(w.rightLeg.knee, 0.08, 0, 0, k);
    _lerpRot(w.leftArm.shoulder, -0.08, 0, -0.10, k);
    _lerpRot(w.leftArm.elbow, -0.18, 0, 0, k);

    if (wave) {
        _lerpRot(w.rightArm.shoulder, -2.55, 0, 0.32 + Math.sin(elapsed * 11) * 0.24, 0.25);
        _lerpRot(w.rightArm.elbow, -0.45 + Math.sin(elapsed * 11) * 0.22, 0, 0, 0.25);
    } else {
        _lerpRot(w.rightArm.shoulder, -0.08, 0, 0.10, k);
        _lerpRot(w.rightArm.elbow, -0.18, 0, 0, k);
    }
}
