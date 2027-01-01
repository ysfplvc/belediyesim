/**
 * ============================================================
 * 6C. KARLA MÜCADELE ARACI (assets/snowplow/snow_plow.glb)
 *     Bıçağı indir/kaldır, yönünü değiştir, karı kenara kür.
 *     Tuz kasası ve serpme diski yalnızca görseldir: tuz atmaz, kar eritmez.
 *     Model: blender/build_snow_plow.py
 * ============================================================
 */
let plowWorldRoot = null, plowWorldSusp = null;

const PLOW = {
    upRad: 17 * Math.PI / 180,      // tam kalkık
    yawRad: 27 * Math.PI / 180,     // tam sağ/sol
    halfWidth: 1.55,                // bıçağın yarı genişliği (m)
    fullCarry: 0.42,                // bıçağın önü bu kadar karla (m³) dolu görünür
    edgeY: 0.012,                   // kesme ağzının modeldeki yüksekliği
    goalM: 1500                     // görev çubuğunun tamamı (m)
};

const blenderPlow = {
    loaded: false,
    bodyGroup: null,
    wheelsGroup: null,
    steerPivotFL: null,
    steerPivotFR: null,
    rollingWheels: [],
    wheelNodes: [],
    kinematics: null,
    beaconMats: [],
    lampMats: [],
    brakeMats: [],
    reverseMats: [],
    twinWheels: [],                 // [arka dingil, öndeki eşi]: ikisi aynı döner
    rig: null,                      // bıçak düğümleri ve mafsal noktaları
    up: 1, yaw: -1, float: 0,       // o anki duruş (1 = kalkık; -1 = kar sağa; float = zemine uyum açısı)
    dragN: 0,
    sidePull: 0,
    heap: null,                     // bicagin onunde yuvarlanan kar (goruntu)
    load: 0, roll: 0,               // yiginin doluluğu (0..1) ve yuvarlanma yolu (m)
    last: { x: 0, z: 0, valid: false },
    flip: 1,
    uiKey: ''
};

