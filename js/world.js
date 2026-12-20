/**
 * ============================================================
 * 5. AMASYA GLB WORLD, 64m SPATIAL GRID & INSTANCEDMESH PROPS
 * ============================================================
 */

function setMapLoadProgress(pct, msg) {
    const bar = document.getElementById('map-load-bar');
    const pctEl = document.getElementById('map-load-pct');
    const statusEl = document.getElementById('map-load-status');
    if (bar) bar.style.width = Math.min(100, Math.max(0, pct)) + '%';
    if (pctEl) pctEl.textContent = Math.round(pct) + '%';
    if (statusEl && msg) statusEl.textContent = msg;
}

function hideMapLoader() {
    const overlay = document.getElementById('map-loading-overlay');
    if (!overlay) return;
    overlay.style.opacity = '0';
    setTimeout(() => { overlay.classList.add('hidden'); }, 450);
}

function seededRand(seed) {
    const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
    return x - Math.floor(x);
}

function isSpotClearOfStatic(cx, cz, radius) {
    const tmp = [];
    querySpatialGrid(cx - radius, cx + radius, cz - radius, cz + radius, tmp);
    for (let i = 0; i < tmp.length; i++) {
        const c = tmp[i];
        if (!c.active) continue;
        if (c.type === 'poly' && c.poly) {
            const dx = Math.max(0, Math.abs(cx - c.cx) - c.hx);
            const dz = Math.max(0, Math.abs(cz - c.cz) - c.hz);
            if (dx * dx + dz * dz >= radius * radius) continue;
            if (circleVsPoly2D(cx, cz, radius, c.poly)) return false;
        } else if (c.type === 'aabb') {
            const dx = Math.max(0, Math.abs(cx - c.cx) - c.hx);
            const dz = Math.max(0, Math.abs(cz - c.cz) - c.hz);
            if (dx * dx + dz * dz < radius * radius) return false;
        } else {
            const d = Math.hypot(cx - c.cx, cz - c.cz);
            if (d < c.r + radius) return false;
        }
    }
    return true;
}

function addMeshEdgeColliders(mesh, spacing, radius, h, tall) {
    const pos = mesh.geometry && mesh.geometry.attributes && mesh.geometry.attributes.position;
    if (!pos) return 0;
    mesh.updateWorldMatrix(true, false);
    const v = new THREE.Vector3();
    const cellMap = new Set();
    let count = 0;
    for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
        if (v.y < -0.5 || v.y > 2.0) continue;
        const gx = Math.round(v.x / spacing);
        const gz = Math.round(v.z / spacing);
        const key = gx + ',' + gz;
        if (cellMap.has(key)) continue;
        cellMap.add(key);
        addCircleCollider(v.x, v.z, radius, h, tall, true, true);
        count++;
    }
    return count;
}

