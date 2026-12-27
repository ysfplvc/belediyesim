/**
 * ============================================================
 * 6E. ASFALT EKİBİ: çukur yamama işinin canlandırması
 *     Yanındaki görevli kapıyı açıp iner > tırmığı alır, işaret verir > oluk sıcak asfaltı döker > tırmıkla yayar >
 *     dolaptan plakalı kompaktörü indirir, ipini çekip çalıştırır, üstünden geçer > yerine koyar > kabine biner, kapıyı kapatır.
 *     Yürüyüş, tırmanma ve kapı hareketleri js/crew.js'de.
 *     Tüm konumlar kamyon ekseninde (metre): +x sol, +z ön. Kamyon iş boyunca durur.
 * ============================================================
 */
const RoadCrew = (function () {
    const POUR_Z = -4.42, TOL = 0.50;                      // olugun dokum noktasi, izin verilen sapma
    const CHUTE_UP = 1.50, CHUTE_DOWN = -0.47, DOOR_OPEN = -1.70;
    const HANDLE_FOLD = 2.09;
    let member = null, tools = null, cab = null, job = null, DT = 0;
    const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3(), _q = new THREE.Quaternion(), _m = new THREE.Matrix4();
    const { ease, mix, W } = Crew;

    // ---------------------------------------------------------------- Kurulum
    function setSource(src) {
        member = cloneWorkerRig(src, 3);
        member.group.name = 'Road_Crew_Member';
        sitDown();
    }
    function bindTruck(root) {
        const n = s => root.getObjectByName(s);
        const comp = n('Tool_Compactor'), rake = n('Tool_Rake');
        if (!comp || !rake) return;
        tools = { chute: n('Asphalt_Chute'), door: n('Asphalt_Door'), comp, handle: n('Tool_Compactor_Handle'), rake };
        tools.home = [comp, rake].map(o => ({ o, parent: o.parent, pos: o.position.clone(), quat: o.quaternion.clone(), scale: o.scale.clone() }));
        foldChute(0); foldHandle(0); tools.door.rotation.set(0, 0, 0);
        cab = Crew.makeCab(blenderAsphalt, asphaltWorldSusp, root);
        sitDown();
    }
    const foldChute = u => { tools.chute.rotation.set(mix(CHUTE_UP, CHUTE_DOWN, u), 0, 0); };
    const foldHandle = u => { tools.handle.rotation.set(HANDLE_FOLD * (1 - u), 0, 0); tools.handle.scale.set(1, mix(0.7, 1, u), mix(0.7, 1, u)); };

    function sitDown() { if (member && cab) Crew.sit(member, cab); }

    // ---------------------------------------------------------------- Yama agi: dokulen yigin > tirmiklanmis tabaka > sikistirilmis yuzey
    const RINGS = 9, SEG = 30, HA = 0.98, HB = 0.74, TILT = 0.18;
    let patch = null, stream = null, lamp = null;
    function buildPatch() {
        const pos = [], col = [], idx = [], vs = [];
        const add = (rho, phi) => {
            const wob = 1 + 0.05 * Math.sin(phi * 3 + 0.7) + 0.035 * Math.sin(phi * 7 + 2.1);
            const a = rho * Math.cos(phi) * HA * wob, b = rho * Math.sin(phi) * HB * wob;
            vs.push({ x: a * Math.cos(TILT) - b * Math.sin(TILT), z: a * Math.sin(TILT) + b * Math.cos(TILT), rho, n: Math.random() - 0.5, r: 0, c: 0 });
            pos.push(0, 0, 0); col.push(0, 0, 0);
        };
        add(0, 0);
        for (let i = 1; i <= RINGS; i++) for (let j = 0; j < SEG; j++) add(i / RINGS, j / SEG * Math.PI * 2);
        const at = (i, j) => i === 0 ? 0 : 1 + (i - 1) * SEG + j % SEG;
        for (let j = 0; j < SEG; j++) idx.push(0, at(1, j + 1), at(1, j));
        for (let i = 1; i < RINGS; i++) for (let j = 0; j < SEG; j++) idx.push(at(i, j), at(i, j + 1), at(i + 1, j), at(i, j + 1), at(i + 1, j + 1), at(i + 1, j));
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
        g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.slice(), 3));
        g.setIndex(idx);
        const mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.94, metalness: 0, polygonOffset: true, polygonOffsetFactor: -8 }));
        mesh.receiveShadow = true; mesh.castShadow = true; mesh.visible = false; mesh.frustumCulled = false;
        scene.add(mesh);
        patch = { mesh, vs, grow: 0 };

        stream = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.042, 0), new THREE.MeshStandardMaterial({ color: 0x0b0c0e, roughness: 0.95 }), 48);
        stream.frustumCulled = false; stream.visible = false;
        stream.userData.seeds = Array.from({ length: 48 }, () => [Math.random(), Math.random() - 0.5, Math.random() - 0.5, 0.6 + Math.random() * 0.8]);
        scene.add(stream);
    }
    // off: dokum noktasinin cukur merkezine gore dunya farki
    function shapePatch(off) {
        const p = patch.mesh.geometry.attributes.position, c = patch.mesh.geometry.attributes.color, R = patch.rot;
        const cs = Math.cos(R), sn = Math.sin(R), g = patch.grow;
        let sum = 0; patch.vs.forEach(v => { sum += v.r; });
        const spread = Math.min(1, sum / patch.vs.length * 1.25), sc = mix(mix(0.25, 0.62, Math.sqrt(g)), 1, ease(spread)), keep = 1 - ease(spread);
        patch.vs.forEach((v, i) => {
            const pile = 0.27 * g * Math.exp(-v.rho * v.rho * 3.0) * (1 - Math.pow(v.rho, 6)) + v.n * 0.030 * g * (1 - v.rho);
            const raked = 0.062 * (1 - Math.pow(v.rho, 7)) + v.n * 0.016 * (1 - v.rho * v.rho);
            const flat = 0.016 * (1 - Math.pow(v.rho, 9)) + v.n * 0.003 * (1 - v.rho);
            p.setXYZ(i, (v.x * cs + v.z * sn) * sc + off.x * keep, mix(mix(pile, raked, v.r), flat, v.c), (-v.x * sn + v.z * cs) * sc + off.z * keep);
            const k = mix(0.017, 0.042, v.c) * (1 + v.n * mix(0.9, 0.25, v.c));
            c.setXYZ(i, k, k * 1.08, k * 1.24);
        });
        p.needsUpdate = c.needsUpdate = true;
        patch.mesh.geometry.computeVertexNormals();
    }
    // (wx, wz) cevresindeki tepeleri 'r' (tirmik) ya da 'c' (kompaktor) durumuna yaklastirir
    function brush(key, wx, wz, radius, rate) {
        const o = patch.mesh.position, cs = Math.cos(patch.rot), sn = Math.sin(patch.rot);
        patch.vs.forEach(v => {
            const d = Math.hypot(o.x + v.x * cs + v.z * sn - wx, o.z - v.x * sn + v.z * cs - wz);
            v[key] = Math.min(1, v[key] + rate * DT * Math.max(0, 1.4 - d / radius));
        });
    }
    function steam(k) {
        if (Math.random() > DT * 9 * k) return;
        const op = [0.20, 0.15, 0.07][state.timeOfDay || 0], p = makePuffSprite(0xe8edf2, op), o = patch.mesh.position;
        p.position.set(o.x + rnd01(1.2), o.y + 0.18, o.z + rnd01(0.9));
        p.scale.setScalar(0.45); scene.add(p);
        dustPuffs.push({ mesh: p, life: 0, baseSize: 0.45, baseOpacity: op });
    }
    function updateStream(on, t) {
        stream.visible = on;
        if (!on) return;
        const lip = -(3.60 + 0.86 * Math.cos(CHUTE_DOWN)), top = 0.66 + 0.20 * Math.sin(-CHUTE_DOWN);
        stream.userData.seeds.forEach(([s, a, b, sc], i) => {
            const u = (t * 1.25 + s) % 1, k = u / 0.62;
            let x, y, z;
            if (k < 1) { const r = mix(-0.16, 0.86, k); x = a * 0.20; z = -(3.60 + r * Math.cos(CHUTE_DOWN)); y = 0.66 + r * Math.sin(CHUTE_DOWN) + 0.045 + (b + 0.5) * 0.03; }
            else { const f = (u - 0.62) / 0.38; x = a * 0.22; z = lip - 0.10 * f + b * 0.12; y = mix(0.30, 0.02, f * f); }
            if (y > top + 0.12) y = top;
            W(x, z, y, _v);
            _q.set(a, b, s, 1).normalize();
            stream.setMatrixAt(i, _m.compose(_v, _q, _v2.setScalar(sc)));
        });
        stream.instanceMatrix.needsUpdate = true;
    }

    // ---------------------------------------------------------------- Beden hareketleri
    const fwdOf = h => _v3.set(Math.sin(h), 0, Math.cos(h));
    const turnTo = (h, k) => Crew.turnTo(member, h, k);
    const grip = (arm, p, a = 1) => Crew.grip(member, arm, p, a);
    const st = msg => { const el = document.getElementById('status-msg'); if (el) el.textContent = msg; };

    // Diz kirip egilme: a = 0 dik, 1 comelmis; ayaklar yerinde kalir
    function crouch(a, reach) {
        const m = member, k = Math.min(1, DT * 14);
        m.pelvis.position.y = _lerpVal(m.pelvis.position.y, m.pelvisBaseY - 0.015 - 0.30 * a, k);
        _lerpRot(m.pelvis, 0.18 * a, 0, 0, k);
        _lerpRot(m.torsoGroup, 0.06 + 0.72 * a, 0, 0, k);
        _lerpRot(m.headGroup, -0.04 - 0.28 * a, 0, 0, k);
        Crew.stand(m, { stagger: 0.10, wide: 0.13, slack: 0.12 });
        if (reach) reach();
    }

    // ---- Tirmik: agiz konumu ve sap yonu verilir
    function placeTool(o, pos, up, side) {
        _v.copy(up).normalize(); _v2.copy(side).addScaledVector(_v, -side.dot(_v)).normalize();
        _m.makeBasis(_v2, _v, new THREE.Vector3().crossVectors(_v2, _v));
        o.quaternion.setFromRotationMatrix(_m); o.position.copy(pos);
    }
    const rk = { pos: new THREE.Vector3(), up: new THREE.Vector3(), side: new THREE.Vector3(), a: new THREE.Vector3(), b: new THREE.Vector3() };
    function carryRake() {                                   // sag elde, yatay, agzi onde
        const g = member.group, f = fwdOf(g.rotation.y).clone(), sx = f.z, sz = -f.x;      // sx,sz: gorevlinin +X yonu
        rk.a.set(g.position.x + sx * 0.31 + f.x * 0.06, g.position.y + 0.86, g.position.z + sz * 0.31 + f.z * 0.06);
        rk.up.set(-f.x, 0.10, -f.z); rk.side.set(sx, 0, sz);
        rk.pos.copy(rk.a).addScaledVector(rk.up, -0.72);
        placeTool(tools.rake, rk.pos, rk.up, rk.side);
        grip(member.rightArm, rk.a);
    }
    function* moveRake(from, target, dur, grab) {            // askidan ele / elden askiya yumusak gecis
        const p0 = tools.rake.position.clone(), q0 = tools.rake.quaternion.clone();
        for (let t = 0; t < dur; t += DT) {
            target();
            const u = ease(t / dur), p1 = tools.rake.position.clone(), q1 = tools.rake.quaternion.clone();
            tools.rake.position.copy(p0).lerp(p1, u); tools.rake.quaternion.copy(q0).slerp(q1, u);
            if (grab) grab(u);
            yield;
        }
        target();
    }
    // (x, z) kamyon ekseninde durus, h bakis yonu (kamyona gore). Ayaklar yere sabit; agirlik one arkaya gecer, arada yana kucuk adim atilir.
    // press: son duzeltme, kisa ve hafif vuruslar
    function* rakeAt(x, z, h, dur, press) {
        const H = vehicle.heading + h, g = member.group, f = fwdOf(H).clone(), sx = f.z, sz = -f.x, m = member, base = g.position.clone();
        const goal = W(x, z), rate = press ? 5.2 : 3.7, side = press ? 0.22 : 0.30;
        const pose = t => {
            const w = t * rate, c = Math.cos(w), back = Math.sin(w) < 0, reach = 0.5 - c * 0.5;          // 0: tirmik ayak ucunda, 1: ileride
            const d = (press ? 0.72 : 0.62) + reach * (press ? 0.42 : 0.66), seg = Math.sin(t * 1.25), lat = seg * side, k = Math.min(1, DT * 12);
            const bx = goal.x + sx * lat + f.x * (reach - 0.5) * 0.13, bz = goal.z + sz * lat + f.z * (reach - 0.5) * 0.13;
            const mv = Math.min(1, DT * 6, 1.8 * DT / Math.max(0.001, Math.hypot(bx - g.position.x, bz - g.position.z)));
            g.position.x += (bx - g.position.x) * mv; g.position.z += (bz - g.position.z) * mv;
            g.position.y = _lerpVal(g.position.y, walkGroundY(g.position.x, g.position.z), DT * 10);
            const px = g.position.x + sx * Math.sin(t * 2.3) * 0.10, pz = g.position.z + sz * Math.sin(t * 2.3) * 0.10;
            rk.pos.set(px + f.x * d, patch.mesh.position.y + (back ? 0.040 : 0.045 + Math.sin(w) * (press ? 0.10 : 0.07)), pz + f.z * d);
            const lean = (press ? 0.26 : 0.30) + reach * 0.26;
            m.pelvis.position.y = _lerpVal(m.pelvis.position.y, m.pelvisBaseY - 0.075 - (1 - reach) * 0.035, k);
            _lerpRot(m.pelvis, 0.06, 0.16, 0, k);
            _lerpRot(m.torsoGroup, lean, -0.10 + Math.sin(t * 2.3) * 0.10 - (reach - 0.5) * 0.22, 0, k);
            _lerpRot(m.headGroup, 0.06, 0.05, 0, k);
            Crew.stand(m, { stagger: 0.17, wide: 0.13, slack: 0.15 });
            // sap: ust el gogus onunde, alt el uzakta; cekerken eller geriye gelir
            rk.a.set(g.position.x + f.x * (0.20 + reach * 0.16) + sx * 0.06, g.position.y + 1.08 - reach * 0.05, g.position.z + f.z * (0.20 + reach * 0.16) + sz * 0.06);
            rk.up.copy(rk.a).sub(rk.pos); rk.side.set(sx, 0, sz);
            placeTool(tools.rake, rk.pos, rk.up, rk.side);
            rk.b.copy(rk.a).addScaledVector(rk.up.normalize(), -0.42);
            grip(m.rightArm, rk.a); grip(m.leftArm, rk.b);
            return back;
        };
        goal.lerp(base, 0.15);
        yield* moveRake(0, () => { turnTo(H, 12); pose(0); }, 0.30);
        for (let t = 0; t < dur; t += DT) {
            turnTo(H, 12);
            const n = Math.floor(t * rate / (2 * Math.PI));
            if (pose(t) && n !== job.stroke) { job.stroke = n; if (audio.playRakeScrape) audio.playRakeScrape(); }
            brush('r', rk.pos.x, rk.pos.z, 0.42, 3.0);
            yield;
        }
        job.stroke = -1;
    }

    // ---- Kompaktor
    function* liftCompactor(out) {                           // dolap <-> yer
        const c = tools.comp, home = tools.home[0];
        const m0 = _m.compose(home.pos, home.quat, _v2.set(1, 1, 1)).clone().premultiply(home.parent.matrixWorld);
        const p0 = new THREE.Vector3().setFromMatrixPosition(m0), q0 = new THREE.Quaternion().setFromRotationMatrix(m0);
        const p1 = W(job.path[0][0], job.path[0][1]), q1 = new THREE.Quaternion().setFromAxisAngle(_v.set(0, 1, 0), vehicle.heading + Math.PI);
        const mid = W(job.path[0][0] + 0.12, -2.605, 0.95), dur = 0.85;
        if (out) scene.attach(c);
        for (let t = 0; ; t += DT) {
            const raw = Math.min(1, t / dur), u = ease(out ? raw : 1 - raw);
            const a = Math.min(1, u / 0.5), b = Math.max(0, (u - 0.5) / 0.5);
            c.position.copy(p0).lerp(mid, a); if (b > 0) c.position.copy(mid).lerp(p1, b);
            c.quaternion.copy(q0).slerp(q1, u); c.scale.setScalar(mix(0.95, 1, a));
            foldHandle(ease((u - 0.55) / 0.45));
            c.updateMatrixWorld(true);
            crouch(ease((u - 0.45) / 0.55), () => {
                grip(member.rightArm, _v.set(0.16, 0.36, 0.15).applyMatrix4(c.matrixWorld).clone());
                grip(member.leftArm, _v.set(0.16, 0.36, -0.17).applyMatrix4(c.matrixWorld).clone());
            });
            turnTo(vehicle.heading + Math.PI / 2, 14);
            if (raw >= 1) break;
            yield;
        }
        if (!out) stow(home);
    }
    // Comelmisken calistirma ipi: el motora gider, hizla geri ceker, motor calisir
    function* pullStart() {
        const c = tools.comp, at = (x, y, z) => _v.set(x, y, z).applyMatrix4(c.matrixWorld).clone(), A = [0.16, 0.42, -0.02], g = member.group;
        const f = fwdOf(g.rotation.y).clone(), r = new THREE.Vector3(f.z, 0, -f.x), hand = new THREE.Vector3();
        for (let s = 0; s < 0.74; s += DT) {
            const t = s * 1.5, u = t < 0.40 ? 0 : t < 0.58 ? ease((t - 0.40) / 0.18) : 1 - ease((t - 0.62) / 0.4);
            hand.copy(at(...A)).lerp(_v2.copy(g.position).addScaledVector(r, 0.34).addScaledVector(f, 0.02).setY(g.position.y + 1.02), u);
            if (t >= 0.5 && !cp.on) { cp.on = 1; if (audio.playCompactor) audio.playCompactor(6.4); }
            if (cp.on) c.rotation.set(rnd01(0.02), vehicle.heading + Math.PI, rnd01(0.02));
            crouch(0.92 - u * 0.30, () => { _lerpRot(member.torsoGroup, member.torsoGroup.rotation.x, -u * 0.5, 0, Math.min(1, DT * 16)); grip(member.rightArm, hand, Math.min(1, DT * 22)); grip(member.leftArm, at(0.16, 0.36, -0.17), Math.min(1, DT * 14)); });
            yield;
        }
    }
    function* swingDoor(open) {
        for (let t = 0; t < 0.30; t += DT) {
            const u = ease(t / 0.30);
            tools.door.rotation.z = DOOR_OPEN * (open ? u : 1 - u);
            turnTo(vehicle.heading + Math.PI / 2, 14);
            crouch(0.15, () => {
                tools.door.updateWorldMatrix(true, false);
                grip(member.rightArm, _v.set(-0.03, -0.33, 0).applyMatrix4(tools.door.matrixWorld).clone(), 0.55);
            });
            yield;
        }
        tools.door.rotation.z = open ? DOOR_OPEN : 0;
    }
    // Kompaktorun yolu: kaldirim tarafindan gelir, kavis yapar, cukurun uzerinden enine gecer. lane 0: arac tarafi, 1: arka
    function planPath(h) {
        const z0 = Math.min(h.z + 0.27, -3.95), z1 = z0 - 0.50;
        const make = z => new THREE.CatmullRomCurve3([[-1.74, -2.72], [-1.76, -3.15], [-1.66, mix(-3.15, z, 0.72)], [-1.18, z], [-0.55, z], [h.x + 1.05, z]].map(p => new THREE.Vector3(p[0], 0, p[1])), false, 'centripetal');
        job.path = [[-1.74, -2.72]]; job.lanes = [make(z0), make(z1)];
        job.len = job.lanes[0].getLength();
        job.s0 = job.len - (h.x + 1.05) + (h.x - 1.10);      // cukurun hemen oncesi
    }
    const cp = { s: 0, lane: 0, on: 0 };
    function poseCompactor(ds) {
        const c = tools.comp, u = Math.max(0, Math.min(1, cp.s / job.len));
        const a = job.lanes[0].getPointAt(u, _v).clone(), ta = job.lanes[0].getTangentAt(u, _v).clone();
        a.lerp(job.lanes[1].getPointAt(u, _v), cp.lane); ta.lerp(job.lanes[1].getTangentAt(u, _v), cp.lane);
        const H = vehicle.heading + Math.atan2(ta.x, ta.z);
        const buzz = cp.on * 0.006, over = Math.max(0, 1 - Math.hypot(a.x - job.hole.x, a.z - job.hole.z) / 0.9);
        W(a.x, a.z, over * 0.028 + Math.random() * buzz, c.position);
        c.rotation.set(rnd01(buzz * 3), H, rnd01(buzz * 3)); c.scale.setScalar(1);
        c.updateMatrixWorld(true);
        // gorevli kolun arkasinda
        const g = member.group, f = fwdOf(H), ex = c.position.x - f.x * 0.94 - g.position.x, ez = c.position.z - f.z * 0.94 - g.position.z;
        const k = Math.min(1 - Math.exp(-DT * 14), 2.6 * DT / Math.max(0.001, Math.hypot(ex, ez))), mx = ex * k, mz = ez * k;
        g.position.x += mx; g.position.z += mz;
        g.position.y = _lerpVal(g.position.y, walkGroundY(g.position.x, g.position.z), DT * 12);
        turnTo(H, 12);
        Crew.step(member, mx, mz, { arms: false, lean: ds > 0 ? 0.24 : -0.02, low: 0.03 });      // iterken one, cekerken geriye yaslanir
        member.torsoGroup.rotation.z = rnd01(cp.on * 0.012);
        grip(member.rightArm, _v.set(0.12, 0.85, -0.515).applyMatrix4(c.matrixWorld).clone(), cp.grab);
        grip(member.leftArm, _v.set(-0.12, 0.85, -0.515).applyMatrix4(c.matrixWorld).clone(), cp.grab);
        cp.grab = Math.min(1, cp.grab + DT * 4);
    }
    function* push(to, speed, lane, run) {
        const dir = Math.sign(to - cp.s), from = cp.s, l0 = cp.lane;
        let v = 0;
        while ((to - cp.s) * dir > 0.01) {
            v = Math.min(speed, v + DT * 5, 0.2 + Math.abs(to - cp.s) * 4);
            const ds = Math.min(Math.abs(to - cp.s), v * DT) * dir;
            cp.s += ds;
            cp.lane = mix(l0, lane, ease((cp.s - from) / (to - from)));
            poseCompactor(ds);
            if (run) { brush('c', tools.comp.position.x, tools.comp.position.z, 0.34, 11); steam(0.5); }
            yield;
        }
    }

    // ---------------------------------------------------------------- Senaryo
    function* crewScript() {
        const h = job.hole, H = () => vehicle.heading, toTruck = Math.PI / 2, m = member, rackZ = -1.05, V = Crew.WALK, VC = 2.1;      // V: eli bos, VC: tirmik tasirken
        const walk = (pts, v, carry) => Crew.walk(m, pts, v, carry), face = (a, carry) => Crew.face(m, a, job.t, carry);
        job.go = true;                                       // gorevli inerken oluk da iner
        yield* Crew.exitCab(m, cab);
        yield* walk([[-1.90, 0.9], [-1.76, rackZ]], V);
        scene.attach(tools.rake);
        yield* moveRake(0, () => { turnTo(H() + toTruck, 10); Crew.idle(m, job.t, { arms: false }); carryRake(); }, 0.38);
        yield* walk([[-1.88, -2.4], [h.x - 1.22, h.z]], VC, carryRake);
        // Sofore isaret: sol kol havada, "dok"
        st('🛣️ Görevli işaret verdi, sıcak asfalt dökülüyor...');
        const SIGN = 0.75;
        for (let t = 0; t < SIGN || job.pt < job.pour[0] + 0.8; t += DT) {
            turnTo(H() + (t < SIGN ? 0.85 : toTruck), 9);
            Crew.idle(m, job.t, { arms: false, lean: t < SIGN ? 0 : 0.10, look: t < SIGN ? -0.10 : 0.25 });
            const k = Math.min(1, DT * 14);
            if (t < SIGN) { _lerpRot(m.leftArm.shoulder, -2.65, 0, -0.18 + Math.sin(t * 13) * 0.20, k); _lerpRot(m.leftArm.elbow, -0.35, 0, 0, k); job.pourOk = job.pourOk || t > 0.25; }
            else { _lerpRot(m.leftArm.shoulder, -0.05, 0, 0.08, k); _lerpRot(m.leftArm.elbow, -0.30, 0, 0, k); }
            carryRake();
            yield;
        }
        st('🛣️ Görevli sıcak asfaltı tırmıkla yayıyor...');
        yield* rakeAt(h.x - 1.22, h.z, toTruck, 2.1);
        const lift = () => { Crew.idle(m, job.t, { arms: false }); carryRake(); };
        yield* rakeAt(h.x - 0.88, h.z - 0.98, 0.74, 1.7, true);       // bir adim arkaya: capraz, hafif duzeltme
        patch.vs.forEach(v => { v.r = Math.max(v.r, 0.9); });
        job.target.mat.map = job.target.patchTex;            // altta artik cukur degil yama var
        yield* moveRake(0, lift, 0.22);
        yield* walk([[-1.95, -3.1], [-1.76, rackZ]], VC, carryRake);
        const rh = tools.home[1];
        yield* moveRake(0, () => {
            _m.compose(rh.pos, rh.quat, _v2.set(1, 1, 1)).premultiply(rh.parent.matrixWorld).decompose(tools.rake.position, tools.rake.quaternion, _v2);
            turnTo(H() + toTruck, 10); Crew.idle(m, job.t, { arms: false });
        }, 0.38, u => { grip(m.rightArm, tools.rake.localToWorld(_v.set(0, 0.72, 0)).clone(), 1 - u * 0.6); });
        stow(rh);

        // Kompaktor
        st('🛣️ Plakalı kompaktör araçtan indiriliyor...');
        yield* walk([[-2.27, -2.605]], V);
        yield* swingDoor(true);
        yield* liftCompactor(true);
        cp.s = 0; cp.lane = 0; cp.grab = 0; cp.on = 0;
        yield* pullStart();
        const behind = -2.72 + 0.94;
        yield* walk([[-2.40, behind - 0.20], [-1.76, behind]], V);
        yield* push(job.s0, 1.9, 0, false);
        st('🛣️ Yama kompaktörle sıkıştırılıyor...');
        yield* push(job.len, 1.45, 0, true);
        yield* push(job.s0, 1.45, 1, true);
        patch.vs.forEach(v => { v.r = 1; v.c = 1; });
        job.patched = true;
        yield* push(0, 2.3, 1, false);
        cp.on = 0;
        st('🛣️ Yama tamam! Aletler yerine konuyor, görevli araca biniyor...');
        yield* walk([[-2.40, behind - 0.20], [-2.27, -2.605]], V);
        yield* liftCompactor(false);
        yield* swingDoor(false);
        yield* walk([[-2.05, -1.2], [-1.90, 0.6]], V);
        yield* Crew.enterCab(m, cab);
    }
    function stow(home) {
        home.parent.add(home.o);
        home.o.position.copy(home.pos); home.o.quaternion.copy(home.quat); home.o.scale.copy(home.scale);
    }

    // Oluk ve dokum, gorevliyle ayni anda ilerler
    function updatePour(t) {
        const [t0, t1, t2] = job.pour;                       // dokum baslangici, bitisi, oluk kapandi
        if (!job.hiss && t > 0) { job.hiss = true; audio.playHydraulic(1.2, 120, 90); }
        foldChute(t < t1 ? ease((t - 0.2) / (t0 - 0.2)) : 1 - ease((t - t1 - 0.4) / (t2 - t1 - 0.4)));
        const on = t > t0 && t < t1 + 0.3;
        updateStream(on, t);
        if (t > t0 + 0.4 && patch.grow < 1) { patch.mesh.visible = true; patch.grow = Math.min(1, (t - t0 - 0.4) / (t1 - t0 - 0.2)); }
        if (patch.mesh.visible && !job.patched) steam(on ? 1.4 : 0.8);
    }

    // ---------------------------------------------------------------- Disariya acilan islevler
    // Dokum noktasi cukurun neresinde? dz > 0: ileri git, dx > 0: cukur solda
    const _spot = { hole: null, dx: 0, dz: 0, d: Infinity, ok: false };
    function aim(hole) {
        const l = worldToTruckLocalXZ(hole.pos);
        _spot.hole = hole; _spot.dx = l.x; _spot.dz = l.z - POUR_Z; _spot.d = Math.hypot(_spot.dx, _spot.dz); _spot.ok = _spot.d <= TOL;
        return _spot;
    }
    const ready = () => !!(member && tools && cab);
    function start(hole) {
        if (!patch) buildPatch();
        const l = worldToTruckLocalXZ(hole.pos), pp = truckLocalToWorldXZ(0, POUR_Z);
        job = { target: hole, t: 0, hole: l, pour: [1.5, 3.9, 5.0], pt: 0, go: false, pourOk: false, patched: false, stroke: -1, off: { x: pp.x - hole.pos.x, z: pp.z - hole.pos.z } };
        planPath(l);
        patch.vs.forEach(v => { v.r = v.c = 0; });
        patch.grow = 0; patch.rot = hole.rot || 0; patch.mesh.visible = false;
        patch.mesh.position.set(hole.pos.x, hole.mesh.position.y + 0.004, hole.pos.z);
        // Siloda yanan calisma lambasi: sokak lambalariyla ayni isik havuzundan, yalnizca aksam ve gece
        if (!lamp) lampLightDefs.push(lamp = { color: 0xffe6bd, dayInt: 0, distance: 15, decay: 1.6 });
        const lw = truckLocalToWorldXZ(-0.9, -4.3);
        Object.assign(lamp, { x: lw.x, y: 3.1, z: lw.z, duskInt: 0.8, nightInt: 1.7 });
        job.script = crewScript();
    }
    // Is bitince true doner
    function update(dt) {
        DT = Crew.dt = Math.min(0.05, dt) * Crew.PACE;
        job.t += DT;
        asphaltWorldRoot.updateMatrixWorld(true);
        if (job.go) job.pt = job.pourOk ? job.pt + DT : Math.min(job.pour[0] - 0.02, job.pt + DT);    // oluk iner, dokum isaret bekler
        updatePour(job.pt);
        const r = job.script.next();
        if (patch.mesh.visible) shapePatch(job.off);
        if (!r.done) return false;
        patch.mesh.visible = false; stream.visible = false; job = null;
        lamp.duskInt = lamp.nightInt = 0;
        return true;
    }
    function reset() {
        job = null;
        if (lamp) lamp.duskInt = lamp.nightInt = 0;
        if (patch) { patch.mesh.visible = false; stream.visible = false; }
        if (tools) { tools.home.forEach(stow); foldChute(0); foldHandle(0); tools.door.rotation.set(0, 0, 0); }
        sitDown();
    }
    function idle(dt, elapsed) {                              // yolculuk sirasinda koltukta
        if (member && cab && !job) Crew.seated(member, elapsed, Math.min(1, dt * 6));
    }

    return {
        setSource, bindTruck, start, update, reset, aim, idle, ready, POUR_Z,
        get outside() { return job && member.group.parent === scene ? member.group : null; },
        get body() { return job ? member.group : null; }
    };
})();