function loadSnowPlow(loader) {
    const done = () => { if (typeof window.markAssetLoaded === 'function') window.markAssetLoaded('snowplow'); };
    loader.load('assets/snowplow/snow_plow.glb?m=2', gltf => {   // model degisince artir (tarayici onbellegi)
        const root = gltf.scene;
        _prepGLBMeshes(root);
        _applyTruckWeathering(root, 'snowplow');
        _setupCabGlass(root);
        _bindExteriorCab(blenderPlow, root);
        const model = root.getObjectByName('SnowPlow_Root') || root;
        const N = n => model.getObjectByName(n);

        const bodyGrp = new THREE.Group();
        bodyGrp.name = 'GLB_SnowPlow_Body';
        const wheelsGrp = new THREE.Group();
        wheelsGrp.name = 'GLB_SnowPlow_Wheels';

        // Tekerlekler yayin disinda: on pivotlar ve cift dingil gruplari dogrudan aracin kokune bagli
        const corners = ['SteerPivot_FL', 'SteerPivot_FR', 'Bogie_L', 'Bogie_R'].map(N);
        const wheels = ['Wheel_FL', 'Wheel_FR', 'Wheel_RL', 'Wheel_RR'].map(N);
        const twins = ['Wheel_RL2', 'Wheel_RR2'].map(N);
        corners.forEach(n => { _reparentKeepLocal(n, wheelsGrp); n.userData.baseY = n.position.y; });
        bodyGrp.add(model);
        if (typeof _buildExteriorWindowWeather === 'function') _buildExteriorWindowWeather(blenderPlow, model);

        const p = blenderPlow;
        p.bodyGroup = bodyGrp;
        addFuelFillers('snowplow', bodyGrp);
        if (typeof CityExtras !== 'undefined') CityExtras.attachVehicleBadges('snowplow', bodyGrp);
        p.wheelsGroup = wheelsGrp;
        p.steerPivotFL = corners[0];
        p.steerPivotFR = corners[1];
        p.wheelNodes = corners;
        p.rollingWheels = wheels;
        p.twinWheels = [[wheels[2], twins[0]], [wheels[3], twins[1]]];
        p.kinematics = _measureVehicleKinematics(wheelsGrp, corners[0], corners[1], wheels[0], wheels[1], corners[2], corners[3]);
        wheels.forEach((w, i) => { w.userData.rollSign = 1; w.userData.radius = p.kinematics.wheelRadii[i]; });

        const rig = {
            lift: N('Plow_Lift'), blade: N('Plow_Blade'),
            liftBarrel: N('Plow_LiftBarrel'), liftRod: N('Plow_LiftRod'),
            sides: ['L', 'R'].map(s => ({ barrel: N('Plow_AngleBarrel_' + s), rod: N('Plow_AngleRod_' + s) }))
        };
        p.rig = rig;
        // Bicagin zemine degdigi noktanin arac icindeki yeri (govde yaylaninca yuksekligi buradan hesaplanir)
        rig.edge = new THREE.Vector3(0, PLOW.edgeY, rig.lift.position.z + rig.blade.position.z + 0.18);
        rig.pivot = new THREE.Vector3(0, 0, rig.lift.position.z + rig.blade.position.z);
        rig.arm = rig.edge.z - rig.lift.position.z;

        p.heap = _buildPlowHeap(rig);

        p.beaconMats = _collectMatByName(bodyGrp, 'Mat_Amber_Beacon');
        p.lampMats = _collectMatByName(bodyGrp, 'Mat_Light_White');
        const chassis = N('Chassis_Body');
        p.brakeMats = _collectMatByName(chassis, 'Mat_Light_Red');
        // Geri vites lambasi ile farlar ayni malzemeyi paylasiyor: ayri yansinlar
        chassis.traverse(o => {
            if (o.isMesh && (o.material.name || '').indexOf('Mat_Light_White') === 0) {
                o.material = o.material.clone();
                p.reverseMats.push(o.material);
            }
        });
        p.beaconMats.forEach(m => { m.emissiveIntensity = 0; });
        p.reverseMats.forEach(m => { m.emissiveIntensity = 0; });

        plowWorldRoot = new THREE.Group();
        plowWorldRoot.name = 'SnowPlow_World_Root';
        plowWorldSusp = new THREE.Group();
        plowWorldSusp.name = 'SnowPlow_World_Susp';
        plowWorldRoot.add(plowWorldSusp);
        plowWorldSusp.add(bodyGrp);
        plowWorldRoot.add(wheelsGrp);
        plowWorldRoot.position.copy(vehiclesState.snowplow.pos);
        plowWorldRoot.rotation.y = vehiclesState.snowplow.heading;
        scene.add(plowWorldRoot);

        blenderHazardState.snowplowMeshes = _attachHazardBlinkers(bodyGrp, 'snowplow').meshes;
        p.loaded = true;
        _poseSnowPlow();
        syncBlenderHeadlightGlow();
        applyActiveVehicleVisuals();
        console.log('Karla Mücadele Aracı (assets/snowplow/snow_plow.glb) başarıyla yüklendi.');
        done();
    }, undefined, err => {
        console.warn('snow_plow.glb yüklenemedi:', err);
        done();
    });
}

// Bicagin onunde biriken kar: bosaltma ucuna dogru buyuyen, ilerledikce yuvarlanan topakli yigin
const HEAP_U = 26, HEAP_V = 8;
function _buildPlowHeap(rig) {
    const g = new THREE.PlaneGeometry(1, 1, HEAP_U, HEAP_V);
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ roughness: 0.92, metalness: 0, envMapIntensity: 0.58, side: THREE.DoubleSide }));
    m.material.color.setRGB(0.74, 0.80, 0.87);          // SnowField'in taze kar rengi
    m.name = 'Plow_Snow_Heap';
    m.position.y = PLOW.edgeY - rig.lift.position.y - rig.blade.position.y;
    m.receiveShadow = true;
    m.frustumCulled = false;
    m.visible = false;
    rig.blade.add(m);
    return m;
}

