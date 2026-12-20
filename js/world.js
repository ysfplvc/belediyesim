/**
 * ============================================================
 * 5. 4x LARGER LIVING TURKISH CITY, INSTANCED PROPS &
 *    LARGE AUTOMATED GATED LANDFILL (80m x 72m)
 * ============================================================
 */
function buildCity() {
    // 1. Massive Grass Terrain with Bump Map
    const ground = new THREE.Mesh(
        new THREE.PlaneGeometry(520, 520),
        new THREE.MeshStandardMaterial({
            map: Tex.grass, bumpMap: Tex.grassBump, bumpScale: 0.08, roughness: 0.96, metalness: 0.0
        })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    scene.add(ground);

    const roadCoords = [-96, -48, 0, 48, 96];
    const roadMat = new THREE.MeshStandardMaterial({
        map: Tex.road, bumpMap: Tex.roadBump, bumpScale: 0.035, roughness: 0.88, metalness: 0.05,
        polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1
    });
    const interMat = new THREE.MeshStandardMaterial({
        color: 0x363c44, roughness: 0.90,
        polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2
    });
    const curbMat = new THREE.MeshStandardMaterial({
        map: Tex.sidewalk, bumpMap: Tex.sidewalkBump, bumpScale: 0.03, roughness: 0.90
    });
    const roadW = 12;

    // Shared geometries oriented cleanly in world space (zero Euler confusion, zero Z-fighting!)
    const nsRoadGeo = new THREE.PlaneGeometry(roadW, 224);
    nsRoadGeo.rotateX(-Math.PI / 2);

    const ewRoadGeo = new THREE.PlaneGeometry(roadW, 224);
    ewRoadGeo.rotateX(-Math.PI / 2);
    ewRoadGeo.rotateY(Math.PI / 2); // Length runs cleanly along X-axis (East-West)!

    // Main double-lane roads (N-S at y=0.04, E-W at y=0.055)
    roadCoords.forEach(c => {
        const nsRoad = new THREE.Mesh(nsRoadGeo, roadMat);
        nsRoad.position.set(c, 0.04, 0);
        nsRoad.receiveShadow = true;
        scene.add(nsRoad);

        const ewRoad = new THREE.Mesh(ewRoadGeo, roadMat);
        ewRoad.position.set(0, 0.055, c);
        ewRoad.receiveShadow = true;
        scene.add(ewRoad);
    });

    // Intersections (y=0.072) & Zebra Crosswalks (y=0.088)
    const interGeo = new THREE.PlaneGeometry(roadW + 0.5, roadW + 0.5);
    interGeo.rotateX(-Math.PI / 2);
    const zebraGeoNS = new THREE.PlaneGeometry(2.4, 0.72);
    zebraGeoNS.rotateX(-Math.PI / 2);
    const zebraGeoEW = new THREE.PlaneGeometry(2.4, 0.72);
    zebraGeoEW.rotateX(-Math.PI / 2);
    zebraGeoEW.rotateY(Math.PI / 2);
    const zebraMat = new THREE.MeshBasicMaterial({
        color: 0xd8dcd8, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3
    });
    roadCoords.forEach(x => {
        roadCoords.forEach(z => {
            const inter = new THREE.Mesh(interGeo, interMat);
            inter.position.set(x, 0.072, z);
            inter.receiveShadow = true;
            scene.add(inter);

            for (let s = -4.2; s <= 4.2; s += 2.1) {
                const zb1 = new THREE.Mesh(zebraGeoNS, zebraMat);
                zb1.position.set(x + s, 0.088, z - 6.8);
                scene.add(zb1);
                const zb2 = new THREE.Mesh(zebraGeoNS, zebraMat);
                zb2.position.set(x + s, 0.088, z + 6.8);
                scene.add(zb2);
                const zb3 = new THREE.Mesh(zebraGeoEW, zebraMat);
                zb3.position.set(x - 6.8, 0.088, z + s);
                scene.add(zb3);
                const zb4 = new THREE.Mesh(zebraGeoEW, zebraMat);
                zb4.position.set(x + 6.8, 0.088, z + s);
                scene.add(zb4);
            }
        });
    });

    // East Access Boulevard leading straight into Landfill Gate at (112, 0, -48)
    const lfRoadGeo = new THREE.PlaneGeometry(roadW, 38);
    lfRoadGeo.rotateX(-Math.PI / 2);
    lfRoadGeo.rotateY(Math.PI / 2);
    const landfillRoad = new THREE.Mesh(lfRoadGeo, roadMat);
    landfillRoad.position.set(110, 0.055, -48);
    landfillRoad.receiveShadow = true;
    scene.add(landfillRoad);

    // 2. City Blocks (Sidewalks, Parks, Detailed Apartments, Shops & Night Windows!)
    const blockCenters = [-72, -24, 24, 72];
    const shopNames = [
        { name: 'FIRIN', bg: '#7c2d12', fg: '#fde047' },
        { name: 'MARKET', bg: '#14532d', fg: '#ffffff' },
        { name: 'ECZANE', bg: '#1e3a8a', fg: '#fca5a5' },
        { name: 'KAFE', bg: '#451a03', fg: '#fde68a' },
        { name: 'MANAV', bg: '#15803d', fg: '#fef08a' },
        { name: 'KIRTASİYE', bg: '#312e81', fg: '#e0e7ff' },
        { name: 'BERBER', bg: '#334155', fg: '#38bdf8' },
        { name: 'PASTANE', bg: '#831843', fg: '#fce7f3' }
    ];

    // Pre-build shared shop sign materials & glowing facade materials
    const shopSignMats = shopNames.map(s => {
        const sc = document.createElement('canvas');
        sc.width = 256; sc.height = 64;
        const sctx = sc.getContext('2d');
        sctx.fillStyle = s.bg; sctx.fillRect(0, 0, 256, 64);
        sctx.fillStyle = s.fg; sctx.font = 'bold 34px sans-serif';
        sctx.textAlign = 'center'; sctx.textBaseline = 'middle';
        sctx.fillText(s.name, 128, 34);
        const tex = new THREE.CanvasTexture(sc);
        const mat = new THREE.MeshStandardMaterial({
            map: tex, emissive: new THREE.Color(s.bg), emissiveMap: tex, emissiveIntensity: 0.0, roughness: 0.45
        });
        nightWindowMats.push(mat);
        return mat;
    });

    const shopGlassMat = new THREE.MeshStandardMaterial({
        color: 0x3b4e63, emissive: 0xffd592, emissiveIntensity: 0.0, roughness: 0.25, metalness: 0.35
    });
    nightWindowMats.push(shopGlassMat);

    const facadeMats = Tex.facades.map((tex, i) => {
        const fm = new THREE.MeshStandardMaterial({
            map: tex,
            emissive: 0xffd58a,
            emissiveMap: Tex.facadesNight[i],
            emissiveIntensity: 0.0,
            roughness: 0.86,
            metalness: 0.04
        });
        nightWindowMats.push(fm);
        return fm;
    });

    const roofMat = new THREE.MeshStandardMaterial({ color: 0x62676b, roughness: 0.9 });
    const balconyMat = new THREE.MeshStandardMaterial({ color: 0xd0d4d8, roughness: 0.82 });
    const roofPropMat = new THREE.MeshStandardMaterial({ color: 0x8b9094, metalness: 0.3, roughness: 0.65 });

    // Instanced prop transform lists (for rock-solid 60 FPS!)
    const treePositions = [];
    const pinePositions = [];
    const lampPositions = [];
    const fencePostPositions = [];

    let shopIdx = 0;
    blockCenters.forEach((bx, bi) => {
        blockCenters.forEach((bz, bj) => {
            // Curbed sidewalk slab
            const slab = new THREE.Mesh(new THREE.BoxGeometry(36, 0.24, 36), curbMat);
            slab.position.set(bx, 0.12, bz);
            slab.receiveShadow = true;
            scene.add(slab);

            // Make two central/opposite blocks lush Neighborhood Parks!
            const isPark = (bi === 1 && bj === 2) || (bi === 2 && bj === 1);
            if (isPark) {
                const grassPad = new THREE.Mesh(new THREE.BoxGeometry(30, 0.08, 30), new THREE.MeshStandardMaterial({ color: 0x4b6e3c, roughness: 0.95 }));
                grassPad.position.set(bx, 0.26, bz);
                grassPad.receiveShadow = true;
                scene.add(grassPad);

                // Central stone walkway cross + fountain
                const pw1 = new THREE.Mesh(new THREE.BoxGeometry(28, 0.09, 3.2), curbMat);
                pw1.position.set(bx, 0.265, bz);
                scene.add(pw1);
                const pw2 = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.09, 28), curbMat);
                pw2.position.set(bx, 0.265, bz);
                scene.add(pw2);
                const fountain = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.8, 0.7, 14), balconyMat);
                fountain.position.set(bx, 0.55, bz);
                scene.add(fountain);
                const water = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.1, 0.12, 14), new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.15, metalness: 0.3 }));
                water.position.set(bx, 0.88, bz);
                scene.add(water);
                addCircleCollider(bx, bz, 2.8, 1.2, false, true);

                // Park trees (mix of broadleaf & pines)
                [[-10, -10], [10, -10], [-10, 10], [10, 10], [-10, 0], [10, 0]].forEach(([ox, oz], ti) => {
                    if (ti % 2 === 0) treePositions.push({ x: bx + ox, z: bz + oz, s: 0.95 + Math.random() * 0.35 });
                    else pinePositions.push({ x: bx + ox, z: bz + oz, s: 0.95 + Math.random() * 0.3 });
                    addCircleCollider(bx + ox, bz + oz, 0.65, 5, false, true);
                });
            } else {
                // Realistic Turkish apartments with ground shops, balconies & rooftop props
                const spots = [
                    { ox: -7.5, oz: -7.5, w: 12.2, d: 12.0, h: 11 + ((bi + bj) % 3) * 3.8 },
                    { ox: 7.5, oz: -7.5, w: 12.0, d: 12.2, h: 14 + ((bi * 2 + bj) % 3) * 3.2 },
                    { ox: -7.5, oz: 7.5, w: 12.0, d: 11.8, h: 9.5 + ((bi + bj * 2) % 3) * 3.4 },
                    { ox: 7.5, oz: 7.5, w: 12.2, d: 12.0, h: 13 + ((bi + bj) % 2) * 4.5 }
                ];
                spots.forEach((sp, si) => {
                    const fx = bx + sp.ox;
                    const fz = bz + sp.oz;
                    const fMat = facadeMats[(bi * 3 + bj + si) % facadeMats.length];
                    const bMesh = new THREE.Mesh(new THREE.BoxGeometry(sp.w, sp.h, sp.d), fMat);
                    bMesh.position.set(fx, sp.h / 2 + 0.24, fz);
                    bMesh.castShadow = true;
                    bMesh.receiveShadow = true;
                    scene.add(bMesh);

                    // Roof parapet & props (water tank / AC unit / chimney)
                    const cap = new THREE.Mesh(new THREE.BoxGeometry(sp.w + 0.35, 0.55, sp.d + 0.35), roofMat);
                    cap.position.set(fx, sp.h + 0.48, fz);
                    scene.add(cap);
                    const wTank = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 1.8, 10), roofPropMat);
                    wTank.position.set(fx - sp.w * 0.24, sp.h + 1.5, fz - sp.d * 0.2);
                    scene.add(wTank);
                    const acBox = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.1, 1.2), roofPropMat);
                    acBox.position.set(fx + sp.w * 0.22, sp.h + 1.15, fz + sp.d * 0.18);
                    scene.add(acBox);

                    // Ground-floor shop awning + glowing storefront glass + crisp sign
                    if ((si + bi) % 2 === 0) {
                        const sMat = shopSignMats[shopIdx % shopSignMats.length];
                        shopIdx++;
                        const faceZ = fz + (sp.oz > 0 ? sp.d / 2 + 0.08 : -sp.d / 2 - 0.08);
                        const sign = new THREE.Mesh(new THREE.BoxGeometry(sp.w * 0.62, 1.05, 0.18), sMat);
                        sign.position.set(fx, 3.65, faceZ);
                        scene.add(sign);
                        const storeGlass = new THREE.Mesh(new THREE.BoxGeometry(sp.w * 0.72, 2.6, 0.10), shopGlassMat);
                        storeGlass.position.set(fx, 1.65, faceZ);
                        scene.add(storeGlass);
                    }

                    // Projecting apartment balconies (2 floors)
                    for (let by = 5.5; by < sp.h - 2.2; by += 3.6) {
                        const balZ = fz + (sp.oz > 0 ? sp.d / 2 + 0.52 : -sp.d / 2 - 0.52);
                        const bal = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.95, 1.0), balconyMat);
                        bal.position.set(fx, by, balZ);
                        scene.add(bal);
                    }

                    addAABBCollider(fx, fz, sp.w + 0.4, sp.d + 0.4, sp.h, true, true);
                });
            }

            // Street corner trees & street lamps
            [[-16.2, -16.2], [16.2, 16.2]].forEach(([ox, oz]) => {
                lampPositions.push({ x: bx + ox, z: bz + oz, rotY: ox < 0 ? 0 : Math.PI });
                addCircleCollider(bx + ox, bz + oz, 0.30, 6.5, false, true);
            });
            treePositions.push({ x: bx - 16.2, z: bz + 15.8, s: 0.9 });
            addCircleCollider(bx - 16.2, bz + 15.8, 0.55, 5, false, true);
        });
    });

    // 3. High-Detail Instanced Vegetation & Street Lamps (Smooth PC quality, 60 FPS!)
    // Add dense perimeter forest belt around the city & landfill edges
    for (let x = -126; x <= 204; x += 11) {
        if (Math.random() > 0.15) pinePositions.push({ x: x + (Math.random() - 0.5) * 4, z: -118 - Math.random() * 18, s: 1.15 + Math.random() * 0.55 });
        if (Math.random() > 0.15) treePositions.push({ x: x + (Math.random() - 0.5) * 4, z: 118 + Math.random() * 18, s: 1.10 + Math.random() * 0.5 });
        if (Math.random() > 0.35) treePositions.push({ x: x + (Math.random() - 0.5) * 5, z: -138 - Math.random() * 20, s: 1.3 + Math.random() * 0.6 });
        if (Math.random() > 0.35) pinePositions.push({ x: x + (Math.random() - 0.5) * 5, z: 138 + Math.random() * 20, s: 1.3 + Math.random() * 0.6 });
    }
    for (let z = -114; z <= 114; z += 11) {
        if (Math.random() > 0.15) pinePositions.push({ x: -118 - Math.random() * 18, z: z + (Math.random() - 0.5) * 4, s: 1.15 + Math.random() * 0.55 });
        if (Math.random() > 0.25) treePositions.push({ x: -138 - Math.random() * 22, z: z + (Math.random() - 0.5) * 5, s: 1.3 + Math.random() * 0.6 });
        if (z < -88 || z > -8) {
            if (Math.random() > 0.15) treePositions.push({ x: 118 + Math.random() * 16, z: z + (Math.random() - 0.5) * 4, s: 1.1 + Math.random() * 0.5 });
        }
        if (Math.random() > 0.15) pinePositions.push({ x: 202 + Math.random() * 18, z: z + (Math.random() - 0.5) * 4, s: 1.2 + Math.random() * 0.6 });
    }

    const dummy = new THREE.Object3D();

    // Broadleaf Trees (Smooth 14-segment trunks + organic multi-sphere canopies, NOT low-poly!)
    if (treePositions.length > 0) {
        const trunkGeo = new THREE.CylinderGeometry(0.22, 0.36, 3.4, 12);
        const trunkMat = new THREE.MeshStandardMaterial({ color: 0x4e3b2b, roughness: 0.94 });
        const crownGeo = new THREE.SphereGeometry(2.15, 14, 10);
        const crownMat = new THREE.MeshStandardMaterial({ color: 0x335a2d, roughness: 0.90 });
        const crownTopMat = new THREE.MeshStandardMaterial({ color: 0x436d38, roughness: 0.88 });

        const trunkIM = new THREE.InstancedMesh(trunkGeo, trunkMat, treePositions.length);
        const crownIM = new THREE.InstancedMesh(crownGeo, crownMat, treePositions.length);
        const crownTopIM = new THREE.InstancedMesh(crownGeo, crownTopMat, treePositions.length);
        trunkIM.castShadow = true; crownIM.castShadow = true; crownIM.receiveShadow = true;

        treePositions.forEach((p, i) => {
            dummy.position.set(p.x, 1.7 * p.s, p.z); dummy.scale.set(p.s, p.s, p.s); dummy.rotation.set(0, i * 0.7, 0); dummy.updateMatrix();
            trunkIM.setMatrixAt(i, dummy.matrix);
            dummy.position.set(p.x, 4.2 * p.s, p.z); dummy.scale.set(p.s * 1.05, p.s * 0.82, p.s * 1.02); dummy.updateMatrix();
            crownIM.setMatrixAt(i, dummy.matrix);
            dummy.position.set(p.x + 0.45 * p.s, 5.25 * p.s, p.z - 0.32 * p.s); dummy.scale.set(p.s * 0.72, p.s * 0.68, p.s * 0.72); dummy.updateMatrix();
            crownTopIM.setMatrixAt(i, dummy.matrix);
        });
        scene.add(trunkIM, crownIM, crownTopIM);
    }

    // Pine Trees (Smooth 14-segment cones, 3 lush tiers!)
    if (pinePositions.length > 0) {
        const pTrunkGeo = new THREE.CylinderGeometry(0.18, 0.30, 2.6, 10);
        const pConeGeo = new THREE.ConeGeometry(2.0, 3.8, 14);
        const pTrunkIM = new THREE.InstancedMesh(pTrunkGeo, new THREE.MeshStandardMaterial({ color: 0x483526, roughness: 0.94 }), pinePositions.length);
        const pCone1IM = new THREE.InstancedMesh(pConeGeo, new THREE.MeshStandardMaterial({ color: 0x22442c, roughness: 0.90 }), pinePositions.length);
        const pCone2IM = new THREE.InstancedMesh(pConeGeo, new THREE.MeshStandardMaterial({ color: 0x2b5336, roughness: 0.88 }), pinePositions.length);
        pCone1IM.castShadow = true;

        pinePositions.forEach((p, i) => {
            dummy.position.set(p.x, 1.3 * p.s, p.z); dummy.scale.set(p.s, p.s, p.s); dummy.rotation.set(0, i, 0); dummy.updateMatrix();
            pTrunkIM.setMatrixAt(i, dummy.matrix);
            dummy.position.set(p.x, 3.6 * p.s, p.z); dummy.scale.set(p.s, p.s, p.s); dummy.updateMatrix();
            pCone1IM.setMatrixAt(i, dummy.matrix);
            dummy.position.set(p.x, 5.7 * p.s, p.z); dummy.scale.set(p.s * 0.72, p.s * 0.88, p.s * 0.72); dummy.updateMatrix();
            pCone2IM.setMatrixAt(i, dummy.matrix);
        });
        scene.add(pTrunkIM, pCone1IM, pCone2IM);
    }

    // Sculpted Surrounding Mountain & Foothill Terrain enclosing the entire valley!
    buildSurroundingMountains();

    // Street Lamps (Instanced poles + glowing bulbs + selective warm PointLights)
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.65, roughness: 0.4 });
    const bulbMat = new THREE.MeshBasicMaterial({ color: 0x64748b });
    streetLampBulbMats.push(bulbMat);

    const poleIM = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.11, 0.16, 6.8, 7), poleMat, lampPositions.length);
    const armIM = new THREE.InstancedMesh(new THREE.BoxGeometry(1.5, 0.14, 0.16), poleMat, lampPositions.length);
    const bulbIM = new THREE.InstancedMesh(new THREE.BoxGeometry(0.68, 0.14, 0.34), bulbMat, lampPositions.length);
    lampPositions.forEach((p, i) => {
        const dir = p.rotY === 0 ? 1 : -1;
        dummy.position.set(p.x, 3.4, p.z); dummy.scale.set(1, 1, 1); dummy.rotation.set(0, 0, 0); dummy.updateMatrix();
        poleIM.setMatrixAt(i, dummy.matrix);
        dummy.position.set(p.x + dir * 0.65, 6.72, p.z); dummy.updateMatrix();
        armIM.setMatrixAt(i, dummy.matrix);
        dummy.position.set(p.x + dir * 1.12, 6.60, p.z); dummy.updateMatrix();
        bulbIM.setMatrixAt(i, dummy.matrix);

        // Add selective real PointLights on major avenue lamps for gorgeous night performance!
        if (i % 4 === 0 && streetLampLights.length < 10) {
            const pl = new THREE.PointLight(0xffd28e, 0, 26, 1.8);
            pl.position.set(p.x + dir * 1.12, 6.2, p.z);
            scene.add(pl);
            streetLampLights.push(pl);
        }
    });
    scene.add(poleIM, armIM, bulbIM);

    // 4. LARGE AUTOMATED GATED LANDFILL (80m x 72m: X = 112..192, Z = -84..-12)
    buildLargeLandfill(fencePostPositions, bulbMat);

    // Instanced Fence Posts around Landfill
    if (fencePostPositions.length > 0) {
        const postIM = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.08, 0.08, 3.6, 6), poleMat, fencePostPositions.length);
        fencePostPositions.forEach((p, i) => {
            dummy.position.set(p.x, 1.8, p.z); dummy.scale.set(1, 1, 1); dummy.rotation.set(0, 0, 0); dummy.updateMatrix();
            postIM.setMatrixAt(i, dummy.matrix);
        });
        scene.add(postIM);
    }

    // 5. 15 Full Overflowing Dumpsters Across the 4x City
    buildFullDumpsters();

    // 6. Initialize Living City (16 AI Traffic Vehicles + 24 Pedestrians)
    if (typeof buildLivingCity === 'function') buildLivingCity(roadCoords, blockCenters);
}

