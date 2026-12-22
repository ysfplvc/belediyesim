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
    groundMeshRef = ground;
    scene.add(ground);

    const roadCoords = [-96, -48, 0, 48, 96];
    // Properly tile 204m road length (14.5m per tile -> flush with outer ring road, NO stubby dead-ends!)
    Tex.road.repeat.set(1, 14);
    Tex.roadBump.repeat.set(1, 14);
    Tex.roadRough.repeat.set(1, 14);
    const roadMat = new THREE.MeshStandardMaterial({
        map: Tex.road,
        bumpMap: Tex.roadBump, bumpScale: 0.04,
        roughnessMap: Tex.roadRough, roughness: 1.0, metalness: 0.06,
        polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1
    });
    roadMatRef = roadMat;

    const lfRoadTex = Tex.road.clone();
    lfRoadTex.repeat.set(1, 2);
    lfRoadTex.needsUpdate = true;
    const lfRoadBump = Tex.roadBump.clone();
    lfRoadBump.repeat.set(1, 2);
    lfRoadBump.needsUpdate = true;
    const lfRoadRough = Tex.roadRough.clone();
    lfRoadRough.repeat.set(1, 2);
    lfRoadRough.needsUpdate = true;
    const lfRoadMat = new THREE.MeshStandardMaterial({
        map: lfRoadTex,
        bumpMap: lfRoadBump, bumpScale: 0.04,
        roughnessMap: lfRoadRough, roughness: 1.0, metalness: 0.06,
        polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1
    });

    const interMat = new THREE.MeshStandardMaterial({
        map: Tex.interAsphalt,
        bumpMap: Tex.roadBump, bumpScale: 0.025, roughness: 0.90, metalness: 0.05,
        polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2
    });

    Tex.sidewalk.repeat.set(10, 10);
    Tex.sidewalkBump.repeat.set(10, 10);
    Tex.sidewalkRough.repeat.set(10, 10);
    const sidewalkMat = new THREE.MeshStandardMaterial({
        map: Tex.sidewalk,
        bumpMap: Tex.sidewalkBump, bumpScale: 0.04,
        roughnessMap: Tex.sidewalkRough, roughness: 1.0
    });
    const curbStoneMat = new THREE.MeshStandardMaterial({
        map: Tex.curb, bumpMap: Tex.sidewalkBump, bumpScale: 0.03, roughness: 0.88
    });
    const drainGrateMat = new THREE.MeshStandardMaterial({
        map: Tex.drainGrate, roughness: 0.58, metalness: 0.65,
        polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3
    });
    const curbMat = sidewalkMat;
    const roadW = 12;

    // Flush outer ring road length = 204m (-102..+102, ends cleanly at outer curb edge with ZERO dead-end stubs!)
    const nsRoadGeo = new THREE.PlaneGeometry(roadW, 204);
    nsRoadGeo.rotateX(-Math.PI / 2);

    const ewRoadGeo = new THREE.PlaneGeometry(roadW, 204);
    ewRoadGeo.rotateX(-Math.PI / 2);
    ewRoadGeo.rotateY(Math.PI / 2); // Length runs cleanly along X-axis (East-West)!

    // Main double-lane roads (N-S at y=0.032, E-W at y=0.036 — flush with intersections & ground!)
    roadCoords.forEach(c => {
        const nsRoad = new THREE.Mesh(nsRoadGeo, roadMat);
        nsRoad.position.set(c, 0.032, 0);
        nsRoad.receiveShadow = true;
        scene.add(nsRoad);

        const ewRoad = new THREE.Mesh(ewRoadGeo, roadMat);
        ewRoad.position.set(0, 0.036, c);
        ewRoad.receiveShadow = true;
        scene.add(ewRoad);
    });

    // Intersections (y=0.042) & Zebra Crosswalks (y=0.052) — matching sRGB asphalt, zero blue patch!
    const interGeo = new THREE.PlaneGeometry(roadW + 0.12, roadW + 0.12);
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
            inter.position.set(x, 0.042, z);
            inter.receiveShadow = true;
            scene.add(inter);

            for (let s = -4.2; s <= 4.2; s += 2.1) {
                if (z > -96) { const zb1 = new THREE.Mesh(zebraGeoNS, zebraMat); zb1.position.set(x + s, 0.052, z - 6.8); scene.add(zb1); }
                if (z <  96) { const zb2 = new THREE.Mesh(zebraGeoNS, zebraMat); zb2.position.set(x + s, 0.052, z + 6.8); scene.add(zb2); }
                if (x > -96) { const zb3 = new THREE.Mesh(zebraGeoEW, zebraMat); zb3.position.set(x - 6.8, 0.052, z + s); scene.add(zb3); }
                if (x <  96) { const zb4 = new THREE.Mesh(zebraGeoEW, zebraMat); zb4.position.set(x + 6.8, 0.052, z + s); scene.add(zb4); }
            }
        });
    });

    // Outer perimeter concrete curb walls framing the ring road outer edge (eliminates dead-end look!)
    const outerCurbNS = new THREE.BoxGeometry(0.45, 0.28, 204.6);
    const outerCurbEW = new THREE.BoxGeometry(204.6, 0.28, 0.45);
    [
        { geo: outerCurbNS, x: -102.2, z: 0 },
        { geo: outerCurbEW, x: 0, z: -102.2 },
        { geo: outerCurbEW, x: 0, z: 102.2 }
    ].forEach(c => {
        const cm = new THREE.Mesh(c.geo, curbStoneMat);
        cm.position.set(c.x, 0.14, c.z); cm.receiveShadow = true; scene.add(cm);
    });
    // East outer curb split cleanly around the Landfill access road at Z = -48
    const eCurb1 = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.28, 48.0), curbStoneMat);
    eCurb1.position.set(102.2, 0.14, -78.2); scene.add(eCurb1);
    const eCurb2 = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.28, 144.0), curbStoneMat);
    eCurb2.position.set(102.2, 0.14, 30.2); scene.add(eCurb2);

    // East Access Boulevard leading straight into Landfill Gate at (112, 0, -48)
    const lfRoadGeo = new THREE.PlaneGeometry(roadW, 20);
    lfRoadGeo.rotateX(-Math.PI / 2);
    lfRoadGeo.rotateY(Math.PI / 2);
    const landfillRoad = new THREE.Mesh(lfRoadGeo, lfRoadMat);
    landfillRoad.position.set(105, 0.038, -48);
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
        color: 0x384b5f, emissive: 0xd99b52, emissiveIntensity: 0.0, roughness: 0.25, metalness: 0.35
    });
    shopGlassMat.userData.nightScale = 0.42; // Cozy warm amber storefront glow, no white blowout under bloom!
    nightWindowMats.push(shopGlassMat);

    const facadeMats = Tex.facades.map((tex, i) => {
        const fm = new THREE.MeshStandardMaterial({
            map: tex,
            bumpMap: Tex.facadeBump,
            bumpScale: 0.08,
            emissive: 0xffd58a,
            emissiveMap: Tex.facadesNight[i],
            emissiveIntensity: 0.0,
            roughness: 0.86,
            metalness: 0.04
        });
        nightWindowMats.push(fm);
        return fm;
    });

    const roofMat = new THREE.MeshStandardMaterial({ color: 0x5c6066, bumpMap: Tex.roofGravel, bumpScale: 0.06, roughness: 0.94 });
    const parapetMat = new THREE.MeshStandardMaterial({ color: 0x7c7b77, roughness: 0.88 });
    const balconyMat = new THREE.MeshStandardMaterial({ color: 0xc8ccd0, roughness: 0.82 });
    const railingMat = new THREE.MeshStandardMaterial({ color: 0x2f3742, metalness: 0.72, roughness: 0.38 });
    const roofPropMat = new THREE.MeshStandardMaterial({ color: 0x8b9094, metalness: 0.3, roughness: 0.65 });
    const downspoutMat = new THREE.MeshStandardMaterial({ color: 0x4b5563, metalness: 0.55, roughness: 0.45 });
    const awningMats = Tex.awnings.map(tex => new THREE.MeshStandardMaterial({ map: tex, roughness: 0.82 }));
    const solarMat = new THREE.MeshStandardMaterial({ color: 0x1e3a5f, metalness: 0.65, roughness: 0.22 });

    // Instanced prop transform lists (for rock-solid 60 FPS!)
    const treePositions = [];
    const pinePositions = [];
    const bushPositions = [];
    const grassTuftPositions = [];
    const rockPositions = [];
    const drainPositions = [];
    const lampPositions = [];
    const fencePostPositions = [];
    const benchPositions = [];
    const bollardPositions = [];
    const trashBasketPositions = [];
    const pedSignPositions = [];

    const curbEdgeGeoNS = new THREE.BoxGeometry(0.28, 0.26, 36.2);
    const curbEdgeGeoEW = new THREE.BoxGeometry(36.2, 0.26, 0.28);

    let shopIdx = 0;
    blockCenters.forEach((bx, bi) => {
        blockCenters.forEach((bz, bj) => {
            // Curbed sidewalk slab
            const slab = new THREE.Mesh(new THREE.BoxGeometry(36, 0.24, 36), sidewalkMat);
            slab.position.set(bx, 0.12, bz);
            slab.receiveShadow = true;
            scene.add(slab);

            // Raised stone curb bevels along all 4 block rims
            const cN = new THREE.Mesh(curbEdgeGeoEW, curbStoneMat); cN.position.set(bx, 0.13, bz - 18.02); cN.receiveShadow = true; scene.add(cN);
            const cS = new THREE.Mesh(curbEdgeGeoEW, curbStoneMat); cS.position.set(bx, 0.13, bz + 18.02); cS.receiveShadow = true; scene.add(cS);
            const cW = new THREE.Mesh(curbEdgeGeoNS, curbStoneMat); cW.position.set(bx - 18.02, 0.13, bz); cW.receiveShadow = true; scene.add(cW);
            const cE = new THREE.Mesh(curbEdgeGeoNS, curbStoneMat); cE.position.set(bx + 18.02, 0.13, bz); cE.receiveShadow = true; scene.add(cE);

            // Municipal storm drain grates along road gutters beside each block
            drainPositions.push(
                { x: bx - 18.6, z: bz - 9.0, rotY: 0 },
                { x: bx + 18.6, z: bz + 9.0, rotY: 0 },
                { x: bx + 8.0, z: bz - 18.6, rotY: Math.PI / 2 },
                { x: bx - 8.0, z: bz + 18.6, rotY: Math.PI / 2 }
            );

            // Subtle weed/grass tufts tucked beside corners for street life
            grassTuftPositions.push(
                { x: bx - 16.8, y: 0.24, z: bz + 16.8, s: 0.72 },
                { x: bx + 16.9, y: 0.24, z: bz - 16.9, s: 0.68 }
            );

            // Make two central/opposite blocks lush Neighborhood Parks!
            const isPark = (bi === 1 && bj === 2) || (bi === 2 && bj === 1);
            const isFuel = (bi === 1 && bj === 3);  // (-24, 72) — AKARYAKIT Fuel Station!
            const isDepot = (bi === 2 && bj === 0); // (24, -72) — BELEDİYE Araç Park Alanı!
            if (isFuel) {
                buildFuelStation(bx, bz);
            } else if (isDepot) {
                buildMunicipalDepot(bx, bz);
            } else if (isPark) {
                const grassPad = new THREE.Mesh(new THREE.BoxGeometry(30, 0.08, 30), new THREE.MeshStandardMaterial({ map: Tex.grass, bumpMap: Tex.grassBump, bumpScale: 0.06, roughness: 0.96 }));
                grassPad.position.set(bx, 0.26, bz);
                grassPad.receiveShadow = true;
                scene.add(grassPad);

                // Lush park bushes & grass tufts along paths and corners
                for (let k = -12; k <= 12; k += 6) {
                    if (Math.abs(k) > 2) {
                        bushPositions.push({ x: bx + k, y: 0.28, z: bz - 12.6, s: 0.8 + Math.random() * 0.35 });
                        bushPositions.push({ x: bx + k, y: 0.28, z: bz + 12.6, s: 0.8 + Math.random() * 0.35 });
                        grassTuftPositions.push({ x: bx + k + (Math.random() - 0.5) * 3, y: 0.28, z: bz + (Math.random() > 0.5 ? 2.4 : -2.4), s: 0.85 });
                    }
                }
                rockPositions.push(
                    { x: bx - 12.5, y: 0.28, z: bz - 5.5, s: 0.75 },
                    { x: bx + 11.8, y: 0.28, z: bz + 6.2, s: 0.62 }
                );
                // Park benches facing central walkway & fountain
                benchPositions.push(
                    { x: bx - 6.2, z: bz - 2.6, rotY: 0 },
                    { x: bx + 6.2, z: bz - 2.6, rotY: 0 },
                    { x: bx - 6.2, z: bz + 2.6, rotY: Math.PI },
                    { x: bx + 6.2, z: bz + 2.6, rotY: Math.PI }
                );
                trashBasketPositions.push({ x: bx - 3.6, z: bz - 13.8 }, { x: bx + 3.6, z: bz + 13.8 });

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

                    // Recessed gravel roof inside projecting parapet walls + solar/AC/water tank props
                    const roofDeck = new THREE.Mesh(new THREE.BoxGeometry(sp.w - 0.1, 0.20, sp.d - 0.1), roofMat);
                    roofDeck.position.set(fx, sp.h + 0.30, fz);
                    scene.add(roofDeck);
                    const pThick = 0.36, pH = 0.68;
                    const pN = new THREE.Mesh(new THREE.BoxGeometry(sp.w + 0.35, pH, pThick), parapetMat);
                    pN.position.set(fx, sp.h + 0.56, fz - sp.d / 2); scene.add(pN);
                    const pS = new THREE.Mesh(new THREE.BoxGeometry(sp.w + 0.35, pH, pThick), parapetMat);
                    pS.position.set(fx, sp.h + 0.56, fz + sp.d / 2); scene.add(pS);
                    const pW = new THREE.Mesh(new THREE.BoxGeometry(pThick, pH, sp.d + 0.35), parapetMat);
                    pW.position.set(fx - sp.w / 2, sp.h + 0.56, fz); scene.add(pW);
                    const pE = new THREE.Mesh(new THREE.BoxGeometry(pThick, pH, sp.d + 0.35), parapetMat);
                    pE.position.set(fx + sp.w / 2, sp.h + 0.56, fz); scene.add(pE);
                    const wTank = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, 1.7, 10), roofPropMat);
                    wTank.position.set(fx - sp.w * 0.24, sp.h + 1.25, fz - sp.d * 0.2); scene.add(wTank);
                    const acBox = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.95, 1.1), roofPropMat);
                    acBox.position.set(fx + sp.w * 0.24, sp.h + 0.92, fz + sp.d * 0.2); scene.add(acBox);
                    if ((si + bj) % 2 === 0) {
                        const solar = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.08, 1.5), solarMat);
                        solar.position.set(fx + sp.w * 0.14, sp.h + 1.05, fz - sp.d * 0.22);
                        solar.rotation.x = 0.42;
                        scene.add(solar);
                    }

                    // Corner vertical rain downspout pipe
                    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, sp.h, 6), downspoutMat);
                    pipe.position.set(fx + (sp.ox > 0 ? sp.w / 2 - 0.12 : -sp.w / 2 + 0.12), sp.h / 2 + 0.24, fz + (sp.oz > 0 ? sp.d / 2 + 0.06 : -sp.d / 2 - 0.06));
                    scene.add(pipe);

                    // Ground-floor shop: framed glass storefront + striped sloped awning + crisp illuminated sign
                    if ((si + bi) % 2 === 0) {
                        const sMat = shopSignMats[shopIdx % shopSignMats.length];
                        const awMat = awningMats[shopIdx % awningMats.length];
                        shopIdx++;
                        const dirZ = sp.oz > 0 ? 1 : -1;
                        const faceZ = fz + dirZ * (sp.d / 2 + 0.08);
                        const sign = new THREE.Mesh(new THREE.BoxGeometry(sp.w * 0.64, 1.0, 0.20), sMat);
                        sign.position.set(fx, 3.85, faceZ); scene.add(sign);
                        const storeFrame = new THREE.Mesh(new THREE.BoxGeometry(sp.w * 0.78, 2.75, 0.16), railingMat);
                        storeFrame.position.set(fx, 1.62, faceZ - dirZ * 0.02); scene.add(storeFrame);
                        const storeGlass = new THREE.Mesh(new THREE.BoxGeometry(sp.w * 0.72, 2.45, 0.08), shopGlassMat);
                        storeGlass.position.set(fx, 1.62, faceZ + dirZ * 0.04); scene.add(storeGlass);
                        const awning = new THREE.Mesh(new THREE.BoxGeometry(sp.w * 0.78, 0.10, 1.55), awMat);
                        awning.position.set(fx, 3.12, faceZ + dirZ * 0.70);
                        awning.rotation.x = dirZ * 0.34;
                        awning.castShadow = true;
                        scene.add(awning);
                    }

                    // Realistic Open-Railing Apartment Balconies (slab + posts + top rail + balusters!)
                    for (let by = 5.4; by < sp.h - 2.2; by += 3.6) {
                        const dirZ = sp.oz > 0 ? 1 : -1;
                        const balZ = fz + dirZ * (sp.d / 2 + 0.56);
                        const bSlab = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.16, 1.12), balconyMat);
                        bSlab.position.set(fx, by - 0.36, balZ); bSlab.castShadow = true; scene.add(bSlab);
                        const railZ = balZ + dirZ * 0.52;
                        const topRail = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.06, 0.06), railingMat);
                        topRail.position.set(fx, by + 0.52, railZ); scene.add(topRail);
                        [-2.04, 2.04].forEach(rx => {
                            const sideRail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 1.06), railingMat);
                            sideRail.position.set(fx + rx, by + 0.52, balZ); scene.add(sideRail);
                            const post = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.88, 0.06), railingMat);
                            post.position.set(fx + rx, by + 0.08, railZ); scene.add(post);
                        });
                        for (let bxOff = -1.4; bxOff <= 1.41; bxOff += 0.7) {
                            const baluster = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.84, 0.035), railingMat);
                            baluster.position.set(fx + bxOff, by + 0.08, railZ); scene.add(baluster);
                        }
                    }

                    addAABBCollider(fx, fz, sp.w + 0.4, sp.d + 0.4, sp.h, true, true);
                });
            }

            // Street corner trees, lamps, bollards, trash baskets & pedestrian crosswalk signs
            [[-16.2, -16.2], [16.2, 16.2]].forEach(([ox, oz]) => {
                lampPositions.push({ x: bx + ox, z: bz + oz, rotY: ox < 0 ? 0 : Math.PI });
                addCircleCollider(bx + ox, bz + oz, 0.30, 6.5, false, true);
            });
            if (!isFuel && !isDepot) {
                treePositions.push({ x: bx - 16.2, z: bz + 15.8, s: 0.9 });
                addCircleCollider(bx - 16.2, bz + 15.8, 0.55, 5, false, true);
                [[-17.4, -15.4], [-15.4, -17.4], [17.4, 15.4], [15.4, 17.4]].forEach(([ox, oz]) => {
                    bollardPositions.push({ x: bx + ox, z: bz + oz });
                });
                if ((bi + bj) % 2 === 0) {
                    trashBasketPositions.push({ x: bx + 16.6, z: bz - 14.5 });
                    pedSignPositions.push({ x: bx - 17.2, z: bz - 16.5, rotY: 0 });
                }
            }
        });
    });

    // 3. High-Detail Instanced Alpha-Cutout Vegetation, Ground Clutter & Street Props (60 FPS!)
    // Dense perimeter forest belt, bushes, grass tufts & mossy boulders around city & landfill edges
    for (let x = -126; x <= 204; x += 11) {
        if (Math.random() > 0.15) pinePositions.push({ x: x + (Math.random() - 0.5) * 4, z: -118 - Math.random() * 18, s: 1.15 + Math.random() * 0.55 });
        if (Math.random() > 0.15) treePositions.push({ x: x + (Math.random() - 0.5) * 4, z: 118 + Math.random() * 18, s: 1.10 + Math.random() * 0.5 });
        if (Math.random() > 0.35) treePositions.push({ x: x + (Math.random() - 0.5) * 5, z: -138 - Math.random() * 20, s: 1.3 + Math.random() * 0.6 });
        if (Math.random() > 0.35) pinePositions.push({ x: x + (Math.random() - 0.5) * 5, z: 138 + Math.random() * 20, s: 1.3 + Math.random() * 0.6 });
        bushPositions.push({ x: x + (Math.random() - 0.5) * 6, y: 0, z: -110 - Math.random() * 10, s: 0.9 + Math.random() * 0.55 });
        bushPositions.push({ x: x + (Math.random() - 0.5) * 6, y: 0, z: 110 + Math.random() * 10, s: 0.9 + Math.random() * 0.55 });
        grassTuftPositions.push(
            { x: x + (Math.random() - 0.5) * 8, y: 0, z: -107 - Math.random() * 12, s: 0.95 + Math.random() * 0.5 },
            { x: x + (Math.random() - 0.5) * 8, y: 0, z: 107 + Math.random() * 12, s: 0.95 + Math.random() * 0.5 }
        );
        if (Math.random() > 0.45) {
            rockPositions.push({ x: x + (Math.random() - 0.5) * 8, y: 0, z: (Math.random() > 0.5 ? -1 : 1) * (114 + Math.random() * 14), s: 0.8 + Math.random() * 1.1 });
        }
    }
    for (let z = -114; z <= 114; z += 11) {
        if (Math.random() > 0.15) pinePositions.push({ x: -118 - Math.random() * 18, z: z + (Math.random() - 0.5) * 4, s: 1.15 + Math.random() * 0.55 });
        if (Math.random() > 0.25) treePositions.push({ x: -138 - Math.random() * 22, z: z + (Math.random() - 0.5) * 5, s: 1.3 + Math.random() * 0.6 });
        if (z < -88 || z > -8) {
            if (Math.random() > 0.15) treePositions.push({ x: 118 + Math.random() * 16, z: z + (Math.random() - 0.5) * 4, s: 1.1 + Math.random() * 0.5 });
            grassTuftPositions.push({ x: 110 + Math.random() * 10, y: 0, z: z + (Math.random() - 0.5) * 6, s: 1.0 + Math.random() * 0.4 });
        }
        if (Math.random() > 0.15) pinePositions.push({ x: 202 + Math.random() * 18, z: z + (Math.random() - 0.5) * 4, s: 1.2 + Math.random() * 0.6 });
        bushPositions.push({ x: -111 - Math.random() * 10, y: 0, z: z + (Math.random() - 0.5) * 6, s: 0.9 + Math.random() * 0.55 });
        grassTuftPositions.push(
            { x: -108 - Math.random() * 12, y: 0, z: z + (Math.random() - 0.5) * 6, s: 0.95 + Math.random() * 0.5 },
            { x: 196 + Math.random() * 12, y: 0, z: z + (Math.random() - 0.5) * 6, s: 0.95 + Math.random() * 0.5 }
        );
        if (Math.random() > 0.42) {
            rockPositions.push({ x: -116 - Math.random() * 14, y: 0, z: z + (Math.random() - 0.5) * 8, s: 0.8 + Math.random() * 1.15 });
        }
    }
    // Landfill fence margin grass tufts & boulders
    for (let x = 116; x <= 188; x += 12) {
        grassTuftPositions.push({ x, y: 0, z: -87.5, s: 1.1 }, { x, y: 0, z: -8.5, s: 1.1 });
        if (Math.random() > 0.4) rockPositions.push({ x: x + 2, y: 0, z: -88, s: 0.75 + Math.random() * 0.6 });
    }

    const dummy = new THREE.Object3D();
    const tmpTint = new THREE.Color();
    const barkMat = new THREE.MeshStandardMaterial({
        map: Tex.bark, bumpMap: Tex.barkBump, bumpScale: 0.08, roughness: 0.94
    });

    // Storm Drain Grates (Instanced along road gutters)
    if (drainPositions.length > 0) {
        const drainGeo = new THREE.PlaneGeometry(0.56, 0.92);
        drainGeo.rotateX(-Math.PI / 2);
        const drainIM = new THREE.InstancedMesh(drainGeo, drainGrateMat, drainPositions.length);
        drainPositions.forEach((p, i) => {
            dummy.position.set(p.x, 0.068, p.z);
            dummy.rotation.set(0, p.rotY, 0);
            dummy.scale.set(1, 1, 1);
            dummy.updateMatrix();
            drainIM.setMatrixAt(i, dummy.matrix);
        });
        drainIM.receiveShadow = true;
        scene.add(drainIM);
    }

    // Broadleaf Trees (Bark Trunk + Forked Limbs + 9 Crossed Alpha-Cutout Leaf Cluster Cards!)
    if (treePositions.length > 0) {
        const trunkGeo = new THREE.CylinderGeometry(0.18, 0.34, 3.6, 10);
        const limbGeo = new THREE.CylinderGeometry(0.075, 0.14, 2.25, 7);
        limbGeo.translate(0, 1.05, 0);
        const leafGeo = new THREE.PlaneGeometry(3.25, 3.25);

        const leafMat = new THREE.MeshStandardMaterial({
            map: Tex.leafCluster,
            alphaTest: 0.42,
            side: THREE.DoubleSide,
            roughness: 0.86,
            metalness: 0.0
        });
        const leafDepthMat = new THREE.MeshDepthMaterial({
            depthPacking: THREE.RGBADepthPacking,
            map: Tex.leafCluster,
            alphaTest: 0.44
        });

        const cardsPerTree = 9;
        const limbsPerTree = 3;
        const trunkIM = new THREE.InstancedMesh(trunkGeo, barkMat, treePositions.length);
        const limbIM = new THREE.InstancedMesh(limbGeo, barkMat, treePositions.length * limbsPerTree);
        const leafIM = new THREE.InstancedMesh(leafGeo, leafMat, treePositions.length * cardsPerTree);
        trunkIM.castShadow = true; trunkIM.receiveShadow = true;
        limbIM.castShadow = true;
        leafIM.castShadow = true; leafIM.receiveShadow = true;
        leafIM.customDepthMaterial = leafDepthMat;

        const leafOffsets = [
            { x: 0.0, y: 4.95, z: 0.0, rx: 0.18, ry: 0.2, rz: 0.05, sc: 1.05 },
            { x: 0.0, y: 4.95, z: 0.0, rx: -0.18, ry: 1.78, rz: -0.08, sc: 1.02 },
            { x: 0.95, y: 4.15, z: 0.55, rx: 0.35, ry: 0.65, rz: 0.2, sc: 0.88 },
            { x: -0.92, y: 4.10, z: 0.62, rx: -0.28, ry: 2.15, rz: -0.18, sc: 0.90 },
            { x: 0.25, y: 4.25, z: -1.05, rx: 0.32, ry: 3.1, rz: 0.12, sc: 0.88 },
            { x: -0.78, y: 4.35, z: -0.72, rx: -0.30, ry: 0.95, rz: 0.22, sc: 0.82 },
            { x: 0.98, y: 4.45, z: -0.45, rx: 0.26, ry: 2.45, rz: -0.15, sc: 0.80 },
            { x: 0.12, y: 5.55, z: 0.15, rx: 1.15, ry: 0.45, rz: 0.0, sc: 0.92 },
            { x: -0.25, y: 3.75, z: 0.15, rx: -1.08, ry: 1.9, rz: 0.1, sc: 0.95 }
        ];

        treePositions.forEach((p, i) => {
            const baseYaw = (i * 2.39996) % (Math.PI * 2);
            dummy.position.set(p.x, 1.8 * p.s, p.z);
            dummy.rotation.set(0, baseYaw, (Math.sin(i * 3.1) * 0.04));
            dummy.scale.set(p.s, p.s, p.s);
            dummy.updateMatrix();
            trunkIM.setMatrixAt(i, dummy.matrix);

            for (let b = 0; b < limbsPerTree; b++) {
                const lYaw = baseYaw + (b / limbsPerTree) * Math.PI * 2 + 0.3;
                dummy.position.set(p.x, 2.75 * p.s, p.z);
                dummy.rotation.order = 'YXZ';
                dummy.rotation.set(0.58 + (b % 2) * 0.12, lYaw, 0);
                dummy.scale.set(p.s, p.s * (0.9 + (b % 2) * 0.16), p.s);
                dummy.updateMatrix();
                limbIM.setMatrixAt(i * limbsPerTree + b, dummy.matrix);
            }

            const cosY = Math.cos(baseYaw), sinY = Math.sin(baseYaw);
            const hueShift = ((i * 37) % 100) / 100;
            for (let c = 0; c < cardsPerTree; c++) {
                const off = leafOffsets[c];
                const rx = off.x * cosY - off.z * sinY;
                const rz = off.x * sinY + off.z * cosY;
                dummy.position.set(p.x + rx * p.s, off.y * p.s, p.z + rz * p.s);
                dummy.rotation.order = 'YXZ';
                dummy.rotation.set(off.rx, baseYaw + off.ry, off.rz);
                const cs = p.s * off.sc;
                dummy.scale.set(cs, cs, cs);
                dummy.updateMatrix();
                const idx = i * cardsPerTree + c;
                leafIM.setMatrixAt(idx, dummy.matrix);
                // Natural per-tree/card shade variation (deep base, warm sunlit tops)
                const shade = (c === 8 ? 0.72 : (c === 7 ? 1.06 : 0.88 + hueShift * 0.18));
                tmpTint.setRGB(shade * (0.95 + hueShift * 0.12), shade, shade * (0.90 + (1 - hueShift) * 0.1));
                leafIM.setColorAt(idx, tmpTint);
            }
        });
        if (leafIM.instanceColor) leafIM.instanceColor.needsUpdate = true;
        scene.add(trunkIM, limbIM, leafIM);
    }

    // Pine / Conifer Trees (Textured Bark Trunk + 5 Tiers of Drooping Alpha-Cutout Needle Boughs + Leader!)
    if (pinePositions.length > 0) {
        const pTrunkGeo = new THREE.CylinderGeometry(0.11, 0.28, 5.4, 9);
        const pCardGeo = new THREE.PlaneGeometry(3.85, 3.25);
        pCardGeo.translate(0, 1.38, 0); // origin at woody stem base!

        const pineMat = new THREE.MeshStandardMaterial({
            map: Tex.pineBranch,
            alphaTest: 0.36,
            side: THREE.DoubleSide,
            roughness: 0.88,
            metalness: 0.0
        });
        const pineDepthMat = new THREE.MeshDepthMaterial({
            depthPacking: THREE.RGBADepthPacking,
            map: Tex.pineBranch,
            alphaTest: 0.42
        });

        const tiers = [
            { y: 1.95, tilt: 1.18, sc: 1.08, n: 4 },
            { y: 2.75, tilt: 1.14, sc: 0.96, n: 4 },
            { y: 3.55, tilt: 1.06, sc: 0.82, n: 4 },
            { y: 4.30, tilt: 0.96, sc: 0.68, n: 4 },
            { y: 5.05, tilt: 0.82, sc: 0.52, n: 3 },
            { y: 5.65, tilt: 0.14, sc: 0.46, n: 2 } // upright crown leader
        ];
        const boughsPerPine = 21;
        const pTrunkIM = new THREE.InstancedMesh(pTrunkGeo, barkMat, pinePositions.length);
        const pBoughIM = new THREE.InstancedMesh(pCardGeo, pineMat, pinePositions.length * boughsPerPine);
        pTrunkIM.castShadow = true; pTrunkIM.receiveShadow = true;
        pBoughIM.castShadow = true; pBoughIM.receiveShadow = true;
        pBoughIM.customDepthMaterial = pineDepthMat;

        let idxCursor = 0;
        pinePositions.forEach((p, i) => {
            const baseYaw = (i * 1.97) % (Math.PI * 2);
            dummy.position.set(p.x, 2.7 * p.s, p.z);
            dummy.rotation.set(0, baseYaw, 0);
            dummy.scale.set(p.s, p.s, p.s);
            dummy.updateMatrix();
            pTrunkIM.setMatrixAt(i, dummy.matrix);

            const tintVar = ((i * 53) % 100) / 100;
            tiers.forEach((tr, ti) => {
                for (let b = 0; b < tr.n; b++) {
                    const yaw = baseYaw + ti * 0.58 + (b / tr.n) * Math.PI * 2;
                    dummy.position.set(p.x, tr.y * p.s, p.z);
                    dummy.rotation.order = 'YXZ';
                    dummy.rotation.set(tr.tilt, yaw, 0);
                    const bs = p.s * tr.sc;
                    dummy.scale.set(bs, bs, bs);
                    dummy.updateMatrix();
                    pBoughIM.setMatrixAt(idxCursor, dummy.matrix);
                    const shade = 0.78 + ti * 0.08 + tintVar * 0.10;
                    tmpTint.setRGB(shade * 0.94, shade, shade * 0.92);
                    pBoughIM.setColorAt(idxCursor, tmpTint);
                    idxCursor++;
                }
            });
        });
        if (pBoughIM.instanceColor) pBoughIM.instanceColor.needsUpdate = true;
        scene.add(pTrunkIM, pBoughIM);
    }

    // Instanced Leafy Shrubs / Bushes (Crossed alpha-cutout cards!)
    if (bushPositions.length > 0) {
        const bushPlaneGeo = new THREE.PlaneGeometry(1.95, 1.38);
        bushPlaneGeo.translate(0, 0.62, 0);
        const bushMat = new THREE.MeshStandardMaterial({
            map: Tex.bushCluster, alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.90
        });
        const bushIM = new THREE.InstancedMesh(bushPlaneGeo, bushMat, bushPositions.length * 2);
        bushIM.castShadow = true; bushIM.receiveShadow = true;
        bushPositions.forEach((p, i) => {
            const yaw = (i * 1.37) % Math.PI;
            const sh = 0.85 + ((i * 29) % 100) * 0.0028;
            tmpTint.setRGB(sh * 0.98, sh, sh * 0.90);
            for (let k = 0; k < 2; k++) {
                dummy.position.set(p.x, p.y, p.z);
                dummy.rotation.set(0, yaw + k * (Math.PI / 2), 0);
                dummy.scale.set(p.s, p.s * (0.85 + (i % 3) * 0.1), p.s);
                dummy.updateMatrix();
                const idx = i * 2 + k;
                bushIM.setMatrixAt(idx, dummy.matrix);
                bushIM.setColorAt(idx, tmpTint);
            }
        });
        if (bushIM.instanceColor) bushIM.instanceColor.needsUpdate = true;
        scene.add(bushIM);
    }

    // Instanced Roadside & Park Grass / Weed Tufts (Crossed alpha-cutout cards!)
    if (grassTuftPositions.length > 0) {
        const gtGeo = new THREE.PlaneGeometry(0.95, 0.72);
        gtGeo.translate(0, 0.30, 0);
        const gtMat = new THREE.MeshStandardMaterial({
            map: Tex.grassTuft, alphaTest: 0.38, side: THREE.DoubleSide, roughness: 0.92
        });
        const gtIM = new THREE.InstancedMesh(gtGeo, gtMat, grassTuftPositions.length * 2);
        grassTuftPositions.forEach((p, i) => {
            const yaw = (i * 2.13) % Math.PI;
            const sh = 0.82 + ((i * 41) % 100) * 0.0032;
            tmpTint.setRGB(sh * 1.02, sh, sh * 0.86);
            for (let k = 0; k < 2; k++) {
                dummy.position.set(p.x, p.y, p.z);
                dummy.rotation.set(0, yaw + k * (Math.PI / 2), 0);
                dummy.scale.set(p.s, p.s * 0.95, p.s);
                dummy.updateMatrix();
                const idx = i * 2 + k;
                gtIM.setMatrixAt(idx, dummy.matrix);
                gtIM.setColorAt(idx, tmpTint);
            }
        });
        if (gtIM.instanceColor) gtIM.instanceColor.needsUpdate = true;
        scene.add(gtIM);
    }

    // Instanced Weathered Foothill & Park Rocks
    if (rockPositions.length > 0) {
        const rGeo = new THREE.IcosahedronGeometry(0.75, 1);
        const rPos = rGeo.attributes.position;
        for (let i = 0; i < rPos.count; i++) {
            const vx = rPos.getX(i), vy = rPos.getY(i), vz = rPos.getZ(i);
            const warp = 0.82 + 0.28 * Math.sin(vx * 3.1 + vz * 2.7 + vy * 2.2);
            rPos.setXYZ(i, vx * warp, Math.max(-0.22, vy * warp * 0.65), vz * warp);
        }
        rGeo.computeVertexNormals();
        const rMat = new THREE.MeshStandardMaterial({
            map: Tex.mountainRock, bumpMap: Tex.mountainBump, bumpScale: 0.14,
            color: 0x8d8880, roughness: 0.94, metalness: 0.02
        });
        const rockIM = new THREE.InstancedMesh(rGeo, rMat, rockPositions.length);
        rockIM.castShadow = true; rockIM.receiveShadow = true;
        rockPositions.forEach((p, i) => {
            dummy.position.set(p.x, p.y + 0.16 * p.s, p.z);
            dummy.rotation.set((i % 3) * 0.12, (i * 1.73) % (Math.PI * 2), (i % 2) * 0.1);
            dummy.scale.set(p.s * (1.0 + (i % 3) * 0.25), p.s * 0.72, p.s * (0.85 + (i % 2) * 0.3));
            dummy.updateMatrix();
            rockIM.setMatrixAt(i, dummy.matrix);
        });
        scene.add(rockIM);
    }

    // Instanced Street Furniture (Park Benches, Bollards, Trash Baskets, Pedestrian Signs!)
    if (benchPositions.length > 0) {
        const woodMat = new THREE.MeshStandardMaterial({ color: 0x7c4f2b, roughness: 0.86 });
        const ironMat = new THREE.MeshStandardMaterial({ color: 0x262b33, metalness: 0.65, roughness: 0.45 });
        const seatIM = new THREE.InstancedMesh(new THREE.BoxGeometry(1.8, 0.08, 0.50), woodMat, benchPositions.length);
        const backIM = new THREE.InstancedMesh(new THREE.BoxGeometry(1.8, 0.42, 0.07), woodMat, benchPositions.length);
        const legIM = new THREE.InstancedMesh(new THREE.BoxGeometry(0.10, 0.44, 0.46), ironMat, benchPositions.length * 2);
        seatIM.castShadow = true; backIM.castShadow = true;
        benchPositions.forEach((p, i) => {
            dummy.scale.set(1, 1, 1); dummy.rotation.set(0, p.rotY, 0);
            dummy.position.set(p.x, 0.68, p.z); dummy.updateMatrix(); seatIM.setMatrixAt(i, dummy.matrix);
            const dx = -Math.sin(p.rotY) * 0.22, dz = -Math.cos(p.rotY) * 0.22;
            dummy.position.set(p.x + dx, 0.96, p.z + dz); dummy.updateMatrix(); backIM.setMatrixAt(i, dummy.matrix);
            [-0.76, 0.76].forEach((lx, li) => {
                dummy.position.set(p.x + Math.cos(p.rotY) * lx, 0.46, p.z - Math.sin(p.rotY) * lx);
                dummy.updateMatrix(); legIM.setMatrixAt(i * 2 + li, dummy.matrix);
            });
        });
        scene.add(seatIM, backIM, legIM);
    }
    if (bollardPositions.length > 0) {
        const bMat = new THREE.MeshStandardMaterial({ color: 0x272d36, metalness: 0.6, roughness: 0.45 });
        const bCapMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.4 });
        const bPostIM = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.065, 0.075, 0.78, 8), bMat, bollardPositions.length);
        const bBandIM = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.072, 0.072, 0.08, 8), bCapMat, bollardPositions.length);
        bPostIM.castShadow = true;
        bollardPositions.forEach((p, i) => {
            dummy.rotation.set(0, 0, 0); dummy.scale.set(1, 1, 1);
            dummy.position.set(p.x, 0.63, p.z); dummy.updateMatrix(); bPostIM.setMatrixAt(i, dummy.matrix);
            dummy.position.set(p.x, 0.90, p.z); dummy.updateMatrix(); bBandIM.setMatrixAt(i, dummy.matrix);
        });
        scene.add(bPostIM, bBandIM);
    }
    if (trashBasketPositions.length > 0) {
        const tbMat = new THREE.MeshStandardMaterial({ color: 0x166534, metalness: 0.35, roughness: 0.55 });
        const tbIM = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.20, 0.16, 0.72, 10), tbMat, trashBasketPositions.length);
        tbIM.castShadow = true;
        trashBasketPositions.forEach((p, i) => {
            dummy.position.set(p.x, 0.60, p.z); dummy.rotation.set(0, 0, 0); dummy.scale.set(1, 1, 1);
            dummy.updateMatrix(); tbIM.setMatrixAt(i, dummy.matrix);
        });
        scene.add(tbIM);
    }
    if (pedSignPositions.length > 0) {
        const poleM = new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.7, roughness: 0.4 });
        const signM = new THREE.MeshStandardMaterial({ map: Tex.pedSign, roughness: 0.4 });
        const sPoleIM = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.04, 0.045, 2.7, 6), poleM, pedSignPositions.length);
        const sPlateIM = new THREE.InstancedMesh(new THREE.BoxGeometry(0.62, 0.62, 0.04), signM, pedSignPositions.length);
        pedSignPositions.forEach((p, i) => {
            dummy.rotation.set(0, p.rotY, 0); dummy.scale.set(1, 1, 1);
            dummy.position.set(p.x, 1.59, p.z); dummy.updateMatrix(); sPoleIM.setMatrixAt(i, dummy.matrix);
            dummy.position.set(p.x, 2.92, p.z); dummy.updateMatrix(); sPlateIM.setMatrixAt(i, dummy.matrix);
        });
        scene.add(sPoleIM, sPlateIM);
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
    // 5. Winter Snow Blanket Layer & Curb Snow Banks (visible in Karlı mode, ready for Snow Plow!)
    buildSnowWorld(roadCoords, blockCenters);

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

    // 5B. Sweepable Road Litter & Dry Fallen Leaves along City Curbs (for Road Sweeper!)
    buildRoadLitter(roadCoords);

    // 6. Initialize Living City (16 AI Traffic Vehicles + 24 Pedestrians)
    if (typeof buildLivingCity === 'function') buildLivingCity(roadCoords, blockCenters);
}

