/**
 * ============================================================
 * 5. CITY GRID & LARGE GATED LANDFILL COMPOUND
 * ============================================================
 */
function buildCity() {
    const ground = new THREE.Mesh(
        new THREE.PlaneGeometry(440, 440),
        new THREE.MeshStandardMaterial({ map: Tex.grass, roughness: 0.96, metalness: 0.0 })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(28, 0, -10);
    ground.receiveShadow = true;
    scene.add(ground);

    const roadCoords = [-48, 0, 48];
    const roadWidth = 14;
    const sidewalkExtra = 5;

    const swMat = new THREE.MeshStandardMaterial({ map: Tex.sidewalk, roughness: 0.88 });
    const roadMatV = new THREE.MeshStandardMaterial({ map: Tex.road.clone(), roughness: 0.86 });
    roadMatV.map.repeat.set(1, 14);
    const roadMatH = new THREE.MeshStandardMaterial({ map: Tex.road.clone(), roughness: 0.86 });
    roadMatH.map.repeat.set(1, 14);
    const interMat = new THREE.MeshStandardMaterial({ color: 0x363b42, roughness: 0.88 });
    const stripeMat = new THREE.MeshStandardMaterial({ color: 0xd0d3cf, roughness: 0.8 });

    roadCoords.forEach(c => {
        const swV = new THREE.Mesh(new THREE.BoxGeometry(roadWidth + sidewalkExtra, 0.06, 134), swMat);
        swV.position.set(c, 0.03, 0);
        swV.receiveShadow = true;
        scene.add(swV);

        const swH = new THREE.Mesh(new THREE.BoxGeometry(134, 0.06, roadWidth + sidewalkExtra), swMat);
        swH.position.set(0, 0.03, c);
        swH.receiveShadow = true;
        scene.add(swH);
    });

    roadCoords.forEach(c => {
        const rV = new THREE.Mesh(new THREE.PlaneGeometry(roadWidth, 132), roadMatV);
        rV.rotation.x = -Math.PI / 2;
        rV.position.set(c, 0.075, 0);
        rV.receiveShadow = true;
        scene.add(rV);

        const rH = new THREE.Mesh(new THREE.PlaneGeometry(roadWidth, 132), roadMatH);
        rH.rotation.x = -Math.PI / 2;
        rH.rotation.z = Math.PI / 2;
        rH.position.set(0, 0.078, c);
        rH.receiveShadow = true;
        scene.add(rH);
    });

    // Access Road into Landfill Gate
    const accessRoadMat = new THREE.MeshStandardMaterial({ map: Tex.road.clone(), roughness: 0.86 });
    accessRoadMat.map.repeat.set(1, 2);
    const accessRoad = new THREE.Mesh(new THREE.PlaneGeometry(roadWidth, 22), accessRoadMat);
    accessRoad.rotation.x = -Math.PI / 2;
    accessRoad.rotation.z = Math.PI / 2;
    accessRoad.position.set(56, 0.08, -48);
    accessRoad.receiveShadow = true;
    scene.add(accessRoad);

    roadCoords.forEach(rx => {
        roadCoords.forEach(rz => {
            const inter = new THREE.Mesh(new THREE.PlaneGeometry(roadWidth + 0.3, roadWidth + 0.3), interMat);
            inter.rotation.x = -Math.PI / 2;
            inter.position.set(rx, 0.082, rz);
            inter.receiveShadow = true;
            scene.add(inter);

            for (let s = -4.8; s <= 4.8; s += 1.6) {
                const cwN = new THREE.Mesh(new THREE.PlaneGeometry(0.75, 2.4), stripeMat);
                cwN.rotation.x = -Math.PI / 2;
                cwN.position.set(rx + s, 0.086, rz - 8.2);
                scene.add(cwN);

                const cwS = cwN.clone();
                cwS.position.set(rx + s, 0.086, rz + 8.2);
                scene.add(cwS);
            }
        });
    });

    const blocks = [
        { cx: -24, cz: -24 },
        { cx: 24, cz: -24 },
        { cx: -24, cz: 24 },
        { cx: 24, cz: 24 }
    ];
    let fIdx = 0;
    blocks.forEach((b, bi) => {
        const sub = [
            { dx: -6.8, dz: -6.8, w: 10.5, d: 10.5, h: 12 + (bi % 2) * 4 },
            { dx: 6.8, dz: -6.8, w: 10.5, d: 10.5, h: 15 - (bi % 2) * 3 },
            { dx: -6.8, dz: 6.8, w: 10.5, d: 10.5, h: 11 + ((bi + 1) % 3) * 3 },
            { dx: 6.8, dz: 6.8, w: 10.5, d: 10.5, h: 14 }
        ];
        sub.forEach(s => {
            createBuilding(b.cx + s.dx, b.cz + s.dz, s.w, s.h, s.d, fIdx % Tex.facades.length);
            fIdx++;
        });
    });

    const treeSpots = [
        [-62, -24], [-62, 24], [62, 24], [62, 6],
        [-24, -62], [20, -62], [-24, 62], [24, 62]
    ];
    treeSpots.forEach((t, i) => createTree(t[0], t[1], i % 2 === 0));

    const lampSpots = [
        [-9.2, -24], [9.2, -24], [-9.2, 24], [9.2, 24],
        [-24, -9.2], [24, -9.2], [-24, 9.2], [24, 9.2]
    ];
    lampSpots.forEach(l => createStreetLamp(l[0], l[1]));

    // Parked cars neatly in roadside bays (14m street stays wide & unobstructed)
    createParkedCar(-7.2, -22, 0, 0x7c2d2d);
    createParkedCar(7.2, 22, Math.PI, 0x2f485e);
    createParkedCar(-22, 7.2, Math.PI / 2, 0x565c63);
    createParkedCar(22, -7.2, -Math.PI / 2, 0x3b5239);

    buildLargeLandfillCompound();
    createGarbageBins();
}

function createBuilding(cx, cz, w, h, d, facadeIdx) {
    const grp = new THREE.Group();
    const wallMat = new THREE.MeshStandardMaterial({ map: Tex.facades[facadeIdx], roughness: 0.84 });
    const roofMat = new THREE.MeshStandardMaterial({ color: 0x4b5158, roughness: 0.92 });
    const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(w, h, d),
        [wallMat, wallMat, roofMat, roofMat, wallMat, wallMat]
    );
    mesh.position.y = h / 2;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    grp.add(mesh);

    const trim = new THREE.Mesh(
        new THREE.BoxGeometry(w + 0.35, 0.45, d + 0.35),
        new THREE.MeshStandardMaterial({ color: 0x676e75, roughness: 0.85 })
    );
    trim.position.y = h + 0.2;
    grp.add(trim);

    grp.position.set(cx, 0, cz);
    scene.add(grp);
    addAABBCollider(cx, cz, w, d, h, true);
}

