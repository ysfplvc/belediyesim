/**
 * ============================================================
 * 10. PROXIMITY CHECK, 2 CAMERAS (DIŞ / KOKPİT) +
 *     FIXED DIAGONAL ACTION CAMERA & 4x DYNAMIC MINI-MAP
 * ============================================================
 */
let nearbyBin = null;
let inDumpZone = false;
let actionCamPos = null;
let actionCamLook = null;

function checkInteractions() {
    if (state.isAnimating) return;
    const btn = document.getElementById('btn-action');
    const icon = document.getElementById('action-icon');
    const text = document.getElementById('action-text');

    if (state.activeVehicle === 'sweeper') {
        nearbyBin = null;
        inDumpZone = vehicle.pos.distanceTo(DUMP_BAY_CENTER) < 18.0 && state.sweeperCargo > 1;
        const stopped = Math.abs(vehicle.speed) < 1.3;
        if (inDumpZone && stopped) {
            icon.textContent = '🚛';
            text.textContent = state.sweeperDumping ? 'DAMPERİ KAPAT (E)' : 'DAMPERİ BOŞALT (E)';
        } else {
            icon.textContent = state.sweeperActive ? '🛑' : '🧹';
            text.textContent = state.sweeperActive ? 'SÜPÜRMEYİ DURDUR (E)' : 'SÜPÜRMEYİ BAŞLAT (E)';
        }
        btn.classList.remove('hidden');
        return;
    }

    const rearPos = vehicle.pos.clone().add(new THREE.Vector3(
        -Math.sin(vehicle.heading) * 3.4, 0, -Math.cos(vehicle.heading) * 3.4
    ));

    nearbyBin = null;
    let bestDist = 7.8;
    for (let i = 0; i < bins.length; i++) {
        const b = bins[i];
        if (b.state !== 'full') continue;
        const d = Math.min(rearPos.distanceTo(b.homePos), vehicle.pos.distanceTo(b.homePos));
        if (d < bestDist) { bestDist = d; nearbyBin = b; }
    }

    inDumpZone = vehicle.pos.distanceTo(DUMP_BAY_CENTER) < 18.0 && state.cargoCount > 0;
    const stopped = Math.abs(vehicle.speed) < 1.3;

    if (nearbyBin && stopped) {
        icon.textContent = '🗑️';
        text.textContent = 'ÇÖPÜ TOPLA (E)';
        btn.classList.remove('hidden');
    } else if (inDumpZone && stopped) {
        icon.textContent = '🚛';
        text.textContent = 'ÇÖPÜ BOŞALT (E)';
        btn.classList.remove('hidden');
    } else {
        btn.classList.add('hidden');
    }
}

function triggerContextAction() {
    if (state.isAnimating) return;
    audio.unlock();
    if (state.activeVehicle === 'sweeper') {
        if (inDumpZone && Math.abs(vehicle.speed) < 1.3) toggleSweeperDump();
        else toggleSweeperMode();
        return;
    }
    if (nearbyBin) runCollectionSequence(nearbyBin);
    else if (inDumpZone) runDumpSequence();
}