function buildRoadLitter(roadCoords) {
    roadLitterItems = [];
    const leafGeo = new THREE.PlaneGeometry(0.24, 0.16);
    leafGeo.rotateX(-Math.PI / 2);
    const trashGeo = new THREE.BoxGeometry(0.18, 0.065, 0.14);

    const leafMat = new THREE.MeshStandardMaterial({
        color: 0xffffff, roughness: 0.88, side: THREE.DoubleSide,
        polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3
    });
    const trashMat = new THREE.MeshStandardMaterial({
        color: 0xffffff, roughness: 0.72, metalness: 0.08
    });

    const leafPalette = [0xb97a30, 0x8f5626, 0x7a8038, 0xc89a3e, 0x6b5630];
    const trashPalette = [0xd8dde2, 0x3b82f6, 0xc7bba8, 0x9ca3af, 0xf59e0b, 0x991b1b];

    const leaves = [];
    const trashes = [];
    const nearInter = (v) => roadCoords.some(r => Math.abs(v - r) < 8.5);

    roadCoords.forEach(rc => {
        // Place realistic curb-gutter clusters along BOTH sides of every N-S & E-W road
        for (let p = -94; p <= 94; p += 7.5) {
            if (nearInter(p)) continue;
            [-1, 1].forEach(side => {
                // Sparse natural density near park/trees & avenues
                if (Math.random() > 0.76) return;
                const jitter = (Math.random() - 0.5) * 4.5;
                const gutter = side * (3.6 + Math.random() * 1.9);
                const count = 2 + Math.floor(Math.random() * 2);
                for (let k = 0; k < count; k++) {
                    const lx = rc + gutter + (Math.random() - 0.5) * 0.9;
                    const lz = p + jitter + (Math.random() - 0.5) * 2.1;
                    // N-S avenue cluster
                    if (Math.random() < 0.68) {
                        leaves.push({
                            x: lx, z: lz, y: 0.072,
                            rx: (Math.random() - 0.5) * 0.14, ry: Math.random() * Math.PI * 2, rz: (Math.random() - 0.5) * 0.14,
                            sx: 0.8 + Math.random() * 0.65, sy: 1, sz: 0.8 + Math.random() * 0.65,
                            col: leafPalette[Math.floor(Math.random() * leafPalette.length)]
                        });
                    } else {
                        trashes.push({
                            x: lx, z: lz, y: 0.088,
                            rx: (Math.random() - 0.5) * 0.4, ry: Math.random() * Math.PI * 2, rz: (Math.random() - 0.5) * 0.4,
                            sx: 0.75 + Math.random() * 0.7, sy: 0.7 + Math.random() * 0.6, sz: 0.75 + Math.random() * 0.7,
                            col: trashPalette[Math.floor(Math.random() * trashPalette.length)]
                        });
                    }
                }
            });
            // Also E-W curb gutter clusters
            if (Math.random() < 0.42) {
                const side = Math.random() > 0.5 ? 1 : -1;
                const ex = p + (Math.random() - 0.5) * 3.5;
                const ez = rc + side * (3.7 + Math.random() * 1.8);
                if (Math.random() < 0.66) {
                    leaves.push({
                        x: ex, z: ez, y: 0.075,
                        rx: (Math.random() - 0.5) * 0.14, ry: Math.random() * Math.PI * 2, rz: (Math.random() - 0.5) * 0.14,
                        sx: 0.8 + Math.random() * 0.65, sy: 1, sz: 0.8 + Math.random() * 0.65,
                        col: leafPalette[Math.floor(Math.random() * leafPalette.length)]
                    });
                } else {
                    trashes.push({
                        x: ex, z: ez, y: 0.092,
                        rx: (Math.random() - 0.5) * 0.4, ry: Math.random() * Math.PI * 2, rz: (Math.random() - 0.5) * 0.4,
                        sx: 0.75 + Math.random() * 0.7, sy: 0.7 + Math.random() * 0.6, sz: 0.75 + Math.random() * 0.7,
                        col: trashPalette[Math.floor(Math.random() * trashPalette.length)]
                    });
                }
            }
        }
    });

    // Guarantee visible leaves & crumpled trash right ahead of spawn (x=3.1, z=28 facing -Z)!
    [
        [4.8, 23.0], [5.1, 21.8], [4.5, 20.6], [4.9, 19.2], [5.2, 16.0],
        [4.7, 13.8], [5.0, 11.4], [-4.8, 21.0], [-4.5, 18.2], [-5.1, 14.5]
    ].forEach(([sx, sz], i) => {
        if (i % 3 === 0) {
            trashes.push({
                x: sx, z: sz, y: 0.090, rx: 0.1, ry: i * 1.1, rz: 0.1,
                sx: 1.05, sy: 0.9, sz: 1.05, col: trashPalette[i % trashPalette.length]
            });
        } else {
            leaves.push({
                x: sx, z: sz, y: 0.074, rx: 0.04, ry: i * 0.9, rz: -0.04,
                sx: 1.25, sy: 1, sz: 1.25, col: leafPalette[i % leafPalette.length]
            });
        }
    });

    const dummy = new THREE.Object3D();
    const tmpCol = new THREE.Color();

    roadLitterLeafIM = new THREE.InstancedMesh(leafGeo, leafMat, Math.max(1, leaves.length));
    roadLitterLeafIM.receiveShadow = true;
    leaves.forEach((it, idx) => {
        dummy.position.set(it.x, it.y, it.z);
        dummy.rotation.set(it.rx, it.ry, it.rz);
        dummy.scale.set(it.sx, it.sy, it.sz);
        dummy.updateMatrix();
        roadLitterLeafIM.setMatrixAt(idx, dummy.matrix);
        tmpCol.setHex(it.col);
        roadLitterLeafIM.setColorAt(idx, tmpCol);
        roadLitterItems.push({ ...it, kind: 'leaf', idx, collected: false });
    });
    if (roadLitterLeafIM.instanceColor) roadLitterLeafIM.instanceColor.needsUpdate = true;
    roadLitterLeafIM.instanceMatrix.needsUpdate = true;
    scene.add(roadLitterLeafIM);

    roadLitterTrashIM = new THREE.InstancedMesh(trashGeo, trashMat, Math.max(1, trashes.length));
    roadLitterTrashIM.receiveShadow = true;
    trashes.forEach((it, idx) => {
        dummy.position.set(it.x, it.y, it.z);
        dummy.rotation.set(it.rx, it.ry, it.rz);
        dummy.scale.set(it.sx, it.sy, it.sz);
        dummy.updateMatrix();
        roadLitterTrashIM.setMatrixAt(idx, dummy.matrix);
        tmpCol.setHex(it.col);
        roadLitterTrashIM.setColorAt(idx, tmpCol);
        roadLitterItems.push({ ...it, kind: 'trash', idx, collected: false });
    });
    if (roadLitterTrashIM.instanceColor) roadLitterTrashIM.instanceColor.needsUpdate = true;
    roadLitterTrashIM.instanceMatrix.needsUpdate = true;
    scene.add(roadLitterTrashIM);
}