function buildSurroundingMountains() {
    // High-resolution smooth mountain ring surrounding the 4x city & landfill valley
    const size = 680;
    const segs = 96;
    const geo = new THREE.PlaneGeometry(size, size, segs, segs);
    geo.rotateX(-Math.PI / 2);

    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const cForest = new THREE.Color(0x324829);
    const cRock = new THREE.Color(0x63584b);
    const cPeak = new THREE.Color(0x887d70);
    const tmpCol = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i) + 32; // center roughly on city + landfill
        const z = pos.getZ(i);
        pos.setX(i, x);

        // Distance outside the flat city + landfill basin (X: -120..204, Z: -120..120)
        const dx = Math.max(0, -122 - x, x - 206);
        const dz = Math.max(0, -122 - z, z - 122);
        const distOut = Math.hypot(dx, dz);

        let h = -0.18;
        if (distOut > 0.1) {
            const ramp = Math.min(1, distOut / 110);
            const smoothRamp = ramp * ramp * (3 - 2 * ramp);
            const ridge1 = Math.sin(x * 0.022 + z * 0.015) * 0.5 + 0.5;
            const ridge2 = Math.cos(x * 0.041 - z * 0.033) * 0.5 + 0.5;
            const detail = Math.sin(x * 0.085 + z * 0.072) * 0.5 + 0.5;
            h = smoothRamp * (18 + ridge1 * 34 + ridge2 * 22 + detail * 8);
        }
        pos.setY(i, h);

        // Blend forest foothills -> rocky slopes -> sunlit peaks
        if (h < 16) tmpCol.copy(cForest).lerp(cRock, Math.max(0, h / 16) * 0.45);
        else if (h < 42) tmpCol.copy(cRock).lerp(cPeak, (h - 16) / 26 * 0.55);
        else tmpCol.copy(cPeak);

        colors[i * 3] = tmpCol.r;
        colors[i * 3 + 1] = tmpCol.g;
        colors[i * 3 + 2] = tmpCol.b;
    }

    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();

    const mtnMat = new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.95,
        metalness: 0.02
    });
    const mtnMesh = new THREE.Mesh(geo, mtnMat);
    mtnMesh.receiveShadow = true;
    scene.add(mtnMesh);
}

