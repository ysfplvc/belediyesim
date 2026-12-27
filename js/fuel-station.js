/**
 * ============================================================
 * 5E. AKARYAKIT ISTASYONU (-24, 72): ortada tek sira pompa adasi, iki yaninda birer serit,
 *     pompaci, tabanca ve fizikli hortum.
 *     Hortumun bir ucu her karede pompaya, diger ucu tabancaya baglidir (asla ayrilmaz).
 * ============================================================
 */
const FUEL_ISLAND = Object.freeze({
    z: -2.0,                 // ada merkezi (blok merkezine gore)
    pumpZ: Object.freeze([-2.4, 0, 2.4]),
    halfW: 1.15, halfL: 5.1, topY: 0.47, groundY: 0.26,
    reach: 5.2               // pompadan depo agzina en fazla uzaklik (m)
});
// Araclarin yakit depo agzi (arac yerel konumu; sol +x, sag -x)
const FUEL_FILLERS = Object.freeze({
    garbage:  { x: 1.20, y: 0.80, zL: 0.75, zR: 0.55 },
    sweeper:  { x: 1.20, y: 0.80, zL: 1.05, zR: 1.05 },
    snowplow: { x: 1.20, y: 0.80, zL: 0.70, zR: 0.40 },
    bus:      { x: 1.235, y: 0.80, zL: 1.25, zR: 0.87 },
    asphalt:  { x: 1.02,  y: 0.90, zL: 0.80, zR: 0.52 },
    bucket:   { x: 1.02,  y: 0.90, zL: 0.80, zR: 0.52 },
    fire:     { x: 1.02,  y: 0.90, zL: 0.80, zR: 0.52 },
    tow:      { x: 1.02,  y: 0.80, zL: 0.80, zR: 0.52 }
});
const _FN = Object.freeze({ tail: -0.17, tip: 0.27, depth: 0.12 });   // tabancanin arka ucu, namlu ucu, depoya giren kisim

function buildFuelStation(bx, bz) {
    const iz = bz + FUEL_ISLAND.z;
    const apron = new THREE.Mesh(
        new THREE.BoxGeometry(33, 0.04, 33),
        new THREE.MeshStandardMaterial({ color: _dLin(0x565b61), roughness: 0.88 })
    );
    apron.position.set(bx, 0.25, bz);
    apron.receiveShadow = true;
    scene.add(apron);

    // Adanin iki yanindaki dolum seritleri: sari zemin + cizgiler (2 cizim)
    const lanes = [], lines = [];
    [-1, 1].forEach(s => {
        const p = new THREE.PlaneGeometry(4.4, 10); p.rotateX(-Math.PI / 2); p.translate(bx + s * 3.9, 0.285, iz); lanes.push(p);
        [1.6, 6.2].forEach(x => { const l = new THREE.PlaneGeometry(0.18, 10); l.rotateX(-Math.PI / 2); l.translate(bx + s * x, 0.288, iz); lines.push(l); });
    });
    scene.add(new THREE.Mesh(_mergeLocalGeos(lanes), new THREE.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.13, depthWrite: false })));
    const yellowMat = new THREE.MeshStandardMaterial({ color: _dLin(0xfbbf24), roughness: 0.4 });
    scene.add(new THREE.Mesh(_mergeLocalGeos(lines), yellowMat));

    // Tavan
    const steelMat = new THREE.MeshStandardMaterial({ color: _dLin(0xe2e8f0), metalness: 0.35, roughness: 0.45 });
    const redMat = new THREE.MeshStandardMaterial({ color: _dLin(0xb91c1c), roughness: 0.38 });
    const canopyY = 5.9;
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(19, 0.95, 13), redMat);
    canopy.position.set(bx, canopyY, iz);
    canopy.castShadow = true; canopy.receiveShadow = true;
    scene.add(canopy);
    const fasciaTrim = new THREE.Mesh(new THREE.BoxGeometry(19.2, 0.26, 13.2), yellowMat);
    fasciaTrim.position.set(bx, canopyY - 0.38, iz);
    scene.add(fasciaTrim);
    const ceiling = new THREE.Mesh(new THREE.BoxGeometry(18.2, 0.12, 12.2), steelMat);
    ceiling.position.set(bx, canopyY - 0.50, iz);
    scene.add(ceiling);
    const strips = [-6.0, -2.4, 2.4, 6.0].map(lx => { const g = new THREE.BoxGeometry(0.9, 0.08, 8.6); g.translate(bx + lx, canopyY - 0.56, iz); return g; });
    scene.add(new THREE.Mesh(_mergeLocalGeos(strips), new THREE.MeshBasicMaterial({ color: 0xfff8e1 })));

    const fSignMat = new THREE.MeshStandardMaterial({ map: Tex.fuelSign, emissive: 0x7c2d12, emissiveMap: Tex.fuelSign, emissiveIntensity: 0.35, roughness: 0.38 });
    const fSignN = new THREE.Mesh(new THREE.BoxGeometry(10, 0.95, 0.14), fSignMat);
    fSignN.position.set(bx, canopyY + 0.05, iz - 6.58); scene.add(fSignN);
    const fSignS = fSignN.clone(); fSignS.position.set(bx, canopyY + 0.05, iz + 6.58); fSignS.rotation.y = Math.PI; scene.add(fSignS);
    const fSignE = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.95, 9.2), fSignMat);
    fSignE.position.set(bx + 9.58, canopyY + 0.05, iz); scene.add(fSignE);

    _buildPumpIsland(bx, iz);

    // Market binasi (guney kenari)
    const kiosk = new THREE.Mesh(new THREE.BoxGeometry(16, 3.8, 6.2), new THREE.MeshStandardMaterial({ color: _dLin(0xb4b3ac), roughness: 0.82 }));
    kiosk.position.set(bx, 2.15, bz + 11.5); kiosk.castShadow = true; kiosk.receiveShadow = true; scene.add(kiosk);
    const kRoof = new THREE.Mesh(new THREE.BoxGeometry(16.6, 0.55, 6.8), redMat);
    kRoof.position.set(bx, 4.18, bz + 11.5); scene.add(kRoof);
    const kGlass = new THREE.Mesh(new THREE.BoxGeometry(11.5, 2.2, 0.14), new THREE.MeshStandardMaterial({ color: _dLin(0x22384f), emissive: 0xd99b52, emissiveIntensity: 0.16, roughness: 0.42 }));
    kGlass.position.set(bx, 1.65, bz + 8.38); scene.add(kGlass);
    addAABBCollider(bx, bz + 11.5, 16.4, 6.6, 4.2, true, true);

    // Yol kenari totemi
    const totemPole = new THREE.Mesh(new THREE.BoxGeometry(0.45, 7.2, 0.45), steelMat);
    totemPole.position.set(bx + 14.5, 3.8, bz - 11.5); scene.add(totemPole);
    const totemBox = new THREE.Mesh(new THREE.BoxGeometry(2.6, 3.6, 0.55), fSignMat);
    totemBox.position.set(bx + 14.5, 6.2, bz - 11.5); totemBox.rotation.y = Math.PI / 2; scene.add(totemBox);
    addAABBCollider(bx + 14.5, bz - 11.5, 0.8, 0.8, 7.2, false, true);

    lampLightDefs.push({
        x: bx, y: canopyY - 1.1, z: iz,
        color: 0xffe8b8, dayInt: 0.85, duskInt: 0.95, nightInt: 1.25,
        distance: 28, decay: 1.7
    });

    _buildFuelAttendant(bx, iz);
}