const _litterDummy = new THREE.Object3D();
function updateRoadLitter(dt, elapsed) {
    if (state.activeVehicle !== 'sweeper' || !state.sweeperActive) return;
    const fwdX = Math.sin(vehicle.heading), fwdZ = Math.cos(vehicle.heading);
    const rightX = Math.cos(vehicle.heading), rightZ = -Math.sin(vehicle.heading);
    // Sweeper brush / suction footprint centered beside both front gutter brushes & center nozzle
    const brushX = vehicle.pos.x + fwdX * 0.35;
    const brushZ = vehicle.pos.z + fwdZ * 0.35;
    const sideLX = brushX + rightX * 1.15, sideLZ = brushZ + rightZ * 1.15;
    const sideRX = brushX - rightX * 1.15, sideRZ = brushZ - rightZ * 1.15;

    let leafDirty = false, trashDirty = false;
    let picked = 0;

    for (let i = 0; i < roadLitterItems.length; i++) {
        const it = roadLitterItems[i];
        if (it.collected) continue;
        const dC = Math.hypot(it.x - brushX, it.z - brushZ);
        const dL = Math.hypot(it.x - sideLX, it.z - sideLZ);
        const dR = Math.hypot(it.x - sideRX, it.z - sideRZ);
        if (dC < 1.85 || dL < 1.65 || dR < 1.65) {
            it.collected = true;
            _litterDummy.position.set(it.x, -5, it.z);
            _litterDummy.scale.set(0, 0, 0);
            _litterDummy.updateMatrix();
            if (it.kind === 'leaf' && roadLitterLeafIM) {
                roadLitterLeafIM.setMatrixAt(it.idx, _litterDummy.matrix);
                leafDirty = true;
            } else if (roadLitterTrashIM) {
                roadLitterTrashIM.setMatrixAt(it.idx, _litterDummy.matrix);
                trashDirty = true;
            }
            state.sweptCount = (state.sweptCount || 0) + 1;
            state.sweeperCargo = Math.min(100, state.sweeperCargo + 1.4);
            picked++;
            if (picked <= 2 && typeof spawnDustPuff === 'function') {
                spawnDustPuff(new THREE.Vector3(it.x, 0.14, it.z), 0.58, 0.24);
            }
        }
    }
    if (leafDirty) roadLitterLeafIM.instanceMatrix.needsUpdate = true;
    if (trashDirty) roadLitterTrashIM.instanceMatrix.needsUpdate = true;
    if (picked > 0) {
        if (typeof audio.playLeafSweep === 'function') audio.playLeafSweep();
        const cntEl = document.getElementById('bins-counter');
        if (cntEl) cntEl.textContent = state.sweptCount + ' / ' + roadLitterItems.length;
    }
}