function createTree(x, z, isPine) {
    const g = new THREE.Group();
    const trunk = new THREE.Mesh(
        new THREE.CylinderGeometry(0.24, 0.34, 2.4, 8),
        new THREE.MeshStandardMaterial({ color: 0x4f3a2a, roughness: 0.95 })
    );
    trunk.position.y = 1.2;
    trunk.castShadow = true;
    g.add(trunk);

    if (isPine) {
        const pineMat = new THREE.MeshStandardMaterial({ color: 0x2f4d2d, roughness: 0.9 });
        [2.6, 4.1, 5.4].forEach((y, i) => {
            const cone = new THREE.Mesh(new THREE.ConeGeometry(1.9 - i * 0.42, 2.3, 8), pineMat);
            cone.position.y = y;
            cone.castShadow = true;
            g.add(cone);
        });
    } else {
        const leafMat = new THREE.MeshStandardMaterial({ color: 0x446335, roughness: 0.9 });
        [[0, 3.6, 0, 1.8], [-0.9, 3.1, 0.5, 1.2], [0.9, 3.2, -0.4, 1.25]].forEach(o => {
            const s = new THREE.Mesh(new THREE.SphereGeometry(o[3], 10, 8), leafMat);
            s.position.set(o[0], o[1], o[2]);
            s.castShadow = true;
            g.add(s);
        });
    }
    g.position.set(x, 0, z);
    scene.add(g);
    addCircleCollider(x, z, 0.45, 5.5, false);
}