// Ada, uc cift yuzlu pompa, tavan direkleri ve koruma demirleri: tek ag + ekranlar
function _buildPumpIsland(bx, iz) {
    const F = FUEL_ISLAND, parts = [], screens = [];
    const box = (w, h, d, x, y, z, hex) => { const g = new THREE.BoxGeometry(w, h, d); g.translate(bx + x, y, iz + z); parts.push({ geo: g, hex: _dLin(hex) }); };
    const rod = (r, h, x, y, z, hex, axis) => { const g = new THREE.CylinderGeometry(r, r, h, 8); if (axis === 'x') g.rotateZ(Math.PI / 2); g.translate(bx + x, y, iz + z); parts.push({ geo: g, hex: _dLin(hex) }); };
    box(F.halfW * 2, 0.21, F.halfL * 2, 0, 0.365, 0, 0x7b8592);
    [-1, 1].forEach(s => {
        box(0.08, 0.214, F.halfL * 2, s * (F.halfW - 0.035), 0.366, 0, 0xfbbf24);
        box(F.halfW * 2, 0.214, 0.08, 0, 0.366, s * (F.halfL - 0.035), 0xfbbf24);
        box(0.46, 5.0, 0.46, 0, 2.95, s * 4.15, 0xcbd5e1);                      // tavan diregi
        [-0.75, 0.75].forEach(x => rod(0.05, 0.85, x, 0.88, s * 4.75, 0xfbbf24)); // koruma demiri
        rod(0.05, 1.60, 0, 1.30, s * 4.75, 0xfbbf24, 'x');
    });
    F.pumpZ.forEach(pz => {
        box(0.60, 1.62, 0.84, 0, 1.28, pz, 0xf1f5f9);
        box(0.64, 0.24, 0.88, 0, 2.20, pz, 0xb91c1c);
        box(0.62, 0.12, 0.86, 0, 0.53, pz, 0x334155);
        [-1, 1].forEach(s => {
            box(0.03, 0.34, 0.60, s * 0.31, 1.83, pz, 0x1f2937);                 // ekran cercevesi
            const g = new THREE.BoxGeometry(0.03, 0.22, 0.46); g.translate(bx + s * 0.318, 1.85, iz + pz); screens.push(g);
            box(0.10, 0.30, 0.17, s * 0.33, 1.52, pz + s * 0.20, 0x111827);      // tabanca yuvasi
            box(0.05, 0.05, 0.05, s * 0.32, 2.02, pz - s * 0.33, 0x475569);      // hortum cikisi
        });
    });
    const m = new THREE.Mesh(_mergeColoredGeos(parts), registerSnowMaterial(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.12 }), {
        label: 'fuelIslandMat (Pompa adasi)', snowColor: 0xdce6f0, snowBlend: 0.12, snowRoughness: 0.8
    }));
    m.name = 'Fuel_Island'; m.castShadow = m.receiveShadow = true;
    scene.add(m);
    scene.add(new THREE.Mesh(_mergeLocalGeos(screens), new THREE.MeshBasicMaterial({ color: 0x38bdf8 })));
    addAABBCollider(bx, iz, 2.6, F.halfL * 2 + 0.2, 5.4, false, true);
}