function resetRoadLitter() {
    let leafDirty = false, trashDirty = false;
    roadLitterItems.forEach(it => {
        if (!it.collected) return;
        it.collected = false;
        _litterDummy.position.set(it.x, it.y, it.z);
        _litterDummy.rotation.set(it.rx, it.ry, it.rz);
        _litterDummy.scale.set(it.sx, it.sy, it.sz);
        _litterDummy.updateMatrix();
        if (it.kind === 'leaf' && roadLitterLeafIM) { roadLitterLeafIM.setMatrixAt(it.idx, _litterDummy.matrix); leafDirty = true; }
        else if (roadLitterTrashIM) { roadLitterTrashIM.setMatrixAt(it.idx, _litterDummy.matrix); trashDirty = true; }
    });
    if (leafDirty) roadLitterLeafIM.instanceMatrix.needsUpdate = true;
    if (trashDirty) roadLitterTrashIM.instanceMatrix.needsUpdate = true;
}

function buildSurroundingMountains() {
    // High-resolution layered craggy mountain ring with rock strata & slope-aware forest/cliff coloring
    const size = 760;
    const segs = 120;
    const geo = new THREE.PlaneGeometry(size, size, segs, segs);
    geo.rotateX(-Math.PI / 2);

    const pos = geo.attributes.position;
    const cForest = new THREE.Color(0x416032);
    const cScree = new THREE.Color(0x575247);
    const cRock = new THREE.Color(0x767066);
    const cPeak = new THREE.Color(0xa6a096);
    const tmpCol = new THREE.Color();

    const ridgeNoise = (nx, nz, freq) => {
        const s = Math.sin(nx * freq + Math.cos(nz * freq * 0.78) * 1.4) * Math.cos(nz * freq * 0.92 - nx * freq * 0.35);
        const r = 1.0 - Math.abs(s);
        return r * r;
    };

    for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i) + 32; // center roughly on city + landfill
        const z = pos.getZ(i);
        pos.setX(i, x);

        const dx = Math.max(0, -124 - x, x - 208);
        const dz = Math.max(0, -124 - z, z - 124);
        const distOut = Math.hypot(dx, dz);

        let h = -0.16;
        if (distOut > 0.1) {
            const ramp = Math.min(1, distOut / 115);
            const smoothRamp = ramp * ramp * (3 - 2 * ramp);
            const r1 = ridgeNoise(x, z, 0.017);
            const r2 = ridgeNoise(x + 41, z - 27, 0.036);
            const r3 = ridgeNoise(x - 19, z + 63, 0.072);
            const valley = Math.sin(x * 0.012 - z * 0.014) * 0.5 + 0.5;
            h = smoothRamp * (12 + valley * 16 + r1 * 48 + r2 * 24 + r3 * 9);
        }
        pos.setY(i, h);
    }

    geo.computeVertexNormals();
    const norm = geo.attributes.normal;
    const colors = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
        const h = pos.getY(i);
        const slope = 1.0 - Math.max(0, norm.getY(i)); // 0 = flat, >0.25 = steep cliff!
        if (h < 1.5) {
            tmpCol.copy(cForest);
        } else if (slope > 0.24) {
            tmpCol.copy(cRock).lerp(cPeak, Math.min(1, Math.max(0, (h - 32) / 48)) * 0.65);
        } else if (h < 22) {
            tmpCol.copy(cForest).lerp(cScree, Math.max(0, h / 22) * 0.55 + slope * 1.4);
        } else if (h < 54) {
            tmpCol.copy(cScree).lerp(cRock, Math.min(1, (h - 22) / 32));
        } else {
            tmpCol.copy(cRock).lerp(cPeak, Math.min(1, (h - 54) / 34));
        }
        colors[i * 3] = tmpCol.r;
        colors[i * 3 + 1] = tmpCol.g;
        colors[i * 3 + 2] = tmpCol.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const mtnMat = new THREE.MeshStandardMaterial({
        map: Tex.mountainRock,
        bumpMap: Tex.mountainBump,
        bumpScale: 0.45,
        vertexColors: true,
        roughness: 0.94,
        metalness: 0.02
    });
    const mtnMesh = new THREE.Mesh(geo, mtnMat);
    mtnMesh.receiveShadow = true;
    scene.add(mtnMesh);
}

