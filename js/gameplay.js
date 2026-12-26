/**
 * ============================================================
 * 9. COHERENT ZERO-CLIPPING COLLECTION & LANDFILL DUMPING
 * ============================================================
 */
function updatePackedTrashVisual() {
    if (!packedTrashMesh) return;
    if (state.cargoCount <= 0) {
        packedTrashMesh.visible = false;
    } else {
        packedTrashMesh.visible = true;
        const ratio = Math.min(1, state.cargoCount / state.totalBins);
        packedTrashMesh.scale.set(1, 0.22 + ratio * 0.78, 1);
        // Yiginin alti her doluluk oraninda kasa tabanina (y=1.16) oturur, disari tasmaz
        packedTrashMesh.position.set(0, 1.16 + 0.86 * packedTrashMesh.scale.y, -0.35);
    }
}

// Pres dongusu (p: 0..1): bicak disa acilir -> kizak tabana iner -> bicak copu iceri supurur -> yerine doner.
// Degerler hazne tabaninin en az ~10 cm ustunde kalacak sekilde olculdu.
const PRESS_LIFT = [[0, 1], [0.16, 1], [0.46, 0], [0.70, 0], [0.86, 0.22], [1, 0]];
const PRESS_BLADE = [[0, -0.88], [0.26, -0.20], [0.46, 0.12], [0.70, -0.78], [0.86, -0.78], [1, 0]];
function pressKey(keys, p) {
    for (let i = 1; i < keys.length; i++) {
        if (p <= keys[i][0]) {
            const u = (p - keys[i - 1][0]) / (keys[i][0] - keys[i - 1][0]);
            return keys[i - 1][1] + (keys[i][1] - keys[i - 1][1]) * u * u * (3 - 2 * u);
        }
    }
    return keys[keys.length - 1][1];
}

function spawnHopperTrash() {
    const bagColors = [0x1f2937, 0x1e3a8a, 0x3f3f46, 0x78350f, 0x14532d];
    for (let i = 0; i < 16; i++) {
        let geo;
        if (i % 3 === 0) geo = new THREE.BoxGeometry(0.28, 0.22, 0.26);
        else if (i % 3 === 1) geo = new THREE.DodecahedronGeometry(0.18, 0);
        else geo = new THREE.CylinderGeometry(0.06, 0.06, 0.24, 6);

        const mesh = new THREE.Mesh(
            geo,
            new THREE.MeshStandardMaterial({ color: bagColors[i % bagColors.length], roughness: 0.85 })
        );
        mesh.position.set(
            (Math.random() - 0.5) * 1.4,
            -1.12 + Math.random() * 0.35,
            -1.08 + Math.random() * 0.45
        );
        tailgateBody.add(mesh);
        activeTrashItems.push({
            mesh: mesh,
            vy: -0.4 - Math.random() * 0.8,
            vz: 0.22 + Math.random() * 0.35
        });
    }
}

function updateHopperTrash(dt) {
    for (let i = activeTrashItems.length - 1; i >= 0; i--) {
        const t = activeTrashItems[i];
        t.vy -= 9.5 * dt;
        t.mesh.position.y += t.vy * dt;
        t.mesh.position.z += t.vz * dt;
        t.mesh.position.x = Math.max(-0.85, Math.min(0.85, t.mesh.position.x));
        t.mesh.position.z = Math.max(-1.22, Math.min(-0.18, t.mesh.position.z));
        if (t.mesh.position.y < -1.88) {
            t.mesh.position.y = -1.88;
            t.vy = 0;
            t.vz *= 0.8;
        }
    }
}

function clearHopperTrash() {
    activeTrashItems.forEach(t => tailgateBody.remove(t.mesh));
    activeTrashItems = [];
}

let activeSequenceUpdate = null;

function updateActiveSequence(dt) {
    if (activeSequenceUpdate) activeSequenceUpdate(dt);
}