function buildInstancedTrees(treeNodes) {
    if (!treeNodes.length) return;
    const broadList = [];
    const slenderList = [];
    treeNodes.forEach((n, idx) => {
        if (idx % 3 === 0) slenderList.push({ node: n, idx });
        else broadList.push({ node: n, idx });
    });

    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c4330, roughness: 0.94, metalness: 0.0 });
    const broadLeafMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.88, metalness: 0.0, flatShading: true });
    const slenderLeafMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.88, metalness: 0.0, flatShading: true });

    const dummy = new THREE.Object3D();
    const col = new THREE.Color();

    // --- Species A: Broad Turkish Urban Tree (Çınar / Akçaağaç) ---
    if (broadList.length > 0) {
        const trunkGeo = new THREE.CylinderGeometry(0.18, 0.34, 3.0, 7);
        trunkGeo.translate(0, 1.5, 0);
        const crownA = new THREE.IcosahedronGeometry(2.15, 1);
        const crownB = new THREE.IcosahedronGeometry(1.55, 1);
        const crownC = new THREE.IcosahedronGeometry(1.45, 1);

        const mTrunk = new THREE.InstancedMesh(trunkGeo, trunkMat, broadList.length);
        const mCA = new THREE.InstancedMesh(crownA, broadLeafMat, broadList.length);
        const mCB = new THREE.InstancedMesh(crownB, broadLeafMat, broadList.length);
        const mCC = new THREE.InstancedMesh(crownC, broadLeafMat, broadList.length);
        [mTrunk, mCA, mCB, mCC].forEach(im => { im.castShadow = true; im.receiveShadow = true; });

        const paletteA = [0x3f6d34, 0x4b7a3c, 0x568241, 0x456b38, 0x5e7d3e];

        broadList.forEach(({ node, idx }, i) => {
            const s = 0.85 + seededRand(idx * 3.1 + 1) * 0.45; // 0.85..1.30
            const ry = seededRand(idx * 7.3 + 2) * Math.PI * 2;
            const px = node.pos.x, pz = node.pos.z;

            dummy.position.set(px, 0, pz);
            dummy.rotation.set(0, ry, 0);
            dummy.scale.set(s, s, s);
            dummy.updateMatrix();
            mTrunk.setMatrixAt(i, dummy.matrix);

            dummy.position.set(px, 4.3 * s, pz);
            dummy.scale.set(s * 1.08, s * 0.92, s * 1.05);
            dummy.updateMatrix();
            mCA.setMatrixAt(i, dummy.matrix);

            const ox1 = Math.cos(ry) * 1.05 * s, oz1 = Math.sin(ry) * 1.05 * s;
            dummy.position.set(px + ox1, 3.7 * s, pz + oz1);
            dummy.scale.set(s, s * 0.9, s);
            dummy.updateMatrix();
            mCB.setMatrixAt(i, dummy.matrix);

            const ox2 = Math.cos(ry + 2.3) * 1.0 * s, oz2 = Math.sin(ry + 2.3) * 1.0 * s;
            dummy.position.set(px + ox2, 5.0 * s, pz + oz2);
            dummy.scale.set(s * 0.95, s * 0.88, s * 0.95);
            dummy.updateMatrix();
            mCC.setMatrixAt(i, dummy.matrix);

            col.setHex(paletteA[idx % paletteA.length]);
            mCA.setColorAt(i, col);
            col.offsetHSL(0.01, 0.02, 0.04);
            mCB.setColorAt(i, col);
            col.offsetHSL(-0.01, -0.02, -0.03);
            mCC.setColorAt(i, col);

            addCircleCollider(px, pz, 0.45, 5.5, false, true, true);
        });

        [mTrunk, mCA, mCB, mCC].forEach(im => {
            im.instanceMatrix.needsUpdate = true;
            if (im.instanceColor) im.instanceColor.needsUpdate = true;
            scene.add(im);
        });
    }

    // --- Species B: Slender Tall Tree (Servi / Kavak) ---
    if (slenderList.length > 0) {
        const trunkGeo = new THREE.CylinderGeometry(0.14, 0.28, 2.6, 6);
        trunkGeo.translate(0, 1.3, 0);
        const tier1 = new THREE.ConeGeometry(1.55, 3.6, 7);
        const tier2 = new THREE.ConeGeometry(1.22, 3.4, 7);
        const tier3 = new THREE.ConeGeometry(0.82, 2.8, 7);

        const mTrunk = new THREE.InstancedMesh(trunkGeo, trunkMat, slenderList.length);
        const mT1 = new THREE.InstancedMesh(tier1, slenderLeafMat, slenderList.length);
        const mT2 = new THREE.InstancedMesh(tier2, slenderLeafMat, slenderList.length);
        const mT3 = new THREE.InstancedMesh(tier3, slenderLeafMat, slenderList.length);
        [mTrunk, mT1, mT2, mT3].forEach(im => { im.castShadow = true; im.receiveShadow = true; });

        const paletteB = [0x2d5330, 0x355e36, 0x3f683a, 0x2f4d2e];

        slenderList.forEach(({ node, idx }, i) => {
            const s = 0.88 + seededRand(idx * 5.7 + 4) * 0.42;
            const ry = seededRand(idx * 9.1 + 5) * Math.PI * 2;
            const px = node.pos.x, pz = node.pos.z;

            dummy.position.set(px, 0, pz);
            dummy.rotation.set(0, ry, 0);
            dummy.scale.set(s, s, s);
            dummy.updateMatrix();
            mTrunk.setMatrixAt(i, dummy.matrix);

            dummy.position.set(px, 3.7 * s, pz);
            dummy.updateMatrix();
            mT1.setMatrixAt(i, dummy.matrix);

            dummy.position.set(px, 5.7 * s, pz);
            dummy.updateMatrix();
            mT2.setMatrixAt(i, dummy.matrix);

            dummy.position.set(px, 7.5 * s, pz);
            dummy.updateMatrix();
            mT3.setMatrixAt(i, dummy.matrix);

            col.setHex(paletteB[idx % paletteB.length]);
            mT1.setColorAt(i, col);
            col.offsetHSL(0, 0.02, 0.03);
            mT2.setColorAt(i, col);
            col.offsetHSL(0, 0.02, 0.03);
            mT3.setColorAt(i, col);

            addCircleCollider(px, pz, 0.45, 7.0, false, true, true);
        });

        [mTrunk, mT1, mT2, mT3].forEach(im => {
            im.instanceMatrix.needsUpdate = true;
            if (im.instanceColor) im.instanceColor.needsUpdate = true;
            scene.add(im);
        });
    }
}