function buildFuelStation(bx, bz) {
    // Concrete drive-through forecourt apron (sits flush over block slab at y=0.25)
    const apron = new THREE.Mesh(
        new THREE.BoxGeometry(33, 0.04, 33),
        new THREE.MeshStandardMaterial({ color: 0x3b424c, roughness: 0.88 })
    );
    apron.position.set(bx, 0.25, bz);
    apron.receiveShadow = true;
    scene.add(apron);

    // Subtle glowing yellow diesel refueling stop zone (centered drive-through lane!)
    const zoneMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.28, depthWrite: false });
    const zonePad = new THREE.Mesh(new THREE.PlaneGeometry(14, 10), zoneMat);
    zonePad.rotation.x = -Math.PI / 2;
    zonePad.position.set(bx, 0.285, bz - 2.0);
    scene.add(zonePad);

    const frameMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.4 });
    [[-7, 14, 0.25], [7, 14, 0.25]].forEach(([ox, _, w]) => {
        const l = new THREE.Mesh(new THREE.PlaneGeometry(w, 10), frameMat);
        l.rotation.x = -Math.PI / 2; l.position.set(bx + ox, 0.288, bz - 2.0); scene.add(l);
    });

    // Overhead AKARYAKIT Canopy (wide tall 5.6m clearance for garbage truck!)
    const steelMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.35, roughness: 0.45 });
    const redMat = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.38 });
    const ledMat = new THREE.MeshBasicMaterial({ color: 0xfff8e1 });
    const canopyY = 5.9;
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(19, 0.95, 13), redMat);
    canopy.position.set(bx, canopyY, bz - 2.0);
    canopy.castShadow = true; canopy.receiveShadow = true;
    scene.add(canopy);
    const fasciaTrim = new THREE.Mesh(new THREE.BoxGeometry(19.2, 0.26, 13.2), frameMat);
    fasciaTrim.position.set(bx, canopyY - 0.38, bz - 2.0);
    scene.add(fasciaTrim);
    const ceiling = new THREE.Mesh(new THREE.BoxGeometry(18.2, 0.12, 12.2), steelMat);
    ceiling.position.set(bx, canopyY - 0.50, bz - 2.0);
    scene.add(ceiling);
    // Bright under-canopy LED strips
    [-5.5, 0, 5.5].forEach(lx => {
        const strip = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.08, 8.6), ledMat);
        strip.position.set(bx + lx, canopyY - 0.56, bz - 2.0);
        scene.add(strip);
    });
    // Canopy sign boards on North & East faces
    const fSignMat = new THREE.MeshStandardMaterial({ map: Tex.fuelSign, emissive: 0x7c2d12, emissiveMap: Tex.fuelSign, emissiveIntensity: 0.35, roughness: 0.38 });
    const fSignN = new THREE.Mesh(new THREE.BoxGeometry(10, 0.95, 0.14), fSignMat);
    fSignN.position.set(bx, canopyY + 0.05, bz - 8.58); scene.add(fSignN);
    const fSignS = fSignN.clone(); fSignS.position.set(bx, canopyY + 0.05, bz + 4.58); fSignS.rotation.y = Math.PI; scene.add(fSignS);
    const fSignE = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.95, 9.2), fSignMat);
    fSignE.position.set(bx + 9.58, canopyY + 0.05, bz - 2.0); scene.add(fSignE);

    // 4 Canopy support columns (colliders placed tightly on outer islands only!)
    const colMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.5, roughness: 0.35 });
    [[-8.2, -7.2], [8.2, -7.2], [-8.2, 3.2], [8.2, 3.2]].forEach(([ox, oz]) => {
        const col = new THREE.Mesh(new THREE.BoxGeometry(0.55, 5.4, 0.55), colMat);
        col.position.set(bx + ox, 2.95, bz + oz); col.castShadow = true; scene.add(col);
        addAABBCollider(bx + ox, bz + oz, 0.7, 0.7, 5.4, false, true);
    });

    // Two detailed fuel pump islands flanking the wide central drive-through lane
    const pumpBodyMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.35 });
    const pumpScreenMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    const islandMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.8 });
    [-6.6, 6.6].forEach(ox => {
        const isl = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.22, 7.2), islandMat);
        isl.position.set(bx + ox, 0.36, bz - 2.0); scene.add(isl);
        [-1.8, 1.8].forEach(oz => {
            const pump = new THREE.Mesh(new THREE.BoxGeometry(0.82, 1.75, 0.62), pumpBodyMat);
            pump.position.set(bx + ox, 1.32, bz - 2.0 + oz); pump.castShadow = true; scene.add(pump);
            const top = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.28, 0.68), redMat);
            top.position.set(bx + ox, 2.22, bz - 2.0 + oz); scene.add(top);
            const scr = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.26, 0.38), pumpScreenMat);
            scr.position.set(bx + ox, 1.72, bz - 2.0 + oz); scene.add(scr);
        });
        addAABBCollider(bx + ox, bz - 2.0, 1.8, 7.2, 2.2, false, true);
    });

    // Small market / kiosk building tucked cleanly at south edge (bz + 11.5)
    const kiosk = new THREE.Mesh(new THREE.BoxGeometry(16, 3.8, 6.2), new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.68 }));
    kiosk.position.set(bx, 2.15, bz + 11.5); kiosk.castShadow = true; kiosk.receiveShadow = true; scene.add(kiosk);
    const kRoof = new THREE.Mesh(new THREE.BoxGeometry(16.6, 0.55, 6.8), redMat);
    kRoof.position.set(bx, 4.18, bz + 11.5); scene.add(kRoof);
    const kGlass = new THREE.Mesh(new THREE.BoxGeometry(11.5, 2.2, 0.14), new THREE.MeshStandardMaterial({ color: 0x1e3a5f, emissive: 0xd99b52, emissiveIntensity: 0.28, roughness: 0.2 }));
    kGlass.position.set(bx, 1.65, bz + 8.38); scene.add(kGlass);
    addAABBCollider(bx, bz + 11.5, 16.4, 6.6, 4.2, true, true);

    // Tall AKARYAKIT totem pole sign facing the central boulevard (x = 0)
    const totemPole = new THREE.Mesh(new THREE.BoxGeometry(0.45, 7.2, 0.45), colMat);
    totemPole.position.set(bx + 14.5, 3.8, bz - 11.5); scene.add(totemPole);
    const totemBox = new THREE.Mesh(new THREE.BoxGeometry(2.6, 3.6, 0.55), fSignMat);
    totemBox.position.set(bx + 14.5, 6.2, bz - 11.5); totemBox.rotation.y = Math.PI / 2; scene.add(totemBox);
    addAABBCollider(bx + 14.5, bz - 11.5, 0.8, 0.8, 7.2, false, true);

    // Soft warm canopy PointLight
    const fLight = new THREE.PointLight(0xffe8b8, 0.85, 28, 1.7);
    fLight.position.set(bx, canopyY - 1.1, bz - 2.0);
    scene.add(fLight);

    // Animated Fuel Station Attendant (Akaryakıt Görevlisi) with nozzle & flexible black hose!
    buildFuelAttendant(bx, bz);
}