// Tabanca: +Z namlu yonu, merkez = kabza (el buradan tutar), arka uc (_FN.tail) hortum baglantisi
function _nozzleParts() {
    const cyl = (r0, r1, h, z, y, hex, tilt) => { const g = new THREE.CylinderGeometry(r0, r1, h, 8); g.rotateX(Math.PI / 2 + (tilt || 0)); g.translate(0, y || 0, z); return { geo: g, hex: _dLin(hex) }; };
    const guard = new THREE.TorusGeometry(0.06, 0.009, 5, 10, Math.PI); guard.rotateX(Math.PI); guard.rotateY(Math.PI / 2); guard.translate(0, -0.025, 0.0);
    return [
        cyl(0.028, 0.032, 0.20, -0.02, 0, 0x16a34a), cyl(0.020, 0.024, 0.06, -0.14, 0, 0xb7791f),
        cyl(0.024, 0.024, 0.04, 0.09, 0, 0x334155), cyl(0.0125, 0.015, 0.18, 0.18, 0, 0x94a3b8), { geo: guard, hex: _dLin(0x1f2937) }
    ];
}

function _qFromDir(out, dir) {
    const z = _qFromDir.z, x = _qFromDir.x, y = _qFromDir.y;
    z.copy(dir).normalize(); x.set(0, 1, 0).cross(z);
    if (x.lengthSq() < 1e-6) x.set(1, 0, 0);
    x.normalize(); y.copy(z).cross(x);
    return out.setFromRotationMatrix(_qFromDir.m.makeBasis(x, y, z));
}
_qFromDir.x = new THREE.Vector3(); _qFromDir.y = new THREE.Vector3(); _qFromDir.z = new THREE.Vector3(); _qFromDir.m = new THREE.Matrix4();

// ------------------------------------------------------------
// Hortum: uclari sabitlenmis Verlet zinciri + tek boru agi
// ------------------------------------------------------------
class FuelHose {
    constructor(nodes = 22, sides = 6, radius = 0.021) {
        this.n = nodes; this.sides = sides; this.r = radius;
        this.p = Array.from({ length: nodes }, () => new THREE.Vector3());
        this.q = Array.from({ length: nodes }, () => new THREE.Vector3());
        const g = this.geo = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(nodes * sides * 3), 3));
        g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(nodes * sides * 3), 3));
        const idx = [];
        for (let i = 0; i < nodes - 1; i++) for (let k = 0; k < sides; k++) {
            const a = i * sides + k, b = i * sides + (k + 1) % sides, c = a + sides, d = b + sides;
            idx.push(a, b, c, b, d, c);
        }
        g.setIndex(idx);
        this.acc = 0;
    }
    lay(a, b) { for (let i = 0; i < this.n; i++) { this.p[i].lerpVectors(a, b, i / (this.n - 1)); this.q[i].copy(this.p[i]); } }
    // a: pompa cikisi, b: tabancanin arka ucu, bDir: tabancadan disari yon, clamp: engel siniri
    step(dt, a, b, bDir, len, clamp) {
        const n = this.n, seg = len / (n - 1), H = 1 / 60, v = FuelHose._v;
        this.acc = Math.min(this.acc + dt, 0.1);
        while (this.acc >= H - 1e-5) {
            this.acc -= H;
            for (let i = 1; i < n - 1; i++) {
                const p = this.p[i], q = this.q[i];
                v.subVectors(p, q).multiplyScalar(0.95);
                q.copy(p); p.add(v); p.y -= 9.8 * H * H;
            }
            for (let it = 0; it < 24; it++) {
                this._pin(a, b, bDir, seg);
                for (let i = 0; i < n - 1; i++) {
                    const p0 = this.p[i], p1 = this.p[i + 1];
                    v.subVectors(p1, p0);
                    const d = v.length() || 1e-6, f0 = i === 0, f1 = i >= n - 3;
                    if (f0 && f1) continue;
                    v.multiplyScalar((d - seg) / d * (f0 || f1 ? 1 : 0.5));
                    if (!f0) p0.add(v);
                    if (!f1) p1.sub(v);
                }
                for (let i = 1; i < n - 2; i++) clamp(this.p[i]);
            }
        }
        this._pin(a, b, bDir, seg);
    }
    _pin(a, b, bDir, seg) {
        const n = this.n;
        this.p[0].copy(a); this.p[n - 1].copy(b); this.p[n - 2].copy(b).addScaledVector(bDir, seg);
    }
    mesh() {                                          // boru yuzeyini dugumlerden yeniden kurar
        const P = this.geo.attributes.position, N = this.geo.attributes.normal, t = FuelHose._t, u = FuelHose._u, w = FuelHose._w;
        for (let i = 0; i < this.n; i++) {
            t.subVectors(this.p[Math.min(this.n - 1, i + 1)], this.p[Math.max(0, i - 1)]).normalize();
            if (i === 0) { u.set(0, 0, 1); if (Math.abs(t.z) > 0.9) u.set(1, 0, 0); }
            u.addScaledVector(t, -u.dot(t)).normalize();
            w.crossVectors(t, u);
            for (let k = 0; k < this.sides; k++) {
                const a = k / this.sides * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), j = i * this.sides + k;
                const nx = u.x * c + w.x * s, ny = u.y * c + w.y * s, nz = u.z * c + w.z * s;
                N.setXYZ(j, nx, ny, nz);
                P.setXYZ(j, this.p[i].x + nx * this.r, this.p[i].y + ny * this.r, this.p[i].z + nz * this.r);
            }
        }
        P.needsUpdate = N.needsUpdate = true;
    }
}
FuelHose._v = new THREE.Vector3(); FuelHose._t = new THREE.Vector3(); FuelHose._u = new THREE.Vector3(); FuelHose._w = new THREE.Vector3();
const FUEL_HOSE_IDLE = 2.15;

