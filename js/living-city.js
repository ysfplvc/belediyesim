/**
 * ============================================================
 * 5B. LIVING CITY: 16 AI TRAFFIC VEHICLES + 24 PEDESTRIANS
 *     Lane-following cars brake for obstacles & react to horn
 * ============================================================
 */
function buildLivingCity(roadCoords, blockCenters) {
    trafficVehicles = [];
    pedestrians = [];

    const carColors = [0xdc2626, 0x2563eb, 0xf8fafc, 0x334155, 0xf59e0b, 0x0f766e, 0x64748b, 0x7c2d12];
    const glassMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.15, metalness: 0.3 });
    const tireMat = new THREE.MeshStandardMaterial({ color: 0x181a1d, roughness: 0.88 });
    const wheelGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.22, 10);
    wheelGeo.rotateZ(Math.PI / 2);

    // 16 AI Traffic Vehicles looping smoothly on RIGHT-HAND lanes (Turkish traffic rules!)
    // axis 'z': South (+Z, dir=1) -> right lane is -X (-3.1); North (-Z, dir=-1) -> right lane is +X (+3.1)
    // axis 'x': East (+X, dir=1)  -> right lane is +Z (+3.1); West (-X, dir=-1)  -> right lane is -Z (-3.1)
    const laneConfigs = [
        { axis: 'z', road: -48, laneOff: -3.1, dir: 1, pos: -70, type: 'sedan' },
        { axis: 'z', road: -48, laneOff:  3.1, dir: -1, pos: 50, type: 'van' },
        { axis: 'z', road: 0,   laneOff: -3.1, dir: 1, pos: -80, type: 'hatch' },
        { axis: 'z', road: 0,   laneOff:  3.1, dir: -1, pos: 78, type: 'sedan' },
        { axis: 'z', road: 48,  laneOff: -3.1, dir: 1, pos: -30, type: 'van' },
        { axis: 'z', road: 48,  laneOff:  3.1, dir: -1, pos: 64, type: 'hatch' },
        { axis: 'z', road: 96,  laneOff: -3.1, dir: 1, pos: -86, type: 'sedan' },
        { axis: 'z', road: -96, laneOff:  3.1, dir: -1, pos: 40, type: 'sedan' },
        { axis: 'x', road: -48, laneOff:  3.1, dir: 1, pos: -60, type: 'sedan' },
        { axis: 'x', road: -48, laneOff: -3.1, dir: -1, pos: 70, type: 'van' },
        { axis: 'x', road: 0,   laneOff:  3.1, dir: 1, pos: -82, type: 'hatch' },
        { axis: 'x', road: 0,   laneOff: -3.1, dir: -1, pos: 68, type: 'sedan' },
        { axis: 'x', road: 48,  laneOff:  3.1, dir: 1, pos: -40, type: 'sedan' },
        { axis: 'x', road: 48,  laneOff: -3.1, dir: -1, pos: 80, type: 'hatch' },
        { axis: 'x', road: -96, laneOff:  3.1, dir: 1, pos: -10, type: 'van' },
        { axis: 'x', road: 96,  laneOff: -3.1, dir: -1, pos: 10, type: 'sedan' }
    ];

    laneConfigs.forEach((cfg, idx) => {
        const g = new THREE.Group();
        const bodyMat = new THREE.MeshStandardMaterial({
            color: carColors[idx % carColors.length], roughness: 0.35, metalness: 0.28
        });

        const len = cfg.type === 'van' ? 4.6 : (cfg.type === 'hatch' ? 3.8 : 4.3);
        const bodyH = cfg.type === 'van' ? 1.55 : 0.72;
        const body = new THREE.Mesh(new THREE.BoxGeometry(1.86, bodyH, len), bodyMat);
        body.position.y = 0.36 + bodyH / 2;
        body.castShadow = true;
        body.receiveShadow = true;
        g.add(body);

        if (cfg.type !== 'van') {
            const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.58, len * 0.54), glassMat);
            cabin.position.set(0, 1.32, -0.15);
            g.add(cabin);
        } else {
            const ws = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.58, 0.14), glassMat);
            ws.position.set(0, 1.48, len / 2 - 0.04);
            g.add(ws);
        }

        // Wheels
        [[-0.86, len * 0.31], [0.86, len * 0.31], [-0.86, -len * 0.31], [0.86, -len * 0.31]].forEach(([wx, wz]) => {
            const w = new THREE.Mesh(wheelGeo, tireMat);
            w.position.set(wx, 0.32, wz);
            g.add(w);
        });

        // Glowing brake lights & headlights
        const brakeMat = new THREE.MeshBasicMaterial({ color: 0x7f1d1d });
        [-0.64, 0.64].forEach(lx => {
            const bl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 0.06), brakeMat);
            bl.position.set(lx, 0.78, -len / 2 - 0.02);
            g.add(bl);
            const hl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 0.06), new THREE.MeshBasicMaterial({ color: 0xfff5d6 }));
            hl.position.set(lx, 0.72, len / 2 + 0.02);
            g.add(hl);
        });

        if (cfg.axis === 'z') {
            g.position.set(cfg.road + cfg.laneOff, 0, cfg.pos);
            g.rotation.y = cfg.dir > 0 ? 0 : Math.PI;
        } else {
            g.position.set(cfg.pos, 0, cfg.road + cfg.laneOff);
            g.rotation.y = cfg.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
        }
        scene.add(g);

        const col = addCircleCollider(g.position.x, g.position.z, 2.0, 1.7, false, true);
        trafficVehicles.push({
            group: g,
            collider: col,
            axis: cfg.axis,
            road: cfg.road,
            laneOff: cfg.laneOff,
            dir: cfg.dir,
            baseSpeed: 6.2 + (idx % 4) * 1.1,
            speed: 5.5,
            brakeMat,
            hornPanicTimer: 0
        });
    });

    // 24 Articulated Walking Pedestrians on City Sidewalks (proper hips, legs, arms, shoes, hair!)
    const shirtColors = [0x991b1b, 0x1e40af, 0x166534, 0xb45309, 0x4c1d95, 0x334155, 0x0f766e, 0x7c2d12];
    const pantColors = [0x1e293b, 0x27272a, 0x312e81, 0x3f3f46];
    const hairColors = [0x1f1916, 0x3b2a1e, 0x523c28, 0x262626];
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xdca57d, roughness: 0.68 });
    const shoeMat = new THREE.MeshStandardMaterial({ color: 0x18191c, roughness: 0.90 });

    for (let i = 0; i < 24; i++) {
        const bx = blockCenters[i % blockCenters.length];
        const bz = blockCenters[Math.floor(i / blockCenters.length) % blockCenters.length];
        const edge = i % 4;
        const pg = new THREE.Group();
        const sMat = new THREE.MeshStandardMaterial({ color: shirtColors[i % shirtColors.length], roughness: 0.78 });
        const pMat = new THREE.MeshStandardMaterial({ color: pantColors[i % pantColors.length], roughness: 0.88 });
        const hMat = new THREE.MeshStandardMaterial({ color: hairColors[i % hairColors.length], roughness: 0.90 });

        // Pelvis & sculpted torso (grounded properly so shoes touch y = 0 in local space!)
        const pelvis = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.15, 0.16, 10), pMat);
        pelvis.position.y = 0.86;
        pelvis.scale.set(1.05, 1, 0.72);
        pg.add(pelvis);

        const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.15, 0.50, 12), sMat);
        torso.position.y = 1.18;
        torso.scale.set(1.05, 1, 0.70);
        torso.castShadow = true;
        pg.add(torso);

        // Neck, head & hair cap
        const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.058, 0.09, 8), skinMat);
        neck.position.y = 1.47;
        pg.add(neck);
        const head = new THREE.Mesh(new THREE.SphereGeometry(0.108, 12, 10), skinMat);
        head.position.y = 1.60;
        head.scale.set(0.92, 1.08, 0.95);
        head.castShadow = true;
        pg.add(head);
        const hair = new THREE.Mesh(new THREE.SphereGeometry(0.112, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.58), hMat);
        hair.position.set(0, 1.62, -0.01);
        pg.add(hair);

        // Properly hinged Legs pivoting from Hip Joint (y = 0.82) -> NEVER detach from torso!
        function makePedLeg(sx) {
            const hip = new THREE.Group();
            hip.position.set(sx * 0.088, 0.82, 0);
            const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.048, 0.74, 8), pMat);
            leg.position.y = -0.37;
            leg.castShadow = true;
            hip.add(leg);
            const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.08, 0.19), shoeMat);
            shoe.position.set(0, -0.78, 0.035);
            hip.add(shoe);
            pg.add(hip);
            return hip;
        }
        const legL = makePedLeg(-1);
        const legR = makePedLeg(1);

        // Properly hinged Arms pivoting from Shoulder Joint (y = 1.38)
        function makePedArm(sx) {
            const sh = new THREE.Group();
            sh.position.set(sx * 0.215, 1.38, 0);
            const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.038, 0.44, 8), sMat);
            sleeve.position.y = -0.22;
            sh.add(sleeve);
            const hand = new THREE.Mesh(new THREE.SphereGeometry(0.04, 6, 6), skinMat);
            hand.position.y = -0.46;
            sh.add(hand);
            pg.add(sh);
            return sh;
        }
        const armL = makePedArm(-1);
        const armR = makePedArm(1);

        const isX = edge < 2;
        const off = 16.5 * (edge % 2 === 0 ? 1 : -1);
        const px = isX ? bx - 12 + (i * 5) % 24 : bx + off;
        const pz = isX ? bz + off : bz - 12 + (i * 7) % 24;
        pg.position.set(px, 0.24, pz);
        scene.add(pg);

        pedestrians.push({
            group: pg, legL, legR, armL, armR,
            axis: isX ? 'x' : 'z',
            min: (isX ? bx : bz) - 14.5,
            max: (isX ? bx : bz) + 14.5,
            dir: i % 2 === 0 ? 1 : -1,
            speed: 1.15 + (i % 4) * 0.22,
            phase: Math.random() * Math.PI * 2
        });
    }
}

