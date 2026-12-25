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
    const tireMat = attachWinterWeatheringShader(new THREE.MeshStandardMaterial({ color: 0x181a1d, roughness: 0.88 }), {
        splashMaxY: 0.65, splashStrength: 0.65, snowTopStrength: 0.18, isTire: true, tag: 'ai_tire'
    });
    const wheelGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.22, 10);
    wheelGeo.rotateZ(Math.PI / 2);
    const carShadowMat = new THREE.MeshBasicMaterial({
        map: Tex.contactShadow, transparent: true, opacity: 0.88, depthWrite: false,
        polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4
    });
    const pedShadowGeo = new THREE.PlaneGeometry(0.76, 0.76);
    pedShadowGeo.rotateX(-Math.PI / 2);
    const pedShadowMat = new THREE.MeshBasicMaterial({
        map: Tex.contactShadow, transparent: true, opacity: 0.72, depthWrite: false
    });

    // 16 AI Traffic Vehicles driving CONTINUOUS CLOSED RECTANGULAR CITY LOOPS (Turkish right-hand lanes!)
    // ZERO edge teleporting, ZERO vanishing or popping into the map!
    const makeCWLoop = (xMin, xMax, zMin, zMax) => ([
        { x: xMin + 3.1, z: zMax - 3.1 },
        { x: xMin + 3.1, z: zMin + 3.1 },
        { x: xMax - 3.1, z: zMin + 3.1 },
        { x: xMax - 3.1, z: zMax - 3.1 }
    ]);
    const makeCCWLoop = (xMin, xMax, zMin, zMax) => ([
        { x: xMin - 3.1, z: zMin - 3.1 },
        { x: xMin - 3.1, z: zMax + 3.1 },
        { x: xMax + 3.1, z: zMax + 3.1 },
        { x: xMax + 3.1, z: zMin - 3.1 }
    ]);
    const loops = [
        makeCWLoop(-96, 96, -96, 96),
        makeCCWLoop(-96, 96, -96, 96),
        makeCWLoop(0, 48, 0, 48),
        makeCCWLoop(0, 96, 0, 96),
        makeCWLoop(-96, 0, -96, 0),
        makeCWLoop(0, 96, -96, 0),
        makeCCWLoop(-96, 0, 0, 96),
        makeCWLoop(48, 96, 0, 96)
    ];
    const carTypes = ['sedan', 'hatch', 'van', 'sedan'];
    const laneConfigs = [];
    loops.forEach((wp, li) => {
        // 2 cars spaced neatly on opposite corners of each closed loop = 16 circulating cars!
        laneConfigs.push({ loop: wp, wpIdx: 0, tFrac: 0.25, type: carTypes[li % carTypes.length] });
        laneConfigs.push({ loop: wp, wpIdx: 2, tFrac: 0.35, type: carTypes[(li + 1) % carTypes.length] });
    });

    laneConfigs.forEach((cfg, idx) => {
        const g = new THREE.Group();
        const bodyMat = attachWinterWeatheringShader(new THREE.MeshStandardMaterial({
            color: carColors[idx % carColors.length], roughness: 0.28, metalness: 0.38, envMapIntensity: 1.25
        }), { splashMaxY: 0.68, splashStrength: 0.72, snowTopStrength: 0.68, tag: 'ai_car' });
        const trimMat = new THREE.MeshStandardMaterial({ color: 0x1e242b, roughness: 0.65, metalness: 0.3 });
        const rimMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.28, metalness: 0.82 });

        // Sculpted Aerodynamic Mid-Poly Side Profile using ExtrudeGeometry + Bevels!
        const sh = new THREE.Shape();
        let len = 4.35;
        let width = 1.72;
        if (cfg.type === 'sedan') {
            len = 4.45;
            sh.moveTo(-2.22, 0.34); sh.lineTo(2.22, 0.34);
            sh.lineTo(2.20, 0.72);  sh.quadraticCurveTo(2.12, 0.88, 1.85, 0.90);
            sh.lineTo(1.06, 0.94);  sh.lineTo(0.46, 1.46);
            sh.lineTo(-0.74, 1.46); sh.lineTo(-1.38, 0.98);
            sh.lineTo(-2.08, 0.92); sh.lineTo(-2.22, 0.74);
            sh.closePath();
        } else if (cfg.type === 'hatch') {
            len = 3.92;
            sh.moveTo(-1.96, 0.34); sh.lineTo(1.96, 0.34);
            sh.lineTo(1.94, 0.76);  sh.quadraticCurveTo(1.86, 0.92, 1.58, 0.94);
            sh.lineTo(0.92, 0.98);  sh.lineTo(0.32, 1.56);
            sh.lineTo(-1.34, 1.56); sh.lineTo(-1.86, 1.00);
            sh.lineTo(-1.96, 0.72); sh.closePath();
        } else {
            len = 4.72; width = 1.82;
            sh.moveTo(-2.36, 0.34); sh.lineTo(2.36, 0.34);
            sh.lineTo(2.34, 0.82);  sh.quadraticCurveTo(2.28, 1.04, 2.02, 1.12);
            sh.lineTo(1.52, 1.24);  sh.lineTo(0.96, 1.98);
            sh.lineTo(-2.24, 1.98); sh.lineTo(-2.36, 1.82);
            sh.closePath();
        }
        const bGeo = new THREE.ExtrudeGeometry(sh, {
            depth: width, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.05, bevelSegments: 2
        });
        bGeo.translate(0, 0, -width / 2);
        bGeo.rotateY(-Math.PI / 2);
        const body = new THREE.Mesh(bGeo, bodyMat);
        body.castShadow = true;
        if (typeof detailShadowMeshes !== 'undefined') detailShadowMeshes.push(body);
        body.receiveShadow = true;
        g.add(body);

        // Recessed tinted windshield / side greenhouse glass & bumpers/grille/mirrors
        if (cfg.type === 'sedan') {
            const gh = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.42, 1.84), glassMat);
            gh.position.set(0, 1.19, -0.18); g.add(gh);
            const ws = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.56, 0.08), glassMat);
            ws.position.set(0, 1.19, 0.74); ws.rotation.x = -0.82; g.add(ws);
        } else if (cfg.type === 'hatch') {
            const gh = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.48, 2.04), glassMat);
            gh.position.set(0, 1.26, -0.34); g.add(gh);
            const ws = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.56, 0.08), glassMat);
            ws.position.set(0, 1.25, 0.62); ws.rotation.x = -0.78; g.add(ws);
            [-0.64, 0.64].forEach(rx => {
                const rail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 1.5), trimMat);
                rail.position.set(rx, 1.62, -0.45); g.add(rail);
            });
        } else {
            const ws = new THREE.Mesh(new THREE.BoxGeometry(1.64, 0.70, 0.10), glassMat);
            ws.position.set(0, 1.54, 1.24); ws.rotation.x = -0.62; g.add(ws);
            [-0.93, 0.93].forEach(sx => {
                const sideW = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.52, 0.88), glassMat);
                sideW.position.set(sx, 1.50, 0.86); g.add(sideW);
            });
        }

        // Front & rear dark bumpers + grille + side mirrors
        const fBump = new THREE.Mesh(new THREE.BoxGeometry(width + 0.16, 0.22, 0.18), trimMat);
        fBump.position.set(0, 0.44, len / 2 - 0.02); g.add(fBump);
        const rBump = new THREE.Mesh(new THREE.BoxGeometry(width + 0.16, 0.22, 0.18), trimMat);
        rBump.position.set(0, 0.44, -len / 2 + 0.02); g.add(rBump);
        const grille = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.18, 0.06), trimMat);
        grille.position.set(0, 0.68, len / 2 + 0.03); g.add(grille);
        [-width / 2 - 0.12, width / 2 + 0.12].forEach(mx => {
            const mir = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.12, 0.14), trimMat);
            mir.position.set(mx, cfg.type === 'van' ? 1.28 : 1.04, cfg.type === 'van' ? 1.15 : 0.62);
            g.add(mir);
        });

        // Wheels with metallic silver alloy rims!
        const wOffX = width / 2 + 0.04;
        [[-wOffX, len * 0.30], [wOffX, len * 0.30], [-wOffX, -len * 0.30], [wOffX, -len * 0.30]].forEach(([wx, wz]) => {
            const w = new THREE.Mesh(wheelGeo, tireMat);
            w.position.set(wx, 0.32, wz);
            g.add(w);
            const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.24, 10), rimMat);
            hub.rotation.z = Math.PI / 2;
            hub.position.set(wx, 0.32, wz);
            g.add(hub);
        });

        // Ground contact shadow (sits cleanly over road & crosswalk layers)
        const cShGeo = new THREE.PlaneGeometry(2.75, len + 1.0);
        cShGeo.rotateX(-Math.PI / 2);
        const cShadow = new THREE.Mesh(cShGeo, carShadowMat);
        cShadow.position.y = 0.098;
        cShadow.renderOrder = 6;
        g.add(cShadow);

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

        const pA = cfg.loop[cfg.wpIdx];
        const nextIdx = (cfg.wpIdx + 1) % cfg.loop.length;
        const pB = cfg.loop[nextIdx];
        const sx = pA.x + (pB.x - pA.x) * cfg.tFrac;
        const sz = pA.z + (pB.z - pA.z) * cfg.tFrac;
        g.position.set(sx, 0, sz);
        g.rotation.y = Math.atan2(pB.x - pA.x, pB.z - pA.z);
        scene.add(g);

        const col = addCircleCollider(g.position.x, g.position.z, 2.0, 1.7, false, true);
        trafficVehicles.push({
            group: g,
            collider: col,
            loop: cfg.loop,
            wpIdx: nextIdx,
            baseSpeed: 5.8 + (idx % 4) * 0.95,
            speed: 5.0,
            brakeMat,
            hornPanicTimer: 0,
            halfTrack: width * 0.5 + 0.02,
            rearZ: -len * 0.30,
            snowAnchors: [
                { x: 9999, z: 9999, valid: false },
                { x: 9999, z: 9999, valid: false }
            ]
        });
    });

    // 24 Articulated Walking Pedestrians (merged vertex-colored limbs: 14 -> 6 meshes/ped, 1 shared material!)
    function _mergePedColored(parts) {
        let totalV = 0, totalI = 0;
        for (let k = 0; k < parts.length; k++) {
            const g = parts[k].geo;
            totalV += g.attributes.position.count;
            totalI += g.index ? g.index.count : g.attributes.position.count;
        }
        const pos = new Float32Array(totalV * 3);
        const norm = new Float32Array(totalV * 3);
        const col = new Float32Array(totalV * 3);
        const idx = new Uint32Array(totalI);
        const tc = new THREE.Color();
        let vOff = 0, iOff = 0;
        for (let k = 0; k < parts.length; k++) {
            const g = parts[k].geo;
            tc.setHex(parts[k].hex);
            const vc = g.attributes.position.count;
            pos.set(g.attributes.position.array, vOff * 3);
            norm.set(g.attributes.normal.array, vOff * 3);
            for (let v = 0; v < vc; v++) {
                const ci = (vOff + v) * 3;
                col[ci] = tc.r; col[ci + 1] = tc.g; col[ci + 2] = tc.b;
            }
            if (g.index) {
                const ia = g.index.array;
                for (let m = 0; m < ia.length; m++) idx[iOff + m] = ia[m] + vOff;
                iOff += ia.length;
            } else {
                for (let m = 0; m < vc; m++) idx[iOff + m] = vOff + m;
                iOff += vc;
            }
            vOff += vc;
            g.dispose();
        }
        const out = new THREE.BufferGeometry();
        out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        out.setAttribute('normal', new THREE.BufferAttribute(norm, 3));
        out.setAttribute('color', new THREE.BufferAttribute(col, 3));
        out.setIndex(new THREE.BufferAttribute(idx, 1));
        return out;
    }

    const shirtColors = [0x991b1b, 0x1e40af, 0x166534, 0xb45309, 0x4c1d95, 0x334155, 0x0f766e, 0x7c2d12];
    const pantColors = [0x1e293b, 0x27272a, 0x312e81, 0x3f3f46];
    const hairColors = [0x1f1916, 0x3b2a1e, 0x523c28, 0x262626];
    const pedSharedMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.84 });

    for (let i = 0; i < 24; i++) {
        const bx = blockCenters[i % blockCenters.length];
        const bz = blockCenters[Math.floor(i / blockCenters.length) % blockCenters.length];
        const edge = i % 4;
        const pg = new THREE.Group();
        const sHex = shirtColors[i % shirtColors.length];
        const pHex = pantColors[i % pantColors.length];
        const hHex = hairColors[i % hairColors.length];

        // 1. Single merged upper body (pelvis + torso + neck + head + hair = 1 draw call)
        const gPelvis = new THREE.CylinderGeometry(0.145, 0.15, 0.16, 8);
        gPelvis.scale(1.05, 1, 0.72); gPelvis.translate(0, 0.86, 0);
        const gTorso = new THREE.CylinderGeometry(0.18, 0.15, 0.50, 10);
        gTorso.scale(1.05, 1, 0.70); gTorso.translate(0, 1.18, 0);
        const gNeck = new THREE.CylinderGeometry(0.052, 0.058, 0.09, 6);
        gNeck.translate(0, 1.47, 0);
        const gHead = new THREE.SphereGeometry(0.108, 10, 8);
        gHead.scale(0.92, 1.08, 0.95); gHead.translate(0, 1.60, 0);
        const gHair = new THREE.SphereGeometry(0.112, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.58);
        gHair.translate(0, 1.62, -0.01);
        const bodyMesh = new THREE.Mesh(_mergePedColored([
            { geo: gPelvis, hex: pHex },
            { geo: gTorso, hex: sHex },
            { geo: gNeck, hex: 0xdca57d },
            { geo: gHead, hex: 0xdca57d },
            { geo: gHair, hex: hHex }
        ]), pedSharedMat);
        pg.add(bodyMesh);

        // 2. Merged legs (leg + shoe = 1 draw call per leg, pivoted at hip y=0.82)
        const gLeg = new THREE.CylinderGeometry(0.062, 0.048, 0.74, 8); gLeg.translate(0, -0.37, 0);
        const gShoe = new THREE.BoxGeometry(0.085, 0.08, 0.19); gShoe.translate(0, -0.78, 0.035);
        const legGeo = _mergePedColored([{ geo: gLeg, hex: pHex }, { geo: gShoe, hex: 0x18191c }]);
        const legL = new THREE.Mesh(legGeo, pedSharedMat);
        legL.position.set(-0.088, 0.82, 0); pg.add(legL);
        const legR = new THREE.Mesh(legGeo, pedSharedMat);
        legR.position.set(0.088, 0.82, 0); pg.add(legR);

        // 3. Merged arms (sleeve + hand = 1 draw call per arm, pivoted at shoulder y=1.38)
        const gSlv = new THREE.CylinderGeometry(0.046, 0.038, 0.44, 6); gSlv.translate(0, -0.22, 0);
        const gHnd = new THREE.SphereGeometry(0.04, 6, 6); gHnd.translate(0, -0.46, 0);
        const armGeo = _mergePedColored([{ geo: gSlv, hex: sHex }, { geo: gHnd, hex: 0xdca57d }]);
        const armL = new THREE.Mesh(armGeo, pedSharedMat);
        armL.position.set(-0.215, 1.38, 0); pg.add(armL);
        const armR = new THREE.Mesh(armGeo, pedSharedMat);
        armR.position.set(0.215, 1.38, 0); pg.add(armR);

        const pShadow = new THREE.Mesh(pedShadowGeo, pedShadowMat);
        pShadow.position.y = 0.015;
        pShadow.renderOrder = 6;
        pg.add(pShadow);

        const isX = edge < 2;
        const off = 16.5 * (edge % 2 === 0 ? 1 : -1);
        const px = isX ? bx - 12 + (i * 5) % 24 : bx + off;
        const pz = isX ? bz + off : bz - 12 + (i * 7) % 24;
        pg.position.set(px, 0.24, pz);
        scene.add(pg);

        pedestrians.push({
            group: pg, legL, legR, armL, armR, shadow: pShadow,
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
    if (!state.trafficEnabled) resetTrafficSnowAnchors();
    if (typeof updateDockUI === 'function') updateDockUI();
}

function toggleTraffic() {
    setTrafficEnabled(!state.trafficEnabled);
}

function resetTrafficSnowAnchors() {
    for (let i = 0; i < trafficVehicles.length; i++) {
        const sa = trafficVehicles[i].snowAnchors;
        if (!sa) continue;
        sa[0].valid = false; sa[0].x = 9999; sa[0].z = 9999;
        sa[1].valid = false; sa[1].x = 9999; sa[1].z = 9999;
    }
}

function setPedestriansEnabled(enabled) {
    state.pedestriansEnabled = !!enabled;
    pedestrians.forEach(p => {
        if (p && p.group) p.group.visible = state.pedestriansEnabled;
    });
    if (typeof syncSettingsUI === 'function') syncSettingsUI();
}

function togglePedestrians() {
    setPedestriansEnabled(!state.pedestriansEnabled);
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
        // Stop cleanly before closed railway level crossing barriers
        if (!mustBrake && typeof TrainWorld !== 'undefined' && typeof TrainWorld.shouldTrafficStop === 'function') {
            if (TrainWorld.shouldTrafficStop(pos.x, pos.z, fwdX, fwdZ)) mustBrake = true;
        }

        const target = tv.loop[tv.wpIdx];
        const tdx = target.x - pos.x;
        const tdz = target.z - pos.z;
        const tDist = Math.hypot(tdx, tdz);
        if (tDist < 3.6) {
            tv.wpIdx = (tv.wpIdx + 1) % tv.loop.length;
        }
        const desiredHeading = Math.atan2(tdx, tdz);
        let hDiff = desiredHeading - tv.group.rotation.y;
        while (hDiff > Math.PI) hDiff -= Math.PI * 2;
        while (hDiff < -Math.PI) hDiff += Math.PI * 2;

        // Smooth natural slowdown when rounding 90-degree city corners!
        const cornerSlow = Math.abs(hDiff) > 0.35 ? 0.58 : 1.0;
        const speedMult = (tv.hornPanicTimer > 0 ? 1.32 : 1.0) * cornerSlow;
        if (tv.hornPanicTimer > 0) tv.hornPanicTimer -= dt;

        const targetSpd = mustBrake ? 0 : tv.baseSpeed * speedMult;
        tv.speed += (targetSpd - tv.speed) * Math.min(1, dt * (mustBrake ? 9.0 : 3.2));
        tv.brakeMat.color.setHex(mustBrake ? 0xff2222 : 0x7f1d1d);

        tv.group.rotation.y = lerpAngle(tv.group.rotation.y, desiredHeading, Math.min(1, dt * 4.4));
        const mvX = Math.sin(tv.group.rotation.y) * tv.speed * dt;
        const mvZ = Math.cos(tv.group.rotation.y) * tv.speed * dt;
        pos.x += mvX;
        pos.z += mvZ;
        tv.collider.cx = pos.x;
        tv.collider.cz = pos.z;

        // Subtle twin passenger-car snow tracks within 85m of player (zero per-frame alloc!)
        if (state.weather === 2 && tv.speed > 0.4 && tv.snowAnchors && typeof SnowField !== 'undefined' && SnowField.ready && typeof SnowField.carveLightWheel === 'function') {
            const pdx = pos.x - vehicle.pos.x;
            const pdz = pos.z - vehicle.pos.z;
            if (pdx * pdx + pdz * pdz < 7225) {
                const lftX = Math.cos(tv.group.rotation.y);
                const lftZ = -Math.sin(tv.group.rotation.y);
                const rZ = tv.rearZ || -1.30;
                const hT = tv.halfTrack || 0.88;
                for (let wi = 0; wi < 2; wi++) {
                    const side = wi === 0 ? 1 : -1;
                    const wx = pos.x + lftX * (side * hT) + fwdX * rZ;
                    const wz = pos.z + lftZ * (side * hT) + fwdZ * rZ;
                    const anc = tv.snowAnchors[wi];
                    if (!anc.valid) {
                        anc.x = wx; anc.z = wz; anc.valid = true;
                        continue;
                    }
                    const adx = wx - anc.x;
                    const adz = wz - anc.z;
                    const adist = Math.hypot(adx, adz);
                    if (adist > 2.5) {
                        anc.x = wx; anc.z = wz;
                        continue;
                    }
                    if (adist >= 0.34) {
                        const steps = Math.min(3, Math.max(1, Math.ceil(adist / 0.24)));
                        const dirX = adx / adist, dirZ = adz / adist;
                        const wLftX = -dirZ, wLftZ = dirX;
                        for (let s = 1; s <= steps; s++) {
                            const t = s / steps;
                            SnowField.carveLightWheel(anc.x + adx * t, anc.z + adz * t, dirX, dirZ, wLftX, wLftZ, 0.16, 0.085);
                        }
                        anc.x = wx; anc.z = wz;
                    }
                }
            }
        }
    });
    if (state.weather === 2 && typeof SnowField !== 'undefined' && SnowField.ready) {
        SnowField.flushDirty();
    }
    }

    // Update Walking Pedestrians (only when enabled; auto distance-culled beyond 95m)
    if (state.pedestriansEnabled) {
        const vx = vehicle.pos.x, vz = vehicle.pos.z;
        for (let i = 0; i < pedestrians.length; i++) {
            const p = pedestrians[i];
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
            const dx = p.group.position.x - vx;
            const dz = p.group.position.z - vz;
            const inRange = (dx * dx + dz * dz) < 4225; // 65m radius
            p.group.visible = inRange;
            if (!inRange) continue;

            const s = Math.sin(p.phase);
            p.legL.rotation.x = s * 0.52;
            p.legR.rotation.x = -s * 0.52;
            if (p.armL) p.armL.rotation.x = -s * 0.42;
            if (p.armR) p.armR.rotation.x = s * 0.42;
            const bob = Math.abs(Math.cos(p.phase)) * 0.025;
            p.group.position.y = 0.24 + bob;
            if (p.shadow) p.shadow.position.y = (state.weather === 2 ? 0.078 : 0.015) - bob;
        }
    }
}