function _buildFuelAttendant(bx, iz) {
    const mat = (color, roughness, metalness = 0) => new THREE.MeshStandardMaterial({ color: _dLin(color), roughness, metalness });
    const suitMat = mat(0xb91c1c, 0.72), pantsMat = mat(0x1e293b, 0.82), skinMat = mat(0xe2b18c, 0.7), bootMat = mat(0x111827, 0.75), capMat = mat(0x991b1b, 0.65);
    const vestMat = new THREE.MeshStandardMaterial({ color: _dLin(0xeef200), emissive: 0x3b3e00, emissiveIntensity: 0.2, roughness: 0.55 });
    const grp = new THREE.Group();
    grp.name = 'Fuel_Attendant';
    const add = (parent, geo, m, x, y, z, shadow = true) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = shadow; parent.add(o); return o; };
    const pelvis = new THREE.Group(); pelvis.position.y = 0.92; grp.add(pelvis);
    add(pelvis, new THREE.CylinderGeometry(0.15, 0.14, 0.16, 12).scale(1.12, 1, 0.78), pantsMat, 0, -0.01, 0);
    const makeLeg = sx => {
        const hip = new THREE.Group(); hip.position.set(sx, 0, 0); pelvis.add(hip);
        add(hip, new THREE.CylinderGeometry(0.085, 0.072, 0.44, 12), pantsMat, 0, -0.22, 0);
        const knee = new THREE.Group(); knee.position.y = -0.44; hip.add(knee);
        add(knee, new THREE.CylinderGeometry(0.070, 0.056, 0.42, 12), pantsMat, 0, -0.20, 0);
        const foot = new THREE.Group(); foot.position.y = -0.42; knee.add(foot);
        add(foot, new THREE.BoxGeometry(0.11, 0.09, 0.25), bootMat, 0, -0.012, 0.05);
        return { hip, knee, foot };
    };
    const legL = makeLeg(0.10), legR = makeLeg(-0.10);
    const torso = new THREE.Group(); pelvis.add(torso);
    add(torso, new THREE.CylinderGeometry(0.19, 0.155, 0.50, 14).scale(1.08, 1, 0.66), suitMat, 0, 0.27, 0);
    add(torso, new THREE.CylinderGeometry(0.194, 0.170, 0.34, 14).scale(1.10, 1, 0.71), vestMat, 0, 0.25, 0, false);
    add(torso, new THREE.CylinderGeometry(0.055, 0.06, 0.10, 12), skinMat, 0, 0.555, 0, false);
    const head = new THREE.Group(); head.position.y = 0.68; torso.add(head);
    add(head, new THREE.SphereGeometry(0.115, 16, 14).scale(0.92, 1.12, 1), skinMat, 0, 0, 0);
    add(head, new THREE.CylinderGeometry(0.108, 0.122, 0.09, 16), capMat, 0, 0.085, 0, false);
    add(head, new THREE.BoxGeometry(0.15, 0.018, 0.12), capMat, 0, 0.048, 0.13, false);
    const makeArm = sx => {
        const sh = new THREE.Group(); sh.position.set(sx, 0.46, 0); torso.add(sh);
        add(sh, new THREE.SphereGeometry(0.066, 10, 8), suitMat, 0, 0, 0, false);
        add(sh, new THREE.CylinderGeometry(0.060, 0.048, 0.30, 12), suitMat, 0, -0.15, 0);
        const el = new THREE.Group(); el.position.y = -0.30; sh.add(el);
        add(el, new THREE.CylinderGeometry(0.046, 0.036, 0.26, 12), skinMat, 0, -0.13, 0);
        add(el, new THREE.SphereGeometry(0.044, 10, 8), skinMat, 0, -0.27, 0, false);
        return { sh, el };
    };
    const armL = makeArm(0.24), armR = makeArm(-0.24);

    // Yuvadaki tabancalar ve hortumlari: +x yuzu icin bir kez hesaplanir, 6 kopya tek cizim
    const F = FUEL_ISLAND;
    const idleA = new THREE.Vector3(0.34, 2.02, -0.33), idleP = new THREE.Vector3(0.50, 1.44, 0.20), idleDir = new THREE.Vector3(-0.72, 0.69, 0).normalize();
    const idleQ = _qFromDir(new THREE.Quaternion(), idleDir);
    const idleTail = idleP.clone().addScaledVector(idleDir, _FN.tail);
    const rope = new FuelHose();
    rope.lay(idleA, idleTail);
    const clampIdle = p => { if (p.x < 0.36) p.x = 0.36; if (p.y < 0.50) p.y = 0.50; };
    const back = idleDir.clone().negate();
    for (let i = 0; i < 400; i++) rope.step(1 / 60, idleA, idleTail, back, FUEL_HOSE_IDLE, clampIdle);
    rope.mesh();
    const idleNodes = rope.p.map(p => p.clone());
    const nozzleGeo = _mergeColoredGeos(_nozzleParts());
    const nozzleMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.25 });
    const hoseMat = mat(0x161a20, 0.62, 0.05);
    const placed = _nozzleParts();
    placed.forEach(pt => pt.geo.applyMatrix4(new THREE.Matrix4().compose(idleP, idleQ, new THREE.Vector3(1, 1, 1))));
    placed.push({ geo: rope.geo.clone(), hex: _dLin(0x161a20) });
    const parked = new THREE.InstancedMesh(_mergeColoredGeos(placed), nozzleMat, F.pumpZ.length * 2);
    parked.name = 'Fuel_Parked_Nozzles'; parked.castShadow = false; parked.receiveShadow = true;
    const slots = [];
    F.pumpZ.forEach(pz => [1, -1].forEach(s => {
        const m = new THREE.Matrix4().makeRotationY(s > 0 ? 0 : Math.PI).setPosition(bx, 0, iz + pz);
        parked.setMatrixAt(slots.length, m);
        const q = new THREE.Quaternion().setFromRotationMatrix(m);
        slots.push({ i: slots.length, s, pz, m, anchor: idleA.clone().applyMatrix4(m), pos: idleP.clone().applyMatrix4(m), quat: q.multiply(idleQ) });
    }));
    scene.add(parked);

    const nozzle = new THREE.Mesh(nozzleGeo, nozzleMat);
    const hoseMesh = new THREE.Mesh(rope.geo, hoseMat);
    nozzle.name = 'Fuel_Nozzle'; hoseMesh.name = 'Fuel_Hose';
    hoseMesh.frustumCulled = false; nozzle.castShadow = hoseMesh.castShadow = true;
    nozzle.visible = hoseMesh.visible = false;
    scene.add(nozzle, hoseMesh);

    // Adanin ustunde, iki pompanin arasinda bekler: kamyon oraya giremez ve iki seride de esit uzakliktadir
    const homePos = new THREE.Vector3(bx, F.topY, iz + (F.pumpZ[0] + F.pumpZ[1]) / 2);
    grp.position.copy(homePos);
    grp.rotation.y = Math.PI / 2;
    scene.add(grp);
    fuelAttendant = {
        group: grp, pelvis, torso, head, armL, armR, legL, legR, nozzle, hoseMesh, rope, parked, slots, idleNodes, homePos,
        cx: bx, cz: iz, phase: 'idle', t: 0, walkPhase: 0, gait: 0, ik: 0, lean: 0, slot: null, side: 1, path: [],
        from: { p: new THREE.Vector3(), q: new THREE.Quaternion() }, hoseLen: FUEL_HOSE_IDLE, msg: ''
    };
}