function buildFuelAttendant(bx, bz) {
    const homePos = new THREE.Vector3(bx - 5.1, 0.26, bz - 2.0);
    const pumpAnchor = new THREE.Vector3(bx - 6.18, 1.72, bz - 2.0);
    const holsterPos = new THREE.Vector3(bx - 6.18, 1.28, bz - 1.65);
    const grp = new THREE.Group();
    grp.position.copy(homePos);

    const suitMat = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.72 }); // Red attendant polo
    const vestMat = new THREE.MeshStandardMaterial({ color: 0xeef200, emissive: 0x3b3e00, emissiveIntensity: 0.2, roughness: 0.55 });
    const pantsMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.82 });
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xe2b18c, roughness: 0.7 });
    const bootMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.75 });
    const capMat = new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.65 });
    const metalMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.85, roughness: 0.25 });
    const hoseMat = new THREE.MeshStandardMaterial({ color: 0x161a20, roughness: 0.68, metalness: 0.12 });
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xd97706, metalness: 0.85, roughness: 0.28 });

    // Pump holster bracket so parked nozzle & hose hang visibly on the pump when idle!
    const holster = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.22, 0.12), metalMat);
    holster.position.copy(holsterPos);
    scene.add(holster);

    const pelvis = new THREE.Group();
    pelvis.position.set(0, 0.92, 0);
    grp.add(pelvis);

    const makeLeg = (sx) => {
        const hip = new THREE.Group(); hip.position.set(sx, 0, 0); pelvis.add(hip);
        const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.072, 0.44, 12), pantsMat);
        thigh.position.y = -0.22; thigh.castShadow = true; hip.add(thigh);
        const knee = new THREE.Group(); knee.position.y = -0.44; hip.add(knee);
        const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.056, 0.40, 12), pantsMat);
        shin.position.y = -0.20; shin.castShadow = true; knee.add(shin);
        const boot = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.08, 0.22), bootMat);
        boot.position.set(0, -0.42, 0.05); boot.castShadow = true; knee.add(boot);
        return { hip, knee };
    };
    const legL = makeLeg(0.10);
    const legR = makeLeg(-0.10);

    const torso = new THREE.Group(); pelvis.add(torso);
    const chest = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.48, 0.22), suitMat);
    chest.position.y = 0.28; chest.castShadow = true; torso.add(chest);
    const vest = new THREE.Mesh(new THREE.BoxGeometry(0.40, 0.26, 0.235), vestMat);
    vest.position.y = 0.22; torso.add(vest);
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.06, 0.08, 12), skinMat);
    neck.position.y = 0.56; torso.add(neck);
    const head = new THREE.Group(); head.position.y = 0.68; torso.add(head);
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.125, 16, 14), skinMat);
    skull.castShadow = true; head.add(skull);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.126, 0.132, 0.08, 16), capMat);
    cap.position.y = 0.08; head.add(cap);
    const brim = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.02, 0.12), capMat);
    brim.position.set(0, 0.045, 0.12); head.add(brim);

    const makeArm = (sx) => {
        const sh = new THREE.Group(); sh.position.set(sx, 0.46, 0); torso.add(sh);
        const uArm = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.048, 0.30, 12), suitMat);
        uArm.position.y = -0.15; uArm.castShadow = true; sh.add(uArm);
        const el = new THREE.Group(); el.position.y = -0.30; sh.add(el);
        const fArm = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.038, 0.26, 12), skinMat);
        fArm.position.y = -0.13; fArm.castShadow = true; el.add(fArm);
        const hand = new THREE.Mesh(new THREE.SphereGeometry(0.042, 10, 8), skinMat);
        hand.position.y = -0.27; el.add(hand);
        return { sh, el, hand };
    };
    const armL = makeArm(0.24);
    const armR = makeArm(-0.24);

    // 3D Diesel Fuel Nozzle (always exists: hangs on pump holster when idle, held by attendant when fueling!)
    const nozzleGrp = new THREE.Group();
    const nHandle = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.15, 0.075), new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.42 }));
    nozzleGrp.add(nHandle);
    const nCoupling = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.05, 10), brassMat);
    nCoupling.position.set(0, -0.095, 0); nozzleGrp.add(nCoupling);
    const nSpout = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.018, 0.26, 12), metalMat);
    nSpout.rotation.x = Math.PI / 2; nSpout.position.set(0, 0.045, 0.14); nozzleGrp.add(nSpout);
    nozzleGrp.position.set(0, -0.28, 0.06);
    nozzleGrp.visible = false;
    armR.el.add(nozzleGrp);

    // Parked nozzle mesh hanging visibly on pump holster when idle/waving
    const parkedNozzle = nozzleGrp.clone(true);
    parkedNozzle.visible = true;
    parkedNozzle.position.copy(holsterPos);
    parkedNozzle.rotation.set(0.35, Math.PI / 2, 0);
    scene.add(parkedNozzle);

    // True 3D thick flexible rubber fuel hose (16 articulated cylindrical segments -> NEVER vanishes on WebGL/mobile!)
    const segCount = 16;
    const hoseGroup = new THREE.Group();
    hoseGroup.name = 'Fuel_Hose_3D';
    const segGeo = new THREE.CylinderGeometry(0.024, 0.024, 1.0, 10);
    const hoseSegments = [];
    for (let i = 0; i < segCount; i++) {
        const seg = new THREE.Mesh(segGeo, hoseMat);
        seg.castShadow = true;
        seg.frustumCulled = false;
        hoseGroup.add(seg);
        hoseSegments.push(seg);
    }
    scene.add(hoseGroup);

    scene.add(grp);
    fuelAttendant = {
        group: grp, pelvis, torso, head, armL, armR, legL, legR,
        nozzleGrp, parkedNozzle, hoseGroup, hoseSegments,
        homePos, pumpAnchor, holsterPos,
        phase: 'idle', timer: 0, walkPhase: 0,
        targetPos: homePos.clone(), tankPos: holsterPos.clone()
    };
}