function buildInstancedLamps(lampNodes) {
    if (!lampNodes.length) return;
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x2e333a, metalness: 0.6, roughness: 0.45 });
    lampHeadMat = new THREE.MeshStandardMaterial({
        color: 0xfef3c7,
        emissive: 0xffd27d,
        emissiveIntensity: 0.05,
        roughness: 0.25
    });

    const poleGeo = new THREE.CylinderGeometry(0.075, 0.125, 6.5, 7);
    poleGeo.translate(0, 3.25, 0);
    const armGeo = new THREE.BoxGeometry(1.35, 0.09, 0.09);
    armGeo.translate(0.62, 6.45, 0);
    const headGeo = new THREE.BoxGeometry(0.52, 0.12, 0.26);
    headGeo.translate(1.22, 6.38, 0);

    const mPole = new THREE.InstancedMesh(poleGeo, poleMat, lampNodes.length);
    const mArm = new THREE.InstancedMesh(armGeo, poleMat, lampNodes.length);
    const mHead = new THREE.InstancedMesh(headGeo, lampHeadMat, lampNodes.length);
    mPole.castShadow = true;

    const dummy = new THREE.Object3D();
    lampNodes.forEach((n, i) => {
        dummy.position.set(n.pos.x, 0, n.pos.z);
        dummy.quaternion.copy(n.quat);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        mPole.setMatrixAt(i, dummy.matrix);
        mArm.setMatrixAt(i, dummy.matrix);
        mHead.setMatrixAt(i, dummy.matrix);
        addCircleCollider(n.pos.x, n.pos.z, 0.22, 6.5, false, true, true);
    });

    [mPole, mArm, mHead].forEach(im => {
        im.instanceMatrix.needsUpdate = true;
        scene.add(im);
    });
}

function buildInstancedBenches(benchNodes) {
    if (!benchNodes.length) return;
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x8b5a34, roughness: 0.82, metalness: 0.04 });
    const ironMat = new THREE.MeshStandardMaterial({ color: 0x262a30, roughness: 0.55, metalness: 0.65 });

    // Local +X faces the river (matching Blender atan2(-oy, -ox) -> Three.js quaternion)
    const seatGeo = new THREE.BoxGeometry(0.52, 0.07, 1.75);
    seatGeo.translate(0.05, 0.46, 0);
    const backGeo = new THREE.BoxGeometry(0.07, 0.44, 1.75);
    backGeo.translate(-0.22, 0.72, 0);
    const legLGeo = new THREE.BoxGeometry(0.48, 0.44, 0.08);
    legLGeo.translate(0, 0.22, -0.72);
    const legRGeo = new THREE.BoxGeometry(0.48, 0.44, 0.08);
    legRGeo.translate(0, 0.22, 0.72);

    const mSeat = new THREE.InstancedMesh(seatGeo, woodMat, benchNodes.length);
    const mBack = new THREE.InstancedMesh(backGeo, woodMat, benchNodes.length);
    const mLegL = new THREE.InstancedMesh(legLGeo, ironMat, benchNodes.length);
    const mLegR = new THREE.InstancedMesh(legRGeo, ironMat, benchNodes.length);
    mSeat.castShadow = true;
    mBack.castShadow = true;

    const dummy = new THREE.Object3D();
    benchNodes.forEach((n, i) => {
        dummy.position.set(n.pos.x, 0.02, n.pos.z);
        dummy.quaternion.copy(n.quat);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        mSeat.setMatrixAt(i, dummy.matrix);
        mBack.setMatrixAt(i, dummy.matrix);
        mLegL.setMatrixAt(i, dummy.matrix);
        mLegR.setMatrixAt(i, dummy.matrix);
    });

    [mSeat, mBack, mLegL, mLegR].forEach(im => {
        im.instanceMatrix.needsUpdate = true;
        scene.add(im);
    });
}

function buildTrafficSignals(signalNodes) {
    trafficSignals = [];
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x333940, metalness: 0.55, roughness: 0.5 });
    const boxMat = new THREE.MeshStandardMaterial({ color: 0x1b1e23, roughness: 0.6 });

    signalNodes.forEach((n, idx) => {
        const g = new THREE.Group();
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.13, 5.2, 8), poleMat);
        pole.position.y = 2.6;
        pole.castShadow = true;
        g.add(pole);

        const housing = new THREE.Mesh(new THREE.BoxGeometry(0.42, 1.15, 0.36), boxMat);
        housing.position.set(0, 4.85, 0);
        g.add(housing);

        const redMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
        const yelMat = new THREE.MeshBasicMaterial({ color: 0x422006 });
        const grnMat = new THREE.MeshBasicMaterial({ color: 0x14532d });

        [0.32, 0.0, -0.32].forEach((ly, li) => {
            const mat = li === 0 ? redMat : (li === 1 ? yelMat : grnMat);
            const lens = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), mat);
            lens.position.set(0, 4.85 + ly, 0.18);
            g.add(lens);
            const lensB = lens.clone();
            lensB.position.z = -0.18;
            g.add(lensB);
        });

        g.position.set(n.pos.x, 0, n.pos.z);
        scene.add(g);
        addCircleCollider(n.pos.x, n.pos.z, 0.25, 5.2, false, true, true);
        trafficSignals.push({ redMat, yelMat, grnMat, phaseOffset: idx * 4.0 });
    });
}