// Her araca iki yandan yakit agzi (halka + koyu delik) ekler
function addFuelFillers(key, parent) {
    const f = FUEL_FILLERS[key];
    if (!f || !parent) return;
    const parts = [];
    [1, -1].forEach(s => {
        const z = s > 0 ? f.zL : f.zR;
        const cyl = (r, h, x, hex) => { const g = new THREE.CylinderGeometry(r, r, h, 14); g.rotateZ(Math.PI / 2); g.translate(s * x, f.y, z); parts.push({ geo: g, hex: _dLin(hex) }); };
        cyl(0.052, 0.26, f.x - 0.14, 0x9aa3ad);
        cyl(0.066, 0.03, f.x - 0.012, 0xcbd5e1);
        cyl(0.044, 0.006, f.x + 0.004, 0x05070a);
        const cap = new THREE.CylinderGeometry(0.058, 0.058, 0.02, 14); cap.rotateZ(Math.PI / 2); cap.translate(s * (f.x - 0.03), f.y - 0.13, z); parts.push({ geo: cap, hex: _dLin(0x16a34a) });
    });
    const m = new THREE.Mesh(_mergeColoredGeos(parts), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.35 }));
    m.name = 'Fuel_Fillers';
    parent.add(m);
}

function _fillerWorld(side, outP, outN) {
    const f = FUEL_FILLERS[state.activeVehicle] || FUEL_FILLERS.garbage;
    const g = typeof getActiveVehicleSusp === 'function' ? getActiveVehicleSusp() : truckSuspensionGroup;
    g.updateWorldMatrix(true, false);
    outP.set(side * f.x, f.y, side > 0 ? f.zL : f.zR).applyMatrix4(g.matrixWorld);
    outN.set(side, 0, 0).transformDirection(g.matrixWorld);
}

// Aracin durdugu yere uygun pompa yuzunu ve depo tarafini bulur; hicbiri uygun degilse null (yanasmasi gerekir)
const _fpP = new THREE.Vector3(), _fpN = new THREE.Vector3();
function planFuelStop() {
    const fa = fuelAttendant;
    if (!fa) return null;
    let best = null, bd = FUEL_ISLAND.reach;
    [1, -1].forEach(tank => {
        _fillerWorld(tank, _fpP, _fpN);
        const sx = _fpP.x - fa.cx, sz = _fpP.z - fa.cz;
        fa.slots.forEach(sl => {
            if (sx * sl.s < 1.0 && Math.abs(sz) < FUEL_ISLAND.halfL + 0.6) return;        // depo, pompanin bu yuzunde degil
            if (sx * sl.s < -0.5) return;
            const dx = sl.pos.x - _fpP.x, dz = sl.pos.z - _fpP.z, d = Math.hypot(dx, dz);
            if (d >= bd || (dx * _fpN.x + dz * _fpN.z) < 0.30 * d) return;                // cok uzak ya da depo agzi pompaya bakmiyor
            bd = d; best = { slot: sl, tank };
        });
    });
    return best;
}

function startRefuel() {
    const fa = fuelAttendant, plan = planFuelStop();
    if (!fa || !plan || (fa.phase !== 'idle' && fa.phase !== 'home' && fa.phase !== 'wave')) return false;
    fa.slot = plan.slot; fa.tank = plan.tank;
    fa.path = [new THREE.Vector3(fa.cx + fa.slot.s * 0.97, 0, fa.group.position.z), _pumpStand(fa)];
    fa.phase = 'goPump'; fa.t = 0;
    state.isRefueling = true;
    return true;
}
function stopRefuel() {                              // dolum sirasinda oyuncu erken bitirebilir
    if (fuelAttendant && fuelAttendant.phase === 'fueling') { fuelAttendant.phase = 'extract'; fuelAttendant.t = 0; _nozzleFrom(fuelAttendant); }
}
function _pumpStand(fa) {
    // Sag omuz kabza hizasina gelecek sekilde pompaya donuk durur
    return new THREE.Vector3(fa.slot.pos.x + fa.slot.s * 0.47, 0, fa.slot.pos.z - fa.slot.s * 0.22);
}
function _nozzleFrom(fa) { fa.from.p.copy(fa.nozzle.position); fa.from.q.copy(fa.nozzle.quaternion); }