function _shapePlowHeap() {
    const p = blenderPlow, pos = p.heap.geometry.attributes.position, L = p.load;
    p.heap.visible = L > 0.02;
    if (!p.heap.visible) return;
    const lean = Math.max(-1, Math.min(1, p.yaw));       // duz bicakta yigin ortali
    let i = 0;
    for (let v = 0; v <= HEAP_V; v++) {
        const t = (v / HEAP_V) * Math.PI * 0.5;
        for (let u = 0; u <= HEAP_U; u++, i++) {
            const k = (u / HEAP_U) * 2 - 1;               // +1 = sol uc
            const x = k * (PLOW.halfWidth + 0.10);
            const end = Math.min(1, (1 - Math.abs(k)) * 7 + (k * lean > 0 ? 0.55 : 0.05));
            const grow = (0.62 + 0.38 * k * lean) * end * L;
            const r = p.roll * 2.2;                       // topaklar bicakla birlikte doner
            const n = 1 + 0.16 * Math.sin(x * 5.3 + 1.7 * Math.sin(r + x * 1.9)) + 0.13 * Math.sin(t * 5 - r * 2 + x * 7.7) + 0.07 * Math.sin(x * 17 + t * 9 - r * 3);
            pos.setXYZ(i, x, Math.sin(t) * (0.06 + 0.56 * grow) * n - 0.02, 0.14 + Math.cos(t) * (0.12 + 0.66 * grow) * n);
        }
    }
    pos.needsUpdate = true;
    p.heap.geometry.computeVertexNormals();
}

// Bicak ve pistonlar. Mafsal noktalari modelin kendi dugumlerinden okunur (build_snow_plow.py pose_plow ile ayni hesap)
function _poseSnowPlow() {
    const p = blenderPlow, r = p.rig;
    const a = -PLOW.upRad * p.up + p.float * (1 - p.up);
    const w = PLOW.yawRad * p.yaw;
    r.lift.rotation.x = a;
    r.blade.rotation.y = w;

    // Kaldirma pistonu: govdesi sasiye, mili catiya bagli
    const ca = Math.cos(a), sa = Math.sin(a), L = r.lift.position, B = r.liftBarrel.position, R = r.liftRod.position;
    const d = Math.atan2(L.y + R.y - B.y, L.z + R.z - B.z)
        - Math.atan2(L.y + R.y * ca - R.z * sa - B.y, L.z + R.y * sa + R.z * ca - B.z);
    r.liftBarrel.rotation.x = d;
    r.liftRod.rotation.x = d - a;

    // Yon pistonlari: govdesi catiya, mili bicaga bagli
    const cw = Math.cos(w), sw = Math.sin(w), K = r.blade.position;
    for (let i = 0; i < 2; i++) {
        const b = r.sides[i].barrel.position, q = r.sides[i].rod.position;
        const e = Math.atan2(K.x + q.x * cw + q.z * sw - b.x, K.z - q.x * sw + q.z * cw - b.z)
            - Math.atan2(K.x + q.x - b.x, K.z + q.z - b.z);
        r.sides[i].barrel.rotation.y = e;
        r.sides[i].rod.rotation.y = e - w;
    }
}

const _plowV = new THREE.Vector3();
const _plowSnow = { depth: 0, compaction: 0, baseY: 0.032, isRoad: 0 };

// Yolun (karin altindaki) yuksekligi: bicak kari degil yolu takip eder
function _plowGroundY(x, z) {
    if ((state.snowCover || 0) > 0.025 && SnowField.ready) return SnowField.sampleAt(x, z, _plowSnow).baseY;
    return sampleGroundHeightAt(x, z);
}

