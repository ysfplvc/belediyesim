/**
 * ============================================================
 * 10. PROXIMITY CHECK, 4 CAMERAS (ANTI-CLIPPING) & MINI-MAP
 * ============================================================
 */
let nearbyBin = null;
let inDumpZone = false;

function checkInteractions() {
    if (state.isAnimating) return;
    const btn = document.getElementById('btn-action');
    const icon = document.getElementById('action-icon');
    const text = document.getElementById('action-text');

    if (state.activeVehicle === 'sweeper') {
        nearbyBin = null;
        inDumpZone = vehicle.pos.distanceTo(DUMP_BAY_CENTER) < 16.5 && state.sweeperCargo > 1;
        const stopped = Math.abs(vehicle.speed) < 1.2;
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
    let bestDist = 7.4;
    for (let i = 0; i < bins.length; i++) {
        const b = bins[i];
        if (b.state !== 'full') continue;
        const d = Math.min(rearPos.distanceTo(b.homePos), vehicle.pos.distanceTo(b.homePos));
        if (d < bestDist) { bestDist = d; nearbyBin = b; }
    }

    inDumpZone = vehicle.pos.distanceTo(DUMP_BAY_CENTER) < 15.5 && state.cargoCount > 0;
    const stopped = Math.abs(vehicle.speed) < 1.2;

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
        if (inDumpZone && Math.abs(vehicle.speed) < 1.2) toggleSweeperDump();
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
            status.textContent = 'Yol Süpürme Aracı aktif. Fırçaları açmak için E, damper için F tuşuna basın.';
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
        status.textContent = 'Yeşil işaretli konteynerlere yanaşıp durun.';
    }
}

function updateCamera(dt) {
    const forward = new THREE.Vector3(Math.sin(vehicle.heading), 0, Math.cos(vehicle.heading));
    const right = new THREE.Vector3(Math.cos(vehicle.heading), 0, -Math.sin(vehicle.heading));
    const targetPos = new THREE.Vector3();
    const lookAtPos = new THREE.Vector3();
    const modeDistances = [10.5, 15.5, 21.5];

    if (state.cameraMode === 3) {
        const center = vehicle.pos.clone().add(new THREE.Vector3(0, 1.8, 0));
        const cosP = Math.cos(freeCam.pitch);
        targetPos.set(
            center.x + Math.sin(freeCam.yaw) * cosP * freeCam.dist,
            Math.max(0.9, center.y + Math.sin(freeCam.pitch) * freeCam.dist),
            center.z + Math.cos(freeCam.yaw) * cosP * freeCam.dist
        );
        lookAtPos.copy(center);
    } else if (state.isAnimating) {
        const dist = modeDistances[state.cameraMode] || 15.5;
        const sideFactor = state.animType === 'dump' ? -0.60 : -0.45;
        const backFactor = state.animType === 'dump' ? 0.72 : 0.80;
        targetPos.copy(vehicle.pos)
            .addScaledVector(forward, -dist * backFactor)
            .addScaledVector(right, dist * sideFactor)
            .add(new THREE.Vector3(0, dist * 0.34, 0));
        lookAtPos.copy(vehicle.pos)
            .addScaledVector(forward, -2.6)
            .add(new THREE.Vector3(0, 1.6, 0));
    } else if (state.cameraMode === 0) {
        targetPos.copy(vehicle.pos).addScaledVector(forward, -9.4).add(new THREE.Vector3(0, 4.6, 0));
        lookAtPos.copy(vehicle.pos).addScaledVector(forward, 2.2).add(new THREE.Vector3(0, 1.7, 0));
    } else if (state.cameraMode === 1) {
        targetPos.copy(vehicle.pos).addScaledVector(forward, -13.8).add(new THREE.Vector3(0, 7.0, 0));
        lookAtPos.copy(vehicle.pos).addScaledVector(forward, 3.0).add(new THREE.Vector3(0, 1.8, 0));
    } else {
        targetPos.copy(vehicle.pos).addScaledVector(forward, -19.2).add(new THREE.Vector3(0, 10.2, 0));
        lookAtPos.copy(vehicle.pos).addScaledVector(forward, 3.5).add(new THREE.Vector3(0, 1.5, 0));
    }

    // Camera Obstacle Anti-Clipping: ray-test from lookAtPos to desired targetPos
    let bestT = 1.0;
    for (let i = 0; i < worldColliders.length; i++) {
        const c = worldColliders[i];
        if (!c.active || !c.tall || c.type !== 'aabb') continue;
        const tHit = raySegmentHitsAABB(lookAtPos, targetPos, c);
        if (tHit !== null && tHit < bestT) bestT = tHit;
    }
    if (bestT < 1.0) {
        const fullDist = lookAtPos.distanceTo(targetPos);
        const safeDist = Math.max(2.6, bestT * fullDist - 0.6);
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
    ctx.fillStyle = '#18222e';
    ctx.fillRect(0, 0, w, h);

    const toX = x => ((x + 72) / 200) * w;
    const toZ = z => ((z + 82) / 156) * h;

    ctx.fillStyle = '#475569';
    [-48, 0, 48].forEach(r => {
        ctx.fillRect(toX(r) - 3, toZ(-66), 6, toZ(66) - toZ(-66));
        ctx.fillRect(toX(-66), toZ(r) - 3, toX(60) - toX(-66), 6);
    });

    ctx.fillStyle = 'rgba(245, 158, 11, 0.35)';
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 1.5;
    const lx = toX(60), lz = toZ(-77), lw = toX(122) - lx, lh = toZ(-19) - lz;
    ctx.fillRect(lx, lz, lw, lh);
    ctx.strokeRect(lx, lz, lw, lh);

    ctx.fillStyle = gateObj.isOpen ? '#22c55e' : '#ef4444';
    ctx.fillRect(toX(59), toZ(-54), 3, toZ(-42) - toZ(-54));

    ctx.fillStyle = '#22c55e';
    bins.forEach(b => {
        if (b.state !== 'full') return;
        ctx.beginPath();
        ctx.arc(toX(b.homePos.x), toZ(b.homePos.z), 3.2, 0, Math.PI * 2);
        ctx.fill();
    });

    ctx.save();
    ctx.translate(toX(vehicle.pos.x), toZ(vehicle.pos.z));
    ctx.rotate(-vehicle.heading + Math.PI);
    ctx.fillStyle = '#2CA83A';
    ctx.beginPath();
    ctx.moveTo(0, -5.5);
    ctx.lineTo(3.8, 4.2);
    ctx.lineTo(-3.8, 4.2);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
}
