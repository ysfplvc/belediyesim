/**
 * ============================================================
 * 6G. ÇEKİCİ ('tow'): yol kenarında kalmış / yanlış park etmiş 3 araba
 *     Akış: arabanın önüne geri yanaş > yatak kayıp yere iner > görevli kancayı takar > vinç arabayı çeker > yatak toplanır
 *           belediye otoparkının kuzeydoğu köşesindeki boyalı alana götür > İNDİR
 *     Arabalar yalnızca çekici kullanılırken görünür (bütün araç değişimleri otoparkta yapılır).
 * ============================================================
 */
const blenderTow = {
    loaded: false, glbLoaded: false, bodyGroup: null, wheelsGroup: null,
    steerPivotFL: null, steerPivotFR: null, rollingWheels: [], wheelNodes: [],
    kinematics: null, beaconMats: []
};
const towWorldRoot = new THREE.Group(), towWorldSusp = new THREE.Group();
towWorldRoot.name = 'Tow_World_Root'; towWorldSusp.name = 'Tow_World_Susp';
towWorldRoot.add(towWorldSusp);
towWorldRoot.visible = false;

const TowTruck = (() => {
    const { ease, mix } = Crew, V = (x, y, z) => new THREE.Vector3(x, y, z);
    const TOTAL = 3;
    // Kaldirima cikmis arabalar: x, z, yon, trafik arabalarindan alinan kasa turu, ariza (dortluleri yanar)
    const SPOTS = [
        { x: 53.35, z: -30, h: 0.05, van: 0, broken: true },
        { x: -101.35, z: 14, h: 0.05, van: 1, broken: true },
        { x: 90.65, z: 66, h: Math.PI - 0.04, van: 2, broken: false }
    ];
    const PAD = { x: DEPOT_POS.x + 12.3, z: DEPOT_POS.z - 14.2, w: 6.6, d: 3.0 };       // teslim alani (araba dogu-bati durur)
    // Yatak olculeri blender/build_tow_truck.py ile ayni (arac ekseninde metre)
    const B = Object.freeze({
        tilt: 17 * Math.PI / 180, slide: 2.73, bedZ: 3.94,       // yatagin egimi, kaymasi, tilt cercevesindeki yeri
        tail: -4.84,                                             // yatagin arka kenari (yatak ekseni)
        winch: V(0, 0.09, -0.24), hook: V(0, 0.09, -0.56),       // vinc agzi ve kancanin park yeri (yatak ekseni)
        nose: -0.95,                                             // cekilen arabanin on tamponunun duracagi yer (yatak ekseni)
        near: -7.60                                              // araba burnunun olmasi gereken yer (arac ekseni)
    });
    const cars = [];
    let n = null, man = null, cab = null, job = null, cargo = null, manSource = null, ring = null, pad = null, haz = null;
    const _v = V(), _v2 = V(), _g = V(), _q = new THREE.Quaternion(), BACK = V(0, 0, -1);
    const st = msg => { const el = document.getElementById('status-msg'); if (el) el.textContent = msg; };

    // ---------------------------------------------------------------- Kurulum
    function init(loader) {
        scene.add(towWorldRoot);
        buildWorld();
        ExtraVehicles.loadTruck(loader, 'tow', 'assets/tow/tow_truck.glb?m=1', blenderTow, towWorldRoot, towWorldSusp, 'Tow_Root', model => {
            const g = s => model.getObjectByName('Tow_' + s);
            n = { tilt: g('Tilt'), bed: g('Bed'), cyl: g('Cyl'), rod: g('Rod'), cable: g('Cable'), hook: g('Hook') };
            blenderTow.beaconMats.forEach(m => { m.emissiveIntensity = 0; });
            cab = Crew.makeCab(blenderTow, towWorldSusp, model);
            seatMan(); setBed(0, 0); parkHook();
        });
    }
    function setWorkerModel(src) { manSource = src; seatMan(); }
    function seatMan() {
        if (!manSource || !cab) return;
        if (!man) man = cloneWorkerRig(manSource, 6);
        Crew.sit(man, cab);
    }
    function buildWorld() {
        haz = new THREE.MeshBasicMaterial({ color: 0x3a1d05 });
        const lamp = new THREE.BoxGeometry(0.16, 0.12, 0.05);
        SPOTS.forEach((s, id) => {
            // Trafikteki bir arabanin kopyasi: ayni geometri ve malzeme, ek bellek yok
            const src = trafficVehicles[[2, 5, 3][s.van]] || trafficVehicles[id], g = src.group.clone(true), len = src.halfLen * 2;
            g.name = 'Tow_Car';
            if (s.broken) [-1, 1].forEach(e => [-1, 1].forEach(sx => { const l = new THREE.Mesh(lamp, haz); l.position.set(sx * 0.80, 0.66, e * (len / 2 + 0.03)); g.add(l); }));
            scene.add(g);
            const c = { id, group: g, shade: g.children.find(m => m.renderOrder === 6), len, axle: len * 0.30, half: 0.80, broken: s.broken, home: s, state: 'yolda', collider: addAABBCollider(s.x, s.z, 1.9, 1.9, 1.6, false, true) };
            c.collider.kind = 'towcar';
            cars.push(c);
            toHome(c);
        });
        const ringG = new THREE.PlaneGeometry(2.0, 0.34); ringG.rotateX(-Math.PI / 2);
        const arrow = new THREE.BufferGeometry();
        arrow.setAttribute('position', new THREE.Float32BufferAttribute([-0.42, 0, -0.30, 0.42, 0, -0.30, 0, 0, -0.95], 3));
        arrow.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0], 3)); arrow.setIndex([0, 1, 2]);
        ring = new THREE.Mesh(_mergeLocalGeos([ringG, arrow]), new THREE.MeshBasicMaterial({ color: 0xef4444, toneMapped: false, transparent: true, opacity: 0.92, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -6 }));
        ring.renderOrder = 7; ring.visible = false; scene.add(ring);
        pad = new THREE.Mesh(new THREE.PlaneGeometry(PAD.w, PAD.d), new THREE.MeshStandardMaterial({ map: padTex(), transparent: true, depthWrite: false, roughness: 0.85, polygonOffset: true, polygonOffsetFactor: -4 }));
        pad.rotation.set(-Math.PI / 2, 0, Math.PI); pad.position.set(PAD.x, 0.292, PAD.z); pad.receiveShadow = true; pad.renderOrder = 3;
        pad.name = 'Tow_Pad'; scene.add(pad);
    }
    function padTex() {
        const c = document.createElement('canvas'); c.width = 660; c.height = 300;
        const x = c.getContext('2d');
        x.fillStyle = 'rgba(30,58,138,0.55)'; x.fillRect(0, 0, 660, 300);
        x.strokeStyle = '#facc15'; x.lineWidth = 12; x.setLineDash([46, 22]); x.strokeRect(12, 12, 636, 276);
        x.fillStyle = '#ffffff'; x.textAlign = 'center'; x.textBaseline = 'middle';
        x.font = 'bold 74px Arial, sans-serif'; x.fillText('ÇEKİLEN', 330, 108); x.fillText('ARAÇLAR', 330, 194);
        const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.anisotropy = 8;
        return t;
    }
    // Arabayi zemine oturtur: dort tekerin altindaki yukseklikten egim ve yatma cikar
    function ground(c, x, z, h) {
        const f = [Math.sin(h), Math.cos(h)], s = [Math.cos(h), -Math.sin(h)];
        const y = (a, b) => walkGroundY(x + f[0] * a + s[0] * b, z + f[1] * a + s[1] * b);
        const fl = y(c.axle, c.half), fr = y(c.axle, -c.half), rl = y(-c.axle, c.half), rr = y(-c.axle, -c.half);
        c.group.position.set(x, (fl + fr + rl + rr) / 4, z);
        c.group.rotation.set(-Math.atan2((fl + fr - rl - rr) / 2, c.axle * 2), h, Math.atan2((fl + rl - fr - rr) / 2, c.half * 2), 'YXZ');
    }
    function box(c, on) {
        const h = c.group.rotation.y, a = Math.abs(Math.sin(h)), b = Math.abs(Math.cos(h));
        Object.assign(c.collider, { cx: c.group.position.x, cz: c.group.position.z, hx: a * c.len / 2 + b * 0.92, hz: b * c.len / 2 + a * 0.92, active: on });
    }
    function toHome(c) {
        if (c.group.parent !== scene) scene.add(c.group);
        c.state = 'yolda';
        ground(c, c.home.x, c.home.z, c.home.h);
        box(c, false);
    }

    // ---------------------------------------------------------------- Yatak, kanca, halat
    const bed = { tilt: 0, slide: 0 };
    function setBed(tilt, slide) {
        bed.tilt = tilt; bed.slide = slide;
        if (!n) return;
        const a = B.tilt * tilt;
        n.tilt.rotation.x = -a;
        n.bed.position.z = B.bedZ - B.slide * slide;
        // silindir: sasideki uc (0.70, -0.25), cercevedeki uc mafsaldan 1.8 m ileride
        const turn = Math.atan2(1 + 1.8 * Math.sin(a) - 0.70, -2.70 + 1.8 * Math.cos(a) + 0.25) - Math.atan2(0.30, -0.65);
        n.cyl.rotation.x = -turn;
        n.rod.rotation.x = a - turn;
        n.tilt.updateMatrixWorld(true);
    }
    // Yatak once geriye kayar, sonra yatar; toplanirken tersi. u: 0 toplu, 1 yerde
    const bedAt = u => setBed(ease((u - 0.30) / 0.70), ease(u / 0.72));
    function setHook(p) {                                                       // p: yatak ekseninde kanca yeri; halat vincten kancaya uzanir
        n.hook.position.copy(p);
        const d = _v.copy(p).sub(B.winch), len = Math.max(0.05, d.length());
        n.cable.quaternion.setFromUnitVectors(BACK, d.normalize());
        n.hook.quaternion.copy(n.cable.quaternion);
        n.cable.scale.z = len;
    }
    const parkHook = () => setHook(B.hook);
    const hookWorld = p => setHook(n.bed.worldToLocal(_v2.copy(p)));
    // Arac ekseninde z noktasindaki yuzey yuksekligi: yatagin ustu ya da yer
    const _t0 = V(), _t1 = V();
    function surface(x, z) {
        const T = towWorldSusp.worldToLocal(n.bed.localToWorld(_t0.set(0, 0, B.tail))), H = towWorldSusp.worldToLocal(n.bed.localToWorld(_t1.set(0, 0, 0)));
        const g = towWorldSusp.worldToLocal(Crew.W(x, z, 0, _v)).y;
        return z < T.z ? g : Math.max(g, T.y + (H.y - T.y) * (z - T.z) / (H.z - T.z));
    }

    // Cekilen arabanin yolu, arac ekseninde: s = 0 yerdeki hali, 1 yataktaki hali
    function planCar(c) {
        const l = worldToTruckLocalXZ(c.group.position), rel = lerpAngle(0, c.group.rotation.y - vehicle.heading, 1), flip = Math.abs(rel) > Math.PI / 2;
        return { x0: l.x, z0: l.z, r0: flip ? lerpAngle(0, rel - Math.PI, 1) : rel, flip };
    }
    const nearZ = c => B.nose - c.len / 2;                                      // yatak ekseninde arabanin ortasi
    function poseCar(c, k, s) {
        const end = towWorldSusp.worldToLocal(n.bed.localToWorld(_v.set(0, 0, nearZ(c)))).z, z = mix(k.z0, end, s);
        const u = ease((z - k.z0) / 1.9), x = k.x0 * (1 - u), r = k.r0 * (1 - u), g = c.group;
        const y = (a, b) => surface(x + b, z + a), fl = y(c.axle, c.half), fr = y(c.axle, -c.half), rl = y(-c.axle, c.half), rr = y(-c.axle, -c.half);      // dort tekerin altindaki yuzey
        const w = [(fl + fr + rl + rr) / 4, Math.atan2((fl + fr - rl - rr) / 2, c.axle * 2), Math.atan2((fl + rl - fr - rr) / 2, c.half * 2)], q = k.q ? Math.min(1, Crew.dt * 14) : 1;
        k.q = k.q ? k.q.map((v, i) => mix(v, w[i], q)) : w;                     // kaldirimdan inerken ve rampaya cikarken yumusak gecis
        towWorldSusp.localToWorld(g.position.set(x, k.q[0], z));
        const f = k.flip ? -1 : 1;
        g.rotation.set(-k.q[1] * f, vehicle.heading + r + (k.flip ? Math.PI : 0), k.q[2] * f, 'YXZ');
    }
    // Arabanin cekiciye bakan ucundaki cekme halkasi (dunya)
    const eye = (c, k, out) => { c.group.updateMatrixWorld(true); return c.group.localToWorld(out.set(0, 0.42, (k.flip ? -1 : 1) * (c.len / 2 + 0.10))); };

    // ---------------------------------------------------------------- Hizalama
    // Yanasma: { car, dx: yana (+ sol), dz: ileri (+) / geri (-) gidilecek yol, ok }
    function aim(max) {
        if (cargo || !n) return null;
        let best = null, bd = max;
        cars.forEach(c => { const d = Math.hypot(c.group.position.x - vehicle.pos.x, c.group.position.z - vehicle.pos.z); if (c.state === 'yolda' && d < bd) { bd = d; best = c; } });
        if (!best) return null;
        const k = planCar(best), near = k.z0 + best.len / 2, side = k.x0 + Math.sin(k.r0) * best.len / 2;       // arabanin cekiciye bakan ucu
        return { car: best, d: bd, dx: side, dz: near - B.near, angle: k.r0, behind: k.z0 > 0,
            ok: k.z0 < 0 && Math.abs(side) < 0.95 && near > B.near - 0.95 && near < B.near + 0.75 && Math.abs(k.r0) < 0.30 };
    }
    // Teslim alani: araba nereye inecek
    const DROP = 0.35;
    function dropAim() {
        if (!cargo) return null;
        const d = Math.hypot(vehicle.pos.x - PAD.x, vehicle.pos.z - PAD.z);
        if (d > 20) return null;
        const c = truckLocalToWorldXZ(0, B.near - DROP - cargo.len / 2), l = worldToTruckLocalXZ({ x: PAD.x, z: PAD.z });
        const ang = lerpAngle(0, vehicle.heading + Math.PI / 2, 1), dz = l.z - (B.near - DROP - cargo.len / 2);
        return { d, dx: l.x, dz, angle: ang, behind: l.z > 0 || Math.abs(ang) > 0.9, ok: Math.abs(c.x - PAD.x) < 1.3 && Math.abs(c.z - PAD.z) < 0.85 && Math.abs(ang) < 0.40 };
    }
    function hint(a) {
        const p = [];
        if (Math.abs(a.dz) > 0.5) p.push(Math.abs(a.dz).toFixed(1) + ' m ' + (a.dz > 0 ? 'İLERİ' : 'GERİ'));
        if (Math.abs(a.dx) > 0.5) p.push(Math.abs(a.dx).toFixed(1) + ' m ' + (a.dx > 0 ? 'SOLA' : 'SAĞA'));
        return p.join(' • ') || 'ARACI DÜZ TUT';
    }

    // ---------------------------------------------------------------- Senaryo
    const both = function* (a, b) { let x = false, y = false; while (!x || !y) { if (!x) x = !!a.next().done; if (!y) y = !!b.next().done; yield; } };
    function* wait(t) { for (let s = 0; s < t; s += Crew.dt) yield; }
    function* moveBed(down, dur) {
        audio.playHydraulic(1.6, down ? 150 : 110, down ? 105 : 175);
        for (let t = 0; t < dur; t += Crew.dt) {
            const u = t / dur;
            bedAt(down ? u : 1 - u);
            if (job.hookRides) setHook(_g.lerpVectors(job.h0, job.h1, down ? u : 1 - u));
            yield;
        }
        bedAt(down ? 1 : 0);
        if (job.hookRides) setHook(down ? job.h1 : job.h0);
    }
    // Comelip kancaya uzanir; elde: kanca elin ucunda
    function bend(a, target) {
        const w = man, k = Math.min(1, Crew.dt * 14);
        w.pelvis.position.y = _lerpVal(w.pelvis.position.y, w.pelvisBaseY - 0.015 - 0.34 * a, k);
        _lerpRot(w.pelvis, 0.18 * a, 0, 0, k); _lerpRot(w.torsoGroup, 0.05 + 0.66 * a, 0, 0, k); _lerpRot(w.headGroup, -0.04 - 0.26 * a, 0, 0, k);
        Crew.stand(w, { stagger: 0.12, wide: 0.13, slack: 0.12 });
        if (target) { Crew.grip(w, w.rightArm, target, k); if (a > 0.5) Crew.grip(w, w.leftArm, _g.copy(target).setY(target.y + 0.05), k); }
    }
    const handPos = out => { const g = man.group, h = g.rotation.y; return out.set(g.position.x + Math.cos(h) * 0.27 + Math.sin(h) * 0.10, g.position.y + 0.80, g.position.z - Math.sin(h) * 0.27 + Math.cos(h) * 0.10); };
    const _h = V(), _e = V();
    const carry = () => { handPos(_h); hookWorld(_h); Crew.grip(man, man.rightArm, _h); };
    const bearing = p => Math.atan2(p.x - man.group.position.x, p.z - man.group.position.z);
    const beside = c => { const z = B.near - 0.02, e = worldToTruckLocalXZ(eye(c, job.k, _e)); return [e.x - 0.62, Math.max(z, e.z) + 0.30]; };
    // Kancayi yataktan alir, arabaya takar
    function* hookOn() {
        const c = job.car, w = man;
        n.hook.getWorldPosition(_e);
        const l = worldToTruckLocalXZ(_e);
        yield* Crew.walk(w, [[-1.80, 0.4], [-1.80, -4.6], [l.x - 0.72, l.z - 0.55]], Crew.WALK);
        while (!job.bedDown) { Crew.idle(w, job.t); yield; }
        n.hook.getWorldPosition(_e);
        for (let t = 0; t < 0.45; t += Crew.dt) { Crew.turnTo(w, bearing(_e), 9); bend(ease(t / 0.4), _e); yield; }
        if (audio.playMetalLatch) audio.playMetalLatch();
        const p0 = _e.clone();
        for (let t = 0; t < 0.35; t += Crew.dt) { bend(1 - ease(t / 0.35)); handPos(_h); _h.lerpVectors(p0, _h.clone(), ease(t / 0.35)); hookWorld(_h); Crew.grip(w, w.rightArm, _h); yield; }
        yield* Crew.walk(w, [beside(c)], 2.0, carry);
        eye(c, job.k, _e);
        const h1 = _e.clone();
        for (let t = 0; t < 0.75; t += Crew.dt) {
            Crew.turnTo(w, bearing(h1), 10); bend(ease(t / 0.4));
            handPos(_h); _h.lerp(h1, ease((t - 0.15) / 0.45)); hookWorld(_h); Crew.grip(w, w.rightArm, _h);
            yield;
        }
        if (audio.playMetalLatch) audio.playMetalLatch();
        job.tied = true;
        for (let t = 0; t < 0.25; t += Crew.dt) { bend(1 - ease(t / 0.25)); yield; }
    }
    function* hookOff() {
        const c = job.car, w = man;
        yield* Crew.walk(w, [[-1.80, 0.4], [-1.80, -5.4]], Crew.WALK);
        while (!job.carDown) { Crew.turnTo(w, bearing(c.group.position), 5); Crew.idle(w, job.t); yield; }
        yield* Crew.walk(w, [beside(c)], 2.2);
        const h1 = eye(c, job.k, V());
        for (let t = 0; t < 0.6; t += Crew.dt) { Crew.turnTo(w, bearing(h1), 10); bend(ease(t / 0.4), h1); yield; }
        if (audio.playMetalLatch) audio.playMetalLatch();
        job.tied = false;
        job.h1 = n.bed.worldToLocal(h1.clone());
        for (let t = 0; t < 0.25; t += Crew.dt) { bend(1 - ease(t / 0.25)); yield; }
    }
    function* goHome() {
        yield* Crew.walk(man, [[-1.85, -5.6], [-1.85, 0.2], [-2.10, 2.4]], Crew.WALK);
        yield* Crew.enterCab(man, cab);
    }
    function* winch(from, to, dur) {
        job.winch = true;
        for (let t = 0; t < dur; t += Crew.dt) {
            const u = t / dur, v = u < 0.12 ? u * u / 0.24 : u > 0.88 ? 0.88 - (1 - u) * (1 - u) / 0.24 : u - 0.06;    // yumusak kalkis ve durus
            poseCar(job.car, job.k, mix(from, to, v / 0.88));
            yield;
        }
        poseCar(job.car, job.k, to);
        job.winch = false;
    }
    const tieHook = () => { if (job && job.tied) hookWorld(eye(job.car, job.k, _e)); };

    function* loadScript() {
        const c = job.car;
        job.h0 = B.hook.clone(); job.h1 = V(0, 0.09, B.tail + 0.22); job.hookRides = true;
        yield* both((function* () { yield* wait(0.6); yield* moveBed(true, 3.2); job.bedDown = true; job.hookRides = false; })(),
            (function* () { yield* Crew.exitCab(man, cab); yield* hookOn(); })());
        st('🪝 Vinç arabayı yatağa çekiyor...');
        yield* both(goHome(), (function* () {
            yield* wait(0.5);
            yield* winch(0, 1, 5.0);
            n.bed.attach(c.group);
            c.state = 'yuklu'; cargo = c;
            st('🚚 Yatak toplanıyor...');
            yield* moveBed(false, 3.0);
        })());
    }
    function* dropScript() {
        const c = job.car;
        yield* both((function* () {
            yield* wait(0.3);
            yield* moveBed(true, 3.0);
            scene.attach(c.group);
            st('🪝 Araba yavaşça indiriliyor...');
            // Yatagin ucundan duz geriye iner
            const flip = Math.abs(lerpAngle(0, c.group.rotation.y - vehicle.heading, 1)) > Math.PI / 2;
            job.k = { x0: 0, z0: B.near - DROP - c.len / 2, r0: 0, flip };
            yield* winch(1, 0, 4.4);
            job.carDown = true;
        })(), (function* () { yield* Crew.exitCab(man, cab); yield* hookOff(); })());
        c.state = 'teslim'; cargo = null;
        yield* both(goHome(), (function* () {
            yield* wait(0.4);
            job.h0 = B.hook.clone(); job.hookRides = true;
            yield* moveBed(false, 3.2);
        })());
    }
    function start(car, script) {
        vehicle.speed = 0;
        job = { car, t: 0, k: car.state === 'yuklu' ? { flip: car.flip } : planCar(car), tied: car.state === 'yuklu', kind: car.state === 'yuklu' ? 'indir' : 'cek' };
        car.flip = job.k.flip;
        car.collider.active = false;
        job.script = script();
        state.isAnimating = true;
        state.hazardsOn = true;
    }
    function trigger() {
        if (job || !n || !man) return false;
        if (cargo) {
            const d = dropAim();
            if (!d) { showRadioToast('🚚 Arabayı belediye otoparkının kuzeydoğu köşesindeki mavi alana götürün.'); return true; }
            if (!d.ok) { showRadioToast('🎯 Mavi alana geri yanaşın: ' + hint(d)); return true; }
            start(cargo, dropScript);
            st('🚚 Yatak iniyor, görevli araçtan iniyor...');
            return true;
        }
        const a = aim(16);
        if (!a) return false;
        if (!a.ok) { showRadioToast('🎯 Arabaya geri geri yanaşın: ' + (a.behind ? 'arabayı geçip arkanızı dönün' : hint(a))); return true; }
        start(a.car, loadScript);
        st('🚚 Yatak iniyor, görevli araçtan iniyor...');
        return true;
    }

    const _frustum = new THREE.Frustum(), _proj = new THREE.Matrix4(), _ball = new THREE.Sphere(V(), 3);
    function update(dt, elapsed) {
        const active = state.activeVehicle === 'tow';
        cars.forEach(c => {
            c.group.visible = c.state === 'yuklu' || active && c.state === 'yolda' || c.state === 'teslim';
            if (c.shade) c.shade.visible = c.state !== 'yuklu' && (!job || job.car !== c);      // yerdeki golge yatakta tasinmaz
            if (c.state !== 'yuklu' && (!job || job.car !== c)) c.collider.active = c.group.visible;
            if (c.state === 'teslim' && !job) {                                 // teslim edilen araba: cekici uzaklasinca ve ekranda degilken kaldirilir
                c.group.getWorldPosition(_ball.center);
                const away = _ball.center.distanceTo(vehicle.pos) > 32;
                if (away && !_frustum.setFromProjectionMatrix(_proj.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)).intersectsSphere(_ball)) { c.state = 'bitti'; c.collider.active = false; }
            }
        });
        haz.color.setHex(Math.floor(elapsed * 2.8) % 2 ? 0xff9a1a : 0x4a2608);
        pad.visible = true;
        ring.visible = false;
        if (!active) { audio.updateWinch(false); return; }
        if (!job) {
            if (man && cab) Crew.seated(man, elapsed, Math.min(1, dt * 6));
            const a = cargo ? dropAim() : aim(18);
            if (a && !(a.behind && !cargo)) {                                   // isaret: araba burnunun gelecegi yer
                const p = truckLocalToWorldXZ(0, cargo ? B.near - DROP : B.near);
                ring.position.set(p.x, walkGroundY(p.x, p.z) + 0.09, p.z);
                ring.rotation.y = vehicle.heading;
                ring.material.color.setHex(a.ok ? 0x12d14e : 0xf01818);
                ring.visible = true;
            }
            return;
        }
        Crew.dt = Math.min(0.05, dt) * Crew.PACE;
        job.t += Crew.dt;
        towWorldRoot.updateMatrixWorld(true);
        const done = job.script.next().done;
        tieHook();
        audio.updateWinch(!!job.winch);
        if (!done) return;
        const c = job.car, loaded = job.kind === 'cek';
        setBed(0, 0);
        job = null;
        if (loaded) hookWorld(eye(c, { flip: c.flip }, _e));
        else { parkHook(); box(c, true); state.carsTowed = cars.filter(q => q.state === 'teslim' || q.state === 'bitti').length; }
        seatMan();
        state.isAnimating = false;
        state.hazardsOn = false;
        showRadioToast(loaded ? '🚚 Araba yüklendi. Belediye otoparkına götürün.' : `🅿️ Araba teslim edildi! (${state.carsTowed}/${TOTAL})`, true);
        updateMissionUI();
    }
    function reset() {
        job = null; cargo = null;
        cars.forEach(toHome);
        setBed(0, 0);
        if (n) parkHook();
        seatMan();
        state.carsTowed = 0;
        audio.updateWinch(false);
    }

    // ---------------------------------------------------------------- Is kamerasi (js/camera-ui.js _updateJobCamera)
    const view = { look: V(), framed: V(), points: [], yaws: [], dist: 10, pitch: 0.3, phase: '' };
    const spot = (x, z, y) => { const s = truckLocalToWorldXZ(x, z); s.y = vehicle.pos.y + y; return s; };
    function getJobView() {
        if (!job || !man) return null;
        const first = view.job !== job, H = vehicle.heading;
        man.group.getWorldPosition(_v2).setY(vehicle.pos.y + 1.2);
        const at = worldToTruckLocalXZ(_v2), door = !job.winch && !job.tied !== (job.kind === 'indir') && at.z > (view.phase === 'kapi' ? -1.2 : 0.4), phase = door ? 'kapi' : 'is';
        view.job = job;
        if (first || phase !== view.phase) {
            view.phase = phase;
            const R = H + Math.PI + 0.85;
            view.framed.copy(door ? spot(-1.2, 1.2, 1.6) : spot(0, -5.2, 1.1));
            view.points = door ? [spot(-1.9, 2.4, 1.2), spot(-1.8, 0.2, 1.2)] : [spot(-1.2, -7.0, 1.0), spot(0, -3.4, 1.6), spot(0, -9.2, 1.0)];
            view.yaws = door ? [[R, 0], [R + 0.5, 0.1]] : [[H + Math.PI + 1.05, 0], [H + Math.PI - 1.05, 0.5]];
            view.far = door ? 8.6 : 10.6; view.pitch = door ? 0.22 : 0.30;
        }
        if (first) view.dist = view.far;
        view.dist = _lerpVal(view.dist, view.far * (view.near || 1), Crew.dt * 1.5);
        view.look.copy(view.framed);
        if (door) view.look.lerp(_v2, 0.5);
        else { job.car.group.getWorldPosition(_v2).setY(vehicle.pos.y + 1.1); view.look.lerp(_v2, 0.35); }
        return view;
    }

    // ---------------------------------------------------------------- Arayuz
    const count = () => state.carsTowed || 0, waiting = () => cars.filter(c => c.state === 'yolda');
    function getAction(stopped) {
        const a = { dock: 'tow', label: cargo ? 'İNDİR' : 'ÇEK', tone: '', icon: 'aim', text: '', key: false };
        if (job) return a;
        const t = cargo ? dropAim() : aim(16);
        if (!t) return a;
        if (t.ok) return Object.assign(a, { tone: 'green', icon: 'tow', text: !stopped ? 'TAM YERİNDESİN: DUR' : cargo ? 'ARABAYI İNDİR' : 'ARABAYI ÇEK', key: stopped });
        return Object.assign(a, { tone: 'amber', text: t.behind ? (cargo ? 'ARKANI MAVİ ALANA DÖN' : 'ARABAYI GEÇ, GERİ YANAŞ') : (cargo ? 'MAVİ ALANA GERİ YANAŞ: ' : 'ARABAYA GERİ YANAŞ: ') + hint(t) });
    }
    const mission = () => ({
        label: 'ARAÇ ÇEKME', counter: `${count()} / ${TOTAL} Araba`, short: `${count()} / ${TOTAL}`, icon: '🚚', part: count() / TOTAL,
        status: cargo ? `🅿️ Araba yüklü. Belediye otoparkının kuzeydoğu köşesindeki mavi alana geri yanaşıp ${actionKey()} ile indirin.`
            : count() >= TOTAL ? '✨ Bütün arabalar çekildi! Yollar açık.' : `🚚 Yolda kalan arabayı geçip geri yanaşın. Arkadaki işaret yeşil olunca durup ${actionKey()} ile çekin.`
    });
    function waypoint() {
        if (cargo) return { pos: V(PAD.x, 0, PAD.z), isLandfill: false, icon: '🅿️' };
        let best = null, bd = Infinity;
        waiting().forEach(c => { const d = c.group.position.distanceTo(vehicle.pos); if (d < bd) { bd = d; best = c; } });
        return best ? { pos: best.group.position, isLandfill: false, icon: '🚗' } : null;
    }
    return {
        init, update, reset, trigger, getJobView, getAction, mission, waypoint, setWorkerModel, aim, dropAim, cars, PAD,
        mapPoints: () => cargo ? [[PAD.x, PAD.z, '#3b82f6']] : waiting().map(c => [c.group.position.x, c.group.position.z, '#f97316']),
        needsRear: () => !!job || !!aim(13),
        get outside() { return job && man && man.group.parent === scene ? man.group : null; },
        get job() { return job; }, get cargo() { return cargo; }, get man() { return man; }
    };
})();