const _fuA = new THREE.Vector3(), _fuB = new THREE.Vector3(), _fuC = new THREE.Vector3(), _fuD = new THREE.Vector3(), _fuE = new THREE.Vector3();
const _fuQ = new THREE.Quaternion(), _fuQ2 = new THREE.Quaternion(), _fuM = new THREE.Matrix4();

// Sag kolu iki kemikli ters kinematikle hedefe uzatir (w: 0 = yuruyus durusu, 1 = tam hedefte)
function _fuelArmIK(fa, target, w) {
    const L1 = 0.30, L2 = 0.27, sh = fa.armR.sh, el = fa.armR.el;
    fa.torso.updateWorldMatrix(true, false);
    const t = _fuA.copy(target).applyMatrix4(_fuM.copy(fa.torso.matrixWorld).invert()).sub(sh.position);
    const d = Math.max(0.12, Math.min(L1 + L2 - 0.004, t.length()));
    const dir = t.normalize();
    const pole = _fuB.set(-0.45, -0.35, -0.85); pole.addScaledVector(dir, -pole.dot(dir)).normalize();
    const cA = (L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), sA = Math.sqrt(Math.max(0, 1 - cA * cA));
    const u = _fuC.copy(dir).multiplyScalar(cA).addScaledVector(pole, sA);               // ust kol yonu
    const f = _fuD.copy(dir).multiplyScalar(d).addScaledVector(u, -L1).multiplyScalar(1 / L2);   // on kol yonu
    const cE = Math.max(-1, Math.min(1, u.dot(f)));
    const z = f.addScaledVector(u, -cE);
    if (z.lengthSq() < 1e-8) z.copy(pole).negate();
    z.normalize();
    const y = u.negate(), x = _fuE.crossVectors(y, z);
    _fuQ.setFromRotationMatrix(_fuM.makeBasis(x, y, z));
    sh.quaternion.slerp(_fuQ, w);
    el.rotation.set(el.rotation.x + (-Math.acos(cE) - el.rotation.x) * w, 0, 0);
}