function notifyTrafficHorn() {
    trafficVehicles.forEach(tv => {
        if (tv.group.position.distanceTo(vehicle.pos) < 22) {
            tv.hornPanicTimer = 1.6;
        }
    });
}

function setTrafficEnabled(enabled) {
    state.trafficEnabled = !!enabled;
    trafficVehicles.forEach(tv => {
        tv.group.visible = state.trafficEnabled;
        tv.collider.active = state.trafficEnabled;
    });
    const btn = document.getElementById('btn-traffic');
    if (btn) {
        btn.innerHTML = state.trafficEnabled
            ? '<span>🚗</span><span id="traffic-label" class="hidden sm:inline text-emerald-300">Trafik: Açık</span>'
            : '<span>🚫</span><span id="traffic-label" class="hidden sm:inline text-slate-400">Trafik: Kapalı</span>';
    }
}

function toggleTraffic() {
    setTrafficEnabled(!state.trafficEnabled);
}

function updateLivingCity(dt) {
    // Update AI Traffic Vehicles only when traffic is enabled
    if (state.trafficEnabled) {
    trafficVehicles.forEach(tv => {
        const pos = tv.group.position;
        const fwdX = Math.sin(tv.group.rotation.y);
        const fwdZ = Math.cos(tv.group.rotation.y);

        // Check distance to player truck ahead
        let mustBrake = false;
        const toPlayerX = vehicle.pos.x - pos.x;
        const toPlayerZ = vehicle.pos.z - pos.z;
        const pDot = toPlayerX * fwdX + toPlayerZ * fwdZ;
        const pSide = Math.abs(-toPlayerX * fwdZ + toPlayerZ * fwdX);
        if (pDot > 0.5 && pDot < 12.0 && pSide < 3.4) mustBrake = true;

        // Check other AI vehicles ahead
        if (!mustBrake) {
            for (let j = 0; j < trafficVehicles.length; j++) {
                const other = trafficVehicles[j];
                if (other === tv) continue;
                const ox = other.group.position.x - pos.x;
                const oz = other.group.position.z - pos.z;
                const oDot = ox * fwdX + oz * fwdZ;
                const oSide = Math.abs(-ox * fwdZ + oz * fwdX);
                if (oDot > 0.5 && oDot < 10.5 && oSide < 2.6) { mustBrake = true; break; }
            }
        }

        const speedMult = tv.hornPanicTimer > 0 ? 1.35 : 1.0;
        if (tv.hornPanicTimer > 0) tv.hornPanicTimer -= dt;

        const targetSpd = mustBrake ? 0 : tv.baseSpeed * speedMult;
        tv.speed += (targetSpd - tv.speed) * Math.min(1, dt * (mustBrake ? 9.0 : 3.2));
        tv.brakeMat.color.setHex(mustBrake ? 0xff2222 : 0x7f1d1d);

        if (tv.axis === 'z') {
            pos.z += tv.dir * tv.speed * dt;
            if (pos.z > 106) pos.z = -106;
            if (pos.z < -106) pos.z = 106;
        } else {
            pos.x += tv.dir * tv.speed * dt;
            if (pos.x > 104) pos.x = -104;
            if (pos.x < -104) pos.x = 104;
        }
        tv.collider.cx = pos.x;
        tv.collider.cz = pos.z;
    });
    }

    // Update Walking Pedestrians
    pedestrians.forEach(p => {
        const move = p.speed * dt;
        p.phase += move * 4.2;
        if (p.axis === 'x') {
            p.group.position.x += p.dir * move;
            if (p.group.position.x > p.max) p.dir = -1;
            if (p.group.position.x < p.min) p.dir = 1;
            p.group.rotation.y = p.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
        } else {
            p.group.position.z += p.dir * move;
            if (p.group.position.z > p.max) p.dir = -1;
            if (p.group.position.z < p.min) p.dir = 1;
            p.group.rotation.y = p.dir > 0 ? 0 : Math.PI;
        }
        const s = Math.sin(p.phase);
        p.legL.rotation.x = s * 0.52;
        p.legR.rotation.x = -s * 0.52;
        if (p.armL) p.armL.rotation.x = -s * 0.42;
        if (p.armR) p.armR.rotation.x = s * 0.42;
        p.group.position.y = 0.24 + Math.abs(Math.cos(p.phase)) * 0.025;
    });
}