function buildLevelCrossings(crossingNodes) {
    levelCrossings = [];
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.5, roughness: 0.5 });
    const redMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.5 });
    const whtMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.5 });

    crossingNodes.forEach((n, idx) => {
        const g = new THREE.Group();
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 3.6, 8), poleMat);
        pole.position.y = 1.8;
        pole.castShadow = true;
        g.add(pole);

        // St. Andrew's Cross (Andreas haçı)
        [Math.PI / 4, -Math.PI / 4].forEach(ang => {
            const bar = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.18, 0.06), whtMat);
            bar.position.set(0, 2.95, 0.10);
            bar.rotation.z = ang;
            g.add(bar);
            const tip = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.19, 0.07), redMat);
            tip.position.set(0, 2.95, 0.10);
            tip.rotation.z = ang;
            g.add(tip);
        });

        const lampLMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
        const lampRMat = new THREE.MeshBasicMaterial({ color: 0x450a0a });
        const lL = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 6), lampLMat);
        lL.position.set(-0.34, 2.25, 0.14);
        g.add(lL);
        const lR = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 6), lampRMat);
        lR.position.set(0.34, 2.25, 0.14);
        g.add(lR);

        g.position.set(n.pos.x, 0, n.pos.z);
        scene.add(g);
        addCircleCollider(n.pos.x, n.pos.z, 0.25, 3.6, false, true, true);
        levelCrossings.push({ lampLMat, lampRMat, offset: idx * 0.5 });
    });
}

function createGarbageBinsFromPoints(binNodes) {
    bins.length = 0;
    const binGreenMat = new THREE.MeshStandardMaterial({ color: 0x3b6e4c, roughness: 0.62, metalness: 0.16 });
    const binGrayMat = new THREE.MeshStandardMaterial({ color: 0x5c646d, roughness: 0.65, metalness: 0.18 });
    const lidMat = new THREE.MeshStandardMaterial({ color: 0x2e3532, roughness: 0.78 });
    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x1b1d20, roughness: 0.92 });
    const pinMat = new THREE.MeshStandardMaterial({ color: 0x9aa2aa, metalness: 0.7, roughness: 0.35 });
    const bayLineMat = new THREE.MeshBasicMaterial({ color: 0xd4a52a });

    const bodyGeo = new THREE.BoxGeometry(1.25, 1.05, 0.95);
    const pinGeo = new THREE.CylinderGeometry(0.055, 0.055, 0.18, 6);
    const handleGeo = new THREE.CylinderGeometry(0.025, 0.025, 1.15, 6);
    const lidGeo = new THREE.BoxGeometry(1.3, 0.12, 1.0);
    const wheelGeo = new THREE.CylinderGeometry(0.11, 0.11, 0.08, 6);
    const markerGeo = new THREE.ConeGeometry(0.42, 0.85, 4);
    const markerMat = new THREE.MeshBasicMaterial({ color: 0x22c55e });

    binNodes.forEach((sp, idx) => {
        const px = sp.pos.x, pz = sp.pos.z;
        const rotY = (idx % 4) * (Math.PI * 0.5);

        const binGroup = new THREE.Group();
        binGroup.position.set(px, 0.02, pz);
        binGroup.rotation.y = rotY;

        const body = new THREE.Mesh(bodyGeo, idx % 3 === 0 ? binGrayMat : binGreenMat);
        body.position.y = 0.68;
        body.castShadow = true;
        body.receiveShadow = true;
        binGroup.add(body);

        [-0.68, 0.68].forEach(ox => {
            const pin = new THREE.Mesh(pinGeo, pinMat);
            pin.rotation.z = Math.PI / 2;
            pin.position.set(ox, 0.95, 0);
            binGroup.add(pin);
        });
        const handleBar = new THREE.Mesh(handleGeo, pinMat);
        handleBar.rotation.z = Math.PI / 2;
        handleBar.position.set(0, 1.08, -0.54);
        binGroup.add(handleBar);

        const lidPivot = new THREE.Group();
        lidPivot.position.set(0, 1.21, -0.47);
        const lid = new THREE.Mesh(lidGeo, lidMat);
        lid.position.set(0, 0.06, 0.47);
        lidPivot.add(lid);
        binGroup.add(lidPivot);

        const casterWheels = [];
        [[-0.48, -0.34], [0.48, -0.34], [-0.48, 0.34], [0.48, 0.34]].forEach(w => {
            const wh = new THREE.Mesh(wheelGeo, wheelMat);
            wh.rotation.z = Math.PI / 2;
            wh.position.set(w[0], 0.11, w[1]);
            binGroup.add(wh);
            casterWheels.push(wh);
        });

        const marker = new THREE.Mesh(markerGeo, markerMat);
        marker.rotation.x = Math.PI;
        marker.position.y = 2.6;
        binGroup.add(marker);

        // Subtle ground bay outline
        const bayRing = new THREE.Mesh(new THREE.RingGeometry(0.95, 1.12, 4), bayLineMat);
        bayRing.rotation.x = -Math.PI / 2;
        bayRing.rotation.z = Math.PI / 4;
        bayRing.position.y = 0.025;
        binGroup.add(bayRing);

        scene.add(binGroup);

        const col = addAABBCollider(px, pz, 1.35, 1.15, 1.3, false, true, false);
        bins.push({
            id: idx,
            name: sp.name,
            group: binGroup,
            lidPivot: lidPivot,
            casterWheels: casterWheels,
            marker: marker,
            collider: col,
            homePos: new THREE.Vector3(px, 0.02, pz),
            homeRotY: rotY,
            state: 'full'
        });
    });

    state.totalBins = bins.length;
}