// Fizikten sonra, SnowField.updateForVehicle'dan once cagrilir (acilan yol ayni karede ekrana gider)
function updateSnowPlowBlade(dt) {
    const p = blenderPlow;
    if (!p.loaded) return;
    const active = state.activeVehicle === 'snowplow';

    // 1. Hidrolik: sabit hizla hedefe
    const step = (v, t, rate) => v + Math.max(-rate * dt, Math.min(rate * dt, t - v));
    const upT = state.plowDown ? 0 : 1;
    const oldUp = p.up, oldYaw = p.yaw, oldFloat = p.float;
    p.up = step(p.up, upT, 1.05);
    p.yaw = step(p.yaw, state.plowSide, 1.10);

    if (active) {
        for (let i = 0; i < 2; i++) p.twinWheels[i][1].rotation.x = p.twinWheels[i][0].rotation.x;

        // 2. Govde one/arkaya yaylansa da bicak yola oturur
        const h = vehicle.renderHeading, lx = Math.cos(h), lz = -Math.sin(h);
        _plowV.copy(p.rig.edge).applyMatrix4(plowWorldSusp.matrixWorld);
        const ground = Math.max(
            _plowGroundY(_plowV.x, _plowV.z),
            _plowGroundY(_plowV.x + lx * 1.2, _plowV.z + lz * 1.2),
            _plowGroundY(_plowV.x - lx * 1.2, _plowV.z - lz * 1.2)
        );
        const want = Math.max(-0.30, Math.min(0.10, (_plowV.y - ground - PLOW.edgeY) / p.rig.arm));
        p.float += (want - p.float) * Math.min(1, dt * 16);
    }
    if (p.up !== oldUp || p.yaw !== oldYaw || p.float !== oldFloat) _poseSnowPlow();
    if (!active) {
        p.last.valid = false;
        p.dragN = 0;
        p.sidePull = 0;
        if (p.load > 0) { p.load = 0; _shapePlowHeap(); }
        return;
    }

    _plowSnowAt(dt);

    // 3. Gercek cadde acma yuzdesini SnowField'den O(1) oku; degisince HUD'u guncelle
    if ((state.snowCover || 0) > 0.025 && typeof SnowField !== 'undefined' && SnowField.ready && typeof SnowField.getRoadClearedPct === 'function') {
        state.plowedRoadPct = SnowField.getRoadClearedPct();
    } else if ((state.snowCover || 0) <= 0.025) {
        state.plowedRoadPct = 0;
    }
    const pctInt = Math.round(state.plowedRoadPct || 0);
    const key = state.weather + '|' + pctInt + '|' + Math.floor(state.plowedMeters / 10) + '|' + state.plowDown + '|' + state.plowSide;
    if (key !== p.uiKey) {
        p.uiKey = key;
        updateMissionUI();
    }
}

