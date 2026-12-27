/**
 * ============================================================
 * 6F. İTFAİYE ARACI ('fire'): 5 yangın (3 apartman katı, 2 müstakil ev)
 *     Akış: ayaklar iner > itfaiyeci iner, arkada yere inen sepete biner > merdiven pencereye uzanır >
 *           su > alev söner > sepet geri iner > itfaiyeci kabine dönerken merdiven toplanır
 *     Yangınlar yalnızca itfaiye aracı kullanılırken görünür. Alev, duman, su: her biri tek çizim, noktasal ışık yok.
 * ============================================================
 */
const blenderFire = {
    loaded: false, glbLoaded: false, bodyGroup: null, wheelsGroup: null,
    steerPivotFL: null, steerPivotFR: null, rollingWheels: [], wheelNodes: [],
    kinematics: null, beaconMats: []
};
const fireWorldRoot = new THREE.Group(), fireWorldSusp = new THREE.Group();
fireWorldRoot.name = 'Fire_World_Root'; fireWorldSusp.name = 'Fire_World_Susp';
fireWorldRoot.add(fireWorldSusp);
fireWorldRoot.visible = false;

const FireTruck = (() => {
    const { ease, mix } = Crew, V = (x, y, z) => new THREE.Vector3(x, y, z), clamp = (x, a, b) => Math.max(a, Math.min(b, x));
    const TOTAL = 5, REACH = 19, Y0 = 0.24;
    // Pencere ortasi (dunya), disari bakan yon, pencere eni ve boyu. Apartman pencereleri cephe dokusunun sirasina gore (js/world.js pxToWorldY)
    const SITES = [
        { at: [10.40, 10.19, 64.5], n: [-1, 0], w: 2.6, h: 1.9 },
        { at: [85.60, 9.62, 31.5], n: [1, 0], w: 2.6, h: 1.8 },
        { at: [37.50, 7.73, 16.5], n: [1, 0], w: 2.6, h: 1.5 },
        { at: [-76.78, 4.86, 13.2], n: [0, -1], w: 1.3, h: 1.3 },
        { at: [66.10, 4.86, -83.0], n: [0, -1], w: 1.5, h: 1.3 }
    ].map((s, id) => ({ id, pos: V(...s.at), n: V(s.n[0], 0, s.n[1]), w: s.w, h: s.h, burn: 1, out: false }));

    // Merdiven olculeri blender/build_fire_truck.py ile ayni (arac ekseninde metre)
    const L = Object.freeze({
        tz: -2.02,                       // kule ekseni
        r: -0.76, y: 3.12,               // merdiven mafsali (kuleden uzaklik, yukseklik)
        len: 5.76, ext: 7.0,             // mafsaldan sepet mafsaline, en fazla uzama
        br: 0.47, floor: -0.14,          // sepet mafsalinden sepet ortasina ve tabanina
        A: [0.38, -0.56], B: [1.60, -0.12]   // kaldirma silindirinin uclari: mafsala gore [ileri, yukari]
    });
    const pose = { yaw: 0, p: 0, e: 0, feet: 0 };
    let n = null, man = null, cab = null, gate = null, job = null, manSource = null;
    const _v = V(), _v2 = V(), _m = new THREE.Matrix4();

    // ---------------------------------------------------------------- Kurulum
    function init(loader) {
        scene.add(fireWorldRoot);
        buildFx();
        ExtraVehicles.loadTruck(loader, 'fire', 'assets/fire/fire_truck.glb?m=1', blenderFire, fireWorldRoot, fireWorldSusp, 'Fire_Root', (model, body) => {
            const g = s => model.getObjectByName('Fire_' + s);
            n = { turret: g('Turret'), l1: g('Ladder1'), l2: g('Ladder2'), l3: g('Ladder3'), basket: g('Basket'), monitor: g('Monitor'), cyl: g('Cyl'), rod: g('Rod'), feet: g('Feet') };
            gate = Crew.makeDoor(g('Gate'), -1.75, 0.45);
            const blue = _collectMatByName(body, 'Mat_Blue_Beacon'), red = _collectMatByName(body, 'Mat_Red_Beacon');
            red.forEach(m => { m.userData.odd = true; });
            blenderFire.beaconMats = blue.concat(red);
            blenderFire.beaconMats.forEach(m => { m.emissiveIntensity = 0; });
            cab = Crew.makeCab(blenderFire, fireWorldSusp, model);
            seatMan();
        });
        loader.load('assets/worker/firefighter.glb?m=1', gltf => {
            gltf.scene.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; o.material.envMapIntensity = 0.85; } });
            manSource = gltf.scene;
            seatMan();
        }, undefined, err => console.warn('firefighter.glb yüklenemedi:', err));
    }
    function seatMan() {
        if (!manSource || !cab) return;
        if (!man) man = cloneWorkerRig(manSource, 5);
        Crew.sit(man, cab);
    }

    // ---------------------------------------------------------------- Merdiven
    function applyPose() {
        if (!n) return;
        n.turret.rotation.y = pose.yaw;
        n.l1.rotation.x = -pose.p;
        n.l2.position.z = n.l3.position.z = pose.e / 2;
        n.basket.rotation.x = pose.p;                                        // sepet hep yere paralel
        n.feet.position.y = -0.36 * pose.feet;
        const c = Math.cos(pose.p), s = Math.sin(pose.p), bz = L.B[0] * c - L.B[1] * s, by = L.B[0] * s + L.B[1] * c;
        const turn = Math.atan2(by - L.A[1], bz - L.A[0]) - Math.atan2(L.B[1] - L.A[1], L.B[0] - L.A[0]);
        n.cyl.rotation.x = -turn;
        n.rod.rotation.x = pose.p - turn;
    }
    // Sepet ortasi (arac ekseni x, z) ve taban yuksekligi icin durus; yetismiyorsa null
    function solve(x, z, floorY) {
        const dx = x, dz = z - L.tz, X = Math.hypot(dx, dz) - L.r - L.br, Y = floorY - L.y - L.floor, D = Math.hypot(X, Y);
        const e = D - L.len, p = Math.atan2(Y, X);
        return X < 0.5 || e < 0 || e > L.ext || p > 1.24 || p < -0.02 ? null : { yaw: Math.atan2(dx, dz), p, e };
    }
    // Verilen durusta merdiven ya da sepet bir direge, agaca, binaya degiyor mu
    function blocked(q, solids) {
        const sn = Math.sin(q.yaw), cs = Math.cos(q.yaw), reach = L.len + q.e;
        for (let i = 1; i <= 9; i++) {
            const t = i / 8, last = i === 9, r = L.r + reach * Math.min(1, t) * Math.cos(q.p) + (last ? L.br : 0), y = L.y + reach * Math.min(1, t) * Math.sin(q.p);
            const x = sn * r, z = L.tz + cs * r, wide = t >= 1 ? 0.72 : 0.42;
            for (const o of solids) if (y - 0.2 < o.top && Math.hypot(Math.max(0, Math.abs(x - o.x) - o.hx), Math.max(0, Math.abs(z - o.z) - o.hz)) < o.r + wide) return true;
        }
        return false;
    }
    // Yakindaki yuksek engeller arac ekseninde. Bina dikdortgenleri eksene gore dondurulmez: her zaman bir kenar uzakligi yeter
    function nearSolids(minH) {
        const out = [], c = Math.cos(vehicle.heading), s = Math.sin(vehicle.heading), ac = Math.abs(c), as = Math.abs(s);
        for (const o of worldColliders) {
            if (!o.active || o.h < minH || Math.hypot(o.cx - vehicle.pos.x, o.cz - vehicle.pos.z) > 30) continue;
            if (trafficVehicles.some(t => t.collider === o)) continue;
            const l = worldToTruckLocalXZ({ x: o.cx, z: o.cz }), box = o.type === 'aabb';
            out.push({ x: l.x, z: l.z, r: box ? 0.1 : o.kind === 'tree' ? 1.5 : o.r + 0.1, top: o.h + (o.kind === 'tree' ? 1.6 : 0) - vehicle.pos.y,
                hx: box ? o.hx * ac + o.hz * as : 0, hz: box ? o.hx * as + o.hz * ac : 0 });
        }
        return out;
    }
    const groundAt = (x, z) => fireWorldSusp.worldToLocal(Crew.W(x, z, 0, _v)).y;

    // Aracin arkasinda sepetin yere inecegi yer: once tam arka, doluysa biraz sag/sol
    const DOCK_X = 1.30, DOCK_Z = 0.47;                                       // itfaiyecinin kapak onunde durdugu yer (sepet ekseni)
    function planDock() {
        const low = nearSolids(0.35);
        const free = (x, z, r) => {
            const w = truckLocalToWorldXZ(x, z);
            return !low.some(o => Math.hypot(Math.max(0, Math.abs(x - o.x) - o.hx), Math.max(0, Math.abs(z - o.z) - o.hz)) < (o.top > 2.2 ? Math.min(o.r, 0.4) : o.r) + r)
                && !trafficVehicles.some(t => Math.hypot(w.x - t.group.position.x, w.z - t.group.position.z) < 2.4 + r);
        };
        for (const d of [0, 0.10, -0.10, 0.20, -0.20, 0.32, -0.32]) {
            const yaw = Math.PI + d, edge = 1.34 - 0.76 + 1.52, p = -Math.atan(0.68 / (edge + 0.45 * Math.abs(Math.sin(d)) + 0.05));
            // taban yerden 30 cm yukarida: uzama zemine gore bulunur
            let e = 2.7, bx = 0, bz = 0, man_ = null;
            for (let i = 0; i < 3; i++) {
                const r = L.r + (L.len + e) * Math.cos(p) + L.br;
                bx = Math.sin(yaw) * r; bz = L.tz + Math.cos(yaw) * r;
                const c = Math.cos(yaw), s = Math.sin(yaw);
                man_ = [bx + c * DOCK_X, bz - s * DOCK_X];
                e = (L.y + L.floor - groundAt(man_[0], man_[1]) - 0.30) / Math.sin(-p) - L.len;
            }
            if (e < 0 || e > 4 || !free(bx, bz, 0.75) || !free(man_[0], man_[1], 0.35)) continue;
            return { yaw, p, e, man: man_ };
        }
        return null;
    }

    // En yakin yangin ve durulan yerden sondurme plani. why: neden olmuyor
    const plan = { x: NaN, z: NaN, h: NaN, k: -1, site: null, goal: null, dock: null, why: '' };
    function nearest(max = Infinity) {
        let best = null, bd = max;
        SITES.forEach(s => { const d = Math.hypot(s.pos.x - vehicle.pos.x, s.pos.z - vehicle.pos.z); if (!s.out && d < bd) { bd = d; best = s; } });
        return best;
    }
    function getPlan() {
        const p = vehicle.pos, tick = Math.floor(performance.now() / 400);      // arkada bekleyen arabalar degisebilir
        if (Math.abs(p.x - plan.x) + Math.abs(p.z - plan.z) < 0.03 && Math.abs(vehicle.heading - plan.h) < 0.005 && plan.k === tick) return plan;
        Object.assign(plan, { x: p.x, z: p.z, h: vehicle.heading, k: tick, site: nearest(REACH), goal: null, dock: null, why: '' });
        const s = plan.site;
        if (!s || !n) return plan;
        fireWorldRoot.updateMatrixWorld(true);
        const solids = nearSolids(3), w = worldToTruckLocalXZ(s.pos), tan = V(-s.n.z, 0, s.n.x), floorY = s.pos.y - 1.62 - fireWorldSusp.position.y - p.y;
        let best = Infinity, any = false;
        for (let d = 2.0; d <= 6.01; d += 0.4) for (const a of [0, 0.9, -0.9, 1.8, -1.8, 2.7, -2.7, 3.6, -3.6]) {
            const b = worldToTruckLocalXZ({ x: s.pos.x + s.n.x * d + tan.x * a, z: s.pos.z + s.n.z * d + tan.z * a }), q = solve(b.x, b.z, floorY);
            if (!q) continue;
            any = true;
            const aim = lerpAngle(0, Math.atan2(w.x - b.x, w.z - b.z) - q.yaw, 1);
            if (Math.abs(aim) > 1.1 || blocked(q, solids)) continue;
            const c = Math.abs(d - 3.6) + Math.abs(a) * 0.3 + q.e * 0.12 + Math.abs(aim) * 0.6;
            if (c < best) { best = c; plan.goal = Object.assign(q, { aim }); }
        }
        const far = Math.abs((p.x - s.pos.x) * s.n.x + (p.z - s.pos.z) * s.n.z), along = Math.abs((p.x - s.pos.x) * tan.x + (p.z - s.pos.z) * tan.z);
        if (!plan.goal) plan.why = any && along < 4 ? 'MERDİVENİN ÖNÜ KAPALI: BİRAZ İLERLEYİN' : far > 11.5 ? 'BİNAYA BİRAZ YANAŞIN' : 'YANAN PENCERENİN HİZASINA GELİN';
        else if (!(plan.dock = planDock())) { plan.goal = null; plan.why = 'ARACIN ARKASI DOLU: BİRAZ İLERLEYİN'; }
        return plan;
    }

    // ---------------------------------------------------------------- Senaryo
    const st = msg => { const el = document.getElementById('status-msg'); if (el) el.textContent = msg; };
    const UP = 1.10;                                                           // kule donerken merdiven dik durur (genis yer istemez)
    // Merdiven hareketi: once kalkip toplanir, doner, sonra iner/uzar; donusun bir kismi obur evrelerle ust uste biner
    function* ladder(to, quick = 1) {
        const a = Object.assign({}, pose), dy = lerpAngle(0, to.yaw - a.yaw, 1), up = Math.max(UP, to.p);
        const d0 = (0.35 + Math.abs(up - a.p) * 0.85 + a.e * 0.10) / quick, d1 = Math.abs(dy) < 0.02 ? 0 : (0.5 + Math.abs(dy) * 0.62) / quick, d2 = (0.35 + Math.abs(up - to.p) * 0.85 + to.e * 0.14) / quick;
        const s1 = d0 * 0.72, s2 = s1 + d1 * 0.86, end = s2 + d2;
        audio.playHydraulic(1.6, 110, 175);
        let half = false;
        for (let t = 0; t < end; t += Crew.dt) {
            const u0 = ease(t / d0), u1 = d1 ? ease((t - s1) / d1) : 1, u2 = ease((t - s2) / d2);
            pose.p = mix(mix(a.p, up, u0), to.p, u2); pose.e = mix(mix(a.e, 0, u0), to.e, u2); pose.yaw = a.yaw + dy * u1;
            if (!half && t > s2) { half = true; audio.playHydraulic(1.6, 150, 105); }
            yield;
        }
        Object.assign(pose, { yaw: to.yaw, p: to.p, e: to.e });
    }
    const STOW = { yaw: 0, p: 0, e: 0 };
    // Yerden sepete giris: sepet ekseninde (kapak +X yaninda), yuz iceri donuk
    function gateKeys(gy) {
        const P = -Math.PI / 2, F = L.floor, back = [0.62, 0.68, 0.215], front = [0.62, 0.68, 0.72];
        return [
            { d: 0,    p: [DOCK_X, gy, DOCK_Z],      yaw: P, lean: 0.05, F: [[DOCK_X - 0.02, gy, 0.375], [DOCK_X - 0.02, gy, 0.565]], H: [null, null] },
            { d: 0.42, p: [1.06, gy + 0.02, 0.47],   yaw: P, lean: 0.14, F: [[1.02, gy, 0.375], [0.50, F, 0.56]],                     H: [back, front] },
            { d: 0.44, p: [0.62, gy + 0.20, 0.47],   yaw: P, lean: 0.20, F: [[1.00, gy + 0.03, 0.375], [0.48, F, 0.56]],              H: [back, front] },
            { d: 0.44, p: [0.22, F, 0.46],           yaw: P, lean: 0.04, F: [[0.20, F, 0.36], [0.24, F, 0.56]],                       H: [null, null] }
        ];
    }
    const _g = V(), latch = () => gate.node.localToWorld(_g.set(0.02, 0.80, -0.46));
    const holdGate = (w, u) => { Crew.moveDoor(gate); Crew.idle(w, 0, { arms: false, lean: 0.10 }); if (gate.u < u) Crew.grip(w, w.rightArm, latch(), Math.min(1, Crew.dt * 14)); };
    const gyIn = () => n.basket.worldToLocal(Crew.W(...job.dock.man)).y;
    // Sepetin icinde su topunun basinda
    function* toMonitor() {
        const g = man.group;
        gate.want = 0;
        for (let t = 0; t < 0.45; t += Crew.dt) { holdGate(man, 0.7); yield; }
        while (Math.abs(lerpAngle(0, g.rotation.y, 1)) > 0.05) { atMonitor(); Crew.moveDoor(gate); yield; }
    }
    function atMonitor(push = 0) {
        const g = man.group, k = Math.min(1, Crew.dt * 9), aim = job.aim || 0;
        Crew.turnTo(man, aim * 0.6, 6);
        g.position.x = _lerpVal(g.position.x, -Math.sin(aim) * 0.22, k); g.position.z = _lerpVal(g.position.z, 0.36, k);
        man.pelvis.position.y = _lerpVal(man.pelvis.position.y, man.pelvisBaseY - 0.02 - 0.03 * push, k);
        _lerpRot(man.pelvis, 0, 0, 0, k); _lerpRot(man.torsoGroup, 0.10 + 0.10 * push, aim * 0.2, 0, k); _lerpRot(man.headGroup, -0.10, aim * 0.2, 0, k);
        Crew.stand(man, { stagger: 0.05 + 0.10 * push });
        [[man.leftArm, -0.10], [man.rightArm, 0.10]].forEach(([arm, x]) => Crew.grip(man, arm, n.monitor.localToWorld(_g.set(x, 0.02, -0.04)), k));
    }
    // Merdiven hareket ederken itfaiyeci tutunur
    function* ride(to) {
        const l = ladder(to);
        while (!l.next().done) { atMonitor(); yield; }
    }
    function* spray() {
        const s = job.site;
        st('💦 Su veriliyor...');
        for (let t = 0; t < 4.6; t += Crew.dt) {
            job.water = ease(t / 0.4) * (1 - ease((t - 4.2) / 0.4));
            s.burn = 1 - ease((t - 0.8) / 3.0); s.steam = ease((t - 0.5) / 1.2);
            n.monitor.rotation.y = job.aim + Math.sin(t * 1.9) * 0.035;
            atMonitor(1);
            yield;
        }
        job.water = 0; s.burn = 0; s.out = true;
        st('✅ Yangın söndü! Merdiven iniyor...');
    }
    function* boardScript() {
        const d = job.dock, w = man;
        yield* Crew.exitCab(w, cab);
        yield* Crew.walk(w, [[-1.90, 0.2], [-1.90, -3.4], d.man], Crew.WALK);
        job.wait = true;
        const face = () => vehicle.heading + d.yaw - Math.PI / 2;
        while (!job.docked) { Crew.turnTo(w, face(), 8); Crew.idle(w, job.t); yield; }
        yield* Crew.face(w, face());
        st('🚒 İtfaiyeci sepete biniyor...');
        gate.want = 1;
        for (let t = 0; t < 0.3; t += Crew.dt) { holdGate(w, 0.6); yield; }
        Crew.reparent(w, n.basket);
        yield* Crew.climb(w, gateKeys(gyIn()), false, () => Crew.moveDoor(gate));
        yield* toMonitor();
    }
    function* leaveScript() {
        const w = man, d = job.dock;
        yield* Crew.face(w, -Math.PI / 2);
        gate.want = 1;
        while (gate.u < 0.9) { holdGate(w, 0.6); yield; }
        yield* Crew.climb(w, gateKeys(gyIn()), true, () => Crew.moveDoor(gate));
        Crew.reparent(w, scene);
        gate.want = 0;
        const back = Crew.walk(w, [[-1.90, -3.4], [-1.90, 0.2], [-2.10, 2.4]], Crew.WALK);
        for (let t = 0; !back.next().done; t += Crew.dt) { if (t > 0.7) job.stow = true; Crew.moveDoor(gate); yield; }
        yield* Crew.enterCab(w, cab);
    }
    function* mainScript() {
        const goal = job.goal, both = function* (a, b) { let x = false, y = false; while (!x || !y) { if (!x) x = !!a.next().done; if (!y) y = !!b.next().done; yield; } };
        // 1) ayaklar + merdiven arkaya, itfaiyeci iner
        yield* both((function* () {
            for (let t = 0; t < 0.9; t += Crew.dt) { pose.feet = ease(t / 0.9); yield; }
            pose.feet = 1;
            yield* ladder(job.dock, 1.15);
            job.docked = true;
        })(), boardScript());
        job.stage = 1; job.aim = goal.aim;
        st('🚒 Merdiven yanan pencereye uzanıyor...');
        yield* both(ride(goal), (function* () { for (let t = 0; t < 1.5; t += Crew.dt) yield; for (let t = 0; t < 1; t += Crew.dt) { n.monitor.rotation.y = goal.aim * ease(t); yield; } })());
        yield* spray();
        // 2) geri in, itfaiyeci kabine donerken merdiven toplanir
        yield* both(ride(job.dock), (function* () { for (let t = 0; t < 1; t += Crew.dt) { n.monitor.rotation.y = goal.aim * (1 - ease(t)); yield; } n.monitor.rotation.y = 0; })());
        job.stage = 2;
        yield* both(leaveScript(), (function* () {
            while (!job.stow) yield;
            yield* ladder(STOW, 1.25);
            for (let t = 0; t < 0.8; t += Crew.dt) { pose.feet = 1 - ease(t / 0.8); yield; }
        })());
    }

    function trigger() {
        if (job || !n || !man) return false;
        const pl = getPlan();
        if (!pl.site) return false;
        if (!pl.goal) { showRadioToast('🚒 ' + pl.why.charAt(0) + pl.why.slice(1).toLocaleLowerCase('tr') + '.'); return true; }
        vehicle.speed = 0;
        job = { site: pl.site, goal: pl.goal, dock: pl.dock, t: 0, stage: 0, water: 0, aim: 0 };
        job.script = mainScript();
        state.isAnimating = true;
        state.hazardsOn = true;
        st('🚒 Denge ayakları iniyor, itfaiyeci araçtan iniyor...');
        return true;
    }
    function finish() {
        Object.assign(pose, STOW, { feet: 0 }); applyPose();
        if (gate) { gate.u = gate.want = 0; Crew.setDoor(gate); }
        if (n) n.monitor.rotation.y = 0;
        seatMan();
        job = null;
    }

    function update(dt, elapsed) {
        const active = state.activeVehicle === 'fire';
        audio.updateSiren(active && state.beaconOn && !job && !Garage.running);
        updateFx(dt, elapsed, active);
        if (!active) return;
        if (!job) { if (man && cab) Crew.seated(man, elapsed, Math.min(1, dt * 6)); return; }
        Crew.dt = Math.min(0.05, dt) * Crew.PACE;
        job.t += Crew.dt;
        fireWorldRoot.updateMatrixWorld(true);
        const done = job.script.next().done;
        applyPose();
        audio.updateHose(job.water);
        if (!done) return;
        finish();
        audio.updateHose(0);
        state.firesOut = SITES.filter(s => s.out).length;
        state.isAnimating = false;
        state.hazardsOn = false;
        showRadioToast(`🚒 Yangın söndürüldü! (${state.firesOut}/${TOTAL})`, true);
        updateMissionUI();
    }
    function reset() {
        finish();
        SITES.forEach(s => { s.burn = 1; s.out = false; s.steam = 0; });
        state.firesOut = 0;
        audio.updateHose(0);
    }

    // ---------------------------------------------------------------- Is kamerasi (js/camera-ui.js _updateJobCamera)
    const view = { look: V(), framed: V(), points: [], yaws: [], dist: 10, pitch: 0.3, phase: '' };
    const spot = (x, z, y) => { const s = truckLocalToWorldXZ(x, z); s.y = vehicle.pos.y + y; return s; };
    function getJobView() {
        if (!job) return null;
        const first = view.job !== job, p = vehicle.pos, H = vehicle.heading, s = job.site.pos;
        man.group.getWorldPosition(_v2).setY(p.y + 1.2);
        const at = worldToTruckLocalXZ(_v2), door = job.stage !== 1 && at.z > (view.phase === 'kapi' ? -1.4 : -0.6);
        const phase = door ? 'kapi' : job.stage === 1 ? 'is' : 'arka';
        view.job = job;
        if (first || phase !== view.phase) {
            view.phase = phase;
            const R = H + Math.PI + 0.85, side = Math.atan2(s.x - p.x, s.z - p.z);
            if (phase === 'kapi') {
                view.framed.copy(spot(-1.2, 1.2, 1.6));
                view.points = [spot(-1.9, 2.4, 1.2), spot(-1.8, 0.2, 1.2)];
                view.yaws = [[R, 0], [R + 0.5, 0.1]]; view.far = 8.6; view.pitch = 0.22;
            } else if (phase === 'arka') {                                      // sepet aracin arkasinda yerde
                view.framed.copy(spot(-0.6, -6.6, 1.5));
                view.points = [spot(-1.5, -9.0, 1.2), spot(-1.8, -4.2, 1.2)];
                view.yaws = [[R, 0], [R + 0.4, 0.1], [H + Math.PI + 0.35, 0.3]]; view.far = 9.6; view.pitch = 0.26;
            } else {                                                            // arac, merdiven ve yanan pencere ayni karede
                view.framed.set(mix(p.x, s.x, 0.45), p.y + mix(2.0, s.y, 0.6), mix(p.z, s.z, 0.45));
                view.points = [s.clone().addScaledVector(job.site.n, 1.0), spot(0, L.tz, 3.4), s.clone().addScaledVector(job.site.n, 3.4)];
                view.yaws = [[side + Math.PI - 0.75, 0], [side + Math.PI + 0.75, 0], [side + Math.PI - 0.35, 0.15], [side + Math.PI + 0.35, 0.15], [side + Math.PI / 2 + 0.35, 0.6], [side - Math.PI / 2 - 0.35, 0.6]];
                view.far = 9.6 + s.y * 0.36; view.pitch = 0.10;
            }
        }
        if (first) view.dist = view.far;
        view.dist = _lerpVal(view.dist, view.far * (view.near || 1), Crew.dt * 1.5);
        view.look.copy(view.framed);
        if (phase !== 'is') view.look.lerp(_v2, 0.5);
        else { n.basket.getWorldPosition(_v2); view.look.lerp(_v2, 0.30); }
        return view;
    }

    // ---------------------------------------------------------------- Gorunum: alev, duman, is, su
    // Alev ve duman tek agda butun yanginlar; konumlar dunya ekseninde. Isik kaynagi yoktur, alev kendinden parlaktir.
    const fx = { time: { value: 0 }, burn: { value: [1, 1, 1, 1, 1] }, steam: { value: [0, 0, 0, 0, 0] }, light: { value: 1 }, fogC: { value: new THREE.Color() }, fogD: { value: 0 }, puff: { value: null },
        a: { value: V() }, b: { value: V() }, on: { value: 0 }, n: { value: V() } };
    let flames = null, smoke = null, soot = null, jet = null, mist = null;
    const VFOG = 'varying float vFog; uniform float fogD;', FFOG = 'varying float vFog; uniform vec3 fogC;', RIGHT = 'vec3 R = normalize(vec3(viewMatrix[0][0], 0.0, viewMatrix[2][0]));';
    const OUT = '\n#include <tonemapping_fragment>\n#include <encodings_fragment>\n';
    function shaderMesh(geo, vert, frag, order, side) {
        const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: { time: fx.time, burn: fx.burn, steam: fx.steam, light: fx.light, fogC: fx.fogC, fogD: fx.fogD, puff: fx.puff, A: fx.a, B: fx.b, on: fx.on, N: fx.n },
            vertexShader: vert, fragmentShader: frag, transparent: true, depthWrite: false, side: side || THREE.DoubleSide }));
        m.frustumCulled = false; m.renderOrder = order; m.visible = false;
        scene.add(m);
        return m;
    }
    // Her ogesi 4 koseli, kosesi (-1..1, 0..1) olan ag. attrs: ad > [boyut, i => deger]
    function quads(count, attrs) {
        const g = new THREE.BufferGeometry(), corner = [], idx = [], data = {};
        for (const k in attrs) data[k] = [];
        for (let i = 0; i < count; i++) {
            [[-1, 0], [1, 0], [1, 1], [-1, 1]].forEach(c => { corner.push(...c); for (const k in attrs) data[k].push(...[].concat(attrs[k][1](i))); });
            idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
        }
        g.setAttribute('position', new THREE.Float32BufferAttribute(new Array(count * 12).fill(0), 3));
        g.setAttribute('corner', new THREE.Float32BufferAttribute(corner, 2));
        for (const k in attrs) g.setAttribute(k, new THREE.Float32BufferAttribute(data[k], attrs[k][0]));
        g.setIndex(idx);
        return g;
    }
    const NOISE = `
        float h21(vec2 p){ p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
        float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
            return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
        float fbm(vec2 p){ return vn(p) * 0.55 + vn(p * 2.1 + 7.3) * 0.30 + vn(p * 4.3 + 1.7) * 0.15; }`;
    function buildFx() {
        makePuffSprite(0xffffff, 1);                                            // yumusak duman dokusunu hazirlar
        fx.puff.value = Tex.softPuff;
        // Alev: pencere icinde sabit parlak yuzey (kind 1) + kameraya donen 6 alev dili (kind 0)
        const FL = 7, site = i => SITES[Math.floor(i / FL)], rnd = (i, k) => { const s = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return s - Math.floor(s); };
        flames = shaderMesh(quads(TOTAL * FL, {
            base: [3, i => { const s = site(i), k = i % FL; if (!k) return s.pos.clone().addScaledVector(s.n, 0.06).setY(s.pos.y - s.h * 0.5).toArray();
                const a = ((k - 1) / 5 - 0.5) * s.w * 0.74, d = 0.16 + rnd(i, 1) * 0.30; return [s.pos.x + s.n.x * d - s.n.z * a, s.pos.y - s.h * (0.46 - rnd(i, 2) * 0.12), s.pos.z + s.n.z * d + s.n.x * a]; }],
            size: [2, i => { const s = site(i), k = i % FL; return k ? [0.42 + rnd(i, 3) * 0.26, s.h * (1.15 + rnd(i, 4) * 0.75)] : [s.w * 0.5, s.h]; }],
            info: [4, i => { const s = site(i), k = i % FL; return [Math.floor(i / FL), k ? 0 : 1, rnd(i, 5) * 40, s.n.x]; }],
            nz: [1, i => site(i).n.z]
        }), `attribute vec2 corner; attribute vec3 base; attribute vec2 size; attribute vec4 info; attribute float nz; uniform float burn[5]; varying vec2 vC; varying vec3 vI; ${VFOG}
            void main(){ ${RIGHT} float b = burn[int(info.x + 0.5)];
                if (info.y > 0.5) R = vec3(-nz, 0.0, info.w);
                float grow = info.y > 0.5 ? 1.0 : mix(0.25, 1.0, b);
                vec3 p = base + R * corner.x * size.x + vec3(0.0, corner.y * size.y * grow, 0.0);
                vC = corner; vI = vec3(b, info.y, info.z); vec4 mv = viewMatrix * vec4(p, 1.0); float fd = -mv.z * fogD; vFog = 1.0 - exp(-fd * fd); gl_Position = projectionMatrix * mv; }`,
        `uniform float time; varying vec2 vC; varying vec3 vI; ${FFOG} ${NOISE}
            void main(){ float b = vI.x, s = vI.z; if (b < 0.01) discard; vec3 c; float a;
                if (vI.y > 0.5) { float k = fbm(vec2(vC.x * 2.2 + s, vC.y * 2.0 - time * 1.3)); c = mix(vec3(0.10, 0.010, 0.002), vec3(1.05, 0.24, 0.015), smoothstep(0.36, 0.80, k + (1.0 - vC.y) * 0.18)); a = 0.95 * smoothstep(0.0, 0.25, b); }
                else { float y = vC.y, wob = (vn(vec2(s, time * 1.7 + y * 2.0)) - 0.5) * 0.9 * y;
                    float n1 = fbm(vec2((vC.x + wob) * 1.5 + s, y * 2.0 - time * 1.9));
                    float body = (1.0 - abs(vC.x + wob) * (1.05 + y * 1.1)) * (1.0 - y * 0.75) + (n1 - 0.52) * 1.25;
                    float edge = smoothstep(0.02, 0.30, body) * smoothstep(0.0, 0.10, y); float heat = clamp(body * 1.5, 0.0, 1.0);
                    c = mix(vec3(0.55, 0.045, 0.004), vec3(1.10, 0.27, 0.015), smoothstep(0.10, 0.60, heat)); c = mix(c, vec3(1.55, 0.80, 0.14), smoothstep(0.70, 1.0, heat)); a = edge * 0.92 * smoothstep(0.0, 0.2, b); }
                if (a < 0.01) discard; gl_FragColor = vec4(mix(c, fogC, vFog), a); ${OUT} }`, 13);
        // Duman: pencereden cikip yukselen, buyuyen topaklar; su gelince beyaz buhara doner
        const SM = 15, sSite = i => SITES[Math.floor(i / SM)];
        smoke = shaderMesh(quads(TOTAL * SM, {
            base: [3, i => { const s = sSite(i); return [s.pos.x, s.pos.y + s.h * 0.30, s.pos.z]; }],
            nrm: [3, i => { const s = sSite(i); return [s.n.x, s.w, s.n.z]; }],
            info: [3, i => [Math.floor(i / SM), (i % SM) / SM, rnd(i, 6)]]
        }), `attribute vec2 corner; attribute vec3 base; attribute vec3 nrm; attribute vec3 info; uniform float time; uniform float burn[5]; uniform float steam[5]; varying vec2 vUv2; varying vec3 vK; ${VFOG}
            void main(){ ${RIGHT} int id = int(info.x + 0.5); float b = burn[id], s = steam[id], u = fract(time * 0.155 + info.y), q = u * u;
                float sz = 0.45 + u * 2.1; vec3 nn = vec3(nrm.x, 0.0, nrm.z), tt = vec3(-nrm.z, 0.0, nrm.x);
                vec3 p = base + nn * (0.35 + sz * 0.42 + u * 0.7) + tt * ((info.z - 0.5) * nrm.y * 0.7 + q * 1.5) + vec3(0.0, u * 6.4, 0.0);
                float ang = info.z * 6.28 + u * 1.2; vec2 c = vec2(corner.x, corner.y * 2.0 - 1.0); c = mat2(cos(ang), -sin(ang), sin(ang), cos(ang)) * c;
                p += R * c.x * sz + vec3(0.0, c.y * sz, 0.0);
                vUv2 = vec2(corner.x * 0.5 + 0.5, corner.y); vK = vec3(max(b, s) * smoothstep(0.0, 0.12, u) * pow(1.0 - u, 1.1), s, u);
                vec4 mv = viewMatrix * vec4(p, 1.0); float fd = -mv.z * fogD; vFog = 1.0 - exp(-fd * fd); gl_Position = projectionMatrix * mv; }`,
        `uniform sampler2D puff; uniform float light; varying vec2 vUv2; varying vec3 vK; ${FFOG}
            void main(){ float a = texture2D(puff, vUv2).a * vK.x * 1.25; if (a < 0.004) discard;
                vec3 c = mix(mix(vec3(0.030), vec3(0.16), vK.z), vec3(0.78, 0.81, 0.84), vK.y * 0.9) * light; c += vec3(0.9, 0.28, 0.04) * (1.0 - vK.y) * pow(1.0 - vK.z, 7.0) * 0.55;
                gl_FragColor = vec4(mix(c, fogC, vFog), min(a, 0.92)); ${OUT} }`, 12);
        // Pencere cevresindeki is: yangin basladiginda da sondugunde de duvarda kalir
        const sg = [];
        SITES.forEach(s => { const g = new THREE.PlaneGeometry(s.w * 2.1, s.h * 3.3); g.rotateY(Math.atan2(s.n.x, s.n.z)); g.translate(s.pos.x + s.n.x * 0.04, s.pos.y + s.h * 0.62, s.pos.z + s.n.z * 0.04); sg.push(g); });
        soot = new THREE.Mesh(_mergeLocalGeos(sg), new THREE.MeshStandardMaterial({ map: sootTex(), transparent: true, depthWrite: false, roughness: 1, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 }));
        soot.renderOrder = 4; soot.visible = false; scene.add(soot);
        // Su: nozuldan pencereye egri boru + sis/sicrama topaklari
        const N = 26, M = 6, t = [], ix = [];
        for (let i = 0; i <= N; i++) for (let j = 0; j <= M; j++) t.push(i / N, j / M * Math.PI * 2, 0);
        for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) { const a = i * (M + 1) + j; ix.push(a, a + 1, a + M + 1, a + 1, a + M + 2, a + M + 1); }
        const jg = new THREE.BufferGeometry(); jg.setAttribute('position', new THREE.Float32BufferAttribute(t, 3)); jg.setIndex(ix);
        const PATH = 'uniform vec3 A; uniform vec3 B; uniform float time; uniform float on; vec3 at(float t){ float h = 0.05 + 0.035 * distance(A, B); return mix(A, B, t) + vec3(0.0, h * 4.0 * t * (1.0 - t), 0.0); }';
        jet = shaderMesh(jg, `${PATH} varying vec2 vT; varying float vN; ${VFOG}
            void main(){ float t = position.x * min(1.0, on * 1.4), a = position.y; vec3 p = at(t), d = normalize(at(t + 0.02) - p), s = normalize(cross(d, vec3(0.0, 1.0, 0.0))), u = cross(s, d), o = s * cos(a) + u * sin(a);
                float r = mix(0.035, 0.190, pow(t, 1.3)) * (1.0 + 0.22 * sin(t * 46.0 - time * 34.0 + a * 2.0)); p += o * r;
                vec4 mv = viewMatrix * vec4(p, 1.0); vN = abs(dot(normalize((viewMatrix * vec4(o, 0.0)).xyz), normalize(-mv.xyz))); vT = vec2(t, a); float fd = -mv.z * fogD; vFog = 1.0 - exp(-fd * fd); gl_Position = projectionMatrix * mv; }`,
        `uniform float time; uniform float light; varying vec2 vT; varying float vN; ${FFOG} ${NOISE}
            void main(){ float s = fbm(vec2(vT.x * 16.0 - time * 11.0, vT.y * 1.3)); float a = mix(0.90, 0.50, vT.x) * smoothstep(0.02, 0.6, vN) * (0.60 + s * 0.8);
                vec3 c = mix(vec3(0.16, 0.36, 0.54), vec3(0.80, 0.90, 0.98), smoothstep(0.35, 0.75, s)) * light; gl_FragColor = vec4(mix(c, fogC, vFog), clamp(a, 0.0, 0.95)); ${OUT} }`, 14);
        mist = shaderMesh(quads(30, { info: [4, i => [i < 12 ? 0 : 1, rnd(i, 7), rnd(i, 8), rnd(i, 9)]] }),
            `attribute vec2 corner; attribute vec4 info; uniform vec3 N; ${PATH} varying vec2 vUv2; varying float vA; ${VFOG}
            void main(){ ${RIGHT} float u = fract(time * mix(1.5, 1.9, info.y) + info.z); vec3 p; float sz;
                if (info.x < 0.5) { float t = 0.35 + 0.65 * fract(u + info.w); p = at(t) - vec3(0.0, 0.10 * u, 0.0); sz = 0.10 + 0.20 * t; vA = 0.34; }
                else { vec3 T = vec3(-N.z, 0.0, N.x); float a = info.w * 6.28; p = B + N * (0.10 + u * (0.5 + info.y)) + T * cos(a) * u * 1.15 + vec3(0.0, sin(a) * u * 0.8 + 0.1 - u * u * 1.0, 0.0); sz = 0.16 + u * 0.42; vA = 0.55 * (1.0 - u); }
                vA *= smoothstep(0.6, 1.0, on); p += R * corner.x * sz + vec3(0.0, (corner.y * 2.0 - 1.0) * sz, 0.0); vUv2 = vec2(corner.x * 0.5 + 0.5, corner.y);
                vec4 mv = viewMatrix * vec4(p, 1.0); float fd = -mv.z * fogD; vFog = 1.0 - exp(-fd * fd); gl_Position = projectionMatrix * mv; }`,
            `uniform sampler2D puff; uniform float light; varying vec2 vUv2; varying float vA; ${FFOG}
            void main(){ float a = texture2D(puff, vUv2).a * vA; if (a < 0.004) discard; gl_FragColor = vec4(mix(vec3(0.86, 0.93, 0.98) * light, fogC, vFog), a); ${OUT} }`, 15);
    }
    function sootTex() {
        const c = document.createElement('canvas'); c.width = 256; c.height = 384;
        const x = c.getContext('2d');
        x.fillStyle = '#0b0a09';
        // pencere: tuvalin ortasinda, altta (yukseklik 1/3.3, merkez alttan 1/3.3*... uzerinde)
        const wy = 384 * (0.5 + 0.62 / 3.3), ww = 256 / 2.1, wh = 384 / 3.3;
        x.globalAlpha = 0.93; x.fillRect(128 - ww / 2, wy - wh / 2, ww, wh);
        for (let i = 0; i < 420; i++) {
            const u = Math.pow(Math.random(), 1.4), px = 128 + (Math.random() - 0.5) * ww * (1.15 + u * 0.5), py = wy - wh * 0.42 - u * wh * 1.75, r = 9 + Math.random() * 20;
            const g = x.createRadialGradient(px, py, 0, px, py, r); g.addColorStop(0, 'rgba(12,10,9,1)'); g.addColorStop(1, 'rgba(12,10,9,0)');
            x.globalAlpha = 0.20 * (1 - u); x.fillStyle = g; x.fillRect(px - r, py - r, r * 2, r * 2);
        }
        for (let i = 0; i < 90; i++) {
            const e = Math.floor(Math.random() * 3), px = e === 0 ? 128 - ww / 2 : e === 1 ? 128 + ww / 2 : 128 + (Math.random() - 0.5) * ww, py = e === 2 ? wy + wh / 2 : wy + (Math.random() - 0.5) * wh, r = 6 + Math.random() * 11;
            const g = x.createRadialGradient(px, py, 0, px, py, r); g.addColorStop(0, 'rgba(12,10,9,1)'); g.addColorStop(1, 'rgba(12,10,9,0)');
            x.globalAlpha = 0.30; x.fillStyle = g; x.fillRect(px - r, py - r, r * 2, r * 2);
        }
        const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding;
        return t;
    }
    const _q = new THREE.Quaternion();
    function updateFx(dt, elapsed, active) {
        const any = active && SITES.some(s => s.burn > 0.01 || s.steam > 0.01);
        flames.visible = active && SITES.some(s => s.burn > 0.01);
        smoke.visible = any; soot.visible = active;
        const wet = !!job && job.water > 0.02;
        jet.visible = mist.visible = active && wet;
        if (!window.gameReady) flames.visible = smoke.visible = soot.visible = jet.visible = mist.visible = true;    // yukleme ekraninda bir kez cizilir: ilk yanginda takilma olmaz
        if (!active) return;
        fx.time.value = elapsed % 1000;
        fx.light.value = [1, 0.62, 0.26][state.timeOfDay] || 1;
        fx.fogC.value.copy(scene.fog.color); fx.fogD.value = scene.fog.density;
        SITES.forEach((s, i) => {
            if (s.out) s.steam = Math.max(0, (s.steam || 0) - dt / 5);          // buhar yavasca dagilir
            fx.burn.value[i] = s.burn; fx.steam.value[i] = s.steam || 0;
        });
        if (!wet) return;
        n.monitor.updateWorldMatrix(true, false);
        fx.a.value.set(0, 0.05, 0.28).applyMatrix4(n.monitor.matrixWorld);
        fx.b.value.copy(job.site.pos).addScaledVector(job.site.n, 0.10); fx.b.value.y += Math.sin(elapsed * 2.3) * 0.16 - 0.1;
        fx.b.value.x += -job.site.n.z * Math.sin(elapsed * 1.6) * job.site.w * 0.22; fx.b.value.z += job.site.n.x * Math.sin(elapsed * 1.6) * job.site.w * 0.22;
        fx.n.value.copy(job.site.n); fx.on.value = job.water;
    }

    // ---------------------------------------------------------------- Arayuz
    const count = () => state.firesOut || 0;
    function getAction(stopped) {
        const a = { dock: 'hose', label: 'SÖNDÜR', tone: '', icon: 'hose', text: '', key: false };
        if (job) return a;
        const s = nearest(REACH);
        if (!s) return a;
        if (!stopped) return Object.assign(a, { tone: 'amber', icon: 'aim', text: 'YANGINA YAKLAŞTIN: DUR' });
        const pl = getPlan();
        return pl.goal ? Object.assign(a, { tone: 'green', text: 'YANGINI SÖNDÜR', key: true }) : Object.assign(a, { tone: 'amber', icon: 'aim', text: pl.why });
    }
    const mission = () => ({
        label: 'YANGIN SÖNDÜRME', counter: `${count()} / ${TOTAL} Yangın`, short: `${count()} / ${TOTAL}`, icon: '🚒', part: count() / TOTAL,
        status: count() >= TOTAL ? '✨ Bütün yangınlar söndürüldü! Şehir güvende.' : `🚒 Dumanı izleyin, yanan pencerenin önünde kaldırıma yanaşıp durun ve ${actionKey()} ile söndürün.`
    });
    return {
        init, update, reset, trigger, getJobView, getAction, mission, SITES, getPlan, pose,
        waypoint: () => { const s = nearest(); return s ? { pos: _v.set(s.pos.x + s.n.x * 7.5, 0, s.pos.z + s.n.z * 7.5).clone(), isLandfill: false, icon: '🔥' } : null; },
        mapPoints: () => SITES.filter(s => !s.out).map(s => [s.pos.x, s.pos.z, '#ef4444']),
        needsRear: () => !!job || (Math.abs(vehicle.speed) < 1.5 && !!nearest(REACH)),
        get outside() { return job && man && man.group.parent === scene ? man.group : null; },
        get job() { return job; }, get man() { return man; }
    };
})();
