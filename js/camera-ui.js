/**
 * ============================================================
 * 10. CINEMATIC CAMERAS (DIŞ / GENİŞ / KOKPİT),
 *     3D WAYPOINT MARKER, COMPASS, ANALOG DIAL & RADAR MAP
 * ============================================================
 */
let nearbyBin = null;
let inDumpZone = false;
let inFuelZone = false;
let inDepotZone = false;
let actionCamPos = null;
let actionCamLook = null;
let _lastCameraMode = -1;
let _wasAnimating = false;
let _smoothCamScale = 1.0;
let _freeCamColScale = 1.0;
const _freeCamPivot = new THREE.Vector3();
const _freeCamRaw = new THREE.Vector3();
let _wpVec = new THREE.Vector3();
let _speedoTicksBuilt = false;
let _compassBuilt = false;
// Pre-allocated camera scratch vectors (zero per-frame allocations!)
const _camFwd = new THREE.Vector3();
const _camLeft = new THREE.Vector3();
const _camTarget = new THREE.Vector3();
const _camRawTarget = new THREE.Vector3();
const _camLook = new THREE.Vector3();
const _camOriginCheck = new THREE.Vector3();
const _camTransLook = new THREE.Vector3();
const _cockpitEye = new THREE.Vector3();
const _cockpitLook = new THREE.Vector3();
const _camSurfOut = { height: 0.032, surface: null };
const _checkRearPos = new THREE.Vector3();

function _sampleCameraMinY(cx, cz) {
    let groundH = 0.032;
    if (typeof sampleSurfaceAndHeight === 'function') {
        groundH = sampleSurfaceAndHeight(cx, cz, state.weather || 0, _camSurfOut).height;
    }
    if (state.weather === 2) {
        groundH = Math.max(groundH, typeof sampleVisualSnowSurfaceY === 'function' ? sampleVisualSnowSurfaceY(cx, cz) : groundH + 0.07);
    }
    return groundH + 0.60;
}

function _sampleCameraObstacleScale(origin, rawTarget, includePolesAndTrees) {
    let minT = 1.0;
    const hasCyl = includePolesAndTrees && typeof raySegmentHitsCylinder === 'function';
    for (let i = 0; i < worldColliders.length; i++) {
        const c = worldColliders[i];
        if (!c.active) continue;
        if (c.type === 'aabb' && c.tall) {
            const tHit = raySegmentHitsAABB(origin, rawTarget, c);
            if (tHit !== null && tHit < minT) minT = tHit;
        } else if (hasCyl && c.type === 'circle') {
            const isLamp = c.kind === 'lamp' || Math.abs((c.h || 0) - 6.5) < 0.2;
            const isTree = c.kind === 'tree' || Math.abs((c.h || 0) - 5.0) < 0.2;
            if (isLamp) {
                const tLamp = raySegmentHitsCylinder(origin, rawTarget, c.cx, c.cz, 0.72, 0.0, 7.1);
                if (tLamp !== null && tLamp < minT) minT = tLamp;
            } else if (isTree) {
                const tTrunk = raySegmentHitsCylinder(origin, rawTarget, c.cx, c.cz, (c.r || 0.55) + 0.35, 0.0, 3.2);
                if (tTrunk !== null && tTrunk < minT) minT = tTrunk;
                const tCanopy = raySegmentHitsCylinder(origin, rawTarget, c.cx, c.cz, 2.05, 2.8, 6.6);
                if (tCanopy !== null && tCanopy < minT) minT = tCanopy;
            }
        }
    }
    return minT;
}

function _syncFreeCamZoomUI(show) {
    const el = document.getElementById('free-cam-zoom');
    if (el) el.classList.toggle('hidden', !show);
}

