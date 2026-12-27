/**
 * ============================================================
 * 5B-2. TRAFIK KURALLARI: serit yolu, takip mesafesi, kavsakta yol verme
 *   - Her arac kapali bir serit yolu uzerinde ilerler (duz parca + yay donus).
 *   - Kavsaga girmeden dur cizgisinde "yer ayirtir": yolu kesisen baska arac icerideyse,
 *     oyuncu geliyorsa ya da cikisi doluysa girmez. Kesismeyen araclar birlikte gecer.
 *   - Hemzemin gecitler ayni kuralla calisir (bariyer kapali = kirmizi; ray ustunde durulmaz).
 * ============================================================
 */
const Traffic = (() => {
    const STEP = 0.25, LANE = 3.1, R_RIGHT = 4.5, R_LEFT = 8.0;
    const BOX = 8.2;                 // kavsak alani yari boyu (yaya gecidi dahil)
    const ACC = 2.2, BRAKE = 3.0, BRAKE_MAX = 8.0, AXLE = 1.3;
    const nodes = [], paths = [];
    let clockT = 0, playerStill = 0, playerParked = false;   // 5 sn'den uzun duran kamyon park etmis sayilir: yanindan gecilir

    // Kose noktalarindan yuvarlatilmis kapali yol: esit aralikli ornekler
    function makePath(wp) {
        const n = wp.length, pts = [], arcs = [];
        let turn = 0;
        for (let i = 0; i < n; i++) {
            const a = wp[(i + n - 1) % n], b = wp[i], c = wp[(i + 1) % n];
            turn += (b.x - a.x) * (c.z - b.z) - (b.z - a.z) * (c.x - b.x);
        }
        const R = turn > 0 ? R_RIGHT : R_LEFT;      // z asagi dogru artar: pozitif = saga donus
        const unit = (p, q) => { const d = Math.hypot(q.x - p.x, q.z - p.z); return { x: (q.x - p.x) / d, z: (q.z - p.z) / d }; };
        const raw = [];
        for (let i = 0; i < n; i++) {
            const a = wp[(i + n - 1) % n], b = wp[i], c = wp[(i + 1) % n], u = unit(a, b), v = unit(b, c);
            const cx = b.x - u.x * R + v.x * R, cz = b.z - u.z * R + v.z * R;
            for (let k = 0; k <= 24; k++) {
                const t = k / 24 * Math.PI / 2, co = Math.cos(t), si = Math.sin(t);
                raw.push({ x: cx - v.x * R * co + u.x * R * si, z: cz - v.z * R * co + u.z * R * si, arc: k > 0 });
            }
        }
        let len = 0;
        const cum = [0];
        for (let i = 0; i < raw.length; i++) { const p = raw[i], q = raw[(i + 1) % raw.length]; len += Math.hypot(q.x - p.x, q.z - p.z); cum.push(len); }
        const m = Math.round(len / STEP), X = new Float32Array(m), Z = new Float32Array(m), V = new Float32Array(m);
        const vArc = Math.sqrt(2.6 * R);
        for (let i = 0, j = 0; i < m; i++) {
            const s = i / m * len;
            while (cum[j + 1] < s) j++;
            const p = raw[j], q = raw[(j + 1) % raw.length], t = (s - cum[j]) / (cum[j + 1] - cum[j] || 1);
            X[i] = p.x + (q.x - p.x) * t; Z[i] = p.z + (q.z - p.z) * t;
            V[i] = q.arc ? vArc : 99;
        }
        return { X, Z, V, m, len, ds: len / m, passes: [] };
    }
    const wrap = (P, s) => ((s % P.len) + P.len) % P.len;
    function at(P, s, out) {
        const f = wrap(P, s) / P.ds, i = Math.floor(f) % P.m, j = (i + 1) % P.m, t = f - Math.floor(f);
        out.x = P.X[i] + (P.X[j] - P.X[i]) * t; out.z = P.Z[i] + (P.Z[j] - P.Z[i]) * t;
        return out;
    }

    function addNode(x, z, hx, hz, rail) { nodes.push({ id: nodes.length, x, z, hx, hz, rail, holders: [], queue: [] }); }

    // Yolun her kavsaktan gecisi: giris/cikis mesafesi ve kavsak icindeki noktalari
    function findPasses(P) {
        nodes.forEach(nd => {
            const inside = i => Math.abs(P.X[i] - nd.x) <= nd.hx && Math.abs(P.Z[i] - nd.z) <= nd.hz;
            for (let i = 0; i < P.m; i++) {
                if (!inside(i) || inside((i + P.m - 1) % P.m)) continue;
                const pts = [];
                let k = i, c = 0;
                while (inside(k) && c < P.m) { if (c % 2 === 0) pts.push(P.X[k], P.Z[k]); k = (k + 1) % P.m; c++; }
                P.passes.push({ node: nd, s0: i * P.ds, length: c * P.ds, pts, id: P.id + ':' + P.passes.length });
            }
        });
        P.passes.sort((a, b) => a.s0 - b.s0);
    }
    const conflictCache = new Map();
    function conflicts(a, b) {
        const key = a.id < b.id ? a.id + '|' + b.id : b.id + '|' + a.id;
        let r = conflictCache.get(key);
        if (r !== undefined) return r;
        const A = a.pts, B = b.pts;
        r = false;
        if (Math.hypot(A[0] - B[0], A[1] - B[1]) > 1.0) {          // ayni seritten girenler birbirini takip eder
            for (let i = 0; i < A.length && !r; i += 2) for (let j = 0; j < B.length; j += 2) {
                if (Math.hypot(A[i] - B[j], A[i + 1] - B[j + 1]) < 2.7) { r = true; break; }
            }
        }
        conflictCache.set(key, r);
        return r;
    }

    function build(loops) {
        nodes.length = paths.length = 0;
        conflictCache.clear();
        ROAD_COORDS_X.forEach(x => ROAD_COORDS_Z.forEach(z => addNode(x, z, BOX, BOX, false)));
        ROAD_COORDS_X.forEach(x => addNode(x, RAIL_Z, 6.0, 6.4, true));
        loops.forEach((wp, i) => { const P = makePath(wp); P.id = i; paths.push(P); findPasses(P); });
    }

    // Arabayi yoluna yerlestirir: baska araca ve kavsaga yakin olmayan ilk bos yer
    const _p = { x: 0, z: 0 }, _f = { x: 0, z: 0 }, _r = { x: 0, z: 0 };
    function place(tv, loopIdx, frac) {
        const P = tv.path = paths[loopIdx];
        let s = frac * P.len;
        for (let n = 0; n < P.len; n += 3, s += 3) {
            at(P, s, _p);
            const nearNode = nodes.some(nd => Math.abs(_p.x - nd.x) < nd.hx + 7 && Math.abs(_p.z - nd.z) < nd.hz + 7);
            const nearCar = trafficVehicles.some(o => o !== tv && Math.hypot(o.group.position.x - _p.x, o.group.position.z - _p.z) < 11);
            if (!nearNode && !nearCar && Math.hypot(_p.x - vehicle.pos.x, _p.z - vehicle.pos.z) > 16) break;
        }
        tv.s = wrap(P, s);
        tv.next = 0;
        while (tv.next < P.passes.length && P.passes[tv.next].s0 < tv.s) tv.next++;
        tv.next %= P.passes.length;
        tv.held = [];
        pose(tv);
    }
    // Iki dingil de serit yolunun ustunde: govde donusu dogal cikar
    function pose(tv) {
        at(tv.path, tv.s + AXLE, _f); at(tv.path, tv.s - AXLE, _r);
        const heading = Math.atan2(_f.x - _r.x, _f.z - _r.z);
        const off = tv.passOff || 0;
        const leftX = Math.cos(heading), leftZ = -Math.sin(heading);
        tv.group.position.x = (_f.x + _r.x) / 2 + leftX * off;
        tv.group.position.z = (_f.z + _r.z) / 2 + leftZ * off;
        tv.group.rotation.y = heading;
        tv.collider.cx = tv.group.position.x; tv.collider.cz = tv.group.position.z;
    }

    // Trafigin gordugu engeller: tum araclar + oyuncunun uc araci (park halinde olanlar dahil)
    const bodies = [];
    function collectBodies() {
        let n = 0;
        const put = (x, z, h, half, wid, speed, tv, player) => {
            const b = bodies[n] || (bodies[n] = {});
            b.x = x; b.z = z; b.fx = Math.sin(h); b.fz = Math.cos(h); b.half = half; b.wid = wid; b.speed = speed; b.tv = tv; b.player = player; n++;
        };
        trafficVehicles.forEach(t => put(t.group.position.x, t.group.position.z, t.group.rotation.y, t.halfLen, 0.95, t.speed, t, false));
        // Cop kamyonunun arkasinda konteynerin donecegi yer her zaman acik kalir (4.1 m on, 8.2 m arka)
        // Asfalt aracinin arkasi da cukura yanasirken ve calisirken bos kalir
        const paving = state.activeVehicle === 'asphalt' && (state.isAnimating || (typeof ExtraVehicles !== 'undefined' && ExtraVehicles.getPatchAim(9)))
            || (typeof ExtraVehicles !== 'undefined' && ExtraVehicles.special && ExtraVehicles.special.needsRear());   // itfaiye sepeti ve cekici yatagi arkaya iner
        const tail = state.activeVehicle === 'fire' && paving ? 3.7 : state.activeVehicle === 'garbage' || paving ? (state.activeVehicle === 'tow' ? 2.8 : 2.05) : 0;
        put(vehicle.pos.x - Math.sin(vehicle.heading) * tail, vehicle.pos.z - Math.cos(vehicle.heading) * tail, vehicle.heading,
            (state.activeVehicle === 'snowplow' ? 4.6 : 4.1) + tail, 1.35, vehicle.speed, null, true);
        if (state.isAnimating) {                                      // sahneye inmis gorevliler ve itilen konteyner
            workers.forEach(w => { if (w.group.parent === scene) put(w.group.position.x, w.group.position.z, w.group.rotation.y, 0.7, 0.7, 0, null, false); });
            const m = typeof ExtraVehicles !== 'undefined' && ExtraVehicles.crewOutside;
            if (m) put(m.position.x, m.position.z, m.rotation.y, 0.7, 0.7, 0, null, false);
            bins.forEach(b => { if (b.state === 'animating' && b.group.parent === scene) put(b.group.position.x, b.group.position.z, b.group.rotation.y, 0.9, 0.9, 0, null, false); });
        }
        bodies.length = n;
    }
    // Yolun [from, to] araligindaki her engel icin fn(uzaklik, engelin yol yonundeki hizi)
    function eachObstacle(tv, from, to, fn) {
        const P = tv.path, mid = at(P, tv.s + (from + to) / 2, _p), mx = mid.x, mz = mid.z, reach = (to - from) / 2 + 7;
        for (let i = 0; i < bodies.length; i++) {
            const b = bodies[i];
            if (b.tv === tv) continue;
            if (Math.abs(b.x - mx) > reach || Math.abs(b.z - mz) > reach) continue;
            const lim = b.wid + 1.05;
            for (let d = from; d <= to; d += 1.0) {
                at(P, tv.s + d, _p);
                const dx = _p.x - b.x, dz = _p.z - b.z, al = dx * b.fx + dz * b.fz, sd = Math.abs(dx * b.fz - dz * b.fx);
                if (Math.abs(al) >= b.half || sd >= lim) continue;
                at(P, tv.s + d + 1, _f);
                fn(d, Math.max(0, b.speed * ((_f.x - _p.x) * b.fx + (_f.z - _p.z) * b.fz)), b.player);
                break;
            }
        }
    }

    function playerClaims(nd, pass) {
        if (nd.rail) return false;
        const vx = Math.sin(vehicle.heading), vz = Math.cos(vehicle.heading), half = 4.2;
        for (let k = -1; k <= 1; k++) {                               // kamyon gecis yolunun ustunde mi
            const px = vehicle.pos.x + vx * half * k * 0.8, pz = vehicle.pos.z + vz * half * k * 0.8;
            for (let i = 0; i < pass.pts.length; i += 2) if (Math.hypot(pass.pts[i] - px, pass.pts[i + 1] - pz) < 2.9) return true;
        }
        const sp = vehicle.speed;
        if (Math.abs(sp) < 0.8) return false;                         // duran kamyona yol verilmez, gecilir
        const dx = nd.x - vehicle.pos.x, dz = nd.z - vehicle.pos.z, ah = (dx * vx + dz * vz) * Math.sign(sp), sd = Math.abs(dx * vz - dz * vx);
        if (sd > 7 || ah < -6) return false;
        // Ayni seritten arkamizdan gelen kamyon bizi takip eder, yol istemez
        const ex = pass.pts[0], ez = pass.pts[1], sameLane = Math.abs((ex - vehicle.pos.x) * vz - (ez - vehicle.pos.z) * vx) < 1.8 &&
            (pass.pts[2] - ex) * vx * Math.sign(sp) + (pass.pts[3] - ez) * vz * Math.sign(sp) > 0;
        return !sameLane && (ah - BOX - 4) / Math.abs(sp) < 2.4;
    }

    // Kavsaga girebilir mi? Girerse yerini ayirtir.
    function tryEnter(tv, pass, exitDist) {
        const nd = pass.node;
        let q = nd.queue.find(e => e.tv === tv);
        if (!q) { q = { tv, pass, t: clockT, blocked: false }; nd.queue.push(q); }
        q.seen = clockT;
        if (nd.rail && TrainWorld.isCrossingClosing(nd.x)) return false;
        q.blocked = false;                                            // cikis dolu mu
        eachObstacle(tv, exitDist, exitDist + tv.halfLen * 2 + 2.0, (d, sp, isPlayer) => { if (sp < 2.5 && !(isPlayer && playerParked)) q.blocked = true; });
        if (q.blocked || playerClaims(nd, pass)) return false;
        if (nd.holders.some(h => conflicts(h.pass, pass))) return false;
        if (nd.queue.some(e => e !== q && !e.blocked && (e.t < q.t || (e.t === q.t && e.tv.idx < tv.idx)) && conflicts(e.pass, pass))) return false;
        nd.queue.splice(nd.queue.indexOf(q), 1);
        const h = { tv, pass };
        nd.holders.push(h);
        tv.held.push(h);
        return true;
    }

    function drive(tv, dt) {
        const P = tv.path, L = tv.halfLen, v = tv.speed;
        let want = tv.baseSpeed * (tv.hornPanicTimer > 0 ? 1.32 : 1);
        if (tv.hornPanicTimer > 0) tv.hornPanicTimer -= dt;
        const stopIn = (d, floor) => { want = Math.min(want, Math.sqrt(2 * BRAKE * Math.max(0, d) + (floor || 0) * (floor || 0))); };

        for (let d = 0; d <= 12; d += 1.5) {                          // yaklasan viraj
            const vc = P.V[Math.floor(wrap(P, tv.s + d) / P.ds) % P.m];
            if (vc < 50) { want = Math.min(want, Math.sqrt(vc * vc + 2 * 2.2 * d)); break; }
        }
        let blockedByWorkingPlayer = false;
        const playerWorking = Math.abs(vehicle.speed) < 1.5 && (state.beaconOn || state.hazardsOn || state.isAnimating || playerParked);

        eachObstacle(tv, 1.0, 14 + v * v / (2 * BRAKE), (d, sp, isPlayer) => {
            if (isPlayer && playerWorking && (playerParked || tv.held.length === 0 || tv.passOff > 0.5)) {
                blockedByWorkingPlayer = true;
                // 2.0 sn sabirla bekledikten sonra sol serit aciksa yavasca yanindan gecer
                tv.workWait = (tv.workWait || 0) + dt;
                if (tv.workWait > 2.0 && !state.isAnimating) {
                    const fx = Math.sin(tv.group.rotation.y), fz = Math.cos(tv.group.rotation.y);
                    const lx = Math.cos(tv.group.rotation.y), lz = -Math.sin(tv.group.rotation.y);
                    // Yalniz sol seritteki araclar engeldir (arkada bekleyenler degil); gecise baslayan geri donmez
                    const laneBusy = tv.passOff < 1.2 && bodies.some(b => {
                        if (b.tv === tv || b.player) return false;
                        const dx = b.x - tv.group.position.x, dz = b.z - tv.group.position.z, fwd = dx * fx + dz * fz, left = dx * lx + dz * lz;
                        return left > 1.4 && left < 5.2 && fwd > -5 && fwd < (b.speed > 0.4 ? 30 : 17);
                    });
                    if (!laneBusy) {
                        tv.passTarget = 3.15;
                        want = Math.min(want, 3.2);
                        return;
                    }
                }
                stopIn(d - L - 3.0, 0); // saygili takip mesafesinde korna calmadan bekle
                return;
            }
            stopIn(d - L - 2.0, sp * 0.95);
        });

        // Yanindan gecerken kuyruk da kurtulana kadar serite donulmez
        if (!blockedByWorkingPlayer && tv.passOff > 0.5) {
            const h = tv.group.rotation.y, fx = Math.sin(h), fz = Math.cos(h);
            blockedByWorkingPlayer = bodies.some(b => {
                if (!b.player) return false;
                const dx = b.x - tv.group.position.x, dz = b.z - tv.group.position.z, right = -(dx * fz - dz * fx);
                return right > 0 && right < 5 && Math.abs(dx * fx + dz * fz) < b.half + L + 0.6;
            });
            if (blockedByWorkingPlayer) { tv.passTarget = 3.15; want = Math.min(want, 3.2); }
        }

        if (!blockedByWorkingPlayer) {
            tv.workWait = Math.max(0, (tv.workWait || 0) - dt * 1.5);
            tv.passTarget = 0;
        }
        tv.passOff = (tv.passOff || 0) + ((tv.passTarget || 0) - (tv.passOff || 0)) * Math.min(1, dt * 2.2);

        // Siradaki kavsak
        const pass = P.passes[tv.next];
        let gap = pass.s0 - tv.s;
        if (gap < -P.len / 2) gap += P.len;
        const toLine = gap - L - 0.5;
        if (toLine < v * v / (2 * BRAKE) + 5) {
            if (tryEnter(tv, pass, gap + pass.length + L)) tv.next = (tv.next + 1) % P.passes.length;
            else stopIn(toLine);
        }

        const dv = want - v;
        tv.speed = Math.max(0, v + (dv > 0 ? Math.min(dv, ACC * dt) : Math.max(dv, -BRAKE_MAX * dt)));
        if (want < 0.12 && tv.speed < 0.25) tv.speed = 0;
        tv.brakeMat.color.setHex(dv < -0.25 || tv.speed < 0.05 ? 0xff2222 : 0x7f1d1d);
        tv.s = wrap(P, tv.s + tv.speed * dt);

        for (let i = tv.held.length - 1; i >= 0; i--) {               // cikilan kavsagi birak
            const h = tv.held[i];
            let past = tv.s - (h.pass.s0 + h.pass.length) - L + 0.6;
            if (past < -P.len / 2) past += P.len; else if (past > P.len / 2) past -= P.len;
            if (past > 0) { h.pass.node.holders.splice(h.pass.node.holders.indexOf(h), 1); tv.held.splice(i, 1); }
        }
        pose(tv);
    }

    function update(dt) {
        clockT += dt;
        playerStill = Math.abs(vehicle.speed) < 1.5 ? playerStill + dt : 0;
        playerParked = playerStill > 5 && !state.isAnimating;
        collectBodies();
        for (let i = 0; i < trafficVehicles.length; i++) drive(trafficVehicles[i], dt);
        nodes.forEach(nd => { for (let i = nd.queue.length - 1; i >= 0; i--) if (nd.queue[i].seen < clockT) nd.queue.splice(i, 1); });
    }
    return { build, place, update, nodes, paths };
})();