function buildSnowWorld(roadCoords, blockCenters) {
    snowWorldGroup = new THREE.Group();
    snowWorldGroup.name = 'Snow_World_Layer';
    snowWorldGroup.visible = false;

    const snowMat = new THREE.MeshStandardMaterial({ color: 0xe6edf4, roughness: 0.92, metalness: 0.0 });
    const snowRoadMat = new THREE.MeshStandardMaterial({
        map: Tex.snowRoad, transparent: true, opacity: 0.78, roughness: 0.72,
        depthWrite: false,
        polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4
    });

    // 1. Winter asphalt overlay: granular snow shoulders + center ridge, clear readable driving lanes!
    const nsGeo = new THREE.PlaneGeometry(12.0, 204);
    nsGeo.rotateX(-Math.PI / 2);
    const ewGeo = new THREE.PlaneGeometry(12.0, 204);
    ewGeo.rotateX(-Math.PI / 2); ewGeo.rotateY(Math.PI / 2);
    roadCoords.forEach(c => {
        const ns = new THREE.Mesh(nsGeo, snowRoadMat);
        ns.position.set(c, 0.045, 0); ns.receiveShadow = true; snowWorldGroup.add(ns);
        const ew = new THREE.Mesh(ewGeo, snowRoadMat);
        ew.position.set(0, 0.047, c); ew.receiveShadow = true; snowWorldGroup.add(ew);
    });

    // 2. Crisp winter snow blankets on city block sidewalks & park lawns
    const slabSnowGeo = new THREE.BoxGeometry(36.0, 0.04, 36.0);
    blockCenters.forEach((bx, bi) => {
        blockCenters.forEach((bz, bj) => {
            if ((bi === 1 && bj === 3) || (bi === 2 && bj === 0)) return; // keep fuel/depot aprons semi-clear
            const ss = new THREE.Mesh(slabSnowGeo, snowMat);
            ss.position.set(bx, 0.256, bz); ss.receiveShadow = true; snowWorldGroup.add(ss);
        });
    });

    // 3. Continuous low plowed snow ridges hugging the SIDEWALK CURB LINE (NOT floating pancakes in the road!)
    const bankTransforms = [];
    const nearInter = (v) => roadCoords.some(r => Math.abs(v - r) < 8.6);
    roadCoords.forEach(rc => {
        for (let p = -94; p <= 94; p += 3.6) {
            if (nearInter(p)) continue;
            [-1, 1].forEach(side => {
                bankTransforms.push({ x: rc + side * 6.08, z: p, s: 0.90 + Math.random() * 0.28, ry: Math.PI * 0.02 * (Math.random() - 0.5) });
                bankTransforms.push({ x: p, z: rc + side * 6.08, s: 0.90 + Math.random() * 0.28, ry: Math.PI / 2 + Math.PI * 0.02 * (Math.random() - 0.5) });
            });
        }
    });
    const bankGeo = new THREE.BoxGeometry(0.95, 0.26, 4.1);
    snowBanksIM = new THREE.InstancedMesh(bankGeo, snowMat, bankTransforms.length);
    snowBanksIM.receiveShadow = true;
    const dObj = new THREE.Object3D();
    bankTransforms.forEach((bt, i) => {
        dObj.position.set(bt.x, 0.24, bt.z);
        dObj.rotation.set(0, bt.ry, 0);
        dObj.scale.set(0.85, bt.s * 0.72, 1.0);
        dObj.updateMatrix();
        snowBanksIM.setMatrixAt(i, dObj.matrix);
    });
    snowBanksIM.instanceMatrix.needsUpdate = true;
    snowWorldGroup.add(snowBanksIM);

    // 4. White snow caps over surrounding building roofs (subtle visual punch!)
    const roofCapMat = new THREE.MeshStandardMaterial({ color: 0xf1f6fc, roughness: 0.90 });
    blockCenters.forEach((bx, bi) => {
        blockCenters.forEach((bz, bj) => {
            if ((bi === 1 && bj === 2) || (bi === 2 && bj === 1) || (bi === 1 && bj === 3) || (bi === 2 && bj === 0)) return;
            [
                { ox: -7.5, oz: -7.5, w: 12.1, d: 11.9, h: 11 + ((bi + bj) % 3) * 3.8 },
                { ox: 7.5, oz: -7.5, w: 11.9, d: 12.1, h: 14 + ((bi * 2 + bj) % 3) * 3.2 },
                { ox: -7.5, oz: 7.5, w: 11.9, d: 11.7, h: 9.5 + ((bi + bj * 2) % 3) * 3.4 },
                { ox: 7.5, oz: 7.5, w: 12.1, d: 11.9, h: 13 + ((bi + bj) % 2) * 4.5 }
            ].forEach(sp => {
                const cap = new THREE.Mesh(new THREE.BoxGeometry(sp.w, 0.22, sp.d), roofCapMat);
                cap.position.set(bx + sp.ox, sp.h + 0.44, bz + sp.oz);
                snowWorldGroup.add(cap);
            });
        });
    });

    scene.add(snowWorldGroup);
}