function createStreetLamp(x, z) {
    const g = new THREE.Group();
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x3b4148, metalness: 0.5, roughness: 0.55 });
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 6.2, 8), poleMat);
    pole.position.y = 3.1;
    pole.castShadow = true;
    g.add(pole);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.1, 0.1), poleMat);
    arm.position.set(x > 0 ? -0.6 : 0.6, 6.1, 0);
    g.add(arm);
    const bulb = new THREE.Mesh(
        new THREE.BoxGeometry(0.45, 0.12, 0.24),
        new THREE.MeshBasicMaterial({ color: 0xfef3c7 })
    );
    bulb.position.set(x > 0 ? -1.1 : 1.1, 6.02, 0);
    g.add(bulb);
    g.position.set(x, 0, z);
    scene.add(g);
    addCircleCollider(x, z, 0.22, 6.2, false);
}

function createParkedCar(x, z, rotY, colorHex) {
    const g = new THREE.Group();
    const bodyMat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.45, metalness: 0.25 });
    const glassMat = new THREE.MeshStandardMaterial({ color: 0x1a2633, roughness: 0.2, metalness: 0.6 });
    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x1c1e21, roughness: 0.92 });

    const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.72, 4.1), bodyMat);
    chassis.position.y = 0.62;
    chassis.castShadow = true;
    g.add(chassis);

    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.62, 2.0), glassMat);
    cabin.position.set(0, 1.24, -0.15);
    g.add(cabin);

    [[-0.92, -1.25], [0.92, -1.25], [-0.92, 1.25], [0.92, 1.25]].forEach(w => {
        const wh = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.24, 10), wheelMat);
        wh.rotation.z = Math.PI / 2;
        wh.position.set(w[0], 0.34, w[1]);
        g.add(wh);
    });

    g.position.set(x, 0, z);
    g.rotation.y = rotY;
    scene.add(g);

    const isHoriz = Math.abs(Math.sin(rotY)) > 0.5;
    addAABBCollider(x, z, isHoriz ? 4.2 : 1.95, isHoriz ? 1.95 : 4.2, 1.6, false);
}

/**
 * Creates a realistic multi-faceted displaced-vertex waste & soil mound
 * (NOT a smooth beige sphere/sausage!) with scattered surface debris.
 */
function createRuggedWasteMound(cx, cz, rx, ry, rz, seedOffset) {
    const geo = new THREE.IcosahedronGeometry(1, 3);
    const posAttr = geo.attributes.position;
    for (let i = 0; i < posAttr.count; i++) {
        let vx = posAttr.getX(i);
        let vy = posAttr.getY(i);
        let vz = posAttr.getZ(i);
        // Flatten bottom below Y=0 so it sits solidly on the ground
        if (vy < 0) vy = 0;
        const n = Math.sin(vx * 5.2 + seedOffset) * Math.cos(vz * 4.8 - seedOffset) * 0.18
                + Math.sin((vx + vz) * 9.5 + seedOffset) * 0.08;
        const scaleR = 1 + n;
        posAttr.setXYZ(i, vx * rx * scaleR, vy * ry * (1 + n * 0.9), vz * rz * scaleR);
    }
    geo.computeVertexNormals();

    const mat = new THREE.MeshStandardMaterial({
        map: Tex.wasteMound,
        roughness: 0.96,
        metalness: 0.02,
        flatShading: true
    });
    const mound = new THREE.Mesh(geo, mat);
    mound.position.set(cx, 0.05, cz);
    mound.castShadow = true;
    mound.receiveShadow = true;

    // Scatter visible waste chunks along the slope
    const chunkColors = [0x1f2937, 0x1e3a8a, 0x7c4a21, 0x14532d, 0x9ca3af, 0x4b5563];
    for (let k = 0; k < 14; k++) {
        const ang = (k / 14) * Math.PI * 2 + seedOffset;
        const rad = 0.45 + (k % 3) * 0.2;
        const ch = new THREE.Mesh(
            k % 2 === 0 ? new THREE.DodecahedronGeometry(0.35 + (k % 3) * 0.1, 0) : new THREE.BoxGeometry(0.6, 0.38, 0.52),
            new THREE.MeshStandardMaterial({ color: chunkColors[k % chunkColors.length], roughness: 0.9 })
        );
        ch.position.set(
            Math.cos(ang) * rx * rad,
            Math.max(0.28, (1 - rad) * ry * 0.95),
            Math.sin(ang) * rz * rad
        );
        ch.rotation.set(k, k * 1.3, k * 0.7);
        mound.add(ch);
    }
    return mound;
}