function updateMissionUI() {
    const status = document.getElementById('status-msg');
    if (state.activeVehicle === 'sweeper') {
        const pct = Math.round(state.sweeperCargo);
        document.getElementById('cargo-pct').textContent = pct + '%';
        document.getElementById('cargo-bar').style.width = pct + '%';
        if (state.sweeperDumping) {
            status.textContent = 'Vakumlu hazne damperi açık. Kapatmak için F tuşuna basın.';
        } else if (state.sweeperActive) {
            status.textContent = 'Fırçalar ve vakum aktif! Caddelerde sürerek yolları süpürün (F: Damper).';
        } else {
            status.textContent = 'Yol Süpürme Aracı aktif. Fırçalar için E, damper için F tuşuna basın.';
        }
        return;
    }
    document.getElementById('bins-counter').textContent = state.collectedCount + ' / ' + state.totalBins;
    const pct = Math.min(100, Math.round((state.cargoCount / state.totalBins) * 100));
    document.getElementById('cargo-pct').textContent = pct + '%';
    document.getElementById('cargo-bar').style.width = pct + '%';
    if (state.collectedCount >= state.totalBins && state.cargoCount > 0) {
        status.textContent = 'Tüm konteynerler toplandı! Doğu kapısından Atık Depolama Sahası\'na girip boşaltın.';
    } else if (state.collectedCount >= state.totalBins && state.cargoCount === 0) {
        status.textContent = 'Vardiya tamamlandı! Şehir tertemiz.';
    } else {
        status.textContent = 'Yeşil işaretli dolu konteynerlere yanaşıp durun.';
    }
}

function updateCamera(dt) {
    const forward = new THREE.Vector3(Math.sin(vehicle.heading), 0, Math.cos(vehicle.heading));
    const right = new THREE.Vector3(Math.cos(vehicle.heading), 0, -Math.sin(vehicle.heading));
    const targetPos = new THREE.Vector3();
    const lookAtPos = new THREE.Vector3();

    // Toggle external cab vs dedicated wide-angle cockpit interior cleanly on BOTH Blender & procedural vehicles
    const setCockpitVisibility = (inCockpit) => {
        if (cockpitInteriorGroup) cockpitInteriorGroup.visible = inCockpit;
        if (blenderGarbage && blenderGarbage.loaded && blenderGarbage.bodyGroup) {
            const gCab = blenderGarbage.bodyGroup.getObjectByName('Cab_Body');
            if (gCab) gCab.visible = !inCockpit;
        }
        if (blenderSweeper && blenderSweeper.loaded && blenderSweeper.bodyGroup) {
            const sCab = blenderSweeper.bodyGroup.getObjectByName('Cab_Body');
            if (sCab) sCab.visible = !inCockpit;
        }
        const outerCab = cabBody ? cabBody.getObjectByName('Cab_Shell_Outer') : null;
        const wsGasket = cabBody ? cabBody.getObjectByName('Windshield_Gasket') : null;
        if (outerCab) outerCab.visible = !inCockpit;
        if (wsGasket) wsGasket.visible = !inCockpit;

        const targetFov = inCockpit ? 76 : 56;
        if (Math.abs(camera.fov - targetFov) > 0.2) {
            camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 10);
            camera.updateProjectionMatrix();
        }
    };

    if (state.isAnimating) {
        setCockpitVisibility(false);
        if (!actionCamPos) {
            const sideSign = state.animType === 'dump' ? -1 : 1;
            const dist = state.animType === 'dump' ? 14.5 : 11.2;
            actionCamPos = vehicle.pos.clone()
                .addScaledVector(forward, -dist * 0.68)
                .addScaledVector(right, sideSign * dist * 0.56)
                .add(new THREE.Vector3(0, 4.8, 0));
            actionCamLook = vehicle.pos.clone()
                .addScaledVector(forward, -2.5)
                .add(new THREE.Vector3(0, 1.65, 0));
        }
        camera.position.lerp(actionCamPos, Math.min(1, dt * 6.0));
        camera.lookAt(actionCamLook);
        return;
    } else {
        actionCamPos = null;
        actionCamLook = null;
    }

    if (state.cameraMode === 1) {
        // Sleek Wide-Angle Cockpit View (76° FOV): open road ahead, full steering wheel & angled gauges above HUD!
        setCockpitVisibility(true);
        const eyeLocal = new THREE.Vector3(0.54, 2.54, 2.24);
        const lookLocal = new THREE.Vector3(0.46, 2.16, 13.0);
        if (truckSuspensionGroup) {
            truckSuspensionGroup.updateMatrixWorld();
            eyeLocal.applyMatrix4(truckSuspensionGroup.matrixWorld);
            lookLocal.applyMatrix4(truckSuspensionGroup.matrixWorld);
        }
        camera.position.copy(eyeLocal);
        camera.lookAt(lookLocal);
        return;
    } else {
        setCockpitVisibility(false);
    }

    // Outside Comfortable Far Chase Camera (Mode 0) with Ray-Clipping Protection
    targetPos.copy(vehicle.pos).addScaledVector(forward, -15.2).add(new THREE.Vector3(0, 7.6, 0));
    lookAtPos.copy(vehicle.pos).addScaledVector(forward, 3.2).add(new THREE.Vector3(0, 1.8, 0));

    let bestT = 1.0;
    for (let i = 0; i < worldColliders.length; i++) {
        const c = worldColliders[i];
        if (!c.active || !c.tall || c.type !== 'aabb') continue;
        const tHit = raySegmentHitsAABB(lookAtPos, targetPos, c);
        if (tHit !== null && tHit < bestT) bestT = tHit;
    }
    if (bestT < 1.0) {
        const fullDist = lookAtPos.distanceTo(targetPos);
        const safeDist = Math.max(3.2, bestT * fullDist - 0.65);
        targetPos.copy(lookAtPos).lerp(targetPos, safeDist / Math.max(0.01, fullDist));
    }

    camera.position.lerp(targetPos, Math.min(1, dt * 7.5));
    camera.lookAt(lookAtPos);
}