function _plowSnowAt(dt) {
    const p = blenderPlow;
    const snow = (state.snowCover || 0) > 0.025 && SnowField.ready;
    const fx = Math.sin(vehicle.heading), fz = Math.cos(vehicle.heading), lx = fz, lz = -fx;
    const cx = vehicle.pos.x + fx * p.rig.pivot.z, cz = vehicle.pos.z + fz * p.rig.pivot.z;
    const w = PLOW.yawRad * p.yaw, c = Math.cos(w), s = Math.sin(w);
    const bfx = fx * c + lx * s, bfz = fz * c + lz * s;          // bicagin baktigi yon
    const blx = lx * c - fx * s, blz = lz * c - fz * s;          // bicagin sol ucu

    let dragT = 0;
    let pullT = 0;
    const v = Math.max(0, vehicle.speed || 0);
    if (p.up >= 0.2 || v <= 0.25) {
        p.last.valid = false;
        p.volPerM = 0;
        // Bicak kalkinca ya da geri gidince onundeki kar yerinde kalir
        if (snow && (p.up >= 0.2 || vehicle.speed < -0.15)) SnowField.plowRelease(cx, cz, bfx, bfz, blx, blz, PLOW.halfWidth);
    } else if (!snow) {
        p.last.valid = false;
        p.volPerM = 0;
        // Kuru/yagmurlu asfaltta bicak yere surtunmesi (hafif hissedilir direnc)
        dragT = 900 + Math.min(700, v * 80);
    } else {
        if (!p.last.valid) { p.last.x = cx; p.last.z = cz; p.last.valid = true; }
        const dx = cx - p.last.x, dz = cz - p.last.z, dist = Math.hypot(dx, dz);
        if (dist > 2.6) {                                         // isinlanma / arac degisimi
            p.last.x = cx; p.last.z = cz;
            p.volPerM = 0;
        } else if (dist >= 0.12) {
            const n = Math.min(16, Math.ceil(dist / 0.17)), ds = dist / n;
            let vol = 0;
            for (let i = 1; i <= n; i++) {
                // Duz bicak kari iki yana birden iter
                const side = Math.abs(p.yaw) < 0.25 ? (p.flip = -p.flip) : Math.sign(p.yaw);
                vol += SnowField.plowBlade(p.last.x + dx * i / n, p.last.z + dz * i / n, bfx, bfz, blx, blz, fx, fz, PLOW.halfWidth, side, ds);
                if (SnowField.plowCarry > 0.05) _emitPlowSpray(cx, cz, blx * side, blz * side, fx, fz, Math.min(1, SnowField.plowCarry / PLOW.fullCarry));
            }
            p.last.x = cx; p.last.z = cz;
            p.roll += dist;
            const prevVol = p.volPerM || 0;
            p.volPerM = vol / dist;                               // metre basina kurenen kar (m3)
            // Yuksek hizda taze kar yiginina girince hafif kabin sarsintisi
            if (p.volPerM > 0.22 && prevVol < 0.08 && v > 4.5) {
                vehicle.joltPitch = Math.max(-0.04, (vehicle.joltPitch || 0) - Math.min(0.024, v * 0.0022));
            }
            // Ayni yerden ikinci gecis sayilmaz; yalnizca yol sayilir
            if (p.volPerM > 0.10 && SnowField.sampleAt(cx, cz, _plowSnow).isRoad > 0.5) state.plowedMeters += dist;
        }
        const vpm = p.volPerM || 0;
        const carry = SnowField.plowCarry || 0;
        // Taze karda ~30 km/sa ile kurenir; kalkista motoru bogmaz, hiz arttikca savrulan kar agirlasir
        const baseScrape = 900 + Math.min(500, v * 70);
        const cutAndHeap = vpm * 3600 + carry * 1500;
        const throwQuad  = v * v * (10 + vpm * 110 + p.load * 22);
        dragT = Math.min(9500, baseScrape + cutAndHeap + throwQuad);
        // Acili bicak taze kari yana iterken direksiyonda hafif karsi itki hissi
        if (Math.abs(p.yaw) > 0.2 && vpm > 0.05) {
            pullT = -Math.sign(p.yaw) * Math.min(0.52, vpm * 0.65 * Math.min(1, v / 6.5));
        }
    }
    p.dragN += (dragT - p.dragN) * Math.min(1, dt * 4.5);
    p.sidePull = (p.sidePull || 0) + (pullT - (p.sidePull || 0)) * Math.min(1, dt * 5.0);

    const loadT = snow ? Math.min(1, SnowField.plowCarry / PLOW.fullCarry) : 0;
    p.load += (loadT - p.load) * Math.min(1, dt * (loadT > p.load ? 5 : 9));
    if (p.load < 0.005) p.load = 0;
    _shapePlowHeap();
}