function createRuggedWasteMound(cx, cz, rx, ry, rz, seedOffset) {
    const geo = new THREE.IcosahedronGeometry(1, 3);
    const posAttr = geo.attributes.position;
    for (let i = 0; i < posAttr.count; i++) {
        let vx = posAttr.getX(i), vy = posAttr.getY(i), vz = posAttr.getZ(i);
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
    mound.position.set(cx, 0.02, cz);
    mound.castShadow = true;
    mound.receiveShadow = true;
    return mound;
}

function buildAmasyaDumpStation(spawnX, spawnZ) {
    // Pick an open collision-free area for the municipal transfer/dump bay
    const candidates = [
        { x: 310, z: -560 },
        { x: 180, z: -610 },
        { x: 420, z: -520 },
        { x: -160, z: -620 },
        { x: 240, z: -480 },
        { x: spawnX + 80, z: spawnZ - 60 }
    ];
    let chosen = candidates[0];
    for (let i = 0; i < candidates.length; i++) {
        if (isSpotClearOfStatic(candidates[i].x, candidates[i].z, 18.0)) {
            chosen = candidates[i];
            break;
        }
    }

    const cx = chosen.x, cz = chosen.z;
    LANDFILL_GATE_POS.set(cx - 12, 0, cz);
    DUMP_BAY_CENTER.set(cx, 0, cz);
    DUMP_MOUND_CENTER.set(cx + 12, 0, cz);

    const g = new THREE.Group();
    const pad = new THREE.Mesh(
        new THREE.PlaneGeometry(34, 24),
        new THREE.MeshStandardMaterial({ map: Tex.dirt, roughness: 0.95 })
    );
    pad.rotation.x = -Math.PI / 2;
    pad.position.set(cx + 3, 0.02, cz);
    pad.receiveShadow = true;
    g.add(pad);

    const bayMat = new THREE.MeshBasicMaterial({ map: Tex.hazard });
    [
        [cx, cz - 5.2, 11, 0.55],
        [cx, cz + 5.2, 11, 0.55],
        [cx + 5.5, cz, 0.55, 10.8]
    ].forEach(b => {
        const strip = new THREE.Mesh(new THREE.PlaneGeometry(b[2], b[3]), bayMat);
        strip.rotation.x = -Math.PI / 2;
        strip.position.set(b[0], 0.03, b[1]);
        g.add(strip);
    });

    const steelMat = new THREE.MeshStandardMaterial({ color: 0x3b4249, metalness: 0.55, roughness: 0.45 });
    const sign = new THREE.Mesh(
        new THREE.BoxGeometry(0.25, 1.6, 6.2),
        new THREE.MeshStandardMaterial({ map: Tex.dumpBaySign, roughness: 0.48 })
    );
    sign.position.set(cx + 6.5, 3.8, cz - 7.5);
    g.add(sign);
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 3.8, 8), steelMat);
    post.position.set(cx + 6.5, 1.9, cz - 7.5);
    g.add(post);

    landfillMoundMesh = createRuggedWasteMound(cx + 12.5, cz, 5.2, 2.8, 8.2, 1.4);
    g.add(landfillMoundMesh);
    addAABBCollider(cx + 13.5, cz, 8.5, 15.0, 3.0, false, true, false);

    // Tall orange beacon mast so player can spot the dump yard from afar
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.18, 12, 8), steelMat);
    mast.position.set(cx + 15, 6, cz - 10);
    g.add(mast);
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.55, 10, 8), new THREE.MeshBasicMaterial({ color: 0xf59e0b }));
    lamp.position.set(cx + 15, 12.3, cz - 10);
    g.add(lamp);

    scene.add(g);
}