function drawMiniMap() {
    const canvas = document.getElementById('minimap');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const w = canvas.width, h = canvas.height;
    ctx.fillStyle = '#151e29';
    ctx.fillRect(0, 0, w, h);

    // Map full 4x city (-116..196 x -116..116)
    const toX = x => ((x + 116) / 316) * w;
    const toZ = z => ((z + 116) / 232) * h;

    // Roads
    ctx.fillStyle = '#475569';
    [-96, -48, 0, 48, 96].forEach(r => {
        ctx.fillRect(toX(r) - 2, toZ(-110), 4, toZ(110) - toZ(-110));
        ctx.fillRect(toX(-110), toZ(r) - 2, toX(112) - toX(-110), 4);
    });

    // Large Landfill (80m x 72m)
    ctx.fillStyle = 'rgba(245, 158, 11, 0.30)';
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 1.5;
    const lx = toX(112), lz = toZ(-84), lw = toX(192) - lx, lh = toZ(-12) - lz;
    ctx.fillRect(lx, lz, lw, lh);
    ctx.strokeRect(lx, lz, lw, lh);

    // Landfill Gate indicator
    ctx.fillStyle = gateObj.isOpen ? '#22c55e' : '#ef4444';
    ctx.fillRect(toX(111), toZ(-55), 3, toZ(-41) - toZ(-55));

    // AI Traffic dots (only when traffic is enabled)
    if (state.trafficEnabled) {
        ctx.fillStyle = 'rgba(148, 163, 184, 0.75)';
        trafficVehicles.forEach(tv => {
            ctx.fillRect(toX(tv.group.position.x) - 1, toZ(tv.group.position.z) - 1, 2.2, 2.2);
        });
    }

    // Full Bins
    ctx.fillStyle = '#22c55e';
    bins.forEach(b => {
        if (b.state !== 'full') return;
        ctx.beginPath();
        ctx.arc(toX(b.homePos.x), toZ(b.homePos.z), 2.5, 0, Math.PI * 2);
        ctx.fill();
    });

    // Player Truck Arrow
    ctx.save();
    ctx.translate(toX(vehicle.pos.x), toZ(vehicle.pos.z));
    ctx.rotate(-vehicle.heading + Math.PI);
    ctx.fillStyle = '#2CA83A';
    ctx.beginPath();
    ctx.moveTo(0, -5.2);
    ctx.lineTo(3.5, 4.0);
    ctx.lineTo(-3.5, 4.0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
}