function checkInteractions() {
    if (state.isAnimating) return;
    const btn = document.getElementById('btn-action');
    const icon = document.getElementById('action-icon');
    const text = document.getElementById('action-text');
    const dockAct = document.getElementById('dock-action');
    const dockActLabel = document.getElementById('dock-action-label');

    const stopped = Math.abs(vehicle.speed) < 1.3;
    inFuelZone = typeof FUEL_STATION_POS !== 'undefined' && vehicle.pos.distanceTo(FUEL_STATION_POS) < 15.5;
    const fuelText = state.isRefueling
        ? (typeof fuelAttendant !== 'undefined' && fuelAttendant && fuelAttendant.phase === 'fueling' ? 'YAKITI KES (BOŞLUK)' : 'YAKIT DOLDURULUYOR...')
        : (inFuelZone && state.fuel < 99.5 && !planFuelStop() ? 'POMPAYA YANAŞ' : 'YAKIT DOLDUR (BOŞLUK)');
    inDepotZone = typeof DEPOT_POS !== 'undefined' && vehicle.pos.distanceTo(DEPOT_POS) < 20.0;
    if (inDepotZone && stopped && !state.isRefueling && !inDumpZone && !nearbyBin) {
        const st = document.getElementById('status-msg');
        if (st && st.textContent.indexOf('Garaj') === -1) {
            st.textContent = '🅿️ Belediye Park Alanı\'ndasınız. Araç değiştirmek için V tuşuna veya üst araç butonuna basın.';
        }
    }

    // Vertical fuel gauge readout beside speedometer
    const fPct = Math.max(0, Math.min(100, Math.round(state.fuel || 0)));
    const fWidget = document.getElementById('fuel-vertical-widget');
    const fFill = document.getElementById('fuel-v-fill');
    if (fFill) {
        fFill.style.height = fPct + '%';
        if (fPct < 20) fFill.style.background = 'linear-gradient(to top, #b91c1c, #ef4444)';
        else if (fPct < 40) fFill.style.background = 'linear-gradient(to top, #d97706, #fbbf24)';
        else fFill.style.background = 'linear-gradient(to top, #15803d, #22c55e, #4ade80)';
    }
    if (fWidget) {
        fWidget.title = 'Dizel Yakıt: ' + fPct + '%';
        fWidget.classList.toggle('fuel-low-pulse', fPct < 20 && !state.isRefueling);
        fWidget.classList.toggle('fuel-refueling', !!state.isRefueling);
    }

    if (state.activeVehicle === 'sweeper') {
        nearbyBin = null;
        inDumpZone = vehicle.pos.distanceTo(DUMP_BAY_CENTER) < 18.0 && (state.sweeperCargo > 1 || state.sweeperDumping);
        if (inFuelZone && stopped && state.fuel < 99.5) {
            icon.textContent = '⛽';
            text.textContent = fuelText;
            if (dockActLabel) dockActLabel.textContent = 'YAKIT';
        } else if ((inDumpZone && stopped) || state.sweeperDumping) {
            icon.textContent = '🚛';
            text.textContent = state.sweeperDumping ? 'DAMPERİ KAPAT (BOŞLUK)' : 'DAMPERİ BOŞALT (BOŞLUK)';
            if (dockActLabel) dockActLabel.textContent = state.sweeperDumping ? 'KAPAT' : 'BOŞALT';
        } else {
            icon.textContent = state.sweeperActive ? '🛑' : '🧹';
            text.textContent = state.sweeperActive ? 'SÜPÜRMEYİ DURDUR (BOŞLUK)' : 'SÜPÜRMEYİ BAŞLAT (BOŞLUK)';
            if (dockActLabel) dockActLabel.textContent = state.sweeperActive ? 'DURDUR' : 'SÜPÜR';
        }
        btn.classList.remove('hidden');
        if (dockAct) {
            dockAct.classList.toggle('active-sky', !!state.sweeperActive);
            dockAct.classList.toggle('active-amber', (inDumpZone && stopped) || !!state.sweeperDumping || (inFuelZone && stopped && state.fuel < 99.5));
            dockAct.classList.remove('active-green');
        }
        return;
    }

    if (state.activeVehicle === 'snowplow') {
        // BOSLUK her zaman bicagi yonetir (arac degistirme: V); yalnizca akaryakitta yakit alir
        nearbyBin = null;
        inDumpZone = false;
        inDepotZone = false;
        const canFuel = inFuelZone && stopped && state.fuel < 99.5;
        icon.textContent = canFuel ? '⛽' : (state.plowDown ? '⬆️' : '⬇️');
        text.textContent = canFuel
            ? fuelText
            : (state.plowDown ? 'BIÇAĞI KALDIR (BOŞLUK)' : 'BIÇAĞI İNDİR (BOŞLUK)');
        if (dockActLabel) dockActLabel.textContent = canFuel ? 'YAKIT' : (state.plowDown ? 'KALDIR' : 'İNDİR');
        btn.classList.remove('hidden');
        if (dockAct) {
            dockAct.classList.toggle('active-sky', !canFuel && state.plowDown);
            dockAct.classList.toggle('active-amber', canFuel);
            dockAct.classList.remove('active-green');
        }
        return;
    }

    if (state.activeVehicle === 'bus' || state.activeVehicle === 'asphalt' || state.activeVehicle === 'bucket') {
        nearbyBin = null; inDumpZone = false;
        const canFuel = inFuelZone && stopped && state.fuel < 99.5;
        if (canFuel) {
            icon.textContent = '⛽'; text.textContent = fuelText;
            if (dockActLabel) dockActLabel.textContent = 'YAKIT';
            btn.classList.remove('hidden');
            if (dockAct) { dockAct.classList.add('active-amber'); dockAct.classList.remove('active-green', 'active-sky'); }
        } else if (state.activeVehicle === 'bus' && stopped && typeof ExtraVehicles !== 'undefined') {
            const st = ExtraVehicles.getTargetBusStop();
            const near = st && Math.hypot(vehicle.pos.x - st.laneX, vehicle.pos.z - st.laneZ) < 10.5;
            icon.textContent = '🚌';
            text.textContent = near ? `DURAKTA KAPILARI AÇ: ${st.name} (BOŞLUK)` : (state.busDoorsOpen ? 'KAPILARI KAPAT (BOŞLUK)' : 'KAPILARI AÇ (BOŞLUK)');
            if (dockActLabel) dockActLabel.textContent = 'KAPI';
            btn.classList.remove('hidden');
            if (dockAct) { dockAct.classList.toggle('active-sky', !!state.busDoorsOpen || !!near); dockAct.classList.remove('active-amber', 'active-green'); }
        } else if (state.activeVehicle === 'asphalt' && stopped && typeof ExtraVehicles !== 'undefined' && ExtraVehicles.getNearestPothole(9.0)) {
            icon.textContent = '🛣️'; text.textContent = 'ASFALT YAMASI YAP (BOŞLUK)';
            if (dockActLabel) dockActLabel.textContent = 'YAMA';
            btn.classList.remove('hidden');
            if (dockAct) { dockAct.classList.add('active-amber'); dockAct.classList.remove('active-green', 'active-sky'); }
        } else if (state.activeVehicle === 'bucket' && stopped && typeof ExtraVehicles !== 'undefined' && ExtraVehicles.getReachableLamp().near) {
            icon.textContent = '💡'; text.textContent = ExtraVehicles.getReachableLamp().plan ? 'SEPETİ YÜKSELT & ONAR (BOŞLUK)' : 'LAMBAYA YANAŞIN YA DA BİRAZ İLERLEYİN';
            if (dockActLabel) dockActLabel.textContent = 'ONAR';
            btn.classList.remove('hidden');
            if (dockAct) { dockAct.classList.add('active-sky'); dockAct.classList.remove('active-amber', 'active-green'); }
        } else {
            btn.classList.add('hidden');
            if (dockAct) dockAct.classList.remove('active-green', 'active-amber', 'active-sky');
        }
        return;
    }

    _checkRearPos.set(
        vehicle.pos.x - Math.sin(vehicle.heading) * 3.4,
        vehicle.pos.y,
        vehicle.pos.z - Math.cos(vehicle.heading) * 3.4
    );

    nearbyBin = null;
    let bestDist = 7.8;
    for (let i = 0; i < bins.length; i++) {
        const b = bins[i];
        if (b.state !== 'full') continue;
        const d = Math.min(_checkRearPos.distanceTo(b.homePos), vehicle.pos.distanceTo(b.homePos));
        if (d < bestDist) { bestDist = d; nearbyBin = b; }
    }

    inDumpZone = vehicle.pos.distanceTo(DUMP_BAY_CENTER) < 18.0 && state.cargoCount > 0;
    if (dockActLabel) dockActLabel.textContent = inFuelZone ? 'YAKIT' : (inDumpZone ? 'BOŞALT' : 'TOPLA');

    if (nearbyBin && stopped) {
        icon.textContent = '🗑️';
        text.textContent = 'ÇÖPÜ TOPLA (BOŞLUK)';
        btn.classList.remove('hidden');
        if (dockAct) { dockAct.classList.add('active-green'); dockAct.classList.remove('active-amber', 'active-sky'); }
    } else if (inDumpZone && stopped) {
        icon.textContent = '🚛';
        text.textContent = 'ÇÖPÜ BOŞALT (BOŞLUK)';
        btn.classList.remove('hidden');
        if (dockAct) { dockAct.classList.add('active-amber'); dockAct.classList.remove('active-green', 'active-sky'); }
    } else if (inFuelZone && stopped && state.fuel < 99.5) {
        icon.textContent = '⛽';
        text.textContent = fuelText;
        btn.classList.remove('hidden');
        if (dockAct) { dockAct.classList.add('active-amber'); dockAct.classList.remove('active-green', 'active-sky'); }
    } else {
        btn.classList.add('hidden');
        if (dockAct) dockAct.classList.remove('active-green', 'active-amber', 'active-sky');
    }
}

function triggerContextAction() {
    if (state.isAnimating) return;
    audio.unlock();
    const stopped = Math.abs(vehicle.speed) < 1.3;
    if (state.isRefueling) { stopRefuel(); return; }
    if (inFuelZone && stopped && state.fuel < 99.5) {
        const statusEl = document.getElementById('status-msg');
        const ok = startRefuel();
        if (statusEl) statusEl.textContent = ok ? '⛽ İstasyon görevlisi yakıt doldurmaya geliyor...' : '⛽ Hortum yetişmiyor: ortadaki pompaların yanına yanaşın.';
        return;
    }
    if (state.activeVehicle === 'sweeper') {
        if ((inDumpZone && stopped) || state.sweeperDumping) toggleSweeperDump();
        else toggleSweeperMode();
        return;
    }
    if (state.activeVehicle === 'snowplow') {
        togglePlowBlade();
        return;
    }
    if (state.activeVehicle === 'bus' || state.activeVehicle === 'asphalt' || state.activeVehicle === 'bucket') {
        if (typeof ExtraVehicles !== 'undefined') ExtraVehicles.triggerAction();
        return;
    }
    if (nearbyBin && stopped) runCollectionSequence(nearbyBin);
    else if (inDumpZone && stopped) runDumpSequence();
}

function buildMissionSegments() {
    const wrap = document.getElementById('mission-segments');
    if (!wrap) return;
    wrap.innerHTML = '';
    const doneCount = state.activeVehicle === 'snowplow'
        ? Math.floor((Math.max(state.plowedRoadPct || 0, (state.plowedMeters / PLOW.goalM) * 100) / 100) * state.totalBins)
        : state.activeVehicle === 'bus'
        ? Math.floor((((state.busStopsDone || 0) % 7) / 7) * state.totalBins)
        : state.activeVehicle === 'asphalt'
        ? Math.floor(((state.potholesFixed || 0) / 5) * state.totalBins)
        : state.activeVehicle === 'bucket'
        ? Math.floor(((state.lampsFixed || 0) / 5) * state.totalBins)
        : state.collectedCount;
    for (let i = 0; i < state.totalBins; i++) {
        const seg = document.createElement('div');
        const done = i < doneCount;
        seg.className = done
            ? 'h-1.5 flex-1 rounded-full bg-amber-400 shadow-[0_0_6px_rgba(251,191,36,0.65)]'
            : 'h-1.5 flex-1 rounded-full bg-slate-200/25';
        wrap.appendChild(seg);
    }
}

