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
    const truckCap = Math.min(10, Math.max(1, state.totalBins));
    const pct = Math.min(100, Math.round((state.cargoCount / truckCap) * 100));
    document.getElementById('cargo-pct').textContent = pct + '%';
    document.getElementById('cargo-bar').style.width = pct + '%';
    if (state.collectedCount >= state.totalBins && state.cargoCount > 0) {
        status.textContent = 'Tüm konteynerler toplandı! Turuncu Döküm Sahası\'na gidip boşaltın.';
    } else if (state.collectedCount >= state.totalBins && state.cargoCount === 0) {
        status.textContent = 'Vardiya tamamlandı! Amasya tertemiz.';
    } else if (pct >= 100) {
        status.textContent = 'Kasa doldu! Mini haritadaki turuncu Döküm Sahası\'na gidip boşaltın.';
    } else {
        status.textContent = 'Yeşil işaretli konteynerlere yanaşıp durun (E: Topla).';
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

function raySegmentHitsPoly2D(p0, p1, col) {
    const dx = p1.x - p0.x, dz = p1.z - p0.z;
    const poly = col.poly;
    let bestT = null;
    for (let i = 0; i < poly.length; i++) {
        const a = poly[i], b = poly[(i + 1) % poly.length];
        const ex = b[0] - a[0], ez = b[1] - a[1];
        const denom = dx * ez - dz * ex;
        if (Math.abs(denom) < 1e-7) continue;
        const qpx = a[0] - p0.x, qpz = a[1] - p0.z;
        const t = (qpx * ez - qpz * ex) / denom;
        const u = (qpx * dz - qpz * dx) / denom;
        if (t > 0.05 && t < 1.0 && u >= 0.0 && u <= 1.0) {
            const hitY = p0.y + (p1.y - p0.y) * t;
            if (hitY <= col.h + 0.5) {
                if (bestT === null || t < bestT) bestT = t;
            }
        }
    }
    return bestT;
}

    // Camera Obstacle Anti-Clipping: ray-test against exact building polygons
    let bestT = 1.0;
    const camNearby = [];
    querySpatialGrid(
        Math.min(lookAtPos.x, targetPos.x) - 4,
        Math.max(lookAtPos.x, targetPos.x) + 4,
        Math.min(lookAtPos.z, targetPos.z) - 4,
        Math.max(lookAtPos.z, targetPos.z) + 4,
        camNearby
    );
    for (let i = 0; i < camNearby.length; i++) {
        const c = camNearby[i];
        if (!c.active || !c.tall) continue;
        let tHit = null;
        if (c.type === 'poly' && c.poly) {
            tHit = raySegmentHitsPoly2D(lookAtPos, targetPos, c);
        } else if (c.type === 'aabb') {
            tHit = raySegmentHitsAABB(lookAtPos, targetPos, c);
        }
        if (tHit !== null && tHit < bestT) bestT = tHit;
    }
    if (bestT < 1.0) {
        const fullDist = lookAtPos.distanceTo(targetPos);
        const safeDist = Math.max(7.2, bestT * fullDist - 0.8);
        targetPos.copy(lookAtPos).lerp(targetPos, safeDist / Math.max(0.01, fullDist));
        // Slightly lift camera when close to a wall so it never dips inside the truck roof
        targetPos.y = Math.max(targetPos.y, 4.8);
    }

    camera.position.lerp(targetPos, Math.min(1, dt * 7.5));
    camera.lookAt(lookAtPos);
}

const _mmNearby = [];
function drawMiniMap() {
    const canvas = document.getElementById('minimap');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const w = canvas.width, h = canvas.height;
    const halfW = w * 0.5, halfH = h * 0.5;
    const range = 185; // +/- 185m radar radius around truck
    const scale = halfW / range;

    ctx.fillStyle = '#141d28';
    ctx.fillRect(0, 0, w, h);

    const vx = vehicle.pos.x, vz = vehicle.pos.z;
    const toX = x => halfW + (x - vx) * scale;
    const toZ = z => halfH + (z - vz) * scale;

    // 1. Yesilirmak river
    ctx.fillStyle = '#246662';
    for (let i = 0; i < minimapRiverPts.length; i++) {
        const rp = minimapRiverPts[i];
        if (Math.abs(rp.x - vx) > range + 20 || Math.abs(rp.z - vz) > range + 20) continue;
        ctx.fillRect(toX(rp.x) - 3.5, toZ(rp.z) - 3.5, 7, 7);
    }

    // 2. Nearby buildings from 64m spatial hash grid (exact rotated polygons!)
    querySpatialGrid(vx - range, vx + range, vz - range, vz + range, _mmNearby);
    ctx.fillStyle = '#475569';
    for (let i = 0; i < _mmNearby.length; i++) {
        const c = _mmNearby[i];
        if (!c.active || !c.tall) continue;
        if (c.type === 'poly' && c.poly && c.poly.length >= 3) {
            ctx.beginPath();
            ctx.moveTo(toX(c.poly[0][0]), toZ(c.poly[0][1]));
            for (let k = 1; k < c.poly.length; k++) {
                ctx.lineTo(toX(c.poly[k][0]), toZ(c.poly[k][1]));
            }
            ctx.closePath();
            ctx.fill();
        } else if (c.type === 'aabb') {
            const bx = toX(c.cx - c.hx);
            const bz = toZ(c.cz - c.hz);
            ctx.fillRect(bx, bz, Math.max(1.5, c.hx * 2 * scale), Math.max(1.5, c.hz * 2 * scale));
        }
    }

    // 3. Full garbage bins within radar range
    ctx.fillStyle = '#22c55e';
    for (let i = 0; i < bins.length; i++) {
        const b = bins[i];
        if (b.state !== 'full') continue;
        const dx = b.homePos.x - vx, dz = b.homePos.z - vz;
        if (Math.abs(dx) > range || Math.abs(dz) > range) continue;
        ctx.beginPath();
        ctx.arc(halfW + dx * scale, halfH + dz * scale, 2.8, 0, Math.PI * 2);
        ctx.fill();
    }

    // 4. Dump bay marker (clamped to radar edge if outside range)
    const ddx = DUMP_BAY_CENTER.x - vx;
    const ddz = DUMP_BAY_CENTER.z - vz;
    const dDist = Math.hypot(ddx, ddz);
    let mx = halfW + ddx * scale;
    let mz = halfH + ddz * scale;
    if (dDist > range - 14) {
        const ang = Math.atan2(ddz, ddx);
        mx = halfW + Math.cos(ang) * (halfW - 7);
        mz = halfH + Math.sin(ang) * (halfH - 7);
    }
    ctx.fillStyle = '#f59e0b';
    ctx.strokeStyle = '#fef3c7';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(mx, mz, 4.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 5. Truck arrow at center
    ctx.save();
    ctx.translate(halfW, halfH);
    ctx.rotate(-vehicle.heading + Math.PI);
    ctx.fillStyle = '#34d399';
    ctx.beginPath();
    ctx.moveTo(0, -5.5);
    ctx.lineTo(3.8, 4.2);
    ctx.lineTo(-3.8, 4.2);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
}