function runCollectionSequence(bin) {
    // Mevcut kameranin kamyona gore sagda mi solda mi oldugunu olc (sagdan bakarken sola atlamasin!)
    const _cLeftX = Math.cos(vehicle.heading), _cLeftZ = -Math.sin(vehicle.heading);
    let _camSide = 1;
    if (typeof camera !== 'undefined' && camera && state.cameraMode !== 3) {
        const dotL = (camera.position.x - vehicle.pos.x) * _cLeftX + (camera.position.z - vehicle.pos.z) * _cLeftZ;
        if (Math.abs(dotL) > 0.75) {
            _camSide = dotL > 0 ? 1 : -1;
        } else {
            const binDotL = (bin.homePos.x - vehicle.pos.x) * _cLeftX + (bin.homePos.z - vehicle.pos.z) * _cLeftZ;
            _camSide = binDotL >= 0 ? 1 : -1;
        }
    } else {
        const binDotL = (bin.homePos.x - vehicle.pos.x) * _cLeftX + (bin.homePos.z - vehicle.pos.z) * _cLeftZ;
        _camSide = binDotL >= 0 ? 1 : -1;
    }
    state.animCamSide = _camSide;

    state.isAnimating = true;
    state.animType = 'collect';
    state.hazardsOn = true;
    state.prevCameraMode = state.cameraMode;
    vehicle.speed = 0;
    bin.state = 'animating';
    bin.marker.visible = false;
    bin.collider.active = false;
    document.getElementById('btn-action').classList.add('hidden');
    const statusEl = document.getElementById('status-msg');
    statusEl.textContent = 'Görevliler basamaklardan inip konteynere gidiyor...';

    // Her gorevlinin gercek basamak konumunu sahneye ayirmadan ONCE kaydet (sifir isinlanma!)
    const boardWorld = [];
    workers.forEach((w, idx) => {
        const wp = new THREE.Vector3();
        w.group.getWorldPosition(wp);
        boardWorld[idx] = wp.clone();
        scene.add(w.group);
        w.group.position.copy(wp);
        w.group.rotation.y = vehicle.heading;
    });

    // Basamagin hemen disinda inis/binis noktalari (basamaktan ~0.55m mesafe -> yumusak adim!)
    const bLoc0 = worldToTruckLocalXZ(boardWorld[0]);
    const bLoc1 = worldToTruckLocalXZ(boardWorld[1]);
    const stepOffL = truckLocalToWorldXZ(Math.max(1.92, bLoc0.x + 0.45), Math.min(-4.20, bLoc0.z - 0.35));
    const stepOffR = truckLocalToWorldXZ(Math.min(-1.92, bLoc1.x - 0.45), Math.min(-3.80, bLoc1.z - 0.25));
    const controlStandR = truckLocalToWorldXZ(-1.92, -3.18);
    const rearCenterStaging = truckLocalToWorldXZ(0, -4.98);

    // Konteyner kamyonun solunda mi (+X) saginda mi (-X)? Gorevli 0 kalkan konteynerin altina girmez!
    const binLoc = worldToTruckLocalXZ(bin.homePos);
    const binOnLeft = binLoc.x >= 0;
    const watchStand = binOnLeft
        ? truckLocalToWorldXZ(2.05, -5.15)
        : truckLocalToWorldXZ(-1.45, -5.85); // Sagda: hem kaldiricidan hem kumandadaki Gorevli 1'den uzak!

    const controlBoxWorld = new THREE.Vector3();
    controlBoxR.getWorldPosition(controlBoxWorld);
    const attachWorld = new THREE.Vector3();
    binAttachPoint.getWorldPosition(attachWorld);
    attachWorld.y = 0.06;

    // Konteynerin ilk itme yonunun 0.80m arkasina (tutma kolu tarafina) konteynerin ETRAFINDAN dolanarak yaklas
    const BIN_SIDE_X = 3.05;   // kumandadaki gorevli 1.92 m'de duruyor: konteyner ona degmeden gecer
    const previewPush = buildExteriorPath(bin.homePos, rearCenterStaging, BIN_SIDE_X);
    const pFirst = previewPush[0] || rearCenterStaging;
    const pDx = pFirst.x - bin.homePos.x, pDz = pFirst.z - bin.homePos.z;
    const pLen = Math.hypot(pDx, pDz) || 1;
    const binGrabW = new THREE.Vector3(
        bin.homePos.x - (pDx / pLen) * 0.80,
        0.05,
        bin.homePos.z - (pDz / pLen) * 0.80
    );
    enforceWorkerTruckExclusion(binGrabW);

    let w0Path = [stepOffL.clone(), ...buildExteriorPath(stepOffL, binGrabW)];
    if (typeof avoidPointInPath === 'function') {
        w0Path = avoidPointInPath(boardWorld[0], w0Path, bin.homePos, 1.18);
    }
    const w1Path = [stepOffR.clone(), controlStandR.clone()];
    let binMoveHeading = Math.atan2(pDx, pDz);

    // Fazlar: 0=Inis&Yuru | 1=Konteyneri Getir | 2=Kaldir&Bosalt | 3=Indir&Pres
    //         4=Gorevli Tutamaga Yuru (sifir isinlanma!) | 5=Konteyneri Geri Gotur
    //         6=Basamak Dibine Don | 7=Basamaga Yumusak Adim (0.30s)
    let phase = 0, phaseT = 0, trashSpawned = false, crunchPlayed = false;
    let binReturnPath = [];
    let w0HandlePath = [];
    let w0ReturnPath = [], w1ReturnPath = [];
    let w0WatchPath = [];
    const boardStart0 = new THREE.Vector3(), boardStart1 = new THREE.Vector3();

    activeSequenceUpdate = (dt) => {
        phaseT += dt;

        if (phase === 0) {
            const done0 = stepWorkerAlongPath(workers[0], w0Path, 2.7, dt, false);
            const done1 = stepWorkerAlongPath(workers[1], w1Path, 2.4, dt, false);
            if (done1) {
                const dx = controlBoxWorld.x - workers[1].group.position.x;
                const dz = controlBoxWorld.z - workers[1].group.position.z;
                workers[1].group.rotation.y = lerpAngle(workers[1].group.rotation.y, Math.atan2(dx, dz), dt * 8);
                setWorkerWatchPose(workers[1], phaseT, false);
            }
            if (done0 && done1) {
                phase = 1; phaseT = 0;
                w0Path = buildExteriorPath(bin.homePos, rearCenterStaging, BIN_SIDE_X);
                if (typeof SnowField !== 'undefined' && SnowField.ready) SnowField.resetBinAnchor();
                if (typeof audio.playBinRoll === 'function') audio.playBinRoll(1.6);
                statusEl.textContent = 'Görevli konteyneri arka kaldırıcıya getiriyor...';
            }
        } else if (phase === 1) {
            const target = w0Path[0];
            if (target) {
                const dx = target.x - bin.group.position.x;
                const dz = target.z - bin.group.position.z;
                const dist = Math.hypot(dx, dz);
                if (dist < (w0Path.length > 1 ? 0.26 : 0.10)) {
                    w0Path.shift();
                } else {
                    const step = Math.min(dist, 2.5 * dt);
                    bin.group.position.x += (dx / dist) * step;
                    bin.group.position.z += (dz / dist) * step;
                    bin.group.position.y = _lerpVal(bin.group.position.y, 0.06, dt * 6);
                    const rawHeading = Math.atan2(dx, dz);
                    binMoveHeading = lerpAngle(binMoveHeading, rawHeading, dt * 6.5);
                    bin.group.rotation.y = binMoveHeading;
                    bin.casterWheels.forEach(cw => { cw.rotation.x += step * 3.8; });
                    if (state.weather === 2 && typeof SnowField !== 'undefined' && SnowField.ready) {
                        SnowField.carveBinStep(bin.group.position.x, bin.group.position.z, dx / dist, dz / dist, true);
                    }

                    const behindX = bin.group.position.x - Math.sin(binMoveHeading) * 0.80;
                    const behindZ = bin.group.position.z - Math.cos(binMoveHeading) * 0.80;
                    workers[0].group.position.x = _lerpVal(workers[0].group.position.x, behindX, dt * 12);
                    workers[0].group.position.z = _lerpVal(workers[0].group.position.z, behindZ, dt * 12);
                    workers[0].group.position.y = 0.05;
                    enforceWorkerTruckExclusion(workers[0].group.position);
                    workers[0].group.rotation.y = lerpAngle(workers[0].group.rotation.y, binMoveHeading, dt * 10);
                    applyWorkerWalkPose(workers[0], step, dt, true);
                }
            }
            setWorkerWatchPose(workers[1], phaseT, false);

            if (w0Path.length === 0) {
                binAttachPoint.add(bin.group);
                bin.group.position.set(0, 0, 0);
                bin.group.rotation.set(0, 0, 0);
                if (typeof audio.playMetalLatch === 'function') audio.playMetalLatch();
                w0WatchPath = [watchStand.clone()];
                if (typeof avoidPointInPath === 'function') {
                    w0WatchPath = avoidPointInPath(workers[0].group.position, w0WatchPath, attachWorld, 1.05);
                }
                phase = 2; phaseT = 0;
                if (typeof audio.setPtoLoad === 'function') audio.setPtoLoad(0.68);
                audio.playHydraulic(1.6, 115, 185);
                statusEl.textContent = 'Görevli kumanda kutusundan konteyneri kaldırıyor...';
            }
        } else if (phase === 2) {
            const doneWatch = stepWorkerAlongPath(workers[0], w0WatchPath, 2.5, dt, false);
            if (doneWatch) {
                const dx = attachWorld.x - workers[0].group.position.x;
                const dz = attachWorld.z - workers[0].group.position.z;
                workers[0].group.rotation.y = lerpAngle(workers[0].group.rotation.y, Math.atan2(dx, dz), dt * 8);
                setWorkerWatchPose(workers[0], phaseT, phaseT < 0.7);
            }

            const dxC = controlBoxWorld.x - workers[1].group.position.x;
            const dzC = controlBoxWorld.z - workers[1].group.position.z;
            workers[1].group.rotation.y = lerpAngle(workers[1].group.rotation.y, Math.atan2(dxC, dzC), dt * 8);
            setWorkerOperateControlPose(workers[1], phaseT);

            const p = Math.min(1, phaseT / 2.2);
            const mouthOpen = Math.min(1, p / 0.28);
            const slideBase = state.usingBlenderGarbage && blenderGarbage.slideBasePos ? blenderGarbage.slideBasePos : new THREE.Vector3(0, -0.68, -0.75);
            if (compactorSlidePlate) {
                compactorSlidePlate.position.y = slideBase.y + mouthOpen * 0.56;
                compactorSlidePlate.position.z = slideBase.z + mouthOpen * 0.21;
            }
            if (compactorSweepBlade) {
                compactorSweepBlade.rotation.x = -mouthOpen * 0.88;
            }

            const liftRaw = Math.max(0, Math.min(1, (p - 0.14) / 0.48));
            const eased = liftRaw < 0.5 ? 2 * liftRaw * liftRaw : 1 - Math.pow(-2 * liftRaw + 2, 2) / 2;
            const vertLift = Math.min(1, liftRaw / 0.42);
            const tiltAmt = Math.max(0, (liftRaw - 0.22) / 0.78);
            const tiltEased = tiltAmt < 0.5 ? 2 * tiltAmt * tiltAmt : 1 - Math.pow(-2 * tiltAmt + 2, 2) / 2;

            const lidOpen = Math.min(1, Math.max(0, (p - 0.04) / 0.30));
            const lidEased = lidOpen < 0.5 ? 2 * lidOpen * lidOpen : 1 - Math.pow(-2 * lidOpen + 2, 2) / 2;

            let shake = 0;
            if (p > 0.66 && p < 0.94) shake = Math.sin((p - 0.66) * 40) * 0.08;
            if (state.usingBlenderGarbage && blenderGarbage.lifterBasePos) {
                lifterPivot.position.y = blenderGarbage.lifterBasePos.y + vertLift * 0.46;
            }
            lifterPivot.rotation.x = tiltEased * 1.72 + shake;
            bin.lidPivot.rotation.x = -0.34 - lidEased * (Math.PI * 0.96 - 0.34);
            lifterPistons.forEach(r => { r.scale.y = 0.3 + eased * 1.25; });

            if (p > 0.56 && !trashSpawned) {
                trashSpawned = true;
                if (bin.trashGroup) bin.trashGroup.visible = false;
                spawnHopperTrash();
                if (typeof audio.playBinEmptySound === 'function') audio.playBinEmptySound(0.95);
                else audio.playTrashRustle(0.8);
            }
            if (p >= 1) {
                phase = 3; phaseT = 0;
                crunchPlayed = false;
                statusEl.textContent = 'Kızaklı pres ve süpürme bıçağı çöpleri sıkıştırıyor...';
            }
        } else if (phase === 3) {
            const p = Math.min(1, phaseT / 1.65);
            const down = 1 - p;
            if (state.usingBlenderGarbage && blenderGarbage.lifterBasePos) {
                lifterPivot.position.y = blenderGarbage.lifterBasePos.y + down * 0.46;
            }
            lifterPivot.rotation.x = down * 1.72;
            bin.lidPivot.rotation.x = -down * (Math.PI * 0.96);
            lifterPistons.forEach(r => { r.scale.y = 0.3 + down * 1.25; });

            const slideBase = state.usingBlenderGarbage && blenderGarbage.slideBasePos ? blenderGarbage.slideBasePos : new THREE.Vector3(0, -0.68, -0.75);
            const pressLift = pressKey(PRESS_LIFT, p);
            if (p > 0.40 && !crunchPlayed) {
                crunchPlayed = true;
                audio.playCrunch();
            }
            if (compactorSlidePlate) {
                compactorSlidePlate.position.y = slideBase.y + pressLift * 0.56;
                compactorSlidePlate.position.z = slideBase.z + pressLift * 0.21;
            }
            if (compactorSweepBlade) compactorSweepBlade.rotation.x = pressKey(PRESS_BLADE, p);
            if (p > 0.46) activeTrashItems.forEach(it => { it.mesh.position.z = Math.min(-0.12, it.mesh.position.z + dt * 2.2); });
            if (p > 0.70) clearHopperTrash();

            setWorkerWatchPose(workers[0], phaseT, false);
            setWorkerOperateControlPose(workers[1], phaseT);

            if (p >= 1) {
                if (typeof audio.setPtoLoad === 'function') audio.setPtoLoad(0);
                if (state.usingBlenderGarbage && blenderGarbage.lifterBasePos) {
                    lifterPivot.position.y = blenderGarbage.lifterBasePos.y;
                }
                lifterPivot.rotation.x = 0;
                if (compactorSlidePlate) compactorSlidePlate.position.copy(slideBase);
                if (compactorSweepBlade) compactorSweepBlade.rotation.x = 0;
                if (bin.lidPivot) bin.lidPivot.rotation.x = 0;
                const curW = new THREE.Vector3();
                bin.group.getWorldPosition(curW);
                scene.add(bin.group);
                bin.group.position.set(curW.x, 0.06, curW.z);
                bin.group.rotation.set(0, vehicle.heading, 0);
                binReturnPath = buildExteriorPath(bin.group.position, bin.homePos, BIN_SIDE_X);
                const rFirst = binReturnPath[0] || bin.homePos;
                const rDx = rFirst.x - bin.group.position.x, rDz = rFirst.z - bin.group.position.z;
                const rLen = Math.hypot(rDx, rDz) || 1;
                binMoveHeading = Math.atan2(rDx, rDz);

                // Faz 4: Gorevli once bos konteynerin itme tutamagina yurur (asla isinlanmaz!)
                const retGrabW = new THREE.Vector3(
                    bin.group.position.x - (rDx / rLen) * 0.74,
                    0.05,
                    bin.group.position.z - (rDz / rLen) * 0.74
                );
                enforceWorkerTruckExclusion(retGrabW);
                w0HandlePath = [retGrabW];
                if (typeof avoidPointInPath === 'function') {
                    w0HandlePath = avoidPointInPath(workers[0].group.position, w0HandlePath, bin.group.position, 1.02);
                }
                phase = 4; phaseT = 0;
                statusEl.textContent = 'Görevli boş konteyneri teslim alıyor...';
            }
        } else if (phase === 4) {
            const reachedHandle = stepWorkerAlongPath(workers[0], w0HandlePath, 2.5, dt, false);
            setWorkerWatchPose(workers[1], phaseT, false);
            if (reachedHandle) {
                if (typeof SnowField !== 'undefined' && SnowField.ready) SnowField.resetBinAnchor();
                if (typeof audio.playBinRoll === 'function') audio.playBinRoll(1.4);
                phase = 5; phaseT = 0;
                statusEl.textContent = 'Görevli boş konteyneri yerine bırakıyor...';
            }
        } else if (phase === 5) {
            const target = binReturnPath[0];
            if (target) {
                const dx = target.x - bin.group.position.x;
                const dz = target.z - bin.group.position.z;
                const dist = Math.hypot(dx, dz);
                if (dist < (binReturnPath.length > 1 ? 0.26 : 0.10)) {
                    binReturnPath.shift();
                } else {
                    const step = Math.min(dist, 2.5 * dt);
                    bin.group.position.x += (dx / dist) * step;
                    bin.group.position.z += (dz / dist) * step;
                    const targetBinY = binReturnPath.length <= 1 && dist < 1.8 ? 0.24 : 0.06;
                    bin.group.position.y = _lerpVal(bin.group.position.y, targetBinY, dt * 6);
                    const rawHeading = Math.atan2(dx, dz);
                    binMoveHeading = lerpAngle(binMoveHeading, rawHeading, dt * 6.5);
                    bin.group.rotation.y = binMoveHeading;
                    bin.casterWheels.forEach(cw => { cw.rotation.x += step * 3.8; });
                    if (state.weather === 2 && typeof SnowField !== 'undefined' && SnowField.ready) {
                        SnowField.carveBinStep(bin.group.position.x, bin.group.position.z, dx / dist, dz / dist, false);
                    }

                    const behindX = bin.group.position.x - Math.sin(binMoveHeading) * 0.74;
                    const behindZ = bin.group.position.z - Math.cos(binMoveHeading) * 0.74;
                    workers[0].group.position.x = _lerpVal(workers[0].group.position.x, behindX, dt * 12);
                    workers[0].group.position.z = _lerpVal(workers[0].group.position.z, behindZ, dt * 12);
                    workers[0].group.position.y = 0.05;
                    enforceWorkerTruckExclusion(workers[0].group.position);
                    workers[0].group.rotation.y = lerpAngle(workers[0].group.rotation.y, binMoveHeading, dt * 10);
                    applyWorkerWalkPose(workers[0], step, dt, true);
                }
            }
            setWorkerWatchPose(workers[1], phaseT, false);

            if (binReturnPath.length === 0) {
                bin.group.position.copy(bin.homePos);
                bin.group.rotation.set(0, bin.homeRotY, 0);
                bin.collider.active = true;
                w0ReturnPath = buildExteriorPath(workers[0].group.position, stepOffL);
                if (typeof avoidPointInPath === 'function') {
                    w0ReturnPath = avoidPointInPath(workers[0].group.position, w0ReturnPath, bin.homePos, 1.15);
                }
                w1ReturnPath = [stepOffR.clone()];
                phase = 6; phaseT = 0;
                statusEl.textContent = 'Görevliler basamaklara biniyor...';
            }
        } else if (phase === 6) {
            const d0 = stepWorkerAlongPath(workers[0], w0ReturnPath, 2.7, dt, false);
            const d1 = stepWorkerAlongPath(workers[1], w1ReturnPath, 2.4, dt, false);
            if (d0) setWorkerWatchPose(workers[0], phaseT, false);
            if (d1) setWorkerWatchPose(workers[1], phaseT, false);
            if (d0 && d1) {
                boardStart0.copy(workers[0].group.position);
                boardStart1.copy(workers[1].group.position);
                phase = 7; phaseT = 0;
            }
        } else if (phase === 7) {
            // 0.30 sn yumusak basamaga cikis (sifir isinlanma!)
            const u = Math.min(1, phaseT / 0.30);
            const e = u * u * (3 - 2 * u);
            workers[0].group.position.lerpVectors(boardStart0, boardWorld[0], e);
            workers[1].group.position.lerpVectors(boardStart1, boardWorld[1], e);
            workers[0].group.rotation.y = lerpAngle(workers[0].group.rotation.y, vehicle.heading, dt * 12);
            workers[1].group.rotation.y = lerpAngle(workers[1].group.rotation.y, vehicle.heading, dt * 12);
            applyWorkerWalkPose(workers[0], dt * 1.4, dt, false);
            applyWorkerWalkPose(workers[1], dt * 1.4, dt, false);

            if (u >= 1) {
                activeSequenceUpdate = null;
                workers.forEach(w => {
                    tailgateBody.add(w.group);
                    w.group.position.copy(w.mountLocal);
                    w.group.rotation.set(0, 0, 0);
                });
                if (bin.trashGroup) bin.trashGroup.visible = false;
                if (bin.lidPivot) bin.lidPivot.rotation.x = 0;
                bin.state = 'empty';
                state.collectedCount++;
                state.cargoCount++;
                updatePackedTrashVisual();
                state.isAnimating = false;
                state.animType = null;
                state.hazardsOn = false;
                state.cameraMode = state.prevCameraMode;
                updateMissionUI();
            }
        }
    };
}