function updateMissionUI() {
    const status = document.getElementById('status-msg');
    const lbl = document.getElementById('mission-label');
    const cargoPill = document.getElementById('cargo-pill');
    const cargoIcon = document.getElementById('cargo-icon');
    const barEl = document.getElementById('cargo-bar');
    const waterPill = document.getElementById('water-pill');
    const waterBar = document.getElementById('water-bar');

    if (cargoPill) cargoPill.style.visibility = '';
    if (waterPill) waterPill.classList.toggle('hidden', state.activeVehicle !== 'sweeper');

    if (state.activeVehicle === 'sweeper') {
        const pct = Math.round(state.sweeperCargo);
        const wPct = Math.round(state.sweeperWater || 0);
        const totalL = (typeof roadLitterItems !== 'undefined') ? roadLitterItems.length : 0;
        const sweptL = (typeof state.sweptCount === 'number') ? state.sweptCount : 0;
        if (lbl) lbl.textContent = 'CADDE SÜPÜRME';
        const counter = document.getElementById('bins-counter');
        if (counter && totalL > 0) counter.textContent = sweptL + ' / ' + totalL;
        if (cargoIcon) cargoIcon.textContent = '🧹';
        if (barEl) barEl.style.width = pct + '%';
        if (cargoPill) cargoPill.title = 'Hazne Doluluğu: ' + pct + '%';
        if (waterBar) waterBar.style.width = wPct + '%';
        if (waterPill) waterPill.title = 'Su Tankı: ' + wPct + '%';
        if (status) {
            if (state.weather === 2) status.textContent = '❄️ Karlı havada yol süpürme yapılamaz (Güneşli/Yağmurlu modda çalışır).';
            else if (state.sweeperDumping) status.textContent = 'Vakumlu hazne açık. Kapatmak için BOŞLUK tuşuna basın.';
            else if (state.sweeperActive) status.textContent = 'Fırçalar aktif! Kenardaki yaprak ve çöpleri süpürün (Su: %' + wPct + ').';
            else status.textContent = 'Yol Süpürme Aracı hazır. Başlatmak için BOŞLUK tuşuna basın.';
        }
        buildMissionSegments();
        return;
    }

    if (state.activeVehicle === 'snowplow') {
        const plowPct = Math.max(0, Math.min(100, Math.round(state.plowedRoadPct || 0)));
        if (cargoIcon) cargoIcon.textContent = '❄️';
        if (barEl) barEl.style.width = plowPct + '%';
        if (cargoPill) cargoPill.title = 'Açılan Cadde: %' + plowPct;
        updatePlowMissionUI();
        buildMissionSegments();
        return;
    }

    if (state.activeVehicle === 'bus') {
        const stop = typeof ExtraVehicles !== 'undefined' ? ExtraVehicles.getTargetBusStop() : null;
        const doneS = state.busStopsDone || 0;
        const pax = state.busPassengersServed || 0;
        const pct = Math.round(((doneS % 7) / 7) * 100);
        if (lbl) lbl.textContent = 'OTOBÜS HATTI';
        const counter = document.getElementById('bins-counter');
        if (counter) counter.textContent = `${doneS} Durak • ${pax} Yolcu`;
        if (cargoIcon) cargoIcon.textContent = '🚌';
        if (barEl) barEl.style.width = pct + '%';
        if (cargoPill) cargoPill.title = `Taşınan Yolcu: ${pax}`;
        if (status) {
            status.textContent = stop
                ? `🚌 Sıradaki durak: ${stop.name}. Mavi halkada durup BOŞLUK ile kapıları açın.`
                : '🚌 Belediye otobüsü hazır.';
        }
        buildMissionSegments();
        return;
    }

    if (state.activeVehicle === 'asphalt') {
        const fixed = state.potholesFixed || 0;
        const total = (typeof ExtraVehicles !== 'undefined' && ExtraVehicles.potholes.length) || 5;
        const pct = Math.min(100, Math.round((fixed / total) * 100));
        if (lbl) lbl.textContent = 'ASFALT BAKIM';
        const counter = document.getElementById('bins-counter');
        if (counter) counter.textContent = `${fixed} / ${total} Çukur`;
        if (cargoIcon) cargoIcon.textContent = '🛣️';
        if (barEl) barEl.style.width = pct + '%';
        if (cargoPill) cargoPill.title = `Onarılan Çukur: ${fixed} / ${total}`;
        if (status) {
            if (state.weather === 2) status.textContent = '❄️ Karlı havada sıcak asfalt yaması kapalıdır (Güneşli/Yağmurlu modda çalışır).';
            else if (fixed >= total) status.textContent = '✨ Tüm asfalt çukurları onarıldı! Caddeler pürüzsüz.';
            else status.textContent = '🛣️ İşaretçiyi takip edip çukurun yanında durun ve BOŞLUK ile yama yapın.';
        }
        buildMissionSegments();
        return;
    }

    if (state.activeVehicle === 'bucket') {
        const fixed = state.lampsFixed || 0;
        const total = (typeof ExtraVehicles !== 'undefined' && ExtraVehicles.faultyLamps.length) || 5;
        const pct = Math.min(100, Math.round((fixed / total) * 100));
        if (lbl) lbl.textContent = 'AYDINLATMA';
        const counter = document.getElementById('bins-counter');
        if (counter) counter.textContent = `${fixed} / ${total} Lamba`;
        if (cargoIcon) cargoIcon.textContent = '💡';
        if (barEl) barEl.style.width = pct + '%';
        if (cargoPill) cargoPill.title = `Onarılan Lamba: ${fixed} / ${total}`;
        if (status) {
            if (fixed >= total) status.textContent = '✨ Tüm arızalı sokak lambaları onarıldı!';
            else status.textContent = '💡 Kırmızı yanıp sönen arızalı lambanın yanında durup BOŞLUK ile sepeti yükseltin.';
        }
        buildMissionSegments();
        return;
    }

    if (cargoIcon) cargoIcon.textContent = '📦';

    if (lbl) lbl.textContent = 'KONTEYNER';
    const counter = document.getElementById('bins-counter');
    if (counter) counter.textContent = state.collectedCount + ' / ' + state.totalBins;
    const pct = Math.min(100, Math.round((state.cargoCount / state.totalBins) * 100));
    if (barEl) barEl.style.width = pct + '%';
    if (cargoPill) cargoPill.title = 'Kasa Doluluğu: ' + pct + '%';
    if (status) {
        if (state.collectedCount >= state.totalBins && state.cargoCount > 0) {
            status.textContent = 'Tüm konteynerler dolu! Doğu kapısından Atık Depolama Sahası\'na gidin.';
        } else if (state.collectedCount >= state.totalBins && state.cargoCount === 0) {
            status.textContent = 'Vardiya tamamlandı! Şehir tertemiz.';
        } else {
            status.textContent = 'Sarı işaretçiyi takip edip konteynere yanaşın.';
        }
    }
    buildMissionSegments();
}

function getActiveWaypoint() {
    if (state.activeVehicle === 'sweeper') {
        if (state.sweeperCargo >= 80) {
            return { pos: DUMP_BAY_CENTER, isLandfill: true, icon: '🏭' };
        }
        return null;
    }
    if (state.activeVehicle === 'snowplow') return null;    // kendi rotasini surucu secer
    if (state.activeVehicle === 'bus' && typeof ExtraVehicles !== 'undefined') {
        const stop = ExtraVehicles.getTargetBusStop();
        return stop ? { pos: new THREE.Vector3(stop.laneX, 0, stop.laneZ), isLandfill: false, icon: '🚌' } : null;
    }
    if (state.activeVehicle === 'asphalt' && typeof ExtraVehicles !== 'undefined') {
        const hole = ExtraVehicles.getNearestPothole();
        return hole ? { pos: hole.pos, isLandfill: false, icon: '🛣️' } : null;
    }
    if (state.activeVehicle === 'bucket' && typeof ExtraVehicles !== 'undefined') {
        const lamp = ExtraVehicles.getNearestFaultyLamp();
        return lamp ? { pos: lamp.pos, isLandfill: false, icon: '💡' } : null;
    }
    let nearest = null;
    let bestD = Infinity;
    for (let i = 0; i < bins.length; i++) {
        const b = bins[i];
        if (b.state !== 'full') continue;
        const d = vehicle.pos.distanceTo(b.homePos);
        if (d < bestD) { bestD = d; nearest = b; }
    }
    if (nearest) return { pos: nearest.homePos, isLandfill: false, icon: '🗑️' };
    if (state.cargoCount > 0) return { pos: DUMP_BAY_CENTER, isLandfill: true, icon: '🏭' };
    return null;
}