// Karin bicagin ucundan savrulmasi
function _emitPlowSpray(cx, cz, ox, oz, fx, fz, amt) {
    const v = Math.max(0, vehicle.speed), pw = Math.min(1, v / 9);
    if (pw < 0.12) return;
    const t = 0.55 + Math.random() * 0.55;                        // ucun yakinlari
    const x = cx + ox * PLOW.halfWidth * t + fx * 0.25, z = cz + oz * PLOW.halfWidth * t + fz * 0.25;
    const y = _plowSnow.baseY + 0.18 + Math.random() * 0.30;
    const out = 1.0 + pw * 3.2 + Math.random() * 1.2, fwd = v * (0.45 + Math.random() * 0.25);
    if (Math.random() < 0.75) {
        emitSnowMistPuff(x, y, z, ox * out + fx * fwd, 0.5 + pw * 1.1, oz * out + fz * fwd,
            0.42 + pw * 0.55, 0.55 + Math.random() * 0.35, (0.20 + pw * 0.16) * amt, 0.92, 0.95, 0.99);
    }
    if (Math.random() < 0.85) {
        emitSnowChunk(x, y, z, ox * out * 0.9 + fx * fwd, 0.9 + pw * 1.6 + Math.random() * 0.6, oz * out * 0.9 + fz * fwd,
            0.45 + Math.random() * 0.75, 0.45 + Math.random() * 0.30, Math.random() < 0.85 ? 0xe4edf6 : 0xb9c4d0);
    }
}

// Far, fren ve geri vites lambalari
function updateSnowPlowLights() {
    const p = blenderPlow;
    if (!p.loaded) return;
    const active = state.activeVehicle === 'snowplow';
    const set = (list, v) => { for (let i = 0; i < list.length; i++) list[i].emissiveIntensity = v; };
    const on = active && state.lightsOn;
    set(p.lampMats, on ? 1.6 : 0.10);
    set(p.brakeMats, active && input.brakeAmount > 0 && vehicle.speed > 0.25 ? 2.6 : (on ? 0.8 : 0.15));
    set(p.reverseMats, active && vehicle.gear === 'R' && vehicle.speed < -0.05 ? 1.8 : 0.05);
}

function togglePlowBlade() {
    if (state.activeVehicle !== 'snowplow' || state.isAnimating) return;
    audio.unlock();
    state.plowDown = !state.plowDown;
    audio.playHydraulic(0.9, state.plowDown ? 165 : 110, state.plowDown ? 105 : 175);
}

function cyclePlowSide() {
    if (state.activeVehicle !== 'snowplow' || state.isAnimating) return;
    audio.unlock();
    state.plowSide = state.plowSide === -1 ? 0 : (state.plowSide === 0 ? 1 : -1);   // saga > duz > sola
    audio.playHydraulic(0.7, 130, 170);
    updateDockUI();
}

function plowSideLabel() {
    return state.plowSide === -1 ? 'SAĞA' : (state.plowSide === 1 ? 'SOLA' : 'DÜZ');
}

function updatePlowMissionUI() {
    const m = Math.round(state.plowedMeters);
    const pct = Math.max(0, Math.min(100, Math.round(state.plowedRoadPct || 0)));
    const lbl = document.getElementById('mission-label');
    const counter = document.getElementById('bins-counter');
    const status = document.getElementById('status-msg');
    if (lbl) lbl.textContent = 'CADDE AÇMA';
    if (counter) counter.textContent = '%' + pct + ' • ' + m + ' m';
    if (status) {
        if ((state.snowCover || 0) <= 0.025) status.textContent = 'Yerde kar yok. Kış mevsimini seçip karı bekleyin veya M tuşuyla karı başlatın.';
        else if (!state.plowDown) status.textContent = `Kar bıçağını indirmek için ${actionKey()} tuşuna basın.`;
        else if (pct >= 100 || m >= PLOW.goalM) status.textContent = 'Harika iş! Caddelerin %' + pct + '\'i açıldı (' + m + ' m).';
        else status.textContent = 'Bıçak yerde, ilerleyin (Açılan cadde: %' + pct + ', yön: ' + plowSideLabel().toLocaleLowerCase('tr') + ').';
    }
}