// ------------------------------------------------------------
// Dokulen copler: poset, koli, sise, burusuk kagit. Her tur tek cizimdir (InstancedMesh);
// parcalar yere ve birbirine carpar, yuvarlanip yigin olusturur.
// ------------------------------------------------------------
const DumpTrash = (() => {
    const kinds = [];
    const items = [];                       // hem dusen hem duran parcalar
    const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _ax = new THREE.Vector3(), _v = new THREE.Vector3(), _c = new THREE.Color();
    const rnd = (a, b) => a + Math.random() * (b - a);

    // Ayni noktadaki koselerin normallerini ortalar (yumusak yuzey)
    function smooth(g) {
        const p = g.attributes.position, n = g.attributes.normal, map = new Map();
        const key = i => Math.round(p.getX(i) * 500) + '_' + Math.round(p.getY(i) * 500) + '_' + Math.round(p.getZ(i) * 500);
        for (let i = 0; i < p.count; i++) {
            const k = key(i), v = map.get(k) || new THREE.Vector3();
            v.x += n.getX(i); v.y += n.getY(i); v.z += n.getZ(i);
            map.set(k, v);
        }
        map.forEach(v => v.normalize());
        for (let i = 0; i < p.count; i++) { const v = map.get(key(i)); n.setXYZ(i, v.x, v.y, v.z); }
        return g;
    }
    // Agzi bagli cop poseti: basik govde, agza dogru toplanan kirisiklar, dugum ve iki kulak
    function bagGeo(seed) {
        const g = new THREE.IcosahedronGeometry(1, 3), p = g.attributes.position, v = new THREE.Vector3();
        for (let i = 0; i < p.count; i++) {
            v.fromBufferAttribute(p, i).normalize();
            const a = Math.atan2(v.z, v.x), up = Math.max(0, v.y);
            let r = 1 + 0.09 * Math.sin(a * 2 + seed) * (1 - up) + 0.07 * Math.sin(v.y * 5 + a * 3 + seed * 2.1);
            r *= 1 + 0.10 * Math.sin(a * 8 + seed) * Math.pow(up, 0.7);
            const neck = Math.max(0, (v.y - 0.72) / 0.28);
            const rad = Math.hypot(v.x, v.z) * r * (1 - 0.62 * neck);
            const y = Math.max(-0.60, v.y * 0.80 * r) + neck * neck * 0.30;
            p.setXYZ(i, Math.cos(a) * rad, y, Math.sin(a) * rad);
        }
        g.computeVertexNormals();
        smooth(g);
        const ear = s => { const e = new THREE.ConeGeometry(0.13, 0.42, 5, 1, true); e.rotateZ(Math.PI); e.translate(0, 0.17, 0); e.rotateZ(s * 0.75); e.translate(0, 1.04, 0); return e; };
        return _mergeColoredGeos([{ geo: g, hex: 0xffffff }, { geo: ear(1), hex: 0xe0e0e0 }, { geo: ear(-1), hex: 0xe0e0e0 }]);
    }
    // Acik kapakli, bantli koli
    function boxGeo() {
        const parts = [];
        const body = new THREE.BoxGeometry(1.5, 1.05, 1.15), p = body.attributes.position;
        for (let i = 0; i < p.count; i++) if (p.getY(i) > 0 && p.getX(i) > 0) p.setX(i, p.getX(i) - 0.10);
        body.computeVertexNormals();
        parts.push({ geo: body, hex: 0xffffff });
        [[0, 0.55], [Math.PI, -0.35]].forEach(([ry, droop]) => {      // kapaklar govdenin ust kenarina menteseli
            const f = new THREE.BoxGeometry(1.38, 0.03, 0.55);
            f.translate(0, 0, 0.275); f.rotateX(droop); f.translate(0, 0.52, 0.56); f.rotateY(ry); f.translate(-0.05, 0, 0);
            parts.push({ geo: f, hex: 0xe6e2dc });
        });
        const tape = new THREE.BoxGeometry(1.52, 0.80, 0.14); tape.translate(-0.05, -0.10, 0);
        parts.push({ geo: tape, hex: 0xb8a68c });
        const inside = new THREE.BoxGeometry(1.20, 0.02, 0.96); inside.translate(-0.10, 0.52, 0);
        parts.push({ geo: inside, hex: 0x4a3a2a });
        return _mergeColoredGeos(parts);
    }
    function bottleGeo() {
        const pr = [[0, -1.0], [0.30, -1.0], [0.34, -0.92], [0.34, -0.25], [0.30, -0.18], [0.34, -0.10], [0.34, 0.35], [0.13, 0.78], [0.13, 0.86]].map(a => new THREE.Vector2(a[0], a[1]));
        const cap = new THREE.CylinderGeometry(0.16, 0.16, 0.16, 8); cap.translate(0, 0.94, 0);
        const lab = new THREE.CylinderGeometry(0.352, 0.352, 0.34, 8, 1, true); lab.translate(0, 0.12, 0);
        return _mergeColoredGeos([{ geo: new THREE.LatheGeometry(pr, 8), hex: 0xffffff }, { geo: cap, hex: 0x2a3f80 }, { geo: lab, hex: 0xd8d2c4 }]);
    }
    function paperGeo() {
        const g = new THREE.IcosahedronGeometry(1, 1), p = g.attributes.position, j = {};
        for (let i = 0; i < p.count; i++) {
            const k = p.getX(i).toFixed(2) + p.getY(i).toFixed(2) + p.getZ(i).toFixed(2);
            const r = j[k] || (j[k] = rnd(0.66, 1.12));
            p.setXYZ(i, p.getX(i) * r, p.getY(i) * r * 0.75, p.getZ(i) * r);
        }
        g.computeVertexNormals();
        return _mergeColoredGeos([{ geo: g, hex: 0xffffff }]);
    }

    function init() {
        const bagCols = [0x23262a, 0x292d31, 0x32373d, 0x3b4148, 0x2453a6, 0xc4c8c8, 0xb4bbbc, 0x2f6b4b];
        const def = (geo, cap, rough, w, r, col, sit) => kinds.push({ geo, cap, rough, w, r, col, sit, used: [] });
        //   sekil         adet  puruz  agirlik boy (r)        renkler                                              yere oturma
        def(bagGeo(0.4), 150, 0.42, 0.30, [0.30, 0.44], bagCols, 0.62);
        def(bagGeo(2.7), 150, 0.42, 0.28, [0.24, 0.38], bagCols, 0.62);
        def(boxGeo(), 90, 0.92, 0.17, [0.24, 0.38], [0xb48650, 0xa87a48, 0xbd9160, 0x97744c], 0.60);
        def(bottleGeo(), 80, 0.25, 0.12, [0.13, 0.18], [0x9fc0cc, 0x4f8f64, 0xbccbcf, 0x4b7d96], 0.42);
        def(paperGeo(), 80, 0.95, 0.13, [0.10, 0.19], [0xd0cdc4, 0xc0c6c8, 0xc8b994, 0xa84c42], 0.70);
        kinds.forEach(k => {
            k.mesh = new THREE.InstancedMesh(k.geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: k.rough, side: THREE.DoubleSide }), k.cap);
            k.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(k.cap * 3), 3);   // setColorAt yalnizca o anki sayi kadar yer acar
            k.mesh.count = 0;
            k.mesh.visible = false;
            k.mesh.frustumCulled = false;
            k.mesh.castShadow = k.mesh.receiveShadow = true;
            scene.add(k.mesh);
        });
    }

    function write(it) {
        _s.setScalar(it.s);
        it.k.mesh.setMatrixAt(it.slot, _m.compose(it.p, it.q, _s));
        it.k.mesh.instanceMatrix.needsUpdate = true;
    }

    function spawn(pos, vel) {
        if (!kinds.length) init();
        let u = Math.random(), k = kinds[0];
        for (const c of kinds) { if ((u -= c.w) <= 0) { k = c; break; } }
        let it;
        if (k.used.length >= k.cap) {                       // yer kalmadi: en eski parca yeniden kullanilir
            it = k.used.shift();
        } else {
            it = { k, slot: k.used.length, p: new THREE.Vector3(), v: new THREE.Vector3(), q: new THREE.Quaternion(), w: new THREE.Vector3() };
            items.push(it);
            k.mesh.count = k.used.length + 1;
            k.mesh.visible = true;
        }
        k.used.push(it);
        it.s = rnd(k.r[0], k.r[1]);
        it.p.copy(pos); it.v.copy(vel);
        it.q.setFromEuler(new THREE.Euler(rnd(0, 6.3), rnd(0, 6.3), rnd(0, 6.3)));
        it.w.set(rnd(-4, 4), rnd(-4, 4), rnd(-4, 4));
        it.rest = false; it.calm = 0; it.age = 0;
        _c.setHex(k.col[Math.floor(Math.random() * k.col.length)]).convertSRGBToLinear();
        k.mesh.setColorAt(it.slot, _c);
        k.mesh.instanceColor.needsUpdate = true;
        write(it);
    }

    const TR_X = 1.42, TR_BACK = -4.75, TR_FRONT = 4.3;     // aracin yerdeki izi (basamaklar dahil)
    // Parca aracin izindeyse en yakin kenardan disari iter; ittiyse true
    function clearTruck(it, k) {
        const dx = it.p.x - vehicle.pos.x, dz = it.p.z - vehicle.pos.z;
        if (it.p.y > 1.0 || dx * dx + dz * dz > 32) return false;
        const sh = Math.sin(vehicle.heading), ch = Math.cos(vehicle.heading);
        const lx = dx * ch - dz * sh, lz = dx * sh + dz * ch, r = it.s * 0.7;
        const ox = TR_X + r - Math.abs(lx), ob = lz - (TR_BACK - r), of = TR_FRONT + r - lz;
        if (ox <= 0 || ob <= 0 || of <= 0) return false;
        let mx = 0, mz = 0;
        if (state.animType === 'dump' ? lz < 0 : (ob <= ox && ob <= of)) mz = -ob;    // bosaltirken hep kapagin arkasina
        else if (of < ox) mz = of;
        else mx = (lx < 0 ? -1 : 1) * ox;
        mx *= k; mz *= k;
        it.p.x += mx * ch + mz * sh;
        it.p.z += -mx * sh + mz * ch;
        return true;
    }

    function stepItem(it, dt) {
        it.age += dt;
        it.v.y -= 13.5 * dt;
        it.p.addScaledVector(it.v, dt);
        let hit = clearTruck(it, Math.min(1, dt * (state.isAnimating ? 9 : 40)));
        const floor = sampleGroundHeightAt(it.p.x, it.p.z) + it.s * it.k.sit;
        if (it.p.y < floor) {
            if (it.v.y < -3.4 && Math.random() < 0.22) spawnDustPuff(it.p, 0.9, 0.30);
            it.p.y = floor;
            if (it.v.y < 0) it.v.y *= -0.18;
            const f = Math.exp(-7 * dt);
            it.v.x *= f; it.v.z *= f;
            hit = true;
        }
        for (let j = 0; j < items.length; j++) {
            const o = items[j];
            if (o === it || !o.rest) continue;
            _v.subVectors(it.p, o.p);
            const R = (it.s + o.s) * 0.74, d2 = _v.lengthSq();
            if (d2 >= R * R || d2 < 1e-6) continue;
            const d = Math.sqrt(d2);
            _v.multiplyScalar(1 / d);
            it.p.addScaledVector(_v, (R - d) * 0.6);
            const vn = it.v.dot(_v);
            if (vn < 0) it.v.addScaledVector(_v, -vn * 1.12);
            it.v.multiplyScalar(Math.exp(-3.2 * dt));
            hit = true;
        }
        if (hit) it.w.multiplyScalar(Math.exp(-6 * dt));
        const w = it.w.length();
        if (w > 0.02) it.q.premultiply(_q.setFromAxisAngle(_ax.copy(it.w).multiplyScalar(1 / w), w * dt));
        it.calm = hit && it.v.lengthSq() < 0.55 ? it.calm + dt : 0;
        if (it.calm > 0.22 || (hit && it.age > 5)) { it.rest = true; it.v.set(0, 0, 0); }
        write(it);
    }

    function update(dt) {
        if (!items.length) return;
        // Arac yiginin icinden gecerse parcalari onune/yanina iter, usttekiler asagi iner
        if (Math.abs(vehicle.speed) > 0.15 && !state.isAnimating) {
            for (let i = 0; i < items.length; i++) {
                const it = items[i];
                if (!it.rest || !clearTruck(it, 1)) continue;
                for (let j = 0; j < items.length; j++) {
                    const o = items[j];
                    if (o.rest && o.p.distanceToSquared(it.p) < 1.0) { o.rest = false; o.calm = 0; o.age = 0; o.w.set(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)); }
                }
            }
        }
        const n = dt > 0.024 ? 2 : 1;
        for (let i = 0; i < items.length; i++) {
            for (let s = 0; s < n && !items[i].rest; s++) stepItem(items[i], Math.min(dt, 0.066) / n);
        }
    }

    function clear() {
        items.length = 0;
        kinds.forEach(k => { k.used.length = 0; k.mesh.count = 0; k.mesh.visible = false; });
    }
    return { spawn, update, clear, get items() { return items; } };
})();