function buildLargeLandfillCompound() {
    const cx = 91, cz = -48;
    const W = 62, D = 58;
    const g = new THREE.Group();

    const pad = new THREE.Mesh(
        new THREE.PlaneGeometry(W, D),
        new THREE.MeshStandardMaterial({ map: Tex.dirt, roughness: 0.96 })
    );
    pad.rotation.x = -Math.PI / 2;
    pad.position.set(cx, 0.085, cz);
    pad.receiveShadow = true;
    g.add(pad);

    const concMat = new THREE.MeshStandardMaterial({ color: 0x71777e, roughness: 0.9 });
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x3b4249, metalness: 0.55, roughness: 0.45 });
    const meshFenceMat = new THREE.MeshStandardMaterial({ color: 0x525b64, roughness: 0.8, transparent: true, opacity: 0.55 });

    function buildFenceWall(x, z, lenX, lenZ) {
        const base = new THREE.Mesh(new THREE.BoxGeometry(lenX, 1.35, lenZ), concMat);
        base.position.set(x, 0.675, z);
        base.castShadow = true;
        base.receiveShadow = true;
        g.add(base);

        const upper = new THREE.Mesh(new THREE.BoxGeometry(lenX * 0.99, 1.85, lenZ * 0.99), meshFenceMat);
        upper.position.set(x, 2.25, z);
        g.add(upper);

        addAABBCollider(x, z, Math.max(lenX, 0.95), Math.max(lenZ, 0.95), 3.2, true);
    }

    // 4 Perimeter Walls with entrance opening at X=60, Z=-54..-42
    buildFenceWall(cx, -77, W, 0.95);
    buildFenceWall(cx, -19, W, 0.95);
    buildFenceWall(122, cz, 0.95, D);
    buildFenceWall(60, -65.5, 0.95, 23);
    buildFenceWall(60, -30.5, 0.95, 23);

    // Heavy Gate Pillars (exact AABB colliders + tall for camera collision)
    [-54.4, -41.6].forEach(pz => {
        const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.85, 6.2, 0.85), steelMat);
        pillar.position.set(60, 3.1, pz);
        pillar.castShadow = true;
        g.add(pillar);
        addAABBCollider(60, pz, 0.95, 0.95, 6.2, true);
    });
    const archBeam = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.65, 13.6), steelMat);
    archBeam.position.set(60, 5.9, -48);
    g.add(archBeam);

    const gantrySign = new THREE.Mesh(
        new THREE.BoxGeometry(0.35, 2.1, 11.4),
        new THREE.MeshStandardMaterial({ map: Tex.gantrySign, roughness: 0.45 })
    );
    gantrySign.position.set(59.6, 5.8, -48);
    g.add(gantrySign);

    // Animated Double-Wing Industrial Gate + Barrier Arm
    const gateFrameMat = new THREE.MeshStandardMaterial({ color: 0x2d343b, metalness: 0.5, roughness: 0.5 });
    const gateStripeMat = new THREE.MeshBasicMaterial({ map: Tex.hazard });

    const leftPivot = new THREE.Group();
    leftPivot.position.set(60.2, 0, -53.8);
    const leftLeaf = new THREE.Mesh(new THREE.BoxGeometry(0.24, 2.6, 5.7), gateFrameMat);
    leftLeaf.position.set(0, 1.45, 2.85);
    leftLeaf.castShadow = true;
    leftPivot.add(leftLeaf);
    const leftHazard = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.42, 5.5), gateStripeMat);
    leftHazard.position.set(0, 1.45, 2.85);
    leftPivot.add(leftHazard);
    g.add(leftPivot);
    gateObj.leftPivot = leftPivot;

    const rightPivot = new THREE.Group();
    rightPivot.position.set(60.2, 0, -42.2);
    const rightLeaf = new THREE.Mesh(new THREE.BoxGeometry(0.24, 2.6, 5.7), gateFrameMat);
    rightLeaf.position.set(0, 1.45, -2.85);
    rightLeaf.castShadow = true;
    rightPivot.add(rightLeaf);
    const rightHazard = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.42, 5.5), gateStripeMat);
    rightHazard.position.set(0, 1.45, -2.85);
    rightPivot.add(rightHazard);
    g.add(rightPivot);
    gateObj.rightPivot = rightPivot;

    const barrierBox = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.15, 0.55), new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.5 }));
    barrierBox.position.set(58.6, 0.58, -41.5);
    g.add(barrierBox);
    addAABBCollider(58.6, -41.5, 0.65, 0.65, 1.2, false);

    const barrierPivot = new THREE.Group();
    barrierPivot.position.set(58.6, 1.05, -41.5);
    const barrierArm = new THREE.Mesh(
        new THREE.BoxGeometry(0.14, 0.14, 11.2),
        new THREE.MeshBasicMaterial({ map: Tex.barrier })
    );
    barrierArm.position.set(0, 0, -5.6);
    barrierPivot.add(barrierArm);
    g.add(barrierPivot);
    gateObj.barrierPivot = barrierPivot;

    const statusLightMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
    const statusLamp = new THREE.Mesh(new THREE.SphereGeometry(0.26, 10, 8), statusLightMat);
    statusLamp.position.set(59.3, 4.3, -41.6);
    g.add(statusLamp);
    gateObj.statusLightMat = statusLightMat;

    const gateBeacon = new THREE.Mesh(
        new THREE.CylinderGeometry(0.14, 0.16, 0.24, 10),
        new THREE.MeshBasicMaterial({ color: 0xf59e0b })
    );
    gateBeacon.position.set(58.6, 1.28, -41.5);
    g.add(gateBeacon);
    gateObj.beaconMesh = gateBeacon;

    gateObj.collider = addAABBCollider(60.2, -48, 1.1, 11.6, 2.8, false, true);

    // Security / Weighbridge Office Booth
    const cabin = new THREE.Mesh(
        new THREE.BoxGeometry(4.2, 2.9, 3.4),
        new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.7 })
    );
    cabin.position.set(66, 1.45, -38.5);
    cabin.castShadow = true;
    g.add(cabin);
    const cabinWin = new THREE.Mesh(
        new THREE.BoxGeometry(3.2, 1.0, 0.12),
        new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.2, metalness: 0.6 })
    );
    cabinWin.position.set(66, 1.85, -40.2);
    g.add(cabinWin);
    const secSign = new THREE.Mesh(
        new THREE.BoxGeometry(3.6, 0.7, 0.16),
        new THREE.MeshStandardMaterial({ map: Tex.securitySign, roughness: 0.5 })
    );
    secSign.position.set(66, 3.25, -40.2);
    g.add(secSign);
    addAABBCollider(66, -38.5, 4.4, 3.6, 3.5, true);

    // Weighbridge Platform
    const weigh = new THREE.Mesh(
        new THREE.BoxGeometry(11.5, 0.12, 4.6),
        new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.5, roughness: 0.6 })
    );
    weigh.position.set(67.5, 0.08, -48);
    weigh.receiveShadow = true;
    g.add(weigh);

    // Concrete Jersey Barriers along weighbridge & dump bay edges
    const jerseyMat = new THREE.MeshStandardMaterial({ color: 0x8d939a, roughness: 0.9 });
    [[76, -36, 4.5, 0.7], [84, -36, 4.5, 0.7], [76, -60, 4.5, 0.7]].forEach(jb => {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(jb[2], 0.95, jb[3]), jerseyMat);
        bar.position.set(jb[0], 0.48, jb[1]);
        bar.castShadow = true;
        g.add(bar);
        addAABBCollider(jb[0], jb[1], jb[2], jb[3], 1.0, false);
    });

    // Dumping Bay Markings
    const bayMat = new THREE.MeshBasicMaterial({ map: Tex.hazard });
    [
        [92, -52.5, 10, 0.5],
        [92, -43.5, 10, 0.5],
        [97, -48, 0.5, 9.5]
    ].forEach(b => {
        const strip = new THREE.Mesh(new THREE.PlaneGeometry(b[2], b[3]), bayMat);
        strip.rotation.x = -Math.PI / 2;
        strip.position.set(b[0], 0.11, b[1]);
        g.add(strip);
    });
    const baySign = new THREE.Mesh(
        new THREE.BoxGeometry(0.25, 1.5, 6.2),
        new THREE.MeshStandardMaterial({ map: Tex.dumpBaySign, roughness: 0.5 })
    );
    baySign.position.set(99, 3.6, -38.5);
    g.add(baySign);
    const bayPost = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 3.6, 8), steelMat);
    bayPost.position.set(99, 1.8, -38.5);
    g.add(bayPost);
    addCircleCollider(99, -38.5, 0.25, 4.0, false);

    // Rugged Multi-Faceted Waste Mounds (with exact solid colliders!)
    landfillMoundMesh = createRuggedWasteMound(109, -48, 7.2, 3.4, 11.2, 1.2);
    g.add(landfillMoundMesh);
    addAABBCollider(110.5, -48, 11.5, 20.0, 3.6, false);

    const hillN = createRuggedWasteMound(113, -65, 7.0, 4.2, 8.8, 3.7);
    g.add(hillN);
    addAABBCollider(113, -65, 12.5, 15.5, 4.2, false);

    const hillS = createRuggedWasteMound(113, -31, 6.8, 3.8, 8.5, 5.4);
    g.add(hillS);
    addAABBCollider(113, -31, 12.0, 15.0, 3.8, false);

    // Detailed Parked Yellow Track Bulldozer
    const dozer = new THREE.Group();
    const dozYellow = new THREE.MeshStandardMaterial({ color: 0xd99b16, roughness: 0.48, metalness: 0.25 });
    const dozTrack = new THREE.MeshStandardMaterial({ color: 0x1e2226, roughness: 0.92 });
    const dBody = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.5, 4.0), dozYellow);
    dBody.position.y = 1.3; dBody.castShadow = true; dozer.add(dBody);
    const dCab = new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.3, 1.7), new THREE.MeshStandardMaterial({ color: 0x222c38, roughness: 0.3 }));
    dCab.position.set(0, 2.5, -0.5); dozer.add(dCab);
    [-1.35, 1.35].forEach(tx => {
        const tr = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.95, 4.4), dozTrack);
        tr.position.set(tx, 0.48, 0); dozer.add(tr);
    });
    const blade = new THREE.Mesh(new THREE.BoxGeometry(3.6, 1.3, 0.35), dozYellow);
    blade.position.set(0, 0.72, 2.45); dozer.add(blade);
    dozer.position.set(96, 0, -68);
    dozer.rotation.y = 0.4;
    g.add(dozer);
    addAABBCollider(96, -68, 4.6, 5.2, 3.2, false);

    // Floodlight Towers (with solid pole colliders)
    [[63, -74], [119, -74], [119, -22], [63, -22]].forEach(m => {
        const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.22, 12, 8), steelMat);
        mast.position.set(m[0], 6, m[1]);
        g.add(mast);
        const lamp = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.5, 0.4), new THREE.MeshBasicMaterial({ color: 0xfef9c3 }));
        lamp.position.set(m[0], 11.8, m[1]);
        g.add(lamp);
        addCircleCollider(m[0], m[1], 0.35, 12, false);
    });

    scene.add(g);
}