function updateFuelAttendant(dt, elapsed) {
    const fa = fuelAttendant;
    if (!fa) return;
    const F = FUEL_ISLAND, g = fa.group, P = g.position;
    if (fa.phase === 'idle') {
        const dx = vehicle.pos.x - fa.cx, dz = vehicle.pos.z - fa.cz;
        g.visible = dx * dx + dz * dz < 4900;
        if (!g.visible) return;
    } else g.visible = true;

    fa.t += dt;
    const go = p => { fa.phase = p; fa.t = 0; };
    const status = s => { const el = document.getElementById('status-msg'); if (el) el.textContent = s; };
    const turn = (dx, dz, k) => { if (dx * dx + dz * dz > 1e-6) g.rotation.y = lerpAngle(g.rotation.y, Math.atan2(dx, dz), Math.min(1, dt * k)); };
    const smooth = u => { u = Math.max(0, Math.min(1, u)); return u * u * (3 - 2 * u); };
    let moving = false;
    // Yol noktalarini sirayla gezer; bitince true
    const walk = spd => {
        const tg = fa.path[0];
        if (!tg) return true;
        const dx = tg.x - P.x, dz = tg.z - P.z, d = Math.hypot(dx, dz), st = spd * dt;
        if (d <= Math.max(0.03, st)) { P.x = tg.x; P.z = tg.z; fa.path.shift(); return fa.path.length === 0; }
        P.x += dx / d * st; P.z += dz / d * st;
        turn(dx, dz, 9);
        moving = true;
        const a0 = Math.floor(fa.walkPhase / Math.PI);
        fa.walkPhase += st * 4.4;
        const a1 = Math.floor(fa.walkPhase / Math.PI);
        if (a1 !== a0 && state.weather === 2 && Math.abs(P.x - fa.cx) > F.halfW && typeof SnowField !== 'undefined' && SnowField.ready) {
            const sd = a1 % 2 ? 0.12 : -0.12, c = Math.cos(g.rotation.y), s = Math.sin(g.rotation.y);
            SnowField.carveFootprint(P.x + c * sd, P.z - s * sd, s, c);
        }
        return false;
    };

    // Oyuncu arac degistirir ya da oyunu sifirlarsa is yarida kalmaz: tabanca yerine asilir
    if (!state.isRefueling) {
        if (fa.phase === 'goPump' || fa.phase === 'take') { fa.path = [new THREE.Vector3(fa.cx + fa.slot.s * 0.97, 0, fa.homePos.z), fa.homePos.clone()]; go('home'); }
        else if (fa.phase === 'carry') { fa.path = _backPath(fa); go('back'); _nozzleFrom(fa); }
        else if (fa.phase === 'insert' || fa.phase === 'fueling') { go('extract'); _nozzleFrom(fa); }
    }

    const N = fa.nozzle, held = fa.phase !== 'idle' && fa.phase !== 'goPump' && fa.phase !== 'take' && fa.phase !== 'wave' && fa.phase !== 'home';
    let wantLean = 0, wantIk = held || fa.phase === 'take' ? 1 : 0;
    const carryPose = () => {                        // govdenin saginda, kol asagida
        g.updateWorldMatrix(true, false);
        _fuA.set(-0.31, 0.90, 0.14).applyMatrix4(g.matrixWorld);
        _qFromDir(_fuQ, _fuB.set(0, -0.42, 0.90).transformDirection(g.matrixWorld));
    };
    const tankPose = out => {                        // namlu depo agzinin icinde (out: disari cekilme payi)
        _fillerWorld(fa.tank, _fpP, _fpN);
        _fuB.copy(_fpN).multiplyScalar(-1); _fuB.y -= 0.10; _fuB.normalize();
        _fuA.copy(_fpP).addScaledVector(_fuB, -(_FN.tip - _FN.depth + out));
        _qFromDir(_fuQ, _fuB);
    };
    const place = u => { N.position.lerpVectors(fa.from.p, _fuA, u); N.quaternion.copy(fa.from.q).slerp(_fuQ, u); };

    switch (fa.phase) {
    case 'idle':
        turn(vehicle.pos.x - P.x, vehicle.pos.z - P.z, 2);
        break;
    case 'goPump':
        if (walk(2.3)) go('take');
        break;
    case 'take':
        turn(-fa.slot.s, 0, 10);
        if (fa.t > 0.65) {
            N.position.copy(fa.slot.pos); N.quaternion.copy(fa.slot.quat);
            fa.rope.p.forEach((p, i) => { p.copy(fa.idleNodes[i]).applyMatrix4(fa.slot.m); fa.rope.q[i].copy(p); });
            fa.hoseLen = FUEL_HOSE_IDLE;
            _setParked(fa, false);
            fa.path = _tankPath(fa);
            _nozzleFrom(fa);
            go('carry');
        }
        break;
    case 'carry': {
        const done = fa.t > 0.30 && walk(1.9);               // once tabancayi yuvadan al, sonra yuru
        carryPose(); place(smooth(fa.t / 0.6));
        if (done) { _nozzleFrom(fa); go('insert'); }
        break;
    }
    case 'insert':
    case 'fueling':
    case 'extract': {
        const s = _tankStand(fa);
        P.x += (s.x - P.x) * Math.min(1, dt * 8); P.z += (s.z - P.z) * Math.min(1, dt * 8);
        _fillerWorld(fa.tank, _fpP, _fpN);
        turn(-_fpN.x, -_fpN.z, 10);
        if (fa.phase === 'insert') {
            if (fa.t < 0.75) { tankPose(0.20); place(smooth(fa.t / 0.75)); }
            else { tankPose(0.20 * (1 - smooth((fa.t - 0.75) / 0.35))); N.position.copy(_fuA); N.quaternion.copy(_fuQ); if (fa.t > 1.12) { go('fueling'); if (typeof audio.playFuelPump === 'function') audio.playFuelPump(); } }
        } else if (fa.phase === 'fueling') {
            tankPose(0); N.position.copy(_fuA); N.quaternion.copy(_fuQ);
        } else {
            tankPose(0.20 * smooth(fa.t / 0.35)); N.position.copy(_fuA); N.quaternion.copy(_fuQ);
            if (fa.t > 0.38) {
                if (state.isRefueling) {
                    state.isRefueling = false;       // tabanca cikmadan arac hareket edemez
                    audio.playAirBrake();
                    status(state.fuel >= 99.5 ? '✅ Yakıt deposu tamamen dolduruldu (%100)! İyi yolculuklar.' : '✅ Yakıt alımı bitti (%' + Math.round(state.fuel) + '). İyi yolculuklar.');
                }
                _nozzleFrom(fa);
                fa.path = _backPath(fa);
                go('back');
            }
        }
        break;
    }
    case 'back': {
        const done = fa.t > 0.35 && walk(1.9);               // once dogrul, sonra yuru
        carryPose(); place(smooth(fa.t / 0.75));
        if (done) { _nozzleFrom(fa); go('hang'); }
        break;
    }
    case 'hang':
        turn(-fa.slot.s, 0, 10);
        _fuA.copy(fa.slot.pos); _fuQ.copy(fa.slot.quat);
        place(smooth((fa.t - 0.15) / 0.65));
        if (fa.t > 1.15) { _setParked(fa, true); go('wave'); }
        break;
    case 'wave':
        turn(vehicle.pos.x - P.x, vehicle.pos.z - P.z, 7);
        if (fa.t > 1.5) { fa.path = [new THREE.Vector3(fa.cx + fa.slot.s * 0.97, 0, fa.homePos.z), fa.homePos.clone()]; go('home'); }
        break;
    case 'home':
        if (walk(2.0)) go('idle');
        break;
    }

    // Ada kaldirimina yumusak cikis / inis
    const onIsland = Math.abs(P.x - fa.cx) < F.halfW + 0.06 && Math.abs(P.z - fa.cz) < F.halfL + 0.06;
    P.y += ((onIsland ? F.topY : F.groundY) - P.y) * Math.min(1, dt * 11);

    // Govde: yuruyus genligi yumusakca acilir kapanir (duruslar arasinda sicrama olmaz)
    const k = Math.min(1, dt * 9);
    fa.gait += ((moving ? 1 : 0) - fa.gait) * k;
    fa.ik += (wantIk - fa.ik) * Math.min(1, dt * 10);
    if (wantIk && fa.ik > 0.985) fa.ik = 1;
    const handT = fa.phase === 'take' ? fa.slot.pos : N.position;
    if (wantIk) {
        // Kabza asagidaysa govde one egilir: omuz hedefe yetisene kadar
        const c = Math.cos(g.rotation.y), s = Math.sin(g.rotation.y);
        const rx = handT.x - P.x, rz = handT.z - P.z, lx = rx * c - rz * s + 0.24, lz = rx * s + rz * c, ly = handT.y - P.y - 0.92;
        for (let a = 0; a <= 1.05; a += 0.05) { wantLean = a; if (Math.hypot(lx, ly + 0.10 * a - 0.46 * Math.cos(a), lz - 0.46 * Math.sin(a)) < 0.545) break; }
    }
    fa.lean += (wantLean - fa.lean) * Math.min(1, dt * 7);
    const sn = Math.sin(fa.walkPhase), a = fa.gait, bend = fa.lean * 0.42;
    const legs = (leg, ph) => {
        const kn = Math.max(0, -Math.sin(fa.walkPhase + ph + 0.6)) * 0.75 * a + bend * 1.35;
        const hp = -Math.sin(fa.walkPhase + ph) * 0.46 * a - bend * 0.67;
        leg.hip.rotation.x = hp; leg.knee.rotation.x = kn; leg.foot.rotation.x = -hp - kn;
        return 0.44 * Math.cos(hp) + 0.42 * Math.cos(hp + kn);
    };
    const reachL = legs(fa.legL, 0), reachR = legs(fa.legR, Math.PI);
    fa.pelvis.position.y = 0.06 + Math.max(reachL, reachR) + Math.sin(elapsed * 2.2) * 0.004 * (1 - a);     // basan ayak hep yerde
    fa.torso.rotation.x = fa.lean + 0.04 * a;
    fa.head.rotation.x = -fa.lean * 0.35;
    fa.armL.sh.rotation.set(sn * 0.42 * a - fa.lean * 0.5, 0, 0.09);
    fa.armL.el.rotation.x = -0.14 - 0.22 * a;
    const wave = fa.phase === 'wave' ? smooth(Math.min(fa.t / 0.35, (1.5 - fa.t) / 0.35)) : 0;
    fa.armR.sh.rotation.set(-sn * 0.42 * a * (1 - wave), 0, -0.09 - wave * (2.35 + Math.sin(fa.t * 9) * 0.22));
    fa.armR.el.rotation.set(-0.14 - 0.22 * a - wave * 0.4, 0, 0);
    if (fa.ik > 0.01 && fa.phase !== 'wave') { g.updateWorldMatrix(true, false); _fuelArmIK(fa, handT, smooth(fa.ik)); }

    // Hortum
    if (held && fa.phase !== 'wave') {
        const back = _fuB.set(0, 0, -1).applyQuaternion(N.quaternion), tail = _fuA.copy(N.position).addScaledVector(back, -_FN.tail);
        const want = Math.max(FUEL_HOSE_IDLE, fa.slot.anchor.distanceTo(tail) * 1.10 + 0.55);
        fa.hoseLen += (want - fa.hoseLen) * Math.min(1, dt * 5);          // makarali hortum: gerektigi kadar uzar
        const sd = fa.slot.s;
        fa.rope.step(dt, fa.slot.anchor, tail, back, fa.hoseLen, p => {
            const ox = (p.x - fa.cx) * sd, inL = Math.abs(p.z - fa.cz) < F.halfL;
            if (inL && ox < 0.36) p.x = fa.cx + sd * 0.36;
            const gy = (inL && Math.abs(p.x - fa.cx) < F.halfW ? F.topY : F.groundY + 0.03) + 0.022;
            if (p.y < gy) p.y = gy;
            const l = worldToTruckLocalXZ(p);
            if (Math.abs(l.x) < 1.27 && l.z > -4.0 && l.z < 3.7 && p.y > 0.45) { const w = truckLocalToWorldXZ(fa.tank * 1.27, l.z); p.x = w.x; p.z = w.z; }
        });
        fa.rope.mesh();
    }
}