function spawnDumpTrashChunk() {
    const worldExit = new THREE.Vector3(rnd01(1.68), 1.35 + Math.random() * 0.95, -2.08);
    compactorBody.localToWorld(worldExit);
    const sh = Math.sin(vehicle.heading), ch = Math.cos(vehicle.heading);
    const back = 3.6 + Math.random() * 2.2, side = rnd01(1.3);
    DumpTrash.spawn(worldExit, new THREE.Vector3(-sh * back + ch * side, -0.4 - Math.random() * 0.8, -ch * back - sh * side));
}
function rnd01(w) { return (Math.random() - 0.5) * w; }

// Toz ve egzoz: yumusak kenarli duman lekesi (her zaman kameraya bakar)
function makePuffSprite(color, opacity) {
    if (!Tex.softPuff) {
        const c = document.createElement('canvas');
        c.width = c.height = 128;
        const x = c.getContext('2d');
        for (let i = 0; i < 26; i++) {
            const a = Math.random() * 6.3, d = Math.pow(Math.random(), 0.7) * 34, r = 14 + Math.random() * 16;
            const px = 64 + Math.cos(a) * d, py = 64 + Math.sin(a) * d, g = x.createRadialGradient(px, py, 0, px, py, r);
            g.addColorStop(0, 'rgba(255,255,255,0.26)'); g.addColorStop(1, 'rgba(255,255,255,0)');
            x.fillStyle = g; x.fillRect(0, 0, 128, 128);
        }
        Tex.softPuff = new THREE.CanvasTexture(c);
    }
    return new THREE.Sprite(new THREE.SpriteMaterial({ map: Tex.softPuff, color, transparent: true, opacity, depthWrite: false, rotation: Math.random() * 6.3 }));
}
function spawnDustPuff(pos, sizeMult = 1.0, baseOpacity = 0.36) {
    const p = makePuffSprite(0x9b8e80, baseOpacity);
    p.position.set(pos.x + (Math.random() - 0.5) * 0.55, pos.y + 0.22, pos.z + (Math.random() - 0.5) * 0.55);
    p.scale.setScalar(sizeMult);
    scene.add(p);
    dustPuffs.push({ mesh: p, life: 0, baseSize: sizeMult, baseOpacity });
}