function createGarbageBins() {
    const binSpots = [
        { x: 8.4, z: 14, rotY: -Math.PI / 2 },
        { x: 8.4, z: -18, rotY: -Math.PI / 2 },
        { x: -8.4, z: -30, rotY: Math.PI / 2 },
        { x: -24, z: -8.4, rotY: 0 },
        { x: -39.6, z: 18, rotY: -Math.PI / 2 },
        { x: 24, z: 8.4, rotY: Math.PI },
        { x: 39.6, z: 22, rotY: Math.PI / 2 }
    ];

    const binGreenMat = new THREE.MeshStandardMaterial({ color: 0x3b6e4c, roughness: 0.62, metalness: 0.16 });
    const lidMat = new THREE.MeshStandardMaterial({ color: 0x2e3532, roughness: 0.78 });
    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x1b1d20, roughness: 0.92 });
    const pinMat = new THREE.MeshStandardMaterial({ color: 0x9aa2aa, metalness: 0.7, roughness: 0.35 });
    const bayLineMat = new THREE.MeshBasicMaterial({ color: 0xd4a52a });

    binSpots.forEach((sp, idx) => {
        const bay = new THREE.Group();
        bay.position.set(sp.x, 0.085, sp.z);
        bay.rotation.y = sp.rotY;
        [
            [0, -1.05, 2.2, 0.1], [0, 1.05, 2.2, 0.1],
            [-1.05, 0, 0.1, 2.2], [1.05, 0, 0.1, 2.2]
        ].forEach(l => {
            const bar = new THREE.Mesh(new THREE.PlaneGeometry(l[2], l[3]), bayLineMat);
            bar.rotation.x = -Math.PI / 2;
            bar.position.set(l[0], 0, l[1]);
            bay.add(bar);
        });
        scene.add(bay);

        const binGroup = new THREE.Group();
        binGroup.position.set(sp.x, 0.06, sp.z);
        binGroup.rotation.y = sp.rotY;

        const body = new THREE.Mesh(new THREE.BoxGeometry(1.25, 1.05, 0.95), binGreenMat);
        body.position.y = 0.68;
        body.castShadow = true;
        body.receiveShadow = true;
        binGroup.add(body);

        // Side lifting pins & rear push handle bar
        [-0.68, 0.68].forEach(px => {
            const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.18, 8), pinMat);
            pin.rotation.z = Math.PI / 2;
            pin.position.set(px, 0.95, 0);
            binGroup.add(pin);
        });
        const handleBar = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.15, 8), pinMat);
        handleBar.rotation.z = Math.PI / 2;
        handleBar.position.set(0, 1.08, -0.54);
        binGroup.add(handleBar);

        const lidPivot = new THREE.Group();
        lidPivot.position.set(0, 1.21, -0.47);
        const lid = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.12, 1.0), lidMat);
        lid.position.set(0, 0.06, 0.47);
        lid.castShadow = true;
        lidPivot.add(lid);
        binGroup.add(lidPivot);

        const casterWheels = [];
        [[-0.48, -0.34], [0.48, -0.34], [-0.48, 0.34], [0.48, 0.34]].forEach(w => {
            const wh = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.08, 8), wheelMat);
            wh.rotation.z = Math.PI / 2;
            wh.position.set(w[0], 0.11, w[1]);
            binGroup.add(wh);
            casterWheels.push(wh);
        });

        const marker = new THREE.Mesh(
            new THREE.ConeGeometry(0.36, 0.72, 4),
            new THREE.MeshBasicMaterial({ color: 0x22c55e })
        );
        marker.rotation.x = Math.PI;
        marker.position.y = 2.45;
        binGroup.add(marker);

        scene.add(binGroup);

        const col = addAABBCollider(sp.x, sp.z, 1.35, 1.15, 1.3, false, true);
        bins.push({
            id: idx,
            group: binGroup,
            lidPivot: lidPivot,
            casterWheels: casterWheels,
            marker: marker,
            collider: col,
            homePos: new THREE.Vector3(sp.x, 0.06, sp.z),
            homeRotY: sp.rotY,
            state: 'full'
        });
    });
}
