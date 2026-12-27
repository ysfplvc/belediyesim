/**
 * ============================================================
 * 6E-0. EKİP HAREKETLERİ (asfalt ve sepetli araç görevlileri ortak kullanır)
 *     - Ayak kilidi: yere basan ayak yerinde sabit kalır (kayma yok), öteki öne adım atar; bacaklar IK ile çözülür
 *     - Tırmanma: el ve ayakların tuttuğu noktalardan oluşan anahtar duruşlar arasında geçiş
 *     - Kabin kapısı: açma, basamaktan inme/çıkma, dışarıdan kapatma
 *     Senaryolar generator işlevidir: her "yield" bir kare. Kare süresi Crew.dt.
 *     w: cloneWorkerRig sonucu. feet[0]/left* görevlinin -X yanı, feet[1]/right* +X yanı.
 * ============================================================
 */
const Crew = (function () {
    const V = () => new THREE.Vector3();
    const _t = V(), _f = V(), _u = V(), _q = new THREE.Quaternion(), _X = new THREE.Vector3(1, 0, 0);
    const SOLE = new THREE.Vector3(0, -0.45, 0.02), DUTY = 0.56, SIDE = 0.095;
    const PACE = 1.35, WALK = 2.6;           // ekip temposu (gorevli animasyonlarinin zaman carpani) ve hafif kosu (m/sn, tempodan once)
    const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
    const ease = u => { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); };
    const mix = (a, b, u) => a + (b - a) * u;
    const C = { dt: 0.016 };

    // Kamyon ekseni -> dunya; y zeminden yukseklik
    function W(x, z, y = 0, out = V()) {
        const p = truckLocalToWorldXZ(x, z);
        return out.set(p.x, walkGroundY(p.x, p.z) + y, p.z);
    }

    // ---------------------------------------------------------------- Bacak ve kol
    // target: ayak tabaninin yeri, gorevlinin bagli oldugu nesnenin ekseninde
    function footIK(w, leg, target) {
        const P = w.pelvis;
        P.updateWorldMatrix(true, false);
        w.group.parent.localToWorld(_t.copy(target));
        P.worldToLocal(_t).sub(leg.hip.position);
        const up = leg.knee.position, a = up.length(), b = SOLE.length(), d = clamp(_t.length(), 0.14, a + b - 0.003);
        const bend = Math.acos(clamp((d * d - a * a - b * b) / (2 * a * b), -1, 1));
        _f.copy(SOLE).applyAxisAngle(_X, bend).add(up).normalize();
        leg.hip.quaternion.setFromUnitVectors(_f, _t.normalize());
        leg.knee.rotation.set(bend, 0, 0);
    }
    function grip(w, arm, world, a = 1) {
        w.railGrip = w.railGrip || V();
        w.group.parent.worldToLocal(w.railGrip.copy(world));
        _gripRailIK(w, arm, a);
    }
    const legs = w => [w.leftLeg, w.rightLeg];
    function plant(w) { legs(w).forEach((l, i) => footIK(w, l, w.gait.feet[i].p)); }

    // ---------------------------------------------------------------- Yuruyus
    const ground = (w, x, z, y) => w.group.parent === scene ? walkGroundY(x, z) : y;
    function restFoot(w, i, out, stagger = 0, wide = SIDE) {
        const g = w.group, h = g.rotation.y, s = i ? wide : -wide, f = i ? -stagger : stagger;
        const x = g.position.x + Math.cos(h) * s + Math.sin(h) * f, z = g.position.z - Math.sin(h) * s + Math.cos(h) * f;
        return out.set(x, ground(w, x, z, g.position.y), z);
    }
    // Ayaklari govdenin altina koyar (sahneye ya da araca yeni baglaninca)
    function settle(w) {
        w.gait = { phase: 0, walking: false, v: 0, feet: [0, 1].map(i => ({ p: restFoot(w, i, V()), from: V(), on: true, u: 1 })) };
    }
    // Govde (dx, dz) kadar tasindiktan sonra cagrilir. o: { arms: kollar sallansin, lean: ek egilme, low: alcalma }
    function step(w, dx, dz, o = {}) {
        const G = w.gait, g = w.group, dt = C.dt, dist = Math.hypot(dx, dz);
        if (dist < 1e-5) { stand(w, o); return; }
        const mx = dx / dist, mz = dz / dist, h = g.rotation.y, back = mx * Math.sin(h) + mz * Math.cos(h) < 0;
        G.v = mix(G.v, dist / Math.max(0.001, dt), Math.min(1, dt * 8));
        const real = G.v * PACE, jog = back ? 0 : clamp((real - 2.4) / 0.8, 0, 1), duty = mix(DUTY, 0.42, jog);      // hizlaninca kosu: iki ayak da kisa sure havada
        const L = clamp(0.62 + 0.36 * real, 0.70, mix(1.42, 1.85, jog)) * (back ? 0.85 : 1), s = duty * L / 2;
        const ahead = i => (G.feet[i].p.x - g.position.x) * mx + (G.feet[i].p.z - g.position.z) * mz;
        if (!G.walking) {                                            // geride kalan ayak once kalkar
            G.walking = true;
            G.phase = duty - (ahead(0) <= ahead(1) ? 0 : 0.5);
        }
        G.phase += dist / L;
        G.feet.forEach((F, i) => {
            const f = ((G.phase + i * 0.5) % 1 + 1) % 1;
            if (f < duty) {
                if (!F.on) { F.on = true; F.u = 1; F.p.y = ground(w, F.p.x, F.p.z, g.position.y); }
                return;
            }
            if (F.on) { F.on = false; F.from.copy(F.p); }
            const u = (f - duty) / (1 - duty), a = (1 - u) * (1 - duty) * L + s, e = i ? SIDE : -SIDE;
            const x = g.position.x + mx * a + Math.cos(h) * e, z = g.position.z + mz * a - Math.sin(h) * e;
            F.p.set(mix(F.from.x, x, ease(u)), mix(F.from.y, ground(w, x, z, g.position.y), ease(u)) + Math.sin(Math.PI * u) * (0.045 + 0.03 * Math.min(1, G.v / 2) + 0.07 * jog), mix(F.from.z, z, ease(u)));
        });
        const a = clamp((ahead(0) - ahead(1)) / (2 * s), -1.2, 1.2) * (back ? -1 : 1), k = Math.min(1, dt * 15), run = Math.min(1, G.v / 2.2);
        w.pelvis.position.y = _lerpVal(w.pelvis.position.y, w.pelvisBaseY - 0.022 - 0.035 * run - (o.low || 0) + 0.016 * Math.cos(4 * Math.PI * (G.phase - duty / 2)), k);
        _lerpRot(w.pelvis, 0, a * 0.10, Math.sin(2 * Math.PI * G.phase) * 0.03, k);
        _lerpRot(w.torsoGroup, 0.05 + 0.05 * run + (o.lean || 0), -a * 0.18, 0, k);
        _lerpRot(w.headGroup, -0.02 - (o.lean || 0) * 0.55, a * 0.07, 0, k);
        if (o.arms !== false) {
            [[w.leftArm, a, 0.06], [w.rightArm, -a, -0.06]].forEach(([arm, s_, z]) => {
                _lerpRot(arm.shoulder, 0.04 + s_ * 0.46 * (0.4 + 0.6 * run), 0, z, k);
                _lerpRot(arm.elbow, -0.26 - Math.max(0, -s_) * 0.42 * run - 0.75 * jog, 0, 0, k);
            });
        }
        plant(w);
    }
    // Yerinde durus: govde doner ya da kayarsa ayaklar sirayla kucuk adimlarla yetisir
    function stand(w, o = {}) {
        const G = w.gait, dt = C.dt;
        G.walking = false; G.v = 0;
        const rest = [0, 1].map(i => restFoot(w, i, i ? _u : _t, o.stagger, o.wide).clone());
        const off = i => Math.hypot(G.feet[i].p.x - rest[i].x, G.feet[i].p.z - rest[i].z);
        G.feet.forEach((F, i) => { if (!F.on && F.u >= 1) { F.u = 0; F.from.copy(F.p); } });       // yururken havada kalan ayak iner
        if (G.feet[0].on && G.feet[1].on) {
            const i = off(0) >= off(1) ? 0 : 1;
            if (off(i) > (o.slack || 0.08)) { G.feet[i].on = false; G.feet[i].u = 0; G.feet[i].from.copy(G.feet[i].p); }
        }
        G.feet.forEach((F, i) => {
            if (F.on) return;
            F.u = Math.min(1, F.u + dt / 0.26);
            const e = ease(F.u);
            F.p.lerpVectors(F.from, rest[i], e); F.p.y += Math.sin(Math.PI * F.u) * 0.045;
            if (F.u >= 1) F.on = true;
        });
        plant(w);
    }
    // Dik durus (govde, bas, kollar); ayaklar stand ile
    function idle(w, t, o = {}) {
        const k = Math.min(1, C.dt * 9);
        w.pelvis.position.y = _lerpVal(w.pelvis.position.y, w.pelvisBaseY - 0.015 - (o.low || 0), k);
        _lerpRot(w.pelvis, 0, 0, Math.sin(t * 1.3) * 0.02, k);
        _lerpRot(w.torsoGroup, 0.03 + Math.sin(t * 2.4) * 0.012 + (o.lean || 0), o.twist || 0, 0, k);
        _lerpRot(w.headGroup, o.look === undefined ? 0 : o.look, Math.sin(t * 1.1) * 0.10, 0, k);
        if (o.arms !== false) [[w.leftArm, 0.07], [w.rightArm, -0.07]].forEach(([a, z]) => { _lerpRot(a.shoulder, 0.02, 0, z, k); _lerpRot(a.elbow, -0.22, 0, 0, k); });
        stand(w, o);
    }
    const turnTo = (w, h, k = 9) => { w.group.rotation.y = lerpAngle(w.group.rotation.y, h, Math.min(1, C.dt * k)); };

    // Yolun ustune gelen direk, agac ve tabelanin yanindan dolasir (arac tarafina sapmaz)
    function detour(from, path) {
        const posts = worldColliders.filter(c => c.active && c.type === 'circle' && c.h > 0.3 && c.r < 1.2);
        for (let i = 0, A = from; i < path.length; A = path[i++]) {
            const B = path[i], dx = B.x - A.x, dz = B.z - A.z, L2 = dx * dx + dz * dz;
            if (L2 < 0.04) continue;
            for (const c of posts) {
                const t = ((c.cx - A.x) * dx + (c.cz - A.z) * dz) / L2;
                if (t < 0.05 || t > 0.95) continue;
                let nx = A.x + dx * t - c.cx, nz = A.z + dz * t - c.cz;
                const d = Math.hypot(nx, nz), L = Math.sqrt(L2);
                if (d > c.r + 0.2) continue;
                if (d > 0.01) { nx /= d; nz /= d; } else { nx = dz / L; nz = -dx / L; }
                const side = s => new THREE.Vector3(c.cx + nx * s * (c.r + 0.4), B.y, c.cz + nz * s * (c.r + 0.4));
                const inTruck = p => { const l = worldToTruckLocalXZ(p); return Math.abs(l.x) < 1.55 && l.z > -3.5 && l.z < 4.0; };
                const p = side(1);
                path.splice(i, 0, inTruck(p) ? side(-1) : p);
                i++;
                break;
            }
        }
        return path;
    }

    // pts: kamyon ekseninde [x, z] noktalari. carry: elde tasinan alet icin her karede cagrilir
    function* walk(w, pts, speed, carry) {
        const g = w.group, path = detour(g.position, pts.map(([x, z]) => W(x, z)));
        let v = w.gait.v || 0;
        while (path.length) {
            const dx = path[0].x - g.position.x, dz = path[0].z - g.position.z, d = Math.hypot(dx, dz);
            if (d < (path.length > 1 ? 0.28 : 0.02)) { path.shift(); continue; }
            v = Math.min(speed, v + C.dt * 5, path.length > 1 ? speed : 0.35 + d * 2.6);
            const s = Math.min(d, v * C.dt), sx = dx / d * s, sz = dz / d * s;
            g.position.x += sx; g.position.z += sz;
            g.position.y = _lerpVal(g.position.y, walkGroundY(g.position.x, g.position.z), C.dt * 10);
            turnTo(w, Math.atan2(dx, dz), 8);
            step(w, sx, sz, { arms: !carry });
            if (w.door) moveDoor(w.door, true);                      // itilen kapi arkasindan kapanir, acilan kapi acilmaya devam eder
            if (carry) carry();
            yield;
        }
    }
    function* face(w, h, t0 = 0, carry) {                            // h yonune doner (kucuk adimlarla)
        for (let t = 0; t < 1.2; t += C.dt) {
            turnTo(w, h, 10);
            idle(w, t0 + t, { arms: !carry });
            if (carry) carry();
            yield;
            if (Math.abs(lerpAngle(0, h - w.group.rotation.y, 1)) < 0.08 && t > 0.12) return;
        }
    }

    // ---------------------------------------------------------------- Tirmanma
    // key: { d: onceki durustan sure, p: [x,y,z], yaw, lean, F: [ayak0, ayak1], H: [el0, el1] }  (el: [x,y,z], dunya veren islev ya da null)
    const _h0 = V(), _h1 = V();
    function handAt(w, h, out) { return typeof h === 'function' ? h(out) : w.group.parent.localToWorld(out.set(h[0], h[1], h[2])); }
    function poseKey(w, A, B, u) {
        const e = ease(u), g = w.group, k = Math.min(1, C.dt * 14);
        g.position.set(mix(A.p[0], B.p[0], e), mix(A.p[1], B.p[1], e), mix(A.p[2], B.p[2], e));
        g.rotation.set(0, mix(A.yaw, B.yaw, e), 0);
        const lean = mix(A.lean, B.lean, e);
        w.pelvis.position.y = _lerpVal(w.pelvis.position.y, w.pelvisBaseY, k);
        _lerpRot(w.pelvis, lean * 0.25, 0, 0, k);
        _lerpRot(w.torsoGroup, lean * 0.75, 0, 0, k);
        _lerpRot(w.headGroup, -lean * 0.45, 0, 0, k);
        w.gait.feet.forEach((F, i) => {
            const a = A.F[i], b = B.F[i], m = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
            F.p.set(mix(a[0], b[0], e), mix(a[1], b[1], e) + Math.sin(Math.PI * e) * Math.min(0.10, m * 0.22), mix(a[2], b[2], e));
            F.on = true; F.u = 1;
        });
        plant(w);
        [w.leftArm, w.rightArm].forEach((arm, i) => {
            const a = A.H[i], b = B.H[i];
            if (!a && !b) { _lerpRot(arm.shoulder, -0.25, 0, i ? -0.08 : 0.08, k); _lerpRot(arm.elbow, -0.5, 0, 0, k); return; }
            if (a && b) handAt(w, a, _h0).lerp(handAt(w, b, _h1), e); else handAt(w, a || b, _h0);
            const reach = a && b ? 1 : a ? 1 - e : e;                 // tutunacagi yere uzanir / birakir
            if (reach > 0.25) grip(w, arm, _h0, k); else { _lerpRot(arm.shoulder, -0.25, 0, i ? -0.08 : 0.08, k); _lerpRot(arm.elbow, -0.5, 0, 0, k); }
        });
    }
    // tempo: anahtar durus surelerinin carpani; each(i, u): i. durusa gecerken her karede
    const CLIMB = 0.72;
    function* climb(w, keys, rev, each) {
        const L = rev ? keys.slice().reverse() : keys.slice(), g = w.group;
        const near = (y, ref) => { while (y - ref > Math.PI) y -= 2 * Math.PI; while (ref - y > Math.PI) y += 2 * Math.PI; return y; };
        L[0] = Object.assign({}, L[0], { p: g.position.toArray(), yaw: near(g.rotation.y, L[0].yaw), F: w.gait.feet.map(F => F.p.toArray()) });   // bulundugu yerden basla
        for (let i = 1; i < L.length; i++) {
            const dur = (rev ? L[i - 1].d : L[i].d) * CLIMB;
            for (let t = 0; t < dur; t += C.dt) { poseKey(w, L[i - 1], L[i], t / dur); if (each) each(i, t / dur); yield; }
        }
        poseKey(w, L[L.length - 1], L[L.length - 1], 1);
    }
    function reparent(w, parent) {
        const F = w.gait ? w.gait.feet.map(f => w.group.parent.localToWorld(f.p.clone())) : null;
        parent.attach(w.group);
        w.group.rotation.set(0, new THREE.Euler().setFromQuaternion(w.group.quaternion, 'YXZ').y, 0);
        if (!F) { settle(w); return; }
        w.gait.feet.forEach((f, i) => { parent.worldToLocal(f.p.copy(F[i])); f.on = true; f.u = 1; });
        w.gait.walking = false;
    }

    // ---------------------------------------------------------------- Kapilar
    // { node, max: tam acik aci, u: 0..1, want, time }
    const makeDoor = (node, max, time) => ({ node, max, time, u: 0, want: 0 });
    function moveDoor(d, sound) {
        if (d.u === d.want) return;
        const was = d.u;
        d.u = d.want > d.u ? Math.min(d.want, d.u + C.dt / d.time) : Math.max(d.want, d.u - C.dt / d.time);
        if (sound && audio.playCabDoor && ((was === 0 && d.u > 0) || d.u === 0)) audio.playCabDoor(d.u > 0);
        setDoor(d);
    }
    function setDoor(d) { if (d.node) { d.node.rotation.y = d.max * ease(d.u); d.node.updateMatrixWorld(true); } }

    // ---------------------------------------------------------------- Kabin (yolcu koltugu + yolcu kapisi). Olculer blender/build_garbage_truck.py
    const HINGE = [-1.150, 3.345], OPEN = 1.36;
    function makeCab(store, susp, root) {
        const wheel = store.extWheel ? store.extWheel.position : new THREE.Vector3(0.56, 1.813, 2.821);
        const seat = [-wheel.x, wheel.y + 0.433 - 1.637, wheel.z - 0.449];        // sofor koltugunun simetrigi
        const cab = { susp, seat, door: makeDoor(root.getObjectByName('Cab_Door_R') || null, OPEN, 0.55) };
        const D = (x, y, z) => out => cab.door.node ? cab.door.node.localToWorld(out.set(x, y, z)) : susp.localToWorld(out.set(HINGE[0] + x, y, HINGE[1] + z));
        cab.arm = D(0.10, 1.69, -0.92); cab.edge = D(-0.03, 1.50, -1.42);         // kol dayama (icerden), kapinin arka kenari (disaridan)
        const pull = D(0.10, 1.69, -0.42), sill = [-1.05, 1.34, 2.44], back = [-0.80, 1.84, 2.24], P = Math.PI / 2;
        const T1 = 0.605, T2 = 0.825, FL = 0.985;                                  // iki basamak ve ayak boslugunun tabani
        cab.feet = [[seat[0] - 0.12, FL, 2.92], [seat[0] + 0.12, FL, 2.92]];
        cab.keys = gy => [
            { d: 0,    p: [-1.74, gy, 2.84],        yaw: P,    lean: 0.05, F: [[-1.68, gy, 2.935], [-1.68, gy, 2.745]],      H: [null, null] },
            { d: 0.42, p: [-1.64, gy + 0.02, 2.88], yaw: P,    lean: 0.14, F: [[-1.24, T1, 3.16], [-1.62, gy, 2.77]],        H: [pull, sill] },
            { d: 0.46, p: [-1.49, 0.35, 2.90],      yaw: P,    lean: 0.24, F: [[-1.24, T1, 3.16], [-1.24, T2, 3.04]],        H: [pull, sill] },
            { d: 0.46, p: [-1.29, 0.61, 2.88],      yaw: P,    lean: 0.42, F: [[-0.95, FL, 3.04], [-1.22, T2, 3.02]],        H: [pull, back] },
            { d: 0.44, p: [-0.92, 0.75, 2.82],      yaw: P,    lean: 0.62, F: [[-0.86, FL, 3.02], [-0.95, FL, 2.84]],        H: [null, back] },
            { d: 0.46, p: [-0.66, 0.69, 2.58],      yaw: 0.30, lean: 0.42, F: [[-0.72, FL, 2.94], [-0.50, FL, 2.92]],        H: [null, null] },
            { d: 0.42, p: seat.slice(),             yaw: 0,    lean: 0.02, F: cab.feet.map(f => f.slice()),                  H: [null, null] }
        ];
        return cab;
    }
    function sit(w, cab) {
        cab.susp.add(w.group);
        w.group.position.fromArray(cab.seat); w.group.rotation.set(0, 0, 0);
        settle(w);
        w.gait.feet.forEach((F, i) => F.p.fromArray(cab.feet[i]));
        cab.door.u = cab.door.want = 0; setDoor(cab.door);
        seated(w, 0, 1);
    }
    function seated(w, elapsed, k) { setWorkerSeatedPose(w, elapsed, k); plant(w); }
    const gyOf = (cab, x, z) => { const p = W(x, z); return cab.susp.worldToLocal(p).y; };

    // Kapinin ucuyla birlikte yay cizerek yurur; q: kapinin acikligi 0..1
    function swingWalk(w, cab) {
        const q = ease(cab.door.u), a = mix(0.24, 1.02, q), r = 1.86, g = w.group;
        const p = W(HINGE[0] - Math.sin(a) * r, HINGE[1] - Math.cos(a) * r, 0, _h1), dist = Math.hypot(p.x - g.position.x, p.z - g.position.z);
        const k = Math.min(1 - Math.exp(-C.dt * 12), 2.6 * C.dt / Math.max(0.001, dist));
        const dx = (p.x - g.position.x) * k, dz = (p.z - g.position.z) * k;
        g.position.x += dx; g.position.z += dz; g.position.y = _lerpVal(g.position.y, p.y, C.dt * 10);
        cab.edge(_h0);
        turnTo(w, Math.atan2(_h0.x - g.position.x, _h0.z - g.position.z), 8);
        if (Math.hypot(dx, dz) > C.dt * 0.12) step(w, dx, dz, { arms: false, lean: 0.10 }); else idle(w, 0, { arms: false, lean: 0.10 });
        grip(w, w.leftArm, _h0, Math.min(1, C.dt * 14));
    }
    function* exitCab(w, cab) {
        const d = cab.door, g = w.group;
        d.want = 1; w.door = d;
        for (let t = 0; t < 0.34; t += C.dt) {                       // icerden kolu ceker, kapiyi iter
            moveDoor(d, true); seated(w, 0, Math.min(1, C.dt * 8));
            _lerpRot(w.torsoGroup, 0.06, 0.22, 0, Math.min(1, C.dt * 10)); _lerpRot(w.headGroup, 0.10, 0.5, 0, Math.min(1, C.dt * 10));
            grip(w, w.leftArm, cab.arm(_h0), Math.min(1, C.dt * 12) );
            yield;
        }
        yield* climb(w, cab.keys(gyOf(cab, -1.70, 2.84)), true, () => moveDoor(d, true));
        reparent(w, scene);
        yield* walk(w, [[-2.30, 2.38]], 2.2);
        d.want = 0;
        while (d.u > 0.45) { moveDoor(d, true); swingWalk(w, cab); yield; }
    }
    function* enterCab(w, cab) {
        const d = cab.door, H = vehicle.heading;
        w.door = d;
        yield* walk(w, [[-1.62, 1.56]], WALK);
        for (let t = 0; t < 0.14; t += C.dt) { turnTo(w, H + 0.45, 10); idle(w, t, { arms: false }); grip(w, w.leftArm, cab.edge(_h0), Math.min(1, C.dt * 12)); yield; }
        d.want = 1;
        while (d.u < 0.7) { moveDoor(d, true); swingWalk(w, cab); yield; }
        yield* walk(w, [[-2.10, 2.55], [-1.74, 2.84]], 2.2);
        reparent(w, cab.susp);
        yield* climb(w, cab.keys(gyOf(cab, -1.70, 2.84)), false, i => { if (i === 6) d.want = 0; moveDoor(d, true); });      // otururken kapiyi ceker
        while (d.u > 0) {                                            // oturunca kapiyi iceri ceker
            moveDoor(d, true); seated(w, 0, Math.min(1, C.dt * 7));
            _lerpRot(w.torsoGroup, 0.08, 0.20 * d.u, 0.10 * d.u, Math.min(1, C.dt * 10));
            if (d.u < 0.75) grip(w, w.leftArm, cab.arm(_h0), Math.min(1, C.dt * 12));
            yield;
        }
        sit(w, cab);
    }

    return Object.assign(C, { PACE, WALK, W, ease, mix, footIK, grip, plant, settle, step, stand, idle, turnTo, walk, face, climb, reparent, makeDoor, moveDoor, setDoor, makeCab, sit, seated, exitCab, enterCab });
})();