function updateParticles(dt) {
    for (let i = dustPuffs.length - 1; i >= 0; i--) {
        const p = dustPuffs[i];
        p.life += dt;
        p.mesh.position.y += dt * 0.72;
        const sc = (p.baseSize || 1.0) * (1 + p.life * 2.1);
        p.mesh.scale.set(sc, sc, sc);
        p.mesh.material.opacity = Math.max(0, (p.baseOpacity || 0.38) * (1 - p.life / 1.25));
        if (p.life >= 1.25) {
            scene.remove(p.mesh);
            p.mesh.material.dispose();
            dustPuffs.splice(i, 1);
        }
    }
    for (let i = exhaustPuffs.length - 1; i >= 0; i--) {
        const p = exhaustPuffs[i];
        p.life += dt;
        p.mesh.position.y += dt * 0.6;
        const sc = 0.42 * (1 + p.life * 1.8);
        p.mesh.scale.set(sc, sc, sc);
        p.mesh.material.opacity = Math.max(0, 0.30 * (1 - p.life / 0.9));
        if (p.life >= 0.9) {
            scene.remove(p.mesh);
            p.mesh.material.dispose();
            exhaustPuffs.splice(i, 1);
        }
    }
}

function runDumpSequence() {
    state.isAnimating = true;
    state.animType = 'dump';
    state.hazardsOn = true;
    state.prevCameraMode = state.cameraMode;
    vehicle.speed = 0;
    document.getElementById('btn-action').classList.add('hidden');
    const statusEl = document.getElementById('status-msg');
    statusEl.textContent = 'Görevliler güvenli alana çekiliyor, arka kapak hidrolikle açılıyor...';
    if (typeof audio.setPtoLoad === 'function') audio.setPtoLoad(0.82);
    audio.playHydraulic(1.6, 105, 168);

    const safeL = truckLocalToWorldXZ(2.8, -1.8);
    const controlStandR = truckLocalToWorldXZ(-1.95, -2.6);
    const controlBoxWorld = new THREE.Vector3();
    controlBoxR.getWorldPosition(controlBoxWorld);

    workers.forEach(w => {
        const wp = new THREE.Vector3();
        w.group.getWorldPosition(wp);
        scene.add(w.group);
        w.group.position.copy(wp);
    });
    const p0 = [safeL.clone()];
    const p1 = [controlStandR.clone()];

    let t = 0;
    let spawnedCount = 0;
    const totalToSpawn = Math.min(68, 52 + state.cargoCount * 2);
    let lastSpawnT = 0;
    let closeHydPlayed = false;

    activeSequenceUpdate = (dt) => {
        t += dt;

        const d0 = stepWorkerAlongPath(workers[0], p0, 2.6, dt, false);
        if (d0) {
            const dx = vehicle.pos.x - workers[0].group.position.x;
            const dz = vehicle.pos.z - workers[0].group.position.z;
            workers[0].group.rotation.y = lerpAngle(workers[0].group.rotation.y, Math.atan2(dx, dz), dt * 8);
            setWorkerWatchPose(workers[0], t, false);
        }
        const d1 = stepWorkerAlongPath(workers[1], p1, 2.6, dt, false);
        if (d1) {
            const dx = controlBoxWorld.x - workers[1].group.position.x;
            const dz = controlBoxWorld.z - workers[1].group.position.z;
            workers[1].group.rotation.y = lerpAngle(workers[1].group.rotation.y, Math.atan2(dx, dz), dt * 8);
            setWorkerOperateControlPose(workers[1], t);
        }

        if (t < 1.6) {
            const p = t / 1.6;
            tailgateHinge.rotation.x = p * 1.18; // +68°
            updateTailgateHydraulics();
        } else if (t < 4.5) {
            statusEl.textContent = 'İtici plaka çöpleri döküm sahasına boşaltıyor...';
            const ep = (t - 1.6) / 2.9;
            ejectorPlate.position.z = 1.18 - ep * 2.95;

            if (spawnedCount < totalToSpawn && t - lastSpawnT > 0.042) {
                lastSpawnT = t;
                spawnDumpTrashChunk();
                spawnedCount++;
                if (spawnedCount === 1 && typeof audio.playLoudTrashDump === 'function') audio.playLoudTrashDump(2.75);
                if (packedTrashMesh) {
                    const rem = Math.max(0.02, 1 - ep);
                    packedTrashMesh.scale.z = rem;
                    packedTrashMesh.position.z = -1.92 + rem * 1.57;
                }
            }
        } else if (t < 6.2) {
            if (!closeHydPlayed) {
                closeHydPlayed = true;
                if (packedTrashMesh) packedTrashMesh.visible = false; // kasa bosaldi: kapak bos kasanin ustune kapanir
                audio.playHydraulic(1.5, 140, 92);
            }
            statusEl.textContent = 'İtici plaka geri çekiliyor, arka kapak kapanıyor...';
            const p = 1 - (t - 4.5) / 1.7;
            ejectorPlate.position.z = 1.18 - p * 2.95;
            tailgateHinge.rotation.x = p * 1.18;
            updateTailgateHydraulics();
        } else {
            activeSequenceUpdate = null;
            if (typeof audio.setPtoLoad === 'function') audio.setPtoLoad(0);
            audio.playHeavyThud();
            tailgateHinge.rotation.x = 0;
            ejectorPlate.position.z = 1.18;
            updateTailgateHydraulics();
            if (packedTrashMesh) { packedTrashMesh.scale.z = 1; packedTrashMesh.visible = false; }

            workers.forEach(w => {
                tailgateBody.add(w.group);
                w.group.position.copy(w.mountLocal);
                w.group.rotation.set(0, 0, 0);
            });

            state.cargoCount = 0;
            state.isAnimating = false;
            state.animType = null;
            state.hazardsOn = false;
            state.cameraMode = state.prevCameraMode;
            updateMissionUI();
            if (state.collectedCount >= state.totalBins && !state.shiftDone) {
                state.shiftDone = true;
                document.getElementById('shift-modal').classList.remove('hidden');
            }
        }
    };
}