function chooseSafeTruckSpawn(binNodes) {
    // Pick a wide open boulevard / bridge approach where truck, road ahead, AND camera 14m behind are ALL clear!
    function isSpawnAndCameraClear(sx, sz, heading) {
        if (!isSpotClearOfStatic(sx, sz, 4.5)) return false;
        const fx = Math.sin(heading), fz = Math.cos(heading);
        // Check 8m ahead and 8m + 14m behind (so Orta camera never starts inside a building!)
        if (!isSpotClearOfStatic(sx + fx * 7, sz + fz * 7, 3.2)) return false;
        if (!isSpotClearOfStatic(sx - fx * 8, sz - fz * 8, 3.0)) return false;
        if (!isSpotClearOfStatic(sx - fx * 14, sz - fz * 14, 3.0)) return false;
        return true;
    }

    const centralBins = binNodes
        .filter(b => Math.hypot(b.pos.x, b.pos.z) < 460)
        .sort((a, b) => Math.hypot(a.pos.x, a.pos.z) - Math.hypot(b.pos.x, b.pos.z));

    for (let i = 0; i < Math.min(35, centralBins.length); i++) {
        const b = centralBins[i];
        const offsets = [
            [10, 0], [-10, 0], [0, 10], [0, -10],
            [12, 12], [-12, -12], [12, -12], [-12, 12]
        ];
        for (let k = 0; k < offsets.length; k++) {
            const sx = b.pos.x + offsets[k][0];
            const sz = b.pos.z + offsets[k][1];
            const heading = Math.atan2(b.pos.x - sx, b.pos.z - sz);
            if (isSpawnAndCameraClear(sx, sz, heading)) {
                const nearCount = binNodes.filter(o => Math.hypot(o.pos.x - sx, o.pos.z - sz) < 110).length;
                if (nearCount >= 2) {
                    truckSpawn.x = sx;
                    truckSpawn.z = sz;
                    truckSpawn.heading = heading;
                    vehicle.pos.set(sx, 0, sz);
                    vehicle.heading = heading;
                    return;
                }
            }
        }
    }

    // Fallback: Kurtboğan Köprüsü approach (wide open riverside avenue)
    truckSpawn.x = 230;
    truckSpawn.z = -458;
    truckSpawn.heading = Math.PI;
    vehicle.pos.set(truckSpawn.x, 0, truckSpawn.z);
    vehicle.heading = truckSpawn.heading;
}

function updateWorldAnimations(dt, elapsed) {
    // 1. Flowing Yesilirmak water normal map
    if (amasyaWaterMat && amasyaWaterMat.normalMap) {
        amasyaWaterMat.normalMap.offset.x = (elapsed * 0.035) % 1.0;
        amasyaWaterMat.normalMap.offset.y = (elapsed * 0.018) % 1.0;
    }

    // 2. Traffic signals cycling (Red 6s -> Yellow 1.5s -> Green 6s -> Yellow 1.5s)
    for (let i = 0; i < trafficSignals.length; i++) {
        const s = trafficSignals[i];
        const cycle = (elapsed + s.phaseOffset) % 15.0;
        if (cycle < 6.0) {
            s.redMat.color.setHex(0xef4444);
            s.yelMat.color.setHex(0x422006);
            s.grnMat.color.setHex(0x14532d);
        } else if (cycle < 7.5) {
            s.redMat.color.setHex(0x450a0a);
            s.yelMat.color.setHex(0xfacc15);
            s.grnMat.color.setHex(0x14532d);
        } else if (cycle < 13.5) {
            s.redMat.color.setHex(0x450a0a);
            s.yelMat.color.setHex(0x422006);
            s.grnMat.color.setHex(0x22c55e);
        } else {
            s.redMat.color.setHex(0x450a0a);
            s.yelMat.color.setHex(0xfacc15);
            s.grnMat.color.setHex(0x14532d);
        }
    }

    // 3. Level crossing flashing red lights
    for (let i = 0; i < levelCrossings.length; i++) {
        const lc = levelCrossings[i];
        const flip = Math.floor((elapsed + lc.offset) * 2.4) % 2 === 0;
        lc.lampLMat.color.setHex(flip ? 0xef4444 : 0x450a0a);
        lc.lampRMat.color.setHex(flip ? 0x450a0a : 0xef4444);
    }
}

