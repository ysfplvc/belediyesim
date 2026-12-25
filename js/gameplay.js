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
    const previewPush = buildExteriorPath(bin.homePos, rearCenterStaging);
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
                w0Path = buildExteriorPath(bin.homePos, rearCenterStaging);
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
                binReturnPath = buildExteriorPath(bin.group.position, bin.homePos);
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

function spawnDumpTrashChunk() {
    const localExit = new THREE.Vector3(
        (Math.random() - 0.5) * 1.68,
        1.35 + Math.random() * 0.95,
        -2.08
    );
    const worldExit = localExit.clone();
    compactorBody.localToWorld(worldExit);

    const backDir = new THREE.Vector3(-Math.sin(vehicle.heading), 0, -Math.cos(vehicle.heading));
    const rightDir = new THREE.Vector3(Math.cos(vehicle.heading), 0, -Math.sin(vehicle.heading));

    const palette = [0x1c2128, 0x1e3a8a, 0x14532d, 0xd6d3d1, 0x7c4a21, 0x3f3f46];
    const kind = Math.floor(Math.random() * 3);
    let geo;
    if (kind === 0) geo = new THREE.DodecahedronGeometry(0.28 + Math.random() * 0.14, 0);
    else if (kind === 1) geo = new THREE.BoxGeometry(0.46 + Math.random() * 0.24, 0.32 + Math.random() * 0.18, 0.42 + Math.random() * 0.22);
    else geo = new THREE.CylinderGeometry(0.14, 0.16, 0.44, 7);

    const mesh = new THREE.Mesh(
        geo,
        new THREE.MeshStandardMaterial({ color: palette[Math.floor(Math.random() * palette.length)], roughness: 0.88 })
    );
    mesh.position.copy(worldExit);
    mesh.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);

    const vel = backDir.clone().multiplyScalar(2.6 + Math.random() * 2.8)
        .addScaledVector(rightDir, (Math.random() - 0.5) * 2.1);
    vel.y = -0.5 - Math.random() * 1.1;

    dumpFallingItems.push({
        mesh: mesh,
        vel: vel,
        rotVel: new THREE.Vector3((Math.random() - 0.5) * 6, (Math.random() - 0.5) * 6, (Math.random() - 0.5) * 6)
    });
}

const _sharedDustGeo = new THREE.SphereGeometry(0.32, 7, 6);
function spawnDustPuff(pos, sizeMult = 1.0, baseOpacity = 0.36) {
    const p = new THREE.Mesh(
        _sharedDustGeo,
        new THREE.MeshBasicMaterial({ color: 0x9b8e80, transparent: true, opacity: baseOpacity, depthWrite: false })
    );
    p.position.set(pos.x + (Math.random() - 0.5) * 0.55, pos.y + 0.22, pos.z + (Math.random() - 0.5) * 0.55);
    p.scale.setScalar(sizeMult);
    scene.add(p);
    dustPuffs.push({ mesh: p, life: 0, baseSize: sizeMult, baseOpacity });
}

function updateDumpFallingTrash(dt) {
    for (let i = dumpFallingItems.length - 1; i >= 0; i--) {
        const it = dumpFallingItems[i];
        it.vel.y -= 13.5 * dt;
        it.mesh.position.addScaledVector(it.vel, dt);
        it.mesh.rotation.x += it.rotVel.x * dt;
        it.mesh.rotation.y += it.rotVel.y * dt;
        it.mesh.rotation.z += it.rotVel.z * dt;

        const distToMound = Math.hypot(it.mesh.position.x - DUMP_MOUND_CENTER.x, it.mesh.position.z - DUMP_MOUND_CENTER.z);
        const floorY = distToMound < 8.5 ? 0.35 + (1 - distToMound / 8.5) * 2.1 : 0.32;

        if (it.mesh.position.y <= floorY) {
            it.mesh.position.y = floorY;
            if (Math.abs(it.vel.y) > 2.2) {
                it.vel.y = -it.vel.y * 0.25;
                it.vel.x *= 0.65;
                it.vel.z *= 0.65;
                if (Math.random() < 0.35) spawnDustPuff(it.mesh.position);
            } else {
                dumpPermanentItems.push(it.mesh);
                dumpFallingItems.splice(i, 1);
            }
        }
    }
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
        const sc = 1 + p.life * 1.8;
        p.mesh.scale.set(sc, sc, sc);
        p.mesh.material.opacity = Math.max(0, 0.30 * (1 - p.life / 0.9));
        if (p.life >= 0.9) {
            scene.remove(p.mesh);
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