function buildMunicipalDepot(bx, bz) {
    // Dark asphalt parking lot apron
    const lot = new THREE.Mesh(
        new THREE.BoxGeometry(33, 0.04, 33),
        new THREE.MeshStandardMaterial({ color: 0x2c3440, roughness: 0.90 })
    );
    lot.position.set(bx, 0.25, bz);
    lot.receiveShadow = true;
    scene.add(lot);

    // Crisp yellow painted parking bay lines (left: garbage truck, right: road sweeper, center: swap bay)
    const lineMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.65, depthWrite: false });
    const bayGlow = new THREE.Mesh(new THREE.PlaneGeometry(20, 12), new THREE.MeshBasicMaterial({ color: 0x0ea5e9, transparent: true, opacity: 0.14, depthWrite: false }));
    bayGlow.rotation.x = -Math.PI / 2;
    bayGlow.position.set(bx, 0.282, bz + 4.0);
    scene.add(bayGlow);

    [-10.5, -0.2, 10.5].forEach(ox => {
        const stripe = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 11.5), lineMat);
        stripe.rotation.x = -Math.PI / 2;
        stripe.position.set(bx + ox, 0.286, bz - 2.0);
        scene.add(stripe);
    });

    // Open blue steel municipal carport canopy spanning the parked trucks!
    const roofMat = new THREE.MeshStandardMaterial({ color: 0x1e3a8a, roughness: 0.42, metalness: 0.35 });
    const postMat = new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.65, roughness: 0.38 });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.35 });
    const shedRoof = new THREE.Mesh(new THREE.BoxGeometry(24, 0.55, 11.2), roofMat);
    shedRoof.position.set(bx, 5.4, bz - 2.0);
    shedRoof.castShadow = true; shedRoof.receiveShadow = true;
    scene.add(shedRoof);
    const shedTrim = new THREE.Mesh(new THREE.BoxGeometry(24.2, 0.20, 11.4), trimMat);
    shedTrim.position.set(bx, 5.15, bz - 2.0);
    scene.add(shedTrim);
    const dSignMat = new THREE.MeshStandardMaterial({ map: Tex.depotSign, emissive: 0x1e3a8a, emissiveMap: Tex.depotSign, emissiveIntensity: 0.40, roughness: 0.36 });
    const dSign = new THREE.Mesh(new THREE.BoxGeometry(12.5, 1.35, 0.18), dSignMat);
    dSign.position.set(bx, 6.25, bz + 3.6); scene.add(dSign);
    const dSignB = dSign.clone(); dSignB.position.set(bx, 6.25, bz - 7.6); dSignB.rotation.y = Math.PI; scene.add(dSignB);

    [[-11.2, -7.0], [11.2, -7.0], [-11.2, 3.0], [11.2, 3.0]].forEach(([ox, oz]) => {
        const p = new THREE.Mesh(new THREE.BoxGeometry(0.45, 5.2, 0.45), postMat);
        p.position.set(bx + ox, 2.8, bz + oz); p.castShadow = true; scene.add(p);
        addAABBCollider(bx + ox, bz + oz, 0.65, 0.65, 5.2, false, true);
    });

    // Small municipal dispatch office at north edge (bz - 13.0)
    const office = new THREE.Mesh(new THREE.BoxGeometry(15, 3.4, 5.2), new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.7 }));
    office.position.set(bx, 1.95, bz - 13.0); office.castShadow = true; scene.add(office);
    const oRoof = new THREE.Mesh(new THREE.BoxGeometry(15.6, 0.42, 5.8), roofMat);
    oRoof.position.set(bx, 3.85, bz - 13.0); scene.add(oRoof);
    addAABBCollider(bx, bz - 13.0, 15.4, 5.6, 4.0, true, true);

    // Subtle cool-white depot floodlight
    const dLight = new THREE.PointLight(0xd8ecff, 0.75, 28, 1.7);
    dLight.position.set(bx, 4.8, bz + 1.5);
    scene.add(dLight);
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

    // Realistic European/Turkish EN-840 1100L Wheeled Municipal Dumpsters!
    const binMat = new THREE.MeshStandardMaterial({ color: 0x20553a, roughness: 0.46, metalness: 0.36 });
    const binRibMat = new THREE.MeshStandardMaterial({ color: 0x18422c, roughness: 0.52, metalness: 0.40 });
    const lidMat = new THREE.MeshStandardMaterial({ color: 0x1b2026, roughness: 0.62, metalness: 0.14 });
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x9aa3ad, metalness: 0.85, roughness: 0.28 });
    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x16181c, roughness: 0.88 });
    const refMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24 });
    const bagBlackMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.58 });
    const bagBlueMat = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.55 });
    const boxMat = new THREE.MeshStandardMaterial({ color: 0xa17c52, roughness: 0.90 });

    const binShadowGeo = new THREE.PlaneGeometry(1.9, 1.55);
    binShadowGeo.rotateX(-Math.PI / 2);
    const binShadowMat = new THREE.MeshBasicMaterial({
        map: Tex.contactShadow, transparent: true, opacity: 0.85, depthWrite: false
    });

    spots.forEach((sp, idx) => {
        // Sidewalk top surface is at y = 0.24 -> sit yellow slot & bin wheels cleanly ON TOP!
        const slot = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 1.9), new THREE.MeshBasicMaterial({ map: Tex.binZone, transparent: true }));
        slot.rotation.x = -Math.PI / 2;
        slot.position.set(sp.x, 0.255, sp.z);
        scene.add(slot);

        const cShadow = new THREE.Mesh(binShadowGeo, binShadowMat);
        cShadow.position.set(sp.x, 0.26, sp.z);
        cShadow.rotation.y = sp.rotY;
        scene.add(cShadow);

        const binGroup = new THREE.Group();
        binGroup.position.set(sp.x, 0.24, sp.z);
        binGroup.rotation.y = sp.rotY;

        // Tapered heavy ribbed steel body with dark interior cavity
        const body = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.86, 0.94), binMat);
        body.position.y = 0.64; body.castShadow = true; body.receiveShadow = true;
        binGroup.add(body);
        const innerDark = new THREE.Mesh(new THREE.BoxGeometry(1.14, 0.14, 0.84), lidMat);
        innerDark.position.y = 1.04; binGroup.add(innerDark);

        // Reinforced horizontal structural ribs & top comb flange rim!
        [0.42, 0.68, 0.94].forEach(ry => {
            const rib = new THREE.Mesh(new THREE.BoxGeometry(1.28, 0.045, 0.98), binRibMat);
            rib.position.y = ry; binGroup.add(rib);
        });
        const topRim = new THREE.Mesh(new THREE.BoxGeometry(1.34, 0.07, 1.04), binRibMat);
        topRim.position.y = 1.07; topRim.castShadow = true; binGroup.add(topRim);

        // Side lifting trunnion pins (for truck hydraulic lifter forks/claws!)
        [-0.66, 0.66].forEach(tx => {
            const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.14, 10), steelMat);
            pin.rotation.z = Math.PI / 2;
            pin.position.set(tx, 0.84, 0.0);
            binGroup.add(pin);
            // Yellow reflective safety sticker strips on front/back corners
            const st = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.10, 0.18), refMat);
            st.position.set(tx > 0 ? 0.645 : -0.645, 0.72, 0.34);
            binGroup.add(st);
        });
        [-0.48, 0.48].forEach(sx => {
            const stF = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.10, 0.02), refMat);
            stF.position.set(sx, 0.72, 0.495);
            binGroup.add(stF);
        });

        // Curved domed hinged charcoal polymer lid with stiffening ribs (ajar on full bins!)
        const lidPivot = new THREE.Group();
        lidPivot.position.set(0, 1.11, -0.47);
        const lidBase = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.06, 1.02), lidMat);
        lidBase.position.set(0, 0.03, 0.47); lidBase.castShadow = true; lidPivot.add(lidBase);
        const lidDome = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.11, 0.86), lidMat);
        lidDome.position.set(0, 0.095, 0.47); lidDome.castShadow = true; lidPivot.add(lidDome);
        [-0.36, 0, 0.36].forEach(rx => {
            const lr = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.13, 0.88), new THREE.MeshStandardMaterial({ color: 0x262d36, roughness: 0.6 }));
            lr.position.set(rx, 0.10, 0.47); lidPivot.add(lr);
        });
        const lidHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.38, 8), steelMat);
        lidHandle.rotation.z = Math.PI / 2;
        lidHandle.position.set(0, 0.07, 0.99); lidPivot.add(lidHandle);
        lidPivot.rotation.x = -0.34; // ajar because overflowing!
        binGroup.add(lidPivot);

        // Overflowing visible trash bags & cardboard inside full bin!
        const trashGroup = new THREE.Group();
        const b1 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.24, 1), bagBlackMat);
        b1.position.set(-0.28, 1.11, 0.08); trashGroup.add(b1);
        const b2 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.22, 1), bagBlueMat);
        b2.position.set(0.24, 1.09, -0.04); trashGroup.add(b2);
        const bx1 = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.22, 0.26), boxMat);
        bx1.position.set(0.0, 1.15, 0.14); bx1.rotation.set(0.25, 0.4, 0.18); trashGroup.add(bx1);
        binGroup.add(trashGroup);

        // Tubular metallic front & side grab handles
        const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 1.18, 8), steelMat);
        handle.rotation.z = Math.PI / 2;
        handle.position.set(0, 0.92, 0.56);
        binGroup.add(handle);
        [-0.56, 0.56].forEach(hx => {
            const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.12), steelMat);
            bracket.position.set(hx, 0.92, 0.50); binGroup.add(bracket);
        });

        // 4 swivel rubber caster wheels inside galvanized fork brackets!
        const casterWheels = [];
        [[-0.48, -0.36], [0.48, -0.36], [-0.48, 0.36], [0.48, 0.36]].forEach(([wx, wz]) => {
            const fork = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.15, 0.09), steelMat);
            fork.position.set(wx, 0.18, wz); binGroup.add(fork);
            const cw = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.105, 0.068, 12), wheelMat);
            cw.rotation.z = Math.PI / 2;
            cw.position.set(wx, 0.105, wz);
            binGroup.add(cw);
            const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.074, 8), steelMat);
            hub.rotation.z = Math.PI / 2;
            hub.position.set(wx, 0.105, wz);
            binGroup.add(hub);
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