function updateWaypointMarker() {
    const el = document.getElementById('waypoint-marker');
    if (!el || !camera) return;
    if (state.isAnimating) { el.classList.add('hidden'); return; }

    const wp = getActiveWaypoint();
    if (!wp) { el.classList.add('hidden'); return; }

    const dist = Math.round(vehicle.pos.distanceTo(wp.pos));
    _wpVec.set(wp.pos.x, wp.isLandfill ? 7.4 : 4.2, wp.pos.z);
    _wpVec.project(camera);

    const w = window.innerWidth;
    const h = window.innerHeight;
    let sx = (_wpVec.x * 0.5 + 0.5) * w;
    let sy = (-_wpVec.y * 0.5 + 0.5) * h;

    // Behind camera -> pin cleanly to bottom-left/right edge indicator
    if (_wpVec.z > 1.0) {
        sx = _wpVec.x > 0 ? 52 : w - 52;
        sy = h * 0.42;
    }
    sx = Math.max(46, Math.min(w - 46, sx));
    sy = Math.max(96, Math.min(h - 150, sy));
    if (sx < 265 && sy < 138) sy = 138;

    el.classList.remove('hidden');
    el.style.transform = `translate(${sx}px, ${sy}px) translate(-50%, -100%)`;

    const diamond = document.getElementById('wp-diamond');
    const iconEl = document.getElementById('wp-icon');
    const distEl = document.getElementById('wp-dist');
    if (diamond) diamond.className = wp.isLandfill ? 'wp-diamond wp-landfill' : 'wp-diamond';
    if (iconEl) iconEl.textContent = wp.icon;
    if (distEl) distEl.textContent = dist + ' m';
}

function buildCompassStrip() {
    const strip = document.getElementById('compass-strip');
    if (!strip || _compassBuilt) return;
    _compassBuilt = true;
    const labels = ['K', 'KD', 'D', 'GD', 'G', 'GB', 'B', 'KB'];
    // Render 3 full 360° cycles for seamless horizontal wrapping (6 px per degree!)
    let html = '';
    for (let rep = 0; rep < 3; rep++) {
        for (let deg = 0; deg < 360; deg += 15) {
            const idx = deg / 45;
            const isCard = deg % 45 === 0;
            html += `<span style="display:inline-block;width:90px;text-align:center;" class="${isCard ? 'text-white font-extrabold' : 'text-slate-400/60 text-[9px]'}">${isCard ? labels[idx] : '|'}</span>`;
        }
    }
    strip.innerHTML = html;
}

function updateCompass() {
    buildCompassStrip();
    const strip = document.getElementById('compass-strip');
    if (!strip) return;
    // vehicle.heading = Math.PI faces North (-Z) -> map heading to compass degrees [0..360)
    let deg = ((-vehicle.heading + Math.PI) * 180 / Math.PI) % 360;
    if (deg < 0) deg += 360;
    // 15 deg per 90px span = 6px per degree; center of wrap (240px wide) is 120px
    const pxOffset = (deg + 360) * 6 - 120 + 45;
    strip.style.transform = `translateX(${-pxOffset}px)`;

    // Update shift timer cleanly
    const tEl = document.getElementById('shift-timer');
    if (tEl) {
        const mins = Math.floor(state.shiftTimer / 60);
        const secs = Math.floor(state.shiftTimer % 60);
        tEl.textContent = String(mins).padStart(2, '0') + ':' + String(secs).padStart(2, '0');
    }
}

function buildSpeedoTicks() {
    const g = document.getElementById('speedo-ticks');
    if (!g || _speedoTicksBuilt) return;
    _speedoTicksBuilt = true;
    let s = '';
    for (let i = 0; i <= 12; i++) {
        const ang = (-128 + (i / 12) * 256) * Math.PI / 180;
        const isMajor = i % 2 === 0;
        const r1 = isMajor ? 52 : 56;
        const r2 = 62;
        const x1 = 80 + Math.sin(ang) * r1;
        const y1 = 80 - Math.cos(ang) * r1;
        const x2 = 80 + Math.sin(ang) * r2;
        const y2 = 80 - Math.cos(ang) * r2;
        const col = i >= 10 ? '#ef4444' : (isMajor ? 'rgba(255,255,255,0.85)' : 'rgba(255,255,255,0.35)');
        s += `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${col}" stroke-width="${isMajor ? 2.4 : 1.4}" stroke-linecap="round"/>`;
    }
    g.innerHTML = s;
}

function updateSpeedometer(kmh, rpmNorm) {
    buildSpeedoTicks();
    const maxDial = Math.max(55, Math.ceil(((state.maxSpeedKmh || 44) + 5) / 5) * 5);
    const frac = Math.max(0, Math.min(1, kmh / maxDial));

    const speedEl = document.getElementById('speed-display');
    if (speedEl) speedEl.textContent = kmh;

    const needle = document.getElementById('speedo-needle');
    if (needle) {
        const deg = -128 + frac * 256;
        needle.setAttribute('transform', `rotate(${deg.toFixed(1)} 80 80)`);
    }

    const arc = document.getElementById('speedo-arc');
    if (arc) {
        const totalLen = 286;
        arc.setAttribute('stroke-dashoffset', (totalLen * (1 - frac)).toFixed(1));
        arc.setAttribute('stroke', vehicle.gear === 'R' ? '#f59e0b' : (frac > 0.8 ? '#ef4444' : '#22c55e'));
    }

    const gearPill = document.getElementById('speedo-gear-pill');
    if (gearPill) {
        gearPill.textContent = vehicle.gearLabel || vehicle.gear;
        gearPill.className = vehicle.gear !== 'R'
            ? 'px-2 py-0.5 rounded bg-emerald-500/20 border border-emerald-400/70 text-[10px] font-black mono text-emerald-300 leading-none'
            : 'px-2 py-0.5 rounded bg-amber-500/20 border border-amber-400/70 text-[10px] font-black mono text-amber-300 leading-none';
    }
}