function buildLargeLandfill(fencePostPositions, bulbMat) {
    // 80m x 72m pad: X = 112..192, Z = -84..-12 (center X=152, Z=-48)
    const pad = new THREE.Mesh(
        new THREE.PlaneGeometry(80, 72),
        new THREE.MeshStandardMaterial({ map: Tex.dirt, roughness: 0.96 })
    );
    pad.rotation.x = -Math.PI / 2;
    pad.position.set(152, 0.03, -48);
    pad.receiveShadow = true;
    scene.add(pad);

    const wallMat = new THREE.MeshStandardMaterial({ color: 0x6b7278, roughness: 0.92 });
    const wireMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.65, metalness: 0.5, transparent: true, opacity: 0.45, side: THREE.DoubleSide });
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x2f353c, metalness: 0.65, roughness: 0.45 });

    // Concrete Perimeter Walls + Wire Mesh Topping
    const addWall = (cx, cz, w, d) => {
        const wall = new THREE.Mesh(new THREE.BoxGeometry(w, 2.4, d), wallMat);
        wall.position.set(cx, 1.2, cz); wall.castShadow = true; wall.receiveShadow = true; scene.add(wall);
        const wire = new THREE.Mesh(new THREE.BoxGeometry(w, 1.3, d > w ? d : 0.08), wireMat);
        wire.position.set(cx, 3.05, cz); scene.add(wire);
        addAABBCollider(cx, cz, w, d, 3.8, true, true);
    };
    addWall(152, -84, 80, 0.8); // North
    addWall(152, -12, 80, 0.8); // South
    addWall(192, -48, 0.8, 72); // East
    addWall(112, -70, 0.8, 28); // West North of gate
    addWall(112, -26, 0.8, 28); // West South of gate

    // Fence posts along perimeter
    for (let x = 112; x <= 192; x += 8) {
        fencePostPositions.push({ x, z: -84 }, { x, z: -12 });
    }
    for (let z = -84; z <= -12; z += 8) {
        fencePostPositions.push({ x: 192, z });
        if (Math.abs(z + 48) > 8) fencePostPositions.push({ x: 112, z });
    }

    // Overhead Gate Arch + Signs at X=112, Z=-48
    [-7.5, 7.5].forEach(dz => {
        const p = new THREE.Mesh(new THREE.BoxGeometry(1.1, 6.4, 1.1), wallMat);
        p.position.set(112, 3.2, -48 + dz); p.castShadow = true; scene.add(p);
    });
    const beam = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.4, 16.2), steelMat);
    beam.position.set(112, 6.2, -48); scene.add(beam);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(11.0, 2.8), new THREE.MeshBasicMaterial({ map: Tex.yardSign }));
    sign.rotation.y = -Math.PI / 2; sign.position.set(111.35, 6.2, -48); scene.add(sign);

    // Double Heavy Iron Swing Gates + Rising Barrier
    gateObj.leftPivot = new THREE.Group();
    gateObj.leftPivot.position.set(112, 0, -54.8);
    const gl = new THREE.Mesh(new THREE.BoxGeometry(0.28, 3.0, 6.8), steelMat);
    gl.position.set(0, 1.5, 3.4); gateObj.leftPivot.add(gl);
    scene.add(gateObj.leftPivot);

    gateObj.rightPivot = new THREE.Group();
    gateObj.rightPivot.position.set(112, 0, -41.2);
    const gr = new THREE.Mesh(new THREE.BoxGeometry(0.28, 3.0, 6.8), steelMat);
    gr.position.set(0, 1.5, -3.4); gateObj.rightPivot.add(gr);
    scene.add(gateObj.rightPivot);

    gateObj.barrierPivot = new THREE.Group();
    gateObj.barrierPivot.position.set(109.5, 1.1, -41.4);
    const barArm = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 12.6), new THREE.MeshStandardMaterial({ map: Tex.redWhiteStrip }));
    barArm.position.set(0, 0, -6.3);
    gateObj.barrierPivot.add(barArm);
    scene.add(gateObj.barrierPivot);

    gateObj.statusLightMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
    const sigBox = new THREE.Mesh(new THREE.BoxGeometry(0.6, 1.2, 0.6), steelMat);
    sigBox.position.set(109.5, 3.4, -41.4); scene.add(sigBox);
    const sigLamp = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 8), gateObj.statusLightMat);
    sigLamp.position.set(109.2, 3.4, -41.4); scene.add(sigLamp);

    gateObj.collider = addAABBCollider(112, -48, 1.2, 13.6, 3.5, true, true);

    // Weighbridge Scale Platform & Security Booth
    const scale = new THREE.Mesh(new THREE.BoxGeometry(11.5, 0.22, 4.4), new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.6, roughness: 0.5 }));
    scale.position.set(123, 0.11, -48); scale.receiveShadow = true; scene.add(scale);

    const booth = new THREE.Mesh(new THREE.BoxGeometry(4.4, 3.2, 3.6), new THREE.MeshStandardMaterial({ color: 0xd9dce0, roughness: 0.78 }));
    booth.position.set(122, 1.6, -40.5); booth.castShadow = true; scene.add(booth);
    const boothGlass = new THREE.Mesh(new THREE.BoxGeometry(3.8, 1.1, 0.12), new THREE.MeshStandardMaterial({ color: 0x334155, emissive: 0xffd592, emissiveIntensity: 0.0, roughness: 0.2 }));
    boothGlass.position.set(122, 2.0, -42.32); scene.add(boothGlass);
    nightWindowMats.push(boothGlass.material);
    addAABBCollider(122, -40.5, 4.6, 3.8, 3.2, true, true);

    // Yellow Dump Bay Pad at X=148, Z=-48
    const bayPad = new THREE.Mesh(new THREE.PlaneGeometry(18, 16), new THREE.MeshBasicMaterial({ map: Tex.binZone, transparent: true }));
    bayPad.rotation.x = -Math.PI / 2; bayPad.position.set(DUMP_BAY_CENTER.x, 0.05, DUMP_BAY_CENTER.z); scene.add(bayPad);

    // Multi-faceted Rugged Garbage Mounds
    const moundMat = new THREE.MeshStandardMaterial({
        map: Tex.wasteMound, bumpMap: Tex.wasteBump, bumpScale: 0.18, roughness: 0.98
    });
    const moundGeo = new THREE.ConeGeometry(13.5, 6.4, 14, 3);
    const posAttr = moundGeo.attributes.position;
    for (let i = 0; i < posAttr.count; i++) {
        const py = posAttr.getY(i);
        if (py > -2.5) {
            posAttr.setX(i, posAttr.getX(i) + (Math.random() - 0.5) * 1.6);
            posAttr.setZ(i, posAttr.getZ(i) + (Math.random() - 0.5) * 1.6);
        }
    }
    moundGeo.computeVertexNormals();
    landfillMoundMesh = new THREE.Mesh(moundGeo, moundMat);
    landfillMoundMesh.position.set(DUMP_MOUND_CENTER.x, 2.9, DUMP_MOUND_CENTER.z);
    landfillMoundMesh.castShadow = true; landfillMoundMesh.receiveShadow = true;
    scene.add(landfillMoundMesh);

    const m2 = new THREE.Mesh(new THREE.ConeGeometry(9.5, 4.6, 12), moundMat);
    m2.position.set(174, 2.0, -68); scene.add(m2);
    const m3 = new THREE.Mesh(new THREE.ConeGeometry(10.0, 4.8, 12), moundMat);
    m3.position.set(176, 2.1, -28); scene.add(m3);
    addCircleCollider(DUMP_MOUND_CENTER.x, DUMP_MOUND_CENTER.z, 11.2, 6, false, true);
    addCircleCollider(174, -68, 8.0, 4.6, false, true);
    addCircleCollider(176, -28, 8.5, 4.8, false, true);

    // Parked Tracked Bulldozer inside Landfill
    const doz = new THREE.Group();
    doz.position.set(154, 0, -26);
    doz.rotation.y = -0.6;
    const yellowMat = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.45, metalness: 0.15 });
    const trackMat = new THREE.MeshStandardMaterial({ color: 0x1e2024, roughness: 0.85 });
    [-1.1, 1.1].forEach(tx => {
        const tr = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.95, 4.2), trackMat);
        tr.position.set(tx, 0.48, 0); tr.castShadow = true; doz.add(tr);
    });
    const dBody = new THREE.Mesh(new THREE.BoxGeometry(1.85, 1.25, 2.8), yellowMat);
    dBody.position.set(0, 1.35, -0.2); dBody.castShadow = true; doz.add(dBody);
    const dCab = new THREE.Mesh(new THREE.BoxGeometry(1.55, 1.35, 1.55), yellowMat);
    dCab.position.set(0, 2.55, -0.65); dCab.castShadow = true; doz.add(dCab);
    const blade = new THREE.Mesh(new THREE.BoxGeometry(3.5, 1.15, 0.35), steelMat);
    blade.position.set(0, 0.72, 2.65); blade.castShadow = true; doz.add(blade);
    scene.add(doz);
    addAABBCollider(154, -26, 4.2, 4.8, 3.2, false, true);

    // Tall Floodlight Towers (Light up the landfill at night!)
    [[118, -78], [186, -78], [186, -18], [136, -18]].forEach(([fx, fz]) => {
        const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.32, 11.5, 8), steelMat);
        tower.position.set(fx, 5.75, fz); scene.add(tower);
        const head = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.75, 0.65), bulbMat);
        head.position.set(fx, 11.5, fz); scene.add(head);
        const pl = new THREE.PointLight(0xfff0d1, 0, 48, 1.5);
        pl.position.set(fx, 11.0, fz); scene.add(pl);
        streetLampLights.push(pl);
    });
}