function _setParked(fa, on) {
    fa.parked.setMatrixAt(fa.slot.i, on ? fa.slot.m : _fuM.makeScale(0, 0, 0));
    fa.parked.instanceMatrix.needsUpdate = true;
    fa.nozzle.visible = fa.hoseMesh.visible = !on;
}
// Depo agzinin onunde, sag omuz kabza hizasinda; araca donuk
function _tankStand(fa) {
    _fillerWorld(fa.tank, _fpP, _fpN);
    const d = _FN.tip - _FN.depth + 0.47;
    return new THREE.Vector3(_fpP.x + _fpN.x * d + _fpN.z * 0.20, 0, _fpP.z + _fpN.z * d - _fpN.x * 0.20);
}
function _tankPath(fa) {
    const s = _tankStand(fa), out = [], side = fa.cx + fa.slot.s * 0.97;
    if (Math.abs(s.z - fa.cz) > FUEL_ISLAND.halfL) out.push(new THREE.Vector3(side, 0, fa.cz + Math.sign(s.z - fa.cz) * (FUEL_ISLAND.halfL + 0.1)));
    out.push(s);
    return out;
}
function _backPath(fa) {
    const out = [_pumpStand(fa)];
    if (Math.abs(fa.group.position.z - fa.cz) > FUEL_ISLAND.halfL) out.unshift(new THREE.Vector3(fa.cx + fa.slot.s * 0.97, 0, fa.cz + Math.sign(fa.group.position.z - fa.cz) * (FUEL_ISLAND.halfL + 0.1)));
    return out;
}