function updateCamera(dt, elapsed = 0) {
    const camVehPos = vehicle.renderPos || vehicle.pos;
    const camVehHeading = (typeof vehicle.renderHeading === 'number') ? vehicle.renderHeading : vehicle.heading;
    _camFwd.set(Math.sin(camVehHeading), 0, Math.cos(camVehHeading));
    // Note: in this coordinate system (Math.cos(h), 0, -Math.sin(h)) points to driver's LEFT (+X local);
    // curb-facing RIGHT (-X local) is therefore -_camLeft!
    _camLeft.set(Math.cos(camVehHeading), 0, -Math.sin(camVehHeading));
    const forward = _camFwd;
    const right = _camLeft;
    const targetPos = _camTarget;
    const lookAtPos = _camLook;
    const speedFrac = Math.min(1, Math.abs(vehicle.speed) / 12.0);

    // Toggle external cab vs dedicated wide-angle cockpit interior cleanly on BOTH Blender & procedural vehicles
    const setCockpitVisibility = (inCockpit, targetFov) => {
        document.body.classList.toggle('cockpit-mode', !!inCockpit);
        if (cockpitInteriorGroup) cockpitInteriorGroup.visible = inCockpit;
        const isGarbage = state.activeVehicle === 'garbage';
        for (let i = 0; i < VEHICLE_KEYS.length; i++) {
            const st = getVehicleStore(VEHICLE_KEYS[i]);
            const cab = st.loaded && st.bodyGroup ? st.bodyGroup.getObjectByName('Cab_Body') : null;
            if (cab) cab.visible = !(inCockpit && VEHICLE_KEYS[i] === state.activeVehicle);
        }
        const outerCab = cabBody ? cabBody.getObjectByName('Cab_Shell_Outer') : null;
        const wsGasket = cabBody ? cabBody.getObjectByName('Windshield_Gasket') : null;
        if (outerCab) outerCab.visible = !(inCockpit && isGarbage);
        if (wsGasket) wsGasket.visible = !(inCockpit && isGarbage);

        if (Math.abs(camera.fov - targetFov) > 0.15) {
            camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 8);
            camera.updateProjectionMatrix();
        }
        const wantNear = inCockpit ? cockpitLook.near : 0.35;
        if (Math.abs(camera.near - wantNear) > 0.01) {
            camera.near = wantNear;
            camera.updateProjectionMatrix();
        }
        // Subtle interior-only cabin fill light (always visible, intensity toggled -> zero shader stall!)
        if (typeof dashBounceLight !== 'undefined' && dashBounceLight) {
            const tod = state.timeOfDay || 0;
            dashBounceLight.intensity = inCockpit ? (tod === 2 ? 0.55 : (tod === 1 ? 0.42 : 0.32)) : 0.0;
            dashBounceLight.color.setHex(tod === 2 ? 0xbadbff : (tod === 1 ? 0xffd2a1 : 0xe4edf7));
        }
    };

    if (state.isAnimating) {
        _wasAnimating = true;
        _syncFreeCamZoomUI(false);
        setCockpitVisibility(false, 54);
        if (!actionCamPos) {
            const sideSign = (state.animType === 'collect' && typeof state.animCamSide === 'number')
                ? state.animCamSide
                : (state.animType === 'dump' ? -1 : 1);
            const dist = state.animType === 'dump' ? 14.5 : 10.6;
            actionCamLook = camVehPos.clone()
                .addScaledVector(forward, -2.5)
                .add(new THREE.Vector3(0, 1.65, 0));
            const rawAct = camVehPos.clone()
                .addScaledVector(forward, -dist * 0.68)
                .addScaledVector(right, sideSign * dist * 0.56)
                .add(new THREE.Vector3(0, 4.1, 0));
            const hitT = _sampleCameraObstacleScale(actionCamLook, rawAct, true);
            const safeScale = hitT < 0.999 ? Math.max(0.55, hitT * 0.88) : 1.0;
            actionCamPos = actionCamLook.clone().lerp(rawAct, safeScale);
            actionCamPos.y = Math.max(_sampleCameraMinY(actionCamPos.x, actionCamPos.z), actionCamPos.y);
        }
        camera.position.lerp(actionCamPos, Math.min(1, dt * 6.0));
        camera.lookAt(actionCamLook);
        return;
    } else {
        actionCamPos = null;
        actionCamLook = null;
    }

    const modeChanged = (_lastCameraMode !== state.cameraMode) || _wasAnimating;
    _lastCameraMode = state.cameraMode;
    _wasAnimating = false;
    _syncFreeCamZoomUI(state.cameraMode === 6);

    if (state.cameraMode === 3) {
        // Mode 3: ETS 2-Style Airy High-Seat Commercial Truck Cockpit (wide downward road view + Height Slider!)
        const aspect = window.innerWidth / Math.max(1, window.innerHeight);
        const isShortMobile = window.innerHeight <= 540 || aspect > 1.85;
        const userFov = state.baseFov || 62;
        const isPortrait = aspect < 0.95;
        const baseFov = isPortrait
            ? Math.max(68, userFov + 6)
            : (isShortMobile ? Math.max(66, userFov + 5) : Math.max(62, userFov + 4));
        const seatH = (typeof state.cameraHeightOffset === 'number') ? state.cameraHeightOffset : 0.18;
        const freeLook = typeof cockpitGLB !== 'undefined' && cockpitGLB.loaded;
        if (freeLook && modeChanged) resetCockpitLook(true);
        const lookZoom = freeLook ? cockpitLook.zoom : 1;
        setCockpitVisibility(true, (baseFov + speedFrac * 1.5) * lookZoom);
        if (modeChanged) {
            camera.fov = baseFov;
            camera.near = cockpitLook.near;
            camera.updateProjectionMatrix();
        }
        const cabShakeY = (vehicle.renderCabShakeY || 0) + (vehicle.seatBounceY || 0);
        const cabShakeRoll = vehicle.renderCabShakeRoll || 0;
        _cockpitEye.set(0.28, (isShortMobile ? 2.38 : 2.42) + seatH + cabShakeY, isShortMobile ? 1.40 : 1.42);
        _cockpitLook.set(0.22, (isShortMobile ? 1.00 - seatH * 0.85 : 1.06 - seatH * 0.90) + cabShakeY * 0.5, 14.0);
        // Blender kokpiti: ETS2 tarzi serbest bakis (js/cockpit.js)
        if (freeLook) computeCockpitView(dt, _cockpitEye, _cockpitLook, cabShakeY);
        const activeSusp = getActiveVehicleSusp();
        const activeRoot = getActiveVehicleRoot();
        if (activeRoot && activeSusp) {
            activeRoot.updateMatrixWorld(true);
            _cockpitEye.applyMatrix4(activeSusp.matrixWorld);
            _cockpitLook.applyMatrix4(activeSusp.matrixWorld);
        }
        if (typeof camTransition !== 'undefined' && camTransition.active) {
            camTransition.t += dt;
            const p = Math.min(1, camTransition.t / camTransition.dur);
            const ease = p * p * (3 - 2 * p);
            camera.position.lerpVectors(camTransition.fromPos, _cockpitEye, ease);
            camera.position.y += Math.sin(p * Math.PI) * 3.8;
            camera.up.set(0, 1, 0);
            _camTransLook.copy(camTransition.fromLook).lerp(_cockpitLook, ease);
            camera.lookAt(_camTransLook);
            if (p >= 1) camTransition.active = false;
            if (freeLook) updateBlenderCockpit();
            return;
        }
        camera.position.copy(_cockpitEye);
        camera.up.set(Math.sin(cabShakeRoll), Math.cos(cabShakeRoll), 0);
        camera.lookAt(_cockpitLook);
        if (freeLook) updateBlenderCockpit();
        return;
    }

    // Mode 6: Serbest Kamera (360° Free Orbit + Clamped Pitch [8°..78°] + Smooth Zoom [5.5..30 m])
    if (state.cameraMode === 6 && typeof freeCam !== 'undefined') {
        const userFov = state.baseFov || 62;
        const aspectF = window.innerWidth / Math.max(1, window.innerHeight);
        const isPortraitF = aspectF < 0.95;
        const pDistF = isPortraitF ? Math.min(1.42, 1.0 + (1.0 - aspectF) * 0.9) : 1.0;
        setCockpitVisibility(false, userFov + (isPortraitF ? 8 : 2));
        if (modeChanged) {
            camera.fov = userFov + 2;
            camera.updateProjectionMatrix();
            freeCam.targetYaw = camVehHeading + Math.PI - 0.52;
            freeCam.currentYaw = freeCam.targetYaw;
            freeCam.targetPitch = 0.36;
            freeCam.currentPitch = 0.36;
            freeCam.targetDistance = Math.max(freeCam.minDistance, Math.min(freeCam.maxDistance, freeCam.targetDistance || 12.5));
            freeCam.currentDistance = freeCam.targetDistance;
            freeCam.zoomHoldDir = 0;
            _freeCamColScale = 1.0;
        }
        // Continuous press-and-hold +/- zoom support
        if (freeCam.zoomHoldDir !== 0) {
            freeCam.targetDistance = Math.max(
                freeCam.minDistance,
                Math.min(freeCam.maxDistance, freeCam.targetDistance + freeCam.zoomHoldDir * 14.0 * dt)
            );
        }
        freeCam.targetPitch = Math.max(freeCam.minPitch, Math.min(freeCam.maxPitch, freeCam.targetPitch));
        freeCam.targetDistance = Math.max(freeCam.minDistance, Math.min(freeCam.maxDistance, freeCam.targetDistance));

        const kRot = 1.0 - Math.exp(-dt * 12.0);
        const kZoom = 1.0 - Math.exp(-dt * 10.0);
        freeCam.currentYaw += (freeCam.targetYaw - freeCam.currentYaw) * kRot;
        freeCam.currentPitch += (freeCam.targetPitch - freeCam.currentPitch) * kRot;
        freeCam.currentDistance += (freeCam.targetDistance - freeCam.currentDistance) * kZoom;

        const pivotX = camVehPos.x;
        const pivotY = camVehPos.y + 1.85;
        const pivotZ = camVehPos.z;
        const cosP = Math.cos(freeCam.currentPitch);
        const sinP = Math.sin(freeCam.currentPitch);
        const dist = freeCam.currentDistance * pDistF;
        const rawCx = pivotX + Math.sin(freeCam.currentYaw) * cosP * dist;
        const rawCz = pivotZ + Math.cos(freeCam.currentYaw) * cosP * dist;
        const rawCy = Math.max(_sampleCameraMinY(rawCx, rawCz), pivotY + sinP * dist);

        // Smooth wall, tree-branch & street-lamp collision pull-in for Free Camera!
        _freeCamPivot.set(pivotX, pivotY, pivotZ);
        _freeCamRaw.set(rawCx, rawCy, rawCz);
        const hitT = _sampleCameraObstacleScale(_freeCamPivot, _freeCamRaw, true);
        const minFrac = Math.min(1.0, 2.8 / Math.max(2.8, dist));
        const wantScale = hitT < 0.999 ? Math.max(minFrac, hitT * 0.88) : 1.0;
        const colRate = wantScale < _freeCamColScale ? 14.0 : 4.2;
        _freeCamColScale += (wantScale - _freeCamColScale) * Math.min(1, dt * colRate);

        const cx = pivotX + (rawCx - pivotX) * _freeCamColScale;
        const cz = pivotZ + (rawCz - pivotZ) * _freeCamColScale;
        const cy = Math.max(_sampleCameraMinY(cx, cz), pivotY + (rawCy - pivotY) * _freeCamColScale);

        targetPos.set(cx, cy, cz);
        lookAtPos.set(pivotX, pivotY, pivotZ);

        if (typeof camTransition !== 'undefined' && camTransition.active) {
            camTransition.t += dt;
            const p = Math.min(1, camTransition.t / camTransition.dur);
            const ease = p * p * (3 - 2 * p);
            camera.position.lerpVectors(camTransition.fromPos, targetPos, ease);
            camera.position.y += Math.sin(p * Math.PI) * 5.0;
            camera.up.set(0, 1, 0);
            _camTransLook.copy(camTransition.fromLook).lerp(lookAtPos, ease);
            camera.lookAt(_camTransLook);
            if (p >= 1) camTransition.active = false;
            return;
        }
        camera.position.copy(targetPos);
        camera.up.set(0, 1, 0);
        camera.lookAt(lookAtPos);
        return;
    }

    // Exterior Camera Modes:
    // 0: Dış | 1: Geniş | 2: Yüksek | 4: Yan (curb-right) | 5: Arka Çapraz (3/4 rear-right)
    const userFov = state.baseFov || 62;
    const hOff = (typeof state.cameraHeightOffset === 'number') ? state.cameraHeightOffset * 2.4 : 0;
    const aspectE = window.innerWidth / Math.max(1, window.innerHeight);
    const isPortraitE = aspectE < 0.95;
    const pMult = isPortraitE ? Math.min(1.60, Math.max(1.18, 1.0 + (1.0 - aspectE) * 1.12)) : 1.0;
    const pFov = isPortraitE ? 7 : 0;
    let backDist = 10.2, sideCurbOff = 0, camHeight = 3.35 + hOff, baseFov = userFov, lookAhead = 6.2, lookSide = 0, lookY = 2.05;
    if (state.cameraMode === 2) {
        backDist = 21.5; camHeight = 15.8 + hOff * 2.0; baseFov = userFov + 4; lookAhead = 3.5; lookY = 1.0;
    } else if (state.cameraMode === 1) {
        backDist = 14.2; camHeight = 4.95 + hOff; baseFov = userFov + 8; lookAhead = 4.8; lookY = 1.9;
    } else if (state.cameraMode === 4) {
        // Yan Kamera: curb-facing right side (-_camLeft), slightly outward & angled forward/down for bin alignment
        backDist = 1.85; sideCurbOff = 6.2; camHeight = 2.95 + hOff * 0.7; baseFov = userFov + 4;
        lookAhead = 2.2; lookSide = 0.6; lookY = 1.45;
    } else if (state.cameraMode === 5) {
        // Arka Çapraz: classic 3/4 rear-right diagonal framing hopper, workers, curbside bins & road ahead
        backDist = 9.2; sideCurbOff = 5.4; camHeight = 4.15 + hOff * 0.85; baseFov = userFov + 4;
        lookAhead = 2.8; lookSide = 0.35; lookY = 1.75;
    }
    if (isPortraitE) {
        const dScale = state.cameraMode === 2 ? Math.min(1.22, pMult) : pMult;
        backDist *= dScale;
        sideCurbOff *= dScale;
        camHeight *= (1.0 + (dScale - 1.0) * 0.65);
        baseFov += pFov;
    }
    setCockpitVisibility(false, baseFov + speedFrac * 4.0);
    if (modeChanged) {
        camera.fov = baseFov;
        camera.updateProjectionMatrix();
        _smoothCamScale = 1.0;
    }

    const roadBob = state.cameraMode === 2 ? 0 : (vehicle.renderCabShakeY || 0) * 0.85;
    _camRawTarget.copy(camVehPos)
        .addScaledVector(forward, -backDist)
        .addScaledVector(_camLeft, -sideCurbOff);
    _camRawTarget.y += camHeight + roadBob;

    lookAtPos.copy(camVehPos)
        .addScaledVector(forward, lookAhead)
        .addScaledVector(_camLeft, -lookSide);
    lookAtPos.y += lookY;

    // Smooth Ray-Clipping Protection (buildings + street lamps + tree trunks/branches on Side/Rear/Ext cams!)
    let targetScale = 1.0;
    if (state.cameraMode !== 2) {
        _camOriginCheck.copy(camVehPos);
        _camOriginCheck.y += 2.2;
        const checkPoles = (state.cameraMode === 4 || state.cameraMode === 5 || state.cameraMode === 0);
        const hitT = _sampleCameraObstacleScale(_camOriginCheck, _camRawTarget, checkPoles);
        const minScale = state.cameraMode === 4 ? 0.40 : 0.48;
        targetScale = hitT < 0.999 ? Math.max(minScale, hitT * 0.88) : 1.0;
    }
    _smoothCamScale += (targetScale - _smoothCamScale) * Math.min(1, dt * (targetScale < _smoothCamScale ? 11.0 : 3.8));

    targetPos.copy(camVehPos)
        .addScaledVector(forward, -backDist * _smoothCamScale)
        .addScaledVector(_camLeft, -sideCurbOff * _smoothCamScale);
    const minGroundY = _sampleCameraMinY(targetPos.x, targetPos.z);
    targetPos.y = Math.max(
        minGroundY,
        camVehPos.y + Math.max(2.15, camHeight * (0.35 + 0.65 * _smoothCamScale) + roadBob)
    );

    // Smooth cinematic camera fly transition when switching vehicles (vehicles stay put!)
    if (typeof camTransition !== 'undefined' && camTransition.active) {
        camTransition.t += dt;
        const p = Math.min(1, camTransition.t / camTransition.dur);
        const ease = p * p * (3 - 2 * p);
        camera.position.lerpVectors(camTransition.fromPos, targetPos, ease);
        camera.position.y += Math.sin(p * Math.PI) * 6.5;
        camera.up.set(0, 1, 0);
        _camTransLook.copy(camTransition.fromLook).lerp(lookAtPos, ease);
        camera.lookAt(_camTransLook);
        if (p >= 1) camTransition.active = false;
        return;
    }

    // Snap immediately on camera-mode switch so camera NEVER flies through the solid cab or buildings!
    if (modeChanged || camera.position.distanceTo(targetPos) > 22) {
        camera.position.copy(targetPos);
    } else {
        const followRate = (state.cameraMode === 4 || state.cameraMode === 5) ? 8.5 : 10.0;
        camera.position.lerp(targetPos, 1.0 - Math.exp(-dt * followRate));
    }
    camera.up.set(0, 1, 0);
    camera.lookAt(lookAtPos);
}