function buildFullDumpsters() {
    // 15 carefully placed curbside dumpster spots across the 4x city
    const spots = [
        { x: 7.4, z: 18, rotY: Math.PI / 2 },
        { x: -7.4, z: -22, rotY: -Math.PI / 2 },
        { x: 40.6, z: -18, rotY: -Math.PI / 2 },
        { x: 55.4, z: 22, rotY: Math.PI / 2 },
        { x: -40.6, z: 16, rotY: Math.PI / 2 },
        { x: -55.4, z: -26, rotY: -Math.PI / 2 },
        { x: 18, z: -40.6, rotY: Math.PI },
        { x: -24, z: 40.6, rotY: 0 },
        { x: 24, z: 55.4, rotY: Math.PI },
        { x: 88.6, z: 16, rotY: -Math.PI / 2 },
        { x: 88.6, z: -22, rotY: -Math.PI / 2 },
        { x: -88.6, z: 20, rotY: Math.PI / 2 },
        { x: -88.6, z: -68, rotY: Math.PI / 2 },
        { x: -20, z: -88.6, rotY: 0 },
        { x: 64, z: -88.6, rotY: 0 }
    ];
    state.totalBins = spots.length;

    const binMat = new THREE.MeshStandardMaterial({ color: 0x2d6a4f, roughness: 0.55, metalness: 0.25 });
    const lidMat = new THREE.MeshStandardMaterial({ color: 0x1b4332, roughness: 0.65 });
    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x181a1d, roughness: 0.85 });
    const bagBlackMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.65 });
    const bagBlueMat = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.6 });
    const boxMat = new THREE.MeshStandardMaterial({ color: 0xa17c52, roughness: 0.9 });

    spots.forEach((sp, idx) => {
        // Sidewalk top surface is at y = 0.24 -> sit yellow slot & bin wheels cleanly ON TOP!
        const slot = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 1.9), new THREE.MeshBasicMaterial({ map: Tex.binZone, transparent: true }));
        slot.rotation.x = -Math.PI / 2;
        slot.position.set(sp.x, 0.255, sp.z);
        scene.add(slot);

        const binGroup = new THREE.Group();
        binGroup.position.set(sp.x, 0.24, sp.z);
        binGroup.rotation.y = sp.rotY;

        const body = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.96, 0.96), binMat);
        body.position.y = 0.62;
        body.castShadow = true;
        body.receiveShadow = true;
        binGroup.add(body);

        // Lid slightly ajar on FULL dumpsters!
        const lidPivot = new THREE.Group();
        lidPivot.position.set(0, 1.10, -0.46);
        const lid = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.11, 1.00), lidMat);
        lid.position.set(0, 0.055, 0.46);
        lid.castShadow = true;
        lidPivot.add(lid);
        lidPivot.rotation.x = -0.34; // ajar because overflowing!
        binGroup.add(lidPivot);

        // Overflowing visible trash bags & cardboard inside full bin!
        const trashGroup = new THREE.Group();
        const b1 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.24, 0), bagBlackMat);
        b1.position.set(-0.26, 1.10, 0.06); trashGroup.add(b1);
        const b2 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.22, 0), bagBlueMat);
        b2.position.set(0.24, 1.08, -0.05); trashGroup.add(b2);
        const bx1 = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.24, 0.28), boxMat);
        bx1.position.set(0.0, 1.14, 0.16); bx1.rotation.set(0.25, 0.4, 0.18); trashGroup.add(bx1);
        binGroup.add(trashGroup);

        // Handle bar
        const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.16, 8), new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.8, roughness: 0.3 }));
        handle.rotation.z = Math.PI / 2;
        handle.position.set(0, 0.96, 0.56);
        binGroup.add(handle);

        const casterWheels = [];
        [[-0.46, -0.36], [0.46, -0.36], [-0.46, 0.36], [0.46, 0.36]].forEach(([wx, wz]) => {
            const cw = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.07, 10), wheelMat);
            cw.rotation.z = Math.PI / 2;
            cw.position.set(wx, 0.11, wz);
            binGroup.add(cw);
            casterWheels.push(cw);
        });

        const marker = new THREE.Mesh(
            new THREE.ConeGeometry(0.38, 0.72, 6),
            new THREE.MeshBasicMaterial({ color: 0x22c55e, transparent: true, opacity: 0.86 })
        );
        marker.position.y = 2.5;
        marker.rotation.x = Math.PI;
        binGroup.add(marker);

        scene.add(binGroup);

        const col = addAABBCollider(sp.x, sp.z, 1.35, 1.15, 1.3, false, true);
        bins.push({
            id: idx,
            group: binGroup,
            lidPivot,
            trashGroup,
            casterWheels,
            marker,
            collider: col,
            homePos: new THREE.Vector3(sp.x, 0.24, sp.z),
            homeRotY: sp.rotY,
            state: 'full'
        });
    });
}
