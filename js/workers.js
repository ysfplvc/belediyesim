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
    const jacketMat = attachWinterWeatheringShader(new THREE.MeshStandardMaterial({ color: 0x24303d, roughness: 0.82 }), {
        splashMaxY: 0.42, splashStrength: 0.22, snowTopStrength: 0.06, isWorker: true, tag: 'worker_win'
    });
    const trousersMat = attachWinterWeatheringShader(new THREE.MeshStandardMaterial({ color: 0x1e2630, roughness: 0.88 }), {
        splashMaxY: 0.42, splashStrength: 0.28, snowTopStrength: 0.04, isWorker: true, tag: 'worker_win'
    });
    const gloveMat = new THREE.MeshStandardMaterial({ color: 0x1f2428, roughness: 0.9 });
    const bootMat = attachWinterWeatheringShader(new THREE.MeshStandardMaterial({ color: 0x18191b, roughness: 0.92 }), {
        splashMaxY: 0.42, splashStrength: 0.34, snowTopStrength: 0.05, isWorker: true, tag: 'worker_win'
    });
    const reflectMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.75, roughness: 0.22 });
    const beltMat = new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.8 });

    const configs = [
        { sideX: 1.34,  vestHex: 0xcbe022, hasBeard: true,  hasHelmet: false, capHex: 0x1e3a5f },
        { sideX: -1.34, vestHex: 0xd4e620, hasBeard: false, hasHelmet: true,  capHex: 0xeab308 }
    ];

    configs.forEach((cfg, idx) => {
        const root = new THREE.Group();
        const vestMat = registerSnowMaterial(new THREE.MeshStandardMaterial({ color: cfg.vestHex, roughness: 0.52 }), {
            label: `procWorkerVest[${idx}]`, snowColor: 0x9fb08a, snowBlend: 0.24, snowRoughness: 0.72
        });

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

// Konteynerin icinden gecmemek icin yolu, konteyneri saran cemberin (yaricap clearR) uzerinden dolastirir.
// Hedef cemberin icindeyse (itme kolu) gorevli once dogru tarafa dolanir, ancak ondan sonra yaklasir.
function avoidPointInPath(startW, pathPts, obstacleW, clearR = 1.18) {
    if (!pathPts || !pathPts.length || !obstacleW) return pathPts;
    const ox = obstacleW.x, oz = obstacleW.z;
    const segDist = (ax, az, bx, bz) => {
        const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz;
        const t = l2 > 1e-6 ? Math.max(0, Math.min(1, ((ox - ax) * dx + (oz - az) * dz) / l2)) : 0;
        return Math.hypot(ax + dx * t - ox, az + dz * t - oz);
    };
    const inTruck = p => {
        const l = worldToTruckLocalXZ(p);
        return Math.abs(l.x) < 1.65 && l.z > -4.35 && l.z < 4.0;
    };
    // a0'dan a1'e dir yonunde cember uzerindeki ara noktalar
    const arc = (a0, a1, dir) => {
        const TAU = Math.PI * 2;
        const sweep = ((dir * (a1 - a0)) % TAU + TAU) % TAU;
        const n = Math.max(1, Math.ceil(sweep / 0.45));
        const pts = [];
        for (let i = 0; i <= n; i++) {
            const a = a0 + dir * sweep * i / n;
            pts.push(new THREE.Vector3(ox + Math.cos(a) * clearR, 0.05, oz + Math.sin(a) * clearR));
        }
        pts.cost = sweep + pts.filter(inTruck).length * 10;
        return pts;
    };
    const out = [];
    let prev = startW;
    for (let i = 0; i < pathPts.length; i++) {
        const cur = pathPts[i];
        const dPrev = Math.hypot(prev.x - ox, prev.z - oz), dCur = Math.hypot(cur.x - ox, cur.z - oz);
        const need = Math.min(clearR, dPrev, dCur) - 0.02;            // uclardan daha yakina girme
        if (dPrev > 0.05 && dCur > 0.05 && segDist(prev.x, prev.z, cur.x, cur.z) < need) {
            const a0 = Math.atan2(prev.z - oz, prev.x - ox), a1 = Math.atan2(cur.z - oz, cur.x - ox);
            const l = arc(a0, a1, 1), r = arc(a0, a1, -1);
            const pts = l.cost <= r.cost ? l : r;
            // Uzaktan gelirken cembere teget gir: dogrudan gorulebilen ilk noktalari atla
            let from = 0;
            while (from < pts.length - 1 && segDist(prev.x, prev.z, pts[from + 1].x, pts[from + 1].z) >= Math.min(clearR * 0.96, dPrev - 0.02)) from++;
            for (let k = from; k < pts.length; k++) { enforceWorkerTruckExclusion(pts[k]); out.push(pts[k]); }
        }
        out.push(cur);
        prev = cur;
    }
    return out;
}

// Smooth per-joint rotation & scalar interpolation helpers for lifelike animation blending
// Basamaktan yere yumusak inis: board = basamaktaki dunya konumu (doldurulur), to = ayagin basacagi yer. Her karede cagrilan islev doner.
function workerStepDown(w, board, to) {
    const g = w.group;
    g.getWorldPosition(board);
    const toY = walkGroundY(to.x, to.z), h = Math.atan2(to.x - board.x, to.z - board.z);
    scene.add(g);
    g.position.copy(board);
    g.rotation.set(0, vehicle.heading, 0);
    let u = 0;
    return dt => {
        u = Math.min(1, u + dt / 0.34);
        g.position.set(board.x + (to.x - board.x) * u, board.y + (toY - board.y) * u * u, board.z + (to.z - board.z) * u);
        g.rotation.y = lerpAngle(g.rotation.y, h, dt * 9);
        applyWorkerWalkPose(w, dt * 1.8, dt, false);
        return u >= 1;
    };
}
// Yerden basamaga cikis; bitince gorevli arka kapaga baglanir
function workerStepUp(w, board) {
    const g = w.group, from = g.position.clone();
    let u = 0;
    return dt => {
        u = Math.min(1, u + dt / 0.30);
        g.position.lerpVectors(from, board, u * u * (3 - 2 * u));
        g.rotation.y = lerpAngle(g.rotation.y, vehicle.heading, dt * 12);
        applyWorkerWalkPose(w, dt * 1.4, dt, false);
        if (u < 1) return false;
        tailgateBody.add(g);
        g.position.copy(w.mountLocal);
        g.rotation.set(0, 0, 0);
        return true;
    };
}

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
// isPulling: yuk arkada, kollar geriye uzanir
function applyWorkerWalkPose(w, stepDist, dt, isPushing, isPulling) {
    const prevStepIdx = Math.floor((w.walkPhase || 0) / Math.PI);
    w.walkPhase += stepDist * 3.6;
    const nextStepIdx = Math.floor(w.walkPhase / Math.PI);
    if (nextStepIdx !== prevStepIdx && state.weather === 2 && typeof SnowField !== 'undefined' && SnowField.ready && w.group && w.group.parent === scene) {
        const footSide = (nextStepIdx % 2 === 0) ? -1 : 1;
        const wy = w.group.rotation.y;
        const fx = Math.sin(wy), fz = Math.cos(wy);
        const rx = Math.cos(wy), rz = -Math.sin(wy);
        SnowField.carveFootprint(
            w.group.position.x + rx * (footSide * 0.12),
            w.group.position.z + rz * (footSide * 0.12),
            fx, fz
        );
    }
    const s = Math.sin(w.walkPhase);
    const c = Math.cos(w.walkPhase);
    const baseY = w.pelvisBaseY || 0.90;
    const k = Math.min(1, dt * 15);

    const targetPelvisY = baseY + Math.abs(c) * 0.042 - (isPushing ? 0.04 : 0);
    w.pelvis.position.y = _lerpVal(w.pelvis.position.y, targetPelvisY, k);
    _lerpRot(w.pelvis, isPushing ? 0.08 : 0.0, s * 0.065, s * 0.05, k);
    _lerpRot(w.torsoGroup, isPushing ? 0.30 : (isPulling ? 0.24 : 0.07), -s * 0.12, -s * 0.038, k);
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
    } else if (isPulling) {
        const bob = Math.sin(w.walkPhase * 2) * 0.04;
        _lerpRot(w.leftArm.shoulder, 0.98 + bob, 0, 0.10, k);
        _lerpRot(w.leftArm.elbow, -0.10, 0, 0, k);
        _lerpRot(w.rightArm.shoulder, 0.98 + bob, 0, -0.10, k);
        _lerpRot(w.rightArm.elbow, -0.10, 0, 0, k);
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

    const arriveR = path.length > 1 ? 0.22 : 0.09;
    if (dist < arriveR) {
        path.shift();
        return path.length === 0;
    }

    const step = Math.min(dist, speed * dt);
    w.group.position.x += (dx / dist) * step;
    w.group.position.z += (dz / dist) * step;
    w.group.position.y = _lerpVal(w.group.position.y, walkGroundY(w.group.position.x, w.group.position.z), dt * 12);
    enforceWorkerTruckExclusion(w.group.position);

    const targetHeading = Math.atan2(dx, dz);
    w.group.rotation.y = lerpAngle(w.group.rotation.y, targetHeading, dt * 11);

    applyWorkerWalkPose(w, step, dt, isPushing);
    return false;
}

// Iki kemikli ters kinematik (IK): el, tutunma demirindeki noktaya kilitlenir; govde sallansa da el demirde kalir
const _ikT = new THREE.Vector3(), _ikV = new THREE.Vector3(), _ikF = new THREE.Vector3(), _ikQ = new THREE.Quaternion();
const _ikX = new THREE.Vector3(1, 0, 0);
function _gripRailIK(w, arm, alpha) {
    const torso = arm.shoulder.parent;
    w.group.updateWorldMatrix(true, false);
    w.pelvis.updateWorldMatrix(false, true);
    _ikT.copy(w.railGrip);
    w.group.parent.localToWorld(_ikT);
    torso.worldToLocal(_ikT).sub(arm.shoulder.position);
    const up = arm.elbow.position;
    _ikF.set(up.x > 0 ? -0.004 : 0.004, -0.322, 0); // dirsekten avuc ortasina
    const a = up.length(), b = _ikF.length();
    const d = Math.max(0.12, Math.min(a + b - 0.004, _ikT.length()));
    const bend = -Math.acos(Math.max(-1, Math.min(1, (d * d - a * a - b * b) / (2 * a * b))));
    _ikV.copy(_ikF).applyAxisAngle(_ikX, bend).add(up).normalize();
    _ikQ.setFromUnitVectors(_ikV, _ikT.normalize());
    arm.shoulder.quaternion.slerp(_ikQ, alpha);
    _lerpRot(arm.elbow, bend, 0, 0, alpha);
}

function setWorkerRidePose(w, elapsed, dt) {
    const stepDt = Math.min(0.05, Math.max(0.004, (typeof dt === 'number' && dt > 0) ? dt : 0.016));
    const baseY = w.pelvisBaseY || 0.90;
    const isLeftWorker = w.side > 0;
    const absSpd = Math.abs(vehicle.speed || 0);
    const spdNorm = Math.min(1.0, absSpd / 11.0);
    const suspRearVel = (vehicle.susp && vehicle.susp.vel) ? 0.5 * (vehicle.susp.vel[2] + vehicle.susp.vel[3]) : 0;

    // 1. Frame-rate-independent second-order spring inertia (visibly reacts to turns, braking, launch & bumps!)
    if (w._latPos === undefined) {
        w._latPos = 0; w._latVel = 0;
        w._lonPos = 0; w._lonVel = 0;
        w._bobPos = 0; w._bobVel = 0;
        w._headTargetYaw = 0; w._headNextLook = 0;
    }

    const yawRateApprox = (Math.abs(vehicle.speed || 0) > 0.2) ? ((vehicle.speed / 3.6) * Math.tan(vehicle.steerAngle || 0)) : 0;
    const rawLatForce = Math.max(-0.55, Math.min(0.55, yawRateApprox * Math.min(1.2, absSpd / 6.0) * 0.42 + (vehicle.lateralSlip || 0) * 0.095));
    const rawLonForce = Math.max(-0.42, Math.min(0.42, (vehicle.lastAccel || 0) * 0.085));
    const rawBumpForce = Math.max(-0.085, Math.min(0.045, -suspRearVel * 0.068));

    // Spring-damper integration (natural heavy human mass follow-through & rebound)
    w._latVel += (26.0 * (rawLatForce - w._latPos) - 7.8 * w._latVel) * stepDt;
    w._latPos = Math.max(-0.48, Math.min(0.48, w._latPos + w._latVel * stepDt));

    w._lonVel += (30.0 * (rawLonForce - w._lonPos) - 8.4 * w._lonVel) * stepDt;
    w._lonPos = Math.max(-0.38, Math.min(0.38, w._lonPos + w._lonVel * stepDt));

    w._bobVel += (52.0 * (rawBumpForce - w._bobPos) - 10.2 * w._bobVel) * stepDt;
    w._bobPos = Math.max(-0.085, Math.min(0.035, w._bobPos + w._bobVel * stepDt));

    const k = 1.0 - Math.exp(-stepDt * 11.0);
    const kHead = 1.0 - Math.exp(-stepDt * 5.2);

    // 2. Distinct natural stance angle per worker (breaks mirrored mannequin silhouette!)
    if (w.group && w.group.parent === tailgateBody) {
        const stanceYaw = isLeftWorker ? -0.34 : 0.24;
        w.group.rotation.y = _lerpVal(w.group.rotation.y, stanceYaw, k);
    }

    // Natural breathing, weight-shift at standstill & road vibration rhythm
    const breath = Math.sin(elapsed * (isLeftWorker ? 1.95 : 2.25) + w.id * 2.2) * 0.026;
    const weightShift = Math.sin(elapsed * (isLeftWorker ? 0.68 : 0.82) + w.id * 2.7) * (absSpd < 0.6 ? 0.085 : 0.045);
    const roadPulse = Math.sin(elapsed * 8.2 + w.id * 1.9) * 0.012 * spdNorm;
    const braceDrop = Math.abs(w._latPos) * 0.075 + Math.max(0, -w._lonPos) * 0.095;

    // Pelvis visibly pumps down over bumps & under braking (boots remain planted on footboard!)
    const pelvisDrop = 0.044 + braceDrop - w._bobPos + Math.abs(roadPulse) * 0.6;
    w.pelvis.position.y = _lerpVal(w.pelvis.position.y, baseY - pelvisDrop, k);
    _lerpRot(
        w.pelvis,
        0.06 - w._lonPos * 0.42,
        w.side * 0.10 + weightShift * 0.75,
        -w._latPos * 0.45 - (vehicle.roll || 0) * 0.45 + weightShift * 0.45,
        k
    );

    // Torso clearly leans into/against turns, pitches forward on braking, rocks back on launch
    const torsoPitch = (isLeftWorker ? 0.11 : 0.08) + breath - w._lonPos * 0.72 - (vehicle.pitch || 0) * 0.55;
    const torsoYaw = w.side * (isLeftWorker ? 0.18 : 0.12) - w._latPos * 0.45 + weightShift * 0.55;
    const torsoRoll = w._latPos * 0.68 + (vehicle.roll || 0) * 0.68 + weightShift * 0.70;
    _lerpRot(w.torsoGroup, torsoPitch, torsoYaw, torsoRoll, k);

    // 3. Intentional, human head glances (hold-and-look timing -> scans sidewalks & turns, NOT a metronome!)
    if (elapsed >= w._headNextLook) {
        w._headNextLook = elapsed + 1.4 + Math.random() * 2.2;
        const r = Math.random();
        // Bias glances outward toward sidewalks (looking for bins) with occasional forward/partner check
        if (r < 0.52) w._headTargetYaw = w.side * (0.34 + Math.random() * 0.34);
        else if (r < 0.80) w._headTargetYaw = (Math.random() - 0.5) * 0.24;
        else w._headTargetYaw = -w.side * (0.28 + Math.random() * 0.24);
    }
    const turnLook = (vehicle.steerAngle || 0) * 0.75;
    const headPitch = -0.05 + Math.max(0, -w._lonPos) * 0.48 + Math.sin(elapsed * 1.1 + w.id) * 0.05;
    const headYaw = Math.max(-0.78, Math.min(0.78, w._headTargetYaw + turnLook));
    _lerpRot(w.headGroup, headPitch, headYaw, -torsoRoll * 0.50, kHead);

    // 4. Athletic shock-absorbing knees (clearly visible bend & bump compression!)
    const innerLeg = isLeftWorker ? w.leftLeg : w.rightLeg;
    const outerLeg = isLeftWorker ? w.rightLeg : w.leftLeg;
    const kneeFlex = 0.34 + Math.max(0, -w._bobPos) * 5.8 + braceDrop * 3.2;
    const shiftBend = weightShift * 0.75;
    _lerpRot(innerLeg.hip, -0.22 - kneeFlex * 0.52 + shiftBend, 0, -w.side * 0.06, k);
    _lerpRot(innerLeg.knee, Math.min(0.88, kneeFlex + 0.08 - shiftBend), 0, 0, k);
    _lerpRot(outerLeg.hip, -0.14 - kneeFlex * 0.44 - shiftBend, 0, w.side * 0.075, k);
    _lerpRot(outerLeg.knee, Math.min(0.82, kneeFlex * 0.86 + shiftBend), 0, 0, k);

    // 5. Inner arm firmly anchored to vertical GrabRail; outer arm gives clear distinct character & balance!
    const innerArm = isLeftWorker ? w.leftArm : w.rightArm;
    const outerArm = isLeftWorker ? w.rightArm : w.leftArm;
    const gripTension = Math.abs(w._latPos) * 0.38 + Math.abs(w._lonPos) * 0.45;
    if (w.railGrip && w.group.parent === tailgateBody) {
        _gripRailIK(w, innerArm, 1.0 - Math.exp(-stepDt * 20.0));
    } else {
        _lerpRot(innerArm.shoulder, -0.78 - gripTension * 0.26, -w.side * 0.26, -w.side * 0.14, k);
        _lerpRot(innerArm.elbow, -1.08 + gripTension * 0.22, 0, 0, k);
    }

    if (isLeftWorker) {
        // Left worker: relaxed hand resting near hip/belt, swings slightly to counterbalance turns & braking
        _lerpRot(
            outerArm.shoulder,
            -0.24 + w._lonPos * 0.72 + Math.sin(elapsed * 1.85) * 0.05,
            0.14,
            -0.26 - w._latPos * 0.65 - weightShift * 0.55,
            k
        );
        _lerpRot(outerArm.elbow, -0.82 - Math.abs(w._latPos) * 0.25 + w._lonPos * 0.28, 0, 0, k);
    } else {
        // Right worker: looser counterbalance arm with clear turn/braking swing
        _lerpRot(
            outerArm.shoulder,
            0.08 + w._lonPos * 0.88 + Math.sin(elapsed * 2.1 + 1.3) * 0.07,
            -0.08,
            0.22 - w._latPos * 0.82 + weightShift * 0.65,
            k
        );
        _lerpRot(outerArm.elbow, -0.44 - Math.abs(w._latPos) * 0.35 - Math.max(0, -w._lonPos) * 0.32, 0, 0, k);
    }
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

// Gorevli modelinin bagimsiz kopyasi (kendi iskeletiyle). Kollar/bacaklar workers[] ile ayni adlarla baglanir.
function cloneWorkerRig(src, id) {
    const group = src.clone(true), n = s => group.getObjectByName(s);
    group.traverse(o => {
        if (!o.isSkinnedMesh) return;
        o.bind(new THREE.Skeleton(o.skeleton.bones.map(b => n(b.name)), o.skeleton.boneInverses), o.bindMatrix);
        o.frustumCulled = false;
    });
    const rig = {
        id, group, walkPhase: 0, pelvis: n('Pelvis'), torsoGroup: n('Torso'), headGroup: n('Head'),
        leftArm: { shoulder: n('Shoulder_R'), elbow: n('Elbow_R') }, rightArm: { shoulder: n('Shoulder_L'), elbow: n('Elbow_L') },
        leftLeg: { hip: n('Hip_R'), knee: n('Knee_R') }, rightLeg: { hip: n('Hip_L'), knee: n('Knee_L') }
    };
    rig.pelvisBaseY = rig.pelvis.position.y;
    return rig;
}

// Koltukta oturus; eller dizde. Arac sallandikca bas ve govde hafifce oynar
function setWorkerSeatedPose(w, elapsed, k) {
    const sway = Math.max(-0.10, Math.min(0.10, (vehicle.lateralSlip || 0) * 0.05 + (vehicle.steerAngle || 0) * Math.min(1, Math.abs(vehicle.speed || 0) / 20) * 0.25));
    const look = Math.sin(elapsed * 0.31 + w.id) * Math.sin(elapsed * 0.17) * 0.55;
    w.pelvis.position.y = _lerpVal(w.pelvis.position.y, w.pelvisBaseY, k);
    _lerpRot(w.pelvis, -0.10, 0, 0, k);
    _lerpRot(w.torsoGroup, 0.03 + Math.sin(elapsed * 1.9) * 0.012, 0, sway, k);
    _lerpRot(w.headGroup, 0.04, look, -sway * 0.6, k);
    [[w.leftLeg, -0.10], [w.rightLeg, 0.10]].forEach(([l, z]) => { _lerpRot(l.hip, -1.38, 0, z, k); _lerpRot(l.knee, 1.36, 0, 0, k); });
    w.railGrip = w.railGrip || new THREE.Vector3();
    w.group.updateMatrix();
    [[w.leftArm, -0.125], [w.rightArm, 0.125]].forEach(([a, x]) => {       // eller uylukta, dizin hemen gerisinde
        w.railGrip.set(x, 1.00, 0.33).applyMatrix4(w.group.matrix);
        _gripRailIK(w, a, k);
    });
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