const CITY_DISTRICT_BADGES = [
    { t: 'O', x: -24, z: -72, bg: '#f59e0b', ring: '#fff7d6', fg: '#1f2937' },
    { t: 'E', x: -24, z: -24, bg: '#0b1f4f', ring: '#3b82f6', ring2: '#ef4444', fg: '#ffffff' },
    { t: '+', x: 72, z: -24, bg: '#ffffff', ring: '#dc2626', fg: '#dc2626' }
];

function drawMiniMap() {
    const canvas = document.getElementById('minimap');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const w = canvas.width, h = canvas.height;
    const cx = w / 2, cy = h / 2, R = w / 2;

    ctx.clearRect(0, 0, w, h);
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, R - 1, 0, Math.PI * 2);
    ctx.clip();

    // Dark topographic radar background
    const bgGrad = ctx.createRadialGradient(cx, cy, 4, cx, cy, R);
    bgGrad.addColorStop(0, '#1e2c3a');
    bgGrad.addColorStop(1, '#0f1722');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);

    // Heading-up centered radar centered around player truck! (scale: 0.72 px per meter)
    const scale = 0.68;
    const toMX = x => cx + (x - vehicle.pos.x) * scale;
    const toMZ = z => cy + (z - vehicle.pos.z) * scale;

    // Subtle concentric radar range rings
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
    ctx.lineWidth = 1;
    [22, 44, 64].forEach(rr => {
        ctx.beginPath(); ctx.arc(cx, cy, rr, 0, Math.PI * 2); ctx.stroke();
    });

    // Stream (x = -48): flowing blue or winter ice-blue
    ctx.fillStyle = state.weather === 2 ? 'rgba(147, 197, 253, 0.72)' : 'rgba(14, 165, 233, 0.68)';
    ctx.fillRect(toMX(-48) - 4.5, toMZ(-120), 9, 240 * scale);

    // Rail corridor (z = -48): dashed track line
    ctx.save();
    ctx.strokeStyle = 'rgba(203, 213, 225, 0.75)';
    ctx.lineWidth = 2.5;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.moveTo(toMX(-112), toMZ(-48));
    ctx.lineTo(toMX(112), toMZ(-48));
    ctx.stroke();
    ctx.restore();
    if (typeof TrainWorld !== 'undefined' && typeof TrainWorld.getMapInfo === 'function') {
        const ti = TrainWorld.getMapInfo();
        for (let i = 0; i < ti.crossings.length; i++) {
            const c = ti.crossings[i];
            if (!c.warnActive && c.closeAmt < 0.08) continue;
            ctx.fillStyle = '#ef4444';
            ctx.beginPath(); ctx.arc(toMX(c.x), toMZ(ti.z), 3.2, 0, Math.PI * 2); ctx.fill();
        }
        if (ti.active) {
            ctx.fillStyle = '#f87171';
            ctx.fillRect(toMX(ti.x - 21), toMZ(ti.z) - 2.5, 42 * scale, 5);
        }
    }

    // 4x4 Asphalt Roads + 4 Bridges
    ctx.fillStyle = 'rgba(100, 116, 139, 0.72)';
    [-96, 0, 48, 96].forEach(r => {
        ctx.fillRect(toMX(r) - 3.5, toMZ(-102), 7, 204 * scale);
        ctx.fillRect(toMX(-102), toMZ(r) - 3.5, 204 * scale, 7);
    });
    // Landfill access road (z = -96)
    ctx.fillRect(toMX(96), toMZ(-96) - 3.5, 16 * scale, 7);

    // Large Landfill Zone (80x52m: X=112..192, Z=-108..-56)
    ctx.fillStyle = 'rgba(245, 158, 11, 0.25)';
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 1.5;
    const lx = toMX(112), lz = toMZ(-108);
    ctx.fillRect(lx, lz, 80 * scale, 52 * scale);
    ctx.strokeRect(lx, lz, 80 * scale, 52 * scale);

    // Gate Status (z = -96)
    ctx.fillStyle = gateObj.isOpen ? '#22c55e' : '#ef4444';
    ctx.fillRect(toMX(111), toMZ(-103), 3, 14 * scale);

    // Fuel Station Icon (red/amber badge 'F') & Municipal Depot Icon (blue badge 'P')
    if (typeof FUEL_STATION_POS !== 'undefined') {
        const fx = toMX(FUEL_STATION_POS.x), fz = toMZ(FUEL_STATION_POS.z);
        ctx.fillStyle = '#dc2626';
        ctx.beginPath(); ctx.arc(fx, fz, 6.5, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#fde047'; ctx.lineWidth = 1.2; ctx.stroke();
        ctx.fillStyle = '#ffffff'; ctx.font = 'bold 8px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('Y', fx, fz + 0.5);
    }
    if (typeof DEPOT_POS !== 'undefined') {
        const dx = toMX(DEPOT_POS.x), dz = toMZ(DEPOT_POS.z);
        ctx.fillStyle = '#1d4ed8';
        ctx.beginPath(); ctx.arc(dx, dz, 6.5, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 1.2; ctx.stroke();
        ctx.fillStyle = '#ffffff'; ctx.font = 'bold 8px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('P', dx, dz + 0.5);
    }

    // Faz 4 rozetleri: okul (O), emniyet (E, mavi-kirmizi cerceve), hastane (+)
    CITY_DISTRICT_BADGES.forEach(b => {
        const px = toMX(b.x), pz = toMZ(b.z);
        ctx.fillStyle = b.bg; ctx.beginPath(); ctx.arc(px, pz, 6.5, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = b.ring; ctx.lineWidth = 1.4; ctx.stroke();
        if (b.ring2) { ctx.strokeStyle = b.ring2; ctx.beginPath(); ctx.arc(px, pz, 6.5, -Math.PI / 2, Math.PI / 2); ctx.stroke(); }
        ctx.fillStyle = b.fg; ctx.font = b.t === '+' ? 'bold 12px sans-serif' : 'bold 8px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(b.t, px, pz + 0.5);
    });

    // Guide line to active waypoint
    const wp = getActiveWaypoint();
    if (wp) {
        ctx.save();
        ctx.strokeStyle = wp.isLandfill ? 'rgba(251,146,60,0.85)' : 'rgba(251,191,36,0.85)';
        ctx.lineWidth = 2;
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(toMX(wp.pos.x), toMZ(wp.pos.z));
        ctx.stroke();
        ctx.restore();
    }

    // AI Traffic dots
    if (state.trafficEnabled) {
        ctx.fillStyle = 'rgba(203, 213, 225, 0.65)';
        trafficVehicles.forEach(tv => {
            ctx.fillRect(toMX(tv.group.position.x) - 1.2, toMZ(tv.group.position.z) - 1.2, 2.4, 2.4);
        });
    }

    // Full Bins (veya Faz 4 araclarina ozel hedef noktalari)
    if (state.activeVehicle === 'bus' && typeof CityExtras !== 'undefined') {
        const targetS = typeof ExtraVehicles !== 'undefined' ? ExtraVehicles.getTargetBusStop() : null;
        CityExtras.BUS_STOPS.forEach(st => {
            const isT = targetS && targetS.id === st.id;
            ctx.fillStyle = isT ? '#38bdf8' : '#1d4ed8';
            const s = isT ? 6 : 4;
            ctx.fillRect(toMX(st.laneX) - s * 0.5, toMZ(st.laneZ) - s * 0.5, s, s);
        });
    } else if (state.activeVehicle === 'asphalt' && typeof ExtraVehicles !== 'undefined') {
        ExtraVehicles.potholes.forEach(p => {
            if (p.patched) return;
            ctx.fillStyle = '#f97316';
            ctx.beginPath(); ctx.arc(toMX(p.pos.x), toMZ(p.pos.z), 3.6, 0, Math.PI * 2); ctx.fill();
        });
    } else if (state.activeVehicle === 'bucket' && typeof ExtraVehicles !== 'undefined') {
        ExtraVehicles.faultyLamps.forEach(l => {
            if (l.fixed) return;
            ctx.fillStyle = '#ef4444';
            ctx.beginPath(); ctx.arc(toMX(l.pos.x), toMZ(l.pos.z), 3.6, 0, Math.PI * 2); ctx.fill();
        });
    } else {
        bins.forEach(b => {
            if (b.state !== 'full') return;
            const isTarget = wp && !wp.isLandfill && wp.pos === b.homePos;
            ctx.fillStyle = isTarget ? '#fbbf24' : '#22c55e';
            ctx.beginPath();
            ctx.arc(toMX(b.homePos.x), toMZ(b.homePos.z), isTarget ? 4.2 : 2.8, 0, Math.PI * 2);
            ctx.fill();
        });
    }

    // Player Truck Arrow (center)
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-vehicle.heading + Math.PI);
    ctx.fillStyle = '#f8fafc';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(0, -7);
    ctx.lineTo(5, 5.5);
    ctx.lineTo(0, 3);
    ctx.lineTo(-5, 5.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Cardinal North indicator 'K'
    ctx.fillStyle = '#fbbf24';
    ctx.font = 'bold 10px ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.fillText('K', cx, 12);

    ctx.restore();
}

function updateCockpitGPS() {
    if (state.cameraMode !== 3 || !Tex.gpsCtx || !Tex.gpsTex) return;
    const ctx = Tex.gpsCtx;
    const w = 512, h = 320, cx = 256, cy = 152;
    ctx.fillStyle = '#0c131d';
    ctx.fillRect(0, 0, w, h);

    // Subtle crisp dark automotive map grid centered on truck
    const scale = 2.15;
    const toX = x => cx + (x - vehicle.pos.x) * scale;
    const toZ = z => cy + (z - vehicle.pos.z) * scale;

    // Subtle block tone
    ctx.fillStyle = '#141f2e';
    [-72, -24, 24, 72].forEach(bx => {
        [-72, -24, 24, 72].forEach(bz => {
            ctx.fillRect(toX(bx - 18), toZ(bz - 18), 36 * scale, 36 * scale);
        });
    });

    // Stream (x = -48)
    ctx.fillStyle = state.weather === 2 ? '#7db7e8' : '#0284c7';
    ctx.fillRect(toX(-48) - 12, 0, 24, h);

    // Rail corridor (z = -48)
    ctx.save();
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 5;
    ctx.setLineDash([10, 8]);
    ctx.beginPath(); ctx.moveTo(0, toZ(-48)); ctx.lineTo(w, toZ(-48)); ctx.stroke();
    ctx.restore();
    if (typeof TrainWorld !== 'undefined' && typeof TrainWorld.getMapInfo === 'function') {
        const ti = TrainWorld.getMapInfo();
        if (ti.active) {
            ctx.fillStyle = '#f87171';
            ctx.fillRect(toX(ti.x - 21), toZ(ti.z) - 5, 42 * scale, 10);
        }
    }

    // 4x4 Roads + Landfill access
    ctx.fillStyle = '#28384c';
    [-96, 0, 48, 96].forEach(r => {
        ctx.fillRect(toX(r) - 10, 0, 20, h);
        ctx.fillRect(0, toZ(r) - 10, w, 20);
    });

    // Landfill highlight (80x52m: Z=-108..-56)
    ctx.fillStyle = 'rgba(245, 158, 11, 0.25)';
    ctx.strokeStyle = '#f59e0b'; ctx.lineWidth = 3;
    ctx.fillRect(toX(112), toZ(-108), 80 * scale, 52 * scale);
    ctx.strokeRect(toX(112), toZ(-108), 80 * scale, 52 * scale);

    // Fuel Station & Municipal Depot badges on cockpit NAV screen
    if (typeof FUEL_STATION_POS !== 'undefined') {
        const fx = toX(FUEL_STATION_POS.x), fz = toZ(FUEL_STATION_POS.z);
        ctx.fillStyle = '#dc2626'; ctx.beginPath(); ctx.arc(fx, fz, 13, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#fde047'; ctx.lineWidth = 2.5; ctx.stroke();
        ctx.fillStyle = '#ffffff'; ctx.font = 'bold 14px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('Y', fx, fz + 1);
    }
    if (typeof DEPOT_POS !== 'undefined') {
        const dx = toX(DEPOT_POS.x), dz = toZ(DEPOT_POS.z);
        ctx.fillStyle = '#1d4ed8'; ctx.beginPath(); ctx.arc(dx, dz, 13, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 2.5; ctx.stroke();
        ctx.fillStyle = '#ffffff'; ctx.font = 'bold 14px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('P', dx, dz + 1);
    }

    // Faz 4 rozetleri: okul (O), emniyet (E, mavi-kirmizi cerceve), hastane (+)
    CITY_DISTRICT_BADGES.forEach(b => {
        const px = toX(b.x), pz = toZ(b.z);
        ctx.fillStyle = b.bg; ctx.beginPath(); ctx.arc(px, pz, 13, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = b.ring; ctx.lineWidth = 2.8; ctx.stroke();
        if (b.ring2) { ctx.strokeStyle = b.ring2; ctx.beginPath(); ctx.arc(px, pz, 13, -Math.PI / 2, Math.PI / 2); ctx.stroke(); }
        ctx.fillStyle = b.fg; ctx.font = b.t === '+' ? 'bold 18px sans-serif' : 'bold 14px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(b.t, px, pz + 1);
    });

    // Active target route
    const wp = getActiveWaypoint();
    if (wp) {
        ctx.save();
        ctx.strokeStyle = wp.isLandfill ? '#fb923c' : '#fbbf24';
        ctx.lineWidth = 6; ctx.setLineDash([12, 8]);
        ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(toX(wp.pos.x), toZ(wp.pos.z)); ctx.stroke();
        ctx.restore();
        ctx.fillStyle = wp.isLandfill ? '#fb923c' : '#fbbf24';
        ctx.beginPath(); ctx.arc(toX(wp.pos.x), toZ(wp.pos.z), 11, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#0c131d'; ctx.lineWidth = 3; ctx.stroke();
    }

    // Nearby full dumpsters
    bins.forEach(b => {
        if (b.state !== 'full') return;
        ctx.fillStyle = '#22c55e';
        ctx.beginPath(); ctx.arc(toX(b.homePos.x), toZ(b.homePos.z), 5.5, 0, Math.PI * 2); ctx.fill();
    });

    // Player heading chevron
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-vehicle.heading + Math.PI);
    ctx.fillStyle = '#38bdf8';
    ctx.strokeStyle = '#071018'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(0, -18); ctx.lineTo(13, 14); ctx.lineTo(0, 7); ctx.lineTo(-13, 14); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();

    // Top Header Bar
    ctx.fillStyle = 'rgba(8, 13, 20, 0.88)';
    ctx.fillRect(0, 0, w, 46);
    ctx.fillStyle = '#fbbf24';
    ctx.font = 'bold 20px ui-monospace, monospace';
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillText('NAV • BELEDİYE', 16, 24);
    ctx.fillStyle = '#94a3b8';
    ctx.textAlign = 'right';
    ctx.font = 'bold 18px ui-monospace, monospace';
    ctx.fillText(state.activeVehicle === 'sweeper' ? 'SÜPÜRME' : (state.activeVehicle === 'snowplow' ? 'KAR KÜREME' : 'ÇÖP ARACI'), w - 16, 24);

    // Bottom Status Pill Bar (Distance | Speed | Progress)
    ctx.fillStyle = 'rgba(8, 13, 20, 0.90)';
    ctx.fillRect(0, h - 52, w, 52);
    ctx.fillStyle = '#1e293b'; ctx.fillRect(0, h - 52, w, 2);
    const dStr = wp ? Math.round(vehicle.pos.distanceTo(wp.pos)) + ' m' : 'HAZIR';
    const kmhStr = Math.round(Math.abs(vehicle.speed) * 3.6) + ' km/s';
    const progStr = state.activeVehicle === 'snowplow'
        ? Math.round(state.plowedMeters) + ' m'
        : state.activeVehicle === 'sweeper'
        ? (state.sweptCount || 0) + ' / ' + roadLitterItems.length
        : state.collectedCount + ' / ' + state.totalBins;
    ctx.font = 'bold 22px ui-monospace, monospace';
    ctx.fillStyle = '#fbbf24'; ctx.textAlign = 'left'; ctx.fillText(dStr, 20, h - 25);
    ctx.fillStyle = '#38bdf8'; ctx.textAlign = 'center'; ctx.fillText(kmhStr, cx, h - 25);
    ctx.fillStyle = '#22c55e'; ctx.textAlign = 'right'; ctx.fillText(progStr, w - 20, h - 25);

    Tex.gpsTex.needsUpdate = true;
}

function updateParkSensorUI() {
    const bar = document.getElementById('park-sensor-bar');
    if (!bar) return;
    const show = !state.isAnimating && vehicle.gear === 'R';
    bar.classList.toggle('hidden', !show);
    if (!show) return;

    const d = vehicle.rearSensorDist;
    const distEl = document.getElementById('park-sensor-dist');
    if (distEl) distEl.textContent = d < 6.0 ? (d.toFixed(1) + ' m') : 'AÇIK';

    const level = d < 0.85 ? 4 : (d < 1.8 ? 3 : (d < 3.1 ? 2 : (d < 4.8 ? 1 : 0)));
    const cls = ['bg-emerald-400', 'bg-yellow-400', 'bg-orange-400', 'bg-rose-500'];
    for (let i = 1; i <= 4; i++) {
        const seg = document.getElementById('ps-seg-' + i);
        if (!seg) continue;
        seg.className = 'h-2 flex-1 rounded-full transition-colors ' + (i <= level ? cls[i - 1] : 'bg-slate-700/70');
    }
    bar.classList.toggle('park-danger', level === 4);
}
