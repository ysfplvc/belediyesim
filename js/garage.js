/**
 * ============================================================
 * BELEDIYE GARAJI: arac basina bir kapali goz (kepenkli), garajdan cikis,
 * arac secme menusu ve disarida birakilan aracin kendiliginden garaja alinmasi.
 * Garajdaki araclar hic cizilmez; disarida en cok bir birakilmis arac durur.
 * ============================================================
 */
const Garage = (() => {
    const G = GARAGE, keys = Object.keys(DEPOT_BAYS);
    const doors = {};                       // key -> { i, open, target }
    keys.forEach((k, i) => { doors[k] = { i, open: 0, target: 0 }; });
    let doorGeo = null, lampMesh = null, wall = null;
    let left = null, hiddenT = 0;           // disarida birakilan arac
    let run = null;                         // garajdan cikis: { t, v, hold, cam }
    let menuOpen = false;

    const nameOf = k => VEHICLE_INFO[k].name;

    // ---------------------------------------------------------------- bina
    function signTex() {
        const w = 3072, h = 160, k = w / G.w, c = document.createElement('canvas');
        c.width = w; c.height = h;
        const x = c.getContext('2d');
        x.fillStyle = '#1e3a8a'; x.fillRect(0, 0, w, h);
        x.fillStyle = '#38bdf8'; x.fillRect(0, h - 10, w, 10);
        x.textAlign = 'center'; x.textBaseline = 'middle';
        keys.forEach(key => {
            const px = (G.x1 - DEPOT_BAYS[key].x) * k;               // cepheye kuzeyden bakilir: +x solda
            x.fillStyle = '#ffffff'; x.font = 'bold 66px Arial, sans-serif';
            x.fillText(nameOf(key).toLocaleUpperCase('tr'), px, h / 2 - 3, 4.1 * k);
        });
        const t = new THREE.CanvasTexture(c);
        t.encoding = THREE.sRGBEncoding; t.anisotropy = 8;
        return t;
    }
    function shutterTex() {
        const w = 256, h = 512, c = document.createElement('canvas');
        c.width = w; c.height = h;
        const x = c.getContext('2d');
        for (let y = 0; y < h; y += 16) {
            const g = x.createLinearGradient(0, y, 0, y + 16);
            g.addColorStop(0, '#dfe5ea'); g.addColorStop(0.62, '#b9c3cc'); g.addColorStop(0.9, '#7d8892'); g.addColorStop(1, '#59636d');
            x.fillStyle = g; x.fillRect(0, y, w, 16);
        }
        x.fillStyle = '#1e4f8f'; x.fillRect(0, h * 0.52, w, 48);
        x.globalAlpha = 0.35; x.fillStyle = '#59636d';
        for (let y = h * 0.52; y < h * 0.52 + 48; y += 16) x.fillRect(0, y + 13, w, 3);
        x.globalAlpha = 1;
        x.fillStyle = '#e0a916'; x.fillRect(0, h - 26, w, 26);        // alt ikaz seridi
        x.fillStyle = '#23272c';
        for (let i = -1; i < 9; i++) { x.beginPath(); x.moveTo(i * 32, h); x.lineTo(i * 32 + 26, h - 26); x.lineTo(i * 32 + 42, h - 26); x.lineTo(i * 32 + 16, h); x.fill(); }
        const t = new THREE.CanvasTexture(c);
        t.encoding = THREE.sRGBEncoding; t.anisotropy = 8;
        return t;
    }
    // Kepenk yukari sarilir: alt kenar yukselir, doku kepenkle birlikte kayar
    function setDoorGeo(d) {
        const p = doorGeo.attributes.position, uv = doorGeo.attributes.uv, a = d.i * 4, y = G.doorH * d.open;
        p.setY(a + 2, y); p.setY(a + 3, y);
        uv.setY(a, 1 - d.open); uv.setY(a + 1, 1 - d.open);
        p.needsUpdate = uv.needsUpdate = true;
    }

    function build(bx, bz) {
        const parts = [], cx = (G.x0 + G.x1) / 2, cz = (G.front + G.back) / 2, D = G.back - G.front;
        const box = (x, y, z, w, h, d, hex) => {
            const g = new THREE.BoxGeometry(w, h, d);
            g.translate(bx + x, 0.27 + y, bz + z);
            parts.push({ geo: g, hex });
        };
        const outer = 0xcad0d7, inner = 0x98a1a9, H = G.h;
        box(cx, 0.009, cz, G.w - 0.3, 0.018, D - 0.2, 0x7d8286);                                // zemin
        box(cx, H / 2, G.back - 0.1, G.w, H, 0.2, outer);
        const xs = keys.map(k => DEPOT_BAYS[k].x).sort((a, b) => a - b);
        box(cx, 0.45, G.back + 0.02, G.w + 0.04, 0.9, 0.05, 0x1e4f8f);                           // arka ve yan mavi kusak
        [G.x0 - 0.02, G.x1 + 0.02].forEach(x => box(x, 0.45, cz, 0.05, 0.9, D, 0x1e4f8f));
        xs.forEach(x => {                                                                       // arka ust pencereler
            box(x, 4.15, G.back + 0.02, 2.7, 0.95, 0.06, 0x64748b);
            [-0.64, 0.64].forEach(dx => box(x + dx, 4.15, G.back + 0.04, 1.16, 0.75, 0.05, 0x35506a));
        });
        const lines = [G.x0].concat(xs.slice(1).map((x, i) => (x + xs[i]) / 2), [G.x1]);
        lines.forEach((x, i) => {
            const edge = i === 0 ? 1 : (i === lines.length - 1 ? -1 : 0);
            box(x + edge * 0.1, H / 2, cz, edge ? 0.2 : 0.14, H, D - 0.1, edge ? outer : inner);   // yan ve ara duvarlar
            const pier = DEPOT_BAY_W - G.doorW;
            box(x + edge * pier / 4, H / 2, G.front + 0.15, edge ? pier / 2 : pier, H, 0.3, outer); // kapi ayaklari
            box(x + edge * pier / 4, 0.55, G.front - 0.10, edge ? 0.22 : 0.3, 1.1, 0.2, 0xe0a916);  // sari koruma dikmesi
            box(x + edge * pier / 4, 0.78, G.front - 0.105, edge ? 0.23 : 0.31, 0.2, 0.2, 0x23272c);
        });
        box(cx, (G.doorH + H) / 2, G.front + 0.2, G.w, H - G.doorH, 0.2, outer);                 // kapi ustu
        box(cx, H + 0.10, cz, G.w + 0.4, 0.26, D + 0.5, 0x1e3a8a);                               // cati
        box(cx, G.doorH + 0.04, G.front - 0.02, G.w, 0.1, 0.14, 0x64748b);
        xs.forEach(x => {
            box(x, H - 0.13, G.front - 0.34, 1.1, 0.12, 0.34, 0x64748b);                          // cephe lambasi
            box(x, H - 0.21, G.front - 0.36, 0.9, 0.05, 0.24, 0xf2f6fa);
            [-1, 1].forEach(s => box(x + s * 1.78, 0.07, cz + 0.4, 0.14, 0.14, D - 2.2, 0xe0a916)); // teker kilavuzu
        });
        const hall = new THREE.Mesh(_mergeColoredGeos(parts), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, metalness: 0.05 }));
        hall.name = 'Depot_Garage';
        hall.castShadow = true; hall.receiveShadow = true;
        scene.add(hall);
        wall = addAABBCollider(bx + cx, bz + cz, G.w, D, H + 0.5, true, true);

        const sTex = signTex();
        const sign = new THREE.Mesh(new THREE.PlaneGeometry(G.w, G.w * 160 / 3072),
            new THREE.MeshStandardMaterial({ map: sTex, emissive: 0xffffff, emissiveMap: sTex, emissiveIntensity: 0.22, roughness: 0.5 }));
        sign.position.set(bx + cx, 0.27 + G.doorH + 0.68, bz + G.front - 0.012);
        sign.rotation.y = Math.PI;
        scene.add(sign);

        // Bes kepenk tek cizimde: her biri 4 kose (ust sol, ust sag, alt sol, alt sag)
        const pos = [], uv = [], nor = [], idx = [];
        keys.forEach((k, i) => {
            const x = DEPOT_BAYS[k].x, hw = G.doorW / 2 + 0.05, a = i * 4;
            [[hw, G.doorH], [-hw, G.doorH], [hw, 0], [-hw, 0]].forEach(([dx, y], j) => {
                pos.push(x + dx, y, 0); uv.push(j % 2, y > 0 ? 1 : 0); nor.push(0, 0, -1);
            });
            idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
        });
        doorGeo = new THREE.BufferGeometry();
        doorGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        doorGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
        doorGeo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
        doorGeo.setIndex(idx);
        const shutters = new THREE.Mesh(doorGeo, new THREE.MeshStandardMaterial({ map: shutterTex(), roughness: 0.5, metalness: 0.25, side: THREE.DoubleSide }));
        shutters.name = 'Garage_Shutters';
        shutters.position.set(bx, 0.27, bz + G.front + 0.2);
        shutters.receiveShadow = true;
        scene.add(shutters);

        // Ic tavan lambalari: yalniz bir kepenk acikken cizilir
        const lamps = xs.reduce((l, x) => l.concat([-2.6, 1.6].map(dz => {
            const g = new THREE.BoxGeometry(1.7, 0.06, 0.24);
            g.translate(bx + x, 0.27 + H - 0.08, bz + cz + dz);
            return { geo: g, hex: 0xfff6e2 };
        })), []);
        lampMesh = new THREE.Mesh(_mergeColoredGeos(lamps), new THREE.MeshBasicMaterial({ vertexColors: true }));
        lampMesh.name = 'Garage_Lamps';
        lampMesh.visible = false;
        scene.add(lampMesh);
    }

    // ---------------------------------------------------------------- yer ve engel hesaplari
    const inLot = (p, m) => Math.abs(p.x - DEPOT_POS.x) < m && Math.abs(p.z - DEPOT_POS.z) < m;
    // Aracin (yonlu dikdortgen) eksenlere paralel dikdortgenle kesisimi
    function overlaps(k, pos, heading, minX, maxX, minZ, maxZ) {
        const s = VEHICLE_INFO[k], fx = Math.sin(heading), fz = Math.cos(heading), mid = (s.nose - s.tail) / 2;
        const hl = (s.nose + s.tail) / 2, hw = 1.35, ox = pos.x + fx * mid, oz = pos.z + fz * mid;
        const dx = ox - (minX + maxX) / 2, dz = oz - (minZ + maxZ) / 2, ax = (maxX - minX) / 2, az = (maxZ - minZ) / 2;
        const afx = Math.abs(fx), afz = Math.abs(fz);
        return Math.abs(dx) < ax + hl * afx + hw * afz && Math.abs(dz) < az + hl * afz + hw * afx &&
            Math.abs(dx * fx + dz * fz) < hl + ax * afx + az * afz && Math.abs(dx * fz - dz * fx) < hw + ax * afz + az * afx;
    }
    // k'nin garajindan duracagi yere kadar olan yol, verilen konumdaki aracla kapali mi
    function blocks(k, other, pos, heading) {
        const e = garageExitPos(k);
        return overlaps(other, pos, heading, e.x - 1.6, e.x + 1.6, e.z - VEHICLE_INFO[k].nose - 0.4, DEPOT_POS.z + G.front);
    }
    const doorBlocked = k => k !== left && k !== state.activeVehicle && blocks(k, state.activeVehicle, vehicle.pos, vehicle.heading);

    // ---------------------------------------------------------------- garajdan cikis
    const _p = new THREE.Vector3(), _q = new THREE.Vector3(), _look = new THREE.Vector3(), _proj = new THREE.Matrix4(), _frustum = new THREE.Frustum(), _ball = new THREE.Sphere(new THREE.Vector3(), 5.5);

    // Kapiya karsidan bakan nokta: birakilan arac, direk ya da yikama kemeri araya girmesin
    function pickCam(k) {
        const e = garageExitPos(k), far = DEPOT_POS.z - 16.8;
        let best = null, cost = Infinity;
        [4.8, -4.8, 3.2, -3.2, 6.5, -6.5].forEach((dx, i) => {
            const x = e.x + dx;
            let c = i * 0.05 + (x - DEPOT_POS.x < -13 || x - DEPOT_POS.x > 3 ? 1 : 0);
            _p.set(x, 2.5, far);
            [G.front, 0, G.exitZ].forEach(z => {
                _q.set(e.x, 1.9, DEPOT_POS.z + z);
                if (_sampleCameraObstacleScale(_q, _p, true) < 0.98) c += 1;
                if (left) for (let t = 0; t <= 1; t += 0.1) {
                    const px = _q.x + (_p.x - _q.x) * t, pz = _q.z + (_p.z - _q.z) * t;
                    if (overlaps(left, vehiclesState[left].pos, vehiclesState[left].heading, px - 0.5, px + 0.5, pz - 0.5, pz + 0.5)) { c += 0.6; break; }
                }
            });
            if (c < cost) { cost = c; best = _p.clone(); }
        });
        return best;
    }
    function begin(hold) {
        closeMenu();
        wall.active = false;
        placeVehicle(depotBayPos(state.activeVehicle), Math.PI, 0);
        input.gas = input.brake = input.left = input.right = false;
        state.turnSignal = 0;
        state.hazardsOn = false;
        camTransition.active = false;
        run = { t: 0, v: 0, hold: !!hold, cam: pickCam(state.activeVehicle), key: state.activeVehicle };
        if (!hold) openDoor();
        if (typeof updateDockUI === 'function') updateDockUI();
    }
    function openDoor() {
        doors[run.key].target = 1;
        audio.playGateMotor(1.2);
        const st = document.getElementById('status-msg');
        if (st) st.textContent = `🚪 ${nameOf(run.key)} garajdan çıkıyor. BOŞLUK veya gaz: geç.`;
    }
    function finish() {
        const k = run.key;
        run = null;
        placeVehicle(garageExitPos(k), Math.PI, 0);
        wall.active = true;
        doors[k].target = 0;
        audio.playAirBrake();
        if (state.cameraMode !== 3) {
            camTransition.active = true;
            camTransition.t = 0;
            camTransition.dur = 0.95;
            camTransition.fromPos.copy(camera.position);
            camTransition.fromLook.copy(_look);
        }
        const st = document.getElementById('status-msg');
        if (st) st.textContent = `🚚 ${nameOf(k)} göreve hazır.`;
    }
    function skip() {
        if (run && !run.hold) finish();
    }

    // ---------------------------------------------------------------- birakilan arac
    function store(k) {
        const vs = vehiclesState[k];
        vs.pos.copy(depotBayPos(k));
        vs.heading = Math.PI;
        vs.steerAngle = 0;
        if (left === k) left = null;
    }
    // Kullanilan arac sahadan cikti ve birakilan arac ekranda (ya da acik aynada) degilse garaja alinir
    function checkLeft(dt) {
        if (!left) return;
        const vs = vehiclesState[left], d = vs.pos.distanceTo(vehicle.pos);
        let seen = inLot(vehicle.pos, 17.5);
        if (!seen && d < 95) {
            _ball.center.copy(vs.pos); _ball.center.y += 1.5;
            seen = _frustum.setFromProjectionMatrix(_proj.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)).intersectsSphere(_ball)
                || (state.mirrorsEnabled && state.cameraMode === 3 && d < 50);
        }
        hiddenT = seen ? 0 : hiddenT + dt;
        if (hiddenT > 0.4) { hiddenT = 0; store(left); }
    }

    // ---------------------------------------------------------------- arac degistirme
    const warn = msg => {
        showRadioToast(msg);
        const st = document.getElementById('status-msg');
        if (st) st.textContent = msg;
    };
    function toggleMenu() {
        if (menuOpen) { closeMenu(); return; }
        if (state.isAnimating || run) return;
        audio.unlock();
        if (!inLot(vehicle.pos, 16.5) || vehicle.pos.z < DEPOT_POS.z - 12.6) {
            warn('🅿️ Araç değiştirmek için otoparka dönün. Kısayol: Ayarlar → Garaja Işınlan.');
            return;
        }
        if (Math.abs(vehicle.speed) > 1.5) { warn('🛑 Araç değiştirmeden önce tamamen durun.'); return; }
        menuOpen = true;
        drawMenu();
        document.getElementById('vehicle-menu').classList.remove('hidden');
    }
    function closeMenu() {
        if (!menuOpen) return;
        menuOpen = false;
        document.getElementById('vehicle-menu').classList.add('hidden');
    }
    function drawMenu() {
        const wrap = document.getElementById('vehicle-menu-list');
        wrap.innerHTML = '';
        VEHICLE_KEYS.forEach((k, i) => {
            const info = VEHICLE_INFO[k], active = k === state.activeVehicle, ready = k === 'garbage' || getVehicleStore(k).loaded;
            const shut = ready && doorBlocked(k);
            const note = active ? 'Kullanılıyor' : !ready ? 'Yükleniyor…' : shut ? '⚠️ Önü kapalı' : k === left ? 'Dışarıda' : 'Garajda';
            const b = document.createElement('button');
            b.className = 'veh-card' + (active ? ' is-active' : '') + (shut ? ' is-blocked' : '');
            b.disabled = active || !ready;
            b.innerHTML = `<span class="veh-card-key">${i + 1}</span><span class="veh-card-icon ${info.color}">${info.icon}</span>` +
                `<span class="veh-card-name">${info.name}</span><span class="veh-card-note">${note}</span>` +
                `<span class="veh-card-fuel">⛽ %${Math.round(active ? state.fuel : vehiclesState[k].fuel)}</span>`;
            b.addEventListener('click', () => select(k));
            wrap.appendChild(b);
        });
    }
    function select(k) {
        if (!menuOpen || k === state.activeVehicle || !(k === 'garbage' || getVehicleStore(k).loaded)) return;
        closeMenu();
        if (doorBlocked(k)) {
            warn(`⚠️ ${nameOf(k)} garajının önü kapalı! Arabayı buradan çek.`);
            return;
        }
        const old = state.activeVehicle, parked = k === left;
        if (!parked && left) store(left);              // disarida en cok bir arac kalir
        left = old; hiddenT = 0;
        switchVehicle(k, parked);
        if (!parked) begin();
    }
    // Menu acikken tuslar (true: tus kullanildi)
    function menuKey(e) {
        if (!menuOpen) return false;
        if (e.code === 'Escape' || e.code === 'KeyV') { closeMenu(); return true; }
        const m = /^(?:Digit|Numpad)([1-9])$/.exec(e.code || '');
        if (m && VEHICLE_KEYS[m[1] - 1]) { select(VEHICLE_KEYS[m[1] - 1]); return true; }
        return false;
    }

    // Menudeki kisayol: kullanilan arac kendi garajina isinlanir ve kapidan cikar
    function teleport() {
        if (state.isAnimating || run) return;
        if (state.isRefueling) { warn('⛽ Yakıt dolumu bitince garaja dönebilirsiniz.'); return; }
        if (left && blocks(state.activeVehicle, left, vehiclesState[left].pos, vehiclesState[left].heading)) store(left);
        if (state.activeVehicle === 'sweeper') state.sweeperActive = state.sweeperDumping = false;
        if (state.activeVehicle === 'snowplow') state.plowDown = false;
        begin();
    }
    // Vardiya basi: butun araclar garajda, depolar dolu
    function reset() {
        VEHICLE_KEYS.forEach(k => { store(k); vehiclesState[k].fuel = 100; });
        left = null;
        begin();
    }

    // ---------------------------------------------------------------- her kare (fizikten once)
    function update(dt) {
        if (run && run.hold && window.gameReady) { run.hold = false; openDoor(); }
        if (run && !run.hold) {
            run.t += dt;
            const togo = vehicle.pos.z - garageExitPos(run.key).z;
            if (togo < 0.05) finish();
            else {
                if (run.t > 0.6) run.v = Math.max(0.3, Math.min(run.v + 3.4 * dt, Math.sqrt(6.8 * togo), 6.2));
                input.gas = input.brake = input.left = input.right = false;
                vehicle.steerAngle = 0;
                vehicle.speed = run.v;
            }
        }
        let anyOpen = false;
        for (let i = 0; i < keys.length; i++) {
            const d = doors[keys[i]];
            if (d.open !== d.target) {
                const s = dt / (d.target ? 1.1 : 1.6);
                d.open = d.target > d.open ? Math.min(d.target, d.open + s) : Math.max(d.target, d.open - s);
                setDoorGeo(d);
            }
            anyOpen = anyOpen || d.open > 0;
        }
        lampMesh.visible = anyOpen;
        checkLeft(dt);
        if (menuOpen && (Math.abs(vehicle.speed) > 1.5 || state.isAnimating)) closeMenu();
        // Garajdaki araclar cizilmez. Yukleme ekrani acikken hepsi bir kez cizilir: ilk degisimde takilma olmaz.
        const warm = !!(run && run.hold);
        for (let i = 0; i < VEHICLE_KEYS.length; i++) {
            const k = VEHICLE_KEYS[i], r = getVehicleRoot(k);
            if (r) r.visible = warm || k === state.activeVehicle || k === left;
        }
    }
    // Cikis kamerasi: karsidan bakar, araci takip eder
    function placeCamera() {
        const p = vehicle.renderPos;
        if (run.hold) {
            camera.position.set(DEPOT_POS.x - 3.6, 6, DEPOT_POS.z - 26);          // butun gozler karede
            _look.set(DEPOT_POS.x - 3.6, 1.5, DEPOT_POS.z + 8);
        } else {
            camera.position.copy(run.cam);
            camera.position.y = Math.max(run.cam.y, _sampleCameraMinY(run.cam.x, run.cam.z));
            _look.set(p.x, 1.9, Math.min(p.z - 1.2, DEPOT_POS.z + G.front));
        }
        camera.up.set(0, 1, 0);
        camera.lookAt(_look);
    }

    return {
        build, begin, skip, update, placeCamera, toggleMenu, closeMenu, menuKey, teleport, reset, select, doorBlocked,
        get running() { return !!run; },
        get left() { return left; },
        get menuOpen() { return menuOpen; },
        inLot: () => inLot(vehicle.pos, 16.5)
    };
})();