async function loadAmasyaWorld() {
    clearSpatialGrid();
    worldColliders.length = 0;
    minimapRiverPts = [];

    setMapLoadProgress(12, 'Bina çarpışma verileri yükleniyor (colliders.json)...');

    // 1. Load colliders.json
    let collidersData = null;
    try {
        const resp = await fetch('maps/colliders.json');
        if (!resp.ok) throw new Error('HTTP ' + resp.status);
        collidersData = await resp.json();
    } catch (err) {
        setMapLoadProgress(100, 'colliders.json yüklenemedi (yerel sunucu gerekli).');
        showFatalError('maps/colliders.json yüklenemedi. Lütfen oyunu yerel bir HTTP sunucusu üzerinden açın (örn: npx serve . veya python -m http.server 8080).');
        return;
    }

    // Populate 64m spatial hash grid (NEVER Box3().setFromObject on merged Buildings!)
    if (collidersData.bounds) {
        mapBounds.minX = collidersData.bounds.minX + 12;
        mapBounds.maxX = collidersData.bounds.maxX - 12;
        mapBounds.minZ = collidersData.bounds.minZ + 12;
        mapBounds.maxZ = collidersData.bounds.maxZ - 12;
    }

    const bList = collidersData.buildings || [];
    for (let i = 0; i < bList.length; i++) {
        const b = bList[i];
        const w = Math.max(0.5, b.maxX - b.minX);
        const d = Math.max(0.5, b.maxZ - b.minZ);
        if (b.poly && b.poly.length >= 3) {
            addSpatialCollider({
                type: 'poly',
                cx: (b.minX + b.maxX) * 0.5,
                cz: (b.minZ + b.maxZ) * 0.5,
                hx: w * 0.5,
                hz: d * 0.5,
                h: b.h || 10,
                poly: b.poly,
                tall: true,
                active: true
            });
        } else {
            addAABBCollider((b.minX + b.maxX) * 0.5, (b.minZ + b.maxZ) * 0.5, w, d, b.h || 10, true, true, true);
        }
    }

    setMapLoadProgress(30, 'Amasya 3B şehir haritası indiriliyor (amasya_slice.glb)...');

    // 2. Load amasya_slice.glb via GLTFLoader
    const loader = new THREE.GLTFLoader();
    const maxAniso = renderer.capabilities.getMaxAnisotropy ? renderer.capabilities.getMaxAnisotropy() : 4;

    const gltf = await new Promise((resolve, reject) => {
        loader.load(
            'maps/amasya_slice.glb',
            res => resolve(res),
            xhr => {
                if (xhr && xhr.total > 0) {
                    const p = 30 + (xhr.loaded / xhr.total) * 52;
                    setMapLoadProgress(p, 'Amasya 3B şehir haritası yükleniyor (' + Math.round((xhr.loaded / xhr.total) * 100) + '%)...');
                }
            },
            err => reject(err)
        );
    }).catch(err => {
        showFatalError('maps/amasya_slice.glb yüklenemedi: ' + (err && err.message ? err.message : err));
        return null;
    });
    if (!gltf) return;

    setMapLoadProgress(85, 'InstancedMesh ağaçlar, lambalar, banklar ve konteynerler kuruluyor...');

    const mapRoot = gltf.scene;
    scene.add(mapRoot);
    mapRoot.updateMatrixWorld(true);

    const treeNodes = [];
    const lampNodes = [];
    const benchNodes = [];
    const binNodes = [];
    const signalNodes = [];
    const crossingNodes = [];

    let bankBarrierCount = 0;
    let bridgeRailCount = 0;

    mapRoot.traverse(node => {
        if (node.isMesh) {
            const nm = node.name || '';
            const isGroundLike = nm.startsWith('Ground_') || nm.startsWith('Road_') || nm === 'Sidewalks' || nm === 'Parks_Green' || nm === 'Hillside_Scrub' || nm === 'River_Promenade_Green' || nm === 'River_Yesilirmak' || nm === 'Rail_Track';
            node.castShadow = !isGroundLike;
            node.receiveShadow = true;

            const mats = Array.isArray(node.material) ? node.material : [node.material];
            mats.forEach(m => {
                if (!m) return;
                ['map', 'normalMap', 'roughnessMap'].forEach(slot => {
                    if (m[slot]) {
                        m[slot].anisotropy = maxAniso;
                        m[slot].needsUpdate = true;
                    }
                });
                if (m.name === 'Mat_Water' || nm === 'River_Yesilirmak') {
                    m.color.set('#235B57');
                    m.roughness = 0.14;
                    m.metalness = 0.05;
                    if ('envMapIntensity' in m) m.envMapIntensity = 0.9;
                    if (m.normalMap) {
                        m.normalMap.wrapS = THREE.RepeatWrapping;
                        m.normalMap.wrapT = THREE.RepeatWrapping;
                        m.normalScale = new THREE.Vector2(0.45, 0.45);
                    }
                    m.needsUpdate = true;
                    amasyaWaterMat = m;
                }
            });

            // Riverbank safety barriers (multi-material glTF primitives get _1, _2 suffixes!)
            if (nm.startsWith('River_Embankment') || (node.parent && node.parent.name === 'River_Embankment')) {
                bankBarrierCount += addMeshEdgeColliders(node, 3.2, 1.5, 2.0, false);
            } else if (nm.startsWith('Bridge_Guardrails') || (node.parent && node.parent.name === 'Bridge_Guardrails')) {
                bridgeRailCount += addMeshEdgeColliders(node, 3.2, 0.55, 1.2, false);
            } else if (nm.startsWith('River_Yesilirmak') || (node.parent && node.parent.name === 'River_Yesilirmak')) {
                const pos = node.geometry && node.geometry.attributes && node.geometry.attributes.position;
                if (pos) {
                    const v = new THREE.Vector3();
                    const seenR = new Set();
                    for (let i = 0; i < pos.count; i++) {
                        v.fromBufferAttribute(pos, i).applyMatrix4(node.matrixWorld);
                        const k = Math.round(v.x / 18) + ',' + Math.round(v.z / 18);
                        if (!seenR.has(k)) {
                            seenR.add(k);
                            minimapRiverPts.push({ x: v.x, z: v.z });
                        }
                    }
                }
            }
            return;
        }

        // Collect Empty markers by prefix
        const name = node.name || '';
        if (!name) return;
        const pos = new THREE.Vector3();
        const quat = new THREE.Quaternion();
        node.getWorldPosition(pos);
        node.getWorldQuaternion(quat);
        const rec = { name, pos, quat };

        if (name.startsWith('Tree_')) treeNodes.push(rec);
        else if (name.startsWith('Lamp_')) lampNodes.push(rec);
        else if (name.startsWith('Bench_')) benchNodes.push(rec);
        else if (name.startsWith('Bin_')) binNodes.push(rec);
        else if (name.startsWith('Signal_')) signalNodes.push(rec);
        else if (name.startsWith('LevelCrossing_')) crossingNodes.push(rec);
    });

    // Build InstancedMesh & interactive props
    buildInstancedTrees(treeNodes);
    buildInstancedLamps(lampNodes);
    buildInstancedBenches(benchNodes);
    buildTrafficSignals(signalNodes);
    buildLevelCrossings(crossingNodes);
    createGarbageBinsFromPoints(binNodes);

    // Choose safe collision-free truck spawn & dump yard
    chooseSafeTruckSpawn(binNodes);
    buildAmasyaDumpStation(truckSpawn.x, truckSpawn.z);

    if (truckRoot) {
        truckRoot.position.copy(vehicle.pos);
        truckRoot.rotation.y = vehicle.heading;
    }

    // Snap camera immediately behind spawn so first frame is crisp
    const fwdX = Math.sin(vehicle.heading), fwdZ = Math.cos(vehicle.heading);
    camera.position.set(vehicle.pos.x - fwdX * 13.8, 7.0, vehicle.pos.z - fwdZ * 13.8);
    camera.lookAt(vehicle.pos.x + fwdX * 3.0, 1.8, vehicle.pos.z + fwdZ * 3.0);

    // Apply initial daytime lighting
    applyTimeOfDay(0);
    updateMissionUI();
    state.mapReady = true;

    setMapLoadProgress(100, 'Hazır!');
    hideMapLoader();

    // Console verification report
    renderer.render(scene, camera);
    const report = {
        trees: treeNodes.length,
        lamps: lampNodes.length,
        benches: benchNodes.length,
        bins: binNodes.length,
        signals: signalNodes.length,
        crossings: crossingNodes.length,
        colliders_buildings: bList.length,
        colliders_riverbank: bankBarrierCount,
        colliders_bridge_rails: bridgeRailCount,
        spatial_grid_total: spatialGrid.items.length,
        truck_spawn: { x: +truckSpawn.x.toFixed(1), z: +truckSpawn.z.toFixed(1) },
        dump_bay: { x: +DUMP_BAY_CENTER.x.toFixed(1), z: +DUMP_BAY_CENTER.z.toFixed(1) },
        draw_calls: renderer.info.render.calls,
        triangles: renderer.info.render.triangles
    };
    window.__AMASYA_REPORT__ = report;
    const gc = document.getElementById('game-container');
    if (gc) gc.setAttribute('data-amasya-report', JSON.stringify(report));
    console.log('=== AMASYA THREE.JS INTEGRATION REPORT ===', report);
}
